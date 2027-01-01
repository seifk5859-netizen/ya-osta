// مسكات البطل: وضعيات أصابع + IK ذراع — حساب خالص بلا رسم، عشان مختار
// يوصله على أي هيكل شخصية من غير ما الشريحة تلمس index.html.
// كل الأطوال بالمتر وبمقاس إنسان بالغ واقعي (~1.72م):
// عضد 0.29 + ساعد 0.26 (كوع→رسغ) + يد 0.18 (رسغ→طرف إصبع) = 0.73م
// من الكتف لطرف الإصبع ≈ 44% من الطول، وهي النسبة التشريحية المعتادة.
// تنبيه عقد: `hand` في حلول IK هي مفصل الرسغ، لا طرف الإصبع؛ طرف
// الإصبع = الرسغ + ARM.hand في اتجاه المسكة الذي يحدده المضيف.
export const ARM = Object.freeze({ upper: 0.29, fore: 0.26, hand: 0.18 }); // نفس عظام person.mjs: كتف→كوع→رسغ→يد

// حدود مفاصل تشريحية بالراديان، مصدر واحد لكل الحلول تحت.
export const JOINT_LIMITS = Object.freeze({
  elbowFlexionMin: 10 * Math.PI / 180,  // لا فرط امتداد: الكوع لا يستقيم كليًا تحت حمل
  elbowFlexionMax: 145 * Math.PI / 180, // أقصى ثني كوع واقعي
  wrist: 0.8,                           // ثني/بسط رسغ محافظ (~46°)
  wristDeviationUlnar: 0.61,            // r84 انحراف زناري ~35°
  wristDeviationRadial: -0.35,          // r84 انحراف كعبري ~-20°
  thumbOpposition: 1.0,                 // معارضة إبهام CMC (~57°)
});

// انحناء كل إصبع 0..1 (0 مفرود، 1 مقبوض كليًا) + انتشار + معارضة إبهام
// (دوران قاعدة الإبهام ليواجه الأصابع؛ بلا معارضة يبدو الإبهام مثنيًا في
// مستوى الأصابع نفسه وهو ما لا يفعله إبهام حقيقي في أي مسكة).
export const GRIP_POSES = {
  none:     { thumb: 0.15, index: 0.15, middle: 0.18, ring: 0.22, pinky: 0.26, spread: 0.08, wrist: 0.00, opposition: 0.12 } /* r247 شلال راحة وانتشار 9.2 درجة كان مروحة */, /* r224 خنصر راحة 114 درجة: شلال راحة واقعي 70-90 */
  phone:    { thumb: 0.30, index: 0.18, middle: 0.20, ring: 0.24, pinky: 0.38, spread: 0.10, wrist: 0.00, opposition: 0.65 } /* r247 معارضة 48.7 درجة وIP 29 لا تلامس اللبة الشاشة */, /* r224 رسغ مثني 20 درجة وأصابع تحفر في ظهر مسطح وإبهام خطاف 39 درجة: رسغ بسط خفيف وأصابع أفرود */ // أصابع مفرودة خلف ظهر مسطح (انحناء .5 كان يلف 127° كقبضة ويخترق الظهر)؛ خنصر تحت القاعدة أكثر
  door:     { thumb: 0.40, index: 0.58, middle: 0.62, ring: 0.66, pinky: 0.70, spread: 0.06, wrist: 0.05, opposition: 0.40 } /* r247 خطاف باب كان قبضة 217 درجة */, // خطاف أصابع خلف مقبض باب والإبهام فوقه، لا معارضة قبضة كاملة
  steering: { thumb: 0.35, index: 0.68, middle: 0.72, ring: 0.75, pinky: 0.78, spread: 0.05, wrist: 0.00, opposition: 0.40 } /* r247 خنصر أقل من بنصر يكسر الشلال وإبهام 9-3 ممدود لا IP50 */,
  gear:     { thumb: 0.38, index: 0.58, middle: 0.62, ring: 0.66, pinky: 0.68, spread: 0.08, wrist: 0.22, opposition: 0.50 } /* r247 كف فوق مقبض يحتاج بسط رسغ لا ثني */,
  bag:      { thumb: 0.50, index: 0.50, middle: 0.55, ring: 0.60, pinky: 0.65, spread: 0.02, wrist: 0.08, opposition: 0.60 } /* r247 إبهام جركن غير مقفل والحلقة تنزلق */, /* r219 قبضة جركن كانت قبضة مغلقة 255 درجة لا خطاف حمل */
  tray:     { thumb: 0.30, index: 0.12, middle: 0.08, ring: 0.12, pinky: 0.16, spread: 0.52, wrist: 0.38, opposition: 0.42 } /* r247 خنصر صينية يخترق وانتشار 9.9 درجة/فجوة تحت حمل */,
  key:      { thumb: 0.30, index: 0.28, middle: 0.30, ring: 0.45, pinky: 0.52, spread: 0.04, wrist: 0.05, opposition: 0.78 }, /* r224 بنصر/خنصر قرصة 199/217 درجة أطراف مغروسة في الكف */ // r85 قرصة ثلاثية: إبهام مقابل سبابة/وسطى وبنصر/خنصر مثنيان بعيدًا عن القفل
  // r131: قبضة جادون موتوسيكل — أصابع ملفوفة على قبضة مطاطية
  // (~32مم) والإبهام تحتها، رسغ مبسوط قليلًا فوق الجادون؛
  // وحزام ميكروباص معلّق — خطاف أصابع داخل الحلقة وإبهام ساند.
  motorcycle: { thumb: 0.45, index: 0.72, middle: 0.76, ring: 0.79, pinky: 0.82, spread: 0.03, wrist: 0.15, opposition: 0.42 },
  strap:      { thumb: 0.50, index: 0.62, middle: 0.68, ring: 0.72, pinky: 0.76, spread: 0.08, wrist: 0.22, opposition: 0.55 } /* r247 خنصر حزام 230 درجة قبضة مغلقة لا خطاف */,
};

for (const p of Object.values(GRIP_POSES)) Object.freeze(p); Object.freeze(GRIP_POSES); // جداول مجمدة: عبث خارجي لا يغير كل النسخ
// اصطلاح الرسغ: موجب = بسط (ظهر اليد للخلف/لأعلى كحمل صينية)، سالب = ثني (كموبايل). spread = مروحة كلية 0..1.
// وضعية حسب حجم الشيء: سمك أنبوب الطارة (لا نصف قطرها: أصابع تلف حول
// الأنبوب لا حول محيط الطارة) ومقاس مقبض الفتيس/الباب وسمك الموبايل.
export function poseFor(name, object = {}) {
  const base = { ...(Object.hasOwn(GRIP_POSES, name) ? GRIP_POSES[name] : GRIP_POSES.none) };
  const o = (object && typeof object === 'object') ? object : {};
  const scaleFingers = f => { for (const k of FINGER_KEYS) base[k] = Math.min(1, Math.max(0, base[k] * f)); base.thumb = Math.min(1, Math.max(0, base.thumb * Math.sqrt(f))); base.opposition = Math.min(1, Math.max(0, base.opposition * Math.sqrt(f))); }; // r73 شيء أكبر = معارضة أقل لا أكثر // إبهام/معارضة يتحركان مع حجم الشيء لا فجوة 95°
  if (name === 'steering' && Number.isFinite(o.rimThickness)) scaleFingers(Math.min(1.15, Math.max(0.75, Math.sqrt(0.032 / Math.min(0.06, Math.max(0.016, o.rimThickness)))))); // أنبوب 32مم مرجع؛ radius وحده لا يغير لف الأصابع
  if (name === 'door' && Number.isFinite(o.handleDiameter)) scaleFingers(Math.min(1.15, Math.max(0.75, Math.sqrt(0.028 / Math.min(0.06, Math.max(0.014, o.handleDiameter))))));
  if (name === 'gear' && Number.isFinite(o.knobDiameter)) scaleFingers(Math.min(1.2, Math.max(0.7, 0.045 / Math.min(0.09, Math.max(0.02, o.knobDiameter)))));
  if (name === 'bag' && Number.isFinite(o.handleDiameter)) scaleFingers(Math.min(1.15, Math.max(0.7, Math.sqrt(0.03 / Math.min(0.08, Math.max(0.012, o.handleDiameter)))))); // r69 مقاس يد شنطة/جركن يغيّر القبضة
  if (name === 'tray' && Number.isFinite(o.width)) { base.spread = Math.min(1, Math.max(0.3, o.width / 0.45)); } // r69 صينية أعرض = أصابع أفرق
  if (name === 'key' && Number.isFinite(o.headThickness)) { const f = Math.min(1.18, Math.max(0.78, Math.sqrt(0.006 / Math.min(0.018, Math.max(0.002, o.headThickness)))));
    base.index = Math.min(1, base.index * f); base.middle = Math.min(1, base.middle * f);
    base.thumb = Math.min(1, base.thumb * Math.sqrt(f)); base.opposition = Math.min(0.97, base.opposition * Math.sqrt(f)); } // r85 بنصر/خنصر إخلاء لا التفاف: لا يتحجمان بسمك الرأس
  if (name === 'motorcycle' && Number.isFinite(o.gripDiameter)) scaleFingers(Math.min(1.15, Math.max(0.75, Math.sqrt(0.032 / Math.min(0.06, Math.max(0.016, o.gripDiameter)))))); // قبضة 32مم مرجع زي أنبوب الطارة
  if (name === 'strap' && Number.isFinite(o.strapWidth)) scaleFingers(Math.min(1.1, Math.max(0.8, Math.sqrt(0.025 / Math.min(0.05, Math.max(0.012, o.strapWidth)))))); // حزام أعرض = خطاف أفتح
  if (name === 'phone' && Number.isFinite(o.thickness)) scaleFingers(Math.min(1.15, Math.max(0.75, Math.sqrt(0.008 / Math.min(0.03, Math.max(0.004, o.thickness)))))); // سقف 1.3: موبايل سميك لا يحوّل الأصابع لقبضة
  if (!Number.isFinite(base.wristDeviation)) base.wristDeviation = 0; /* r275 عقد وضعية موحّد: غياب المفتاح كان NaN في الباب وقفزة انحراف في الانتقالات */
  return base;
}
const clamp01 = (v) => v === Infinity ? 1 : v === -Infinity ? 0 : Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0)); // blendGrip(Infinity) نهاية لا بداية
const smooth = (t) => t * t * (3 - 2 * t); // smoothstep: بداية ونهاية بلا سرعة مفاجئة
const poseOf = (name) => Object.hasOwn(GRIP_POSES, name) ? GRIP_POSES[name] : GRIP_POSES.none;
const POSE_KEYS = [...Object.keys(GRIP_POSES.none), 'wristDeviation']; /* r270 انحراف الرسغ كان يختفي في الانتقالات فتقفز الكف 33مم */
const FINGER_KEYS = ['index', 'middle', 'ring', 'pinky'];
const zeroPose = () => ({ thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0, spread: 0, wrist: 0, opposition: 0, wristDeviation: 0 }); /* r270 */ // نفس ترتيب POSE_KEYS بلا fromEntries/map
const clampPoseValue = (key, v) => key === 'wrist'
  ? Math.min(JOINT_LIMITS.wrist, Math.max(-JOINT_LIMITS.wrist, v)) : clamp01(v);

// انتقال ناعم بين مسكتين: t خارج 0..1 يُقصّ، ومسكة مجهولة ترجع none.
// التخفيف smoothstep لا خطي: الخطي كان يبدأ وينتهي بسرعة ثابتة ثم يقف
// فجأة (قفزة سرعة أصابع عند الطرفين)، والناعم سرعته صفر عند الطرفين.
export function blendGrip(from, to, t) {
  const a = poseOf(from); // toString لا يرث وضعية
  const b = poseOf(to);
  const k = smooth(clamp01(t));
  const out = {};
  for (const key of POSE_KEYS) out[key] = (a[key] ?? 0) + ((b[key] ?? 0) - (a[key] ?? 0)) * k; /* r270 wristDeviation غائب من none */
  return out;
}

// أطوال ذراع آمنة ومدى وصول تشريحي: ثني كوع بين 10° و145°، فلا هدف
// قريب من الصدر يثني الساعد مستحيلًا ولا هدف بعيد يفرط امتداد الكوع.
const armLens = (arm) => { // نسب تشريحية: عضد/ساعد 0.85-1.35 ومجموع 0.45-0.75م، لا ذراع 1.2م
  let L1 = Math.min(0.42, Math.max(0.20, Number.isFinite(arm?.upper) ? arm.upper : ARM.upper));
  let L2 = Math.min(0.38, Math.max(0.18, Number.isFinite(arm?.fore) ? arm.fore : ARM.fore));
  const ratio = L1 / L2; if (ratio > 1.35) L1 = L2 * 1.35; else if (ratio < 0.85) L2 = L1 / 0.85;
  const tot = L1 + L2; if (tot > 0.75 || tot < 0.45) { const k = Math.min(0.75, Math.max(0.45, tot)) / tot; L1 *= k; L2 *= k; } // مجموع معلن 0.45-0.75 منفذ فعلًا
  return { L1, L2 }; };
const reachFor = (L1, L2, flexion) => Math.sqrt(Math.max(0,
  L1 * L1 + L2 * L2 + 2 * L1 * L2 * Math.cos(Math.min(JOINT_LIMITS.elbowFlexionMax, Math.max(JOINT_LIMITS.elbowFlexionMin, flexion))))); // r79 زاوية مقصوصة تشريحيًا: خطوة كبيرة لا تعكس حد المدى وتنسحب اليد 159مم
const reachLimits = (L1, L2) => ({
  min: Math.max(Math.abs(L1 - L2) + 1e-6, reachFor(L1, L2, JOINT_LIMITS.elbowFlexionMax)),
  max: Math.min(L1 + L2 - 1e-6, reachFor(L1, L2, JOINT_LIMITS.elbowFlexionMin)),
});
const sane = (v, d = 0) => Number.isFinite(v) && Math.abs(v) <= 1e6 ? v : d; // 1e308 كان بيطلع NaN رغم وعد بلا NaN

