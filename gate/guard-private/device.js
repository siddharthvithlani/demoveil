set=>{
 const url=set.base+'/check?id='+set.id,wait=n=>new Promise(r=>setTimeout(r,n)),door=set.mode==='door';
 const deadline=Date.now()+set.left;
 let challenge='',keys,busy=null,robotic=navigator.webdriver===true,stopped=false;
 const leave=()=>{document.documentElement.style.visibility='hidden';location.replace(set.base+'/?enter=1')};
 const store=(kind,run)=>new Promise((ok,no)=>{
  const open=indexedDB.open('demoveil',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('keys');
  open.onerror=()=>no(open.error);
  open.onsuccess=()=>{const t=open.result.transaction('keys',kind),q=run(t.objectStore('keys'));t.oncomplete=()=>{open.result.close();ok(q.result)};t.onerror=()=>no(t.error)};
 });
 async function pair(){
  const old=await store('readonly',s=>s.get(set.id));
  if(old)return old;
  // The private half cannot be read or exported, not even by this page.
  const made=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  await store('readwrite',s=>s.add(made,set.id)).catch(()=>{});
  return store('readonly',s=>s.get(set.id));
 }
 const text=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
 async function check(extra=''){
  keys??=await pair();
  for(let tries=0;tries<3;tries++){
   if(!challenge)challenge=(await fetch(url+(robotic?'&auto=1':'')+extra,{cache:'no-store'})).headers.get('x-challenge')||'';
   if(!challenge)return 403;
   const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,new TextEncoder().encode(challenge));
   const r=await fetch(url,{method:'POST',cache:'no-store',body:new URLSearchParams({challenge,signature:text(signature),key:text(await crypto.subtle.exportKey('raw',keys.publicKey))})});
   challenge='';
   if(r.status!==425)return r.status;
  }
  return 0;
 }
 function look(extra){
  return busy??=check(extra).then(status=>{
   if(status===403)leave();
   else if(status===409){if(!door)return location.reload();stopped=true;say('This invitation is locked to another device. Please ask for a new code.')}
   else if(status===204&&door)location.reload();
   else if(status===202&&!door)location.reload();
  }).finally(()=>{busy=null});
 }
 const say=s=>{const p=document.getElementById('note');if(p)p.textContent=s};
 if(door&&!(window.crypto?.subtle&&window.indexedDB))return say('This browser cannot open the review. Please use a current version of Chrome, Edge, Safari or Firefox.');
 if(set.left<2147483647)setTimeout(leave,set.left);
 (async()=>{while(!stopped){
  if(Date.now()>=deadline)return leave();
  if(door||!document.hidden)await look().catch(e=>{if(door&&!(e instanceof TypeError))say('This browser could not save its key. Leave private browsing and try again.')});
  await wait(door?3000:10000);
 }})();
 if(door)return;
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)look().catch(()=>{})});
 addEventListener('pageshow',e=>{if(e.persisted)look().catch(()=>{})});
 // Clicks that jump to a new place without any mouse travel. Clicks made by the website's own code are ignored.
 let travel=0,odd=[];
 const kept='odd-'+set.id;
 try{odd=JSON.parse(sessionStorage.getItem(kept))||[]}catch{}
 addEventListener('pointermove',()=>travel++,{passive:true});
 addEventListener('click',e=>{
  if(!e.isTrusted||e.pointerType!=='mouse'||!e.detail||e.target.closest?.('select'))return;
  const last=odd.at(-1),jump=!last||Math.hypot(e.clientX-last[0],e.clientY-last[1])>60;
  odd=[...odd,[e.clientX,e.clientY,jump&&travel<=2]].slice(-6);travel=0;
  try{sessionStorage.setItem(kept,JSON.stringify(odd))}catch{}
  if(odd.filter(c=>c[2]).length>=4){try{sessionStorage.removeItem(kept)}catch{}odd=[];fetch(url+'&auto=clicks',{keepalive:true}).then(()=>look(),()=>{})}
 },true);
}
