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
  assert.ok(src.includes('planRoutePoints(actor, target, roadCenters, routeOpts)'), 'route drawn to live target');
  // الاتجاه الفعلي من player.heading نفسه (لا heading البطل ولا ثابت)، والسرعة
  // بإشارتها، وفتحات جزيرة x=0 الحقيقية؛ ماشيًا بلا قيد اتجاه
  assert.ok(src.includes('forward: { x: -Math.sin(player.heading), z: -Math.cos(player.heading) }'),
    'route forward is the car nose, same vector as the heading tick');
  assert.ok(src.includes('speed: player.speed, uTurnOpenings: medianPlan.openings'),
    'signed speed + real median openings wired');
  assert.ok(src.includes('const routeOpts = foot ? null :'), 'foot route unconstrained');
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

const has = (pts, x, z) => pts.some(p => Math.abs(p.x - x) < 0.01 && Math.abs(p.z - z) < 0.01);
// أول قطعة على الشارع بعد إسقاط البداية: اتجاهها هو ما يطلبه الخط من السواق
const firstRoadDir = pts => {
  const a = pts[1], b = pts[2];
  return { x: Math.sign(b.x - a.x), z: Math.sign(b.z - a.z) };
};

test('route respects car heading: moving car is never told to reverse-turn at once', () => {
  const north = { forward: { x: 0, z: -1 }, speed: 8 };
  // هدف ورا العربية على نفس الشارع وهي ماشية شمالًا: يكمل للتقاطع اللي قدامه
  // ويلف هناك ويرجع، لا خط جنوبًا فورًا من مكانه
  const behind = planRoutePoints({ x: 63.4, z: 26 }, { x: 63.4, z: 86 }, CENTERS, north);
  assert.deepEqual(firstRoadDir(behind), { x: 0, z: -1 }, 'continues forward first');
  assert.ok(has(behind, 60, 0), 'turns at the junction ahead');
  assert.deepEqual(behind.at(-1), { x: 63.4, z: 86 });
  // هدف قدام: مباشر بلا لفة ولا نتوء للتقاطع
  const ahead = planRoutePoints({ x: 63.4, z: 26 }, { x: 63.4, z: -86 }, CENTERS, north);
  assert.deepEqual(firstRoadDir(ahead), { x: 0, z: -1 });
  assert.ok(!has(ahead, 60, 0) || routeLength(ahead) <= 120, 'ahead stays direct');
  assert.ok(routeLength(ahead) <= 120);
  // هدف على شارع عرضي وراه: للأمام ثم حول البلوك، لا عكس فوري
  const cross = planRoutePoints({ x: 63.4, z: 26 }, { x: 123, z: 86 }, CENTERS, north);
  assert.deepEqual(firstRoadDir(cross), { x: 0, z: -1 });
  assert.ok(has(cross, 120, 0), 'loops around the block ahead');
  // شرقًا على شارع أفقي وهدف وراه غربًا: نفس القاعدة بمحور تاني
  const east = planRoutePoints({ x: 26, z: 63.4 }, { x: -86, z: 63.4 }, CENTERS,
    { forward: { x: 1, z: 0 }, speed: 8 });
  assert.deepEqual(firstRoadDir(east), { x: 1, z: 0 });
  assert.ok(has(east, 60, 60), 'turns at junction ahead (east)');
  // وهي بتعدي تقاطع في حارتها الشمالية لا تُسقَط على الشارع العرضي الأقرب
  // لمركزه فيظهر لف مستحيل في أمتار: يكمل للتقاطع نفسه ويلف عنده
  const crossing = planRoutePoints({ x: 63.4, z: 1 }, { x: 63.4, z: 60 }, CENTERS, north);
  assert.deepEqual(firstRoadDir(crossing), { x: 0, z: -1 }, 'lane road wins while crossing');
  assert.ok(has(crossing, 60, 0));
  // اتجاه قطري أثناء لفة: القطعة الشمالية لا تُعاقَب كعكس
  const diag = planRoutePoints({ x: 63.4, z: 26 }, { x: 63.4, z: 86 }, CENTERS,
    { forward: { x: 0.7, z: -0.7 }, speed: 8 });
  assert.ok(has(diag, 60, 0), 'diagonal heading still goes forward to junction');
  // بلا forward (مشي/نداء قديم): الأقصر كما في r125، وforward فاسد لا يكسر
  const foot = planRoutePoints({ x: 63.4, z: 26 }, { x: 63.4, z: 86 }, CENTERS);
  assert.deepEqual(firstRoadDir(foot), { x: 0, z: 1 }, 'unconstrained stays shortest');
  assert.deepEqual(planRoutePoints({ x: 63.4, z: 26 }, { x: 63.4, z: 86 }, CENTERS,
    { forward: { x: NaN, z: 0 }, speed: 8 }), foot);
  // سرعة فاسدة مع اتجاه صالح: افتراض ماشية، لا طلب عكسي
  assert.ok(has(planRoutePoints({ x: 63.4, z: 26 }, { x: 63.4, z: 86 }, CENTERS,
    { forward: { x: 0, z: -1 }, speed: NaN }), 60, 0));
  // حتمية مع الاتجاه
  assert.deepEqual(planRoutePoints({ x: 63.4, z: 26 }, { x: 63.4, z: 86 }, CENTERS, north), behind);
});

