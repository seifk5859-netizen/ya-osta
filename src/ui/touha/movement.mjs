// حركة البطل على رجليه — حسابات نقية، سرعات واقعية، بلا تخصيص في الحلقة.
export const SPEEDS = Object.freeze({ walk: 1.4, run: 4.2, tired: 0.9 }); // م/ث — مجمدة: عبث خارجي لا يغير كل النسخ
export const GRIPS = Object.freeze(['none', 'phone', 'steering', 'gear', 'bag', 'tray']); // عبث خارجي كان يحوّل setGrip لرمي

export function createHeroState() {
  // ax/az: تسارع حالي (جيرك محدود)، turnRate: سرعة دوران الجسم، lean/turnLean:
  // ميلان أمامي/جانبي بالراديان للأنيميشن، gaitPhase: طور الخطوة 0..1 (0=ضربة قدم،
  // 0.5=القدم التانية — لثني الركبة)، cadence: خطوات/ثانية.
  return { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, heading: 0, turnRate: 0,
           lean: 0, turnLean: 0, gaitPhase: 0, cadence: 0, stepCount: 0, // عدّاد خطوات تراكمي: المضيف يبني طور poseWalk (دورة=خطوتان) بلا انزلاق
           stamina: 1, exhausted: false, grip: 'none', moving: false, stride: 0 };
}
// طول الخطوة متصل مع السرعة: كان يقفز 0.72→1.05م عند تجاوز سرعة المشي بشعرة
// فالإيقاع ينهار 1.9→1.3 خطوة/ث رغم إن السرعة زادت. دلوقتي: مشي 0.72م/1.95،
// جري 1.25م/3.4 خطوة/ث — أرقام بشرية، والمضيف يستعملها لثني الركبة/الصوت.
export function strideLengthFor(speed) {
  const s = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  return Math.min(1.3, Math.max(0.45, 0.45 + 0.19 * s));
}
// المسكة ليست زينة: موبايل في اليد يبطّئ ويمنع الجري، شنطة/صينية تمنع الجري،
// ودركسيون/فتيس يعني البطل قاعد في العربية فلا مشي أصلًا.
export const GRIP_RULES = {
  none: { speedMul: 1, canRun: true, canWalk: true },
  phone: { speedMul: 0.72, canRun: false, canWalk: true },
  bag: { speedMul: 0.88, canRun: false, canWalk: true },
  tray: { speedMul: 0.78, canRun: false, canWalk: true },
  steering: { speedMul: 0, canRun: false, canWalk: false },
  gear: { speedMul: 0, canRun: false, canWalk: false },
};

for (const r of Object.values(GRIP_RULES)) Object.freeze(r); Object.freeze(GRIP_RULES);
export function setGrip(state, grip) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (!Object.isExtensible(state)) return { ok: false, reason: 'bad_state' }; // مجمّدة: رفض صريح لا رمي
  if (!GRIPS.includes(grip)) return { ok: false, reason: 'unknown_grip' };
  state.grip = grip;
  if (!GRIP_RULES[grip].canWalk) { state.vx = 0; state.vz = 0; state.ax = 0; state.az = 0; state.turnRate = 0; state.cadence = 0; state.moving = false; state.stride = 0; } // قاعد: لا سرعة/حركة شبحية
  return { ok: true, grip };
}

export const HERO_RADIUS = 0.35;
function shortestAngle(a) {
  if (!Number.isFinite(a)) return 0;
  return Math.atan2(Math.sin(a), Math.cos(a)); // modulo آمن: لا حلقة تعلق مع heading فاسد
}
const fin = (v, d = 0) => Number.isFinite(v) ? v : d;

