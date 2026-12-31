// src/roads/traffic.mjs — تمارا: lane graph + مرور IDM نقي قابل للاختبار.
// سير يمين زي مصر (اتصلح 2026-12-31، كان شمال): رأسي dir=+1 (جنوبًا +z) إزاحته -3.4 في x (الجانب الغربي)،
// أفقي dir=+1 (شرقًا +x) إزاحته +3.4 في z (الجانب الجنوبي). لا THREE ولا DOM هنا؛ الدمج في index عند مختار.
// الهدف: عربيات تلف في التقاطعات على الرسم بدل المشي المستقيم واللف حوالين المدينة،
// وفرملة IDM حقيقية خلف اللي قدامها حتى بعد اللفة.

import { signalGapFor, signalPhaseAt, pedestrianState } from './signals.mjs'; // ساعة طور واحدة: رؤوس الإشارة وطاعة الترافيك
import { bumpRects } from '../vehicles/speed-bump.mjs'; // r246 تعريف المطبات مصدره الوحيد speed-bump (تامر)، والسياسة هنا

export const LANE_OFFSET = 3.4;
// Legacy uniform length, kept only as a named fallback for old
// tests/hosts. Gap math no longer uses it (audit 2026-12-31,
// slice C): every bumper gap below is pairwise,
// (lenOwn + lenOther) / 2, with each vehicle's real body length
// (truck 6.5, microbus 5.4, sedan 4.6, motorcycle 2.1, host
// scale included). The uniform 4.2 m let a truck overlap the
// vehicle ahead by up to ~1.35 m visually.
export const VEHICLE_LENGTH = 4.2;

/**
 * أنواع مركبات المرور (حزمة o، أمر المالك seq432 وتوزيع رفاعي seq444):
 * قبلها كان الكل سيدان واحدة cruise موحّدة 7-13م/ث وتسارع IDM واحد،
 * والتاكسي/المقاس تجميليين. الحصص من خليط شارع مصري مختلط (تاكسي .18
 * كما كان)، وcruise سرعة حرة مرغوبة لا متوسط زحمة (الازدحام يخصمها
 * IDM/اللفات أصلًا بنحو 17%) وسقفها 13 هو حد بوابة الأولوية المُتحقق
 * منه. length طول جسم حقيقي تقريبي لاستخدام المجسّم لاحقًا (شريحة
 * تامر)؛ فجوات IDM زوجية (lenOwn+lenOther)/2 من إصلاح تدقيق
 * 2026-12-31 شريحة C، والأطوال موحدة مع traffic_bodies/vehicles.json.
 * car بمعاملات اليوم حرفيًا (2.2/3.0/2.0/1.1) فلا تتغير بوابات قديمة
 * صُنعت بعربيات صريحة cruise.
 */
export const VEHICLE_TYPES = Object.freeze({
  car:       Object.freeze({ share: .44, cruiseLo: 7.5, cruiseHi: 11.5, aMax: 2.2, brake: 3.0, s0: 2.0, headway: 1.1,  length: 4.6 }),
  taxi:      Object.freeze({ share: .18, cruiseLo: 8.0, cruiseHi: 12.5, aMax: 2.4, brake: 3.2, s0: 2.0, headway: 1.1,  length: 4.6 }),
  microbus:  Object.freeze({ share: .20, cruiseLo: 7.0, cruiseHi: 10.5, aMax: 1.5, brake: 2.8, s0: 2.5, headway: 1.3,  length: 5.4 }),
  truck:     Object.freeze({ share: .06, cruiseLo: 6.0, cruiseHi: 9.0,  aMax: 1.1, brake: 2.6, s0: 3.0, headway: 1.5,  length: 6.5 }),
  motorcycle:Object.freeze({ share: .12, cruiseLo: 9.0, cruiseHi: 12.5, aMax: 3.2, brake: 4.0, s0: 1.8, headway: 1.0,  length: 2.1 }),
});
// ترتيب فواصل سحبة النوع: التاكسي أولًا [.0,.18) كما كان علمه بالضبط
const TYPE_ORDER = ['taxi', 'microbus', 'truck', 'motorcycle', 'car'];
export const vehicleType = type =>
  (typeof type === 'string' && VEHICLE_TYPES[type]) || VEHICLE_TYPES.car;
/** Real body length of a vehicle (host scale included when set
 * on v.length); corrupt values fall back to the type length. */
export const vehicleLength = v => {
  const spec = vehicleType(v?.type).length;
  return Number.isFinite(v?.length) && v.length > 0.5 && v.length < 12
    ? v.length : spec;
};
/** Centre distance at which two bumpers just touch. */
export const pairLength = (a, b) => (vehicleLength(a) + vehicleLength(b)) / 2;
/**
 * نوع + كسر cruise من سحبة واحدة u بلا أي سحبة إضافية: u تقع في فاصل
 * حصة النوع، والكسر المُطبّع داخل الفاصل مستقل عن النوع. NaN يسقط
 * لسيارة كما كان علم التاكسي يسقط false. بهذا يبقى تيار rng وعدد
 * السحوبات (7/عربية عند المضيف) مطابقين، فلا يتحرك تسلسل الركاب.
 */
export function typeFromDraw(u) {
  let lo = 0;
  for (const name of TYPE_ORDER) {
    const share = VEHICLE_TYPES[name].share;
    if (u >= lo && u < lo + share)
      return { type: name, frac: (u - lo) / share };
    lo += share;
  }
  return { type: 'car', frac: clamp(u, 0, 1) };
}
const cruiseFor = (type, frac) => {
  const t = vehicleType(type);
  return t.cruiseLo + clamp(frac, 0, 1) * (t.cruiseHi - t.cruiseLo);
};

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
  // سقف الفرملة نفسه على الطريق الفاضي: سرعة أعلى بكتير من cruise (تهدئة لفة)
  // كانت ترجع -100 م/ث² وقفة خاطفة بدل فرملة واقعية.
  if (!Number.isFinite(gap)) return Math.max(-14, A * free);
  const g = Math.max(gap, 0.1);
  const dv = v - clamp(leaderSpeed, 0, 60);
  const sStar = S0 + v * T + (v * dv) / (2 * Math.sqrt(A * B));
  // سقف فرملة واقعي: بلا سقف كانت فجوة صغيرة مفاجئة تعمل -46 م/ث² وقفة خاطفة.
  return Math.max(-14, A * (free - Math.pow(Math.max(sStar, 0) / g, 2)));
}

export function makeVehicle(edge, { s = 0, speed = 0, cruise, type = 'car' } = {}) {
  const kind = (typeof type === 'string' && VEHICLE_TYPES[type]) ? type : 'car';
  const spec = VEHICLE_TYPES[kind];
  return {
    edge,
    type: kind, // نوع المركبة: cruise/تسارع/فجوة IDM منه في stepTraffic
    length: spec.length, // طول الجسم الحقيقي: الفجوات الزوجية منه
    nextEdge: null, // خروج التقاطع الجاي، يُختار مسبقًا في stepTraffic
    prevEdge: null,
    turn: null, // حالة قوس اللفة أثناء عبور التقاطع
    s: clamp(s, 0, edge ? edge.length : 0),
    speed: clamp(speed, 0, 60),
    // cruise صريحة موثوقة كما هي؛ غيابها = منتصف نطاق النوع (car: 9 كما كان)
    cruise: clamp(cruise === undefined ? (kind === 'car' ? 9 : cruiseFor(kind, .5)) : cruise, 2, 16),
    yieldWait: 0, // ثواني وقوف منتظرًا أولوية تقاطع (كسر جمود بعد 4ث)
    brakeHold: 'free', // r263 حالة دواسة الفرملة من IDM (hold/creep/free) لثبات الشكل
  };
}

export const SPAWN_MIN_GAP = LANE_OFFSET * 2; // 6.8م: فصل الحارتين المتعاكستين بالضبط

/** Bumper gap kept between spawned bodies (packet v): the flat
 * 6.8 m centre floor left a truck-truck pair only ~0.3-0.5 m of
 * bumper (measured worst 0.49 m host / 0.96 m spawn, 22/500 seeds
 * at 16 under 2.2 m). 2.2 m is exactly the car-car status quo
 * (6.8 - 4.6), so only pairs involving longer bodies move. */
export const SPAWN_BUMPER_GAP = 2.2;
/** Pair-aware spawn centre distance: never below the flat floor
 * (opposite-lane separation / caller's minGap), and enough that
 * the two real bodies keep SPAWN_BUMPER_GAP between bumpers. */
export const spawnMinGap = (a, b, floor = SPAWN_MIN_GAP) =>
  Math.max(floor, pairLength(a, b) + SPAWN_BUMPER_GAP);
/** Requirement between a candidate on `edge` and a placed vehicle.
 * Opposite lanes of the same road segment are capped at the floor:
 * measurement (packet v, 500 seeds x 16/40, both paths) showed every
 * host-path pair under the pair rule is opposite-lane abreast, where
 * Euclidean-pairLength is not a bumper gap (bodies pass side by side
 * with the full 6.8 m lane separation laterally); same-edge pairs in
 * spawnVehicles are the real longitudinal case the rule fixes. */
const spawnRequirement = (edge, self, placed, floor = SPAWN_MIN_GAP) =>
  (edge && placed.edge && isReverse(edge, placed.edge))
    ? floor : spawnMinGap(self, placed, floor);

