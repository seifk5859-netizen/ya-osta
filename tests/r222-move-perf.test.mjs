// r222 move/perf slice over r221. Live context: gas held 13-19 s at
// speed 0 (r196-r204, fixes r212/r216/r218 unproven live), FPS1-4,
// draws 93-123 / tris 138k-225k over Low 80/200k while the r221 code
// counter says 59/126,158. Two root costs found in the host:
//  1. planSimSteps(rawDt, 0.5) at FPS1-4 ran the whole world
//     (traffic brakes O(T*(W+T)) + walker holds + collisions)
//     8-15x per rendered frame — slower frame, more sim work.
//  2. Actor counts were boot-only: a medium boot (13 traffic /
//     20 walkers) kept simulating+submitting all of them after an
//     auto-drop to low/emergency; only hide radii shrank, and the
//     cull ran every 6 FRAMES (6 s stale at FPS1).
// Fix: same total sim time in bigger chunks on low/emergency
// (ped reach compensates the late step), active-actor caps applied
// at drop time (nearest live, keep-radius blockers always live),
// time-based cull, blocker named with values in the log.
// Deterministic simulation/harness only — not live play, not a phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createVehicle, stepVehicle } from '../src/vehicles/driving.mjs';
import { planSimSteps, pedBlocksDrive, pedDetectionReach,
  pedBrakeSpeed } from '../src/vehicles/drive-assist.mjs';
import { QUALITY_CAPS, EMERGENCY_CAPS, simChunkFor,
  activeActorIndices } from '../src/perf/low-budget.mjs';
import { createHeroState, stepHero } from '../src/ui/touha/movement.mjs';

const DATA = JSON.parse(fs.readFileSync(
  new URL('../data/vehicles.json', import.meta.url), 'utf8'));
const SPEC = DATA.classes.taxi_sedan;
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('r222 chunk budget: same sim time, far fewer world steps', () => {
  assert.equal(simChunkFor({ quality: 'high', frameMs: 16 }), 1 / 30);
  assert.equal(simChunkFor({ quality: 'medium', frameMs: 300 }), 1 / 20);
  assert.equal(simChunkFor({ quality: 'low' }), 1 / 15);
  assert.equal(simChunkFor({ quality: 'low', emergency: true }), 1 / 10);
  for (const fps of [1, 2, 4]) {
    const before = planSimSteps(1 / fps, 0.5);
    const low = planSimSteps(1 / fps, 0.5, simChunkFor({ quality: 'low' }));
    const emerg = planSimSteps(1 / fps, 0.5,
      simChunkFor({ quality: 'low', emergency: true }));
    assert.equal(low.total, before.total, `fps${fps} sim time preserved`);
    assert.equal(emerg.total, before.total);
    console.log(`R222 fps${fps} steps/frame before=${before.steps} low=${low.steps} emergency=${emerg.steps} simTotal=${before.total}s`);
  }
  assert.equal(planSimSteps(1, 0.5).steps, 15);
  assert.equal(planSimSteps(1, 0.5, 1 / 15).steps, 8);
  assert.equal(planSimSteps(1, 0.5, 1 / 10).steps, 5);
  assert.equal(planSimSteps(0.25, 0.5).steps, 8);
  assert.equal(planSimSteps(0.25, 0.5, 1 / 15).steps, 4);
});

