// تحضير مود الموتوسيكل «وردية بحر النور» — منطق نقي بلا DOM/THREE.
// صدق الحالة: سواقة الموتوسيكل نفسها مش قابلة للعب لسه (لا جسم موتوسيكل
// ولا فيزياء ميلان/توازن في اللعبة). اللي بيتلعب فعلًا مرحلتان بالتاكسي:
// (1) معاينة مسار توصيل سريع: نقطة الاستلام ثم نقطة التسليم بوقوف ثابت،
// (2) بعد المعاينة يفتح «تدريب وردية» بالتاكسي نفسه: استلام بزمن مناولة،
// ثم توصيل داخل ميزانية زمن وحالة طرد تتأذى من الفرملة العنيفة (القابل
// للكسر أكتر)، وتسليم بزمن مناولة. التدريب مش سواقة موتوسيكل والواجهة
// تقول كده؛ والبدل أول إتمام بس في كل مرحلة فلا زراعة فلوس. لما يتبني
// الموتوسيكل نفسه، المسارات والحالة المحفوظة دي هي نقطة البداية.
// النقاط على شبكة الطرق الفعلية (نفس onRoadNetwork في modes-story):
// رصيف طريق حقيقي وبعيدة عن التقاطعات، فلا نقطة في قلب تقاطع أو مبنى.
import { onRoadNetwork, PREP_RADIUS, PREP_STOP_SPEED, SURVEY_DWELL_SEC,
  BUS_LINES, TRUCK_LOADS, sanitizePrep, prepTarget, prepDoneCounts }
  from './modes-story.mjs';

const num = (v, d = 0, lo = -Infinity, hi = Infinity) => {
  const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? +v : NaN);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

export const MOTORCYCLE_MODE = {
  id: 'motorcycle', icon: '🏍️', name: 'موتوسيكل', status: 'prep',
  blurb: 'معاينة مسارات التوصيل السريع وتدريب ورديتها بالتاكسي قابلة للعب دلوقتي، وسواقة الموتوسيكل نفسها مش قابلة للعب لسه.',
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
const cleanCounts = raw => {
  const out = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw))
    for (const r of MOTORCYCLE_ROUTES) {
      const n = Math.floor(num(raw[r.id], 0, 0, 999));
      if (n > 0) out[r.id] = n;
    }
  return out;
};
// تدريب محفوظ بلا معاينة سابقة لنفس المسار = حفظ فاسد، يترفض.
const cleanMotoTrain = (raw, done) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const route = motorcycleRouteById(raw.id);
  if (!route || !(done[route.id] >= 1)) return null;
  return { id: route.id,
    idx: raw.idx === 1 ? 1 : 0,
    dwell: num(raw.dwell, 0, 0, 120),
    condition: num(raw.condition, 100, 40, 100),
    harsh: Math.floor(num(raw.harsh, 0, 0, 999)),
    harshAt: num(raw.harshAt, -9, -9, 1e6),
    elapsed: num(raw.elapsed, 0, 0, 1e6) };
};

export function sanitizeMotorcyclePrep(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const route = motorcycleRouteById(src.routeId);
  const done = cleanCounts(src.done);
  return {
    // 'none' = معاينة واقفة مؤقتًا بدوسة اللاعب: التقدم محفوظ ودوسة
    // نفس المسار تستأنفها من نفس المرحلة.
    active: src.active === 'none' && route ? 'none' : route ? 'motorcycle' : null,
    routeId: route ? route.id : null,
    stage: route ? (src.stage === 'dropoff' ? 'dropoff' : 'pickup') : null,
    done,
    earned: Math.floor(num(src.earned, 0, 0, 1e9)),
    dwell: num(src.dwell, 0, 0, SURVEY_DWELL_SEC),
    train: cleanMotoTrain(src.train, done),
    trainDone: cleanCounts(src.trainDone),
    trainEarned: Math.floor(num(src.trainEarned, 0, 0, 1e9)),
  };
}

export function chooseMotorcycleRoute(state, routeId) {
  const route = motorcycleRouteById(routeId);
  if (!route) return null;
  const s = sanitizeMotorcyclePrep(state);
  if (s.routeId === route.id && s.active === 'motorcycle' && !s.train)
    return { ...s, active: 'none' };
  return { ...s, active: 'motorcycle', routeId: route.id,
    stage: s.routeId === route.id ? s.stage : 'pickup' };
}

