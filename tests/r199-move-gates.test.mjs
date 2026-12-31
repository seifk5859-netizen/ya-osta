// r199 seq994: gas held 17.6 s, gear 1, handbrake off, speed 0, distance
// fixed (desktop r196, fps4 frame 247.6 ms, quality=high). This harness
// replays that exact scenario in Node from the game's own code
// (stepVehicle + drive-assist gates, host order: planSimSteps chunks ->
// throttle gate -> stepVehicle -> collide push/speed-cut -> ped zero),
// once with the pre-r199 host logic (before) and once with the r199
// logic (after), and asserts the measured distance/speed/why for each
// gate. It is a code simulation, not a play session.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createVehicle, stepVehicle } from '../src/vehicles/driving.mjs';
import { planSimSteps, pedBlocksDrive, driveBlockReason, obbOverlaps,
  collideEscapeSteer, nextAutoQuality } from '../src/vehicles/drive-assist.mjs';
import { playMediaSafely } from '../src/ui/touha/audio-engine.mjs';

const DATA = JSON.parse(fs.readFileSync(new URL('../data/vehicles.json', import.meta.url), 'utf8'));
const SPEC = DATA.classes.taxi_sedan;
const FRAME = 0.2476, SECONDS = 17.6; // seq994: fps4, frame 247.6 ms

