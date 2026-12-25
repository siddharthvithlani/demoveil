'use strict';
// Finds files inside one website folder and reads its optional demo.json settings.
const fs=require('node:fs'), path=require('node:path');
const extensions=new Set(['.html','.htm','.js','.mjs','.css','.json','.webmanifest','.xml','.txt','.wasm',
  '.png','.jpg','.jpeg','.webp','.avif','.gif','.svg','.ico','.woff','.woff2','.ttf','.otf',
  '.mp4','.webm','.ogg','.mp3','.wav','.m4a','.glb','.gltf','.bin','.hdr','.ktx2','.vtt']);
const pages=new Set(['.html','.htm']);
const settingsFile='demo.json';

// Returns the real path of the file for a URL path, or null. Never leaves the folder.
function locate(dir,pathname){
  let name;
  try{name=decodeURIComponent(pathname)}catch{return null}
  name=name.replace(/^\/+/,'');
  if(/[\u0000-\u001f\\:]/.test(name)||name.split('/').some(s=>s.startsWith('.')))return null;
  const base=fs.realpathSync(dir);
  const tries=!name||name.endsWith('/')?[name+'index.html',name+'index.htm']
    :path.extname(name)&&extensions.has(path.extname(name).toLowerCase())?[name]
    :[name+'.html',name+'/index.html',name+'.htm'];
  for(const t of tries){
    if(t===settingsFile)return null;
    try{
      const p=fs.realpathSync(path.join(base,t));
      if(p.startsWith(base+path.sep)&&fs.statSync(p).isFile()&&extensions.has(path.extname(p).toLowerCase()))return p;
    }catch{}
  }
  return null;
}

function settings(dir){
  const p=path.join(dir,settingsFile);
  const raw=fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8')):{};
  return {
    name:typeof raw.name==='string'?raw.name:'',
    // CSS selector for forms that must not submit. The default is every form.
    blockForms:typeof raw.blockForms==='string'?raw.blockForms:'form',
    // Name of a global the page sets when its first view is ready.
    ready:/^[A-Za-z_$][\w$]*$/.test(raw.ready||'')?raw.ready:'',
    // Fixed sample answers for server addresses, e.g. {"/api/track.php":{"ok":true}}
    mocks:raw.mocks&&typeof raw.mocks==='object'?raw.mocks:{},
    // Text swaps that lighten heavy pages: [{"files":["assets/home.js"],"replace":[["from","to"]]}]
    lite:Array.isArray(raw.lite)?raw.lite:[]
  };
}
function lighten(body,file,conf){
  for(const rule of conf.lite)if(rule.files?.includes(file))for(const [from,to] of rule.replace||[])body=body.replaceAll(from,to);
  return body;
}
module.exports={locate,settings,lighten,isPage:p=>pages.has(path.extname(p).toLowerCase())};
