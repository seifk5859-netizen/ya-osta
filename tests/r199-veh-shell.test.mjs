// Run: node tests/r199-veh-shell.test.mjs  (from repo root)
// r199 anti-boxy shell: curved flank bands instead of flat skins,
// glasshouse tumblehome, sloped fascias with furniture seated,
// red light bar, truck cab / microbus roof reshaped. No new draw
// calls (existing buckets), Low triangles stay under the r198 caps
// with only the band rows added.
import { BODY_SHELL_R199, CAR_SPEC, GEAR_KNOB, STEERING_WHEEL_SIGN,
  _PARTS_FOR_TEST, partsForDetail, lowQualityRows, rearDoorRows,
  rowTriangles } from "../src/vehicles/car_model.mjs";
import { _PARTS_FOR_TEST as TRAFFIC, TRAFFIC_BODY_SPECS }
  from "../src/vehicles/traffic_bodies.mjs";
const { PARTS, MATERIALS } = _PARTS_FOR_TEST;
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };
const mat = r => MATERIALS[r[0]];
const tris = rows => rows.reduce((n, r) => n + rowTriangles(r), 0);

// --- flank: no flat outer skin left, 3 bands per segment per side ---
check("no flat flank skin (0.88/0.61/0.62 slab) left",
  !PARTS.some(r => mat(r) === "paint" && r[2] === 0 && !r.sculpt
    && Math.abs(Math.abs(r[3]) - 0.88) < 0.005 && Math.abs(r[4] - 0.61) < 0.005
    && Math.abs(r[7] - 0.62) < 0.005));
for (const [y, sy, x, rz] of BODY_SHELL_R199.flankBands) {
  const bands = PARTS.filter(r => mat(r) === "paint" && r[2] === 0 && !r.sculpt
    && Math.abs(r[4] - y) < 0.005 && Math.abs(Math.abs(r[3]) - x) < 0.005
    && Math.abs(Math.abs(r[11]) - Math.abs(rz)) < 0.005 && r[8] >= 0.44);
  check(`flank band y=${y}: 8 segments (4 per side)`, bands.length === 8
    && [-1, 1].every(s => bands.filter(r => Math.sign(r[3]) === s).length === 4));
}
const [shoulder, mid, lower] = BODY_SHELL_R199.flankBands;
const outerAt = ([y, sy, x, rz], dy) =>
  x + BODY_SHELL_R199.flankThicknessM / 2 - Math.sin(rz) * dy;
check("bands butt-join: shoulder foot meets mid top, mid foot meets lower head",
  Math.abs(outerAt(shoulder, -shoulder[1] / 2) - outerAt(mid, mid[1] / 2)) < 0.005
  && Math.abs(outerAt(lower, lower[1] / 2) - outerAt(mid, -mid[1] / 2)) < 0.012);
check("flank curves: shoulder top tucked, mid bulges, lower tucks",
  outerAt(shoulder, shoulder[1] / 2) < outerAt(mid, 0) - 0.02
  && outerAt(lower, -lower[1] / 2) < outerAt(mid, 0) - 0.02);
check("duplicate handle bars + flat door insets deleted",
  !PARTS.some(r => mat(r) === "chrome" && Math.abs(Math.abs(r[3]) - 0.89) < 0.005
    && Math.abs(r[4] - 0.87) < 0.005 && Math.abs(r[8] - 0.18) < 0.005)
  && !PARTS.some(r => mat(r) === "paint" && Math.abs(Math.abs(r[3]) - 0.888) < 0.005
    && Math.abs(r[4] - 0.56) < 0.005 && Math.abs(r[7] - 0.34) < 0.005));

// --- rear door: bands ride the hinge pivot, row count unchanged ---
const high = partsForDetail("high", true);
for (const s of [-1, 1]) {
  const door = rearDoorRows(high, s);
  check(`rear door side ${s}: rows <=40, 3 flank bands on the pivot`,
    door.length <= 40 && BODY_SHELL_R199.flankBands.every(([y]) =>
      door.some(r => mat(r) === "paint" && Math.abs(r[4] - y) < 0.005
        && Math.abs(r[5] - 0.59) < 0.005)));
}

