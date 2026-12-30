// اختبارات أعمدة جزيرة x=0 وعامل الغسق (تمارا) — node --test tests/lamps.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAMPS, duskFactor, lampGlowIntensity, planMedianLamps, validateLamps } from '../src/roads/lamps.mjs';
import { planMedian } from '../src/roads/median.mjs';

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
