// r222 chars/UI/audio slice (harness measurements, NOT live play or
// real-speaker listening): fuller silhouette at identical triangles,
// walk sole no longer penetrates, wheel/gear fingertips closer to
// rim tube / knob surface, bigger thumb buttons with declared
// no-overlap arithmetic at 360px, declared audio levels and engine
// spectrum energy shifted into phone-speaker range.
// Run: node tests/r222-chars-ui-audio.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BONES, FINGERS, buildPersonGeometry, makeBoneRig, poseWalk, poseIdle }
  from '../src/characters/person.mjs';
import { poseDriver, DRIVE_SEAT, DRIVE_WHEEL, gearKnobPos }
  from '../src/characters/drive-pose.mjs';
import { createAudioEngine, AUDIO_LEVELS } from '../src/ui/touha/audio-engine.mjs';
import { TOUCH_CONTROLS_CSS } from '../src/ui/touha/touch-controls.mjs';
import { TOUHA_HUD_CSS } from '../src/ui/touha/hud.mjs';

const mul=(A,B)=>A.map(r=>B[0].map((_,j)=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j]));
const rot=e=>{const cx=Math.cos(e.x),sx=Math.sin(e.x),cy=Math.cos(e.y),sy=Math.sin(e.y),cz=Math.cos(e.z),sz=Math.sin(e.z);
 return mul([[1,0,0],[0,cx,-sx],[0,sx,cx]],mul([[cy,0,sy],[0,1,0],[-sy,0,cy]],[[cz,-sz,0],[sz,cz,0],[0,0,1]]));};
function fk(bones){const pos={},R={};for(const [name,parent,p] of BONES){
 const pp=parent?BONES.find(b=>b[0]===parent)[2]:[0,0,0];
 const local=name==='hips'?[bones.hips.position.x||0,bones.hips.position.y,0]:[p[0]-pp[0],p[1]-pp[1],p[2]-pp[2]];
 const lr=rot(bones[name].rotation);
 if(!parent){pos[name]=local;R[name]=lr;}else{const Rp=R[parent];
  pos[name]=pos[parent].map((v,i)=>v+Rp[i][0]*local[0]+Rp[i][1]*local[1]+Rp[i][2]*local[2]);R[name]=mul(Rp,lr);}}
 return {pos,R};}
const rig=()=>({userData:{bones:makeBoneRig(),baseHipsY:0.94,height:1.76,seed:7}});
const SY=1.76/1.72, toCar=q=>[DRIVE_SEAT.x-SY*q[0],DRIVE_SEAT.y+SY*q[1],DRIVE_SEAT.z-SY*q[2]];
const tipCar=(W,j,len)=>toCar([W.pos[j][0]+W.R[j][0][1]*-len,
  W.pos[j][1]+W.R[j][1][1]*-len, W.pos[j][2]+W.R[j][2][1]*-len]);

// --- geometry: same triangles, fuller chest/arm ---
const g=buildPersonGeometry({});
assert.equal(g.triangles,6030,'high tris unchanged');
assert.equal(buildPersonGeometry({detail:'low'}).triangles,3908,'low tris unchanged');
let chestX=0,armX=0;
for(let i=0;i<g.positions.length;i+=3){const x=g.positions[i],y=g.positions[i+1],z=g.positions[i+2];
 if(y>1.26&&y<1.30&&Math.abs(z)<0.02&&Math.abs(x)<0.19)chestX=Math.max(chestX,Math.abs(x));
 if(y>1.02&&y<1.06)armX=Math.max(armX,Math.abs(x));}
assert.ok(chestX>0.172,`chest fuller ${chestX} (r221 0.171)`);
assert.ok(armX>0.248,`forearm fuller ${armX} (r221 0.247)`);
console.log(`geometry tris=${g.triangles} chest=${chestX.toFixed(3)} forearmX=${armX.toFixed(3)}`);