// --- glasshouse tumblehome + roof ---
const sideGlass = PARTS.filter(r => mat(r) === "glass" && Math.abs(r[3]) > 0.6
  && r[7] >= 0.35 && r[8] >= 0.65);
check("side glass tumblehome 0.36, top inside roof half-width",
  sideGlass.length === 4 && sideGlass.every(r =>
    Math.abs(Math.abs(r[11]) - BODY_SHELL_R199.glassTumblehomeRad) < 0.005
    && Math.abs(r[3]) - Math.sin(Math.abs(r[11])) * r[7] / 2
       <= BODY_SHELL_R199.roofHalfM + 0.01));
check("roof rails on the crowned roof edge, shortened",
  PARTS.filter(r => mat(r) === "blackPlastic"
    && Math.abs(Math.abs(r[3]) - 0.699) < 0.005 && Math.abs(r[4] - 1.39) < 0.005)
    .every(r => r[8] <= 1.38));

// --- fascias slope, furniture seated, light bar ---
const headLens = PARTS.filter(r => mat(r) === "headLens" && r[2] === 0 && r[5] < -2.1);
const tailLens = PARTS.filter(r => mat(r) === "redLens" && r[2] === 0 && r[5] > 2.1
  && r[4] > 0.8 && Math.abs(Math.abs(r[3]) - 0.62) < 0.01);
check("headlamps recessed behind the bumper face (sloped nose)",
  headLens.length > 0 && headLens.every(r => r[5] > -2.29));
check("tail lamps on the sloped rear face",
  tailLens.length === 2 && tailLens.every(r => r[5] < 2.26 && r[9] < -0.1));
check("blank rear slab became a red light bar between the lamps",
  PARTS.some(r => mat(r) === "redLens" && r.sculpt && r[3] === 0
    && Math.abs(r[4] - 0.895) < 0.005 && r[6] >= 0.8)
  && !PARTS.some(r => mat(r) === "blackPlastic" && r.sculpt && r[3] === 0
    && Math.abs(r[4] - 0.90) < 0.005 && r[5] > 2.2));

// --- budgets + contracts untouched ---
console.log("low taxi tris", tris(partsForDetail("low", true)),
  "low sedan tris", tris(partsForDetail("low", false)),
  "player low tris", tris(lowQualityRows(high)));
check("Low tris within caps (taxi 8150 / sedan 7500 / player 17924)",
  tris(partsForDetail("low", true)) <= 8150
  && tris(partsForDetail("low", false)) <= 7500
  && tris(lowQualityRows(high)) <= 17924);
check("steering/gear contract unchanged, wheels on the ground",
  STEERING_WHEEL_SIGN === 1 && GEAR_KNOB.x === 0 && GEAR_KNOB.y === 0.80
  && CAR_SPEC.wheelRadiusM === 0.33);

// --- traffic bodies: truck cab + microbus roof reshaped ---
const truck = TRAFFIC.PART_BUILDERS.truck();
check("truck cab is not one box: lower+upper cab, roof cap, deflector",
  !truck.some(r => r[0] === "paint" && Math.abs(r[4] - 1.45) < 0.01 && r[7] > 1.7)
  && truck.some(r => r[0] === "paint" && Math.abs(r[3] - 1.92) < 0.01 && r[5] < 2.1)
  && truck.some(r => r[0] === "paint" && Math.abs(r[3] - 2.52) < 0.01 && r[8] < -0.3)
  && truck.every(r => r[3] <= TRAFFIC_BODY_SPECS.truck.height));
const bus = TRAFFIC.PART_BUILDERS.microbus();
check("microbus crowned roof: narrower slab + angled edge strips",
  bus.some(r => r[0] === "paint" && Math.abs(r[3] - 2.46) < 0.01 && r[5] <= 1.85)
  && bus.filter(r => r[0] === "paint" && Math.abs(r[3] - 2.40) < 0.01
    && Math.abs(Math.abs(r[10]) - 0.5) < 0.01).length === 2);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
