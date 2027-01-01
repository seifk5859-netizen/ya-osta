// Slice B: car won't move / cockpit eye / truck-blocked camera.
// Pure simulation only — no DOM, no THREE, no claim of live play.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sequentialShift, driveBlockReason, rpmPaint, wallImpactDamage, trafficImpactDamage, impactEvent, blockedContactSpeed, trafficContactSpeed, obbOverlaps, findSafeSpot,
  obbOnAsphalt, cockpitEye, requiredCameraY, pedBlocksDrive,
  pedClearanceBlock, pedBrakeSpeed, PED_SAFE_SIDE, pedBrakeDecel,
  pedStopDistance, pedDetectionReach, PED_STOP_MARGIN, pedBrakeHoldPosition, pedNearMiss,
  pedEnteringCorridor, pedStopTime, nextWalkerVelocity, WALKER_VEL_CAP_MS,
  pedEmergencyStep, PED_EMERGENCY_FLOOR_M, PED_PREDICT_FLOOR_M,
  pedThrottleHeld, nextPedThrottleScale, pedThrottleScaleFor, PED_THROTTLE_RETURN_PER_S } from '../src/vehicles/drive-assist.mjs';
import { createVehicle, stepVehicle, restoreVehicle, engineAudio, dashboard, nextAutoHold, refuel } from '../src/vehicles/driving.mjs';
import { planCity } from '../src/city/city.mjs';
import { planMedian } from '../src/roads/median.mjs';
import { planMedianLamps } from '../src/roads/lamps.mjs';
import { guardPalms, PALMS } from '../src/roads/palms.mjs';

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
  assert.equal(driveBlockReason({ ...base, stalled: true }), null,
    'r157: automatic cannot stall; a manual stall latch never blocks D');
  assert.match(driveBlockReason({ ...base, gearbox: 'manual', stalled: true }).text, /مبطّلة/);
  assert.match(driveBlockReason({ ...base, gearbox: 'manual', gear: 0 }).text, /المور N/);
  assert.match(driveBlockReason({ ...base, gearbox: 'manual', clutch: true }).text, /الدبرياش/);
  const hungry = driveBlockReason({ ...base, energy: 0 });
  assert.equal(hungry.blocked, false, 'restored 0% energy cannot trap the car');
  assert.match(hungry.text, /هتمشي/);
  assert.equal(driveBlockReason({ ...base, gas: false }), null);
  // Stalled speaks before any pedal (r120 live play, seq686: gear 1 +
  // «محرك مطفي» with no start instruction on screen).
  const dead = driveBlockReason({ ...base, gas: false, stalled: true,
    gearbox: 'manual', gear: 1 });
  assert.equal(dead.blocked, true);
  assert.match(dead.text, /مبطّلة/);
  assert.match(dead.text, /دوس بنزين/);
  assert.match(driveBlockReason({ ...base, gas: false, stalled: true,
    fuelLiters: 0 }).text, /البنزين خلص/);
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
  assert.ok(Math.abs(eye.dz - -0.16) < 0.01, `dz ${eye.dz}`); // r170 عين 0.64م خلف مركز الطارة
  assert.equal(eye.y, 1.24);
  // Local frame: eye (-0.38,1.24,0.16), mirror (0,1.32,-0.42),
  // steering wheel centre (-0.38,0.92,-0.48) outer radius 0.186.
  const mirrorAngle = Math.atan2(0 - -0.38, 0.16 - -0.42) * 180 / Math.PI;
  assert.ok(mirrorAngle > 30, `mirror ${mirrorAngle}deg off-axis, not centre`);
  const rimTopY = 0.92 + 0.186 * Math.cos(0.42), rimTopZ = -0.48 - 0.186 * Math.sin(0.42);
  const wheelDrop = Math.atan2(1.24 - rimTopY, 0.16 - rimTopZ) * 180 / Math.PI;
  assert.ok(wheelDrop > 9 && wheelDrop < 20,
    `wheel rim top ${wheelDrop}deg below eye line: road clears it, gauges through it`);
  // Angular size: 0.371 m wheel at 0.72 m eye distance ~29deg, not the
  // ~40deg bus wheel that filled the r162 cockpit frame.
  const eyeDist = Math.hypot(0.16 - -0.48, 1.24 - 0.92);
  const wheelDeg = 2 * Math.atan(0.186 / eyeDist) * 180 / Math.PI;
  assert.ok(wheelDeg > 24 && wheelDeg < 34, `wheel subtends ${wheelDeg}deg`);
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

// --- Night shift: safe start on asphalt + automatic actually moves ---
// Real city colliders assembled exactly as index.html does (planCity +
// palm trunks + median segments + median lamp poles), so the regression
// covers the shipped geometry, not a synthetic stand-in.
function realCity() {
  const plan = planCity(20261230);
  const colliders = [...plan.colliders];
  for (const p of guardPalms(plan.palms, plan.roadCenters).palms)
    if (p.z > -188) colliders.push({ minX: p.x - PALMS.trunkR, maxX: p.x + PALMS.trunkR,
      minZ: p.z - PALMS.trunkR, maxZ: p.z + PALMS.trunkR, kind: 'palm' });
  const median = planMedian(plan.roadCenters);
  for (const s of median.segments)
    colliders.push({ minX: s.minX, maxX: s.maxX, minZ: s.minZ, maxZ: s.maxZ, kind: 'median' });
  for (const l of planMedianLamps(median))
    colliders.push({ minX: l.x - .16, maxX: l.x + .16, minZ: l.z - .16, maxZ: l.z + .16, kind: 'lamp' });
  return { plan, colliders, medianLamps: planMedianLamps(median) };
}
const BOUNDS = { minX: -186, maxX: 186, minZ: -190, maxZ: 186 };
const safeOpts = plan => ({ roadCenters: plan.roadCenters, roadHalf: 7,
  roadExtent: 187, fallback: { x: -3.5, z: 26, heading: Math.PI } });

test('safe start: default/median/pole/sidewalk/forecourt/block all end free on asphalt', () => {
  const { plan, colliders, medianLamps } = realCity();
  const pole = medianLamps[0];
  const cases = [
    [-3.5, 26, Math.PI, false, 'default spawn kept exactly'],
    [0, 30, Math.PI, true, 'on the median'],
    [pole.x, pole.z, Math.PI, true, 'on a median lamp pole'],
    [8.2, 26, Math.PI, true, 'free but on the sidewalk'],
    [41, 47, Math.PI, true, 'free but on the gas forecourt'],
    [-90, 90, Math.PI / 4, true, 'diagonal deep in a block (old search gave up overlapping)'],
    [0, 0, Math.PI, true, 'on the monument'],
  ];
  for (const [x, z, h, moved, label] of cases) {
    const s = findSafeSpot(x, z, h, colliders, BOUNDS, safeOpts(plan));
    assert.equal(s.moved, moved, label);
    assert.equal(obbOverlaps(s.x, s.z, h, colliders), false, `${label}: no overlap at ${s.x},${s.z}`);
    assert.equal(obbOnAsphalt(s.x, s.z, h, plan.roadCenters, 7, 2.35, .95, 187), true, `${label}: whole OBB on asphalt`);
  }
});

test('safe start: edge restore facing out of the city turns inward (live r168/r169)', () => {
  const { plan, colliders } = realCity();
  // Live spawn -3,186 heading south: road planes end at z=187 and
  // buildings at z<=171, so the chase camera saw empty ground with
  // the whole city behind it (draw 38 / 49,390 tris, no buildings).
  const south = findSafeSpot(-3, 186, Math.PI, colliders, BOUNDS, safeOpts(plan));
  assert.equal(south.moved, true);
  assert.equal(south.turned, true);
  assert.ok(Math.abs(south.heading) < 1e-9, `heading ${south.heading} faces north`);
  assert.ok(south.z <= 184.4 + 1e-9, `z ${south.z} back on drawn asphalt`);
  assert.equal(obbOnAsphalt(south.x, south.z, south.heading,
    plan.roadCenters, 7, 2.35, .95, 187), true);
  assert.equal(obbOverlaps(south.x, south.z, south.heading, colliders), false);
  // East edge heading east (-pi/2) and north edge heading north (0)
  // turn inward the same way; an inward edge restore is untouched.
  const east = findSafeSpot(186, -3, -Math.PI / 2, colliders, BOUNDS, safeOpts(plan));
  assert.equal(east.turned, true);
  assert.ok(Math.abs(east.heading - Math.PI / 2) < 1e-9, `east heading ${east.heading}`);
  const north = findSafeSpot(-3, -186, 0, colliders, BOUNDS, safeOpts(plan));
  assert.equal(north.turned, true);
  assert.ok(Math.abs(Math.abs(north.heading) - Math.PI) < 1e-9,
    `north heading ${north.heading}`);
  // Inward edge restore keeps heading; whole-OBB bounds (r170 input
  // slice) pull the tail (184+2.35>186) 0.8 m inside instead of
  // accepting a centre-inside/tail-outside trap.
  const inward = findSafeSpot(-3.45, 184, 0, colliders, BOUNDS, safeOpts(plan));
  assert.equal(inward.x, -3.45);
  assert.ok(inward.z + 2.35 <= 186, `tail inside edge z=${inward.z}`);
  assert.ok(!inward.turned, 'inward heading not turned');
});

test('safe start: swept restores across the real city never end trapped/off-asphalt', () => {
  const { plan, colliders } = realCity();
  let checked = 0;
  for (const h of [0, Math.PI / 2, Math.PI, Math.PI / 4])
    for (let x = -180; x <= 180; x += 12)
      for (let z = -186; z <= 180; z += 12) {
        const s = findSafeSpot(x, z, h, colliders, BOUNDS, safeOpts(plan));
        const heading = Number.isFinite(s.heading) ? s.heading : h;
        assert.equal(obbOverlaps(s.x, s.z, heading, colliders), false,
          `restore ${x},${z} h${h} ended overlapping at ${s.x},${s.z}`);
        assert.equal(obbOnAsphalt(s.x, s.z, heading, plan.roadCenters, 7, 2.35, .95, 187), true,
          `restore ${x},${z} h${h} ended off asphalt at ${s.x},${s.z}`);
        checked++;
      }
  assert.ok(checked > 3000, `swept ${checked} restores`);
});

test('safe start: fallback spawn when every ring is blocked; blocked fallback keeps original', () => {
  const wall = [{ minX: -100, maxX: 100, minZ: -100, maxZ: 100, kind: 'building' }];
  const s = findSafeSpot(0, 0, Math.PI, wall, null,
    { roadCenters: [0], roadHalf: 7, fallback: { x: -3.5, z: 500, heading: Math.PI } });
  assert.deepEqual([s.x, s.z, s.heading, s.moved, s.fallback], [-3.5, 500, Math.PI, true, true]);
  const stuck = findSafeSpot(0, 0, Math.PI, wall, null,
    { roadCenters: [0], roadHalf: 7, fallback: { x: 0, z: 0, heading: Math.PI } });
  assert.deepEqual(stuck, { x: 0, z: 0, moved: false }, 'documented last resort, never a silent teleport into a wall');
});

test('simulation: automatic from the real default spawn and a relocated median start exceeds 10 km/h', () => {
  const { plan, colliders } = realCity();
  for (const [x, z, h] of [[-3.5, 26, Math.PI], [0, 30, Math.PI]]) {
    const s = findSafeSpot(x, z, h, colliders, BOUNDS, safeOpts(plan));
    // Host contract: vehicle heading = player heading + PI, gas = throttle 1,
    // automatic never gates throttle on gear/clutch/stall/energy.
    const v = createVehicle(TAXI, { power_factor: 1 },
      { x: s.x, z: s.z, heading: h + Math.PI, fuelLiters: 36 });
    for (let i = 0; i < 180; i++) {
      stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60);
      assert.equal(obbOverlaps(v.x, v.z, h, colliders), false,
        `auto path from ${s.x},${s.z} clipped a collider at ${v.x},${v.z}`);
    }
    assert.ok(v.speed * 3.6 > 10, `auto speed ${v.speed * 3.6} km/h after 3 s of gas`);
    assert.ok(Math.hypot(v.x - s.x, v.z - s.z) > 5, 'travelled metres, not frozen');
  }
  // Energy 0 is a warning, never a blocker (host passes no energy gate).
  const hungry = driveBlockReason({ gas: true, handbrake: false, fuelLiters: 36,
    gearbox: 'auto', gear: 1, energy: 0 });
  assert.equal(hungry.blocked, false);
});

test('block reasons: collided is named as a blocker, not silence', () => {
  const why = driveBlockReason({ gas: true, handbrake: false, fuelLiters: 36,
    gearbox: 'auto', gear: 1, energy: 80, collided: true });
  assert.equal(why.blocked, true);
  assert.match(why.text, /لازقة/);
});

test('host wiring: edge extent, camera snap at start, split texture warmup', () => {
  const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  // Restore uses the drawn-road extent, not infinite asphalt strips.
  assert.match(idx, /roadExtent: CITY \/ 2 \+ ROAD \/ 2/);
  // Chase camera starts behind the restored taxi and snaps on start,
  // instead of lerping ~140 m from the default-spawn camera point.
  assert.match(idx, /const camPos = new THREE\.Vector3\(player\.pos\.x \+ Math\.sin\(player\.heading\) \* 7\.4, 3, player\.pos\.z \+ Math\.cos\(player\.heading\) \* 7\.4\)/);
  assert.match(idx, /camSnap = true; \/\/ أول فريم لعب/);
  // City textures upload one per loader paint before the 95% first
  // frame, instead of all inside that single render (live freeze).
  assert.match(idx, /renderer\.initTexture\?\.\(warmTex170\[i\]\)/);
  assert.match(idx, /city textures warmup n=/);
});

test('ped block: beside the taxi never deadlocks both directions (r197)', () => {
  // Walker at the door / kerb edge: along ~0, side inside corridor.
  assert.equal(pedBlocksDrive(0, 1.1, 1), false, 'gas free beside ped');
  assert.equal(pedBlocksDrive(0, 1.1, -1), false, 'reverse free beside ped');
  assert.equal(pedBlocksDrive(0.5, 0, 1), false, 'overlap beside centre escapes');
  // Person actually in front of the bumper blocks gas, reverse escapes.
  assert.equal(pedBlocksDrive(2.5, 0, 1), true, 'ped ahead blocks gas');
  assert.equal(pedBlocksDrive(2.5, 0, -1), false, 'reverse away from ped ahead');
  // Person behind blocks reverse only.
  assert.equal(pedBlocksDrive(-2.5, 0.4, -1), true, 'ped behind blocks reverse');
  assert.equal(pedBlocksDrive(-2.5, 0.4, 1), false, 'gas away from ped behind');
  // Outside corridor / far ahead / no intent: no block.
  assert.equal(pedBlocksDrive(2.5, 1.4, 1), false);
  assert.equal(pedBlocksDrive(3.5, 0, 1), false);
  assert.equal(pedBlocksDrive(2.5, 0, 0), false);
  assert.equal(pedBlocksDrive(NaN, 0, 1), false);
});

test('ped safety: beside-door clearance and cut-in stop margin (seq981)', () => {
  // Walker fixed beside the door at side=1.1 m; car pulls away forward,
  // so relative along sweeps 0 -> behind. Never blocks, and the flank
  // clearance is 1.1 - 0.95 (half width) = 0.15 m: positive but tight,
  // a visual clip is possible if the walker mesh radius exceeds it.
  for (let along = 0; along >= -3; along -= 0.25)
    assert.equal(pedBlocksDrive(along, 1.1, 1), false, `along ${along}`);
  assert.ok(Math.abs((1.1 - 0.95) - 0.15) < 1e-9);
  // Cut-in ahead: ped at along=2.5 crosses the corridor edge side 1.4->1.2.
  assert.equal(pedBlocksDrive(2.5, 1.4, 1), false);
  assert.equal(pedBlocksDrive(2.5, 1.2, 1), true);
  // Host zeroes speed the step pedHit fires; at 30 km/h one 1/30 s step
  // travels 0.278 m, less than the 2.7-2.35=0.35 m bumper gap at box
  // entry, so detection at the box edge stops before contact. A ped
  // entering the corridor already beside the front wing (along<=2.35)
  // has no such margin: instant stop, possible visual overlap.
  assert.ok((30 / 3.6) * (1 / 30) < 2.7 - 2.35);
});

test('ped clearance: pull-away held until safe side, no wall at speed (seq983)', () => {
  assert.equal(PED_SAFE_SIDE, 1.45);
  // Beside the door at side=1.1 (15 cm flank clearance): held at
  // standstill in both directions until the walker steps aside.
  assert.equal(pedClearanceBlock(0, 1.1, 1, 0), true);
  assert.equal(pedClearanceBlock(0, -1.1, -1, 0), true);
  assert.equal(pedClearanceBlock(2.0, 1.44, 1, 0.2), true);
  // Safe side, beyond the body ends, no intent, or already moving:
  // no hold (passing at speed is a near miss, not an invisible wall).
  assert.equal(pedClearanceBlock(0, 1.45, 1, 0), false);
  assert.equal(pedClearanceBlock(0, 1.6, 1, 0), false);
  assert.equal(pedClearanceBlock(2.6, 1.1, 1, 0), false);
  assert.equal(pedClearanceBlock(0, 1.1, 0, 0), false);
  assert.equal(pedClearanceBlock(0, 1.1, 1, 30 / 3.6), false);
  assert.equal(pedClearanceBlock(NaN, 1.1, 1, 0), false);
});

test('ped brake: gentle-early profile, 1 m margin, large dt (seq983/999)', () => {
  const v0 = 30 / 3.6, dt = 1 / 30;
  // Profile: gentler early, strengthening near stop, floor at speed.
  assert.ok(Math.abs(pedBrakeDecel(v0) - 5.08) < 0.01, `early decel ${pedBrakeDecel(v0)}`);
  assert.ok(pedBrakeDecel(2) > pedBrakeDecel(v0), 'strengthens as speed falls');
  assert.equal(pedBrakeDecel(0), 8, 'ceiling near stop');
  assert.equal(pedBrakeDecel(60 / 3.6), 4.5, 'floor, never comfort-soft at speed');
  assert.equal(PED_STOP_MARGIN, 1.0);
  // Standstill box unchanged: no pull-away regression / new deadlock.
  assert.equal(pedDetectionReach(0), 2.7);
  assert.equal(pedBlocksDrive(2.69, 0, 1, 0), true);
  assert.equal(pedBlocksDrive(2.71, 0, 1, 0), false);
  assert.equal(pedBlocksDrive(3.5, 0, 1, 0), false, 'standstill reach unchanged');
  // Reach is derived from the profile's own stopping distance.
  assert.ok(Math.abs(pedStopDistance(v0) - 5.81) < 0.02, `stop ${pedStopDistance(v0)}`);
  const reach = pedDetectionReach(v0);
  assert.ok(Math.abs(reach - 9.59) < 0.02, `reach ${reach}`);
  assert.equal(pedBlocksDrive(9.5, 0, 1, v0), true, 'speed-aware reach');
  assert.equal(pedBlocksDrive(9.7, 0, 1, v0), false);
  // First step is graded, not an instant zero; reverse symmetric.
  const v1 = pedBrakeSpeed(v0, dt);
  assert.ok(v1 > 0 && v1 < v0, `graded first step ${v1}`);
  assert.equal(pedBrakeSpeed(-v0, dt), -v1, 'reverse symmetric');
  assert.equal(pedBrakeSpeed(0.1, dt), 0, 'never flips sign');
  assert.equal(pedBrakeSpeed(NaN, dt), 0);
  assert.equal(pedBrakeSpeed(v0, NaN), v0);
  // Simulate host order (move, then brake) from detection at the reach
  // edge, at the sim chunk cap and at explicit large dt: residual
  // bumper gap stays at/above the 1 m margin in both.
  // The host chunks a low-FPS frame into <=1/30 s sim steps and
  // re-checks the ped every step (planSimSteps), so the late step
  // the margin must absorb is 1/30, not the whole 0.25 s frame.
  for (const step of [1 / 30, 0.05]) {
    let v = v0, dist = 0, steps = 0;
    while (v > 0.35 && steps < 600) { dist += v * step; v = pedBrakeSpeed(v, step); steps++; }
    const residual = reach - 2.35 - dist;
    assert.ok(residual >= PED_STOP_MARGIN,
      `dt ${step}: residual gap ${residual.toFixed(2)} m >= margin`);
    assert.ok(steps > 3, `dt ${step}: graded over ${steps} steps`);
  }
  // Even a hypothetical single 0.25 s step (never integrated that way
  // by the host) stops before contact, substepped, not an instant zero.
  let v = v0, dist = 0, steps = 0;
  while (v > 0.35 && steps < 600) { dist += v * 0.25; v = pedBrakeSpeed(v, 0.25); steps++; }
  assert.ok(reach - 2.35 - dist > 0, `dt 0.25: residual ${(reach - 2.35 - dist).toFixed(2)} m`);
  assert.ok(pedBrakeSpeed(v0, 0.25) > 0, 'large dt substepped, not instant zero');
});

test('ped brake travel: position freezes only near stop / at margin (r206)', () => {
  // Hold decision boundaries (ahead = centre distance along travel).
  assert.equal(pedBrakeHoldPosition(0.35, 9), true, 'near standstill holds');
  assert.equal(pedBrakeHoldPosition(0.351, 9), false, 'rolling travels');
  assert.equal(pedBrakeHoldPosition(-0.35, 9), true, 'reverse symmetric');
  assert.equal(pedBrakeHoldPosition(-0.351, 9), false);
  assert.equal(pedBrakeHoldPosition(2, 2.35 + PED_STOP_MARGIN), true, 'at margin holds');
  assert.equal(pedBrakeHoldPosition(2, 2.35 + PED_STOP_MARGIN + 0.001), false);
  assert.equal(pedBrakeHoldPosition(NaN, 9), true, 'junk speed fails safe');
  assert.equal(pedBrakeHoldPosition(2, NaN), true, 'unknown ahead fails safe');
  assert.equal(pedBrakeHoldPosition(2, Infinity), true, 'no finite ahead fails safe');
  // Rolling at <=0.35 keeps formula reach; standstill box unchanged.
  assert.equal(pedDetectionReach(0), 2.7);
  assert.ok(pedDetectionReach(0.24) > 3.4, `rolling reach ${pedDetectionReach(0.24)}`);
  assert.equal(pedBlocksDrive(3.4, 0, 1, 0.24), true, 'no creep past stop point');
  assert.equal(pedBlocksDrive(3.4, 0, 1, 0), false, 'standstill pull-away unchanged');
  // Host-order sim incl. the hold decision: move, test, brake, hold.
  // Before r206 every hit froze position (travel only in free steps);
  // now the car travels the profile distance and stops at the margin.
  for (const step of [1 / 30, 0.05]) {
    const v0 = 30 / 3.6;
    let v = v0, ahead = pedDetectionReach(v0) - 0.01, travel = 0, steps = 0;
    while (steps < 600) {
      const before = v;
      ahead -= v * step; travel += v * step; steps++;
      if (pedBlocksDrive(ahead, 0, 1, v)) {
        v = Math.abs(v) <= 0.35 ? 0 : pedBrakeSpeed(v, step);
        if (pedBrakeHoldPosition(before, ahead)) { ahead += before * step; travel -= before * step; }
      }
      if (v <= 0.02) break;
    }
    const gap = ahead - 2.35;
    assert.ok(travel > 5.5, `dt ${step}: travelled ${travel.toFixed(2)} m, not frozen`);
    assert.ok(gap >= PED_STOP_MARGIN && gap < 1.6, `dt ${step}: residual gap ${gap.toFixed(2)} m`);
    assert.equal(v, 0, `dt ${step}: full stop`);
  }
  // Late cut-in inside the margin: no travel, speed decays in place.
  let v = 30 / 3.6, ahead = 2.5, travel = 0;
  for (let i = 0; i < 600 && v > 0; i++) {
    const before = v, step = 1 / 30;
    ahead -= v * step; travel += v * step;
    if (pedBlocksDrive(ahead, 0, 1, v)) {
      v = Math.abs(v) <= 0.35 ? 0 : pedBrakeSpeed(v, step);
      if (pedBrakeHoldPosition(before, ahead)) { ahead += before * step; travel -= before * step; }
    }
  }
  assert.equal(travel, 0, 'cut-in: position held from first step');
  assert.equal(v, 0);
});

