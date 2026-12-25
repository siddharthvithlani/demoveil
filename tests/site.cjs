// The real-website mode: only the approved device gets files, and access stops at once.
// Uses the sample website and loopback only. SUBFOLDER=/review tests an installation in a folder.
const fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto'),child=require('child_process'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'dg-site-')),port=process.env.TEST_PORT||'18989',folder=process.env.SUBFOLDER||'',host='http://127.0.0.1:'+port,gate=host+folder;
const priv=dir+'/guard-private/',owner=crypto.randomBytes(16).toString('hex'),wait=n=>new Promise(r=>setTimeout(r,n));
fs.cpSync(root+'/gate',dir,{recursive:true,filter:f=>!f.includes('sqlite')});
fs.writeFileSync(priv+'owner.sha256',crypto.createHash('sha256').update(owner).digest('hex'));
fs.cpSync(root+'/stream/projects/sample',priv+'sites/sample/files',{recursive:true});
fs.writeFileSync(priv+'sites/sample/site.json','{"name":"Sample site"}');
fs.writeFileSync(priv+'sites/sample/files/secret.php','<?php echo 1;');
fs.writeFileSync(priv+'sites/sample/hooks.php',`<?php return ['file'=>fn($n,$b,$v)=>str_ends_with($n,'.css')?$b.'/*'.substr($v['mark'],0,12).'*/':$b,
 'api'=>['api/echo'=>function($v){header('Content-Type: application/json');echo json_encode(['got'=>file_get_contents('php://input'),'id'=>$v['id']]);}],
 'open'=>['api/open'=>function(){echo 'pixel';}]];`);
