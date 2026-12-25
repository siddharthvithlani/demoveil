'use strict';
const http=require('node:http'), crypto=require('node:crypto'), fs=require('node:fs'), pace=require('./pace');
const keyFile=__dirname+'/pair.key';
const secret=fs.existsSync(keyFile)?fs.readFileSync(keyFile,'utf8').trim():'';
if(!/^[a-f0-9]{64}$/.test(secret))throw Error('Add pair.key next to app.js. Run maintenance/keygen.py on your computer to make one.');
const clock=()=>Math.floor(Date.now()/1000);
const dead=new Map(), held=new Map(), watched=new Map();
let slot=null,checking=false,closing=false;
function verify(token){
  if(typeof token!=='string')return;
  const [data,tag,extra]=token.split('.');
  if(extra!==undefined||!data||!/^[a-f0-9]{64}$/.test(tag))return;
  const mac=crypto.createHmac('sha256',secret).update(data).digest();
  if(!crypto.timingSafeEqual(mac,Buffer.from(tag,'hex')))return;
  const auth=JSON.parse(Buffer.from(data,'base64url').toString());
  return auth.exp>clock()&&auth.exp<=clock()+60 ? auth:null;
}
async function finish(s){
  if(!s||s.dead)return;
  s.dead=true;
  if(slot===s)slot=null;
  closing=true;
  try{const b=await s.launch.catch(()=>null);await b?.close().catch(()=>{})}finally{closing=false}
}
setInterval(()=>{
  const t=clock();
  for(const [id,expires] of dead)if(t>=expires)dead.delete(id);
  for(const [id,h] of held)if(t>=h.end)held.delete(id);
  for(const [id,w] of watched)if(t>=w.end)watched.delete(id);
  if(slot&&(t>=slot.end||t-slot.last>35||t-slot.active>300||t-slot.started>40&&slot.busy)){
    if(t-slot.active>300)dead.set(slot.id,slot.end);
    finish(slot);
  }
},1000).unref();
// Browsing history outlives the remote browser, so reconnecting does not reset the limits. A new approval does.
function history(a,round){
  let w=watched.get(a.id);
  if(!w||w.round<round)watched.set(a.id,w={...pace.watch(),round,end:a.end});
  return w;
}
// Stops frames until the owner approves again, which arrives as a ticket with a higher round.
async function hold(s,w,reason){
  held.set(s.id,{round:w.round,reason,end:s.end});
  await finish(s);
}
async function serve(req,res){
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Robots-Tag','noindex');
  const json=(status,data={})=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))};
  if(req.method!=='POST'||!['/control','/frame'].includes(req.url))return json(404);
  let raw='';req.setEncoding('utf8');
  for await(const chunk of req){raw+=chunk;if(raw.length>12000)return json(413)}
  const b=JSON.parse(raw), a=verify(b.ticket);
  if(!a)return json(403);
  if(req.url==='/control'){
    if(a.op==='test'){
      if(slot||checking||closing)return json(409,{ok:false,message:'Wait for the active review to finish.'});
      checking=true;
      try{return json(200,await require('./check')())}finally{checking=false}
    }
    if(a.op==='pulse'){
      const h=held.get(a.id);
      return json(200,{ok:true,hold:h?{round:h.round,reason:h.reason}:null});
    }
    if(a.op==='kill'){
      dead.set(a.id,clock()+60);
      if(slot?.id===a.id)await finish(slot);
      return json(200,{ok:true});
    }
    return json(403);
  }
  if(a.op!=='view'||a.origin!==req.headers.origin)return json(403);
  res.setHeader('Access-Control-Allow-Origin',a.origin);
  res.setHeader('Vary','Origin');
  res.setHeader('Access-Control-Expose-Headers','X-Guard-Input, X-Guard-Page');
  if(dead.has(a.id)||a.end<=clock())return json(403);
  const round=Number.isInteger(a.round)?a.round:0, limits=Array.isArray(a.pace)?a.pace:[];
  if(held.has(a.id)){
    if(held.get(a.id).round>=round)return json(423);
    held.delete(a.id);
  }
  if(checking||closing||slot&&slot.id!==a.id)return json(409);
  if(!Number.isInteger(b.width)||!Number.isInteger(b.height)||b.width<300||b.width>1366||b.height<240||b.height>1080||
     !Array.isArray(b.events)||b.events.length>40||b.events.some(e=>!Array.isArray(e)||e.length>4))return json(400);
  const engine=require('./renderer');
  const size={width:b.width,height:b.height};
  if(!slot){
    if(!engine.projects().includes(a.project))return json(404);
    slot={id:a.id,lease:a.lease,launch:engine.launch(),last:clock(),active:clock(),end:a.end,busy:false};
  }
  const s=slot, w=history(a,round);
  if(s.busy||s.lease!==a.lease)return json(409);
  if(clock()-s.active>=300){dead.set(s.id,s.end);await finish(s);return json(403)}
  s.busy=true;s.started=s.last=clock();
  if(b.events.some(e=>e[0]!=='move'))s.active=clock();
  try{
    if(pace.clicks(w,b.events)){await hold(s,w,'clicks');return json(423)}
    if(s.lastStart&&Date.now()-s.lastStart<115)await new Promise(r=>setTimeout(r,115-(Date.now()-s.lastStart)));
    if(s.dead)return json(403);
    s.lastStart=Date.now();
    if(!s.opened)s.opened=await engine.open(await s.launch,a,size);
    const image=await engine.frame(s.opened,size,b.events);
    const state=await s.opened.page.evaluate(()=>({
      input:document.activeElement?.matches('input:not([type=button]):not([type=submit]),textarea,[contenteditable=true]'),
      page:location.pathname.split('/')[1]||'home',path:location.pathname
    })).catch(()=>({}));
    if(pace.pages(w,state.path,Date.now(),limits)){await hold(s,w,'pages');return json(423)}
    if(s.dead||clock()>=s.end||clock()>=a.exp)return json(403);
    res.setHeader('X-Guard-Input',state.input?'1':'0');
    res.setHeader('X-Guard-Page',/^[\w-]{1,40}$/.test(state.page)?state.page:'page');
    res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':image.length});
    res.end(image);
  }catch(e){
    console.error('Renderer error',e.name);
    await finish(s);
    return json(503);
  }finally{s.busy=false}
}
const server=http.createServer((req,res)=>serve(req,res).catch(()=>{if(!res.headersSent)res.writeHead(400);res.end()}));
server.requestTimeout=15000;
server.listen(Number(process.env.PORT)||3000,'127.0.0.1');
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,async()=>{server.close();await finish(slot);process.exit()});

