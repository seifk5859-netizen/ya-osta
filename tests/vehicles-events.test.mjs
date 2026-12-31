// Run: node tests/vehicles-events.test.mjs (from repo root)
// شريحة عربيات/شخصيات/أصوات موصلة بأحداث + مقصورة/نزول/كاميرا:
// carry/motorcycle/strap بحركة وصوت فعليين، إيدي مقصورة، عداد حي،
// لافتة مضبوطة، نزول جنب باب السواق، كاميرا بره الواجهة.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { GRIP_RULES as movementFor_ } from "../src/ui/touha/movement.mjs";
const movementFor = g => movementFor_[g];
import { motorcycleHands, strapHand, createGripAnimator, GRIP_POSES }
  from "../src/ui/touha/grips.mjs";
import { createHeroController } from "../src/ui/touha/hero-controller.mjs";
import { createAudioEngine } from "../src/ui/touha/audio-engine.mjs";
import { makeBoneRig, poseWalk, poseIdle, poseSit, poseMotorcycle,
  buildJerrycanGeometry } from "../src/characters/person.mjs";
import { chooseExitSpot, resolveCameraPoint, cockpitClipPlane }
  from "../src/vehicles/drive-assist.mjs";
import { TAXI_SIGN } from "../src/vehicles/car_model.mjs";
import { _PARTS_FOR_TEST } from "../src/vehicles/traffic_bodies.mjs";

let pass = 0;
const check = (name, cond) => { assert.ok(cond, name); pass++; console.log("ok", name); };
const rig = () => ({ userData: { bones: makeBoneRig(), baseHipsY: 0.94,
  build: 1, heightScale: 1,
  jerrycan: { visible: false, position: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    rotation: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } } } } });

/* ---- حركة المسكات ---- */
check("موتوسيكل لا مشي ولا جري", movementFor("motorcycle").canWalk === false
  && movementFor("motorcycle").speedMul === 0);
check("حزام يبطأ ولا جري", movementFor("strap").speedMul < 1
  && movementFor("strap").canRun === false && movementFor("strap").canWalk);
check("حزام+جركن أبطأ من حزام وحده",
  movementFor("strapBag").speedMul < movementFor("strap").speedMul);
check("حزام+موبايل أبطأ من حزام+صينية",
  movementFor("phoneStrap").speedMul < movementFor("strapTray").speedMul);

/* ---- هندسة الإيدين ---- */
{
  const h = motorcycleHands({ x: 0, y: 1.04, z: -0.42 }, 0, 0);
  check("كفين على طرفي الجادون", Math.abs(h.left.palm.x + 0.30) < 1e-9
    && Math.abs(h.right.palm.x - 0.30) < 1e-9 && h.left.gripDiameter === 0.032);
  check("رسغ خلف الكف وتحت", h.left.wrist.z > h.left.palm.z
    && h.left.wrist.y < h.left.palm.y);
  const turned = motorcycleHands({ x: 0, y: 1.04, z: -0.42 }, 0.5, 0.3);
  check("لف جادون يحرك الكفين عكس بعض", turned.left.palm.z !== h.left.palm.z
    && Math.sign(turned.left.palm.z - h.left.palm.z)
      !== Math.sign(turned.right.palm.z - h.right.palm.z));
  const sh = strapHand({ x: -0.55, y: 2.02, z: -0.10 }, { pitch: 0.8, roll: -0.5 });
  const sh0 = strapHand({ x: -0.55, y: 2.02, z: -0.10 }, {});
  check("كف حزام يتأرجح مع اهتزاز العربية", sh.palm.z !== sh0.palm.z
    && sh.palm.x !== sh0.palm.x && sh.strapWidth === 0.025);
  check("رسغ حزام تحت الكف", sh.wrist.y < sh.palm.y);
  const anim = createGripAnimator();
  anim.setGrip("motorcycle", 0.28, { gripDiameter: 0.032 });
  for (let i = 0; i < 30; i++) anim.update(1 / 30);
  const wide = anim.setGrip("motorcycle", 0.28, { gripDiameter: 0.05 });
  check("تغيير قطر مقبض يعيد ضبط المسكة", wide.ok && !wide.already
    && GRIP_POSES.motorcycle);
}

