// حركة البطل على رجليه — حسابات نقية، سرعات واقعية، بلا تخصيص في الحلقة.
export const SPEEDS = Object.freeze({ walk: 1.4, run: 4.2, tired: 0.9 }); // م/ث — مجمدة: عبث خارجي لا يغير كل النسخ
export const GRIPS = ['none', 'phone', 'steering', 'gear', 'bag', 'tray'];

export function createHeroState() {
  return { x: 0, z: 0, vx: 0, vz: 0, heading: 0, stamina: 1, exhausted: false, grip: 'none', moving: false, stride: 0 };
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
  if (!GRIPS.includes(grip)) return { ok: false, reason: 'unknown_grip' };
  state.grip = grip;
  if (!GRIP_RULES[grip].canWalk) { state.vx = 0; state.vz = 0; state.moving = false; state.stride = 0; } // قاعد: لا سرعة/حركة شبحية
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
        for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const k = cx + ',' + cz; let arr = cells.get(k); if (!arr) cells.set(k, arr = []); arr.push(slice); } }
      continue; }
    const x0 = Math.floor((box.minX - HERO_RADIUS) / CELL), x1 = Math.floor((box.maxX + HERO_RADIUS) / CELL);
    const z0 = Math.floor((box.minZ - HERO_RADIUS) / CELL), z1 = Math.floor((box.maxZ + HERO_RADIUS) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const k = cx + ',' + cz;
      let arr = cells.get(k); if (!arr) cells.set(k, arr = []);
      arr.push(box);
    }
  }
  return { len: colliders.length, cells, big };
}
function nearbyBoxes(colliders, x, z) {
  if (!Array.isArray(colliders) || colliders.length === 0) return [];
  let idx = indexCache.get(colliders);
  if (!idx || idx.len !== colliders.length) { idx = buildIndex(colliders); indexCache.set(colliders, idx); }
  // 3×3 خلايا: مخرج الدفع قد يعبر حد خلية لصندوق تاني، فلازم يتشاف قبل اختياره
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), seen = new Set(), out = [...idx.big];
  for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) {
    const arr = idx.cells.get(i + ',' + j); if (!arr) continue;
    for (const b of arr) if (!seen.has(b)) { seen.add(b); out.push(b); }
  }
  return out;
}

