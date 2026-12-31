// مودات + قصة «وردية بحر النور» — بيانات ومنطق نقي بلا DOM/THREE.
// صدق الحالة: التاكسي والدليفري قابلان للعب فعلًا في نفس الوردية؛
// الأتوبيس والنقل نفسهما «تحضير» (لا سواقة أتوبيس/نقل لسه)، لكن التحضير
// بقى لعبًا تقدميًا حقيقيًا بالتاكسي على مرحلتين: (1) تعاين خطًا محطة
// محطة أو مسار حمولة من التحميل للتسليم، (2) بعد المعاينة يفتح «تدريب
// وردية» بالتاكسي نفسه: وقوف منضبط بزمن ركوب/نزول وتذاكر وجدول للخط،
// أو زمن تحميل وحالة حمولة تتأذى من الفرملة العنيفة للنقل. التدريب مش
// سواقة أتوبيس/نقل والواجهة تقول كده؛ الاختيار والتقدم والإتمام محفوظة،
// والبدل أول إتمام بس في كل مرحلة فلا زراعة فلوس.
// المحطات ونقاط الحمولات على شبكة الطرق الفعلية: مراكز الطرق من خطة المدينة
// (CITY_SIZE=360, BLOCK=60 في src/city/city.mjs) ونقطة الوقوف على الرصيف
// 7.8م من محور الطريق (نفس إزاحة roadPoint في index) وبعيدة ≥14م عن أي
// تقاطع عرضي، فلا محطة في قلب تقاطع/زيبرا ولا داخل مبنى.

const num = (v, d = 0, lo = -Infinity, hi = Infinity) => {
  const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? +v : NaN);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

export const ROAD_CENTERS = [-180, -120, -60, 0, 60, 120, 180];
export const SIDEWALK_OFFSET = 7.8; // حافة الرصيف: الأسفلت لحد 7م من المحور
export const PREP_RADIUS = 9; // نطاق تسجيل الوقوف عند محطة/نقطة معاينة
export const PREP_STOP_SPEED = 0.35; // نفس عتبة الوقوف لاستلام راكب/طلب
export const SURVEY_DWELL_SEC = 1.2; // وقوف ثابت قبل تسجيل محطة معاينة: لمسة فرامل لحظية لا تسجل

// نقطة على الشبكة الفعلية؟ إحداثي على رصيف طريق (مركز±7.8) والآخر بعيد
// عن كل تقاطع عرضي، وداخل حدود المدينة القابلة للسواقة.
export function onRoadNetwork(p) {
  const x = num(p?.x, NaN), z = num(p?.z, NaN);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (Math.abs(x) > 174 || Math.abs(z) > 174) return false;
  const onSidewalk = v => ROAD_CENTERS.some(rc => Math.abs(Math.abs(v - rc) - SIDEWALK_OFFSET) < 0.01);
  const clearOfCross = v => ROAD_CENTERS.every(rc => Math.abs(v - rc) >= 14);
  return (onSidewalk(x) && clearOfCross(z)) || (onSidewalk(z) && clearOfCross(x));
}

const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

export const MODES = [
  { id: 'taxi', icon: '🚖', name: 'تاكسي', status: 'playable',
    blurb: 'ركاب من الشارع والموبايل، عداد وبقشيش حسب راحة الراكب.' },
  { id: 'delivery', icon: '📦', name: 'دليفري', status: 'playable',
    blurb: 'طلبات من محلات حقيقية في المدينة لوجهات على الرصيف، بالتناوب مع التاكسي.' },
  { id: 'bus', icon: '🚌', name: 'أتوبيس', status: 'prep',
    blurb: 'معاينة الخطوط وتدريب ورديتها بالتاكسي قابلة للعب دلوقتي، وسواقة الأتوبيس نفسها مش قابلة للعب لسه.' },
  { id: 'truck', icon: '🚚', name: 'نقل', status: 'prep',
    blurb: 'معاينة مسارات الحمولات وتدريب ورديتها بالتاكسي قابلة للعب دلوقتي، وسواقة النقل نفسها مش قابلة للعب لسه.' },
];

// خطوط الأتوبيس: محطات مرتبة على أرصفة طرق فعلية، بجهة الرصيف الموافقة
// لاتجاه السير (يمين مصر) حتى يقف التاكسي في حارته جنب المحطة.
export const BUS_LINES = [
  { id: 'corniche', name: 'خط الكورنيش', fareEgp: 8, capacity: 42, headwayMin: 12,
    stops: [ // شرقًا على طريق z=-120، رصيف جنوبي z=-112.2
      { id: 'corniche-west', name: 'الكورنيش الغربي', x: -99, z: -112.2 },
      { id: 'beach-gate', name: 'بوابة الشاطئ', x: -39, z: -112.2 },
      { id: 'corniche-mid', name: 'الكورنيش الأوسط', x: 21, z: -112.2 },
      { id: 'lighthouse', name: 'الفنار', x: 81, z: -112.2 },
      { id: 'corniche-east', name: 'الكورنيش الشرقي', x: 141, z: -112.2 },
    ] },
  { id: 'market-shaabi', name: 'خط السوق والحي الشعبي', fareEgp: 6, capacity: 36, headwayMin: 15,
    stops: [ // شرقًا على z=60 ثم شمالًا على x=60
      { id: 'shaabi-gate', name: 'مدخل الحي الشعبي', x: -99, z: 67.8 },
      { id: 'old-market', name: 'السوق القديم', x: -39, z: 67.8 },
      { id: 'central-market', name: 'السوق المركزي', x: 21, z: 67.8 },
      { id: 'station-square', name: 'ميدان المحطة', x: 67.8, z: 39 },
      { id: 'residential', name: 'الحي السكني', x: 67.8, z: -21 },
    ] },
  { id: 'upscale-loop', name: 'خط الحي الراقي', fareEgp: 10, capacity: 30, headwayMin: 18,
    stops: [ // شمالًا على x=120 ثم غربًا على z=-120
      { id: 'upscale-south', name: 'الراقي الجنوبي', x: 127.8, z: 99 },
      { id: 'club', name: 'النادي', x: 127.8, z: 39 },
      { id: 'upscale-mid', name: 'الراقي الأوسط', x: 127.8, z: -21 },
      { id: 'upscale-north', name: 'الراقي الشمالي', x: 127.8, z: -81 },
      { id: 'hospital', name: 'المستشفى', x: 99, z: -127.8 },
    ] },
];

// حمولات النقل: وزن/حجم/قابلية كسر وأجر مخطط، ونقطتا تحميل/تسليم على
// أرصفة طرق فعلية تعاينهما بالتاكسي قبل ما النقل نفسه يتبني.
export const TRUCK_CAPACITY = { maxKg: 3500, maxM3: 14 };
export const TRUCK_LOADS = [
  { id: 'vegetables', name: 'خضار السوق', kg: 900, m3: 4.5, fragile: false,
    from: 'سوق الجملة', to: 'محلات الخضري', payEgp: 420,
    fromPoint: { x: -127.8, z: 21 }, toPoint: { x: 39, z: 67.8 } },
  { id: 'furniture', name: 'عفش شقة', kg: 1400, m3: 11, fragile: true,
    from: 'ورشة النجارة', to: 'عمارة سكنية', payEgp: 950,
    fromPoint: { x: -39, z: -52.2 }, toPoint: { x: 127.8, z: 39 } },
  { id: 'building', name: 'مواد بناء', kg: 3200, m3: 6, fragile: false,
    from: 'مخزن الأسمنت', to: 'موقع بناء', payEgp: 1100,
    fromPoint: { x: 141, z: 67.8 }, toPoint: { x: -67.8, z: -99 } },
  { id: 'appliances', name: 'أجهزة كهربائية', kg: 1100, m3: 8, fragile: true,
    from: 'مخزن الأجهزة', to: 'محل أدوات منزلية', payEgp: 800,
    fromPoint: { x: 67.8, z: 99 }, toPoint: { x: -21, z: -52.2 } },
  { id: 'drinks', name: 'صناديق مشروبات', kg: 1800, m3: 7.5, fragile: true,
    from: 'مصنع المشروبات', to: 'أكشاك الكورنيش', payEgp: 650,
    fromPoint: { x: -141, z: 127.8 }, toPoint: { x: 21, z: -112.2 } },
];

