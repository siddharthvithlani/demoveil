<?php
declare(strict_types=1);
// Still previews live in proofs/<website>/ with a site.json made by maintenance/capture.cjs.
function proofSite(string $id): ?array {
    if(!preg_match('/^[a-z0-9][a-z0-9-]{0,39}$/D',$id))return null;
    $file=__DIR__.'/proofs/'.$id.'/site.json';
    $site=is_file($file)?json_decode((string)file_get_contents($file),true):null;
    if(!is_array($site)||!is_string($site['name']??null)||!is_array($site['pages']??null)||!$site['pages'])return null;
    foreach($site['pages'] as $key=>$title)
        if(!preg_match('/^[a-z0-9][a-z0-9-]{0,59}$/D',(string)$key)||!is_string($title))return null;
    return $site;
}
function proofProjects(): array {
    if(!function_exists('imagecreatefromwebp')||!function_exists('imagewebp'))return [];
    $found=[];
    foreach(glob(__DIR__.'/proofs/*/site.json')?:[] as $file){
        $id=basename(dirname($file));
        if($site=proofSite($id))$found[$id]=$site['name'];
    }
    return $found;
}
function projectName(string $id): string {
    return proofSite($id)['name'] ?? siteSettings($id)['name'] ?? ucwords(str_replace('-',' ',$id));
}
