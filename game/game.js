// ═══════════════════════════════════════════════════════════════
//  SEQUENCE ZERO — a dark-fantasy action platformer
//  Hollow Knight × Lord of the Mysteries × Shadow Slave
// ═══════════════════════════════════════════════════════════════

"use strict";

const W = 480, H = 270, TILE = 16, GRAVITY = 0.55, MAX_FALL = 8;
const canvas = document.getElementById("c");
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext("2d");

// ── palette ──────────────────────────────────────────────────
const C = {
  void:"#0a0b14", cave1:"#0d1020", cave2:"#10152a", cave3:"#151c35",
  ground:"#0e1322", ground2:"#121830", stone:"#1a2040", stoneL:"#222b50",
  soul:"#7dd3fc", byndr:"#c084fc", amber:"#fbbf24", crimson:"#f87171",
  emerald:"#34d399", flame:"#f97316", teal:"#2dd4bf", text:"#e2e8f0",
  dim:"#64748b", shadow:"#050810", white:"#ffffff", skin:"#8a5a3c",
  skinD:"#5a3626", cloak:"#1e2240", cloakL:"#2a3358",
};

// ── math / utils ─────────────────────────────────────────────
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const lerp = (a,b,t)=>a+(b-a)*t;
const rng = (a=0,b=1)=>a+Math.random()*(b-a);
const rngI = (a,b)=>Math.floor(rng(a,b+1));
const dist = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

function rectOverlap(a,b){
  return a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;
}

// ── input ────────────────────────────────────────────────────
const keys = {};
const justPressed = {};
let gpAxes=[0,0], gpButtons={};

document.addEventListener("keydown",e=>{
  if(!keys[e.code]) justPressed[e.code]=true;
  keys[e.code]=true; e.preventDefault();
});
document.addEventListener("keyup",e=>{keys[e.code]=false;e.preventDefault();});

function pollGamepad(){
  const gp=navigator.getGamepads?.()[0];
  if(!gp)return;
  gpAxes[0]=Math.abs(gp.axes[0])>.2?gp.axes[0]:0;
  gpAxes[1]=Math.abs(gp.axes[1])>.2?gp.axes[1]:0;
  for(let i=0;i<gp.buttons.length;i++){
    const p=gp.buttons[i].pressed;
    if(p&&!gpButtons[i])justPressed["gp"+i]=true;
    gpButtons[i]=p;
  }
}

function inp(action){
  switch(action){
    case"left":  return keys.ArrowLeft||keys.KeyA||gpAxes[0]<-.2;
    case"right": return keys.ArrowRight||keys.KeyD||gpAxes[0]>.2;
    case"up":    return keys.ArrowUp||keys.KeyW||gpAxes[1]<-.2;
    case"down":  return keys.ArrowDown||keys.KeyS||gpAxes[1]>.2;
    case"jump":  return justPressed.KeyZ||justPressed.Space||justPressed.gp0;
    case"attack":return justPressed.KeyX||justPressed.gp2;
    case"dash":  return justPressed.KeyC||justPressed.ShiftLeft||justPressed.gp1;
    case"start": return justPressed.Enter||justPressed.gp9;
    case"any":   return Object.keys(justPressed).length>0;
  }
}

// ── audio (procedural) ──────────────────────────────────────
let audioCtx;
function initAudio(){
  if(audioCtx)return;
  audioCtx=new(window.AudioContext||window.webkitAudioContext)();
}

function playTone(freq,dur,vol=.15,type="square",decay=true){
  if(!audioCtx)return;
  const o=audioCtx.createOscillator(), g=audioCtx.createGain();
  o.type=type; o.frequency.value=freq;
  g.gain.value=vol;
  if(decay) g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+dur);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(); o.stop(audioCtx.currentTime+dur);
}

function sfx(name){
  if(!audioCtx)return;
  switch(name){
    case"jump": playTone(300,.08,.1); setTimeout(()=>playTone(500,.06,.08),30); break;
    case"dash": playTone(200,.12,.12,"sawtooth"); break;
    case"hit":  playTone(150,.15,.2,"sawtooth"); playTone(80,.1,.15,"square"); break;
    case"hurt": playTone(100,.2,.15,"sawtooth"); playTone(60,.15,.1); break;
    case"kill": playTone(400,.1,.12); setTimeout(()=>playTone(600,.1,.1),60); setTimeout(()=>playTone(800,.15,.08),120); break;
    case"collect": playTone(500,.06,.1); setTimeout(()=>playTone(700,.06,.08),50); setTimeout(()=>playTone(900,.1,.06),100); break;
    case"heal": playTone(400,.2,.08,"sine"); setTimeout(()=>playTone(500,.2,.06,"sine"),100); setTimeout(()=>playTone(600,.3,.05,"sine"),200); break;
    case"save": playTone(300,.15,.08,"sine"); setTimeout(()=>playTone(400,.15,.06,"sine"),120); setTimeout(()=>playTone(500,.2,.05,"sine"),240); setTimeout(()=>playTone(600,.3,.04,"sine"),360); break;
    case"death": playTone(200,.3,.15,"sawtooth"); setTimeout(()=>playTone(150,.3,.12,"sawtooth"),150); setTimeout(()=>playTone(100,.5,.1,"sawtooth"),300); break;
    case"swing": playTone(250,.05,.08,"sawtooth"); break;
    case"boss": playTone(80,.4,.12,"sawtooth"); setTimeout(()=>playTone(60,.5,.1,"sawtooth"),200); break;
  }
}

// ambient drone
let droneOsc, droneGain;
function startDrone(){
  if(!audioCtx||droneOsc)return;
  droneOsc=audioCtx.createOscillator();
  droneGain=audioCtx.createGain();
  droneOsc.type="sine"; droneOsc.frequency.value=55;
  droneGain.gain.value=.03;
  droneOsc.connect(droneGain); droneGain.connect(audioCtx.destination);
  droneOsc.start();
}

// ── pixel sprite system ─────────────────────────────────────
const spriteCache = {};

function drawPixels(pixels, px, ox=0, oy=0, flipX=false){
  const key = JSON.stringify([pixels,px,flipX]);
  if(spriteCache[key]){
    ctx.drawImage(spriteCache[key], ox, oy);
    return;
  }
  const h=pixels.length, w=pixels[0].length;
  const oc=document.createElement("canvas");
  oc.width=w*px; oc.height=h*px;
  const oc2=oc.getContext("2d");
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const c=pixels[j][flipX?w-1-i:i];
    if(c){oc2.fillStyle=c; oc2.fillRect(i*px,j*px,px,px);}
  }
  spriteCache[key]=oc;
  ctx.drawImage(oc,ox,oy);
}

// ── sprite definitions ──────────────────────────────────────
const _=0, k=C.cloak, K=C.cloakL, s=C.skin, D=C.skinD, S=C.soul,
      A=C.amber, B=C.byndr, E=C.shadow, W2=C.white, T=C.teal,
      F=C.flame, St=C.stone, SL=C.stoneL;

const PLAYER_IDLE_1=[
  [_,_,_,k,k,k,k,k,k,_,_,_],
  [_,_,k,k,k,k,k,k,k,k,_,_],
  [_,_,k,k,s,s,s,s,k,k,_,_],
  [_,_,k,s,s,S,s,S,s,k,_,_],
  [_,_,_,s,s,s,s,s,s,_,_,_],
  [_,_,_,s,D,s,s,D,s,_,_,_],
  [_,_,_,_,s,s,s,s,_,_,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,K,K,k,k,B,k,k,K,K,_,_],
  [_,K,k,k,k,k,k,k,k,K,_,_],
  [_,K,k,k,k,k,k,k,k,K,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,_,_,k,k,_,k,k,_,_,_,_],
  [_,_,_,k,k,_,k,k,_,_,_,_],
  [_,_,_,E,E,_,E,E,_,_,_,_],
];