export const busLineById = id => BUS_LINES.find(l => l.id === id) || null;
export const truckLoadById = id => TRUCK_LOADS.find(l => l.id === id) || null;
export const busRouteMeters = line => Math.round((line?.stops || [])
  .reduce((s, stop, i, a) => i ? s + manhattan(a[i - 1], stop) : s, 0)); // r162 لا 213.60000000000002 في الواجهة
export const truckRouteMeters = load =>
  load?.fromPoint && load?.toPoint ? Math.round(manhattan(load.fromPoint, load.toPoint)) : 0;

// بدل معاينة أول إتمام بس: الخط بدل ثابت، والحمولة ربع أجرها المخطط
// (انت بتعاين المسار بالتاكسي، مش بتنقل الحمولة فعلًا).
export const busSurveyReward = () => 120;
export const truckSurveyReward = load => Math.round(num(load?.payEgp, 0, 0) * 0.25);

// تحقق بيانات المودات: يرجع قائمة أخطاء (فارغة = سليم).
export function validateModesData({ modes = MODES, lines = BUS_LINES, loads = TRUCK_LOADS } = {}) {
  const errors = [];
  const ids = new Set();
  for (const m of modes) {
    if (!m.id || ids.has(m.id)) errors.push(`mode id مكرر/فارغ: ${m.id}`);
    ids.add(m.id);
    if (!['playable', 'prep'].includes(m.status)) errors.push(`حالة مود غير معروفة: ${m.id}`);
    if (m.status === 'prep' && !/مش قابل[ة]? للعب/.test(m.blurb || ''))
      errors.push(`مود تحضير بلا إعلان صريح إنه مش قابل للعب: ${m.id}`);
  }
  const stopIds = new Set();
  for (const line of lines) {
    if (!Array.isArray(line.stops) || line.stops.length < 3)
      errors.push(`خط بمحطات أقل من 3: ${line.id}`);
    if (!(line.fareEgp > 0) || !(line.capacity > 0) || !(line.headwayMin > 0))
      errors.push(`خط بقيم تشغيل غير صالحة: ${line.id}`);
    (line.stops || []).forEach((s, i, a) => {
      if (!s.id || stopIds.has(s.id)) errors.push(`محطة مكررة/فارغة: ${s.id}`);
      stopIds.add(s.id);
      if (!onRoadNetwork(s)) errors.push(`محطة بره شبكة الطرق الفعلية: ${s.id}`);
      if (i && manhattan(a[i - 1], s) < 40)
        errors.push(`محطتان متتاليتان أقرب من 40م: ${a[i - 1].id} ← ${s.id}`);
    });
  }
  const loadIds = new Set();
  for (const load of loads) {
    if (!load.id || loadIds.has(load.id)) errors.push(`حمولة مكررة/فارغة: ${load.id}`);
    loadIds.add(load.id);
    if (!(load.kg > 0) || load.kg > TRUCK_CAPACITY.maxKg)
      errors.push(`حمولة فوق سعة الوزن: ${load.id}`);
    if (!(load.m3 > 0) || load.m3 > TRUCK_CAPACITY.maxM3)
      errors.push(`حمولة فوق سعة الحجم: ${load.id}`);
    if (!(load.payEgp > 0) || !load.from || !load.to)
      errors.push(`حمولة بلا أجر/مسار: ${load.id}`);
    if (!onRoadNetwork(load.fromPoint) || !onRoadNetwork(load.toPoint))
      errors.push(`نقطة تحميل/تسليم بره شبكة الطرق الفعلية: ${load.id}`);
    else if (truckRouteMeters(load) < 120)
      errors.push(`مسار حمولة أقصر من 120م: ${load.id}`);
  }
  return errors;
}

/* ================= حالة المعاينة المحفوظة =================
   اختيار واحد نشط (خط أو حمولة) وتقدم الآخر محفوظ كما هو. كل دالة ترجع
   حالة جديدة منقاة، فحفظ فاسد/قديم لا يزرع خطًا مجهولًا ولا تقدمًا وهميًا. */
const cleanDone = (raw, known) => {
  const out = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw))
    for (const id of known) {
      const n = Math.floor(num(raw[id], 0, 0, 999));
      if (n > 0) out[id] = n;
    }
  return out;
};

export function sanitizePrep(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const line = busLineById(src.busLineId);
  const load = truckLoadById(src.truckLoadId);
  return {
    // 'none' = معاينة مختارة واقفة مؤقتًا بدوسة اللاعب: التقدم محفوظ
    // والهدف يرجع للانتظار/المشاوير، ودوسة نفس الزر تستأنفها.
    active: src.active === 'none' && (line || load) ? 'none'
      : src.active === 'truck' && load ? 'truck'
      : src.active === 'bus' && line ? 'bus'
      : line ? 'bus' : load ? 'truck' : null,
    busLineId: line ? line.id : null,
    busStopIdx: line
      ? Math.min(line.stops.length - 1, Math.floor(num(src.busStopIdx, 0, 0, 99))) : 0,
    busDone: cleanDone(src.busDone, BUS_LINES.map(l => l.id)),
    truckLoadId: load ? load.id : null,
    truckStage: load ? (src.truckStage === 'dropoff' ? 'dropoff' : 'pickup') : null,
    truckDone: cleanDone(src.truckDone, TRUCK_LOADS.map(l => l.id)),
    prepEarned: Math.floor(num(src.prepEarned, 0, 0, 1e9)),
    train: cleanTrain(src.train, src),
    busTrainDone: cleanDone(src.busTrainDone, BUS_LINES.map(l => l.id)),
    truckTrainDone: cleanDone(src.truckTrainDone, TRUCK_LOADS.map(l => l.id)),
    trainEarned: Math.floor(num(src.trainEarned, 0, 0, 1e9)),
    surveyDwell: num(src.surveyDwell, 0, 0, SURVEY_DWELL_SEC),
  };
}

/* ================= تدريب الوردية (مرحلة تانية بعد المعاينة) =================
   بالتاكسي نفسه وبإعلان صريح: انضباط وقوف وركوب/تذاكر/جدول للخط، وزمن
   تحميل وحالة حمولة للنقل. يفتح بس لخط/حمولة عاينتها فعلًا مرة، وبدله
   أول إتمام بس. لا جسم أتوبيس/نقل ولا سواقتهما هنا — دي خطوة تجهيز
   قابلة للعب والقياس قبل ما تتبني المركبة نفسها. */
const cleanTrain = (raw, src) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const kind = raw.kind === 'bus' || raw.kind === 'truck' ? raw.kind : null;
  const item = kind === 'bus' ? busLineById(raw.id)
    : kind === 'truck' ? truckLoadById(raw.id) : null;
  if (!item) return null;
  // تدريب محفوظ بلا معاينة سابقة لنفس الخط/الحمولة = حفظ فاسد، يترفض.
  const doneMap = kind === 'bus' ? src.busDone : src.truckDone;
  if (!(doneMap && num(doneMap[item.id], 0, 0) >= 1)) return null;
  const maxIdx = kind === 'bus' ? item.stops.length - 1 : 1;
  return { kind, id: item.id,
    idx: Math.min(maxIdx, Math.floor(num(raw.idx, 0, 0, 99))),
    dwell: num(raw.dwell, 0, 0, 120),
    aboard: kind === 'bus' ? Math.min(item.capacity, Math.floor(num(raw.aboard, 0, 0, 999))) : 0,
    collected: Math.floor(num(raw.collected, 0, 0, 1e6)),
    condition: kind === 'truck' ? num(raw.condition, 100, 40, 100) : 100,
    harsh: Math.floor(num(raw.harsh, 0, 0, 999)),
    harshAt: num(raw.harshAt, -9, -9, 1e6), // حفظ قديم بلا harshAt: أول فرملة عنيفة تتحسب
    elapsed: num(raw.elapsed, 0, 0, 1e6) };
};

