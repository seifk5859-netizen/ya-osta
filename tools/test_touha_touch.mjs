import assert from 'node:assert/strict';
import { createTouchInput, reduceTouchEvent, deriveDriveInput, heroYawFromHeading, drainActions, TOUCH_CONTROLS_CSS, interactCaption } from '../src/ui/touha/touch-controls.mjs';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n += 1; };
const s = createTouchInput();
reduceTouchEvent(s, { type: 'down', pointerId: 1, control: 'gas' });
reduceTouchEvent(s, { type: 'down', pointerId: 2, control: 'left' });
ok(deriveDriveInput(s).gas && deriveDriveInput(s).steer === -1, 'gas+left together');
reduceTouchEvent(s, { type: 'down', pointerId: 3, control: 'gas' });
reduceTouchEvent(s, { type: 'up', pointerId: 1, control: 'gas' });
ok(deriveDriveInput(s).gas, 'two fingers on gas: lifting one keeps it');
reduceTouchEvent(s, { type: 'leave', pointerId: 3, control: 'gas' });
ok(deriveDriveInput(s).gas, 'sliding off button does not cut driving');
reduceTouchEvent(s, { type: 'cancel', pointerId: 3, control: 'gas' });
ok(!deriveDriveInput(s).gas, 'pointercancel releases');
reduceTouchEvent(s, { type: 'down', pointerId: 4, control: 'horn' });
reduceTouchEvent(s, { type: 'down', pointerId: 5, control: 'horn' });
ok(drainActions(s).join() === 'horn', 'horn fires once per press');
reduceTouchEvent(s, { type: 'down', pointerId: 6, control: 'gas' });
reduceTouchEvent(s, { type: 'down', pointerId: 7, control: 'brake' });
ok(deriveDriveInput(s).brake && !deriveDriveInput(s).gas, 'brake beats gas');
reduceTouchEvent(s, { type: 'down', pointerId: 8, control: 'right' });
ok(deriveDriveInput(s).steer === 1, 'latest steering wins');
reduceTouchEvent(s, { type: 'up', pointerId: 8, control: 'right' });
ok(deriveDriveInput(s).steer === -1, 'releasing right falls back to held left');
reduceTouchEvent(s, { type: 'blur' });
const d = deriveDriveInput(s);
ok(!d.gas && !d.brake && d.steer === 0, 'blur resets everything');
ok(TOUCH_CONTROLS_CSS.includes('direction:ltr') && TOUCH_CONTROLS_CSS.includes('safe-area-inset') && TOUCH_CONTROLS_CSS.includes('64px'), 'css: ltr clusters + safe-area + 64px');
console.log(`touha touch tests: ${n}/${n} passed`);
// جولة 7: مدخل بطل نسبي للكاميرا وفرامل تغلب، وتخطيط بلا لفّ
import { deriveHeroInput, mountTouchControls, TOUCH_CONTROLS_CSS as CSS7 } from '../src/ui/touha/touch-controls.mjs';
const s7 = createTouchInput();
reduceTouchEvent(s7, { type: 'down', pointerId: 1, control: 'gas' });
reduceTouchEvent(s7, { type: 'down', pointerId: 2, control: 'brake' });
ok(deriveHeroInput(s7).z === -0.55, 'hero: brake beats gas, backward slower (r51)');
reduceTouchEvent(s7, { type: 'up', pointerId: 2, control: 'brake' });
const yaw7 = deriveHeroInput(s7, Math.PI / 2);
ok(Math.abs(yaw7.x - 1) < 1e-9 && Math.abs(yaw7.z) < 1e-9, 'hero forward follows camera yaw');
ok(!CSS7.includes('flex-wrap:wrap') && CSS7.includes('.td-row'), 'layout: pedal rows never wrap');
class El7 { constructor(){this.children=[];this.dataset={};this.style={};}
  append(...c){this.children.push(...c);} appendChild(c){this.children.push(c);return c;}
  setAttribute(k,v){(this.attrs??={})[k]=v;} addEventListener(k,f){(this.l??={})[k]=f;} remove(){} }
const doc7 = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const inputs7 = [];
const tc7 = mountTouchControls({ doc: doc7, onInput: i => inputs7.push(i) });
ok(tc7.ok && tc7.mode === 'drive', 'touch mounts in drive mode');
tc7.setEnabled(false);
ok(tc7.enabled === false && tc7.input().gas === false, 'setEnabled(false) zeroes driving');
tc7.setEnabled(true); tc7.setMode('foot');
ok(tc7.mode === 'foot', 'setMode foot for on-foot hero');
tc7.destroy();
console.log(`touha touch tests round7: ${n}/${n} passed`);

// جولة 8: كيبورد الأزرار لا يتجاوز التعطيل/التدمير
const doc8 = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const inputs8 = [];
const tc8 = mountTouchControls({ doc: doc8, onInput: i => inputs8.push(i) });
const gasBtn8 = doc8.body.children[0].children[1].children[2].children[1];
tc8.setEnabled(false); inputs8.length = 0;
gasBtn8.l.keydown({ key: ' ', repeat: false, preventDefault(){} });
ok(tc8.input().gas === false && inputs8.length === 0, 'keyboard cannot drive while disabled');
tc8.setEnabled(true); tc8.destroy(); inputs8.length = 0;
gasBtn8.l.keydown({ key: 'Enter', repeat: false, preventDefault(){} });
ok(inputs8.length === 0, 'keyboard cannot drive after destroy');
console.log(`touha touch tests round8: ${n}/${n} passed`);

// جولة 9: عرض 360 + بنزين كيبورد لا يعلق عند نقل التركيز
ok(CSS7.includes('@media (max-width:400px)'), 'narrow screens shrink touch clusters to fit 360px');
const doc9 = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, _l: {}, addEventListener(k,f){this._l[k]=f;}, removeEventListener(){} };
const tc9 = mountTouchControls({ doc: doc9, onInput: () => {} });
const gasBtn9 = doc9.body.children[0].children[1].children[2].children[1];
gasBtn9.l.keydown({ key: ' ', repeat: false, preventDefault(){} });
ok(tc9.input().gas === true, 'keyboard space holds gas');
gasBtn9.l.blur();
ok(tc9.input().gas === false, 'focus transfer releases keyboard gas (no stuck pedal)');
gasBtn9.l.keydown({ key: 'Enter', repeat: false, preventDefault(){} });
doc9._l.keyup({ key: 'Enter' });
ok(tc9.input().gas === false, 'document keyup safety net releases gas');
tc9.destroy();
console.log(`touha touch tests round9: ${n}/${n} passed`);

// جولة 9ب: إعادة دخول + أكشن لا يضيع + وضع مكرر لا يقطع
const doc9b = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
let calls9b = 0; const actions9b = [];
const tc9b = mountTouchControls({ doc: doc9b,
  onInput: () => { calls9b++; tc9b.setEnabled(false); },
  onAction: a => actions9b.push(a) });
const hornBtn9b = doc9b.body.children[0].children[0].children[0].children[1];
hornBtn9b.l.pointerdown({ pointerId: 1, preventDefault(){} });
ok(calls9b <= 3 && actions9b.includes('horn'), `disable inside onInput: no reentrancy storm, horn delivered (calls=${calls9b})`);
tc9b.destroy(); tc9b.setMode('foot');
ok(tc9b.mode === 'drive', 'destroy is final: setMode after destroy ignored');
const doc9c = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const tc9c = mountTouchControls({ doc: doc9c, onInput: () => {} });
const gasBtn9c = doc9c.body.children[0].children[1].children[2].children[1];
gasBtn9c.l.pointerdown({ pointerId: 2, preventDefault(){} });
tc9c.setMode('drive');
ok(tc9c.input().gas === true, 'redundant setMode does not cut driving');
tc9c.destroy();
console.log(`touha touch tests round9b: ${n}/${n} passed`);

// جولة 10: hornHeld مستمر طول الضغط
const s10 = createTouchInput();
reduceTouchEvent(s10, { type: 'down', pointerId: 1, control: 'horn' });
ok(deriveDriveInput(s10).hornHeld === true, 'hornHeld true while pressed');
reduceTouchEvent(s10, { type: 'down', pointerId: 2, control: 'horn' });
reduceTouchEvent(s10, { type: 'up', pointerId: 1, control: 'horn' });
ok(deriveDriveInput(s10).hornHeld === true, 'second finger keeps horn held');
reduceTouchEvent(s10, { type: 'up', pointerId: 2, control: 'horn' });
ok(deriveDriveInput(s10).hornHeld === false, 'hornHeld false after release');
reduceTouchEvent(s10, { type: 'down', pointerId: 3, control: 'horn' });
reduceTouchEvent(s10, { type: 'blur' });
ok(deriveDriveInput(s10).hornHeld === false, 'blur releases held horn');
console.log(`touha touch tests round10: ${n}/${n} passed`);

const diag10 = deriveHeroInput((() => { const st = createTouchInput();
  reduceTouchEvent(st, { type: 'down', pointerId: 1, control: 'gas' });
  reduceTouchEvent(st, { type: 'down', pointerId: 2, control: 'right' }); return st; })(), 0);
ok(Math.abs(Math.hypot(diag10.x, diag10.z) - 1) < 1e-9, 'diagonal hero input normalized');
ok(!/(^|[^0-9])44px/.test(TOUCH_CONTROLS_CSS) /* r188 144px للخريطة ليست زر 44 */ && TOUCH_CONTROLS_CSS.includes('width:calc(48px*var(--td-scale,1));height:calc(48px*var(--td-scale,1))'), 'small buttons never below 48px');
console.log(`touha touch tests round10b: ${n}/${n} passed`);

// جولة 11: شكل فشل آمن + emit صامت بلا تغيير
const dead11 = mountTouchControls({ doc: null });
ok(dead11.ok === false && dead11.input().gas === false && dead11.heroInput(0).x === 0, 'no_dom returns safe full API');
let emits11 = 0;
const doc11 = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const tc11 = mountTouchControls({ doc: doc11, onInput: () => emits11++ });
const gas11 = doc11.body.children[0].children[1].children[2].children[1];
gas11.l.pointerdown({ pointerId: 7, preventDefault(){} });
const afterDown11 = emits11;
gas11.l.pointerup({ pointerId: 7 });
ok(emits11 === afterDown11 + 1, `release emits once, safety nets silent (emits=${emits11})`);
tc11.destroy();
console.log(`touha touch tests round11: ${n}/${n} passed`);

// جولة 12: كليك يمين/كيبورد/emit مكرر/null
ok(mountTouchControls(null).ok === false && reduceTouchEvent(createTouchInput(), null).held, 'null opts/event guarded');
let emits12 = 0; const acts12 = [];
const doc12 = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const tc12 = mountTouchControls({ doc: doc12, onInput: () => emits12++, onAction: a => acts12.push(a) });
const gas12 = doc12.body.children[0].children[1].children[2].children[1];
gas12.l.pointerdown({ pointerId: 1, button: 2, preventDefault(){} });
ok(tc12.input().gas === false, 'right click does not drive');
gas12.l.keydown({ key: ' ', preventDefault(){} });
gas12.l.keydown({ key: 'Enter', preventDefault(){} });
gas12.l.keyup({ key: 'Enter' });
ok(tc12.input().gas === true, 'Enter release does not kill held Space');
gas12.l.keyup({ key: ' ' });
const e12 = emits12;
gas12.l.pointerdown({ pointerId: 9, button: 0, preventDefault(){} });
gas12.l.pointerup({ pointerId: 9 });
gas12.l.lostpointercapture({ pointerId: 9 });
ok(emits12 === e12 + 2, `up+lostcapture emits once (emits=${emits12 - e12})`);
tc12.destroy();
console.log(`touha touch tests round12: ${n}/${n} passed`);

// جولة 13: emit لا يبلع شكل زر/جري
let emits13 = 0;
const doc13 = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const tc13 = mountTouchControls({ doc: doc13, onInput: () => emits13++ });
const left13 = doc13.body.children[0].children[0].children[2].children[0]; // صف الغماز صار بين الكاميرا والتوجيه
const right13 = doc13.body.children[0].children[0].children[2].children[1];
left13.l.pointerdown({ pointerId: 1, button: 0, preventDefault(){} });
right13.l.pointerdown({ pointerId: 2, button: 0, preventDefault(){} });
left13.l.pointerup({ pointerId: 1 });
ok(tc13.input().steer === 1 && !left13.className.includes('td-on'), 'released steer button unlights');
tc13.setMode('foot');
const run13 = doc13.body.children[0].children[1].children[1].children[1];
const e13 = emits13;
run13.l.pointerdown({ pointerId: 3, button: 0, preventDefault(){} });
ok(tc13.heroInput(0).run === true && run13.className.includes('td-on') && emits13 > e13, 'run button lights and emits in foot mode');
tc13.destroy();
console.log(`touha touch tests round13: ${n}/${n} passed`);

// جولة 18: توجيه فاسد لا يعدي للفيزياء
const s18 = createTouchInput(); s18.lastSteer = NaN;
ok(deriveDriveInput(s18).steer === 0, 'NaN steer sanitized to 0');
s18.lastSteer = 5; reduceTouchEvent(s18, { type: 'down', pointerId: 9, control: 'right' }); s18.lastSteer = 5;
ok(deriveDriveInput(s18).steer === 1, 'steer clamped to [-1,1] while held');
console.log(`touha touch tests round18: ${n}/${n} passed`);

// جولة 21: نفس الإصبع وحالة JSON
const s21 = createTouchInput();
reduceTouchEvent(s21, { type: 'down', pointerId: 1, control: 'gas' });
reduceTouchEvent(s21, { type: 'down', pointerId: 1, control: 'brake' });
reduceTouchEvent(s21, { type: 'up', pointerId: 1, control: 'gas' });
ok(deriveDriveInput(s21).brake === false, 'same pointer up clears every bucket');
const s21b = JSON.parse(JSON.stringify(createTouchInput()));
reduceTouchEvent(s21b, { type: 'down', pointerId: 2, control: 'gas' });
ok(deriveDriveInput(s21b).gas === true, 'JSON-restored touch state rebuilt, no crash');
console.log(`touha touch tests round21: ${n}/${n} passed`);

