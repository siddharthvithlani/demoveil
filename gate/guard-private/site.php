<?php
declare(strict_types=1);
// Real website: sends the original files to one approved device.
//
// sites/<website>/files/ holds the browser files and is never served directly. Every request
// passes the invitation, approval, device and expiry checks in guard.php first. A visitor who
// was approved receives the real code, so they can also save it. This mode limits who that is.
const SITE_TYPES=['html'=>'text/html; charset=utf-8','htm'=>'text/html; charset=utf-8','css'=>'text/css; charset=utf-8',
    'js'=>'text/javascript; charset=utf-8','mjs'=>'text/javascript; charset=utf-8','json'=>'application/json','webmanifest'=>'application/manifest+json',
    'xml'=>'application/xml','txt'=>'text/plain; charset=utf-8','vtt'=>'text/vtt; charset=utf-8','svg'=>'image/svg+xml','png'=>'image/png','jpg'=>'image/jpeg',
    'jpeg'=>'image/jpeg','webp'=>'image/webp','avif'=>'image/avif','gif'=>'image/gif','ico'=>'image/x-icon','woff'=>'font/woff','woff2'=>'font/woff2',
    'ttf'=>'font/ttf','otf'=>'font/otf','mp4'=>'video/mp4','webm'=>'video/webm','mp3'=>'audio/mpeg','ogg'=>'audio/ogg','wav'=>'audio/wav','m4a'=>'audio/mp4',
    'wasm'=>'application/wasm','glb'=>'model/gltf-binary','gltf'=>'model/gltf+json','bin'=>'application/octet-stream','hdr'=>'application/octet-stream',
    'ktx2'=>'image/ktx2','pdf'=>'application/pdf'];
// Files that a page loads with a tag. A script inside the page that fetches them is collecting them.
const SITE_TAGGED=['html','htm','css','js','mjs','svg','png','jpg','jpeg','webp','avif','gif','woff','woff2','ttf','otf'];

require_once __DIR__.'/hidden.php';
require __DIR__.'/screen.php';

function siteSettings(string $id): ?array {
    if(!preg_match('/^[a-z0-9][a-z0-9-]{0,39}$/D',$id))return null;
    $raw=siteRead(__DIR__.'/sites/'.$id.'/site.json');
    $site=$raw===null?null:json_decode($raw,true);
    return is_array($site) && is_string($site['name']??null)?$site:null;
}
function siteProjects(): array {
    if(!extension_loaded('openssl'))return [];
    $found=[];
    foreach(glob(__DIR__.'/sites/*',GLOB_ONLYDIR)?:[] as $dir)
        if($site=siteSettings(basename($dir)))$found[basename($dir)]=$site['name'];
    return $found;
}
// All reading of website files goes through these two functions.
function siteRead(string $file): ?string { return is_file($file)?(string)file_get_contents($file):null; }
function siteStamp(string $file): ?string { return is_file($file)?filemtime($file).'-'.filesize($file):null; }

// Different for each invitation, and only this installation can work it out.
function siteMark(string $id): string { return hash_hmac('sha256','site|'.$id,installKey()); }
function siteHooks(string $project): array {
    $file=__DIR__.'/sites/'.$project.'/hooks.php';
    return is_file($file)?(array)require $file:[];
}
// A website can name addresses that answer without a code, such as a counter that a stolen copy calls.
// They get no visitor details and must not reveal anything.
function siteOpen(string $name): void {
    foreach(glob(__DIR__.'/sites/*/hooks.php')?:[] as $file){
        $open=siteHooks(basename(dirname($file)))['open'][$name]??null;
        if($open){$open();exit;}
    }
}
// The browser says what each request is for. Scripts in a page cannot change this header.
function siteWants(): string { return is_string($_SERVER['HTTP_SEC_FETCH_DEST']??null)?$_SERVER['HTTP_SEC_FETCH_DEST']:''; }