test('u-turn happens at an opening or road end when that is the forward option', () => {
  const openings = [{ x: 0, z: -30 }, { x: 0, z: 90 }]; // فتحتا جزيرة x=0 الحقيقيتان
  // شمالًا على المحور وهدف وراه: الفتحة اللي قدامه أقرب من التقاطع اللي بعدها
  const viaOpening = planRoutePoints({ x: 3.4, z: -10 }, { x: 3.4, z: 30 }, CENTERS,
    { forward: { x: 0, z: -1 }, speed: 8, uTurnOpenings: openings });
  assert.deepEqual(firstRoadDir(viaOpening), { x: 0, z: -1 });
  assert.ok(has(viaOpening, 0, -30), 'turns at the median opening ahead');
  assert.ok(!has(viaOpening, 0, -60), 'does not overshoot to the far junction');
  // بلا بيانات فتحات يلف عند التقاطع اللي قدامه بدل العكس الفوري برضه
  const viaJunction = planRoutePoints({ x: 3.4, z: -10 }, { x: 3.4, z: 30 }, CENTERS,
    { forward: { x: 0, z: -1 }, speed: 8 });
  assert.ok(has(viaJunction, 0, -60));
  // طالع بره آخر تقاطع لنهاية الأسفلت وهدف وراه: يكمل لنهاية الشارع ويلف
  const roadEnd = planRoutePoints({ x: 63.4, z: 184 }, { x: 63.4, z: 120 }, CENTERS,
    { forward: { x: 0, z: 1 }, speed: 8 });
  assert.deepEqual(firstRoadDir(roadEnd), { x: 0, z: 1 }, 'continues to road end');
  assert.ok(has(roadEnd, 60, 187), 'turnaround point at asphalt end');
  // فتحة فاسدة/بره الشبكة تُتجاهل ولا تكسر المسار
  const bad = planRoutePoints({ x: 3.4, z: -10 }, { x: 3.4, z: 30 }, CENTERS,
    { forward: { x: 0, z: -1 }, speed: 8, uTurnOpenings: [{ x: NaN, z: 0 }, { x: 33, z: 33 }, null] });
  assert.ok(has(bad, 0, -60), 'bad openings ignored, junction fallback');
});

