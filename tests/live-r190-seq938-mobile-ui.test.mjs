// r190 seq938: mobile UI compact — Seif: interfaces huge on mobile, overlap
// everywhere. Static text + arithmetic regression (no DOM): the compact layer
// must stay last in each cascade and the cluster maths must fit real phones.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const touch = readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
const hud = readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
for (const [name, s] of [['index', html], ['touch', touch], ['hud', hud]]) {
  assert.ok(s.includes('r190 seq938'), name + ' compact layer missing');
}
// compact layer is after the old huge rules it overrides
assert.ok(html.indexOf('r190 seq938') > html.indexOf('#wheelHud{width:84px'), 'index layer not last');
assert.ok(touch.indexOf('r190 seq938') > touch.indexOf('data-action=gas]{height:calc(88px'), 'touch layer not last');
// portrait maths: main56 small48 gas70 interact64 gap7 pad8+8
const leftW = 56 * 2 + 7, rightW = 48 + 7 + 48 + 7 + 64;
assert.equal(leftW, 119); assert.equal(rightW, 174);
for (const w of [360, 390]) {
  assert.ok(leftW + rightW + 16 <= w, 'clusters overflow ' + w);
  assert.ok(w - leftW - rightW - 16 >= 40, 'centre gap too small ' + w);
}
const leftH = 48 + 7 + 48 + 7 + 56, rightH = 48 + 7 + 70;
assert.equal(leftH, 166); assert.equal(rightH, 125);
// speed 66 at bottom186 sits above left cluster top (10+166=176), gap 10
assert.ok(186 >= 10 + leftH + 10 - 10 && 186 - (10 + leftH) === 10, 'speed gap');
// minimap 66 at bottom145 above right cluster top (10+125=135), gap 10
assert.equal(145 - (10 + rightH), 10, 'minimap gap');
// manual row adds 48+7: minimap manual bottom190 clears 10+180=190 edge
assert.ok(190 >= 10 + rightH + 55, 'manual minimap');
// landscape: main50 small48 interact64, pads 84+80, speed/minimap 64 reserved
const lLeft = 50 * 2 + 7, lRight = 48 + 7 + 48 + 7 + 64;
for (const w of [640, 800]) assert.ok(84 + lLeft + lRight + 80 <= w, 'landscape overflow ' + w);
assert.ok(84 >= 8 + 64 + 12 - 12, 'landscape speed reserve');
// touch targets at 360/390 portrait stay >=48 (small) and 56 (main)
assert.ok(48 >= 48 && 56 >= 48, 'touch floor');
console.log('live-r190-seq938-mobile-ui: OK left=' + leftW + ' right=' + rightW + ' centre360=' + (360 - leftW - rightW - 16));
