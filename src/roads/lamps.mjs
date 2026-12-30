// src/roads/lamps.mjs — تمارا: أعمدة إنارة جزيرة x=0 + عامل غسق ناعم.
// بيانات نقية قابلة للاختبار بلا THREE/DOM؛ الرسم في index (InstancedMesh).
// أعمدة المدينة الأفقية أصلًا InstancedMesh في src/city/city.mjs (شريحة
// ناصر: عمود+كرة = draw callان) — هنا نضيف محور x=0 الرأسي اللي كان
// بلا أي عمود: عمود في قلب الجزيرة (2.4م) بذراعين فوق الاتجاهين،
// كرة عند x=±2.6 فوق حافة الحارة الداخلية (مركزها ±3.4).
// المواضع حتمية من قطع الجزيرة نفسها: خلوص 6م من أنف كل قطعة يعني
// ≥18م من مركز التقاطع (بره الزيبرا 7.3..9.9 وخط التوقف) وبره فتحات
// اليوتيرن لأنها أصلًا فجوات بين القطع. بلا rnd فتوليد المدينة ثابت.

export const LAMPS = Object.freeze({
  avenueX: 0,       // محور الجزيرة البايلوت
  spacing: 24,      // متر بين عمود وعمود على القطعة الواحدة
  endClear: 6,      // خلوص من أنف قطعة الجزيرة
  poleHeight: 6.5,  // زي أعمدة المدينة الحالية
  armLength: 2.6,   // ذراع لكل اتجاه، الكرة فوق حافة الحارة الداخلية
  globeRadius: 0.24,
  poolRadius: 7,    // بقعة نور أرضية (قرص additive) تحت كل كرة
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
