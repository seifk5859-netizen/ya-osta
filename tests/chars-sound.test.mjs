// Run: node tests/chars-sound.test.mjs (from repo root)
// شريحة شخصيات+أصوات: مسكات سواقة بـIK مقاسة FK، مشي بلا انزلاق
// قدم، قعود يتحرك مع العربية، وأصوات إجرائية أغنى تُقاس بالعقد
// والكسب في محاكاة AudioContext — لا ادعاء سماع بشري هنا.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { BONES, makeBoneRig, poseWalk, poseSit, buildJointX,
  WALK_STRIDE, walkCycleFor, walkAmpForSpeed,
  buildPersonGeometry } from "../src/characters/person.mjs";
import { poseHeroDrive, driveAngles, HERO } from "../src/ui/touha/hero.mjs";
import { createAudioEngine } from "../src/ui/touha/audio-engine.mjs";
import { PASSENGER_VOICE_OPTIONS, planPassengerVoice }
  from "../src/ui/touha/passenger-voice.mjs";

let pass = 0;
const check = (name, cond) => { assert.ok(cond, name); pass++; console.log("ok", name); };

/* ---- FK بسيط بنفس ترتيب أويلر THREE (XYZ) ---- */
const mul = (A, B) => A.map((r, i) => r.map((_, j) =>
  A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));
function rot(e) {
  const cx = Math.cos(e.x), sx = Math.sin(e.x), cy = Math.cos(e.y),
    sy = Math.sin(e.y), cz = Math.cos(e.z), sz = Math.sin(e.z);
  return mul([[1, 0, 0], [0, cx, -sx], [0, sx, cx]],
    mul([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]],
      [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]));
}
function fk(bones, build = 1) {
  const pos = {}, R = {};
  for (const [name, parent, p] of BONES) {
    const pp = parent ? BONES.find(b => b[0] === parent)[2] : [0, 0, 0];
    const local = name === "hips"
      ? [bones.hips.position.x || 0, bones.hips.position.y, 0]
      : [buildJointX(name, build) - (parent ? buildJointX(parent, build) : 0),
        p[1] - pp[1], p[2] - pp[2]];
    const lr = rot(bones[name].rotation);
    if (!parent) { pos[name] = local; R[name] = lr; }
    else {
      const Rp = R[parent];
      pos[name] = pos[parent].map((v, i) => v + Rp[i][0] * local[0]
        + Rp[i][1] * local[1] + Rp[i][2] * local[2]);
      R[name] = mul(Rp, lr);
    }
  }
  return { pos, R };
}
const rig = (build = 1) => ({ userData: { bones: makeBoneRig(),
  baseHipsY: 0.94, build, heightScale: 1 } });

