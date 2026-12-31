// r199 characters: (1) driver grip actually on the rim tube —
// FK fingertip/thumb distance to the tube centreline across the
// steering range (Touha seq992: hand raised away from the wheel;
// before r199 tips measured 46-87mm at straight, 80-144mm at
// lock). (2) Seed-driven walker variety (host walkers pass seed
// only): hair/beard/cap/glasses/backpack/pattern/face fill what
// was not explicit, unseeded builds unchanged. (3) Loud yellow
// cap no longer reads as blond hair.
// Run: node tests/r199-chars-grip-variety.test.mjs
import assert from 'node:assert/strict';
import { BONES, buildPersonGeometry, makeBoneRig, FINGERS }
  from '../src/characters/person.mjs';
import { poseDriver, DRIVE_WHEEL, DRIVE_SEAT }
  from '../src/characters/drive-pose.mjs';

const idx = Object.fromEntries(BONES.map(([n], i) => [n, i]));
const Rx = a => [[1,0,0],[0,Math.cos(a),-Math.sin(a)],[0,Math.sin(a),Math.cos(a)]];
const Ry = a => [[Math.cos(a),0,Math.sin(a)],[0,1,0],[-Math.sin(a),0,Math.cos(a)]];
const Rz = a => [[Math.cos(a),-Math.sin(a),0],[Math.sin(a),Math.cos(a),0],[0,0,1]];
const mul = (A,B) => A.map(r => B[0].map((_,j) =>
  r[0]*B[0][j] + r[1]*B[1][j] + r[2]*B[2][j]));
const mv = (A,v) => A.map(r => r[0]*v[0] + r[1]*v[1] + r[2]*v[2]);
function fk(bones) {
  const W = {};
  for (const [name, parent, p] of BONES) {
    const e = bones[name].rotation;
    const R = mul(Rx(e.x), mul(Ry(e.y), Rz(e.z)));
    if (!parent) W[name] = { R, t: [bones[name].position.x || 0,
      bones[name].position.y || 0.94, 0] };
    else {
      const pp = BONES[idx[parent]][2];
      const off = [p[0]-pp[0], p[1]-pp[1], p[2]-pp[2]];
      W[name] = { R: mul(W[parent].R, R),
        t: mv(W[parent].R, off).map((v,i) => v + W[parent].t[i]) };
    }
  }
  return W;
}
const SY = 1.76 / 1.72;
const toCar = ([x,y,z]) => [DRIVE_SEAT.x - SY*x,
  DRIVE_SEAT.y + SY*y, DRIVE_SEAT.z - SY*z];
function tubeDist(p) {
  const d = p.map((v,i) => v - [DRIVE_WHEEL.x, DRIVE_WHEEL.y,
    DRIVE_WHEEL.z][i]);
  const ex = d[0], ey = d[1]*Math.cos(.42) - d[2]*Math.sin(.42),
    ez = d[1]*Math.sin(.42) + d[2]*Math.cos(.42);
  return Math.hypot(Math.hypot(ex,ey) - DRIVE_WHEEL.radius, ez);
}

// --- grip on the tube across the steering range ---
let tipSum = 0, tipN = 0, tipMax = 0, tipMin = 1, thumbMax = 0;
for (const steer of [-1, -0.5, 0, 0.5, 1]) {
  const person = { userData: { bones: makeBoneRig(),
    baseHipsY: 0.94, height: 1.76 } };
  poseDriver(person, steer, 0, { t: 0 });
  const W = fk(person.userData.bones);
  for (const side of ['L','R']) {
    for (const [fname,,lens] of FINGERS) {
      const j = W[fname + '3' + side];
      const tip = toCar(mv(j.R, [0,-lens[2],0])
        .map((v,i) => v + j.t[i]));
      const d = tubeDist(tip);
      tipSum += d; tipN++; tipMax = Math.max(tipMax, d);
      tipMin = Math.min(tipMin, d);
    }
    const th = W['thumb3' + side];
    const tt = toCar(mv(th.R, [0,-0.03,0]).map((v,i) => v + th.t[i]));
    thumbMax = Math.max(thumbMax, tubeDist(tt));
  }
}
assert.ok(tipMax <= 0.055, `fingertip max ${tipMax} from tube`);
assert.ok(tipSum / tipN <= 0.038, `fingertip mean ${tipSum/tipN}`);
assert.ok(tipMin >= 0.008, `no deep tube penetration ${tipMin}`);
assert.ok(thumbMax <= 0.045, `thumb max ${thumbMax} from tube`);
console.log(`grip tips mean=${(tipSum/tipN*1000).toFixed(0)}mm ` +
  `max=${(tipMax*1000).toFixed(0)}mm thumbMax=${(thumbMax*1000).toFixed(0)}mm`);

