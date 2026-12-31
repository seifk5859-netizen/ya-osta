// Regression (review over r156): three loader/passenger defects.
// 1) Cancelling a job while the passenger was walking to the door left
//    his mesh standing idle at the pickup point forever (a ghost with
//    no job: driving to him did nothing), because clearPassenger only
//    hid passengerMesh when the boarding mesh was a different mesh,
//    and the return-walk completion never hid it. Escape-abort (job
//    still alive) must keep him visible waiting; cancel must hide him
//    once he has walked back.
// 2) The loader's fatal-code-error detector missed TDZ errors
//    ("Cannot access 'x' before initialization" — the exact class of
//    the r78 dataReady bug), stack overflows and "is not iterable",
//    so a dead boot sat 45s then blamed the network.
// 3) A throwing first renderer.render() still enabled the start
//    button and showed loader-ready: the shift could start and save
//    progress in an invisible game. Ready requires a drawn frame.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// 1) Cancel-during-boarding ghost.
{
  const start = html.indexOf('function clearPassenger()');
  const end = html.indexOf('function hideFallbackOffer()', start); // r157: newPassenger (auto-accept reveal) removed
  assert.ok(start >= 0 && end > start, 'clearPassenger found');
  const clear = html.slice(start, end);
  assert.match(clear, /rideAnim\.hideAfterReturn = true/,
    'cancelling while boarding marks the mesh to hide after walking back');
  const ret = html.indexOf("rideAnim.stage === 'returnStaging' || rideAnim.stage === 'return'",
    html.indexOf('function updateRideAnim'));
  assert.ok(ret >= 0, 'return-walk branch found');
  const branch = html.slice(ret, ret + 700);
  assert.match(branch, /hideAfterReturn\) mesh\.visible = false/,
    'return completion hides a cancelled passenger instead of idling forever');
}

// 2) Fatal code errors include TDZ / stack / iterable / constructor.
{
  const m = html.match(/function fatalCodeError\(msg\) \{[\s\S]*?\n  \}/);
  assert.ok(m, 'fatalCodeError found');
  const fatal = vm.runInNewContext(m[0] + '; fatalCodeError');
  for (const msg of [
    "Cannot access 'dataReady' before initialization",
    "can't access lexical declaration 'x' before initialization",
    'Maximum call stack size exceeded',
    'RangeError: Maximum call stack size exceeded',
    'x is not iterable',
    'Assignment to constant variable.',
    'y is not a constructor',
    'best is not defined',
    'Cannot read properties of undefined (reading \'x\')',
  ]) assert.equal(fatal(msg), true, 'fatal: ' + msg);
  for (const msg of [
    'Failed to load resource: the server responded with a status of 404',
    'AbortError: The user aborted a request.',
    'NotAllowedError: play() failed because the user didn\'t interact',
    '',
    null,
    undefined,
  ]) assert.equal(fatal(msg), false, 'non-fatal: ' + msg);
}

// 3) Start enables only after a successfully drawn first frame.
assert.match(html, /renderer\.render\(scene, camera\); rendered = true/,
  'render success is recorded');
assert.match(html, /if \(rendered && !animate\.firstFrame\)/,
  'first-frame readiness is gated on a successful render');

// 4) Live r154/r155: stale-tab trap. Merged implementation is the
// heartbeat tab-owner (live-fixes slice), which supersedes the
// interaction-claim design: only a live owner blocks, reload/sole tab
// recovers, explicit start transfers, phone-only writes never latch.
{
  assert.doesNotMatch(html,
    /e\.key === 'touha-phone-v1'\) \{ if \(e\.newValue !== e\.oldValue\) markSaveStale/,
    'phone-only storage change must not latch host stale');
  assert.match(html, /tab-owner\.mjs/, 'heartbeat tab owner wired');
  assert.match(html, /function refreshTabOwnership157\(explicit = false\)/,
    'ownership refresh exists');
  assert.match(html, /setInterval\(\(\) => refreshTabOwnership157\(false\), TAB_OWNER_HEARTBEAT_MS\)/,
    'heartbeat recovers ownership when the other tab closes');
  assert.match(html, /addEventListener\('focus', \(\) => refreshTabOwnership157\(false\)\)/);
  assert.match(html, /addEventListener\('pageshow', \(\) => refreshTabOwnership157\(false\)\)/);
  assert.match(html, /clearSaveStale157\(\); toast\('رجع التحكم للتبويب ده/,
    'recovery clears host+slice stale so cancel/phone/settings work again');
  assert.match(html, /const setSliceStale157 = v => \{ try \{ slice\?\.setHostStale\?\.\(v\); \} catch \{\} \}/,
    'slice TDZ during boot cannot throw from markSaveStale');
}

// 5) Manual->auto switch is immediate and visible: D + engine on.
// Merged implementation routes every explicit choice through
// gearboxTransition (re-selecting auto after a manual stall applies).
assert.match(html, /gearboxTransition\(\{ to: partial\.gearbox/,
  'every explicit gearbox choice transitions, none swallowed');
assert.match(html, /engineStalled = tr157\.engineStalled/,
  'auto transition clears the stall latch');
assert.match(html, /refreshHUD\(\); persist\(\); \/\/ العداد يبقى D/, // r162 gearbox choice persisted immediately
  'gearbox switch refreshes HUD immediately (D, engine on)');

// 6) Offer must be unmissable before any accept: banner stays visible
//    while the phone panel is open (it was hidden, so an offer could
//    be accepted from the panel row without ever seeing the banner),
//    first appearance is click-guarded like a promoted offer, and a
//    toast announces it.
{
  const hud = readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  assert.match(hud, /setHidden\(banner, hudPaused \|\| !\(phone\.offer && !dead\)\)/,
    'offer banner visible even with phone panel open');
  const wire = readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  assert.match(wire, /shownNow !== shownBefore\) \{ hud\?\.guardPromoted\?\.\(shownNow\)/,
    'first offer appearance is click-guarded, not only promotions');
  assert.match(wire, /عرض جديد/,
    'new offer announced by toast, not sound alone');
}

console.log('review-r156 PASS');
