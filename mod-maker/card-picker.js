// A card picker like the game's deck editor (Watch CPU duel, cpu-deck-editor.js), for pack contents and shop categories
// (user 2026-12-07): the chosen cards on the left (tap one to take it out), every card on the right with search, type,
// sort and pages; each card there has one button per group ("+ Common", "+ Rare"...). Pictures come from the game the
// Maker tests in (its assets/cards), the mod's own cards from the mod's pictures.
import {project} from './store.js';
import {el} from './form.js';
import {icon,cardIcon} from './icons.js';
import {assetURL} from './assets.js';
import {game} from './schemas.js';
import {gameURL} from './test-in-game.js';

const PAGE=48;
const TYPES=[[0,'All types'],[1,'Monsters'],[2,'Spells'],[4,'Traps']];
const SORTS=[['name','Name'],['type','Card type'],['level','Level'],['atk','ATK'],['def','DEF']];
const typeBit=t=>t==='Spell Card'?2:t==='Trap Card'?4:1;
const typeOrder=t=>t==='Normal Monster'?0:/Fusion/.test(t)?3:/Ritual/.test(t)?4:t==='Spell Card'?5:t==='Trap Card'?6:1;

// Every card a mod can put somewhere: the game's and the mod's new ones, as {id, name, type, race, level, atk, def, desc}.
export function allCards(){
 const out=new Map(game.cards.map(([id,name,type,race,attribute,level,atk,def,desc])=>[id,{id,name,type,race,attribute,level,atk,def,desc}]));
 for(const c of project.files['cards/cards.json']?.add||[])if(c.id)out.set(Number(c.id),{id:Number(c.id),name:c.name||'New card',type:c.type||'',race:c.race||'',level:c.level||0,atk:c.atk||0,def:c.defense||0,desc:c.desc||'',mod:true});
 return out;
}
const pictureOf=id=>assetURL(`cards/art/${id}.jpg`)||new URL(`assets/cards/${id}.jpg`,gameURL()).href;

function tile(card,{onclick,title,badge,extra}){
 const pic=el('img',{src:pictureOf(card.id),alt:card.name,loading:'lazy',draggable:'false'});
 const face=el('button',{type:'button',class:'cp-face',title,onclick},pic,el('span',{class:'cp-fallback'},cardIcon(card),el('span',{text:card.name})));
 pic.onerror=()=>face.classList.add('no-pic');
 return el('article',{class:'cp-card'+(card.mod?' cp-mod':'')},face,badge?el('b',{class:'cp-badge',text:badge}):null,extra||null);
}