// فهرس مكاني شبكي لعوائق المدينة: تمرير آلاف الصناديق كل فريم كان O(n) كامل.
// العقد: المضيف يمرر نفس المصفوفة ولا يعدّل عناصرها في مكانها؛ عند تغيير
// العوائق يمرر مصفوفة جديدة أو يغيّر الطول فيُبنى الفهرس من جديد.
// صندوق معكوس الحدود يُطبَّع بتبديل الطرفين بدل ابتلاعه صامتًا كأنه مش موجود.
const CELL = 8, BIG = 32;
const cellKey = (cx, cz) => (cx + 200000) * 400001 + (cz + 200000); // مفتاح رقمي: لا نصوص مخصصة كل استعلام
const indexCache = new WeakMap();
function buildIndex(colliders) {
  const cells = new Map(), big = [];
  for (const b of colliders) {
    if (!b || ![b.minX, b.maxX, b.minZ, b.maxZ].every(v => Number.isFinite(v) && Math.abs(v) <= 1e6)) continue; // صندوق بإحداثي 1e308 كان بيعلّق بناء الفهرس
    const box = { minX: Math.min(b.minX, b.maxX), maxX: Math.max(b.minX, b.maxX),
                  minZ: Math.min(b.minZ, b.maxZ), maxZ: Math.max(b.minZ, b.maxZ) };
    if (box.maxX - box.minX > BIG && box.maxZ - box.minZ > BIG) { big.push(box); continue; }
    if ((box.maxX-box.minX)/CELL * Math.max(1,(box.maxZ-box.minZ)/CELL) > 4096) { big.push(box); continue; } // صندوق رفيع ضخم: تقطيعه كان بيجمّد بناء الفهرس ثواني
    if (box.maxX - box.minX > BIG || box.maxZ - box.minZ > BIG) { // حائط طويل رفيع يتقطع شرائح مفهرسة لا big يُفحص كل خطوة
      const alongX = box.maxX - box.minX > BIG, len = alongX ? box.maxX - box.minX : box.maxZ - box.minZ;
      for (let s0 = 0; s0 < len; s0 += BIG) { const s1 = Math.min(len, s0 + BIG);
        const slice = alongX ? { ...box, minX: box.minX + s0, maxX: box.minX + s1 } : { ...box, minZ: box.minZ + s0, maxZ: box.minZ + s1 };
        const x0 = Math.floor((slice.minX - HERO_RADIUS) / CELL), x1 = Math.floor((slice.maxX + HERO_RADIUS) / CELL);
        const z0 = Math.floor((slice.minZ - HERO_RADIUS) / CELL), z1 = Math.floor((slice.maxZ + HERO_RADIUS) / CELL);
        for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const k = cellKey(cx, cz); let arr = cells.get(k); if (!arr) cells.set(k, arr = []); arr.push(slice); } }
      continue; }
    const x0 = Math.floor((box.minX - HERO_RADIUS) / CELL), x1 = Math.floor((box.maxX + HERO_RADIUS) / CELL);
    const z0 = Math.floor((box.minZ - HERO_RADIUS) / CELL), z1 = Math.floor((box.maxZ + HERO_RADIUS) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const k = cellKey(cx, cz);
      let arr = cells.get(k); if (!arr) cells.set(k, arr = []);
      arr.push(box);
    }
  }
  return { len: colliders.length, cells, big };
}
// خدش مُعاد استخدامه: خطوة الحركة لا تخصص مصفوفة/Set/صناديق ديناميكية كل فريم.
// scratchBoxes للخطوة الحالية وscratchExit لفحص المخارج أثناء استعمال الأولى،
// وdynPool صناديق ديناميكية تُملأ في مكانها. لا احتفاظ بها خارج الخطوة.
const scratchBoxes = [], scratchExit = [], dynPool = [], scratchResult = {};
let queryStamp = 0;
function nearbyBoxes(colliders, x, z, out) {
  out.length = 0;
  if (!Array.isArray(colliders) || colliders.length === 0) return out;
  let idx = indexCache.get(colliders);
  if (!idx || idx.len !== colliders.length) { idx = buildIndex(colliders); indexCache.set(colliders, idx); }
  for (const b of idx.big) out.push(b);
  // 3×3 خلايا: مخرج الدفع قد يعبر حد خلية لصندوق تاني، فلازم يتشاف قبل اختياره.
  // إزالة التكرار بختم على الصندوق المخزن بدل Set جديد كل خطوة.
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), stamp = ++queryStamp;
  for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) {
    const arr = idx.cells.get(cellKey(i, j)); if (!arr) continue;
    for (const b of arr) if (b._q !== stamp) { b._q = stamp; out.push(b); }
  }
  return out;
}
// دائرة نصف قطرها HERO_RADIUS ضد صندوق: الركن دائري لا مربع موسّع،
// فلا حائط غير مرئي عند الأركان. العمق = مقدار الاختراق الحقيقي.
function boxDepth(b, x, z) {
  if (b.obb) { const dx = x - b.cx, dz = z - b.cz;
    const along = dx * b.fx + dz * b.fz, side = dx * b.sx + dz * b.sz;
    const ca = Math.min(b.halfLen, Math.max(-b.halfLen, along));
    const cs = Math.min(b.halfWidth, Math.max(-b.halfWidth, side));
    const d = Math.hypot(along - ca, side - cs);
    if (d > 0) return Math.max(0, HERO_RADIUS - d);
    return HERO_RADIUS + Math.min(b.halfLen - Math.abs(along), b.halfWidth - Math.abs(side)); } // مستطيل موجه: لا حائط AABB غير مرئي قدام صدام مائل
  if (x < b.minX - HERO_RADIUS || x > b.maxX + HERO_RADIUS || z < b.minZ - HERO_RADIUS || z > b.maxZ + HERO_RADIUS) return 0;
  const cx = Math.min(b.maxX, Math.max(b.minX, x));
  const cz = Math.min(b.maxZ, Math.max(b.minZ, z));
  const d = Math.hypot(x - cx, z - cz);
  if (d > 0) return Math.max(0, HERO_RADIUS - d);
  return HERO_RADIUS + Math.min(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z); // المركز جوه
}
function totalDepth(boxes, x, z, cap = Infinity) { // خروج مبكر فوق cap: المقارنات عتبات لا مجاميع دقيقة
  let s = 0; for (const b of boxes) { s += boxDepth(b, x, z); if (s > cap) return s; } return s;
}
function exitDepth(colliders, boxes, x, z) { // فحص المخرج بصناديق مكانه لا مكان البطل: لا مخرج حر كذبًا
  const near = nearbyBoxes(colliders, x, z, scratchExit);
  for (const b of boxes) if (b.dynamic) near.push(b);
  return totalDepth(near, x, z, 1e-4);
}
// قصّ عند نقطة التلامس (بحث ثنائي على المحور): لا سرعة صفر قبل اللمس ولا فجوة زحف.
// التلامس يقتل مركبة التسارع في الحائط أيضًا، وإلا فضل يدفع ويلزق عند الانعكاس.
const axisBlocked = (state, boxes, axis, t, eps) =>
  totalDepth(boxes, axis === 'x' ? t : state.x, axis === 'x' ? state.z : t, eps) > eps;