// after=false replicates the pre-r199 host: no traffic driveWhy, no
// sustained-stuck escape rotation, microbus-stop passenger never asides,
// ped speed-zero without position restore (creep through the person).
function run(opts = {}, after = true) {
  const v = createVehicle(SPEC, DATA.fuel.petrol92,
    { x: 0, z: 0, heading: 0, fuelLiters: 20, ...(opts.veh || {}) });
  if (opts.temp) v.engineTempC = opts.temp;
  if (opts.wear != null) v.wear = opts.wear;
  let pos = { x: 0, z: 0 }, heading = Math.PI; // player heading, forward +z
  let now = 0, lastPed = -1e9, lastCol = -1e9, lastTraffic = -1e9;
  let pedAside = 0, stuck = 0, whyTxt = '', trafficNormal = { x: 0, z: 0 };
  let passedThroughPed = false;
  const ped = opts.ped ? { ...opts.ped } : null;
  const wall = opts.wall || null;
  const traffic = opts.traffic ? { ...opts.traffic } : null;
  const frames = Math.round(SECONDS / FRAME);
  for (let f = 0; f < frames; f++) {
    const plan = planSimSteps(FRAME);
    for (let s = 0; s < plan.steps; s++) {
      const dt = plan.stepDt; now += dt * 1000;
      const gas = !opts.stale;
      const why = driveBlockReason({ gas, brake: false, handbrake: false,
        fuelLiters: v.fuelLiters, gearbox: 'manual', gear: 1, clutch: false,
        ...(after ? { stale: !!opts.stale, paused: !!opts.paused,
          clutchPulse: !!opts.clutchPulse,
          trafficBlocked: Math.abs(v.speed) < 0.35 && now - lastTraffic < 2500,
          gradeBlocked: gas && Math.abs(v.speed) < 0.05 && (opts.grade || 0) > 0.08 && stuck > 1.5 } : {}),
        energy: 100, speed: v.speed,
        pedBlocked: Math.abs(v.speed) < 0.35 && now - lastPed < 2500,
        collided: Math.abs(v.speed) < 0.35 && now - lastCol < 2500 });
      whyTxt = why?.text || '';
      const prevX = pos.x, prevZ = pos.z;
      stepVehicle(v, { throttle: gas ? 1 : 0, reverse: 0, brake: 0,
        handbrake: false, steer: 0, grade: opts.grade || 0 }, dt);
      pos = { x: v.x, z: v.z }; heading = v.heading - Math.PI;
      const fx = -Math.sin(heading), fz = -Math.cos(heading);
      let collideHit = false;
      if (wall && obbOverlaps(pos.x, pos.z, heading, [wall])) {
        collideHit = true; lastCol = now;
        const extentZ = 2.35 * Math.abs(fz) + 0.95 * Math.abs(fx);
        pos.z = wall.minZ - extentZ - 0.001; v.x = pos.x; v.z = pos.z;
        if (fz * v.speed > 0.01 && !(after && stuck > 1.5)) v.speed *= 0.25; // into the wall; r199 escape keeps tangent speed
      }
      if (traffic) {
        const dz = pos.z - traffic.z, dx = pos.x - traffic.x;
        const overlap = 2.35 + traffic.halfLen - Math.abs(dz);
        if (overlap > 0 && Math.abs(dx) < 0.95 + traffic.halfWidth) {
          lastTraffic = now; trafficNormal = { x: 0, z: Math.sign(dz || -1) };
          pos.z -= (overlap + 0.001) * Math.sign(dz || -1);
          v.x = pos.x; v.z = pos.z;
          if (Math.abs(v.speed) > 0.35) v.speed *= 0.4;
          traffic.s = Math.max(0, traffic.s - overlap * 0.6);
          if (traffic.s > 0) traffic.z -= overlap * 0.6;
        }
      }
      if (after) { // sustained-stuck escape rotation (index r199)
        const pressed = gas && (Math.abs(v.speed) < 0.35 || stuck > 1.5) &&
          (collideHit || now - lastTraffic < 250 ||
           ((opts.grade || 0) > 0.08 && Math.abs(v.speed) < 0.05));
        stuck = pressed ? stuck + dt : 0;
        if (stuck > 1.5) {
          const n = collideHit ? { x: 0, z: -1 } : trafficNormal;
          const esc = collideEscapeSteer(fx, fz, n.x, n.z);
          if (esc) { v.heading += esc * dt * 0.9; heading = v.heading - Math.PI; }
        }
      } else if (gas && Math.abs(v.speed) < 0.35 && (opts.grade || 0) > 0.08) {
        stuck += dt;
      }
      if (ped) {
        const along = (ped.x - pos.x) * fx + (ped.z - pos.z) * fz;
        const side = (ped.x - pos.x) * fz - (ped.z - pos.z) * fx;
        if (pos.z > ped.z && Math.abs(ped.x - pos.x) < 1.3) passedThroughPed = true;
        if (pedBlocksDrive(along, side, 1)) {
          lastPed = now;
          const canAside = ped.kind === 'walker' || after;
          if (canAside && gas && Math.abs(v.speed) < 0.35) {
            pedAside += dt;
            if (pedAside > 1) ped.x += dt * 1.4;
          }
          if (Math.abs(v.speed) > 0.02) {
            v.speed = 0;
            if (after) { v.x = prevX; v.z = prevZ; pos = { x: prevX, z: prevZ }; }
          }
        }
      }
    }
  }
  return { dist: Math.hypot(v.x, v.z), x: v.x, z: v.z, speed: v.speed,
    why: whyTxt, pedX: ped?.x, passedThroughPed };
}

test('r199 clean: gas + gear1 + handbrake off moves a measured distance', () => {
  const r = run({}, true);
  assert.ok(r.dist > 100, `dist ${r.dist.toFixed(1)}m in ${SECONDS}s`);
  assert.ok(r.speed > 20, `speed ${r.speed.toFixed(1)} m/s`);
});

test('r199 wall overlap: before trapped silent-ish, after escapes', () => {
  const wall = { minX: -5, maxX: 5, minZ: 2.0, maxZ: 12 };
  const before = run({ wall }, false), after = run({ wall }, true);
  assert.ok(before.dist < 1 && Math.abs(before.speed) < 0.1,
    `before dist ${before.dist.toFixed(2)} speed ${before.speed.toFixed(3)}`);
  assert.match(before.why, /لازقة/);
  assert.ok(after.dist > 10, `after dist ${after.dist.toFixed(1)}m (escaped along wall)`);
});

