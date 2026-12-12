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
    unlockText: '解放条件：全10色のバーを2回昇格',
    desc: '資金が貯まると赤から順に最大まで強化します。②もONなら昇格をまたいで一括強化します。',
    rebirthPct: 20,
    checkCondition: s => allBarsRankAtLeast(s.bars, 2),
    checkUnlock: s => isAutoStageUnlocked(s, 'autoBar')
  },
  {
    id: 'autoPromote',
    name: '② 自動昇格',
    unlockText: '解放条件：全10色のバーを3回昇格',
    desc: 'Lv.60で自動昇格します。①もONなら資金が許す限り一括昇格します。',
    rebirthPct: 25,
    checkCondition: s => allBarsRankAtLeast(s.bars, 3),
    checkUnlock: s => isAutoStageUnlocked(s, 'autoPromote')
  },
  {
    id: 'autoPoints',
    name: '③ 自動ポイント割り振り',
    unlockText: '解放条件：全10色のバーを4回昇格',
    desc: '虹ポイントを獲得すると、指定した方針（バランス／周期短縮／倍率上昇／昇格倍率）で自動強化します。',
    rebirthPct: 25,
    checkCondition: s => allBarsRankAtLeast(s.bars, 4),
    checkUnlock: s => isAutoStageUnlocked(s, 'autoPoints')
  },
  {
    id: 'autoRebirth',
    name: '④ 自動転生',
    unlockText: '解放条件：全10色のバーを5回昇格',
    desc: '転生可能かつ指定した目標ポイント以上に達すると、自動で転生を実行して周回します。',
    rebirthPct: 30,
    checkCondition: s => allBarsRankAtLeast(s.bars, 5),
    checkUnlock: s => isAutoStageUnlocked(s, 'autoRebirth')
  }
];
const prismTrials = [
  {
    id: 'manual_resonance',
    name: '① 手動共鳴の試練',
    cost: 1,
    duration: 60,
    targetLog: 80,
    disableAuto: true,
    rankCostAdd: 0,
    rankBoostMul: 1.0,
    sparkReward: 1,
    desc: '自動化がすべて無効。自分の操作と昇格タイミングで資金 e+80 突破を目指します。',
    rewardText: '周期 ×0.95 / 獲得指数 +0.02（ランクS時）'
  },
  {
    id: 'gravity_prism',
    name: '② 昇格重力の試練',
    cost: 2,
    duration: 75,
    targetLog: 450,
    disableAuto: false,
    rankCostAdd: 6.0,
    rankBoostMul: 1.5,
    sparkReward: 2,
    desc: '昇格費用指数が +6.0 重くなる一方、昇格時の倍率加算が 1.5倍 になります。資金 e+450 突破を狙います。',
    rewardText: '周期 ×0.93 / 獲得指数 +0.03（ランクS時）'
  },
  {
    id: 'extreme_sprint',
    name: '③ 極限スプリントの試練',
    cost: 3,
    duration: 45,
    targetLog: 380,
    disableAuto: false,
    rankCostAdd: 2.0,
    rankBoostMul: 1.0,
    sparkReward: 3,
    desc: '制限時間45秒の短期決戦。素早い強化と昇格の立ち回りで資金 e+380 突破と高ランクを狙います。',
    rewardText: '周期 ×0.92 / 獲得指数 +0.04（ランクS時）'
  }
];
const trialRankOrder = { '未挑戦': 0, 'C': 1, 'B': 2, 'A': 3, 'S': 4 };
let trialSnapshot = null;
let activeTrial = null;

