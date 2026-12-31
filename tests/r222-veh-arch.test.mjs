// Run: node tests/r222-veh-arch.test.mjs  (from repo root)
// r222 vehicles slice: arch/mudguard caps ear-clipped instead of
// fanned (the fan filled the annulus into a solid disc over every
// wheel), slimmer body-flush taxi arch ring, stacked flank strips
// + hood dome + dash row deleted, smaller roundel/sign, readable
// cabin (light dash pad, dark headrests, thicker rim), microbus
// accent arch ring + restored chrome waist strip. No new buckets,
// Low triangles below r221 everywhere.
import { BODY_SHELL_R217, BODY_SHELL_R222, TAXI_CHECKER, _PARTS_FOR_TEST,
  earClip, partsForDetail, lowQualityRows, rowTriangles }
  from "../src/vehicles/car_model.mjs";
import { _PARTS_FOR_TEST as TRAFFIC, TRAFFIC_R217 }
  from "../src/vehicles/traffic_bodies.mjs";
const { PARTS, MATERIALS } = _PARTS_FOR_TEST;
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };
const mat = r => MATERIALS[r[0]];
const tris = rows => rows.reduce((n, r) => n + rowTriangles(r), 0);

// --- ear-clip: annulus cap area is the ring, not the disc ---
{
  const seg = 9, outer = 0.442, inner = 0.386, poly = [];
  for (let i = 0; i <= seg; i++) {
    const a = Math.PI * i / seg;
    poly.push([Math.cos(a) * outer, Math.sin(a) * outer]);
  }
  for (let i = seg; i >= 0; i--) {
    const a = Math.PI * i / seg;
    poly.push([Math.cos(a) * inner, Math.sin(a) * inner]);
  }
  const caps = earClip(poly);
  const area = caps.reduce((sum, [a, b, c]) => sum + Math.abs(
    (poly[b][0] - poly[a][0]) * (poly[c][1] - poly[a][1]) -
    (poly[b][1] - poly[a][1]) * (poly[c][0] - poly[a][0])) / 2, 0);
  const ring = Math.PI * (outer * outer - inner * inner) / 2;
  console.log("arch cap area", area.toFixed(4), "ring", ring.toFixed(4));
  check("ear-clip leaves arch hole open (area ~= ring, n-2 tris)",
    caps.length === poly.length - 2 && Math.abs(area - ring) < ring * 0.04);
}

// --- taxi arch ring proportions ---
check("arch ring slim + flush, tyre clearance kept",
  BODY_SHELL_R217.archOuterRadiusM - BODY_SHELL_R217.archInnerRadiusM < 0.06
  && BODY_SHELL_R217.archInnerRadiusM > 0.33 + 0.05
  && BODY_SHELL_R217.archOuterXM <= 0.908
  && PARTS.filter(r => r.r217Panel?.kind === "arch").length === 4);

// --- slab strips / hood step / dash row gone ---
check("no stacked flank strips, hood dome, or dash row",
  !PARTS.some(r => r[1] === 0 && Math.abs(r[3]) > 0.85 && r[8] > 0.3 &&
      ((mat(r) === "paintDark" && Math.abs(r[4] - 0.62) < 0.01) ||
       (mat(r) === "blackPlastic" && Math.abs(r[4] - 0.58) < 0.01 && r[8] > 1.5)))
  && !PARTS.some(r => r.sculpt && mat(r) === "paint" && r[5] < -1.0 &&
      r[4] > 0.8 && r[4] < 0.95 && r[8] > 0.9)
  && !PARTS.some(r => r.sculpt && r[2] === 2 && Math.abs(r[4] - 0.5) < 0.01 &&
      Math.abs(Math.abs(r[3]) - 0.906) < 0.01));
check("checker identity kept, slimmer",
  TAXI_CHECKER.size <= 0.07
  && PARTS.some(r => mat(r) === "whitePlate" && r[2] === 2 &&
      Math.abs(r[4] - TAXI_CHECKER.y) < 0.001));
check("roundel emblem <= 17cm, sign glyph bars gone",
  BODY_SHELL_R222.roundelRadiusM <= 0.09
  && !PARTS.some(r => r[1] === 0 && mat(r) === "blackPlastic" && r[2] === 2 &&
      Math.abs(Math.abs(r[3]) - 0.904) < 0.01 && Math.abs(r[4] - 0.875) < 0.01
      && Math.abs(r[8] - 0.09) < 0.01));

// --- cabin read ---
check("light dash pad + dark headrests",
  PARTS.some(r => mat(r) === "interiorLight" && r[2] === 1 && r[3] === 0 &&
      Math.abs(r[4] - 0.975) < 0.01 && Math.abs(r[6] - 1.5) < 0.01)
  && PARTS.filter(r => mat(r) === "seatInsert" && r[2] === 1 && r[4] > 1.15).length >= 6
  && !PARTS.some(r => mat(r) === "seatFabric" && r[2] === 1 && r[4] > 1.15 && r[5] < 1.1));

// --- budgets below r221 (7556/6880/17256) ---
console.log("low taxi/sedan/player tris", tris(partsForDetail("low", true)),
  tris(partsForDetail("low", false)),
  tris(lowQualityRows(partsForDetail("high", true))));
check("Low tris below r221, arches kept on Low",
  tris(partsForDetail("low", true)) < 7556
  && tris(partsForDetail("low", false)) < 6880
  && tris(lowQualityRows(partsForDetail("high", true))) < 17256
  && partsForDetail("low", true).filter(r => r.r217Panel?.kind === "arch").length === 4);

// --- microbus / motorcycle ---
const rowTris = r => r[1] === 0 ? 12
  : r[1] === 1 ? Math.max(5, Math.min(r[5] < 0.035 ? 8 : r[5] < 0.08 ? 10
      : r[5] < 0.16 ? 12 : 16, Math.round(r[8]))) * 4
  : r[1] === 2 ? 8 * r[8] + 4 : 24;
const bus = TRAFFIC.PART_BUILDERS.microbus();
const moto = TRAFFIC.PART_BUILDERS.motorcycle();
console.log("microbus body tris", bus.reduce((n, r) => n + rowTris(r), 0),
  "motorcycle body tris", moto.reduce((n, r) => n + rowTris(r), 0));
check("microbus accent arch ring + chrome waist strip, tris <= r221 (1092)",
  bus.filter(r => r[1] === 2 && r[0] === "accent").length === 4
  && TRAFFIC_R217.microbusArchInnerM >= 0.37
  && TRAFFIC_R217.microbusArchOuterM - TRAFFIC_R217.microbusArchInnerM <= 0.075
  && bus.filter(r => r[0] === "metal" && Math.abs(r[3] - 1.26) < 0.01).length === 3
  && bus.reduce((n, r) => n + rowTris(r), 0) <= 1092);
check("motorcycle mudguard ring clears tyre",
  moto.filter(r => r[1] === 2 && r[5] >= 0.36 && r[6] - r[5] <= 0.045).length === 2);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