test('r199 traffic ahead: before silent trap, after named + escapes', () => {
  const traffic = { x: 0, z: 4.2, halfLen: 2.35, halfWidth: 0.95, s: 0 };
  const before = run({ traffic }, false), after = run({ traffic }, true);
  assert.ok(before.dist < 2.5 && Math.abs(before.speed) < 0.5,
    `before dist ${before.dist.toFixed(2)} speed ${before.speed.toFixed(3)}`);
  assert.equal(before.why, '', 'before: traffic block was silent in driveWhy');
  assert.ok(after.dist > 10, `after dist ${after.dist.toFixed(1)}m`);
  const why = driveBlockReason({ gas: true, gearbox: 'manual', gear: 1,
    fuelLiters: 20, speed: 0, trafficBlocked: true });
  assert.match(why.text, /مرور/);
});

test('r199 ped: before creeps through microbus passenger, after asides', () => {
  const ped = { x: 0, z: 1.8, kind: 'microbus' };
  const before = run({ ped }, false), after = run({ ped }, true);
  assert.equal(before.passedThroughPed, true,
    `before crept through the person (dist ${before.dist.toFixed(1)}m)`);
  assert.equal(after.passedThroughPed, false, 'after never enters the body corridor');
  assert.ok(after.pedX >= 1.3, `passenger asided to x=${after.pedX.toFixed(2)}`);
  assert.ok(after.dist > 50, `after dist ${after.dist.toFixed(1)}m`);
});

test('r199 every remaining gate names itself in driveWhy', () => {
  const base = { gas: true, gearbox: 'manual', gear: 1, fuelLiters: 20, speed: 0 };
  assert.match(driveBlockReason({ ...base, stale: true }).text, /تبويب تاني/);
  assert.match(driveBlockReason({ ...base, paused: true }).text, /استراحة/);
  assert.match(driveBlockReason({ ...base, clutchPulse: true }).text, /لحظي/);
  assert.match(driveBlockReason({ ...base, gradeBlocked: true }).text, /مطب/);
  // stale with gas thrown away must not fall through to the «دوس بنزين» guide
  assert.match(run({ stale: true }, true).why, /تبويب تاني/);
  assert.equal(run({ stale: true }, true).dist, 0);
});

test('r199 bump grade + hot/worn engine: held, and named after stuck', () => {
  const r = run({ grade: 0.15, temp: 120, wear: 1 }, true);
  assert.ok(Math.abs(r.speed) < 0.1 && r.dist < 1,
    `dist ${r.dist.toFixed(2)} speed ${r.speed.toFixed(3)}`);
  assert.match(r.why, /مطب/);
  const healthy = run({ grade: 0.15 }, true);
  assert.ok(healthy.dist > 50, `healthy engine climbs: ${healthy.dist.toFixed(1)}m`);
});

test('r199 auto quality: high at fps4 degrades, explicit/low never', () => {
  let st = { quality: 'high', explicit: false, slowMs: 0, cooldownMs: 0 };
  let frames = 0, changed = null;
  while (!changed && frames < 100) { st = nextAutoQuality(st, FRAME * 1000); frames++; changed = st.changed ? st.quality : null; }
  assert.equal(changed, 'medium');
  assert.ok(frames * FRAME <= 3.5, `high->medium after ${(frames * FRAME).toFixed(1)}s of fps4`);
  let frames2 = 0; changed = null;
  while (!changed && frames2 < 200) { st = nextAutoQuality(st, FRAME * 1000); frames2++; changed = st.changed ? st.quality : null; }
  assert.equal(changed, 'low', 'medium->low after cooldown + sustained slow');
  // explicit in-session choice and mobile-low boot are untouched
  let ex = { quality: 'high', explicit: true, slowMs: 0, cooldownMs: 0 };
  for (let i = 0; i < 200; i++) ex = nextAutoQuality(ex, FRAME * 1000);
  assert.equal(ex.quality, 'high');
  let low = { quality: 'low', explicit: false, slowMs: 0, cooldownMs: 0 };
  for (let i = 0; i < 200; i++) low = nextAutoQuality(low, FRAME * 1000);
  assert.equal(low.quality, 'low');
  // fast frames and a single hitch never degrade
  let fast = { quality: 'high', explicit: false, slowMs: 0, cooldownMs: 0 };
  for (let i = 0; i < 600; i++) fast = nextAutoQuality(fast, 16.7);
  assert.equal(fast.quality, 'high');
  let hitch = nextAutoQuality({ quality: 'high', explicit: false, slowMs: 0, cooldownMs: 0 }, 1000);
  assert.equal(hitch.changed, false);
});