const PLAYER_IDLE_2=[
  [_,_,_,k,k,k,k,k,k,_,_,_],
  [_,_,k,k,k,k,k,k,k,k,_,_],
  [_,_,k,k,s,s,s,s,k,k,_,_],
  [_,_,k,s,s,S,s,S,s,k,_,_],
  [_,_,_,s,s,s,s,s,s,_,_,_],
  [_,_,_,s,D,s,s,D,s,_,_,_],
  [_,_,_,_,s,s,s,s,_,_,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,K,K,k,k,B,k,k,K,K,_,_],
  [_,K,k,k,k,k,k,k,k,K,_,_],
  [_,K,k,k,k,k,k,k,k,K,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,_,_,k,k,k,k,k,_,_,_,_],
  [_,_,_,k,k,_,k,k,_,_,_,_],
  [_,_,_,k,k,_,k,k,_,_,_,_],
  [_,_,_,E,E,_,E,E,_,_,_,_],
];

const PLAYER_RUN_1=[
  [_,_,_,k,k,k,k,k,k,_,_,_],
  [_,_,k,k,k,k,k,k,k,k,_,_],
  [_,_,k,k,s,s,s,s,k,k,_,_],
  [_,_,k,s,s,S,s,S,s,k,_,_],
  [_,_,_,s,s,s,s,s,s,_,_,_],
  [_,_,_,s,D,s,s,D,s,_,_,_],
  [_,_,_,_,s,s,s,s,_,_,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,K,K,k,k,B,k,k,K,K,_,_],
  [_,K,k,k,k,k,k,k,k,K,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,_,_,k,k,k,k,k,_,_,_,_],
  [_,_,k,k,_,_,_,k,k,_,_,_],
  [_,_,k,k,_,_,_,_,k,_,_,_],
  [_,_,E,E,_,_,_,_,E,_,_,_],
  [_,_,_,_,_,_,_,_,_,_,_,_],
];

const PLAYER_RUN_2=[
  [_,_,_,k,k,k,k,k,k,_,_,_],
  [_,_,k,k,k,k,k,k,k,k,_,_],
  [_,_,k,k,s,s,s,s,k,k,_,_],
  [_,_,k,s,s,S,s,S,s,k,_,_],
  [_,_,_,s,s,s,s,s,s,_,_,_],
  [_,_,_,s,D,s,s,D,s,_,_,_],
  [_,_,_,_,s,s,s,s,_,_,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,K,K,k,k,B,k,k,K,K,_,_],
  [_,K,k,k,k,k,k,k,k,K,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,_,_,k,k,k,k,k,_,_,_,_],
  [_,_,_,k,_,_,k,k,_,_,_,_],
  [_,_,_,E,_,_,k,k,_,_,_,_],
  [_,_,_,_,_,_,E,E,_,_,_,_],
  [_,_,_,_,_,_,_,_,_,_,_,_],
];

const PLAYER_JUMP=[
  [_,_,_,k,k,k,k,k,k,_,_,_],
  [_,_,k,k,k,k,k,k,k,k,_,_],
  [_,_,k,k,s,s,s,s,k,k,_,_],
  [_,_,k,s,s,S,s,S,s,k,_,_],
  [_,_,_,s,s,s,s,s,s,_,_,_],
  [_,_,_,s,D,s,s,D,s,_,_,_],
  [_,_,_,_,s,s,s,s,_,_,_,_],
  [_,K,K,k,k,k,k,k,K,K,_,_],
  [K,K,k,k,k,B,k,k,k,K,K,_],
  [_,_,k,k,k,k,k,k,k,_,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,_,_,k,k,k,k,k,_,_,_,_],
  [_,_,_,k,k,_,k,k,_,_,_,_],
  [_,_,_,E,k,_,k,E,_,_,_,_],
  [_,_,_,_,E,_,E,_,_,_,_,_],
  [_,_,_,_,_,_,_,_,_,_,_,_],
];

const PLAYER_FALL=[
  [_,_,_,k,k,k,k,k,k,_,_,_],
  [_,_,k,k,k,k,k,k,k,k,_,_],
  [_,_,k,k,s,s,s,s,k,k,_,_],
  [_,_,k,s,s,S,s,S,s,k,_,_],
  [_,_,_,s,s,s,s,s,s,_,_,_],
  [_,_,_,s,D,s,s,D,s,_,_,_],
  [_,_,_,_,s,s,s,s,_,_,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,K,K,k,k,B,k,k,K,K,_,_],
  [_,K,k,k,k,k,k,k,k,K,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_],
  [_,_,_,k,k,k,k,k,_,_,_,_],
  [_,_,_,k,k,k,k,k,_,_,_,_],
  [_,_,k,k,_,_,_,k,k,_,_,_],
  [_,_,E,E,_,_,_,E,E,_,_,_],
  [_,_,_,_,_,_,_,_,_,_,_,_],
];

const PLAYER_ATK=[
  [_,_,_,k,k,k,k,k,k,_,_,_,_,_,_,_,_,_],
  [_,_,k,k,k,k,k,k,k,k,_,_,_,_,_,_,_,_],
  [_,_,k,k,s,s,s,s,k,k,_,_,_,_,_,_,_,_],
  [_,_,k,s,s,S,s,S,s,k,_,_,_,_,_,_,_,_],
  [_,_,_,s,s,s,s,s,s,_,_,_,_,_,_,_,_,_],
  [_,_,_,s,D,s,s,D,s,_,_,_,_,_,_,_,_,_],
  [_,_,_,_,s,s,s,s,_,_,_,_,_,_,_,_,_,_],
  [_,_,K,k,k,k,k,k,K,B,B,S,S,S,S,S,_,_],
  [_,K,K,k,k,B,k,k,K,_,_,_,_,S,S,S,S,_],
  [_,K,k,k,k,k,k,k,k,K,_,_,_,_,_,_,_,_],
  [_,_,K,k,k,k,k,k,K,_,_,_,_,_,_,_,_,_],
  [_,_,_,k,k,k,k,k,_,_,_,_,_,_,_,_,_,_],
  [_,_,_,k,k,_,k,k,_,_,_,_,_,_,_,_,_,_],
  [_,_,_,k,k,_,k,k,_,_,_,_,_,_,_,_,_,_],
  [_,_,_,E,E,_,E,E,_,_,_,_,_,_,_,_,_,_],
  [_,_,_,_,_,_,_,_,_,_,_,_,_,_,_,_,_,_],
];

const PLAYER_DASH=[
  [_,_,_,_,_,_,_,_,_,_,_,_],
  [_,_,_,_,_,_,_,_,_,_,_,_],
  [_,_,_,_,_,_,_,_,_,_,_,_],
  [_,_,_,k,k,k,k,k,k,_,_,_],
  [_,_,k,k,k,k,k,k,k,k,_,_],
  [_,_,k,k,s,s,s,s,k,k,_,_],
  [_,_,k,s,s,S,s,S,s,k,_,_],
  [_,_,_,s,s,s,s,s,s,_,_,_],
  [_,K,K,k,k,k,k,k,k,K,K,_],
  [K,K,k,k,k,B,k,k,k,k,K,K],
  [_,K,k,k,k,k,k,k,k,k,K,_],
  [_,_,k,k,k,k,k,k,k,k,_,_],
  [_,_,_,k,k,k,k,k,k,_,_,_],
  [_,_,_,_,k,k,k,k,_,_,_,_],
  [_,_,_,_,E,E,E,E,_,_,_,_],
  [_,_,_,_,_,_,_,_,_,_,_,_],
];

