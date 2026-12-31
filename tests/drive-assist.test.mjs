// Slice B: car won't move / cockpit eye / truck-blocked camera.
// Pure simulation only — no DOM, no THREE, no claim of live play.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sequentialShift, driveBlockReason, obbOverlaps, findSafeSpot,
  cockpitEye, requiredCameraY } from '../src/vehicles/drive-assist.mjs';
import { createVehicle, stepVehicle } from '../src/vehicles/driving.mjs';

const TAXI = { body: { wheelbase_m: 2.7 }, physics: { brake_mps2: 7.5,
  grip: 0.85, mass_kg: 1250, power_hp: 110, tank_liters: 45,
  top_speed_kmh: 160 } };
const freshCar = (fuelLiters = 36) =>
  createVehicle(TAXI, { power_factor: 1 }, { x: 0, z: 0, heading: 0, fuelLiters });

test('manual: one-pointer sequential shift N->1->2 without holding clutch', () => {
  let gear = 0; // manual at standstill starts in N (host applyQuality)
  const up1 = sequentialShift(gear, 1, 0, false);
  assert.equal(up1.gear, 1);
  assert.ok(up1.clutchPulseS > 0, 'gear tap alone engages a clutch pulse');
  gear = up1.gear;
  const up2 = sequentialShift(gear, 1, 3, false);
  assert.equal(up2.gear, 2);
  const down = sequentialShift(up2.gear, -1, 3, false);
  assert.equal(down.gear, 1);
  // Holding the real clutch still shifts, with no pulse needed.
  assert.equal(sequentialShift(1, 1, 3, true).clutchPulseS, 0);
  // Reverse only from standstill; limits clamp.
  assert.equal(sequentialShift(0, -1, 2, false).rejected, 'reverse-moving');
  assert.equal(sequentialShift(0, -1, 0, false).gear, -1);
  assert.equal(sequentialShift(5, 1, 30, false).rejected, 'limit');
});

test('simulation: manual after sequential shift + gas actually moves', () => {
  const v = freshCar();
  const { gear, clutchPulseS } = sequentialShift(0, 1, 0, false);
  assert.equal(gear, 1);
  // Host contract: throttle is cut only during the clutch pulse, then
  // drive re-engages on its own. Simulate 3 s at 60 Hz that way.
  let pulse = clutchPulseS;
  for (let i = 0; i < 180; i++) {
    pulse = Math.max(0, pulse - 1 / 60);
    stepVehicle(v, { throttle: pulse > 0 ? 0 : 1, steer: 0 }, 1 / 60);
  }
  assert.ok(v.speed * 3.6 > 10, `speed ${v.speed * 3.6} km/h after 3 s`);
  assert.ok(Math.hypot(v.x, v.z) > 5, 'car travelled metres, not frozen');
});

test('simulation: automatic D + gas moves; handbrake is the named blocker', () => {
  const v = freshCar();
  for (let i = 0; i < 180; i++) stepVehicle(v, { throttle: 1 }, 1 / 60);
  assert.ok(v.speed * 3.6 > 10, `auto speed ${v.speed * 3.6} km/h`);
  const held = freshCar();
  for (let i = 0; i < 180; i++)
    stepVehicle(held, { throttle: 1, handbrake: true }, 1 / 60);
  assert.equal(held.speed, 0, 'handbrake latch really does hold the car');
  const why = driveBlockReason({ gas: true, handbrake: true, fuelLiters: 36,
    gearbox: 'auto', gear: 1, energy: 80 });
  assert.equal(why.blocked, true);
  assert.match(why.text, /فرامل اليد/);
});

test('block reasons: fuel / stalled / N / clutch named; energy 0 never blocks', () => {
  const base = { gas: true, handbrake: false, fuelLiters: 36,
    gearbox: 'auto', gear: 1, energy: 80 };
  assert.equal(driveBlockReason(base), null);
  assert.match(driveBlockReason({ ...base, fuelLiters: 0 }).text, /البنزين/);
  assert.match(driveBlockReason({ ...base, stalled: true }).text, /مبطّلة/);
  assert.match(driveBlockReason({ ...base, gearbox: 'manual', gear: 0 }).text, /المور N/);
  assert.match(driveBlockReason({ ...base, gearbox: 'manual', clutch: true }).text, /الدبرياش/);
  const hungry = driveBlockReason({ ...base, energy: 0 });
  assert.equal(hungry.blocked, false, 'restored 0% energy cannot trap the car');
  assert.match(hungry.text, /هتمشي/);
  assert.equal(driveBlockReason({ ...base, gas: false }), null);
});

