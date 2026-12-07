// The mod being made: JSON files as objects, text files (code, CSS) as strings, pictures and sounds as bytes.
// Saved on this device (IndexedDB) after every change; imported from and exported to the game's mod ZIP format.
import {readZip,writeZip} from './lib/mod-zip.js';
import {inspectMod,describeMod,checkManifest,CODE_FILE} from './lib/mod-format.js';

export const JSON_FILES=['mod.json','cards/cards.json','packs.json','characters.json','relics.json','weights.json','run.json','bosses.json','challenges.json','achievements.json','events.json','menus.json','ui/layout.json'];
export const TEXT_FILE=/\.(js|mjs|py|lua|css|txt|md|ydk)$/i;
export const LANGUAGES=['de','es','fr','it','ja','ko','pt','zh'];
// The game's languages plus the ones this mod adds (i18n/<code>.json with "language": {"name", "locale", "flag"}).
export const modLanguages=()=>Object.keys(project.files).map(p=>/^i18n\/([a-z]{2,3}(?:-[a-z0-9]{2,8})?)\.json$/.exec(p)?.[1]).filter(c=>c&&!LANGUAGES.includes(c)&&project.files[`i18n/${c}.json`]?.language).sort();
export const allLanguages=()=>[...LANGUAGES,...modLanguages()];

export const project={files:{},text:{},assets:{}};
export function blank(){
 project.files={'mod.json':{format:1,id:'my-mod',name:'My Mod',version:'1.0.0',author:'',description:''}};project.text={};project.assets={};
}
export const file=path=>project.files[path]??={};
export const isEmpty=v=>v==null||(typeof v==='object'&&!Object.keys(v).filter(k=>!k.startsWith('_')).length);

