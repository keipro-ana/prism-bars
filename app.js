'use strict';
const defs = [
  ['赤','#ff808b',2.5,5],['青','#79b9ff',4.2,40],['緑','#84e3a0',7.0,320],
  ['黄','#ffe37c',11.5,2560],['紫','#d2a7ff',18.5,20480],['橙','#ffb47f',29,163840],
  ['水','#80e5ec',45,1310720],['桃','#ffa8d8',68,10485760],['白','#eef2fa',100,83886080],
  ['虹','#c3c7ff',145,671088640]
];

const debugMode = typeof location!=='undefined' && new URLSearchParams(location.search).get('debug')==='1';
const key=debugMode?'prism-bars-debug-v1':'prism-bars-v2';
const debugDefaults={rankCostExponent:24,promotionPeriodMultiplier:4,baseRankMultiplier:3,levelSpeedFactor:0.94,levelCostGrowth:1.22,rebirthRewardMultiplier:1,speed:1};
const debugLimits={rankCostExponent:[4,100],promotionPeriodMultiplier:[2,45],baseRankMultiplier:[1,20],levelSpeedFactor:[0.8,0.99],levelCostGrowth:[1.05,1.4],rebirthRewardMultiplier:[0.1,100],speed:[0,1000]};
function validateDebugConfig(raw){
  const result={};
  for(const [k,v] of Object.entries(debugDefaults)){
    const n=raw?.[k]; const [lo,hi]=debugLimits[k];
    result[k]=typeof n==='number'&&Number.isFinite(n)&&n>=lo&&n<=hi?n:v;
  }
  return result;
}
let debugConfig={...debugDefaults};
if(debugMode){try{debugConfig=validateDebugConfig(JSON.parse(localStorage.getItem(key+'-config')));}catch{}}
const debugValue=k=>debugMode?debugConfig[k]:debugDefaults[k];
const gameSpeed=1.3;
const maxLevel=60;
let levelSpeedFactor=debugValue('levelSpeedFactor');
let levelCostGrowth=debugValue('levelCostGrowth');
let promotionPeriodMultiplier=debugValue('promotionPeriodMultiplier');
const promotionRelaxStep=0.2;
let baseRankMultiplier=debugValue('baseRankMultiplier');
const minPromotionPeriodMultiplier=2;
function getPromoMultiplier(s=state){
  const lv=(s&&s.ascUpgrades&&s.ascUpgrades.promoRelax)||0;
  return Math.max(minPromotionPeriodMultiplier,promotionPeriodMultiplier-lv*promotionRelaxStep);
}
function getRankPeriod(s=state){
  return (levelSpeedFactor**maxLevel)*getPromoMultiplier(s);
}
function getMaxRank(){
  return 10000;
}
const valueLimit=Number.MAX_VALUE;
// Finite simulation floor: prevents zero periods and infinite event counts.
const minPeriod=1e-200;
const maxCurrency=Number.MAX_SAFE_INTEGER;
const safeCurrency=n=>Math.min(maxCurrency,Math.max(0,Math.floor(n)));
let rankCostExponent=debugValue('rankCostExponent');
const rankCostExponentMin=4;
const rankCostCompressStep=0.2;
const getRankCostExponent=lv=>Math.max(rankCostExponentMin,rankCostExponent-lv*rankCostCompressStep);
const zeroLog=-Infinity;
function addLogs(a,b){
  if(a===zeroLog||b===zeroLog) return Math.max(a,b);
  return Math.max(a,b)+Math.log1p(10**(-Math.abs(a-b)))/Math.LN10;
}
function subtractLogs(balance,cost){
  if(cost===zeroLog) return balance;
  if(balance<=cost) return zeroLog;
  return balance+Math.log10(-Math.expm1((cost-balance)*Math.LN10));
}
const unlockLevel=5;
const maxOffline=3600;
const speedCap=20;
const rankBoostCap=30;
const $=id=>document.getElementById(id);

const allBarsRankAtLeast = (bars, minRank) =>
  Array.isArray(bars) && bars.length === defs.length && bars.every(b => (b && (b.rank||0) >= minRank));
const allBarsRank2 = bars => allBarsRankAtLeast(bars, 2);

const autoStages = [
  {
    id: 'autoBar',
    name: '① 自動バー強化',
    unlockText: '解放条件：初回転生',
    desc: '霊力が貯まると赤から順に最大まで強化します。②もONなら昇格をまたいで一括強化します。',
    rebirthPct: 20,
    checkCondition: s => (s.rebirthCount||0) >= 1,
    checkUnlock: s => isAutoStageUnlocked(s, 'autoBar')
  },
  {
    id: 'autoPromote',
    name: '② 自動昇格',
    unlockText: '解放条件：全10色のバーを1回昇格',
    desc: 'Lv.60で自動昇格します。①もONなら霊力が許す限り一括昇格します。',
    rebirthPct: 25,
    checkCondition: s => allBarsRankAtLeast(s.bars, 1),
    checkUnlock: s => isAutoStageUnlocked(s, 'autoPromote')
  },
  {
    id: 'autoPoints',
    name: '③ 自動ポイント割り振り',
    unlockText: '解放条件：全10色のバーを2回昇格',
    desc: '虹ポイントを獲得すると、指定した方針（バランス／周期短縮／倍率上昇／昇格倍率）で自動強化します。',
    rebirthPct: 25,
    checkCondition: s => allBarsRankAtLeast(s.bars, 2),
    checkUnlock: s => isAutoStageUnlocked(s, 'autoPoints')
  },
  {
    id: 'autoRebirth',
    name: '④ 自動転生',
    unlockText: '解放条件：全10色のバーを3回昇格',
    desc: '転生可能かつ選択した判定条件を満たすと、自動で転生します。',
    rebirthPct: 30,
    checkCondition: s => allBarsRankAtLeast(s.bars, 3),
    checkUnlock: s => isAutoStageUnlocked(s, 'autoRebirth')
  }
];
// Fixed rules per trial: all attained levels can be awarded in a single run.
const maxTrialLevel=100;
const prismTrials = [
 {id:'manual_resonance',name:'① 博麗の試練（手動共鳴）',duration:60,disableAuto:true,base:1.5,linear:8,quadratic:2,desc:'自動化をすべて禁止。',rewardText:'全バー周期 ×0.99 / Lv'},
 {id:'gravity_prism',name:'② 天界の試練（昇格重力）',duration:75,rankCostAdd:6,base:2,linear:10,quadratic:2.5,desc:'昇格費用指数 +6。',rewardText:'昇格費用指数 -0.1 / Lv（下限4）'},
 {id:'extreme_sprint',name:'③ 紅魔館の試練（極限スプリント）',duration:45,base:1.2,linear:8,quadratic:2,desc:'制限時間45秒の短期決戦。',rewardText:'獲得指数 +0.005 / Lv'},
 {id:'color_seal',name:'④ 六色結界の試練（色彩封印）',duration:75,barLimit:6,base:1.7,linear:6,quadratic:1.5,desc:'赤～橙の6色のみ使用可能。',rewardText:'満タン加算 ×1.05 / Lv'},
 {id:'eternal_seal',name:'⑤ 無縁塚の試練（永続封印）',duration:600,seal:true,base:1.7,linear:0.006,quadratic:0.00002,desc:'昇華研究・称号・メダル・試練報酬・覚醒効果なし。自動化と試練内育成は可能。',rewardText:'転生報酬 ×1.005 / Lv'},
 {id:'no_promotion',name:'⑥ 地霊殿の試練（昇格禁止）',duration:75,noPromotion:true,base:1.7,linear:4,quadratic:0.5,desc:'Lv.60まで強化可能。昇格禁止。',rewardText:'昇華結晶 +1 / 25Lv（最大+4）'}
];
const trialRankOrder={'未挑戦':0,C:1,B:2,A:3,S:4};
let trialSnapshot=null, activeTrial=null;
function trialTarget(tr,lv){const n=lv-1;return tr.base+tr.linear*n+tr.quadratic*n*n;}
function trialLevel(tr,peak){let lo=0,hi=maxTrialLevel;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(peak>=trialTarget(tr,mid))lo=mid;else hi=mid-1;}return lo;}
function defaultTrialProgress(){return {seen:false,spark:0,bestRanks:{},bestLevels:Object.fromEntries(prismTrials.map(t=>[t.id,0])),bestPeaks:{}};}
function cloneTrialProgress(tp){
 const out=defaultTrialProgress();if(!tp||typeof tp!=='object')return out;
 out.seen=tp.seen===true;
 out.spark=Number.isSafeInteger(tp.spark)&&tp.spark>=0?tp.spark:0;
 for(const tr of prismTrials){const id=tr.id,lv=tp.bestLevels?.[id],peak=tp.bestPeaks?.[id],rank=tp.bestRanks?.[id];
 if(Number.isInteger(lv))out.bestLevels[id]=Math.max(0,Math.min(maxTrialLevel,lv));
 if(Number.isFinite(peak))out.bestPeaks[id]=peak;
 if(['manual_resonance','gravity_prism','extreme_sprint'].includes(id)&&Object.hasOwn(trialRankOrder,rank))out.bestRanks[id]=rank;
 }return out;
}
function trialBonuses(s=state){
 const tp=cloneTrialProgress(s.trialProgress),l=tp.bestLevels;
 let speedMul=.99**l.manual_resonance,expBonus=.005*l.extreme_sprint;
 // Preserve old C/B/A/S bonuses and earned sparks, without inventing old peak records.
 for(const [id,rk] of Object.entries(tp.bestRanks)){
 if(rk==='C'){speedMul*=.99;expBonus+=.005;}
 else if(rk==='B'){speedMul*=.975;expBonus+=.01;}
 else if(rk==='A'){speedMul*=.955;expBonus+=.015;}
 else if(rk==='S'){const pair={manual_resonance:[.95,.02],gravity_prism:[.93,.03],extreme_sprint:[.92,.04]}[id];speedMul*=pair[0];expBonus+=pair[1];}
 }
 return {speedMul:speedMul*Math.max(.65,.99**Math.min(40,tp.spark)),expBonus,costReduction:.1*l.gravity_prism,incLog:l.color_seal*Math.log10(1.05),pointMul:1.005**l.eternal_seal,shardBonus:Math.floor(l.no_promotion/25),spark:tp.spark};
}
function getActiveTrialDef(){return activeTrial?prismTrials.find(t=>t.id===activeTrial.id):null;}
function recordTrialPeak(){if(activeTrial)activeTrial.peak=Math.max(activeTrial.peak,state.fundsLog);}
function startPrismTrial(id){
 if(activeTrial||!(state.ascensionCount>0))return false;
 const tr=prismTrials.find(t=>t.id===id);if(!tr)return false;
 updateAchievements();
 const prev=state;trialSnapshot={state:JSON.parse(JSON.stringify(prev)),wallTime};
 const duration=trialDuration(tr,prev);
 activeTrial={id,name:tr.name,duration,remaining:duration,disableAuto:tr.disableAuto,peak:zeroLog};
 state={...fresh(),awakening:tr.seal?cleanAwakening():cleanAwakening(prev.awakening),achievements:tr.seal?{}:{...prev.achievements},ascensionUnlocked:true,ascensionCount:prev.ascensionCount,ascUpgrades:tr.seal?{}:{...prev.ascUpgrades},unlockedMilestones:tr.seal?[]:[...prev.unlockedMilestones],unlockedAutoStages:[...prev.unlockedAutoStages],medalCounts:tr.seal?{}:{...prev.medalCounts},autoSettings:{...defaultAutoSettings(),...prev.autoSettings},trialProgress:tr.seal?defaultTrialProgress():cloneTrialProgress(prev.trialProgress)};
 state.bars[0].due=period(0);wallTime=Date.now();trialSnapshot.wallTime=wallTime;save();return true;
}
function finishPrismTrial(aborted=false){
 if(!activeTrial||!trialSnapshot)return null;
 recordTrialPeak();const tr=getActiveTrialDef();const peak=activeTrial.peak,achieved=trialLevel(tr,peak);
 const restored=trialSnapshot.state;trialSnapshot=null;activeTrial=null;
 restored.trialProgress=cloneTrialProgress(restored.trialProgress);const tp=restored.trialProgress,prev=tp.bestLevels[tr.id];
 if(!aborted){tp.bestLevels[tr.id]=Math.max(prev,achieved);if(Number.isFinite(peak))tp.bestPeaks[tr.id]=Math.max(tp.bestPeaks[tr.id]??zeroLog,peak);}
 restored.fundsLog=restored.fundsLog===null?zeroLog:restored.fundsLog;state=restored;state.research??=cleanResearch(state);state.research.lastTrial=tr.id;updateAchievements();lastDrawItems=[];wallTime=Date.now();save();
 const msg=aborted?'試練を中断しました（報酬なし）。':tr.name+'：今回 Lv.'+achieved+' / 最高 Lv.'+tp.bestLevels[tr.id]+'（新規 +'+(tp.bestLevels[tr.id]-prev)+' Lv）';
 if(!aborted&&tp.bestLevels[tr.id]>prev)playSe('milestone');
 $('bulk-result').textContent=msg;showToast('試練結果',msg);return msg;
}

const ascensionUnlockLog = 100;
const ascensionUpgrades = [
  {
    id: 'expResonance',
    name: '① 境界術（指数共鳴）',
    desc: '10色倍率の合計指数そのものを累乗強化し、桁の壁を突破します。',
    maxLv: 25,
    baseCost: 2,
    costMul: 1.75,
    effectText: lv => '満タン獲得指数 ×' + (1 + lv * 0.05).toFixed(2)
  },
  {
    id: 'rankCompress',
    name: '② 河童の技術（昇格費用軽減）',
    desc: '昇格1回ごとの費用上昇（初期 10^24倍）を大幅に緩和し、さらなる昇格へ到達可能にします。',
    maxLv: 20,
    baseCost: 3,
    costMul: 1.85,
    effectText: lv => '昇格費用指数 10^' + getRankCostExponent(lv).toFixed(1)
  },
  {
    id: 'capBreaker',
    name: '③ 夢想天生（虹ポイント限界突破）',
    desc: '周期短縮・昇格倍率の上限を解放し、さらに倍率上昇（平方根補正）を乗算強化します。',
    maxLv: 20,
    baseCost: 4,
    costMul: 1.8,
    effectText: lv => '周期上限 +' + (lv * 2) + ' / 昇格上限 +' + (lv * 5) + ' / 加算 ×' + (1 + lv * 0.6).toFixed(1)
  },
  {
    id: 'pointAmp',
    name: '④ 信仰の祭壇（虹ポイント増幅）',
    desc: '転生時に獲得できる虹ポイントを乗算増幅し、周回速度を飛躍させます。',
    maxLv: 25,
    baseCost: 3,
    costMul: 1.7,
    effectText: lv => '転生獲得pt ×' + (1.75 ** lv).toFixed(2)
  },
  {
    id: 'chronoCore',
    name: '⑤ 咲夜の時術（周期短縮）',
    desc: '全バー周期を乗算短縮します。Lv.3以上で「自動昇華」機能も解放！',
    maxLv: 15,
    baseCost: 5,
    costMul: 2.0,
    effectText: lv => '基本周期 ×' + (0.75 ** lv).toFixed(3) + (lv >= 3 ? ' · 自動昇華解放済' : ' · Lv.3で自動昇華')
  },
  {
    id: 'promoRelax',
    name: '⑥ 永遠と須臾（昇格周期緩和）',
    desc: '昇格時の周期倍率（初期 4倍）を研究Lvごとに0.2ずつ引き下げ、昇格時の跳ね上がりと周回速度低下を抑えます（下限 2倍）。',
    maxLv: 10,
    baseCost: 8,
    costMul: 1.75,
    effectText: lv => '昇格周期倍率 ×' + getPromoMultiplier({ascUpgrades:{promoRelax:lv}}).toFixed(1) + (lv >= 10 ? '（下限到達）' : '')
  }
  ,...['inheritMastery','inheritSkill'].map((id,i)=>({id,name:i?'スペルの継承':'弾幕の継承',desc:i?'累計獲得SPを昇華時に継承':'全10色の累計熟練度EXPを昇華時に継承',maxLv:10,baseCost:2,costMul:1,effectText:lv=>'継承率 '+lv*10+'%'}))
];
function ascUpgradeCost(up, lv,s=null){
  const base=up.id.startsWith('inherit')?2*(lv+1):up.baseCost*(up.costMul**lv);
  return Math.max(1,Math.floor(base*.95**awLevel('economy',s)));
}
function isAscensionUnlocked(s){
  return Boolean(s.ascensionUnlocked) || (s.ascensionCount || 0) > 0 || (s.ascensionShards || 0) > 0 || (Number.isFinite(s.fundsLog) && s.fundsLog >= ascensionUnlockLog);
}
function canAscend(s=state){
  return !activeTrial && isAscensionUnlocked(s) && Number.isFinite(s.fundsLog) && s.fundsLog >= ascensionUnlockLog;
}
// Funds are only an eligibility gate, never a reward multiplier.
function ascensionShardBreakdown(s=state){
  const levels=cloneTrialProgress(s.trialProgress).bestLevels;
  const trialTotal=Object.values(levels).reduce((a,b)=>a+b,0);
  const counts=s.medalCounts||{};
  const types=medals.filter(m=>!m.battleOnly&&counts[m.id]>0).length;
  const collectionTotal=medalCollections.filter(c=>!c[2].startsWith('battle')).reduce((a,c)=>a+collectionLevel(c,s),0);
  const records=achievementCount(s.achievements);
  const special=medalShardBonus(s);
  const research=['g5','a5','e5'].filter(id=>researchHas(id,s)).length;
  const rows=[
    ['基本獲得量',1,'毎回固定'],
    ['試練',Math.floor(trialTotal/50),'合計Lv. '+trialTotal+' / 600（50ごと、最大12）'],
    ['地霊殿の試練（昇格禁止）',Math.floor(levels.no_promotion/25),'Lv. '+levels.no_promotion+' / 25ごと（最大4）'],
    ['実績',Math.floor(records/50),'達成 '+records+' 段階 / 50ごと'],
    ['メダル種類',Math.floor(types/5),types+' / '+medals.filter(m=>!m.battleOnly).length+'種類（5種類ごと）'],
    ['特定メダル',special,'永琳10枚・輝夜7枚・隠岐奈10枚で各+1（各最大+1）'],
    ['コレクション',Math.floor(collectionTotal/10),collectionTotal+' / '+(medalCollections.filter(c=>!c[2].startsWith('battle')).length*collectionThresholds.length)+'段階（10段階ごと）'],
    ['永遠亭',collectionShardBonus(s),'3段階ごと（最大2）'],
    ['虹彩研究',research,'各ルート最終研究で+1（最大3）'],
    ['覚醒能力',awLevel('crystal',s),'神徳（結晶生成） Lvにつき+1']
  ];
  return {rows,total:rows.reduce((n,r)=>n+r[1],0)};
}
function ascensionShardReward(s=state){
  return canAscend(s)?ascensionShardBreakdown(s).total:0;
}
function ascBonuses(s=state){
  const u = (s && s.ascUpgrades) || {};
  const lvExp = u.expResonance || 0;
  const lvComp = u.rankCompress || 0;
  const lvCap = u.capBreaker || 0;
  const lvPt = u.pointAmp || 0;
  const lvChr = u.chronoCore || 0;
  return {
    expMul: 1 + lvExp * 0.05,
    rankCostExp: Math.max(rankCostExponentMin,getRankCostExponent(lvComp)-trialBonuses(s).costReduction-collectionBonuses(s).costReduction),
    extraSpeedCap: lvCap * 2,
    extraRankCap: lvCap * 5,
    growthMul: 1 + lvCap * 0.6,
    pointMul: 1.75 ** lvPt,
    speedMul: 0.75 ** lvChr,
    autoAscendUnlocked: lvChr >= 3 || awLevel('auto',s)>0,
    promoMul: getPromoMultiplier(s)
  };
}
function isAutoStageUnlocked(s, id){
  if(activeTrial?.disableAuto&&s===state)return false;
  if(awLevel('auto',s))return true;
  if(Array.isArray(s.unlockedAutoStages) && s.unlockedAutoStages.includes(id)) return true;
  const st = autoStages.find(item => item.id === id);
  return st ? st.checkCondition(s) : false;
}
function defaultAutoSettings(){
  return {
    autoBar: false,
    autoPromote: false,
    autoPoints: false,
    pointStrategy: 'balanced',
    autoRebirth: false,
    ...normalizeRebirthConfig({}),
    rebirthTargetPoints: 5,
    autoAscend: false,
    pauseRebirthForAscend: true,
    autoAscSpend: false,
    autoSkill: false,
    skillStrategy: 'balanced',
    ascSpendStrategy: 'balanced',
    autoRebirthDelayMs: 0,
    autoAscendDelayMs: 0
  };
}
function autoUnlockedCount(s){
  return autoStages.filter(st => st.checkUnlock(s)).length;
}
function autoRebirthMultiplier(s){
  let pct = 0;
  for(const st of autoStages){
    if(st.checkUnlock(s)&&!(getActiveTrialDef()?.seal&&s===state)) pct += st.rebirthPct;
  }
  return 1 + pct / 100;
}

const stageMilestones = [
  { id: 'all_bars', label: '１．全10色解放', emptyText: '全10色のバー解放' },
  { id: 'funds_1e100', label: '２．e+100到達', emptyText: '霊力 e+100 到達' },
  { id: 'funds_1e2000', label: '３．e+2000到達', emptyText: '霊力 e+2000 到達' }
];
function defaultStageHistory(){
  return { all_bars: [], funds_1e100: [], funds_1e2000: [] };
}
function defaultStageReachedFlags(){
  return { all_bars: false, funds_1e100: false, funds_1e2000: false };
}

function normalizeRebirthConfig(c){
 const val=(k,d,min,max)=>Number.isFinite(c[k])?Math.max(min,Math.min(max,c[k])):d;
 return {rebirthMode:['points','time','previous','efficiency','manual'].includes(c.rebirthMode)?c.rebirthMode:'points',rebirthSeconds:val('rebirthSeconds',30,1,86400),rebirthPreviousMultiplier:val('rebirthPreviousMultiplier',2,.1,100),rebirthMinSeconds:val('rebirthMinSeconds',10,1,86400),rebirthEfficiencyPct:val('rebirthEfficiencyPct',95,1,99),rebirthHoldSeconds:val('rebirthHoldSeconds',5,.1,3600),rebirthMinPoints:Math.floor(val('rebirthMinPoints',1,1,Number.MAX_SAFE_INTEGER))};
}
function cleanRebirthStats(raw){
 const valid=x=>x&&Number.isFinite(x.sec)&&x.sec>0&&Number.isSafeInteger(x.points)&&x.points>0;
 const hist=Array.isArray(raw?.history)?raw.history.filter(valid).slice(-10).map(x=>({sec:x.sec,points:x.points})):[];
 const best=Math.max(0,...hist.map(x=>x.points/x.sec),Number.isFinite(raw?.best)?raw.best:0);
 return {history:hist,best,peak:Number.isFinite(raw?.peak)&&raw.peak>=0?raw.peak:0,below:Number.isFinite(raw?.below)&&raw.below>=0?raw.below:0};
}
function recordRebirthStats(s,reward){const st=cleanRebirthStats(s.rebirthStats);if(s.runTime>0&&Number.isFinite(s.runTime)){st.history.push({sec:s.runTime,points:reward});st.history=st.history.slice(-10);st.best=Math.max(st.best,reward/s.runTime);}st.peak=0;st.below=0;return st;}
function currentEfficiency(){return canRebirth()&&state.runTime>0?rebirthReward()/state.runTime:0;}
function updateRebirthEfficiency(dtMs){
 const st=state.rebirthStats??=cleanRebirthStats(),cfg=normalizeRebirthConfig(state.autoSettings||{}),rate=currentEfficiency();
 if(!canRebirth()){st.below=0;return;}
 if(state.runTime<cfg.rebirthMinSeconds){st.peak=Math.max(st.peak,rate);st.below=0;return;}
 if(rate>st.peak){st.peak=rate;st.below=0;}else if(st.peak>0&&rate<=st.peak*cfg.rebirthEfficiencyPct/100){st.below+=Math.min(Math.max(0,dtMs)/1000,0.5);}else st.below=0;
}
function rebirthCondition(raw){const c=normalizeRebirthConfig(raw),r=rebirthReward(),st=state.rebirthStats??=cleanRebirthStats();if(!canRebirth()||c.rebirthMode==='manual')return false;
 switch(c.rebirthMode){case 'time':return state.runTime>=c.rebirthSeconds;case 'previous':return r>=Math.max(1,Math.ceil((st.history.at(-1)?.points??raw.rebirthTargetPoints??1)* (st.history.length?c.rebirthPreviousMultiplier:1)));case 'efficiency':return state.runTime>=c.rebirthMinSeconds&&r>=c.rebirthMinPoints&&st.peak>0&&currentEfficiency()<=st.peak*c.rebirthEfficiencyPct/100&&st.below>=c.rebirthHoldSeconds;default:return r>=(researchHas('a3')&&state.research.adaptive?researchAdaptiveTarget(raw):Math.max(1,Number(raw.rebirthTargetPoints)||1));}}
