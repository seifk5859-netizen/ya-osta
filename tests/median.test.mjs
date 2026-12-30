// tests/median.test.mjs — جزيرة x=0 وفتحات اليوتيرن: node --test tests/median.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEDIAN, planMedian, validateMedian } from '../src/roads/median.mjs';
import { LANE_OFFSET } from '../src/roads/traffic.mjs';

const centers = [-180, -120, -60, 0, 60, 120, 180]; // زي index/city
const plan = planMedian(centers);

test('قطع الجزيرة بين التقاطعات بالضبط (خلوص 12م، فتحتان منتصف بلوك)', () => {
  assert.deepEqual(plan.segments.map(s => [s.z0, s.z1]), [
    [-168, -132], [-108, -72], [-48, -35], [-25, -12],
    [12, 48], [72, 85], [95, 108], [132, 168],
  ]);
  assert.equal(plan.segments.reduce((a, s) => a + s.length, 0), 196);
});

test('لا قطعة تقرب من زيبرا أو خط توقف أي تقاطع', () => {
  for (const s of plan.segments) for (const c of centers) {
    assert.ok(s.z1 <= c - 10.825 || s.z0 >= c + 10.825,
      `قطعة ${s.z0}..${s.z1} عند تقاطع ${c}`);
  }
  assert.deepEqual(validateMedian(plan, centers), []);
});

test('فتحتا يوتيرن متمركزتان، 10م صافية، بعيد عن التقاطعات والمطبات', () => {
  assert.deepEqual(plan.openings.map(o => [o.z, o.z0, o.z1]),
    [[-30, -35, -25], [90, 85, 95]]);
  for (const o of plan.openings) {
    for (const c of centers) assert.ok(Math.abs(o.z - c) >= 30); // منتصف بلوك
    for (const bump of [-90, 30, 150]) assert.ok(Math.abs(o.z - bump) > 10);
  }
});

test('العرض يسيب خلوص جسم عربية من مركز الحارة وبداية اللاعب', () => {
  assert.ok(MEDIAN.width / 2 + 0.9 < LANE_OFFSET); // 1.2+0.9 < 3.4
  assert.ok(MEDIAN.width / 2 + 1.35 < 3.5); // تصادم اللاعب من x=-3.5
  for (const s of plan.segments) {
    assert.equal(s.minX, -1.2); assert.equal(s.maxX, 1.2);
    assert.ok(!(26 > s.minZ && 26 < s.maxZ && Math.abs(-3.5) < 1.2 + 1.35));
  }
});

test('حتمية وشبكة غير منتظمة وبلوك قصير بلا قطعة', () => {
  assert.deepEqual(planMedian(centers), plan);
  const odd = planMedian([-100, -40, 0, 90], { uTurnAt: [] });
  assert.deepEqual(odd.segments.map(s => [s.z0, s.z1]),
    [[-88, -52], [-28, -12], [12, 78]]);
  assert.deepEqual(planMedian([0, 20]).segments, []); // 20-24 < minSegment
  assert.deepEqual(planMedian([]).segments, []);
  assert.deepEqual(planMedian(null).openings, []);
});

test('فتحة ملزوقة في تقاطع أو بلا باقٍ كافٍ لا تُقص', () => {
  assert.deepEqual(planMedian(centers, { uTurnAt: [5] }).openings, []);
  assert.deepEqual(planMedian(centers, { uTurnAt: [48] }).openings, []);
});

test('المدقق يمسك قطعة مزاحة وفتحة مسدودة وعرض زاحم', () => {
  const shifted = planMedian(centers);
  shifted.segments[0] = { ...shifted.segments[0], z0: -175, minZ: -175 };
  assert.ok(validateMedian(shifted, centers).length > 0);
  const blocked = planMedian(centers, { uTurnAt: [] });
  blocked.openings = [{ x: 0, z: -30, z0: -35, z1: -25 }];
  assert.ok(validateMedian(blocked, centers).some(v => v.includes('تسد')));
  const wide = planMedian(centers, { width: 5.4 });
  assert.ok(validateMedian(wide, centers).some(v => v.includes('يزحم')));
});
