// مقاطع Quaternius UAL المُعاد توجيهها (seq944): حدود مفاصل وأرض ولوب
import assert from 'node:assert/strict';
import { CLIPS, CLIP_BONES, poseClip, clipDuration, maskOf, MASK_UPPER, MASK_LEFT_UPPER, MASK_TORSO_HEAD, talkEnvelope, oneShotEnvelope, interactCrouch, applyInteractCrouch, groundGrab, groundCanLocal, groundAnchorBlend, faceYaw, fixingWheelTarget, fixingStance, fixingLowestLug, FIXING_LUG_RADIUS, FIXING_JAW_Z, FIXING_JAW_TARGET_Z, FIXING_MOUTH_X, FIXING_MOUTH_TARGET_X, FIXING_MOUTH_TARGET_Y, FIXING_LIFT_FOREARM_X, FIXING_LIFT_HAND_X, FIXING_LIFT_DIP, FIXING_LIFT_DIP_PULL, FIXING_LIFT_DIP_T0, FIXING_LIFT_DIP_T1, FIXING_LIFT_BOOST, FIXING_LIFT_BOOST_XCOMP, FIXING_LIFT_BOOST_PUSH, FIXING_LIFT_BOOST_T0, FIXING_LIFT_BOOST_T1, FIXING_LIFT_BOOST_EDGE, FIXING_MOUTH_GAIN, FIXING_MOUTH_CLIP, FIXING_MOUTH_BUILD_EXTRA, FIXING_MOUTH_DEPTH_EXTRA_FRAC, FIXING_MOUTH_SLIM_EXTRA, FIXING_LIFT_BOOST2, FIXING_LIFT_BOOST2_XCOMP, FIXING_LIFT_BOOST2_T0, FIXING_LIFT_BOOST2_T1, FIXING_LIFT_BOOST2_EDGE, FIXING_MOUTH_LATE_EXTRA, FIXING_MOUTH_LATE_T0, FIXING_MOUTH_LATE_T1, FIXING_MOUTH_LATE_EDGE, FIXING_LIFT_BUILD_SLIM, FIXING_LIFT_BUILD_HEAVY, FIXING_LIFT_BUILD_XCOMP, FIXING_LIFT_BUILD_PUSH, FIXING_LIFT_HEAVY_T0, FIXING_LIFT_HEAVY_T1, FIXING_LIFT_HEAVY_EDGE_IN, FIXING_LIFT_HEAVY_EDGE_OUT, FIXING_LIFT_TROUGH, FIXING_LIFT_TROUGH_BUILD_ZERO, FIXING_LIFT_TROUGH_BUILD_SPAN, FIXING_MOUTH_EXIT, FIXING_MOUTH_EXIT_BUILD_SLOPE, FIXING_MOUTH_EXIT_T0, FIXING_MOUTH_EXIT_T1, FIXING_MOUTH_EXIT_EDGE, FIXING_JAW_EXIT_PULL, FIXING_LIFT_EXIT, FIXING_MOUTH_EXIT_TAIL, FIXING_JAW_EXIT_TAIL_PULL, FIXING_LIFT_HEAVY_ENTRY, FIXING_LIFT_HEAVY_ENTRY_T0, FIXING_LIFT_HEAVY_ENTRY_T1, FIXING_LIFT_HEAVY_ENTRY_EDGE, FIXING_JAW_HEAVY_ENTRY_PULL, FIXING_LIFT_SHOULDER, FIXING_MOUTH_SHOULDER, FIXING_LIFT_SHOULDER_T0, FIXING_LIFT_SHOULDER_T1, FIXING_LIFT_SHOULDER_EDGE_IN, FIXING_LIFT_SHOULDER_EDGE_OUT, FIXING_LIFT_SHOULDER_BUILD_LO, FIXING_MOUTH_ENTRY, FIXING_MOUTH_ENTRY_T0, FIXING_MOUTH_ENTRY_T1, FIXING_MOUTH_ENTRY_EDGE_IN, FIXING_MOUTH_ENTRY_EDGE_OUT, FIXING_ARM_CR_W, FIXING_ARM_CR_T0, FIXING_ARM_CR_EDGE_IN, FIXING_ARM_CR_T1, FIXING_ARM_CR_EDGE_OUT, FIXING_ARM_CR_ENTRY_W, FIXING_ARM_CR_ENTRY_T0, FIXING_ARM_CR_ENTRY_EDGE_IN, FIXING_ARM_CR_ENTRY_T1, FIXING_ARM_CR_ENTRY_EDGE_OUT, FIXING_APPROACH_CENTRE_LIFT, FIXING_APPROACH_CENTRE_PULL, FIXING_APPROACH_CENTRE_T0, FIXING_APPROACH_CENTRE_EDGE, FIXING_APPROACH_CENTRE_T1, FIXING_APPROACH_CENTRE_HEAVY_TAIL, FIXING_TORSO_YAW, FIXING_TORSO_YAW_BUILD_SLOPE, FIXING_TORSO_YAW_CAP, FIXING_TORSO_YAW_SPINE_FRAC, FIXING_TORSO_YAW_T0, FIXING_TORSO_YAW_T1, FIXING_TORSO_YAW_EDGE, FIXING_TORSO_YAW_SLIM_T1_SHIFT, FIXING_TORSO_YAW_SLIM_EDGE_ADD, FIXING_MOUTH_DIP, FIXING_MOUTH_DIP_T0, FIXING_MOUTH_DIP_T1, FIXING_MOUTH_DIP_EDGE, FIXING_JAW_DIP_COUPLING, FIXING_MOUTH_DIP_SLIM_SCALE, FIXING_LIFT_DIP_COUPLING, FIXING_MOUTH_SOFT_K, FIXING_MOUTH_SLIM_MID, FIXING_MOUTH_SLIM_MID_T0, FIXING_MOUTH_SLIM_MID_T1, FIXING_MOUTH_SLIM_MID_EDGE, FIXING_MOUTH_SLIM_MID_BUILD_HI, FIXING_MOUTH_SLIM_MID_BUILD_SPAN, FIXING_MOUTH_HEAVY_MID, FIXING_MOUTH_HEAVY_MID_BUILD_LO, FIXING_MOUTH_HEAVY_MID_BUILD_SPAN, FIXING_MOUTH_HEAVY_MID_T0, FIXING_MOUTH_HEAVY_MID_T1, FIXING_MOUTH_HEAVY_MID_EDGE, FIXING_TORSO_YAW_NECK_FRAC, FIXING_TORSO_YAW_HEAD_FRAC, FIXING_TORSO_YAW_ARM_L_FRAC, FIXING_JAW_COUPLING, FIXING_JAW_CAP_COUPLING, FIXING_JAW_BUILD_COMP_HI, FIXING_JAW_BUILD_COMP_LO, FIXING_JAW_EARLY_BOOST, FIXING_JAW_LATE_PULL, FIXING_JAW_AFFINE_A, FIXING_JAW_AFFINE_B, FIXING_JAW_PEAK_PULL, FIXING_JAW_ALIGN_BOOST, FIXING_JAW_ALIGN_GATE, FIXING_JAW_ALIGN_WIDTH, FIXING_JAW_ALIGN_BUILD_HERO, FIXING_JAW_ALIGN_BUILD_ZERO, FIXING_STANCE_OUT, FIXING_STANCE_MAX, snapshotLeftArm, blendLeftArm, gripCanPos, WRENCH_CURL, WRENCH_THUMB } from '../src/characters/clips.mjs';
import { BONES, makeBoneRig, poseWalk, poseIdle, buildJerrycanGeometry, buildWrenchGeometry, WRENCH_GRIP, FINGERS, buildPersonGeometry, buildJointX } from '../src/characters/person.mjs';

const rest = {}; for (const [n,p,pos] of BONES) rest[n] = {p,pos};
function rot(e,v){ let [x,y,z]=v; const [ex,ey,ez]=e;
  let c=Math.cos(ez),s=Math.sin(ez); [x,y]=[x*c-y*s,x*s+y*c];
  c=Math.cos(ey);s=Math.sin(ey); [x,z]=[x*c+z*s,-x*s+z*c];
  c=Math.cos(ex);s=Math.sin(ex); [y,z]=[y*c-z*s,y*s+z*c]; return [x,y,z]; }
function fk(bones, hipsPos){
  const world={};
  for(const [n,p,pos] of BONES){
    const e=[bones[n].rotation.x,bones[n].rotation.y,bones[n].rotation.z];
    if(!p){ world[n]={pos:hipsPos,chain:[e]}; continue; }
    const pp=rest[p].pos; let v=[pos[0]-pp[0],pos[1]-pp[1],pos[2]-pp[2]];
    for(const ce of [...world[p].chain].reverse()) v=rot(ce,v);
    world[n]={pos:world[p].pos.map((a,k)=>a+v[k]),chain:[...world[p].chain,e]};
  }
  return world;
}
const person = () => ({ userData:{ bones:makeBoneRig(), baseHipsY:0.94 } });
// نقاط نعل الحذاء من footProfile: كعب/مشط/طرف بإزاحة عن الكاحل
function solePts(w, side){
  const out={};
  for (const [k,off] of Object.entries({heel:[0,-0.08,-0.06],
      ball:[0,-0.08,0.12], toe:[0,-0.067,0.188]})){
    let v=[...off];
    for (const e of [...w['foot'+side].chain].reverse()) v=rot(e,v);
    out[k]=w['foot'+side].pos.map((a,i)=>a+v[i]);
  }
  return out;
}
let worst={};
for (const [name,clip] of Object.entries(CLIPS)){
  assert.ok(clip.dur>0 && clip.frames.length>=8, `${name} dur/frames`);
  assert.equal(clipDuration(name), clip.dur);
  for (const row of clip.frames){ assert.equal(row.length, CLIP_BONES.length*3);
    for (const v of row) assert.ok(Number.isFinite(v), `${name} finite`); }
  // لوب: أول وآخر إطار متقاربان في المقاطع الدورية
  if (!['sitEnter','sitExit','interact','pickUp','fixing'] /* fixing أحادي لا لوب */.includes(name)){
    let jump=0; const A=clip.frames[0], B=clip.frames.at(-1);
    for(let i=0;i<A.length;i++) jump=Math.max(jump,Math.abs(A[i]-B[i]));
    assert.ok(jump<0.35, `${name} loop jump ${jump}`);
    worst[name+'LoopJump']=+jump.toFixed(3);
  }
  // عينة كثيفة: قدم لا تغوص، حوض في مدى معقول، لا قفزات بين عينات
  let minFoot=9, prev=null, maxStep=0;
  // كثافة عيّنة ثابتة زمنيًا (~46/ث): مقطع أطول (fixing r249
  // 6.3ث) لا يُعاقب بخطوة عيّنة أكبر زمنيًا لا حركيًا
  const NS = Math.max(240, Math.round(clip.dur * 46));
  for(let s=0;s<=NS;s++){
    const p=person(); poseClip(p,name,clip.dur*s/NS,{loop:false});
    const w=fk(p.userData.bones,[p.userData.bones.hips.position.x,
      p.userData.bones.hips.position.y,p.userData.bones.hips.position.z]);
    minFoot=Math.min(minFoot,w.footL.pos[1],w.footR.pos[1]);
    const hy=p.userData.bones.hips.position.y;
    assert.ok(hy>0.35&&hy<1.05, `${name} hipsY ${hy}`);
    const cur=CLIP_BONES.flatMap(bn=>[p.userData.bones[bn].rotation.x,
      p.userData.bones[bn].rotation.y,p.userData.bones[bn].rotation.z]);
    if(prev) for(let i=0;i<cur.length;i++)
      maxStep=Math.max(maxStep,Math.abs(cur[i]-prev[i]));
    prev=cur;
  }
  // fixing كاحل ركوعه 0.019 بأصابع مزروعة: حارسه نعل لا كاحل (أدناه)
  if (name!=='fixing')
    assert.ok(minFoot>0.02, `${name} foot penetration ankleY=${minFoot}`);
  // fixing: أويلر ذراع قرب gimbal خطوته 0.27 لكن موضع اليد متصل
  // (حارس يد أدناه)، فالحد له وحده 0.30 لا إخفاء لقفزة موضع
  assert.ok(maxStep<(name==='fixing'?0.30:0.25), `${name} sample step ${maxStep}`);
  worst[name+'MinAnkleY']=+minFoot.toFixed(3);
}
// إشارات المشي على اتفاقية الكود: فخذ أمامي x سالب، ركبة x موجب، ذراع L z سالب
{
  const p=person(); let thighMin=9,shinMax=-9,armZ=0;
  for(let s=0;s<60;s++){ poseClip(p,'walk',CLIPS.walk.dur*s/60);
    thighMin=Math.min(thighMin,p.userData.bones.thighL.rotation.x);
    shinMax=Math.max(shinMax,p.userData.bones.shinL.rotation.x);
    armZ+=p.userData.bones.upperArmL.rotation.z; }
  assert.ok(thighMin<-0.3,`walk thigh swing ${thighMin}`);
  assert.ok(shinMax>0.5&&shinMax<1.8,`walk knee ${shinMax}`);
  assert.ok(armZ/60<0,`walk armL abduction sign ${armZ/60}`);
}
// مزج من poseWalk: blend=0 لا يغير، blend=0.5 بينهما
{
  const p=person(); p.userData.gait=undefined;
  poseWalk(p,1.0,1); const before=p.userData.bones.thighL.rotation.x;
  poseClip(p,'walk',0.3,{blend:0});
  assert.equal(p.userData.bones.thighL.rotation.x,before);
  poseClip(p,'walk',0.3,{blend:0.5});
  assert.ok(Number.isFinite(p.userData.bones.thighL.rotation.x));
}
// جلوس وسواقة: فخذ أفقي تقريبًا وحوض منخفض
for (const name of ['sitIdle','driving']){
  const p=person(); poseClip(p,name,0.4);
  assert.ok(p.userData.bones.hips.position.y<0.65,`${name} seat hips`);
  assert.ok(Math.abs(p.userData.bones.thighL.rotation.x)>0.9,`${name} thigh horizontal`);
}
// 14:42 قناع عظام + دلتا + نوبات كلام (توصيل راكب/سائق/منتظر)
{
  // قناع علوي: ساقان وحوض وأصابع لا تُمس إطلاقًا
  const p=person();
  for (const bn of CLIP_BONES) Object.assign(p.userData.bones[bn].rotation,{x:0.11,y:-0.07,z:0.05});
  Object.assign(p.userData.bones.hips.position,{x:0.02,y:0.315,z:-0.1});
  const legBefore={...p.userData.bones.thighL.rotation};
  const fingerBefore=p.userData.bones.index1R.rotation.z;
  poseClip(p,'sitTalk',0.7,{delta:true,hips:false,fingers:false,boneMask:MASK_UPPER,blend:0.55});
  assert.deepEqual({...p.userData.bones.thighL.rotation},legBefore,'mask legs untouched');
  assert.equal(p.userData.bones.index1R.rotation.z,fingerBefore,'fingers untouched');
  assert.equal(p.userData.bones.hips.position.y,0.315,'hips pos untouched');
  assert.ok(Math.abs(p.userData.bones.upperArmL.rotation.z-0.05)>0.001,'upper arm moved');
  // دلتا متوسطها صفر تقريبًا على لوب كامل: لا انجراف وضعية
  const q=person(); const start=q.userData.bones.head.rotation.x;
  let sum=0; const N=120;
  for(let i=0;i<N;i++){ const r=person();
    poseClip(r,'sitTalk',CLIPS.sitTalk.dur*i/N,{delta:true,hips:false,fingers:false,boneMask:MASK_UPPER,blend:1});
    sum+=r.userData.bones.upperArmL.rotation.z; }
  assert.ok(Math.abs(sum/N)<0.02,`delta mean ~0 got ${sum/N}`);
  // قناع جذع/رأس للسائق: ذراعان لا تُمسا
  const d=person(); const armBefore=d.userData.bones.upperArmR.rotation.x;
  poseClip(d,'driving',0.4,{delta:true,hips:false,fingers:false,boneMask:MASK_TORSO_HEAD,blend:0.9});
  assert.equal(d.userData.bones.upperArmR.rotation.x,armBefore,'driver arms untouched');
  assert.equal(maskOf(['nope']),0,'maskOf unknown=0');
  // نوبات الكلام: فيها كلام وسكوت، وبلا قفزات
  let mx=0,mn=1,prev=null,maxJump=0;
  for(let i=0;i<=2000;i++){ const v=talkEnvelope(i*0.02,3);
    mx=Math.max(mx,v); mn=Math.min(mn,v);
    if(prev!==null) maxJump=Math.max(maxJump,Math.abs(v-prev)); prev=v; }
  assert.ok(mx>0.95&&mn<0.05,`talk bursts ${mn}..${mx}`);
  assert.ok(maxJump<0.08,`talk envelope smooth ${maxJump}`);
  // بذور مختلفة لا تتزامن تمامًا
  let diff=0; for(let i=0;i<500;i++) diff+=Math.abs(talkEnvelope(i*0.05,1)-talkEnvelope(i*0.05,4));
  assert.ok(diff/500>0.1,'talk seeds decorrelated');
}
// 14:57 مقطعا تفاعل أحادييان للبطل: غلاف + قناع يسار + مسار يد FK
{
  for (const dur of [CLIPS.interact.dur, 1.05]) {
    assert.deepEqual([NaN,-1,0,dur/2,dur,Infinity].map(t=>oneShotEnvelope(t,dur)),
      [0,0,0,1,0,0], `oneShot ends dur=${dur}`);
    let prev=0, maxJump=0;
    for (let i=0;i<=1000;i++){ const v=oneShotEnvelope(dur*i/1000,dur);
      assert.ok(v>=0&&v<=1,'oneShot range'); maxJump=Math.max(maxJump,Math.abs(v-prev)); prev=v; }
    assert.ok(maxJump<0.02,`oneShot smooth per-sample ${maxJump}`); // خطوة عينة 1-2ms وحافة 0.22ث
  }
  assert.equal(oneShotEnvelope(0.5,0),0,'oneShot dur0');
  assert.equal(oneShotEnvelope(0.5,NaN),0,'oneShot durNaN');
  // قناع اليسار: ساقان ويمين وحوض لا تُمس، ويسار تتحرك
  const q=person();
  for (const bn of CLIP_BONES) Object.assign(q.userData.bones[bn].rotation,{x:0.09,y:0.03,z:-0.04});
  const legB={...q.userData.bones.thighR.rotation}, armRB={...q.userData.bones.upperArmR.rotation};
  poseClip(q,'interact',0.75,{loop:false,hips:false,boneMask:MASK_LEFT_UPPER,blend:0.92});
  assert.deepEqual({...q.userData.bones.thighR.rotation},legB,'left mask legs untouched');
  assert.deepEqual({...q.userData.bones.upperArmR.rotation},armRB,'left mask right arm (carry) untouched');
  assert.ok(Math.abs(q.userData.bones.upperArmL.rotation.x-0.09)>0.1,'left arm reaches');
  // مسار اليد اليسرى فوق poseIdle بالغلاف نفسه المستعمل في اللعبة
  for (const [name,dur,minPath,minY] of [['interact',CLIPS.interact.dur,1.2,1.15],['pickUp',1.05,1.25,1.05]]) {
    let path=0,prev=null,ymax=0,first=null,last=null;
    for (let i=0;i<=240;i++){ const t=dur*i/240; const pp=person(); poseIdle(pp,0);
      poseClip(pp,name,t*clipDuration(name)/dur,{loop:false,hips:false,
        boneMask:MASK_LEFT_UPPER,blend:0.92*oneShotEnvelope(t,dur)});
      const w=fk(pp.userData.bones,[pp.userData.bones.hips.position.x,
        pp.userData.bones.hips.position.y,pp.userData.bones.hips.position.z]);
      const h=w.handL.pos; if(prev)path+=Math.hypot(h[0]-prev[0],h[1]-prev[1],h[2]-prev[2]);
      prev=h; ymax=Math.max(ymax,h[1]); if(!first)first=h; last=h; }
    assert.ok(path>=minPath,`${name} hand path ${path}`);
    assert.ok(ymax>=minY,`${name} hand ymax ${ymax}`);
    assert.ok(Math.hypot(last[0]-first[0],last[1]-first[1],last[2]-first[2])<0.02,
      `${name} hand returns to base`);
    worst[name+'HandPath']=+path.toFixed(2);
  }
}