/* ---- مسكة دركسيون/فتيس: الرسغ خلف الطارة لا برّاها ---- */
{
  const sy = HERO.height / 1.72;
  const toCar = q => [HERO.seat.x - q[0] * sy, HERO.seat.y + q[1] * sy,
    HERO.seat.z - q[2] * sy];
  const rimPoint = (base, steer) => {
    const th = base - steer * 2.4, r = HERO.wheel.radius;
    const ly = r * Math.sin(th);
    return [HERO.wheel.x + r * Math.cos(th),
      HERO.wheel.y + ly * Math.cos(0.42),
      HERO.wheel.z - ly * Math.sin(0.42)];
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let worstRim = 0, worstKnob = 0;
  for (const steer of [-1, -0.5, 0, 0.5, 1]) {
    const p = rig(HERO.build); poseHeroDrive(p, steer, 0);
    const { pos } = fk(p.userData.bones, HERO.build);
    // داخلية L على جهة +x من الطارة، خارجية R على -x؛ رسغ خلفها ~7سم
    worstRim = Math.max(worstRim,
      Math.abs(dist(toCar(pos.handL), rimPoint(0, steer)) - 0.07),
      Math.abs(dist(toCar(pos.handR), rimPoint(Math.PI, steer)) - 0.07));
    const p2 = rig(HERO.build); poseHeroDrive(p2, steer, 1);
    const hand = toCar(fk(p2.userData.bones, HERO.build).pos.handL);
    worstKnob = Math.max(worstKnob,
      dist(hand, [HERO.gearKnob.x, HERO.gearKnob.y, HERO.gearKnob.z]));
  }
  check(`رسغان على الطارة بكل اللفات (انحراف عن 7سم خلفها ${(worstRim * 1000).toFixed(0)}مم)`,
    worstRim < 0.035);
  check(`إيد الفتيس فوق المقبض (${(worstKnob * 100).toFixed(1)}سم)`, worstKnob < 0.13);
  const a = driveAngles(0, 0, { throttle: 1 });
  const b = driveAngles(0, 0, { clutch: 1 });
  check("دواسة بنزين تحرك كاحل داخلي ودبرياش خارجي",
    a.footLX < driveAngles(0, 0).footLX - 0.15 && b.footRX < a.footRX - 0.2);
  check("لا مثلثات جديدة في جسم الشخصية",
    buildPersonGeometry({}).triangles === 5976
    && buildPersonGeometry({ detail: "low" }).triangles === 3782);
}

/* ---- مشي: دورة مقاسة وسرعة ارتكاز شبه ثابتة ---- */
{
  check("WALK_STRIDE مقاسة FK", Math.abs(WALK_STRIDE - 1.04) < 1e-9);
  check("دورة تكبر مع السعة", walkCycleFor(1.4) > walkCycleFor(1)
    && walkCycleFor(0.8) < walkCycleFor(1));
  check("سعة من السرعة", walkAmpForSpeed(1.4) === 1
    && walkAmpForSpeed(2.8) === 1.4 && walkAmpForSpeed(0.5) === 0.7);
  const dzs = [];
  let zmin = 9, zmax = -9, minSole = 9;
  for (let i = 0; i < 400; i++) {
    const ph = i / 400 * Math.PI * 2;
    const p = rig(); poseWalk(p, ph, 1);
    const { pos, R } = fk(p.userData.bones);
    const f = pos.footL;
    zmin = Math.min(zmin, f[2]); zmax = Math.max(zmax, f[2]);
    minSole = Math.min(minSole,
      f[1] + R.footL[1][1] * -0.075 + R.footL[1][2] * 0.21,
      f[1] + R.footL[1][1] * -0.075 + R.footL[1][2] * -0.05);
    const p2 = rig(); poseWalk(p2, ph + 0.01, 1);
    const dz = (fk(p2.userData.bones).pos.footL[2] - f[2]) / 0.01;
    if (f[1] < 0.10 && dz < 0) dzs.push(dz);
  }
  dzs.sort((x, y) => x - y);
  const p10 = dzs[Math.floor(dzs.length * 0.1)],
    p90 = dzs[Math.floor(dzs.length * 0.9)],
    med = dzs[Math.floor(dzs.length / 2)];
  check(`مدى قدم ${(zmax - zmin).toFixed(3)}م = نصف الدورة`,
    Math.abs((zmax - zmin) - 0.686) < 0.02);
  check(`سرعة ارتكاز وسيطها ${med.toFixed(3)} قريب من المثالي ${(-WALK_STRIDE / (2 * Math.PI)).toFixed(3)}`,
    Math.abs(med + WALK_STRIDE / (2 * Math.PI)) < 0.035);
  check(`انتشار سرعة الارتكاز p10..p90 = ${(p90 - p10).toFixed(3)} (كان 0.147 بالجيب الصرف)`,
    p90 - p10 < 0.12);
  check(`نعل لا يغوص تحت الأرض (${(minSole * 1000).toFixed(1)}مم)`, minSole > -0.002);
  for (const amp of [0.7, 1.45]) {
    let sole = 9;
    for (let i = 0; i < 200; i++) {
      const p = rig(); poseWalk(p, i / 200 * Math.PI * 2, amp);
      const { pos, R } = fk(p.userData.bones);
      sole = Math.min(sole, pos.footL[1] + R.footL[1][1] * -0.075
        + R.footL[1][2] * 0.21);
    }
    check(`سعة ${amp} بلا غوص نعل`, sole > -0.002);
  }
}

/* ---- قعود يتحرك مع العربية + وطّي باب ---- */
{
  const base = rig(); poseSit(base, 0, { seatHeight: 0.45 });
  const brake = rig(); poseSit(brake, 0,
    { seatHeight: 0.45, motion: { pitch: 1, roll: 0 } });
  const accel = rig(); poseSit(accel, 0,
    { seatHeight: 0.45, motion: { pitch: -1, roll: 0 } });
  const turn = rig(); poseSit(turn, 0,
    { seatHeight: 0.45, motion: { pitch: 0, roll: 1 } });
  check("فرملة تقدّم الجذع وتسارع يرجّعه",
    brake.userData.bones.chest.rotation.x
      > base.userData.bones.chest.rotation.x + 0.03
    && accel.userData.bones.chest.rotation.x
      < base.userData.bones.chest.rotation.x - 0.03);
  check("ملف يميل الجسم والراس تعوّض عكسه",
    turn.userData.bones.chest.rotation.z > 0.05
    && turn.userData.bones.head.rotation.z < -0.05);
  const duck = rig(); poseSit(duck, 0, { seatHeight: 0.45, duck: 1, headYaw: 0.45 });
  check("وطّي باب ينزّل الحوض ويلف الراس ناحيته",
    duck.userData.bones.hips.position.y
      < base.userData.bones.hips.position.y - 0.03
    && Math.abs(duck.userData.bones.head.rotation.y - 0.45) < 1e-9);
  const nan = rig(); poseSit(nan, 0,
    { seatHeight: 0.45, motion: { pitch: NaN, roll: Infinity }, duck: NaN });
  check("قيم حركة فاسدة لا تسمّم الوضعية",
    Number.isFinite(nan.userData.bones.chest.rotation.x));
}

/* ---- أصوات: قياس عقد/كسب بمحاكاة، لا سماع ---- */
const made = { gains: [], filters: [], buffers: 0, oscs: 0, panners: [], ctxs: [] };
const param = () => ({ value: 0, setValueAtTime() {},
  exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; },
  cancelScheduledValues() {} });
