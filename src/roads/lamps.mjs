// src/roads/lamps.mjs — تمارا: أعمدة إنارة جزيرة x=0 + عامل غسق ناعم.
// بيانات نقية قابلة للاختبار بلا THREE/DOM؛ الرسم في index (InstancedMesh).
// أعمدة المدينة الأفقية أصلًا InstancedMesh في src/city/city.mjs (شريحة
// ناصر: عمود+كرة = draw callان) — هنا نضيف محور x=0 الرأسي اللي كان
// بلا أي عمود: عمود في قلب الجزيرة (2.4م) بذراعين فوق الاتجاهين،
// كرة عند x=±2.6 فوق حافة الحارة الداخلية (مركزها ±3.4).
// المواضع حتمية من قطع الجزيرة نفسها: خلوص 6م من أنف كل قطعة يعني
// ≥18م من مركز التقاطع (بره الزيبرا 7.3..10.7 وخط التوقف) وبره فتحات
// اليوتيرن لأنها أصلًا فجوات بين القطع. بلا rnd فتوليد المدينة ثابت.

export const LAMPS = Object.freeze({
  avenueX: 0,       // محور الجزيرة البايلوت
  spacing: 24,      // متر بين عمود وعمود على القطعة الواحدة
  endClear: 6,      // خلوص من أنف قطعة الجزيرة
  poleHeight: 6.5,  // زي أعمدة المدينة الحالية
  armLength: 2.6,   // ذراع لكل اتجاه، الكرة فوق حافة الحارة الداخلية
  globeRadius: 0.24,
  poolRadius: 7,    // بقعة نور أرضية (قرص additive) تحت كل كرة
  poolSegments: 8,  // كان 12: الحافة سوداء بالتدرج فلا تُقرأ زوايا المثمّن
  poolOpacity: .52, // مركز البقعة؛ كان .30 ثابتًا على القرص كله بحافة حادة
  duskSteps: 128,   // خطوات تكميم تحديث خامات الليل (لا كتابة كل فريم)
  glowMax: 2.4,     // أقصى emissiveIntensity (نفس قيمة التبديل القديم)
});

/**
 * عامل غسق ناعم 0..1 من قيمة `day` الحالية في index
 * (day = clamp(sin((hour-6)/12*π), -.25, 1)).
 * صفر عند day>=.35، واحد عند day<=.10، وsmoothstep بينهما —
 * بدل قفزة اللمبات الثنائية عند .28 وكشاف اللاعب عند .30.
 * مدخل غير عددي يرجع 0 (نهار آمن) بدل NaN يسمم الخامات.
 */
export function duskFactor(day) {
  if (!Number.isFinite(day)) return 0;
  const t = Math.max(0, Math.min(1, (0.35 - day) / 0.25));
  return t * t * (3 - 2 * t);
}

/** شدة توهج الكرة عند قيمة day معينة (0 نهارًا، glowMax ليلًا). */
export function lampGlowIntensity(day) {
  return LAMPS.glowMax * duskFactor(day);
}

/**
 * ألوان رؤوس بقعة النور لتدرج شعاعي بلا تكستشر وبلا هندسة إضافية:
 * CircleGeometry في three رؤوسها مركز ثم (segments+1) رأس حافة.
 * المركز أبيض والحافة سوداء، ومع AdditiveBlending الأسود لا يضيف
 * شيئًا فتذوب الحافة في الأسفلت بدل قرص شفافية ثابت مقصوص الحواف.
 * الاستيفاء بين الرؤوس خطي شعاعيًا تقريبًا. ترجع مصفوفة أرقام
 * بطول (segments+2)*3 تصلح Float32BufferAttribute مباشرة.
 */
export function poolVertexColors(segments = LAMPS.poolSegments) {
  const n = Number.isFinite(segments) ? Math.max(3, Math.floor(segments)) : LAMPS.poolSegments;
  const colors = new Array((n + 2) * 3).fill(0);
  colors[0] = colors[1] = colors[2] = 1; // المركز وحده مضيء
  return colors;
}

/**
 * خطوة غسق مكمّمة 0..duskSteps: المضيف يكتب خامات الليل (توهج
 * لمبات/محلات/أنوار مرور وكشاف) فقط عند تغير الخطوة أو foot/brake،
 * بدل ~25 كتابة كل فريم طوال الليل والنهار حيث dusk ثابت أصلًا.
 * أقصى خطأ شدة بين خطوتين 1/128 من المدى — تحت إدراك العين،
 * والانتقال الكامل ~152 ثانية لعب فيبقى ناعمًا بـ128 درجة.
 * مدخل فاسد يرجع 0 (نهار آمن) كـduskFactor.
 */
