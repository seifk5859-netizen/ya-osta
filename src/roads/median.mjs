// src/roads/median.mjs — تمارا: جزيرة وسطى + فتحات يوتيرن (بايلوت محور x=0).
// بيانات نقية قابلة للاختبار بلا THREE/DOM؛ الرسم والتصادم في index.
// سير يمين: الحارات ±3.4م، فجزيرة 2.4م تسيب 1.3م خلوص جسم عربية (1.8م)
// من وش الجزيرة، و5.8م لكل اتجاه. أنف الجزيرة على 12م من مركز كل تقاطع:
// بره صندوق التقاطع (±7) والزيبرا (7.3..9.9) وخط التوقف (..10.825).
// فتحتا يوتيرن منتصف بلوك عند z=-30 و+90 (بلا مطب/كوبري/بداية لاعب هناك)،
// فجوة صافية 10م. مرور الذكاء لا يستخدمها بعد (لا عقدة منتصف بلوك في
// الرسم، وchooseNextEdge يمنع العكس) — للاعب فقط حتى حزمة القوس/الأولوية.

export const MEDIAN = Object.freeze({
  avenueX: 0,        // المحور الرأسي البايلوت
  width: 2.4,        // متر، x في [-1.2, +1.2]
  height: 0.18,      // زي ارتفاع الرصيف
  junctionClear: 12, // أنف الجزيرة من مركز التقاطع
  uTurnGap: 10,      // فجوة صافية بين أنفين عند الفتحة
  uTurnAt: Object.freeze([-30, 90]),
  minSegment: 8,     // أقصر قطعة تستاهل جزيرة
});

/**
 * خطة الجزيرة من مراكز الشوارع: قطعة بين كل تقاطعين متتاليين على المحور،
 * تُقص عند فتحات اليوتيرن الواقعة داخلها بباقٍ >= minSegment على الجانبين.
 * حتمية وبلا rnd. ترجع { segments, openings } بإحداثيات عالمية.
 */
export function planMedian(roadCenters, opts = {}) {
  const cfg = { ...MEDIAN, ...opts };
  const centers = [...new Set((Array.isArray(roadCenters) ? roadCenters : [])
    .filter(Number.isFinite))].sort((a, b) => a - b);
  const half = cfg.width / 2, gapHalf = cfg.uTurnGap / 2;
  const segments = [], openings = [];
  const pushSeg = (z0, z1) => {
    if (z1 - z0 < cfg.minSegment) return;
    segments.push({
      x: cfg.avenueX, z0, z1, length: z1 - z0,
      minX: cfg.avenueX - half, maxX: cfg.avenueX + half, minZ: z0, maxZ: z1,
    });
  };
  for (let j = 0; j < centers.length - 1; j++) {
    let z0 = centers[j] + cfg.junctionClear;
    const z1 = centers[j + 1] - cfg.junctionClear;
    if (z1 - z0 < cfg.minSegment) continue;
    const cuts = cfg.uTurnAt
      .filter(z => z - gapHalf - z0 >= cfg.minSegment && z1 - (z + gapHalf) >= cfg.minSegment)
      .sort((a, b) => a - b);
    for (const z of cuts) {
      pushSeg(z0, z - gapHalf);
      openings.push({ x: cfg.avenueX, z, z0: z - gapHalf, z1: z + gapHalf });
      z0 = z + gapHalf;
    }
    pushSeg(z0, z1);
  }
  return { cfg, segments, openings };
}

/** فحص خطة جزيرة ضد مراكز الشوارع؛ يرجع قائمة انتهاكات (فاضية = سليمة). */
export function validateMedian(plan, roadCenters, laneOffset = 3.4) {
  const violations = [];
  const { cfg, segments, openings } = plan || {};
  if (!cfg || !Array.isArray(segments) || !Array.isArray(openings))
    return ['خطة ناقصة'];
  // عرض الجزيرة + نصف جسم عربية (0.9) لازم يفضل جوه مركز الحارة
  if (cfg.width / 2 + 0.9 >= laneOffset)
    violations.push(`عرض ${cfg.width} يزحم حارة ${laneOffset}`);
  const centers = (Array.isArray(roadCenters) ? roadCenters : []).filter(Number.isFinite);
  const sorted = [...segments].sort((a, b) => a.z0 - b.z0);
  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    if (s.z1 - s.z0 < cfg.minSegment) violations.push(`قطعة قصيرة ${s.z0}..${s.z1}`);
    for (const c of centers)
      if (s.z0 < c + cfg.junctionClear && s.z1 > c - cfg.junctionClear)
        violations.push(`قطعة ${s.z0}..${s.z1} تدخل خلوص تقاطع ${c}`);
    if (i && s.z0 < sorted[i - 1].z1) violations.push(`تداخل قطع عند ${s.z0}`);
    for (const o of openings)
      if (s.z0 < o.z1 && s.z1 > o.z0) violations.push(`قطعة تسد فتحة ${o.z}`);
  }
  for (const o of openings) {
    if (Math.abs((o.z1 - o.z0) - cfg.uTurnGap) > 1e-9)
      violations.push(`فتحة ${o.z} عرضها ${o.z1 - o.z0} لا ${cfg.uTurnGap}`);
    if (!cfg.uTurnAt.includes(o.z)) violations.push(`فتحة غير معلنة عند ${o.z}`);
    for (const c of centers)
      if (Math.abs(o.z - c) < cfg.junctionClear + cfg.uTurnGap / 2)
        violations.push(`فتحة ${o.z} ملزوقة في تقاطع ${c}`);
  }
  return violations;
}
