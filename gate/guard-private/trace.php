<?php
declare(strict_types=1);
// Owner only. guard.php includes this after checking the owner's session.
require_once __DIR__.'/hidden.php';
function traceTiles(string $project, string $page, string $layout): ?array {
    $site=proofSite($project);
    if(!$site||!isset($site['pages'][$page])||!in_array($layout,['desktop','phone'],true))return null;
    $file=__DIR__."/proofs/$project/$page-$layout.json";
    return is_file($file)?json_decode((string)file_get_contents($file),true)['tiles']??null:null;
}
function traceNames(array $scores): array {
    $found=[];
    foreach($scores as $id=>$score){
        if($score<HIDDEN_FOUND||count($found)>=10)break;
        $row=sql('SELECT label,created,ended,reason FROM invitations WHERE id=?',[(string)$id])->fetch(PDO::FETCH_ASSOC);
        $found[]=['id'=>(string)$id,'name'=>$row['label'],'score'=>round($score,1),'created'=>$row['created']?prettyTime((int)$row['created']):'','ended'=>$row['ended']?(string)$row['reason']:'Still open'];
    }
    return $found;
}
if($action==='trace'&&isset($_POST['screen'])){
    $raw=base64_decode(field('screen'),true);
    if($raw===false||strlen($raw)!==SCREEN_SIDE**2)stop(400);
    jsonReply(['found'=>traceNames(screenScores($raw))]);
}
if($action==='trace'){
    [$project,$page,$layout]=[field('project'),field('page'),field('size')];
    $known=traceTiles($project,$page,$layout);
    $sent=json_decode(field('cells'),true);
    if(!$known||!is_array($sent)||count($sent)>200)stop(400);
    $tiles=[];
    foreach($sent as $i=>$data){
        $raw=is_string($data)?base64_decode($data,true):false;
        if(!isset($known[$i])||$raw===false)stop(400);
        [$w,$ht]=getimagesize(__DIR__."/proofs/$project/$page-$layout-".(int)$i.'.webp')?:[0,0];
        if(strlen($raw)!==(int)(ceil($w/HIDDEN_CELL)*ceil($ht/HIDDEN_CELL)))stop(400);
        $tiles[$i]=$raw;
    }
    jsonReply(['found'=>traceNames(hiddenScores($project,$page,$layout,$tiles))]);
}
// The unmarked original of one tile, for the comparison in the owner's browser.
[$project,$page,$layout,$i]=[param('original'),param('page'),param('size'),param('tile')];
$known=traceTiles($project,$page,$layout);
if(!$known||!preg_match('/^[0-9]{1,3}$/D',$i)||!isset($known[$i]))stop(404);
header('Content-Type: image/webp');
readfile(__DIR__."/proofs/$project/$page-$layout-$i.webp");
exit;
