// Headless checks for neighbors. Run: node tests/neighbors.test.mjs
import assert from "node:assert";
import {
  NEIGHBORS, neighborAt, encounterableAt, applyFavor, helpAt,
  neighborEvent, NEIGHBOR_EVENT_CHANCE, rng,
} from "../src/home/neighbors.ts";

// Schedules cover 0..24, no gaps/overlaps, every neighbor; floors 1..5.
for (const n of Object.values(NEIGHBORS)) {
  assert.ok(n.floor >= 1 && n.floor <= 5, n.id);
  assert.equal(n.schedule[0].from, 0, n.id);
  assert.equal(n.schedule[n.schedule.length - 1].to, 24, n.id);
  for (let i = 1; i < n.schedule.length; i++)
    assert.equal(n.schedule[i].from, n.schedule[i - 1].to, `${n.id} gap`);
  for (let h = 0; h < 24; h += 0.25) neighborAt(n.id, h); // never throws
}
assert.equal(neighborAt("hagg_mahmoud", 5).place, "mosque");
assert.equal(neighborAt("doaa_nurse", 10).place, "asleep"); // night-shift nurse sleeps by day
assert.equal(neighborAt("doaa_nurse", 23).place, "work");
assert.equal(neighborAt("karim_student", 1).place, "rooftop");
assert.equal(neighborAt("ostaz_samy", 6.75).place, "stairs");
assert.equal(neighborAt("umm_karim", 16).place, "balcony");

// Encounters: nobody encounterable deep at night except rooftop Karim;
// the 18:00 entrance is alive (Hagg Mahmoud + Abu Fady returning).
const night = encounterableAt(3);
assert.deepEqual(night, []);
const evening = encounterableAt(18.25).map((n) => n.id);
assert.ok(evening.includes("hagg_mahmoud") && evening.includes("abu_fady"), evening.join());
for (let h = 0; h < 24; h += 0.5)
  for (const e of encounterableAt(h))
    assert.ok(!["asleep", "work", "flat", "street", "mosque"].includes(e.place));

// Favor loop: clamps at +-100, NaN standing sanitized, help unlocks by tier.
let s = {};
s = applyFavor(s, "umm_karim", "carry_bags");
assert.equal(s.umm_karim, 6);
for (let i = 0; i < 30; i++) s = applyFavor(s, "umm_karim", "fix_fuse");
assert.equal(s.umm_karim, 100);
assert.ok(helpAt(s, "umm_karim").includes("borrow_small"));
assert.ok(helpAt({ karim_student: 65 }, "karim_student").includes("rooftop_key"));
assert.deepEqual(helpAt({ abu_fady: -40 }, "abu_fady"), ["complaint"]);
assert.deepEqual(helpAt({}, "hagg_mahmoud"), []);
assert.equal(applyFavor({ doaa_nurse: NaN }, "doaa_nurse", "greet").doaa_nurse, 1);
let bad = {};
for (let i = 0; i < 30; i++) bad = applyFavor(bad, "doaa_nurse", "noise_late");
assert.equal(bad.doaa_nurse, -100);

// Daily event: seeded rate matches chance; borrow amounts 50..150, others 0.
const rand = rng(1957);
let fired = 0, borrows = 0;
for (let d = 1; d <= 20000; d++) {
  const e = neighborEvent(d, rand);
  if (!e) continue;
  fired++;
  assert.ok(NEIGHBORS[e.from]);
  if (e.kind === "borrow") { borrows++; assert.ok(e.amount >= 50 && e.amount <= 150); }
  else assert.equal(e.amount, 0);
}
const rate = fired / 20000;
// Unknown action must not poison standing with NaN (wiring-verification fix).
assert.deepEqual(applyFavor({ hagg_mahmoud: 10 }, "hagg_mahmoud", "bogus_action"), { hagg_mahmoud: 10 });
assert.ok(Number.isFinite(applyFavor({}, "hagg_mahmoud", undefined).hagg_mahmoud));

console.log("neighbor event rate", rate.toFixed(3), "borrows", borrows);
assert.ok(Math.abs(rate - NEIGHBOR_EVENT_CHANCE) < 0.01);
assert.ok(borrows > 0);

console.log("neighbors.test.mjs PASS");
