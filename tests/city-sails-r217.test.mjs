// أشرعة محلات مائلة + يافطتا جامع/مستشفى r217: هوية أحياء
// فوق واجهات المحلات بلا سد رصيف/مدخل وبلا draw calls جديدة.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planCity, planShopSails, planDistrictGateways,
  DISTRICT_PAVING, validatePlacement, SHOP_WALL_C, BALCONY_C,
  balconyColorOf } from '../src/city/city.mjs';

const plan = planCity(20261230);
const sails = planShopSails(plan);

test('شراع لكل محل تقريبًا، بلون حيّه، وحتمي بلا تزحيح خريطة', () => {
  assert.ok(sails.length >= plan.signs.length - 2,
    `${sails.length}/${plan.signs.length}`);
  assert.deepEqual(planShopSails(plan), sails);
  assert.deepEqual(planCity(20261230).buildings, plan.buildings);
  assert.deepEqual(planCity(20261230).shopSpots, plan.shopSpots);
  for (const s of sails)
    assert.equal(s.color, DISTRICT_PAVING[s.district]);
  assert.ok(new Set(sails.map(s => s.district)).size >= 4,
    'ألوان أحياء متعددة لا لون واحد');
  assert.deepEqual(validatePlacement(plan), []);
});

test('خلوص: قاع فوق اليافطة والمشاة وبروز فوق الرصيف وحده', () => {
  for (const s of sails) {
    assert.ok(s.bottom >= 4.9, `${s.name} قاع واطي ${s.bottom}`);
    assert.ok(s.bottom > s.signTop + .2,
      `${s.name} يحجب يافطته`);
    assert.ok(s.protrude <= s.toAsphalt - .25,
      `${s.name} يعلو فوق الأسفلت`);
    assert.ok(s.protrude >= 1.2 && s.width >= 6,
      `${s.name} شراع غير مقروء`);
    assert.ok(Math.abs(s.skew) >= .8, 'حافة قطرية تكسر المربع');
  }
  // إزاحة قطرية بالاتجاهين لا قالب مائل واحد مكرر
  assert.ok(sails.some(s => s.skew > 0) && sails.some(s => s.skew < 0));
});

test('بذور أخرى: لا شراع فوق أسفلت ولا قاع واطي', () => {
  for (const seed of [7, 1, 42, 2026]) {
    const p = planCity(seed);
    for (const s of planShopSails(p)) {
      assert.ok(s.protrude <= s.toAsphalt - .25, `seed ${seed}`);
      assert.ok(s.bottom >= 4.9, `seed ${seed}`);
    }
    assert.deepEqual(validatePlacement(p), [], `seed ${seed}`);
  }
});

test('يافطتا جامع/مستشفى نصيتان في أطلس قائم وbuckets قائمة', () => {
  const src = readFileSync(new URL('../src/city/city.mjs',
    import.meta.url), 'utf8');
  assert.ok(src.includes("g.fillText(MOSQUE.name, 1536, 1220"),
    'اسم الجامع مرسوم في خلية الأطلس الفاضية 19');
  assert.ok(src.includes("g.fillText('مستشفى'") &&
    src.includes("g.fillText('النور'"), 'اسم المستشفى مرسوم');
  assert.ok(src.includes('landmarkTextSigns = 4'));
  assert.ok(src.includes('shopSails: shopSails.length'));
  assert.ok(src.includes('gatewayFins') && src.includes('bridgeStripes'));
  // زعنفة لكل عمود بوابة: 5 بوابات × عمودين
  assert.equal(planDistrictGateways(plan).length * 2, 10);
});

test('دعامتا شراع لكل محل: قاعدة جنب اليافطة وطرف عند الركن الخارجي', () => {
  for (const s of sails) {
    assert.equal(s.supports, 2);
    assert.ok(s.strutU > s.signHalfW + .9,
      `${s.name} دعامة فوق نص اليافطة`);
    assert.ok(s.strutBaseY >= 3.9 && s.strutTopY < s.outerY &&
      s.strutTopY > s.strutBaseY, `${s.name} دعامة غير قطرية`);
    assert.ok(s.strutU < s.width / 2, `${s.name} قاعدة بره الشراع`);
  }
  const src = readFileSync(new URL('../src/city/city.mjs',
    import.meta.url), 'utf8');
  assert.ok(src.includes('shopSailStruts: shopSails.length * 2'));
  assert.ok(src.includes('shopSailTris: shopSails.length * 12'));
});

test('ألوان واجهات وبلكونات غير رمادية ومتمايزة', () => {
  assert.equal(new Set(SHOP_WALL_C).size, 16);
  const spread = hex => { const c = [1, 3, 5].map(i =>
    parseInt(hex.slice(i, i + 2), 16)); return Math.max(...c) - Math.min(...c); };
  for (const hex of SHOP_WALL_C) assert.ok(spread(hex) >= 18, hex);
  assert.ok(new Set(plan.buildings.map((b, i) =>
    balconyColorOf(i))).size >= 6, 'دهان بلكونات واحد لكل المدينة');
  assert.equal(BALCONY_C.length, 8);
  // قوس بوابة مخطط بلون الحي والرمل لا لون واحد
  for (const g of planDistrictGateways(plan)) {
    const arch = g.boxes.filter(b => b.y > 8 && b.sy === .7);
    assert.ok(arch.some(b => b.color === g.color) &&
      arch.some(b => b.color !== g.color), `${g.name} قوس غير مخطط`);
  }
});
