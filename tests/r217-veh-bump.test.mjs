// Run: node tests/r217-veh-bump.test.mjs  (from repo root)
// r217 vehicles/cabin/bump slice: one continuous arch panel per taxi
// wheel (three overlapping cube layers deleted), framed rear-door
// sign riding the hinge, two-tone seat inserts, microbus arch panels
// + wipers inside the body cap, motorcycle profile tank/seat and arc
// mudguards, and an analytic tyre envelope so the wheel arcs the
// bump corner with no penetration and no body jump. No new buckets.
import { BODY_SHELL_R217, _PARTS_FOR_TEST, partsForDetail, lowQualityRows,
  rearDoorRows, rowTriangles, rowGroup, bucketOf } from "../src/vehicles/car_model.mjs";
import { _PARTS_FOR_TEST as TRAFFIC, TRAFFIC_R217 }
  from "../src/vehicles/traffic_bodies.mjs";
import { SPEED_BUMP, bumpHeightAt, bumpPoseAt, createBumpState,
  stepBumpPose, bumpWheelTravel } from "../src/vehicles/speed-bump.mjs";
const { PARTS, MATERIALS } = _PARTS_FOR_TEST;
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };
const mat = r => MATERIALS[r[0]];
const tris = rows => rows.reduce((n, r) => n + rowTriangles(r), 0);

// --- taxi arches: 4 panels, old cube layers gone, tyre clearance ---
const arches = PARTS.filter(r => r.r217Panel?.kind === "arch");
check("4 arch panels, paint, exact tris, outer face proud of flank",
  arches.length === 4 && arches.every(r => mat(r) === "paint"
    && rowTriangles(r) === 76
    && Math.abs(Math.abs(r[3]) + r[6] / 2 - BODY_SHELL_R217.archOuterXM) < 1e-9)
  && BODY_SHELL_R217.archInnerRadiusM > 0.33 + 0.05);
check("no overlapping arch cube layers left",
  !PARTS.some(r => (mat(r) === "paintDark" && Math.abs(Math.abs(r[3]) - 0.895) < 0.01
      && Math.abs(r[8] - 0.24) < 0.01)
    || (mat(r) === "paint" && r.sculpt && Math.abs(Math.abs(r[3]) - 0.905) < 0.01
      && Math.abs(r[8] - 0.17) < 0.01)));
check("arch tuple bounds above ground, top below beltline",
  arches.every(r => r[4] - r[7] / 2 > 0.3 && r[4] + r[7] / 2 < 0.82));

// --- door sign + seats + budgets ---
for (const side of [-1, 1]) {
  const door = rearDoorRows(partsForDetail("high", true), side);
  check(`door sign rides hinge side ${side}, door rows <= 40`,
    door.length <= 40
    && door.filter(r => r.r217Panel?.kind === "sign").length === 2
    && door.some(r => mat(r) === "amberLens" && Math.abs(r[4] - 0.965) < 0.01));
}
check("two-tone seat inserts present, bench cushion material pinned",
  PARTS.filter(r => mat(r) === "seatInsert").length >= 8
  && PARTS.some(r => mat(r) === "seatFabric" && Math.abs(r[5] - 1.03) < 0.01));
console.log("low taxi/sedan/player tris", tris(partsForDetail("low", true)),
  tris(partsForDetail("low", false)),
  tris(lowQualityRows(partsForDetail("high", true))));
check("Low tris below r216 (7828/7152/17456), arches kept",
  tris(partsForDetail("low", true)) < 7828
  && tris(partsForDetail("low", false)) < 7152
  && tris(lowQualityRows(partsForDetail("high", true))) < 17456
  && partsForDetail("low", true).filter(r => r.r217Panel?.kind === "arch").length === 4);
check("player Low buckets unchanged (no new draw calls)",
  [...new Set(lowQualityRows(partsForDetail("high", true))
    .map(r => bucketOf(rowGroup(r), true)))].sort().join(",")
    === "body,glass,head,ind,tail");

// --- traffic bodies: microbus arch, motorcycle profile/arc ---
const rowTris = r => r[1] === 0 ? 12
  : r[1] === 1 ? Math.max(5, Math.min(r[5] < 0.035 ? 8 : r[5] < 0.08 ? 10
      : r[5] < 0.16 ? 12 : 16, Math.round(r[8]))) * 4
  : r[1] === 2 ? 8 * r[8] + 4 : 24;