const PLAYER_SPRITES={
  idle:[PLAYER_IDLE_1,PLAYER_IDLE_2],
  run:[PLAYER_RUN_1,PLAYER_RUN_2,PLAYER_RUN_1,PLAYER_RUN_2],
  jump:[PLAYER_JUMP],
  fall:[PLAYER_FALL],
  attack:[PLAYER_ATK],
  dash:[PLAYER_DASH],
};

// Enemies
const HUSK_1=[
  [_,_,E,E,E,E,E,E,E,E,_,_],
  [_,E,E,E,E,E,E,E,E,E,E,_],
  [_,E,E,F,E,E,E,F,E,E,E,_],
  [E,E,E,E,E,E,E,E,E,E,E,E],
  [E,E,E,E,E,E,E,E,E,E,E,E],
  [E,E,E,F,F,F,F,F,E,E,E,E],
  [_,E,E,E,E,E,E,E,E,E,E,_],
  [_,_,E,E,E,E,E,E,E,E,_,_],
  [_,_,E,E,E,E,E,E,E,E,_,_],
  [_,E,E,E,E,E,E,E,E,E,E,_],
  [_,E,E,E,E,E,E,E,E,E,E,_],
  [_,_,E,E,_,_,_,_,E,E,_,_],
  [_,_,E,E,_,_,_,_,E,E,_,_],
];

const HUSK_2=[
  [_,_,E,E,E,E,E,E,E,E,_,_],
  [_,E,E,E,E,E,E,E,E,E,E,_],
  [_,E,E,F,E,E,E,F,E,E,E,_],
  [E,E,E,E,E,E,E,E,E,E,E,E],
  [E,E,E,E,E,E,E,E,E,E,E,E],
  [E,E,E,F,F,F,F,F,E,E,E,E],
  [_,E,E,E,E,E,E,E,E,E,E,_],
  [_,_,E,E,E,E,E,E,E,E,_,_],
  [_,E,E,E,E,E,E,E,E,E,E,_],
  [_,E,E,E,E,E,E,E,E,E,E,_],
  [_,_,E,E,E,E,E,E,E,E,_,_],
  [_,_,_,E,E,_,E,E,_,_,_,_],
  [_,_,E,E,_,_,_,E,E,_,_,_],
];

const WRAITH_1=[
  [_,_,_,B,B,B,B,_,_,_],
  [_,_,B,B,B,B,B,B,_,_],
  [_,B,W2,B,B,B,W2,B,B,_],
  [_,B,B,B,B,B,B,B,B,_],
  [B,B,B,B,B,B,B,B,B,B],
  [B,B,B,B,B,B,B,B,B,B],
  [_,B,B,B,B,B,B,B,B,_],
  [_,_,B,_,B,B,_,B,_,_],
  [_,_,_,_,B,_,_,_,_,_],
];

const WRAITH_2=[
  [_,_,_,B,B,B,B,_,_,_],
  [_,_,B,B,B,B,B,B,_,_],
  [_,B,W2,B,B,B,W2,B,B,_],
  [_,B,B,B,B,B,B,B,B,_],
  [B,B,B,B,B,B,B,B,B,B],
  [_,B,B,B,B,B,B,B,B,_],
  [_,_,B,B,B,B,B,B,_,_],
  [_,_,_,B,_,B,_,_,_,_],
  [_,_,_,_,_,_,B,_,_,_],
];

// Boss — Nightmare Sovereign
const BOSS_1=[
  [_,_,_,_,F,_,_,F,_,_,_,_,_,_,_,_],
  [_,_,_,F,F,_,_,F,F,_,_,_,_,_,_,_],
  [_,_,F,E,E,E,E,E,E,F,_,_,_,_,_,_],
  [_,F,E,E,E,E,E,E,E,E,F,_,_,_,_,_],
  [_,E,E,F,F,E,E,F,F,E,E,_,_,_,_,_],
  [E,E,E,F,F,E,E,F,F,E,E,E,_,_,_,_],
  [E,E,E,E,E,E,E,E,E,E,E,E,_,_,_,_],
  [E,E,E,E,F,F,F,F,E,E,E,E,_,_,_,_],
  [E,E,E,E,E,E,E,E,E,E,E,E,_,_,_,_],
  [_,E,E,E,E,E,E,E,E,E,E,_,_,_,_,_],
  [_,_,E,E,E,E,E,E,E,E,_,_,_,_,_,_],
  [_,E,E,E,E,E,E,E,E,E,E,_,_,_,_,_],
  [E,E,E,E,E,E,E,E,E,E,E,E,_,_,_,_],
  [E,E,E,E,E,E,E,E,E,E,E,E,_,_,_,_],
  [E,E,E,E,E,E,E,E,E,E,E,E,_,_,_,_],
  [_,E,E,E,_,_,_,_,E,E,E,_,_,_,_,_],
  [_,E,E,E,_,_,_,_,E,E,E,_,_,_,_,_],
  [_,_,E,E,_,_,_,_,E,E,_,_,_,_,_,_],
];

// Collectible soul fragment
const SOUL_FRAG=[
  [_,_,S,S,_,_],
  [_,S,S,S,S,_],
  [S,S,W2,S,S,S],
  [S,S,S,S,S,S],
  [_,S,S,S,S,_],
  [_,_,S,S,_,_],
];

// Save bench
const BENCH_SPRITE=[
  [_,_,_,_,SL,SL,SL,SL,SL,SL,SL,SL,SL,SL,SL,SL,SL,SL,_,_,_,_],
  [_,_,_,SL,St,St,St,St,St,St,St,St,St,St,St,St,St,St,SL,_,_,_],
  [_,_,SL,St,St,St,St,St,St,St,St,St,St,St,St,St,St,St,St,SL,_,_],
  [_,_,SL,_,_,_,_,_,_,_,_,_,_,_,_,_,_,_,_,SL,_,_],
  [_,_,SL,_,_,_,_,_,_,_,_,_,_,_,_,_,_,_,_,SL,_,_],
  [_,_,_,SL,_,_,_,_,_,_,_,_,_,_,_,_,_,_,SL,_,_,_],
  [_,_,_,_,SL,SL,_,_,_,_,_,_,_,_,_,_,SL,SL,_,_,_,_],
];

// ── particles ───────────────────────────────────────────────
const particles = [];

function emitParticles(x,y,count,color,speed=2,life=60,size=2){
  for(let i=0;i<count;i++){
    const a=rng(0,Math.PI*2);
    particles.push({
      x, y, vx:Math.cos(a)*rng(.5,speed), vy:Math.sin(a)*rng(.5,speed),
      life, maxLife:life, color, size:rng(1,size),
    });
  }
}

function updateParticles(){
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];
    p.x+=p.vx; p.y+=p.vy;
    p.vy+=.02;
    p.vx*=.98;
    p.life--;
    if(p.life<=0) particles.splice(i,1);
  }
}

function drawParticles(){
  for(const p of particles){
    const a=p.life/p.maxLife;
    ctx.globalAlpha=a;
    ctx.fillStyle=p.color;
    ctx.fillRect(Math.round(p.x-cam.x), Math.round(p.y-cam.y), p.size, p.size);
  }
  ctx.globalAlpha=1;
}

// ambient particles (fireflies, dust)
const ambientParts=[];
function initAmbient(){
  ambientParts.length=0;
  for(let i=0;i<40;i++){
    ambientParts.push({
      x:rng(0,LEVEL_W*TILE), y:rng(0,LEVEL_H*TILE),
      vx:rng(-.3,.3), vy:rng(-.2,.2),
      phase:rng(0,Math.PI*2), speed:rng(.02,.05),
      color:[C.soul,C.teal,C.byndr,C.amber][rngI(0,3)],
      size:rng(1,2.5), bright:rng(.2,.7),
    });
  }
}

