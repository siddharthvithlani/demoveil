// Simulates robotic browsing in both modes. Same disposable loopback setup as e2e.cjs.
const fs=require('fs'),child=require('child_process'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const pace=require('../stream/pace');
const wait=n=>new Promise(r=>setTimeout(r,n));

// 1. The rules on their own.
{
 const limits=[[5,20],[7,60],[30,600]];
 const open=(gap,count)=>{const w=pace.watch();for(let i=0;i<count;i++)if(pace.pages(w,'/p'+i,i*gap*1000,limits))return i+1;return 0};
 assert.equal(open(3,20),5);
 assert.equal(open(9,20),7);
 assert.equal(open(15,60),30);
 assert.equal(open(25,60),0);
 const same=pace.watch();for(let i=0;i<50;i++)assert.equal(pace.pages(same,'/home',i*100,limits),false);
 const spots=[[100,100],[600,90],[300,500],[900,300],[120,640],[700,420]];
 const robot=pace.watch();
 assert.deepEqual(spots.slice(0,4).map(p=>pace.clicks(robot,[['move',...p],['down',...p],['up',...p]])),[false,false,false,true]);
 const person=pace.watch();
 for(const p of spots)assert.equal(pace.clicks(person,[['move',...p,14],['down',...p],['up',...p]]),false);
 const pen=pace.watch();for(const p of spots)assert.equal(pace.clicks(pen,[['down',...p,'pen']]),false);
 const still=pace.watch();for(let i=0;i<20;i++)assert.equal(pace.clicks(still,[['down',400,400]]),false);
 console.log('PASS rules for page speed and clicks');
}
const dir='tests/run-'+Date.now()+'-'+process.pid;
fs.mkdirSync(dir+'/guard-private',{recursive:true});
fs.cpSync('gate/public',dir+'/public',{recursive:true});
for(const n of fs.readdirSync('gate/guard-private'))if(!n.includes('sqlite'))fs.cpSync('gate/guard-private/'+n,dir+'/guard-private/'+n,{recursive:true});
const tweak=(name,transform)=>{const p=dir+'/guard-private/'+name;fs.writeFileSync(p,transform(fs.readFileSync(p,'utf8')))};
const visualOnly=process.argv.includes('--visual'), streamOnly=process.argv.includes('--stream');
const stream='http://127.0.0.1:18984',port=visualOnly?'18986':'18985',gate='http://127.0.0.1:'+port;
fs.writeFileSync(dir+'/guard-private/stream-url.txt',stream);
tweak('bridge.php',s=>s.replace('~^https://[a-zA-Z0-9.-]+$~D','~^http://127\\.0\\.0\\.1:18984$~D').replaceAll('CURLPROTO_HTTPS','CURLPROTO_HTTP'));
tweak('guard.php',s=>s.replace("'origin'=>'https://'", "'origin'=>'http://'"));
tweak('alert-email.txt',()=>'owner@example.com');
// Mail goes to a file through a stand-in sendmail.
fs.writeFileSync(dir+'/mail.sh','#!/bin/sh\ncat >> "$(dirname "$0")/mail.txt"\n',{mode:0o755});
const mails=()=>{try{return fs.readFileSync(dir+'/mail.txt','utf8').split('Subject: ').length-1}catch{return 0}};
const common={windowsHide:true,stdio:['ignore','pipe','pipe']};
// --visual runs with PHP alone, as on hosting without the stream. --stream runs only the stream part.
const app=visualOnly?null:child.spawn(process.execPath,['stream/app.js'],{...common,env:{...process.env,PORT:'18984'}});
const server=child.spawn('php',['-d','sendmail_path='+fs.realpathSync(dir)+'/mail.sh','-S','127.0.0.1:'+port,'-t',dir+'/public','tests/test-router.php'],{...common,env:{...process.env,PHP_CLI_SERVER_WORKERS:'6'}});
let log='';for(const p of [app,server].filter(Boolean))p.stderr.on('data',d=>log+=d);
(async()=>{
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN,chromiumSandbox:true});
 // hidden: an agent that conceals navigator.webdriver, so only its behaviour gives it away.
 const make=async(hidden=true)=>{
  const c=await browser.newContext({viewport:{width:1360,height:805},...(hidden?{userAgent:'Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0.0.0 Safari/537.36'}:{})});
  if(hidden)await c.addInitScript(()=>Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false}));
  const p=await c.newPage();p.setDefaultTimeout(42000);p.on('dialog',d=>d.accept());return p;
 };
 const login=async(page,key)=>{await page.locator('#key').fill(key);await page.locator('form button').click();await page.waitForLoadState('domcontentloaded')};
 const a=await make();
 await a.goto(gate+'/manage/');await login(a,fs.readFileSync('OWNER-KEY-2.txt','utf8').trim());
 if(!visualOnly){
  await a.locator('[value=test]').click({timeout:60000});await a.waitForLoadState('domcontentloaded');
  console.log('Health:',(await a.locator('.check').innerText()).replace(/\n/g,' '));
 }
 const invite=async(mode,label)=>{
  await a.goto(gate+'/manage/');await a.check('[value='+mode+']');assert.equal(await a.locator('[name=project]').inputValue(),'sample');await a.fill('[name=label]',label);
  assert.equal(await a.isChecked('[name=approval]'),true);assert.equal(await a.isEnabled('[name=approval]'),true);
  await a.locator('[value=issue]').click();return a.locator('#code').innerText();
 };
 const row=label=>a.locator('#sessions .pass',{hasText:label});
 const approve=async label=>{await a.goto(gate+'/manage/');await row(label).locator('[value=approve]').click();await a.waitForLoadState('domcontentloaded')};
 const alerts=async label=>{await a.goto(gate+'/manage/');return a.locator('#alerts .pass',{hasText:label}).allInnerTexts()};
 const enter=async(p,mode,label)=>{const code=await invite(mode,label);await p.goto(gate+'/');await login(p,code)};

 if(!streamOnly){
 // 2. Visual review: approval, then a person's pace, then a sweep.
 const v=await make();await enter(v,'proof','Visual');
 await v.getByText('Waiting for approval').waitFor();
 const tile='/?page=home&size=desktop&tile=0', status=(p,u)=>p.evaluate(async u=>(await fetch(u)).status,u);
 assert.equal(await status(v,tile),403);
 await approve('Visual');await v.locator('main img').first().waitFor({timeout:12000});
 assert.equal(await status(v,tile),200);
 for(const page of ['services','work'])await v.goto(gate+'/?page='+page+'&size=desktop');
 assert.equal((await alerts('Visual')).length,0);
 let opened=3;
 for(const page of ['team','prices','planner','about','contact']){await v.goto(gate+'/?page='+page+'&size=desktop');if(await v.locator('main img').count())opened++;}
 assert.equal(opened,4);
 assert.equal(await status(v,tile),403);
 let seen=await alerts('Visual');assert.equal(seen.length,1);assert.match(seen[0],/faster than a person/);
 assert.match(await row('Visual').innerText(),/Paused/);assert.match(await a.title(),/^\(1\)/);assert.equal(mails(),1);
 console.log('PASS visual review waits for approval, a sweep stops at page',opened+1,'of 8, dashboard and email alert');
 await a.screenshot({path:'alerts21.png',fullPage:true});
 await approve('Visual');assert.equal((await alerts('Visual')).length,0);
 await v.goto(gate+'/?page=about&size=desktop');assert.ok(await v.locator('main img').count());
 console.log('PASS visual review continues after approval');

 // 3. Images requested directly, without opening their page.
 assert.equal(await status(v,'/?page=prices&size=phone&tile=0'),403);
 assert.match((await alerts('Visual'))[0],/without opening the page/);
 console.log('PASS direct image requests pause the review');

 // Image limits come from this installation's own settings, read on the server.
 fs.writeFileSync(dir+'/guard-private/limits.json','{"images":[[6,60]]}');
 await approve('Visual');await v.goto(gate+'/robots.txt');
 const got=await v.evaluate(async()=>{
  await fetch('/?page=about&size=desktop');
  return Promise.all([0,1,2,3,4,5,0,1,2,3].map(async i=>(await fetch('/?page=about&size=desktop&tile='+i)).status));
 });
 const served=got.filter(x=>x===200).length;assert.ok(served>0&&served<=5,String(got));
 seen=await alerts('Visual');assert.equal(seen.length,1);assert.match(seen[0],/more page images/);
 fs.writeFileSync(dir+'/guard-private/limits.json','{"pages":"oops"}');
 await a.goto(gate+'/manage/');await a.getByText('limits.json has a mistake').waitFor();
 tweak('limits.json',()=>'{}');
 console.log('PASS image limit holds for 10 parallel requests, and uses the installation settings');

 // 4. A tool that announces itself is flagged before the first approval.
 const t=await make(false);await enter(t,'proof','Tool');
 await t.getByText('Waiting for approval').waitFor();
 assert.match((await alerts('Tool'))[0],/automation tool/);
 console.log('PASS self-declared automation raises an alert while waiting');

 }
 if(!visualOnly){
 // 5. Interactive stream: approval, moves like a person, then jumps between places.
 const s=await make();let frames=0;
 s.on('response',r=>{if(r.url()===stream+'/frame'&&r.status()===200)frames++});
 const live=async(label,after)=>{await approve(label);await s.locator('#status.live').waitFor();const n=frames;while(frames<n+3)await wait(100);await after?.()};
 await enter(s,'stream','Streamer');await s.getByText('Waiting for approval').waitFor();assert.equal(frames,0);
 const spots=[[300,700],[900,500],[500,300],[1100,650],[250,400],[800,740]];
 await live('Streamer',async()=>{
  for(const [x,y] of spots){await s.mouse.move(x,y,{steps:12});await s.mouse.click(x,y);await wait(300)}
  await wait(6500);assert.equal(await s.locator('#status.live').count(),1);
 });
 assert.equal((await alerts('Streamer')).length,0);
 console.log('PASS person-like clicks are not flagged');
 for(const [x,y] of spots){await s.mouse.click(x,y);await wait(400)}
 await s.getByText('Review paused').waitFor({timeout:12000});
 const stopped=frames;await wait(7000);assert.equal(frames,stopped);
 assert.match((await alerts('Streamer'))[0],/without moving the mouse/);
 console.log('PASS jumping clicks pause the stream and raise an alert');

 // 6. Fast page changes in the stream, with natural mouse movement.
 await live('Streamer');
 const bar=await s.locator('#view').boundingBox();
 const links=(process.env.NAV_X||'245,335,425,515,605,695,785,875').split(',').filter(Boolean).map(Number);
 if(links.length>=5){
  let last=frames;
  for(const x of [...links,...links]){await s.mouse.move(x,bar.y+300,{steps:6});await s.mouse.move(x,bar.y+32,{steps:10});await s.mouse.click(x,bar.y+32).catch(()=>{});await wait(1500);if(await s.getByText('Review paused').isVisible())break}
  await s.getByText('Review paused').waitFor({timeout:12000});
  assert.match((await alerts('Streamer'))[0],/faster than a person/);
  console.log('PASS fast page changes pause the stream and raise an alert');
 }else throw Error('NAV_X needs at least five menu link positions');
 }
 if(/PHP (?:Warning|Fatal|Deprecated)|DemoVeil:/.test(log))throw Error('PHP logged errors');
 }catch(err){console.error(err.stack,log.slice(-700));process.exitCode=1}
 finally{await browser?.close();app?.kill();server.kill()}
})();
