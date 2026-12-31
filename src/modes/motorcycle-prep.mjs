// تحضير مود الموتوسيكل «وردية بحر النور» — منطق نقي بلا DOM/THREE.
// صدق الحالة: سواقة الموتوسيكل نفسها مش قابلة للعب لسه (لا جسم موتوسيكل
// ولا فيزياء ميلان/توازن في اللعبة). اللي الشريحة دي بتجهزه فعلًا هو
// معاينة مسارات توصيل سريع بالتاكسي: تستلم نقطة الاستلام ثم نقطة التسليم
// بوقوف ثابت، والبدل أول إتمام بس فلا زراعة فلوس. لما يتبني الموتوسيكل
// نفسه، المسارات والحالة المحفوظة دي هي نقطة البداية، والواجهة لازم
// تقول «تحضير — مش قابل للعب لسه» لحد ما السواقة تشتغل وتتقاس.
// النقاط على شبكة الطرق الفعلية (نفس onRoadNetwork في modes-story):
// رصيف طريق حقيقي وبعيدة عن التقاطعات، فلا نقطة في قلب تقاطع أو مبنى.
import { onRoadNetwork, PREP_RADIUS, PREP_STOP_SPEED, SURVEY_DWELL_SEC }
  from './modes-story.mjs';

const num = (v, d = 0, lo = -Infinity, hi = Infinity) => {
  const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? +v : NaN);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

export const MOTORCYCLE_MODE = {
  id: 'motorcycle', icon: '🏍️', name: 'موتوسيكل', status: 'prep',
  blurb: 'معاينة مسارات التوصيل السريع بالتاكسي قابلة للعب دلوقتي، وسواقة الموتوسيكل نفسها مش قابلة للعب لسه.',
};

// مسارات توصيل سريع: طرد خفيف/قابل للكسر ونافذة زمن مخططة، ونقطتا
// استلام/تسليم على أرصفة طرق فعلية تعاينهما بالتاكسي قبل بناء الموتوسيكل.
export const MOTORCYCLE_ROUTES = [
  { id: 'docs-corniche', name: 'مستندات الكورنيش', kg: 2, fragile: false,
    from: 'مكتب الكورنيش الغربي', to: 'إدارة الفنار', payEgp: 140, windowMin: 9,
    fromPoint: { x: -99, z: -112.2 }, toPoint: { x: 81, z: -112.2 } },
  { id: 'medicine-market', name: 'دواء السوق', kg: 1, fragile: true,
    from: 'صيدلية السوق القديم', to: 'الحي السكني', payEgp: 180, windowMin: 10,
    fromPoint: { x: -39, z: 67.8 }, toPoint: { x: 67.8, z: -21 } },
  { id: 'spare-parts', name: 'قطع غيار', kg: 6, fragile: false,
    from: 'ورشة الطريق الغربي', to: 'النادي', payEgp: 240, windowMin: 14,
    fromPoint: { x: -127.8, z: 21 }, toPoint: { x: 127.8, z: 39 } },
  { id: 'food-box', name: 'علبة أكل ساخنة', kg: 3, fragile: true,
    from: 'مطعم المستشفى', to: 'عمارة الحي الأوسط', payEgp: 160, windowMin: 8,
    fromPoint: { x: 99, z: -127.8 }, toPoint: { x: -21, z: -52.2 } },
];

export const motorcycleRouteById = id =>
  MOTORCYCLE_ROUTES.find(r => r.id === id) || null;
export const motorcycleRouteMeters = route =>
  route?.fromPoint && route?.toPoint ? manhattan(route.fromPoint, route.toPoint) : 0;
// بدل معاينة أول إتمام بس: ربع الأجر المخطط (بتعاين المسار بالتاكسي،
// مش بتوصل الطرد بالموتوسيكل فعلًا).
export const motorcycleSurveyReward = route =>
  Math.round(num(route?.payEgp, 0, 0) * 0.25);

