// Block editors (Blockly, vendor/blockly, Apache 2.0): drag-and-drop views of the same JSON the forms edit.
import {toast} from './ui.js';
//   Card effects: the randomizer's effect blocks (game-data.json "blocks"), saved as card.effects.
//   Relic effects: the relic blocks (game-data.json "relicBlocks", mod_relic_blocks.py in the game), saved as relic.blocks.
// Nothing here makes code: the game turns these blocks into its own Lua.
import {el} from './form.js';
const B=()=>globalThis.Blockly;
const CATS=[['conds','Conditions',200],['costs','Costs',20],['acts','Actions',120],['limits','Limits',290],['others','Others',60]];
const SLOTS_BY_TYPE=c=>c.type==='Spell Card'?({Normal:'s_normal','Quick-Play':'s_quick',Continuous:'s_cont',Equip:'s_equip',Field:'s_field',Ritual:'s_ritual'}[c.race]||'s_normal'):c.type==='Trap Card'?({Normal:'t_normal',Continuous:'t_cont',Counter:'t_counter'}[c.race]||'t_normal'):/Fusion/.test(c.type)?'m_fusion':/Ritual/.test(c.type)?'m_ritual':'m_main';
const NUMBER=/^(n|atk|def|atk_min|atk_max|def_min|def_max|level|lvl|level_min|level_max|amount|count|cap|turns|value|lp)$/;
let defined=false,game=null,paramInfo=null;

// ---- Card effect blocks: one Blockly type per randomizer block ----------------------------------------------------
// Each parameter seen in the catalogue's examples becomes a field: numbers, true/false, a choice when the catalogue only
// ever uses a few values, text otherwise. Anything else a block holds stays in its "more" field as JSON.
function collectParams(){
 const seen={};
 const add=(k,v)=>{const s=seen[k]??={values:new Set(),types:new Set()};s.types.add(Array.isArray(v)?'list':typeof v);if(typeof v==='string')s.values.add(v);if(Array.isArray(v)&&v.every(x=>typeof x==='string'))v.forEach(x=>s.values.add(x))};
 // A block's "params" lists the values each setting may take; its "example" is one filled-in use.
 for(const [cat] of CATS)for(const b of game.blocks[cat]){for(const [k,v] of Object.entries(b.example||{}))add(k,v);for(const [k,vs] of Object.entries(b.params||{}))for(const v of Array.isArray(vs)?vs:[vs])add(k,v)}
 // The game's real cards as blocks hold every value the blocks really take ("field", "deck", "banish"...).
 for(const rec of Object.values(game.recreations||{}))for(const e of rec.effects||[])for(const [cat] of CATS)for(const b of e[cat]||[])for(const [k,v] of Object.entries(b))if(k!=='k')add(k,v);
 return seen;
}
const blockType=(cat,key)=>`ygo_${cat}__${key}`;
function paramsOf(b){
 const keys=new Set([...Object.keys(b.params||{}),...Object.keys(b.example||{})]);
 for(const m of String(b.text||'').matchAll(/\{(\w+)\}/g))if(!['s','verb','summon_side'].includes(m[1])&&paramInfo[m[1]])keys.add(m[1]);
 // Lists and objects (names, codes, methods...) stay in the "more" box as JSON.
 return [...keys].filter(k=>paramInfo[k]&&!paramInfo[k].types.has('list')&&!paramInfo[k].types.has('object'));
}
// Fields start empty: an empty field (or an unticked box, or "—") means the parameter is not set, so loading and saving
// never adds a value the effect did not have. Numbers are typed as text for the same reason.
function fieldFor(k){
 const info=paramInfo[k],name='P_'+k;
 if(info?.types.has('boolean'))return {type:'field_checkbox',name,checked:false};
 if(!NUMBER.test(k)&&!info?.types.has('number')&&info&&info.values.size&&info.values.size<=24&&k!=='filter')return {type:'field_dropdown',name,options:[['—',''],...[...info.values].sort().map(v=>[v,v])]};
 return {type:'field_input',name,text:''};
}
function defineCardBlocks(){
 const defs=[];
 for(const [cat,label,colour] of CATS)for(const b of game.blocks[cat]){
  // The block reads as its effect text (shortened), with each setting where the text names it; the rest follow it.
  const params=paramsOf(b),args=[],placed=new Set();
  let text=String(b.text||'').trim()||b.label||b.key.replace(/_/g,' ');
  if(text.length>72)text=text.slice(0,72).replace(/\s+\S*$/,'')+'…';
  let msg=text.replace(/%/g,'%%').replace(/\{(\w+)\}/g,(all,k)=>{if(params.includes(k)&&!placed.has(k)){placed.add(k);args.push(fieldFor(k));return `%${args.length}`}return k==='s'?'':`[${k.replace(/_/g,' ')}]`});
  for(const p of params)if(!placed.has(p)){args.push(fieldFor(p));msg+=` · ${p.replace(/_/g,' ')} %${args.length}`}
  args.push({type:'field_input',name:'MORE',text:''});msg+=` · more %${args.length}`;
  defs.push({type:blockType(cat,b.key),message0:msg,args0:args,previousStatement:'ygo_'+cat,nextStatement:'ygo_'+cat,colour,tooltip:`${b.label?b.label+' ('+b.key+')':b.key}: ${b.text||''}`});
 }
 defs.push({type:'ygo_effect',message0:'Effect %1',args0:[{type:'field_dropdown',name:'KIND',options:[['activated (or a trigger)','activated'],['always on','continuous'],['a rule of the card','rule']]}],
  message1:'conditions %1',args1:[{type:'input_statement',name:'conds',check:'ygo_conds'}],message2:'costs %1',args2:[{type:'input_statement',name:'costs',check:'ygo_costs'}],
  message3:'actions %1',args3:[{type:'input_statement',name:'acts',check:'ygo_acts'}],message4:'limits %1',args4:[{type:'input_statement',name:'limits',check:'ygo_limits'}],
  message5:'others %1',args5:[{type:'input_statement',name:'others',check:'ygo_others'}],colour:230,tooltip:'One effect of the card. Effects are read top to bottom.'});
 B().defineBlocksWithJsonArray(defs);
}

