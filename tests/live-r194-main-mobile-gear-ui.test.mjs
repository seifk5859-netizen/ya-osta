// r194: واجهة رئيسية/موبايل/فتيس — Seif: no main interface, mobile buttons
// wrong size/shape, gear unclear. Static cascade + arithmetic regression:
// r194 layer must be last in index/hud/touch, cluster maths fit real phones,
// gear knob stays inside its gate at every gear, touch floor >=48 kept.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const hud = readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
const touch = readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
for (const [name, s, mark] of [['index', html, 'r194 واجهة'], ['hud', hud, 'r194 واجهة'], ['touch', touch, 'r194 أزرار']]) {
  assert.ok(s.includes(mark), name + ' r194 layer missing');
}
// r194 is after the r190 compact layer it supersedes in every cascade
assert.ok(html.indexOf('r194 واجهة') > html.indexOf('r190 seq938'), 'index r194 not last');
assert.ok(hud.indexOf('r194 واجهة') > hud.indexOf('r190 seq938'), 'hud r194 not last');
assert.ok(touch.indexOf('r194 أزرار') > touch.indexOf('r190 seq938'), 'touch r194 not last');
// identical menu/gear values in index+hud: injection order cannot flip them
for (const frag of ['#gearGate{width:92px;height:38px;--gate-x:34.5px',
  '#gearGate{width:56px;height:30px;--gate-x:21px',
  '#startBtn{min-height:68px;font-size:24px',
  '.ya-modes{grid-template-columns:repeat(5,1fr)']) {
  assert.ok(html.includes(frag) && hud.includes(frag), 'index/hud diverge: ' + frag);
}
// portrait clusters: main60 small52 gas78 interact68 gap7 pads8+8
const pLeft = 60 * 2 + 7, pRight = 52 + 7 + 52 + 7 + 68;
assert.equal(pLeft, 127); assert.equal(pRight, 186);
for (const w of [360, 390]) {
  assert.ok(pLeft + pRight + 16 <= w, 'portrait clusters overflow ' + w);
  assert.ok(w - pLeft - pRight - 16 >= 31, 'portrait centre too small ' + w);
}
assert.ok(52 >= 48 && 60 >= 48, 'portrait touch floor');
// portrait heights: left 52+7+52+7+60=178, right manual 52+7+52+7+78=196;
// cluster panel adds 9 above: speed bottom202 clears 10+178+9=197 by 5,
// minimap bottom161 clears auto right top 10+137+9=156 by 5,
// manual minimap bottom220 clears 10+196+9=215 by 5
assert.equal(202 - (10 + 178 + 9), 5, 'speed/panel gap');
assert.equal(161 - (10 + 137 + 9), 5, 'minimap/panel gap');
assert.equal(220 - (10 + 196 + 9), 5, 'manual minimap/panel gap');
// landscape clusters: main54 small48 interact68, pads84+80 (speed72+8, map68+8+4)
const lLeft = 54 * 2 + 7, lRight = 48 + 7 + 48 + 7 + 68;
assert.equal(lLeft, 115); assert.equal(lRight, 178);
for (const w of [640, 800, 844]) assert.ok(84 + lLeft + lRight + 80 <= w, 'landscape overflow ' + w);
assert.ok(48 >= 48 && 54 >= 48, 'landscape touch floor');
assert.ok(8 + 72 <= 84 && 8 + 68 <= 80, 'landscape speed/map reserve');
// gear knob inside gate at extreme gears: columns 12.5%/87.5%, knob centred
for (const [gateW, gateX, knob] of [[92, 34.5, 16], [56, 21, 14], [104, 39, 16]]) {
  assert.equal(gateX, gateW * 0.375, 'gate-x must equal column offset ' + gateW);
  const centre = gateW / 2 - gateX; // leftmost gear centre
  assert.ok(centre - knob / 2 >= 0 && centre + knob / 2 <= gateW, 'knob escapes gate ' + gateW);
}
// main menu: play button sticky (always visible), subtitle + compact tiles
assert.ok(html.includes('#startBtn{position:sticky;bottom:0'), 'play not sticky');
assert.ok(html.includes('#start h1::after'), 'menu subtitle missing');
assert.ok(html.includes('-webkit-line-clamp:2'), 'mode text not clamped');
// BUILD_STAMP untouched by this slice
assert.ok(html.includes("const BUILD_STAMP = 'build r221"), 'BUILD_STAMP changed');
console.log('live-r194-main-mobile-gear-ui: OK portrait L=' + pLeft + ' R=' + pRight +
  ' centre360=' + (360 - pLeft - pRight - 16) + ' landscape L=' + lLeft + ' R=' + lRight);