if(folder){fs.mkdirSync(dir+'/web');fs.renameSync(dir+'/public',dir+'/web'+folder);const f=dir+'/web'+folder+'/index.php';fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace("dirname(__DIR__).'/guard-private'","dirname(__DIR__,2).'/guard-private'"))}
const server=child.spawn('php',['-S','127.0.0.1:'+port,'-t',dir+(folder?'/web':'/public'),__dirname+'/test-router.php'],{stdio:['ignore','ignore','pipe'],env:{...process.env,PHP_CLI_SERVER_WORKERS:'6'}});
let log='';server.stderr.on('data',d=>log+=d);
const agent='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
(async()=>{
 let browser;
 try{
 for(let i=0;;i++){try{await fetch(gate+'/');break}catch(e){if(i>40)throw e;await wait(100)}}
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN,chromiumSandbox:true});
 const o=await (await browser.newContext()).newPage();o.setDefaultTimeout(15000);o.on('dialog',d=>d.accept());
 await o.goto(gate+'/manage/');await o.fill('#key',owner);await o.click('form button');
 const issue=async name=>{await o.goto(gate+'/manage/');await o.check('[value=site]');await o.selectOption('[name=project]','sample');await o.fill('[name=label]',name);await o.click('[value=issue]');return o.locator('#code').innerText()};
 const act=async(name,button)=>{await o.goto(gate+'/manage/');await o.locator('#sessions .pass',{hasText:name}).locator(`[value=${button}]`).click();await o.waitForLoadState()};
 const visitor=async(options={})=>{const c=await browser.newContext({userAgent:agent,...options});await c.addInitScript(()=>Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false}));const p=await c.newPage();p.setDefaultTimeout(15000);return p};
 const enter=async(p,code)=>{await p.goto(gate+'/');await p.fill('#key',code);await p.click('form button');await p.waitForSelector('text=Waiting for approval')};
 const status=(p,u,o)=>p.evaluate(async([u,o])=>{const r=await fetch(u,o);return r.status},[folder+u,o]);
 const inside=p=>p.waitForSelector('nav a[href*="planner"]',{state:'attached'});
 const asset=fs.readdirSync(priv+'sites/sample/files',{recursive:true}).map(String).find(f=>f.endsWith('.js')),style=fs.readdirSync(priv+'sites/sample/files',{recursive:true}).map(String).find(f=>f.endsWith('.css'));

 for(const u of ['/'+asset,'/planner/','/planner','/api/echo','/site.json','/../guard-private/demo-v2.sqlite'])assert.equal((await fetch(gate+u,{redirect:'manual'})).status,403,u);
 assert.equal(await (await fetch(gate+'/api/open',{headers:{'sec-fetch-site':'cross-site'}})).text(),'pixel');
 const v=await visitor();await enter(v,await issue('First'));
 assert.equal(await status(v,'/'+asset),403);assert.equal(await status(v,'/api/echo',{method:'POST',body:'x'}),403);
 console.log('PASS nothing opens without a code or before approval');

 const problems=[];v.on('console',m=>{if(m.type()==='error')problems.push(m.text())});v.on('pageerror',e=>problems.push(e.message));
 await act('First','approve');await inside(v);await v.waitForLoadState('networkidle');
 assert.deepEqual(problems,[]);
 assert.deepEqual(await v.evaluate(async u=>(await fetch(u,{method:'POST',body:'hi'})).json().then(r=>r.got),folder+'/api/echo'),'hi');
 assert.equal(await status(v,'/secret.php'),404);assert.equal(await status(v,'/hooks.php'),404);assert.equal(await status(v,'/.htaccess'),404);
 problems.length=0;
 assert.match(await v.evaluate(()=>[...document.styleSheets].map(s=>s.href).join()),/\.css/);
 for(const page of ['planner/','about/','contact/']){await v.goto(gate+'/'+page);await v.waitForLoadState('networkidle')}
 assert.deepEqual(problems,[]);
 console.log('PASS the approved device gets the working website and its server calls');

 // A copied session cookie, first in another kind of browser and then in the same kind.
 const cookies=await v.context().cookies();
 const jar=cookies.map(c=>c.name+'='+c.value).join('; ');
 assert.equal((await fetch(gate+'/'+asset,{headers:{cookie:jar,'user-agent':'curl/8'}})).status,403);
 await act('First','approve').catch(()=>{});await v.goto(gate+'/');await inside(v);
 await v.goto('about:blank');
 const db=child.spawnSync('php',['-r',`$d=new PDO('sqlite:${priv}demo-v2.sqlite');$d->exec('UPDATE devices SET proved=proved-200');`]);assert.equal(db.status,0,String(db.stderr));
 const thief=await visitor();await thief.context().addCookies(cookies);await thief.goto(gate+'/');
 await thief.waitForSelector('text=locked to another device');assert.equal(await status(thief,'/'+asset),403);
 await o.goto(gate+'/manage/');assert.match(await o.locator('#alerts').innerText(),/another device/);
 console.log('PASS a copied session does not open the website on another device');

 await act('First','approve');await v.goto(gate+'/');await inside(v);
 // A script in the page that collects the files.
 assert.equal(await status(v,'/'+asset),403);
 await v.goto(gate+'/');await v.waitForSelector('text=Review paused');
 await o.goto(gate+'/manage/');assert.match(await o.locator('#alerts').innerText(),/collect the website files/);
 await act('First','approve');await inside(v);
 const all=fs.readdirSync(priv+'sites/sample/files',{recursive:true}).map(String).filter(f=>f.endsWith('.html'));assert.ok(all.length>=8);
 for(const f of all)await v.goto(gate+'/'+f);
 await v.waitForSelector('text=Review paused');
 console.log('PASS collecting files or rushing through pages pauses the review');

 await act('First','approve');await inside(v);await act('First','revoke');
 await v.goto(gate+'/planner/',{waitUntil:'commit'});assert.equal(await v.locator('nav a').count(),0);
 assert.equal(await status(v,'/'+asset),403);
 const open=await visitor();await enter(open,await issue('Second'));await act('Second','approve');await inside(open);
 await act('Second','revoke');const t=Date.now();await open.waitForSelector('#key',{timeout:15000});
 console.log('PASS revoke stops files at once and closes an open page in',Math.round((Date.now()-t)/1000),'s');
 assert.doesNotMatch(log,/PHP (Warning|Fatal|Deprecated)|DemoVeil:/);
 }catch(e){console.error(e.stack.split('\n').filter(l=>/site.cjs/.test(l))[0]);for(const c of browser?.contexts()??[])for(const p of c.pages())console.error(p.url(),(await p.locator('body').innerText().catch(()=>'')).slice(0,300).replace(/\n+/g,' | '));console.error(e.message,log.split('\n').filter(l=>/PHP|Veil/.test(l)).slice(-5));process.exitCode=1}
 finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})}
})();