function rebirthConfigHtml(raw){
  const c=normalizeRebirthConfig(raw);
  const fields={points:[['rebirthTargetPoints','目標獲得ポイント','pt',1,1]],time:[['rebirthSeconds','目標周回時間','秒',1,1]],previous:[['rebirthPreviousMultiplier','前回獲得ポイントの倍率','倍',.1,.1],['rebirthTargetPoints','初回目標ポイント','pt',1,1]],efficiency:[['rebirthMinSeconds','最低周回時間','秒',1,1],['rebirthEfficiencyPct','ピーク比','%',1,1],['rebirthHoldSeconds','低下継続時間','秒',.1,.1],['rebirthMinPoints','最低獲得ポイント','pt',1,1]],manual:[]};
  const options=[['points','ポイント指定'],['time','時間指定'],['previous','前回比較'],['efficiency','効率優先'],['manual','手動']];
  const rows=[...fields[c.rebirthMode]];
  if(c.rebirthMode!=='manual') rows.push(['autoRebirthDelayMs','転生待機時間','ms',0,50]);
  const value=k=>k==='rebirthTargetPoints'?Math.max(1,Number(raw[k])||1):k==='autoRebirthDelayMs'?Math.max(0,Number(raw[k])||0):c[k];
  return '<div class="rebirth-config"><label class="rebirth-mode-label">判定方式 <select class="auto-sub-select" data-auto-select="rebirthMode" aria-label="転生方式">'+options.map(([k,n])=>'<option value="'+k+'"'+(k===c.rebirthMode?' selected':'')+'>'+n+'</option>').join('')+'</select></label><div class="eff-config">'+rows.map(([k,n,u,min,step])=>'<label><span>'+n+'</span><span class="rebirth-input-wrap"><input type="number" class="auto-num-input" min="'+min+'" step="'+step+'" data-auto-num="'+k+'" value="'+value(k)+'" aria-label="'+n+'"><span>'+u+'</span></span></label>').join('')+'</div>'+(c.rebirthMode==='manual'?'<small>自動転生は実行されません。</small>':'')+'</div>';
}
let lastEfficiencyHistorySig='';
function renderRebirthEfficiency(){const el=$('eff-current');if(!el)return;const st=activeTrial?trialSnapshot.state.rebirthStats:(state.rebirthStats??=cleanRebirthStats()),h=st.history,rate=activeTrial?0:currentEfficiency(),avg=h.length?h.reduce((a,x)=>a+x.points,0)/h.reduce((a,x)=>a+x.sec,0):0,prev=h.at(-1),fmt=n=>Number.isFinite(n)?n.toLocaleString('ja-JP',{maximumFractionDigits:3}):'--';
 el.textContent=activeTrial?'試練中は集計対象外':formatDuration(state.runTime)+' / '+(canRebirth()?rebirthReward():0)+' pt';$('eff-rate').textContent=fmt(rate)+' pt/s';$('eff-peak').textContent=fmt(st.peak)+' pt/s';$('eff-average').textContent=fmt(avg)+' pt/s';$('eff-best').textContent=fmt(st.best)+' pt/s';$('eff-prev').textContent=activeTrial?'試練中は比較停止':prev?fmt(prev.points/prev.sec)+' pt/s（'+(rate>=prev.points/prev.sec?'+':'')+fmt((rate/(prev.points/prev.sec)-1)*100)+'%）':'--';
 const sig=JSON.stringify(h);if(sig===lastEfficiencyHistorySig)return;lastEfficiencyHistorySig=sig;const max=Math.max(1,...h.map(x=>x.points/x.sec));$('eff-history').innerHTML=h.map((x,i)=>'<div class="eff-history-row"><span>'+ (i+1)+'</span><div class="eff-track"><div style="width:'+100*x.points/x.sec/max+'%"></div></div><span>'+fmt(x.points/x.sec)+' pt/s · '+fmt(x.sec)+'秒 · '+x.points+'pt</span></div>').join('')||'転生履歴なし';}
// Ascension statistics count simulated main-game time only.
function cleanAscStats(raw,runTime=0){
 const num=x=>Number.isFinite(x)&&x>=0?x:0;
 const history=(Array.isArray(raw?.history)?raw.history:[]).filter(x=>x&&Number.isFinite(x.sec)&&x.sec>=0&&Number.isSafeInteger(x.shards)&&x.shards>0).slice(-100).map(x=>({sec:x.sec,shards:x.shards,index:num(x.index),runs:num(x.runs),partial:!!x.partial,details:x.details&&typeof x.details==='object'?x.details:null}));
 const valid=history.filter(x=>!x.partial&&x.sec>0);
 const best=Math.max(num(raw?.best),0,...valid.map(x=>x.shards/x.sec*3600));
 const fastest=Math.min(num(raw?.fastest)||Infinity,...valid.map(x=>x.sec));
 return {elapsed:raw?num(raw.elapsed):num(runTime),partial:raw?!!raw.partial:true,history,best,fastest:Number.isFinite(fastest)?fastest:0};
}
function ascStatsSummary(h){const a=h.filter(x=>!x.partial&&x.sec>0),sec=a.reduce((n,x)=>n+x.sec,0),shards=a.reduce((n,x)=>n+x.shards,0);return {count:a.length,rate:sec?shards/sec*3600:0,sec:a.length?sec/a.length:0,runs:a.length?a.reduce((n,x)=>n+x.runs,0)/a.length:0};}
function recordAscStats(s,shards){const st=cleanAscStats(s.ascStats,s.runTime);const x={index:(s.awakening?.pastAscensions||0)+s.ascensionCount+1,sec:st.elapsed,shards,runs:s.mastery?.runs||0,partial:st.partial,details:{growth:s.growthLevel,speed:s.speedLevel,rank:s.rankBoostLevel,mastery:defs.reduce((n,_,i)=>n+masteryLv(i,s),0),sp:masteryBudget(s),skills:skillDefs.map(([id,name])=>[name,skillLv(id,s)]),inheritMastery:s.ascUpgrades.inheritMastery||0,inheritSkill:s.ascUpgrades.inheritSkill||0,funds:s.achievements?.funds||0,reward:ascensionShardBreakdown(s).rows.map(([name,n])=>[name,n])}};st.history.push(x);st.history=st.history.slice(-100);if(!x.partial&&x.sec>0){st.best=Math.max(st.best,shards/x.sec*3600);st.fastest=st.fastest?Math.min(st.fastest,x.sec):x.sec;}st.elapsed=0;st.partial=false;return st;}
let historyMode='rebirth',lastAscHistorySig='';
function setHistoryMode(mode){historyMode=['ascend','battle'].includes(mode)?mode:'rebirth';for(const m of ['rebirth','ascend','battle']){$('hist-pane-'+m).hidden=m!==historyMode;$('hist-tab-'+m).setAttribute('aria-pressed',String(m===historyMode));}renderAscEfficiency();renderBattleEfficiency();}
function renderAscEfficiency(){const el=$('asc-eff-current');if(!el)return;const s=activeTrial?trialSnapshot.state:state,st=s.ascStats||cleanAscStats(null,s.runTime),h=st.history,prev=h.at(-1),a=ascStatsSummary(h.slice(-10)),b=ascStatsSummary(h),fmt=n=>Number.isFinite(n)?n.toLocaleString('ja-JP',{maximumFractionDigits:2}):'--',rate=n=>fmt(n)+' 結晶/h',reward=ascensionShardBreakdown(s).total,ready=!activeTrial&&canAscend(s),current=ready&&st.elapsed>0&&!st.partial?reward/st.elapsed*3600:null;
 $('asc-eff-lock').hidden=s.ascensionCount>0;$('asc-eff-body').hidden=!(s.ascensionCount>0);
 el.textContent=formatDuration(st.elapsed)+(st.partial?'（途中から計測）':'')+(activeTrial?'（試練中は停止）':'');$('asc-eff-reward').textContent=reward+' 結晶（昇華時）';$('asc-eff-rate').textContent=current===null?'--（昇華可能・完全計測時のみ）':rate(current);$('asc-eff-best').textContent=st.best?rate(st.best):'--';$('asc-eff-fastest').textContent=st.fastest?formatDuration(st.fastest):'--';$('asc-eff-prev').textContent=prev?formatDuration(prev.sec)+' / '+prev.shards+' 結晶'+(prev.partial?'（部分記録）':''):'--';$('asc-eff-compare').textContent=current!==null&&prev&&!prev.partial&&prev.sec>0?fmt((current/(prev.shards/prev.sec*3600)-1)*100)+'%':'--';$('asc-eff-avg10').textContent=a.count?rate(a.rate)+' / '+formatDuration(a.sec)+' / 転生 '+fmt(a.runs)+'回（'+a.count+'件）':'--';$('asc-eff-avg100').textContent=b.count?rate(b.rate)+' / '+formatDuration(b.sec)+' / 転生 '+fmt(b.runs)+'回（'+b.count+'件）':'--';$('asc-eff-total').textContent=fmt(s.achievements?.shards||0)+' 結晶（既存記録を含む）';
 const sig=JSON.stringify(h);if(sig===lastAscHistorySig)return;lastAscHistorySig=sig;const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const recent=h.slice(-10);const maxes=[Math.max(1,...recent.map(x=>x.sec)),Math.max(1,...recent.map(x=>x.shards)),Math.max(1,...recent.map(x=>!x.partial&&x.sec>0?x.shards/x.sec*3600:0))];$('asc-eff-history').innerHTML=recent.slice().reverse().map(x=>{const vals=[x.sec,x.shards,!x.partial&&x.sec>0?x.shards/x.sec*3600:0],d=x.details;return '<article class="asc-stat-record"><strong>第'+x.index+'回 · '+formatDuration(x.sec)+' · '+x.shards+'結晶 · '+(x.partial?'部分記録':x.sec>0?rate(vals[2]):'効率未計測')+'</strong>'+['時間','結晶','効率'].map((n,i)=>'<div class="eff-history-row"><span>'+n+'</span><div class="eff-track"><div style="width:'+100*vals[i]/maxes[i]+'%"></div></div><span>'+ (i===0?formatDuration(vals[i]):i===1?vals[i]+' 結晶':x.partial||!x.sec?'--':rate(vals[i]))+'</span></div>').join('')+'<details><summary>育成状況・報酬内訳</summary><p>転生 '+x.runs+'回'+(d?' · 虹ポイント強化 Lv.'+[d.growth,d.speed,d.rank].map(esc).join('/')+' · 総熟練度 '+esc(d.mastery)+' · 累計SP '+esc(d.sp)+' · 継承率 '+esc(d.inheritMastery*10)+'% / '+esc(d.inheritSkill*10)+'% · 最高霊力指数 '+esc(d.funds):'')+'</p>'+(d&&Array.isArray(d.skills)?'<p>技能：'+d.skills.map(r=>esc(r[0])+' Lv.'+esc(r[1])).join(' / ')+'</p>':'')+(d&&Array.isArray(d.reward)?'<p>結晶内訳：'+d.reward.map(r=>esc(r[0])+' +'+esc(r[1])).join(' / ')+'</p>':'')+'</details></article>';}).join('')||'昇華履歴なし';}
$('hist-tab-rebirth').onclick=()=>setHistoryMode('rebirth');$('hist-tab-ascend').onclick=()=>setHistoryMode('ascend');$('hist-tab-battle').onclick=()=>setHistoryMode('battle');$('battle-eff-sort').onchange=()=>renderBattleEfficiency();
// Lifetime achievements: thresholds are expressed in their native units.
const achievementRewardLog=Math.log10(1.05);
const achievementSeries=(first,cap)=>{const out=[];for(let scale=1;scale<=cap/first;scale*=10){for(const m of [1,2.5,5]){const n=Math.round(first*scale*m);if(n<=cap&&n>0&&!out.includes(n))out.push(n);}}if(out.at(-1)!==cap)out.push(cap);return out;};
const achievementDefs=[
 ['funds','霊力の探求者','過去最高霊力指数', [6,10,18,25,50,100,250,500,1000,2000,5000,10000,25000,50000,100000,250000,500000,1000000]],
 ['rebirths','輪廻を巡る者','累計転生回数',achievementSeries(10,1000000)],
 ['points','虹の継承者','累計獲得虹ポイント',achievementSeries(10,1e12)],
 ['ascensions','魔法の森の研究者','累計虹彩昇華回数',achievementSeries(1,100000)],
 ['shards','結晶の収集家','累計獲得昇華結晶',achievementSeries(1,1e12)],
 ['promotions','弾幕昇格の達人','累計昇格回数',achievementSeries(10,1e9)],
 ['rank','限界突破','バーの最高昇格回数',[1,2,5,10,25,50,100,250,500,1000,2500,5000,10000]],
 ['levels','修行の達人','累計バー強化回数',achievementSeries(100,1e12)],
 ['medals','幻想郷の収集家','累計メダル獲得数',achievementSeries(10,1e9)],
 ['types','幻想郷の住人','メダル獲得種類数',[1,3,5,10,15,20,25,27,30,35,36]],
 ['ur','幻想の秘宝','URメダル獲得数',achievementSeries(1,1e8)],
 ['collections','幻想縁起の編纂者','コレクション達成段階数',[1,3,5,10,15,20,25,30,35,40,45,48,50,55,60,65,66]],
 ['trials','異変解決の達人','試練合計達成Lv',[1,5,10,25,50,100,150,200,300,400,500,600]],
 ['seconds','時を巡る従者','累計進行時間（オフライン含む）',[600,1800,3600,10800,36000,90000,180000,360000,900000,1800000,3600000]],
 ['efficiency','式神使いの極意','過去最高転生効率（pt/s）',[.1,.25,.5,1,2.5,5,10,25,50,100,250,500,1000,2500,5000,10000,1e5,1e6,1e9,1e12]]
];
function achievementValue(n){return Number.isFinite(n)&&n>=0?Math.min(n,Number.MAX_SAFE_INTEGER):0;}
function achievementLevel(def,value){let lo=0,hi=def[3].length;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(value>=def[3][mid-1])lo=mid;else hi=mid-1;}return lo;}
function achievementCount(a){return achievementDefs.reduce((n,d)=>n+achievementLevel(d,achievementValue(a?.[d[0]])),0);}
function normalizeAchievements(s,raw=s.achievements){
 const a=Object.fromEntries(achievementDefs.map(d=>[d[0],achievementValue(raw?.[d[0]])]));
 const b=s.bars||[],counts=s.medalCounts||{},owned=s.unlockedMilestones||[],hist=s.stageHistory||{};
 const max=(k,v)=>a[k]=Math.max(a[k],achievementValue(v));
 max('funds',s.fundsLog);for(const id of owned){const m=/^funds_1e(\d+)$/.exec(id);if(m)max('funds',Number(m[1]));const p=/^all_promo_(\d+)$/.exec(id);if(p){max('rank',Number(p[1]));max('promotions',Number(p[1])*10);max('levels',Number(p[1])*600);}}
 if(hist.funds_1e100?.length)max('funds',100);if(hist.funds_1e2000?.length)max('funds',2000);
 if(owned.includes('promo_5'))max('promotions',5);
 max('rebirths',(s.awakening?.pastRebirths||0)+s.rebirthCount);max('ascensions',(s.awakening?.pastAscensions||0)+s.ascensionCount);max('points',s.totalPoints);max('points',(s.rebirthStats?.history||[]).reduce((n,x)=>n+achievementValue(x.points),0));
 if(!s.awakening?.count)max('shards',achievementValue(s.ascensionShards)+ascensionUpgrades.reduce((n,u)=>{for(let i=0;i<(s.ascUpgrades?.[u.id]||0);i++)n+=ascUpgradeCost(u,i);return n;},0));
 max('rank',Math.max(0,...b.map(x=>x.rank||0)));max('promotions',b.reduce((n,x)=>n+(x.rank||0),0));max('levels',b.reduce((n,x)=>n+(x.rank||0)*60+(x.level||0),0));
 max('medals',medals.filter(m=>!m.battleOnly).reduce((n,m)=>n+achievementValue(counts[m.id]),0));max('types',medals.filter(m=>!m.battleOnly&&counts[m.id]>0).length);max('ur',medals.filter(m=>!m.battleOnly&&m.rarity==='UR').reduce((n,m)=>n+achievementValue(counts[m.id]),0));
 max('collections',medalCollections.filter(c=>!c[2].startsWith('battle')).reduce((n,c)=>n+collectionLevel(c,s),0));max('trials',Object.values(s.trialProgress?.bestLevels||{}).reduce((n,v)=>n+achievementValue(v),0));max('seconds',s.runTime);max('efficiency',s.rebirthStats?.best);
 return a;
}
function achievementAdd(k,n){if(!activeTrial){state.achievements??=normalizeAchievements(state);state.achievements[k]=achievementValue(state.achievements[k]+n);}}
function updateAchievements(notify=true,old=achievementCount(state.achievements)){if(activeTrial)return;state.achievements=normalizeAchievements(state);const next=achievementCount(state.achievements);if(notify&&next>old){showToast('幻想郷の実績達成！','+'+(next-old)+' 段階 · 合計 '+next+' 段階');playSe('milestone');}}
function achievementFundsLog(){return getActiveTrialDef()?.seal?0:achievementCount(state.achievements)*achievementRewardLog;}
let lastAchievementSig='';
function renderAchievements(){const el=$('achievement-list');if(!el)return;const a=activeTrial?trialSnapshot.state.achievements:state.achievements;const count=achievementCount(a);$('achievement-count').textContent=count+' / '+achievementDefs.reduce((n,d)=>n+d[3].length,0)+' 段階';$('achievement-bonus').textContent='獲得霊力 ×'+moneyLog(count*achievementRewardLog)+(activeTrial?(getActiveTrialDef()?.seal?'（永続封印で無効）':'（試練中は記録更新なし）'):'');const sig=JSON.stringify({...a,seconds:Math.floor((a?.seconds||0)/60),funds:Math.floor((a?.funds||0)*100)/100});if(sig===lastAchievementSig)return;lastAchievementSig=sig;const fmt=(d,v)=>d[0]==='funds'?'e+'+v.toFixed(2):d[0]==='seconds'?amount(Math.floor(v/60))+' 分':v.toLocaleString('ja-JP',{maximumFractionDigits:3});el.innerHTML=achievementDefs.map(d=>{const v=achievementValue(a?.[d[0]]),lv=achievementLevel(d,v),next=d[3][lv],prev=d[3][lv-1]||0,pct=next===undefined?100:Math.max(0,Math.min(100,100*(v-prev)/(next-prev)));return '<div class="achievement-item"><div class="between"><b>'+d[1]+'</b><strong>Lv.'+lv+' / '+d[3].length+'</strong></div><small>'+d[2]+'</small><div class="eff-track"><div style="width:'+pct+'%"></div></div><div class="between"><small>'+fmt(d,v)+' / '+(next===undefined?'MAX':fmt(d,next))+'</small><small>'+(next===undefined?'全段階達成':'次の報酬 ×1.05')+'</small></div></div>';}).join('');}

const autoNoticeIds=['autoBar','autoPromote','autoPoints','autoRebirth','autoAscend','autoAscSpend','autoSkill'];
function cleanAutoNotice(raw){
  const clean=a=>Array.isArray(a)?[...new Set(a.filter(id=>autoNoticeIds.includes(id)))]:[];
  return {seen:clean(raw?.seen),ack:clean(raw?.ack)};
}
function unlockedAutoNoticeIds(s){
  return [...autoStages.filter(st=>st.checkUnlock(s)).map(st=>st.id),
    ...(ascBonuses(s).autoAscendUnlocked?['autoAscend']:[]),
    ...(isAutoAscSpendUnlocked(s)?['autoAscSpend']:[]),
    ...((s.ascensionCount>=1||awLevel('auto',s))?['autoSkill']:[])];
}
function autoNoticePending(s,kind){
  if(activeTrial)return [];
  const n=cleanAutoNotice(s.autoNotice);
  return unlockedAutoNoticeIds(s).filter(id=>!n[kind].includes(id)&&!s.autoSettings?.[id]);
}
const autoGroups={basic:['autoBar','autoPromote'],rebirth:['autoPoints','autoRebirth','autoSkill'],ascend:['autoAscend','autoAscSpend'],battle:[]};
function markAutoNoticeSeen(s,group){
  if(activeTrial)return false;
  const n=cleanAutoNotice(s.autoNotice);
  const next=[...new Set([...n.seen,...unlockedAutoNoticeIds(s).filter(id=>!group||autoGroups[group]?.includes(id))])];
  if(next.length===n.seen.length)return false;
  s.autoNotice={...n,seen:next};return true;
}
function acknowledgeAutoNotice(s,id){
  if(activeTrial||!unlockedAutoNoticeIds(s).includes(id))return;
  const n=cleanAutoNotice(s.autoNotice);
  s.autoNotice={seen:[...new Set([...n.seen,id])],ack:[...new Set([...n.ack,id])]};
}
function autoNewHtml(id){return autoNoticePending(state,'ack').includes(id)?' <span class="auto-new">NEW</span>':'';}
// Research points are derived from permanent records, never awarded repeatedly on render/load.
const researchDefs=[
 ['g1','博麗神社の修行',1,'転生直後の赤バーをLv.5にする'],
 ['g2','白玉楼の記憶',2,'転生直後の赤・青バーをLv.10にする'],
 ['g3','河童の工房',3,'全バーの通常強化費用を10%軽減'],
 ['g4','命蓮寺の修行',5,'転生直後の赤・青・緑バーをLv.10にする'],
 ['g5','夢想の始まり',8,'転生直後の赤・青・緑・黄バーをLv.10にする。昇華結晶+1'],
 ['a1','式神の術式',1,'昇華時に未使用の虹ポイントを10%継承する（端数切り捨て）'],
 ['a2','咲夜の時間術',2,'転生直後の30秒間、全バーの動作速度を2倍にする'],
 ['a3','八雲の演算',3,'自動転生の適応目標を設定可能にする（直近3回の平均報酬）'],
 ['a4','式神の奥義',5,'自動転生設定を2枠保存・復元できる'],
 ['a5','招福の式神',8,'抽選権が10回に達したら自動でまとめて抽選する（ON/OFF可）。昇華結晶+1'],
 ['e1','人里の探索',1,'メダル抽選権チャージ速度 +5%'],
 ['e2','妖精のいたずら',2,'抽選ごとに10%の確率で追加メダル1枚'],
 ['e3','香霖堂の目利き',3,'指定レアリティの抽選重みを2倍にする（確定排出ではない）'],
 ['e4','幻想縁起の知恵',5,'メダルチャージ速度を合計+10%にする'],
 ['e5','異変解決の心得',8,'試練結果画面から同じ試練に再挑戦できる（自動再挑戦は将来対応）。昇華結晶+1']
];
const researchRewards=[['funds',100,1],['funds',200,1],['funds',300,1],['trials',10,1],['trials',25,1],['achievements',50,1],['achievements',100,1]];
function researchTotal(s){if(!(s.ascensionCount>0||s.awakening?.researchCarry>0))return 0;const a=s.achievements||{};return safeCurrency((s.ascensionCount>0?3+Math.max(0,s.ascensionCount-1):0)+(s.awakening?.researchCarry||0)+trainingMedalBonuses(s).research+researchRewards.reduce((sum,[k,t,p])=>sum+((k==='achievements'?achievementCount(a):a[k]||0)>=t?p:0),0));}
function researchPrereq(id){const n=Number(id[1]);return n>1?id[0]+(n-1):null;}
function cleanResearch(s,raw=s.research){const owned=[];let remaining=researchTotal(s);for(const [id,,cost] of researchDefs){if(Array.isArray(raw?.owned)&&raw.owned.includes(id)&&(!researchPrereq(id)||owned.includes(researchPrereq(id)))&&remaining>=cost){owned.push(id);remaining-=cost;}}return {owned,lastTrial:prismTrials.some(t=>t.id===raw?.lastTrial)?raw.lastTrial:'',seen:typeof raw?.seen==='string'?raw.seen:'',adaptive:raw?.adaptive===true,autoDraw:raw?.autoDraw===true,rarity:['N','R','SR','UR'].includes(raw?.rarity)?raw.rarity:'all',presets:Array.from({length:2},(_,i)=>{const p=raw?.presets?.[i];return p&&typeof p==='object'?researchPreset(p):null;})};}
function researchPreset(c){return {...normalizeRebirthConfig(c),rebirthTargetPoints:Math.max(1,Math.min(maxCurrency,Number(c.rebirthTargetPoints)||1)),autoRebirthDelayMs:Math.max(0,Math.min(3600000,Number(c.autoRebirthDelayMs)||0))};}
function researchHas(id,s=state){return !activeTrial&&(s.ascensionCount>0||s.awakening?.researchCarry>0)&&!!s.research?.owned?.includes(id);}
function researchAvailable(s=state){return researchTotal(s)-researchDefs.reduce((n,d)=>n+(s.research?.owned?.includes(d[0])?d[2]:0),0);}
function researchChoices(s=state){if(activeTrial||!(s.ascensionCount||s.awakening?.researchCarry))return [];return researchDefs.filter(([id,,cost])=>!researchHas(id,s)&&(!researchPrereq(id)||researchHas(researchPrereq(id),s))&&researchAvailable(s)>=cost).map(d=>d[0]);}
function buyResearch(id){if(!researchChoices().includes(id))return false;state.research??=cleanResearch(state);state.research.owned.push(id);return true;}
function resetResearch(){if(activeTrial||!(state.ascensionCount||state.awakening?.researchCarry))return false;stopResearchBoost();state.research={...cleanResearch(state),owned:[],seen:'',adaptive:false,autoDraw:false,rarity:'all'};return true;}
function researchStartBars(){if(!researchHas('g1'))return;const count=researchHas('g5')?4:researchHas('g4')?3:researchHas('g2')?2:1;const lv=researchHas('g2')?10:5;for(let i=0;i<count;i++)state.bars[i].level=lv;for(let i=0;i<state.bars.length;i++)state.bars[i].due=isUnlocked(state.bars,i)?period(i):null;}
function researchChargeRate(){return researchHas('e4')?1.1:researchHas('e1')?1.05:1;}
function researchAdaptiveTarget(raw){const h=state.rebirthStats?.history?.slice(-3)||[];return h.length?Math.max(1,Math.ceil(h.reduce((n,x)=>n+x.points/h.length,0))):Math.max(1,Number(raw.rebirthTargetPoints)||1);}
let lastResearchSig='';
function renderResearch(){const el=$('research-tree');if(!el)return;const s=activeTrial?trialSnapshot.state:state;const r=s.research||cleanResearch(s);const total=researchTotal(s),avail=researchAvailable(s),choices=researchChoices(s);$('research-points').textContent=avail+' / '+total+' pt（メダル +'+trainingMedalBonuses(s).research+'・覚醒継承 +'+(s.awakening?.researchCarry||0)+'）';const sig=JSON.stringify([s.ascensionCount>0||s.awakening?.researchCarry>0,total,avail,r.owned,r.adaptive,r.autoDraw,r.rarity,r.presets,choices,!!activeTrial,r.lastTrial]);if(sig===lastResearchSig)return;lastResearchSig=sig;if(!(s.ascensionCount||s.awakening?.researchCarry)){el.innerHTML='<p>初回虹彩昇華で解放されます。</p>';return;}const disabled=activeTrial?' disabled':'';el.innerHTML='<p class="label">初回昇華3pt、以後1回ごとに1pt。霊力e+100/200/300、試練合計Lv.10/25、実績50/100段階で各1pt（各初回のみ）。試練中は研究効果無効。</p><div class="research-routes">'+['g','a','e'].map((route,i)=>'<div class="research-route route-'+route+'"><h3>'+['成長','自動化','探索'][i]+'</h3>'+researchDefs.filter(d=>d[0][0]===route).map(([id,n,c,d])=>'<button type="button" data-research-buy="'+id+'" class="research-node '+(r.owned.includes(id)?'researched':'')+'"'+(choices.includes(id)?'':' disabled')+'><b>'+n+'</b><small>'+d+'</small><span>'+(r.owned.includes(id)?'研究済み':c+' pt')+'</span></button>').join('')+'</div>').join('')+'</div><div class="research-options">'+(r.owned.includes('a3')?'<label><input id="research-adaptive" type="checkbox" '+(r.adaptive?'checked':'')+disabled+'> ポイント指定時に適応目標を使用</label>':'')+(r.owned.includes('a4')?[0,1].map(i=>'<div>設定枠 '+(i+1)+' <button data-research-preset="save'+i+'"'+disabled+'>保存</button> <button data-research-preset="load'+i+'"'+(r.presets[i]&&!activeTrial?'':' disabled')+'>復元</button></div>').join(''):'')+(r.owned.includes('a5')?'<label><input id="research-autodraw" type="checkbox" '+(r.autoDraw?'checked':'')+disabled+'> 招福の式神</label>':'')+(r.owned.includes('e3')?'<label>優先レアリティ <select id="research-rarity"'+disabled+'>'+['all','N','R','SR','UR'].map(x=>'<option value="'+x+'"'+(r.rarity===x?' selected':'')+'>'+(x==='all'?'指定なし':x)+'</option>').join('')+'</select></label>':'')+(r.owned.includes('e5')&&r.lastTrial?'<button id="research-retry"'+disabled+'>前回の試練に再挑戦</button>':'')+'<button id="research-reset"'+disabled+'>研究を振り直す（無料）</button><p class="label">虹彩覚醒：覚醒タブで条件を確認</p></div>';}
function bindResearch(){const el=$('research-tree');if(!el)return;el.addEventListener('click',e=>{const btn=e.target.closest('button');if(!btn||activeTrial)return;const id=btn.dataset.researchBuy,p=btn.dataset.researchPreset;if(id){if(!buyResearch(id))return;}else if(p&&researchHas('a4')){const i=Number(p.at(-1));if(p.startsWith('save'))state.research.presets[i]=researchPreset(state.autoSettings);else if(state.research.presets[i])Object.assign(state.autoSettings,state.research.presets[i]);else return;}else if(btn.id==='research-reset'){openModal({title:'研究の振り直し',body:'すべての研究を解除して研究ポイントを返還します。現在のバーはそのままです。',okText:'振り直す',onConfirm:()=>{resetResearch();save();render();}});return;}else if(btn.id==='research-retry'&&researchHas('e5')&&state.research.lastTrial){startPrismTrial(state.research.lastTrial);}else return;save();render();});el.addEventListener('change',e=>{if(activeTrial)return;const t=e.target;if(t.id==='research-adaptive'&&researchHas('a3'))state.research.adaptive=t.checked;else if(t.id==='research-autodraw'&&researchHas('a5'))state.research.autoDraw=t.checked;else if(t.id==='research-rarity'&&researchHas('e3'))state.research.rarity=['N','R','SR','UR'].includes(t.value)?t.value:'all';else return;save();render();});}

