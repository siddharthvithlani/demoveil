#!/usr/bin/env node
'use strict';
// Turns any website into still previews for Visual review. Run it on your own computer, never on the host.
//   node maintenance/capture.cjs --site ./client-site --id client-two --name "Client Two"
//   node maintenance/capture.cjs --site http://localhost:8080/ --id client-two --name "Client Two"
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('../stream/node_modules/playwright-core');
const files=require('../stream/site');
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>0?process.argv[i+1]:d};
const source=arg('site'),id=arg('id'),name=arg('name',id);
const out=arg('out',path.join(__dirname,'../gate/guard-private/proofs'));
const limit=Number(arg('max','30')),online=process.argv.includes('--online');
if(!source||!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id||'')){
  console.error('Usage: node maintenance/capture.cjs --site FOLDER_OR_URL --id client-two [--name "Client Two"] [--max 30] [--online]');process.exit(2);
}
const isUrl=/^https?:\/\//.test(source);
const start=isUrl?new URL(source):new URL('https://private-preview.invalid/');
const layouts={desktop:{width:1440,height:900,scale:1,tile:960},phone:{width:390,height:844,scale:2,tile:480}};
const missing=new Set();
const clean=u=>{const p=u.pathname.replace(/index\.html?$/,'').replace(/\.html?$/,'').replace(/\/$/,'');return p||'/'};
function key(p,used){
  const base=(p==='/'?'home':p.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,50))||'page';
  let k=base;for(let n=2;used.has(k);n++)k=base+'-'+n;
  return k;
}
const webpWidth=b=>b.toString('latin1',12,16)==='VP8X'?b.readUIntLE(24,3)+1:b.toString('latin1',12,16)==='VP8L'?(b.readUInt16LE(21)&0x3fff)+1:b.readUInt16LE(26)&0x3fff;
(async()=>{
  const dir=isUrl?null:fs.realpathSync(source), conf=dir?files.settings(dir):null;
  const browser=await chromium.launch({headless:true,chromiumSandbox:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'})});
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'capture-'));
  try{
    const context=async l=>{
      const c=await browser.newContext({viewport:{width:l.width,height:l.height},deviceScaleFactor:l.scale,isMobile:l===layouts.phone,
        hasTouch:l===layouts.phone,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
      if(dir)await c.route('**/*',async r=>{
        const u=new URL(r.request().url());
        if(u.origin!==start.origin){if(online)return r.continue();missing.add(u.origin+u.pathname);return r.abort()}
        if(Object.hasOwn(conf.mocks,u.pathname))return r.fulfill({json:conf.mocks[u.pathname]});
        const p=files.locate(dir,u.pathname);
        if(!p){missing.add(u.pathname);return r.fulfill({status:404,body:''})}
        return r.fulfill({path:p});
      });
      return c;
    };
    const visit=async(page,url,full=true)=>{
      const res=await page.goto(url,{waitUntil:'load',timeout:45000});
      if(!res?.ok()||!/html/.test(res.headers()['content-type']||'html'))return false;
      if(!full)return true;
      if(conf?.ready&&clean(new URL(page.url()))===clean(start))await page.waitForFunction(n=>!!window[n],conf.ready,{timeout:12000}).catch(()=>{});
      // Scroll through once so lazy pictures and reveal effects appear.
      await page.evaluate(async()=>{
        for(let y=0,n=0;y<document.documentElement.scrollHeight&&n<60;y+=innerHeight*.8,n++){scrollTo(0,y);await new Promise(r=>setTimeout(r,120))}
        scrollTo(0,0);await document.fonts.ready;
      });
      await page.waitForTimeout(700);
      return true;
    };
    // Find the pages by following links from the first page.
    const found=new Map(),queue=[start.href],seen=new Set([clean(start)]),used=new Set();
    let ctx=await context(layouts.desktop),page=await ctx.newPage();
    while(queue.length&&found.size<limit){
      const url=queue.shift();
      if(!await visit(page,url,false).catch(e=>{console.warn('Skipped',url,e.message.split('\n')[0]);return false}))continue;
      const p=clean(new URL(page.url()));
      if(found.has(p))continue;
      const k=key(clean(start)===p?'/':p,used);used.add(k);
      const heading=(await page.title()).split(/\s+[|·–—-]\s+/)[0].trim().slice(0,60);
      found.set(p,{key:k,url,title:k==='home'?'Home':heading||k});
      for(const href of await page.$$eval('a[href]',a=>a.filter(x=>!x.hasAttribute('download')).map(x=>x.href))){
        let u;try{u=new URL(href)}catch{continue}
        if(u.origin!==start.origin||/\.(?!html?$)[a-z0-9]{2,5}$/i.test(u.pathname)||seen.has(clean(u)))continue;
        seen.add(clean(u));u.hash='';queue.push(u.href);
      }
    }
    await ctx.close();
    if(!found.size)throw Error('The first page did not load.');
    await Promise.all(Object.entries(layouts).map(async([label,l])=>{
      const ctx=await context(l),page=await ctx.newPage();
      const cdp=await ctx.newCDPSession(page),zoom={};
      for(const item of found.values()){
        if(!await visit(page,item.url))throw Error('Could not reload '+item.url);
        const info=await page.evaluate(()=>{
          const height=Math.min(30000,Math.ceil(document.documentElement.scrollHeight)),width=innerWidth,vh=innerHeight;
          const box=e=>{const b=e.getBoundingClientRect();return {x:b.x/width,y:b.y+scrollY,w:b.width/width,h:b.height}};
          const inside=b=>b.w>0&&b.h>0&&b.x>=0&&b.y>=0&&b.x+b.w<=1.01&&b.y+b.h<=height+1;
          // Scroll stories: a view that stays in place while a much taller section scrolls past.
          const scenes=[];
          for(const e of document.querySelectorAll('body *')){
            if(getComputedStyle(e).position!=='sticky'||e.offsetHeight<vh*.6||e.offsetWidth<width*.6)continue;
            const p=e.parentElement.getBoundingClientRect(),top=Math.round(p.top+scrollY),end=Math.round(Math.min(height,p.bottom+scrollY));
            if(end-top<e.offsetHeight+vh*.5||scenes.some(s=>top<s.end&&end>s.top))continue;
            scenes.push({top,end,shown:Math.min(vh,e.offsetHeight),shots:Math.min(6,Math.max(3,Math.round((end-top)/vh)))});
          }
          return {height,width,scenes:scenes.sort((a,b)=>a.top-b.top),
            links:[...document.querySelectorAll('a[href]')].filter(a=>a.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true})!==false)
              .map(a=>({href:a.href,...box(a)})).filter(inside),
            anchors:[...document.querySelectorAll('[id]')].map(e=>[e.id,box(e).y]).filter(([,y])=>y>=0&&y<=height)};
        });
        const links=[],tiles=[],parts=[];
        const save=async(clip,whole=true)=>{
          const take=async zoom=>Buffer.from((await cdp.send('Page.captureScreenshot',{format:'webp',quality:82,captureBeyondViewport:whole,clip:{x:0,width:info.width,scale:zoom,...clip}})).data,'base64');
          // Some Chrome versions ignore the screen density here, so check the real size and zoom if needed.
          const wide=info.width*l.scale;
          let shot=await take(zoom[whole]||1);
          if(webpWidth(shot)!==wide){zoom[whole]=(zoom[whole]||1)*wide/webpWidth(shot);shot=await take(zoom[whole])}
          if(webpWidth(shot)!==wide)throw Error(`${item.key} ${label}: the picture is ${webpWidth(shot)} wide instead of ${wide}.`);
          fs.writeFileSync(path.join(temp,`${item.key}-${label}-${tiles.length}.webp`),shot);
          tiles.push([wide,clip.height*l.scale]);
        };
        let made=0;
        const plain=async(from,to)=>{
          if(to<=from)return;
          parts.push({from,to,at:made});made+=to-from;
          for(let y=from;y<to;y+=l.tile)await save({y,height:Math.min(l.tile,to-y)});
        };
        let y=0;
        for(const s of info.scenes){
          await plain(y,s.top);
          // Links in a scroll story lead from its first picture.
          parts.push({from:s.top,to:s.end,at:made,max:s.shown});
          for(let n=0;n<s.shots;n++){
            const pos=Math.round(s.top+(s.end-s.top-s.shown)*n/(s.shots-1));
            // Move there in steps, as a visitor would, so that the animation follows.
            await page.evaluate(async to=>{const from=scrollY;for(let i=1;i<=8;i++){scrollTo({top:from+(to-from)*i/8,behavior:'instant'});await new Promise(r=>setTimeout(r,60))}},pos);
            await page.waitForTimeout(700);
            await save({y:pos,height:s.shown},false);made+=s.shown;
          }
          await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.waitForTimeout(300);
          y=s.end;
        }
        await plain(y,info.height);
        // Translates a position on the real page into a share of the finished picture strip.
        const place=v=>{
          const p=parts.find(p=>v>=p.from&&v<p.to)||parts.at(-1),d=v-p.from;
          return p.max&&d>p.max?null:(p.at+Math.min(d,p.to-p.from))/made;
        };
        for(const {href,x,y,w,h} of info.links){
          let u;try{u=new URL(href)}catch{continue}
          const to=u.origin===start.origin&&found.get(clean(u)),top=place(y);
          if(to&&top!==null)links.push({to:to.key,anchor:decodeURIComponent(u.hash.slice(1)),x,y:top,w,h:h/made});
        }
        item.anchors??={};item.anchors[label]=Object.fromEntries(info.anchors.map(([k,v])=>[k,place(v)]).filter(([,v])=>v!==null));
        item.data??={};item.data[label]={height:made,width:info.width,links,tiles};
        console.log('Captured',item.key,label,tiles.length+' pictures');
      }
      await ctx.close();
    }));
    // Keep only anchors that a link uses, so the page's own element names are not exposed.
    const linked=new Set([...found.values()].flatMap(i=>Object.entries(i.data).flatMap(([lab,d])=>d.links.map(k=>lab+' '+k.to+' '+k.anchor))));
    for(const i of found.values())for(const [lab,d] of Object.entries(i.data)){
      d.ids=Object.fromEntries(Object.entries(i.anchors[lab]).filter(([a])=>linked.has(lab+' '+i.key+' '+a)));
      fs.writeFileSync(path.join(temp,`${i.key}-${lab}.json`),JSON.stringify(d));
    }
    fs.writeFileSync(path.join(temp,'site.json'),JSON.stringify({name,pages:Object.fromEntries([...found.values()].map(i=>[i.key,i.title]))}));
    const target=path.join(out,id);
    fs.rmSync(target,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});fs.cpSync(temp,target,{recursive:true});
    console.log('Saved',found.size,'pages to',target);
    if(queue.length)console.log('Stopped at',limit,'pages. Use --max to capture more.');
    if(missing.size)console.log('Not found or blocked, so check how these pages look:\n  '+[...missing].join('\n  '));
  }finally{await browser.close();fs.rmSync(temp,{recursive:true,force:true})}
})().catch(e=>{console.error('Capture failed:',e.message);process.exitCode=1});
