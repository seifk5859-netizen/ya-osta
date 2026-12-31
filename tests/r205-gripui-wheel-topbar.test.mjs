// r205 قبضة/واجهة: سحب الطارة كان ميتًا (#wheelHud pointer-events:none
// ومخفية بورتريه، والسحب على زر شمال مشبّع عند -1). هنا قياس نقي:
// سحب شمال 45px = steer -0.5 و90px = -1 (شمال=شمال)، يد السائق تتبع
// بنفس الإشارة، إفلات يرجع تدريجيًا، وبنزين/فرامل بإصبع تاني لا يتعارضان.
// وشريط علوي: أعمدة منفصلة للهدف/HUD/لوج/موبايل ونص يلتف لا ellipsis.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTouchInput, reduceTouchEvent, deriveDriveInput,
  stepWheelReturn, TOUCH_CONTROLS_CSS } from '../src/ui/touha/touch-controls.mjs';
import { TOUHA_HUD_CSS } from '../src/ui/touha/hud.mjs';
import { drivePoseAngles, handSteerAngle } from '../src/characters/drive-pose.mjs';

const s = createTouchInput();
reduceTouchEvent(s, { type: 'down', pointerId: 2, control: 'gas' });
reduceTouchEvent(s, { type: 'wheelDown', pointerId: 1, x: 200 });
assert.equal(deriveDriveInput(s).steer, 0, 'wheel grab alone does not steer');
reduceTouchEvent(s, { type: 'wheelDrag', pointerId: 1, dx: -45, sens: 1 });
let inp = deriveDriveInput(s);
assert.equal(inp.steer, -0.5, 'drag left 45px = steer -0.5 (left)');
assert.equal(inp.left, true); assert.equal(inp.gas, true, 'gas finger unaffected');
reduceTouchEvent(s, { type: 'wheelDrag', pointerId: 1, dx: -90, sens: 1 });
assert.equal(deriveDriveInput(s).steer, -1, 'drag left 90px = full left lock');
reduceTouchEvent(s, { type: 'wheelDrag', pointerId: 1, dx: 45, sens: 1 });
assert.equal(deriveDriveInput(s).steer, 0.5, 'drag right of origin = steer +0.5');
reduceTouchEvent(s, { type: 'down', pointerId: 3, control: 'brake' });
inp = deriveDriveInput(s);
assert.equal(inp.brake, true, 'brake finger independent of wheel');
assert.equal(inp.steer, 0.5, 'brake does not kill wheel steer');
reduceTouchEvent(s, { type: 'up', pointerId: 3, control: 'brake' });

// يد السائق: المضيف يعكس إشارة اللمس (steerTarget=-touch.steer)،
// فشمال لمس -0.5 = وضعية +0.5 ويد تلف شمال (handWheel موجب) بلا قلب.
const pose = drivePoseAngles(0.5, 0, {});
assert.ok(pose.handWheel > 0.6 && pose.wheel > 0, 'driver hands follow left');
assert.ok(handSteerAngle(-0.5) < 0, 'right is opposite sign, no flip');
assert.ok(Math.abs(pose.wristOut[0] - drivePoseAngles(0, 0, {}).wristOut[0]) > 0.01,
  'outer wrist actually moves with steer');

// إفلات: رجوع تدريجي مقاس لا قفزة للصفر ولا تعليق.
reduceTouchEvent(s, { type: 'wheelDrag', pointerId: 1, dx: -90, sens: 1 });
reduceTouchEvent(s, { type: 'wheelUp', pointerId: 1 });
assert.equal(stepWheelReturn(s, 0.1), -0.78, 'release returns 2.2/s');
assert.equal(stepWheelReturn(s, 0.1), -0.56);
for (let i = 0; i < 10 && s.wheel.value !== 0; i++) stepWheelReturn(s, 0.1);
assert.equal(s.wheel.value, 0, 'wheel settles at center');
assert.equal(deriveDriveInput(s).gas, true, 'gas still held after return');

// إعادة مسك أثناء الرجوع تكمل من القيمة الحالية لا من الصفر.
reduceTouchEvent(s, { type: 'wheelDown', pointerId: 1, x: 100 });
reduceTouchEvent(s, { type: 'wheelDrag', pointerId: 1, dx: -45, sens: 1 });
reduceTouchEvent(s, { type: 'wheelUp', pointerId: 1 });
stepWheelReturn(s, 0.1); // -0.28
reduceTouchEvent(s, { type: 'wheelDown', pointerId: 1, x: 100 });
reduceTouchEvent(s, { type: 'wheelDrag', pointerId: 1, dx: 0, sens: 1 });
assert.equal(deriveDriveInput(s).steer, -0.28, 're-grab resumes current value');

// reset/تبديل وضع يصفّر الطارة فلا توجيه شبحي.
reduceTouchEvent(s, { type: 'reset', pointerId: 0, control: null });
assert.equal(deriveDriveInput(s).steer, 0, 'reset clears wheel');

// CSS: الطارة سطح سحب وتظهر بورتريه بين العنقودين.
assert.ok(TOUCH_CONTROLS_CSS.includes('#wheelHud{pointer-events:auto;touch-action:none'),
  'wheel is a drag surface');
assert.ok(TOUCH_CONTROLS_CSS.includes('#wheelHud{display:block;width:76px;height:76px'),
  'wheel visible in portrait between clusters');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(idx.includes('#wheelHud{pointer-events:auto;touch-action:none;cursor:grab}'),
  'index wheel surface matches touch CSS');

// شريط علوي: أعمدة منفصلة ونص يلتف.
assert.ok(TOUHA_HUD_CSS.includes('left:calc(166px'), 'portrait offers right of objective');
assert.ok(TOUHA_HUD_CSS.includes('#top .row span{white-space:normal;overflow:visible'),
  'HUD labels wrap instead of ellipsis clip');
assert.ok(TOUHA_HUD_CSS.includes('width:min(280px,calc(100vw - 360px))'),
  'landscape offers fit between phone/pause and #top');
assert.ok(TOUHA_HUD_CSS.includes('#touha-phone{top:calc(120px'),
  'phone panel below log button, not over it');
console.log('r205-gripui: OK wheel drag -45px=-0.5 -90px=-1, return 2.2/s, gas independent');
