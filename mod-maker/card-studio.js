// The Cards tab: the mod's cards on the left, the card being edited in the middle, and what it looks like on the right.
// A card's effect is made either of blocks (the Blockly editor) or of one Lua script (cards/scripts/c<id>.lua), never both.
import {project,file,LANGUAGES} from './store.js';
import {form,el,codeEditor,reveal} from './form.js';
import {icon,cardIcon} from './icons.js';
import {ask,toast} from './ui.js';
import {assetURL,moveAsset} from './assets.js';
import {game,CARD_FIELDS,CHANGE_FIELDS,cardId,nextCardId,MONSTER_TYPES,openBlocks,onSchemaChange,artSourcePath,testDuelFor} from './schemas.js';
import {renderCard,renderCardJPEG} from './card-art.js';
import {tokenText} from './tokens.js';

let selected=null;               // {kind: 'add', index} or {kind: 'change', id}
const luaChosen=new WeakSet();   // cards switched to "Lua script" before a script was written
const query={text:''};
let changed=()=>{};
export function setCardChanged(fn){changed=fn}
export function selectCard(sel){selected=sel}

const cards=()=>file('cards/cards.json');
const scriptPath=id=>`cards/scripts/c${id}.lua`;
const artPath=id=>['jpg','png'].map(x=>`cards/art/${id}.${x}`).find(p=>project.assets[p]);
export const cardArtURL=id=>{const p=artSourcePath(id)||artPath(id);return p?assetURL(p):null};
// The card picture the game shows (cards/art/<id>.jpg), made from the card and its art like a randomized card. A
// whole picture uploaded before this existed (no art source, not made here) is kept as it is.
const madeHere=id=>project.assets[`cards/art/${id}.jpg`]?.made;
export async function storeCardImage(card){
 if(!card.id||!card.name)return;
 if(!artSourcePath(card.id)&&artPath(card.id)&&!madeHere(card.id))return;
 const blob=await renderCardJPEG(card,{art:artSourcePath(card.id)?assetURL(artSourcePath(card.id)):null,text:card.desc||effectText(card.effects)});
 project.assets[`cards/art/${card.id}.jpg`]={bytes:new Uint8Array(await blob.arrayBuffer()),type:'image/jpeg',made:true};delete project.assets[`cards/art/${card.id}.png`];
}
export async function storeAllCardImages(){for(const c of cards().add||[])await storeCardImage(c)}
// A card drawn on a canvas, for the preview and the Overview.
export function cardCanvas(c,{art=null,text='',whole=null}={}){
 const canvas=el('canvas',{class:'card-canvas',role:'img','aria-label':`${c.name||'New card'}, card picture`});
 if(whole){const img=el('img',{class:'card-canvas',src:whole,alt:`${c.name||'Card'}, card picture`});return img}
 renderCard(c,{art,text,canvas}).catch(e=>canvas.replaceWith(el('p',{class:'error',text:e.message})));
 return canvas;
}
const gameCard=id=>game.cards.find(c=>c[0]===Number(id));
const LUA_TEMPLATE=(id,name)=>`-- ${name||'My card'}\nlocal s,id=GetID()\nfunction s.initial_effect(c)\n  -- Example: when this card is Normal Summoned, draw 1 card.\n  local e1=Effect.CreateEffect(c)\n  e1:SetCategory(CATEGORY_DRAW)\n  e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)\n  e1:SetCode(EVENT_SUMMON_SUCCESS)\n  e1:SetTarget(s.target)\n  e1:SetOperation(s.operation)\n  c:RegisterEffect(e1)\nend\nfunction s.target(e,tp,eg,ep,ev,re,r,chk)\n  if chk==0 then return Duel.IsPlayerCanDraw(tp,1) end\n  Duel.SetOperationInfo(0,CATEGORY_DRAW,nil,0,tp,1)\nend\nfunction s.operation(e,tp,eg,ep,ev,re,r,rp)\n  Duel.Draw(tp,1,REASON_EFFECT)\nend\n`;

