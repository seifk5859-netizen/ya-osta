// مسكات البطل: وضعيات أصابع + IK ذراع (عظمتان) — حساب خالص بلا رسم،
// عشان مختار يوصله على أي هيكل شخصية من غير ما الشريحة تلمس index.html.
// كل الأطوال بالمتر وبمقاس إنسان بالغ واقعي.
export const ARM = Object.freeze({ upper: 0.30, fore: 0.28, hand: 0.19 });

// انحناء كل إصبع 0..1 (0 مفرود، 1 مقبوض كليًا) + انتشار الإبهام.
export const GRIP_POSES = {
  none:     { thumb: 0.25, index: 0.30, middle: 0.35, ring: 0.40, pinky: 0.45, spread: 0.20, wrist: 0.00 },
  phone:    { thumb: 0.55, index: 0.85, middle: 0.90, ring: 0.95, pinky: 0.80, spread: 0.10, wrist: -0.35 },
  steering: { thumb: 0.70, index: 0.80, middle: 0.85, ring: 0.90, pinky: 0.90, spread: 0.05, wrist: 0.10 },
  gear:     { thumb: 0.45, index: 0.75, middle: 0.80, ring: 0.85, pinky: 0.85, spread: 0.08, wrist: -0.15 },
  bag:      { thumb: 0.60, index: 0.95, middle: 1.00, ring: 1.00, pinky: 0.95, spread: 0.02, wrist: 0.05 },
  tray:     { thumb: 0.35, index: 0.15, middle: 0.10, ring: 0.15, pinky: 0.25, spread: 0.65, wrist: 0.45 },
};

for (const p of Object.values(GRIP_POSES)) Object.freeze(p); Object.freeze(GRIP_POSES); // جداول مجمدة: عبث خارجي لا يغير كل النسخ
const clamp01 = (v) => v === Infinity ? 1 : v === -Infinity ? 0 : Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0)); // blendGrip(Infinity) نهاية لا بداية

// انتقال ناعم بين مسكتين: t خارج 0..1 يُقصّ، ومسكة مجهولة ترجع none.
export function blendGrip(from, to, t) {
  const a = Object.hasOwn(GRIP_POSES, from) ? GRIP_POSES[from] : GRIP_POSES.none; // toString لا يرث وضعية
  const b = Object.hasOwn(GRIP_POSES, to) ? GRIP_POSES[to] : GRIP_POSES.none;
  const k = clamp01(t);
  const out = {};
  for (const key of Object.keys(a)) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
}

// IK عظمتين في مستوى: shoulder وtarget {x,y}، وpole يحدد جهة الكوع (+1/-1).
// هدف أبعد من مدى الذراع يُقصّ على أقصى امتداد بدل NaN، وهدف عند الكتف
// نفسه يرجع كوعًا مثنيًا آمنًا. يرجع موضع الكوع واليد وزاويتي المفصلين.
export function solveArmIK(shoulder, target, pole = 1, arm = ARM) {
  const L1 = Math.min(0.6, Math.max(0.1, Number.isFinite(arm?.upper) ? arm.upper : ARM.upper)); // نسب ذراع واقعية: 2/0.01 كانت تطرد اليد مترين
  const L2 = Math.min(0.6, Math.max(0.1, Number.isFinite(arm?.fore) ? arm.fore : ARM.fore));
  const sane = (v, d = 0) => Number.isFinite(v) && Math.abs(v) <= 1e6 ? v : d; // 1e308 كان بيطلع NaN رغم وعد بلا NaN
  const sx = sane(shoulder?.x), sy = sane(shoulder?.y);
  let dx = sane(target?.x, sx) - sx;
  let dy = sane(target?.y, sy) - sy;
  let dist = Math.hypot(dx, dy); const origDist = dist;
  // حدود تشريحية لا هندسية: ثني كوع أقصى 145° وزاوية داخلية قصوى 170°
  // (لا فرط امتداد)، فهدف موبايل قريب من الصدر ما يتنيش الساعد مستحيلًا.
  const dFor = (deg) => Math.sqrt(Math.max(0, L1*L1 + L2*L2 - 2*L1*L2*Math.cos(deg*Math.PI/180)));
  const maxReach = Math.min(L1 + L2 - 1e-6, dFor(170));
  const minReach = Math.max(Math.abs(L1 - L2) + 1e-6, dFor(35)); // 180-145
  if (dist < 1e-9) { dx = 0; dy = -minReach; dist = minReach; } // هدف عند الكتف: يد تحت الكتف والكوع يتبع pole، لا عبور جسم
  const clamped = Math.min(maxReach, Math.max(minReach, dist));
  const ux = dx / dist, uy = dy / dist;
  const hand = { x: sx + ux * clamped, y: sy + uy * clamped };
  // قانون جيب التمام: مسافة الكوع على محور الكتف→اليد وارتفاعه عنه.
  const a = (L1 * L1 - L2 * L2 + clamped * clamped) / (2 * clamped);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const side = pole < 0 ? -1 : 1;
  const elbow = { x: sx + ux * a - uy * h * side, y: sy + uy * a + ux * h * side };
  return {
    elbow, hand,
    shoulderAngle: Math.atan2(elbow.y - sy, elbow.x - sx), // مطلقة لاتجاه العضد
    elbowAngle: Math.atan2(hand.y - elbow.y, hand.x - elbow.x), // مطلقة لاتجاه الساعد
    elbowRelative: Math.atan2(Math.sin(Math.atan2(hand.y - elbow.y, hand.x - elbow.x) - Math.atan2(elbow.y - sy, elbow.x - sx)),
                              Math.cos(Math.atan2(hand.y - elbow.y, hand.x - elbow.x) - Math.atan2(elbow.y - sy, elbow.x - sx))), // نسبية للمفصل: دي اللي تتطبق دورانًا محليًا
    reached: origDist <= maxReach && origDist >= minReach, // هدف عند الكتف: اليد بعيدة عنه فعلًا فلا كذب
    clampedDist: clamped,
  };
}

