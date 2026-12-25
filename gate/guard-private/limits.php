<?php
declare(strict_types=1);
// Limits and owner alerts for robotic browsing. Loaded by guard.php after the database opens.

// Each rule is [count, seconds]: reaching the count within that time pauses the review.
// These defaults are public. Set your own in limits.json, which stays private to the installation.
const LIMITS = ['pages'=>[[5,20],[7,60],[30,600]],'images'=>[[90,60],[400,86400]],'site'=>[[8,20],[15,60],[60,600]]];
const REASONS = [
    'pages'=>'Opened pages faster than a person normally reads them',
    'clicks'=>'Clicked in several places without moving the mouse between them',
    'tool'=>'The browser identified itself as an automation tool',
    'direct'=>'Requested page images without opening the page',
    'site'=>'Opened pages faster than a person normally reads them',
    'collect'=>'Tried to collect the website files with a script or tool',
    'device'=>'Someone tried to use this invitation on another device',
    'images'=>'Loaded more page images than this installation allows',
];
$db->exec("CREATE TABLE IF NOT EXISTS visits(pass TEXT, page TEXT, layout TEXT, kind TEXT, round INTEGER, at INTEGER);
CREATE INDEX IF NOT EXISTS visits_pass ON visits(pass,at);
CREATE TABLE IF NOT EXISTS rounds(pass TEXT PRIMARY KEY, n INTEGER);
CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY, pass TEXT, label TEXT, reason TEXT, paused INTEGER, at INTEGER, open INTEGER, mail TEXT);");

