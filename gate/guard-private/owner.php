<?php require __DIR__.'/ui.php'; ?>
<body><main>
<style>
body{background:#f4f5fa}main{margin:34px auto 60px}header .brand{font-size:22px}.brand em{font-size:12px;color:#575294;background:#eceafd;padding:3px 7px;font-style:normal;border-radius:6px}
.card{margin:18px 0;padding:26px 30px}h1{font-size:32px}.check{color:#f9faff;background:#1d2053;border:0}.check small{color:#cccee8;max-width:600px;margin-top:4px}.check b{font-size:17px}.led{width:9px;height:9px;display:inline-block;border-radius:100%;background:#ffb757;margin-right:8px}.led.on{background:#45dfa8}.tag{background:#f0f0fc;padding:4px 10px;border-radius:6px;font-size:13px;color:#363679}.ch{display:flex;align-items:center;gap:9px}.ch input{min-height:0;width:18px;height:18px;margin:0;accent-color:#302c7d}
.formrow{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:12px}
@media(max-width:700px){.formrow{display:block}.card{padding:20px}.check button{width:100%}}
</style>
<header><div class="brand"><span class="mark">✓</span> DemoVeil <em>2.1</em></div>
<form method="post"><?= $csrf ?><button class="sub" name="action" value="logout">Sign out</button></form></header>
<?php if($newCode): ?>
<section class="card new" role="status">
<div class="kicker"><?= h($label) ?> · <?= MODES[$mode] ?> · <?= $id ?></div>
<h2>One-time code</h2><div class="row"><code id="code"><?= $newCode ?></code><button type="button" id="copy">Copy code</button></div>
<p>Share <strong id="url"></strong> and give the code separately. Save it now, before you refresh. It expires at <?= prettyTime($end) ?>.</p>
<script>document.getElementById('url').textContent=location.origin+'<?= BASE ?>/';
document.getElementById('copy').onclick=async function(){try{await navigator.clipboard.writeText(document.getElementById('code').textContent);this.textContent='Copied'}catch{this.textContent='Select and copy the code'}}</script>
</section>
<?php endif ?>
<div id="alerts" aria-live="polite">
<?php if($alerts): ?><section class="card"><h2>Check these reviewers</h2>
<?php foreach($alerts as $a): $live=in_array($a['pass'],array_column($passes,'id'),true); ?>
<div class="row pass"><div><strong><?= h($a['label']) ?></strong> <small><?= h($a['pass']) ?> · <?= prettyTime($a['at']) ?></small>
<p class="alert"><?= h(REASONS[$a['reason']]) ?>. <?= !$live?'This invitation has ended.':($a['paused']?'The review is paused until you approve it again below.':'Decide below whether to approve this reviewer.') ?></p>
<?php if($a['mail']==='failed'): ?><small>The alert email could not be sent. Ask your host about PHP mail.</small><?php endif ?></div>
<form method="post"><?= $csrf ?><input type="hidden" name="alert" value="<?= (int)$a['id'] ?>"><button class="sub" name="action" value="dismiss">Dismiss</button></form></div>
<?php endforeach ?></section><?php endif ?>
</div>
<?php if($stream!==''): ?>
<section class="card check row"><div><b><i class="led <?= $projects?'on':'' ?>"></i><?= $projects?'Streaming check passed':'Set up interactive streaming' ?></b>
<small><?php if(isset($result)): ?><?= $result['ok']?'Ready: '.h(implode(', ',array_map('projectName',$result['projects']))).'. Slowest capture took '.(int)$result['ms'].' ms.'.(!empty($result['failed'])?' Could not start: '.h(implode(', ',$result['failed'])).'.':'').' Try a private session to check motion and input delay.':h($result['message']) ?>
<?php elseif(!$configured): ?>Set the HTTPS address in stream-url.txt, then check the host.
<?php elseif(!$projects): ?>Test the connection, Chromium sandbox, WebGL and frame capture before inviting a client.
<?php else: ?>One active stream at a time. The check opens each website you added.<?php endif ?></small></div>
<form method="post" onsubmit="this.querySelector('button').textContent='Checking…'"><?= $csrf ?><button class="sub" name="action" value="test">Check host</button></form></section>
<?php endif ?>
<section class="card"><h1>Invite a reviewer</h1><p>The first browser to use a code claims it. The timer starts when you issue it.</p>
<form method="post"><?= $csrf ?>
<div class="grid">
<?php if($stream!==''): ?><label class="choice"><input type="radio" name="mode" value="stream" required <?= $projects?'checked':'disabled' ?>><span>Interactive stream<small>Review the working site remotely. The viewer receives watermarked frames. Five minutes of inactivity ends access.</small></span></label><?php endif ?>
<label class="choice"><input type="radio" name="mode" value="proof" required <?= !$proofs?'disabled':($projects?'':'checked') ?>><span>Clickable pictures<small>Browse desktop and phone images with page links. No live controls.<?= !$proofs?' Add pictures with maintenance/capture.cjs, and turn on GD with WebP.':'' ?></small></span></label>
<?php if($sites): ?><label class="choice"><input type="radio" name="mode" value="site" required <?= !$projects&&!$proofs?'checked':'' ?>><span>Real website, approved device only<small>The original site with every animation, on the one device you approve. That person receives the real code and can save it. Use it only for someone you trust.</small></span></label><?php endif ?>
</div>
<div class="formrow">
<label>Reviewer name<input name="label" required maxlength="32" pattern="[a-zA-Z0-9 ._\(\)\-]{1,32}" placeholder="e.g. Asha Rao" title="Use English letters, numbers, spaces, periods, parentheses, underscores or hyphens"></label>
<label>Website<select name="project"><?php foreach(array_unique([...$projects,...array_keys($proofs),...array_keys($sites)]) as $p): ?><option value="<?= h($p) ?>" data-modes="<?= in_array($p,$projects,true)?'stream ':'' ?><?= isset($proofs[$p])?'proof ':'' ?><?= isset($sites[$p])?'site':'' ?>"><?= h(projectName($p)) ?></option><?php endforeach ?></select></label>
<label>Access duration<select name="ttl"><?php foreach(TTL as $n=>$v): ?><option value="<?= $n ?>"><?= $v ?></option><?php endforeach ?></select></label></div>
<div class="row"><label class="ch"><input type="checkbox" name="approval" value="yes" checked>Ask me to approve the reviewer after login</label><button name="action" value="issue" <?= (!$projects&&!$proofs&&!$sites)?'disabled':'' ?>>Create code</button></div>
<small>The name and invitation ID stay in the log. They also appear on every image, except in the real website.</small>
</form></section>
<section class="card"><div class="row"><h2>Current invitations</h2><a href="<?= BASE ?>/manage/">Refresh</a></div>
<p>Status and alerts update every eight seconds. Revoking ends access at once. Robotic browsing pauses a review until you approve it again. <?= alertAddress()?'Alerts are also emailed to you.':'To get alerts by email, put your address in guard-private/alert-email.txt.' ?></p>
<?php if(!limitRules()[1]): ?><p class="alert">limits.json has a mistake, so the default limits are used for that part.</p><?php endif ?>
<div id="sessions">
<?php if(!$passes): ?><small>No pending or active reviews.</small><?php endif ?>
<?php foreach($passes as $row):
$streamMode=$row['mode']==='stream';
$pending=$row['used']&&!$row['approved'];
$paused=$pending&&in_array($row['id'],array_column(array_filter($alerts,fn($a)=>$a['paused']),'pass'),true);
$status=!$row['used']?'Unused':($pending?($paused?'Paused':'Needs approval'):(!$streamMode?'Opened':($row['activity']&&$row['activity']<=$now-300?'Idle timeout':($row['seen']>$now-14?'Viewer connected':'Claimed'))));
?>
<div class="row pass"><div><strong><?= h($row['label']) ?></strong>
<small><?= $row['id'] ?> · <?= MODES[$row['mode']] ?> · <?= h(projectName((string)$row['project'])) ?></small></div>
<div><span class="tag"><?= $status ?></span><small>Ends <?= prettyTime($row['expires']) ?></small></div>
<form method="post" onsubmit="return event.submitter.value!=='revoke'||confirm('Revoke this invitation now?')"><?= $csrf ?>
<input type="hidden" name="id" value="<?= $row['id'] ?>"><?php if($pending): ?><button name="action" value="approve">Approve</button> <?php endif ?><button class="sub revoke" name="action" value="revoke">Revoke</button></form></div>
<?php endforeach ?>
</div></section>
<?php require __DIR__.'/log-view.php'; require __DIR__.'/trace-view.php' ?>
</main>
<script>
function mode(){
 const chosen=document.querySelector('[name=mode]:checked')?.value??'proof';
 const list=document.querySelector('[name=project]');
 for(const o of list.options)o.hidden=o.disabled=!o.dataset.modes.split(' ').includes(chosen);
 if(list.selectedOptions[0]?.disabled)list.value=[...list.options].find(o=>!o.disabled)?.value??'';
}
document.querySelectorAll('[name=mode]').forEach(r=>r.onchange=mode);mode();
const title=document.title;
function count(){const n=document.querySelectorAll('#alerts .pass').length;document.title=(n?'('+n+') ':'')+title}
count();
setInterval(async()=>{
 try{
 const text=await (await fetch('<?= BASE ?>/manage/',{cache:'no-store'})).text();
 const page=new DOMParser().parseFromString(text,'text/html');
 if(page.getElementById('sessions'))for(const id of ['sessions','alerts'])document.getElementById(id).replaceChildren(...page.getElementById(id).childNodes);
 else location.replace('<?= BASE ?>/manage/');
 count();
 }catch{}
},8000);
</script></body></html>
