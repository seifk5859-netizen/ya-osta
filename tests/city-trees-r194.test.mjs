// Street trees over r193 (city+perf slice): pure-plan guards.
// Run: node --test tests/city-trees-r194.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCity, planStreetTrees, validatePlacement, MOSQUE,
  HOSPITAL } from '../src/city/city.mjs';

const plan = planCity(20261230);
const distRect = (x, z, r) => Math.hypot(
  Math.max(r.minX - x, 0, x - r.maxX),
  Math.max(r.minZ - z, 0, z - r.maxZ));

test('شجر شوارع حتمي: أركان وقطع فاضية وثلاثة أنواع بألوان أحياء', () => {
  const a = planStreetTrees(plan), b = planStreetTrees(plan);
  assert.deepEqual(a.trees, b.trees);
  assert.ok(a.trees.length >= 60, `trees ${a.trees.length}`);
  assert.ok(a.corner >= 45 && a.lot >= 8,
    `corner ${a.corner} lot ${a.lot}`);
  assert.deepEqual(Object.keys(a.species).sort(),
    ['ficus', 'jacaranda', 'poinciana']);
  for (const sp of Object.values(a.species)) assert.ok(sp >= 8);
  // نوع الحي: جاكرندا لا تظهر في الشعبية وبونسيانا لا في الراقي
  for (const t of a.trees) {
    if (t.district === 'popular') assert.notEqual(t.species, 'jacaranda');
    if (t.district === 'upscale') assert.notEqual(t.species, 'poinciana');
  }
  // كسر انتظام فعلي: ارتفاعات وأنصاف أقطار وزوايا متفاوتة
  assert.ok(new Set(a.trees.map(t => t.h.toFixed(2))).size > 30);
  assert.ok(new Set(a.trees.map(t => t.r.toFixed(2))).size > 30);
  assert.ok(new Set(a.trees.map(t => t.ry.toFixed(2))).size > 30);
});

test('لا شجرة على أسفلت/مبنى/محل/مدخل/عمود/نخلة/خدمة، وقاع مظلة آمن', () => {
  for (const seed of [20261230, 7, 1, 42, 2026]) {
    const p = planCity(seed), { trees } = planStreetTrees(p);
    assert.ok(trees.length >= 55, `seed ${seed} trees ${trees.length}`);
    for (const t of trees) {
      for (const c of p.roadCenters) {
        assert.ok(Math.abs(t.x - c) >= 7.6, `seed ${seed} trunk on vertical road`);
        assert.ok(Math.abs(t.z - c) >= 7.6, `seed ${seed} trunk on horizontal road`);
      }
      for (const b of p.buildings)
        assert.ok(distRect(t.x, t.z, b.rect) >= .95,
          `seed ${seed} trunk in building`);
      for (const s of p.shopSpots)
        assert.ok(Math.hypot(s.x - t.x, s.z - t.z) >= 3,
          `seed ${seed} tree over shop ${s.name}`);
      for (const e of p.entrances)
        assert.ok(Math.hypot(e.x - t.x, e.z - t.z) >= 2.4,
          `seed ${seed} tree at entrance`);
      for (const l of p.lamps)
        assert.ok(Math.hypot(l.x - t.x, l.z - t.z) >= 2.6,
          `seed ${seed} tree at lamp`);
      for (const palm of p.palms)
        assert.ok(Math.hypot(palm.x - t.x, palm.z - t.z) >= 3,
          `seed ${seed} tree at palm`);
      for (const r of [p.gas.rect, MOSQUE.rect, HOSPITAL.rect,
        ...p.services.map(sv => sv.rect)])
        assert.ok(distRect(t.x, t.z, r) >= .45,
          `seed ${seed} tree in service plot`);
      assert.ok(!p.colliders.some(c => t.x + .32 > c.minX &&
        t.x - .32 < c.maxX && t.z + .32 > c.minZ && t.z - .32 < c.maxZ),
        `seed ${seed} tree in collider`);
      // خلوص مظلة فوق أي مركبة، ونصف قطرها مسقوف ببعد الواجهة
      assert.ok(t.bottom >= 3.65 - 1e-9, `canopy bottom ${t.bottom}`);
      const dFacade = Math.min(...p.buildings.map(b =>
        distRect(t.cx, t.cz, b.rect)));
      assert.ok(t.r <= dFacade + 1.05 || t.r <= 1.6 + 1e-9,
        `canopy into facade r=${t.r} d=${dFacade}`);
    }
    // لا شجرتان متلاصقتان
    for (let i = 0; i < trees.length; i++)
      for (let j = i + 1; j < trees.length; j++)
        assert.ok(Math.hypot(trees[i].x - trees[j].x,
          trees[i].z - trees[j].z) >= 4, `seed ${seed} trees overlap`);
    assert.deepEqual(validatePlacement(p), [], `seed ${seed}`);
  }
});

test('خطة الشجر لا تزحزح المدينة: محلات/مصدّمات الخطة كما هي', () => {
  const before = structuredClone({
    shops: plan.shopSpots, colliders: plan.colliders,
    buildings: plan.buildings });
  planStreetTrees(plan);
  assert.deepEqual(plan.shopSpots, before.shops);
  assert.deepEqual(plan.colliders, before.colliders);
  assert.deepEqual(plan.buildings, before.buildings);
});
