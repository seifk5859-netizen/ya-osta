// Drive-assist — pure helpers for slice B (car won't move / cockpit /
// truck-blocked camera). No THREE, no DOM: every rule here is unit-tested
// in Node (tests/drive-assist.test.mjs) and the host (index.html) only
// wires inputs/state to them.
//
// Why this exists (live session, seq548 + audit 2026-12-31):
//  - Manual stayed in N: clutch is a HOLD button and gear +/- are EDGE
//    buttons, so one pointer cannot hold clutch and tap gear at once
//    unless it slides perfectly. Sequential shifting fixes that: a gear
//    tap engages a brief automatic clutch pulse, then drive re-engages.
//  - Auto D with speed 0 and no explanation: handbrake latch / empty tank
//    / stalled engine / N all silently zero the throttle in the host.
//    driveBlockReason names the exact blocker for a persistent banner.
//  - Restored taxi half over the median: the save position was trusted
//    blindly. findSafeSpot relocates an overlapping restore to the
//    nearest free spot before traffic/hero spawn around it.
//  - Cockpit camera sat at car centre (0,1.25,-0.4) — inside the rear
//    mirror (0,1.32,-0.42) with the seated hero in frame. cockpitEye is
//    the driver's eye; the host hides hero + phone mount in that mode.
//  - Chase camera shortened its ray to the truck's face (or looked
//    through low bodies). requiredCameraY lifts the camera so the line
//    of sight to the taxi clears the blocker's roof, or asks for a side
//    offset when the blocker is too close to the camera to lift over.

const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, finite(v, lo)));

/** Sequential manual shift usable with ONE pointer.
 *  gear: -1 R, 0 N, 1..5. dir: +1 / -1. speed m/s signed.
 *  Returns { gear, clutchPulseS, rejected } — clutchPulseS > 0 means the
 *  host must treat the clutch as pressed for that long (drive disengaged)
 *  even though no finger is holding it, then re-engage automatically.
 *  Holding the real clutch still works and needs no pulse. */
export function sequentialShift(gear, dir, speed = 0, clutchHeld = false) {
  const g = clamp(Math.round(finite(gear, 0)), -1, 5);
  const d = dir < 0 ? -1 : 1;
  const next = clamp(g + d, -1, 5);
  if (next === g) return { gear: g, clutchPulseS: 0, rejected: 'limit' };
  if (next === -1 && Math.abs(finite(speed)) > 0.5)
    return { gear: g, clutchPulseS: 0, rejected: 'reverse-moving' };
  return { gear: next, clutchPulseS: clutchHeld ? 0 : 0.35, rejected: null };
}

/** Why is the throttle dead right now? Returns null when nothing blocks,
 *  else { blocked, text } for a persistent on-screen reason (not a toast
 *  that vanishes). Energy 0 never blocks driving — it only warns, so a
 *  restored save at 0% energy cannot trap the car silently. */
export function driveBlockReason(s = {}) {
  // Stalled is a dead state, not a pedal state: Rafa'i's r120 live play
  // (seq686) sat in gear 1 with «محرك مطفي» in the cluster and no start
  // instruction anywhere, because this banner only spoke while gas was
  // already held — the one moment the crank is already turning. Name
  // the crank before the press, persistently, until it fires.
  if (s.stalled && !s.gas) {
    if (finite(s.fuelLiters, 1) <= 0)
      return { blocked: true, text: '⛽ البنزين خلص والمحرك مطفي — انزل هات جركن من البنزينة (النقطة الحمرا على الخريطة)' };
    return { blocked: true, text: '✋ العربية مبطّلة والمحرك مطفي — دوس بنزين (▲ أو W أو زر البنزين) وهتدور بالمارش، مفيش زر تشغيل لوحده' };
  }
  if (!s.gas && !s.handbrake) return null;
  if (s.handbrake && s.gas)
    return { blocked: true, text: '🅿️ فرامل اليد شغالة — دوس زرها تاني عشان تفصلها والعربية تتحرك' };
  if (!s.gas) return null;
  if (finite(s.fuelLiters, 1) <= 0)
    return { blocked: true, text: '⛽ البنزين خلص — انزل هات جركن من البنزينة (النقطة الحمرا على الخريطة)' };
  if (s.stalled)
    return { blocked: true, text: '✋ العربية مبطّلة — دوس بنزين وهتدور بالمارش' };
  if (s.gearbox === 'manual' && s.gear === 0)
    return { blocked: true, text: '🕹️ الفتيس على المور N — دوس + عشان تجيب الأول' };
  if (s.gearbox === 'manual' && s.clutch)
    return { blocked: true, text: '🦶 الدبرياش مدوس — سيّبه عشان العربية تمشي' };
  if (s.collided) return { blocked: true, text: '🧱 العربية لازقة في حاجة — ارجع سنة أو لف الدركسيون واطلع منها' };
  if (finite(s.energy, 100) <= 0)
    return { blocked: false, text: '🍲 طاقتك صفر بس العربية هتمشي عادي — كل عند أقرب محل أكل' };
  return null;
}