function drawAmbient(t){
  for(const p of ambientParts){
    p.x+=p.vx+Math.sin(t*p.speed+p.phase)*.15;
    p.y+=p.vy+Math.cos(t*p.speed*.7+p.phase)*.1;
    if(p.x<cam.x-20)p.x=cam.x+W+20;
    if(p.x>cam.x+W+20)p.x=cam.x-20;
    if(p.y<cam.y-20)p.y=cam.y+H+20;
    if(p.y>cam.y+H+20)p.y=cam.y-20;
    const a=(.5+Math.sin(t*.05+p.phase)*.5)*p.bright;
    const sx=Math.round(p.x-cam.x), sy=Math.round(p.y-cam.y);
    ctx.globalAlpha=a*.15;
    ctx.fillStyle=p.color;
    ctx.fillRect(sx-3,sy-3,p.size+6,p.size+6);
    ctx.globalAlpha=a;
    ctx.fillRect(sx,sy,p.size,p.size);
  }
  ctx.globalAlpha=1;
}

// ── level ───────────────────────────────────────────────────
// Legend: # ground, P platform, S spike, . air, p player, b bench,
//         h husk, w wraith, f soul fragment, B boss, D door/exit
const LEVEL_DATA = [
// 0         1         2         3         4         5         6         7         8         9         10        11        12
"............................................................................................................................................................................................................................................",
"............................................................................................................................................................................................................................................",
"............................................................................................................................................................................................................................................",
"............................................................................................................................................................................................................................................",
"............................................................................................................................................................................................................................................",
".......................................................................................................................###......................##...........................................................................",
"..........................................................................................................................#...................#.#..........................................................................",
"...........................................................................................................................#.....f.........##...............................................................................",
"...........##...............................................................................................................#...............#................................................................................",
".....................................................f...........f................##.......f..............###.....f..........#######PP###PP###.........................................f..........................f........",
"..............................................PP.........PP..................f...........PP.........PP............PP..........#...........................................................PP........PP..........PP.......",
".....p.b.......................f.......PP.........................................PP...........PP..............PP..........####.............................h...h.........................h.......h.........h.............",
"################.........#########..........####.......########..........####........#####..........#####..........###################.......#####..............####........####.........####.........####..........####",
"################....S....#########..SSSS....####.......########...SSS...####........#####...SSS....#####...SSS....###################...S...#####....SSSS....####..SSSS...####...SSS...####...SSS...####....SSSS..####",
"#####################################################################################################################################################################################################################################",
"#####################################################################################################################################################################################################################################",
];

let LEVEL_W, LEVEL_H, tiles, entities, soulFragments, benches, spikes, door;
let bossEntity = null;

function loadLevel(){
  LEVEL_H = LEVEL_DATA.length;
  LEVEL_W = LEVEL_DATA[0].length;
  tiles = [];
  entities = [];
  soulFragments = [];
  benches = [];
  spikes = [];
  door = null;
  bossEntity = null;

  for(let y=0;y<LEVEL_H;y++){
    tiles[y]=[];
    for(let x=0;x<LEVEL_W;x++){
      const ch = LEVEL_DATA[y]?.[x] || '.';
      tiles[y][x] = ch==='#'?1 : ch==='P'?2 : ch==='S'?3 : 0;

      if(ch==='p') { player.x=x*TILE; player.y=y*TILE-16; player.spawnX=x*TILE; player.spawnY=y*TILE-16; }
      if(ch==='b') benches.push({x:x*TILE-8,y:y*TILE-6,w:22*2,h:7*2});
      if(ch==='h') entities.push(makeHusk(x*TILE,y*TILE-13));
      if(ch==='w') entities.push(makeWraith(x*TILE,(y-2)*TILE));
      if(ch==='f') soulFragments.push({x:x*TILE,y:y*TILE,collected:false,bob:rng(0,6.28)});
      if(ch==='B') { bossEntity=makeBoss(x*TILE,y*TILE-18); entities.push(bossEntity); }
      if(ch==='D') door={x:x*TILE,y:y*TILE};
      if(ch==='S') spikes.push({x:x*TILE,y:y*TILE+8,w:TILE,h:8});
    }
  }
  initAmbient();
}

function isSolid(tx,ty){
  if(tx<0||tx>=LEVEL_W||ty>=LEVEL_H) return true;
  if(ty<0) return false;
  return tiles[ty]?.[tx]===1;
}

function isPlatform(tx,ty){
  if(ty<0||ty>=LEVEL_H||tx<0||tx>=LEVEL_W) return false;
  return tiles[ty]?.[tx]===2;
}

// ── camera ──────────────────────────────────────────────────
const cam = {x:0, y:0, shake:0, shakeX:0, shakeY:0};

function updateCam(){
  const tx = player.x - W/2 + 6;
  const ty = player.y - H/2 + 8;
  cam.x = lerp(cam.x, tx, .08);
  cam.y = lerp(cam.y, ty, .08);
  cam.x = clamp(cam.x, 0, LEVEL_W*TILE-W);
  cam.y = clamp(cam.y, -40, LEVEL_H*TILE-H);

  if(cam.shake>0){
    cam.shakeX=rng(-cam.shake,cam.shake);
    cam.shakeY=rng(-cam.shake,cam.shake);
    cam.shake*=.85;
    if(cam.shake<.5)cam.shake=0;
  } else { cam.shakeX=0; cam.shakeY=0; }
}

// ── player ──────────────────────────────────────────────────
const player = {
  x:0, y:0, vx:0, vy:0, w:10, h:14,
  dir:1, grounded:false, hp:5, maxHp:5, soul:0, maxSoul:100,
  state:"idle", frame:0, animTimer:0,
  attacking:false, atkTimer:0, atkDir:1,
  dashing:false, dashTimer:0, dashCd:0,
  iframes:0, dead:false, deathTimer:0,
  coyoteTime:0, jumpBuffer:0,
  spawnX:0, spawnY:0,
  sequence:9, fragments:0, totalFragments:0,
  nearBench:false, healing:false, healTimer:0,
};

function resetPlayer(){
  player.x=player.spawnX; player.y=player.spawnY;
  player.vx=0; player.vy=0; player.hp=player.maxHp;
  player.dead=false; player.deathTimer=0;
  player.iframes=0; player.attacking=false; player.dashing=false;
  player.dashCd=0; player.state="idle";
}

