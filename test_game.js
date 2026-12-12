// Run: node test_game.js (no dependencies; DOM is simulated).
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const elements=new Map(), store=new Map();
function el(){return {style:{setProperty(){}},dataset:{},classList:{toggle(){},add(){},remove(){}},children:[],get firstElementChild(){return this.children[0]},firstChild:{},setAttribute(){},addEventListener(){},appendChild(x){this.children.push(x)},remove(){},focus(){},set innerHTML(v){this.html=v;this.firstChild={}},get innerHTML(){return this.html}}}
const document={getElementById(id){if(!elements.has(id))elements.set(id,el());return elements.get(id)},querySelectorAll(){return []},createElement:el,body:el(),documentElement:el(),addEventListener(){}};
const ctx=vm.createContext({console,document,window:{matchMedia:()=>({matches:true}),addEventListener(){}},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},setTimeout(){},setInterval(){},clearInterval(){}});
for(const f of ['sound.js','medals.js','titles.js','app.js']) vm.runInContext(fs.readFileSync(path.join(__dirname,f),'utf8'),ctx,{filename:f});
const result=vm.runInContext(`(() => {
      const out=[]; const test=(name,fn)=>{try{if(!fn())throw Error('assertion failed');out.push([name,true]);}catch(e){out.push([name,false,String(e)]);}};
      const reset=()=>{activeTrial=null;trialSnapshot=null;state=fresh();wallTime=Date.now();};
      test('initial render',()=>document.getElementById('funds').textContent==='0.00');
      test('basic production',()=>{reset();advance(2,false);return state.fundsLog===0 && state.bars[0].cycles===1;});
      test('log addition and subtraction',()=>Math.abs(addLogs(400,400)-400-Math.log10(2))<1e-10 && Math.abs(subtractLogs(addLogs(400,400),400)-400)<1e-10);
      test('old save migration',()=>{reset();let old=JSON.parse(JSON.stringify(state));old.cycleVersion=4;delete old.bars[0].stepsLog;old.bars[0].cycles=200;old.bars[0].bonusSteps=300;let restored=parseSaveData(old);return restored.cycleVersion===5&&Math.abs(restored.bars[0].stepsLog-Math.log10(500))<1e-12;});
      test('reject invalid points',()=>{reset();let old=JSON.parse(JSON.stringify(state));old.totalPoints=-1;return parseSaveData(old)===null;});
      test('reject overspent points',()=>{reset();let old=JSON.parse(JSON.stringify(state));old.growthLevel=20;return parseSaveData(old)===null;});
      test('rank limit',()=>{reset();state.bars[0].rank=getMaxRank();state.bars[0].level=60;return !canPromote(state.bars[0]);});
      test('huge rank gain is finite',()=>{reset();state.bars[0].rank=10000;state.rankBoostLevel=30;addCycles(state.bars[0],1e100);return factorLog(state.bars[0])>10000 && Number.isFinite(factorLog(state.bars[0]));});
      test('period never zero',()=>{reset();state.ascUpgrades.promoRelax=10;state.bars[0].rank=10000;state.medalCounts.rumia=1000000;return Number.isFinite(period(0))&&period(0)>=minPeriod;});
      test('fast path exponent applied',()=>{const go=(lv)=>{reset();state.ascUpgrades={promoRelax:10,expResonance:lv};state.bars[0].rank=200;state.bars[0].due=period(0);advance(1,false);return state.fundsLog;};const a=go(0),b=go(10);return Number.isFinite(b)&&b>a+20;});
      test('manual and auto quote match',()=>{reset();state.ascensionCount=1;state.ascensionShards=10;startPrismTrial('gravity_prism');state.bars[0].rank=5;state.fundsLog=200;const a=quote(0,'max'),b=smartQuoteMax(0);return a.count===b.count&&a.costLog===b.costLog&&a.costLog>100;});
      test('trial fee persists after completion',()=>{reset();state.ascensionCount=1;state.ascensionShards=10;state.fundsLog=123;startPrismTrial('gravity_prism');finishPrismTrial(false);return state.ascensionShards===8&&state.fundsLog===123;});
      test('trial fee persists on abort and reload',()=>{reset();state.ascensionCount=1;state.ascensionShards=10;startPrismTrial('extreme_sprint');const saved=parseSaveData(localStorage.getItem(key));finishPrismTrial(true);return saved.ascensionShards===7&&state.ascensionShards===7&&state.fundsLog===zeroLog;});
      test('trial timeout simulation clamped',()=>{reset();state.ascensionCount=1;state.ascensionShards=10;startPrismTrial('manual_resonance');activeTrial.remaining=1;let seen=0;const orig=advance;advance=(dt,...args)=>{seen=dt;return orig(dt,...args);};try{wallTime=Date.now()-60000;sync();}finally{advance=orig;}return seen===1&&!activeTrial;});
      test('auto ascension priority',()=>{reset();state.ascUpgrades.chronoCore=3;state.ascensionCount=1;state.unlockedAutoStages=['autoRebirth'];state.autoSettings.autoRebirth=true;state.autoSettings.autoAscend=true;state.autoSettings.ascendTargetShards=1;state.fundsLog=200;state.bars.forEach(b=>b.due=1);runAutomation(50);return state.ascensionCount===2&&state.rebirthCount===0;});
      test('auto rebirth paused before ascension target',()=>{reset();state.ascUpgrades.chronoCore=3;state.unlockedAutoStages=['autoRebirth'];state.autoSettings.autoRebirth=true;state.autoSettings.autoAscend=true;state.autoSettings.rebirthTargetPoints=1;state.fundsLog=90;state.bars.forEach(b=>b.due=1);runAutomation(50);return state.rebirthCount===0;});
      test('offline medal charge cap',()=>{reset();tickMedalCharge(3600,false);return state.medalTickets===10&&state.medalChargeSec===0;});
      test('large medal multipliers remain finite in log',()=>{reset();state.medalCounts.remilia=1000000;return Number.isFinite(combinedFundsLog())&&combinedFundsLog()>1000;});
      test('large point MAX purchase terminates',()=>{reset();state.totalPoints=Number.MAX_SAFE_INTEGER;pointMode='max';const q=pointQuote('growth');pointMode='1';return q.count>1000000&&q.cost<=state.totalPoints;});
      test('v5 huge gain round trip',()=>{reset();state.bars[0].rank=10000;addCycles(state.bars[0],1e100);let restored=parseSaveData(state);return restored&&restored.bars[0].stepsLog===state.bars[0].stepsLog;});
      test('medal list not rebuilt on idle render',()=>{reset();render();const first=$('medal-list').firstChild;render();return first===$('medal-list').firstChild;});
      reset();render();return out;
    })()`,ctx);
for(const [name,ok,err] of result) console.log(ok?'PASS':'FAIL',name,err||'');
console.log(`${result.filter(t=>t[1]).length}/${result.length} passed`); if(result.some(t=>!t[1]))process.exitCode=1;