function sweepAxis(state, boxes, axis, step, eps) {
  const v = axis === 'x' ? state.vx : state.vz; if (!v) return false;
  const from = axis === 'x' ? state.x : state.z, to = from + v * step;
  if (!axisBlocked(state, boxes, axis, to, eps)) { if (axis === 'x') state.x = to; else state.z = to; return false; }
  let lo = from, hi = to;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (axisBlocked(state, boxes, axis, mid, eps)) hi = mid; else lo = mid; }
  if (axis === 'x') { state.x = lo; state.vx = 0; state.ax = 0; } else { state.z = lo; state.vz = 0; state.az = 0; }
  return true;
}
function fillResult(out, state, speed, hit, footfalls) {
  out.speed = speed; out.moving = state.moving; out.stamina = state.stamina; out.hit = hit;
  out.stepped = footfalls > 0; out.steps = footfalls; out.grip = state.grip;
  out.lean = state.lean; out.turnLean = state.turnLean; out.turnRate = state.turnRate;
  out.gaitPhase = state.gaitPhase; out.cadence = state.cadence; out.stepCount = Number.isFinite(state.stepCount) ? state.stepCount : 0;
  out.stepInterval = state.cadence > 0.2 ? 1 / state.cadence : 0;
  return out;
}

// input: {x,z} اتجاه مرغوب (يُطبَّع)، run: جري. dt بالثواني.
// فريم بطيء (0.3ث) كان يتقص عند 0.1 فيمشي البطل slow-motion بينما العروض
// بزمنها الحقيقي. دلوقتي dt يتقسم خطوات ≤1/60 (اتساق موضع بين 30 و120 فريم) لحد سقف كلي 0.5ث (قفزة تبويب
// أطول من كده لا تنقله)، فخطوة كبيرة تساوي تقسيمها بلا اختراق حيطان.
export function stepHero(state, input, dt, colliders = [], dynamicColliders = []) {
  const total = dt === Infinity ? 0.5 : Number.isFinite(dt) ? Math.min(0.5, Math.max(0, dt)) : 0; // Infinity سقف 0.5 لا تجميد
  // الخطوات الفرعية تكتب في خدش واحد؛ النتيجة الراجعة نسخة جديدة واحدة لكل استدعاء
  if (total <= 1 / 60) { // أي dt أكبر من خطوة يتقسم: لا قفزة اصطدام عند حد 0.1
    return { ...stepHeroOnce(state, input, total, colliders, dynamicColliders, scratchResult) }; }
  let steps = 0, hit = false, left = total, dynT = 0;
  while (left > 1e-9) { const chunk = Math.min(1 / 60, left); left -= chunk; dynT += chunk;
    const r = stepHeroOnce(state, input, chunk, colliders, dynamicColliders, scratchResult, dynT); // ديناميكي يتقدم مع الخطوات الفرعية: عربية لا تخترق البطل في فريم بطيء
    steps += r.steps; if (r.hit) hit = true; }
  return { ...scratchResult, hit, stepped: steps > 0, steps };
}
function stepHeroOnce(state, input, dt, colliders, dynamicColliders, out, dynT = dt) { // ديناميكي صغير brute-force: لا إعادة بناء فهرس كل فريم
  if (!state || typeof state !== 'object' || !Object.isExtensible(state)) { // مجمّدة: نتيجة صفرية صريحة لا TypeError
    out.speed = 0; out.moving = false; out.stamina = 0; out.hit = false; out.stepped = false; out.steps = 0;
    out.stepCount = 0; out.grip = 'none'; out.lean = 0; out.turnLean = 0; out.turnRate = 0; out.gaitPhase = 0; out.cadence = 0; out.stepInterval = 0;
    return out; }
  // تعقيم حالة فاسدة (حفظ مسترجع/NaN) بدل تسميم دائم
  state.x = Math.min(1e5, Math.max(-1e5, fin(state.x))); state.z = Math.min(1e5, Math.max(-1e5, fin(state.z))); // إحداثي ضخم فاسد كان بيعلّق حلقة الخلايا للأبد (cx+1===cx)
  state.vx = fin(state.vx); state.vz = fin(state.vz);
  const spd0 = Math.hypot(state.vx, state.vz);
  if (spd0 > SPEEDS.run) { state.vx *= SPEEDS.run / spd0; state.vz *= SPEEDS.run / spd0; } // سرعة فاسدة لا تخترق حيطان
  state.heading = shortestAngle(fin(state.heading));
  state.stamina = Math.min(1, Math.max(0, fin(state.stamina, 1)));
  // حقول الواقعية: حفظ قديم بلا الحقول أو فاسد لا يسمم الخطوة
  state.ax = Math.min(9, Math.max(-9, fin(state.ax))); state.az = Math.min(9, Math.max(-9, fin(state.az)));
  state.turnRate = Math.min(6, Math.max(-6, fin(state.turnRate)));
  state.lean = Math.min(0.35, Math.max(-0.35, fin(state.lean)));
  state.turnLean = Math.min(0.4, Math.max(-0.4, fin(state.turnLean)));
  state.cadence = Math.min(5, Math.max(0, fin(state.cadence)));
  if (!Number.isFinite(state.gaitPhase) || state.gaitPhase < 0 || state.gaitPhase >= 1) {
    const st = fin(state.stride); state.gaitPhase = st > 0 && st <= 1.05 ? (st / 0.72) % 1 : 0; } // حفظ قديم: الطور من stride
  const startX = state.x, startZ = state.z;
  const step = dt === Infinity ? 0.1 : Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.1); // Infinity كأي قفزة ضخمة: سقف لا تجميد
  if (step === 0) { state.moving = false; if (!GRIPS.includes(state.grip)) state.grip = 'none';
    if (!GRIP_RULES[state.grip].canWalk) { state.vx = 0; state.vz = 0; state.ax = 0; state.az = 0; }
    return fillResult(out, state, 0, false, 0); } // dt=0: لا كتابة سرعة شبحية
  let ix = fin(input?.x), iz = fin(input?.z);
  const rawLen = Math.hypot(ix, iz);
  if (rawLen > 1) { ix /= rawLen; iz /= rawLen; } // تطبيع يحفظ الزاوية: قص كل محور لوحده كان يدوّر الاتجاه لـ45°
  const len = Math.min(1, rawLen);
  // hysteresis إنهاك: يوصل صفر يفضل منهك لحد 25% — لا اهتزاز جري/تعب كل فريم
  if (typeof state.exhausted !== 'boolean') state.exhausted = state.stamina <= 0.05; // 'yes' نصية من حفظ كانت تفضل منهكًا للأبد بين العتبتين
  if (state.stamina <= 0.05) state.exhausted = true;
  else if (state.stamina >= 0.25) state.exhausted = false;
  if (!GRIPS.includes(state.grip)) state.grip = 'none';
  const rule = GRIP_RULES[state.grip];
  const wantRun = (input?.run === true || input?.run === 'true') && rule.canRun /* run:'false' النصية كانت تجري */ && !state.exhausted && state.stamina > 0.05;
  const analog = len <= 0.12 ? 0 : Math.min(1, (len - 0.12) / 0.88); // تناسبي مع deadzone
  const base = (wantRun ? SPEEDS.run : (state.exhausted ? SPEEDS.tired : SPEEDS.walk)) * rule.speedMul;
  const target = analog * base < 0.06 ? 0 : analog * base; // لا زحف صامت
  const dx = len > 0.12 ? (ix / len) * target : 0;
  const dz = len > 0.12 ? (iz / len) * target : 0;
  if (!rule.canWalk) { state.vx = 0; state.vz = 0; state.ax = 0; state.az = 0; } // قاعد دركسيون/فتيس: صفر انزلاق
  const prevVx = state.vx, prevVz = state.vz; // للميلان من التسارع الفعلي بعد التصادم
  // قصور بجيرك محدود: التسارع نفسه يتصاعد/ينحسر تدريجيًا (55م/ث³) بدل قفز
  // 0→5.5م/ث² في فريم (جيرك مقاس 330-420). الهدف الأقرب = تسارع أصغر (tau)
  // فالوصول ناعم بلا تجاوز، وتبديل مسكة أثناء الجري يشدّ بالقصور لا قصّ لحظي.
  const aMax = target > 0 ? 5.5 : 7;
  const dvx = dx - state.vx, dvz = dz - state.vz, dv = Math.hypot(dvx, dvz);
  let aDesX = 0, aDesZ = 0;
  if (dv > 1e-9) { const k = Math.min(1 / 0.11, aMax / dv); aDesX = dvx * k; aDesZ = dvz * k; }
  // بناء سرعة عكس اتجاه الجسم (انعكاس/بدء جانبي) أبطأ لحد ما الجسم يلف:
  // البطل لا ينطلق بكامل تسارعه وظهره لاتجاه الحركة. الفرملة وانعطاف الجري
  // (السرعة قريبة من الهدف) لا يتأثران.
  const curSpeed = Math.hypot(state.vx, state.vz);
  if (target > 0 && curSpeed < 0.92 * target) {
    const align = (dx * Math.sin(state.heading) + dz * Math.cos(state.heading)) / target;
    if (align < 0 && curSpeed < 0.35) { aDesX = 0; aDesZ = 0; } // لفّ في المكان: لا مشي للخلف والرجلان لقدام
    else if (align < 0) { const f = 0.3 + 0.35 * (align + 1); aDesX *= f; aDesZ *= f; } // عكس تمامًا ×0.3، جانبي ×0.65
  }
  // انعكاس على قوس: إدخال عكس السرعة يضيف تسارعًا جانبيًا يدوّر متجه السرعة
  // مع الجسم (لفة زرع قدم) بدل فرملة مستقيمة ثم انطلاق والظهر للاتجاه —
  // عدم محاذاة الجسم/السرعة كان يوصل 102° بالخط المستقيم.
  if (target > 0 && curSpeed > 0.5 && len > 0.12) {
    const dot = (ix * state.vx + iz * state.vz) / (len * curSpeed);
    if (dot < -0.2) {
      const velHeading = Math.atan2(state.vx, state.vz);
      const turnSign = shortestAngle(Math.atan2(ix, iz) - velHeading) < 0 ? -1 : 1;
      const lat = aMax * 0.55 * Math.min(1, curSpeed / 2);
      aDesX += Math.cos(velHeading) * turnSign * lat;
      aDesZ += -Math.sin(velHeading) * turnSign * lat;
      const aMag = Math.hypot(aDesX, aDesZ), aCap = aMax * 1.15;
      if (aMag > aCap) { aDesX *= aCap / aMag; aDesZ *= aCap / aMag; }
    }
  }
  const dax = aDesX - state.ax, daz = aDesZ - state.az, da = Math.hypot(dax, daz), maxDa = 55 * step;
  if (da <= maxDa) { state.ax = aDesX; state.az = aDesZ; }
  else { state.ax += dax / da * maxDa; state.az += daz / da * maxDa; }
  state.vx += state.ax * step; state.vz += state.az * step;
  const rvx = dx - state.vx, rvz = dz - state.vz;
  if (Math.sqrt(rvx * rvx + rvz * rvz) < 0.012 || (target === 0 && Math.sqrt(state.vx * state.vx + state.vz * state.vz) < 0.03)) {
    state.vx = dx; state.vz = dz; state.ax = 0; state.az = 0; } // استقرار تام: لا زحف أسي لا نهائي
  // تكامل منفصل المحاور + اصطدام منزلق اختياري بنفس صيغة عوائق index.html {minX,maxX,minZ,maxZ}
  let hit = false, escapeDist = 0, escapeInstant = false;
  const boxes = nearbyBoxes(colliders, state.x, state.z, scratchBoxes);
  if (Array.isArray(dynamicColliders)) { let dynUsed = 0; // عربيات/ناس متحركة بلا كسر عقد الفهرس الثابت
    for (const b of dynamicColliders) {
      if (!b) continue;
      const isObb = b.obb && [b.cx,b.cz,b.fx,b.fz,b.sx,b.sz,b.halfLen,b.halfWidth].every(v => Number.isFinite(v) && Math.abs(v) <= 1e6);
      if (!isObb && (!Number.isFinite(b.minX) || !Number.isFinite(b.maxX) || !Number.isFinite(b.minZ) || !Number.isFinite(b.maxZ)
          || Math.abs(b.minX) > 1e6 || Math.abs(b.maxX) > 1e6 || Math.abs(b.minZ) > 1e6 || Math.abs(b.maxZ) > 1e6)) continue;
      const p = dynPool[dynUsed] ?? (dynPool[dynUsed] = {}); dynUsed++; // صندوق مُعاد استعماله لا تخصيص كل فريم
      p.dynamic = true;
      p.vx = Number.isFinite(b.vx) ? Math.min(30, Math.max(-30, b.vx)) : 0; // سرعة العربية/المشاة: البطل يتزق بيها لا يخترقها
      p.vz = Number.isFinite(b.vz) ? Math.min(30, Math.max(-30, b.vz)) : 0;
      p.obb = !!isObb;
      if (isObb) { p.cx = b.cx + p.vx * dynT; p.cz = b.cz + p.vz * dynT;
        p.fx = b.fx; p.fz = b.fz; p.sx = b.sx; p.sz = b.sz;
        p.halfLen = Math.min(10, Math.max(0.05, b.halfLen)); p.halfWidth = Math.min(10, Math.max(0.05, b.halfWidth));
        const hx = Math.abs(p.fx) * p.halfLen + Math.abs(p.sx) * p.halfWidth;
        const hz = Math.abs(p.fz) * p.halfLen + Math.abs(p.sz) * p.halfWidth;
        p.minX = p.cx - hx; p.maxX = p.cx + hx; p.minZ = p.cz - hz; p.maxZ = p.cz + hz; }
      else { p.minX = Math.min(b.minX, b.maxX) + p.vx * dynT; p.maxX = Math.max(b.minX, b.maxX) + p.vx * dynT;
        p.minZ = Math.min(b.minZ, b.maxZ) + p.vz * dynT; p.maxZ = Math.max(b.minZ, b.maxZ) + p.vz * dynT; }
      boxes.push(p);
    } }
  const curDepth = totalDepth(boxes, state.x, state.z, 1e-4);
  if (curDepth > 1e-4 && !rule.canWalk) {
    // قاعد دركسيون/فتيس جوه صندوق (العربية نفسها): لا دفع ولا انزلاق شبحي
    state.vx = 0; state.vz = 0; state.ax = 0; state.az = 0; hit = true;
  } else if (curDepth > 1e-4) { // جوه مبنى/صناديق متداخلة: دفع لأقرب مخرج خارج الكل، لا حبس ولا عبور
    let best = null;
    const overlap = boxes.filter(b => boxDepth(b, state.x, state.z) > 1e-4)
      .sort((a,b) => boxDepth(b,state.x,state.z) - boxDepth(a,state.x,state.z)).slice(0, 12); // أقرب 12 بس: 200 متداخل كان 21ms/خطوة تربيعيًا
    const dyn = overlap.filter(b => b.dynamic && Math.hypot(b.vx ?? 0, b.vz ?? 0) > 0.5);
    const exits = [];
    for (const bx of overlap) {
      const cand = bx.obb ? (() => { const dx = state.x - bx.cx, dz = state.z - bx.cz;
          const along = dx * bx.fx + dz * bx.fz, side = dx * bx.sx + dz * bx.sz;
          const at = (a, sd) => [bx.cx + bx.fx * a + bx.sx * sd, bx.cz + bx.fz * a + bx.sz * sd];
          return [at(along, -(bx.halfWidth + HERO_RADIUS)), at(along, bx.halfWidth + HERO_RADIUS),
                  at(-(bx.halfLen + HERO_RADIUS), side), at(bx.halfLen + HERO_RADIUS, side)]; })()
        : [[bx.minX - HERO_RADIUS, state.z], [bx.maxX + HERO_RADIUS, state.z],
           [state.x, bx.minZ - HERO_RADIUS], [state.x, bx.maxZ + HERO_RADIUS]];
      for (const [ex, ez] of cand) {
        if (exitDepth(colliders, boxes, ex, ez) > 1e-4) continue;
        const d = Math.hypot(ex - state.x, ez - state.z);
        const velAlign = dyn.length && d > 0 ? Math.max(...dyn.map(b => { const sp = Math.hypot(b.vx, b.vz); return ((ex-state.x)/d)*(b.vx/sp) + ((ez-state.z)/d)*(b.vz/sp); })) : 0;
        exits.push({ ex, ez, d, velAlign });
      } }
    // عربية متحركة والبطل عند حافتها: مخرج جانبي قريب يغلب الركوب قدامها للأبد؛
    // خبطة في النص بلا مخرج جانبي قريب: الدفع قدامها هو الصح، لا زحلقة عبر طولها
    const sideNear = exits.some(e => Math.abs(e.velAlign) < 0.5 && e.d < 0.75); // خبطة نص: مخرج جانبي 1.30م لا يصنفها حافة فيخترق 0.29م
    for (const e of exits) {
      const align = e.d>0 && len>0.12 ? ((e.ex-state.x)*ix/len + (e.ez-state.z)*iz/len) : 0; // هروب يحترم اتجاه اللاعب
      const score = e.d - Math.min(Math.max(0, align), 0.15) + (sideNear ? Math.max(0, e.velAlign) * 4 : 0);
      if (!best || score < best.score) best = { ex: e.ex, ez: e.ez, d: e.d, score };
    }
    if (!best) { // فتحة باب على ضلع: عيّنات خشنة كانت تفوّت فجوة حرة 0.2م فيتجمد البطل؛ حواف الجيران ومنتصفاتها تحدد مركز الفتحة بالضبط
      const nearDoor = boxes.filter(b => b.maxX > state.x - 1.5 && b.minX < state.x + 1.5 && b.maxZ > state.z - 1.5 && b.minZ < state.z + 1.5); // حواف الجيران بس: عنقود 800 صندوق كان 28ms/خطوة
      const edgeXs = nearDoor.flatMap(b => [b.minX - HERO_RADIUS, b.maxX + HERO_RADIUS, b.minX, b.maxX]);
      const edgeZs = nearDoor.flatMap(b => [b.minZ - HERO_RADIUS, b.maxZ + HERO_RADIUS, b.minZ, b.maxZ]);
      const axisPts = (lo, hi, edges, center) => { const vals = new Set([lo, hi, center >= lo && center <= hi ? center : (lo + hi) / 2]);
        const stepS = Math.max(0.1, (hi - lo) / 80);
        for (let v = lo; v <= hi; v += stepS) vals.add(v);
        const inside = edges.filter(v => v >= lo && v <= hi).sort((a,b) => a - b);
        for (const v of inside) vals.add(v);
        for (let i = 0; i + 1 < inside.length; i++) vals.add((inside[i] + inside[i + 1]) / 2); // مركز فجوة الباب بين حافتين
        return [...vals].sort((a, b) => Math.abs(a - center) - Math.abs(b - center)).slice(0, 90); }; // سقف مرشحين: بحث باب لا يجمد فريم موبايل ضعيف
      for (const bx of overlap) {
        const pts = [];
        for (const x of axisPts(bx.minX, bx.maxX, edgeXs, state.x)) pts.push([x, bx.minZ - HERO_RADIUS], [x, bx.maxZ + HERO_RADIUS]);
        for (const z of axisPts(bx.minZ, bx.maxZ, edgeZs, state.z)) pts.push([bx.minX - HERO_RADIUS, z], [bx.maxX + HERO_RADIUS, z]);
        for (const [ex, ez] of pts) { if (totalDepth(nearDoor, ex, ez, 1e-4) > 1e-4 || exitDepth(colliders, boxes, ex, ez) > 1e-4) continue; // جيران الباب + فحص مخرج بمكانه: لا تذبذب محبوس ولا فحص 800 صندوق
          const d = Math.hypot(ex - state.x, ez - state.z);
          const align = d > 0 && len > 0.12 ? ((ex - state.x) * ix / len + (ez - state.z) * iz / len) : 0;
          const score = d - Math.min(Math.max(0, align), 0.15); // هروب الفتحة يحترم اتجاه اللاعب زي المخارج الأساسية
          if (!best || score < best.score) best = { ex, ez, d, score }; }
      } }
    if (!best) { // مخارج المحاور مقفولة بصناديق جارة: جرّب أركان الصندوق قطريًا قبل التجميد
      for (const bx of overlap) for (const [ex, ez] of [[bx.minX - HERO_RADIUS, bx.minZ - HERO_RADIUS], [bx.minX - HERO_RADIUS, bx.maxZ + HERO_RADIUS], [bx.maxX + HERO_RADIUS, bx.minZ - HERO_RADIUS], [bx.maxX + HERO_RADIUS, bx.maxZ + HERO_RADIUS]]) {
        if (exitDepth(colliders, boxes, ex, ez) > 1e-4) continue;
        const d = Math.hypot(ex - state.x, ez - state.z);
        if (!best || d < best.d) best = { ex, ez, d, score: d };
      } }
    if (best && best.d > 0) { const ux0 = (best.ex - state.x) / best.d, uz0 = (best.ez - state.z) / best.d; const push = Math.max(0, ...overlap.filter(b => b.dynamic).map(b => Math.max(0, (b.vx ?? 0) * ux0 + (b.vz ?? 0) * uz0))); // عربية ماشية بعيد لا تزق بسرعتها: مركبة السرعة باتجاه المخرج بس
      // سرعة العربية الكاملة للهروب بس لو البطل على نصفها الأمامي (في طريقها فعلًا):
      // عربية ماشية بعيد عنه أو جنبه كانت تقذفه بسرعتها 12م/ث وينزلق بعد الخروج بلا إدخال
      const dynSpeed = Math.min(12, Math.max(0, ...dyn.filter(b => (state.x - (b.minX + b.maxX) / 2) * b.vx + (state.z - (b.minZ + b.maxZ) / 2) * b.vz > 0).map(b => Math.hypot(b.vx, b.vz))));
      const esc = Math.min(30, Math.max((state.exhausted ? SPEEDS.tired : SPEEDS.walk) * rule.speedMul, push, dynSpeed * Math.max(1, best.d / HERO_RADIUS))); // مسافة الخروج الجانبي أكبر من نصف القطر: هروب بسرعة العربية بس يخلي مقدمتها تعدي المركز (اختراق 0.58م مثبت)؛ التناسب مع المسافة يقفله
      const move = (!dyn.length && best.d > 1.5) ? best.d : Math.min(best.d, esc * step), ux = (best.ex - state.x) / best.d, uz = (best.ez - state.z) / best.d; // عمق سباون فاسد: تصحيح فوري لا مشي 5.6ث جوه مبنى
      escapeDist = move; escapeInstant = !dyn.length && best.d > 1.5; state.x += ux * move; state.z += uz * move;
      const ev = Math.min(step > 0 ? move / step : 0, len > 0.12 ? SPEEDS.run : SPEEDS.walk); state.vx = ux * ev; state.vz = uz * ev; state.ax = 0; state.az = 0; } // سرعة مخزنة بسقف الجري: هروب سريع لا يبقى انزلاقًا بعد الخروج
    else { state.vx = 0; state.vz = 0; state.ax = 0; state.az = 0; }
    hit = true;
  } else {
    for (const ax of Math.abs(state.vx) >= Math.abs(state.vz) ? ['x', 'z'] : ['z', 'x'])
      if (sweepAxis(state, boxes, ax, step, curDepth)) hit = true; // محور أكبر سرعة أولًا: ركن ومرآته نفس الانزلاق // epsilon تلامس للمحورين: انزلاق على حائط أفقي/عمودي لا يحبس
    if (hit && target > 0 && Math.hypot(state.vx, state.vz) < 0.35 * target) { // ركن محدب/عضادة باب: قص محوري وحده تعلّق أبدي وطريق حر على سنتيمترات
      const eps = 0.01, gx = totalDepth(boxes, state.x + eps, state.z, 1e-4) - totalDepth(boxes, state.x - eps, state.z, 1e-4);
      const gz = totalDepth(boxes, state.x, state.z + eps, 1e-4) - totalDepth(boxes, state.x, state.z - eps, 1e-4);
      const gl = Math.hypot(gx, gz);
      if (gl > 1e-9) { const nx = gx / gl, nz = gz / gl, dn = dx * nx + dz * nz;
        const tx = dx - dn * nx, tz = dz - dn * nz;
        if (Math.hypot(tx, tz) > 0.05 && totalDepth(boxes, state.x + tx * step, state.z + tz * step, 1e-4) <= 1e-4) {
          state.x += tx * step; state.z += tz * step; state.vx = tx; state.vz = tz; } } }
  }
  const speed = Math.hypot(state.vx, state.vz);
  state.moving = speed > 0.05;
  // دوران جسم لا قفز: سرعة زاوية قصوى تنقص مع السرعة (4.2راد/ث واقفًا → 2.4
  // جريًا) وتسارع زاوي محدود. كان الأسي بمعدل 10 يقفز 27.6° في فريم واحد عند
  // الانعكاس. عند سرعة منخفضة الجسم يبدأ اللف نحو الإدخال قبل بناء السرعة.
  let desiredHeading = null, turnDiff = 0;
  if (target > 0 && speed <= 0.35) desiredHeading = Math.atan2(ix, iz);
  else if (speed > 0.35) desiredHeading = Math.atan2(state.vx, state.vz);
  else if (state.moving) desiredHeading = Math.atan2(state.vx, state.vz);
  if (desiredHeading !== null && rule.canWalk) {
    const diff = shortestAngle(desiredHeading - state.heading); turnDiff = diff;
    const maxRate = 4.2 - 1.8 * Math.min(1, speed / SPEEDS.run);
    const desRate = Math.min(maxRate, Math.max(-maxRate, diff * 7));
    const dRate = desRate - state.turnRate, maxDRate = 22 * step;
    state.turnRate += Math.min(maxDRate, Math.max(-maxDRate, dRate));
    const dHeading = state.turnRate * step;
    if (Math.sign(dHeading) === Math.sign(diff) && Math.abs(dHeading) >= Math.abs(diff)) {
      state.heading = desiredHeading; state.turnRate = 0; // لا تجاوز/اهتزاز حول الاتجاه
    } else state.heading = shortestAngle(state.heading + dHeading);
  } else { // إفلات الإدخال: الجسم يكمل بالقصور أثناء انحسار سرعة الدوران لا توقف زاوي لحظي
    const maxDRate = 22 * step;
    if (rule.canWalk) state.heading = shortestAngle(state.heading + state.turnRate * step);
    state.turnRate -= Math.min(maxDRate, Math.max(-maxDRate, state.turnRate));
  }
  // ميلان من التسارع الفعلي (بعد التصادم، مقصوص 9م/ث²): أمامي مع السرعة
  // والتسارع ويرجع مع الفرملة/خبطة الحائط، وجانبي داخل الانعطاف. تنعيم ثابت زمنيًا فلا يعتمد على معدل الفريمات. turnLean موجب = ميل ليمين البطل.
  let aActX = (state.vx - prevVx) / step, aActZ = (state.vz - prevVz) / step;
  const aActMag = Math.hypot(aActX, aActZ);
  if (aActMag > 9) { aActX *= 9 / aActMag; aActZ *= 9 / aActMag; }
  const sinH = Math.sin(state.heading), cosH = Math.cos(state.heading);
  const aFwd = aActX * sinH + aActZ * cosH, aRight = aActX * cosH - aActZ * sinH;
  const leanTarget = rule.canWalk ? Math.min(0.24, Math.max(-0.07, 0.03 * speed + aFwd * 0.011)) : 0;
  const turnLeanTarget = rule.canWalk ? Math.min(0.3, Math.max(-0.3, aRight * 0.04)) : 0;
  state.lean += (leanTarget - state.lean) * (step / (step + 0.12));
  state.turnLean += (turnLeanTarget - state.turnLean) * (step / (step + 0.1));
  // مشية: الطور يتقدم بالمسافة المقطوعة فعليًا (لا سرعة×زمن: دفع حائط لا يولّد
  // خطوات) مقسومة على طول خطوة متصل مع السرعة. الوقوف يجمد الطور لا يصفّره
  // فلا تقفز الركبة، والإيقاع ينحسر بسلاسة لصفر.
  const strideLen = strideLengthFor(speed);
  let footfalls = 0;
  const turningInPlace = target > 0 && speed <= 0.35 && Math.abs(turnDiff) > 0.1 && Math.abs(state.turnRate) > 0.2;
  if (state.moving || turningInPlace) { // لفّ في المكان بخطوات قدم لا دوران تمثال
    state.gaitPhase += state.moving
      ? Math.min(Math.hypot(state.x - startX, state.z - startZ), (escapeInstant ? speed * step + 0.005 : Math.max(speed * step + 0.005, escapeDist))) / strideLen // تصحيح سباون لا يولّد خطوة، ودفع عربية خطوة مرئية
      : Math.abs(state.turnRate) * step / Math.PI;
    while (state.gaitPhase >= 1) { state.gaitPhase -= 1; footfalls++; state.stepCount = (Number.isFinite(state.stepCount) ? state.stepCount : 0) + 1; }
  }
  state.stride = state.gaitPhase * strideLen; // توافق: متر منذ آخر ضربة قدم
  const cadenceTarget = state.moving ? speed / strideLen : turningInPlace ? Math.min(2.5, Math.abs(state.turnRate) / Math.PI) : 0;
  state.cadence += (cadenceTarget - state.cadence) * (step / (step + 0.15));
  if (state.cadence < 0.01) state.cadence = 0;
  // تعب: الجري يستهلك، والاسترجاع واقفًا أسرع من ماشيًا (كانا متساويين)
  // التعب على السرعة الفعلية فوق المشي: لا جري مجاني تناظري، ولا استنزاف وانت واقف في حائط
  // جهد الجري يستهلك من أثناء التسارع (كان يرجّع تعبًا لحد تجاوز سرعة المشي)،
  // لكن دفع حائط بسرعة ~صفر لا يستنزف: العتبة سرعة فعلية لا نية جري.
  const effort = (wantRun || speed > SPEEDS.walk) ? Math.min(1, Math.max(0, (speed - SPEEDS.tired) / (SPEEDS.run - SPEEDS.tired))) : 0; // تسارع/فرملة جري لا يسترجعان تعبًا // جهد فوق سرعة المشي: نفس السرعة نفس الاستنزاف مهما كان الزر // متصل: جري تناظري 0.62م/ث لا يستنزف كجري كامل (عتبة 0.6 كانت قفزة)
  state.stamina = Math.min(1, Math.max(0,
    state.stamina + (effort > 0 ? -0.075 * step * effort
                             : (wantRun && target > SPEEDS.walk ? 0 : (speed < 0.05 ? 0.045 : 0.02)) * step)));
  return fillResult(out, state, speed, hit, footfalls);
}