// The text the game writes from blocks (a preview: the game's own wording can differ a little).
// Block texts with their values put in, close to randomizer.py's _fmt (the preview only; the game writes the real text).
const TO_VERB={destroy:'destroy',banish:'banish',hand:'return to the hand',gy:'send to the GY',grave:'send to the GY',deck:'shuffle into the Deck',decktop:'place on top of the Deck',field:'Special Summon',summon:'Special Summon',set:'Set'};
const orList=a=>a.length>1?a.slice(0,-1).join(', ')+' or '+a[a.length-1]:a[0]||'';
const ordinal=n=>n+(n%100>=11&&n%100<=13?'th':['th','st','nd','rd'][n%10]||'th');
function fillBlock(text,p){
 text=String(text||'').replace('{position}',{attack:' in face-up Attack Position',defense:' in Defense Position'}[p.position]||'');
 const n=p.n??1,v={n,s:n===1?'':'s',def_n:p.def_n??n,race:p.race||'',attr:p.attr||'',level:p.level??2,six:n*12,nth:ordinal(n),name:p.name||'',
  names:orList((p.names||[]).map(x=>`"${x}"`)),names_or:orList((p.names||[]).map(x=>`"${x}"`)),races_or:orList(p.races||[]),
  side:{opp:'monsters your opponent controls',you:'monsters you control',all:'monsters on the field',both:'monsters on the field'}[p.side]||'monsters your opponent controls',
  deck_owner:p.side==='you'?'your':"your opponent's",summon_side:{opp:'your opponent',any:'either player',both:'either player',you:'you'}[p.side]||'your opponent',
  methods:orList((p.methods||[]).map(m=>({normal:'Normal',flip:'Flip',special:'Special'})[m]||m)),stats:(p.stats||[]).join(' and '),
  filter:p.filter||[p.attr,p.race].filter(Boolean).join(' ')+(p.kind==='st'?'Spell/Trap Cards':' monster'+(n>1?'s':'')),
  verb:TO_VERB[p.to]||'move',stat:p.stat||'ATK',extreme:{high:'highest',low:'lowest'}[p.extreme]||p.extreme||'highest',
  deck_dest:p.to==='decktop'?'on top of your Deck':'into your Deck',card_type_name:p.card_type||p.kind||'Spell/Trap'};
 return String(text||'').replace(/\{(\w+)\}/g,(all,k)=>v[k]!==undefined&&v[k]!==''?String(v[k]).trim():p[k]!==undefined&&typeof p[k]!=='object'?String(p[k]):'…');
}
// An always-on block among an activated effect's actions becomes its own always-on effect, first, as the game does
// (mod_hooks.split_always_on): "This card's effects cannot be negated. When this card is Summoned: draw ...".
const isAlways=b=>game.blocks.acts?.find(x=>x.key===b?.k)?.always;
export function splitAlwaysOn(effects){
 return (effects||[]).flatMap(e=>{const acts=e.acts||[],always=acts.filter(isAlways);
  if((e.kind||'activated')!=='activated'||!always.length||always.length===acts.length)return [e];
  return [{...e,acts:acts.filter(b=>!isAlways(b))},{kind:'continuous',acts:always}]});
}
export function effectText(effects){
 const part=(cat,list)=>(list||[]).map(b=>tokenText(fillBlock(game.blocks[cat]?.find(x=>x.key===b.k)?.text||b.k,b),b)).filter(Boolean);
 const order={rule:0,continuous:1,activated:2};
 return splitAlwaysOn(effects).map((e,i)=>[e,i]).sort(([a,i],[b,j])=>(order[a.kind||'activated']??3)-(order[b.kind||'activated']??3)||i-j).map(([e])=>e).map(e=>{
  const conds=part('conds',e.conds),costs=part('costs',e.costs),acts=part('acts',e.acts),limits=part('limits',e.limits),others=part('others',e.others);
  let t=(conds.length?conds.join(', ')+': ':'')+(costs.length?costs.join(', ')+'; ':'')+[...acts,...others].join(', then ');
  t=t.charAt(0).toUpperCase()+t.slice(1);if(t&&!/[.!]$/.test(t))t+='.';
  return t+(limits.length?' '+limits.join('. ').replace(/^./,c=>c.toUpperCase())+'.':'');
 }).filter(Boolean).join('\n');
}

