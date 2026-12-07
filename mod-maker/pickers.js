// Small pickers shared by the pages (user, 2026-12-07: pick duelists, loadouts and relics from dropdowns of names, never
// by typing an ID or key; signature cards picked like a deck).
import {project} from './store.js';
import {el} from './form.js';
import {icon} from './icons.js';
import {cardPicker,allCards} from './card-picker.js';
import {game} from './schemas.js';

// ---- Relics -------------------------------------------------------------------------------------------------------------
export function relicList(){
 const mine=(project.files['relics.json']?.add||[]).filter(r=>r.key).map(r=>({key:r.key,name:r.name||r.key,mod:true}));
 const out=[...game.relics.map(r=>({key:r.key,name:r.name,fused:!!r.fused})),...mine];
 return out.sort((a,b)=>a.name.localeCompare(b.name));
}
export const relicName=key=>relicList().find(r=>r.key===key)?.name||key;
// A dropdown of relics by name; onPick(key) after a choice. exclude: keys not to list.
export function relicSelect(onPick,{exclude=[],label='Add a relic…',list=relicList()}={}){
 const skip=new Set(exclude);
 const s=el('select',{class:'add-select','aria-label':label},el('option',{value:'',text:'+ '+label}),
  ...list.filter(r=>!skip.has(r.key)).map(r=>el('option',{value:r.key,text:r.name+(r.mod?' (this mod)':r.fused?' (fused)':'')})));
 s.onchange=()=>{if(s.value)onPick(s.value);s.value=''};
 return s;
}
// Relic chips with a remove button each and a dropdown to add more. get() -> keys, set(keys).
export function relicChips(get,set,{empty='None',label}={}){
 const box=el('div',{class:'relic-chips'});
 const draw=()=>{
  const list=get()||[];
  box.replaceChildren(el('div',{class:'chips-edit'},...list.map(key=>el('span',{class:'chip'},el('span',{text:relicName(key)}),
   el('button',{type:'button',class:'icon-button',title:`Take ${relicName(key)} out`,onclick:()=>{set(list.filter(x=>x!==key));draw()}},icon('close')))),
   list.length?null:el('span',{class:'muted',text:empty})),
   relicSelect(key=>{set([...list,key]);draw()},{exclude:list,label}));
 };
 draw();
 return box;
}

// ---- Duelists and loadouts --------------------------------------------------------------------------------------------
// Every duelist with its loadouts by name: the game's (id) and this mod's new ones (key).
export function duelists(){
 const extra=project.files['characters.json']?.loadouts||{};
 const out=game.characters.map(c=>({ref:String(c.id),name:c.name,loadouts:[...(c.loadouts||['Standard']),...(extra[String(c.id)]||[]).map(l=>l.name||'Loadout')]}));
 for(const c of project.files['characters.json']?.add||[])if(c.key&&c.playable!==false)out.push({ref:c.key,name:(c.name||c.key)+' (this mod)',loadouts:[c.loadout_name||'Standard',...(c.loadouts||[]).map(l=>l.name||'Loadout')]});
 return out;
}
export const duelistOptions=()=>duelists().map(d=>[d.ref,d.name]);
export const loadoutOptions=ref=>(duelists().find(d=>d.ref===String(ref))?.loadouts||['Standard','Second loadout','Loadout 3','Loadout 4']).map((n,i)=>[i,n]);

// ---- Cards by name ------------------------------------------------------------------------------------------------------
// Signature cards are stored by name (the game's format); the picker works with ids.
export function namePicker(get,set,{label='Signature cards',empty='No signature cards: add some from All cards.'}={}){
 const cards=allCards(),byName=new Map();
 for(const c of cards.values())if(!byName.has(c.name))byName.set(c.name,c.id);
 const group={label,short:'',ids:()=>(get()||[]).map(n=>byName.get(n)).filter(x=>x!=null),
  add:id=>{const n=cards.get(id)?.name;if(n)set([...(get()||[]),n])},
  remove:id=>{const n=cards.get(id)?.name,l=[...(get()||[])],i=l.indexOf(n);if(i>=0)l.splice(i,1);set(l)}};
 const unknown=(get()||[]).filter(n=>!byName.has(n));
 return el('div',{},cardPicker({groups:[group],empty}),unknown.length?el('p',{class:'warning',text:`Unknown card names: ${unknown.join(', ')}`}):null);
}
