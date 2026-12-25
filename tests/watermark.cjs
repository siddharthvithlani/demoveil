// Combines stream frames the way someone removing the watermark would, and checks that it stays.
const engine=require('../stream/renderer'),assert=require('node:assert/strict');
(async()=>{
 const browser=await engine.launch();
 try{
 const d={width:1200,height:700},s=await engine.open(browser,{project:engine.projects()[0],label:'Watermark test',id:'CHECK'},d),p=s.page;
 // A plain page: content that scrolls, with a dialog.
 await p.evaluate(()=>{document.body.innerHTML='<div style="height:4000px;background:#fff"></div><dialog style="width:1200px;height:700px;max-width:none;max-height:none;padding:0;background:#fff;border:0"></dialog>';document.body.style.cssText='margin:0;background:#fff'});
 const lab=await browser.newPage();
 // Lines frames up on the content, takes the median of each pixel, returns the share still marked.
 const left=(frames,shift)=>lab.evaluate(async([frames,shift])=>{
  const px=[],w=1200,h=300;
  for(let i=0;i<frames.length;i++){
   const im=new Image();im.src='data:image/jpeg;base64,'+frames[i];await im.decode();
   const c=new OffscreenCanvas(w,h).getContext('2d');c.drawImage(im,0,-(300-i*shift));px.push(c.getImageData(0,0,w,h).data);
  }
  let n=0;for(let k=0;k<w*h*4;k+=4)if(px.map(q=>q[k]).sort((a,b)=>a-b)[px.length>>1]<240)n++;
  return n/(w*h);
 },[frames.map(f=>f.toString('base64')),shift]);
 const shot=()=>engine.frame(s,d,[]);
 const time=[];for(let i=0;i<4;i++){time.push(await shot());await p.waitForTimeout(3100)}
 const scroll=[];for(let i=0;i<7;i++){await p.evaluate(y=>scrollTo({top:y,behavior:'instant'}),600+i*37);await p.waitForTimeout(150);scroll.push(await shot())}
 await p.evaluate(()=>document.querySelector('dialog').showModal());
 const result={time:await left(time,0),scroll:await left(scroll,37),dialog:await left([await shot()],0)};
 console.log('Share of pixels still marked',result);
 for(const v of Object.values(result))assert.ok(v>.005);
 console.log('PASS watermark survives combining frames over time and while scrolling, and covers dialogs');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
