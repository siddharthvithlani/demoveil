<?php
declare(strict_types=1);
// A second mark that is too faint to see: a checkerboard of cells, each a touch lighter or darker.
// Which cells are which comes from this installation's random key and the invitation, so it
// can be recognised here but not predicted from this source code.
const HIDDEN_CELL=12;
const HIDDEN_ALPHA=126;
// One byte per cell, row by row. The low bit decides lighter or darker.
function hiddenCells(string $key, string $id, string $place, int $count): string {
    $seed=hash_hmac('sha256',"hidden|$id|$place",$key,true);
    $out='';
    for($n=0;strlen($out)<$count;$n++)$out.=hash('sha512',$seed.pack('N',$n),true);
    return substr($out,0,$count);
}
function paintHidden(GdImage $im, string $id, string $place): void {
    $cols=intdiv(imagesx($im)-1,HIDDEN_CELL)+1; $rows=intdiv(imagesy($im)-1,HIDDEN_CELL)+1;
    $cells=hiddenCells(installKey(),$id,$place,$cols*$rows);
    $small=imagecreatetruecolor($cols,$rows);
    imagealphablending($small,false);
    $shade=[imagecolorallocatealpha($small,0,0,0,HIDDEN_ALPHA),imagecolorallocatealpha($small,255,255,255,HIDDEN_ALPHA)];
    for($y=0,$n=0;$y<$rows;$y++)for($x=0;$x<$cols;$x++,$n++)imagesetpixel($small,$x,$y,$shade[ord($cells[$n])&1]);
    imagealphablending($im,true);
    imagecopyresized($im,$small,0,0,0,0,$cols*HIDDEN_CELL,$rows*HIDDEN_CELL,$cols,$rows);
}
function hiddenPlace(string $project, string $page, string $layout, int $tile): string { return "$project|$page|$layout|$tile"; }

// Compares brightness differences measured in a leaked picture with every invitation's cells.
// $tiles: tile number => one signed byte per cell, 0 where nothing was measured.
// The score is in standard deviations. For an invitation that did not get the picture it
// behaves like a random number around 0, whatever the picture shows, so 6 is about 1 in a billion.
const HIDDEN_FOUND=6.0;
function hiddenScores(string $project, string $page, string $layout, array $tiles): array {
    $key=installKey(); $scores=[];
    $values=array_map(static fn(string $s): array => array_values(unpack('c*',$s)),$tiles);
    $power=0;
    foreach($values as $v)foreach($v as $n)$power+=$n*$n;
    if(!$power)return [];
    foreach(sql("SELECT id FROM invitations WHERE project=? AND mode='proof'",[$project])->fetchAll(PDO::FETCH_COLUMN) as $id){
        $sum=0;
        foreach($values as $tile=>$v){
            $cells=hiddenCells($key,(string)$id,hiddenPlace($project,$page,$layout,(int)$tile),count($v));
            foreach($v as $n=>$x)if($x)$sum+=ord($cells[$n])&1?$x:-$x;
        }
        $scores[(string)$id]=$sum/sqrt($power);
    }
    arsort($scores);
    return $scores;
}