// Progress local to the current ascension; no trial farming.
const skillDefs=[['start','夢符（初動強化）',5,'全バー初期Lv +1'],['exp','修行符（EXP増加）',10,'熟練度EXP +10%'],['cost','工符（費用軽減）',10,'通常強化費用 −2%'],['rank','技符（昇格費用軽減）',5,'昇格費用指数 −0.1'],['rainbow','輪廻符（転生報酬）',10,'転生報酬 +5%'],['funds','霊符（霊力増幅）',10,'霊力 ×1.1']];
const masteryCap=50;
const masteryThreshold=lv=>Math.ceil(100*(1.35**lv-1)/.35);
const skillCost=lv=>lv*(lv+1)/2;
function cleanMastery(raw,history=[],s=null){const runs=Number.isSafeInteger(raw?.runs)&&raw.runs>=0?raw.runs:0;const legacy=!Number.isSafeInteger(raw?.bestPP)||raw.bestPP<0;const bestPP=legacy?(runs?Math.max(0,...history.slice(-runs).map(x=>x.points)):0):raw.bestPP;const r={runs,bestPP,xp:Array.from({length:10},(_,i)=>Math.min(masteryThreshold(50),Math.max(0,Number.isFinite(raw?.xp?.[i])?raw.xp[i]:0))),skills:{},seen:typeof raw?.seen==='string'?raw.seen:''};r.inheritedSP=Number.isSafeInteger(raw?.inheritedSP)?Math.max(0,raw.inheritedSP):0; r.inheritedSP=Math.min(r.inheritedSP,s?.ascensionCount>0?maxCurrency:0);let left=Math.max(r.inheritedSP,skillBudget(bestPP,s));for(const [id,,cap] of skillDefs){let n=legacy?0:Math.min(cap,Math.max(0,Math.floor(Number(raw?.skills?.[id])||0)));while(skillCost(n)>left)n--;r.skills[id]=n;left-=skillCost(n);}return r;}
function skillBudget(pp,s){return safeCurrency(pp*(s?trainingMedalBonuses(s).spPercent:100)/100);}
function masteryBudget(s){return Math.max(s.mastery?.inheritedSP||0,skillBudget(s.mastery?.bestPP||0,s));}
function skillReward(reward,s=state){const best=s.mastery?.bestPP||0;return Math.max(0,Math.max(s.mastery?.inheritedSP||0,skillBudget(Math.max(best,reward),s))-masteryBudget(s));}
function masteryLv(i,s=state){if(!s.mastery?.runs&&!s.mastery?.xp?.some(x=>x>0))return 0;let lo=0,hi=50;while(lo<hi){const m=Math.ceil((lo+hi)/2);if(s.mastery.xp[i]>=masteryThreshold(m))lo=m;else hi=m-1;}return lo;}
function skillLv(id,s=state){return (s.mastery?.runs>=1||s.mastery?.inheritedSP>0)?s.mastery.skills[id]||0:0;}
function skillPoints(s=state){return Math.max(0,masteryBudget(s)-Object.values(s.mastery?.skills||{}).reduce((a,b)=>a+skillCost(b),0));}
function masteryAdd(i,n){if(i<0||i>=(getActiveTrialDef()?.barLimit??defs.length))return;if((!state.mastery?.runs&&!state.mastery?.xp?.some(x=>x>0))||!(n>0))return;const lv=masteryLv(i);state.mastery.xp[i]=Math.min(masteryThreshold(50),state.mastery.xp[i]+n*trainingMedalBonuses(state).xpMul*(1+.1*skillLv('exp'))*(1+.1*geneLevel('crystal',state))*(lv>=30?2:1));}
function masterySpeed(i){const l=masteryLv(i);return .98**l*(l>=25?.8:1);}
function masteryCost(i){const l=masteryLv(i);return .98**l*(l>=10?.8:1)*(l>=20?.8:1)*(1-.02*skillLv('cost'));}
function masteryFunds(){return defs.reduce((n,_,i)=>n+masteryLv(i),0)*Math.log10(1.05)+skillLv('funds')*Math.log10(1.1);}
function masteryStart(){for(let i=0;i<10;i++){if(i>=(getActiveTrialDef()?.barLimit??defs.length)){state.bars[i].due=null;continue;}const l=masteryLv(i);state.bars[i].level=Math.max(state.bars[i].level,(l>=15?10:l>=5?5:0)+skillLv('start'));if(i===(getActiveTrialDef()?.barLimit??defs.length)-2)state.bars[i].level=Math.min(state.bars[i].level,unlockLevel-1);state.bars[i].due=isUnlocked(state.bars,i)?period(i):null;}}
function buySkill(id){const d=skillDefs.find(x=>x[0]===id);if(!d||(state.mastery.runs<1&&!state.mastery.inheritedSP)||skillPoints()<skillLv(id)+1||skillLv(id)>=d[2])return false;state.mastery.skills[id]=(state.mastery.skills[id]||0)+1;return true;}
function autoAllocateSkills(){
  if(activeTrial?.disableAuto||(state.ascensionCount<1&&!awLevel('auto',state))||!state.autoSettings.autoSkill)return 0;
  let count=0;const priority=state.autoSettings.skillStrategy;
  while(count<50){
    const candidates=skillDefs.filter(([id,,cap])=>skillLv(id)<cap&&skillPoints()>=skillLv(id)+1);
    candidates.sort((a,b)=>Number(b[0]===priority)-Number(a[0]===priority)||skillLv(a[0])-skillLv(b[0]));
    if(!candidates.length||!buySkill(candidates[0][0]))break;
    count++;
  }
  return count;
}

let rebSubtab='main';
function setRebSubtab(t){rebSubtab=['main','mastery','skills'].includes(t)?t:'main';for(const n of ['main','mastery','skills']){$('reb-pane-'+n).hidden=n!==rebSubtab;$('reb-tab-'+n).setAttribute('aria-pressed',String(n===rebSubtab));}renderMobileNavBadges();}
let masteryRenderSig='',skillRenderSig='';
function renderMastery(){const m=state.mastery||cleanMastery();const sig=JSON.stringify([m.runs,m.xp.map(Math.floor),m.skills,trainingMedalBonuses(state),!!activeTrial]);if(sig!==masteryRenderSig){masteryRenderSig=sig;const total=defs.reduce((n,_,i)=>n+masteryLv(i),0);$('mastery-list').innerHTML=!m.runs&&!m.xp.some(x=>x>0)?'初回転生で解放': '<p>総合熟練度 Lv.'+total+' · 霊力 ×'+moneyLog(total*Math.log10(1.05))+' · メダルEXP ×'+trainingMedalBonuses(state).xpMul.toFixed(2)+' · 転生EXP +'+trainingMedalBonuses(state).rebirthXp+'</p>'+defs.map((d,i)=>{const l=masteryLv(i),a=masteryThreshold(l),b=masteryThreshold(l+1),v=m.xp[i],pct=l===50?100:Math.min(100,100*(v-a)/(b-a));return '<div class="achievement-item"><div class="between"><b style="color:'+d[1]+'">'+d[0]+'</b><strong>Lv.'+l+' / 50</strong></div><div class="eff-track"><div style="width:'+pct+'%;background:'+d[1]+'"></div></div><small>EXP '+(l===50?'MAX':Math.floor(v-a)+' / '+(b-a))+' · 周期 ×'+masterySpeed(i).toFixed(3)+' · 費用 ×'+masteryCost(i).toFixed(3)+' · 加算 +'+2*l+'%</small></div>';}).join('');}const skillSig=JSON.stringify([m.runs,m.bestPP,m.inheritedSP,m.skills,trainingMedalBonuses(state).spPercent,!!activeTrial]);if(skillSig===skillRenderSig)return;skillRenderSig=skillSig;$('skill-list').innerHTML=!m.runs&&!m.inheritedSP?'初回転生で解放':'<p>残り '+skillPoints()+' SP · 最高獲得PP '+m.bestPP+(activeTrial?'（試練内限定）':'（今回の昇華周期）')+' · 継承 '+(m.inheritedSP||0)+' SP</p><p class="label">最高PP更新差分にメダル補正（×'+(trainingMedalBonuses(state).spPercent/100).toFixed(2)+'）を適用。過去記録にも反映。</p>'+skillDefs.map(([id,n,cap,d])=>'<div class="achievement-item"><div class="between"><b>'+n+'</b><strong>Lv.'+skillLv(id)+' / '+cap+'</strong></div><small>'+d+' / Lv</small><button data-skill="'+id+'" '+(skillPoints()<skillLv(id)+1||skillLv(id)>=cap?'disabled':'')+'>強化（'+(skillLv(id)+1)+' SP）</button></div>').join('');}