// انحناء الرفع ووش الهدف (15:12 توحة seq1014)
{
  assert.equal(interactCrouch('pickUp',0,1.05),0);
  assert.equal(interactCrouch('pickUp',1.05,1.05),0);
  assert.ok(interactCrouch('pickUp',0.28*1.05,1.05)>0.99,'crouch peak at grab');
  assert.ok(Math.abs(interactCrouch('interact',0.7,2)-0.3)<1e-9,'interact lean 0.3 peak35');
  assert.equal(interactCrouch('walk',0.5,1),0);
  assert.equal(interactCrouch('pickUp',NaN,1.05),0);
  assert.equal(interactCrouch('pickUp',0.3,0),0);
  // FK عند ذروة المسك: يد تنزل بوضوح، ركبة تنثني، قدم على الأرض
  const at=(crouch)=>{ const pp=person(); poseIdle(pp,0,{carry:'bag'});
    poseClip(pp,'pickUp',0.28*clipDuration('pickUp'),{loop:false,hips:false,
      boneMask:MASK_LEFT_UPPER,blend:0.92});
    if(crouch)applyInteractCrouch(pp,1);
    const w=fk(pp.userData.bones,[pp.userData.bones.hips.position.x,
      pp.userData.bones.hips.position.y,pp.userData.bones.hips.position.z]);
    return {pp,w}; };
  const flat=at(false), bent=at(true);
  assert.ok(bent.w.handL.pos[1]<flat.w.handL.pos[1]-0.20,
    `hand descends ${flat.w.handL.pos[1]} -> ${bent.w.handL.pos[1]}`);
  assert.ok(bent.pp.userData.bones.shinL.rotation.x>0.8,'knee bends');
  for(const f of ['footL','footR']){
    assert.ok(Math.abs(bent.w[f].pos[1]-flat.w[f].pos[1])<0.03,
      `${f} stays grounded ${flat.w[f].pos[1]} -> ${bent.w[f].pos[1]}`);
    assert.ok(bent.w[f].pos[1]>0.02,`${f} no sink`); }
  // مسح منحدر الانحناء كله: لا غوص قدم في المنتصف (هبوط منحني)
  let minAnkle=9;
  for(let i=0;i<=120;i++){ const t=1.05*i/120; const pp=person(); poseIdle(pp,0,{carry:'bag'});
    poseClip(pp,'pickUp',t*clipDuration('pickUp')/1.05,{loop:false,hips:false,
      boneMask:MASK_LEFT_UPPER,blend:0.92*oneShotEnvelope(t,1.05)});
    applyInteractCrouch(pp,interactCrouch('pickUp',t,1.05)*oneShotEnvelope(t,1.05));
    const w=fk(pp.userData.bones,[pp.userData.bones.hips.position.x,
      pp.userData.bones.hips.position.y,pp.userData.bones.hips.position.z]);
    minAnkle=Math.min(minAnkle,w.footL.pos[1],w.footR.pos[1]); }
  assert.ok(minAnkle>0.04,`crouch sweep min ankle ${minAnkle}`);
  worst.crouchSweepMinAnkle=+minAnkle.toFixed(3);
  worst.pickUpHandYFlat=+flat.w.handL.pos[1].toFixed(2);
  worst.pickUpHandYBent=+bent.w.handL.pos[1].toFixed(2);
  // وش الهدف: أقصر قوس، التفاف، قرب، NaN
  assert.ok(Math.abs(faceYaw(0,1,0,1)-Math.PI/2)<1e-9,'face +x');
  assert.ok(Math.abs(faceYaw(0,0,-1,0.5)-Math.PI/2)<1e-9,'half turn half weight');
  const wrap=faceYaw(3.1,-0.2,-1,1);
  assert.ok(wrap>3.1&&wrap<3.6,`short arc across pi ${wrap}`);
  assert.equal(faceYaw(0.7,0.1,0.1,1),0.7,'too close keeps heading');
  assert.equal(faceYaw(0.7,NaN,1,1),0.7,'NaN keeps heading');
  assert.equal(faceYaw(0.7,1,0,0),0.7,'weight0 keeps heading');
  // مسك من الأرض (15:27 توحة seq1028): أرضي حتى وقفة القبض،
  // رفع رتيب يكتمل 86% ويبقى 1، ومدخلات عدائية = صفر
  assert.equal(groundGrab('pickUp',0,1.05),0);
  assert.equal(groundGrab('pickUp',0.28*1.05,1.05),0,'grounded at grab peak');
  assert.equal(groundGrab('pickUp',0.86*1.05,1.05),1,'lift done 86%');
  assert.equal(groundGrab('pickUp',2,1.05),1,'stays lifted after dur');
  assert.equal(groundGrab('interact',0.5,2),0);
  assert.equal(groundGrab('pickUp',NaN,1.05),0);
  assert.equal(groundGrab('pickUp',0.5,0),0);
  assert.equal(groundGrab('pickUp',Infinity,1.05),0);
  let prevLift=0;
  for(let i=0;i<=200;i++){ const l=groundGrab('pickUp',1.05*i/200,1.05);
    assert.ok(l>=prevLift-1e-12 && l<=1,'lift monotonic'); prevLift=l; }
  // FK انحناء عميق عند المسك: معصم يمين قرب مقبض جركن أرضي
  // مركزه (0.35,0.16,0.13) وقمة مقبضه 0.422، وكاحل على الأرض
  const dp=person(); poseIdle(dp,0,{carry:'bag'});
  poseClip(dp,'pickUp',0.28*clipDuration('pickUp'),{loop:false,hips:false,
    boneMask:MASK_LEFT_UPPER,blend:0.92});
  applyInteractCrouch(dp,1,1);
  const db=dp.userData.bones;
  db.upperArmR.rotation.x-=0.90; db.forearmR.rotation.x+=0.16;
  db.spine.rotation.y*=0; db.chest.rotation.y*=0;
  const dw=fk(db,[db.hips.position.x,db.hips.position.y,db.hips.position.z]);
  const wrist=dw.handR.pos;
  assert.ok(Math.abs(wrist[2]-0.13)<0.06,`wrist z at handle ${wrist[2]}`);
  assert.ok(wrist[1]>0.45&&wrist[1]<0.62,`wrist y above handle ${wrist[1]}`);
  assert.ok(wrist[0]>0.18&&wrist[0]<0.32,`wrist x at handle span ${wrist[0]}`);
  assert.ok(Math.min(dw.footL.pos[1],dw.footR.pos[1])>0.04,'deep ankle grounded');
  assert.ok(db.shinR.rotation.x>1.1,'deep knee bends more');
  // تثبيت عالمي (15:42): عند الالتقاط المحلي = (0.35,0.13)
  // لأي yaw، والمشي 0.8م لا يحرك المرساة العالمية، واللف
  // 90° يعكس المحلي، والسقف يحفظ الاتجاه، وNaN = null
  for (const yaw of [0, 0.7, -2.1, Math.PI]) {
    const ax = 10 + 0.35*Math.cos(yaw) + 0.13*Math.sin(yaw);
    const az = 20 - 0.35*Math.sin(yaw) + 0.13*Math.cos(yaw);
    const loc = groundCanLocal(ax, az, 10, 20, yaw);
    assert.ok(Math.abs(loc.x-0.35)<1e-9 && Math.abs(loc.z-0.13)<1e-9,
      `anchor identity yaw=${yaw} ${loc.x},${loc.z}`);
    const walked = groundCanLocal(ax, az, 10+0.8*Math.cos(yaw), 20-0.8*Math.sin(yaw), yaw);
    // رجوع عالميًا من المحلي يعطي المرساة نفسها: انجراف صفر
    const bx = 10+0.8*Math.cos(yaw) + walked.x*Math.cos(yaw) + walked.z*Math.sin(yaw);
    const bz = 20-0.8*Math.sin(yaw) - walked.x*Math.sin(yaw) + walked.z*Math.cos(yaw);
    assert.ok(Math.hypot(bx-ax,bz-az)<1e-9,'world anchor drift zero while walking');
  }
  const turned = groundCanLocal(0.35, 0.13, 0, 0, Math.PI/2);
  assert.ok(Math.abs(turned.x+0.13)<1e-9 && Math.abs(turned.z-0.35)<1e-9,'turn 90 local');
  const capped = groundCanLocal(30, 40, 0, 0, 0, 1.2);
  assert.ok(Math.abs(Math.hypot(capped.x,capped.z)-1.2)<1e-9 && capped.dist===50,'cap keeps dir');
  assert.equal(groundCanLocal(NaN,0,0,0,0),null);
  assert.equal(groundCanLocal(0,0,0,0,Infinity),null);
  const reuse = {}; assert.equal(groundCanLocal(0.35,0.13,0,0,0,1.2,reuse),reuse,'out reused');
  assert.equal(groundAnchorBlend(0),0); assert.equal(groundAnchorBlend(0.12),0);
  assert.equal(groundAnchorBlend(0.37),1); assert.equal(groundAnchorBlend(2),1);
  assert.equal(groundAnchorBlend(NaN),1);
  let prevRel=0;
  for(let i=0;i<=100;i++){ const r=groundAnchorBlend(i/100);
    assert.ok(r>=prevRel-1e-12 && r<=1,'release monotonic'); prevRel=r; }
  worst.groundGrabWristY=+wrist[1].toFixed(3);
  worst.groundGrabWristZ=+wrist[2].toFixed(3);
}

// 15:57 شمال موازنة لا عبور بطن (توحة seq1040/1051): محاكاة
// توصيل index كاملة عبر الرفع، اليسرى تبقى جنب الجسم واليمنى
// أطراف أصابعها على المقبض لحظة القبض، والراس تلف ناحية الجركن
{
  const dur=1.05; let minLX=9, maxLX=-9, grabTip=null, headYawPeak=0;
  for(let i=0;i<=60;i++){
    const t=dur*i/60, pp=person(); poseIdle(pp,0,{carry:'bag'});
    const snap=snapshotLeftArm(pp,{});
    const w=oneShotEnvelope(t,dur);
    if(w>0.01){
      poseClip(pp,'pickUp',t*clipDuration('pickUp')/dur,
        {loop:false,hips:false,boneMask:MASK_LEFT_UPPER,blend:0.92*w});
      const crouch=interactCrouch('pickUp',t,dur)*w;
      applyInteractCrouch(pp,crouch,1);
      const bb=pp.userData.bones;
      bb.upperArmR.rotation.x-=0.90*crouch;
      bb.forearmR.rotation.x+=0.16*crouch;
      bb.spine.rotation.y*=1-crouch; bb.chest.rotation.y*=1-crouch;
      blendLeftArm(pp,snap,0.85*Math.max(crouch,groundGrab('pickUp',t,dur)*w));
      if(bb.neck)bb.neck.rotation.y=bb.neck.rotation.y*(1-crouch)+0.18*crouch;
      bb.head.rotation.y=bb.head.rotation.y*(1-crouch)+0.52*crouch;
      headYawPeak=Math.max(headYawPeak,bb.head.rotation.y);
    }
    const bb=pp.userData.bones;
    const ww=fk(bb,[bb.hips.position.x,bb.hips.position.y,bb.hips.position.z]);
    if(w>0.5){ minLX=Math.min(minLX,ww.handL.pos[0]);
      maxLX=Math.max(maxLX,ww.handL.pos[0]); }
    if(Math.abs(t/dur-0.28)<0.01) grabTip=ww.middle3R.pos;
  }
  assert.ok(maxLX<-0.20,`left wrist never crosses belly maxX=${maxLX}`);
  assert.ok(minLX>-0.48,`left wrist not flung out minX=${minLX}`);
  assert.ok(grabTip && Math.abs(grabTip[1]-0.4225)<0.03
    && grabTip[0]>0.18 && grabTip[0]<0.34
    && Math.abs(grabTip[2]-0.13)<0.04,
    `fingertip on handle at grab ${grabTip}`);
  assert.ok(headYawPeak>0.4,`head turns to can ${headYawPeak}`);
  assert.equal(blendLeftArm(person(),null,0.7),0,'blend null snap=0');
  assert.equal(blendLeftArm(person(),{},NaN),0,'blend NaN k=0');
  assert.equal(snapshotLeftArm(null),null,'snapshot null person');
  worst.leftWristMaxX=+maxLX.toFixed(3);
  worst.leftWristMinX=+minLX.toFixed(3);
}

