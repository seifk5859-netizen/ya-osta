// src/roads/traffic.mjs — تمارا: lane graph + مرور IDM نقي قابل للاختبار.
// سير يمين زي مصر (اتصلح 2026-12-31، كان شمال): رأسي dir=+1 (جنوبًا +z) إزاحته -3.4 في x (الجانب الغربي)،
// أفقي dir=+1 (شرقًا +x) إزاحته +3.4 في z (الجانب الجنوبي). لا THREE ولا DOM هنا؛ الدمج في index عند مختار.
// الهدف: عربيات تلف في التقاطعات على الرسم بدل المشي المستقيم واللف حوالين المدينة،
// وفرملة IDM حقيقية خلف اللي قدامها حتى بعد اللفة.

export const LANE_OFFSET = 3.4;
export const VEHICLE_LENGTH = 4.2; // متر، من الصدام للصدام تقريبًا

const finite = (v, fallback) => (Number.isFinite(v) ? v : fallback);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, finite(v, lo)));

/** عقد تقاطعات + حواف موجهة لكل اتجاه سير، حتمية من roadCenters بلا rnd. */
export function buildLaneGraph(roadCenters, block) {
  // مراكز مكررة كانت تعمل عقدًا مزدوجة وحواف صفرية؛ وطول الحافة من التباعد
  // الفعلي بين المركزين لا من block ثابت، عشان شبكة غير منتظمة ما تلفش بدري/متأخر.
  const centers = [...new Set((Array.isArray(roadCenters) ? roadCenters : [])
    .filter(Number.isFinite))].sort((a, b) => a - b);
  const n = centers.length;
  const nodes = [], edges = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      nodes.push({ id: i * n + j, x: centers[i], z: centers[j] });
  const nodeId = (i, j) => i * n + j;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n - 1; j++) {
      const length = centers[j + 1] - centers[j];
      edges.push({ id: edges.length, from: nodeId(i, j), to: nodeId(i, j + 1), vertical: true, lane: centers[i], dir: 1, offset: -LANE_OFFSET, length });
      edges.push({ id: edges.length, from: nodeId(i, j + 1), to: nodeId(i, j), vertical: true, lane: centers[i], dir: -1, offset: LANE_OFFSET, length });
      edges.push({ id: edges.length, from: nodeId(j, i), to: nodeId(j + 1, i), vertical: false, lane: centers[i], dir: 1, offset: LANE_OFFSET, length });
      edges.push({ id: edges.length, from: nodeId(j + 1, i), to: nodeId(j, i), vertical: false, lane: centers[i], dir: -1, offset: -LANE_OFFSET, length });
    }
  const outgoing = new Map(nodes.map(node => [node.id, []]));
  for (const e of edges) outgoing.get(e.from).push(e);
  return { centers, nodes, edges, outgoing };
}

/** موضع واتجاه عربية على حافة عند مسافة s من عقدة البداية (نفس rotation.y في index). */
export function positionOnEdge(graph, edge, s) {
  const from = graph.nodes[edge.from];
  const d = clamp(s, 0, edge.length);
  if (edge.vertical)
    return { x: edge.lane + edge.offset, z: from.z + edge.dir * d, headingY: edge.dir > 0 ? Math.PI : 0 };
  return { x: from.x + edge.dir * d, z: edge.lane + edge.offset, headingY: edge.dir > 0 ? -Math.PI / 2 : Math.PI / 2 };
}

const isReverse = (a, b) => a.from === b.to && a.to === b.from;
const isStraight = (a, b) => a.vertical === b.vertical && a.dir === b.dir && a.lane === b.lane;

/**
 * اختيار الخروج التالي عند تقاطع: لا يوتيرن إلا لو مفيش غيره (طرف الشبكة)،
 * والمستقيم مرجّح 3:1 على اللفة. rng دالة [0,1) محقونة للحتمية في الاختبار.
 */
