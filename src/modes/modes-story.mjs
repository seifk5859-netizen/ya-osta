// مودات + قصة «وردية بحر النور» — بيانات ومنطق نقي بلا DOM/THREE.
// صدق الحالة: التاكسي والدليفري قابلان للعب فعلًا في نفس الوردية؛
// الأتوبيس والنقل «تحضير» فقط: خطوط/محطات/حمولات كبيانات وواجهة تحضير
// بتقدم محسوب من لعبك الحقيقي، بلا أي ادعاء إنهم قابلون للعب أو الاختيار.
// إحداثيات المحطات مخططة داخل حدود المدينة (360م) وتحتاج لاحقًا تثبيتًا
// على شبكة الطرق الفعلية قبل أي تشغيل — لا تُستخدم هنا للقيادة.

const num = (v, d = 0, lo = -Infinity, hi = Infinity) => {
  const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? +v : NaN);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

export const MODES = [
  { id: 'taxi', icon: '🚖', name: 'تاكسي', status: 'playable',
    blurb: 'ركاب من الشارع والموبايل، عداد وبقشيش حسب راحة الراكب.' },
  { id: 'delivery', icon: '📦', name: 'دليفري', status: 'playable',
    blurb: 'طلبات من محلات حقيقية في المدينة لوجهات على الرصيف، بالتناوب مع التاكسي.' },
  { id: 'bus', icon: '🚌', name: 'أتوبيس', status: 'prep',
    blurb: 'خطوط ومحطات مجدولة تحت التحضير — لسه مش قابل للعب ولا للاختيار.' },
  { id: 'truck', icon: '🚚', name: 'نقل', status: 'prep',
    blurb: 'حمولات ومخازن تحت التحضير — لسه مش قابل للعب ولا للاختيار.' },
];

// خطوط الأتوبيس المخططة: محطات مرتبة، تذكرة، سعة، وفاصل زمني مخطط.
export const BUS_LINES = [
  { id: 'corniche', name: 'خط الكورنيش', fareEgp: 8, capacity: 42, headwayMin: 12,
    stops: [
      { id: 'corniche-west', name: 'الكورنيش الغربي', x: -140, z: -128 },
      { id: 'beach-gate', name: 'بوابة الشاطئ', x: -70, z: -132 },
      { id: 'corniche-mid', name: 'الكورنيش الأوسط', x: 0, z: -130 },
      { id: 'lighthouse', name: 'الفنار', x: 70, z: -126 },
      { id: 'corniche-east', name: 'الكورنيش الشرقي', x: 140, z: -122 },
    ] },
  { id: 'market-shaabi', name: 'خط السوق والحي الشعبي', fareEgp: 6, capacity: 36, headwayMin: 15,
    stops: [
      { id: 'shaabi-gate', name: 'مدخل الحي الشعبي', x: -132, z: 40 },
      { id: 'old-market', name: 'السوق القديم', x: -64, z: 18 },
      { id: 'central-market', name: 'السوق المركزي', x: 0, z: 0 },
      { id: 'station-square', name: 'ميدان المحطة', x: 56, z: 24 },
      { id: 'residential', name: 'الحي السكني', x: 96, z: 72 },
    ] },
  { id: 'upscale-loop', name: 'خط الحي الراقي', fareEgp: 10, capacity: 30, headwayMin: 18,
    stops: [
      { id: 'upscale-north', name: 'الراقي الشمالي', x: 118, z: -72 },
      { id: 'club', name: 'النادي', x: 132, z: -8 },
      { id: 'upscale-south', name: 'الراقي الجنوبي', x: 112, z: 64 },
      { id: 'hospital', name: 'المستشفى', x: 48, z: 96 },
      { id: 'university', name: 'الجامعة', x: -24, z: 108 },
    ] },
];

// حمولات النقل المخططة: وزن/حجم/قابلية كسر وأجر مخطط، من مخزن لوجهة.
export const TRUCK_CAPACITY = { maxKg: 3500, maxM3: 14 };
export const TRUCK_LOADS = [
  { id: 'vegetables', name: 'خضار السوق', kg: 900, m3: 4.5, fragile: false,
    from: 'سوق الجملة', to: 'محلات الخضري', payEgp: 420 },
  { id: 'furniture', name: 'عفش شقة', kg: 1400, m3: 11, fragile: true,
    from: 'ورشة النجارة', to: 'عمارة سكنية', payEgp: 950 },
  { id: 'building', name: 'مواد بناء', kg: 3200, m3: 6, fragile: false,
    from: 'مخزن الأسمنت', to: 'موقع بناء', payEgp: 1100 },
  { id: 'appliances', name: 'أجهزة كهربائية', kg: 1100, m3: 8, fragile: true,
    from: 'مخزن الأجهزة', to: 'محل أدوات منزلية', payEgp: 800 },
  { id: 'drinks', name: 'صناديق مشروبات', kg: 1800, m3: 7.5, fragile: true,
    from: 'مصنع المشروبات', to: 'أكشاك الكورنيش', payEgp: 650 },
];