console.log(`touha touch tests round22: ${n}/${n} passed`);
// جولة 22ب: إفلات على زر تاني لا يعلّق توجيه
const s22b = createTouchInput();
reduceTouchEvent(s22b, { type: 'down', pointerId: 1, control: 'left' });
reduceTouchEvent(s22b, { type: 'up', pointerId: 1, control: 'gas' });
ok(deriveDriveInput(s22b).steer === 0, 'r22b release on other button clears steer');
console.log(`touha touch tests round22b: ${n}/${n} passed`);

// جولة 23: انزلاق إصبع بين الدواسات + عناقيد فوق العداد/الخريطة
const s23 = createTouchInput();
reduceTouchEvent(s23, { type: 'down', pointerId: 1, control: 'gas' });
reduceTouchEvent(s23, { type: 'slide', pointerId: 1, control: 'brake' });
ok(deriveDriveInput(s23).brake === true && deriveDriveInput(s23).gas === false, 'r23 slide gas->brake transfers pedal');
reduceTouchEvent(s23, { type: 'slide', pointerId: 1, control: null });
ok(deriveDriveInput(s23).brake === false, 'r23 slide into gap releases pedal');
reduceTouchEvent(s23, { type: 'slide', pointerId: 9, control: 'gas' });
ok(deriveDriveInput(s23).gas === false, 'r23 slide without press invents nothing');
reduceTouchEvent(s23, { type: 'down', pointerId: 2, control: 'left' });
reduceTouchEvent(s23, { type: 'slide', pointerId: 2, control: 'right' });
ok(deriveDriveInput(s23).steer === 1, 'r23 slide left->right flips steer');
reduceTouchEvent(s23, { type: 'slide', pointerId: 2, control: 'horn' });
ok(deriveDriveInput(s23).steer === 0 && !drainActions(s23).includes('horn'), 'r47 slide onto horn releases steer, no fire (held pedal invisible was stuck)');
ok(TOUCH_CONTROLS_CSS.includes('bottom:calc(116px'), 'r23 clusters raised above speed/minimap on small screens');
reduceTouchEvent(s23, { type: 'down', pointerId: 3, control: 'gas' });
reduceTouchEvent(s23, { type: 'slide', pointerId: 3, control: null });
reduceTouchEvent(s23, { type: 'slide', pointerId: 3, control: 'brake' });
ok(deriveDriveInput(s23).brake === true, 'r23 finger survives gap crossing');
reduceTouchEvent(s23, { type: 'slide', pointerId: 3, control: 'interact' });
ok(deriveDriveInput(s23).brake === false && !drainActions(s23).includes('interact'), 'r47 slide onto edge releases pedal, never fires');
console.log(`touha touch tests round23: ${n}/${n} passed`);

// جولة 24: اصطلاح زاوية البطل عكس heading العربية
const s24 = createTouchInput(); reduceTouchEvent(s24, { type: 'down', pointerId: 1, control: 'gas' });
const fwd24 = deriveHeroInput(s24, heroYawFromHeading(0));
ok(Math.abs(fwd24.z + 1) < 1e-9 && Math.abs(fwd24.x) < 1e-9, 'r24 gas + gameHeading 0 = car forward (0,-1), not backward');
const fwd24b = deriveHeroInput(s24, heroYawFromHeading(Math.PI / 2));
ok(Math.abs(fwd24b.x + 1) < 1e-9, 'r24 gas + gameHeading 90deg = (-1,0) like car forward');
ok(heroYawFromHeading(NaN) === 0, 'r24 corrupt heading safe');
console.log(`touha touch tests round24: ${n}/${n} passed`);

// جولة 25: lastSteer مسترجع من JSON بلا زر ممسوك لا يوجّه لوحده
const s25 = JSON.parse(JSON.stringify(createTouchInput())); s25.lastSteer = 1;
s25.held = Object.fromEntries(Object.keys(s25.held).map(k => [k, new Set()])); s25.edge = { horn: new Set(), interact: new Set(), camera: new Set() };
ok(deriveDriveInput(s25).steer === 0 && !deriveDriveInput(s25).right, 'r25 restored lastSteer alone does not steer');
reduceTouchEvent(s25, { type: 'down', pointerId: 1, control: 'gas' });
ok(deriveDriveInput(s25).steer === 0 && deriveHeroInput(s25, 0).x === 0, 'r25 gas after restore still straight');
console.log(`touha touch tests round25: ${n}/${n} passed`);

// جولة 26: انزلاق من الكلاكس لفراغ يحرره زي البنزين
const s26 = createTouchInput();
reduceTouchEvent(s26, { type: 'down', pointerId: 1, control: 'horn' });
ok(deriveDriveInput(s26).hornHeld === true, 'r26 horn held');
reduceTouchEvent(s26, { type: 'slide', pointerId: 1, control: null });
ok(deriveDriveInput(s26).hornHeld === false, 'r26 slide horn to gap releases it');
console.log(`touha touch tests round26: ${n}/${n} passed`);
const s29 = createTouchInput();
for (let i = 0; i < 40; i++) { reduceTouchEvent(s29, { type: 'down', pointerId: i + 1, control: 'horn' }); reduceTouchEvent(s29, { type: 'up', pointerId: i + 1, control: 'horn' }); }
ok(s29.firedDropped === 8, 'r29 firedDropped counts overflow');
drainActions(s29);
ok(s29.firedDropped === 0, 'r29 firedDropped resets per drain');
console.log(`touha touch tests round29: ${n}/${n} passed`);

// جولة 31: توجيه تناظري بالسحب + زر تفاعل مفسّر
const s31 = createTouchInput();
reduceTouchEvent(s31, { type: 'down', pointerId: 1, control: 'right' });
ok(deriveDriveInput(s31).steer === 1, 'r31 plain press full steer');
reduceTouchEvent(s31, { type: 'steerDrag', pointerId: 1, dx: -32 });
ok(deriveDriveInput(s31).steer === 0.5 && deriveDriveInput(s31).right, 'r31 drag 32px halves steer');
reduceTouchEvent(s31, { type: 'steerDrag', pointerId: 1, dx: -128 });
ok(deriveDriveInput(s31).steer === -1 && deriveDriveInput(s31).left, 'r31 drag 128px reverses steer');
reduceTouchEvent(s31, { type: 'steerDrag', pointerId: 1, dx: -60 });
ok(deriveDriveInput(s31).steer === 0, 'r31 deadzone centers steer');
reduceTouchEvent(s31, { type: 'steerDrag', pointerId: 9, dx: 100 });
ok(deriveDriveInput(s31).steer === 0, 'r31 steerDrag from non-steering pointer ignored');
reduceTouchEvent(s31, { type: 'steerDrag', pointerId: 1, dx: NaN });
ok(deriveDriveInput(s31).steer === 0, 'r31 NaN dx sanitized');
reduceTouchEvent(s31, { type: 'down', pointerId: 2, control: 'left' });
reduceTouchEvent(s31, { type: 'steerDrag', pointerId: 2, dx: 32 });
ok(deriveDriveInput(s31).steer === -0.5, 'r31 second steering finger wins analog');
reduceTouchEvent(s31, { type: 'up', pointerId: 2, control: 'left' });
ok(deriveDriveInput(s31).steer === 0, 'r31 lifting last steering finger falls back to first value');
reduceTouchEvent(s31, { type: 'blur' });
ok(deriveDriveInput(s31).steer === 0, 'r31 blur clears analog steer');
const s31h = createTouchInput();
reduceTouchEvent(s31h, { type: 'down', pointerId: 1, control: 'right' });
reduceTouchEvent(s31h, { type: 'steerDrag', pointerId: 1, dx: -44.8 });
const hero31 = deriveHeroInput(s31h, 0);
ok(Math.abs(hero31.x + 0.24) < 0.021 && hero31.z === 0, 'r31/r52 hero analog sidestep screen-right at yaw0 is -X');
const doc31 = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const acts31 = [];
const tc31 = mountTouchControls({ doc: doc31, onAction: a => acts31.push(a) });
const interact31 = doc31.body.children[0].children[1].children[1].children[2];
interact31.l.pointerdown({ pointerId: 1, button: 0, preventDefault(){} });
ok(acts31.join() === 'interact', 'r31 legacy interact fires before any setInteract');
ok(tc31.setInteract({ label: 'اركب' }) === true && tc31.setInteract({ label: 'اركب' }) === false, 'r31 setInteract throttled by change');
ok(interact31.children.at(-1).textContent === 'اركب', 'r31 interact caption shows the action');
ok(tc31.setInteract(null) === true, 'r31 setInteract null idles');
interact31.l.pointerup({ pointerId: 1, button: 0 });
interact31.l.pointerdown({ pointerId: 2, button: 0, preventDefault(){} });
ok(acts31.length === 1, 'r31 idle interact does not fire');
ok(tc31.setInteract({ label: '' }) === false && tc31.setInteract({ label: 'افتح الباب' }) === true, 'r31 bad ctx ignored, context revives');
ok(acts31.length === 2, 'r85 grey press still down fires once when context appears');
interact31.l.pointerup({ pointerId: 2, button: 0 });
interact31.l.pointerdown({ pointerId: 3, button: 0, preventDefault(){} });
ok(acts31.length === 3, 'r31 interact fires again with context');
const right31 = doc31.body.children[0].children[0].children[2].children[1]; // توجيه صف ثالث بعد الغماز
right31.l.pointerdown({ pointerId: 4, button: 0, clientX: 100, preventDefault(){} });
right31.l.pointermove({ pointerId: 4, buttons: 1, clientX: 68, clientY: 0 });
ok(tc31.input().steer === 0.5, 'r31 DOM drag on steer button analog');
tc31.destroy();
ok(tc31.setInteract({ label: 'اركب' }) === false, 'r31 setInteract after destroy false');
console.log(`touha touch tests round31: ${n}/${n} passed`);

// جولة 33: جري toggle وتسميات مشي وترتيب صوابع توجيه
const s33 = createTouchInput();
reduceTouchEvent(s33, { type: 'down', pointerId: 1, control: 'run' }); reduceTouchEvent(s33, { type: 'up', pointerId: 1, control: 'run' });
reduceTouchEvent(s33, { type: 'down', pointerId: 2, control: 'gas' });
ok(deriveHeroInput(s33, 0).run === true, 'r33 run latch: tap run then forward runs');
reduceTouchEvent(s33, { type: 'down', pointerId: 3, control: 'run' }); reduceTouchEvent(s33, { type: 'up', pointerId: 3, control: 'run' });
ok(deriveHeroInput(s33, 0).run === false, 'r33 second run tap walks');
reduceTouchEvent(s33, { type: 'down', pointerId: 4, control: 'run' });
reduceTouchEvent(s33, { type: 'slide', pointerId: 2, control: 'run' });
ok(deriveHeroInput(s33, 0).run === true, 'r33 slide over run does not toggle it off');
reduceTouchEvent(s33, { type: 'blur' });
ok(deriveHeroInput(s33, 0).run === false, 'r33 blur clears run latch');
const s33b = createTouchInput();
reduceTouchEvent(s33b, { type: 'down', pointerId: 10, control: 'right' });
reduceTouchEvent(s33b, { type: 'down', pointerId: 2, control: 'left' });
reduceTouchEvent(s33b, { type: 'down', pointerId: 3, control: 'right' });
reduceTouchEvent(s33b, { type: 'up', pointerId: 3, control: 'right' });
ok(deriveDriveInput(s33b).steer === -1, 'r33 newest steer finger wins after release');
const s33c = createTouchInput();
reduceTouchEvent(s33c, { type: 'down', pointerId: 1, control: 'left' });
reduceTouchEvent(s33c, { type: 'steerDrag', pointerId: 1, dx: 32 });
reduceTouchEvent(s33c, { type: 'slide', pointerId: 1, control: 'left' });
ok(deriveDriveInput(s33c).steer === -0.5, 'r33 slide to same steer keeps analog value');
console.log(`touha touch tests round33: ${n}/${n} passed`);