// ---- Relic blocks ----------------------------------------------------------------------------------------------------
const RELIC_PARTS=[['when','When',260],['if','If',200],['do','Do',120]];
function relicField(k,spec){
 const name='P_'+k;
 if(spec.kind==='number')return {type:'field_number',name,value:spec.min??0,min:spec.min,max:spec.max};
 const options={whose:[['your','you'],["your opponent's",'opponent'],['each','each']],side:[['your','you'],["your opponent's",'opponent']],
  monster:[['any','any'],...game.relicBlocks.races.map(r=>[r,r]),...game.relicBlocks.attributes.map(a=>[a,a])]}[spec.kind];
 return {type:'field_dropdown',name,options};
}
function defineRelicBlocks(){
 const defs=[];
 for(const [part,,colour] of RELIC_PARTS)for(const b of game.relicBlocks[part]){
  const args=[];
  const msg=b.text.replace(/%/g,'%%').replace(/\{(\w+)\}/g,(all,k)=>{if(k==='s')return '';const spec=b.params[k];if(!spec)return '';args.push(relicField(k,spec));return `%${args.length}`});
  defs.push({type:`ygo_relic_${part}__${b.key}`,message0:msg,args0:args,previousStatement:'relic_'+part,nextStatement:part==='when'?null:'relic_'+part,colour,tooltip:b.text});
 }
 defs.push({type:'ygo_relic_effect',message0:'Relic effect',message1:'when %1',args1:[{type:'input_statement',name:'when',check:'relic_when'}],
  message2:'if %1',args2:[{type:'input_statement',name:'if',check:'relic_if'}],message3:'do %1',args3:[{type:'input_statement',name:'do',check:'relic_do'}],colour:230,tooltip:'One effect of the relic.'});
 B().defineBlocksWithJsonArray(defs);
}

