<?php
$sites=[];
foreach($proofs as $id=>$name){
    $entry=['name'=>$name,'pages'=>[]];
    foreach(proofSite((string)$id)['pages'] as $page=>$title)foreach(['desktop','phone'] as $layout){
        $file=__DIR__."/proofs/$id/$page-$layout.json";
        $tiles=is_file($file)?json_decode((string)file_get_contents($file),true)['tiles']??null:null;
        if($tiles)$entry['pages'][]=['page'=>(string)$page,'title'=>$title,'size'=>$layout,'tiles'=>count($tiles)];
    }
    if($entry['pages'])$sites[$id]=$entry;
}
$real=siteProjects();
if($sites||$real): ?>
<section class="card" id="trace"><h2>Trace a leaked picture</h2>
<p>Finds whose demo a screenshot came from. Use the original file, not a photo of a screen. The picture stays in this browser. Only measurements are sent to your server.</p>
<?php if($sites&&$real): ?><div class="row" style="justify-content:flex-start"><label class="ch"><input type="radio" name="leakkind" value="screen" checked>Screenshot of a real website demo</label><label class="ch"><input type="radio" name="leakkind" value="pictures">Clickable pictures demo</label></div><?php endif ?>
<div class="formrow">
<label>Leaked picture<input type="file" id="leak" accept="image/*"></label>
<?php if($sites): ?><label class="forpictures">Website<select id="leaksite"></select></label>
<label class="forpictures">Page<select id="leakpage"></select></label><?php endif ?></div>
<?php if($sites&&$real): ?><style>#trace:has([value=screen]:checked) .forpictures{display:none}</style><?php endif ?>
<div class="row"><span id="leakstatus" role="status"></span><button type="button" id="leakgo">Find the reviewer</button></div>
<div id="leakfound"></div></section>
<script>
const traceSites=<?= json_encode($sites,JSON_HEX_TAG|JSON_THROW_ON_ERROR) ?>;
const screenShared=<?= json_encode(array_map(static fn(string $c): int => ord($c)&1?1:-1,str_split(screenShared()))) ?>;
<?php readfile(__DIR__.'/screen.js') ?>
<?php readfile(__DIR__.'/trace.js') ?>
</script>
<?php endif ?>