// تحقق بيانات المودات: يرجع قائمة أخطاء (فارغة = سليم).
export function validateModesData({ modes = MODES, lines = BUS_LINES, loads = TRUCK_LOADS } = {}) {
  const errors = [];
  const ids = new Set();
  for (const m of modes) {
    if (!m.id || ids.has(m.id)) errors.push(`mode id مكرر/فارغ: ${m.id}`);
    ids.add(m.id);
    if (!['playable', 'prep'].includes(m.status)) errors.push(`حالة مود غير معروفة: ${m.id}`);
    if (m.status === 'prep' && !/مش قابل للعب/.test(m.blurb || ''))
      errors.push(`مود تحضير بلا إعلان صريح إنه مش قابل للعب: ${m.id}`);
  }
  const stopIds = new Set();
  for (const line of lines) {
    if (!Array.isArray(line.stops) || line.stops.length < 3)
      errors.push(`خط بمحطات أقل من 3: ${line.id}`);
    if (!(line.fareEgp > 0) || !(line.capacity > 0) || !(line.headwayMin > 0))
      errors.push(`خط بقيم تشغيل غير صالحة: ${line.id}`);
    for (const s of line.stops || []) {
      if (!s.id || stopIds.has(s.id)) errors.push(`محطة مكررة/فارغة: ${s.id}`);
      stopIds.add(s.id);
      if (Math.abs(num(s.x, NaN)) > 180 || Math.abs(num(s.z, NaN)) > 180)
        errors.push(`محطة بره حدود المدينة: ${s.id}`);
    }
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
  }
  return errors;
}

// تقدم التحضير محسوب من لعب حقيقي (مشاوير/سمعة/أيام بيت مكتملة/محفظة).
// إتمامه لا يفتح المود — بيقول بس إنك جاهز لما يتبني، والواجهة تقول كده صراحة.
const PREP_TASKS = {
  bus: [
    { key: 'trips', label: 'مشاوير تاكسي/دليفري', target: 25 },
    { key: 'rating', label: 'سمعة', target: 4.6, decimals: 1 },
    { key: 'familyDays', label: 'أيام طلبات بيت مكتملة', target: 3 },
  ],
  truck: [
    { key: 'trips', label: 'مشاوير تاكسي/دليفري', target: 40 },
    { key: 'money', label: 'محفظة (ج)', target: 1500 },
    { key: 'familyDays', label: 'أيام طلبات بيت مكتملة', target: 5 },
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
   الفصل مربوط بميكانيكا حقيقية: مشاوير منجزة + أيام وردية (كلاهما رتيب
   لا يرجع)، وخط اليوم مربوط بطلبات البيت/المتأخرات/الساعة. الفصل المحفوظ
   لا يتراجع أبدًا حتى لو تغيرت الأرقام، والراجع لا يرى مقدمة اليوم الأول. */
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
    body: 'حفظت شوارع بحر النور حارة حارة. الناس بتسأل عنك لما تتأخر، وخطوط الأتوبيس والنقل اللي بتتجهز في المدينة بقت تبص لك كسواق يعتمد عليه.' },
  { id: 'shift-owner', title: 'صاحب وردية', trips: 60, day: 14,
    body: 'من سواق بيجري ورا أول راكب لصاحب وردية له اسمه وسمعته. البيت مستور، والعربية ماشية، وبحر النور لسه فيها حكايات على قد ما تسوق.' },
];

export function storyState(stats = {}, savedChapter = 0) {
  const trips = Math.floor(num(stats.trips, 0, 0, 1e6));
  const day = Math.max(1, Math.floor(num(stats.day, 1, 1, 1e6)));
  let idx = 0;
  STORY_CHAPTERS.forEach((c, i) => { if (trips >= c.trips && day >= c.day) idx = i; });
  idx = Math.max(idx, Math.min(STORY_CHAPTERS.length - 1,
    Math.floor(num(savedChapter, 0, 0, STORY_CHAPTERS.length - 1))));
  const chapter = STORY_CHAPTERS[idx];
  const next = STORY_CHAPTERS[idx + 1] || null;
  const goal = next
    ? `الفصل الجاي «${next.title}»: ${[
        trips < next.trips ? `لسه ${next.trips - trips} مشوار` : null,
        day < next.day ? `ويوم ${next.day} من الوردية (انت في يوم ${day})` : null,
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