test('stopped car may u-turn in place, except across the median mid-block', () => {
  const openings = [{ x: 0, z: -30 }, { x: 0, z: 90 }];
  // واقف وهدف قريب وراه على شارع بلا جزيرة: يوتيرن في مكانه أصدق من لفة بلوك
  const stopped = planRoutePoints({ x: 63.4, z: 26 }, { x: 63.4, z: 36 }, CENTERS,
    { forward: { x: 0, z: -1 }, speed: 0 });
  assert.deepEqual(firstRoadDir(stopped), { x: 0, z: 1 });
  assert.ok(routeLength(stopped) <= 20, 'stopped u-turn stays short');
  // راجع ريفرس أصلًا: نفس معاملة الواقف لا عقوبة ماشي للأمام
  assert.deepEqual(planRoutePoints({ x: 63.4, z: 26 }, { x: 63.4, z: 36 }, CENTERS,
    { forward: { x: 0, z: -1 }, speed: -2 }), stopped);
  // واقف على محور الجزيرة وهدف الناحية التانية منتصف بلوك: العبور المباشر
  // يخبط الجزيرة، فالمسار يروح للتقاطع اللي قدامه ويرجع الناحية التانية
  const median = planRoutePoints({ x: 3.4, z: 30 }, { x: -3.4, z: 30 }, CENTERS,
    { forward: { x: 0, z: -1 }, speed: 0, uTurnOpenings: openings });
  assert.deepEqual(firstRoadDir(median), { x: 0, z: -1 });
  assert.ok(has(median, 0, 0), 'crosses at junction, not through median');
  assert.ok(routeLength(median) > 50);
});

test('lane-offset route runs in the right-hand lane, not over the median', () => {
  // جنوبًا على محور الجزيرة x=0: حارة السير x=-3.4 لا فوق الجزيرة
  const south = planRoutePoints({ x: -3.4, z: 26 }, { x: -3.4, z: 150 }, CENTERS,
    { forward: { x: 0, z: 1 }, speed: 8, laneOffset: 3.4 });
  assert.ok(south.length >= 2);
  for (const p of south) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
    assert.ok(Math.abs(p.x + 3.4) < 0.01, `southbound lane x=${p.x}`);
  }
  // شمالًا ثم شرقًا: شمالي x=+3.4 وشرقي z=center+3.4، زاوية واحدة نظيفة
  const ne = planRoutePoints({ x: 3.4, z: 90 }, { x: 90, z: 3.4 }, CENTERS,
    { forward: { x: 0, z: -1 }, speed: 8, laneOffset: 3.4 });
  assert.ok(ne.some(p => Math.abs(p.x - 3.4) < 0.01 && p.z < 60),
    'northbound leg in x=+3.4 lane');
  assert.ok(ne.some(p => Math.abs(p.z - 3.4) < 0.01 && p.x > 30),
    'eastbound leg in z=+3.4 lane');
  for (let i = 1; i < ne.length; i++)
    assert.ok(Math.hypot(ne[i].x - ne[i - 1].x, ne[i].z - ne[i - 1].z) < 130,
      'no jump at the corner join');
  // بلا laneOffset المسار القديم على المنتصف حرفيًا (مشاة/توافق)
  const plain = planRoutePoints({ x: -3.4, z: 26 }, { x: -3.4, z: 150 }, CENTERS,
    { forward: { x: 0, z: 1 }, speed: 8 });
  assert.ok(plain.some(p => Math.abs(p.x) < 0.01), 'centreline default unchanged');
});

test('host wiring: minimap never blocks buttons, one shared lane graph', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /#minimap\{[^}]*pointer-events:none;z-index:4\}/,
    'minimap pointer-events none under touch cluster z8');
  assert.match(html, /#minimap\{width:72px;height:72px/,
    'short-landscape minimap shrunk inside button reserve');
  assert.match(html, /laneOffset: 3\.4/, 'driving route in right lane');
  assert.match(html, /const trafficGraph = window\.__laneGraph;/,
    'traffic uses the shared lane graph');
  assert.ok(!html.includes('const laneNodes = [], laneEdges = [];'),
    'manual duplicate lane graph removed');
  assert.match(html, /castScene\?\.setQuality\?\.\(q\)/,
    'cast balconies follow quality');
});
