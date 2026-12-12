'use strict';

const milestones = [
  { id:'unlock_5', name:'五色の兆し', desc:'5色目の紫バーを解放する', rewardText:'全バー周期 ×0.97', speedMul:0.97, incMul:1, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'funds_1e6', name:'百万の煌めき', desc:'資金 1.000e+6 に到達する', rewardText:'満タン加算 ×1.15', speedMul:1, incMul:1.15, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'unlock_10', name:'虹彩の架け橋', desc:'全10色の虹バーを解放する', rewardText:'全バー周期 ×0.95', speedMul:0.95, incMul:1, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'funds_1e10', name:'百億のスペクトル', desc:'資金 1.000e+10 に到達する', rewardText:'満タン加算 ×1.25', speedMul:1, incMul:1.25, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'first_promo', name:'昇華の瞬き', desc:'いずれかのバーを1回昇格する', rewardText:'満タン加算 ×1.30', speedMul:1, incMul:1.3, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'rebirth_1', name:'輪廻のプリズム', desc:'転生を1回行う', rewardText:'転生獲得 +1 pt', speedMul:1, incMul:1, rebirthBonus:1, shardMul:1, expBonus:0 },
  { id:'all_promo_1', name:'十色の昇華', desc:'全10色のバーをそれぞれ1回昇格する', rewardText:'全バー周期 ×0.95', speedMul:0.95, incMul:1, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'funds_1e18', name:'百京の波動', desc:'資金 1.000e+18 に到達する', rewardText:'全バー周期 ×0.94', speedMul:0.94, incMul:1, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'promo_5', name:'調律の達人', desc:'累計昇格回数が5回に到達する', rewardText:'満タン加算 ×1.50', speedMul:1, incMul:1.5, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'all_promo_2', name:'二重の虹輪', desc:'全10色のバーをそれぞれ2回昇格する', rewardText:'満タン加算 ×1.35', speedMul:1, incMul:1.35, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'rebirth_5', name:'万華の継承者', desc:'転生を累計5回行う', rewardText:'転生獲得 +2 pt', speedMul:1, incMul:1, rebirthBonus:2, shardMul:1, expBonus:0 },
  { id:'all_promo_4', name:'四重の極光', desc:'全10色のバーをそれぞれ4回昇格する', rewardText:'全バー周期 ×0.93 · 転生獲得 +1 pt', speedMul:0.93, incMul:1, rebirthBonus:1, shardMul:1, expBonus:0 },
  { id:'points_25', name:'虹彩の超越者', desc:'累計虹ポイントが25 ptに到達する', rewardText:'全バー周期 ×0.92 · 満タン加算 ×1.50', speedMul:0.92, incMul:1.5, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'all_promo_6', name:'六極の天蓋', desc:'全10色のバーをそれぞれ6回昇格する', rewardText:'満タン加算 ×1.80 · 転生獲得 +2 pt', speedMul:1, incMul:1.8, rebirthBonus:2, shardMul:1, expBonus:0 },
  // 虹彩昇華（プリズム炉心）対応マイルストーン
  { id:'ascend_1', name:'炉心の点火者', desc:'虹彩昇華を1回実行する', rewardText:'全バー周期 ×0.94', speedMul:0.94, incMul:1, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'funds_1e150', name:'百五十桁の境界', desc:'資金 1.000e+150 に到達する', rewardText:'満タン獲得指数 +0.02', speedMul:1, incMul:1, rebirthBonus:0, shardMul:1, expBonus:0.02 },
  { id:'ascend_5', name:'次元の錬金術師', desc:'虹彩昇華を累計5回実行する', rewardText:'転生獲得 +3 pt', speedMul:1, incMul:1, rebirthBonus:3, shardMul:1, expBonus:0 },
  { id:'all_promo_10', name:'十極のプリズム炉心', desc:'全10色のバーをそれぞれ10回昇格する', rewardText:'満タン獲得指数 +0.04', speedMul:1, incMul:1, rebirthBonus:0, shardMul:1, expBonus:0.04 }
];
const evoLevels = [
  { lv:1, label:'虹彩 Lv.1', title:'微光の観測者', aura1:'#172f4d', aura2:'#281845', aura3:'transparent', glow:1.0 },
  { lv:2, label:'虹彩 Lv.2', title:'彩光の調律師', aura1:'#18385c', aura2:'#331b57', aura3:'#124b5944', glow:1.22 },
  { lv:3, label:'虹彩 Lv.3', title:'光輪の導き手', aura1:'#1c456e', aura2:'#3d1f66', aura3:'#3d2b6e52', glow:1.45 },
  { lv:4, label:'虹彩 Lv.4', title:'プリズムの覇者', aura1:'#234e7d', aura2:'#4b2273', aura3:'#245c665c', glow:1.72 },
  { lv:5, label:'虹彩 Lv.5', title:'虹彩の超越者', aura1:'#2b5b8c', aura2:'#592682', aura3:'#386b7366', glow:2.0 },
  { lv:6, label:'虹彩 Lv.6', title:'星雲の昇華者', aura1:'#352778', aura2:'#63216e', aura3:'#1d6b7870', glow:2.2 },
  { lv:7, label:'虹彩 Lv.7', title:'次元プリズムの主', aura1:'#432585', aura2:'#782373', aura3:'#287d807a', glow:2.4 },
  { lv:8, label:'虹彩 Lv.8', title:'無限虹彩の創造主', aura1:'#522694', aura2:'#8c267a', aura3:'#35948c88', glow:2.65 }
];