function playerPhysics(){
  if(player.dead){
    player.deathTimer++;
    if(player.deathTimer>90){
      resetPlayer();
      entities.forEach(e=>{if(e.dead)e.dead=false; e.hp=e.maxHp; e.x=e.startX; e.y=e.startY;});
    }
    return;
  }

  if(player.dashing){
    player.dashTimer--;
    player.vx = player.dir * 6;
    player.vy = 0;
    if(player.dashTimer<=0){player.dashing=false; player.vx=player.dir*2;}
    emitParticles(player.x+6,player.y+8,1,C.soul,1,15,2);
  } else {
    // horizontal
    let moveX = 0;
    if(inp("left")) { moveX=-1; player.dir=-1; }
    if(inp("right")){ moveX=1;  player.dir=1; }
    const spd = player.grounded ? 2 : 1.6;
    player.vx = moveX * spd;

    // gravity
    player.vy += GRAVITY;
    if(player.vy > MAX_FALL) player.vy = MAX_FALL;
  }

  // coyote time
  if(player.grounded) player.coyoteTime = 6;
  else player.coyoteTime--;

  // jump buffer
  if(inp("jump")) player.jumpBuffer = 6;
  else player.jumpBuffer--;

  // jump
  if(player.jumpBuffer>0 && player.coyoteTime>0 && !player.dashing){
    player.vy = -6.5;
    player.grounded = false;
    player.coyoteTime = 0;
    player.jumpBuffer = 0;
    sfx("jump");
  }

  // variable jump height
  if(!keys.KeyZ && !keys.Space && player.vy < -2){
    player.vy = -2;
  }

  // attack
  if(inp("attack") && !player.attacking && !player.dashing){
    player.attacking = true;
    player.atkTimer = 12;
    player.atkDir = player.dir;
    sfx("swing");
  }
  if(player.attacking){
    player.atkTimer--;
    if(player.atkTimer<=0) player.attacking=false;
  }

  // dash
  if(inp("dash") && !player.dashing && player.dashCd<=0){
    player.dashing = true;
    player.dashTimer = 8;
    player.dashCd = 30;
    player.iframes = 10;
    sfx("dash");
  }
  if(player.dashCd>0) player.dashCd--;

  // heal at bench
  player.nearBench = benches.some(b=>rectOverlap(
    {x:player.x,y:player.y,w:player.w,h:player.h},b));
  if(player.nearBench && inp("down") && player.hp<player.maxHp && player.soul>=30){
    player.healing = true;
  }
  if(player.healing){
    player.healTimer++;
    if(player.healTimer >= 40){
      player.hp = Math.min(player.hp+1, player.maxHp);
      player.soul -= 30;
      player.healTimer = 0;
      player.healing = false;
      sfx("heal");
    }
    if(!inp("down") || !player.nearBench){
      player.healing = false;
      player.healTimer = 0;
    }
  }

  // collision
  player.grounded = false;

  // X axis
  player.x += player.vx;
  const left = Math.floor(player.x/TILE);
  const right = Math.floor((player.x+player.w-1)/TILE);
  const top2 = Math.floor(player.y/TILE);
  const bottom = Math.floor((player.y+player.h-1)/TILE);
  for(let ty=top2;ty<=bottom;ty++){
    if(isSolid(left,ty) && player.vx<0){
      player.x = (left+1)*TILE;
      player.vx = 0;
    }
    if(isSolid(right,ty) && player.vx>0){
      player.x = right*TILE-player.w;
      player.vx = 0;
    }
  }

  // Y axis
  player.y += player.vy;
  const left2 = Math.floor(player.x/TILE);
  const right2 = Math.floor((player.x+player.w-1)/TILE);
  const top3 = Math.floor(player.y/TILE);
  const bottom2 = Math.floor((player.y+player.h-1)/TILE);

  for(let tx=left2;tx<=right2;tx++){
    if(player.vy<0 && isSolid(tx,top3)){
      player.y = (top3+1)*TILE;
      player.vy = 0;
    }
    if(player.vy>=0){
      if(isSolid(tx,bottom2)){
        player.y = bottom2*TILE - player.h;
        player.vy = 0;
        player.grounded = true;
      }
      // one-way platforms
      const prevBottom = Math.floor((player.y+player.h-1-player.vy)/TILE);
      if(isPlatform(tx,bottom2) && prevBottom<bottom2 && player.vy>=0){
        player.y = bottom2*TILE - player.h;
        player.vy = 0;
        player.grounded = true;
      }
    }
  }

  // spikes
  if(player.iframes<=0){
    for(const sp of spikes){
      if(rectOverlap({x:player.x,y:player.y,w:player.w,h:player.h},sp)){
        hurtPlayer(2);
      }
    }
  }

  // iframes
  if(player.iframes>0) player.iframes--;

  // collect soul fragments
  for(const f of soulFragments){
    if(!f.collected && Math.abs(player.x-f.x)<14 && Math.abs(player.y-f.y)<14){
      f.collected=true;
      player.fragments++;
      player.soul = Math.min(player.soul+15, player.maxSoul);
      sfx("collect");
      emitParticles(f.x+4,f.y+4,8,C.soul,2,30);
      if(player.fragments>=3 && player.sequence>5){
        player.sequence--;
        player.fragments=0;
        cam.shake=6;
        emitParticles(player.x+6,player.y+8,20,C.amber,3,45);
        sfx("save");
      }
    }
  }

  // save at bench
  if(player.nearBench && inp("down")){
    player.spawnX = player.x;
    player.spawnY = player.y;
  }

  // animation state
  if(player.dashing) player.state="dash";
  else if(player.attacking) player.state="attack";
  else if(!player.grounded && player.vy<0) player.state="jump";
  else if(!player.grounded) player.state="fall";
  else if(Math.abs(player.vx)>.1) player.state="run";
  else player.state="idle";

  player.animTimer++;
  const spd2 = player.state==="run"?6 : player.state==="idle"?30 : 8;
  if(player.animTimer>=spd2){
    player.animTimer=0;
    player.frame = (player.frame+1)%PLAYER_SPRITES[player.state].length;
  }

  // fall death
  if(player.y>LEVEL_H*TILE+50) killPlayer();
}

function hurtPlayer(dmg){
  if(player.iframes>0 || player.dead) return;
  player.hp -= dmg;
  player.iframes = 45;
  player.soul = Math.min(player.soul+10, player.maxSoul);
  cam.shake = 5;
  sfx("hurt");
  emitParticles(player.x+6,player.y+8,6,C.crimson,2,20);
  if(player.hp<=0) killPlayer();
}

function killPlayer(){
  player.dead = true;
  player.deathTimer = 0;
  sfx("death");
  emitParticles(player.x+6,player.y+8,20,C.shadow,3,40);
  cam.shake = 8;
}

function drawPlayer(){
  if(player.dead){
    const a = 1 - player.deathTimer/90;
    ctx.globalAlpha=a;
    const spr=PLAYER_SPRITES.idle[0];
    drawPixels(spr,2, Math.round(player.x-cam.x)-6, Math.round(player.y-cam.y)-10, player.dir<0);
    ctx.globalAlpha=1;
    return;
  }
  if(player.iframes>0 && Math.floor(player.iframes/3)%2===0) return;

  const spr = PLAYER_SPRITES[player.state][player.frame % PLAYER_SPRITES[player.state].length];
  const flip = player.state==="attack" ? player.atkDir<0 : player.dir<0;
  const ox = player.state==="attack" ? (flip?-12:0)-6 : -6;
  drawPixels(spr, 2,
    Math.round(player.x-cam.x)+ox,
    Math.round(player.y-cam.y)-10-(player.state==="dash"?2:0),
    flip);
}

// ── enemies ─────────────────────────────────────────────────
function makeHusk(x,y){
  return {
    type:"husk", x, y, startX:x, startY:y, vx:.5, vy:0,
    w:12, h:13, dir:1, hp:3, maxHp:3, dead:false,
    frame:0, animTimer:0, hurtTimer:0, aggroRange:80,
  };
}

function makeWraith(x,y){
  return {
    type:"wraith", x, y, startX:x, startY:y, vx:0, vy:0,
    w:10, h:9, dir:1, hp:2, maxHp:2, dead:false,
    frame:0, animTimer:0, hurtTimer:0, phase:rng(0,6.28),
    aggroRange:100, shootCd:0,
  };
}

function makeBoss(x,y){
  return {
    type:"boss", x, y, startX:x, startY:y, vx:0, vy:0,
    w:16, h:18, dir:-1, hp:12, maxHp:12, dead:false,
    frame:0, animTimer:0, hurtTimer:0, phase:0,
    attackCd:60, attackPattern:0,
  };
}