export function chooseNextEdge(graph, edge, rng = Math.random) {
  const outs = graph.outgoing.get(edge.to) || [];
  if (!outs.length) return null;
  const forward = outs.filter(e => !isReverse(edge, e));
  const pool = forward.length ? forward : outs;
  const weights = pool.map(e => (isStraight(edge, e) ? 3 : 1));
  let pick = clamp(rng(), 0, 0.999999) * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    pick -= weights[i];
    if (pick < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/**
 * تسارع IDM (Intelligent Driver Model):
 * a = aMax * (1 - (v/v0)^4 - (sStar/gap)^2)، sStar = s0 + v*T + v*dv/(2*sqrt(aMax*b))
 * gap = المسافة الصافية للصدام اللي قدامك؛ Infinity لو الطريق فاضي.
 */
export function idmAcceleration({ speed, cruise, gap = Infinity, leaderSpeed = 0,
  aMax = 2.2, brake = 3.0, s0 = 2.0, headway = 1.1 } = {}) {
  const v = clamp(speed, 0, 60), v0 = clamp(cruise, 1, 60);
  // معاملات فاسدة (NaN من إعدادات مضيف مثلًا) كانت ترجع تسارع NaN يوقف العربية.
  const A = clamp(finite(aMax, 2.2), 0.1, 10), B = clamp(finite(brake, 3.0), 0.1, 12);
  const S0 = clamp(finite(s0, 2.0), 0, 10), T = clamp(finite(headway, 1.1), 0, 4);
  const free = 1 - Math.pow(v / v0, 4);
  if (!Number.isFinite(gap)) return A * free;
  const g = Math.max(gap, 0.1);
  const dv = v - clamp(leaderSpeed, 0, 60);
  const sStar = S0 + v * T + (v * dv) / (2 * Math.sqrt(A * B));
  // سقف فرملة واقعي: بلا سقف كانت فجوة صغيرة مفاجئة تعمل -46 م/ث² وقفة خاطفة.
  return Math.max(-14, A * (free - Math.pow(Math.max(sStar, 0) / g, 2)));
}

export function makeVehicle(edge, { s = 0, speed = 0, cruise = 9 } = {}) {
  return {
    edge,
    nextEdge: null, // خروج التقاطع الجاي، يُختار مسبقًا في stepTraffic
    s: clamp(s, 0, edge ? edge.length : 0),
    speed: clamp(speed, 0, 60),
    cruise: clamp(cruise, 2, 16),
    yieldWait: 0, // ثواني وقوف منتظرًا أولوية تقاطع (كسر جمود بعد 4ث)
  };
}

/**
 * أقرب قائد: على نفس الحافة، أو على الخروج المختار مسبقًا من التقاطع اللي جاي
 * (عشان ما تخبطش بعد اللفة). قبل كده كان أي خروج بيتحسب، فعربية جاية في
 * الحارة المعاكسة أو خارجة في لفة تانية تفرملك فرملة وهمية عند كل تقاطع.
 * من غير مسار مختار لسه: كل الخروجات عدا المعاكس، احتياطًا.
 */
function leaderGap(graph, vehicles, v) {
  let gap = Infinity, leaderSpeed = 0;
  const consider = (g, speed) => { if (g > -VEHICLE_LENGTH && g < gap) { gap = g; leaderSpeed = speed; } };
  const routed = v.nextEdge && v.nextEdge.from === v.edge.to ? v.nextEdge : null;
  const nextIds = routed
    ? new Set([routed.id])
    : new Set((graph.outgoing.get(v.edge.to) || []).filter(e => !isReverse(v.edge, e)).map(e => e.id));
  for (const o of vehicles) {
    if (o === v || !o.edge) continue;
    if (o.edge.id === v.edge.id && o.s > v.s)
      consider(o.s - v.s - VEHICLE_LENGTH, o.speed);
    else if (nextIds.has(o.edge.id))
      consider((v.edge.length - v.s) + o.s - VEHICLE_LENGTH, o.speed);
  }
  return { gap, leaderSpeed };
}

/**
 * عوائق المضيف (تاكسي اللاعب/البطل على رجليه/ماشي داخل الطريق): تُسقَط على
 * ممر حارة العربية الحالية وخروجها المختار، والفجوة صدام-لصدام زي القائد.
 * عائق {x,z,halfLength,corridor,vx,vz}: corridor نصف عرض ممر القبول حول
 * مركز الحارة (ماشي 1.55، بطل 1.60، تاكسي 2.15) فلا فرملة للرصيف أو الحارة
 * المعاكسة (6.8م) أو منتظر الرصيف (3.2م). السرعة على محور الحافة تمنع
 * معاملة تاكسي متحرك كحائط. عائق جنبك أو وراك (ds<=1) يُتجاهل فلا قفل.
 */
function obstacleGap(graph, v, obstacles) {
  let gap = Infinity, leaderSpeed = 0;
  if (!Array.isArray(obstacles)) return { gap, leaderSpeed };
  const edges = [v.edge];
  if (v.nextEdge && v.nextEdge.from === v.edge.to) edges.push(v.nextEdge);
  for (const o of obstacles) {
    if (!o || !Number.isFinite(o.x) || !Number.isFinite(o.z)) continue;
    const corridor = clamp(finite(o.corridor, 1.55), 0.3, 3);
    const halfLen = clamp(finite(o.halfLength, 0.35), 0, 4);
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i], from = graph.nodes[e.from];
      let lat, sObs, speedAlong;
      if (e.vertical) {
        lat = Math.abs(o.x - (e.lane + e.offset));
        sObs = e.dir > 0 ? o.z - from.z : from.z - o.z;
        speedAlong = e.dir * finite(o.vz, 0);
      } else {
        lat = Math.abs(o.z - (e.lane + e.offset));
        sObs = e.dir > 0 ? o.x - from.x : from.x - o.x;
        speedAlong = e.dir * finite(o.vx, 0);
      }
      if (lat > corridor || sObs < 0 || sObs > e.length) continue;
      const ds = i === 0 ? sObs - v.s : (v.edge.length - v.s) + sObs;
      if (ds <= 1) continue; // جنبك أو وراك: لا فرملة ولا قفل
      const g = Math.max(ds - VEHICLE_LENGTH / 2 - halfLen, 0.05);
      if (g < gap) { gap = g; leaderSpeed = clamp(speedAlong, 0, 60); }
    }
  }
  return { gap, leaderSpeed };
}