const node = () => ({ connect() {}, disconnect() {}, gain: param(),
  frequency: param(), Q: param() });
class FakeAC {
  constructor() { this.state = "running"; this.currentTime = 10; made.ctxs.push(this);
    this.destination = {}; this.sampleRate = 44100; }
  createGain() { const g = node(); made.gains.push(g); return g; }
  createBiquadFilter() { const f = { ...node(), type: "" };
    made.filters.push(f); return f; }
  createOscillator() { made.oscs++; return { ...node(), type: "",
    detune: param(), start() {}, stop() {} }; }
  createBufferSource() { made.buffers++; return { ...node(), buffer: null,
    loop: false, playbackRate: param(), start() {}, stop() {} }; }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createWaveShaper() { return { ...node(), curve: null, oversample: "" }; }
  createDynamicsCompressor() { return { ...node(), threshold: param(), ratio: param() }; }
  createStereoPanner() { const p = { ...node(), pan: param() };
    made.panners.push(p); return p; }
  addEventListener() {} resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}
globalThis.AudioContext = FakeAC;
const eng = createAudioEngine({ maxVoices: 12 });
check("فتح الصوت بمحاكاة", eng.unlock() === true);

/* موتور: طبقة طريق تعلو مع السرعة، وفرقعة رفع رجل */
eng.setEngine(0.3, 0.4, { gear: 2, speed: 0 });
const roadGainAt = () => Math.max(...made.gains.map(g => g.gain.value));
check("موتور صوتان محسوبان رغم طبقة الطريق", eng.activeVoices === 2);
eng.setEngine(0.6, 0.9, { gear: 3, speed: 1 });
check(`كسب طريق عند سرعة كاملة ${roadGainAt().toFixed(3)}`,
  made.gains.some(g => Math.abs(g.gain.value - 0.055) < 0.004));
await new Promise(r => setTimeout(r, 130)); // خنق أتمتة 100مم زي فريمات اللعب
const bufBefore = made.buffers;
eng.setEngine(0.55, 0.1, { gear: 4, speed: 0.9 }); // رفع رجل فجأة
check("رفع رجل من دعسة = فرقعتا عادم", made.buffers >= bufBefore + 2);
await new Promise(r => setTimeout(r, 130));
const bufAfter = made.buffers;
eng.setEngine(0.5, 0.08, { gear: 5, speed: 0.85 }); // رفع صغير تانٍ
check("رفع صغير لا يفرقع تاني", made.buffers === bufAfter);

/* باب بطبقات */
let ctxTime = 20;
const doorCount = kind => {
  const before = made.buffers + made.oscs;
  const ok = eng.door(kind);
  return { ok, layers: made.buffers + made.oscs - before };
};
check("باب فتح بطبقات (مزلاج/صرير/جوان/وقوف)", doorCount("open").layers >= 4);
check("باب قفل بطبقات (هوا/مزلاجان/خبطة)", doorCount("close").layers >= 4);

/* خطوات تتبادل بان يمين/شمال */
eng.stopTransients(); made.ctxs[0].currentTime += 1; made.panners.length = 0;
eng.step(1.4); made.ctxs[0].currentTime += 0.3; eng.step(1.4);
const pans = made.panners.map(p => p.pan.value).filter(v => v !== 0);
check("خطوتان ببان متعاكس", pans.length >= 2
  && Math.sign(pans[0]) !== Math.sign(pans[pans.length - 1]));

/* راديو: وشوشة سماعة ثابتة صوت واحد، وتموت مع القفل */
eng.setRadio("shaabi");
check("وشوشة راديو شغالة ضمن السقف", eng.activeVoices <= 12);
const voicesOn = eng.activeVoices;
eng.setRadio("off");
check("قفل الراديو يحرر أصواته", eng.activeVoices < voicesOn);

/* صوت راكب: افتراضي صمت، وخطة بفورمانتين */
check("افتراضي صوت الراكب none", PASSENGER_VOICE_OPTIONS[0].id === "none"
  && planPassengerVoice("none") === null
  && eng.passengerVoicePreview("none") === false);
const plan = planPassengerVoice("warm-male", "greeting");
check("خطة راكب بفورمانت ثانٍ وهجوم مقطع",
  plan.every(s => s.formant2 > s.formant && s.attack > 0));
check("معاينة راكب تشتغل عند الطلب بس",
  eng.passengerVoicePreview("warm-male", "greeting") === true);


/* r146 توصيل أصوات كانت موجودة بلا حدث: مفتاح/رفع جركن/حطه */
{
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const name of ["key", "carryLift", "carrySet"])
    check(`صوت ${name} موصل بحدث لعب في index`, html.includes(`sfx?.('${name}')`));
}

eng.stopAmbience(); eng.stopEngine(); eng.stopTransients(); eng.close();
delete globalThis.AudioContext;
console.log(`\nchars-sound: ${pass} pass, 0 fail`);
