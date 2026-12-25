<?php html(); ?>
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= $isOwnerPage?'DemoVeil · Owner':'Private preview' ?></title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f2f4f9;color:#181943;font:15px/1.55 system-ui,sans-serif}
main{width:min(950px,92%);margin:6vh auto}
header,.row,.brand{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.brand{justify-content:flex-start;font-weight:740;letter-spacing:-.5px;font-size:18px}
.mark{display:inline-grid;place-items:center;width:36px;height:40px;background:#332f83;color:white;clip-path:polygon(50% 0,100% 14%,96% 62%,82% 82%,50% 100%,18% 82%,4% 62%,0 14%)}
h1,h2{line-height:1.15;margin:10px 0 14px;letter-spacing:-1px}h1{font-size:clamp(29px,4vw,39px)}h2{font-size:23px}
p{color:#5b627d;margin:8px 0 20px}
.card{background:#fff;border:1px solid #dfe2ed;border-radius:18px;padding:clamp(20px,4vw,34px);margin:22px auto;box-shadow:0 6px 22px #20285d06}
label,legend{display:block;font-weight:620;font-size:14px}
input,button,select{background:white;color:inherit;font:inherit;border-radius:9px;min-height:46px;padding:10px 14px;border:1px solid #c3c7da}
input,select{width:100%;margin:6px 0 16px}
input:focus,select:focus,button:focus-visible{outline:3px solid #9994de;outline-offset:2px}
button{cursor:pointer;font-weight:650;background:#302c7d;border-color:transparent;color:white}
button:hover{filter:brightness(1.18)}
button[disabled]{opacity:.5;cursor:default}
.sub{background:white;color:#35316f;border:1px solid #dce0ec;padding:6px 14px;min-height:38px}
.alert{color:#ab2338;background:#fff2f1;border-radius:8px;padding:11px}
small{font-size:13px;line-height:1.5;display:block;color:#646987;font-weight:400}
.gate{max-width:440px;margin:5vh auto}
.center{display:grid;align-items:center;min-height:100svh}
.gate .card{overflow:hidden;padding:0}
.pad{padding:clamp(22px,5vw,36px)}
.hero{display:block;width:100%;height:auto;background:#26235f}
.gate button{width:100%;margin-bottom:15px}
.kicker{font-size:11px;letter-spacing:1.8px;font-weight:750;text-transform:uppercase;color:#534d9f}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.choice{padding:16px;display:flex;gap:10px;border:1px solid #d8dbea;border-radius:12px;margin-bottom:18px;cursor:pointer}
.choice:has(:checked){background:#f5f5ff;border-color:#4b45aa}
.choice input{accent-color:#433b9c;width:18px;flex:none;min-height:0;height:18px;margin:2px 0}
.choice small{margin-top:5px}
.pass{border-top:1px solid #e4e6ef;padding:16px 0}
.pass strong{overflow-wrap:anywhere}
.revoke{color:#bd2734}
.new{background:#e8f7f2;border-color:#98d4c0}
code{font-size:clamp(14px,3.3vw,23px);letter-spacing:1px;font-weight:700;overflow-wrap:anywhere}
.new p{margin-bottom:0}
@media(max-width:620px){.grid{display:block}.choice{margin-bottom:12px}.pass>div{width:100%}}
</style></head>
