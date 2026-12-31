// r167 live-play slice over r166: mouse gas hold dead (touchGas=false
// for 8.3s), losing tab left a blue/brown void, loader regressed and
// jumped 85->100 over a silent compile/first-frame freeze.
// Run: node tests/live-r167-input-tab-loader.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTouchInput, reduceTouchEvent, deriveDriveInput,
  mountTouchControls } from '../src/ui/touha/touch-controls.mjs';

// Core hold/release semantics the DOM layer must preserve.
{
  const s = createTouchInput();
  reduceTouchEvent(s, { type: 'down', pointerId: 1, control: 'gas' });
  assert.equal(deriveDriveInput(s).gas, true, 'held gas derives gas=true');
  reduceTouchEvent(s, { type: 'lostcapture', pointerId: 1, control: 'gas' });
  assert.equal(deriveDriveInput(s).gas, false, 'lostcapture releases in core');
  reduceTouchEvent(s, { type: 'down', pointerId: 2, control: 'left' });
  reduceTouchEvent(s, { type: 'blur', pointerId: 0, control: null });
  assert.equal(deriveDriveInput(s).left, false, 'blur releases steering');
}

// Minimal fake DOM: enough for mountTouchControls.
class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase(); this.children = [];
    this.dataset = {}; this.style = { setProperty() {}, removeProperty() {} };
    this.className = ''; this.id = ''; this.hidden = false;
    this.textContent = ''; this.listeners = {}; this.rect = null;
    this.captured = [];
  }
  appendChild(c) { this.children.push(c); c.parent = this; return c; }
  addEventListener(t, f) { (this.listeners[t] ??= []).push(f); }
  removeEventListener(t, f) {
    this.listeners[t] = (this.listeners[t] || []).filter(x => x !== f);
  }
  setAttribute(k, v) { this['attr_' + k] = v; }
  getBoundingClientRect() { return this.rect; }
  setPointerCapture(pid) { this.captured.push(pid); }
  blur() {}
  remove() {}
  closest() { return null; }
  contains(other) {
    return other === this || this.children.some(c => c.contains?.(other));
  }
  fire(type, ev) { for (const f of this.listeners[type] || []) f(ev); }
}
const doc = {
  body: new El('body'), head: new El('head'),
  documentElement: new El('html'), hidden: false, listeners: {},
  createElement: t => new El(t),
  createTextNode: t => ({ textContent: t }),
  getElementById: () => null,
  elementFromPoint: () => ({ dataset: { action: 'phoneApp' }, closest: () => null }),
  addEventListener(t, f) { (this.listeners[t] ??= []).push(f); },
  removeEventListener(t, f) {
    this.listeners[t] = (this.listeners[t] || []).filter(x => x !== f);
  },
};
const inputs = [];
const touch = mountTouchControls({
  doc, onInput: i => inputs.push({ ...i }), onLook: () => {},
});
assert.equal(touch.ok, true, 'touch controls mount on fake DOM');
const root = doc.body.children.find(c => c.id === 'touha-drive');
assert.ok(root, 'drive cluster mounted');
const findBtn = kind => {
  let found = null;
  const walk = el => { for (const c of el.children || []) {
    if (c.dataset?.action === kind) found = c; walk(c); } };
  walk(root); return found;
};
const gas = findBtn('gas'), brake = findBtn('brake'), left = findBtn('left');
gas.rect = { left: 100, right: 164, top: 500, bottom: 564 };
brake.rect = { left: 20, right: 84, top: 500, bottom: 564 };
left.rect = { left: 20, right: 84, top: 420, bottom: 484 };
const docDown = ev => { for (const f of doc.listeners.pointerdown || []) f(ev); };
const mouseEv = (x, y, extra = {}) => ({ button: 0, buttons: 1, pointerId: 7,
  pointerType: 'mouse', clientX: x, clientY: y,
  target: { tagName: 'CANVAS' }, preventDefault() {}, stopPropagation() {},
  ...extra });

