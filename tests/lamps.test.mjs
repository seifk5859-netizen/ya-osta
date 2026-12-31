// اختبارات أعمدة جزيرة x=0 وعامل الغسق (تمارا) — node --test tests/lamps.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORNICHE_SLAB_Z, LAMPS, NORTH_ROW_Z, STREET_LAMP_CLEAR, STREET_POOL, duskFactor, duskStep, guardStreetLamps, lampGlowIntensity, planMedianLamps, planStreetLampPools, poolVertexColors, validateLamps } from '../src/roads/lamps.mjs';
import { planCity } from '../src/city/city.mjs';
import { planMedian } from '../src/roads/median.mjs';
import { guardPalms } from '../src/roads/palms.mjs';

const centers = [-180, -120, -60, 0, 60, 120, 180];
const median = planMedian(centers);
const lamps = planMedianLamps(median);

test('أعمدة على x=0 فقط وخطة سليمة ضد الجزيرة والتقاطعات والفتحات', () => {
  assert.ok(lamps.length >= 8, `عدد الأعمدة ${lamps.length}`);
  assert.deepEqual(validateLamps(lamps, median, centers), []);
  assert.ok(lamps.every(l => l.x === 0));
});

test('لا عمود في فتحة يوتيرن ولا في شريط زيبرا', () => {
  for (const l of lamps) {
    for (const o of median.openings) assert.ok(l.z <= o.z0 - LAMPS.endClear || l.z >= o.z1 + LAMPS.endClear, `z=${l.z}`);
    for (const c of centers) assert.ok(Math.abs(l.z - c) >= 18, `z=${l.z} قرب تقاطع ${c}`);
  }
});

test('تباعد لا يقل عن 12م وذراعان متماثلتان فوق الاتجاهين', () => {
  for (let i = 1; i < lamps.length; i++) assert.ok(lamps[i].z - lamps[i - 1].z >= 12);
  for (const l of lamps) assert.deepEqual(l.arms, [-2.6, 2.6]);
});

test('حتمية: نفس الخطة كل مرة وبلا اعتماد على ترتيب القطع', () => {
  assert.deepEqual(planMedianLamps(median), lamps);
  const shuffled = { ...median, segments: [...median.segments].reverse() };
  assert.deepEqual(planMedianLamps(shuffled), lamps);
});

test('مدخلات منحلة لا تكسر: خطة فاضية وقطع قصيرة', () => {
  assert.deepEqual(planMedianLamps(null), []);
  assert.deepEqual(planMedianLamps({ segments: [{ z0: 0, z1: 5 }] }), []);
  assert.deepEqual(validateLamps(null, median, centers), ['خطة أعمدة ناقصة']);
});

test('عامل الغسق: صفر نهارًا وواحد ليلًا وناعم بينهما', () => {
  assert.equal(duskFactor(1), 0);
  assert.equal(duskFactor(0.35), 0);
  assert.equal(duskFactor(0.1), 1);
  assert.equal(duskFactor(-0.25), 1);
  const mid = duskFactor(0.225);
  assert.ok(mid > 0.45 && mid < 0.55, `منتصف الغسق ${mid}`);
  // رتيب تنازليًا مع day: لا قفزة ثنائية
  let prev = -1;
  for (let day = 1; day >= -0.25; day -= 0.01) {
    const d = duskFactor(day);
    assert.ok(prev < 0 || (d >= prev - 1e-9 && d - prev < 0.1), `قفزة عند day=${day}`);
    prev = d;
  }
});

test('عامل الغسق آمن ضد NaN وشدة التوهج في حدودها القديمة', () => {
  assert.equal(duskFactor(NaN), 0);
  assert.equal(duskFactor(undefined), 0);
  assert.equal(lampGlowIntensity(1), 0);
  assert.equal(lampGlowIntensity(-0.25), LAMPS.glowMax);
});

test('المدقق يمسك عمودًا مزروعًا في فتحة وآخر بره الجزيرة', () => {
  const bad = [...lamps, { x: 0, z: -30, arms: [-2.6, 2.6] }, { x: 5, z: 30, arms: [-2.6, 2.6] }];
  const v = validateLamps(bad, median, centers);
  assert.ok(v.some(s => s.includes('فتحة')), v.join('؛'));
  assert.ok(v.some(s => s.includes('بره قلب الجزيرة')), v.join('؛'));
});