const awakeningDefs=[
 ['crystal','神徳（結晶生成）',20,'昇華獲得結晶 +1 / Lv'],['economy','秘宝（結晶費用軽減）',20,'結晶強化費用 ×0.95 / Lv'],
 ['research','幻想縁起の継承',10,'昇華回数由来の研究ptを10% / Lv 継承'],['trial','異変の記憶',10,'各試練Lvを10% / Lv 継承'],
 ['asc','炉心の記憶',10,'各結晶強化Lvを10% / Lv 継承'],['duration','永遠の時術',10,'試練制限時間 +10% / Lv（永続封印を除く）'],
 ['inherit','境界の記憶',10,'幻想継承Lvを10% / Lv 継承'],['auto','式神の覚醒',1,'既存の自動化7種類を早期解放']
];
const geneDefs=[['gen','湧泉の霊脈',50,'エネルギー生成 ×1.5 / Lv'],['growth','大地の霊脈',50,'霊力 ×1.2 / Lv'],['cycle','輪廻の霊脈',50,'転生報酬 +5% / Lv'],['crystal','修行の霊脈',50,'熟練度EXP +10% / Lv'],['time','時の霊脈',50,'全バー周期 ×0.99 / Lv']];
// 弾幕戦: 覚醒データ内に保存する独立した育成システム。
const battleRoutes=[['紅魔星系','火力','#ff929f'],['永夜星系','速度','#80caff'],['守矢星系','報酬','#f5d477'],['幻想星系','メダル','#d3a4ff']];
const battleSkills=[
 ['atk','霊弾強化',50,10,'基本攻撃力 +10'],['power','魔力増幅',50,100,'攻撃力 ×1.15'],['crit','会心の一撃',50,500,'会心率 +1ポイント'],['critD','魔砲修行',30,2500,'会心倍率 +0.1'],['ultimate','極限弾幕',30,12500,'攻撃力 ×1.25'],
 ['speed','高速詠唱',50,10,'攻撃間隔 ×0.97'],['extra','連続弾幕',50,100,'追加攻撃率 +1ポイント'],['time','時間操作',30,500,'攻撃間隔 ×0.98'],['double','二重詠唱',30,2500,'追加攻撃率 +1ポイント'],['instant','瞬速弾幕',20,12500,'攻撃間隔 ×0.95'],
 ['gold','招福',50,10,'獲得G ×1.10'],['offering','お賽銭',50,100,'基本報酬 +5'],['luck','幸運の加護',50,500,'報酬2倍の確率 +1ポイント'],['treasure','宝物発見',30,2500,'獲得G ×1.15'],['fortune','福徳招来',30,12500,'獲得G ×1.25'],
 ['bond','縁結び',50,10,'ドロップ率 +10%（相対）'],['fragment','幻想の欠片',50,100,'追加1枚の確率 +1ポイント（ドロップ時）'],['rare','妖怪の縁',30,500,'SR・URドロップ率 +10%（相対）'],['miracle','奇跡の巡り',30,2500,'ドロップ率 +20%（相対）'],['chronicle','幻想縁起',25,12500,'追加1枚の確率 +2ポイント（ドロップ時）']
];
const battleEnemyIds=[null,null,'rumia','daiyousei','cirno','meiling','chen','patchouli','alice','nitori','keine','youmu','rin','sakuya','reisen','sanae','satori','ran','utsuho','mokou','kanako','suwako','marisa','reimu','remilia','flandre','yuyuko','kaguya','koishi','yukari'];
const battleEnemies=battleEnemyIds.map((id,i)=>({id,name:id?medals.find(m=>m.id===id).name:['毛玉','妖精'][i],hp:Math.round(10*5**Math.min(i,7)*2**Math.max(0,i-7)),reward:Math.round(5*2.5**i),medal:medals.find(m=>m.id===id)||null,spell:medals.find(m=>m.battleOnly&&m.source===id)||null}));
const battleModes={fixed:'固定周回',progress:'自動進行',gold:'戦闘資金効率優先',medal:'メダル効率優先',target:'指定メダル収集',time:'討伐時間指定'};
const battleNum=(v,max=Number.MAX_SAFE_INTEGER)=>Math.max(0,Math.min(max,Number.isFinite(Number(v))?Number(v):0));
function cleanBattle(raw){const r=raw||{},int=(v,max)=>Math.floor(battleNum(v,max)),unlocked=int(r.unlocked,29),enemy=int(r.enemy,unlocked);const levels={};for(let i=0;i<battleSkills.length;i++){const [id,,cap]=battleSkills[i];levels[id]=i%5&&levels[battleSkills[i-1][0]]<5?0:int(r.levels?.[id],cap);}return {gold:int(r.gold),earned:int(r.earned),kills:int(r.kills),drops:int(r.drops),elapsed:battleNum(r.elapsed,1e15),unlocked,enemy,hp:r.hp==null?battleEnemies[enemy].hp:Math.max(1,battleNum(r.hp,battleEnemies[enemy].hp)),phase:battleNum(r.phase,.999999999),running:r.running===true,mode:Object.hasOwn(battleModes,r.mode)?r.mode:'progress',target:int(r.target,29),seconds:Math.max(1,battleNum(r.seconds??10,3600)),auto:r.auto===true,priority:int(r.priority,3),levels,counts:battleEnemies.map((_,i)=>int(r.counts?.[i])),history:Array.isArray(r.history)?r.history.filter(x=>x&&Number.isInteger(x.enemy)&&x.enemy>=0&&x.enemy<30).slice(-10).map(x=>({enemy:x.enemy,gold:int(x.gold),drops:int(x.drops,4),sec:battleNum(x.sec,1e15)})):[],fightSec:battleNum(r.fightSec,1e15)};}
// Awakening and battle achievements use permanent records, separate from spirit-power achievements.
const awAchievementDefs=[
 ['覚醒を巡る者','累計覚醒回数',[1,3,5,10,20,50,100,250,500,1000],a=>a.count],
 ['神秘の結晶','累計獲得覚醒結晶',[10,50,100,250,500,1000,2500],a=>a.crystals+awakeningDefs.reduce((n,[id])=>{for(let i=0;i<(a.abilities[id]||0);i++)n+=awakeningCost(id,i);return n;},0)],
 ['幻想郷の霊脈','霊脈合計Lv',[10,25,50,100,150,200,250],a=>Object.values(a.genes).reduce((n,v)=>n+v,0)]
];
const battleAchievementDefs=[
 ['弾幕修行の始まり','累計討伐数',[10,100,1000,10000,100000,1000000,10000000],b=>b.kills],
 ['異変解決者','突破ステージ',[5,10,15,20,25,30],b=>b.counts.reduce((n,v,i)=>v>0?i+1:n,0)],
 ['守矢の福徳','累計戦闘資金',[100,1000,10000,100000,1e6,1e7,1e8,1e9,1e10,1e12],b=>b.earned],
 ['星空の探究者','弾幕星図合計Lv',[10,25,50,100,200,300,500,700,785],b=>Object.values(b.levels).reduce((n,v)=>n+v,0)],
 ['幻想郷の縁','戦闘メダル獲得数',[1,10,100,1000,10000,100000,1000000],b=>b.drops],
 ...['紅魔の魔術師','永夜の時術師','守矢の信仰者','幻想の収集家'].map((name,r)=>[name,'星系合計Lv',[5,10,25,50,100,150,battleSkills.slice(r*5,r*5+5).reduce((n,d)=>n+d[2],0)],b=>battleSkills.slice(r*5,r*5+5).reduce((n,d)=>n+(b.levels[d[0]]||0),0)])
];
function extraAchievementCount(ds,obj){return ds.reduce((n,d)=>n+d[2].filter(v=>d[3](obj)>=v).length,0);}
function battleAchievementMultiplier(b){return 1.05**extraAchievementCount(battleAchievementDefs,b);}
const extraTitles=[['幻想の覚醒者','初回覚醒',a=>a.count>=1],['境界の超越者','覚醒10回',a=>a.count>=10],['霊脈の導き手','霊脈合計Lv.100',a=>Object.values(a.genes).reduce((n,v)=>n+v,0)>=100],['弾幕の挑戦者','第5戦突破',a=>a.battle.counts[4]>0],['幻想郷の弾幕王','第30戦突破',a=>a.battle.counts[29]>0],['星座の賢者','星図合計Lv.100',a=>Object.values(a.battle.levels).reduce((n,v)=>n+v,0)>=100],['縁の紡ぎ手','戦闘メダル100枚',a=>a.battle.drops>=100]];
let extraAchievementSig='';
function renderExtraAchievements(){const a=(activeTrial?trialSnapshot.state:state).awakening,b=a.battle;const groups=[[awAchievementDefs,a,'覚醒実績',false],[battleAchievementDefs,b,'弾幕戦実績',true]];const sig=JSON.stringify(groups.map(([ds,o])=>ds.map(d=>d[3](o))));if(sig===extraAchievementSig)return;extraAchievementSig=sig; $('extra-achievement-list').innerHTML=groups.map(([ds,o,name,reward])=>'<h3>'+name+' '+extraAchievementCount(ds,o)+' / '+ds.reduce((n,d)=>n+d[2].length,0)+'</h3><p class="label">'+(reward?'戦闘資金 ×'+battleAchievementMultiplier(b).toFixed(3)+'（1段階につき×1.05）':'記録・称号用（霊力倍率には加算しません）')+'</p>'+ds.map(d=>{const v=d[3](o),lv=d[2].filter(x=>v>=x).length,next=d[2][lv],prev=d[2][lv-1]||0;return '<div class="achievement-item"><div class="between"><b>'+d[0]+'</b><strong>Lv.'+lv+' / '+d[2].length+'</strong></div><small>'+d[1]+'</small><div class="eff-track"><div style="width:'+(next?100*(v-prev)/(next-prev):100)+'%"></div></div><small>'+amount(v)+' / '+(next?amount(next):'MAX')+'</small></div>';}).join('')).join('');$('extra-title-list').innerHTML='<h3>覚醒・弾幕戦の称号</h3>'+extraTitles.map(([name,desc,check])=>'<div class="ms-item'+(check(a)?' unlocked':'')+'"><div class="ms-top"><span class="ms-name">'+name+'</span><span class="ms-tag">'+(check(a)?'達成済':'未達成')+'</span></div><div class="ms-desc">'+desc+'</div></div>').join('');}
function battleStats(b,count=state.awakening?.count||0,counts=state.medalCounts){const bm=battleMedalBonuses(counts);const l=id=>b.levels[id]||0,bonus=1+.01*count;return {attack:bm.attack*bonus*(10+10*l('atk'))*1.15**l('power')*1.25**l('ultimate'),interval:Math.max(.05,.97**l('speed')*.98**l('time')*.95**l('instant')/(bonus*bm.speed)),crit:l('crit')*.01,critMul:2+.1*l('critD'),extra:.01*(l('extra')+l('double')),goldMul:bm.gold*battleAchievementMultiplier(b)*1.1**l('gold')*1.15**l('treasure')*1.25**l('fortune'),flat:5*l('offering'),luck:.01*l('luck'),dropMul:1+.1*l('bond')+.2*l('miracle'),rare:.1*l('rare'),extraDrop:.01*l('fragment')+.02*l('chronicle')};}
function battleChance(e,t){return e.medal?Math.min(1,({N:.1,R:.05,SR:.02,UR:.005}[e.medal.rarity]||0)*(t.dropMul+(['SR','UR'].includes(e.medal.rarity)?t.rare:0))):0;}
function battleSpellChance(e,t){return e.spell?Math.min(1,({N:.02,SR:.005,UR:.001}[e.spell.rarity]||0)*(t.dropMul+(['SR','UR'].includes(e.spell.rarity)?t.rare:0))):0;}
function battleReward(e,t){return safeCurrency((e.reward+t.flat)*t.goldMul);}
function battleEstimate(e,t){return Math.max(1,Math.ceil(e.hp/(t.attack*(1+t.crit*(t.critMul-1))*(1+t.extra))))*t.interval;}
// Estimates share the automation formulas; no combat state is mutated.
function battleEfficiencyRows(b,t){return battleEnemies.slice(0,b.unlocked+1).map((e,i)=>{const sec=battleEstimate(e,t),scale=3600/sec,normal=battleChance(e,t)*(1+t.extraDrop)*scale,spell=battleSpellChance(e,t)*(1+t.extraDrop)*scale;return {i,name:e.name,sec,gold:battleReward(e,t)*(1+t.luck)*scale,medal:normal+spell,spell,kills:b.counts[i]||0};});}
function battleEfficiencySummary(h){const sec=h.reduce((n,x)=>n+x.sec,0);return {sec,gold:sec?h.reduce((n,x)=>n+x.gold,0)*3600/sec:0,medal:sec?h.reduce((n,x)=>n+x.drops,0)*3600/sec:0};}
function renderBattleEfficiency(){if(historyMode!=='battle')return;const s=activeTrial?trialSnapshot.state:state,a=s.awakening,b=a?.battle,locked=!a?.count;$('battle-eff-lock').hidden=!locked;$('battle-eff-body').hidden=locked;if(locked||!b)return;const fmt=x=>x>=1e6||x>0&&x<.01?x.toExponential(2):x.toLocaleString('ja-JP',{maximumFractionDigits:2}),rate=(x,sec)=>sec?fmt(x*3600/sec):'--',recent=battleEfficiencySummary(b.history),rows=battleEfficiencyRows(b,battleStats(b,a.count,s.medalCounts)),best=k=>rows.reduce((x,y)=>y[k]>x[k]?y:x),label=r=>'第'+(r.i+1)+'戦 '+r.name;
$('battle-eff-status').textContent=(activeTrial?'試練中：本編の戦闘記録を表示（停止中）':b.running?'自動戦闘中':'自動戦闘停止中')+' ｜ '+battleModes[b.mode];$('battle-eff-time').textContent=formatDuration(b.elapsed);$('battle-eff-kills').textContent=fmt(b.kills)+'体';$('battle-eff-gold').textContent=rate(b.earned,b.elapsed);$('battle-eff-medal').textContent=rate(b.drops,b.elapsed);$('battle-eff-recent-gold').textContent=recent.sec?fmt(recent.gold):'--';$('battle-eff-recent-medal').textContent=recent.sec?fmt(recent.medal):'--';$('battle-eff-best-gold').textContent=label(best('gold'));$('battle-eff-best-medal').textContent=best('medal').medal?label(best('medal')):'対象なし';const bg=best('gold').i,bm=best('medal').medal?best('medal').i:-1,sort=$('battle-eff-sort').value;if(['gold','medal','spell','sec'].includes(sort))rows.sort((x,y)=>(sort==='sec'?x.sec-y.sec:y[sort]-x[sort])||x.i-y.i);$('battle-eff-rows').innerHTML=rows.map(r=>'<tr'+(r.i===b.enemy?' class="current"':'')+'><td>'+label(r)+(r.i===b.enemy?'・現在':'')+(r.i===bg?'・G★':'')+(r.i===bm?'・メダル★':'')+'</td><td>'+fmt(r.sec)+'</td><td>'+fmt(r.gold)+'</td><td>'+fmt(r.medal)+'</td><td>'+fmt(r.spell)+'</td><td>'+fmt(r.kills)+'</td></tr>').join('');$('battle-eff-history').textContent=b.history.slice().reverse().map(h=>battleEnemies[h.enemy].name+' ｜ '+fmt(h.sec)+'秒 ｜ '+fmt(h.gold)+' G ｜ '+h.drops+'枚').join('\n')||'討伐記録なし';}
function battleChoose(b,t=battleStats(b)){if(b.mode==='fixed')return b.enemy;if(b.mode==='progress')return b.unlocked;if(b.mode==='target')return Math.min(Math.max(2,b.target),b.unlocked);let best=0,score=-1;for(let i=0;i<=b.unlocked;i++){const e=battleEnemies[i],sec=battleEstimate(e,t);if(b.mode==='time'){if(sec<=b.seconds)best=i;continue;}const v=b.mode==='gold'?battleReward(e,t)*(1+t.luck)/sec:(battleChance(e,t)+battleSpellChance(e,t))*(1+t.extraDrop)/sec;if(v>score){score=v;best=i;}}return best;}
function battleSelect(b,i){i=Math.max(0,Math.min(b.unlocked,Math.floor(i)));if(i===b.enemy)return;b.enemy=i;b.hp=battleEnemies[i].hp;b.phase=0;b.fightSec=0;}
function battleCost(i,b){return Math.ceil(battleSkills[i][3]*1.5**b.levels[battleSkills[i][0]]);}
function battleAvailable(i,b){return i%5===0||b.levels[battleSkills[i-1][0]]>=5;}
function battleBuy(i,b){if(!Number.isInteger(i)||i<0||i>=battleSkills.length)return false;const [id,,cap]=battleSkills[i],cost=battleCost(i,b);if(!battleAvailable(i,b)||b.levels[id]>=cap||b.gold<cost)return false;b.gold-=cost;b.levels[id]++;return true;}
function battleAuto(b){if(!b.auto)return;for(let k=0;k<300;k++){const order=[b.priority,...[0,1,2,3].filter(x=>x!==b.priority)];let best=-1;for(const r of order){for(let i=r*5;i<r*5+5;i++)if(battleAvailable(i,b)&&b.levels[battleSkills[i][0]]<battleSkills[i][2]&&battleCost(i,b)<=b.gold&&(best<0||battleCost(i,b)<battleCost(best,b)))best=i;if(best>=0)break;}if(best<0||!battleBuy(best,b))break;}}
function battleTick(s,dt,rng=Math.random){if(!s.awakening?.count||!s.awakening.battle?.running||!Number.isFinite(dt)||dt<=0)return;const b=s.awakening.battle;let t=battleStats(b,s.awakening.count,s.medalCounts);b.elapsed+=dt;while(dt>1e-9){const wait=(1-b.phase)*t.interval;if(dt+1e-10<wait){b.phase+=dt/t.interval;b.fightSec+=dt;break;}dt=Math.max(0,dt-wait);b.fightSec+=wait;b.phase=0;const hit=()=>t.attack*(rng()<t.crit?t.critMul:1);b.hp-=hit();if(b.hp>0&&rng()<t.extra)b.hp-=hit();if(b.hp>0)continue;const e=battleEnemies[b.enemy],g=safeCurrency(battleReward(e,t)*(rng()<t.luck?2:1));let drops=0;if(e.medal&&rng()<battleChance(e,t)){drops=1+(rng()<t.extraDrop?1:0);s.medalCounts[e.id]=safeCurrency((s.medalCounts[e.id]||0)+drops);}if(e.spell&&rng()<battleSpellChance(e,t)){const n=1+(rng()<t.extraDrop?1:0);s.medalCounts[e.spell.id]=safeCurrency((s.medalCounts[e.spell.id]||0)+n);drops+=n;}b.gold=safeCurrency(b.gold+g);b.earned=safeCurrency(b.earned+g);b.kills=safeCurrency(b.kills+1);b.drops=safeCurrency(b.drops+drops);b.counts[b.enemy]=safeCurrency(b.counts[b.enemy]+1);b.history.push({enemy:b.enemy,gold:g,drops,sec:b.fightSec});if(b.history.length>10)b.history.shift();b.unlocked=Math.max(b.unlocked,Math.min(29,b.enemy+1));battleAuto(b);t=battleStats(b,s.awakening.count,s.medalCounts);b.enemy=battleChoose(b,t);b.hp=battleEnemies[b.enemy].hp;b.fightSec=0;}}
let battleSelected=0,battleUiSig='',battleTreeSig='';
function renderBattle(){if(!['battle','stars'].includes(awakeningTab))return;const s=state,b=s.awakening?.battle,locked=!s.awakening?.count||!!activeTrial;$('battle-locked').textContent=activeTrial?'試練中は弾幕戦を一時停止します。':locked?'初回虹彩覚醒で解放':'';$('battle-content').hidden=locked;$('stars-content').hidden=locked;$('stars-locked').textContent=$('battle-locked').textContent;if(locked||!b)return;const t=battleStats(b),e=battleEnemies[b.enemy],fmt=x=>x>=1e6?x.toExponential(3):Number(x.toFixed(2)).toLocaleString('ja-JP');if(awakeningTab==='battle'){$('battle-gold').textContent=fmt(b.gold)+' G';$('battle-enemy-name').textContent='第'+(b.enemy+1)+'戦：'+e.name;if($('battle-portrait').dataset.enemy!==String(b.enemy)){$('battle-portrait').dataset.enemy=String(b.enemy);$('battle-portrait').innerHTML=e.medal?'<img src="images/medals/'+e.id+'.webp" alt="">':'<span>✦</span>';}$('battle-hp').textContent='HP '+fmt(b.hp)+' / '+fmt(e.hp);$('battle-hp-fill').style.width=100*b.hp/e.hp+'%';$('battle-attack-fill').style.width=100*b.phase+'%';$('battle-next').textContent='次の攻撃まで '+((1-b.phase)*t.interval).toFixed(2)+' 秒';$('battle-stats').textContent='攻撃力 '+fmt(t.attack)+' ｜ 間隔 '+t.interval.toFixed(3)+'秒 ｜ 平均DPS '+fmt(t.attack*(1+t.crit*(t.critMul-1))*(1+t.extra)/t.interval);$('battle-stats').textContent+=' ｜ 覚醒補正：攻撃力・頻度 各+'+fmt(s.awakening.count)+'%';$('battle-reward').textContent='討伐報酬 '+fmt(battleReward(e,t))+' G ｜ '+(e.medal?e.medal.name+' ['+e.medal.rarity+'] '+(battleChance(e,t)*100).toFixed(2)+'%':'メダルなし')+(e.spell?' ｜ 限定：'+e.spell.name+' '+(battleSpellChance(e,t)*100).toFixed(2)+'%':'')+' ｜ 予想 '+fmt(battleEstimate(e,t))+'秒';$('battle-total').textContent='最高解放 '+(b.unlocked+1)+'/30 ｜ 累計討伐 '+fmt(b.kills)+'体 ｜ 獲得メダル '+fmt(b.drops)+'枚 ｜ 累計G '+fmt(b.earned)+' ｜ G/秒 '+fmt(b.elapsed?b.earned/b.elapsed:0);$('battle-status').textContent=(b.running?'自動戦闘 ON':'自動戦闘 OFF')+' ｜ '+battleModes[b.mode];const sig=JSON.stringify(b.history);if(sig!==battleUiSig){battleUiSig=sig;$('battle-history').textContent=b.history.slice().reverse().map(h=>battleEnemies[h.enemy].name+'：+'+fmt(h.gold)+' G'+(h.drops?' / メダル ×'+h.drops:'')+' / '+fmt(h.sec)+'秒').join('\n')||'まだ討伐記録はありません';}}
else{$('stars-gold').textContent=fmt(b.gold)+' G';$('stars-auto-status').textContent='自動強化 '+(b.auto?'ON':'OFF')+' ｜ '+battleRoutes[b.priority][0]+'優先';const sig=JSON.stringify([b.levels,battleSelected,battleSkills.map((_,i)=>b.gold>=battleCost(i,b))]);if(sig!==battleTreeSig){battleTreeSig=sig;const pos=[[42,42],[27,34],[31,22],[15,15],[30,6],[58,42],[73,34],[69,22],[85,15],[70,6],[42,58],[27,66],[31,78],[15,85],[30,94],[58,58],[73,66],[69,78],[85,85],[70,94]];let lines='';pos.forEach(([x,y],i)=>{const p=i%5?pos[i-1]:[50,50];lines+='<line x1="'+p[0]+'" y1="'+p[1]+'" x2="'+x+'" y2="'+y+'" stroke="'+battleRoutes[Math.floor(i/5)][2]+'" opacity="'+(battleAvailable(i,b)?.8:.22)+'" stroke-width=".35"/>';});$('battle-star-map').innerHTML='<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+lines+'</svg><span class="battle-origin">✦</span>'+pos.map(([x,y],i)=>{const [id,n,cap]=battleSkills[i],lv=b.levels[id],available=battleAvailable(i,b),cls=lv?'owned':available?'available':'locked';return '<button class="battle-star '+cls+(i===battleSelected?' selected':'')+'" style="--star:'+battleRoutes[Math.floor(i/5)][2]+';left:'+x+'%;top:'+y+'%" data-battle-star="'+i+'" aria-label="'+n+' Lv.'+lv+'" aria-pressed="'+(i===battleSelected)+'"><span>✦</span><small>'+lv+'</small></button>';}).join('');const i=battleSelected,[id,n,cap,,desc]=battleSkills[i],lv=b.levels[id],available=battleAvailable(i,b);$('battle-skill-detail').textContent=battleRoutes[Math.floor(i/5)][0]+'：'+n+' Lv.'+lv+' / '+cap+'\n'+desc+' / Lv'+(!available?'\n前提：'+battleSkills[i-1][1]+' Lv.5':'');$('battle-buy').disabled=!available||lv>=cap||b.gold<battleCost(i,b);$('battle-buy').textContent=lv>=cap?'上限到達':fmt(battleCost(i,b))+' Gで強化';}}}
let battleControlSig='';
function renderBattleAutomation(){
  if(autoSubtab!=='battle')return;
  const locked=!state.awakening?.count||!!activeTrial,b=state.awakening?.battle;
  $('auto-battle-lock').textContent=activeTrial?'試練中は弾幕戦を一時停止します。':locked?'初回虹彩覚醒で解放':'';
  $('auto-battle-controls').hidden=locked;
  if(locked||!b)return;
  $('battle-run').textContent=b.running?'自動戦闘 ON（停止）':'自動戦闘 OFF（開始）';
  $('battle-auto').textContent=b.auto?'自動強化 ON':'自動強化 OFF';
  $('battle-run').setAttribute('aria-pressed',String(b.running));$('battle-auto').setAttribute('aria-pressed',String(b.auto));
  const sig=JSON.stringify([b.unlocked,b.enemy,b.mode,b.target,b.seconds,b.priority]);
  if(sig!==battleControlSig){battleControlSig=sig;
    $('battle-enemy').innerHTML=battleEnemies.slice(0,b.unlocked+1).map((v,i)=>'<option value="'+i+'">'+(i+1)+'. '+v.name+'</option>').join('');
    $('battle-enemy').value=String(b.enemy);
    $('battle-target').innerHTML=battleEnemies.slice(0,b.unlocked+1).map((v,i)=>v.medal?'<option value="'+i+'">'+v.name+'</option>':'').join('');
    $('battle-target').value=String(Math.min(Math.max(2,b.target),b.unlocked));
    $('battle-mode').value=b.mode;$('battle-priority').value=String(b.priority);
    $('battle-target').hidden=b.mode!=='target';$('battle-seconds-label').hidden=b.mode!=='time';
  }
  if(document.activeElement!==$('battle-seconds'))$('battle-seconds').value=String(b.seconds);
}
function openBattleAutomation(){setAutoSubtab('battle');const btn=panelButtons.find(x=>x.dataset.panel==='auto');if(btn)btn.onclick();if(typeof $('auto-battle-settings').scrollIntoView==='function')$('auto-battle-settings').scrollIntoView({block:'nearest'});}
function bindBattle(){$('battle-open-auto').onclick=openBattleAutomation;$('stars-open-auto').onclick=openBattleAutomation;const act=fn=>{sync();if(!activeTrial&&state.awakening?.count){fn(state.awakening.battle);save();render();}};$('battle-run').onclick=()=>act(b=>{b.running=!b.running;if(b.running)battleSelect(b,battleChoose(b));});$('battle-enemy').onchange=e=>act(b=>{b.mode='fixed';battleSelect(b,Number(e.target.value));});$('battle-mode').onchange=e=>act(b=>{b.mode=e.target.value;if(b.mode==='target'&&b.target<2)b.target=Math.min(2,b.unlocked);battleSelect(b,battleChoose(b));});$('battle-target').onchange=e=>act(b=>{b.target=Number(e.target.value);battleSelect(b,battleChoose(b));});$('battle-seconds').onchange=e=>act(b=>{b.seconds=Math.max(1,battleNum(e.target.value,3600));battleSelect(b,battleChoose(b));});$('battle-auto').onclick=()=>act(b=>{b.auto=!b.auto;battleAuto(b);});$('battle-priority').onchange=e=>act(b=>{b.priority=Number(e.target.value);battleAuto(b);});$('battle-star-map').addEventListener('click',e=>{const n=e.target.closest('[data-battle-star]');if(n){battleSelected=Number(n.dataset.battleStar);renderBattle();}});$('battle-buy').onclick=()=>act(b=>battleBuy(battleSelected,b));}

function cleanAwakening(raw){const count=safeCurrency(Number(raw?.count)||0), levels=(ds,v)=>Object.fromEntries(ds.map(([id,,cap])=>[id,count?Math.min(cap,safeCurrency(Number(v?.[id])||0)):0]));return {count,battle:cleanBattle(count?raw?.battle:null),readyNotified:count>0||raw?.readyNotified===true,crystals:count?safeCurrency(Number(raw?.crystals)||0):0,energy:count?Math.max(0,Math.min(maxCurrency,Number(raw?.energy)||0)):0,abilities:levels(awakeningDefs,raw?.abilities),genes:levels(geneDefs,raw?.genes),researchCarry:count?safeCurrency(Number(raw?.researchCarry)||0):0,pastAscensions:count?safeCurrency(Number(raw?.pastAscensions)||0):0,pastRebirths:count?safeCurrency(Number(raw?.pastRebirths)||0):0};}
function awLevel(id,s){return s?.awakening?.abilities?.[id]||0;}
function geneLevel(id,s){return s?.awakening?.genes?.[id]||0;}
function geneRate(s){return s.awakening?.count?10*1.5**geneLevel('gen',s):0;}
function trialDuration(tr,s){return Math.round(tr.duration*(tr.seal?1:1+.1*awLevel('duration',s)));}
function awakeningConditions(s){return [['現在霊力指数',Math.max(0,Math.floor(s.fundsLog||0)),100000],['昇華結晶強化合計Lv',ascensionUpgrades.filter(u=>!u.id.startsWith('inherit')).reduce((n,u)=>n+(s.ascUpgrades?.[u.id]||0),0),80],['試練合計Lv',Object.values(cloneTrialProgress(s.trialProgress).bestLevels).reduce((a,b)=>a+b,0),300],['虹彩研究取得数',s.research?.owned?.length||0,15],['弾幕の継承',s.ascUpgrades?.inheritMastery||0,10],['スペルの継承',s.ascUpgrades?.inheritSkill||0,10]];}
function canAwaken(s=state){return !activeTrial&&awakeningConditions(s).every(([,v,m])=>v>=m);}
function awakeningReward(s){return canAwaken(s)?(s.awakening?.count?1:3):0;}
function awakeningCost(id,lv){return id==='auto'?3:lv+1;}
function geneCost(lv){return Math.ceil(100*1.8**lv);}
function buyAwakening(id){const d=awakeningDefs.find(x=>x[0]===id),a=state.awakening;if(activeTrial||!a?.count||!d)return false;const lv=awLevel(id,state),c=awakeningCost(id,lv);if(lv>=d[2]||a.crystals<c)return false;a.crystals-=c;a.abilities[id]=lv+1;return true;}
function buyGene(id){const d=geneDefs.find(x=>x[0]===id),a=state.awakening;if(activeTrial||!a?.count||!d)return false;const lv=geneLevel(id,state),c=geneCost(lv);if(lv>=d[2]||a.energy<c)return false;const before=id==='time'?state.bars.map((_,i)=>period(i)):null;a.energy-=c;a.genes[id]=lv+1;if(before)state.bars.forEach((b,i)=>{if(b.due!==null)b.due=state.time+Math.max(0,b.due-state.time)*period(i)/before[i];});return true;}
function performAwakening(){const reward=awakeningReward(state);if(!reward)return 0;updateAchievements(false);const old=state,a=cleanAwakening(old.awakening);a.count++;a.crystals=safeCurrency(a.crystals+reward);a.pastAscensions=safeCurrency(a.pastAscensions+old.ascensionCount);a.pastRebirths=safeCurrency(a.pastRebirths+old.rebirthCount);a.researchCarry=Math.floor(((old.ascensionCount?old.ascensionCount+2:0)+a.researchCarry)*awLevel('research',old)/10);const up={};for(const u of ascensionUpgrades){const n=Math.floor((old.ascUpgrades[u.id]||0)*awLevel(u.id.startsWith('inherit')?'inherit':'asc',old)/10);if(n)up[u.id]=n;}const tp=awLevel('trial',old)===10?cloneTrialProgress(old.trialProgress):defaultTrialProgress();for(const tr of prismTrials){const lv=Math.floor((old.trialProgress?.bestLevels?.[tr.id]||0)*awLevel('trial',old)/10);tp.bestLevels[tr.id]=lv;if(lv===old.trialProgress?.bestLevels?.[tr.id]&&Number.isFinite(old.trialProgress?.bestPeaks?.[tr.id]))tp.bestPeaks[tr.id]=old.trialProgress.bestPeaks[tr.id];}state={...fresh(),awakening:a,ascUpgrades:up,trialProgress:tp,achievements:{...old.achievements},unlockedMilestones:[...old.unlockedMilestones],medalCounts:{...old.medalCounts},medalTickets:old.medalTickets,medalChargeSec:old.medalChargeSec,autoSettings:{...defaultAutoSettings(),...old.autoSettings},autoNotice:cleanAutoNotice(old.autoNotice),stageHistory:cloneStageHistory(old.stageHistory),rebirthStats:{...cleanRebirthStats(old.rebirthStats),peak:0,below:0},ascStats:{...cleanAscStats(old.ascStats),elapsed:0,partial:false}};state.bars[0].due=period(0);wallTime=state.savedAt;return reward;}
let awakeningTab='main',awSig='',geneSig='';
function setAwakeningTab(t){awakeningTab=t;for(const n of ['main','genes','inherit','battle','stars']){$('aw-pane-'+n).hidden=n!==t;$('aw-tab-'+n).setAttribute('aria-pressed',String(n===t));}}
function renderAwakening(){const a=state.awakening||cleanAwakening(),conditions=awakeningConditions(state),ready=canAwaken(state);$('aw-currency').textContent=a.crystals+' 覚醒結晶 · '+a.count+'回';$('aw-btn').disabled=!ready;$('aw-btn').textContent=ready?'虹彩覚醒 +'+awakeningReward(state)+' 結晶':'虹彩覚醒（条件未達成）';$('aw-conditions').textContent=conditions.map(([n,v,m])=>(v>=m?'✓ ':'○ ')+n+' '+v+' / '+m).join('\n');$('aw-energy').textContent=amount(a.energy)+' エネルギー / 毎秒 '+amount(geneRate(state));const sig=JSON.stringify([a.count,a.crystals,a.abilities,!!activeTrial]);if(sig!==awSig){awSig=sig;for(const [pane,ids] of [['main',['crystal','economy','duration','auto']],['inherit',['research','trial','asc','inherit']]])$('aw-list-'+pane).innerHTML=!a.count?'初回覚醒で解放':awakeningDefs.filter(d=>ids.includes(d[0])).map(([id,n,cap,d])=>{const lv=awLevel(id,state),c=awakeningCost(id,lv);return '<div class="asc-item"><div class="between"><b>'+n+'</b><span>Lv.'+lv+' / '+cap+'</span></div><small>'+d+'</small><button data-aw-buy="'+id+'" '+(activeTrial||lv>=cap||a.crystals<c?'disabled':'')+'>'+ (lv>=cap?'上限到達':c+' 結晶で強化')+'</button></div>';}).join('');}const gs=JSON.stringify([a.count,a.genes,geneDefs.map(([id])=>a.energy>=geneCost(geneLevel(id,state))),!!activeTrial]);if(gs!==geneSig){geneSig=gs;$('aw-list-genes').innerHTML=!a.count?'初回覚醒で解放':geneDefs.map(([id,n,cap,d])=>{const lv=geneLevel(id,state),c=geneCost(lv);return '<div class="asc-item"><div class="between"><b>'+n+'</b><span>Lv.'+lv+' / '+cap+'</span></div><small>'+d+'</small><button data-gene-buy="'+id+'" '+(activeTrial||lv>=cap||a.energy<c?'disabled':'')+'>'+(lv>=cap?'上限到達':amount(c)+' エネルギーで強化')+'</button></div>';}).join('');}}

function fresh(){
  return {
    awakening:cleanAwakening(),mastery:cleanMastery(),research:{owned:[],lastTrial:'',seen:'',adaptive:false,autoDraw:false,rarity:'all',presets:[null,null]},achievements:Object.fromEntries(achievementDefs.map(d=>[d[0],0])),ascStats:cleanAscStats({}),rebirthStats:cleanRebirthStats(),researchBoost:false,cycleVersion:5,fundsLog:zeroLog,time:0,runTime:0,savedAt:Date.now(),
    totalPoints:0,growthLevel:0,speedLevel:0,rankBoostLevel:0,
    rebirthCount:0,ascensionUnlocked:false,ascensionCount:0,ascensionShards:0,ascUpgrades:{},autoAscSpendUnlocked:false,
    unlockedMilestones:[],unlockedAutoStages:[],autoNotice:cleanAutoNotice(),stageHistory:defaultStageHistory(),stageReachedFlags:defaultStageReachedFlags(),
    medalTickets:0,medalChargeSec:0,medalCounts:{},autoSettings:defaultAutoSettings(),
    autoDelayTimers:{rebirthReadyMs:0,ascendReadyMs:0},
    bars:defs.map(([, ,period],i)=>({level:0,rank:0,cycles:0,bonusSteps:0,stepsLog:null,due:i===0?period/gameSpeed:null}))
  };
}
function isUnlocked(bars,i){
  if(activeTrial && bars===state.bars && i>=(getActiveTrialDef()?.barLimit??defs.length))return false;
  for(let j=0;j<i;j++) if(!(bars[j].rank>0)&&bars[j].level<unlockLevel) return false;
  return true;
}
function totalRanks(bars){
  return bars.reduce((sum,b)=>sum+(b.rank||0),0);
}
function unlockedBarCount(bars){
  return bars.filter((_,i)=>bars[i].due!==null).length;
}
function barPeriod(i,level,speedLevel,rank,extraSpeedMul=1,s=state){
  const log = Math.log10(defs[i][2]/gameSpeed) + level*Math.log10(levelSpeedFactor) + speedLevel*Math.log10(.95) + rank*Math.log10(getRankPeriod(s)) + Math.log10(extraSpeedMul);
  return 10**Math.max(Math.log10(minPeriod),Math.min(300,log));
}
function upgradeCostRange(currentLv,count,scaleStep){
  const prefix=n=>{ const q=Math.floor(n/scaleStep), rem=n%scaleStep; return scaleStep*q*(q+1)/2+rem*(q+1); };
  return prefix(currentLv+count)-prefix(currentLv);
}
function parseSaveData(rawInput){
  try{
    const data = typeof rawInput === 'string' ? JSON.parse(rawInput) : JSON.parse(JSON.stringify(rawInput));
    if(data && [data.time,data.savedAt].every(n=>Number.isFinite(n)&&n>=0) &&
       (Number.isFinite(data.fundsLog)||data.fundsLog===null||Number.isFinite(data.funds)&&data.funds>=0) &&
       Array.isArray(data.bars)&&data.bars.length===defs.length&&data.bars.every(bar=>
         bar&&Number.isInteger(bar.level)&&bar.level>=0&&bar.level<=maxLevel&&
         Number.isFinite(bar.cycles)&&bar.cycles>=0&&(bar.due===null||Number.isFinite(bar.due)&&bar.due>=data.time))){
      data.fundsLog=data.fundsLog===null?zeroLog:data.fundsLog??Math.log10(data.funds);
      delete data.funds;
      data.totalPoints ??= data.pointAward ?? 0;
      delete data.pointAward;
      data.growthLevel ??= 0;
      data.speedLevel ??= 0;
      data.rankBoostLevel ??= 0;
      data.rebirthCount = Number.isSafeInteger(data.rebirthCount)&&data.rebirthCount>=0?data.rebirthCount:0;
      data.unlockedMilestones = Array.isArray(data.unlockedMilestones)
        ? Array.from(new Set(data.unlockedMilestones.filter(id=>milestones.some(m=>m.id===id))))
        : [];
      data.unlockedAutoStages = Array.isArray(data.unlockedAutoStages)
        ? Array.from(new Set(data.unlockedAutoStages.map(id=>id==='smartBulk'?'autoBar':id).filter(id=>autoStages.some(st=>st.id===id))))
        : [];
      data.rebirthStats=cleanRebirthStats(data.rebirthStats);
      data.runTime = Number.isFinite(data.runTime)&&data.runTime>=0 ? data.runTime : 0;
      data.ascStats=cleanAscStats(data.ascStats,data.runTime);
      delete data.maxRecordedExp;
      delete data.expHistory;
      const cleanStageHist = defaultStageHistory();
      if(data.stageHistory && typeof data.stageHistory === 'object'){
        for(const sm of stageMilestones){
          if(Array.isArray(data.stageHistory[sm.id])){
            cleanStageHist[sm.id] = data.stageHistory[sm.id]
              .filter(item => item && Number.isFinite(item.sec) && item.sec >= 0)
              .slice(-10)
              .map(item => ({
                sec: item.sec,
                rebirth: Number.isSafeInteger(item.rebirth)&&item.rebirth>=0 ? item.rebirth : 0
              }));
          }
        }
      }
      data.stageHistory = cleanStageHist;
      const allOpenNow = Array.isArray(data.bars) && data.bars.at(-1)?.due !== null;
      const e100Now = Number.isFinite(data.fundsLog) && data.fundsLog >= 100;
      const e2000Now = Number.isFinite(data.fundsLog) && data.fundsLog >= 2000;
      const rawFlags = (data.stageReachedFlags && typeof data.stageReachedFlags === 'object') ? data.stageReachedFlags : {};
      data.stageReachedFlags = {
        all_bars: Boolean(rawFlags.all_bars) || allOpenNow,
        funds_1e100: Boolean(rawFlags.funds_1e100) || e100Now,
        funds_1e2000: Boolean(rawFlags.funds_1e2000) || e2000Now
      };
      delete data.medalSpentPoints;
      data.medalTickets = Number.isInteger(data.medalTickets)&&data.medalTickets>=0
        ? Math.min(maxMedalTickets,data.medalTickets)
        : 0;
      data.medalChargeSec = Number.isFinite(data.medalChargeSec)&&data.medalChargeSec>=0
        ? Math.min(chargeIntervalSec,data.medalChargeSec)
        : 0;
      const cleanMedals={};
      if(data.medalCounts&&typeof data.medalCounts==='object'){
        for(const m of medals){
          const v=data.medalCounts[m.id];
          if(Number.isSafeInteger(v)&&v>0) cleanMedals[m.id]=v;
        }
      }
      data.medalCounts=cleanMedals;
      data.awakening=cleanAwakening(data.awakening);
      data.ascensionCount = Number.isSafeInteger(data.ascensionCount)&&data.ascensionCount>=0 ? data.ascensionCount : 0;
      data.ascensionShards = Number.isSafeInteger(data.ascensionShards)&&data.ascensionShards>=0 ? data.ascensionShards : 0;
      const cleanAscUp = {};
      if(data.ascUpgrades && typeof data.ascUpgrades === 'object'){
        for(const up of ascensionUpgrades){
          const v = data.ascUpgrades[up.id];
          if(Number.isInteger(v) && v > 0) cleanAscUp[up.id] = Math.min(up.maxLv, v);
        }
      }
      data.ascUpgrades = cleanAscUp;
      data.ascensionUnlocked = Boolean(data.ascensionUnlocked) || data.ascensionCount > 0 || data.ascensionShards > 0 || (Number.isFinite(data.fundsLog) && data.fundsLog >= ascensionUnlockLog);
      data.autoAscSpendUnlocked = Boolean(data.autoAscSpendUnlocked) || (Number.isFinite(data.fundsLog) && data.fundsLog >= 1000);
      const rawAuto=(data.autoSettings&&typeof data.autoSettings==='object')?data.autoSettings:{};
      let targetPts = Number.isSafeInteger(rawAuto.rebirthTargetPoints) && rawAuto.rebirthTargetPoints >= 1
        ? rawAuto.rebirthTargetPoints
        : null;
      if(targetPts === null){
        const off = Number.isInteger(rawAuto.rebirthTargetOffset) && rawAuto.rebirthTargetOffset >= 0 ? rawAuto.rebirthTargetOffset : 2;
        const baseMin = Math.max(1, Math.floor((1 + milestoneBonuses(data).rebirthBonus + medalBonuses(data).rebirthBonus) * autoRebirthMultiplier(data) * ascBonuses(data).pointMul));
        targetPts = baseMin + off;
      }
      data.autoSettings={
        autoBar: Boolean(rawAuto.autoBar),
        autoPromote: Boolean(rawAuto.autoPromote),
        autoPoints: Boolean(rawAuto.autoPoints),
        pointStrategy: ['balanced','speed','growth','rank'].includes(rawAuto.pointStrategy) ? rawAuto.pointStrategy : 'balanced',
        autoRebirth: Boolean(rawAuto.autoRebirth),
        ...normalizeRebirthConfig(rawAuto),
        rebirthTargetPoints: targetPts,
        autoAscend: Boolean(rawAuto.autoAscend),
        pauseRebirthForAscend: rawAuto.pauseRebirthForAscend!==false,
        autoAscSpend: Boolean(rawAuto.autoAscSpend),
        autoSkill: Boolean(rawAuto.autoSkill),
        skillStrategy: ['balanced',...skillDefs.map(d=>d[0])].includes(rawAuto.skillStrategy)?rawAuto.skillStrategy:'balanced',
        ascSpendStrategy: ['balanced','exp','rank','cap','point','chrono','promo','inherit'].includes(rawAuto.ascSpendStrategy) ? rawAuto.ascSpendStrategy : 'balanced',
        autoRebirthDelayMs: Number.isFinite(Number(rawAuto.autoRebirthDelayMs)) && Number(rawAuto.autoRebirthDelayMs) >= 0 ? Math.floor(Number(rawAuto.autoRebirthDelayMs)) : 0,
        autoAscendDelayMs: Number.isFinite(Number(rawAuto.autoAscendDelayMs)) && Number(rawAuto.autoAscendDelayMs) >= 0 ? Math.floor(Number(rawAuto.autoAscendDelayMs)) : 0
      };
      const rawTimers = (data.autoDelayTimers && typeof data.autoDelayTimers === 'object') ? data.autoDelayTimers : {};
      data.autoDelayTimers = {
        rebirthReadyMs: Number.isFinite(Number(rawTimers.rebirthReadyMs)) && Number(rawTimers.rebirthReadyMs) >= 0 ? Number(rawTimers.rebirthReadyMs) : 0,
        ascendReadyMs: Number.isFinite(Number(rawTimers.ascendReadyMs)) && Number(rawTimers.ascendReadyMs) >= 0 ? Number(rawTimers.ascendReadyMs) : 0
      };
      const curSpeedCap = speedCap + ascBonuses(data).extraSpeedCap;
      const curRankCap = rankBoostCap + ascBonuses(data).extraRankCap;
      const dataMaxRank = getMaxRank();
      if(!Number.isSafeInteger(data.totalPoints)||data.totalPoints<0) return null;
      if(![data.growthLevel,data.speedLevel,data.rankBoostLevel].every(n=>Number.isSafeInteger(n)&&n>=0) ||
         data.speedLevel>curSpeedCap||data.rankBoostLevel>curRankCap) return null;
      const spent=upgradeCostRange(0,data.growthLevel,5)+upgradeCostRange(0,data.speedLevel,3)+upgradeCostRange(0,data.rankBoostLevel,3);
      if(spent>data.totalPoints) return null;
      data.bars.forEach((bar,i)=>{
        bar.rank=bar.rank??0;
        if(!Number.isSafeInteger(bar.rank)||bar.rank<0) throw new Error('Invalid rank');
        bar.rank=Math.min(dataMaxRank,bar.rank);
        bar.bonusSteps=Number.isFinite(bar.bonusSteps)&&bar.bonusSteps>=0?bar.bonusSteps:0;
        if(data.cycleVersion>=5 && bar.stepsLog!==null && !Number.isFinite(bar.stepsLog)) throw new Error('Invalid stepsLog');
        if(!Number.isFinite(bar.stepsLog)){
          const log=addLogs(Math.log10(bar.cycles),Math.log10(bar.bonusSteps));
          bar.stepsLog=log===zeroLog?null:log;
        }
        if(!isUnlocked(data.bars,i)) bar.due=null;
        else if(bar.due===null) bar.due=data.time+barPeriod(i,bar.level,data.speedLevel,bar.rank,1,data);
      });
      for(const m of milestones){
        if(!data.unlockedMilestones.includes(m.id)&&checkMilestoneCondition(m.id,data)){
          data.unlockedMilestones.push(m.id);
        }
      }
      for(const st of autoStages){
        if(!data.unlockedAutoStages.includes(st.id)&&st.checkCondition(data)){
          data.unlockedAutoStages.push(st.id);
        }
      }
      data.autoNotice=cleanAutoNotice(data.autoNotice);
      for(const id of unlockedAutoNoticeIds(data))if(data.autoSettings?.[id]){
        if(!data.autoNotice.seen.includes(id))data.autoNotice.seen.push(id);
        if(!data.autoNotice.ack.includes(id))data.autoNotice.ack.push(id);
      }
      data.trialProgress=cloneTrialProgress(data.trialProgress);
      data.achievements=normalizeAchievements(data);
      data.research=cleanResearch(data);
      data.researchBoost=data.researchBoost===true&&data.research.owned.includes('a2')&&(data.ascensionCount>0||data.awakening.researchCarry>0)&&data.runTime<30;
      data.mastery=cleanMastery(data.mastery??{runs:data.ascensionCount===0?data.rebirthCount:0},data.rebirthStats.history,data);
      data.cycleVersion=5;
      return data;
    }
  }catch{}
  return null;
}
function load(){
  try {
    const raw=localStorage.getItem(key);
    const parsed=parseSaveData(raw);
    if(raw && !parsed){
      // Preserve rejected local saves rather than silently overwriting the only copy.
      localStorage.setItem(key+'-rejected-'+Date.now(),raw);
      window.alert?.('セーブデータを読み込めませんでした。元データをローカルストレージに退避しました。');
    }
    return parsed || fresh();
  } catch { return fresh(); }
}
let state=load(), wallTime=Date.now(), purchaseMode="1", lastDrawItems=[];
const modeButtons=Array.from(document.querySelectorAll("[data-mode]"));
const panelButtons=Array.from(document.querySelectorAll("[data-panel]"));
for(const n of ['main','genes','inherit','battle','stars'])$('aw-tab-'+n).onclick=()=>setAwakeningTab(n);
$('awakening-card').addEventListener('click',e=>{const b=e.target.closest('[data-aw-buy],[data-gene-buy]');if(!b)return;sync();if(b.dataset.awBuy?buyAwakening(b.dataset.awBuy):buyGene(b.dataset.geneBuy)){save();render();}});
$('aw-btn').onclick=()=>{sync();if(!canAwaken())return;openModal({title:'虹彩覚醒の確認',body:'転生・昇華の育成をリセットします。覚醒能力による継承分、メダル・称号・実績・履歴・自動化設定は維持します。自動化は再解放まで停止し、保存したON/OFF設定で再開します。',sub:'覚醒結晶 +'+awakeningReward(state),okText:'覚醒する',onConfirm:()=>{sync();if(performAwakening()){save();render();}}});};
let ascSubtab='main';
let autoSubtab='basic';
function setAutoSubtab(tab){
  autoSubtab=Object.hasOwn(autoGroups,tab)?tab:'basic';
  for(const name of Object.keys(autoGroups))$('auto-tab-'+name).setAttribute('aria-pressed',String(name===autoSubtab));
  renderAutomation();
  renderMobileNavBadges();
}
for(const name of Object.keys(autoGroups))$('auto-tab-'+name).onclick=()=>setAutoSubtab(name);
const ascMobileLayout=window.matchMedia('(max-width:600px) and (orientation:portrait)');
function setAscSubtab(tab){
  ascSubtab=['main','research','trial','inherit'].includes(tab)?tab:'main';
  for(const name of ['main','research','trial','inherit']){
    $('asc-pane-'+name).hidden=name!==ascSubtab;
    $('asc-tab-'+name).setAttribute('aria-pressed',String(name===ascSubtab));
  }
  renderMobileNavBadges();
}
for(const n of ['main','mastery','skills'])$('reb-tab-'+n).onclick=()=>setRebSubtab(n);
$('skill-list').onclick=e=>{const b=e.target.closest('[data-skill]');if(b){const wasTrial=activeTrial;sync();if(wasTrial!==activeTrial)return;if(buySkill(b.dataset.skill)){save();render();}}};
$('asc-tab-main').onclick=()=>setAscSubtab('main');
$('asc-tab-research').onclick=()=>setAscSubtab('research');
$('asc-tab-trial').onclick=()=>setAscSubtab('trial');
$('asc-tab-inherit').onclick=()=>setAscSubtab('inherit');
panelButtons.forEach(button=>{
  button.onclick=()=>{
    $('game').dataset.mobilePanel=button.dataset.panel;
    panelButtons.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    if(button.dataset.panel==='auto'&&markAutoNoticeSeen(state,autoSubtab))save();
    renderMobileNavBadges();
    if(typeof playSe==='function') playSe('click');
  };
});
const pointModeButtons=Array.from(document.querySelectorAll("[data-point-mode]"));
let pointMode='1';
const stepsLog=bar=>bar.stepsLog===null||bar.stepsLog===undefined?zeroLog:bar.stepsLog;
const factorLog=bar=>bar.due===null?0:addLogs(0,stepsLog(bar)-2);
const payoutExponent=()=>ascBonuses(state).expMul+milestoneBonuses(state).expBonus+medalBonuses(state).expBonus+trialBonuses(state).expBonus;
const payoutLog=()=>state.bars.reduce((sum,bar)=>sum+factorLog(bar),0)*payoutExponent();
const combinedSpeedMul=()=>.99**geneLevel('time',state)*milestoneBonuses(state).speedMul*medalBonuses(state).speedMul*ascBonuses(state).speedMul*trialBonuses(state).speedMul;
const combinedIncLog=()=>Math.log10(milestoneBonuses(state).incMul)+medalBonuses(state).incLog+Math.log10(ascBonuses(state).growthMul)+trialBonuses(state).incLog;
const combinedFundsLog=()=>geneLevel('growth',state)*Math.log10(1.2)+medalBonuses(state).fundsLog+achievementFundsLog()+masteryFunds();
// All amounts are kept in log10 space, just like actual production.
function gainBreakdown(){
  const m=medalBonuses(state), c=collectionBonuses(state), a=ascBonuses(state), t=trialBonuses(state), title=milestoneBonuses(state);
  const bars=state.bars.map((b,i)=>({name:defs[i][0],log:factorLog(b),unlocked:b.due!==null}));
  const base=bars.reduce((sum,b)=>sum+b.log,0), exp=payoutExponent();
  const direct=[['実績',achievementFundsLog()],['メダル',m.fundsLog-c.fundsLog],['コレクション',c.fundsLog],['弾幕熟練度',defs.reduce((n,_,i)=>n+masteryLv(i),0)*Math.log10(1.05)],['転生スペル',skillLv('funds')*Math.log10(1.1)],['幻想の霊脈',geneLevel('growth',state)*Math.log10(1.2)]];
  const exponents=[['基本指数',1],['昇華強化',a.expMul-1],['称号',title.expBonus],['メダル',m.expBonus-c.expBonus],['コレクション',c.expBonus],['試練報酬',t.expBonus]];
  const increments=[['虹ポイント強化',growthMultiplierLog()],['称号',Math.log10(title.incMul)],['メダル',m.incLog-c.incLog],['コレクション',c.incLog],['昇華強化',Math.log10(a.growthMul)],['試練報酬',t.incLog]];
  return {bars,base,exp,direct,exponents,increments,directLog:combinedFundsLog(),total:payoutLog()+combinedFundsLog(),trial:!!activeTrial};
}
let gainDetailLast=0;
function renderGainDetail(force=false){
  if(!force&&!$('gain-detail-dialog').open)return;
  const now=Date.now();if(!force&&now-gainDetailLast<250)return;gainDetailLast=now;
  const g=gainBreakdown(), f=n=>Number(n.toFixed(6)).toLocaleString('ja-JP',{maximumFractionDigits:6}), row=(name,value)=>'<div class="gain-row"><span>'+name+'</span><strong>'+value+'</strong></div>', rows=(data,format)=>data.map(([n,v])=>row(n,format(v))).join('');
  $('gain-detail-body').innerHTML=(g.trial?'<p class="label">試練内の現在の補正を表示しています。</p>':'')+
    '<div class="gain-total"><small>次の満タンで獲得（現在値）</small><strong>'+moneyLog(g.total)+'</strong></div>'+
    '<p class="label">（全バー倍率の積）^獲得指数 × 直接霊力補正</p><h4>① バー倍率</h4>'+g.bars.map(b=>row(b.name,b.unlocked?'×'+moneyLog(b.log):'未解放（×1）')).join('')+row('バー倍率の積','×'+moneyLog(g.base))+
    '<h4>② 獲得指数</h4>'+rows(g.exponents,(v)=>f(v))+row('合計指数',f(g.exp))+row('指数適用後',moneyLog(g.base*g.exp))+
    '<h4>③ 直接霊力補正</h4>'+rows(g.direct,v=>'×'+moneyLog(v))+row('合計補正','×'+moneyLog(g.directLog))+
    '<h4>④ 満タン加算への補正（参考）</h4>'+rows(g.increments,v=>'×'+moneyLog(v))+'<p class="label">加算補正・昇格・熟練度・周期短縮はバーの成長に影響します。上の獲得額に再乗算はしません。実際の満タン処理時には倍率が変化する場合があります。</p>';
}
$('gain-detail-open').onclick=()=>{sync();render();renderGainDetail(true);const d=$('gain-detail-dialog');if(!d.open&&typeof d.showModal==='function')d.showModal();};
$('gain-detail-close').onclick=()=>{const d=$('gain-detail-dialog');if(d.open)d.close();};
$('gain-detail-dialog').addEventListener('click',e=>{if(e.target===$('gain-detail-dialog'))e.target.close();});
const getSpeedCap=()=>speedCap+ascBonuses(state).extraSpeedCap;
const getRankBoostCap=()=>rankBoostCap+ascBonuses(state).extraRankCap;
function researchBoostActive(){return state.researchBoost===true&&researchHas('a2');}
const period=i=>barPeriod(i,state.bars[i].level,state.speedLevel,state.bars[i].rank,combinedSpeedMul()*masterySpeed(i)*(researchBoostActive()?.5:1),state);
function stopResearchBoost(){if(!state.researchBoost)return;const before=state.bars.map((_,i)=>period(i));state.researchBoost=false;state.bars.forEach((b,i)=>{if(b.due!==null)b.due=state.time+Math.max(0,b.due-state.time)*period(i)/before[i];});}
function inheritedRainbowPoints(){return researchHas('a1')?safeCurrency(Math.max(0,points())/10):0;}
const rankMultiplier=()=>(baseRankMultiplier+state.rankBoostLevel*0.05+medalBonuses(state).rankBonus)*(getActiveTrialDef()?.rankBoostMul||1);
const growthMultiplierLog=()=>0.5*Math.log10(1+state.growthLevel);
const incrementLog=bar=>growthMultiplierLog()+combinedIncLog()+bar.rank*Math.log10(rankMultiplier())+Math.log10(1+.02*masteryLv(state.bars.indexOf(bar)));
const canPromote=bar=>!getActiveTrialDef()?.noPromotion&&bar.due!==null&&bar.level===maxLevel&&bar.rank<getMaxRank();
const spentPoints=()=>upgradeCostRange(0,state.growthLevel,5)+upgradeCostRange(0,state.speedLevel,3)+upgradeCostRange(0,state.rankBoostLevel,3);
const points=()=>state.totalPoints-spentPoints();
const canRebirth=()=>state.bars[(getActiveTrialDef()?.barLimit??defs.length)-1].due!==null;
const baseRebirthReward=()=>{
  const logVal=Math.max(0,addLogs(state.fundsLog,0));
  const scaledGain=Math.floor(logVal/5)+Math.floor((logVal**1.35)/25);
  return 1+scaledGain+milestoneBonuses(state).rebirthBonus+medalBonuses(state).rebirthBonus;
};
const rebirthReward=()=>Math.max(1,safeCurrency(baseRebirthReward()*autoRebirthMultiplier(state)*ascBonuses(state).pointMul*trialBonuses(state).pointMul*collectionBonuses(state).pointMul*debugValue('rebirthRewardMultiplier')*(1+.05*skillLv('rainbow'))*(1+.05*geneLevel('cycle',state))));

function showToast(title,sub){
  const area=$('toast-area');
  if(!area) return;
  const el=document.createElement('div');
  el.className='toast';
  el.innerHTML='<b>'+title+'</b><small>'+sub+'</small>';
  area.appendChild(el);
  if(area.children.length>3) area.firstElementChild.remove();
  setTimeout(()=>{
    el.style.transition='opacity .28s ease, transform .28s ease';
    el.style.opacity='0';
    el.style.transform='translateY(-6px)';
    setTimeout(()=>el.remove(),300);
  },3600);
}
function cloneStageHistory(stageHistory){
  const cloned=defaultStageHistory();
  if(stageHistory && typeof stageHistory==='object'){
    for(const sm of stageMilestones){
      if(Array.isArray(stageHistory[sm.id])){
        cloned[sm.id]=stageHistory[sm.id].map(x=>({...x}));
      }
    }
  }
  return cloned;
}
function rebirth(){
  if(!canRebirth()) return 0;
  if(activeTrial){recordTrialPeak();for(const st of autoStages)if(st.checkUnlock(state)&&!state.unlockedAutoStages.includes(st.id))state.unlockedAutoStages.push(st.id);}
  const reward=rebirthReward();
  updateAchievements();
  const oldAchievementCount=achievementCount(state.achievements);
  const achievementRecord={...state.achievements};
  if(!activeTrial)achievementRecord.points=achievementValue(achievementRecord.points+reward);
  const {totalPoints,growthLevel,speedLevel,rankBoostLevel,rebirthCount,ascensionUnlocked,ascensionCount,ascensionShards,ascUpgrades,autoAscSpendUnlocked,unlockedMilestones,unlockedAutoStages,stageHistory,medalTickets,medalChargeSec,medalCounts,autoSettings,trialProgress}=state;
  const stats=recordRebirthStats(state,reward);
  const nextRebirthCount=(rebirthCount||0)+1;
  const mastery=cleanMastery(state.mastery,[],state);mastery.runs++;mastery.bestPP=Math.max(mastery.bestPP,reward);
  state={
    ...fresh(),
    awakening:cleanAwakening(state.awakening),
    achievements:achievementRecord,
    mastery,
    inheritSeen:state.inheritSeen||'',
    research:cleanResearch(state),
    rebirthStats:stats,
    ascStats:cleanAscStats(state.ascStats,state.runTime),
    totalPoints:safeCurrency(totalPoints+reward),
    researchBoost:researchHas('a2'),
    growthLevel,speedLevel,rankBoostLevel,
    rebirthCount:nextRebirthCount,
    ascensionUnlocked:Boolean(ascensionUnlocked),
    ascensionCount:ascensionCount||0,
    ascensionShards:ascensionShards||0,
    ascUpgrades:{...(ascUpgrades||{})},
    autoAscSpendUnlocked:Boolean(autoAscSpendUnlocked),
    unlockedMilestones:[...(unlockedMilestones||[])],
    unlockedAutoStages:[...(unlockedAutoStages||[])],
    autoNotice:cleanAutoNotice(state.autoNotice),
    stageHistory:cloneStageHistory(stageHistory),
    stageReachedFlags:defaultStageReachedFlags(),
    medalTickets:medalTickets||0,
    medalChargeSec:medalChargeSec||0,
    medalCounts:{...(medalCounts||{})},
    autoSettings:{...defaultAutoSettings(),...(autoSettings||{})},
    trialProgress:cloneTrialProgress(trialProgress)
  };
  state.bars[0].due=period(0);
  researchStartBars();
  for(let i=0;i<10;i++)masteryAdd(i,50+trainingMedalBonuses(state).rebirthXp);masteryStart();
  evaluateMilestones(true);
  updateAchievements(true,oldAchievementCount);
  return reward;
}
function inheritedMastery(s){
 const m=s.mastery||cleanMastery(), a=s.ascUpgrades||{};
 const r=cleanMastery();r.xp=m.xp.map(x=>(a.inheritMastery||0)===10?x:Math.floor(x*((a.inheritMastery||0)/10)));
 r.inheritedSP=Math.floor(masteryBudget(s)*((a.inheritSkill||0)/10));
 let left=r.inheritedSP;
 for(const [id] of skillDefs){let lv=m.skills[id]||0;while(skillCost(lv)>left)lv--;r.skills[id]=lv;left-=skillCost(lv);}
 return r;
}
function performAscension(){
  if(!canAscend(state)) return 0;
  const shards=ascensionShardReward(state);
  const ascStats=recordAscStats(state,shards);
  updateAchievements();
  const oldAchievementCount=achievementCount(state.achievements);
  const achievementRecord={...state.achievements};
  achievementRecord.shards=achievementValue(achievementRecord.shards+shards);
  const mastery=inheritedMastery(state);
  const retainedPoints=inheritedRainbowPoints();
  const {rebirthCount,ascensionCount,ascensionShards,ascUpgrades,autoAscSpendUnlocked,unlockedMilestones,unlockedAutoStages,stageHistory,medalTickets,medalChargeSec,medalCounts,autoSettings,trialProgress}=state;
  state={
    ...fresh(),
    awakening:cleanAwakening(state.awakening),
    mastery,
    inheritSeen:state.inheritSeen||'',
    achievements:achievementRecord,
    research:cleanResearch(state),
    rebirthCount:rebirthCount||0,
    ascensionUnlocked:true,
    totalPoints:retainedPoints,
    ascStats,
    rebirthStats:{...cleanRebirthStats(state.rebirthStats),peak:0,below:0},
    ascensionCount:(ascensionCount||0)+1,
    ascensionShards:safeCurrency((ascensionShards||0)+shards),
    ascUpgrades:{...(ascUpgrades||{})},
    autoAscSpendUnlocked:Boolean(autoAscSpendUnlocked),
    unlockedMilestones:[...(unlockedMilestones||[])],
    unlockedAutoStages:[...(unlockedAutoStages||[])],
    autoNotice:cleanAutoNotice(state.autoNotice),
    stageHistory:cloneStageHistory(stageHistory),
    stageReachedFlags:defaultStageReachedFlags(),
    medalTickets:medalTickets||0,
    medalChargeSec:medalChargeSec||0,
    medalCounts:{...(medalCounts||{})},
    autoSettings:{...defaultAutoSettings(),...(autoSettings||{})},
    trialProgress:cloneTrialProgress(trialProgress)
  };
  state.bars[0].due=period(0);
  if(mastery.xp.some(x=>x>0)||mastery.inheritedSP)masteryStart();
  evaluateMilestones(true);
  updateAchievements(true,oldAchievementCount);
  return shards;
}
function buyAscUpgrade(id){
  const up=ascensionUpgrades.find(u=>u.id===id);
  if(!up || activeTrial || (id.startsWith('inherit')&&!state.ascensionCount)) return false;
  const cur=(state.ascUpgrades&&state.ascUpgrades[id])||0;
  if(cur>=up.maxLv) return false;
  const cost=ascUpgradeCost(up,cur,state);
  if((state.ascensionShards||0)<cost) return false;
  state.ascensionShards-=cost;
  if(!state.ascUpgrades) state.ascUpgrades={};
  state.ascUpgrades[id]=cur+1;
  if(id==='chronoCore'){
    state.bars.forEach(bar=>{
      if(bar.due!==null) bar.due=state.time+(bar.due-state.time)*0.75;
    });
  } else if(id==='promoRelax'){
    const ratio=(getRankPeriod(state)/getRankPeriod({ascUpgrades:{...(state.ascUpgrades||{}),promoRelax:cur}}));
    state.bars.forEach(bar=>{
      if(bar.due!==null && bar.rank>0) bar.due=state.time+(bar.due-state.time)*(ratio**bar.rank);
    });
  }
  return true;
}
function pointQuote(kind){
  const currentLv=kind==='growth'?state.growthLevel:kind==='speed'?state.speedLevel:state.rankBoostLevel;
  const cap=kind==='speed'?getSpeedCap():kind==='rank'?getRankBoostCap():Infinity;
  const scaleStep=kind==='growth'?5:3;
  const room=cap-currentLv;
  if(room<=0) return {count:0,cost:0};
  const avail=points();
  if(pointMode==='max'){
    let lo=0, hi=Math.min(room,avail);
    while(lo<hi){
      const mid=lo+Math.ceil((hi-lo)/2);
      if(upgradeCostRange(currentLv,mid,scaleStep)<=avail) lo=mid; else hi=mid-1;
    }
    return {count:lo,cost:upgradeCostRange(currentLv,lo,scaleStep)};
  }
  const count=Math.min(room,Number(pointMode));
  const cost=upgradeCostRange(currentLv,count,scaleStep);
  return {count,cost};
}
function spendPoint(kind){
  const {count,cost}=pointQuote(kind);
  if(count<1||points()<cost) return 0;
  if(kind==='growth') state.growthLevel+=count;
  if(kind==='rank') state.rankBoostLevel+=count;
  if(kind==='speed'){
    state.speedLevel+=count;
    const reduction=.95**count;
    state.bars.forEach(bar=>{
      if(bar.due!==null) bar.due=state.time+(bar.due-state.time)*reduction;
    });
  }
  return count;
}
// Each level purchase or free promotion is one action. Full ranks use a
// geometric sum in log space, avoiding loops over thousands of promotions.
const rankStride=maxLevel+1;
function buildLevelCostPrefixes(){return defs.map(d=>{
  const sums=[0];
  for(let lv=0;lv<maxLevel;lv++) sums.push(sums[lv]+Math.ceil(d[3]*levelCostGrowth**lv));
  return sums;
});}
let levelCostPrefixes=buildLevelCostPrefixes();
function barPurchaseCost(i,start,end,rankExp,discountLog){
  if(end<=start) return zeroLog;
  const first=Math.floor(start/rankStride), last=Math.floor(end/rankStride);
  const from=start%rankStride, to=end%rankStride, prefix=levelCostPrefixes[i];
  const segment=(rank,l,r)=>r>l?rank*rankExp+Math.log10(prefix[r]-prefix[l]):zeroLog;
  if(first===last) return segment(first,from,to)+discountLog;
  let total=addLogs(segment(first,from,maxLevel),segment(last,0,to));
  const full=last-first-1;
  if(full>0){
    const x=rankExp*Math.LN10;
    const geometric=(Math.log(-Math.expm1(-full*x))-Math.log(-Math.expm1(-x)))/Math.LN10;
    total=addLogs(total,(last-1)*rankExp+Math.log10(prefix[maxLevel])+geometric);
  }
  return total+discountLog;
}
function quote(i,mode=purchaseMode,allowPromote=true){
  const bar=state.bars[i];
  const empty={count:0,costLog:zeroLog,rank:bar.rank,level:bar.level,promotions:0,levels:0};
  if(bar.due===null) return empty;
  const start=bar.rank*rankStride+bar.level;
  const endLimit=allowPromote&&!getActiveTrialDef()?.noPromotion?getMaxRank()*rankStride+maxLevel:bar.rank*rankStride+maxLevel;
  let hi=Math.min(endLimit-start,mode==='max'?Infinity:Number(mode));
  if(!Number.isSafeInteger(hi)||hi<=0) return empty;
  const rankExp=ascBonuses(state).rankCostExp+(getActiveTrialDef()?.rankCostAdd||0)-.1*skillLv('rank');
  const discountLog=Math.log10(medalBonuses(state).costDisc*(researchHas('g3')?.9:1)*masteryCost(i));
  const cost=n=>barPurchaseCost(i,start,start+n,rankExp,discountLog);
  if(mode==='max'){
    let lo=0;
    while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(cost(mid)<=state.fundsLog)lo=mid;else hi=mid-1;}
    hi=lo;
  }
  if(!hi) return {...empty,costLog:cost(1)};
  const end=start+hi,rank=Math.floor(end/rankStride),level=end%rankStride;
  const promotions=rank-bar.rank;
  return {count:hi,costLog:cost(hi),rank,level,promotions,levels:hi-promotions};
}
function addCycles(bar,count,incLog=incrementLog(bar)){
  masteryAdd(state.bars.indexOf(bar),count);
  bar.cycles=Math.min(valueLimit,bar.cycles+count);
  bar.stepsLog=addLogs(stepsLog(bar),Math.log10(count)+incLog);
  // Legacy fields remain finite; stepsLog is authoritative in version 5.
  bar.bonusSteps=Math.min(valueLimit,Math.max(0,10**Math.min(Math.log10(valueLimit),bar.stepsLog)-bar.cycles));
}
function recordStageMilestones(atRunTime){
  if(activeTrial)return;
  if(!state.stageHistory || typeof state.stageHistory !== 'object'){
    state.stageHistory = defaultStageHistory();
  }
  if(!state.stageReachedFlags || typeof state.stageReachedFlags !== 'object'){
    state.stageReachedFlags = defaultStageReachedFlags();
  }
  const conditions = {
    all_bars: canRebirth(),
    funds_1e100: Number.isFinite(state.fundsLog) && state.fundsLog >= 100,
    funds_1e2000: Number.isFinite(state.fundsLog) && state.fundsLog >= 2000
  };
  for(const sm of stageMilestones){
    if(conditions[sm.id] && !state.stageReachedFlags[sm.id]){
      state.stageReachedFlags[sm.id] = true;
      if(!Array.isArray(state.stageHistory[sm.id])) state.stageHistory[sm.id] = [];
      state.stageHistory[sm.id].push({
        sec: Math.max(0, atRunTime || 0),
        rebirth: state.rebirthCount || 0
      });
      if(state.stageHistory[sm.id].length > 10){
        state.stageHistory[sm.id] = state.stageHistory[sm.id].slice(-10);
      }
    }
  }
}
function advance(seconds, countCharge=true){
  if(!Number.isFinite(seconds)||seconds<=0) return;
  if(researchBoostActive()){
    const remaining=Math.max(0,30-state.runTime);
    if(seconds>=remaining){if(remaining>0)advanceCore(remaining,countCharge);stopResearchBoost();if(seconds>remaining)advanceCore(seconds-remaining,countCharge);return;}
  }
  advanceCore(seconds,countCharge);
}
function advanceCore(seconds,countCharge){
  if(!activeTrial){if(state.awakening?.count)state.awakening.energy=Math.min(maxCurrency,state.awakening.energy+seconds*geneRate(state));state.ascStats??=cleanAscStats(null,state.runTime);state.ascStats.elapsed+=seconds;}
  const oldAchievementSeconds=state.achievements?.seconds||0;
  const oldAchievementCount=achievementCount(state.achievements);
  if(countCharge && seconds>0){
    tickMedalCharge(seconds,true);
  }
  for(const bar of state.bars) if(bar.due!==null) bar.due-=state.time;
  state.time=0;
  const periods=state.bars.map((_,i)=>period(i));
  state.bars.forEach((bar,i)=>{if(bar.due!==null) bar.due=Math.max(0,Math.min(bar.due,periods[i]));});
  const fundsGainLog=combinedFundsLog();
  const exponent=payoutExponent();
  const increments=state.bars.map(incrementLog);
  const estimated=state.bars.reduce((sum,bar,i)=>bar.due===null?sum:sum+(bar.due>seconds?0:1+Math.floor((seconds-bar.due)/periods[i])),0);
  if(estimated>3900){
    const slices=32;
    const dt=seconds/slices;
    for(let slice=0;slice<slices;slice++){
      const counts=state.bars.map((bar,i)=>{
        if(bar.due===null) return 0;
        if(bar.due>dt){bar.due-=dt;return 0;}
        const elapsed=dt-bar.due;
        const count=1+Math.floor(elapsed/periods[i]);
        bar.due=periods[i]-elapsed%periods[i];
        return count;
      });
      const averageLog=state.bars.map((bar,i)=>
        addLogs(factorLog(bar),Math.log10(counts[i])+increments[i]-Math.log10(200)));
      const totalLog=counts.reduce((sum,count,i)=>{
        if(!count) return sum;
        const ownBeforeLog=addLogs(factorLog(state.bars[i]),
          Math.log10(count-1)+increments[i]-Math.log10(200));
        const rewardLog=averageLog.reduce((productLog,value,j)=>productLog+(i===j?ownBeforeLog:value),0)*exponent+Math.log10(count)+fundsGainLog;
        return addLogs(sum,rewardLog);
      },zeroLog);
      state.fundsLog=addLogs(state.fundsLog,totalLog);recordTrialPeak();
      state.runTime=(state.runTime||0)+dt;
      state.bars.forEach((bar,i)=>{if(counts[i]) addCycles(bar,counts[i],increments[i]);});
    }
    recordStageMilestones(state.runTime);
    evaluateMilestones(true);
    if(!activeTrial){battleTick(state,seconds);state.achievements.seconds=achievementValue(oldAchievementSeconds+seconds);updateAchievements(true,oldAchievementCount);}
    return;
  }
  let consumed=0, steps=0;
  while(steps<4000){
    let first=0;
    for(let i=1;i<state.bars.length;i++){
      const due=state.bars[i].due;
      if(due!==null&&due<state.bars[first].due) first=i;
    }
    const bar=state.bars[first];
    if(bar.due===null||bar.due>seconds) break;
    const stepDt=Math.max(0,bar.due-consumed);
    if(stepDt>0){
      state.runTime=(state.runTime||0)+stepDt;
      consumed=bar.due;
    }
    const rewardLog=state.bars.reduce((sum,b)=>sum+factorLog(b),0)*exponent+fundsGainLog;
    state.fundsLog=addLogs(state.fundsLog,rewardLog);recordTrialPeak();
    addCycles(bar,1,increments[first]);
    bar.due+=periods[first];
    steps++;
  }
  const remDt=Math.max(0,seconds-consumed);
  if(remDt>0) state.runTime=(state.runTime||0)+remDt;
  for(const bar of state.bars) if(bar.due!==null) bar.due=Math.max(0,bar.due-seconds);
  recordStageMilestones(state.runTime);
  evaluateMilestones(true);
  if(!activeTrial){battleTick(state,seconds);state.achievements.seconds=achievementValue(oldAchievementSeconds+seconds);updateAchievements(true,oldAchievementCount);}
}
function sync(){
  if(debugMode){
    const now=Date.now();
    let remaining=Math.min(50,Math.max(0,(now-wallTime)/1000)*debugConfig.speed);
    wallTime=now;
    while(remaining>1e-9){
      const dt=Math.min(0.5,remaining,activeTrial?activeTrial.remaining:Infinity);
      if(dt>0) advance(dt,!activeTrial);
      if(activeTrial){
        activeTrial.remaining=Math.max(0,activeTrial.remaining-dt);
        if(activeTrial.remaining<=1e-9){finishPrismTrial(false);wallTime=now;break;}
      }
      runAutomation(dt*1000);
      remaining-=dt;
      if(dt<=0)break;
    }
    wallTime=now;
    return;
  }
  const now=Date.now();
  const dt=Math.min(maxOffline,Math.max(0,(now-wallTime)/1000));
  const simulatedDt=activeTrial?Math.min(dt,activeTrial.remaining):dt;
  advance(simulatedDt,!activeTrial);
  if(activeTrial){
    activeTrial.remaining = Math.max(0, activeTrial.remaining - Math.max(0, dt));
    if(activeTrial.remaining <= 0){
      const msg = finishPrismTrial(false);
      if(msg) $('bulk-result').textContent = msg;
      wallTime = now;
      return;
    }
  }
  runAutomation(dt * 1000);
  wallTime=now;
}
function upgrade(i,mode=purchaseMode,allowPromote=true){
  const bar=state.bars[i], q=quote(i,mode,allowPromote);
  if(!q.count||state.fundsLog<q.costLog) return 0;
  const fraction=Math.max(0,Math.min(1,(bar.due-state.time)/period(i)));
  updateAchievements();
  const oldAchievementCount=achievementCount(state.achievements);
  achievementAdd('promotions',q.promotions);achievementAdd('levels',q.levels);masteryAdd(i,q.promotions*100+q.levels*5);
  recordTrialPeak();state.fundsLog=subtractLogs(state.fundsLog,q.costLog);
  bar.rank=q.rank;
  bar.level=q.level;
  bar.due=state.time+fraction*period(i);
  for(let j=i+1;j<state.bars.length && isUnlocked(state.bars,j);j++){
    const next=state.bars[j];
    if(next.due===null) next.due=state.time+period(j);
  }
  recordStageMilestones(state.runTime || 0);
  evaluateMilestones(true);
  updateAchievements(true,oldAchievementCount);
  return q.count;
}
function applyBarPurchase(i,mode=purchaseMode,allowPromote=true){
  const oldRank=state.bars[i].rank;
  const purchased=upgrade(i,mode,allowPromote);
  if(purchased&&state.bars[i].rank>oldRank){
    effect($('row'+i),[
      {boxShadow:'inset 0 0 45px var(--accent), 0 0 22px var(--accent)',borderColor:'var(--tone)'},
      {boxShadow:'inset 0 0 0 transparent, 0 0 0 transparent',borderColor:''}
    ],680);
  }
  return purchased;
}
function smartQuoteMax(i){ return quote(i,'max'); }
function buyAll(){
  for(let i=0;i<defs.length;i++) applyBarPurchase(i);
}
function spendSinglePointByStrategy(strategy){
  if(points()<=0) return false;
  const canS = state.speedLevel < getSpeedCap();
  const canR = state.rankBoostLevel < getRankBoostCap();
  const costG = 1 + Math.floor(state.growthLevel / 5);
  const costS = canS ? 1 + Math.floor(state.speedLevel / 3) : Infinity;
  const costR = canR ? 1 + Math.floor(state.rankBoostLevel / 3) : Infinity;
  const order = strategy==='speed' ? ['speed','growth','rank']
              : strategy==='growth' ? ['growth','speed','rank']
              : strategy==='rank' ? ['rank','speed','growth']
              : ['speed','growth','rank'];
  if(strategy==='balanced'){
    const candidates = [
      {kind:'speed', cost:costS},
      {kind:'growth', cost:costG},
      {kind:'rank', cost:costR}
    ].filter(c => c.cost <= points()).sort((a,b)=>a.cost-b.cost);
    if(!candidates.length) return false;
    const pick = candidates[0].kind;
    if(pick==='growth') state.growthLevel++;
    else if(pick==='rank') state.rankBoostLevel++;
    else if(pick==='speed'){
      state.speedLevel++;
      state.bars.forEach(bar=>{ if(bar.due!==null) bar.due=state.time+(bar.due-state.time)*0.95; });
    }
    return true;
  }
  for(const kind of order){
    const cost = kind==='growth'?costG:kind==='speed'?costS:costR;
    if(cost <= points()){
      if(kind==='growth') state.growthLevel++;
      else if(kind==='rank') state.rankBoostLevel++;
      else if(kind==='speed'){
        state.speedLevel++;
        state.bars.forEach(bar=>{ if(bar.due!==null) bar.due=state.time+(bar.due-state.time)*0.95; });
      }
      return true;
    }
  }
  return false;
}
function getAutoTimers(){
  if(!state.autoDelayTimers || typeof state.autoDelayTimers !== 'object'){
    state.autoDelayTimers = { rebirthReadyMs: 0, ascendReadyMs: 0 };
  }
  return state.autoDelayTimers;
}
function runAutomation(dtMs=0){
  
  if(activeTrial && activeTrial.disableAuto) return;
  if(researchHas('a5')&&state.research.autoDraw&&state.medalTickets>=maxMedalTickets)drawMedals(maxMedalTickets);
  const cfg = state.autoSettings || defaultAutoSettings();
  const timers = getAutoTimers();
  const autoBar=autoStages[0].checkUnlock(state)&&cfg.autoBar;
  const autoPromote=autoStages[1].checkUnlock(state)&&cfg.autoPromote;
  for(let i=0;i<defs.length;i++){
    if(autoBar) applyBarPurchase(i,'max',autoPromote);
    else if(autoPromote&&canPromote(state.bars[i])) applyBarPurchase(i,'1');
  }
  if(autoStages[2].checkUnlock(state) && cfg.autoPoints){
    let guard=0;
    while(points()>0 && guard<100){
      if(!spendSinglePointByStrategy(cfg.pointStrategy)) break;
      guard++;
    }
  }
  if(autoAllocateSkills())save();
  updateRebirthEfficiency(dtMs);
  const prioritizeAscend = !activeTrial && !canAwaken(state) && ascBonuses(state).autoAscendUnlocked && cfg.autoAscend && cfg.pauseRebirthForAscend;
  const ascendReadyNow = !activeTrial && !canAwaken(state) && ascBonuses(state).autoAscendUnlocked && cfg.autoAscend && canAscend(state);
  const canAutoRebirth = !canAwaken(state) && !prioritizeAscend && !ascendReadyNow && autoStages[3].checkUnlock(state) && cfg.autoRebirth && canRebirth();
  const targetPts = Math.max(1, Number(cfg.rebirthTargetPoints) || 1);
  const rebirthMet = canAutoRebirth && rebirthCondition(cfg);
  if(rebirthMet){
    timers.rebirthReadyMs = (timers.rebirthReadyMs || 0) + Math.max(0, dtMs);
    const delayMs = Math.max(0, Number(cfg.autoRebirthDelayMs) || 0);
    if(timers.rebirthReadyMs >= delayMs){
      timers.rebirthReadyMs = 0;
      const got = rebirth();
      if(got > 0){
        $('bulk-result').textContent = '自動転生で虹ポイントを ' + got + ' pt 獲得しました。';
      }
    }
  } else {
    timers.rebirthReadyMs = 0;
  }
  const canAutoAscend = !canAwaken(state) && ascBonuses(state).autoAscendUnlocked && cfg.autoAscend && canAscend(state);
  const ascendMet = canAutoAscend;
  if(ascendMet){
    timers.ascendReadyMs = (timers.ascendReadyMs || 0) + Math.max(0, dtMs);
    const delayMs = Math.max(0, Number(cfg.autoAscendDelayMs) || 0);
    if(timers.ascendReadyMs >= delayMs){
      timers.ascendReadyMs = 0;
      const gotShards = performAscension();
      if(gotShards > 0){
        $('bulk-result').textContent = '自動昇華で昇華結晶を ' + gotShards + ' 個獲得しました！';
      }
    }
  } else {
    timers.ascendReadyMs = 0;
  }
  if(autoAllocateSkills())save();
  if(!activeTrial && isAutoAscSpendUnlocked(state) && cfg.autoAscSpend){
    let spentAny = false;
    let guard = 0;
    while(guard < 150){
      if(!spendSingleShardByStrategy(cfg.ascSpendStrategy)) break;
      spentAny = true;
      guard++;
    }
    if(spentAny){
      save();
    }
  }
}
function save(){
  try{
    if(activeTrial && trialSnapshot){
      const baseToSave = {
        ...JSON.parse(JSON.stringify(trialSnapshot.state)),
        trialProgress: cloneTrialProgress(trialSnapshot.state.trialProgress),
        savedAt: Date.now()
      };
      localStorage.setItem(key, JSON.stringify(baseToSave));
      return;
    }
    updateAchievements(false);
    state.savedAt=wallTime;
    localStorage.setItem(key,JSON.stringify(state));
  }catch{}
}
function moneyLog(value){
  if(value===zeroLog) return money(0);
  if(!Number.isFinite(value)) return '計算範囲外';
  if(value<3) return money(10**value);
  let exponent=Math.floor(value);
  let mantissa=(10**(value-exponent)).toFixed(3);
  if(mantissa==='10.000'){
    mantissa='1.000';
    exponent++;
  }
  return mantissa+'e+'+exponent;
}
const amount=n=>n>=1000?n.toExponential(3):String(n);
const money=n=>n>=1000?n.toExponential(3):n.toLocaleString('ja-JP',{minimumFractionDigits:2,maximumFractionDigits:2});
$('bars').innerHTML=defs.map(([name,color],i)=>{
  const paint=i===9?'linear-gradient(90deg,#ff808b,#ffe37c,#84e3a0,#79b9ff,#d2a7ff)':color;
  return '<div class="row" id="row'+i+'" style="--tone:'+color+';--paint:'+paint+'"><div><b>バー'+name+
    '</b><small id="lv'+i+'"></small></div><div><div class="meter" id="meter'+i+'" aria-hidden="true"><div class="fill" id="fill'+i+
    '"></div></div><small class="readout"><span id="time'+i+'"></span><span id="mul'+i+'"></span></small></div>'+
    '<button class="buy" aria-label="バー'+name+'を強化" id="buy'+i+'"><span id="action'+i+'"></span><small id="cost'+i+'"></small></button></div>';
}).join('');
$('equation').innerHTML=defs.map(([name,color],i)=>'<span class="factor" style="--tone:'+color+'"><span>'+name+
  '</span> <b id="factor'+i+'"></b></span>').join(' × ');
const seenCycles=state.bars.map(bar=>bar.cycles);
const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
function effect(element,frames,duration){
  if(!reduceMotion.matches&&element.animate) element.animate(frames,{duration,easing:'ease-out'});
}
let modalAction=null, lastFocus=null;
function openModal({title,body,sub='',okText='実行',danger=false,onConfirm}){
  lastFocus=document.activeElement;
  $('modal-title').textContent=title;
  $('modal-body').textContent=body;
  $('modal-sub').textContent=sub;
  $('modal-sub').hidden=!sub;
  $('modal-ok').textContent=okText;
  $('modal-ok').classList.toggle('danger',danger);
  $('modal-dialog').classList.toggle('danger-dialog',danger);
  modalAction=onConfirm;
  $('modal-backdrop').hidden=false;
  $('modal-ok').focus();
}
function closeModal(){
  if($('modal-backdrop').hidden) return;
  $('modal-backdrop').hidden=true;
  modalAction=null;
  if(lastFocus&&typeof lastFocus.focus==='function') lastFocus.focus();
}
$('modal-cancel').onclick=closeModal;
$('modal-backdrop').onclick=e=>{ if(e.target===$('modal-backdrop')) closeModal(); };
$('modal-ok').onclick=()=>{
  const fn=modalAction;
  closeModal();
  if(fn) fn();
};
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('modal-backdrop').hidden){
    e.preventDefault();
    closeModal();
  }
});
function formatTimer(sec){
  const rem=Math.max(0,Math.ceil(sec));
  const m=Math.floor(rem/60);
  const s=rem%60;
  return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
}

