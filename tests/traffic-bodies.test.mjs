// Run: node tests/traffic-bodies.test.mjs  (from repo root)
// Traffic bodies by type (Tamer, seq432/466/484): microbus/truck/
// motorcycle at real dimensions, sedan fallback, AI WebP atlas present.
import { readFileSync, statSync } from "node:fs";
import {
  TRAFFIC_BODY_SPECS, trafficBodySpec, normalizeTrafficType,
  buildTrafficVehicle, loadVehicleAtlas, cancelVehicleAtlasLoad,
  _PARTS_FOR_TEST,
} from "../src/vehicles/traffic_bodies.mjs";
const { PART_BUILDERS, WHEELS } = _PARTS_FOR_TEST;
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

// Specs match Tamara's traffic types (lengths) and collision extents.
check("spec lengths", TRAFFIC_BODY_SPECS.car.length === 4.6 &&
  TRAFFIC_BODY_SPECS.microbus.length === 5.4 &&
  TRAFFIC_BODY_SPECS.truck.length === 6.5 &&
  TRAFFIC_BODY_SPECS.motorcycle.length === 2.1);
check("sedan collision extents unchanged (legacy)",
  TRAFFIC_BODY_SPECS.car.halfLen === 2.35 && TRAFFIC_BODY_SPECS.car.halfWidth === 0.95 &&
  TRAFFIC_BODY_SPECS.taxi.halfLen === 2.35);
check("bigger bodies collide bigger, motorcycle smaller",
  TRAFFIC_BODY_SPECS.truck.halfLen > TRAFFIC_BODY_SPECS.microbus.halfLen &&
  TRAFFIC_BODY_SPECS.microbus.halfLen > TRAFFIC_BODY_SPECS.car.halfLen &&
  TRAFFIC_BODY_SPECS.motorcycle.halfWidth < 0.5);
check("unknown type falls back to car",
  normalizeTrafficType("hovercraft") === "car" &&
  normalizeTrafficType(undefined) === "car" &&
  normalizeTrafficType("__proto__") === "car" &&
  trafficBodySpec(null) === TRAFFIC_BODY_SPECS.car);

// Part bounds per type stay inside the spec (mirrors may exceed width).
function rot([x, y, z], rx, ry, rz) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  let p = [x, y * cx - z * sx, y * sx + z * cx];
  p = [p[0] * cy + p[2] * sy, p[1], -p[0] * sy + p[2] * cy];
  return [p[0] * cz - p[1] * sz, p[0] * sz + p[1] * cz, p[2]];
}
function bounds(rows) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const r of rows) {
    const c = [r[2], r[3], r[4]];
    const half = r[1] === 0 ? [r[5] / 2, r[6] / 2, r[7] / 2] : [r[5], r[7] / 2, r[5]];
    const ang = r[1] === 0 ? r.slice(8, 11) : r.slice(9, 12);
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
      const p = rot([i * half[0], j * half[1], k * half[2]], ...ang);
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a], c[a] + p[a]);
        hi[a] = Math.max(hi[a], c[a] + p[a]);
      }
    }
  }
  return { lo, hi };
}
for (const type of ["microbus", "truck", "motorcycle"]) {
  const spec = TRAFFIC_BODY_SPECS[type];
  const { lo, hi } = bounds(PART_BUILDERS[type]());
  console.log(type, "bounds x", lo[0].toFixed(2), hi[0].toFixed(2),
    "y", lo[1].toFixed(2), hi[1].toFixed(2), "z", lo[2].toFixed(2), hi[2].toFixed(2));
  // Visual body must stay inside the collision box (halfLen), not
  // merely near it: proud trim used to poke 6cm past the truck nose.
  check(`${type} body inside halfLen`, lo[2] >= -spec.halfLen - 0.01 &&
    hi[2] <= spec.halfLen + 0.01);
  check(`${type} height within spec+0.1`, hi[1] <= spec.height + 0.1);
  check(`${type} nothing below ground`, lo[1] > -0.02);
  check(`${type} wheels`, WHEELS[type].length === (type === "motorcycle" ? 2 : 4));
}

