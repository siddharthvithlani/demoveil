'use strict';
// Spots robotic browsing from what the renderer itself sees. The limits come from the signed ticket.
const CLICKS=6, ODD=4, FAR=60, TRAIL=2;
const watch=()=>({pages:[],page:'',clicks:[],trail:0,last:null});
// Returns true when most recent clicks landed in a new place with no pointer travel before them.
function clicks(w,events){
  for(const [kind,a,b,extra] of events){
    if(!['move','down'].includes(kind)||!Number.isFinite(a)||!Number.isFinite(b))continue;
    // The viewer merges quick moves into one event and sends how many there were.
    if(kind==='move'){w.trail+=Number.isInteger(extra)&&extra>0&&extra<1000?extra:1;continue}
    const jump=!w.last||Math.hypot(a-w.last[0],b-w.last[1])>FAR;
    // A pen can touch down anywhere, so it never counts.
    w.clicks.push(extra!=='pen'&&jump&&w.trail<=TRAIL);
    if(w.clicks.length>CLICKS)w.clicks.shift();
    w.last=[a,b];w.trail=0;
  }
  return w.clicks.filter(Boolean).length>=ODD;
}
// Returns true when pages open faster than any [pages, seconds] limit.
function pages(w,page,now,limits){
  if(!page||page===w.page)return false;
  w.page=page;w.pages.push(now);
  if(w.pages.length>200)w.pages.shift();
  return limits.some(([n,seconds])=>w.pages.filter(t=>t>now-seconds*1000).length>=n);
}
module.exports={watch,clicks,pages};