function defaultTrialProgress(){
  return {
    spark: 0,
    bestRanks: {
      manual_resonance: '未挑戦',
      gravity_prism: '未挑戦',
      extreme_sprint: '未挑戦'
    }
  };
}
function cloneTrialProgress(tp){
  const def = defaultTrialProgress();
  if(!tp || typeof tp !== 'object') return def;
  const ranks = { ...def.bestRanks };
  if(tp.bestRanks && typeof tp.bestRanks === 'object'){
    for(const k of Object.keys(def.bestRanks)){
      if(trialRankOrder[tp.bestRanks[k]] !== undefined) ranks[k] = tp.bestRanks[k];
    }
  }
  return {
    spark: Number.isSafeInteger(tp.spark) && tp.spark >= 0 ? tp.spark : 0,
    bestRanks: ranks
  };
}
function trialBonuses(s=state){
  const tp = (s && s.trialProgress) ? cloneTrialProgress(s.trialProgress) : defaultTrialProgress();
  let speedMul = 1;
  let expBonus = 0;
  for(const tr of prismTrials){
    const rk = tp.bestRanks[tr.id] || '未挑戦';
    if(rk === 'C'){ speedMul *= 0.99; expBonus += 0.005; }
    else if(rk === 'B'){ speedMul *= 0.975; expBonus += 0.01; }
    else if(rk === 'A'){ speedMul *= 0.955; expBonus += 0.015; }
    else if(rk === 'S'){
      if(tr.id === 'manual_resonance'){ speedMul *= 0.95; expBonus += 0.02; }
      else if(tr.id === 'gravity_prism'){ speedMul *= 0.93; expBonus += 0.03; }
      else { speedMul *= 0.92; expBonus += 0.04; }
    }
  }
  const sparkSpeedMul = Math.max(0.65, 0.99 ** Math.min(40, tp.spark || 0));
  return {
    speedMul: speedMul * sparkSpeedMul,
    expBonus,
    spark: tp.spark || 0
  };
}
function getActiveTrialDef(){
  if(!activeTrial) return null;
  return prismTrials.find(t => t.id === activeTrial.id) || null;
}
function computeTrialRank(fundsLogVal, targetLogVal){
  const cur = Number.isFinite(fundsLogVal) ? fundsLogVal : zeroLog;
  if(cur === zeroLog || cur <= 0) return 'C';
  const ratio = cur / Math.max(1, targetLogVal);
  if(ratio >= 1.15) return 'S';
  if(ratio >= 1.0) return 'A';
  if(ratio >= 0.65) return 'B';
  return 'C';
}
function startPrismTrial(trialId){
  if(activeTrial) return false;
  if(!isAscensionUnlocked(state) || !(state.ascensionCount>0)) return false;
  const tr = prismTrials.find(t => t.id === trialId);
  if(!tr) return false;
  const shards = state.ascensionShards || 0;
  if(shards < tr.cost) return false;

  trialSnapshot = {
    state: { ...JSON.parse(JSON.stringify(state)), ascensionShards: shards - tr.cost },
    wallTime
  };
  const preservedProg = cloneTrialProgress(state.trialProgress);
  state = {
    ...fresh(),
    ascensionUnlocked: true,
    autoAscSpendUnlocked: Boolean(state.autoAscSpendUnlocked),
    ascensionCount: state.ascensionCount || 0,
    ascensionShards: shards - tr.cost,
    ascUpgrades: { ...(state.ascUpgrades || {}) },
    unlockedMilestones: [...(state.unlockedMilestones || [])],
    unlockedAutoStages: [...(state.unlockedAutoStages || [])],
    stageHistory: cloneStageHistory(state.stageHistory),
    stageReachedFlags: defaultStageReachedFlags(),
    medalTickets: state.medalTickets || 0,
    medalChargeSec: state.medalChargeSec || 0,
    medalCounts: { ...(state.medalCounts || {}) },
    autoSettings: { ...defaultAutoSettings(), ...(state.autoSettings || {}) },
    trialProgress: preservedProg
  };
  state.bars[0].due = period(0);
  activeTrial = {
    id: tr.id,
    name: tr.name,
    remaining: tr.duration,
    duration: tr.duration,
    targetLog: tr.targetLog,
    sparkReward: tr.sparkReward,
    disableAuto: tr.disableAuto
  };
  wallTime = Date.now();
  trialSnapshot.wallTime = wallTime;
  save(); // Commit the entry cost immediately, even if the page is closed.
  return true;
}
function finishPrismTrial(aborted=false){
  if(!activeTrial || !trialSnapshot) return null;
  const tr = prismTrials.find(t => t.id === activeTrial.id);
  const rank = aborted ? '未挑戦' : computeTrialRank(state.fundsLog, activeTrial.targetLog);
  const restored = JSON.parse(JSON.stringify(trialSnapshot.state));
  const prevWall = trialSnapshot.wallTime || Date.now();
  trialSnapshot = null;
  activeTrial = null;

  restored.trialProgress = cloneTrialProgress(restored.trialProgress);
  let gainedSpark = 0;
  let rankUpText = '';
  if(!aborted && tr){
    const prevRank = restored.trialProgress.bestRanks[tr.id] || '未挑戦';
    const prevOrder = trialRankOrder[prevRank] || 0;
    const nextOrder = trialRankOrder[rank] || 0;
    if(nextOrder > prevOrder){
      restored.trialProgress.bestRanks[tr.id] = rank;
      gainedSpark = tr.sparkReward * (nextOrder - prevOrder);
      rankUpText = '（新記録！輝き +' + gainedSpark + '）';
    } else if(nextOrder >= 2){
      gainedSpark = 1;
      rankUpText = '（再挑戦ボーナス 輝き +1）';
    }
    restored.trialProgress.spark = safeCurrency((restored.trialProgress.spark || 0) + gainedSpark);
  }

  restored.fundsLog = restored.fundsLog === null ? zeroLog : restored.fundsLog;
  state = restored;
  lastDrawItems=[];
  state.savedAt = Date.now();
  wallTime = Math.max(Date.now(), prevWall);
  if(!aborted && tr && typeof playSe === 'function') playSe('milestone');
  save();
  return aborted
    ? '試練を中断して本編に復帰しました。'
    : tr.name + ' 完了！達成ランク：【' + rank + '】' + rankUpText;
}