function checkMilestoneCondition(id,s){
  switch(id){
    case 'unlock_5': return unlockedBarCount(s.bars)>=5;
    case 'funds_1e6': return s.fundsLog>=6;
    case 'unlock_10': return unlockedBarCount(s.bars)>=10;
    case 'funds_1e10': return s.fundsLog>=10;
    case 'first_promo': return totalRanks(s.bars)>=1;
    case 'rebirth_1': return (s.rebirthCount||0)>=1;
    case 'funds_1e18': return s.fundsLog>=18;
    case 'all_promo_1': return allBarsRankAtLeast(s.bars, 1);
    case 'promo_5': return totalRanks(s.bars)>=5;
    case 'all_promo_2': return allBarsRankAtLeast(s.bars, 2);
    case 'rebirth_5': return (s.rebirthCount||0)>=5;
    case 'all_promo_4': return allBarsRankAtLeast(s.bars, 4);
    case 'points_25': return (s.totalPoints||0)>=25;
    case 'all_promo_6': return allBarsRankAtLeast(s.bars, 6);
    case 'ascend_1': return (s.ascensionCount||0)>=1;
    case 'funds_1e150': return s.fundsLog>=150;
    case 'ascend_5': return (s.ascensionCount||0)>=5;
    case 'all_promo_10': return allBarsRankAtLeast(s.bars, 10);
    default: return false;
  }
}

function milestoneBonuses(s){
  const set=new Set(s.unlockedMilestones||[]);
  let speedMul=1, incMul=1, rebirthBonus=0, shardMul=1, expBonus=0;
  for(const m of milestones){
    if(set.has(m.id)){
      speedMul*=m.speedMul;
      incMul*=m.incMul;
      rebirthBonus+=m.rebirthBonus;
      if(m.shardMul && m.shardMul!==1) shardMul*=m.shardMul;
      if(m.expBonus) expBonus+=m.expBonus;
    }
  }
  return { speedMul, incMul, rebirthBonus, shardMul, expBonus, count:set.size };
}

function evolutionTier(s){
  const count=(s.unlockedMilestones||[]).length;
  const asc=(s.ascensionCount||0)+(s.awakening?.pastAscensions||0);
  if(asc>=15 && count>=18) return evoLevels[7];
  if(asc>=5 && count>=16) return evoLevels[6];
  if(asc>=1 && count>=14) return evoLevels[5];
  if(count>=14) return evoLevels[4];
  if(count>=10) return evoLevels[3];
  if(count>=6) return evoLevels[2];
  if(count>=3) return evoLevels[1];
  return evoLevels[0];
}