function updateEnemy(e,t){
  if(e.dead) return;
  if(e.hurtTimer>0) e.hurtTimer--;

  if(e.type==="husk"){
    // patrol and chase
    const dx=player.x-e.x;
    if(Math.abs(dx)<e.aggroRange && !player.dead){
      e.dir = dx>0?1:-1;
      e.vx = e.dir*1.2;
    } else {
      e.vx = e.dir*.5;
    }
    e.vy += GRAVITY;
    if(e.vy>MAX_FALL) e.vy=MAX_FALL;

    e.x += e.vx;
    e.y += e.vy;

    // tile collision
    const left=Math.floor(e.x/TILE), right=Math.floor((e.x+e.w)/TILE);
    const bot=Math.floor((e.y+e.h)/TILE);
    for(let tx=left;tx<=right;tx++){
      if(isSolid(tx,bot)){
        e.y = bot*TILE-e.h;
        e.vy=0;
      }
    }
    // wall turn
    const ahead=Math.floor((e.x+e.w/2+e.dir*10)/TILE);
    const feet=Math.floor((e.y+e.h+2)/TILE);
    if(isSolid(ahead,Math.floor((e.y+e.h/2)/TILE)) || !isSolid(ahead,feet)){
      e.dir*=-1;
    }

    // contact damage
    if(!player.dead && player.iframes<=0 && rectOverlap(
      {x:player.x,y:player.y,w:player.w,h:player.h},
      {x:e.x,y:e.y,w:e.w,h:e.h})){
      hurtPlayer(1);
      player.vx = (player.x>e.x?1:-1)*3;
      player.vy = -3;
    }

    e.animTimer++;
    if(e.animTimer>=8){e.animTimer=0;e.frame=(e.frame+1)%2;}
  }

  if(e.type==="wraith"){
    e.phase+=.03;
    const dx=player.x-e.x, dy=player.y-e.y;
    if(Math.abs(dx)<e.aggroRange && !player.dead){
      e.x += Math.sign(dx)*.4;
      e.y += Math.sin(e.phase)*1 + Math.sign(dy)*.15;
      e.dir = dx>0?1:-1;
    } else {
      e.y += Math.sin(e.phase)*.5;
    }

    if(!player.dead && player.iframes<=0 && rectOverlap(
      {x:player.x,y:player.y,w:player.w,h:player.h},
      {x:e.x,y:e.y,w:e.w,h:e.h})){
      hurtPlayer(1);
    }

    // soul particle trail
    if(t%5===0) emitParticles(e.x+5,e.y+4,1,C.byndr,.5,20,1.5);

    e.animTimer++;
    if(e.animTimer>=12){e.animTimer=0;e.frame=(e.frame+1)%2;}
  }

  if(e.type==="boss"){
    if(e.dead) return;
    e.phase+=.02;
    const dx=player.x-e.x;
    e.dir = dx>0?1:-1;

    e.attackCd--;
    if(e.attackCd<=0 && !player.dead){
      // charge toward player
      e.vx = e.dir*2.5;
      e.attackCd = 90 + rngI(0,30);
      cam.shake=3;
      sfx("boss");
    }
    e.vx *= .95;
    e.vy += GRAVITY*.5;
    e.y += Math.sin(e.phase)*0.3;
    e.x += e.vx;
    e.y += e.vy;

    // floor
    const bot2=Math.floor((e.y+e.h)/TILE);
    for(let tx=Math.floor(e.x/TILE);tx<=Math.floor((e.x+e.w)/TILE);tx++){
      if(isSolid(tx,bot2)){e.y=bot2*TILE-e.h;e.vy=0;}
    }

    if(!player.dead && player.iframes<=0 && rectOverlap(
      {x:player.x,y:player.y,w:player.w,h:player.h},
      {x:e.x-2,y:e.y-2,w:e.w+4,h:e.h+4})){
      hurtPlayer(2);
      player.vx=(player.x>e.x?1:-1)*4;
      player.vy=-4;
    }

    if(t%8===0) emitParticles(e.x+8,e.y+8,1,C.flame,.8,25,2);
  }

  // player attack hit
  if(player.attacking && player.atkTimer>6 && e.hurtTimer<=0){
    const ax = player.x + (player.atkDir>0?player.w:-16);
    const atkBox = {x:ax, y:player.y-4, w:20, h:player.h+8};
    if(rectOverlap(atkBox, {x:e.x,y:e.y,w:e.w,h:e.h})){
      e.hp--;
      e.hurtTimer = 15;
      e.vx = (e.x>player.x?1:-1)*3;
      e.vy = -2;
      sfx("hit");
      cam.shake = 3;
      emitParticles(e.x+e.w/2, e.y+e.h/2, 5, C.flame, 2, 20);
      player.soul = Math.min(player.soul+5, player.maxSoul);
      if(e.hp<=0){
        e.dead = true;
        sfx("kill");
        emitParticles(e.x+e.w/2, e.y+e.h/2, 15, e.type==="wraith"?C.byndr:C.flame, 3, 40);
        cam.shake = 5;
        if(e.type==="boss"){
          gameState = "victory";
          victoryTimer = 0;
        }
      }
    }
  }
}

function drawEnemy(e){
  if(e.dead) return;
  const sx = Math.round(e.x-cam.x), sy = Math.round(e.y-cam.y);
  const flash = e.hurtTimer>10;

  if(e.type==="husk"){
    const spr = e.frame===0?HUSK_1:HUSK_2;
    if(flash){
      ctx.globalAlpha=.6;
      ctx.fillStyle=C.white;
      ctx.fillRect(sx-2,sy-2,e.w*2+4,e.h*2+4);
      ctx.globalAlpha=1;
    }
    drawPixels(spr,2,sx-6,sy-6,e.dir<0);
  }
  if(e.type==="wraith"){
    const spr = e.frame===0?WRAITH_1:WRAITH_2;
    // glow
    ctx.globalAlpha=.15;
    ctx.fillStyle=C.byndr;
    ctx.beginPath();
    ctx.arc(sx+5,sy+5,12,0,Math.PI*2);
    ctx.fill();
    ctx.globalAlpha=1;
    if(flash){
      ctx.globalAlpha=.6;
      ctx.fillStyle=C.white;
      ctx.fillRect(sx-2,sy-2,e.w*2+4,e.h*2+4);
      ctx.globalAlpha=1;
    }
    drawPixels(spr,2,sx-5,sy-4,e.dir<0);
  }
  if(e.type==="boss"){
    // big glow
    ctx.globalAlpha=.1;
    ctx.fillStyle=C.flame;
    ctx.beginPath();
    ctx.arc(sx+e.w/2,sy+e.h/2,30,0,Math.PI*2);
    ctx.fill();
    ctx.globalAlpha=1;
    if(flash){
      ctx.globalAlpha=.5;
      ctx.fillStyle=C.white;
      ctx.fillRect(sx-4,sy-4,16*2+8,18*2+8);
      ctx.globalAlpha=1;
    }
    drawPixels(BOSS_1,2,sx-4,sy-4,e.dir<0);
    // boss HP bar
    const bw=40, bh=3;
    const bx2=sx+e.w/2-bw/2, by2=sy-10;
    ctx.fillStyle=C.shadow;
    ctx.fillRect(bx2,by2,bw,bh);
    ctx.fillStyle=C.crimson;
    ctx.fillRect(bx2,by2,bw*(e.hp/e.maxHp),bh);
  }
}

// ── rendering ───────────────────────────────────────────────
const tileCache = document.createElement("canvas");
let tileCacheDirty = true;