function renderRoadmap(){
  const base=activeTrial&&trialSnapshot?trialSnapshot.state:state;
  const allBarsOpen = base.bars[defs.length-1].due!==null;
  const hasRebirthed = (base.rebirthCount||0) >= 1;
  const autoCount = autoUnlockedCount(base);
  const r1 = $('road-1'), r2 = $('road-2'), r3 = $('road-3');
  if(!r1) return;

  r1.classList.toggle('is-done', hasRebirthed);
  r1.classList.toggle('is-active', !hasRebirthed);
  $('road-st-1').textContent = hasRebirthed
    ? '転生 ' + base.rebirthCount + '回'
    : allBarsOpen
      ? '転生可能'
      : unlockedBarCount(base.bars) + ' / 10 色';

  const stage2Unlocked = autoCount >= 1;
  r2.classList.toggle('is-done', autoCount >= autoStages.length);
  r2.classList.toggle('is-active', stage2Unlocked && autoCount < autoStages.length);
  $('road-st-2').textContent = stage2Unlocked
    ? '解放 ' + autoCount + ' / ' + autoStages.length
    : '初回転生で①解放';

  const ascUnlocked = isAscensionUnlocked(base);
  const ascCnt = base.ascensionCount || 0;
  r3.classList.toggle('is-done', ascCnt >= 1);
  r3.classList.toggle('is-active', ascUnlocked && ascCnt === 0);
  $('road-st-3').textContent = ascCnt >= 1
    ? '昇華 ' + ascCnt + '回' + (base.awakening?.count?'（覚醒周期）':'')
    : ascUnlocked
      ? '昇華可能'
      : 'e+100で解放';

  // 試練内の一時データではなく本編の覚醒進捗を表示する。
  const r4=$('road-4');
  if(!r4)return;
  const conditions=awakeningConditions(base);
  const done=conditions.filter(([,v,m])=>v>=m).length;
  const count=base.awakening?.count||0;
  const ready=canAwaken(base);
  r4.classList.toggle('is-done',count>0||ready);
  r4.classList.toggle('is-active',!count&&!ready&&(base.ascensionCount||0)>0);
  r4.classList.toggle('is-awakening-ready',ready);
  $('road-st-4').textContent=ready?'覚醒可能':'条件 '+done+' / '+conditions.length;
  // 次の未達成ステップだけ表示。覚醒後は現在の周期で再判定。
  const next=ready?4:!hasRebirthed?1:autoCount<autoStages.length?2:ascCnt<1?3:4;
  for(const [i,row] of [r1,r2,r3,r4].entries()){
    row.hidden=i+1!==next;
    row.classList.toggle('is-active',i+1===next&&!ready);
  }
  if(activeTrial) $('road-st-4').textContent='条件 '+done+' / '+conditions.length;
  $('road-desc-4').textContent=ready?(count?'累計覚醒 '+count+'回・次の覚醒が可能':'6条件達成・覚醒タブから実行可能'):count?'覚醒タブで次回の条件を確認':'覚醒タブの6条件を満たして虹彩覚醒する';
  if(ready&&!count&&!state.awakening?.readyNotified){
    state.awakening=cleanAwakening(state.awakening);
    state.awakening.readyNotified=true;
    showToast('虹彩覚醒が可能になりました！','覚醒タブから虹彩覚醒を実行できます。');
    save();
  }
}

