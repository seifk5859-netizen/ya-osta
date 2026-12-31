// مودات + قصة «وردية بحر النور» — بيانات ومنطق نقي بلا DOM/THREE.
// صدق الحالة: التاكسي والدليفري قابلان للعب فعلًا في نفس الوردية؛
// الأتوبيس والنقل نفسهما «تحضير» (لا سواقة أتوبيس/نقل لسه)، لكن التحضير
// بقى لعبًا تقدميًا حقيقيًا بالتاكسي: تختار خطًا فتعاين محطاته بالترتيب
// واقفًا عند كل محطة، أو تختار حمولة فتعاين مسارها من نقطة التحميل لنقطة
// التسليم. الاختيار والتقدم والإتمام محفوظة، وبدل المعاينة أول مرة بس.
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
    blurb: 'معاينة الخطوط ومحطاتها بالتاكسي قابلة للعب دلوقتي، وسواقة الأتوبيس نفسها مش قابلة للعب لسه.' },
  { id: 'truck', icon: '🚚', name: 'نقل', status: 'prep',
    blurb: 'معاينة مسارات الحمولات بالتاكسي قابلة للعب دلوقتي، وسواقة النقل نفسها مش قابلة للعب لسه.' },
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
export const busRouteMeters = line => (line?.stops || [])
  .reduce((s, stop, i, a) => i ? s + manhattan(a[i - 1], stop) : s, 0);
export const truckRouteMeters = load =>
  load?.fromPoint && load?.toPoint ? manhattan(load.fromPoint, load.toPoint) : 0;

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
    active: src.active === 'truck' && load ? 'truck'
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
  };
}

export function chooseBusLine(state, lineId) {
  const line = busLineById(lineId);
  if (!line) return null;
  const s = sanitizePrep(state);
  // إعادة اختيار نفس الخط الجاري لا تصفّر تقدمه؛ خط جديد يبدأ من أول محطة.
  return { ...s, active: 'bus', busLineId: line.id,
    busStopIdx: s.busLineId === line.id ? s.busStopIdx : 0 };
}

export function chooseTruckLoad(state, loadId) {
  const load = truckLoadById(loadId);
  if (!load) return null;
  const s = sanitizePrep(state);
  return { ...s, active: 'truck', truckLoadId: load.id,
    truckStage: s.truckLoadId === load.id ? s.truckStage : 'pickup' };
}

// الهدف الحالي للمعاينة: النشط أولًا، ولو خلص/مش مختار فالتاني الجاري.
export function prepTarget(state) {
  const s = sanitizePrep(state);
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
  return { busLinesDone: Object.keys(s.busDone).length,
    truckLoadsDone: Object.keys(s.truckDone).length,
    total: Object.keys(s.busDone).length + Object.keys(s.truckDone).length };
};

export function prepGoalText(state) {
  const s = sanitizePrep(state);
  const t = prepTarget(s);
  const done = prepDoneCounts(s);
  if (t) return `🎯 هدف التحضير: ${t.objective.replace(/^[🚌🚚] /, '')} — عاينت ${done.total} خط/حمولة لحد دلوقتي.`;
  return done.total
    ? `🎯 عاينت ${done.total} خط/حمولة ✅ اختار خطًا أو حمولة تانية من المودات عشان تكمل تحضيرك.`
    : '🎯 اختار خط أتوبيس أو حمولة نقل من المودات وعاين مسارها بالتاكسي — دي أول خطوة تحضير حقيقية.';
}

