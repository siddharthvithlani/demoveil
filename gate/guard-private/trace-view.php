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
if($sites): ?>
<section class="card" id="trace"><h2>Trace a leaked picture</h2>
<p>Finds the hidden mark when the printed name was painted over or cropped out. Use the sharpest copy you have. The picture stays in this browser. Only measurements are sent to your server.</p>
<div class="formrow">
<label>Leaked picture<input type="file" id="leak" accept="image/*"></label>
<label>Website<select id="leaksite"></select></label>
<label>Page<select id="leakpage"></select></label></div>
<div class="row"><span id="leakstatus" role="status"></span><button type="button" id="leakgo">Find the reviewer</button></div>
<div id="leakfound"></div></section>
<script>
const traceSites=<?= json_encode($sites,JSON_HEX_TAG|JSON_THROW_ON_ERROR) ?>;
<?php readfile(__DIR__.'/trace.js') ?>
</script>
<?php endif ?>
