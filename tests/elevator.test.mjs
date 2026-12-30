// Headless checks for elevator movement + overload. Run: node tests/elevator.test.mjs
import assert from "node:assert";
import { ELEVATOR, Elevator, allStatesReachable, tripSeconds } from "../src/home/elevator.ts";

const DT = 1 / 60;

// Tick until predicate(elevator) holds; collect states, events, platform travel.
function runUntil(e, predicate, maxS = 120) {
  const states = new Set([e.state]);
  const events = [];
  let timeS = 0;
  let travelM = 0;
  let prevM = e.positionM;
  while (!predicate(e) && timeS < maxS) {
    events.push(...e.tick(DT));
    timeS += DT;
    travelM += e.platformDelta(prevM);
    prevM = e.positionM;
    states.add(e.state);
    assert.ok(Number.isFinite(e.positionM), "position finite");
    assert.ok(e.positionM >= 0 && e.positionM <= 15, `position in shaft: ${e.positionM}`);
    assert.ok(Math.abs(e.velocityMps) <= ELEVATOR.speedMps + 1e-9, "speed capped");
    if (e.state === "doors_open" || e.state === "doors_opening") {
      assert.ok(e.isAligned(), `doors never open unaligned (pos ${e.positionM})`);
    }
    if (["accelerating", "cruising", "decelerating", "leveling"].includes(e.state)) {
      assert.ok(e.doorsClosed, "no motion with doors open");
    }
  }
  assert.ok(predicate(e), `reached condition within ${maxS}s (state ${e.state})`);
  return { timeS, states, events, travelM };
}

function openDoors(e) {
  assert.ok(e.go("doors_opening"), "doors_opening from idle_closed");
  runUntil(e, (x) => x.state === "doors_open");
}

// --- Capacity / state graph -------------------------------------------------
assert.equal(ELEVATOR.capacityKg, 320);
assert.ok(allStatesReachable(), "all 12 states reachable");

// --- Full trip 0 -> 5 --------------------------------------------------------
// tripSeconds counts dwell + closing at origin + ride + opening at target,
// so start the clock with the doors open at floor 0, passenger inside.
const e = new Elevator();
openDoors(e);
assert.equal(e.requestFloor(5), 5);
const up = runUntil(e, (x) => x.state === "doors_open" && x.floor === 5);
assert.equal(e.positionM, 15, "exactly top floor height");
assert.equal(e.floor, 5);
assert.equal(e.velocityMps, 0);
for (const s of ["accelerating", "cruising", "decelerating", "leveling"]) {
  assert.ok(up.states.has(s), `traversed ${s}`);
}
for (const ev of ["doors_closed", "departed", "arrived", "doors_open"]) {
  assert.ok(up.events.includes(ev), `event ${ev}`);
}
assert.ok(Math.abs(up.travelM - 15) < 1e-9, `platformDelta sums to travel: ${up.travelM}`);
const estimateS = tripSeconds(0, 5);
console.log("trip 0->5 simulated", up.timeS.toFixed(2), "s, tripSeconds", estimateS.toFixed(2), "s");
assert.ok(Math.abs(up.timeS - estimateS) <= 2, "simulated time sane vs tripSeconds");

// --- Return trip 5 -> 0 ------------------------------------------------------
assert.equal(e.requestFloor(0), 0);
const down = runUntil(e, (x) => x.state === "doors_open" && x.floor === 0);
assert.equal(e.positionM, 0, "exactly ground, no undershoot");
assert.ok(Math.abs(down.travelM + 15) < 1e-9, "platformDelta sums to -15 going down");
for (const s of ["accelerating", "cruising", "decelerating", "leveling"]) {
  assert.ok(down.states.has(s), `down traversed ${s}`);
}

// --- Overload blocks doors + motion, then clears -----------------------------
const o = new Elevator();
openDoors(o);
o.requestFloor(3);
o.setLoad(400);
assert.ok(o.isOverloaded());
assert.equal(o.state, "overload", "doors_open + 400kg -> overload");
assert.equal(o.canGo("doors_closing"), false, "overload only goes to doors_open");
assert.equal(o.go("doors_closing"), false, "cannot close doors overloaded");
assert.equal(o.go("accelerating"), false, "cannot move overloaded");
assert.equal(o.go("doors_open"), false, "cannot leave overload while still overloaded");
let overloadEvents = [];
for (let t = 0; t < 10; t += DT) overloadEvents.push(...o.tick(DT));
assert.deepEqual(overloadEvents.filter((x) => x === "overload").length, 1, "overload emitted once");
assert.equal(o.state, "overload", "still holding doors open after 10s");
assert.equal(o.positionM, 0, "car did not move overloaded");

