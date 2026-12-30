// Run: node tools/test_vehicles.mjs  (from repo root)
import { readFileSync } from "node:fs";
import {
  createVehicle, stepVehicle, kmh, setLoad, refuel,
  serializeVehicle, restoreVehicle, dashboard, engineAudio,
} from "../src/vehicles/driving.mjs";

const data = JSON.parse(readFileSync(new URL("../data/vehicles.json", import.meta.url)));
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };
const drive = (v, input, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) stepVehicle(v, input, 1 / 60); return v; };

const taxi = () => createVehicle(data.classes.taxi_sedan, data.fuel.petrol92);

let v = drive(taxi(), { throttle: 1 }, 10);
check("taxi accelerates past 60 km/h in 10s", kmh(v) > 60);
check("odometer and fuel move", v.odometerM > 100 && v.fuelLiters < 20);

v = drive(taxi(), { throttle: 1 }, 60);
check("top speed respected", kmh(v) <= data.classes.taxi_sedan.physics.top_speed_kmh);

v = drive(taxi(), { throttle: 1 }, 5);
const beforeBrake = v.speed;
drive(v, { brake: 1 }, 5);
check("brake stops without reversing", beforeBrake > 5 && v.speed === 0);

v = drive(taxi(), { reverse: 1 }, 5);
check("reverse capped near -15 km/h", v.speed < -1 && v.speed >= -4.2 && v.gear === -1);

const right = drive(taxi(), { throttle: 0.6, steer: 1 }, 4);
const left = drive(taxi(), { throttle: 0.6, steer: -1 }, 4);
// Heading wraps to [-PI, PI], so assert on where the car actually went.
check("steering turns both ways", right.x > 5 && left.x < -5 &&
  Math.abs(right.heading) <= Math.PI && Math.abs(left.heading) <= Math.PI);

const bus = drive(createVehicle(data.classes.bus, data.fuel.petrol80), { throttle: 1 }, 10);
const cab = drive(taxi(), { throttle: 1 }, 10);
check("bus accelerates slower than taxi", bus.speed < cab.speed);

const gas = drive(createVehicle(data.classes.taxi_sedan, data.fuel.gas), { throttle: 1 }, 10);
check("gas is weaker than petrol92 (economy tradeoff)", gas.speed < cab.speed);

// Determinism: one 0.25s step equals fifteen 1/60 steps.
const a = taxi(), b = taxi();
stepVehicle(a, { throttle: 1, steer: 0.3 }, 0.25);
for (let i = 0; i < 15; i++) stepVehicle(b, { throttle: 1, steer: 0.3 }, 1 / 60);
check("fixed substeps are frame-rate independent", Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.speed - b.speed) < 1e-9);

v = taxi();
stepVehicle(v, { throttle: NaN, steer: Infinity, brake: undefined }, NaN);
check("NaN/Infinity input sanitized", Number.isFinite(v.speed) && Number.isFinite(v.x));

v = createVehicle(data.classes.taxi_sedan, data.fuel.petrol92, { fuelLiters: 0 });
drive(v, { throttle: 1 }, 3);
check("empty tank means no power", v.speed === 0);

v = drive(taxi(), { reverse: 1 }, 10);
check("reverse burns fuel", v.fuelLiters < 19.995);

v = drive(taxi(), { throttle: 1, brake: 1 }, 180);
check("jam creeping overheats and cuts power", v.overheated && v.engineTempC > 115);

v = drive(taxi(), { throttle: 0.7 }, 180);
check("cruising does not overheat", !v.overheated && v.engineTempC < 110);

// Round 2: load, slope, wear, handbrake yaw, tank/refuel, save/restore, HUD.
const loaded = drive(setLoad(taxi(), 600), { throttle: 1 }, 10);
check("passenger load slows acceleration", loaded.speed < cab.speed);
// Same starting speed for both: braking room must not conflate launch pace.
const loadedBrake = setLoad(restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92,
  { speed: 15, fuelLiters: 20 }), 600);
const emptyBrake = restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92,
  { speed: 15, fuelLiters: 20 });