// gear hand still blends without NaN / wild swing
{
  const person = { userData: { bones: makeBoneRig(),
    baseHipsY: 0.94, height: 1.76 } };
  for (const g of [0, 0.5, 1]) {
    poseDriver(person, 0.3, g, { t: 0, gear: 2 });
    const h = person.userData.bones.handL.rotation;
    assert.ok([h.x,h.y,h.z].every(Number.isFinite), 'gear hand finite');
  }
}

// --- seed variety: walkers differ, budget bounded ---
const plainLow = buildPersonGeometry({ detail: 'low' });
const triCounts = new Set();
let seededSum = 0, seededMax = 0;
const colorKeys = new Set();
for (let i = 0; i < 26; i++) {
  const g = buildPersonGeometry({ detail: 'low',
    seed: i * 1.37 + 0.61, shirt: 0x1565c0, pants: 0x263238,
    skin: 0xc68863 });
  triCounts.add(g.triangles);
  seededSum += g.triangles;
  seededMax = Math.max(seededMax, g.triangles);
  // fingerprint of head-region colours (hair/beard/cap/glasses)
  let key = '';
  for (let v = 0; v < g.positions.length; v += 3)
    if (g.positions[v+1] > 1.45)
      key += g.colors[v].toFixed(2) + ',';
  colorKeys.add(key);
}
assert.ok(triCounts.size >= 6,
  `seeded geometry variety ${triCounts.size} tri counts`);
assert.ok(colorKeys.size >= 10,
  `seeded head variety ${colorKeys.size}/26 distinct`);
assert.ok(seededMax <= plainLow.triangles + 400,
  `seeded low max ${seededMax} vs plain ${plainLow.triangles}`);
assert.ok(seededSum / 26 <= plainLow.triangles + 200,
  `seeded low avg ${seededSum/26} vs plain ${plainLow.triangles}`);
console.log(`seeded low avg=${(seededSum/26).toFixed(0)} ` +
  `max=${seededMax} plain=${plainLow.triangles} ` +
  `headVariants=${colorKeys.size}/26`);

// unseeded build unchanged (hero/cast/passenger path)
assert.equal(buildPersonGeometry({}).triangles, 6030,
  'unseeded high triangles unchanged');
// explicit options beat the seed: explicit cap+beard+hair with a
// seed must not add a second cap/beard (triangles stay bounded
// and the explicit yellow cap is still deepened, see below)
const explicit = buildPersonGeometry({ seed: 3.35, hair: 0x1a120c,
  beard: 0x241812, cap: 0xf9a825, glasses: 0x111111,
  backpack: 0x37474f, longSleeve: true });
assert.ok(explicit.triangles < 6800,
  `explicit+seed triangles ${explicit.triangles}`);

// --- loud yellow cap reads as cloth, not blond hair ---
const heroGeo = buildPersonGeometry({ shirt: 0x00796b,
  pants: 0x263238, skin: 0xb97a56, hair: 0x1a120c,
  beard: 0x241812, cap: 0xf9a825 });
let bright = 0, darkBand = 0;
for (let v = 0; v < heroGeo.positions.length; v += 3) {
  if (heroGeo.positions[v+1] < 1.63) continue;
  const [r,g] = [heroGeo.colors[v], heroGeo.colors[v+1]];
  if (r > 0.85 && g > 0.50) bright++;
  if (r < 0.30 && g < 0.22) darkBand++;
}
assert.equal(bright, 0, 'no bright blond-yellow cap vertices');
assert.ok(darkBand > 0, 'dark woven cap band present');
console.log('r199 chars grip+variety PASS');
