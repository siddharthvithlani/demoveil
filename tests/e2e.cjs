// Runs from v2 in a disposable loopback setup. No production host details required.
const fs=require('fs'),child=require('child_process'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const wait=n=>new Promise(r=>setTimeout(r,n));
const dir='tests/run-'+Date.now();
fs.mkdirSync(dir+'/guard-private',{recursive:true});
fs.cpSync('gate/public',dir+'/public',{recursive:true});
for(const n of fs.readdirSync('gate/guard-private')){
 if(n==='proofs'){fs.cpSync('gate/guard-private/proofs',dir+'/guard-private/proofs',{recursive:true});continue}
 if(n.includes('sqlite'))continue;
 fs.copyFileSync('gate/guard-private/'+n,dir+'/guard-private/'+n);
}
const tweak=(name,transform)=>{const p=dir+'/guard-private/'+name;fs.writeFileSync(p,transform(fs.readFileSync(p,'utf8')))};
const stream='http://127.0.0.1:18984',gate='http://127.0.0.1:18985';
fs.writeFileSync(dir+'/guard-private/stream-url.txt',stream);
tweak('bridge.php',s=>s.replace('~^https://[a-zA-Z0-9.-]+$~D','~^http://127\\.0\\.0\\.1:18984$~D').replaceAll('CURLPROTO_HTTPS','CURLPROTO_HTTP'));
tweak('guard.php',s=>s.replace("'origin'=>'https://'", "'origin'=>'http://'"));
const common={windowsHide:true,stdio:['ignore','pipe','pipe']};
const app=child.spawn(process.execPath,['stream/app.js'],{...common,env:{...process.env,PORT:'18984'}});
const server=child.spawn('php',['-S','127.0.0.1:18985','-t',dir+'/public','tests/test-router.php'],common);
let log='';for(const p of [app,server])p.stderr.on('data',d=>{log+=d;if(p===app)console.log(String(d).slice(-300))});
(async()=>{
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN,chromiumSandbox:true});
 const make=async(w=1360,h=805)=>{const p=await browser.newPage({viewport:{width:w,height:h}});p.setDefaultTimeout(42000);p.on('pageerror',e=>console.log('PAGE ERROR',e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,145))});return p};
 const a=await make(),v=await make(),v2=await make(390,844);let status='',n=0;let frames=[],forbidden=[];
 v.on('request',r=>{if(!['/','/grant'].includes(new URL(r.url()).pathname)&&r.url()!==stream+'/frame')forbidden.push(r.url())});
 v.on('response',r=>{if(r.url()===stream+'/frame' && r.status()===200){n++;status=r.headers()['x-guard-page'];assert.equal(r.headers()['content-type'],'image/jpeg');frames.push(Date.now())}});
 for(const url of ['/projects/sample/index.html','/pair.key','/app.js','/assets/home.js'])assert.equal((await fetch(stream+url)).status,404);
 assert.equal((await fetch(stream+'/frame',{method:'POST',body:'{}'})).status,403);
 async function login(page,key){
  await page.locator('#key').fill(key);await page.locator('form button').click();await page.waitForLoadState('domcontentloaded');
 }
 await a.goto(gate+'/manage/');
 await login(a,fs.readFileSync('OWNER-KEY-2.txt','utf8').trim());
 await a.locator('[value=test]').click({timeout:60000});
 await a.waitForLoadState('domcontentloaded');
 console.log('Health:',await a.locator('.check').innerText());
 assert.equal(await a.locator('[value=stream]').isChecked(),true);
 await a.screenshot({path:'dashboard2.png'});
 await a.fill('[name=label]','Asha Rao');
 await a.check('[name=approval]');
 await a.locator('[value=issue]').click();
 const code=await a.locator('#code').innerText();
 await v.goto(gate+'/');await login(v,code);await v.getByText('Waiting for approval').waitFor();
 await v2.goto(gate+'/');await login(v2,code);assert.match(await v2.locator('.alert').innerText(),/already used/);
 assert.equal(n,0);
 await a.goto(gate+'/manage/');await a.locator('[value=approve]').click();
 await v.locator('#status.live').waitFor();
 console.log('PASS pairing, preflight, claim, approval and stream startup');
 async function until(f,ms=24000){let t=Date.now();while(!f()){if(Date.now()-t>ms)throw Error('Timeout waiting for frames '+status+' '+n+' '+await v.locator('body').innerText());await wait(120)}}
 await until(()=>n>=5);
 await v.screenshot({path:'stream2.png'});
 console.log('Home frame intervals (ms)',frames.slice(1,5).map((t,i)=>t-frames[i]));
 const bar=await v.locator('#view').boundingBox();
 // Use the real rendered menu link, found at the top of the desktop layout.
 const nav=await v.evaluate(()=>document.getElementById('view').width);
 console.log('Canvas',nav,bar);
 const x=Number(process.env.PLANNER_X||695);
 await v.mouse.click(x,bar.y+32);
 await until(()=>status==='planner',14000);
 const seen=n;await until(()=>n>seen+3);
 await v.screenshot({path:'planner2.png'});
 await v.mouse.wheel(0,530);const k=n;await until(()=>n>k+2);
 await v.setViewportSize({width:390,height:844});
 await v.waitForFunction(()=>document.getElementById('view').width===390);await wait(1200);
 await v.screenshot({path:'phone2.png'});
 console.log('PASS navigation, scroll and phone layout');
 assert.deepEqual(forbidden,[]);
 assert.equal(await v2.evaluate(async()=> (await fetch('/assets/home.js')).status),403);
 a.on('dialog',d=>d.accept());await a.locator('[value=revoke]').first().click();
 await v.getByText('Review ended').waitFor({timeout:16000});
 console.log('PASS viewer traffic isolation and revoke');
 if(/PHP (?:Warning|Fatal)|DemoVeil:/.test(log))throw Error('PHP logged errors');
 }catch(err){console.error(err.message,log.slice(-500));process.exitCode=1}
 finally{await browser?.close();app.kill();server.kill()}
})();