test('حارس أعمدة الشوارع: ترحيل عن الزيبرا/الأسفلت وحارة المشاة لركن 8.4', () => {
  const gas = { minX: 30, maxX: 52, minZ: 30, maxZ: 52 };
  const input = [
    { x: 59.9, z: -8.4 },   // في زيبرا cx=60
    { x: -120, z: 51.6 },   // تعادل عند المركز: يروح غربًا
    { x: 68.4, z: 51.6 },   // على الخلوص بالضبط: لا يتحرك
    { x: 58.7, z: 51.6 },   // هدفه الغربي داخل قطعة البنزينة: ينقلب شرقًا
    { x: NaN, z: 0 },       // فاسد: يُحذف
  ];
  const frozen = Object.freeze(input.map(Object.freeze));
  const r = guardStreetLamps(frozen, centers, [gas]);
  assert.equal(r.dropped, 1);
  assert.equal(r.moved, 3);
  assert.deepEqual(r.lamps.map(l => l.x), [51.6, -128.4, 68.4, 68.4]);
  assert.equal(frozen[0].x, 59.9, 'المدخل لا يُعدّل');
  // حتمي وقائم بذاته: إعادة الحارس لا تحرّك شيئًا
  assert.equal(guardStreetLamps(r.lamps, centers, [gas]).moved, 0);
  assert.deepEqual(guardStreetLamps(null, centers), { lamps: [], moved: 0, dropped: 0 });
  assert.equal(guardStreetLamps([{ x: 1, z: 2 }], []).lamps[0].x, 1);
});

test('خطة المدينة: لا عمود في زيبرا/أسفلت/بنزينة والعدد والخريطة ثابتان', () => {
  const plan = planCity(20261230);
  assert.equal(plan.lamps.length, 64);
  assert.equal(plan.buildings.length, 131); // بلا rnd: باقي الخريطة لم تنزح
  assert.equal(plan.palms.length, 84);
  for (const l of plan.lamps) {
    for (const cx of centers)
      assert.ok(Math.abs(l.x - cx) >= STREET_LAMP_CLEAR - 1e-9, `عمود ${l.x},${l.z} قرب طريق رأسي ${cx}`);
    assert.ok(!(l.x > 30 && l.x < 52 && l.z > 30 && l.z < 52), 'عمود داخل قطعة البنزينة');
  }
});

test('صف الكورنيش الشمالي: لا عمود غائص في البلاطة ولا مكرر لصفها (حزمة s)', () => {
  const plan = planCity(20261230);
  assert.equal(plan.lamps.length, 64); // العدد محفوظ: نقل لا حذف
  assert.ok(plan.lamps.every(l => l.z > CORNICHE_SLAB_Z), 'عمود على بلاطة الكورنيش z<=-188');
  assert.equal(plan.lamps.filter(l => l.z === NORTH_ROW_Z).length, 9); // رصيف c=-180 الجنوبي
  const r = guardStreetLamps([{ x: 23.5, z: -188.4 }], centers);
  assert.deepEqual(r.lamps, [{ x: 23.5, z: NORTH_ROW_Z }]);
  assert.equal(r.moved, 1);
  assert.equal(guardStreetLamps(r.lamps, centers).moved, 0); // قائم بذاته
});

test('تباعد عمود-نخلة: لا زوج أقرب من 3م بعد الحارسين (حزمة t)', () => {
  // رقم ~0.28م القديم سبق ثوابت حارس النخل في حزمة s؛ المقاس الآن
  // 3.606م (3 أزواج) وصفر أزواج تحت 3م. اختبار انحدار يثبّت الفصل
  // البنيوي حتى لا ينكسر صامتًا بتغيير ثوابت 8.4/8.2/12، بلا نقل مواضع.
  const plan = planCity(20261230);
  const palms = guardPalms(plan.palms, plan.roadCenters).palms;
  const corniche = [];
  for (let x = -176; x <= 176; x += 32) corniche.push({ x, z: -190.5 });
  const all = [...plan.lamps, ...corniche, ...lamps]; // 64 + 12 + 12 جزيرة
  assert.equal(all.length, 88);
  let min = Infinity;
  for (const l of all) for (const q of palms)
    min = Math.min(min, Math.hypot(l.x - q.x, l.z - q.z));
  assert.ok(min >= 3, `أقرب عمود-نخلة ${min.toFixed(3)}م`);
});