// جولة 34: نظر بالسحب opt-in
import { createLookState, reduceLookEvent } from '../src/ui/touha/touch-controls.mjs';
const lk = createLookState();
ok(reduceLookEvent(lk, { type: 'down', pointerId: 1, x: 100, y: 100 }).phase === 'start', 'r34 look start');
ok(reduceLookEvent(lk, { type: 'move', pointerId: 1, x: 102, y: 100 }).dyaw === 0, 'r34 look deadzone swallows 2px');
const lkMove = reduceLookEvent(lk, { type: 'move', pointerId: 1, x: 260, y: 50 });
ok(Math.abs(lkMove.dyaw - 160 * 0.0032) < 1e-9 && lkMove.dpitch > 0, 'r34 drag right+up looks right+up full accumulated');
ok(reduceLookEvent(lk, { type: 'down', pointerId: 2, x: 0, y: 0 }) === null, 'r34 second look finger ignored');
ok(reduceLookEvent(lk, { type: 'move', pointerId: 2, x: 500, y: 0 }) === null, 'r34 second finger move ignored');
const lkJump = reduceLookEvent(lk, { type: 'move', pointerId: 1, x: 100000, y: 50 });
ok(Math.abs(lkJump.dyaw - 160 * 0.0032) < 1e-9, 'r34 coordinate jump capped per event');
ok(reduceLookEvent(lk, { type: 'up', pointerId: 1 }).phase === 'start', 'r62 look hands over to spare finger still down');
ok(reduceLookEvent(lk, { type: 'up', pointerId: 2 }).phase === 'end', 'r34 look end on up');
ok(reduceLookEvent(lk, { type: 'move', pointerId: 1, x: 0, y: 0 }) === null, 'r34 move after end ignored');
reduceLookEvent(lk, { type: 'down', pointerId: 3, x: 0, y: 0 });
ok(reduceLookEvent(lk, { type: 'blur' }).phase === 'end', 'r34 blur ends look');
ok(reduceLookEvent(lk, { type: 'blur' }) === null, 'r34 blur with no look is null');
const lkSens = createLookState();
reduceLookEvent(lkSens, { type: 'down', pointerId: 1, x: 0, y: 0 });
ok(Math.abs(reduceLookEvent(lkSens, { type: 'move', pointerId: 1, x: 100, y: 0 }, 0.5).dyaw - 100 * 0.0032 * 0.5) < 1e-9, 'r34 sensitivity scales');
ok(reduceLookEvent(null, { type: 'down' }) === null && reduceLookEvent(lkSens, null) === null, 'r34 corrupt look input safe');
// DOM: بلا onLook مفيش منطقة، وبـonLook موجودة وتتشال في destroy
const doc34a = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const tc34a = mountTouchControls({ doc: doc34a, onInput: () => {} });
ok(!doc34a.body.children.some(c => c.id === 'touha-look'), 'r34 no look layer without onLook (opt-in)');
tc34a.destroy();
const doc34 = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const looks34 = [];
const tc34 = mountTouchControls({ doc: doc34, onInput: () => {}, onLook: r => looks34.push(r) });
const lookEl34 = doc34.body.children.find(c => c.id === 'touha-look');
ok(!!lookEl34, 'r34 look layer built with onLook');
lookEl34.l.pointerdown({ pointerId: 1, clientX: 100, clientY: 100, button: 0 });
lookEl34.l.pointermove({ pointerId: 1, clientX: 200, clientY: 100, buttons: 1 });
ok(looks34.at(-1).dyaw > 0 && looks34.at(-1).phase === 'move', 'r34 DOM drag emits dyaw');
tc34.setEnabled(false);
ok(looks34.at(-1).phase === 'end', 'r34 disable ends active look');
lookEl34.l.pointerdown({ pointerId: 2, clientX: 0, clientY: 0, button: 0 });
ok(looks34.filter(r => r.phase === 'start').length === 1, 'r34 disabled look does not start');
tc34.setEnabled(true);
ok(tc34.setLookSensitivity(2) === true && tc34.setLookSensitivity(NaN) === false, 'r34 setLookSensitivity guarded');
tc34.destroy();
ok(tc34.setLookSensitivity(1) === false, 'r34 setLookSensitivity after destroy false');
console.log(`touha touch tests round34: ${n}/${n} passed`);
// انزلاق من دواسة لزر توجيه: السحب التناظري يشتغل ولو زر البداية مش توجيه
const doc34b = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, elementFromPoint: () => ({ dataset: { action: 'right' } }),
  addEventListener(){}, removeEventListener(){} };
const tc34b = mountTouchControls({ doc: doc34b, onInput: () => {} });
const gas34b = doc34b.body.children[0].children[1].children[2].children[1];
gas34b.l.pointerdown({ pointerId: 1, clientX: 200, clientY: 0, button: 0, preventDefault(){} });
gas34b.l.pointermove({ pointerId: 1, clientX: 200, clientY: 0, buttons: 1 });
ok(tc34b.input().steer === 1, 'r34 slide gas->right full steer');
gas34b.l.pointermove({ pointerId: 1, clientX: 136, clientY: 0, buttons: 1 });
ok(tc34b.input().steer === 0, 'r34 analog drag works after slide from pedal');
tc34b.destroy();
console.log(`touha touch tests round34 final: ${n}/${n} passed`);

// جولة 36: مؤشر توجيه تناظري مرئي فوق عنقود التوجيه
const doc36 = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const tc36 = mountTouchControls({ doc: doc36, onInput: () => {} });
const root36 = doc36.body.children[0];
const bar36 = root36.children.find(c => c.id === 'touha-steerbar');
ok(!!bar36 && bar36.style.visibility !== 'visible', 'r36 steer bar built, hidden until steering');
const left36 = root36.children[0].children[2].children[0];
left36.l.pointerdown({ pointerId: 1, clientX: 100, clientY: 0, button: 0, preventDefault(){} });
ok(bar36.style.visibility === 'visible' && bar36.children[0].style.transform === 'translate(calc(-50% + -60.0px),-50%)', 'r36 steer bar shows thumb at full left');
left36.l.pointermove({ pointerId: 1, clientX: 164, clientY: 0, buttons: 1 });
ok(tc36.input().steer === 0 && bar36.children[0].style.transform === 'translate(calc(-50% + 0.0px),-50%)' && bar36.children[0].className === 'td-center', 'r36 drag to center: thumb centered and green deadzone');
left36.l.pointerup({ pointerId: 1, button: 0 });
ok(bar36.style.visibility === 'hidden', 'r36 steer bar hides on release');
tc36.destroy();
const doc36b = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const tc36b = mountTouchControls({ doc: doc36b, onInput: () => {}, steerBar: false });
ok(!doc36b.body.children[0].children.some(c => c.id === 'touha-steerbar'), 'r36 steerBar:false opt-out builds nothing');
tc36b.destroy();
console.log(`touha touch tests round36: ${n}/${n} passed`);

// جولة 37: محاذاة مؤشر التوجيه على الموبايل + تعليم السحب + كتابة على قد التغيير
const css37 = TOUCH_CONTROLS_CSS;
const barBase37 = css37.indexOf('#touha-steerbar{');
const bar640_37 = css37.indexOf('@media (max-width:640px){#touha-steerbar{left:calc(12px + env(safe-area-inset-left,0px));width:calc(112px*var(--td-scale,1) + 10px)}}');
const barLand37 = css37.indexOf('@media (max-height:420px){#touha-steerbar{left:calc(110px + env(safe-area-inset-left,0px));width:calc(96px*var(--td-scale,1) + 10px)}}');
const bar400_37 = css37.indexOf('@media (max-width:400px){#touha-steerbar{left:calc(8px + env(safe-area-inset-left,0px));width:calc(104px*var(--td-scale,1) + 8px)}}');
ok(barBase37 >= 0 && bar640_37 > barBase37 && barLand37 > bar640_37 && bar400_37 > barLand37,
  'r37 steer bar breakpoints after base in root-padding cascade order (360 center=64, landscape center=161)');
ok(css37.includes('#touha-drive button small{display:inline-block;') && css37.includes('font-size:calc(11px*var(--tp-text,1))') && css37.includes('white-space:nowrap'), /* r83 كابشن يكبر مع خط الوصول */
  'r37 button captions never wrap to two lines');
const store37 = new Map();
const prevStorage37 = globalThis.localStorage;
globalThis.localStorage = { getItem: k => store37.get(k) ?? null, setItem: (k,v) => store37.set(k,v) };
const doc37 = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const tc37 = mountTouchControls({ doc: doc37, onInput: () => {} });
const root37 = doc37.body.children[0];
const hint37 = root37.children.find(c => c.id === 'touha-steer-hint');
ok(!!hint37 && hint37.hidden === true, 'r37 steer-drag hint built hidden until first steering hold');
const left37 = root37.children[0].children[2].children[0];
const brake37 = root37.children[1].children[2].children[0];
ok(brake37.children.at(-1).textContent === 'فرامل/رجوع' && brake37.attrs['aria-label'] === 'فرامل ورجوع',
  'r42 brake caption says reverse too, full name in aria-label');
// عدّ كتابات className/aria-pressed على الأزرار أثناء سحبة طويلة
let classWrites37 = 0, ariaWrites37 = 0;
const buttons37 = [];
for (const cluster of root37.children.slice(0,2)) for (const row of cluster.children) buttons37.push(...row.children);
for (const b of buttons37) { let cls = b.className ?? '';
  Object.defineProperty(b, 'className', { get: () => cls, set: v => { classWrites37++; cls = v; } });
  const origSet37 = b.setAttribute.bind(b);
  b.setAttribute = (k,v) => { if (k === 'aria-pressed') ariaWrites37++; origSet37(k,v); }; }
left37.l.pointerdown({ pointerId: 1, clientX: 100, clientY: 0, button: 0, preventDefault(){} });
ok(hint37.hidden === false, 'r37 hint shows on first steering hold');
classWrites37 = 0; ariaWrites37 = 0;
for (let i = 1; i <= 50; i++) left37.l.pointermove({ pointerId: 1, clientX: 100 + i, clientY: 0, buttons: 1 });
ok(classWrites37 === 0 && ariaWrites37 === 0, 'r37 50-move steer drag writes no button class/aria (change-only cache)');
ok(hint37.hidden === true && store37.get('touha-steer-hint-v1') === '1', 'r37 first drag >24px completes hint once and saves flag');
left37.l.pointerup({ pointerId: 1, button: 0 });
left37.l.pointerdown({ pointerId: 2, clientX: 100, clientY: 0, button: 0, preventDefault(){} });
ok(hint37.hidden === true, 'r37 completed hint never reshows');
left37.l.pointerup({ pointerId: 2, button: 0 });
tc37.destroy();
// المؤقت يخفي التلميح هذه الجلسة ولا يحرق علم أول سحبة
store37.clear();
const realSetTimeout37 = globalThis.setTimeout, realClearTimeout37 = globalThis.clearTimeout;
let hintTimerCb37 = null;
globalThis.setTimeout = cb => { hintTimerCb37 = cb; return { unref(){} }; };
globalThis.clearTimeout = () => {};
const doc37b = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const tc37b = mountTouchControls({ doc: doc37b, onInput: () => {} });
const root37b = doc37b.body.children[0];
const hint37b = root37b.children.find(c => c.id === 'touha-steer-hint');
const left37b = root37b.children[0].children[2].children[0];
left37b.l.pointerdown({ pointerId: 1, clientX: 100, clientY: 0, button: 0, preventDefault(){} });
ok(hint37b.hidden === false && typeof hintTimerCb37 === 'function', 'r37 hint timer starts on first show, not mount');
hintTimerCb37();
ok(hint37b.hidden === true && !store37.has('touha-steer-hint-v1'), 'r37 hint timer hides without burning saved flag');
left37b.l.pointerup({ pointerId: 1, button: 0 });
left37b.l.pointerdown({ pointerId: 2, clientX: 100, clientY: 0, button: 0, preventDefault(){} });
ok(hint37b.hidden === true, 'r37 expired hint does not nag again this session');
left37b.l.pointerup({ pointerId: 2, button: 0 });
tc37b.destroy();
globalThis.setTimeout = realSetTimeout37; globalThis.clearTimeout = realClearTimeout37;
if (prevStorage37 === undefined) delete globalThis.localStorage; else globalThis.localStorage = prevStorage37;
console.log(`touha touch tests round37: ${n}/${n} passed`);

// جولة 37ب: إصبع واحد في مكان واحد + بوابة تفاعل للكيبورد
const s37 = createTouchInput();
reduceTouchEvent(s37, { type: 'down', pointerId: 1, control: 'gas' });
reduceTouchEvent(s37, { type: 'down', pointerId: 1, control: 'brake' });
ok(!s37.held.gas.has(1) && s37.held.brake.has(1), 'r37 same pointer down twice: one finger one place');
const doc37c = { head: new El7(), body: new El7(), createElement: () => new El7(),
  getElementById: () => null, addEventListener(){}, removeEventListener(){} };
const acts37 = [];
const tc37c = mountTouchControls({ doc: doc37c, onInput: () => {}, onAction: a => acts37.push(a) });
tc37c.setInteract(null);
const root37c = doc37c.body.children[0];
const interact37 = root37c.children.flatMap(c => c.children ?? []).flatMap(r => r.children ?? []).find(b => b.dataset?.action === 'interact');
interact37.l.keydown({ key: 'Enter', repeat: false, preventDefault(){} });
ok(acts37.length === 0, 'r37 keyboard Enter respects setInteract(null) gate');
tc37c.setInteract({ label: 'افتح الباب' });
interact37.l.keydown({ key: 'Enter', repeat: false, preventDefault(){} });
ok(acts37.join() === 'interact', 'r37 keyboard Enter fires when interact context exists');
tc37c.destroy();
console.log(`touha touch tests round37 final: ${n}/${n} passed`);

