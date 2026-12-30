// Headless checks for family/bawab schedules. Run: node tests/family.test.mjs
import assert from "node:assert";
import { SCHEDULES, whereAt, homeAt, rng, familyRequest, duesOn, reserveToday } from "../src/home/family.ts";
import { ECONOMY } from "../src/home/economy.ts";

// Schedules cover 0..24 with no gaps or overlaps, every member.
for (const [m, blocks] of Object.entries(SCHEDULES)) {
  assert.equal(blocks[0].from, 0, m);
  assert.equal(blocks[blocks.length - 1].to, 24, m);
  for (let i = 1; i < blocks.length; i++) assert.equal(blocks[i].from, blocks[i - 1].to, `${m} gap`);
  for (let h = 0; h < 24; h += 0.25) whereAt(m, h); // never throws
}
assert.equal(whereAt("mother", 6).place, "kitchen");
assert.equal(whereAt("sister", 10).place, "school");
assert.equal(whereAt("bawab", 20).place, "entrance");
assert.ok(homeAt(20).includes("mother") && homeAt(20).includes("bawab"));
assert.ok(!homeAt(10).includes("sister") && !homeAt(10).includes("father"));

// Family requests match Samah's tuned constants over 20k seeded days.
const rand = rng(1900);
let fired = 0, sum = 0;
for (let d = 1; d <= 20000; d++) {
  const r = familyRequest(d, rand);
  if (r) { fired++; sum += r.amount; assert.ok(r.amount >= 100 && r.amount <= 400); }
}
const rate = fired / 20000, mean = sum / fired;
console.log("family request rate", rate.toFixed(3), "mean EGP", mean.toFixed(1));
assert.ok(Math.abs(rate - ECONOMY.familyRequestChancePerDay) < 0.01);
assert.ok(Math.abs(mean - 250) < 8);

// Same seed replays identically (save-safe).
const a = rng(42), b = rng(42);
for (let d = 1; d <= 365; d++) assert.deepEqual(familyRequest(d, a), familyRequest(d, b));

// Dues: rent weekly from day 7 (1200), installment from day 11 weekly (900).
assert.deepEqual(duesOn(7), [{ day: 7, kind: "rent", amount: 1200 }]);
assert.deepEqual(duesOn(11), [{ day: 11, kind: "installment", amount: 900 }]);
assert.deepEqual(duesOn(10), []);
assert.equal(duesOn(28).length, 1); // rent only; installment day 32
console.log("reserve day5", reserveToday(5), "day15", reserveToday(15));
assert.ok(reserveToday(15) > reserveToday(5));
console.log("family.test.mjs OK");
