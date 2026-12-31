// Run: node tests/vehicles-voice.test.mjs  (from repo root)
// Night round: damage dirt/dents (light on Low), microbus interior
// and motorcycle rider near-only, passenger-voice samples as options.
import { readFileSync } from "node:fs";
import { buildTrafficVehicle, _PARTS_FOR_TEST } from "../src/vehicles/traffic_bodies.mjs";
import { damagePatchCount, DAMAGE_PATCH_COUNT } from "../src/vehicles/damage-overlay.mjs";
import { PASSENGER_VOICE_OPTIONS, planPassengerVoice } from "../src/ui/touha/passenger-voice.mjs";
import { createAudioEngine } from "../src/ui/touha/audio-engine.mjs";
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

// --- damage overlay counts: clean = 0, Low capped light, monotonic
check("clean car shows nothing", damagePatchCount("car", 0, "low") === 0 &&
  damagePatchCount("microbus", 1, "high") === 0);
check("corrupt damage is clean, not NaN patches",
  damagePatchCount("car", NaN) === 0 && damagePatchCount("car", "x") === 0);
check("Low cap 8 quads / 16 tris at 100% damage",
  damagePatchCount("car", 100, "low") === 8 &&
  damagePatchCount("microbus", 100, "low") === 8 &&
  damagePatchCount("motorcycle", 100, "low") === 8);
check("medium 12, high all patches",
  damagePatchCount("car", 100, "medium") === 12 &&
  damagePatchCount("car", 100, "high") === DAMAGE_PATCH_COUNT.car &&
  damagePatchCount("motorcycle", 100, "high") === DAMAGE_PATCH_COUNT.motorcycle);
check("reveal is monotonic in damage",
  [2, 10, 25, 50, 75, 100].every((d, i, a) => i === 0 ||
    damagePatchCount("truck", d, "high") >= damagePatchCount("truck", a[i - 1], "high")));
check("unknown type/quality fall back safely",
  damagePatchCount("hovercraft", 100, "ultra") === 8);

// --- THREE stub (same shape as traffic-bodies.test.mjs)
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; } }
class Obj { constructor() { this.children = []; this.parent = null; this.position = new V3(); this.visible = true;
    this.rotation = { x: 0, y: 0, z: 0, copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; } }; }
  add(...cs) { for (const c of cs) { c.parent = this; this.children.push(c); } } }
class Geo { constructor() { const a = { count: 3, getX: () => 0, getY: () => 0, getZ: () => 0 };
    this.attributes = { position: a, normal: a, uv: a }; this.index = { count: 3, getX: i => i }; }
  applyMatrix4() {} setAttribute() {} setIndex() {}
  setDrawRange(start, count) { this.drawRange = [start, count]; }
  dispose() { this.disposed = (this.disposed || 0) + 1; } }
class Mat { constructor(o) { Object.assign(this, o); this.color = { hex: o?.color,
  setHex(h) { this.hex = h; } }; }
  dispose() { this.disposed = (this.disposed || 0) + 1; } }
const THREE = { Group: Obj, DoubleSide: 2,
  Mesh: class extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } },
  BoxGeometry: Geo, CylinderGeometry: Geo, PlaneGeometry: Geo, BufferGeometry: Geo,
  Float32BufferAttribute: class {}, MeshStandardMaterial: Mat, MeshBasicMaterial: Mat,
  MeshPhysicalMaterial: Mat,
  Color: class { setHex(h) { this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255; this.b = (h & 255) / 255; } },
  Euler: class { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } },
  Matrix4: class { makeRotationFromEuler() { return this; } setPosition() { return this; } } };
const meshesOf = v => { const m = [];
  (function walk(o) { if (o.geometry) m.push(o); o.children.forEach(walk); })(v); return m; };
const visibleOf = v => meshesOf(v).filter(m => m.visible !== false);