test('ped near miss: penalty only when close and closing (r209)', () => {
  // Boundaries: gap = ahead - 2.35, margin 1.0; closing speed signed.
  assert.equal(pedNearMiss(3.35, 8.33), true, 'gap exactly 1.0 at speed');
  assert.equal(pedNearMiss(3.351, 8.33), false, 'gap 1.001 is a clean stop');
  assert.equal(pedNearMiss(2.5, 8.33), true, 'late cut-in inside margin');
  assert.equal(pedNearMiss(3.0, 1), false, 'creep 1 m/s is not a near miss');
  assert.equal(pedNearMiss(3.0, 1.001), true);
  assert.equal(pedNearMiss(3.0, -8.33), false, 'moving away / braking forward, ped behind');
  assert.equal(pedNearMiss(3.0, 0), false, 'held car, ped walks in: no blame');
  assert.equal(pedNearMiss(Infinity, 8.33), false, 'clearance-only: fail silent');
  assert.equal(pedNearMiss(NaN, 8.33), false);
  assert.equal(pedNearMiss(3.0, NaN), false);
  assert.equal(pedNearMiss(3.0, Infinity), false, 'junk speed never penalises');
  // Host-order sim: count penalty events old way (every 1.2 s from
  // detection) vs latched pedNearMiss, same braking as r206 test.
  const sim = (v0, ahead0, step) => {
    let v = v0, ahead = ahead0, cd = 0, oldPen = 0, newPen = 0, latch = false;
    for (let i = 0; i < 900; i++) {
      const before = v; ahead -= v * step; cd = Math.max(0, cd - step);
      if (pedBlocksDrive(ahead, 0, 1, v)) {
        if (Math.abs(v) > 0.02 && cd <= 0) { oldPen++; cd = 1.2; }
        if (!latch && pedNearMiss(ahead, before)) { newPen++; latch = true; }
        v = Math.abs(v) <= 0.35 ? 0 : pedBrakeSpeed(v, step);
        if (pedBrakeHoldPosition(before, ahead)) ahead += before * step;
      }
      if (v <= 0.02) break;
    }
    return { oldPen, newPen, gap: ahead - 2.35 };
  };
  for (const step of [1 / 30, 0.05]) {
    const clean = sim(30 / 3.6, pedDetectionReach(30 / 3.6) - 0.01, step);
    assert.equal(clean.oldPen, 2, `dt ${step}: old way penalised a clean stop twice`);
    assert.equal(clean.newPen, 0, `dt ${step}: clean stop, no near miss`);
    assert.ok(clean.gap >= PED_STOP_MARGIN, `dt ${step}: gap ${clean.gap.toFixed(2)}`);
  }
  const fast = sim(60 / 3.6, pedDetectionReach(60 / 3.6) - 0.01, 1 / 30);
  assert.equal(fast.oldPen, 3, 'old way: three penalties from 60 km/h');
  assert.equal(fast.newPen, 0, 'clean 60 km/h stop, no near miss');
  const cutIn = sim(30 / 3.6, 3.0, 1 / 30);
  assert.equal(cutIn.newPen, 1, 'late cut-in: exactly one latched near miss');
});

test('ped throttle cut: gas held travels, stops short, returns gradually (r213)', () => {
  // Pure scale rules: instant cut, gradual return, hysteresis, escape.
  assert.equal(nextPedThrottleScale(1, true, 1 / 30), 0, 'cut at once');
  assert.equal(nextPedThrottleScale(0.5, true, 1 / 30), 0, 're-cut during return');
  assert.ok(Math.abs(nextPedThrottleScale(0, false, 1 / 30) - PED_THROTTLE_RETURN_PER_S / 30) < 1e-9);
  assert.equal(nextPedThrottleScale(0, false, NaN), 0, 'junk dt: no return');
  assert.equal(nextPedThrottleScale(NaN, false, 0), 1, 'junk scale recovers');
  assert.equal(pedThrottleHeld(false, 4, false), true);
  assert.equal(pedThrottleHeld(false, 4.2, false), false, 'outside hold');
  assert.equal(pedThrottleHeld(false, 4.2, true), true, 'hysteresis to 4.5');
  assert.equal(pedThrottleHeld(false, 4.6, true), false, 'released');
  assert.equal(pedThrottleHeld(false, Infinity, true), false);
  assert.equal(pedThrottleScaleFor(0, 1, -1), 1, 'reverse away never throttled');
  assert.equal(pedThrottleScaleFor(0, -1, 1), 1, 'forward away never throttled');
  assert.equal(pedThrottleScaleFor(0, 1, 1), 0, 'toward blocker stays cut');
  // Host-order sim, gas held the whole time (seq1045): stepVehicle with
  // scaled throttle, then detect/brake/hold, then update the scale.
  // Before r213 travel froze at 6.15 m / gap 1.07 m while speed was
  // still ~19 km/h. Now travel rises while rolling and the car stops
  // short of the 1 m margin at both frame rates.
  for (const dt of [1 / 30, 0.05]) {
    const v = freshCar(20); v.speed = 30 / 3.6; v.gear = 2;
    let ahead = pedDetectionReach(v.speed) - 0.01, travel = 0, scale = 1, held = false;
    let flatRolling = 0, minGap = Infinity, prevSpeed = v.speed, rows = [];
    for (let i = 0; i < 600; i++) {
      const prevTravel = travel;
      stepVehicle(v, { throttle: scale, reverse: 0, brake: 0, creepHold: scale < 1, handbrake: false, steer: 0, grade: 0 }, dt);
      travel += v.speed * dt; ahead -= v.speed * dt;
      const hit = pedBlocksDrive(ahead, 0, 1, v.speed);
      if (hit) {
        const before = v.speed;
        v.speed = Math.abs(v.speed) <= 0.35 ? 0 : pedBrakeSpeed(v.speed, dt);
        if (pedBrakeHoldPosition(before, ahead)) { ahead += before * dt; travel -= before * dt; }
      }
      held = pedThrottleHeld(hit, ahead, held);
      scale = nextPedThrottleScale(scale, held, dt);
      minGap = Math.min(minGap, ahead - 2.35);
      if (travel === prevTravel && Math.abs(v.speed) > 0.35) flatRolling++;
      if (i > 1) assert.ok(v.speed <= prevSpeed + 1e-9, `dt ${dt}: speed never rises while braking`);
      prevSpeed = v.speed;
      if (i % 5 === 0) rows.push(`${travel.toFixed(2)}/${(v.speed * 3.6).toFixed(1)}/${(ahead - 2.35).toFixed(2)}`);
      if (Math.abs(v.speed) <= 0.02) break;
    }
    assert.equal(flatRolling, 0, `dt ${dt}: travel never flat while rolling (${rows.join(' ')})`);
    assert.ok(minGap >= PED_STOP_MARGIN, `dt ${dt}: min gap ${minGap.toFixed(2)} never crosses margin`);
    assert.ok(travel > 5.8 && travel < 6.4, `dt ${dt}: travel ${travel.toFixed(2)} m`);
    assert.equal(v.speed, 0, `dt ${dt}: full stop`);
    assert.equal(scale, 0, `dt ${dt}: throttle still cut at the ped's feet`);
    // Ped steps aside: return is a ramp, exact step, full in 0.4 s.
    let steps = 0, prev = 0;
    while (scale < 1 && steps < 60) {
      scale = nextPedThrottleScale(scale, false, dt); steps++;
      assert.ok(scale - prev <= PED_THROTTLE_RETURN_PER_S * dt + 1e-9, 'no jump on return');
      prev = scale;
    }
    assert.equal(steps, Math.ceil(1 / (PED_THROTTLE_RETURN_PER_S * dt)), `dt ${dt}: ramp length`);
  }
});

test('ped entering corridor: early detection, no emergency freeze (r218)', () => {
  const v0 = 30 / 3.6;
  // Guards: parallel / away / slow-lateral / standstill never predict;
  // mirror and reverse predict the same; entry after the car clears
  // the plane does not block.
  assert.equal(pedEnteringCorridor(9, 2.0, 0, 1, v0), false, 'parallel sidewalk');
  assert.equal(pedEnteringCorridor(9, 2.0, 1.4, 1, v0), false, 'moving away');
  assert.equal(pedEnteringCorridor(9, 2.0, -0.2, 1, v0), false, 'lateral too slow');
  assert.equal(pedEnteringCorridor(2.5, 2.0, -1.4, 1, 0), false, 'standstill unchanged');
  assert.equal(pedEnteringCorridor(9, -2.6, 1.4, 1, v0), true, 'mirror side');
  assert.equal(pedEnteringCorridor(-9, 2.6, -1.4, -1, v0), true, 'reverse');
  assert.equal(pedEnteringCorridor(4, 3.4, -1.4, 1, v0), false, 'enters after clear');
  assert.equal(pedEnteringCorridor(9, 1.2, -1.4, 1, v0), false, 'already in corridor');
  assert.equal(pedEnteringCorridor(NaN, 2.6, -1.4, 1, v0), false, 'junk');
  // Host-order sim, gas held: walker crossing 12.5 m ahead from
  // side 2.7 m at 1.4 m/s. Before r218 detection waited for corridor
  // entry at t~1.03 s with the bumper gap already ~0.07 m, then the
  // emergency freeze held travel flat for 51 frames (dt 1/30) while
  // speed decayed from ~40 km/h — seq1066's contradiction. With
  // predictive detection braking starts at t~0.23 s, entry happens
  // at gap ~2.7 m, no freeze frame, stop short of the 1 m margin.
  for (const dt of [1 / 30, 0.05]) {
    const run = (predictive) => {
      const v = freshCar(20); v.speed = v0; v.gear = 2;
      let ahead = 12.5, travel = 0, t = 0, scale = 1, held = false;
      let detectT = null, entryGap = null, freeze = 0, flat = 0, minGap = Infinity;
      for (let i = 0; i < 600; i++) {
        const prevTravel = travel;
        stepVehicle(v, { throttle: scale, reverse: 0, brake: 0, creepHold: scale < 1,
          handbrake: false, steer: 0, grade: 0 }, dt);
        travel += v.speed * dt; ahead -= v.speed * dt; t += dt;
        const side = 2.7 - 1.4 * t;
        if (entryGap === null && Math.abs(side) < 1.3) entryGap = ahead - 2.35;
        const hit = pedBlocksDrive(ahead, side, 1, v.speed)
          || (predictive && pedEnteringCorridor(ahead, side, -1.4, 1, v.speed));
        if (hit && detectT === null) detectT = t;
        if (hit && Math.abs(v.speed) > 0.02) {
          const before = v.speed;
          v.speed = Math.abs(v.speed) <= 0.35 ? 0 : pedBrakeSpeed(v.speed, dt);
          if (pedBrakeHoldPosition(before, ahead)) {
            ahead += before * dt; travel -= before * dt;
            if (before > 0.35) freeze++;
          }
        }
        held = pedThrottleHeld(hit, Math.abs(side) < 1.3 ? ahead : Infinity, held);
        scale = nextPedThrottleScale(scale, held, dt);
        if (travel === prevTravel && Math.abs(v.speed) > 0.35) flat++;
        minGap = Math.min(minGap, ahead - 2.35);
        if (v.speed === 0 && t > 0.5) break;
      }
      return { detectT, entryGap, freeze, flat, minGap, endGap: ahead - 2.35 };
    };
    const before = run(false), after = run(true);
    assert.ok(before.freeze >= 30, `dt ${dt}: before froze ${before.freeze} frames`);
    assert.ok(before.entryGap < PED_STOP_MARGIN, `dt ${dt}: before entry inside margin`);
    assert.equal(after.freeze, 0, `dt ${dt}: no emergency freeze`);
    assert.equal(after.flat, 0, `dt ${dt}: travel never flat while rolling`);
    assert.ok(after.detectT < 0.3, `dt ${dt}: detected at ${after.detectT.toFixed(2)} s`);
    assert.ok(after.entryGap > 2.5, `dt ${dt}: entry gap ${after.entryGap.toFixed(2)} m`);
    assert.ok(after.minGap >= PED_STOP_MARGIN, `dt ${dt}: min gap ${after.minGap.toFixed(2)} m`);
    assert.ok(after.endGap > 1.1 && after.endGap < 1.25, `dt ${dt}: end gap ${after.endGap.toFixed(2)} m`);
  }
});

test('ped entering corridor: along-axis walker velocity (r224)', () => {
  const v0 = 30 / 3.6;
  // Stop time of the profile: ~1.30 s from 30 km/h, monotone, 0 at rest.
  assert.equal(pedStopTime(0), 0);
  assert.ok(Math.abs(pedStopTime(v0) - 1.296) < 0.01, `stop time ${pedStopTime(v0)}`);
  assert.ok(pedStopTime(20) > pedStopTime(10) && pedStopTime(10) > pedStopTime(v0));
  // Default alongVel reproduces r218 exactly.
  assert.equal(pedEnteringCorridor(9, -2.6, 1.4, 1, v0, { alongVel: 0 }),
    pedEnteringCorridor(9, -2.6, 1.4, 1, v0), 'alongVel 0 = r218');
  // Ghost: walker walking away along the axis faster than the car
  // (3 vs 2 m/s) entering the corridor — old fixed-plane math braked,
  // closing <= 0 means no arrival ever.
  assert.equal(pedEnteringCorridor(3.5, 2.0, -1, 1, 2), true, 'old ghost brake');
  assert.equal(pedEnteringCorridor(3.5, 2.0, -1, 1, 2, { alongVel: 3 }), false, 'away faster: no arrival');
  assert.equal(pedEnteringCorridor(4, 2.0, -1, 1, 2, { alongVel: 2 }), false, 'closing exactly 0');
  // Toward the car: detection reach grows by approach x stop time
  // (9.58 + 1.4*1.30 = 11.40 m), so a walker at 11 m is seen; mirror
  // in reverse with the sign flipped.
  assert.equal(pedEnteringCorridor(11, 2.6, -1.4, 1, v0), false, 'outside r218 reach');
  assert.equal(pedEnteringCorridor(11, 2.6, -1.4, 1, v0, { alongVel: -1.4 }), true, 'expanded reach');
  assert.equal(pedEnteringCorridor(-11, 2.6, -1.4, -1, -v0, { alongVel: 1.4 }), true, 'reverse mirror');
  assert.equal(pedEnteringCorridor(9, 2.6, -1.4, 1, v0, { alongVel: NaN }), false, 'junk alongVel');
  // Host-order sim, gas held: diagonal walker 1.4 m/s (0.99 lateral +
  // 0.99 toward the car) crossing 12.5 m ahead from side 2.7 m.
  // Ignoring alongVel, detection waited for the unexpanded reach and
  // entry happened inside the 1 m margin (gap ~0.85/0.79 m), firing
  // the emergency freeze 8/6 frames. With it, detection is ~0.1 s
  // earlier, entry gap ~1.30/1.27 m, no freeze, min gap above margin.
  const comp = 1.4 / Math.SQRT2;
  for (const dt of [1 / 30, 0.05]) {
    const run = (withAlong) => {
      const v = freshCar(20); v.speed = v0; v.gear = 2;
      let ahead = 12.5, travel = 0, t = 0, scale = 1, held = false;
      let detectT = null, entryGap = null, freeze = 0, flat = 0, minGap = Infinity;
      for (let i = 0; i < 900; i++) {
        const prevTravel = travel;
        stepVehicle(v, { throttle: scale, reverse: 0, brake: 0, creepHold: scale < 1,
          handbrake: false, steer: 0, grade: 0 }, dt);
        travel += v.speed * dt; ahead -= v.speed * dt; t += dt;
        ahead -= comp * dt; // walker closes along the axis too
        const side = 2.7 - comp * t;
        if (entryGap === null && Math.abs(side) < 1.3) entryGap = ahead - 2.35;
        const hit = pedBlocksDrive(ahead, side, 1, v.speed)
          || pedEnteringCorridor(ahead, side, -comp, 1, v.speed,
            withAlong ? { alongVel: -comp } : undefined);
        if (hit && detectT === null) detectT = t;
        if (hit && Math.abs(v.speed) > 0.02) {
          const before = v.speed;
          v.speed = Math.abs(v.speed) <= 0.35 ? 0 : pedBrakeSpeed(v.speed, dt);
          if (pedBrakeHoldPosition(before, ahead)) {
            ahead += before * dt; travel -= before * dt;
            if (before > 0.35) freeze++;
          }
        }
        held = pedThrottleHeld(hit, Math.abs(side) < 1.3 ? ahead : Infinity, held);
        scale = nextPedThrottleScale(scale, held, dt);
        if (travel === prevTravel && Math.abs(v.speed) > 0.35) flat++;
        minGap = Math.min(minGap, ahead - 2.35);
        if (v.speed === 0 && t > 0.5) break;
      }
      return { detectT, entryGap, freeze, flat, minGap, endGap: ahead - 2.35 };
    };
    const before = run(false), after = run(true);
    assert.ok(before.freeze >= 5, `dt ${dt}: before froze ${before.freeze} frames`);
    assert.ok(before.entryGap < PED_STOP_MARGIN, `dt ${dt}: before entry inside margin`);
    assert.ok(before.minGap < PED_STOP_MARGIN, `dt ${dt}: before min gap ${before.minGap.toFixed(2)} m`);
    assert.equal(after.freeze, 0, `dt ${dt}: no emergency freeze`);
    assert.equal(after.flat, 0, `dt ${dt}: travel never flat while rolling`);
    assert.ok(after.detectT < before.detectT, `dt ${dt}: detected earlier`);
    assert.ok(after.entryGap > 1.2, `dt ${dt}: entry gap ${after.entryGap.toFixed(2)} m`);
    assert.ok(after.minGap >= PED_STOP_MARGIN, `dt ${dt}: min gap ${after.minGap.toFixed(2)} m`);
  }
});

test('measured walker velocity: aside-stepping counts, jumps do not (r228)', () => {
  const v0 = 30 / 3.6;
  // Unit guards: junk, dt<=0, respawn jump, cap, deadband.
  assert.deepEqual(nextWalkerVelocity(0, 0, NaN, 0, 1 / 30), { x: 0, z: 0 }, 'junk disp');
  assert.deepEqual(nextWalkerVelocity(0, 0, 0.1, 0, 0), { x: 0, z: 0 }, 'dt 0');
  assert.deepEqual(nextWalkerVelocity(1, 0, 5, 0, 1 / 30), { x: 0, z: 0 }, 'teleport jump zeroed, not capped');
  const capped = nextWalkerVelocity(0, 0, 0.3, 0.3, 0.25); // raw 1.7 m/s diag, under jump guard
  assert.ok(Math.hypot(capped.x, capped.z) <= WALKER_VEL_CAP_MS, 'cap respected');
  assert.deepEqual(nextWalkerVelocity(0, 0, 0.0001, 0, 1 / 30), { x: 0, z: 0 }, 'deadband standstill');
  // Aside-stepping at 0.8 m/s converges to the signed vector; the
  // sideOff decay rate 0.3 stays under the 0.35 prediction floor.
  let mv = { x: 0, z: 0 };
  for (let i = 0; i < 30; i++) mv = nextWalkerVelocity(mv.x, mv.z, -0.8 / 30, 0, 1 / 30);
  assert.ok(Math.abs(mv.x + 0.8) < 0.01 && mv.z === 0, `aside converged ${mv.x.toFixed(3)}`);
  let decay = { x: 0, z: 0 };
  for (let i = 0; i < 30; i++) decay = nextWalkerVelocity(decay.x, decay.z, -0.3 / 30, 0, 1 / 30);
  assert.ok(Math.abs(decay.x) < 0.35, 'decay alone never predicts entry');
  // Direction matters: same magnitude stepping away does not predict.
  assert.equal(pedEnteringCorridor(9, 2.2, -0.8, 1, v0, { chunkDt: 1 / 30 }), true, 'stepping in predicts');
  assert.equal(pedEnteringCorridor(9, 2.2, 0.8, 1, v0, { chunkDt: 1 / 30 }), false, 'stepping away does not');
  // Host-order sim, gas held 30 km/h: walker on hold (lane velocity
  // 0) 10 m ahead, side 2.2 m, aside-stepping into the corridor at
  // 0.8 m/s. Before (lane velocity passed): never detected — the
  // walker enters the corridor already beside/behind the bumper
  // (entry gap < 0) and the flank brushes past. After (measured
  // velocity, one step old): detected ~0.17-0.2 s, car stops at
  // the 1 m margin. Margin-hold tail frames are the declared
  // pedBrakeHoldPosition behaviour, not an inside-margin freeze.
  for (const dt of [1 / 30, 0.05]) {
    const run = (measured) => {
      const v = freshCar(20); v.speed = v0; v.gear = 2;
      let ahead = 10, side = 2.2, t = 0, scale = 1, held = false;
      let mvx = 0, mvz = 0, detectT = null, entryGap = null, minGap = Infinity;
      for (let i = 0; i < 900; i++) {
        stepVehicle(v, { throttle: scale, reverse: 0, brake: 0, creepHold: scale < 1,
          handbrake: false, steer: 0, grade: 0 }, dt);
        ahead -= v.speed * dt; t += dt;
        const dispSide = -0.8 * dt; side += dispSide;
        if (entryGap === null && Math.abs(side) < 1.3) entryGap = ahead - 2.35;
        const hit = pedBlocksDrive(ahead, side, 1, v.speed, dt)
          || pedEnteringCorridor(ahead, side, measured ? mvx : 0, 1, v.speed,
            { alongVel: 0, chunkDt: dt });
        if (hit && detectT === null) detectT = t;
        if (hit && Math.abs(v.speed) > 0.02) {
          const before = v.speed;
          v.speed = Math.abs(v.speed) <= 0.35 ? 0 : pedBrakeSpeed(v.speed, dt);
          if (pedBrakeHoldPosition(before, ahead)) ahead += before * dt;
        }
        held = pedThrottleHeld(hit, Math.abs(side) < 1.3 ? ahead : Infinity, held);
        scale = nextPedThrottleScale(scale, held, dt);
        if (measured) { const m2 = nextWalkerVelocity(mvx, mvz, dispSide, 0, dt); mvx = m2.x; mvz = m2.z; }
        minGap = Math.min(minGap, ahead - 2.35);
        if (v.speed === 0 && t > 0.5) break;
        if (t > 6) break;
      }
      return { detectT, entryGap, minGap, endGap: ahead - 2.35 };
    };
    const before = run(false), after = run(true);
    assert.equal(before.detectT, null, `dt ${dt}: lane velocity never detects aside-stepper`);
    assert.ok(before.entryGap < 0, `dt ${dt}: entry beside/behind bumper, gap ${before.entryGap.toFixed(2)} m`);
    assert.ok(after.detectT !== null && after.detectT <= 0.21, `dt ${dt}: detected at ${after.detectT?.toFixed(3)} s`);
    assert.ok(after.minGap >= PED_STOP_MARGIN - 0.01, `dt ${dt}: min gap ${after.minGap.toFixed(3)} m at margin`);
    assert.ok(after.endGap >= PED_STOP_MARGIN - 0.01 && after.endGap < 1.1, `dt ${dt}: stops at margin ${after.endGap.toFixed(3)} m`);
  }
});