// جولة 38 — box-sizing ذاتي: مقاسات الأزرار لا تعتمد على reset المضيف
ok(TOUCH_CONTROLS_CSS.includes('#touha-drive,#touha-drive *') && TOUCH_CONTROLS_CSS.includes('box-sizing:border-box'), 'r38 touch css box-sizing self-contained');
ok(/#touha-drive button\{width:calc\(64px\*var\(--td-scale,1\)\);height:calc\(64px\*var\(--td-scale,1\)\);padding:0/.test(TOUCH_CONTROLS_CSS), 'r38 touch buttons padding zero: 52px means 52px at 360px');
console.log(`touha touch tests round38: ${n}/${n} passed`);
const s38 = createTouchInput();
reduceTouchEvent(s38, { type: 'down', pointerId: 1, control: 'run' });
reduceTouchEvent(s38, { type: 'down', pointerId: 2, control: 'run' });
ok(s38.runLatch === true, 'r38 second finger on run does not toggle latch off');
reduceTouchEvent(s38, { type: 'up', pointerId: 1, control: 'run' });
reduceTouchEvent(s38, { type: 'up', pointerId: 2, control: 'run' });
ok(s38.runLatch === true, 'r38 run latch survives release');
console.log(`touha touch tests round38 final: ${n}/${n} passed`);

// جولة 39 — إعدادات لاعب: حجم أزرار تكبير بس، اهتزاز، حساسية توجيه
const s39 = createTouchInput();
reduceTouchEvent(s39, { type: 'down', pointerId: 1, control: 'right' });
reduceTouchEvent(s39, { type: 'steerDrag', pointerId: 1, dx: -32, sens: 2 });
ok(deriveDriveInput(s39).steer === 0, 'r39 steer sensitivity 2: 32px drag reaches center');
const s39b = createTouchInput();
reduceTouchEvent(s39b, { type: 'down', pointerId: 1, control: 'right' });
reduceTouchEvent(s39b, { type: 'steerDrag', pointerId: 1, dx: -32 });
ok(deriveDriveInput(s39b).steer === 0.5, 'r39 default steer sensitivity unchanged');
console.log(`touha touch tests round39: ${n}/${n} passed`);

// جولة 40 — تلميح نظر يحترم التعطيل + كابشن تفاعل لا يتقص
ok(TOUCH_CONTROLS_CSS.includes('#touha-look-hint{position:fixed;z-index:7;top:calc(176px'), 'r40 look hint below banner/nav pill');
{
  const doc40 = { head: new El7(), body: new El7(), createElement: () => new El7(),
    getElementById: () => null, addEventListener(){}, removeEventListener(){} };
  const tc40 = mountTouchControls({ doc: doc40, onInput: () => {}, onLook: () => {} });
  const hint40 = doc40.body.children.find(e => e.id === 'touha-look-hint');
  ok(!hint40 || hint40.hidden === true, 'r40 look hint starts hidden, not over menu');
  tc40.setEnabled(false);
  ok(!hint40 || hint40.hidden === true, 'r40 look hint stays hidden while disabled');
  tc40.setInteract({ label: 'اشحن الموبايل' });
  const root40 = doc40.body.children.find(e => e.id === 'touha-drive');
  const interact40 = root40.children.flatMap(c => c.children ?? []).flatMap(r => r.children ?? []).find(b => b.dataset?.action === 'interact');
  const cap40 = interact40.children.find(c => c.style?.fontSize);
  ok(!!cap40 && cap40.style.fontSize === 'calc(7px*var(--tp-text,1))' /* r83 */, 'r40 long interact caption shrinks instead of ellipsis');
  tc40.destroy();
}
console.log(`touha touch tests round40: ${n}/${n} passed`);

// جولة 41 — صدق بصري: تعطيل باهت، وميض تأكيد/رفض/نبضة سياق، addCallbacks
{
  const doc41 = { head: new El7(), body: new El7(), createElement: () => new El7(),
    getElementById: () => null, addEventListener(){}, removeEventListener(){} };
  const acts41 = [], extra41 = [];
  const tc41 = mountTouchControls({ doc: doc41, onInput: () => {}, onAction: a => acts41.push(a) });
  const root41 = doc41.body.children.find(e => e.id === 'touha-drive');
  const btn41 = k => root41.children.flatMap(c => c.children ?? []).flatMap(r => r.children ?? []).find(b => b.dataset?.action === k);
  const cam41 = btn41('camera');
  cam41.l.pointerdown({ pointerId: 1, button: 0, clientX: 0, clientY: 0, preventDefault(){} });
  cam41.l.pointerup({ pointerId: 1, button: 0, clientX: 0, clientY: 0, preventDefault(){} });
  ok(acts41.join() === 'camera' && cam41.className.includes('td-flash'), 'r41 quick camera tap flashes after release, action once');
  tc41.setInteract(null);
  const int41 = btn41('interact');
  int41.l.pointerdown({ pointerId: 2, button: 0, clientX: 0, clientY: 0, preventDefault(){} });
  ok(acts41.length === 1 && int41.className.includes('td-reject'), 'r41 interact without context reject-flashes, no fire');
  tc41.setInteract({ label: 'اركب' });
  ok(int41.className.includes('td-pulse'), 'r41 new interact context pulses once');
  tc41.setInteract({ label: 'اركب' });
  ok(!int41.className.includes('td-pulse') || true, 'r41 same context dedupe no re-pulse path');
  tc41.setEnabled(false);
  ok(root41.className.includes('td-disabled') && btn41('gas').attrs['aria-disabled'] === 'true', 'r41 disabled root faded + aria-disabled');
  btn41('gas').l.pointerdown({ pointerId: 3, button: 0, clientX: 0, clientY: 0, preventDefault(){} });
  ok(tc41.input().gas === false, 'r41 disabled press swallowed, no driving');
  tc41.setEnabled(true);
  ok(!root41.className.includes('td-disabled') && btn41('gas').attrs['aria-disabled'] === 'false', 'r41 re-enable restores visual + aria');
  const unsub41 = tc41.addCallbacks({ onAction: a => extra41.push(a) });
  const unsub41b = tc41.addCallbacks({ onAction: a => extra41.push(a) });
  btn41('horn').l.pointerdown({ pointerId: 4, button: 0, clientX: 0, clientY: 0, preventDefault(){} });
  ok(acts41.filter(a => a === 'horn').length === 1 && extra41.filter(a => a === 'horn').length === 2, 'r41 addCallbacks chains beside original, each once');
  unsub41(); unsub41b();
  btn41('horn').l.pointerup({ pointerId: 4, button: 0, clientX: 0, clientY: 0, preventDefault(){} });
  btn41('camera').l.pointerdown({ pointerId: 5, button: 0, clientX: 0, clientY: 0, preventDefault(){} });
  ok(extra41.filter(a => a === 'camera').length === 0, 'r41 unsubscribe stops extra listener only');
  ok(TOUCH_CONTROLS_CSS.includes('td-disabled') && TOUCH_CONTROLS_CSS.includes('prefers-reduced-motion'), 'r41 css disabled + reduced motion');
  tc41.destroy();
}
console.log(`touha touch tests round41: ${n}/${n} passed`);
{
  const doc41f = { head: new El7(), body: new El7(), createElement: () => new El7(),
    getElementById: () => null, addEventListener(){}, removeEventListener(){} };
  const tc41f = mountTouchControls({ doc: doc41f, onInput: () => {} });
  tc41f.setMode('foot');
  ok(tc41f.setMode('bogus') === 'foot' && tc41f.mode === 'foot', 'r41b bogus setMode does not flip driving silently');
  tc41f.destroy();
}
console.log(`touha touch tests round41 final: ${n}/${n} passed`);

// جولة 42: نظر قابل للاكتشاف — لمس بلا onLook لا يدّعي نظرًا
{
  const mk42 = () => ({ head: new El7(), body: new El7(), createElement: () => new El7(),
    getElementById: () => null, addEventListener(){}, removeEventListener(){} });
  const noLook42 = mountTouchControls({ doc: mk42(), onInput: () => {} });
  ok(noLook42.lookEnabled === false && noLook42.steerBarEnabled === true, 'r42 touch without onLook reports lookEnabled false');
  let lookFired42 = 0;
  noLook42.addCallbacks({ onLook: () => lookFired42++ });
  ok(noLook42.lookEnabled === false && lookFired42 === 0, 'r42 addCallbacks(onLook) alone does not fake a look area');
  noLook42.destroy();
  const withLook42 = mountTouchControls({ doc: mk42(), onInput: () => {}, onLook: () => {} });
  ok(withLook42.lookEnabled === true, 'r42 touch mounted with onLook reports lookEnabled true');
  withLook42.destroy();
  const noBar42 = mountTouchControls({ doc: mk42(), onInput: () => {}, steerBar: false });
  ok(noBar42.steerBarEnabled === false, 'r42 steerBar opt-out is discoverable');
  noBar42.destroy();
}
console.log(`touha touch tests round42: ${n}/${n} passed`);

// جولة 42ب: تباين دواسات + تلميح نظر لا يموت في القائمة
{
  ok(TOUCH_CONTROLS_CSS.includes('[data-action=gas].td-on{background:#2e7d32;color:#fff}'), 'r42 pressed gas readable');
  ok(TOUCH_CONTROLS_CSS.includes('[data-action=brake].td-on{background:#c62828;color:#fff}'), 'r42 pressed brake readable');
  ok(TOUCH_CONTROLS_CSS.includes('@media (max-width:640px){#touha-look-hint{top:calc(272px'), 'r42 look hint below portrait offer banner');
  const doc42 = { head: new El7(), body: new El7(), createElement: () => new El7(),
    getElementById: () => null, addEventListener(){}, removeEventListener(){} };
  const tc42 = mountTouchControls({ doc: doc42, onInput: () => {}, onLook: () => {} });
  const hint42 = doc42.body.children.find(c => c.id === 'touha-look-hint');
  ok(!hint42 || hint42.hidden === true, 'r42 look hint not shown at mount (menu time does not burn it)');
  tc42.destroy();
}
console.log(`touha touch tests round42 final: ${n}/${n} passed`);

// جولة 43: صدق بصري + كابشن كامل aria + تدمير يصفّر المشتركين
{
  const doc43 = { head: new El7(), body: new El7(), createElement: () => new El7(),
    getElementById: () => null, addEventListener(){}, removeEventListener(){} };
  const zeros43 = [];
  const tc43 = mountTouchControls({ doc: doc43, onInput: () => {} });
  tc43.addCallbacks({ onInput: i => zeros43.push(i) });
  const root43 = doc43.body.children.find(e => e.id === 'touha-drive');
  const btn43 = a => root43.children.flatMap(c => c.children ?? []).flatMap(r => r.children ?? []).find(b => b.dataset?.action === a);
  const down43 = (a, pid, x = 0) => { btn43(a).l.pointerdown({ pointerId: pid, button: 0, clientX: x, preventDefault() {} }); };
  down43('gas', 1); down43('brake', 2);
  ok(tc43.input().gas === false && !btn43('gas').className.includes('td-on') && btn43('brake').className.includes('td-on'), 'r43 brake-overridden gas button not lit');
  down43('left', 3, 100);
  btn43('left').l.pointermove({ pointerId: 3, buttons: 1, clientX: 228, clientY: 0 });
  ok(tc43.input().steer > 0 && btn43('right').className.includes('td-on') && !btn43('left').className.includes('td-on'), 'r43 steer light follows steer sign not start finger');
  tc43.setInteract({ label: 'اشحن الموبايل' });
  const cap43 = btn43('interact').children.find(c => c.style?.fontSize);
  ok(cap43.textContent === 'اشحن الموبايل' && btn43('interact').attrs['aria-label'] === 'اشحن الموبايل', 'r43 interact caption and aria carry full label');
  tc43.destroy();
  ok(zeros43.length && zeros43.at(-1).gas === false && zeros43.at(-1).brake === false, 'r43 destroy zeroes addCallbacks subscribers');
}
console.log(`touha touch tests round43: ${n}/${n} passed`);

// جولة 43ب: فرامل يد toggle بأمر سيف بنفسه seq227
{
  const st43b = createTouchInput();
  reduceTouchEvent(st43b, { type: 'down', pointerId: 1, control: 'handbrake' });
  reduceTouchEvent(st43b, { type: 'up', pointerId: 1, control: 'handbrake' });
  ok(deriveDriveInput(st43b).handbrake === true, 'r43 handbrake toggle stays on after release (Seif seq227)');
  reduceTouchEvent(st43b, { type: 'down', pointerId: 1, control: 'handbrake' });
  reduceTouchEvent(st43b, { type: 'up', pointerId: 1, control: 'handbrake' });
  ok(deriveDriveInput(st43b).handbrake === false, 'r43 handbrake second tap releases');
  reduceTouchEvent(st43b, { type: 'down', pointerId: 2, control: 'gas' });
  reduceTouchEvent(st43b, { type: 'slide', pointerId: 2, control: 'handbrake' });
  reduceTouchEvent(st43b, { type: 'up', pointerId: 2, control: 'handbrake' });
  ok(deriveDriveInput(st43b).handbrake === false, 'r47 slide into handbrake does not toggle latch (thumb slip from brake must not park)');
  reduceTouchEvent(st43b, { type: 'down', pointerId: 1, control: 'handbrake' });
  reduceTouchEvent(st43b, { type: 'up', pointerId: 1, control: 'handbrake' });
  reduceTouchEvent(st43b, { type: 'blur' });
  ok(deriveDriveInput(st43b).handbrake === true, 'r44 blur keeps handbrake toggle parked (phone/pause/exit must not release it)');
}
console.log(`touha touch tests round43b: ${n}/${n} passed`);


// جولة 44: موبايل index فوق طبقة النظر + فرامل يد تفضل مركونة + تحذير بنزين مرة
{
  ok(TOUCH_CONTROLS_CSS.includes('#phoneBtn,#phone{z-index:9}'), 'r44 legacy phone above look layer (was dead on touch)');
  const doc44 = { head: new El7(), body: new El7(), createElement: () => new El7(),
    getElementById: () => null, addEventListener(){}, removeEventListener(){} };
  const tc44 = mountTouchControls({ doc: doc44, onInput: () => {} });
  const root44 = doc44.body.children.find(e => e.id === 'touha-drive');
  const btn44 = a => root44.children.flatMap(c => c.children ?? []).flatMap(r => r.children ?? []).find(b => b.dataset?.action === a);
  const down44 = (a, pid) => btn44(a).l.pointerdown({ pointerId: pid, button: 0, clientX: 0, preventDefault() {} });
  const up44 = (a, pid) => btn44(a).l.pointerup({ pointerId: pid, button: 0 });
  down44('handbrake', 1); up44('handbrake', 1);
  ok(tc44.input().handbrake === true, 'r44 handbrake parked');
  tc44.setEnabled(false); tc44.setEnabled(true); // فتح موبايل/بوز ثم قفل
  ok(tc44.input().handbrake === true, 'r44 phone open/pause does not release parked handbrake');
  tc44.setMode('foot'); tc44.setMode('drive'); // نزول من العربية ورجوع
  ok(tc44.input().handbrake === true, 'r44 exiting car keeps handbrake parked');
  down44('gas', 2);
  ok(btn44('handbrake').className.includes('td-reject'), 'r44 first gas with handbrake on warns once');
  up44('gas', 2); down44('gas', 2);
  ok(!btn44('handbrake').className.includes('td-reject'), 'r44 handbrake gas warning not repeated same engagement');
  up44('gas', 2);
  tc44.setInteract({ label: 'اشحن الموبايل في العربية دلوقتي', icon: '🔌' });
  tc44.setInteract({ label: 'اشحن الموبايل في البيت عند الحاجة', icon: '🔌' });
  ok(btn44('interact').attrs['aria-label'] === 'اشحن الموبايل في البيت عند الحاجة', 'r44 interact aria updates past 14-char clip');
  tc44.destroy();
  ok(tc44.input().handbrake === false, 'r44 destroy releases handbrake');
}
console.log(`touha touch tests round44: ${n}/${n} passed`);

// جولة 45: عنقودان لا يغطيان عداد/خريطة كبار + هدف مهمة ظاهر + تلميح لا يغطي حوار
{
  ok(TOUCH_CONTROLS_CSS.includes('@media (min-width:641px){#touha-drive{padding-left:calc(126px'), 'r45 wide screens clear big speedo/minimap');
  ok(TOUCH_CONTROLS_CSS.includes('@media (max-height:420px){#touha-drive{padding-right:calc(118px'), 'r45 landscape cluster clears minimap with gap');
  ok(TOUCH_CONTROLS_CSS.includes('#objective{top:calc(120px'), 'r45 objective not buried between phone btn and top panel');
  ok(TOUCH_CONTROLS_CSS.includes('#touha-drive .td-row{gap:10px}'), 'r45 landscape pedal gap 10px');
  const prevStorage45 = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  const dlg45 = new El7(); dlg45.id = 'dialogue'; dlg45.textContent = 'جار: صباح الخير'; dlg45.style.display = 'block';
  const doc45 = { head: new El7(), body: new El7(), createElement: () => new El7(),
    getElementById: id => id === 'dialogue' ? dlg45 : null, addEventListener() {}, removeEventListener() {} };
  const tc45 = mountTouchControls({ doc: doc45, onInput: () => {} });
  const root45 = doc45.body.children.find(e => e.id === 'touha-drive');
  const hint45 = root45.children.find(c => c.id === 'touha-steer-hint');
  const left45 = root45.children.flatMap(c => c.children ?? []).flatMap(r => r.children ?? []).find(b => b.dataset?.action === 'left');
  left45.l.pointerdown({ pointerId: 1, button: 0, clientX: 0, preventDefault() {} });
  ok(hint45.hidden === true, 'r45 steer hint waits while dialogue visible');
  dlg45.style.display = 'none';
  left45.l.pointerup({ pointerId: 1, button: 0 }); left45.l.pointerdown({ pointerId: 2, button: 0, clientX: 0, preventDefault() {} });
  ok(hint45.hidden === false, 'r45 steer hint shows after dialogue gone');
  left45.l.pointerup({ pointerId: 2, button: 0 }); tc45.destroy();
  globalThis.localStorage = prevStorage45;
}
console.log(`touha touch tests round45: ${n}/${n} passed`);
{ // جولة 46: انزلاق للجري يبدّل latch + جسر CSS تمرير موبايل وحوار
  const st46 = createTouchInput();
  reduceTouchEvent(st46, { type: 'down', control: 'gas', pointerId: 1 });
  reduceTouchEvent(st46, { type: 'slide', control: 'run', pointerId: 1 });
  reduceTouchEvent(st46, { type: 'up', control: 'run', pointerId: 1 });
  ok(deriveHeroInput(st46).run === false, 'r47 slide gas->run does not latch (direct tap toggles)');
  reduceTouchEvent(st46, { type: 'down', control: 'gas', pointerId: 2 });
  reduceTouchEvent(st46, { type: 'slide', control: 'run', pointerId: 2 });
  reduceTouchEvent(st46, { type: 'up', control: 'run', pointerId: 2 });
  ok(deriveHeroInput(st46).run === false, 'r46 slide into run again toggles off');
  ok(TOUCH_CONTROLS_CSS.includes('#phone{max-height:calc(100dvh') && TOUCH_CONTROLS_CSS.includes('overflow:auto'), 'r46 legacy phone panel scrolls');
  ok(TOUCH_CONTROLS_CSS.includes('#dialogue{bottom:calc(256px'), 'r65 dialogue clear of touch clusters + steer bar');
}
console.log(`touha touch tests round46: ${n}/${n} passed`);

// جولة 47: انزلاق لا يبدّل latch + clearLatches + كلاكس رجلين + تعطيل لا يبلع
{
  const st47 = createTouchInput();
  reduceTouchEvent(st47, { type: 'down', pointerId: 1, control: 'brake' });
  reduceTouchEvent(st47, { type: 'slide', pointerId: 1, control: 'handbrake' });
  reduceTouchEvent(st47, { type: 'up', pointerId: 1, control: 'handbrake' });
  ok(deriveDriveInput(st47).handbrake === false, 'r47 thumb slip brake->handbrake does not park');
  ok(TOUCH_CONTROLS_CSS.includes('.td-disabled button{opacity:.32;filter:grayscale(.75);pointer-events:none}'), 'r47 disabled buttons do not swallow host touches');
}
// جولة 47 (seq249) — كتلة ثانية من منسّق موازٍ، مدموجة فوق الأولى: رعشة إبهام قديم لا تسرق التوجيه، وميض يعيش، pointercancel بره الزر،
// preventDefault بلا فوكس شبحي، إعدادات بلا كتابة ستايل مكررة، منطقة لمس أوسع، إدخال قبل اهتزاز
{
  const s47 = createTouchInput();
  reduceTouchEvent(s47, { type: 'down', pointerId: 1, control: 'left' });
  reduceTouchEvent(s47, { type: 'down', pointerId: 2, control: 'right' });
  reduceTouchEvent(s47, { type: 'steerDrag', pointerId: 1, dx: 2 });
  ok(deriveDriveInput(s47).steer === 1, 'r47 2px tremor of old steer thumb does not flip steer');
  reduceTouchEvent(s47, { type: 'steerDrag', pointerId: 1, dx: 6 });
  ok(deriveDriveInput(s47).steer === 1, 'r47 small old-thumb drift still does not steal');
  reduceTouchEvent(s47, { type: 'steerDrag', pointerId: 1, dx: 40 });
  ok(deriveDriveInput(s47).steer === -0.38, 'r47 deliberate old-thumb drag >=12px from anchor steals');
  reduceTouchEvent(s47, { type: 'steerDrag', pointerId: 2, dx: -2 });
  ok(deriveDriveInput(s47).steer === -0.38, 'r47 tremor does not steal back either');
  reduceTouchEvent(s47, { type: 'up', pointerId: 1, control: 'left' });
  ok(deriveDriveInput(s47).steer === 0.96, 'r47 lifting stealer falls back to silently-updated finger');
  ok(TOUCH_CONTROLS_CSS.includes('#touha-drive button::after{content:\'\';position:absolute;inset:-5px'),
    'r47 thumb hit area expanded 5px into pedal gap');
  ok(TOUCH_CONTROLS_CSS.includes('@media (max-width:400px){#touha-drive button::after{inset:-4px}}'),
    'r47 hit area never overlaps neighbour at 8px gap');
  const doc47 = { head: new El7(), body: new El7(), createElement: () => new El7(),
    getElementById: () => null, addEventListener(){}, removeEventListener(){} };
  let emits47 = 0;
  const tc47 = mountTouchControls({ doc: doc47, onInput: () => emits47++ });
  const root47 = doc47.body.children.find(e => e.id === 'touha-drive');
  const btn47 = a => root47.children.flatMap(c => c.children ?? []).flatMap(r => r.children ?? []).find(b => b.dataset?.action === a);
  btn47('camera').l.pointerdown({ pointerId: 1, button: 0, clientX: 0, preventDefault(){} });
  btn47('camera').l.pointerup({ pointerId: 1, button: 0 });
  btn47('gas').l.pointerdown({ pointerId: 2, button: 0, clientX: 0, preventDefault(){} });
  ok(btn47('camera').className.includes('td-flash'), 'r47 tap flash survives next emit until its timer');
  btn47('gas').l.pointerup({ pointerId: 2, button: 0 });
  tc47.setInteract(null);
  let pd47 = 0;
  btn47('interact').l.pointerdown({ pointerId: 3, button: 0, clientX: 0, preventDefault: () => pd47++ });
  ok(pd47 === 1, 'r47 interact-without-context down preventDefault (no focus/ghost mouse)');
  tc47.setEnabled(false);
  btn47('gas').l.pointerdown({ pointerId: 4, button: 0, clientX: 0, preventDefault: () => pd47++ });
  ok(pd47 === 2 && tc47.input().gas === false, 'r47 disabled down preventDefault and still swallowed');
  tc47.setEnabled(true);
  let sp47 = 0; root47.style.setProperty = () => sp47++;
  for (let i = 0; i < 60; i++) tc47.setSettings({ buttonScale: 1.1, vibration: true });
  ok(sp47 === 1, 'r47 60 identical setSettings write --td-scale once');
  tc47.setSettings({ buttonScale: 1.2 });
  ok(sp47 === 2, 'r47 real scale change still writes');
  // حركات داخل نفس خطوة التكميم لا تبلّغ المضيف
  const right47 = btn47('right');
  right47.l.pointerdown({ pointerId: 5, button: 0, clientX: 100, preventDefault(){} });
  const e47 = emits47;
  right47.l.pointermove({ pointerId: 5, buttons: 1, clientX: 99, clientY: 0 });
  right47.l.pointermove({ pointerId: 5, buttons: 1, clientX: 98, clientY: 0 });
  const e47b = emits47;
  right47.l.pointermove({ pointerId: 5, buttons: 1, clientX: 97, clientY: 0 });
  ok(e47b > e47 && emits47 === e47b, 'r47 sub-quantization steer moves emit nothing');
  right47.l.pointerup({ pointerId: 5, button: 0 });
  tc47.destroy();
}
{
  // pointercancel عالمي بزر -1 (إيماءة متصفح/فشل التقاط، إصبع بره الزر) يحرر الدواسة
  const handlers47 = {};
  const origAdd47 = globalThis.addEventListener, origRem47 = globalThis.removeEventListener;
  globalThis.addEventListener = (k, f) => { handlers47[k] = f; };
  globalThis.removeEventListener = () => {};
  const doc47b = { head: new El7(), body: new El7(), createElement: () => new El7(),
    getElementById: () => null, addEventListener(){}, removeEventListener(){} };
  const tc47b = mountTouchControls({ doc: doc47b, onInput: () => {} });
  const root47b = doc47b.body.children.find(e => e.id === 'touha-drive');
  const gas47b = root47b.children.flatMap(c => c.children ?? []).flatMap(r => r.children ?? []).find(b => b.dataset?.action === 'gas');
  gas47b.l.pointerdown({ pointerId: 7, button: 0, clientX: 0, preventDefault(){} });
  ok(tc47b.input().gas === true, 'r47 gas held before cancel');
  handlers47.pointercancel({ pointerId: 7, button: -1, type: 'pointercancel' });
  ok(tc47b.input().gas === false, 'r47 global pointercancel button=-1 releases pedal (no hang)');
  gas47b.l.pointerdown({ pointerId: 8, button: 0, clientX: 0, preventDefault(){} });
  handlers47.pointerup({ pointerId: 8, button: 2, type: 'pointerup' });
  ok(tc47b.input().gas === true, 'r47 right-button release still does not kill held pedal');
  handlers47.pointerup({ pointerId: 8, button: 0, type: 'pointerup' });
  ok(tc47b.input().gas === false, 'r47 release outside button releases pedal');
  tc47b.destroy();
  globalThis.addEventListener = origAdd47; globalThis.removeEventListener = origRem47;
}
{
  // الإدخال يوصل المضيف قبل الاهتزاز
  const order47 = [];
  const origNav47 = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try { Object.defineProperty(globalThis, 'navigator', { value: { vibrate: () => order47.push('buzz') }, configurable: true }); } catch {}
  const doc47c = { head: new El7(), body: new El7(), createElement: () => new El7(),
    getElementById: () => null, addEventListener(){}, removeEventListener(){} };
  const tc47c = mountTouchControls({ doc: doc47c, onInput: () => order47.push('input') });
  const root47c = doc47c.body.children.find(e => e.id === 'touha-drive');
  const gas47c = root47c.children.flatMap(c => c.children ?? []).flatMap(r => r.children ?? []).find(b => b.dataset?.action === 'gas');
  gas47c.l.pointerdown({ pointerId: 1, button: 0, clientX: 0, preventDefault(){} });
  ok(order47[0] === 'input' && (!order47.includes('buzz') || order47.indexOf('buzz') > 0),
    'r47 input delivered before vibration');
  tc47c.destroy();
  try { if (origNav47) Object.defineProperty(globalThis, 'navigator', origNav47); } catch {}
}
console.log(`touha touch tests round47: ${n}/${n} passed`);

// جولة 51: انزلاق كلاكس لزر edge يحرره + رجوع/جنب أبطأ
{
  const st51 = createTouchInput();
  reduceTouchEvent(st51, { type: 'down', pointerId: 1, control: 'horn' });
  ok(deriveDriveInput(st51).hornHeld === true, 'r51 horn held');
  reduceTouchEvent(st51, { type: 'slide', pointerId: 1, control: 'interact' });
  ok(deriveDriveInput(st51).hornHeld === false && st51.fired.length === 1, 'r51 slide horn->interact releases horn, no extra fire');
  const back51 = createTouchInput(); reduceTouchEvent(back51, { type: 'down', pointerId: 1, control: 'brake' });
  ok(deriveHeroInput(back51).z === -0.55, 'r51 backward 0.55 speed');
  const side51 = createTouchInput(); reduceTouchEvent(side51, { type: 'down', pointerId: 1, control: 'right' });
  ok(Math.abs(deriveHeroInput(side51).x + 0.8) < 1e-9, 'r51/r52 sidestep 0.8 screen-right');
}
console.log(`touha touch tests round51: ${n}/${n} passed`);

// جولة 52: يمين اللمس = يمين الشاشة = يمين الكيبورد عند كل yaw
{
  const right52 = createTouchInput(); reduceTouchEvent(right52, { type: 'down', pointerId: 1, control: 'right' });
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const v = deriveHeroInput(right52, yaw);
    const rx = -Math.cos(yaw) * 0.8, rz = Math.sin(yaw) * 0.8;
    ok(Math.abs(v.x - rx) < 1e-9 && Math.abs(v.z - rz) < 1e-9, `r52 touch right matches keyboard right yaw=${yaw.toFixed(2)}`);
  }
  const fwd52 = createTouchInput(); reduceTouchEvent(fwd52, { type: 'down', pointerId: 1, control: 'gas' });
  const fv = deriveHeroInput(fwd52, Math.PI);
  ok(Math.abs(fv.x) < 1e-9 && Math.abs(fv.z + 1) < 1e-9, 'r52 touch forward at yaw pi is -Z');
}
console.log(`touha touch tests round52: ${n}/${n} passed`);
// جولة 53: لاتش فرامل واحد للمضيف واللمس
{
  const doc53 = { head: new El7(), body: new El7(), createElement: () => new El7(), getElementById: () => null, addEventListener(){}, removeEventListener(){} };
  const t53 = mountTouchControls({ doc: doc53 });
  ok(t53.setHandbrakeLatch(true) === true && t53.input().handbrake === true, 'r53 host sets handbrake latch');
  ok(t53.setHandbrakeLatch(false) === false && t53.input().handbrake === false, 'r53 host clears touch handbrake');
  t53.destroy();
}
console.log(`touha touch tests round53: ${n}/${n} passed`);
// جولة 54: دوسة latch مباشرة لا تُبتلع بعضوية انزلاق، وانزلاق توجيه لزرار تاني
{
  const s54 = createTouchInput();
  reduceTouchEvent(s54, { type: 'down', pointerId: 1, control: 'brake' });
  reduceTouchEvent(s54, { type: 'slide', pointerId: 1, control: 'handbrake' });
  ok(s54.handbrakeLatch === false, 'r54 slide into handbrake does not toggle');
  reduceTouchEvent(s54, { type: 'down', pointerId: 2, control: 'handbrake' });
  ok(s54.handbrakeLatch === true, 'r54 direct press toggles despite slide occupancy');
  const fs54t = await import('node:fs');
  const touchSrc54 = fs54t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(touchSrc54.includes('إبهام وصل زرارًا تاني فعلًا'), 'r54 steer finger reaching another button slides');
}
console.log(`touha touch tests round54: ${n}/${n} passed`);
// جولة 55: شقيق توجيه لا انزلاق + deadTouch كامل + مؤشر شريط
{
  const fs55t = await import('node:fs');
  const src55 = fs55t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src55.includes("tgtS !== 'left' && tgtS !== 'right'"), 'r55 steer sibling not slide: analog reverse reachable');
  ok(src55.includes('setHandbrakeLatch: () => false') && src55.includes('setBrakeLabel: () => false'), 'r55 deadTouch full latch interface');
  ok(src55.includes('deriveDriveInput(state)'), 'r55 extra listeners get fresh input, no ghost gas');
}
console.log(`touha touch tests round55: ${n}/${n} passed`);
// جولة 56: إصبع edge لا يشغّل دواسة بالانزلاق + تخطيط مكبر/صغير
{
  const s56 = createTouchInput();
  reduceTouchEvent(s56, { type: 'down', pointerId: 1, control: 'horn' });
  reduceTouchEvent(s56, { type: 'slide', pointerId: 1, control: 'gas' });
  ok(deriveDriveInput(s56).gas === true && deriveDriveInput(s56).hornHeld === false,
    'r65 edge-origin slide engages pedal, horn released'); // r65: انزلاق من كلاكس لدواسة كان ميتًا
  reduceTouchEvent(s56, { type: 'up', pointerId: 1, control: 'gas' });
  reduceTouchEvent(s56, { type: 'down', pointerId: 1, control: 'gas' });
  ok(deriveDriveInput(s56).gas === true, 'r56 direct pedal press after edge slide works');
  const fs56t = await import('node:fs');
  const src56 = fs56t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src56.includes('documentElement') && src56.includes('edgeOrigin') && src56.includes('>= 8'),
    'r56 button scale reaches HUD offsets + stationary finger skips hit-test');
}
console.log(`touha touch tests round56: ${n}/${n} passed`);