export const trainingUnlocked = (state, kind, id) => {
  const s = sanitizePrep(state);
  return kind === 'bus' ? !!s.busDone[id] && !!busLineById(id)
    : kind === 'truck' ? !!s.truckDone[id] && !!truckLoadById(id) : false;
};

export function startTraining(state, kind, id) {
  if (!trainingUnlocked(state, kind, id)) return null;
  const s = sanitizePrep(state);
  return { ...s, train: { kind, id, idx: 0, dwell: 0, aboard: 0,
    collected: 0, condition: 100, harsh: 0, harshAt: -9, elapsed: 0 } };
}
export const cancelTraining = state => ({ ...sanitizePrep(state), train: null });

// ركوب/نزول حتمي لكل محطة (نفس الخط = نفس الأرقام، لا سحوبات عشوائية
// تكسر إعادة اللعب/الاختبار): نزول لا يتجاوز اللي راكبين، وآخر محطة
// الكل ينزل ولا ركوب بعدها، والسعة سقف صلب.
const stopHash = (lineId, idx) => {
  let h = idx * 7 + 3;
  for (const c of lineId) h = (h * 31 + c.charCodeAt(0)) % 997;
  return h;
};
export function busStopExchange(line, idx, aboard) {
  const last = idx >= line.stops.length - 1;
  const alight = last ? aboard : Math.min(aboard, stopHash(line.id, idx) % 5);
  const want = last ? 0 : 3 + (stopHash(line.id, idx + 11) % 8);
  const board = Math.min(want, Math.max(0, line.capacity - (aboard - alight)));
  return { alight, board, leftBehind: want - board,
    dwellSec: Math.round((3 + (alight + board) * 0.4) * 10) / 10 };
}
export const truckDwellSec = (load, stage) =>
  Math.round((stage === 'pickup' ? 4 + load.kg / 500 : 3 + load.kg / 700) * 10) / 10;
// ميزانية جدول التدريب: سرعة متوسطة 8م/ث على الشوارع + أزمنة الوقوف.
export const busTrainBudgetSec = line => Math.round(busRouteMeters(line) / 8
  + line.stops.reduce((sum, _s, i) => sum + busStopExchange(line, i, line.capacity / 2).dwellSec, 0));

function trainingTarget(s) {
  const tr = s.train;
  if (!tr) return null;
  if (tr.kind === 'bus') {
    const line = busLineById(tr.id), stop = line.stops[tr.idx];
    const ex = busStopExchange(line, tr.idx, tr.aboard);
    return { kind: 'bus', training: true, id: line.id, x: stop.x, z: stop.z,
      index: tr.idx, total: line.stops.length,
      label: `تدريب وردية ${line.name}: محطة ${stop.name} (${tr.idx + 1}/${line.stops.length})`,
      objective: `🎓 تدريب وردية ${line.name} بالتاكسي (مش سواقة أتوبيس): اقف عند «${stop.name}» (${tr.idx + 1}/${line.stops.length}) واثبت ${ex.dwellSec}ث للركوب/النزول — راكب معاك ${tr.aboard}/${line.capacity}` };
  }
  const load = truckLoadById(tr.id), pickup = tr.idx === 0;
  const p = pickup ? load.fromPoint : load.toPoint;
  return { kind: 'truck', training: true, id: load.id, x: p.x, z: p.z,
    index: tr.idx, total: 2,
    label: `تدريب وردية نقل ${load.name}: ${pickup ? 'تحميل' : 'تسليم'}`,
    objective: pickup
      ? `🎓 تدريب وردية نقل بالتاكسي (مش سواقة نقل): اقف عند تحميل ${load.name} «${load.from}» واثبت ${truckDwellSec(load, 'pickup')}ث للتحميل`
      : `🎓 تدريب وردية نقل بالتاكسي: وصّل ${load.name} لـ«${load.to}» بهدوء (حالة الحمولة ${Math.round(tr.condition)}%) واثبت ${truckDwellSec(load, 'dropoff')}ث للتفريغ` };
}

