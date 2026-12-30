// Browser-build equivalence: every src/home/*.mjs must behave exactly like
// its canonical .ts, so index.html can import the .mjs builds safely.
// Run: node tests/home-browser.test.mjs
import assert from "node:assert";
import * as economyTs from "../src/home/economy.ts";
import * as economyMjs from "../src/home/economy.mjs";
import * as familyTs from "../src/home/family.ts";
import * as familyMjs from "../src/home/family.mjs";
import * as elevatorTs from "../src/home/elevator.ts";
import * as elevatorMjs from "../src/home/elevator.mjs";
import * as interactionsTs from "../src/home/interactions.ts";
import * as interactionsMjs from "../src/home/interactions.mjs";
import * as indexMjs from "../src/home/index.mjs";

// Same export names (types aside, which vanish at runtime).
for (const [ts, mjs, name] of [
  [economyTs, economyMjs, "economy"],
  [familyTs, familyMjs, "family"],
  [elevatorTs, elevatorMjs, "elevator"],
  [interactionsTs, interactionsMjs, "interactions"],
]) {
  assert.deepEqual(Object.keys(mjs).sort(), Object.keys(ts).sort(), `${name} exports`);
}

// Economy: constants and obligations for a month of days.
assert.deepEqual(economyMjs.ECONOMY, economyTs.ECONOMY);
assert.deepEqual(economyMjs.SIM_REFERENCE, economyTs.SIM_REFERENCE);
for (let day = 1; day <= 31; day++)
  assert.deepEqual(economyMjs.dailyObligations(day), economyTs.dailyObligations(day), `day ${day}`);

// Family: schedules, seeded requests, dues, reserve.
assert.deepEqual(familyMjs.SCHEDULES, familyTs.SCHEDULES);
for (const member of Object.keys(familyTs.SCHEDULES))
  for (let h = 0; h < 24; h += 0.25)
    assert.deepEqual(familyMjs.whereAt(member, h), familyTs.whereAt(member, h), `${member} ${h}`);
for (let h = 0; h < 24; h += 0.5)
  assert.deepEqual(familyMjs.homeAt(h), familyTs.homeAt(h), `homeAt ${h}`);
for (let day = 1; day <= 365; day++) {
  assert.deepEqual(
    familyMjs.familyRequest(day, familyMjs.rng(1900 + day)),
    familyTs.familyRequest(day, familyTs.rng(1900 + day)),
    `request ${day}`,
  );
  assert.deepEqual(familyMjs.duesOn(day), familyTs.duesOn(day), `dues ${day}`);
  assert.equal(familyMjs.reserveToday(day), familyTs.reserveToday(day), `reserve ${day}`);
}

// Interactions registry.
assert.deepEqual(interactionsMjs.INTERACTABLES, interactionsTs.INTERACTABLES);
assert.deepEqual(interactionsMjs.proofInteractions(), interactionsTs.proofInteractions());
for (const trip of [0, 10, 25.5, 29.75, 60])
  assert.equal(interactionsMjs.firstFareSeconds(trip), interactionsTs.firstFareSeconds(trip));

// Elevator: identical state/position/event trace for a full ride up,
// an overload refusal, and a ride back down, ticked in lockstep.
assert.deepEqual(elevatorMjs.ELEVATOR, elevatorTs.ELEVATOR);
assert.equal(elevatorMjs.allStatesReachable(), elevatorTs.allStatesReachable());
for (let a = 0; a <= 5; a++)
  for (let b = 0; b <= 5; b++)
    assert.equal(elevatorMjs.tripSeconds(a, b), elevatorTs.tripSeconds(a, b), `trip ${a}->${b}`);

const DT = 1 / 60;
function trace(Elevator) {
  const e = new Elevator();
  const log = [];
  const step = (seconds) => {
    for (let t = 0; t < seconds; t += DT) {
      const events = e.tick(DT);
      log.push([e.state, e.positionM, e.velocityMps, events.join(",")]);
    }
  };
  log.push(["go_open", e.go("doors_opening")]);
  step(6); // doors open + dwell
  e.setLoad(400); // overload: must refuse to close/move
  log.push(["overloaded", e.isOverloaded(), e.state]);
  step(3);
  e.setLoad(80);
  log.push(["request5", e.requestFloor(5)]);
  step(45); // ride 0 -> 5, doors cycle
  log.push(["at5", e.floor, e.positionM, e.isAligned()]);
  log.push(["request0", e.requestFloor(0)]);
  step(45); // ride back down
  log.push(["at0", e.floor, e.positionM, e.isAligned(), e.state]);
  return log;
}
assert.deepEqual(trace(elevatorMjs.Elevator), trace(elevatorTs.Elevator), "elevator trace");

// The one-import browser entry exposes the whole home slice.
for (const key of [
  "ECONOMY", "dailyObligations", "ELEVATOR", "Elevator", "INTERACTABLES",
  "SCHEDULES", "whereAt", "NEIGHBORS", "encounterableAt", "applyFavor",
  "neighborDialogue",
]) assert.ok(key in indexMjs, `index.mjs exports ${key}`);

console.log("home-browser equivalence: PASS");