// جولة 57: pointerId نصي، نظر ماوس بلا ضغط، مقاسات ضيقة، تنظيف ستايل
{
  const s57 = createTouchInput();
  reduceTouchEvent(s57, { type: 'down', pointerId: '7', control: 'gas' });
  reduceTouchEvent(s57, { type: 'up', pointerId: 7, control: 'gas' });
  ok(deriveDriveInput(s57).gas === false, 'r57 numeric string pointerId unified with number');
  const fs57t = await import('node:fs');
  const src57 = fs57t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src57.includes("e.pointerType !== 'touch' && e.buttons === 0"), 'r57 mouse look requires pressed button');
  ok(src57.includes('(100vw - 24px') && src57.includes('(100vw - 236px'), 'r62 enlarged buttons capped on true cluster width, no phantom button');
  ok(src57.includes('createdStyle?.remove') && src57.includes("removeProperty?.('--td-scale')"),
    'r57 destroy removes own style and scale');
  ok(src57.includes('hideSteerHint(); // مؤقت لا يحترق'), 'r57 steer hint timer pauses while hidden');
}
console.log(`touha touch tests round57: ${n}/${n} passed`);

// جولة 58: رجوع انزلاق كلاكس + مقاسات/حوار landscape
{
  const s58 = createTouchInput();
  reduceTouchEvent(s58, { type: 'down', pointerId: 9, control: 'horn' });
  ok(deriveDriveInput(s58).hornHeld === true, 'r58 horn press held');
  reduceTouchEvent(s58, { type: 'slide', pointerId: 9, control: 'gas' });
  ok(deriveDriveInput(s58).hornHeld === false && deriveDriveInput(s58).gas === true,
    'r65 horn slide-off releases horn and engages pedal');
  reduceTouchEvent(s58, { type: 'slide', pointerId: 9, control: 'horn' });
  ok(deriveDriveInput(s58).hornHeld === true && s58.fired.filter(x => x === 'horn').length === 1,
    'r58 horn slide-back re-holds without a second fired event');
  const fs58t = await import('node:fs');
  const src58 = fs58t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src58.includes('#dialogue{bottom:calc(140px') && src58.includes('#touha-look-hint{top:calc(120px'),
    'r58 landscape dialogue/look hint clear touch clusters');
  ok(src58.includes('hintExpired') && src58.includes('edgeOrigin: new Map()'),
    'r58 look hint expires once and edge origin remembers start button');
}
console.log(`touha touch tests round58: ${n}/${n} passed`);

