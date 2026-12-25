// Takes screenshots of the real-website mode and checks that the dashboard finds whose they are.
// Uses the sample website and loopback only.
const fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto'),child=require('child_process'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'dg-screen-')),port=process.env.TEST_PORT||'18990',gate='http://127.0.0.1:'+port;
const priv=dir+'/guard-private/',owner=crypto.randomBytes(16).toString('hex');
fs.cpSync(root+'/gate',dir,{recursive:true,filter:f=>!f.includes('sqlite')});
fs.writeFileSync(priv+'owner.sha256',crypto.createHash('sha256').update(owner).digest('hex'));
fs.cpSync(root+'/stream/projects/sample',priv+'sites/sample/files',{recursive:true});
fs.writeFileSync(priv+'sites/sample/site.json','{"name":"Sample site"}');
const server=child.spawn('php',['-S','127.0.0.1:'+port,'-t',dir+'/public',__dirname+'/test-router.php'],{stdio:['ignore','ignore','pipe'],env:{...process.env,PHP_CLI_SERVER_WORKERS:'4'}});
let log='';server.stderr.on('data',d=>log+=d);
(async()=>{
 let browser;
 try{
 for(let i=0;;i++){try{await fetch(gate);break}catch(e){if(i>40)throw e;await new Promise(r=>setTimeout(r,100))}}
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN,chromiumSandbox:true});
 const o=await (await browser.newContext()).newPage();o.setDefaultTimeout(20000);
 await o.goto(gate+'/manage/');await o.fill('#key',owner);await o.click('form button');
 const visit=async(name,options)=>{
  await o.goto(gate+'/manage/');await o.check('[value=site]');await o.fill('[name=label]',name);await o.uncheck('[name=approval]');await o.click('[value=issue]');
  const code=await o.locator('#code').innerText(),c=await browser.newContext({userAgent:'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',...options});
  await c.addInitScript(()=>Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false}));
  const p=await c.newPage();p.setDefaultTimeout(20000);await p.goto(gate+'/');await p.fill('#key',code);await p.click('form button');await p.waitForSelector('nav a[href*="planner"]',{state:'attached'});await p.waitForLoadState('networkidle');return p;
 };
 const trace=async(what,shot,type='image/png')=>{
  await o.setInputFiles('#leak',{name:'leak',mimeType:type,buffer:shot});await o.click('#leakgo');await o.waitForFunction(()=>!document.getElementById('leakgo').disabled,null,{timeout:60000});
  const names=await o.locator('#leakfound h2').allInnerTexts();console.log(what.padEnd(30),names.join()||'nobody',(await o.locator('#leakfound').innerText()).match(/score [\d.]+/)?.[0]??'');return names;
 };
 const phone=await visit('Phone person',{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true}),desk=await visit('Desk person',{viewport:{width:1440,height:900}});
 await o.goto(gate+'/manage/');
 for(const [p,name] of [[phone,'Phone person'],[desk,'Desk person']]){
  assert.deepEqual(await trace(name+', PNG',await p.screenshot()),[name]);
  assert.deepEqual(await trace(name+', JPEG 60',await p.screenshot({type:'jpeg',quality:60}),'image/jpeg'),[name]);
  // The layer does not catch clicks or make the page larger, and without it nobody is accused.
  const [hit,grow]=await p.evaluate(()=>{const e=document.documentElement.lastElementChild,d=document.documentElement,a=d.scrollWidth+'x'+d.scrollHeight,hit=document.elementFromPoint(40,40)===e;e.remove();return [hit,a!==d.scrollWidth+'x'+d.scrollHeight]});
  assert.equal(hit||grow,false);
  assert.deepEqual(await trace(name+', layer removed',await p.screenshot()),[]);
 }
 assert.doesNotMatch(log,/PHP (Warning|Fatal|Deprecated)|DemoVeil:/);
 console.log('PASS real-website screenshots name the right person and nobody else');
 }catch(e){console.error(e.message,log.split('\n').filter(l=>/PHP|Veil/.test(l)).slice(-5));process.exitCode=1}
 finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})}
})();