/**
 * إنشاء أسطول مرور بلا تداخل عند t=0: السحب العشوائي الحر كان يضع مراكز
 * أقرب من طول العربية (4.2م) في 13.6% من بذور 16 عربية و65% عند 40،
 * وأسوأها 0.52م — تداخل بصري وفرملة IDM فورية من أول إطار. هنا نعيد
 * سحب (الحافة، s) فقط حتى تبتعد العربية 6.8م إقليديًا عن كل موضوعة
 * (فصل الحارة المعاكسة نفسه، فلا نرفض جوارًا مشروعًا، وفجوة الصدام
 * 2.6م فوق s0=2.0)، والسرعة وcruise تُسحبان بعد القبول: بذرة كان
 * إنشاؤها نظيفًا أصلًا تطلع بنفس الأسطول ونفس تيار rng بتًا ببت،
 * فلا تتغير خطوط الأساس إلا للبذور المتداخلة فعلًا. المحاولات محدودة
 * (32) وعند استنفادها على شبكة مشبعة نأخذ أفضل مرشح (maximin) بدل
 * حلقة لا نهائية. avoid نقاط {x,z,gap} يجب احترامها أيضًا (بدء اللاعب
 * مثلًا بفجوة 15م) وتدخل في هامش القبول والاختيار الاحتياطي معًا.
 */
export function spawnVehicles(graph, count, rng = Math.random,
  { minGap = SPAWN_MIN_GAP, maxAttempts = 32, avoid = [] } = {}) {
  const edges = graph && Array.isArray(graph.edges) ? graph.edges : [];
  const draw = typeof rng === 'function' ? rng : Math.random;
  const n = Math.max(0, Math.floor(finite(count, 0)));
  const gap = clamp(finite(minGap, SPAWN_MIN_GAP), 0, 100); // NaN/غير منتهٍ = الافتراضي لا صفر
  const tries = Math.max(1, Math.floor(finite(maxAttempts, 32)));
  const avoidPts = (Array.isArray(avoid) ? avoid : [])
    .filter(a => a && Number.isFinite(a.x) && Number.isFinite(a.z))
    .map(a => ({ x: a.x, z: a.z, gap: clamp(finite(a.gap, gap), 0, 100) }));
  const vehicles = [], placed = [];
  for (let i = 0; i < n && edges.length; i++) {
    let best = null;
    const attempt = () => {
      const edge = edges[Math.min(edges.length - 1,
        Math.floor(clamp(draw(), 0, 0.999999) * edges.length))];
      const s = 10 + clamp(draw(), 0, 1) * 40; // لا قصّ عند 0.999999: ذيل السحبة كان يكسر هوية البذرة النظيفة
      return { edge, s, p: positionOnEdge(graph, edge, s) };
    };
    for (let a = 0; a < tries; a++) {
      const cand = attempt();
      // الهامش: أضيق فائض فوق المطلوب، من الموضوعات ومن نقاط avoid
      let margin = Infinity;
      for (const q of placed)
        margin = Math.min(margin, Math.hypot(cand.p.x - q.x, cand.p.z - q.z) - gap);
      for (const q of avoidPts)
        margin = Math.min(margin, Math.hypot(cand.p.x - q.x, cand.p.z - q.z) - q.gap);
      if (!best || margin > best.margin) best = { ...cand, margin };
      if (margin >= -1e-9) break;
    }
    // سحبة cruise الأخيرة نفسها تحمل النوع (فاصل الحصة) وكسره داخل
    // النطاق: صفر سحوبات إضافية، والمواضع/السرعة/تيار rng لا تتغير
    const speed = 5 + clamp(draw(), 0, 1) * 5;
    const { type, frac } = typeFromDraw(clamp(draw(), 0, 0.999999));
    // حزمة v: النوع معروف الآن فقط، ففحص الفجوة الزوجية بعد سحبته.
    // موضع سليم زوجيًا يبقى مطابقًا بتًا ببت (لا سحوبات إضافية)؛
    // المخالف وحده يعيد سحب الموضع حتى tries مرة بلا إعادة سحب
    // السرعة/النوع، وعند التشبع نأخذ أفضل هامش زوجي (maximin).
    const self = { type, length: VEHICLE_TYPES[type].length };
    const pairMargin = cand => {
      let margin = Infinity;
      for (const q of placed)
        margin = Math.min(margin,
          Math.hypot(cand.p.x - q.x, cand.p.z - q.z)
            - spawnRequirement(cand.edge, self, q.vehicle, gap));
      for (const q of avoidPts)
        margin = Math.min(margin, Math.hypot(cand.p.x - q.x, cand.p.z - q.z) - q.gap);
      return margin;
    };
    let chosen = { ...best, margin: pairMargin(best) };
    for (let a = 0; a < tries && chosen.margin < -1e-9; a++) {
      const cand = attempt();
      cand.margin = pairMargin(cand);
      if (cand.margin > chosen.margin) chosen = cand;
    }
    const vehicle = makeVehicle(chosen.edge, { s: chosen.s, speed, type,
      cruise: cruiseFor(type, frac) });
    placed.push({ ...chosen.p, vehicle });
    vehicles.push(vehicle);
  }
  return vehicles;
}

/**
 * خطة أسطول المضيف (index.html) كما كانت inline حرفيًا، مستخرجة لتكون
 * قابلة للاختبار الآلي: 7 سحوبات rng لكل عربية بنفس الترتيب (حافة،
 * مقاس، لون، تاكسي، s، سرعة، cruise) والتباعد حتمي بصفر سحوبات، فلا
 * يتغير تيار rnd ولا تسلسل الركاب. القيود: 15م من اللاعب، 12م |Δs|
 * على نفس الحافة، 6.8م إقليدي من أي موضوعة؛ إزاحة +13 modulo 40 حتى
 * 8 مرات ثم مسح maximin خشن (خطوة 3.7م) على نفس الحافة.
 * الإنقاذ (حزمة n): المسح الخشن كان يقبل درجة سالبة بصمت في بذور
 * واقعية نادرة (زوجي 6.18م بذرة 377 عند 16، و3.70م بذرة 1782 عند 40،
 * ومخالفات 12م/15م بنحو 1% عند 16 و9% عند 40). فقط عندما تكون نتيجة
 * المسح الخشن مخالفة فعلًا (درجة < 0) نبحث أنعم على نفس الحافة
 * (0.1م) ثم على كل الحواف (0.5م) عن أول موضع سليم؛ الأسطول الذي كان
 * سليمًا بالمنطق القديم يبقى مطابقًا بتًا ببت، والبذرة الفعلية لا تدخل
 * الاحتياطي أصلًا. عند تشبّع الشبكة كلها نأخذ أفضل maximin متاح.
 */
export function planHostTraffic(graph, count, rng = Math.random,
  { playerPos = null, colors = [] } = {}) {
  const edges = graph && Array.isArray(graph.edges) ? graph.edges : [];
  const draw = typeof rng === 'function' ? rng : Math.random;
  const n = Math.max(0, Math.floor(finite(count, 0)));
  const palette = Array.isArray(colors) && colors.length ? colors : [null];
  const px = playerPos && Number.isFinite(playerPos.x) ? playerPos.x : null;
  const pz = playerPos && Number.isFinite(playerPos.z) ? playerPos.z : null;
  const fleet = [], placed = [];
  // حزمة v: درجة زوجية — المطلوب من كل موضوعة max(6.8، نصفا
  // الطولين الحقيقيين + 2.2م صدام) بدل 6.8 مسطحة تركت شاحنة-شاحنة
  // على ~0.5م صدام. النوع/المقاس معروفان قبل التموضع هنا فلا سحبة
  // إضافية، والأسطول السليم زوجيًا يبقى مطابقًا بتًا ببت.
  const scoreAt = (edge, cand, candVehicle) => {
    const q = positionOnEdge(graph, edge, cand);
    const playerClear = (candVehicle.type === 'microbus' || candVehicle.type === 'truck') ? 28 : 20;
    let score = px === null ? Infinity : Math.hypot(q.x - px, q.z - pz) - playerClear;
    if (px !== null) {
      const dx = Math.abs(q.x - px), dz = Math.abs(q.z - pz);
      const lateral = edge.vertical ? dx : dz;
      const longitudinal = edge.vertical ? dz : dx;
      const needLong = (candVehicle?.length || 4.6) / 2 + 4;
      if (lateral >= 4 && lateral <= 9.5 && longitudinal < needLong)
        score = Math.min(score, longitudinal - needLong);
    }
    for (const t of placed) {
      const p = vehiclePosition(graph, t);
      score = Math.min(score,
        Math.hypot(q.x - p.x, q.z - p.z) - spawnRequirement(edge, candVehicle, t));
      if (t.edge.id === edge.id)
        score = Math.min(score, Math.abs(t.s - cand) - 12);
    }
    return score;
  };
  for (let i = 0; i < n && edges.length; i++) {
    const edge = edges[Math.min(edges.length - 1, Math.floor(draw() * edges.length))];
    const scale = draw() < .15 ? 1.22 : 1;
    const color = palette[Math.min(palette.length - 1, Math.floor(draw() * palette.length))];
    // سحبة التاكسي نفسها تحمل النوع (فاصل [.0,.18) = تاكسي كما كان
    // العلم بالضبط) وسحبة cruise تُعاد خريطتها داخل نطاق النوع: نفس
    // 7 سحوبات/عربية بنفس الترتيب فلا يتحرك تيار rnd ولا الركاب
    const { type } = typeFromDraw(draw());
    const taxi = type === 'taxi';
    const s0 = 10 + draw() * 40, speed = 5 + draw() * 5;
    const vehicle = makeVehicle(edge,
      { s: s0, speed, type, cruise: cruiseFor(type, draw()) });
    // Effective length includes the host body scale (sedan/
    // motorcycle x1.22, truck/microbus unscaled in index.html),
    // so pairwise gaps measure the body actually drawn. Set before
    // placement (packet v) so scoreAt can require pair-aware room.
    vehicle.length = VEHICLE_TYPES[type].length
      * ((type === 'truck' || type === 'microbus') ? 1 : scale);
    for (let k = 0; k < 8 && scoreAt(vehicle.edge, vehicle.s, vehicle) < 0; k++)
      vehicle.s = 10 + (vehicle.s - 10 + 13) % 40;
    if (scoreAt(vehicle.edge, vehicle.s, vehicle) < 0) {
      let bestEdge = vehicle.edge, bestS = vehicle.s, bestScore = -Infinity;
      for (let cand = 10; cand < 50; cand += 3.7) {
        const score = scoreAt(vehicle.edge, cand, vehicle);
        if (score > bestScore) { bestScore = score; bestS = cand; }
      }
      if (bestScore < 0) { // إنقاذ: أنعم على نفس الحافة، ثم كل الحواف
        for (let cand = 10; cand < 50 && bestScore < 0; cand += 0.1) {
          const score = scoreAt(vehicle.edge, cand, vehicle);
          if (score > bestScore) { bestScore = score; bestS = cand; }
        }
        for (const e of edges) {
          if (bestScore >= 0) break;
          for (let cand = 10; cand < 50; cand += 0.5) {
            const score = scoreAt(e, cand, vehicle);
            if (score > bestScore) { bestScore = score; bestEdge = e; bestS = cand; }
            if (bestScore >= 0) break;
          }
        }
      }
      vehicle.edge = bestEdge; vehicle.s = bestS;
    }
    placed.push(vehicle);
    fleet.push({ vehicle, scale, color, taxi, type }); // type للمجسّم (تامر)؛ المضيف يتجاهله بعد
  }
  return fleet;
}