// --- microbus: interior near-only, glass opens only on this bus
{
  const bus = buildTrafficVehicle(THREE, { type: "microbus", detail: "low" });
  const u = bus.userData;
  check("microbus interior hidden far, glass opaque",
    u.nearDetail?.name === "microbusInterior" && u.nearDetail.visible === false &&
    !u.glassMat.transparent && u.nearDetailOn === false);
  check("microbus far visible draws <= 13", visibleOf(bus).length <= 13);
  check("near detail shows at 18m", u.setNearDetail(18) === true &&
    u.nearDetail.visible === true && u.glassMat.transparent === true &&
    u.glassMat.opacity === 0.38);
  check("hysteresis holds at 20m, hides at 22m",
    u.setNearDetail(20) === true && u.setNearDetail(22) === false &&
    u.nearDetail.visible === false && !u.glassMat.transparent);
  check("boolean forces close-camera state", u.setNearDetail(true) === true &&
    u.setNearDetail(false) === false);
  const other = buildTrafficVehicle(THREE, { type: "microbus", detail: "low" });
  u.setNearDetail(true);
  check("neighbour bus glass stays opaque",
    other.userData.glassMat !== u.glassMat && !other.userData.glassMat.transparent);
  check("microbus near visible draws <= 14", visibleOf(bus).length <= 14);
  const dmg = u.setDamageVisual(100, "low");
  check("microbus damage Low = 8 patches/16 tris, one extra draw",
    dmg.patches === 8 && dmg.triangles === 16 && visibleOf(bus).length <= 15 &&
    u.damageOverlay.geometry.drawRange[1] === 48);
  check("repair hides overlay again", u.setDamageVisual(0, "low").visible === false &&
    u.damageOverlay.visible === false);
  const before = u.dispose();
  check("microbus dispose frees head/tail/glass + own geometry",
    before.materials === 3 && before.geometries >= 2 && u.dispose().materials === 0);
}
// --- motorcycle: rider near-only with a wider radius
{
  const bike = buildTrafficVehicle(THREE, { type: "motorcycle", detail: "low" });
  const u = bike.userData;
  check("rider hidden far", u.nearDetail?.name === "motorcycleRider" &&
    u.nearDetail.visible === false && visibleOf(bike).length <= 10);
  check("rider shows at 32m, hysteresis to 38m",
    u.setNearDetail(32) === true && u.setNearDetail(36) === true &&
    u.setNearDetail(38) === false);
  check("bike damage Low capped", u.setDamageVisual(80, "low").triangles <= 16);
}
// --- truck/sedan: no near mesh, damage still works
for (const type of ["truck", "car", "taxi"]) {
  const v = buildTrafficVehicle(THREE, { type, detail: "low" });
  check(`${type} setNearDetail is a safe no-op`,
    v.userData.setNearDetail(5) === false && !v.userData.nearDetail);
  check(`${type} damage overlay toggles`,
    v.userData.setDamageVisual(60, "low").visible === true &&
    v.userData.setDamageVisual(0, "low").visible === false);
}
// --- near-detail triangle budgets (rows: box 12, cylinder seg*4)
const rowTris = rows => rows.reduce((n, r) =>
  n + (r[1] === 0 ? 12 : Math.max(5, Math.round(r[9])) * 4), 0);
const interiorTris = rowTris(_PARTS_FOR_TEST.microbusInteriorParts());
const riderTris = rowTris(_PARTS_FOR_TEST.riderParts());
console.log("interior tris", interiorTris, "rider tris", riderTris);
check("interior under 600 tris, one draw", interiorTris > 200 && interiorTris < 600);
check("rider under 600 tris, one draw", riderTris > 150 && riderTris < 600);

// --- passenger voice: options, none default, deterministic plan
check("default option is none (nothing imposed)",
  PASSENGER_VOICE_OPTIONS[0].id === "none" && PASSENGER_VOICE_OPTIONS.length === 5);
check("none/unknown plan is silence",
  planPassengerVoice("none") === null && planPassengerVoice("nope") === null);
for (const o of PASSENGER_VOICE_OPTIONS.slice(1)) {
  const a = planPassengerVoice(o.id, "sample"), b = planPassengerVoice(o.id, "sample");
  check(`${o.id} plan deterministic + bounded`,
    JSON.stringify(a) === JSON.stringify(b) && a.length === 5 &&
    a.every(s => s.freq > 60 && s.freq < 320 && s.gain > 0 && s.gain <= 0.17 &&
      s.dur > 0.05 && s.dur < 0.45));
}
const span = id => { const p = planPassengerVoice(id); return p[p.length - 1].delay + p[p.length - 1].dur; };
check("elder slower than young, female higher than male",
  span("elder-calm") > span("young-quick") &&
  planPassengerVoice("bright-female")[0].freq > planPassengerVoice("warm-male")[0].freq);
check("phrase kinds differ", JSON.stringify(planPassengerVoice("warm-male", "hurry")) !==
  JSON.stringify(planPassengerVoice("warm-male", "thanks")));

// --- engine renders a preview as exactly one voice; none stays silent
{
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {},
    setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), Q: param() });
  class FakeAC { constructor() { this.state = "running"; this.currentTime = 10;
      this.destination = {}; this.sampleRate = 44100; }
    createGain() { return node(); } createBiquadFilter() { return { ...node(), type: "" }; }
    createOscillator() { return { ...node(), type: "", start() {}, stop() {} }; }
    addEventListener() {} resume() { return Promise.resolve(); } }
  globalThis.AudioContext = FakeAC;
  const eng = createAudioEngine({ maxVoices: 8 });
  eng.unlock();
  check("engine exposes the options", eng.passengerVoiceOptions === PASSENGER_VOICE_OPTIONS);
  check("preview none is silent", eng.passengerVoicePreview("none") === false &&
    eng.activeVoices === 0);
  check("preview plays as one voice", eng.passengerVoicePreview("warm-male") === true &&
    eng.activeVoices === 1);
  check("preview cooldown blocks stacking", eng.passengerVoicePreview("young-quick") === false);
  delete globalThis.AudioContext;
}
// --- host wiring present, preview-only (no autoplay in gameplay)
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
check("index drives near detail + damage from camera/quality",
  index.includes("setNearDetail?.(Math.sqrt") &&
  index.includes("setDamageVisual?.(player.damage, q100)"));
check("voice samples are opt-in buttons, labelled not enabled",
  index.includes("عينات صوت راكب (سماع بس، مش مفعّلة)") &&
  index.includes("passengerVoicePreview?.(o.id, 'sample')"));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