const ascensionUnlockLog = 100;
const ascensionUpgrades = [
  {
    id: 'expResonance',
    name: '① 指数共鳴（ディメンション増幅）',
    desc: '10色倍率の合計指数そのものを累乗強化し、桁の壁を突破します。',
    maxLv: 25,
    baseCost: 2,
    costMul: 1.75,
    effectText: lv => '満タン獲得指数 ×' + (1 + lv * 0.05).toFixed(2)
  },
  {
    id: 'rankCompress',
    name: '② 昇格コスト圧縮',
    desc: '昇格1回ごとの費用上昇（初期 10^24倍）を大幅に緩和し、さらなる昇格へ到達可能にします。',
    maxLv: 20,
    baseCost: 3,
    costMul: 1.85,
    effectText: lv => '昇格費用指数 10^' + getRankCostExponent(lv).toFixed(1)
  },
  {
    id: 'capBreaker',
    name: '③ 虹ポイント限界突破',
    desc: '周期短縮・昇格倍率の上限を解放し、さらに倍率上昇(+0.01)を乗算強化します。',
    maxLv: 20,
    baseCost: 4,
    costMul: 1.8,
    effectText: lv => '周期上限 +' + (lv * 2) + ' / 昇格上限 +' + (lv * 5) + ' / 加算 ×' + (1 + lv * 0.6).toFixed(1)
  },
  {
    id: 'pointAmp',
    name: '④ 虹ポイント増幅炉',
    desc: '転生時に獲得できる虹ポイントを乗算増幅し、周回速度を飛躍させます。',
    maxLv: 25,
    baseCost: 3,
    costMul: 1.7,
    effectText: lv => '転生獲得pt ×' + (1.75 ** lv).toFixed(2)
  },
  {
    id: 'chronoCore',
    name: '⑤ クロノ・オーバードライブ',
    desc: '全バー周期を乗算短縮します。Lv.3以上で「自動昇華」機能も解放！',
    maxLv: 15,
    baseCost: 5,
    costMul: 2.0,
    effectText: lv => '基本周期 ×' + (0.75 ** lv).toFixed(3) + (lv >= 3 ? ' · 自動昇華解放済' : ' · Lv.3で自動昇華')
  },
  {
    id: 'promoRelax',
    name: '⑥ 昇格周期緩和',
    desc: '昇格時の周期倍率（初期 4倍）を研究Lvごとに0.2ずつ引き下げ、昇格時の跳ね上がりと周回速度低下を抑えます（下限 2倍）。',
    maxLv: 10,
    baseCost: 8,
    costMul: 1.75,
    effectText: lv => '昇格周期倍率 ×' + getPromoMultiplier({ascUpgrades:{promoRelax:lv}}).toFixed(1) + (lv >= 10 ? '（下限到達）' : '')
  }
];
function ascUpgradeCost(up, lv){
  return Math.max(1, Math.floor(up.baseCost * (up.costMul ** lv)));
}
function isAscensionUnlocked(s){
  return Boolean(s.ascensionUnlocked) || (s.ascensionCount || 0) > 0 || (s.ascensionShards || 0) > 0 || (Number.isFinite(s.fundsLog) && s.fundsLog >= ascensionUnlockLog);
}
function canAscend(s=state){
  return !activeTrial && isAscensionUnlocked(s) && Number.isFinite(s.fundsLog) && s.fundsLog >= ascensionUnlockLog;
}
function ascensionShardReward(s=state){
  if(!Number.isFinite(s.fundsLog) || s.fundsLog < ascensionUnlockLog) return 0;
  const over = s.fundsLog - ascensionUnlockLog;
  const mul = milestoneBonuses(s).shardMul * medalBonuses(s).shardMul;
  return Math.max(1, safeCurrency(((1 + over / 35) ** 1.15) * mul));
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
    rankCostExp: getRankCostExponent(lvComp),
    extraSpeedCap: lvCap * 2,
    extraRankCap: lvCap * 5,
    growthMul: 1 + lvCap * 0.6,
    pointMul: 1.75 ** lvPt,
    speedMul: 0.75 ** lvChr,
    autoAscendUnlocked: lvChr >= 3,
    promoMul: getPromoMultiplier(s)
  };
}
function isAutoStageUnlocked(s, id){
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
    rebirthTargetPoints: 5,
    autoAscend: false,
    pauseRebirthForAscend: true,
    ascendTargetShards: 10,
    autoAscSpend: false,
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
    if(st.checkUnlock(s)) pct += st.rebirthPct;
  }
  return 1 + pct / 100;
}

const stageMilestones = [
  { id: 'all_bars', label: '１．全10色解放', emptyText: '全10色のバー解放' },
  { id: 'funds_1e100', label: '２．e+100到達', emptyText: '資金 e+100 到達' },
  { id: 'funds_1e2000', label: '３．e+2000到達', emptyText: '資金 e+2000 到達' }
];
function defaultStageHistory(){
  return { all_bars: [], funds_1e100: [], funds_1e2000: [] };
}
function defaultStageReachedFlags(){
  return { all_bars: false, funds_1e100: false, funds_1e2000: false };
}

