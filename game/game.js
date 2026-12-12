// ═══════════════════════════════════════════════════════════════
//  SEQUENCE ZERO — a dark-fantasy action platformer
//  Hollow Knight × Lord of the Mysteries × Shadow Slave
//  v3: Hollow-Knight-quality characters + organic environment
// ═══════════════════════════════════════════════════════════════

"use strict";

const W = 480, H = 270, TILE = 16, GRAVITY = 0.55, MAX_FALL = 8;
const canvas = document.getElementById("c");
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext("2d");

// bloom buffer
const bloomCanvas = document.createElement("canvas");
bloomCanvas.width = W/4; bloomCanvas.height = H/4;
const bloomCtx = bloomCanvas.getContext("2d");
const bloomFull = document.createElement("canvas");
bloomFull.width = W; bloomFull.height = H;
const bloomFullCtx = bloomFull.getContext("2d");

// ── palette ──────────────────────────────────────────────────
const C = {
  void:"#060810", cave1:"#0b0e1c", cave2:"#0f1428", cave3:"#141b34",
  ground:"#0c1120", ground2:"#101728", stone:"#182040", stoneL:"#1f2a4e",
  stoneHL:"#283660", stoneD:"#101830",
  soul:"#7dd3fc", soulDim:"#4a8fb0", byndr:"#c084fc", amber:"#fbbf24",
  crimson:"#f87171", emerald:"#34d399", flame:"#f97316", teal:"#2dd4bf",
  text:"#e2e8f0", dim:"#4a5568", shadow:"#040610", white:"#ffffff",
  cloak:"#161d38", cloakM:"#1c2444", cloakL:"#242e54", cloakHL:"#2e3a66",
  mask:"#d4d8e8", maskShadow:"#8890a8", maskD:"#6a7090", horn:"#a0a8c0",
  hornD:"#808898", nail:"#8898b8", nailD:"#606878", nailHL:"#a8b8d8",
  moss:"#1a4a30", mossL:"#2a6a44", mossD:"#0e3020",
  shell:"#1a1830", shellL:"#242040",
};

// ── math ─────────────────────────────────────────────────────
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const rng=(a=0,b=1)=>a+Math.random()*(b-a);
const rngI=(a,b)=>Math.floor(rng(a,b+1));
const rngS=(seed)=>{let s=seed;return()=>(s=s*16807%2147483647,s/2147483647);};
function rectOverlap(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}

// ── input ────────────────────────────────────────────────────
const keys={}, justPressed={};
let gpAxes=[0,0],gpButtons={};
document.addEventListener("keydown",e=>{if(!keys[e.code])justPressed[e.code]=true;keys[e.code]=true;e.preventDefault();});
document.addEventListener("keyup",e=>{keys[e.code]=false;e.preventDefault();});

function pollGamepad(){
  const gp=navigator.getGamepads?.()[0];if(!gp)return;
  gpAxes[0]=Math.abs(gp.axes[0])>.2?gp.axes[0]:0;
  gpAxes[1]=Math.abs(gp.axes[1])>.2?gp.axes[1]:0;
  for(let i=0;i<gp.buttons.length;i++){const p=gp.buttons[i].pressed;if(p&&!gpButtons[i])justPressed["gp"+i]=true;gpButtons[i]=p;}
}

function inp(action){
  switch(action){
    case"left":return keys.ArrowLeft||keys.KeyA||gpAxes[0]<-.2;
    case"right":return keys.ArrowRight||keys.KeyD||gpAxes[0]>.2;
    case"up":return keys.ArrowUp||keys.KeyW||gpAxes[1]<-.2;
    case"down":return keys.ArrowDown||keys.KeyS||gpAxes[1]>.2;
    case"jump":return justPressed.KeyZ||justPressed.Space||justPressed.gp0;
    case"attack":return justPressed.KeyX||justPressed.gp2;
    case"dash":return justPressed.KeyC||justPressed.ShiftLeft||justPressed.gp1;
    case"start":return justPressed.Enter||justPressed.gp9;
    case"any":return Object.keys(justPressed).length>0;
  }
}

// ── audio ────────────────────────────────────────────────────
let audioCtx, droneOsc, droneGain;
function initAudio(){if(audioCtx)return;audioCtx=new(window.AudioContext||window.webkitAudioContext)();}
function playTone(f,d,v=.15,type="square",decay=true){
  if(!audioCtx)return;const o=audioCtx.createOscillator(),g=audioCtx.createGain();
  o.type=type;o.frequency.value=f;g.gain.value=v;
  if(decay)g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+d);
  o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+d);
}
function sfx(n){if(!audioCtx)return;switch(n){
  case"jump":playTone(300,.08,.08);setTimeout(()=>playTone(500,.06,.06),30);break;
  case"dash":playTone(200,.12,.1,"sawtooth");break;
  case"hit":playTone(150,.15,.18,"sawtooth");playTone(80,.1,.12);break;
  case"hurt":playTone(100,.2,.12,"sawtooth");playTone(60,.15,.08);break;
  case"kill":playTone(400,.1,.1);setTimeout(()=>playTone(600,.1,.08),60);setTimeout(()=>playTone(800,.15,.06),120);break;
  case"collect":playTone(500,.06,.08);setTimeout(()=>playTone(700,.06,.06),50);setTimeout(()=>playTone(900,.1,.05),100);break;
  case"heal":playTone(400,.2,.06,"sine");setTimeout(()=>playTone(500,.2,.05,"sine"),100);setTimeout(()=>playTone(600,.3,.04,"sine"),200);break;
  case"save":playTone(300,.15,.06,"sine");setTimeout(()=>playTone(400,.15,.05,"sine"),120);setTimeout(()=>playTone(500,.2,.04,"sine"),240);break;
  case"death":playTone(200,.3,.12,"sawtooth");setTimeout(()=>playTone(150,.3,.1,"sawtooth"),150);setTimeout(()=>playTone(100,.5,.08,"sawtooth"),300);break;
  case"swing":playTone(250,.05,.06,"sawtooth");break;
  case"boss":playTone(80,.4,.1,"sawtooth");setTimeout(()=>playTone(60,.5,.08,"sawtooth"),200);break;
  case"land":playTone(80,.05,.04);break;
}}
function startDrone(){
  if(!audioCtx||droneOsc)return;
  droneOsc=audioCtx.createOscillator();droneGain=audioCtx.createGain();
  droneOsc.type="sine";droneOsc.frequency.value=55;droneGain.gain.value=.025;
  droneOsc.connect(droneGain);droneGain.connect(audioCtx.destination);droneOsc.start();
}

// ═══════════════════════════════════════════════════════════════
//  KNIGHT — Hollow Knight quality: layered shading, detailed curves
// ═══════════════════════════════════════════════════════════════

const S = 1.4;

