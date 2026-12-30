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

function shortestAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// input: {x,z} اتجاه مرغوب (يُطبَّع)، run: جري. dt بالثواني.
export function stepHero(state, input, dt) {
  const step = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.1); // سقف ضد قفزات التبويب
  const ix = Number.isFinite(input?.x) ? input.x : 0, iz = Number.isFinite(input?.z) ? input.z : 0;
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
  state.x += state.vx * step;
  state.z += state.vz * step;
  const speed = Math.hypot(state.vx, state.vz);
  state.moving = speed > 0.05;
  if (state.moving) {
    const desired = Math.atan2(state.vx, state.vz);
    state.heading += shortestAngle(desired - state.heading) * Math.min(1, 10 * step);
  }
  // تعب: الجري يستهلك، والوقوف/المشي يرجّع ببطء
  state.stamina = Math.min(1, Math.max(0,
    state.stamina + (wantRun && state.moving ? -0.08 * step : 0.03 * step)));
  return { speed, moving: state.moving, stamina: state.stamina };
}