// خطوة تدريب واحدة: المضيف يمرر الموضع/السرعة/dt وحدث فرملة عنيفة.
// الوقوف المنضبط: قرب + ثبات + خط نظر مفتوح طول زمن الركوب/التحميل،
// وأي حركة/ابتعاد تصفّر عداد الوقوف. الإتمام أول مرة بس له بدل.
export function stepTraining(state, pos, speed, dt, { clear = true, harsh = false } = {}) {
  const s = sanitizePrep(state);
  const none = { state: s, event: '', completed: false, rewardEgp: 0,
    target: prepTarget(s), message: '', dwellPct: 0 };
  if (!s.train) return none;
  const tr = { ...s.train, elapsed: s.train.elapsed + num(dt, 0, 0, 5) };
  const t = trainingTarget({ ...s, train: tr });
  const dx = num(pos?.x, NaN) - t.x, dz = num(pos?.z, NaN) - t.z;
  const near = Number.isFinite(dx) && Math.hypot(dx, dz) <= PREP_RADIUS;
  const stopped = Math.abs(num(speed, Infinity)) < PREP_STOP_SPEED;
  // فرملة عنيفة والحمولة محمّلة (بعد التحميل) تأذي حالتها، القابل للكسر
  // أكتر — مرة كل 1.5ث زي الموتوسيكل، لا كل فريم يمرره المضيف فتتدمر
  // الحمولة في أجزاء ثانية لو غابت مهلة المضيف.
  if (harsh && tr.kind === 'truck' && tr.idx === 1 && !stopped
      && tr.elapsed - tr.harshAt >= 1.5) {
    const load = truckLoadById(tr.id);
    tr.harsh++; tr.harshAt = tr.elapsed;
    tr.condition = Math.max(40, tr.condition - (load.fragile ? 8 : 2));
    const next = { ...s, train: tr };
    return { state: next, event: 'harsh', completed: false, rewardEgp: 0,
      target: prepTarget(next), dwellPct: 0,
      message: `⚠️ فرملة عنيفة! حالة حمولة ${load.name} بقت ${Math.round(tr.condition)}%${load.fragile ? ' (قابلة للكسر)' : ''} — سوّق بهدوء` };
  }
  if (!near || !stopped || !clear) {
    if (tr.dwell > 0) tr.dwell = 0; // اتحركت/بعدت قبل ما الوقوف يكمل: من الأول
    return { ...none, state: { ...s, train: tr }, target: t };
  }
  tr.dwell += num(dt, 0, 0, 5);
  if (tr.kind === 'bus') {
    const line = busLineById(tr.id);
    const ex = busStopExchange(line, tr.idx, tr.aboard);
    if (tr.dwell < ex.dwellSec)
      return { ...none, state: { ...s, train: tr }, target: t,
        dwellPct: Math.min(99, Math.round(tr.dwell / ex.dwellSec * 100)) };
    tr.aboard = tr.aboard - ex.alight + ex.board;
    tr.collected += ex.board * line.fareEgp;
    const stopName = line.stops[tr.idx].name;
    if (tr.idx < line.stops.length - 1) {
      tr.idx++; tr.dwell = 0;
      const next = { ...s, train: tr };
      return { state: next, event: 'stop', completed: false, rewardEgp: 0,
        target: prepTarget(next), dwellPct: 100,
        message: `🎓 «${stopName}»: نزل ${ex.alight} وركب ${ex.board}${ex.leftBehind ? ` وفضل ${ex.leftBehind} على الرصيف (الأتوبيس التدريبي مليان)` : ''} — تذاكر لحد دلوقتي ${tr.collected}ج، راكب ${tr.aboard}/${line.capacity}. اللي بعدها «${line.stops[tr.idx].name}»` };
    }
    const first = !s.busTrainDone[line.id];
    const budget = busTrainBudgetSec(line);
    const onTime = tr.elapsed <= budget * 1.25;
    const rewardEgp = first ? tr.collected : 0;
    const next = { ...s, train: null,
      busTrainDone: { ...s.busTrainDone, [line.id]: (s.busTrainDone[line.id] || 0) + 1 },
      trainEarned: s.trainEarned + rewardEgp };
    return { state: next, event: 'complete', completed: true, rewardEgp,
      target: prepTarget(next), dwellPct: 100,
      message: `🎓 خلصت تدريب وردية ${line.name} بالتاكسي ✅ تذاكر ${tr.collected}ج في ${Math.round(tr.elapsed)}ث (ميزانية الجدول ${budget}ث — ${onTime ? 'في المعاد ⏰' : 'متأخر عن الجدول'})${rewardEgp ? ` بدل تدريب ${rewardEgp}ج` : ' (تدريب مكرر، بلا بدل تاني)'} — سواقة الأتوبيس نفسها لسه بتتبني.` };
  }
  const load = truckLoadById(tr.id);
  const stage = tr.idx === 0 ? 'pickup' : 'dropoff';
  const need = truckDwellSec(load, stage);
  if (tr.dwell < need)
    return { ...none, state: { ...s, train: tr }, target: t,
      dwellPct: Math.min(99, Math.round(tr.dwell / need * 100)) };
  if (stage === 'pickup') {
    tr.idx = 1; tr.dwell = 0;
    const next = { ...s, train: tr };
    return { state: next, event: 'loaded', completed: false, rewardEgp: 0,
      target: prepTarget(next), dwellPct: 100,
      message: `🎓 اتحمّلت ${load.name} (${load.kg}كجم) عند «${load.from}» — وصّلها لـ«${load.to}» بهدوء، الفرملة العنيفة تأذي حالتها` };
  }
  const first = !s.truckTrainDone[load.id];
  const rewardEgp = first ? Math.round(load.payEgp * 0.5 * tr.condition / 100) : 0;
  const next = { ...s, train: null,
    truckTrainDone: { ...s.truckTrainDone, [load.id]: (s.truckTrainDone[load.id] || 0) + 1 },
    trainEarned: s.trainEarned + rewardEgp };
  return { state: next, event: 'complete', completed: true, rewardEgp,
    target: prepTarget(next), dwellPct: 100,
    message: `🎓 خلصت تدريب وردية نقل ${load.name} بالتاكسي ✅ حالة الحمولة ${Math.round(tr.condition)}%${tr.harsh ? ` بعد ${tr.harsh} فرملة عنيفة` : ' من غير فرملة عنيفة'}${rewardEgp ? ` بدل تدريب ${rewardEgp}ج (نص الأجر المخطط × الحالة)` : ' (تدريب مكرر، بلا بدل تاني)'} — سواقة النقل نفسها لسه بتتبني.` };
}


export function chooseBusLine(state, lineId) {
  const line = busLineById(lineId);
  if (!line) return null;
  const s = sanitizePrep(state);
  // دوسة نفس الخط الجاري توقّف المعاينة مؤقتًا (تقدمها محفوظ) ودوسة
  // تانية تستأنفها؛ خط جديد يبدأ من أول محطة ولا يصفّر تقدم غيره.
  if (s.busLineId === line.id && s.active === 'bus' && !s.train)
    return { ...s, active: 'none' };
  return { ...s, active: 'bus', busLineId: line.id,
    busStopIdx: s.busLineId === line.id ? s.busStopIdx : 0 };
}

export function chooseTruckLoad(state, loadId) {
  const load = truckLoadById(loadId);
  if (!load) return null;
  const s = sanitizePrep(state);
  if (s.truckLoadId === load.id && s.active === 'truck' && !s.train)
    return { ...s, active: 'none' };
  return { ...s, active: 'truck', truckLoadId: load.id,
    truckStage: s.truckLoadId === load.id ? s.truckStage : 'pickup' };
}

// الهدف الحالي للمعاينة: النشط أولًا، ولو خلص/مش مختار فالتاني الجاري.
// معاينة واقفة مؤقتًا (active='none') بلا هدف: الهدف يرجع للانتظار.
export function prepTarget(state) {
  const s = sanitizePrep(state);
  const train = trainingTarget(s);
  if (train) return train; // التدريب الجاري هو الهدف، المعاينة تستنى
  if (s.active === 'none') return null;
  const bus = () => {
    const line = busLineById(s.busLineId);
    if (!line) return null;
    const stop = line.stops[s.busStopIdx];
    return { kind: 'bus', id: line.id, x: stop.x, z: stop.z,
      index: s.busStopIdx, total: line.stops.length,
      label: `محطة ${stop.name} (${s.busStopIdx + 1}/${line.stops.length}) — ${line.name}`,
      objective: `🚌 معاينة ${line.name}: اقف عند محطة «${stop.name}» (${s.busStopIdx + 1}/${line.stops.length})` };
  };
  const truck = () => {
    const load = truckLoadById(s.truckLoadId);
    if (!load) return null;
    const pickup = s.truckStage === 'pickup';
    const p = pickup ? load.fromPoint : load.toPoint;
    return { kind: 'truck', id: load.id, x: p.x, z: p.z,
      index: pickup ? 0 : 1, total: 2,
      label: `${pickup ? 'تحميل' : 'تسليم'} ${load.name}: ${pickup ? load.from : load.to}`,
      objective: pickup
        ? `🚚 معاينة حمولة ${load.name}: اقف عند نقطة التحميل «${load.from}»`
        : `🚚 معاينة حمولة ${load.name}: اقف عند نقطة التسليم «${load.to}»` };
  };
  return (s.active === 'truck' ? truck() || bus() : bus() || truck());
}

export const prepDoneCounts = state => {
  const s = sanitizePrep(state);
  const busTrainDone = Object.keys(s.busTrainDone).length;
  const truckTrainDone = Object.keys(s.truckTrainDone).length;
  return { busLinesDone: Object.keys(s.busDone).length,
    truckLoadsDone: Object.keys(s.truckDone).length,
    busTrainDone, truckTrainDone, trainTotal: busTrainDone + truckTrainDone,
    total: Object.keys(s.busDone).length + Object.keys(s.truckDone).length };
};