export function setupBlocks(data){game=data}
function ensureDefined(){if(defined)return;paramInfo=collectParams();defineCardBlocks();defineRelicBlocks();defined=true}

// A new block from the toolbox starts with the catalogue's example values (blocks loaded from a mod keep exactly theirs).
function exampleFields(b){
 const fields={};
 for(const p of paramsOf(b)){const allowed=(b.params||{})[p],v=(b.example||{})[p]??(Array.isArray(allowed)?allowed[0]:allowed);if(v===undefined||v===false||typeof v==='object')continue;fields['P_'+p]=typeof v==='boolean'?'TRUE':String(v)}
 return fields;
}

// ---- JSON <-> workspace ----------------------------------------------------------------------------------------------
const parse=v=>{if(v===''||v==null)return undefined;if(/^-?\d+(\.\d+)?$/.test(v))return Number(v);if(v==='true'||v==='false')return v==='true';return v};
function chain(items,typeOf,fieldsOf){
 let head=null,tail=null;
 for(const item of items){const type=typeOf(item);if(!type||!B().Blocks[type])continue;const block={type,fields:fieldsOf(item,type)};if(tail)tail.next={block};else head=block;tail=block}
 return head?{block:head}:undefined;
}
function cardFields(item,type){
 const fields={},known=new Set();
 for(const input of B().Blocks[type]&&blockArgs(type))if(input.startsWith('P_')){
  const k=input.slice(2),v=item[k],options=dropdowns.get(type)?.get(input);
  // A value a dropdown does not offer stays in "more", so nothing is lost on save.
  if(v===undefined||v===false||v===''||typeof v==='object'||options&&!options.includes(String(v)))continue;
  known.add(k);fields[input]=typeof v==='boolean'?(v?'TRUE':'FALSE'):v}
 const more=Object.fromEntries(Object.entries(item).filter(([k])=>k!=='k'&&!known.has(k)));
 fields.MORE=Object.keys(more).length?JSON.stringify(more):'';
 return fields;
}
const argCache=new Map(),dropdowns=new Map();
function blockArgs(type){
 if(!argCache.has(type)){
  const ws=new (B().Workspace)(),b=ws.newBlock(type),names=[],choices=new Map();
  for(const input of b.inputList)for(const f of input.fieldRow){if(!f.name)continue;names.push(f.name);if(f instanceof B().FieldDropdown)choices.set(f.name,f.getOptions(false).map(o=>String(o[1])))}
  ws.dispose();argCache.set(type,names);dropdowns.set(type,choices);
 }
 return argCache.get(type);
}
function readChain(block,prefix){
 const out=[];
 for(let b=block;b;b=b.getNextBlock()){
  const key=b.type.split('__')[1],item={k:key};
  for(const input of b.inputList)for(const f of input.fieldRow){
   if(!f.name)continue;
   if(f.name==='MORE'){const t=String(f.getValue()||'').trim();if(t)try{Object.assign(item,JSON.parse(t))}catch{throw Error(`The "more" box of ${key} is not valid JSON.`)}continue}
   if(f.name.startsWith('P_')){
    const raw=f.getValue();
    // A checkbox's value is the text TRUE / FALSE; an unticked box leaves the parameter out.
    if(f instanceof B().FieldCheckbox){if(raw==='TRUE')item[f.name.slice(2)]=true;continue}
    const v=typeof raw==='string'?parse(raw):raw;if(v!==undefined)item[f.name.slice(2)]=v}
  }
  out.push(item);
 }
 return out;
}