let lastAutoSig = '';
function savedAutoStatus(id,cfg){return '<span class="auto-saved-status'+(cfg[id]?' saved-on':'')+'">設定保持：'+(cfg[id]?'ON（再解放後に自動再開）':'OFF')+'</span>';}
function renderAutomation(){
  const list = $('auto-list');
  if(!list) return;
  $('auto-battle-settings').hidden=autoSubtab!=='battle';
  renderBattleAutomation();
  const cfg = state.autoSettings || defaultAutoSettings();
  const bonusPct = Math.round((autoRebirthMultiplier(state) - 1) * 100);
  $('auto-rebirth-bonus').textContent = '転生報酬 +' + bonusPct + '%';
  const unlockedCnt = autoUnlockedCount(state);
  $('auto-summary').textContent = unlockedCnt === 0
    ? '①は初回転生で解放され、②〜④は全10色の昇格回数に応じて段階的に解放されます（最大 +' + (autoStages.reduce((a,b)=>a+b.rebirthPct,0)) + '% ボーナス）。'
    : '転生報酬対象の自動化 ' + unlockedCnt + ' / ' + autoStages.length + ' 解放中！解放段階に応じて転生時の獲得ポイントに +' + bonusPct + '% のボーナスが乗ります。';

  const targetPts = Math.max(1, Number(cfg.rebirthTargetPoints) || 1);
  const rebirthDelayMs = Math.max(0, Number(cfg.autoRebirthDelayMs) || 0);
  const ascendDelayMs = Math.max(0, Number(cfg.autoAscendDelayMs) || 0);
  const autoAscUnlocked = ascBonuses(state).autoAscendUnlocked;
  const autoAscSpendUnlocked = isAutoAscSpendUnlocked(state);
  const sig = JSON.stringify([
    autoSubtab, autoStages.map(st => st.checkUnlock(state)),
    cfg.autoBar, cfg.autoPromote, cfg.autoPoints, cfg.pointStrategy, cfg.autoRebirth, targetPts, rebirthDelayMs, normalizeRebirthConfig(cfg),
    autoAscUnlocked, cfg.autoAscend, cfg.pauseRebirthForAscend, ascendDelayMs,
    autoAscSpendUnlocked, cfg.autoAscSpend, cfg.ascSpendStrategy, state.ascensionCount>=1||awLevel('auto',state)>0, cfg.autoSkill, cfg.skillStrategy, autoNoticePending(state,'ack')
  ]);
  if(sig === lastAutoSig) return;
  lastAutoSig = sig;

  const statusChip = unlocked => '<span class="bonus-chip">' + (unlocked ? '解放済み' : '未解放') + '</span>';
  const conditionLine = text => '<div class="auto-desc auto-condition">' + text + '</div>';
  const stageCardsHtml = autoStages.map(st => {
    const unlocked = st.checkUnlock(state);
    let controlHtml = '';
    if(!unlocked){
      controlHtml = savedAutoStatus(st.id,cfg);
    } else if(st.id === 'autoBar'){
      const on = Boolean(cfg.autoBar);
      controlHtml = '<button type="button" class="auto-toggle" data-auto-key="autoBar" aria-pressed="' + on + '">' + (on ? '自動強化 ON' : '自動強化 OFF') + '</button>';
    } else if(st.id === 'autoPromote'){
      const on = Boolean(cfg.autoPromote);
      controlHtml = '<button type="button" class="auto-toggle" data-auto-key="autoPromote" aria-pressed="' + on + '">' + (on ? '自動昇格 ON' : '自動昇格 OFF') + '</button>';
    } else if(st.id === 'autoPoints'){
      const on = Boolean(cfg.autoPoints);
      const opts = [
        ['balanced', 'バランス配分'],
        ['speed', '周期短縮優先'],
        ['growth', '倍率上昇優先'],
        ['rank', '昇格倍率優先']
      ].map(([val, lbl]) => '<option value="' + val + '"' + (cfg.pointStrategy===val?' selected':'') + '>' + lbl + '</option>').join('');
      controlHtml = '<button type="button" class="auto-toggle" data-auto-key="autoPoints" aria-pressed="' + on + '">' + (on ? '自動配分 ON' : '自動配分 OFF') + '</button>' +
                    '<select class="auto-sub-select" data-auto-select="pointStrategy" aria-label="ポイント配分方針">' + opts + '</select>';
    } else if(st.id === 'autoRebirth'){
      const on = Boolean(cfg.autoRebirth);
      controlHtml = '<button type="button" class="auto-toggle" data-auto-key="autoRebirth" aria-pressed="' + on + '">' + (on ? '自動転生 ON' : '自動転生 OFF') + '</button>' + rebirthConfigHtml(cfg);
    }
    return '<div class="auto-item' + (unlocked ? ' unlocked' : '') + '">' +
      '<div class="auto-top"><span class="auto-name">' + st.name + autoNewHtml(st.id) + '</span>' + statusChip(unlocked) + '</div>' +
      conditionLine(st.unlockText + ' ／ または式神の覚醒取得') +
      '<div class="auto-desc">解放報酬：転生獲得PP +' + st.rebirthPct + '%</div>' +
      '<div class="auto-desc">' + st.desc + '</div>' +
      '<div class="auto-controls">' + controlHtml + '</div>' +
    '</div>';
  });

  const ascOn = Boolean(cfg.autoAscend);
  const ascControlHtml = autoAscUnlocked
    ? '<button type="button" class="auto-toggle" data-auto-key="autoAscend" aria-pressed="' + ascOn + '">' + (ascOn ? '自動昇華 ON' : '自動昇華 OFF') + '</button>' +
      '<button type="button" class="auto-toggle" data-auto-key="pauseRebirthForAscend" aria-pressed="' + Boolean(cfg.pauseRebirthForAscend) + '">昇華優先 ' + (cfg.pauseRebirthForAscend?'ON':'OFF') + '</button>' +
      '<label class="auto-target-wrap"><input type="number" class="auto-num-input" data-auto-num="autoAscendDelayMs" min="0" step="50" value="' + ascendDelayMs + '" aria-label="自動昇華の待機ミリ秒"> ms待機して昇華</label>'
    : savedAutoStatus('autoAscend',cfg);

  const ascCardHtml = '<div class="auto-item' + (autoAscUnlocked ? ' unlocked' : '') + '">' +
    '<div class="auto-top"><span class="auto-name">⑤ 自動昇華' + autoNewHtml('autoAscend') + '</span>' + statusChip(autoAscUnlocked) + '</div>' +
    conditionLine('解放条件：昇華強化「⑤ 咲夜の時術（周期短縮）」Lv.3 ／ または式神の覚醒取得') +
    '<div class="auto-desc">霊力e+100到達後、指定した待機時間で自動昇華します。結晶数は霊力に依存しません。</div>' +
    '<div class="auto-controls">' + ascControlHtml + '</div>' +
  '</div>';

  const ascSpendOn = Boolean(cfg.autoAscSpend);
  const spendOpts = [
    ['balanced', 'バランス配分'],
    ['exp', '①指数共鳴優先'],
    ['rank', '②昇格圧縮優先'],
    ['cap', '③限界突破優先'],
    ['point', '④増幅炉優先'],
    ['chrono', '⑤クロノ優先'],
    ['promo', '⑥昇格緩和優先'],['inherit','幻想継承優先']
  ].map(([val, lbl]) => '<option value="' + val + '"' + (cfg.ascSpendStrategy===val?' selected':'') + '>' + lbl + '</option>').join('');
  const ascSpendControlHtml = autoAscSpendUnlocked
    ? '<button type="button" class="auto-toggle" data-auto-key="autoAscSpend" aria-pressed="' + ascSpendOn + '">' + (ascSpendOn ? '自動割り振り ON' : '自動割り振り OFF') + '</button>' +
      '<select class="auto-sub-select" data-auto-select="ascSpendStrategy" aria-label="結晶配分方針">' + spendOpts + '</select>'
    : savedAutoStatus('autoAscSpend',cfg);

  const ascSpendCardHtml = '<div class="auto-item' + (autoAscSpendUnlocked ? ' unlocked' : '') + '">' +
    '<div class="auto-top"><span class="auto-name">⑥ 結晶自動割り振り' + autoNewHtml('autoAscSpend') + '</span>' + statusChip(autoAscSpendUnlocked) + '</div>' +
    conditionLine('解放条件：霊力 e+1000 到達 ／ または式神の覚醒取得') +
    '<div class="auto-desc">所持している昇華結晶を、選択した方針に従って昇華強化へ自動で割り振ります。</div>' +
    '<div class="auto-controls">' + ascSpendControlHtml + '</div>' +
  '</div>';

  const skillUnlocked=state.ascensionCount>=1||awLevel('auto',state)>0;
  const skillOpts=[['balanced','バランス'],...skillDefs.map(([id,n])=>[id,n+'優先'])].map(([id,n])=>'<option value="'+id+'"'+(cfg.skillStrategy===id?' selected':'')+'>'+n+'</option>').join('');
  const skillControls=skillUnlocked?'<button type="button" class="auto-toggle" data-auto-key="autoSkill" aria-pressed="'+Boolean(cfg.autoSkill)+'">自動割り振り '+(cfg.autoSkill?'ON':'OFF')+'</button><select class="auto-sub-select" data-auto-select="skillStrategy" aria-label="技能配分方針">'+skillOpts+'</select>':savedAutoStatus('autoSkill',cfg);
  const skillCard='<div class="auto-item'+(skillUnlocked?' unlocked':'')+'"><div class="auto-top"><span class="auto-name">⑦ 転生スペル自動割り振り'+autoNewHtml('autoSkill')+'</span>'+statusChip(skillUnlocked)+'</div>'+conditionLine('解放条件：初回虹彩昇華 ／ または式神の覚醒取得')+'<div class="auto-desc">所持SPで技能を自動強化します。優先技能を購入できない場合は他の技能を強化します。</div><div class="auto-controls">'+skillControls+'</div></div>';
  const cards={basic:stageCardsHtml.slice(0,2).join(''),rebirth:stageCardsHtml.slice(2).join('')+skillCard,ascend:ascCardHtml+ascSpendCardHtml,battle:''};
  list.innerHTML=Object.keys(autoGroups).map(name=>'<div class="auto-pane" id="auto-pane-'+name+'"'+(name===autoSubtab?'':' hidden')+'>'+cards[name]+'</div>').join('');
}