// تسجيل وقوف عند الهدف: قرب + وقوف فعلي + خط نظر مفتوح (المضيف يحسب
// الحاجز). الإتمام أول مرة بس له بدل؛ الإعادة تقدم بلا فلوس فلا زراعة.
export function checkPrepArrival(state, pos, speed, { clear = true } = {}) {
  const s = sanitizePrep(state);
  const t = prepTarget(s);
  const none = { state: s, advanced: false, completed: false, rewardEgp: 0, target: t, message: '' };
  if (!t || !clear) return none;
  const dx = num(pos?.x, NaN) - t.x, dz = num(pos?.z, NaN) - t.z;
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) return none;
  if (Math.hypot(dx, dz) > PREP_RADIUS || Math.abs(num(speed, Infinity)) >= PREP_STOP_SPEED)
    return none;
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
  ],
  truck: [
    { key: 'trips', label: 'مشاوير تاكسي/دليفري', target: 40 },
    { key: 'money', label: 'محفظة (ج)', target: 1500 },
    { key: 'familyDays', label: 'أيام طلبات بيت مكتملة', target: 5 },
    { key: 'truckLoadsDone', label: 'حمولات عاينت مسارها', target: 2 },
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
  return { items, doneCount: items.filter(i => i.done).length, total: items.length,
    pct: Math.round(items.reduce((s, i) => s + i.pct, 0) / items.length),
    ready: items.every(i => i.done) };
}

/* ================= القصة التقدمية =================
   الفصل مربوط بميكانيكا حقيقية: مشاوير منجزة + أيام وردية + خطوط/حمولات
   عاينتها فعلًا (كلها رتيبة لا ترجع)، وخط اليوم مربوط بطلبات البيت/
   المتأخرات/الساعة. الفصل المحفوظ لا يتراجع أبدًا حتى لو تغيرت الأرقام،
   والراجع لا يرى مقدمة اليوم الأول. */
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
    body: 'حفظت شوارع بحر النور حارة حارة. الناس بتسأل عنك لما تتأخر، وخطوط الأتوبيس والنقل اللي بتتجهز في المدينة بقت تبص لك كسواق يعتمد عليه — اختار خطًا أو حمولة وعاين مسارها بالتاكسي.' },
  { id: 'first-survey', title: 'أول معاينة', trips: 35, day: 8, prep: 1,
    body: 'مشيت الخط محطة محطة أو عاينت مسار حمولة من التحميل للتسليم، وبقى اسمك مكتوب عند اللي بيجهزوا الأتوبيس والنقل. لسه ما سقتش أتوبيس، بس الطريق بقى طريقك.' },
  { id: 'shift-owner', title: 'صاحب وردية', trips: 60, day: 14, prep: 2,
    body: 'من سواق بيجري ورا أول راكب لصاحب وردية له اسمه وسمعته وخطوط عارفها محطة محطة. البيت مستور، والعربية ماشية، وبحر النور لسه فيها حكايات على قد ما تسوق.' },
];

export function storyState(stats = {}, savedChapter = 0) {
  const trips = Math.floor(num(stats.trips, 0, 0, 1e6));
  const day = Math.max(1, Math.floor(num(stats.day, 1, 1, 1e6)));
  const prep = Math.floor(num(stats.prepDone, 0, 0, 1e6));
  let idx = 0;
  STORY_CHAPTERS.forEach((c, i) => {
    if (trips >= c.trips && day >= c.day && prep >= (c.prep || 0)) idx = i;
  });
  idx = Math.max(idx, Math.min(STORY_CHAPTERS.length - 1,
    Math.floor(num(savedChapter, 0, 0, STORY_CHAPTERS.length - 1))));
  const chapter = STORY_CHAPTERS[idx];
  const next = STORY_CHAPTERS[idx + 1] || null;
  const goal = next
    ? `الفصل الجاي «${next.title}»: ${[
        trips < next.trips ? `لسه ${next.trips - trips} مشوار` : null,
        day < next.day ? `ويوم ${next.day} من الوردية (انت في يوم ${day})` : null,
        prep < (next.prep || 0)
          ? `وعاين ${next.prep - prep} خط/حمولة من المودات (عاينت ${prep})` : null,
      ].filter(Boolean).join(' ') || 'قربت جدًا'}`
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
  return { index: idx, total: STORY_CHAPTERS.length, chapter, next, goal, dayLine,
    returning: idx > 0 || trips > 0 || day > 1,
    headline: idx === 0 && trips === 0 && day === 1
      ? '🌅 حكاية الوردية'
      : `📖 حكاية الوردية — الفصل ${idx + 1} من ${STORY_CHAPTERS.length}: ${chapter.title}` };
}
