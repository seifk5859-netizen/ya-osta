// Audit D (2026-12-31): dispose/GPU, deferred-load generation tokens,
// shared traffic geometry/materials, city build in batches.
// Run: node --test tests/dispose-batches.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCity, buildCityAsync } from '../src/city/city.mjs';
import {
  buildTrafficVehicle, loadVehicleAtlas,
  cancelVehicleAtlasLoad, disposeVehicleAtlas,
} from '../src/vehicles/traffic_bodies.mjs';

const counts = { geoDispose: 0, matDispose: 0, instDispose: 0 };
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  fromBufferAttribute(a, i) { this.x = a.getX(i); this.y = a.getY(i); this.z = a.getZ(i); return this; }
  applyMatrix4() { return this; } applyQuaternion() { return this; } }
class Attr { constructor(arr, n) { this.array = arr; this.itemSize = n; this.count = arr.length / n; }
  getX(i) { return this.array[i * this.itemSize] || 0; }
  getY(i) { return this.array[i * this.itemSize + 1] || 0; }
  getZ(i) { return this.array[i * this.itemSize + 2] || 0; } }
class Geo { constructor() {
    this.attributes = { position: new Attr(new Array(72).fill(.5), 3),
      normal: new Attr(new Array(72).fill(0), 3), uv: new Attr(new Array(48).fill(0), 2) };
    this.index = new Attr(Array.from({ length: 36 }, (_, i) => i % 24), 1); }
  setAttribute(n, a) { this.attributes[n] = a; }
  setIndex(i) { this.index = Array.isArray(i) ? new Attr(i, 1) : i; }
  applyMatrix4() {} computeBoundingSphere() { this.boundingSphere = {}; }
  dispose() { counts.geoDispose++; } }
class Obj { constructor() { this.children = []; this.parent = null; this.position = new V3();
    this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; },
      copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; } };
    this.scale = new V3(1, 1, 1); this.visible = true; this.userData = {}; }
  add(...cs) { for (const c of cs) { c.parent = this; this.children.push(c); } }
  removeFromParent() { if (this.parent) {
    const i = this.parent.children.indexOf(this);
    if (i >= 0) this.parent.children.splice(i, 1);
    this.parent = null; } }
  updateMatrix() {} }
class Mesh extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true; } }
class Inst extends Mesh { constructor(g, m, n) { super(g, m); this.count = n; this.isInstancedMesh = true;
    this.instanceMatrix = { needsUpdate: false }; }
  setMatrixAt() {} setColorAt() { this.instanceColor = { needsUpdate: false }; }
  computeBoundingSphere() { this.boundingSphere = {}; }
  dispose() { counts.instDispose++; } }
class Color { constructor(h = 0xffffff) { this.setHex(typeof h === 'number' ? h : 0xffffff); }
  setHex(h) { this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255;
    this.b = (h & 255) / 255; return this; }
  set(h) { return this.setHex(h); }
  multiplyScalar(k) { this.r *= k; this.g *= k; this.b *= k; return this; } }
class Mat { constructor(o = {}) { Object.assign(this, o);
    this.color = typeof o.color === 'number' ? new Color(o.color) : new Color(0xffffff); }
  dispose() { counts.matDispose++; } }
const textureLoads = []; // { url, onLoad, onError }
const THREE = { Group: Obj,
  Object3D: class extends Obj { constructor() { super(); this.matrix = { clone: () => ({}) }; } },
  Mesh, InstancedMesh: Inst, BoxGeometry: Geo, PlaneGeometry: Geo, CylinderGeometry: Geo,
  SphereGeometry: Geo, ConeGeometry: Geo, CircleGeometry: Geo, BufferGeometry: Geo,
  Float32BufferAttribute: Attr, Vector3: V3, Color,
  Matrix4: class { compose() {} makeRotationFromEuler() { return this; } setPosition() { return this; } },
  Quaternion: class { setFromAxisAngle() { return this; } },
  Euler: class { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } },
  MeshStandardMaterial: Mat, MeshBasicMaterial: Mat, MeshPhysicalMaterial: Mat,
  CanvasTexture: class { constructor() { this.disposed = 0; this.repeat = { set() {} }; }
    dispose() { this.disposed++; } },
  TextureLoader: class { load(url, onLoad, _onProgress, onError) {
    textureLoads.push({ url, onLoad, onError }); } },
  SRGBColorSpace: 'srgb', RepeatWrapping: 1 };
