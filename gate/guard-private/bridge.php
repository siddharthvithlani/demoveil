<?php
declare(strict_types=1);
// The interactive stream is optional. Without stream-url.txt the dashboard offers pictures only.
$stream=is_file(__DIR__.'/stream-url.txt')?rtrim(trim((string)file_get_contents(__DIR__.'/stream-url.txt')),'/'):'';
$pair=is_file(__DIR__.'/pair.key')?trim((string)file_get_contents(__DIR__.'/pair.key')):'';
$configured=preg_match('~^https://[a-zA-Z0-9.-]+$~D',$stream) && preg_match('/^[0-9a-f]{64}$/D',$pair);
function ticket(array $data): string {
    global $pair;
    $payload=rtrim(strtr(base64_encode(json_encode($data,JSON_THROW_ON_ERROR)),'+/','-_'),'=');
    return $payload.'.'.hash_hmac('sha256',$payload,$pair);
}
function control(string $op, string $id=''): array {
    global $stream,$configured,$pair;
    if(!preg_match('/^[0-9a-f]{64}$/D',$pair))return ['ok'=>false,'message'=>'Add pair.key to guard-private. Run maintenance/keygen.py on your computer to make one.'];
    if(!$configured)return ['ok'=>false,'message'=>'Set the streaming HTTPS address in guard-private/stream-url.txt first.'];
    if(!function_exists('curl_init'))return ['ok'=>false,'message'=>'Enable the PHP cURL extension.'];
    if($op==='test'){
        foreach(['/package.json','/pair.key','/app.js'] as $file){
            $probe=curl_init($stream.$file);
            curl_setopt_array($probe,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>6,
                CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS]);
            curl_exec($probe);
            $status=curl_getinfo($probe,CURLINFO_HTTP_CODE);
            if(!in_array($status,[403,404],true)){
                return ['ok'=>false,'message'=>$status===0?'Cannot reach the stream hostname. Check HTTPS, PHP outbound connections and the Node app.':
                'Safety check failed for '.$file.'. Stop the deployment. Check the stream document root and rotate the pairing key if exposed.'];
            }
        }
    }
    $request=curl_init($stream.'/control');
    curl_setopt_array($request,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode(['ticket'=>ticket(['op'=>$op,'id'=>$id,'exp'=>time()+40])]),
        CURLOPT_HTTPHEADER=>['Content-Type: application/json'],CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>$op==='test'?40:4,
        CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS]);
    $data=curl_exec($request);
    $out=is_string($data)?json_decode($data,true):null;
    $status=curl_getinfo($request,CURLINFO_HTTP_CODE);
    if(!is_array($out)||!isset($out['ok']))return ['ok'=>false,'message'=>$status===403?'Check the two pairing keys and server clocks.':'Could not reach the renderer. Check its HTTPS address, Node app, PHP cURL, and host timeout.'];
    return $out;
}
$deployment=digest($stream.'|'.$pair);
function readyProjects(): array {
    global $deployment,$configured;
    if(!$configured)return [];
    $result=sql('SELECT list FROM checks WHERE deployment=?',[$deployment])->fetchColumn();
    return $result?json_decode($result,true):[];
}
function jsonReply(array $data): never {
    header('Content-Type: application/json');
    exit(json_encode($data,JSON_THROW_ON_ERROR));
}