const edgeDir = e => (e.vertical ? { x: 0, z: e.dir } : { x: e.dir, z: 0 });
const rightOf = f => ({ x: -f.z, z: f.x }); // جنوبًا (0,1) يمينه غرب (-1,0) زي مصر

/**
 * هندسة اللفة عند تقاطع: قوس دائري مماس لحارة الدخول وحارة الخروج بدل
 * القفزة القديمة 4.81م (3.4√2) عند تبديل الحافة. يمين: نصف قطر 3.4 يبدأ
 * 6.8م قبل المركز وينتهي عند s=6.8 على الخروج؛ شمال: نصف قطر 6.8 يبدأ
 * 3.4م قبل المركز وينتهي s=3.4؛ يوتيرن طرف الشبكة: نصف دائرة نصف قطرها 3.4.
 * s يفضل مسافة طريق حقيقية على القوس (dist) فلا سرعة بصرية وهمية.
 */
export function turnInfo(graph, edge, next) {
  if (!edge || !next || next.from !== edge.to) return null;
  if (isStraight(edge, next))
    return { straight: true, entryS: edge.length, exitS: 0, arcLength: 0,
      node: graph.nodes[edge.to] };
  const fIn = edgeDir(edge), fOut = edgeDir(next), rightIn = rightOf(fIn);
  const uTurn = isReverse(edge, next);
  const side = !uTurn && (fOut.x * rightIn.x + fOut.z * rightIn.z) > 0 ? 1 : -1;
  const radius = side > 0 || uTurn ? LANE_OFFSET : LANE_OFFSET * 2;
  const entryS = edge.length - (side > 0 ? LANE_OFFSET * 2 : LANE_OFFSET);
  const exitS = side > 0 ? LANE_OFFSET * 2 : LANE_OFFSET;
  const a = positionOnEdge(graph, edge, entryS);
  const center = { x: a.x + side * rightIn.x * radius, z: a.z + side * rightIn.z * radius };
  const angle = uTurn ? Math.PI : Math.PI / 2;
  return { straight: false, uTurn, side, radius, entryS, exitS, angle,
    arcLength: radius * angle, center, node: graph.nodes[edge.to],
    theta0: Math.atan2(a.z - center.z, a.x - center.x) };
}

function arcPoint(info, dist) {
  const frac = clamp(dist / info.arcLength, 0, 1);
  const theta = info.theta0 + info.side * info.angle * frac;
  const fx = info.side * -Math.sin(theta), fz = info.side * Math.cos(theta);
  return { x: info.center.x + info.radius * Math.cos(theta),
    z: info.center.z + info.radius * Math.sin(theta),
    headingY: Math.atan2(-fx, -fz) };
}

/** موضع العربية الفعلي: على الحارة، أو على قوس اللفة أثناء التقاطع. */
export function vehiclePosition(graph, v) {
  if (v && v.turn) return arcPoint(v.turn, v.turn.dist);
  return positionOnEdge(graph, v.edge, v.s);
}

/**
 * غماز العربية: جهة اللفة المختارة مسبقًا (nextEdge) قبل التقاطع
 * بمسافة قيادة حقيقية (~2.4ث، بحد أدنى 11م للواقف في طابور وبسقف
 * 26م فلا يغمز من أول الشارع)، ويكمل طول قوس اللفة، وينطفئ على
 * المستقيم. اليوتيرن عند طرف الشبكة غمازه شمال. قبل كده العربيات
 * كانت تلف فجأة بلا أي إشارة رغم إن الخروج مختار من بدري، فاللاعب
 * ما يقدرش يتوقع مين هيلف عليه. يرجع -1 شمال / +1 يمين / 0 مطفي.
 */
export function signalFor(graph, v) {
  if (!v || !v.edge) return 0;
  const next = v.turn?.toEdge ?? v.nextEdge;
  if (!next || next.from !== v.edge.to) return 0;
  const info = v.turn ?? turnInfo(graph, v.edge, next);
  if (!info || info.straight) return 0;
  if (v.turn) return info.side;
  const dist = info.entryS - v.s;
  const lead = Math.min(26, Math.max(11, clamp(v.speed, 0, 60) * 2.4));
  return dist <= lead && dist >= -1 ? info.side : 0;
}

/** طور وميض الغماز: ~90 ومضة/دقيقة (1.5Hz) بدورة تشغيل 55%. */
export const signalBlink = t =>
  Number.isFinite(t) && ((t * 1.5) % 1 + 1) % 1 < 0.55;

// r187: عربية محتجزة عند أحمر/أصفر قبل خط الوقوف — لا أولوية ولا
// اندماج يتعامل معها كأنها هتقطع الصندوق بسرعتها الحالية.
const heldBySignal = (graph, v, signalState) => !!signalState
  && Number.isFinite(signalGapFor(graph, v, signalState.t, signalState.byKey));

// موضع العربية على مسارها بالمتر الحقيقي (القوس محسوب بطوله لا بإسقاطه)
const routePos = v => (v.turn ? v.turn.entryS + v.turn.dist : v.s);

/**
 * حزمة az: لافّ عند تقاطع مُشّار يقف بأنفه قبل زبرا المخرج أثناء
 * أخضر/وامض مشاة محور المخرج، بدل عبور الزبرا أو الوقوف عليها
 * (المشاة يعبرون المخرج على أخضرهم طول أخضر محور اللافّ). نقطة
 * الوقوف على مسار العربية الحقيقي (دخول+قوس+مخرج): مركز يقف بحيث
 * الأنف على بعد 0.5م قبل الحافة الداخلية للزبرا (7.3م من المركز،
 * markings ZEBRA.bandInner) — يمين يقف آخر القوس، شمال عند بدء
 * المخرج. اللي عدّى نقطة الوقوف فعلًا (ملتزم/على الزبرا) يكمل
 * ويخلّيها، لا وقوف عليها أبدًا. بلا إشارة/مستقيم/يوتيرن = Infinity.
 * يتحرر مع أحمر المشاة (أصفر/أحمر كلي محور اللافّ) فيخلّي الصندوق
 * قبل أخضر العرضي. الفجوة صدام-لنقطة وقوف زي فجوة الإشارة.
 */
export const TURN_YIELD = Object.freeze({ zebraInner: 7.3, noseClear: 0.5, cap: 30 });
export function turningZebraYieldGap(graph, v, info, signalState) {
  if (!graph || !v || !v.edge || !info || info.straight || info.uTurn
      || !signalState || !signalState.byKey || !Number.isFinite(signalState.t))
    return Infinity;
  const next = v.turn?.toEdge ?? v.nextEdge;
  if (!next || next.from !== v.edge.to) return Infinity;
  const node = graph.nodes[v.edge.to];
  const junction = node && signalState.byKey.get(`${node.x},${node.z}`);
  if (!junction) return Infinity;
  const exitAxis = next.vertical ? 'ns' : 'ew';
  if (pedestrianState(signalState.t, exitAxis, junction.offset) === 'red')
    return Infinity;
  const stopCentreExitS = TURN_YIELD.zebraInner - TURN_YIELD.noseClear
    - vehicleLength(v) / 2;
  const stopRoute = info.entryS + info.arcLength + (stopCentreExitS - info.exitS);
  const gap = stopRoute - routePos(v) - vehicleLength(v) / 2;
  if (gap <= 0 || gap > TURN_YIELD.cap) return Infinity; // ملتزم يكمل / بعيد لا فرملة شبح
  return gap;
}
const routeLength = (edge, info) => (info && !info.straight
  ? info.entryS + info.arcLength : edge.length);

/**
 * أقرب قائد على مسار العربية: نفس الحافة (أو قوسها)، أو الخروج المختار
 * مسبقًا، بمسافة طريق حقيقية عبر اللفة. عربية في حارة معاكسة أو خروج
 * لفة تانية لا تفرملك فرملة وهمية.
 *
 * الاندماج في حارة الخروج حالة خاصة: اللي في حارة الخروج قبل نقطة
 * الاندماج (exitS) جسمه واصل لنقطة الاندماج، واللي بيندمج عليها من
 * تقاطع مش على حافتها ولا خروجها فمش باين لها أصلًا. من غير معالجة
 * صريحة مركزان وصلا 0.64م عند اندماج يمين في كثافة 16 عربية. القاعدة:
 * الملتزم على القوس ومتقدم بموضع اندماجه الفعلي له الأولوية واللي في
 * الحارة يفرمل خلفه؛ واللي لسه قبل القوس يستنى بره الصندوق لو حارة
 * الخروج مشغولة عند الاندماج، خصوصًا لو واقفة (طابور راجع).
 */