test('r199 playMediaSafely: no empty-source play, AbortError swallowed', async () => {
  let calls = 0, errors = [];
  const empty = { src: '', currentSrc: '', play: async () => { calls++; } };
  assert.equal(await playMediaSafely(empty, e => errors.push(e)), false);
  assert.equal(calls, 0, 'play() never called on empty source');
  const abort = { src: 'x.mp3', play: async () => { const e = new Error('interrupted'); e.name = 'AbortError'; throw e; } };
  assert.equal(await playMediaSafely(abort, e => errors.push(e)), false);
  assert.equal(errors.length, 0, 'AbortError swallowed, not logged as failure');
  const denied = { src: 'x.mp3', play: async () => { const e = new Error('denied'); e.name = 'NotAllowedError'; throw e; } };
  assert.equal(await playMediaSafely(denied, e => errors.push(e)), false);
  assert.equal(errors.length, 1, 'real failure still reported');
  const okEl = { src: '', querySelector: () => ({ src: 'y.mp3' }), play: async () => { calls++; } };
  assert.equal(await playMediaSafely(okEl), true);
  assert.equal(await playMediaSafely(null), false);
  assert.equal(await playMediaSafely(undefined), false);
});

test('r199 numbers (printed for the before/after sheet)', () => {
  const wall = { minX: -5, maxX: 5, minZ: 2.0, maxZ: 12 };
  const traffic = { x: 0, z: 4.2, halfLen: 2.35, halfWidth: 0.95, s: 0 };
  const ped = { x: 0, z: 1.8, kind: 'microbus' };
  const rows = [
    ['clean', run({}, false), run({}, true)],
    ['wall', run({ wall }, false), run({ wall }, true)],
    ['traffic', run({ traffic }, false), run({ traffic }, true)],
    ['ped-microbus', run({ ped }, false), run({ ped }, true)],
    ['stale', run({ stale: true }, false), run({ stale: true }, true)],
    ['grade-hot-worn', run({ grade: 0.15, temp: 120, wear: 1 }, false), run({ grade: 0.15, temp: 120, wear: 1 }, true)],
  ];
  for (const [name, b, a] of rows)
    console.log(`R199 ${name} before dist=${b.dist.toFixed(2)} speed=${b.speed.toFixed(3)} why=${b.why ? 'named' : 'SILENT'} | after dist=${a.dist.toFixed(2)} speed=${a.speed.toFixed(3)} why=${a.why ? 'named' : 'silent'}`);
});

test('r199 index wiring: drive buttons, log fields, style guard', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="driveGearboxBtn"/);
  assert.match(html, /id="driveRadioBtn"/);
  assert.match(html, /driveGearboxBtn'\)\?\.addEventListener\('click', toggleGearbox199\)/);
  assert.match(html, /driveRadioBtn'\)\?\.addEventListener\('click', toggleRadio199\)/);
  assert.match(html, /stale=' \+ m\.stale/);
  assert.match(html, /quality=' \+ m\.quality/);
  assert.match(html, /stale: saveStale, quality: window\.__yaQuality/);
  assert.match(html, /if \(!el\) return; \/\/ r199/);
  assert.match(html, /AbortError, swallowed/);
  assert.match(html, /autoQuality /);
  assert.match(html, /trafficBlocked: Math\.abs\(player\.speed\) < 0\.35 && performance\.now\(\) - lastTrafficBlockAt199/);
});