export function prepGoalText(state) {
  const s = sanitizePrep(state);
  const t = prepTarget(s);
  const done = prepDoneCounts(s);
  if (t?.training) return `🎯 ${t.objective} — خلصت ${done.trainTotal} تدريب وردية لحد دلوقتي.`;
  if (t) return `🎯 هدف التحضير: ${t.objective.replace(/^[🚌🚚] /, '')} — عاينت ${done.total} خط/حمولة لحد دلوقتي.`;
  if (s.active === 'none') {
    const line = busLineById(s.busLineId), load = truckLoadById(s.truckLoadId);
    const where = line && load ? `${line.name} وحمولة ${load.name}`
      : line ? `${line.name} عند محطة ${line.stops[s.busStopIdx].name} (${s.busStopIdx + 1}/${line.stops.length})`
      : load ? `حمولة ${load.name} عند ${s.truckStage === 'dropoff' ? 'التسليم' : 'التحميل'}` : '';
    return `⏸️ المعاينة واقفة مؤقتًا (${where}) وتقدمها محفوظ — دوس زر ${line && load ? 'الخط أو الحمولة' : 'نفس الاختيار'} تاني للاستئناف، أو كمّل مشاويرك عادي.`;
  }
  // اكتمال صادق: عاينت الكل فلا «اختار تاني» وهمي — اللي فاضل تدريبات
  // بعينها، وبعدها إتمام معلن وسواقة المركبتين لسه بتتبني.
  const allSurveyed = done.busLinesDone >= BUS_LINES.length
    && done.truckLoadsDone >= TRUCK_LOADS.length;
  if (allSurveyed) {
    const trainsLeft = BUS_LINES.length + TRUCK_LOADS.length - done.trainTotal;
    return trainsLeft > 0
      ? `🎯 عاينت كل الخطوط والحمولات (${done.total}/${BUS_LINES.length + TRUCK_LOADS.length}) ✅ فاضل ${trainsLeft} تدريب وردية بالتاكسي من أزرار التدريب — سواقة الأتوبيس والنقل نفسها لسه بتتبني.`
      : `🎯 خلصت كل معاينات وتدريبات الأتوبيس والنقل بالتاكسي (${done.total}/${BUS_LINES.length + TRUCK_LOADS.length} معاينة و${done.trainTotal}/${BUS_LINES.length + TRUCK_LOADS.length} تدريب) ✅ سواقتهما نفسها لسه بتتبني — كمّل مشاوير التاكسي والدليفري وحكاية الوردية، وإعادة أي تدريب بلا بدل تاني.`;
  }
  return done.total
    ? `🎯 عاينت ${done.total} خط/حمولة ✅ اختار خطًا أو حمولة تانية من المودات عشان تكمل تحضيرك.`
    : '🎯 اختار خط أتوبيس أو حمولة نقل من المودات وعاين مسارها بالتاكسي — دي أول خطوة تحضير حقيقية.';
}

// حالة حية واحدة للموبايل/الاستراحة: تدريب جارٍ بأرقامه (راكب/تذاكر/
// جدول أو حالة حمولة)، وبدلات المعاينة والتدريب اللي كسبتها فعلًا —
// كانت محفوظة ومش ظاهرة في أي واجهة.
export function prepStatusText(state) {
  const s = sanitizePrep(state);
  const earned = `بدلات معاينة ${s.prepEarned}ج • بدلات تدريب ${s.trainEarned}ج`;
  const tr = s.train;
  if (!tr) return `💰 ${earned}`;
  if (tr.kind === 'bus') {
    const line = busLineById(tr.id);
    return `🎓 تدريب ${line.name} بالتاكسي: محطة ${tr.idx + 1}/${line.stops.length} • راكب ${tr.aboard}/${line.capacity} • تذاكر ${tr.collected}ج • ${Math.round(tr.elapsed)}ث من ميزانية جدول ${busTrainBudgetSec(line)}ث — ${earned}`;
  }
  const load = truckLoadById(tr.id);
  return `🎓 تدريب نقل ${load.name} بالتاكسي: ${tr.idx === 0 ? 'لسه عند التحميل' : `حالة الحمولة ${Math.round(tr.condition)}%${tr.harsh ? ` بعد ${tr.harsh} فرملة عنيفة` : ''}`} • ${Math.round(tr.elapsed)}ث — ${earned}`;
}

// تسجيل وقوف عند الهدف: قرب + وقوف فعلي + خط نظر مفتوح (المضيف يحسب
// الحاجز). الإتمام أول مرة بس له بدل؛ الإعادة تقدم بلا فلوس فلا زراعة.
export function checkPrepArrival(state, pos, speed, { clear = true, dt } = {}) {
  const s = sanitizePrep(state);
  const t = prepTarget(s);
  const none = { state: s, advanced: false, completed: false, rewardEgp: 0, target: t, message: '', dwellPct: 0 };
  if (!t || t.training) return none; // أثناء التدريب الوقوف للتدريب بس، لا تسجيل معاينة مزدوج
  const dx = num(pos?.x, NaN) - t.x, dz = num(pos?.z, NaN) - t.z;
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) return none;
  if (!clear || Math.hypot(dx, dz) > PREP_RADIUS || Math.abs(num(speed, Infinity)) >= PREP_STOP_SPEED)
    return { ...none, state: { ...s, surveyDwell: 0 } }; // حركة/ابتعاد/حاجز يصفر عداد الوقوف
  if (dt !== undefined) { // المضيف يمرر dt: تسجيل بعد وقوف ثابت، لا لمسة فرامل
    const dwell = Math.min(SURVEY_DWELL_SEC, s.surveyDwell + Math.max(0, num(dt, 0, 0, 1)));
    if (dwell < SURVEY_DWELL_SEC)
      return { ...none, state: { ...s, surveyDwell: dwell },
        dwellPct: Math.round(dwell / SURVEY_DWELL_SEC * 100) };
    s.surveyDwell = 0;
  }
  if (t.kind === 'bus') {
    const line = busLineById(t.id);
    if (s.busStopIdx < line.stops.length - 1) {
      const next = { ...s, busStopIdx: s.busStopIdx + 1 };
      return { state: next, advanced: true, completed: false, rewardEgp: 0,
        target: prepTarget(next),
        message: `🚌 سجلت محطة «${line.stops[s.busStopIdx].name}» (${s.busStopIdx + 1}/${line.stops.length}) — اللي بعدها «${line.stops[s.busStopIdx + 1].name}»` };
    }
    const first = !s.busDone[line.id];
    const rewardEgp = first ? busSurveyReward() : 0;
    const next = { ...s, busLineId: null, busStopIdx: 0,
      busDone: { ...s.busDone, [line.id]: (s.busDone[line.id] || 0) + 1 },
      prepEarned: s.prepEarned + rewardEgp };
    next.active = next.truckLoadId ? 'truck' : null;
    return { state: next, advanced: true, completed: true, rewardEgp,
      target: prepTarget(next),
      message: `🚌 خلصت معاينة ${line.name} محطة محطة ✅${rewardEgp ? ` بدل معاينة ${rewardEgp}ج` : ' (معاينة مكررة، بلا بدل تاني)'} — سواقة الأتوبيس نفسها لسه بتتبني.` };
  }
  const load = truckLoadById(t.id);
  if (s.truckStage === 'pickup') {
    const next = { ...s, truckStage: 'dropoff' };
    return { state: next, advanced: true, completed: false, rewardEgp: 0,
      target: prepTarget(next),
      message: `🚚 عاينت نقطة تحميل ${load.name} عند «${load.from}» — كمّل لنقطة التسليم «${load.to}» (${truckRouteMeters(load)}م على الشوارع)` };
  }
  const first = !s.truckDone[load.id];
  const rewardEgp = first ? truckSurveyReward(load) : 0;
  const next = { ...s, truckLoadId: null, truckStage: null,
    truckDone: { ...s.truckDone, [load.id]: (s.truckDone[load.id] || 0) + 1 },
    prepEarned: s.prepEarned + rewardEgp };
  next.active = next.busLineId ? 'bus' : null;
  return { state: next, advanced: true, completed: true, rewardEgp,
    target: prepTarget(next),
    message: `🚚 خلصت معاينة مسار ${load.name} من «${load.from}» لـ«${load.to}» ✅${rewardEgp ? ` بدل معاينة ${rewardEgp}ج` : ' (معاينة مكررة، بلا بدل تاني)'} — سواقة النقل نفسها لسه بتتبني.` };
}

