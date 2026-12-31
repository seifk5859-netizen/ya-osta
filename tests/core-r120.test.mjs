// Core slice: r120 playtest + r128/r134 live evidence regressions.
// Spawn on median, engine off / speed 0 with no reason, offer Y/N,
// hero phone battery, Arabic tofu, cabin, start-on-foot trap, exit
// camera, flipping objective, minimap over touch buttons.
// Pure logic + host-wiring pins (index.html is not executed here).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { SPAWN, driveBlockReason, findSafeSpot, obbOverlaps, obbOnAsphalt,
  pickNavNeed } from '../src/vehicles/drive-assist.mjs';
import { planMedian } from '../src/roads/median.mjs';
import { createPhoneState, drainBattery, chargeBattery, setOffer,
  respondOffer, BATTERY_DRAIN_OPEN, BATTERY_DRAIN_CLOSED,
  BATTERY_CHARGE } from '../src/ui/touha/phone-state.mjs';

const root = new URL('..', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const index = read('index.html');

test('spawn: default taxi fully clear of the median, on asphalt', () => {
  const centers = [-180, -120, -60, 0, 60, 120, 180];
  const median = planMedian(centers);
  const colliders = median.segments.map(s =>
    ({ minX: s.minX, maxX: s.maxX, minZ: s.minZ, maxZ: s.maxZ, kind: 'median' }));
  assert.equal(obbOverlaps(SPAWN.x, SPAWN.z, SPAWN.heading, colliders), false);
  assert.equal(obbOnAsphalt(SPAWN.x, SPAWN.z, SPAWN.heading, centers, 7), true);
  // Flank clearance to the median face beats a bus-width squeeze.
  assert.ok(Math.abs(SPAWN.x) - 0.95 - 1.2 >= 1.3, 'median face clearance');
  // A restore half over the median relocates beside it, never onto it.
  const safe = findSafeSpot(0, 30, Math.PI, colliders, null,
    { roadCenters: centers, roadHalf: 7, fallback: { ...SPAWN } });
  assert.equal(safe.moved, true);
  assert.equal(obbOverlaps(safe.x, safe.z, Math.PI, colliders), false);
  // Host uses the single SPAWN source for default + fallback.
  assert.match(index, /fallback: \{ \.\.\.SPAWN \}/);
  assert.match(index, /: \{ \.\.\.SPAWN \}; \}\)\(\);/);
});

test('engine: every speed-0 dead state names its reason before gas', () => {
  const base = { gas: false, handbrake: false, fuelLiters: 36,
    gearbox: 'auto', gear: 1, energy: 80, speed: 0 };
  assert.equal(driveBlockReason(base), null, 'healthy auto is silent');
  // r128: auto D + empty tank never stalls, so it used to say nothing.
  assert.match(driveBlockReason({ ...base, fuelLiters: 0 }).text, /البنزين خلص والمحرك مطفي/);
  // Latched handbrake at standstill speaks; rolling handbrake does not nag.
  assert.match(driveBlockReason({ ...base, handbrake: true }).text, /فرامل اليد/);
  assert.equal(driveBlockReason({ ...base, handbrake: true, speed: 3 }), null);
  // Stalled + handbrake names both steps, in order.
  const both = driveBlockReason({ ...base, gearbox: 'manual', stalled: true, handbrake: true });
  assert.match(both.text, /مبطّلة وفرامل اليد/);
  assert.match(both.text, /فك فرامل اليد/);
  // Stuck hint must not contradict crank-on-gas / sequential shifting.
  assert.doesNotMatch(index, /دوس دبرياش وبنزين عشان تدور/);
  assert.doesNotMatch(index, /امسك دبرياش وحط الأول/);
});

test('offer: accept and decline resolve; buttons visible in any app', () => {
  for (const accept of [true, false]) {
    const phone = createPhoneState({ battery: 0.8 });
    const offered = setOffer(phone, { id: 'o1', kind: 'job',
      text: 'راكب عايز يروح السوق', fare: 60, expiresIn: 30 });
    assert.equal(offered.ok, true);
    const r = respondOffer(phone, accept);
    assert.equal(r.ok, true);
    assert.equal(r.accepted, accept);
    assert.equal(phone.offer, null);
  }
  const hud = read('src/ui/touha/hud.mjs');
  assert.match(hud, /setHidden\(offerRow, !phone\.offer \|\| dead\)/,
    'accept/decline row shows whenever an offer is pending, any app');
  assert.match(hud, /e\.code === 'KeyY' \|\| e\.code === 'KeyN'/);
  assert.match(hud, /\(Y قبول \/ N رفض\)/, 'banner teaches the keys');
});

