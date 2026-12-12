// Run: node test_game.js (no dependencies; DOM is simulated).
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const elements=new Map(), store=new Map();
function el(){return {style:{setProperty(){}},dataset:{},classList:{toggle(){},add(){},remove(){}},children:[],get firstElementChild(){return this.children[0]},firstChild:{},setAttribute(){},addEventListener(){},appendChild(x){this.children.push(x)},remove(){},focus(){},set innerHTML(v){this.html=v;this.firstChild={}},get innerHTML(){return this.html}}}
const document={getElementById(id){if(!elements.has(id))elements.set(id,el());return elements.get(id)},querySelectorAll(){return []},createElement:el,body:el(),documentElement:el(),addEventListener(){}};
const ctx=vm.createContext({console,document,URLSearchParams,location:{search:'?debug=1'},window:{matchMedia:()=>({matches:true}),addEventListener(){}},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},setTimeout(){},setInterval(){},clearInterval(){}});
store.set('prism-bars-v2','NORMAL_SENTINEL');
for(const f of ['sound.js','medals.js','titles.js','app.js','debug.js']) vm.runInContext(fs.readFileSync(path.join(__dirname,f),'utf8'),ctx,{filename:f});
const result=vm.runInContext(`(()=>{const out=[];function test(name,fn){try{if(!fn())throw Error('assertion failed');out.push([name,true]);}catch(e){out.push([name,false,String(e)]);}}
 test('separate save key',()=>debugMode&&key==='prism-bars-debug-v1'&&localStorage.getItem('prism-bars-v2')==='NORMAL_SENTINEL');
 test('debug sound isolated',()=>soundKey==='prism-bars-debug-sound-v1');
 test('default parameters',()=>rankCostExponent===24&&levelCostGrowth===1.22);
 test('first rebirth preset',()=>{debugPreset('rebirth');return state.rebirthCount===1&&points()===2&&state.bars[0].rank===0;});
 test('huge resource input',()=>{debugSetResources(debugReadFunds('1.5e+2000'),25,8);return Math.abs(state.fundsLog-2000-Math.log10(1.5))<1e-10&&points()===25&&state.ascensionShards===8;});
 test('invalid resource rejected',()=>{const old=state.fundsLog;try{debugSetResources(5,-1,0);return false;}catch{return state.fundsLog===old;}});
 test('all bars edit',()=>{debugSetBars(3,60);return state.bars.every(b=>b.rank===3&&b.level===60&&b.due!==null);});
 test('cost rebuild',()=>{const before=barPurchaseCost(0,0,60,24,0);debugApplyConfig({...debugDefaults,levelCostGrowth:1.3,rankCostExponent:22});return rankCostExponent===22&&barPurchaseCost(0,0,60,22,0)>before;});
 test('checkpoint state and settings',()=>{debugSetResources(200,33,9);debugSaveCheckpoint();debugPreset('fresh');debugApplyConfig(debugDefaults);debugRestoreCheckpoint();return state.fundsLog===200&&points()===33&&state.ascensionShards===9&&rankCostExponent===22&&state.bars[0].rank===3;});
 test('paused clock',()=>{debugPreset('fresh');debugApplyConfig({...debugDefaults,speed:0});wallTime=Date.now()-5000;sync();return state.runTime===0&&state.fundsLog===zeroLog;});
 test('accelerated clock',()=>{debugApplyConfig({...debugDefaults,speed:10});wallTime=Date.now()-1000;sync();return state.runTime>=9.9&&state.runTime<11&&state.fundsLog>=0;});
 test('preset boundaries',()=>{debugPreset('autoBar');if(autoStages[0].checkUnlock(state)||state.bars[9].rank!==0||!canRebirth())return false;debugPreset('autoPromote');if(!autoStages[0].checkUnlock(state)||autoStages[1].checkUnlock(state))return false;debugPreset('allAuto');return autoUnlockedCount(state)===4;});
 test('ascension preset',()=>{debugPreset('ascend');return state.ascensionCount===1&&state.ascensionShards===1&&state.ascensionUnlocked;});
 test('rebirth multiplier',()=>{debugPreset('fresh');const before=rebirthReward();debugApplyConfig({...debugDefaults,rebirthRewardMultiplier:2});return rebirthReward()===before*2;});
 test('normal save untouched',()=>{save();return localStorage.getItem('prism-bars-v2')==='NORMAL_SENTINEL';});
 test('debug trial level editor',()=>{debugPreset('ascend');debugSetTrialLevel('manual_resonance',42);return state.trialProgress.bestLevels.manual_resonance===42&&state.trialProgress.bestPeaks.manual_resonance===trialTarget(prismTrials[0],42);});
 test('debug medal editor',()=>{debugPreset('fresh');debugSetMedals('all',5);return medals.every(m=>state.medalCounts[m.id]===5)&&medalCollections.every(c=>collectionLevel(c,state)===2);});
 test('debug achievement record and checkpoint',()=>{debugPreset('fresh');debugSetAchievement('points',10000);debugSaveCheckpoint();debugPreset('fresh');debugRestoreCheckpoint();return state.achievements.points===10000;});
 return out;})()`,ctx);
for(const [name,ok,err] of result)console.log(ok?'PASS':'FAIL',name,err||'');
console.log(result.filter(t=>t[1]).length+'/'+result.length+' passed');if(result.some(t=>!t[1]))process.exitCode=1;