test('r222 active caps: drop actually sheds actors, blockers kept', () => {
  // Medium boot distances: 13 traffic / 20 walkers spread out.
  const tDist = Array.from({ length: 13 }, (_, i) => 6 + i * 6);
  const wDist = Array.from({ length: 20 }, (_, i) => 4 + i * 3);
  assert.equal(activeActorIndices(tDist, QUALITY_CAPS.low.trafficCount, 20).size, 10);
  assert.equal(activeActorIndices(wDist, QUALITY_CAPS.low.walkerCount, 14).size, 14);
  assert.equal(activeActorIndices(tDist, EMERGENCY_CAPS.trafficCount, 20).size, 7);
  assert.equal(activeActorIndices(wDist, EMERGENCY_CAPS.walkerCount, 14).size, 10);
  // Keep radius beats cap: 9 cars inside 20 m all stay live at cap 7.
  const crowded = [3, 5, 7, 9, 11, 13, 15, 17, 19, 60, 70];
  assert.equal(activeActorIndices(crowded, 7, 20).size, 9);
  // Farthest shed first, deterministic on ties.
  assert.deepEqual([...activeActorIndices([50, 10, 10, 90], 2, 0)].sort(), [1, 2]);
  // Brake-check work model T*(W+T) per world step, FPS1 emergency
  // and FPS4 low, before (boot counts, 1/30 chunks) vs after.
  const work = (steps, t, w) => steps * t * (w + t);
  const b1 = work(15, 13, 20), a1 = work(5, 7, 10);
  const b4 = work(8, 13, 20), a4 = work(4, 10, 14);
  console.log(`R222 brake-checks/frame FPS1-emergency ${b1}->${a1} FPS4-low ${b4}->${a4}`);
  assert.ok(a1 < b1 * 0.15, `FPS1 work ${a1}/${b1}`);
  assert.ok(a4 < b4 * 0.35, `FPS4 work ${a4}/${b4}`);
});

// Gas held from standstill, host order: plan -> stepVehicle chunks.
function drive({ fps = 1, seconds = 19, chunk = 1 / 30, reverse = false,
                 targetM = null }) {
  const v = createVehicle(SPEC, DATA.fuel.petrol92,
    { x: 0, z: 0, heading: 0, fuelLiters: 20 });
  let stoppedAt = null;
  for (let f = 0; f < Math.round(seconds * fps); f++) {
    const plan = planSimSteps(1 / fps, 0.5, chunk);
    for (let s = 0; s < plan.steps; s++) {
      let throttle = reverse ? 0 : 1, rev = reverse ? 1 : 0, brake = 0;
      if (targetM != null) { // passenger target: gas, then brake to stop
        const gap = targetM - v.z;
        if (gap < v.speed * v.speed / (2 * 4) + 3) { throttle = 0; brake = 1; }
        if (Math.abs(v.speed) < 0.05 && v.z > 1 && stoppedAt == null)
          stoppedAt = v.z;
      }
      stepVehicle(v, { throttle, reverse: rev, brake, handbrake: false,
        steer: 0 }, plan.stepDt);
    }
  }
  return { dist: Math.hypot(v.x, v.z), z: v.z, speed: v.speed, stoppedAt };
}

test('r222 gas held 19s FPS1/2/4: distance preserved, not speed0', () => {
  for (const fps of [1, 2, 4]) {
    const before = drive({ fps });
    const after = drive({ fps, chunk: simChunkFor({ quality: 'low', emergency: true }) });
    console.log(`R222 gas19s fps${fps} before=${before.dist.toFixed(1)}m v=${before.speed.toFixed(1)} after=${after.dist.toFixed(1)}m v=${after.speed.toFixed(1)}`);
    assert.ok(after.dist > 60, `fps${fps} after dist ${after.dist.toFixed(1)}m`);
    assert.ok(after.dist >= before.dist * 0.97,
      `fps${fps} chunk cost ${before.dist.toFixed(1)}->${after.dist.toFixed(1)}m`);
  }
});

test('r222 reverse + passenger target + walk/ride at FPS2 emergency chunk', () => {
  const chunk = simChunkFor({ quality: 'low', emergency: true });
  const rev = drive({ fps: 2, seconds: 5, chunk, reverse: true });
  assert.ok(rev.z < -8 && rev.speed < -2, `reverse z=${rev.z.toFixed(1)} v=${rev.speed.toFixed(1)}`);
  const trip = drive({ fps: 2, seconds: 30, chunk, targetM: 60 });
  console.log(`R222 target60 stoppedAt=${trip.stoppedAt?.toFixed(1)} final z=${trip.z.toFixed(1)} v=${trip.speed.toFixed(2)}`);
  assert.ok(trip.stoppedAt > 50 && trip.stoppedAt < 66,
    `stops at passenger target, got ${trip.stoppedAt}`);
  // Walk: hero steps with frame total dt (slice.frame), FPS2, 6 s.
  const h = createHeroState(); h.x = 0; h.z = 0;
  for (let f = 0; f < 12; f++)
    stepHero(h, { x: 0, z: -1, run: false }, planSimSteps(0.5, 0.5, chunk).total, [], []);
  const walked = Math.hypot(h.x, h.z);
  console.log(`R222 walk6s fps2 dist=${walked.toFixed(2)}m`);
  assert.ok(walked > 5, `walk dist ${walked.toFixed(2)}m in 6s real (FPS2)`);
});

