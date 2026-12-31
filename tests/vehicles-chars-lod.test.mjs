// Run: node tests/vehicles-chars-lod.test.mjs (from repo root)
// r131 slice: vehicle/person near-far LOD tiers, motorcycle rider
// always visible, new grips, carry walk, new procedural sfx.
// Draw counts are visible-mesh proxies on a THREE stub; triangle
// counts are exact row/geometry arithmetic. Audio is measured on
// a fake AudioContext (nodes created), NOT human listening.
import assert from "node:assert";
import { buildTrafficVehicle, _PARTS_FOR_TEST }
  from "../src/vehicles/traffic_bodies.mjs";
import { buildPersonGeometry, makePerson, makeBoneRig, poseWalk }
  from "../src/characters/person.mjs";
import { GRIP_POSES, poseFor, blendGrip } from "../src/ui/touha/grips.mjs";
import { createAudioEngine } from "../src/ui/touha/audio-engine.mjs";

let pass = 0;
const check = (name, cond) => { assert.ok(cond, name); pass++;
  console.log("ok", name); };

class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; } }
class Obj { constructor() { this.children = []; this.parent = null;
    this.position = new V3(); this.scale = { set() {}, setScalar() {} };
    this.rotation = { x: 0, y: 0, z: 0,
      copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; },
      set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.userData = {}; }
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
const THREE = { Group: Obj,
  Mesh: class extends Obj { constructor(g, m) { super();
    this.geometry = g; this.material = m; } },
  SkinnedMesh: class extends Obj { constructor(g, m) { super();
    this.geometry = g; this.material = m; } },
  Bone: class extends Obj {},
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

const visibleMeshes = root => { const out = [];
  (function walk(o) { if (o.geometry && o.visible !== false) out.push(o);
    o.children.forEach(walk); })(root); return out; };
const rowTris = r => r[1] === 0 ? 12 : Math.max(5, Math.round(r[8])) * 4;
const sumTris = rows => rows.reduce((n, r) => n + rowTris(r), 0);

/* ---- far LOD tier per traffic type (draws before -> far) ---- */
for (const [type, midDraws, farDraws, midDist] of
    [["microbus", 14, 10, 30], ["truck", 13, 10, 30],
     ["motorcycle", 10, 7, 35], ["car", 13, 10, 30], ["taxi", 13, 10, 30]]) { // mid +1 غماز، far بلا تغيير (trim/proxy يخفيانه)
  const v = buildTrafficVehicle(THREE, { type, detail: "low", color: 0x1565c0 });
  v.userData.setNearDetail(midDist); // mid: near off, far off
  const mid = visibleMeshes(v).length;
  check(`${type} mid draws ${mid} <= ${midDraws}`, mid <= midDraws);
  v.userData.setNearDetail(60); // far tier
  const far = visibleMeshes(v).length;
  check(`${type} far draws ${far} <= ${farDraws} (was ${mid})`,
    far <= farDraws && far <= mid && v.userData.farDetailOn === true);
  v.userData.setNearDetail(48); // hysteresis: still far above 38
  check(`${type} far hysteresis holds at 48m`, v.userData.farDetailOn === true);
  v.userData.setNearDetail(midDist);
  check(`${type} far clears at mid, draws back to ${mid}`,
    v.userData.farDetailOn === false && visibleMeshes(v).length === mid);
  v.userData.setNearDetail(true); // close camera forces near, no far
  check(`${type} boolean near clears far`, v.userData.farDetailOn === false
    && v.userData.nearDetailOn === true);
  v.userData.dispose?.();
}

/* ---- motorcycle rider always visible (was gone past 38 m) ---- */
{
  const rider = sumTris(_PARTS_FOR_TEST.riderParts());
  const detail = sumTris(_PARTS_FOR_TEST.motorcycleDetailParts());
  console.log("rider tris", rider, "moto near-detail tris", detail);
  check("rider merged in body, near mesh is detail only",
    rider >= 340 && rider <= 460 && detail > 500);
  const v = buildTrafficVehicle(THREE, { type: "motorcycle", detail: "low" });
  v.userData.setNearDetail(45); // rider used to vanish here
  check("rider body mesh visible at 45m, detail hidden",
    v.userData.nearDetailOn === false
    && visibleMeshes(v).some(m => m.name === "dark"));
  v.userData.dispose?.();
}

/* ---- near interiors enriched, still one mesh each ---- */
{
  const micro = sumTris(_PARTS_FOR_TEST.microbusInteriorParts());
  const truck = sumTris(_PARTS_FOR_TEST.truckNearParts());
  const sedan = sumTris(_PARTS_FOR_TEST.sedanNearParts(false, 1));
  console.log("near tris microbus", micro, "truck", truck, "sedan", sedan);
  check("near interiors enriched within existing caps",
    micro > 1756 && truck > 500 && sedan > 900);
  const belted = _PARTS_FOR_TEST.seatedPerson({ x: 0, z: 0, seatY: 0.5,
    shirt: 0x33526b, driver: true });
  const plain = _PARTS_FOR_TEST.seatedPerson({ x: 0, z: 0, seatY: 0.5,
    shirt: 0x33526b });
  check("driver seatbelt adds exactly one box",
    belted.length === plain.length + 1);
}

/* ---- person far tier + distance swap ---- */
{
  const low = buildPersonGeometry({ detail: "low" }).triangles;
  const far = buildPersonGeometry({ detail: "far" }).triangles;
  const high = buildPersonGeometry({}).triangles;
  console.log("person tris high", high, "low", low, "far", far);
  check("person far < low < high, far saves >=18%",
    far < low && low < high && far <= low * 0.82);
  const p = makePerson(THREE, { detail: "low", farLod: true, phone: false,
    texture: false });
  check("walker starts low", p.userData.triangles === low
    && p.userData.farDetailOn === false);
  p.userData.setDetailDistance(30);
  check("walker far past 26m", p.userData.farDetailOn === true
    && p.userData.triangles === far);
  p.userData.setDetailDistance(23); // hysteresis above 20
  check("walker far hysteresis at 23m", p.userData.farDetailOn === true);
  p.userData.setDetailDistance(10);
  check("walker back to low at 10m", p.userData.farDetailOn === false
    && p.userData.triangles === low);
  const q = makePerson(THREE, { detail: "low", phone: false, texture: false });
  check("no farLod opt-in = no swap", q.userData.setDetailDistance(99) === false
    && q.userData.triangles === low);
}

/* ---- carry walk + new grips ---- */
{
  const rig = () => ({ userData: { bones: makeBoneRig(), baseHipsY: 0.94 } });
  const plain = rig(); poseWalk(plain, 1.2, 1);
  const bag = rig(); poseWalk(bag, 1.2, 1, { carry: "bag" });
  const phone = rig(); poseWalk(phone, 1.2, 1, { carry: "phone" });
  check("carry bag damps right swing, left compensates",
    Math.abs(bag.userData.bones.upperArmR.rotation.x)
      < Math.abs(plain.userData.bones.upperArmR.rotation.x)
    && Math.abs(bag.userData.bones.upperArmL.rotation.x)
      > Math.abs(plain.userData.bones.upperArmL.rotation.x));
  check("carry phone bends right elbow up",
    phone.userData.bones.forearmR.rotation.x < -0.9);
  const bad = rig(); poseWalk(bad, 1.2, 1, { carry: "piano" });
  check("unknown carry = plain walk",
    bad.userData.bones.upperArmR.rotation.x
      === plain.userData.bones.upperArmR.rotation.x);
  check("motorcycle/strap grips exist and scale",
    GRIP_POSES.motorcycle.index > 0.8 && GRIP_POSES.strap.pinky > 0.8
    && poseFor("strap", { strapWidth: 0.05 }).index < GRIP_POSES.strap.index
    && poseFor("motorcycle", { gripDiameter: 0.06 }).index
      < GRIP_POSES.motorcycle.index
    && Number.isFinite(blendGrip("steering", "motorcycle", 0.5).index));
}

/* ---- new procedural sfx on fake AudioContext (not listening) ---- */
{
  const made = { oscs: 0, buffers: 0 };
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
    createDynamicsCompressor() { return { ...node(), threshold: param(),
      ratio: param() }; }
    createStereoPanner() { return { ...node(), pan: param() }; }
    addEventListener() {} resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  }
  globalThis.AudioContext = FakeAC;
  const eng = createAudioEngine({ maxVoices: 12 });
  check("audio unlock (fake ctx)", eng.unlock() === true);
  for (const name of ["slidingDoor", "reverseBeep", "handbrake",
      "gearGrind", "passBy"]) {
    const before = made.oscs + made.buffers;
    check(`sfx ${name} creates nodes`, eng.sfx(name) === true
      && made.oscs + made.buffers > before);
    check(`sfx ${name} cooldown blocks stacking`, eng.sfx(name) === false);
  }
  check("unknown sfx still rejected", eng.sfx("nope") === false);
  eng.close();
  delete globalThis.AudioContext;
}

console.log(`\nvehicles-chars-lod: ${pass} pass, 0 fail`);