const bus = TRAFFIC.PART_BUILDERS.microbus();
const moto = TRAFFIC.PART_BUILDERS.motorcycle();
console.log("microbus body actual tris", bus.reduce((n, r) => n + rowTris(r), 0),
  "motorcycle body actual tris", moto.reduce((n, r) => n + rowTris(r), 0));
check("microbus: 4 arch panels + wipers, body inside cap",
  bus.filter(r => r[1] === 2).length === 4
  && bus.reduce((n, r) => n + rowTris(r), 0) <= 1150);
check("microbus sliding door carries window seal frame",
  TRAFFIC.microbusDoorParts(0x1763a6).length >= 11);
check("motorcycle: profile tank/seat + arc mudguards, no flat mudguard boxes",
  moto.filter(r => r[1] === 3).length === 2
  && moto.filter(r => r[1] === 2).length === 2
  && TRAFFIC_R217.motorcycleMudguardSegments >= 10);

// --- bump: analytic envelope exact at the corner ---
const rc = [-180, -120, -60, 0, 60, 120, 180]; // bump strip x=60, crown z=-30
let worstErr = 0;
for (const a of [0.30, 0.255, 0.25, 0.20, 0.15, 0.10, 0.05, 0]) {
  const exact = Math.max(0, SPEED_BUMP.heightM
    + Math.sqrt(Math.max(0, 0.33 ** 2 - a ** 2)) - 0.33);
  // front axle centre a metres before the near face (z=-29.55)
  const pose = bumpPoseAt(56.6, -29.55 + 1.35 + a, 0, rc, 0);
  worstErr = Math.max(worstErr, Math.abs(pose.front - exact));
}
console.log("envelope worst error mm", (worstErr * 1000).toFixed(3));
check("tyre envelope exact at corner (old sampling missed 8.2mm)",
  worstErr < 0.0005);
// Diagonal feather crossing vs dense brute-force envelope.
{
  const heading = 0.3, x = 66.25, z = -29.0;
  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  const rx = Math.cos(heading), rz = -Math.sin(heading);
  let brute = 0;
  for (let k = -2000; k <= 2000; k++) {
    const d = k / 2000 * 0.33;
    const surf = bumpHeightAt(x + fx * (1.35 + d) + rx * -0.8,
      z + fz * (1.35 + d) + rz * -0.8, rc, 0);
    if (surf > 0) brute = Math.max(brute,
      surf + Math.sqrt(0.33 ** 2 - d ** 2) - 0.33);
  }
  const pose = bumpPoseAt(x, z, heading, rc, 0);
  console.log("feather diagonal analytic/brute", pose.contacts[0].toFixed(5),
    brute.toFixed(5));
  check("feather diagonal envelope within 1.5mm of brute force",
    Math.abs(pose.contacts[0] - brute) < 0.0015);
}
// Crossings: climbs visibly, dip small, no sink, no jump, settles.
for (const [kmh, fps] of [[5, 60], [15, 60], [30, 60], [45, 30], [60, 30]]) {
  const s = createBumpState(), v = kmh / 3.6, dt = 1 / fps;
  let peak = 0, dip = 0, pitch = 0, sink = 0, step = 0, prev = 0;
  for (let z = -22; z >= -38; z -= v * dt) {
    const t = bumpPoseAt(56.6, z, 0, rc, 0);
    stepBumpPose(s, t, dt);
    const travel = bumpWheelTravel(s, t);
    peak = Math.max(peak, s.heave); dip = Math.min(dip, s.heave);
    pitch = Math.max(pitch, Math.abs(s.pitch));
    step = Math.max(step, Math.abs(s.heave - prev)); prev = s.heave;
    const corners = [1.35, 1.35, -1.35, -1.35]
      .map(a => s.heave + Math.sin(s.pitch) * a);
    for (let i = 0; i < 4; i++)
      sink = Math.max(sink, t.contacts[i] - corners[i] - travel[i]);
  }
  for (let i = 0; i < 240; i++) stepBumpPose(s, bumpPoseAt(56.6, -38, 0, rc, 0), dt);
  console.log(`${kmh}km/h@${fps} peak ${(peak * 100).toFixed(1)}cm dip ${(dip * 100).toFixed(1)}cm pitch ${(pitch * 57.3).toFixed(2)}deg sink ${(sink * 1000).toFixed(2)}mm step ${(step * 1000).toFixed(1)}mm`);
  check(`${kmh}km/h@${fps}: climbs, small dip, no sink/jump, settles`,
    peak > 0.04 && dip > -0.01 && pitch > 0.02 && sink <= 0.0005
    && step < 0.025 && Math.abs(s.heave) < 0.002);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
