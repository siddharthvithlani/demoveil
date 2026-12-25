const engine=require('../stream/renderer'), assert=require('node:assert/strict');
(async()=>{
 const browser=await engine.launch();
 try{
 const d={width:1360,height:760},m={width:390,height:790};
 const s=await engine.open(browser,{project:'sample',label:'Input test',id:'CHECK'},d);
 const p=s.page;
 async function target(q){const b=await p.locator(q).first().boundingBox();return [b.x+b.width/2,b.y+b.height/2]}
 async function click(q){const pt=await target(q);await engine.frame(s,d,[['down',...pt],['up',...pt]])}
 await click('#lang');
 await click('dialog[open] button:has-text("हिन्दी")');
 assert.equal(await p.locator('#lang').inputValue(),'hi');
 await click('#lang');await click('dialog[open] button:has-text("English")');
 await click('nav a[href*="planner"]');
 await p.waitForSelector('#code');
 await click('#code');await engine.frame(s,d,[['text','DEMO'],['key','Enter']]);
 await p.waitForFunction(()=>document.querySelector('.result')?.textContent);
 assert.match(await p.locator('.result').innerText(),/Sample only/i);
 console.log('PASS language, form input and sample tracking');
 await engine.frame(s,m,[]);
 const pt=await target('#menu');
 await engine.frame(s,m,[['touchStart',...pt],['touchEnd']]);
 await p.waitForSelector('nav a[href*="planner"]:visible',{timeout:2800});
 await p.waitForTimeout(380);
 const link=await target('nav a[href*="planner"]');
 await engine.frame(s,m,[['touchStart',...link],['touchEnd']]);
 await p.waitForSelector('#steps',{timeout:3500});
 console.log('PASS phone touch menu and page selection');
 }finally{await browser.close()}
})();
