// حركة البطل على رجليه — حسابات نقية، سرعات واقعية، بلا تخصيص في الحلقة.
export const SPEEDS = Object.freeze({ walk: 1.4, run: 4.2, tired: 0.9 }); // م/ث — مجمدة: عبث خارجي لا يغير كل النسخ
export const GRIPS = Object.freeze(['none', 'phone', 'steering', 'gear', 'bag', 'tray', 'door', 'phoneBag', 'phoneTray', 'motorcycle', 'strap', 'strapBag', 'strapTray', 'phoneStrap', 'phoneStrapBag', 'phoneStrapTray', 'doorStrap']); /* r242 باب+حزام مركّب */ /* r186 مركّب ثلاثي: موبايل وحزام وحمل */ // عبث خارجي كان يحوّل setGrip لرمي

export function createHeroState() {
  // ax/az: تسارع حالي (جيرك محدود)، turnRate: سرعة دوران الجسم، lean/turnLean:
  // ميلان أمامي/جانبي بالراديان للأنيميشن، gaitPhase: طور الخطوة 0..1 (0=ضربة قدم،
  // 0.5=القدم التانية — لثني الركبة)، cadence: خطوات/ثانية.
  return { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, heading: 0, turnRate: 0,
           lean: 0, turnLean: 0, gaitPhase: 0, cadence: 0, stepCount: 0, // عدّاد خطوات تراكمي: المضيف يبني طور poseWalk (دورة=خطوتان) بلا انزلاق
           stamina: 1, exhausted: false, grip: 'none', moving: false, stride: 0, gaitAmp: 0 }; /* r310 سعة مشية تتناسب مع طول الخطوة */
}
// طول الخطوة متصل مع السرعة: كان يقفز 0.72→1.05م عند تجاوز سرعة المشي بشعرة
// فالإيقاع ينهار 1.9→1.3 خطوة/ث رغم إن السرعة زادت. دلوقتي: مشي 0.72م/1.95،
// جري 1.25م/3.4 خطوة/ث — أرقام بشرية، والمضيف يستعملها لثني الركبة/الصوت.
export function strideLengthFor(speed) {
  const s = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  const base217 = s <= 1.4 ? Math.min(1.3, Math.max(0.45, 0.45 + 0.19 * s)) : Math.min(1.45, 0.716 + (s - 1.4) * 0.262); return Math.min(base217, Math.max(0.12, s / 0.9)); /* r332 إيقاع جري كان فرك: خطوة 1.25م و202/دقيقة عند 4.2م/ث، بقت 1.45م و174/دقيقة والمشي ثابت */ /* r234 مزج r229 كان غير رتيب: خطوة 0.45 عند صفر تنهار 0.14 عند 0.127م/ث فزحف تناظري بانزلاق قدم ~5x؛ دلوقتي رتيبة وإيقاع أقصى 0.9 خطوة/ث في البطيء */ /* r229 عتبة 0.05 كانت تنهار بالخطوة 0.46->0.12م عند التباطؤ */ /* r219 مشية تناظرية بطيئة: خطوات عملاقة بالتصوير البطيء، إيقاع أدنى 0.9 خطوة/ث */
}
// المسكة ليست زينة: موبايل في اليد يبطّئ ويمنع الجري، شنطة/صينية تمنع الجري،
// ودركسيون/فتيس يعني البطل قاعد في العربية فلا مشي أصلًا.
export const GRIP_RULES = {
  none: { speedMul: 1, canRun: true, canWalk: true },
  phone: { speedMul: 0.72, canRun: false, canWalk: true },
  bag: { speedMul: 0.88, canRun: false, canWalk: true },
  tray: { speedMul: 0.78, canRun: false, canWalk: true },
  door: { speedMul: 0.45, canRun: false, canWalk: true },
  phoneBag: { speedMul: 0.72 * 0.88, canRun: false, canWalk: true },
  phoneTray: { speedMul: 0.72 * 0.78, canRun: false, canWalk: true },
  steering: { speedMul: 0, canRun: false, canWalk: false },
  gear: { speedMul: 0, canRun: false, canWalk: false },
  motorcycle: { speedMul: 0, canRun: false, canWalk: false }, // قاعد على الجادون: لا مشي
  strap: { speedMul: 0.55, canRun: false, canWalk: true }, // واقف ماسك حزام ميكروباص: يزحف بحذر مع اهتزاز العربية
  strapBag: { speedMul: 0.55 * 0.88, canRun: false, canWalk: true },
  strapTray: { speedMul: 0.55 * 0.78, canRun: false, canWalk: true },
  phoneStrap: { speedMul: 0.55 * 0.72, canRun: false, canWalk: true },
  phoneStrapBag: { speedMul: 0.55 * 0.72 * 0.88, canRun: false, canWalk: true },
  phoneStrapTray: { speedMul: 0.55 * 0.72 * 0.78, canRun: false, canWalk: true },
  doorStrap: { speedMul: 0.45 * 0.55, canRun: false, canWalk: true }, /* r242 باب+حزام كان أسرع من الباب وحده */
};