test('ped emergency clamp: late entry travels to floor, speed agrees (r230)', () => {
  const v0 = 30 / 3.6;
  // Unit: uncapped when the chunk fits above the floor (clean stop
  // path untouched), partial travel + speed=allowed/dt when it does
  // not, full stop at/inside the floor with no backward push, escape
  // (closing <= 0) never capped, junk fails safe to a stop.
  assert.deepEqual(pedEmergencyStep(8, 2.35 + 1.01, 0.278, 1 / 30),
    { travel: 0.278, speed: 8, capped: false }, 'fits above floor: untouched');
  const partial = pedEmergencyStep(8.078, 2.95, 0.417, 0.05); // gap 0.60
  assert.ok(Math.abs(partial.travel - 0.1) < 1e-9, `partial travel ${partial.travel}`);
  assert.ok(Math.abs(partial.speed - 2) < 1e-9, 'speed = allowed/dt');
  assert.equal(partial.capped, true);
  assert.deepEqual(pedEmergencyStep(8, 2.35 + PED_EMERGENCY_FLOOR_M, 0.278, 1 / 30),
    { travel: 0, speed: 0, capped: true }, 'at floor: stop, no residual speed');
  assert.deepEqual(pedEmergencyStep(8, 2.5, 0.278, 1 / 30),
    { travel: 0, speed: 0, capped: true }, 'inside floor: no push back out');
  assert.deepEqual(pedEmergencyStep(-2, 2.95, -0.06, 1 / 30),
    { travel: -0.06, speed: -2, capped: false }, 'escaping never capped');
  for (const junk of [[NaN, 2.95, 0.2, 1 / 30], [8, NaN, 0.2, 1 / 30],
    [8, Infinity, 0.2, 1 / 30], [8, 2.95, NaN, 1 / 30], [8, 2.95, 0.2, 0]]) {
    assert.deepEqual(pedEmergencyStep(...junk), { travel: 0, speed: 0, capped: true },
      `junk ${junk} fails safe`);
  }
  // Sweep: capped travel never crosses the floor, speed never
  // exceeds allowed/dt, sign/magnitude never grow.
  for (const v of [0.36, 2, v0, 60 / 3.6]) for (const gap of [0, 0.15, 0.5, 0.51, 0.6, 1, 2])
    for (const dt of [1 / 60, 1 / 30, 0.05, 0.1]) {
      const r = pedEmergencyStep(v, 2.35 + gap, v * dt, dt);
      assert.ok(r.travel >= 0 && r.travel <= v * dt + 1e-9, 'travel bounded');
      assert.ok(gap - r.travel >= Math.min(gap, PED_EMERGENCY_FLOOR_M) - 1e-9,
        `floor kept v=${v} gap=${gap} dt=${dt}`);
      assert.ok(r.speed >= 0 && r.speed <= v + 1e-9, 'speed never grows');
      if (r.capped) assert.ok(r.speed <= r.travel / dt + 1e-9, 'speed agrees with travel');
    }
  // Host-order sim, gas held 30 km/h, walker already in corridor at
  // 0.60 m bumper gap before the first chunk (late step-in / start
  // from rest inside the margin). Before: position freeze, travel
  // flat while speed decays (35 frames at dt=1/30). After: partial
  // travel to the 0.50 m floor, zero flat-rolling frames, speed 0.
  for (const dt of [1 / 30, 0.05, 0.1]) {
    const run = (after, startAhead) => {
      const v = freshCar(20); v.speed = v0; v.gear = 2;
      let ahead = startAhead, travel = 0, t = 0, scale = 1, held = false;
      let flatRolling = 0, cappedFrames = 0, minGap = Infinity;
      for (let i = 0; i < 900; i++) {
        const prevTravel = travel;
        stepVehicle(v, { throttle: scale, reverse: 0, brake: 0, creepHold: scale < 1,
          handbrake: false, steer: 0, grade: 0 }, dt);
        const proposed = v.speed * dt;
        travel += proposed; ahead -= proposed; t += dt;
        const hit = pedBlocksDrive(ahead, 0, 1, v.speed, dt);
        if (hit && Math.abs(v.speed) > 0.02) {
          const before = v.speed;
          v.speed = Math.abs(v.speed) <= 0.35 ? 0 : pedBrakeSpeed(v.speed, dt);
          if (after && before > 0.35) {
            const step = pedEmergencyStep(v.speed, ahead + proposed, proposed, dt);
            if (step.capped) { cappedFrames++; const back = proposed - step.travel;
              ahead += back; travel -= back; v.speed = step.speed; }
          } else if (pedBrakeHoldPosition(before, ahead)) { ahead += proposed; travel -= proposed; }
        }
        held = pedThrottleHeld(hit, ahead, held);
        scale = nextPedThrottleScale(scale, held, dt);
        if (travel === prevTravel && Math.abs(v.speed) > 0.35) flatRolling++;
        minGap = Math.min(minGap, ahead - 2.35);
        if (v.speed === 0 && t > dt) break;
        if (t > 6) break;
      }
      return { flatRolling, cappedFrames, minGap, endGap: ahead - 2.35, travel };
    };
    const before = run(false, 2.95), after = run(true, 2.95);
    assert.ok(before.flatRolling >= 10, /* r303 gear engine braking stops the freeze sim a frame sooner at dt=0.1 (11) */ `dt ${dt}: freeze flat-rolling ${before.flatRolling}`);
    assert.equal(before.travel, 0, `dt ${dt}: freeze travel zero`);
    assert.equal(after.flatRolling, 0, `dt ${dt}: no flat travel at speed`);
    assert.ok(Math.abs(after.travel - 0.1) < 0.01, `dt ${dt}: travels to floor ${after.travel.toFixed(3)}`);
    assert.ok(after.minGap >= PED_EMERGENCY_FLOOR_M - 1e-9, `dt ${dt}: floor kept ${after.minGap.toFixed(3)}`);
    assert.ok(Math.abs(after.endGap - PED_EMERGENCY_FLOOR_M) < 0.01, `dt ${dt}: ends at floor`);
    // Clean detection-range stop: cap never binds, path identical.
    if (dt !== 0.1) {
      const cleanBefore = run(false, 12), cleanAfter = run(true, 12);
      assert.equal(cleanAfter.cappedFrames, 0, `dt ${dt}: clean stop never capped`);
      assert.ok(Math.abs(cleanAfter.travel - cleanBefore.travel) < 1e-9
        && Math.abs(cleanAfter.endGap - cleanBefore.endGap) < 1e-9,
        `dt ${dt}: clean stop identical`);
      assert.ok(cleanAfter.endGap >= PED_STOP_MARGIN, `dt ${dt}: clean margin kept`);
    }
  }
  // Host wiring: actual-hit-only ahead feeds the clamp, displacement
  // is interpolated prev->pos (not full reset) on the capped path.
  const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(idx, /pedDriveAhead230 = Math\.min\(pedDriveAhead230, along162 \* intended162\)/);
  assert.match(idx, /pedEmergencyStep\(intended162 \* vehicle\.speed, pedDriveAhead230 \+ travel230, travel230, dt\)/);
  assert.match(idx, /vehicle\.x = prevX \+ dx230 \* ratio230/);
});

test('ped predictive clamp: late predict keeps full margin, honest speed (r234)', () => {
  const v0 = 30 / 3.6, dt = 1 / 30;
  assert.equal(PED_PREDICT_FLOOR_M, PED_STOP_MARGIN);
  // Pure floor parameter: inside the margin a predictive hit allows
  // zero travel and reads speed 0; the drive floor would allow 0.10 m.
  assert.deepEqual(pedEmergencyStep(v0, 2.95, v0 * dt, dt, PED_PREDICT_FLOOR_M),
    { travel: 0, speed: 0, capped: true });
  assert.ok(pedEmergencyStep(v0, 2.95, v0 * dt, dt).travel > 0.09);
  // Junk floor fails safe like junk ahead.
  assert.deepEqual(pedEmergencyStep(v0, 2.95, v0 * dt, dt, NaN),
    { travel: 0, speed: 0, capped: true });
  // Host-order sim: walker outside corridor (side 1.6) stepping in
  // slowly (0.5 m/s), bumper gap already 0.60 m, gas held 30 km/h.
  // Before (r233): predictive hit fell into the position freeze —
  // 18 flat-travel frames while the HUD decayed, until corridor
  // entry handed over to the r230 clamp. After: one emergency
  // chunk, speed 0, gap preserved at 0.60 m, zero flat frames.
  const run = (after, gap0, side0, sideVel) => {
    const v = freshCar(20); v.speed = v0; v.gear = 2;
    let ahead = 2.35 + gap0, side = side0, travel = 0, t = 0;
    let scale = 1, held = false, flatRolling = 0, cappedFrames = 0;
    for (let i = 0; i < 900; i++) {
      const prevTravel = travel;
      stepVehicle(v, { throttle: scale, reverse: 0, brake: 0, creepHold: scale < 1,
        handbrake: false, steer: 0, grade: 0 }, dt);
      const proposed = v.speed * dt;
      travel += proposed; ahead -= proposed; t += dt; side += sideVel * dt;
      const driveHit = pedBlocksDrive(ahead, side, 1, v.speed, dt);
      const predict = !driveHit
        && pedEnteringCorridor(ahead, side, sideVel, 1, v.speed, { chunkDt: dt });
      const hit = driveHit || predict;
      if (hit && Math.abs(v.speed) > 0.02) {
        const before = v.speed;
        v.speed = Math.abs(v.speed) <= 0.35 ? 0 : pedBrakeSpeed(v.speed, dt);
        if (before > 0.35 && (driveHit || (after && predict))) {
          const step = pedEmergencyStep(v.speed, ahead + proposed, proposed, dt,
            driveHit ? undefined : PED_PREDICT_FLOOR_M);
          if (step.capped) { cappedFrames++; const back = proposed - step.travel;
            ahead += back; travel -= back; v.speed = step.speed; }
        } else if (pedBrakeHoldPosition(before, ahead)) { ahead += proposed; travel -= proposed; }
      }
      held = pedThrottleHeld(hit, Math.abs(side) < 1.3 ? ahead : Infinity, held);
      scale = nextPedThrottleScale(scale, held, dt);
      if (travel === prevTravel && Math.abs(v.speed) > 0.35) flatRolling++;
      if (v.speed === 0 && t > dt) break;
      if (t > 6) break;
    }
    return { flatRolling, cappedFrames, travel, endGap: ahead - 2.35 };
  };
  const before = run(false, 0.6, 1.6, -0.5), after = run(true, 0.6, 1.6, -0.5);
  assert.ok(before.flatRolling >= 10, /* r303 gear engine braking stops the freeze sim a frame sooner at dt=0.1 (11) */ `freeze flat frames ${before.flatRolling}`);
  assert.equal(after.flatRolling, 0, 'no flat travel at speed');
  assert.equal(after.travel, 0, 'margin not consumed toward outsider');
  assert.ok(Math.abs(after.endGap - 0.6) < 1e-9, 'gap preserved');
  // Gap 1.4 m: travels exactly the 0.40 m above the full margin.
  const wide = run(true, 1.4, 1.6, -0.5);
  assert.equal(wide.flatRolling, 0);
  assert.ok(Math.abs(wide.endGap - PED_PREDICT_FLOOR_M) < 0.01,
    `ends at full margin ${wide.endGap.toFixed(3)}`);
  // Clean predictive stop from detection reach: cap never binds,
  // path identical before/after.
  const cleanB = run(false, 9.0, 2.2, -0.8), cleanA = run(true, 9.0, 2.2, -0.8);
  assert.equal(cleanA.cappedFrames, 0, 'clean predict never capped');
  assert.ok(Math.abs(cleanA.travel - cleanB.travel) < 1e-9
    && Math.abs(cleanA.endGap - cleanB.endGap) < 1e-9, 'clean predict identical');
  assert.ok(cleanA.endGap >= PED_STOP_MARGIN, 'clean margin kept');
  // Host wiring: predictive ahead tracked separately, clamped at the
  // full-margin floor; clearance never feeds either ahead variable.
  const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(idx, /if \(predict218\) pedPredictAhead234 = Math\.min\(pedPredictAhead234, along162 \* intended162\)/);
  assert.match(idx, /pedEmergencyStep\(intended162 \* vehicle\.speed, pedPredictAhead234 \+ travel230, travel230, dt, PED_PREDICT_FLOOR_M\)/);
});

test('ped drive reach: along-axis approach extends detection (r236)', () => {
  const v0 = 30 / 3.6, dt = 1 / 30;
  const base = pedDetectionReach(v0, dt);
  const extended = base + 1.4 * pedStopTime(v0);
  // Unit: formula pinned at the boundary, mirror, away, junk, cap.
  assert.equal(pedBlocksDrive(extended - 0.01, 0.5, 1, v0, dt, -1.4), true, 'approach extends');
  assert.equal(pedBlocksDrive(extended + 0.01, 0.5, 1, v0, dt, -1.4), false, 'boundary exact');
  assert.equal(pedBlocksDrive(extended - 0.01, 0.5, 1, v0, dt, 0), false, 'static = old reach');
  assert.equal(pedBlocksDrive(base - 0.01, 0.5, 1, v0, dt, 1.4), true, 'away never shrinks');
  assert.equal(pedBlocksDrive(base + 0.01, 0.5, 1, v0, dt, 1.4), false, 'away no extension');
  assert.equal(pedBlocksDrive(-(extended - 0.01), 0.5, -1, -v0, dt, 1.4), true, 'reverse mirror');
  assert.equal(pedBlocksDrive(-(extended - 0.01), 0.5, -1, -v0, dt, -1.4), false, 'reverse away');
  assert.equal(pedBlocksDrive(2.5, 0, 1, 0, dt, NaN), true, 'junk keeps base block');
  assert.equal(pedBlocksDrive(base - 0.01, 0.5, 1, v0, dt, NaN), true, 'junk = base reach');
  assert.equal(pedBlocksDrive(extended - 0.01, 0.5, 1, v0, dt, Infinity), false, 'junk no extension');
  const capped = base + WALKER_VEL_CAP_MS * pedStopTime(v0);
  assert.equal(pedBlocksDrive(capped - 0.01, 0.5, 1, v0, dt, -10), true, 'cap allows to 2.5');
  assert.equal(pedBlocksDrive(capped + 0.01, 0.5, 1, v0, dt, -10), false, 'cap stops junk');
  assert.equal(pedBlocksDrive(2.69, 0, 1, 0, dt, -1.4), true, 'standstill box kept');
  assert.equal(pedBlocksDrive(2.71, 0, 1, 0, dt, -1.4), false, 'standstill no extension');
  assert.equal(pedBlocksDrive(11, 1.4, 1, v0, dt, -1.4), false, 'corridor not widened');
  assert.equal(pedBlocksDrive(base + 0.05, 0.5, 1, v0, dt, -0.05), false, 'deadband noise');
  // Host-order sim, gas held 30 km/h, walker inside corridor walking
  // toward the car at 1.4 m/s until the host box-hold gap 0.45 m.
  // Before: margin eaten during braking, stop at 0.45 m with
  // emergency-clamp chunks and a near miss. After: clean 1.16 m.
  const run = (after) => {
    const v = freshCar(20); v.speed = v0; v.gear = 2;
    let ahead = 2.35 + 16, travel = 0, t = 0, scale = 1, held = false;
    let cappedFrames = 0, flatRolling = 0, nearMiss = false, gapAtStop = null;
    for (let i = 0; i < 900; i++) {
      const prevTravel = travel;
      stepVehicle(v, { throttle: scale, reverse: 0, brake: 0, creepHold: scale < 1,
        handbrake: false, steer: 0, grade: 0 }, dt);
      const proposed = v.speed * dt;
      travel += proposed; ahead -= proposed; t += dt;
      if (ahead > 2.8) ahead -= 1.4 * dt; // walker toward, box-hold at 2.8
      const hit = pedBlocksDrive(ahead, 0.5, 1, v.speed, dt, after ? -1.4 : 0);
      if (hit && Math.abs(v.speed) > 0.02) {
        const before = v.speed;
        v.speed = Math.abs(v.speed) <= 0.35 ? 0 : pedBrakeSpeed(v.speed, dt);
        if (before > 0.35) {
          const step = pedEmergencyStep(v.speed, ahead + proposed, proposed, dt);
          if (step.capped) { cappedFrames++; const back = proposed - step.travel;
            ahead += back; travel -= back; v.speed = step.speed; }
        } else if (pedBrakeHoldPosition(before, ahead)) { ahead += proposed; travel -= proposed; }
        if (pedNearMiss(ahead, before)) nearMiss = true;
      }
      held = pedThrottleHeld(hit, ahead, held);
      scale = nextPedThrottleScale(scale, held, dt);
      if (travel === prevTravel && Math.abs(v.speed) > 0.35) flatRolling++;
      if (v.speed === 0 && t > 0.5) { gapAtStop = ahead - 2.35; break; }
      if (t > 8) break;
    }
    return { cappedFrames, flatRolling, nearMiss, gapAtStop };
  };
  const before = run(false), after = run(true);
  assert.ok(before.gapAtStop < 0.6, `before margin eaten ${before.gapAtStop.toFixed(3)}`);
  /* r303: stronger low-gear engine braking now stops the before-run before the clamp/near-miss bind; the after-run safety assertions below are the contract */
  assert.ok(after.gapAtStop >= PED_STOP_MARGIN, `after margin kept ${after.gapAtStop.toFixed(3)}`);
  assert.equal(after.cappedFrames, 0, 'after no clamp');
  assert.equal(after.nearMiss, false, 'after no near miss');
  assert.equal(after.flatRolling, 0, 'after no flat travel');
  // Host wiring: measured along-axis velocity feeds the drive hit.
  const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(idx, /const alongVel236 = velX218 \* fx \+ velZ218 \* fz/);
  assert.match(idx, /pedBlocksDrive\(along162, side162, intended162, player\.speed, dt, alongVel236\)/);
});