function leaderGap(graph, vehicles, v, info, signalState = null) {
  let gap = Infinity, leaderSpeed = 0;
  const own = routePos(v), base = routeLength(v.edge, info);
  const exitS = info ? info.exitS : 0;
  const myRemaining = info && !info.straight
    ? (v.turn ? info.arcLength - v.turn.dist
      : Math.max(0, info.entryS - v.s) + info.arcLength)
    : null;
  const consider = (g, speed, pair) => {
    if (g > -pair * 2 && g < gap) { gap = g; leaderSpeed = speed; }
  };
  for (const o of vehicles) {
    if (o === v || !o.edge) continue;
    const pair = pairLength(v, o); // صدام لصدام بطولي الجسمين الحقيقيين
    if (o.edge.id === v.edge.id) {
      const oPos = routePos(o);
      if (oPos > own) consider(oPos - own - pair, o.speed, pair);
      continue;
    }
    if (v.nextEdge && o.edge.id === v.nextEdge.id) {
      const sO = routePos(o);
      if (info && !info.straight && sO < exitS - pair) continue;
      if (info && !info.straight && sO < exitS) {
        const myEffS = exitS - myRemaining;
        if (v.turn && o.speed >= 0.5 && sO <= myEffS) continue;
        consider(base - own - pair, 0, pair);
        continue;
      }
      if (info && !info.straight && !v.turn && o.speed < 0.5
          && sO < exitS + pair) {
        consider(base - own - pair, 0, pair);
        continue;
      }
      const oPos = base + (sO - exitS);
      if (oPos > own) consider(oPos - own - pair, o.speed, pair);
      continue;
    }
    if (o.nextEdge && o.nextEdge.id === v.edge.id && !v.turn) {
      const infoO = turnInfo(graph, o.edge, o.nextEdge);
      if (infoO && !infoO.straight) {
        const remO = o.turn ? infoO.arcLength - o.turn.dist
          : Math.max(0, infoO.entryS - o.s) + infoO.arcLength;
        const effS = infoO.exitS - remO;
        if (remO < 16 && effS > v.s - pair)
          consider(effS - v.s - pair, o.speed, pair);
      }
      continue;
    }
    if (o.nextEdge && v.nextEdge && o.nextEdge.id === v.nextEdge.id
        && info && info.straight) {
      // r187: لافّ يمين محتجَز عند أحمره لا يندمج قدام مستقيم أخضر،
      // وإلا وقف الأخضر طوره كله خلف عربية مش هتتحرك (جمود مزدوج).
      if (!o.turn && heldBySignal(graph, o, signalState)
          && !heldBySignal(graph, v, signalState)) continue;
      const infoO = turnInfo(graph, o.edge, o.nextEdge);
      if (infoO && !infoO.straight) {
        const remO = o.turn ? infoO.arcLength - o.turn.dist
          : Math.max(0, infoO.entryS - o.s) + infoO.arcLength;
        const distV = (v.edge.length - v.s) + infoO.exitS;
        const tO = remO / Math.max(o.speed, 0.8), tV = distV / Math.max(v.speed, 0.8);
        if (remO < 18 && distV < 26 && (remO < distV || tO < tV - 0.3))
          consider(Math.max((distV - remO) - pair, -pair), o.speed, pair);
      }
      continue;
    }
    if (myRemaining !== null && o.nextEdge && v.nextEdge
        && o.nextEdge.id === v.nextEdge.id) {
      const infoO = turnInfo(graph, o.edge, o.nextEdge);
      if (infoO && !infoO.straight) {
        const remO = o.turn ? infoO.arcLength - o.turn.dist
          : Math.max(0, infoO.entryS - o.s) + infoO.arcLength;
        if (remO < myRemaining && remO < 18 && myRemaining < 22)
          consider((myRemaining - remO) - pair, o.speed, pair);
      } else if (infoO && infoO.straight && !v.turn) {
        const remO = (o.edge.length - o.s) + exitS;
        const tO = remO / Math.max(o.speed, 0.8);
        const tMe = myRemaining / Math.max(v.speed, 0.8);
        // ملتزم لو مش هيقدر يقف قبل المدخل بفرملة ثابتة 4.5: الشرط ده كان
        // بيتحقق متأخر (الفجوة صفر أو سالبة أصلًا) فالعربية تفرمل -14 وتقف
        // على نقطة التعارض نفسها (قياس 40 عربية: مركزها 1.9م من حارة
        // المستقيم المعاكس). اللي فات نقطة الوقوف يكمل ويخلّي الصندوق،
        // والمستقيم اللي جاي على خروجه بيفرمل بالقائد/الأولوية.
        if (remO < 28 && tO < tMe + 0.9
            && (info.entryS - v.s) > vehicleLength(v) / 2 + 1.8
              + v.speed * v.speed / (2 * 4.5))
          consider((info.entryS - v.s) - vehicleLength(v) / 2 - 1.8, 0, pair);
      }
    }
  }
  return { gap, leaderSpeed };
}

/**
 * عوائق المضيف (تاكسي اللاعب/البطل على رجليه/ماشي داخل الطريق): تُسقَط على
 * ممر حارة العربية الحالية وخروجها المختار، والفجوة صدام-لصدام زي القائد.
 * عائق {x,z,halfLength,corridor,vx,vz}: corridor نصف عرض ممر القبول حول
 * مركز الحارة فلا فرملة للرصيف أو الحارة المعاكسة. عائق جنبك أو وراك
 * (ds<=1) يُتجاهل فلا قفل.
 */
function obstacleGap(graph, v, obstacles, info) {
  let gap = Infinity, leaderSpeed = 0;
  if (!Array.isArray(obstacles)) return { gap, leaderSpeed };
  const edges = [v.edge];
  if (v.nextEdge && v.nextEdge.from === v.edge.to) edges.push(v.nextEdge);
  const own = routePos(v), base = routeLength(v.edge, info);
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
      const ds = (i === 0 ? sObs : base + (sObs - (info ? info.exitS : 0))) - own;
      if (ds <= 1) continue; // جنبك أو وراك: لا فرملة ولا قفل
      const g = Math.max(ds - vehicleLength(v) / 2 - halfLen, 0.05); // نصف طولي الحقيقي لا 2.1 موحدة
      if (g < gap) { gap = g; leaderSpeed = clamp(speedAlong, 0, 60); }
    }
  }
  return { gap, leaderSpeed };
}

/**
 * مسار العربية القريب كقطع على مسارها الفعلي: بقية حافة الدخول، قوس اللفة
 * بأوتار (4، و6 لليوتيرن)، ثم أول 16م من الخروج بدءًا من exitS. قبل كده
 * قطعتان محورّيتان كانتا تخفيان الاندماج في نفس المخرج تمامًا (segCross
 * يرجع null للمتوازي) وتخطئان مسافة التعارض حتى 8.26م، فعربيتان تنحدمان
 * في مخرج واحد مراكزهما تقترب حتى ~0م في محاكاة 16 عربية. كل قطعة
 * {x0,z0,x1,z1,d0} وd0 مسافة بدايتها من مركز العربية بمسافة طريق حقيقية.
 */
function nearPath(graph, v, back = 0) {
  const next = v.nextEdge && v.nextEdge.from === v.edge.to ? v.nextEdge : null;
  const info = v.turn || (next ? turnInfo(graph, v.edge, next) : null);
  const own = routePos(v);
  const entryEnd = info && !info.straight ? info.entryS : v.edge.length;
  const arcLen = info && !info.straight ? info.arcLength : 0;
  const exitStartS = info ? info.exitS : 0;
  const routeEnd = entryEnd + arcLen + (next ? 16 : 0);
  const pointAt = u => {
    if (u <= entryEnd) return positionOnEdge(graph, v.edge, u);
    if (u <= entryEnd + arcLen) return arcPoint(info, u - entryEnd);
    return positionOnEdge(graph, next, exitStartS + (u - entryEnd - arcLen));
  };
  const cuts = [Math.max(0, own - back)];
  if (entryEnd > cuts[0]) cuts.push(entryEnd);
  if (arcLen > 0) {
    const chords = info.uTurn ? 6 : 4;
    for (let i = 1; i < chords; i++) {
      const u = entryEnd + arcLen * i / chords;
      if (u > cuts[0]) cuts.push(u);
    }
    cuts.push(entryEnd + arcLen);
  }
  cuts.push(routeEnd);
  const segs = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = pointAt(cuts[i]), b = pointAt(cuts[i + 1]);
    segs.push({ x0: a.x, z0: a.z, x1: b.x, z1: b.z, d0: cuts[i] - own });
  }
  return segs;
}

/** تقاطع قطعتين أيًّا كان اتجاههما: مسافتا النقطة على كل مسار، أو null للمتوازي. */
function segCross(a, b) {
  const ax = a.x1 - a.x0, az = a.z1 - a.z0, bx = b.x1 - b.x0, bz = b.z1 - b.z0;
  const denom = ax * bz - az * bx;
  const lenA = Math.hypot(ax, az), lenB = Math.hypot(bx, bz);
  if (Math.abs(denom) < 1e-9 * Math.max(lenA * lenB, 1)) return null; // متوازية: القائد يعالجها
  const dx = b.x0 - a.x0, dz = b.z0 - a.z0;
  const t = (dx * bz - dz * bx) / denom, u = (dx * az - dz * ax) / denom;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return { dA: a.d0 + Math.min(Math.max(t, 0), 1) * lenA,
    dB: b.d0 + Math.min(Math.max(u, 0), 1) * lenB };
}

/**
 * أولوية تقاطع بلا إشارة: لو مسارك القريب بيقطع مسار عربية تانية (متعامدة أو
 * لفة شمال قدام مستقيم معاكس)، اللي يوصل نقطة القطع الأول يعدي والتاني يقف
 * قبلها بخط وقوف افتراضي يغذّي IDM. قبل كده عربيتين بفارق توقيت معين كانت
 * مراكزهما تتطابق في قلب التقاطع (قياس: مسافة صفر). التعادل يحسمه رقم الحافة
 * فلا يقف الاتنين، ووقوف 4ث يكسر أي جمود دائري. الملتزم فعلًا (قريب و سريع)
 * لا يقف في قلب التقاطع إلا لو التاني جوّه نقطة القطع.
 */
