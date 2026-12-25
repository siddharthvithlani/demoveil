// Checks the invitation log and the name on Visual review images. Loopback only.
// Set KEEP_IMAGES=<folder> to save the test images and look at them.
const fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto'),child=require('child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'dg-trace-'));
const gate='http://127.0.0.1:18987',owner=crypto.randomBytes(16).toString('hex');
fs.cpSync(root+'/gate',dir,{recursive:true,filter:f=>!f.includes('sqlite')});
// This test loads every picture, so it raises this installation's limits.
fs.writeFileSync(dir+'/guard-private/limits.json','{"pages":[[9999,60]],"images":[[9999,60]]}');
fs.writeFileSync(dir+'/guard-private/owner.sha256',crypto.createHash('sha256').update(owner).digest('hex'));
fs.writeFileSync(dir+'/guard-private/pair.key',crypto.randomBytes(32).toString('hex'));
const php=code=>{const r=child.spawnSync('php',['-r',code],{encoding:'utf8',env:{...process.env,DB:dir+'/guard-private/demo-v2.sqlite'}});assert.equal(r.status,0,r.stdout+r.stderr);return r.stdout};
const db=q=>php('$d=new PDO("sqlite:".getenv("DB"));$d->setAttribute(3,2);try{echo json_encode($d->query('+JSON.stringify(q).replaceAll('$','\\$')+')->fetchAll(2));}catch(Exception $e){echo json_encode($e->getMessage());}');
// A 2.0 database with one open invitation, to check the upgrade.
php('$d=new PDO("sqlite:".getenv("DB"));$d->exec("CREATE TABLE passes(id TEXT PRIMARY KEY, label TEXT, mode TEXT, code TEXT UNIQUE, session TEXT UNIQUE, expires INTEGER, used INTEGER, project TEXT, approved INTEGER, seen INTEGER, activity INTEGER, lease TEXT);INSERT INTO passes(id,label,mode,expires,project,approved) VALUES(\'OLD0000001\',\'From version two\',\'proof\',".(time()+900).",\'demo\',1)");');
const server=child.spawn('php',['-S','127.0.0.1:18987','-t',dir+'/public',__dirname+'/test-router.php'],{stdio:['ignore','ignore','pipe']});
let log='';server.stderr.on('data',d=>log+=d);
function browser(){
 const jar=new Map();
 return async(url,form)=>{
  const r=await fetch(gate+url,{redirect:'manual',method:form?'POST':'GET',headers:{cookie:[...jar].map(c=>c.join('=')).join('; ')},body:form&&new URLSearchParams({csrf:jar.get('__Host-guardForm'),...form})});
  for(const c of r.headers.getSetCookie()){const [k,v]=c.split(';')[0].split('=');jar.set(k,v)}
  return r;
 };
}
(async()=>{
 try{
 for(let i=0;;i++){try{await fetch(gate);break}catch(e){if(i>40)throw e;await new Promise(r=>setTimeout(r,100))}}
 const o=browser(),text=async(...a)=>(await o(...a)).text();
 await o('/manage/');assert.equal((await o('/manage/',{action:'login',key:owner})).status,303);
 assert.match(await text('/manage/?find=OLD0000001'),/From version two/);
 const invite=async label=>{
  const page=await text('/manage/',{action:'issue',mode:'proof',project:'sample',label,ttl:'30'}),code=page.match(/id="code">([^<]+)/)?.[1];
  assert.ok(code,'code issued');
  const v=browser();await v('/');assert.equal((await v('/?enter=1',{action:'login',key:code})).status,303);
  return {v,id:JSON.parse(db('SELECT id FROM passes ORDER BY rowid DESC LIMIT 1'))[0].id};
 };
 const a=await invite('Reviewer One (Acme)'),b=await invite('A Long Reviewer Name Here (32ch)');
 const get=async(v,q)=>{const t=Date.now(),r=await v('/?'+q);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/webp');return [Buffer.from(await r.arrayBuffer()),Date.now()-t]};
 let slow=0,count=0;
 const metas=fs.readdirSync(dir+'/guard-private/proofs/sample').filter(f=>/-(desktop|phone)\.json$/.test(f));
 for(const m of metas){
  const [,page,size]=m.match(/^(.+)-(desktop|phone)\.json$/),tiles=JSON.parse(fs.readFileSync(dir+'/guard-private/proofs/sample/'+m)).tiles;
  for(const x of [a,b])await x.v(`/?page=${page}&size=${size}`);
  for(const i of Object.keys(tiles)){
   const q=`page=${page}&size=${size}&tile=${i}`,[one,ms]=await get(a.v,q);
   slow=Math.max(slow,ms);count++;
   const [two]=await get(b.v,q);assert.notDeepEqual(one,two,q+' names its reviewer');
   if(process.env.KEEP_IMAGES){fs.mkdirSync(process.env.KEEP_IMAGES,{recursive:true});fs.writeFileSync(`${process.env.KEEP_IMAGES}/${page}-${size}-${i}.webp`,one);fs.writeFileSync(`${process.env.KEEP_IMAGES}/${page}-${size}-${i}-long.webp`,two)}
  }
 }
 const q='page=home&size=desktop&tile=0';assert.deepEqual((await get(a.v,q))[0],(await get(a.v,q))[0]);
 console.log(`PASS ${count} images differ per reviewer and stay the same on reload. Slowest ${slow} ms`);
 await o('/manage/',{action:'revoke',id:a.id});
 assert.equal((await a.v('/?'+q)).status,403);
 let page=await text('/manage/?find='+a.id);
 assert.match(page.split('id="log"')[1],/Reviewer One \(Acme\)[\s\S]*Revoked/);
 assert.doesNotMatch(page.split('id="sessions"')[1].split('id="log"')[0],/Reviewer One/);
 db(`UPDATE passes SET expires=${Math.floor(Date.now()/1000)-5} WHERE id='${b.id}'`);
 assert.match((await text('/manage/?find=long reviewer')).split('id="log"')[1],/Expired/);
 assert.match(await text('/manage/?find=%25'),/No invitation matches/);
 for(const s of ['DELETE FROM invitations',"UPDATE invitations SET label='x'"])assert.match(db(s),/permanent/);
 // Deleting a pass directly, as other code might, is still recorded.
 db("DELETE FROM passes WHERE id='OLD0000001'");
 assert.match(db("SELECT reason FROM invitations WHERE id='OLD0000001'"),/Closed/);
 console.log('PASS revoked, expired and closed invitations stay in the log, which cannot be deleted or renamed');
 assert.doesNotMatch(log,/PHP (Warning|Fatal|Deprecated)|DemoVeil:/);
 }catch(e){console.error(e,log.slice(-800));process.exitCode=1}
 finally{server.kill();fs.rmSync(dir,{recursive:true,force:true})}
})();
