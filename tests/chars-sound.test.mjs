// Run: node tests/chars-sound.test.mjs (from repo root)
// شريحة شخصيات+أصوات: مسكات سواقة بـIK مقاسة FK، مشي بلا انزلاق
// قدم، قعود يتحرك مع العربية، وأصوات إجرائية أغنى تُقاس بالعقد
// والكسب في محاكاة AudioContext — لا ادعاء سماع بشري هنا.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { BONES, makeBoneRig, poseWalk, poseSit, poseIdle, gazeAt, buildJointX,
  walkCycleFor, walkAmpForSpeed, hornStepOffset,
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
    buildPersonGeometry({}).triangles === 6000 // شخصيات 11:42: وش أقرب وحجاب أهدأ وحذاء أقصر
    && buildPersonGeometry({ detail: "low" }).triangles === 3884); // شخصيات 11:42 فوق r167: عقد محدث بعد استعادة دمجها
}

/* ---- مشي: دورة مقاسة وسرعة ارتكاز شبه ثابتة ---- */
{
  check("دورة مشي مقاسة FK عند سعة 1", Math.abs(walkCycleFor(1) - 1.203) < 1e-9); // شخصيات 11:42: جدول walkCycleFor بدل ثابت الخطوة
  check("دورة تكبر مع السعة", walkCycleFor(1.4) > walkCycleFor(1)
    && walkCycleFor(0.8) < walkCycleFor(1));
  check("سعة من السرعة", Math.abs(walkAmpForSpeed(1.4) - 0.88 * 1.4 ** 0.72) < 1e-9 // 10:27 إيقاع ~119
    && walkAmpForSpeed(2.8) === 1.45 && walkAmpForSpeed(0) === 0
    && Math.abs(walkAmpForSpeed(0.5) - 0.88 * 0.5 ** 0.72) < 1e-9);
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
    Math.abs((zmax - zmin) - 0.675) < 0.02); // r163 توافقية 0.06 بعد مشي 10:42: مدى أقرب لنصف الدورة 0.64م وانتشار ارتكاز مقاس تحت
  check(`سرعة ارتكاز وسيطها ${med.toFixed(3)} قريب من المثالي ${(-walkCycleFor(1) / (2 * Math.PI)).toFixed(3)}`,
    Math.abs(med + walkCycleFor(1) / (2 * Math.PI)) < 0.035);
  check(`انتشار سرعة الارتكاز p10..p90 = ${(p90 - p10).toFixed(3)} (كان 0.147 بالجيب الصرف)`,
    p90 - p10 < 0.13);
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

