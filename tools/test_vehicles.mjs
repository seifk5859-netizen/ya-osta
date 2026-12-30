// Run: node tools/test_vehicles.mjs  (from repo root)
import { readFileSync } from "node:fs";
import { createVehicle, stepVehicle, kmh } from "../src/vehicles/driving.mjs";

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
check("steering turns both ways", right.heading > 0.1 && left.heading < -0.1);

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

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