// Each owner approval starts a new round. Limits only count what happened in the current one.
function approvalRound(string $id): int {
    return (int)sql('SELECT n FROM rounds WHERE pass=?',[$id])->fetchColumn();
}
// Returns the rules in use, and whether limits.json was readable. Bad values fall back to the defaults.
function limitRules(): array {
    $file=__DIR__.'/limits.json';
    $own=is_file($file)?json_decode(file_get_contents($file),true):[];
    $valid=is_array($own);
    $rules=LIMITS;
    foreach($valid?$own:[] as $kind=>$list){
        $good=isset(LIMITS[$kind]) && is_array($list) && $list!==[] && array_is_list($list);
        foreach($good?$list:[] as $rule)$good=$good && is_array($rule) && array_is_list($rule) && count($rule)===2 &&
            is_int($rule[0]) && is_int($rule[1]) && $rule[0]>1 && $rule[1]>0;
        if($good)$rules[$kind]=$list;
        else $valid=false;
    }
    return [$rules,$valid];
}
function approveReview(string $id): void {
    $done=sql('UPDATE passes SET approved=1,activity=NULL WHERE id=? AND used IS NOT NULL AND approved=0',[$id]);
    if(!$done->rowCount())return;
    sql('INSERT INTO rounds VALUES(?,1) ON CONFLICT(pass) DO UPDATE SET n=n+1',[$id]);
    sql('UPDATE alerts SET open=0 WHERE pass=?',[$id]);
}
// Pauses the review and tells the owner. The conditional update makes parallel requests raise one alert.
function pauseReview(array &$pass, string $reason): void {
    $paused=sql('UPDATE passes SET approved=0 WHERE id=? AND approved=1',[$pass['id']])->rowCount()===1;
    $pass['approved']=0;
    if($paused)raiseAlert($pass,$reason,true);
}
function raiseAlert(array $pass, string $reason, bool $paused): void {
    global $now;
    $reason=isset(REASONS[$reason])?$reason:'pages';
    sql('INSERT INTO alerts(pass,label,reason,paused,at,open,mail) VALUES(?,?,?,?,?,1,?)',[$pass['id'],$pass['label'],$reason,(int)$paused,$now,'']);
    $row=(int)$GLOBALS['db']->lastInsertId();
    $to=alertAddress();
    if(!$to)return;
    $text='Reviewer: '.$pass['label']."\r\nInvitation: ".$pass['id']."\r\nTime: ".prettyTime($now)."\r\nReason: ".REASONS[$reason]."\r\n\r\n".
        ($paused?'The review is paused. ':'The reviewer is still waiting for your first approval. ').
        "Open your DemoVeil dashboard to approve or revoke it.\r\n";
    $sent=function_exists('mail') && @mail($to,'DemoVeil: check a reviewer',$text,"Content-Type: text/plain; charset=utf-8");
    sql('UPDATE alerts SET mail=? WHERE id=?',[$sent?'sent':'failed',$row]);
}
function alertAddress(): string {
    $file=__DIR__.'/alert-email.txt';
    $to=is_file($file)?trim(file_get_contents($file)):'';
    return filter_var($to,FILTER_VALIDATE_EMAIL)?$to:'';
}
// Tools that announce themselves. A tool can hide this, so it is only one signal.
// It is raised once per invitation: approving afterwards is the owner's informed choice.
function checkTool(array &$pass, bool $reported): void {
    $ua=$_SERVER['HTTP_USER_AGENT']??'';
    if(!$reported && $ua!=='' && !preg_match('~Headless|(?<!cu)bot\b|crawler|spider|curl/|wget|python|httpx|axios|undici|node-fetch|go-http|java/|okhttp|playwright|puppeteer|selenium|phantomjs|GPT|Claude~i',$ua))return;
    if(sql("SELECT 1 FROM alerts WHERE pass=? AND reason='tool'",[$pass['id']])->fetchColumn())return;
    if($pass['approved'])pauseReview($pass,'tool');
    else raiseAlert($pass,'tool',false);
}
// Visual review: every page and image passes through here before anything is sent.
// Requests are recorded before they are counted, so parallel requests cannot slip under a limit.
function watchVisit(array &$pass): void {
    global $now;
    $pages=proofSite((string)$pass['project'])['pages']??[];
    $page=param('page')?:(string)array_key_first($pages);
    if(!isset($pages[$page]))return;
    $layout=param('size')==='phone'?'phone':'desktop';
    $id=$pass['id'];
    $round=approvalRound($id);
    $kind='images';
    if(isset($_GET['tile'])){
        if(!sql("SELECT 1 FROM visits WHERE pass=? AND page=? AND layout=? AND kind<>'images'",[$id,$page,$layout])->fetchColumn()){
            pauseReview($pass,'direct');
            return;
        }
    }else{
        // Phones load a page twice when the layout switches. Count that as one visit.
        $last=sql("SELECT page,at FROM visits WHERE pass=? AND kind<>'images' ORDER BY rowid DESC LIMIT 1",[$id])->fetch(PDO::FETCH_ASSOC);
        $kind=$last && $last['page']===$page && $last['at']>=$now-3?'again':'pages';
    }
    sql('INSERT INTO visits VALUES(?,?,?,?,?,?)',[$id,$page,$layout,$kind,$round,$now]);
    if($kind==='again')return;
    foreach(limitRules()[0][$kind] as [$count,$seconds]){
        $n=(int)sql('SELECT COUNT(*) FROM visits WHERE pass=? AND kind=? AND round=? AND at>?',[$id,$kind,$round,$now-$seconds])->fetchColumn();
        if($n>=$count){pauseReview($pass,$kind);return;}
    }
}
// Real website: counts pages only, because one page can load any number of files.
function watchSite(array &$pass, string $page): void {
    global $now;
    $round=approvalRound($pass['id']);
    sql('INSERT INTO visits VALUES(?,?,?,?,?,?)',[$pass['id'],$page,'','site',$round,$now]);
    foreach(limitRules()[0]['site'] as [$count,$seconds]){
        // Opening the same page again, such as a refresh, is counted once.
        $n=(int)sql("SELECT COUNT(DISTINCT page||' '||(at/?)) FROM visits WHERE pass=? AND kind='site' AND round=? AND at>?",[$seconds>60?60:$seconds,$pass['id'],$round,$now-$seconds])->fetchColumn();
        if($n>=$count){pauseReview($pass,'site');return;}
    }
}
// Interactive stream: the renderer sees every click and page. It reports to this server directly.
function watchStream(array &$pass, int $round): void {
    $hold=control('pulse',$pass['id'])['hold']??null;
    if(is_array($hold) && ($hold['round']??-1)>=$round)pauseReview($pass,(string)($hold['reason']??''));
}
function tidyLimits(): void {
    global $now;
    sql('DELETE FROM visits WHERE pass NOT IN (SELECT id FROM passes)');
    sql('DELETE FROM rounds WHERE pass NOT IN (SELECT id FROM passes)');
    sql('DELETE FROM alerts WHERE at<?',[$now-30*86400]);
}