o.setLoad(200);
assert.equal(o.isOverloaded(), false);
assert.equal(o.state, "doors_open", "load within capacity -> doors_open");
const cleared = runUntil(o, (x) => x.state === "doors_open" && x.floor === 3);
assert.ok(cleared.events.includes("overload_cleared"), "overload_cleared emitted");
assert.equal(o.positionM, 9, "trip proceeds after clearing");

// Overload with doors closed also prevents departure (go + requestFloor).
const c = new Elevator();
c.setLoad(400);
assert.ok(c.canGo("accelerating"));
assert.equal(c.go("accelerating"), false, "go() refuses motion while overloaded");
c.requestFloor(2);
for (let t = 0; t < 5; t += DT) c.tick(DT);
assert.equal(c.state, "idle_closed", "departure held while overloaded");
assert.equal(c.positionM, 0);
c.setLoad(100);
runUntil(c, (x) => x.state === "doors_open" && x.floor === 2);
assert.equal(c.positionM, 6, "held call departs once load clears");

// Overload appearing while doors close reopens them.
const r = new Elevator();
openDoors(r);
r.requestFloor(2);
runUntil(r, (x) => x.state === "doors_closing");
r.setLoad(400);
assert.equal(r.state, "doors_opening", "closing doors reopen on overload");
runUntil(r, (x) => x.state === "overload");
assert.equal(r.positionM, 0);

// --- Sanitizing: NaN / negative / infinite load and dt -----------------------
const n = new Elevator();
n.setLoad(Number.NaN);
assert.equal(n.loadKg, 0);
n.setLoad(-50);
assert.equal(n.loadKg, 0);
n.setLoad(Number.POSITIVE_INFINITY);
assert.equal(n.loadKg, 0);
assert.equal(n.isOverloaded(), false);
assert.deepEqual(n.tick(Number.NaN), []);
assert.deepEqual(n.tick(-1), []);
assert.equal(n.state, "idle_closed");
assert.equal(n.positionM, 0);
n.go("doors_opening");
n.tick(1e9); // clamped to 0.25s: doors cannot finish a 3.5s cycle at once
assert.equal(n.state, "doors_opening", "huge dt clamped");
n.setLoad(Number.NaN);
assert.equal(n.state, "doors_opening", "NaN load does not corrupt state");

// --- requestFloor clamping ----------------------------------------------------
const hi = new Elevator();
assert.equal(hi.requestFloor(99), 5);
assert.equal(hi.targetFloor, 5);
const lo = new Elevator();
assert.equal(lo.requestFloor(-3), 0);
assert.equal(lo.targetFloor, 0);
assert.equal(lo.state, "doors_opening", "already at floor 0: doors open");
const nanReq = new Elevator();
assert.equal(nanReq.requestFloor(Number.NaN), 0, "NaN request ignored");
assert.equal(nanReq.state, "idle_closed");

// --- Doors never open unaligned ----------------------------------------------
const u = new Elevator();
u.positionM = 7.5; // mid-shaft, between floors 2 and 3
u.floor = 2;
assert.equal(u.isAligned(), false);
assert.equal(u.go("doors_opening"), false, "doors_opening refused mid-shaft");
assert.equal(u.state, "idle_closed");

const b = new Elevator();
b.go("doors_opening");
b.positionM = 7.5; // forced unaligned while opening
b.floor = 2;
runUntil(b, (x) => x.state === "doors_blocked");
assert.notEqual(b.state, "doors_open", "opening aborts to blocked, never opens unaligned");

// --- doors_blocked is not absorbing -----------------------------------------
// Proved before the fix: blocked + requestFloor(3) + 180s of ticks stayed
// doors_blocked with the call pending; only a same-floor press escaped.
// Now tick() retries after a pause: close, then serve the pending call.
b.requestFloor(3);
runUntil(b, (x) => x.state === "doors_open" && x.floor === 3);
assert.deepEqual(b.requestedFloors(), [], "blocked car recovered and served floor 3");
// Obstruction while closing, aligned, no pending call: closes and idles.
const ob = new Elevator();
openDoors(ob);
runUntil(ob, (x) => x.state === "doors_closing");
assert.equal(ob.go("doors_blocked"), true);
runUntil(ob, (x) => x.state === "idle_closed" && x.floor === 0);
// Blocked while overloaded and aligned: reopens instead of closing.
const bo = new Elevator();
openDoors(bo);
runUntil(bo, (x) => x.state === "doors_closing");
bo.go("doors_blocked");
bo.setLoad(ELEVATOR.capacityKg + 50);
runUntil(bo, (x) => x.state === "overload" || x.state === "doors_open");
bo.setLoad(80);
runUntil(bo, (x) => x.state === "idle_closed");