function yieldGap(graph, vehicles, v, signalState = null) {
  // النصف الثاني من القوس ملتزم يكمل فلا يقف في قلب الصندوق؛ النصف الأول
  // يخضع للأولوية لأن نقطة التعارض ما زالت أمامه (إعفاء القوس كله كان يلغي
  // أي فرملة أولوية من لحظة بدء اللفة فتندمج العربيات في المخرج بلا انتظار).
  if (v.turn && v.turn.dist > v.turn.arcLength / 2) return Infinity;
  // جمود 4ث: اتحرك بحذر بدل وقوف أبدي، لكن إشغال الصندوق تحت يفضل مانعًا:
  // اللي في الصندوق بيتحرك وبيخلص، فالانتظار له مش جمود دائري.
  const deadlockBreak = v.yieldWait > 4;
  const myPath = nearPath(graph, v);
  let gap = Infinity;
  for (const o of vehicles) {
    if (o === v || !o.edge) continue;
    // r187: محوري أخضر والعرضي أحمر عند نفس التقاطع المُشار والعربية
    // العرضية لسه بره الصندوق: الإشارة حسمت الأولوية، فلا فرملة وهمية
    // قدام عربية هتقف عند خطها. اللي جوه الصندوق فعلًا (o.turn) يفضل مانعًا،
    // والشمال قدام مستقيم مقابل على نفس المحور يفضل خاضعًا للأولوية.
    if (signalState && !o.turn && o.edge.to === v.edge.to
        && o.edge.vertical !== v.edge.vertical) {
      const node = graph.nodes[v.edge.to];
      const junction = node && signalState.byKey?.get(`${node.x},${node.z}`);
      if (junction) {
        const phase = signalPhaseAt(signalState.t, junction.offset);
        const myAxis = v.edge.vertical ? 'ns' : 'ew';
        const otherAxis = v.edge.vertical ? 'ew' : 'ns';
        if (phase[myAxis] === 'green' && phase[otherAxis] === 'red') continue;
      }
    }
    // ترشيح رخيص: تقاطع مختلف تمامًا لا يهمنا
    const nearNode = o.edge.to === v.edge.to || o.edge.from === v.edge.to
      || (v.nextEdge && o.edge.to === v.nextEdge.to);
    if (!nearNode) continue;
    const otherPath = nearPath(graph, o, vehicleLength(o) / 2);
    for (const a of myPath) for (const b of otherPath) {
      const hit = segCross(a, b);
      if (!hit) continue;
      const { dA: dMe, dB: dOther } = hit;
      if (dMe > 16 || dMe < -0.5 || dOther < -vehicleLength(o) || dOther > 22) continue;
      // إشغال الصندوق: عربية ملتزمة على قوس لفة في نفس التقاطع ومسارها
      // قاطع مساري، أستنى قبل مدخل القوس/الصندوق لحد ما تخلص، بلا حساب
      // توقيت. التوقيت وحده كان يسمح بدخول تانية لو الأولى اتأخرت في
      // الصندوق خلف قائد (قياس كثافة: اختراق جسم 1.64م بين لفتي شمال
      // متقابلتين). نفس الخروج استثناء: القائد/الاندماج يعالج التباعد.
      const sameExit = o.nextEdge && v.nextEdge && o.nextEdge.id === v.nextEdge.id;
      // 07-fix-a: إشغال الصندوق يبدأ قبل القوس لا بعده. لفتا شمال متقابلتان:
      // مدخل قوسي هو نفسه مخرج قوس المقابل، فلو استنيت لحد ما يدخل القوس
      // أكون قربت من المدخل وأقف على بعد 0.4م منه فيعدي من فوقي (بذرة 1:
      // مسافة 0.40م). اللي أقرب لمدخل لفته (والاتنين بيلفوا، مخرج مختلف)
      // له الصندوق من وهو على بعد 14م، والتاني يفرمل بدري ويقف قبل المدخل
      // بحوالي 4.7م (توازن IDM). الأقرب لا ينتظر الأبعد فلا جمود متبادل.
      const info = v.nextEdge && v.nextEdge.from === v.edge.to
        ? turnInfo(graph, v.edge, v.nextEdge) : null;
      const stopDist = info && !info.straight
        ? info.entryS - v.s : (v.edge.length - 2 * LANE_OFFSET) - v.s;
      let approachingTurner = false;
      if (!o.turn && info && !info.straight && o.edge.to === v.edge.to && !sameExit
          && o.nextEdge && o.nextEdge.from === o.edge.to) {
        const infoO = turnInfo(graph, o.edge, o.nextEdge);
        if (infoO && !infoO.straight) {
          const oEntryDist = infoO.entryS - o.s;
          approachingTurner = oEntryDist >= 0 && oEntryDist <= 14
            && oEntryDist < stopDist - 0.5;
        }
      }
      if ((o.turn || approachingTurner) && o.edge.to === v.edge.to && !sameExit) {
        // الواقف أصلًا مش ملتزم: تاكسي seed2 وقف خلف قائد عند s=50.92
        // (stopDist=2.28) فأعفاه القرب من إشغال الصندوق، ولما القائد مشي
        // دخل في ميكروباص بيلف شمال (OBB -0.834). الملتزم لازم يكون ماشي.
        const committed = v.speed > 0.5 && (info && !info.straight
          ? stopDist <= 0.3 : stopDist <= vehicleLength(v) / 2 + 0.6);
        if (!committed) {
          const stopAt = Math.min(stopDist, dMe - 1.2);
          gap = Math.min(gap, Math.max(stopAt - vehicleLength(v) / 2 - 3.0, 0.05)); // حزمة x: +1.2م فوق حزمة u (1.8->3.0) — منتظر الشمال كان يقف مركزه 3.426-4.093م من حارة العبور (seed1/16/29)؛ حزمة u: خط وقوف أبكر 1.2م من 0.6 — المنتظر بأنفه داخل حارة العبور كان يقفل دورة أولوية seed6 ويكسر بوابة 16 بعد الفجوات الزوجية
        }
        continue;
      }
      // كسر الجمود لا يبرر العبور من خلال عربية واقفة فعلًا في نقطة القطع:
      // بذرة 1 عند dt=1/30 عربية واقفة عند مدخل قوسها سادّة حارة الخروج،
      // واللي في الصندوق كسر جمودها بعد 4ث وعدّت من خلالها (مركزان 0.4م).
      const occupied = o.speed < 0.5 && dOther > -vehicleLength(o) / 2
        && dOther < vehicleLength(o) / 2;
      if (deadlockBreak && !occupied) continue;
      const tMe = dMe / Math.max(v.speed, 0.8);
      const tOther = Math.max(dOther, 0) / Math.max(o.speed, 0.8);
      // أولوية بإخلاء: الوصول لنقطة القطع قبله بشوية مش كفاية لو جسمي لسه
      // فيها لما يوصل. اللي هيدخل الصندوق الأول له الأولوية، والتعادل
      // القريب يحسمه رقم الحافة فلا يقف الاتنين.
      const entryTime = u => {
        const inf = u.nextEdge && u.nextEdge.from === u.edge.to
          ? turnInfo(graph, u.edge, u.nextEdge) : null;
        const d = u.turn ? 0 : inf && !inf.straight
          ? inf.entryS - u.s : (u.edge.length - 2 * LANE_OFFSET) - u.s;
        return Math.max(d, 0) / Math.max(u.speed, 0.8);
      };
      const tEntryMe = entryTime(v), tEntryOther = entryTime(o);
      const otherFirst = dOther <= 0.5 || tOther < tMe - 0.25
        || (tOther < tMe + 0.9 && (tEntryOther < tEntryMe - 0.1
          || (Math.abs(tEntryOther - tEntryMe) <= 0.1 && o.edge.id < v.edge.id)));
      if (!otherFirst) continue;
      if (dMe < 2.5 && v.speed > 2.5 && dOther > 0.5) continue; // ملتزم: كمّل
      gap = Math.min(gap, Math.max(dMe - vehicleLength(v) / 2 - 4.2, 0.05)); // حزمة x: +1.2م فوق حزمة u (3.0->4.2)؛ حزمة u: نفس هامش خط الوقوف في فرع التوقيت (كان 1.8)
    }
  }
  return gap;
}

/**
 * r246 تهدئة المرور قبل المطبات (تامر): الجسم كان يطلع المطب
 * بصريًا (r240) بسرعة cruise كاملة، بينما اللاعب يدفع تمن العبور
 * السريع (r243، آمن ~12كم/س). سقف cruise مؤقت مثل تهدئة اللفة:
 * sqrt(vBump² + 2·a·dist) بتباطؤ مريح a=1.2 (رفع قدم لا فرملة
 * ذعر؛ اللافتة قبل 18م تأكيد لا زناد). تعريف المطبات من
 * bumpRects وحدها (لا نسخة زوجية ثانية تنحرف)، وشعاع على خط
 * الحارة يراها عبر التقاطع السابق إن كان الطريق مستقيمًا، فتبدأ
 * التهدئة قبل ~60م من cruise القصوى بدل فرملة قاسية عند مدخل
 * البلوك. vBump بالصيغة أقل من سرعة الوصول الفعلية بنحو 7%
 * (تجاوز IDM الحتمي r≈1.07 عند a=1.2/A=4.5) فالوصول: سيارة
 * ~3.0م/ث، تاكسي ~3.2، ميكروباص ~2.5، نقل ~2.2، موتوسيكل ~3.3
 * عند .12م، وأقل بجذر(.12/h) عند .14م. مزاج السائق من cruise
 * الفردية ±8% بلا سحبة rng جديدة. المسافة للمحور الأمامي
 * (0.35·الطول) والسقف يثبت حتى يخرج الخلفي (0.30·الطول+0.2م)
 * فلا تسارع والمحور الخلفي على المطب. أثناء اللفة سقف اللفة
 * وحده يحكم. مفتوح معلن: spawn قريب من مطب بسرعة عالية لا
 * تكفيه المسافة (أرضية الفرملة -2.6 أدناه تمنع الوقفة الخاطفة
 * ولا تصنع مسافة)، ولا أضواء فرملة مميزة للتهدئة بعد.
 */