/* ================= تدريب الوردية (مرحلة تانية بعد المعاينة) =================
   بالتاكسي نفسه وبإعلان صريح: مناولة استلام/تسليم بزمن، توصيل داخل
   ميزانية زمن (مسافة الشوارع ÷ 8م/ث + المناولة)، وحالة طرد تتأذى من
   الفرملة العنيفة بعد الاستلام. يفتح بس لمسار عاينته فعلًا مرة، وبدله
   أول إتمام بس: نص الأجر المخطط × الحالة، والتأخر عن الميزانية يخصم
   30% منه. لا جسم موتوسيكل ولا سواقته هنا. */
export const motorcycleDwellSec = (route, stage) =>
  Math.round((stage === 'pickup' ? 2.5 + route.kg * 0.2 : 2 + route.kg * 0.15) * 10) / 10;
export const motorcycleTrainBudgetSec = route => Math.round(
  motorcycleRouteMeters(route) / 8
  + motorcycleDwellSec(route, 'pickup') + motorcycleDwellSec(route, 'dropoff'));
export const motorcycleTrainingUnlocked = (state, routeId) =>
  !!sanitizeMotorcyclePrep(state).done[routeId] && !!motorcycleRouteById(routeId);
export function startMotorcycleTraining(state, routeId) {
  if (!motorcycleTrainingUnlocked(state, routeId)) return null;
  return { ...sanitizeMotorcyclePrep(state),
    train: { id: routeId, idx: 0, dwell: 0, condition: 100, harsh: 0, harshAt: -9, elapsed: 0 } };
}
export const cancelMotorcycleTraining = state =>
  ({ ...sanitizeMotorcyclePrep(state), train: null });
export const motorcycleTrainDoneCount = state =>
  Object.keys(sanitizeMotorcyclePrep(state).trainDone).length;

function motorcycleTrainingTarget(s) {
  const tr = s.train;
  if (!tr) return null;
  const route = motorcycleRouteById(tr.id), pickup = tr.idx === 0;
  const p = pickup ? route.fromPoint : route.toPoint;
  const budget = motorcycleTrainBudgetSec(route);
  return { kind: 'motorcycle', training: true, id: route.id, x: p.x, z: p.z,
    index: tr.idx, total: 2,
    label: `تدريب وردية موتوسيكل ${route.name}: ${pickup ? 'استلام' : 'تسليم'}`,
    objective: pickup
      ? `🎓 تدريب وردية موتوسيكل بالتاكسي (مش سواقة موتوسيكل): اقف عند استلام ${route.name} «${route.from}» واثبت ${motorcycleDwellSec(route, 'pickup')}ث للمناولة — ميزانية التوصيل ${budget}ث`
      : `🎓 تدريب وردية موتوسيكل بالتاكسي: وصّل ${route.name} لـ«${route.to}» بهدوء (حالة الطرد ${Math.round(tr.condition)}%، ${Math.round(tr.elapsed)}/${budget}ث) واثبت ${motorcycleDwellSec(route, 'dropoff')}ث للتسليم` };
}