/* ---- متحكم بطل: أحداث صوت ومسكات ---- */
{
  const sfx = [];
  const audio = { sfx: n => sfx.push(n), step: () => true };
  const ctl = createHeroController({ audio });
  ctl.setMode("foot");
  check("شيل جركن يصوت مرة", ctl.setCarry("bag") !== false
    && sfx.filter(x => x === "carryLift").length === 1);
  ctl.setCarry("bag");
  check("نفس الحمل لا يصوت تاني", sfx.filter(x => x === "carryLift").length === 1);
  const out = ctl.step(0.5, { mode: "foot", move: { x: 0, z: 1 }, run: false });
  check("مشي بجركن يخضخض", sfx.includes("carrySlosh") || out?.stepped === false);
  ctl.setCarry("none");
  check("حط الجركن يصوت", sfx.includes("carrySet"));
  check("حزام على رجليه بس", ctl.setStrap(true).ok && ctl.strap === true
    && sfx.includes("strapCreak"));
  check("يمين حمل وشمال حزام معًا", ctl.setCarry("bag").grip === "bag" && ctl.strap === true);
  ctl.setCarry("none");
  ctl.setCarry("bag");
  const sw = ctl.step(0.1, { mode: "foot", move: { x: 0, z: 0 },
    sway: { pitch: 0.9, roll: 0.9 } });
  check("اهتزاز جامد يصرصر الحزام", sfx.filter(x => x === "strapCreak").length >= 2);
  check("إيد حزام في مخرجات الخطوة", !!sw?.hands?.left?.palm);
  ctl.setCarry("none"); ctl.setStrap(false);
  check("ركوب موتوسيكل وإيدين جادون", ctl.setMode("motorcycle").ok);
  const moto = ctl.step(0.1, { mode: "motorcycle", steer: 0.4, lean: 0.3 });
  check("ميلان موتوسيكل يرجع من الخطوة", Math.abs((moto?.lean ?? 0) - 0.3) < 1e-9
    && !!moto?.hands?.left?.palm && !!moto?.hands?.right?.palm);
  check("حزام مرفوض على الموتوسيكل", ctl.setStrap(true).ok === false);
  ctl.setMode("foot"); ctl.setCarry("bag");
check("إيد مشغولة تمنع الركوب", ctl.setMode("motorcycle").ok === false && ctl.mode === "foot");
}

/* ---- وضعيات شخصيات ---- */
{
  const a = rig(); poseWalk(a, 1.2, 0.8, { carry: "bag" });
  check("جركن ظاهر وهو شايل", a.userData.jerrycan.visible === true);
  const z1 = a.userData.jerrycan.position.z;
  poseWalk(a, 2.6, 0.8, { carry: "bag" });
  check("جركن يتأرجح مع الخطوة", a.userData.jerrycan.position.z !== z1);
  poseWalk(a, 2.6, 0.8);
  check("جركن يختفي بلا حمل", a.userData.jerrycan.visible === false);
  check("هندسة جركن 72 مثلث", buildJerrycanGeometry().triangles === 72);
  const t = rig(); poseWalk(t, 1, 0.8, { carry: "tray" });
  check("صينية ساعد أفقي", t.userData.bones.forearmR.rotation.x < -1.3);
  const st = rig(); poseWalk(st, 1, 0.8, { strap: true, sway: { pitch: 0.8, roll: 0.8 } });
  check("حزام دراع شمال مرفوعة", st.userData.bones.upperArmL.rotation.x < -2.4);
  check("جسم يركب الاهتزاز", Math.abs(st.userData.bones.chest.rotation.z) > 0.05);
  const id = rig(); poseIdle(id, 0, { carry: "bag" });
  check("واقف شايل جركن ظاهر", id.userData.jerrycan.visible === true);
  const mo = rig(); poseMotorcycle(mo, 0, { steer: 0.4, lean: 0.35, throttle: 1 });
  const b = mo.userData.bones;
  check("موتوسيكل ركب مفرودة وقدمين دواسات",
    Math.abs(b.thighL.rotation.z) > 0.3 && b.shinL.rotation.x > 1.3);
  check("موتوسيكل جسم يميل وراس تثبت",
    Math.abs(b.chest.rotation.z) > 0.2
    && Math.sign(b.head.rotation.z) !== Math.sign(b.chest.rotation.z));
  check("رسغ بنزين يلف مع الدعسة", b.handR.rotation.x > b.handL.rotation.x);
  const sit = rig(); poseSit(sit, 0, { strap: true });
  const sit2 = rig(); poseSit(sit2, 0, {});
  check("راكب يمسك مقبض سقف عند الخطر",
    sit.userData.bones.upperArmR.rotation.x
      < sit2.userData.bones.upperArmR.rotation.x - 1);
}