export function validateMotorcycleData(routes = MOTORCYCLE_ROUTES) {
  const errors = [];
  if (MOTORCYCLE_MODE.status !== 'prep' ||
      !/مش قابلة للعب/.test(MOTORCYCLE_MODE.blurb))
    errors.push('مود الموتوسيكل بلا إعلان صريح إنه تحضير مش قابل للعب');
  const ids = new Set();
  for (const route of routes) {
    if (!route.id || ids.has(route.id)) errors.push(`مسار مكرر/فارغ: ${route.id}`);
    ids.add(route.id);
    if (!(route.kg > 0) || route.kg > 15)
      errors.push(`طرد فوق حد الموتوسيكل المخطط 15كجم: ${route.id}`);
    if (!(route.payEgp > 0) || !(route.windowMin > 0) || !route.from || !route.to)
      errors.push(`مسار بلا أجر/نافذة/طرفين: ${route.id}`);
    if (!onRoadNetwork(route.fromPoint) || !onRoadNetwork(route.toPoint))
      errors.push(`نقطة استلام/تسليم بره شبكة الطرق الفعلية: ${route.id}`);
    else if (motorcycleRouteMeters(route) < 150)
      errors.push(`مسار توصيل أقصر من 150م: ${route.id}`);
  }
  return errors;
}

/* ================= حالة المعاينة المحفوظة =================
   مسار واحد نشط، وتقدمه وإتمامه محفوظان. كل دالة ترجع حالة جديدة منقاة،
   فحفظ فاسد/قديم لا يزرع مسارًا مجهولًا ولا تقدمًا وهميًا. */
export function sanitizeMotorcyclePrep(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const route = motorcycleRouteById(src.routeId);
  const done = {};
  if (src.done && typeof src.done === 'object' && !Array.isArray(src.done))
    for (const r of MOTORCYCLE_ROUTES) {
      const n = Math.floor(num(src.done[r.id], 0, 0, 999));
      if (n > 0) done[r.id] = n;
    }
  return {
    // 'none' = معاينة واقفة مؤقتًا بدوسة اللاعب: التقدم محفوظ ودوسة
    // نفس المسار تستأنفها من نفس المرحلة.
    active: src.active === 'none' && route ? 'none' : route ? 'motorcycle' : null,
    routeId: route ? route.id : null,
    stage: route ? (src.stage === 'dropoff' ? 'dropoff' : 'pickup') : null,
    done,
    earned: Math.floor(num(src.earned, 0, 0, 1e9)),
    dwell: num(src.dwell, 0, 0, SURVEY_DWELL_SEC),
  };
}

export function chooseMotorcycleRoute(state, routeId) {
  const route = motorcycleRouteById(routeId);
  if (!route) return null;
  const s = sanitizeMotorcyclePrep(state);
  if (s.routeId === route.id && s.active === 'motorcycle')
    return { ...s, active: 'none' };
  return { ...s, active: 'motorcycle', routeId: route.id,
    stage: s.routeId === route.id ? s.stage : 'pickup' };
}

export function motorcycleTarget(state) {
  const s = sanitizeMotorcyclePrep(state);
  if (s.active !== 'motorcycle') return null;
  const route = motorcycleRouteById(s.routeId);
  const pickup = s.stage === 'pickup';
  const p = pickup ? route.fromPoint : route.toPoint;
  return { kind: 'motorcycle', id: route.id, x: p.x, z: p.z,
    index: pickup ? 0 : 1, total: 2,
    label: `${pickup ? 'استلام' : 'تسليم'} ${route.name}: ${pickup ? route.from : route.to}`,
    objective: pickup
      ? `🏍️ معاينة مسار ${route.name} بالتاكسي (مش سواقة موتوسيكل): اقف عند نقطة الاستلام «${route.from}»`
      : `🏍️ معاينة مسار ${route.name} بالتاكسي: اقف عند نقطة التسليم «${route.to}»` };
}

export const motorcycleDoneCount = state =>
  Object.keys(sanitizeMotorcyclePrep(state).done).length;

export function motorcycleGoalText(state) {
  const s = sanitizeMotorcyclePrep(state);
  const t = motorcycleTarget(s);
  if (t) return `🎯 هدف التحضير: ${t.objective.replace(/^🏍️ /, '')} — عاينت ${motorcycleDoneCount(s)} مسار موتوسيكل لحد دلوقتي.`;
  if (s.active === 'none') {
    const route = motorcycleRouteById(s.routeId);
    return `⏸️ معاينة مسار ${route.name} واقفة مؤقتًا عند ${s.stage === 'dropoff' ? 'التسليم' : 'الاستلام'} وتقدمها محفوظ — دوس نفس المسار تاني للاستئناف، أو كمّل مشاويرك عادي.`;
  }
  return motorcycleDoneCount(s)
    ? `🎯 عاينت ${motorcycleDoneCount(s)} مسار موتوسيكل ✅ اختار مسارًا تاني عشان تكمل تحضيرك — سواقة الموتوسيكل نفسها لسه بتتبني.`
    : '🎯 اختار مسار توصيل سريع وعاين استلامه وتسليمه بالتاكسي — دي أول خطوة تحضير للموتوسيكل.';
}