function evaluateMilestones(notify=true){
  if(activeTrial)return;
  const prevEvo=evolutionTier(state).lv;
  const owned=new Set(state.unlockedMilestones||[]);
  const newly=[];
  for(const m of milestones){
    if(!owned.has(m.id)&&checkMilestoneCondition(m.id,state)){
      owned.add(m.id);
      state.unlockedMilestones.push(m.id);
      newly.push(m);
    }
  }
  if(!Array.isArray(state.unlockedAutoStages)) state.unlockedAutoStages=[];
  const ownedAuto=new Set(state.unlockedAutoStages);
  const newlyAuto=[];
  for(const st of autoStages){
    if(!ownedAuto.has(st.id)&&st.checkCondition(state)){
      ownedAuto.add(st.id);
      state.unlockedAutoStages.push(st.id);
      newlyAuto.push(st);
    }
  }
  if(!state.ascensionUnlocked && Number.isFinite(state.fundsLog) && state.fundsLog >= ascensionUnlockLog){
    state.ascensionUnlocked = true;
    if(notify){
      showToast('新システム解放：「虹彩昇華」','昇華結晶で指数共鳴・昇格圧縮・上限突破が可能になりました！');
    }
  }
  const nextEvo=evolutionTier(state);
  if(notify&&newly.length){
    if(typeof playSe==='function') playSe('milestone');
    for(const m of newly){
      showToast('称号獲得：「'+m.name+'」',m.rewardText);
    }
  }
  if(notify&&newlyAuto.length){
    for(const st of newlyAuto){
      showToast('自動調律解放：'+st.name,'転生報酬 +'+st.rebirthPct+'%（転生後も引き継ぎ）');
    }
  }
  if(notify&&nextEvo.lv>prevEvo){
    showToast('虹彩エフェクト進化（'+nextEvo.label+'）','称号「'+nextEvo.title+'」の輝きが増しました');
  }
}

let lastMilestoneSig=null;
function renderMilestones(){
  const sig=JSON.stringify([state.unlockedMilestones,state.unlockedAutoStages,state.ascensionCount,state.awakening?.pastAscensions,state.medalCounts,totalRanks(state.bars)]);
  if(sig===lastMilestoneSig) return;
  lastMilestoneSig=sig;
  const owned=new Set(state.unlockedMilestones||[]);
  const evo=evolutionTier(state);
  const bonus=milestoneBonuses(state);
  document.body.dataset.evo=String(evo.lv);
  document.documentElement.style.setProperty('--aura-1',evo.aura1);
  document.documentElement.style.setProperty('--aura-2',evo.aura2);
  document.documentElement.style.setProperty('--aura-3',evo.aura3);
  document.documentElement.style.setProperty('--glow-strength',String(evo.glow));
  $('title-name').textContent=evo.title;
  $('evo-label').textContent=evo.label;
  $('ms-title').textContent=evo.title;
  $('ms-evo-desc').textContent=evo.label;
  $('ms-count').textContent=owned.size+' / '+milestones.length;
  const chips=[
    '<span class="bonus-chip">周期 ×'+bonus.speedMul.toFixed(3)+'</span>',
    '<span class="bonus-chip">加算 ×'+bonus.incMul.toFixed(2)+'</span>',
    '<span class="bonus-chip">転生 +'+Math.max(1,Math.floor((1+bonus.rebirthBonus+medalBonuses(state).rebirthBonus)*autoRebirthMultiplier(state)))+' pt〜</span>'
  ];
  if(bonus.shardMul>1) chips.push('<span class="bonus-chip">昇華結晶 ×'+bonus.shardMul.toFixed(2)+'</span>');
  if(bonus.expBonus>0) chips.push('<span class="bonus-chip">獲得指数 +'+bonus.expBonus.toFixed(2)+'</span>');
  $('bonus-strip').innerHTML=chips.join('');
  $('milestone-list').innerHTML=milestones.map(m=>{
    const done=owned.has(m.id);
    return '<div class="ms-item'+(done?' unlocked':'')+'">'+
      '<div class="ms-top"><span class="ms-name">'+m.name+'</span><span class="ms-tag">'+(done?'達成済':'未達成')+'</span></div>'+
      '<div class="ms-desc">'+m.desc+'</div>'+
      '<div class="ms-reward">効果：'+m.rewardText+'</div>'+
    '</div>';
  }).join('');
}
