// r175 — live r170/r171: gas mouse 5.3/10.3 s and W speed 0, passenger
// distance 137 fixed; reverse 4.3 s no movement, gear stayed D; handbrake
// appeared pressed again; another tab kept stealing/reloading and losing
// offers; HUD day 2 then 1; walking forward 4.1 s distance 2 fixed;
// log FPS 3 avg 2 min 1 frame 384 worst 3076, AudioContext/play/object
// errors. Roots fixed here, not patched over:
//  1) host clamped sim dt to 0.05 s: at 3 FPS the world ran at 15% of
//     real time (gas 10.3 s = 3.3 m, walk 4.1 s = 0.59 m). planSimSteps
//     simulates real time capped at 0.25 s in <=1/30 s chunks.
//  2) sliding a held pedal onto the handbrake/run latch row stole the
//     pedal and lit a momentary handbrake that could stick if pointerup
//     was lost; latch buttons now toggle on direct press only, and the
//     latch is released (announced) at shift start.
//  3) tab-owner TTL 6 s < background heartbeat throttling (~1/min): a
//     backgrounded owner looked dead, the other tab auto-claimed, saw a
//     diverged save and reloaded, ping-ponging. TTL 90 s and no
//     non-explicit claim/reload on a diverged save; offers persist the
//     moment they are shown so an explicit take-over cannot lose one.
//  4) totalHours merges monotonic-max across tabs: day never goes back.
//  5) AudioContext is never constructed before a real user gesture,
//     and diag logs objects by content, never [object Object].
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createVehicle, stepVehicle } from '../src/vehicles/driving.mjs';
import { SPAWN, planSimSteps, driveBlockReason } from '../src/vehicles/drive-assist.mjs';
import { createHeroState, stepHero } from '../src/ui/touha/movement.mjs';
import { createTouchInput, reduceTouchEvent, deriveDriveInput, deriveHeroInput }
  from '../src/ui/touha/touch-controls.mjs';
import { TAB_OWNER_TTL_MS, tabOwnership, monotonicTotalHours }
  from '../src/ui/touha/tab-owner.mjs';
import { createAudioEngine } from '../src/ui/touha/audio-engine.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const SPEC = { body: { wheelbase_m: 2.7 }, physics: { brake_mps2: 7.5, grip: .85,
  mass_kg: 1250, power_hp: 110, tank_liters: 45, top_speed_kmh: 160 } };
const FPS3 = 1 / 3; // Seif's live log: FPS 3

// --- 1) sim clock: real time, capped hitch, tuned chunk size ---
assert.deepEqual(planSimSteps(1 / 60).steps, 1, '60 FPS = one chunk, unchanged feel');
const p3 = planSimSteps(FPS3);
assert.equal(p3.total, 0.25, '3 FPS frame simulates 0.25 s, not 0.05 s');
assert.ok(p3.stepDt <= 1 / 30 + 1e-9, 'chunks stay at tuned step size');
assert.equal(planSimSteps(3).total, 0.25, '3 s hitch capped, no teleport');
assert.equal(planSimSteps(NaN).total, 0, 'corrupt dt simulates nothing');
assert.ok(html.includes('planSimSteps(rawDt, 0.5, simChunk222)'), 'host uses the sim plan, r214 cap 0.5 s, r222 quality chunk');
assert.ok(!html.includes('Math.min(rawDt, .05)'), 'old 0.05 clamp gone');

// --- driving/walking from spawn at 3 FPS actually move metres ---
function drive(input, seconds) {
  const v = createVehicle(SPEC, {}, { x: SPAWN.x, z: SPAWN.z,
    heading: SPAWN.heading + Math.PI, fuelLiters: 36 });
  const x0 = v.x, z0 = v.z;
  for (let i = 0, n = Math.round(seconds / FPS3); i < n; i++) {
    const p = planSimSteps(FPS3);
    for (let s = 0; s < p.steps; s++) stepVehicle(v, input, p.stepDt);
  }
  return { speed: v.speed, dist: Math.hypot(v.x - x0, v.z - z0) };
}
const gas = drive({ throttle: 1 }, 10.3);
assert.ok(gas.dist > 40 && gas.speed > 10,
  `gas 10.3 s @3FPS from spawn moves metres (dist=${gas.dist.toFixed(1)} speed=${gas.speed.toFixed(1)})`);
const rev = drive({ reverse: 1 }, 4.3);
assert.ok(rev.dist > 4 && rev.speed < -2,
  `reverse 4.3 s @3FPS moves back metres (dist=${rev.dist.toFixed(1)} speed=${rev.speed.toFixed(1)})`);
{
  const h = createHeroState(); h.x = SPAWN.x + 1.6; h.z = SPAWN.z; h.heading = Math.PI;
  const x0 = h.x, z0 = h.z;
  for (let i = 0, n = Math.round(4.1 / FPS3); i < n; i++)
    stepHero(h, { x: 0, z: -1, run: false }, planSimSteps(FPS3).total, [], []);
  const dist = Math.hypot(h.x - x0, h.z - z0);
  assert.ok(dist > 3, `walk forward 4.1 s @3FPS moves metres (dist=${dist.toFixed(1)})`);
}