// ---- What the card looks like ----------------------------------------------------------------------------------------
const FRAME=c=>c.type==='Spell Card'?'spell':c.type==='Trap Card'?'trap':/Fusion/.test(c.type)?'fusion':/Ritual/.test(c.type)?'ritual':/Normal Monster|Token/.test(c.type)?'normal':'effect';
export function cardFace(c,{art=null,text=''}={}){
 const monster=MONSTER_TYPES.includes(c.type),frame=FRAME(c);
 const kind=monster?`[${[c.race||'?',...(c.type==='Normal Monster'?[]:[c.type.replace(/ Monster$/,'').replace(/^Effect$/,'Effect')])].join(' / ')}]`:`[${c.type==='Spell Card'?'Spell':'Trap'} Card${c.race&&c.race!=='Normal'?' · '+c.race:''}]`;
 const attr=monster?(c.attribute||'?'):(c.type==='Spell Card'?'SPELL':'TRAP');
 return el('div',{class:'card-face frame-'+frame,role:'img','aria-label':`${c.name||'New card'} card preview`},
  el('div',{class:'cf-name'},el('span',{text:c.name||'New card'}),el('span',{class:'cf-attr attr-'+attr.toLowerCase(),text:attr.slice(0,1)})),
  monster?el('div',{class:'cf-stars',text:'★'.repeat(Math.max(0,Math.min(12,Number(c.level)||0)))}):el('div',{class:'cf-stars'}),
  el('div',{class:'cf-art'},art?el('img',{src:art,alt:''}):el('span',{class:'cf-noart'},icon('image'),el('small',{text:'No picture yet'}))),
  el('div',{class:'cf-text'},el('div',{class:'cf-kind',text:kind}),el('div',{class:'cf-desc',text:text||c.desc||''}),
   monster?el('div',{class:'cf-stats',text:`ATK/${c.atk??'?'}  DEF/${c.defense??'?'}`}):null),
  el('div',{class:'cf-id',text:String(c.id||'')}));
}

// ---- The page --------------------------------------------------------------------------------------------------------
export function renderCards(main,rerender){
 const data=cards(),adds=data.add||[],changes=data.change||{};
 if(selected?.kind==='add'&&!adds[selected.index])selected=null;
 if(selected?.kind==='change'&&!changes[selected.id])selected=null;
 if(!selected&&adds.length)selected={kind:'add',index:0};
 if(!selected&&Object.keys(changes).length)selected={kind:'change',id:Object.keys(changes)[0]};
 const studio=el('div',{class:'studio'});
 studio.append(cardList(data,rerender));
 if(!selected){studio.append(el('div',{class:'studio-empty'},icon('card','big'),el('h3',{text:'No cards yet'}),el('p',{class:'muted',text:'Make a new card, or change one of the game\'s cards (its name, text, stats, picture or script).'}),
  el('div',{class:'row'},el('button',{type:'button',class:'primary',onclick:()=>addCard(rerender)},icon('plus'),el('span',{text:'New card'})))));main.append(studio);return}
 if(selected.kind==='add')studio.append(...editNew(adds[selected.index],rerender));
 else studio.append(...editChange(selected.id,changes[selected.id],rerender));
 main.append(studio);
}

export function addCard(rerender,from=null){
 const data=cards(),card=from?structuredClone(from):{type:'Effect Monster',race:'Warrior',attribute:'DARK',level:4,atk:1500,defense:1000};
 card.id=nextCardId();if(from)card.name=(from.name||'Card')+' (copy)';
 (data.add??=[]).push(card);selected={kind:'add',index:data.add.length-1};changed();rerender();
 requestAnimationFrame(()=>document.querySelector('.studio-form input')?.focus());
}