function renderTileLayer(){
  // only render visible tiles
  const sx=Math.floor(cam.x/TILE)-1, ex=Math.ceil((cam.x+W)/TILE)+1;
  const sy=Math.floor(cam.y/TILE)-1, ey=Math.ceil((cam.y+H)/TILE)+1;

  for(let y=Math.max(0,sy);y<Math.min(LEVEL_H,ey);y++){
    for(let x=Math.max(0,sx);x<Math.min(LEVEL_W,ex);x++){
      const t=tiles[y][x];
      if(t===0)continue;
      const px=x*TILE-Math.round(cam.x), py=y*TILE-Math.round(cam.y);

      if(t===1){
        // ground tile with variation
        const above = y>0 && tiles[y-1][x]===0;
        if(above){
          ctx.fillStyle = C.stoneL;
          ctx.fillRect(px,py,TILE,3);
          ctx.fillStyle = C.stone;
          ctx.fillRect(px,py+3,TILE,TILE-3);
        } else {
          ctx.fillStyle = C.cave2;
          ctx.fillRect(px,py,TILE,TILE);
        }
        // texture lines
        if((x+y)%3===0){
          ctx.fillStyle = C.cave1;
          ctx.fillRect(px+rngI(2,10),py+rngI(2,10),3,1);
        }
      }
      if(t===2){
        // platform
        ctx.fillStyle = C.stoneL;
        ctx.fillRect(px,py,TILE,3);
        ctx.fillStyle = C.stone;
        ctx.fillRect(px+1,py+3,TILE-2,2);
      }
      if(t===3){
        // spikes
        for(let si=0;si<4;si++){
          const sx2=px+si*4, sy2=py+8;
          ctx.fillStyle = C.crimson;
          ctx.beginPath();
          ctx.moveTo(sx2,sy2+8);
          ctx.lineTo(sx2+2,sy2);
          ctx.lineTo(sx2+4,sy2+8);
          ctx.fill();
        }
      }
    }
  }
}

function drawBackground(t){
  // deep cave gradient
  const grad = ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,C.void);
  grad.addColorStop(1,C.cave1);
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,W,H);

  // parallax cave layer 1
  const px1 = -(cam.x*.05)%W;
  ctx.fillStyle=C.cave1;
  for(let i=0;i<3;i++){
    const bx=px1+i*200;
    // stalactites
    for(let j=0;j<5;j++){
      const sx2=bx+j*45+10, sw=rng(8,20), sh=rng(15,50);
      ctx.beginPath();
      ctx.moveTo(sx2-sw/2,0);
      ctx.quadraticCurveTo(sx2,sh,sx2+sw/2,0);
      ctx.fill();
    }
  }

  // parallax layer 2 — distant walls
  ctx.fillStyle=C.cave2;
  const px2 = -(cam.x*.1)%W;
  for(let i=-1;i<4;i++){
    const bx=px2+i*160;
    ctx.fillRect(bx,H-80-Math.sin(i+.5)*20,30,80+Math.sin(i+.5)*20);
    ctx.fillRect(bx+60,H-60-Math.sin(i)*15,25,60+Math.sin(i)*15);
  }

  // parallax layer 3 — mid pillars
  ctx.fillStyle=C.cave3;
  const px3 = -(cam.x*.2)%W;
  for(let i=-1;i<5;i++){
    const bx=px3+i*130;
    const ph=50+Math.sin(i*2)*20;
    ctx.fillRect(bx,H-ph,18,ph);
    ctx.fillRect(bx+70,H-ph-10,14,ph+10);
  }
}

function drawDecorations(t){
  // mushrooms near ground
  const sx=Math.floor(cam.x/TILE)-2, ex=Math.ceil((cam.x+W)/TILE)+2;
  for(let x=sx;x<ex;x++){
    if(x<0||x>=LEVEL_W)continue;
    // mushroom at certain tile positions
    if((x*7+13)%11===0){
      const gy=findGround(x);
      if(gy<0)continue;
      const px2=x*TILE-Math.round(cam.x), py=gy*TILE-Math.round(cam.y);
      const color = [C.soul,C.teal,C.byndr][x%3];
      const mh = 4+(x%5)*2, mr=3+(x%3);
      // glow
      ctx.globalAlpha=.1;
      ctx.fillStyle=color;
      ctx.beginPath();
      ctx.arc(px2+8,py-mh,mr*3,0,Math.PI*2);
      ctx.fill();
      ctx.globalAlpha=1;
      // stem
      ctx.fillStyle=C.stone;
      ctx.fillRect(px2+7,py-mh,2,mh);
      // cap
      ctx.fillStyle=color;
      ctx.beginPath();
      ctx.ellipse(px2+8,py-mh,mr,mr*.5,0,0,Math.PI*2);
      ctx.fill();
    }
    // crystal at other positions
    if((x*13+7)%17===0){
      const gy=findGround(x);
      if(gy<0)continue;
      const px2=x*TILE-Math.round(cam.x), py=gy*TILE-Math.round(cam.y);
      const color = [C.byndr,C.soul][x%2];
      const ch=6+(x%4)*3;
      ctx.globalAlpha=.12;
      ctx.fillStyle=color;
      ctx.beginPath();
      ctx.arc(px2+8,py-ch*.6,ch,0,Math.PI*2);
      ctx.fill();
      ctx.globalAlpha=.7;
      ctx.beginPath();
      ctx.moveTo(px2+5,py);
      ctx.lineTo(px2+7,py-ch);
      ctx.lineTo(px2+9,py-ch);
      ctx.lineTo(px2+11,py);
      ctx.fill();
      ctx.globalAlpha=1;
    }
    // grass tufts
    if((x*3+5)%7===0){
      const gy=findGround(x);
      if(gy<0)continue;
      const px2=x*TILE-Math.round(cam.x), py=gy*TILE-Math.round(cam.y);
      ctx.strokeStyle=C.emerald;
      ctx.lineWidth=1;
      ctx.globalAlpha=.3;
      ctx.beginPath();
      ctx.moveTo(px2+4,py); ctx.quadraticCurveTo(px2+2,py-6,px2+3,py-8);
      ctx.moveTo(px2+8,py); ctx.quadraticCurveTo(px2+10,py-7,px2+12,py-6);
      ctx.stroke();
      ctx.globalAlpha=1;
    }
  }
}

function findGround(tx){
  for(let y=0;y<LEVEL_H;y++){
    if(tiles[y]?.[tx]===1 && (y===0||tiles[y-1]?.[tx]===0)) return y;
  }
  return -1;
}

function drawSoulFragments(t){
  for(const f of soulFragments){
    if(f.collected) continue;
    const sx2=Math.round(f.x-cam.x), sy=Math.round(f.y-cam.y+Math.sin(t*.06+f.bob)*3);
    // glow
    ctx.globalAlpha=.2+Math.sin(t*.08+f.bob)*.1;
    ctx.fillStyle=C.soul;
    ctx.beginPath();
    ctx.arc(sx2+6,sy+6,10,0,Math.PI*2);
    ctx.fill();
    ctx.globalAlpha=1;
    drawPixels(SOUL_FRAG,2,sx2,sy);
  }
}

function drawBenches(){
  for(const b2 of benches){
    const sx2=Math.round(b2.x-cam.x), sy=Math.round(b2.y-cam.y);
    drawPixels(BENCH_SPRITE,2,sx2,sy);
    // lantern above
    ctx.fillStyle=C.stone;
    ctx.fillRect(sx2+20,sy-16,4,16);
    ctx.fillStyle=C.amber;
    ctx.globalAlpha=.4+Math.sin(performance.now()*.005)*.2;
    ctx.beginPath();
    ctx.arc(sx2+22,sy-18,8,0,Math.PI*2);
    ctx.fill();
    ctx.globalAlpha=1;
    ctx.fillStyle=C.amber;
    ctx.fillRect(sx2+20,sy-20,4,4);
  }
}