// خطوة تدريب واحدة: المضيف يمرر الموضع/السرعة/dt وحدث فرملة عنيفة.
// الوقوف المنضبط: قرب + ثبات + خط نظر مفتوح طول زمن المناولة، وأي
// حركة/ابتعاد/حاجز يصفّر عداد الوقوف. الإتمام أول مرة بس له بدل.
export function stepMotorcycleTraining(state, pos, speed, dt, { clear = true, harsh = false } = {}) {
  const s = sanitizeMotorcyclePrep(state);
  const none = { state: s, event: '', completed: false, rewardEgp: 0,
    target: motorcycleTarget(s), message: '', dwellPct: 0 };
  if (!s.train) return none;
  const route = motorcycleRouteById(s.train.id);
  const tr = { ...s.train, elapsed: s.train.elapsed + num(dt, 0, 0, 5) };
  const t = motorcycleTrainingTarget({ ...s, train: tr });
  const dx = num(pos?.x, NaN) - t.x, dz = num(pos?.z, NaN) - t.z;
  const near = Number.isFinite(dx) && Math.hypot(dx, dz) <= PREP_RADIUS;
  const stopped = Math.abs(num(speed, Infinity)) < PREP_STOP_SPEED;
  if (harsh && tr.idx === 1 && !stopped && tr.elapsed - tr.harshAt >= 1.5) { // الطرد معاك: الفرملة العنيفة تأذيه، مرة كل 1.5ث لا كل فريم
    tr.harsh++; tr.harshAt = tr.elapsed;
    tr.condition = Math.max(40, tr.condition - (route.fragile ? 10 : 3));
    const next = { ...s, train: tr };
    return { state: next, event: 'harsh', completed: false, rewardEgp: 0,
      target: motorcycleTarget(next), dwellPct: 0,
      message: `⚠️ فرملة عنيفة! حالة طرد ${route.name} بقت ${Math.round(tr.condition)}%${route.fragile ? ' (قابل للكسر)' : ''} — سوّق بهدوء` };
  }
  if (!near || !stopped || !clear) {
    if (tr.dwell > 0) tr.dwell = 0;
    return { ...none, state: { ...s, train: tr }, target: t };
  }
  const stage = tr.idx === 0 ? 'pickup' : 'dropoff';
  const need = motorcycleDwellSec(route, stage);
  tr.dwell += num(dt, 0, 0, 5);
  if (tr.dwell < need)
    return { ...none, state: { ...s, train: tr }, target: t,
      dwellPct: Math.min(99, Math.round(tr.dwell / need * 100)) };
  if (stage === 'pickup') {
    tr.idx = 1; tr.dwell = 0;
    const next = { ...s, train: tr };
    return { state: next, event: 'loaded', completed: false, rewardEgp: 0,
      target: motorcycleTarget(next), dwellPct: 100,
      message: `🎓 استلمت طرد ${route.name} (${route.kg}كجم) عند «${route.from}» — وصّله لـ«${route.to}» في ${motorcycleTrainBudgetSec(route)}ث وبهدوء، الفرملة العنيفة تأذي حالته` };
  }
  const budget = motorcycleTrainBudgetSec(route);
  const onTime = tr.elapsed <= budget;
  const first = !s.trainDone[route.id];
  const rewardEgp = first
    ? Math.round(route.payEgp * 0.5 * tr.condition / 100 * (onTime ? 1 : 0.7)) : 0;
  const next = { ...s, train: null,
    trainDone: { ...s.trainDone, [route.id]: (s.trainDone[route.id] || 0) + 1 },
    trainEarned: s.trainEarned + rewardEgp };
  return { state: next, event: 'complete', completed: true, rewardEgp,
    target: motorcycleTarget(next), dwellPct: 100,
    message: `🎓 خلصت تدريب وردية موتوسيكل ${route.name} بالتاكسي ✅ حالة الطرد ${Math.round(tr.condition)}% في ${Math.round(tr.elapsed)}ث (ميزانية ${budget}ث — ${onTime ? 'في المعاد ⏰' : 'متأخر، البدل مخصوم 30%'})${rewardEgp ? ` بدل تدريب ${rewardEgp}ج` : ' (تدريب مكرر، بلا بدل تاني)'} — سواقة الموتوسيكل نفسها لسه بتتبني.` };
}