function fresh(){
  return {
    cycleVersion:5,fundsLog:zeroLog,time:0,runTime:0,savedAt:Date.now(),
    totalPoints:0,growthLevel:0,speedLevel:0,rankBoostLevel:0,
    rebirthCount:0,ascensionUnlocked:false,ascensionCount:0,ascensionShards:0,ascUpgrades:{},autoAscSpendUnlocked:false,
    unlockedMilestones:[],unlockedAutoStages:[],stageHistory:defaultStageHistory(),stageReachedFlags:defaultStageReachedFlags(),
    medalTickets:0,medalChargeSec:0,medalCounts:{},autoSettings:defaultAutoSettings(),
    autoDelayTimers:{rebirthReadyMs:0,ascendReadyMs:0},
    bars:defs.map(([, ,period],i)=>({level:0,rank:0,cycles:0,bonusSteps:0,stepsLog:null,due:i===0?period/gameSpeed:null}))
  };
}
function isUnlocked(bars,i){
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
      data.runTime = Number.isFinite(data.runTime)&&data.runTime>=0 ? data.runTime : 0;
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
        rebirthTargetPoints: targetPts,
        autoAscend: Boolean(rawAuto.autoAscend),
        pauseRebirthForAscend: rawAuto.pauseRebirthForAscend!==false,
        ascendTargetShards: Number.isSafeInteger(rawAuto.ascendTargetShards)&&rawAuto.ascendTargetShards>=1 ? rawAuto.ascendTargetShards : 10,
        autoAscSpend: Boolean(rawAuto.autoAscSpend),
        ascSpendStrategy: ['balanced','exp','rank','cap','point','chrono','promo'].includes(rawAuto.ascSpendStrategy) ? rawAuto.ascSpendStrategy : 'balanced',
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
      data.trialProgress=cloneTrialProgress(data.trialProgress);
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
panelButtons.forEach(button=>{
  button.onclick=()=>{
    $('game').dataset.mobilePanel=button.dataset.panel;
    panelButtons.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    if(typeof playSe==='function') playSe('click');
  };
});
const pointModeButtons=Array.from(document.querySelectorAll("[data-point-mode]"));
let pointMode='1';
const stepsLog=bar=>bar.stepsLog===null||bar.stepsLog===undefined?zeroLog:bar.stepsLog;
const factorLog=bar=>bar.due===null?0:addLogs(0,stepsLog(bar)-2);
const payoutExponent=()=>ascBonuses(state).expMul+milestoneBonuses(state).expBonus+medalBonuses(state).expBonus+trialBonuses(state).expBonus;
const payoutLog=()=>state.bars.reduce((sum,bar)=>sum+factorLog(bar),0)*payoutExponent();
const combinedSpeedMul=()=>milestoneBonuses(state).speedMul*medalBonuses(state).speedMul*ascBonuses(state).speedMul*trialBonuses(state).speedMul;
const combinedIncLog=()=>Math.log10(milestoneBonuses(state).incMul)+medalBonuses(state).incLog+Math.log10(ascBonuses(state).growthMul);
const combinedFundsLog=()=>medalBonuses(state).fundsLog;
const getSpeedCap=()=>speedCap+ascBonuses(state).extraSpeedCap;
const getRankBoostCap=()=>rankBoostCap+ascBonuses(state).extraRankCap;
const period=i=>barPeriod(i,state.bars[i].level,state.speedLevel,state.bars[i].rank,combinedSpeedMul(),state);
const rankMultiplier=()=>(baseRankMultiplier+state.rankBoostLevel*0.5+medalBonuses(state).rankBonus)*(getActiveTrialDef()?.rankBoostMul||1);
const incrementLog=bar=>Math.log10(1+state.growthLevel)+combinedIncLog()+bar.rank*Math.log10(rankMultiplier());
const canPromote=bar=>bar.due!==null&&bar.level===maxLevel&&bar.rank<getMaxRank();
const spentPoints=()=>upgradeCostRange(0,state.growthLevel,5)+upgradeCostRange(0,state.speedLevel,3)+upgradeCostRange(0,state.rankBoostLevel,3);
const points=()=>state.totalPoints-spentPoints();
const canRebirth=()=>state.bars.at(-1).due!==null;
const baseRebirthReward=()=>{
  const logVal=Math.max(0,addLogs(state.fundsLog,0));
  const scaledGain=Math.floor(logVal/5)+Math.floor((logVal**1.35)/25);
  return 1+scaledGain+milestoneBonuses(state).rebirthBonus+medalBonuses(state).rebirthBonus;
};
const rebirthReward=()=>Math.max(1,safeCurrency(baseRebirthReward()*autoRebirthMultiplier(state)*ascBonuses(state).pointMul*debugValue('rebirthRewardMultiplier')));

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
  const reward=rebirthReward();
  const {totalPoints,growthLevel,speedLevel,rankBoostLevel,rebirthCount,ascensionUnlocked,ascensionCount,ascensionShards,ascUpgrades,autoAscSpendUnlocked,unlockedMilestones,unlockedAutoStages,stageHistory,medalTickets,medalChargeSec,medalCounts,autoSettings,trialProgress}=state;
  const nextRebirthCount=(rebirthCount||0)+1;
  state={
    ...fresh(),
    totalPoints:safeCurrency(totalPoints+reward),
    growthLevel,speedLevel,rankBoostLevel,
    rebirthCount:nextRebirthCount,
    ascensionUnlocked:Boolean(ascensionUnlocked),
    ascensionCount:ascensionCount||0,
    ascensionShards:ascensionShards||0,
    ascUpgrades:{...(ascUpgrades||{})},
    autoAscSpendUnlocked:Boolean(autoAscSpendUnlocked),
    unlockedMilestones:[...(unlockedMilestones||[])],
    unlockedAutoStages:[...(unlockedAutoStages||[])],
    stageHistory:cloneStageHistory(stageHistory),
    stageReachedFlags:defaultStageReachedFlags(),
    medalTickets:medalTickets||0,
    medalChargeSec:medalChargeSec||0,
    medalCounts:{...(medalCounts||{})},
    autoSettings:{...defaultAutoSettings(),...(autoSettings||{})},
    trialProgress:cloneTrialProgress(trialProgress)
  };
  state.bars[0].due=period(0);
  evaluateMilestones(true);
  return reward;
}
function performAscension(){
  if(!canAscend(state)) return 0;
  const shards=ascensionShardReward(state);
  const {rebirthCount,ascensionCount,ascensionShards,ascUpgrades,autoAscSpendUnlocked,unlockedMilestones,unlockedAutoStages,stageHistory,medalTickets,medalChargeSec,medalCounts,autoSettings,trialProgress}=state;
  state={
    ...fresh(),
    rebirthCount:rebirthCount||0,
    ascensionUnlocked:true,
    ascensionCount:(ascensionCount||0)+1,
    ascensionShards:safeCurrency((ascensionShards||0)+shards),
    ascUpgrades:{...(ascUpgrades||{})},
    autoAscSpendUnlocked:Boolean(autoAscSpendUnlocked),
    unlockedMilestones:[...(unlockedMilestones||[])],
    unlockedAutoStages:[...(unlockedAutoStages||[])],
    stageHistory:cloneStageHistory(stageHistory),
    stageReachedFlags:defaultStageReachedFlags(),
    medalTickets:medalTickets||0,
    medalChargeSec:medalChargeSec||0,
    medalCounts:{...(medalCounts||{})},
    autoSettings:{...defaultAutoSettings(),...(autoSettings||{})},
    trialProgress:cloneTrialProgress(trialProgress)
  };
  state.bars[0].due=period(0);
  evaluateMilestones(true);
  return shards;
}
function buyAscUpgrade(id){
  const up=ascensionUpgrades.find(u=>u.id===id);
  if(!up || activeTrial) return false;
  const cur=(state.ascUpgrades&&state.ascUpgrades[id])||0;
  if(cur>=up.maxLv) return false;
  const cost=ascUpgradeCost(up,cur);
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
  const endLimit=allowPromote?getMaxRank()*rankStride+maxLevel:bar.rank*rankStride+maxLevel;
  let hi=Math.min(endLimit-start,mode==='max'?Infinity:Number(mode));
  if(!Number.isSafeInteger(hi)||hi<=0) return empty;
  const rankExp=ascBonuses(state).rankCostExp+(getActiveTrialDef()?.rankCostAdd||0);
  const discountLog=Math.log10(medalBonuses(state).costDisc);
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
  bar.cycles=Math.min(valueLimit,bar.cycles+count);
  bar.stepsLog=addLogs(stepsLog(bar),Math.log10(count)+incLog);
  // Legacy fields remain finite; stepsLog is authoritative in version 5.
  bar.bonusSteps=Math.min(valueLimit,Math.max(0,10**Math.min(Math.log10(valueLimit),bar.stepsLog)-bar.cycles));
}
function recordStageMilestones(atRunTime){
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
      state.fundsLog=addLogs(state.fundsLog,totalLog);
      state.runTime=(state.runTime||0)+dt;
      state.bars.forEach((bar,i)=>{if(counts[i]) addCycles(bar,counts[i],increments[i]);});
    }
    recordStageMilestones(state.runTime);
    evaluateMilestones(true);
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
    state.fundsLog=addLogs(state.fundsLog,rewardLog);
    addCycles(bar,1,increments[first]);
    bar.due+=periods[first];
    steps++;
  }
  const remDt=Math.max(0,seconds-consumed);
  if(remDt>0) state.runTime=(state.runTime||0)+remDt;
  for(const bar of state.bars) if(bar.due!==null) bar.due=Math.max(0,bar.due-seconds);
  recordStageMilestones(state.runTime);
  evaluateMilestones(true);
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
  state.fundsLog=subtractLogs(state.fundsLog,q.costLog);
  bar.rank=q.rank;
  bar.level=q.level;
  bar.due=state.time+fraction*period(i);
  for(let j=i+1;j<state.bars.length && isUnlocked(state.bars,j);j++){
    const next=state.bars[j];
    if(next.due===null) next.due=state.time+period(j);
  }
  recordStageMilestones(state.runTime || 0);
  evaluateMilestones(true);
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
    while(points()>0 && guard<50){
      if(!spendSinglePointByStrategy(cfg.pointStrategy)) break;
      guard++;
    }
  }
  const prioritizeAscend = !activeTrial && ascBonuses(state).autoAscendUnlocked && cfg.autoAscend && cfg.pauseRebirthForAscend;
  const ascendReadyNow = !activeTrial && ascBonuses(state).autoAscendUnlocked && cfg.autoAscend && canAscend(state) && ascensionShardReward(state)>=Math.max(1,Number(cfg.ascendTargetShards)||10);
  const canAutoRebirth = !prioritizeAscend && !ascendReadyNow && autoStages[3].checkUnlock(state) && cfg.autoRebirth && canRebirth();
  const targetPts = Math.max(1, Number(cfg.rebirthTargetPoints) || 1);
  const rebirthMet = canAutoRebirth && rebirthReward() >= targetPts;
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
  const canAutoAscend = ascBonuses(state).autoAscendUnlocked && cfg.autoAscend && canAscend(state);
  const targetShards = Math.max(1, Number(cfg.ascendTargetShards) || 10);
  const ascendMet = canAutoAscend && ascensionShardReward(state) >= targetShards;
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
  if(!activeTrial && isAutoAscSpendUnlocked(state) && cfg.autoAscSpend){
    let spentAny = false;
    let guard = 0;
    while(guard < 100){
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
  const allBarsOpen = canRebirth();
  const hasRebirthed = (state.rebirthCount||0) >= 1;
  const autoCount = autoUnlockedCount(state);
  const r1 = $('road-1'), r2 = $('road-2'), r3 = $('road-3');
  if(!r1) return;

  r1.classList.toggle('is-done', hasRebirthed);
  r1.classList.toggle('is-active', !hasRebirthed);
  $('road-st-1').textContent = hasRebirthed
    ? '転生 ' + state.rebirthCount + '回'
    : allBarsOpen
      ? '転生可能'
      : unlockedBarCount(state.bars) + ' / 10 色';

  const stage2Unlocked = autoCount >= 1;
  const rank2DoneCount = state.bars.filter(b => (b.rank||0) >= 2).length;
  r2.classList.toggle('is-done', autoCount >= autoStages.length);
  r2.classList.toggle('is-active', stage2Unlocked && autoCount < autoStages.length);
  $('road-st-2').textContent = stage2Unlocked
    ? '覚醒 ' + autoCount + ' / ' + autoStages.length
    : '①解放まで (' + rank2DoneCount + '/10)';

  const ascUnlocked = isAscensionUnlocked(state);
  const ascCnt = state.ascensionCount || 0;
  r3.classList.toggle('is-done', ascCnt >= 1);
  r3.classList.toggle('is-active', ascUnlocked && ascCnt === 0);
  $('road-st-3').textContent = ascCnt >= 1
    ? '昇華 ' + ascCnt + '回'
    : ascUnlocked
      ? '昇華可能'
      : 'e+100で解放';
}

let lastAutoSig = '';
function renderAutomation(){
  const list = $('auto-list');
  if(!list) return;
  const cfg = state.autoSettings || defaultAutoSettings();
  const bonusPct = Math.round((autoRebirthMultiplier(state) - 1) * 100);
  $('auto-rebirth-bonus').textContent = '転生報酬 +' + bonusPct + '%';
  const unlockedCnt = autoUnlockedCount(state);
  const rank2DoneCount = state.bars.filter(b => (b.rank||0) >= 2).length;
  $('auto-summary').textContent = unlockedCnt === 0
    ? '①は全10色のバーをそれぞれ2回昇格（現在 ' + rank2DoneCount + ' / 10 色達成）で解放され、②〜④も段階的に解放されます（最大 +' + (autoStages.reduce((a,b)=>a+b.rebirthPct,0)) + '% ボーナス）。'
    : '覚醒段階 ' + unlockedCnt + ' / ' + autoStages.length + ' 解放中！解放段階に応じて転生時の獲得ポイントに +' + bonusPct + '% のボーナスが乗ります。';

  const targetPts = Math.max(1, Number(cfg.rebirthTargetPoints) || 1);
  const targetShards = Math.max(1, Number(cfg.ascendTargetShards) || 10);
  const rebirthDelayMs = Math.max(0, Number(cfg.autoRebirthDelayMs) || 0);
  const ascendDelayMs = Math.max(0, Number(cfg.autoAscendDelayMs) || 0);
  const autoAscUnlocked = ascBonuses(state).autoAscendUnlocked;
  const autoAscSpendUnlocked = isAutoAscSpendUnlocked(state);
  const sig = JSON.stringify([
    autoStages.map(st => st.checkUnlock(state)),
    cfg.autoBar, cfg.autoPromote, cfg.autoPoints, cfg.pointStrategy, cfg.autoRebirth, targetPts, rebirthDelayMs,
    autoAscUnlocked, cfg.autoAscend, cfg.pauseRebirthForAscend, targetShards, ascendDelayMs,
    autoAscSpendUnlocked, cfg.autoAscSpend, cfg.ascSpendStrategy
  ]);
  if(sig === lastAutoSig) return;
  lastAutoSig = sig;

  const stageCardsHtml = autoStages.map(st => {
    const unlocked = st.checkUnlock(state);
    let controlHtml = '';
    if(!unlocked){
      controlHtml = '<span class="auto-lock-tag">' + st.unlockText + '</span>';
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
      controlHtml = '<button type="button" class="auto-toggle" data-auto-key="autoRebirth" aria-pressed="' + on + '">' + (on ? '自動転生 ON' : '自動転生 OFF') + '</button>' +
                    '<label class="auto-target-wrap">獲得 <input type="number" class="auto-num-input" data-auto-num="rebirthTargetPoints" min="1" step="1" value="' + targetPts + '" aria-label="自動転生の目標ポイント"> pt以上で</label>' +
                    '<label class="auto-target-wrap"><input type="number" class="auto-num-input" data-auto-num="autoRebirthDelayMs" min="0" step="50" value="' + rebirthDelayMs + '" aria-label="自動転生の待機ミリ秒"> ms待機して転生</label>';
    }
    return '<div class="auto-item' + (unlocked ? ' unlocked' : '') + '">' +
      '<div class="auto-top"><span class="auto-name">' + st.name + '</span><span class="bonus-chip">転生 +' + st.rebirthPct + '%</span></div>' +
      '<div class="auto-desc">' + st.desc + '</div>' +
      '<div class="auto-controls">' + controlHtml + '</div>' +
    '</div>';
  }).join('');

  const ascOn = Boolean(cfg.autoAscend);
  const ascControlHtml = autoAscUnlocked
    ? '<button type="button" class="auto-toggle" data-auto-key="autoAscend" aria-pressed="' + ascOn + '">' + (ascOn ? '自動昇華 ON' : '自動昇華 OFF') + '</button>' +
      '<button type="button" class="auto-toggle" data-auto-key="pauseRebirthForAscend" aria-pressed="' + Boolean(cfg.pauseRebirthForAscend) + '">昇華優先 ' + (cfg.pauseRebirthForAscend?'ON':'OFF') + '</button>' +
      '<label class="auto-target-wrap">獲得 <input type="number" class="auto-num-input" data-auto-num="ascendTargetShards" min="1" step="1" value="' + targetShards + '" aria-label="自動昇華の目標結晶"> 結晶以上で</label>' +
      '<label class="auto-target-wrap"><input type="number" class="auto-num-input" data-auto-num="autoAscendDelayMs" min="0" step="50" value="' + ascendDelayMs + '" aria-label="自動昇華の待機ミリ秒"> ms待機して昇華</label>'
    : '<span class="auto-lock-tag">解放条件：昇華強化「⑤ クロノ・オーバードライブ」Lv.3</span>';

  const ascCardHtml = '<div class="auto-item' + (autoAscUnlocked ? ' unlocked' : '') + '">' +
    '<div class="auto-top"><span class="auto-name">⑤ 自動昇華</span><span class="bonus-chip">昇華炉心</span></div>' +
    '<div class="auto-desc">昇華可能かつ指定した目標結晶数以上に達すると、自動で虹彩昇華を実行します。</div>' +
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
    ['promo', '⑥昇格緩和優先']
  ].map(([val, lbl]) => '<option value="' + val + '"' + (cfg.ascSpendStrategy===val?' selected':'') + '>' + lbl + '</option>').join('');
  const ascSpendControlHtml = autoAscSpendUnlocked
    ? '<button type="button" class="auto-toggle" data-auto-key="autoAscSpend" aria-pressed="' + ascSpendOn + '">' + (ascSpendOn ? '自動割り振り ON' : '自動割り振り OFF') + '</button>' +
      '<select class="auto-sub-select" data-auto-select="ascSpendStrategy" aria-label="結晶配分方針">' + spendOpts + '</select>'
    : '<span class="auto-lock-tag">解放条件：資金 e+1000 到達（現在 ' + moneyLog(state.fundsLog) + '）</span>';

  const ascSpendCardHtml = '<div class="auto-item' + (autoAscSpendUnlocked ? ' unlocked' : '') + '">' +
    '<div class="auto-top"><span class="auto-name">⑥ 結晶自動割り振り</span><span class="bonus-chip">e+1000</span></div>' +
    '<div class="auto-desc">所持している昇華結晶を、選択した方針に従って昇華強化へ自動で割り振ります。</div>' +
    '<div class="auto-controls">' + ascSpendControlHtml + '</div>' +
  '</div>';

  list.innerHTML = stageCardsHtml + ascCardHtml + ascSpendCardHtml;
}

