// r205 perf slice: fast frame-counted auto-quality, first-frame
// render caps, tighter Low LOD radii, confirmed log copy.
// Run: node --test tests/r205-perf-quality.test.mjs
// All numbers are code-counter / frame-count simulation, NOT
// device FPS. Live evidence was desktop r198/r199 FPS1-2,
// frame 675-890ms, worst 4659ms, 76 draws / 159,576 tris.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOW_LOD, QUALITY_CAPS, EMERGENCY_CAPS, initialQualityFor, fastAutoQuality,
  countScene } from '../src/perf/low-budget.mjs';
import { nextAutoQuality } from '../src/vehicles/drive-assist.mjs';
import { buildTrafficVehicle } from '../src/vehicles/traffic_bodies.mjs';
import { buildPersonGeometry, makePerson } from '../src/characters/person.mjs';

const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function framesToLow(step, quality, frameMs, cap = 500) {
  let st = { quality, explicit: false, slowMs: 0, cooldownMs: 0, severeScore: 0 };
  for (let f = 1; f <= cap; f++) {
    st = step(st, frameMs);
    if (st.quality === 'low') return f;
  }
  return Infinity;
}

test('severe frames drop straight to low in 2 frames at live 675ms', () => {
  const before = framesToLow(nextAutoQuality, 'high', 675);
  const after = framesToLow(fastAutoQuality, 'high', 675);
  console.log(`675ms frames high->low: before ${before}, after ${after}`);
  assert.equal(after, 2);
  assert.ok(before >= 10, `old rule frames ${before}`);
  assert.equal(framesToLow(fastAutoQuality, 'medium', 675), 2);
  assert.equal(framesToLow(fastAutoQuality, 'high', 300), 2);
  assert.equal(framesToLow(fastAutoQuality, 'medium', 283.9), 2); // seq1036 live frame
  assert.equal(framesToLow(fastAutoQuality, 'medium', 890), 2);
});

test('mild slow, single hitch, explicit, cooldown bypass', () => {
  assert.equal(framesToLow(fastAutoQuality, 'high', 100), 39);
  assert.ok(framesToLow(fastAutoQuality, 'high', 100) <
    framesToLow(nextAutoQuality, 'high', 100));
  let st = fastAutoQuality({ quality: 'high' }, 1000);
  assert.equal(st.changed, false);
  st = fastAutoQuality(st, 16.7);
  assert.equal(st.severeScore, 0.5);
  st = fastAutoQuality(st, 1000);
  assert.equal(st.changed, false, 'hitch after fast frame still one');
  let ex = { quality: 'high', explicit: true };
  for (let i = 0; i < 50; i++) ex = fastAutoQuality(ex, 675);
  assert.equal(ex.quality, 'high');
  let cd = { quality: 'medium', explicit: false, slowMs: 0,
    cooldownMs: 1500, severeScore: 0 };
  cd = fastAutoQuality(cd, 675);
  assert.equal(cd.quality, 'medium');
  cd = fastAutoQuality(cd, 675);
  assert.equal(cd.quality, 'low');
  let fast = { quality: 'medium' };
  for (let i = 0; i < 600; i++) fast = fastAutoQuality(fast, 16.7);
  assert.equal(fast.quality, 'medium');
  // Severe continuing in low latches emergency on the 2nd frame.
  let em = { quality: 'low', explicit: false, emergency: false };
  em = fastAutoQuality(em, 283.9);
  assert.equal(em.changed, false);
  em = fastAutoQuality(em, 283.9);
  assert.equal(em.changed, true);
  assert.equal(em.emergency, true);
  assert.equal(em.reason, 'severe-in-low-emergency-caps');
  em = fastAutoQuality(em, 283.9);
  assert.equal(em.changed, false, 'emergency latches once');
  // Medium at seq1036 frame: low at frame 2, emergency at frame 4.
  let seq = { quality: 'medium', explicit: false };
  const seqStates = [];
  for (let i = 0; i < 4; i++) { seq = fastAutoQuality(seq, 283.9); seqStates.push(seq.quality + (seq.emergency ? '+emergency' : '')); }
  assert.deepEqual(seqStates, ['medium', 'low', 'low', 'low+emergency']);
  // Alternating severe/fast (avg ~6fps) still drops by frame 5.
  let alt = { quality: 'medium', explicit: false };
  for (const ms of [300, 16.7, 300, 16.7, 300]) alt = fastAutoQuality(alt, ms);
  assert.equal(alt.quality, 'low');
  assert.ok(EMERGENCY_CAPS.pixelRatio < QUALITY_CAPS.low.pixelRatio);
  assert.ok(EMERGENCY_CAPS.trafficHideM < LOW_LOD.trafficHideM);
  assert.ok(EMERGENCY_CAPS.walkerHideM < LOW_LOD.walkerHideM);
  assert.equal(EMERGENCY_CAPS.shadow, false);
});

