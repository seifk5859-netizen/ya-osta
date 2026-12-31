// Run: node tests/body-motion.test.mjs (from repo root)
// Slice: sprung body motion + Ackermann + measured accel/lateral
// from the driving model, grip load on the steering wheel, and the
// tyre-scrub sound wired to the lateral-accel event in index.html.
// Pure math + fake WebAudio: no DOM, no THREE, no new draw calls.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { createVehicle, stepVehicle, setLoad, createBodyMotion,
  stepBodyMotion, ackermannAngles } from "../src/vehicles/driving.mjs";
import { driveAngles, poseHeroDrive } from "../src/ui/touha/hero.mjs";
import { makeBoneRig } from "../src/characters/person.mjs";
import { createAudioEngine } from "../src/ui/touha/audio-engine.mjs";

let pass = 0;
const check = (name, cond) => { assert.ok(cond, name); pass++; console.log("ok", name); };
const SPEC = { body: { wheelbase_m: 2.7 }, physics: { brake_mps2: 7.5,
  grip: .85, mass_kg: 1250, power_hp: 110, tank_liters: 45,
  top_speed_kmh: 160 } };
const settle = (m, input, secs = 3, hz = 60) => {
  for (let i = 0; i < secs * hz; i++) stepBodyMotion(m, input, 1 / hz);
  return m;
};

/* ---- measured accel / lateral from the driving model ---- */
{
  const v = createVehicle(SPEC, {}, { fuelLiters: 30 });
  stepVehicle(v, { throttle: 1 }, 1 / 60);
  check("دعسة بنزين تسارع موجب مقاس", v.accel > 0.5 && v.speed > 0);
  for (let i = 0; i < 600; i++) stepVehicle(v, { throttle: 1 }, 1 / 60);
  const cruise = v.speed;
  stepVehicle(v, { brake: 1 }, 1 / 60);
  check(`فرملة تسارع سالب مقاس (${v.accel.toFixed(2)})`, v.accel < -3);
  const v2 = createVehicle(SPEC, {}, { fuelLiters: 30 });
  v2.speed = 14;
  for (let i = 0; i < 30; i++) stepVehicle(v2, { throttle: .4, steer: 1 }, 1 / 60);
  check(`لفة تسارع جانبي موقع (${v2.lateralAccel.toFixed(2)})`,
    v2.lateralAccel > 2 && v2.yawRate > 0);
  const v3 = createVehicle(SPEC, {}, { fuelLiters: 30 });
  v3.speed = 14;
  for (let i = 0; i < 30; i++) stepVehicle(v3, { throttle: .4, steer: -1 }, 1 / 60);
  check("لفة عكسية تسارع جانبي معكوس", v3.lateralAccel < -2);
  check("سرعة إبحار معقولة قبل الفرملة", cruise > 15);
  // Load is real mass: same launch, loaded car accelerates less.
  const light = createVehicle(SPEC, {}, { fuelLiters: 30 });
  const heavy = createVehicle(SPEC, {}, { fuelLiters: 30 });
  setLoad(heavy, 300);
  for (let i = 0; i < 120; i++) {
    stepVehicle(light, { throttle: 1 }, 1 / 60);
    stepVehicle(heavy, { throttle: 1 }, 1 / 60);
  }
  check(`حمل 300كجم يبطأ الانطلاق (${heavy.speed.toFixed(2)}<${light.speed.toFixed(2)})`,
    heavy.speed < light.speed - 0.3);
}

