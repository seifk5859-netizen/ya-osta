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
  thumbOpposition: 1.0,                 // معارضة إبهام CMC (~57°)
});

// انحناء كل إصبع 0..1 (0 مفرود، 1 مقبوض كليًا) + انتشار + معارضة إبهام
// (دوران قاعدة الإبهام ليواجه الأصابع؛ بلا معارضة يبدو الإبهام مثنيًا في
// مستوى الأصابع نفسه وهو ما لا يفعله إبهام حقيقي في أي مسكة).
export const GRIP_POSES = {
  none:     { thumb: 0.25, index: 0.30, middle: 0.35, ring: 0.40, pinky: 0.45, spread: 0.20, wrist: 0.00, opposition: 0.15 },
  phone:    { thumb: 0.55, index: 0.50, middle: 0.55, ring: 0.58, pinky: 0.65, spread: 0.10, wrist: -0.35, opposition: 0.85 }, // أصابع خلف موبايل 8مم لا قبضة كاملة؛ خنصر تحت القاعدة أكثر
  steering: { thumb: 0.70, index: 0.80, middle: 0.85, ring: 0.90, pinky: 0.90, spread: 0.05, wrist: 0.10, opposition: 0.55 },
  gear:     { thumb: 0.45, index: 0.75, middle: 0.80, ring: 0.85, pinky: 0.85, spread: 0.08, wrist: -0.15, opposition: 0.60 },
  bag:      { thumb: 0.60, index: 0.95, middle: 1.00, ring: 1.00, pinky: 0.95, spread: 0.02, wrist: 0.05, opposition: 0.70 },
  tray:     { thumb: 0.35, index: 0.15, middle: 0.10, ring: 0.15, pinky: 0.25, spread: 0.65, wrist: 0.45, opposition: 0.30 },
};

for (const p of Object.values(GRIP_POSES)) Object.freeze(p); Object.freeze(GRIP_POSES); // جداول مجمدة: عبث خارجي لا يغير كل النسخ
// اصطلاح الرسغ: موجب = بسط (ظهر اليد للخلف/لأعلى كحمل صينية)، سالب = ثني (كموبايل). spread = مروحة كلية 0..1.
// وضعية حسب حجم الشيء: طارة أسمك/أكبر قبضة أقل، مقبض فتيس أسمك قبضة أقل، موبايل أسمك انحناء أكثر.
export function poseFor(name, object = {}) {
  const base = { ...(Object.hasOwn(GRIP_POSES, name) ? GRIP_POSES[name] : GRIP_POSES.none) };
  const o = (object && typeof object === 'object') ? object : {};
  const scaleFingers = f => { for (const k of ['index','middle','ring','pinky']) base[k] = Math.min(1, Math.max(0, base[k] * f)); };
  if (name === 'steering' && Number.isFinite(o.radius)) scaleFingers(Math.min(1.15, Math.max(0.75, 0.19 / Math.min(0.30, Math.max(0.10, o.radius)))));
  if (name === 'gear' && Number.isFinite(o.knobDiameter)) scaleFingers(Math.min(1.2, Math.max(0.7, 0.045 / Math.min(0.09, Math.max(0.02, o.knobDiameter)))));
  if (name === 'phone' && Number.isFinite(o.thickness)) scaleFingers(Math.min(1.6, Math.max(0.8, Math.min(0.03, Math.max(0.004, o.thickness)) / 0.008 * 0.55 + 0.45)));
  return base;
}
const clamp01 = (v) => v === Infinity ? 1 : v === -Infinity ? 0 : Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0)); // blendGrip(Infinity) نهاية لا بداية
const smooth = (t) => t * t * (3 - 2 * t); // smoothstep: بداية ونهاية بلا سرعة مفاجئة
const poseOf = (name) => Object.hasOwn(GRIP_POSES, name) ? GRIP_POSES[name] : GRIP_POSES.none;
const POSE_KEYS = Object.keys(GRIP_POSES.none);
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
  for (const key of POSE_KEYS) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
}