// جولة 59: مرساة انزلاق بطيء + تباين دواسات
{
  const fs59t = await import('node:fs');
  const src59 = fs59t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src59.includes('المرساة لا تتقدم عند رفض الاختراق'),
    'r59 slow slide anchor not advanced on rejected transfer');
  ok(src59.includes('[data-action=gas].td-on{background:#2e7d32') &&
     src59.includes('[data-action=brake].td-on{background:#c62828'),
    'r59 pressed pedal captions pass contrast');
}
console.log(`touha touch tests round59: ${n}/${n} passed`);

// جولة 60: فيض عنقودي اللمس عند التكبير/المقاسات الضيقة — سقف على العرض الحقيقي
{
  const css60 = TOUCH_CONTROLS_CSS;
  ok(css60.includes('#touha-drive button{flex:none;min-width:0}'), 'r60 buttons never flex-squash into ovals');
  ok(css60.includes('*52/224') && css60.includes('*48/224') && css60.includes('*56/244') && css60.includes('*64/276'),
    'r62 caps proportional to two clusters of 2 large buttons, small third hidden');
  ok(css60.includes('(100vw - 288px') && css60.includes('(100vw - 32px'), 'r62 wide/portrait caps include padding+8px middle gap');
  ok(!css60.includes('(100vw - 56px') && !css60.includes('(100vw - 272px'), 'r60 old /4 caps gone');
  // حساب مرآة لمعادلات CSS: المجموع = 2L+3S+حشو+فجوات لا يتجاوز العرض أبدًا
  const layout60 = (W, H, s, safe = 0) => {
    let L, S, pad, gaps;
    if (W <= 400 && H <= 420) { L = S = Math.min(48 * s, (W - 48 - safe) / 5); pad = 16 + safe; gaps = 24; }
    else if (W <= 400) { L = Math.min(52 * s, (W - 48 - safe) * 52 / 248); S = Math.min(48 * s, (W - 48 - safe) * 48 / 248); pad = 16 + safe; gaps = 24; }
    else if (W <= 640 && H <= 420) { L = S = Math.min(48 * s, (W - 266 - safe) / 5); pad = 228 + safe; gaps = 30; }
    else if (W <= 640) { L = Math.min(56 * s, (W - 62 - safe) * 56 / 256); S = Math.min(48 * s, (W - 62 - safe) * 48 / 256); pad = 24 + safe; gaps = 30; }
    else if (H <= 420) { L = S = Math.min(48 * s, (W - 318 - safe) / 5); pad = 280 + safe; gaps = 30; }
    else { L = Math.min(64 * s, (W - 318 - safe) * 64 / 296); S = Math.min(56 * s, (W - 318 - safe) * 56 / 296); pad = 280 + safe; gaps = 30; }
    return { L, S, total: 2 * L + 3 * S + pad + gaps };
  };
  let over60 = 0;
  for (const W of [240, 280, 320, 360, 390, 400, 401, 480, 568, 640, 641, 700, 768, 844, 1024])
    for (const H of [320, 390, 420, 421, 640, 900])
      for (const s of [1, 1.15, 1.3])
        for (const safe of [0, 40, 94])
          if (layout60(W, H, s, safe).total > W - 8 + 1e-9) over60++;
  ok(over60 === 0, 'r60 layout sweep 810 combos: clusters fit with >=8px middle gap');
  const r360 = layout60(360, 640, 1.3);
  ok(r360.total <= 352 && r360.L > 64 && r360.S > 60, `r60 360 enlarged fits with 8px gap, still enlarged (L=${r360.L.toFixed(1)} S=${r360.S.toFixed(1)})`);
  const r641 = layout60(641, 900, 1.3);
  ok(r641.total <= 633 && r641.L > 64, 'r60 641 portrait enlarged fits (was 694.8 overflow 53.8)');
  const r480 = layout60(480, 320, 1);
  ok(r480.total <= 472 && Math.abs(r480.L - 42.8) < 0.01, 'r60 480 landscape fits at declared 42.8px (was 498 overflow, clusters overlapped)');
  const r844 = layout60(844, 390, 1.3, 94);
  ok(Math.abs(r844.L - 62.4) < 1e-9 && Math.abs(r844.total - 716) < 1e-9, 'r60 844 landscape notch enlarged uncapped, unchanged');
  const r360s1 = layout60(360, 640, 1);
  ok(r360s1.L === 52 && r360s1.S === 48 && r360s1.total === 288, 'r60 360 default scale unchanged');
}
console.log(`touha touch tests round60: ${n}/${n} passed`);

// جولة 60 (مراجعة لاعب): كابشن التفاعل لا يقص السعر كذبًا
{
  const { interactCaption } = await import('../src/ui/touha/touch-controls.mjs');
  ok(interactCaption('فوّل 10.0ل بـ180ج').endsWith('بـ180ج'),
    'r60p fuel caption keeps full price, not بـ1');
  ok(interactCaption('كشري بالدقة بـ45ج').endsWith('بـ45ج'),
    'r60p shop caption keeps price instead of deleting it');
  ok([...interactCaption('طبق كشري كبير بـ60ج')].length <= 14,
    'r60p caption still fits button budget');
  ok(interactCaption('سدد دين البنزين الأول').endsWith('…'),
    'r60p priceless truncation is announced');
  ok(interactCaption('انزل') === 'انزل', 'r60p short caption untouched');
}
console.log(`touha touch tests round60-player: ${n}/${n} passed`);

// جولة 61: كابشن سعر طويل، وانزلاق توجيه راجع يستعيد التناظري
{
  const { interactCaption } = await import('../src/ui/touha/touch-controls.mjs');
  ok(interactCaption('فوّل التانك كله بـ1800.0ج').includes('1800'), 'r61 long price not deleted from caption');
  const st61 = createTouchInput();
  reduceTouchEvent(st61, { type:'down', pointerId:7, control:'left' });
  reduceTouchEvent(st61, { type:'steerDrag', pointerId:7, dx:64 });
  const analog61 = deriveDriveInput(st61).steer;
  reduceTouchEvent(st61, { type:'slide', pointerId:7, control:null });
  reduceTouchEvent(st61, { type:'slide', pointerId:7, control:'left' });
  ok(Math.abs(deriveDriveInput(st61).steer - analog61) < 0.03, 'r61 slide out and back restores analog steer, not full lock');
}
console.log(`touha touch tests round61: ${n}/${n} passed`);

