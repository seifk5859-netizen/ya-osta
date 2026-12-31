// مينيماب متتبّعة + خط مسار + HUD أصغر (وردية ليل فوق r123)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MINIMAP_VIEW_DRIVE, MINIMAP_VIEW_FOOT, minimapView, worldToMinimap,
  minimapEdgePoint, planRoutePoints, routeLength,
} from '../src/roads/minimap-view.mjs';

const CENTERS = [-180, -120, -60, 0, 60, 120, 180];
const onRoad = p => CENTERS.some(c => Math.abs(p.x - c) < 0.01 || Math.abs(p.z - c) < 0.01);

test('view window tracks the player and stays inside the world', () => {
  const v = minimapView({ x: 30, z: -40 });
  assert.equal(v.view, MINIMAP_VIEW_DRIVE);
  assert.equal(v.cx, 30); assert.equal(v.cz, -40);
  const c = worldToMinimap({ x: 30, z: -40 }, v);
  assert.ok(Math.abs(c.x - 132) < 0.01 && Math.abs(c.y - 132) < 0.01, 'player centred');
  // عند الكورنيش/الحواف النافذة لا تطلع بره العالم واللاعب يفضل جوه الكانفس
  for (const p of [{ x: -190, z: -195 }, { x: 195, z: 195 }, { x: 0, z: -205 }]) {
    const w = minimapView(p);
    assert.ok(w.minX >= -200 && w.maxX <= 200 && w.minZ >= -200 && w.maxZ <= 200);
    const q = worldToMinimap(p, w);
    assert.ok(q.x >= -20 && q.x <= 284 && q.y >= -20 && q.y <= 284, 'player near canvas');
  }
  assert.ok(MINIMAP_VIEW_FOOT < MINIMAP_VIEW_DRIVE, 'foot view closer than drive');
  assert.equal(minimapView(null).cx, 0, 'bad actor falls back to centre, no NaN');
  assert.ok(Number.isFinite(minimapView({ x: NaN, z: Infinity }).cz));
});

test('off-window target clamps to the edge instead of vanishing', () => {
  const v = minimapView({ x: 0, z: 0 });
  const far = worldToMinimap({ x: 180, z: -180 }, v);
  const e = minimapEdgePoint(far);
  assert.equal(e.clamped, true);
  assert.ok(e.x <= 250 && e.y >= 14, 'edge marker inside canvas');
  const near = minimapEdgePoint(worldToMinimap({ x: 10, z: 10 }, v));
  assert.equal(near.clamped, false);
});

test('route follows streets to the target, never through blocks', () => {
  const from = { x: 3, z: 26 }, to = { x: 123, z: -117 };
  const pts = planRoutePoints(from, to, CENTERS);
  assert.deepEqual(pts[0], from); assert.deepEqual(pts.at(-1), to);
  // كل قطعة وسطية على شارع (محور ثابت عند مركز شارع) — لا قطر عبر مباني
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (i + 1 < pts.length - 1)
      assert.ok(Math.abs(a.x - b.x) < 0.01 || Math.abs(a.z - b.z) < 0.01,
        `segment ${i} diagonal ${JSON.stringify([a, b])}`);
    assert.ok(onRoad(a), `waypoint ${i} off-road ${JSON.stringify(a)}`);
  }
  const len = routeLength(pts), manhattan = Math.abs(to.x - from.x) + Math.abs(to.z - from.z);
  assert.ok(len >= manhattan - 0.01 && len <= manhattan + 40, `route ${len} vs manhattan ${manhattan}`);
  // نفس الشارع: مسار مباشر بلا لفة
  const straight = planRoutePoints({ x: 2, z: 10 }, { x: -2, z: 110 }, CENTERS);
  assert.ok(routeLength(straight) <= 112, 'same street stays direct ' + routeLength(straight));
  // هدف قريب/فاسد لا يكسر الرسم
  assert.equal(planRoutePoints(from, from, CENTERS).length, 2);
  assert.deepEqual(planRoutePoints(null, to, CENTERS), []);
  assert.deepEqual(planRoutePoints(from, { x: NaN, z: 0 }, CENTERS), []);
  // حتمية
  assert.deepEqual(planRoutePoints(from, to, CENTERS), pts);
});

test('index.html wires tracking minimap + route and smaller short-landscape HUD', () => {
  const src = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(src.includes("from './src/roads/minimap-view.mjs'"), 'module wired, not dead code');
  assert.ok(src.includes('planRoutePoints(actor, target, roadCenters)'), 'route drawn to live target');
  assert.ok(src.includes('minimapView(actor, minimapViewM)'), 'window follows actor');
  assert.ok(src.includes('drawImage(minimapStatic,'), 'static layer cropped, not redrawn per frame');
  // HUD أصغر في landscape قصير (موبايل بالعرض): خريطة/عداد/لوحة أصغر من 96/82/210
  const tier = src.match(/hudSmall124[\s\S]*?#minimap\{width:(\d+)px/);
  assert.ok(tier && +tier[1] < 96, 'short-landscape minimap smaller than 96');
  assert.ok(/min-width:156px;max-width:156px/.test(src), 'short-landscape top panel narrower');
  // لا كسر لواجهات توحة: ملفاتها لم تُلمس من هذا الباتش (فحص نصي للتجاوزات الباقية)
  const touch = readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  assert.ok(touch.includes('#minimap{width:64px!important'), 'touha narrow-landscape override intact');
});