export function motorcycleTarget(state) {
  const s = sanitizeMotorcyclePrep(state);
  const train = motorcycleTrainingTarget(s);
  if (train) return train; // التدريب الجاري هو الهدف، المعاينة تستنى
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
  if (t?.training) return `🎯 ${t.objective} — خلصت ${motorcycleTrainDoneCount(s)} تدريب وردية موتوسيكل لحد دلوقتي.`;
  if (t) return `🎯 هدف التحضير: ${t.objective.replace(/^🏍️ /, '')} — عاينت ${motorcycleDoneCount(s)} مسار موتوسيكل لحد دلوقتي.`;
  if (s.active === 'none') {
    const route = motorcycleRouteById(s.routeId);
    return `⏸️ معاينة مسار ${route.name} واقفة مؤقتًا عند ${s.stage === 'dropoff' ? 'التسليم' : 'الاستلام'} وتقدمها محفوظ — دوس نفس المسار تاني للاستئناف، أو كمّل مشاويرك عادي.`;
  }
  // اكتمال صادق زي الأتوبيس/النقل: عاينت الكل فلا «اختار تاني» وهمي.
  if (motorcycleDoneCount(s) >= MOTORCYCLE_ROUTES.length) {
    const trainsLeft = MOTORCYCLE_ROUTES.length - motorcycleTrainDoneCount(s);
    return trainsLeft > 0
      ? `🎯 عاينت كل مسارات الموتوسيكل (${MOTORCYCLE_ROUTES.length}/${MOTORCYCLE_ROUTES.length}) ✅ فاضل ${trainsLeft} تدريب وردية بالتاكسي من أزرار التدريب — سواقة الموتوسيكل نفسها لسه بتتبني.`
      : `🎯 خلصت كل معاينات وتدريبات الموتوسيكل بالتاكسي (${MOTORCYCLE_ROUTES.length}/${MOTORCYCLE_ROUTES.length} معاينة و${MOTORCYCLE_ROUTES.length}/${MOTORCYCLE_ROUTES.length} تدريب) ✅ سواقته نفسها لسه بتتبني — كمّل مشاوير التاكسي والدليفري وحكاية الوردية، وإعادة أي تدريب بلا بدل تاني.`;
  }
  return motorcycleDoneCount(s)
    ? `🎯 عاينت ${motorcycleDoneCount(s)} مسار موتوسيكل ✅ اختار مسارًا تاني أو درّب وردية مسار عاينته عشان تكمل تحضيرك — سواقة الموتوسيكل نفسها لسه بتتبني.`
    : '🎯 اختار مسار توصيل سريع وعاين استلامه وتسليمه بالتاكسي — دي أول خطوة تحضير للموتوسيكل.';
}

// حالة حية واحدة للموبايل/الاستراحة: تدريب جارٍ بأرقامه (حالة طرد/زمن/
// ميزانية)، وبدلات المعاينة والتدريب اللي كسبتها فعلًا.
export function motorcycleStatusText(state) {
  const s = sanitizeMotorcyclePrep(state);
  const earned = `بدلات معاينة موتوسيكل ${s.earned}ج • بدلات تدريب موتوسيكل ${s.trainEarned}ج`;
  const tr = s.train;
  if (!tr) return `🏍️ ${earned}`;
  const route = motorcycleRouteById(tr.id);
  return `🎓 تدريب موتوسيكل ${route.name} بالتاكسي: ${tr.idx === 0 ? 'لسه عند الاستلام' : `حالة الطرد ${Math.round(tr.condition)}%${tr.harsh ? ` بعد ${tr.harsh} فرملة عنيفة` : ''}`} • ${Math.round(tr.elapsed)}ث من ميزانية ${motorcycleTrainBudgetSec(route)}ث — ${earned}`;
}