// IK عظمتين في مستوى: shoulder وtarget {x,y}، وpole يحدد جهة الكوع (+1/-1).
// هدف أبعد من مدى الذراع يُقصّ على أقصى امتداد بدل NaN، وهدف عند الكتف
// نفسه يرجع كوعًا مثنيًا آمنًا. يرجع موضع الكوع والرسغ وزاويتي المفصلين
// وثني الكوع وخطأ الوصول صراحة (reached وحده لا يكفي المضيف للقياس).
export function solveArmIK(shoulder, target, pole = 1, arm = ARM) {
  const { L1, L2 } = armLens(arm);
  const sx = sane(shoulder?.x), sy = sane(shoulder?.y);
  let dx = sane(target?.x, sx) - sx;
  let dy = sane(target?.y, sy) - sy;
  let dist = Math.hypot(dx, dy); const origDist = dist;
  const { min: minReach, max: maxReach } = reachLimits(L1, L2);
  if (dist < 1e-9) { dx = 0; dy = -minReach; dist = minReach; } // هدف عند الكتف: رسغ تحت الكتف والكوع يتبع pole، لا عبور جسم
  const clamped = Math.min(maxReach, Math.max(minReach, dist));
  const ux = dx / dist, uy = dy / dist;
  const hand = { x: sx + ux * clamped, y: sy + uy * clamped };
  // قانون جيب التمام: مسافة الكوع على محور الكتف→الرسغ وارتفاعه عنه.
  const a = (L1 * L1 - L2 * L2 + clamped * clamped) / (2 * clamped);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const side = pole < 0 ? -1 : 1;
  const elbow = { x: sx + ux * a - uy * h * side, y: sy + uy * a + ux * h * side };
  const shoulderAngle = Math.atan2(elbow.y - sy, elbow.x - sx); // مطلقة لاتجاه العضد
  const elbowAngle = Math.atan2(hand.y - elbow.y, hand.x - elbow.x); // مطلقة لاتجاه الساعد
  const elbowRelative = Math.atan2(Math.sin(elbowAngle - shoulderAngle), Math.cos(elbowAngle - shoulderAngle)); // نسبية للمفصل: دي اللي تتطبق دورانًا محليًا
  return {
    elbow, hand, wrist: hand,
    shoulderAngle, elbowAngle, elbowRelative,
    elbowFlexion: Math.abs(elbowRelative), // 0 مستقيم، حتى 145° بالقصّ فوق
    reached: origDist <= maxReach && origDist >= minReach, // هدف عند الكتف: الرسغ بعيد عنه فعلًا فلا كذب
    reachError: dist < 1e-9 || origDist < 1e-9 ? minReach : Math.hypot(hand.x - (sx + dx), hand.y - (sy + dy)), // هدف عند الكتف: خطأ حقيقي لا صفر كاذب
    clampedDist: clamped, armUsed: { upper: L1, fore: L2 }, // أطوال مستعملة فعلًا بعد قص النسب: المضيف يكشف فرقها عن هيكله
  };
}

// --- IK ثلاثي الأبعاد: جسم واحد بمفاصل متقاربة ---
// الثنائي وحده لا يكفي الدركسيون: نقطة الطارة في مستوى الطارة، والكتف
// خلفها ~0.44م؛ إسقاط الكتف في مستوى الطارة يجعل الهدف أقرب من أدنى
// مدى فتُطرد اليد عن الطارة سنتيمترات. هنا الكتف والهدف والكوع في فضاء
// واحد، وpoleDir اتجاه يميل له الكوع (أسفل/للخارج/للخلف عادة).
const ZERO3 = Object.freeze({ x: 0, y: 0, z: 0 }), DOWN3 = Object.freeze({ x: 0, y: -1, z: 0 });
const UP3 = Object.freeze({ x: 0, y: 1, z: 0 }), RIGHT3 = Object.freeze({ x: 1, y: 0, z: 0 }), BACK3 = Object.freeze({ x: 0, y: 0, z: 1 });
const FWD3 = Object.freeze({ x: 0, y: 0, z: 1 });
const v3 = (p, d = ZERO3) => ({
  x: sane(p?.x, d.x), y: sane(p?.y, d.y), z: sane(p?.z, d.z),
});
const sub3 = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add3 = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const scale3 = (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len3 = (a) => Math.hypot(a.x, a.y, a.z);
const norm3 = (a, fallback) => { const m = Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(a.z)); if (!(m > 0) || !Number.isFinite(m)) return fallback; const q = scale3(a, 1 / m); return scale3(q, 1 / len3(q)); };
// مركبة اتجاه عمودية على محور، مُطبعة؛ null لو موازٍ للمحور.
const perp3 = (dir, axis) => { // سكالري: كائن واحد راجع بدل 4 صناديق وسيطة
  const dl = len3(dir); if (dl <= 1e-9) return null; // تطبيع أولًا: مقدار pole صغير لا يقلب الكوع فوق الكتف
  const inv = 1 / dl, dx = dir.x * inv, dy = dir.y * inv, dz = dir.z * inv;
  const dot = dx * axis.x + dy * axis.y + dz * axis.z;
  const px = dx - axis.x * dot, py = dy - axis.y * dot, pz = dz - axis.z * dot;
  const pl = Math.hypot(px, py, pz);
  return pl > 1e-6 ? { x: px * (1 / pl), y: py * (1 / pl), z: pz * (1 / pl) } : null;
};
const anyPerp3 = (axis) => perp3(Math.abs(axis.y) < 0.9 ? UP3 : BACK3, axis); // ذراع متدلية: كوع للخلف لا عبر الجسم وقفزة 16سم عند 1مم
// مركبة عمودية سكالرية في out{x,y,z}: true لو وُجدت. نفس حساب perp3 حرفيًا.
const perpInto = (dx0, dy0, dz0, ax, ay, az, out) => {
  const dl = Math.hypot(dx0, dy0, dz0); if (dl <= 1e-9) return false;
  const inv = 1 / dl, dx = dx0 * inv, dy = dy0 * inv, dz = dz0 * inv;
  const dot = dx * ax + dy * ay + dz * az;
  const px = dx - ax * dot, py = dy - ay * dot, pz = dz - az * dot;
  const pl = Math.hypot(px, py, pz); if (pl <= 1e-6) return false;
  out.x = px * (1 / pl); out.y = py * (1 / pl); out.z = pz * (1 / pl); return true;
};

// نواة IK سكالرية في خدش واحد: بروبات الدركسيون (8/فريم) وحلّال الذراع كانا
// يبنيان نتيجة كاملة و6 متجهات لكل حل ويرميان أغلبها. الحساب نفسه حرفيًا،
// والكائنات تُبنى مرة واحدة عند الحاجة للنتيجة الراجعة بس.
const IK_TMP = {}, PERP_A = {}, PERP_B = {};
function ikCore(sx, sy, sz, tx, ty, tz, px, py, pz, arm, prevElbowDir, o) {
  let L1 = Math.min(0.42, Math.max(0.20, Number.isFinite(arm?.upper) ? arm.upper : ARM.upper));
  let L2 = Math.min(0.38, Math.max(0.18, Number.isFinite(arm?.fore) ? arm.fore : ARM.fore));
  const ratio = L1 / L2; if (ratio > 1.35) L1 = L2 * 1.35; else if (ratio < 0.85) L2 = L1 / 0.85;
  const tot = L1 + L2; if (tot > 0.75 || tot < 0.45) { const k = Math.min(0.75, Math.max(0.45, tot)) / tot; L1 *= k; L2 *= k; } // مجموع معلن 0.45-0.75 منفذ فعلًا
  o.L1 = L1; o.L2 = L2;
  o.minReach = Math.max(Math.abs(L1 - L2) + 1e-6, reachFor(L1, L2, JOINT_LIMITS.elbowFlexionMax));
  o.maxReach = Math.min(L1 + L2 - 1e-6, reachFor(L1, L2, JOINT_LIMITS.elbowFlexionMin));
  const dx = tx - sx, dy = ty - sy, dz = tz - sz;
  const origDist = Math.hypot(dx, dy, dz); o.origDist = origDist;
  let ax = 0, ay = -1, az = 0; // هدف عند الكتف: رسغ أسفله
  if (origDist > 1e-9) { const inv = 1 / origDist; ax = dx * inv; ay = dy * inv; az = dz * inv; }
  o.axisX = ax; o.axisY = ay; o.axisZ = az;
  const clamped = Math.min(o.maxReach, Math.max(o.minReach, origDist)); o.clamped = clamped;
  o.handX = sx + ax * clamped; o.handY = sy + ay * clamped; o.handZ = sz + az * clamped;
  const a = (L1 * L1 - L2 * L2 + clamped * clamped) / (2 * clamped);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  // جهة الكوع: من pole، ممزوجة باتجاه الكوع السابق إن وُجد حتى لا ينقلب
  // الكوع فجأة حين يمر محور الذراع قرب اتجاه pole (نقطة انقلاب كلاسيكية).
  const hasPole = perpInto(px, py, pz, ax, ay, az, PERP_A);
  const hasPrev = prevElbowDir ? perpInto(sane(prevElbowDir.x), sane(prevElbowDir.y), sane(prevElbowDir.z), ax, ay, az, PERP_B) : false;
  let ex, ey, ez;
  if (hasPole && hasPrev) {
    const dotAB = PERP_A.x * PERP_B.x + PERP_A.y * PERP_B.y + PERP_A.z * PERP_B.z;
    if (dotAB < -0.999) { let tx = ay * PERP_B.z - az * PERP_B.y, ty = az * PERP_B.x - ax * PERP_B.z, tz = ax * PERP_B.y - ay * PERP_B.x; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl; if (tx * PERP_A.x + ty * PERP_A.y + tz * PERP_A.z < 0) { tx = -tx; ty = -ty; tz = -tz; } const c = Math.cos(0.02), sn = Math.sin(0.02); ex = PERP_B.x * c + tx * sn; ey = PERP_B.y * c + ty * sn; ez = PERP_B.z * c + tz * sn; } // r72 تعاكس تام: دوران حول المحور لا مزج خطي متجمد
    else { const t76 = Math.min(1, Math.max(0, (dotAB + 0.25) / 0.5)); const sm76 = t76 * t76 * (3 - 2 * t76);
      const k76 = 0.08 + (1 / 0.65 - 0.08) * sm76; // r76 وزن مزج متصل عند dotAB=0: فرعان كانا يقفزان بالكوع 174مم في خطوة
      const mx = PERP_B.x + PERP_A.x * k76, my = PERP_B.y + PERP_A.y * k76, mz = PERP_B.z + PERP_A.z * k76;
      const ml = Math.hypot(mx, my, mz);
      if (ml > 1e-9) { const inv = 1 / ml; ex = mx * inv; ey = my * inv; ez = mz * inv; }
      else { ex = PERP_B.x; ey = PERP_B.y; ez = PERP_B.z; } }
  } else if (hasPole) { ex = PERP_A.x; ey = PERP_A.y; ez = PERP_A.z; }
  else if (hasPrev) { ex = PERP_B.x; ey = PERP_B.y; ez = PERP_B.z; }
  else { const k310 = Math.min(1, Math.max(0, (Math.abs(ay) - 0.8) / 0.15)), sm310 = k310 * k310 * (3 - 2 * k310); const d = { x: 0, y: 1 - sm310, z: sm310 }; if (!perpInto(d.x, d.y, d.z, ax, ay, az, PERP_A) && !perpInto(1, 0, 0, ax, ay, az, PERP_A)) perpInto(0, 0, 1, ax, ay, az, PERP_A); /* r343 تجاهل رجوع perpInto كان NaN/كسر عظم من PERP_A قديم */ /* r310 أساس كوع احتياطي كان يبدّل حادًا عند |axis.y|=0.9 فيقفز 298مم */
    ex = PERP_A.x; ey = PERP_A.y; ez = PERP_A.z; }
  o.elbowDirX = ex; o.elbowDirY = ey; o.elbowDirZ = ez;
  o.elbowX = sx + ax * a + ex * h; o.elbowY = sy + ay * a + ey * h; o.elbowZ = sz + az * a + ez * h;
  const interior = Math.acos(Math.min(1, Math.max(-1,
    (L1 * L1 + L2 * L2 - clamped * clamped) / (2 * L1 * L2))));
  o.elbowFlexion = Math.PI - interior;
  o.reached = origDist <= o.maxReach && origDist >= o.minReach;
  o.reachError = Math.hypot(o.handX - tx, o.handY - ty, o.handZ - tz);
  let ux = o.elbowX - sx, uy = o.elbowY - sy, uz = o.elbowZ - sz;
  let ul = Math.hypot(ux, uy, uz);
  o.upperIsAxis = ul <= 1e-9;
  if (!o.upperIsAxis) { const inv = 1 / ul; ux *= inv; uy *= inv; uz *= inv; } else { ux = ax; uy = ay; uz = az; }
  o.upperX = ux; o.upperY = uy; o.upperZ = uz;
  let fx = o.handX - o.elbowX, fy = o.handY - o.elbowY, fz = o.handZ - o.elbowZ;
  ul = Math.hypot(fx, fy, fz);
  o.foreIsAxis = ul <= 1e-9;
  if (!o.foreIsAxis) { const inv = 1 / ul; fx *= inv; fy *= inv; fz *= inv; } else { fx = ax; fy = ay; fz = az; }
  o.foreX = fx; o.foreY = fy; o.foreZ = fz;
  return o;
}
function buildIkResult(o) {
  const axis = { x: o.axisX, y: o.axisY, z: o.axisZ };
  const hand = { x: o.handX, y: o.handY, z: o.handZ };
  return {
    elbow: { x: o.elbowX, y: o.elbowY, z: o.elbowZ }, hand, wrist: hand,
    elbowDir: { x: o.elbowDirX, y: o.elbowDirY, z: o.elbowDirZ }, axis,
    upperDir: o.upperIsAxis ? axis : { x: o.upperX, y: o.upperY, z: o.upperZ },
    foreDir: o.foreIsAxis ? axis : { x: o.foreX, y: o.foreY, z: o.foreZ },
    elbowFlexion: o.elbowFlexion,
    reached: o.reached,
    reachError: o.reachError,
    clampedDist: o.clamped, armUsed: { upper: o.L1, fore: o.L2 },
  };
}
export function solveArmIK3D(shoulder, target, poleDir = DOWN3, arm = ARM, opts = {}) {
  const sx = sane(shoulder?.x), sy = sane(shoulder?.y), sz = sane(shoulder?.z);
  const pole332 = (poleDir && typeof poleDir === 'object' && (sane(poleDir.x, 0) || sane(poleDir.y, 0) || sane(poleDir.z, 0))) ? poleDir : DOWN3; /* r332 poleDir null/{} كان يقلب الكوع 358مم عن الافتراضي لأن DOWN3 يعمل مع undefined بس */
  ikCore(sx, sy, sz, sane(target?.x, sx), sane(target?.y, sy), sane(target?.z, sz),
    sane(pole332.x, 0), sane(pole332.y, 0) /* r343 مكوّن قطب NaN صفر في الحلالين لا -1 خفية */, sane(pole332.z, 0), arm, opts?.prevElbowDir, IK_TMP); /* r310 poleDir جزئي {z:1} كان يملأ y=-1 خفية فيبعد الكوع 162مم */
  return buildIkResult(IK_TMP);
}

