// حركة البطل على رجليه — حسابات نقية، سرعات واقعية، بلا تخصيص في الحلقة.
export const SPEEDS = { walk: 1.4, run: 4.2, tired: 0.9 }; // م/ث
export const GRIPS = ['none', 'phone', 'steering', 'gear', 'bag', 'tray'];

export function createHeroState() {
  return { x: 0, z: 0, vx: 0, vz: 0, heading: 0, stamina: 1, grip: 'none', moving: false };
}

export function setGrip(state, grip) {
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
  state.heading = shortestAngle(fin(state.heading));
  state.stamina = Math.min(1, Math.max(0, fin(state.stamina, 1)));
  const step = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.1); // سقف ضد قفزات التبويب
  const ix = Math.min(1, Math.max(-1, fin(input?.x))), iz = Math.min(1, Math.max(-1, fin(input?.z)));
  const len = Math.hypot(ix, iz);
  const wantRun = !!input?.run && state.stamina > 0.05;
  const target = len > 0.01
    ? (wantRun ? SPEEDS.run : (state.stamina <= 0.05 ? SPEEDS.tired : SPEEDS.walk))
    : 0;
  const dx = len > 0.01 ? (ix / len) * target : 0;
  const dz = len > 0.01 ? (iz / len) * target : 0;
  const accel = target > 0 ? 6 : 10; // م/ث²
  const blend = Math.min(1, accel * step / Math.max(target, 1));
  state.vx += (dx - state.vx) * blend;
  state.vz += (dz - state.vz) * blend;
  // تكامل منفصل المحاور + اصطدام منزلق اختياري بنفس صيغة عوائق index.html {minX,maxX,minZ,maxZ}
  let hit = false;
  const boxes = Array.isArray(colliders) ? colliders : [];
  const blocked = (x, z) => boxes.some(b => b && x > b.minX - HERO_RADIUS && x < b.maxX + HERO_RADIUS
                                          && z > b.minZ - HERO_RADIUS && z < b.maxZ + HERO_RADIUS);
  const nx = state.x + state.vx * step;
  if (blocked(nx, state.z)) { state.vx = 0; hit = true; } else state.x = nx;
  const nz = state.z + state.vz * step;
  if (blocked(state.x, nz)) { state.vz = 0; hit = true; } else state.z = nz;
  const speed = Math.hypot(state.vx, state.vz);
  state.moving = speed > 0.05;
  if (state.moving) {
    const desired = Math.atan2(state.vx, state.vz);
    state.heading += shortestAngle(desired - state.heading) * Math.min(1, 10 * step);
  }
  // تعب: الجري يستهلك، والوقوف/المشي يرجّع ببطء
  state.stamina = Math.min(1, Math.max(0,
    state.stamina + (wantRun && state.moving ? -0.08 * step : 0.03 * step)));
  return { speed, moving: state.moving, stamina: state.stamina, hit };
}
