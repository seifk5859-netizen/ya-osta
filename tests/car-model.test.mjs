// Run: node tests/car-model.test.mjs  (from repo root)
import { CABIN_SPEC, CAR_SPEC, PART_COUNTS, REAR_BENCH, REAR_DOOR_SPEC, WHEEL_WELL_SPEC, WELL_TRIS, _PARTS_FOR_TEST, buildCar, cabinBlockerRows, partsForDetail, rearDoorRows, STEERING_WHEEL_SIGN, GEAR_KNOB, GEAR_GATE, gearKnobPos, rowTriangles, LOFT_TRIS } from "../src/vehicles/car_model.mjs";
const { PARTS, WHEEL_PARTS, WHEEL_STATIC_PARTS, STEERING_PARTS, STEERING_MOUNT, MATERIALS } = _PARTS_FOR_TEST;
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

check("part counts", PART_COUNTS.static > 1200 && PART_COUNTS.wheel > 100 &&
  PART_COUNTS.steering === 30 && PART_COUNTS.wheelStatic === 4);
check("buildCar exported", typeof buildCar === "function");
check("spec dims", CAR_SPEC.lengthM === 4.6 && CAR_SPEC.widthM === 1.8 && CAR_SPEC.heightM === 1.45);

const all = [...PARTS, ...WHEEL_PARTS, ...STEERING_PARTS];
check("materials valid", all.every(r => MATERIALS[r[0]]));
check("angles are radians", all.every(r => r.slice(-3).every(a => Math.abs(a) <= Math.PI * 2 + 0.01)));
check("sizes positive", all.every(r => r[1] === 0
  ? r[6] > 0 && r[7] > 0 && r[8] > 0
  : r[6] > 0 && r[7] > 0 && r[8] > 0 && r[9] >= 5));

// Approx bounds of static parts (box corners / cylinder radius, rotated).
function rot([x, y, z], rx, ry, rz) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  let p = [x, y * cx - z * sx, y * sx + z * cx];
  p = [p[0] * cy + p[2] * sy, p[1], -p[0] * sy + p[2] * cy];
  return [p[0] * cz - p[1] * sz, p[0] * sz + p[1] * cz, p[2]];
}
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
for (const r of PARTS) {
  const c = [r[3], r[4], r[5]];
  const half = r[1] === 0 ? [r[6] / 2, r[7] / 2, r[8] / 2] : [Math.max(r[6], r[7]), r[8] / 2, Math.max(r[6], r[7])];
  const ang = r[1] === 0 ? r.slice(9, 12) : r.slice(10, 13);
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
    const p = rot([i * half[0], j * half[1], k * half[2]], ...ang);
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c[a] + p[a]); hi[a] = Math.max(hi[a], c[a] + p[a]); }
  }
}
console.log("bounds x", lo[0].toFixed(2), hi[0].toFixed(2), "y", lo[1].toFixed(2), hi[1].toFixed(2), "z", lo[2].toFixed(2), hi[2].toFixed(2));
check("length ~4.6m (+plates)", hi[2] - lo[2] > 4.55 && hi[2] - lo[2] < 4.85);
check("width ~1.8m (+mirrors)", hi[0] - lo[0] > 1.8 && hi[0] - lo[0] < 2.15);
check("taxi sign 1.77, antenna tip ~2.02", hi[1] > 1.95 && hi[1] < 2.1);
check("nothing below ground", lo[1] > -0.02);
check("interior present", PARTS.some(r => r[2] === 1) && PARTS.filter(r => r[2] === 1).length > 500);
check("taxi kit present", PARTS.filter(r => r[2] === 2).length > 50);
check("glass present", PARTS.some(r => MATERIALS[r[0]] === "glass"));

// Low detail (traffic): small trim culled, lights/plates/glass kept.
const tris = (rows) => rows.reduce((n, r) => n + rowTriangles(r), 0);
const low = partsForDetail("low"), ext = PARTS.filter(r => r[2] === 0);
console.log("low tris", tris(low), "exterior tris", tris(ext));
check("low detail culls >=25% tris", tris(low) < tris(ext) * 0.75);
check("low keeps lights/plates/glass", ["headLens", "redLens", "amberLens", "whitePlate", "glass"]
  .every(name => low.filter(r => MATERIALS[r[0]] === name).length ===
                 ext.filter(r => MATERIALS[r[0]] === name).length));
