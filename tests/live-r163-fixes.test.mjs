// r163: seatbelt/indicators/modes + r162 live-play gas/loader/tab fixes.
// Run: node tests/live-r163-fixes.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPersonGeometry } from '../src/characters/person.mjs';

const plain = buildPersonGeometry({ detail: 'low' });
const belted = buildPersonGeometry({ detail: 'low', seatbelt: 1 });
assert.equal(belted.triangles - plain.triangles, 84,
  'seatbelt is 5 diagonal segments + lap strap + buckle in the same mesh');
assert.equal(buildPersonGeometry({ detail: 'low', seatbelt: 'yes' }).triangles,
  plain.triangles, 'corrupt seatbelt option adds nothing');

const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
assert.match(idx, /build r178 ·/);
assert.match(sw, /const BUILD = 'r178-/);
assert.ok(idx.includes("makeHero(THREE, { seatbelt: 1 })"),
  'seated hero wears the belt; walking hero is built without it');
assert.ok(idx.includes("e.code === 'KeyZ'") && idx.includes("e.code === 'KeyX'"),
  'Z/X toggle left/right indicators');
assert.ok(idx.includes('turnSignalUntil163 = performance.now() + 12000'),
  'indicator auto-cancels on timeout');
assert.ok(idx.includes('const signal163 = hazard ? 2'),
  'boarding hazard overrides manual indicator without clearing it');
assert.ok(idx.includes('turnSignal: turnSignal163'),
  'diagnostic state exposes the indicator');
assert.ok(idx.includes('مسارات النقل والموتوسيكل ثم تدريب وردياتها'),
  'initial phone modes text includes motorcycle before first render');

const touch = readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
assert.ok(!idx.includes("sessionStorage.setItem('ya-load-peak162'"),
  'previous-session peak must not fake 99% for the whole reload');
assert.ok(idx.includes("sessionStorage.removeItem('ya-load-peak162')"),
  'stale peak key is cleaned');
assert.ok(idx.includes('const compileCap170 = coarsePointer ? 12000 : 6000'),
  'shader warmup bounded async behind loader (r170: 4s cap froze first frame at 95%)');
assert.ok(idx.includes("compileAsync ' + compileResult163") && idx.includes('first rendered frame'),
  'loader log separates compile time from first frame');
assert.ok(idx.includes('keyGas:') && idx.includes('touchGas:') && idx.includes('driveWhy:'),
  'diagnostic state separates keyboard gas, touch gas and stop reason');
assert.ok(idx.includes("logInput163('touch-change") && idx.includes("logInput163('key-down") &&
  idx.includes("clearKeys163('window-blur')"),
  'input transitions and key-clear reasons are logged, not inferred');
assert.ok(idx.includes("if (gamePaused) { for (const k in keys) keys[k] = false;"),
  'leaving pause does not clear a still-held key with no repeat event');
assert.ok(touch.includes("e.pointerType === 'mouse' && e.buttons === 0"),
  'synthetic mouse move with no button cannot slide-release held gas');
assert.ok(touch.includes('geometricAction163(e.clientX, e.clientY)'),
  'HUD overlay stealing elementFromPoint cannot release a geometrically held pedal');
assert.ok(idx.includes("sessionStorage.setItem('ya-autostart163', '1')") &&
  idx.includes("sessionStorage.getItem('ya-autostart163')"),
  'explicit start survives the one ownership reload');
assert.ok(idx.includes("window.__yaDiag?.log('TAB', 'ownership state='"),
  'tab ownership transitions are logged with owner age');

console.log('live-r163-fixes: OK');