// تسجيل وقوف عند الهدف: قرب + وقوف فعلي + خط نظر مفتوح + ثبات زمني
// (المضيف يمرر dt)، وأي حركة/ابتعاد/حاجز يصفّر عداد الوقوف. الإتمام
// أول مرة بس له بدل؛ الإعادة تقدم بلا فلوس فلا زراعة.
export function checkMotorcycleArrival(state, pos, speed, { clear = true, dt } = {}) {
  const s = sanitizeMotorcyclePrep(state);
  const t = motorcycleTarget(s);
  const none = { state: s, advanced: false, completed: false,
    rewardEgp: 0, target: t, message: '', dwellPct: 0 };
  if (!t) return none;
  const dx = num(pos?.x, NaN) - t.x, dz = num(pos?.z, NaN) - t.z;
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) return none;
  if (!clear || Math.hypot(dx, dz) > PREP_RADIUS ||
      Math.abs(num(speed, Infinity)) >= PREP_STOP_SPEED)
    return { ...none, state: { ...s, dwell: 0 } };
  if (dt !== undefined) {
    const dwell = Math.min(SURVEY_DWELL_SEC, s.dwell + Math.max(0, num(dt, 0, 0, 1)));
    if (dwell < SURVEY_DWELL_SEC)
      return { ...none, state: { ...s, dwell },
        dwellPct: Math.round(dwell / SURVEY_DWELL_SEC * 100) };
    s.dwell = 0;
  }
  const route = motorcycleRouteById(t.id);
  if (s.stage === 'pickup') {
    const next = { ...s, stage: 'dropoff' };
    return { state: next, advanced: true, completed: false, rewardEgp: 0,
      target: motorcycleTarget(next),
      message: `🏍️ عاينت نقطة استلام ${route.name} عند «${route.from}» — كمّل لنقطة التسليم «${route.to}» (${Math.round(motorcycleRouteMeters(route))}م على الشوارع، نافذة مخططة ${route.windowMin}د)` };
  }
  const first = !s.done[route.id];
  const rewardEgp = first ? motorcycleSurveyReward(route) : 0;
  const next = { ...s, active: null, routeId: null, stage: null,
    done: { ...s.done, [route.id]: (s.done[route.id] || 0) + 1 },
    earned: s.earned + rewardEgp };
  return { state: next, advanced: true, completed: true, rewardEgp,
    target: motorcycleTarget(next),
    message: `🏍️ خلصت معاينة مسار ${route.name} من «${route.from}» لـ«${route.to}» ✅${rewardEgp ? ` بدل معاينة ${rewardEgp}ج` : ' (معاينة مكررة، بلا بدل تاني)'} — سواقة الموتوسيكل نفسها لسه بتتبني.` };
}

// تقدم التحضير من لعب حقيقي. إتمامه لا يفتح سواقة الموتوسيكل — بيقول
// بس إنك جاهز لما تتبني، والواجهة تقول كده صراحة.
const MOTORCYCLE_PREP_TASKS = [
  { key: 'trips', label: 'مشاوير تاكسي/دليفري', target: 25 },
  { key: 'rating', label: 'سمعة', target: 4.5, decimals: 1 },
  { key: 'familyDays', label: 'أيام طلبات بيت مكتملة', target: 3 },
  { key: 'routesDone', label: 'مسارات موتوسيكل عاينتها', target: 2 },
];

export function motorcyclePrepProgress(stats = {}) {
  const items = MOTORCYCLE_PREP_TASKS.map(t => {
    const current = num(stats[t.key], 0, 0);
    return { ...t, current, done: current >= t.target,
      pct: Math.min(100, Math.round(current / t.target * 100)) };
  });
  const firstOpen = items.find(i => !i.done);
  return { items, doneCount: items.filter(i => i.done).length,
    total: items.length,
    pct: Math.round(items.reduce((s, i) => s + i.pct, 0) / items.length),
    ready: items.every(i => i.done),
    nextText: firstOpen
      ? `الخطوة الجاية: ${firstOpen.label} ${firstOpen.decimals ? firstOpen.current.toFixed(1) : Math.floor(firstOpen.current)}/${firstOpen.target}`
      : 'تحضير الموتوسيكل اكتمل ✅ — السواقة نفسها لسه بتتبني' };
}