const meshes = root => { const out = [];
  (function w(o) { if (o.isMesh) out.push(o); (o.children || []).forEach(w); })(root);
  return out; };
const fakeTex = () => ({ disposed: 0, repeat: { set() {} },
  dispose() { this.disposed++; } });

test('city builds in batches with monotonic progress, same draw calls', async () => {
  const progress = [];
  let yields = 0;
  const city = await buildCityAsync(THREE, { seed: 20261230,
    onProgress: p => progress.push(p),
    yieldFn: async () => { yields++; } });
  assert.ok(progress.length >= 12, `batches ${progress.length}`);
  assert.equal(yields, progress.length - 1); // final 1 has no yield after it
  assert.equal(progress.at(-1), 1);
  for (let i = 1; i < progress.length; i++)
    assert.ok(progress[i] > progress[i - 1], `progress ${progress}`);
  // 71 = meshes بعد تقسيم خلايا 120م ودمج الثوابت (شريحة مدينة+أداء)؛
  // المرسوم فعليًا أقل مثلثات بالـfrustum/مسافة Low (city.test).
  assert.ok(city.stats.drawCalls <= 66, `drawCalls ${city.stats.drawCalls}`);
  city.dispose();
});

test('city dispose frees geometry/materials/instances once, detaches', () => {
  const city = buildCity(THREE, { seed: 20261230 });
  const parent = new Obj();
  parent.add(city.group);
  const before = { ...counts };
  const freed = city.dispose();
  // Bucket merges (perf slice) cut owned materials 30+ -> 26.
  assert.ok(freed.geometries > 30 && freed.materials > 20 && freed.instanced > 10,
    JSON.stringify(freed));
  assert.equal(counts.geoDispose - before.geoDispose, freed.geometries);
  assert.equal(counts.matDispose - before.matDispose, freed.materials);
  assert.equal(city.group.parent, null);
  const again = city.dispose(); // idempotent: nothing freed twice
  assert.deepEqual(again, { geometries: 0, materials: 0, textures: 0, instanced: 0 });
  assert.equal(counts.geoDispose - before.geoDispose, freed.geometries);
});

test('stale city generation: late textures ignored and disposed', () => {
  const ctx = new Proxy({}, {
    get: (_t, prop) => (..._args) =>
      prop === 'createLinearGradient' ? { addColorStop() {} } : undefined,
    set: () => true,
  });
  globalThis.document = { createElement: () =>
    ({ width: 0, height: 0, getContext: () => ctx }) };
  try {
    textureLoads.length = 0;
    const a = buildCity(THREE, { seed: 20261230 });
    const aLoads = textureLoads.splice(0);
    assert.ok(aLoads.length >= 2, `aiTex loads ${aLoads.length}`); // road+sidewalk; street-furniture load removed (perf slice)
    const b = buildCity(THREE, { seed: 20261230 }); // new generation
    const bLoads = textureLoads.splice(0);
    for (const load of aLoads) { // A finishes late: must not apply
      const tex = fakeTex();
      load.onLoad(tex);
      assert.equal(tex.disposed, 1, load.url);
    }
    a.dispose();
    b.dispose(); // cancels deferred shop textures before they start
    for (const load of bLoads) { // B finishes after dispose: same guard
      const tex = fakeTex();
      load.onLoad(tex);
      assert.equal(tex.disposed, 1, load.url);
    }
  } finally {
    delete globalThis.document;
  }
});