export const BUMP_CRUISE = Object.freeze({
  car: 2.8, taxi: 3.0, microbus: 2.35, truck: 2.05, motorcycle: 3.1,
});
export const BUMP_DECEL = 1.2;
const bumpRectCache = new WeakMap();
export function bumpCruiseCap(graph, v) {
  if (!graph || !v || !v.edge || v.turn) return Infinity;
  let rects = bumpRectCache.get(graph);
  if (!rects) { rects = bumpRects(graph.centers, 0); bumpRectCache.set(graph, rects); }
  const pos = positionOnEdge(graph, v.edge, v.s);
  const fx = v.edge.vertical ? 0 : v.edge.dir;
  const fz = v.edge.vertical ? v.edge.dir : 0;
  const len = vehicleLength(v);
  const frontM = 0.35 * len, releaseM = 0.30 * len + 0.2;
  const spec = vehicleType(v.type);
  const frac = clamp((clamp(v.cruise, 2, 16) - spec.cruiseLo)
    / Math.max(0.1, spec.cruiseHi - spec.cruiseLo), 0, 1);
  const temper = 0.92 + 0.16 * frac;
  let cap = Infinity;
  for (const [x0, x1, z0, z1, hgt] of rects) {
    // شعاع الحارة ضد مستطيل المطب (slab): دخول/خروج على المحورين
    let tEnter = -Infinity, tExit = Infinity;
    if (fx === 0) { if (pos.x <= x0 || pos.x >= x1) continue; }
    else {
      let ta = (x0 - pos.x) / fx, tb = (x1 - pos.x) / fx;
      if (ta > tb) [ta, tb] = [tb, ta];
      tEnter = Math.max(tEnter, ta); tExit = Math.min(tExit, tb);
    }
    if (fz === 0) { if (pos.z <= z0 || pos.z >= z1) continue; }
    else {
      let ta = (z0 - pos.z) / fz, tb = (z1 - pos.z) / fz;
      if (ta > tb) [ta, tb] = [tb, ta];
      tEnter = Math.max(tEnter, ta); tExit = Math.min(tExit, tb);
    }
    if (tEnter > tExit || tExit < -releaseM) continue;
    const dist = tEnter - frontM;
    if (dist > 70) continue;
    const vBump = (BUMP_CRUISE[v.type] ?? BUMP_CRUISE.car) * temper
      * Math.sqrt(0.12 / Math.max(0.05, hgt));
    cap = Math.min(cap, Math.sqrt(vBump * vBump
      + 2 * BUMP_DECEL * Math.max(0, dist)));
  }
  return cap;
}

/**
 * r255 نور فرملة المرور (تامر): كان ثنائيًا في المضيف
 * (accel<-0.6 ? 2.4 : .35) فبيومض عند تذبذب التسارع حول
 * العتبة (أسطول 16×120ث: ~195 حلقة، 4-11 منها <0.3ث)،
 * والواقف عند إشارة accel≈0 فنوره مطفي 99-100% من زمن
 * وقوفه (قياس 3 بذور) رغم إن السائق ماسك فرامل. الحالة
 * {level,on}: on وحدها تحفظ الهيستيريسيس داخل النطاق،
 * والمستوى يتحرك خطيًا (صعود 8/ث = 0.125ث، نزول 5/ث =
 * 0.2ث فينطفئ قبل الحركة المرئية عند الأخضر بقليل).
 * الموتوسيكل عتباته أخف (-0.4/-0.15): نور خلفي واحد
 * وتهدئة محرك حول -0.5 كانت تعدي من غير تحذير. الوقوف
 * speed<0.3 يولّع (زحف زحام ماسك فرامل). dt مقصوص
 * [0,0.1] كخطوة المرور، وNaN لا يسمم الحالة. بلا منطق
 * قيادة جديد: إشارة بصرية بس، والحكم لسيف في لعب حي.
 */
export const BRAKE_LIGHT = Object.freeze({
  on: -0.6, off: -0.25, motoOn: -0.4, motoOff: -0.15,
  stopped: 0.3, rise: 8, fall: 5, minOn: 0.3, parkedAfter: 30,
  // r263 زحف مقيد: يولع بتباطؤ خفيف ولا ينطفئ إلا بانطلاق واضح
  // r266 (توحة seq1295): عتبة إعادة الإضاءة كانت -0.15 فمن انطفأ
  // بانطلاقة داخل الزحف ورجع يريّح -0.1 عند 1.0م/ث لا يولع أبدًا
  // (وحدة مقاسة، وأسطول: ترييح -0.15..0.20 نادر 18 إطارًا/11044
  // لكنه مسار رجوع الـcull أيضًا إذ parkBrakeLight تصفّر on).
  // -0.05/-0.03 ترييح دواسة حقيقي ولسه سالبة فلا ولعة عند تسارع.
  creepOn: -0.05, creepMotoOn: -0.03, creepOff: 0.20,
  // r268 تأخير إطفاء الزحف: نبضة تسارع قصيرة >0.20 كانت تطفي
  // فورًا (وحدة: نبضة 0.15ث عند 0.3 أطفأت من أول فريم، وأسطول
  // 3 بذور×300ث: 21 إطفاء creep منها 8 فترات إطفاء <0.3ث).
  // الإطفاء بعد تسارع مستمر 0.25ث (موتو 0.15: لمبة واحدة وزحف
  // متقطع)، وفوري عند >=0.5 وهو حد تحرير لاتش hold نفسه فهو
  // انطلاق فعلي لا نبضة. العدّاد يضمحل بنصف المعدل عند الهدوء
  // بدل التصفير فالنبضات المتقطعة المتكررة تطفي في النهاية ولا
  // يلصق النور، ويُلغى عند hold/free/parked فلا يتجمد عبر حالة.
  creepOffDelay: 0.25, creepMotoOffDelay: 0.15, creepLaunch: 0.5,
});
/**
 * r263 (تامر، رد توحة seq1268/1279): حالة دواسة صريحة من IDM
 * بدل تحرير النور بعد وقوف 30ث — العتبة كانت تطفي دايس فرامل
 * في زحمة واقفة، وقياس أسطول 3 بذور×300ث أطول وقوف 22ث فلا
 * تعمل أصلًا في اللعب العادي. hold: واقف والقيد ملزم فعلًا
 * (فجوة عند توازن الوقوف s0+0.6 — نسبية للنوع فلا يفلت النقل
 * s0=3.0 — ورغبة IDM accel<=0.2 فلا يمسك قائدًا بعيدًا ولا
 * يتحرر لمجرد زحف القائد). لاتش: hold السابق يصمد حتى سرعة
 * 0.55 أو accel>=0.5 (أمر انطلاق فعلي) فلا وميض مع نبضات
 * الزحف. creep: سرعة <1.5 تحت قيد قريب (s0+3) بلا شرط إشارة
 * تسارع، فالزاحف بفرملة خفيفة لا يقع free. غير ذلك free
 * (spawn بسرعة صفر بلا قيد accel موجب: لا دواسة وهمية).
 * كتابة فقط: لا تُقرأ في IDM فلا تغذية راجعة ولا كسر حتمية.
 */
