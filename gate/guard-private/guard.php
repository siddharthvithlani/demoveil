<?php
declare(strict_types=1);
// The folder this installation answers in: '' at the root of a hostname, '/review' for example.com/review/.
define('BASE',(static function(): string {
    $dir=rtrim(str_replace('\\','/',dirname((string)($_SERVER['SCRIPT_NAME']??''))),'/');
    return preg_match('~^(/[A-Za-z0-9._-]+)+$~D',$dir) && basename((string)$_SERVER['SCRIPT_NAME'])==='index.php' &&
        str_starts_with($_SERVER['REQUEST_URI'],$dir.'/')?$dir:'';
})());
// Browsers only accept __Host- cookies for a whole hostname. In a folder, the cookies stay limited to that folder.
define('OWNER',(BASE===''?'__Host-':'__Secure-').'guardOwner');
define('VIEWER',(BASE===''?'__Host-':'__Secure-').'guardViewer');
define('FORM',(BASE===''?'__Host-':'__Secure-').'guardForm');
const TTL = [30=>'30 minutes',120=>'2 hours',480=>'8 hours',720=>'12 hours',1440=>'24 hours'];

const MODES=['proof'=>'Visual','stream'=>'Interactive','site'=>'Real website'];

function stop(int $status, string $message='Unavailable'): never {
    http_response_code($status);
    exit($message);
}
function h(string $s): string { return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function field(string $key): string { return is_string($_POST[$key] ?? null) ? trim($_POST[$key]) : ''; }
function param(string $key): string { return is_string($_GET[$key] ?? null) ? $_GET[$key] : ''; }
function digest(string $s): string { return hash('sha256',$s); }
function token(): string { return bin2hex(random_bytes(24)); }
function cookie(string $key, string $value, int $end): void {
    setcookie($key,$value,['path'=>BASE.'/','expires'=>$end,'httponly'=>true,'secure'=>true,'samesite'=>'Strict']);
}
function jump(string $where): never {
    header('Location: '.BASE.$where,true,303);
    exit;
}
function html(): void { header('Content-Type: text/html; charset=utf-8'); }
function sql(string $query, array $values=[]): PDOStatement {
    global $db;
    $stmt=$db->prepare($query);
    $stmt->execute($values);
    return $stmt;
}
// Times are shown in the zone named in timezone.txt, such as Europe/Paris. Without a valid name, UTC is used.
function prettyTime(int $time, string $format='d M, H:i'): string {
    static $zone=null;
    if(!$zone){
        $file=__DIR__.'/timezone.txt';
        try{$zone=new DateTimeZone(is_file($file)?trim((string)file_get_contents($file)):'UTC');}
        catch(Throwable){$zone=new DateTimeZone('UTC');}
    }
    return (new DateTimeImmutable('@'.$time))->setTimezone($zone)->format($format.' T');
}

$method=$_SERVER['REQUEST_METHOD'];
if (!in_array($method,['GET','HEAD','POST'],true)) stop(405);
$path=substr(explode('?',$_SERVER['REQUEST_URI'],2)[0],strlen(BASE));
if ($path==='/robots.txt') exit("User-agent: *\nDisallow: /\n");
if ($path==='/manage') jump('/manage/');
$isOwnerPage=$path==='/manage/';
$root=$path==='/' || $path==='/index.php';
require __DIR__.'/site.php';
if ($method==='GET' && !$root && !$isOwnerPage) siteOpen(ltrim($path,'/'));
// Requests from inside a real website carry no form token. Its same-site session cookie and the Origin check cover them.
$inside=$method==='POST' && !$isOwnerPage && !$root && $path!=='/grant';
if ($inside && strcasecmp($_SERVER['HTTP_ORIGIN']??'','https://'.$_SERVER['HTTP_HOST'])!==0) stop(403);
if (isset($_SERVER['HTTP_SEC_FETCH_SITE']) && $_SERVER['HTTP_SEC_FETCH_SITE']==='cross-site' && !$root && !$isOwnerPage) stop(403);
$nonce=$_COOKIE[FORM]??'';
if ($method==='POST' && !$inside) {
    if (!$nonce || !hash_equals($nonce,field('csrf')) ||
        (isset($_SERVER['HTTP_ORIGIN']) && strcasecmp($_SERVER['HTTP_ORIGIN'],'https://'.$_SERVER['HTTP_HOST'])!==0)) stop(403,'Refresh this page and try again.');
} elseif ($method!=='POST' && !preg_match('/^[0-9a-f]{48}$/D',$nonce) && ($root || $isOwnerPage)) {
    $nonce=token();
    cookie(FORM,$nonce,time()+86400);
}
$csrf='<input type="hidden" name="csrf" value="'.h($nonce).'">';
umask(0077);
if(!extension_loaded('pdo_sqlite'))stop(503,'Enable PDO SQLite in the hosting panel.');
$db=new PDO('sqlite:'.__DIR__.'/demo-v2.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout=4000');
$db->exec("CREATE TABLE IF NOT EXISTS passes(id TEXT PRIMARY KEY, label TEXT, mode TEXT, code TEXT UNIQUE, session TEXT UNIQUE, expires INTEGER, used INTEGER, project TEXT, approved INTEGER, seen INTEGER, activity INTEGER, lease TEXT);
CREATE TABLE IF NOT EXISTS checks(deployment TEXT PRIMARY KEY, list TEXT);
CREATE TABLE IF NOT EXISTS admins(session TEXT PRIMARY KEY, expires INTEGER);
CREATE TABLE IF NOT EXISTS attempts(ip TEXT PRIMARY KEY, start INTEGER, hits INTEGER);");
require __DIR__.'/log.php';
require __DIR__.'/bridge.php';
require __DIR__.'/proofs.php';
$now=time();
require __DIR__.'/limits.php';
require __DIR__.'/device.php';
$ownerKey=is_file(__DIR__.'/owner.sha256')?trim((string)file_get_contents(__DIR__.'/owner.sha256')):'';
if (!preg_match('/^[a-f0-9]{64}$/D',$ownerKey)) stop(503,'Setup is not finished. Owner: add owner.sha256 to the private folder.');
$adminHash=digest($ownerKey.($_COOKIE[OWNER]??''));
$admin=$isOwnerPage && sql('SELECT 1 FROM admins WHERE session=? AND expires>?',[$adminHash,$now])->fetchColumn();
$action=$method==='POST' && !$inside ? field('action') : '';
$error='';
$newCode='';
if ($action==='login' && ($root || $isOwnerPage)) {
    $ip=digest($_SERVER['REMOTE_ADDR']??'unknown');
    sql('DELETE FROM attempts WHERE start<=?',[$now-300]);
    if ((int)sql('SELECT hits FROM attempts WHERE ip=?',[$ip])->fetchColumn()>=15) {
        header('Retry-After: 300');
        stop(429,'Too many attempts. Try again in five minutes.');
    }
    $key=field('key');
    $session=token();
    if ($isOwnerPage && hash_equals($ownerKey,digest($key))) {
        sql('DELETE FROM admins WHERE expires<=?',[$now]);
        sql('INSERT INTO admins VALUES(?,?)',[digest($ownerKey.$session),$now+3600]);
        cookie(OWNER,$session,$now+3600);
        jump('/manage/');
    }
    if (!$isOwnerPage) {
        $key=strtoupper(str_replace(['-',' '],'',$key));
        // The conditional update consumes a code and assigns its browser in one transaction.
        $claim=sql('UPDATE passes SET session=?, code=NULL, used=? WHERE code=? AND expires>? AND used IS NULL',
            [digest($session),$now,digest($key),$now]);
        if ($claim->rowCount()===1) {
            cookie(VIEWER,$session,$now+86400);
            jump('/');
        }
    }
    sql('INSERT INTO attempts VALUES(?,?,1) ON CONFLICT(ip) DO UPDATE SET hits=hits+1',[$ip,$now]);
    http_response_code(403);
    $error=$isOwnerPage?'Check your owner key and try again.':'This code is invalid, already used or expired. Please ask for a fresh code.';
}
if ($isOwnerPage) {
    if (!$admin) { require __DIR__.'/login.php'; exit; }
    if($action==='trace'||isset($_GET['original'])){ require __DIR__.'/trace.php'; exit; }
    if ($action==='logout') {
        sql('DELETE FROM admins WHERE session=?',[$adminHash]);
        cookie(OWNER,'',1);
        jump('/manage/');
    }
    if($action==='approve'){
        approveReview(field('id'));
        jump('/manage/');
    }
    if($action==='dismiss'){
        sql('UPDATE alerts SET open=0 WHERE id=?',[(int)field('alert')]);
        jump('/manage/');
    }
    if ($action==='revoke') {
        $kill=sql('SELECT mode FROM passes WHERE id=?',[field('id')])->fetchColumn()==='stream';
        endPass(field('id'),'Revoked');
        if($kill)control('kill',field('id'));
        jump('/manage/');
    }
    sql('DELETE FROM passes WHERE expires<=?',[$now]);
    tidyLimits();
    sql('DELETE FROM devices WHERE pass NOT IN (SELECT id FROM passes)');
    if($action==='test'){
        $result=control('test');
        if($result['ok'])sql('INSERT OR REPLACE INTO checks VALUES(?,?)',[$deployment,json_encode($result['projects'])]);
        else sql('DELETE FROM checks WHERE deployment=?',[$deployment]);
    }
    $projects=readyProjects();
    $proofs=proofProjects();
    $sites=siteProjects();
    if ($action==='issue') {
        $mode=field('mode'); $label=field('label'); $duration=(int)field('ttl');
        $project=field('project');
        if (!isset(TTL[$duration]) || !isset(MODES[$mode]) ||
            !in_array($project,match($mode){'stream'=>$projects,'site'=>array_keys($sites),default=>array_keys($proofs)},true) || !preg_match('/^[A-Za-z0-9 ._()-]{1,32}$/D',$label)) stop(400,'Check the reviewer name, mode, website and duration.');
        $id=strtoupper(bin2hex(random_bytes(5)));
        $code=strtoupper(bin2hex(random_bytes(10)));
        $end=$now+$duration*60;
        sql('INSERT INTO passes(id,label,mode,code,expires,project,approved) VALUES(?,?,?,?,?,?,?)',[$id,$label,$mode,digest($code),$end,$project,field('approval')?0:1]);
        $newCode=implode('-',str_split($code,5));
    }
    $passes=sql('SELECT id,label,mode,used,expires,project,approved,seen,activity FROM passes ORDER BY rowid DESC')->fetchAll(PDO::FETCH_ASSOC);
    $alerts=sql('SELECT * FROM alerts WHERE open=1 ORDER BY id DESC LIMIT 20')->fetchAll(PDO::FETCH_ASSOC);
    require __DIR__.'/owner.php';
    exit;
}
$viewer=digest($_COOKIE[VIEWER]??'');
$pass=sql('SELECT * FROM passes WHERE session=? AND expires>?',[$viewer,$now])->fetch(PDO::FETCH_ASSOC);
if (!$pass || ($root && isset($_GET['enter']))) {
    // After access ends, ask the browser to drop the website files that it kept.
    if (!$pass && $path==='/check' && isset($_COOKIE[VIEWER])) header('Clear-Site-Data: "cache"');
    if (!$root || isset($_GET['tile'])) stop(403,'Private preview. Open the invitation first.');
    require __DIR__.'/login.php';
    exit;
}
if ($path==='/check') {
    if (!hash_equals($pass['id'],param('id'))) stop(403);
    if ($pass['mode']==='site') deviceCheck($pass,$method);
    if ($method==='POST') stop(405);
    if (param('auto')==='1') checkTool($pass,true);
    if (param('auto')==='clicks' && $pass['approved']) pauseReview($pass,'clicks');
    stop($pass['approved']?204:202,'');
}
if ($pass['mode']==='site') {
    checkTool($pass,false);
    if ($pass['approved'] && deviceReady($pass)) serveSite($pass,$path,$method);
    // Only a page visit gets the waiting page. Files and data get nothing.
    if ($method==='POST' || !in_array(siteWants(),['','document'],true) || !in_array(strtolower(pathinfo($path,PATHINFO_EXTENSION)),['','html','htm'],true)) stop(403);
    require __DIR__.'/waiting.php';
    exit;
}
if ($inside) stop(405);
if ($pass['mode']==='proof') {
    if (!$root) stop(403);
    checkTool($pass,false);
    if ($pass['approved']) watchVisit($pass);
    if (!$pass['approved']) {
        if (isset($_GET['tile'])) stop(403);
        require __DIR__.'/waiting.php';
        exit;
    }
    require __DIR__.'/proof.php';
    exit;
}
if ($pass['mode']!=='stream' || !$configured) stop(403);
if($path==='/grant'){
    if($method!=='POST'||field('id')!==$pass['id']||!preg_match('/^[a-f0-9]{32}$/D',field('tab')))stop(403);
    if($action==='end'){
        endPass($pass['id'],'Ended by reviewer');
        cookie(VIEWER,'',1);
        control('kill',$pass['id']);
        stop(204,'');
    }
    checkTool($pass,field('auto')==='yes');
    if(!$pass['approved'])stop(202,'Waiting for approval');
    $lease=digest(field('tab'));
    if($pass['activity'] && $pass['activity']<=$now-300)stop(403);
    $last=field('active')==='yes'||!$pass['activity']?$now:$pass['activity'];
    $w=sql('UPDATE passes SET lease=?,seen=?,activity=? WHERE id=? AND (lease IS NULL OR lease=? OR seen<?)',[$lease,$now,$last,$pass['id'],$lease,$now-36]);
    if(!$w->rowCount())stop(409);
    $round=approvalRound($pass['id']);
    watchStream($pass,$round);
    if(!$pass['approved'])stop(202,'Paused');
    $grant=['op'=>'view','round'=>$round,'pace'=>limitRules()[0]['pages'],'origin'=>'https://'.$_SERVER['HTTP_HOST'],'id'=>$pass['id'],'label'=>$pass['label'],
        'project'=>$pass['project'],'lease'=>$lease,'exp'=>min($pass['expires'],$now+16),'end'=>$pass['expires']];
    jsonReply(['ticket'=>ticket($grant)]);
}
if(!$root||isset($_GET['tile']))stop(403);
require __DIR__.'/viewer.php';
