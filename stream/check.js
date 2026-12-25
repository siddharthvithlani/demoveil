'use strict';
// Opens every project once. A project must load and give a picture before it can be offered to a client.
async function check(){
 const began=Date.now(), passed=[], failed=[];
 let browser, step='Install the Node dependencies', ms=0;
 try{
   const engine=require('./renderer');
   step='Add a website folder with an index.html under dg2-stream/projects';
   const all=engine.projects();
   if(!all.length)throw Error('No projects');
   step='Ask the host about Chromium, its Linux libraries and permission to run the sandbox';
   browser=await engine.launch();
   for(const project of all){
     // The login site waits 40 seconds for this answer.
     const left=30000-(Date.now()-began);
     if(left<3000){failed.push(project);continue}
     let s;
     try{
       s=await engine.open(browser,{id:'TEST0000',label:'Compatibility check',project},{width:960,height:600});
       if(s.ready)await s.page.waitForFunction(n=>!!window[n],s.ready,{timeout:Math.min(12000,left)});
       const start=Date.now();
       await engine.frame(s,{width:960,height:600},[]);
       ms=Math.max(ms,Date.now()-start);
       passed.push(project);
     }catch(err){console.error('Project check failed:',project,err.message);failed.push(project)}
     finally{await s?.ctx.close().catch(()=>{})}
   }
   step='Chromium opened, but no project could start: '+failed.join(', ')+'. Check demo.json, WebGL support, CPU and memory';
   if(!passed.length)throw Error('No project passed');
   return {ok:true,projects:passed,failed,ms};
 }catch(err){
   console.error('Browser check failed:',err.message);
   return {ok:false,message:step};
 }finally{await browser?.close().catch(()=>{})}
}
module.exports=check;
if(require.main===module)check().then(r=>{console.log(r);process.exitCode=r.ok?0:1});