function serveSite(array &$pass, string $path, string $method): never {
    $project=(string)$pass['project'];
    $site=siteSettings($project);
    if(!$site)stop(503,'This website is not available.');
    $name=rawurldecode(ltrim($path,'/'));
    if(preg_match('~[\x00-\x1f\\\\:]|(^|/)\.|//~',$name))stop(404);
    $hooks=siteHooks($project);
    $visitor=['id'=>$pass['id'],'mark'=>siteMark($pass['id'])];
    if(isset($hooks['api'][$name])){
        ($hooks['api'][$name])($visitor);
        exit;
    }
    if($method==='POST')stop(405);
    // A service worker could keep the website running after access ends.
    if(isset($_SERVER['HTTP_SERVICE_WORKER']))stop(404);
    $base=__DIR__.'/sites/'.$project.'/files/';
    if($name===''||str_ends_with($name,'/'))$name.='index.html';
    elseif(is_dir($base.$name)){
        $query=explode('?',$_SERVER['REQUEST_URI'],2)[1]??'';
        jump('/'.implode('/',array_map('rawurlencode',explode('/',$name))).'/'.($query!==''?'?'.$query:''));
    }
    if(pathinfo($name,PATHINFO_EXTENSION)==='' && siteStamp($base.$name.'.html')!==null)$name.='.html';
    $kind=strtolower(pathinfo($name,PATHINFO_EXTENSION));
    $stamp=isset(SITE_TYPES[$kind])?siteStamp($base.$name):null;
    if($stamp===null){
        if(in_array(siteWants(),['','document'],true) && siteStamp($base.'404.html')!==null){http_response_code(404);$name='404.html';$kind='html';$stamp=siteStamp($base.$name);}
        else stop(404);
    }
    $page=in_array($kind,['html','htm'],true);
    $allowed=array_filter((array)($site['fetch']??[]),static fn($p): bool => is_string($p) && $p!=='' && str_starts_with($name,$p));
    if(siteWants()==='empty' && in_array($kind,SITE_TAGGED,true) && !$allowed || siteWants()==='document' && in_array($kind,['js','mjs','css'],true)){
        pauseReview($pass,'collect');
        stop(403);
    }
    if($page){
        watchSite($pass,$name);
        if(!$pass['approved']){header('Location: '.$_SERVER['REQUEST_URI'],true,303);exit;}
    }
    $hosts=implode(' ',array_filter((array)($site['allow']??[]),static fn($u): bool => is_string($u) && preg_match('~^https://[a-z0-9.-]+$~D',$u)===1));
    header("Content-Security-Policy: default-src 'self' $hosts 'unsafe-inline' 'unsafe-eval' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'");
    header('X-Frame-Options: SAMEORIGIN');
    header('Content-Type: '.SITE_TYPES[$kind]);
    // Pages are never stored. Other files may stay in this browser, but it has to ask here before each use.
    if(!$page){
        $tag='"'.substr(hash('sha256',$name.$stamp.$visitor['mark'].BASE.filemtime(__FILE__).(siteStamp(__DIR__.'/sites/'.$project.'/hooks.php')??'')),0,24).'"';
        header('Cache-Control: private, no-cache');
        header_remove('Pragma');
        header('ETag: '.$tag);
        if(str_contains($_SERVER['HTTP_IF_NONE_MATCH']??'',$tag)){http_response_code(304);exit;}
    }
    $body=(string)siteRead($base.$name);
    $text=$page||in_array($kind,['css','js','mjs'],true);
    if($text && isset($hooks['file']))$body=($hooks['file'])($name,$body,$visitor);
    // Inside a folder, addresses that start at the top of the hostname have to start at this folder.
    if(BASE!=='' && $page)$body=(string)preg_replace('~(\s(?:href|src|action|poster|data-src)\s*=\s*["\'])/(?!/)~i','$1'.BASE.'/',$body);
    if(BASE!=='' && ($page||$kind==='css'))$body=(string)preg_replace('~(url\(\s*["\']?)/(?!/)~i','$1'.BASE.'/',$body);
    if($page){
        ob_start();
        deviceScript($pass,'watch');
        echo screenLayer($pass['id']);
        $script=(string)ob_get_clean();
        $end=strripos($body,'</body>');
        $body=$end===false?$body.$script:substr($body,0,$end).$script.substr($body,$end);
    }
    sendSite($body,$text||in_array($kind,['json','svg','webmanifest','gltf','wasm','xml','txt'],true));
}
function sendSite(string $body, bool $squeeze): never {
    if(!$squeeze){
        header('Accept-Ranges: bytes');
        $size=strlen($body);
        if(preg_match('/^bytes=(\d*)-(\d*)$/D',$_SERVER['HTTP_RANGE']??'',$r) && $r[1].$r[2]!==''){
            $from=$r[1]===''?max(0,$size-(int)$r[2]):(int)$r[1];
            $to=$r[1]===''||$r[2]===''?$size-1:min($size-1,(int)$r[2]);
            if($from>$to){header('Content-Range: bytes */'.$size);stop(416,'');}
            http_response_code(206);
            header("Content-Range: bytes $from-$to/$size");
            $body=substr($body,$from,$to-$from+1);
        }
    }elseif(strlen($body)>1000 && function_exists('gzencode') && !ini_get('zlib.output_compression') && str_contains($_SERVER['HTTP_ACCEPT_ENCODING']??'','gzip')){
        header('Content-Encoding: gzip');
        header('Vary: Cookie, Accept-Encoding');
        $body=(string)gzencode($body,6);
    }
    header('Content-Length: '.strlen($body));
    exit($_SERVER['REQUEST_METHOD']==='HEAD'?'':$body);
}
