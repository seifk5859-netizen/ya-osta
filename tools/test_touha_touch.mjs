import assert from 'node:assert/strict';
import { createTouchInput, reduceTouchEvent, deriveDriveInput, drainActions, TOUCH_CONTROLS_CSS } from '../src/ui/touha/touch-controls.mjs';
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
ok(deriveHeroInput(s7).z === -1, 'hero: brake beats gas');
reduceTouchEvent(s7, { type: 'up', pointerId: 2, control: 'brake' });
const yaw7 = deriveHeroInput(s7, Math.PI / 2);
ok(Math.abs(yaw7.x - 1) < 1e-9 && Math.abs(yaw7.z) < 1e-9, 'hero forward follows camera yaw');
ok(!CSS7.includes('flex-wrap:wrap') && CSS7.includes('.td-row'), 'layout: pedal rows never wrap');
class El7 { constructor(){this.children=[];this.dataset={};this.style={};}
  append(...c){this.children.push(...c);} appendChild(c){this.children.push(c);return c;}
  setAttribute(){} addEventListener(k,f){(this.l??={})[k]=f;} remove(){} }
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
const gasBtn8 = doc8.body.children[0].children[1].children[1].children[2];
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
const gasBtn9 = doc9.body.children[0].children[1].children[1].children[2];
gasBtn9.l.keydown({ key: ' ', repeat: false, preventDefault(){} });
ok(tc9.input().gas === true, 'keyboard space holds gas');
gasBtn9.l.blur();
ok(tc9.input().gas === false, 'focus transfer releases keyboard gas (no stuck pedal)');
gasBtn9.l.keydown({ key: 'Enter', repeat: false, preventDefault(){} });
doc9._l.keyup({ key: 'Enter' });
ok(tc9.input().gas === false, 'document keyup safety net releases gas');
tc9.destroy();
console.log(`touha touch tests round9: ${n}/${n} passed`);