$('auto-list').addEventListener('click', e => {
  const btn = e.target.closest('[data-auto-key]');
  if(!btn) return;
  const k = btn.dataset.autoKey;
  state.autoSettings[k] = !state.autoSettings[k];
  if(state.autoSettings[k])acknowledgeAutoNotice(state,k);
  save();
  render();
});
$('auto-list').addEventListener('change', e => {
  const sel = e.target.closest('[data-auto-select]');
  if(sel){
    const k = sel.dataset.autoSelect;
    state.autoSettings[k] = sel.value;
    if(k==='rebirthMode'){(state.rebirthStats??=cleanRebirthStats()).below=0;getAutoTimers().rebirthReadyMs=0;}
    save();
    render();
    return;
  }
  const inp = e.target.closest('[data-auto-num]');
  if(inp){
    const k = inp.dataset.autoNum;
    if(k in normalizeRebirthConfig({}) && k!=='rebirthMode'){
      Object.assign(state.autoSettings,normalizeRebirthConfig({...state.autoSettings,[k]:Number(inp.value)}));(state.rebirthStats??=cleanRebirthStats()).below=0;getAutoTimers().rebirthReadyMs=0;save();render();return;
    }
    const isDelay = k === 'autoRebirthDelayMs' || k === 'autoAscendDelayMs';
    const minVal = isDelay ? 0 : 1;
    const rawNum = Number(inp.value);
    const val = Math.max(minVal, safeCurrency(Number.isFinite(rawNum) ? rawNum : minVal));
    inp.value = String(val);
    state.autoSettings[k] = val;
    if(k === 'autoRebirthDelayMs') getAutoTimers().rebirthReadyMs = 0;
    if(k === 'autoAscendDelayMs') getAutoTimers().ascendReadyMs = 0;
    save();
    render();
  }
});

let selectedHistoryStage = 'all_bars';
let lastHistorySig = '';
function formatDuration(sec){
  if(!Number.isFinite(sec) || sec < 0) return '--';
  if(sec < 60) return sec.toFixed(2) + ' 秒';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if(m < 60) return m + '分 ' + s.toFixed(1).padStart(4, '0') + '秒';
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return h + '時間 ' + remM + '分 ' + Math.floor(s) + '秒';
}
function renderHistory(){
  const tabsEl = $('history-tabs');
  const listEl = $('history-list');
  if(!tabsEl || !listEl) return;
  $('run-elapsed').textContent = (activeTrial?'試練内の現在周回 ':'現在周回 ') + formatDuration(state.runTime || 0) + (researchBoostActive()?' ／ 咲夜の時間術 ×2 残り '+Math.max(0,Math.ceil(30-state.runTime))+'秒':'');
  const hist = (activeTrial?trialSnapshot.state.stageHistory:state.stageHistory) || {};
  const activeStage = stageMilestones.some(s => s.id === selectedHistoryStage) ? selectedHistoryStage : 'all_bars';
  const stageMeta = stageMilestones.find(s => s.id === activeStage) || stageMilestones[0];
  const records = Array.isArray(hist[activeStage]) ? hist[activeStage] : [];

  const sig = JSON.stringify([activeStage, records]);
  if(sig === lastHistorySig) return;
  lastHistorySig = sig;

  tabsEl.innerHTML = stageMilestones.map(sm => {
    const hasData = (hist[sm.id]?.length || 0) > 0;
    return '<button type="button" class="history-tab" data-stage="' + sm.id + '" aria-pressed="' + (sm.id === activeStage) + '">' +
      sm.label + (hasData ? '' : ' (未)') +
    '</button>';
  }).join('');

  if(!records.length){
    $('history-best').textContent = '--';
    $('history-avg').textContent = '--';
    listEl.innerHTML = '<div class="hist-empty">「' + stageMeta.emptyText + '」の到達記録はまだありません</div>';
    return;
  }

  const bestSec = Math.min(...records.map(r => r.sec));
  const avgSec = records.reduce((sum, r) => sum + r.sec, 0) / records.length;
  $('history-best').textContent = formatDuration(bestSec);
  $('history-avg').textContent = formatDuration(avgSec);

  const newestFirst = [...records].reverse();
  listEl.innerHTML = newestFirst.map((r, idx) => {
    const isBest = Math.abs(r.sec - bestSec) < 1e-6;
    const label = idx === 0 ? '最新' : (idx + 1) + '回前';
    const runText = (r.rebirth || 0) === 0 ? '初回周回' : '転生 ' + r.rebirth + '回目';
    return '<div class="hist-row' + (isBest ? ' is-best' : '') + '">' +
      '<span class="hist-idx">' + label + '</span>' +
      '<span class="hist-run">' + runText + '</span>' +
      '<span class="hist-time">' + formatDuration(r.sec) + (isBest ? ' ★' : '') + '</span>' +
    '</div>';
  }).join('');
}

let lastTrialSig = '';
function renderTrialSection(unlocked, shards){
 const banner=$('trial-banner'),listEl=$('trial-list'),sparkEl=$('trial-spark');
 const tp=cloneTrialProgress(activeTrial?trialSnapshot.state.trialProgress:state.trialProgress);
 if(sparkEl)sparkEl.textContent='合計 '+Object.values(tp.bestLevels).reduce((a,b)=>a+b,0)+' / 600 Lv';
 if(banner){banner.hidden=!activeTrial;banner.style.display=activeTrial?'':'none';if(activeTrial){
 const tr=getActiveTrialDef(),lv=trialLevel(tr,activeTrial.peak),best=tp.bestLevels[tr.id];
 $('trial-active-name').textContent=tr.name;
 $('trial-active-timer').textContent='残り '+activeTrial.remaining.toFixed(1)+'秒';
 $('trial-active-stats').textContent='挑戦 '+formatDuration(activeTrial.duration-activeTrial.remaining)+' ｜ 転生 '+state.mastery.runs+'回 ｜ '+amount(points())+' PP ｜ '+skillPoints()+' SP ｜ 熟練度 Lv.'+defs.reduce((n,_,i)=>n+masteryLv(i),0)+' ｜ 最高PP '+state.mastery.bestPP;
 $('trial-active-goal').textContent='今回 Lv.'+lv+' / 最高 Lv.'+best+' / 新規 +'+Math.max(0,lv-best)+' Lv ｜ 最高霊力 '+moneyLog(activeTrial.peak)+(lv<100?' ｜ 次 e+'+trialTarget(tr,lv+1).toFixed(tr.seal?4:2):' ｜ MAX達成');
 }}
 const total=Object.values(tp.bestLevels).reduce((a,b)=>a+b,0), b=trialBonuses({trialProgress:tp}), summary=$('trial-summary');
 if(summary){const text=unlocked?'昇華結晶 +'+(Math.floor(total/50)+b.shardBonus)+'（合計Lv報酬 +'+Math.floor(total/50)+'・昇格禁止 +'+b.shardBonus+'）｜ '+(total>=600?'合計Lv報酬 MAX':'次の合計Lv報酬まで '+(50-total%50)+' Lv')+'\n周期 ×'+b.speedMul.toFixed(3)+' ／ 獲得指数 +'+b.expBonus.toFixed(3)+' ／ 昇格費用指数 −'+b.costReduction.toFixed(1)+' ／ 満タン加算 ×'+moneyLog(b.incLog)+' ／ 転生報酬 ×'+b.pointMul.toFixed(3)+(activeTrial?'\n挑戦中：'+getActiveTrialDef().name:''):'';if(summary.textContent!==text)summary.textContent=text;summary.hidden=!unlocked;}
 if(!listEl)return;const sig=JSON.stringify([unlocked,Boolean(activeTrial),tp]);if(sig===lastTrialSig)return;lastTrialSig=sig;
 if(!unlocked){listEl.innerHTML='<div class="trial-item">虹彩昇華を1回以上実行すると解放されます。</div>';return;}
 listEl.innerHTML=prismTrials.map(tr=>{const best=tp.bestLevels[tr.id];return '<div class="trial-item"><div class="trial-top"><span class="trial-name">'+tr.name+'（'+trialDuration(tr,activeTrial?trialSnapshot.state:state)+'秒）</span><span class="trial-rank-badge">Lv.'+best+' / 100</span></div><div class="trial-desc">'+tr.desc+'<br>次の目標：'+(best===100?'MAX':'e+'+trialTarget(tr,best+1).toFixed(tr.seal?4:2))+' ｜ 最高霊力：'+moneyLog(tp.bestPeaks[tr.id]??zeroLog)+'</div><div class="trial-foot"><span>報酬：'+tr.rewardText+'</span><button type="button" class="trial-start-btn" data-trial-id="'+tr.id+'"'+(activeTrial?' disabled':'')+'>'+(activeTrial?'試練進行中':'無料で挑戦')+'</button></div></div>';}).join('');
}
$('history-tabs').addEventListener('click', e => {
  const btn = e.target.closest('[data-stage]');
  if(!btn) return;
  selectedHistoryStage = btn.dataset.stage;
  lastHistorySig = '';
  renderHistory();
  renderRebirthEfficiency();
  renderAscEfficiency();
  renderBattleEfficiency();
});

