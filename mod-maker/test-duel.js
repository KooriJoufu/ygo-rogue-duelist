// "Test in a duel" (user 2026-12-07): a card or relic tested in a duel set up here. The game (mod-test-duel.js) opens a
// Free Duel on turn 3 in your Main Phase 1, with these hands, fields, relics and LP; both Decks are random Level 4 Normal
// Monsters. "Skip setup" sends the card alone (or the relic) and fills both hands with random Level 4 monsters.
import {el} from './form.js';
import {ask} from './ui.js';
import {cardPicker} from './card-picker.js';
import {relicChips} from './pickers.js';

const blank=()=>({hand:[],monsters:[],spells:[],relics:[],lp:8000});
let last=null;  // the last setup, kept while the Maker is open

// subject: {card: id} or {relic: key}. Returns the scenario to send, or null when cancelled.
export async function testDuelSetup(subject){
 const s=structuredClone(last||{you:blank(),opponent:blank()});
 const placed=id=>['hand','monsters','spells'].some(k=>s.you[k].includes(id));
 if(subject.card&&!placed(subject.card))s.you.hand.unshift(subject.card);
 if(subject.relic&&!s.you.relics.includes(subject.relic))s.you.relics.unshift(subject.relic);
 // Copies (Discord, 2026-12-07): up to 10 cards in a hand, 5 monsters, 5 Spells & Traps.
 const group=(side,key,label,badge)=>({label,badge,max:key==='hand'?10:5,row:side==='you'?'You':'Opp.',short:{hand:'Hand',monsters:'Mon.',spells:'S/T'}[key],ids:()=>s[side][key],add:id=>s[side][key].push(id),remove:id=>{const i=s[side][key].indexOf(id);if(i>=0)s[side][key].splice(i,1)}});
 const picker=cardPicker({groups:[group('you','hand','Your hand','H'),group('you','monsters','Your monsters','M'),group('you','spells','Your Spells & Traps','S'),
  group('opponent','hand','Opponent hand','oH'),group('opponent','monsters','Opponent monsters','oM'),group('opponent','spells','Opponent Spells & Traps','oS')],empty:'None.'});
 const lp=side=>{const i=el('input',{type:'number',min:1,max:1000000,step:500,value:s[side].lp,'aria-label':side==='you'?'Your LP':'Opponent LP'});i.onchange=()=>{s[side].lp=Math.max(1,Math.min(1000000,Number(i.value)||8000));i.value=s[side].lp};return i};
 const side=(key,title)=>el('div',{class:'td-side'},el('strong',{text:title}),el('label',{},el('span',{text:'LP'}),lp(key)),
  el('div',{},el('span',{class:'muted',text:'Relics'}),relicChips(()=>s[key].relics,v=>{s[key].relics=v},{empty:'None',label:'Add a relic'})));
 const answer=await ask({title:'Test in a duel',icon:'play',text:[
  'The game opens a Free Duel on turn 3, in your Main Phase 1. Monsters you place start face-up in Attack Position, Spells and Traps Set (Field Spells face-up). Both Decks are random Level 4 Normal Monsters.',
  el('div',{class:'td-sides'},side('you','You'),side('opponent','Opponent')),picker],
  buttons:[{label:'Cancel',value:null},{label:'Skip setup (random Level 4 monsters)',value:'skip'},{label:'Start the test duel',value:'start',kind:'primary'}]});
 if(!answer)return null;
 if(answer==='skip'){
  const you=blank();you.relics=subject.relic?[subject.relic]:[];if(subject.card)you.hand=[subject.card];
  return {you,opponent:blank(),fill:true};
 }
 last=s;
 return structuredClone(s);
}
