// عدّادات أداء شريحة توحة — لا FPS ولا ادعاء جهاز: كتابات DOM/أتمتة صوت/حفظ/JSON
// وزمن CPU محلي (node) لمقارنة قبل/بعد على نفس السيناريوهات الحتمية.
// الاستعمال: node --expose-gc tools/perf_touha.mjs [root]   (root افتراضيًا هذا الريبو)
import { pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(process.argv[2] ?? dirname(dirname(fileURLToPath(import.meta.url))));
const imp = p => import(pathToFileURL(resolve(ROOT, p)).href);
const { mountTouhaSlice } = await imp('src/ui/touha/mount.mjs');
const { attachTouhaUi } = await imp('src/ui/touha/wire.mjs');
const { mountTouchControls, createTouchInput, reduceTouchEvent, deriveDriveInput } = await imp('src/ui/touha/touch-controls.mjs');
const { createAudioEngine } = await imp('src/ui/touha/audio-engine.mjs');
const { createSteeringGrip, createArmSolver, gearPath, steeringHands } = await imp('src/ui/touha/grips.mjs');
const { createHeroState, stepHero } = await imp('src/ui/touha/movement.mjs');
const { createGripAnimator } = await imp('src/ui/touha/grips.mjs');

let C;
const resetC = () => { C = { domWrite: 0, textWrite: 0, htmlWrite: 0, classWrite: 0, hiddenWrite: 0, styleWrite: 0,
  attrWrite: 0, layoutRead: 0, rectRead: 0, byId: 0, elFromPoint: 0, createEl: 0,
  auto: 0, nodeCreate: 0, bufSamples: 0, storeGet: 0, storeSet: 0, jsonStr: 0, jsonStrChars: 0, jsonParse: 0, dateNow: 0 }; };
resetC();
const origStringify = JSON.stringify, origParse = JSON.parse, origDateNow = Date.now;
JSON.stringify = (...a) => { const s = origStringify(...a); C.jsonStr++; C.jsonStrChars += s?.length ?? 0; return s; };
JSON.parse = (...a) => { C.jsonParse++; return origParse(...a); };
Date.now = () => { C.dateNow++; return origDateNow(); };

class El {
  constructor(tag, doc) { this.tagName = String(tag).toUpperCase(); this._doc = doc; this.children = []; this.dataset = {};
    this._text = ''; this._html = ''; this._cls = ''; this._hidden = false; this.attrs = {}; this.listeners = {};
    this.style = new Proxy({ setProperty() {}, removeProperty() {} }, {
      set: (t, k, v) => { C.domWrite++; C.styleWrite++; t[k] = v; return true; },
      get: (t, k) => t[k] }); }
  get textContent() { return this._text; } set textContent(v) { C.domWrite++; C.textWrite++; this._text = v; }
  get innerHTML() { return this._html; } set innerHTML(v) { C.domWrite++; C.htmlWrite++; this._html = v; }
  get className() { return this._cls; } set className(v) { C.domWrite++; C.classWrite++; this._cls = v; }
  get hidden() { return this._hidden; } set hidden(v) { C.domWrite++; C.hiddenWrite++; this._hidden = !!v; }
  get offsetHeight() { C.layoutRead++; return 64; } get offsetTop() { C.layoutRead++; return 72; }
  getBoundingClientRect() { C.rectRead++; return { left: 0, right: 64, top: 0, bottom: 64 }; }
  append(...kids) { for (const k of kids) this.appendChild(k); }
  appendChild(k) { this.children.push(k); if (k && k.id && this._doc) this._doc._byId[k.id] = k;
    const walk = e => { for (const c of e?.children ?? []) { if (c.id && this._doc) this._doc._byId[c.id] = c; walk(c); } }; walk(k); return k; }
  setAttribute(k, v) { C.domWrite++; C.attrWrite++; this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(k, fn) { (this.listeners[k] ??= []).push(fn); }
  removeEventListener() {}
  remove() { this.removed = true; if (this.id && this._doc?._byId[this.id] === this) delete this._doc._byId[this.id]; }
  click() { for (const fn of this.listeners.click ?? []) fn({}); }
  focus() {} setPointerCapture() {} closest() { return null; }
}
function fakeDoc() {
  const doc = { _byId: {}, listeners: {}, hidden: false, defaultView: null, _point: null,
    createElement(t) { C.createEl++; return new El(t, doc); },
    createTextNode(t) { const e = new El('#text', doc); e._text = t; return e; },
    getElementById(id) { C.byId++; return doc._byId[id] ?? null; },
    elementFromPoint() { C.elFromPoint++; return doc._point; },
    addEventListener(k, fn) { (doc.listeners[k] ??= []).push(fn); }, removeEventListener() {} };
  doc.head = new El('head', doc); doc.body = new El('body', doc); doc.documentElement = new El('html', doc);
  return doc;
}
const fakeStorage = () => { const m = new Map(); return {
  getItem(k) { C.storeGet++; return m.has(k) ? m.get(k) : null; },
  setItem(k, v) { C.storeSet++; m.set(k, String(v)); }, removeItem(k) { m.delete(k); } }; };

class Param { constructor() { this.value = 0; }
  setTargetAtTime() { C.auto++; } setValueAtTime() { C.auto++; }
  exponentialRampToValueAtTime() { C.auto++; } linearRampToValueAtTime() { C.auto++; } }
class ANode { constructor() { this.frequency = new Param(); this.gain = new Param(); this.Q = new Param();
    this.playbackRate = new Param(); this.pan = new Param(); this.type = ''; this.buffer = null; this.loop = false; }
  connect() {} disconnect() {} start() {} stop() {} }
class FakeAC { constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; FakeAC.last = this; }
  createGain() { C.nodeCreate++; return new ANode(); } createOscillator() { C.nodeCreate++; return new ANode(); }
  createBiquadFilter() { C.nodeCreate++; return new ANode(); } createBufferSource() { C.nodeCreate++; return new ANode(); }
  createStereoPanner() { C.nodeCreate++; return new ANode(); } createDynamicsCompressor() { C.nodeCreate++; return new ANode(); }
  createBuffer(ch, len) { C.bufSamples += len; return { getChannelData: () => new Float32Array(len) }; }
  resume() { return Promise.resolve(); } close() { this.state = 'closed'; return Promise.resolve(); } addEventListener() {} }
globalThis.AudioContext = FakeAC;

const findBtn = (doc, action) => { let found = null; const walk = e => { for (const c of e?.children ?? []) {
  if (c.dataset?.action === action) found = c; walk(c); } }; walk(doc.body); return found; };

// كل سيناريو: setup مرة، run(N) قابل للتكرار بنفس الحالة تقريبًا. العدّادات من تشغيلة واحدة،
// والزمن وسيط 5 تشغيلات بعد إحماء. heap بعد gc (تقريبي، للاتجاه فقط).
function scenario(name, N, setup) {
  const { run, teardown } = setup();
  run(Math.min(N, 120)); // إحماء
  resetC(); const t0 = performance.now(); run(N); const firstMs = performance.now() - t0;
  const counts = { ...C };
  const times = [firstMs];
  for (let i = 0; i < 4; i++) { const a = performance.now(); run(N); times.push(performance.now() - a); }
  times.sort((x, y) => x - y);
  globalThis.gc?.(); const heap = process.memoryUsage().heapUsed / 1048576;
  teardown?.();
  console.log(JSON.stringify({ name, N, msMedian: +times[2].toFixed(2), heapMB: +heap.toFixed(1), ...counts }));
}

const colliders = [];
for (let i = 0; i < 400; i++) colliders.push({ minX: (i % 20) * 12 - 120, maxX: (i % 20) * 12 - 114,
  minZ: Math.floor(i / 20) * 12 - 120, maxZ: Math.floor(i / 20) * 12 - 114 });
const dyn = [];
for (let i = 0; i < 24; i++) dyn.push({ obb: true, cx: i * 3 - 30, cz: 40 + (i % 5), fx: 0, fz: 1, sx: 1, sz: 0,
  halfLen: 2.2, halfWidth: 0.9, vx: 0, vz: -3 });

// 1) فريم قيادة كامل عبر mount: ملاحة + sync + صوت + لمس مستطلع
scenario('mount-frame-drive', 600, () => {
  const doc = fakeDoc(), game = { money: 500, familyNeed: 180, familyPaid: 0, passenger: null };
  const slice = mountTouhaSlice({ game, doc, storage: fakeStorage(), onInput() {}, onLook() {}, onAction() {} });
  slice.touha.audio.unlock(); let i = 0;
  return { run(n) { for (let k = 0; k < n; k++, i++) { FakeAC.last.currentTime += 1 / 60;
      slice.frame({ dt: 1 / 60, mode: 'drive', paused: false, interact: { label: 'اركب العربية', icon: '🚖' },
        navTarget: { label: 'الكورنيش', x: 120, z: -80 }, player: { x: i * 0.15, z: 0, heading: 0.3 },
        speedMs: 8 + Math.sin(i / 30) * 3, throttle: 0.6, brake: 0, hero: { dt: 1 / 60, keyboard: { x: 0, z: 0 } } }); } },
    teardown: () => slice.destroy() };
});
// 2) فريم على الرجلين: حركة + اصطدام ثابت/ديناميكي + لمس
scenario('mount-frame-foot', 600, () => {
  const doc = fakeDoc(), game = { money: 500, familyNeed: 180, familyPaid: 0, passenger: null };
  const slice = mountTouhaSlice({ game, doc, storage: fakeStorage(), onInput() {}, onLook() {}, onAction() {} });
  slice.frame({ mode: 'foot' }); let i = 0;
  return { run(n) { for (let k = 0; k < n; k++, i++)
      slice.frame({ dt: 1 / 60, mode: 'foot', interact: null,
        hero: { dt: 1 / 60, keyboard: { x: 0.2, z: 1, run: i % 3 === 0 }, gameHeading: 0, colliders, dynamicColliders: dyn } }); },
    teardown: () => slice.destroy() };
});
// 3) wire sync بموبايل مقفول + عرض شغال + ملاحة متحركة (رندر ≤6/ث + حفظ)
scenario('wire-sync-closed-offer-nav', 600, () => {
  const doc = fakeDoc(), game = { money: 500, familyNeed: 180, familyPaid: 0, passenger: { name: 'الحاج محمود', dest: 'الكورنيش' }, phase: 'dropoff', fare: 42 };
  const ui = attachTouhaUi({ game, doc, storage: fakeStorage(), hideLegacy: false });
  ui.offer({ id: 7, kind: 'job', text: 'مشوار للكورنيش', fare: 60, pickupM: 300, tripM: 2400, etaMin: 9, dest: 'الكورنيش' });
  let i = 0;
  return { run(n) { for (let k = 0; k < n; k++, i++) { ui.setNav({ label: 'الكورنيش', distM: 900 - i * 0.4, bearingDeg: Math.sin(i / 20) * 40 }); ui.sync(1 / 60); } },
    teardown: () => ui.destroy() };
});
// 4) wire sync والموبايل مفتوح على المحفظة (سجل + دفتر)
scenario('wire-sync-open-wallet', 600, () => {
  const doc = fakeDoc(), game = { money: 500, familyNeed: 180, familyPaid: 0, passenger: null };
  const ui = attachTouhaUi({ game, doc, storage: fakeStorage(), hideLegacy: false });
  ui.phone.open = true; ui.phone.app = 'wallet';
  ui.phone.history.messages = ['أهلًا يا أسطى', 'العربية جاهزة؟', 'تمام']; ui.phone.ledger = [{ label: 'أجرة', delta: 60 }, { label: 'بنزين', delta: -40 }];
  let i = 0;
  return { run(n) { for (let k = 0; k < n; k++, i++) { if (i % 60 === 0) game.money += 1; ui.sync(1 / 60); } },
    teardown: () => ui.destroy() };
});
// 5) سحب توجيه لمسي: pointermove ×600 (emit + DOM)
scenario('touch-steer-drag', 600, () => {
  const doc = fakeDoc(); const tc = mountTouchControls({ doc, onInput() {}, onLook() {} });
  const right = findBtn(doc, 'right'); doc._point = right;
  right.listeners.pointerdown[0]({ pointerId: 1, clientX: 100, clientY: 10, button: 0, preventDefault() {} });
  let i = 0;
  return { run(n) { for (let k = 0; k < n; k++, i++)
      right.listeners.pointermove[0]({ pointerId: 1, clientX: 100 - (i % 128), clientY: 10, buttons: 1 }); },
    teardown: () => tc.destroy() };
});
// 6) انزلاق إصبع بين دواستين (hit-test)
scenario('touch-slide', 600, () => {
  const doc = fakeDoc(); const tc = mountTouchControls({ doc, onInput() {}, onLook() {} });
  const gas = findBtn(doc, 'gas'), brake = findBtn(doc, 'brake');
  gas.listeners.pointerdown[0]({ pointerId: 1, clientX: 0, clientY: 0, button: 0, preventDefault() {} });
  let i = 0;
  return { run(n) { for (let k = 0; k < n; k++, i++) { doc._point = i % 2 ? gas : brake;
      gas.listeners.pointermove[0]({ pointerId: 1, clientX: (i % 2) * 40, clientY: 0, buttons: 1 }); } },
    teardown: () => tc.destroy() };
});
// 7) صوت كل فريم: موتور + أجواء + كابينة + كلاكس مرفوع
scenario('audio-frame', 600, () => {
  const a = createAudioEngine({}); a.unlock(); let i = 0;
  return { run(n) { for (let k = 0; k < n; k++, i++) { FakeAC.last.currentTime += 1 / 60;
      a.setCabin(0.72); a.setEngine(0.3 + Math.sin(i / 25) * 0.2, 0.6, { gear: 2 }); a.setHorn(false); a.setAmbience(0.3 + (i % 60) / 200); } },
    teardown: () => a.close() };
});
// 8) قبضات: دركسيون كامل + مسار فتيس + يدين طارة
scenario('grips-steering-gear', 600, () => {
  const sg = createSteeringGrip({}); const anim = createGripAnimator('steering'); let i = 0;
  return { run(n) { for (let k = 0; k < n; k++, i++) { const a = Math.sin(i / 40) * 1.2;
      sg.update(a, 1 / 60); steeringHands({ x: 0, y: 1.2 }, a, 0.19); gearPath('1', '2', (i % 30) / 30); anim.update(1 / 60); } } };
});
// 9) حركة حرة بعوائق كثيفة (فهرس + ديناميكي)
scenario('movement-colliders', 600, () => {
  const h = createHeroState(); h.x = 9; h.z = 9; let i = 0;
  return { run(n) { for (let k = 0; k < n; k++, i++) { if (i % 240 === 239) { h.x = 9; h.z = 9; h.vx = 0; h.vz = 0; }
      stepHero(h, { x: 0.3, z: 1, run: true }, 1 / 60, colliders, dyn); } } };
});
// 10) هروب من تداخل: 60 صندوق متداخل حول البطل
scenario('movement-overlap-escape', 300, () => {
  const boxes = []; for (let i = 0; i < 60; i++) boxes.push({ minX: -2 + (i % 6) * 0.3, maxX: 1 + (i % 6) * 0.3,
    minZ: -2 + Math.floor(i / 6) * 0.2, maxZ: 1 + Math.floor(i / 6) * 0.2 });
  const h = createHeroState();
  return { run(n) { for (let k = 0; k < n; k++) { h.x = 0; h.z = 0; h.vx = 0; h.vz = 0;
      stepHero(h, { x: 0, z: 1 }, 1 / 60, boxes, dyn.slice(0, 6)); } } };
});
// 10ب) هروب قابل: صندوق واحد كبير + ديناميكي
scenario('movement-overlap-escapable', 600, () => {
  const boxes = [{ minX: -3, maxX: 3, minZ: -3, maxZ: 3 }, { minX: 5, maxX: 8, minZ: -3, maxZ: 3 }];
  const h = createHeroState();
  return { run(n) { for (let k = 0; k < n; k++) { h.x = 0; h.z = 0; h.vx = 0; h.vz = 0;
      stepHero(h, { x: 0, z: 1 }, 1 / 60, boxes, dyn.slice(0, 6)); } } };
});
// 11) نواة لمس نقية: reduce + derive
scenario('touch-core', 6000, () => {
  const s = createTouchInput(); reduceTouchEvent(s, { type: 'down', pointerId: 1, control: 'right' }); let i = 0;
  return { run(n) { for (let k = 0; k < n; k++, i++) {
      reduceTouchEvent(s, { type: 'steerDrag', pointerId: 1, dx: -(i % 128) }); deriveDriveInput(s); } } };
});
console.log('root:', ROOT);