check("low has no interior/taxi kit", low.every(r => r[2] === 0));
// Traffic taxi reads as a taxi from far: roof sign + plate faces
// survive Low (merged, +0 draws), interior rows never do.
const lowTaxi = partsForDetail("low", true);
check("low taxi keeps roof sign", lowTaxi.some(r => r[2] === 2 && r[4] > 1.55));
check("low taxi keeps plate faces", lowTaxi.some(r => r[2] === 2 &&
  MATERIALS[r[0]] === "whitePlate" && Math.abs(r[5]) > 2.2));
check("low taxi has no interior rows", lowTaxi.every(r => r[2] !== 1));
// r131: ALL low cylinders capped by radius (small <=10, any <=16)
check("low cylinders capped by radius",
  lowTaxi.every(r => r[1] !== 1 || r[9] <= 16) &&
  lowTaxi.every(r => r[1] !== 1 || Math.max(r[6], r[7]) >= 0.08 || r[9] <= 10));
{ const tris = rows => rows.reduce((n, r) => n + rowTriangles(r), 0);
  console.log("low sedan body tris", tris(partsForDetail("low", false)),
    "low taxi body tris", tris(lowTaxi));
  check("low sedan body <= 7500 tris (r189 lofts exact)", tris(partsForDetail("low", false)) <= 7500);
  check("low taxi body <= 8150 tris (r189 lofts exact)", tris(lowTaxi) <= 8150); }
check("high taxi includes kit, non-taxi excludes it",
  partsForDetail("high", true).length > partsForDetail("high", false).length);

// buildCar with a minimal THREE stub: front calipers must hang on the
// steer pivots (turn with steering, never spin), rear on the car body.
class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}
  set(x,y,z){this.x=x;this.y=y;this.z=z;} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;} }
class Obj { constructor(){this.children=[];this.parent=null;this.position=new V3();
    this.rotation={x:0,y:0,z:0,copy(r){this.x=r.x;this.y=r.y;this.z=r.z;}};}
  add(c){c.parent=this;this.children.push(c);} }
class Geo { constructor(){const a={count:3,getX:()=>0,getY:()=>0,getZ:()=>0};
    this.attributes={position:a,normal:a};this.index={count:3,getX:i=>i};}
  applyMatrix4(){} setAttribute(){} setIndex(){} dispose(){} }
class Mat { constructor(o){Object.assign(this,o);} }
const THREE = { Group: Obj, Mesh: class extends Obj { constructor(g,m){super();this.geometry=g;this.material=m;} },
  BoxGeometry: Geo, CylinderGeometry: Geo, PlaneGeometry: Geo, BufferGeometry: Geo,
  Float32BufferAttribute: class {}, MeshStandardMaterial: Mat, MeshBasicMaterial: Mat,
  MeshPhysicalMaterial: Mat, Color: class { setHex(){this.r=this.g=this.b=0;} },
  Euler: class { constructor(x,y,z){this.x=x;this.y=y;this.z=z;} },
  Matrix4: class { makeRotationFromEuler(){return this;} setPosition(){return this;} } };
const car = buildCar(THREE, { taxi: true, detail: "high" });
const u = car.userData;
check("4 wheels, 2 front pivots, 4 calipers", u.wheels.length === 4 && u.frontPivots.length === 2 && u.calipers.length === 4);
check("front calipers on steer pivots", u.calipers[0].parent === u.frontPivots[0] && u.calipers[1].parent === u.frontPivots[1]);
check("rear calipers on body", u.calipers[2].parent === car && u.calipers[3].parent === car);
check("calipers never in spin groups", u.calipers.every(c => !u.wheels.includes(c.parent)));
check("steering wheel present", !!u.steeringWheel);
{ // r170: rim rows peak at 0.19 + half tube 0.016, mount scale 0.9
  const outerD = 2 * (Math.max(...STEERING_PARTS.slice(0, 20)
    .map(r => Math.hypot(r[3], r[4]))) + 0.016) * STEERING_MOUNT.scale;
  console.log("steering outer diameter m", outerD.toFixed(3));
  check("steering diameter sedan-real 0.36-0.38m", outerD > 0.36 && outerD < 0.38); }