// تسجيل وقوف عند الهدف: قرب + وقوف فعلي + خط نظر مفتوح + ثبات زمني
// (المضيف يمرر dt)، وأي حركة/ابتعاد/حاجز يصفّر عداد الوقوف. الإتمام
// أول مرة بس له بدل؛ الإعادة تقدم بلا فلوس فلا زراعة.
export function checkMotorcycleArrival(state, pos, speed, { clear = true, dt } = {}) {
  const s = sanitizeMotorcyclePrep(state);
  const t = motorcycleTarget(s);
  const none = { state: s, advanced: false, completed: false,
    rewardEgp: 0, target: t, message: '', dwellPct: 0 };
  if (!t || t.training) return none; // أثناء التدريب الوقوف للتدريب بس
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
  { key: 'trainDone', label: 'تدريبات وردية موتوسيكل خلصتها', target: 1 },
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

/* ================= خطوة جاية واحدة لكل المودات =================
   الواجهة كانت تعرض ثلاث فقرات تحضير وثلاثة أهداف منفصلة، فاللاعب لا
   يعرف يبدأ منين ولا إيه الجاري فعلًا. هنا حكم واحد نقي بنفس أولوية
   الهدف في اللعبة: تدريب جارٍ، فمعاينة جارية، فمعاينة واقفة تستأنف،
   فتدريب مفتوح لسه ما اتعملش، فأول معاينة. ومعه عدّ المعاينات
   والتدريبات من الحالات المحفوظة نفسها — لا رقم واجهة منفصل يكذب. */
export function modesNextStepText(prepRaw, motoRaw) {
  const prep = sanitizePrep(prepRaw), moto = sanitizeMotorcyclePrep(motoRaw);
  const done = prepDoneCounts(prep);
  // شاشة صغيرة: ثلاث سطور قصيرة بدل فقرة ~290 حرفًا — فعل، فعدّ، فصدق
  // الحالة. الواجهة تعرضها بـwhite-space:pre-line فتتقرأ بلمحة قبل الأزرار.
  const counts = `معاينات 🚌 ${done.busLinesDone}/${BUS_LINES.length} • 🚚 ${done.truckLoadsDone}/${TRUCK_LOADS.length} • 🏍️ ${motorcycleDoneCount(moto)}/${MOTORCYCLE_ROUTES.length} — تدريبات 🚌 ${done.busTrainDone}/${BUS_LINES.length} • 🚚 ${done.truckTrainDone}/${TRUCK_LOADS.length} • 🏍️ ${motorcycleTrainDoneCount(moto)}/${MOTORCYCLE_ROUTES.length}`
    + '\nسواقة الأتوبيس والنقل والموتوسيكل نفسها لسه بتتبني — الشغال معاينة/تدريب بالتاكسي بس.';
  const trainName = () => prep.train
    ? (prep.train.kind === 'bus'
      ? BUS_LINES.find(l => l.id === prep.train.id)?.name
      : `نقل ${TRUCK_LOADS.find(l => l.id === prep.train.id)?.name}`)
    : `موتوسيكل ${MOTORCYCLE_ROUTES.find(r => r.id === moto.train.id)?.name}`;
  const target = prepTarget(prep) || motorcycleTarget(moto);
  const trainable = BUS_LINES.find(l => prep.busDone[l.id] && !prep.busTrainDone[l.id])
    || TRUCK_LOADS.find(l => prep.truckDone[l.id] && !prep.truckTrainDone[l.id])
    || MOTORCYCLE_ROUTES.find(r => moto.done[r.id] && !moto.trainDone[r.id]);
  const action = (prep.train || moto.train)
    ? `👉 خطوتك الجاية: كمّل تدريب وردية ${trainName()} الجاري بالتاكسي، أو الغيه من زر تدريبه.`
    : target
    ? `👉 خطوتك الجاية: ${target.objective} — اثبت عند النقطة لحد ما تتسجل (نفس الزر يوقفها مؤقتًا).`
    : (prep.active === 'none' || moto.active === 'none')
    ? '👉 خطوتك الجاية: معاينتك واقفة مؤقتًا وتقدمها محفوظ — دوس نفس زرها للاستئناف، أو اختار غيرها.'
    : trainable
    ? `👉 خطوتك الجاية: درّب وردية «${trainable.name}» بالتاكسي من زر تدريبها تحت، أو عاين جديدًا.`
    // الكل اتعاين واتدرّب: إتمام معلن، لا «اختار اللي ما عاينتوش» الكاذب.
    : done.busLinesDone >= BUS_LINES.length
      && done.truckLoadsDone >= TRUCK_LOADS.length
      && motorcycleDoneCount(moto) >= MOTORCYCLE_ROUTES.length
      && done.busTrainDone >= BUS_LINES.length
      && done.truckTrainDone >= TRUCK_LOADS.length
      && motorcycleTrainDoneCount(moto) >= MOTORCYCLE_ROUTES.length
    ? '👉 خلصت كل معاينات وتدريبات المودات الثلاثة بالتاكسي ✅ كمّل مشاوير التاكسي والدليفري وحكاية الوردية — إعادة أي تدريب بلا بدل تاني.'
    : (done.total || motorcycleDoneCount(moto))
    ? '👉 خطوتك الجاية: اختار خطًا/حمولة/مسارًا لسه ما عاينتوش تحت وعاينه بالتاكسي نقطة نقطة.'
    : '👉 خطوتك الجاية: اختار أي زر معاينة (أتوبيس/نقل/موتوسيكل) وعاينه بالتاكسي — بعدها يفتح تدريبه.';
  return `${action}\n${counts}`;
}