// --- walk sole: was -17mm at amp1.12/speed1.4 ---
let soleMin=9;
for(let i=0;i<360;i++){const p=rig();poseWalk(p,i/360*Math.PI*2,1.12,{speed:1.4});
 const {pos,R}=fk(p.userData.bones);
 for(const s of ['L','R']){const f=pos['foot'+s];
  soleMin=Math.min(soleMin,f[1]+R['foot'+s][1][1]*-0.075+R['foot'+s][1][2]*0.21,
   f[1]+R['foot'+s][1][1]*-0.075+R['foot'+s][1][2]*-0.05);}}
assert.ok(soleMin>=-0.002,`sole penetration ${(soleMin*1000).toFixed(0)}mm (was -17)`);
console.log(`walk soleMin=${(soleMin*1000).toFixed(0)}mm (was -17mm)`);

// --- idle livelier ---
let prev=null,handPath=0;
for(let i=0;i<=240;i++){const p=rig();poseIdle(p,i/20);const {pos}=fk(p.userData.bones);
 if(prev)handPath+=Math.hypot(pos.handL[0]-prev[0],pos.handL[1]-prev[1],pos.handL[2]-prev[2]);
 prev=[...pos.handL];}
assert.ok(handPath>0.34,`idle hand path ${handPath.toFixed(3)} (was 0.334)`);
console.log(`idle12s handPath=${handPath.toFixed(3)}m (was 0.334)`);

// --- grips: rim tube centre / knob centre (knob radius 31mm) ---
const rimDist=pt=>{const dx=pt[0]-DRIVE_WHEEL.x,dy=pt[1]-DRIVE_WHEEL.y,dz=pt[2]-DRIVE_WHEEL.z;
 const ly=dy*Math.cos(0.42)-dz*Math.sin(0.42),n=dy*Math.sin(0.42)+dz*Math.cos(0.42);
 return Math.hypot(Math.hypot(dx,ly)-DRIVE_WHEEL.radius,n);};
let rimMax=0,rimSum=0,rimN=0,thumbMax=0;
for(const steer of [-1,-0.5,0,0.5,1]){const p=rig();poseDriver(p,steer,0,{t:0});
 const W=fk(p.userData.bones);
 for(const side of ['L','R']){for(const [fname,,lens] of FINGERS){
   const d=rimDist(tipCar(W,fname+'3'+side,lens[2]))*1000;
   rimMax=Math.max(rimMax,d);rimSum+=d;rimN++;}
  thumbMax=Math.max(thumbMax,rimDist(tipCar(W,'thumb3'+side,0.03))*1000);}}
assert.ok(rimMax<=47,`rim tip max ${rimMax.toFixed(0)}mm (was 50)`);
assert.ok(rimSum/rimN<28,`rim tip mean ${(rimSum/rimN).toFixed(1)}mm (was ~29.4)`);
assert.ok(thumbMax<=36,`wheel thumb max ${thumbMax.toFixed(0)}mm (was 40)`);
let knobMax=0,knobSurf=0,knobN=0;
for(const gear of [-1,1,2,3,4,5]){const p=rig();poseDriver(p,-0.8,1,{t:0,gear});
 const W=fk(p.userData.bones),k=gearKnobPos(gear);
 for(const [fname,,lens] of FINGERS){const c=tipCar(W,fname+'3L',lens[2]);
  const d=Math.hypot(c[0]-k.x,c[1]-k.y,c[2]-k.z)*1000;
  knobMax=Math.max(knobMax,d);knobSurf+=Math.abs(d-31);knobN++;}}
assert.ok(knobMax<=49,`knob tip max ${knobMax.toFixed(0)}mm (was 55)`);
console.log(`grip rim mean=${(rimSum/rimN).toFixed(1)} max=${rimMax.toFixed(0)} thumbMax=${thumbMax.toFixed(0)} knobMax=${knobMax.toFixed(0)} knobSurfErrMean=${(knobSurf/knobN).toFixed(1)}mm`);