$('auto-list').addEventListener('click', e => {
  const btn = e.target.closest('[data-auto-key]');
  if(!btn) return;
  const k = btn.dataset.autoKey;
  state.autoSettings[k] = !state.autoSettings[k];
  save();
  render();
});
$('auto-list').addEventListener('change', e => {
  const sel = e.target.closest('[data-auto-select]');
  if(sel){
    const k = sel.dataset.autoSelect;
    state.autoSettings[k] = sel.value;
    save();
    render();
    return;
  }
  const inp = e.target.closest('[data-auto-num]');
  if(inp){
    const k = inp.dataset.autoNum;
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
  $('run-elapsed').textContent = '現在周回 ' + formatDuration(state.runTime || 0);
  const hist = state.stageHistory || {};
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
  const banner = $('trial-banner');
  const listEl = $('trial-list');
  const sparkEl = $('trial-spark');
  const tb = trialBonuses(state);
  if(sparkEl){
    sparkEl.textContent = '輝き ' + tb.spark + ' · 周期 ×' + tb.speedMul.toFixed(3);
  }
  if(banner){
    const isRunning = Boolean(activeTrial);
    banner.hidden = !isRunning;
    banner.style.display = isRunning ? '' : 'none';
    if(isRunning){
      $('trial-active-name').textContent = activeTrial.name;
      $('trial-active-timer').textContent = '残り ' + activeTrial.remaining.toFixed(1) + '秒';
      $('trial-active-goal').textContent = '目標 e+' + activeTrial.targetLog + ' / 現在 ' + moneyLog(state.fundsLog);
    }
  }
  if(!listEl) return;
  const tp = cloneTrialProgress(state.trialProgress);
  const sig = JSON.stringify([unlocked, shards, Boolean(activeTrial), tp.bestRanks]);
  if(sig === lastTrialSig) return;
  lastTrialSig = sig;
  if(!unlocked){
    listEl.innerHTML = '<div class="trial-item"><div class="trial-desc">虹彩昇華を1回以上実行すると「試練のプリズム」が解放されます。</div></div>';
    return;
  }
  listEl.innerHTML = prismTrials.map(tr => {
    const best = tp.bestRanks[tr.id] || '未挑戦';
    const canAfford = !activeTrial && shards >= tr.cost;
    return '<div class="trial-item">' +
      '<div class="trial-top"><span class="trial-name">' + tr.name + '（' + tr.duration + '秒・目標 e+' + tr.targetLog + '）</span>' +
      '<span class="trial-rank-badge">最高：' + best + '</span></div>' +
      '<div class="trial-desc">' + tr.desc + '</div>' +
      '<div class="trial-foot"><span>報酬：' + tr.rewardText + '</span>' +
      '<button type="button" class="trial-start-btn" data-trial-id="' + tr.id + '"' + (canAfford ? '' : ' disabled') + '>' +
        (activeTrial ? '試練進行中' : tr.cost + ' 結晶で挑戦') +
      '</button></div>' +
    '</div>';
  }).join('');
}
$('history-tabs').addEventListener('click', e => {
  const btn = e.target.closest('[data-stage]');
  if(!btn) return;
  selectedHistoryStage = btn.dataset.stage;
  lastHistorySig = '';
  renderHistory();
});

let lastAscSig = '';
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
    ? '資金 e+100 以上で昇華可能（次段階目標 e+2000）。指数共鳴：×' + ab.expMul.toFixed(2) + ' ／ 昇格費用指数：10^' + ab.rankCostExp.toFixed(1) + ' ／ 昇格周期倍率：×' + ab.promoMul.toFixed(1)
    : '資金 e+100 到達で解放。昇華すると資金・バー・虹ポイントをリセットし、上位資源「昇華結晶」を獲得して指数共鳴や上限突破を研究できます。';

  const btn = $('ascend-btn');
  btn.disabled = !canAsc;
  btn.textContent = !unlocked
    ? '虹彩昇華（資金 e+100 到達で解放）'
    : canAsc
      ? '虹彩昇華を実行して +' + amount(reward) + ' 結晶'
      : '資金 e+100 以上で昇華可能（現在 ' + moneyLog(state.fundsLog) + '）';

  renderTrialSection(unlocked && count>0, shards);
  const sig = JSON.stringify([unlocked, shards, state.ascUpgrades || {}, Boolean(activeTrial)]);
  if(sig === lastAscSig) return;
  lastAscSig = sig;

  const listEl = $('asc-list');
  if(!unlocked){
    listEl.innerHTML = '';
    return;
  }
  listEl.innerHTML = ascensionUpgrades.map(up => {
    const lv = (state.ascUpgrades && state.ascUpgrades[up.id]) || 0;
    const maxed = lv >= up.maxLv;
    const cost = maxed ? 0 : ascUpgradeCost(up, lv);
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
    body: '資金・バー・虹ポイント・虹ポイント強化をリセットして上位次元へ昇華しますか？ 昇華結晶・昇華研究・自動調律の解放状態・虹メダル・称号・到達タイム履歴は引き継がれます。',
    sub: '獲得予定：昇華結晶 +' + amount(reward) + ' 結晶',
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
  if(s.autoAscSpendUnlocked) return true;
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
    promo: ['promoRelax', 'rankCompress', 'expResonance', 'pointAmp', 'capBreaker', 'chronoCore']
  };
  const order = orderMap[strategy] || orderMap.balanced;
  if(strategy === 'balanced'){
    const candidates = ascensionUpgrades
      .map(up => {
        const lv = state.ascUpgrades[up.id] || 0;
        const cost = lv >= up.maxLv ? Infinity : ascUpgradeCost(up, lv);
        return { id: up.id, cost };
      })
      .filter(c => c.cost <= shards)
      .sort((a, b) => a.cost - b.cost);
    if(!candidates.length) return false;
    return buyAscUpgrade(candidates[0].id);
  }
  for(const id of order){
    const up = ascensionUpgrades.find(u => u.id === id);
    if(!up) continue;
    const lv = state.ascUpgrades[up.id] || 0;
    if(lv >= up.maxLv) continue;
    const cost = ascUpgradeCost(up, lv);
    if(cost <= shards){
      return buyAscUpgrade(up.id);
    }
  }
  return false;
}

function isAutoActionReady(){
  const cfg = state.autoSettings || defaultAutoSettings();
  const rebirthReady = autoStages[3].checkUnlock(state) && cfg.autoRebirth && canRebirth() &&
    rebirthReward() >= Math.max(1, Number(cfg.rebirthTargetPoints) || 1);
  const ascendReady = ascBonuses(state).autoAscendUnlocked && cfg.autoAscend && canAscend(state) &&
    ascensionShardReward(state) >= Math.max(1, Number(cfg.ascendTargetShards) || 10);
  return rebirthReady || ascendReady;
}
function renderMobileNavBadges(){
  const readyMap = {
    ascend: canAscend(state),
    points: canRebirth(),
    medals: (state.medalTickets || 0) >= 1,
    auto: isAutoActionReady()
  };
  panelButtons.forEach(btn => {
    const isReady = Boolean(readyMap[btn.dataset.panel]);
    btn.classList.toggle('is-ready', isReady);
  });
}

function render(){
  renderRoadmap();
  renderAscension();
  renderAutomation();
  renderHistory();
  renderMilestones();
  renderMedals();
  renderMobileNavBadges();
  $('funds').textContent=moneyLog(state.fundsLog);
  $('payout').textContent=moneyLog(payoutLog()+combinedFundsLog());
  $('points').textContent=amount(points())+' pt';
  $('point-info').textContent=canRebirth()?'資金の指数・称号・メダル・自動化に応じて転生報酬が増加します。':
    '全10色を解放すると転生できます。';
  $('rebirth').disabled=!canRebirth();
  $('rebirth').textContent=canRebirth()?'転生で +'+rebirthReward()+' pt':'転生（虹バー解放で有効）';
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
  $('growth-effect').textContent=pointCost(gQ,false)+' · 現在は満タン1回につき +'+moneyLog(Math.log10(1+state.growthLevel)+combinedIncLog()-2);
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
    $('time'+i).textContent=locked?'バー'+defs[i-1][0]+' Lv. '+unlockLevel+' で解放':'周期 '+(duration<.1?duration.toExponential(2):duration.toFixed(2))+' 秒 · 満タン +'+moneyLog(incrementLog(bar)-2);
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
    $('cost'+i).textContent=locked?'解放待ち':!count&&bar.rank===getMaxRank()&&bar.level===maxLevel?'上限到達':
      count?(levels?'+'+levels+' Lv / ':'')+(costLog===zeroLog?'無料':moneyLog(costLog)):'次の1 Lv / '+moneyLog(costLog);
    button.disabled=!count||state.fundsLog<costLog;
  });
  $('bulk').disabled=defs.every((_,i)=>$('buy'+i).disabled);
  modeButtons.forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.mode===purchaseMode));
  });
}
defs.forEach((_,i)=>{$('buy'+i).onclick=()=>{
  sync();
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
  sync();
  buyAll();
  if(typeof playSe==='function') playSe('upgrade');
  $('bulk-result').textContent='';
  save();
  render();
};
$('rebirth').onclick=()=>{
  sync();
  if(!canRebirth()) return;
  const reward=rebirthReward();
  openModal({
    title:'転生の確認',
    body:'資金・バーのレベル・昇格・倍率を初期状態に戻して転生しますか？ 虹ポイント・虹ポイント強化・自動調律の解放状態・虹メダル・称号と永続ボーナスは引き継がれます。',
    sub:'獲得予定：虹ポイント +' + reward + ' pt',
    okText:'転生する',
    onConfirm:()=>{
      sync();
      if(!canRebirth()) return;
      const got=rebirth();
      if(typeof playSe==='function') playSe('rebirth');
      effect($('effect-veil'),[{opacity:0},{opacity:.45,offset:.24},{opacity:0}],900);
      $('bulk-result').textContent='転生で虹ポイントを '+got+' pt 獲得しました。';
      wallTime=state.savedAt;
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
  sync();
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
        sub: `資金: ${fundsText} / 転生: ${rbText}回 / 昇華: ${ascText}回`,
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
  openModal({
    title:'データの初期化',
    body:'バー・資金・虹ポイント・虹メダル・称号をすべて初期状態に戻しますか？',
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
    $('bulk-result').textContent = '試練を開始しました！制限時間内に高ランクを目指しましょう。';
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
if(!debugMode) advance(Math.min(maxOffline,Math.max(0,(wallTime-state.savedAt)/1000)),true);
save();
render();
setInterval(()=>{sync();render();},50);
setInterval(()=>{sync();save();},3000);
window.addEventListener('pagehide',()=>{sync();save();});