/**
 * مسار العربية القريب كقطع مستقيمة محورّية: بقية حافتها الحالية + أول 16م من
 * خروجها المختار. كل قطعة {x0,z0,x1,z1,d0} وd0 مسافة بدايتها من مركز العربية.
 */
function nearPath(graph, v, back = 0) {
  const segs = [];
  // back: امتداد خلف المركز (مؤخرة العربية التانية لسه في حارتك بعد ما مركزها عدّى)
  const p0 = positionOnEdge(graph, v.edge, Math.max(0, v.s - back));
  const p1 = positionOnEdge(graph, v.edge, v.edge.length);
  segs.push({ x0: p0.x, z0: p0.z, x1: p1.x, z1: p1.z, d0: -(v.s - Math.max(0, v.s - back)) });
  const next = v.nextEdge && v.nextEdge.from === v.edge.to ? v.nextEdge : null;
  if (next) {
    const q0 = positionOnEdge(graph, next, 0);
    const q1 = positionOnEdge(graph, next, Math.min(16, next.length));
    segs.push({ x0: q0.x, z0: q0.z, x1: q1.x, z1: q1.z, d0: v.edge.length - v.s });
  }
  return segs;
}

/** تقاطع قطعتين محورّيتين متعامدتين: مسافتا النقطة على كل مسار، أو null. */
function segCross(a, b) {
  const aVert = a.x0 === a.x1, bVert = b.x0 === b.x1;
  if (aVert === bVert) return null; // متوازية/متعاكسة: القائد يعالجها، لا أولوية
  const vSeg = aVert ? a : b, hSeg = aVert ? b : a;
  const cx = vSeg.x0, cz = hSeg.z0;
  const inRange = (val, p, q) => val >= Math.min(p, q) - 1e-9 && val <= Math.max(p, q) + 1e-9;
  if (!inRange(cx, hSeg.x0, hSeg.x1) || !inRange(cz, vSeg.z0, vSeg.z1)) return null;
  const dA = a.d0 + Math.abs(cx - a.x0) + Math.abs(cz - a.z0);
  const dB = b.d0 + Math.abs(cx - b.x0) + Math.abs(cz - b.z0);
  return { dA, dB };
}

/**
 * أولوية تقاطع بلا إشارة: لو مسارك القريب بيقطع مسار عربية تانية (متعامدة أو
 * لفة شمال قدام مستقيم معاكس)، اللي يوصل نقطة القطع الأول يعدي والتاني يقف
 * قبلها بخط وقوف افتراضي يغذّي IDM. قبل كده عربيتين بفارق توقيت معين كانت
 * مراكزهما تتطابق في قلب التقاطع (قياس: مسافة صفر). التعادل يحسمه رقم الحافة
 * فلا يقف الاتنين، ووقوف 4ث يكسر أي جمود دائري. الملتزم فعلًا (قريب و سريع)
 * لا يقف في قلب التقاطع إلا لو التاني جوّه نقطة القطع.
 */