function cardList(data,rerender){
 const adds=data.add||[],changes=Object.entries(data.change||{});
 const search=el('input',{type:'search',placeholder:'Find a card…','aria-label':'Find a card'});search.value=query.text;
 const items=[];
 const row=(title,sub,art,sel,isOn,card)=>{const b=el('button',{type:'button',class:'card-row'+(isOn?' active':''),onclick:()=>{selected=sel;rerender()}},
  el('span',{class:'card-row-icon'+(art?' has-art':'')},art?el('img',{class:'card-row-art',src:art,alt:''}):null,cardIcon(card)),el('span',{class:'card-row-text'},el('strong',{text:title}),el('small',{text:sub})));b.dataset.find=(title+' '+sub).toLowerCase();items.push(b);return b};
 const list=el('div',{class:'card-list'},
  el('div',{class:'card-list-head'},icon('card'),el('strong',{text:'New cards'}),el('span',{class:'count',text:String(adds.length||'')})),
  ...adds.map((c,i)=>row(c.name||'New card',`${c.id||'no ID'} · ${c.type||''}`,cardArtURL(c.id),{kind:'add',index:i},selected?.kind==='add'&&selected.index===i,c)),
  el('button',{type:'button',class:'add',onclick:()=>addCard(rerender)},icon('plus'),el('span',{text:'New card'})),
  el('div',{class:'card-list-head'},icon('rule'),el('strong',{text:'Changed game cards'}),el('span',{class:'count',text:String(changes.length||'')})),
  ...changes.map(([id,c])=>row(c.name||gameCard(id)?.[1]||'Card '+id,`${id} · changed`,cardArtURL(id),{kind:'change',id},selected?.kind==='change'&&selected.id===id,{type:c.type||gameCard(id)?.[2],race:c.race||gameCard(id)?.[3]})));
 const pick=el('input',{type:'text',list:'dl-cards',placeholder:'A game card\'s name or ID','aria-label':'Game card to change'});
 const change=()=>{const id=cardId(pick.value);if(!id||!gameCard(id)){toast('Pick one of the game\'s cards from the list.',{level:'error'});return}(data.change??={})[id]??={};selected={kind:'change',id:String(id)};changed();rerender()};
 pick.onkeydown=e=>{if(e.key==='Enter')change()};
 list.append(el('div',{class:'row'},pick,el('button',{type:'button',title:'Change this game card',onclick:change},icon('plus'))));
 search.oninput=()=>{query.text=search.value;const t=search.value.trim().toLowerCase();for(const r of items)r.hidden=!!t&&!r.dataset.find.includes(t)};queueMicrotask(()=>search.oninput());
 return el('aside',{class:'studio-list'},search,list);
}

function effectBox(card,rerender){
 const id=card.id,script=id?scriptPath(id):null,hasScript=!!(script&&project.text[script]);
 const mode=hasScript||luaChosen.has(card)?'lua':'blocks';
 const choose=async next=>{
  if(next===mode)return;
  if(next==='lua'){
   if(!id){toast('Give the card an ID first.',{level:'error'});return}
   if(card.effects?.length){const ok=await ask({title:'Use a Lua script instead?',icon:'code',text:'The card\'s effect will be its Lua script only. Its blocks are removed (you can undo).',buttons:[{label:'Use a Lua script',value:true,kind:'primary'},{label:'Keep the blocks',value:false}]});if(!ok)return;
    const old=card.effects;delete card.effects;toast('Removed the blocks.',{action:{label:'Undo',icon:'undo',run:()=>{card.effects=old;luaChosen.delete(card);if(project.text[script]===LUA_TEMPLATE(id,card.name))delete project.text[script];changed();rerender()}}})}
   luaChosen.add(card);project.text[script]??=LUA_TEMPLATE(id,card.name);
  }else{
   if(hasScript&&project.text[script].trim()&&project.text[script]!==LUA_TEMPLATE(id,card.name)){const ok=await ask({title:'Use blocks instead?',icon:'blocks',text:`The Lua script ${script} is deleted (you can undo).`,buttons:[{label:'Use blocks',value:true,kind:'primary'},{label:'Keep the script',value:false}]});if(!ok)return;
    const old=project.text[script];toast('Deleted the script.',{action:{label:'Undo',icon:'undo',run:()=>{project.text[script]=old;changed();rerender()}}})}
   delete project.text[script];luaChosen.delete(card);
  }
  changed();rerender();
 };
 const seg=el('div',{class:'segmented',role:'radiogroup','aria-label':'How the effect is made'},
  el('button',{type:'button',role:'radio','aria-checked':String(mode==='blocks'),class:mode==='blocks'?'on':'',onclick:()=>choose('blocks')},icon('blocks'),el('span',{text:'Blocks (no code)'})),
  el('button',{type:'button',role:'radio','aria-checked':String(mode==='lua'),class:mode==='lua'?'on':'',onclick:()=>choose('lua')},icon('code'),el('span',{text:'One Lua script'})));
 const box=el('section',{class:'panel'},el('h4',{class:'section'},icon('event'),el('span',{text:'Effect'})),seg);
 if(card.type==='Normal Monster'){box.append(el('p',{class:'hint',text:'A Normal Monster has no effect: its text is flavour text.'}));return box}
 if(mode==='blocks'){
  const text=effectText(card.effects);
  box.append(el('div',{class:'effect-preview'+(text?'':' empty'),text:text||'No effect yet.'}),
   el('div',{class:'row wrap'},
    el('button',{type:'button',class:'primary',onclick:()=>openBlocks('card',card,effects=>{if(effects.length)card.effects=effects;else delete card.effects;changed();rerender()})},icon('blocks'),el('span',{text:card.effects?.length?'Edit the blocks…':'Build the effect from blocks…'}))),
   startFrom(card,rerender),
   el('small',{class:'hint',text:'Leave the card text empty and the game writes it from the blocks, in every language.'}));
 }else box.append(el('p',{class:'hint',text:'An EDOPro card script. The whole effect is this one file; paste it or open a .lua file.'}),codeEditor(script,{template:LUA_TEMPLATE(id,card.name)}));
 return box;
}
function startFrom(card,rerender){
 const input=el('input',{type:'text',list:'dl-cards',placeholder:'Start from a game card: name or ID','aria-label':'Start from a game card'});
 const go=()=>{const id=cardId(input.value),rec=id&&game.recreations[String(id)];if(!rec){toast('That card has no block version.',{level:'error'});return}
  const old=card.effects;card.effects=structuredClone(rec.effects);changed();rerender();
  toast(`Copied the effect of ${gameCard(id)?.[1]||id}.`,{level:'ok',action:old?{label:'Undo',icon:'undo',run:()=>{card.effects=old;changed();rerender()}}:null})};
 input.onkeydown=e=>{if(e.key==='Enter')go()};
 return el('div',{class:'row'},input,el('button',{type:'button',onclick:go},icon('copy'),el('span',{text:'Copy its effect'})));
}

