// Run: node tests/microbus-boarding.test.mjs (from repo root)
// Microbus stop boarding/alighting (night slice): pure timeline
// gates + choreography, doorway shell opening, interior heights,
// and the Low draw/triangle cost of the pooled passengers.
import { readFileSync } from "node:fs";
import {
  MICROBUS_DOOR, boardingEligible, createBoardingPlan, sampleBoarding,
  shouldPlanStop, stopApproachCap,
} from "../src/vehicles/microbus-boarding.mjs";
import { _PARTS_FOR_TEST } from "../src/vehicles/traffic_bodies.mjs";
import { buildPersonGeometry } from "../src/characters/person.mjs";

let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++;
  console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

/* ---- eligibility gates: door only at a real nearby stop ---- */
const base = { type: "microbus", speed: 0, dwell: 1.5, dist: 18,
  edgeS: 30, edgeLength: 60, turning: false, cooldown: 0,
  active: false, doorClear: true };
check("eligible stop passes", boardingEligible(base).ok);
for (const [name, patch] of [
  ["rolling", { speed: 2 }], ["short dwell", { dwell: 0.3 }],
  ["far actor", { dist: 45 }], ["intersection start", { edgeS: 6 }],
  ["intersection end", { edgeS: 55 }], ["turning", { turning: true }],
  ["door blocked", { doorClear: false }], ["cooldown", { cooldown: 9 }],
  ["another stop active", { active: true }], ["not microbus", { type: "truck" }],
  ["NaN speed", { speed: NaN }], ["NaN dist", { dist: NaN }],
]) check(`gate rejects ${name}`, !boardingEligible({ ...base, ...patch }).ok);
check("near radius is the pooled-visual cap", MICROBUS_DOOR.nearM <= 30);
check("gate rejects reversing + negative dist + null host object",
  !boardingEligible({ ...base, speed: -5 }).ok &&
  !boardingEligible({ ...base, dist: -100 }).ok &&
  !boardingEligible(null).ok && !shouldPlanStop(null) &&
  createBoardingPlan(null).boarders === 1);
check("approach cap: Infinity remaining is no practical cap, not a freeze",
  stopApproachCap(Infinity) > 10 && Number.isFinite(stopApproachCap(Infinity)));

/* ---- planned stop: moving bus decelerates near the actor ---- */
{
  const plan = { type: "microbus", speed: 7, dist: 22, edgeS: 25,
    edgeLength: 60, turning: false, cooldown: 0, active: false,
    doorClear: true, actorLocalZ: -18 };
  check("planned stop passes near actor ahead", shouldPlanStop(plan));
  for (const [name, patch] of [
    ["already stopped", { speed: 0 }], ["too close", { dist: 8 }],
    ["too far", { dist: 40 }], ["near intersection", { edgeS: 48 }],
    ["actor behind bus", { actorLocalZ: 12 }],
    ["door blocked", { doorClear: false }], ["cooldown", { cooldown: 5 }],
  ]) check(`planned stop rejects ${name}`,
    !shouldPlanStop({ ...plan, ...patch }));
  check("approach cap decelerates to zero at stop point",
    stopApproachCap(12) > stopApproachCap(3) &&
    stopApproachCap(3) > 0 && stopApproachCap(0.1) === 0 &&
    stopApproachCap(NaN) === 0);
}

/* ---- choreography: door, threshold, seats, order ---- */
for (const boarders of [1, 2]) {
  const plan = createBoardingPlan({ boarders, spawnDir: 1 });
  console.log(`boarders ${boarders} hold ${plan.duration.toFixed(2)}s`);
  check(`${boarders} boarder(s) hold 7..13s`,
    plan.duration > 7 && plan.duration < 13);
  let doorBeforeCross = true, finite = true, alightFirst = true;
  let alightGroundAt = Infinity, boardDoorAt = Infinity;
  for (let t = 0; t <= plan.duration; t += 0.05) {
    const s = sampleBoarding(plan, t);
    for (const p of s.people)
      if (![p.x, p.y, p.z, p.heading].every(Number.isFinite)) finite = false;
    const [alight, ...boards] = s.people;
    // Nobody crosses the door plane (x 0.7..1.3) on a closed door.
    for (const p of s.people)
      if (p.x > 0.7 && p.x < 1.3 && p.y > 0.1 && s.door01 < 0.85)
        doorBeforeCross = false;
    if (alight.x > 1.6) alightGroundAt = Math.min(alightGroundAt, t);
    for (const b of boards)
      if (b.x < 1.6) boardDoorAt = Math.min(boardDoorAt, t);
  }
  check(`${boarders}: finite samples`, finite);
  check(`${boarders}: door fully open before anyone crosses it`, doorBeforeCross);
  check(`${boarders}: alighting clears door before boarding enters`,
    alightGroundAt < boardDoorAt);
  const start = sampleBoarding(plan, 0), end = sampleBoarding(plan, plan.duration);
  check(`${boarders}: alighter starts seated inside`,
    start.people[0].pose === "sit" && start.people[0].x < 0.7);
  check(`${boarders}: alighter ends on the sidewalk`,
    end.people[0].x >= MICROBUS_DOOR.curbX - 0.01 && end.people[0].y === 0);
  check(`${boarders}: boarder(s) end seated on empty benches`,
    end.people.slice(1).every(p => p.pose === "sit" &&
      Math.abs(p.y - MICROBUS_DOOR.floorY) < 1e-9 && p.z >= 1.45));
  check(`${boarders}: door closed + bus released at end`,
    end.door01 === 0 && end.done && !end.hold);
  check(`${boarders}: bus held while door open`,
    sampleBoarding(plan, plan.doorOpenAt + 1).hold);
}
// Corrupt inputs never NaN the timeline.
{
  const plan = createBoardingPlan({ boarders: NaN, spawnDir: "x" });
  const s = sampleBoarding(plan, NaN);
  check("corrupt plan/sample inputs stay finite",
    plan.boarders === 1 && s.people.every(p => Number.isFinite(p.x + p.y + p.z)));
  check("boarders capped at pool size",
    createBoardingPlan({ boarders: 9 }).boarders === 2);
  const p2 = createBoardingPlan({ boarders: 2 });
  const justBefore = sampleBoarding(p2, p2.duration - 0.01);
  const after = sampleBoarding(p2, p2.duration + 5);
  check("walk dist never jumps backwards at done (gait phase continuity)",
    after.people.every((person, i) => person.dist >= justBefore.people[i].dist - 1e-9));
  const inf = sampleBoarding(p2, Infinity);
  check("t=Infinity samples the finished plan, door shut",
    inf.done && !inf.hold && inf.door01 === 0);
}