// groups: [{key, label, ids: () => [card ids], add(id), remove(id)}]; onChange: after every change.
export function cardPicker({groups,onChange=()=>{},empty='No cards yet: add some from All cards.'}){
 const cards=allCards(),state={q:'',kind:0,sort:'name',dir:1,page:0,pane:'chosen'};
 const root=el('div',{class:'card-picker'});
 const has=(g,id)=>g.ids().map(Number).includes(Number(id));
 const toggle=(g,id)=>{if(has(g,id))g.remove(Number(id));else g.add(Number(id));onChange();draw()};
 function chosen(){
  return el('section',{class:'cp-chosen'},...groups.map(g=>{
   const ids=[...new Set(g.ids().map(Number))].sort((a,b)=>{const x=cards.get(a),y=cards.get(b);return x&&y?typeOrder(x.type)-typeOrder(y.type)||x.name.localeCompare(y.name):a-b});
   const grid=el('div',{class:'cp-grid'},...ids.map(id=>{const c=cards.get(id)||{id,name:`Unknown card ${id}`,type:''};return tile(c,{title:`Take ${c.name} out`,onclick:()=>toggle(g,id)})}));
   return el('div',{class:'cp-group'},el('h4',{},el('span',{text:g.label}),el('small',{class:'muted',text:`${ids.length} card${ids.length===1?'':'s'} · tap one to take it out`})),ids.length?grid:el('p',{class:'muted',text:empty}));
  }));
 }
 function pool(){
  const q=state.q.trim().toLowerCase();
  const list=[...cards.values()].filter(c=>(!state.kind||typeBit(c.type)===state.kind)&&(!q||c.name.toLowerCase().includes(q)||String(c.id)===q||c.desc.toLowerCase().includes(q)))
   .sort((a,b)=>{const k=state.sort,d=state.dir;const v=k==='name'?a.name.localeCompare(b.name):k==='type'?typeOrder(a.type)-typeOrder(b.type)||a.name.localeCompare(b.name):(Number(a[k])||0)-(Number(b[k])||0)||a.name.localeCompare(b.name);return v*d});
  // One button per group under each card; groups with a row (the test duel's You / Opp.) get compact rows of short labels.
  const addButton=(g,c,text,sign=true)=>{const on=has(g,c.id);return el('button',{type:'button',class:on?'on':'',title:on?`Take it out of ${g.label}`:`Add it to ${g.label}`,onclick:()=>toggle(g,c.id)},el('span',{text:(sign?(on?'− ':'+ '):'')+text}))};
  const rows=[...new Set(groups.map(g=>g.row).filter(Boolean))];
  const addButtons=c=>rows.length?el('div',{class:'cp-adds cp-rows'},...rows.flatMap(row=>[el('span',{class:'cp-row',text:row}),...groups.filter(g=>g.row===row).map(g=>addButton(g,c,g.short||g.label,false))]))
   :el('div',{class:'cp-adds'},...groups.map(g=>addButton(g,c,groups.length>1?g.label:'')));
  const pages=Math.max(1,Math.ceil(list.length/PAGE));state.page=Math.min(state.page,pages-1);
  const search=el('input',{type:'search',placeholder:'Name, ID or card text','aria-label':'Search cards',value:state.q});
  search.oninput=()=>{state.q=search.value;state.page=0;const at=search.selectionStart;draw();const s=root.querySelector('.cp-search input');s.focus();s.setSelectionRange(at,at)};
  const kind=el('select',{'aria-label':'Card type'},...TYPES.map(([v,t])=>el('option',{value:String(v),text:t})));kind.value=String(state.kind);kind.onchange=()=>{state.kind=Number(kind.value);state.page=0;draw()};
  const sort=el('select',{'aria-label':'Sort cards'},...SORTS.map(([v,t])=>el('option',{value:v,text:t})));sort.value=state.sort;sort.onchange=()=>{state.sort=sort.value;state.page=0;draw()};
  const dir=el('button',{type:'button',title:'Reverse the order',onclick:()=>{state.dir*=-1;draw()}},icon(state.dir===1?'up':'down'));
  const grid=el('div',{class:'cp-grid cp-pool-grid'},...list.slice(state.page*PAGE,(state.page+1)*PAGE).map(c=>tile(c,{title:`${c.name} (${c.id})`,onclick:()=>groups.length===1&&toggle(groups[0],c.id),
   badge:groups.filter(g=>has(g,c.id)).map(g=>g.badge||g.short||g.label[0]).join(' '),
   extra:addButtons(c)})));
  return el('section',{class:'cp-pool'},el('div',{class:'cp-search'},search,kind,sort,dir),grid,
   el('div',{class:'cp-pages'},el('button',{type:'button',disabled:!state.page,onclick:()=>{state.page--;draw()}},el('span',{text:'‹'})),el('span',{text:`${state.page+1}/${pages} · ${list.length} cards`}),el('button',{type:'button',disabled:state.page>=pages-1,onclick:()=>{state.page++;draw()}},el('span',{text:'›'}))));
 }
 function draw(){
  const scroll=[...root.querySelectorAll('.cp-chosen,.cp-pool-grid')].map(e=>e.scrollTop);
  const total=new Set(groups.flatMap(g=>g.ids().map(Number))).size;
  const tabs=el('div',{class:'cp-tabs',role:'tablist'},el('button',{type:'button',class:state.pane==='chosen'?'on':'',onclick:()=>{state.pane='chosen';draw()}},el('span',{text:`Chosen (${total})`})),
   el('button',{type:'button',class:state.pane==='pool'?'on':'',onclick:()=>{state.pane='pool';draw()}},el('span',{text:'All cards'})));
  root.replaceChildren(tabs,el('div',{class:'cp-panes','data-pane':state.pane},chosen(),pool()));
  [...root.querySelectorAll('.cp-chosen,.cp-pool-grid')].forEach((e,i)=>{e.scrollTop=scroll[i]||0});
 }
 draw();
 return root;
}