/* ---- sprung body: dive builds, overshoots, settles ---- */
{
  const m = createBodyMotion();
  const same = stepBodyMotion(m, { accel: -7, lateralAccel: 0 }, 1 / 60);
  check("نفس كائن الحالة يرجع (صفر تخصيص/فريم)", same === m);
  check(`غوص فرملة يتبنى لا يقفز (${(m.pitch * 1000).toFixed(1)}مم-راد أول فريم)`,
    m.pitch > 0 && m.pitch < 0.008);
  let peak = 0;
  for (let i = 0; i < 180; i++) {
    stepBodyMotion(m, { accel: -7, lateralAccel: 0 }, 1 / 60);
    peak = Math.max(peak, m.pitch);
  }
  check(`غوص يستقر حول الهدف مع تجاوز نابض (ذروة ${peak.toFixed(4)} نهائي ${m.pitch.toFixed(4)})`,
    peak > 0.034 && Math.abs(m.pitch - 0.0315) < 0.002);
  const squat = settle(createBodyMotion(), { accel: 3, lateralAccel: 0 });
  check("انطلاق يقرفص للخلف", squat.pitch < -0.01);
  const roll = settle(createBodyMotion(), { accel: 0, lateralAccel: 6 });
  check(`ميل ملف لبره (${roll.roll.toFixed(4)})`, roll.roll < -0.028);
  const moto = settle(createBodyMotion(),
    { accel: 0, lateralAccel: 6, leanInto: true });
  check(`موتوسيكل يميل لجوه الملف (${moto.roll.toFixed(3)})`,
    moto.roll > 0.24 && moto.roll < 0.30);
  const empty = settle(createBodyMotion(), { accel: 0, lateralAccel: 0, loadKg: 0 });
  const seated = settle(createBodyMotion(), { accel: 0, lateralAccel: 0, loadKg: 75 });
  const full = settle(createBodyMotion(), { accel: 0, lateralAccel: 0, loadKg: 400 });
  check(`هبوط حمل رتيب (فاضي ${empty.heave.toFixed(4)} راكب ${seated.heave.toFixed(4)} مليان ${full.heave.toFixed(4)})`,
    Math.abs(empty.heave) < 0.0005 && seated.heave < -0.002
    && full.heave < seated.heave - 0.008 && full.heave > -0.03);
  // Frame-rate independence: 30 Hz vs 120 Hz land together.
  const a = settle(createBodyMotion(), { accel: -5, lateralAccel: 4 }, 1, 30);
  const b = settle(createBodyMotion(), { accel: -5, lateralAccel: 4 }, 1, 120);
  check(`استقلال معدل فريمات (فرق pitch ${Math.abs(a.pitch - b.pitch).toExponential(1)})`,
    Math.abs(a.pitch - b.pitch) < 0.002 && Math.abs(a.roll - b.roll) < 0.002);
  const corrupt = createBodyMotion();
  stepBodyMotion(corrupt, { accel: NaN, lateralAccel: Infinity, loadKg: "x" }, Infinity);
  check("مدخلات فاسدة وdt لا نهائي بلا NaN",
    Number.isFinite(corrupt.pitch) && Number.isFinite(corrupt.roll)
    && Number.isFinite(corrupt.heave) && Math.abs(corrupt.roll) <= 0.08);
  const parked = settle(createBodyMotion(), { accel: 0, lateralAccel: 0, loadKg: 75 });
  check("مركونة تهدأ لصفر ميلان", Math.abs(parked.pitch) < 0.001
    && Math.abs(parked.roll) < 0.001);
}

/* ---- Ackermann geometry ---- */
{
  const out = { left: 9, right: 9 };
  const r = ackermannAngles(0.42, 2.7, 1.6, out);
  check("نفس كائن الخرج يرجع", r === out);
  check(`داخلي أكتر من خارجي عند لفة شمال (${out.left.toFixed(3)}>${out.right.toFixed(3)})`,
    out.left > out.right + 0.08 && out.right > 0.3);
  ackermannAngles(-0.42, 2.7, 1.6, out);
  check("لفة يمين تعكس الداخلي", out.right < out.left - 0.08 && out.right < -0.3);
  ackermannAngles(0, 2.7, 1.6, out);
  check("مستقيم صفر للعجلين", out.left === 0 && out.right === 0);
  ackermannAngles(0.7, 2.7, 1.6, out);
  check(`سقف ميكانيكي داخلي (${out.left.toFixed(3)})`, out.left <= 0.65);
  ackermannAngles(NaN, NaN, NaN, out);
  check("مدخلات فاسدة صفر آمن", out.left === 0 && out.right === 0);
  const small = ackermannAngles(0.05, 2.7, 1.6, { left: 0, right: 0 });
  check("لفة خفيفة فرق صغير لا قفزة",
    small.left > small.right && small.left - small.right < 0.01);
}

