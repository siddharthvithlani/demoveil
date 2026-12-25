<?php
declare(strict_types=1);
// The hidden mark of the real website: a layer over the whole screen, too faint to see.
//
// The website itself moves and changes, so there is no original to compare a screenshot with.
// Instead, one square of cells repeats across the screen. Half of the cells are the same for every
// invitation of this installation and show the dashboard where the squares are and how large.
// The other half depend on the invitation. Someone who edits the page can remove the layer.
const SCREEN_CELL=12;
const SCREEN_SIDE=32;
// One byte per cell. The low bit decides lighter or darker.
function screenShared(): string { return hiddenCells(installKey(),'','screen',SCREEN_SIDE**2); }
function screenCells(string $key, string $shared, string $id): string {
    $own=hiddenCells($key,$id,'screen',SCREEN_SIDE**2);
    for($n=0;$n<SCREEN_SIDE**2;$n++)if(screenOwn($n))$shared[$n]=$own[$n];
    return $shared;
}
function screenOwn(int $n): bool { return (intdiv($n,SCREEN_SIDE)+$n)%2===1; }
function screenPicture(string $id): string {
    $cells=screenCells(installKey(),screenShared(),$id);
    $rows='';
    for($n=0;$n<SCREEN_SIDE**2;$n++)$rows.=($n%SCREEN_SIDE?'':"\0").(ord($cells[$n])&1?"\xff\xff\xff\x02":"\0\0\0\x02");
    $part=static fn(string $type, string $data): string => pack('N',strlen($data)).$type.$data.pack('N',crc32($type.$data));
    return "\x89PNG\r\n\x1a\n".$part('IHDR',pack('NN',SCREEN_SIDE,SCREEN_SIDE)."\x08\x06\0\0\0").$part('IDAT',(string)gzcompress($rows,9)).$part('IEND','');
}
function screenLayer(string $id): string {
    $style='all:initial;position:fixed;left:0;top:0;width:100%;height:100%;height:100lvh;z-index:2147483647;pointer-events:none;will-change:transform;image-rendering:pixelated;'.
        'background:url(data:image/png;base64,'.base64_encode(screenPicture($id)).') 0 0/'.SCREEN_CELL*SCREEN_SIDE.'px';
    return '<script>(s=>{const e=document.createElement("div");e.setAttribute("aria-hidden","true");e.style.cssText=s;document.documentElement.append(e)})('.json_encode($style,JSON_HEX_TAG|JSON_UNESCAPED_SLASHES).')</script>';
}
// Compares the cells measured in a leaked screenshot with every real-website invitation.
// The score works like the one in hiddenScores().
function screenScores(string $sent): array {
    $values=array_values(unpack('c*',$sent)); $power=0;
    foreach($values as $n=>$x)if(screenOwn($n))$power+=$x*$x;
    if(!$power)return [];
    $key=installKey(); $scores=[];
    foreach(sql("SELECT id FROM invitations WHERE mode='site'")->fetchAll(PDO::FETCH_COLUMN) as $id){
        $cells=hiddenCells($key,(string)$id,'screen',SCREEN_SIDE**2); $sum=0;
        foreach($values as $n=>$x)if(screenOwn($n))$sum+=ord($cells[$n])&1?$x:-$x;
        $scores[(string)$id]=$sum/sqrt($power);
    }
    arsort($scores);
    return $scores;
}
