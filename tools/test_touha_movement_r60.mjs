// اختبارات انحدار r60 لحركة البطل (مراجعة عدائية): هروب ركن متقاطع، OBB ثابت/غير
// وحدوي، انزلاق مماسي، حدود مدينة، substep، إنهاك/موبايل، خطوات/طور.
// تشغيل: node tools/test_touha_movement_r60.mjs
import { createHeroState, stepHero, setGrip } from '../src/ui/touha/movement.mjs';
import { createHeroController } from '../src/ui/touha/hero-controller.mjs';

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.log('FAIL', name); } };
const near = (a, b, eps = 0.02) => Math.abs(a - b) <= eps;
function run(h, input, secs, dt = 1 / 60, colliders = [], dyn = []) {
  let steps = 0, hit = 0;
  for (let t = 0; t < secs - 1e-9; t += dt) {
    const r = stepHero(h, input, dt, colliders, dyn); steps += r.steps; if (r.hit) hit++;
  }
  return { steps, hit };
}

// 1) ركن حدود المدينة المتداخل: هروب قطري للداخل لا جنوبًا خارج المدينة
const CITY = 360;
const bounds = [
  { minX: -192, maxX: -CITY / 2 - 4, minZ: -CITY / 2 - 14, maxZ: CITY / 2 + 10 },
  { minX: CITY / 2 + 4, maxX: 192, minZ: -CITY / 2 - 14, maxZ: CITY / 2 + 10 },
  { minX: -192, maxX: 192, minZ: -CITY / 2 - 14, maxZ: -CITY / 2 - 8 },
  { minX: -192, maxX: 192, minZ: CITY / 2 + 4, maxZ: CITY / 2 + 10 },
];
{ const h = createHeroState(); h.x = 184; h.z = 184; run(h, { x: 0, z: 0 }, 4, 1 / 60, bounds);
  ok(near(h.x, 183.65) && near(h.z, 183.65), `r60 bounds corner escape inside (${h.x.toFixed(3)},${h.z.toFixed(3)})`); }
for (const [x, z, inp, ex, ez, name] of [
  [180, 0, { x: 1, z: 0, run: true }, 183.65, 0, 'east'],
  [-180, 0, { x: -1, z: 0, run: true }, -183.65, 0, 'west'],
  [0, -185, { x: 0, z: -1, run: true }, 0, -187.65, 'north'],
  [0, 180, { x: 0, z: 1, run: true }, 0, 183.65, 'south'],
]) { const h = createHeroState(); h.x = x; h.z = z; run(h, inp, 4, 1 / 60, bounds);
  ok(near(h.x, ex, 0.05) && near(h.z, ez, 0.05), `r60 bounds ${name} stop (${h.x.toFixed(2)},${h.z.toFixed(2)})`); }

// 2) هروب L-overlap: قطري 0.49م لا 8م عبر الصلب
{ const h = createHeroState();
  run(h, { x: 0, z: 0 }, 5, 1 / 60, [{ minX: 0, maxX: 8, minZ: -8, maxZ: 8 }, { minX: -8, maxX: 8, minZ: 0, maxZ: 8 }]);
  ok(near(h.x, -0.35) && near(h.z, -0.35), `r60 L-overlap diagonal escape (${h.x.toFixed(3)},${h.z.toFixed(3)})`); }

// 3) OBB ثابت لا يُبتلع، ومحاور ديناميكية غير وحدوية تُطبَّع
{ const h = createHeroState(); h.x = -5; h.heading = Math.PI / 2;
  run(h, { x: 1, z: 0, run: true }, 4, 1 / 60,
    [{ obb: true, cx: 0, cz: 0, fx: 1, fz: 0, sx: 0, sz: 1, halfLen: 2, halfWidth: 1 }]);
  ok(near(h.x, -2.35, 0.05), `r60 static OBB honored stop x=${h.x.toFixed(3)}`); }
for (const scale of [2, 0.5]) {
  const h = createHeroState(); h.x = -5; h.heading = Math.PI / 2;
  run(h, { x: 1, z: 0, run: true }, 4, 1 / 60, [],
    [{ obb: true, cx: 0, cz: 0, fx: scale, fz: 0, sx: 0, sz: scale, halfLen: 2, halfWidth: 1, vx: 0, vz: 0 }]);
  ok(near(h.x, -2.35, 0.05), `r60 dyn OBB axes x${scale} normalized stop x=${h.x.toFixed(3)}`);
}

