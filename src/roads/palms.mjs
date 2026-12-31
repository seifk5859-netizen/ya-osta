// src/roads/palms.mjs — تمارا: حارس مواضع النخل + تنويع حتمي.
// بيانات نقية قابلة للاختبار بلا THREE/DOM؛ الرسم في src/city/city.mjs.
// المشكلة (تدقيق 01/02/04): نخل الشوارع عند x=c+8.2 وشبكة زرع 36م لا
// تحترم شبكة الطرق 60م، فوقع 9 في نطاق زيبرا و13 على أسفلت طرق عرضية.
// الحارس لا يستهلك rnd() (حتى لا تنزاح خريطة المدينة): يرحّل النخلة
// المخالفة على محور z لركن رصيف صافٍ، أو يحذفها إن فشل كل ترحيل.
// التنويع بهاش من الإحداثيات: نفس النخلة نفس الشكل كل تحميل، وإضافة
// نخلة لا تغيّر الباقي.

export const PALMS = Object.freeze({
  roadHalf: 7,        // نصف عرض الطريق (ROAD_W=14 في city.mjs)
  zebraInner: 7.3,    // نطاق الزيبرا من مركز التقاطع: 7.3..10.7 (markings.mjs حزمة q)
  zebraOuter: 10.7,   // كان 9.9 قبل تعميق النطاق لـ3.4م
  zebraHalfSpan: 6.3, // امتداد الزيبرا عرضيًا: 11 خطًا × pitch1.2 + 0.6 = 12.6/2 (كان 5.9)
  zebraClear: 2.0,    // خلوص مركز النخلة عن مغلّف نطاق الزيبرا
  stopAt: 12.2,       // خط التوقف من مركز التقاطع (markings stopOffset، كان 10.6)
  stopClear: 1.0,     // خلوص عن خط التوقف
  cornerZ: 8.6,       // هدف الترحيل: |z-cz| عند ركن الرصيف
  medianHalf: 1.2,    // جزيرة x=0 بعرض 2.4 (median.mjs)
  uTurnAt: Object.freeze([-30, 90]),
  uTurnHalf: 5,       // نصف فجوة اليوتيرن الصافية
  trunkR: 0.3,        // نصف قطر مصدّم الجذع
  minSpacing: 6,      // أدنى مسافة بين نخلتين بعد الترحيل
  pierX: -60,         // محور جسر الكورنيش: لا نخلة في مدخله
  pierClear: 4,
});