/* ---- راكب ميكروباص ماسك حزام: صفر مثلثات ---- */
{
  const { seatedPerson, microbusPeopleParts } = _PARTS_FOR_TEST;
  const plain = seatedPerson({ x: 0.48, z: 0.5, seatY: 1.4 });
  const strap = seatedPerson({ x: 0.48, z: 0.5, seatY: 1.4, strapArm: true });
  check("دراع حزام نفس عدد الصفوف", plain.length === strap.length);
  const hand = strap.find(r => r[3] > 2.0 && r[2] > 0.7);
  check("قبضة عند الحزام المعلّق", !!hand && Math.abs(hand[2] - 0.72) < 0.01);
  check("ناس ميكروباص فيهم ماسك حزام", microbusPeopleParts().length > 0);
}

/* ---- أصوات جديدة + موتور موتوسيكل ---- */
{
  const made = { oscs: [], buffers: 0 };
  const param = () => ({ value: 0, setValueAtTime() {},
    exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; },
    cancelScheduledValues() {}, linearRampToValueAtTime() {} });
  const node = () => ({ connect() {}, disconnect() {}, gain: param(),
    frequency: param(), Q: param() });
  class FakeAC {
    constructor() { this.state = "running"; this.currentTime = 10;
      this.destination = {}; this.sampleRate = 44100; }
    createGain() { return node(); }
    createBiquadFilter() { return { ...node(), type: "" }; }
    createOscillator() { const o = { ...node(), type: "", detune: param(),
      start() {}, stop() {} }; made.oscs.push(o); return o; }
    createBufferSource() { made.buffers++; return { ...node(), buffer: null,
      loop: false, playbackRate: param(), start() {}, stop() {} }; }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    createWaveShaper() { return { ...node(), curve: null, oversample: "" }; }
    createDynamicsCompressor() { return { ...node(), threshold: param(), ratio: param() }; }
    createStereoPanner() { return { ...node(), pan: param() }; }
    addEventListener() {} resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  }
  globalThis.AudioContext = FakeAC;
  const eng = createAudioEngine({ maxVoices: 12 });
  eng.unlock();
  for (const name of ["carryLift", "carrySet", "carrySlosh", "strapCreak"]) {
    const before = made.oscs.length + made.buffers;
    check(`صوت ${name} يبني عقد`, eng.sfx(name) === true
      && made.oscs.length + made.buffers > before);
    check(`صوت ${name} تهدئة تمنع التكديس`, eng.sfx(name) === false);
  }
  check("صوت مجهول مرفوض", eng.sfx("nope") === false);
  eng.setEngine(0.5, 0.5, { gear: 2, speed: 0.3, type: "car" });
  const carFreq = Math.max(...made.oscs.map(o => o.frequency.value));
  eng.setEngine(0.5, 0.5, { gear: 2, speed: 0.3, type: "motorcycle" });
  const motoFreq = Math.max(...made.oscs.map(o => o.frequency.value));
  check(`موتور موتوسيكل أعلى طبقة (${carFreq.toFixed(0)}→${motoFreq.toFixed(0)}Hz)`,
    motoFreq > carFreq);
  eng.close(); delete globalThis.AudioContext;
}