/** SAT overlap of the taxi OBB (halfLen x halfWidth) against AABB
 *  colliders — same axes as the host collideOBB, as a pure predicate. */
export function obbOverlaps(x, z, heading, colliders, halfLen = 2.35, halfWidth = 0.95) {
  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  const sx = -fz, sz = fx;
  const axes = [[1, 0], [0, 1], [fx, fz], [sx, sz]];
  for (const c of colliders ?? []) {
    if (x < c.minX - 2.6 || x > c.maxX + 2.6 || z < c.minZ - 2.6 || z > c.maxZ + 2.6) continue;
    const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
    const hx = (c.maxX - c.minX) / 2, hz = (c.maxZ - c.minZ) / 2;
    const dx = x - cx, dz = z - cz;
    let separated = false;
    for (const [ax, az] of axes) {
      const rBox = hx * Math.abs(ax) + hz * Math.abs(az);
      const rCar = halfLen * Math.abs(fx * ax + fz * az) +
        halfWidth * Math.abs(sx * ax + sz * az);
      if (rBox + rCar - Math.abs(dx * ax + dz * az) <= 0.001) { separated = true; break; }
    }
    if (!separated) return true;
  }
  return false;
}

/** Is a point on a road strip? roadCenters are the street axes; a point
 *  is asphalt when it lies within roadHalf of any axis (either
 *  orientation — the union of vertical and horizontal strips). */
export function onAsphalt(x, z, roadCenters, roadHalf = 7) {
  return (roadCenters ?? []).some(c =>
    Math.abs(x - c) <= roadHalf || Math.abs(z - c) <= roadHalf);
}

/** Whole taxi OBB on asphalt: all four corners on a road strip, so a
 *  restore half on the sidewalk (centre on asphalt, flank over the
 *  kerb) does not count as a safe start. */
export function obbOnAsphalt(x, z, heading, roadCenters, roadHalf = 7,
                             halfLen = 2.35, halfWidth = 0.95) {
  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  const sx = -fz, sz = fx;
  for (const a of [-halfLen, halfLen]) for (const b of [-halfWidth, halfWidth])
    if (!onAsphalt(x + fx * a + sx * b, z + fz * a + sz * b, roadCenters, roadHalf))
      return false;
  return true;
}

/** Nearest spot where the taxi OBB overlaps nothing, searching rings
 *  outward (lateral first at each radius: escaping a median sideways
 *  into a lane beats teleporting along it). Returns {x,z,moved} — the
 *  original spot with moved:false when it was already safe.
 *
 *  opts.roadCenters (+ roadHalf): the start must also be ON asphalt —
 *  a free sidewalk/alley/forecourt restore relocates to the nearest
 *  free asphalt instead of starting the shift off-road. Without it the
 *  old free-spot-only behaviour is kept.
 *  opts.fallback {x,z,heading}: last resort when every ring candidate
 *  is blocked/off-asphalt (deep inside a building block, the old
 *  13 m/8-direction search returned the overlapping spot itself with
 *  moved:false and no announcement — 25 of 18910 swept restores in the
 *  real city). The fallback is used only when it is itself free (and
 *  on asphalt when roadCenters are given); its heading is returned so
 *  the caller can adopt it. Only when even the fallback is blocked
 *  does this return the original spot unmoved. */