test('start quality never boots high; caps tighten every tier', () => {
  assert.equal(initialQualityFor({ coarse: true, saved: 'high' }), 'low');
  assert.equal(initialQualityFor({ coarse: false, saved: 'high' }), 'medium');
  assert.equal(initialQualityFor({ coarse: false, saved: 'medium' }), 'medium');
  assert.equal(initialQualityFor({ coarse: false, saved: 'low' }), 'low');
  assert.equal(initialQualityFor({ coarse: false, saved: null }), 'medium');
  assert.equal(initialQualityFor({}), 'medium');
  const { low, medium, high } = QUALITY_CAPS;
  assert.equal(low.pixelRatio, 0.9);
  assert.equal(low.shadow, false);
  assert.ok(medium.pixelRatio <= 1 && high.pixelRatio <= 1.25);
  assert.ok(low.fogFarM < 330 && medium.fogFarM < 450 && high.fogFarM < 620);
  assert.ok(low.cameraFarM < 430 && medium.cameraFarM < 760 &&
    high.cameraFarM < 1200);
  assert.ok(low.trafficHideM < 92 && low.walkerHideM < 52);
  assert.ok(medium.trafficCount < 16 && medium.walkerCount < 26);
  for (const k of ['pixelRatio', 'fogFarM', 'cameraFarM', 'trafficHideM',
      'walkerHideM', 'trafficCount', 'walkerCount'])
    assert.ok(low[k] <= medium[k] && medium[k] <= high[k], `caps order ${k}`);
});

test('Low LOD radii pinned tighter than r204', () => {
  assert.deepEqual({ ...LOW_LOD }, {
    trafficHideM: 72, walkerHideM: 42, trafficFarOnM: 30,
    trafficFarOffM: 24, castHideM: 80, cityChunkHideM: 190,
    cityOpeningHideM: 170, personFarOnM: 20, personFarOffM: 15 });
});

class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; } }
class Obj { constructor() { this.children = []; this.parent = null;
    this.position = new V3(); this.scale = { set() {}, setScalar() {} };
    this.rotation = { x: 0, y: 0, z: 0,
      copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; },
      set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.userData = {}; this.visible = true; }
  add(...cs) { for (const c of cs) { c.parent = this; this.children.push(c); } }
  bind() {} }
class Geo { constructor() { const a = { count: 3, getX: () => 0,
      getY: () => 0, getZ: () => 0 };
    this.attributes = { position: a, normal: a, uv: a };
    this.index = { count: 3, getX: i => i }; }
  applyMatrix4() {} setAttribute() {} setIndex() {} setDrawRange() {}
  dispose() {} }
class Mat { constructor(o) { Object.assign(this, o);
    this.color = { hex: o?.color, setHex(h) { this.hex = h; } }; }
  clone() { return new Mat({ ...this }); } dispose() {} }
class Mesh extends Obj { constructor(g, m) { super();
  this.geometry = g; this.material = m; this.isMesh = true; } }
const THREE = { Group: Obj, Mesh,
  SkinnedMesh: class extends Mesh {}, Bone: class extends Obj {},
  Skeleton: class { constructor(b) { this.bones = b; } },
  Sphere: class { constructor(c, r) { this.center = c; this.radius = r; } },
  Vector3: V3, BufferAttribute: class { constructor(a, n) {
    this.array = a; this.itemSize = n; } },
  BoxGeometry: Geo, CylinderGeometry: Geo, PlaneGeometry: Geo,
  BufferGeometry: Geo, Float32BufferAttribute: class {},
  MeshStandardMaterial: Mat, MeshBasicMaterial: Mat,
  MeshPhysicalMaterial: Mat,
  Color: class { setHex() { this.r = this.g = this.b = 0; } },
  Euler: class { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } },
  Matrix4: class { makeRotationFromEuler() { return this; }
    setPosition() { return this; } },
  DoubleSide: 2 };

