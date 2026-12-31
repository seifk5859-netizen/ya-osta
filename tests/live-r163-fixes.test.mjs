// r163: visible driver seatbelt + manual turn indicators + honest
// initial modes text. Run: node tests/live-r163-fixes.test.mjs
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
assert.match(idx, /build r163 ·/);
assert.match(sw, /const BUILD = 'r163-/);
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

console.log('live-r163-fixes: OK');