test('safe restore: taxi half over a median relocates to a free spot', () => {
  const median = [{ minX: -0.9, maxX: 0.9, minZ: -30, maxZ: 30, kind: 'median' }];
  // Half over the median, heading south (pi) like the live session.
  assert.equal(obbOverlaps(0.4, 5, Math.PI, median), true);
  const safe = findSafeSpot(0.4, 5, Math.PI, median,
    { minX: -186, maxX: 186, minZ: -190, maxZ: 186 });
  assert.equal(safe.moved, true);
  assert.equal(obbOverlaps(safe.x, safe.z, Math.PI, median), false);
  // A valid parking spot is left exactly where the save put it.
  const ok = findSafeSpot(-3.5, 26, Math.PI, median);
  assert.deepEqual(ok, { x: -3.5, z: 26, moved: false });
  // Inside a building collider also escapes.
  const building = [{ minX: 10, maxX: 30, minZ: 10, maxZ: 30, kind: 'building' }];
  const out = findSafeSpot(20, 20, 0, building);
  assert.equal(out.moved, true);
  assert.equal(obbOverlaps(out.x, out.z, 0, building), false);
});

test('cockpit eye: driver seat, mirror off-axis, wheel in lower frame', () => {
  // Heading pi (south): driver sits on the east side, eye above seat.
  const eye = cockpitEye(Math.PI);
  assert.ok(Math.abs(eye.dx - 0.38) < 0.01, `dx ${eye.dx}`);
  assert.ok(Math.abs(eye.dz - 0.16) < 0.01, `dz ${eye.dz}`);
  assert.equal(eye.y, 1.17);
  // Local frame: eye (-0.38,1.17,-0.16), mirror (0,1.32,-0.42),
  // steering wheel centre (-0.38,0.92,-0.48) radius 0.19.
  const mirrorAngle = Math.atan2(0 - -0.38, -0.16 - -0.42) * 180 / Math.PI;
  assert.ok(mirrorAngle > 35, `mirror ${mirrorAngle}deg off-axis, not centre`);
  const wheelDrop = Math.atan2(1.17 - (0.92 + 0.19), -0.16 - -0.48) * 180 / Math.PI;
  assert.ok(wheelDrop > 5 && wheelDrop < 31,
    `wheel rim top ${wheelDrop}deg below eye line: visible, not blocking`);
});

test('camera: lift over truck/low body instead of shortening to its face', () => {
  // Chase cam 7.4 m back, 3.0 m up; truck (3.0 m) midway behind taxi.
  const truck = requiredCameraY({ camY: 3.0, targetY: 1.0, hitT: 3.7, back: 7.4, top: 3.0, maxY: 4.8 });
  assert.ok(truck.y > 3.0, `lifted to ${truck.y}`);
  const sight = 1.0 + (truck.y - 1.0) * (3.7 / 7.4);
  assert.ok(sight >= 3.0 || truck.side, 'sight line clears or side offset asked');
  // Low sedan (1.45 m) close behind, close cam 6.0/2.2: line of sight
  // used to pass through it; now it lifts enough to clear.
  const sedan = requiredCameraY({ camY: 2.2, targetY: 1.0, hitT: 3.0, back: 6.0, top: 1.45, maxY: 4.8 });
  assert.ok(1.0 + (sedan.y - 1.0) * 0.5 >= 1.45 + 0.25 - 1e-9);
  // Blocker right at the camera: side offset, not a 20 m crane shot.
  const near = requiredCameraY({ camY: 3.0, targetY: 1.0, hitT: 7.0, back: 7.4, top: 3.0, maxY: 4.8 });
  assert.equal(near.side, false); // near camera = sight line already high
  const atTaxi = requiredCameraY({ camY: 3.0, targetY: 1.0, hitT: 0.6, back: 7.4, top: 3.0, maxY: 4.8 });
  assert.equal(atTaxi.side, true, 'truck glued to taxi: offset sideways');
  assert.ok(atTaxi.y <= 4.8);
  // Nothing blocking / degenerate input: unchanged.
  assert.deepEqual(requiredCameraY({ camY: 3, hitT: 9, back: 7.4, top: 3 }),
    { y: 3, side: false });
});
