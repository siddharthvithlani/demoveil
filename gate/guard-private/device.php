<?php
declare(strict_types=1);
// Locks a real-website invitation to one device.
//
// The first browser that uses the code makes a key pair that it cannot export. The page signs a
// fresh challenge every few seconds. Copying the session cookie to another device is not enough,
// because that device cannot sign and access stops when the last signature is too old.
const DEVICE_FRESH=90;
$db->exec('CREATE TABLE IF NOT EXISTS devices(pass TEXT PRIMARY KEY, key TEXT, browser TEXT, proved INTEGER)');

function deviceRow(string $id): array|false { return sql('SELECT * FROM devices WHERE pass=?',[$id])->fetch(PDO::FETCH_ASSOC); }
// Browser name, system and whether it sends Sec-Fetch headers, without version numbers, which can change during a review.
function deviceBrowser(): string {
    $agent=preg_replace('~\d+([._]\d+)*~','',(string)($_SERVER['HTTP_USER_AGENT']??''));
    return digest($agent.'|'.(isset($_SERVER['HTTP_SEC_FETCH_DEST'])?'1':'0'));
}
function deviceReady(array $pass): bool {
    global $now;
    $row=deviceRow($pass['id']);
    return $row && $row['proved']>$now-DEVICE_FRESH && hash_equals($row['browser'],deviceBrowser());
}
function deviceChallenge(string $id, int $slot): string { return hash_hmac('sha256',"device|$id|$slot",installKey()); }
// Signature check for P-256, from the browser's raw format.
function deviceSigned(string $key, string $message, string $signature): bool {
    $point=base64_decode($key,true); $raw=base64_decode($signature,true);
    if($point===false||strlen($point)!==65||$point[0]!=="\x04"||$raw===false||strlen($raw)!==64)return false;
    $pem="-----BEGIN PUBLIC KEY-----\n".chunk_split(base64_encode(hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200').$point),64,"\n")."-----END PUBLIC KEY-----\n";
    $number=static function(string $n): string {
        $n=ltrim($n,"\0");
        if($n===''||ord($n[0])>127)$n="\0".$n;
        return "\x02".chr(strlen($n)).$n;
    };
    $both=$number(substr($raw,0,32)).$number(substr($raw,32));
    return openssl_verify($message,"\x30".chr(strlen($both)).$both,$pem,OPENSSL_ALGO_SHA256)===1;
}
// Answers the page's regular check. 204: go on. 202: waiting for approval. 409: another device. 403: ended.
function deviceCheck(array &$pass, string $method): never {
    global $now;
    $id=$pass['id'];
    $slot=intdiv($now,30);
    header('X-Challenge: '.deviceChallenge($id,$slot));
    if(param('auto')==='1')checkTool($pass,true);
    if(param('auto')==='clicks' && $pass['approved'])pauseReview($pass,'clicks');
    if($method==='POST'){
        $given=field('challenge');
        $fresh=hash_equals(deviceChallenge($id,$slot),$given)||hash_equals(deviceChallenge($id,$slot-1),$given);
        $row=deviceRow($id);
        $key=$row?$row['key']:field('key');
        if(!$fresh)stop(425,'');
        if(!deviceSigned($key,$given,field('signature'))||($row && !hash_equals($row['browser'],deviceBrowser()))){
            // The other device gets nothing either way. Pause once, so that it cannot keep the real visitor out.
            if($pass['approved'] && !sql("SELECT 1 FROM alerts WHERE pass=? AND reason='device'",[$id])->fetchColumn())pauseReview($pass,'device');
            stop(409,'');
        }
        // Parallel first signatures: only one key is kept.
        sql('INSERT INTO devices VALUES(?,?,?,?) ON CONFLICT(pass) DO UPDATE SET proved=excluded.proved WHERE key=excluded.key',[$id,$key,deviceBrowser(),$now]);
        sql('UPDATE passes SET seen=? WHERE id=?',[$now,$id]);
    }
    stop($pass['approved']?204:202,'');
}
// $mode 'door' waits on this page until the device may enter. 'watch' runs inside the website.
function deviceScript(array $pass, string $mode): void {
    $set=['id'=>$pass['id'],'base'=>BASE,'mode'=>$mode,'left'=>max(0,$pass['expires']-time())*1000];
    echo '<script>('.siteRead(__DIR__.'/device.js').')('.json_encode($set,JSON_HEX_TAG|JSON_UNESCAPED_SLASHES).')</script>';
}