function drawKnight(cx,cy,dir,state,frame,t,iframes){
  if(iframes>0&&Math.floor(iframes/3)%2===0)return;
  ctx.save();
  ctx.translate(cx,cy);
  if(dir<0)ctx.scale(-1,1);
  ctx.scale(S,S);

  const bob=state==="idle"?Math.sin(t*.08)*.8:0;
  const runBob=state==="run"?Math.abs(Math.sin(frame*Math.PI))*.8:0;
  const sq=state==="land"?1.12:state==="jump"?.92:1;
  const st=state==="land"?.9:state==="jump"?1.08:1;
  ctx.translate(0,bob-runBob);

  // ground shadow
  ctx.fillStyle="rgba(4,6,16,.4)";
  ctx.beginPath();ctx.ellipse(0,10.5*st,7.5*sq,2.5,0,0,Math.PI*2);ctx.fill();

  const cloakSway=state==="run"?Math.sin(frame*Math.PI*2)*1.5:Math.sin(t*.04)*.5;
  const tw=Math.sin(t*.05+1)*.7;
  const wind=Math.sin(t*.03)*.3;

  // ── CLOAK back tail ──
  ctx.fillStyle="#0d1226";
  ctx.beginPath();
  ctx.moveTo(-4*sq,5*st);
  ctx.bezierCurveTo(-6*sq-cloakSway*.3,8*st,-7*sq-cloakSway*.5,11,-5*sq-cloakSway*.7-tw,13.5);
  ctx.bezierCurveTo(-4*sq-cloakSway*.5,13,-3*sq-cloakSway*.3,11.5,-2.5*sq,10*st);
  ctx.quadraticCurveTo(-2*sq,7*st,-2*sq,5*st);
  ctx.closePath();ctx.fill();

  // ── CLOAK main body — flowing drape ──
  ctx.fillStyle=C.cloak;
  ctx.beginPath();
  ctx.moveTo(-6*sq,-3.5*st);
  ctx.bezierCurveTo(-7.5*sq,-1*st,-7.8*sq,3*st,-7*sq-cloakSway*.3,6*st);
  ctx.bezierCurveTo(-6.5*sq-cloakSway*.5,8*st,-6*sq-cloakSway*.7,9.5,-5.5*sq-cloakSway,10.5);
  ctx.bezierCurveTo(-4*sq-cloakSway*.8,11,-3*sq-cloakSway*.5,10.5,-1.5*sq,10.2);
  ctx.bezierCurveTo(-.5*sq,10,0,10,.5*sq,10);
  ctx.bezierCurveTo(1.5*sq,10,3*sq+cloakSway*.5,10.5,4*sq+cloakSway*.8,11);
  ctx.bezierCurveTo(5.5*sq+cloakSway*.7,10.5,6*sq+cloakSway*.5,9.5,6.5*sq+cloakSway*.3,8*st);
  ctx.bezierCurveTo(7*sq+cloakSway*.3,6*st,7.8*sq,3*st,7.5*sq,-1*st);
  ctx.bezierCurveTo(7*sq,-3*st,6.5*sq,-3.5*st,6*sq,-3.5*st);
  ctx.closePath();ctx.fill();

  // ── CLOAK front tail ──
  ctx.fillStyle="#141b34";
  ctx.beginPath();
  ctx.moveTo(1.5*sq,8.5*st);
  ctx.bezierCurveTo(2.5*sq+cloakSway*.3,10*st,3.5*sq+cloakSway*.5,11.5,3*sq+cloakSway*.8+tw*.8,14);
  ctx.bezierCurveTo(2.5*sq+cloakSway*.5,13.5,2*sq+cloakSway*.3,12.5,1.5*sq,11.5);
  ctx.quadraticCurveTo(.5*sq,10.5,0,9*st);
  ctx.closePath();ctx.fill();

  // ── CLOAK fold shadows (depth lines) ──
  ctx.fillStyle="#0e1428";ctx.globalAlpha=.45;
  ctx.beginPath();
  ctx.moveTo(-1,-2*st);
  ctx.bezierCurveTo(-1.5,2*st,-1.2,6*st,-.8,10);
  ctx.lineTo(.3,10);
  ctx.bezierCurveTo(.2,6*st,.3,2*st,0,-2*st);
  ctx.closePath();ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4.5*sq,-1*st);
  ctx.bezierCurveTo(-5*sq,2*st,-4.5*sq,6*st,-4*sq,9.5);
  ctx.lineTo(-3.2*sq,9.5);
  ctx.bezierCurveTo(-3.5*sq,6*st,-3.8*sq,2*st,-3.2*sq,-1*st);
  ctx.closePath();ctx.fill();
  ctx.beginPath();
  ctx.moveTo(3*sq,-1*st);
  ctx.bezierCurveTo(3.5*sq,2*st,3.2*sq,6*st,3*sq,9.5);
  ctx.lineTo(4*sq,9.5);
  ctx.bezierCurveTo(4.2*sq,6*st,4.5*sq,2*st,4*sq,-1*st);
  ctx.closePath();ctx.fill();
  ctx.globalAlpha=1;

  // ── CLOAK mid-tone fold ──
  ctx.fillStyle=C.cloakM;ctx.globalAlpha=.5;
  ctx.beginPath();
  ctx.moveTo(-5*sq,-2*st);
  ctx.bezierCurveTo(-5.5*sq,1*st,-5*sq,5*st,-3.5*sq,8.5);
  ctx.lineTo(-.5,8.5);
  ctx.bezierCurveTo(-.3,4*st,0,1*st,1.5*sq,-2*st);
  ctx.closePath();ctx.fill();
  ctx.globalAlpha=1;

  // ── CLOAK edge highlight ──
  ctx.strokeStyle=C.cloakHL;ctx.lineWidth=.6;ctx.globalAlpha=.5;
  ctx.beginPath();
  ctx.moveTo(-6*sq,-3.5*st);
  ctx.bezierCurveTo(-7.5*sq,-1*st,-7.8*sq,3*st,-7*sq,6*st);
  ctx.bezierCurveTo(-6.5*sq,8*st,-6*sq,9.5,-5.5*sq-cloakSway,10.5);
  ctx.stroke();
  ctx.globalAlpha=1;

  // ── CLOAK collar (double ring) ──
  ctx.fillStyle=C.cloakHL;
  ctx.beginPath();ctx.ellipse(0,-3.5*st,6*sq,2,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=C.cloakM;
  ctx.beginPath();ctx.ellipse(0,-3.8*st,5*sq,1.4,0,0,Math.PI*2);ctx.fill();

  // ── LEGS ──
  if(state==="run"){
    const lp=frame*Math.PI;
    const l1=Math.sin(lp)*2.5,l2=-Math.sin(lp)*2.5;
    ctx.fillStyle="#080c18";
    ctx.beginPath();ctx.moveTo(-2,9);ctx.quadraticCurveTo(-2+l2*.35,10.5,-2+l2*.5,11.5);ctx.lineTo(-1+l2*.5,11.5);ctx.quadraticCurveTo(-1+l2*.35,10.5,0,9);ctx.closePath();ctx.fill();
    ctx.fillStyle=C.cloak;
    ctx.beginPath();ctx.moveTo(0,9);ctx.quadraticCurveTo(l1*.35,10.5,l1*.5,11.5);ctx.lineTo(1+l1*.5,11.5);ctx.quadraticCurveTo(1+l1*.35,10.5,2,9);ctx.closePath();ctx.fill();
    ctx.fillStyle=C.shadow;
    ctx.beginPath();ctx.ellipse(-1.5+l2*.5,11.5,1.3,.6,0,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.ellipse(.5+l1*.5,11.5,1.3,.6,0,0,Math.PI*2);ctx.fill();
  } else if(state!=="dash"){
    ctx.fillStyle=C.shadow;
    ctx.beginPath();ctx.ellipse(-1.5,10.3,1.4,.65,-.08,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.ellipse(1.5,10.3,1.4,.65,.08,0,Math.PI*2);ctx.fill();
  }

  // ── HEAD/MASK ──
  const hy=-8.5*st+bob;

  // neck shadow
  ctx.fillStyle=C.shadow;ctx.globalAlpha=.5;
  ctx.beginPath();ctx.ellipse(0,hy+6,5*sq,2,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // ── HORNS — wide, sweeping from head sides, defining the silhouette ──
  // Horns attach at the SIDES of the head and curve UP and OUTWARD
  ctx.fillStyle=C.horn;
  // left horn — thick base at head side, curves up and outward
  ctx.beginPath();
  ctx.moveTo(-5,hy-4);                                     // base at head edge
  ctx.bezierCurveTo(-6.5,hy-6,-7.5,hy-9,-8,hy-12);       // sweeps outward
  ctx.bezierCurveTo(-8.3,hy-14,-7.5,hy-15.5,-6.5,hy-16); // curves to tip
  ctx.lineTo(-6,hy-15.5);                                   // inner tip
  ctx.bezierCurveTo(-6.5,hy-14.5,-6.8,hy-13,-6.5,hy-11); // inner edge
  ctx.bezierCurveTo(-6,hy-9,-5,hy-6.5,-4,hy-4.5);        // back to head
  ctx.closePath();ctx.fill();
  // right horn
  ctx.beginPath();
  ctx.moveTo(5,hy-4);
  ctx.bezierCurveTo(6.5,hy-6,7.5,hy-9,8,hy-12);
  ctx.bezierCurveTo(8.3,hy-14,7.5,hy-15.5,6.5,hy-16);
  ctx.lineTo(6,hy-15.5);
  ctx.bezierCurveTo(6.5,hy-14.5,6.8,hy-13,6.5,hy-11);
  ctx.bezierCurveTo(6,hy-9,5,hy-6.5,4,hy-4.5);
  ctx.closePath();ctx.fill();

  // horn shading — inner face darker
  ctx.fillStyle=C.hornD;ctx.globalAlpha=.5;
  ctx.beginPath();
  ctx.moveTo(-4.2,hy-4.5);
  ctx.bezierCurveTo(-5.2,hy-7,-6,hy-10,-6.3,hy-12.5);
  ctx.bezierCurveTo(-6.5,hy-14,-6.2,hy-15,-6,hy-15.5);
  ctx.lineTo(-5.5,hy-14);
  ctx.bezierCurveTo(-5,hy-11.5,-4.5,hy-8.5,-4,hy-6);
  ctx.closePath();ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4.2,hy-4.5);
  ctx.bezierCurveTo(5.2,hy-7,6,hy-10,6.3,hy-12.5);
  ctx.bezierCurveTo(6.5,hy-14,6.2,hy-15,6,hy-15.5);
  ctx.lineTo(5.5,hy-14);
  ctx.bezierCurveTo(5,hy-11.5,4.5,hy-8.5,4,hy-6);
  ctx.closePath();ctx.fill();
  ctx.globalAlpha=1;

  // horn outer edge highlight
  ctx.strokeStyle="#c0c8e0";ctx.lineWidth=.5;ctx.globalAlpha=.3;
  ctx.beginPath();
  ctx.moveTo(-5,hy-4);ctx.bezierCurveTo(-6.5,hy-6,-7.5,hy-9,-8,hy-12);
  ctx.bezierCurveTo(-8.3,hy-14,-7.5,hy-15.5,-6.5,hy-16);ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(5,hy-4);ctx.bezierCurveTo(6.5,hy-6,7.5,hy-9,8,hy-12);
  ctx.bezierCurveTo(8.3,hy-14,7.5,hy-15.5,6.5,hy-16);ctx.stroke();
  ctx.globalAlpha=1;

  // mask — angular shield, widest where horns attach, narrows to chin
  ctx.fillStyle=C.mask;
  ctx.beginPath();
  ctx.moveTo(0,hy-6);                                       // top center
  ctx.bezierCurveTo(-3,hy-6.5,-5.5,hy-5.5,-6.5,hy-3.5);  // upper left widens
  ctx.bezierCurveTo(-7,hy-2,-6.8,hy,-6.2,hy+1);            // left cheek
  ctx.bezierCurveTo(-5.5,hy+2.5,-4,hy+4,-2.5,hy+5);       // lower left
  ctx.quadraticCurveTo(0,hy+5.8,0,hy+5.5);                 // chin point
  ctx.quadraticCurveTo(0,hy+5.8,2.5,hy+5);                 // right chin
  ctx.bezierCurveTo(4,hy+4,5.5,hy+2.5,6.2,hy+1);          // lower right
  ctx.bezierCurveTo(6.8,hy,7,hy-2,6.5,hy-3.5);            // right cheek
  ctx.bezierCurveTo(5.5,hy-5.5,3,hy-6.5,0,hy-6);          // upper right
  ctx.closePath();ctx.fill();

  // mask bottom shadow
  const mg=ctx.createLinearGradient(0,hy,0,hy+5.5);
  mg.addColorStop(0,"rgba(136,144,168,0)");
  mg.addColorStop(.3,"rgba(120,128,152,.12)");
  mg.addColorStop(1,"rgba(90,96,120,.4)");
  ctx.fillStyle=mg;
  ctx.beginPath();
  ctx.moveTo(-6.2,hy);
  ctx.bezierCurveTo(-5.5,hy+2.5,-4,hy+4,-2.5,hy+5);
  ctx.quadraticCurveTo(0,hy+5.8,2.5,hy+5);
  ctx.bezierCurveTo(4,hy+4,5.5,hy+2.5,6.2,hy);
  ctx.quadraticCurveTo(3,hy+1.5,0,hy+1);
  ctx.quadraticCurveTo(-3,hy+1.5,-6.2,hy);
  ctx.fill();

  // mask top specular
  ctx.fillStyle="#e8ecf8";ctx.globalAlpha=.25;
  ctx.beginPath();
  ctx.moveTo(0,hy-5.8);
  ctx.bezierCurveTo(-3,hy-5.5,-4.5,hy-4,-4,hy-2.5);
  ctx.quadraticCurveTo(0,hy-3,4,hy-2.5);
  ctx.bezierCurveTo(4.5,hy-4,3,hy-5.5,0,hy-5.8);
  ctx.fill();ctx.globalAlpha=1;

  // mask edge highlight
  ctx.strokeStyle="#eef0f8";ctx.lineWidth=.4;ctx.globalAlpha=.2;
  ctx.beginPath();
  ctx.moveTo(-2,hy-6);
  ctx.bezierCurveTo(-5,hy-5.5,-6.5,hy-3.5,-7,hy-2);
  ctx.stroke();ctx.globalAlpha=1;

  // ── EYES — deep void sockets, the character's soul ──
  const eg=.7+Math.sin(t*.1)*.15;

  // eye shapes — large angular voids
  ctx.fillStyle="#020408";
  // left eye — angular, wider at outer edge
  ctx.beginPath();
  ctx.moveTo(-4.8,hy-1);
  ctx.bezierCurveTo(-5,hy-2.5,-4,hy-3.5,-2.5,hy-3);
  ctx.bezierCurveTo(-1.2,hy-2.5,-1,hy-.8,-1.5,hy+.3);
  ctx.bezierCurveTo(-2.5,hy+1.2,-4.2,hy+.5,-4.8,hy-1);
  ctx.fill();
  // right eye
  ctx.beginPath();
  ctx.moveTo(4.8,hy-1);
  ctx.bezierCurveTo(5,hy-2.5,4,hy-3.5,2.5,hy-3);
  ctx.bezierCurveTo(1.2,hy-2.5,1,hy-.8,1.5,hy+.3);
  ctx.bezierCurveTo(2.5,hy+1.2,4.2,hy+.5,4.8,hy-1);
  ctx.fill();

  // very subtle soul shimmer deep within (not bright — just a hint of life)
  ctx.fillStyle=C.soul;ctx.globalAlpha=eg*.2;
  ctx.beginPath();ctx.ellipse(-3,hy-.8,1.2,.9,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(3,hy-.8,1.2,.9,0,0,Math.PI*2);ctx.fill();
  // faint core
  ctx.fillStyle=C.white;ctx.globalAlpha=eg*.15;
  ctx.beginPath();ctx.arc(-3,hy-1,.4,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(3,hy-1,.4,0,Math.PI*2);ctx.fill();
  // ambient glow (very subtle)
  ctx.globalAlpha=eg*.06;ctx.fillStyle=C.soul;
  ctx.beginPath();ctx.ellipse(-3,hy-1,4,3,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(3,hy-1,4,3,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // ── SOUL EMBLEM ──
  ctx.fillStyle=C.byndr;ctx.globalAlpha=.4+Math.sin(t*.06)*.15;
  ctx.beginPath();
  ctx.moveTo(0,-.5);ctx.lineTo(2,1.5);ctx.lineTo(0,4);ctx.lineTo(-2,1.5);ctx.closePath();ctx.fill();
  ctx.globalAlpha=1;

  // ── NAIL ──
  if(state==="attack"){
    const prog=frame;
    const na=-Math.PI*.35+prog*Math.PI*.9;
    const nl=18;
    const nx=5+Math.cos(na)*2,ny=-1+Math.sin(na)*2;
    ctx.save();ctx.translate(nx,ny);ctx.rotate(na);
    // blade body
    ctx.fillStyle=C.nail;
    ctx.beginPath();
    ctx.moveTo(0,-1.8);ctx.bezierCurveTo(nl*.3,-1.5,nl*.7,-1,nl,0);
    ctx.bezierCurveTo(nl*.7,1,nl*.3,1.5,0,1.8);ctx.closePath();ctx.fill();
    // blade edge highlight
    ctx.fillStyle=C.nailHL;
    ctx.beginPath();
    ctx.moveTo(2,-1.4);ctx.bezierCurveTo(nl*.3,-1,nl*.7,-.6,nl,0);
    ctx.lineTo(nl*.5,0);ctx.bezierCurveTo(nl*.3,-.3,4,-.8,2,-.5);ctx.closePath();ctx.fill();
    // soul line
    ctx.strokeStyle=C.soul;ctx.globalAlpha=.4;ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(4,0);ctx.lineTo(nl-1,0);ctx.stroke();ctx.globalAlpha=1;
    // guard — ornate cross-guard
    ctx.fillStyle=C.nailD;
    ctx.beginPath();ctx.moveTo(-1,-3);ctx.lineTo(1,-3);ctx.lineTo(1.5,3);ctx.lineTo(-1.5,3);ctx.closePath();ctx.fill();
    ctx.fillStyle=C.nail;
    ctx.beginPath();ctx.moveTo(-.3,-2.5);ctx.lineTo(.3,-2.5);ctx.lineTo(.8,2.5);ctx.lineTo(-.8,2.5);ctx.closePath();ctx.fill();
    ctx.restore();
    // slash arcs
    ctx.strokeStyle=C.soul;ctx.globalAlpha=.45*(1-prog);ctx.lineWidth=2.5;
    ctx.beginPath();ctx.arc(5,-1,15,-Math.PI*.3+prog*Math.PI*.5,-Math.PI*.3+prog*Math.PI*.9);ctx.stroke();
    ctx.globalAlpha=.12*(1-prog);ctx.lineWidth=5;
    ctx.beginPath();ctx.arc(5,-1,18,-Math.PI*.35+prog*Math.PI*.4,-Math.PI*.35+prog*Math.PI*.85);ctx.stroke();
    ctx.globalAlpha=1;
  }

  // ── DASH ──
  if(state==="dash"){
    ctx.fillStyle=C.soul;ctx.globalAlpha=.1;
    ctx.beginPath();ctx.ellipse(0,0,12,6,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=C.soul;ctx.globalAlpha=.3;ctx.lineWidth=1;
    ctx.beginPath();ctx.ellipse(0,0,9,4.5,0,0,Math.PI*2);ctx.stroke();
    ctx.globalAlpha=1;
  }

  ctx.restore();
  addBloom(cx+(dir<0?3:-3),cy-8.5*S,1.2,C.soul);
}

// ═══════════════════════════════════════════════════════════════
//  ENEMIES — Hallownest-quality insectoid designs
// ═══════════════════════════════════════════════════════════════

function drawHuskArt(cx,cy,dir,frame,t,hurtTimer){
  ctx.save();ctx.translate(cx,cy);
  if(dir<0)ctx.scale(-1,1);ctx.scale(S,S);

  if(hurtTimer>10){ctx.globalAlpha=.5;ctx.fillStyle=C.white;ctx.beginPath();ctx.ellipse(0,0,10,12,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}

  const bob2=Math.sin(t*.06+1)*.5;
  ctx.translate(0,bob2);

  // shadow
  ctx.fillStyle="rgba(4,6,16,.35)";
  ctx.beginPath();ctx.ellipse(0,10,8,2.5,0,0,Math.PI*2);ctx.fill();

  // ── LEGS — jointed insect legs with segments ──
  const lp=frame*Math.PI*2;
  const legCol="#06080e";
  // back legs (further away, darker)
  ctx.strokeStyle="#040608";ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(-4,5);ctx.lineTo(-6+Math.sin(lp+.5),7.5);ctx.lineTo(-7.5+Math.sin(lp+.5)*.7,10);ctx.stroke();
  ctx.beginPath();ctx.moveTo(4,5);ctx.lineTo(6-Math.sin(lp+.5),7.5);ctx.lineTo(7.5-Math.sin(lp+.5)*.7,10);ctx.stroke();
  // mid legs
  ctx.strokeStyle=legCol;ctx.lineWidth=1.2;
  ctx.beginPath();ctx.moveTo(-3.5,6);ctx.lineTo(-5.5+Math.sin(lp),8);ctx.lineTo(-6.5+Math.sin(lp)*.8,10.5);ctx.stroke();
  ctx.beginPath();ctx.moveTo(3.5,6);ctx.lineTo(5.5-Math.sin(lp),8);ctx.lineTo(6.5-Math.sin(lp)*.8,10.5);ctx.stroke();
  // front legs
  ctx.strokeStyle="#08091a";ctx.lineWidth=1.4;
  ctx.beginPath();ctx.moveTo(-3,6.5);ctx.lineTo(-4.5+Math.sin(lp+1),8.5);ctx.lineTo(-5+Math.sin(lp+1)*.6,10.5);ctx.stroke();
  ctx.beginPath();ctx.moveTo(3,6.5);ctx.lineTo(4.5-Math.sin(lp+1),8.5);ctx.lineTo(5-Math.sin(lp+1)*.6,10.5);ctx.stroke();
  // leg tips (claws)
  ctx.fillStyle="#040608";
  for(let i=0;i<3;i++){
    const lx=-7.5+i*1+Math.sin(lp+i*.5)*(i===0?.7:i===1?.8:.6);
    ctx.beginPath();ctx.arc(lx,10+i*.25,.6,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(-lx,10+i*.25,.6,0,Math.PI*2);ctx.fill();
  }

  // ── ABDOMEN — lower armored segment ──
  ctx.fillStyle="#06080e";
  ctx.beginPath();
  ctx.moveTo(-5.5,2);
  ctx.bezierCurveTo(-6.5,4,-6,7,-4.5,8.5);
  ctx.quadraticCurveTo(-2,9.5,0,9.5);
  ctx.quadraticCurveTo(2,9.5,4.5,8.5);
  ctx.bezierCurveTo(6,7,6.5,4,5.5,2);
  ctx.closePath();ctx.fill();
  // abdomen segments
  ctx.strokeStyle="#0a0e18";ctx.lineWidth=.6;
  ctx.beginPath();ctx.moveTo(-5,4);ctx.quadraticCurveTo(0,3.5,5,4);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-4.5,6);ctx.quadraticCurveTo(0,5.5,4.5,6);ctx.stroke();

  // ── THORAX — upper body/main carapace ──
  ctx.fillStyle=C.shadow;
  ctx.beginPath();
  ctx.moveTo(0,-10);
  ctx.bezierCurveTo(-4,-10,-8,-8,-8.5,-5);
  ctx.bezierCurveTo(-9,-2,-8,2,-5.5,4);
  ctx.lineTo(5.5,4);
  ctx.bezierCurveTo(8,2,9,-2,8.5,-5);
  ctx.bezierCurveTo(8,-8,4,-10,0,-10);
  ctx.closePath();ctx.fill();

  // carapace highlight
  ctx.fillStyle="#08091a";ctx.globalAlpha=.6;
  ctx.beginPath();
  ctx.moveTo(0,-9.5);
  ctx.bezierCurveTo(-3,-9.5,-6,-8,-6.5,-5.5);
  ctx.bezierCurveTo(-6.5,-3,0,-4,0,-4);
  ctx.bezierCurveTo(0,-4,6.5,-3,6.5,-5.5);
  ctx.bezierCurveTo(6,-8,3,-9.5,0,-9.5);
  ctx.closePath();ctx.fill();
  ctx.globalAlpha=1;

  // shell ridges (3 arching lines)
  ctx.strokeStyle="#101428";ctx.lineWidth=.7;
  ctx.beginPath();ctx.moveTo(-6,-4);ctx.quadraticCurveTo(0,-6,6,-4);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-5.5,-1.5);ctx.quadraticCurveTo(0,-3,5.5,-1.5);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-5,1);ctx.quadraticCurveTo(0,0,5,1);ctx.stroke();

  // crack damage on shell
  ctx.strokeStyle="#181c30";ctx.lineWidth=.4;ctx.globalAlpha=.6;
  ctx.beginPath();ctx.moveTo(-3,-7);ctx.lineTo(-4,-5.5);ctx.lineTo(-3.5,-4);ctx.stroke();
  ctx.beginPath();ctx.moveTo(2,-6);ctx.lineTo(2.5,-4.5);ctx.stroke();
  ctx.globalAlpha=1;

  // ── FACE PLATE — dark visor area ──
  ctx.fillStyle="#06081a";
  ctx.beginPath();
  ctx.moveTo(0,-9);
  ctx.bezierCurveTo(-5,-8.5,-5.5,-4,-4,-1);
  ctx.bezierCurveTo(-3,0,-1.5,.5,0,.5);
  ctx.bezierCurveTo(1.5,.5,3,0,4,-1);
  ctx.bezierCurveTo(5.5,-4,5,-8.5,0,-9);
  ctx.closePath();ctx.fill();

  // face plate edge line
  ctx.strokeStyle="#0a0e20";ctx.lineWidth=.5;
  ctx.beginPath();
  ctx.moveTo(-4,-1);ctx.bezierCurveTo(-5,-4,-5,-8,0,-9);
  ctx.bezierCurveTo(5,-8,5,-4,4,-1);ctx.stroke();

  // ── EYES — burning infection glow ──
  const ef=.75+Math.sin(t*.15)*.15;
  // outer glow
  ctx.globalAlpha=ef*.12;ctx.fillStyle=C.flame;
  ctx.beginPath();ctx.ellipse(-2.5,-4,4,3,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(2.5,-4,4,3,0,0,Math.PI*2);ctx.fill();
  // eye shape — angular slits
  ctx.globalAlpha=ef;ctx.fillStyle=C.flame;
  ctx.beginPath();
  ctx.moveTo(-4,-4.5);ctx.bezierCurveTo(-3.5,-5.5,-1.5,-5,-1,-4);
  ctx.bezierCurveTo(-1,-3,-2.5,-2.5,-3.5,-3);
  ctx.bezierCurveTo(-4,-3.5,-4.2,-4,-4,-4.5);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4,-4.5);ctx.bezierCurveTo(3.5,-5.5,1.5,-5,1,-4);
  ctx.bezierCurveTo(1,-3,2.5,-2.5,3.5,-3);
  ctx.bezierCurveTo(4,-3.5,4.2,-4,4,-4.5);
  ctx.fill();
  // bright core
  ctx.fillStyle=C.amber;ctx.globalAlpha=ef*.9;
  ctx.beginPath();ctx.arc(-2.5,-4,.7,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(2.5,-4,.7,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // ── MANDIBLES — sharp pincers ──
  ctx.fillStyle="#0a0c18";
  // left mandible
  ctx.beginPath();
  ctx.moveTo(-2.5,.5);ctx.bezierCurveTo(-3,1.5,-3.5,2.5,-2.5,3.5);
  ctx.bezierCurveTo(-2,3,-1.5,2,-1.5,1);ctx.closePath();ctx.fill();
  // right mandible
  ctx.beginPath();
  ctx.moveTo(2.5,.5);ctx.bezierCurveTo(3,1.5,3.5,2.5,2.5,3.5);
  ctx.bezierCurveTo(2,3,1.5,2,1.5,1);ctx.closePath();ctx.fill();
  // mandible tips
  ctx.fillStyle="#141828";
  ctx.beginPath();ctx.arc(-2.5,3.5,.5,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(2.5,3.5,.5,0,Math.PI*2);ctx.fill();

  // ── ANTENNAE — segmented, twitching ──
  const aw=Math.sin(t*.08);
  ctx.strokeStyle="#141c30";ctx.lineWidth=.6;
  ctx.beginPath();
  ctx.moveTo(-2.5,-9);
  ctx.bezierCurveTo(-3,-11+aw*.5,-4,-13+aw,-3.5,-15+aw*.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(2.5,-9);
  ctx.bezierCurveTo(3,-11-aw*.5,4,-13-aw,3.5,-15-aw*.7);
  ctx.stroke();
  // antennae tips (small dots)
  ctx.fillStyle="#181c30";
  ctx.beginPath();ctx.arc(-3.5,-15+aw*.7,.5,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(3.5,-15-aw*.7,.5,0,Math.PI*2);ctx.fill();

  // infection drip (orange ooze from shell cracks)
  ctx.fillStyle=C.flame;ctx.globalAlpha=.25;
  const drip=Math.sin(t*.04)*.5;
  ctx.beginPath();ctx.moveTo(-3.5,-4.5);ctx.quadraticCurveTo(-3.8,-2,-3,-1+drip);
  ctx.lineTo(-3.2,-1+drip);ctx.quadraticCurveTo(-3.5,-2.5,-3.3,-4.5);ctx.closePath();ctx.fill();
  ctx.globalAlpha=1;

  ctx.restore();
  addBloom(cx+(dir<0?2.5:-2.5)*S,cy-4*S,.8,C.flame);
}

function drawWraithArt(cx,cy,dir,frame,t,hurtTimer){
  ctx.save();ctx.translate(cx,cy);ctx.scale(S,S);

  if(hurtTimer>10){ctx.globalAlpha=.5;ctx.fillStyle=C.white;ctx.beginPath();ctx.ellipse(0,0,10,10,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}

  const fl=Math.sin(t*.04)*2;
  ctx.translate(0,fl);

  // ── WISPY TRAIL — fading afterimages ──
  for(let i=1;i<=6;i++){
    ctx.globalAlpha=.04*(7-i)/6;ctx.fillStyle=C.byndr;
    ctx.beginPath();ctx.ellipse(-i*dir*1.8,i*2.8,7-i*.8,6-i*.8,0,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;

  // ── TENDRILS — flowing spectral limbs ──
  ctx.lineWidth=1;
  for(let i=0;i<5;i++){
    const a=i*Math.PI*.28-Math.PI*.45;
    const phase=t*.04+i*1.3;
    ctx.strokeStyle=C.byndr;ctx.globalAlpha=.25-i*.03;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a)*4,Math.sin(a)*3+4);
    ctx.bezierCurveTo(
      Math.cos(a)*6+Math.sin(phase)*2.5,Math.sin(a)*6+7,
      Math.cos(a)*5+Math.sin(phase*.7)*3.5,Math.sin(a)*7+10,
      Math.cos(a)*4+Math.sin(phase*.5)*4.5,14
    );
    ctx.stroke();
    // tendril tip glow
    ctx.fillStyle=C.byndr;ctx.globalAlpha=.08;
    const tx=Math.cos(a)*4+Math.sin(phase*.5)*4.5;
    ctx.beginPath();ctx.arc(tx,14,1.5,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;

  // ── BODY — ethereal radial form ──
  const grad=ctx.createRadialGradient(0,-.5,0,0,-.5,9);
  grad.addColorStop(0,"#e0c0ff");
  grad.addColorStop(.15,"#d0a0ff");
  grad.addColorStop(.35,C.byndr);
  grad.addColorStop(.6,"#6030a0");
  grad.addColorStop(.85,"rgba(80,30,120,.2)");
  grad.addColorStop(1,"rgba(80,30,120,0)");
  ctx.fillStyle=grad;
  ctx.beginPath();ctx.ellipse(0,-.5,8,7,0,0,Math.PI*2);ctx.fill();

  // inner luminous core
  const cg=ctx.createRadialGradient(0,-1,0,0,-1,4.5);
  cg.addColorStop(0,"#f0e8ff");
  cg.addColorStop(.4,"#d8b8f8");
  cg.addColorStop(1,"rgba(192,132,252,.3)");
  ctx.fillStyle=cg;
  ctx.beginPath();ctx.ellipse(0,-1,4,3.5,0,0,Math.PI*2);ctx.fill();

  // ── MASK-FACE — Dreamer-style porcelain mask ──
  ctx.fillStyle="#ede4f8";
  ctx.beginPath();
  ctx.moveTo(0,-5);
  ctx.bezierCurveTo(-2,-4.8,-3.5,-3.5,-3.5,-1.5);
  ctx.bezierCurveTo(-3.5,0,-2.5,1.5,-1.5,2);
  ctx.quadraticCurveTo(0,2.5,0,2.3);
  ctx.quadraticCurveTo(0,2.5,1.5,2);
  ctx.bezierCurveTo(2.5,1.5,3.5,0,3.5,-1.5);
  ctx.bezierCurveTo(3.5,-3.5,2,-4.8,0,-5);
  ctx.closePath();ctx.fill();

  // mask shadow gradient
  const ms=ctx.createLinearGradient(0,-1,0,2.3);
  ms.addColorStop(0,"rgba(160,140,180,0)");
  ms.addColorStop(1,"rgba(140,120,160,.35)");
  ctx.fillStyle=ms;
  ctx.beginPath();
  ctx.moveTo(-3.5,-1);ctx.bezierCurveTo(-3.5,0,-2.5,1.5,-1.5,2);
  ctx.quadraticCurveTo(0,2.5,1.5,2);ctx.bezierCurveTo(2.5,1.5,3.5,0,3.5,-1);
  ctx.quadraticCurveTo(2,0,0,-.5);ctx.quadraticCurveTo(-2,0,-3.5,-1);
  ctx.fill();

  // mask sigil — thin decorative line
  ctx.strokeStyle="#c8b8e0";ctx.lineWidth=.3;ctx.globalAlpha=.4;
  ctx.beginPath();ctx.moveTo(0,-4);ctx.lineTo(0,-2.5);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-1,-3);ctx.quadraticCurveTo(0,-3.5,1,-3);ctx.stroke();
  ctx.globalAlpha=1;

  // ── EYES — hollow voids with white soul-light ──
  ctx.fillStyle=C.shadow;
  ctx.beginPath();
  ctx.moveTo(-2.5,-2);ctx.bezierCurveTo(-2.8,-2.8,-1.5,-3,-1,-2.2);
  ctx.bezierCurveTo(-.7,-1.5,-1.5,-.8,-2.2,-1);ctx.bezierCurveTo(-2.6,-1.2,-2.5,-1.5,-2.5,-2);ctx.fill();
  ctx.beginPath();
  ctx.moveTo(2.5,-2);ctx.bezierCurveTo(2.8,-2.8,1.5,-3,1,-2.2);
  ctx.bezierCurveTo(.7,-1.5,1.5,-.8,2.2,-1);ctx.bezierCurveTo(2.6,-1.2,2.5,-1.5,2.5,-2);ctx.fill();
  // white soul light
  ctx.fillStyle=C.white;ctx.globalAlpha=.9;
  ctx.beginPath();ctx.arc(-1.7,-1.8,.7,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(1.7,-1.8,.7,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;
  // eye glow
  ctx.globalAlpha=.15;ctx.fillStyle="#e0d0ff";
  ctx.beginPath();ctx.ellipse(-1.7,-1.8,3,2,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(1.7,-1.8,3,2,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // orbiting soul particles
  for(let i=0;i<4;i++){
    const pa=t*.02+i*Math.PI*.5;
    const pr=6+Math.sin(t*.03+i)*.8;
    ctx.fillStyle=C.byndr;ctx.globalAlpha=.2;
    ctx.beginPath();ctx.arc(Math.cos(pa)*pr,Math.sin(pa)*pr*.7,.8,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;

  ctx.restore();
  addBloom(cx,cy,1.3,C.byndr);
}

function drawBossArt(cx,cy,dir,frame,t,hurtTimer,hp,maxHp){
  ctx.save();ctx.translate(cx,cy);
  if(dir<0)ctx.scale(-1,1);
  ctx.scale(S*1.2,S*1.2);

  if(hurtTimer>10){ctx.globalAlpha=.4;ctx.fillStyle=C.white;ctx.beginPath();ctx.ellipse(0,0,16,18,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}

  const pulse=Math.sin(t*.05)*.5;
  const breathe=Math.sin(t*.03)*.3;

  // ── AURA — menacing heat distortion ──
  ctx.globalAlpha=.04;ctx.fillStyle=C.flame;
  ctx.beginPath();ctx.ellipse(0,-2,24+pulse,26+pulse,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=.025;
  ctx.beginPath();ctx.ellipse(0,-2,28+pulse*1.5,30+pulse*1.5,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // ── WINGS/CAPE — tattered membrane ──
  const wf=Math.sin(t*.04)*.8;
  // left wing
  ctx.fillStyle="#06080f";ctx.globalAlpha=.55;
  ctx.beginPath();
  ctx.moveTo(-6,-8);
  ctx.bezierCurveTo(-12,-6,-16,-2,-18+wf,4);
  ctx.bezierCurveTo(-19+wf,8,-17+wf,12,-14+wf,15);
  ctx.bezierCurveTo(-13,14,-11,12,-10,10);
  ctx.bezierCurveTo(-9,7,-8,4,-7,1);
  ctx.quadraticCurveTo(-7,-3,-6,-5);
  ctx.closePath();ctx.fill();
  // right wing
  ctx.beginPath();
  ctx.moveTo(6,-8);
  ctx.bezierCurveTo(12,-6,16,-2,18-wf,4);
  ctx.bezierCurveTo(19-wf,8,17-wf,12,14-wf,15);
  ctx.bezierCurveTo(13,14,11,12,10,10);
  ctx.bezierCurveTo(9,7,8,4,7,1);
  ctx.quadraticCurveTo(7,-3,6,-5);
  ctx.closePath();ctx.fill();
  // wing membrane veins
  ctx.strokeStyle="#0a0e18";ctx.lineWidth=.4;ctx.globalAlpha=.3;
  ctx.beginPath();ctx.moveTo(-8,-4);ctx.bezierCurveTo(-12,0,-15,6,-14+wf,13);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-7,-2);ctx.bezierCurveTo(-11,2,-14,7,-13+wf,12);ctx.stroke();
  ctx.beginPath();ctx.moveTo(8,-4);ctx.bezierCurveTo(12,0,15,6,14-wf,13);ctx.stroke();
  ctx.beginPath();ctx.moveTo(7,-2);ctx.bezierCurveTo(11,2,14,7,13-wf,12);ctx.stroke();
  ctx.globalAlpha=1;

  // ── BODY — massive armored thorax ──
  // outer shell
  ctx.fillStyle=C.shadow;
  ctx.beginPath();
  ctx.moveTo(0,-16);
  ctx.bezierCurveTo(-6,-16,-11,-13,-12,-8);
  ctx.bezierCurveTo(-13,-3,-11,4,-6,10);
  ctx.bezierCurveTo(-4,12,-2,13,0,13);
  ctx.bezierCurveTo(2,13,4,12,6,10);
  ctx.bezierCurveTo(11,4,13,-3,12,-8);
  ctx.bezierCurveTo(11,-13,6,-16,0,-16);
  ctx.closePath();ctx.fill();

  // inner body layer
  ctx.fillStyle="#08091a";
  ctx.beginPath();
  ctx.moveTo(0,-14);
  ctx.bezierCurveTo(-5,-14,-9,-11,-9.5,-7);
  ctx.bezierCurveTo(-10,-2,-8.5,3,-5,8);
  ctx.bezierCurveTo(-3,10,0,11,0,11);
  ctx.bezierCurveTo(0,11,3,10,5,8);
  ctx.bezierCurveTo(8.5,3,10,-2,9.5,-7);
  ctx.bezierCurveTo(9,-11,5,-14,0,-14);
  ctx.closePath();ctx.fill();

  // armor plate ridges (ornate)
  ctx.strokeStyle="#141828";ctx.lineWidth=.9;
  ctx.beginPath();ctx.moveTo(-9,-7);ctx.quadraticCurveTo(0,-9.5,9,-7);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-8,-3);ctx.quadraticCurveTo(0,-5,8,-3);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-7,1);ctx.quadraticCurveTo(0,-.5,7,1);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-5.5,5);ctx.quadraticCurveTo(0,4,5.5,5);ctx.stroke();
  // vertical center line
  ctx.lineWidth=.5;
  ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(0,10);ctx.stroke();
  // shoulder plates
  ctx.fillStyle="#0a0c18";
  ctx.beginPath();ctx.moveTo(-8,-8);ctx.bezierCurveTo(-11,-7,-12,-5,-10,-3);ctx.bezierCurveTo(-9,-2,-8,-3,-8,-5);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(8,-8);ctx.bezierCurveTo(11,-7,12,-5,10,-3);ctx.bezierCurveTo(9,-2,8,-3,8,-5);ctx.closePath();ctx.fill();

  // ── HORNS — massive curved crown ──
  ctx.fillStyle="#2a1a0a";
  // left main horn
  ctx.beginPath();
  ctx.moveTo(-3.5,-14);
  ctx.bezierCurveTo(-5,-17,-6.5,-20,-8,-23);
  ctx.bezierCurveTo(-8.5,-24.5,-8,-26,-7,-27);
  ctx.lineTo(-6.5,-26.5);
  ctx.bezierCurveTo(-7,-25,-7,-23.5,-6.5,-22);
  ctx.bezierCurveTo(-5.5,-19,-4.5,-16.5,-3,-14);
  ctx.closePath();ctx.fill();
  // right main horn
  ctx.beginPath();
  ctx.moveTo(3.5,-14);
  ctx.bezierCurveTo(5,-17,6.5,-20,8,-23);
  ctx.bezierCurveTo(8.5,-24.5,8,-26,7,-27);
  ctx.lineTo(6.5,-26.5);
  ctx.bezierCurveTo(7,-25,7,-23.5,6.5,-22);
  ctx.bezierCurveTo(5.5,-19,4.5,-16.5,3,-14);
  ctx.closePath();ctx.fill();
  // secondary smaller horns (outer)
  ctx.beginPath();
  ctx.moveTo(-5,-13);ctx.bezierCurveTo(-7,-16,-9,-19,-10,-21);
  ctx.lineTo(-9,-20.5);ctx.bezierCurveTo(-8,-18,-6.5,-15.5,-5,-13.5);ctx.closePath();ctx.fill();
  ctx.beginPath();
  ctx.moveTo(5,-13);ctx.bezierCurveTo(7,-16,9,-19,10,-21);
  ctx.lineTo(9,-20.5);ctx.bezierCurveTo(8,-18,6.5,-15.5,5,-13.5);ctx.closePath();ctx.fill();

  // horn glow tips
  ctx.fillStyle=C.flame;ctx.globalAlpha=.75;
  ctx.beginPath();ctx.arc(-7,-27,2.2,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(7,-27,2.2,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=.4;
  ctx.beginPath();ctx.arc(-10,-21,1.5,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(10,-21,1.5,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // ── FACE — dark visor with burning features ──
  ctx.fillStyle="#05071a";
  ctx.beginPath();
  ctx.moveTo(0,-14.5);
  ctx.bezierCurveTo(-6,-14,-7,-9,-6.5,-5);
  ctx.bezierCurveTo(-6,-3,-4,-1.5,-2,-.5);
  ctx.quadraticCurveTo(0,0,2,-.5);
  ctx.bezierCurveTo(4,-1.5,6,-3,6.5,-5);
  ctx.bezierCurveTo(7,-9,6,-14,0,-14.5);
  ctx.closePath();ctx.fill();

  // face plate edge
  ctx.strokeStyle="#0a0e28";ctx.lineWidth=.6;
  ctx.beginPath();
  ctx.moveTo(-5.5,-3);ctx.bezierCurveTo(-7,-6,-6.5,-12,0,-14);
  ctx.bezierCurveTo(6.5,-12,7,-6,5.5,-3);ctx.stroke();

  // ── EYES — large burning orbs ──
  const eg=.85+Math.sin(t*.12)*.1;
  // outer glow
  ctx.globalAlpha=eg*.12;ctx.fillStyle=C.flame;
  ctx.beginPath();ctx.ellipse(-3.5,-7,5,3.5,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(3.5,-7,5,3.5,0,0,Math.PI*2);ctx.fill();
  // eye shape
  ctx.globalAlpha=eg;ctx.fillStyle=C.flame;
  ctx.beginPath();
  ctx.moveTo(-5.5,-7.5);ctx.bezierCurveTo(-5,-9,-3,-9.5,-1.5,-8);
  ctx.bezierCurveTo(-1,-7,-2,-5.5,-3.5,-5.5);
  ctx.bezierCurveTo(-4.5,-5.5,-5.5,-6,-5.5,-7.5);ctx.fill();
  ctx.beginPath();
  ctx.moveTo(5.5,-7.5);ctx.bezierCurveTo(5,-9,3,-9.5,1.5,-8);
  ctx.bezierCurveTo(1,-7,2,-5.5,3.5,-5.5);
  ctx.bezierCurveTo(4.5,-5.5,5.5,-6,5.5,-7.5);ctx.fill();
  // bright cores
  ctx.fillStyle=C.amber;ctx.globalAlpha=eg*.9;
  ctx.beginPath();ctx.arc(-3.5,-7,.9,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(3.5,-7,.9,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // ── MOUTH — jagged maw with dripping flame ──
  ctx.fillStyle=C.flame;ctx.globalAlpha=.5;
  ctx.beginPath();
  ctx.moveTo(-4,-2);
  for(let i=-3;i<=3;i++){
    const spike=(Math.abs(i)%2===0)?2.5:0;
    ctx.lineTo(i*1.2,-2+spike+Math.sin(t*.1+i)*.3);
  }
  ctx.lineTo(4,-2);
  ctx.closePath();ctx.fill();
  ctx.globalAlpha=1;

  // ── ARMS — massive clawed limbs ──
  ctx.strokeStyle="#08091a";ctx.lineWidth=3.5;
  const armSwing=Math.sin(t*.04)*2;
  ctx.beginPath();ctx.moveTo(-10,-2);
  ctx.bezierCurveTo(-14+armSwing,2,-15+armSwing,7,-13+armSwing,11);ctx.stroke();
  ctx.beginPath();ctx.moveTo(10,-2);
  ctx.bezierCurveTo(14-armSwing,2,15-armSwing,7,13-armSwing,11);ctx.stroke();
  // claws (3 per hand)
  ctx.strokeStyle="#1a0808";ctx.lineWidth=1.2;
  ctx.beginPath();ctx.moveTo(-13+armSwing,11);ctx.lineTo(-15+armSwing,13.5);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-13+armSwing,11);ctx.lineTo(-13+armSwing,13.5);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-13+armSwing,11);ctx.lineTo(-11+armSwing,13);ctx.stroke();
  ctx.beginPath();ctx.moveTo(13-armSwing,11);ctx.lineTo(15-armSwing,13.5);ctx.stroke();
  ctx.beginPath();ctx.moveTo(13-armSwing,11);ctx.lineTo(13-armSwing,13.5);ctx.stroke();
  ctx.beginPath();ctx.moveTo(13-armSwing,11);ctx.lineTo(11-armSwing,13);ctx.stroke();

  // burning sigil on chest
  ctx.fillStyle=C.flame;ctx.globalAlpha=.3+Math.sin(t*.07)*.1;
  ctx.beginPath();
  ctx.moveTo(0,-5);ctx.lineTo(2.5,-2);ctx.lineTo(0,1);ctx.lineTo(-2.5,-2);ctx.closePath();ctx.fill();
  ctx.strokeStyle=C.amber;ctx.lineWidth=.5;ctx.globalAlpha=.4;
  ctx.beginPath();
  ctx.moveTo(0,-5);ctx.lineTo(2.5,-2);ctx.lineTo(0,1);ctx.lineTo(-2.5,-2);ctx.closePath();ctx.stroke();
  ctx.globalAlpha=1;

  ctx.restore();

  addBloom(cx,cy-6*S*1.2,1.8,C.flame);
  addBloom(cx-7*dir*S*1.2,cy-27*S*1.2,.7,C.flame);
  addBloom(cx+7*dir*S*1.2,cy-27*S*1.2,.7,C.flame);
}

// ═══════════════════════════════════════════════════════════════
//  ORGANIC TERRAIN (Hollow Knight style — no visible tile grid)
// ═══════════════════════════════════════════════════════════════

function tileRng(tx,ty){return rngS(tx*7919+ty*104729+31);}

// pre-computed surface heightmap per column for organic edge
let surfaceOffsets = null;
function buildSurfaceOffsets(){
  surfaceOffsets = new Float32Array(LEVEL_W);
  const rr = rngS(42);
  for(let x=0;x<LEVEL_W;x++){
    surfaceOffsets[x] = (rr()-.5)*3 + Math.sin(x*.3)*1.5 + Math.sin(x*.7)*.8;
  }
}

function drawTerrain(t){
  const sx=Math.floor(cam.x/TILE)-2, ex=Math.ceil((cam.x+W)/TILE)+2;
  const sy=Math.floor(cam.y/TILE)-1, ey=Math.ceil((cam.y+H)/TILE)+1;

  // pass 1: fill solid tiles as dark mass
  for(let y=Math.max(0,sy);y<Math.min(LEVEL_H,ey);y++){
    for(let x=Math.max(0,sx);x<Math.min(LEVEL_W,ex);x++){
      const tv=tiles[y]?.[x];
      if(tv===1){
        const px=x*TILE-Math.round(cam.x), py=y*TILE-Math.round(cam.y);
        const above=y>0&&tiles[y-1]?.[x]===1;
        ctx.fillStyle=above?C.cave2:C.stone;
        ctx.fillRect(px,py,TILE+1,TILE+1);
        // subtle texture
        const r=tileRng(x,y);
        for(let i=0;i<2;i++){
          ctx.fillStyle=r()>.5?"#0a0e1e":"#0c1222";
          ctx.fillRect(px+r()*14,py+r()*14,r()*4+1,1);
        }
      }
    }
  }

  // pass 2: organic surface curves along top edges
  for(let y=Math.max(0,sy);y<Math.min(LEVEL_H,ey);y++){
    let runStart=-1;
    for(let x=Math.max(0,sx);x<=Math.min(LEVEL_W,ex);x++){
      const solid=x<LEVEL_W&&tiles[y]?.[x]===1;
      const aboveSolid=y>0&&x<LEVEL_W&&tiles[y-1]?.[x]===1;
      const isTop=solid&&!aboveSolid;

      if(isTop&&runStart<0){runStart=x;}
      if((!isTop||x>=ex)&&runStart>=0){
        drawOrganicSurface(runStart,x,y,t);
        runStart=-1;
      }
    }
    if(runStart>=0)drawOrganicSurface(runStart,Math.min(LEVEL_W,ex),y,t);
  }

  // pass 3: draw platforms
  for(let y=Math.max(0,sy);y<Math.min(LEVEL_H,ey);y++){
    for(let x=Math.max(0,sx);x<Math.min(LEVEL_W,ex);x++){
      if(tiles[y]?.[x]===2)drawPlatform(x,y);
      if(tiles[y]?.[x]===3)drawSpike(x,y);
    }
  }

  // pass 4: underside details (stalactite drips from bottom edges)
  for(let y=Math.max(0,sy);y<Math.min(LEVEL_H,ey);y++){
    for(let x=Math.max(0,sx);x<Math.min(LEVEL_W,ex);x++){
      if(tiles[y]?.[x]===1){
        const below=y<LEVEL_H-1&&tiles[y+1]?.[x]===1;
        if(!below){
          const r=tileRng(x,y+100);
          if(r()>.5){
            const px=x*TILE-Math.round(cam.x)+r()*12+2;
            const py=(y+1)*TILE-Math.round(cam.y);
            const dh=r()*8+3;
            ctx.fillStyle=C.stone;
            ctx.beginPath();
            ctx.moveTo(px-2,py);ctx.quadraticCurveTo(px,py+dh,px,py+dh+2);
            ctx.quadraticCurveTo(px,py+dh,px+2,py);
            ctx.fill();
          }
        }
        // wall roots on side edges
        const leftAir=x>0&&!tiles[y]?.[x-1];
        if(leftAir&&tileRng(x,y+200)()>.7){
          const px=x*TILE-Math.round(cam.x);
          const py=y*TILE-Math.round(cam.y)+tileRng(x,y+200)()*8;
          ctx.strokeStyle=C.mossD;ctx.lineWidth=1.2;ctx.globalAlpha=.5;
          ctx.beginPath();
          ctx.moveTo(px,py);
          ctx.quadraticCurveTo(px-6,py+2,px-8+Math.sin(y)*2,py+8);
          ctx.stroke();ctx.globalAlpha=1;
        }
      }
    }
  }
}

function drawOrganicSurface(startX,endX,y,t){
  const camX=Math.round(cam.x), camY=Math.round(cam.y);
  const baseY=y*TILE-camY;

  // draw smooth organic surface curve across the run
  ctx.fillStyle=C.stoneHL;
  ctx.beginPath();

  // left edge — curved lip
  const lx=startX*TILE-camX;
  ctx.moveTo(lx-2,baseY+4);
  ctx.quadraticCurveTo(lx-1,baseY+1,lx+2,baseY+surfOff(startX));

  // top surface — undulating curve across all tiles in run
  for(let x=startX;x<endX;x++){
    const px=x*TILE-camX;
    const off=surfOff(x);
    const off2=surfOff(x+1);
    ctx.quadraticCurveTo(px+TILE/2,baseY+off-1,px+TILE,baseY+off2);
  }

  // right edge — curved lip
  const rx=endX*TILE-camX;
  ctx.quadraticCurveTo(rx+1,baseY+1,rx+2,baseY+4);
  ctx.lineTo(rx+2,baseY+5);
  ctx.lineTo(lx-2,baseY+5);
  ctx.closePath();
  ctx.fill();

  // slightly darker surface body below highlight
  ctx.fillStyle=C.stoneL;
  ctx.beginPath();
  ctx.moveTo(lx-1,baseY+2);
  for(let x=startX;x<endX;x++){
    const px=x*TILE-camX;
    ctx.quadraticCurveTo(px+TILE/2,baseY+surfOff(x)+1,px+TILE,baseY+surfOff(x+1)+1.5);
  }
  ctx.lineTo(rx+1,baseY+5);
  ctx.lineTo(lx-1,baseY+5);
  ctx.closePath();
  ctx.fill();

  // moss/lichen along surface
  for(let x=startX;x<endX;x++){
    const r=tileRng(x,y);
    if(r()>.35){
      const px=x*TILE-camX;
      const off=surfOff(x);
      ctx.fillStyle=C.moss;
      ctx.globalAlpha=.6;
      const mw=r()*10+4, mx=r()*(TILE-mw);
      ctx.beginPath();
      ctx.ellipse(px+mx+mw/2,baseY+off,mw/2,1.5,0,0,Math.PI*2);
      ctx.fill();
      ctx.globalAlpha=1;

      // grass/plant blades
      ctx.strokeStyle=C.mossL;ctx.lineWidth=.7;
      const nBlades=Math.floor(r()*3)+1;
      for(let g=0;g<nBlades;g++){
        const gx=px+mx+g*(mw/nBlades)+r()*3;
        const gh=r()*5+3;
        const sway=Math.sin(t*.025+x+g)*(1+r());
        ctx.globalAlpha=.45;
        ctx.beginPath();
        ctx.moveTo(gx,baseY+off-1);
        ctx.quadraticCurveTo(gx+sway,baseY+off-1-gh*.6,gx+sway*1.5,baseY+off-1-gh);
        ctx.stroke();
        ctx.globalAlpha=1;
      }
    }
  }

  // small rocks/pebbles along edge
  for(let x=startX;x<endX;x++){
    const r=tileRng(x,y+500);
    if(r()>.7){
      const px=x*TILE-camX+r()*12;
      const off=surfOff(x);
      ctx.fillStyle=C.stoneL;
      ctx.beginPath();
      ctx.ellipse(px,baseY+off+1,r()*2+1,.8,r()*1,0,Math.PI*2);
      ctx.fill();
    }
  }
}

function surfOff(x){
  if(!surfaceOffsets||x<0||x>=LEVEL_W)return 0;
  return surfaceOffsets[x];
}

function drawPlatform(tx,ty){
  const px=tx*TILE-Math.round(cam.x), py=ty*TILE-Math.round(cam.y);
  const r=tileRng(tx,ty);
  const leftHas=tx>0&&tiles[ty]?.[tx-1]===2;
  const rightHas=tx<LEVEL_W-1&&tiles[ty]?.[tx+1]===2;

  // main platform body — stone slab
  ctx.fillStyle=C.stoneL;
  ctx.beginPath();
  const lCurve=leftHas?0:3;
  const rCurve=rightHas?0:3;
  ctx.moveTo(px-1+lCurve,py+2);
  ctx.quadraticCurveTo(px+TILE/2,py-1+surfOff(tx)*.3,px+TILE+1-rCurve,py+2);
  ctx.lineTo(px+TILE+1,py+5);
  ctx.lineTo(px-1,py+5);
  ctx.closePath();
  ctx.fill();

  // top highlight
  ctx.fillStyle=C.stoneHL;
  ctx.beginPath();
  ctx.moveTo(px+lCurve,py+1);
  ctx.quadraticCurveTo(px+TILE/2,py-1+surfOff(tx)*.2,px+TILE-rCurve,py+1);
  ctx.lineTo(px+TILE,py+2.5);
  ctx.lineTo(px,py+2.5);
  ctx.closePath();
  ctx.fill();

  // bottom shadow drip
  if(!leftHas){
    ctx.fillStyle=C.stone;
    ctx.beginPath();ctx.moveTo(px-1,py+2);ctx.quadraticCurveTo(px-2,py+4,px,py+6);ctx.lineTo(px+1,py+5);ctx.closePath();ctx.fill();
  }

  // moss
  if(r()>.4){
    ctx.fillStyle=C.moss;ctx.globalAlpha=.5;
    ctx.beginPath();ctx.ellipse(px+r()*8+4,py,r()*4+2,1,0,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=1;
  }
}

function drawSpike(tx,ty){
  const px=tx*TILE-Math.round(cam.x), py=ty*TILE-Math.round(cam.y);
  const r=tileRng(tx,ty);

  for(let si=0;si<3;si++){
    const sx2=px+1+si*5+r()*.5;
    const bw=3+r()*1.5;
    const h=7+r()*3;
    // dark base
    ctx.fillStyle="#6a1818";
    ctx.beginPath();
    ctx.moveTo(sx2,py+TILE);
    ctx.quadraticCurveTo(sx2+bw*.3,py+TILE-h*.7,sx2+bw*.5,py+TILE-h);
    ctx.quadraticCurveTo(sx2+bw*.7,py+TILE-h*.7,sx2+bw,py+TILE);
    ctx.fill();
    // crimson highlight
    ctx.fillStyle=C.crimson;ctx.globalAlpha=.5;
    ctx.beginPath();
    ctx.moveTo(sx2+bw*.35,py+TILE);
    ctx.lineTo(sx2+bw*.5,py+TILE-h+2);
    ctx.lineTo(sx2+bw*.55,py+TILE);
    ctx.fill();
    // tip glow
    ctx.globalAlpha=.15;
    ctx.beginPath();ctx.arc(sx2+bw*.5,py+TILE-h,3,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=1;
  }
}

// ── parallax backgrounds (Hollow Knight cave depth) ─────────
function drawBackground(t){
  const grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,"#030508");
  grad.addColorStop(.3,"#060a14");
  grad.addColorStop(.6,C.cave1);
  grad.addColorStop(1,C.cave2);
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,W,H);

  // layer 0: very distant — massive cave walls (barely visible)
  const p0=-(cam.x*.015)%900;
  for(let i=-1;i<6;i++){
    const bx=p0+i*180;
    // giant cave wall silhouette
    ctx.fillStyle="#050810";
    ctx.beginPath();
    ctx.moveTo(bx,0);
    ctx.bezierCurveTo(bx+20,30,bx+40,H*.6,bx+60,H);
    ctx.lineTo(bx+80,H);
    ctx.bezierCurveTo(bx+70,H*.4,bx+90,20,bx+120,0);
    ctx.closePath();
    ctx.fill();
    // stalactites
    drawStalactite(bx+30,0,18,55+Math.sin(i*3)*20,"#060910");
    drawStalactite(bx+100,0,22,75+Math.sin(i*2+1)*25,"#050810");
    drawStalactite(bx+150,0,14,40+Math.sin(i*5)*12,"#060910");
    drawStalactite(bx+60,H,16,40+Math.sin(i*4)*12,"#060910");
    drawStalactite(bx+130,H,20,60+Math.sin(i*3+2)*18,"#050810");
  }

  // layer 1: mid — ancient pillars, arches, ruins
  const p1=-(cam.x*.05)%700;
  for(let i=-1;i<6;i++){
    const bx=p1+i*160;
    ctx.fillStyle="#090d1c";
    // thick pillars with capitals
    const ph=65+Math.sin(i*2.7)*20;
    ctx.fillRect(bx+8,H-ph,14,ph);
    // capital (top)
    ctx.fillRect(bx+5,H-ph,20,4);
    ctx.fillRect(bx+6,H-ph-2,18,2);
    // base
    ctx.fillRect(bx+5,H-6,20,6);
    // arch between pillars
    if(i%2===0){
      ctx.beginPath();
      ctx.moveTo(bx+14,H-ph);
      ctx.quadraticCurveTo(bx+80,H-ph-30,bx+146,H-ph);
      ctx.lineWidth=5;ctx.strokeStyle="#090d1c";ctx.stroke();
      // arch detail
      ctx.lineWidth=2;ctx.strokeStyle="#0a0f20";
      ctx.beginPath();
      ctx.moveTo(bx+20,H-ph+2);
      ctx.quadraticCurveTo(bx+80,H-ph-22,bx+140,H-ph+2);
      ctx.stroke();
    }
    // stalactites
    drawStalactite(bx+50,0,12,35+Math.sin(i*4)*10,"#090d1c");
    drawStalactite(bx+110,0,10,25+Math.sin(i*5+1)*10,"#090d1c");
  }

  // layer 2: near background — detailed structures
  const p2=-(cam.x*.1)%550;
  for(let i=-1;i<5;i++){
    const bx=p2+i*150;
    // root/vine cluster hanging down
    ctx.strokeStyle=C.mossD;ctx.lineWidth=2;ctx.globalAlpha=.3;
    for(let v=0;v<3;v++){
      const vx=bx+20+v*40;
      ctx.beginPath();
      ctx.moveTo(vx,0);
      ctx.bezierCurveTo(vx+Math.sin(v*3)*10,30,vx-Math.sin(v*2)*8,60,vx+Math.sin(v)*5,80+v*10);
      ctx.stroke();
    }
    ctx.globalAlpha=1;

    // background mushrooms
    drawBgMushroom(bx+20,H-28,9,C.soul,.18);
    drawBgMushroom(bx+40,H-20,6,C.teal,.12);
    drawBgMushroom(bx+100,H-32,11,C.byndr,.15);
    // crystal formations
    if(i%2===1){
      drawBgCrystal(bx+65,H-22,7,20,C.byndr,.18);
      drawBgCrystal(bx+72,H-16,5,14,C.soul,.12);
    }
    // broken wall/ruin piece
    if(i%3===0){
      ctx.fillStyle="#0a0e1c";
      ctx.fillRect(bx+80,H-18,8,18);
      ctx.fillRect(bx+78,H-20,12,3);
      // crumbled top
      ctx.beginPath();
      ctx.moveTo(bx+78,H-20);ctx.lineTo(bx+82,H-24);ctx.lineTo(bx+86,H-21);ctx.lineTo(bx+90,H-20);
      ctx.fill();
    }
  }
}

function drawStalactite(x,baseY,w,h,color){
  const down=baseY===0;
  ctx.fillStyle=color;
  ctx.beginPath();
  if(down){
    ctx.moveTo(x-w/2,0);
    ctx.bezierCurveTo(x-w*.35,h*.3,x-w*.15,h*.6,x,h);
    ctx.bezierCurveTo(x+w*.15,h*.6,x+w*.35,h*.3,x+w/2,0);
  } else {
    ctx.moveTo(x-w/2,baseY);
    ctx.bezierCurveTo(x-w*.35,baseY-h*.3,x-w*.15,baseY-h*.6,x,baseY-h);
    ctx.bezierCurveTo(x+w*.15,baseY-h*.6,x+w*.35,baseY-h*.3,x+w/2,baseY);
  }
  ctx.fill();
}

function drawBgMushroom(x,y,r,color,alpha){
  ctx.globalAlpha=alpha*.25;ctx.fillStyle=color;
  ctx.beginPath();ctx.arc(x,y-r,r*2.5,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=alpha;
  ctx.fillStyle="#0a0e1c";
  ctx.beginPath();ctx.moveTo(x-1.5,y);ctx.quadraticCurveTo(x-2,y-r*.5,x,y-r);
  ctx.quadraticCurveTo(x+2,y-r*.5,x+1.5,y);ctx.fill();
  ctx.fillStyle=color;
  ctx.beginPath();ctx.ellipse(x,y-r,r,r*.45,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;
}

function drawBgCrystal(x,y,w,h,color,alpha){
  ctx.globalAlpha=alpha;ctx.fillStyle=color;
  ctx.beginPath();
  ctx.moveTo(x-w/2,y);ctx.lineTo(x-w*.15,y-h);ctx.lineTo(x+w*.15,y-h);ctx.lineTo(x+w/2,y);ctx.fill();
  ctx.globalAlpha=alpha*.4;
  ctx.beginPath();
  ctx.moveTo(x-w*.15,y-h);ctx.lineTo(x,y-h*1.12);ctx.lineTo(x+w*.15,y-h);ctx.fill();
  ctx.globalAlpha=1;
}

// ── decorations ─────────────────────────────────────────────
function drawDecorations(t){
  const sx=Math.floor(cam.x/TILE)-2, ex=Math.ceil((cam.x+W)/TILE)+2;
  for(let x=sx;x<ex;x++){
    if(x<0||x>=LEVEL_W)continue;
    const r=tileRng(x,0);

    // mushrooms
    if((x*7+13)%9===0){
      const gy=findGround(x);if(gy<0)continue;
      const px2=x*TILE-Math.round(cam.x)+8, py=gy*TILE-Math.round(cam.y)+surfOff(x);
      const color=[C.soul,C.teal,C.byndr][(x*3)%3];
      const mh=6+r()*7, mr=3.5+r()*3.5;
      const pulse=Math.sin(t*.04+x)*.12;

      // glow halo
      ctx.globalAlpha=.08+pulse*.04;ctx.fillStyle=color;
      ctx.beginPath();ctx.arc(px2,py-mh,mr*3.5,0,Math.PI*2);ctx.fill();

      // stem — organic curve
      ctx.globalAlpha=1;ctx.fillStyle=C.stone;
      ctx.beginPath();
      ctx.moveTo(px2-1.5,py);ctx.bezierCurveTo(px2-2,py-mh*.3,px2-1,py-mh*.7,px2-.8,py-mh);
      ctx.lineTo(px2+.8,py-mh);ctx.bezierCurveTo(px2+1,py-mh*.7,px2+2,py-mh*.3,px2+1.5,py);
      ctx.fill();

      // cap — smooth dome
      ctx.fillStyle=color;ctx.globalAlpha=.75;
      ctx.beginPath();ctx.ellipse(px2,py-mh,mr,mr*.5,0,Math.PI,Math.PI*2);ctx.fill();
      // cap underside
      ctx.fillStyle=color;ctx.globalAlpha=.3;
      ctx.beginPath();ctx.ellipse(px2,py-mh,mr*.9,mr*.2,0,0,Math.PI);ctx.fill();
      // speckles
      ctx.fillStyle=C.white;ctx.globalAlpha=.25;
      for(let d=0;d<3;d++){
        ctx.beginPath();ctx.arc(px2-mr*.3+d*mr*.3,py-mh-mr*.2,r()*.7+.3,0,Math.PI*2);ctx.fill();
      }
      ctx.globalAlpha=1;
      addBloom(px2+Math.round(cam.x),py+Math.round(cam.y)-mh,.35,color);
    }

    // crystals
    if((x*13+7)%15===0){
      const gy=findGround(x);if(gy<0)continue;
      const px2=x*TILE-Math.round(cam.x)+8, py=gy*TILE-Math.round(cam.y)+surfOff(x);
      const color=[C.byndr,C.soul][(x*5)%2];
      const ch=10+r()*10, cw=3.5+r()*2.5;

      ctx.globalAlpha=.06;ctx.fillStyle=color;
      ctx.beginPath();ctx.arc(px2,py-ch*.5,ch*.8,0,Math.PI*2);ctx.fill();

      ctx.globalAlpha=.65;ctx.fillStyle=color;
      ctx.beginPath();
      ctx.moveTo(px2-cw/2,py);ctx.lineTo(px2-cw*.12,py-ch);ctx.lineTo(px2+cw*.12,py-ch);ctx.lineTo(px2+cw/2,py);ctx.fill();
      ctx.fillStyle=C.white;ctx.globalAlpha=.3;
      ctx.beginPath();
      ctx.moveTo(px2-cw*.08,py-ch*.3);ctx.lineTo(px2,py-ch);ctx.lineTo(px2+cw*.08,py-ch*.3);ctx.fill();
      ctx.globalAlpha=1;
      // secondary shard
      ctx.globalAlpha=.4;ctx.fillStyle=color;
      ctx.beginPath();
      ctx.moveTo(px2+cw*.3,py);ctx.lineTo(px2+cw*.25,py-ch*.55);ctx.lineTo(px2+cw*.5,py-ch*.55);ctx.lineTo(px2+cw*.6,py);ctx.fill();
      ctx.globalAlpha=1;
      addBloom(px2+Math.round(cam.x),py+Math.round(cam.y)-ch*.5,.5,color);
    }

    // hanging vines
    if((x*11+3)%13===0){
      const cy2=findCeiling(x);if(cy2<0)continue;
      const px2=x*TILE-Math.round(cam.x)+r()*12+2;
      const py2=(cy2+1)*TILE-Math.round(cam.y);
      const vl=12+r()*25;
      ctx.strokeStyle=C.moss;ctx.lineWidth=1.2;ctx.globalAlpha=.4;
      ctx.beginPath();
      ctx.moveTo(px2,py2);
      ctx.bezierCurveTo(px2+Math.sin(t*.02+x)*3,py2+vl*.3,
                         px2-Math.sin(t*.025+x)*2,py2+vl*.6,
                         px2+Math.sin(t*.03+x)*2,py2+vl);
      ctx.stroke();
      // small leaf at end
      ctx.fillStyle=C.mossL;ctx.globalAlpha=.3;
      ctx.beginPath();ctx.ellipse(px2+Math.sin(t*.03+x)*2,py2+vl,2,1,0,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=1;
    }
  }
}

function findGround(tx){
  for(let y=0;y<LEVEL_H;y++){if(tiles[y]?.[tx]===1&&(y===0||!tiles[y-1]?.[tx]))return y;}return -1;
}
function findCeiling(tx){
  for(let y=LEVEL_H-1;y>=0;y--){if(tiles[y]?.[tx]===1&&(y===LEVEL_H-1||!tiles[y+1]?.[tx]))return y;}return -1;
}

// ── foreground roots & details (drawn OVER entities) ────────
function drawForeground(t){
  const p=-(cam.x*.18)%500;
  for(let i=-1;i<5;i++){
    const bx=p+i*140;
    // foreground root tendril
    ctx.strokeStyle=C.mossD;ctx.lineWidth=2.5;ctx.globalAlpha=.12;
    ctx.beginPath();
    ctx.moveTo(bx,H+5);
    ctx.bezierCurveTo(bx+10,H-20,bx+30,H-40+Math.sin(i)*10,bx+20,H-60);
    ctx.stroke();
    // secondary thinner root
    ctx.lineWidth=1.5;
    ctx.beginPath();
    ctx.moveTo(bx+50,H+5);
    ctx.bezierCurveTo(bx+45,H-15,bx+60,H-30,bx+55,H-45);
    ctx.stroke();
    ctx.globalAlpha=1;
  }
}

// ── fog layers ──────────────────────────────────────────────
function drawFog(t,layer){
  const speed=layer==="back"?.01:.015;
  const alpha=layer==="back"?.045:.035;
  const yBase=layer==="back"?H*.5:H*.62;

  for(let i=0;i<7;i++){
    const fx=((i*160-cam.x*speed*50+t*speed*25)%(W+300))-150;
    const fy=yBase+Math.sin(t*speed+i*2)*10-cam.y*.1;
    ctx.globalAlpha=alpha+Math.sin(t*.01+i)*.012;
    ctx.fillStyle=layer==="back"?C.soul:C.byndr;
    ctx.beginPath();
    ctx.ellipse(fx,fy,90+Math.sin(i)*25,12+Math.sin(i*2)*5,0,0,Math.PI*2);
    ctx.fill();
  }
  ctx.globalAlpha=1;
}

// ── light shafts ────────────────────────────────────────────
function drawLightShafts(t){
  for(let i=0;i<4;i++){
    const sx2=120+i*160-(cam.x*.25)%640;
    if(sx2<-100||sx2>W+100)continue;
    const tw=12+Math.sin(i*3)*4;
    const bw=45+Math.sin(i*5)*12;
    const grad=ctx.createLinearGradient(0,0,0,H);
    grad.addColorStop(0,"rgba(125,211,252,.025)");
    grad.addColorStop(.4,"rgba(125,211,252,.012)");
    grad.addColorStop(1,"rgba(125,211,252,0)");
    ctx.fillStyle=grad;
    ctx.beginPath();
    ctx.moveTo(sx2-tw/2,0);ctx.lineTo(sx2-bw/2,H);ctx.lineTo(sx2+bw/2,H);ctx.lineTo(sx2+tw/2,0);ctx.fill();
    for(let d=0;d<5;d++){
      const dx=sx2+Math.sin(t*.02+d*2+i)*18;
      const dy=(t*.25+d*55+i*35)%H;
      ctx.globalAlpha=.12+Math.sin(t*.04+d)*.08;ctx.fillStyle=C.soul;
      ctx.beginPath();ctx.arc(dx,dy,1.2,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
  }
}

// ── ambient particles ───────────────────────────────────────
const ambParts=[];
function initAmbient(){
  ambParts.length=0;
  for(let i=0;i<60;i++){
    ambParts.push({
      x:rng(0,LEVEL_W*TILE),y:rng(0,LEVEL_H*TILE),
      vx:rng(-.12,.12),vy:rng(-.08,.08),
      phase:rng(0,6.28),speed:rng(.01,.03),
      color:[C.soul,C.teal,C.byndr,C.amber][rngI(0,3)],
      size:rng(.8,2.2),bright:rng(.15,.55),type:i<40?"spore":"firefly",
    });
  }
}

function drawAmbient(t){
  for(const p of ambParts){
    p.x+=p.vx+Math.sin(t*p.speed+p.phase)*.08;
    p.y+=p.vy+Math.cos(t*p.speed*.7+p.phase)*.06;
    if(p.x<cam.x-40)p.x=cam.x+W+40;
    if(p.x>cam.x+W+40)p.x=cam.x-40;
    if(p.y<cam.y-40)p.y=cam.y+H+40;
    if(p.y>cam.y+H+40)p.y=cam.y-40;

    const sx2=p.x-cam.x, sy=p.y-cam.y;
    if(p.type==="firefly"){
      const a=(.3+Math.sin(t*.06+p.phase)*.5)*p.bright;
      ctx.globalAlpha=a*.12;ctx.fillStyle=p.color;
      ctx.beginPath();ctx.arc(sx2,sy,p.size+4,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=a;
      ctx.beginPath();ctx.arc(sx2,sy,p.size,0,Math.PI*2);ctx.fill();
      if(a>.3)addBloom(p.x,p.y,.25,p.color);
    } else {
      const a=(.2+Math.sin(t*.03+p.phase)*.12)*p.bright;
      ctx.globalAlpha=a;ctx.fillStyle=p.color;
      ctx.beginPath();ctx.arc(sx2,sy,p.size*.7,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.globalAlpha=1;
}

// ── bloom system ────────────────────────────────────────────
const bloomPoints=[];
function addBloom(wx,wy,intensity,color){
  bloomPoints.push({x:wx,y:wy,i:intensity,c:color});
}

function renderBloom(){
  if(bloomPoints.length===0)return;
  bloomCtx.clearRect(0,0,bloomCanvas.width,bloomCanvas.height);
  const sc=1/4, camX=cam.x+cam.shakeX, camY=cam.y+cam.shakeY;

  for(const bp of bloomPoints){
    const bx=(bp.x-camX)*sc, by=(bp.y-camY)*sc;
    if(bx<-12||bx>bloomCanvas.width+12||by<-12||by>bloomCanvas.height+12)continue;
    const r=7*bp.i*sc;
    bloomCtx.globalAlpha=bp.i*.4;bloomCtx.fillStyle=bp.c;
    bloomCtx.beginPath();bloomCtx.arc(bx,by,r,0,Math.PI*2);bloomCtx.fill();
    bloomCtx.globalAlpha=bp.i*.12;
    bloomCtx.beginPath();bloomCtx.arc(bx,by,r*3,0,Math.PI*2);bloomCtx.fill();
  }
  bloomCtx.globalAlpha=1;

  bloomFullCtx.clearRect(0,0,W,H);
  bloomFullCtx.drawImage(bloomCanvas,0,0,W,H);

  ctx.globalCompositeOperation="lighter";
  ctx.globalAlpha=.55;
  ctx.drawImage(bloomFull,0,0);
  ctx.globalAlpha=1;
  ctx.globalCompositeOperation="source-over";

  bloomPoints.length=0;
}

// ── particles ───────────────────────────────────────────────
const particles=[];
function emitP(x,y,n,color,speed=2,life=60,size=2){
  for(let i=0;i<n;i++){
    const a=rng(0,Math.PI*2);
    particles.push({x,y,vx:Math.cos(a)*rng(.3,speed),vy:Math.sin(a)*rng(.3,speed),life,maxLife:life,color,size:rng(.8,size)});
  }
}
function updateParticles(){
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];p.x+=p.vx;p.y+=p.vy;p.vy+=.02;p.vx*=.97;p.life--;
    if(p.life<=0)particles.splice(i,1);
  }
}
function drawParticles(){
  for(const p of particles){
    const a=p.life/p.maxLife;
    ctx.globalAlpha=a;ctx.fillStyle=p.color;
    const sx2=p.x-cam.x,sy=p.y-cam.y;
    ctx.beginPath();ctx.arc(sx2,sy,p.size*a,0,Math.PI*2);ctx.fill();
    if(a>.5)addBloom(p.x,p.y,.12*a,p.color);
  }
  ctx.globalAlpha=1;
}

// ── collectibles ────────────────────────────────────────────
function drawSoulFragment(fx,fy,t,bob){
  const sx2=fx-cam.x, sy=fy-cam.y+Math.sin(t*.06+bob)*3;
  const pulse=.6+Math.sin(t*.08+bob)*.2;

  ctx.globalAlpha=pulse*.1;ctx.fillStyle=C.soul;
  ctx.beginPath();ctx.arc(sx2,sy,12,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=pulse*.25;
  ctx.beginPath();ctx.arc(sx2,sy,6,0,Math.PI*2);ctx.fill();

  ctx.globalAlpha=pulse;
  const grad=ctx.createRadialGradient(sx2,sy,0,sx2,sy,5);
  grad.addColorStop(0,C.white);grad.addColorStop(.4,C.soul);grad.addColorStop(1,"rgba(125,211,252,0)");
  ctx.fillStyle=grad;ctx.beginPath();ctx.arc(sx2,sy,5,0,Math.PI*2);ctx.fill();

  ctx.globalAlpha=.9;ctx.fillStyle=C.soul;
  ctx.beginPath();
  ctx.moveTo(sx2,sy-4);ctx.lineTo(sx2+3,sy);ctx.lineTo(sx2,sy+4);ctx.lineTo(sx2-3,sy);ctx.closePath();ctx.fill();
  ctx.globalAlpha=1;
  addBloom(fx,fy,.6,C.soul);
}

// ── save bench ──────────────────────────────────────────────
function drawBench(bx,by,t){
  const sx2=bx-cam.x,sy=by-cam.y;
  const flicker=.5+Math.sin(t*.07)*0.15+Math.sin(t*.13)*.05;

  // lantern glow
  ctx.globalAlpha=flicker*.12;ctx.fillStyle=C.amber;
  ctx.beginPath();ctx.arc(sx2+18,sy-20,30,0,Math.PI*2);ctx.fill();

  // lantern post
  ctx.globalAlpha=1;ctx.fillStyle=C.stone;
  ctx.beginPath();ctx.moveTo(sx2+16,sy);ctx.lineTo(sx2+15.5,sy-18);ctx.lineTo(sx2+19.5,sy-18);ctx.lineTo(sx2+19,sy);ctx.fill();
  // lantern housing
  ctx.fillStyle=C.stoneL;
  ctx.beginPath();
  ctx.moveTo(sx2+13,sy-22);ctx.lineTo(sx2+15,sy-25);ctx.lineTo(sx2+20,sy-25);ctx.lineTo(sx2+22,sy-22);
  ctx.lineTo(sx2+22,sy-18);ctx.lineTo(sx2+13,sy-18);ctx.closePath();ctx.fill();
  // flame
  ctx.fillStyle=C.amber;ctx.globalAlpha=flicker;
  ctx.beginPath();
  ctx.moveTo(sx2+17.5,sy-19);
  ctx.bezierCurveTo(sx2+15,sy-22,sx2+16,sy-24,sx2+17.5,sy-25);
  ctx.bezierCurveTo(sx2+19,sy-24,sx2+20,sy-22,sx2+17.5,sy-19);
  ctx.fill();
  ctx.globalAlpha=1;

  // bench — curved stone
  ctx.fillStyle=C.stoneHL;
  ctx.beginPath();
  ctx.moveTo(sx2,sy-4);ctx.quadraticCurveTo(sx2+18,sy-7,sx2+36,sy-4);
  ctx.lineTo(sx2+34,sy-2);ctx.quadraticCurveTo(sx2+18,sy-4,sx2+2,sy-2);ctx.closePath();ctx.fill();
  ctx.fillStyle=C.stoneL;
  ctx.beginPath();
  ctx.moveTo(sx2+2,sy-2);ctx.quadraticCurveTo(sx2+18,sy-4,sx2+34,sy-2);
  ctx.lineTo(sx2+34,sy);ctx.lineTo(sx2+2,sy);ctx.closePath();ctx.fill();
  // legs — organic
  ctx.fillStyle=C.stone;
  ctx.beginPath();ctx.moveTo(sx2+4,sy);ctx.quadraticCurveTo(sx2+3,sy+3,sx2+5,sy+5);ctx.lineTo(sx2+7,sy+5);ctx.lineTo(sx2+6,sy);ctx.fill();
  ctx.beginPath();ctx.moveTo(sx2+30,sy);ctx.quadraticCurveTo(sx2+31,sy+3,sx2+29,sy+5);ctx.lineTo(sx2+31,sy+5);ctx.lineTo(sx2+32,sy);ctx.fill();

  addBloom(bx+18,by-22,.7,C.amber);
}

// ── HUD ─────────────────────────────────────────────────────
function drawHUD(t){
  for(let i=0;i<player.maxHp;i++){
    const hx=10+i*14,hy=8;
    ctx.strokeStyle=i<player.hp?C.soul:C.cave2;ctx.lineWidth=1.2;
    ctx.beginPath();
    ctx.moveTo(hx+5,hy);ctx.lineTo(hx+10,hy+5);ctx.lineTo(hx+5,hy+10);ctx.lineTo(hx,hy+5);ctx.closePath();ctx.stroke();
    if(i<player.hp){
      ctx.fillStyle=C.soul;ctx.fill();
      ctx.fillStyle="rgba(255,255,255,.3)";ctx.fillRect(hx+4,hy+2,2.5,2.5);
    }
  }
  const smx=10,smy=24,smw=50,smh=4;
  ctx.fillStyle=C.cave2;ctx.beginPath();ctx.roundRect(smx,smy,smw,smh,2);ctx.fill();
  if(player.soul>0){ctx.fillStyle=C.byndr;ctx.beginPath();ctx.roundRect(smx,smy,smw*(player.soul/player.maxSoul),smh,2);ctx.fill();}

  ctx.fillStyle=C.amber;ctx.font="bold 7px monospace";
  ctx.fillText(`SEQ ${player.sequence}`,10,40);
  ctx.fillStyle=C.soul;
  ctx.fillText(`${player.fragments}/3`,54,40);

  if(player.nearBench&&!player.dead){
    ctx.textAlign="center";ctx.fillStyle=C.amber;
    ctx.globalAlpha=.7+Math.sin(t*.06)*.2;ctx.font="7px monospace";
    ctx.fillText("[DOWN] SAVE",W/2,H-18);
    if(player.hp<player.maxHp&&player.soul>=30)ctx.fillText("[HOLD DOWN] HEAL",W/2,H-9);
    ctx.globalAlpha=1;ctx.textAlign="left";
  }
}

// ── post-processing ─────────────────────────────────────────
function postProcess(){
  const grad=ctx.createRadialGradient(W/2,H/2,W*.22,W/2,H/2,W*.62);
  grad.addColorStop(0,"rgba(0,0,0,0)");grad.addColorStop(1,"rgba(0,0,0,.55)");
  ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation="multiply";
  ctx.fillStyle="rgba(18,22,45,.08)";ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation="source-over";
}

// ═══════════════════════════════════════════════════════════════
//  LEVEL
// ═══════════════════════════════════════════════════════════════

const LEVEL_DATA=[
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

let LEVEL_W,LEVEL_H,tiles,entities,soulFragments,benches,spikes;

function loadLevel(){
  LEVEL_H=LEVEL_DATA.length; LEVEL_W=LEVEL_DATA[0].length;
  tiles=[];entities=[];soulFragments=[];benches=[];spikes=[];
  for(let y=0;y<LEVEL_H;y++){
    tiles[y]=[];
    for(let x=0;x<LEVEL_W;x++){
      const ch=LEVEL_DATA[y]?.[x]||'.';
      tiles[y][x]=ch==='#'?1:ch==='P'?2:ch==='S'?3:0;
      if(ch==='p'){player.x=x*TILE;player.y=y*TILE-16;player.spawnX=x*TILE;player.spawnY=y*TILE-16;}
      if(ch==='b')benches.push({x:x*TILE-4,y:y*TILE-4,w:40,h:10});
      if(ch==='h')entities.push(makeHusk(x*TILE,y*TILE-10));
      if(ch==='w')entities.push(makeWraith(x*TILE,(y-2)*TILE));
      if(ch==='f')soulFragments.push({x:x*TILE+8,y:y*TILE+8,collected:false,bob:rng(0,6.28)});
      if(ch==='S')spikes.push({x:x*TILE,y:y*TILE+8,w:TILE,h:8});
    }
  }
  buildSurfaceOffsets();
  initAmbient();
}

function isSolid(tx,ty){if(tx<0||tx>=LEVEL_W||ty>=LEVEL_H)return true;if(ty<0)return false;return tiles[ty]?.[tx]===1;}
function isPlatform(tx,ty){if(ty<0||ty>=LEVEL_H||tx<0||tx>=LEVEL_W)return false;return tiles[ty]?.[tx]===2;}

// ── camera ──────────────────────────────────────────────────
const cam={x:0,y:0,shake:0,shakeX:0,shakeY:0,
  adjX(){return this.shakeX;},adjY(){return this.shakeY;}};
function updateCam(){
  const lookAhead=player.dir*20;
  cam.x=lerp(cam.x,player.x-W/2+6+lookAhead,.06);
  cam.y=lerp(cam.y,player.y-H/2+8,.06);
  cam.x=clamp(cam.x,0,LEVEL_W*TILE-W);
  cam.y=clamp(cam.y,-40,LEVEL_H*TILE-H);
  if(cam.shake>0){cam.shakeX=rng(-cam.shake,cam.shake);cam.shakeY=rng(-cam.shake,cam.shake);cam.shake*=.85;if(cam.shake<.5)cam.shake=0;}
  else{cam.shakeX=0;cam.shakeY=0;}
}

// ── player ──────────────────────────────────────────────────
const player={
  x:0,y:0,vx:0,vy:0,w:10,h:14,
  dir:1,grounded:false,hp:5,maxHp:5,soul:0,maxSoul:100,
  state:"idle",frame:0,animTimer:0,
  attacking:false,atkTimer:0,atkDur:14,atkDir:1,
  dashing:false,dashTimer:0,dashCd:0,
  iframes:0,dead:false,deathTimer:0,
  coyoteTime:0,jumpBuffer:0,
  spawnX:0,spawnY:0,
  sequence:9,fragments:0,
  nearBench:false,healing:false,healTimer:0,
  wasGrounded:false,landTimer:0,
};

function resetPlayer(){
  player.x=player.spawnX;player.y=player.spawnY;player.vx=0;player.vy=0;
  player.hp=player.maxHp;player.dead=false;player.deathTimer=0;
  player.iframes=0;player.attacking=false;player.dashing=false;player.dashCd=0;player.state="idle";
}

function playerPhysics(){
  if(player.dead){player.deathTimer++;if(player.deathTimer>90){resetPlayer();entities.forEach(e=>{if(e.dead){e.dead=false;e.hp=e.maxHp;e.x=e.startX;e.y=e.startY;}});}return;}

  player.wasGrounded=player.grounded;

  if(player.dashing){
    player.dashTimer--;player.vx=player.dir*6;player.vy=0;
    if(player.dashTimer<=0){player.dashing=false;player.vx=player.dir*2;}
    emitP(player.x+5,player.y+7,1,C.soul,.8,12,1.5);
  } else {
    let mx=0;
    if(inp("left")){mx=-1;player.dir=-1;}
    if(inp("right")){mx=1;player.dir=1;}
    player.vx=mx*(player.grounded?2:1.6);
    player.vy+=GRAVITY;if(player.vy>MAX_FALL)player.vy=MAX_FALL;
  }

  if(player.grounded)player.coyoteTime=6;else player.coyoteTime--;
  if(inp("jump"))player.jumpBuffer=6;else player.jumpBuffer--;

  if(player.jumpBuffer>0&&player.coyoteTime>0&&!player.dashing){
    player.vy=-6.5;player.grounded=false;player.coyoteTime=0;player.jumpBuffer=0;sfx("jump");
    emitP(player.x+5,player.y+14,4,"#2a3358",1.5,15,1.5);
  }
  if(!keys.KeyZ&&!keys.Space&&player.vy<-2)player.vy=-2;

  if(inp("attack")&&!player.attacking&&!player.dashing){
    player.attacking=true;player.atkTimer=0;player.atkDir=player.dir;sfx("swing");
  }
  if(player.attacking){player.atkTimer++;if(player.atkTimer>=player.atkDur)player.attacking=false;}

  if(inp("dash")&&!player.dashing&&player.dashCd<=0){
    player.dashing=true;player.dashTimer=8;player.dashCd=30;player.iframes=10;sfx("dash");
    emitP(player.x+5,player.y+7,6,C.soul,1.5,20,2);
  }
  if(player.dashCd>0)player.dashCd--;

  player.nearBench=benches.some(b=>rectOverlap({x:player.x,y:player.y,w:player.w,h:player.h},b));
  if(player.nearBench&&inp("down")&&player.hp<player.maxHp&&player.soul>=30)player.healing=true;
  if(player.healing){
    player.healTimer++;
    if(player.healTimer>=40){player.hp=Math.min(player.hp+1,player.maxHp);player.soul-=30;player.healTimer=0;player.healing=false;sfx("heal");emitP(player.x+5,player.y+7,10,C.soul,2,30);}
    if(!inp("down")||!player.nearBench){player.healing=false;player.healTimer=0;}
  }

  player.grounded=false;
  player.x+=player.vx;
  let left=Math.floor(player.x/TILE),right=Math.floor((player.x+player.w-1)/TILE);
  let top2=Math.floor(player.y/TILE),bottom=Math.floor((player.y+player.h-1)/TILE);
  for(let ty=top2;ty<=bottom;ty++){
    if(isSolid(left,ty)&&player.vx<0){player.x=(left+1)*TILE;player.vx=0;}
    if(isSolid(right,ty)&&player.vx>0){player.x=right*TILE-player.w;player.vx=0;}
  }

  player.y+=player.vy;
  let left2=Math.floor(player.x/TILE),right2=Math.floor((player.x+player.w-1)/TILE);
  let top3=Math.floor(player.y/TILE),bottom2=Math.floor((player.y+player.h-1)/TILE);
  for(let tx=left2;tx<=right2;tx++){
    if(player.vy<0&&isSolid(tx,top3)){player.y=(top3+1)*TILE;player.vy=0;}
    if(player.vy>=0){
      if(isSolid(tx,bottom2)){player.y=bottom2*TILE-player.h;player.vy=0;player.grounded=true;}
      const prevB=Math.floor((player.y+player.h-1-player.vy)/TILE);
      if(isPlatform(tx,bottom2)&&prevB<bottom2&&player.vy>=0){player.y=bottom2*TILE-player.h;player.vy=0;player.grounded=true;}
    }
  }

  if(player.grounded&&!player.wasGrounded&&player.vy>=0){
    player.landTimer=6;sfx("land");emitP(player.x+5,player.y+14,5,"#2a3358",1,10,1.5);
  }
  if(player.landTimer>0)player.landTimer--;

  if(player.iframes<=0){for(const sp of spikes){if(rectOverlap({x:player.x,y:player.y,w:player.w,h:player.h},sp))hurtPlayer(2);}}
  if(player.iframes>0)player.iframes--;

  for(const f of soulFragments){
    if(!f.collected&&Math.abs(player.x+5-f.x)<14&&Math.abs(player.y+7-f.y)<14){
      f.collected=true;player.fragments++;player.soul=Math.min(player.soul+15,player.maxSoul);
      sfx("collect");emitP(f.x,f.y,10,C.soul,2,30);
      if(player.fragments>=3&&player.sequence>5){player.sequence--;player.fragments=0;cam.shake=6;emitP(player.x+5,player.y+7,20,C.amber,3,45);sfx("save");}
    }
  }

  if(player.nearBench&&inp("down")){player.spawnX=player.x;player.spawnY=player.y;}

  if(player.dashing)player.state="dash";
  else if(player.attacking)player.state="attack";
  else if(player.landTimer>3)player.state="land";
  else if(!player.grounded&&player.vy<0)player.state="jump";
  else if(!player.grounded)player.state="fall";
  else if(Math.abs(player.vx)>.1)player.state="run";
  else player.state="idle";

  player.animTimer++;
  if(player.state==="run"){player.frame=(player.animTimer%20)/20*Math.PI*2;}
  else if(player.state==="attack"){player.frame=player.atkTimer/player.atkDur;}
  else{player.frame=player.animTimer;}

  if(player.y>LEVEL_H*TILE+50)killPlayer();
}

function hurtPlayer(dmg){
  if(player.iframes>0||player.dead)return;
  player.hp-=dmg;player.iframes=45;player.soul=Math.min(player.soul+10,player.maxSoul);
  cam.shake=5;sfx("hurt");emitP(player.x+5,player.y+7,8,C.crimson,2,20);
  if(player.hp<=0)killPlayer();
}
function killPlayer(){player.dead=true;player.deathTimer=0;sfx("death");emitP(player.x+5,player.y+7,20,C.shadow,3,40);cam.shake=8;}

// ── enemies ─────────────────────────────────────────────────
function makeHusk(x,y){return{type:"husk",x,y,startX:x,startY:y,vx:.5,vy:0,w:12,h:13,dir:1,hp:3,maxHp:3,dead:false,frame:0,animTimer:0,hurtTimer:0,aggroRange:80};}
function makeWraith(x,y){return{type:"wraith",x,y,startX:x,startY:y,vx:0,vy:0,w:10,h:10,dir:1,hp:2,maxHp:2,dead:false,frame:0,animTimer:0,hurtTimer:0,phase:rng(0,6.28),aggroRange:100};}

function updateEnemy(e,t){
  if(e.dead)return;
  if(e.hurtTimer>0)e.hurtTimer--;

  if(e.type==="husk"){
    const dx=player.x-e.x;
    if(Math.abs(dx)<e.aggroRange&&!player.dead){e.dir=dx>0?1:-1;e.vx=e.dir*1.2;}else{e.vx=e.dir*.5;}
    e.vy+=GRAVITY;if(e.vy>MAX_FALL)e.vy=MAX_FALL;
    e.x+=e.vx;e.y+=e.vy;
    const bot=Math.floor((e.y+e.h)/TILE);
    for(let tx=Math.floor(e.x/TILE);tx<=Math.floor((e.x+e.w)/TILE);tx++){if(isSolid(tx,bot)){e.y=bot*TILE-e.h;e.vy=0;}}
    const ahead=Math.floor((e.x+e.w/2+e.dir*10)/TILE),feet=Math.floor((e.y+e.h+2)/TILE);
    if(isSolid(ahead,Math.floor((e.y+e.h/2)/TILE))||!isSolid(ahead,feet))e.dir*=-1;
    if(!player.dead&&player.iframes<=0&&rectOverlap({x:player.x,y:player.y,w:player.w,h:player.h},{x:e.x,y:e.y,w:e.w,h:e.h})){hurtPlayer(1);player.vx=(player.x>e.x?1:-1)*3;player.vy=-3;}
    e.animTimer++;if(e.animTimer>=8){e.animTimer=0;e.frame=(e.frame+1)%2;}
  }

  if(e.type==="wraith"){
    e.phase+=.03;
    const dx=player.x-e.x,dy=player.y-e.y;
    if(Math.abs(dx)<e.aggroRange&&!player.dead){e.x+=Math.sign(dx)*.4;e.y+=Math.sin(e.phase)*1+Math.sign(dy)*.15;e.dir=dx>0?1:-1;}
    else{e.y+=Math.sin(e.phase)*.5;}
    if(!player.dead&&player.iframes<=0&&rectOverlap({x:player.x,y:player.y,w:player.w,h:player.h},{x:e.x,y:e.y,w:e.w,h:e.h}))hurtPlayer(1);
    if(t%6===0)emitP(e.x+5,e.y+5,1,C.byndr,.3,20,1);
    e.animTimer++;if(e.animTimer>=12){e.animTimer=0;e.frame=(e.frame+1)%2;}
  }

  if(player.attacking&&player.atkTimer>2&&player.atkTimer<10&&e.hurtTimer<=0){
    const ax=player.x+(player.atkDir>0?player.w:-16);
    if(rectOverlap({x:ax,y:player.y-4,w:20,h:player.h+8},{x:e.x,y:e.y,w:e.w,h:e.h})){
      e.hp--;e.hurtTimer=15;e.vx=(e.x>player.x?1:-1)*3;e.vy=-2;
      sfx("hit");cam.shake=3;emitP(e.x+e.w/2,e.y+e.h/2,8,C.flame,2,20);
      player.soul=Math.min(player.soul+5,player.maxSoul);
      if(e.hp<=0){e.dead=true;sfx("kill");emitP(e.x+e.w/2,e.y+e.h/2,15,e.type==="wraith"?C.byndr:C.flame,3,40);cam.shake=5;}
    }
  }
}

function drawEnemy(e,t){
  if(e.dead)return;
  const sx2=Math.round(e.x-cam.x)+e.w/2, sy=Math.round(e.y-cam.y)+e.h/2;
  if(e.type==="husk")drawHuskArt(sx2,sy,e.dir,e.frame,t,e.hurtTimer);
  if(e.type==="wraith")drawWraithArt(sx2,sy,e.dir,e.frame,t,e.hurtTimer);
}

// ═══════════════════════════════════════════════════════════════
//  GAME STATES
// ═══════════════════════════════════════════════════════════════

let gameState="title", titleTimer=0, victoryTimer=0, gameTime=0;

function drawTitle(t){
  const grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,"#030508");grad.addColorStop(.3,"#060a14");grad.addColorStop(.6,C.cave1);grad.addColorStop(1,C.cave2);
  ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);

  for(let i=0;i<14;i++)drawStalactite(15+i*35,0,10+Math.sin(i*2)*4,30+Math.sin(i*3)*18,"#060910");

  // ground
  ctx.fillStyle=C.stone;
  ctx.beginPath();
  ctx.moveTo(0,H-30);
  for(let x=0;x<=W;x+=20)ctx.quadraticCurveTo(x+10,H-32+Math.sin(x*.05)*3,x+20,H-30);
  ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.closePath();ctx.fill();
  ctx.fillStyle=C.stoneHL;ctx.beginPath();
  ctx.moveTo(0,H-32);
  for(let x=0;x<=W;x+=20)ctx.quadraticCurveTo(x+10,H-34+Math.sin(x*.05)*3,x+20,H-32);
  ctx.lineTo(W,H-30);ctx.lineTo(0,H-30);ctx.closePath();ctx.fill();

  for(let i=0;i<6;i++){
    const mx=40+i*75;drawBgMushroom(mx,H-33,7+i%3*2,[C.soul,C.teal,C.byndr][i%3],.35);
  }

  for(let i=0;i<30;i++){
    const px2=((i*73+t*.4)%W),py=35+Math.sin(t*.025+i)*50+i*6;
    ctx.globalAlpha=(.2+Math.sin(t*.04+i*2)*.15);
    ctx.fillStyle=[C.soul,C.byndr,C.amber][i%3];
    ctx.beginPath();ctx.arc(px2,py,1.3,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;

  // draw knight silhouette on title screen
  ctx.save();
  ctx.translate(W/2,H-50);ctx.scale(2.5,2.5);
  ctx.fillStyle="rgba(4,6,16,.6)";
  ctx.beginPath();ctx.moveTo(0,-15);ctx.bezierCurveTo(-6,-14,-6,0,-5,3);
  ctx.quadraticCurveTo(-4,5,-2,5);ctx.lineTo(2,5);ctx.quadraticCurveTo(4,5,5,3);
  ctx.bezierCurveTo(6,0,6,-14,0,-15);ctx.fill();
  ctx.fillStyle=C.soul;ctx.globalAlpha=.5;
  ctx.beginPath();ctx.ellipse(-2,-8,1.3,.9,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(2,-8,1.3,.9,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;
  ctx.fillStyle="#303848";
  ctx.beginPath();ctx.moveTo(-2,-14);ctx.lineTo(-4,-21);ctx.lineTo(-3,-21);ctx.lineTo(-1,-14);ctx.fill();
  ctx.beginPath();ctx.moveTo(2,-14);ctx.lineTo(4,-21);ctx.lineTo(3,-21);ctx.lineTo(1,-14);ctx.fill();
  ctx.restore();

  ctx.textAlign="center";
  ctx.fillStyle=C.shadow;ctx.font="bold 22px monospace";
  ctx.fillText("SEQUENCE",W/2+1,H/2-45+1);ctx.fillText("ZERO",W/2+1,H/2-23+1);
  ctx.fillStyle=C.soul;ctx.fillText("SEQUENCE",W/2,H/2-45);
  ctx.fillStyle=C.amber;ctx.fillText("ZERO",W/2,H/2-23);

  ctx.font="7px monospace";ctx.fillStyle=C.byndr;
  ctx.fillText("A BEYONDER'S DESCENT INTO THE NIGHTMARE",W/2,H/2-5);

  if(Math.floor(t/30)%2===0){ctx.fillStyle=C.text;ctx.font="7px monospace";ctx.fillText("PRESS ANY KEY",W/2,H/2+18);}

  ctx.fillStyle=C.dim;ctx.font="5px monospace";
  ctx.fillText("Z JUMP  ·  X ATTACK  ·  C DASH  ·  ARROWS MOVE",W/2,H/2+35);
  ctx.fillText("HOLLOW KNIGHT × LOTM × SHADOW SLAVE",W/2,H-6);
  ctx.textAlign="left";

  postProcess();
}

function drawDeath(){
  if(!player.dead)return;
  ctx.fillStyle=`rgba(4,6,16,${Math.min(player.deathTimer/60,.6)})`;ctx.fillRect(0,0,W,H);
  if(player.deathTimer>30){
    ctx.textAlign="center";ctx.fillStyle=C.crimson;ctx.font="bold 12px monospace";
    ctx.fillText("SHADE LOST",W/2,H/2-5);
    ctx.fillStyle=C.dim;ctx.font="7px monospace";ctx.fillText("returning to last save...",W/2,H/2+14);
    ctx.textAlign="left";
  }
}

function drawVictory(t){
  victoryTimer++;
  ctx.fillStyle=`rgba(4,6,16,${Math.min(victoryTimer/60,.8)})`;ctx.fillRect(0,0,W,H);
  if(victoryTimer>30){
    ctx.textAlign="center";
    ctx.fillStyle=C.amber;ctx.font="bold 16px monospace";ctx.fillText("NIGHTMARE VANQUISHED",W/2,H/2-20);
    ctx.fillStyle=C.soul;ctx.font="9px monospace";ctx.fillText(`FINAL SEQUENCE: ${player.sequence}`,W/2,H/2+8);
    ctx.fillStyle=C.byndr;ctx.font="7px monospace";ctx.fillText("THE PATH CONTINUES...",W/2,H/2+25);
    if(victoryTimer>120&&Math.floor(t/30)%2===0){ctx.fillStyle=C.text;ctx.font="6px monospace";ctx.fillText("PRESS ANY KEY",W/2,H/2+50);}
    if(victoryTimer>120&&inp("any")){gameState="title";titleTimer=0;}
    ctx.textAlign="left";
  }
  if(victoryTimer<60){emitP(W/2,H/2,2,C.amber,3,40);emitP(W/2,H/2,1,C.soul,2,30);}
}

// ── main loop ───────────────────────────────────────────────
function update(){
  pollGamepad();
  if(gameState==="title"){titleTimer++;if(inp("any")){initAudio();startDrone();gameState="playing";loadLevel();}}
  else if(gameState==="playing"){gameTime++;playerPhysics();entities.forEach(e=>updateEnemy(e,gameTime));updateParticles();updateCam();}
  else if(gameState==="victory"){gameTime++;updateParticles();}
  Object.keys(justPressed).forEach(k2=>delete justPressed[k2]);
}

function render(){
  ctx.save();
  ctx.translate(Math.round(cam.shakeX),Math.round(cam.shakeY));

  if(gameState==="title"){
    drawTitle(titleTimer);
  } else if(gameState==="playing"||gameState==="victory"){
    drawBackground(gameTime);
    drawLightShafts(gameTime);
    drawFog(gameTime,"back");

    drawTerrain(gameTime);
    drawDecorations(gameTime);
    for(const b of benches)drawBench(b.x,b.y,gameTime);
    for(const f of soulFragments)if(!f.collected)drawSoulFragment(f.x,f.y,gameTime,f.bob);
    entities.forEach(e=>drawEnemy(e,gameTime));

    if(!player.dead||player.deathTimer<60){
      const pa=player.dead?1-player.deathTimer/60:1;
      ctx.globalAlpha=pa;
      drawKnight(
        Math.round(player.x-cam.x)+5,
        Math.round(player.y-cam.y)+7,
        player.dir,player.state,player.frame,gameTime,player.iframes);
      ctx.globalAlpha=1;
    }

    drawAmbient(gameTime);
    drawParticles();
    drawFog(gameTime,"front");
    drawForeground(gameTime);
    renderBloom();
    postProcess();
    drawHUD(gameTime);
    drawDeath();
    if(gameState==="victory")drawVictory(gameTime);
  }
  ctx.restore();
}

(function loop(){update();render();requestAnimationFrame(loop);})();
