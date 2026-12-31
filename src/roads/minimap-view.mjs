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
function projectToRoad(p, centers, roadEnd = 187) {
  let best = null;
  for (const c of centers) {
    const v = { x: c, z: clamp(p.z, -roadEnd, roadEnd) };
    const h = { x: clamp(p.x, -roadEnd, roadEnd), z: c };
    for (const q of [v, h]) {
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      if (!best || d < best.d) best = { ...q, d };
    }
  }
  return best;
}

// مسار على شبكة الشوارع: من اللاعب لأقرب شارع، عبر التقاطعات (ديكسترا على
// 7×7 تقاطع + نقطتي الإسقاط)، ثم للهدف. بيرجع نقاط عالم [{x,z}...] أو []
// لمدخلات فاسدة. لا خط عبر بلوك مباني ولا ادّعاء ملاحة أدق من الشبكة.
export function planRoutePoints(from, to, roadCenters) {
  if (!fin(from?.x) || !fin(from?.z) || !fin(to?.x) || !fin(to?.z)) return [];
  const centers = (roadCenters || []).filter(fin).slice().sort((p, q) => p - q);
  if (!centers.length) return [{ x: from.x, z: from.z }, { x: to.x, z: to.z }];
  if (Math.hypot(to.x - from.x, to.z - from.z) < 1) return [{ x: from.x, z: from.z }, { x: to.x, z: to.z }];
  const a = projectToRoad(from, centers), b = projectToRoad(to, centers);
  // عقد: تقاطعات الشبكة ثم إسقاط البداية والهدف
  const nodes = [];
  for (const x of centers) for (const z of centers) nodes.push({ x, z });
  const start = nodes.length; nodes.push({ x: a.x, z: a.z });
  const goal = nodes.length; nodes.push({ x: b.x, z: b.z });
  const adj = nodes.map(() => []);
  const link = (i, j) => {
    const w = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
    adj[i].push([j, w]); adj[j].push([i, w]);
  };
  const n = centers.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i + 1 < n) link(i * n + j, (i + 1) * n + j); // على نفس الشارع الأفقي z
    if (j + 1 < n) link(i * n + j, i * n + j + 1); // على نفس الشارع العمودي x
  }
  // الإسقاط يتصل بالتقاطعين اللي على شارعه حوالينه (أو تقاطع واحد عند الطرف)
  const connectProjection = (idx, p) => {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const q = nodes[i * n + j];
      if ((q.x === p.x && Math.abs(q.z - p.z) <= 60.001) ||
          (q.z === p.z && Math.abs(q.x - p.x) <= 60.001)) link(idx, i * n + j);
    }
  };
  connectProjection(start, a); connectProjection(goal, b);
  if (a.x === b.x || a.z === b.z) link(start, goal); // نفس الشارع: مباشر
  // ديكسترا بسيطة (51 عقدة، كل 0.18ث — لا هيكل أولوية يستاهل)
  const dist = new Array(nodes.length).fill(Infinity), prev = new Array(nodes.length).fill(-1);
  const done = new Array(nodes.length).fill(false);
  dist[start] = 0;
  for (;;) {
    let u = -1, du = Infinity;
    for (let i = 0; i < nodes.length; i++) if (!done[i] && dist[i] < du) { du = dist[i]; u = i; }
    if (u < 0 || u === goal) break;
    done[u] = true;
    for (const [v, w] of adj[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
  }
  if (!fin(dist[goal])) return [{ x: from.x, z: from.z }, { x: to.x, z: to.z }];
  const path = [];
  for (let u = goal; u >= 0; u = prev[u]) path.push(nodes[u]);
  path.reverse();
  const pts = [{ x: from.x, z: from.z }, ...path, { x: to.x, z: to.z }];
  return pts.filter((p, i) => i === 0 ||
    Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.01);
}

export const routeLength = pts => (pts || []).reduce((s, p, i) =>
  i ? s + Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : s, 0);
