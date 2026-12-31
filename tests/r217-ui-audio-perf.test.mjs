// r217 UI/audio/perf slice: dark instrument cluster + checker money
// panel (geometry unchanged), touch buttons present not washed out,
// horn detune beating / indicator snap / idle hunt on existing
// voices, and a Low budget guard fed by renderer.info.
// Run: node --test tests/r217-ui-audio-perf.test.mjs
// Numbers are code-counter simulation, NOT device FPS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOW_BUDGET, lowBudgetGuard } from '../src/perf/low-budget.mjs';
import { TOUHA_HUD_CSS } from '../src/ui/touha/hud.mjs';
import { TOUCH_CONTROLS_CSS } from '../src/ui/touha/touch-controls.mjs';

const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const audio = readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');

test('low budget guard: 2 over-budget frames in low latch emergency', () => {
  const over = { drawCalls: 123, triangles: 207178, quality: 'low' }; // seq1036 live counts
  let st = lowBudgetGuard({}, over);
  assert.equal(st.changed, false, 'one spike must not latch');
  st = lowBudgetGuard(st, over);
  assert.equal(st.changed, true);
  assert.equal(st.latched, true);
  assert.equal(st.reason, 'draws+tris-over-budget-x2');
  assert.equal(lowBudgetGuard(st, over).changed, false, 'latched once only');
});

test('low budget guard: in-budget resets, non-low untouched, tris-only trips', () => {
  const over = { drawCalls: LOW_BUDGET.drawCalls + 1, triangles: 10, quality: 'low' };
  const ok = { drawCalls: LOW_BUDGET.drawCalls, triangles: LOW_BUDGET.triangles, quality: 'low' };
  let st = lowBudgetGuard({}, over);
  st = lowBudgetGuard(st, ok);
  assert.equal(st.over, 0, 'in-budget frame resets the streak');
  st = lowBudgetGuard(st, over);
  assert.equal(st.changed, false, 'streak restarted, not latched');
  assert.equal(lowBudgetGuard({}, { ...over, quality: 'high' }).changed, false,
    'explicit high is the player choice, guard stays out');
  let t = lowBudgetGuard({}, { drawCalls: 10, triangles: LOW_BUDGET.triangles + 1, quality: 'low' });
  t = lowBudgetGuard(t, { drawCalls: 10, triangles: LOW_BUDGET.triangles + 1, quality: 'low' });
  assert.equal(t.reason, 'tris-over-budget-x2');
  assert.equal(lowBudgetGuard({}, { quality: 'low' }).reason, 'in-budget',
    'missing counts never trip the guard');
});

test('guard is wired in index from renderer.info, emergency caps applied', () => {
  assert.ok(idx.includes('lowBudgetGuard(budgetGuard217'));
  assert.ok(idx.includes('renderer.info.render.calls'));
  assert.ok(idx.includes("window.__yaDiag?.log('PERF', 'lowBudgetGuard"));
});

test('r217 cluster CSS mirrored in index and hud, geometry untouched', () => {
  for (const css of [idx, TOUHA_HUD_CSS]) {
    assert.ok(css.includes('r217 واجهة قيادة'));
    assert.ok(css.includes('#speed{background:radial-gradient(120% 90% at 50% 0%,#1d4258,#07121d 72%)'));
    assert.ok(css.includes('#money{color:#ffd54f'));
    assert.ok(css.includes('#objective{background:linear-gradient(180deg,#0d2b3f,#07121d)'));
  }
  const block = TOUHA_HUD_CSS.slice(TOUHA_HUD_CSS.indexOf('r217 واجهة قيادة'));
  assert.ok(!/(^|[;{])\s*(width|height|top|bottom|left|right|min-width|max-width)\s*:/.test(block),
    'r217 block must not move/resize any HUD element (overlap math stays valid)');
});

test('touch buttons present, captions bigger, sizes unchanged', () => {
  assert.ok(TOUCH_CONTROLS_CSS.includes('#touha-drive button.td-idle{opacity:1;filter:saturate(.85)}'));
  assert.ok(TOUCH_CONTROLS_CSS.includes('#touha-drive button.td-small small{font-size:calc(11.5px*var(--tp-text,1))}'));
  const block = TOUCH_CONTROLS_CSS.slice(TOUCH_CONTROLS_CSS.indexOf('r217 أزرار لمس'));
  assert.ok(!/(^|[;{])\s*(width|height)\s*:/.test(block), 'touch geometry unchanged');
});

test('audio realism on existing voices: horn beating, relay snap, idle hunt', () => {
  assert.ok(audio.includes('detune: -4') && audio.includes('detune: 4'), 'horn pulse beating');
  assert.ok(audio.includes('a.detune.value = -4'), 'held horn beating');
  assert.ok(audio.includes('engine.rough?.frequency.setTargetAtTime(6.5 + rpm * 9'),
    'idle hunt rate follows rpm on the existing rough LFO');
  assert.ok(audio.includes("freq: on181 ? 2600 : 1500, q: 2.2"), 'sharper relay snap, same freqs');
});
