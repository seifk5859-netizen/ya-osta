// Run: node tests/car-model.test.mjs  (from repo root)
import { CAR_SPEC, PART_COUNTS, _PARTS_FOR_TEST, buildCar } from "../src/vehicles/car_model.mjs";
const { PARTS, WHEEL_PARTS, WHEEL_STATIC_PARTS, STEERING_PARTS, MATERIALS } = _PARTS_FOR_TEST;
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