// --- 2) handbrake: slide cannot steal/kill, direct toggle still works ---
{
  const st = createTouchInput();
  reduceTouchEvent(st, { type: 'down', control: 'gas', pointerId: 1 });
  reduceTouchEvent(st, { type: 'slide', control: 'handbrake', pointerId: 1 });
  const inp = deriveDriveInput(st);
  assert.equal(inp.gas, true, 'mouse slide gas->handbrake row keeps gas held');
  assert.equal(inp.handbrake, false, 'slide never lights handbrake');
  reduceTouchEvent(st, { type: 'slide', control: 'run', pointerId: 1 });
  assert.equal(deriveDriveInput(st).gas, true, 'slide to run row also keeps pedal');
  assert.equal(deriveHeroInput(st, 0).run, false, 'no ghost run from slide');
}
{
  const st = createTouchInput();
  reduceTouchEvent(st, { type: 'down', control: 'handbrake', pointerId: 2 });
  reduceTouchEvent(st, { type: 'up', control: 'handbrake', pointerId: 2 });
  assert.equal(deriveDriveInput(st).handbrake, true, 'direct press toggles latch on (seq227)');
  reduceTouchEvent(st, { type: 'down', control: 'handbrake', pointerId: 2 });
  reduceTouchEvent(st, { type: 'up', control: 'handbrake', pointerId: 2 });
  assert.equal(deriveDriveInput(st).handbrake, false, 'second direct press releases');
}
assert.ok(html.includes('setHandbrakeLatch?.(false)'),
  'shift start releases a latched handbrake');
assert.ok(html.includes('فرامل اليد كانت شغالة وفكيناها'),
  'release at shift start is announced, not silent');
assert.ok(!html.includes('reverseIntent170 = brake && !gas && !hand'),
  'reverse intent shows R even with handbrake on (gear no longer lies D)');
assert.match(driveBlockReason({ gas: true, handbrake: true, fuelLiters: 20,
  speed: 0, gearbox: 'auto', gear: 1 }).text, /فرامل اليد/,
  'handbrake blocker still named while gas held');

// --- 3) tab ownership: background owner is not dead, no silent reload ---
assert.ok(TAB_OWNER_TTL_MS >= 75000,
  'TTL outlives ~1/min background heartbeat throttling');
const now = Date.now();
assert.equal(tabOwnership({ selfId: 'me', owner: { tabId: 'bg', at: now - 30000 }, now }).blocked,
  true, 'owner backgrounded 30 s (throttled heartbeat) still owns');
assert.ok(html.includes('if (diverged157 && !explicit) { markSaveStale(); return false; }'),
  'non-explicit diverged recovery never claims or reloads');
assert.ok(html.includes("sessionStorage.setItem('ya-autostart163', '1')"),
  'explicit take-over still reloads once and auto-starts');
assert.ok((html.match(/offerCandidate\.offered = true; offerAge = 0; persist\(\);/g) || []).length >= 2,
  'offer persists the moment it is shown (both offer paths)');

// --- 4) day never goes backwards ---
assert.equal(monotonicTotalHours(30, 8), 30, 'stale tab clock cannot rewind day 2 -> 1');
assert.equal(monotonicTotalHours(8, 30), 30, 'newer tab clock adopted');
assert.ok(html.includes('monotonicTotalHours(snum(game.totalHours'),
  'host merges totalHours monotonic-max');
assert.ok(html.includes('يوم ${Math.floor(snum(game.totalHours'),
  'HUD clock shows the stable day');

// --- 5) audio: no AudioContext before a gesture, no [object Object] ---
{
  let constructed = 0;
  const prevAC = globalThis.AudioContext;
  const prevNav = globalThis.navigator;
  globalThis.AudioContext = class { constructor() { constructed++; this.state = 'suspended'; } };
  Object.defineProperty(globalThis, 'navigator', { configurable: true,
    value: { userActivation: { hasBeenActive: false, isActive: false } } });
  try {
    const eng = createAudioEngine({});
    assert.equal(eng.unlock(), false, 'unlock before gesture refuses silently');
    assert.equal(constructed, 0, 'AudioContext not constructed before gesture');
  } finally {
    if (prevAC === undefined) delete globalThis.AudioContext; else globalThis.AudioContext = prevAC;
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
  }
}
assert.ok(html.includes('JSON.stringify(a)'), 'diag logs objects by content');
assert.ok(!html.includes("console.warn('[integration] slice warnings', slice.ok"),
  'slice warnings no longer log raw objects');

console.log('live-r175-move-tab-audio: OK');