test('static rolling friction: tiny throttle holds at zero, breakaway unchanged (r281)', () => {
  const run = (input, secs = 10, speed0 = 0) => {
    const v = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
    v.speed = speed0;
    let signChanges = 0, prev = 0;
    for (let i = 0; i < secs * 60; i++) {
      stepVehicle(v, input, 1 / 60);
      if (prev !== 0 && v.speed !== 0 && Math.sign(v.speed) !== Math.sign(prev)) signChanges++;
      if (v.speed !== 0) prev = v.speed;
    }
    return { v, signChanges };
  };
  // Drive accel under rolling resistance (0.12 m/s^2): held at
  // exactly 0. Before r281 throttle .02 crossed zero 399 times/10 s.
  // Manual here: in automatic the creep floor (last test) now
  // carries a tiny pedal at creep speed instead of holding zero.
  for (const th of [.01, .02, .03, .04]) {
    const { v, signChanges } = run({ throttle: th, manual: true });
    assert.equal(v.speed, 0, `throttle ${th} speed`);
    assert.equal(v.z, 0, `throttle ${th} travel`);
    assert.equal(signChanges, 0, `throttle ${th} jitter`);
  }
  for (const rv of [.02, .04]) {
    const { v, signChanges } = run({ reverse: rv });
    assert.equal(v.speed, 0, `reverse ${rv} speed`);
    assert.equal(signChanges, 0, `reverse ${rv} jitter`);
  }
  // Above breakaway the net is the rolling net, as before
  // (manual, so the automatic creep floor does not add to it).
  const above = run({ throttle: .05, manual: true });
  assert.ok(above.v.speed > .19 && above.v.speed < .23, `throttle .05 ${above.v.speed}`);
  const revAbove = run({ reverse: .06 });
  assert.ok(revAbove.v.speed < -.1 && revAbove.v.speed > -.14, `reverse .06 ${revAbove.v.speed}`);
  const full = run({ throttle: 1 }, 1);
  assert.ok(full.v.speed > 2.4 && full.v.speed < 2.8, `full launch ${full.v.speed}`);
  // Mild grade holds from rest; 2% still rolls back. Manual, so
  // r308 idle creep (automatic only) does not pull up the grade.
  assert.equal(run({ grade: .01, manual: true }).v.speed, 0, 'grade 1% holds');
  assert.ok(run({ grade: .02, manual: true }).v.speed < -.4, 'grade 2% rolls back');
  // Tiny nonzero speed is captured, not bounced across zero.
  for (const s0 of [.001, -.001, .003]) {
    const { v, signChanges } = run({ throttle: .02, manual: true }, 2, s0);
    assert.equal(v.speed, 0, `capture ${s0}`);
    assert.equal(signChanges, 0, `capture jitter ${s0}`);
  }
  // Coast to a stop stays monotonic and ends at exactly 0.
  const coast = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
  coast.speed = 1; coast.gear = 0; // manual neutral: r308 auto creep would hold ~6 km/h
  let last = 1;
  for (let i = 0; i < 60 * 9; i++) {
    stepVehicle(coast, { manual: true }, 1 / 60);
    assert.ok(coast.speed <= last + 1e-12 && coast.speed >= 0, 'coast monotonic');
    last = coast.speed;
  }
  assert.equal(coast.speed, 0, 'coast ends at 0');
  // Reverse while creeping forward brakes like the brake pedal, no
  // stacked drive force past grip (was -9.82 vs brake-only -7.62),
  // then reverse drive engages seamlessly once stopped.
  const creepRev = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
  creepRev.speed = 0.5;
  stepVehicle(creepRev, { reverse: 1 }, 1 / 60);
  const creepBrake = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
  creepBrake.speed = 0.5;
  stepVehicle(creepBrake, { brake: 1 }, 1 / 60);
  assert.equal(creepRev.accel, creepBrake.accel, 'reverse creep accel = brake-only');
  for (let i = 0; i < 59; i++) stepVehicle(creepRev, { reverse: 1 }, 1 / 60);
  assert.ok(creepRev.speed < -1, `reverse engages after stop ${creepRev.speed}`);
  // Reverse tapers into the -4.2 cap over the last 1.0 m/s
  // (smoothstep): launch accel unchanged, no clamp jerk (was
  // 90 m/s3), settles near -4.06 without crossing the cap.
  const revTaper = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
  stepVehicle(revTaper, { reverse: 1 }, 1 / 60);
  assert.ok(Math.abs(revTaper.accel + 2.08) < 0.01, `reverse launch unchanged ${revTaper.accel}`);
  let prevAccel = revTaper.accel, maxJerk = 0;
  for (let i = 0; i < 60 * 6; i++) {
    stepVehicle(revTaper, { reverse: 1 }, 1 / 60);
    maxJerk = Math.max(maxJerk, Math.abs(revTaper.accel - prevAccel) * 60);
    prevAccel = revTaper.accel;
    assert.ok(revTaper.speed >= -4.2, `reverse cap ${revTaper.speed}`);
  }
  assert.ok(maxJerk < 10, `reverse taper jerk ${maxJerk}`);
  assert.ok(revTaper.speed < -4.0 && revTaper.speed > -4.12, `reverse settles ${revTaper.speed}`);
  const revAtCap = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
  revAtCap.speed = -4.2;
  for (let i = 0; i < 120; i++) stepVehicle(revAtCap, { reverse: 1 }, 1 / 60);
  assert.ok(revAtCap.speed > -4.12 && revAtCap.speed < -4.0, `reverse from cap settles ${revAtCap.speed}`);
  // Automatic reverse host gate (r289): input tapers smoothstep
  // -1.9 -> -2.8 and overshoot brake is proportional past -2.9.
  // Before: hard input cut at -2.8 plus sudden brake 0.8 sawtoothed
  // -2.71..-2.84, accel flipping -2.08/+6.12, jerk 492, 324 toggles
  // in 12 s. Mirror of the index.html gate, bound by the name check.
  const idx289 = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(idx289, /autoRevTaper289/);
  const autoRev = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
  let prevA289 = 0, jerk289 = 0, toggles289 = 0, prevOn289 = null;
  for (let i = 0; i < 60 * 12; i++) {
    const t289 = Math.min(1, Math.max(0, (-autoRev.speed - 1.9) / 0.9));
    const rev289 = autoRev.speed <= 0.35 ? 1 - t289 * t289 * (3 - 2 * t289) : 0;
    const brake289 = autoRev.speed < -2.9
      ? Math.min(1, Math.max(0, (-autoRev.speed - 2.9) / 0.3)) * 0.8 : 0;
    const on289 = rev289 > 0.01;
    if (prevOn289 !== null && on289 !== prevOn289) toggles289++;
    prevOn289 = on289;
    stepVehicle(autoRev, { reverse: rev289, brake: brake289 }, 1 / 60);
    if (i > 5) jerk289 = Math.max(jerk289, Math.abs(autoRev.accel - prevA289) * 60);
    prevA289 = autoRev.accel;
    assert.ok(autoRev.speed >= -2.85, `auto reverse cap ${autoRev.speed}`);
  }
  assert.equal(toggles289, 0, 'auto reverse no toggling');
  assert.ok(jerk289 < 10, `auto reverse jerk ${jerk289}`);
  assert.ok(autoRev.speed < -2.6 && autoRev.speed > -2.75,
    `auto reverse settles ${autoRev.speed}`);
  // r292: at that settle the tapered pedal read rpm 978 / load 0.028
  // (idle sound reversing 9.6 km/h, down from 2206 / 0.47 at 1 s).
  // Reverse-speed floor: rpm ~1790, load ~0.32; manual full reverse
  // unchanged at 2300 / 0.5 (pedal terms still dominate).
  assert.ok(autoRev.rpm > 1700 && autoRev.rpm < 1900,
    `auto reverse settle rpm ${autoRev.rpm}`);
  assert.ok(autoRev.engineLoad > 0.28 && autoRev.engineLoad < 0.36,
    `auto reverse settle load ${autoRev.engineLoad}`);
  assert.equal(engineAudio(autoRev).rpm, autoRev.rpm);
  assert.ok(revTaper.rpm >= 2250 && revTaper.engineLoad >= 0.49,
    `manual reverse rpm/load ${revTaper.rpm}/${revTaper.engineLoad}`);
  // Release decays smoothly with speed, no load cliff at taper 0;
  // a restored reversing car reads the same floor, not idle.
  const relLoad = autoRev.engineLoad;
  stepVehicle(autoRev, {}, 1 / 60);
  assert.ok(autoRev.engineLoad > relLoad - 0.02,
    `reverse release load cliff ${relLoad} -> ${autoRev.engineLoad}`);
  const restoredRev = restoreVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 30, speed: -2.67 });
  assert.ok(restoredRev.rpm > 1700, `restored reverse rpm ${restoredRev.rpm}`);
  const restoredFwd = restoreVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 30, speed: 0 });
  assert.equal(restoredFwd.rpm, 900, 'restored standstill idle unchanged');
  // Gravity rollback is not powered reverse: pedal-free rollback
  // down 10% used to read rpm 2300 / load 0.5 through the reverse
  // floor (1781/0.32 at 6%), full reverse revs in D with no
  // reverse selected. The floor now latches on the reverse pedal
  // and clears at a stop, so rollback reads idle (creep slip
  // only, decaying as the car runs away), powered reverse above
  // is unchanged, and a fresh reverse press after a rollback
  // re-engages the floor. Physics is untouched: rollback speed
  // is the same -15.12 km/h cap.
  const rollBack = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 36 });
  rollBack.engineTempC = 90;
  for (let i = 0; i < 600; i++)
    stepVehicle(rollBack, { grade: 0.10 }, 1 / 60);
  assert.ok(Math.abs(rollBack.speed * 3.6 + 15.12) < 0.05,
    `rollback speed unchanged ${rollBack.speed * 3.6}`);
  assert.ok(rollBack.rpm <= 920 && rollBack.engineLoad <= 0.02,
    `gravity rollback idle ${rollBack.rpm}/${rollBack.engineLoad}`);
  const roll6 = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 36 });
  roll6.engineTempC = 90;
  for (let i = 0; i < 600; i++)
    stepVehicle(roll6, { grade: 0.06 }, 1 / 60);
  assert.ok(roll6.rpm <= 920 && roll6.engineLoad <= 0.02,
    `6% rollback idle ${roll6.rpm}/${roll6.engineLoad}`);
  // Reverse pressed during that rollback is powered reverse again:
  // the floor returns with the pedal, no cliff the other way.
  for (let i = 0; i < 60; i++)
    stepVehicle(rollBack, { grade: 0.10, reverse: 1 }, 1 / 60);
  assert.ok(rollBack.rpm >= 2250 && rollBack.engineLoad >= 0.49,
    `reverse after rollback ${rollBack.rpm}/${rollBack.engineLoad}`);
  // Corrupt latch value never engages the floor by itself.
  const rollBad = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 36 });
  rollBad.engineTempC = 90; rollBad.reverseEngaged = 'yes';
  for (let i = 0; i < 600; i++)
    stepVehicle(rollBad, { grade: 0.10 }, 1 / 60);
  assert.ok(rollBad.rpm <= 920 && rollBad.engineLoad <= 0.02,
    `corrupt latch idle ${rollBad.rpm}/${rollBad.engineLoad}`);
  // The gear follows the same latch, not the speed sign: it used
  // to flip to -1 on any rollback, so the pedal-free rollbacks
  // above showed R in D while rpm/load said idle. Gravity
  // rollback now reads D 1st with identical speeds (converter
  // drag keeps its rate), powered reverse and its release read
  // -1, a corrupt latch never selects R, and pressing reverse
  // during a rollback selects it at once.
  assert.equal(roll6.gear, 1, '6% gravity rollback stays in D 1st');
  assert.equal(rollBad.gear, 1, 'corrupt latch rollback stays in D 1st');
  assert.equal(rollBack.gear, -1, 'reverse pressed in rollback selects R');
  assert.equal(autoRev.gear, -1, 'powered reverse release stays in R');
  assert.equal(restoredRev.gear, -1, 'restored reverse still assumes R');
  // r295+r298: rpm proportional to speed within the gear, each gear
  // topping at 4100, and restore reads the zero-throttle economy map
  // (gear 2/2050 at 32, 4/2050 at 64, 5/2460 at 96, 3280 at 128).
  for (const [kmh, gear, rpm] of [[32, 2, 2050], [64, 4, 2050],
      [96, 5, 2460], [128, 5, 3280], [160, 5, 4100]]) {
    const r295 = restoreVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 30, speed: kmh / 3.6 });
    assert.equal(r295.gear, gear, `restored gear at ${kmh}`);
    assert.ok(Math.abs(r295.rpm - rpm) <= 2,
      `restored rpm at ${kmh}: ${r295.rpm} vs ${rpm}`);
  }
  // r301: start from the gear below each boundary (a fresh gear-1
  // car at 97 now walks up one shift per dwell instead of
  // teleporting, so it is no longer the landing-rpm probe).
  for (const [kmh, startGear] of [[33, 1], [65, 3], [97, 4], [129, 5]]) {
    const v295 = freshCar(30); v295.speed = kmh / 3.6; v295.gear = startGear;
    stepVehicle(v295, {}, 1 / 60);
    assert.ok(v295.rpm > 1900, `upshift landing rpm at ${kmh}: ${v295.rpm}`);
  }
  // r298 economy map + hysteresis: 90 km/h light cruise is 5th at
  // ~2411 (was 3rd ~3950); full throttle holds gears to the old
  // fifths; flooring it kickdowns (90: 5->4, 50: down to 2); and a
  // speed inside the hysteresis gap keeps whichever gear it had.
  const cruise298 = freshCar(30); cruise298.speed = 90 / 3.6;
  cruise298.gear = 5; // already cruising (r301 walks up from 1st)
  stepVehicle(cruise298, { throttle: 0.3 }, 1 / 60);
  assert.equal(cruise298.gear, 5, '90 km/h light cruise gear');
  assert.ok(cruise298.rpm > 2300 && cruise298.rpm < 2550,
    `90 km/h light-throttle cruise rpm ${cruise298.rpm}`);
  const hold298 = freshCar(30); hold298.speed = 90 / 3.6; hold298.gear = 3;
  stepVehicle(hold298, { throttle: 1 }, 1 / 60);
  assert.equal(hold298.gear, 3, 'full throttle holds 3rd at 90');
  const kick90 = freshCar(30); kick90.speed = 90 / 3.6; kick90.gear = 5;
  stepVehicle(kick90, { throttle: 1 }, 1 / 60);
  assert.equal(kick90.gear, 4, 'kickdown 5->4 at 90 full throttle');
  const kick50 = freshCar(30); kick50.speed = 50 / 3.6; kick50.gear = 5;
  stepVehicle(kick50, { throttle: 1 }, 1 / 60);
  // r301: first kickdown shift is immediate, the rest follow the
  // 0.2 s downshift dwell — 2nd by ~0.4 s, never skipped.
  assert.equal(kick50.gear, 4, 'kickdown first shift 5->4 at 50');
  const kickSeq = [4];
  for (let i = 0; i < 36; i++) {
    stepVehicle(kick50, { throttle: 1 }, 1 / 60);
    if (kickSeq[kickSeq.length - 1] !== kick50.gear) kickSeq.push(kick50.gear);
  }
  assert.deepEqual(kickSeq, [4, 3, 2], 'kickdown walks 5->4->3->2');
  assert.equal(kick50.gear, 2, 'kickdown reaches 2nd at 50 full throttle');
  for (const startGear of [3, 4]) {
    const hyst = freshCar(30); hyst.speed = 67.2 / 3.6; hyst.gear = startGear;
    stepVehicle(hyst, { throttle: 0.5 }, 1 / 60);
    assert.equal(hyst.gear, startGear,
      `hysteresis gap keeps gear ${startGear} at 67.2 km/h`);
  }
  const corrupt = freshCar(30); corrupt.speed = 90 / 3.6; corrupt.gear = 2.5;
  stepVehicle(corrupt, { throttle: 0.3 }, 1 / 60);
  assert.equal(corrupt.gear, 5, 'corrupt prevGear sanitized, map settles');
  // r301 sequential shifts with dwell: lift-off at 90 was
  // 3rd/4200 -> 5th/2308 in one 1/60 step. Now 3->4 at once
  // (~2883), still 4th at 0.3 s, 5th by 0.45 s.
  const lift300 = freshCar(30); lift300.speed = 90 / 3.6; lift300.gear = 3;
  stepVehicle(lift300, { throttle: 1 }, 1 / 60);
  assert.equal(lift300.gear, 3, 'full throttle holds 3rd at 90 (r301)');
  stepVehicle(lift300, {}, 1 / 60);
  assert.equal(lift300.gear, 4, 'lift-off first upshift immediate');
  assert.ok(lift300.rpm > 2700 && lift300.rpm < 3050,
    `lift-off 4th rpm ${lift300.rpm}`);
  for (let i = 0; i < 18; i++) stepVehicle(lift300, {}, 1 / 60);
  assert.equal(lift300.gear, 4, 'upshift dwell holds 4th at ~0.3 s');
  for (let i = 0; i < 12; i++) stepVehicle(lift300, {}, 1 / 60);
  assert.equal(lift300.gear, 5, 'lift-off reaches 5th by ~0.5 s');
  // The multi-shift target latches only while demand persists:
  // lifting off mid-kickdown cancels the remaining downshifts
  // instead of landing in 2nd. (Keeping the throttle down does
  // reach 2nd above, even though speed crosses the 52.5 km/h
  // hysteresis edge during the dwell.)
  const cancel300 = freshCar(30); cancel300.speed = 50 / 3.6;
  cancel300.gear = 5;
  stepVehicle(cancel300, { throttle: 1 }, 1 / 60);
  assert.equal(cancel300.gear, 4, 'kickdown starts before cancel');
  for (let i = 0; i < 36; i++) stepVehicle(cancel300, {}, 1 / 60);
  assert.equal(cancel300.gear, 4, 'lift-off cancels queued kickdown');
  // Corrupt dwell cannot lock the box: NaN sanitizes to 0 (shift
  // now), a huge value clamps to the 0.4 s upshift dwell.
  const nanWait = freshCar(30); nanWait.speed = 50 / 3.6; nanWait.gear = 5;
  nanWait.shiftWaitS = NaN;
  stepVehicle(nanWait, { throttle: 1 }, 1 / 60);
  assert.equal(nanWait.gear, 4, 'NaN shiftWaitS sanitized, shift proceeds');
  const hugeWait = freshCar(30); hugeWait.speed = 90 / 3.6; hugeWait.gear = 3;
  hugeWait.shiftWaitS = 1e9;
  stepVehicle(hugeWait, {}, 1 / 60);
  assert.equal(hugeWait.gear, 3, 'huge shiftWaitS clamps, no instant shift');
  for (let i = 0; i < 30; i++) stepVehicle(hugeWait, {}, 1 / 60);
  assert.equal(hugeWait.gear, 4, 'clamped dwell expires within ~0.5 s');
  // Manual flag skips the map and zeroes the dwell: the host's
  // gear stands in manual, and auto resumes shifting at once.
  const manual300 = freshCar(30); manual300.speed = 90 / 3.6;
  manual300.gear = 2; manual300.shiftWaitS = 0.4;
  stepVehicle(manual300, { manual: true }, 1 / 60);
  assert.equal(manual300.gear, 2, 'manual gear stands, map skipped');
  stepVehicle(manual300, {}, 1 / 60);
  assert.equal(manual300.gear, 3, 'auto resumes one shift at once');
  // Launch slip: full throttle from rest reads the 2200 stall floor
  // and stays eager at 10 km/h, instead of the old flat 1800.
  const launch295 = freshCar(30);
  stepVehicle(launch295, { throttle: 1 }, 1 / 60);
  assert.ok(launch295.rpm >= 2150 && launch295.rpm <= 2250,
    `launch stall rpm ${launch295.rpm}`);
  const creep295 = freshCar(30); creep295.speed = 10 / 3.6;
  stepVehicle(creep295, { throttle: 1 }, 1 / 60);
  assert.ok(creep295.rpm > 2100, `10 km/h full-throttle rpm ${creep295.rpm}`);
  // r303 engine braking by gear: lifting off at 60 km/h used to
  // reach 35.1 km/h after 10 s in every gear. Now manual gears
  // separate (2nd strongest of these, 5th weakest), neutral and
  // a corrupt gear coast on drag/rolling alone, and a light
  // brake pedal never stops worse than lifting off (max()).
  const coast303 = (gear, input = { manual: true }) => {
    const v = freshCar(30); v.speed = 60 / 3.6; v.gear = gear;
    for (let i = 0; i < 600; i++) stepVehicle(v, input, 1 / 60);
    return v.speed * 3.6;
  };
  const g2 = coast303(2), g3 = coast303(3), g5 = coast303(5);
  assert.ok(g2 > 26 && g2 < 29, `60 lift-off 10 s gear2 ${g2.toFixed(1)}`);
  assert.ok(g3 > g2 + 3 && g5 > g3 + 6,
    `gear order 2<3<5: ${g2.toFixed(1)}/${g3.toFixed(1)}/${g5.toFixed(1)}`);
  assert.ok(coast303(0) > 50, 'neutral coasts, no engine braking');
  assert.ok(Math.abs(coast303(2.5) - coast303(0)) < 0.01,
    'corrupt gear brakes as neutral');
  assert.ok(coast303(2, { manual: true, brake: 0.05 }) <= g2 + 0.01,
    'light brake never worse than lift-off');
  // Downhill: on a 6% descent at 30 km/h manual 2nd holds the car
  // back while 5th lets it gain speed (engine braking ~0.63 vs
  // 0.25 against slope accel ~0.59 before drag/rolling).
  const hill303 = (gear) => {
    const v = freshCar(30); v.speed = 30 / 3.6; v.gear = gear;
    for (let i = 0; i < 300; i++)
      stepVehicle(v, { manual: true, grade: -0.06 }, 1 / 60);
    return v.speed * 3.6;
  };
  assert.ok(hill303(2) < 30, `6% descent gear2 holds ${hill303(2).toFixed(1)}`);
  assert.ok(hill303(5) > 30, `6% descent gear5 gains ${hill303(5).toFixed(1)}`);
  // r306 idle fade: engine braking smoothsteps out between 1600
  // and the 900 idle (implied rpm from speed+gear), so it no
  // longer drags the car far below idle speed in gear. Manual 1st
  // lifted off at 30 reached 3.5 km/h after 10 s in r303; idle
  // speed in 1st is ~7, in 2nd ~14. The curve never rises, the
  // car still stops on rolling resistance alone, and reverse
  // settles near its ~5.9 km/h idle speed instead of braking to
  // a halt. 5th at 60 (1538 rpm) is already inside the fade, so
  // it coasts closer to neutral than r303's 41.7 — downshift for
  // engine braking — but still separates from neutral.
  const coast306 = (kmh, gear, secs = 10) => {
    const v = freshCar(30); v.speed = kmh / 3.6; v.gear = gear;
    let prev = v.speed, rose = false;
    for (let i = 0; i < secs * 60; i++) {
      stepVehicle(v, { manual: true }, 1 / 60);
      if (Math.abs(v.speed) > Math.abs(prev) + 1e-9) rose = true;
      prev = v.speed;
    }
    return { kmh: v.speed * 3.6, rose };
  };
  const g1_30 = coast306(30, 1), g2_30 = coast306(30, 2);
  assert.ok(g1_30.kmh > 6 && g1_30.kmh < 9 && !g1_30.rose,
    `gear1 30 lift-off 10 s settles near idle speed ${g1_30.kmh.toFixed(1)}`);
  assert.ok(g2_30.kmh > 13 && g2_30.kmh < 17,
    `gear2 30 lift-off 10 s settles near idle speed ${g2_30.kmh.toFixed(1)}`);
  assert.equal(coast306(30, 1, 30).kmh, 0,
    'gear1 lift-off still stops on rolling resistance');
  const rev306 = coast306(-15, -1);
  assert.ok(rev306.kmh < -3.5 && rev306.kmh > -6 && !rev306.rose,
    `reverse lift-off settles near idle speed ${rev306.kmh.toFixed(1)}`);
  assert.ok(g5 > 43 && g5 < coast303(0) - 5,
    `gear5 60 inside fade, still under neutral: ${g5.toFixed(1)}`);
  // r308 idle creep, automatic only: in D with every pedal
  // released the car used to sit at exactly 0 forever. Now it
  // creeps toward the 1st-gear idle speed (~7 km/h taxi) and
  // settles just under it against rolling resistance; brake,
  // handbrake, manual, empty tank and the host ped hold
  // (creepHold) all keep it at exactly 0, and a loaded car
  // creeps slower. From rest creep plus static capture holds a
  // 3% grade and still rolls back on 6%.
  const creep308 = (input = {}, secs = 10, opts = {}) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 30, ...opts });
    if (input._gear !== undefined) v.gear = input._gear;
    for (let i = 0; i < secs * 60; i++) stepVehicle(v, input, 1 / 60);
    return v.speed * 3.6;
  };
  const creepFlat = creep308();
  assert.ok(creepFlat > 5 && creepFlat < 7,
    `auto idle creep settles under idle speed ${creepFlat.toFixed(1)}`);
  assert.equal(creep308({ brake: 0.8 }), 0, 'brake holds against creep');
  assert.equal(creep308({ handbrake: true }), 0, 'handbrake holds against creep');
  assert.equal(creep308({ manual: true, _gear: 1 }), 0, 'manual never creeps');
  assert.equal(creep308({ creepHold: true }), 0, 'ped hold stops creep');
  assert.equal(creep308({}, 10, { fuelLiters: 0 }), 0, 'empty tank never creeps');
  const creepLoaded = creep308({}, 10, { loadKg: 500 });
  assert.ok(creepLoaded > 3.5 && creepLoaded < creepFlat,
    `loaded creep slower ${creepLoaded.toFixed(1)} vs ${creepFlat.toFixed(1)}`);
  assert.equal(creep308({ grade: 0.03 }), 0, 'creep holds 3% grade from rest');
  assert.ok(creep308({ grade: 0.06 }) < -1, '6% grade still rolls back');
  assert.ok(creep308({ grade: 0.01 }) > 3, 'creep climbs 1% grade');
  // Class top speed drives frac: a 130 km/h microbus restored at
  // 32 km/h is in 2nd at ~2523, not the taxi's 2050.
  const bus295 = restoreVehicle(
    { body: { wheelbase_m: 3.6 }, physics: { brake_mps2: 6, grip: 0.75,
      mass_kg: 2100, power_hp: 130, tank_liters: 70, top_speed_kmh: 130 } },
    { power_factor: 1 }, { fuelLiters: 30, speed: 32 / 3.6 });
  assert.equal(bus295.gear, 2, 'microbus restored gear at 32');
  assert.ok(Math.abs(bus295.rpm - 2523) <= 3,
    `microbus restored rpm ${bus295.rpm}`);
  // r313 auto-hold + creep ramp. Host gate mirrored: S is brake
  // above 0.35 m/s and reverse at/below it, unless the latch
  // holds. Braking from 30 to a stop and releasing must stay at
  // exactly 0 (flat and 6% grade, loaded too) instead of backing
  // up or creeping away; gas pulls away, a fresh S press after
  // release reverses, and S from rest still reverses untouched.
  const host310 = (script, secs = 14, opts = {}) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 30, ...opts });
    v.speed = opts.speed0 ?? 30 / 3.6; v.gear = v.speed > 0 ? 2 : 1;
    let hold = { hold: false, armed: false, brakeWas: false };
    for (let i = 0; i < secs * 60; i++) {
      const { gas = false, brake = false, hand = false,
        manual = false } = script(i / 60);
      hold = nextAutoHold(hold,
        { brake, gas, handbrake: hand, manual, speed: v.speed });
      const taper = (() => { const x = Math.min(1,
        Math.max(0, (-v.speed - 1.9) / 0.9));
        return 1 - x * x * (3 - 2 * x); })();
      stepVehicle(v, { throttle: gas && !brake && !hand ? 1 : 0, manual,
        reverse: !manual && brake && !gas && !hold.hold &&
          v.speed <= 0.35 ? taper : 0,
        brake: hold.hold ? 0.8 : !brake ? 0
          : (manual || gas || v.speed > 0.35) ? 0.8 : 0,
        handbrake: hand, steer: 0, grade: opts.grade ?? 0 }, 1 / 60);
    }
    return { kmh: v.speed * 3.6, hold };
  };
  const stop310 = host310(t => ({ brake: t < 4 }));
  assert.equal(stop310.kmh, 0, 'auto-hold stays stopped after release');
  assert.equal(stop310.hold.hold, true, 'auto-hold latched');
  assert.equal(host310(t => ({ brake: t < 4 }), 14, { grade: 0.06 }).kmh, 0,
    'auto-hold holds 6% grade');
  assert.equal(host310(t => ({ brake: t < 4 }), 14,
    { grade: 0.06, loadKg: 500 }).kmh, 0, 'loaded auto-hold holds 6%');
  assert.equal(host310(() => ({ brake: true })).kmh, 0,
    'keeping S held no longer backs the car up');
  assert.ok(host310(t => ({ brake: t < 4, gas: t >= 6 }), 10).kmh > 20,
    'gas pulls away from auto-hold');
  assert.ok(host310(t => ({ brake: t < 4 || t >= 6 }), 10).kmh < -8,
    'fresh S press after release reverses');
  const rest310 = host310(() => ({ brake: true }), 5, { speed0: 0 });
  assert.ok(rest310.kmh < -8 && !rest310.hold.hold,
    'S from rest still reverses, no hold');
  // Latch transitions: manual/handbrake/corrupt cancel, gas+brake
  // keeps, speed alone never cancels an engaged hold (shunted:
  // the host keeps braking at 1.0).
  const held310 = { hold: true, armed: false, brakeWas: false };
  assert.equal(nextAutoHold(held310, { manual: true, speed: 0 }).hold, false);
  assert.equal(nextAutoHold(held310, { handbrake: true, speed: 0 }).hold, false);
  assert.equal(nextAutoHold(held310, { speed: NaN }).hold, false);
  assert.equal(nextAutoHold(held310, { gas: true, brake: true, speed: 0 }).hold, true);
  assert.equal(nextAutoHold(held310, { speed: 2 }).hold, true);
  // Fresh S while held and rolling (shunted) is a brake press, not
  // reverse; at rest it is reverse intent.
  assert.equal(nextAutoHold(held310, { brake: true, speed: 2 }).hold, true);
  assert.equal(nextAutoHold(held310, { brake: true, speed: -2 }).hold, true);
  assert.equal(nextAutoHold(held310, { brake: true, speed: 0 }).hold, false);
  // S held under manual/handbrake inhibits reverse until released.
  assert.equal(nextAutoHold({}, { brake: true, manual: true, speed: 0 }).inhibit, true);
  assert.equal(nextAutoHold({}, { brake: true, handbrake: true, speed: 0 }).inhibit, true);
  // Creep ramp: first frames at rest stay at exactly 0 on the
  // flat (ped detection window), grade hold from rest unchanged.
  const ramp310 = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
  for (let i = 0; i < 3; i++) stepVehicle(ramp310, {}, 1 / 60);
  assert.equal(ramp310.speed, 0, 'creep ramp: no first-frame leak');
  assert.equal(creep308({ grade: 0.05 }), 0, 'ramp still holds 5% from rest');
  // r317 idle governor: load no longer shrinks the creep cap, so a
  // loaded car holds the same 5% grade from rest as an unloaded
  // one (before: taxi +500 kg rolled back to -9.84 km/h on 5%),
  // still rolls back on 6%, and still creeps slower on the flat.
  assert.equal(creep308({ grade: 0.05 }, 10, { loadKg: 500 }), 0,
    'loaded creep holds 5% grade from rest');
  assert.ok(creep308({ grade: 0.06 }, 10, { loadKg: 500 }) < -1,
    'loaded 6% grade still rolls back');
  // Same for the microbus class: +1000 kg used to roll back to
  // -3.46 km/h on a 4% grade; now it holds 4% and 5% from rest.
  const BUS317 = { body: { wheelbase_m: 3.6 }, physics: { brake_mps2: 6,
    grip: 0.75, mass_kg: 2100, power_hp: 130, tank_liters: 70,
    top_speed_kmh: 130 } };
  const busCreep317 = (grade) => {
    const v = createVehicle(BUS317, { power_factor: 1 },
      { fuelLiters: 30, loadKg: 1000 });
    for (let i = 0; i < 600; i++) stepVehicle(v, { grade }, 1 / 60);
    return v.speed * 3.6;
  };
  assert.equal(busCreep317(0.04), 0, 'loaded microbus holds 4% grade');
  assert.equal(busCreep317(0.05), 0, 'loaded microbus holds 5% grade');
  // Weak-fuel governor: the creep target scales with power_factor,
  // which used to starve the proportional term — pf 0.5 loaded
  // taxi rolled back to -9.03 km/h on 5%, loaded microbus -8.97.
  // The governor divides by the clamped factor, so both hold 5%
  // again, 6% still rolls back (cap unmoved), and flat creep on
  // weak fuel still settles slower than on pf 1.
  const weakFuel = (spec, loadKg, grade, pf = 0.5) => {
    const v = createVehicle(spec, { power_factor: pf },
      { fuelLiters: 30, loadKg });
    let min = 0;
    for (let i = 0; i < 600; i++) {
      stepVehicle(v, { grade }, 1 / 60);
      min = Math.min(min, v.speed * 3.6);
    }
    return { kmh: v.speed * 3.6, min };
  };
  // From rest, 10 s: min === 0 pins no transient sag either.
  assert.equal(weakFuel(TAXI, 500, 0.05).min, 0,
    'pf0.5 loaded taxi holds 5% grade from rest');
  assert.equal(weakFuel(BUS317, 1000, 0.05).min, 0,
    'pf0.5 loaded microbus holds 5% grade from rest');
  assert.ok(weakFuel(TAXI, 500, 0.06).kmh < -1,
    'pf0.5 loaded taxi still rolls back on 6%');
  const weakFlat = weakFuel(TAXI, 500, 0).kmh;
  assert.ok(weakFlat > 2.6 && weakFlat < creepLoaded,
    `pf0.5 flat creep slower than pf1 ${weakFlat.toFixed(1)}`);
  // Uncapped proportional probes pin the divisor itself (grade
  // holds are cap/capture-saturated): pf 0.5 divides, pf > 1 does
  // not reduce.
  const propAccel = (speed, pf, loadKg = 0) => {
    const v = createVehicle(TAXI, { power_factor: pf },
      { fuelLiters: 30, loadKg });
    v.speed = speed; v.gear = 1; v.creepRamp = 1;
    stepVehicle(v, { grade: 0 }, 1 / 60);
    return v.accel;
  };
  assert.ok(Math.abs(propAccel(0.7, 0.5, 500) - 0.057) < 0.008,
    `pf0.5 proportional term divided ${propAccel(0.7, 0.5, 500)}`);
  assert.ok(Math.abs(propAccel(1.6, 1.05) - propAccel(1.6, 1.2)) < 0.001,
    'pf above 1 does not reduce creep');
  // Rollback fade: creep used to cliff off whole at the -0.1 m/s
  // gear flip. Accel across the flip on a 6% grade is now
  // continuous, fades through the band, and is gone by -1.0 m/s;
  // manual and ped hold still get no creep in the band.
  const rollbackAccel = (speed, input = {}) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: input._fuel ?? 30 });
    v.speed = speed; v.gear = speed < -0.1 ? -1 : 1; v.creepRamp = 1;
    stepVehicle(v, { grade: 0.06, ...input }, 1 / 60);
    return v.accel;
  };
  assert.ok(Math.abs(rollbackAccel(-0.09) - rollbackAccel(-0.11)) < 0.02,
    'no accel cliff at the -0.1 m/s gear flip');
  // Exact fade shape (differential vs fully faded at -1.2 m/s):
  // pins the band endpoints and slope, not just its existence.
  for (const [speed, expect] of [[-0.19, 0.342], [-0.55, 0.190],
      [-0.95, 0.021]]) {
    assert.ok(Math.abs(rollbackAccel(speed) - rollbackAccel(-1.2) -
      expect) < 0.01, `fade at ${speed} m/s`);
  }
  assert.ok(Math.abs(rollbackAccel(-1.0) - rollbackAccel(-1.2)) < 0.02,
    'creep fully faded by -1.0 m/s');
  // Natural crossing sweep: no relocated cliff anywhere in band.
  const sweep = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
  sweep.speed = -0.05; sweep.gear = 1; sweep.creepRamp = 1;
  let prevSweepAccel = null, maxJump = 0;
  for (let i = 0; i < 600 && sweep.speed > -1.2; i++) {
    stepVehicle(sweep, { grade: 0.06 }, 1 / 60);
    if (prevSweepAccel !== null)
      maxJump = Math.max(maxJump, Math.abs(sweep.accel - prevSweepAccel));
    prevSweepAccel = sweep.accel;
  }
  assert.ok(maxJump < 0.01, `no accel cliff in band, max ${maxJump}`);
  // Every gate still kills creep inside the band (differential
  // form, so brake-hold masking cannot hide a leak).
  for (const [name, input] of [['throttle', { throttle: 0.5 }],
      ['reverse', { reverse: 0.5 }], ['brake', { brake: 0.5 }],
      ['handbrake', { handbrake: true }], ['manual', { manual: true }],
      ['ped hold', { creepHold: true }], ['empty tank', { _fuel: 0 }]]) {
    assert.ok(Math.abs(rollbackAccel(-0.55, input) -
      rollbackAccel(-1.2, input)) < 0.02, `${name} gets no rollback creep`);
  }
  // Creep heat/wear, both directions: a hot or worn engine used
  // to creep exactly like a healthy one (flat 5.889 km/h at 10 s, held
  // 5%), and holding 5% on creep for 120 s cost no heat, wear
  // or fuel beyond brake-hold idle. Now creepHealth cuts creep
  // continuously from 110C and with wear, and converter slip
  // heats/wears/burns while holding a grade.
  const sickCreep = (opts, grade, secs = 10) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 30, ...opts });
    let min = 0;
    for (let i = 0; i < secs * 60; i++) {
      stepVehicle(v, { grade }, 1 / 60);
      min = Math.min(min, v.speed * 3.6);
    }
    return { v, kmh: v.speed * 3.6, min };
  };
  assert.equal(sickCreep({ engineTempC: 120 }, 0.04).min, 0,
    'hot 120C creep still holds 4%');
  assert.ok(sickCreep({ engineTempC: 120 }, 0.05).kmh < -3,
    'hot 120C creep rolls back on 5%');
  assert.equal(sickCreep({ wear: 1 }, 0.04).min, 0,
    'worn creep still holds 4%');
  assert.ok(sickCreep({ wear: 1 }, 0.05).kmh < -5,
    'worn creep rolls back on 5% (wear does not cool off)');
  const hotWorn4 = sickCreep({ engineTempC: 120, wear: 1 }, 0.04, 30);
  assert.ok(hotWorn4.min < -0.2 && hotWorn4.min > -1 &&
    hotWorn4.kmh === 0,
    `hot+worn sags on 4% then recovers as it cools ${hotWorn4.min}`);
  assert.ok(sickCreep({ wear: 1 }, 0, 30).kmh <
    sickCreep({}, 0, 30).kmh - 0.2,
    'worn flat creep settles slower than healthy');
  // No cliff at the 110C onset or the 115C overheated flag:
  // one-step accel on 5% moves smoothly with temperature.
  const tempAccel = (t) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 30, engineTempC: t });
    v.creepRamp = 1;
    stepVehicle(v, { grade: 0.05 }, 1 / 60);
    return v.accel;
  };
  assert.ok(Math.abs(tempAccel(111) - tempAccel(110)) < 0.01 &&
    Math.abs(tempAccel(116) - tempAccel(115)) < 0.01,
    'creep health is continuous in temperature, no 115C cliff');
  // Slip cost: 120 s holding 5% on creep vs on the brake.
  const creepHold120 = sickCreep({ engineTempC: 90 }, 0.05, 120).v;
  const brakeHold120 = (() => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 30, engineTempC: 90 });
    for (let i = 0; i < 120 * 60; i++)
      stepVehicle(v, { grade: 0.05, brake: 0.8 }, 1 / 60);
    return v;
  })();
  assert.equal(creepHold120.speed, 0, 'healthy creep holds 5% for 120 s');
  assert.ok(creepHold120.engineTempC > 103 &&
    creepHold120.engineTempC < 110,
    `creep hold warms toward 106C, under health onset ${creepHold120.engineTempC}`);
  assert.equal(brakeHold120.engineTempC, 90,
    'brake hold stays at idle temp');
  assert.ok(creepHold120.wear > 0.004 && creepHold120.wear < 0.006,
    `creep hold wears ~0.005 in 120 s ${creepHold120.wear}`);
  assert.equal(brakeHold120.wear, 0, 'brake hold wears nothing');
  assert.ok(30 - creepHold120.fuelLiters >
    2 * (30 - brakeHold120.fuelLiters),
    'governor fuel: creep hold burns over 2x brake-hold idle');
  // Settled flat creep is low-slip: it must not cook or wear
  // like a grade hold.
  const flat120 = sickCreep({ engineTempC: 90 }, 0, 120).v;
  assert.ok(flat120.engineTempC < 92 && flat120.wear < 0.001,
    `flat creep stays cool, temp ${flat120.engineTempC} wear ${flat120.wear}`);
  // NaN temp/wear sanitize to healthy creep, never NaN.
  const corruptSick = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 30 });
  corruptSick.engineTempC = NaN; corruptSick.wear = NaN;
  corruptSick.creepRamp = 1;
  stepVehicle(corruptSick, { grade: 0.05 }, 1 / 60);
  assert.ok(Number.isFinite(corruptSick.accel) &&
    corruptSick.speed === 0, 'NaN temp/wear still holds 5%');
  // Ramp resets on any interruption, not decays: one ped-hold frame
  // after full engagement leaves the next release at frame zero.
  const flicker310 = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
  flicker310.creepRamp = 1;
  stepVehicle(flicker310, { creepHold: true }, 1 / 60);
  assert.equal(flicker310.creepRamp, 0, 'creep ramp resets on interruption');
  // Creep slip on the dashboard/audio: holding 5% on creep
  // used to read rpm 900 / load 0 for 120 s while heating to
  // 106C. Sustained slip now floors load at 0.28 and rpm at
  // 1100, smoothed ~1.2 s so a flat brake release peaks
  // part-way (~1036) and settles near idle, and pressing the
  // brake decays back instead of cliffing to 900 in a substep.
  const showRun = (input, secs, opts = {}) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 30, ...opts });
    let peakRpm = 0;
    for (let i = 0; i < secs * 60; i++) {
      stepVehicle(v, input, 1 / 60);
      peakRpm = Math.max(peakRpm, v.rpm);
    }
    return { v, peakRpm };
  };
  const gradeShow = showRun({ grade: 0.05 }, 10).v;
  assert.ok(gradeShow.rpm > 1080 && gradeShow.rpm <= 1100 &&
    gradeShow.engineLoad > 0.26 && gradeShow.engineLoad <= 0.28,
    `grade hold reads idle-up ${gradeShow.rpm}/${gradeShow.engineLoad}`);
  assert.equal(engineAudio(gradeShow).rpm, gradeShow.rpm,
    'audio contract carries the creep idle-up');
  const flatShow = showRun({}, 30);
  assert.ok(flatShow.peakRpm > 1000 && flatShow.peakRpm < 1060,
    `flat release peaks part-way, not at grade reading ${flatShow.peakRpm}`);
  assert.ok(flatShow.v.rpm >= 900 && flatShow.v.rpm < 920 &&
    flatShow.v.engineLoad < 0.03,
    `settled flat creep near idle ${flatShow.v.rpm}/${flatShow.v.engineLoad}`);
  const brakeShow = showRun({ grade: 0.05, brake: 0.8 }, 10).v;
  assert.equal(brakeShow.rpm, 900, 'brake hold still plain idle (declared)');
  assert.equal(brakeShow.engineLoad, 0, 'brake hold load still 0 (declared)');
  const manualShow = showRun({ manual: true }, 5).v;
  assert.equal(manualShow.rpm, 900, 'manual at rest no creep idle-up');
  assert.equal(manualShow.engineLoad, 0, 'manual at rest load 0');
  // Decay, not cliff: 0.5 s after pressing the brake on a
  // grade hold the reading is part-way down, by 4 s near idle.
  const decay = showRun({ grade: 0.05 }, 10).v;
  for (let i = 0; i < 30; i++)
    stepVehicle(decay, { grade: 0.05, brake: 0.8 }, 1 / 60);
  assert.ok(decay.rpm > 980 && decay.rpm < 1080,
    `brake press decays, no cliff ${decay.rpm}`);
  for (let i = 0; i < 210; i++)
    stepVehicle(decay, { grade: 0.05, brake: 0.8 }, 1 / 60);
  assert.ok(decay.rpm >= 900 && decay.rpm < 920,
    `decayed to near idle ${decay.rpm}`);
  // Dead engine: no rpm and no load, even rolling back.
  const deadShow = showRun({ grade: 0.05 }, 3, { fuelLiters: 0 }).v;
  assert.equal(deadShow.rpm, 0, 'empty tank rpm 0');
  assert.equal(deadShow.engineLoad, 0, 'empty tank load 0 rolling back');
  // Corrupt smoothed state sanitizes, never NaN or past cap,
  // and low-side corruption recovers on the same trajectory
  // (a missing lower clamp would read ~998 at 3 s, not 1081).
  for (const bad of [NaN, Infinity, -5, 7, undefined]) {
    const v = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
    v.creepShow = bad;
    for (let i = 0; i < 180; i++) stepVehicle(v, { grade: 0.05 }, 1 / 60);
    assert.ok(Number.isFinite(v.rpm) && v.rpm <= 1100 &&
      v.engineLoad <= 0.28, `corrupt creepShow ${bad} bounded`);
    assert.ok(v.rpm > 1070, `corrupt creepShow ${bad} recovers ${v.rpm}`);
  }
  // Trajectory pinned, not just endpoints: tau 0.6 would read
  // ~1051 at 1 s on the grade, tau 1.2 reads ~1001.
  const traj = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
  const trajAt = {};
  for (let i = 0; i < 180; i++) {
    stepVehicle(traj, { grade: 0.05 }, 1 / 60);
    if ([30, 60, 120, 180].includes(i + 1)) trajAt[(i + 1) / 60] = traj.rpm;
  }
  assert.ok(trajAt[0.5] > 940 && trajAt[0.5] < 965 &&
    trajAt[1] > 990 && trajAt[1] < 1015 &&
    trajAt[2] > 1045 && trajAt[2] < 1070 &&
    trajAt[3] > 1070 && trajAt[3] < 1090,
    `grade-hold climb trajectory ${JSON.stringify(trajAt)}`);
  // Frame-rate: 120 Hz host reads the same climb at 2 s
  // (a fixed per-substep alpha would read ~1091 there).
  const hz120 = createVehicle(TAXI, { power_factor: 1 }, { fuelLiters: 30 });
  for (let i = 0; i < 240; i++) stepVehicle(hz120, { grade: 0.05 }, 1 / 120);
  assert.ok(Math.abs(hz120.rpm - trajAt[2]) <= 3,
    `120Hz climb matches 60Hz ${hz120.rpm} vs ${trajAt[2]}`);
  // Tip-in from a grade hold takes max, never stacks:
  // throttle 0.3 reads load 0.3, not 0.3+0.28.
  const tipShow = showRun({ grade: 0.05 }, 10).v;
  stepVehicle(tipShow, { grade: 0.05, throttle: 0.3 }, 1 / 60);
  assert.ok(Math.abs(tipShow.engineLoad - 0.3) < 0.01,
    `tip-in load is max not sum ${tipShow.engineLoad}`);
  // Handbrake and ped-hold get no creep display from rest.
  assert.equal(showRun({ grade: 0.05, handbrake: true }, 5).v.rpm, 900,
    'handbrake hold plain idle');
  assert.equal(showRun({ creepHold: true }, 5).v.engineLoad, 0,
    'ped hold load 0');
  // The substep the tank empties, load dies with rpm, and a
  // refuel restart inherits no stale creep display.
  const dryShow = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 0.000001 });
  dryShow.creepShow = 1; dryShow.creepRamp = 1;
  stepVehicle(dryShow, { grade: 0.05 }, 1 / 60);
  assert.equal(dryShow.fuelLiters, 0, 'tank emptied on creep hold');
  assert.equal(dryShow.rpm, 0, 'dead rpm on emptying substep');
  assert.equal(dryShow.engineLoad, 0, 'dead load on emptying substep');
  assert.deepEqual(engineAudio(dryShow), { rpm: 0, load: 0 },
    'audio contract dead on emptying substep');
  refuel(dryShow, 10);
  stepVehicle(dryShow, { grade: 0.05, brake: 0.8 }, 1 / 60);
  assert.equal(dryShow.rpm, 900, 'refuel restart no stale idle-up');
  assert.equal(dryShow.engineLoad, 0, 'refuel restart no stale load');
  const dryThrottle = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 0.000001 });
  stepVehicle(dryThrottle, { throttle: 1 }, 1 / 60);
  assert.equal(dryThrottle.engineLoad, 0,
    'full-throttle emptying substep load 0, not 1');
});