test('بقعة النور: تدرج شعاعي مركز مضيء وحافة سوداء وبمثلثات أقل', () => {
  const colors = poolVertexColors(LAMPS.poolSegments);
  // CircleGeometry: مركز + (segments+1) حافة
  assert.equal(colors.length, (LAMPS.poolSegments + 2) * 3);
  assert.deepEqual(colors.slice(0, 3), [1, 1, 1]); // المركز
  assert.ok(colors.slice(3).every(v => v === 0)); // الحافة سوداء تذوب additive
  // 24 بقعة (12 عمودًا × ذراعين): 8 قطاعات بدل 12 = -96 مثلثًا، draw call واحد كما هو
  assert.equal(LAMPS.poolSegments, 8);
  assert.equal(24 * (12 - LAMPS.poolSegments), 96);
  // مركز أقوى من قرص .30 القديم لكن بلا إشباع: الحافة صفر فالمتوسط أقل
  assert.ok(LAMPS.poolOpacity > .30 && LAMPS.poolOpacity < .65);
  // مدخلات منحلة لا تكسر طول المصفوفة
  assert.equal(poolVertexColors(NaN).length, (LAMPS.poolSegments + 2) * 3);
  assert.equal(poolVertexColors(1).length, 15); // حد أدنى 3 قطاعات
});

test('بقَع نور الشوارع الجانبية والكورنيش: مركز على حافة الأسفلت وبلا عبور منتصف', () => {
  const plan = planCity(20261230);
  const cornicheX = [];
  for (let x = -176; x <= 176; x += 32) cornicheX.push(x);
  const pools = planStreetLampPools(plan.lamps, plan.roadCenters, cornicheX);
  assert.equal(pools.length, 76); // 64 شارع + 12 كورنيش = كل كرة لها بقعة
  assert.deepEqual(planStreetLampPools(plan.lamps, plan.roadCenters, cornicheX), pools);
  const street = pools.filter(p => p.kind === 'street');
  assert.equal(street.length, 64);
  for (const p of street) {
    const nearest = Math.min(...plan.roadCenters.map(c => Math.abs(p.z - c)));
    assert.ok(Math.abs(nearest - 7) < 1e-9, `مركز بقعة على بعد ${nearest} من مركز الطريق`);
    assert.ok(p.r < nearest, 'البقعة تعبر خط المنتصف');
    assert.equal(p.y, STREET_POOL.y);
    assert.ok(p.y < .18, 'البقعة فوق سطح الرصيف فتطفو على الأسفلت');
  }
  // صف الشمال على الرصيف الجنوبي: إزاحته معكوسة لحافة z=-173
  assert.equal(street.filter(p => Math.abs(p.z + 173) < 1e-9).length, 9);
  const corniche = pools.filter(p => p.kind === 'corniche');
  assert.equal(corniche.length, 12);
  for (const p of corniche) {
    assert.equal(p.z + p.r, -187); // حافتها عند حافة البلاطة لا فوق الطريق
    assert.ok(p.y > .5 && p.y < .55, `بقعة كورنيش عائمة/غائصة ${p.y}`);
  }
  // مدخلات منحلة لا تكسر ولا تخترع بقَعًا
  assert.deepEqual(planStreetLampPools(null, null, null), []);
  assert.deepEqual(planStreetLampPools([{ x: NaN, z: 0 }], centers, [NaN]), []);
  assert.equal(planStreetLampPools([{ x: 1, z: 2 }], []).length, 1);
});

test('خطوة الغسق المكمّمة: حدود ورتابة وأمان ضد الفاسد', () => {
  assert.equal(duskStep(0), 0);
  assert.equal(duskStep(1), LAMPS.duskSteps);
  assert.equal(duskStep(-1), 0);
  assert.equal(duskStep(2), LAMPS.duskSteps);
  assert.equal(duskStep(NaN), 0);
  assert.equal(duskStep(undefined), 0);
  let prev = -1, changes = 0;
  for (let d = 0; d <= 1.0001; d += .0001) {
    const st = duskStep(Math.min(1, d));
    assert.ok(st >= prev, `خطوة تراجعت عند dusk=${d}`);
    if (st !== prev) changes++;
    prev = st;
  }
  // 129 قيمة مميزة بالضبط: تحديثات الليل محصورة فيها بدل كل فريم
  assert.equal(changes, LAMPS.duskSteps + 1);
  // خطأ الشدة الأقصى نصف خطوة
  for (let d = 0; d <= 1; d += .01)
    assert.ok(Math.abs(duskStep(d) / LAMPS.duskSteps - d) <= .5 / LAMPS.duskSteps + 1e-9);
});
