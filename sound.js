'use strict';

const soundKey = typeof location!=='undefined' && new URLSearchParams(location.search).get('debug')==='1' ? 'prism-bars-debug-sound-v1' : 'prism-bars-sound-v1';
let audioCtx = null;
let bgmTimer = null;
let bgmStep = 0;

function loadSoundPref(){
  try{
    const raw = JSON.parse(localStorage.getItem(soundKey));
    if(raw && typeof raw === 'object'){
      return {
        bgm: raw.bgm !== undefined ? Boolean(raw.bgm) : true,
        se: raw.se !== undefined ? Boolean(raw.se) : true
      };
    }
  }catch{}
  return { bgm: true, se: true };
}

const soundPref = loadSoundPref();

function saveSoundPref(){
  try{
    localStorage.setItem(soundKey, JSON.stringify(soundPref));
  }catch{}
}

function getUnlockedContext(){
  if(!audioCtx){
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if(!Ctx) return null;
    audioCtx = new Ctx();
  }
  if(audioCtx.state === 'suspended'){
    audioCtx.resume().catch(()=>{});
  }
  return audioCtx.state === 'running' ? audioCtx : null;
}

function playTone(freq, duration, type='sine', gainVal=0.05, delay=0, slideTo=null){
  const ctx = getUnlockedContext();
  if(!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if(slideTo){
    osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playSe(kind){
  if(!soundPref.se) return;
  if(!audioCtx){
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if(!Ctx) return;
    audioCtx = new Ctx();
  }
  if(audioCtx.state === 'suspended'){
    audioCtx.resume().then(()=>{
      if(soundPref.se && audioCtx.state === 'running'){
        runSePattern(kind);
      }
    }).catch(()=>{});
    return;
  }
  runSePattern(kind);
}

function runSePattern(kind){
  switch(kind){
    case 'click':
      playTone(620, 0.055, 'triangle', 0.04, 0, 740);
      break;
    case 'upgrade':
      playTone(523.25, 0.08, 'triangle', 0.055, 0, 659.25);
      playTone(783.99, 0.11, 'sine', 0.045, 0.045);
      break;
    case 'promote':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx)=>{
        playTone(f, 0.16, 'triangle', 0.06, idx * 0.05);
      });
      break;
    case 'point':
      playTone(587.33, 0.09, 'sine', 0.055, 0);
      playTone(880, 0.13, 'triangle', 0.05, 0.045);
      break;
    case 'rebirth':
      [440, 554.37, 659.25, 880, 1108.73].forEach((f, idx)=>{
        playTone(f, 0.24, 'triangle', 0.065, idx * 0.06);
      });
      break;
    case 'ascend':
      [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, idx)=>{
        playTone(f, 0.30, 'sine', 0.07, idx * 0.065);
        playTone(f * 0.5, 0.32, 'triangle', 0.04, idx * 0.065);
      });
      break;
    case 'medal':
      playTone(783.99, 0.10, 'sine', 0.05, 0);
      playTone(1046.5, 0.16, 'triangle', 0.055, 0.055);
      break;
    case 'medalRare':
      [659.25, 830.61, 987.77, 1318.51, 1567.98].forEach((f, idx)=>{
        playTone(f, 0.22, 'triangle', 0.065, idx * 0.055);
      });
      break;
    case 'milestone':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx)=>{
        playTone(f, 0.18, 'sine', 0.05, idx * 0.055);
      });
      break;
  }
}

const bgmNotes = [
  261.63, 329.63, 392.00, 493.88,
  392.00, 329.63, 293.66, 392.00,
  220.00, 261.63, 329.63, 392.00,
  329.63, 293.66, 246.94, 293.66
];
const bgmBass = [
  130.81, null, null, null,
  146.83, null, null, null,
  110.00, null, null, null,
  123.47, null, null, null
];

function tickBgm(){
  if(!soundPref.bgm) return;
  const ctx = getUnlockedContext();
  if(!ctx) return;
  const idx = bgmStep % bgmNotes.length;
  const note = bgmNotes[idx];
  const bass = bgmBass[idx];
  if(note){
    playTone(note, 0.34, 'sine', 0.022, 0);
  }
  if(bass){
    playTone(bass, 0.95, 'triangle', 0.024, 0);
  }
  bgmStep++;
}

function startBgmLoop(){
  if(bgmTimer) return;
  bgmTimer = setInterval(tickBgm, 360);
}

function updateSoundButtons(){
  const bgmBtn = document.getElementById('toggle-bgm');
  const seBtn = document.getElementById('toggle-se');
  if(bgmBtn){
    bgmBtn.setAttribute('aria-pressed', String(soundPref.bgm));
    bgmBtn.textContent = soundPref.bgm ? 'BGM ON' : 'BGM OFF';
  }
  if(seBtn){
    seBtn.setAttribute('aria-pressed', String(soundPref.se));
    seBtn.textContent = soundPref.se ? 'SE ON' : 'SE OFF';
  }
}

function bindSoundControls(){
  updateSoundButtons();
  startBgmLoop();
  const unlock = ()=>{
    if(!audioCtx){
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if(Ctx) audioCtx = new Ctx();
    }
    if(audioCtx && audioCtx.state === 'suspended'){
      audioCtx.resume().catch(()=>{});
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  document.addEventListener('visibilitychange', ()=>{
    if(!document.hidden && audioCtx && audioCtx.state === 'suspended'){
      audioCtx.resume().catch(()=>{});
    }
  });

  const bgmBtn = document.getElementById('toggle-bgm');
  const seBtn = document.getElementById('toggle-se');
  if(bgmBtn){
    bgmBtn.addEventListener('click', (e)=>{
      e.preventDefault();
      soundPref.bgm = !soundPref.bgm;
      saveSoundPref();
      updateSoundButtons();
      unlock();
      if(soundPref.bgm && soundPref.se){
        runSePattern('click');
      }
    });
  }
  if(seBtn){
    seBtn.addEventListener('click', (e)=>{
      e.preventDefault();
      soundPref.se = !soundPref.se;
      saveSoundPref();
      updateSoundButtons();
      unlock();
      if(soundPref.se){
        runSePattern('click');
      }
    });
  }
}
