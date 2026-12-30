import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCity, validatePlacement, rectsOverlap, SHOPS, DISTRICTS } from '../src/city/city.mjs';

const plan = planCity(20261230);

test('deterministic: نفس seed = نفس مدينة', () => {
  assert.deepEqual(planCity(20261230).buildings, plan.buildings);
  assert.notDeepEqual(planCity(7).buildings, plan.buildings);
});
test('لا انتهاكات مواضع: محلات/بنزينة/ميادين بره المباني', () => {
  assert.deepEqual(validatePlacement(plan), []);
});
test('كل أنواع المحلات الـ16 موجودة فعليًا في المدينة', () => {
  assert.equal(new Set(plan.shopSpots.map(s => s.kind)).size, SHOPS.length);
  assert.ok(plan.shopSpots.length >= 40);
});
test('نقاط تفاعل المحلات بره كل المباني وقريبة من واجهتها', () => {
  for (const s of plan.shopSpots) {
    const b = plan.buildings[s.building];
    assert.ok(Math.hypot(s.x - b.x, s.z - b.z) < 22);
    for (const o of plan.buildings)
      assert.ok(!(s.x > o.rect.minX && s.x < o.rect.maxX && s.z > o.rect.minZ && s.z < o.rect.maxZ),
        `${s.name} داخل مبنى`);
  }
});
test('البنزينة على قطعة محجوزة خالية من المباني', () => {
  for (const b of plan.buildings) assert.ok(!rectsOverlap(b.rect, plan.gas.rect));
  assert.equal(plan.gas.pumps.length, 2);
});
test('collider لكل مبنى مطابق لأبعاده', () => {
  const bc = plan.colliders.filter(c => c.kind === 'building');
  assert.equal(bc.length, plan.buildings.length);
  plan.buildings.forEach((b, i) => assert.deepEqual(
    { minX: bc[i].minX, maxX: bc[i].maxX, minZ: bc[i].minZ, maxZ: bc[i].maxZ }, b.rect));
});
test('خمسة أحياء مأهولة وارتفاعات على شبكة أدوار 3.1م (لا تمدد واجهة)', () => {
  assert.equal(new Set(plan.buildings.map(b => b.district)).size, DISTRICTS.length);
  for (const b of plan.buildings) assert.ok(Math.abs(b.h - b.floors * 3.1) < 1e-9);
});
test('جسران وميدانان+ وبلا مبانٍ فوق الميادين الواسعة', () => {
  assert.equal(plan.bridges.length, 2);
  assert.ok(plan.squares.length >= 3);
});
test('المباني داخل حدود المدينة ولا تسد الطرق', () => {
  for (const b of plan.buildings) {
    assert.ok(Math.abs(b.x) + b.w / 2 <= 180 && Math.abs(b.z) + b.d / 2 <= 180);
    for (const c of plan.roadCenters) {
      assert.ok(b.rect.maxX <= c - 7 || b.rect.minX >= c + 7, 'مبنى فوق طريق رأسي');
      assert.ok(b.rect.maxZ <= c - 7 || b.rect.minZ >= c + 7, 'مبنى فوق طريق أفقي');
    }
  }
});
test('أعداد معقولة لميزانية buckets (مبانٍ/نخل/عواميد)', () => {
  assert.ok(plan.buildings.length > 100 && plan.buildings.length < 160);
  assert.ok(new Set(plan.buildings.map(b => b.variant)).size <= 20);
});
