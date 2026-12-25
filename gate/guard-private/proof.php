<?php
declare(strict_types=1);
$site=proofSite((string)$pass['project']);
if (!$site) stop(503,'Visual mode is not configured.');
$pages=$site['pages'];
$page=param('page') ?: (string)array_key_first($pages);
if (!isset($pages[$page])) stop(404);
$layout=param('size')==='phone'?'phone':'desktop';
$stem=__DIR__.'/proofs/'.$pass['project'].'/'.$page.'-'.$layout;
if (!is_file($stem.'.json') || !function_exists('imagecreatefromwebp') || !function_exists('imagewebp')) stop(503,'Visual mode is not configured.');
$data=json_decode(file_get_contents($stem.'.json'),true,512,JSON_THROW_ON_ERROR);
$mark=$pass['label'].' / '.$pass['id'];
if (isset($_GET['tile'])) {
    $i=param('tile');
    if (!preg_match('/^[0-9]{1,3}$/D',$i) || !isset($data['tiles'][$i])) stop(404);
    $im=imagecreatefromwebp($stem.'-'.$i.'.webp');
    if (!$im) stop(503);
    require __DIR__.'/mark.php';
    require_once __DIR__.'/hidden.php';
    paintHidden($im,$pass['id'],hiddenPlace((string)$pass['project'],$page,$layout,(int)$i));
    paintMarks($im,$pass['label'],$pass['id'],$layout,(int)$i);
    header('Content-Type: image/webp');
    imagewebp($im,null,88);
    exit;
}
html();
?>
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= h($pages[$page]) ?> · Private review</title>
<?php if(!isset($_GET['size'])): ?>
<script>if(innerWidth<800){const u=new URL(location.href);u.searchParams.set('size','phone');location.replace(u)}</script>
<?php endif ?>
<style>
*{box-sizing:border-box}
body{margin:0;background:#e4e6ef;font:14px system-ui,sans-serif;color:#fff}
header{position:sticky;top:0;z-index:2;background:#111132;display:flex;align-items:center;gap:16px;padding:8px 2.5%;min-height:54px;box-shadow:0 2px 8px #11113222}
strong{white-space:nowrap} small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#c7c6e4}
select,button{font:inherit;color:inherit;background:#28274f;border:1px solid #555477;border-radius:6px;min-height:36px;padding:5px 9px;cursor:pointer}
form{margin-left:auto;display:flex;gap:8px}
main{position:relative;margin:auto;max-width:<?= $layout==='phone'?440:1600 ?>px;background:white;box-shadow:0 0 18px #11113210}
img{width:100%;display:block;height:auto}
main a{position:absolute;display:block}
main a:hover,main a:focus-visible{outline:2px solid #da3438;background:#ff616117;border-radius:4px}
#hint{text-align:center;background:#302f60;font-size:13px;padding:7px 12px}
@media(max-width:740px){header{gap:6px;padding:7px 9px;font-size:13px}select{padding:3px;max-width:113px}small{display:none}form{gap:5px}strong{font-size:12px}}
@media(max-width:365px){strong{display:none}form{margin:auto}}
</style></head>
<body>
<header><strong>Private review</strong><small><?= h($mark) ?></small>
<form action="<?= BASE ?>/" method="get">
<select aria-label="Page" name="page" onchange="this.form.submit()">
<?php foreach($pages as $key=>$title): ?><option value="<?= $key ?>" <?= $key===$page?'selected':'' ?>><?= h($title) ?></option><?php endforeach ?>
</select>
<select aria-label="Layout" name="size" onchange="this.form.submit()">
<option value="desktop" <?= $layout==='desktop'?'selected':'' ?>>Desktop</option>
<option value="phone" <?= $layout==='phone'?'selected':'' ?>>Phone</option></select>
<noscript><button>Go</button></noscript></form></header>
<div id="hint">Page links work in this visual preview. Forms and animations are shown as images.</div>
<main aria-label="<?= h($pages[$page]) ?> design">
<?php foreach($data['tiles'] as $i=>[$w,$height]): ?>
<img src="<?= BASE ?>/?page=<?= $page ?>&amp;size=<?= $layout ?>&amp;tile=<?= $i ?>" width="<?= $w ?>" height="<?= $height ?>" alt="<?= $i===0?h($pages[$page]).' visual preview':'' ?>" <?= $i>1?'loading="lazy"':'' ?>>
<?php endforeach ?>
<?php foreach($data['links'] as $link):
    if (!isset($pages[$link['to']])) continue;
    $dest=BASE.'/?page='.$link['to'].'&size='.$layout.($link['anchor']?'&section='.rawurlencode($link['anchor']):'');
?>
<a href="<?= h($dest) ?>" aria-label="<?= h($pages[$link['to']]) ?>" style="left:<?= $link['x']*100 ?>%;top:<?= $link['y']*100 ?>%;width:<?= $link['w']*100 ?>%;height:<?= $link['h']*100 ?>%"></a>
<?php endforeach ?>
</main>
<?php if(isset($data['ids'][param('section')])): ?>
<script>const box=document.querySelector('main');scrollTo(0,box.offsetTop+box.offsetHeight*<?= (float)$data['ids'][param('section')] ?>-60)</script>
<?php endif; require __DIR__.'/watch.php' ?>
</body></html>