const loadedStopM = (() => { const o = loadedBrake.odometerM; drive(loadedBrake, { brake: 1 }, 5); return loadedBrake.odometerM - o; })();
const emptyStopM = (() => { const o = emptyBrake.odometerM; drive(emptyBrake, { brake: 1 }, 5); return emptyBrake.odometerM - o; })();
check("loaded car needs more room to stop", loadedStopM > emptyStopM && loadedBrake.speed === 0);

v = drive(taxi(), { grade: 0.15 }, 3);
check("car rolls back on a slope with no brake", v.speed < -1);
v = drive(taxi(), { grade: 0.15, brake: 1 }, 3);
check("held brake holds the car on a slope", v.speed === 0 && v.x === 0);
const uphill = drive(taxi(), { throttle: 1, grade: 0.12 }, 10);
check("uphill is slower than flat", uphill.speed < cab.speed && uphill.speed > 0);

const worn = drive(createVehicle(data.classes.taxi_sedan, data.fuel.petrol92, { wear: 1 }), { throttle: 1 }, 10);
check("full wear cuts power", worn.speed < cab.speed);

const driftBase = drive(taxi(), { throttle: 1 }, 4);
const drift = restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92, serializeVehicle(driftBase));
const gripTurn = restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92, serializeVehicle(driftBase));
drive(drift, { steer: 1, handbrake: true }, 1);
drive(gripTurn, { steer: 1 }, 1);
check("handbrake turns the car harder", Math.abs(drift.heading) > Math.abs(gripTurn.heading) * 1.3 && drift.skidding);

v = createVehicle(data.classes.taxi_sedan, data.fuel.gas, { fuelLiters: 40 });
const fill = refuel(v, 100, 10);
check("refuel stops at tank capacity and prices by fuel", v.fuelLiters === 45 && fill.addedLiters === 5 && Math.abs(fill.cost - 5 * 10 * 0.55) < 1e-9);
check("fuel in createVehicle is clamped to tank",
  createVehicle(data.classes.delivery_motorbike, data.fuel.petrol92).fuelLiters === 12);

const saved = serializeVehicle(drive(taxi(), { throttle: 1, steer: 0.2 }, 3));
const restored = restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92, saved);
check("save/restore round-trips state", Math.abs(restored.x - saved.x) < 1e-9 && restored.fuelLiters === saved.fuelLiters);
const corrupted = restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92,
  { x: NaN, speed: Infinity, fuelLiters: 9999, wear: 7, loadKg: -50, engineTempC: 999 });
check("corrupted save is sanitized, not NaN",
  Number.isFinite(corrupted.x) && corrupted.fuelLiters === 45 && corrupted.wear === 1 &&
  corrupted.loadKg === 0 && corrupted.engineTempC === 130);

v = drive(taxi(), { throttle: 1 }, 5);
const dash = dashboard(v), audio = engineAudio(v);
check("dashboard and engine audio contracts", dash.speedKmh === kmh(v) && dash.fuelFraction > 0 &&
  dash.fuelFraction <= 1 && audio.rpm > 900 && audio.load === 1);
const dead = createVehicle(data.classes.taxi_sedan, data.fuel.petrol92, { fuelLiters: 0 });
drive(dead, { throttle: 1 }, 1);
check("empty tank means engine off in audio", engineAudio(dead).rpm === 0);

// Round 3: opposing-pedal braking, idle burn, engine-off cooling,
// restore/dashboard consistency, bounded heading.
v = drive(taxi(), { throttle: 1 }, 6);
const fwdSpeed = v.speed;
drive(v, { reverse: 1 }, 2);
const brakedSpeed = v.speed;
drive(v, { reverse: 1 }, 2);
check("reverse pedal brakes a moving car, then reverses",
  fwdSpeed > 15 && brakedSpeed < fwdSpeed - 10 && v.speed < 0);
v = drive(taxi(), { reverse: 1 }, 5);
drive(v, { throttle: 1 }, 2);
check("throttle stops a rollback and pulls away", v.speed > 0);

v = taxi();
const idleFuel0 = v.fuelLiters;
drive(v, {}, 600);
check("idling burns fuel (~0.6 L/h)", idleFuel0 - v.fuelLiters > 0.05 &&
  idleFuel0 - v.fuelLiters < 0.2 && v.speed === 0);

