// مسكات البطل: وضعيات أصابع + IK ذراع (عظمتان) — حساب خالص بلا رسم،
// عشان مختار يوصله على أي هيكل شخصية من غير ما الشريحة تلمس index.html.
// كل الأطوال بالمتر وبمقاس إنسان بالغ واقعي.
export const ARM = { upper: 0.30, fore: 0.28, hand: 0.19 };

// انحناء كل إصبع 0..1 (0 مفرود، 1 مقبوض كليًا) + انتشار الإبهام.
export const GRIP_POSES = {
  none:     { thumb: 0.25, index: 0.30, middle: 0.35, ring: 0.40, pinky: 0.45, spread: 0.20, wrist: 0.00 },
  phone:    { thumb: 0.55, index: 0.85, middle: 0.90, ring: 0.95, pinky: 0.80, spread: 0.10, wrist: -0.35 },
  steering: { thumb: 0.70, index: 0.80, middle: 0.85, ring: 0.90, pinky: 0.90, spread: 0.05, wrist: 0.10 },
  gear:     { thumb: 0.45, index: 0.75, middle: 0.80, ring: 0.85, pinky: 0.85, spread: 0.08, wrist: -0.15 },
  bag:      { thumb: 0.60, index: 0.95, middle: 1.00, ring: 1.00, pinky: 0.95, spread: 0.02, wrist: 0.05 },
  tray:     { thumb: 0.35, index: 0.15, middle: 0.10, ring: 0.15, pinky: 0.25, spread: 0.65, wrist: 0.45 },
};

const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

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
  const L1 = Math.max(0.01, Number.isFinite(arm?.upper) ? arm.upper : ARM.upper);
  const L2 = Math.max(0.01, Number.isFinite(arm?.fore) ? arm.fore : ARM.fore);
  const sx = Number.isFinite(shoulder?.x) ? shoulder.x : 0;
  const sy = Number.isFinite(shoulder?.y) ? shoulder.y : 0;
  let dx = (Number.isFinite(target?.x) ? target.x : sx) - sx;
  let dy = (Number.isFinite(target?.y) ? target.y : sy) - sy;
  let dist = Math.hypot(dx, dy);
  const maxReach = L1 + L2 - 1e-6;
  const minReach = Math.abs(L1 - L2) + 1e-6;
  if (dist < 1e-9) { dx = minReach; dy = 0; dist = minReach; }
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
    shoulderAngle: Math.atan2(elbow.y - sy, elbow.x - sx),
    elbowAngle: Math.atan2(hand.y - elbow.y, hand.x - elbow.x),
    reached: dist <= maxReach && dist >= minReach,
    clampedDist: clamped,
  };
}