// Build with a minimal THREE stub: userData contract + draw-call proxy.
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; } }
class Obj { constructor() { this.children = []; this.parent = null; this.position = new V3();
    this.rotation = { x: 0, y: 0, z: 0, copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; } }; }
  add(...cs) { for (const c of cs) { c.parent = this; this.children.push(c); } } }
class Geo { constructor() { const a = { count: 3, getX: () => 0, getY: () => 0, getZ: () => 0 };
    this.attributes = { position: a, normal: a, uv: a }; this.index = { count: 3, getX: i => i }; }
  applyMatrix4() {} setAttribute() {} setIndex() {}
  dispose() { this.disposed = (this.disposed || 0) + 1; } }
class Mat { constructor(o) { Object.assign(this, o); this.color = { hex: o?.color,
  setHex(h) { this.hex = h; } }; }
  dispose() { this.disposed = (this.disposed || 0) + 1; } }
const THREE = { Group: Obj,
  Mesh: class extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } },
  BoxGeometry: Geo, CylinderGeometry: Geo, PlaneGeometry: Geo, BufferGeometry: Geo,
  Float32BufferAttribute: class {}, MeshStandardMaterial: Mat, MeshBasicMaterial: Mat,
  MeshPhysicalMaterial: Mat, Color: class { setHex() { this.r = this.g = this.b = 0; } },
  Euler: class { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } },
  Matrix4: class { makeRotationFromEuler() { return this; } setPosition() { return this; } } };

for (const type of ["microbus", "truck", "motorcycle"]) {
  const v = buildTrafficVehicle(THREE, { type, detail: "low" });
  const u = v.userData;
  check(`${type} userData`, u.type === type && u.spec === TRAFFIC_BODY_SPECS[type] &&
    !!u.headMat && !!u.tailMat && u.headMat !== u.tailMat);
  check(`${type} wheels/frontPivots`, u.wheels.length === WHEELS[type].length &&
    u.frontPivots.length === (type === "motorcycle" ? 1 : 2));
  const meshes = [];
  (function walk(o) { if (o.geometry) meshes.push(o); o.children.forEach(walk); })(v);
  const visible = meshes.filter(m => m.visible !== false);
  console.log(type, "meshes", meshes.length, "visible far", visible.length);
  // Bucket-merged body + one mesh per wheel: microbus 11, truck 10,
  // moto 8. Near-detail, far proxy and damage overlay hidden here.
  check(`${type} draw-call proxy <= 13`, visible.length <= 13); // r146 microbus +1 sliding door، و+1 غماز وامض لكل نوع
  check(`${type} shadow casters are silhouette only`,
    meshes.filter(m => m.castShadow).length <= 5);
  check(`${type} no material arrays`, meshes.every(m => !Array.isArray(m.material)));
}
// dispose(): per-vehicle head/tail materials freed exactly once and
// unregistered from the atlas registries; shared cached geometry and
// materials survive for the rest of the fleet; second call is a no-op.
{
  const before = _PARTS_FOR_TEST.atlasRegistrySize();
  const v = buildTrafficVehicle(THREE, { type: "microbus", detail: "low" });
  check("build registers head/tail with atlas",
    _PARTS_FOR_TEST.atlasRegistrySize() > before);
  const meshes = [];
  (function walk(o) { if (o.geometry) meshes.push(o); o.children.forEach(walk); })(v);
  const sharedMats = [...new Set(meshes.map(m => m.material))]
    .filter(m => ![v.userData.headMat, v.userData.tailMat, v.userData.glassMat, v.userData.indMat].includes(m));
  const first = v.userData.dispose();
  check("dispose frees head/tail/glass/ind once",
    v.userData.headMat.disposed === 1 && v.userData.tailMat.disposed === 1 &&
    v.userData.glassMat.disposed === 1 && v.userData.indMat.disposed === 1 &&
    first.materials === 4);
  check("dispose preserves shared geometry/materials",
    meshes.filter(m => m !== v.userData.nearDetail && m !== v.userData.damageOverlay)
      .every(m => !m.geometry.disposed) &&
    sharedMats.every(m => !m.disposed));
  check("dispose unregisters from atlas registries",
    _PARTS_FOR_TEST.atlasRegistrySize() === before);
  const second = v.userData.dispose();
  check("dispose idempotent", second.materials === 0 &&
    v.userData.headMat.disposed === 1);
}
// A synchronous throw from TextureLoader must not wedge the loader:
// the next call can still start a load.
{
  globalThis.document = {};
  const throwing = { TextureLoader: class { load() { throw new Error("boom"); } } };
  check("atlas sync throw returns false, no wedge",
    loadVehicleAtlas(throwing) === false);
  let started = false;
  const working = { TextureLoader: class { load() { started = true; } },
    SRGBColorSpace: "srgb" };
  check("atlas load retries after sync throw",
    loadVehicleAtlas(working) === true && started);
  cancelVehicleAtlasLoad();
  delete globalThis.document;
}
const fallback = buildTrafficVehicle(THREE, { type: "hovercraft", detail: "low" });
check("unknown builds sedan", fallback.userData.type === "car" &&
  fallback.userData.wheels.length === 4);
