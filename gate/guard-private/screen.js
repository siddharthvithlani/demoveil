// Reads the hidden mark of a real-website screenshot. The mark is a repeating square of cells, and
// half of them are known to this dashboard. Every size is tried until those cells line up.
// Then the average of each cell goes to the server, which compares the other half with its invitations.
const ScreenTrace=(()=>{
 const SIDE=32,HALF=SIDE*2,EDGE=6,pause=()=>new Promise(r=>setTimeout(r));
 const own=n=>((n/SIDE|0)+n)%2===1;
 function halve({g,w,h}){
  const W=w>>1,H=h>>1,out=new Float32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=2*(y*w+x);out[y*W+x]=(g[i]+g[i+1]+g[i+w]+g[i+w+1])/4}
  return {g:out,w:W,h:H};
 }
 // Difference from nearby pixels of nearly the same brightness. Text and edges are left out.
 function faint({g,w,h}){
  const out=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const v=g[y*w+x];let s=0,n=0,all=0;
   for(let j=Math.max(0,y-12);j<=y+12&&j<h;j+=3)for(let i=Math.max(0,x-12);i<=x+12&&i<w;i+=3){const d=g[j*w+i]-v;all++;if(d<EDGE&&d>-EDGE){s+=d;n++}}
   if(n>all*.3)out[y*w+x]=Math.max(-2,Math.min(2,-s/n));
  }
  return {g:out,w,h};
 }
 // Lays the whole picture on one square, for a cell of c pixels. Positions count from the picture's centre.
 function fold(m,c,size,ox=0,oy=0){
  const k=size/SIDE/c,sum=new Float64Array(size*size),col=new Int32Array(m.w);
  const place=(p,middle,o)=>(((Math.floor((p+.5-middle)*k+o*size/SIDE)%size)+size)%size);
  for(let x=0;x<m.w;x++)col[x]=place(x,m.w/2,ox);
  for(let y=0;y<m.h;y++){const row=place(y,m.h/2,oy)*size;for(let x=0,i=y*m.w;x<m.w;x++,i++)sum[row+col[x]]+=m.g[i]}
  return sum;
 }
 function read(m,shared,{c,ox,oy}){
  const sum=fold(m,c,SIDE,ox,oy);let s=0,p=0;
  for(let n=0;n<sum.length;n++)if(!own(n)){s+=shared[n]*sum[n];p+=sum[n]**2}
  return {sum,score:p?s/Math.sqrt(p):0};
 }
 async function run(file,shared,progress){
  let leak;try{leak=await createImageBitmap(file)}catch{throw Error('This file could not be opened as a picture.')}
  const k=Math.min(1,Math.sqrt(16e6/leak.width/leak.height)),w=Math.round(leak.width*k),h=Math.round(leak.height*k);
  let level=Trace.gray(leak,w,h);
  const levels=[level];
  while(levels.length<4&&Math.min(level.w,level.h)>100)levels.push(level=halve(level));
  // The known cells at half-cell steps, ready for comparing at every position at once.
  const kr=new Float32Array(HALF*HALF),ki=new Float32Array(HALF*HALF);
  for(let y=0;y<HALF;y++)for(let x=0;x<HALF;x++){const n=(y>>1)*SIDE+(x>>1);kr[y*HALF+x]=own(n)?0:shared[n]}
  Trace.fft2(kr,ki,HALF,HALF);
  const found=[];
  for(let l=levels.length-1;l>=0;l--){
   progress(`Looking for the hidden mark, step ${levels.length-l} of ${levels.length}`);await pause();
   const m=faint(levels[l]),fits=[];
   for(let c=4,turn=0;c<8.01;c*=1+.25*c/Math.max(m.w,m.h),turn++){
    const re=new Float32Array(fold(m,c,HALF)),im=new Float32Array(HALF*HALF);
    Trace.fft2(re,im,HALF,HALF);
    for(let i=0;i<re.length;i++){const a=re[i],b=im[i];re[i]=a*kr[i]+b*ki[i];im[i]=b*kr[i]-a*ki[i]}
    Trace.fft2(re,im,HALF,HALF,true);
    let top=0,p=0;for(let i=0;i<re.length;i++){p+=re[i]*re[i];if(re[i]>re[top])top=i}
    if(p)fits.push({c,ox:-(top%HALF)/2,oy:-(top/HALF|0)/2,peak:re[top]/Math.sqrt(p/re.length)});
    if(turn%40===39)await pause();
   }
   const best=[];
   for(const f of fits.sort((a,b)=>b.peak-a.peak))if(best.length<4&&!best.some(o=>Math.abs(o.c/f.c-1)<.01))best.push(f);
   for(let now of best){
    now.score=read(m,shared,now).score;
    for(let step=.25;step>.03;){
     let better=false;
     for(const [a,b,d] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
      const f={c:now.c*(1+a*step*2*now.c/Math.max(m.w,m.h)),ox:now.ox+b*step,oy:now.oy+d*step};
      f.score=read(m,shared,f).score;if(f.score>now.score){now=f;better=true}
     }
     if(!better)step/=2;
    }
    found.push({...now,size:now.c*2**l/k,sum:read(m,shared,now).sum});
   }
   // Around 20 is a clear picture, and chance alone stays below 6.
   if(found.some(f=>f.score>10))break;
  }
  return found.sort((a,b)=>b.score-a.score).slice(0,4).map(f=>{
   const big=f.sum.reduce((n,v)=>Math.max(n,Math.abs(v)),1e-9),bytes=new Uint8Array(Int8Array.from(f.sum,v=>Math.round(v/big*120)).buffer);
   return {score:f.score,size:f.size,cells:btoa(String.fromCharCode(...bytes))};
  });
 }
 return {run};
})();
