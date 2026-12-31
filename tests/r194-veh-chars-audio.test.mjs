// Run: node tests/r194-veh-chars-audio.test.mjs  (from repo root)
// r194 slice: checker livery in the flank band, C-sail fin fix,
// taxi cabin kit, two-tone steering wrap, amber gear knob, hand
// shuffle + reverse look-back, horn sag / indicator / shift thunk.
import { _PARTS_FOR_TEST, rowGroup, bucketOf, partsForDetail,
  lowQualityRows, rearDoorRows, buildGearLever, TAXI_CHECKER,
  rowTriangles }
  from "../src/vehicles/car_model.mjs";
import { drivePoseAngles, rimWristCar, handSteerAngle }
  from "../src/characters/drive-pose.mjs";
import { createAudioEngine } from "../src/ui/touha/audio-engine.mjs";
const { PARTS, STEERING_PARTS, MATERIALS } = _PARTS_FOR_TEST;
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };
const mat = r => MATERIALS[r[0]];

// --- checker livery: inside the black band, door-safe, no new bucket ---
const squares = PARTS.filter(r => mat(r) === "whitePlate" && r[2] === 2
  && Math.abs(Math.abs(r[3]) - TAXI_CHECKER.x) < 0.001
  && Math.abs(r[4] - TAXI_CHECKER.y) < 0.001);
check("22 checker squares, 11 per flank, proud of the band face",
  squares.length === 22
  && [-1, 1].every(s => squares.filter(r => Math.sign(r[3]) === s).length === 11)
  && squares.every(r => Math.abs(r[3]) - r[6] / 2 >= 0.905 // r213: seated on one-piece flank (outer 0.905 at y0.72)
    && r[4] - r[7] / 2 >= 0.65 && r[4] + r[7] / 2 <= 0.79 && !r.sculpt));
check("rear checker squares ride the rear door pivot, front ones stay",
  [-1, 1].every(s => {
    const door = new Set(rearDoorRows(PARTS, s));
    return squares.filter(r => Math.sign(r[3]) === s && r[5] >= 0.3)
      .every(r => door.has(r))
      && squares.filter(r => Math.sign(r[3]) === s && r[5] < 0.3)
        .every(r => !door.has(r));
  }));
const lowBuckets = rows => [...new Set(rows.map(r => bucketOf(rowGroup(r), true)))].sort();
check("player Low buckets unchanged (body/glass/head/ind/tail), checker kept",
  JSON.stringify(lowBuckets(lowQualityRows(partsForDetail("high", true))))
    === JSON.stringify(["body", "glass", "head", "ind", "tail"])
  && lowQualityRows(partsForDetail("high", true))
    .filter(r => squares.includes(r)).length === 22);
check("player Low triangles at or under r193 (17924) despite the kit",
  lowQualityRows(partsForDetail("high", true))
    .reduce((a, r) => a + rowTriangles(r), 0) <= 17924);
check("traffic Low drops the checker (taxi kit, sub-10cm)",
  partsForDetail("low", true).filter(r => squares.includes(r)).length === 0);

// --- C-sail is a panel now, not a fin over the trunk ---
const sails = PARTS.filter(r => mat(r) === "paint" && r[2] === 0
  && Math.abs(Math.abs(r[3]) - 0.785) < 0.01 && Math.abs(r[5] - 1.44) < 0.01); // r213: dropped below quarter glass
check("both C-sails shrunk, top extent below rear-glass base",
  sails.length === 2 && sails.every(r => r[8] <= 0.44
    && r[4] + (r[7] * Math.cos(0.55) + r[8] * Math.sin(0.55)) / 2 < 1.20));

// --- cabin kit: seat stripes + dash mat/fringe, keepLow, existing buckets ---
const stripes = PARTS.filter(r => mat(r) === "amberLens" && r[2] === 2
  && r.keepLow && Math.abs(Math.abs(r[3]) - 0.38) < 0.01);
check("8 amber seat-cover stripes (3 back + 1 cushion per front seat)",
  stripes.length === 8);
const dashKit = PARTS.filter(r => r[2] === 2 && r.keepLow && r[5] < -0.55);
check("dash mat + 5 fringe tabs, clear of meter/screen x range",
  dashKit.length === 6 && dashKit.every(r => r[3] - r[6] / 2 >= 0.20));
check("cabin kit survives player Low culling",
  lowQualityRows(partsForDetail("high", true))
    .filter(r => stripes.includes(r) || dashKit.includes(r)).length === 14);

// --- steering wrap two-tone, marker kept, no new steering bucket ---
const rim = STEERING_PARTS.slice(0, 20);
check("rim alternates black/interiorDark, one chrome top marker",
  rim.filter(r => mat(r) === "interiorDark").length === 9
  && rim.filter(r => mat(r) === "chrome").length === 1
  && JSON.stringify([...new Set(STEERING_PARTS.map(r => rowGroup(r)))].sort())
    === JSON.stringify(["dark", "interior", "metal"]));