// مقبض على Z وقبضة لا تنزلق في ذيل الرفع (توحة seq1069):
// الجركن ملفوف 90° فالمقبض على محور صف الأصابع، وموضعه
// أثناء الرفع مثبّت على المعصم FK. كل أطراف الأصابع داخل
// فراغ رجلي المقبض، وإزاحة طرف الوسطى عن مركز المقبض
// محدودة طوال الذيل لا تتأرجح كما قبل (كانت y ‏+20..+70مم).
{
  assert.equal(buildJerrycanGeometry().triangles, 72,
    'jerrycan still 6 boxes / 72 triangles');
  const dur = 1.05;
  let maxRel = 0, minRelY = 9, maxRelY = -9, tipsInGap = true;
  let minThumbCross = 9; // طرف الإبهام الممتد عابر وجه القضيب الداخلي (16:27)
  for (let i = 0; i <= 60; i++) {
    const f = i / 60, t = dur * f, pp = person();
    poseIdle(pp, 0, { carry: 'bag' });
    const snap = snapshotLeftArm(pp, {});
    const w = oneShotEnvelope(t, dur);
    poseClip(pp, 'pickUp', t * clipDuration('pickUp') / dur,
      { loop: false, hips: false, boneMask: MASK_LEFT_UPPER, blend: 0.92 * w });
    const crouch = interactCrouch('pickUp', t, dur) * w;
    applyInteractCrouch(pp, crouch, 1);
    const bb = pp.userData.bones;
    bb.upperArmR.rotation.x -= 0.90 * crouch;
    bb.forearmR.rotation.x += 0.16 * crouch;
    bb.spine.rotation.y *= 1 - crouch; bb.chest.rotation.y *= 1 - crouch;
    blendLeftArm(pp, snap, 0.85 * Math.max(crouch, groundGrab('pickUp', t, dur) * w));
    if (bb.neck) bb.neck.rotation.y = bb.neck.rotation.y * (1 - crouch) + 0.18 * crouch;
    bb.head.rotation.y = bb.head.rotation.y * (1 - crouch) + 0.52 * crouch;
    const gripU = Math.max(0, Math.min(1, (f - 0.16) / 0.14));
    const gripK = 1 - (1 - (0.35 + 0.65 * gripU * gripU * (3 - 2 * gripU)))
      * Math.max(0, Math.min(1, w * 2));
    for (const fn of ['index', 'middle', 'ring', 'pinky', 'thumb'])
      for (let fi = 1; fi <= 3; fi++) { const fb = bb[fn + fi + 'R'];
        if (fb) { fb.rotation.z *= gripK;
          if (fn === 'thumb') { fb.rotation.x *= gripK; fb.rotation.y *= gripK; } } }
    const ww = fk(bb, [bb.hips.position.x, bb.hips.position.y, bb.hips.position.z]);
    const g = groundGrab('pickUp', t, dur);
    const ground = [0.26, 0.16, 0.09], carry = [0.265, 0.535, 0.08];
    let can = ground.map((v, k) => v + (carry[k] - v) * g);
    const grip = g > 0 ? gripCanPos(pp, g, {}) : null;
    if (grip) { const k = Math.min(1, g / 0.15), kk = k * k * (3 - 2 * k);
      can = can.map((v, j) => v + ([grip.x, grip.y, grip.z][j] - v) * kk);
      assert.ok(Math.abs(grip.handX - ww.handR.pos[0]) < 0.002
        && Math.abs(grip.handY - ww.handR.pos[1]) < 0.002
        && Math.abs(grip.handZ - ww.handR.pos[2]) < 0.002,
        `gripCanPos hand FK matches ${grip.handX},${grip.handY},${grip.handZ}`); }
    if (f < 0.28) continue;
    const handle = [can[0], can[1] + 0.252, can[2] + 0.02];
    const rel = ww.middle3R.pos.map((v, k) => v - handle[k]);
    maxRel = Math.max(maxRel, Math.hypot(...rel));
    minRelY = Math.min(minRelY, rel[1]); maxRelY = Math.max(maxRelY, rel[1]);
    for (const fn of ['index', 'middle', 'ring', 'pinky']) {
      const tz = ww[fn + '3R'].pos[2];
      if (tz < can[2] - 0.038 || tz > can[2] + 0.078) tipsInGap = false;
    }
    if (f >= 0.86) { // إبهام فوق القضيب لا قدامه: الطرف الممتد
      // 25مم بعد مفصل thumb3 يعبر الوجه الداخلي (مركز-17مم)
      let off = [-0.005, -0.024, 0.0085];
      for (const ce of [...ww.thumb3R.chain].reverse()) off = rot(ce, off);
      const tipX = ww.thumb3R.pos[0] + off[0];
      minThumbCross = Math.min(minThumbCross, handle[0] - 0.017 - tipX);
    }
  }
  assert.ok(tipsInGap, 'all fingertips inside handle leg gap on Z');
  assert.ok(minThumbCross > 0.006,
    `thumb tip across bar inner face ${minThumbCross}`);
  assert.ok(maxRel < 0.045, `grip rel middle bounded ${maxRel}`);
  assert.ok(maxRelY - minRelY < 0.05,
    `grip slip Y range ${minRelY}..${maxRelY}`);
  assert.equal(gripCanPos(null, 0.5, {}), null, 'gripCanPos null person');
  assert.equal(gripCanPos(person(), NaN, {}), null, 'gripCanPos NaN lift');
  worst.gripMaxRel = +maxRel.toFixed(3);
  worst.gripSlipYRange = +(maxRelY - minRelY).toFixed(3);
  worst.thumbCross = +minThumbCross.toFixed(3);
}

