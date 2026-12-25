// Makes leaked copies of Visual review pictures and checks that the dashboard still finds the reviewer.
// Uses the sample website and loopback only. SIZE=phone tests the phone layout, HARD=1 adds damage it may not survive.
// SUBFOLDER=/review tests an installation in a folder of a website.
// EVERY=1 searches all pages. SITE and FOLDER test another picture folder, LEAKS saves the copies.
const fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto'),child=require('child_process'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'dg-hidden-')),port=process.env.TEST_PORT||'18988',folder=process.env.SUBFOLDER||'',gate='http://127.0.0.1:'+port+folder;
const site=process.env.SITE||'sample',priv=dir+'/guard-private/',owner=crypto.randomBytes(16).toString('hex');
fs.cpSync(root+'/gate',dir,{recursive:true,filter:f=>!f.includes('sqlite')});
if(process.env.FOLDER)fs.cpSync(process.env.FOLDER,priv+'proofs/'+site,{recursive:true});
fs.writeFileSync(priv+'owner.sha256',crypto.createHash('sha256').update(owner).digest('hex'));
// The test loads every tile at once, which the normal limits would pause.
fs.writeFileSync(priv+'limits.json','{"pages":[[9999,60]],"images":[[9999,60]]}');
if(folder){
 fs.mkdirSync(dir+'/web');fs.renameSync(dir+'/public',dir+'/web'+folder);const f=dir+'/web'+folder+'/index.php';
 fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace("dirname(__DIR__).'/guard-private'","dirname(__DIR__,2).'/guard-private'"));
}
const server=child.spawn('php',['-S','127.0.0.1:'+port,'-t',dir+(folder?'/web':'/public'),__dirname+'/test-router.php'],{stdio:['ignore','ignore','pipe'],env:{...process.env,PHP_CLI_SERVER_WORKERS:'3'}});
let log='';server.stderr.on('data',d=>log+=d);
(async()=>{
 let browser;
 try{
 for(let i=0;;i++){try{await fetch(gate);break}catch(e){if(i>40)throw e;await new Promise(r=>setTimeout(r,100))}}
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN,chromiumSandbox:true});
 const a=await (await browser.newContext({viewport:{width:1200,height:900}})).newPage();a.setDefaultTimeout(15000);
 await a.goto(gate+'/manage/');await a.fill('#key',owner);await a.click('form button');
 const invite=async name=>{
  await a.goto(gate+'/manage/');await a.check('[value=proof]');await a.selectOption('[name=project]',site);await a.fill('[name=label]',name);
  if(await a.locator('[name=approval]').isChecked())await a.uncheck('[name=approval]');
  await a.click('[value=issue]');const code=await a.locator('#code').innerText();
  const v=await (await browser.newContext({userAgent:'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'})).newPage();
  // This test is about pictures, so its reviewers look like ordinary browsers.
  await v.addInitScript(()=>Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false}));await v.goto(gate+'/');await v.fill('#key',code);await v.click('form button');await v.waitForSelector('main img',{timeout:9000}).catch(async()=>{throw Error('Viewer shows: '+v.url()+' '+(await v.locator('body').innerText()).slice(0,200))});return v;
 };
 const v=await invite('Reviewer One (Acme)'),w=await invite('Reviewer Two');for(let i=0;i<4;i++)await invite('Someone else '+i);
 const pick=process.env.PAGES?.split(',')||['planner'];
 // What a reviewer can save: the pictures of a page put back together.
 const save=async(who,page,size)=>{
  await who.goto(`${gate}/?page=${page}&size=${size}`);
  return who.evaluate(async()=>{
   const im=[...document.querySelectorAll('main img')];for(const i of im){i.loading='eager';await i.decode()}
   const c=document.createElement('canvas');c.width=im[0].naturalWidth;c.height=im.reduce((n,i)=>n+i.naturalHeight,0);
   let y=0;for(const i of im){c.getContext('2d').drawImage(i,0,y);y+=i.naturalHeight}
   return c.toDataURL('image/png');
  });
 };
 // Runs in a blank page. Each step is something a copier might do.
 const lab=await browser.newPage();
 const spoil=(url,o,other,clean)=>lab.evaluate(async([url,o,other,clean])=>{
  const load=async u=>{const i=new Image();i.src=u;await i.decode();return i};
  let im=await load(url),c,x;
  const next=(w,h)=>{const n=document.createElement('canvas');n.width=Math.round(w);n.height=Math.round(h);const q=n.getContext('2d',{willReadFrequently:true});q.imageSmoothingQuality='high';return [n,q]};
  const [X,Y,W,H]=o.crop?[o.crop[0]*im.width,o.crop[1]*im.height,Math.min(im.width*(1-o.crop[0]),o.crop[2]),Math.min(im.height*(1-o.crop[1]),o.crop[3])]:[0,0,im.width,im.height];
  [c,x]=next(W,H);x.drawImage(im,-X,-Y);
  if(other){x.globalAlpha=.5;x.drawImage(await load(other),-X,-Y);x.globalAlpha=1}
  if(o.erase){ // The best repair possible: every block that shows a printed name is put back exactly as it was.
   const [n,q]=next(W,H);q.drawImage(await load(clean),-X,-Y);
   const d=x.getImageData(0,0,W,H).data,e=q.getImageData(0,0,W,H).data,S=16;
   for(let y=0;y<H;y+=S)for(let z=0;z<W;z+=S){
    let bad=0;for(let v=y;v<Math.min(H,y+S);v++)for(let u=z;u<Math.min(W,z+S);u++){const k=(v*Math.round(W)+u)*4;if(Math.abs(d[k]+d[k+1]+d[k+2]-e[k]-e[k+1]-e[k+2])>36)bad++}
    if(bad>S)x.drawImage(n,z,y,S,S,z,y,S,S);
   }
  }
  let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  if(o.paint){let hidden=0;while(hidden<o.paint*W*H){const w=60+rnd()*200,h=30+rnd()*90;x.fillStyle=`hsl(${rnd()*360} 30% ${40+rnd()*60}%)`;x.fillRect(rnd()*W-w/2,rnd()*H-h/2,w,h);hidden+=w*h}}
  if(o.filter){const [n,q]=next(W,H);q.filter=o.filter;q.drawImage(c,0,0);[c,x]=[n,q]}
  if(o.noise){ // Random cells on the same grid, as someone who read the source would try.
   const d=x.getImageData(0,0,W,H),g=new Map();
   for(let y=0;y<d.height;y++)for(let z=0;z<d.width;z++){const k=(y/12|0)*4096+(z/12|0);if(!g.has(k))g.set(k,(rnd()-.5)*2*o.noise);for(let i=0;i<3;i++)d.data[(y*d.width+z)*4+i]+=Math.round(g.get(k))}
   x.putImageData(d,0,0);
  }
  if(o.flat){const d=x.getImageData(0,0,W,H);for(let i=0;i<d.data.length;i++)if(i%4<3)d.data[i]=Math.round(d.data[i]/o.flat)*o.flat;x.putImageData(d,0,0)}
  if(o.turn){const [n,q]=next(W,H);q.translate(W/2,H/2);q.rotate(o.turn*Math.PI/180);q.drawImage(c,-W/2,-H/2);[c,x]=[n,q]}
  if(o.scale){const [n,q]=next(W*o.scale,H*o.scale);let s=c;while(s.width/2>n.width){const [m,r]=next(s.width/2,s.height/2);r.drawImage(s,0,0,m.width,m.height);s=m}q.drawImage(s,0,0,n.width,n.height);[c,x]=[n,q]}
  if(o.frame){const [n,q]=next(c.width+120,c.height+140);q.fillStyle='#ddd';q.fillRect(0,0,n.width,n.height);q.drawImage(c,60,90);[c,x]=[n,q]}
  return c.toDataURL(o.jpeg?'image/jpeg':'image/png',o.jpeg);
 },[url,o,other,o.erase?clean:0]);
 const trace=async(name,url)=>{
  const [head,data]=url.split(','),t=Date.now();
  if(process.env.LEAKS){fs.mkdirSync(process.env.LEAKS,{recursive:true});fs.writeFileSync(`${process.env.LEAKS}/${name.replace(/\W+/g,'-')}.${head.includes('png')?'png':'jpg'}`,Buffer.from(data,'base64'))}
  await a.selectOption('#leaksite',site);await a.selectOption('#leakpage',process.env.EVERY?'':name.split(' ')[0]);
  await a.setInputFiles('#leak',{name:'leak',mimeType:head.slice(5).split(';')[0],buffer:Buffer.from(data,'base64')});
  await a.click('#leakgo');await a.waitForFunction(()=>!document.getElementById('leakgo').disabled,null,{timeout:180000});
  const names=await a.locator('#leakfound h2').allInnerTexts(),text=await a.locator('#leakfound').innerText()||await a.locator('#leakstatus').innerText();
  console.log(name.padEnd(42),(names.join(' + ')||'nobody').padEnd(32),(text.match(/score [\d.-]+/g)||[]).join(' '),((Date.now()-t)/1000).toFixed(1)+'s',names.length?'':text.slice(0,60));
  return names;
 };
 const P='Reviewer One (Acme)',R='Reviewer Two';
 const must=[['as saved',{}],['JPEG quality 40',{jpeg:.4}],['half size, JPEG 60',{scale:.5,jpeg:.6}],['a third, JPEG 70',{scale:.33,jpeg:.7}],['enlarged 1.3x',{scale:1.3,jpeg:.8}],
  ['names erased perfectly',{erase:1,jpeg:.8}],['names erased, half size, JPEG 60',{erase:1,scale:.5,jpeg:.6}],['cropped 600x500',{crop:[.03,0,600,500]}],['recoloured',{filter:'brightness(.9) contrast(1.15) saturate(.6)',jpeg:.8}],
  ['window around it',{frame:1,scale:.7,jpeg:.8}],['erased, cropped, 70%, JPEG 60',{erase:1,crop:[.03,0,900,700],scale:.7,jpeg:.6}],['random cells +-6',{noise:6,jpeg:.8}]];
 const may=[['blocks painted over a tenth',{paint:.1,jpeg:.8}],['blocks painted over a third',{paint:.4,jpeg:.8}],['blurred 4px',{filter:'blur(4px)'}],['colours cut to steps of 8',{flat:8}],['colours cut to steps of 16',{flat:16}],['cropped 300x200',{crop:[.03,.0,300,200]}],['cropped 200x120',{crop:[.03,0,200,120]}],['turned 1 degree',{turn:1}],['turned 5 degrees',{turn:5}],['a fifth',{scale:.2,jpeg:.7}],['random cells +-20',{noise:20}],['erased, half, blur 2, cells +-6',{erase:1,scale:.5,filter:'blur(2px)',noise:6,jpeg:.5}]];
 await a.goto(gate+'/manage/');
 let failed=0;const size=process.env.SIZE||'desktop';
 for(const page of pick){
  const mine=await save(v,page,size),theirs=await save(w,page,size);
  const clean=await lab.evaluate(async list=>{const im=[];for(const u of list){const i=new Image();i.src=u;await i.decode();im.push(i)}const c=document.createElement('canvas');c.width=im[0].width;c.height=im.reduce((n,i)=>n+i.height,0);let y=0;for(const i of im){c.getContext('2d').drawImage(i,0,y);y+=i.height}return c.toDataURL('image/png')},
   JSON.parse(fs.readFileSync(`${priv}proofs/${site}/${page}-${size}.json`)).tiles.map((_,i)=>'data:image/webp;base64,'+fs.readFileSync(`${priv}proofs/${site}/${page}-${size}-${i}.webp`).toString('base64')));
  console.log('--',page,size);
  for(const [name,o] of [...must.filter(m=>!process.env.ONLY||m[0].match(process.env.ONLY)),...(process.env.HARD?may.filter(m=>!process.env.ONLY||m[0].match(process.env.ONLY)):[])]){
   const got=await trace(page+' '+name,await spoil(mine,o,0,clean));
   if(got.some(n=>n!==P)||(must.some(m=>m[0]===name)&&got[0]!==P)){failed++;console.log('   ^ WRONG')}
  }
  const both=await trace(page+' two reviewers averaged',await spoil(mine,{jpeg:.8},theirs));
  if(!both.includes(P)||!both.includes(R)||both.length!==2){failed++;console.log('   ^ WRONG')}
  // An unmarked original must accuse nobody.
  if((await trace(page+' unmarked original',clean)).length){failed++;console.log('   ^ WRONG')}
 }
 const outside=await v.evaluate(async([s,f])=>[(await fetch(`${f}/manage/?original=${s}&page=home&size=desktop&tile=0`)).headers.get('content-type'),(await fetch(f+'/manage/?original=../..&page=x')).headers.get('content-type')],[site,folder]);
 for(const t of outside)assert.match(t,/html/); // The sign-in page, never an original.
 assert.doesNotMatch(log,/PHP (Warning|Fatal|Deprecated)|DemoVeil:/);
 assert.equal(failed,0,failed+' checks failed');
 console.log('PASS hidden mark finds the reviewer, accuses nobody else, and originals stay private');
 }catch(e){console.error(e.message,log.split('\n').filter(l=>/PHP|Guard/.test(l)).slice(-5));process.exitCode=1}
 finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})}
})();