test('traffic shares geometry/materials; dispose keeps the fleet alive', () => {
  const a = buildTrafficVehicle(THREE, { type: 'microbus', color: 0x1565c0, detail: 'low' });
  const b = buildTrafficVehicle(THREE, { type: 'microbus', color: 0x1565c0, detail: 'low' });
  const own = v => new Set([v.userData.nearDetail, v.userData.damageOverlay]);
  const geoA = meshes(a).filter(m => !own(a).has(m)).map(m => m.geometry);
  const geoB = meshes(b).filter(m => !own(b).has(m)).map(m => m.geometry);
  assert.deepEqual(geoA, geoB); // shared body geometry; near/damage geo is per-bus
  const matA = new Set(meshes(a).map(m => m.material));
  const shared = meshes(b).filter(m => matA.has(m.material)).length;
  assert.ok(shared >= meshes(b).length - 4, 'all but head/tail/glass/ind shared');
  assert.notEqual(a.userData.headMat, b.userData.headMat); // per-car emissive
  const sedanA = buildTrafficVehicle(THREE, { type: 'car', color: 0xc62828, detail: 'low' });
  const sedanB = buildTrafficVehicle(THREE, { type: 'car', color: 0xc62828, detail: 'low' });
  assert.deepEqual(
    meshes(sedanA).filter(m => m !== sedanA.userData.damageOverlay
      && m !== sedanA.userData.nearDetail).map(m => m.geometry),
    meshes(sedanB).filter(m => m !== sedanB.userData.damageOverlay
      && m !== sedanB.userData.nearDetail).map(m => m.geometry));
  const before = { ...counts };
  a.userData.dispose();
  sedanA.userData.dispose();
  // Shared body geo survives; only per-vehicle near/damage geo frees
  // (microbus interior + overlay, sedan cabin + overlay).
  assert.equal(counts.geoDispose - before.geoDispose, 4);
  // bus head/tail/glass/ind + sedan head/tail/glass-clone/ind/cabin material
  assert.equal(counts.matDispose - before.matDispose, 9);
  a.userData.dispose(); // idempotent
  assert.equal(counts.matDispose - before.matDispose, 9);
  b.userData.dispose();
  sedanB.userData.dispose();
});

test('vehicle atlas: cancel ignores in-flight load, dispose restores flat', () => {
  globalThis.document = {};
  try {
    const bus = buildTrafficVehicle(THREE, { type: 'truck', color: 0x2e7d32, detail: 'low' });
    textureLoads.length = 0;
    assert.equal(loadVehicleAtlas(THREE), true);
    assert.equal(loadVehicleAtlas(THREE), false); // already in flight
    cancelVehicleAtlasLoad();
    const stale = fakeTex();
    textureLoads.at(-1).onLoad(stale); // arrives after cancel
    assert.equal(stale.disposed, 1);
    assert.ok(meshes(bus).every(m => m.material.map !== stale));

    assert.equal(loadVehicleAtlas(THREE), true); // waiters survived cancel
    const tex = fakeTex();
    textureLoads.at(-1).onLoad(tex);
    const mapped = meshes(bus).filter(m => m.material.map === tex);
    assert.ok(mapped.length >= 3, `mapped ${mapped.length}`);

    disposeVehicleAtlas();
    assert.equal(tex.disposed, 1);
    assert.ok(meshes(bus).every(m => m.material.map !== tex));
    const dark = mapped.find(m => m.material.roughness === 0.85);
    assert.ok(dark, 'dark group was mapped');
    assert.ok(Math.abs(dark.material.color.r - 0x2b / 255) < 1e-9,
      'flat colour restored, not atlas white');

    assert.equal(loadVehicleAtlas(THREE), true); // re-queued waiters reload
    const tex2 = fakeTex();
    textureLoads.at(-1).onLoad(tex2);
    assert.ok(meshes(bus).some(m => m.material.map === tex2));
    disposeVehicleAtlas();
    bus.userData.dispose();
  } finally {
    delete globalThis.document;
  }
});