/** هاش حتمي 0..1 من إحداثيات مكمّمة للسنتيمتر + قناة salt مستقلة. */
export function palmHash01(x, z, salt = 0) {
  let h = Math.imul(Math.round(x * 100) | 0, 374761393)
        ^ Math.imul(Math.round(z * 100) | 0, 668265263)
        ^ Math.imul((salt | 0) + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * تنويع نخلة واحدة من موضعها فقط: ارتفاع/سُمك/ميلان/دوران تاج/عدد
 * سعف وطولها وتدلّيها ولونا السعف والجذع. النطاقات محافظة حتى لا
 * يخترق السعف واجهة أكثر مما هو حاصل أصلًا (امتداد ~2.85م).
 */
export function palmVariation(x, z) {
  const h = s => palmHash01(x, z, s);
  const tri = (h(1) + h(2)) / 2; // مثلثي: أغلب النخل قرب المتوسط
  return {
    heightScale: 0.82 + tri * 0.38,          // جذع 4.9..7.2م (الأصل 6)
    trunkScale: 0.85 + h(3) * 0.35,
    lean: h(4) * h(4) * 0.075,               // 0..4.3°، أغلبها شبه قائم
    leanDir: h(5) * Math.PI * 2,
    crownYaw: h(6) * Math.PI * 2,
    fronds: 6 + Math.floor(h(7) * 4),        // 6..9 (الأصل 7 للكل)
    frondScale: 0.88 + h(8) * 0.26,
    droop: 1.02 + h(9) * 0.28,              // زاوية تدلّي السعفة rad
    frondTint: h(10),                        // مزج أخضر غامق..فاتح
    dry: h(11) < 0.08,                       // ~8% سعف زيتوني جاف
    trunkTint: h(12),
    dates: h(13) < 0.75,                     // عنقودا تمر لثلاثة أرباع النخل
  };
}

const rectDist = (x, z, r) => {
  const dx = Math.max(r.minX - x, 0, x - r.maxX);
  const dz = Math.max(r.minZ - z, 0, z - r.maxZ);
  return Math.hypot(dx, dz);
};

/** مستطيلات الزيبرا وخطوط التوقف لكل تقاطع (نفس هندسة index). */
function crossingRects(centers) {
  const zebras = [], stops = [];
  const edge = Math.max(...centers.map(Math.abs));
  for (const cx of centers) for (const cz of centers) for (const side of [-1, 1]) {
    // لا عبور/خط توقف خارجي عند حواف المدينة الأربع (مرآة markings حزمة r):
    // النطاق الخارجي بره نهاية الأسفلت ±187 (شمالًا كورنيش/بحر).
    // min/max مطبّعة: side=-1 كان يقلب المستطيل فيفسد rectDist.
    const lo = Math.min(side * PALMS.zebraInner, side * PALMS.zebraOuter);
    const hi = Math.max(side * PALMS.zebraInner, side * PALMS.zebraOuter);
    if (!(cz === -edge && side === -1) && !(cz === edge && side === 1)) {
      zebras.push({ minX: cx - PALMS.zebraHalfSpan, maxX: cx + PALMS.zebraHalfSpan,
        minZ: cz + lo, maxZ: cz + hi });
      stops.push({ minX: cx + side * 3.1 - 2.8, maxX: cx + side * 3.1 + 2.8,
        minZ: cz + side * PALMS.stopAt - 0.225, maxZ: cz + side * PALMS.stopAt + 0.225 });
    }
    if (!(cx === -edge && side === -1) && !(cx === edge && side === 1)) {
      zebras.push({ minX: cx + lo, maxX: cx + hi,
        minZ: cz - PALMS.zebraHalfSpan, maxZ: cz + PALMS.zebraHalfSpan });
      stops.push({ minX: cx + side * PALMS.stopAt - 0.225, maxX: cx + side * PALMS.stopAt + 0.225,
        minZ: cz - side * 3.1 - 2.8, maxZ: cz - side * 3.1 + 2.8 });
    }
  }
  return { zebras, stops };
}

/** أسباب مخالفة موضع نخلة واحدة (فاضية = صالح). */
export function palmViolations(p, roadCenters) {
  const centers = (Array.isArray(roadCenters) ? roadCenters : []).filter(Number.isFinite);
  if (!Number.isFinite(p?.x) || !Number.isFinite(p?.z)) return ['إحداثيات فاسدة'];
  const { x, z } = p, out = [];
  const inCity = z > -188; // جنوب ذلك بلاطة كورنيش/بحر
  if (inCity) {
    for (const c of centers) {
      if (Math.abs(x - c) < PALMS.roadHalf + PALMS.trunkR)
        out.push(`على أسفلت طريق رأسي x=${c}`);
      if (Math.abs(z - c) < PALMS.roadHalf + PALMS.trunkR && Math.abs(x) <= 187)
        out.push(`على أسفلت طريق أفقي z=${c}`);
    }
    if (Math.abs(x) < PALMS.medianHalf + PALMS.trunkR && Math.abs(z) < 187)
      out.push('على الجزيرة الوسطى x=0');
    for (const u of PALMS.uTurnAt)
      if (Math.abs(x) < PALMS.zebraInner && Math.abs(z - u) < PALMS.uTurnHalf + PALMS.trunkR)
        out.push(`في فتحة يوتيرن z=${u}`);
  } else if (Math.abs(x - PALMS.pierX) < PALMS.pierClear) {
    out.push('في مدخل جسر الكورنيش');
  }
  if (centers.length) {
    const { zebras, stops } = crossingRects(centers);
    if (zebras.some(r => rectDist(x, z, r) < PALMS.zebraClear))
      out.push('داخل نطاق زيبرا أو خلوصه');
    if (stops.some(r => rectDist(x, z, r) < PALMS.stopClear))
      out.push('قرب خط توقف');
  }
  return out;
}

/**
 * حارس المواضع: يمرّر الصالح كما هو، ويرحّل المخالف على z لركن رصيف
 * صافٍ حول أقرب تقاطع (أو على x لنخلة مدخل الجسر)، ويحذف من لا يجد
 * موضعًا. ترجع { palms, moved, dropped }؛ النخل المرحّل يحمل movedFrom.
 */
export function guardPalms(palms, roadCenters) {
  const centers = (Array.isArray(roadCenters) ? roadCenters : []).filter(Number.isFinite);
  const kept = [];
  let moved = 0, dropped = 0;
  const spaced = p => kept.every(q => Math.hypot(p.x - q.x, p.z - q.z) >= PALMS.minSpacing);
  const ok = p => palmViolations(p, centers).length === 0 && spaced(p);
  for (const p of Array.isArray(palms) ? palms : []) {
    if (!Number.isFinite(p?.x) || !Number.isFinite(p?.z)) { dropped++; continue; }
    // الصالح أصلًا يبقى مكانه حتى لو جاره قريب (حلقات الميادين)؛
    // شرط التباعد على مرشحات الترحيل فقط حتى لا نخلق تزاحمًا جديدًا.
    if (palmViolations(p, centers).length === 0) { kept.push({ x: p.x, z: p.z }); continue; }
    // مرشحات ترحيل حتمية: أركان حول أقرب مركز أفقي، ثم أبعد فأبعد
    const cz = centers.length
      ? centers.reduce((a, c) => Math.abs(c - p.z) < Math.abs(a - p.z) ? c : a)
      : 0;
    const sign = p.z >= cz ? 1 : -1;
    const cands = [];
    for (const d of [PALMS.cornerZ, 12, 14, 17]) // 12 لا 11: عند 11 خلوص الزيبرا 1.92<2 فيفشل دائمًا
      cands.push({ x: p.x, z: cz + sign * d }, { x: p.x, z: cz - sign * d });
    if (p.z <= -188) // نخلة كورنيش: الترحيل على x بعيدًا عن محور الجسر
      cands.unshift({ x: PALMS.pierX + 8, z: p.z }, { x: PALMS.pierX - 8, z: p.z });
    const hit = cands.find(ok);
    if (hit) { kept.push({ ...hit, movedFrom: { x: p.x, z: p.z } }); moved++; }
    else dropped++;
  }
  return { palms: kept, moved, dropped };
}

/** فحص خطة نخل كاملة؛ قائمة انتهاكات عربية (فاضية = سليمة). */
export function validatePalms(palms, roadCenters) {
  if (!Array.isArray(palms)) return ['خطة نخل ناقصة'];
  const violations = [];
  palms.forEach((p, i) => {
    for (const r of palmViolations(p, roadCenters))
      violations.push(`نخلة ${i} (${p?.x?.toFixed?.(1)},${p?.z?.toFixed?.(1)}) ${r}`);
    const v = palmVariation(p?.x, p?.z);
    if (!(v.heightScale >= 0.8 && v.heightScale <= 1.22)) violations.push(`نخلة ${i} ارتفاع بره النطاق`);
    if (!(v.fronds >= 6 && v.fronds <= 9)) violations.push(`نخلة ${i} عدد سعف بره النطاق`);
    for (let j = i + 1; j < palms.length; j++)
      if (Math.hypot(p.x - palms[j].x, p.z - palms[j].z) < 3)
        violations.push(`نخلتان متلاصقتان ${i}/${j}`);
  });
  return violations;
}