test('r222 ped braking at 1/10 chunk: reach compensates late step', () => {
  // Host order per chunk: car travels, then detection, then profile
  // brake + throttle cut. Old reach (v/30) with 1/10 chunks starts
  // braking ~0.46 m late at 30 km/h and eats the stop margin.
  const sim = (chunk, reachChunk) => {
    let v = 30 / 3.6, ahead = pedDetectionReach(v, reachChunk) - 0.01;
    let held = false;
    for (let i = 0; i < 200 && v > 0.02; i++) {
      ahead -= v * chunk;
      if (pedBlocksDrive(ahead, 0, 1, v, reachChunk)) held = true;
      if (held) v = pedBrakeSpeed(v, chunk);
      else v = Math.min(v + 2 * chunk, 30 / 3.6); // gas still held
    }
    return ahead - 2.35; // final bumper gap
  };
  const oldGap = sim(1 / 10, 1 / 30);
  const newGap = sim(1 / 10, 1 / 10);
  const baseGap = sim(1 / 30, 1 / 30);
  console.log(`R222 ped30kmh bumperGap base1/30=${baseGap.toFixed(2)}m chunk1/10-oldReach=${oldGap.toFixed(2)}m chunk1/10-newReach=${newGap.toFixed(2)}m`);
  assert.ok(newGap > 0.7, `new gap ${newGap.toFixed(2)}m keeps margin`);
  assert.ok(newGap >= oldGap + 0.25, 'reach compensation is measurable');
  assert.ok(Math.abs(newGap - baseGap) < 0.35, 'same stop as 1/30 chunks');
});

test('r222 index wiring: caps, time cull, blocker values in log', () => {
  assert.match(html, /simChunkFor\(\{ quality:/);
  assert.match(html, /planSimSteps\(rawDt, 0\.5, simChunk222\)/);
  assert.match(html, /activeActorIndices\(tDist222, capsCull205\.trafficCount/);
  assert.match(html, /activeActorIndices\(wDist222, capsCull205\.walkerCount/);
  assert.match(html, /performance\.now\(\) - \(animate\.cullAt222 \|\| 0\) >= 250/);
  assert.match(html, /stepTraffic\(trafficGraph, activeVehicles222, dt,/);
  assert.match(html, /for \(const t of activeTraffic222\)/);
  assert.match(html, /for \(const w of activeWalkers222\)/);
  assert.match(html, /pedBlocksDrive\(along162, side162, intended162, player\.speed, dt\)/);
  // Blocker named WITH values, and carried into the copyable log.
  assert.match(html, /blocker222 = pedHit \? 'ped ahead='/);
  assert.match(html, /'collide normal='/);
  assert.match(html, /'traffic normal='/);
  assert.match(html, /'grade=' \+ grade199\.toFixed\(3\)/);
  assert.match(html, /' blocker222=' \+ m\.blocker222/);
  assert.match(html, /' simSteps222=' \+ m\.simSteps222/);
  assert.match(html, /' activeTraffic222=' \+ m\.activeTraffic222/);
  // Frozen/hidden actors never block exit, hero walk, or camera.
  assert.match(html, /if \(t\._off222\) continue; \/\/ r222 مخفية مجمدة لا ترفض نزولًا/);
  assert.match(html, /t\._off222 \|\| dist2\(h0\.x/);
  assert.match(html, /w\._off222 \|\| dist2\(h0\.x/);
});