// Mouse press stolen by a passive layer (canvas/look) over the gas
// button must still hold gas: this is the r166 8.3s dead hold.
docDown(mouseEv(130, 530));
assert.equal(touch.input().gas, true,
  'geometric mouse down on gas holds touchGas');
assert.equal(inputs.at(-1).gas, true, 'host onInput sees gas=true');
assert.deepEqual(gas.captured, [7], 'gas button captures the mouse pointer');

// Capture loss while the mouse is still down must not release gas.
gas.fire('lostpointercapture', mouseEv(130, 530));
assert.equal(touch.input().gas, true,
  'lostpointercapture with buttons=1 keeps held gas');

// Move over an overlay with a foreign data-action: geometrically still
// on gas, so the hold survives (elementFromPoint steal).
gas.fire('pointermove', mouseEv(132, 532));
assert.equal(touch.input().gas, true,
  'overlay elementFromPoint cannot slide-release held gas');

// Clean release on pointerup.
gas.fire('pointerup', mouseEv(130, 530, { button: 0, buttons: 0 }));
assert.equal(touch.input().gas, false, 'pointerup releases gas');

// Brake via look layer target, then pause (setEnabled false) releases.
const lookEl = doc.body.children.find(c => c.id === 'touha-look');
docDown(mouseEv(50, 530, { target: lookEl, pointerId: 8 }));
assert.equal(touch.input().brake, true, 'geometric mouse down holds brake');
touch.setEnabled(false);
assert.equal(touch.input().brake, false, 'pause/disable releases held brake');
touch.setEnabled(true);

// Inert cluster (pause/pre-start) is respected: no resurrection.
root.inert = true;
docDown(mouseEv(130, 530, { pointerId: 9 }));
assert.equal(touch.input().gas, false, 'inert cluster ignores geometric down');
root.inert = false;

// Steering (forward/left on foot shares these buttons) holds too.
docDown(mouseEv(50, 450, { pointerId: 10 }));
assert.equal(touch.input().left, true, 'geometric mouse down holds steering');
left.fire('pointercancel', mouseEv(50, 450, { pointerId: 10, buttons: 0 }));
assert.equal(touch.input().left, false, 'pointercancel releases steering');
touch.destroy();

// Source-level regression guards (repo test style).
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tc = readFileSync(
  new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
assert.ok(tc.includes('onDocPointerDown167') &&
  tc.includes("btnHandlers[kind]?.('down')(e)"),
  'geometric pointerdown fallback uses the real button handler');
assert.ok(tc.includes("type === 'lostcapture' && (e.buttons ?? 0) > 0"),
  'lostcapture while pressed cannot release a pedal');
assert.ok(tc.includes("addEventListener?.('lostpointercapture', onPointerEnd)"),
  'global lostpointercapture releases a lost pointerup');
assert.ok(idx.includes("box.id = 'yaStaleTab'") &&
  idx.includes('انقل اللعب للتبويب ده') && idx.includes('إعادة تحميل'),
  'losing tab gets a clean announced screen with recovery actions');
assert.ok(idx.includes('hideStaleTab167(wasStale167)') &&
  idx.includes("dispatchEvent(new Event('resize'))") &&
  idx.includes('renderer.render(scene, camera)'),
  'ownership recovery hides overlay and redraws the city');
assert.ok(idx.includes('let bootPct167 = 0') &&
  idx.includes('if (n167 < bootPct167)'),
  'boot percent never regresses inside one load');
assert.ok(idx.includes("await bootPhase('بنجهّز الرسوميات… 🎨 ٩٢٪')") &&
  idx.includes("await bootPhase('بنرسم أول فريم… 🎨 ٩٥٪')"),
  'compile and first-frame stages are painted before blocking render');
assert.ok(!idx.includes("sb.textContent = 'بنرسم أول فريم… 🎨 ٩٥٪'"),
  'first-frame label is not written without a yield (85->100 jump)');
assert.ok(idx.includes('touchEnabled:') && idx.includes('touchInert:'),
  'diagnostic state separates disabled vs inert touch cluster');

console.log('live-r167-input-tab-loader: OK');