// --- جولة 16: محرك انتقال مسكة بالزمن + يدين على الدركسيون + زوايا مفاصل ---
// blendGrip لوحده بيخلي المضيف يحسب t بنفسه وكل مضيف يعملها بشكل مختلف،
// وقطع الانتقال في النص كان بيقفز. هنا الحالة عندنا: قطع الانتقال يبدأ
// من الوضعية الظاهرة فعلًا، فلا قفزة أصابع أبدًا.
const POSE_KEYS = Object.keys(GRIP_POSES.none);
const poseOf = (name) => Object.hasOwn(GRIP_POSES, name) ? GRIP_POSES[name] : GRIP_POSES.none;
const smooth = (t) => t * t * (3 - 2 * t); // smoothstep: بداية ونهاية بلا سرعة مفاجئة

export function createGripAnimator(initial = 'none') {
  let from = { ...poseOf(initial) };
  let toName = Object.hasOwn(GRIP_POSES, initial) ? initial : 'none';
  let elapsed = 1, duration = 0.28; // مدة انتقال واقعية لليد: ~ربع ثانية
  const current = () => {
    const k = duration > 0 ? smooth(Math.min(1, elapsed / duration)) : 1;
    const b = poseOf(toName), out = {};
    for (const key of POSE_KEYS) out[key] = from[key] + (b[key] - from[key]) * k;
    return out;
  };
  return {
    setGrip(name, dur) { // بلا مدة = مزامنة، ومدة صريحة لنفس المسكة تعيد ضبط الانتقال الجاري تناسبيًا
      if (!Object.hasOwn(GRIP_POSES, name)) return { ok: false, reason: 'unknown_grip' };
      const d = dur === undefined ? 0.28 : Number.isFinite(dur) ? Math.min(2, Math.max(0, dur)) : 0.28;
      if (name === toName) { if (dur !== undefined && d === 0) { from = { ...poseOf(name) }; duration = 0; elapsed = 0; } // قطع فوري صريح
        else if (dur !== undefined && elapsed < duration && d !== duration) { const prog = duration > 0 ? elapsed / duration : 1; duration = d; elapsed = prog * d; }
        return { ok: true, grip: name, already: true }; } // مزامنة كل فريم لا تصفّر الانتقال ولا تطمس مدة مخصصة
      from = current(); // القطع من الظاهر: لا قفزة
      toName = name;
      duration = d; // صفر = فوري
      elapsed = d === 0 ? 0 : 0;
      if (d === 0) from = { ...poseOf(name) };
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
export function steeringHands(center, wheelAngle = 0, radius = 0.19) {
  const cx = Number.isFinite(center?.x) ? Math.min(1e4, Math.max(-1e4, center.x)) : 0;
  const cy = Number.isFinite(center?.y) ? Math.min(1e4, Math.max(-1e4, center.y)) : 0;
  const r = Number.isFinite(radius) ? Math.min(0.30, Math.max(0.10, radius)) : 0.19;
  const a = Number.isFinite(wheelAngle) ? Math.atan2(Math.sin(wheelAngle), Math.cos(wheelAngle)) : 0; // زاوية ضخمة فاسدة لا تكدس اليدين في نقطة
  const left = { x: cx + r * Math.cos(Math.PI + a), y: cy + r * Math.sin(Math.PI + a) };
  const right = { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  return { left, right, radius: r, needsRegrip: !Number.isFinite(wheelAngle) || Math.abs(wheelAngle) > Math.PI / 2 }; // لفة كاملة تراكمية تُعلَّم، وزاوية فاسدة لا تدّعي مسكة سليمة
}

// انحناء 0..1 لزوايا مفاصل حقيقية بالراديان بحدود تشريحية: MCP لحد 85°،
// PIP لحد 100°، DIP لحد 70°، والإبهام أقل. المضيف يطبقها على عظام الأصابع
// مباشرة بدل ما يخترع تحويله.
const FINGER_LIMITS = { thumb: [0.9, 1.1, 0.0], index: [1.48, 1.75, 1.22], middle: [1.48, 1.75, 1.22], ring: [1.48, 1.75, 1.22], pinky: [1.48, 1.75, 1.22] };
export function fingerAngles(pose) {
  const out = {};
  for (const [finger, limits] of Object.entries(FINGER_LIMITS)) {
    const curl = pose && Object.hasOwn(pose, finger) ? clamp01(pose[finger]) : GRIP_POSES.none[finger]; // ناقص ياخد none، وفاسد صريح يتصفر
    out[finger] = { mcp: curl * limits[0], pip: curl * limits[1], dip: curl * limits[2] };
  }
  out.spread = (pose && Object.hasOwn(pose,'spread') ? clamp01(pose.spread) : GRIP_POSES.none.spread) * 0.35; // انتشار بين الأصابع لحد ~20°
  out.wrist = Number.isFinite(pose?.wrist) ? Math.min(0.8, Math.max(-0.8, pose.wrist)) : 0;
  return out;
}
