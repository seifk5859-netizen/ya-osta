// حركة البطل على رجليه — حسابات نقية، سرعات واقعية، بلا تخصيص في الحلقة.
export const SPEEDS = { walk: 1.4, run: 4.2, tired: 0.9 }; // م/ث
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

export function setGrip(state, grip) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (!GRIPS.includes(grip)) return { ok: false, reason: 'unknown_grip' };
  state.grip = grip;
  return { ok: true, grip };
}

export const HERO_RADIUS = 0.35;
function shortestAngle(a) {
  if (!Number.isFinite(a)) return 0;
  return Math.atan2(Math.sin(a), Math.cos(a)); // modulo آمن: لا حلقة تعلق مع heading فاسد
}
const fin = (v, d = 0) => Number.isFinite(v) ? v : d;

// input: {x,z} اتجاه مرغوب (يُطبَّع)، run: جري. dt بالثواني.
export function stepHero(state, input, dt, colliders = []) {
  if (!state || typeof state !== 'object') return { speed: 0, moving: false, stamina: 0, hit: false };
  // تعقيم حالة فاسدة (حفظ مسترجع/NaN) بدل تسميم دائم
  state.x = fin(state.x); state.z = fin(state.z);
  state.vx = fin(state.vx); state.vz = fin(state.vz);
  const spd0 = Math.hypot(state.vx, state.vz);
  if (spd0 > 6) { state.vx *= 6 / spd0; state.vz *= 6 / spd0; } // سرعة فاسدة لا تخترق حيطان
  state.heading = shortestAngle(fin(state.heading));
  state.stamina = Math.min(1, Math.max(0, fin(state.stamina, 1)));
  const step = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.1); // سقف ضد قفزات التبويب
  const ix = Math.min(1, Math.max(-1, fin(input?.x))), iz = Math.min(1, Math.max(-1, fin(input?.z)));
  const len = Math.hypot(ix, iz);
  // hysteresis إنهاك: يوصل صفر يفضل منهك لحد 25% — لا اهتزاز جري/تعب كل فريم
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
  else { const cap = SPEEDS.walk * rule.speedMul; const sp = Math.hypot(state.vx, state.vz);
    if (!rule.canRun && sp > cap && sp > 0) { state.vx *= cap / sp; state.vz *= cap / sp; } } // مسكة جديدة تقصص السرعة فورًا
  // قصور حقيقي: السرعة تقترب من الهدف بتسارع/تباطؤ محدود (م/ث²)، لا قفزة فريم واحد
  const rate = (target > 0 ? 5.5 : 7) * step;
  const dvx = dx - state.vx, dvz = dz - state.vz, dv = Math.hypot(dvx, dvz);
  if (dv <= rate) { state.vx = dx; state.vz = dz; }
  else if (dv > 0) { state.vx += dvx / dv * rate; state.vz += dvz / dv * rate; }
  // تكامل منفصل المحاور + اصطدام منزلق اختياري بنفس صيغة عوائق index.html {minX,maxX,minZ,maxZ}
  let hit = false;
  const boxes = Array.isArray(colliders) ? colliders : [];
  const valid = b => b && [b.minX, b.maxX, b.minZ, b.maxZ].every(Number.isFinite) && b.minX <= b.maxX && b.minZ <= b.maxZ;
  const inside = (b, x, z) => x > b.minX - HERO_RADIUS && x < b.maxX + HERO_RADIUS && z > b.minZ - HERO_RADIUS && z < b.maxZ + HERO_RADIUS;
  // اختراق كلي: دخول من برّه ممنوع، ومن جوه أي حركة تقلل مجموع الاختراق مسموحة
  // (صندوقان متداخلان كانا يحبسان البطل نهائيًا بقاعدة أقرب حافة لكل صندوق)
  const depth = (b, x, z) => inside(b, x, z)
    ? Math.min(x - (b.minX - HERO_RADIUS), (b.maxX + HERO_RADIUS) - x,
               z - (b.minZ - HERO_RADIUS), (b.maxZ + HERO_RADIUS) - z) : 0;
  const totalDepth = (x, z) => boxes.reduce((s, b) => s + (valid(b) ? depth(b, x, z) : 0), 0);
  const curDepth = totalDepth(state.x, state.z);
  if (curDepth > 0) { // جوه مبنى/صناديق متداخلة: دفع لأقرب مخرج خارج الكل، لا حبس ولا عبور
    let best = null;
    for (const bx of boxes) { if (!valid(bx)) continue;
      for (const [ex, ez] of [[bx.minX - HERO_RADIUS, state.z], [bx.maxX + HERO_RADIUS, state.z],
                              [state.x, bx.minZ - HERO_RADIUS], [state.x, bx.maxZ + HERO_RADIUS]]) {
        if (totalDepth(ex, ez) > 0) continue;
        const d = Math.hypot(ex - state.x, ez - state.z);
        if (!best || d < best.d) best = { ex, ez, d };
      } }
    if (best && best.d > 0) { const move = Math.min(best.d, SPEEDS.walk * step);
      state.x += (best.ex - state.x) / best.d * move;
      state.z += (best.ez - state.z) / best.d * move; }
    state.vx = 0; state.vz = 0; hit = true;
  } else {
    const blocked = (x, z) => totalDepth(x, z) > 0;
    const nx = state.x + state.vx * step;
    if (blocked(nx, state.z)) { state.vx = 0; hit = true; } else state.x = nx;
    const nz = state.z + state.vz * step;
    if (blocked(state.x, nz)) { state.vz = 0; hit = true; } else state.z = nz;
  }
  const speed = Math.hypot(state.vx, state.vz);
  // خطوة كل مسافة حقيقية (مشي 0.72م، جري 1.05م) عشان الصوت/الأنيميشن يمشي مع الرجلين
  state.stride = fin(state.stride);
  let stepped = false;
  if (speed > 0.05) {
    state.stride += speed * step;
    const strideLen = speed > SPEEDS.walk ? 1.05 : 0.72;
    if (state.stride >= strideLen) { state.stride -= strideLen; stepped = true; }
  } else state.stride = 0;
  state.moving = speed > 0.05;
  if (state.moving) {
    const desired = Math.atan2(state.vx, state.vz);
    state.heading += shortestAngle(desired - state.heading) * Math.min(1, 10 * step);
  }
  // تعب: الجري يستهلك، والوقوف/المشي يرجّع ببطء
  state.stamina = Math.min(1, Math.max(0,
    state.stamina + (wantRun && analog > 0.35 ? -0.08 * step * analog : 0.03 * step))); // تعب على قد الإدخال: تمشية تناظرية لا تنهك
  return { speed, moving: state.moving, stamina: state.stamina, hit, stepped, grip: state.grip };
}