v = createVehicle(data.classes.taxi_sedan, data.fuel.petrol92,
  { fuelLiters: 0, engineTempC: 40 });
drive(v, {}, 60);
check("empty tank never warms the engine", v.engineTempC <= 40.01 && v.rpm === 0);
v = createVehicle(data.classes.taxi_sedan, data.fuel.petrol92,
  { fuelLiters: 0, engineTempC: 120 });
drive(v, {}, 60);
check("engine off cools down from overheating", v.engineTempC < 115 && !v.overheated);

const restoredHot = restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92,
  { speed: -3, engineTempC: 125, fuelLiters: 10 });
check("restored dashboard agrees before first step",
  dashboard(restoredHot).gear === -1 && dashboard(restoredHot).overheated &&
  engineAudio(restoredHot).rpm >= 900);

v = drive(taxi(), { throttle: 0.5, steer: 1 }, 600);
check("heading stays bounded while circling",
  Math.abs(v.heading) <= Math.PI && Number.isFinite(v.x) && Number.isFinite(v.z));

// Round 4: proportional slope hold, partial fuelSpec, null input/opts.
v = drive(taxi(), { handbrake: true, grade: 0.2 }, 5);
check("handbrake alone holds on a slope, no creep", v.speed === 0 && v.z === 0);
v = drive(taxi(), { brake: 0.3, grade: 0.2 }, 5);
check("light brake that can overpower the slope holds", v.speed === 0 && v.z === 0);
v = drive(taxi(), { brake: 0.1, grade: 0.35 }, 5);
check("brake too weak for the slope still creeps back", v.speed < -0.5);

const partialFuel = createVehicle(data.classes.taxi_sedan, {});
check("partial fuelSpec defaults factors to 1, not clamp floors",
  refuel(partialFuel, 10, 10).cost === 100 &&
  drive(createVehicle(data.classes.taxi_sedan, {}), { throttle: 1 }, 10).speed > 20);

v = taxi();
stepVehicle(v, null, 1 / 60);
check("null input frame does not crash",
  Number.isFinite(v.speed) &&
  createVehicle(data.classes.taxi_sedan, data.fuel.petrol92, null).fuelLiters === 20);

// Round 5: fuel-gated reverse, dead-engine pedal braking, refuel restart,
// torque-limited launch, reverse wear.
v = drive(createVehicle(data.classes.taxi_sedan, data.fuel.petrol92, { fuelLiters: 0 }),
  { reverse: 1 }, 3);
check("empty tank cannot reverse either", v.speed === 0 && v.rpm === 0);
v = restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92, { speed: -3, fuelLiters: 0 });
drive(v, { throttle: 1 }, 2);
check("dead-engine throttle brakes rollback without driving", v.speed === 0);
v = restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92, { speed: 10, fuelLiters: 0 });
drive(v, { reverse: 1 }, 3);
check("dead-engine reverse brakes without reversing", v.speed === 0);

v = createVehicle(data.classes.taxi_sedan, data.fuel.petrol92, { fuelLiters: 0 });
refuel(v, 10, 10);
check("refuelling a dead car restarts rpm/audio at once",
  v.rpm === 900 && engineAudio(v).rpm === 900);

const timeTo60 = (cls) => {
  const car = createVehicle(cls, data.fuel.petrol92, { fuelLiters: cls.physics.tank_liters });
  for (let t = 0; t < 60; t += 1 / 60) { stepVehicle(car, { throttle: 1 }, 1 / 60); if (car.speed >= 16.67) return t; }
  return Infinity;
};
const taxi60 = timeTo60(data.classes.taxi_sedan), micro60 = timeTo60(data.classes.microbus);
check("launch is torque-limited, not grip-limited (taxi/microbus 0-60)",
  taxi60 > 5 && taxi60 < 12 && micro60 > taxi60 && micro60 < 15);

v = drive(taxi(), { reverse: 1 }, 60);
check("reversing wears the engine too", v.wear > 0);

// Round 6: brake priority (no creep through a held brake), both-pedals
// hold, infinite dt cap, top-speed rpm, fuel-scaled restore cap.
v = drive(taxi(), { throttle: 1, brake: 1 }, 5);
check("full brake holds against full throttle, engine still heats",
  v.speed === 0 && v.z === 0 && v.engineTempC > 71);