const traffic = buildCar(THREE, { detail: "low" });
check("low car: no steering/caliper, wheels still 4",
  traffic.userData.steeringWheel === null && traffic.userData.calipers.length === 0 && traffic.userData.wheels.length === 4);
const lowMeshes = [];
(function walk(o) { if (o.geometry) lowMeshes.push(o); o.children.forEach(walk); })(traffic);
const lowVisible = lowMeshes.filter(m => m.visible !== false);
console.log("low sedan meshes", lowMeshes.length, "visible clean", lowVisible.length,
  "casters", lowMeshes.filter(m => m.castShadow).length);
check("low car: bucket-merged body/glass/head/tail/ind + one mesh per wheel, draw proxy <= 9", lowVisible.length <= 9); // +1 غماز وامض بجهة اللفة
check("low car: shadow casters are silhouette only",
  lowMeshes.filter(m => m.castShadow).length <= 3);

// Roof sign: textured faces outside the lens boxes, pointing outward.
const SENTINEL = { sentinel: true };
const signed = buildCar(THREE, { taxi: true, detail: "high", signTexture: SENTINEL });
const faces = signed.children.filter(m => m.material?.map === SENTINEL)
  .sort((a, b) => a.position.z - b.position.z);
const signLenses = PARTS.filter(r => r[2] === 2 && MATERIALS[r[0]] === "headLens" && r[4] === 1.615)
  .sort((a, b) => a[5] - b[5]);
check("roof sign: exactly 2 textured faces", faces.length === 2 && signLenses.length === 2);
check("roof sign faces outside lens boxes",
  faces[0].position.z < signLenses[0][5] - signLenses[0][8] / 2 - 0.001 &&
  faces[1].position.z > signLenses[1][5] + signLenses[1][8] / 2 + 0.001);
check("roof sign faces point outward",
  Math.abs(faces[0].rotation.y - Math.PI) < 1e-6 && faces[1].rotation.y === 0);

// Taxi plates carry glyphs on their outer face, inside the plate bounds.
const plateGlyphs = (s) => {
  const plate = PARTS.find(r => r[2] === 2 && MATERIALS[r[0]] === "whitePlate" && Math.sign(r[5]) === s);
  return PARTS.filter(r => r[2] === 2 && r[1] === 0 && MATERIALS[r[0]] === "blackPlastic" &&
    s * (r[5] - plate[5]) > plate[8] / 2 &&
    Math.abs(r[3]) + r[6] / 2 <= plate[6] / 2 &&
    Math.abs(r[4] - plate[4]) + r[7] / 2 <= plate[7] / 2);
};
check("taxi front plate has glyphs", plateGlyphs(-1).length >= 12 &&
  new Set(plateGlyphs(-1).map(r => r[3].toFixed(3))).size >= 6);
check("taxi rear plate has glyphs", plateGlyphs(1).length >= 12 &&
  new Set(plateGlyphs(1).map(r => r[3].toFixed(3))).size >= 6);

// Track: outer tyre face proud of the flank, inside the arch lip (0.92).
check("trackHalfM 0.80, tyre face inside arch",
  CAR_SPEC.trackHalfM === 0.80 && CAR_SPEC.trackHalfM + 0.11 < 0.92 &&
  CAR_SPEC.trackHalfM + 0.11 > CAR_SPEC.widthM / 2);
check("all 4 wheel pivots at ±trackHalfM",
  u.wheels.map(w => w.parent.position).every(p =>
    Math.abs(Math.abs(p.x) - CAR_SPEC.trackHalfM) < 1e-9 &&
    p.y === CAR_SPEC.wheelRadiusM && Math.abs(p.z) === 1.35));