// 16:57 قبضة جركن ماشيًا وواقفًا: الجركن مربوط FK بالرسغ
// (كان بصيغة تمايل مستقلة تنزلق عشرات المليمترات وعبور
// الإبهام سالب نصف الدورة). مسح طور/زمن كامل بلا حارس
// قبل كده لأن اختبار ذيل الرفع وحده كان مغطيًا.
{
  const invRot = (e, v) => { let r = rot([-e[0], 0, 0], v);
    r = rot([0, -e[1], 0], r); return rot([0, 0, -e[2]], r); };
  const trial = poseFn => {
    const can = {};
    const pp = person();
    pp.userData.jerrycan = {
      position: { set: (x, y, z) => can.pos = [x, y, z] },
      rotation: { set: (x, y, z) => can.rot = [x, y, z] } };
    poseFn(pp);
    assert.ok(can.pos && can.pos.every(Number.isFinite), 'can placed finite');
    const bb = pp.userData.bones;
    const ww = fk(bb, [bb.hips.position.x, bb.hips.position.y,
      bb.hips.position.z]);
    const ho = rot(can.rot, [-0.02, 0.252, 0]);
    const handle = can.pos.map((v, k) => v + ho[k]);
    let off = [-0.005, -0.024, 0.0085];
    for (const ce of [...ww.thumb3R.chain].reverse()) off = rot(ce, off);
    const cross = handle[0] - 0.017 - (ww.thumb3R.pos[0] + off[0]);
    let gap = 9; // فراغ الرجلين بإحداثيات الجركن المحلية
    for (const fn of ['index', 'middle', 'ring', 'pinky']) {
      const loc = invRot(can.rot,
        ww[fn + '3R'].pos.map((v, k) => v - can.pos[k]));
      gap = Math.min(gap, loc[0] + 0.078, 0.038 - loc[0]);
    }
    return { cross, gap,
      midRel: ww.middle3R.pos.map((v, k) => v - handle[k]) };
  };
  const sweep = (label, n, poseAt) => {
    let minCross = 9, minGap = 9;
    const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (let i = 0; i < n; i++) {
      const r = trial(pp => poseAt(pp, i));
      minCross = Math.min(minCross, r.cross);
      minGap = Math.min(minGap, r.gap);
      r.midRel.forEach((v, k) => { lo[k] = Math.min(lo[k], v);
        hi[k] = Math.max(hi[k], v); });
    }
    assert.ok(minCross > 0.004, `${label} thumb cross ${minCross}`);
    assert.ok(minGap > 0.004, `${label} fingertip gap margin ${minGap}`);
    for (let k = 0; k < 3; k++)
      assert.ok(hi[k] - lo[k] < 0.008,
        `${label} grip slip axis${k} ${hi[k] - lo[k]}`);
    worst[label + 'Cross'] = +minCross.toFixed(3);
    worst[label + 'Gap'] = +minGap.toFixed(3);
  };
  for (const amp of [0.5, 1, 1.12, 1.45])
    sweep('walkGrip' + amp, 240,
      (pp, i) => poseWalk(pp, 2 * Math.PI * i / 240, amp, { carry: 'bag' }));
  sweep('idleGrip', 240,
    (pp, i) => poseIdle(pp, i * 0.25, { carry: 'bag' }));
}
// fixing (r238، أعيد توقيته r249): ركوع تصليح فعلي لا انحناء
// واقف — نزول 1.1ث وشغل حتى 4.7ث وطلوع 1.6ث (المدة 6.3ث).
// في مقطع الشغل (1.6-4.6ث) الركبة اليمنى عند الأرض والحوض
// هابط ويد الشغل تتحرك
// في منطقة منخفضة، والطرفان وقوف فيرجع الحوض لارتفاعه بلا نطة.
{
  let kneeRMin = 9, kneeRMax = -9, hipsMid = [], handPath = 0, prevHand = null;
  let handYMin = 9, shinRMax = -9;
  // تلامس أرض (seq1169): نعل سند يسار مزروع طوال المقطع، أصابع يمين
  // في الركوع، ونعلا الوقوف عند الطرفين — لا طفو 8.5سم بعد اليوم
  let soleLMin = 9, soleLMax = -9, toeRMin = 9, toeRMax = -9, endSoleMax = -9;
  let toeRAllMin = 9; // r251: أصابع اليمنى على المدة كاملة لا الركوع فقط
  let wrenchTipYMin = 9; // طرف فك المفتاح لا يغوص في الأرض (r245)
  const jawLo=[9,9,9], jawHi=[-9,-9,-9]; let jawPrev=null, jawSpeedMax=0; // r262 مدى فك الشغل
  let jawCoreLo=9, jawCoreHi=-9, jawDipLo=9; // r273 نواة شغل/هبوط منفصلان عن الانسحاب
  const mouthCoreX=[], mouthCoreY=[]; // r275/r277 مركز فتحة الفك في النواة
  const jawCoreZ=[]; // r280 عمق الفك عينة عينة: وسيط/نصفان/قفزة لا مدى فقط
  // r256/shahd-1957 (seq1233): أدنى رأس في الشبكة المجلّدة الفعلية
  // أسفل الجسم — نقطة الأصابع التحليلية مركز حلقة الطرف لا قاعها
  // (فرق 10.5مم) فكانت تخفي غوص الحذاء وكمّ البنطلون. الرؤوس من
  // buildPersonGeometry نفسها فلا بروفايل منسوخ ينحرف صامتًا.
  const meshGeo = buildPersonGeometry({});
  const meshVerts = [];
  for (let v = 0; v < meshGeo.vertices; v++) {
    const inf = [];
    for (let k = 0; k < 4; k++) { const wt = meshGeo.skinWeights[v * 4 + k];
      if (wt > 0) inf.push([BONES[meshGeo.skinIndices[v * 4 + k]][0], wt]); }
    if (inf.some(([bn]) => /^(hips|thigh|shin|foot|skirt)/.test(bn)))
      meshVerts.push([meshGeo.positions[v * 3], meshGeo.positions[v * 3 + 1],
        meshGeo.positions[v * 3 + 2], inf]);
  }
  let meshMinY = 9, meshArg = '';
  for (let s = 0; s <= 630; s++) {
    const t = CLIPS.fixing.dur * s / 630;
    const p = person(); poseClip(p, 'fixing', t, { loop: false });
    const w = fk(p.userData.bones, [p.userData.bones.hips.position.x,
      p.userData.bones.hips.position.y, p.userData.bones.hips.position.z]);
    const spL = solePts(w,'L'), spR = solePts(w,'R');
    { const yRow = {};
      for (const [n] of BONES) { const R = v => { let d = v;
          for (const e of [...w[n].chain].reverse()) d = rot(e, d); return d; };
        yRow[n] = [R([1,0,0])[1], R([0,1,0])[1], R([0,0,1])[1]]; }
      for (const [vx, vy, vz, inf] of meshVerts) { let y = 0;
        for (const [bn, wt] of inf) { const r = yRow[bn], rp = rest[bn].pos;
          y += wt * (w[bn].pos[1] + r[0] * (vx - rp[0])
            + r[1] * (vy - rp[1]) + r[2] * (vz - rp[2])); }
        if (y < meshMinY) { meshMinY = y; meshArg = `t=${t.toFixed(2)} ${inf[0][0]}`; } } }
    toeRAllMin = Math.min(toeRAllMin, spR.toe[1]);
    soleLMin = Math.min(soleLMin, spL.heel[1], spL.ball[1]);
    soleLMax = Math.max(soleLMax, spL.heel[1], spL.ball[1]);
    if (t === 0 || s === 630)
      endSoleMax = Math.max(endSoleMax, spL.heel[1], spL.ball[1],
        spR.heel[1], spR.ball[1]);
    if (t >= 0) { // r249 طرف المفتاح فوق الأرض كامل المدة لا الشغل فقط
      let tv = [WRENCH_GRIP[0], WRENCH_GRIP[1], WRENCH_GRIP[2] + 0.145];
      for (const e of [...w.handR.chain].reverse()) tv = rot(e, tv);
      wrenchTipYMin = Math.min(wrenchTipYMin, w.handR.pos[1] + tv[1]);
      if (t >= 1.6 && t <= 4.6) { const jaw = w.handR.pos.map((a,k)=>a+tv[k]);
        for (let k=0;k<3;k++){ jawLo[k]=Math.min(jawLo[k],jaw[k]); jawHi[k]=Math.max(jawHi[k],jaw[k]); }
        if (jawPrev) jawSpeedMax = Math.max(jawSpeedMax,
          Math.hypot(...jaw.map((a,k)=>a-jawPrev[k])) / (CLIPS.fixing.dur/630));
        jawPrev = jaw;
        if (t >= 1.8 && t <= 4.4) { jawCoreLo=Math.min(jawCoreLo,jaw[2]);
          jawCoreHi=Math.max(jawCoreHi,jaw[2]);
          let mv=[WRENCH_GRIP[0],WRENCH_GRIP[1],WRENCH_GRIP[2]+0.1275];
          for (const e of [...w.handR.chain].reverse()) mv=rot(e,mv);
          mouthCoreX.push(w.handR.pos[0]+mv[0]);
          mouthCoreY.push(w.handR.pos[1]+mv[1]);
          jawCoreZ.push([t, jaw[2]]); }
        if (t >= 3.6 && t <= 3.9) jawDipLo=Math.min(jawDipLo,jaw[2]); }
    }
    if (t >= 1.6 && t <= 4.6) {
      toeRMin = Math.min(toeRMin, spR.toe[1]);
      toeRMax = Math.max(toeRMax, spR.toe[1]);
      kneeRMin = Math.min(kneeRMin, w.shinR.pos[1]);
      kneeRMax = Math.max(kneeRMax, w.shinR.pos[1]);
      hipsMid.push(p.userData.bones.hips.position.y);
      shinRMax = Math.max(shinRMax, p.userData.bones.shinR.rotation.x);
      handYMin = Math.min(handYMin, w.handR.pos[1]);
      if (prevHand) handPath += Math.hypot(
        ...w.handR.pos.map((a, k) => a - prevHand[k]));
      prevHand = w.handR.pos;
    }
  }
  // r248: مفصل ركبة ~0.072 لا صفر — سطح كبسولة الساق (نصف قطر
  // ~0.07) هو الملامس؛ مفصل 0.026 كان يغوّص السطح -47مم (seq1184)
  assert.ok(kneeRMin > 0.055 && kneeRMax < 0.09,
    `fixing kneeR contact ${kneeRMin}..${kneeRMax}`);
  assert.ok(Math.max(...hipsMid) < 0.62, `fixing hips kneel ${Math.max(...hipsMid)}`);
  assert.ok(shinRMax > 1.2, `fixing shinR flex ${shinRMax}`);
  assert.ok(handPath > 0.35 && handYMin > 0.05 && handYMin < 0.45,
    `fixing hand path ${handPath} minY ${handYMin}`);
  const p0 = person(); poseClip(p0, 'fixing', 0, { loop: false });
  const p1 = person(); poseClip(p1, 'fixing', CLIPS.fixing.dur, { loop: false });
  assert.ok(Math.abs(p0.userData.bones.hips.position.y
    - p1.userData.bones.hips.position.y) < 0.02, 'fixing hips return');
  assert.ok(p0.userData.bones.hips.position.y > 0.85, 'fixing starts standing');
  assert.ok(soleLMin > 0 && soleLMax < 0.005, // r261: كان كعب +13.9مم ركوعًا، خبز IK لكل إطار لهدف +2.1مم (+4.5 حول الطلوع لغوص الاستيفاء)
    `fixing support sole planted ${soleLMin}..${soleLMax}`);
  assert.ok(toeRMin > -0.01 && toeRMax < 0.015,
    `fixing kneel toe contact ${toeRMin}..${toeRMax}`);
  // r251 (seq1206): كانت تغوص -15.4مم عند t~0.38ث أول النزول
  assert.ok(toeRAllMin > 0.001, // r253 أدنى كثيف +2.5مم
    `fixing toe never dips ${toeRAllMin}`);
  assert.ok(endSoleMax < 0.015, `fixing standing soles ${endSoleMax}`);
  // r256: لا رأس شبكة تحت الأرض على المدة كلها (كان -7.6مم حذاء
  // يمين طلوعًا و-4.1مم كمّ ساق نزولًا؛ الوقوف عند الطرفين صفر)
  assert.ok(meshMinY > -0.0005,
    `fixing mesh lowest vertex ${meshMinY} at ${meshArg}`);
  // r259/shahd-2012: نفس حارس الشبكة عبر البنى بالجلد الصحيح —
  // مواضع راحة مزاحة بـbuildJointX كما makePerson (القياس الساذج
  // بهندسة build وFK عند 1 أوهم غوص نحيف -2.3مم وقلّل الممتلئ).
  // 127 عينة/build تكفي: القيعان هضاب عند t=3.40/4.20/6.30.
  worst.fixingMeshByBuild = {}; worst.fixingJawByBuild = {}; // r296
  worst.fixingCovByBuild = {}; worst.fixingLandYByBuild = {}; // r320
  for (const build of [0.7, 0.85, 1.0, 1.04, 1.22, 1.35]) { // r318 ‏0.85 تأخذ نصف حدّ النحيف فتُقاس؛ r310 build=1.0 كانت مهملة وهي أسوأ ذروة كثيفة 0.7072
    const geoB = buildPersonGeometry({ build });
    const vertsB = [];
    for (let v = 0; v < geoB.vertices; v++) {
      const inf = [];
      for (let k = 0; k < 4; k++) { const wt = geoB.skinWeights[v * 4 + k];
        if (wt > 0) inf.push([BONES[geoB.skinIndices[v * 4 + k]][0], wt]); }
      if (inf.some(([bn]) => /^(hips|thigh|shin|foot|skirt)/.test(bn)))
        vertsB.push([geoB.positions[v * 3], geoB.positions[v * 3 + 1],
          geoB.positions[v * 3 + 2], inf]);
    }
    const restB = {}; for (const [n, par, pos] of BONES)
      restB[n] = { p: par, pos: [buildJointX(n, build), pos[1], pos[2]] };
    let minB = 9, argB = ''; const jawZB = []; const mouthB = []; // r318 فم لكل بنية
    for (let sIdx = 0; sIdx <= 126; sIdx++) {
      const t = CLIPS.fixing.dur * sIdx / 126;
      const p = person(); p.userData.build = build;
      poseClip(p, 'fixing', t, { loop: false });
      const bones = p.userData.bones, world = {};
      for (const [n, par] of BONES) {
        const e = [bones[n].rotation.x, bones[n].rotation.y,
          bones[n].rotation.z];
        if (!par) { world[n] = { pos: [bones.hips.position.x,
          bones.hips.position.y, bones.hips.position.z], chain: [e] };
          continue; }
        const pp = restB[par].pos, pos = restB[n].pos;
        let v = [pos[0] - pp[0], pos[1] - pp[1], pos[2] - pp[2]];
        for (const ce of [...world[par].chain].reverse()) v = rot(ce, v);
        world[n] = { pos: world[par].pos.map((a, k) => a + v[k]),
          chain: [...world[par].chain, e] };
      }
      if (t >= 1.8 && t <= 4.4) { // r296 ذروة فك النواة لكل بنية
        let tvB = [WRENCH_GRIP[0], WRENCH_GRIP[1], WRENCH_GRIP[2] + 0.145];
        for (const e of [...world.handR.chain].reverse()) tvB = rot(e, tvB);
        jawZB.push(world.handR.pos[2] + tvB[2]);
        mouthB.push([t, world.handR.pos[0] + tvB[0],
          world.handR.pos[1] + tvB[1]]); } // r318
      const yRow = {};
      for (const [n] of BONES) { const R = v => { let d = v;
          for (const e of [...world[n].chain].reverse()) d = rot(e, d);
          return d; };
        yRow[n] = [R([1,0,0])[1], R([0,1,0])[1], R([0,0,1])[1]]; }
      for (const [vx, vy, vz, inf] of vertsB) { let y = 0;
        for (const [bn, wt] of inf) { const r = yRow[bn], rp = restB[bn].pos;
          y += wt * (world[bn].pos[1] + r[0] * (vx - rp[0])
            + r[1] * (vy - rp[1]) + r[2] * (vz - rp[2])); }
        if (y < minB) { minB = y; argB = `t=${t.toFixed(2)} ${inf[0][0]}`; } }
    }
    // r296: قبل التعويض ذروات 0.7/1.04/1.22/1.35 كانت
    // 0.7109/0.7102/0.7131/0.7152 (مسّ/اختراق وجه 0.710)
    assert.ok(FIXING_JAW_BUILD_COMP_HI === 0.02
      && FIXING_JAW_BUILD_COMP_LO === 0.01, 'jaw build comp constants');
    const jawHiB = Math.max(...jawZB);
    const jawMedB = [...jawZB].sort((a, b) => a - b)[Math.floor(jawZB.length / 2)];
    worst.fixingJawByBuild[build] = [+jawMedB.toFixed(4), +jawHiB.toFixed(4)];
    // r299: هدف زمني (دفعة مبكرة/سحب متأخر) رفع الوسيط وخفّض
    // الذروة معًا، فالحارس أشد ذروة وأعلى وسيطًا من r296
    assert.ok(FIXING_JAW_EARLY_BOOST === 0.007
      && FIXING_JAW_LATE_PULL === 0.003, 'jaw time target constants');
    // r302: ضغط أفيني رفع الوسيط والأدنى، والذروة بهامش أضيق معلن
    assert.ok(FIXING_JAW_AFFINE_A === 0.96
      && FIXING_JAW_AFFINE_B === 0.0085, 'jaw affine constants'); // r307 pivot
    // r304: سحب نافذة ذروة t~2.25 استعاد هامش الأسوأ 0.4->3.1مم
    assert.ok(FIXING_JAW_PEAK_PULL === 0.006, 'jaw peak pull constant');
    assert.ok(FIXING_MOUTH_GAIN===1.10 && FIXING_MOUTH_CLIP===0.18
      && FIXING_MOUTH_BUILD_EXTRA===0.04
      && FIXING_MOUTH_DEPTH_EXTRA_FRAC===0.5, 'mouth build extra constants'); // r314
    // r314: ذروة 1.35 كثيفًا 0.7074 (هامش 2.6مم قبل وجه
    // 0.710) قصاد تغطيتها 16.9->36.7%، فالحارس 0.7075
    // أوسع من 0.7068 بتاع r312 معلنًا لا صامتًا
    assert.ok(jawHiB <= 0.7075 && jawMedB >= 0.698 && jawMedB <= 0.704,
      `fixing jaw build=${build} med ${jawMedB} hi ${jawHiB}`);
    // r318 (seq1556): حدّ نحيف +0.062راد لصفر عند 1.0
    // متلاشيًا من 3.8ث ونتوء هبوط 4ث +0.35 بلا دفع عمق؛
    // تغطية نحيف كثيفًا 22.3->45.5% و0.85 ‏42.6->47.4%
    // (اختبار 0.481/0.481) وقاع y ‏3.9-4.3ث >=0.2825
    assert.ok(FIXING_MOUTH_SLIM_EXTRA===0.062
      && FIXING_LIFT_BOOST2===0.32 && FIXING_LIFT_BOOST2_XCOMP===0.015
      && FIXING_LIFT_BOOST2_T0===3.80 && FIXING_LIFT_BOOST2_T1===4.18
      && FIXING_LIFT_BOOST2_EDGE===0.20, 'slim/dip constants'); // r320
    const covB = mouthB.filter(([,x,y]) => Math.hypot(
      x - FIXING_MOUTH_TARGET_X, y - FIXING_MOUTH_TARGET_Y) <= 0.02)
      .length / mouthB.length;
    const dipYB = Math.min(...mouthB.filter(([t]) => t >= 3.9 && t <= 4.3)
      .map(([, , y]) => y));
    // r320 (seq1568): حارس تغطية لكل البنى لا النحيفة
    // فقط (تراجع الثقيلة مرّ صامتًا في r318) وقاع هبوط
    // ما بعد 4.1ث بنافذة ثابتة لا تتحرك مع T1
    const covFloor = build >= 1.22 ? 0.45 : build < 1.0 ? 0.40 : 0.42;
    assert.ok(covB >= covFloor,
      `fixing build=${build} coverage ${covB}`); // r320
    assert.ok(dipYB >= 0.280,
      `fixing dip4 build=${build} ymin ${dipYB}`); // r318
    const landYB = Math.min(...mouthB
      .filter(([t]) => t >= 4.10 - 1e-9 && t <= 4.40 + 1e-9)
      .map(([, , y]) => y));
    assert.ok(landYB >= 0.283,
      `fixing land4.1 build=${build} ymin ${landYB}`); // r320
    // r327: خفض رفع دخول الممتلئ مقترن بسحب فك رفع
    // تغطية 1.22/1.35 كثيفًا إلى 82.7 ودخول 2.0-2.2
    // إلى 40/40؛ حارس نافذة دخول ثابتة للثقيلتين
    // من mouthB نفسها + ثوابت
    assert.ok(FIXING_LIFT_HEAVY_ENTRY===0.5
      && FIXING_LIFT_HEAVY_ENTRY_T0===1.85
      && FIXING_LIFT_HEAVY_ENTRY_T1===2.20
      && FIXING_LIFT_HEAVY_ENTRY_EDGE===0.20
      && FIXING_JAW_HEAVY_ENTRY_PULL===0.025,
      'heavy entry constants'); // r327
    if (build >= 1.22) {
      const entryB = mouthB.filter(([t]) => t >= 2.0 && t < 2.2);
      const entryCovB = entryB.filter(([,x,y]) => Math.hypot(
        x - FIXING_MOUTH_TARGET_X, y - FIXING_MOUTH_TARGET_Y) <= 0.02)
        .length / entryB.length;
      assert.ok(entryCovB >= 0.6,
        `fixing heavy entry build=${build} cov ${entryCovB}`); // r327
      (worst.fixingHeavyEntry ??= {})[build] = +entryCovB.toFixed(3);
    }
    // r328: جسر كتف 3.7-3.9ث ببوابة بنية رفع كثيفًا
    // بطل 33/40 إلى 40/40 وكل البنى 40/40؛ حارس
    // نافذة كتف ثابتة من mouthB نفسها + ثوابت
    assert.ok(FIXING_LIFT_SHOULDER===0.25
      && FIXING_MOUTH_SHOULDER===0.01
      && FIXING_LIFT_SHOULDER_T0===3.55
      && FIXING_LIFT_SHOULDER_T1===3.78
      && FIXING_LIFT_SHOULDER_EDGE_IN===0.15
      && FIXING_LIFT_SHOULDER_EDGE_OUT===0.10
      && FIXING_LIFT_SHOULDER_BUILD_LO===0.85,
      'shoulder constants'); // r328
    const shoulderB = mouthB.filter(([t]) => t >= 3.7 && t < 3.9);
    const shoulderCovB = shoulderB.filter(([,x,y]) => Math.hypot(
      x - FIXING_MOUTH_TARGET_X, y - FIXING_MOUTH_TARGET_Y) <= 0.02)
      .length / shoulderB.length;
    assert.ok(shoulderCovB >= 0.85,
      `fixing shoulder build=${build} cov ${shoulderCovB}`); // r328
    (worst.fixingShoulder ??= {})[build] = +shoulderCovB.toFixed(3);
    // r329: حدّ دخول رفع تغطية كل البنى كثيفًا
    // +3.9..+6.0 ودخول البطل 0->26/40؛ حارس
    // سلوكي بنافذة دخول ثابتة من mouthB نفسها
    assert.ok(FIXING_MOUTH_ENTRY===0.06
      && FIXING_MOUTH_ENTRY_T0===1.65
      && FIXING_MOUTH_ENTRY_T1===1.95
      && FIXING_MOUTH_ENTRY_EDGE_IN===0.20
      && FIXING_MOUTH_ENTRY_EDGE_OUT===0.10,
      'mouth entry constants'); // r329
    const entryB = mouthB.filter(([t]) => t >= 1.8 && t < 2.0);
    const entryCovB = entryB.filter(([,x,y]) => Math.hypot(
      x - FIXING_MOUTH_TARGET_X,
      y - FIXING_MOUTH_TARGET_Y) <= 0.02).length
      / entryB.length;
    assert.ok(entryCovB >= 0.35,
      `fixing entry build=${build} cov ${entryCovB}`); // r329
    (worst.fixingEntry ??= {})[build] = +entryCovB.toFixed(3);
    // r331: yaw جذع رفع قلب الخروج من صفر كثيفًا
    // (بطل 0->37/51)؛ حارس سلوكي بنافذة خروج ثابتة
    // من mouthB نفسها + وسيط مسافة لا تغطية فقط
    assert.ok(FIXING_TORSO_YAW===0.109
      && FIXING_TORSO_YAW_BUILD_SLOPE===0.18
      && FIXING_TORSO_YAW_CAP===0.17 // r332 كان 0.15 يقصّ النحيف
      && FIXING_TORSO_YAW_SPINE_FRAC===0.4
      && FIXING_TORSO_YAW_T0===3.90
      && FIXING_TORSO_YAW_T1===4.15 // r334 كان 4.12
      && FIXING_TORSO_YAW_EDGE===0.10 // r334 كان 0.08
      && FIXING_TORSO_YAW_SLIM_T1_SHIFT===0.01 // r335
      && FIXING_TORSO_YAW_SLIM_EDGE_ADD===0.03, // r335
      'torso yaw constants'); // r331
    const yawExitB = mouthB.filter(([t]) => t >= 4.0 && t < 4.2);
    const yawDistsB = yawExitB.map(([,x,y]) => Math.hypot(
      x - FIXING_MOUTH_TARGET_X, y - FIXING_MOUTH_TARGET_Y))
      .sort((a,b) => a-b);
    const yawCovB = yawDistsB.filter(d => d <= 0.02).length
      / yawExitB.length;
    const yawMedB = yawDistsB[Math.floor(yawDistsB.length/2)];
    assert.ok(yawCovB >= 0.15 && yawMedB <= 0.035, // r331 عتبة تحت مقاس النحيف 0.20/0.0316
      `fixing torso yaw exit build=${build} cov ${yawCovB} med ${yawMedB}`); // r331
    (worst.fixingTorsoYaw ??= {})[build] =
      [+yawCovB.toFixed(3), +yawMedB.toFixed(4)];
    // r335: حارس سلوكي لهبوط 4.2-4.3 من mouthB
    // نفسها لكل بنية — كثيفًا كان النحيف وحده
    // 13/21 بوسيط 0.0182 وأقصى 0.0275 فصار
    // 21/21 بوسيط 0.0128 وأقصى 0.0178؛ وبأخذ
    // عينات الاختبار نفسها مصفّرًا cov=0 ووسيط
    // 0.0240 ومعدّلًا cov=1 ووسيط 0.0178 (تحقق
    // مضاد فعلي) فالعتبات بين الطرفين
    const landB = mouthB.filter(([t]) => t >= 4.2 && t < 4.3);
    const landDistsB = landB.map(([,x,y]) => Math.hypot(
      x - FIXING_MOUTH_TARGET_X, y - FIXING_MOUTH_TARGET_Y))
      .sort((a,b) => a-b);
    const landCovB = landDistsB.filter(d => d <= 0.02).length
      / landB.length;
    const landMedB = landDistsB[Math.floor(landDistsB.length/2)];
    assert.ok(landCovB >= 0.8 && landMedB <= 0.021,
      `fixing slim landing build=${build} cov ${landCovB} med ${landMedB}`); // r335
    (worst.fixingSlimLanding ??= {})[build] =
      [+landCovB.toFixed(3), +landMedB.toFixed(4)];
    // r337: حارس سلوكي لحفرة 4.05-4.15 من mouthB
    // نفسها لكل بنية + ثوابت النبضة؛ كثيفًا كانت
    // الحفرة 0-2/6 خفيفة وبطلًا فصارت 2-5/6
    assert.ok(FIXING_MOUTH_DIP===-0.03
      && FIXING_MOUTH_DIP_T0===3.95
      && FIXING_MOUTH_DIP_T1===4.08
      && FIXING_MOUTH_DIP_EDGE===0.10
      && FIXING_JAW_DIP_COUPLING===-0.27 // r338
      && FIXING_MOUTH_DIP_SLIM_SCALE===0.85, // r338
      'mouth dip constants'); // r337/r338
    const dipB = mouthB.filter(([t]) => t >= 4.05 && t < 4.15);
    const dipDistsB = dipB.map(([,x,y]) => Math.hypot(
      x - FIXING_MOUTH_TARGET_X, y - FIXING_MOUTH_TARGET_Y))
      .sort((a,b) => a-b);
    const dipCovB = dipDistsB.filter(d => d <= 0.02).length
      / dipB.length;
    const dipMedB = dipDistsB[Math.floor(dipDistsB.length/2)];
    assert.ok(dipMedB <= 0.021,
      `fixing exit dip build=${build} cov ${dipCovB} med ${dipMedB}`); // r337
    // r338: حارس أشد للنحيف وحده — كثيفًا وسيط
    // حفرته 17.2->16.4مم بمقياس النحافة، فعتبة
    // 18مم تحت وسيط ما قبل المقياس كثيفًا
    if (build <= 0.7) assert.ok(dipMedB <= 0.018,
      `fixing slim dip build=${build} cov ${dipCovB} med ${dipMedB}`); // r338
    (worst.fixingExitDip ??= {})[build] =
      [+dipCovB.toFixed(3), +dipMedB.toFixed(4)];
    // r341: اقتران رفع الحفرة — ثابت + حارس
    // سلوكي أشد بنفس نافذة 4.05-4.15 الثابتة:
    // كثيفًا أرضية التغطية 96.5->97.1 والخارج
    // المتبقي دخول فقط؛ تصفير المعامل يعيد
    // وسيط الحفرة لما قبل r341 فيفشل الحارس
    assert.ok(FIXING_LIFT_DIP_COUPLING===1.8,
      'lift dip coupling constant'); // r341
    assert.ok(dipCovB >= 0.8 && dipMedB <= 0.016,
      `fixing lift dip build=${build} cov ${dipCovB} med ${dipMedB}`); // r341
    // r343: تنعيم ممركز لحدّ min(0,raw) —
    // ثابت + حارس سلوكي دقيق العينات (5ms)
    // لخطوة سرعة x في نافذة دخول ثابتة
    // 1.80-2.00: كثيفًا كانت 0.28-0.34م/ث
    // فصارت 0.14-0.20، وإعادة الحدّ الصلب
    // تعيدها فوق العتبة فيفشل الحارس
    assert.ok(FIXING_MOUTH_SOFT_K===0.02,
      'mouth soft k constant'); // r343
    const entryFineB = [], centreFineB = []; // r351 xy
    for (let ei = 0; ei <= 40; ei++) {
      const et = 1.8 + ei * 0.005;
      const ep = person(); ep.userData.build = build;
      poseClip(ep, 'fixing', et, { loop: false });
      const eb = ep.userData.bones, ew = {};
      for (const [n, par] of BONES) {
        const e = [eb[n].rotation.x, eb[n].rotation.y,
          eb[n].rotation.z];
        if (!par) { ew[n] = { pos: [eb.hips.position.x,
          eb.hips.position.y, eb.hips.position.z],
          chain: [e] }; continue; }
        const pp = restB[par].pos, pos = restB[n].pos;
        let v = [pos[0]-pp[0], pos[1]-pp[1], pos[2]-pp[2]];
        for (const ce of [...ew[par].chain].reverse())
          v = rot(ce, v);
        ew[n] = { pos: ew[par].pos.map((a, k) => a + v[k]),
          chain: [...ew[par].chain, e] };
      }
      let etv = [WRENCH_GRIP[0], WRENCH_GRIP[1],
        WRENCH_GRIP[2] + 0.145];
      for (const e of [...ew.handR.chain].reverse())
        etv = rot(e, etv);
      entryFineB.push(ew.handR.pos[0] + etv[0]);
      centreFineB.push([ew.handR.pos[0] + etv[0],
        ew.handR.pos[1] + etv[1]]); // r351
    }
    let entryStepB = 0, prevVxB = null;
    for (let ei = 1; ei < entryFineB.length; ei++) {
      const vxB = (entryFineB[ei] - entryFineB[ei-1]) / 0.005;
      if (prevVxB !== null) entryStepB = Math.max(
        entryStepB, Math.abs(vxB - prevVxB));
      prevVxB = vxB;
    }
    assert.ok(entryStepB <= 0.21,
      `fixing entry vx step build=${build} ${entryStepB}`); // r343
    (worst.fixingEntryStep ??= {})[build] =
      +entryStepB.toFixed(3);
    // r351+r354: حارس أقرب نقطة عن مركز
    // الحلقة في اقتراب 1.80-2.00 على عينات
    // الدخول نفسها (41 عينة 5ms). قبل
    // الإصلاح كان البطل 11.8مم و1.0 ‏12.0
    // فتصفير السعة يفشل سلوكيًا؛ والممتلئ
    // >=1.22 كان 12.5-13.2مم فصار بذيل
    // 0.28 ‏9.4-10.2مم، وتصفير الذيل يعيده
    // فوق عتبة 11مم فيفشل سلوكيًا
    assert.ok(FIXING_APPROACH_CENTRE_LIFT===0.30
      && FIXING_APPROACH_CENTRE_PULL===0.005
      && FIXING_APPROACH_CENTRE_T0===1.80
      && FIXING_APPROACH_CENTRE_EDGE===0.10
      && FIXING_APPROACH_CENTRE_T1===2.00
      && FIXING_APPROACH_CENTRE_HEAVY_TAIL===0.28,
      'approach centre constants'); // r351
    let centreNearB = 9;
    assert.ok(centreFineB.length === 41,
      `fixing centre samples ${centreFineB.length}`); // r351
    for (const pt of centreFineB) centreNearB = Math.min(
      centreNearB, Math.hypot(pt[0]-0.022, pt[1]-0.287));
    const centreCapB = build >= 1.22 ? 0.011 : 0.004; // r354
    assert.ok(centreNearB <= centreCapB,
      `fixing approach centre build=${build} ${centreNearB}`); // r351
    (worst.fixingApproachCentreMm ??= {})[build] =
      +(centreNearB*1000).toFixed(1);
    // r348: حارس كسر عقدة إطار 3.90 بنافذة
    // ثابتة حرفية 3.80-4.20 وعينة 5ms ومتجه
    // xyz كامل (لا x وحده حتى لا ينتقل الكسر
    // إلى z)، عدد عينات مؤكد. كثيفًا كانت
    // خطوة 3.90 ‏0.73-0.87 وأقصى النافذة
    // مثلها فصارت <=0.382 بمزج CR وزن 0.5
    // لذراع يمنى فقط؛ تصفير الوزن يعيدها فوق
    // العتبة فيفشل سلوكيًا لا بالثوابت وحدها
    assert.ok(FIXING_ARM_CR_W===0.5
      && FIXING_ARM_CR_T0===3.70
      && FIXING_ARM_CR_EDGE_IN===0.15
      && FIXING_ARM_CR_T1===4.15
      && FIXING_ARM_CR_EDGE_OUT===0.15,
      'arm cr constants'); // r348
    const exitFineB = [];
    for (let ei = 0; ei <= 80; ei++) {
      const et = 3.8 + ei * 0.005;
      const ep = person(); ep.userData.build = build;
      poseClip(ep, 'fixing', et, { loop: false });
      const eb = ep.userData.bones, ew = {};
      for (const [n, par] of BONES) {
        const e = [eb[n].rotation.x, eb[n].rotation.y,
          eb[n].rotation.z];
        if (!par) { ew[n] = { pos: [eb.hips.position.x,
          eb.hips.position.y, eb.hips.position.z],
          chain: [e] }; continue; }
        const pp = restB[par].pos, pos = restB[n].pos;
        let v = [pos[0]-pp[0], pos[1]-pp[1], pos[2]-pp[2]];
        for (const ce of [...ew[par].chain].reverse())
          v = rot(ce, v);
        ew[n] = { pos: ew[par].pos.map((a, k) => a + v[k]),
          chain: [...ew[par].chain, e] };
      }
      let etv = [WRENCH_GRIP[0], WRENCH_GRIP[1],
        WRENCH_GRIP[2] + 0.145];
      for (const e of [...ew.handR.chain].reverse())
        etv = rot(e, etv);
      exitFineB.push([ew.handR.pos[0] + etv[0],
        ew.handR.pos[1] + etv[1], ew.handR.pos[2] + etv[2]]);
    }
    assert.ok(exitFineB.length === 81,
      `fixing exit fine samples ${exitFineB.length}`); // r348
    let exitStepB = 0, prevVB = null;
    for (let ei = 1; ei < exitFineB.length; ei++) {
      const vB = exitFineB[ei].map(
        (c, k) => (c - exitFineB[ei-1][k]) / 0.005);
      if (prevVB !== null) exitStepB = Math.max(exitStepB,
        Math.hypot(vB[0]-prevVB[0], vB[1]-prevVB[1],
          vB[2]-prevVB[2]));
      prevVB = vB;
    }
    assert.ok(exitStepB <= 0.42,
      `fixing exit step build=${build} ${exitStepB}`); // r348
    (worst.fixingExitStep ??= {})[build] =
      +exitStepB.toFixed(3);
    // r350: حارس كسر عقدة إطار 1.90 بنافذة
    // ثابتة حرفية 1.80-2.00 وعينة 5ms ومتجه
    // xyz كامل، عدد عينات مؤكد. كثيفًا كانت
    // خطوة 1.90 ‏0.229-0.300 وأقصى النافذة
    // مثلها فصارت <=0.254 بمزج CR دخول وزن
    // 0.3؛ تصفير الوزن يعيد بنى فوق العتبة
    // فيفشل سلوكيًا لا بالثوابت وحدها
    assert.ok(FIXING_ARM_CR_ENTRY_W===0.3
      && FIXING_ARM_CR_ENTRY_T0===1.75
      && FIXING_ARM_CR_ENTRY_EDGE_IN===0.10
      && FIXING_ARM_CR_ENTRY_T1===1.95
      && FIXING_ARM_CR_ENTRY_EDGE_OUT===0.10,
      'arm cr entry constants'); // r350
    const entryCrFineB = [];
    for (let ei = 0; ei <= 40; ei++) {
      const et = 1.8 + ei * 0.005;
      const ep = person(); ep.userData.build = build;
      poseClip(ep, 'fixing', et, { loop: false });
      const eb = ep.userData.bones, ew = {};
      for (const [n, par] of BONES) {
        const e = [eb[n].rotation.x, eb[n].rotation.y,
          eb[n].rotation.z];
        if (!par) { ew[n] = { pos: [eb.hips.position.x,
          eb.hips.position.y, eb.hips.position.z],
          chain: [e] }; continue; }
        const pp = restB[par].pos, pos = restB[n].pos;
        let v = [pos[0]-pp[0], pos[1]-pp[1], pos[2]-pp[2]];
        for (const ce of [...ew[par].chain].reverse())
          v = rot(ce, v);
        ew[n] = { pos: ew[par].pos.map((a, k) => a + v[k]),
          chain: [...ew[par].chain, e] };
      }
      let etv = [WRENCH_GRIP[0], WRENCH_GRIP[1],
        WRENCH_GRIP[2] + 0.145];
      for (const e of [...ew.handR.chain].reverse())
        etv = rot(e, etv);
      entryCrFineB.push([ew.handR.pos[0] + etv[0],
        ew.handR.pos[1] + etv[1], ew.handR.pos[2] + etv[2]]);
    }
    assert.ok(entryCrFineB.length === 41,
      `fixing entry fine samples ${entryCrFineB.length}`); // r350
    let entryCrStepB = 0, prevCrB = null;
    for (let ei = 1; ei < entryCrFineB.length; ei++) {
      const vB = entryCrFineB[ei].map(
        (c, k) => (c - entryCrFineB[ei-1][k]) / 0.005);
      if (prevCrB !== null) entryCrStepB = Math.max(entryCrStepB,
        Math.hypot(vB[0]-prevCrB[0], vB[1]-prevCrB[1],
          vB[2]-prevCrB[2]));
      prevCrB = vB;
    }
    assert.ok(entryCrStepB <= 0.27,
      `fixing entry step build=${build} ${entryCrStepB}`); // r350
    (worst.fixingEntryCrStep ??= {})[build] =
      +entryCrStepB.toFixed(3);
    // r340: حارس هضبة الممتلئ منتصف الشوط
    // بنافذة ثابتة حرفية 3.25-3.45 من mouthB
    // نفسها (لا مشتقة من ثوابت النافذة حتى
    // لا يتحرك الحارس معها) + ثوابت الحدّ؛
    // كثيفًا كان 1.35 وحده 7 عينات خارجة
    // ووسيط نافذته 18.7 فصار صفرًا و16.2مم
    assert.ok(FIXING_MOUTH_HEAVY_MID===-0.01
      && FIXING_MOUTH_HEAVY_MID_BUILD_LO===1.22
      && FIXING_MOUTH_HEAVY_MID_BUILD_SPAN===0.13
      && FIXING_MOUTH_HEAVY_MID_T0===3.05
      && FIXING_MOUTH_HEAVY_MID_T1===3.45
      && FIXING_MOUTH_HEAVY_MID_EDGE===0.15,
      'mouth heavy mid constants'); // r340
    const midB = mouthB.filter(([t]) => t >= 3.25 && t < 3.45);
    const midDistsB = midB.map(([,x,y]) => Math.hypot(
      x - FIXING_MOUTH_TARGET_X, y - FIXING_MOUTH_TARGET_Y))
      .sort((a,b) => a-b);
    const midCovB = midDistsB.filter(d => d <= 0.02).length
      / midB.length;
    const midMedB = midDistsB[Math.floor(midDistsB.length/2)];
    if (build >= 1.35) assert.ok(midCovB === 1 && midMedB <= 0.018,
      `fixing heavy mid build=${build} cov ${midCovB} med ${midMedB}`); // r340
    (worst.fixingHeavyMid ??= {})[build] =
      [+midCovB.toFixed(3), +midMedB.toFixed(4)];
    // r345: حارس كتف+هضبة النحيف بنافذة
    // موحدة حرفية واحدة 2.55-3.00 هي نفسها
    // نافذة القياس الكثيف (نقد توحة seq1760:
    // قياس 2.65-2.95 وحارس 2.70-3.00 كانا
    // مختلفين وذروة الكتف 2.600 خارج كليهما
    // حيث غلاف r344 صفر). كتف 2.55-2.65
    // وهضبة 2.65-3.00 بعتبتين حتى لا تخفي
    // الهضبة الكتف، وعدد عينات مؤكد حتى لا
    // تمر نافذة فارغة. كثيفًا: كتف نحيف
    // 19.3->17.0 و0.85 ‏19.5->18.5 بتقديم
    // T0 إلى 2.45، وإرجاع T0 إلى 2.60 أو
    // تصفير الحدّ يعيد ذروة الكتف فوق
    // العتبة فيفشل الحارس سلوكيًا لا بالثوابت
    assert.ok(FIXING_MOUTH_SLIM_MID===0.008
      && FIXING_MOUTH_SLIM_MID_T0===2.45
      && FIXING_MOUTH_SLIM_MID_T1===2.95
      && FIXING_MOUTH_SLIM_MID_EDGE===0.15
      && FIXING_MOUTH_SLIM_MID_BUILD_HI===1.20 // r356
      && FIXING_MOUTH_SLIM_MID_BUILD_SPAN===0.45,
      'mouth slim mid constants'); // r345/r347/r356
    const SLIM_MID_WIN = [2.55, 3.00]; // r345 موحدة
    const slimMidAllB = mouthB.filter(([t]) =>
      t >= SLIM_MID_WIN[0] && t < SLIM_MID_WIN[1]);
    assert.ok(slimMidAllB.length >= 8
      && mouthB.filter(([t]) => t >= 2.55 && t < 2.65).length === 2
      && mouthB.filter(([t]) => t >= 2.65 && t < 3.00).length === 7,
      `fixing slim mid samples ${slimMidAllB.length}`); // r356 عددا نافذتين
    const slimPeakB = (a, b) => Math.max(...mouthB
      .filter(([t]) => t >= a && t < b)
      .map(([,x,y]) => Math.hypot(
        x - FIXING_MOUTH_TARGET_X,
        y - FIXING_MOUTH_TARGET_Y)));
    const slimShoulderB = slimPeakB(2.55, 2.65);
    const slimPlateauB = slimPeakB(2.65, 3.00);
    // r347: الحارس لكل بنى الحلقة لا النحيفة
    // فقط (كتف 1.0 كان 19.5 بلا تأكيد، نقد
    // توحة seq1767) وبعتبة كتف 18.9 حتى لا
    // تمر بوابة شعرية بهامش 0.01؛ إرجاع
    // بوابة (1.0-build)/0.3 يعيد كتف 1.0
    // إلى 19.5 فيفشل سلوكيًا
    // r356: هضبة مشددة 18->17مم (كثيف أقصاها
    // نحيف 16.34 ثابت، وإرجاع بوابة قديمة
    // يعيد هضبة 1.0 إلى 17.57 فيفشل استقلالًا
    // عن الكتف) وكتف يبقى 18.9 (أقصاه كثيفًا
    // 1.22 الثابتة 18.63 و1.0 بعد r356 ‏18.62)
    assert.ok(
      slimShoulderB <= 0.0189 && slimPlateauB <= 0.017,
      `fixing slim mid build=${build} shoulder ${slimShoulderB} plateau ${slimPlateauB}`); // r345/r347/r356
    (worst.fixingSlimMid ??= {})[build] =
      [+slimShoulderB.toFixed(4),
       +slimPlateauB.toFixed(4)]; // r345
    // r332: تعويض نظر/ذراع بنفس غلاف yaw + سقف
    // نحيف؛ حارس سلوكي من poseClip نفسه عند
    // ذروة النافذة 4.05ث: رقبة/رأس سالبان عن
    // أساس المقطع وذراع يسرى موجبة (إشارة مقاسة)
    assert.ok(FIXING_TORSO_YAW_NECK_FRAC===0.225
      && FIXING_TORSO_YAW_HEAD_FRAC===0.525
      && FIXING_TORSO_YAW_ARM_L_FRAC===1.2,
      'torso yaw comp constants'); // r332
    const pC = person(); pC.userData.build = build;
    poseClip(pC, 'fixing', 4.05, { loop: false });
    const bC = pC.userData.bones;
    const tyC = Math.min(FIXING_TORSO_YAW_CAP,
      FIXING_TORSO_YAW + FIXING_TORSO_YAW_BUILD_SLOPE
      * (1.04 - build));
    // r334: حارس مضاد أدق (عدسة 6): دلتا دقيقة
    // للعظام الثلاثة بتسامح 0.002 — تصفير أي
    // تعويض أو قلب إشارته يفشل عند كل بنية،
    // وكان حدّ الذراع القديم يمرّ بلا تعويض
    assert.ok(Math.abs((0.0685 - bC.neck.rotation.y)
        - FIXING_TORSO_YAW_NECK_FRAC * tyC) < 0.002
      && Math.abs((0.0210 - bC.head.rotation.y)
        - FIXING_TORSO_YAW_HEAD_FRAC * tyC) < 0.002
      && Math.abs((bC.upperArmL.rotation.y - 2.0705)
        - FIXING_TORSO_YAW_ARM_L_FRAC * tyC) < 0.002,
      `fixing yaw comp build=${build} neck ${bC.neck.rotation.y} head ${bC.head.rotation.y} armL ${bC.upperArmL.rotation.y}`); // r334
    (worst.fixingYawComp ??= {})[build] =
      [+bC.neck.rotation.y.toFixed(4),
       +bC.head.rotation.y.toFixed(4),
       +bC.upperArmL.rotation.y.toFixed(4)];
    worst.fixingCovByBuild[build] = +covB.toFixed(3); // r320
    worst.fixingLandYByBuild[build] = +landYB.toFixed(4); // r320
    worst.fixingMeshByBuild[build] = +minB.toFixed(4);
    assert.ok(minB > -0.0005,
      `fixing mesh build=${build} lowest ${minB} at ${argB}`);
  }
  // r249: ذروة سرعة الحوض الرأسية من إطارات الحوض نفسها —
  // النزول كان -0.83 والطلوع +1.19م/ث (سقوط/انقضاض لا ركوع)
  assert.ok(Math.abs(CLIPS.fixing.dur - 6.3) < 0.01,
    `fixing dur ${CLIPS.fixing.dur}`);
  let vyMin = 9, vyMax = -9;
  const hh = CLIPS.fixing.hips;
  for (let i = 1; i < hh.length; i++) {
    const vy = (hh[i][1] - hh[i-1][1]) * CLIPS.fixing.fps;
    vyMin = Math.min(vyMin, vy); vyMax = Math.max(vyMax, vy);
  }
  assert.ok(vyMin > -0.60, `fixing descent vy ${vyMin}`);
  assert.ok(vyMax < 0.75, `fixing rise vy ${vyMax}`);
  worst.fixingVy = [+vyMin.toFixed(2), +vyMax.toFixed(2)];
  worst.fixingSoleL = [+soleLMin.toFixed(3), +soleLMax.toFixed(3)];
  worst.fixingToeR = [+toeRMin.toFixed(3), +toeRMax.toFixed(3)];
  worst.fixingToeRAllMin = +toeRAllMin.toFixed(3);
  worst.fixingMeshMinY = +meshMinY.toFixed(4);
  worst.fixingKneeR = [+kneeRMin.toFixed(3), +kneeRMax.toFixed(3)];
  worst.fixingHandPath = +handPath.toFixed(2);
  // مفتاح الربط (r245): هندسة مقاسة وقبضة مغلقة وإخفاء بلا تسرب
  const wg = buildWrenchGeometry();
  const wp = wg.positions; let wzMin = 9, wzMax = -9, wyMax = -9;
  for (let i = 0; i < wp.length; i += 3) {
    assert.ok(Number.isFinite(wp[i] + wp[i + 1] + wp[i + 2]), 'wrench finite');
    wzMin = Math.min(wzMin, wp[i + 2]); wzMax = Math.max(wzMax, wp[i + 2]);
    wyMax = Math.max(wyMax, Math.abs(wp[i + 1]));
  }
  assert.ok(wg.triangles <= 120, `wrench tris ${wg.triangles}`);
  assert.ok(wzMax - wzMin > 0.20 && wzMax - wzMin < 0.25,
    `wrench length ${wzMax - wzMin}`);
  assert.ok(wyMax > 0.020 && wyMax < 0.028, `wrench jaw half ${wyMax}`);
  assert.ok(wrenchTipYMin > 0.05, `wrench tip ground ${wrenchTipYMin}`);
  worst.wrenchTipYMin = +wrenchTipYMin.toFixed(3);
  // r262/shahd-2042: فك المفتاح في الشغل منطقة عجلة أمامية
  // منخفضة (مقاس x -0.13..0.17, y 0.21..0.29, z 0.52..0.74)
  // بهامش ~30% فلا ينحرف خلف الجسم أو فوقه صامتًا، وسرعته
  // محدودة فلا قفزة فك بين عينتين
  assert.ok(jawLo[0]>-0.20 && jawHi[0]<0.28 && jawLo[1]>0.12
    && jawHi[1]<0.35 && jawLo[2]>0.42 && jawHi[2]<0.82,
    `fixing jaw envelope ${jawLo}..${jawHi}`);
  assert.ok(jawHi[0]-jawLo[0]<0.42 && jawHi[1]-jawLo[1]<0.15
    && jawHi[2]-jawLo[2]<0.30, 'fixing jaw spans');
  assert.ok(jawSpeedMax<3, `fixing jaw speed ${jawSpeedMax}`);
  // r270/shahd-2127 (seq1313): تصحيح كتف من جدول عمق الفك
  // يلغي اختراق وجه الصامولة (0.71م عند وقفة r267) ويضيّق
  // مدى عمق الشغل من 220 إلى <180مم، بلا ادعاء تعشيق
  assert.ok(FIXING_JAW_Z.length===CLIPS.fixing.frames.length
    && FIXING_JAW_TARGET_Z===0.696, 'jaw depth table'); // r282 هدف معوّض عن نقل القبضة -6مم
  assert.ok(jawHi[2]<0.715 && jawHi[2]-jawLo[2]<0.18,
    `jaw depth corrected ${jawLo[2]}..${jawHi[2]}`);
  // r273/shahd-2142 (seq1326): نواة الشغل وحدها بلا خلط
  // الانسحاب — عمق مستقر قرب وجه الصامولة وهبوط 3.6-3.9ث
  // مرفوع، بلا ادعاء تعشيق أو تلامس
  assert.ok(jawCoreLo>=0.668 && jawCoreHi<=0.710
    && jawCoreHi-jawCoreLo<=0.040 && jawDipLo>=0.668,
    `jaw core depth ${jawCoreLo}..${jawCoreHi} dip ${jawDipLo}`);
  // r277 (seq1342): وسيط انحياز الفتحة كان +60مم يمين و-32مم
  // تحت الصامولة، صار بحدود +10/-3مم بتقوية مكسب x ورفع ثابت
  // ساعد/معصم، بلا اختراق وجه وبلا ادعاء تعشيق. الشوط باقٍ:
  // مدى x في النواة >0.11م ومدى y >0.08م فلا انهيار حول نقطة.
  assert.equal(FIXING_MOUTH_X.length, CLIPS.fixing.frames.length);
  assert.ok(FIXING_MOUTH_TARGET_Y===0.287
    && FIXING_LIFT_FOREARM_X===-0.07 && FIXING_LIFT_HAND_X===-0.09,
    'mouth lift constants');
  const mouthSorted=[...mouthCoreX].sort((a,b)=>a-b);
  const mouthMed=mouthSorted[Math.floor(mouthSorted.length/2)];
  const mouthYSorted=[...mouthCoreY].sort((a,b)=>a-b);
  const mouthYMed=mouthYSorted[Math.floor(mouthYSorted.length/2)];
  assert.ok(Math.abs(mouthMed-FIXING_MOUTH_TARGET_X)<=0.018
    && Math.abs(mouthYMed-FIXING_MOUTH_TARGET_Y)<=0.012
    && mouthSorted[mouthSorted.length-1]-mouthSorted[0]>0.085 // r331 مدى x قلّ بـyaw الخروج (0.0915 مقاس، كان 0.103) فلا انهيار
    && mouthYSorted[mouthYSorted.length-1]-mouthYSorted[0]>0.030 // r329 مدى y قلّ بتقديم الدخول (0.032 مقاس) فلا انهيار
    && mouthYSorted[0]>=0.250 // r316 قاع حوض y ارتفع (0.257 مقاس) فلا رجوع صامت
    && jawCoreHi<=0.710,
    `mouth core med ${mouthMed},${mouthYMed} x ${mouthSorted[0]}..${mouthSorted[mouthSorted.length-1]} y ${mouthYSorted[0]}..${mouthYSorted[mouthYSorted.length-1]}`);
  worst.fixingMouthCoreX=[+mouthSorted[0].toFixed(3),+mouthMed.toFixed(3),
    +mouthSorted[mouthSorted.length-1].toFixed(3)];
  worst.fixingMouthCoreY=[+mouthYSorted[0].toFixed(3),+mouthYMed.toFixed(3),
    +mouthYSorted[mouthYSorted.length-1].toFixed(3)];
  // r280 (seq1358): المدى وحده كان يمرّر عمقًا أغلبه 0.67-0.69
  // وقفزة أخيرة تلمس الوجه — حرّاس وسيط ونصفين وكسر زمن وقفزة
  // نافذة 50مم‌ث (5 عينات) فلا تحميل أخير ولا قفزة تحرّر تشبع.
  assert.ok(FIXING_JAW_COUPLING===0.35 && FIXING_JAW_CAP_COUPLING===0.4,
    'jaw coupling constants');
  { const zs=jawCoreZ.map(([,z])=>z);
    const med=a=>{const q=[...a].sort((x,y)=>x-y);return q[Math.floor(q.length/2)];};
    const zMed=med(zs);
    const zHalf1=med(jawCoreZ.filter(([t])=>t<3.1).map(([,z])=>z));
    const zHalf2=med(jawCoreZ.filter(([t])=>t>=3.1).map(([,z])=>z));
    const zFrac=zs.filter(z=>z>=0.695).length/zs.length;
    let zJump=0;
    for (let i=5;i<zs.length;i++)
      zJump=Math.max(zJump,Math.abs(zs[i]-zs[i-5])/0.05);
    // r299: حدود عليا أيضًا فلا يمر التصاق كامل بالوجه بذريعة وسيط
    assert.ok(zMed>=0.698 && zMed<=0.704 && zHalf1>=0.696
      && zHalf1<=0.706 && zHalf2>=0.696 && zHalf2<=0.706
      && zFrac>=0.45 && zJump<=0.35,
      `jaw depth median ${zMed} halves ${zHalf1}/${zHalf2} frac ${zFrac} jump50 ${zJump}`);
    worst.fixingJawMedian=[+zMed.toFixed(3),+zHalf1.toFixed(3),
      +zHalf2.toFixed(3),+zFrac.toFixed(2),+zJump.toFixed(2)];
    // r309 (seq1502): الوسيط العام وحده مرّر تراجع العمق لحظة
    // المحاذاة نفسها (مشروط r<=20مم 0.7033->0.7028 في r307)
    // فحارس مشترك: تغطية المحاذاة لا تختفي ووسيطها المشروط
    // لا يتراجع بصمت ولا يلتصق بالوجه. عينات الاختبار أخف
    // من كثيف 1260 (مشروط البطل فيه 0.7038 بتغطية 12.3%).
    assert.ok(FIXING_JAW_ALIGN_BOOST===0.0024
      && FIXING_JAW_ALIGN_GATE===0.055
      && FIXING_JAW_ALIGN_WIDTH===0.04
      && FIXING_JAW_ALIGN_BUILD_HERO===1.04
      && FIXING_JAW_ALIGN_BUILD_ZERO===1.35,
      'jaw align boost constants'); // r310 دفعة صفر عند 1.35
    const condZ=zs.filter((z,i)=>Math.hypot(
      mouthCoreX[i]-FIXING_MOUTH_TARGET_X,
      mouthCoreY[i]-FIXING_MOUTH_TARGET_Y)<=0.02);
    const condFrac=condZ.length/zs.length;
    const condMed=condZ.length?med(condZ):0;
    // r312: خفض رفع نافذة y رفع تغطية المحاذاة كثيفًا
    // 12.3->32.8% فالحارس أشد تغطية، وذروة كل بنية أشد
    // أعلاه بهامش حارس أوسع من 0.1مم بتاع r310
    assert.ok(FIXING_LIFT_DIP===0.7 && FIXING_LIFT_DIP_PULL===0.009
      && FIXING_LIFT_DIP_T0===2.8 && FIXING_LIFT_DIP_T1===3.9,
      'jaw lift dip constants');
    assert.ok(FIXING_LIFT_BOOST===1.3 && FIXING_LIFT_BOOST_XCOMP===0.052
      && FIXING_LIFT_BOOST_PUSH===0.012 && FIXING_LIFT_BOOST_T0===2.05
      && FIXING_LIFT_BOOST_T1===2.65 && FIXING_LIFT_BOOST_EDGE===0.35,
      'jaw lift boost constants'); // r316 نتوء حوض y
    // r314: تغطية البطل كثيفًا 32.8->37.6% والمشروط
    // 0.7018->0.7024 فالحارس أشد تغطية ووسيطًا
    // r316: تغطية البطل كثيفًا 37.6->52.6% (اختبار 0.448)
    assert.ok(condFrac>=0.40 && condMed>=0.7010 && condMed<=0.7075,
      `jaw conditional frac ${condFrac} med ${condMed}`);
    worst.fixingJawConditional=[+condFrac.toFixed(3),
      +condMed.toFixed(4)];
    // r321 (seq1582): حدّ x متأخر -0.055راد نافذة
    // 3.30-3.95ث رفع تغطية البطل كثيفًا 53.0->67.6%
    // (دلاء 3.4-3.6 صفر->100 و3.6-3.8 صفر->49) بثمن
    // سحب z للخلف في النافذة؛ حارس نافذة سلوكي ثابت
    // 3.4-3.9ث لا يتحرك مع الثوابت فلا تراجع صامت
    assert.ok(FIXING_MOUTH_LATE_EXTRA===-0.055
      && FIXING_MOUTH_LATE_T0===3.30
      && FIXING_MOUTH_LATE_T1===3.95
      && FIXING_MOUTH_LATE_EDGE===0.25,
      'mouth late extra constants'); // r321
    const lateIdx=jawCoreZ.map(([tt],i)=>[tt,i])
      .filter(([tt])=>tt>=3.4&&tt<=3.9).map(([,i])=>i);
    const lateCov=lateIdx.filter(i=>Math.hypot(
      mouthCoreX[i]-FIXING_MOUTH_TARGET_X,
      mouthCoreY[i]-FIXING_MOUTH_TARGET_Y)<=0.02).length
      / lateIdx.length;
    const lateX=lateIdx.map(i=>mouthCoreX[i]);
    assert.ok(lateCov>=0.45
      && Math.max(...lateX)-Math.min(...lateX)>0.008
      && Math.min(...lateX)>=-0.01,
      `mouth late window cov ${lateCov} x ${Math.min(...lateX)}..${Math.max(...lateX)}`); // r321
    worst.fixingLateWindow=[+lateCov.toFixed(3),
      +Math.min(...lateX).toFixed(3),
      +Math.max(...lateX).toFixed(3)];
    // r322 (seq1595): رفع متمحور حول build=1 رفع
    // أرضية تغطية البنى كثيفًا 64.9->67.9 وبطل
    // 67.6->71.0 بلا مساس عمق/ذروات/قاعين؛ حارس
    // سلوكي بنافذتين ثابتتين على بيانات البطل
    assert.ok(FIXING_LIFT_BUILD_SLIM===0.8
      && FIXING_LIFT_BUILD_HEAVY===1.2
      && FIXING_LIFT_BUILD_XCOMP===0.04
      && FIXING_LIFT_BUILD_PUSH===0.00923
      && FIXING_LIFT_HEAVY_T0===3.50
      && FIXING_LIFT_HEAVY_T1===3.85
      && FIXING_LIFT_HEAVY_EDGE_IN===0.20
      && FIXING_LIFT_HEAVY_EDGE_OUT===0.15,
      'lift build-centered constants'); // r322
    const covWin=(a,b)=>{ const idx=jawCoreZ
      .map(([tt],i)=>[tt,i])
      .filter(([tt])=>tt>=a&&tt<=b).map(([,i])=>i);
      return idx.filter(i=>Math.hypot(
        mouthCoreX[i]-FIXING_MOUTH_TARGET_X,
        mouthCoreY[i]-FIXING_MOUTH_TARGET_Y)<=0.02).length
        / idx.length; };
    const covTrough=covWin(2.4,2.8), covLate=covWin(3.6,4.0);
    assert.ok(covTrough>=0.30 && covLate>=0.58,
      `lift build windows trough ${covTrough} late ${covLate}`); // r322
    worst.fixingLiftBuild=[+covTrough.toFixed(3),
      +covLate.toFixed(3)];
    // r323: حدّ حوض بهضبة بنية رفع تغطية البطل كثيفًا
    // 71.0->75.6 وأرضية البنى 67.9->73.5؛ حارس سلوكي
    // بنافذة حوض ثابتة أشد من r322 على بيانات البطل
    assert.ok(FIXING_LIFT_TROUGH===0.24
      && FIXING_LIFT_TROUGH_BUILD_ZERO===1.22
      && FIXING_LIFT_TROUGH_BUILD_SPAN===0.18,
      'lift trough constants'); // r323
    const covTroughCore=covWin(2.4,2.6);
    assert.ok(covTroughCore>=0.25, // عينات الاختبار أخف: 0.048->0.333
      `lift trough core cov ${covTroughCore}`); // r323
    worst.fixingLiftTrough=+covTroughCore.toFixed(3);
    // r324: حدّ خروج مقترن رفع تغطية البطل كثيفًا
    // 75.6->79.7 (دلو 4.0-4.2 نفسه ما زال صفرًا،
    // المكسب من كتفيه)؛ حارس كتف ثابت + ثوابت
    assert.ok(FIXING_MOUTH_EXIT===0.085
      && FIXING_MOUTH_EXIT_BUILD_SLOPE===0.10
      && FIXING_MOUTH_EXIT_T0===3.85
      && FIXING_MOUTH_EXIT_T1===4.20
      && FIXING_MOUTH_EXIT_EDGE===0.15
      && FIXING_JAW_EXIT_PULL===0.30
      && FIXING_LIFT_EXIT===3.0,
      'mouth exit constants'); // r324
    const covExitShoulder=covWin(4.15,4.35);
    assert.ok(covExitShoulder>=0.35,
      `mouth exit shoulder cov ${covExitShoulder}`); // r324
    worst.fixingMouthExit=+covExitShoulder.toFixed(3);
    // r325: ذيل غلاف خروج للنحيف فقط رفع تغطيته
    // كثيفًا 74.3->79.8 و0.85 74.1->80.4 وبقية
    // البنى ثابتة؛ حارس ثوابت (بيانات الاختبار بطل
    // لا يمسّه الذيل، فلا حارس سلوكي هنا)
    assert.ok(FIXING_MOUTH_EXIT_TAIL===0.15
      && FIXING_JAW_EXIT_TAIL_PULL===0.40,
      'mouth exit tail constants'); // r325
    worst.fixingMouthExitTail=FIXING_MOUTH_EXIT_TAIL; }
  worst.fixingJawCore = [+jawCoreLo.toFixed(3), +jawCoreHi.toFixed(3),
    +jawDipLo.toFixed(3)];
  worst.fixingJaw = jawLo.map((v,k)=>[+v.toFixed(3),+jawHi[k].toFixed(3)]);
  // هدف أقرب عجلة: أمامي/خلفي وجانب صحيح وبديل منتهٍ
  { const out={};
    fixingWheelTarget(0,0,0, 2,-3, out); // heading0: fwd=(0,-1) فأمامي z=-1.35
    assert.ok(Math.abs(out.z+1.35)<1e-9 && Math.abs(Math.abs(out.x)-0.82)<1e-9
      && out.along===1.35, `wheel front ${JSON.stringify(out)}`);
    fixingWheelTarget(0,0,0, -2,-3, out);
    assert.ok(out.along===1.35 && out.side===0.82 && out.x===-0.82, 'wheel side sign');
    fixingWheelTarget(10,20,Math.PI/2, 10,20, out);
    assert.ok(Math.abs(Math.hypot(out.x-10,out.z-20)-Math.hypot(1.35,0.82))<1e-9,
      'wheel radius from center');
    fixingWheelTarget(5,7,NaN,0,0,out);
    assert.ok(out.x===5 && out.z===7, 'wheel fallback center');
  }
  // r264/shahd-2057 (seq1284): وقفة بجانب العجلة في مدى الفك.
  // heading0: أمامي z=-1.35، جهة side+ عند x سالب. الوقفة
  // |side|=0.82+0.80=1.62 فأصل البطل 0.71م من وجه الإطار
  // (0.91) داخل مدى الفك z 0.517..0.737، وalong معوّض -0.022
  { const out={};
    fixingStance(0,0,0,-1.6,-1.35,out);
    assert.ok(out.ok && Math.abs(out.x+1.62)<1e-9
      && Math.abs(out.z+1.328)<1e-9 && out.dist<0.05,
      `stance near ${JSON.stringify(out)}`);
    assert.ok(Math.abs(Math.abs(out.side)-0.91-0.71)<1e-9
      && FIXING_STANCE_OUT===0.80, 'stance 0.71 from tyre face');
    // مرآة الجهتين: side ينعكس وalong يختلف بتعويض الفك فقط
    const o2={}; fixingStance(0,0,0,1.6,-1.35,o2);
    assert.ok(o2.ok && Math.abs(o2.side+out.side)<1e-9
      && Math.abs(Math.abs(o2.along-out.along)-0.044)<1e-9,
      `stance mirror ${JSON.stringify(o2)}`);
    // heading مائل: تدوير العربية والبطل معًا يدوّر الوقفة
    const th=0.7, c=Math.cos(th), sn=Math.sin(th);
    const rot=(x,z)=>[x*c+z*sn, -x*sn+z*c]; // تدوير heading بنفس اتفاقية fwd=(-sin,-cos)
    const [hx,hz]=rot(-1.6,-1.35), o3={};
    fixingStance(0,0,th,hx,hz,o3);
    const [ex,ez]=rot(out.x,out.z);
    assert.ok(o3.ok && Math.abs(o3.x-ex)<1e-9 && Math.abs(o3.z-ez)<1e-9,
      `stance rotated ${JSON.stringify(o3)} vs ${ex},${ez}`);
    // رفض بلا نقل: بعيد، جهة أخرى بعيدة، داخل البدن، NaN
    for (const [hx2,hz2,label] of [[-4,-1,'far'],[1.6,3,'other'],
        [-0.5,-1.35,'inside'],[NaN,0,'nan'],[0,Infinity,'inf']]) {
      const o4={ok:true,x:99,z:99,dist:99};
      fixingStance(0,0,0,hx2,hz2,o4);
      assert.ok(!o4.ok && (o4.x===hx2 || Number.isNaN(hx2)) && (o4.z===hz2 || !Number.isFinite(hz2)),
        `stance reject ${label} ${JSON.stringify(o4)}`);
    }
    assert.ok(FIXING_STANCE_MAX===1.2, 'stance glide cap');
    worst.fixingStance=[out.x,out.z,+out.dist.toFixed(3)];
  }
  // r267/shahd-2112 (seq1300): أدنى صامولة حقيقية من طور دوران
  // العجلة — مسح طور كامل للجهتين: مركزها y 0.283..0.292 دائمًا
  // (داخل نطاق الفك العلوي) وإزاحتها الطولية ≤27.6مم، والوقفة
  // تنزاح بها طوليًا فوق تعويض الفك، وتُقص عند نصف قطر الدائرة
  { let yLo=9, yHi=-9, aHi=0;
    for (const sgn of [1,-1]) for (let i=0;i<720;i++) {
      const o=fixingLowestLug(i/720*2*Math.PI, sgn, {});
      yLo=Math.min(yLo,o.y); yHi=Math.max(yHi,o.y);
      aHi=Math.max(aHi,Math.abs(o.along));
      assert.ok(o.index>=0 && o.index<5, 'lug index range');
    }
    assert.ok(yLo>0.282 && yHi<0.293, `lowest lug y ${yLo}..${yHi}`);
    assert.ok(aHi>0.027 && aHi<0.028, `lowest lug along max ${aHi}`);
    const l0=fixingLowestLug(0,1,{}), l0b=fixingLowestLug(0,-1,{});
    assert.ok(Math.abs(l0.y-0.283)<1e-9 && Math.abs(l0.along)<1e-9
      && Math.abs(l0b.y-0.283)<1e-9, 'lug spin0 lowest centered');
    const ln=fixingLowestLug(NaN,1,{});
    assert.ok(ln.along===0 && Number.isNaN(ln.y), 'lug NaN no shift');
    const st={}, stL={}, stC={};
    fixingStance(0,0,0,-1.6,-1.35,st);
    fixingStance(0,0,0,-1.6,-1.35,stL,0.0276);
    fixingStance(0,0,0,-1.6,-1.35,stC,9);
    assert.ok(stL.ok && Math.abs((stL.along-st.along)-0.0276)<1e-9
      && Math.abs(stL.side-st.side)<1e-9, 'stance shifts to lug');
    assert.ok(Math.abs((stC.along-st.along)-FIXING_LUG_RADIUS)<1e-9,
      'stance lug shift clamped');
    const stR={}; fixingStance(0,0,0,-4,-1,stR,0.0276);
    assert.ok(!stR.ok && stR.x===-4 && stR.z===-1,
      'stance lug reject still no move');
    worst.fixingLug=[+yLo.toFixed(3),+yHi.toFixed(3),+aHi.toFixed(4)];
  }
  const pw = person(); pw.userData.wrench = { visible: true };
  poseClip(pw, 'fixing', 2.6, { loop: false });
  assert.equal(pw.userData.wrench.visible, false,
    'poseClip hides wrench; host shows fixing only');
  const bw = pw.userData.bones;
  assert.ok(bw.index1R.rotation.z < -0.6 && bw.pinky2R.rotation.z < -1.3,
    `wrench grip curl ${bw.index1R.rotation.z} ${bw.pinky2R.rotation.z}`);
  assert.ok(bw.thumb1R.rotation.x > 0.4 && bw.thumb1R.rotation.y > 0.8,
    `wrench thumb opposition ${bw.thumb1R.rotation.x} ${bw.thumb1R.rotation.y}`);
  assert.ok(Math.abs(bw.index1L.rotation.z) < 0.35,
    'left hand stays relaxed support');
  // r283: فجوة أطراف الأصابع عن عمود المفتاح في إطار handR
  // المحلي (مراكز عظام لصندوق 9x24مم عند WRENCH_GRIP)
  {
    const shaft = { x: [WRENCH_GRIP[0] - 0.0045, WRENCH_GRIP[0] + 0.0045],
      y: [WRENCH_GRIP[1] - 0.012, WRENCH_GRIP[1] + 0.012],
      z: [WRENCH_GRIP[2] - 0.065, WRENCH_GRIP[2] + 0.095] };
    const boxD = q => Math.hypot(
      Math.max(shaft.x[0] - q[0], 0, q[0] - shaft.x[1]),
      Math.max(shaft.y[0] - q[1], 0, q[1] - shaft.y[1]),
      Math.max(shaft.z[0] - q[2], 0, q[2] - shaft.z[1]));
    const segD = (a, b) => { let m = 9;
      for (let i = 0; i <= 40; i++) { const t = i / 40;
        m = Math.min(m, boxD(a.map((v, k) => v + (b[k] - v) * t))); }
      return m; };
    const hand = rest.handR.pos, tips = [], proxs = [];
    FINGERS.forEach(([name, z, lens], fi) => {
      const curl = WRENCH_CURL[fi];
      assert.ok(curl[0] <= 0.95 && curl[1] <= 1.65 && curl[2] <= 0.85,
        `wrench curl anatomy ${name} ${curl}`);
      let q = [rest[name + '1R'].pos[0] - hand[0],
        rest[name + '1R'].pos[1] - hand[1], z];
      const pts = [[...q]]; let ang = 0;
      for (let j = 0; j < 3; j++) { ang -= curl[j];
        const dx = -0.002, dy = -lens[j];
        const c = Math.cos(ang), sn = Math.sin(ang);
        q = [q[0] + dx * c - dy * sn, q[1] + dx * sn + dy * c, z];
        pts.push([...q]); }
      tips.push(boxD(pts[3])); proxs.push(segD(pts[0], pts[1]));
      assert.ok(boxD(pts[3]) < 0.012,
        `wrench fingertip gap ${name} ${boxD(pts[3])}`);
      // r288: مركز القريبة وكيل تقريبي (وسطى 6.9مم) والسطح
      // المجلّد أدناه هو الحارس الحقيقي بلا اختراق
      assert.ok(segD(pts[0], pts[1]) > 0.006,
        `wrench proximal penetration ${name} ${segD(pts[0], pts[1])}`);
    });
    worst.wrenchGrip = { tipMm: tips.map(v => +(v * 1000).toFixed(1)),
      proxMm: proxs.map(v => +(v * 1000).toFixed(1)) };
    // r286: إبهام القبضة لا يعبر صندوق العمود بمركز عظمته
    // (FK بمفاصل الراحة المحلية ودوران Euler XYZ كما THREE)
    const rot = ([x, y, z]) => { const cx = Math.cos(x), sx = Math.sin(x),
      cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
      return [[cy * cz, -cy * sz, sy],
        [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
        [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy]]; };
    const mul = (A, B) => A.map(r => B[0].map((_, j) =>
      r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
    const mv = (A, v) => A.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
    const OFF = [[0.018, -0.042, 0.042], [-0.006, -0.036, 0.012],
      [-0.004, -0.030, 0.009]];
    let R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], q = [0, 0, 0];
    const tpts = [];
    for (let j = 0; j < 3; j++) {
      q = q.map((v, k) => v + mv(R, OFF[j])[k]); tpts.push([...q]);
      const [tz, tx, ty] = WRENCH_THUMB[j]; R = mul(R, rot([tx, ty, tz])); }
    tpts.push(q.map((v, k) => v + mv(R, [-0.0033, -0.0245, 0.0073])[k]));
    const tsegs = [0, 1, 2].map(j => segD(tpts[j], tpts[j + 1]));
    // r290: مركز القريبة 7.38مم بعد قبضة +1مم x، وسطح مثلثات
    // البطل أدناه (إبهام 0.93مم بلا داخل) هو حارس الاختراق
    assert.ok(tsegs[1] > 0.007 && tsegs[1] < 0.012,
      `wrench thumb proximal crosses/floats shaft ${tsegs[1]}`);
    assert.ok(tsegs[2] > 0.006 && tsegs[2] < 0.012, // r290 مركز 6.46 بعد قبضة +1مم x ومثلثات البطل أدناه الحارس
      `wrench thumb distal crosses/floats shaft ${tsegs[2]}`);
    worst.wrenchThumb = { segMm: tsegs.map(v => +(v * 1000).toFixed(1)),
      tipMm: +(boxD(tpts[3]) * 1000).toFixed(1) };
    // r288/shahd-2312: سطح الشبكة المجلّدة نفسه ضد صندوق
    // العمود (كان 7.4/8.9/6.5/2.3 وإبهام 2.2مم بلا اختراق،
    // فالقبضة طافية رغم سلامة مراكز العظام). يد محلية:
    // تصفير ما فوق الأصابع فإطار اليد = راحتها.
    const ps = person(); poseClip(ps, 'fixing', 2.6, { loop: false });
    for (const n in ps.userData.bones)
      if (!/^(index|middle|ring|pinky|thumb)\dR$/.test(n)) {
        const r = ps.userData.bones[n].rotation; r.x = r.y = r.z = 0; }
    ps.userData.bones.hips.position.x = 0;
    ps.userData.bones.hips.position.y = rest.hips.pos[1];
    ps.userData.bones.hips.position.z = 0;
    const ws = fk(ps.userData.bones, rest.hips.pos);
    const surf = {}; let surfInside = 0;
    for (let v = 0; v < meshGeo.vertices; v++) {
      const inf = [];
      for (let k = 0; k < 4; k++) { const wt = meshGeo.skinWeights[v * 4 + k];
        if (wt > 0) inf.push([BONES[meshGeo.skinIndices[v * 4 + k]][0], wt]); }
      const main = inf.reduce((a, b) => b[1] > a[1] ? b : a)[0];
      if (!/^(index|middle|ring|pinky|thumb)\dR$/.test(main)) continue;
      const vx = meshGeo.positions[v * 3], vy = meshGeo.positions[v * 3 + 1],
        vz = meshGeo.positions[v * 3 + 2], q = [0, 0, 0];
      for (const [bn, wt] of inf) {
        let d = [vx - rest[bn].pos[0], vy - rest[bn].pos[1],
          vz - rest[bn].pos[2]];
        for (const e of [...ws[bn].chain].reverse()) { // rot مظللة أعلاه
          let [x, y, z] = d; const [ex, ey, ez] = e;
          let c = Math.cos(ez), sn = Math.sin(ez);
          [x, y] = [x * c - y * sn, x * sn + y * c];
          c = Math.cos(ey); sn = Math.sin(ey);
          [x, z] = [x * c + z * sn, -x * sn + z * c];
          c = Math.cos(ex); sn = Math.sin(ex);
          [y, z] = [y * c - z * sn, y * sn + z * c]; d = [x, y, z]; }
        for (let k = 0; k < 3; k++)
          q[k] += wt * (ws[bn].pos[k] + d[k] - hand[k]); }
      const f = main.replace(/\dR$/, '');
      surf[f] = Math.min(surf[f] ?? 9, boxD(q));
      if (q[0] > shaft.x[0] && q[0] < shaft.x[1] && q[1] > shaft.y[0]
        && q[1] < shaft.y[1] && q[2] > shaft.z[0] && q[2] < shaft.z[1])
        surfInside++;
    }
    assert.equal(surfInside, 0, `wrench surface inside shaft ${surfInside}`);
    // r290: رؤوس build=1 وكيل ثانوي أعيدت معايرته بعد نقل
    // القبضة +1مم x؛ حارس المثلثات عند البطل أدناه هو الحقيقة
    for (const [f, cap] of [['index', 0.0055], ['middle', 0.0072],
      ['ring', 0.0054], ['pinky', 0.0027], ['thumb', 0.0032]])
      assert.ok(surf[f] < cap, `wrench surface gap ${f} ${surf[f]}`);
    worst.wrenchSurfaceMm = Object.fromEntries(Object.entries(surf)
      .map(([f, d]) => [f, +(d * 1000).toFixed(1)]));
    // r290/shahd-2327 (نقد توحة seq1402): سطح مثلثات البطل
    // build=1.04 نفسه — هندسة 1.04 وراحة/FK مزاحة buildJointX
    // (هندسة 1.04 مع راحة 1 توهم انزياحًا ~3مم). عينات مراكز
    // وجوه ومنتصفات حواف لمثلثات إصبع واحد ضد صندوق العمود
    // 3D: كانت سبابة 2.76 وخنصر صفر بعينة داخل العمود، فصارت
    // 1.19/1.09/1.09/0.64 وإبهام 0.93 بلا عينة داخل. فجوات
    // موجبة فلا ادعاء تلامس، وبنى غير البطل خارج هذا الحارس.
    {
      const rotV = (e, v) => { let [x, y, z] = v; const [ex, ey, ez] = e;
        let c = Math.cos(ez), sn = Math.sin(ez);
        [x, y] = [x * c - y * sn, x * sn + y * c];
        c = Math.cos(ey); sn = Math.sin(ey);
        [x, z] = [x * c + z * sn, -x * sn + z * c];
        c = Math.cos(ex); sn = Math.sin(ex);
        [y, z] = [y * c - z * sn, y * sn + z * c]; return [x, y, z]; };
      const geoH = buildPersonGeometry({ build: 1.04 });
      const restH = {}; for (const [n, par, pos] of BONES)
        restH[n] = { p: par, pos: [buildJointX(n, 1.04), pos[1], pos[2]] };
      const worldH = {};
      for (const [n, par] of BONES) {
        const e = [ps.userData.bones[n].rotation.x,
          ps.userData.bones[n].rotation.y, ps.userData.bones[n].rotation.z];
        if (!par) { worldH[n] = { pos: restH.hips.pos, chain: [e] }; continue; }
        const pp = restH[par].pos, pos = restH[n].pos;
        let v = [pos[0] - pp[0], pos[1] - pp[1], pos[2] - pp[2]];
        for (const ce of [...worldH[par].chain].reverse()) v = rotV(ce, v);
        worldH[n] = { pos: worldH[par].pos.map((a, k) => a + v[k]),
          chain: [...worldH[par].chain, e] };
      }
      const handH = restH.handR.pos, skinH = [], mainH = [];
      for (let v = 0; v < geoH.vertices; v++) {
        const inf = [];
        for (let k = 0; k < 4; k++) { const wt = geoH.skinWeights[v * 4 + k];
          if (wt > 0) inf.push([BONES[geoH.skinIndices[v * 4 + k]][0], wt]); }
        mainH.push(inf.reduce((a, b) => b[1] > a[1] ? b : a)[0]);
        const vx = geoH.positions[v * 3], vy = geoH.positions[v * 3 + 1],
          vz = geoH.positions[v * 3 + 2], q = [0, 0, 0];
        for (const [bn, wt] of inf) {
          let d = [vx - restH[bn].pos[0], vy - restH[bn].pos[1],
            vz - restH[bn].pos[2]];
          for (const e of [...worldH[bn].chain].reverse()) d = rotV(e, d);
          for (let k = 0; k < 3; k++)
            q[k] += wt * (worldH[bn].pos[k] + d[k] - handH[k]);
        }
        skinH.push(q);
      }
      const tri = {}; let triInside = 0;
      for (let t = 0; t < geoH.indices.length; t += 3) {
        const idx = [geoH.indices[t], geoH.indices[t + 1], geoH.indices[t + 2]];
        const mains = idx.map(i => mainH[i]);
        if (!mains.every(m => /^(index|middle|ring|pinky|thumb)\dR$/.test(m)))
          continue;
        const f = mains[0].replace(/\dR$/, '');
        if (!mains.every(m => m.replace(/\dR$/, '') === f)) continue;
        const qs = idx.map(i => skinH[i]);
        // r293: الرؤوس نفسها في العينات (مراكز/منتصفات وحدها
        // قد تفوّت اختراق رأس، إبهام رؤوسه 0.58مم لا 0.93)
        const samples = [...qs,
          qs[0].map((a, k) => (a + qs[1][k] + qs[2][k]) / 3),
          ...[0, 1, 2].map(j => qs[j].map((a, k) => (a + qs[(j + 1) % 3][k]) / 2))];
        for (const q of samples) {
          tri[f] = Math.min(tri[f] ?? 9, boxD(q));
          if (q[0] > shaft.x[0] && q[0] < shaft.x[1] && q[1] > shaft.y[0]
            && q[1] < shaft.y[1] && q[2] > shaft.z[0] && q[2] < shaft.z[1])
            triInside++;
        }
      }
      assert.equal(triInside, 0, `hero wrench triangle inside shaft ${triInside}`);
      // r293/shahd-2342: وسطى لسقف MCP فمثلثاتها 0.92مم،
      // والعتبات أضيق (+~0.2مم فوق المقاس) مع حد أدنى
      // >0.15مم حتى لا يمر اقتراب شبه مخترق صامتًا
      for (const [f, cap] of [['index', 0.0014], ['middle', 0.00115],
        ['ring', 0.0013], ['pinky', 0.00085], ['thumb', 0.0008]])
        assert.ok(tri[f] < cap && tri[f] > 0.00015,
          `hero wrench triangle gap ${f} ${tri[f]}`);
      worst.wrenchHeroTriMm = Object.fromEntries(Object.entries(tri)
        .map(([f, d]) => [f, +(d * 1000).toFixed(2)]));
      // r293 (نقد توحة seq1416): انفصال الأصابع الحقيقي
      // رؤوس شبكة لا حدود محدبة — مقاس سبابة-وسطى 6.29
      // ووسطى-بنصر 6.39 وبنصر-خنصر 7.59 وسبابة-إبهام
      // 2.14مم، والعتبات ~65% من المقاس
      const ptsH = {};
      for (let v = 0; v < geoH.vertices; v++) {
        if (!/^(index|middle|ring|pinky|thumb)\dR$/.test(mainH[v])) continue;
        (ptsH[mainH[v].replace(/\dR$/, '')] ??= []).push(skinH[v]);
      }
      const sep = {};
      for (const [a, b, floor] of [['index', 'middle', 0.004],
        ['middle', 'ring', 0.004], ['ring', 'pinky', 0.005],
        ['index', 'thumb', 0.0014]]) {
        let best = 9;
        for (const qa of ptsH[a]) for (const qb of ptsH[b]) {
          const d = Math.hypot(qa[0] - qb[0], qa[1] - qb[1], qa[2] - qb[2]);
          if (d < best) best = d;
        }
        sep[a + '-' + b] = +(best * 1000).toFixed(2);
        assert.ok(best > floor, `hero finger separation ${a}-${b} ${best}`);
      }
      worst.wrenchSepMm = sep;
    }
  }
}

/* r357/shahd-0942: حارس ياقة موقّع point-triangle — حلقة k2
   بتوقيع chest0.50/neck0.50 (18 رأسًا) مقابل مثلثات جذع/رقبة/
   رأس غير الياقة، راحة وميل جانبي ورفع رأس، 3 بنيات. السالب
   اختراق؛ الأمام مدفون في منحدر الترابيس بالتصميم فالعتبة
   -6مم لا صفر (مقاس أسوأ -4.6 عبر 8 أوضاع×5 بنيات قميص). */
{
  const sub=(u,v)=>u.map((x,i)=>x-v[i]), dot=(u,v)=>u.reduce((a,x,i)=>a+x*v[i],0);
  const closestTri=(p,a,b,c)=>{ const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a);
    const d1=dot(ab,ap),d2=dot(ac,ap); if(d1<=0&&d2<=0)return a;
    const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp); if(d3>=0&&d4<=d3)return b;
    const vc=d1*d4-d3*d2;
    if(vc<=0&&d1>=0&&d3<=0){const v=d1/(d1-d3);return a.map((x,i)=>x+v*ab[i]);}
    const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp); if(d6>=0&&d5<=d6)return c;
    const vb=d5*d2-d1*d6;
    if(vb<=0&&d2>=0&&d6<=0){const w=d2/(d2-d6);return a.map((x,i)=>x+w*ac[i]);}
    const va=d3*d6-d5*d4;
    if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0){const w=(d4-d3)/((d4-d3)+(d5-d6));
      return b.map((x,i)=>x+w*(c[i]-b[i]));}
    const den=1/(va+vb+vc),v=vb*den,w=vc*den;
    return a.map((x,i)=>x+ab[i]*v+ac[i]*w); };
  const JOINT={neck:[0,1.44,0],head:[0,1.52,0.01]};
  const skinPt=(p,w,pose)=>{ let out=[0,0,0];
    for(const [bone,wt] of Object.entries(w)){ let q=p;
      if(JOINT[bone]){ const j=JOINT[bone];
        const d=rot(pose[bone]||[0,0,0],[p[0]-j[0],p[1]-j[1],p[2]-j[2]]);
        q=[d[0]+j[0],d[1]+j[1],d[2]+j[2]]; }
      out=out.map((v,i)=>v+wt*q[i]); } return out; };
  worst.collarK2Mm={};
  for(const [outfit,extra,k2n,lim] of [['shirt',{},18,-0.006],
      ['robe',{robe:0xd8cfc0},21,-0.0075]]) // r360: جلابية 21/حلقة، عتبة سلك تعثر لا حد فيزيائي
  for(const build of [0.7,1.04,1.35]){
    const g=buildPersonGeometry({build,...extra});
    const W=[],P=[];
    for(let i=0;i<g.vertices;i++){ const w={};
      for(let k=0;k<4;k++) if(g.skinWeights[i*4+k]>0)
        w[BONES[g.skinIndices[i*4+k]][0]]=g.skinWeights[i*4+k];
      W.push(w); P.push([g.positions[i*3],g.positions[i*3+1],g.positions[i*3+2]]); }
    const sig=(i,a,b)=>Math.abs((W[i].chest||0)-a)<0.002
      &&Math.abs((W[i].neck||0)-b)<0.002;
    const isCollar=i=>P[i][1]>1.40&&P[i][1]<1.53
      &&Math.hypot(P[i][0],P[i][2])<0.135
      &&(sig(i,0.9,0.1)||sig(i,0.5,0.5)||sig(i,0.3,0.7));
    const k2=P.map((p,i)=>i).filter(i=>sig(i,0.5,0.5)
      &&P[i][1]>1.44&&P[i][1]<1.51&&Math.hypot(P[i][0],P[i][2])<0.09);
    assert.equal(k2.length,k2n,`collar k2 count ${outfit} build=${build} ${k2.length}`);
    const triIds=[];
    for(let t=0;t<g.indices.length;t+=3){ const ids=[g.indices[t],g.indices[t+1],g.indices[t+2]];
      if(ids.some(isCollar)) continue;
      if(ids.some(i=>P[i][1]<1.36||P[i][1]>1.58||Math.hypot(P[i][0],P[i][2])>0.19)) continue;
      if(ids.some(i=>Object.keys(W[i]).some(b=>!['chest','neck','head','spine'].includes(b)))) continue;
      triIds.push(ids); }
    assert.ok(triIds.length>100,`collar tris build=${build} ${triIds.length}`);
    for(const [poseName,pose] of [['rest',{}],
        ['roll',{neck:[0,0,0.3],head:[0,0,0.15]}],
        ['pitchUp',{neck:[-0.3,0,0],head:[-0.15,0,0]}]]){
      const posed=P.map((p,i)=>skinPt(p,W[i],pose));
      const tris=triIds.map(ids=>ids.map(i=>posed[i]));
      let mn=9; const ds=[];
      for(const i of k2){ let best=9,bs=0;
        for(const [a,b,c] of tris){ const q=closestTri(posed[i],a,b,c);
          const d=Math.hypot(posed[i][0]-q[0],posed[i][1]-q[1],posed[i][2]-q[2]);
          if(d<best){ best=d;
            const u=sub(b,a),v=sub(c,a);
            let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
            const nl=Math.hypot(...n)||1; n=n.map(x=>x/nl);
            const cen=[(a[0]+b[0]+c[0])/3,0,(a[2]+b[2]+c[2])/3];
            if(n[0]*cen[0]+n[2]*cen[2]<0&&Math.hypot(cen[0],cen[2])>0.01)
              n=n.map(x=>-x);
            bs=dot(sub(posed[i],q),n)>=0?d:-d; } }
        ds.push(bs); mn=Math.min(mn,bs); }
      ds.sort((a,b)=>a-b);
      worst.collarK2Mm[`${outfit}/${build}/${poseName}`]=[+(mn*1000).toFixed(1),
        +(ds[ds.length>>1]*1000).toFixed(1)];
      assert.ok(mn>lim,
        `collar k2 signed ${outfit} build=${build} ${poseName} min ${mn}`); // r357/r360
    }
  }
}