// A workspace state for a card's effects or a relic's block effects.
function buildState(kind,owner){
 const state={blocks:{languageVersion:0,blocks:[]}};
 if(kind==='card')(owner.effects||[]).forEach((e,i)=>{const inputs={};for(const [cat] of CATS){const c=chain(e[cat]||[],x=>blockType(cat,x.k),cardFields);if(c)inputs[cat]=c}state.blocks.blocks.push({type:'ygo_effect',x:20,y:20+i*260,fields:{KIND:e.kind||'activated'},inputs})});
 else (owner.blocks||[]).forEach((e,i)=>{const inputs={};const rf=x=>Object.fromEntries(Object.entries(x).filter(([k])=>k!=='k').map(([k,v])=>['P_'+k,v]));
  const w=chain(e.when?[e.when]:[],x=>`ygo_relic_when__${x.k}`,rf),c=chain(e.if||[],x=>`ygo_relic_if__${x.k}`,rf),d=chain(e.do||[],x=>`ygo_relic_do__${x.k}`,rf);if(w)inputs.when=w;if(c)inputs.if=c;if(d)inputs.do=d;state.blocks.blocks.push({type:'ygo_relic_effect',x:20,y:20+i*220,inputs})});
 return state;
}
// Effects read back from a workspace, top to bottom.
function readWorkspace(kind,ws){
 const tops=ws.getTopBlocks(true);
 if(kind==='card')return tops.filter(b=>b.type==='ygo_effect').map(b=>{const e={kind:b.getFieldValue('KIND')};for(const [cat] of CATS)e[cat]=readChain(b.getInputTargetBlock(cat),cat);return e});
 return tops.filter(b=>b.type==='ygo_relic_effect').map(b=>{const when=readChain(b.getInputTargetBlock('when'))[0];return {when,if:readChain(b.getInputTargetBlock('if')),do:readChain(b.getInputTargetBlock('do'))}});
}
// For tests: load a value into a workspace without a window, and read it back.
export function roundTrip(kind,owner){
 ensureDefined();const ws=new (B().Workspace)();
 try{B().serialization.workspaces.load(buildState(kind,owner),ws);return readWorkspace(kind,ws)}finally{ws.dispose()}
}

// ---- The editor window -----------------------------------------------------------------------------------------------
// kind: 'card' (value = card) or 'relic' (value = relic). onSave(newValue) gets effects / blocks.
export function openBlockEditor(kind,owner,onSave){
 if(!B()){toast('The block editor could not load (vendor/blockly).',{level:'error'});return}
 ensureDefined();
 const search=el('input',{type:'search',placeholder:kind==='card'?'Search blocks (e.g. draw, destroy, flip)':'Search blocks'});
 const preview=el('p',{class:'block-preview'}),area=el('div',{class:'blockly-area'});
 const save=el('button',{type:'button',class:'primary',text:'Save'}),cancel=el('button',{type:'button',text:'Cancel'});
 const overlay=el('div',{class:'block-editor'},el('div',{class:'block-editor-bar'},el('strong',{text:kind==='card'?`Effects of ${owner.name||'the card'}`:`Effect of ${owner.name||'the relic'}`}),search,cancel,save),area,preview);
 document.body.append(overlay);
 const slot=kind==='card'?SLOTS_BY_TYPE(owner):null;
 const match=(b,q)=>!q||`${b.key} ${b.label||''} ${b.text||''}`.toLowerCase().includes(q);
 const toolbox={kind:'categoryToolbox',contents:kind==='card'
  ?[{kind:'category',name:'Effect',colour:'230',contents:[{kind:'block',type:'ygo_effect'}]},...CATS.map(([cat,label,colour])=>({kind:'category',name:label,colour:String(colour),custom:'YGO_'+cat}))]
  :[{kind:'category',name:'Effect',colour:'230',contents:[{kind:'block',type:'ygo_relic_effect'}]},...RELIC_PARTS.map(([part,label,colour])=>({kind:'category',name:label,colour:String(colour),custom:'RELIC_'+part}))]};
 const ws=B().inject(area,{toolbox,media:'vendor/blockly/media/',trashcan:true,zoom:{controls:true,wheel:true,startScale:0.85},move:{scrollbars:true,drag:true,wheel:false},grid:{spacing:24,length:2,colour:'#24414e',snap:false}});
 // Category contents follow the search box; card blocks show only those that fit the card (at most 80 at a time).
 for(const [cat] of CATS)ws.registerToolboxCategoryCallback('YGO_'+cat,()=>{const q=search.value.trim().toLowerCase();const list=game.blocks[cat].filter(b=>(!b.fits?.length||b.fits.includes(slot))&&match(b,q)).slice(0,80);return list.length?list.map(b=>({kind:'block',type:blockType(cat,b.key),fields:exampleFields(b)})):[{kind:'label',text:'No block matches the search.'}]});
 for(const [part] of RELIC_PARTS)ws.registerToolboxCategoryCallback('RELIC_'+part,()=>{const q=search.value.trim().toLowerCase();return game.relicBlocks[part].filter(b=>match(b,q)).map(b=>({kind:'block',type:`ygo_relic_${part}__${b.key}`}))});
 search.oninput=()=>{const tb=ws.getToolbox();const sel=tb.getSelectedItem();if(sel){tb.clearSelection();tb.setSelectedItem(sel)}};
 B().serialization.workspaces.load(buildState(kind,owner),ws);
 const read=()=>readWorkspace(kind,ws);
 const update=()=>{try{const v=read();preview.textContent=kind==='relic'?relicText(v):`${v.length} effect${v.length===1?'':'s'}. Blocks not inside an Effect block are not saved.`;preview.classList.remove('error')}catch(e){preview.textContent=e.message;preview.classList.add('error')}};
 ws.addChangeListener(e=>{if(!e.isUiEvent)update()});update();
 const close=()=>{ws.dispose();overlay.remove()};
 cancel.onclick=close;
 save.onclick=()=>{let v;try{v=read()}catch(e){toast(e.message,{level:'error'});return}if(kind==='relic'&&v.some(e=>!e.when)){toast('Every relic effect needs a "when" block.',{level:'error'});return}onSave(v);close()};
}