// حلّال ذراع ذو ذاكرة: الرسغ يتحرك بسرعة يد واقعية قصوى نحو الهدف بدل
// القفز إليه، والكوع يُشتق كل مرة بأطوال عظم دقيقة (مفاصل لا تنفصل
// أثناء الانتقال) وجهة كوع مستمرة (لا انقلاب). ده اللي يمنع قفزة
// اليد ~8سم حين يعبر الهدف بجوار الكتف في الحل عديم الذاكرة.
// خطأ التتبع يُعلن في targetError بدل إخفائه.
export function createArmSolver(opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const arm = o.arm ?? ARM;
  const maxWristSpeed = Number.isFinite(o.maxWristSpeed)
    ? Math.min(4, Math.max(0.1, o.maxWristSpeed)) : 1.4; // م/ث: سرعة يد ممسكة بشيء، لا سوط
  const maxAxisSpeed = Number.isFinite(o.maxAxisSpeed)
    ? Math.min(12, Math.max(0.2, o.maxAxisSpeed)) : 2.2; // راديان/ث لدوران محور الكتف→الرسغ (سرعة مفصل كتف واقعية)
  const maxElbowDirSpeed = Number.isFinite(o.maxElbowDirSpeed)
    ? Math.min(16, Math.max(0.2, o.maxElbowDirSpeed)) : 3.5; // راديان/ث لجهة الكوع: لا جلدة عند تفرد pole
  const maxElbowFlexionSpeed = Number.isFinite(o.maxElbowFlexionSpeed)
    ? Math.min(12, Math.max(0.2, o.maxElbowFlexionSpeed)) : 3.5; // راديان/ث لثني الكوع نفسه، لا جلدة قرب الاستقامة
  let wrist = null, elbowDir = null, prevShoulder = null, prevTarget = null;
  const flexionFor = (L1, L2, r) => Math.PI - Math.acos(Math.min(1, Math.max(-1,
    (L1 * L1 + L2 * L2 - r * r) / (2 * L1 * L2))));
  return {
    update(shoulder, target, dt, poleDir = o.pole ?? DOWN3) {
      const s = v3(shoulder);
      const tx = sane(target?.x, s.x), ty = sane(target?.y, s.y), tz = sane(target?.z, s.z);
      // أطوال/مدى من نواة IK نفسها لاحقًا؛ هنا نحتاجها قبلها فتُحسب بلا كائنات وسيطة
      let L1 = Math.min(0.42, Math.max(0.20, Number.isFinite(arm?.upper) ? arm.upper : ARM.upper));
      let L2 = Math.min(0.38, Math.max(0.18, Number.isFinite(arm?.fore) ? arm.fore : ARM.fore));
      const ratio = L1 / L2; if (ratio > 1.35) L1 = L2 * 1.35; else if (ratio < 0.85) L2 = L1 / 0.85;
  const tot = L1 + L2; if (tot > 0.75 || tot < 0.45) { const k = Math.min(0.75, Math.max(0.45, tot)) / tot; L1 *= k; L2 *= k; } // مجموع معلن 0.45-0.75 منفذ فعلًا
      const minReach = Math.max(Math.abs(L1 - L2) + 1e-6, reachFor(L1, L2, JOINT_LIMITS.elbowFlexionMax));
      const maxReach = Math.min(L1 + L2 - 1e-6, reachFor(L1, L2, JOINT_LIMITS.elbowFlexionMin));
      const dx = tx - s.x, dy = ty - s.y, dz = tz - s.z, dist = Math.hypot(dx, dy, dz);
      let ax = 0, ay = -1, az = 0;
      if (dist > 1e-9) { const inv = 1 / dist; ax = dx * inv; ay = dy * inv; az = dz * inv; }
      else if (wrist) { const rx = wrist.x - s.x, ry = wrist.y - s.y, rz = wrist.z - s.z;
        const rl = Math.hypot(rx, ry, rz);
        if (rl > 1e-9) { const inv = 1 / rl; ax = rx * inv; ay = ry * inv; az = rz * inv; } }
      const clampD = Math.min(maxReach, Math.max(minReach, dist));
      const desX = s.x + ax * clampD, desY = s.y + ay * clampD, desZ = s.z + az * clampD;
      const step = dt === Infinity ? 0.5 : (dt === undefined || Number.isNaN(dt)) ? 1/60 /* r354 dt محذوف كان يجمد اليد 147مم عن الطارة */ : Number.isFinite(dt) ? Math.min(0.5, Math.max(0, dt)) : 0;
      const wristBefore = wrist;
      const rigidMove = wrist && prevShoulder && prevTarget
        && Math.hypot((s.x - prevShoulder.x) - (tx - prevTarget.x), (s.y - prevShoulder.y) - (ty - prevTarget.y), (s.z - prevShoulder.z) - (tz - prevTarget.z)) < 1e-4; // r67 سماحية 1نانومتر: float32 عالمية تفصل اليد 0.95م عن الطارة
      if (rigidMove) { // حركة جسم صلبة مشتركة بس: ميلان كتف وحده لا يجر الرسغ عن هدف ثابت ولا قفزة dt=0
        wrist = { x: wrist.x + (s.x - prevShoulder.x), y: wrist.y + (s.y - prevShoulder.y), z: wrist.z + (s.z - prevShoulder.z) };
        const rx = wrist.x - s.x, ry = wrist.y - s.y, rz = wrist.z - s.z, r0 = Math.hypot(rx, ry, rz);
        if (r0 > 1e-9 && (r0 > maxReach || r0 < minReach)) {
          const k = Math.min(maxReach, Math.max(minReach, r0)) / r0;
          wrist = { x: s.x + rx * k, y: s.y + ry * k, z: s.z + rz * k };
        }
      }
      const prevWrist = wrist;
      if (!wrist) wrist = { x: desX, y: desY, z: desZ }; // أول إطار: تهيئة لا قفزة من العدم
      else {
        const cap = maxWristSpeed * step;
        const moveLen = Math.hypot(desX - wrist.x, desY - wrist.y, desZ - wrist.z);
        // اتجاها الرسغ/الهدف المُطبَّعان باحتياطي المحور، سكالريًا
        let n1x = wrist.x - s.x, n1y = wrist.y - s.y, n1z = wrist.z - s.z;
        let nl = Math.hypot(n1x, n1y, n1z);
        if (nl > 1e-9) { const inv = 1 / nl; n1x *= inv; n1y *= inv; n1z *= inv; } else { n1x = ax; n1y = ay; n1z = az; }
        let n2x = desX - s.x, n2y = desY - s.y, n2z = desZ - s.z;
        nl = Math.hypot(n2x, n2y, n2z);
        if (nl > 1e-9) { const inv = 1 / nl; n2x *= inv; n2y *= inv; n2z *= inv; } else { n2x = ax; n2y = ay; n2z = az; }
        const axisAngle = Math.acos(Math.min(1, Math.max(-1, n1x * n2x + n1y * n2y + n1z * n2z)));
        const flexionSnap = Math.abs(flexionFor(L1, L2, Math.hypot(desX - s.x, desY - s.y, desZ - s.z))
          - flexionFor(L1, L2, Math.hypot(wrist.x - s.x, wrist.y - s.y, wrist.z - s.z)));
        if (moveLen <= cap && axisAngle <= maxAxisSpeed * step && flexionSnap <= maxElbowFlexionSpeed * step)
          wrist = { x: desX, y: desY, z: desZ }; // الالتقاط المباشر لا يتجاوز سرعة محور ولا ثني كوع
        else {
          // حركة كروية حول الكتف (اتجاه + نصف قطر) لا ديكارتية: الخط
          // المستقيم قرب الكتف يمر بالتفرد فينقلب الاتجاه ويقفز الرسغ،
          // والقوس حول الكتف يبقي الخطوة محدودة والمسافة داخل المدى.
          const relX = wrist.x - s.x, relY = wrist.y - s.y, relZ = wrist.z - s.z;
          const r0 = Math.max(minReach, Math.min(maxReach, Math.hypot(relX, relY, relZ)));
          let d0x = relX, d0y = relY, d0z = relZ; nl = Math.hypot(d0x, d0y, d0z);
          if (nl > 1e-9) { const inv = 1 / nl; d0x *= inv; d0y *= inv; d0z *= inv; } else { d0x = ax; d0y = ay; d0z = az; }
          const relDX = desX - s.x, relDY = desY - s.y, relDZ = desZ - s.z, rD = Math.hypot(relDX, relDY, relDZ);
          let dDx = relDX, dDy = relDY, dDz = relDZ; nl = Math.hypot(dDx, dDy, dDz);
          if (nl > 1e-9) { const inv = 1 / nl; dDx *= inv; dDy *= inv; dDz *= inv; } else { dDx = d0x; dDy = d0y; dDz = d0z; }
          const cosA = Math.min(1, Math.max(-1, d0x * dDx + d0y * dDy + d0z * dDz));
          const angle = Math.acos(cosA), arc = angle * r0, radial = Math.abs(rD - r0);
          const budget = Math.max(1e-9, Math.hypot(arc, radial)); // ميزانية إقليدية: قطرية لا تتأخر 22%
          const turn = Math.min(angle, (cap * arc / budget) / r0, maxAxisSpeed * step);
          const flex0 = flexionFor(L1, L2, r0), rFlexLo = reachFor(L1, L2, flex0 + maxElbowFlexionSpeed * step), rFlexHi = reachFor(L1, L2, flex0 - maxElbowFlexionSpeed * step);
          const r1 = Math.min(rFlexHi, Math.max(rFlexLo, r0 + Math.sign(rD - r0) * Math.min(radial, cap * radial / budget))); // قص شعاعي تام: تقريب خطي كان يخترق سقف الثني 4-9% // قرب الاستقامة: شعاعي صغير يعني ثنيًا ضخمًا فيُحدّ بالمعدل الزاوي
          let d1x = d0x, d1y = d0y, d1z = d0z;
          if (turn > 1e-9) {
            // محور الدوران: عمودي على الاتجاهين؛ عند التعاكس التام يدور
            // حول جهة الكوع فلا يختار جهة عشوائية كل إطار
            let rAx = d0y * dDz - d0z * dDy, rAy = d0z * dDx - d0x * dDz, rAz = d0x * dDy - d0y * dDx;
            if (Math.hypot(rAx, rAy, rAz) < 1e-6) {
              if (elbowDir) { rAx = elbowDir.x; rAy = elbowDir.y; rAz = elbowDir.z; }
              else { perpInto(Math.abs(d0y) < 0.9 ? 0 : 1, Math.abs(d0y) < 0.9 ? 1 : 0, 0, d0x, d0y, d0z, PERP_A);
                rAx = PERP_A.x; rAy = PERP_A.y; rAz = PERP_A.z; }
            }
            nl = Math.hypot(rAx, rAy, rAz);
            if (nl > 1e-9) { const inv = 1 / nl; rAx *= inv; rAy *= inv; rAz *= inv; }
            else { perpInto(Math.abs(d0y) < 0.9 ? 0 : 1, Math.abs(d0y) < 0.9 ? 1 : 0, 0, d0x, d0y, d0z, PERP_A);
              rAx = PERP_A.x; rAy = PERP_A.y; rAz = PERP_A.z; }
            const cX = rAy * d0z - rAz * d0y, cY = rAz * d0x - rAx * d0z, cZ = rAx * d0y - rAy * d0x;
            const cosT = Math.cos(turn), sinT = Math.sin(turn);
            const kRot = (rAx * d0x + rAy * d0y + rAz * d0z) * (1 - cosT);
            let mx = d0x * cosT + cX * sinT + rAx * kRot;
            let my = d0y * cosT + cY * sinT + rAy * kRot;
            let mz = d0z * cosT + cZ * sinT + rAz * kRot;
            nl = Math.hypot(mx, my, mz);
            if (nl > 1e-9) { const inv = 1 / nl; d1x = mx * inv; d1y = my * inv; d1z = mz * inv; }
          }
          const rClamp = Math.min(maxReach, Math.max(minReach, r1));
          wrist = { x: s.x + d1x * rClamp, y: s.y + d1y * rClamp, z: s.z + d1z * rClamp };
        }
      }
      if (prevWrist) { const ddx = wrist.x - prevWrist.x, ddy = wrist.y - prevWrist.y, ddz = wrist.z - prevWrist.z;
        const dl = Math.hypot(ddx, ddy, ddz), capG = maxWristSpeed * step;
        if (dl > capG) { const k = capG / dl;
          wrist = { x: prevWrist.x + ddx * k, y: prevWrist.y + ddy * k, z: prevWrist.z + ddz * k }; } } // حد سرعة عالمي: حركة كتف لا تجرّ الرسغ فوق الحد ولا قفزة dt=0
      if (prevWrist && step > 0) { // r69 ميلان كتف لا يخترق سقف ثني الكوع: نصف قطر الرسغ مقصوص بثني السابق ± السقف
        const pr = Math.hypot(wristBefore.x - (prevShoulder?.x ?? s.x), wristBefore.y - (prevShoulder?.y ?? s.y), wristBefore.z - (prevShoulder?.z ?? s.z));
        const flexPrev = flexionFor(L1, L2, Math.min(maxReach, Math.max(minReach, pr)));
        const rLo = reachFor(L1, L2, flexPrev + maxElbowFlexionSpeed * step);
        const rHi = reachFor(L1, L2, Math.max(0, flexPrev - maxElbowFlexionSpeed * step));
        const rx2 = wrist.x - s.x, ry2 = wrist.y - s.y, rz2 = wrist.z - s.z, rr = Math.hypot(rx2, ry2, rz2);
        if (rr > 1e-9 && (rr < rLo || rr > rHi)) { const k2 = Math.min(rHi, Math.max(rLo, rr)) / rr;
          wrist = { x: s.x + rx2 * k2, y: s.y + ry2 * k2, z: s.z + rz2 * k2 }; } }
      // قطب خام هنا: حد سرعة جهة الكوع تحت يدير الانقلاب تدريجيًا، وتمرير السابق كان يجمّده للأبد
      ikCore(s.x, s.y, s.z, sane(wrist.x, s.x), sane(wrist.y, s.y), sane(wrist.z, s.z),
        sane(((poleDir && typeof poleDir === 'object' && (sane(poleDir.x,0)||sane(poleDir.y,0)||sane(poleDir.z,0))) ? poleDir : DOWN3).x, 0), sane(((poleDir && typeof poleDir === 'object' && (sane(poleDir.x,0)||sane(poleDir.y,0)||sane(poleDir.z,0))) ? poleDir : DOWN3).y, 0), sane(((poleDir && typeof poleDir === 'object' && (sane(poleDir.x,0)||sane(poleDir.y,0)||sane(poleDir.z,0))) ? poleDir : DOWN3).z, 0) /* r332 pole null/{} لا يقلب الكوع في الحلال ذي الذاكرة */ /* r319 pole جزئي في الحلال ذي الذاكرة كان يفترض أسفل فيبعد الكوع حتى 47.8مم عن solveArmIK3D */, arm, null, IK_TMP);
      const ik = buildIkResult(IK_TMP);
      wrist = { ...ik.hand }; // r65: كتف اتحرك فجأة لا يمدد الساعد حسابيًا؛ طول العظم يكسب حد السرعة
      if (elbowDir) {
        // حد سرعة جهة الكوع داخل مستواها العمودي على المحور: أطوال العظم
        // تبقى دقيقة، والكوع يدور تدريجيًا بدل الجلدة عند تفرد pole
        let ppX, ppY, ppZ;
        if (perpInto(elbowDir.x, elbowDir.y, elbowDir.z, ik.axis.x, ik.axis.y, ik.axis.z, PERP_A)) {
          ppX = PERP_A.x; ppY = PERP_A.y; ppZ = PERP_A.z;
        } else { // محور دار 90° فصار السابق موازيًا له: اتجاه عمودي عليهما لا قفزة حرة
          let cx = ik.axis.y * elbowDir.z - ik.axis.z * elbowDir.y;
          let cy = ik.axis.z * elbowDir.x - ik.axis.x * elbowDir.z;
          let cz = ik.axis.x * elbowDir.y - ik.axis.y * elbowDir.x;
          const cl = Math.hypot(cx, cy, cz);
          if (cl > 1e-9) { const inv = 1 / cl; ppX = cx * inv; ppY = cy * inv; ppZ = cz * inv; }
          else { ppX = ik.elbowDir.x; ppY = ik.elbowDir.y; ppZ = ik.elbowDir.z; }
        }
        const cosA = Math.min(1, Math.max(-1, ppX * ik.elbowDir.x + ppY * ik.elbowDir.y + ppZ * ik.elbowDir.z));
        const angle = Math.acos(cosA), capA = maxElbowDirSpeed * step;
        let dirX = ik.elbowDir.x, dirY = ik.elbowDir.y, dirZ = ik.elbowDir.z;
        if (angle > capA) {
          const sinA = Math.sin(angle);
          let mx, my, mz;
          if (sinA > 1e-6 && cosA > -0.999) { const k1 = Math.sin(angle - capA) / sinA, k2 = Math.sin(capA) / sinA;
            mx = ppX * k1 + ik.elbowDir.x * k2; my = ppY * k1 + ik.elbowDir.y * k2; mz = ppZ * k1 + ik.elbowDir.z * k2; }
          else { let rotX = ik.axis.y * ppZ - ik.axis.z * ppY, // تعاكس تام (قطب انقلب 180°): دُر حول المحور بالسقف، البقاء كان يجمّد الكوع عكس القطب للأبد
              rotY = ik.axis.z * ppX - ik.axis.x * ppZ,
              rotZ = ik.axis.x * ppY - ik.axis.y * ppX;
            if (rotX * ik.elbowDir.x + rotY * ik.elbowDir.y + rotZ * ik.elbowDir.z < 0) { rotX = -rotX; rotY = -rotY; rotZ = -rotZ; } /* r343 محور دوران معاكس كان قفزة كوع وضعف سقف سرعة */
            const cosC = Math.cos(capA), sinC = Math.sin(capA);
            mx = ppX * cosC + rotX * sinC; my = ppY * cosC + rotY * sinC; mz = ppZ * cosC + rotZ * sinC; }
          const ml = Math.hypot(mx, my, mz);
          if (ml > 1e-9) { const inv = 1 / ml; dirX = mx * inv; dirY = my * inv; dirZ = mz * inv; }
          else { dirX = ppX; dirY = ppY; dirZ = ppZ; }
        }
        const a = (ik.elbow.x - s.x) * ik.axis.x + (ik.elbow.y - s.y) * ik.axis.y + (ik.elbow.z - s.z) * ik.axis.z;
        const h = Math.hypot(ik.elbow.x - (s.x + ik.axis.x * a), ik.elbow.y - (s.y + ik.axis.y * a), ik.elbow.z - (s.z + ik.axis.z * a));
        ik.elbow = { x: s.x + ik.axis.x * a + dirX * h, y: s.y + ik.axis.y * a + dirY * h, z: s.z + ik.axis.z * a + dirZ * h };
        ik.elbowDir = { x: dirX, y: dirY, z: dirZ };
        let ux = ik.elbow.x - s.x, uy = ik.elbow.y - s.y, uz = ik.elbow.z - s.z;
        let ul = Math.hypot(ux, uy, uz);
        ik.upperDir = ul > 1e-9 ? { x: ux * (1 / ul), y: uy * (1 / ul), z: uz * (1 / ul) } : ik.axis;
        ux = wrist.x - ik.elbow.x; uy = wrist.y - ik.elbow.y; uz = wrist.z - ik.elbow.z;
        ul = Math.hypot(ux, uy, uz);
        ik.foreDir = ul > 1e-9 ? { x: ux * (1 / ul), y: uy * (1 / ul), z: uz * (1 / ul) } : ik.axis;
      }
      elbowDir = { ...ik.elbowDir }; prevShoulder = s; prevTarget = { x: tx, y: ty, z: tz }; // r65: نسخة، تعديل المضيف للنتيجة لا يقلب الكوع الجاي
      ik.hand = wrist; ik.wrist = wrist;
      ik.targetError = Math.hypot(wrist.x - tx, wrist.y - ty, wrist.z - tz);
      ik.reachError = ik.targetError; ik.reached = ik.targetError <= 0.002; // reached من الهدف الحقيقي لا من الرسغ نفسه: هدف مستحيل لا يرجع reached=true بخطأ صفر
      ik.hand = { ...wrist }; ik.wrist = ik.hand; // نسخة: تعديل المضيف للنتيجة لا يفسد حالة الحلّال
      return ik;
    },
    reset() { wrist = null; elbowDir = null; prevShoulder = null; prevTarget = null; },
  };
}