export function findSafeSpot(x, z, heading, colliders, bounds = null, opts = {}) {
  const centers = Array.isArray(opts.roadCenters) && opts.roadCenters.length
    ? opts.roadCenters : null;
  const roadHalf = finite(opts.roadHalf, 7);
  const acceptable = (cx, cz, h = heading) =>
    !(bounds && (cx < bounds.minX || cx > bounds.maxX ||
                 cz < bounds.minZ || cz > bounds.maxZ)) &&
    !obbOverlaps(cx, cz, h, colliders) &&
    (!centers || obbOnAsphalt(cx, cz, h, centers, roadHalf));
  if (acceptable(x, z)) return { x, z, moved: false };
  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  const sx = -fz, sz = fx; // car-local side axis
  const dirs = [[sx, sz], [-sx, -sz], [fx, fz], [-fx, -fz],
    [sx + fx, sz + fz], [-sx + fx, -sz + fz], [sx - fx, sz - fz], [-sx - fx, -sz - fz]];
  const search = (radii, dirList) => {
    for (const r of radii) for (const [dx, dz] of dirList) {
      const len = Math.hypot(dx, dz) || 1;
      const cx = x + (dx / len) * r, cz = z + (dz / len) * r;
      if (acceptable(cx, cz)) return { x: cx, z: cz, moved: true };
    }
    return null;
  };
  const near = search([0.8, 1.6, 2.4, 3.4, 4.6, 6, 8, 10.5, 13], dirs);
  if (near) return near;
  // Wider, finer sweep: a block interior is ~23 m from the nearest
  // asphalt edge, past the old 13 m cap.
  const dirs16 = [];
  for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8, ca = Math.cos(a), sa = Math.sin(a);
    dirs16.push([sx * ca + fx * sa, sz * ca + fz * sa]);
  }
  const far = search([16, 20, 25, 30, 38, 46, 55, 65], dirs16);
  if (far) return far;
  const fb = opts.fallback;
  if (fb && Number.isFinite(fb.x) && Number.isFinite(fb.z)) {
    const fh = Number.isFinite(fb.heading) ? fb.heading : heading;
    if (acceptable(fb.x, fb.z, fh))
      return { x: fb.x, z: fb.z, heading: fh, moved: true, fallback: true };
  }
  return { x, z, moved: false };
}

/** Driver-eye offset from the taxi centre for the cockpit camera.
 *  Local eye (-0.38, 1.22, 0.02): left seat, above/behind the steering
 *  wheel (-0.38, 0.92, -0.48) so the wheel rim stays in the lower frame,
 *  mirror (0, 1.32, -0.42) pushed ~40° off-axis instead of dead centre. */
export function cockpitEye(heading) {
  const c = Math.cos(heading), s = Math.sin(heading);
  // local +x (right) -> (c, -s); local +z (rear) -> (s, c)
  return { dx: -0.38 * c - 0.16 * s, dz: 0.38 * s - 0.16 * c, y: 1.17 }; // عين أقدّم/أوطى: سقف وقائم أقل حجبًا
}

/** Camera height so the sight line camera->taxi clears a blocker.
 *  hitT: distance from taxi centre to the blocker along the camera ray;
 *  back: full camera distance; top: blocker roof height; targetY: height
 *  looked at on the taxi. Returns { y, side } — side:true when lifting
 *  alone would need an absurd height (blocker right at the camera), so
 *  the host should offset sideways instead of shortening into its face. */
export function requiredCameraY({ camY, targetY = 1.0, hitT, back, top,
                                  clearance = 0.25, maxY = 8 } = {}) {
  const y0 = finite(camY, 3), t = finite(hitT, NaN), b = finite(back, NaN);
  const roof = finite(top, NaN);
  if (!Number.isFinite(t) || !Number.isFinite(b) || b <= 0 ||
      !Number.isFinite(roof) || t <= 0 || t >= b) return { y: y0, side: false };
  const f = t / b; // fraction taxi -> camera where the blocker sits
  const sightY = targetY + (y0 - targetY) * f;
  if (sightY >= roof + clearance) return { y: y0, side: false };
  // Solve targetY + (y - targetY) * f = roof + clearance for y.
  const needed = targetY + (roof + clearance - targetY) / Math.max(f, 0.05);
  if (needed > maxY) return { y: Math.min(maxY, Math.max(y0, roof + 0.9)), side: true };
  return { y: Math.max(y0, needed), side: false };
}