v = drive(taxi(), { reverse: 1, brake: 1 }, 5);
check("full brake holds against reverse", v.speed === 0 && v.z === 0);
v = drive(taxi(), { throttle: 0.5, brake: 0.5 }, 5);
check("half brake holds half throttle exactly", v.speed === 0 && v.z === 0);
v = drive(taxi(), { throttle: 1, handbrake: true }, 5);
check("handbrake holds against throttle at a standstill", v.speed === 0 && v.z === 0);
v = drive(taxi(), { throttle: 1, reverse: 1, grade: 0.2 }, 5);
check("both pedals brake to a hold, even on a slope", v.speed === 0 && v.z === 0);

const infA = taxi(), infB = taxi();
stepVehicle(infA, { throttle: 1 }, Infinity);
stepVehicle(infB, { throttle: 1 }, 0.25);
check("infinite dt caps at the hitch limit, not zero",
  infA.speed > 0 && Math.abs(infA.speed - infB.speed) < 1e-9);

v = drive(taxi(), { throttle: 1 }, 120);
check("rpm stays high at top speed, no band wrap to idle",
  kmh(v) >= 159 && v.gear === 5 && v.rpm > 4000);

v = restoreVehicle(data.classes.taxi_sedan, data.fuel.gas, { speed: 44.4, fuelLiters: 20 });
const gasRestoredKmh = v.speed * 3.6;
stepVehicle(v, {}, 1 / 60);
check("gas restore clamps to the gas top speed, no first-step drop",
  gasRestoredKmh <= 144.1 && Math.abs(v.speed * 3.6 - gasRestoredKmh) < 1);

// Round 7: braking systems do not stack, engine braking, heavy-vehicle
// grade launch, reverse power factors, both-pedals rpm/wear, Infinity clamp.
const stopDist = (input) => {
  const car = restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92,
    { speed: 20, fuelLiters: 20 });
  for (let t = 0; t < 10 && car.speed > 0; t += 1 / 60) stepVehicle(car, input, 1 / 60);
  return car.odometerM;
};
check("brake systems do not stack past grip (reverse+brake, brake+handbrake)",
  Math.abs(stopDist({ reverse: 1, brake: 1 }) - stopDist({ brake: 1 })) < 1 &&
  Math.abs(stopDist({ brake: 1, handbrake: true }) - stopDist({ brake: 1 })) < 1 &&
  stopDist({ brake: 1 }) > 20);

const coastDist = (fuelLiters) => {
  const car = restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92,
    { speed: 27.8, fuelLiters });
  let t = 0;
  while (car.speed > 0 && t < 300) { stepVehicle(car, {}, 1 / 60); t += 1 / 60; }
  return { t, dist: car.odometerM };
};
const liveCoast = coastDist(20), deadCoast = coastDist(0);
check("lifting off engine-brakes; dead engine coasts longer",
  liveCoast.t < 90 && liveCoast.dist < 1000 && deadCoast.dist > liveCoast.dist * 1.5);

v = drive(createVehicle(data.classes.bus, data.fuel.petrol80,
  { fuelLiters: 100, loadKg: 4000 }), { throttle: 1, grade: 0.1 }, 5);
check("loaded bus climbs a 10% grade instead of sitting revving",
  v.speed > 1.5 && v.z > 3);
v = drive(createVehicle(data.classes.truck, data.fuel.petrol80,
  { fuelLiters: 100, loadKg: 8000 }), { throttle: 1, grade: 0.1 }, 5);
check("loaded truck climbs a 10% grade too", v.speed > 1.5 && v.z > 3);
// Documented limit, not an accident: loaded heavy holds on 20% at full
// throttle (no rollback) but does not climb it from a standstill.
v = drive(createVehicle(data.classes.bus, data.fuel.petrol80,
  { fuelLiters: 100, loadKg: 4000 }), { throttle: 1, grade: 0.2 }, 5);
check("loaded bus holds on 20% grade, documented no-climb limit",
  Math.abs(v.speed) < 0.1 && Math.abs(v.z) < 0.5);

