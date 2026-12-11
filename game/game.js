// ═══════════════════════════════════════════════════════════════
//  SEQUENCE ZERO — a dark-fantasy action platformer
//  Hollow Knight × Lord of the Mysteries × Shadow Slave
//  v2: Hollow-Knight-quality art — canvas-drawn, atmospheric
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
  stoneHL:"#283660",
  soul:"#7dd3fc", soulDim:"#4a8fb0", byndr:"#c084fc", amber:"#fbbf24",
  crimson:"#f87171", emerald:"#34d399", flame:"#f97316", teal:"#2dd4bf",
  text:"#e2e8f0", dim:"#4a5568", shadow:"#040610", white:"#ffffff",
  cloak:"#161d38", cloakM:"#1c2444", cloakL:"#242e54", cloakHL:"#2e3a66",
  mask:"#d4d8e8", maskShadow:"#8890a8", horn:"#a0a8c0",
  moss:"#1a4a30", mossL:"#2a6a44",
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
//  CANVAS-DRAWN CHARACTER ART (Hollow Knight style)
// ═══════════════════════════════════════════════════════════════

function drawKnight(cx,cy,dir,state,frame,t,iframes){
  if(iframes>0&&Math.floor(iframes/3)%2===0)return;
  ctx.save();
  ctx.translate(cx,cy);
  if(dir<0)ctx.scale(-1,1);

  const bob=state==="idle"?Math.sin(t*.08)*.8:0;
  const runBob=state==="run"?Math.abs(Math.sin(frame*Math.PI))*.8:0;
  const squash=state==="land"?1.15:state==="jump"?.9:1;
  const stretch=state==="land"?.88:state==="jump"?1.1:1;

  ctx.translate(0,bob-runBob);

  // cloak shadow
  ctx.fillStyle="rgba(4,6,16,.4)";
  ctx.beginPath();
  ctx.ellipse(0,8,6*squash,2,0,0,Math.PI*2);
  ctx.fill();

  // cloak body
  const cloakSway=state==="run"?Math.sin(frame*Math.PI*2)*.8:Math.sin(t*.04)*.3;
  ctx.fillStyle=C.cloak;
  ctx.beginPath();
  ctx.moveTo(-5*squash,-2*stretch);
  ctx.quadraticCurveTo(-6*squash,4*stretch,-4*squash-cloakSway,8);
  ctx.lineTo(4*squash+cloakSway,8);
  ctx.quadraticCurveTo(6*squash,4*stretch,5*squash,-2*stretch);
  ctx.closePath();
  ctx.fill();

  // cloak highlight
  ctx.fillStyle=C.cloakM;
  ctx.beginPath();
  ctx.moveTo(-3*squash,-1*stretch);
  ctx.quadraticCurveTo(-4*squash,3*stretch,-2*squash,6);
  ctx.lineTo(0,6);
  ctx.quadraticCurveTo(0,2*stretch,1*squash,-1*stretch);
  ctx.closePath();
  ctx.fill();

  // cloak edge highlight
  ctx.strokeStyle=C.cloakHL;
  ctx.lineWidth=.6;
  ctx.beginPath();
  ctx.moveTo(-5*squash,-3*stretch);
  ctx.quadraticCurveTo(-6*squash,3,-4*squash-cloakSway,8);
  ctx.stroke();

  // legs (when running)
  if(state==="run"){
    const legPhase=frame*Math.PI;
    ctx.fillStyle=C.cloak;
    ctx.fillRect(-2+Math.sin(legPhase)*1.5,6,2,3);
    ctx.fillRect(1-Math.sin(legPhase)*1.5,6,2,3);
    ctx.fillStyle=C.shadow;
    ctx.fillRect(-2+Math.sin(legPhase)*1.5,8.5,2,1);
    ctx.fillRect(1-Math.sin(legPhase)*1.5,8.5,2,1);
  }

  // head/mask
  const headY=-7*stretch+bob;
  ctx.fillStyle=C.mask;
  ctx.beginPath();
  ctx.moveTo(0,headY-5);
  ctx.quadraticCurveTo(-5,headY-4,-5,headY);
  ctx.quadraticCurveTo(-5,headY+3,-3,headY+4);
  ctx.lineTo(3,headY+4);
  ctx.quadraticCurveTo(5,headY+3,5,headY);
  ctx.quadraticCurveTo(5,headY-4,0,headY-5);
  ctx.fill();

  // mask shadow
  ctx.fillStyle=C.maskShadow;
  ctx.beginPath();
  ctx.moveTo(-4,headY+1);
  ctx.quadraticCurveTo(-4,headY+3,-3,headY+4);
  ctx.lineTo(3,headY+4);
  ctx.quadraticCurveTo(4,headY+3,4,headY+1);
  ctx.closePath();
  ctx.fill();

  // horn
  ctx.fillStyle=C.horn;
  ctx.beginPath();
  ctx.moveTo(-1,headY-5);
  ctx.lineTo(0,headY-10);
  ctx.lineTo(1,headY-5);
  ctx.fill();
  ctx.fillStyle=C.mask;
  ctx.beginPath();
  ctx.moveTo(-.5,headY-5);
  ctx.lineTo(0,headY-8);
  ctx.lineTo(.5,headY-5);
  ctx.fill();

  // eyes
  const eyeGlow=.6+Math.sin(t*.1)*.15;
  ctx.fillStyle=C.soul;
  ctx.globalAlpha=eyeGlow;
  ctx.beginPath();
  ctx.ellipse(-2,headY-.5,1.2,.8,0,0,Math.PI*2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(2,headY-.5,1.2,.8,0,0,Math.PI*2);
  ctx.fill();
  // eye glow
  ctx.globalAlpha=eyeGlow*.3;
  ctx.beginPath();
  ctx.ellipse(-2,headY-.5,2.5,1.8,0,0,Math.PI*2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(2,headY-.5,2.5,1.8,0,0,Math.PI*2);
  ctx.fill();
  ctx.globalAlpha=1;

  // soul emblem on chest
  ctx.fillStyle=C.byndr;
  ctx.globalAlpha=.5+Math.sin(t*.06)*.15;
  ctx.beginPath();
  ctx.arc(0,1,1.5,0,Math.PI*2);
  ctx.fill();
  ctx.globalAlpha=1;

  // attack — nail
  if(state==="attack"){
    const atkProg=frame; // 0-1
    const nailAngle=-Math.PI*.3+atkProg*Math.PI*.8;
    const nailLen=14;
    const nx=4+Math.cos(nailAngle)*2, ny=-2+Math.sin(nailAngle)*2;
    ctx.save();
    ctx.translate(nx,ny);
    ctx.rotate(nailAngle);
    // nail blade
    ctx.fillStyle="#8898b8";
    ctx.beginPath();
    ctx.moveTo(0,-1);ctx.lineTo(nailLen,0);ctx.lineTo(0,1);
    ctx.fill();
    // nail glow
    ctx.strokeStyle=C.soul;
    ctx.globalAlpha=.4;
    ctx.lineWidth=1.5;
    ctx.beginPath();
    ctx.moveTo(2,0);ctx.lineTo(nailLen,0);
    ctx.stroke();
    ctx.globalAlpha=1;
    // nail guard
    ctx.fillStyle="#606878";
    ctx.fillRect(-1,-2,2,4);
    ctx.restore();

    // slash arc effect
    ctx.strokeStyle=C.soul;
    ctx.globalAlpha=.3*(1-atkProg);
    ctx.lineWidth=2;
    ctx.beginPath();
    ctx.arc(4,-2,12,-Math.PI*.3+atkProg*Math.PI*.5,-Math.PI*.3+atkProg*Math.PI*.8);
    ctx.stroke();
    ctx.globalAlpha=1;
  }

  // dash effect
  if(state==="dash"){
    ctx.fillStyle=C.soul;
    ctx.globalAlpha=.15;
    ctx.beginPath();
    ctx.ellipse(0,0,8,5,0,0,Math.PI*2);
    ctx.fill();
    ctx.globalAlpha=1;
  }

  ctx.restore();

  // bloom data for eyes
  addBloom(cx+(dir<0?2:-2),cy-7,.8,C.soul);
  addBloom(cx+(dir<0?-2:2),cy-7,.8,C.soul);
}

// ═══════════════════════════════════════════════════════════════
//  ENEMY ART
// ═══════════════════════════════════════════════════════════════

function drawHuskArt(cx,cy,dir,frame,t,hurtTimer){
  ctx.save();
  ctx.translate(cx,cy);
  if(dir<0)ctx.scale(-1,1);

  if(hurtTimer>10){ctx.globalAlpha=.5;ctx.fillStyle=C.white;ctx.beginPath();ctx.ellipse(0,0,8,10,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}

  const bob2=Math.sin(t*.06+1)*0.5;
  ctx.translate(0,bob2);

  // body — dark, hunched shade
  ctx.fillStyle=C.shadow;
  ctx.beginPath();
  ctx.moveTo(0,-8);
  ctx.quadraticCurveTo(-7,-6,-6,2);
  ctx.quadraticCurveTo(-5,7,-2,8);
  ctx.lineTo(2,8);
  ctx.quadraticCurveTo(5,7,6,2);
  ctx.quadraticCurveTo(7,-6,0,-8);
  ctx.fill();

  // inner shading
  ctx.fillStyle="#0a0c18";
  ctx.beginPath();
  ctx.moveTo(0,-6);
  ctx.quadraticCurveTo(-4,-5,-4,1);
  ctx.quadraticCurveTo(-3,5,0,6);
  ctx.quadraticCurveTo(3,5,4,1);
  ctx.quadraticCurveTo(4,-5,0,-6);
  ctx.fill();

  // eyes — flame orange
  const eyeFlicker=.7+Math.sin(t*.15)*.15;
  ctx.fillStyle=C.flame;
  ctx.globalAlpha=eyeFlicker;
  ctx.beginPath();ctx.ellipse(-2,-2,1.3,1,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(2,-2,1.3,1,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=eyeFlicker*.25;
  ctx.beginPath();ctx.ellipse(-2,-2,3,2,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(2,-2,3,2,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // jagged mouth
  ctx.fillStyle=C.flame;
  ctx.globalAlpha=.5;
  ctx.beginPath();
  ctx.moveTo(-3,1);ctx.lineTo(-2,2.5);ctx.lineTo(-1,1);ctx.lineTo(0,2.5);ctx.lineTo(1,1);ctx.lineTo(2,2.5);ctx.lineTo(3,1);
  ctx.fill();
  ctx.globalAlpha=1;

  // legs
  const lp=frame*Math.PI*2;
  ctx.fillStyle=C.shadow;
  ctx.fillRect(-3+Math.sin(lp),6,2.5,3);
  ctx.fillRect(1-Math.sin(lp),6,2.5,3);

  ctx.restore();
  addBloom(cx+(dir<0?2:-2),cy-2,.5,C.flame);
}

function drawWraithArt(cx,cy,dir,frame,t,hurtTimer){
  ctx.save();
  ctx.translate(cx,cy);

  if(hurtTimer>10){ctx.globalAlpha=.5;ctx.fillStyle=C.white;ctx.beginPath();ctx.ellipse(0,0,8,8,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}

  const float2=Math.sin(t*.04)*2;
  ctx.translate(0,float2);

  // wispy trail
  ctx.globalAlpha=.08;
  ctx.fillStyle=C.byndr;
  for(let i=1;i<=4;i++){
    ctx.beginPath();
    ctx.ellipse(-i*dir*2,i*2,5-i*.5,4-i*.5,0,0,Math.PI*2);
    ctx.fill();
  }
  ctx.globalAlpha=1;

  // body — ethereal
  const grad=ctx.createRadialGradient(0,0,0,0,0,7);
  grad.addColorStop(0,C.byndr);
  grad.addColorStop(.6,"#8050c0");
  grad.addColorStop(1,"rgba(80,30,120,0)");
  ctx.fillStyle=grad;
  ctx.beginPath();
  ctx.ellipse(0,0,6,5,0,0,Math.PI*2);
  ctx.fill();

  // core
  ctx.fillStyle="#c8a0f0";
  ctx.beginPath();
  ctx.ellipse(0,0,3,2.5,0,0,Math.PI*2);
  ctx.fill();

  // eyes
  ctx.fillStyle=C.white;
  ctx.globalAlpha=.9;
  ctx.beginPath();ctx.ellipse(-2,-1,1,1,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(2,-1,1,1,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // tendrils
  ctx.strokeStyle=C.byndr;
  ctx.globalAlpha=.3;
  ctx.lineWidth=1;
  for(let i=0;i<3;i++){
    const a=i*Math.PI*.4-Math.PI*.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a)*3,Math.sin(a)*3+3);
    ctx.quadraticCurveTo(Math.cos(a)*5+Math.sin(t*.05+i)*2,Math.sin(a)*5+6,Math.cos(a)*4+Math.sin(t*.03+i)*3,10);
    ctx.stroke();
  }
  ctx.globalAlpha=1;

  ctx.restore();
  addBloom(cx,cy,.8,C.byndr);
}

function drawBossArt(cx,cy,dir,frame,t,hurtTimer,hp,maxHp){
  ctx.save();
  ctx.translate(cx,cy);
  if(dir<0)ctx.scale(-1,1);

  if(hurtTimer>10){ctx.globalAlpha=.4;ctx.fillStyle=C.white;ctx.beginPath();ctx.ellipse(0,0,14,16,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}

  const pulse=Math.sin(t*.05)*.5;

  // aura
  ctx.globalAlpha=.06;
  ctx.fillStyle=C.flame;
  ctx.beginPath();ctx.ellipse(0,-2,18+pulse,20+pulse,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // body — massive dark form
  ctx.fillStyle=C.shadow;
  ctx.beginPath();
  ctx.moveTo(0,-14);
  ctx.quadraticCurveTo(-10,-12,-9,2);
  ctx.quadraticCurveTo(-8,10,-4,12);
  ctx.lineTo(4,12);
  ctx.quadraticCurveTo(8,10,9,2);
  ctx.quadraticCurveTo(10,-12,0,-14);
  ctx.fill();

  // inner body
  ctx.fillStyle="#08091a";
  ctx.beginPath();
  ctx.moveTo(0,-11);
  ctx.quadraticCurveTo(-7,-10,-7,1);
  ctx.quadraticCurveTo(-6,8,-3,10);
  ctx.lineTo(3,10);
  ctx.quadraticCurveTo(6,8,7,1);
  ctx.quadraticCurveTo(7,-10,0,-11);
  ctx.fill();

  // horns
  ctx.fillStyle="#2a1a0a";
  ctx.beginPath();ctx.moveTo(-4,-12);ctx.lineTo(-7,-20);ctx.lineTo(-2,-12);ctx.fill();
  ctx.beginPath();ctx.moveTo(4,-12);ctx.lineTo(7,-20);ctx.lineTo(2,-12);ctx.fill();
  // horn glow tips
  ctx.fillStyle=C.flame;
  ctx.globalAlpha=.6;
  ctx.beginPath();ctx.arc(-7,-20,1.5,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.arc(7,-20,1.5,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // eyes — large, burning
  const eGlow=.8+Math.sin(t*.12)*.15;
  ctx.fillStyle=C.flame;
  ctx.globalAlpha=eGlow;
  ctx.beginPath();ctx.ellipse(-3,-4,2,1.5,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(3,-4,2,1.5,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=eGlow*.2;
  ctx.beginPath();ctx.ellipse(-3,-4,5,3,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(3,-4,5,3,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;

  // mouth — flame grin
  ctx.fillStyle=C.flame;
  ctx.globalAlpha=.4;
  ctx.beginPath();
  for(let i=-4;i<=4;i+=1.3){
    ctx.lineTo(i,1+((Math.abs(i)%2<1)?1.5:0));
  }
  ctx.fill();
  ctx.globalAlpha=1;

  // arms/tendrils
  ctx.strokeStyle=C.shadow;
  ctx.lineWidth=3;
  ctx.beginPath();
  ctx.moveTo(-8,0);ctx.quadraticCurveTo(-13+Math.sin(t*.04)*2,4,-11,8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(8,0);ctx.quadraticCurveTo(13-Math.sin(t*.04)*2,4,11,8);
  ctx.stroke();

  ctx.restore();

  // boss HP bar
  const bw=50,bh=3,bx2=cx-bw/2-cam.adjX(),by2=cy-25-cam.adjY();
  if(bx2>-60&&bx2<W+60){
    const sx2=bx2+cam.adjX(),sy2=by2+cam.adjY();
    // already in screen space via caller
  }

  addBloom(cx,cy-4,1.2,C.flame);
  addBloom(cx-7*dir,-20+cy,.4,C.flame);
  addBloom(cx+7*dir,-20+cy,.4,C.flame);
}

// ═══════════════════════════════════════════════════════════════
//  ENVIRONMENT ART
// ═══════════════════════════════════════════════════════════════

// deterministic rng per tile
function tileRng(tx,ty){return rngS(tx*7919+ty*104729+31);}

function drawTile(tx,ty,px,py){
  const t=tiles[ty]?.[tx];
  if(!t)return;
  const above=ty>0?tiles[ty-1]?.[tx]:0;
  const below=ty<LEVEL_H-1?tiles[ty+1]?.[tx]:0;
  const left2=tx>0?tiles[ty]?.[tx-1]:0;
  const right2=tx<LEVEL_W-1?tiles[ty]?.[tx+1]:0;
  const r=tileRng(tx,ty);

  if(t===1){
    const isTop=!above||above===0;
    const isBottom=!below||below===0;
    const isLeft=!left2||left2===0;
    const isRight=!right2||right2===0;

    // base fill
    ctx.fillStyle=isTop?C.stone:C.cave2;
    ctx.fillRect(px,py,TILE,TILE);

    // texture noise
    for(let i=0;i<3;i++){
      const nx=r()*14+1, ny=r()*14+1, ns=r()*3+1;
      ctx.fillStyle=r()>.5?C.cave1:"#0c1222";
      ctx.fillRect(px+nx,py+ny,ns,1);
    }

    if(isTop){
      // surface highlight
      ctx.fillStyle=C.stoneHL;
      ctx.fillRect(px,py,TILE,1);
      ctx.fillStyle=C.stoneL;
      ctx.fillRect(px,py+1,TILE,2);

      // organic edge — slight curve
      ctx.fillStyle=C.stone;
      if(isLeft){
        ctx.beginPath();
        ctx.moveTo(px,py);ctx.quadraticCurveTo(px+3,py+2,px,py+4);ctx.lineTo(px,py);
        ctx.fill();
      }
      if(isRight){
        ctx.beginPath();
        ctx.moveTo(px+TILE,py);ctx.quadraticCurveTo(px+TILE-3,py+2,px+TILE,py+4);ctx.lineTo(px+TILE,py);
        ctx.fill();
      }

      // moss patches on top
      if(r()>.4){
        ctx.fillStyle=C.moss;
        const mw=r()*8+4, mx=r()*(TILE-mw);
        ctx.fillRect(px+mx,py-1,mw,2);
        // tiny grass blades
        ctx.strokeStyle=C.mossL;
        ctx.lineWidth=.7;
        for(let g=0;g<3;g++){
          const gx=px+mx+g*(mw/3)+r()*2;
          const gh=r()*4+2;
          ctx.beginPath();
          ctx.moveTo(gx,py-1);
          ctx.quadraticCurveTo(gx+r()*2-1,py-1-gh,gx+r()*3-1.5,py-1-gh-1);
          ctx.stroke();
        }
      }
    }

    // edge shadows
    if(isLeft){ctx.fillStyle="rgba(4,6,16,.3)";ctx.fillRect(px,py,2,TILE);}
    if(isRight){ctx.fillStyle="rgba(4,6,16,.2)";ctx.fillRect(px+TILE-2,py,2,TILE);}
    if(isBottom){ctx.fillStyle="rgba(4,6,16,.2)";ctx.fillRect(px,py+TILE-2,TILE,2);}
  }

  if(t===2){
    // platform — thin stone with moss
    ctx.fillStyle=C.stoneHL;
    ctx.fillRect(px,py,TILE,1);
    ctx.fillStyle=C.stoneL;
    ctx.fillRect(px,py+1,TILE,3);
    ctx.fillStyle=C.stone;
    ctx.fillRect(px+1,py+4,TILE-2,1);
    // moss
    if(r()>.3){
      ctx.fillStyle=C.moss;
      ctx.fillRect(px+r()*4,py-1,r()*6+4,1);
    }
  }

  if(t===3){
    // spikes — sharp organic shapes
    for(let si=0;si<3;si++){
      const sx2=px+2+si*5, bw=3+r();
      ctx.fillStyle="#8a2020";
      ctx.beginPath();
      ctx.moveTo(sx2,py+TILE);
      ctx.lineTo(sx2+bw/2,py+6);
      ctx.lineTo(sx2+bw,py+TILE);
      ctx.fill();
      ctx.fillStyle=C.crimson;
      ctx.globalAlpha=.6;
      ctx.beginPath();
      ctx.moveTo(sx2+bw*.3,py+TILE);
      ctx.lineTo(sx2+bw/2,py+8);
      ctx.lineTo(sx2+bw*.5,py+TILE);
      ctx.fill();
      ctx.globalAlpha=1;
    }
  }
}

// ── parallax backgrounds ────────────────────────────────────
function drawBackground(t){
  // deep gradient
  const grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,"#040610");
  grad.addColorStop(.4,C.cave1);
  grad.addColorStop(1,C.cave2);
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,W,H);

  // layer 0: distant cave structures
  const p0=-(cam.x*.02)%800;
  ctx.fillStyle="#080c1a";
  for(let i=-1;i<5;i++){
    const bx=p0+i*180;
    // giant stalactites
    drawStalactite(bx+30,0,15,50+Math.sin(i*3)*15,"#080c1a");
    drawStalactite(bx+90,0,20,70+Math.sin(i*2+1)*20,"#070a16");
    drawStalactite(bx+140,0,12,40+Math.sin(i*5)*10,"#080c1a");
    // distant stalagmites
    drawStalactite(bx+60,H,14,35+Math.sin(i*4)*10,"#080c1a");
    drawStalactite(bx+120,H,18,55+Math.sin(i*3+2)*15,"#070a16");
  }

  // layer 1: mid pillars and arches
  const p1=-(cam.x*.06)%600;
  for(let i=-1;i<5;i++){
    const bx=p1+i*160;
    ctx.fillStyle=C.cave1;
    // pillar
    const ph=60+Math.sin(i*2.7)*20;
    ctx.fillRect(bx+10,H-ph,12,ph);
    ctx.fillRect(bx+8,H-ph,16,3);
    // arch detail
    if(i%2===0){
      ctx.beginPath();
      ctx.moveTo(bx+10,H-ph);
      ctx.quadraticCurveTo(bx+40,H-ph-25,bx+70,H-ph);
      ctx.lineWidth=4;
      ctx.strokeStyle=C.cave1;
      ctx.stroke();
    }
    // stalactite from above
    drawStalactite(bx+50,0,10,30+Math.sin(i*4)*10,C.cave1);
    drawStalactite(bx+100,0,8,20+Math.sin(i*5+1)*8,C.cave1);
  }

  // layer 2: near cave structures
  const p2=-(cam.x*.12)%500;
  for(let i=-1;i<5;i++){
    const bx=p2+i*140;
    // large mushroom cluster (background)
    drawBgMushroom(bx+20,H-25,8,C.soul,.15);
    drawBgMushroom(bx+35,H-18,5,C.teal,.1);
    drawBgMushroom(bx+90,H-30,10,C.byndr,.12);
    // crystal cluster
    if(i%2===1){
      drawBgCrystal(bx+60,H-20,6,18,C.byndr,.15);
      drawBgCrystal(bx+66,H-15,4,12,C.soul,.1);
    }
  }
}

function drawStalactite(x,baseY,w,h,color){
  const down=baseY===0;
  ctx.fillStyle=color;
  ctx.beginPath();
  if(down){
    ctx.moveTo(x-w/2,0);
    ctx.quadraticCurveTo(x-w*.3,h*.4,x,h);
    ctx.quadraticCurveTo(x+w*.3,h*.4,x+w/2,0);
  } else {
    ctx.moveTo(x-w/2,baseY);
    ctx.quadraticCurveTo(x-w*.3,baseY-h*.4,x,baseY-h);
    ctx.quadraticCurveTo(x+w*.3,baseY-h*.4,x+w/2,baseY);
  }
  ctx.fill();
}

function drawBgMushroom(x,y,r,color,alpha){
  ctx.globalAlpha=alpha*.3;
  ctx.fillStyle=color;
  ctx.beginPath();ctx.arc(x,y-r,r*2.5,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=alpha;
  ctx.fillStyle=C.cave2;
  ctx.fillRect(x-1,y-r,2,r);
  ctx.fillStyle=color;
  ctx.beginPath();ctx.ellipse(x,y-r,r,r*.5,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;
}

function drawBgCrystal(x,y,w,h,color,alpha){
  ctx.globalAlpha=alpha;
  ctx.fillStyle=color;
  ctx.beginPath();
  ctx.moveTo(x-w/2,y);ctx.lineTo(x-w*.2,y-h);ctx.lineTo(x+w*.2,y-h);ctx.lineTo(x+w/2,y);
  ctx.fill();
  ctx.globalAlpha=alpha*.5;
  ctx.beginPath();
  ctx.moveTo(x-w*.2,y-h);ctx.lineTo(x,y-h*1.15);ctx.lineTo(x+w*.2,y-h);
  ctx.fill();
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
      const px2=x*TILE-Math.round(cam.x)+8, py=gy*TILE-Math.round(cam.y);
      const color=[C.soul,C.teal,C.byndr][(x*3)%3];
      const mh=5+r()*6, mr=3+r()*3;
      const pulse=Math.sin(t*.04+x)*.15;

      // glow
      ctx.globalAlpha=.08+pulse*.05;
      ctx.fillStyle=color;
      ctx.beginPath();ctx.arc(px2,py-mh,mr*3,0,Math.PI*2);ctx.fill();

      // stem
      ctx.globalAlpha=1;
      ctx.fillStyle=C.stone;
      ctx.beginPath();
      ctx.moveTo(px2-1,py);ctx.quadraticCurveTo(px2-1.5,py-mh/2,px2-.5,py-mh);
      ctx.lineTo(px2+.5,py-mh);ctx.quadraticCurveTo(px2+1.5,py-mh/2,px2+1,py);
      ctx.fill();

      // cap
      ctx.fillStyle=color;
      ctx.globalAlpha=.7;
      ctx.beginPath();ctx.ellipse(px2,py-mh,mr,mr*.45,0,Math.PI,Math.PI*2);ctx.fill();
      ctx.globalAlpha=.3;
      ctx.beginPath();ctx.ellipse(px2,py-mh,mr*.6,mr*.25,0,Math.PI,Math.PI*2);ctx.fill();
      ctx.globalAlpha=1;

      // speckles
      ctx.fillStyle=C.white;
      ctx.globalAlpha=.2;
      for(let d=0;d<2;d++){
        ctx.beginPath();
        ctx.arc(px2-mr*.3+d*mr*.4,py-mh-mr*.15,r()*.8+.3,0,Math.PI*2);
        ctx.fill();
      }
      ctx.globalAlpha=1;

      addBloom(px2+Math.round(cam.x),py+Math.round(cam.y)-mh,.3,color);
    }

    // crystals
    if((x*13+7)%15===0){
      const gy=findGround(x);if(gy<0)continue;
      const px2=x*TILE-Math.round(cam.x)+8, py=gy*TILE-Math.round(cam.y);
      const color=[C.byndr,C.soul][(x*5)%2];
      const ch=8+r()*8, cw=3+r()*2;

      ctx.globalAlpha=.06;
      ctx.fillStyle=color;
      ctx.beginPath();ctx.arc(px2,py-ch*.6,ch,0,Math.PI*2);ctx.fill();

      ctx.globalAlpha=.6;
      ctx.fillStyle=color;
      ctx.beginPath();
      ctx.moveTo(px2-cw/2,py);ctx.lineTo(px2-cw*.15,py-ch);ctx.lineTo(px2+cw*.15,py-ch);ctx.lineTo(px2+cw/2,py);
      ctx.fill();
      // highlight
      ctx.globalAlpha=.3;
      ctx.fillStyle=C.white;
      ctx.beginPath();
      ctx.moveTo(px2-cw*.1,py-ch*.3);ctx.lineTo(px2,py-ch);ctx.lineTo(px2+cw*.1,py-ch*.3);
      ctx.fill();
      ctx.globalAlpha=1;

      // smaller shard
      ctx.globalAlpha=.4;
      ctx.fillStyle=color;
      ctx.beginPath();
      ctx.moveTo(px2+cw*.4,py);ctx.lineTo(px2+cw*.3,py-ch*.5);ctx.lineTo(px2+cw*.6,py-ch*.5);ctx.lineTo(px2+cw*.7,py);
      ctx.fill();
      ctx.globalAlpha=1;

      addBloom(px2+Math.round(cam.x),py+Math.round(cam.y)-ch*.6,.4,color);
    }

    // hanging vines from ceiling tiles
    if((x*11+3)%13===0){
      const cy=findCeiling(x);if(cy<0)continue;
      const px2=x*TILE-Math.round(cam.x)+r()*12+2;
      const py2=(cy+1)*TILE-Math.round(cam.y);
      const vl=10+r()*20;
      ctx.strokeStyle=C.moss;
      ctx.lineWidth=1;
      ctx.globalAlpha=.4;
      ctx.beginPath();
      ctx.moveTo(px2,py2);
      ctx.quadraticCurveTo(px2+Math.sin(t*.02+x)*3,py2+vl*.5,px2+Math.sin(t*.03+x)*2,py2+vl);
      ctx.stroke();
      ctx.globalAlpha=1;
    }

    // grass
    if((x*3+5)%5===0){
      const gy=findGround(x);if(gy<0)continue;
      const px2=x*TILE-Math.round(cam.x), py=gy*TILE-Math.round(cam.y);
      ctx.strokeStyle=C.mossL;
      ctx.lineWidth=.8;
      ctx.globalAlpha=.35;
      for(let g=0;g<2;g++){
        const gx=px2+4+g*6+r()*4;
        ctx.beginPath();
        ctx.moveTo(gx,py);
        ctx.quadraticCurveTo(gx+Math.sin(t*.03+x+g)*2,py-5-r()*3,gx+Math.sin(t*.025+x+g)*3,py-7-r()*4);
        ctx.stroke();
      }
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

// ── fog layers ──────────────────────────────────────────────
function drawFog(t,layer){
  const speed=layer==="back"?.01:.015;
  const alpha=layer==="back"?.04:.03;
  const yBase=layer==="back"?H*.55:H*.65;

  for(let i=0;i<6;i++){
    const fx=((i*180-cam.x*speed*50+t*speed*30)%(W+300))-150;
    const fy=yBase+Math.sin(t*speed+i*2)*8-cam.y*.1;
    ctx.globalAlpha=alpha+Math.sin(t*.01+i)*.01;
    ctx.fillStyle=layer==="back"?C.soul:C.byndr;
    ctx.beginPath();
    ctx.ellipse(fx,fy,80+Math.sin(i)*20,10+Math.sin(i*2)*4,0,0,Math.PI*2);
    ctx.fill();
  }
  ctx.globalAlpha=1;
}

// ── light shafts ────────────────────────────────────────────
function drawLightShafts(t){
  for(let i=0;i<3;i++){
    const sx2=150+i*200-(cam.x*.3)%600;
    if(sx2<-80||sx2>W+80)continue;
    const tw=15+Math.sin(i*3)*5;
    const bw=40+Math.sin(i*5)*10;
    const grad=ctx.createLinearGradient(0,0,0,H);
    grad.addColorStop(0,"rgba(125,211,252,.03)");
    grad.addColorStop(.5,"rgba(125,211,252,.015)");
    grad.addColorStop(1,"rgba(125,211,252,0)");
    ctx.fillStyle=grad;
    ctx.beginPath();
    ctx.moveTo(sx2-tw/2,0);ctx.lineTo(sx2-bw/2,H);ctx.lineTo(sx2+bw/2,H);ctx.lineTo(sx2+tw/2,0);
    ctx.fill();
    // dust motes in shaft
    for(let d=0;d<4;d++){
      const dx=sx2+Math.sin(t*.02+d*2+i)*15;
      const dy=(t*.3+d*60+i*40)%H;
      ctx.globalAlpha=.15+Math.sin(t*.04+d)*.1;
      ctx.fillStyle=C.soul;
      ctx.beginPath();ctx.arc(dx,dy,1,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
  }
}

// ── ambient particles ───────────────────────────────────────
const ambParts=[];
function initAmbient(){
  ambParts.length=0;
  for(let i=0;i<50;i++){
    ambParts.push({
      x:rng(0,LEVEL_W*TILE),y:rng(0,LEVEL_H*TILE),
      vx:rng(-.15,.15),vy:rng(-.1,.1),
      phase:rng(0,6.28),speed:rng(.01,.03),
      color:[C.soul,C.teal,C.byndr,C.amber][rngI(0,3)],
      size:rng(.8,2),bright:rng(.15,.5),type:i<35?"spore":"firefly",
    });
  }
}

function drawAmbient(t){
  for(const p of ambParts){
    p.x+=p.vx+Math.sin(t*p.speed+p.phase)*.08;
    p.y+=p.vy+Math.cos(t*p.speed*.7+p.phase)*.06;
    if(p.x<cam.x-30)p.x=cam.x+W+30;
    if(p.x>cam.x+W+30)p.x=cam.x-30;
    if(p.y<cam.y-30)p.y=cam.y+H+30;
    if(p.y>cam.y+H+30)p.y=cam.y-30;

    const sx2=p.x-cam.x, sy=p.y-cam.y;
    if(p.type==="firefly"){
      const a=(.3+Math.sin(t*.06+p.phase)*.5)*p.bright;
      ctx.globalAlpha=a*.15;
      ctx.fillStyle=p.color;
      ctx.beginPath();ctx.arc(sx2,sy,p.size+3,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=a;
      ctx.beginPath();ctx.arc(sx2,sy,p.size,0,Math.PI*2);ctx.fill();
      if(a>.3)addBloom(p.x,p.y,.2,p.color);
    } else {
      const a=(.2+Math.sin(t*.03+p.phase)*.15)*p.bright;
      ctx.globalAlpha=a;
      ctx.fillStyle=p.color;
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
  const sx=1/4, camX=cam.x+cam.shakeX, camY=cam.y+cam.shakeY;

  for(const bp of bloomPoints){
    const bx=(bp.x-camX)*sx, by=(bp.y-camY)*sx;
    if(bx<-10||bx>bloomCanvas.width+10||by<-10||by>bloomCanvas.height+10)continue;
    const r=6*bp.i*sx;
    bloomCtx.globalAlpha=bp.i*.4;
    bloomCtx.fillStyle=bp.c;
    bloomCtx.beginPath();
    bloomCtx.arc(bx,by,r,0,Math.PI*2);
    bloomCtx.fill();
    bloomCtx.globalAlpha=bp.i*.15;
    bloomCtx.beginPath();
    bloomCtx.arc(bx,by,r*2.5,0,Math.PI*2);
    bloomCtx.fill();
  }
  bloomCtx.globalAlpha=1;

  // upscale with blur (canvas filter or manual)
  bloomFullCtx.clearRect(0,0,W,H);
  bloomFullCtx.drawImage(bloomCanvas,0,0,W,H);

  // composite additively
  ctx.globalCompositeOperation="lighter";
  ctx.globalAlpha=.6;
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
    ctx.globalAlpha=a;
    ctx.fillStyle=p.color;
    const sx2=p.x-cam.x,sy=p.y-cam.y;
    ctx.beginPath();ctx.arc(sx2,sy,p.size*a,0,Math.PI*2);ctx.fill();
    if(a>.5)addBloom(p.x,p.y,.1*a,p.color);
  }
  ctx.globalAlpha=1;
}

// ── collectibles ────────────────────────────────────────────
function drawSoulFragment(fx,fy,t,bob){
  const sx2=fx-cam.x, sy=fy-cam.y+Math.sin(t*.06+bob)*3;
  const pulse=.6+Math.sin(t*.08+bob)*.2;

  // outer glow
  ctx.globalAlpha=pulse*.12;
  ctx.fillStyle=C.soul;
  ctx.beginPath();ctx.arc(sx2,sy,10,0,Math.PI*2);ctx.fill();

  // inner glow
  ctx.globalAlpha=pulse*.3;
  ctx.beginPath();ctx.arc(sx2,sy,5,0,Math.PI*2);ctx.fill();

  // core
  ctx.globalAlpha=pulse;
  const grad=ctx.createRadialGradient(sx2,sy,0,sx2,sy,4);
  grad.addColorStop(0,C.white);
  grad.addColorStop(.4,C.soul);
  grad.addColorStop(1,"rgba(125,211,252,0)");
  ctx.fillStyle=grad;
  ctx.beginPath();ctx.arc(sx2,sy,4,0,Math.PI*2);ctx.fill();

  // diamond shape
  ctx.globalAlpha=.9;
  ctx.fillStyle=C.soul;
  ctx.beginPath();
  ctx.moveTo(sx2,sy-3);ctx.lineTo(sx2+2.5,sy);ctx.lineTo(sx2,sy+3);ctx.lineTo(sx2-2.5,sy);
  ctx.fill();

  ctx.globalAlpha=1;
  addBloom(fx,fy,.5,C.soul);
}

// ── save bench ──────────────────────────────────────────────
function drawBench(bx,by,t){
  const sx2=bx-cam.x,sy=by-cam.y;

  // lantern glow
  const flicker=.5+Math.sin(t*.07)*0.15+Math.sin(t*.13)*.05;
  ctx.globalAlpha=flicker*.15;
  ctx.fillStyle=C.amber;
  ctx.beginPath();ctx.arc(sx2+18,sy-18,25,0,Math.PI*2);ctx.fill();

  // lantern post
  ctx.globalAlpha=1;
  ctx.fillStyle=C.stone;
  ctx.fillRect(sx2+16,sy-16,3,16);
  // lantern top
  ctx.fillStyle=C.stoneL;
  ctx.fillRect(sx2+14,sy-20,7,5);
  ctx.fillRect(sx2+15,sy-21,5,1);
  // flame
  ctx.fillStyle=C.amber;
  ctx.globalAlpha=flicker;
  ctx.beginPath();
  ctx.moveTo(sx2+17.5,sy-17);
  ctx.quadraticCurveTo(sx2+15,sy-20,sx2+17.5,sy-22);
  ctx.quadraticCurveTo(sx2+20,sy-20,sx2+17.5,sy-17);
  ctx.fill();
  ctx.globalAlpha=1;

  // bench
  ctx.fillStyle=C.stoneHL;
  ctx.beginPath();
  ctx.moveTo(sx2,sy-4);ctx.lineTo(sx2+36,sy-4);ctx.lineTo(sx2+34,sy-2);ctx.lineTo(sx2+2,sy-2);
  ctx.fill();
  ctx.fillStyle=C.stoneL;
  ctx.fillRect(sx2+2,sy-2,32,2);
  // legs
  ctx.fillStyle=C.stone;
  ctx.fillRect(sx2+4,sy,3,4);
  ctx.fillRect(sx2+29,sy,3,4);

  addBloom(bx+18,by-20,.6,C.amber);
}

// ── HUD ─────────────────────────────────────────────────────
function drawHUD(t){
  // HP — soul vessels (Hollow Knight style)
  for(let i=0;i<player.maxHp;i++){
    const hx=10+i*12,hy=8;
    // vessel outline
    ctx.strokeStyle=i<player.hp?C.soul:C.cave2;
    ctx.lineWidth=1;
    ctx.beginPath();
    ctx.moveTo(hx+4,hy);ctx.lineTo(hx+8,hy+4);ctx.lineTo(hx+4,hy+8);ctx.lineTo(hx,hy+4);
    ctx.closePath();
    ctx.stroke();
    // fill
    if(i<player.hp){
      ctx.fillStyle=C.soul;
      ctx.fill();
      // inner highlight
      ctx.fillStyle="rgba(255,255,255,.25)";
      ctx.fillRect(hx+3,hy+2,2,2);
    }
  }

  // Soul meter
  const smx=10,smy=20,smw=45,smh=4;
  ctx.fillStyle=C.cave2;
  ctx.beginPath();
  ctx.roundRect(smx,smy,smw,smh,2);
  ctx.fill();
  if(player.soul>0){
    ctx.fillStyle=C.byndr;
    ctx.beginPath();
    ctx.roundRect(smx,smy,smw*(player.soul/player.maxSoul),smh,2);
    ctx.fill();
  }

  // Sequence
  ctx.fillStyle=C.amber;
  ctx.font="bold 6px monospace";
  ctx.fillText(`SEQ ${player.sequence}`,10,34);
  ctx.fillStyle=C.soul;
  ctx.fillText(`${player.fragments}/3`,48,34);

  // bench prompt
  if(player.nearBench&&!player.dead){
    ctx.textAlign="center";
    ctx.fillStyle=C.amber;
    ctx.globalAlpha=.7+Math.sin(t*.06)*.2;
    ctx.font="6px monospace";
    ctx.fillText("[DOWN] SAVE",W/2,H-18);
    if(player.hp<player.maxHp&&player.soul>=30)
      ctx.fillText("[HOLD DOWN] HEAL",W/2,H-10);
    ctx.globalAlpha=1;
    ctx.textAlign="left";
  }
}

// ── post-processing ─────────────────────────────────────────
function postProcess(){
  // vignette
  const grad=ctx.createRadialGradient(W/2,H/2,W*.25,W/2,H/2,W*.65);
  grad.addColorStop(0,"rgba(0,0,0,0)");
  grad.addColorStop(1,"rgba(0,0,0,.55)");
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,W,H);

  // slight blue color wash
  ctx.globalCompositeOperation="multiply";
  ctx.fillStyle="rgba(20,25,50,.1)";
  ctx.fillRect(0,0,W,H);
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
  tiles=[]; entities=[]; soulFragments=[]; benches=[]; spikes=[];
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

  // collision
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

  // landing effect
  if(player.grounded&&!player.wasGrounded&&player.vy>=0){
    player.landTimer=6;sfx("land");
    emitP(player.x+5,player.y+14,5,"#2a3358",1,10,1.5);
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

  // animation
  if(player.dashing)player.state="dash";
  else if(player.attacking)player.state="attack";
  else if(player.landTimer>3)player.state="land";
  else if(!player.grounded&&player.vy<0)player.state="jump";
  else if(!player.grounded)player.state="fall";
  else if(Math.abs(player.vx)>.1)player.state="run";
  else player.state="idle";

  player.animTimer++;
  const spd2=player.state==="run"?5:player.state==="idle"?1:8;
  if(player.state==="run"){
    player.frame=(player.animTimer%20)/20*Math.PI*2; // continuous for smooth leg cycle
  } else if(player.state==="attack"){
    player.frame=player.atkTimer/player.atkDur;
  } else {
    player.frame=player.animTimer;
  }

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

  // player attack hit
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
  grad.addColorStop(0,"#040610");grad.addColorStop(.5,C.cave1);grad.addColorStop(1,C.cave2);
  ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);

  // stalactites
  for(let i=0;i<12;i++)drawStalactite(20+i*42,0,8+Math.sin(i*2)*3,25+Math.sin(i*3)*15,"#080c1a");

  // ground
  ctx.fillStyle=C.ground;ctx.fillRect(0,H-35,W,35);
  ctx.fillStyle=C.stoneHL;ctx.fillRect(0,H-37,W,2);

  // mushrooms
  for(let i=0;i<6;i++){
    const mx=40+i*75,color=[C.soul,C.teal,C.byndr][i%3];
    drawBgMushroom(mx,H-38,6+i%3*2,color,.3);
  }

  // particles
  for(let i=0;i<25;i++){
    const px2=((i*73+t*.4)%W),py=40+Math.sin(t*.025+i)*50+i*7;
    ctx.globalAlpha=(.2+Math.sin(t*.04+i*2)*.15);
    ctx.fillStyle=[C.soul,C.byndr,C.amber][i%3];
    ctx.beginPath();ctx.arc(px2,py,1.2,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;

  // title
  ctx.textAlign="center";
  ctx.fillStyle=C.shadow;ctx.font="bold 22px monospace";
  ctx.fillText("SEQUENCE",W/2+1,H/2-32+1);ctx.fillText("ZERO",W/2+1,H/2-10+1);
  ctx.fillStyle=C.soul;ctx.fillText("SEQUENCE",W/2,H/2-32);
  ctx.fillStyle=C.amber;ctx.fillText("ZERO",W/2,H/2-10);

  ctx.font="7px monospace";ctx.fillStyle=C.byndr;
  ctx.fillText("A BEYONDER'S DESCENT INTO THE NIGHTMARE",W/2,H/2+8);

  if(Math.floor(t/30)%2===0){ctx.fillStyle=C.text;ctx.font="6px monospace";ctx.fillText("PRESS ANY KEY",W/2,H/2+30);}

  ctx.fillStyle=C.dim;ctx.font="5px monospace";
  ctx.fillText("Z JUMP  ·  X ATTACK  ·  C DASH  ·  ARROWS MOVE",W/2,H/2+45);
  ctx.fillText("HOLLOW KNIGHT × LOTM × SHADOW SLAVE",W/2,H-10);
  ctx.textAlign="left";

  postProcess();
}

function drawDeath(){
  if(!player.dead)return;
  ctx.fillStyle=`rgba(4,6,16,${Math.min(player.deathTimer/60,.6)})`;ctx.fillRect(0,0,W,H);
  if(player.deathTimer>30){
    ctx.textAlign="center";ctx.fillStyle=C.crimson;ctx.font="bold 12px monospace";
    ctx.fillText("SHADE LOST",W/2,H/2-5);
    ctx.fillStyle=C.dim;ctx.font="6px monospace";ctx.fillText("returning to last save...",W/2,H/2+12);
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

    // tiles
    const sx=Math.floor(cam.x/TILE)-1,ex=Math.ceil((cam.x+W)/TILE)+1;
    const sy=Math.floor(cam.y/TILE)-1,ey=Math.ceil((cam.y+H)/TILE)+1;
    for(let y=Math.max(0,sy);y<Math.min(LEVEL_H,ey);y++)
      for(let x=Math.max(0,sx);x<Math.min(LEVEL_W,ex);x++)
        drawTile(x,y,x*TILE-Math.round(cam.x),y*TILE-Math.round(cam.y));

    drawDecorations(gameTime);
    for(const b of benches)drawBench(b.x,b.y,gameTime);
    for(const f of soulFragments)if(!f.collected)drawSoulFragment(f.x,f.y,gameTime,f.bob);
    entities.forEach(e=>drawEnemy(e,gameTime));

    // player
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
    renderBloom();
    postProcess();
    drawHUD(gameTime);
    drawDeath();
    if(gameState==="victory")drawVictory(gameTime);
  }
  ctx.restore();
}

(function loop(){update();render();requestAnimationFrame(loop);})();