// Rear doors on hinges (audit C): rows split out of the static
// merge at high detail, pivot at the front edge, opening swings
// the rear edge outward; traffic (low) has no pivots.
{
  const high = partsForDetail("high", true);
  for (const side of [-1, 1]) {
    const rows = rearDoorRows(high, side);
    check(`rear door rows side ${side}`, rows.length >= 28 && rows.length <= 40);
    check(`rear door span side ${side}`,
      rows.every(r => r[3] * side >= 0.74 && r[5] >= 0.3 && r[5] <= 0.98));
  }
  check("door pivots present high", !!u.rearDoors.left && !!u.rearDoors.right);
  check("door hinge at B-pillar line",
    u.rearDoors.right.position.z === REAR_DOOR_SPEC.hingeZ
    && u.rearDoors.right.position.x === REAR_DOOR_SPEC.hingeX
    && u.rearDoors.left.position.x === -REAR_DOOR_SPEC.hingeX);
  u.setRearDoor(1, 1); u.setRearDoor(-1, 1);
  check("doors open outward",
    u.rearDoors.right.rotation.y > 0.9 && u.rearDoors.left.rotation.y < -0.9);
  u.setRearDoor(1, 0); u.setRearDoor(-1, NaN);
  check("doors close / corrupt input closes",
    u.rearDoors.right.rotation.y === 0 && u.rearDoors.left.rotation.y === 0);
  check("low car: no door pivots",
    traffic.userData.rearDoors.left === null && traffic.userData.rearDoors.right === null);
  // Lowered bench: cushion rows (seatFabric, z~1.03) top at REAR_BENCH.
  const cushion = PARTS.filter(r => MATERIALS[r[0]] === "seatFabric"
    && Math.abs(r[5] - 1.03) < 0.01 && r[7] > 0.1);
  const top = Math.max(...cushion.map(r => r[4] + r[7] / 2));
  check("bench cushion top lowered", Math.abs(top - REAR_BENCH.cushionTopY) < 0.02);
}

// Cabin cutaway: roof/A-pillar/mirrors/amber diamond/sign hide in
// cockpit view only; steering + gauges never match; exterior and
// traffic cars are untouched (same meshes, no extra draw calls).
{
  const high = partsForDetail("high", true);
  const blockers = cabinBlockerRows(high);
  const has = (pred) => blockers.some(pred);
  check("cabin blockers: roof panel", has(r => r[3] === 0 && r[4] > 1.43 && Math.abs(r[5] - 0.44) < 0.01));
  check("cabin blockers: A-pillar", has(r => Math.abs(r[3]) > 0.75 && r[4] > 1.15 && r[4] < 1.25 && r[5] < -0.55));
  check("cabin blockers: interior mirror", has(r => r[3] === 0 && Math.abs(r[4] - 1.32) < 0.01 && r[5] < -0.35));
  check("cabin blockers: amber diamond", has(r => MATERIALS[r[0]] === "amberLens" && r[3] === 0 && r[5] === -0.42));
  check("cabin blockers: roof sign", has(r => r[2] === 2 && r[4] > 1.6));
  check("cabin blockers: no gauge/dashboard rows",
    blockers.every(r => !(r[3] > -0.65 && r[3] < -0.1 && r[4] > 0.75 && r[4] < 1.15 && r[5] > -0.75 && r[5] < -0.5)));
  check("cabin blockers: no rear-door rows",
    blockers.every(r => !rearDoorRows(high, -1).includes(r) && !rearDoorRows(high, 1).includes(r)));
  const cut = buildCar(THREE, { taxi: true, detail: "high", signTexture: SENTINEL, cabinCutaway: true });
  const cu = cut.userData;
  check("cabin cutaway counts", cu.cabinBlockers.rows === blockers.length
    && cu.cabinBlockers.triangles > 1200 && cu.cabinBlockers.triangles < 2200);
  check("cabin cutaway group tris sum", Object.values(cu.cabinBlockers.trianglesByGroup)
    .reduce((n, v) => n + v, 0) === cu.cabinBlockers.triangles);
  const cutFaces = cut.children.filter(m => m.material?.map === SENTINEL);
  check("cabin view on: sign faces hidden, steering shown",
    cu.setCabinView(true) === true && cu.cabinView === true
    && cutFaces.every(m => m.visible === false) && cu.steeringWheel.visible !== false
    && cu.interiorMeshes.every(m => m.visible !== false));
  check("cabin view off: exterior restored",
    cu.setCabinView(false) === false && cu.cabinView === false
    && cutFaces.every(m => m.visible !== false));
  check("no cutaway: setCabinView is a no-op",
    u.setCabinView(true) === false && u.cabinBlockers.rows === 0
    && traffic.userData.setCabinView(true) === false);
}