// ---- Saving on this device ------------------------------------------------------------------------------------------
const db=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('ygo-mod-maker',1);r.onupgradeneeded=()=>r.result.createObjectStore('projects');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
let saveTimer=null;
let savedHook=()=>{};
// fn('saving' | 'saved' | 'error', error): the header's "Saved" line.
export function onSaved(fn){savedHook=fn}
export function saveSoon(){clearTimeout(saveTimer);savedHook('saving');saveTimer=setTimeout(save,400)}
export async function save(){
 clearTimeout(saveTimer);
 try{const d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('projects','readwrite');tx.objectStore('projects').put({files:project.files,text:project.text,assets:project.assets},'current');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});savedHook('saved')}
 catch(error){savedHook('error',error)}
}
export async function load(){
 try{const d=await db();const saved=await new Promise((resolve,reject)=>{const q=d.transaction('projects').objectStore('projects').get('current');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
  if(saved){project.files=saved.files||{};project.text=saved.text||{};project.assets=saved.assets||{};return true}}catch(e){console.warn(e)}
 blank();return false;
}

// ---- The mod's files ------------------------------------------------------------------------------------------------
const enc=new TextEncoder(),dec=new TextDecoder();
// Empty objects, lists and texts are left out (visiting a page makes empty parts; they mean nothing to the game).
export function prune(value){
 if(Array.isArray(value)){const out=value.map(prune).filter(v=>v!==undefined);return out.length?out:undefined}
 if(value&&typeof value==='object'&&!(value instanceof Uint8Array)){const out={};for(const [k,v] of Object.entries(value)){const p=prune(v);if(p!==undefined)out[k]=p}return Object.keys(out).length?out:undefined}
 return value===''||value===null?undefined:value;
}
// Empty effect blocks ({} with no "k") are dropped: an effect with no conditions can always be activated.
function dropEmptyBlocks(cards){for(const c of cards?.add||[])for(const e of c.effects||[])for(const cat of ['conds','costs','acts','limits','others'])if(Array.isArray(e[cat]))e[cat]=e[cat].filter(b=>b&&b.k)}
export function modFiles(){
 dropEmptyBlocks(project.files['cards/cards.json']);
 const out=new Map();
 for(const [path,raw] of Object.entries(project.files)){const value=prune(raw);if(value!==undefined||path==='mod.json')out.set(path,enc.encode(JSON.stringify(value??{},null,2)+'\n'))}
 for(const [path,text] of Object.entries(project.text))if(text&&text.trim())out.set(path,enc.encode(text));
 for(const [path,asset] of Object.entries(project.assets))if(!path.startsWith('cards/art-source/'))out.set(path,asset.bytes instanceof Uint8Array?asset.bytes:new Uint8Array(asset.bytes));
 return out;
}
export async function exportZip(){return writeZip(modFiles())}
export async function importZip(blob){
 const files=await readZip(blob);await inspectMod(files);
 project.files={};project.text={};project.assets={};
 for(const [path,bytes] of files){
  if(path.endsWith('.json')&&(JSON_FILES.includes(path)||/^i18n\/[a-z]{2,3}(-[a-z0-9]{2,8})?\.json$/.test(path)||path.startsWith('data/'))){project.files[path]=JSON.parse(dec.decode(bytes).replace(/^﻿/,''));continue}
  if(TEXT_FILE.test(path)){project.text[path]=dec.decode(bytes);continue}
  project.assets[path]={bytes,type:mimeOf(path)};
 }
 saveSoon();
}
export const mimeOf=path=>({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',svg:'image/svg+xml',m4a:'audio/mp4',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg'})[path.split('.').pop().toLowerCase()]||'application/octet-stream';

// ---- Checks before export -------------------------------------------------------------------------------------------
// [{level: 'error' | 'warning' | 'note', text}]
export function check(game){
 const out=[],err=t=>out.push({level:'error',text:t}),warn=t=>out.push({level:'warning',text:t}),note=t=>out.push({level:'note',text:t});
 try{checkManifest(project.files['mod.json'])}catch(e){err(e.message)}
 const icon=project.files['mod.json']?.icon;
 if(icon&&!project.assets[icon])err(`The icon "${icon}" is not in the mod: pick the picture again on Mod info.`);
 else if(icon&&project.assets[icon].bytes.length>1048576)err('The icon is larger than 1 MB, so the game does not show it.');
 const files=modFiles(),code=[...files.keys()].filter(p=>CODE_FILE.test(p));
 if(code.length)warn(`The mod contains code (${code.join(', ')}). Players are asked to trust it before it installs.`);
 const cards=project.files['cards/cards.json']||{},gameIds=new Set(game.cards.map(c=>c[0])),seen=new Set();
 for(const c of cards.add||[]){
  const id=Number(c.id);
  if(!Number.isInteger(id))err(`A new card has no whole-number ID (${c.name||'no name'}).`);
  else{if(gameIds.has(id))err(`Card ${id} already exists in the game: change it under "Changed cards" instead.`);if(seen.has(id))err(`Card ID ${id} is used twice.`);seen.add(id);if(id<200000000||id>299999999)warn(`Card ${id} is outside 200,000,000-299,999,999, where mod cards do not clash with the game.`)}
  if(!c.name)err(`Card ${c.id}: it needs a name.`);
  if(!c.type)err(`Card ${c.id}: it needs a card type.`);
  if(!project.assets[`cards/art-source/${c.id}.png`]&&!project.assets[`cards/art-source/${c.id}.jpg`]&&!files.has(`cards/art/${c.id}.jpg`)&&!files.has(`cards/art/${c.id}.png`))note(`Card ${c.id} (${c.name||'?'}) has no art yet: its art box is empty.`);
  if(!c.effects?.length&&!files.has(`cards/scripts/c${c.id}.lua`)&&c.type&&!/^Normal Monster$/.test(c.type)&&!c.desc)warn(`Card ${c.id} (${c.name}) has no effect blocks, script or text.`);
  for(const e of c.effects||[])for(const cat of ['conds','costs','acts','limits','others'])for(const b of e[cat]||[])if(!b.k)continue;else if(!game.blocks[cat]?.some(x=>x.key===b.k))err(`Card ${c.id}: "${b.k}" is not a ${cat.slice(0,-1)} block.`);
 }
 const packs=project.files['packs.json']||{},packIds=new Set(game.packs.map(p=>p.id));
 for(const p of packs.add||[]){
  if(!p.id||!p.name)err('A new pack needs an ID and a name.');
  if(packIds.has(p.id))err(`Pack ${p.id} already exists in the game: change it instead.`);
  const n=new Set([...(p.common||[]),...(p.rare||[])]).size+(cards.add||[]).filter(c=>(c.packs||[]).some(x=>(x.pack||x)===p.id)).length;
  if(n<9)err(`Pack ${p.id} has ${n} different cards; a pack needs at least 9.`);
  if(!files.has(`assets/packs/${p.id}.jpg`))note(`Pack ${p.id} has no pack picture (assets/packs/${p.id}.jpg).`);
 }
 const relicKeys=new Set(game.relics.map(r=>r.key));
 for(const r of (project.files['relics.json']||{}).add||[]){
  if(!/^[a-z0-9_]{2,40}$/.test(r.key||''))err(`Relic "${r.key||''}": its key must be 2-40 lowercase letters, digits or "_".`);
  if(relicKeys.has(r.key))err(`Relic ${r.key} already exists in the game: change it instead.`);
  if(!r.effect&&!r.blocks?.length&&!files.has(`relics/${r.key}.lua`))warn(`Relic ${r.key} has no effect: blocks, an effect kind or a Lua file.`);
  if(!r.description&&!r.blocks?.length&&(!r.effect||files.has(`relics/${r.key}.lua`)))warn(`Relic ${r.key} needs a description.`);
  for(const e of r.blocks||[]){
   if(!e.when?.k)err(`Relic ${r.key}: a block effect has no "when" block.`);
   if(!e.do?.length)err(`Relic ${r.key}: a block effect has no action.`);
   for(const [part,list] of [['when',e.when?[e.when]:[]],['if',e.if||[]],['do',e.do||[]]])for(const b of list)if(!game.relicBlocks[part].some(x=>x.key===b.k))err(`Relic ${r.key}: "${b.k}" is not a relic ${part} block.`);
   if(e.when?.k==='always'&&(e.do||[]).some(b=>!['boost_atk','boost_def','weaken_atk'].includes(b.k)))err(`Relic ${r.key}: "While you own this relic" only takes ATK and DEF changes.`);
  }
 }
 for(const c of (project.files['characters.json']||{}).add||[]){
  for(const f of ['key','name','sprite','pack'])if(!c[f])err(`A new duelist needs a ${f} (${c.name||c.key||'no name'}).`);
  if(c.sprite&&!files.has('assets/'+c.sprite))note(`Duelist ${c.name}: no picture at assets/${c.sprite} in the mod (fine if it is a game picture).`);
 }
 if(!out.some(o=>o.level==='error'))out.push({level:'ok',text:'Ready to export. '+describeMod(files).join(' · ')});
 return out;
}
