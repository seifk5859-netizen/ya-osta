// r156 live defects (quarter-hour check, seq770): engine would not
// start/move in gear 1 with fuel 12.1 after 11.4 s (clutch suspected),
// walking stayed speed 0 with taxi distance fixed at 2 m after F
// exit/re-enter, and energy fell 97% -> 68% while standing/waiting.
// Pure simulation + host-wiring pins; no live-play claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { driveBlockReason, energyDrainPerSecond, sequentialShift }
  from '../src/vehicles/drive-assist.mjs';
import { createVehicle, stepVehicle } from '../src/vehicles/driving.mjs';
import { createHeroController } from '../src/ui/touha/hero-controller.mjs';
import { createTouchInput, reduceTouchEvent, reduceModeSwitch,
  deriveDriveInput, deriveHeroInput } from '../src/ui/touha/touch-controls.mjs';

const root = new URL('..', import.meta.url);
const index = readFileSync(new URL('index.html', root), 'utf8');
const TAXI = { body: { wheelbase_m: 2.7 }, physics: { brake_mps2: 7.5,
  grip: 0.85, mass_kg: 1250, power_hp: 110, tank_liters: 45,
  top_speed_kmh: 160 } };

test('engine: gear 1 + fuel 12.1 + long wait, then gas moves (no hidden clutch/stall)', () => {
  // Host contract after r156: sequential shift pulse only, Shift is
  // run-only, waiting in gear never stalls, gas is throttle.
  const v = createVehicle(TAXI, { power_factor: 1 },
    { x: -3.45, z: 20, heading: 0, fuelLiters: 12.1 });
  const shift = sequentialShift(0, 1, 0, false);
  assert.equal(shift.gear, 1);
  let pulse = shift.clutchPulseS;
  // 11.4 s waiting in gear 1 before touching gas: guidance names the
  // engine state and the exact next step, and nothing stalls.
  const waitWhy = driveBlockReason({ gas: false, brake: false,
    handbrake: false, fuelLiters: 12.1, stalled: false,
    gearbox: 'manual', gear: 1, clutch: false, energy: 97, speed: 0 });
  assert.equal(waitWhy.blocked, false);
  assert.match(waitWhy.text, /المحرك داير على الغيار 1/);
  assert.match(waitWhy.text, /دوس بنزين/);
  assert.match(waitWhy.text, /Shift مش دبرياش/);
  for (let i = 0; i < Math.round(11.4 * 60); i++) {
    pulse = Math.max(0, pulse - 1 / 60);
    stepVehicle(v, { throttle: 0, steer: 0 }, 1 / 60);
  }
  assert.equal(v.speed, 0, 'still parked while waiting');
  assert.ok(v.fuelLiters > 11, `idle fuel ${v.fuelLiters} still present`);
  // Gas for 3 s (Shift held the whole time must not matter: host pins
  // below prove Shift is no longer wired as clutch).
  for (let i = 0; i < 180; i++)
    stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60);
  assert.ok(v.speed * 3.6 > 10, `speed ${v.speed * 3.6} km/h after gas`);
  assert.ok(Math.hypot(v.x + 3.45, v.z - 20) > 5, 'travelled metres');
  // Host wiring pins: no Shift-clutch, no stall-on-wait, engine state
  // named in the cluster, crank on gas in any gearbox.
  assert.doesNotMatch(index, /keys\.ShiftLeft \|\| keys\.ShiftRight \|\| touch\.clutch/);
  assert.doesNotMatch(index, /stallTimerS \+= dt/);
  assert.match(index, /fuelBefore156 > 0 && vehicle\.fuelLiters <= 0/); // only empty-tank stall remains
  assert.match(index, /محرك داير/);
  assert.match(index, /if \(engineStalled && gas\)/);
});

test('engine: every remaining blocker is named with its step', () => {
  const base = { gas: true, brake: false, handbrake: false,
    fuelLiters: 12.1, stalled: false, gearbox: 'manual', gear: 1,
    clutch: false, energy: 97, speed: 0 };
  assert.equal(driveBlockReason(base), null, 'healthy gear 1 + gas: no banner');
  assert.match(driveBlockReason({ ...base, brake: true }).text, /الفرامل مدوسة مع البنزين/);
  assert.match(driveBlockReason({ ...base, clutch: true }).text, /زر 🦶/);
  assert.match(driveBlockReason({ ...base, clutch: true }).text, /Shift للجري بس/);
  assert.match(driveBlockReason({ ...base, pedBlocked: true }).text, /حد واقف قدام العربية/);
  assert.match(driveBlockReason({ ...base, gas: false, gear: 0 }).text, /المحرك داير والفتيس على المور N/);
  assert.match(driveBlockReason({ ...base, gas: false, clutch: true }).text, /سيّب زر الدبرياش/);
  assert.match(index, /pedBlocked:/);
  assert.match(index, /lastPedBlockAt/);
});