function translations(id,rerender){
 const box=el('details',{class:'code-field'},el('summary',{},icon('globe'),el('span',{text:'Translations'}),el('span',{class:'muted',text:'optional'})));
 if(!id){box.append(el('p',{class:'hint',text:'Give the card an ID first.'}));return box}
 const grid=el('div',{class:'tr-grid'},el('span'),el('small',{class:'muted',text:'Name'}),el('small',{class:'muted',text:'Text (empty: from the blocks)'}));
 let any=false;
 for(const lang of LANGUAGES){
  const data=project.files[`i18n/${lang}.json`],cur=data?.cards?.[id]||[];any||=!!(cur[0]||cur[1]);
  const set=(i,v)=>{const d=project.files[`i18n/${lang}.json`]??={},c=(d.cards??={}),row=[...(c[id]||['',''])];row[i]=v;if(row.every(x=>!x))delete c[id];else c[id]=row;changed()};
  const name=el('input',{type:'text',value:cur[0]||'','aria-label':`Name in ${lang}`}),text=el('textarea',{rows:2,'aria-label':`Text in ${lang}`});text.value=cur[1]||'';
  name.oninput=()=>set(0,name.value);text.oninput=()=>set(1,text.value);
  grid.append(el('strong',{class:'lang',text:lang.toUpperCase()}),name,text);
 }
 box.open=any;box.append(grid);return box;
}