// 4) انزلاق مماسي: المركبة المماسية كاملة، لا اختراق
for (const ang of [45, 20, 10]) {
  const h = createHeroState(); h.x = -0.36; h.heading = Math.PI / 2;
  const a = ang * Math.PI / 180;
  run(h, { x: Math.cos(a), z: Math.sin(a), run: true }, 3, 1 / 60,
    [{ minX: 0, maxX: 2, minZ: -50, maxZ: 50 }]);
  ok(near(h.x, -0.35, 0.01) && near(h.vz, 4.2 * Math.sin(a), 0.05),
    `r60 tangential slide ${ang}deg vz=${h.vz.toFixed(3)}`);
}
// ركن مقعر + باب بفجوة = قطر البطل بالضبط يعدي، وأضيق لا
{ const h = createHeroState(); h.x = -3; h.z = -3;
  run(h, { x: 1, z: 1, run: true }, 4, 1 / 60,
    [{ minX: 0, maxX: 10, minZ: -10, maxZ: 10 }, { minX: -10, maxX: 0, minZ: 0, maxZ: 10 }]);
  ok(near(h.x, -0.35, 0.05) && near(h.z, -0.35, 0.05), 'r60 concave corner settles'); }
for (const [gap, passes] of [[0.69, false], [0.7, true], [0.9, true]]) {
  const h = createHeroState(); h.x = -3; h.heading = Math.PI / 2;
  run(h, { x: 1, z: 0 }, 6, 1 / 60,
    [{ minX: 0, maxX: 0.4, minZ: -10, maxZ: -gap / 2 }, { minX: 0, maxX: 0.4, minZ: gap / 2, maxZ: 10 }]);
  ok(passes ? h.x > 2 : h.x < 0, `r60 door gap ${gap} passes=${passes} x=${h.x.toFixed(2)}`);
}

// 5) عربية ديناميكية تعصر البطل في حائط: يخرج جانبيًا بلا اختراق حائط
for (const spd of [4, 8, 12]) {
  const h = createHeroState(); h.z = 4;
  const wall = [{ minX: -10, maxX: 10, minZ: 8, maxZ: 12 }];
  const dyn = [{ obb: true, cx: 0, cz: -6, fx: 0, fz: 1, sx: -1, sz: 0, halfLen: 2.35, halfWidth: 0.95, vx: 0, vz: spd }];
  let maxPen = 0;
  for (let i = 0; i < 360; i++) { dyn[0].cz = -6 + spd * i / 60;
    stepHero(h, { x: 0, z: 0 }, 1 / 60, wall, dyn); maxPen = Math.max(maxPen, h.z - 7.65); }
  ok(maxPen <= 0.001 && Math.abs(h.x) > 1, `r60 squeeze car${spd} side escape x=${h.x.toFixed(2)} pen=${maxPen.toFixed(4)}`);
}

// 6) substep: dt كبير يساوي تقسيمه (مفتوح/حائط/ديناميكي/هروب)
for (const scenario of ['open', 'wall', 'dyn', 'escape']) {
  const outs = [];
  for (const dt of [1 / 60, 1 / 20, 0.1, 0.5]) {
    const h = createHeroState(); let boxes = [], dyn = [], input = { x: 0.6, z: 0.8, run: true };
    if (scenario === 'wall') { h.x = -0.36; boxes = [{ minX: 0, maxX: 2, minZ: -50, maxZ: 50 }]; }
    if (scenario === 'dyn') { dyn = [{ obb: true, cx: 0, cz: -14, fx: 0, fz: 1, sx: -1, sz: 0, halfLen: 2.35, halfWidth: 0.95, vx: 0, vz: 9 }]; input = { x: 0, z: 0 }; }
    if (scenario === 'escape') { h.x = 5; h.z = 5; boxes = [{ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }]; input = { x: 1, z: 0 }; }
    for (let t = 0; t < 2 - 1e-9; t += dt) { if (dyn.length) dyn[0].cz = -14 + 9 * t; stepHero(h, input, dt, boxes, dyn); }
    outs.push([h.x, h.z]);
  }
  const spread = Math.max(...outs.map(([x, z]) => Math.hypot(x - outs[0][0], z - outs[0][1])));
  ok(spread < 0.02, `r60 substep ${scenario} spread=${spread.toFixed(4)}`);
}

