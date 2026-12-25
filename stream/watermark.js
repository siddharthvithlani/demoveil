'use strict';
const crypto=require('node:crypto'), fs=require('node:fs'), path=require('node:path');
let salt='';
try{salt=fs.readFileSync(path.join(__dirname,'pair.key'),'utf8').trim()}catch{}
// Every reviewer gets marks in the same places, so two invitations cannot be combined to
// find clean pixels. The installation's own key keeps those places out of the source code.
const seed=()=>crypto.createHmac('sha256',salt).update('watermark').digest().readUInt32LE(0);

// Runs inside the remote page. Two layers carry the reviewer's name:
//  "page" is attached to the content and scrolls with it,
//  "screen" is attached to the window and stays above dialogs.
// Neither moves over time. Content that scrolls keeps the first, content that
// stays put keeps the second, so averaging frames always leaves one in place.
function installWatermark(info){
  const cellW=400, cellH=230, half=4, svgNS='http://www.w3.org/2000/svg';
  const random=n=>{
    let x=(info.seed^Math.imul(n,0x9e3779b1))>>>0;
    return ()=>{x=(x+0x6d2b79f5)>>>0;let t=Math.imul(x^x>>>15,1|x);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
  };
  function layer(css,shift){
    const host=document.createElement('div');
    host.setAttribute('aria-hidden','true');
    host.style.cssText=('all:initial;display:block;pointer-events:none;overflow:hidden;margin:0;padding:0;border:0;background:none;z-index:2147483647;'+css).replaceAll(';',' !important;');
    // The shadow root keeps the site's own styles away from the marks.
    const shadow=host.attachShadow({mode:'closed'});
    const svg=document.createElementNS(svgNS,'svg');
    svg.style.cssText='position:absolute;left:50%;overflow:visible;width:1px;height:1px';
    shadow.append(svg);
    let rows=0;
    const fill=height=>{
      for(;rows*cellH<height;rows++)for(let c=-half;c<=half;c++){
        // No two marks match, so one cannot be used as a template to erase the rest.
        const r=random((rows+1)*64+c+half+shift*7919), g=document.createElementNS(svgNS,'g');
        const x=(c+(rows%2?.5:0)*(shift?-1:1))*cellW+(r()-.5)*50, y=(rows+.5)*cellH+(r()-.5)*50+(shift?cellH/2:0);
        g.setAttribute('transform','translate('+x.toFixed(1)+' '+y.toFixed(1)+') rotate('+(-13-r()*14).toFixed(2)+') scale('+(.92+r()*.16).toFixed(3)+')');
        g.style.cssText='opacity:'+(.17+r()*.07).toFixed(3)+';font:600 16px system-ui,sans-serif;letter-spacing:.6px;text-anchor:middle;fill:#14173c;stroke:#fff;stroke-width:2.5px;paint-order:stroke;stroke-linejoin:round';
        for(const [text,dy] of [[info.label,0],[info.id,19]]){
          const t=document.createElementNS(svgNS,'text');t.textContent=text;t.setAttribute('y',dy);g.append(t);
        }
        svg.append(g);
      }
    };
    return {host,shadow,svg,fill};
  }
  const page=layer('position:absolute;top:0;left:0;width:100%;height:0;',0);
  const screen=layer('position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;',1);
  screen.host.setAttribute('popover','manual');
  // Centred, because a dialog stays centred when the window is resized.
  screen.svg.style.top='calc(50% - '+3*cellH+'px)';
  screen.fill(6*cellH);
  const badge=document.createElement('div');
  badge.style.cssText='position:absolute;bottom:2px;left:2%;background:#151537cc;border-radius:6px;color:white;padding:4px 9px;white-space:nowrap;font:11px system-ui,sans-serif;max-width:96%;box-sizing:border-box;overflow:hidden;text-overflow:ellipsis';
  screen.shadow.append(badge);

  let scroller=null, above=new Set(), stale=true;
  const css=(host,name,value)=>host.style.setProperty(name,value,'important');
  function measure(){
    // Collapse first so that the layer never holds the page open.
    css(page.host,'height','0');
    const inner=scroller?.isConnected?scroller.scrollHeight+innerHeight:0;
    const height=Math.min(60000,Math.max(document.documentElement.scrollHeight,innerHeight));
    page.fill(Math.min(60000,Math.max(height,inner)));
    css(page.host,'height',height+'px');
  }
  function follow(){
    const on=scroller?.isConnected;
    page.svg.style.transform=on?'translate('+-scroller.scrollLeft+'px,'+-scroller.scrollTop+'px)':'';
  }
  function raise(){
    // Dialogs and popovers open above everything else. Reopening puts the marks on top again.
    if(screen.host.matches(':popover-open'))screen.host.hidePopover();
    screen.host.showPopover();
    stale=false;
  }
  function sync(){
    const top=document.documentElement;
    for(const l of [page,screen])if(l.host.parentNode!==top){top.append(l.host);stale=true}
    const open=new Set([...document.querySelectorAll(':modal,:popover-open,:fullscreen')].filter(e=>e!==screen.host));
    if(stale||open.size!==above.size||[...open].some(e=>!above.has(e))||!screen.host.matches(':popover-open')){above=open;raise()}
    follow();
    badge.textContent=info.label+'  /  '+info.id+'  ·  '+new Date().toISOString().slice(11,16)+' UTC';
    return page.host.isConnected&&screen.host.matches(':popover-open');
  }
  document.addEventListener('DOMContentLoaded',()=>{
    sync();measure();
    new ResizeObserver(measure).observe(document.body);
    addEventListener('resize',measure);addEventListener('load',measure);
    setInterval(measure,3000);
    document.addEventListener('toggle',e=>{if(e.target!==screen.host){stale=true;sync()}},true);
    document.addEventListener('scroll',e=>{
      const s=e.target;
      // Some sites scroll a large inner panel instead of the page.
      if(s instanceof Element&&s!==scroller&&s!==document.documentElement&&s.clientWidth*s.clientHeight>innerWidth*innerHeight/2){scroller=s;measure()}
      follow();
    },true);
    // Checked before every capture. A frame without marks is never sent.
    Object.defineProperty(window,'__reviewReady',{get:sync});
  },{once:true});
}
module.exports={seed,installWatermark};