test('stall slip persists under light pedal: load/cost monotonic in throttle', () => {
  // Holding 5% on creep reads 1100 rpm / load 0.28. A light
  // pedal (0.05-0.2) leaves the car stationary on the same
  // grade, so the converter still stalls: display must not
  // drop under the creep reading and stall work must not get
  // cheaper than creep (it used to read load = throttle and
  // burn/wear a fraction of creep).
  const stallRun = (throttle, secs = 10, extra = {}) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36 });
    v.engineTempC = 90;
    for (let i = 0; i < 600; i++)
      stepVehicle(v, { grade: 0.05 }, 1 / 60); // settle creep hold
    const fuel0 = v.fuelLiters, wear0 = v.wear;
    for (let i = 0; i < secs * 60; i++)
      stepVehicle(v, { grade: 0.05, throttle, ...extra }, 1 / 60);
    return { v, fuelUsed: fuel0 - v.fuelLiters,
      wearAdd: v.wear - wear0 };
  };
  const creep = stallRun(0);
  assert.ok(Math.abs(creep.v.engineLoad - 0.28) < 0.01 &&
    creep.v.rpm === 1100, 'creep hold baseline 1100/0.28');
  let prevFuel = creep.fuelUsed, prevWear = creep.wearAdd;
  for (const th of [0.05, 0.1, 0.15, 0.2]) {
    const r = stallRun(th);
    assert.ok(Math.abs(r.v.speed * 3.6) < 0.1,
      `throttle ${th} still stalled on 5% (${r.v.speed * 3.6} km/h)`);
    assert.ok(r.v.engineLoad >= 0.27 && r.v.rpm >= 1090,
      `throttle ${th} load/rpm not under creep ` +
      `${r.v.engineLoad}/${r.v.rpm}`);
    assert.ok(r.fuelUsed > prevFuel && r.wearAdd > prevWear,
      `throttle ${th} stall cost monotonic ` +
      `fuel ${r.fuelUsed} wear ${r.wearAdd}`);
    prevFuel = r.fuelUsed; prevWear = r.wearAdd;
  }
  // Long stall heats at least like creep, not back toward idle.
  const hot = stallRun(0.15, 120);
  assert.ok(hot.v.engineTempC > 105 && hot.v.engineTempC < 115,
    `light-pedal stall heats like creep, bounded ${hot.v.engineTempC}C`);
  // Releasing the light pedal re-holds on creep at once:
  // ramp stayed armed through the throttle stall.
  const rel = stallRun(0.15).v;
  for (let i = 0; i < 120; i++)
    stepVehicle(rel, { grade: 0.05 }, 1 / 60);
  assert.ok(Math.abs(rel.speed * 3.6) < 0.1 && rel.rpm > 1080,
    `release back to creep holds ${rel.speed * 3.6} km/h ${rel.rpm}`);
  // Brake+throttle is held stall now (next test): the
  // pedal-free brake-hold incentive stays, revving against
  // the brake does not. Manual still gets no stall slip
  // (clutch model declared open).
  const brakeStall = stallRun(0.15, 10, { brake: 0.8 }).v;
  assert.ok(brakeStall.engineLoad > 0.2,
    `brake+throttle load carries held slip ${brakeStall.engineLoad}`);
  const manualStall = stallRun(0.15, 10, { manual: true }).v;
  assert.ok(Math.abs(manualStall.engineLoad - 0.15) < 0.01,
    `manual load is pedal only ${manualStall.engineLoad}`);
  // Once rolling past the creep target the slip share fades:
  // throttle 0.3 climbs away and load is the pedal's again.
  // Transition pinned: throttle 0.25 rolls at creep-target
  // speed, slip partly faded, load back to the pedal's 0.25.
  const trans = stallRun(0.25).v;
  assert.ok(trans.speed * 3.6 > 2 && trans.speed * 3.6 < 5 &&
    Math.abs(trans.engineLoad - 0.25) < 0.01,
    `throttle 0.25 transition ${trans.speed * 3.6} km/h ` +
    `${trans.engineLoad}`);
  const away = stallRun(0.3).v;
  assert.ok(away.speed * 3.6 > 7 &&
    Math.abs(away.engineLoad - 0.3) < 0.01,
    `rolling away load is pedal ${away.speed * 3.6} km/h ` +
    `${away.engineLoad}`);
});