// 7) سرعات/مسكات/إنهاك/موبايل
for (const [grip, expect] of [['none', 4.2], ['phone', 1.008], ['bag', 1.232], ['tray', 1.092]]) {
  const h = createHeroState(); setGrip(h, grip); run(h, { x: 0, z: 1, run: true }, 4);
  ok(near(Math.hypot(h.vx, h.vz), expect, 0.02), `r60 grip ${grip} speed=${Math.hypot(h.vx, h.vz).toFixed(3)}`);
}
{ const h = createHeroState(); run(h, { x: 0, z: 1, run: true }, 20);
  ok(h.exhausted && near(Math.hypot(h.vx, h.vz), 0.9, 0.05), 'r60 exhausted after long run, tired speed');
  run(h, { x: 0, z: 0 }, 8);
  ok(!h.exhausted && h.stamina >= 0.25, `r60 stamina recovers standing stamina=${h.stamina.toFixed(2)}`); }

// 8) رجوع/جنب من السكون: الجسم يلف ويكمل، لا انزلاق أبدي
for (const [input, name] of [[{ x: 0, z: -1 }, 'backward'], [{ x: 1, z: 0 }, 'strafe']]) {
  const h = createHeroState(); run(h, input, 3);
  const want = Math.atan2(input.x, input.z);
  let d = Math.atan2(Math.sin(h.heading - want), Math.cos(h.heading - want));
  ok(Math.abs(d) < 0.05 && near(Math.hypot(h.vx, h.vz), 1.4, 0.05), `r60 ${name} turns and walks`);
}

// 9) خطوات/طور: مسافة/خطوة واقعية، إيقاع = فاصل ضربات، دفع حائط بلا خطوات
{ const h = createHeroState(); const r = run(h, { x: 0, z: 1 }, 10);
  ok(r.steps >= 17 && r.steps <= 21 && near(h.z / r.steps, 0.72, 0.08), `r60 walk steps=${r.steps} m/step=${(h.z / r.steps).toFixed(3)}`);
  ok(near(h.cadence, 1.955, 0.1) && h.stepCount === r.steps, 'r60 walk cadence/stepCount'); }
{ const h = createHeroState(); const r = run(h, { x: 0, z: 1, run: true }, 10);
  ok(near(h.z / r.steps, 1.25, 0.1) && near(h.cadence, 3.36, 0.15), `r60 run steps=${r.steps} cadence=${h.cadence.toFixed(2)}`); }
{ const h = createHeroState(); h.x = -0.36;
  const r = run(h, { x: 1, z: 0, run: true }, 3, 1 / 60, [{ minX: 0, maxX: 2, minZ: -50, maxZ: 50 }]);
  ok(r.steps <= 1 && h.cadence === 0 && h.stamina === 1, 'r72 pushing wall: turn step only, no cadence/drain'); }

// 10) hero-controller: لمس كامل يغلب قطري كيبورد، موبايل يبطئ، شنطة تمنع ركوب
{ const touch = { mode: 'foot', enabled: true, setMode() {}, setEnabled() {},
    heroInput: () => ({ x: 0, z: 1, run: false }), buzz() {}, clearRunLatch() {} };
  const ctl = createHeroController({ touch }); ctl.setMode('foot');
  let r; for (let i = 0; i < 240; i++) r = ctl.step(1 / 60, { keyboard: { x: 1, z: 1, run: true }, colliders: [] });
  ok(near(r.speed, 1.4, 0.05) && Math.abs(ctl.hero.x) < 0.05, `r60 full touch beats diagonal keyboard speed=${r.speed.toFixed(2)}`); }
{ const ctl = createHeroController({}); ctl.setMode('foot'); ctl.phoneToggled(true);
  let r; for (let i = 0; i < 240; i++) r = ctl.step(1 / 60, { keyboard: { x: 0, z: 1, run: true }, colliders: [] });
  ok(r.grip === 'phone' && near(r.speed, 1.008, 0.02), 'r60 controller phone grip speed');
  ctl.setCarry('bag'); ok(ctl.setMode('drive').ok === false && ctl.mode === 'foot', 'r60 carry blocks drive'); }

console.log(`touha movement r60: ${pass}/${pass + fail} passed`);
if (fail) process.exit(1);
