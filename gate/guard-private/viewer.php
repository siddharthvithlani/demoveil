<?php
html();
header("Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob:; connect-src 'self' ".$stream."; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
?>
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Interactive preview · DemoVeil</title>
<style>
*{box-sizing:border-box}body{margin:0;font:14px system-ui,sans-serif;background:#10122c;color:#f4f6ff;height:100dvh;display:flex;flex-direction:column;overflow:hidden}
header{display:flex;align-items:center;gap:9px;padding:7px 14px;background:#191c41;flex:none;min-height:50px}
strong{letter-spacing:-.3px}button{cursor:pointer;font:inherit;border:1px solid #45486b;border-radius:8px;padding:8px 12px;background:#292d55;color:inherit}button:hover{background:#383e73}
#status{margin-left:auto;color:#d3d8f7;font-size:12px;white-space:nowrap}#status:before{content:'';display:inline-block;width:7px;height:7px;background:#ffb950;border-radius:50%;margin-right:6px}#status.live:before{background:#4ae6ac}
#screen{flex:1;min-height:0;display:grid;place-items:center;position:relative}
canvas{width:100%;height:100%;position:absolute;inset:0;touch-action:none;outline:none;user-select:none;-webkit-touch-callout:none}
#message{text-align:center;position:relative;width:min(420px,93%);padding:30px 18px;border-radius:20px;background:#1b1e43}
#message b{font-size:21px}#message p{color:#c6cbea;line-height:1.6;margin:10px auto}
#message button{background:#e0e5ff;color:#181d44;font-weight:600}
#input{position:fixed;width:2px;height:2px;left:0;bottom:0;opacity:.01;font-size:16px;pointer-events:none}
@media(max-width:650px){strong{display:none}header{padding:6px;gap:5px}button{padding:8px;font-size:13px}#status{font-size:11px}}
</style></head>
<body><header><strong>Private review</strong>
<button id="back" aria-label="Go back">←</button><button id="home">Home</button>
<button id="keys" title="Open the on-screen keyboard" aria-label="Keyboard">Keyboard</button>
<span id="status" role="status">Connecting</span><button id="end">End</button></header>
<main id="screen"><canvas id="view" aria-label="Remote interactive website" tabindex="0"></canvas>
<div id="message"><b id="title">Opening your private browser</b><p id="desc">The first 3D view can take a few seconds. Use sample information only.</p>
<button id="retry" hidden>Reconnect</button></div></main>
<textarea id="input" aria-label="Send text to the demo" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>
<script>
const config=<?= json_encode(['url'=>$stream,'csrf'=>$nonce,'id'=>$pass['id'],'until'=>($pass['expires']-$now)*1000],JSON_HEX_TAG) ?>;
<?php readfile(__DIR__.'/client.js') ?>
</script></body></html>
