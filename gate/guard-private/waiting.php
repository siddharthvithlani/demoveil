<?php
declare(strict_types=1);
$again=(bool)sql('SELECT 1 FROM alerts WHERE pass=? AND paused=1',[$pass['id']])->fetchColumn();
html();
?>
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Private review</title>
<style>
body{margin:0;min-height:100svh;display:grid;place-items:center;background:#10122c;color:#f4f6ff;font:15px/1.6 system-ui,sans-serif}
main{width:min(420px,90%);padding:30px 22px;border-radius:20px;background:#1b1e43;text-align:center}
h1{font-size:22px;margin:0 0 10px}p{color:#c6cbea;margin:0}
</style></head>
<body><main role="status"><h1><?= $pass['approved']?'One moment':($again?'Review paused':'Waiting for approval') ?></h1>
<p id="note"><?= $again && !$pass['approved']?'The owner needs to approve this review again before you can continue.':($pass['approved']?'Checking this device.':'The owner can now approve your review.') ?> This page will open automatically.</p>
<noscript><p>Refresh this page after the owner approves.</p></noscript></main>
<?php if($pass['mode']==='site'){ deviceScript($pass,'door'); exit('</body></html>'); } ?>
<script>
(()=>{
 const id=<?= json_encode($pass['id']) ?>;
 async function check(){
   try{
     const r=await fetch('<?= BASE ?>/check?id='+id+(navigator.webdriver?'&auto=1':''),{cache:'no-store'});
     if(r.status===204)location.replace(location.href);
     else if(r.status===403)location.replace('<?= BASE ?>/?enter=1');
   }catch{}
 }
 check();setInterval(check,5000);
})();
</script></body></html>