// input: {x,z} اتجاه مرغوب (يُطبَّع)، run: جري. dt بالثواني.
// فريم بطيء (0.3ث) كان يتقص عند 0.1 فيمشي البطل slow-motion بينما العروض
// بزمنها الحقيقي. دلوقتي dt يتقسم خطوات ≤1/30 لحد سقف كلي 0.5ث (قفزة تبويب
// أطول من كده لا تنقله)، فخطوة كبيرة تساوي تقسيمها بلا اختراق حيطان.
export function stepHero(state, input, dt, colliders = [], dynamicColliders = []) {
  const total = dt === Infinity ? 0.5 : Number.isFinite(dt) ? Math.min(0.5, Math.max(0, dt)) : 0; // Infinity سقف 0.5 لا تجميد
  if (total <= 1 / 30) { const r = stepHeroOnce(state, input, total, colliders, dynamicColliders); // أي dt أكبر من خطوة يتقسم: لا قفزة اصطدام عند حد 0.1
    return { ...r, steps: r.stepped ? 1 : 0 }; }
  let r = null, steps = 0, hit = false, left = total;
  while (left > 1e-9) { const chunk = Math.min(1 / 30, left); left -= chunk;
    r = stepHeroOnce(state, input, chunk, colliders, dynamicColliders);
    if (r.stepped) steps++; if (r.hit) hit = true; }
  return { ...r, hit, stepped: steps > 0, steps };
}
function stepHeroOnce(state, input, dt, colliders = [], dynamicColliders = []) { // ديناميكي صغير brute-force: لا إعادة بناء فهرس كل فريم
  if (!state || typeof state !== 'object') return { speed: 0, moving: false, stamina: 0, hit: false };
  // تعقيم حالة فاسدة (حفظ مسترجع/NaN) بدل تسميم دائم
  state.x = Math.min(1e5, Math.max(-1e5, fin(state.x))); state.z = Math.min(1e5, Math.max(-1e5, fin(state.z))); // إحداثي ضخم فاسد كان بيعلّق حلقة الخلايا للأبد (cx+1===cx)
  state.vx = fin(state.vx); state.vz = fin(state.vz);
  const spd0 = Math.hypot(state.vx, state.vz);
  if (spd0 > SPEEDS.run) { state.vx *= SPEEDS.run / spd0; state.vz *= SPEEDS.run / spd0; } // سرعة فاسدة لا تخترق حيطان
  state.heading = shortestAngle(fin(state.heading));
  state.stamina = Math.min(1, Math.max(0, fin(state.stamina, 1)));
  const step = dt === Infinity ? 0.1 : Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.1); // Infinity كأي قفزة ضخمة: سقف لا تجميد
  if (step === 0) { state.moving = false; if (!GRIPS.includes(state.grip)) state.grip = 'none'; if (!GRIP_RULES[state.grip].canWalk) { state.vx = 0; state.vz = 0; } return { speed: 0, moving: false, stamina: state.stamina, hit: false, stepped: false, grip: state.grip }; } // dt=0: لا كتابة سرعة شبحية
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
  const wantRun = !!input?.run && rule.canRun && !state.exhausted && state.stamina > 0.05;
  const analog = len <= 0.12 ? 0 : Math.min(1, (len - 0.12) / 0.88); // تناسبي مع deadzone
  const base = (wantRun ? SPEEDS.run : (state.exhausted ? SPEEDS.tired : SPEEDS.walk)) * rule.speedMul;
  const target = analog * base < 0.06 ? 0 : analog * base; // لا زحف صامت
  const dx = len > 0.12 ? (ix / len) * target : 0;
  const dz = len > 0.12 ? (iz / len) * target : 0;
  if (!rule.canWalk) { state.vx = 0; state.vz = 0; } // قاعد دركسيون/فتيس: صفر انزلاق
  // تبديل مسكة أثناء الجري: الهدف الأبطأ يشدّ بالقصور تحت، لا قصّ لحظي 4.2→1.0 في فريم
  // قصور حقيقي: السرعة تقترب من الهدف بتسارع/تباطؤ محدود (م/ث²)، لا قفزة فريم واحد
  const rate = (target > 0 ? 5.5 : 7) * step;
  const dvx = dx - state.vx, dvz = dz - state.vz, dv = Math.hypot(dvx, dvz);
  if (dv <= rate) { state.vx = dx; state.vz = dz; }
  else if (dv > 0) { state.vx += dvx / dv * rate; state.vz += dvz / dv * rate; }
  // تكامل منفصل المحاور + اصطدام منزلق اختياري بنفس صيغة عوائق index.html {minX,maxX,minZ,maxZ}
  let hit = false;
  const boxes = nearbyBoxes(colliders, state.x, state.z);
  if (Array.isArray(dynamicColliders)) for (const b of dynamicColliders) // عربيات/ناس متحركة بلا كسر عقد الفهرس الثابت
    if (b && [b.minX, b.maxX, b.minZ, b.maxZ].every(v => Number.isFinite(v) && Math.abs(v) <= 1e6))
      boxes.push({ dynamic: true, minX: Math.min(b.minX, b.maxX), maxX: Math.max(b.minX, b.maxX),
                   minZ: Math.min(b.minZ, b.maxZ), maxZ: Math.max(b.minZ, b.maxZ),
                   vx: Number.isFinite(b.vx) ? Math.min(30, Math.max(-30, b.vx)) : 0, // سرعة العربية/المشاة: البطل يتزق بيها لا يخترقها
                   vz: Number.isFinite(b.vz) ? Math.min(30, Math.max(-30, b.vz)) : 0 });
  // دائرة نصف قطرها HERO_RADIUS ضد صندوق: الركن دائري لا مربع موسّع،
  // فلا حائط غير مرئي عند الأركان. العمق = مقدار الاختراق الحقيقي.
  const depth = (b, x, z) => { if (x < b.minX - HERO_RADIUS || x > b.maxX + HERO_RADIUS || z < b.minZ - HERO_RADIUS || z > b.maxZ + HERO_RADIUS) return 0;
    const cx = Math.min(b.maxX, Math.max(b.minX, x));
    const cz = Math.min(b.maxZ, Math.max(b.minZ, z));
    const d = Math.hypot(x - cx, z - cz);
    if (d > 0) return Math.max(0, HERO_RADIUS - d);
    return HERO_RADIUS + Math.min(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z); // المركز جوه
  };
  const totalDepth = (x, z, list = boxes) => { let s=0; for (const b of list) s+=depth(b,x,z); return s; }; // عمق صغير يُحسب: قصّ التلامس لا يعدي الحد بـepsilon
  const exitDepth = (x, z) => totalDepth(x, z, nearbyBoxes(colliders, x, z).concat(boxes.filter(b => b.dynamic))); // فحص المخرج بصناديق مكانه لا مكان البطل: لا مخرج حر كذبًا // epsilon: مخرج على R بالضبط لا يُرفض بشعرة فاصلة
  const curDepth = totalDepth(state.x, state.z);
  if (curDepth > 1e-4 && !rule.canWalk) {
    // قاعد دركسيون/فتيس جوه صندوق (العربية نفسها): لا دفع ولا انزلاق شبحي
    state.vx = 0; state.vz = 0; hit = true;
  } else if (curDepth > 1e-4) { // جوه مبنى/صناديق متداخلة: دفع لأقرب مخرج خارج الكل، لا حبس ولا عبور
    let best = null;
    const overlap = boxes.filter(b => depth(b, state.x, state.z) > 1e-4)
      .sort((a,b) => depth(b,state.x,state.z) - depth(a,state.x,state.z)).slice(0, 12); // أقرب 12 بس: 200 متداخل كان 21ms/خطوة تربيعيًا
    const dyn = overlap.filter(b => b.dynamic && Math.hypot(b.vx ?? 0, b.vz ?? 0) > 0.5);
    const exits = [];
    for (const bx of overlap) {
      for (const [ex, ez] of [[bx.minX - HERO_RADIUS, state.z], [bx.maxX + HERO_RADIUS, state.z],
                              [state.x, bx.minZ - HERO_RADIUS], [state.x, bx.maxZ + HERO_RADIUS]]) {
        if (exitDepth(ex, ez) > 1e-4) continue;
        const d = Math.hypot(ex - state.x, ez - state.z);
        const velAlign = dyn.length && d > 0 ? Math.max(...dyn.map(b => { const sp = Math.hypot(b.vx, b.vz); return ((ex-state.x)/d)*(b.vx/sp) + ((ez-state.z)/d)*(b.vz/sp); })) : 0;
        exits.push({ ex, ez, d, velAlign });
      } }
    // عربية متحركة والبطل عند حافتها: مخرج جانبي قريب يغلب الركوب قدامها للأبد؛
    // خبطة في النص بلا مخرج جانبي قريب: الدفع قدامها هو الصح، لا زحلقة عبر طولها
    const sideNear = exits.some(e => Math.abs(e.velAlign) < 0.5 && e.d < 1.3);
    for (const e of exits) {
      const align = e.d>0 && len>0.12 ? ((e.ex-state.x)*ix/len + (e.ez-state.z)*iz/len) : 0; // هروب يحترم اتجاه اللاعب
      const score = e.d - Math.min(Math.max(0, align), 2) * 0.5 + (sideNear ? Math.max(0, e.velAlign) * 4 : 0);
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
        for (const [ex, ez] of pts) { if (totalDepth(ex, ez, nearDoor) > 1e-4 || exitDepth(ex, ez) > 1e-4) continue; // فحص nearDoor وحده: صلاحية المرشح تتغير مع حركة البطل فيتذبذب محبوسًا 20ث؛ exitDepth يثبّت المخرج
          const d = Math.hypot(ex - state.x, ez - state.z);
          const align = d > 0 && len > 0.12 ? ((ex - state.x) * ix / len + (ez - state.z) * iz / len) : 0;
          const score = d - Math.min(Math.max(0, align), 2) * 0.5; // هروب الفتحة يحترم اتجاه اللاعب زي المخارج الأساسية
          if (!best || score < best.score) best = { ex, ez, d, score }; }
      } }
    if (!best) { // مخارج المحاور مقفولة بصناديق جارة: جرّب أركان الصندوق قطريًا قبل التجميد
      for (const bx of overlap) for (const [ex, ez] of [[bx.minX - HERO_RADIUS, bx.minZ - HERO_RADIUS], [bx.minX - HERO_RADIUS, bx.maxZ + HERO_RADIUS], [bx.maxX + HERO_RADIUS, bx.minZ - HERO_RADIUS], [bx.maxX + HERO_RADIUS, bx.maxZ + HERO_RADIUS]]) {
        if (exitDepth(ex, ez) > 1e-4) continue;
        const d = Math.hypot(ex - state.x, ez - state.z);
        if (!best || d < best.d) best = { ex, ez, d, score: d };
      } }
    if (best && best.d > 0) { const ux0 = (best.ex - state.x) / best.d, uz0 = (best.ez - state.z) / best.d; const push = Math.max(0, ...overlap.filter(b => b.dynamic).map(b => Math.max(0, (b.vx ?? 0) * ux0 + (b.vz ?? 0) * uz0))); // عربية ماشية بعيد لا تزق بسرعتها: مركبة السرعة باتجاه المخرج بس
      // سرعة العربية الكاملة للهروب بس لو البطل على نصفها الأمامي (في طريقها فعلًا):
      // عربية ماشية بعيد عنه أو جنبه كانت تقذفه بسرعتها 12م/ث وينزلق بعد الخروج بلا إدخال
      const dynSpeed = Math.min(12, Math.max(0, ...dyn.filter(b => (state.x - (b.minX + b.maxX) / 2) * b.vx + (state.z - (b.minZ + b.maxZ) / 2) * b.vz > 0).map(b => Math.hypot(b.vx, b.vz))));
      const esc = Math.min(30, Math.max((state.exhausted ? SPEEDS.tired : SPEEDS.walk) * rule.speedMul, push, dynSpeed * Math.max(1, best.d / HERO_RADIUS))); // مسافة الخروج الجانبي أكبر من نصف القطر: هروب بسرعة العربية بس يخلي مقدمتها تعدي المركز (اختراق 0.58م مثبت)؛ التناسب مع المسافة يقفله
      const move = Math.min(best.d, esc * step), ux = (best.ex - state.x) / best.d, uz = (best.ez - state.z) / best.d;
      state.x += ux * move; state.z += uz * move;
      const ev = Math.min(step > 0 ? move / step : 0, SPEEDS.run); state.vx = ux * ev; state.vz = uz * ev; } // سرعة مخزنة بسقف الجري: هروب سريع لا يبقى انزلاقًا بعد الخروج
    else { state.vx = 0; state.vz = 0; }
    hit = true;
  } else {
    const blocked = (x, z, eps = 0) => totalDepth(x, z) > eps;
    // قصّ عند نقطة التلامس (بحث ثنائي على المحور): لا سرعة صفر قبل اللمس ولا فجوة زحف
    const sweep = (axis, eps = 0) => { const v = axis === 'x' ? state.vx : state.vz; if (!v) return;
      const from = axis === 'x' ? state.x : state.z, to = from + v * step;
      const at = t => axis === 'x' ? blocked(t, state.z, eps) : blocked(state.x, t, eps);
      if (!at(to)) { if (axis === 'x') state.x = to; else state.z = to; return; }
      let lo = from, hi = to; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (at(mid)) hi = mid; else lo = mid; }
      if (axis === 'x') { state.x = lo; state.vx = 0; } else { state.z = lo; state.vz = 0; } hit = true; };
    sweep('x', curDepth); sweep('z', curDepth); // epsilon تلامس للمحورين: انزلاق على حائط أفقي/عمودي لا يحبس (كان x بلا eps فيلزق)
  }
  const speed = step === 0 ? 0 : Math.hypot(state.vx, state.vz); if (step===0){state.moving=false; return {speed:0,moving:false,stamina:state.stamina,hit,stepped:false,grip:state.grip};}
  // خطوة كل مسافة حقيقية (مشي 0.72م، جري 1.05م) عشان الصوت/الأنيميشن يمشي مع الرجلين
  const rawStride = fin(state.stride); state.stride = rawStride > 1.05 ? 0 : Math.max(0, rawStride); // فاسد كبير يتصفر، وخطوة جري 1.05 تبلغ // حفظ فاسد لا يولّد خطوات للأبد
  let stepped = false;
  if (speed > 0.05) {
    state.stride += speed * step;
    const strideLen = speed > SPEEDS.walk ? 1.05 : 0.72;
    if (state.stride >= strideLen) { state.stride -= strideLen; stepped = true; }
  } else state.stride = 0;
  state.moving = speed > 0.05;
  if (state.moving) {
    const desired = Math.atan2(state.vx, state.vz);
    state.heading += shortestAngle(desired - state.heading) * (1 - Math.exp(-10 * step)); // أسي: نفس الدوران على أي معدل فريمات
  }
  // تعب: الجري يستهلك، والوقوف/المشي يرجّع ببطء
  // التعب على السرعة الفعلية فوق المشي: لا جري مجاني تناظري، ولا استنزاف وانت واقف في حائط
  const running = wantRun && speed > SPEEDS.walk * rule.speedMul + 0.05; // تعب على سرعة فوق المشي فعلًا: هروب/حائط لا يستنزف
  state.stamina = Math.min(1, Math.max(0,
    state.stamina + (running ? -0.055 * step * (0.5 + 0.5 * Math.min(1, speed / SPEEDS.run)) : 0.045 * step))); // تسارع للجري لا يرجّع تعب
  return { speed, moving: state.moving, stamina: state.stamina, hit, stepped, grip: state.grip };
}
