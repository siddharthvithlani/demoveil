'use strict';
const $=id=>document.getElementById(id), canvas=$('view'), ctx=canvas.getContext('2d'), input=$('input');
const tabKey='tab-'+config.id;
let tab=sessionStorage.getItem(tabKey);
if(!tab){tab=crypto.randomUUID().replaceAll('-','');sessionStorage.setItem(tabKey,tab)}
let done=false, grant='', expires=0, queue=[], active=true, idle=Date.now(), lastAction=Date.now(), edit=false, started=false;
let robotic=navigator.webdriver===true, renewing=false, touch=null, pressed=false, fails=0;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function message(title,desc,retry=false){
 $('message').hidden=false;$('title').textContent=title;$('desc').textContent=desc;$('retry').hidden=!retry;
 $('status').className='';$('status').textContent=done?'Paused':'Connecting';
}
function closeView(title,desc,retry=false){
 done=true;grant='';queue=[];input.blur();ctx.clearRect(0,0,canvas.width,canvas.height);
 message(title,desc,retry);
}
function ended(){closeView('Review ended','Your invitation is no longer active. Ask the owner for a new code.')}
$('retry').onclick=()=>location.reload();
$('end').onclick=async()=>{
 if(!confirm('End this review? You will need another code to return.'))return;
 closeView('Closing session','Please wait.');
 try{
 const r=await fetch(location.pathname.replace(/[^/]*$/,'')+'grant',{method:'POST',body:new URLSearchParams({csrf:config.csrf,id:config.id,tab,action:'end'})});
 if(!r.ok&&r.status!==403)throw Error();ended();
 }catch{closeView('Connection lost','The server could not confirm closure. Reconnect to end the session.',true)}
};
setTimeout(ended,config.until);
async function renew(){
 if(done||renewing)return;
 renewing=true;
 try{
   const r=await fetch(location.pathname.replace(/[^/]*$/,'')+'grant',{method:'POST',body:new URLSearchParams({csrf:config.csrf,id:config.id,tab,active:active?'yes':'no',auto:robotic?'yes':'no'}),signal:AbortSignal.timeout(9000)});
   if(r.status===202){
     grant='';expires=0;queue=[];idle=Date.now();ctx.clearRect(0,0,canvas.width,canvas.height);
     if(started)message('Review paused','The owner needs to approve this review again before you can continue. This page will reconnect automatically.');
     else message('Waiting for approval','The owner can now approve your review. This page will connect automatically.');
     return
   }
   if(r.status===409){closeView('Already open','Use the original tab or wait 40 seconds after closing it.',true);return}
   if(r.status===403){ended();return}
   if(!r.ok)throw Error();
   grant=(await r.json()).ticket;expires=Date.now()+14000;active=false;
   if(!started){started=true;idle=Date.now();message('Starting the interactive site','Allow a few seconds for the 3D scene to load.');loop()}
 }catch{
   if(!grant||Date.now()>expires)closeView('Login connection lost','Check your connection and try again.',true)
 }finally{renewing=false}
}
function send(kind,a=0,b=0,extra){
 if(done||!started)return;
 const prev=queue.at(-1);
 if(kind!=='move'||pressed){active=true;idle=Date.now()}
 lastAction=Date.now();
 if(prev?.[0]===kind){
  if(kind==='move'||kind==='touchMove'){extra=(prev[3]||1)+1;queue.pop()}
  if(kind==='wheel'){a+=prev[1];b+=prev[2];queue.pop()}
 }
 if(queue.length<80)queue.push(extra===undefined?[kind,a,b]:[kind,a,b,extra]);
}
$('back').onclick=()=>send('back');$('home').onclick=()=>send('home');
$('keys').onclick=()=>document.activeElement===input?input.blur():input.focus({preventScroll:true});
const coords=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height]};
for(const type of ['pointerdown','keydown','click','wheel'])addEventListener(type,e=>{if(!e.isTrusted)robotic=true},{capture:true,passive:true});
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
 if(e.button!==0||!e.isPrimary)return;
 canvas.setPointerCapture(e.pointerId);pressed=true;
 if(e.pointerType==='touch'){touch=e.pointerId;send('touchStart',...coords(e))}
 else send('down',...coords(e),e.pointerType==='pen'?'pen':undefined);
};
canvas.onpointermove=e=>{
 if(!e.isPrimary)return;
 if(touch===e.pointerId)send('touchMove',...coords(e));
 else if(e.pointerType!=='touch')send('move',...coords(e));
};
canvas.onpointerup=canvas.onpointercancel=e=>{
 if(!e.isPrimary||!pressed)return;
 if(touch===e.pointerId)send(e.type==='pointercancel'?'touchCancel':'touchEnd');
 else send('up',...coords(e));
 pressed=false;touch=null;
};
canvas.addEventListener('wheel',e=>{e.preventDefault();const k=e.deltaMode===1?18:e.deltaMode===2?canvas.height:1;send('wheel',e.deltaX*k,e.deltaY*k)},{passive:false});
addEventListener('keydown',e=>{
 if(e.isComposing||e.metaKey||e.ctrlKey||e.altKey||e.target.tagName==='BUTTON'&&e.key==='Enter')return;
 if(['Enter','Backspace','Tab','Escape','Delete','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','PageUp','PageDown','Home','End'].includes(e.key)){
   e.preventDefault();send('key',e.key);
 }else if(e.key.length===1&&e.target!==input){e.preventDefault();send(e.key===' '&&!edit?'key':'text',e.key===' '&&!edit?'Space':e.key)}
});
input.onbeforeinput=e=>{if(e.inputType==='deleteContentBackward'){e.preventDefault();send('key','Backspace')}};
input.oninput=e=>{if(!e.isComposing){if(input.value)send('text',input.value.slice(0,64));input.value=''}};
input.onpaste=e=>e.preventDefault();
function dimensions(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 const scale=Math.min(1,1366/w,1080/h);
 return {width:Math.max(300,Math.round(w*scale)),height:Math.max(240,Math.round(h*scale))};
}
async function loop(){
 while(!done){
   const now=Date.now();
   if(document.hidden||now>expires||!grant){await delay(300);continue}
   const events=queue.splice(0,40);
   try{
    const r=await fetch(config.url+'/frame',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
     body:JSON.stringify({ticket:grant,...dimensions(),events}),signal:AbortSignal.timeout(22000)});
    if(done)return;
    if(r.status===423){await renew();await delay(1500);continue}
    if(r.status===403){if(Date.now()-now>6500){await renew();continue}ended();return}
    if(r.status===409){message('Browser in use','Another review is active. Retrying in a few seconds.');await delay(3500);continue}
    if(!r.ok)throw Error();
    const pic=await createImageBitmap(await r.blob());
    if(done){pic.close();return}
    if(canvas.width!==pic.width||canvas.height!==pic.height){canvas.width=pic.width;canvas.height=pic.height}
    ctx.drawImage(pic,0,0);pic.close();fails=0;
    $('message').hidden=true;$('status').textContent='Live';$('status').className='live';
    edit=r.headers.get('X-Guard-Input')==='1';
    if(!edit&&document.activeElement===input)input.blur();
    if(edit&&matchMedia('(pointer:coarse)').matches&&document.activeElement!==input)$('status').textContent='Tap Keyboard';
   }catch{
    if(++fails>=3){closeView('Stream unavailable','The host may be offline or overloaded. Reconnect to try again.',true);return}
    await delay(800);
   }
   const gap=Date.now()-lastAction>10000?850:160;
   while(!done&&!queue.length&&Date.now()-now<gap)await delay(25);
 }
}
function start(){
 renew();setInterval(()=>{if(!done&&started&&Date.now()-idle>=300000)ended();if(!done)renew()},5500)
}
if(navigator.locks)navigator.locks.request('demo-'+config.id,{ifAvailable:true},async lock=>{
 if(!lock)return closeView('Already open','Continue in your original tab or close it before retrying.',true);
 start();while(!done)await delay(500);
});else start();