test('traffic far proxy at 30m: 1 draw, hysteresis 24m', () => {
  for (const type of ['car', 'taxi', 'microbus', 'truck', 'motorcycle']) {
    const v = buildTrafficVehicle(THREE,
      { type, color: 0x1565c0, detail: 'low', taxi: type === 'taxi' });
    const near = countScene(v).drawCalls;
    assert.ok(near > 1, `${type} near draws ${near}`);
    assert.equal(v.userData.setFarDetail(29), false, `${type} 29m detailed`);
    assert.equal(v.userData.setFarDetail(LOW_LOD.trafficFarOnM), true);
    assert.equal(countScene(v).drawCalls, 1, `${type} far draws`);
    assert.equal(v.userData.setFarDetail(25), true, `${type} hysteresis`);
    assert.equal(v.userData.setFarDetail(LOW_LOD.trafficFarOffM), false);
    assert.equal(countScene(v).drawCalls, near, `${type} restored`);
    v.userData.dispose?.();
  }
});

test('person far geometry at 20m saves triangles, 1 draw', () => {
  const low = buildPersonGeometry({ detail: 'low' }).triangles;
  const far = buildPersonGeometry({ detail: 'far' }).triangles;
  console.log(`person tris low ${low} far ${far}`);
  assert.ok(far < low * 0.85, `far ${far} vs low ${low}`);
  const p = makePerson(THREE, { detail: 'low', farLod: true,
    phone: false, texture: false });
  assert.equal(p.userData.setDetailDistance(20), false);
  assert.equal(p.userData.setDetailDistance(21), true);
  assert.equal(p.userData.triangles, far);
  assert.equal(p.userData.setDetailDistance(16), true, 'hysteresis');
  assert.equal(p.userData.setDetailDistance(15), false);
  assert.equal(p.userData.triangles, low);
});

test('host wiring: caps first frame, fast drop, forced cull, copy confirm', () => {
  assert.match(idx, /import \{ QUALITY_CAPS, EMERGENCY_CAPS, LOW_LOD, initialQualityFor, fastAutoQuality, simChunkFor, activeActorIndices \}/); // r222
  assert.match(idx, /const initialQuality = initialQualityFor\(/);
  assert.match(idx, /bootCaps205\.pixelRatio/);
  assert.match(idx, /renderer\.shadowMap\.enabled = bootCaps205\.shadow/);
  assert.match(idx, /bootCaps205\.fogNearM, bootCaps205\.fogFarM/);
  assert.match(idx, /bootCaps205\.cameraFarM/);
  assert.match(idx, /planHostTraffic\(trafficGraph, bootCaps205\.trafficCount/);
  assert.match(idx, /i < bootCaps205\.walkerCount/);
  assert.match(idx, /const aq199 = fastAutoQuality\(autoQuality199, rawDt \* 1000\)/);
  assert.doesNotMatch(idx, /nextAutoQuality\(/);
  assert.match(idx, /let forceCull205 = true/);
  assert.match(idx, /if \(forceCull205 \|\| performance\.now\(\) - \(animate\.cullAt222/); // r222 time-based cull
  assert.match(idx, /const carR = capsCull205\.trafficHideM, walkR = capsCull205\.walkerHideM/);
  assert.match(idx, /caps205\.pixelRatio/);
  assert.match(idx, /copyBtn\.textContent = '⏳ بنسخ اللوج…'/);
  assert.match(idx, /اتنسخ اللوج \(' \+ text\.length \+ ' حرف/);
  assert.match(idx, /via=' \+ method/);
  assert.match(idx, /function manualSelect\(\)/);
  assert.match(idx, /range\.selectNodeContents\(logEl\)/);
  assert.match(idx, /ta\.setSelectionRange\(0, text\.length\)/);
  assert.match(idx, /window\.__yaQualityReason = coarsePointer/);
  assert.match(idx, /m\.qualityReason = window\.__yaQualityReason/);
  assert.match(idx, /qualityReason=' \+ m\.qualityReason \+ ' shadow=' \+ m\.shadow \+ ' pixelRatio=' \+ m\.pixelRatio \+ ' emergency=' \+ m\.emergency/);
  assert.match(idx, /window\.__yaQualityReason = 'auto:' \+ aq199\.reason/);
  assert.match(idx, /window\.__yaQualityReason = 'explicit-settings-' \+ q/);
  assert.match(idx, /EMERGENCY_CAPS\.pixelRatio/);
  assert.match(idx, /window\.__yaEmergency \? EMERGENCY_CAPS/);
  assert.match(idx, /Math\.min\(98, baseFov165 \+ 22\)/); // seq1036 cockpit wheel
  assert.match(idx, /BUILD_STAMP = 'build r225/);
});