test('battery: slow drain, fast car charge, latch still revives', () => {
  assert.ok(BATTERY_DRAIN_OPEN * 60 * 100 <= 0.75, 'open <=0.75%/min');
  assert.ok(BATTERY_DRAIN_CLOSED * 60 * 100 <= 0.15, 'closed <=0.15%/min');
  const phone = createPhoneState({ battery: 0.82 });
  drainBattery(phone, 3600, true); // one hour, panel open
  assert.ok(phone.battery > 0.35, `after 1h open: ${phone.battery}`);
  const closed = createPhoneState({ battery: 0.82 });
  drainBattery(closed, 3600, false);
  assert.ok(closed.battery > 0.74, `after 1h closed: ${closed.battery}`);
  const dead = createPhoneState({ battery: 0.05 });
  assert.equal(dead.dead, true);
  chargeBattery(dead, 90); // the announced car charge
  assert.ok(Math.abs(dead.battery - (0.05 + 90 * BATTERY_CHARGE)) < 1e-9);
  assert.equal(dead.dead, false, 'charge revives past the 5% latch');
  // wire must use the shared constants, not drifted literals.
  const wire = read('src/ui/touha/wire.mjs');
  assert.match(wire, /BATTERY_DRAIN_OPEN/);
  assert.doesNotMatch(wire, /0\.00035|0\.00005/);
});

test('start: inside the taxi, dead phone charged, charge beside taxi', () => {
  assert.doesNotMatch(index, /if \(save\.heroMode === 'foot' && slice\?\.heroCtl\)/,
    'saved on-foot state must not reopen the shift on foot');
  assert.match(index, /heroMode = 'drive'; heroMesh\.visible = false;\n  \/\* موبايل ميت عند البدء/);
  assert.match(index, /slice\?\.charge\?\.\(90\)/);
  assert.match(index, /Math\.hypot\(heroPos\(\)\.x - player\.pos\.x, heroPos\(\)\.z - player\.pos\.z\) <= 5/,
    'charging works standing at the taxi door, not only seated');
});

test('exit camera: no cabin cam on foot, no lerp across the street', () => {
  assert.match(index, /if \(camMode === 3\) camMode = 0; camSnap = true;/);
  assert.match(index, /if \(camSnap \|\| camBack < back - \.01/);
});

test('objective: hysteresis stops threshold flip-flop', () => {
  assert.equal(pickNavNeed(null, { fuelPct: 80, energy: 80, damage: 0 }), 'prep');
  assert.equal(pickNavNeed('prep', { fuelPct: 15, energy: 80, damage: 0 }), 'fuel');
  assert.equal(pickNavNeed('fuel', { fuelPct: 18, energy: 10, damage: 9 }), 'fuel',
    'fuel stays until clearly refuelled, even if hungry/damaged');
  assert.equal(pickNavNeed('fuel', { fuelPct: 30, energy: 10, damage: 0 }), 'food');
  assert.equal(pickNavNeed('food', { fuelPct: 80, energy: 32, damage: 9 }), 'food',
    'food stays until eaten, damage does not steal the objective');
  assert.equal(pickNavNeed('food', { fuelPct: 80, energy: 60, damage: 9 }), 'mechanic');
  assert.equal(pickNavNeed('mechanic', { fuelPct: 80, energy: 60, damage: 0 }), 'prep');
  assert.match(index, /chooseGoal\(\{ started: game\.started/);
});

test('cabin: hands on the wheel, head out of the eye line', () => {
  assert.match(index, /seatedHero\.visible = game\.started && heroMode === 'drive';/);
  assert.match(index, /headBone\.scale\.setScalar\(hs\)/);
  assert.match(index, /setCabinView\?\.\(game\.started && heroMode === 'drive' && camMode === 3\)/);
});

test('arabic tofu: embedded subset font wired into DOM and canvas', () => {
  for (const w of ['Regular', 'Bold']) {
    const size = statSync(new URL(`assets/fonts/noto-ar-${w}.woff2`, root)).size;
    assert.ok(size > 20000 && size < 120000, `${w} subset ${size}B`);
  }
  assert.match(index, /@font-face\{font-family:"YaOsta Arabic"/);
  assert.match(index, /rel="preload" href="assets\/fonts\/noto-ar-Bold\.woff2"/);
  assert.match(index, /document\.fonts\.load\('700 84px "YaOsta Arabic"'\)/,
    'canvas signs wait (capped) for the embedded font');
  const city = read('src/city/city.mjs');
  assert.doesNotMatch(city, /g\.font = 'bold \d+px system-ui';/,
    'no bare system-ui canvas signs left');
  assert.match(read('CREDITS.md'), /SIL Open Font License/);
});

test('minimap: lifted above the touch cluster on coarse pointers', () => {
  assert.match(index,
    /@media \(pointer:coarse\) and \(min-height:421px\)\{#minimap\{bottom:calc\(196px/);
});
