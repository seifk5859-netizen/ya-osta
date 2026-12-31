// اختبارات حارس مواضع النخل والتنويع الحتمي (تمارا)
// node --test tests/palms.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PALMS, guardPalms, palmVariation, palmViolations, validatePalms } from '../src/roads/palms.mjs';
import { ZEBRA, zebraSpan } from '../src/roads/markings.mjs';
import { planCity } from '../src/city/city.mjs';

const centers = [-180, -120, -60, 0, 60, 120, 180];
const plan = planCity();
const guarded = guardPalms(plan.palms, plan.roadCenters);

test('خطة المدينة الفعلية: 84 نخلة، الحارس ينقل المخالف ولا يحذف', () => {
  assert.equal(plan.palms.length, 84);
  assert.equal(guarded.palms.length, 84);
  assert.equal(guarded.dropped, 0);
  assert.ok(guarded.moved >= 9, `نُقلت ${guarded.moved}`);
  assert.deepEqual(validatePalms(guarded.palms, plan.roadCenters), []);
});

test('لا نخلة بعد الحارس في زيبرا/أسفلت تقاطع/جزيرة/فتحة يوتيرن', () => {
  for (const p of guarded.palms) {
    assert.deepEqual(palmViolations(p, centers), [], `${p.x},${p.z}`);
    assert.ok(!(Math.abs(p.x) < PALMS.medianHalf + PALMS.trunkR && Math.abs(p.z) < 187));
    for (const u of PALMS.uTurnAt)
      assert.ok(!(Math.abs(p.x) < PALMS.zebraInner && Math.abs(p.z - u) < PALMS.uTurnHalf));
  }
});

test('نخلة مصنوعة في نطاق زيبرا تُرحَّل لركن رصيف لا تُحذف', () => {
  const g = guardPalms([{ x: 8.2, z: 57 }], centers); // داخل زيبرا تقاطع (0,60)
  assert.equal(g.moved, 1);
  assert.equal(g.dropped, 0);
  assert.deepEqual(validatePalms(g.palms, centers), []);
  // ركن 8.6 لم يعد يجتاز خلوص الزيبرا 2م بعد اتساع الامتداد لـ6.3
  // (dx=1.9) فالترحيل يقع عند 12م من مركز التقاطع (حزمة s)
  assert.ok(Math.abs(Math.abs(g.palms[0].z - 60) - 12) < 1e-9);
});

test('المدقق يمسك نخلة على الجزيرة وأخرى في فتحة يوتيرن وثالثة في زيبرا', () => {
  const v = validatePalms([{ x: 0, z: 20 }, { x: 0, z: -30 }, { x: 8.2, z: 57 }], centers);
  assert.ok(v.some(s => s.includes('الجزيرة')), v.join('؛'));
  assert.ok(v.some(s => s.includes('يوتيرن')), v.join('؛'));
  assert.ok(v.some(s => s.includes('زيبرا')), v.join('؛'));
});

test('حتمية: نفس المدخل نفس الخطة والتنويع كل مرة', () => {
  assert.deepEqual(guardPalms(plan.palms, plan.roadCenters), guarded);
  assert.deepEqual(palmVariation(8.2, 51.4), palmVariation(8.2, 51.4));
});

test('تنويع فعلي: ارتفاعات وعدد سعف وألوان مختلفة بين النخل', () => {
  const vs = guarded.palms.map(p => palmVariation(p.x, p.z));
  assert.ok(new Set(vs.map(v => v.heightScale.toFixed(3))).size > 60);
  assert.ok(new Set(vs.map(v => v.fronds)).size >= 3);
  assert.ok(new Set(vs.map(v => v.frondTint.toFixed(3))).size > 60);
  for (const v of vs) {
    assert.ok(v.heightScale >= 0.82 && v.heightScale <= 1.2);
    assert.ok(v.fronds >= 6 && v.fronds <= 9);
    assert.ok(v.lean >= 0 && v.lean <= 0.075);
  }
});

test('مدخلات منحلة لا تكسر الحارس ولا المدقق', () => {
  assert.deepEqual(guardPalms(null, centers), { palms: [], moved: 0, dropped: 0 });
  assert.equal(guardPalms([{ x: NaN, z: 0 }], centers).dropped, 1);
  assert.deepEqual(validatePalms(null, centers), ['خطة نخل ناقصة']);
});

test('ثوابت الحارس مطابقة لهندسة الزيبرا المرسومة (حزمة s)', () => {
  assert.equal(PALMS.zebraInner, ZEBRA.bandInner);
  assert.equal(PALMS.zebraOuter, ZEBRA.bandInner + ZEBRA.bandDepth); // 10.7
  assert.equal(PALMS.zebraHalfSpan, zebraSpan() / 2); // 6.3
  assert.equal(PALMS.stopAt, ZEBRA.stopOffset); // 12.2
  // نخلة في الجزء العميق الجديد من النطاق (10.2) مخالفة، وعند الحافة
  // الخارجية للمدينة لا عبور مرسوم فلا مخالفة زيبرا هناك
  assert.ok(palmViolations({ x: 0, z: 70.2 }, centers).some(v => v.includes('زيبرا')));
  assert.ok(!palmViolations({ x: 8.2, z: 190.2 }, centers).some(v => v.includes('زيبرا')));
});