export function duskStep(dusk) {
  if (!Number.isFinite(dusk)) return 0;
  return Math.round(Math.max(0, Math.min(1, dusk)) * LAMPS.duskSteps);
}

/**
 * خطة أعمدة الجزيرة من خطة median (planMedian): على كل قطعة،
 * مواضع متباعدة spacing ومتمركزة داخل [z0+endClear, z1-endClear].
 * ترجع [{x, z, arms:[-armLength, +armLength]}] مرتبة بـz.
 */
export function planMedianLamps(medianPlan, opts = {}) {
  const cfg = { ...LAMPS, ...opts };
  const segments = Array.isArray(medianPlan?.segments) ? medianPlan.segments : [];
  const lamps = [];
  for (const seg of segments) {
    if (!Number.isFinite(seg?.z0) || !Number.isFinite(seg?.z1)) continue;
    const a = seg.z0 + cfg.endClear, b = seg.z1 - cfg.endClear;
    if (b < a) continue;
    const len = b - a;
    const count = Math.floor(len / cfg.spacing) + 1;
    const step = count > 1 ? Math.min(cfg.spacing, len / (count - 1)) : 0;
    const start = (a + b) / 2 - (step * (count - 1)) / 2;
    for (let i = 0; i < count; i++)
      lamps.push({ x: cfg.avenueX, z: start + i * step, arms: [-cfg.armLength, cfg.armLength] });
  }
  return lamps.sort((p, q) => p.z - q.z);
}

/** فحص خطة أعمدة ضد قطع الجزيرة ومراكز الشوارع؛ قائمة انتهاكات (فاضية = سليمة). */
export function validateLamps(lamps, medianPlan, roadCenters) {
  const violations = [];
  if (!Array.isArray(lamps)) return ['خطة أعمدة ناقصة'];
  const segments = Array.isArray(medianPlan?.segments) ? medianPlan.segments : [];
  const openings = Array.isArray(medianPlan?.openings) ? medianPlan.openings : [];
  const centers = (Array.isArray(roadCenters) ? roadCenters : []).filter(Number.isFinite);
  const sorted = [...lamps].sort((p, q) => p.z - q.z);
  for (let i = 0; i < sorted.length; i++) {
    const l = sorted[i];
    if (!Number.isFinite(l?.x) || !Number.isFinite(l?.z)) { violations.push(`عمود ${i} إحداثياته فاسدة`); continue; }
    if (l.x !== LAMPS.avenueX) violations.push(`عمود z=${l.z} بره قلب الجزيرة x=${l.x}`);
    if (!segments.some(s => l.z >= s.z0 + LAMPS.endClear - 1e-9 && l.z <= s.z1 - LAMPS.endClear + 1e-9))
      violations.push(`عمود z=${l.z} بره قطع الجزيرة أو لازق في أنفها`);
    for (const o of openings)
      if (l.z > o.z0 - LAMPS.endClear && l.z < o.z1 + LAMPS.endClear)
        violations.push(`عمود z=${l.z} يزحم فتحة يوتيرن ${o.z}`);
    for (const c of centers)
      if (Math.abs(l.z - c) < 12 + LAMPS.endClear)
        violations.push(`عمود z=${l.z} داخل خلوص تقاطع/زيبرا ${c}`);
    if (i && sorted[i].z - sorted[i - 1].z < 12)
      violations.push(`عمودان متقاربان عند z=${sorted[i].z}`);
    if (!Array.isArray(l.arms) || l.arms.length !== 2 || l.arms[0] !== -LAMPS.armLength || l.arms[1] !== LAMPS.armLength)
      violations.push(`عمود z=${l.z} ذراعاه غير متماثلتين`);
  }
  return violations;
}

/**
 * حارس أعمدة شوارع المدينة (حزمة r، عيب طوحة seq518): توليد city.mjs
 * يزرع الأعمدة على z=c-8.4 وx عشوائي، فوقع 12 عمودًا داخل نطاق زيبرا
 * مرسوم (امتداده ±6.3 عن مركز الطريق الرأسي) و13 على أسفلته. الحارس
 * يرحّل x فقط لأقرب ركن رصيف صافٍ: |x-cx| = 8.4 لكل مركز رأسي — بره
 * الزيبرا والأسفلت (7) وحارة المشاة الرأسية 7.6 (هدف 7.5 كان يزرع
 * العمود في حارة المشاة نفسها)، وقطري الركن مثل إزاحة الصف 8.4.
 * بلا rnd وبلا حذف (العدد والتغطية محفوظان)، تعادل x=cx يروح غربًا،
 * وهدف واقع داخل مستطيل تجنّب (قطعة البنزينة) ينقلب للجهة الأخرى.
 * إحداثيات فاسدة تُحذف وتُعدّ. يرجع {lamps, moved, dropped}.
 */