// --- محرك انتقال مسكة بالزمن ---
// blendGrip لوحده بيخلي المضيف يحسب t بنفسه وكل مضيف يعملها بشكل مختلف،
// وقطع الانتقال في النص كان بيقفز. هنا الحالة عندنا: قطع الانتقال يبدأ
// من الوضعية الظاهرة فعلًا وبسرعتها الظاهرة (Hermite)، فلا قفزة موضع
// ولا وقفة مفاجئة ثم انطلاق من الصفر في منتصف حركة الأصابع.
export function createGripAnimator(initial = 'none') {
  let from = { ...poseOf(initial) };
  let vel0 = zeroPose(); // سرعة بداية الانتقال (وضعية/ث)
  let toName = Object.hasOwn(GRIP_POSES, initial) ? initial : 'none'; let toPose = { ...poseOf(toName) };
  let elapsed = 1, duration = 0.28, lastObjectKey = null, lastObject = null; // r67 إعادة توقيت بلا object كانت تسقط وضعية المقاس ولا تستعيدها // مدة انتقال واقعية لليد: ~ربع ثانية
  const current = () => { // مفكوكة المفاتيح: لا بحث نصي/نداء قصّ لكل مفتاح كل فريم
    const u = duration > 0 ? Math.min(1, Math.max(0, elapsed / duration)) : 1;
    const b = toPose;
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2;
    const hd = h10 * duration;
    return {
      thumb: clamp01(h00 * from.thumb + hd * vel0.thumb + h01 * b.thumb),
      index: clamp01(h00 * from.index + hd * vel0.index + h01 * b.index),
      middle: clamp01(h00 * from.middle + hd * vel0.middle + h01 * b.middle),
      ring: clamp01(h00 * from.ring + hd * vel0.ring + h01 * b.ring),
      pinky: clamp01(h00 * from.pinky + hd * vel0.pinky + h01 * b.pinky),
      spread: clamp01(h00 * from.spread + hd * vel0.spread + h01 * b.spread),
      wrist: Math.min(JOINT_LIMITS.wrist, Math.max(-JOINT_LIMITS.wrist, h00 * from.wrist + hd * vel0.wrist + h01 * b.wrist)),
      opposition: clamp01(h00 * from.opposition + hd * vel0.opposition + h01 * b.opposition),
      wristDeviation: Math.min(JOINT_LIMITS.wristDeviationUlnar, Math.max(JOINT_LIMITS.wristDeviationRadial, h00 * (from.wristDeviation ?? 0) + hd * (vel0.wristDeviation ?? 0) + h01 * (b.wristDeviation ?? 0))), /* r270 انحراف رسغ يعيش الانتقال */
    };
  };
  const velocity = () => { // مشتقة الوضعية الظاهرة الآن، لكل مفتاح
    if (!(duration > 0) || elapsed >= duration) return zeroPose();
    const u = Math.min(1, Math.max(0, elapsed / duration));
    const b = toPose, now = current();
    const c0 = 6 * u ** 2 - 6 * u, c1 = (3 * u ** 2 - 4 * u + 1) * duration, c2 = -6 * u ** 2 + 6 * u;
    const dv = (f, v, t, cur, hi, lo) => { const d = (c0 * f + c1 * v + c2 * t) / duration;
      // عند حد تشريحي والسرعة تدفع للخارج، الظاهر فعليًا واقف عند الحد
      return (cur >= hi - 1e-9 && d > 0) || (cur <= lo + 1e-9 && d < 0) ? 0 : d; };
    const W = JOINT_LIMITS.wrist;
    return {
      thumb: dv(from.thumb, vel0.thumb, b.thumb, now.thumb, 1, 0),
      index: dv(from.index, vel0.index, b.index, now.index, 1, 0),
      middle: dv(from.middle, vel0.middle, b.middle, now.middle, 1, 0),
      ring: dv(from.ring, vel0.ring, b.ring, now.ring, 1, 0),
      pinky: dv(from.pinky, vel0.pinky, b.pinky, now.pinky, 1, 0),
      spread: dv(from.spread, vel0.spread, b.spread, now.spread, 1, 0),
      wrist: dv(from.wrist, vel0.wrist, b.wrist, now.wrist, W, -W),
      opposition: dv(from.opposition, vel0.opposition, b.opposition, now.opposition, 1, 0),
      wristDeviation: dv(from.wristDeviation ?? 0, vel0.wristDeviation ?? 0, b.wristDeviation ?? 0, now.wristDeviation ?? 0, JOINT_LIMITS.wristDeviationUlnar, JOINT_LIMITS.wristDeviationRadial), /* r302 سرعة انحراف الرسغ كانت تتصفر عند قطع انتقال فنترة رسغ */
    };
  };
  const objectKeyOf = (name, object) => { if (!object || typeof object !== 'object') return null; const fields = { steering: 'rimThickness', door: 'handleDiameter', gear: 'knobDiameter', phone: 'thickness', bag: 'handleDiameter', tray: 'width', key: 'headThickness', motorcycle: 'gripDiameter', strap: 'strapWidth' }; const f = fields[name]; if (!f) return 'x'; const v = object[f]; return Number.isFinite(v) ? f + ':' + Math.round(v * 2000) : 'x'; };
  const begin = (name, d, object = null) => {
    const v = velocity(), f = current(); // التقط الاثنين قبل أي تغيير حالة
    const target = object ? poseFor(name, object) : poseOf(name); vel0 = {}; // r72 لا تمديد مدة بعد قص السرعة: كان يضخم تجاوز Hermite فوق الحد المعلن // سقف سرعة بداية: تجاوز Hermite لا يثبّت قبضة كاملة ثم يخطفها
    for (const k of POSE_KEYS) { // خفض أدنى فقط لبقاء Hermite داخل الحد: سقف المسافة كان يجمّد إصبعًا صادف الهدف بسرعة 1.69/ث
      const fk270 = f[k] ?? 0, tk270 = target[k] ?? 0; const hi = Math.min(k === 'wrist' ? JOINT_LIMITS.wrist : k === 'wristDeviation' ? JOINT_LIMITS.wristDeviationUlnar : 1, Math.max(fk270, tk270) + 0.03), lo = Math.max(k === 'wrist' ? -JOINT_LIMITS.wrist : k === 'wristDeviation' ? JOINT_LIMITS.wristDeviationRadial : 0, Math.min(fk270, tk270) - 0.03); /* r270 غياب wristDeviation كان NaN يصفّر كل الأصابع */ /* r247 تجاوز 0.08 نحو 20 درجة داخل الشيء */ // تجاوز زخم ≤.08 لا قبضة كاملة عند إعادة توقيت طويلة
      const inside = s => { for (let i = 0; i <= 32; i++) { const u = i / 32;
        const val = (2*u**3-3*u**2+1)*fk270 + (u**3-2*u**2+u)*d*(v[k] ?? 0)*s + (-2*u**3+3*u**2)*tk270;
        if (val < lo - 1e-9 || val > hi + 1e-9) return false; } return true; };
      let s = 1; if (d > 0 && !inside(1)) { let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (inside(m)) a = m; else b = m; } s = a; }
      vel0[k] = (v[k] ?? 0) * s; }
    from = f;
    toName = name; toPose = { ...target }; if (object) { lastObjectKey = objectKeyOf(name, object); lastObject = object; } else { lastObjectKey = null; lastObject = null; }
    duration = d;
    elapsed = 0;
    if (d === 0) { from = { ...target }; vel0 = zeroPose(); }
  };
  return {
    setGrip(name, dur, object = null) { // object مقاس الشيء: poseFor تصل للوضعية المعروضة لا كود ميت // بلا مدة = مزامنة، ومدة صريحة لنفس المسكة تعيد ضبط الانتقال الجاري بلا قفزة
      if (!Object.hasOwn(GRIP_POSES, name)) return { ok: false, reason: 'unknown_grip' };
      let d = dur === undefined ? 0.28 : dur === Infinity ? 0 : Number.isFinite(dur) && dur >= 0 ? Math.min(2, dur) : 0.28; // r69 مدة سالبة افتراضية لا قفزة، Infinity إكمال فوري
      if (d > 0 && d < 0.1) d = 0.1; // مدة ضئيلة = سرعة مفصل مستحيلة عند القطع
      if (name === toName && (!object || objectKeyOf(name, object) === lastObjectKey)) {
        if (dur !== undefined && d === 0) begin(name, 0, object ?? lastObject); // قطع فوري صريح
        else if (dur !== undefined && elapsed < duration && d !== duration) begin(name, d, object ?? lastObject); // إعادة توقيت بسرعة محفوظة ووضعية مقاس محفوظة
        return { ok: true, grip: name, already: true, duration }; // مزامنة كل فريم لا تصفّر الانتقال ولا تطمس مدة مخصصة
      }
      if (d > 0) { const cur = current(), tgt = object ? poseFor(name, object) : poseOf(name); let mx = 0; for (const k of POSE_KEYS) mx = Math.max(mx, Math.abs((tgt[k] ?? 0) - (cur[k] ?? 0))); /* r270 */ d = Math.max(d, Math.min(0.6, mx * 0.45)); }
      begin(name, d, object);
      return { ok: true, grip: name, duration }; // مدة فعلية معلنة لا تمديد صامت
    },
    update(dt) {
      const step = dt === Infinity ? Math.max(0.5, duration) : Number.isFinite(dt) ? Math.min(0.5, Math.max(0, dt)) : 1/60; /* r300 dt محذوف/NaN كان يجمّد الانتقال */ // r69 Infinity يكمل الانتقال فعلًا لا نص ثانية // فريم بطيء يكمل انتقاله الحقيقي، وقفزة تبويب أطول تتقص عند نص ثانية
      elapsed += step;
      return { pose: current(), grip: toName, done: elapsed >= duration };
    },
    pose: current,
    reset(name = toName) { const n = Object.hasOwn(GRIP_POSES, name) ? name : 'none'; from = { ...poseOf(n) }; toPose = { ...poseOf(n) }; toName = n; vel0 = zeroPose(); elapsed = duration; lastObjectKey = null; lastObject = null; return { ok: true, grip: n }; },
    get grip() { return toName; },
  };
}

