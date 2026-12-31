// Regression: live browser play r154/r155 (parent report).
// 1) Stale-tab guard latched forever after reload / single tab, trapping
//    cancel + phone + settings. 2) Manual stalled in gear 1 and choosing
//    automatic stayed gear 1 + engine off. 3) A restored pickup target
//    appeared already accepted with no accept/decline offer.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { tabOwnership, saveDivergedFromLoaded, TAB_OWNER_TTL_MS } from '../src/ui/touha/tab-owner.mjs';
import { gearboxTransition, driveBlockReason } from '../src/vehicles/drive-assist.mjs';
import { createVehicle, stepVehicle } from '../src/vehicles/driving.mjs';
import { createPhoneState, setOffer, respondOffer, tickOffer, restoredTripDisposition } from '../src/ui/touha/phone-state.mjs';

const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const hud = readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
const wire = readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const now = 1_000_000;

// --- 1) Tab ownership: only a live heartbeat blocks ---
assert.equal(tabOwnership({ selfId: 'me', owner: null, now }).claim, true, 'single tab claims');
assert.equal(tabOwnership({ selfId: 'me', owner: { tabId: 'me', at: now }, now }).state, 'own');
assert.equal(tabOwnership({ selfId: 'me', owner: { tabId: 'old', at: now - TAB_OWNER_TTL_MS - 1 }, now }).claim, true,
  'dead owner heartbeat: reload/single tab recovers ownership');
assert.equal(tabOwnership({ selfId: 'me', owner: { tabId: 'live', at: now - 1000 }, now }).blocked, true,
  'fresh live owner blocks safely');
assert.equal(tabOwnership({ selfId: 'me', owner: { tabId: 'live', at: now - 1000 }, now, explicit: true }).state, 'transfer',
  'explicit start press transfers ownership to the chosen tab');
assert.equal(tabOwnership({ selfId: 'me', owner: { tabId: 'skew', at: now + TAB_OWNER_TTL_MS + 1 }, now }).claim, true,
  'far-future heartbeat is corrupt, not a live owner forever');
assert.equal(saveDivergedFromLoaded({ rev: 3, tabId: 'a' }, { rev: 3, tabId: 'a' }, 'me'), false);
assert.equal(saveDivergedFromLoaded({ rev: 3, tabId: 'a' }, { rev: 4, tabId: 'b' }, 'me'), true,
  'recovery after divergence reloads newest save instead of overwriting it');
assert.equal(saveDivergedFromLoaded({ rev: 3 }, { rev: 9, tabId: 'me' }, 'me'), false, 'own write never diverged');
// Host wiring: heartbeat, release on pagehide (reload reclaim), clear exit.
assert.ok(idx.includes('setInterval(() => refreshTabOwnership157(false), TAB_OWNER_HEARTBEAT_MS)'));
assert.ok(idx.includes('releaseTabOwner157(); }); // reload'));
assert.ok(idx.includes('اقفله وارجع هنا وهتستعيد التحكم لوحدك'));
assert.ok(idx.includes('refreshTabOwnership157(true)'), 'start press is the explicit transfer exit');
assert.ok(!idx.includes("if (e.newValue !== e.oldValue) markSaveStale()"), 'foreign phone write alone no longer latches stale');
assert.ok(sw.includes("'./src/ui/touha/tab-owner.mjs'"), 'tab-owner precached');