// تقدم التحضير محسوب من لعب حقيقي (مشاوير/سمعة/أيام بيت/محفظة + خطوط
// وحمولات عاينتها فعلًا). إتمامه لا يفتح سواقة الأتوبيس/النقل — بيقول بس
// إنك جاهز لما تتبني، والواجهة تقول كده صراحة.
const PREP_TASKS = {
  bus: [
    { key: 'trips', label: 'مشاوير تاكسي/دليفري', target: 25 },
    { key: 'rating', label: 'سمعة', target: 4.6, decimals: 1 },
    { key: 'familyDays', label: 'أيام طلبات بيت مكتملة', target: 3 },
    { key: 'busLinesDone', label: 'خطوط عاينتها محطة محطة', target: 2 },
    { key: 'busTrainDone', label: 'تدريبات وردية خط خلصتها', target: 1 },
  ],
  truck: [
    { key: 'trips', label: 'مشاوير تاكسي/دليفري', target: 40 },
    { key: 'money', label: 'محفظة (ج)', target: 1500 },
    { key: 'familyDays', label: 'أيام طلبات بيت مكتملة', target: 5 },
    { key: 'truckLoadsDone', label: 'حمولات عاينت مسارها', target: 2 },
    { key: 'truckTrainDone', label: 'تدريبات وردية نقل خلصتها', target: 1 },
  ],
};

export function prepProgress(modeId, stats = {}) {
  const tasks = PREP_TASKS[modeId];
  if (!tasks) return null; // مود قابل للعب أو مجهول: لا شريط تحضير وهمي
  const items = tasks.map(t => {
    const current = num(stats[t.key], 0, 0);
    return { ...t, current, done: current >= t.target,
      pct: Math.min(100, Math.round(current / t.target * 100)) };
  });
  const firstOpen = items.find(i => !i.done);
  return { items, doneCount: items.filter(i => i.done).length, total: items.length,
    pct: Math.round(items.reduce((s, i) => s + i.pct, 0) / items.length),
    ready: items.every(i => i.done),
    nextText: firstOpen
      ? `الخطوة الجاية: ${firstOpen.label} ${firstOpen.decimals ? firstOpen.current.toFixed(1) : Math.floor(firstOpen.current)}/${firstOpen.target}`
      : 'التحضير اكتمل ✅' };
}

/* ================= القصة التقدمية =================
   الفصل مربوط بميكانيكا حقيقية: مشاوير منجزة + أيام وردية + خطوط/حمولات/
   مسارات موتوسيكل عاينتها ودرّبت وردياتها فعلًا (كلها رتيبة لا ترجع)،
   وخط اليوم مربوط بطلبات البيت/المتأخرات/الساعة. معاينات وتدريبات
   الموتوسيكل تدخل العدّ العام بس (prep/train): بوابات الأتوبيس/النقل
   الأخيرة بنوعها كما هي، فالموتوسيكل وحده يقف عند «وردية التدريب».
   الفصل المحفوظ لا يتراجع أبدًا حتى لو تغيرت الأرقام، والراجع لا يرى
   مقدمة اليوم الأول. */
export const STORY_CHAPTERS = [
  { id: 'first-shift', title: 'أول وردية', trips: 0, day: 1,
    body: 'الفجر طلع على بحر النور، والتاكسي واقف تحت العمارة مستنيك. البيت محتاج طلباته، والبنزين مش هيستنى، وأول راكب هيشاور لك من على الكورنيش.' },
  { id: 'first-fare', title: 'أول أجرة', trips: 1, day: 1,
    body: 'أول مشوار خلص والأجرة في جيبك. الشارع بدأ يعرف وشك، وكل راكب جاي هو خطوة ناحية طلبات البيت وقسط العربية.' },
  { id: 'known-name', title: 'اسمك بيكبر', trips: 8, day: 2,
    body: 'بقيت وش مألوف على الكورنيش وفي السوق. الزباين بتطلبك بالاسم، والوردية بقت سباق بين البيت والعربية ونفسك — وانت بتكسبه مشوار ورا مشوار.' },
  { id: 'rent-week', title: 'أسبوع الإيجار', trips: 20, day: 5,
    body: 'الإيجار والقسط قربوا، والحساب بقى باليوم مش بالمشوار. كل أجرة دلوقتي لها عنوان: بيت، بنزين، أو دين بيستنى على الباب.' },
  { id: 'line-man', title: 'رجل الخط', trips: 35, day: 8,
    body: 'حفظت شوارع بحر النور حارة حارة. الناس بتسأل عنك لما تتأخر، وخطوط الأتوبيس والنقل ومسارات الموتوسيكل اللي بتتجهز في المدينة بقت تبص لك كسواق يعتمد عليه — اختار خطًا أو حمولة أو مسار موتوسيكل وعاين مساره بالتاكسي.' },
  { id: 'first-survey', title: 'أول معاينة', trips: 35, day: 8, prep: 1,
    body: 'مشيت الخط محطة محطة، أو عاينت مسار حمولة من التحميل للتسليم، أو مسار موتوسيكل من الاستلام للتسليم، وبقى اسمك مكتوب عند اللي بيجهزوا الأتوبيس والنقل والموتوسيكل. لسه ما سقتش أي مركبة منهم، بس الطريق بقى طريقك.' },
  { id: 'shift-owner', title: 'صاحب وردية', trips: 60, day: 14, prep: 2,
    body: 'من سواق بيجري ورا أول راكب لصاحب وردية له اسمه وسمعته وخطوط ومسارات عارفها محطة محطة ونقطة نقطة. البيت مستور، والعربية ماشية، وبحر النور لسه فيها حكايات على قد ما تسوق.' },
  { id: 'training-shift', title: 'وردية التدريب', trips: 60, day: 14, prep: 2, train: 1,
    body: 'وقفت عند كل محطة بزمنها، لمّيت التذاكر، ومشيت على الجدول — أو حمّلت الحمولة ووصلتها سليمة، أو استلمت طرد مسار موتوسيكل ووصلته سليم في ميزانيته. ده كان تدريب بالتاكسي، ولسه ما سقتش أي مركبة منهم، بس يوم ما المركبة تجهز هتلاقي سواقها جاهز.' },
  { id: 'line-and-load', title: 'الخط والحمولة', trips: 85, day: 20, prep: 4, train: 2,
    bus: 2, truck: 2, busTrain: 1, truckTrain: 1,
    body: 'بقيت تعرف الخطين والحمولتين محطة محطة ونقطة نقطة، ودرّبت وردية كل نوع بالتاكسي. اللي بيجهزوا الأتوبيس والنقل بقوا يسألوا عنك بالاسم — وسواقة المركبتين نفسها لسه بتتبني.' },
  { id: 'name-on-line', title: 'اسم على الخط', trips: 110, day: 27, prep: 6, train: 4,
    bus: 2, truck: 2, busTrain: 2, truckTrain: 2,
    body: 'اسمك بقى على الخط وفي السوق: ركاب بيستنوك، ومحلات بتندهك لحمولاتها. الوردية ما بقتش نجاة يوم بيوم، بقت مهنة بتتبني — ولسه قدامك كل الخطوط والحمولات تعرفها.' },
  { id: 'bahr-driver', title: 'سواق بحر النور', trips: 150, day: 35, prep: 8, train: 8,
    bus: 3, truck: 5, busTrain: 3, truckTrain: 5,
    body: 'عاينت كل خطوط الأتوبيس وكل حمولات النقل ودرّبت وردياتها كلها بالتاكسي، وحفظت بحر النور شارع شارع. لسه ما سقتش أي مركبة منهم — سواقة الأتوبيس والنقل والموتوسيكل نفسها لسه بتتبني، بس يوم ما تجهز، أول سواق جاهز هو انت.' },
];