/* ---- نزول وكاميرا ومقصورة ---- */
{
  const spot = chooseExitSpot([
    { x: -1.55, z: 0, side: 1, d: 1.55, roadOut: -2 },   // باب سواق في الحارة
    { x: 1.85, z: 0, side: -1, d: 1.85, roadOut: 3 },    // رصيف مقابل
  ]);
  check("نزول جنب باب السواق لا عبر الشارع", spot.side === 1 && spot.x === -1.55);
  const fallback = chooseExitSpot([
    { x: -1.55, z: 0, side: 1, d: 1.55, blocked: true },
    { x: 1.55, z: 0, side: -1, d: 1.55, roadOut: -1 },
  ]);
  check("جهة راكب بس لو باب السواق مقفول", fallback.side === -1);
  check("لا مرشح = لا نزول", chooseExitSpot([]) === null);
  const wall = [{ minX: 2, maxX: 6, minZ: -4, maxZ: 4 }];
  const cam = resolveCameraPoint({ x: 0, z: 0 }, { x: 4, y: 2, z: 0 }, wall, 0.3);
  check("كاميرا تخرج من الواجهة", cam.adjusted && cam.x < 2 - 0.3 + 1e-9);
  const low = [{ minX: 2, maxX: 6, minZ: -4, maxZ: 4, top: 1.2 }];
  const over = resolveCameraPoint({ x: 0, z: 0 }, { x: 4, y: 3, z: 0 }, low, 0.3);
  check("فوق بلوكر واطي كاميرا حرة", over.adjusted === false);
  const hug = resolveCameraPoint({ x: 1.9, z: 0 }, { x: 4, y: 2, z: 0 }, wall, 0.3);
  check("بطل لازق في الحيطة: كاميرا تعلو لا تدخل",
    !(hug.x > 1.7 && hug.x < 6.3 && hug.y <= 2.3) || hug.x <= 1.7);
  const plane = cockpitClipPlane(0, { x: 0, z: 0 });
  const keep = (x, z) => plane.nx * x + plane.nz * z + plane.constant >= 0;
  check("قص مقصورة يبقي الرسغ ويحذف الراس",
    keep(-0.38, -0.41) && !keep(-0.38, 0.02));
  check("لافتة مضبوطة الحجم", TAXI_SIGN.width <= 0.56 && TAXI_SIGN.faceWidth <= 0.50
    && TAXI_SIGN.height <= 0.19);
}

/* ---- توصيل index فعليًا ---- */
{
  const idx = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const has = (name, needle) => check(name, idx.includes(needle));
  has("جركن في وضعية مشي/وقوف البطل", "game.jerrycanLiters > 0.01 ? { carry: 'bag' }");
  has("فرامل يد موصلة بحدث", "sliceFrame.handbrake = !!touch.handbrake");
  has("صوت عبور مرور موصل", "slice?.sfx?.('passBy')");
  has("ميلان موتوسيكل مرور", "t.type === 'motorcycle'");
  has("إيدي مقصورة بقص جسم", "cockpitClipPlane(player.heading, player.pos)");
  has("سائق ظاهر في المقصورة", "seatedHero.visible = game.started && heroMode === 'drive';");
  has("عداد حي من حالة العربية", "player.mesh.userData.setGauges?.(");
  has("وش لافتة كهرماني ممتلئ", "c.fillStyle = '#f9a825'");
  has("نزول باختيار باب", "return chooseExitSpot(cands);");
  has("كاميرا خارج واجهة", "resolveCameraPoint({ x: actorX, z: actorZ }");
  has("كاميرا تقفز عند النزول/الركوب", "camSnap = true");
  has("راكب يمسك مقبض عند الخطر", "strap: Math.abs(passengerMotion.pitch) > 0.55");
  check("BUILD_STAMP لم يُلمس", idx.includes("build r158"));
}

console.log(`\nvehicles-events: ${pass} pass, 0 fail`);
