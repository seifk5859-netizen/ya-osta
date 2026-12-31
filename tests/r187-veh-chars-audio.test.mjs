// Run: node tests/r187-veh-chars-audio.test.mjs  (from repo root)
// r187 slice: car detail without overlaps/draws, readable steering
// direction + gear gate, alive driver pose, horn/engine/indicator audio.
import { _PARTS_FOR_TEST, rowGroup, buildGearLever, GEAR_GATE }
  from "../src/vehicles/car_model.mjs";
import { drivePoseAngles, rimWristCar } from "../src/characters/drive-pose.mjs";
import { createAudioEngine } from "../src/ui/touha/audio-engine.mjs";
const { PARTS, STEERING_PARTS, MATERIALS } = _PARTS_FOR_TEST;
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };
const mat = r => MATERIALS[r[0]];

// --- car detail rows exist, in existing buckets (no new draw calls) ---
const repeater = s => PARTS.find(r => mat(r) === "amberLens" && r[2] === 0
  && Math.sign(r[3]) === s && Math.abs(r[4] - 0.80) < 0.01 && Math.abs(r[5] + 1.02) < 0.01);
check("fender repeaters both sides join blinking indicator mesh",
  [-1, 1].every(s => repeater(s) && rowGroup(repeater(s)) === "ind"));
check("mirror indicator strips both sides blink too",
  [-1, 1].every(s => PARTS.some(r => mat(r) === "amberLens" && r[2] === 0
    && Math.sign(r[3]) === s && Math.abs(r[5] + 0.912) < 0.01 && rowGroup(r) === "ind")));
check("fuel flap ring+disc proud of right flank, clear of arch/beltline",
  PARTS.some(r => r[1] === 1 && Math.abs(r[3] - 0.906) < 0.001 && Math.abs(r[5] - 1.70) < 0.01)
  && PARTS.some(r => r[1] === 1 && mat(r) === "paint" && Math.abs(r[3] - 0.912) < 0.001));
check("hazard button red+white mark inside cabin, keepLow",
  PARTS.some(r => mat(r) === "redLens" && r[2] === 1 && r.keepLow
    && Math.abs(r[4] - 0.84) < 0.01 && Math.abs(r[5] + 0.598) < 0.01));
check("rear fog lamp left only",
  PARTS.filter(r => mat(r) === "redLens" && r[2] === 0
    && Math.abs(r[4] - 0.38) < 0.01 && r[5] > 2.29).length === 1
  && PARTS.some(r => mat(r) === "redLens" && r[3] < 0 && Math.abs(r[4] - 0.38) < 0.01));

// --- steering direction readable: chrome 12 o'clock marker, right=right ---
const top = STEERING_PARTS.filter(r => r[3] === 0 && Math.abs(r[4] - 0.19) < 0.001);
check("exactly one chrome top marker on rim (existing metal bucket)",
  top.length === 1 && mat(top[0]) === "chrome"
  && STEERING_PARTS.filter(r => mat(r) === "chrome").length === 5);
// steer<0 = right turn: right-hand (3 o'clock) wrist must drop, left rise.
check("right turn: 3-o'clock wrist drops, 9-o'clock rises (يمين=يمين)",
  rimWristCar(0, -0.6)[1] < rimWristCar(0, 0)[1]
  && rimWristCar(Math.PI, -0.6)[1] > rimWristCar(Math.PI, 0)[1]
  && drivePoseAngles(-0.6).wheel < 0 && drivePoseAngles(0.6).wheel > 0);

// --- gear knob H dots merged into the one lever mesh ---
class Geo {
  constructor() { const n = 8; this.attributes = {
    position: { count: n, getX: () => 0, getY: () => 0, getZ: () => 0 },
    normal: { count: n, getX: () => 0, getY: () => 1, getZ: () => 0 } };
    this.index = { count: 6, getX: i => i % n }; }
  dispose() {} setAttribute(k,v) { this.attributes[k]=v; } setIndex() {}
}
const THREE = { Group: class { constructor() { this.children = []; this.position = { set() {} }; this.rotation = {}; this.userData = {}; }
    add(m) { this.children.push(m); } },
  Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } },
  BufferGeometry: Geo, Float32BufferAttribute: class { constructor(a) { this.array = a; } },
  MeshStandardMaterial: class { constructor(o) { Object.assign(this, o); } },
  CylinderGeometry: Geo, SphereGeometry: Geo, BoxGeometry: Geo };