// --- 2) Gearbox: auto actually engages D + engine, manual steps named ---
const toAuto = gearboxTransition({ to: 'auto', speed: 0.28, vehicleGear: 1, fuelLiters: 20 });
assert.equal(toAuto.displayGear, 'D', 'choosing auto displays D, not gear 1');
assert.equal(toAuto.engineStalled, false, 'auto clears manual stall latch');
assert.equal(toAuto.engineOn, true, 'auto engine idles when fuel present');
assert.match(toAuto.toast, /أوتوماتيك D/);
assert.equal(gearboxTransition({ to: 'auto', speed: -1, fuelLiters: 20 }).displayGear, 'R');
assert.equal(gearboxTransition({ to: 'auto', fuelLiters: 0 }).engineOn, false);
assert.match(gearboxTransition({ to: 'auto', fuelLiters: 0 }).toast, /البنزين خلص/);
const toManual = gearboxTransition({ to: 'manual', speed: 0, fuelLiters: 20 });
assert.equal(toManual.displayGear, 'N');
assert.equal(toManual.engineStalled, false, 'manual switch itself never stalls');
assert.match(toManual.toast, /دوس \+ أو E عشان تجيب الأول/);
assert.equal(gearboxTransition({ to: 'manual', speed: 8, vehicleGear: 2, fuelLiters: 20 }).manualGear, 2);
// Auto + latched stall from manual: no blocker text, car moves on gas.
assert.equal(driveBlockReason({ gas: true, handbrake: false, fuelLiters: 20, stalled: true, gearbox: 'auto', gear: 1, energy: 80, speed: 0 }), null);
assert.match(driveBlockReason({ gas: false, handbrake: false, fuelLiters: 20, stalled: true, gearbox: 'manual', gear: 1, energy: 80, speed: 0 }).text,
  /مبطّلة.*دوس بنزين/, 'manual stall always named with crank step');
{ const TAXI = { body: { wheelbase_m: 2.7 }, physics: { brake_mps2: 7.5, grip: 0.85, mass_kg: 1250, power_hp: 110, tank_liters: 45, top_speed_kmh: 160 } };
  const v = createVehicle(TAXI, { power_factor: 1 }, { x: 0, z: 0, heading: 0, fuelLiters: 20 });
  for (let i = 0; i < 180; i++) stepVehicle(v, { throttle: 1, steer: 0 }, 1 / 60);
  assert.ok(Math.abs(v.speed) * 3.6 > 10, `auto D + gas moves, got ${v.speed * 3.6} km/h`);
  assert.ok(v.rpm >= 900, 'engine rpm alive in auto'); }
// Explicit gearbox selection is never swallowed as "no change".
assert.ok(wire.includes("beforeS2[k] !== playerSettings[k] || k === 'gearbox'"));
assert.ok(idx.includes('gearboxTransition({ to: partial.gearbox'));
assert.ok(idx.includes("if (gearboxMode !== 'manual') { engineStalled = false;"));

// --- 3) Offer before any accept: restored pickup, reject, expiry ---
assert.equal(restoredTripDisposition('pickup'), 'offer', 'restored pickup must be offered, not auto-accepted');
assert.equal(restoredTripDisposition('offer'), 'offer');
assert.equal(restoredTripDisposition('dropoff'), 'active', 'passenger already aboard stays active');
assert.ok(idx.includes("restoredTripDisposition(restoredTrip.phase) === 'offer'"));
assert.ok(!idx.includes('newPassenger'), 'no auto-accept fallback passenger anywhere');
assert.ok(idx.includes('id="fallbackAccept"') && idx.includes('id="fallbackDecline"'),
  'fallback offer has real accept/decline buttons');
assert.ok(idx.includes("respondFallbackOffer(e.code === 'KeyY')"), 'fallback Y/N wired');
assert.ok(hud.includes('setHidden(banner, hudPaused || !(phone.offer && !dead));'),
  'offer banner visible even with phone open on another app');
{ // Decline is real: offer gone, no active job, next offer can arrive.
  const s = createPhoneState({ battery: 0.8 });
  assert.ok(setOffer(s, { id: 'p1', kind: 'job', text: 'أم كريم عايز يروح السوق', fare: 60, expiresIn: 30 }).ok);
  const r = respondOffer(s, false, 'p1', 'job');
  assert.equal(r.ok, true); assert.equal(r.accepted, false);
  assert.equal(s.offer, null); assert.equal(s.activeJob, null, 'decline creates no job');
  assert.ok(setOffer(s, { id: 'p2', kind: 'job', text: 'راكب تاني', fare: 50, expiresIn: 30 }).ok, 'next offer after decline');
  const t = tickOffer(s, 31);
  assert.equal(t.expired.id, 'p2', 'offer expires at its deadline, never auto-accepts');
  assert.equal(s.activeJob, null);
}
{ // Accept only after the offer exists.
  const s = createPhoneState({ battery: 0.8 });
  setOffer(s, { id: 'p3', kind: 'job', text: 'أم كريم', fare: 60, expiresIn: 30 });
  assert.equal(s.activeJob, null, 'no job before explicit accept');
  assert.equal(respondOffer(s, true, 'p3', 'job').accepted, true);
  assert.equal(s.activeJob.id, 'p3');
}
console.log('live-r157-fixes: OK');

// r158 seq789: holding gas/forward with mouse must survive pointermove buttons=0
assert.ok(!readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8').includes("if (!e.buttons)"), 'pointermove without buttons must not release a held pedal/forward button');
