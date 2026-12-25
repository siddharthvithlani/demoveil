<script>
(()=>{
 const id=<?= json_encode($pass['id']) ?>;
 const deadline=Date.now()+<?= max(0,$pass['expires']-time())*1000 ?>;
 let robotic=navigator.webdriver===true;
 function closePage(){document.documentElement.style.visibility='hidden';location.replace('<?= BASE ?>/?enter=1')}
 async function check(){
   if(Date.now()>=deadline)return closePage();
   try{
     const r=await fetch('<?= BASE ?>/check?id='+id+(robotic?'&auto=1':''),{cache:'no-store'});
     // 202 means the review was paused. Reloading shows the waiting page.
     if(r.status===202)location.reload();
     else if(r.status!==204)closePage();
   }catch{}
 }
 setTimeout(closePage,Math.max(0,deadline-Date.now()));
 setInterval(check,20000);
 // Scripted clicks are not trusted events. Clicks that jump to a new place without any mouse travel are also counted.
 let travel=0,odd=[];
 try{odd=JSON.parse(sessionStorage.getItem('odd-'+id))||[]}catch{}
 addEventListener('pointermove',()=>travel++,{passive:true});
 addEventListener('click',e=>{
   if(!e.isTrusted){robotic=true;check();return}
   if(e.pointerType!=='mouse'||!e.detail||e.target.closest('select'))return;
   const last=odd.at(-1);
   const jump=!last||Math.hypot(e.clientX-last[0],e.clientY-last[1])>60;
   odd=[...odd,[e.clientX,e.clientY,jump&&travel<=2]].slice(-6);travel=0;
   sessionStorage.setItem('odd-'+id,JSON.stringify(odd));
   if(odd.filter(c=>c[2]).length>=4){sessionStorage.removeItem('odd-'+id);fetch('<?= BASE ?>/check?id='+id+'&auto=clicks',{keepalive:true}).then(check,()=>{})}
 },true);
 if(robotic)check();
 addEventListener('pageshow',e=>{if(e.persisted)check()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
})();
</script>