// --- UI: bigger thumbs, no overlap at 360x640 portrait ---
assert.ok(TOUCH_CONTROLS_CSS.includes('r222 أزرار إبهام أكبر'));
assert.ok(TOUCH_CONTROLS_CSS.includes('calc(64px*var(--td-scale,1))'));
assert.ok(TOUCH_CONTROLS_CSS.includes('height:calc(var(--td-main)*84/64)'));
const leftW=64*2+7, rightW=52*3+7*2, centre=360-16-leftW-rightW;
assert.ok(centre>=32,`centre gap ${centre}px at 360`);
assert.ok(10+84+7+52<=161-8,'right cluster top clears minimap bottom161 by 8');
assert.ok(10+64+7+52+7+52<=202-8,'left cluster top clears speed bottom202 by 8');
const idx=readFileSync(new URL('../index.html',import.meta.url),'utf8');
for(const css of [idx,TOUHA_HUD_CSS]){
 assert.ok(css.includes('r222 واجهة رئيسية مقنعة'),'start layer mirrored');
 assert.ok(css.includes('#startBtn{min-height:72px'),'start button 72px');}
console.log(`ui portrait main=64 gas=84 brake=74 small=52 centreGap=${centre}px@360`);

// --- audio: declared levels + spectrum in phone range (fake ctx) ---
assert.equal(AUDIO_LEVELS.hornPulse,0.185);
assert.ok(AUDIO_LEVELS.indicatorOn>AUDIO_LEVELS.indicatorOff,'tick louder than tack');
const rec={oscs:[],gains:[],waves:[]};
const param=()=>({value:0,events:[],setValueAtTime(v){this.value=v;this.events.push(v);},
 exponentialRampToValueAtTime(v){this.events.push(v);},
 setTargetAtTime(v){this.value=v;this.events.push(v);},cancelScheduledValues(){}});
const node=kind=>({kind,connectedTo:[],connect(t){this.connectedTo.push(t);},disconnect(){},
 gain:param(),frequency:param(),Q:param()});
class FakeAC{constructor(){this.state='running';this.currentTime=10;
  this.destination=node('destination');this.sampleRate=44100;}
 createGain(){const g=node('gain');rec.gains.push(g);return g;}
 createBiquadFilter(){return{...node('filter'),type:''};}
 createOscillator(){const o={...node('osc'),type:'',detune:param(),wave:null,
   setPeriodicWave(w){this.wave=w;},start(){},stop(){}};rec.oscs.push(o);return o;}
 createBufferSource(){return{...node('buffer'),buffer:null,loop:false,playbackRate:param(),start(){},stop(){}};}
 createBuffer(ch,len){return{getChannelData:()=>new Float32Array(len)};}
 createWaveShaper(){return{...node('shaper'),curve:null,oversample:''};}
 createDynamicsCompressor(){return{...node('comp'),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()};}
 createPeriodicWave(real,imag){const w={real,imag};rec.waves.push(w);return w;}
 addEventListener(){} resume(){return Promise.resolve();}
 close(){this.state='closed';return Promise.resolve();}}
globalThis.AudioContext=FakeAC;
const eng=createAudioEngine({maxVoices:8,volume:0.8});
eng.unlock();
eng.setEngine(0.1,0.2,{gear:1});
assert.ok(rec.waves.length>=1,'engine periodic wave captured');
const imag=rec.waves[0].imag;
let ePhone=0,eAll=0; // idle f0=30+0.1*136.7~=44Hz; phone band 200-900Hz = n 5..20
for(let n=1;n<imag.length;n++){const e=imag[n]*imag[n];eAll+=e;
 if(n>=5&&n<=20)ePhone+=e;}
const share=ePhone/eAll;
assert.ok(share>0.30,`engine phone-band energy share ${share.toFixed(3)}`);
eng.horn();
const hornGains=rec.gains.flatMap(g=>g.gain.events);
console.log(`audio levels engineIdle=${AUDIO_LEVELS.engineIdle} hornPulse=${AUDIO_LEVELS.hornPulse} hornHeld=${AUDIO_LEVELS.hornHeld} indicator=${AUDIO_LEVELS.indicatorOn}/${AUDIO_LEVELS.indicatorOff} radioBus=${AUDIO_LEVELS.radioBus} phoneBandShare=${share.toFixed(3)}`);
delete globalThis.AudioContext;
console.log('r222 chars-ui-audio PASS');