export function brakeHoldState(speed, accel, gap, s0, prev = null) {
  const v = Number.isFinite(speed) ? speed : 0;
  const a = Number.isFinite(accel) ? accel : 0;
  const g = Number.isFinite(gap) ? gap : Infinity;
  const jam = (Number.isFinite(s0) ? clamp(s0, 0.5, 6) : 2) ;
  if (prev === 'hold' && v < 0.55 && a < 0.5 && g <= jam + 2) return 'hold';
  if (v < BRAKE_LIGHT.stopped && g <= jam + 0.6 && a <= 0.2) return 'hold';
  if (v < 1.5 && g <= jam + 3) return 'creep';
  return 'free';
}
export function brakeLightStep(state, accel, speed, dt, type, opts = null) {
  const prev = state && typeof state === 'object' ? state : {};
  let level = Number.isFinite(prev.level) ? clamp(prev.level, 0, 1) : 0;
  let on = prev.on === true;
  let onFor = Number.isFinite(prev.onFor) ? Math.max(0, prev.onFor) : 0;
  const a = Number.isFinite(accel) ? accel : 0;
  const v = Number.isFinite(speed) ? speed : 0;
  const step = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0;
  const moto = type === 'motorcycle';
  // r258 (توحة seq1247): المركون/المطفي لا يبان دايس فرامل.
  // parked صريح من المضيف يطفئ فورًا (بلا حد أدنى). ووقوف
  // متصل فوق 30ث يحرّر النور لقاعدته (يد/مور): أطول وقوف
  // أسطول مقاس 22.0ث في 3 بذور×300ث (دورة إشارة 42ث، أحمر
  // أقصاه ~23ث) فالعتبة لا تمس وقوف إشارة ولا زحف زحام،
  // والحركة فوق 0.3 تصفّر العدّاد فتعود الولعة عند الوقوف.
  let stoppedFor = Number.isFinite(prev.stoppedFor) ? Math.max(0, prev.stoppedFor) : 0;
  stoppedFor = v < BRAKE_LIGHT.stopped ? stoppedFor + step : 0;
  const parked = !!(opts && opts.parked === true);
  // r263: حالة صريحة بقائمة بيضاء؛ غيابها/قيمة غريبة = المسار
  // القديم حرفيًا (مضيف قديم/كاش) فلا يختفي نور وقوف الإشارة.
  let hold = opts && (opts.hold === 'hold' || opts.hold === 'creep'
    || opts.hold === 'free') ? opts.hold : null;
  // قيمة قديمة/فاسدة لا تثبت النور: hold بسرعة عالية أو NaN
  // وcreep فوق نطاق الزحف يرجعان للمسار القديم المحدود.
  if (hold === 'hold' && !(Number.isFinite(speed) && speed < 0.6)) hold = null;
  if (hold === 'creep' && !(Number.isFinite(speed) && speed < 1.5)) hold = null;
  const longStopped = hold === null && stoppedFor > BRAKE_LIGHT.parkedAfter;
  // r268 عدّاد إطفاء الزحف: قيمة فاسدة/قديمة لا تسمم الحالة،
  // وخارج creep يُلغى فلا يتجمد ويطفي بعد رجوع أو أثناء hold.
  let creepOffFor = Number.isFinite(prev.creepOffFor)
    ? clamp(prev.creepOffFor, 0, 1) : 0;
  if (hold !== 'creep' || parked) creepOffFor = 0;
  if (parked) on = false;
  else if (hold === 'hold') on = true; // دايس فرامل: بلا حد 30ث
  else if (hold === 'creep') {
    // زاحف تحت قيد: توازن IDM حول الصفر، فهيستيريسيس أضيق من
    // الطريق الحر وإلا انطفأ بترييح -0.1 ولم يعد حتى الوقوف.
    const delay = moto ? BRAKE_LIGHT.creepMotoOffDelay
      : BRAKE_LIGHT.creepOffDelay;
    if (a < (moto ? BRAKE_LIGHT.creepMotoOn : BRAKE_LIGHT.creepOn)) {
      on = true; creepOffFor = 0;
    } else if (a >= BRAKE_LIGHT.creepLaunch) {
      // انطلاق فعلي بحد لاتش hold: إطفاء فوري بعد حد الإضاءة
      // الأدنى، والعدّاد ممتلئ فينطفئ لحظته إن تأخر الحد.
      creepOffFor = delay;
      if (onFor >= BRAKE_LIGHT.minOn) { on = false; creepOffFor = 0; }
    } else if (a > BRAKE_LIGHT.creepOff) {
      creepOffFor += step;
      if (creepOffFor >= delay - 1e-9 && onFor >= BRAKE_LIGHT.minOn) {
        on = false; creepOffFor = 0;
      }
    } else creepOffFor = Math.max(0, creepOffFor - step * 0.5);
  }
  else if (a < (moto ? BRAKE_LIGHT.motoOn : BRAKE_LIGHT.on)) on = true;
  else if (hold === null && v < BRAKE_LIGHT.stopped && !longStopped) on = true;
  else if (longStopped) on = false;
  // حد أدنى لزمن الإضاءة: فرملة قصيرة تعبر العتبتين في
  // <0.3ث كانت تومض رغم الهيستيريسيس (بذرة 7: 5 حلقات،
  // موجات وقوف/انطلاق accel حتى +1.9). لا كسر للانطلاق:
  // الواقف عند أحمر onFor طويل أصلًا فينطفئ فور الأخضر.
  else if (a > (moto ? BRAKE_LIGHT.motoOff : BRAKE_LIGHT.off)
      && onFor >= BRAKE_LIGHT.minOn) on = false;
  onFor = on ? onFor + step : 0;
  const target = on ? 1 : 0;
  const rate = target > level ? BRAKE_LIGHT.rise : BRAKE_LIGHT.fall;
  level = target > level
    ? Math.min(target, level + rate * step)
    : Math.max(target, level - rate * step);
  return { level, on, onFor, stoppedFor, creepOffFor };
}

/**
 * r260 (تامر): تصفير نور الفرملة لحظة إخفاء العربية بالـcull.
 * حلقة المضيف بتلف على النشطين بس، فحالة مولعة بتتجمد وهي
 * مخفية وترجع مرئية بمستوى قديم (مقاس: أول فريم راجع وهي
 * بتتسارع level=0.917، وخطوة parked واحدة بتسيب 0.5 لأن dt
 * مقصوص 0.1). التصفير فوري لأن المخفي لا يُرى، وstoppedFor
 * يتحفظ فلا يرجع وقوف >30ث مولعًا من جديد، والواقف عند إشارة
 * يولع تاني بصعود طبيعي 8/ث عند رجوعه. قاعدة الذيل مصدرها
 * واحد هنا فلا تختلف قيمة الـcull عن حلقة النشطين.
 */
export function parkBrakeLight(state) {
  const prev = state && typeof state === 'object' ? state : {};
  // r276: wasOn يحفظ هيستيريسيس ما قبل الإخفاء لاستئنافها داخل
  // الشريط فقط؛ on نفسه مصفّر فلا نور مجمد يقرأه أحد وهي مخفية.
  // OR مع wasOn السابق يجعل park المتكرر idempotent، وresume
  // يستهلكه مرة واحدة فلا قيامة لحالة قديمة بعد ظهور مطفي.
  return { level: 0, on: false, onFor: 0, creepOffFor: 0,
    wasOn: prev.on === true || prev.wasOn === true,
    stoppedFor: Number.isFinite(prev.stoppedFor) ? Math.max(0, prev.stoppedFor) : 0 };
}
/**
 * r271 (تامر): استئناف نور الفرملة لحظة رجوع العربية من cull.
 * parkBrakeLight (r260) يصفّر عند الإخفاء فلا يرجع نور مجمد، لكن
 * الواقف عند إشارة دايس فرامل كان يرجع مطفيًا ويصعد 8/ث (أول
 * فريم level=0 وإشعاع ذيل نهاري 0.35 بدل 2.4، وكامل بعد 8
 * فريمات عند 60FPS) كأن الدواسة اتداست لحظة ظهوره. الدواسة
 * كانت مداسة طول الإخفاء وحالة العربية مجمدة معها، فالاستئناف
 * الكامل فوري عند hold (سرعة<0.6 كحارس brakeLightStep) أو creep
 * مريّح تحت creepOn، وغير ذلك يبقى مركونًا فلا نور وهمي لمتسارع
 * أو free. onFor=minOn فلا يؤخر حد الإضاءة الأدنى إطفاء creep
 * بعد الرجوع، وstoppedFor محفوظ كpark، وقيم فاسدة لا تولع.
 */
export function resumeBrakeLight(state, hold, accel, speed, type) {
  const parked = parkBrakeLight(state);
  const moto = type === 'motorcycle';
  // r274 (تامر): فرملة قوية أثناء الحركة دواسة مداسة يقينًا مهما
  // كانت حالة القيد: free بسرعة 8 وaccel=-1.5 كان يرجع level=0
  // ويصعد 8/ث (8 فريمات عند 60FPS) كأن الفرملة بدأت لحظة ظهوره،
  // وهو نفس عيب r271 خارج hold/creep. العتبة هي عتبة إضاءة
  // brakeLightStep نفسها بصرامة < (مساواة -0.6/-0.4 لا تولع،
  // اتساقًا مع شريط الهيستيريسيس)، وspeed>=stopped فالواقف free
  // لا يرجع مولعًا كمركون، وhold بقائمة بيضاء فالقيمة الغريبة
  // لا تولع، وfinite صريح فلا -Infinity ولا سلاسل تُكرَه أرقامًا.
  const knownHold = hold === 'hold' || hold === 'creep' || hold === 'free'
    || hold === null || hold === undefined;
  const hardBraking = knownHold && Number.isFinite(accel) && Number.isFinite(speed)
    && speed >= BRAKE_LIGHT.stopped
    && accel < (moto ? BRAKE_LIGHT.motoOn : BRAKE_LIGHT.on);
  // r276 (تامر): شريط الهيستيريسيس نفسه. مولع قبل الإخفاء وراجع
  // creep بـaccel بين creepOn وcreepOff (مقاس 0 و0.20 عند 1م/ث)
  // أو free بين on وoff (مقاس -0.4 عند 8م/ث، موتو -0.2 عند 5)
  // كان يرجع level=0 ويبقى مطفيًا للأبد داخل الشريط لأن step
  // يحفظ الحالة فيه، رغم إن الدواسة ما اتسابتش. wasOn المحفوظ
  // في park يستأنف كاملًا فقط حيث كان step سيحفظ on حرفيًا:
  // creep سرعة[0,1.5) وaccel<=creepOff (المساواة تحفظ)، وfree/null
  // سرعة>=stopped وaccel<=off النوعي (موتو motoOff). خارج الشريط
  // أو فاسد أو مطفي قبل الإخفاء: لا نور مخترع. wasOn يُستهلك في
  // كل رجوع (مولع بلا الحقل، مطفي wasOn=false) فلا يلصق عبر
  // دورات cull، وbrakeLightStep يسقطه أصلًا من ناتجه.
  const wasOn = parked.wasOn === true;
  // r279 (تامر): آخر قطعة في الشريط — free بطيء تحت stopped.
  // كان wasOn راجعًا free بـaccel=-0.4 وسرعة 0.1/0.29 يرجع
  // level=0 ويبقى مطفيًا بعد ثانية، لأن step يحفظ on داخل
  // الشريط ولا يولّعه من الصفر، وpark مسح الذاكرة. الاستعادة
  // هنا بـaccel<=off النوعي كله لا الشريط وحده: wasOn مع فرملة
  // أقوى من on دواسة مؤكدة مرتين فلا ترجع أضعف من -0.4 ثم تصعد
  // 8/ث، وحارس المركون r274 يبقى حيث يهم (wasOff واقف لا يخترع
  // له hardBraking نورًا)، وفوق off لا
  // نور مخترع، وnull البطيء مستبعد لأن step يولّعه بقاعدة
  // الوقوف إلا longStopped فلا نصارع تحريره. قياس أسطول إنتاج
  // 3 بذور×300ث: freeSlow كلها accel موجب (1342 إطارًا) والشريط
  // صفر إطار، فهذا اتساق وحدة وحارس حالة مستقبلية/فاسدة التصنيف
  // لا أثر لعب حي مُدّعى؛ الحكم بعد لعب سيف.
  const restored = wasOn && Number.isFinite(accel) && Number.isFinite(speed)
    && ((hold === 'creep' && speed >= 0 && speed < 1.5
        && accel <= BRAKE_LIGHT.creepOff)
      || ((hold === 'free' || hold === null || hold === undefined)
        && speed >= BRAKE_LIGHT.stopped
        && accel <= (moto ? BRAKE_LIGHT.motoOff : BRAKE_LIGHT.off))
      || (hold === 'free' && speed >= 0 && speed < BRAKE_LIGHT.stopped
        && accel <= (moto ? BRAKE_LIGHT.motoOff : BRAKE_LIGHT.off)));
  const lit = hardBraking || restored
    || (hold === 'hold' && Number.isFinite(speed) && speed >= 0 && speed < 0.6)
    || (hold === 'creep' && Number.isFinite(speed) && speed >= 0 && speed < 1.5
      && Number.isFinite(accel)
      && accel < (moto ? BRAKE_LIGHT.creepMotoOn : BRAKE_LIGHT.creepOn));
  if (!lit) return { ...parked, wasOn: false };
  const { wasOn: _consumed, ...rest } = parked;
  return { ...rest, level: 1, on: true, onFor: BRAKE_LIGHT.minOn };
}
export function brakeTailEmissive(level, dusk) {
  const l = Number.isFinite(level) ? clamp(level, 0, 1) : 0;
  const dk = Number.isFinite(dusk) ? clamp(dusk, 0, 1) : 0;
  return (.35 + .45 * dk) + (2.05 - .45 * dk) * l;
}