// Cabin taper / one-of-everything interior (تامر seq874/891/893):
// tapered cabin, roof over the bench, single meter/cluster, door
// cards inside their doors, pedals above the floor.
{
  const mat = r => MATERIALS[r[0]];
  const sideGlass = PARTS.filter(r => mat(r) === "glass" && Math.abs(r[3]) > 0.6 && r[7] >= 0.35 && r[8] >= 0.65);
  const topX = r => Math.abs(r[3]) - Math.sin(Math.abs(r[11])) * r[7] / 2;
  const botX = r => Math.abs(r[3]) + Math.sin(Math.abs(r[11])) * r[7] / 2;
  const headers = PARTS.filter(r => mat(r) === "paint" && r[3] === 0 && r[4] > 1.40 && r[8] < 0.2 && r[6] > 1);
  const shield = PARTS.filter(r => mat(r) === "glass" && r[3] === 0 && r[5] < 0 && r[6] > 1.3)
    .sort((a, b) => a[4] - b[4]);
  check("cabin taper: headers 1.44m, one lofted windshield pane",
    headers.length === 2 && headers.every(r => r[6] <= CABIN_SPEC.headerWidthM)
    && shield.length === 1 && shield[0].loft === "shield" && shield[0][6] <= 1.46);
  check("cabin taper: 4 side panes, top |x|<=0.72, tumblehome>=0.07, base<=0.86",
    sideGlass.length === 4 && sideGlass.every(r => topX(r) <= 0.72
      && botX(r) - topX(r) >= 0.07 && botX(r) <= 0.86
      && Math.abs(r[3]) - r[6] / 2 >= 0.68));
  const rearGlass = PARTS.filter(r => mat(r) === "glass" && r[3] === 0 && r[5] > 0.5 && r[6] > 1.2);
  const headrests = PARTS.filter(r => r[2] === 1 && mat(r) === "seatFabric" && r[4] > 1.05 && r[5] > 1.1);
  check("roof over bench: one lofted rear pane, headrests inside its plane",
    rearGlass.length === 1 && rearGlass[0].loft === "rearGlass"
    && headrests.length >= 2 && headrests.every(r => r[5] < 1.42 + (1.2 - r[4]) * 1.05));
  check("headliner present", PARTS.filter(r => mat(r) === "interiorLight" && r[2] === 1
    && r[4] > 1.34 && r[4] < 1.43 && r[8] > 1.3).length >= 5);
  const glassZ = y => -0.6 + (y - 1.2) * Math.tan(0.8552);
  const meter = PARTS.filter(r => r[2] === 2 && r[3] > 0.03 && r[3] < 0.35 && r[4] > 1.0 && r[4] < 1.28 && r[5] > -0.9 && r[5] < -0.4);
  const inside = r => r[1] === 1 ? r[5] - glassZ(r[4]) - r[6]
    : Math.min(...[-1, 1].flatMap(i => [-1, 1].map(j => {
        const dy = i * r[7] / 2, dz = j * r[8] / 2, c = Math.cos(r[9]), s = Math.sin(r[9]);
        return (r[5] + dy * s + dz * c) - glassZ(r[4] + dy * c - dz * s); })));
  check("one meter, inside cabin >=10mm behind windshield",
    meter.length === 12 && meter.every(r => inside(r) >= 0.01)
    && PARTS.filter(r => r[2] === 2 && mat(r) === "glass" && r[6] >= 0.1 && r[5] < 0).length === 1);
  check("fareBar inside cabin", u.fareBar.position.z - glassZ(u.fareBar.position.y) >= 0.03);
  const rings = PARTS.filter(r => r[1] === 1 && r[2] === 1 && mat(r) === "chrome" && r[6] >= 0.05
    && r[3] > -0.65 && r[3] < -0.1 && r[4] > 0.8 && r[4] < 1.1 && r[5] > -0.75 && r[5] < -0.5);
  check("one cluster: exactly 2 dial rings, level pair", rings.length === 2
    && Math.abs(rings[0][4] - rings[1][4]) <= 0.01 && Math.abs(rings[0][5] - rings[1][5]) <= 0.02);
  const cards = PARTS.filter(r => r[2] === 1 && mat(r) === "interiorDark" && Math.abs(r[3]) > 0.8 && r[7] > 0.5 && r[8] > 0.7);
  const span = (r, lo, hi, len) => r[8] <= len && r[5] - r[8] / 2 >= lo && r[5] + r[8] / 2 <= hi;
  check("door cards inside doors (front/rear)",
    cards.length === 4
    && cards.filter(r => r[5] < 0.2).every(r => span(r, -0.88, -0.02, 0.86))
    && cards.filter(r => r[5] > 0.2).length === 2
    && cards.filter(r => r[5] > 0.2).every(r => span(r, 0.20, 0.98, 0.78)));
  const floor = PARTS.find(r => mat(r) === "interiorDark" && r[6] > 1.5 && r[7] < 0.06 && r[4] < 0.5);
  const floorTop = floor[4] + floor[7] / 2;
  const pads = PARTS.filter(r => mat(r) === "rubber" && r[2] === 1 && r[3] > -0.7 && r[3] < -0.15 && r[5] < -0.7 && r[7] >= 0.1);
  const padBot = r => r[4] - (r[7] / 2 * Math.cos(r[9]) + r[8] / 2 * Math.abs(Math.sin(r[9])));
  check("pedals above floor, centres floor+0.06..0.20",
    pads.length === 3 && pads.every(r => padBot(r) >= floorTop + 0.01
      && r[4] >= floorTop + 0.06 && r[4] <= floorTop + 0.20));
  check("mirrors total <=2.04m, sign caps seated",
    Math.max(...PARTS.map(r => Math.abs(r[3]) + (r[1] === 0 ? r[6] / 2 : r[6]))) <= 1.02 + 0.001
    || PARTS.filter(r => mat(r) === "amberLens" && r[2] === 2 && r[4] > 1.5)
      .every(r => Math.abs(r[3]) <= 0.30));
}
// r181: steering sign contract + gear gate + sculpt presence.
check("steering sign: left turn = +rotation.z", STEERING_WHEEL_SIGN === 1);
check("gear knob on console centre", GEAR_KNOB.x === 0 && GEAR_KNOB.y > 0.75);
check("gear gate slots distinct", new Set(Object.values(GEAR_GATE)
  .map(v => v.join(","))).size === 7);