for (const r of Object.values(GRIP_RULES)) Object.freeze(r); Object.freeze(GRIP_RULES);
export function setGrip(state, grip) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (!Object.isExtensible(state)) return { ok: false, reason: 'bad_state' }; // مجمّدة: رفض صريح لا رمي
  if (!GRIPS.includes(grip)) return { ok: false, reason: 'unknown_grip' };
  state.grip = grip;
  if (!GRIP_RULES[grip].canWalk) { state.vx = 0; state.vz = 0; state.ax = 0; state.az = 0; state.turnRate = 0; state.cadence = 0; state.moving = false; state.stride = 0; state.gaitAmp = 0; state.phaseRate224 = 0; state.strideLen224 = 0; } /* r352 قاعد كان gaitAmp=1 بعد جري */ // قاعد: لا سرعة/حركة شبحية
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
// محاور OBB تُطبَّع: محور ×2 كان يصغّر الصندوق للنصف فيخترق البطل جسمه الحقيقي،
// و×0.5 كان حائطًا غير مرئي ضعف حجمه. جانب موازٍ للأمامي/منحلّ يُشتق عموديًا.
const saneCoord = v => Number.isFinite(v) && Math.abs(v) <= 1e6; // بلا مصفوفة فحص لكل صندوق كل خطوة فرعية
function normObb(b, maxHalf, out = {}) { // out خدش للمستدعي الديناميكي: لا تخصيص كل خطوة فرعية
  if (!b?.obb || !saneCoord(b.cx) || !saneCoord(b.cz) || !saneCoord(b.fx) || !saneCoord(b.fz)
      || !saneCoord(b.sx) || !saneCoord(b.sz) || !saneCoord(b.halfLen) || !saneCoord(b.halfWidth)) return null;
  const fl = Math.hypot(b.fx, b.fz); if (fl < 1e-6) return null;
  const fx = b.fx / fl, fz = b.fz / fl;
  let sx = -fz, sz = fx; if (b.sx * sx + b.sz * sz < 0) { sx = -sx; sz = -sz; }
  const halfLen = Math.min(maxHalf, Math.max(0.005, Math.abs(b.halfLen)));
  const halfWidth = Math.min(maxHalf, Math.max(0.005, Math.abs(b.halfWidth)));
  const hx = Math.abs(fx) * halfLen + Math.abs(sx) * halfWidth;
  const hz = Math.abs(fz) * halfLen + Math.abs(sz) * halfWidth;
  out.obb = true; out.cx = b.cx; out.cz = b.cz; out.fx = fx; out.fz = fz; out.sx = sx; out.sz = sz;
  out.halfLen = halfLen; out.halfWidth = halfWidth;
  out.minX = b.cx - hx; out.maxX = b.cx + hx; out.minZ = b.cz - hz; out.maxZ = b.cz + hz;
  return out;
}
const obbScratch = {};
function buildIndex(colliders) {
  const cells = new Map(), big = [];
  for (const b of colliders) {
    const obbBox = normObb(b, 100000); // r73 قص 500م كان اختراق جسم كامل صامت // OBB ثابت كان يُبتلع صامتًا فيمشي البطل خلاله
    if (obbBox) { // يُفهرس بمحيطه AABB ويُقاس بعمقه الموجه؛ لا تقطيع شرائح يكسر مركزه
      const x0 = Math.floor((obbBox.minX - HERO_RADIUS) / CELL), x1 = Math.floor((obbBox.maxX + HERO_RADIUS) / CELL);
      const z0 = Math.floor((obbBox.minZ - HERO_RADIUS) / CELL), z1 = Math.floor((obbBox.maxZ + HERO_RADIUS) / CELL);
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 4096) { big.push(obbBox); continue; }
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
        const k = cellKey(cx, cz); let arr = cells.get(k); if (!arr) cells.set(k, arr = []); arr.push(obbBox); }
      continue; }
    if (b && saneCoord(b.cx) && saneCoord(b.cz) && Number.isFinite(b.r) && b.r > 0 && !b.obb) { // r69 دائرة مشاة/راكب: لا حائط قطري مربع
      const r = Math.min(b.r, 100000); /* r343 دائرة r=1e308 كانت تعلّق nearbyBoxes للأبد (cx+1===cx) */ // r72 قص صامت كان اختراق جسم كبير
      const circ = { circle: true, cx: b.cx, cz: b.cz, r, minX: b.cx - r, maxX: b.cx + r, minZ: b.cz - r, maxZ: b.cz + r };
      const x0 = Math.floor((circ.minX - HERO_RADIUS) / CELL), x1 = Math.floor((circ.maxX + HERO_RADIUS) / CELL);
      const z0 = Math.floor((circ.minZ - HERO_RADIUS) / CELL), z1 = Math.floor((circ.maxZ + HERO_RADIUS) / CELL);
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 4096) big.push(circ); else for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
        const k = cellKey(cx, cz); let arr = cells.get(k); if (!arr) cells.set(k, arr = []); arr.push(circ); }
      continue; }
    if (!b || !saneCoord(b.minX) || !saneCoord(b.maxX) || !saneCoord(b.minZ) || !saneCoord(b.maxZ)) continue; // صندوق بإحداثي 1e308 كان بيعلّق بناء الفهرس
    const box = { minX: Math.min(b.minX, b.maxX), maxX: Math.max(b.minX, b.maxX),
                  minZ: Math.min(b.minZ, b.maxZ), maxZ: Math.max(b.minZ, b.maxZ) };
    if (box.maxX - box.minX > BIG && box.maxZ - box.minZ > BIG) { big.push(box); continue; }
    if ((box.maxX-box.minX)/CELL * Math.max(1,(box.maxZ-box.minZ)/CELL) > 4096) { big.push(box); continue; } // صندوق رفيع ضخم: تقطيعه كان بيجمّد بناء الفهرس ثواني
    if (box.maxX - box.minX > BIG || box.maxZ - box.minZ > BIG) { // حائط طويل رفيع يتقطع شرائح مفهرسة لا big يُفحص كل خطوة
      const alongX = box.maxX - box.minX > BIG, len = alongX ? box.maxX - box.minX : box.maxZ - box.minZ;
      for (let s0 = 0; s0 < len; s0 += BIG) { const s1 = Math.min(len, s0 + BIG);
        const slice = alongX ? { minX: box.minX + s0, maxX: box.minX + s1, minZ: box.minZ, maxZ: box.maxZ, orig: box }
          : { minX: box.minX, maxX: box.maxX, minZ: box.minZ + s0, maxZ: box.minZ + s1, orig: box }; /* r353 شرائح حائط طويل كانت تكسر مخارج الهروب فيتجمد البطل بين حائطين */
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
// خدش بحث الهروب: تداخل/مخارج/حواف باب بلا filter/sort/flatMap/Set/كائنات جديدة كل خطوة محبوسة.
const scratchOverlap = [], scratchOverlapDepth = [], scratchBoxCap = [], scratchDyn = [], scratchDynUx = [], scratchDynUz = [], scratchDynSp = [];
const scratchExitsX = [], scratchExitsZ = [], scratchExitsD = [], scratchExitsA = [], scratchExitsC = [];
const scratchNearDoor = [], scratchEdgeX = [], scratchEdgeZ = [], scratchAxisVals = [], scratchAxisInside = [];
const scratchAxisSeen = new Set();
let queryStamp = 0;
function nearbyBoxes(colliders, x, z, out) {
  out.length = 0;
  if (!Array.isArray(colliders) || colliders.length === 0) return out;
  let idx = indexCache.get(colliders);
  if (!idx || idx.len !== colliders.length) { idx = buildIndex(colliders); indexCache.set(colliders, idx); }
  for (const b of idx.big) out.push(b);
  // 3×3 خلايا: مخرج الدفع قد يعبر حد خلية لصندوق تاني، فلازم يتشاف قبل اختياره.
  // إزالة التكرار بختم على الصندوق المخزن بدل Set جديد كل خطوة.
  const cx = Math.min(1e6, Math.max(-1e6, Math.floor(x / CELL))), cz = Math.min(1e6, Math.max(-1e6, Math.floor(z / CELL))), stamp = ++queryStamp; /* r343 إحداثي خلية ضخم كان حلقة لا تنتهي */
  for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) {
    const arr = idx.cells.get(cellKey(i, j)); if (!arr) continue;
    for (const b of arr) if (b._q !== stamp) { b._q = stamp; out.push(b); }
  }
  return out;
}
// دائرة نصف قطرها HERO_RADIUS ضد صندوق: الركن دائري لا مربع موسّع،
// فلا حائط غير مرئي عند الأركان. العمق = مقدار الاختراق الحقيقي.
function boxDepth(b, x, z) {
  // رفض AABB رخيص قبل hypot الموجه — بس لمحاور متعامدة تمامًا: محورا OBB مائلان
  // (dot لحد 0.9 في normObb) عمقهما بمقياس مائل قد يوجب بره المحيط، فلا رفض لهما.
  if ((!b.obb || b.fx * b.sx + b.fz * b.sz === 0)
      && (x < b.minX - HERO_RADIUS || x > b.maxX + HERO_RADIUS || z < b.minZ - HERO_RADIUS || z > b.maxZ + HERO_RADIUS)) return 0;
  if (b.circle) return Math.max(0, HERO_RADIUS + b.r - Math.hypot(x - b.cx, z - b.cz)); // r69
  if (b.obb) { const dx = x - b.cx, dz = z - b.cz;
    const along = dx * b.fx + dz * b.fz, side = dx * b.sx + dz * b.sz;
    const ca = Math.min(b.halfLen, Math.max(-b.halfLen, along));
    const cs = Math.min(b.halfWidth, Math.max(-b.halfWidth, side));
    const d = Math.hypot(along - ca, side - cs);
    if (d > 0) return Math.max(0, HERO_RADIUS - d);
    return HERO_RADIUS + Math.min(b.halfLen - Math.abs(along), b.halfWidth - Math.abs(side)); } // مستطيل موجه: لا حائط AABB غير مرئي قدام صدام مائل
  const cx = Math.min(b.maxX, Math.max(b.minX, x));
  const cz = Math.min(b.maxZ, Math.max(b.minZ, z));
  const d = Math.hypot(x - cx, z - cz);
  if (d > 0) return Math.max(0, HERO_RADIUS - d);
  return HERO_RADIUS + Math.min(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z); // المركز جوه
}
function totalDepth(boxes, x, z, cap = Infinity) { // خروج مبكر فوق cap: المقارنات عتبات لا مجاميع دقيقة
  let s = 0; for (const b of boxes) { s += boxDepth(b, x, z); if (s > cap) return s; } return s;
}
function exitDepth(colliders, boxes, x, z, heroX, heroZ) { // فحص المخرج بصناديق مكانه لا مكان البطل: لا مخرج حر كذبًا
  // مخرج داخل امتداد خلايا البطل 3×3: أي صندوق يمسّه مفهرس في خليته فهو أصلًا في boxes
  // (نفس المجموعة المؤثرة بالضبط: عمق صفر لغيرها) فلا إعادة استعلام فهرس لكل مرشح.
  const hcx = Math.floor(heroX / CELL), hcz = Math.floor(heroZ / CELL);
  if (x >= (hcx - 1) * CELL && x < (hcx + 2) * CELL && z >= (hcz - 1) * CELL && z < (hcz + 2) * CELL)
    return totalDepth(boxes, x, z, 1e-4);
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
  out.stepInterval = (state.phaseRate224 || 0) > 0.2 ? 1 / state.phaseRate224 : 0; /* r343 فاصل خطوة وهمي من cadence منعّمة بعد الوقوف */ /* r285 فاصل خطوة من إيقاع منعّم كان يكذب +97% أثناء التسارع */
  out.gaitAmp = Number.isFinite(state.gaitAmp) ? state.gaitAmp : 0; out.strideLength = Number.isFinite(state.strideLen224) ? Math.min(2, Math.max(0, state.strideLen224)) : 0; out.phaseRate = Number.isFinite(state.phaseRate224) ? Math.min(4, Math.max(0, state.phaseRate224)) : 0; out.moving = !!state.moving; if (!(out.stepCount >= 0)) out.stepCount = 0; /* r353 حقول طور فاسدة كانت تنجو Infinity/سالبة */ out.stepHeading = speed > 0.02 ? Math.atan2(state.vx, state.vz) : state.heading; out.misalign = speed > 0.02 ? Math.abs(Math.atan2(Math.sin(out.stepHeading - state.heading), Math.cos(out.stepHeading - state.heading))) : 0; /* r242 واقف كان misalign حتى 180 درجة من atan2(0,0) */ /* r224 طول خطوة ومعدل طور خام واتجاه سرعة: cadence المنعمة تخطئ الطور حتى 2.24x وmoonwalk الانعكاس يحتاج اتجاه السرعة */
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
    out.stepCount = 0; out.grip = 'none'; out.gaitAmp = 0; out.lean = 0; /* r343 مجمدة كانت ترجع gaitAmp جري سابق */ out.turnLean = 0; out.turnRate = 0; out.gaitPhase = 0; out.cadence = 0; out.stepInterval = 0; out.strideLength = 0; out.phaseRate = 0; out.stepHeading = 0; out.misalign = 0; /* r285 حالة مجمّدة كانت ترجع بقايا جري سابق */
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
  state.turnRate = Math.min(2.8, Math.max(-2.8, fin(state.turnRate))); /* r343 تعقيم بسقف أوسع من التصميم كان لفًا شبحيًا */
  state.lean = Math.min(0.24, Math.max(-0.07, fin(state.lean))); /* r343 */
  state.turnLean = Math.min(0.3, Math.max(-0.3, fin(state.turnLean))); /* r343 */
  state.cadence = Math.min(2.9, Math.max(0, fin(state.cadence))); /* r343 */
  if (!Number.isFinite(state.gaitPhase) || state.gaitPhase < 0 || state.gaitPhase >= 1) {
    const st = fin(state.stride); state.gaitPhase = st > 0 && st <= 1.05 ? (st / 0.72) % 1 : 0; } // حفظ قديم: الطور من stride
  const startX = state.x, startZ = state.z;
  const step = dt === Infinity ? 0.1 : Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.1); // Infinity كأي قفزة ضخمة: سقف لا تجميد
  if (step === 0) { /* r310 dt=0 كان يكتب moving=false فيومض وضع الوقوف والسرعة باقية */ if (!Object.hasOwn(GRIP_RULES, state.grip)) state.grip = 'none'; // بحث جدول بدل includes كل خطوة (hasOwn: toString لا ترث قاعدة)
    if (!GRIP_RULES[state.grip].canWalk) { state.vx = 0; state.vz = 0; state.ax = 0; state.az = 0; }
    return fillResult(out, state, Math.hypot(state.vx, state.vz), false, 0); } /* r324 dt=0 أثناء الجري كان يرجع speed=0 مع moving=true وسرعة حقيقية */ // dt=0: لا كتابة سرعة شبحية
  let ix = input?.x === Infinity ? 1 : input?.x === -Infinity ? -1 : fin(input?.x), iz = input?.z === Infinity ? 1 : input?.z === -Infinity ? -1 : fin(input?.z); /* r343 إدخال Infinity كان يصفّر الحركة */
  let rawLen = Math.hypot(ix, iz); if (!Number.isFinite(rawLen) && (ix || iz)) { const m = Math.max(Math.abs(ix), Math.abs(iz)); ix /= m; iz /= m; rawLen = Math.hypot(ix, iz); } // r76 إدخال 1.7e308 كان يصفّر الحركة
  if (rawLen > 1) { ix /= rawLen; iz /= rawLen; } // تطبيع يحفظ الزاوية: قص كل محور لوحده كان يدوّر الاتجاه لـ45°
  const len = Math.min(1, rawLen);
  // hysteresis إنهاك: يوصل صفر يفضل منهك لحد 25% — لا اهتزاز جري/تعب كل فريم
  if (typeof state.exhausted !== 'boolean') state.exhausted = state.stamina <= 0.05; // 'yes' نصية من حفظ كانت تفضل منهكًا للأبد بين العتبتين
  if (state.stamina <= 0.05) state.exhausted = true;
  else if (state.stamina >= 0.25) state.exhausted = false;
  if (!Object.hasOwn(GRIP_RULES, state.grip)) state.grip = 'none'; // بحث جدول بدل includes كل خطوة (hasOwn: toString لا ترث قاعدة)
  const rule = GRIP_RULES[state.grip];
  const wantRun = (input?.run === true || input?.run === 'true') && rule.canRun /* run:'false' النصية كانت تجري */ && !state.exhausted && state.stamina > 0.05;
  const analog = len <= 0.12 ? 0 : Math.min(1, (len - 0.12) / 0.88); // تناسبي مع deadzone
  const base = (wantRun ? SPEEDS.run : (state.exhausted ? SPEEDS.tired : SPEEDS.walk)) * rule.speedMul;
  let target = analog * base < base * 0.04 ? 0 : analog * base; /* r250 عتبة مطلقة كانت منطقة ميتة 28% من العصاية مع مسكة بطيئة */
  let dx = len > 0.12 ? (ix / len) * target : 0;
  let dz = len > 0.12 ? (iz / len) * target : 0;
  if (target > 0 && len > 0.12) { const fx264 = Math.sin(state.heading), fz264 = Math.cos(state.heading); const fwd264 = dx * fx264 + dz * fz264; const side264 = dx * fz264 - dz * fx264; const backCap264 = -0.05; /* r342 انعكاس من الوقوف كان مشيًا خلفيًا0.57ث بذروة171° */ const sideMul264 = 0.25; /* r302 لف أهدى يعني عدم محاذاة أطول، فالجانبي أثناءه أبطأ لا انزلاق 0.45م/ث */ /* r280 انعكاس/ستراف من الوقوف: جسم يمشي عموديًا على وشه 75-113 درجة انزلاق قدم صريح؛ جانبي بسقف لحد ما الوش يلحق */ const fwdOut264 = fwd264 < 0 ? Math.max(fwd264, backCap264) : Math.max(fwd264, Math.abs(side264) * 0.15); /* r291 انعكاس محوري دقيق كان ميتًا للأبد: max مع صفر قتل backCap فالهدف الخلفي صفر ولا لف ولا رجوع */ /* r285 خطوة لف قطرية: ستراف صرف كان عموديًا على الوش 86 درجة */ const sideOut264 = side264 * (sideMul264 + 0.65 * Math.max(0, Math.min(1, target > 0 ? fwd264 / target : 0))); /* r285 ستراف عمودي صرف كان بسرعة كاملة وعدم محاذاة 86 درجة */ dx = fx264 * fwdOut264 + fz264 * sideOut264; dz = fz264 * fwdOut264 - fx264 * sideOut264; target = Math.hypot(dx, dz); } /* r264 قصّ الهدف كله كان moonwalk وانزلاق حائط بطيئًا؛ دلوقتي الخلفي بس بسقف0.12م/ث والجانبي يفضل، فاللف يلحق والانزلاق المماسي كامل */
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
  if (target > 0 && curSpeed < 0.35 * target) { // r67 بوابة 0.92 كانت تخنق انعطاف الجري ذاتيًا (1.52ث) رغم تعليقها
    const align = (dx * Math.sin(state.heading) + dz * Math.cos(state.heading)) / target;
    if (align < 0 && curSpeed < 0.35) { const dot148 = curSpeed > 1e-6 ? (aDesX * state.vx + aDesZ * state.vz) / curSpeed : 0; if (dot148 < 0 && curSpeed > 1e-6) { aDesX = state.vx / curSpeed * dot148; aDesZ = state.vz / curSpeed * dot148; } else { aDesX *= 0.3; aDesZ *= 0.3; } } /* r208 إدخال للخلف كان ميت 0.4ث صفر إزاحة؛ خطوة تراجع أثناء اللف */
    else if (align < 1) { const q = (align + 1) / 2; const f = 0.3 + 0.7 * q; aDesX *= f; aDesZ *= f; } // عكس تمامًا ×0.3، جانبي ×0.65 — الجنب الصرف align=0 كان خارج البوابة فينزلق الجسم جانبيًا 80° قبل ما يلف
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
      const bcx = Number.isFinite(b.cx) ? b.cx : (Number.isFinite(b.minX) && Number.isFinite(b.maxX) ? (b.minX + b.maxX) / 2 : NaN);
      const bcz = Number.isFinite(b.cz) ? b.cz : (Number.isFinite(b.minZ) && Number.isFinite(b.maxZ) ? (b.minZ + b.maxZ) / 2 : NaN);
      { const ext = Number.isFinite(b.r) ? Math.abs(b.r) : (Number.isFinite(b.halfLen) || Number.isFinite(b.halfWidth)) ? Math.abs(b.halfLen || 0) + Math.abs(b.halfWidth || 0)
          : (Number.isFinite(b.minX) && Number.isFinite(b.maxX)) ? Math.max(Math.abs(b.maxX - b.minX), Math.abs((b.maxZ ?? 0) - (b.minZ ?? 0))) / 2 : 0;
        if (Number.isFinite(bcx) && Math.abs(bcx - state.x) - ext > 40) continue;
        if (Number.isFinite(bcz) && Math.abs(bcz - state.z) - ext > 40) continue; }
      const obbBox = normObb(b, 100000, obbScratch); // r72 لا قص صامت لأبعاد ديناميكية // محاور غير وحدوية تُطبَّع: لا اختراق جسم ولا حائط غير مرئي
      const circDyn = !obbBox && Number.isFinite(b.cx) && Number.isFinite(b.cz) && Number.isFinite(b.r) && b.r > 0;
      if (!obbBox && !circDyn && (!Number.isFinite(b.minX) || !Number.isFinite(b.maxX) || !Number.isFinite(b.minZ) || !Number.isFinite(b.maxZ)
          || Math.abs(b.minX) > 1e6 || Math.abs(b.maxX) > 1e6 || Math.abs(b.minZ) > 1e6 || Math.abs(b.maxZ) > 1e6)) continue;
      const p = dynPool[dynUsed] ?? (dynPool[dynUsed] = {}); dynUsed++; // صندوق مُعاد استعماله لا تخصيص كل فريم
      p.dynamic = true;
      p.vx = Number.isFinite(b.vx) ? Math.min(30, Math.max(-30, b.vx)) : 0; // سرعة العربية/المشاة: البطل يتزق بيها لا يخترقها
      p.vz = Number.isFinite(b.vz) ? Math.min(30, Math.max(-30, b.vz)) : 0;
      p.obb = !!obbBox; p.circle = !!circDyn;
      if (circDyn) { p.r = Math.min(Math.abs(b.r), 100000); /* r343 دائرة ديناميكية ضخمة نفس تعليق الثابتة */ p.cx = b.cx + p.vx * dynT; p.cz = b.cz + p.vz * dynT;
        p.minX = p.cx - p.r; p.maxX = p.cx + p.r; p.minZ = p.cz - p.r; p.maxZ = p.cz + p.r; }
      else if (obbBox) { p.cx = obbBox.cx + p.vx * dynT; p.cz = obbBox.cz + p.vz * dynT;
        p.fx = obbBox.fx; p.fz = obbBox.fz; p.sx = obbBox.sx; p.sz = obbBox.sz;
        p.halfLen = obbBox.halfLen; p.halfWidth = obbBox.halfWidth;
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
    // أقرب 12 بس بعمق محسوب مرة واحدة وإدراج ثابت التعادل (نفس ترتيب sort المستقر):
    // filter+sort كان يعيد boxDepth ‏O(n log n) مرة ويرمي مصفوفات كل خطوة محبوسة.
    const overlap = scratchOverlap; overlap.length = 0;
    const overlapDepth = scratchOverlapDepth; overlapDepth.length = 0;
    for (const b of boxes) { const dep = boxDepth(b, state.x, state.z); if (dep <= 1e-4) continue;
      let at = overlap.length; while (at > 0 && overlapDepth[at - 1] < dep) at--;
      if (at < 12) { overlap.splice(at, 0, b); overlapDepth.splice(at, 0, dep);
        if (overlap.length > 12) { overlap.length = 12; overlapDepth.length = 12; } } }
    const boxCap = scratchBoxCap; boxCap.length = boxes.length;
    for (let i = 0; i < boxes.length; i++) { const dep148 = boxDepth(boxes[i].orig || boxes[i], state.x, state.z); /* r353 سقف شريحة أمامية صفر كان يرفض مخرج الشرق فيتذبذب البطل بين حائطين طوال */ boxCap[i] = dep148 > 1e-4 ? dep148 + 0.02 : 1e-4; } /* lensFix148 سقف عمق لكل صندوق متداخل لا أقرب 12 بس: 13+ لا يجمد الهروب */
    for (let i = 0; i < overlap.length; i++) { const bi = boxes.indexOf(overlap[i]); if (bi >= 0) boxCap[bi] = overlapDepth[i] + 0.02; }
    const dyn = scratchDyn; dyn.length = 0;
    const dynUx = scratchDynUx, dynUz = scratchDynUz, dynSp = scratchDynSp;
    dynUx.length = 0; dynUz.length = 0; dynSp.length = 0;
    for (const b of overlap) if (b.dynamic) { const sp = Math.hypot(b.vx ?? 0, b.vz ?? 0);
      if (sp > 0.5) { dyn.push(b); dynSp.push(sp); dynUx.push(b.vx / sp); dynUz.push(b.vz / sp); } }
    const exitsX = scratchExitsX, exitsZ = scratchExitsZ, exitsD = scratchExitsD,
          exitsA = scratchExitsA, exitsC = scratchExitsC;
    exitsX.length = 0; exitsZ.length = 0; exitsD.length = 0; exitsA.length = 0; exitsC.length = 0;
    const segmentOk = (ex, ez) => { const dSeg = Math.hypot(ex - state.x, ez - state.z), nSeg = Math.min(40, Math.max(1, Math.ceil(dSeg / 0.1)));
        const mnx = Math.min(state.x, ex) - HERO_RADIUS, mxx = Math.max(state.x, ex) + HERO_RADIUS;
        const mnz = Math.min(state.z, ez) - HERO_RADIUS, mxz = Math.max(state.z, ez) + HERO_RADIUS;
        for (let bi = 0; bi < boxes.length; bi++) { const b = boxes[bi];
          if (b.maxX < mnx || b.minX > mxx || b.maxZ < mnz || b.minZ > mxz) continue;
          for (let i = 1; i < nSeg; i++) { const sx = state.x + (ex - state.x) * i / nSeg, sz = state.z + (ez - state.z) * i / nSeg;
            if (boxDepth(b, sx, sz) > boxCap[bi]) return false; } } return true; }; // r65: مخرج عبر جسم عربية من فجوة ضيقة مرفوض، العمق لا يزيد عن الحالي
    const pushExit = (ex, ez, corner) => {
      for (let i = 0; i < exitsX.length; i++) if (Math.abs(exitsX[i] - ex) < 1e-6 && Math.abs(exitsZ[i] - ez) < 1e-6) return; // r69 مخارج متطابقة لا تُفحص مرتين
      if (exitDepth(colliders, boxes, ex, ez, state.x, state.z) > 1e-4) return;
      if (!segmentOk(ex, ez)) return; // مخرج خلف سور لا يعبره
      const d = Math.hypot(ex - state.x, ez - state.z);
      let velAlign = 0;
      if (dyn.length && d > 0) { const ux = (ex - state.x) / d, uz = (ez - state.z) / d;
        velAlign = -Infinity;
        for (let i = 0; i < dyn.length; i++) { const v = ux * dynUx[i] + uz * dynUz[i];
          if (v > velAlign) velAlign = v; } }
      exitsX.push(ex); exitsZ.push(ez); exitsD.push(d); exitsA.push(velAlign); exitsC.push(corner); };
    for (const bx of overlap) {
      // أركان قطرية مسجّلة دائمًا لا عند غياب مخرج محوري فقط: ركن محدب/ركن حدود
      // متداخل: المخرج القطري على 0.49م كان يُتجاهل لو وُجد مخرج محوري حر على
      // 6-8م عبر الصلب (ركن مدينة 184,184 يهرب جنوبًا خارجها). نفس الترتيب بلا مصفوفات.
      if (bx.circle) { const dx = state.x - bx.cx, dz = state.z - bx.cz, dl = Math.hypot(dx, dz) || 1, rr = bx.r + HERO_RADIUS;
        pushExit(bx.cx + dx / dl * rr, bx.cz + dz / dl * rr, false);
        pushExit(bx.cx - dz / dl * rr, bx.cz + dx / dl * rr, true);
        pushExit(bx.cx + dz / dl * rr, bx.cz - dx / dl * rr, true);
      } else if (bx.obb) { const dx = state.x - bx.cx, dz = state.z - bx.cz;
        const along = dx * bx.fx + dz * bx.fz, side = dx * bx.sx + dz * bx.sz;
        const la = bx.halfLen + HERO_RADIUS, wa = bx.halfWidth + HERO_RADIUS;
        pushExit(bx.cx + bx.fx * along + bx.sx * -wa, bx.cz + bx.fz * along + bx.sz * -wa, false);
        pushExit(bx.cx + bx.fx * along + bx.sx * wa, bx.cz + bx.fz * along + bx.sz * wa, false);
        pushExit(bx.cx + bx.fx * -la + bx.sx * side, bx.cz + bx.fz * -la + bx.sz * side, false);
        pushExit(bx.cx + bx.fx * la + bx.sx * side, bx.cz + bx.fz * la + bx.sz * side, false);
        pushExit(bx.cx + bx.fx * -la + bx.sx * -wa, bx.cz + bx.fz * -la + bx.sz * -wa, true);
        pushExit(bx.cx + bx.fx * -la + bx.sx * wa, bx.cz + bx.fz * -la + bx.sz * wa, true);
        pushExit(bx.cx + bx.fx * la + bx.sx * -wa, bx.cz + bx.fz * la + bx.sz * -wa, true);
        pushExit(bx.cx + bx.fx * la + bx.sx * wa, bx.cz + bx.fz * la + bx.sz * wa, true);
      } else { const bo353 = bx.orig || bx; /* r353 مخارج من حواف الحائط الأصلي لا الشريحة */
        pushExit(bo353.minX - HERO_RADIUS, state.z, false);
        pushExit(bo353.maxX + HERO_RADIUS, state.z, false);
        pushExit(state.x, bo353.minZ - HERO_RADIUS, false);
        pushExit(state.x, bo353.maxZ + HERO_RADIUS, false);
        pushExit(bx.minX - HERO_RADIUS, bx.minZ - HERO_RADIUS, true);
        pushExit(bx.minX - HERO_RADIUS, bx.maxZ + HERO_RADIUS, true);
        pushExit(bx.maxX + HERO_RADIUS, bx.minZ - HERO_RADIUS, true);
        pushExit(bx.maxX + HERO_RADIUS, bx.maxZ + HERO_RADIUS, true);
      } }
    if (overlap.length > 1) { // ركن متقاطع: حافة x من صندوق وحافة z من آخر (ركن حدود المدينة: 183.65,183.65 ليست ركن أي صندوق وحده)
      const topEdges = (isX, center, out) => { out.length = 0; scratchAxisSeen.clear();
        for (const b of overlap) for (let k = 0; k < 2; k++) {
          const v = isX ? (k ? b.maxX + HERO_RADIUS : b.minX - HERO_RADIUS)
                        : (k ? b.maxZ + HERO_RADIUS : b.minZ - HERO_RADIUS);
          if (scratchAxisSeen.has(v)) continue; scratchAxisSeen.add(v);
          let at = out.length; const dv = Math.abs(v - center);
          while (at > 0 && Math.abs(out[at - 1] - center) > dv) at--;
          if (at < 4) { out.splice(at, 0, v); if (out.length > 4) out.length = 4; } }
        return out; };
      const edgeXs = topEdges(true, state.x, scratchEdgeX).slice();
      const edgeZs = topEdges(false, state.z, scratchEdgeZ);
      for (const ex of edgeXs) for (const ez of edgeZs) pushExit(ex, ez, true);
    }
    // عربية متحركة والبطل عند حافتها: مخرج جانبي قريب يغلب الركوب قدامها للأبد؛
    // خبطة في النص بلا مخرج جانبي قريب: الدفع قدامها هو الصح، لا زحلقة عبر طولها
    let sideNear = false; // خبطة نص: مخرج جانبي 1.30م لا يصنفها حافة فيخترق 0.29م
    for (let i = 0; i < exitsD.length; i++) if (Math.abs(exitsA[i]) < 0.5 && exitsD[i] < 0.75) { sideNear = true; break; }
    for (let i = 0; i < exitsD.length; i++) {
      const align = exitsD[i]>0 && len>0.12 ? ((exitsX[i]-state.x)*ix/len + (exitsZ[i]-state.z)*iz/len) : 0; // هروب يحترم اتجاه اللاعب
      const fastW = Math.min(1, Math.max(0, (Math.max(0, ...dynSp) - 2) / 4)); const score = exitsD[i] - Math.min(Math.max(0, align) * (dyn.length ? 1 : 0.5), dyn.length ? 1.5 : 4) /* r354 مكافأة محاذاة مسقوفة 0.15 كانت تهرب بالبطل عكس ضغطته أمتارًا */ + (sideNear || fastW > 0 ? Math.max(0, exitsA[i]) * (4 + 4 * fastW) : 0); // r72 تفضيل جانبي متصل لا عتبة 3 حادة // r69 خبطة سريعة: مخرج جانبي لا ركوب 29م قدام العربية // r67 خبطة نص عربية: مخرج جنب جهة اللاعب يغلب ركوب الصدام للأبد
      if (!best || score < best.score) best = { ex: exitsX[i], ez: exitsZ[i], d: exitsD[i], score, corner: exitsC[i] };
    }
    // فتحة باب على ضلع: عيّنات خشنة كانت تفوّت فجوة حرة 0.2م فيتجمد البطل؛ حواف
    // الجيران ومنتصفاتها تحدد مركز الفتحة بالضبط. مخرج ركن بعيد لا يحجب فتحة
    // قريبة، لكن بحث الباب مع مخرج موجود يُقيَّد بعدد جيران معقول (400 متداخل
    // كان 14.8ms/خطوة) — بلا أي مخرج البحث واجب مهما كان العدد.
    const nearDoor = scratchNearDoor; nearDoor.length = 0;
    if (!best || (best.corner && best.d > 1.5))
      for (const b of boxes) if (b.maxX > state.x - 1.5 && b.minX < state.x + 1.5 && b.maxZ > state.z - 1.5 && b.minZ < state.z + 1.5) nearDoor.push(b); // حواف الجيران بس: عنقود 800 صندوق كان 28ms/خطوة
    if (!best || (best.corner && best.d > 1.5 && nearDoor.length <= 48)) { if (nearDoor.length > 48) { nearDoor.sort((a,b)=>Math.hypot((a.minX+a.maxX)/2-state.x,(a.minZ+a.maxZ)/2-state.z)-Math.hypot((b.minX+b.maxX)/2-state.x,(b.minZ+b.maxZ)/2-state.z)); nearDoor.length = 48; } // r67 بحث باب محبوس بلا سقف كان 1.5ms/خطوة ويتضخم مع dt اللاج
      const edgeXs = scratchEdgeX, edgeZs = scratchEdgeZ; edgeXs.length = 0; edgeZs.length = 0;
      for (const b of nearDoor) { edgeXs.push(b.minX - HERO_RADIUS, b.maxX + HERO_RADIUS, b.minX, b.maxX);
        edgeZs.push(b.minZ - HERO_RADIUS, b.maxZ + HERO_RADIUS, b.minZ, b.maxZ); }
      // نفس مرشحي axisPts وترتيبهم (إدخال Set ثم قرب من المركز، تعادل بترتيب الإدخال)
      // بخدش مُعاد: Set يُمسح لا يُبنى، وinside تُرتب في مكانها، وسقف 90 كما هو.
      const axisPts = (lo, hi, edges, center) => { const seen = scratchAxisSeen; seen.clear();
        const vals = scratchAxisVals; vals.length = 0;
        const add = v => { if (!seen.has(v)) { seen.add(v); vals.push(v); } };
        add(lo); add(hi); add(center >= lo && center <= hi ? center : (lo + hi) / 2);
        const stepS = Math.max(0.1, (hi - lo) / 80);
        for (let v = lo; v <= hi; v += stepS) add(v);
        const inside = scratchAxisInside; inside.length = 0;
        for (const v of edges) if (v >= lo && v <= hi) inside.push(v);
        inside.sort((a, b) => a - b);
        for (const v of inside) add(v);
        for (let i = 0; i + 1 < inside.length; i++) add((inside[i] + inside[i + 1]) / 2); // مركز فجوة الباب بين حافتين
        vals.sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
        if (vals.length > 90) vals.length = 90; // سقف مرشحين: بحث باب لا يجمد فريم موبايل ضعيف
        return vals; };
      const tryDoor = (ex, ez) => { const d0 = Math.hypot(ex - state.x, ez - state.z);
        if (best && d0 - 0.15 >= best.score) return;
        if (totalDepth(nearDoor, ex, ez, 1e-4) > 1e-4 || exitDepth(colliders, boxes, ex, ez, state.x, state.z) > 1e-4) return; // جيران الباب + فحص مخرج بمكانه: لا تذبذب محبوس ولا فحص 800 صندوق
        if (!segmentOk(ex, ez)) return; // r85 بحث الباب كان يفحص نقطة المخرج بس فيعبر خلال عربية مركونة سدّة الفتحة (51 فريم بعمق 0.51م): نفس عقد القطعة بتاع pushExit
        const d = Math.hypot(ex - state.x, ez - state.z);
        const align = d > 0 && len > 0.12 ? ((ex - state.x) * ix / len + (ez - state.z) * iz / len) : 0;
        const score = d - Math.min(Math.max(0, align), 0.15); // هروب الفتحة يحترم اتجاه اللاعب زي المخارج الأساسية
        if (!best || score < best.score) best = { ex, ez, d, score }; };
      for (const bx of overlap) {
        const xs = axisPts(bx.minX, bx.maxX, edgeXs, state.x);
        for (let i = 0; i < xs.length; i++) { tryDoor(xs[i], bx.minZ - HERO_RADIUS); tryDoor(xs[i], bx.maxZ + HERO_RADIUS); }
        const zs = axisPts(bx.minZ, bx.maxZ, edgeZs, state.z);
        for (let i = 0; i < zs.length; i++) { tryDoor(bx.minX - HERO_RADIUS, zs[i]); tryDoor(bx.maxX + HERO_RADIUS, zs[i]); }
      } }
    if (best && best.d > 0) { const ux0 = (best.ex - state.x) / best.d, uz0 = (best.ez - state.z) / best.d;
      let push = 0; for (const b of overlap) if (b.dynamic) { const pv = (b.vx ?? 0) * ux0 + (b.vz ?? 0) * uz0; if (pv > push) push = pv; } // عربية ماشية بعيد لا تزق بسرعتها: مركبة السرعة باتجاه المخرج بس
      // سرعة العربية الكاملة للهروب بس لو البطل على نصفها الأمامي (في طريقها فعلًا):
      // عربية ماشية بعيد عنه أو جنبه كانت تقذفه بسرعتها 12م/ث وينزلق بعد الخروج بلا إدخال
      let dynSpeed = 0; for (let i = 0; i < dyn.length; i++) { const b = dyn[i];
        if ((state.x - (b.minX + b.maxX) / 2) * b.vx + (state.z - (b.minZ + b.maxZ) / 2) * b.vz > 0 && dynSp[i] > dynSpeed) dynSpeed = dynSp[i]; }
      let closing = 0; for (let i = 0; i < dyn.length; i++) { const b = dyn[i]; const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2; const rx = state.x - cx, rz = state.z - cz; const rl = Math.hypot(rx, rz) || 1; const cv = (rx * b.vx + rz * b.vz) / rl; /* r85 إشارة الاقتراب كانت معكوسة: عربية مبتعدة تقذف البطل بسرعتها */ if (cv > closing) closing = cv; }
      dynSpeed = Math.min(12, Math.max(dynSpeed, closing));
      let latCap = 30; for (let i = 0; i < dyn.length; i++) { const b = dyn[i]; if (dynSp[i] > 0 && Math.abs(ux0 * b.vx + uz0 * b.vz) / dynSp[i] < 0.5) latCap = Math.min(latCap, Math.min(4.0, Math.max(2.2, dynSpeed * 0.65))); } // r73 هروب جانبي بسقف 4م/ث لا 12-27، ودفع التلامس تحت يحمل البطل مع الصدام
      const esc = Math.min(latCap, Math.max((state.exhausted ? SPEEDS.tired : SPEEDS.walk) * rule.speedMul, push, dynSpeed, Math.min(dynSpeed > 0 ? 4 : (state.exhausted ? SPEEDS.tired : SPEEDS.walk) * rule.speedMul, best.d / 0.25))); /* r247 هروب ساكن كان 2.1م/ث ستة أضعاف سقف باب+حزام */ // r73 بلا مضاعف عمق: ثابت 2.1م/ث لا جري 6، وديناميكي بسرعة العربية بسقف جانبي 4
      const squeeze336 = overlap.filter(b => !b.dynamic).length >= 2; const move = squeeze336 ? Math.min(best.d, Math.max(esc * step, Math.min(Math.min(1.2, esc) * step, best.d)) /* r353 أرضية عصر 1.2 كانت تتجاوز سقف مسكة باب+حزام 3.5 مرة */) /* r343 أرضية 0.02 لكل استدعاء كانت 20م/ث عند 1000fps وتكسر سقف المسكة */ /* r342 سقف عصر0.12/خطوة فرعية كان قذف7.2م/ث في قناة0.5م */ : Math.min(best.d, SPEEDS.run * 5 * step, Math.max(esc * step, best.d * step / 0.25)) /* r343 هروب مبنى عميق كان 121م/ث: سقف 21م/ث ويهرب في ثانية بلا نقلة فريم */ /* r342 هروب مبنى: انقطاع حاد عند1.0م نقلة5.38م بفريم واحد، دلوقتي خروج متدرج ربع ثانية بلا نقلة */ /* r336 عصر حائطين كان نطة 5.35م في خطوة: سقف 1.2م/خطوة فرعية والهروب يكمل فريمات */, ux = (best.ex - state.x) / best.d, uz = (best.ez - state.z) / best.d; /* r280 هروب من جوه مبنى كان مشيًا تلقائيًا 10.35م خلال الصلب في 7.4ث بلا إدخال: عمق كبير = نقلة واحدة */
      // r73 دفع تلامس عمودي على المخرج: صدام عربية جاية في الوش يحمل البطل
      // قدامها وهو بينزاح جانبيًا بسرعة بشرية، بدل قذفه جانبيًا 12-27م/ث أو
      // اختراق مركز جسمها. مركبة السرعة على اتجاه المخرج محسوبة أصلًا في esc.
      let pushX = 0, pushZ = 0, pushSp = 0;
      for (const b of overlap) if (b.dynamic) { const vx = b.vx ?? 0, vz = b.vz ?? 0;
        const along = vx * ux + vz * uz, px = vx - along * ux, pz = vz - along * uz;
        const ps = Math.hypot(px, pz); if (ps > pushSp) { pushSp = ps; pushX = px; pushZ = pz; } }
      let nx = state.x + ux * move, nz = state.z + uz * move;
      if (pushSp > 0) { const cx2 = nx + pushX * step, cz2 = nz + pushZ * step;
        // r76 مجموع العمق كان يبدّل اختراق عربية باختراق حائط ويعدّيه: سقف لكل صندوق ثابت + عينات قطعة
        // r83 سقّاطة عصر: مقارنة بعمق بداية الفريم+0.02 كانت تعدّي 0.02 كل فريم فيعبر الحائط كله ببطء؛ الدفع لا يزوّد عمق ثابت عن موضع الهروب وحده
        let pushOk = totalDepth(boxes, cx2, cz2, 1e-4) <= totalDepth(boxes, nx, nz, 1e-4) + 0.02;
        if (pushOk) for (let si = 1; si <= 4 && pushOk; si++) { const sx = nx + (cx2 - nx) * si / 4, sz = nz + (cz2 - nz) * si / 4;
          for (const b of boxes) if (!b.dynamic && boxDepth(b, sx, sz) > boxDepth(b, nx, nz) + 1e-4) { pushOk = false; break; } }
        if (pushOk) { nx = cx2; nz = cz2; } }
      escapeDist = Math.hypot(nx - state.x, nz - state.z); escapeInstant = false; state.x = nx; state.z = nz;
      const evCap149 = Math.max(len > 0.12 ? target * Math.max(0, target > 0 ? (ux * dx + uz * dz) / target : 0) : 0.3, Math.min(SPEEDS.walk, step > 0 ? move / step : 0)); /* r354 سرعة هروب مبلغة صفر وهو يمشي 1.4م/ث فتنبيه عالق كاذب */ /* r280 سرعة هروب مخزنة بأرضية مشي كاملة كانت تزحلق البطل جنبًا بعد الخروج عكس إدخاله */ const ev = Math.min(step > 0 ? move / step : 0, evCap149); // r149 دفع جانبي/خلفي لا يبقى جريًا مخزنًا // منهك/ماسك موبايل لا يرث سرعة جري من هروب
      state.vx = ux * ev; state.vz = uz * ev; state.ax = 0; state.az = 0; } // سرعة مخزنة بسقف الجري: هروب سريع لا يبقى انزلاقًا بعد الخروج
    else { state.vx = 0; state.vz = 0; state.ax = 0; state.az = 0; }
    hit = true;
  } else {
    // محور أكبر سرعة أولًا: ركن ومرآته نفس الانزلاق // epsilon تلامس للمحورين: انزلاق على حائط أفقي/عمودي لا يحبس
    if (Math.abs(state.vx) >= Math.abs(state.vz)) {
      if (sweepAxis(state, boxes, 'x', step, curDepth)) hit = true;
      if (sweepAxis(state, boxes, 'z', step, curDepth)) hit = true;
    } else {
      if (sweepAxis(state, boxes, 'z', step, curDepth)) hit = true;
      if (sweepAxis(state, boxes, 'x', step, curDepth)) hit = true;
    }
    if (hit && target > 0 && Math.hypot(state.vx, state.vz) < 0.35 * target) { // ركن محدب/عضادة باب: قص محوري وحده تعلّق أبدي وطريق حر على سنتيمترات
      const eps = 0.01, gx = totalDepth(boxes, state.x + eps, state.z, 1e-4) - totalDepth(boxes, state.x - eps, state.z, 1e-4);
      const gz = totalDepth(boxes, state.x, state.z + eps, 1e-4) - totalDepth(boxes, state.x, state.z - eps, 1e-4);
      const gl = Math.hypot(gx, gz);
      if (gl > 1e-9) { const nx = gx / gl, nz = gz / gl, dn = dx * nx + dz * nz;
        const tx = dx - dn * nx, tz = dz - dn * nz;
        const tMag208 = Math.hypot(tx, tz); const useTx208 = tMag208 > 0.05 ? tx : -nz * 0.3 * target * (state.turnRate < 0 ? -1 : 1); const useTz208 = tMag208 > 0.05 ? tz : nx * 0.3 * target * (state.turnRate < 0 ? -1 : 1); /* r208 قطر 45° على ركن محدب: مماسية صفر فتعلّق أبدي؛ كسر تعادل مماسي */
        const corner219 = tMag208 > 0.05 || totalDepth(boxes, state.x + nx * 0.1 - nz * 0.4, state.z + nz * 0.1 + nx * 0.4, 1e-4) === 0 || totalDepth(boxes, state.x + nx * 0.1 + nz * 0.4, state.z + nz * 0.1 - nx * 0.4, 1e-4) === 0; /* r224 ركن محدب قطري بالضبط كان تعلقًا أبديًا: فحص داخل الحائط لا خارجه، وحائط مسطح طويل عمقه 0.10 الجهتين فيبقى منع الانجراف */ if (corner219 && totalDepth(boxes, state.x + useTx208 * step, state.z + useTz208 * step, 1e-4) <= 1e-4) { /* r219 دفع مستقيم في حائط مسطح كان انجرافًا جانبيًا أبديًا: مساعدة ركن لركن حقيقي بس */ const tx = useTx208, tz = useTz208;
          const dvx = tx - state.vx, dvz = tz - state.vz, dvm = Math.hypot(dvx, dvz), cap = 14 * step + Math.min(state._cornerCarry354 || 0, 14 * step); state._cornerCarry354 = Math.min(14 * step, Math.max(0, cap - Math.min(cap, dvm))); /* r356 رصيد ركن كان يتراكم 3.88 ويقفز بالسرعة 1.08 في فريم */ /* r354 مساعدة ركن كانت 4 أضعاف عند 240Hz */ /* r231 سقف الركن كان يتناسب مع dt والسرعة تتمسح كل فريم: عند 240Hz زحف 0.06م/ث وتعلق شبه أبدي، وعند 120Hz نص المسافة */ // r72 لا قفزة سرعة لحظية من مساعدة الركن
          const k = dvm > cap ? cap / dvm : 1; state.vx += dvx * k; state.vz += dvz * k;
          { const swept213 = Math.hypot(state.vx, state.vz) * step; const k213 = Math.max(0, Math.min(0.75, 1 - swept213 / Math.max(1e-6, target * step))); state.x += state.vx * step * k213; state.z += state.vz * step * k213; } /* r214 انزلاق حائط بسرعة 1.75×: sweepAxis حرّك مماسيًا والمساعدة أضافت 0.75 فوقها فخطوة قدم واحدة على 2.5م */ } } }
  }
  const speed = Math.hypot(state.vx, state.vz);
  state.moving = speed > 0.02 || (rule.canWalk && speed <= 0.35 && Math.abs(state.turnRate) > 0.2); /* r242 لف في المكان بخطوات كان moving=false */ // r75 إمالة خفيفة زحف حقيقي: مشية لا تتجمد والجسم يتحرك
  // دوران جسم لا قفز: سرعة زاوية قصوى تنقص مع السرعة (4.2راد/ث واقفًا → 2.4
  // جريًا) وتسارع زاوي محدود. كان الأسي بمعدل 10 يقفز 27.6° في فريم واحد عند
  // الانعكاس. عند سرعة منخفضة الجسم يبدأ اللف نحو الإدخال قبل بناء السرعة.
  let desiredHeading = null, turnDiff = 0;
  if (len > 0.12 && speed <= 0.35) desiredHeading = Math.atan2(ix, iz); /* r291 اللف نحو الإدخال كان مشروطًا بهدف موجب فيموت الانعكاس، وضغط في حائط لا يلف */ /* r247 زحف ركن جانبي والجسم ثابت 45 درجة ثانية كاملة */
  else if (speed > 0.35) desiredHeading = (len > 0.12 && speed < 1.2 && (ix * state.vx + iz * state.vz) < 0) ? Math.atan2(ix, iz) : Math.atan2(state.vx, state.vz); /* r324 انعكاس جري كان يمشي جانبيًا 81° نصف ثانية: الوش يمزج للإدخال المعاكس تحت 1.2م/ث */
  else if (state.moving && speed > 0.02) desiredHeading = Math.atan2(state.vx, state.vz); /* r296 لف في المكان بسرعة صفر كان atan2(0,0)=0 فيلف شمال بلا إدخال */
  if (desiredHeading !== null && rule.canWalk) {
    const diff = shortestAngle(desiredHeading - state.heading); turnDiff = diff;
    const maxRate = 2.8 * (speed <= 0.35 && len > 0.12 ? 0.25 + 0.75 * analog : 1) /* r343 لمسة عصاية خفيفة كانت تدوّر أسرع من الكاملة */ /* r302 سقف موحد متناقص: واقف 160°/ث ومشي ~134°/ث وجري ~80°/ث، بلا قفزة سقف عند 0.35م/ث */ /* r302 لف واقف 201°/ث وماشيًا 183°/ث كان التواء قدم مزروعة: 60-94° بين ضربات القدم */ /* r275 لف واقف 3.6 كان 206°/ث: بقى 3.4 بلا زيادة فريمات عدم محاذاة */ /* r270 لف واقف 275°/ث بهلواني بقى 160°/ث */ - 1.4 * Math.min(1, speed / SPEEDS.run); /* r250 لف واقف 6.5راد/ث مع طور مقصوص 2.5 خطوة/ث = 148° لكل خطوة قدم مزروعة كالتمثال؛ 2.8 ≈ 64°/خطوة */
    const desRate = Math.min(maxRate, Math.max(-maxRate, diff * 7));
    const dRate = desRate - state.turnRate, maxDRate = (speed <= 0.35 ? 36 : 22) * step; /* r302 تسارع زاوي واقف 72راد/ث² كان يوصل السقف في 0.049ث */ /* r247 تسارع زاوي واقفًا */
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
  const aFwd = aActX * sinH + aActZ * cosH, aRight = -aActX * cosH + aActZ * sinH /* r79 موجب=يمين فعلًا (اليمين -X عند heading=0) */;
  const leanTarget = rule.canWalk ? Math.min(0.24, Math.max(-0.07, 0.03 * speed + aFwd * 0.011)) : 0;
  const turnLeanTarget = rule.canWalk ? Math.min(0.3, Math.max(-0.3, aRight * 0.04)) : 0;
  state.lean += (leanTarget - state.lean) * (step / (step + 0.12));
  state.turnLean += (turnLeanTarget - state.turnLean) * (step / (step + 0.1));
  // مشية: الطور يتقدم بالمسافة المقطوعة فعليًا (لا سرعة×زمن: دفع حائط لا يولّد
  // خطوات) مقسومة على طول خطوة متصل مع السرعة. الوقوف يجمد الطور لا يصفّره
  // فلا تقفز الركبة، والإيقاع ينحسر بسلاسة لصفر.
  const dispRate = step > 0 ? Math.hypot(state.x - startX, state.z - startZ) / step : speed; if (rule.canWalk && dispRate > Math.min(0.02, 0.25 * Math.max(target, 0.001))) state.moving = true; /* r343 زحف مسكة بطيئة ودفع عربية: جسم يتحرك ورجلان متجمدتان وmoving=false */ // دفع عربية: إزاحة فعلية لا سرعة مخزنة مقصوصة
  const gaitSpeed = Math.min(Math.max(speed, dispRate), SPEEDS.run); const strideLen = strideLengthFor(gaitSpeed); // مدفوع: طول خطوة جري لا مشي
  let footfalls = 0;
  const turningInPlace = rule.canWalk && speed <= 0.35 && Math.abs(state.turnRate) > 0.2 && (target === 0 || Math.abs(turnDiff) > 0.1); /* r197 دوران قصور بعد إفلات الإدخال كان 25° بلا خطوات: تمثال يدور */
  if (state.moving || turningInPlace) { // لفّ في المكان بخطوات قدم لا دوران تمثال
    const dispPhase184 = Math.min(Math.hypot(state.x - startX, state.z - startZ), escapeInstant ? speed * step + 0.005 : Math.max(Math.max(speed, target) * step + 0.005, Math.min(escapeDist, SPEEDS.run * step))) / strideLen; /* r224 سقف طور كان ينقص إزاحة مساعدة الركن حتى 43% */
    state.strideLen224 = strideLen;
    const turnPhase184 = Math.min(2.5, Math.abs(state.turnRate) / 0.6) * step; /* r324 طور لف في المكان 4.6/ث كان فرك قدم سريع بسعة صغيرة */ /* r302 خطوة لف كل ~34° بدل 60°: قدم لا تلتف مزروعة */ state.phaseRate224 = step > 0 ? (turningInPlace ? Math.max(dispPhase184, turnPhase184) : dispPhase184) / step : 0; /* r247 phaseRate كان يكذب -64% أثناء اللف */ /* r197 سقف طور اللف يوافق سقف cadence 2.5 لا 4.01 */
    state.gaitPhase += turningInPlace ? Math.max(dispPhase184, turnPhase184) : state.moving ? dispPhase184 : turnPhase184; /* r184 لف بسرعة منخفضة كان يختار طور الإزاحة وحده فقدم مزروعة تلتف بلا خطوات؛ الأكبر من الطورين */
    while (state.gaitPhase >= 1) { state.gaitPhase -= 1; footfalls++; state.stepCount = (Number.isFinite(state.stepCount) ? state.stepCount : 0) + 1; }
  }
  state.gaitAmp = !rule.canWalk || (!state.moving && !turningInPlace) ? 0 : turningInPlace && speed <= 0.35 ? 0.45 : /* r352 واقف كان gaitAmp=0.167 من أرضية strideLen */ Math.min(1, Math.max(0, strideLen / (0.72 + 0.53 * Math.min(1, Math.max(0, (speed - SPEEDS.walk) / Math.max(0.01, SPEEDS.run - SPEEDS.walk)))))); /* r326 مقام gaitAmp كان يقفز0.72->1.25 عند عبور المشي فتهبط السعة42% لزيادة0.002م/ث */ /* r310 تأرجح رجل ثابت كان انزلاق قدم ضعفين لخمسة في الزحف */ state.stride = state.gaitPhase * strideLen; // توافق: متر منذ آخر ضربة قدم
  const cadenceTarget = Math.max(state.moving && dispRate > 0.02 ? Math.min(dispRate, SPEEDS.run) / strideLen : 0, turningInPlace ? Math.min(2.5, Math.abs(state.turnRate) / 0.6) : 0); /* r242 مشي بطيء+لف سريع كان cadence ‏0.25 بدل 2.5 فصوت خطوة كل 4ث */
  if (!state.moving && !turningInPlace) { state.phaseRate224 = 0; state.strideLen224 = strideLen; } /* r242 حقول طور قديمة بعد الوقوف كانت آخر قيم جري */
  state.cadence += (cadenceTarget - state.cadence) * (step / (step + 0.15));
  if (state.cadence < 0.01) state.cadence = 0;
  // تعب: الجري يستهلك، والاسترجاع واقفًا أسرع من ماشيًا (كانا متساويين)
  // التعب على السرعة الفعلية فوق المشي: لا جري مجاني تناظري، ولا استنزاف وانت واقف في حائط
  // جهد الجري يستهلك من أثناء التسارع (كان يرجّع تعبًا لحد تجاوز سرعة المشي)،
  // لكن دفع حائط بسرعة ~صفر لا يستنزف: العتبة سرعة فعلية لا نية جري.
  const effort = ((wantRun && target > SPEEDS.walk) || speed > SPEEDS.walk + 1e-6) ? Math.min(1, Math.max(0, (speed - SPEEDS.walk) / (SPEEDS.run - SPEEDS.walk))) : 0; /* lensFix148 لا قفزة ستامينا عند سرعة المشي */ // تسارع/فرملة جري لا يسترجعان تعبًا // جهد فوق سرعة المشي: نفس السرعة نفس الاستنزاف مهما كان الزر // متصل: جري تناظري 0.62م/ث لا يستنزف كجري كامل (عتبة 0.6 كانت قفزة)
  state.stamina = Math.min(1, Math.max(0,
    state.stamina + (effort > 0 ? -0.03 * step * effort /* r202 جري كان ينهك في 13ث/127م والسرعة تنهار 4.2 ل0.92 */
                             : ((len > 0.12 && target > 0.05 && dispRate <= Math.max(0.05, target * 0.5)) ? 0 /* r285 دفع حائط بسرعة ستراف مقصوصة كان يسترجع كمشي */ : ((wantRun || ((input?.run === true || input?.run === 'true') && len > 0.12)) && target > SPEEDS.walk && dispRate > 0.05 ? 0 : /* r264 دفع إدخال في حائط بإزاحة≤0.05 كان يسترجع كوقوف تام؛ r250 جري في حائط كان يجمّد الاسترجاع للأبد ولف منهك يسترجع كمعدل وقوف */ dispRate > SPEEDS.walk + 1e-6 ? 0 : (speed < 0.05 && !turningInPlace ? 0.045 : 0.02))) * step))); // مدفوع بعربية لا يسترجع تعبًا كأنه يتمشى
  return fillResult(out, state, speed, hit, footfalls);
}
