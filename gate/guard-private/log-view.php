<?php
$find=substr(trim(param('find')),0,64);
$log=findInvitations($find,201);
$when=static fn(?int $t): string => $t?prettyTime($t,'d M Y, H:i'):'Not recorded';
?>
<style>
.log{width:100%;margin-top:18px;border-collapse:collapse;font-size:14px}.log th{text-align:left;font-size:12px;color:#646987}.log th,.log td{padding:9px 10px 9px 0;border-top:1px solid #e4e6ef;vertical-align:top}.log td{overflow-wrap:anywhere}
.find{display:flex;gap:10px;align-items:center}.find input{margin:0}.find button{flex:none}
@media(max-width:620px){.log,.log tbody,.log tr,.log td{display:block}.log thead{display:none}.log td{border:0;padding:2px 0}.log tr{border-top:1px solid #e4e6ef;padding:12px 0;display:block}}
</style>
<section class="card" id="log"><h2>Invitation log</h2>
<p>Every invitation stays here after it ends. If an image leaks, search for the name or ID printed on it.</p>
<form class="find" method="get" action="<?= BASE ?>/manage/#log"><input type="search" name="find" value="<?= h($find) ?>" maxlength="64" aria-label="Name or invitation ID" placeholder="Name or invitation ID"><button>Search</button><?php if($find!==''): ?><a href="<?= BASE ?>/manage/#log">Show all</a><?php endif ?></form>
<?php if(!$log): ?><p><?= $find===''?'No invitations yet.':'No invitation matches. Check the ID on the image character by character.' ?></p>
<?php else: ?>
<table class="log"><thead><tr><th>Reviewer</th><th>Review</th><th>Created</th><th>Code used</th><th>Ended</th></tr></thead><tbody>
<?php foreach(array_slice($log,0,200) as $row): ?>
<tr><td><strong><?= h($row['label']) ?></strong><small><?= h($row['id']) ?></small></td>
<td><?= MODES[$row['mode']] ?><small><?= h(projectName((string)$row['project'])) ?></small><?php if($row['mode']==='site'): ?><details><summary>Hidden mark</summary><small><?= siteMark($row['id']) ?></small></details><?php endif ?></td>
<td><?= $when($row['created']) ?></td>
<td><?= $row['claimed']?$when($row['claimed']):'Never' ?></td>
<td><?= $row['ended']?h((string)$row['reason']).'<small>'.$when($row['ended']).'</small>':'Still open' ?></td></tr>
<?php endforeach ?>
</tbody></table>
<?php if(count($log)>200): ?><small>Showing the newest 200. Search to find older invitations.</small><?php endif ?>
<?php endif ?></section>