/* ---- doorway is a real opening in the shell ---- */
{
  const rows = _PARTS_FOR_TEST.PART_BUILDERS.microbus();
  const D = MICROBUS_DOOR;
  // Box rows intersecting the doorway volume (right wall, door
  // span, step-to-header height) would clip a boarding passenger.
  const blockers = rows.filter(r => {
    if (r[1] !== 0) return false;
    const [x, y, z, sx, sy, sz] = [r[2], r[3], r[4], r[5], r[6], r[7]];
    return x + sx / 2 > 0.88 && x - sx / 2 < 1.05 &&
      z + sz / 2 > D.spanLo + 0.06 && z - sz / 2 < D.spanHi - 0.06 &&
      y + sy / 2 > 0.58 && y - sy / 2 < 2.10;
  });
  console.log("doorway blockers", blockers.length,
    blockers.map(r => r[0]).join(","));
  check("no body/glass/stripe row crosses the doorway", blockers.length === 0);
  const door = _PARTS_FOR_TEST.microbusDoorParts(0x1763a6);
  check("closed door panel fills the opening",
    door.some(r => r[0] === "paint" && Math.abs(r[4] - D.z) < 0.01 && r[7] >= 1.28) &&
    door.some(r => r[0] === "glass" && r[3] > 1.3));
}

/* ---- interior heights a standing/seated passenger fits ---- */
{
  const rows = _PARTS_FOR_TEST.microbusInteriorParts();
  const floor = rows.find(r => r[0] === "dark" && r[5] > 1.8 && r[7] > 4);
  check("cabin floor at boarding floorY",
    floor && Math.abs(floor[3] + floor[6] / 2 - MICROBUS_DOOR.floorY) < 0.03);
  const people = _PARTS_FOR_TEST.microbusPeopleParts();
  const heads = people.filter(r => r[1] === 1 && r[5] > 0.09 && r[5] < 0.12);
  check("seated heads inside window band, under roof",
    heads.length >= 5 && heads.every(r => r[3] > 1.35 && r[3] < 1.95));
  check("standing passenger fits: floor + 1.72m < roof lining 2.38m",
    MICROBUS_DOOR.floorY + 1.72 < 2.38);
}

/* ---- Low cost: pooled far people, one draw each, near only ---- */
{
  const far = buildPersonGeometry({ detail: "far" }).triangles;
  console.log("pooled passenger tris", far, "x3 =", far * 3);
  check("3 pooled passengers <= 9000 tris / 3 draws", far * 3 <= 9000);
  const tris = r => r[1] === 0 ? 12
    : Math.max(5, Math.min(r[5] < 0.035 ? 8 : r[5] < 0.08 ? 10
      : r[5] < 0.16 ? 12 : 16, Math.round(r[8]))) * 4;
  const sum = rows => rows.reduce((n, r) => n + tris(r), 0);
  const body = sum(_PARTS_FOR_TEST.PART_BUILDERS.microbus());
  const interior = sum(_PARTS_FOR_TEST.microbusInteriorParts());
  console.log("microbus body tris", body, "near interior tris", interior);
  check("microbus body+interior tris bounded (merged buckets)",
    body <= 1000 && interior <= 2400);
}

/* ---- host wiring: pooled, gated, held, no BUILD_STAMP change ---- */
{
  const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  check("host imports boarding module + pool of 3 far people",
    index.includes("microbus-boarding.mjs") &&
    index.includes("detail: 'far', phone: false"));
  check("host holds bus + releases on door close",
    index.includes("t.vehicle.speed = 0;") &&
    index.includes("phase = 'aftermath'"));
  check("old dwell-only door block gone",
    !index.includes("t._doorWait > 1.2"));
}

console.log(`\nmicrobus-boarding: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
