// Finds which page a leaked picture shows and where, then measures how much lighter or darker
// each hidden cell is than in the original. The server compares that with its invitations.
const Trace=(()=>{
 const CELL=12, WIDE=96, LIMIT=20, pause=()=>new Promise(r=>setTimeout(r));
 const pow2=n=>{let p=1;while(p<n)p*=2;return p};
 function gray(source,w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,w,h);
  if(draw)draw(x);else x.drawImage(source,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data,g=new Float32Array(w*h);
  for(let i=0,k=0;i<g.length;i++,k+=4)g[i]=.299*d[k]+.587*d[k+1]+.114*d[k+2];
  return {g,w,h};
 }
 // Halve in steps, because one big reduction skips pixels in some browsers.
 function shrink(source,w,h){
  let s=source,sw=source.width,sh=source.height;
  while(sw/2>w&&sh/2>h){
   const c=document.createElement('canvas');c.width=sw=Math.ceil(sw/2);c.height=sh=Math.ceil(sh/2);
   const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(s,0,0,sw,sh);s=c;
  }
  return gray(s,w,h);
 }
 // Difference from the surrounding average, so that colour and brightness shifts do not matter.
 function detail({g,w,h},r){
  const sum=new Float64Array((w+1)*(h+1)),out=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0,row=0;x<w;x++){row+=g[y*w+x];sum[(y+1)*(w+1)+x+1]=sum[y*(w+1)+x+1]+row}
  for(let y=0;y<h;y++){
   const a=Math.max(0,y-r),b=Math.min(h,y+r+1);
   for(let x=0;x<w;x++){
    const l=Math.max(0,x-r),m=Math.min(w,x+r+1);
    const v=g[y*w+x]-(sum[b*(w+1)+m]-sum[a*(w+1)+m]-sum[b*(w+1)+l]+sum[a*(w+1)+l])/((b-a)*(m-l));
    // Limited, so that bold paint cannot outweigh the rest of the picture.
    out[y*w+x]=v>LIMIT?LIMIT:v<-LIMIT?-LIMIT:v;
   }
  }
  return {g:out,w,h};
 }
 function fft(re,im,n,start,step,inverse){
  for(let i=1,j=0;i<n;i++){
   let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;
   if(i<j){const a=start+i*step,b=start+j*step;let t=re[a];re[a]=re[b];re[b]=t;t=im[a];im[a]=im[b];im[b]=t}
  }
  const {c,s}=waves(n);
  for(let len=2;len<=n;len*=2){
   const half=len/2,jump=n/len;
   for(let k=0;k<half;k++){
    const wr=c[k*jump],wi=inverse?-s[k*jump]:s[k*jump];
    for(let i=k;i<n;i+=len){
     const a=start+i*step,b=a+half*step,xr=re[b]*wr-im[b]*wi,xi=re[b]*wi+im[b]*wr;
     re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi;
    }
   }
  }
 }
 const waveCache=new Map();
 function waves(n){
  if(!waveCache.has(n)){
   const c=new Float64Array(n/2),s=new Float64Array(n/2);
   for(let i=0;i<n/2;i++){c[i]=Math.cos(2*Math.PI*i/n);s[i]=-Math.sin(2*Math.PI*i/n)}
   waveCache.set(n,{c,s});
  }
  return waveCache.get(n);
 }
 const turned=new Map();
 function fft2(re,im,w,h,inverse){
  // Columns are turned into rows first, which is much faster than striding through memory.
  for(let y=0;y<h;y++)fft(re,im,w,y*w,1,inverse);
  if(!turned.has(w*h))turned.set(w*h,[new Float32Array(w*h),new Float32Array(w*h)]);
  const [tr,ti]=turned.get(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){tr[x*h+y]=re[y*w+x];ti[x*h+y]=im[y*w+x]}
  for(let x=0;x<w;x++)fft(tr,ti,h,x*h,1,inverse);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){re[y*w+x]=tr[x*h+y];im[y*w+x]=ti[x*h+y]}
 }
 async function loadPage(site,p){
  const images=[];let y=0;
  for(let i=0;i<p.tiles;i++){
   const r=await fetch('?'+new URLSearchParams({original:site,page:p.page,size:p.size,tile:i}));
   if(!r.ok)throw Error('One of the original pictures could not be loaded.');
   const img=await createImageBitmap(await r.blob());images.push({img,y,h:img.height});y+=img.height;
  }
  return {...p,width:images[0].img.width,height:y,images};
 }
 // The page, or a slice of it, at a given number of pixels across.
 function pageGray(page,across,top=0,bottom=page.height){
  const k=across/page.width,h=Math.max(1,Math.round((bottom-top)*k));
  return gray(null,across,h,x=>{for(const t of page.images)if(t.y<bottom&&t.y+t.h>top){
   let s=t.img;
   while(s.width>across*2){const c=document.createElement('canvas');c.width=Math.ceil(s.width/2);c.height=Math.ceil(s.height/2);const q=c.getContext('2d');q.imageSmoothingQuality='high';q.drawImage(s,0,0,c.width,c.height);s=c}
   x.drawImage(s,0,(t.y-top)*k,across,t.h*k);
  }});
 }
 // Coarse search of one page: about forty sizes, every position. Crops under 160 pixels are too small to trace.
 async function search(leak,page){
  const p=detail(pageGray(page,WIDE),6),W=256,mine=[],groups=new Map();
  const energy=new Float64Array((p.w+1)*(p.h+1));let total=0;
  for(let y=0;y<p.h;y++)for(let x=0,row=0;x<p.w;x++){const v=p.g[y*p.w+x]**2;row+=v;total+=v;energy[(y+1)*(p.w+1)+x+1]=energy[y*(p.w+1)+x+1]+row}
  for(let s=Math.max(.1,160/page.width);s<1.66;s*=1.05){
   const tw=Math.round(WIDE*s),th=Math.round(tw*leak.height/leak.width),H=pow2(p.h+th);
   if(th<6||th>p.h*1.6+20)continue;
   const t=detail(shrink(leak,tw,th),6);let own=0;for(const v of t.g)own+=v*v;
   if(!own)continue;
   if(!groups.has(H))groups.set(H,[]);groups.get(H).push({s,tw,th,t,own});
  }
  for(const [H,list] of groups){
   const n=W*H,pr=new Float32Array(n),pi=new Float32Array(n);
   for(let y=0;y<p.h;y++)pr.set(p.g.subarray(y*p.w,(y+1)*p.w),y*W);
   fft2(pr,pi,W,H);
   // Two sizes share one transform, as its real and imaginary parts.
   for(let g=0;g<list.length;g+=2){
    const re=new Float32Array(n),im=new Float32Array(n),pair=list.slice(g,g+2);
    pair.forEach(({t,tw,th},part)=>{const to=part?im:re;for(let y=0;y<th;y++)for(let x=0;x<tw;x++)to[y*W+x]=part?-t.g[y*tw+x]:t.g[y*tw+x]});
    fft2(re,im,W,H);
    for(let i=0;i<n;i++){const a=re[i],b=im[i];re[i]=pr[i]*a+pi[i]*b;im[i]=pi[i]*a-pr[i]*b}
    fft2(re,im,W,H,true);
    pair.forEach(({s,tw,th,own},part)=>{
     const map=part?im:re,floor=.15*total/(p.w*p.h)*tw*th;
     let top={score:0};
     for(let y=-Math.floor(th*.6);y<p.h-th*.4;y++)for(let x=-Math.floor(tw*.5);x<p.w-tw*.5;x++){
      const l=Math.max(0,x),r=Math.min(p.w,x+tw),a=Math.max(0,y),b=Math.min(p.h,y+th),e=energy[b*(p.w+1)+r]-energy[a*(p.w+1)+r]-energy[b*(p.w+1)+l]+energy[a*(p.w+1)+l];
      const score=map[((y+H)%H)*W+(x+W)%W]/n/Math.sqrt(own*Math.max(e,floor));
      if(score>top.score)top={score,x,y};
     }
     // The leak's centre and scale, in pixels of the original page.
     if(top.score)mine.push({page,score:top.score,scale:page.width*s/leak.width,cx:(top.x+tw/2)*page.width/WIDE,cy:(top.y+th/2)*page.width/WIDE});
    });
    await pause();
   }
  }
  // Leave out near copies of a better place.
  const best=[];
  for(const f of mine.sort((a,b)=>weight(leak,b)-weight(leak,a)))if(!best.some(o=>Math.abs(o.scale/f.scale-1)<.08&&Math.hypot(o.cx-f.cx,o.cy-f.cy)<page.width*.06))best.push(f);
  return pick(leak,best,4,3);
 }
 // A small patch matches many places by chance, so a match counts for more the larger the area it covers.
 const weight=(leak,f)=>f.score*Math.sqrt(leak.width*leak.height)*f.scale/f.page.width*WIDE;
 // The heaviest matches, plus the closest ones, which is where a small crop shows up.
 const pick=(leak,fits,heavy,close)=>[...new Set([...[...fits].sort((a,b)=>weight(leak,b)-weight(leak,a)).slice(0,heavy),...[...fits].sort((a,b)=>b.score-a.score).slice(0,close)])];
 const at=(m,x,y)=>{
  const a=Math.floor(x),b=Math.floor(y);
  if(a<0||b<0||a+1>=m.w||b+1>=m.h)return NaN;
  const u=x-a,v=y-b,i=b*m.w+a;
  return (m.g[i]*(1-u)+m.g[i+1]*u)*(1-v)+(m.g[i+m.w]*(1-u)+m.g[i+m.w+1]*u)*v;
 };
 function refine(leak,fit,across){
  const page=fit.page,k=across/page.width;
  const half=leak.height*fit.scale/2+60,top=Math.max(0,Math.floor(fit.cy-half)),bottom=Math.min(page.height,Math.ceil(fit.cy+half));
  if(bottom-top<20)return {...fit,score:0};
  const p=detail(pageGray(page,across,top,bottom),8);
  const lw=Math.max(8,Math.min(leak.width,Math.round(leak.width*fit.scale*k))),lh=Math.max(8,Math.round(lw*leak.height/leak.width));
  const l=detail(shrink(leak,lw,lh),8),points=[];
  let seed=1;const step=Math.max(1,l.w*l.h/9000);
  for(let i=0;i<l.g.length;i+=step){seed=seed*16807%2147483647;const j=Math.min(l.g.length-1,Math.floor(i+seed/2147483647*step));points.push([j%l.w,Math.floor(j/l.w),l.g[j]])}
  const score=f=>{
   let ab=0,aa=0,bb=0,n=0;const sx=f.sx*leak.width/lw*k,sy=f.sy*leak.height/lh*k;
   for(const [x,y,v] of points){
    const q=at(p,f.cx*k+(x+.5-lw/2)*sx-.5,(f.cy-top)*k+(y+.5-lh/2)*sy-.5);
    if(q===q){ab+=q*v;aa+=q*q;bb+=v*v;n++}
   }
   return n<points.length*.3?0:ab/Math.sqrt(aa*bb+1e-9);
  };
  let now={sx:fit.sx??fit.scale,sy:fit.sy??fit.scale,cx:fit.cx,cy:fit.cy},value=score(now);
  if(!fit.sx){
   const start=now;
   for(let s=-4;s<=4;s++)for(let x=-4;x<=4;x++)for(let y=-4;y<=4;y++){
    const f={sx:start.sx*(1+s*.0075),sy:start.sy*(1+s*.0075),cx:start.cx+x*page.width/WIDE/3,cy:start.cy+y*page.width/WIDE/3},v=score(f);
    if(v>value){now=f;value=v}
   }
  }
  let move=2/k,zoom=2*move/Math.max(60,leak.width*fit.scale);
  // Stays near the starting point: a wrong place can otherwise shrink the picture without end.
  const first=now,near=f=>Math.abs(f.sx/first.sx-1)<.05&&Math.abs(f.sy/first.sy-1)<.05;
  for(let turns=0;move>.12/k&&turns<60;turns++){
   let better=false;
   for(const [a,b,c,d] of [[1,1,0,0],[-1,-1,0,0],[0,0,1,0],[0,0,-1,0],[0,0,0,1],[0,0,0,-1],[1,0,0,0],[-1,0,0,0],[0,1,0,0],[0,-1,0,0]]){
    const f={sx:now.sx*(1+a*zoom),sy:now.sy*(1+b*zoom),cx:now.cx+c*move,cy:now.cy+d*move},v=near(f)?score(f):0;
    if(v>value+1e-5){now=f;value=v;better=true}
   }
   if(!better){move/=2;zoom/=2}
  }
  return {...fit,...now,scale:Math.sqrt(now.sx*now.sy),score:value};
 }
 function measure(leak,fit){
  const page=fit.page,cells={};
  const across=Math.min(leak.width,Math.round(leak.width*fit.sx)),l=shrink(leak,across,Math.round(across*leak.height/leak.width));
  const left=fit.cx-leak.width*fit.sx/2,top=fit.cy-leak.height*fit.sy/2,kx=l.w/(leak.width*fit.sx),ky=l.h/(leak.height*fit.sy);
  let count=0;
  for(let i=0;i<page.images.length;i++){
   const t=page.images[i],w=t.img.width,h=t.h;
   if(t.y+h<top||t.y>top+leak.height*fit.sy)continue;
   const o=gray(t.img,w,h),d=new Float32Array(w*h).fill(NaN);
   let n=0,a=0,b=0,aa=0,ab=0;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const v=at(l,(x+.5-left)*kx-.5,(t.y+y+.5-top)*ky-.5);
    if(v===v){const q=o.g[y*w+x];d[y*w+x]=v;n++;a+=q;b+=v;aa+=q*q;ab+=q*v}
   }
   if(n<CELL*CELL*4)continue;
   // Undo an overall contrast or brightness change.
   const spread=aa-a*a/n;let gain=spread>n?(ab-a*b/n)/spread:1;if(!(gain>.3&&gain<3))gain=1;
   const shift=(b-gain*a)/n,cols=Math.ceil(w/CELL),rows=Math.ceil(h/CELL),m=new Float32Array(cols*rows).fill(NaN);
   for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    let s=0,z=0;const y1=Math.min(h,(r+1)*CELL),x1=Math.min(w,(c+1)*CELL);
    for(let y=r*CELL;y<y1;y++)for(let x=c*CELL;x<x1;x++){const v=d[y*w+x];if(v===v){s+=(v-shift)/gain-o.g[y*w+x];z++}}
    if(z>CELL*CELL*.6)m[r*cols+c]=s/z;
   }
   const out=new Int8Array(cols*rows);
   for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    if(!(m[r*cols+c]===m[r*cols+c]))continue;
    // The median of the neighbours removes printed names, paint and tints. The limit keeps edges from drowning the rest.
    const near=[];
    for(let y=Math.max(0,r-2);y<=Math.min(rows-1,r+2);y++)for(let x=Math.max(0,c-2);x<=Math.min(cols-1,c+2);x++){const v=m[y*cols+x];if(v===v)near.push(v)}
    near.sort((p,q)=>p-q);
    const mid=(near[near.length>>1]+near[(near.length-1)>>1])/2;
    out[r*cols+c]=Math.round(Math.max(-2,Math.min(2,m[r*cols+c]-mid))*50);count++;
   }
   let text='';for(const v of new Uint8Array(out.buffer))text+=String.fromCharCode(v);
   cells[i]=btoa(text);
  }
  return {cells,count};
 }
 async function run(file,site,only,csrf,progress){
  let leak;try{leak=await createImageBitmap(file)}catch{throw Error('This file could not be opened as a picture.')}
  if(leak.width*leak.height>12e6){const k=Math.sqrt(12e6/leak.width/leak.height);leak=await createImageBitmap(leak,{resizeWidth:Math.round(leak.width*k),resizeHeight:Math.round(leak.height*k),resizeQuality:'high'})}
  let last={found:[],matched:false};
  // Lines up the likeliest places exactly, then asks the server about each.
  const check=async fits=>{
   for(const [across,keep] of [[320,2],[720,1]]){fits=pick(leak,fits.map(f=>refine(leak,f,Math.min(across,f.page.width))),keep,keep);await pause()}
   for(let fit of fits){
    fit=refine(leak,fit,fit.page.width);await pause();
    if(fit.score<.12)continue;
    const {cells,count}=measure(leak,fit);
    if(!count)continue;
    const r=await fetch(location.pathname,{method:'POST',body:new URLSearchParams({csrf,action:'trace',project:site,page:fit.page.page,size:fit.page.size,cells:JSON.stringify(cells)})});
    if(!r.ok)throw Error('Your server could not check the picture. Reload this page and try again.');
    const {found}=await r.json(),here={found,matched:fit.score,page:fit.page.title,size:fit.page.size};
    if(found.length||here.matched>last.matched)last=here;
    if(found.length)return true;
   }
  };
  const list=traceSites[site].pages.filter(p=>!only||p.page===only);
  for(let i=0;i<list.length;i++){
   progress(`Comparing with page ${i+1} of ${list.length}`);
   if(await check(await search(leak,await loadPage(site,list[i]))))return last;
  }
  return last;
 }
 return {run,gray,fft2};
})();
(()=>{
 const $=id=>document.getElementById(id),site=$('leaksite'),page=$('leakpage'),pictures=Object.entries(traceSites);
 if(pictures.length){
  for(const [id,s] of pictures)site.add(new Option(s.name,id));
  const list=()=>{page.replaceChildren(new Option('Search every page',''));const seen=new Set();for(const p of traceSites[site.value].pages)if(!seen.has(p.page)){seen.add(p.page);page.add(new Option(p.title,p.page))}};
  site.onchange=list;list();
 }
 $('leakgo').onclick=async()=>{
  const file=$('leak').files[0],out=$('leakfound'),status=$('leakstatus'),csrf=$('trace').closest('main').querySelector('[name=csrf]').value;
  const kind=document.querySelector('[name=leakkind]:checked')?.value??(pictures.length?'pictures':'screen');
  out.replaceChildren();
  if(!file){status.textContent='Choose a picture first.';return}
  $('leakgo').disabled=true;
  const say=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;out.append(e)};
  const people=found=>{for(const f of found){say('h2',f.name);say('p',`${f.id} · created ${f.created||'before the log'} · ${f.ended} · score ${f.score} (6 or more is a match)`)}};
  const progress=t=>status.textContent=t;
  try{
   if(kind==='screen'){
    let found=[];
    for(const fit of await ScreenTrace.run(file,screenShared,progress)){
     const r=await fetch(location.pathname,{method:'POST',body:new URLSearchParams({csrf,action:'trace',screen:fit.cells})});
     if(!r.ok)throw Error('Your server could not check the picture. Reload this page and try again.');
     ({found}=await r.json());
     if(found.length)break;
    }
    people(found);
    say(found.length?'small':'p',found.length?'This shows whose invitation the screen belonged to, not who passed the picture on.':'No hidden mark could be read. Use the original screenshot file if you can. This cannot read a photo taken of a screen, a very small or redrawn picture, or a screenshot from before the hidden screen mark was installed.'+(pictures.length?' If it shows a clickable pictures demo, choose that above.':''));
   }else{
    const r=await Trace.run(file,site.value,page.value,csrf,progress);
    people(r.found);
    if(r.found.length)say('small',`Found on the ${r.page} page, ${r.size} layout. `+(r.found.length>1?'More than one invitation was found, so pictures from several reviewers were probably combined.':'This shows whose invitation the picture came from, not who passed it on.'));
    else say('p',r.matched>.5?`The picture matches the ${r.page} page, but no reviewer's hidden mark could be read. It may be too small, too blurred, redrawn, or not from a demo.`:'The picture could not be matched to a page of this website. Try choosing the page, or crop away anything that is not part of the demo.');
   }
   status.textContent='Finished';
  }catch(e){status.textContent=e.message}
  finally{$('leakgo').disabled=false}
 };
})();
