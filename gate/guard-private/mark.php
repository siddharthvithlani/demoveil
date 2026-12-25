<?php
declare(strict_types=1);
// Paints the reviewer's name and invitation ID into an image before it leaves PHP.
//
// Position, angle and strength come from a random key that this installation made for itself,
// so reading this file does not reveal them. They depend on the tile number only, not on the
// reviewer or page: reloading, using a second invitation or comparing headers across pages
// gives marks in the same places, which leaves nothing clean to combine.
function markStamp(array $lines, float $angle=0): GdImage {
    $cw=imagefontwidth(5);
    $chars=max(array_map('strlen',$lines));
    $stamp=imagecreatetruecolor($cw*$chars+10,18*count($lines)+6);
    imagefill($stamp,0,0,imagecolorallocate($stamp,28,28,78));
    foreach($lines as $n=>$line)
        imagestring($stamp,5,5+intdiv(($chars-strlen($line))*$cw,2),4+18*$n,$line,imagecolorallocate($stamp,255,255,255));
    return $angle?imagerotate($stamp,$angle,imagecolorallocatealpha($stamp,0,0,0,127)):$stamp;
}
function paintMarks(GdImage $im, string $label, string $id, string $layout, int $tile): void {
    $key=installKey();
    $w=imagesx($im); $ht=imagesy($im);
    $phone=$layout==='phone';
    $size=$phone?1.75:1; $pitch=$phone?480:320; $cols=max(1,(int)round($w/($phone?780:480)));
    for($r=0;$r===0||$r*$pitch+$pitch/2<$ht;$r++){
        for($c=0;$c<$cols;$c++){
            $rand=array_values(unpack('n4',hash_hmac('sha256',"mark|$layout|$tile|$r|$c",$key,true)));
            [$dx,$dy,$turn,$strength]=array_map(static fn(int $n): float => $n/65535,$rand);
            $stamp=markStamp([$label,$id],12+$turn*14);
            // Short images get one level line, which stays readable where a tilted mark would not fit.
            if(imagesy($stamp)*$size>$ht)$stamp=markStamp([$label.' / '.$id]);
            $scale=min($size,$w/imagesx($stamp),$ht/imagesy($stamp));
            $sw=max(1,(int)(imagesx($stamp)*$scale)); $sh=max(1,(int)(imagesy($stamp)*$scale));
            $stamp=imagescale($stamp,$sw,$sh);
            $x=(int)(($c+.25+$dx*.5)*$w/$cols-$sw/2);
            $y=(int)(($r+.3+$dy*.4)*$pitch-$sh/2);
            $x=max(0,min($w-$sw,$x)); $y=max(0,min($ht-$sh,$y));
            $copy=imagecreatetruecolor($sw,$sh);
            imagecopy($copy,$im,0,0,$x,$y,$sw,$sh);
            imagecopy($copy,$stamp,0,0,0,0,$sw,$sh);
            imagecopymerge($im,$copy,$x,$y,0,0,$sw,$sh,20+(int)round($strength*8));
        }
    }
}