const hotReverse = drive(createVehicle(data.classes.taxi_sedan, data.fuel.petrol92,
  { fuelLiters: 20, engineTempC: 125 }), { reverse: 1 }, 2);
const coolReverse = drive(taxi(), { reverse: 1 }, 2);
check("overheating cuts reverse power like forward power",
  coolReverse.speed < -3.5 && hotReverse.speed > -2.5 && hotReverse.speed < 0);

const bothPedalsCar = drive(taxi(), { throttle: 1, reverse: 1 }, 2);
const throttleOnlyCar = drive(taxi(), { throttle: 1, brake: 1 }, 2);
check("both pedals rev/wear as one engine, not 1.5",
  bothPedalsCar.rpm <= 2300 &&
  Math.abs(bothPedalsCar.wear - throttleOnlyCar.wear) < 1e-9);

v = createVehicle(data.classes.taxi_sedan, data.fuel.petrol92, { fuelLiters: 10 });
const fillUp = refuel(v, Infinity, 10);
setLoad(v, Infinity);
check("Infinity clamps to the bound (refuel fills, setLoad maxes)",
  v.fuelLiters === 45 && fillUp.addedLiters === 35 &&
  v.loadKg === data.classes.taxi_sedan.physics.mass_kg);
const infInput = drive(taxi(), { throttle: Infinity, steer: Infinity }, 3);
const fullInput = drive(taxi(), { throttle: 1, steer: 1 }, 3);
check("Infinity input equals full input, not zero input",
  Math.abs(infInput.speed - fullInput.speed) < 1e-9 &&
  Math.abs(infInput.x - fullInput.x) < 1e-9);

// Round 8: engine braking is one of the max() braking systems (a light
// brake must never stop longer than lifting off), it works in reverse,
// load scales it, corrupt setLoad keeps the load, frame-rate honesty.
const stopFrom = (speed, input, fuelLiters = 20) => {
  const car = restoreVehicle(data.classes.taxi_sedan, data.fuel.petrol92,
    { speed, fuelLiters });
  let t = 0;
  while (car.speed !== 0 && t < 300) { stepVehicle(car, input, 1 / 60); t += 1 / 60; }
  return { t, dist: car.odometerM };
};
check("light brake never stops longer than lifting off",
  stopFrom(27.8, { brake: 0.05 }).dist <= stopFrom(27.8, {}).dist + 1 &&
  stopFrom(27.8, { reverse: 0.05 }).dist <= stopFrom(27.8, {}).dist + 1 &&
  stopFrom(20, { brake: 1 }).dist > 20);
const reverseCoast = stopFrom(-4.2, {});
const deadReverseCoast = stopFrom(-4.2, {}, 0);
check("lifting off reverse engine-brakes; dead engine rolls farther",
  reverseCoast.dist < 30 && reverseCoast.t < 20 &&
  deadReverseCoast.dist > reverseCoast.dist * 1.5);
const loadedCoastCar = setLoad(restoreVehicle(data.classes.taxi_sedan,
  data.fuel.petrol92, { speed: 27.8, fuelLiters: 20 }), 600);
for (let t = 0; t < 300 && loadedCoastCar.speed > 0; t += 1 / 60)
  stepVehicle(loadedCoastCar, {}, 1 / 60);
check("loaded car coasts farther than empty (engine braking scales)",
  loadedCoastCar.odometerM > liveCoast.dist);
v = setLoad(taxi(), 600);
setLoad(v, NaN); setLoad(v, undefined);
const keptLoad = v.loadKg;
setLoad(v, -50);
check("corrupt setLoad keeps current load, finite value still sets it",
  keptLoad === 600 && v.loadKg === 0);
const hz60 = taxi(), hz144 = taxi();
for (let i = 0; i < 60; i++) stepVehicle(hz60, { throttle: 1, steer: 0.5 }, 1 / 60);
for (let i = 0; i < 144; i++) stepVehicle(hz144, { throttle: 1, steer: 0.5 }, 1 / 144);
check("60Hz and 144Hz hosts stay near-identical (not bit-identical)",
  Math.abs(hz60.x - hz144.x) < 0.01 && Math.abs(hz60.z - hz144.z) < 0.03 &&
  Math.abs(hz60.speed - hz144.speed) < 0.01);

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
