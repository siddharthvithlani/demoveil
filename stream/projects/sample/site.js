const nav=document.querySelector('nav');
document.querySelector('#menu').onclick=()=>nav.classList.toggle('open');
document.querySelector('#lang').onchange=e=>document.documentElement.lang=e.target.value;
const track=document.querySelector('#track');
if(track)track.onsubmit=async e=>{e.preventDefault();document.querySelector('.result').textContent=(await (await fetch('/api/track')).json()).status};
const canvas=document.querySelector('canvas');
if(canvas){
  // A small WebGL scene, so the host check also proves that 3D works.
  const gl=canvas.getContext('webgl');
  if(gl){
    const add=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s};
    const p=gl.createProgram();
    gl.attachShader(p,add(gl.VERTEX_SHADER,'attribute vec2 a;uniform float t;varying vec2 v;void main(){v=a;float c=cos(t),s=sin(t);gl_Position=vec4(a.x*c*.5,a.y*.75+a.x*s*.12,0,1);}'));
    gl.attachShader(p,add(gl.FRAGMENT_SHADER,'precision mediump float;varying vec2 v;void main(){gl_FragColor=vec4(.3+v.x*.25,.3,.75+v.y*.2,1);}'));
    gl.linkProgram(p);gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-.8,-.8,.8,-.8,-.8,.8,.8,.8]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(gl.getAttribLocation(p,'a'),2,gl.FLOAT,false,0,0);
    const turn=gl.getUniformLocation(p,'t');
    const draw=t=>{gl.uniform1f(turn,t/1500);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);window.SampleReady=true;requestAnimationFrame(draw)};
    requestAnimationFrame(draw);
  }
}