export const STREET_LAMP_CLEAR = 8.4;
// بلاطة الكورنيش z<=-188 (city.mjs: مصدّمها z[-205,-188] وسطحها y=.5):
// صف c=-180 يزرع z=-188.4 غائصًا 0.5م فيها ومكررًا صف الكورنيش المقصود
// (12 عمودًا z=-190.5 كل 32م بقاعدة y=.5). الحارس ينقل الصف لرصيف
// c=-180 الجنوبي z=-171.6 (نفس إزاحة 8.4) بدل حذفه: العدد والتغطية
// محفوظان، وبلا rnd فالخريطة ثابتة. حزمة s.
export const CORNICHE_SLAB_Z = -188;
export const NORTH_ROW_Z = -171.6;
export function guardStreetLamps(lamps, roadCenters, avoidRects = []) {
  const centers = (Array.isArray(roadCenters) ? roadCenters : []).filter(Number.isFinite);
  const avoid = (Array.isArray(avoidRects) ? avoidRects : [])
    .filter(r => r && [r.minX, r.maxX, r.minZ, r.maxZ].every(Number.isFinite));
  const inside = (x, z) => avoid.some(r => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ);
  let moved = 0, dropped = 0;
  const out = [];
  for (const l of Array.isArray(lamps) ? lamps : []) {
    if (!Number.isFinite(l?.x) || !Number.isFinite(l?.z)) { dropped++; continue; }
    let x = l.x, z = l.z;
    if (z <= CORNICHE_SLAB_Z) z = NORTH_ROW_Z; // غائص في البلاطة/مكرر: للرصيف الجنوبي
    for (const cx of centers) {
      if (Math.abs(x - cx) < STREET_LAMP_CLEAR) {
        const dir = x > cx ? 1 : -1;
        let nx = cx + dir * STREET_LAMP_CLEAR;
        if (inside(nx, z)) nx = cx - dir * STREET_LAMP_CLEAR;
        x = nx;
      }
    }
    if (x !== l.x || z !== l.z) moved++;
    out.push({ ...l, x, z });
  }
  return { lamps: out, moved, dropped };
}

/**
 * بقَع نور أعمدة الشوارع الجانبية والكورنيش (اتساق ليلي): كرات
 * الأعمدة الـ64+12 كانت تتوهج بلا بقعة أرضية، بينما أعمدة
 * الجزيرة لها بقَع additive — فالشارع الجانبي مظلم تحت لمبة
 * مضيئة. البقعة مركزها على حافة الأسفلت (إزاحة 1.4م من العمود
 * على الرصيف نحو أقرب مركز طريق، فصف الشمال z=-171.6 يزاح
 * جنوبًا لعكس الباقي) ونصف قطرها 5.5م فلا تعبر خط المنتصف
 * (المركز على بعد 7م منه)، وارتفاعها .035م فوق الأسفلت وتحت
 * سطح الرصيف (.18م) فيُحجب جزؤها الرصيفي بالعمق ويبان انسكابها
 * على الحارة. بقعة الكورنيش أصغر (3.5م) فوق بلاطته (.5م) وحافتها
 * تقف عند حافة البلاطة z=-187 فلا تطفو فوق الطريق. نقية وحتمية
 * بلا rnd، والرسم في bucket انسكاب المحلات القائم بصفر draw calls.
 */
export const STREET_POOL = Object.freeze({
  radius: 5.5, cornicheRadius: 3.5, curbOffset: 1.4,
  y: .035, cornicheY: .515, cornicheZ: -190.5,
});
export function planStreetLampPools(lamps, roadCenters, cornicheLampX = []) {
  const centers = (Array.isArray(roadCenters) ? roadCenters : []).filter(Number.isFinite);
  const pools = [];
  for (const l of Array.isArray(lamps) ? lamps : []) {
    if (!Number.isFinite(l?.x) || !Number.isFinite(l?.z)) continue;
    let dir = 1, best = Infinity;
    for (const c of centers)
      if (Math.abs(l.z - c) < best) { best = Math.abs(l.z - c); dir = Math.sign(c - l.z) || 1; }
    pools.push({ x: l.x, y: STREET_POOL.y, z: l.z + dir * STREET_POOL.curbOffset,
      r: STREET_POOL.radius, kind: 'street' });
  }
  for (const x of Array.isArray(cornicheLampX) ? cornicheLampX : [])
    if (Number.isFinite(x))
      pools.push({ x, y: STREET_POOL.cornicheY, z: STREET_POOL.cornicheZ,
        r: STREET_POOL.cornicheRadius, kind: 'corniche' });
  return pools;
}