function yieldGap(graph, vehicles, v) {
  if (v.yieldWait > 4) return Infinity; // جمود: اتحرك بحذر بدل وقوف أبدي
  const myPath = nearPath(graph, v);
  let gap = Infinity;
  for (const o of vehicles) {
    if (o === v || !o.edge) continue;
    // ترشيح رخيص: تقاطع مختلف تمامًا لا يهمنا
    const nearNode = o.edge.to === v.edge.to || o.edge.from === v.edge.to
      || (v.nextEdge && o.edge.to === v.nextEdge.to);
    if (!nearNode) continue;
    const otherPath = nearPath(graph, o, VEHICLE_LENGTH / 2);
    for (const a of myPath) for (const b of otherPath) {
      const hit = segCross(a, b);
      if (!hit) continue;
      const { dA: dMe, dB: dOther } = hit;
      if (dMe > 16 || dOther < -VEHICLE_LENGTH || dOther > 22) continue;
      const tMe = dMe / Math.max(v.speed, 0.8);
      const tOther = Math.max(dOther, 0) / Math.max(o.speed, 0.8);
      const otherFirst = dOther <= 0.5 || tOther < tMe - 0.25
        || (Math.abs(tOther - tMe) <= 0.25 && o.edge.id < v.edge.id);
      if (!otherFirst) continue;
      if (dMe < 2.5 && v.speed > 2.5 && dOther > 0.5) continue; // ملتزم: كمّل
      gap = Math.min(gap, Math.max(dMe - VEHICLE_LENGTH / 2 - 1.2, 0.05));
    }
  }
  return gap;
}

/**
 * خطوة محاكاة واحدة لكل العربيات من لقطة واحدة (لا ترتيب يفرق).
 * العربية اللي تعدي آخر الحافة تلف على خروج مختار وتكمل بالفائض، بلا اختفاء ولا لف حوالين المدينة.
 */
export function stepTraffic(graph, vehicles, dt, rng = Math.random, obstacles = null) {
  const step = clamp(dt, 0, 0.1);
  const list = (Array.isArray(vehicles) ? vehicles : []).filter(v => v && v.edge);
  const accels = list.map(v => {
    v.speed = clamp(v.speed, 0, 60);
    v.cruise = clamp(v.cruise, 2, 16);
    v.s = clamp(v.s, 0, v.edge.length);
    // مسار مختار مسبقًا: الفرملة بعد التقاطع على الخروج اللي هتاخده فعلًا بس.
    // مسار قديم (المضيف نقل العربية لحافة تانية) يتعاد اختياره.
    if (!v.nextEdge || v.nextEdge.from !== v.edge.to)
      v.nextEdge = chooseNextEdge(graph, v.edge, rng);
    const lead = leaderGap(graph, list, v);
    const obs = obstacleGap(graph, v, obstacles);
    const yld = yieldGap(graph, list, v);
    // عدّاد جمود الأولوية: يقف منتظرًا فيتراكم، ويتحرك فيتصفّر
    v.yieldWait = Number.isFinite(yld) && v.speed < 0.3
      ? (v.yieldWait || 0) + step
      : Math.max(0, (v.yieldWait || 0) - step * 0.25); // تناقص بطيء: زحف كسر الجمود يكمل
    let gap = lead.gap, leaderSpeed = lead.leaderSpeed;
    if (obs.gap < gap) { gap = obs.gap; leaderSpeed = obs.leaderSpeed; }
    if (yld < gap) { gap = yld; leaderSpeed = 0; } // خط وقوف التقاطع ثابت
    v.accel = idmAcceleration({ speed: v.speed, cruise: v.cruise, gap, leaderSpeed });
    return v.accel;
  });
  list.forEach((v, i) => {
    v.speed = clamp(v.speed + accels[i] * step, 0, 60);
    v.s += v.speed * step;
    let guard = 0;
    while (v.s >= v.edge.length && guard++ < 8) {
      const next = (v.nextEdge && v.nextEdge.from === v.edge.to)
        ? v.nextEdge : chooseNextEdge(graph, v.edge, rng);
      if (!next) { v.s = v.edge.length; v.speed = 0; v.nextEdge = null; break; }
      v.s -= v.edge.length;
      v.edge = next;
      v.nextEdge = chooseNextEdge(graph, v.edge, rng);
    }
    if (v.s >= v.edge.length) v.s = v.edge.length;
  });
  return list;
}
