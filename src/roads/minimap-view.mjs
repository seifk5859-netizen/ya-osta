// مينيماب متتبّعة (وردية ليل فوق r123): نافذة حول اللاعب بدل المدينة كلها
// مضغوطة في 96px، وخط مسار على الشوارع نفسها للهدف بدل خط مستقيم يخترق
// المباني. حسابات نقية بلا THREE/canvas/rnd فتتختبر في node، والمضيف يرسم.
export const MINIMAP_WORLD = 400; // نطاق الطبقة الثابتة: عالم -200..200 (markings.mjs)
export const MINIMAP_VIEW_DRIVE = 190; // ~3 بلوكات: الشارع الجاي والتقاطع اللي بعده باينين
export const MINIMAP_VIEW_FOOT = 130; // ماشيًا أبطأ: تفاصيل أقرب لنفس الحجم

const fin = v => Number.isFinite(v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// نافذة العرض حول اللاعب، مركزها مقصوص جوه العالم فلا فراغ أسود عند الحواف
// (اللاعب يخرج عن المنتصف قرب الكورنيش/الحدود بدل ما الخريطة تطلع بره المدينة).
export function minimapView(actor, viewMeters = MINIMAP_VIEW_DRIVE, world = MINIMAP_WORLD) {
  const view = clamp(fin(viewMeters) ? viewMeters : MINIMAP_VIEW_DRIVE, 60, world);
  const half = view / 2, lim = world / 2 - half;
  const cx = fin(actor?.x) ? clamp(actor.x, -lim, lim) : 0;
  const cz = fin(actor?.z) ? clamp(actor.z, -lim, lim) : 0;
  return { cx, cz, view, minX: cx - half, minZ: cz - half, maxX: cx + half, maxZ: cz + half };
}

// عالم -> بكسل كانفس المينيماب (الشمال/البحر فوق زي الطبقة الثابتة).
export function worldToMinimap(p, view, S = 264) {
  return { x: (p.x - view.minX) / view.view * S, y: (p.z - view.minZ) / view.view * S };
}

export const minimapInside = (q, S = 264, inset = 0) =>
  q.x >= inset && q.y >= inset && q.x <= S - inset && q.y <= S - inset;

// هدف بره النافذة: علامة على الحافة في اتجاهه بدل ما يختفي خالص.
export function minimapEdgePoint(q, S = 264, inset = 14) {
  return { x: clamp(q.x, inset, S - inset), y: clamp(q.y, inset, S - inset),
    clamped: !minimapInside(q, S, inset) };
}

// أقرب نقطة على أي شارع (عمودي x=مركز أو أفقي z=مركز، بطول الأسفلت ±187).
// مع forward وعربية على الأسفلت فعلًا (≤9م من مركز): الشارع الموازي لاتجاهها
// يكسب ولو مركز الشارع العرضي أقرب لحظيًا — عربية شمالًا في حارة x=63.4 وهي
// بتعدي تقاطع z=0 كانت تُسقَط على الشارع الأفقي فيضيع اتجاهها ويظهر لف
// مستحيل في 3م. بره الأسفلت يفضل الأقرب كما هو (لا قطر عبر بلوك لشارع موازي).
function projectToRoad(p, centers, roadEnd = 187, forward = null) {
  let best = null;
  for (const c of centers) {
    const cand = [
      { x: c, z: clamp(p.z, -roadEnd, roadEnd), axis: Math.abs(forward?.z ?? 1) },
      { x: clamp(p.x, -roadEnd, roadEnd), z: c, axis: Math.abs(forward?.x ?? 1) },
    ];
    for (const q of cand) {
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      const score = forward && d <= 9 ? d + (1 - q.axis) * 10 : d;
      if (!best || score < best.score) best = { x: q.x, z: q.z, d, score };
    }
  }
  return best;
}

// مسار على شبكة الشوارع: من اللاعب لأقرب شارع، عبر التقاطعات، ثم للهدف.
// بيرجع نقاط عالم [{x,z}...] أو [] لمدخلات فاسدة. لا خط عبر بلوك مباني ولا
// ادّعاء ملاحة أدق من الشبكة (خطوط مركزية، لا حارات/جانب رصيف).
//
// اتجاه السير (opts اختياري، غيابه = سلوك r125 الأقصر بلا اتجاه — للمشي):
//   forward: {x,z} اتجاه وش العربية في العالم (المضيف يحوّل heading إليه،
//            فلا التباس إشارة بين اتفاقيات السواق والبطل هنا).
//   speed:   م/ث بإشارة على forward؛ غيابه/فساده مع forward = عربية ماشية
//            (افتراض آمن لا يطلب عكسي). واقفة/راجعة ريفرس: يوتيرن فوري ممكن
//            فيزيائيًا فيُسعَّر كمناورة بطيئة لا كمستحيل، ويقلّ تدرّجيًا مع
//            السرعة بدل قفزة عند عتبة واحدة تقلّب الخط رايح جاي.
//   uTurnOpenings: [{x,z}] فتحات يوتيرن حقيقية (جزيرة x=0 في index) تصبح
//            عقد لفّ، ووجودها يعني محورها جزيرة: عكس فوري منتصف بلوك عليها
//            ممنوع عمليًا (تصادم جزيرة) حتى لو واقف، إلا قرب تقاطع/فتحة.
// ديكسترا على حالة (عقدة × اتجاه دخول) لا عقدة فقط، فتكلفة اللفة تُحسب:
// مستقيم 0، لفة 90 صغيرة، يوتيرن عند تقاطع أغلى من فتحة/نهاية شارع، وأول
// قطعة عكس forward وهي ماشية أغلى من أي لفة حول بلوك — فالخط يكمل للأمام
// ويلف عند أول تقاطع/فتحة/نهاية شارع بدل ما يطلب لف عكسي فوري مستحيل.
// العكس الفوري يفضل مخرجًا أخيرًا لو مفيش بديل (لا مسار فارغ أبدًا بسببه).
const DIR_VEC = [[0, -1], [0, 1], [-1, 0], [1, 0]]; // شمال/جنوب/غرب/شرق عالم
const TURN90_COST = 3;      // متر مكافئ: تفضيل لفات أقل عند تساوي الطول
const UTURN_JUNCTION = 28;  // يوتيرن تقاطع: مناورة بطيئة لكنها مخرج شرعي
const UTURN_OPENING = 20;   // فتحة/نهاية شارع مصممة للف: أرخص من تقاطع
const REVERSE_STOPPED = 14; // واقف: يوتيرن في مكانه على شارع 14م ممكن
const REVERSE_MOVING = 600; // ماشي: أغلى من لفة بلوك كاملة فلا يُختار إلا اضطرارًا
const REVERSE_MEDIAN = 5000; // عكس عبر جزيرة منتصف بلوك: شبه ممنوع

export function planRoutePoints(from, to, roadCenters, opts = {}) {
  if (!fin(from?.x) || !fin(from?.z) || !fin(to?.x) || !fin(to?.z)) return [];
  const centers = [...new Set((roadCenters || []).filter(fin))].sort((p, q) => p - q);
  if (!centers.length) return [{ x: from.x, z: from.z }, { x: to.x, z: to.z }];
  if (Math.hypot(to.x - from.x, to.z - from.z) < 1) return [{ x: from.x, z: from.z }, { x: to.x, z: to.z }];
  const ROAD_END = 187;
  const o = opts && typeof opts === 'object' ? opts : {};
  let forward = null;
  if (fin(o.forward?.x) && fin(o.forward?.z)) {
    const len = Math.hypot(o.forward.x, o.forward.z);
    if (len > 0.01) forward = { x: o.forward.x / len, z: o.forward.z / len };
  }
  const a = projectToRoad(from, centers, ROAD_END, forward);
  const b = projectToRoad(to, centers, ROAD_END);
  const openings = (Array.isArray(o.uTurnOpenings) ? o.uTurnOpenings : [])
    .filter(q => fin(q?.x) && fin(q?.z) && Math.abs(q.x) <= ROAD_END && Math.abs(q.z) <= ROAD_END &&
      centers.some(c => Math.abs(q.x - c) < 0.01 || Math.abs(q.z - c) < 0.01) &&
      !(centers.some(c => Math.abs(q.x - c) < 0.01) && centers.some(c => Math.abs(q.z - c) < 0.01)));
  // فتحات على محور عمودي (x ثابت): جزيرة تمنع العكس منتصف البلوك بعيدًا عن
  // خلوص تقاطع (12م، median.mjs) أو فجوة فتحة (±5م).
  const medianBlockedAt = p => openings.some(q =>
    Math.abs(p.x - q.x) < 0.01 &&
    centers.every(c => Math.abs(p.z - c) > 12) &&
    openings.every(r => Math.abs(r.x - q.x) > 0.01 || Math.abs(p.z - r.z) > 5));
  const crossesMedian = medianBlockedAt(a) &&
    openings.some(q => (from.x - q.x) * (to.x - q.x) < 0);
  if (Math.hypot(a.x - b.x, a.z - b.z) < 0.01 && !crossesMedian)
    return [{ x: from.x, z: from.z }, { x: to.x, z: to.z }]; // نفس نقطة الشارع: عبور مباشر
  // تكلفة أول قطعة عكس الاتجاه حسب السرعة الفعلية على forward
  const effSpeed = fin(o.speed) ? Math.max(o.speed, 0) : 5;
  const speedT = clamp((effSpeed - 0.5) / 4, 0, 1);
  const reverseCost = medianBlockedAt(a) ? REVERSE_MEDIAN
    : REVERSE_STOPPED + (REVERSE_MOVING - REVERSE_STOPPED) * speedT * speedT;

  // عقد: تقاطعات الشبكة، إسقاطا البداية والهدف، فتحات اليوتيرن، ونهايتا
  // شارع البداية (لفّ عند نهاية الأسفلت لو الاتجاه طالع بره آخر تقاطع).
  const nodes = [], kinds = [];
  const addNode = (x, z, kind) => { nodes.push({ x, z }); kinds.push(kind); return nodes.length - 1; };
  for (const x of centers) for (const z of centers) addNode(x, z, 'junction');
  const start = addNode(a.x, a.z, 'start');
  const goal = addNode(b.x, b.z, 'goal');
  const extra = [];
  for (const q of openings)
    if (!nodes.some(p => Math.abs(p.x - q.x) < 0.01 && Math.abs(p.z - q.z) < 0.01))
      extra.push(addNode(q.x, q.z, 'opening'));
  const onCenter = v => centers.some(c => Math.abs(v - c) < 0.01);
  if (onCenter(a.x)) extra.push(addNode(a.x, -ROAD_END, 'roadEnd'), addNode(a.x, ROAD_END, 'roadEnd'));
  if (onCenter(a.z)) extra.push(addNode(-ROAD_END, a.z, 'roadEnd'), addNode(ROAD_END, a.z, 'roadEnd'));

  const adj = nodes.map(() => []);
  const dirOf = (i, j) => {
    const dx = nodes[j].x - nodes[i].x, dz = nodes[j].z - nodes[i].z;
    if (Math.abs(dx) < 0.01 && Math.abs(dz) < 0.01) return -1;
    return Math.abs(dz) >= Math.abs(dx) ? (dz < 0 ? 0 : 1) : (dx < 0 ? 2 : 3);
  };
  const link = (i, j) => {
    if (i === j || dirOf(i, j) < 0) return;
    if (adj[i].some(([v]) => v === j)) return;
    const w = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
    adj[i].push([j, w]); adj[j].push([i, w]);
  };
  const n = centers.length, at = (i, j) => i * n + j;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i + 1 < n) link(at(i, j), at(i + 1, j));
    if (j + 1 < n) link(at(i, j), at(i, j + 1));
  }
  // نقطة على شارع تتصل بأقرب تقاطع على كل جهة من شارعها (أو شارعيها لو
  // هي نفسها تقاطع) — لا افتراض تباعد 60م كما في r125.
  const connectAlongRoad = idx => {
    const p = nodes[idx];
    if (onCenter(p.x)) {
      const i = centers.findIndex(c => Math.abs(c - p.x) < 0.01);
      const below = centers.filter(c => c < p.z - 0.01).at(-1);
      const above = centers.find(c => c > p.z + 0.01);
      if (below !== undefined) link(idx, at(i, centers.indexOf(below)));
      if (above !== undefined) link(idx, at(i, centers.indexOf(above)));
    }
    if (onCenter(p.z)) {
      const j = centers.findIndex(c => Math.abs(c - p.z) < 0.01);
      const below = centers.filter(c => c < p.x - 0.01).at(-1);
      const above = centers.find(c => c > p.x + 0.01);
      if (below !== undefined) link(idx, at(centers.indexOf(below), j));
      if (above !== undefined) link(idx, at(centers.indexOf(above), j));
    }
  };
  connectAlongRoad(start); connectAlongRoad(goal);
  for (const idx of extra) {
    connectAlongRoad(idx);
    // فتحة/نهاية على نفس شارع البداية أو الهدف تتصل به مباشرة لو مفيش
    // تقاطع بينهما (وإلا المرور بالتقاطع نفسه هو المسار الصادق).
    for (const other of [start, goal]) {
      const p = nodes[idx], q = nodes[other];
      const sameX = Math.abs(p.x - q.x) < 0.01, sameZ = Math.abs(p.z - q.z) < 0.01;
      if (!sameX && !sameZ) continue;
      const lo = Math.min(sameX ? p.z : p.x, sameX ? q.z : q.x);
      const hi = Math.max(sameX ? p.z : p.x, sameX ? q.z : q.x);
      if (!centers.some(c => c > lo + 0.01 && c < hi - 0.01)) link(idx, other);
    }
  }
  if ((Math.abs(a.x - b.x) < 0.01 || Math.abs(a.z - b.z) < 0.01) && !crossesMedian)
    link(start, goal); // نفس الشارع: مباشر (إلا عبور جزيرة منتصف بلوك)

  const turnCost = (node, inDir, outDir) => {
    if (inDir === 4) { // أول قطعة على الشارع: ضد وش العربية؟
      if (!forward) return 0;
      const [vx, vz] = DIR_VEC[outDir];
      const cos = forward.x * vx + forward.z * vz;
      if (cos < -0.5) return reverseCost;
      return cos < 0.5 ? TURN90_COST * (0.5 - cos) * 2 : 0; // لفة عند تقاطع أنت عنده عادية
    }
    if (inDir === outDir) return 0;
    const [ax, az] = DIR_VEC[inDir], [bx, bz] = DIR_VEC[outDir];
    if (ax + bx === 0 && az + bz === 0) // يوتيرن عند عقدة
      return kinds[node] === 'opening' || kinds[node] === 'roadEnd' ? UTURN_OPENING : UTURN_JUNCTION;
    return TURN90_COST;
  };
  // ديكسترا حالات: (عقدة × اتجاه دخول 0..3 + 4 بداية) — ~275 حالة كل 0.18ث
  const S = nodes.length * 5;
  const dist = new Array(S).fill(Infinity), prev = new Array(S).fill(-1);
  const done = new Array(S).fill(false);
  dist[start * 5 + 4] = 0;
  for (;;) {
    let u = -1, du = Infinity;
    for (let i = 0; i < S; i++) if (!done[i] && dist[i] < du) { du = dist[i]; u = i; }
    if (u < 0) break;
    done[u] = true;
    const node = Math.floor(u / 5), inDir = u % 5;
    if (node === goal) continue;
    for (const [v, w] of adj[node]) {
      const outDir = dirOf(node, v);
      const nd = du + w + turnCost(node, inDir, outDir);
      const vs = v * 5 + outDir;
      if (nd < dist[vs]) { dist[vs] = nd; prev[vs] = u; }
    }
  }
  let best = -1, bestD = Infinity;
  for (let d = 0; d < 5; d++)
    if (dist[goal * 5 + d] < bestD) { bestD = dist[goal * 5 + d]; best = goal * 5 + d; }
  if (!fin(bestD)) return [{ x: from.x, z: from.z }, { x: to.x, z: to.z }];
  const path = [];
  for (let u = best; u >= 0; u = prev[u]) path.push(nodes[Math.floor(u / 5)]);
  path.reverse();
  const pts = [{ x: from.x, z: from.z }, ...path, { x: to.x, z: to.z }];
  const clean = pts.filter((p, i) => i === 0 ||
    Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.01);
  // خط الحارة (شريحة مدينة/حارات): opts.laneOffset>0 يزيح مقاطع
  // الشارع لحارة السير اليمين (مصر: جنوبي على x-3.4، شمالي +3.4،
  // شرقي z+3.4) بدل رسم الخط فوق منتصف الشارع/الجزيرة. نقطتا
  // البداية والهدف الحقيقيتان ثابتتان، والزوايا بنقطة وصل واحدة
  // (تقاطع خطي الإزاحة)، واليوتيرن بنقطتين عبر الفتحة.
  const laneOff = fin(o.laneOffset) ? o.laneOffset : 0;
  if (!(laneOff > 0) || path.length < 2) return clean;
  const segs = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const p = path[i], q = path[i + 1];
    const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz);
    if (len < 0.01) continue;
    const ux = dx / len, uz = dz / len;
    const rx = -uz * laneOff, rz = ux * laneOff; // يمين اتجاه السير
    segs.push({ ux, uz, ax: p.x + rx, az: p.z + rz,
      bx: q.x + rx, bz: q.z + rz });
  }
  if (!segs.length) return clean;
  const out = [{ x: from.x, z: from.z }, { x: segs[0].ax, z: segs[0].az }];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i], next = segs[i + 1];
    if (!next) { out.push({ x: s.bx, z: s.bz }); break; }
    const cross = s.ux * next.uz - s.uz * next.ux;
    if (Math.abs(cross) < 0.01) {
      if (s.ux * next.ux + s.uz * next.uz > 0) continue; // مستقيم: لا نقطة زائدة
      // يوتيرن: نهاية حارة الذهاب، قوس عبر الفتحة، بداية حارة العودة
      out.push({ x: s.bx, z: s.bz },
        { x: (s.bx + next.ax) / 2 + s.ux * laneOff,
          z: (s.bz + next.az) / 2 + s.uz * laneOff },
        { x: next.ax, z: next.az });
    } else {
      // نقطة تقاطع خطي الإزاحة (زاوية قائمة: miter داخل التقاطع)
      const t = ((next.ax - s.ax) * next.uz - (next.az - s.az) * next.ux) / cross;
      out.push({ x: s.ax + s.ux * t, z: s.az + s.uz * t });
    }
  }
  out.push({ x: to.x, z: to.z });
  return out.filter((p, i) => i === 0 ||
    Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z) > 0.01);
}

export const routeLength = pts => (pts || []).reduce((s, p, i) =>
  i ? s + Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : s, 0);