// أطوال ذراع آمنة ومدى وصول تشريحي: ثني كوع بين 10° و145°، فلا هدف
// قريب من الصدر يثني الساعد مستحيلًا ولا هدف بعيد يفرط امتداد الكوع.
const armLens = (arm) => { // نسب تشريحية: عضد/ساعد 0.85-1.35 ومجموع 0.45-0.75م، لا ذراع 1.2م
  let L1 = Math.min(0.42, Math.max(0.20, Number.isFinite(arm?.upper) ? arm.upper : ARM.upper));
  let L2 = Math.min(0.38, Math.max(0.18, Number.isFinite(arm?.fore) ? arm.fore : ARM.fore));
  const ratio = L1 / L2; if (ratio > 1.35) L1 = L2 * 1.35; else if (ratio < 0.85) L2 = L1 / 0.85;
  return { L1, L2 }; };
const reachFor = (L1, L2, flexion) => Math.sqrt(Math.max(0,
  L1 * L1 + L2 * L2 + 2 * L1 * L2 * Math.cos(flexion))); // مسافة كتف→رسغ عند ثني معين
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
    clampedDist: clamped,
  };
}

// --- IK ثلاثي الأبعاد: جسم واحد بمفاصل متقاربة ---
// الثنائي وحده لا يكفي الدركسيون: نقطة الطارة في مستوى الطارة، والكتف
// خلفها ~0.44م؛ إسقاط الكتف في مستوى الطارة يجعل الهدف أقرب من أدنى
// مدى فتُطرد اليد عن الطارة سنتيمترات. هنا الكتف والهدف والكوع في فضاء
// واحد، وpoleDir اتجاه يميل له الكوع (أسفل/للخارج/للخلف عادة).
const v3 = (p, d = { x: 0, y: 0, z: 0 }) => ({
  x: sane(p?.x, d.x), y: sane(p?.y, d.y), z: sane(p?.z, d.z),
});
const sub3 = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add3 = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const scale3 = (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len3 = (a) => Math.hypot(a.x, a.y, a.z);
const norm3 = (a, fallback) => { const l = len3(a); return l > 1e-9 ? scale3(a, 1 / l) : fallback; };
// مركبة اتجاه عمودية على محور، مُطبعة؛ null لو موازٍ للمحور.
const perp3 = (dir, axis) => {
  const dn = norm3(dir, null); if (!dn) return null; // تطبيع أولًا: مقدار pole صغير لا يقلب الكوع فوق الكتف
  const p = sub3(dn, scale3(axis, dot3(dn, axis)));
  return len3(p) > 1e-6 ? norm3(p) : null;
};
const anyPerp3 = (axis) => perp3(Math.abs(axis.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 }, axis);

export function solveArmIK3D(shoulder, target, poleDir = { x: 0, y: -1, z: 0 }, arm = ARM, opts = {}) {
  const { L1, L2 } = armLens(arm);
  const s = v3(shoulder), t = v3(target, s);
  const delta = sub3(t, s);
  const origDist = len3(delta);
  const { min: minReach, max: maxReach } = reachLimits(L1, L2);
  const axis = origDist > 1e-9 ? scale3(delta, 1 / origDist) : { x: 0, y: -1, z: 0 }; // هدف عند الكتف: رسغ أسفله
  const clamped = Math.min(maxReach, Math.max(minReach, origDist));
  const hand = add3(s, scale3(axis, clamped));
  const a = (L1 * L1 - L2 * L2 + clamped * clamped) / (2 * clamped);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  // جهة الكوع: من pole، ممزوجة باتجاه الكوع السابق إن وُجد حتى لا ينقلب
  // الكوع فجأة حين يمر محور الذراع قرب اتجاه pole (نقطة انقلاب كلاسيكية).
  const polePerp = perp3(v3(poleDir, { x: 0, y: -1, z: 0 }), axis);
  const prevPerp = opts?.prevElbowDir ? perp3(v3(opts.prevElbowDir), axis) : null;
  let elbowDir;
  if (polePerp && prevPerp) elbowDir = norm3(add3(polePerp, scale3(prevPerp, 0.65)), prevPerp);
  else elbowDir = polePerp ?? prevPerp ?? anyPerp3(axis);
  const elbow = add3(add3(s, scale3(axis, a)), scale3(elbowDir, h));
  const interior = Math.acos(Math.min(1, Math.max(-1,
    (L1 * L1 + L2 * L2 - clamped * clamped) / (2 * L1 * L2))));
  return {
    elbow, hand, wrist: hand, elbowDir, axis,
    upperDir: norm3(sub3(elbow, s), axis),
    foreDir: norm3(sub3(hand, elbow), axis),
    elbowFlexion: Math.PI - interior,
    reached: origDist <= maxReach && origDist >= minReach,
    reachError: len3(sub3(hand, t)),
    clampedDist: clamped,
  };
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
  let wrist = null, elbowDir = null, prevShoulder = null;
  return {
    update(shoulder, target, dt, poleDir = o.pole ?? { x: 0, y: -1, z: 0 }) {
      const s = v3(shoulder), t = v3(target, s);
      const { L1, L2 } = armLens(arm);
      const { min: minReach, max: maxReach } = reachLimits(L1, L2);
      const delta = sub3(t, s), dist = len3(delta);
      const axis = dist > 1e-9 ? scale3(delta, 1 / dist)
        : wrist ? norm3(sub3(wrist, s), { x: 0, y: -1, z: 0 }) : { x: 0, y: -1, z: 0 };
      const desired = add3(s, scale3(axis, Math.min(maxReach, Math.max(minReach, dist))));
      const step = dt === Infinity ? 0.5 : Number.isFinite(dt) ? Math.min(0.5, Math.max(0, dt)) : 0;
      if (wrist && prevShoulder) { // حركة جسم صلبة: الكتف والهدف يتحركان معًا فالرسغ يتبع بلا عقاب سرعة ولا تمدد ساعد
        wrist = add3(wrist, sub3(s, prevShoulder));
        const rel0 = sub3(wrist, s), r0 = len3(rel0);
        if (r0 > 1e-9 && (r0 > maxReach || r0 < minReach))
          wrist = add3(s, scale3(rel0, Math.min(maxReach, Math.max(minReach, r0)) / r0));
      }
      const flexionFor = r => Math.PI - Math.acos(Math.min(1, Math.max(-1,
        (L1 * L1 + L2 * L2 - r * r) / (2 * L1 * L2))));
      const prevWrist = wrist;
      if (!wrist) wrist = desired; // أول إطار: تهيئة لا قفزة من العدم
      else {
        const cap = maxWristSpeed * step;
        const moveLen = len3(sub3(desired, wrist));
        const axisAngle = Math.acos(Math.min(1, Math.max(-1,
          dot3(norm3(sub3(wrist, s), axis), norm3(sub3(desired, s), axis)))));
        const flexionSnap = Math.abs(flexionFor(len3(sub3(desired, s))) - flexionFor(len3(sub3(wrist, s))));
        if (moveLen <= cap && axisAngle <= maxAxisSpeed * step && flexionSnap <= maxElbowFlexionSpeed * step) wrist = desired; // الالتقاط المباشر لا يتجاوز سرعة محور ولا ثني كوع
        else {
          // حركة كروية حول الكتف (اتجاه + نصف قطر) لا ديكارتية: الخط
          // المستقيم قرب الكتف يمر بالتفرد فينقلب الاتجاه ويقفز الرسغ،
          // والقوس حول الكتف يبقي الخطوة محدودة والمسافة داخل المدى.
          const rel = sub3(wrist, s), r0 = Math.max(minReach, Math.min(maxReach, len3(rel)));
          const dir0 = norm3(rel, axis);
          const relD = sub3(desired, s), rD = len3(relD), dirD = norm3(relD, dir0);
          const cosA = Math.min(1, Math.max(-1, dot3(dir0, dirD)));
          const angle = Math.acos(cosA), arc = angle * r0, radial = Math.abs(rD - r0);
          const budget = Math.max(1e-9, arc + radial);
          const turn = Math.min(angle, (cap * arc / budget) / r0, maxAxisSpeed * step);
          const interior0 = Math.PI - flexionFor(r0);
          const flex0 = flexionFor(r0), rFlexLo = reachFor(L1, L2, flex0 + maxElbowFlexionSpeed * step), rFlexHi = reachFor(L1, L2, flex0 - maxElbowFlexionSpeed * step);
          const r1 = Math.min(rFlexHi, Math.max(rFlexLo, r0 + Math.sign(rD - r0) * Math.min(radial, cap * radial / budget))); // قص شعاعي تام: تقريب خطي كان يخترق سقف الثني 4-9% // قرب الاستقامة: شعاعي صغير يعني ثنيًا ضخمًا فيُحدّ بالمعدل الزاوي
          let dir1 = dir0;
          if (turn > 1e-9) {
            // محور الدوران: عمودي على الاتجاهين؛ عند التعاكس التام يدور
            // حول جهة الكوع فلا يختار جهة عشوائية كل إطار
            let rotAxis = { x: dir0.y * dirD.z - dir0.z * dirD.y,
              y: dir0.z * dirD.x - dir0.x * dirD.z, z: dir0.x * dirD.y - dir0.y * dirD.x };
            if (len3(rotAxis) < 1e-6) rotAxis = elbowDir ?? anyPerp3(dir0);
            rotAxis = norm3(rotAxis, anyPerp3(dir0));
            const cross = { x: rotAxis.y * dir0.z - rotAxis.z * dir0.y,
              y: rotAxis.z * dir0.x - rotAxis.x * dir0.z, z: rotAxis.x * dir0.y - rotAxis.y * dir0.x };
            dir1 = norm3(add3(add3(scale3(dir0, Math.cos(turn)), scale3(cross, Math.sin(turn))),
              scale3(rotAxis, dot3(rotAxis, dir0) * (1 - Math.cos(turn)))), dir0);
          }
          wrist = add3(s, scale3(dir1, Math.min(maxReach, Math.max(minReach, r1))));
        }
      }
      if (prevWrist) { const disp = sub3(wrist, prevWrist), dl = len3(disp), capG = maxWristSpeed * step;
        if (dl > capG) wrist = add3(prevWrist, scale3(disp, capG / dl)); } // حد سرعة عالمي: حركة كتف لا تجرّ الرسغ فوق الحد ولا قفزة dt=0
      const ik = solveArmIK3D(s, wrist, poleDir, arm, { prevElbowDir: elbowDir });
      if (elbowDir) {
        // حد سرعة جهة الكوع داخل مستواها العمودي على المحور: أطوال العظم
        // تبقى دقيقة، والكوع يدور تدريجيًا بدل الجلدة عند تفرد pole
        const prevProj = perp3(elbowDir, ik.axis);
        if (prevProj) {
          const cosA = Math.min(1, Math.max(-1, dot3(prevProj, ik.elbowDir)));
          const angle = Math.acos(cosA), capA = maxElbowDirSpeed * step;
          let dir = ik.elbowDir;
          if (angle > capA) {
            const sinA = Math.sin(angle);
            dir = sinA > 1e-6
              ? norm3(add3(scale3(prevProj, Math.sin(angle - capA) / sinA),
                  scale3(ik.elbowDir, Math.sin(capA) / sinA)), prevProj)
              : prevProj; // تعاكس تام: ابقَ مكانك هذا الإطار بدل اختيار جهة عشوائية
          }
          const a = dot3(sub3(ik.elbow, s), ik.axis);
          const h = len3(sub3(ik.elbow, add3(s, scale3(ik.axis, a))));
          ik.elbow = add3(add3(s, scale3(ik.axis, a)), scale3(dir, h));
          ik.elbowDir = dir;
          ik.upperDir = norm3(sub3(ik.elbow, s), ik.axis);
          ik.foreDir = norm3(sub3(wrist, ik.elbow), ik.axis);
        }
      }
      elbowDir = ik.elbowDir; prevShoulder = s;
      return { ...ik, hand: wrist, wrist, targetError: len3(sub3(wrist, t)) };
    },
    reset() { wrist = null; elbowDir = null; prevShoulder = null; },
  };
}

// --- محرك انتقال مسكة بالزمن ---
// blendGrip لوحده بيخلي المضيف يحسب t بنفسه وكل مضيف يعملها بشكل مختلف،
// وقطع الانتقال في النص كان بيقفز. هنا الحالة عندنا: قطع الانتقال يبدأ
// من الوضعية الظاهرة فعلًا وبسرعتها الظاهرة (Hermite)، فلا قفزة موضع
// ولا وقفة مفاجئة ثم انطلاق من الصفر في منتصف حركة الأصابع.
export function createGripAnimator(initial = 'none') {
  let from = { ...poseOf(initial) };
  let vel0 = Object.fromEntries(POSE_KEYS.map((k) => [k, 0])); // سرعة بداية الانتقال (وضعية/ث)
  let toName = Object.hasOwn(GRIP_POSES, initial) ? initial : 'none';
  let elapsed = 1, duration = 0.28; // مدة انتقال واقعية لليد: ~ربع ثانية
  const current = () => {
    const u = duration > 0 ? Math.min(1, Math.max(0, elapsed / duration)) : 1;
    const b = poseOf(toName), out = {};
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2;
    for (const key of POSE_KEYS)
      out[key] = clampPoseValue(key, h00 * from[key] + h10 * duration * vel0[key] + h01 * b[key]);
    return out;
  };
  const velocity = () => { // مشتقة الوضعية الظاهرة الآن، لكل مفتاح
    if (!(duration > 0) || elapsed >= duration) return Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));
    const u = Math.min(1, Math.max(0, elapsed / duration));
    const b = poseOf(toName), now = current(), out = {};
    for (const key of POSE_KEYS) {
      const d = ((6 * u ** 2 - 6 * u) * from[key] + (3 * u ** 2 - 4 * u + 1) * duration * vel0[key]
        + (-6 * u ** 2 + 6 * u) * b[key]) / duration;
      // عند حد تشريحي والسرعة تدفع للخارج، الظاهر فعليًا واقف عند الحد
      const hi = key === 'wrist' ? JOINT_LIMITS.wrist : 1;
      const lo = key === 'wrist' ? -JOINT_LIMITS.wrist : 0;
      out[key] = (now[key] >= hi - 1e-9 && d > 0) || (now[key] <= lo + 1e-9 && d < 0) ? 0 : d;
    }
    return out;
  };
  const begin = (name, d) => {
    const v = velocity(), f = current(); // التقط الاثنين قبل أي تغيير حالة
    const target = poseOf(name); vel0 = {}; // سقف سرعة بداية: تجاوز Hermite لا يثبّت قبضة كاملة ثم يخطفها
    for (const k of POSE_KEYS) { const capV = d > 0 ? 2 * Math.abs(target[k] - f[k]) / d : 0;
      vel0[k] = Math.min(capV, Math.max(-capV, v[k])); }
    from = f;
    toName = name;
    duration = d;
    elapsed = 0;
    if (d === 0) { from = { ...poseOf(name) }; vel0 = Object.fromEntries(POSE_KEYS.map((k) => [k, 0])); }
  };
  return {
    setGrip(name, dur) { // بلا مدة = مزامنة، ومدة صريحة لنفس المسكة تعيد ضبط الانتقال الجاري بلا قفزة
      if (!Object.hasOwn(GRIP_POSES, name)) return { ok: false, reason: 'unknown_grip' };
      let d = dur === undefined ? 0.28 : Number.isFinite(dur) ? Math.min(2, Math.max(0, dur)) : 0.28;
      if (d > 0 && d < 0.1) d = 0.1; // مدة ضئيلة = سرعة مفصل مستحيلة عند القطع
      if (name === toName) {
        if (dur !== undefined && d === 0) begin(name, 0); // قطع فوري صريح
        else if (dur !== undefined && elapsed < duration && d !== duration) begin(name, d); // إعادة توقيت بسرعة محفوظة
        return { ok: true, grip: name, already: true }; // مزامنة كل فريم لا تصفّر الانتقال ولا تطمس مدة مخصصة
      }
      begin(name, d);
      return { ok: true, grip: name };
    },
    update(dt) {
      const step = dt === Infinity ? 0.5 : Number.isFinite(dt) ? Math.min(0.5, Math.max(0, dt)) : 0; // Infinity يكمل الانتقال لا يجمّده // فريم بطيء يكمل انتقاله الحقيقي، وقفزة تبويب أطول تتقص عند نص ثانية
      elapsed += step;
      return { pose: current(), grip: toName, done: elapsed >= duration };
    },
    pose: current,
    get grip() { return toName; },
  };
}