/**
 * خطوة محاكاة واحدة لكل العربيات من لقطة واحدة (لا ترتيب يفرق).
 * اللفة قوس دائري بمسافة طريق حقيقية (لا قفزة 4.81م)، وأولوية التقاطع أعلاه.
 */
export function stepTraffic(graph, vehicles, dt, rng = Math.random, obstacles = null, signalState = null) {
  const step = clamp(dt, 0, 0.1);
  const list = (Array.isArray(vehicles) ? vehicles : []).filter(v => v && v.edge);
  const infos = new Map();
  for (const v of list) {
    v.speed = clamp(v.speed, 0, 60);
    v.cruise = clamp(v.cruise, 2, 16);
    v.s = clamp(v.s, 0, v.edge.length);
    if (v.turn && (v.turn.fromEdge !== v.edge || v.turn.toEdge !== v.nextEdge))
      v.turn = null; // المضيف نقل العربية: حالة قوس قديمة لا تُستخدم
    if (!v.turn && (!v.nextEdge || v.nextEdge.from !== v.edge.to))
      v.nextEdge = chooseNextEdge(graph, v.edge, rng);
    infos.set(v, turnInfo(graph, v.edge, v.nextEdge));
  }
  const accels = list.map(v => {
    const info = infos.get(v);
    const lead = leaderGap(graph, list, v, info, signalState);
    const obs = obstacleGap(graph, v, obstacles, info);
    const yld = yieldGap(graph, list, v, signalState);
    // عدّاد جمود الأولوية: يقف منتظرًا فيتراكم، ويتحرك فيتصفّر
    // r187: الوقوف عند الأحمر مش انتظار أولوية — عدّاد كسر الجمود لا
    // يتراكم أثناءه ولا يتسرّب للأخضر فيلغي أولوية الشمال قدام المقابل.
    v.yieldWait = heldBySignal(graph, v, signalState) ? 0
      : Number.isFinite(yld) && v.speed < 0.3
        ? (v.yieldWait || 0) + step
        : Math.max(0, (v.yieldWait || 0) - step * 0.25); // تناقص بطيء: زحف كسر الجمود يكمل
    let gap = lead.gap, leaderSpeed = lead.leaderSpeed;
    if (obs.gap < gap) { gap = obs.gap; leaderSpeed = obs.leaderSpeed; }
    if (yld < gap) { gap = yld; leaderSpeed = 0; } // خط وقوف التقاطع ثابت
    // إشارة التقاطع (تامر): نفس ساعة الطور اللي بترسم العدسات في
    // signals.mjs — أحمر يقف قبل خط الوقوف (12.2م من المركز، قبل
    // الزيبرا)، أصفر يقف لو الوقوف المريح ممكن، أخضر يعدي. بلا
    // signalState (اختبارات/مضيف قديم) السلوك زي ما كان بالضبط.
    if (signalState) {
      const sig = signalGapFor(graph, v, signalState.t, signalState.byKey);
      // توازن IDM عند gap=s0، فمن غير الإزاحة الأنف يقف 1.8-3م قبل
      // الخط ويبان مش واقف عليه؛ الإزاحة تخلي الوقوف على بعد 0.5م.
      const sigGap = Number.isFinite(sig) ? sig + vehicleType(v.type).s0 - 0.5 : sig;
      if (sigGap < gap) { gap = sigGap; leaderSpeed = 0; }
      // حزمة az: لافّ يقف قبل زبرا المخرج أثناء أخضر/وامض المشاة
      const zy = turningZebraYieldGap(graph, v, info, signalState);
      const zyGap = Number.isFinite(zy) ? zy + vehicleType(v.type).s0 - 0.5 : zy;
      if (zyGap < gap) { gap = zyGap; leaderSpeed = 0; }
    }
    // تهدئة لفة: سرعة القوس حسب نصف قطره (يمين 3.4م أضيق من شمال 6.8م)،
    // والاقتراب منها بفرملة مريحة 2.2 م/ث² بدل دخول الصندوق بسرعة الطريق.
    // فرملة تهدئة أقوى من تسارع IDM العادي، وإلا سرعة دخول القوس تفضل
    // أعلى من الهدف بحوالي الخمس طول الاقتراب.
    let cruise = v.cruise;
    if (info && !info.straight) {
      const vTurn = info.uTurn ? 3.2 : info.side > 0 ? 4.2 : 5.6;
      const dist = v.turn ? 0 : Math.max(0, info.entryS - v.s);
      cruise = Math.min(v.cruise, Math.sqrt(vTurn * vTurn + 2 * 2.2 * dist));
    }
    // معاملات النوع: تسارع/فرملة مريحة/فجوة وقوف/زمن تتبّع لكل نوع.
    // تهدئة اللفة بأرضية 4.5 كما كانت قبل الأنواع وإلا دخلت الشاحنة
    // (aMax=1.1) القوس أسرع من بوابة سرعة اللفة؛ وs0/headway لا
    // يضيقان عن السيارة عند التاكسي/الموتوسيكل (قياس بوابة 16: تضييقهما
    // مع cruise أعلى كسر 0/36 إلى 2/36، فأُعيدا وخفّض متوسط cruise)
    const spec = vehicleType(v.type);
    const accelFor = c => idmAcceleration({ speed: v.speed, cruise: c, gap, leaderSpeed,
      aMax: c < v.speed ? Math.max(4.5, Math.min(2 * spec.aMax, 6.4)) : spec.aMax,
      brake: spec.brake, s0: spec.s0, headway: spec.headway });
    // r246 سقف المطب فوق سقف اللفة (الأشد يحكم). أرضية -2.6 لفرملة
    // المطب وحدها: ظهور السقف متأخرًا (spawn/خروج لفة) لا يعمل وقفة
    // خاطفة، وفرملة القائد/الإشارة الأقوى تمر كما هي عبر min.
    const bumpCap = bumpCruiseCap(graph, v);
    v.accel = bumpCap < cruise
      ? Math.min(accelFor(cruise), Math.max(accelFor(bumpCap), -2.6))
      : accelFor(cruise);
    // r263 حالة الدواسة من القيد النهائي بعد سقف المطب؛ نهاية
    // حافة بلا مخرج واقفة للأبد فهي hold وإن غابت عن gap.
    // r266: الاقتراب من النهاية بسرعة زحف كان free (gap=Infinity)
    // فينكسر لاتش hold نفسه قبل الوقوف الفجائي؛ فجوة افتراضية
    // صدام-لنهاية الحافة لحساب الدواسة فقط، IDM لا يراها.
    const holdGap = !v.nextEdge
      ? Math.min(gap, Math.max(0, v.edge.length - v.s - vehicleLength(v) / 2))
      : gap;
    v.brakeHold = !v.nextEdge && v.speed < BRAKE_LIGHT.stopped
      ? 'hold' : brakeHoldState(v.speed, v.accel, holdGap, spec.s0, v.brakeHold);
    return v.accel;
  });
  list.forEach((v, i) => {
    v.speed = clamp(v.speed + accels[i] * step, 0, 60);
    let travel = v.speed * step, guard = 0;
    while (travel > 0 && guard++ < 8) {
      if (v.turn) {
        v.turn.dist += travel; travel = 0;
        if (v.turn.dist < v.turn.arcLength) {
          v.s = v.turn.entryS + (v.edge.length - v.turn.entryS)
            * (v.turn.dist / v.turn.arcLength);
        } else {
          travel = v.turn.dist - v.turn.arcLength;
          v.prevEdge = v.edge; v.edge = v.turn.toEdge; v.s = v.turn.exitS; v.prevTurnExitS151 = v.turn.exitS; /* lensFix151 exitS للمضيف حتى لا يحسبه تقدمًا في حد الفرملة */
          v.turn = null; v.nextEdge = chooseNextEdge(graph, v.edge, rng);
        }
        continue;
      }
      const info = turnInfo(graph, v.edge, v.nextEdge);
      if (info && !info.straight && v.s + travel >= info.entryS) {
        travel = Math.max(0, v.s + travel - info.entryS);
        v.turn = { ...info, fromEdge: v.edge, toEdge: v.nextEdge, dist: 0 };
        v.s = info.entryS;
        continue;
      }
      if (v.s + travel < v.edge.length) { v.s += travel; travel = 0; break; }
      travel = v.s + travel - v.edge.length;
      if (!v.nextEdge) { v.s = v.edge.length; v.speed = 0; break; }
      v.prevEdge = v.edge; v.edge = v.nextEdge; v.s = 0; v.prevTurnExitS151 = 0; /* lensFix151 عبور مستقيم لا يورّث exitS لفة قديمة */
      v.nextEdge = chooseNextEdge(graph, v.edge, rng);
    }
    if (!v.turn && v.s > v.edge.length) v.s = v.edge.length;
  });
  return list;
}
