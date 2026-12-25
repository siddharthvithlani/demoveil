'use strict';
const fs=require('node:fs'), path=require('node:path');
const {chromium}=require('playwright-core');
const site=require('./site');
const {seed,installWatermark}=require('./watermark');
const origin='https://private-preview.invalid';
const root=path.join(__dirname,'projects');
const projects=()=>fs.readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory() && /^[a-z0-9][a-z0-9-]{0,39}$/.test(d.name) && fs.existsSync(path.join(root,d.name,'index.html'))).map(d=>d.name);
function launch(){
  return chromium.launch({headless:true,chromiumSandbox:true,executablePath:process.env.CHROME_BIN||undefined,
    timeout:16000,args:['--disable-background-networking','--disable-extensions','--disable-sync',
      '--disable-print-preview','--host-resolver-rules=MAP * ~NOTFOUND','--disable-features=Translate',
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp']});
}
function installGuard(info){
  const note=message=>{
    const n=document.createElement('div');
    n.style.cssText='position:fixed;z-index:2147483646;top:72px;left:50%;transform:translateX(-50%);max-width:90%;background:#22224d;color:white;padding:12px 16px;border-radius:10px;font:14px system-ui;pointer-events:none';
    n.textContent=message;document.body.appendChild(n);setTimeout(()=>n.remove(),2500);
  };
  function prevent(e){
    e.preventDefault();e.stopImmediatePropagation();
    note('Private demo · sending and external links are disabled.');
  }
  window.open=()=>{note('Opening other windows is disabled.');return null};
  window.addEventListener('submit',e=>{
    if(e.target.matches(info.blockForms))prevent(e);
  },true);
  for(const name of ['click','auxclick'])window.addEventListener(name,e=>{
    const a=e.target.closest('a[href]');
    if(a && (a.origin!==location.origin || a.hasAttribute('download') || a.target==='_blank'))prevent(e);
  },true);
  // Replace native select popups, which headless captures cannot display.
  window.addEventListener('mousedown',e=>{
    const s=e.target.closest('select');
    if(!s||s.disabled||s.multiple)return;
    e.preventDefault();e.stopImmediatePropagation();
    const d=document.createElement('dialog'); d.style.cssText='border:0;padding:10px;min-width:210px;max-height:72vh;overflow:auto;border-radius:12px;box-shadow:0 8px 40px #10183255;margin:auto;background:white';
    for(const opt of s.options){
      const b=document.createElement('button');b.type='button';b.disabled=opt.disabled;
      b.style.cssText='display:block;color:#20234a;text-align:left;width:100%;padding:12px;border:0;border-radius:6px;font:16px system-ui;background:'+(opt.selected?'#e2e6fc':'white');
      b.textContent=opt.text;
      b.onclick=()=>{d.close();s.value=opt.value;for(const t of ['input','change'])s.dispatchEvent(new Event(t,{bubbles:true}));};
      d.append(b);
    }
    d.addEventListener('click',e=>{if(e.target===d)d.close()});
    d.onclose=()=>d.remove();document.body.append(d);d.showModal();
  },true);
}
async function open(browser,spec,size){
  if(!projects().includes(spec.project))throw Error('project');
  const dir=fs.realpathSync(path.join(root,spec.project)), conf=site.settings(dir);
  const ctx=await browser.newContext({acceptDownloads:false,serviceWorkers:'block',permissions:[],hasTouch:true,
    reducedMotion:process.env.GUARD_REDUCE_MOTION==='1'?'reduce':'no-preference',
    viewport:size,deviceScaleFactor:1,locale:'en-IN',timezoneId:'Asia/Kolkata'});
  await ctx.addInitScript(installGuard,{label:spec.label,id:spec.id,blockForms:conf.blockForms});
  // The watermark lives in the remote page and is captured with its pixels.
  await ctx.addInitScript(installWatermark,{label:spec.label,id:spec.id,seed:seed()});
  await ctx.route('**/*',async r=>{
    try{
      const req=r.request(), u=new URL(req.url());
      if(u.origin!==origin)return await r.abort();
      if(Object.hasOwn(conf.mocks,u.pathname))return await r.fulfill({json:conf.mocks[u.pathname]});
      if(req.method()!=='GET')return await r.abort();
      const p=site.locate(dir,u.pathname);
      if(!p||req.isNavigationRequest()&&!site.isPage(p))return await r.abort();
      let resource={path:p};
      const file=path.relative(dir,p).split(path.sep).join('/');
      if(process.env.GUARD_FULL_3D!=='1'&&conf.lite.some(l=>l.files?.includes(file)))
        resource={body:site.lighten(fs.readFileSync(p,'utf8'),file,conf),contentType:'text/javascript'};
      await r.fulfill({...resource,headers:{'Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; worker-src 'self' blob:; media-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'",
        'Permissions-Policy':'camera=(), microphone=(), geolocation=(), clipboard-read=(), clipboard-write=()'}});
    }catch{await r.abort().catch(()=>{})}
  });
  const page=await ctx.newPage();
  ctx.on('page',p=>{if(p!==page)p.close().catch(()=>{})});
  page.on('dialog',d=>d.dismiss().catch(()=>{}));
  page.on('filechooser',f=>f.setFiles([]).catch(()=>{}));
  page.setDefaultTimeout(8000);
  const cdp=await ctx.newCDPSession(page);
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  return {page,cdp,ctx,ready:conf.ready};
}
const safeKeys=new Set(['Enter','Escape','Backspace','Tab','Delete','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageDown','PageUp','Home','End','Space']);
async function frame(s,size,events){
  const {page,cdp}=s;
  const old=page.viewportSize();
  if(size.width!==old.width||size.height!==old.height)await page.setViewportSize(size);
  const clamp=(n,max)=>Math.max(0,Math.min(max,Number.isFinite(n)?n:0));
  for(const [kind,a,b] of events){
    const x=clamp(a,size.width-1), y=clamp(b,size.height-1);
    if(kind==='move')await page.mouse.move(x,y);
    if(kind==='down'||kind==='up'){
      await page.mouse.move(x,y);
      if(kind==='down')await page.mouse.down();else await page.mouse.up();
    }
    if(kind==='wheel')await page.mouse.wheel(clamp(a+1400,2800)-1400,clamp(b+1400,2800)-1400);
    if(kind==='text' && typeof a==='string' && a.length<=64 && !/[\u0000-\u001f]/.test(a))await page.keyboard.insertText(a);
    if(kind==='key' && safeKeys.has(a))await page.keyboard.press(a);
    if(kind==='back' && page.url().startsWith(origin+'/'))await page.goBack({waitUntil:'domcontentloaded'}).catch(()=>{});
    if(kind==='home')await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    if(['touchStart','touchMove','touchEnd','touchCancel'].includes(kind)){
      await cdp.send('Input.dispatchTouchEvent',{type:kind,touchPoints:kind==='touchEnd'||kind==='touchCancel'?[]:[{x,y,id:1}]});
    }
  }
  await page.waitForFunction(()=>window.__reviewReady===true && location.origin==='https://private-preview.invalid',null,{timeout:4500});
  const shot=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:78,fromSurface:true,optimizeForSpeed:true});
  return Buffer.from(shot.data,'base64');
}
module.exports={open,frame,launch,projects};