// --- amber gear knob, same merged mesh ---
class Geo {
  constructor() { const n = 8; this.attributes = {
    position: { count: n, getX: () => 0, getY: () => 0, getZ: () => 0 },
    normal: { count: n, getX: () => 0, getY: () => 1, getZ: () => 0 } };
    this.index = { count: 6, getX: i => i % n }; }
  dispose() {} setAttribute(k, v) { this.attributes[k] = v; } setIndex() {}
}
const THREE = { Group: class { constructor() { this.children = []; this.position = { set() {} }; this.rotation = {}; this.userData = {}; }
    add(m) { this.children.push(m); } },
  Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } },
  BufferGeometry: Geo, Float32BufferAttribute: class { constructor(a) { this.array = a; } },
  MeshStandardMaterial: class { constructor(o) { Object.assign(this, o); } },
  CylinderGeometry: Geo, SphereGeometry: Geo, BoxGeometry: Geo };
const lever = buildGearLever(THREE);
const cols = lever.children[0].geometry.attributes.color.array;
check("gear knob amber (2nd part), one mesh",
  lever.children.length === 1
  && Math.abs(cols[24] - 0.88) < 0.01 && Math.abs(cols[25] - 0.46) < 0.01);

// --- hand shuffle: direction kept, travel capped, wheel full lock ---
check("hand angle monotonic, sign-true, capped ~49deg at full lock",
  handSteerAngle(-1) === -handSteerAngle(1)
  && Math.abs(handSteerAngle(1) - 0.85) < 1e-9
  && handSteerAngle(0.3) > 0 && handSteerAngle(0.3) < handSteerAngle(0.8)
  && drivePoseAngles(1).wheel === 2.4);
check("right turn still drops 3-o'clock wrist, raises 9-o'clock",
  rimWristCar(0, -0.6)[1] < rimWristCar(0, 0)[1]
  && rimWristCar(Math.PI, -0.6)[1] > rimWristCar(Math.PI, 0)[1]);
check("full-lock hands reachable (no swapped-arm reach error)",
  drivePoseAngles(1, 0, { t: 0 }).reachErrorIn < 0.005
  && drivePoseAngles(1, 0, { t: 0 }).reachErrorOut < 0.005
  && drivePoseAngles(-1, 0, { t: 0 }).reachErrorIn < 0.005);

// --- reverse look-back + head into the turn ---
const rev = drivePoseAngles(0, 0, { t: 1.3, reverse: true });
const fwd = drivePoseAngles(0, 0, { t: 0 });
check("reverse: chest twists, head over shoulder, glance dead",
  rev.headY < -0.6 && rev.chestY < -0.3 && Math.abs(rev.glance) < 1e-9
  && fwd.headY === 0 && fwd.chestY === 0);
check("head/chest turn into a left lock, opposite on right",
  drivePoseAngles(1, 0, { t: 0 }).headY > 0.3
  && drivePoseAngles(-1, 0, { t: 0 }).headY < -0.3
  && drivePoseAngles(1, 0, { t: 0 }).chestY > 0.25);
check("corrupt reverse stays finite",
  Number.isFinite(drivePoseAngles(0, 0, { reverse01: NaN }).headY));

// --- audio: horn sag, sharper indicator, shift thunk, no new voices ---
const ramps = [], targets = [], filterFreqs = [];
const param = () => ({ value: 0,
  setValueAtTime(v) { this.value = v; },
  exponentialRampToValueAtTime(v) { ramps.push(v); this.value = v; },
  setTargetAtTime(v) { targets.push(v); this.value = v; },
  cancelScheduledValues() {} });
const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), Q: param() });
class FakeAC {
  constructor() { this.state = "running"; this.currentTime = 10; this.destination = {}; this.sampleRate = 44100; }
  createGain() { return node(); }
  createBiquadFilter() { const f = { ...node(), type: "" };
    const orig = f.frequency.setValueAtTime.bind(f.frequency);
    f.frequency.setValueAtTime = v => { filterFreqs.push(v); orig(v); };
    return f; }
  createOscillator() { return { ...node(), type: "", detune: param(), start() {}, stop() {} }; }
  createBufferSource() { return { ...node(), buffer: null, loop: false, playbackRate: param(), start() {}, stop() {} }; }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createWaveShaper() { return { ...node(), curve: null, oversample: "" }; }
  createDynamicsCompressor() { return { ...node(), threshold: param(), ratio: param() }; }
  addEventListener() {} resume() { return Promise.resolve(); } close() { return Promise.resolve(); }
}
globalThis.AudioContext = FakeAC;
const eng = createAudioEngine({ maxVoices: 8 });
check("unlock", eng.unlock() === true);
check("held horn sags 400->392 / 500->490",
  eng.setHorn(true) === true && ramps.includes(392) && ramps.includes(490));
eng.stopHorn();
ramps.length = 0;
check("pulse horn same attack/sag shape",
  eng.horn() === true && ramps.includes(392) && ramps.includes(490));
filterFreqs.length = 0;
check("indicator on-click 2600Hz, off-tack 1500Hz",
  eng.sfx("indicatorOn") === true && filterFreqs.includes(2600)
  && eng.sfx("indicatorOff") === true && filterFreqs.includes(1500));
eng.stopTransients(); // fake voices never end on their own
check("engine starts in gear 1", eng.setEngine(0.3, 0.6, { gear: 1 }) === true);
const voicesBefore = eng.activeVoices;
targets.length = 0;
eng.setEngine(0.32, 0.65, { gear: 2 });
check("gear shift thunk spikes bark gain, adds no counted voice",
  targets.some(v => Math.abs(v - 0.06) < 1e-9)
  && eng.activeVoices === voicesBefore);
eng.stopEngine(); eng.stopTransients(); eng.close();
delete globalThis.AudioContext;

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