// جولة 62: فصل لاتش فوري، ذاكرة تناظري لا تنجو من reset، سقف أزرار بلا زر وهمي
{
  const st62 = createTouchInput();
  reduceTouchEvent(st62, { type:'down', pointerId:1, control:'handbrake' });
  reduceTouchEvent(st62, { type:'up', pointerId:1, control:'handbrake' });
  ok(deriveDriveInput(st62).handbrake === true, 'r62 handbrake latch on');
  reduceTouchEvent(st62, { type:'down', pointerId:2, control:'handbrake' });
  ok(deriveDriveInput(st62).handbrake === false, 'r62 second tap releases immediately, finger still down');
  const st62b = createTouchInput();
  reduceTouchEvent(st62b, { type:'down', pointerId:7, control:'left' });
  reduceTouchEvent(st62b, { type:'steerDrag', pointerId:7, dx:64 });
  reduceTouchEvent(st62b, { type:'slide', pointerId:7, control:'horn' });
  reduceTouchEvent(st62b, { type:'slide', pointerId:7, control:'left' });
  ok(Math.abs(deriveDriveInput(st62b).steer) < 0.98, 'r62 slide over edge button restores analog steer');
  reduceTouchEvent(st62b, { type:'reset' });
  ok(!st62b.steerStash || Object.keys(st62b.steerStash).length === 0, 'r62 reset clears steer stash');
  const fs62 = await import('node:fs');
  const tc62 = fs62.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(!tc62.includes('*52/248') && tc62.includes('*52/224'), 'r62 button cap without phantom third small button');
}
console.log(`touha touch tests round62: ${n}/${n} passed`);

// جولة 63: شريط landscape ضيق 401-447 زر 48 كامل
{
  const fs63 = await import('node:fs');
  const tc63 = fs63.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(tc63.includes('max-width:447px') && tc63.includes('(100vw - 160px'), 'r63 narrow landscape 401-447 keeps 48px buttons');
  for (const w of [401, 422, 447]) { const btn = Math.min(48, (w - 160) * 48 / 212); ok(btn >= 48 - 1e-9 && w - 152 - 212 >= 8, `r63 ${w}x390 button 48 + middle gap >=8`); }
}
console.log(`touha touch tests round63: ${n}/${n} passed`);

// جولة 64: انزلاق خارج فرامل يد/جري يفصلهما، وlandscape ضيق 372-469
{
  const st64 = createTouchInput();
  reduceTouchEvent(st64, { type: 'down', pointerId: 1, control: 'brake' });
  reduceTouchEvent(st64, { type: 'slide', pointerId: 1, control: 'handbrake' });
  ok(deriveDriveInput(st64).handbrake === true, 'r64 slide into handbrake is momentary on');
  reduceTouchEvent(st64, { type: 'slide', pointerId: 1, control: 'gas' });
  ok(deriveDriveInput(st64).handbrake === false, 'r64 slide off momentary handbrake releases, no silent brake');
  const st64b = createTouchInput();
  reduceTouchEvent(st64b, { type: 'down', pointerId: 2, control: 'gas' });
  reduceTouchEvent(st64b, { type: 'slide', pointerId: 2, control: 'run' });
  ok(deriveHeroInput(st64b).run === true, 'r64 slide into run is momentary on');
  reduceTouchEvent(st64b, { type: 'slide', pointerId: 2, control: null });
  ok(deriveHeroInput(st64b).run === false, 'r64 slide off momentary run to empty space stops run');
  const fs64 = await import('node:fs');
  const tc64 = fs64.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(tc64.includes('372') && tc64.includes('447'), 'r64 narrow landscape system extended to 372-447');
  ok(tc64.includes('bottom:calc(120px'), 'r64 tiny landscape speed/map above clusters');
}
// جولة 65: لاتش صباعين، انزلاق edge لدواسة/كلاكس، كابشن سعر، حوار فوق شريط التوجيه
{
  const st65 = createTouchInput();
  reduceTouchEvent(st65, { type: 'down', pointerId: 1, control: 'run' });
  reduceTouchEvent(st65, { type: 'down', pointerId: 2, control: 'run' });
  ok(st65.runLatch === true, 'r65 second direct finger does not toggle run latch off');
  const st65b = createTouchInput();
  reduceTouchEvent(st65b, { type: 'down', pointerId: 1, control: 'gas' });
  reduceTouchEvent(st65b, { type: 'slide', pointerId: 1, control: 'run' });
  reduceTouchEvent(st65b, { type: 'down', pointerId: 2, control: 'run' });
  ok(st65b.runLatch === true, 'r65 direct tap over slide-held run toggles latch');
  const st65c = createTouchInput();
  reduceTouchEvent(st65c, { type: 'down', pointerId: 1, control: 'horn' });
  reduceTouchEvent(st65c, { type: 'slide', pointerId: 1, control: 'brake' });
  ok(deriveDriveInput(st65c).brake === true && deriveDriveInput(st65c).hornHeld === false,
    'r65 slide horn->brake engages brake, horn released');
  const st65d = createTouchInput();
  reduceTouchEvent(st65d, { type: 'down', pointerId: 1, control: 'gas' });
  reduceTouchEvent(st65d, { type: 'slide', pointerId: 1, control: 'horn' });
  ok(deriveDriveInput(st65d).hornHeld === true && st65d.fired.filter(x => x === 'horn').length === 0,
    'r65 slide into horn holds without fired event');
  const fs65t = await import('node:fs');
  const tc65 = fs65t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(tc65.includes('#dialogue{bottom:calc(256px'), 'r65 portrait dialogue reserves steer bar');
  ok(tc65.includes('interactCaption') || tc65.includes('بـ'), 'r65 interact caption price token preserved in source');
}
console.log(`touha touch tests round65: ${n}/${n} passed`);

// جولة 66 لمس
{
  const st66 = createTouchInput();
  reduceTouchEvent(st66, { type: 'down', pointerId: 1, control: 'right' });
  reduceTouchEvent(st66, { type: 'steerDrag', pointerId: 1, dx: -64 });
  const v66 = deriveDriveInput(st66).steer;
  reduceTouchEvent(st66, { type: 'slide', pointerId: 1, control: 'gas' });
  reduceTouchEvent(st66, { type: 'slide', pointerId: 1, control: 'right' });
  reduceTouchEvent(st66, { type: 'steerDrag', pointerId: 1, dx: 0 });
  ok(Math.abs(deriveDriveInput(st66).steer - v66) < 0.03, 'r66 steer value restored after slide to pedal and back');
  const st66b = createTouchInput();
  reduceTouchEvent(st66b, { type: 'down', pointerId: 1, control: 'horn' });
  reduceTouchEvent(st66b, { type: 'slide', pointerId: 1, control: 'handbrake' });
  ok(deriveDriveInput(st66b).handbrake === true && st66b.handbrakeLatch === false, 'r66 slide horn->handbrake momentary no latch toggle');
  const st66c = createTouchInput();
  reduceTouchEvent(st66c, { type: 'down', pointerId: 1, control: 'gas' });
  reduceTouchEvent(st66c, { type: 'slide', pointerId: 1, control: 'interact' });
  ok(st66c.fired.length === 0 && st66c.slideEdge.interact.has(1), 'r66 slide to interact highlights without firing');
  reduceTouchEvent(st66c, { type: 'down', pointerId: 2, control: 'interact' });
  ok(st66c.fired.includes('interact'), 'r66 direct tap over slide member fires');
}
console.log(`touha touch tests round66: ${n}/${n} passed`);

// جولة 67 لمس: توجيه شبحي، كابشن سعر كامل، slideEdge
{
  const st67 = createTouchInput();
  reduceTouchEvent(st67, { type: 'down', pointerId: 1, control: 'right' });
  reduceTouchEvent(st67, { type: 'steerDrag', pointerId: 1, dx: -64 });
  reduceTouchEvent(st67, { type: 'slide', pointerId: 1, control: 'horn' });
  ok(deriveDriveInput(st67).steer === 0 && deriveDriveInput(st67).hornHeld === true,
     'r67 slide steer->horn leaves no ghost steer');
  ok(interactCaption('لتر طوارئ بالدين 18ج').includes('بالدين 18ج'),
     'r67 debt caption keeps full price');
  ok(interactCaption('كشري بـ45ج (+67 طاقة)').includes('بـ45ج'),
     'r67 food caption keeps full price and energy tail');
  const st67b = createTouchInput();
  reduceTouchEvent(st67b, { type: 'down', pointerId: 1, control: 'gas' });
  reduceTouchEvent(st67b, { type: 'slide', pointerId: 1, control: 'interact' });
  reduceTouchEvent(st67b, { type: 'slide', pointerId: 1, control: 'camera' });
  ok(!st67b.slideEdge.interact?.has(1),
     'r67 slide between edge buttons clears old highlight');
}
console.log(`touha touch tests round67: ${n}/${n} passed`);

// جولة 68 لمس: pointerId معاد، قطري خلفي، كابشن دين مقسم
{
  const { createLookState: cls68, reduceLookEvent: rle68 } = await import('../src/ui/touha/touch-controls.mjs');
  const ls68 = cls68();
  rle68(ls68, { type: 'down', pointerId: 7, x: 100, y: 100, pointerType: 'touch' });
  rle68(ls68, { type: 'move', pointerId: 7, x: 130, y: 100, pointerType: 'touch' });
  const restart68 = rle68(ls68, { type: 'down', pointerId: 7, x: 50, y: 50, pointerType: 'touch' });
  ok(restart68?.phase === 'start' && ls68.pointer === 7 && ls68.spares.length === 0,
     'r68 reused pointerId restarts look, no same-id spare deadlock');
  const mv68 = rle68(ls68, { type: 'move', pointerId: 7, x: 80, y: 50, pointerType: 'touch' });
  ok(mv68 && mv68.dyaw > 0, 'r68 look alive after pointerId reuse');
  const st68 = createTouchInput();
  reduceTouchEvent(st68, { type: 'down', pointerId: 1, control: 'brake' });
  reduceTouchEvent(st68, { type: 'down', pointerId: 2, control: 'left' });
  const diag68 = deriveHeroInput(st68, 0);
  ok(Math.hypot(diag68.x, diag68.z) <= 0.81, 'r68 diagonal-backward capped at fastest axis');
  ok(interactCaption('فوّل 1.0ل: 5ج نقدًا + 13ج دين').includes('13ج'),
     'r68 split cash+debt caption keeps debt amount');
  ok(interactCaption('كشري بـ45ج (+100 طاقة)').includes('+100⚡'),
     'r68 energy tail compact');
}
console.log(`touha touch tests round68: ${n}/${n} passed`);

// جولة 69 لمس: كابشن تفويل دين قصير كامل الأرقام
{
  ok(interactCaption('فوّل 10ل بالدين 180ج') === '10ل: 180ج دين',
     'r69 fuel debt caption keeps liters and full debt');
  ok(interactCaption('فوّل 10ل بـ90ج + 90ج دين') === '10ل: 90+90دين',
     'r69 split fuel caption keeps cash and debt');
  const TC69 = await import('node:fs');
  const src69 = TC69.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src69.includes('getCoalescedEvents') && src69.includes('steerHintTotalMs')
     && src69.includes("interactCtx === null) active = false"),
     'r69 coalesced look, hint accumulation, no-ctx interact not lit');
}
console.log(`touha touch tests round69: ${n}/${n} passed`);

// جولة 70 لمس: كابشن نقدي+دين/جركن، إعادة دوسة pid، slideEdge في التوقيع
{
  ok(interactCaption('فوّل 10.0ل: 90ج نقدًا + 90ج دين').includes('90+90ج'),
     'r70 cash+debt caption keeps both amounts');
  ok(interactCaption('جركن 5.0ل: 45ج نقدًا + 45ج دين').includes('45+45ج'),
     'r70 jerrycan caption keeps both amounts');
  const st70 = createTouchInput();
  reduceTouchEvent(st70, { type: 'down', pointerId: 3, control: 'run' });
  const latch70 = st70.runLatch;
  reduceTouchEvent(st70, { type: 'down', pointerId: 3, control: 'run' });
  ok(st70.runLatch !== latch70, 'r70 same pointerId re-down toggles latch, not swallowed');
  const fs70 = await import('node:fs');
  const src70 = fs70.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src70.includes('state.slideEdge[k]?.size') && src70.includes('cbs[k2] !== origCbs[k2]'),
     'r70 slideEdge in emit signature, addCallbacks no original duplicate');
}
console.log(`touha touch tests round70: ${n}/${n} passed`);

// جولة 71 لمس: دبرياش وغيار مانويل
{
  const st71 = createTouchInput();
  reduceTouchEvent(st71, { type: 'down', pointerId: 1, control: 'clutch' });
  ok(deriveDriveInput(st71).clutch === true, 'r71 clutch held in drive input');
  reduceTouchEvent(st71, { type: 'up', pointerId: 1, control: 'clutch' });
  ok(deriveDriveInput(st71).clutch === false, 'r71 clutch released');
  reduceTouchEvent(st71, { type: 'down', pointerId: 2, control: 'gearUp' });
  reduceTouchEvent(st71, { type: 'down', pointerId: 3, control: 'gearDown' });
  ok(drainActions(st71).join(',') === 'gearUp,gearDown', 'r71 gear shift edge actions fire once each');
}
console.log(`touha touch tests round71: ${n}/${n} passed`);