const taxi = buildTrafficVehicle(THREE, { type: "taxi", detail: "low" });
check("taxi builds sedan body", taxi.userData.type === "taxi" &&
  taxi.userData.wheels.length === 4);

// AI WebP atlas: present, right dims, phone-sized.
const atlasPath = new URL("../assets/textures/vehicle-atlas.webp", import.meta.url);
const b = readFileSync(atlasPath);
check("atlas is webp", b.toString("ascii", 0, 4) === "RIFF" &&
  b.toString("ascii", 8, 12) === "WEBP");
const kind = b.toString("ascii", 12, 16);
const dims = kind === "VP8X" ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
  : kind === "VP8 " ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  : [1 + (b.readUInt32LE(21) & 0x3fff), 1 + ((b.readUInt32LE(21) >> 14) & 0x3fff)];
check("atlas dims 1024x512", dims[0] === 1024 && dims[1] === 512);
check("atlas under 256KiB", statSync(atlasPath).size < 256 * 1024);
const src = readFileSync(new URL("../src/vehicles/traffic_bodies.mjs", import.meta.url), "utf8");
check("atlas wired lazy with flat fallback",
  src.includes("vehicle-atlas.webp") && src.includes("loadVehicleAtlas") &&
  src.includes("SRGBColorSpace"));

// data/vehicles.json dimensions are the implemented bodies
// (audit C): length/width/height/wheelbase per class.
{
  const data = JSON.parse(readFileSync(
    new URL("../data/vehicles.json", import.meta.url), "utf8"));
  const map = { taxi_sedan: "car", microbus: "microbus",
    truck: "truck", delivery_motorbike: "motorcycle" };
  for (const [cls, type] of Object.entries(map)) {
    const b = data.classes[cls].body, spec = TRAFFIC_BODY_SPECS[type];
    check(`vehicles.json ${cls} dims = implemented`,
      b.length_m === spec.length && b.width_m === spec.width
      && b.height_m === spec.height);
    if (WHEELS[type]) {
      const zs = WHEELS[type].map(w => w[1]);
      check(`vehicles.json ${cls} wheelbase = implemented`,
        Math.abs(b.wheelbase_m - (Math.max(...zs) - Math.min(...zs))) < 1e-9);
    }
  }
}


// r146 sliding door: separate animated mesh, slides +Z along rail,
// far LOD keeps the panel, other types have no door.
{
  const { microbusDoorParts } = _PARTS_FOR_TEST;
  check("door parts exist", microbusDoorParts(0x1763a6).length >= 5);
  const bus = buildTrafficVehicle(THREE, { type: "microbus", detail: "low" });
  check("microbus has sliding door mesh",
    !!bus.userData.slidingDoor && bus.userData.slidingDoorOpen === 0);
  bus.userData.setSlidingDoor(1);
  check("door slides back along rail",
    bus.userData.slidingDoor.position.z > 1 && bus.userData.slidingDoorOpen === 1);
  bus.userData.setSlidingDoor(0);
  check("door closes flush", bus.userData.slidingDoor.position.z === 0);
  const bike = buildTrafficVehicle(THREE, { type: "motorcycle", detail: "low" });
  check("motorcycle has no sliding door", !bike.userData.slidingDoor);
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
