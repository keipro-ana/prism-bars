'use strict';

const medals = [
  // N (1-2面帯)
  { id:'rumia', name:'ルーミア', title:'宵闇の妖怪', rarity:'N', weight:100, effText:'1枚につき全バー周期 ×0.992', speedMul:0.992, incMul:1, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'cirno', name:'チルノ', title:'湖上の氷精', rarity:'N', weight:100, effText:'1枚につき満タン加算 +1.5%', speedMul:1, incMul:1.015, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'daiyousei', name:'大妖精', title:'森の小さな妖精', rarity:'N', weight:100, effText:'1枚につき獲得霊力 +3%', speedMul:1, incMul:1, fundsMul:1.03, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'chen', name:'橙', title:'仙人の式神', rarity:'N', weight:100, effText:'1枚につき強化費用 -1.5%', speedMul:1, incMul:1, fundsMul:1, costDisc:0.985, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  // R (3-4面帯)
  { id:'meiling', name:'紅美鈴', title:'紅魔館の門番', rarity:'R', weight:45, effText:'1枚につき全バー周期 ×0.985', speedMul:0.985, incMul:1, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'patchouli', name:'パチュリー', title:'動かない大図書館', rarity:'R', weight:45, effText:'1枚につき満タン加算 +3.5%', speedMul:1, incMul:1.035, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'alice', name:'アリス', title:'七色の人形遣い', rarity:'R', weight:45, effText:'1枚につき獲得霊力 +6%', speedMul:1, incMul:1, fundsMul:1.06, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'youmu', name:'魂魄妖夢', title:'半人半霊の庭師', rarity:'R', weight:45, effText:'1枚につき全バー周期 ×0.982', speedMul:0.982, incMul:1, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  // SR (5面・中ボス〜ボス帯)
  { id:'sakuya', name:'十六夜咲夜', title:'完全で瀟洒な従者', rarity:'SR', weight:18, effText:'1枚につき全バー周期 ×0.975', speedMul:0.975, incMul:1, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'sanae', name:'東風谷早苗', title:'現人神の巫女', rarity:'SR', weight:18, effText:'1枚につき獲得霊力 +12%', speedMul:1, incMul:1, fundsMul:1.12, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'reisen', name:'鈴仙', title:'狂気の月の兎', rarity:'SR', weight:18, effText:'1枚につき昇格加算倍率 +0.05', speedMul:1, incMul:1, fundsMul:1, costDisc:1, rankBonus:0.05, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'satori', name:'古明地さとり', title:'怨霊も恐れぬ心を読む少女', rarity:'SR', weight:18, effText:'1枚につき満タン加算 +7%', speedMul:1, incMul:1.07, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  // UR (6面・EXボス帯 / 転生・昇華解禁枠含む)
  { id:'remilia', name:'レミリア', title:'永遠に紅い幼き月', rarity:'UR', weight:6, effText:'1枚につき霊力 +20% · 昇格加算 +0.08', speedMul:1, incMul:1, fundsMul:1.2, costDisc:1, rankBonus:0.08, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'flandre', name:'フランドール', title:'悪魔の妹', rarity:'UR', weight:6, effText:'1枚につき満タン加算 +15%', speedMul:1, incMul:1.15, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'yuyuko', name:'西行寺幽々子', title:'冥界の亡霊少女', rarity:'UR', weight:6, unlockReq:'rebirth', lockLabel:'転生後に排出解放', effText:'1枚につき転生獲得 +1 pt', speedMul:1, incMul:1, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:1, shardMul:1, expBonus:0 },
  { id:'yukari', name:'八雲紫', title:'境界に棲む妖怪', rarity:'UR', weight:6, unlockReq:'rebirth', lockLabel:'転生後に排出解放', effText:'1枚につき周期 ×0.96 · 転生 +1 pt', speedMul:0.96, incMul:1, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:1, shardMul:1, expBonus:0 },
  // 昇華後に排出解放される上位メダル
  { id:'eirin', name:'八意永琳', title:'月の頭脳', rarity:'SR', weight:16, unlockReq:'ascension', lockLabel:'昇華後に排出解放', effText:'10枚所持で昇華結晶 +1（上限+1）', speedMul:1, incMul:1, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'kaguya', name:'蓬莱山輝夜', title:'永遠と須臾の罪人', rarity:'UR', weight:6, unlockReq:'ascension', lockLabel:'昇華後に排出解放', effText:'7枚所持で昇華結晶 +1（上限+1） · 1枚につき周期 ×0.97', speedMul:0.97, incMul:1, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0 },
  { id:'okina', name:'摩多羅隠岐奈', title:'究極の絶対秘神', rarity:'UR', weight:5, unlockReq:'ascension', lockLabel:'昇華後に排出解放', effText:'1枚につき獲得指数 +0.015 · 10枚所持で結晶 +1（上限+1）', speedMul:1, incMul:1, fundsMul:1, costDisc:1, rankBonus:0, rebirthBonus:0, shardMul:1, expBonus:0.015 },
  {"id": "ran", "name": "八雲藍", "title": "", "rarity": "SR", "weight": 18, "effText": "1枚につき周期 ×0.99", "speedMul": 0.99, "incMul": 1, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0, "unlockReq": "rebirth", "lockLabel": "転生後に排出解放"},
  {"id": "koishi", "name": "古明地こいし", "title": "", "rarity": "UR", "weight": 6, "effText": "1枚につき満タン加算 ×1.05", "speedMul": 1, "incMul": 1.05, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0, "unlockReq": "ascension", "lockLabel": "昇華後に排出解放"},
  {"id": "rin", "name": "火焔猫燐", "title": "", "rarity": "R", "weight": 45, "effText": "1枚につき獲得霊力 ×1.03", "speedMul": 1, "incMul": 1, "fundsMul": 1.03, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0},
  {"id": "utsuho", "name": "霊烏路空", "title": "", "rarity": "SR", "weight": 18, "effText": "1枚につき満タン加算 ×1.04", "speedMul": 1, "incMul": 1.04, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0, "unlockReq": "rebirth", "lockLabel": "転生後に排出解放"},
  {"id": "kanako", "name": "八坂神奈子", "title": "", "rarity": "SR", "weight": 18, "effText": "1枚につき獲得霊力 ×1.06", "speedMul": 1, "incMul": 1, "fundsMul": 1.06, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0, "unlockReq": "rebirth", "lockLabel": "転生後に排出解放"},
  {"id": "suwako", "name": "洩矢諏訪子", "title": "", "rarity": "SR", "weight": 18, "effText": "1枚につき周期 ×0.985", "speedMul": 0.985, "incMul": 1, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0, "unlockReq": "rebirth", "lockLabel": "転生後に排出解放"},
  {"id": "reimu", "name": "博麗霊夢", "title": "", "rarity": "SR", "weight": 18, "effText": "1枚につき強化費用 ×0.99", "speedMul": 1, "incMul": 1, "fundsMul": 1, "costDisc": 0.99, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0},
  {"id": "marisa", "name": "霧雨魔理沙", "title": "", "rarity": "SR", "weight": 18, "effText": "1枚につき満タン加算 ×1.035", "speedMul": 1, "incMul": 1.035, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0},
{"id": "keine", "name": "上白沢慧音", "title": "", "rarity": "R", "weight": 45, "unlockReq": "rebirth", "lockLabel": "転生後に排出解放", "effText": "熟練度EXP +5% / 枚（最大+100%）", "speedMul": 1, "incMul": 1, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0},
{"id": "mokou", "name": "藤原妹紅", "title": "", "rarity": "SR", "weight": 18, "unlockReq": "rebirth", "lockLabel": "転生後に排出解放", "effText": "転生時の全色EXP +25 / 枚（最大+500）", "speedMul": 1, "incMul": 1, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0},
{"id": "byakuren", "name": "聖白蓮", "title": "", "rarity": "UR", "weight": 6, "unlockReq": "rebirth", "lockLabel": "転生後に排出解放", "effText": "熟練度EXP +15% / 枚（最大+300%）", "speedMul": 1, "incMul": 1, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0},
{"id": "nitori", "name": "河城にとり", "title": "", "rarity": "R", "weight": 45, "unlockReq": "rebirth", "lockLabel": "転生後に排出解放", "effText": "SP +2% / 枚（最大+50%）", "speedMul": 1, "incMul": 1, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0},
{"id": "mamizou", "name": "二ッ岩マミゾウ", "title": "", "rarity": "SR", "weight": 18, "unlockReq": "rebirth", "lockLabel": "転生後に排出解放", "effText": "SP +5% / 枚（最大+100%）", "speedMul": 1, "incMul": 1, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0},
{"id": "miko", "name": "豊聡耳神子", "title": "", "rarity": "UR", "weight": 6, "unlockReq": "rebirth", "lockLabel": "転生後に排出解放", "effText": "SP +10% / 枚（最大+200%）", "speedMul": 1, "incMul": 1, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0},
{"id": "kosuzu", "name": "本居小鈴", "title": "", "rarity": "R", "weight": 45, "unlockReq": "ascension", "lockLabel": "昇華後に排出解放", "effText": "5枚ごとに研究pt +1（最大+5）", "speedMul": 1, "incMul": 1, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0},
{"id": "akyuu", "name": "稗田阿求", "title": "", "rarity": "SR", "weight": 18, "unlockReq": "ascension", "lockLabel": "昇華後に排出解放", "effText": "3枚ごとに研究pt +1（最大+10）", "speedMul": 1, "incMul": 1, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0},
{"id": "sumireko", "name": "宇佐見菫子", "title": "", "rarity": "UR", "weight": 6, "unlockReq": "ascension", "lockLabel": "昇華後に排出解放", "effText": "1枚ごとに研究pt +1（最大+10）", "speedMul": 1, "incMul": 1, "fundsMul": 1, "costDisc": 1, "rankBonus": 0, "rebirthBonus": 0, "shardMul": 1, "expBonus": 0}
];
// Battle-only spell medals reuse the existing character portraits.
const battleMedalDefs=[
 ['cirno','氷符「アイシクルフォール」','N','attack',.01],
 ['marisa','恋符「マスタースパーク」','SR','attack',.02],
 ['sakuya','幻符「殺人ドール」','SR','speed',.01],
 ['yukari','境界の弾幕','UR','speed',.02],
 ['sanae','奇跡の弾幕','SR','gold',.02],
 ['reimu','夢符「夢想封印」','SR','gold',.02]
];
for(const [id,name,rarity,kind,value] of battleMedalDefs){
 medals.push({id:'spell_'+id,name,title:'弾幕戦限定・'+medals.find(m=>m.id===id).name,rarity,weight:0,battleOnly:true,source:id,kind,value,lockLabel:'弾幕戦限定',effText:'1枚につき'+({attack:'攻撃力',speed:'攻撃頻度',gold:'戦闘資金'}[kind])+' +'+(value*100)+'%（最大100枚分）',speedMul:1,incMul:1,fundsMul:1,costDisc:1,rankBonus:0,rebirthBonus:0,shardMul:1,expBonus:0});
}
const rarityRank = { UR:4, SR:3, R:2, N:1 };
const chargeIntervalSec = 300; // 5分
const maxMedalTickets = 10;

function isMedalEligible(m, s=state){
  if(m.battleOnly)return !!s.awakening?.count;
  if(!m.unlockReq||s.awakening?.count>0) return true;
  if(m.unlockReq==='rebirth') return (s.rebirthCount||0)>=1 || (s.ascensionCount||0)>=1 || ((s.medalCounts&&s.medalCounts[m.id])||0)>0;
  if(m.unlockReq==='ascension') return (s.ascensionCount||0)>=1 || ((s.medalCounts&&s.medalCounts[m.id])||0)>0;
  return true;
}

function eligibleMedals(s=state){
  return medals.filter(m=>!m.battleOnly&&isMedalEligible(m, s));
}


const collectionThresholds=[1,5,10,25,50,100];
const medalCollections=[
 ['紅魔館の住人',['meiling','patchouli','sakuya','remilia','flandre'],'inc',1.10,'満タン加算 ×1.10'],
 ['湖畔の仲間たち',['rumia','cirno','daiyousei'],'speed',.98,'全バー周期 ×0.98'],
 ['冥界の主従',['yuyuko','youmu'],'point',1.03,'転生報酬 ×1.03'],
 ['八雲一家',['yukari','ran','chen'],'cost',.1,'昇格費用指数 -0.1'],
 ['永遠亭',['eirin','kaguya','reisen'],'shard',1,'昇華結晶 +1 / 3段階（最大+2）'],
 ['地霊殿',['satori','koishi','rin','utsuho'],'inc',1.10,'満タン加算 ×1.10'],
 ['守矢神社',['sanae','kanako','suwako'],'funds',1.10,'獲得霊力 ×1.10'],
 ['幻想郷の主人公',['reimu','marisa'],'exp',.005,'獲得指数 +0.005'],
 ['修練の導き手',['keine','mokou','byakuren'],'mastery',.1,'熟練度EXP +10%'],
 ['技能の探求者',['nitori','mamizou','miko'],'skill',.05,'SP +5%'],
 ['幻想郷の知識人',['kosuzu','akyuu','sumireko'],'research',1,'研究pt +1'],
 ['氷と魔砲',['spell_cirno','spell_marisa'],'battleAttack',1.05,'攻撃力 ×1.05'],
 ['時空の境界',['spell_sakuya','spell_yukari'],'battleSpeed',1.05,'攻撃頻度 ×1.05'],
 ['二人の巫女',['spell_sanae','spell_reimu'],'battleGold',1.05,'戦闘資金 ×1.05']
];
function collectionLevel(c,s){return collectionThresholds.filter(n=>c[1].every(id=>(s.medalCounts?.[id]||0)>=n)).length;}
function battleMedalBonuses(counts={}){
 const b={attack:1,speed:1,gold:1};for(const m of medals)if(m.battleOnly)b[m.kind]+=m.value*Math.min(100,counts[m.id]||0);
 for(const c of medalCollections)if(c[2].startsWith('battle')){const key=c[2].slice(6).toLowerCase();b[key]*=c[3]**collectionLevel(c,{medalCounts:counts});}return b;
}
function trainingMedalBonuses(s){
 const c=s.medalCounts||{}, n=id=>Math.max(0,c[id]||0), tier=k=>collectionLevel(medalCollections.find(x=>x[2]===k),s);
 return {xpMul:1+(.05*Math.min(20,n('keine'))+.15*Math.min(20,n('byakuren'))+.1*tier('mastery')),rebirthXp:25*Math.min(20,n('mokou')),spPercent:100+2*Math.min(25,n('nitori'))+5*Math.min(20,n('mamizou'))+10*Math.min(20,n('miko'))+5*tier('skill'),research:Math.min(5,Math.floor(n('kosuzu')/5))+Math.min(10,Math.floor(n('akyuu')/3))+Math.min(10,n('sumireko'))+tier('research')};
}
function medalShardBonus(s){const c=s.medalCounts||{};return Number((c.eirin||0)>=10)+Number((c.kaguya||0)>=7)+Number((c.okina||0)>=10);}
function collectionShardBonus(s){return Math.floor(collectionLevel(medalCollections.find(c=>c[2]==='shard'),s)/3);}
function collectionBonuses(s){
 const b={incLog:0,fundsLog:0,speedMul:1,pointMul:1,costReduction:0,shardLog:0,expBonus:0};
 for(const c of medalCollections){const n=collectionLevel(c,s),v=c[3];switch(c[2]){
 case 'inc':b.incLog+=n*Math.log10(v);break;case 'funds':b.fundsLog+=n*Math.log10(v);break;
 case 'speed':b.speedMul*=v**n;break;case 'point':b.pointMul*=v**n;break;
 case 'cost':b.costReduction+=n*v;break;case 'shard':break;case 'exp':b.expBonus+=n*v;break;}}
 return b;
}
// Portraits are presentation only; medal IDs and save format are unchanged.
function medalPortrait(m,owned,extra=''){
 return '<span class="medal-portrait portrait-'+m.rarity+(owned?'':' portrait-hidden')+' '+extra+'"><img src="images/medals/'+m.id+'.webp" alt="" loading="lazy" decoding="async" width="512" height="512"></span>';
}
function medalDetailButton(m,count,extra=''){
 return '<button type="button" class="medal-art-button '+extra+'" data-medal-detail="'+m.id+'" aria-label="'+m.name+'の詳細">'+medalPortrait(m,count>0)+'</button>';
}
function renderCollections(){const el=$('collection-list');if(!el)return;
 const opened=new Set(Array.from(el.querySelectorAll?.('details[open]')||[]).map(d=>d.dataset.collection));
 el.innerHTML=medalCollections.map((c,i)=>{const lv=collectionLevel(c,state),next=collectionThresholds[lv];return '<details class="collection-item" data-collection="'+i+'"'+(opened.has(String(i))?' open':'')+'><summary>'+c[0]+' — '+lv+'/6段階</summary><p>'+c[4]+(c[2]==='shard'?'（':' / 段階（')+(next?'次：全員 '+next+' 枚':'全達成')+'）</p><div class="collection-portraits">'+c[1].map(id=>{const m=medals.find(m=>m.id===id),n=state.medalCounts?.[id]||0;return '<div>'+medalDetailButton(m,n)+'<span>'+m.name+'</span><b>×'+n+'</b></div>';}).join('')+'</div><p>'+collectionThresholds.map((n,i)=>(i<lv?'✓ ':'○ ')+n+'枚').join('　')+'</p></details>';}).join('');
}
function showMedalDetail(id){
 const m=medals.find(v=>v.id===id);if(!m)return;
 const n=state.medalCounts?.[id]||0,dialog=$('medal-detail-dialog');
 $('medal-detail-body').innerHTML=medalPortrait(m,n>0,'portrait-large')+'<h2>'+m.name+' <span class="rarity-badge r-'+m.rarity+'">'+m.rarity+'</span></h2><p>'+m.title+'</p><strong>所持 '+n+' 枚</strong><p>'+m.effText+'</p>'+(!isMedalEligible(m,state)?'<p>'+m.lockLabel+'</p>':'');
 if(!dialog.open && typeof dialog.showModal==='function')dialog.showModal();
}

function medalBonuses(s){
  const counts=s.medalCounts||{};
  let incLog=0, fundsLog=0, shardLog=0;
  let speedMul=1, incMul=1, fundsMul=1, costDisc=1, rankBonus=0, rebirthBonus=0, shardMul=1, expBonus=0, totalCount=0;
  for(const m of medals){
    const c=counts[m.id]||0;
    if(c>0){
      totalCount+=c;
      if(m.speedMul!==1) speedMul*=m.speedMul**c;
      if(m.incMul!==1) incLog+=Math.log10(m.incMul)*c;
      if(m.fundsMul!==1) fundsLog+=Math.log10(m.fundsMul)*c;
      if(m.costDisc!==1) costDisc=Math.max(0.25,costDisc*(m.costDisc**c));
      if(m.rankBonus) rankBonus+=m.rankBonus*c;
      if(m.rebirthBonus) rebirthBonus+=m.rebirthBonus*c;
      if(m.shardMul && m.shardMul!==1) shardLog+=Math.log10(m.shardMul)*c;
      if(m.expBonus) expBonus+=m.expBonus*c;
    }
  }
  const cb=collectionBonuses(s);incLog+=cb.incLog;fundsLog+=cb.fundsLog;shardLog+=cb.shardLog;speedMul*=cb.speedMul;expBonus+=cb.expBonus;
  incMul=10**Math.min(308,incLog); fundsMul=10**Math.min(308,fundsLog); shardMul=10**Math.min(308,shardLog);
  return { speedMul, incMul, fundsMul, incLog, fundsLog, shardLog, costDisc, rankBonus, rebirthBonus, shardMul, expBonus, totalCount };
}

function tickMedalCharge(dt, notify=true){
  if(dt<=0) return;
  if((state.medalTickets||0)>=maxMedalTickets){
    state.medalChargeSec=0;
    return;
  }
  state.medalChargeSec=(state.medalChargeSec||0)+dt*researchChargeRate();
  let gained=0;
  while(state.medalChargeSec>=chargeIntervalSec && (state.medalTickets||0)<maxMedalTickets){
    state.medalChargeSec-=chargeIntervalSec;
    state.medalTickets=(state.medalTickets||0)+1;
    gained++;
  }
  if(state.medalTickets>=maxMedalTickets){
    state.medalChargeSec=0;
  }
  if(notify && gained>0){
    showToast('メダル抽選権がチャージされました！','現在のストック：'+state.medalTickets+' / '+maxMedalTickets+' 回');
  }
}

function rollSingleMedal(){
  const all=eligibleMedals(state);
  const pool=all;
  const weight=m=>m.weight*(researchHas('e3')&&m.rarity===state.research.rarity?2:1);
  const weightSum=pool.reduce((sum,m)=>sum+weight(m),0);
  let r=Math.random()*weightSum;
  for(const m of pool){
    r-=weight(m);
    if(r<=0) return m;
  }
  return pool.at(-1);
}

function drawMedals(times){
  if(activeTrial) return [];
  const avail=state.medalTickets||0;
  const count=Math.min(times,avail);
  if(count<=0) return [];
  state.medalTickets=avail-count;
  const results=[];
  for(let k=0;k<count;k++){
    const rolls=researchHas('e2')&&Math.random()<.1?2:1;
    for(let j=0;j<rolls;j++){
    const m=rollSingleMedal();
    const prev=state.medalCounts[m.id]||0;
    const next=safeCurrency(prev+1);
    state.medalCounts[m.id]=next;
    results.push({ medal:m, count:next, isNew:prev===0 });
    }
  }
  updateAchievements();
  lastDrawItems=results;
  const top=results.reduce((best,cur)=>rarityRank[cur.medal.rarity]>rarityRank[best.medal.rarity]?cur:best,results[0]);
  if(typeof playSe==='function'){
    playSe(rarityRank[top.medal.rarity]>=3 ? 'medalRare' : 'medal');
  }
  if(rarityRank[top.medal.rarity]>=3){
    showToast('['+top.medal.rarity+'] '+top.medal.name+' メダル獲得！',top.medal.effText);
  }
  return results;
}

let lastMedalSig=null;
function renderMedals(){
  const mb=medalBonuses(state);
  const tickets=state.medalTickets||0;
  const charged=state.medalChargeSec||0;
  const full=tickets>=maxMedalTickets;
  $('medal-total').textContent=mb.totalCount+' 枚';
  $('charge-stocks').textContent='抽選権：'+tickets+' / '+maxMedalTickets+' 回';
  $('charge-timer').textContent=full?'ストック満タン':'次のチャージまで '+formatTimer((chargeIntervalSec-charged)/researchChargeRate());
  $('charge-fill').style.transform='scaleX('+(full?1:Math.min(1,charged/chargeIntervalSec))+')';
  $('draw-1').disabled=Boolean(activeTrial)||tickets<1;
  $('draw-all').disabled=Boolean(activeTrial)||tickets<2;
  $('draw-all-sub').textContent=tickets>=2?tickets+'回まとめて引く':'2回以上で有効';
  const sig=JSON.stringify([state.medalCounts,state.rebirthCount>0,state.ascensionCount>0,state.awakening?.count>0,lastDrawItems]);
  if(sig===lastMedalSig) return;
  lastMedalSig=sig;renderCollections();
  $('draw-result').innerHTML=lastDrawItems.map(item=>
    '<div class="draw-pill draw-r-'+item.medal.rarity+(item.isNew?' is-new':'')+'">'+medalDetailButton(item.medal,item.count,'draw-art')+
      '<span><span class="rarity-badge r-'+item.medal.rarity+'">'+item.medal.rarity+'</span><b>'+item.medal.name+'</b></span>'+
      '<span>'+(item.isNew?'NEW · ':'')+'×'+item.count+'</span>'+
    '</div>'
  ).join('');
  const chips=[
    '<span class="bonus-chip">メダル周期 ×'+mb.speedMul.toFixed(3)+'</span>',
    '<span class="bonus-chip">メダル加算 ×'+moneyLog(mb.incLog)+'</span>',
    '<span class="bonus-chip">メダル霊力 ×'+moneyLog(mb.fundsLog)+'</span>'
  ];
  if(medalShardBonus(state)+collectionShardBonus(state)>0) chips.push('<span class="bonus-chip">特定メダル・永遠亭 結晶 +'+(medalShardBonus(state)+collectionShardBonus(state))+'</span>');
  if(mb.expBonus>0) chips.push('<span class="bonus-chip">獲得指数 +'+mb.expBonus.toFixed(3)+'</span>');
  const bm=battleMedalBonuses(state.medalCounts);chips.push('<span class="bonus-chip">弾幕 攻撃×'+bm.attack.toFixed(2)+' · 頻度×'+bm.speed.toFixed(2)+' · G×'+bm.gold.toFixed(2)+'</span>');
  const tr=trainingMedalBonuses(state); chips.push('<span class="bonus-chip">熟練度EXP ×'+tr.xpMul.toFixed(2)+' · 転生EXP +'+tr.rebirthXp+'</span>','<span class="bonus-chip">SP ×'+(tr.spPercent/100).toFixed(2)+' · 研究pt +'+tr.research+'</span>');
  $('medal-bonus-strip').innerHTML=chips.join('');
  const counts=state.medalCounts||{};
  const sorted=[...medals].sort((a,b)=>{
    const ea=isMedalEligible(a,state)?1:0;
    const eb=isMedalEligible(b,state)?1:0;
    return (counts[b.id]||0)-(counts[a.id]||0) || eb-ea || rarityRank[b.rarity]-rarityRank[a.rarity];
  });
  $('medal-list').innerHTML=sorted.map(m=>{
    const c=counts[m.id]||0;
    const eligible=isMedalEligible(m,state);
    const lockTag=(m.battleOnly||!eligible) && m.lockLabel ? ' <span class="ms-tag">'+m.lockLabel+'</span>' : '';
    return '<div class="medal-item'+(c>0?' owned':'')+(!eligible?' locked-medal':'')+'">'+
      medalDetailButton(m,c)+'<div class="medal-copy"><div class="medal-top"><span class="medal-name"><span class="rarity-badge r-'+m.rarity+'">'+m.rarity+'</span>'+m.name+lockTag+'</span><span class="medal-cnt">'+(eligible?'×'+c:'未解禁')+'</span></div>'+
      '<div class="medal-eff">'+m.effText+'</div></div>'+
    '</div>';
  }).join('');
}

function bindMedalEvents(){
  for(const id of ['medal-list','collection-list','draw-result']) $(id).addEventListener('click',e=>{const b=e.target.closest?.('[data-medal-detail]');if(b)showMedalDetail(b.dataset.medalDetail);});
  $('medal-detail-close').onclick=()=>$('medal-detail-dialog').close();
  $('medal-detail-dialog').addEventListener('click',e=>{if(e.target===$('medal-detail-dialog'))e.target.close();});
  $('draw-1').onclick=()=>{
    sync();
    if(!drawMedals(1).length) return;
    save();
    render();
  };
  $('draw-all').onclick=()=>{
    sync();
    const tickets=state.medalTickets||0;
    if(tickets<1 || !drawMedals(tickets).length) return;
    save();
    render();
  };
}