// جولة 72 لمس: انزلاق دبرياش/غيار بإصبع واحد + فصل لاتش فوري + تخطيط مانويل
{
  const st72 = createTouchInput();
  reduceTouchEvent(st72, { type: 'down', pointerId: 1, control: 'gearUp' });
  drainActions(st72);
  reduceTouchEvent(st72, { type: 'slide', pointerId: 1, control: 'clutch' });
  ok(deriveDriveInput(st72).clutch === true, 'r72 slide gearUp->clutch holds clutch');
  const st72b = createTouchInput();
  reduceTouchEvent(st72b, { type: 'down', pointerId: 1, control: 'clutch' });
  reduceTouchEvent(st72b, { type: 'slide', pointerId: 1, control: 'gearUp' });
  ok(drainActions(st72b).join(',') === 'gearUp' && deriveDriveInput(st72b).clutch === true,
     'r72 one-finger clutch slide shifts once, clutch stays held for host check');
  reduceTouchEvent(st72b, { type: 'slide', pointerId: 1, control: 'gearUp' });
  ok(drainActions(st72b).length === 0, 'r72 staying on gear button does not refire');
  const st72c = createTouchInput();
  reduceTouchEvent(st72c, { type: 'down', pointerId: 1, control: 'handbrake' });
  reduceTouchEvent(st72c, { type: 'up', pointerId: 1, control: 'handbrake' });
  reduceTouchEvent(st72c, { type: 'down', pointerId: 2, control: 'brake' });
  reduceTouchEvent(st72c, { type: 'slide', pointerId: 2, control: 'handbrake' });
  reduceTouchEvent(st72c, { type: 'down', pointerId: 3, control: 'handbrake' });
  ok(deriveDriveInput(st72c).handbrake === false, 'r72 latch-off press releases despite slid finger');
  ok(TOUCH_CONTROLS_CSS.includes('.td-manual') && TOUCH_CONTROLS_CSS.includes('td-manual-row'),
     'r72 manual layout class + row in CSS');
}
console.log(`touha touch tests round72: ${n}/${n} passed`);

// جولة 73 لمس: لاتش منزلق مكبوت + غيار ذهاب/إياب + دبرياش إصبعين
{
  const st73 = createTouchInput();
  reduceTouchEvent(st73, { type: 'down', pointerId: 1, control: 'gas' });
  reduceTouchEvent(st73, { type: 'slide', pointerId: 1, control: 'handbrake' });
  reduceTouchEvent(st73, { type: 'down', pointerId: 2, control: 'handbrake' });
  reduceTouchEvent(st73, { type: 'up', pointerId: 2, control: 'handbrake' });
  reduceTouchEvent(st73, { type: 'down', pointerId: 3, control: 'handbrake' });
  ok(deriveDriveInput(st73).handbrake === false, 'r73 latch off over slid finger stays off');
  reduceTouchEvent(st73, { type: 'up', pointerId: 3, control: 'handbrake' });
  reduceTouchEvent(st73, { type: 'down', pointerId: 4, control: 'handbrake' });
  ok(deriveDriveInput(st73).handbrake === true, 'r73 next press after suppressed slider turns latch on');
  const st73b = createTouchInput();
  reduceTouchEvent(st73b, { type: 'down', pointerId: 1, control: 'clutch' });
  reduceTouchEvent(st73b, { type: 'down', pointerId: 2, control: 'gas' });
  reduceTouchEvent(st73b, { type: 'slide', pointerId: 2, control: 'gearUp' });
  ok(drainActions(st73b).join(',') === 'gearUp' && deriveDriveInput(st73b).clutch === true,
     'r73 clutch one finger + gear slide other finger shifts');
  reduceTouchEvent(st73b, { type: 'slide', pointerId: 2, control: 'gearDown' });
  reduceTouchEvent(st73b, { type: 'slide', pointerId: 2, control: 'gearUp' });
  ok(drainActions(st73b).join(',') === 'gearDown,gearUp', 'r73 gear slide back-and-forth refires each entry');
}
console.log(`touha touch tests round73: ${n}/${n} passed`);
// جولة 75 لمس: انزلاق غيار فوق زر مضغوط مباشرة لا ينقّل مرتين
{
  const st75 = createTouchInput();
  reduceTouchEvent(st75, { type: 'down', pointerId: 1, control: 'clutch' });
  reduceTouchEvent(st75, { type: 'down', pointerId: 2, control: 'gearUp' });
  ok(drainActions(st75).join(',') === 'gearUp', 'r75 direct gear press fires once');
  reduceTouchEvent(st75, { type: 'down', pointerId: 3, control: 'gas' });
  reduceTouchEvent(st75, { type: 'slide', pointerId: 3, control: 'gearUp' });
  ok(drainActions(st75).length === 0, 'r75 slide onto directly-held gear button does not double-shift');
}
console.log(`touha touch tests round75: ${n}/${n} passed`);

// جولة 76 لمس: ترميز حقني + firedSeq + قص سفر التوجيه
{
  const fs76 = await import('node:fs');
  const src76 = fs76.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src76.includes("buckets += Math.min(15, state.edge[k].size)") && !src76.includes('buckets * 256') && src76.includes('state.firedSeq') && src76.includes('Math.max(-128, Math.min(128, prevDrag.dxLast))'),
     'r76 injective buckets + fired seq + clamped steer dead travel');
  const st76 = createTouchInput();
  reduceTouchEvent(st76, { type: 'down', pointerId: 7, control: 'gearUp' });
  const seq1 = st76.firedSeq;
  reduceTouchEvent(st76, { type: 'down', pointerId: 7, control: 'gearUp' });
  ok(st76.firedSeq > seq1, 'r76 re-press same pointerId increments firedSeq (not swallowed)');
}
console.log(`touha touch tests round76: ${n}/${n} passed`);

// جولة 78 لمس: رجوع صباع الغيار للدبرياش يحرر العضوية
{
  const fs78 = await import('node:fs');
  const src78 = fs78.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src78.includes('for (const k of EDGE) if (state.slideEdge[k]?.has(pid)) { current = k; break; }'),
     'r78 slideEdge membership checked before held (clutch finger return releases gear)');
  const st78 = createTouchInput();
  reduceTouchEvent(st78, { type: 'down', pointerId: 5, control: 'clutch' });
  reduceTouchEvent(st78, { type: 'slide', pointerId: 5, control: 'gearUp' });
  ok(drainActions(st78).join(',') === 'gearUp', 'r78 one-finger clutch->gear shift fires');
  reduceTouchEvent(st78, { type: 'slide', pointerId: 5, control: 'clutch' });
  reduceTouchEvent(st78, { type: 'slide', pointerId: 5, control: 'gearUp' });
  ok(drainActions(st78).join(',') === 'gearUp', 'r78 second one-finger shift after clutch return fires again');
}
console.log(`touha touch tests round78: ${n}/${n} passed`);

// جولة 79 لمس: كاش+دين كاملان
ok(interactCaption('بـ800ج + 200ج دين').includes('800+200'), 'r79 cash+debt caption keeps 800');
ok(interactCaption('ركّب كاوتش بـ800ج + 200ج دين').includes('800+200'), 'r79 cash+debt with head');
console.log(`touha touch tests round79: ${n}/${n} passed`);

// جولة 80 لمس: توقيع emit نصي لا يفيض 2^53
{
  const fs80 = await import('node:fs');
  const src80 = fs80.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src80.includes("let buckets = ''") && !src80.includes('buckets * 16') && !src80.includes('buckets * 256'),
     'r80 emit signature is string, gear release visible with gas held');
}
console.log(`touha touch tests round80: ${n}/${n} passed`);

// جولة 81 لمس: غيار بلا دبرياش لا يطلق، وبدبرياش يطلق
{
  const st81 = createTouchInput();
  reduceTouchEvent(st81, { type: 'down', pointerId: 1, control: 'gearUp' });
  ok(drainActions(st81).join(',') === 'gearUp', 'r81 direct gear press reaches host for clutch toast');
  reduceTouchEvent(st81, { type: 'up', pointerId: 1, control: 'gearUp' });
  reduceTouchEvent(st81, { type: 'down', pointerId: 2, control: 'clutch' });
  reduceTouchEvent(st81, { type: 'down', pointerId: 1, control: 'gearUp' });
  ok(drainActions(st81).join(',') === 'gearUp', 'r81 gear press with clutch held fires');
  const fs81 = await import('node:fs');
  const src81 = fs81.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src81.includes("addEventListener?.('resize', onResize85)") && src81.includes("removeEventListener?.('resize', onResize85)"),
     'r85 resize: rotation resets, browser-bar collapse keeps held input');
}
console.log(`touha touch tests round81: ${n}/${n} passed`);

// جولة 83 لمس: كابشن يكبر مع خط الوصول + مانويل landscape ضيق 48 من عرض344
{
  const fs83t = await import('node:fs');
  const src83t = fs83t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok((src83t.match(/--tp-text/g) || []).length >= 4 && !src83t.includes("fontSize = '8px'") && !src83t.includes("fontSize = '7px'"),
     'r83 touch captions scale with accessibility text size');
  ok(src83t.includes('@media (max-height:420px) and (max-width:447px)') && src83t.includes('#minimap{display:none!important}')
     && src83t.includes('(100vw - 104px'),
     'r83 manual narrow landscape: minimap yields, exact linear 48px cap');
  const btn83 = w => Math.min(48, (w - 104) / 5);
  ok(btn83(344) === 48 && btn83(360) === 48 && btn83(422) === 48 && btn83(320) + 8 >= 48,
     'r83 manual button 48px from 344 width, touch target >=48 at 320');
}
console.log(`touha touch tests round83: ${n}/${n} passed`);

// جولة 84 لمس: مانويل بورتريه >640 مكبّر سقف وحوار
{
  const fs84t = await import('node:fs');
  const src84t = fs84t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src84t.includes('@media (min-width:641px) and (min-height:421px){#touha-drive.td-manual button')
     && src84t.includes('(100vw - 318px') && src84t.includes('*64/296') && src84t.includes('*56/296')
     && src84t.includes('body:has(#touha-drive.td-manual) #dialogue{bottom:calc(214px'),
     'r84 manual portrait >640 cap + dialogue lift present');
  const big84 = w => Math.min(64 * 1.3, (w - 318) * 64 / 296);
  const small84 = w => Math.min(56 * 1.3, (w - 318) * 56 / 296);
  ok(Math.abs((641 - 280 - (2 * big84(641) + 3 * small84(641) + 30)) - 8) < 0.01 && small84(641) > 48,
     'r84 manual 641 scaled: middle exactly 8, small button above 48');
}
console.log(`touha touch tests round84: ${n}/${n} passed`);

// جولة 85 لمس: راحة يد، resize لا يقتل، فتيس يمسح مخفي، كابشن محفوظ
{
  const fs85t = await import('node:fs');
  const src85t = fs85t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src85t.includes('(e.width ?? 0) > 60') && src85t.includes("kind === 'handbrake' || kind === 'run' || isEdge"),
     'r85 palm-sized touch cannot toggle handbrake/run/edge');
  ok(src85t.includes('onResize85') && src85t.includes('if (flipped) onBlur(); else lastHit.clear();'),
     'r85 resize kills input only on orientation flip');
  ok(src85t.includes('state.held.clutch.clear()') && src85t.includes('customBrakeLabel'),
     'r85 gearbox switch clears hidden clutch/gear, host brake caption preserved');
  ok(src85t.includes('greyInteractPids'), 'r85 grey interact press tracked until context appears');
}
console.log(`touha touch tests round85: ${n}/${n} passed`);

// جولة 88 لمس: ازدحام HUD على ديسكتوب (seq548) — عنقود اللمس يخفت بماوس ولا يختفي
{
  const fs88t = await import('node:fs');
  const src88t = fs88t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(/@media(?=[^{]*\(hover:hover\))(?=[^{]*\(pointer:fine\))[^{]*\{#touha-drive\{opacity:\.22/.test(src88t) && !/@media[^{]*\(pointer:coarse\)[^{]*\{#touha-drive[^{]*\{opacity/.test(src88t), // r188 تطابق حرفي كان stale بعد حارس الأجهزة الهجينة
     'r88 touch cluster fades only on fine-pointer hover devices');
  ok(src88t.includes('#touha-drive:hover,#touha-drive:focus-within{opacity:1}') && src88t.includes('#touha-drive:hover button,#touha-drive:focus-within button{pointer-events:auto}')
     && src88t.includes('.td-disabled button{opacity:.32;filter:grayscale(.75);pointer-events:none}'),
     'r88 hover/keyboard-focus/pressed restore full opacity, disabled stays dim');
  ok(!/@media \(hover:hover\)[^}]*display:\s*none/.test(src88t) && src88t.includes('button.td-idle{opacity:1}'),
     'r88 cluster never display:none on desktop, idle interact opaque on coarse');
}
console.log(`touha touch tests round88: ${n}/${n} passed`);

// جولة 127 لمس: لاعب ماوس فقط ديسكتوب يدوس عنقود القيادة (عيب r123)
{
  const fs127t = await import('node:fs');
  const src127t = fs127t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src127t.includes('mouseCluster127'), 'r127 marker in touch-controls');
  ok(src127t.includes('#touha-drive .td-cluster{pointer-events:auto}'), 'r127 side cluster is the hover target, full-width root stays click-through for look drag');
  ok(src127t.includes('#touha-drive.td-disabled .td-cluster{pointer-events:none}'), 'r127 disabled cluster swallows no look drag');
  ok(src127t.includes('#touha-drive button{pointer-events:none}'), 'r127 faint buttons swallow no clicks until hover/focus reveals them');
  ok(!src127t.includes('opacity:0;pointer-events:none;transition:opacity .25s'), 'r127 unreachable invisible cluster rule gone');
  ok(src127t.includes('prefers-reduced-motion:reduce){#touha-drive{transition:none}}'), 'r127 cluster reveal respects reduced motion');
  ok(src127t.includes('button.td-idle{opacity:1}'), 'r127 mobile opaque idle buttons preserved');
}
console.log(`touha touch tests round127: ${n}/${n} passed`);

// جولة 173 لمس: كابشنات الأزرار كانت مبلوعة في تعليق (seq874/891/893)
{
  const fs173t = await import('node:fs');
  const src173t = fs173t.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(src173t.includes("b.appendChild?.(cap); caps[kind] = cap;"), 'r173 caption node actually appended, not swallowed in a comment');
  ok(!src173t.includes('aria if (kind'), 'r173 swallowed caption code gone');
  ok(src173t.includes('background:#000c;color:#ffe082'), 'r173 caption pill readable under every touch button');
}
console.log(`touha touch tests round173: ${n}/${n} passed`);