const storyStats = (stats = {}) => ({
  trips: Math.floor(num(stats.trips, 0, 0, 1e6)),
  day: Math.max(1, Math.floor(num(stats.day, 1, 1, 1e6))),
  // العدّ العام بس: مسارات/تدريبات الموتوسيكل تزوّد prep/train ولا
  // تملأ بوابات bus/truck/busTrain/truckTrain النوعية تحت.
  prep: Math.floor(num(stats.prepDone, 0, 0, 1e6))
    + Math.floor(num(stats.motoRoutesDone, 0, 0, 1e6)),
  train: Math.floor(num(stats.trainDone, 0, 0, 1e6))
    + Math.floor(num(stats.motoTrainDone, 0, 0, 1e6)),
  bus: Math.floor(num(stats.busLinesDone, 0, 0, 1e6)),
  truck: Math.floor(num(stats.truckLoadsDone, 0, 0, 1e6)),
  busTrain: Math.floor(num(stats.busTrainDone, 0, 0, 1e6)),
  truckTrain: Math.floor(num(stats.truckTrainDone, 0, 0, 1e6)),
});
const chapterGates = (s, c) => [['trips', s.trips, c.trips, 'مشوار'], ['day', s.day, c.day, 'يوم وردية'],
  ['prep', s.prep, c.prep || 0, 'معاينة خط/حمولة/مسار موتوسيكل'], ['train', s.train, c.train || 0, 'تدريب وردية'],
  ['bus', s.bus, c.bus || 0, 'خط أتوبيس معاين'], ['truck', s.truck, c.truck || 0, 'حمولة معاينة'],
  ['busTrain', s.busTrain, c.busTrain || 0, 'تدريب خط'], ['truckTrain', s.truckTrain, c.truckTrain || 0, 'تدريب حمولة']]
  .map(([key, current, target, label]) => ({ key, current, target, label,
    done: current >= target, pct: target ? Math.min(100, Math.round(current / target * 100)) : 100 }));

export function storyState(stats = {}, savedChapter = 0) {
  const { trips, day } = storyStats(stats);
  const gates = c => chapterGates(storyStats(stats), c);
  let idx = 0;
  STORY_CHAPTERS.forEach((c, i) => { if (gates(c).every(g => g.done)) idx = i; });
  idx = Math.max(idx, Math.min(STORY_CHAPTERS.length - 1,
    Math.floor(num(savedChapter, 0, 0, STORY_CHAPTERS.length - 1))));
  const chapter = STORY_CHAPTERS[idx];
  const next = STORY_CHAPTERS[idx + 1] || null;
  const requirements = next ? gates(next).filter(g => g.target > 0) : [];
  const progressPct = next && requirements.length
    ? Math.round(requirements.reduce((sum, g) => sum + g.pct, 0) / requirements.length) : 100;
  const goal = next
    ? `الفصل الجاي «${next.title}» (${progressPct}%): ${requirements.filter(g => !g.done)
        .map(g => `لسه ${g.target - g.current} ${g.label} (${g.current}/${g.target})`)
        .join('، و') || 'قربت جدًا'}`
    : 'وصلت لآخر فصل مكتوب — الوردية مكملة وحكايتك بتتكتب بالمشاوير.';
  const familyNeed = num(stats.familyNeed, 0, 0);
  const familyPaid = num(stats.familyPaid, 0, 0);
  const debts = num(stats.debts, 0, 0);
  const hour = ((num(stats.hour, 8) % 24) + 24) % 24;
  const dayLine = debts > 0
    ? `النهاردة (يوم ${day}): متأخرات ${Math.round(debts)}ج مستنية — سدّدها من أول أجرة تقدر عليها.`
    : familyNeed > 0 && familyPaid >= familyNeed
      ? `النهاردة (يوم ${day}): طلبات البيت خلصانة ✅ — اللي جاي للعربية وليك.`
      : familyNeed > 0
        ? `النهاردة (يوم ${day}): فاضل ${Math.max(0, Math.ceil(familyNeed - familyPaid))}ج على طلبات البيت${hour >= 20 ? ' والليل قرب يقفل الوردية' : ''}.`
        : `النهاردة (يوم ${day}): وردية جديدة على شوارع بحر النور.`;
  return { index: idx, total: STORY_CHAPTERS.length, chapter, next, goal, dayLine, requirements, progressPct,
    returning: idx > 0 || trips > 0 || day > 1,
    headline: idx === 0 && trips === 0 && day === 1
      ? '🌅 حكاية الوردية'
      : `📖 حكاية الوردية — الفصل ${idx + 1} من ${STORY_CHAPTERS.length}: ${chapter.title}` };
}

// دفتر الوردية: كل الفصول في قائمة واحدة — المفتوح يتقري تاني،
// الحالي معلّم، والمقفول يقول فاضل له إيه بالضبط من نفس بوابات القصة
// (لا أرقام تانية في الواجهة تكذب على الهدف).
export function storyJournal(stats = {}, savedChapter = 0) {
  const s = storyStats(stats);
  const current = storyState(stats, savedChapter).index;
  return STORY_CHAPTERS.map((c, i) => ({
    index: i, id: c.id, title: c.title,
    state: i < current ? 'done' : i === current ? 'current' : 'locked',
    body: i <= current ? c.body : '',
    remaining: i <= current ? []
      : chapterGates(s, c).filter(g => g.target > 0 && !g.done)
        .map(g => ({ label: g.label, current: g.current, target: g.target })),
  }));
}

/* ================= هدف واحد ثابت معلن =================
   لعب حي r128/r134: الهدف كان يتبدل بلا تفسير لأن حبة الملاحة والخريطة
   ونص الهدف كل واحد بأولوية مختلفة، وعتبات بلا تثبيت (ضرر >1% يخطف
   الهدف للميكانيكي، طاقة ≤25 للأكل) فالهدف يقفز رايح جاي. هنا حكم واحد
   نقي يغذي الثلاثة، بعتبات دخول/خروج (hysteresis) وسبب معلن لكل تبديل:
   بنزين يدخل ≤15 ويخرج >25، جوع يدخل ≤15 ويخرج >40، ضرر يدخل ≥60
   ويخرج <20. الراكب/الطلب المقبول دائمًا أولًا، ثم العرض المعروض/
   المستعاد المعلق (r167: كان بلا هدف صريح فالحاجات والمعاينة/التدريب
   تدهس نصه وشعاعها يفضل وراه رغم إن القرار لسه ما اتاخدش)، ثم
   الحاجات، فالمعاينة/التدريب، والانتظار آخر حاجة. */
// لاتش الحاجات المحفوظ (r166): عتبات الدخول/الخروج كانت عايشة في
// prevKey بتاع الفريم اللي فات بس، فهدف «ثابت لحد ما تعدي 25%» كان
// يقع بعد reload (currentGoal يبدأ null) وبعد مشوار راكب/نزول على
// رجليك يخفيه مؤقتًا، رغم إن القيم ما اتغيرتش. اللاتش لكل حاجة
// لوحدها (بنزين/أكل/ضرر ممكن يتلاتشوا معًا) ويتسافر مع الحفظ،
// ويتنقّى بعتبات الخروج نفسها فحفظ فاسد/قديم ما يبعثش حاجة خلصت.
export function sanitizeGoalLatch(raw, stats = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    fuel: src.fuel === true && num(stats.fuel, 100, 0, 100) <= 25,
    food: src.food === true && num(stats.energy, 100, 0, 100) <= 40,
    mechanic: src.mechanic === true && num(stats.damage, 0, 0, 100) >= 20,
  };
}
export function updateGoalLatch(prev, stats = {}) {
  const fuel = num(stats.fuel, 100, 0, 100);
  const energy = num(stats.energy, 100, 0, 100);
  const damage = num(stats.damage, 0, 0, 100);
  const next = {
    fuel: fuel <= 15 || (prev?.fuel === true && fuel <= 25),
    food: energy <= 15 || (prev?.food === true && energy <= 40),
    mechanic: damage >= 60 || (prev?.mechanic === true && damage >= 20),
  };
  // المضيف ينادي كل فريم: بلا تغيير يرجع نفس الكائن، لا تخصيص فريمات.
  return prev && prev.fuel === next.fuel && prev.food === next.food
    && prev.mechanic === next.mechanic ? prev : next;
}

