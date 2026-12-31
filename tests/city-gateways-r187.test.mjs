// بوابات أحياء قوسية r187: هوية خمسة أحياء فوق الشوارع بلا
// كسر مسار/تصادم وبلا draw calls جديدة (صناديق trim قائمة).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCity, planDistrictGateways, DISTRICT_PAVING } from '../src/city/city.mjs';

const plan = planCity(20261230);
const gateways = planDistrictGateways(plan);

test('خمس بوابات، واحدة لكل حي، بلون رصف حيّها', () => {
  assert.equal(gateways.length, 5);
  assert.deepEqual([...new Set(gateways.map(g => g.district))].sort(),
    ['corniche', 'market', 'popular', 'residential', 'upscale']);
  for (const g of gateways) assert.equal(g.color, DISTRICT_PAVING[g.district]);
});

test('أعمدة على الرصيف: بره الأسفلت والمباني والمحلات والمصدّمات القائمة', () => {
  for (const g of gateways) {
    assert.equal(g.pillars.length, 2);
    for (const p of g.pillars) {
      assert.ok(Math.abs(p.x - g.x) >= 8.59, 'عمود على الأسفلت');
      for (const b of plan.buildings)
        assert.ok(!(p.x + .8 > b.rect.minX && p.x - .8 < b.rect.maxX &&
          p.z + .8 > b.rect.minZ && p.z - .8 < b.rect.maxZ),
          `${g.name} عمود داخل مبنى`);
      for (const s of plan.shopSpots)
        assert.ok(Math.hypot(s.x - p.x, s.z - p.z) >= 3,
          `${g.name} عمود يزحم نقطة محل`);
      for (const c of plan.colliders)
        assert.ok(!(p.x + .8 > c.minX && p.x - .8 < c.maxX &&
          p.z + .8 > c.minZ && p.z - .8 < c.maxZ),
          `${g.name} عمود فوق مصدّم ${c.kind}`);
    }
  }
});

test('خلوص فوق الطريق: كل صندوق فوق الأسفلت قاعه >= 6.9م واللافتة >= 8.1م', () => {
  for (const g of gateways) {
    assert.ok(g.bannerBottom >= 8.1 && g.archTop >= 10.4);
    for (const bx of g.boxes) {
      if (Math.abs(bx.x - g.x) - bx.sx / 2 >= 7) continue; // بره الأسفلت كله (عمود رصيف)
      // صندوق مائل: قاعه التقريبي مركز ناقص نصف قطره الرأسي
      const bottom = bx.y - (Math.abs(Math.sin(bx.rz)) * bx.sx +
        Math.cos(bx.rz) * bx.sy) / 2;
      assert.ok(bottom >= 6.85, `${g.name} صندوق واطي ${bottom.toFixed(2)}م`);
    }
  }
});

test('تكلفة محسوبة: 40 قطعة/بوابة و278 مثلثًا بلا خطة مدينة متزحزحة', () => {
  for (const g of gateways) {
    assert.equal(g.boxes.length, 40);
    assert.equal(g.boxes.reduce((n, b) => n +
      (b.kind === 'solid' ? 10 : b.kind === 'cross' ? 8 : 4), 0), 278);
  }
  assert.deepEqual(planCity(20261230).buildings, plan.buildings);
  assert.deepEqual(planCity(20261230).shopSpots, plan.shopSpots);
});