/* ---- وجه/حياة: نظرة سكادية ونقل وزن ونقر إصبع، صفر مثلثات ---- */
{
  let hold = 0, n = 0, maxYaw = 0, maxBlink = 0;
  for (let t = 0; t < 30; t += 0.02) {
    const g = gazeAt(t, 3), g2 = gazeAt(t + 0.02, 3);
    if (Math.abs(g2.yaw - g.yaw) / 0.02 < 0.05) hold++;
    n++; maxYaw = Math.max(maxYaw, Math.abs(g.yaw));
    maxBlink = Math.max(maxBlink, g.blink);
    assert.ok(Math.abs(g.pitch) < 0.16 && g.blink >= 0 && g.blink <= 1);
  }
  check(`نظرة تثبت ${(hold / n * 100).toFixed(0)}% من الوقت وتقفز بين أهداف`,
    hold / n > 0.8 && maxYaw > 0.25 && maxYaw <= 0.42);
  check("رمشة غمضة رأس دورية موجودة ومحدودة", maxBlink > 0.9);
  let differ = 0;
  for (let t = 0; t < 20; t += 0.1)
    if (Math.abs(gazeAt(t, 1).yaw - gazeAt(t, 2).yaw) > 0.1) differ++;
  check(`بذرتان لا تتزامنان (${differ}/200 عينة مختلفة)`, differ > 60);
  check("نظرة بقيم فاسدة آمنة", Number.isFinite(gazeAt(NaN, Infinity).yaw));
  const a = rig(), b = rig();
  poseIdle(a, 5, { seed: 1 }); poseIdle(b, 5, { seed: 4 });
  check("وقفة بذرتين: تنفس/وزن/رأس غير متزامنة",
    Math.abs(a.userData.bones.hips.position.x
      - b.userData.bones.hips.position.x) > 0.002
    || Math.abs(a.userData.bones.head.rotation.y
      - b.userData.bones.head.rotation.y) > 0.05);
  const look = rig(); poseIdle(look, 0, { lookYaw: 9 });
  check("بصّة عبور مفروضة تُقص ±0.85",
    Math.abs(look.userData.bones.head.rotation.y - 0.85) < 1e-9);
  let tapMin = 9, tapMax = -9;
  for (let t = 0; t < 20; t += 0.02) {
    const q = rig(); poseSit(q, t, { seatHeight: 0.45, seed: 2 });
    const z = q.userData.bones.index1R.rotation.z;
    tapMin = Math.min(tapMin, z); tapMax = Math.max(tapMax, z);
  }
  check(`نقر سبابة على الفخذ يتحرك (${(tapMax - tapMin).toFixed(2)} راد)`,
    tapMax - tapMin > 0.12);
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

/* أصوات جديدة موصلة بأحداث فعلية + حارس يتامى شامل */
for (const name of ["stall", "gearGrind", "repair", "eat", "chargePlug", "indicator"]) {
  eng.stopTransients(); // محاكاة: طبقات الصوت السابق انتهت وحررت السقف
  const before = made.buffers + made.oscs;
  check(`صوت ${name} يبني عقدًا ويُخنق عند التكديس`,
    eng.sfx(name) === true && made.buffers + made.oscs > before
    && eng.sfx(name) === false);
}
check("أصوات يتيمة محذوفة لا ترجع", eng.sfx("wiper") === false
  && eng.indicator === undefined && eng.enginePulse === undefined);
{
  const host = ["../index.html", "../src/ui/touha/wire.mjs",
    "../src/ui/touha/mount.mjs", "../src/ui/touha/hero-controller.mjs",
    "../src/ui/touha/hud.mjs"].map(f =>
    readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
  const names = ["crash", "success", "lowFuel", "buy", "expire", "click",
    "lowBattery", "reject", "brake", "starter", "stall", "gear",
    "gearGrind", "belt", "key", "passengerIn", "fare", "fuelStart",
    "fuelDone", "slidingDoor", "reverseBeep", "handbrake", "passBy",
    "carryLift", "carrySet", "carrySlosh", "strapCreak", "repair",
    "eat", "chargePlug", "tyreScrub", "indicator"];
  const orphans = names.filter(nm => !host.includes(`'${nm}'`));
  check(`لا صوت يتيم: ${names.length} اسمًا كلها بأحداث مضيف`, orphans.length === 0);
  for (const name of ["stall", "gearGrind", "repair", "eat", "chargePlug", "indicator"])
    check(`صوت ${name} موصل في index`, host.includes(`sfx?.('${name}')`));
}

/* رد فعل كلاكس: رأس وصدر يلتفتان لمصدر الصوت أثناء المشي */
{
  const plain = rig(); poseWalk(plain, 1.1, 1);
  const react = rig(); poseWalk(react, 1.1, 1, { lookYaw: 0.7, lookAmt: 1 });
  check("كلاكس: رأس ماشٍ يلتفت 0.7 راد وصدره يتبعه جزئيًا",
    Math.abs(react.userData.bones.head.rotation.y - 0.7) < 1e-9
    && react.userData.bones.chest.rotation.y
      > plain.userData.bones.chest.rotation.y + 0.1);
  const half = rig(); poseWalk(half, 1.1, 1, { lookYaw: -0.8, lookAmt: 0.5 });
  check("التفات نصفي بين المشي الأصلي والهدف",
    half.userData.bones.head.rotation.y < -0.3
    && half.userData.bones.head.rotation.y > -0.5);
  const wild = rig(); poseWalk(wild, 1.1, 1, { lookYaw: 9, lookAmt: 9 });
  check("التفات كلاكس يُقص رأس ±0.85 وقوة 1",
    Math.abs(wild.userData.bones.head.rotation.y - 0.85) < 1e-9);
  const bad = rig(); poseWalk(bad, 1.1, 1, { lookYaw: NaN, lookAmt: Infinity });
  check("قيم كلاكس فاسدة = مشي أصلي بلا تسميم",
    Math.abs(bad.userData.bones.head.rotation.y
      - plain.userData.bones.head.rotation.y) < 1e-9);
  check("كلاكس قريب: إيد حرة تترفع وكف يفتح فوق الالتفات",
    react.userData.bones.upperArmR.rotation.x < -2
    && react.userData.bones.forearmR.rotation.x < -0.2
    && Math.abs(react.userData.bones.index1R.rotation.z)
      < Math.abs(plain.userData.bones.index1R.rotation.z)
    && half.userData.bones.upperArmR.rotation.x
      < plain.userData.bones.upperArmR.rotation.x
    && half.userData.bones.upperArmR.rotation.x > -2);
  const carryReact = rig();
  poseWalk(carryReact, 1.1, 1, { lookYaw: 0.7, lookAmt: 1, carry: "bag" });
  check("حمل في اليمين: الشمال تترفع واليمين على الحمل",
    carryReact.userData.bones.upperArmL.rotation.x < -2
    && carryReact.userData.bones.upperArmR.rotation.x > -0.5);
  const strapReact = rig();
  poseWalk(strapReact, 1.1, 1, { lookYaw: 0.7, lookAmt: 1, strap: true });
  check("حزام في الشمال: اليمين تترفع والشمال في الحزام",
    strapReact.userData.bones.upperArmR.rotation.x < -2
    && Math.abs(strapReact.userData.bones.upperArmL.rotation.x + 2.62) < 1e-9);
  for (const badAmt of [NaN, Infinity, -Infinity]) {
    const badHand = rig();
    poseWalk(badHand, 1.1, 1, { lookYaw: badAmt, lookAmt: badAmt });
    check(`رفع إيد بقوة فاسدة ${badAmt} = مشي أصلي حرفيًا`,
      Math.abs(badHand.userData.bones.upperArmR.rotation.x
        - plain.userData.bones.upperArmR.rotation.x) < 1e-9
      && Number.isFinite(badHand.userData.bones.forearmR.rotation.x));
  }
  const idlePlain = rig(); poseIdle(idlePlain, 2.0);
  const idleReact = rig();
  poseIdle(idleReact, 2.0, { lookYaw: 0.7, lookAmt: 1 });
  check("واقف عند عبور: كلاكس يرفع إيده وصدره يتبع بصّته",
    idleReact.userData.bones.upperArmR.rotation.x < -2
    && idleReact.userData.bones.chest.rotation.y > 0.1
    && Math.abs(idleReact.userData.bones.head.rotation.y - 0.7) < 1e-9);
  const idleBad = rig();
  poseIdle(idleBad, 2.0, { lookYaw: NaN, lookAmt: Infinity });
  check("واقف بقيم كلاكس فاسدة = وقفة أصلية بلا تسميم",
    Math.abs(idleBad.userData.bones.upperArmR.rotation.x
      - idlePlain.userData.bones.upperArmR.rotation.x) < 1e-9
    && idleBad.userData.bones.chest.rotation.y === 0
    && Number.isFinite(idleBad.userData.bones.head.rotation.y));
  /* تنحّي جانبي: سقف 0.55م، سرعة خطوة، رجوع أبطأ، فساد آمن */
  let off = 0;
  for (let i = 0; i < 120; i++) off = hornStepOffset(off, 1, 1, 1 / 60);
  check(`تنحّي كامل يستقر عند 0.55م لا انجراف (${off.toFixed(3)}م)`,
    Math.abs(off - 0.55) < 1e-9);
  const oneStep = hornStepOffset(0, 1, -1, 1 / 60);
  check("خطوة تنحٍّ واحدة بسرعة بشرية 0.9م/ث لا قفزة",
    Math.abs(oneStep + 0.015) < 1e-9);
  let back = off;
  for (let i = 0; i < 60; i++) back = hornStepOffset(back, 0, 0, 1 / 60);
  check(`رجوع بعد رفع الصباع أبطأ من التنحّي (${back.toFixed(3)}م بعد 1ث)`,
    back > 0.15 && back < 0.25);
  check("تنحٍّ خفيف تحت عتبة 0.3 لا يتحرك، وفساد NaN/Infinity يتلاشى بأمان",
    hornStepOffset(0, 0.3, 1, 1 / 60) === 0
    && hornStepOffset(NaN, Infinity, NaN, NaN) === 0
    && Math.abs(hornStepOffset(9, 1, 1, Infinity) - 0.55) < 1e-9
    && Number.isFinite(hornStepOffset(-Infinity, -Infinity, -1, -5)));
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  check("تنحّي موصل في المضيف بحارس عبور/مبنى وسقف الدالة",
    html.includes("hornStepOffset(curHornOff")
    && html.includes("Math.abs(w.s - rc) > 7")
    && html.includes("__tamaraHornStep"));
  check("التفات موصل بكلاكس كيبورد/لمس فعلي ومسافة 14م في المضيف",
    html.includes("keys.KeyH || touch.hornHeld")
    && html.includes("lookAmt: w._hornAmt")
    && html.includes("hornDist < 14"));
}

eng.stopAmbience(); eng.stopEngine(); eng.stopTransients(); eng.close();
delete globalThis.AudioContext;
console.log(`\nchars-sound: ${pass} pass, 0 fail`);