export function chooseGoal(input = {}, prevKey = '') {
  const g = (key, label, objective, reason, p = null, color = '#ffd54f') =>
    ({ key, label, objective, reason, x: p?.x ?? null, z: p?.z ?? null, color });
  // prevKey نص (نداءات قديمة) أو لاتش محفوظ {fuel,food,mechanic}.
  const held = key => prevKey === key
    || (!!prevKey && typeof prevKey === 'object' && prevKey[key] === true);
  if (!input.started)
    return g('start', 'ابدأ الوردية', '🚖 ابدأ الوردية عشان يجيلك راكب',
      'الوردية لسه ما بدأتش', null, '#42a5f5');
  const p = input.passenger;
  if (input.foot) {
    const f = input.footGoal;
    // r197 النزول على رجليك لا يخفي هدف الراكب: يفضل معلنًا في النص
    const passengerNote197 = p
      ? (input.phase === 'dropoff'
        ? ` — وبعدها كمّل توصيل ${p.kind === 'delivery' ? 'الطلب' : p.name} لـ ${p.dest}`
        : ` — و${p.kind === 'delivery' ? 'الطلب' : p.name} لسه مستنيك تستلمه`)
      : '';
    if (f) return g('foot-' + (f.kind || 'taxi'), f.label || 'ارجع للتاكسي',
      (f.objective || '🚖 التاكسي مركون — ارجع اركبه عشان تكمل المشوار') + passengerNote197,
      'انت على رجليك بره التاكسي', f,
      f.kind === 'fuel' ? '#ef5350' : f.kind === 'food' ? '#69f0ae' : '#42a5f5');
    return g('foot-taxi', 'ارجع للتاكسي',
      '🚖 التاكسي مركون — ارجع اركبه عشان تكمل المشوار' + passengerNote197,
      'انت على رجليك بره التاكسي', input.taxiPoint, '#42a5f5');
  }
  if (p) {
    if (input.phase === 'dropoff')
      return g('dropoff', p.dest || 'الوجهة',
        p.kind === 'delivery' ? `📦 وصّل الطلب لـ ${p.dest} — العداد شغال`
          : `🧭 ودّي ${p.name} لـ ${p.dest} — العداد شغال`,
        p.kind === 'delivery' ? 'استلمت الطلب وبقى عليك توصيله' : 'الراكب ركب وبقى عليك توصيله',
        p.to, '#69f0ae');
    return g('pickup', p.kind === 'delivery' ? (p.shopName || 'المحل') : `${p.name} رايح ${p.dest}`,
      p.kind === 'delivery' ? `📦 استلم الطلب من ${p.shopName} — اقف جنبه`
        : `🚖 ${p.name} مستنيك — روح له واقف جنبه`,
      p.kind === 'delivery' ? 'قبلت طلب دليفري ولازم تستلمه الأول' : 'قبلت عرض راكب وهو مستنيك',
      p.at, '#ffd54f');
  }
  // عرض معروض/مستعاد معلق: هدف صريح بلا نقطة ملاحة (لسه ما قبلتش،
  // فمفيش وجهة تروحها) قبل الحاجات والمعاينة/التدريب — دول واقفين
  // معلنين لحد ما تقرر، ويرجعوا بهدفهم أول ما ترفض/ينتهي العرض.
  const offer = input.offer;
  if (offer) {
    const who = offer.kind === 'delivery'
      ? `طلب ${offer.shopName || 'دليفري'} يتوصل لـ ${offer.dest || 'وجهته'}`
      : `${offer.name || 'راكب'} عايز يروح ${offer.dest || 'وجهته'}`;
    return g('offer', offer.restored ? `عرضك المحفوظ (${who})` : `عرض ${who}`,
      offer.restored
        ? `📱 عرضك المحفوظ لسه مستنيك (${who}) — اقبله أو ارفضه، والمعاينة/التدريب واقفين لحد ما تقرر`
        : `📱 عندك عرض مستني قرارك (${who}) — اقبله أو ارفضه، والمعاينة/التدريب واقفين لحد ما تقرر`,
      offer.restored ? 'إعادة التحميل رجّعت عرضك المحفوظ ولسه ما قررتش فيه'
        : 'عرض معروض عليك ولسه ما قررتش فيه، فهو قبل الحاجات والمعاينة/التدريب',
      null, '#ffd54f');
  }
  const fuel = num(input.fuel, 100, 0, 100);
  if (fuel <= 15 || (held('fuel') && fuel <= 25))
    return g('fuel', 'البنزينة ⛽ فوّل',
      `⛽ البنزين ${Math.round(fuel)}% — روح فوّل قبل ما تقف`,
      fuel <= 15 ? 'البنزين نزل لحد الخطر' : 'لسه ما فوّلتش كفاية، الهدف ثابت لحد ما تعدي 25%',
      input.gasPoint, '#ef5350');
  const energy = num(input.energy, 100, 0, 100);
  if ((energy <= 15 || (held('food') && energy <= 40)) && input.foodGoal)
    return g('food', input.foodGoal.label || 'كل حاجة 🍲',
      input.foodGoal.objective || '🍲 طاقتك خلصت — كل عند أقرب محل أكل',
      energy <= 15 ? 'طاقتك خلصت ولازم تاكل' : 'لسه ما كلتش كفاية، الهدف ثابت لحد ما تعدي 40%',
      input.foodGoal, '#69f0ae');
  const damage = num(input.damage, 0, 0, 100);
  if ((damage >= 60 || (held('mechanic') && damage >= 20)) && input.mechanic)
    return g('mechanic', `🔧 ${input.mechanic.name} صلّح ضرر ${Math.round(damage)}%`,
      `🔧 ضرر العربية ${Math.round(damage)}% — روح ${input.mechanic.name} صلّح قبل ما تعطل`,
      damage >= 60 ? 'ضرر العربية بقى خطر' : 'التصليح لسه ما خلصش، الهدف ثابت لحد ما الضرر ينزل تحت 20%',
      input.mechanic, '#ffb300');
  const prep = input.prepTarget;
  if (prep && !input.suppressPrep) // r162 بعد إلغاء طلب: انتظار عرض أولًا، لا قفز فوري لهدف محطة أتوبيس
    return g(prep.training ? 'training' : 'prep', prep.label,
      // r165 لاحقة قبول العرض كانت تضيع لما هدف المعاينة يدهس النص:
      // المعاينة شغلانة بين المشاوير، والعرض المدفوع يقطعها دائمًا.
      prep.training || /اقبل عرض/.test(prep.objective || '') ? prep.objective
        : `${prep.objective} — أو اقبل عرض راكب من الموبايل`,
      prep.training ? 'تدريب الوردية اللي اخترته هو شغلانتك بين المشاوير'
        : 'المعاينة اللي اخترتها هي شغلانتك بين المشاوير',
      prep, prep.kind === 'bus' ? '#ffb300' : prep.kind === 'motorcycle' ? '#ff7043' : '#4dd0e1');
  return g('waiting', 'مستني عرض',
    input.phoneDead ? '📱 موبايلك ميت — اشحنه في العربية عشان يجيلك ركاب'
      : '🚖 مستني عرض راكب أو دليفري على الموبايل…',
    input.phoneDead ? 'الموبايل ميت فمفيش عروض هتيجي' : 'مفيش مشوار ولا معاينة مختارة دلوقتي',
    null, '#42a5f5');
}
