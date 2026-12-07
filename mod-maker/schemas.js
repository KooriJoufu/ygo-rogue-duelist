// What each mod file holds, as forms (form.js), and how the pages are grouped. The names and rules follow
// docs/modding/MODDING.md in the game. Pictures, sounds and code sit on the thing they belong to.
import {project} from './store.js';
import {el} from './form.js';
import {assetURL,moveAsset} from './assets.js';
import {cardPicker} from './card-picker.js';
import {icon} from './icons.js';
import {relicChips,duelistOptions,loadoutOptions,namePicker,relicList} from './pickers.js';
import {weightsSections,setWeightsChange,categoryOptions} from './weights-editor.js';

export let game=null;
export function setGame(data){game=data}
// The Blockly editors (blocks-editor.js), set by app.js.
let openBlocksFn=()=>{},relicBlockText=()=>'';
export function setBlockEditor(open,text){openBlocksFn=open;relicBlockText=text}
export const openBlocks=(...a)=>openBlocksFn(...a);
let duelTestFn=()=>{};export function setDuelTester(fn){duelTestFn=fn}
export const testDuelFor=subject=>duelTestFn(subject);

// ---- Lists to choose from (the game's own plus what this mod adds) --------------------------------------------------
export const MONSTER_TYPES=['Normal Monster','Effect Monster','Flip Effect Monster','Fusion Monster','Ritual Monster','Ritual Effect Monster','Spirit Monster','Toon Monster','Union Effect Monster','Gemini Monster'];
export const CARD_TYPES=[...MONSTER_TYPES,'Spell Card','Trap Card'];
export const RACES=['Warrior','Spellcaster','Fairy','Fiend','Zombie','Machine','Aqua','Pyro','Rock','Winged Beast','Plant','Insect','Thunder','Dragon','Beast','Beast-Warrior','Dinosaur','Fish','Sea Serpent','Reptile','Psychic','Divine-Beast'];
export const ATTRIBUTES=['DARK','LIGHT','EARTH','WATER','FIRE','WIND','DIVINE'];
const SPELL_KINDS=['Normal','Quick-Play','Continuous','Equip','Field','Ritual'],TRAP_KINDS=['Normal','Continuous','Counter'];
const RARITIES=['Common','Rare','Super Rare','Ultra Rare','Secret Rare'];
const TAGS=['offense','healing','draw','economy','other'];
const SCREENS=['title','characters','draft','routes','shop','duel','ending','collection','achievements','settings','gallery','stats','relics','cosmetics','tutorial'];
const mine=path=>project.files[path]||{};
const packs=()=>[...game.packs.map(p=>[p.id,`${p.name} (${p.id})`]),...(mine('packs.json').add||[]).filter(p=>p.id).map(p=>[p.id,`${p.name||p.id} (this mod)`])];
const characters=()=>[...game.characters.map(c=>[String(c.id),`${c.name} (${c.id})`]),...(mine('characters.json').add||[]).filter(c=>c.key).map(c=>[c.key,`${c.name||c.key} (this mod)`])];
const opponents=()=>[...game.opponents.map(c=>[String(c.id),`${c.name} (${c.id})`]),...(mine('characters.json').add||[]).filter(c=>c.key&&c.opponent).map(c=>[c.key,`${c.name||c.key} (this mod)`])];
const relics=()=>[...game.relics.map(r=>[r.key,`${r.name} (${r.key})`]),...(mine('relics.json').add||[]).filter(r=>r.key).map(r=>[r.key,`${r.name||r.key} (this mod)`])];
const decks=()=>game.decks;
const effectKinds=()=>game.effectKinds.map(k=>[k.kind,`${k.kind}${k.sample?' — '+k.sample:''}`]);
const relicEffects=()=>[...effectKinds(),...[...new Set(game.relics.map(r=>r.effect).filter(e=>e&&!game.effectKinds.some(k=>k.kind===e)))].sort().map(e=>[e,`${e} (a game relic's effect)`])];
const slug=t=>String(t||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'file';

// ---- Pictures and sounds on the things they belong to ---------------------------------------------------------------
// Paths "under assets/" (duelist portraits, achievement pictures) are stored without the "assets/" part.
const underAssets={toPath:v=>'assets/'+String(v).replace(/^assets\//,''),toValue:p=>p.replace(/^assets\//,'')};
const sound=(key,label,folder='assets/sfx/')=>({key,label,type:'asset',kind:'audio',placeholder:folder+'my-sound.mp3',suggest:(o,f)=>folder+f.name});
const picture=(key,label,folder)=>({key,label,type:'asset',kind:'image',placeholder:folder+'my-picture.png',suggest:(o,f)=>folder+f.name});
export const thumbOf=path=>path?assetURL(path):null;

// ---- Shared field kinds ---------------------------------------------------------------------------------------------
// A number that adds, or {"set": n} / {"multiply": f}.
const amount=(key,label)=>({key,label,type:'custom',render:obj=>{
 const v=obj[key],how=v&&typeof v==='object'?('set' in v?'set':'multiply' in v?'multiply':'add'):'add',n=v&&typeof v==='object'?(v.set??v.multiply??v.add):v;
 const select=el('select',{'aria-label':label+': how'},...['add','set','multiply'].map(h=>el('option',{value:h,text:{add:'add',set:'set to',multiply:'multiply by'}[h]}))),input=el('input',{type:'number',step:'any',value:n??'','aria-label':label});
 select.value=how;const update=()=>{const x=input.value===''?undefined:Number(input.value);if(x===undefined)delete obj[key];else obj[key]=select.value==='add'?x:{[select.value]:x};changed()};
 select.onchange=update;input.oninput=update;
 return el('div',{class:'field field-amount'},el('label',{text:label}),el('div',{class:'row'},select,input));
},narrow:true});
// A number, or a range {"min", "max"}.
const range=(key,label,hint)=>({key,label,type:'custom',narrow:true,render:obj=>{
 const v=obj[key],min=el('input',{type:'number',placeholder:'from',value:v&&typeof v==='object'?(v.min??''):v??''}),max=el('input',{type:'number',placeholder:'to',value:v&&typeof v==='object'?(v.max??''):v??''});
 const update=()=>{const a=min.value===''?undefined:Number(min.value),b=max.value===''?undefined:Number(max.value);if(a===undefined&&b===undefined)delete obj[key];else if(a===b)obj[key]=a;else obj[key]={...(a!==undefined?{min:a}:{}),...(b!==undefined?{max:b}:{})};changed()};
 min.oninput=update;max.oninput=update;
 return el('div',{class:'field field-range'},el('label',{text:label}),el('div',{class:'row'},min,max),hint?el('small',{class:'hint',text:hint}):null);
}});
const checkbox=(key,label,on,off)=>({key,label,type:'custom',narrow:true,render:o=>{const b=el('input',{type:'checkbox'});b.checked=on(o);b.onchange=()=>{off(o,b.checked);changed()};return el('div',{class:'field field-inline'},b,el('label',{text:label}))}});
let changed=()=>{};
export function onSchemaChange(fn){changed=fn;setWeightsChange(fn)}

const CONDITIONS=[
 {key:'character',label:'Character',type:'select',options:characters},
 {key:'opponent',label:'Opponent',type:'select',options:opponents},
 {key:'loadout',label:'Loadout',type:'select',numeric:true,options:[[0,'1 (main)'],[1,'2'],[2,'3'],[3,'4']]},
 range('challenge_level','Challenge Level','Same number twice for one level.'),
 range('duel','Duel number (1-9)'),
 {key:'boss',label:'Boss duel',type:'custom',narrow:true,render:obj=>{const s=el('select',{},el('option',{value:'',text:'—'}),el('option',{value:'true',text:'Only boss duels'}),el('option',{value:'false',text:'Never boss duels'}));s.value=obj.boss===undefined?'':String(obj.boss);s.onchange=()=>{if(s.value==='')delete obj.boss;else obj.boss=s.value==='true';changed()};return el('div',{class:'field'},el('label',{text:'Boss duel'}),s)}},
 {key:'relic',label:'Only if the player owns this relic',type:'select',options:relics},
 {key:'chance',label:'Chance (0-1)',type:'number',min:0,max:1,step:0.05},
];
let formOf=null;
export function setForm(f){formOf=f}
const group=(title,make,iconName)=>(obj,rerender,key)=>{const box=el('fieldset',{class:'list group'},el('div',{class:'list-head'},el('strong',{text:title})));obj[key]??={};box.append(formOf(make(obj),obj[key],rerender));return box};
const ifFields={key:'if',label:'Only when',type:'custom',render:(obj,rerender)=>group('Only when (empty: always)',()=>CONDITIONS)(obj,rerender,'if')};

const WHEN=[['run_start','A run starts'],['duel_start','A duel starts'],['duel_won','A duel is won'],['duel_lost','A duel is lost'],['boss_won','A boss is beaten'],['run_won','A run is won'],['run_lost','A run is lost']];
const RULE_LUA=()=>'-- Runs at the start of the duels this rule applies to.\n-- Player 0 is the player, 1 the opponent.\nDuel.Recover(0,500,REASON_EFFECT)\n';
const ruleLuaPath=()=>{let n=1;while(project.text[`rules/rule-${n}.lua`]!=null)n++;return `rules/rule-${n}.lua`};
// A rule's own Python (do.python): apply(run, info) runs at the rule's trigger in the game (mod_hooks.py _code).
const RULE_INFO={run_start:"info: {'when': 'run_start'}",duel_start:"info: 'duel', 'boss', 'opponent', and 'lp', 'enemy_lp', 'hand', 'enemy_hand' (change these)",
 duel_won:"info: 'when', 'duel', 'boss', 'opponent', 'won'",duel_lost:"info: 'when', 'duel', 'boss', 'opponent', 'won'",boss_won:"info: 'when', 'duel', 'boss', 'opponent', 'won'",
 run_won:"info: 'when', 'won', 'profile' (the save: achievements and unlocks read 'mod:<name>' keys)",run_lost:"info: 'when', 'won', 'profile'"};
const RULE_PY_EXAMPLE={run_start:"    run['gold'] += 10  # 10 more coins\n",duel_start:"    info['enemy_lp'] -= 500  # the opponent starts with 500 LP less\n",
 duel_won:"    run['gold'] += 5\n",duel_lost:"    run['lp'] = max(1, run['lp'] - 500)\n",boss_won:"    run['gold'] += 25\n",
 run_won:"    info['profile']['mod:my_wins'] = info['profile'].get('mod:my_wins', 0) + 1\n",run_lost:"    pass\n"};
const rulePy=when=>()=>`# Runs when this rule's trigger happens (after the fields above).\n# run: the run (run['lp'], run['gold'] = coins, run['artifacts'] = relic keys, run['pool'] = card IDs, run['round']...)\n# ${RULE_INFO[when]||'info: what the trigger knows'}\ndef apply(run, info):\n${RULE_PY_EXAMPLE[when]||'    pass\n'}`;
const rulePyPath=()=>{let n=1;while(project.text[`rules/rule-${n}.py`]!=null)n++;return `rules/rule-${n}.py`};
const MENU_JS=()=>`// Runs each time this menu opens. root is the menu's box: add anything to it.\n// Also: close(), actions([...]) (the same actions as buttons), asset(path), toast(text), go(screen).\nexport default function({root, close, toast}) {\n  const button = document.createElement('button');\n  button.textContent = 'Say hello';\n  button.onclick = () => { toast('Hello from my mod!'); close(); };\n  root.append(button);\n}\n`;
// ---- Card lists picked like a deck (card-picker.js) -------------------------------------------------------------------
// A plain list (a new pack's "common"), or a change to a game list: {"+": [...], "-": [...]} (a changed pack) or two keys
// (a shop category's add_cards / remove_cards). The picker shows the result either way.
const listGroup=(label,short,get,set)=>({label,short,ids:()=>get()||[],add:id=>{const l=[...(get()||[])];if(!l.includes(id))l.push(id);set(l)},remove:id=>{const l=(get()||[]).filter(x=>Number(x)!==id);set(l.length?l:undefined)}});
export function diffGroup(label,short,base,get,set){
 base=(base||[]).map(Number);
 const read=()=>{const d=get()||{};return {plus:(d.plus||[]).map(Number),minus:(d.minus||[]).map(Number)}};
 return {label,short,
  ids:()=>{const d=read(),minus=new Set(d.minus);return [...base.filter(i=>!minus.has(i)),...d.plus.filter(i=>!base.includes(i))]},
  add:id=>{const d=read();if(d.minus.includes(id))d.minus=d.minus.filter(x=>x!==id);else if(!base.includes(id)&&!d.plus.includes(id))d.plus.push(id);set(d)},
  remove:id=>{const d=read();if(d.plus.includes(id))d.plus=d.plus.filter(x=>x!==id);else if(base.includes(id)&&!d.minus.includes(id))d.minus.push(id);set(d)}};
}
const packZone=(p,zone,base,label,short)=>Array.isArray(p[zone])||!base?listGroup(label,short,()=>p[zone],v=>{if(v)p[zone]=v;else delete p[zone]}):
 diffGroup(label,short,base[zone],()=>({plus:p[zone]?.['+'],minus:p[zone]?.['-']}),d=>{const v={};if(d.plus.length)v['+']=d.plus;if(d.minus.length)v['-']=d.minus;if(Object.keys(v).length)p[zone]=v;else delete p[zone]});
function packCards(p,base){
 const box=el('div',{class:'field'},el('label',{text:'Cards in the pack'}),
  el('small',{class:'hint',text:base?'The game\'s cards are already in. Tap a card on the left to take it out; add others from All cards.':'At least nine different cards, with Level 1-4 monsters a Duelist can Normal Summon. Rare cards come less often.'}));
 box.append(cardPicker({groups:[packZone(p,'common',base,'Common','C'),packZone(p,'rare',base,'Rare','R')],onChange:()=>changed()}));
 return box;
}
// ---- The game's shop categories (weights.json shop_categories, shop_category_boost; game: shop_rewards.py) --------------
// The category picked after a Duel features its cards in the shop, and its relics come shop_category_boost times as often.
const shopCat=k=>game.shop?.categories.find(c=>c.key===k);
function shopBoost(o){
 const input=el('input',{type:'number',min:'0',step:'0.5',placeholder:String(game.shop?.boost??5)});if(o.shop_category_boost!=null)input.value=o.shop_category_boost;
 input.onchange=()=>{if(input.value==='')delete o.shop_category_boost;else o.shop_category_boost=Math.max(0,Number(input.value));changed()};
 return el('div',{class:'field'},el('label',{text:'After a Duel, the picked category\'s relics come this many times as often'}),input,
  el('small',{class:'hint',text:`Empty: the game's ${game.shop?.boost??5}. 1 turns the boost off.`}));
}
function shopCards(o,k){
 const base=shopCat(k)?.cards;
 if(!base)o.only_cards=true;else delete o.only_cards;
 const group=diffGroup('In this category','',base,()=>({plus:o.add_cards,minus:o.remove_cards}),d=>{if(d.plus.length)o.add_cards=d.plus;else delete o.add_cards;if(d.minus.length)o.remove_cards=d.minus;else delete o.remove_cards});
 return el('div',{class:'field'},el('label',{text:'Cards'}),el('small',{class:'hint',text:base?'Cards the shop can feature for this category. The game\'s are already in: tap one to take it out.':'A new category holds exactly the cards you pick.'}),
  cardPicker({groups:[group],onChange:()=>changed(),empty:'No cards: pick some from All cards.'}));
}
function shopRelics(o,k){
 const base=shopCat(k)?.relics||[];
 return el('div',{class:'field'},el('label',{text:'Relics boosted after a Duel in this category'}),
  relicChips(()=>o.relics||base,next=>{if(JSON.stringify([...next].sort())===JSON.stringify([...base].sort()))delete o.relics;else o.relics=next;delete o.add_relics;delete o.remove_relics;changed()},{label:'Add a relic…'}));
}
function ruleTitle(r){
 const what=r.relic?relicList().find(x=>x.key===r.relic)?.name||r.relic:r.card_category?`Cards: ${categoryOptions(project.files['weights.json']).find(x=>x[0]===r.card_category)?.[1]||r.card_category}`:r.single?`Card ${r.single}`:r.category?`Group ${r.category}`:'Rule';
 const who=r.character!=null?` · ${duelistOptions().find(d=>d[0]===String(r.character))?.[1]||r.character}`:'';
 return `${what}${who} · ×${r.multiplier??1}`;
}
const doFields=when=>[
 ...(when==='run_start'?[amount('lp','Life points'),amount('coins','Coins'),{key:'relics',label:'Relics to start with',type:'strings',list:'dl-relics'},{key:'cards',label:'Cards added to the card pool',type:'ids',list:'dl-cards'}]:[]),
 ...(when==='duel_start'?[amount('lp','Your LP this duel'),amount('enemy_lp','Opponent LP'),amount('hand','Your opening hand'),amount('enemy_hand','Opponent opening hand'),
   {key:'atk',label:'Your monsters gain ATK',type:'number'},{key:'def',label:'Your monsters gain DEF',type:'number'},{key:'enemy_atk',label:'Opponent monsters gain ATK',type:'number'},{key:'enemy_def',label:'Opponent monsters gain DEF',type:'number'},
   {key:'master_rule',label:'Master Rule',type:'select',numeric:true,options:[[1,'Master Rule 1 (the game\'s)'],[2,'Master Rule 2']]},
   {key:'lua',label:'Lua for this rule (code)',type:'code',pathKey:'lua',newPath:ruleLuaPath,template:RULE_LUA,placeholder:'rules/storm.lua',hint:'Runs at the start of each duel this rule applies to. Paste an EDOPro Lua snippet.'}]:[]),
 ...(['duel_won','duel_lost','boss_won'].includes(when)?[amount('coins','Coins'),{key:'heal',label:'Heal LP',type:'number'},amount('lp','Life points')]:[]),
 {key:'count',label:'Add 1 to the counter',type:'text',placeholder:'bosses_beaten',hint:'Achievements and unlocks read it as mod:<name>.'},
 {key:'python',label:when==='duel_start'?'Python for this rule, before the duel (code)':'Python for this rule (code)',type:'code',pathKey:'python',ext:'.py',newPath:rulePyPath,template:rulePy(when),placeholder:'rules/my-rule.py',
  hint:when==='duel_start'?'Runs as the duel is set up (LP, opening hands), before the Lua above runs in the duel. Anything the fields above cannot do.':'Runs at this trigger, after the fields above: anything they cannot do. Players are asked to trust the mod.'},
];
const RULE=[
 {key:'when',label:'When',type:'select',options:WHEN,rerender:true},
 ifFields,
 {key:'do',label:'Do',type:'custom',render:(obj,rerender)=>group('Do',o=>doFields(o.when))(obj,rerender,'do')},
];

// ---- Cards (the Cards tab, card-studio.js) ----------------------------------------------------------------------------
export const cardId=value=>{const v=String(value||'').trim();if(/^\d+$/.test(v))return Number(v);const m=/\((\d+)\)\s*$/.exec(v);if(m)return Number(m[1]);const c=game.cards.find(c=>c[1].toLowerCase()===v.toLowerCase());return c?c[0]:null};
const isMonster=c=>MONSTER_TYPES.includes(c.type);
// A new card's art (cards/art-source/<id>.png or .jpg, kept in the Maker only): the card picture the game shows,
// cards/art/<id>.jpg, is made from it like the game's randomized cards (card-art.js). A changed game card's picture is
// a whole card picture that replaces the official one.
const ART_SOURCE=id=>['png','jpg'].map(x=>`cards/art-source/${id}.${x}`);
export const artSourcePath=id=>ART_SOURCE(id).find(p=>project.assets[p]);
const cardArt=id=>id!=null?({key:'_art',label:'Card picture (the whole card)',type:'asset',kind:'image',own:true,fixed:()=>['jpg','png'].map(x=>`cards/art/${id}.${x}`).find(p=>project.assets[p])||`cards/art/${id}.jpg`,
 suggest:(o,f,ext)=>`cards/art/${id}.${ext==='png'?'png':'jpg'}`,uploaded:(o,path)=>{for(const x of ['jpg','png']){const p=path.replace(/\.(jpg|png)$/,'.'+x);if(p!==path)delete project.assets[p]}},
 hint:'A whole card picture (288 × 420 or larger) that replaces the official one.'})
 :({key:'_art',label:'Card art',type:'asset',kind:'image',own:true,fixed:o=>artSourcePath(o.id)||ART_SOURCE(o.id)[0],
 suggest:(o,f,ext)=>o.id?`cards/art-source/${o.id}.${ext==='png'?'png':'jpg'}`:null,need:'Give the card an ID first.',
 uploaded:(o,path)=>{for(const p of ART_SOURCE(o.id))if(p!==path)delete project.assets[p]},
 hint:'Only the illustration: the card is drawn around it with the game\'s own frames, like its randomized cards. Until then the art box stays empty.'});
export const CARD_FIELDS=({renamed})=>({
 basics:[
  {key:'name',label:'Name',type:'text',placeholder:'Skybound Dragon'},
  {key:'id',label:'Card ID',type:'number',hint:'Your own range: 200,000,000 to 299,999,999.',after:(c,old)=>{if(old&&old!==c.id)renamed(old)}},
  {key:'type',label:'Card type',type:'select',options:CARD_TYPES,rerender:true,after:c=>{
   // A Spell or Trap has no Attribute, Level or stats, and its "race" is its kind; a monster's is its Type.
   if(isMonster(c)){if(!RACES.includes(c.race))c.race='Warrior';c.attribute??='DARK'}
   else{for(const k of ['attribute','level','atk','defense'])delete c[k];if(!(c.type==='Spell Card'?SPELL_KINDS:TRAP_KINDS).includes(c.race))c.race='Normal'}}},
  {key:'race',label:'Type',type:'select',options:RACES,show:isMonster},
  {key:'race',label:'Spell kind',type:'select',options:SPELL_KINDS,show:c=>c.type==='Spell Card'},
  {key:'race',label:'Trap kind',type:'select',options:TRAP_KINDS,show:c=>c.type==='Trap Card'},
  {key:'attribute',label:'Attribute',type:'select',options:ATTRIBUTES,show:isMonster},
  {key:'level',label:'Level',type:'number',min:0,max:12,show:isMonster},
  {key:'atk',label:'ATK',type:'number',step:50,show:isMonster},
  {key:'defense',label:'DEF',type:'number',step:50,show:isMonster},
  cardArt(),
  {key:'desc',label:'Card text',type:'textarea',hint:'Leave it empty when the effect is made of blocks: the game writes the text, in every language.'}],
 where:[
  {key:'packs',label:'In packs',icon:'pack',type:'list',itemLabel:'Pack',addLabel:'Put it in a pack',fields:[{key:'pack',label:'Pack',type:'select',options:packs},{key:'rarity',label:'Rarity',type:'select',options:RARITIES}],title:p=>p.pack?`${p.pack} · ${p.rarity||'Common'}`:'Pack',copy:false},
  {key:'decks',label:'In opponent decks',icon:'deck',type:'list',itemLabel:'Deck',addLabel:'Put it in a deck',fields:[{key:'deck',label:'Deck',type:'select',options:decks},{key:'copies',label:'Copies',type:'number',min:1,max:3},{key:'section',label:'Section',type:'select',options:['main','extra']}],title:d=>d.deck?`${d.deck} × ${d.copies||1}`:'Deck',copy:false}],
});
export const CHANGE_FIELDS=(base,id)=>[
 {key:'name',label:'Name',type:'text',placeholder:base.name||''},
 {key:'atk',label:'ATK (text)',type:'number',placeholder:base.atk??'',show:()=>MONSTER_TYPES.includes(base.type)},
 {key:'defense',label:'DEF (text)',type:'number',placeholder:base.defense??'',show:()=>MONSTER_TYPES.includes(base.type)},
 cardArt(id),
 {key:'desc',label:'Text',type:'textarea',rows:4,placeholder:base.desc||''},
 {key:'data',label:'What duels use (EDOPro data)',type:'json',hint:'Change it with the text and stats, e.g. {"attack": 500, "defense": 400, "level": 4}.'}];
export function nextCardId(){const used=new Set((mine('cards/cards.json').add||[]).map(c=>Number(c.id)));let id=200000001;while(used.has(id))id++;return id}

// ---- Relics -----------------------------------------------------------------------------------------------------------
const signatures=(key='cards',label='Signature cards')=>({key,label,type:'custom',render:o=>el('div',{class:'field wide'},el('label',{text:label}),
 namePicker(()=>o[key],v=>{if(v.length)o[key]=v;else delete o[key];changed()},{label}))});
const RELIC_LUA=key=>`-- Runs in every duel while the player owns the relic ${key} (the player is 0).\n-- Example: the player gains 300 LP at the start of the duel.\nDuel.Recover(0,300,REASON_EFFECT)\n`;
const relicArt={key:'art',label:'Picture (square)',type:'asset',kind:'image',own:true,square:true,toPath:v=>/\.(png|jpe?g|webp|gif)$/i.test(v)?`assets/relics/${v}`:null,toValue:p=>p.replace(/^assets\/relics\//,''),
 suggest:(r,f,ext)=>r.key?`assets/relics/${r.key}.${ext}`:null,need:'Give the relic a key first.',placeholder:'storm-charm.png, or a card\'s name',list:'dl-card-names',
 hint:'Upload a picture (assets/relics/), or write a card\'s name to use that card\'s art.'};
const relicFields=[
 {key:'name',label:'Name',type:'text',placeholder:'Storm Charm'},
 {key:'key',label:'Key',type:'text',placeholder:'storm_charm',hint:'2-40 lowercase letters, digits or _.',after:(r,old)=>{if(!old||old===r.key)return;
  for(const x of ['png','jpg','jpeg','webp','gif'])if(r.art===`${old}.${x}`){moveAsset(`assets/relics/${old}.${x}`,`assets/relics/${r.key}.${x}`);r.art=`${r.key}.${x}`}
  if(project.text[`relics/${old}.lua`]!=null){project.text[`relics/${r.key}.lua`]=project.text[`relics/${old}.lua`];delete project.text[`relics/${old}.lua`]}changed()}},
 {key:'price',label:'Price',type:'number',min:0},
 {key:'tag',label:'Group',type:'select',options:TAGS},
 relicArt,
 {type:'section',label:'Effect',icon:'event'},
 {key:'_blocks',type:'custom',render:(relic,rerender)=>el('div',{class:'field'},
  el('p',{class:'effect-preview'+(relic.blocks?.length?'':' empty'),text:relic.blocks?.length?relicBlockText(relic.blocks):'No block effect yet. Build one from "when", "if" and "do" blocks, or pick an effect kind below.'}),
  el('div',{class:'row wrap'},el('button',{type:'button',class:'primary',text:relic.blocks?.length?'Edit the blocks…':'Build the effect from blocks…',onclick:()=>openBlocks('relic',relic,blocks=>{if(blocks.length){relic.blocks=blocks;delete relic.effect;delete relic.amount;delete relic.filter}else delete relic.blocks;changed();rerender()})}),el('button',{type:'button',title:'Opens the game in a duel set up for this test',onclick:()=>testDuelFor({relic:relic.key})},icon('play'),el('span',{text:'Test in a duel…'}))))},
 {key:'effect',label:'Or an effect kind (no code)',type:'select',options:relicEffects,show:r=>!r.blocks?.length},
 {key:'amount',label:'Amount',type:'number',show:r=>!r.blocks?.length&&!!r.effect},{key:'filter',label:'Only for (Type or Attribute)',type:'text',list:'dl-filters',show:r=>!r.blocks?.length&&!!r.effect},
 {key:'_lua',label:'Or a Lua script (code)',type:'code',path:r=>r.key?`relics/${r.key}.lua`:null,template:r=>RELIC_LUA(r.key),need:'Give the relic a key first.',hint:'Runs in every duel while the player owns the relic.'},
 {key:'description',label:'Text (empty: written from the blocks or effect)',type:'textarea'}];

// ---- Duelists ---------------------------------------------------------------------------------------------------------
function LOADOUT(){return [{key:'name',label:'Name',type:'text'},{key:'starting_relic',label:'Starting relic',type:'select',options:relics},{key:'supporting_packs',label:'Supporting packs (2)',type:'strings',list:'dl-packs'},signatures(),{key:'unlock_level',label:'Unlocks at Challenge Level (0 = open)',type:'number',min:0,max:6},
 {key:'background',label:'Background',type:'asset',kind:'image',...underAssets,placeholder:'backgrounds/storm.jpg',suggest:(o,f)=>`assets/backgrounds/${f.name}`}]}
const duelistFields=[
 {key:'name',label:'Name',type:'text'},{key:'key',label:'Key (how mods name it)',type:'text',placeholder:'aria'},
 {key:'sprite',label:'Portrait',type:'asset',kind:'image',own:true,...underAssets,placeholder:'characters/aria.png',suggest:(c,f,ext)=>c.key?`assets/characters/${c.key}.${ext}`:null,need:'Give the duelist a key first.'},
 {key:'background',label:'Background',type:'asset',kind:'image',own:true,...underAssets,placeholder:'characters/aria-background.jpg',suggest:(c,f,ext)=>c.key?`assets/characters/${c.key}-background.${ext}`:null,need:'Give the duelist a key first.'},
 {key:'race',label:'Type',type:'select',options:RACES},{key:'attribute',label:'Attribute',type:'select',options:ATTRIBUTES},
 {key:'theme',label:'Theme',type:'text'},{key:'bonus',label:'Description',type:'text'},
 {type:'section',label:'Main loadout',icon:'pack'},
 {key:'loadout_name',label:'Name',type:'text'},
 {key:'pack',label:'Character pack',type:'select',options:packs},
 {key:'starting_packs',label:'Starting packs (4 IDs)',type:'strings',list:'dl-packs'},
 {key:'starting_relic',label:'Starting relic',type:'select',options:()=>[['random','A random relic'],['none','No relic'],...relics()]},
 signatures(),
 {key:'loadouts',label:'Loadouts 2 and 3',icon:'pack',type:'list',itemLabel:'Loadout',addLabel:'Add a loadout',fields:LOADOUT(),title:l=>l.name||'Loadout',thumb:l=>l.background?thumbOf('assets/'+l.background):null},
 {type:'section',label:'Unlock',icon:'level'},
 {key:'unlock',label:'Unlock rule (empty: unlocked from the start)',type:'json',placeholder:'{"metric": "won_as:0", "target": 1, "description": "Win a run with Yami Yugi"}'}];

// A game duelist's loadouts, picked by name (characters.json change.<id>.loadouts.<n>; game: mod_hooks._change_loadout).
const shownLoadout=new WeakMap();
function changedLoadouts(c,key,rerender){
 const info=game.characters.find(x=>String(x.id)===key)?.loadoutInfo||[],names=loadoutOptions(key);
 const v=shownLoadout.get(c)??Number(Object.keys(c.loadouts||{})[0]??0),base=info[v]||{};
 const which=el('select',{'aria-label':'Loadout'},...names.map(([i,n])=>el('option',{value:String(i),text:n+(c.loadouts?.[i]?' (changed)':'')})));which.value=String(v);
 which.onchange=()=>{shownLoadout.set(c,Number(which.value));rerender()};
 const row=c.loadouts?.[v]||{},ensure=()=>((c.loadouts??={})[v]??={}),tidy=()=>{if(c.loadouts?.[v]&&!Object.keys(c.loadouts[v]).length)delete c.loadouts[v];if(c.loadouts&&!Object.keys(c.loadouts).length)delete c.loadouts;changed()};
 const set=(k,val)=>{if(val===undefined||val===''||(Array.isArray(val)&&!val.length))delete ensure()[k];else ensure()[k]=val;tidy()};
 const name=el('input',{type:'text',placeholder:base.name||'',value:row.name||''});name.onchange=()=>set('name',name.value.trim()||undefined);
 const relic=el('select',{},el('option',{value:'',text:`Game's: ${relicList().find(r=>r.key===base.starting_relic)?.name||base.starting_relic||'—'}`}),
  el('option',{value:'random',text:'A random relic'}),el('option',{value:'none',text:'No relic'}),...relicList().map(r=>el('option',{value:r.key,text:r.name})));
 relic.value=row.starting_relic||'';relic.onchange=()=>set('starting_relic',relic.value||undefined);
 const packSelect=i=>{const s=el('select',{},el('option',{value:'',text:`Game's: ${(base.starting_packs||[])[i+2]||'—'}`}),...packs().map(([id,l])=>el('option',{value:id,text:l})));s.value=row.supporting_packs?.[i]||'';
  s.onchange=()=>{const cur=[...(row.supporting_packs||(base.starting_packs||[]).slice(2,4))];cur[i]=s.value||(base.starting_packs||[])[i+2];set('supporting_packs',cur.every((p,j)=>p===(base.starting_packs||[])[j+2])?undefined:cur)};return s};
 const cards=row.cards||base.cards||[];
 return el('fieldset',{class:'list group'},el('div',{class:'list-head'},el('strong',{text:'Loadout'}),which),
  el('div',{class:'form'},el('div',{class:'field'},el('label',{text:'Name'}),name),el('div',{class:'field'},el('label',{text:'Starting relic'}),relic),
   el('div',{class:'field'},el('label',{text:'Supporting pack 1'}),packSelect(0)),el('div',{class:'field'},el('label',{text:'Supporting pack 2'}),packSelect(1)),
   el('div',{class:'field wide'},el('label',{text:'Signature cards'}),el('small',{class:'hint',text:row.cards?'Changed from the game\'s.':'The game\'s signature cards: change them to make the list this mod\'s.'}),
    namePicker(()=>cards,list=>{set('cards',JSON.stringify(list)===JSON.stringify(base.cards||[])?undefined:list);rerender()})),
   c.loadouts?.[v]?el('div',{class:'row wide'},el('button',{type:'button',onclick:()=>{delete c.loadouts[v];tidy();rerender()}},icon('undo'),el('span',{text:'Back to the game\'s loadout'}))):null));
}

// ---- Challenge Levels ----------------------------------------------------------------------------------------------------
// The game's levels 0-6 to change, then new levels after the last one (user 2026-12-07: levels past 6). The game adds the
// new ones in order; a skipped number becomes a level with no new modifiers.
function levelOptions(){
 const mine=Object.keys(project.files['challenges.json']?.levels||{}).map(Number).filter(Number.isInteger),top=Math.max(game.levels.length-1,...mine);
 return [...game.levels.map((t,i)=>[String(i),`Level ${i}: ${t}`]),...Array.from({length:top-game.levels.length+2},(_,i)=>{const n=game.levels.length+i;return [String(n),`Level ${n} (new)`]})];
}
const levelBlocks=(key,label,hint)=>({key,type:'custom',render:(spec,rerender)=>{
 const owner={name:label,blocks:spec[key]||[]};
 return el('div',{class:'field wide'},el('label',{text:label}),
  el('p',{class:'effect-preview'+(spec[key]?.length?'':' empty'),text:spec[key]?.length?relicBlockText(spec[key]):'None yet.'}),
  el('div',{class:'row wrap'},el('button',{type:'button',class:spec[key]?.length?'':'primary',text:spec[key]?.length?'Edit the blocks…':'Build from blocks…',
   onclick:()=>openBlocks('relic',owner,blocks=>{if(blocks.length)spec[key]=blocks;else delete spec[key];changed();rerender()})})),
  el('small',{class:'hint',text:hint}))}});

// ---- Opponents and decks ------------------------------------------------------------------------------------------------
// A mod deck is a .ydk file at decks/<name>.ydk (project.text); opponents name decks by that name or a game deck's.
const DECK_RX=/^decks\/(.+)\.ydk$/;
export const modDecks=()=>Object.keys(project.text).map(p=>DECK_RX.exec(p)?.[1]).filter(Boolean).sort();
const deckOptions=()=>[...modDecks().map(d=>[d,`${d} (this mod)`]),...game.decks.map(d=>[d,d])];
const tierDecks={key:'opponent',label:'Decks',type:'custom',render:c=>{
 const box=el('div',{class:'field'},el('label',{text:'Deck for each tier (1, 2 and 3)'}));
 const sels=[0,1,2].map(i=>{const s=el('select',{'aria-label':`Tier ${i+1} deck`},el('option',{value:'',text:`Tier ${i+1}: —`}),...deckOptions().map(([v,l])=>el('option',{value:v,text:`Tier ${i+1}: ${l}`})));s.value=c.opponent?.decks?.[i]||'';
  s.onchange=()=>{const d=sels.map(x=>x.value);if(d.every(x=>!x))delete c.opponent;else c.opponent={...(c.opponent||{}),decks:d};changed()};return s});
 box.append(el('div',{class:'row wrap'},...sels),el('small',{class:'hint',text:'Make decks of your own below, or pick a game deck.'}));return box}};
const opponentFields=[
 {key:'name',label:'Name',type:'text'},{key:'key',label:'Key (how mods name it)',type:'text',placeholder:'storm_mage'},
 {key:'sprite',label:'Portrait',type:'asset',kind:'image',own:true,...underAssets,placeholder:'characters/storm-mage.png',suggest:(c,f,ext)=>c.key?`assets/characters/${c.key}.${ext}`:null,need:'Give the opponent a key first.'},
 {key:'race',label:'Type',type:'select',options:RACES},{key:'attribute',label:'Attribute',type:'select',options:ATTRIBUTES},
 tierDecks];
function parseYdk(text){const out={main:[],extra:[],side:[]};let part='main';for(const raw of String(text||'').split(/\r?\n/)){const l=raw.trim();if(l==='#main')part='main';else if(l==='#extra')part='extra';else if(l==='!side')part='side';else if(/^\d+$/.test(l))out[part].push(Number(l))}return out}
// A card list as the game's deck editor exports it ("MAIN DECK (40)", "3x Dark Magician [46986414]", ... "CHANGES"), or
// any list of "3x Name", "3 Name" or "Name [id]" lines. Lines without a count or an ID (titles, notes) are skipped.
function parseCardList(text){
 const out={main:[],extra:[],side:[]},missing=[];let part='main';
 const byName=new Map(game.cards.map(c=>[String(c[1]).toLowerCase(),c[0]]));
 for(const c of project.files['cards/cards.json']?.add||[])if(c.name&&c.id)byName.set(String(c.name).toLowerCase(),Number(c.id));
 for(const raw of String(text||'').split(/\r?\n/)){
  const l=raw.trim();if(!l)continue;
  if(/^changes\b/i.test(l))break;
  if(/^#?\s*main\b/i.test(l)){part='main';continue}if(/^#?\s*extra\b/i.test(l)){part='extra';continue}if(/^[!#]?\s*side\b/i.test(l)){part='side';continue}
  if(/^\d{3,}$/.test(l)){out[part].push(Number(l));continue}
  const m=/^(?:(\d+)\s*x?\s+)?(.+?)(?:\s*\[(\d+)\])?$/i.exec(l);if(!m||(!m[1]&&!m[3]))continue;
  const id=m[3]?Number(m[3]):byName.get(m[2].trim().toLowerCase());
  if(!id){missing.push(m[2].trim());continue}
  out[part].push(...Array(Math.max(1,Math.min(3,Number(m[1])||1))).fill(id));
 }
 return {deck:out,missing};
}
function writeYdk(d){return ['#created by YGO Mod Maker','#main',...d.main,'#extra',...d.extra,'!side',...d.side].join('\n')+'\n'}
const cardLabel=id=>{const g=game.cards.find(c=>c[0]===id),m=(project.files['cards/cards.json']?.add||[]).find(c=>Number(c.id)===id);return `${g?.[1]||m?.name||'Card'} (${id})`};
function deckEditor(name,rerender){
 const path=`decks/${name}.ydk`,deck=parseYdk(project.text[path]);
 const save=()=>{project.text[path]=writeYdk(deck);changed()};
 const part=(key,title)=>{
  const counts=new Map();for(const id of deck[key])counts.set(id,(counts.get(id)||0)+1);
  const box=el('div',{class:'deck-part'},el('div',{class:'list-head'},el('strong',{text:title}),el('span',{class:'count',text:String(deck[key].length)})));
  for(const [id,n] of counts){
   const card=el('input',{type:'text',list:'dl-cards',value:cardLabel(id),'aria-label':'Card'}),copies=el('input',{type:'number',min:1,max:3,value:n,'aria-label':'Copies'});
   card.onchange=()=>{const next=cardId(card.value);if(!next){card.value=cardLabel(id);return}deck[key]=deck[key].map(x=>x===id?next:x);save();rerender()};
   copies.onchange=()=>{const k=Math.max(1,Math.min(3,Number(copies.value)||1));deck[key]=deck[key].filter(x=>x!==id);const at=deck[key].length;deck[key].push(...Array(k).fill(id));save();rerender()};
   box.append(el('div',{class:'deck-row'},card,copies,el('button',{type:'button',class:'danger',title:'Take it out',onclick:()=>{deck[key]=deck[key].filter(x=>x!==id);save();rerender()}},'✕')));
  }
  const pick=el('input',{type:'text',list:'dl-cards',placeholder:'Add a card: name or ID','aria-label':'Add a card'});
  const add=()=>{const id=cardId(pick.value);if(!id)return;deck[key].push(id);save();rerender()};pick.onkeydown=e=>{if(e.key==='Enter')add()};pick.onchange=add;
  box.append(pick);return box};
 const nameInput=el('input',{type:'text',value:name,'aria-label':'Deck name'});
 nameInput.onchange=()=>{const next=nameInput.value.trim().replace(/[^\w .-]/g,'');if(!next||next===name||project.text[`decks/${next}.ydk`]!=null){nameInput.value=name;return}
  project.text[`decks/${next}.ydk`]=project.text[path];delete project.text[path];
  for(const c of project.files['characters.json']?.add||[])if(c.opponent?.decks)c.opponent.decks=c.opponent.decks.map(d=>d===name?next:d);changed();rerender()};
 const users=(project.files['characters.json']?.add||[]).filter(c=>c.opponent?.decks?.includes(name)).map(c=>c.name||c.key);
 const main=deck.main.length,ok=main>=40&&main<=60;
 return el('details',{class:'item',open:true},el('summary',{},el('span',{class:'item-title',text:`${name} · main ${main}${deck.extra.length?' · extra '+deck.extra.length:''}`}),el('span',{class:ok?'chip chip-on':'chip chip-code',text:ok?'40-60 cards':'needs 40-60 main cards'}),
  el('span',{class:'item-tools'},el('button',{type:'button',class:'icon-button danger',title:'Delete the deck',onclick:e=>{e.preventDefault();const old=project.text[path];delete project.text[path];changed();rerender();toast?.(`Deleted ${name}.`,{action:{label:'Undo',run:()=>{project.text[path]=old;changed();rerender()}}})}},'✕'))),
  el('div',{class:'form'},el('div',{class:'field'},el('label',{text:'Deck name'}),nameInput,el('small',{class:'hint',text:users.length?'Used by: '+users.join(', '):'Not used by an opponent yet.'})),
   el('div',{class:'wide deck-parts'},part('main','Main deck'),part('extra','Extra deck'))));
}
let toast=null;export function setDeckToast(fn){toast=fn}
const decksField={key:'_decks',type:'custom',render:(obj,rerender)=>{
 const box=el('fieldset',{class:'list'},el('div',{class:'list-head'},el('strong',{text:'Decks of this mod'}),el('span',{class:'count',text:String(modDecks().length||'')})));
 for(const d of modDecks())box.append(deckEditor(d,rerender));
 // .ydk uploads (user 2026-12-07): EDOPro / YGOPro deck files, several at once, or dropped on this box.
 const upload=async files=>{
  const added=[];
  for(const f of files){
   if(/\.ydk$/i.test(f.name)){const name=addDeck(f.name.replace(/\.ydk$/i,''),parseYdk(await f.text()),f.name);if(name)added.push(name);continue}
   if(/\.txt$/i.test(f.name)){const {deck,missing}=parseCardList(await f.text());const name=addDeck(f.name.replace(/\.txt$/i,''),deck,f.name,missing);if(name)added.push(name);continue}
   toast?.(`${f.name} is not a .ydk deck file or a card list (.txt).`,{level:'error'});
  }
  done(added);
 };
 const known=()=>new Set([...game.cards.map(c=>c[0]),...(project.files['cards/cards.json']?.add||[]).map(c=>Number(c.id))]);
 const addDeck=(stemRaw,deck,source,missing=[])=>{
  if(!deck.main.length&&!deck.extra.length){toast?.(`${source} holds no cards the Maker knows.`,{level:'error'});return null}
  const stem=String(stemRaw).replace(/[^\w .-]/g,'').trim()||'deck';let name=stem,n=2;while(project.text[`decks/${name}.ydk`]!=null)name=`${stem}-${n++}`;
  project.text[`decks/${name}.ydk`]=writeYdk(deck);
  const have=known(),unknown=[...new Set([...deck.main,...deck.extra])].filter(id=>!have.has(id)).map(String).concat(missing);
  if(unknown.length)toast?.(`${name}: ${unknown.length} card${unknown.length===1?' was':'s were'} not found (${unknown.slice(0,5).join(', ')}${unknown.length>5?'…':''}): fix or remove ${unknown.length===1?'it':'them'}.`,{level:'warning',seconds:9});
  return name;
 };
 const done=added=>{if(added.length){changed();rerender();toast?.(`Added ${added.length===1?'the deck '+added[0]:added.length+' decks'}. Pick ${added.length===1?'it':'them'} in an opponent's Decks above.`,{level:'ok'})}};
 // A pasted card list (user 2026-12-07): the list the game's deck editor exports, or any "3x Card name" list.
 const pasteName=el('input',{type:'text',placeholder:'Deck name','aria-label':'Deck name'}),pasteText=el('textarea',{rows:8,placeholder:'MAIN DECK (40)\n3x Dark Magician [46986414]\n2x Mystical Elf\n…\nEXTRA DECK (1)\n1x Dark Paladin','aria-label':'Card list'});
 const paste=el('div',{class:'deck-paste',hidden:true},pasteName,pasteText,el('div',{class:'row'},
  el('button',{type:'button',class:'primary',onclick:()=>{const {deck,missing}=parseCardList(pasteText.value);const name=addDeck(pasteName.value.trim()||'pasted-deck',deck,'The list',missing);if(name){pasteText.value='';pasteName.value='';paste.hidden=true;done([name])}}},icon('plus'),el('span',{text:'Add the deck'})),
  el('button',{type:'button',onclick:()=>{paste.hidden=true}},el('span',{text:'Cancel'}))));
 const pick=el('input',{type:'file',accept:'.ydk,.txt',multiple:true,hidden:true});pick.onchange=()=>{upload([...pick.files]);pick.value=''};
 box.addEventListener('dragover',e=>{if([...e.dataTransfer.items].some(i=>i.kind==='file')){e.preventDefault();box.classList.add('drop')}});
 box.addEventListener('dragleave',()=>box.classList.remove('drop'));
 box.addEventListener('drop',e=>{e.preventDefault();box.classList.remove('drop');upload([...e.dataTransfer.files])});
 box.append(el('div',{class:'row'},
  el('button',{type:'button',class:'add',onclick:()=>pick.click()},icon('upload'),el('span',{text:'Upload .ydk files…'})),
  el('button',{type:'button',class:'add',onclick:()=>{paste.hidden=false;pasteText.focus()}},icon('paste'),el('span',{text:'Paste a card list…'})),pick),
  paste,
  el('small',{class:'hint',text:'Decks from EDOPro or YGOPro (.ydk), or the card list the game\'s deck editor exports ("3x Card name [ID]"). You can also drop .ydk and .txt files here.'}));
 return box}};
const playableAsOpponents={key:'_asOpp',type:'custom',render:(obj,rerender)=>{
 const mine=(obj.add||[]).filter(c=>c.playable!==false);
 const box=el('fieldset',{class:'list'},el('div',{class:'list-head'},el('strong',{text:'Your playable duelists as opponents too'})));
 if(!mine.length)box.append(el('p',{class:'muted',text:'No playable duelists in this mod.'}));
 for(const c of mine)box.append(el('div',{class:'item'},el('strong',{text:c.name||c.key||'Duelist'}),formOf([tierDecks],c,rerender)));
 return box}};

// ---- Mod code ---------------------------------------------------------------------------------------------------------
export const TEMPLATES={'code/main.js':"export default function start(api) {\n  api.on('ready', () => api.showText(`${api.mod.name} is on`, 3));\n}\n",'code/python/hooks.py':'def on_content_loaded(content):\n    pass\n','ui/style.css':'/* Styles added to every screen */\n.title-version { color: #bcdff6; }\n','code/lua/global.lua':'-- Runs in every duel.\n'};
const fixedCode=(path,label,hint)=>({key:'_'+path,label,type:'code',path:()=>path,template:()=>TEMPLATES[path]||'',hint});

// ---- The pages, in groups -----------------------------------------------------------------------------------------------
export const EDITORS=[
 {id:'mod',title:'Mod info',icon:'info',file:'mod.json',fields:[
  {key:'name',label:'Name',type:'text'},{key:'version',label:'Version',type:'text',placeholder:'1.0.0'},
  {key:'id',label:'Mod ID',type:'text',hint:'2-40 lowercase letters, digits, - or _. The same ID replaces an installed mod (an update).'},{key:'author',label:'Author',type:'text'},
  {key:'icon',label:'Icon',type:'asset',kind:'image',own:true,noText:true,square:256,maxBytes:1048576,suggest:(m,f,ext)=>`icon.${ext}`,hint:'Shown on the left of the mod in the game\'s Mod Manager. Square, 256 × 256 is plenty, up to 1 MB.'},
  {key:'description',label:'Description',type:'textarea'},
  {type:'section',label:'Saves and other mods',icon:'save'},
  {key:'separateSave',label:'Use its own save (the normal save is not touched while it is on)',type:'bool',wide:true},
  {key:'requires',label:'Needs these mods on (IDs)',type:'strings'},{key:'loadAfter',label:'Loads after these mods (IDs)',type:'strings'},
  {type:'section',label:'Code for the whole mod (optional)',icon:'code'},
  fixedCode('code/main.js','JavaScript: runs when the game starts','Can show texts, play sounds and react to events (MODDING.md, "Code").'),
  fixedCode('code/python/hooks.py','Python: changes the run data','Hooks into the campaign (cards, relics, rewards).'),
  fixedCode('code/lua/global.lua','Lua: runs in every duel','EDOPro Lua, loaded at the start of every duel.')]},
 {id:'cards',title:'Cards',icon:'card',file:'cards/cards.json',studio:true},
 {id:'packs',title:'Packs',icon:'pack',file:'packs.json',fields:[
  {key:'add',label:'New packs',icon:'pack',type:'list',itemLabel:'Pack',addLabel:'Add a pack',thumb:p=>p.id?thumbOf(`assets/packs/${p.id}.jpg`):null,itemIcon:'pack',fields:[
   {key:'name',label:'Name',type:'text'},{key:'id',label:'Pack ID',type:'text',placeholder:'MOD-SKY',after:(p,old)=>{if(old&&old!==p.id){moveAsset(`assets/packs/${old}.jpg`,`assets/packs/${p.id}.jpg`);changed()}}},
   {key:'_pic',label:'Pack picture',type:'asset',kind:'image',own:true,fixed:p=>`assets/packs/${p.id||'?'}.jpg`,suggest:p=>p.id?`assets/packs/${p.id}.jpg`:null,need:'Give the pack an ID first.'},
   {key:'shop_chance',label:'Shop chance (0-1)',type:'number',min:0,max:1,step:0.05},
   {key:'_cards',label:'Cards',type:'custom',render:p=>packCards(p,null)},
   {key:'draft_only',label:'Character pack only (not in the shop)',type:'bool',rerender:true},
   {key:'reward_pack',label:'Pack the shop gives instead',type:'select',options:packs,show:p=>p.draft_only},
   {key:'starting',label:'Duelists who start with it',type:'list',itemLabel:'Duelist',copy:false,fields:[{key:'character',label:'Duelist',type:'select',numeric:true,options:()=>game.characters.map(c=>[c.id,c.name])},{key:'loadout',label:'Loadout',type:'select',numeric:true,options:[[0,'1 (main)'],[1,'2']]},{key:'copies',label:'Copies',type:'number',min:1,max:4}]}],
   title:p=>`${p.name||'New pack'} · ${p.id||'no ID'}`},
  {key:'change',label:'Changed game packs',icon:'rule',type:'map',keyLabel:'Pack',keyOptions:()=>game.packs.map(p=>[p.id,`${p.name} (${p.id})`]),addLabel:'Change a game pack',title:()=>'',fields:k=>[
   {key:'name',label:'Name',type:'text',placeholder:game.packs.find(p=>p.id===k)?.name||''},{key:'shop_chance',label:'Shop chance',type:'number',step:0.05},
   {key:'_cards',label:'Cards',type:'custom',render:p=>packCards(p,game.packs.find(x=>x.id===k))}]}]},
 {id:'duelists',title:'Playable duelists',icon:'duelist',file:'characters.json',fields:[
  {key:'add',label:'New playable duelists',icon:'duelist',type:'list',itemLabel:'Duelist',addLabel:'Add a playable duelist',itemIcon:'duelist',filter:c=>c.playable!==false,empty:'No playable duelists yet. Opponents are on "Opponents & decks".',thumb:c=>c.sprite?thumbOf('assets/'+c.sprite):null,fields:duelistFields,title:c=>`${c.name||'New duelist'} · ${c.key||'no key'}`},
  {key:'change',label:'Changed game duelists',icon:'rule',type:'map',keyLabel:'Duelist',keyOptions:()=>game.characters.map(c=>[String(c.id),c.name]),addLabel:'Change a game duelist',title:()=>'',fields:key=>[
   {key:'name',label:'Name',type:'text',placeholder:game.characters.find(c=>String(c.id)===key)?.name||''},
   {key:'sprite',label:'Portrait',type:'asset',kind:'image',own:true,...underAssets,suggest:(c,f,ext)=>`assets/characters/duelist-${key}.${ext}`},
   {key:'_loadouts',label:'Loadouts',type:'custom',render:(c,rerender)=>changedLoadouts(c,key,rerender)}]},
  {key:'loadouts',label:'Loadouts 3 and 4 for game duelists',type:'custom',render:(obj,rerender)=>{
   obj.loadouts??={};const box=el('fieldset',{class:'list'},el('div',{class:'list-head'},el('strong',{text:'Loadouts 3 and 4 for game duelists'})));
   for(const key of Object.keys(obj.loadouts).filter(k=>!k.startsWith('_')))box.append(formOf([{key,label:`${game.characters.find(c=>String(c.id)===key)?.name||'Duelist '+key}`,type:'list',itemLabel:'Loadout',addLabel:'Add a loadout',fields:LOADOUT(),title:l=>l.name||'Loadout'}],obj.loadouts,rerender));
   const who=el('select',{'aria-label':'Duelist'},...characters().map(([v,l])=>el('option',{value:v,text:l})));
   box.append(el('div',{class:'row'},who,el('button',{type:'button',class:'add',text:'+ Add loadouts for this duelist',onclick:()=>{obj.loadouts[who.value]??=[{name:'New loadout',unlock_level:2}];changed();rerender()}})));
   return box}},
  {key:'roster',label:'Roster',type:'custom',render:(obj,rerender)=>group('Character screen',()=>[{key:'order',label:'Show first (IDs or keys)',type:'strings'},{key:'hide',label:'Hide (IDs)',type:'ids'}])(obj,rerender,'roster')}]},
 {id:'opponents',title:'Opponents & decks',icon:'boss',file:'characters.json',fields:[
  {key:'add',label:'New opponents',icon:'boss',type:'list',itemLabel:'Opponent',addLabel:'Add an opponent',itemIcon:'boss',filter:c=>c.playable===false,make:()=>({playable:false}),empty:'No opponents yet.',thumb:c=>c.sprite?thumbOf('assets/'+c.sprite):null,fields:opponentFields,title:c=>`${c.name||'New opponent'} · ${c.key||'no key'}`},
  decksField,playableAsOpponents]},
 {id:'relics',title:'Relics',icon:'relic',file:'relics.json',fields:[
  {key:'add',label:'New relics',icon:'relic',type:'list',itemLabel:'Relic',addLabel:'Add a relic',itemIcon:'relic',thumb:r=>r.art?thumbOf(`assets/relics/${r.art}`):null,fields:relicFields,title:r=>`${r.name||'New relic'} · ${r.key||'no key'}`,
   copy:r=>{const c=structuredClone(r);c.key=(r.key||'relic')+'_copy';c.name=(r.name||'Relic')+' (copy)';delete c.art;return c}},
  {key:'change',label:'Changed game relics',icon:'rule',type:'map',keyLabel:'Relic',keyOptions:()=>relicList().filter(r=>!r.mod).map(r=>[r.key,r.name]),addLabel:'Change a game relic',title:()=>'',fields:k=>[
   {key:'name',label:'Name',type:'text',placeholder:game.relics.find(r=>r.key===k)?.name||''},{key:'price',label:'Price',type:'number',placeholder:String(game.relics.find(r=>r.key===k)?.price??'')},
   {key:'amount',label:'Amount',type:'number'},{key:'description',label:'Text',type:'textarea',placeholder:game.relics.find(r=>r.key===k)?.description||''},
   {type:'section',label:'Code',icon:'code'},
   {key:'_blocks',type:'custom',render:(relic,rerender)=>el('div',{class:'field'},
    el('p',{class:'effect-preview'+(relic.blocks?.length?'':' empty'),text:relic.blocks?.length?relicBlockText(relic.blocks):'No added blocks. Blocks run in duels while the player owns the relic, beside its own effect.'}),
    el('div',{class:'row wrap'},el('button',{type:'button',class:'primary',text:relic.blocks?.length?'Edit the blocks…':'Add an effect from blocks…',onclick:()=>openBlocks('relic',relic,blocks=>{if(blocks.length)relic.blocks=blocks;else delete relic.blocks;changed();rerender()})}),el('button',{type:'button',title:'Opens the game in a duel set up for this test',onclick:()=>testDuelFor({relic:k})},icon('play'),el('span',{text:'Test in a duel…'}))))},
   {key:'_lua',label:'Lua script (code)',type:'code',path:()=>`relics/${k}.lua`,template:()=>`-- Runs in every duel while the player owns ${game.relics.find(r=>r.key===k)?.name||k} (the player is 0),\n-- beside the relic's own effect (or instead of it, with the box below).\n`,hint:'Players are asked to trust the mod.'},
   {key:'replace',label:'The code and blocks replace the relic\'s own effect',type:'bool',wide:true,hint:'Off: they run beside it. Some relics also act outside duels (shop, rewards); those parts stay.'}]},
  {key:'remove',label:'Never offered',type:'custom',render:o=>el('div',{class:'field wide'},el('label',{text:'Never offered'}),relicChips(()=>o.remove||[],l=>{if(l.length)o.remove=l;else delete o.remove;changed()},{label:'Never offer a relic…'}))}]},
 {id:'weights',title:'New weights',icon:'odds',file:'weights.json',fields:[
  {key:'_cats',type:'custom',render:o=>weightsSections.categoriesField(o)},
  {key:'_relics',type:'custom',render:o=>weightsSections.relicsField(o)},
  {key:'_loadouts',type:'custom',render:o=>weightsSections.loadoutsField(o)},
  {key:'_cards',type:'custom',render:o=>weightsSections.cardWeightsField(o)},
  {type:'section',label:'The game\'s shop categories',icon:'pack'},
  {key:'_boost',label:'Category relic boost',type:'custom',render:shopBoost},
  {key:'shop_categories',label:'Shop categories',icon:'pack',type:'map',keyLabel:'Category (a game one, or a new name)',keyList:'dl-shop',newKey:'Warrior',addLabel:'Change or add a shop category',
   title:k=>shopCat(k)?shopCat(k).name:'New category',fields:k=>[
   {key:'name',label:'Name',type:'text',placeholder:shopCat(k)?.name||'My category'},
   {key:'_cards',label:'Cards',type:'custom',render:o=>shopCards(o,k)},
   {key:'_relics',label:'Relics',type:'custom',render:o=>shopRelics(o,k)}]},
  {type:'section',label:'Rules for duelists, loadouts and cards',icon:'rule'},
  {key:'rules',label:'Rules',type:'list',itemLabel:'Rule',addLabel:'Add a rule',title:ruleTitle,fields:[
   {key:'relic',label:'Relic',type:'select',empty:'—',options:()=>relicList().map(r=>[r.key,r.name])},
   {key:'card_category',label:'or shop cards of a category',type:'select',empty:'—',options:()=>categoryOptions(project.files['weights.json'])},
   {key:'single',label:'or one shop card',type:'text',list:'dl-cards',numeric:true},
   {key:'character',label:'Only for duelist',type:'select',empty:'Anyone',options:duelistOptions,rerender:true},
   {key:'loadout',label:'Only with loadout',type:'select',empty:'Any',numeric:true,options:r=>loadoutOptions(r.character)},
   {key:'card',label:'Only when the card pool has',type:'text',list:'dl-cards',numeric:true},{key:'per_copy',label:'More copies, more weight',type:'bool'},{key:'max',label:'Up to copies',type:'number'},
   {key:'multiplier',label:'Multiply by',type:'number',step:0.1}]},
  {key:'categories',label:'Relic groups (older format)',type:'map',keyLabel:'Group',newKey:'group',show:o=>!!o.categories,fields:[{key:'name',label:'Name',type:'text'},{key:'multiplier',label:'Always multiply by',type:'number',step:0.1},
   {key:'_relics',type:'custom',render:c=>el('div',{class:'field wide'},el('label',{text:'Relics'}),relicChips(()=>c.relics||[],l=>{if(l.length)c.relics=l;else delete c.relics;changed()}))}]},
  {key:'_tuning',type:'custom',render:o=>weightsSections.tuningField(o)}]},
 {id:'run',title:'Run rules',icon:'rule',file:'run.json',fields:[
  {key:'rules',label:'Rules',type:'list',itemLabel:'Rule',addLabel:'Add a rule',make:()=>({when:'duel_start',if:{},do:{}}),fields:RULE,title:r=>WHEN.find(w=>w[0]===r.when)?.[1]||'Rule',itemIcon:'rule'},
  {key:'duels',label:'Who comes in which duel',type:'map',keyLabel:'Duel (1-9 or boss)',newKey:'1',fields:[
   {key:'opponents',label:'Only these opponents',type:'strings'},{key:'add',label:'Add',type:'strings'},{key:'remove',label:'Remove',type:'strings'},
   {key:'decks',label:'Decks ({"opponent id": "deck name"})',type:'json'}]}]},
 {id:'bosses',title:'Boss rules',icon:'boss',file:'bosses.json',rootMap:{keyLabel:'Opponent ID or key',newKey:'1',title:k=>game.opponents.find(o=>String(o.id)===k)?.name||'',fields:[
  {key:'only_boss',label:'Only when they are the boss',type:'bool',wide:true},
  ...['duel_start','duel_won','duel_lost','boss_won'].map(when=>({key:when,label:WHEN.find(w=>w[0]===when)[1],type:'custom',render:(obj,rerender)=>group(WHEN.find(w=>w[0]===when)[1],()=>doFields(when))(obj,rerender,when)}))]}},
 {id:'levels',title:'Challenge Levels',icon:'level',file:'challenges.json',fields:[
  {key:'levels',label:'Levels',type:'map',keyLabel:'Level',keyOptions:levelOptions,addLabel:'Change or add a level',title:k=>Number(k)>6?'New level':'',fields:[
   {key:'description',label:'Text (what the level adds)',type:'text',wide:true},
   levelBlocks('blocks','Your effects from this level up','Effects for you in every duel and run at this level or higher, made of relic blocks (shop blocks too).'),
   levelBlocks('opponent_blocks','Opponent effects from this level up','Effects for every opponent at this level or higher, as if they owned a relic made of these blocks (duel blocks only).'),
   {key:'rules',label:'Rules from this level up',type:'list',itemLabel:'Rule',addLabel:'Add a rule',make:()=>({when:'duel_start',if:{},do:{}}),fields:RULE,title:r=>WHEN.find(w=>w[0]===r.when)?.[1]||'Rule'}]}]},
 {id:'achievements',title:'Achievements',icon:'trophy',file:'achievements.json',fields:[
  {key:'add',label:'New achievements',icon:'trophy',type:'list',itemLabel:'Achievement',addLabel:'Add an achievement',itemIcon:'trophy',thumb:a=>a.image?thumbOf('assets/'+a.image):null,fields:[
   {key:'name',label:'Name',type:'text'},{key:'id',label:'ID',type:'text'},{key:'description',label:'Description',type:'text',wide:true},
   {key:'metric',label:'Counts',type:'text',list:'dl-metrics',hint:'mod:<your counter>, won_as:<duelist>, or a game number (wins, runs...).'},
   {key:'target',label:'Target',type:'number'},{key:'reward',label:'Reward text',type:'text'},
   {key:'image',label:'Picture',type:'asset',kind:'image',...underAssets,placeholder:'achievements/storm.png',suggest:(a,f,ext)=>`assets/achievements/${a.id?slug(a.id)+'.'+ext:f.name}`}],title:a=>a.name||'Achievement'}]},
 {id:'events',title:'Events & emotes',icon:'event',file:'events.json',fields:[
  {key:'events',label:'Events',icon:'event',type:'list',itemLabel:'Event',addLabel:'Add an event',itemIcon:'event',fields:[
   {key:'on',label:'When',type:'select',options:[['title','The game has started'],['screen','A screen opens'],['run_start','A run starts'],['duel_start','A duel starts'],['duel_won','A duel is won'],['duel_lost','A duel is lost'],['boss_won','A boss is beaten'],['shop','The shop opens'],['run_won','A run is won'],['run_lost','A run is lost']]},
   {key:'screen',label:'Only on this screen',type:'select',options:SCREENS},
   {key:'once',label:'How often',type:'select',empty:'Every time',options:[['run','Once per run'],['ever','Once ever']]},
   ifFields,
   {key:'do',label:'Do',type:'list',itemLabel:'Action',addLabel:'Add an action',fields:ACTION(),title:actionTitle,itemIcon:actionIcon}],title:e=>EVENT_NAMES[e.on]||'Event'},
  {key:'emotes',label:'Emotes (duel emote picker)',icon:'emote',type:'list',itemLabel:'Emote',addLabel:'Add an emote',itemIcon:'emote',thumb:e=>e.image?thumbOf(e.image):null,title:e=>e.text||(e.image?'Picture emote':'Emote'),fields:[{key:'text',label:'Text',type:'text'},picture('image','Or a picture','assets/emotes/'),sound('sound','Sound')]}]},
 {id:'menus',title:'Menus',icon:'menu',file:'menus.json',fields:[
  {key:'menus',label:'Menus',icon:'menu',type:'map',keyLabel:'Menu ID',newKey:'menu',title:(k,m)=>m?.title||'',fields:k=>[{key:'title',label:'Title',type:'text',wide:true},{key:'items',label:'Items',type:'list',itemLabel:'Item',addLabel:'Add an item',title:menuItemTitle,itemIcon:i=>i.image?'image':i.button?'play':i.title?'text':'menu',fields:[
   {key:'title',label:'Heading',type:'text'},{key:'button',label:'Button label',type:'text'},{key:'text',label:'Text',type:'textarea'},picture('image','Picture','assets/menu/'),
   checkbox('close','The button keeps the window open',o=>o.close===false,(o,on)=>{if(on)o.close=false;else delete o.close}),
   {key:'do',label:'Button actions',type:'list',itemLabel:'Action',addLabel:'Add an action',fields:ACTION(),title:actionTitle,itemIcon:actionIcon}]},
   {key:'code',label:'Code for this menu (JavaScript)',type:'code',pathKey:'code',ext:'.js',newPath:()=>`menus/${String(k).replace(/[^\w-]/g,'-')||'menu'}.js`,template:MENU_JS,placeholder:'menus/my-menu.js',
    hint:'Runs each time the menu opens, after its items. It can add its own buttons, texts and pictures, so a menu can be made entirely in code (leave Items empty). Players are asked to trust the mod.'}]},
  {key:'main',label:'Main menu cards',icon:'card',type:'list',itemLabel:'Card',addLabel:'Add a main menu card',thumb:c=>c.art?thumbOf(`assets/menu/${c.art}.jpg`):null,title:c=>c.label||'Card',fields:[{key:'label',label:'Title',type:'text'},{key:'subtitle',label:'Subtitle',type:'text'},{key:'menu',label:'Opens menu',type:'text'},
   {key:'art',label:'Picture',type:'asset',kind:'image',own:true,toPath:v=>`assets/menu/${v}.jpg`,toValue:p=>p.replace(/^assets\/menu\//,'').replace(/\.jpg$/,''),suggest:c=>`assets/menu/${slug(c.label||c.menu||'card')}.jpg`,placeholder:'storm-tips',hint:'Saved as assets/menu/<name>.jpg.'}]}]},
 {id:'layout',title:'Screen edits & style',icon:'screen',file:'ui/layout.json',rootList:{itemLabel:'Edit',addLabel:'Add a screen edit',title:e=>`${e.screen||'Every screen'} · ${e.selector||'?'}${e.hide?' · hidden':''}`,itemIcon:'screen',fields:[
  {key:'screen',label:'Screen',type:'select',empty:'Every screen',options:SCREENS},{key:'selector',label:'Elements (CSS selector)',type:'text',placeholder:'.title-version'},
  {key:'text',label:'New text',type:'text'},{key:'class',label:'Add class',type:'text'},{key:'hide',label:'Hide them',type:'bool'},{key:'style',label:'Style',type:'json',placeholder:'{"color": "#bcdff6"}'}]},
  extra:[{...fixedCode('ui/style.css','Styles for every screen (ui/style.css)','CSS, not code: it installs without a question. New styles and screen changes go here; pictures in url(...) can be files of the mod.'),optional:false,open:true}]},
];
const EVENT_NAMES={title:'The game has started',screen:'A screen opens',run_start:'A run starts',duel_start:'A duel starts',duel_won:'A duel is won',duel_lost:'A duel is lost',boss_won:'A boss is beaten',shop:'The shop opens',run_won:'A run is won',run_lost:'A run is lost'};
function ACTION(){return [{key:'text',label:'Banner text',type:'text'},{key:'toast',label:'Small message',type:'text'},{key:'bubble',label:'Speech bubble',type:'text'},{key:'side',label:'Bubble side',type:'select',options:[['own','Your portrait'],['opponent','Opponent portrait']]},
 sound('sound','Sound'),picture('image','Picture','assets/events/'),
 {key:'menu',label:'Open menu (ID)',type:'text'},{key:'go',label:'Go to screen',type:'select',options:['title','characters','collection','achievements','settings','gallery','stats']},{key:'seconds',label:'Seconds',type:'number',min:1,max:15},{key:'delay',label:'Wait first (ms)',type:'number',min:0}]}
function actionTitle(a){return a.text?`Banner: ${a.text}`:a.toast?`Message: ${a.toast}`:a.bubble?`Bubble: ${a.bubble}`:a.menu?`Open menu ${a.menu}`:a.go?`Go to ${a.go}`:a.image?`Picture ${a.image}`:a.sound?`Sound ${a.sound}`:'Action'}
function actionIcon(a){return a.bubble?'emote':a.image?'image':a.sound?'sound':a.menu?'menu':a.go?'play':'text'}
function menuItemTitle(i){return i.title?`Heading: ${i.title}`:i.button?`Button: ${i.button}`:i.image?`Picture ${i.image}`:i.text?`Text: ${String(i.text).slice(0,40)}`:'Item'}

// The sidebar: groups of pages. "home", "assets", "texts", "code" and "check" are drawn by app.js.
export const CATEGORIES=[
 {title:'Start',pages:[{id:'home',title:'Overview',icon:'home'},'mod']},
 {title:'Cards & packs',pages:['cards','packs']},
 {title:'Duelists',pages:['duelists','opponents']},
 {title:'Relics',pages:['relics','weights']},
 {title:'Runs & rules',pages:['run','bosses','levels','achievements']},
 {title:'Screens & events',pages:['events','menus','layout']},
 {title:'Files',pages:[{id:'assets',title:'Pictures & sounds',icon:'image'},{id:'texts',title:'Translations',icon:'globe'},{id:'code',title:'All code files',icon:'code'}]},
 {title:'Finish',pages:[{id:'check',title:'Test & export',icon:'export'}]},
].map(c=>({...c,pages:c.pages.map(p=>typeof p==='string'?EDITORS.find(e=>e.id===p):p)}));