function preview(c,art,text,whole=null){
 return el('aside',{class:'studio-preview'},el('div',{class:'preview-sticky'},el('small',{class:'muted',text:'The card picture'}),cardCanvas(c,{art,text,whole}),
  el('small',{class:'hint',text:whole?'Your own whole card picture.':'Drawn with the game’s own card frames, like its randomized cards. Saved as the card’s picture.'})));
}
// Redraws the preview a moment after the last change, and keeps the card picture of the mod up to date.
let liveTimer=null,storeTimer=null;
function liveRedraw(c,art,text,store){
 clearTimeout(liveTimer);liveTimer=setTimeout(()=>{const canvas=document.querySelector('.studio-preview canvas.card-canvas');if(canvas)renderCard(c(),{art:art(),text:text(),canvas}).catch(()=>{})},120);
 if(store){clearTimeout(storeTimer);storeTimer=setTimeout(()=>store().then(()=>changed()).catch(()=>{}),900)}
}
function editNew(card,rerender){
 if(card.packs?.some(p=>typeof p==='string'))card.packs=card.packs.map(p=>typeof p==='string'?{pack:p}:p);   // "MOD-SKY" = {"pack": "MOD-SKY"}
 const art=()=>artSourcePath(card.id)?assetURL(artSourcePath(card.id)):null,text=()=>card.desc||effectText(card.effects);
 const whole=!artSourcePath(card.id)&&artPath(card.id)&&!madeHere(card.id)?assetURL(artPath(card.id)):null;
 const live=()=>liveRedraw(()=>card,art,text,whole?null:()=>storeCardImage(card));
 const fields=CARD_FIELDS({renamed:(old)=>{
  // Moving the ID moves its picture, script and translations with it.
  for(const x of ['jpg','png']){moveAsset(`cards/art/${old}.${x}`,`cards/art/${card.id}.${x}`);moveAsset(`cards/art-source/${old}.${x}`,`cards/art-source/${card.id}.${x}`)}
  if(project.text[scriptPath(old)]!=null){project.text[scriptPath(card.id)]=project.text[scriptPath(old)];delete project.text[scriptPath(old)]}
  for(const l of LANGUAGES){const c=project.files[`i18n/${l}.json`]?.cards;if(c?.[old]){c[card.id]=c[old];delete c[old]}}
  changed();rerender()}});
 const body=el('div',{class:'studio-form'},
  el('div',{class:'studio-head'},el('h3',{text:card.name||'New card'}),el('span',{class:'grow'}),
   el('button',{type:'button',title:'Opens the game in a duel set up for this test',onclick:()=>testDuelFor({card:Number(card.id)})},icon('play'),el('span',{text:'Test in a duel…'})),
   el('button',{type:'button',onclick:()=>addCard(rerender,card)},icon('copy'),el('span',{text:'Duplicate'})),
   el('button',{type:'button',class:'danger',onclick:()=>{const data=cards(),i=data.add.indexOf(card);data.add.splice(i,1);selected=null;changed();rerender();
    toast(`Removed ${card.name||'the card'}.`,{action:{label:'Undo',icon:'undo',run:()=>{data.add.splice(i,0,card);selected={kind:'add',index:i};changed();rerender()}}})}},icon('trash'),el('span',{text:'Remove'}))),
  form(fields.basics,card,rerender),
  effectBox(card,rerender),
  el('section',{class:'panel'},el('h4',{class:'section'},icon('pack'),el('span',{text:'Where it appears'})),form(fields.where,card,rerender)),
  translations(card.id,rerender));
 body.addEventListener('input',live);body.addEventListener('change',live);
 if(!whole)storeCardImage(card).catch(()=>{});
 return [body,preview(card,art(),text(),whole)];
}

function editChange(id,c,rerender){
 const g=gameCard(id),base={id:Number(id),name:g?.[1],type:g?.[2],race:g?.[3],attribute:g?.[4],level:g?.[5],atk:g?.[6],defense:g?.[7],desc:g?.[8]};
 const merged=()=>({...base,...Object.fromEntries(Object.entries(c).filter(([k])=>k!=='data'))});
 const whole=()=>artPath(id)?assetURL(artPath(id)):null;
 const live=()=>{if(whole())return;liveRedraw(merged,()=>null,()=>merged().desc,null)};
 const script=scriptPath(id);
 const body=el('div',{class:'studio-form'},
  el('div',{class:'studio-head'},el('h3',{text:`${c.name||base.name||'Card'} `}),el('span',{class:'chip',text:'game card '+id}),el('span',{class:'grow'}),
   el('button',{type:'button',title:'Opens the game in a duel set up for this test',onclick:()=>testDuelFor({card:Number(id)})},icon('play'),el('span',{text:'Test in a duel…'})),
   el('button',{type:'button',class:'danger',onclick:()=>{const data=cards();delete data.change[id];selected=null;changed();rerender();toast(`Stopped changing ${base.name||id}.`,{action:{label:'Undo',icon:'undo',run:()=>{(data.change??={})[id]=c;selected={kind:'change',id};changed();rerender()}}})}},icon('trash'),el('span',{text:'Stop changing it'}))),
  el('p',{class:'hint',text:'Only what you fill in changes; empty fields keep the game\'s value (shown in grey).'}),
  form(CHANGE_FIELDS(base,id),c,rerender),
  el('details',{class:'code-field',open:!!project.text[script]},el('summary',{},icon('code'),el('span',{text:'Replace its effect with a Lua script'}),el('span',{class:'muted',text:'optional'})),
   el('p',{class:'hint',text:'One EDOPro script replaces the card\'s whole effect.'}),codeEditor(script,{template:LUA_TEMPLATE(id,base.name)})));
 body.addEventListener('input',live);body.addEventListener('change',live);
 return [body,preview(merged(),null,merged().desc,whole())];
}
export {reveal};