/* ---- grip load tightens the steering grip ---- */
{
  const loose = driveAngles(0.4, 0, { gripLoad: 0 });
  const tight = driveAngles(0.4, 0, { gripLoad: 1 });
  check(`قبضة تشد مع الحمل (${loose.curlScale.toFixed(2)}→${tight.curlScale.toFixed(2)})`,
    tight.curlScale > loose.curlScale + 0.1
    && tight.thumbScale > loose.thumbScale);
  check("حمل فاسد يقص لصفر", driveAngles(0, 0, { gripLoad: NaN }).gripLoad === 0
    && driveAngles(0, 0, { gripLoad: 9 }).gripLoad === 1);
  const rig = () => ({ userData: { bones: makeBoneRig(), baseHipsY: 0.94 } });
  const p0 = rig(); poseHeroDrive(p0, 0.4, 0, { gripLoad: 0 });
  const p1 = rig(); poseHeroDrive(p1, 0.4, 0, { gripLoad: 1 });
  check("أصابع تلف أغلق فعليًا على العظام",
    Math.abs(p1.userData.bones.middle1R.rotation.z)
      > Math.abs(p0.userData.bones.middle1R.rotation.z) + 0.05);
}

/* ---- tyre scrub: one soft voice, throttled, wired to the event ---- */
{
  const made = { buffers: 0, oscs: 0 };
  const param = () => ({ value: 0, setValueAtTime() {},
    exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; },
    cancelScheduledValues() {} });
  const node = () => ({ connect() {}, disconnect() {}, gain: param(),
    frequency: param(), Q: param() });
  class FakeAC {
    constructor() { this.state = "running"; this.currentTime = 10;
      this.destination = {}; this.sampleRate = 44100; }
    createGain() { return node(); }
    createBiquadFilter() { return { ...node(), type: "" }; }
    createOscillator() { made.oscs++; return { ...node(), type: "",
      detune: param(), start() {}, stop() {} }; }
    createBufferSource() { made.buffers++; return { ...node(), buffer: null,
      loop: false, playbackRate: param(), start() {}, stop() {} }; }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    createDynamicsCompressor() { return { ...node(), threshold: param(), ratio: param() }; }
    createStereoPanner() { return { ...node(), pan: param() }; }
    addEventListener() {} resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  }
  globalThis.AudioContext = FakeAC;
  const eng = createAudioEngine({ maxVoices: 8 }); // Low budget cap
  check("فتح صوت بمحاكاة", eng.unlock() === true);
  const before = made.buffers + made.oscs;
  check("صرخة كاوتش تبني عقدة واحدة وتُخنق عند التكديس",
    eng.sfx("tyreScrub") === true
    && made.buffers + made.oscs === before + 1
    && eng.sfx("tyreScrub") === false
    && eng.activeVoices <= 8);
  eng.close(); delete globalThis.AudioContext;
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  check("صرخة الكاوتش موصلة بحدث تسارع جانبي في index",
    html.includes("sfx?.('tyreScrub')") && html.includes("vehicle.lateralAccel"));
  check("وزن الراكب/الدليفري موصل بـsetLoad في index",
    html.includes("setLoad(vehicle, 75)") && html.includes("setLoad(vehicle, 25)")
    && html.includes("setLoad(vehicle, 0)"));
  check("أكيرمان ونابض جسم موصلان بالتاكسي والمرور",
    (html.match(/ackermannAngles\(/g) || []).length >= 2
    && (html.match(/stepBodyMotion\(/g) || []).length >= 2);
  check("مشاة بسرعة فعلية ووش لاتجاه الإزاحة",
    html.includes("w._speedCur") && html.includes("Math.atan2(dispX, dispZ)"));
}

console.log(`\nbody-motion: ${pass} pass, 0 fail`);