// يدين على طارة الدركسيون: وضع 9 و3 (واقعي) بيلف مع زاوية الطارة،
// نصف قطر طارة عربية حقيقي ~0.19م. اليد الشمال تفضل شمال طول ما اللفة
// أقل من نص لفة؛ فوق كده المضيف يقرر يعيد مسك (hand-over-hand) فبنعلّم.
// النقطتان في مستوى الطارة؛ للذراعين كاملين استخدم createSteeringGrip.
export function steeringHands(center, wheelAngle = 0, radius = 0.19) {
  const cx = Number.isFinite(center?.x) ? Math.min(1e4, Math.max(-1e4, center.x)) : 0;
  const cy = Number.isFinite(center?.y) ? Math.min(1e4, Math.max(-1e4, center.y)) : 0;
  const r = Number.isFinite(radius) ? Math.min(0.30, Math.max(0.10, radius)) : 0.19;
  const a = Number.isFinite(wheelAngle) ? Math.atan2(Math.sin(wheelAngle), Math.cos(wheelAngle)) : 0; // زاوية ضخمة فاسدة لا تكدس اليدين في نقطة
  const left = { x: cx + r * Math.cos(Math.PI + a), y: cy + r * Math.sin(Math.PI + a) };
  const right = { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
  const frame = (pt, theta, sideSign) => ({ palm: pt, // نقطة تلامس الكف على الطارة
    wrist: { x: pt.x, y: pt.y }, wristOffset: 0.08, // الرسغ خلف الطارة 8سم نحو السائق في محور الطارة (يضيفه المضيف 3D)
    thumbAngle: wrap(Math.PI / 2 + a), // إبهامان لأعلى معًا ويدوران مع الطارة، لا متعاكسان
    palmAngle: wrap(theta + Math.PI), side: sideSign });
  return {
    left, right, radius: r, angle: a, onRim: true,
    leftAngle: wrap(Math.PI + a), rightAngle: a,
    leftTangent: wrap(Math.PI + a + Math.PI / 2), rightTangent: wrap(a + Math.PI / 2),
    leftFrame: frame(left, Math.PI + a, -1), rightFrame: frame(right, a, 1),
    needsRegrip: !Number.isFinite(wheelAngle) || Math.abs(wheelAngle) > Math.PI / 2,
  };
}

// مسكة دركسيون كاملة بذراعين متزامنتين في 3D: اليدان ملتصقتان بنقطتي
// 9 و3 على الطارة وبتلفا معها، والكوعان أسفل/للخارج بلا انقلاب، ولو
// الهدف أبعد من مدى مريح يتقدم حزام الكتف (protraction حتى 5سم، حركة
// لوح كتف حقيقية) قبل أن تنفصل اليد عن الطارة؛ أي انفصال متبقٍ يُقاس
// في rimError ويُعلَّم needsRegrip بدل إخفائه.
// إحداثيات: x يمين السائق، y أعلى، z نحو السائق (أمام العربية -z).
// الافتراضي: مركز طارة على بعد 0.40م من مستوى الكتفين وأسفلهما 9سم،
// ميل طارة 0.30 راديان (أعلاها أقرب للسائق)، كتفان ±0.20م.
export function createSteeringGrip(opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const center = v3(o.center ?? { x: 0, y: 1.33, z: -0.40 });
  const radius = Number.isFinite(o.radius) ? Math.min(0.30, Math.max(0.10, o.radius)) : 0.19;
  const tilt = Number.isFinite(o.tilt) ? Math.min(1, Math.max(-1, o.tilt)) : 0.30;
  const shoulders = {
    left: v3(o.shoulders?.left ?? { x: -0.20, y: 1.42, z: 0 }),
    right: v3(o.shoulders?.right ?? { x: 0.20, y: 1.42, z: 0 }),
  };
  const maxProtraction = Number.isFinite(o.protraction)
    ? Math.min(0.08, Math.max(0, o.protraction)) : 0.05;
  const { L1, L2 } = armLens(o.arm ?? ARM);
  const comfyReach = reachFor(L1, L2, 18 * Math.PI / 180); // أبعد من كده الكوع شبه مستقيم
  const solvers = {
    left: createArmSolver({ arm: o.arm ?? ARM, maxWristSpeed: 2.4, maxAxisSpeed: 6, maxElbowDirSpeed: 8, maxElbowFlexionSpeed: 11 }), // هندسة الطارة تفرض ثنيًا حتى 10.3راد/ث عند لف 360°/ث: سقف 3.5 كان يفصل اليد 85مم؛ نقطة الطارة عند لف سريع ~1.8م/ث
    right: createArmSolver({ arm: o.arm ?? ARM, maxWristSpeed: 2.4, maxAxisSpeed: 6, maxElbowDirSpeed: 8, maxElbowFlexionSpeed: 11 }),
  };
  const up = { x: 0, y: Math.cos(tilt), z: Math.sin(tilt) };
  const rimPoint = (theta) => add3(center, add3(
    scale3({ x: 1, y: 0, z: 0 }, radius * Math.cos(theta)),
    scale3(up, radius * Math.sin(theta))));
  const wheelNormal = { x: 0, y: -Math.sin(tilt), z: Math.cos(tilt) }; // نحو السائق
  const solveSide = (side, theta, dt) => {
    const rim = rimPoint(theta);
    const wristTarget = add3(rim, scale3(wheelNormal, 0.08)); // رسغ خلف الطارة بطول كف، لا على خط منتصفها
    const base = shoulders[side];
    const toRim = sub3(wristTarget, base), d = len3(toRim);
    const protraction = d > comfyReach ? Math.min(maxProtraction, d - comfyReach) : 0;
    const shoulder = protraction > 0 ? add3(base, scale3(toRim, protraction / d)) : base;
    const pole = side === 'left' ? { x: -0.55, y: -1, z: 0.35 } : { x: 0.55, y: -1, z: 0.35 };
    const ik = solvers[side].update(shoulder, wristTarget, dt, pole);
    const radial = norm3(sub3(rim, center), { x: 1, y: 0, z: 0 });
    const thumbDir = norm3(sub3(up, scale3(radial, up.x*radial.x + up.y*radial.y + up.z*radial.z)), up); // إبهام لأعلى في 9 و3
    return { ...ik, rimPoint: rim, wristTarget, rimError: len3(sub3(sub3(ik.hand, scale3(wheelNormal, 0.08)), rim)), shoulder, protraction,
      handFrame: { wrist: ik.hand, palm: rim, palmNormal: norm3(add3(scale3(radial, -0.85), scale3(wheelNormal, -0.5)), scale3(wheelNormal, -1)), thumbDir } // كف يواجه مركز الطارة مع ميل أمامي، لا يدفعها كحائط
      }; // rimError عند تلامس الكف لا الرسغ
  };
  return {
    update(wheelAngle, dt) {
      const a = Number.isFinite(wheelAngle) ? Math.atan2(Math.sin(wheelAngle), Math.cos(wheelAngle)) : 0;
      const left = solveSide('left', Math.PI + a, dt);
      const right = solveSide('right', a, dt);
      const onRim = left.rimError <= 0.002 && right.rimError <= 0.002;
      return {
        left, right, angle: a, radius, onRim,
        needsRegrip: !Number.isFinite(wheelAngle) || Math.abs(wheelAngle) > Math.PI / 2 || !onRim,
      };
    },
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

export function gearPath(from, to, t, origin = { x: 0, y: 0, z: 0 }) {
  const okFrom = Object.hasOwn(GEAR_GATES, from), okTo = Object.hasOwn(GEAR_GATES, to);
  const A = GEAR_GATES[okFrom ? from : 'N'], B = GEAR_GATES[okTo ? to : 'N'];
  const org = v3(origin);
  // نقاط الطريق: خروج لحياد العمود، عبور، دخول — أو مباشرة في نفس العمود
  const pts = A.x === B.x ? [A, B] : [A, { x: A.x, y: 0, z: 0 }, { x: B.x, y: 0, z: 0 }, B];
  // تقويس الزوايا ببيزيه تربيعي نصف قطره 8مم، ثم معايرة بطول القوس
  const FILLET = 0.008, segs = [];
  let cursor = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const corner = pts[i], prev = pts[i - 1], next = pts[i + 1];
    const inDir = norm3(sub3(corner, prev), { x: 0, y: 0, z: 1 });
    const outDir = norm3(sub3(next, corner), { x: 0, y: 0, z: 1 });
    const f = Math.min(FILLET, len3(sub3(corner, prev)) / 2, len3(sub3(next, corner)) / 2);
    const p0 = sub3(corner, scale3(inDir, f)), p1 = add3(corner, scale3(outDir, f));
    segs.push({ type: 'line', from: cursor, to: p0 });
    segs.push({ type: 'quad', from: p0, ctrl: corner, to: p1 });
    cursor = p1;
  }
  segs.push({ type: 'line', from: cursor, to: pts[pts.length - 1] });
  const segLen = (s) => s.type === 'line' ? len3(sub3(s.to, s.from))
    : (() => { let l = 0, p = s.from; for (let i = 1; i <= 16; i++) { const q = quadAt(s, i / 16); l += len3(sub3(q, p)); p = q; } return l; })();
  const quadAt = (s, u) => add3(add3(scale3(s.from, (1 - u) ** 2), scale3(s.ctrl, 2 * u * (1 - u))), scale3(s.to, u ** 2));
  const lengths = segs.map(segLen);
  const totalLen = lengths.reduce((x, y) => x + y, 0);
  const k = smooth(clamp01(t));
  let remain = k * totalLen, knob = B;
  for (let i = 0; i < segs.length; i++) {
    if (remain <= lengths[i] || i === segs.length - 1) {
      const u = lengths[i] > 1e-9 ? Math.min(1, remain / lengths[i]) : 1;
      knob = segs[i].type === 'line'
        ? add3(segs[i].from, scale3(sub3(segs[i].to, segs[i].from), u)) : quadAt(segs[i], u);
      break;
    }
    remain -= lengths[i];
  }
  const lever = 0.27; knob = { ...knob, y: Math.sqrt(Math.max(0.01, lever*lever - knob.x*knob.x - knob.z*knob.z)) - lever }; // قوس ذراع النقلة: المقبض ينزل 10-15مم عند الأطراف لا مستوى أفقي
  const knobAbs = add3(org, knob);
  const squeeze = Math.sin(Math.PI * clamp01(t)); // قبضة تشد في منتصف النقلة
  return {
    ok: okFrom && okTo, from: okFrom ? from : 'N', to: okTo ? to : 'N',
    knob: knobAbs,
    hand: add3(knobAbs, { x: 0, y: 0.05, z: 0.02 }), // رسغ فوق المقبض وكف عليه
    wrist: add3(knobAbs, { x: 0, y: 0.05, z: 0.02 }),
    pose: blendGrip('gear', 'bag', 0.25 * squeeze),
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
  const start = { x: -side * width * 0.30, y: -height * 0.18 }; // أبعد نقطة يصلها الإبهام عبر الشاشة
  const end = { x: side * width * 0.34, y: height * 0.10 };
  const ang = (p) => Math.atan2(p.y - cmc.y, p.x - cmc.x);
  const rad = (p) => Math.hypot(p.x - cmc.x, p.y - cmc.y);
  const k = smooth(clamp01(t));
  let dAng = ang(end) - ang(start); dAng = Math.atan2(Math.sin(dAng), Math.cos(dAng)); const a = ang(start) + dAng * k; // لا دوران 302° لموبايل قصير
  const r = Math.min(0.095, rad(start) + (rad(end) - rad(start)) * k); // سقف طول إبهام تشريحي: موبايل كبير يحتاج إعادة مسك لا تمدد
  const tip = { x: cmc.x + r * Math.cos(a), y: cmc.y + r * Math.sin(a) };
  const opposition = 0.55 + 0.35 * Math.sin(Math.PI * clamp01(t)); // ذروة معارضة منتصف المسحة
  const pose = { ...GRIP_POSES.phone, thumb: 0.40 + 0.25 * k, opposition };
  return { tip, cmc, opposition, pose, angles: fingerAngles(pose), reached: rad(end) <= 0.095 + 1e-9, needsRegrip: rad(end) > 0.095 }; // موبايل كبير: علم صريح لا توقف صامت
}

// انحناء 0..1 لزوايا مفاصل حقيقية بالراديان بحدود تشريحية: MCP لحد 85°،
// PIP لحد 100°، DIP لحد 70°، والإبهام أقل مع معارضة CMC. المضيف يطبقها
// على عظام الأصابع مباشرة بدل ما يخترع تحويله.
const FINGER_LIMITS = { thumb: [0.9, 1.1, 0.0], index: [1.48, 1.75, 1.22], middle: [1.48, 1.75, 1.22], ring: [1.48, 1.75, 1.22], pinky: [1.48, 1.75, 1.22] };
export function fingerAngles(pose) {
  const out = {};
  for (const [finger, limits] of Object.entries(FINGER_LIMITS)) {
    const curl = pose && Object.hasOwn(pose, finger) ? clamp01(pose[finger]) : GRIP_POSES.none[finger]; // ناقص ياخد none، وفاسد صريح يتصفر
    out[finger] = { mcp: curl * limits[0], pip: curl * limits[1], dip: curl * limits[2] };
  }
  const opposition = pose && Object.hasOwn(pose, 'opposition') ? clamp01(pose.opposition) : GRIP_POSES.none.opposition;
  out.thumb.opposition = opposition * JOINT_LIMITS.thumbOpposition;
  out.spread = (pose && Object.hasOwn(pose, 'spread') ? clamp01(pose.spread) : GRIP_POSES.none.spread) * 0.35; out.spreadPerGap = out.spread / 4; // spread مروحة كلية، ولكل فجوة ربعها
  out.wrist = Number.isFinite(pose?.wrist) ? Math.min(JOINT_LIMITS.wrist, Math.max(-JOINT_LIMITS.wrist, pose.wrist)) : 0;
  return out;
}