let lastAscSig = '';
let lastShardBreakdownHtml = null;
function inheritanceChoices(){return !activeTrial&&state.ascensionCount>0?ascensionUpgrades.filter(u=>u.id.startsWith('inherit')&&(state.ascUpgrades[u.id]||0)<10&&state.ascensionShards>=ascUpgradeCost(u,state.ascUpgrades[u.id]||0,state)).map(u=>u.id+':'+(state.ascUpgrades[u.id]||0)).join(','):'';}
let inheritRenderSig='';
function renderInheritance(){const sig=JSON.stringify([state.ascensionCount,state.ascensionShards,state.ascUpgrades,!!activeTrial,awLevel('economy',state)]);if(sig===inheritRenderSig)return;inheritRenderSig=sig;
 $('inherit-list').innerHTML=!state.ascensionCount?'初回虹彩昇華で解放':ascensionUpgrades.filter(u=>u.id.startsWith('inherit')).map(u=>{const lv=state.ascUpgrades[u.id]||0,cost=ascUpgradeCost(u,lv,state);return '<div class="asc-item"><div class="asc-top"><span class="asc-name">'+u.name+'</span><span>Lv.'+lv+' / 10</span></div><div class="asc-desc">'+u.desc+'</div><div class="asc-foot"><span>'+u.effectText(lv)+(lv<10?' → '+(lv+1)*10+'%':'（完全継承）')+'</span><button data-asc-up="'+u.id+'" '+(activeTrial||lv>=10||state.ascensionShards<cost?'disabled':'')+'>'+(lv>=10?'上限到達':cost+' 結晶で強化')+'</button></div></div>';}).join('');}
$('inherit-list').addEventListener('click',e=>{const b=e.target.closest('[data-asc-up]');if(b){sync();if(buyAscUpgrade(b.dataset.ascUp)){save();render();}}});
function renderAscension(){
  const card = $('ascension-card');
  if(!card) return;
  const unlocked = isAscensionUnlocked(state);
  card.classList.toggle('locked-asc', !unlocked);
  const shards = state.ascensionShards || 0;
  const count = state.ascensionCount || 0;
  const canAsc = canAscend(state);
  const reward = ascensionShardReward(state);
  const ab = ascBonuses(state);

  $('asc-shards').textContent = amount(shards) + ' 結晶' + (count > 0 ? ' (昇華 ' + count + '回)' : '');
  $('asc-info').textContent = unlocked
    ? '霊力 e+100 以上で昇華可能（次段階目標 e+2000）。指数共鳴：×' + ab.expMul.toFixed(2) + ' ／ 昇格費用指数：10^' + ab.rankCostExp.toFixed(1) + ' ／ 昇格周期倍率：×' + ab.promoMul.toFixed(1)
    : '霊力 e+100 到達で解放。昇華すると霊力・バー・虹ポイントをリセットし、上位資源「昇華結晶」を獲得して指数共鳴や上限突破を研究できます。';

  const breakdown = $('asc-reward-breakdown');
  if(breakdown){
    const preview=ascensionShardBreakdown(activeTrial?trialSnapshot.state:state);
    const html=unlocked&&!activeTrial?'<h3>次回昇華の獲得結晶：+'+preview.total+'</h3><p class="label">霊力は昇華条件のみ（e+100）。追加報酬は達成状況による固定加算。'+(activeTrial?'試練中は昇華不可。':'')+'</p>'+preview.rows.map(([name,value,detail])=>'<div class="shard-reward-row"><span>'+name+'<small>'+detail+'</small></span><strong>+'+value+'</strong></div>').join(''):'';
    if(html!==lastShardBreakdownHtml){breakdown.innerHTML=html;lastShardBreakdownHtml=html;}
  }
  const btn = $('ascend-btn');
  btn.disabled = !canAsc;
  btn.textContent = !unlocked
    ? '虹彩昇華（霊力 e+100 到達で解放）'
    : canAsc
      ? '虹彩昇華を実行して +' + amount(reward) + ' 結晶'
      : '霊力 e+100 以上で昇華可能（現在 ' + moneyLog(state.fundsLog) + '）';

  renderTrialSection(unlocked && count>0, shards);
  renderInheritance();
  const sig = JSON.stringify([unlocked, shards, state.ascUpgrades || {}, Boolean(activeTrial),awLevel('economy',state)]);
  if(sig === lastAscSig) return;
  lastAscSig = sig;

  const listEl = $('asc-list');
  if(!unlocked){
    listEl.innerHTML = '';
    return;
  }
  listEl.innerHTML = ascensionUpgrades.filter(u=>!u.id.startsWith('inherit')).map(up => {
    const lv = (state.ascUpgrades && state.ascUpgrades[up.id]) || 0;
    const maxed = lv >= up.maxLv;
    const cost = maxed ? 0 : ascUpgradeCost(up, lv,state);
    const affordable = !activeTrial && !maxed && shards >= cost;
    return '<div class="asc-item">' +
      '<div class="asc-top"><span class="asc-name">' + up.name + '</span><span class="asc-lv">Lv. ' + lv + ' / ' + up.maxLv + '</span></div>' +
      '<div class="asc-desc">' + up.desc + '</div>' +
      '<div class="asc-foot"><span class="asc-eff">' + up.effectText(lv) + '</span>' +
      '<button type="button" class="asc-buy" data-asc-up="' + up.id + '"' + (affordable ? '' : ' disabled') + '>' +
        (maxed ? '上限到達' : amount(cost) + ' 結晶で強化') +
      '</button></div>' +
    '</div>';
  }).join('');
}
$('ascend-btn').onclick = () => {
  sync();
  if(!canAscend(state)) return;
  const reward = ascensionShardReward(state);
  openModal({
    title: '虹彩昇華の確認',
    body: '霊力・バー・虹ポイント強化をリセットして上位次元へ昇華しますか？ 虹ポイントは原則リセット（式神の術式取得時は未使用分の10%を継承）します。 熟練度と技能は幻想継承率に応じて維持されます。昇華結晶・昇華研究・自動調律の解放状態・虹メダル・称号・到達タイム履歴は引き継がれます。',
    sub: '獲得予定：昇華結晶 +' + amount(reward) + ' 結晶 ／ 継承虹ポイント '+amount(inheritedRainbowPoints())+' pt',
    okText: '昇華する',
    onConfirm: () => {
      sync();
      if(!canAscend(state)) return;
      const got = performAscension();
      if(typeof playSe==='function') playSe('ascend');
      effect($('effect-veil'), [{opacity:0},{opacity:.65,offset:.22},{opacity:0}], 1100);
      $('bulk-result').textContent = '虹彩昇華を達成し、昇華結晶を ' + amount(got) + ' 個獲得しました！';
      wallTime = state.savedAt;
      save();
      render();
    }
  });
};
$('asc-list').addEventListener('click', e => {
  const btn = e.target.closest('[data-asc-up]');
  if(!btn) return;
  sync();
  if(buyAscUpgrade(btn.dataset.ascUp)){
    if(typeof playSe==='function') playSe('point');
    save();
    render();
  }
});


function syncAutoAscSpendUnlock(s=state){
  if(!s) return false;
  if(s.autoAscSpendUnlocked||awLevel('auto',s)) return true;
  if(Number.isFinite(s.fundsLog) && s.fundsLog >= 1000){
    s.autoAscSpendUnlocked = true;
    return true;
  }
  return false;
}
function isAutoAscSpendUnlocked(s=state){
  return syncAutoAscSpendUnlock(s);
}
function spendSingleShardByStrategy(strategy){
  const shards = state.ascensionShards || 0;
  if(shards <= 0) return false;
  if(!state.ascUpgrades) state.ascUpgrades = {};
  const orderMap = {
    balanced: ['expResonance', 'pointAmp', 'capBreaker', 'rankCompress', 'chronoCore', 'promoRelax'],
    exp: ['expResonance', 'capBreaker', 'pointAmp', 'rankCompress', 'chronoCore', 'promoRelax'],
    rank: ['rankCompress', 'promoRelax', 'expResonance', 'capBreaker', 'pointAmp', 'chronoCore'],
    cap: ['capBreaker', 'expResonance', 'pointAmp', 'rankCompress', 'chronoCore', 'promoRelax'],
    point: ['pointAmp', 'expResonance', 'capBreaker', 'rankCompress', 'chronoCore', 'promoRelax'],
    chrono: ['chronoCore', 'promoRelax', 'expResonance', 'pointAmp', 'capBreaker', 'rankCompress'],
    inherit: ['inheritMastery','inheritSkill','expResonance','pointAmp','capBreaker','rankCompress','chronoCore','promoRelax'],
    promo: ['promoRelax', 'rankCompress', 'expResonance', 'pointAmp', 'capBreaker', 'chronoCore']
  };
  const order = orderMap[strategy] || orderMap.balanced;
  if(strategy === 'balanced'){
    const candidates = ascensionUpgrades.filter(u=>!u.id.startsWith('inherit')||state.ascensionCount>0)
      .map(up => {
        const lv = state.ascUpgrades[up.id] || 0;
        const cost = lv >= up.maxLv ? Infinity : ascUpgradeCost(up, lv,state);
        return { id: up.id, cost };
      })
      .filter(c => c.cost <= shards)
      .sort((a, b) => a.cost - b.cost);
    if(!candidates.length) return false;
    return buyAscUpgrade(candidates[0].id);
  }
  for(const id of order){
    const up = ascensionUpgrades.find(u => u.id === id);
    if(!up||(id.startsWith('inherit')&&!state.ascensionCount)) continue;
    const lv = state.ascUpgrades[up.id] || 0;
    if(lv >= up.maxLv) continue;
    const cost = ascUpgradeCost(up, lv,state);
    if(cost <= shards){
      return buyAscUpgrade(up.id);
    }
  }
  return false;
}

function isAutoActionReady(){
  const cfg = state.autoSettings || defaultAutoSettings();
  if(canAwaken(state))return false;
  const rebirthReady = autoStages[3].checkUnlock(state) && cfg.autoRebirth && canRebirth() &&
    rebirthCondition(cfg);
  const ascendReady = ascBonuses(state).autoAscendUnlocked && cfg.autoAscend && canAscend(state);
  return rebirthReady || ascendReady;
}
function renderMobileNavBadges(){
  if((!ascMobileLayout.matches||$('game').dataset.mobilePanel==='auto')&&markAutoNoticeSeen(state,autoSubtab))save();
  const pendingAuto=autoNoticePending(state,'seen');
  for(const name of Object.keys(autoGroups))$('auto-tab-'+name).classList.toggle('has-auto-new',pendingAuto.some(id=>autoGroups[name].includes(id)));
  const researchSig=researchChoices().join(',');
  if(!activeTrial&&ascSubtab==='research'&&(!ascMobileLayout.matches||$('game').dataset.mobilePanel==='ascend')&&state.research&&state.research.seen!==researchSig){state.research.seen=researchSig;save();}
  const newResearch=!activeTrial&&researchSig!==''&&state.research?.seen!==researchSig;
  $('asc-tab-research').classList.toggle('has-auto-new',newResearch);
  const m=state.mastery;const seen=new Set((m?.seen||'').split(','));if(!activeTrial&&m?.runs&&['mastery','skills'].includes(rebSubtab)&&(!ascMobileLayout.matches||$('game').dataset.mobilePanel==='points')&&!seen.has(rebSubtab)){seen.add(rebSubtab);m.seen=[...seen].filter(Boolean).join(',');save();}const newMasteryTab=!activeTrial&&!!m?.runs&&!seen.has('mastery'),newSkillTab=!activeTrial&&!!m?.runs&&!seen.has('skills');const newMastery=newMasteryTab||newSkillTab;$('reb-tab-mastery').classList.toggle('has-auto-new',newMasteryTab);$('reb-tab-skills').classList.toggle('has-auto-new',newSkillTab);
  if(!activeTrial&&state.ascensionCount>0&&ascSubtab==='trial'&&(!ascMobileLayout.matches||$('game').dataset.mobilePanel==='ascend')&&!state.trialProgress?.seen){state.trialProgress=cloneTrialProgress(state.trialProgress);state.trialProgress.seen=true;save();}
  const newTrial=!activeTrial&&state.ascensionCount>0&&!state.trialProgress?.seen;
  $('asc-tab-trial').classList.toggle('has-auto-new',newTrial);
  const inheritSig=inheritanceChoices();if(ascSubtab==='inherit'&&(!ascMobileLayout.matches||$('game').dataset.mobilePanel==='ascend')&&inheritSig&&state.inheritSeen!==inheritSig){state.inheritSeen=inheritSig;save();}const newInherit=!!inheritSig&&state.inheritSeen!==inheritSig;$('asc-tab-inherit').classList.toggle('has-auto-new',newInherit);
  const newAuto=autoNoticePending(state,'seen').length>0;
  const readyMap = {
    awaken: canAwaken(state),
    ascend: canAscend(state),
    points: canRebirth(),
    medals: (state.medalTickets || 0) >= 1,
    auto: isAutoActionReady()
  };
  panelButtons.forEach(btn => {
    const isReady = Boolean(readyMap[btn.dataset.panel]);
    btn.classList.toggle('is-ready', isReady);
    btn.classList.toggle('has-auto-new',(btn.dataset.panel==='auto'&&newAuto)||(btn.dataset.panel==='ascend'&&(newResearch||newTrial||newInherit))||(btn.dataset.panel==='points'&&newMastery));
  });
}

function render(){
  renderAwakening();
  renderBattle();
  updateAchievements();renderAchievements();renderExtraAchievements();renderResearch();renderMastery();
  renderRoadmap();
  renderAscension();
  renderAutomation();
  renderHistory();
  renderRebirthEfficiency();
  renderAscEfficiency();
  renderBattleEfficiency();
  renderMilestones();
  renderMedals();
  renderMobileNavBadges();
  $('funds').textContent=moneyLog(state.fundsLog);
  $('payout').textContent=moneyLog(payoutLog()+combinedFundsLog());
  renderGainDetail();
  $('points').textContent=amount(points())+' pt';
  $('point-info').textContent=canRebirth()?'霊力の指数・称号・メダル・自動化に応じて転生報酬が増加します。':
    (activeTrial?'試練内の使用可能な全色を解放すると転生できます。':'全10色を解放すると転生できます。');
  $('rebirth').disabled=!canRebirth();
  $('skill-reward-preview').textContent=(activeTrial?'試練内の最高獲得PP：':'今回の昇華周期の最高獲得PP：')+(state.mastery?.bestPP||0)+' PP · 次回獲得SP：+'+(canRebirth()?skillReward(rebirthReward()):0)+' SP';
  $('rebirth').textContent=canRebirth()?'転生で +'+rebirthReward()+' pt':(activeTrial?'転生（試練内の全色解放で有効）':'転生（虹バー解放で有効）');
  const gQ=pointQuote('growth'), sQ=pointQuote('speed'), rQ=pointQuote('rank');
  const pointCost=(q,capped)=>capped?'上限到達':q.count?'+'+amount(q.count)+' 段階 / '+amount(q.cost)+' pt':'購入できるポイントなし';
  const setPointLv=(id,lv,cap)=>{
    const el=$(id);
    if(!el) return;
    el.textContent='Lv. '+lv+' / '+cap;
    el.className='asc-lv';
  };
  setPointLv('growth-lv',state.growthLevel,'∞');
  setPointLv('speed-lv',state.speedLevel,getSpeedCap());
  setPointLv('rank-lv',state.rankBoostLevel,getRankBoostCap());
  $('growth-effect').textContent=pointCost(gQ,false)+' · 現在は満タン1回につき +'+moneyLog(growthMultiplierLog()+combinedIncLog()-2);
  $('speed-effect').textContent=pointCost(sQ,state.speedLevel>=getSpeedCap())+' · 現在の周期補正 ×'+(.95**state.speedLevel).toFixed(3);
  $('rank-effect').textContent=pointCost(rQ,state.rankBoostLevel>=getRankBoostCap())+' · 昇格1回あたり ×'+rankMultiplier().toFixed(2);
  $('point-growth').disabled=!gQ.count||points()<gQ.cost;
  $('point-speed').disabled=!sQ.count||points()<sQ.cost;
  $('point-rank').disabled=!rQ.count||points()<rQ.cost;
  pointModeButtons.forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.pointMode===pointMode));
  });
  const promoMul=ascBonuses(state).promoMul;
  state.bars.forEach((bar,i)=>{
    const duration=period(i);
    const locked=bar.due===null;
    const remaining=locked?duration:Math.max(0,bar.due-state.time);
    const multiplier=moneyLog(factorLog(bar));
    const rapid=!locked&&duration<=.1;
    const row=$('row'+i);
    row.classList.toggle('locked',locked);
    row.classList.toggle('rapid',rapid);
    if(!locked&&duration>=.65&&bar.cycles>seenCycles[i]){
      effect($('meter'+i),[{outline:'1px solid var(--tone)',filter:'brightness(1.7)'},{outline:'1px solid transparent',filter:'brightness(1)'}],320);
    }
    seenCycles[i]=bar.cycles;
    const fill=locked?0:rapid?1:Math.max(0,Math.min(1,1-remaining/duration));
    $('fill'+i).style.transform='scaleX('+fill+')';
    $('lv'+i).textContent=locked?'未解放':(bar.rank?'昇格 '+bar.rank+' · ':'')+'Lv. '+bar.level;
    $('time'+i).textContent=locked&&i>=(getActiveTrialDef()?.barLimit??defs.length)?'試練により封印中':locked?'バー'+defs[i-1][0]+' Lv. '+unlockLevel+' で解放':'周期 '+(duration<.1?duration.toExponential(2):duration.toFixed(2))+' 秒 · 満タン +'+moneyLog(incrementLog(bar)-2);
    $('row'+i).title=$('time'+i).textContent;
    $('mul'+i).textContent='×'+multiplier;
    $('factor'+i).textContent=multiplier;
    const {count,costLog,promotions,levels}=quote(i);
    const button=$('buy'+i);
    const promotion=promotions>0;
    button.classList.toggle('promotion',promotion);
    $('action'+i).textContent=promotion?'昇格 +'+promotions:'';
    $('action'+i).hidden=!promotion;
    button.setAttribute('aria-label','バー'+defs[i][0]+(promotion?'を昇格・強化':'を強化'));
    $('cost'+i).textContent=locked&&i>=(getActiveTrialDef()?.barLimit??defs.length)?'封印中':locked?'解放待ち':getActiveTrialDef()?.noPromotion&&bar.level===maxLevel?'昇格禁止':!count&&bar.rank===getMaxRank()&&bar.level===maxLevel?'上限到達':
      count?(levels?'+'+levels+' Lv / ':'')+(costLog===zeroLog?'無料':moneyLog(costLog)):'次の1 Lv / '+moneyLog(costLog);
    button.disabled=!count||state.fundsLog<costLog;
  });
  $('bulk').disabled=defs.every((_,i)=>$('buy'+i).disabled);
  modeButtons.forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.mode===purchaseMode));
  });
}
defs.forEach((_,i)=>{$('buy'+i).onclick=()=>{
  const wasTrial=Boolean(activeTrial);sync();if(wasTrial&&!activeTrial){render();return;}
  const oldRank=state.bars[i].rank;
  if(applyBarPurchase(i)){
    $('bulk-result').textContent='';
    if(typeof playSe==='function') playSe(state.bars[i].rank>oldRank?'promote':'upgrade');
  }
  save();
  render();
};});
modeButtons.forEach(button=>{button.onclick=()=>{
  purchaseMode=button.dataset.mode;
  $('bulk-result').textContent='';
  render();
};});

$('bulk').onclick=()=>{
  const wasTrial=Boolean(activeTrial);sync();if(wasTrial&&!activeTrial){render();return;}
  buyAll();
  if(typeof playSe==='function') playSe('upgrade');
  $('bulk-result').textContent='';
  save();
  render();
};
$('rebirth').onclick=()=>{
  const wasTrial=activeTrial;sync();if(wasTrial!==activeTrial)return;
  if(!canRebirth()) return;
  const reward=rebirthReward();
  openModal({
    title:'転生の確認',
    body:activeTrial?'試練内で転生します。制限時間は継続し、試練内のPP・熟練度・技能のみ引き継ぎます。':'霊力・バーのレベル・昇格・倍率を初期状態に戻して転生しますか？ 虹ポイント・虹ポイント強化・自動調律の解放状態・虹メダル・称号と永続ボーナスは引き継がれます。',
    sub:'獲得予定：虹ポイント +' + reward + ' pt / 技能ポイント +' + skillReward(reward) + ' SP',
    okText:'転生する',
    onConfirm:()=>{
      sync();
      if(wasTrial!==activeTrial||!canRebirth()) return;
      const got=rebirth();
      if(typeof playSe==='function') playSe('rebirth');
      effect($('effect-veil'),[{opacity:0},{opacity:.45,offset:.24},{opacity:0}],900);
      $('bulk-result').textContent='転生で虹ポイントを '+got+' pt 獲得しました。';
      if(!activeTrial)wallTime=state.savedAt;
      save();
      render();
    }
  });
};
pointModeButtons.forEach(button=>{button.onclick=()=>{
  pointMode=button.dataset.pointMode;
  render();
};});
['growth','speed','rank'].forEach(kind=>{$('point-'+kind).onclick=()=>{
  const wasTrial=activeTrial;sync();if(wasTrial!==activeTrial)return;
  if(spendPoint(kind)>0 && typeof playSe==='function') playSe('point');
  save();
  render();
};});
$('export-save')?.addEventListener('click', () => {
  if(activeTrial){
    showToast('エクスポート不可', '試練の進行中は書き出しできません。先に帰還してください。');
    return;
  }
  sync();
  save();
  const payload = {
    app: 'prism-bars',
    debug: debugMode,
    version: 1,
    exportedAt: new Date().toISOString(),
    saveData: {...JSON.parse(JSON.stringify(state)), ...(debugMode?{debugSave:true}:{})}
  };
  const jsonStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const pad = n => String(n).padStart(2, '0');
  const d = new Date();
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const a = document.createElement('a');
  a.href = url;
  a.download = `prism-bars-save-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  if(typeof playSe === 'function') playSe('click');
  showToast('エクスポート完了', 'セーブデータファイルを書き出しました。');
});

$('import-save')?.addEventListener('click', () => {
  if(activeTrial){
    showToast('インポート不可', '試練の進行中は読み込みできません。先に帰還してください。');
    return;
  }
  const fileInput = $('import-file');
  if(!fileInput) return;
  fileInput.value = '';
  fileInput.click();
});

$('import-file')?.addEventListener('change', e => {
  const file = e.target.files && e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try{
      const parsed = JSON.parse(String(reader.result || ''));
      const candidate = (parsed && typeof parsed === 'object' && parsed.saveData && typeof parsed.saveData === 'object')
        ? parsed.saveData
        : parsed;
      if(!debugMode && (parsed?.debug===true || candidate?.debugSave===true)){
        showToast('インポート失敗','デバッグ用データは通常モードに読み込めません。'); return;
      }
      const validated = parseSaveData(candidate);
      if(!validated){
        showToast('インポート失敗', 'セーブデータの形式が正しくありません。');
        return;
      }
      const fundsText = moneyLog(validated.fundsLog);
      const rbText = validated.rebirthCount || 0;
      const ascText = validated.ascensionCount || 0;
      openModal({
        title: 'セーブデータのインポート',
        body: '選択したファイルの進行状況を読み込み、現在のデータを上書きしますか？',
        sub: `霊力: ${fundsText} / 転生: ${rbText}回 / 昇華: ${ascText}回`,
        okText: '読み込む',
        onConfirm: () => {
          trialSnapshot = null;
          activeTrial = null;
          validated.savedAt = Date.now();
          state = validated;
          wallTime = Date.now();
          lastDrawItems = [];
          if(typeof lastAutoSig !== 'undefined') lastAutoSig = '';
          if(typeof lastHistorySig !== 'undefined') lastHistorySig = '';
          if(typeof lastTrialSig !== 'undefined') lastTrialSig = '';
          if(typeof lastAscSig !== 'undefined') lastAscSig = '';
          for(let i = 0; i < seenCycles.length; i++){
            seenCycles[i] = state.bars[i] ? state.bars[i].cycles : 0;
          }
          $('bulk-result').textContent = 'セーブデータをインポートしました。';
          save();
          render();
          if(typeof playSe === 'function') playSe('milestone');
          showToast('インポート完了', 'ファイルの続きから再開しました。');
        }
      });
    }catch{
      showToast('インポート失敗', 'JSONファイルの読み込みに失敗しました。');
    }
  };
  reader.readAsText(file);
});

$('reset').onclick=()=>{
  if(activeTrial){showToast('試練中','先に試練を終了してください。');return;}
  openModal({
    title:'データの初期化',
    body:'バー・霊力・虹ポイント・虹メダル・称号をすべて初期状態に戻しますか？',
    sub:'この操作は取り消せません。',
    okText:'初期化する',
    danger:true,
    onConfirm:()=>{
      activeTrial=null; trialSnapshot=null;
      state=fresh();
      lastDrawItems=[];
      wallTime=state.savedAt;
      $('bulk-result').textContent='';
      save();
      render();
    }
  });
};

$('trial-list')?.addEventListener('click', e => {
  const btn = e.target.closest('[data-trial-id]');
  if(!btn) return;
  sync();
  const id = btn.dataset.trialId;
  if(startPrismTrial(id)){
    if(typeof playSe === 'function') playSe('click');
    $('bulk-result').textContent = '試練を開始しました！制限時間内に最高霊力を伸ばしましょう。';
    render();
  }
});
$('trial-finish-btn')?.addEventListener('click', () => {
  if(!activeTrial) return;
  sync();
  const msg = finishPrismTrial(false);
  if(msg) $('bulk-result').textContent = msg;
  render();
});
$('trial-abort-btn')?.addEventListener('click', () => {
  if(!activeTrial) return;
  const msg = finishPrismTrial(true);
  if(msg) $('bulk-result').textContent = msg;
  render();
});

if(typeof bindSoundControls==='function') bindSoundControls();
bindMedalEvents();
bindResearch();
bindBattle();
if(!debugMode) advance(Math.min(maxOffline,Math.max(0,(wallTime-state.savedAt)/1000)),true);
save();
render();
setInterval(()=>{sync();render();},50);
setInterval(()=>{sync();save();},3000);
window.addEventListener('pagehide',()=>{sync();save();});