/* r361/shahd-1012: حارس علائقي لمدى حلقات الياقة k1/k2/k3 —
   جلابية مقابل قميص لكل بنية ومحور، فإرجاع انكماش csx/csz
   على أي حلقة (z=0.92) يفشل بلا تثبيت ثابت حرفي، وتكبير
   الياقتين معًا يمر. k1 بتوقيع chest0.90/neck0.10 وأعلى
   من k0، وk2/k3 بتوقيعيهما. */
{
  const spans=extra=>{ const out={};
    for(const build of [0.7,1.04,1.35]){
      const g=buildPersonGeometry({build,...extra});
      const ring={k1:[],k2:[],k3:[]};
      for(let i=0;i<g.vertices;i++){ const w={};
        for(let k=0;k<4;k++) if(g.skinWeights[i*4+k]>0)
          w[BONES[g.skinIndices[i*4+k]][0]]=g.skinWeights[i*4+k];
        const p=[g.positions[i*3],g.positions[i*3+1],g.positions[i*3+2]];
        if(p[1]<1.40||p[1]>1.53||Math.hypot(p[0],p[2])>0.135) continue;
        const sig=(a,b)=>Math.abs((w.chest||0)-a)<0.002
          &&Math.abs((w.neck||0)-b)<0.002;
        if(sig(0.9,0.1)&&p[1]>1.478) ring.k1.push(p);
        else if(sig(0.5,0.5)) ring.k2.push(p);
        else if(sig(0.3,0.7)) ring.k3.push(p); }
      out[build]={};
      for(const [k,pts] of Object.entries(ring)){
        assert.ok(pts.length>8,`collar span ${k} build=${build} ${pts.length}`);
        out[build][k]=[0,2].map(ax=>
          Math.max(...pts.map(p=>p[ax]))-Math.min(...pts.map(p=>p[ax])));
        out[build][k].zF=Math.max(...pts.map(p=>p[2])); } }
    return out; };
  const shirt=spans({}), robe=spans({robe:0xd8cfc0});
  worst.collarSpanRatio={};
  for(const build of [0.7,1.04,1.35]){
    /* شريط أمامي k1-k2 موجب: كان -0.7مم نحيفًا قبل r361 */
    const bandF=robe[build].k1.zF-robe[build].k2.zF;
    worst.collarSpanRatio[`${build}/bandFrontMm`]=+(bandF*1000).toFixed(1);
    assert.ok(bandF>0.002,`robe collar front band build=${build} ${bandF}`);
    for(const k of ['k1','k2','k3'])
      for(let ax=0;ax<2;ax++){
        if(k==='k1'&&ax===1) continue; // مدى z لـk1 يخلطه شق V وdy الأمامي بين الزيين
        const ratio=robe[build][k][ax]/shirt[build][k][ax];
        worst.collarSpanRatio[`${build}/${k}/${ax?'z':'x'}`]=+ratio.toFixed(3);
        assert.ok(ratio>0.96&&ratio<1.04,
          `collar span ratio ${k} build=${build} axis=${ax} ${ratio}`); } }
}

console.log('clips PASS', JSON.stringify(worst));