// The relic's text, as the game writes it (mod_relic_blocks.text).
export function relicText(effects){
 const W={you:'your',opponent:"your opponent's",each:'each'},cat=part=>Object.fromEntries(game.relicBlocks[part].map(b=>[b.key,b.text]));
 const fill=(text,b,always)=>text.replace('{whose}',W[b.whose||'you']).replace('{side} draws',(b.side||'you')==='you'?'you draw':'your opponent draws').replace('{side}',(b.side||'you')==='you'?'your':"your opponent's")
  .replace('{monster} monsters',!b.monster||b.monster==='any'?'Monsters':`${b.monster} monsters`).replace(' {monster} monster',!b.monster||b.monster==='any'?' monster':` ${b.monster} monster`)
  .replace('{duration}','').replace('{n}',Number(b.n??0).toLocaleString('en-US')).replace('{s}',b.n===1?'':'s').replace(b.n===1?/1 (additional )?coins/:/$^/,'1 $1coin').replace('1 undefinedcoin','1 coin');
 const W2=cat('when'),I=cat('if'),D=cat('do');
 return (effects||[]).map(e=>{
  if(!e.when)return '(no "when" block)';
  const always=e.when.k==='always',limits=(e.if||[]).filter(b=>['once_per_turn','once_per_duel','chance'].includes(b.k)),conds=(e.if||[]).filter(b=>!limits.includes(b)).map(b=>fill(I[b.k]||b.k,b));
  const acts=(e.do||[]).map(b=>fill(D[b.k]||b.k,b,always));let body=acts.join(', then ');
  // Lasting effects are separate statements ("Shop prices are 10% lower. Shops offer 1 additional relic").
  let s=always?(conds.length?'While '+conds.join(' and ')+', '+acts.join(', and '):acts.map(a=>a.charAt(0).toUpperCase()+a.slice(1)).join('. ')):`${fill(W2[e.when.k]||e.when.k,e.when)}: ${conds.length?'if '+conds.join(' and ')+', ':''}${body}`;
  if(limits.length)s+=` (${limits.map(b=>fill(I[b.k],b)).join(', ')})`;
  return s+'.';
 }).join(' ');
}