test('held stall: throttle against handbrake/brake costs converter slip', () => {
  // Revving against the handbrake used to cost a free rev:
  // throttle 0.15 for 120 s read load 0.15, heated 90->95C,
  // wore 0.0022, burned 0.028 L, where the same pedal on a
  // 5% creep hold read 0.28 / 111C / 0.0072 / 0.058 L. The
  // held slip share is would-be pedal torque over the 0.38
  // creep cap: continuous in the pedal, saturating near
  // throttle 0.14 on the taxi, scaled by the holding brake.
  const heldRun = (input, secs = 120) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36 });
    v.engineTempC = 90;
    for (let i = 0; i < secs * 60; i++)
      stepVehicle(v, input, 1 / 60);
    return v;
  };
  const hb = heldRun({ handbrake: true, throttle: 0.15 });
  assert.equal(hb.speed, 0, 'handbrake still holds the car');
  assert.ok(hb.rpm >= 1090 && hb.engineLoad > 0.26,
    `held stall reads idle-up ${hb.rpm}/${hb.engineLoad}`);
  assert.ok(hb.engineTempC > 108 && hb.engineTempC < 114,
    `held stall heats like creep+pedal ${hb.engineTempC}C`);
  assert.ok(hb.wear > 0.006 && hb.wear < 0.008,
    `held stall wears like creep+pedal ${hb.wear}`);
  assert.ok(36 - hb.fuelLiters > 0.05,
    `held stall burns like creep+pedal ${36 - hb.fuelLiters} L`);
  // Firm brake pedal is the same stall, not a cheaper hole.
  const br = heldRun({ brake: 1, throttle: 0.15 });
  assert.ok(Math.abs(br.engineTempC - hb.engineTempC) < 0.5 &&
    Math.abs(br.wear - hb.wear) < 0.0005,
    `brake stall matches handbrake ${br.engineTempC}C ${br.wear}`);
  // Pedal-free hold stays the declared zero-slip incentive.
  const free = heldRun({ handbrake: true });
  assert.equal(free.rpm, 900, 'pedal-free handbrake plain idle');
  assert.equal(free.engineLoad, 0, 'pedal-free handbrake load 0');
  assert.equal(free.wear, 0, 'pedal-free handbrake wears nothing');
  // Continuous in the pedal: epsilon throttle, epsilon slip;
  // cost monotonic up to saturation.
  let prevWear = 0;
  for (const th of [0.001, 0.01, 0.05, 0.1, 0.15]) {
    const r = heldRun({ handbrake: true, throttle: th }, 30);
    assert.ok(r.wear > prevWear,
      `throttle ${th} held cost monotonic ${r.wear}`);
    prevWear = r.wear;
  }
  const eps = heldRun({ handbrake: true, throttle: 0.001 }, 30);
  assert.ok(eps.engineLoad < 0.01 && eps.rpm < 920,
    `epsilon pedal near idle ${eps.rpm}/${eps.engineLoad}`);
  // Reverse against the handbrake stalls too; manual does
  // not (clutch declared open); empty tank stays dead.
  const rev = heldRun({ handbrake: true, reverse: 0.15 });
  assert.ok(rev.engineTempC > 103 && rev.wear > 0.004,
    `reverse held stall ${rev.engineTempC}C ${rev.wear}`);
  const man = heldRun({ manual: true, handbrake: true, throttle: 0.15 });
  assert.ok(Math.abs(man.engineLoad - 0.15) < 0.01 && man.wear < 0.003,
    `manual unchanged ${man.engineLoad} ${man.wear}`);
  const dead = heldRun({ handbrake: true, throttle: 1 }, 10);
  dead.fuelLiters = 0;
  stepVehicle(dead, { handbrake: true, throttle: 1 }, 1 / 60);
  assert.equal(dead.rpm, 0, 'empty tank held rpm 0');
  // Normal launch is untouched: no brake, no held slip.
  const launch = heldRun({ throttle: 1 }, 10);
  assert.ok(launch.speed * 3.6 > 85 && launch.wear < 0.002,
    `launch unchanged ${launch.speed * 3.6} km/h ${launch.wear}`);
});

test('creep floor: light pedal never drives slower than creep', () => {
  // Idle converter torque does not vanish when the throttle is
  // touched: flat from rest, pedal-free creep settles ~5.89
  // km/h at 10 s, but throttle 0.03/0.05/0.08 used to reach
  // only 0/0.76/3.81 — pressing the gas slowed the car.
  const flatRun = (throttle, extra = {}) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36 });
    v.engineTempC = 90;
    for (let i = 0; i < 600; i++)
      stepVehicle(v, { throttle, ...extra }, 1 / 60);
    return v;
  };
  const creepKmh = flatRun(0).speed * 3.6;
  assert.ok(creepKmh > 5.5 && creepKmh < 6.2,
    `creep baseline ${creepKmh} km/h`);
  let prevKmh = creepKmh;
  for (const th of [0.03, 0.05, 0.08, 0.1, 0.15]) {
    const kmh = flatRun(th).speed * 3.6;
    assert.ok(kmh >= prevKmh - 0.01,
      `throttle ${th} not slower than lighter pedal ` +
      `${kmh} vs ${prevKmh} km/h`);
    prevKmh = kmh;
  }
  // Floor exclusions: brake, pedestrian hold and manual get
  // pedal drive only, exactly as before the floor.
  for (const [label, extra] of [['brake', { brake: 0.8 }],
      ['creepHold', { creepHold: true }],
      ['manual', { manual: true }]]) {
    const kmh = flatRun(0.05, extra).speed * 3.6;
    assert.ok(kmh < 1.5, `${label} no creep floor ${kmh} km/h`);
  }
  // On a 5% grade a light pedal still holds like creep, and a
  // firm pedal still climbs away past the creep target.
  const gradeRun = (throttle) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36 });
    v.engineTempC = 90;
    for (let i = 0; i < 600; i++)
      stepVehicle(v, { grade: 0.05 }, 1 / 60);
    for (let i = 0; i < 600; i++)
      stepVehicle(v, { grade: 0.05, throttle }, 1 / 60);
    return v;
  };
  assert.ok(Math.abs(gradeRun(0.05).speed * 3.6) < 0.1,
    'light pedal holds 5% like creep');
  assert.ok(gradeRun(0.3).speed * 3.6 > 7,
    'firm pedal climbs away');
});

test('grade pin: light throttle is drive torque, not a brake', () => {
  // Throttle while rolling back used to read as an opposing brake
  // at throttle * brakeMps2, so 0.02 pinned a healthy taxi on 6%
  // and 0.03 pinned a sick one (130C+wear1) on 5% — grades creep
  // alone rolls back on. Pedal torque counted once cannot hold
  // either; a firm pedal still arrests rollback and pulls away.
  const gradeRun = (grade, throttle, sick = false) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36 });
    v.engineTempC = sick ? 130 : 90;
    if (sick) v.wear = 1;
    for (let i = 0; i < 600; i++)
      stepVehicle(v, { grade, throttle }, 1 / 60);
    return v.speed * 3.6;
  };
  assert.ok(gradeRun(0.06, 0.02) < -5,
    `healthy 6% light pedal rolls back ${gradeRun(0.06, 0.02)}`);
  assert.ok(gradeRun(0.05, 0.03, true) < -5,
    `sick 5% light pedal rolls back ${gradeRun(0.05, 0.03, true)}`);
  assert.ok(Math.abs(gradeRun(0.05, 0.05)) < 0.1,
    'healthy 5% still held by creep under light pedal');
  assert.ok(gradeRun(0.06, 0.5) > 10, 'firm pedal climbs 6%');
  // Rollback arrest by torque alone: -2 m/s on the flat, full
  // throttle stops the rollback and pulls away; S/reverse while
  // rolling forward is still the host brake pedal.
  const back = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 36 });
  back.speed = -2;
  for (let i = 0; i < 180; i++)
    stepVehicle(back, { throttle: 1 }, 1 / 60);
  assert.ok(back.speed * 3.6 > 10,
    `full throttle arrests rollback ${back.speed * 3.6} km/h`);
  const fwd = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 36 });
  fwd.speed = 2;
  for (let i = 0; i < 180; i++)
    stepVehicle(fwd, { reverse: 0.5 }, 1 / 60);
  assert.ok(fwd.speed * 3.6 < -5,
    `S still brakes then reverses ${fwd.speed * 3.6} km/h`);
  // Both pedals together still brake to a hold rolling back:
  // drive cancels, and S brakes — removing the throttle-alone
  // brake term must not lose this (review catch).
  const both = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 36 });
  both.speed = -2;
  for (let i = 0; i < 180; i++)
    stepVehicle(both, { grade: 0.06, throttle: 1, reverse: 1 },
      1 / 60);
  assert.ok(Math.abs(both.speed * 3.6) < 0.1,
    `W+S brakes rollback to hold ${both.speed * 3.6} km/h`);
});

test('epsilon brake/reverse fade stall by force, not zero/nonzero', () => {
  // Brake/reverse 0.001 used to cut creep whole: healthy taxi
  // holding 5% on creep rolled back -9.38 km/h in 10 s for
  // touching the brake and -13.34 for touching reverse, flat
  // creep 5.89 -> 0 either way — pressing a pedal was worse
  // than not pressing it until brake ~0.05. Stall now fades
  // by pedal force, so every sweep is monotonic and epsilon
  // is a near-no-op; firm pedals are unchanged.
  const run = (input, secs = 10) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36 });
    v.engineTempC = 90;
    for (let i = 0; i < secs * 60; i++)
      stepVehicle(v, input, 1 / 60);
    return v;
  };
  const kmh = (input) => run(input).speed * 3.6;
  const pedals = [0, 0.001, 0.005, 0.01, 0.02, 0.03, 0.05, 0.08,
    0.1, 0.2, 0.5, 1];
  for (const grade of [0, 0.05, 0.06]) {
    const brakeSweep = pedals.map((b) => kmh({ grade, brake: b }));
    const reverseSweep = pedals.map((r) => kmh({ grade, reverse: r }));
    for (let i = 1; i < pedals.length; i++) {
      // Brake slows flat creep but arrests grade rollback:
      // monotonic toward hold from either side, never worse
      // than the pedal-free value in the rollback direction.
      assert.ok(grade === 0
        ? brakeSweep[i] <= brakeSweep[i - 1] + 0.01
        : brakeSweep[i] >= brakeSweep[i - 1] - 0.01,
        `brake monotonic grade ${grade} pedal ${pedals[i]}: ` +
        `${brakeSweep[i - 1]} -> ${brakeSweep[i]}`);
      assert.ok(reverseSweep[i] <= reverseSweep[i - 1] + 0.01,
        `reverse monotonic grade ${grade} pedal ${pedals[i]}: ` +
        `${reverseSweep[i - 1]} -> ${reverseSweep[i]}`);
    }
  }
  // Epsilon continuity at the defect sites.
  assert.equal(kmh({ grade: 0.05, brake: 0.001 }), 0,
    'epsilon brake still holds 5%');
  assert.equal(kmh({ grade: 0.05, reverse: 0.001 }), 0,
    'epsilon reverse still holds 5%');
  assert.ok(kmh({ brake: 0.001 }) > 5,
    `epsilon brake flat creep ${kmh({ brake: 0.001 })}`);
  assert.ok(kmh({ reverse: 0.001 }) > 5,
    `epsilon reverse flat creep ${kmh({ reverse: 0.001 })}`);
  assert.ok(kmh({ grade: 0.06, reverse: 0.001 }) > -10,
    `epsilon reverse 6% near pedal-free rollback ` +
    `${kmh({ grade: 0.06, reverse: 0.001 })}`);
  // Firm pedals unchanged: brake holds, reverse reverses.
  assert.equal(kmh({ grade: 0.05, brake: 0.8 }), 0,
    'firm brake holds 5%');
  assert.ok(kmh({ reverse: 0.5 }) < -14,
    `firm reverse ${kmh({ reverse: 0.5 })}`);
  assert.equal(kmh({ brake: 0.02 }), 0,
    'brake 0.02 holds flat creep');
  // Slip cost fades with brake force instead of cliffing:
  // load on a 5% hold falls monotonically from the creep
  // hold's 0.28 to the firm brake hold's 0, throttle or not.
  const loads = [0, 0.001, 0.01, 0.02, 0.05, 0.8]
    .map((b) => run({ grade: 0.05, brake: b }, 30).engineLoad);
  for (let i = 1; i < loads.length; i++)
    assert.ok(loads[i] <= loads[i - 1] + 0.001,
      `slip load monotonic in brake: ${loads}`);
  assert.ok(loads[1] > 0.25,
    `epsilon brake keeps slip load ${loads[1]}`);
  assert.equal(loads[5], 0, 'firm brake hold zero slip load');
  // With throttle the firm brake no longer fades slip to
  // the pedal alone: held stall (brake share 0.8) floors
  // load near 0.8*0.28=0.224, still under the creep hold.
  const thrLoads = [0, 0.001, 0.8]
    .map((b) => run({ grade: 0.05, throttle: 0.15, brake: b })
      .engineLoad);
  assert.ok(thrLoads[1] > 0.25 && thrLoads[2] > 0.2 &&
    thrLoads[2] < thrLoads[1],
    `throttle+brake slip fades to held stall: ${thrLoads}`);
  // Releasing a light brake re-ramps creep from the faded
  // share: first frame is a creep, not a launch, and creep
  // is back within 2 s. Firm brake release is unchanged.
  for (const b of [0.02, 0.8]) {
    const v = run({ brake: b }, 2);
    assert.equal(v.speed, 0, `brake ${b} holds flat`);
    stepVehicle(v, {}, 1 / 60);
    assert.ok(Math.abs(v.speed * 3.6) < 0.05,
      `release brake ${b} first frame ${v.speed * 3.6} km/h`);
    for (let i = 0; i < 119; i++) stepVehicle(v, {}, 1 / 60);
    assert.ok(v.speed * 3.6 > 1.5,
      `creep resumes after brake ${b} release ${v.speed * 3.6}`);
  }
});

test('throttle epsilon fades engine braking, not switches it off', () => {
  // Any nonzero throttle used to cancel forward engine braking
  // whole: manual 2nd lifted off at 60 km/h reached 27.5 after
  // 10 s, throttle 0.001 reached 52.7, and a 6% descent in 2nd
  // at 30 held to 27.0 pedal-free but ran to 37.9 in 5 s on
  // throttle 0.001. The fade is linear in pedal position,
  // complete at throttle 0.1, so epsilon is a near-no-op,
  // every sweep is monotonic, and throttle >= 0.1 is unchanged.
  const run = (kmh0, gear, input, secs = 10) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36 });
    v.engineTempC = 90; v.speed = kmh0 / 3.6; v.gear = gear;
    for (let i = 0; i < secs * 60; i++)
      stepVehicle(v, { manual: true, ...input }, 1 / 60);
    return v.speed * 3.6;
  };
  const pedals = [0, 0.001, 0.005, 0.01, 0.02, 0.03, 0.05, 0.08,
    0.1, 0.15, 0.2, 0.5, 1];
  for (const [kmh0, gear, extra, secs] of [
    [60, 2, {}, 10], [60, 5, {}, 10], [90, 3, {}, 10],
    [30, 2, { grade: -0.06 }, 5]]) {
    const sweep = pedals.map((t) =>
      run(kmh0, gear, { ...extra, throttle: t }, secs));
    for (let i = 1; i < pedals.length; i++)
      assert.ok(sweep[i] >= sweep[i - 1] - 0.01,
        `throttle monotonic ${kmh0} gear${gear} pedal ` +
        `${pedals[i]}: ${sweep[i - 1]} -> ${sweep[i]}`);
    assert.ok(sweep[1] - sweep[0] < 1,
      `epsilon near pedal-free ${kmh0} gear${gear}: ` +
      `${sweep[0]} -> ${sweep[1]}`);
  }
  // Defect sites, after: epsilon stays near lift-off, firm
  // throttle keeps its old values (62.21 at 0.1, gear2/60).
  assert.ok(run(60, 2, { throttle: 0.001 }) < 29,
    `gear2 60 epsilon ${run(60, 2, { throttle: 0.001 })}`);
  assert.ok(run(30, 2, { throttle: 0.001, grade: -0.06 }, 5) < 28,
    'descent epsilon still held by engine braking');
  const firm = run(60, 2, { throttle: 0.1 });
  assert.ok(firm > 61 && firm < 63.5, `throttle 0.1 unchanged ${firm}`);
});

test('heat derate is graduated, not a 115C power switch', () => {
  // Pedal power used to cut to 0.45 in one substep above
  // 115C: full-throttle launch read 9.73 km/h after 1 s from
  // 114.5C but 4.24 from 115C (93.7 vs 56.4 after 10 s), and
  // throttle 0.6 on an 8% grade climbed to 28.3 km/h from
  // 114C yet sat pinned at 0 from 114.5C. Derate is now
  // linear 110C -> 130C down to the same 0.45 floor, like
  // creep health; the overheated flag stays a warning only.
  const run = (temp, input, secs = 10, kmh0 = 0, gear = 1) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36 });
    v.engineTempC = temp; v.speed = kmh0 / 3.6; v.gear = gear;
    for (let i = 0; i < secs * 60; i++)
      stepVehicle(v, input, 1 / 60);
    return v.speed * 3.6;
  };
  const temps = [90, 105, 110, 112, 114, 114.5, 115, 115.5,
    118, 120, 125, 130];
  for (const [input, secs, kmh0, gear] of [
    [{ throttle: 1 }, 1, 0, 1],
    [{ throttle: 1 }, 10, 0, 1],
    [{ throttle: 0.6, grade: 0.08 }, 10, 0, 1],
    [{ throttle: 1 }, 10, 100, 5]]) {
    const sweep = temps.map((t) => run(t, input, secs, kmh0, gear));
    for (let i = 1; i < temps.length; i++)
      assert.ok(sweep[i] <= sweep[i - 1] + 0.01,
        `hotter never faster ${JSON.stringify(input)} ` +
        `${temps[i - 1]}C ${sweep[i - 1]} -> ${temps[i]}C ${sweep[i]}`);
  }
  // No cliff across the old switch: half a degree at 115C
  // costs a fraction of a km/h, not half the launch.
  const a = run(114.5, { throttle: 1 }, 1);
  const b = run(115, { throttle: 1 }, 1);
  assert.ok(a - b < 0.5, `115C continuity ${a} -> ${b}`);
  assert.ok(b > 7.5, `115C launch still pulls ${b}`);
  // The pinned grade climb now moves at every start temp,
  // slower the hotter it starts, and recovers as it cools.
  assert.ok(run(115, { throttle: 0.6, grade: 0.08 }) > 20,
    'hot grade climb not pinned');
  assert.ok(run(130, { throttle: 0.6, grade: 0.08 }) > 3,
    '130C grade climb creeps, not pinned');
  // Healthy calibration untouched below the onset.
  assert.ok(Math.abs(run(90, { throttle: 1 }) - 93.7) < 0.5,
    `healthy launch unchanged ${run(90, { throttle: 1 })}`);
});