test('walk: exit spot -> forward actually moves, speed and taxi distance change', () => {
  const ctl = createHeroController({});
  // Spawn taxi (-3.45,20) heading pi; driver-door exit (-1.9,20.25),
  // hero/camera heading 0 = forward +Z (host exitSpot contract).
  ctl.hero.x = -1.9; ctl.hero.z = 20.25; ctl.hero.heading = 0;
  assert.equal(ctl.setMode('foot').ok, true);
  const taxi = { obb: true, cx: -3.45, cz: 20, fx: 0, fz: 1,
    sx: -1, sz: 0, halfLen: 2.35, halfWidth: 0.95, vx: 0, vz: 0 };
  const median = { minX: -1.2, maxX: 1.2, minZ: -190, maxZ: 190 };
  const dist0 = Math.hypot(ctl.hero.x + 3.45, ctl.hero.z - 20);
  assert.ok(dist0 > 1.5 && dist0 < 2.2, `exit distance ${dist0} ~2 m`);
  let r;
  for (let i = 0; i < 180; i++)
    r = ctl.step(1 / 60, { keyboard: { x: 0, z: 1, run: false },
      cameraYaw: 0, colliders: [median], dynamicColliders: [taxi],
      canRun: true });
  assert.ok(r.speed > 1.2, `walk speed ${r.speed} m/s, not 0`);
  assert.ok(Math.round(r.speed * 3.6) >= 4, 'HUD walk km/h nonzero');
  const dist1 = Math.hypot(ctl.hero.x + 3.45, ctl.hero.z - 20);
  assert.ok(dist1 > dist0 + 2.5, `taxi distance ${dist0} -> ${dist1} m`);
  // Direction/camera: forward input at cameraYaw pi/2 walks +X and the
  // body heading turns to face it (camera stays behind that heading).
  const ctl2 = createHeroController({});
  ctl2.setMode('foot');
  for (let i = 0; i < 180; i++)
    ctl2.step(1 / 60, { keyboard: { x: 1, z: 0, run: false },
      cameraYaw: Math.PI / 2, colliders: [], dynamicColliders: [],
      canRun: true });
  assert.ok(ctl2.hero.x > 3, `walked +X to ${ctl2.hero.x}`);
  assert.ok(Math.abs(ctl2.hero.heading - Math.PI / 2) < 0.2,
    `heading ${ctl2.hero.heading} faces travel direction`);
  // Host wiring pins: immediate mode sync on toggle + per-frame
  // self-heal + held-key repeat revival + truthful diagnostic state.
  assert.match(index, /slice\?\.setMode\?\.\('foot'\)/);
  assert.match(index, /slice\?\.setMode\?\.\('drive'\)/);
  assert.match(index, /slice\.heroCtl\.mode !== heroMode/);
  assert.match(index, /keys\[e\.code\] = true; \/\/ r156 repeat/);
  assert.match(index, /heroDistTaxiM/);
});

test('walk/drive touch: held shared pedal survives mode switch, clutch does not', () => {
  const st = createTouchInput();
  reduceTouchEvent(st, { type: 'down', control: 'gas', pointerId: 7 });
  reduceTouchEvent(st, { type: 'down', control: 'clutch', pointerId: 8 });
  assert.equal(deriveDriveInput(st).gas, true);
  assert.equal(deriveDriveInput(st).clutch, true);
  reduceModeSwitch(st); // drive -> foot with fingers still down
  assert.equal(deriveHeroInput(st, 0).z, 1, 'forward still held on foot');
  assert.equal(deriveDriveInput(st).clutch, false, 'hidden clutch cleared');
  reduceModeSwitch(st); // foot -> drive
  assert.equal(deriveDriveInput(st).gas, true, 'gas still held driving');
});

test('energy: standing/waiting drains zero; only actual work drains', () => {
  const drain = (s, seconds) => energyDrainPerSecond(s) * seconds;
  // The reported defect: ~15 min standing/waiting must not bleed.
  assert.equal(drain({ mode: 'drive', speed: 0 }, 900), 0);
  assert.equal(drain({ mode: 'foot', speed: 0 }, 900), 0);
  assert.equal(drain({ mode: 'foot', speed: 0.05 }, 900), 0);
  // Work rates are bounded and ordered run > walk > drive > idle.
  const drive = drain({ mode: 'drive', speed: 8 }, 900);
  const walk = drain({ mode: 'foot', speed: 1.4 }, 900);
  const run = drain({ mode: 'foot', speed: 4.2 }, 900);
  assert.ok(drive > 0 && drive <= 15, `15 min driving drains ${drive}%`);
  assert.ok(walk > drive && walk <= 20, `15 min walking drains ${walk}%`);
  assert.ok(run > walk && run <= 60, `15 min running drains ${run}%`);
  // Host uses the activity helper, not the old flat bleed.
  assert.match(index, /energyDrainPerSecond\(\{ mode: heroMode/);
  assert.doesNotMatch(index, /game\.energy - dt \* \.06/);
});