// --- holdDoors pauses dwell ----------------------------------------------------
const h = new Elevator();
openDoors(h);
h.holdDoors = true;
for (let t = 0; t < 10; t += DT) h.tick(DT);
assert.equal(h.state, "doors_open", "held doors stay open past dwell");
h.holdDoors = false;
runUntil(h, (x) => x.state === "idle_closed");

// --- go("arrived") unaligned refused; tick(Infinity) clamps like huge dt ---
const lv = new Elevator();
lv.requestFloor(1);
while (lv.state !== "leveling") lv.tick(DT);
assert.equal(lv.isAligned(), false, "leveling starts outside 2cm alignment");
assert.equal(lv.go("arrived"), false, "arrived refused unaligned (deadlock)");
runUntil(lv, (x) => x.state === "doors_open" && x.floor === 1);
const inf = new Elevator();
inf.requestFloor(5);
inf.tick(Infinity);
assert.ok(inf.positionM > 0, "tick(Infinity) clamps to 0.25s, not 0");
const huge = new Elevator();
huge.requestFloor(5);
huge.tick(1e9);
assert.equal(inf.positionM, huge.positionM, "Infinity == huge dt after clamp");

// --- Every accepted call is served (multi-call) ------------------------------
// Proved before the fix: pressing 5 then 3 (doors open, or mid-trip)
// silently dropped 5; the car ended idle_closed at 3. Now requests are
// remembered until their doors open, nearest first, deduped.
function stopsOf(e, seconds = 180) {
  const stops = [];
  for (let t = 0; t < seconds; t += DT)
    for (const ev of e.tick(DT)) if (ev === "doors_open") stops.push(e.floor);
  return stops;
}
{
  const a = new Elevator();
  a.requestFloor(0);
  while (a.state !== "doors_open") a.tick(DT);
  a.requestFloor(5); a.requestFloor(3); a.requestFloor(3); // dedupe
  assert.deepEqual(a.requestedFloors(), [3, 5], "both calls lit, deduped");
  assert.deepEqual(stopsOf(a), [3, 5], "doors-open presses both served");
  assert.deepEqual(a.requestedFloors(), [], "lights out after serving");
  assert.equal(a.state, "idle_closed");
}
{
  const b = new Elevator();
  b.requestFloor(5);
  stopsOf(b, 2);
  b.requestFloor(3); // stoppable on the way: inserted, 5 not dropped
  assert.deepEqual(stopsOf(b), [3, 5], "mid-trip insertion serves both");
}
{
  const c = new Elevator();
  c.requestFloor(2);
  while (c.state !== "leveling") c.tick(DT);
  c.requestFloor(5); // farther call must not skip the current stop
  assert.deepEqual(stopsOf(c), [2, 5], "farther call waits its turn");
}
{
  const d = new Elevator();
  d.requestFloor(5);
  stopsOf(d, 6); // well past floor 1, heading up
  d.requestFloor(1); d.requestFloor(0); // two reversal calls
  assert.deepEqual(stopsOf(d), [5, 1, 0], "both reversal calls served");
}


// Same-floor press during closing, then obstruction: call must survive
// until doors actually open (was deleted at reopen, car left without it).
{
  const e = new Elevator();
  e.requestFloor(0);
  runUntil(e, (x) => x.state === "doors_open");
  e.requestFloor(3);
  runUntil(e, (x) => x.state === "doors_closing");
  e.requestFloor(0); // rider at 0: reopen
  assert.ok(e.requestedFloors().includes(0), "reopen press keeps the call");
  assert.ok(e.go("doors_blocked"), "obstruction during reopen");
  assert.deepEqual(stopsOf(e, 120), [0, 3], "obstructed reopen still serves 0 then 3");
}
// Non-numeric floor (missing button value) must not NaN-poison the car.
{
  const e = new Elevator();
  for (const bad of [undefined, "abc", {}, null]) e.requestFloor(bad);
  assert.deepEqual(e.requestedFloors(), [], "non-numeric calls ignored");
  e.requestFloor(2);
  assert.deepEqual(stopsOf(e), [2], "car still works after non-numeric calls");
  assert.ok(Number.isFinite(e.positionM) && Number.isFinite(e.floor));
}

console.log("elevator.test.mjs OK");