test('dashboard carries rpm and engine load for the HUD gauge', () => {
  // Creep slip already floored rpm/load for audio, but
  // dashboard() carried neither, so a HUD load gauge had no
  // contract and would read raw state (stale load on a dead
  // engine, NaN on corrupt state).
  const run = (input, secs, opts = {}) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36, ...opts });
    for (let i = 0; i < secs * 60; i++) stepVehicle(v, input, 1 / 60);
    return v;
  };
  const grade = dashboard(run({ grade: 0.05 }, 10));
  assert.ok(grade.rpm > 1080 && grade.rpm <= 1100 &&
    grade.engineLoad > 0.26 && grade.engineLoad <= 0.28,
    `grade hold gauge ${grade.rpm}/${grade.engineLoad}`);
  const flat = dashboard(run({}, 30));
  assert.ok(flat.rpm >= 900 && flat.rpm < 920 && flat.engineLoad < 0.03,
    `settled flat creep gauge ${flat.rpm}/${flat.engineLoad}`);
  const brake = dashboard(run({ brake: 0.8 }, 10));
  assert.equal(brake.rpm, 900, 'firm brake hold plain idle (declared)');
  assert.equal(brake.engineLoad, 0, 'firm brake hold load 0 (declared)');
  const full = dashboard(run({ throttle: 1 }, 10));
  assert.equal(full.engineLoad, 1, 'full throttle load 1');
  assert.ok(full.rpm > 4000, `full throttle rpm ${full.rpm}`);
  const rollback = dashboard(run({ grade: 0.10 }, 10));
  assert.equal(rollback.gear, 1, 'gravity rollback still D 1st');
  assert.equal(rollback.rpm, 900, 'rollback gauge idle, not reverse revs');
  assert.ok(rollback.engineLoad < 0.001, 'rollback gauge load ~0');
  // Dead engine reads 0/0 even with stale state aboard.
  const dead = run({ grade: 0.05 }, 3, { fuelLiters: 0 });
  dead.rpm = 2300; dead.engineLoad = 0.5;
  assert.equal(dashboard(dead).rpm, 0, 'dead engine gauge rpm 0');
  assert.equal(dashboard(dead).engineLoad, 0, 'dead engine gauge load 0');
  // Corrupt state sanitizes, never NaN or past the gauge.
  const corrupt = run({}, 1);
  for (const bad of [NaN, undefined, -5]) {
    corrupt.rpm = bad; corrupt.engineLoad = bad;
    const d = dashboard(corrupt);
    assert.ok(Number.isFinite(d.rpm) && d.rpm >= 0 &&
      d.engineLoad >= 0 && d.engineLoad <= 1,
      `corrupt gauge ${bad} bounded ${d.rpm}/${d.engineLoad}`);
  }
  corrupt.rpm = Infinity; corrupt.engineLoad = 7;
  assert.equal(dashboard(corrupt).engineLoad, 1, 'load clamps to gauge top');
  assert.ok(dashboard(corrupt).rpm <= 8000, 'rpm clamps to gauge top');
});

test('engagement droop: rpm dips engaging D, then idle-up recovers', () => {
  // Engaging D loads the engine before the idle governor
  // catches up (real dip 50-150 rpm); the climb used to be
  // monotonic from exactly 900, so the needle/audio never
  // said the converter had taken the load.
  const trace = (hold, release, holdSecs = 3, secs = 3) => {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36, engineTempC: 90 });
    for (let i = 0; i < holdSecs * 60; i++) stepVehicle(v, hold, 1 / 60);
    let min = Infinity, minT = 0;
    for (let i = 0; i < secs * 60; i++) {
      stepVehicle(v, release, 1 / 60);
      if (v.rpm < min) { min = v.rpm; minT = (i + 1) / 60; }
    }
    return { v, min, minT };
  };
  for (const [label, hold, release] of [
    ['brake release', { brake: 0.8 }, {}],
    ['handbrake release', { handbrake: true }, {}],
    ['creepHold release', { creepHold: true }, {}],
    ['grade brake release', { brake: 0.8, grade: 0.05 }, { grade: 0.05 }]]) {
    const r = trace(hold, release);
    assert.ok(r.min >= 780 && r.min <= 850,
      `${label} dips 50-120 under idle: ${r.min}`);
    assert.ok(r.minT > 0.1 && r.minT < 0.35,
      `${label} dip timing ${r.minT}`);
    assert.ok(r.v.rpm > 1000, `${label} recovers to idle-up ${r.v.rpm}`);
  }
  // No droop where the converter never disengaged or a pedal
  // owns rpm: light-brake release, throttle launch, manual,
  // reverse. Firm brake hold stays declared plain idle.
  assert.ok(trace({ brake: 0.02 }, {}).min >= 900,
    'light brake release no retrigger');
  assert.ok(trace({ brake: 0.8 }, { throttle: 0.15 }).min >= 900,
    'throttle launch no droop');
  assert.equal(trace({ manual: true, brake: 0.8 },
    { manual: true }).min, 900, 'manual no droop');
  assert.ok(trace({ brake: 0.8 }, { reverse: 0.3 }).min >= 900,
    'reverse no droop');
  assert.equal(trace({ brake: 0.8 }, { brake: 0.8 }).min, 900,
    'firm brake hold plain idle');
  // Easing the throttle off under a firm brake must not
  // spend the droop while the hold is still on.
  const held = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 36, engineTempC: 90 });
  for (let i = 0; i < 180; i++)
    stepVehicle(held, { brake: 0.8, throttle: 0.15 }, 1 / 60);
  for (let i = 0; i < 120; i++) stepVehicle(held, { brake: 0.8 }, 1 / 60);
  assert.equal(held.droopS, 0, 'droop not spent under firm brake');
  // Corrupt timer sanitizes, never NaN rpm.
  for (const bad of [NaN, Infinity, -5, undefined]) {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36, engineTempC: 90 });
    v.droopS = bad; v.creepRamp = 1;
    for (let i = 0; i < 60; i++) stepVehicle(v, { grade: 0.05 }, 1 / 60);
    assert.ok(Number.isFinite(v.rpm) && v.rpm >= 700,
      `corrupt droopS ${bad} bounded ${v.rpm}`);
  }
});

test('droop depth: grade, load, wear, heat and weak fuel deepen it', () => {
  // One amplitude dipped exactly 805 flat, on a 5% grade,
  // loaded, worn, hot and on weak fuel alike. Depth now
  // follows the governor reserve those states eat, capped
  // at the real band's 150 top; healthy flat is unchanged.
  const dip = (opts = {}, pf = 1, grade = 0) => {
    const v = createVehicle(TAXI, { power_factor: pf },
      { fuelLiters: 36, engineTempC: 90, ...opts });
    for (let i = 0; i < 180; i++)
      stepVehicle(v, { brake: 0.8, grade }, 1 / 60);
    let min = Infinity;
    for (let i = 0; i < 180; i++) {
      stepVehicle(v, { grade }, 1 / 60);
      min = Math.min(min, v.rpm);
    }
    return { v, min };
  };
  const flat = dip();
  assert.ok(flat.min >= 800 && flat.min <= 810,
    `healthy flat unchanged ${flat.min}`);
  const grade5 = dip({}, 1, 0.05);
  assert.ok(grade5.min < flat.min - 8,
    `uphill deepens ${grade5.min} vs flat ${flat.min}`);
  assert.ok(dip({}, 1, -0.05).min > flat.min + 8,
    'downhill shallows');
  assert.ok(dip({ loadKg: 500 }, 1, 0.05).min < grade5.min - 3,
    'load up the grade deepens');
  assert.ok(Math.abs(dip({ loadKg: 500 }).min - flat.min) <= 2,
    'flat load is inertia, not stall torque');
  assert.ok(dip({ wear: 1 }, 1, 0.05).min < grade5.min - 8,
    'wear deepens');
  assert.ok(dip({ engineTempC: 120 }, 1, 0.05).min < grade5.min - 3,
    'heat deepens');
  assert.ok(dip({}, 0.5, 0.05).min < grade5.min - 12,
    'weak fuel deepens');
  const sick = dip({ loadKg: 500, wear: 1, engineTempC: 120 }, 0.5, 0.05);
  assert.ok(sick.min >= 740 && sick.min < dip({}, 0.5, 0.05).min,
    `sick loaded deepest but capped, not a stall: ${sick.min}`);
  // Display only: the flat launch speed is the pre-slice one.
  assert.ok(Math.abs(flat.v.speed * 3.6 - 2.63) < 0.05,
    `physics untouched ${flat.v.speed * 3.6}`);
});

test('reverse engagement droop: light S dips, firm S owns rpm', () => {
  // Selecting R loads the engine like selecting D, but the S
  // pedal used to jump rpm straight to its floor in one
  // substep (S 0.02 -> 928, S 0.05 -> 970, never a dip), so
  // parking sounded like a rev, not an engagement. The edge
  // is the reverse latch still clear when S lands near rest.
  const trace = (press, opts = {}, pf = 1, hold = { brake: 0.8 }) => {
    const v = createVehicle(TAXI, { power_factor: pf },
      { fuelLiters: 36, engineTempC: 90, ...opts });
    for (let i = 0; i < 180; i++) stepVehicle(v, hold, 1 / 60);
    let min = Infinity, minT = 0;
    for (let i = 0; i < 180; i++) {
      stepVehicle(v, press, 1 / 60);
      if (v.rpm < min) { min = v.rpm; minT = (i + 1) / 60; }
    }
    return { v, min, minT };
  };
  const light = trace({ reverse: 0.02 });
  assert.ok(light.min >= 800 && light.min <= 850,
    `light S dips under idle: ${light.min}`);
  assert.ok(light.minT > 0.1 && light.minT < 0.35,
    `dip timing ${light.minT}`);
  assert.equal(light.v.rpm, 928, 'recovers to the S floor');
  assert.equal(light.v.speed, 0, 'physics untouched: still held');
  const mid = trace({ reverse: 0.05 });
  assert.ok(mid.min > light.min && mid.min < 900,
    `firmer press, shallower dip under idle: ${mid.min}`);
  assert.equal(mid.v.rpm, 970, 'recovers to its floor');
  // By S 0.25 the pedal owns rpm, as a throttle launch owns
  // D's droop; the pre-existing reverse 0.3 case is unchanged.
  assert.ok(trace({ reverse: 0.3 }).min >= 900, 'firm S no droop');
  assert.ok(trace({ reverse: 1 }).min >= 2000, 'full S no droop');
  // Grade sign flips for reverse: reversing uphill (nose
  // downhill, grade -5%) deepens, reversing downhill shallows.
  const up = trace({ reverse: 0.05, grade: -0.05 }, {}, 1,
    { brake: 0.8, grade: -0.05 });
  const down = trace({ reverse: 0.05, grade: 0.05 }, {}, 1,
    { brake: 0.8, grade: 0.05 });
  assert.ok(up.min < mid.min - 5, `reverse uphill deepens ${up.min}`);
  assert.ok(down.min > mid.min + 5, `reverse downhill shallows ${down.min}`);
  assert.ok(trace({ reverse: 0.05, grade: -0.05 }, { wear: 1 }, 1,
    { brake: 0.8, grade: -0.05 }).min < up.min - 5, 'wear deepens');
  assert.ok(trace({ reverse: 0.05, grade: -0.05 }, {}, 0.5,
    { brake: 0.8, grade: -0.05 }).min < up.min - 8,
    'weak fuel deepens');
  // Manual reverse is clutch slip, still open: no droop.
  assert.equal(trace({ reverse: 0.05, manual: true }).min, 970,
    'manual no reverse droop');
  // Rolling forward, S is braking, not an engagement.
  const roll = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 36, engineTempC: 90 });
  for (let i = 0; i < 180; i++) stepVehicle(roll, { throttle: 0.4 }, 1 / 60);
  let rollMin = Infinity;
  for (let i = 0; i < 60; i++) {
    stepVehicle(roll, { reverse: 0.05 }, 1 / 60);
    rollMin = Math.min(rollMin, roll.rpm);
  }
  assert.ok(rollMin >= 900, `S while rolling is braking: ${rollMin}`);
  // Release cancels; a fresh press after stopping dips again.
  const again = createVehicle(TAXI, { power_factor: 1 },
    { fuelLiters: 36, engineTempC: 90 });
  for (let i = 0; i < 180; i++) stepVehicle(again, { brake: 0.8 }, 1 / 60);
  for (let i = 0; i < 30; i++) stepVehicle(again, { reverse: 0.05 }, 1 / 60);
  for (let i = 0; i < 60; i++) stepVehicle(again, { brake: 0.8 }, 1 / 60);
  assert.equal(again.revDroopS, 0, 'release cancels the timer');
  let min2 = Infinity;
  for (let i = 0; i < 30; i++) {
    stepVehicle(again, { reverse: 0.05 }, 1 / 60);
    min2 = Math.min(min2, again.rpm);
  }
  assert.ok(min2 < 900, `fresh engagement dips again: ${min2}`);
  // Corrupt timer sanitizes, never NaN rpm.
  for (const bad of [NaN, Infinity, -5, undefined]) {
    const v = createVehicle(TAXI, { power_factor: 1 },
      { fuelLiters: 36, engineTempC: 90 });
    v.revDroopS = bad; v.reverseEngaged = true;
    for (let i = 0; i < 60; i++) stepVehicle(v, { reverse: 0.05 }, 1 / 60);
    assert.ok(Number.isFinite(v.rpm) && v.rpm >= 700,
      `corrupt revDroopS ${bad} bounded ${v.rpm}`);
  }
});

test('droop base per class: big engines dip shallower, bike not at all', () => {
  // One 110 base dipped every class exactly 805 engaging D,
  // 15 hp delivery bike and 300 hp truck alike. The base now
  // comes from the spec (data/vehicles.json
  // physics.idle_droop_rpm): taxi 110 unchanged, microbus
  // 85, bus 65, truck 60, bike 0 (no converter). Specs here
  // mirror vehicles.json; the module reads only the field.
  const spec = (mass_kg, power_hp, top_speed_kmh, idle_droop_rpm) => ({
    body: { wheelbase_m: 2.7 },
    physics: { brake_mps2: 7.5, grip: 0.85, mass_kg, power_hp,
      tank_liters: 45, top_speed_kmh, idle_droop_rpm } });
  const dip = (s, opts = {}, pf = 1, grade = 0, press = null) => {
    const v = createVehicle(s, { power_factor: pf },
      { fuelLiters: 36, engineTempC: 90, ...opts });
    for (let i = 0; i < 180; i++)
      stepVehicle(v, { brake: 0.8, grade }, 1 / 60);
    let min = Infinity;
    for (let i = 0; i < 180; i++) {
      stepVehicle(v, press ? { ...press, grade } : { grade }, 1 / 60);
      min = Math.min(min, v.rpm);
    }
    return { v, min };
  };
  const taxi = dip(spec(1250, 110, 160, 110));
  const micro = dip(spec(2100, 130, 130, 85));
  const bus = dip(spec(9000, 220, 100, 65));
  const truck = dip(spec(12000, 300, 110, 60));
  const bike = dip(spec(180, 15, 100, 0));
  assert.ok(taxi.min >= 800 && taxi.min <= 810,
    `taxi unchanged ${taxi.min}`);
  assert.ok(micro.min > taxi.min + 15 && micro.min < 900,
    `microbus shallower ${micro.min}`);
  assert.ok(bus.min > micro.min + 10, `bus shallower ${bus.min}`);
  assert.ok(truck.min > bus.min, `truck shallowest ${truck.min}`);
  assert.ok(bike.min >= 900, `bike no converter droop ${bike.min}`);
  // Reverse reads the same base: light S dips deepest on the
  // taxi, shallower on the microbus, not at all on the bike.
  const rTaxi = dip(spec(1250, 110, 160, 110), {}, 1, 0, { reverse: 0.05 });
  const rMicro = dip(spec(2100, 130, 130, 85), {}, 1, 0, { reverse: 0.05 });
  const rBike = dip(spec(180, 15, 100, 0), {}, 1, 0, { reverse: 0.05 });
  assert.ok(rTaxi.min < 900, `taxi R dips under idle ${rTaxi.min}`);
  assert.ok(rMicro.min > rTaxi.min + 10,
    `microbus R shallower ${rMicro.min}`);
  assert.equal(rBike.min, 970, 'bike R plain S floor');
  // Scaling still rides on the class base: a sick loaded
  // truck uphill dips deeper than a healthy flat truck, but
  // shallower than a sick taxi, and never near a stall.
  const sickTruck = dip(spec(12000, 300, 110, 60),
    { loadKg: 500, wear: 1, engineTempC: 120 }, 0.5, 0.05);
  const sickTaxi = dip(spec(1250, 110, 160, 110),
    { loadKg: 500, wear: 1, engineTempC: 120 }, 0.5, 0.05);
  assert.ok(sickTruck.min < truck.min - 20,
    `sick truck deepens ${sickTruck.min}`);
  assert.ok(sickTruck.min > sickTaxi.min + 30 && sickTaxi.min >= 740,
    `sick taxi deepest, capped ${sickTaxi.min} vs truck ${sickTruck.min}`);
  // Missing field (host fallback taxi mirror) keeps the old
  // 110; corrupt values sanitize into 0..150, never NaN.
  const noField = spec(1250, 110, 160, undefined);
  delete noField.physics.idle_droop_rpm;
  assert.equal(dip(noField).min, taxi.min, 'missing field defaults 110');
  for (const bad of [NaN, 'x', null]) {
    const s = spec(1250, 110, 160, bad);
    assert.equal(dip(s).min, taxi.min, `corrupt ${bad} defaults 110`);
  }
  assert.ok(dip(spec(1250, 110, 160, Infinity)).min >= 740,
    'Infinity clamps to the 150 cap');
  assert.ok(dip(spec(1250, 110, 160, -50)).min >= 900,
    'negative clamps to no droop');
  // Display only: launch speeds are the pre-slice ones.
  assert.ok(Math.abs(taxi.v.speed * 3.6 - 2.63) < 0.05,
    `taxi physics untouched ${taxi.v.speed * 3.6}`);
  assert.ok(Math.abs(truck.v.speed * 3.6 - 2.48) < 0.05,
    `truck physics untouched ${truck.v.speed * 3.6}`);
});

test('manual clutch slip: gear torque, lockup, slip cost', () => {
  const run = (gear, { grade = 0, secs = 5, speed = 0, brake = 0 } = {}) => {
    const v = freshCar(40); v.speed = speed;
    for (let i = 0; i < 60 * secs; i++) {
      v.gear = gear;
      stepVehicle(v, { throttle: 1, manual: true, grade, brake }, 1 / 60);
    }
    return v;
  };
  // Launch strength falls with the gear; 1st is the calibrated
  // launch, unchanged, and even 5th still moves on the flat
  // (no stall trap, r156).
  const kmh = [1, 2, 3, 4, 5].map((g) => run(g).speed * 3.6);
  assert.ok(Math.abs(kmh[0] - 48.3) < 0.2, `1st unchanged ${kmh[0]}`);
  for (let i = 1; i < 5; i++)
    assert.ok(kmh[i] < kmh[i - 1] - 3, `gear ${i + 1} weaker ${kmh}`);
  assert.ok(kmh[4] > 5, `5th still moves ${kmh[4]}`);
  // An 8% grade from rest: 1st/2nd climb, 5th cannot.
  assert.ok(run(2, { grade: 0.08, secs: 10 }).speed * 3.6 > 20,
    '2nd climbs 8%');
  assert.ok(run(5, { grade: 0.08, secs: 10 }).speed <= 0,
    '5th cannot climb 8% from rest');
  // Lockup: at 90 km/h the implied rpm in 5th is past 2200, so
  // 5th pulls exactly like 1st and slip is spent.
  const locked5 = run(5, { speed: 90 / 3.6, secs: 2 });
  const locked1 = run(1, { speed: 90 / 3.6, secs: 2 });
  assert.ok(Math.abs(locked5.speed - locked1.speed) < 1e-9,
    `lockup equal ${locked5.speed} vs ${locked1.speed}`);
  assert.equal(locked5.clutchSlip, 0, 'no slip at lockup');
  // Slip share at rest in 5th, none in 1st, on the dashboard
  // contract too; neutral/reverse drive nothing forward.
  const slip5 = run(5, { secs: 1 / 60 });
  assert.ok(Math.abs(slip5.clutchSlip - 0.8) < 1e-9,
    `5th slip ${slip5.clutchSlip}`);
  assert.ok(Math.abs(dashboard(slip5).clutchSlip - 0.8) < 1e-9,
    'dashboard carries slip');
  assert.equal(run(1, { secs: 1 / 60 }).clutchSlip, 0, '1st no slip');
  assert.equal(run(0, { secs: 3 }).speed, 0, 'neutral no drive');
  assert.equal(run(-1, { secs: 3 }).speed, 0, 'reverse no fwd drive');
  // Sustained slip costs wear and fuel over the same pedal in
  // 1st (brake-held, so distance cannot hide it).
  const held5 = run(5, { secs: 60, brake: 1 });
  const held1 = run(1, { secs: 60, brake: 1 });
  assert.ok(held5.wear > held1.wear + 0.001,
    `slip wear ${held5.wear} vs ${held1.wear}`);
  assert.ok(held5.fuelLiters < held1.fuelLiters - 0.005,
    `slip fuel ${held5.fuelLiters} vs ${held1.fuelLiters}`);
});

test('manual clutch-slip rpm flare: needle tells the gear', () => {
  const rest = (gear, throttle = 1) => {
    const v = freshCar(40); v.gear = gear;
    stepVehicle(v, { throttle, manual: true }, 1 / 60);
    return v;
  };
  // Rest full-throttle used to read 2200 in every gear while
  // slip ran 0 -> 0.8; now 1st is unchanged and higher gears
  // flare with the slip share.
  assert.equal(rest(1).rpm, 2200, '1st unchanged');
  assert.equal(rest(2).rpm, 2750, '2nd flares');
  assert.equal(rest(5).rpm, 3080, '5th flares most');
  assert.ok(rest(3).rpm > rest(2).rpm &&
    rest(4).rpm > rest(3).rpm && rest(5).rpm > rest(4).rpm,
    'flare rises with gear');
  // Light pedals flare less (share carries throttle);
  // neutral and auto do not move.
  assert.equal(rest(5, 0.5).rpm, 1990, 'half pedal, half share');
  assert.equal(rest(5, 0.2).rpm, 1336, 'light pedal, small flare');
  assert.equal(rest(0).rpm, 2200, 'neutral unchanged');
  const auto = freshCar(40);
  stepVehicle(auto, { throttle: 1 }, 1 / 60);
  assert.equal(auto.rpm, 2200, 'auto unchanged');
  // A 5th-gear launch no longer sits flat: rpm decays with
  // the slip share as the clutch bites, and at lockup
  // (90 km/h) the flare is spent, rpm back to speed-owned.
  const launch = freshCar(40); const seen = [];
  for (let i = 0; i < 60 * 15; i++) {
    launch.gear = 5;
    stepVehicle(launch, { throttle: 1, manual: true }, 1 / 60);
    if (i === 0 || i === 60 * 5 - 1 || i === 60 * 15 - 1)
      seen.push(launch.rpm);
  }
  assert.deepEqual(seen, [3080, 2976, 2551],
    `5th launch rpm decays with slip ${seen}`);
  const locked = freshCar(40); locked.speed = 90 / 3.6;
  locked.gear = 5;
  stepVehicle(locked, { throttle: 1, manual: true }, 1 / 60);
  assert.equal(locked.clutchSlip, 0, 'no slip at lockup');
  assert.equal(locked.rpm, 2660, 'lockup rpm speed-owned');
  // Display/audio only: launch physics is the pre-slice one.
  const five = freshCar(40);
  for (let i = 0; i < 60 * 5; i++) {
    five.gear = 5;
    stepVehicle(five, { throttle: 1, manual: true }, 1 / 60);
  }
  assert.ok(Math.abs(five.speed * 3.6 - 10.2) < 0.2,
    `5th physics untouched ${five.speed * 3.6}`);
});