function drawHUD(){
  // HP
  for(let i=0;i<player.maxHp;i++){
    const hx=8+i*14, hy=8;
    ctx.fillStyle = i<player.hp ? C.soul : C.cave2;
    ctx.beginPath();
    // diamond shape
    ctx.moveTo(hx+5,hy); ctx.lineTo(hx+10,hy+5);
    ctx.lineTo(hx+5,hy+10); ctx.lineTo(hx,hy+5);
    ctx.fill();
    if(i<player.hp){
      ctx.fillStyle=C.white;
      ctx.globalAlpha=.3;
      ctx.fillRect(hx+4,hy+2,2,2);
      ctx.globalAlpha=1;
    }
  }

  // Soul meter
  ctx.fillStyle=C.cave2;
  ctx.fillRect(8,22,50,4);
  ctx.fillStyle=C.byndr;
  ctx.fillRect(8,22,50*(player.soul/player.maxSoul),4);

  // Sequence rank
  ctx.fillStyle=C.amber;
  ctx.font="6px monospace";
  ctx.fillText(`SEQ ${player.sequence}`,8,36);

  // Fragments
  ctx.fillStyle=C.soul;
  ctx.fillText(`${player.fragments}/3`,45,36);

  // Bench prompt
  if(player.nearBench && !player.dead){
    ctx.fillStyle=C.amber;
    ctx.font="7px monospace";
    ctx.textAlign="center";
    ctx.fillText("PRESS DOWN TO SAVE",W/2,H-20);
    if(player.hp<player.maxHp && player.soul>=30)
      ctx.fillText("HOLD DOWN TO HEAL (30 SOUL)",W/2,H-10);
    ctx.textAlign="left";
  }
}

function drawVignette(){
  const grad=ctx.createRadialGradient(W/2,H/2,W*.3,W/2,H/2,W*.7);
  grad.addColorStop(0,"rgba(0,0,0,0)");
  grad.addColorStop(1,"rgba(0,0,0,.5)");
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,W,H);
}

// ── game states ─────────────────────────────────────────────
let gameState = "title";
let titleTimer = 0;
let victoryTimer = 0;
let gameTime = 0;

function updateTitle(){
  titleTimer++;
  if(inp("any")){
    initAudio();
    startDrone();
    gameState="playing";
    loadLevel();
  }
}

function drawTitle(t){
  // atmospheric background
  const grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,C.void);
  grad.addColorStop(.5,C.cave1);
  grad.addColorStop(1,C.cave2);
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,W,H);

  // stalactites
  ctx.fillStyle=C.cave1;
  for(let i=0;i<15;i++){
    const sx2=i*35+10, sw=rng(10,20), sh=rng(20,60);
    ctx.beginPath();
    ctx.moveTo(sx2-sw/2,0);
    ctx.quadraticCurveTo(sx2,sh,sx2+sw/2,0);
    ctx.fill();
  }

  // ground
  ctx.fillStyle=C.ground;
  ctx.fillRect(0,H-40,W,40);
  ctx.fillStyle=C.stoneL;
  ctx.fillRect(0,H-42,W,3);

  // mushrooms
  for(let i=0;i<8;i++){
    const mx=30+i*60, color=[C.soul,C.teal,C.byndr][i%3];
    ctx.globalAlpha=.15;
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.arc(mx,H-48,10,0,Math.PI*2);
    ctx.fill();
    ctx.globalAlpha=1;
    ctx.fillStyle=C.stone;
    ctx.fillRect(mx-1,H-48,2,8);
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.ellipse(mx,H-48,5,3,0,0,Math.PI*2);
    ctx.fill();
  }

  // floating particles
  for(let i=0;i<20;i++){
    const px2=((i*73+t*.3)%W), py=50+Math.sin(t*.02+i)*40+i*8;
    const a=(.3+Math.sin(t*.04+i*2)*.2);
    ctx.globalAlpha=a;
    ctx.fillStyle=[C.soul,C.byndr,C.amber][i%3];
    ctx.fillRect(px2,py,2,2);
  }
  ctx.globalAlpha=1;

  // title
  ctx.fillStyle=C.shadow;
  ctx.font="bold 24px monospace";
  ctx.textAlign="center";
  ctx.fillText("SEQUENCE",W/2+1,H/2-30+1);
  ctx.fillText("ZERO",W/2+1,H/2-5+1);
  ctx.fillStyle=C.soul;
  ctx.fillText("SEQUENCE",W/2,H/2-30);
  ctx.fillStyle=C.amber;
  ctx.fillText("ZERO",W/2,H/2-5);

  // subtitle
  ctx.font="8px monospace";
  ctx.fillStyle=C.byndr;
  ctx.fillText("A BEYONDER'S DESCENT INTO THE NIGHTMARE",W/2,H/2+15);

  // press start blink
  if(Math.floor(t/30)%2===0){
    ctx.fillStyle=C.text;
    ctx.font="7px monospace";
    ctx.fillText("PRESS ANY KEY TO BEGIN",W/2,H/2+40);
  }

  // credits
  ctx.fillStyle=C.dim;
  ctx.font="6px monospace";
  ctx.fillText("HOLLOW KNIGHT × LOTM × SHADOW SLAVE",W/2,H-15);
  ctx.textAlign="left";

  drawVignette();
}

function drawVictory(t){
  victoryTimer++;
  // dark overlay
  const a=Math.min(victoryTimer/60,1);
  ctx.fillStyle=`rgba(10,11,20,${a*.8})`;
  ctx.fillRect(0,0,W,H);

  if(victoryTimer>30){
    ctx.fillStyle=C.amber;
    ctx.font="bold 18px monospace";
    ctx.textAlign="center";
    ctx.fillText("NIGHTMARE VANQUISHED",W/2,H/2-20);

    ctx.fillStyle=C.soul;
    ctx.font="10px monospace";
    ctx.fillText(`FINAL SEQUENCE: ${player.sequence}`,W/2,H/2+10);

    ctx.fillStyle=C.byndr;
    ctx.font="8px monospace";
    ctx.fillText("THE PATH CONTINUES...",W/2,H/2+30);

    if(victoryTimer>120 && Math.floor(t/30)%2===0){
      ctx.fillStyle=C.text;
      ctx.font="7px monospace";
      ctx.fillText("PRESS ANY KEY",W/2,H/2+55);
    }

    if(victoryTimer>120 && inp("any")){
      gameState="title";
      titleTimer=0;
    }
    ctx.textAlign="left";
  }

  // particles
  if(victoryTimer<60){
    emitParticles(W/2,H/2,2,C.amber,3,40);
    emitParticles(W/2,H/2,1,C.soul,2,30);
  }
}

function drawDeath(){
  if(!player.dead) return;
  const a = Math.min(player.deathTimer/60,.6);
  ctx.fillStyle=`rgba(10,11,20,${a})`;
  ctx.fillRect(0,0,W,H);

  if(player.deathTimer>30){
    ctx.fillStyle=C.crimson;
    ctx.font="bold 14px monospace";
    ctx.textAlign="center";
    ctx.fillText("SHADE LOST",W/2,H/2-5);
    ctx.fillStyle=C.dim;
    ctx.font="7px monospace";
    ctx.fillText("returning to last save...",W/2,H/2+15);
    ctx.textAlign="left";
  }
}

// ── main loop ───────────────────────────────────────────────
function update(){
  pollGamepad();

  if(gameState==="title"){
    updateTitle();
  } else if(gameState==="playing"){
    gameTime++;
    playerPhysics();
    entities.forEach(e=>updateEnemy(e,gameTime));
    updateParticles();
    updateCam();
  } else if(gameState==="victory"){
    updateParticles();
  }

  Object.keys(justPressed).forEach(k2=>delete justPressed[k2]);
}

function render(){
  ctx.save();
  ctx.translate(Math.round(cam.shakeX), Math.round(cam.shakeY));

  if(gameState==="title"){
    drawTitle(titleTimer);
  } else if(gameState==="playing" || gameState==="victory"){
    drawBackground(gameTime);
    drawDecorations(gameTime);
    renderTileLayer();
    drawBenches();
    drawSoulFragments(gameTime);
    entities.forEach(e=>drawEnemy(e));
    drawPlayer();
    drawAmbient(gameTime);
    drawParticles();
    drawVignette();
    drawHUD();
    drawDeath();
    if(gameState==="victory") drawVictory(gameTime);
  }

  ctx.restore();
}

function loop(){
  update();
  render();
  requestAnimationFrame(loop);
}

loop();
