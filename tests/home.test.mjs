// Headless checks for the home slice. Run: node tests/home.test.mjs
import assert from "node:assert";
import {
  ECONOMY,
  dailyObligations,
  Elevator,
  allStatesReachable,
  tripSeconds,
  INTERACTABLES,
  proofInteractions,
  firstFareSeconds,
} from "../src/home/index.ts";

// Economy alignment with Samah's tuned package
assert.equal(ECONOMY.rentWeekly, 1200);
assert.equal(ECONOMY.installmentWeekly, 900);
assert.equal(ECONOMY.installmentFirstDueDay, 11);
const early = dailyObligations(5); // grace week: no installment yet
const later = dailyObligations(15);
assert.equal(early.installment, 0);
assert.ok(Math.abs(later.installment - 900 / 7) < 1e-9);
assert.ok(Math.abs(later.rent - 1200 / 7) < 1e-9);
assert.ok(Math.abs(later.total - (1200 / 7 + 900 / 7 + 135 + 50)) < 1e-9);
console.log("obligations day5 total", early.total.toFixed(1), "day15 total", later.total.toFixed(1));

// Elevator invariants
assert.equal(allStatesReachable(), true, "12/12 states reachable");
const e = new Elevator();
e.doorsClosed = false;
assert.equal(e.go("accelerating"), false, "no motion with doors open");
e.doorsClosed = true;
e.positionM = 1.5; // between floors
assert.equal(e.go("doors_opening"), false, "no door open when misaligned");
e.positionM = 0;
assert.equal(e.go("doors_opening"), true);
const trip = tripSeconds(0, 5);
console.log("elevator ground->5th trip s", trip.toFixed(2));
assert.ok(trip < 35);

// Interactions + first-fare budget (<60s to first fare)
assert.equal(proofInteractions().length, 3);
assert.equal(new Set(INTERACTABLES.map((i) => i.id)).size, INTERACTABLES.length);
const ff = firstFareSeconds(trip);
console.log("first fare path s", ff.toFixed(2));
assert.ok(ff < 60, "first fare under 60s");

console.log("ALL HOME TESTS PASS");