test('high-gear launch hint: warns in 3rd+ at standstill and while slipping, silent otherwise', () => {
  const base = { gas: false, handbrake: false, fuelLiters: 36,
    gearbox: 'manual', gear: 5, energy: 80, speed: 0 };
  // Standstill, no pedal yet: 3rd+ warns instead of blessing the launch.
  for (const gear of [3, 4, 5]) {
    const why = driveBlockReason({ ...base, gear });
    assert.equal(why.blocked, true, `gear ${gear} standstill warns`);
    assert.match(why.text, /عالي على الانطلاق/);
    assert.match(why.text, /نزّل للأول/);
  }
  // 1st/2nd keep the cheerful guide (2nd slip > 0.25 lasts ~3 s).
  for (const gear of [1, 2]) {
    const why = driveBlockReason({ ...base, gear });
    assert.equal(why.blocked, false, `gear ${gear} standstill guide`);
    assert.match(why.text, /دوس بنزين/);
  }
  // Already launching: slip is the signal, not speed alone.
  const launching = driveBlockReason({ ...base, gas: true, clutchSlip: 0.7 });
  assert.equal(launching.blocked, true);
  assert.match(launching.text, /الكلتش بينزلق/);
  assert.match(driveBlockReason({ ...base, gas: true, gear: 3,
    clutchSlip: 0.4, speed: 30 / 3.6 }).text, /بينزلق/,
    'rolling 3rd at 30 km/h still slips');
  // Locked up / low gear / automatic: silent.
  assert.equal(driveBlockReason({ ...base, gas: true, clutchSlip: 0.1,
    speed: 90 / 3.6 }), null, '5th at lockup');
  assert.equal(driveBlockReason({ ...base, gas: true, gear: 1,
    clutchSlip: 0 }), null, '1st launch has no slip');
  assert.equal(driveBlockReason({ ...base, gas: true, gearbox: 'auto',
    clutchSlip: 0.7 }), null, 'automatic never gets the manual hint');
  // A real blocker still speaks before the hint.
  assert.match(driveBlockReason({ ...base, gas: true, clutchSlip: 0.7,
    brake: true }).text, /الفرامل مدوسة/);
});

test('launch hint while rolling: one gear down, never drop to 1st at speed', () => {
  const base = { gas: true, handbrake: false, fuelLiters: 36,
    gearbox: 'manual', gear: 3, energy: 80, clutchSlip: 0.28 };
  // Near rest: 1st is the answer.
  assert.match(driveBlockReason({ ...base, speed: 0.5 }).text, /نزّل للأول/);
  // Rolling 3rd at 30 / 5th at 50: one down or ease off, not 1st.
  for (const [gear, kmh, slip] of [[3, 30, 0.28], [5, 50, 0.33]]) {
    const why = driveBlockReason({ ...base, gear, clutchSlip: slip,
      speed: kmh / 3.6 });
    assert.match(why.text, /نزّل غيار واحد/, `gear ${gear} rolling`);
    assert.match(why.text, /ما تنزّلش للأول وانت ماشي/);
  }
  // 2nd while slipping near rest: milder guide; rolling/locked silent.
  const second = driveBlockReason({ ...base, gear: 2, clutchSlip: 0.43,
    speed: 1 });
  assert.equal(second.blocked, false);
  assert.match(second.text, /الأول أرحم للكلتش/);
  assert.equal(driveBlockReason({ ...base, gear: 2, clutchSlip: 0.43,
    speed: 10 }), null, '2nd rolling fast is not a launch');
  assert.equal(driveBlockReason({ ...base, gear: 2, clutchSlip: 0.1,
    speed: 1 }), null, '2nd locked');
  // Handbrake priority over the hint, like the brake pedal.
  assert.match(driveBlockReason({ ...base, gear: 5, clutchSlip: 0.7,
    speed: 0, handbrake: true }).text, /فرامل اليد/);
});

test('over-rev mark: pinned at 4800 but the overshoot is named, not hidden', () => {
  // Measured model rpm on downshifts (probe 2027-01-01 09:04):
  // 1st at 40 km/h 5117, 1st at 60 7678, 2nd at 80 5120, 3rd at 126 5377.
  for (const [model, over] of [[5117, 320], [7678, 2880], [5120, 320], [5377, 580]]) {
    const paint = rpmPaint({ hostRpm: 4300, modelRpm: model, engaged: true });
    assert.equal(paint.rpm, 4800, `model ${model} pins at redline`);
    assert.equal(paint.over, over, `model ${model} overshoot named`);
  }
  // Under redline: flare/host max as before, no mark.
  assert.deepEqual(rpmPaint({ hostRpm: 1400, modelRpm: 3080, engaged: true }),
    { rpm: 3080, over: 0 });
  assert.deepEqual(rpmPaint({ hostRpm: 4300, modelRpm: 3900, engaged: true }),
    { rpm: 4300, over: 0 });
  assert.deepEqual(rpmPaint({ hostRpm: 4800, modelRpm: 4800, engaged: true }),
    { rpm: 4800, over: 0 }, 'at redline is not over it');
  // Disengaged: host formula alone, model rpm is not the engine's.
  assert.deepEqual(rpmPaint({ hostRpm: 3500, modelRpm: 7678, engaged: false }),
    { rpm: 3500, over: 0 });
  // Corrupt inputs fail closed, never NaN into the cluster.
  assert.deepEqual(rpmPaint({ hostRpm: NaN, modelRpm: Infinity, engaged: true }),
    { rpm: 0, over: 0 });
  assert.deepEqual(rpmPaint(), { rpm: 0, over: 0 });
});

test('rpm needle inertia: shift pulse no longer collapses to idle', () => {
  const F = 1 / 60;
  // Measured 2027-01-01 09:19: sequential 1->2 pulse painted
  // 4698 -> 900 in one frame, then +2346 on re-engage.
  const pulse = rpmPaint({ hostRpm: 900, modelRpm: 2171, engaged: false,
    prevRpm: 4698, dt: F });
  // Touha seq1849: flat 2200 rpm/s kept the needle >3900 for
  // the whole pulse, hiding the disengagement. Free decay is
  // exponential (tau 0.38 s): first frame sheds ~163, still
  // nowhere near the old 3798 one-frame collapse.
  assert.equal(pulse.rpm,
    Math.round(4698 - 3798 * (1 - Math.exp(-F / 0.38))),
    'one disengaged frame decays exponentially');
  // Whole 0.3 s pulse: lands ~2625, below the re-engage
  // target, so the clutch visibly pulls the needle back up.
  let rpm = 4698;
  for (let i = 0; i < 18; i++)
    rpm = rpmPaint({ hostRpm: 900, engaged: false, prevRpm: rpm, dt: F }).rpm;
  assert.ok(rpm > 2550 && rpm < 2700, `pulse end ${rpm}`);
  assert.ok(rpm < 3246, 'pulse end below landing, disengagement shows');
  // Re-engage in 2nd (target 3246): rises at 6000/s, no step.
  const land = rpmPaint({ hostRpm: 3246, modelRpm: 2479, engaged: true,
    prevRpm: rpm, dt: F });
  assert.equal(land.rpm, rpm + 100);
  // Small disengaged gap (clutch-in, gas held): the 2200 rpm/s
  // floor still settles it instead of an asymptotic hang.
  assert.equal(rpmPaint({ hostRpm: 3500, engaged: false,
    prevRpm: 4081, dt: F }).rpm, 4081 - Math.round(2200 * F),
    'small gap keeps the linear floor');
  // Lift-off: host +500 bonus vanishes, needle settles ~0.15 s.
  const lift = rpmPaint({ hostRpm: 3329, modelRpm: 2801, engaged: true,
    prevRpm: 3832, dt: F });
  assert.equal(lift.rpm, 3832 - Math.round(3500 * F));
  // Neutral blip still revs fast.
  assert.equal(rpmPaint({ hostRpm: 3500, engaged: false,
    prevRpm: 900, dt: F }).rpm, 1000, 'blip rises 6000/s');
  // Downshift over-rev (Touha seq1859): the `over` mark is
  // instant but the needle no longer teleports 2000 -> 4800
  // in one frame; it climbs at 12000/s through the slipping
  // clutch and reaches the pin in ~0.23 s from 2000.
  assert.deepEqual(rpmPaint({ hostRpm: 4300, modelRpm: 7678, engaged: true,
    prevRpm: 2000, dt: F }), { rpm: 2200, over: 2880 },
    'over mark instant, needle climbs 200/frame');
  let overRpm = 2000, frames = 0;
  while (overRpm < 4800 && frames < 60) {
    overRpm = rpmPaint({ hostRpm: 4300, modelRpm: 7678, engaged: true,
      prevRpm: overRpm, dt: F }).rpm;
    frames++;
  }
  assert.equal(overRpm, 4800, 'needle reaches the pin');
  assert.equal(frames, 14, `pin reached in ${frames} frames (~0.23 s)`);
  // Clutch re-engage / launch flare rise at 6000/s, not a step.
  assert.equal(rpmPaint({ hostRpm: 3864, modelRpm: 3860, engaged: true,
    prevRpm: 3500, dt: F }).rpm, 3600, 're-engage +364 becomes +100/frame');
  assert.equal(rpmPaint({ hostRpm: 1400, modelRpm: 2750, engaged: true,
    prevRpm: 900, dt: F }).rpm, 1000, 'launch flare climbs, not teleports');
  // No prev/dt or corrupt dt: exact old behaviour, never NaN.
  assert.deepEqual(rpmPaint({ hostRpm: 900, engaged: false, prevRpm: 4698 }),
    { rpm: 900, over: 0 });
  assert.deepEqual(rpmPaint({ hostRpm: 900, engaged: false,
    prevRpm: 4698, dt: NaN }), { rpm: 900, over: 0 });
  assert.deepEqual(rpmPaint({ hostRpm: 900, engaged: false,
    prevRpm: NaN, dt: F }), { rpm: 900, over: 0 });
  // A long hitch is capped at 0.25 s of decay, not a teleport
  // to idle: 4698 -> ~2865, still well above the 900 target.
  assert.equal(rpmPaint({ hostRpm: 900, engaged: false,
    prevRpm: 4698, dt: 3 }).rpm,
    Math.round(4698 - 3798 * (1 - Math.exp(-0.25 / 0.38))));
});

test('impact damage from closing component, not total speed (ghost hit seq1869)', () => {
  // Old wall formula |speed|*0.7 gated into>0.01: graze at 4.3 m/s = 3.0%.
  assert.equal(wallImpactDamage(0.05), 0, 'near-parallel graze: no damage');
  assert.equal(wallImpactDamage(1.2), 0, 'kerb-speed nudge: no damage');
  assert.equal(wallImpactDamage(4.3), 4.3 * 0.7, 'head-on preserved: into=speed');
  assert.ok(Math.abs(wallImpactDamage(10 / Math.SQRT2) - 10 / Math.SQRT2 * 0.7) < 1e-9,
    '45-degree hit charges normal component only');
  assert.ok(wallImpactDamage(1.3) < 0.05, 'no 0->0.84 jump at threshold (seq1897)');
  assert.ok(wallImpactDamage(2) > 0.3 && wallImpactDamage(2) < 0.5, 'ramp mid');
  assert.equal(wallImpactDamage(NaN), 0);
  assert.equal(wallImpactDamage(-3), 0, 'moving away never damages');
  // Traffic: same-direction side overlap closing ~0 was a full crash.
  assert.deepEqual(trafficImpactDamage(0.2), { player: 0, traffic: 0 });
  assert.deepEqual(trafficImpactDamage(1.5), { player: 0, traffic: 0 });
  assert.equal(trafficImpactDamage(4).player, 3.6, 'rear-end closing 4 (was 12 at 8 into 4)');
  assert.equal(trafficImpactDamage(12).player, 10.8, 'head-on closing 12 near old cap 12');
  assert.equal(trafficImpactDamage(20).player, 12, 'cap kept');
  assert.equal(trafficImpactDamage(20).traffic, 18, 'traffic visual cap kept');
  assert.ok(trafficImpactDamage(1.6).player < 0.1, 'traffic ramp continuous too');
  assert.deepEqual(trafficImpactDamage(Infinity), { player: 0, traffic: 0 });
  // Crash EVENT gate (Touha seq1899): the toast/sfx/comfort used to
  // fire for any damage > 0, so a 1.3 m/s into-component dealt 0.03%
  // with a full crash toast. Event now needs damage >= 0.5%.
  assert.equal(impactEvent(wallImpactDamage(1.3)), false, '0.03% scrape: no toast');
  assert.equal(impactEvent(wallImpactDamage(2)), false, '0.40% scrape: still no toast');
  assert.equal(impactEvent(wallImpactDamage(2.2)), true, 'into 2.2 m/s crosses 0.5%');
  assert.equal(impactEvent(wallImpactDamage(8)), true, 'head-on 8 m/s: crash event');
  assert.equal(impactEvent(trafficImpactDamage(1.6).player), false, 'traffic graze: no toast');
  assert.equal(impactEvent(trafficImpactDamage(2.2).player), true, 'closing 2.2 m/s: crash event');
  assert.equal(impactEvent(0.5), true, 'threshold inclusive');
  assert.equal(impactEvent(0), false);
  assert.equal(impactEvent(NaN), false);
  assert.equal(impactEvent(Infinity), false, 'non-finite never a crash event');
  // Trapped creep (Touha seq1872 speedo 5-6): the host wall cap was
  // gated on (gas || brake), so pedal-free idle creep into a wall
  // kept ~6 km/h on the speedo at a pinned position and charged
  // ~0.20% damage every 0.8 s with no toast.
  assert.equal(blockedContactSpeed(1.68, 1.68, false), 0,
    'unpressed creep head-on stops: converter stalls on the wall');
  assert.equal(blockedContactSpeed(-1.0, 1.0, false), 0,
    'unpressed slow reverse into a wall stops too');
  assert.equal(blockedContactSpeed(10, 10, false), 2.5,
    'unpressed fast head-on scrubs like a pressed hit');
  assert.equal(blockedContactSpeed(15, 0.02, false), 15,
    'unpressed graze slides along the wall untouched');
  assert.equal(blockedContactSpeed(15, 5, false), 15,
    'into under 35% of speed is still a graze');
  assert.equal(blockedContactSpeed(1.68, 1.68, true), 1.68 * 0.25,
    'pressed above the cap band scrubs x0.25, r205 exactly');
  assert.equal(blockedContactSpeed(1.2, 1.2, true), 1.2,
    'pressed inside the band keeps the r205 escape cap');
  assert.equal(blockedContactSpeed(10, 10, true), 2.5,
    'pressed fast hit unchanged');
  assert.equal(blockedContactSpeed(15, 0.02, true), 3.75,
    'pressed graze unchanged from r205 (declared, not this slice)');
  assert.equal(blockedContactSpeed(6, 0, false), 6, 'no into, no cap');
  assert.equal(blockedContactSpeed(NaN, 1.68, false), 0);
  assert.equal(blockedContactSpeed(1.68, Infinity, false), 1.68,
    'corrupt into never caps');
  // Host-order sim: creep settles, wall pins position, contact each
  // frame. Before: speedo ~6.06 km/h trapped, +0.20% per 0.8 s.
  const v = freshCar(); let pos = -30, damage = 0, cd = 0;
  for (let i = 0; i < 30 * 60; i++) {
    stepVehicle(v, { throttle: 0, reverse: 0, brake: 0, handbrake: false, steer: 0, grade: 0, creepHold: false }, 1 / 60);
    pos += v.speed / 60; cd = Math.max(0, cd - 1 / 60);
    if (pos >= 0) { pos = 0;
      const dmg = wallImpactDamage(v.speed);
      if (dmg > 0 && cd <= 0) { damage += dmg; cd = 0.8; }
      v.speed = blockedContactSpeed(v.speed, v.speed, false); }
  }
  assert.ok(Math.abs(v.speed * 3.6) < 0.5,
    `trapped creep speedo ~0, got ${v.speed * 3.6} km/h`);
  assert.ok(damage < 0.5, `one arrival scrape only, got ${damage}%`);
  assert.ok((v.engineLoad || 0) > 0.1,
    `converter stall load reads, got ${v.engineLoad}`);
  // Trapped creep vs traffic (declared open seq1934/1936): settled
  // idle creep into a stopped car was cut x0.4 once then capped at
  // 1.2 m/s pinned — speedo 4.32 km/h standing still, load ~0.10.
  assert.deepEqual(trafficContactSpeed(1.68, 1.68, false, 0),
    { player: 0, traffic: 0 }, 'unpressed creep into stopped car stops');
  assert.ok(Math.abs(trafficContactSpeed(1.68, 0.68, false, 1.0).player - 1.0) < 1e-9,
    'queue creep keeps the lead car speed');
  assert.ok(Math.abs(trafficContactSpeed(1.68, 1.18, false, 0.5).player - 0.5) < 1e-9,
    'lead car not cut x0.4 for being touched');
  assert.ok(Math.abs(trafficContactSpeed(1.68, 0.1, false, 0).player - 1.58) < 1e-9,
    'side graze keeps most speed and slides');
  assert.deepEqual(trafficContactSpeed(0, 1.5, false, 1.5),
    { player: 0, traffic: 1.5 * 0.4 }, 'traffic rear-ending a stopped taxi scrubs');
  assert.deepEqual(trafficContactSpeed(1.5, 3.0, false, 1.5),
    { player: 0, traffic: 1.5 * 0.4 }, 'oncoming creep: both stop/scrub');
  assert.deepEqual(trafficContactSpeed(-1.0, 1.0, false, 0),
    { player: 0, traffic: 0 }, 'slow reverse into traffic stops');
  assert.deepEqual(trafficContactSpeed(1.68, -0.5, false, 2.5),
    { player: 1.68, traffic: 2.5 }, 'separating creep contact untouched');
  // tamer-1149: separating / zero-closing contact untouched in the
  // pressed and fast branches too (was x0.4 per host frame: alongside
  // 8 vs 6 m/s at closing 0 collapsed both to ~0.2 in 4 frames with
  // zero damage; a 6 m/s car passing a stopped brake-pressed taxi
  // was cut to 0.15). Real hits below keep the old rules exactly.
  assert.deepEqual(trafficContactSpeed(0, -0.5, true, 6),
    { player: 0, traffic: 6 }, 'passing a stopped pressed taxi: traffic untouched');
  assert.deepEqual(trafficContactSpeed(8, 0, true, 6),
    { player: 8, traffic: 6 }, 'alongside at closing 0: both untouched');
  assert.deepEqual(trafficContactSpeed(10, -1, false, 3),
    { player: 10, traffic: 3 }, 'fast separating contact untouched');
  { let p = 8, t = 6;
    for (let i = 0; i < 30; i++) {
      const r = trafficContactSpeed(p, 0, true, t); p = r.player; t = r.traffic;
    }
    assert.deepEqual([p, t], [8, 6], '30 host frames alongside: no decay'); }
  // tamer-1204: pressed side graze slides untouched. Pressed is the
  // normal driving state; 8 vs 6 m/s at closing 0.42 (damage exactly
  // 0) scrubbed both x0.4 per frame to 0.20/0.15 in 4 frames.
  assert.deepEqual(trafficContactSpeed(8, 0.42, true, 6),
    { player: 8, traffic: 6 }, 'pressed side graze: both slide untouched');
  assert.deepEqual(trafficContactSpeed(10, 0.5, false, 3),
    { player: 10, traffic: 3 }, 'fast unpressed graze slides too');
  assert.deepEqual(trafficContactSpeed(-8, 0.42, true, 6),
    { player: -8, traffic: 6 }, 'reverse graze slides untouched');
  { let p = 8, t = 6;
    for (let i = 0; i < 30; i++) {
      const r = trafficContactSpeed(p, 0.42, true, t); p = r.player; t = r.traffic;
    }
    assert.deepEqual([p, t], [8, 6], '30 host frames of graze: no decay'); }
  assert.deepEqual(trafficContactSpeed(8, 1.6, true, 6),
    { player: 8 * 0.4, traffic: 6 * 0.4 },
    'closing above the zero-damage band is a real hit: old x0.4');
  assert.deepEqual(trafficContactSpeed(4, 1.5, true, 6),
    { player: 4 * 0.4, traffic: 6 * 0.4 },
    'closing at 37.5% of speed is no graze: old x0.4');
  assert.deepEqual(trafficContactSpeed(1.68, 1.68, true, 0),
    { player: 1.68 * 0.4, traffic: 0 }, 'pressed above band: old x0.4 exactly');
  assert.deepEqual(trafficContactSpeed(1.2, 1.2, true, 0),
    { player: 1.2, traffic: 0 }, 'pressed inside band: r205 escape cap');
  assert.deepEqual(trafficContactSpeed(10, 10, false, 3),
    { player: 10 * 0.4, traffic: 3 * 0.4 }, 'fast unpressed hit: old x0.4 both');
  assert.deepEqual(trafficContactSpeed(NaN, NaN, false, NaN),
    { player: 0, traffic: 0 }, 'corrupt inputs never NaN out');
  // Host-order sim: settled creep, stopped car pins position.
  const v2 = freshCar();
  for (let i = 0; i < 20 * 60; i++)
    stepVehicle(v2, { throttle: 0, reverse: 0, brake: 0, handbrake: false, steer: 0, grade: 0, creepHold: false }, 1 / 60);
  let gap = -2, dmg2 = 0, cd2 = 0;
  for (let i = 0; i < 30 * 60; i++) {
    stepVehicle(v2, { throttle: 0, reverse: 0, brake: 0, handbrake: false, steer: 0, grade: 0, creepHold: false }, 1 / 60);
    gap += v2.speed / 60; cd2 = Math.max(0, cd2 - 1 / 60);
    if (gap >= 0) { gap = 0;
      const d = trafficImpactDamage(v2.speed).player;
      if (d > 0 && cd2 <= 0) { dmg2 += d; cd2 = 0.8; }
      v2.speed = trafficContactSpeed(v2.speed, v2.speed, false, 0).player; }
  }
  assert.ok(Math.abs(v2.speed * 3.6) < 0.5,
    `traffic trapped creep speedo ~0, got ${v2.speed * 3.6} km/h`);
  assert.ok(dmg2 < 0.5, `one arrival scrape only, got ${dmg2}%`);
  assert.ok((v2.engineLoad || 0) > 0.1,
    `converter stall load vs traffic, got ${v2.engineLoad}`);
});
