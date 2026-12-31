// Touch turn-signal buttons: Z/X were keyboard-only, so a phone driver
// could not signal at all. Buttons are EDGE actions (one fire per press,
// no fire on slide-in); the host owns the signal state and mirrors it
// back via setSignal so the button stays lit/blinking until auto-cancel.
// Run: node tests/touch-signal.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTouchInput, reduceTouchEvent, drainActions,
  TOUCH_CONTROLS_CSS } from '../src/ui/touha/touch-controls.mjs';

const ev = (type, pointerId, control) => ({ type, pointerId, control });

// Direct press fires once; a second finger on the same button while the
// first is held must not toggle the signal back off.
{
  const s = createTouchInput();
  assert.equal(s.signal, 0, 'signal mirror starts off');
  reduceTouchEvent(s, ev('down', 1, 'signalLeft'));
  assert.deepEqual(drainActions(s), ['signalLeft']);
  reduceTouchEvent(s, ev('down', 2, 'signalLeft'));
  assert.deepEqual(drainActions(s), [], 'second finger does not re-fire');
  reduceTouchEvent(s, ev('up', 1, 'signalLeft'));
  reduceTouchEvent(s, ev('up', 2, 'signalLeft'));
  reduceTouchEvent(s, ev('down', 3, 'signalLeft'));
  assert.deepEqual(drainActions(s), ['signalLeft'],
    'press after release fires again (host toggles off)');
}

// Sliding onto a signal button from steering must not fire it (same
// rule as camera/interact): only a direct press signals.
{
  const s = createTouchInput();
  reduceTouchEvent(s, ev('down', 1, 'left'));
  reduceTouchEvent(s, ev('slide', 1, 'signalRight'));
  assert.deepEqual(drainActions(s), [], 'slide-in does not signal');
  assert.equal(s.held.left.size, 0, 'slide releases steering');
  reduceTouchEvent(s, ev('up', 1, 'signalRight'));
  assert.deepEqual(drainActions(s), []);
}

// Reset (pause/phone/blur) clears the edge press but keeps the host
// mirror: the exterior signal is still on, so the button must not lie.
{
  const s = createTouchInput();
  s.signal = 1;
  reduceTouchEvent(s, ev('down', 1, 'signalRight'));
  drainActions(s);
  reduceTouchEvent(s, ev('reset', 0, null));
  assert.equal(s.edge.signalRight.size, 0);
  assert.equal(s.signal, 1, 'mirror survives reset, host owns cancel');
}

// Layout: signal row is drive-only, blinks in CSS (no per-frame JS),
// and reduced-motion already disables button animation.
assert.ok(TOUCH_CONTROLS_CSS.includes(
  '#touha-drive:not(.td-signal) .td-signal-row{display:none}'),
  'signal row hidden on foot with its gap');
assert.ok(TOUCH_CONTROLS_CSS.includes('@keyframes td-signal-blink'),
  'active signal button blinks');
assert.ok(TOUCH_CONTROLS_CSS.includes('prefers-reduced-motion'),
  'blink respects reduced motion');

const tc = readFileSync(
  new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
assert.ok(tc.indexOf("['signalLeft'") < tc.indexOf("['left', '◀'"),
  'signal row sits above steering');
assert.ok(tc.includes("setSignal(v)") && tc.includes('state.signal === v'),
  'host mirror API is idempotent');
assert.ok(tc.includes("mode === 'drive' ? 'td-signal' : ''"),
  'root carries drive-only signal class');

const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(idx.includes('function toggleTurnSignal163(side)'),
  'one toggle path for keyboard and touch');
assert.ok(idx.includes("toggleTurnSignal163(e.code === 'KeyZ' ? -1 : 1)"),
  'Z/X use the shared toggle');
assert.ok(idx.includes("a === 'signalLeft') toggleTurnSignal163(-1)")
  && idx.includes("a === 'signalRight') toggleTurnSignal163(1)"),
  'touch actions use the shared toggle');
assert.ok(idx.includes('slice?.touch?.setSignal?.(turnSignal163)'),
  'toggle mirrors state to the touch button');
assert.ok(idx.includes('slice?.touch?.setSignal?.(0)'),
  'auto-cancel turns the touch button off too');
assert.ok(idx.includes('زرّا ⬅/➡ فوق التوجيه للغماز'),
  'controls help mentions touch signal buttons');

console.log('touch-signal: OK (+0 draws, +0 tris, DOM buttons only)');