const lever = buildGearLever(THREE);
const posCount = lever.children[0].geometry.attributes.position.array.length / 3;
check("gear lever one mesh, H dots for every gate position",
  lever.children.length === 1 && posCount === (3 + Object.keys(GEAR_GATE).length) * 8);

// --- alive driver: t=0 sterile pose unchanged, t>0 breathes/glances/vibrates ---
const still = drivePoseAngles(0, 0, { t: 0 });
const alive = drivePoseAngles(0, 0, { t: 1.3, speed01: 0.6, throttle: 0.5 });
check("t=0 pose is the old pose (no breath/glance/vib)",
  still.breath === 0 && still.glance === 0 && still.vib === 0 && still.headY === 0);
check("t>0 driver breathes, glances and vibrates with speed",
  Math.abs(alive.breath) > 0.001 && Math.abs(alive.glance) > 0.01
  && Math.abs(alive.vib) > 0.0005 && alive.chestX !== still.chestX);
check("glance dies out at full lock, grip squeezes in a turn",
  Math.abs(drivePoseAngles(1, 0, { t: 1.3 }).glance) < 1e-9
  && drivePoseAngles(1, 0, { t: 0 }).gripLoad > drivePoseAngles(0, 0, { t: 0 }).gripLoad);
check("corrupt t/speed stay finite",
  [drivePoseAngles(0.3, 0, { t: NaN, speed01: "x" }).chestX,
   drivePoseAngles(0.3, 0, { t: Infinity }).headY].every(Number.isFinite));

// --- audio: horn dual formant, indicator settle click, engine tip-in ---
const made = { filters: [], buffers: 0, oscs: 0 };
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {},
  setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), Q: param() });
class FakeAC {
  constructor() { this.state = "running"; this.currentTime = 10; this.destination = {}; this.sampleRate = 44100; }
  createGain() { return node(); }
  createBiquadFilter() { const f = { ...node(), type: "" }; made.filters.push(f); return f; }
  createOscillator() { made.oscs++; return { ...node(), type: "", detune: param(), start() {}, stop() {} }; }
  createBufferSource() { made.buffers++; return { ...node(), buffer: null, loop: false, playbackRate: param(), start() {}, stop() {} }; }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createWaveShaper() { return { ...node(), curve: null, oversample: "" }; }
  createDynamicsCompressor() { return { ...node(), threshold: param(), ratio: param() }; }
  addEventListener() {} resume() { return Promise.resolve(); } close() { return Promise.resolve(); }
}
globalThis.AudioContext = FakeAC;
const eng = createAudioEngine({ maxVoices: 8 });
check("unlock", eng.unlock() === true);
check("horn starts, 2 horn voices + membrane tick", eng.setHorn(true) === true && eng.hornOn && eng.activeVoices <= 3);
check("horn has 950+1900Hz formants",
  made.filters.some(f => f.type === "bandpass" && f.frequency.value === 950)
  && made.filters.some(f => f.type === "bandpass" && f.frequency.value === 1900));
eng.stopHorn();
const bufBefore = made.buffers;
check("indicator click + relay settle burst", eng.sfx("indicatorOn") === true && made.buffers > bufBefore);
check("engine starts", eng.setEngine(0.25, 0.1, { gear: 1 }) === true);
const voicesBefore = eng.activeVoices;
eng.setEngine(0.3, 0.85, { gear: 1 }); // throttle stab; gear change forces the update past the 100ms gate
eng.setEngine(0.32, 0.9, { gear: 2 });
check("engine tip-in adds no counted voice", eng.engineOn && eng.activeVoices === voicesBefore);
eng.stopEngine(); eng.stopTransients(); eng.close();
delete globalThis.AudioContext;

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