// يدين على طارة الدركسيون: وضع 9 و3 (واقعي) بيلف مع زاوية الطارة،
// نصف قطر طارة سيدان حقيقي ~0.17م (قطر 0.34-0.38). اليد الشمال تفضل شمال طول ما اللفة
// أقل من نص لفة؛ فوق كده المضيف يقرر يعيد مسك (hand-over-hand) فبنعلّم.
// النقطتان في مستوى الطارة؛ للذراعين كاملين استخدم createSteeringGrip.
export function steeringHands(center, wheelAngle = 0, radius = 0.171) {
  const cx = Number.isFinite(center?.x) ? Math.min(1e4, Math.max(-1e4, center.x)) : 0;
  const cy = Number.isFinite(center?.y) ? Math.min(1e4, Math.max(-1e4, center.y)) : 0;
  const r = Number.isFinite(radius) ? Math.min(0.30, Math.max(0.10, radius)) : 0.171;
  const a = Number.isFinite(wheelAngle) ? Math.atan2(Math.sin(wheelAngle), Math.cos(wheelAngle)) : 0; // زاوية ضخمة فاسدة لا تكدس اليدين في نقطة
  const left = { x: cx + r * Math.cos(Math.PI + a), y: cy + r * Math.sin(Math.PI + a) };
  const right = { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
  const thumbAngle = wrap(Math.PI / 2 + a); // إبهامان لأعلى معًا ويدوران مع الطارة، لا متعاكسان
  return {
    left, right, radius: r, angle: a, onRim: Number.isFinite(wheelAngle) && Number.isFinite(center?.x) && Number.isFinite(center?.y) && Math.abs(center.x) <= 1e4 && Math.abs(center.y) <= 1e4 && Math.abs(wheelAngle) <= Math.PI * 4, /* r352 */ /* r337 مركز NaN كان onRim=true */ // زاوية فاسدة: onRim كاذبة لا true
    leftAngle: wrap(Math.PI + a), rightAngle: a,
    leftTangent: wrap(Math.PI + a + Math.PI / 2), rightTangent: wrap(a + Math.PI / 2),
    leftFrame: { palm: left, palmProjection: { ...left }, wrist: { ...left }, wristOffset: 0.08, /* r342 wrist هنا إسقاط كف لا رسغ فعلي: مضيف 3D يضيف wristOffset على محور الطارة */ wristAxis: 'wheel-normal', /* r300 رسغ 2D كان مزاحًا شعاعيًا جوه فتحة الطارة عكس تعليقه: الإسقاط = الكف والمقدار على محور الطارة يضيفه مضيف 3D */ /* r291 الرسغ كان = الكف حرفيًا رغم wristOffset المعلن فيغرس المضيف اليد 80مم في الطارة */ // نقطة تلامس الكف على الطارة؛ الرسغ خلف الطارة 8سم نحو السائق في محور الطارة (يضيفه المضيف 3D)
      thumbAngle, palmAngle: wrap(Math.PI + a + Math.PI), side: -1 },
    rightFrame: { palm: right, palmProjection: { ...right }, wrist: { ...right }, wristOffset: 0.08, wristAxis: 'wheel-normal',
      thumbAngle, palmAngle: wrap(a + Math.PI), side: 1 },
    needsRegrip: !Number.isFinite(wheelAngle) || Math.abs(a) > Math.PI / 2 || !(Number.isFinite(center?.x) && Number.isFinite(center?.y) && Math.abs(center.x) <= 1e4 && Math.abs(center.y) <= 1e4 && Math.abs(wheelAngle) <= Math.PI * 4), /* r352 onRim=false بلا needsRegrip عند 4π ومركز مقصوص كان onRim=true */
  };
}

// مسكة دركسيون كاملة بذراعين متزامنتين في 3D: اليدان ملتصقتان بنقطتي
// 9 و3 على الطارة وبتلفا معها، والكوعان أسفل/للخارج بلا انقلاب، ولو
// الهدف أبعد من مدى مريح يتقدم حزام الكتف (protraction حتى 5سم، حركة
// لوح كتف حقيقية) قبل أن تنفصل اليد عن الطارة؛ أي انفصال متبقٍ يُقاس
// في rimError ويُعلَّم needsRegrip بدل إخفائه.
// إحداثيات: x يمين السائق، y أعلى، z نحو السائق (أمام العربية -z).
// الافتراضي: مركز طارة على بعد 0.40م من مستوى الكتفين وأسفلهما 9سم،
// ميل طارة 0.30 راديان (أعلاها أبعد عن السائق)، كتفان ±0.20م.
export function createSteeringGrip(opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  let center = v3({ x: Number.isFinite(o.center?.x) ? o.center.x : 0, y: Number.isFinite(o.center?.y) ? o.center.y : 1.33, z: Number.isFinite(o.center?.z) ? o.center.z : -0.40 }); /* r343 مركز جزئي كان يصفّر باقي المكونات */
  let radius = Number.isFinite(o.radius) ? Math.min(0.30, Math.max(0.10, o.radius)) : 0.171;
  let tilt = Number.isFinite(o.tilt) ? Math.min(1, Math.max(-1, o.tilt)) : 0.30;
  let rimThickness = Number.isFinite(o.rimThickness) ? o.rimThickness : undefined;
  const shoulders = {
    left: v3({ x: Number.isFinite(o.shoulders?.left?.x) ? o.shoulders.left.x : -0.20, y: Number.isFinite(o.shoulders?.left?.y) ? o.shoulders.left.y : 1.42, z: Number.isFinite(o.shoulders?.left?.z) ? o.shoulders.left.z : 0 }), /* r343 كتف جزئي */
    right: v3({ x: Number.isFinite(o.shoulders?.right?.x) ? o.shoulders.right.x : 0.20, y: Number.isFinite(o.shoulders?.right?.y) ? o.shoulders.right.y : 1.42, z: Number.isFinite(o.shoulders?.right?.z) ? o.shoulders.right.z : 0 }),
  };
  const maxProtraction = Number.isFinite(o.protraction)
    ? Math.min(0.08, Math.max(0, o.protraction)) : 0.05;
  const { L1, L2 } = armLens(o.arm ?? ARM);
  const comfyReach = reachFor(L1, L2, 18 * Math.PI / 180); // أبعد من كده الكوع شبه مستقيم
  const solvers = {
    left: createArmSolver({ arm: o.arm ?? ARM, maxWristSpeed: 2.4, maxAxisSpeed: 6, maxElbowDirSpeed: 8, maxElbowFlexionSpeed: 11 }), // هندسة الطارة تفرض ثنيًا حتى 10.3راد/ث عند لف 360°/ث: سقف 3.5 كان يفصل اليد 85مم؛ نقطة الطارة عند لف سريع ~1.8م/ث
    right: createArmSolver({ arm: o.arm ?? ARM, maxWristSpeed: 2.4, maxAxisSpeed: 6, maxElbowDirSpeed: 8, maxElbowFlexionSpeed: 11 }),
  };
  let up = { x: 0, y: Math.cos(tilt), z: -Math.sin(tilt) }; // r65: أعلى الطارة أبعد عن السائق وأسفلها أقرب، الميل كان معكوسًا 112مم
  let wheelNormal = { x: 0, y: Math.sin(tilt), z: Math.cos(tilt) }; // نحو السائق وأعلى
  const POLE_L = Object.freeze({ x: -0.55, y: -1, z: 0.35 }), POLE_R = Object.freeze({ x: 0.55, y: -1, z: 0.35 });
  const solveSide = (side, theta, dt) => {
    const rc = radius * Math.cos(theta), rs = radius * Math.sin(theta);
    const rim = { x: center.x + (rc + up.x * rs), y: center.y + (0 * rc + up.y * rs), z: center.z + (0 * rc + up.z * rs) };
    const base = shoulders[side];
    const pole = side === 'left' ? POLE_L : POLE_R;
    // رسغ على بعد كف 8سم من الطارة، لكن اتجاه الإزاحة مزيج محور الطارة
    // وعكس اتجاه الساعد: الإزاحة على المحور وحده كانت تثني الرسغ 63.8°
    // عند ±90° (فوق حد الرسغ 46°)، والمزيج .55 يبقيه ≤~26° مع بقاء
    // الرسغ خلف الطارة. تكرار ثابت 4 مرات بلا ذاكرة إضافية.
    // البروبات سكالرية في خدش IK: لا نتيجة/متجهات تُبنى وتُرمى 8 مرات/فريم.
    let wtX = rim.x + wheelNormal.x * 0.08, wtY = rim.y + wheelNormal.y * 0.08, wtZ = rim.z + wheelNormal.z * 0.08;
    let shX = base.x, shY = base.y, shZ = base.z, protraction = 0;
    let offX = wheelNormal.x, offY = wheelNormal.y, offZ = wheelNormal.z;
    for (let i = 0; i < 4; i++) {
      const twX = wtX - base.x, twY = wtY - base.y, twZ = wtZ - base.z, d = Math.hypot(twX, twY, twZ);
      protraction = d > comfyReach ? Math.min(maxProtraction, d - comfyReach) : 0;
      if (protraction > 0) { const k = protraction / d;
        shX = base.x + twX * k; shY = base.y + twY * k; shZ = base.z + twZ * k; }
      else { shX = base.x; shY = base.y; shZ = base.z; }
      const psX = sane(shX), psY = sane(shY), psZ = sane(shZ); // نفس تعقيم solveArmIK3D عند حدود 1e6
      ikCore(psX, psY, psZ, sane(wtX, psX), sane(wtY, psY), sane(wtZ, psZ), pole.x, pole.y, pole.z, o.arm ?? ARM, null, IK_TMP);
      let mx = wheelNormal.x * 0.45 + IK_TMP.foreX * -0.55;
      let my = wheelNormal.y * 0.45 + IK_TMP.foreY * -0.55;
      let mz = wheelNormal.z * 0.45 + IK_TMP.foreZ * -0.55;
      const ml = Math.hypot(mx, my, mz);
      if (ml > 1e-9) { const inv = 1 / ml; offX = mx * inv; offY = my * inv; offZ = mz * inv; }
      else { offX = wheelNormal.x; offY = wheelNormal.y; offZ = wheelNormal.z; }
      wtX = rim.x + offX * 0.08; wtY = rim.y + offY * 0.08; wtZ = rim.z + offZ * 0.08;
    }
    const shoulder = protraction > 0 ? { x: shX, y: shY, z: shZ } : base;
    const wristTarget = { x: wtX, y: wtY, z: wtZ };
    const ik = solvers[side].update(shoulder, wristTarget, dt, pole);
    // اتجاهات الكف/الإبهام سكالرية: radial/handDir/ortho بلا صناديق وسيطة
    let rdX = rim.x - center.x, rdY = rim.y - center.y, rdZ = rim.z - center.z;
    let rl = Math.hypot(rdX, rdY, rdZ);
    if (rl > 1e-9) { const inv = 1 / rl; rdX *= inv; rdY *= inv; rdZ *= inv; } else { rdX = 1; rdY = 0; rdZ = 0; }
    let hdX = rim.x - ik.hand.x, hdY = rim.y - ik.hand.y, hdZ = rim.z - ik.hand.z;
    rl = Math.hypot(hdX, hdY, hdZ);
    if (rl > 1e-9) { const inv = 1 / rl; hdX *= inv; hdY *= inv; hdZ *= inv; }
    else { hdX = wheelNormal.x * -1; hdY = wheelNormal.y * -1; hdZ = wheelNormal.z * -1; }
    const ortho = (vx, vy, vz, fbX, fbY, fbZ) => { // كف/إبهام عموديان على محور اليد لا يخترقانه
      const dot = vx * hdX + vy * hdY + vz * hdZ;
      const px = vx - hdX * dot, py = vy - hdY * dot, pz = vz - hdZ * dot;
      const pl = Math.hypot(px, py, pz);
      return pl > 1e-9 ? { x: px * (1 / pl), y: py * (1 / pl), z: pz * (1 / pl) } : { x: fbX, y: fbY, z: fbZ }; };
    const palmNormal = ortho(rdX * -0.85 + wheelNormal.x * -0.5, rdY * -0.85 + wheelNormal.y * -0.5,
        rdZ * -0.85 + wheelNormal.z * -0.5, wheelNormal.x * -1, wheelNormal.y * -1, wheelNormal.z * -1);
    const tSign = side === 'right' ? 1 : -1;
    let thX = (hdY * palmNormal.z - hdZ * palmNormal.y) * tSign;
    let thY = (hdZ * palmNormal.x - hdX * palmNormal.z) * tSign;
    let thZ = (hdX * palmNormal.y - hdY * palmNormal.x) * tSign;
    const thL = Math.hypot(thX, thY, thZ);
    if (thL > 1e-9) { thX /= thL; thY /= thL; thZ /= thL; } else { thX = up.x; thY = up.y; thZ = up.z; }
    const thumbDir = { x: thX, y: thY, z: thZ };
    const wristDeviation = Math.acos(Math.min(1, Math.max(-1,
      ik.foreDir.x * hdX + ik.foreDir.y * hdY + ik.foreDir.z * hdZ)));
    ik.rimPoint = rim; ik.wristTarget = wristTarget;
    ik.rimError = Math.hypot(ik.hand.x - wtX, ik.hand.y - wtY, ik.hand.z - wtZ);
    ik.shoulder = { ...shoulder }; ik.protraction = protraction; // نسخة: تعديل المضيف لا يفسد كتف الحلّال الداخلي
    ik.handFrame = { wrist: ik.hand, palm: { x: ik.hand.x + hdX * 0.08, y: ik.hand.y + hdY * 0.08, z: ik.hand.z + hdZ * 0.08 }, rimPoint: rim, handDir: { x: hdX, y: hdY, z: hdZ }, wristAngleTotal: wristDeviation, /* r353 زاوية كلية بلا إشارة كانت بنفس اسم الانحراف الموقّع فخطأ 41 درجة */ // r65: كف من الرسغ الفعلية لا ملتصقة كذبًا والرسغ بعيد
      wristOffsetDir: { x: offX, y: offY, z: offZ },
      palmNormal, thumbDir };
    const gripPose = poseFor('steering', { rimThickness });
    const crX = ik.foreDir.y * hdZ - ik.foreDir.z * hdY, crY = ik.foreDir.z * hdX - ik.foreDir.x * hdZ, crZ = ik.foreDir.x * hdY - ik.foreDir.y * hdX;
    gripPose.wrist = Math.min(JOINT_LIMITS.wrist, Math.max(-JOINT_LIMITS.wrist,
      Math.atan2((crX * thX + crY * thY + crZ * thZ) * tSign, Math.min(1, Math.max(-1, ik.foreDir.x * hdX + ik.foreDir.y * hdY + ik.foreDir.z * hdZ)))));
    gripPose.wristDeviation = Math.min(JOINT_LIMITS.wristDeviationUlnar, Math.max(JOINT_LIMITS.wristDeviationRadial, // r84 انحراف جانبي موقّع (+زناري للجهتين): كان ضائعًا فكف المضيف بعيد 33.7مم عند طارة مستقيمة
      Math.atan2((crX * palmNormal.x + crY * palmNormal.y + crZ * palmNormal.z) * tSign, Math.min(1, Math.max(-1, ik.foreDir.x * hdX + ik.foreDir.y * hdY + ik.foreDir.z * hdZ)))));
    // عقد r84: إما توجيه اليد بـhandFrame أو تطبيق wrist+wristDeviation على عظمة الرسغ، لا الاثنين (مضاعفة ثني)
    ik.pose = gripPose; ik.angles = fingerAngles(gripPose);
    return ik; // rimError = خطأ الرسغ عن هدفه = خطأ الكف عن الطارة بنفس المقدار
  };
  return {
    update(wheelAngle, dt = 1/60) { /* r354 */
      const a = Number.isFinite(wheelAngle) ? Math.atan2(Math.sin(wheelAngle), Math.cos(wheelAngle)) : 0;
      const left = solveSide('left', Math.PI + a, dt);
      const right = solveSide('right', a, dt);
      const onRim = Number.isFinite(wheelAngle) && left.rimError <= 0.002 && right.rimError <= 0.002; // r69 زاوية NaN لا onRim كاذبة
      return {
        left, right, angle: a, radius, onRim,
        needsRegrip: !Number.isFinite(wheelAngle) || Math.abs(a) > Math.PI / 2 || !onRim,
      };
    },
    setGeometry(partial = {}) { const g = (partial && typeof partial === 'object') ? partial : {}; // r69 هندسة طارة حية بلا فقد ذاكرة الحلالين
      if (g.center) center = v3({ x: Number.isFinite(g.center.x) ? g.center.x : center.x, y: Number.isFinite(g.center.y) ? g.center.y : center.y, z: Number.isFinite(g.center.z) ? g.center.z : center.z }); /* r337 NaN كان يصفّر مكوّنًا فيقفز الكف 100مم */
      if (Number.isFinite(g.rimThickness)) rimThickness = g.rimThickness;
      if (Number.isFinite(g.radius)) radius = Math.min(0.30, Math.max(0.10, g.radius));
      if (Number.isFinite(g.tilt)) { tilt = Math.min(1, Math.max(-1, g.tilt));
        up = { x: 0, y: Math.cos(tilt), z: -Math.sin(tilt) };
        wheelNormal = { x: 0, y: Math.sin(tilt), z: Math.cos(tilt) }; }
      if (g.shoulders?.left) shoulders.left = v3({ x: Number.isFinite(g.shoulders.left.x) ? g.shoulders.left.x : shoulders.left.x, y: Number.isFinite(g.shoulders.left.y) ? g.shoulders.left.y : shoulders.left.y, z: Number.isFinite(g.shoulders.left.z) ? g.shoulders.left.z : shoulders.left.z }); /* r337 */
      if (g.shoulders?.right) shoulders.right = v3({ x: Number.isFinite(g.shoulders.right.x) ? g.shoulders.right.x : shoulders.right.x, y: Number.isFinite(g.shoulders.right.y) ? g.shoulders.right.y : shoulders.right.y, z: Number.isFinite(g.shoulders.right.z) ? g.shoulders.right.z : shoulders.right.z }); /* r337 */
      return { center: { ...center }, radius, tilt, rimThickness }; },
    reset() { solvers.left.reset(); solvers.right.reset(); },
  };
}

// --- مسار عصاية الفتيس عبر بوابات H ---
// أعمدة على بعد 52مم ومشوار أمامي/خلفي ±72مم (مقاسات عصاية يدوية حقيقية).
// النقلة بين عمودين تمر بممر الحياد ولا تقطع قطريًا عبر جدار البوابة،
// مع تقويس زوايا 8مم كما تتحرك يد حقيقية، وتخفيف سرعة عند الطرفين.
export const GEAR_GATES = Object.freeze(Object.fromEntries(Object.entries({
  '1': { x: -0.052, y: 0, z: -0.072 }, '2': { x: -0.052, y: 0, z: 0.072 },
  '3': { x: 0, y: 0, z: -0.072 }, '4': { x: 0, y: 0, z: 0.072 },
  '5': { x: 0.052, y: 0, z: -0.072 }, 'R': { x: 0.052, y: 0, z: 0.072 },
  'N': { x: 0, y: 0, z: 0 },
}).map(([k, v]) => [k, Object.freeze(v)])));

// خدش مقاطع الفتيس: مسار كل فريم أثناء النقلة بلا كائنات مقاطع/إغلاقات/map/reduce
const GEAR_SEG = { n: 0, quad: [], x0: [], y0: [], z0: [], cx: [], cy: [], cz: [], x1: [], y1: [], z1: [], len: [] };
const GEAR_FD = (() => { const l = Math.hypot(0, -0.35, -1); return [0 * (1 / l), -0.35 * (1 / l), -1 * (1 / l)]; })();
const GEAR_TD = (() => { const l = Math.hypot(-0.45, 0.25, -0.86); return [-0.45 * (1 / l), 0.25 * (1 / l), -0.86 * (1 / l)]; })();
export function gearPath(from, to, t, origin = ZERO3, opts = {}) {
  const okFrom = Object.hasOwn(GEAR_GATES, from), okTo = Object.hasOwn(GEAR_GATES, to);
  const A = GEAR_GATES[okFrom ? from : 'N'], B = GEAR_GATES[okTo ? to : 'N'];
  const orgX = sane(origin?.x), orgY = sane(origin?.y), orgZ = sane(origin?.z);
  // نقاط الطريق: خروج لحياد العمود، عبور، دخول — أو مباشرة في نفس العمود
  const sameCol = A.x === B.x;
  const nPts = sameCol ? 2 : 4;
  // تقويس الزوايا ببيزيه تربيعي نصف قطره 8مم، ثم معايرة بطول القوس
  const FILLET = 0.008, G = GEAR_SEG; G.n = 0;
  const pushSeg = (quad, x0, y0, z0, cx, cy, cz, x1, y1, z1) => { const i = G.n++;
    G.quad[i] = quad; G.x0[i] = x0; G.y0[i] = y0; G.z0[i] = z0;
    G.cx[i] = cx; G.cy[i] = cy; G.cz[i] = cz; G.x1[i] = x1; G.y1[i] = y1; G.z1[i] = z1; };
  let curX = A.x, curY = A.y, curZ = A.z;
  for (let i = 1; i < nPts - 1; i++) {
    const cornerX = i === 1 ? A.x : B.x, cornerZ = 0;
    const prevX = A.x, prevZ = i === 1 ? A.z : 0;
    const nextX = B.x, nextZ = i === 1 ? 0 : B.z;
    // اتجاها الدخول/الخروج مُطبَّعان باحتياطي FWD، سكالريًا (y=0 في كل البوابات)
    let inX = cornerX - prevX, inY = 0, inZ = cornerZ - prevZ;
    let il = Math.hypot(inX, inY, inZ);
    if (il > 1e-9) { const inv = 1 / il; inX *= inv; inY *= inv; inZ *= inv; } else { inX = 0; inY = 0; inZ = 1; }
    let outX = nextX - cornerX, outY = 0, outZ = nextZ - cornerZ;
    il = Math.hypot(outX, outY, outZ);
    if (il > 1e-9) { const inv = 1 / il; outX *= inv; outY *= inv; outZ *= inv; } else { outX = 0; outY = 0; outZ = 1; }
    const f = Math.min(FILLET, Math.hypot(cornerX - prevX, 0, cornerZ - prevZ) / 2,
      Math.hypot(nextX - cornerX, 0, nextZ - cornerZ) / 2);
    const p0x = cornerX - inX * f, p0y = 0 - inY * f, p0z = cornerZ - inZ * f;
    const p1x = cornerX + outX * f, p1y = 0 + outY * f, p1z = cornerZ + outZ * f;
    pushSeg(false, curX, curY, curZ, 0, 0, 0, p0x, p0y, p0z);
    pushSeg(true, p0x, p0y, p0z, cornerX, 0, cornerZ, p1x, p1y, p1z);
    curX = p1x; curY = p1y; curZ = p1z;
  }
  pushSeg(false, curX, curY, curZ, 0, 0, 0, B.x, B.y, B.z);
  let totalLen = 0;
  for (let i = 0; i < G.n; i++) {
    if (!G.quad[i]) G.len[i] = Math.hypot(G.x1[i] - G.x0[i], G.y1[i] - G.y0[i], G.z1[i] - G.z0[i]);
    else { let l = 0, px = G.x0[i], py = G.y0[i], pz = G.z0[i];
      for (let j = 1; j <= 16; j++) { const u = j / 16;
        const k0 = (1 - u) ** 2, k1 = 2 * u * (1 - u), k2 = u ** 2;
        const qx = G.x0[i] * k0 + G.cx[i] * k1 + G.x1[i] * k2;
        const qy = G.y0[i] * k0 + G.cy[i] * k1 + G.y1[i] * k2;
        const qz = G.z0[i] * k0 + G.cz[i] * k1 + G.z1[i] * k2;
        l += Math.hypot(qx - px, qy - py, qz - pz); px = qx; py = qy; pz = qz; }
      G.len[i] = l; }
    totalLen += G.len[i];
  }
  const k = smooth(clamp01(t));
  let remain = k * totalLen, knobX = B.x, knobY = B.y, knobZ = B.z;
  for (let i = 0; i < G.n; i++) {
    if (remain <= G.len[i] || i === G.n - 1) {
      const u = G.len[i] > 1e-9 ? Math.min(1, remain / G.len[i]) : 1;
      if (!G.quad[i]) { knobX = G.x0[i] + (G.x1[i] - G.x0[i]) * u;
        knobY = G.y0[i] + (G.y1[i] - G.y0[i]) * u; knobZ = G.z0[i] + (G.z1[i] - G.z0[i]) * u; }
      else { const k0 = (1 - u) ** 2, k1 = 2 * u * (1 - u), k2 = u ** 2;
        knobX = G.x0[i] * k0 + G.cx[i] * k1 + G.x1[i] * k2;
        knobY = G.y0[i] * k0 + G.cy[i] * k1 + G.y1[i] * k2;
        knobZ = G.z0[i] * k0 + G.cz[i] * k1 + G.z1[i] * k2; }
      break;
    }
    remain -= G.len[i];
  }
  const lever = 0.27; // قوس ذراع النقلة: المقبض ينزل 10-15مم عند الأطراف لا مستوى أفقي
  knobY = Math.sqrt(Math.max(0.01, lever * lever - knobX * knobX - knobZ * knobZ)) - lever;
  const knobAbs = { x: orgX + knobX, y: orgY + knobY, z: orgZ + knobZ };
  const knobD332 = Number.isFinite(opts?.knobDiameter) ? Math.min(0.12, Math.max(0.02, opts.knobDiameter)) : 0.045; const palmScale332 = (knobD332 / 2 + 0.004) / 0.021633; const palmY332 = 0.018 * palmScale332, palmZ332 = 0.012 * palmScale332; /* r332 حجم المقبض كان يغيّر انحناء الأصابع بس والكف ثابتة: مقبض 90مم كف مدفونة 23مم ومقبض 20مم كف عائمة */
  const squeeze = (okFrom && okTo && from === to) ? 0 : Math.sin(Math.PI * clamp01(t)); // r69 N→N بلا قبضة نقلة وهمية // قبضة تشد في منتصف النقلة
  return {
    ok: okFrom && okTo && [origin?.x, origin?.y, origin?.z].every(v => v === undefined || (Number.isFinite(v) && Math.abs(v) <= 1e4)), /* r353 gearPath كان يرجع ok:true مع أصل NaN واليد عند الأصل */ from: okFrom ? from : 'N', to: okTo ? to : 'N',
    knob: knobAbs,
    // r83 يد صلبة: كف على المقبض ورسغ = كف − handDir×0.08 (كان رسغ فوق المقبض فانحراف كف 78مم عن الأساس)
    hand: { x: knobAbs.x - GEAR_FD[0] * 0.08, y: knobAbs.y + palmY332 - GEAR_FD[1] * 0.08, z: knobAbs.z + palmZ332 - GEAR_FD[2] * 0.08 }, /* r302 رسغ الفتيس كان مشتقًا من مركز المقبض لا الكف المزاح فالمسافة 64مم لا عقد 80مم */
    wrist: { x: knobAbs.x - GEAR_FD[0] * 0.08, y: knobAbs.y + palmY332 - GEAR_FD[1] * 0.08, z: knobAbs.z + palmZ332 - GEAR_FD[2] * 0.08 },
    pose: (() => { const gp = poseFor('gear', { knobDiameter: opts?.knobDiameter }); for (const key of ['index','middle','ring','pinky','thumb']) gp[key] = Math.min(1, gp[key] + 0.05 * squeeze); gp.opposition = Math.min(1, gp.opposition + 0.05 * squeeze); return gp; })(), /* r247 شد النقلة كان يمزج نحو bag الأرخى فيرخي القبضة فعليًا */
    handFrame: (() => { // r83 إطار يد صلبة: palm=wrist+handDir×0.08 بالضبط زي الدركسيون، det=+1
      const F = { x: GEAR_FD[0], y: GEAR_FD[1], z: GEAR_FD[2] }; // أصابع منسدلة للأمام على المقبض
      const P = norm3({ x: 0, y: F.z, z: -F.y }); // كف لأسفل مائل، متعامد مع F
      const T = { x: F.y * P.z - F.z * P.y, y: F.z * P.x - F.x * P.z, z: F.x * P.y - F.y * P.x }; // إبهام جانب المقبض
      return { wrist: { x: knobAbs.x - F.x * 0.08, y: knobAbs.y + palmY332 - F.y * 0.08, z: knobAbs.z + palmZ332 - F.z * 0.08 }, palm: { x: knobAbs.x, y: knobAbs.y + palmY332, z: knobAbs.z + palmZ332 }, /* r302 palm=wrist+handDir×0.08 بالضبط */ /* r280 كف الفتيس كانت في مركز المقبض فخط الرسغ يخترقه من مركزه */
        handDir: F, palmNormal: P, fingerDir: F, thumbDir: T }; })(),
    pathLength: totalLen,
    duration: Math.min(0.9, Math.max(0.25, totalLen / 0.45)), // متوسط سرعة يد نقلة 0.45م/ث (الذروة ~1.8× بسلاسة الطرفين)
    phase: clamp01(t) <= 0 ? 'start' : clamp01(t) >= 1 ? 'done' : 'shifting',
  };
}

// --- إبهام الموبايل: قوس مسح حول مفصل قاعدة الإبهام ---
// طرف الإبهام لا يتحرك خطيًا عبر الشاشة؛ يدور حول مفصل CMC عند قاعدة
// اليد فيقوس، ومعارضته تزيد في منتصف المسح. t من 0 ل1 مسحة واحدة.
// إحداثيات محلية للهاتف: x عرضًا، y طولًا، الأصل مركز الشاشة.
export function phoneThumb(t, opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const width = Number.isFinite(o.width) ? Math.min(0.12, Math.max(0.04, o.width)) : 0.075;
  const height = Number.isFinite(o.height) ? Math.min(0.24, Math.max(0.08, o.height)) : 0.16;
  const side = o.side === 'left' ? -1 : 1; // يد يمنى: قاعدة الإبهام يمين أسفل الشاشة
  const cmc = { x: side * (width / 2 + 0.008), y: -height / 2 + 0.028 }; // CMC على اليد لا نسب الشاشة: إبهام لا يتمدد 18.5مم ولا يكبر مع الموبايل
  const startX = -side * width * 0.30, startY = -height * 0.18; // أبعد نقطة يصلها الإبهام عبر الشاشة
  const endX = side * width * 0.34, endY = height * 0.10;
  const angStart = Math.atan2(startY - cmc.y, startX - cmc.x);
  const angEnd = Math.atan2(endY - cmc.y, endX - cmc.x);
  const radStart = Math.hypot(startX - cmc.x, startY - cmc.y);
  const radEnd = Math.hypot(endX - cmc.x, endY - cmc.y);
  const k = smooth(clamp01(t));
  let dAng = angEnd - angStart; dAng = Math.atan2(Math.sin(dAng), Math.cos(dAng)); const a = angStart + dAng * k; // لا دوران 302° لموبايل قصير
  const r = Math.max(0.05, Math.min(0.095, radStart + (radEnd - radStart) * k)); // سقف طول إبهام تشريحي: موبايل كبير يحتاج إعادة مسك لا تمدد
  const tip = { x: cmc.x + r * Math.cos(a), y: cmc.y + r * Math.sin(a) };
  const opposition = GRIP_POSES.phone.opposition + 0.10 * Math.sin(Math.PI * clamp01(t)) /* r247 نهاية المسح تتبع وضعية phone لا رقمًا قديمًا */ - 0.0 * k; /* r242 نهاية مسح الإبهام كانت تقفز opposition 0.55 بدل وضعية phone ‏0.85 */ // يبدأ من وضعية phone نفسها: لا قفزة إبهام لحظة بدء المسح
  const pose = { ...GRIP_POSES.phone, wristDeviation: GRIP_POSES.phone.wristDeviation ?? 0, /* r302 وضعية إبهام الموبايل كانت بلا wristDeviation فحساب مضيف عليها NaN */ thumb: GRIP_POSES.phone.thumb + 0.10 * Math.sin(Math.PI * clamp01(t)) /* r242 نهاية المسح = وضعية phone thumb 0.40 بلا قفزة */, opposition }; /* r219 معارضة محسوبة ثم مرمية: الراجع يطابق المحسوب */ // r69 نهاية المسح = وضعية phone بلا قفزة
  const reachedBoth = radStart <= 0.095 + 1e-9 && radEnd <= 0.095 + 1e-9 && radStart >= 0.05 && radEnd >= 0.05; // البداية والنهاية: سقف الطول يقطع أيهما
  return { tip, cmc, opposition: pose.opposition, pose, angles: fingerAngles(pose), reached: reachedBoth && width >= 0.045, needsRegrip: !reachedBoth || width < 0.045 }; // r69 موبايل أصغر من 45مم يحتاج إعادة مسك معلنة // موبايل كبير: علم صريح لا توقف صامت
}

// --- مسكة مقبض باب: خطاف أصابع خلف قضيب وسحب ---
// handle نقطة منتصف القضيب، normal خارج من صاج الباب نحو اليد، barDir
// اتجاه القضيب الأفقي (افتراضيًا عمودي على normal وأعلى). pull 0..1 شدّ
// السحب: الرسغ يبتعد عن الصاج والأصابع تشد. lever = ذراع داخلي كف فوقه.
export function doorHandleGrip(handle, opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const h = v3(handle);
  const normal = norm3(v3(o.normal, FWD3), FWD3);
  const up0 = UP3;
  let barDir = o.barDir ? perp3(v3(o.barDir), normal) : null; /* r342 تقنين إشارة barDir كان يقلب handDir.y عند عبور الأفقية فيقفز الرسغ160مم عند فتح90°؛ بلا تقنين الاتجاه متصل */ /* r332 قضيب أفقي بإشارة سالبة كان يقلب الأصابع لتحت */ /* r324 إشارة barDir للسحب مقنّنة لأعلى فلا قفزة كف 140مم بقلب الإشارة */
  let up;
  if (barDir) { up = norm3({ x: normal.y * barDir.z - normal.z * barDir.y,
    y: normal.z * barDir.x - normal.x * barDir.z, z: normal.x * barDir.y - normal.y * barDir.x }, up0);
    if (o.kind === 'lever') { /* r326 قلب up عند عبور barDir للعمودي كان يقفز بالرسغ124مم: إشارة متصلة بلا قلب */ } else { const d310 = normal.y; up = norm3({ x: -normal.x * d310, y: 1 - normal.y * d310, z: -normal.z * d310 }, up); } } /* r310 ذراع باب موجّهة لا تُقلب (كف عند جهة الذراع)، وسحب up من الأعلى العالمي فلا قفزة رسغ عند عبور القضيب للعمودي */
  else { const d = up0.x * normal.x + up0.y * normal.y + up0.z * normal.z; // r72 up إسقاط عالمي بلا قلب إشارة: إطار لا ينقلب والباب بيفتح
    up = norm3({ x: up0.x - normal.x * d, y: up0.y - normal.y * d, z: up0.z - normal.z * d }, RIGHT3);
    barDir = norm3({ x: up.y * normal.z - up.z * normal.y, y: up.z * normal.x - up.x * normal.z, z: up.x * normal.y - up.y * normal.x }, RIGHT3); }
  const pull = clamp01(o.pull ?? 0);
  const lever = o.kind === 'lever';
  const side = o.side === 'left' ? -1 : 1;
  const leverDrop = lever ? pull * 0.7 : 0; // r69 ذراع داخلي يدور لأسفل مع السحب واليد معه
  // r83 يد صلبة: كف أولًا ثم رسغ = كف − handDir×0.08 (كان انحراف 65-96مم عن الأساس)
  const palmPt = lever // r76 كف الذراع تسافر قوسه فعلًا (نصف قطر 70مم) + إزاحة كف عن الذراع
    ? add3(h, add3(add3(scale3(up, -0.07 * Math.sin(leverDrop)), scale3(barDir, 0.07 * Math.cos(leverDrop))), scale3(normal, 0.03))) /* r280 كف ذراع الباب كانت على مغزل الذراع نفسه وطرفه حر: إزاحة ابتدائية 70مم كانت ناقصة */ /* lensFix148 ذراع باب يدور حول مغزله العمودي على الصاج: إحداثي normal ثابت والقوس في مستوى الباب */
    : add3(h, add3(scale3(normal, 0.035 - 0.005 * pull), scale3(up, -0.01))); /* r280 أصابع سحب الباب ما كانتش تخطف خلف القضيب أبدًا وتبعد أكثر مع السحب */ // خطاف: كف أمام القضيب وأصابع لأعلى خلفه
  const handDir83 = lever
    ? norm3(add3(scale3(up, -Math.cos(leverDrop)), scale3(barDir, -Math.sin(leverDrop))), scale3(up, -1)) // lensFix148 أصابع تنزل مع الذراع في مستوى الباب
    : (() => { const raw332 = { x: normal.y * barDir.z - normal.z * barDir.y, y: normal.z * barDir.x - normal.x * barDir.z, z: normal.x * barDir.y - normal.y * barDir.x }; const hd342 = norm3(raw332, up); return hd342.y < -0.5 ? scale3(hd342, -1) : hd342; /* قلب بس لو نازل بشدة: قرب العمودي القلب كان قفزة */ /* r342 قلب handDir لأعلى ثابت طوال مسح الفتح فلا قفزة رسغ، وقضيب بإشارة سالبة لا يقلب الأصابع لتحت */ })(); /* r332 أصابع باب السحب كانت تتجاهل اتجاه القضيب: يد موازية لقضيب عمودي بدل عبورها له */
  const wrist = add3(palmPt, scale3(handDir83, -0.08));
  const doorK = 0.90 + 0.10 * pull; /* r242 أصابع مقبض الباب كانت 75% معلّقة عند pull=0 ولا تقفل أبدًا */ // r73 خطاف يشد تحت الحمل فعلًا لا يرتخي 13% // r69 خطاف يشد لا يرتخي
  const doorBase = poseFor('door', { handleDiameter: o.handleDiameter });
  const pose = {}; for (const key of POSE_KEYS) pose[key] = (GRIP_POSES.none[key] ?? 0) + ((doorBase[key] ?? 0) - (GRIP_POSES.none[key] ?? 0)) * doorK; /* r275 wristDeviation غائب من none والباب فكان NaN لعظمة الرسغ */
  if (lever) { pose.thumb = 0.30; pose.opposition = 0.20; pose.wrist = 0.25; } // كف يضغط ذراعًا لأسفل لا خطاف سحب
  return {
    ok: [handle?.x, handle?.y, handle?.z].every(v => Number.isFinite(v) && Math.abs(v) <= 1e4), kind: lever ? 'lever' : 'pull', pull, handle: h, wrist, palm: palmPt,
    handFrame: (() => { // r83 إطار يد صلبة متعامد وchirality=side: palm=wrist+handDir×0.08
      const P = scale3(normal, -1); // lensFix148 كف يواجه الصاج ثابتًا مع دوران المغزل فيبقى متعامدًا
      const F = handDir83;
      const T0 = norm3({ x: F.y * P.z - F.z * P.y, y: F.z * P.x - F.x * P.z, z: F.x * P.y - F.y * P.x }, barDir);
      return { wrist, palm: palmPt, handDir: F, palmNormal: P, fingerDir: F, thumbDir: scale3(T0, side) }; })(),
    pose, angles: fingerAngles(pose),
  };
}

// r85 مسكة مفتاح: قرصة على وجهي رأس المفتاح ولف حول محور القفل.
// pinchCenter مركز القرصة عند جلوس النصل؛ axis اتجاه الإدخال، turn -1..1،
// insert 0..1. أبعاد الرأس معاملات معلنة (مرجع 28×6مم، نصل 32مم) لا قياس موديل.
export function keyGrip(pinchCenter, opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const C0 = v3(pinchCenter);
  const A = norm3(v3(o.axis, scale3(FWD3, -1)), scale3(FWD3, -1));
  const upIn = v3(o.up, UP3); const dUp = dot3(upIn, A);
  let U = norm3(sub3(upIn, scale3(A, dUp)), RIGHT3);
  if (Math.abs(dot3(U, A)) > 0.5) U = norm3(sub3(RIGHT3, scale3(A, A.x)), UP3);
  const S = norm3({ x: A.y * U.z - A.z * U.y, y: A.z * U.x - A.x * U.z, z: A.x * U.y - A.y * U.x }, RIGHT3); // A×U عمودي على وجهي الرأس
  const side = o.side === 'left' ? -1 : 1;
  const W = Math.min(0.040, Math.max(0.020, Number.isFinite(o.headWidth) ? o.headWidth : 0.028));
  const t = Math.min(0.018, Math.max(0.002, Number.isFinite(o.headThickness) ? o.headThickness : 0.006));
  const insert = clamp01(o.insert ?? 1);
  const turnRaw = Number.isFinite(o.turn) ? o.turn : 0;
  const turn = Math.min(1, Math.max(-1, turnRaw));
  const seatK = Math.min(1, Math.max(0, (insert - 0.85) / 0.15)); // لا لف قبل جلوس النصل
  const theta = 0.96 * turn * seatK;
  const C = sub3(C0, scale3(A, (1 - insert) * 0.032));
  const rot = (v) => { const c = Math.cos(theta), s = Math.sin(theta);
    const cr = { x: A.y * v.z - A.z * v.y, y: A.z * v.x - A.x * v.z, z: A.x * v.y - A.y * v.x };
    return add3(add3(scale3(v, c), scale3(cr, s)), scale3(A, dot3(A, v) * (1 - c))); }; // رودريغز حول محور القفل
  const Ur = rot(U), Sr = rot(S);
  const F = norm3(add3(add3(scale3(A, 0.86), scale3(Ur, -0.28)), scale3(Sr, 0.42 * side)), A);
  const P0 = scale3(Sr, -side); const P = norm3(sub3(P0, scale3(F, dot3(P0, F))), scale3(Sr, -side));
  const T = scale3(norm3({ x: F.y * P.z - F.z * P.y, y: F.z * P.x - F.x * P.z, z: F.x * P.y - F.y * P.x }, Sr), side);
  const wrist = sub3(C, scale3(F, 0.08)); // يد صلبة: كف = رسغ + handDir×0.08
  const contact = (a, u, s) => add3(C, add3(add3(scale3(A, a), scale3(Ur, u)), scale3(Sr, s)));
  const pose = poseFor('key', { headThickness: t });
  const squeeze = 0.06 * Math.abs(turn) * seatK;
  for (const k of ['thumb', 'index', 'middle']) pose[k] = Math.min(0.55, pose[k] + squeeze);
  pose.wrist = 0.10 - 0.15 * turn * seatK;
  pose.wristDeviation = Math.min(JOINT_LIMITS.wristDeviationUlnar, Math.max(JOINT_LIMITS.wristDeviationRadial, side * Math.min(JOINT_LIMITS.wristDeviationUlnar, Math.max(JOINT_LIMITS.wristDeviationRadial, 0.18 + 0.22 * turn * seatK)))); /* r353 مفتاح يسار كان يتجاوز حد الانحراف الكعبري ويناقض angles */ /* r352 قصّ بعد المرآة كان يفقد يسار 0.05راديان */ /* r250 مفتاح اليد اليسرى كان بنفس انحراف/دوران اليمنى بلا عكس تشريحي */
  return { ok: [pinchCenter?.x, pinchCenter?.y, pinchCenter?.z].every(v => Number.isFinite(v) && Math.abs(v) <= 1e4),
    pinchCenter: C, wrist, palm: C, theta, needsRegrip: Math.abs(turnRaw) > 1, forearmRotation: side * 0.75 * theta,
    handFrame: { wrist, palm: C, handDir: F, palmNormal: P, fingerDir: F, thumbDir: T },
    contacts: { thumb: contact(-0.004, 0.25 * W, -side * (t / 2 + 0.004)),
      index: contact(0.005, -0.21 * W, side * (t / 2 + 0.004)),
      middle: contact(-0.007, -0.21 * W, side * (t / 2 + 0.004)) }, // إزاح 0.46W ذراع عزم اللف، لبّة على 4مم من الوجه
    pose, angles: fingerAngles(pose) };
}

// انحناء 0..1 لزوايا مفاصل حقيقية بالراديان بحدود تشريحية: MCP لحد 85°،
// PIP لحد 100°، DIP لحد 70°، والإبهام أقل مع معارضة CMC. المضيف يطبقها
// على عظام الأصابع مباشرة بدل ما يخترع تحويله.
const FINGER_LIMITS = { thumb: [0.70, 0.85, 1.25], // إبهام CMC/MCP/IP: المفصل الأخير يثني ~72°، صفره كان يبقي طرف الإبهام مستقيمًا في كل مسكة
  index: [1.48, 1.75, 1.22], middle: [1.48, 1.75, 1.22], ring: [1.48, 1.75, 1.22], pinky: [1.48, 1.75, 1.22] };
const FINGER_ENTRIES = Object.entries(FINGER_LIMITS);
export function fingerAngles(pose) {
  const out = {};
  for (const [finger, limits] of FINGER_ENTRIES) {
    const curl = pose && Object.hasOwn(pose, finger) ? clamp01(pose[finger]) : GRIP_POSES.none[finger]; // ناقص ياخد none، وفاسد صريح يتصفر
    out[finger] = { mcp: curl * limits[0], pip: curl * limits[1], dip: curl * limits[2] };
  }
  const opposition = pose && Object.hasOwn(pose, 'opposition') ? clamp01(pose.opposition) : GRIP_POSES.none.opposition;
  out.thumb.opposition = opposition * JOINT_LIMITS.thumbOpposition;
  const avgCurl247 = ['index','middle','ring','pinky'].reduce((a,k)=>a+(pose && Object.hasOwn(pose,k) ? clamp01(pose[k]) : GRIP_POSES.none[k]),0)/4; out.spread = (pose && Object.hasOwn(pose, 'spread') ? clamp01(pose.spread) : GRIP_POSES.none.spread) * 0.8 * (1 - 0.75 * avgCurl247); /* r247 انتشار لا ينكمش مع الثني: قبضة+مروحة كاملة مستحيلة */ /* r224 انتشار صينية 0.65 كان مروحة 13 درجة بس مقابل 35-50 واقعيًا */ out.spreadPerGap = out.spread / 3; // 4 أصابع بينها 3 فجوات لا 4: الربع كان ينقص المروحة الكلية 25% عند التطبيق فجوةً فجوة
  out.wrist = Number.isFinite(pose?.wrist) ? Math.min(JOINT_LIMITS.wrist, Math.max(-JOINT_LIMITS.wrist, pose.wrist)) : 0;
  out.wristDeviation = Number.isFinite(pose?.wristDeviation) ? Math.min(JOINT_LIMITS.wristDeviationUlnar, Math.max(JOINT_LIMITS.wristDeviationRadial, pose.wristDeviation)) : 0; // r84
  return out;
}

// يدا الجادون: قبضتان على طرفي جادون عرضه ~0.60م، بتلفا مع زاوية
// التوجيه وبتميلا مع ميلان الموتوسيكل في الملف (lean راديان، موجب
// يمين). الرسغ خلف القبضة 7سم ناحية السائق وأوطى منها بسنتيمترين:
// كف فوق القبضة المطاطية لا رسغ مكسور لفوق. حساب نقي للمضيف يركّبه
// على هيكله؛ الإحداثيات محلية: x يمين، y أعلى، z ناحية السائق.
export function motorcycleHands(center = { x: 0, y: 1.04, z: -0.42 }, steer = 0, lean = 0, halfWidth = 0.30) {
  const cx = sane(center?.x), cy = sane(center?.y, 1.04), cz = sane(center?.z, -0.42);
  const st = Number.isFinite(steer) ? Math.min(0.65, Math.max(-0.65, steer)) : 0;
  const ln = Number.isFinite(lean) ? Math.min(0.7, Math.max(-0.7, lean)) : 0;
  const hw = Number.isFinite(halfWidth) ? Math.min(0.38, Math.max(0.22, halfWidth)) : 0.30;
  const cs = Math.cos(st), sn = Math.sin(st), cl = Math.cos(ln), sl = Math.sin(ln);
  const side = (s) => {
    // نقطة القبضة: توجيه حول محور عمودي ثم ميلان حول محور أمامي
    const gx = s * hw * cs, gz = -s * hw * sn;
    const palm = { x: cx + gx * cl, y: cy - gx * sl, z: cz + gz };
    const _wl300 = Math.hypot(sn * cl, -0.25 - sn * sl, cs) || 1, wx270 = 0.08 * sn * cl / _wl300, wy270 = 0.08 * (-0.25 - sn * sl) / _wl300, wz270 = 0.08 * cs / _wl300; /* r300 رسغ جادون كان 82.5-90مم لا 80 */ /* r280 إشارة رسغ جادون يمين كانت معكوسة: خطأ 97مم عند اللف وlean لا يدير الإزاحة */ return { palm, wrist: { x: palm.x + wx270, y: palm.y + wy270, z: palm.z + wz270 }, handFrame: { side: s, steer: st, lean: ln }, /* r270 رسغ جادون ثابت المحاور كان ينحرف 36° عند اللف وطوله 72مم لا 80 */
      gripDiameter: 0.032, side: s };
  };
  return { left: side(-1), right: side(1), steer: st, lean: ln,
    pose: poseFor('motorcycle', { gripDiameter: 0.032 }) };
}

// يد الحزام المعلّق: خطاف أصابع داخل حلقة على ارتفاع ~2.0م، والحلقة
// بتتأرجح مع اهتزاز العربية (sway pitch/roll -1..1) فاليد تتبعها
// بتأخير بندولي بسيط بدل ما تلزق في نقطة ثابتة والجسم يميل تحتها.
export function strapHand(anchor = { x: -0.55, y: 2.02, z: -0.10 }, sway = {}, width324 = 0.04) { const strapW324 = Number.isFinite(width324) && width324 > 0 ? Math.min(0.08, Math.max(0.01, width324)) : 0.04; /* r324 عرض حزام واحد بين المتحكم وstrapHand لا وضعيتان في نفس الإطار */
  const ax = sane(anchor?.x, -0.55), ay = sane(anchor?.y, 2.02), az = sane(anchor?.z, -0.10);
  const pitch = Number.isFinite(sway?.pitch) ? Math.min(1, Math.max(-1, sway.pitch)) : 0;
  const roll = Number.isFinite(sway?.roll) ? Math.min(1, Math.max(-1, sway.roll)) : 0;
  const swing = 0.16; // طول الحزام الحر تحت السكة
  const dx149 = roll * swing * 0.55, dz149 = -pitch * swing * 0.55; // r149 بندول صلب: هبوط من طول الحزام لا تمدد 22.6مم
  const palm = { x: ax + dx149, y: ay - Math.sqrt(Math.max(0, swing * swing - dx149 * dx149 - dz149 * dz149)), z: az + dz149 };
  return { palm, wrist: { x: palm.x, y: palm.y - 0.076, z: palm.z + 0.025 }, /* r300 عقد يد صلبة 80مم: حزام كان 94.9مم */
    strapWidth: strapW324, sway: { pitch, roll },
    pose: poseFor('strap', { strapWidth: strapW324 }) };
}