check("gear knob pos follows gate",
  gearKnobPos(1).z < gearKnobPos(2).z && gearKnobPos(5).x > gearKnobPos(1).x
  && gearKnobPos(99).x === GEAR_KNOB.x);
check("sculpt rows present, door split untouched",
  PARTS.filter(r => r.sculpt).length > 100
  && rearDoorRows(PARTS, -1).every(r => !r.sculpt)
  && rearDoorRows(PARTS, 1).every(r => !r.sculpt));
check("no baked gear cone at old spot",
  !PARTS.some(r => r[1] === 1 && r[3] === 0 && Math.abs(r[4] - 0.735) < 0.01 && Math.abs(r[5] + 0.2) < 0.01));

// r189 body shell: one lofted panel per surface, rounded thick
// paint/seat rows in detailed meshes only, plain in Low/merged.
{
  const lofts = PARTS.filter(r => r.loft);
  check("loft panels: hood/trunk/roof/shield/rearGlass",
    lofts.length === 5 && ["hood", "trunk", "roof", "shield", "rearGlass"]
      .every(name => lofts.some(r => r.loft === name && LOFT_TRIS[name] === rowTriangles(r))));
  check("no hood/trunk/roof/glass slices left",
    !PARTS.some(r => MATERIALS[r[0]] === "paint" && r[7] === 0.05 && r[8] >= 0.36 && Math.abs(r[5]) > 0.65 && r[4] > 0.7)
    && !PARTS.some(r => MATERIALS[r[0]] === "glass" && r[3] === 0 && r[6] > 1.2 && !r.loft));
  const seat = PARTS.find(r => MATERIALS[r[0]] === "seatFabric" && Math.min(r[6], r[7], r[8]) >= 0.09);
  check("rounded seats detailed, plain merged",
    rowTriangles(seat, true) === 92 && rowTriangles(seat, false) === 12);
  const highTris = partsForDetail("high", true).reduce((n, r) => n + rowTriangles(r, true), 0);
  console.log("high taxi detailed tris", highTris);
  check("high taxi detailed tris <= 38000", highTris <= 38000);
}
// Wheel wells: one dark tub per wheel closing the see-through
// slot over the tyre; backing deep enough for full-lock steer
// sweep (inner corner |x|=0.551), shell radius clears every tyre
// point (<=0.348 m from axle centre), arc never below the road,
// kept in Low, never a door/cabin row, liner slices gone.
{
  const wells = PARTS.filter(r => r.well);
  check("wheel wells: 4 tubs, one per wheel",
    wells.length === 4 && [-1, 1].every(side => [-1.35, 1.35].every(axle =>
      wells.some(r => r.well.side === side && r.well.axle === axle
        && MATERIALS[r[0]] === "blackPlastic" && r[2] === 0))));
  check("wheel well backing clears full-lock tyre corner",
    WHEEL_WELL_SPEC.backingX < 0.551 && WHEEL_WELL_SPEC.radiusM > 0.348
    && WHEEL_WELL_SPEC.radiusM > CAR_SPEC.wheelRadiusM + 0.04);
  check("wheel well arc stays above road, lip at arch",
    CAR_SPEC.wheelRadiusM - WHEEL_WELL_SPEC.radiusM * Math.sin(WHEEL_WELL_SPEC.arcPadRad) > 0.1
    && WHEEL_WELL_SPEC.lipX > 0.8 && WHEEL_WELL_SPEC.lipX < 0.9);
  check("wheel wells kept in Low, exact tris",
    partsForDetail("low").filter(r => r.well).length === 4
    && wells.every(r => rowTriangles(r) === WELL_TRIS && WELL_TRIS === 36));
  check("wheel wells not door/cabin rows, liner slices gone",
    wells.every(r => !rearDoorRows(PARTS, -1).includes(r)
      && !rearDoorRows(PARTS, 1).includes(r)
      && !cabinBlockerRows(partsForDetail("high", true)).includes(r))
    && !PARTS.some(r => MATERIALS[r[0]] === "blackPlastic"
      && Math.abs(Math.abs(r[3]) - 0.83) < 0.001 && r[4] < 0.8));
}
// Shadow leak (Touha seq1869): interior cast + glass receive put a
// wide flickering black band over rear glass/trunk/plate in live
// play. Interior is inside the closed body (silhouette comes from
// paint/dark), and transparent glass must not receive shadow.
{
  const meshes = [];
  (function walk(o) { if (o.geometry) meshes.push(o); o.children.forEach(walk); })(car);
  const byGroup = (g) => meshes.filter(m => m.userData?.partGroup === g);
  check("interior meshes cast no shadow",
    byGroup("interior").length > 0 && byGroup("interior").every(m => !m.castShadow));
  check("glass meshes receive no shadow",
    byGroup("glass").length > 0 && byGroup("glass").every(m => !m.receiveShadow));
  check("paint/dark still cast the silhouette",
    byGroup("paint").some(m => m.castShadow) && byGroup("dark").some(m => m.castShadow));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
