'use strict';
// Debug operations are isolated from the ordinary save key.
const debugCheckpointKey=key+'-checkpoint';
function debugRequire(){if(!debugMode)throw Error('デバッグ専用機能です');if(activeTrial)throw Error('試練を終了してから操作してください');}
function debugApplyConfig(raw){
  debugRequire();
  const next=validateDebugConfig(raw);
  const fractions=state.bars.map((b,i)=>b.due===null?null:Math.max(0,Math.min(1,(b.due-state.time)/period(i))));
  debugConfig=next;
  ({levelSpeedFactor,levelCostGrowth,promotionPeriodMultiplier,baseRankMultiplier,rankCostExponent}=next);
  levelCostPrefixes=buildLevelCostPrefixes();
  state.bars.forEach((b,i)=>{if(fractions[i]!==null)b.due=state.time+fractions[i]*period(i);});
  localStorage.setItem(key+'-config',JSON.stringify(next));
  wallTime=Date.now();
}
function debugRefresh(){
  evaluateMilestones(false);
  lastAutoSig=lastHistorySig=lastTrialSig=lastAscSig='';
  lastMedalSig=lastMilestoneSig=null;
  lastDrawItems=[];
  state.bars.forEach((b,i)=>seenCycles[i]=b.cycles);
  wallTime=Date.now();save();render();
}
function debugSetResources(fundsLog,availablePoints,shards){
  debugRequire();
  if(!(fundsLog===zeroLog||Number.isFinite(fundsLog)&&Math.abs(fundsLog)<=1e7))throw Error('資金指数の範囲外');
  if(!Number.isSafeInteger(availablePoints)||availablePoints<0||!Number.isSafeInteger(availablePoints+spentPoints())||!Number.isSafeInteger(shards)||shards<0)throw Error('ポイント・結晶は安全な非負整数で指定してください');
  state.fundsLog=fundsLog;state.totalPoints=availablePoints+spentPoints();state.ascensionShards=shards;debugRefresh();
}
function debugSetBars(rank,level){
  debugRequire();
  if(!Number.isInteger(rank)||rank<0||rank>getMaxRank()||!Number.isInteger(level)||level<0||level>maxLevel)throw Error('昇格・レベルの範囲外');
  state.bars.forEach((b,i)=>{b.rank=rank;b.level=level;});
  state.bars.forEach((b,i)=>b.due=isUnlocked(state.bars,i)?state.time+period(i):null);
  debugRefresh();
}
function debugPreset(id){
  debugRequire();
  if(!['fresh','rebirth','autoBar','autoPromote','allAuto','ascend'].includes(id))throw Error('不明なプリセット');
  state=fresh();
  if(id==='rebirth'){state.rebirthCount=1;state.totalPoints=2;state.unlockedMilestones=['unlock_5','unlock_10','rebirth_1'];}
  const setups={autoBar:[0,0,6,0],autoPromote:[1,1,30,0],allAuto:[8,3,80,3]};
  if(setups[id]){
    const [rb,rank,funds,minimum]=setups[id];state.rebirthCount=rb;state.totalPoints=rb*3;state.fundsLog=funds;
    state.bars.forEach((b,i)=>{b.rank=i===9?minimum:rank;b.level=60;b.stepsLog=rank*2+2;b.due=period(i);});
    if(id==='autoBar')state.bars.forEach(b=>b.level=5);
    if(id==='autoPromote')state.bars[9].rank=0;
  }
  if(id==='ascend'){state.rebirthCount=13;state.ascensionCount=1;state.ascensionUnlocked=true;state.ascensionShards=1;state.unlockedAutoStages=autoStages.map(x=>x.id);state.unlockedMilestones=milestones.filter(m=>!['ascend_5','all_promo_10','funds_1e150'].includes(m.id)).map(m=>m.id);}
  evaluateMilestones(false);state.bars.forEach((b,i)=>{if(b.due!==null)b.due=state.time+period(i);});
  debugRefresh();
}
function debugSetTrialLevel(id,lv){
  debugRequire();const tr=prismTrials.find(t=>t.id===id);
  if(!tr||!Number.isInteger(lv)||lv<0||lv>100)throw Error('試練Lvは0～100の整数');
  state.trialProgress=cloneTrialProgress(state.trialProgress);state.trialProgress.bestLevels[id]=lv;
  if(lv===0)delete state.trialProgress.bestPeaks[id];else state.trialProgress.bestPeaks[id]=trialTarget(tr,lv);
  debugRefresh();
}
function debugSetMedals(id,count){debugRequire();if(!Number.isSafeInteger(count)||count<0||count>1000000||id!=='all'&&!medals.some(m=>m.id===id))throw Error('メダル指定が不正です');for(const m of medals)if(id==='all'||id===m.id){if(count)state.medalCounts[m.id]=count;else delete state.medalCounts[m.id];}debugRefresh();}
function debugSetAchievement(id,value){debugRequire();if(!achievementDefs.some(d=>d[0]===id)||!Number.isFinite(value)||value<0||value>Number.MAX_SAFE_INTEGER)throw Error('実績記録が不正です');state.achievements[id]=value;debugRefresh();}
function debugSaveCheckpoint(){debugRequire();localStorage.setItem(debugCheckpointKey,JSON.stringify({state,config:debugConfig,at:new Date().toISOString()}));}
function debugRestoreCheckpoint(){
  debugRequire();const raw=JSON.parse(localStorage.getItem(debugCheckpointKey)||'null');
  const restored=raw&&parseSaveData(raw.state);if(!restored)throw Error('有効なチェックポイントがありません');
  debugApplyConfig(raw.config);state=restored;debugRefresh();
}
function debugReadFunds(s){
  const v=String(s).trim();if(v==='0')return zeroLog;
  const m=/^(\d+(?:\.\d+)?|\.\d+)(?:e([+-]?\d+))?$/i.exec(v);
  if(!m||!(Number(m[1])>0))throw Error('資金は 0、100、1e+100 などで入力してください');
  const log=Math.log10(Number(m[1]))+Number(m[2]||0);if(!Number.isFinite(log)||Math.abs(log)>1e7)throw Error('資金指数の範囲外');return log;
}
if(debugMode && typeof document.querySelector==='function'){
  const panel=document.createElement('details');panel.id='debug-panel';panel.open=true;
  panel.innerHTML=`<summary>🛠 開発者モード（テスト専用セーブ）</summary>
    <div class="debug-content"><p>通常データには影響しません。試練中は設定変更不可。プリセットは近似のテスト用状態です。</p>
    <div class="debug-actions"><a href="?">通常モードに戻る</a><button type="button" id="debug-read">現在値を入力欄へ</button></div>
    <h3>ゲーム速度</h3><div class="debug-actions" id="debug-speeds">${[0,1,10,100,1000].map(n=>`<button type="button" data-debug-speed="${n}">${n===0?'停止':'×'+n}</button>`).join('')}</div><p id="debug-speed-status"></p>
    <h3>資源・全バーの変更</h3><div class="debug-grid">
    <label>資金（例 1e+100）<input id="debug-funds" type="text" inputmode="text"></label><label>未使用虹ポイント<input id="debug-points" type="number" min="0" step="1"></label><label>昇華結晶<input id="debug-shards" type="number" min="0" step="1"></label><button type="button" id="debug-resources">資源を適用</button>
    <label>全バー昇格<input id="debug-rank" type="number" min="0" max="10000"></label><label>全バーレベル<input id="debug-level" type="number" min="0" max="60"></label><button type="button" id="debug-bars">バーを適用</button></div>
    <h3>バランス設定</h3><div class="debug-grid">${Object.entries({rankCostExponent:'昇格費用指数',promotionPeriodMultiplier:'昇格周期倍率',baseRankMultiplier:'昇格加算倍率',levelSpeedFactor:'レベル周期倍率',levelCostGrowth:'レベル費用倍率',rebirthRewardMultiplier:'転生報酬倍率'}).map(([k,label])=>`<label>${label}<input id="debug-param-${k}" type="number" step="any" min="${debugLimits[k][0]}" max="${debugLimits[k][1]}"></label>`).join('')}</div><div class="debug-actions"><button type="button" id="debug-apply">設定を適用</button><button type="button" id="debug-default">標準設定に戻す</button></div>
    <h3>テスト開始地点</h3><div class="debug-actions">${Object.entries({fresh:'初期状態',rebirth:'初回転生直後（2pt）',autoBar:'自動強化解放直前',autoPromote:'自動昇格解放直前',allAuto:'全自動化解放直後',ascend:'初回昇華直後'}).map(([k,v])=>`<button type="button" data-debug-preset="${k}">${v}</button>`).join('')}</div>
    <h3>試練の達成Lv（テスト専用）</h3><div class="debug-grid"><label>試練<select id="debug-trial-id">${prismTrials.map(t=>`<option value="${t.id}">${t.name}</option>`).join('')}</select></label><label>達成Lv<input id="debug-trial-lv" type="number" min="0" max="100" step="1" value="0"></label><button type="button" id="debug-trial-apply">達成Lvを適用</button></div><h3>メダル所持数</h3><div class="debug-grid"><label>対象<select id="debug-medal-id"><option value="all">全種類</option>${medals.map(m=>`<option value="${m.id}">${m.name}</option>`).join('')}</select></label><label>枚数<input id="debug-medal-count" type="number" min="0" max="1000000" step="1" value="1"></label><button id="debug-medal-apply" type="button">所持数を適用</button></div><h3>実績記録（現在の本編記録を下回る値は補正）</h3><div class="debug-grid"><label>実績<select id="debug-ach-id">${achievementDefs.map(x=>`<option value="${x[0]}">${x[1]}</option>`).join('')}</select></label><label>記録値（資金は指数、時間は秒）<input id="debug-ach-value" type="number" min="0" max="9007199254740991" step="any" value="0"></label><button type="button" id="debug-ach-apply">記録値を適用</button></div><h3>チェックポイント（1枠）</h3><div class="debug-actions"><button type="button" id="debug-save">保存</button><button type="button" id="debug-restore">復元</button></div><p id="debug-checkpoint-status"></p><p id="debug-message" role="status"></p></div>`;
  document.getElementById('game').prepend(panel);
  const d=id=>document.getElementById('debug-'+id);
  function refreshInputs(){
    d('funds').value=state.fundsLog===zeroLog?'0':`1e${state.fundsLog>=0?'+':''}${Math.floor(state.fundsLog)}`;
    if(state.fundsLog!==zeroLog){const e=Math.floor(state.fundsLog);d('funds').value=`${10**(state.fundsLog-e)}e${e}`;}
    d('points').value=points();d('shards').value=state.ascensionShards;d('rank').value=state.bars[0].rank;d('level').value=state.bars[0].level;
    for(const k of Object.keys(debugDefaults))if(k!=='speed')d('param-'+k).value=debugConfig[k];
    d('speed-status').textContent=debugConfig.speed===0?'停止中':`現在の速度：×${debugConfig.speed}（高倍率は近似・端末性能に依存）`;
    let cp;try{cp=JSON.parse(localStorage.getItem(debugCheckpointKey));}catch{}d('checkpoint-status').textContent=cp?'保存済み：'+cp.at:'未保存';
  }
  function readInt(id){const input=d(id);if(!input.value||!input.checkValidity()||!Number.isSafeInteger(Number(input.value)))throw Error('整数を入力してください');return Number(input.value);}
  const action=(fn,refresh=true)=>()=>{try{debugRequire();sync();fn();if(refresh)refreshInputs();d('message').textContent='操作完了';}catch(e){d('message').textContent=e.message;}};
  d('ach-id').onchange=()=>{d('ach-value').value=state.achievements[d('ach-id').value]||0;};
  d('ach-apply').onclick=action(()=>{const x=d('ach-value');if(!x.value||!x.checkValidity())throw Error('記録値が不正です');debugSetAchievement(d('ach-id').value,Number(x.value));});
  d('medal-apply').onclick=action(()=>debugSetMedals(d('medal-id').value,readInt('medal-count')));
  d('read').onclick=action(()=>{});d('resources').onclick=action(()=>debugSetResources(debugReadFunds(d('funds').value),readInt('points'),readInt('shards')));
  d('bars').onclick=action(()=>debugSetBars(readInt('rank'),readInt('level')));
  d('apply').onclick=action(()=>{const next={...debugConfig};for(const k of Object.keys(debugDefaults))if(k!=='speed'){const input=d('param-'+k);if(!input.value||!input.checkValidity())throw Error('設定値の範囲を確認してください');next[k]=Number(input.value);}debugApplyConfig(next);debugRefresh();});
  d('default').onclick=action(()=>{debugApplyConfig({...debugDefaults,speed:debugConfig.speed});debugRefresh();});
  panel.querySelectorAll('[data-debug-speed]').forEach(b=>b.onclick=action(()=>{debugApplyConfig({...debugConfig,speed:Number(b.dataset.debugSpeed)});debugRefresh();},false));
  panel.querySelectorAll('[data-debug-speed]').forEach(b=>{const old=b.onclick;b.onclick=()=>{old();d('speed-status').textContent=debugConfig.speed===0?'停止中':`現在の速度：×${debugConfig.speed}（高倍率は近似・端末性能に依存）`;};});
  panel.querySelectorAll('[data-debug-preset]').forEach(b=>b.onclick=action(()=>{if(confirm('テストデータを置き換えますか？'))debugPreset(b.dataset.debugPreset);}));
  d('trial-apply').onclick=action(()=>debugSetTrialLevel(d('trial-id').value,readInt('trial-lv')));d('trial-id').onchange=()=>{d('trial-lv').value=cloneTrialProgress(state.trialProgress).bestLevels[d('trial-id').value];};d('save').onclick=action(debugSaveCheckpoint);d('restore').onclick=action(()=>{if(confirm('チェックポイントに戻りますか？'))debugRestoreCheckpoint();});refreshInputs();
}
