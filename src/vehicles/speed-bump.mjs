// Speed-bump physics — Tamer slice (reply to Seif seq874/891).
//
// The bumps were visual boxes only (index.html roadBox bucket: 0.12 m
// high, 0.9 m deep, striped yellow/black, mid-block on alternating
// blocks, inside the lanes only). Nothing sampled their height, so a
// car drove through the box flat and its wheels sank into it — Seif:
// «الفيزياء والمطبات بايظة والعربية لا تطلع عليها».
//
// This module is the matching height field plus a four-wheel pose:
// each wheel rides the bump profile, the body heaves/pitches/rolls
// from the four contact heights through a damped spring, so the car
// climbs with its weight, nose first, settles, then the rear axle
// climbs and it comes down the other side. Pure maths, no THREE, no
// allocation in the step (state object reused), unit-tested in
// tests/speed-bump.test.mjs.
//
// Placement contract (must mirror the visual boxes in index.html):
// for road index i (vertical road x = roadCenters[i]) and block j
// (between roadCenters[j] and roadCenters[j+1]) a bump exists only
// when (i + j) is even, centred at z = mid of the block. Across x it
// spans roadCenters[i] ± 5.2 m, except the median avenue
// (x = avenueX) where it is two strips, avenueX ± 3.55 m ± 1.95 m,
// so it never crosses the median or the pavement.

export const SPEED_BUMP = Object.freeze({
  heightM: 0.12, // top of the visual box
  depthM: 0.9, // box depth along z
  tyreRadiusM: 0.33, // r199: wheel envelope radius (host wheel radius)
  halfSpanM: 5.2, // normal road: bump x-extent from road centre
  avenueOffsetM: 3.55, // median avenue: strip centre offset
  avenueHalfSpanM: 1.95, // median avenue: strip half width
  edgeTaperM: 0.2, // x-edge feather so clipping a strip end rolls, not snaps
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth01 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// Height of the bump surface at world (x, z), metres above the road.
// 0 off a bump. r199: the surface IS the drawn flat-top box (full
// height across its 0.9 m depth, vertical faces). The old raised
// cosine reached full height only on the crown line, so mid-climb
// the contact point sat up to 10.6 cm BELOW the visual box top and
// the tyre visibly sank through the box (Seif: «العربية لا تطلعها
// صح»). A step surface does not mean a step climb: bumpPoseAt rides
// the round-tyre envelope over it, so each wheel arcs up the box
// corner, runs flat across the top and arcs down — exactly the
// geometry the player sees, with zero tyre/box interpenetration.
export function bumpHeightAt(x, z, roadCenters, avenueX = 0) {
  if (!Array.isArray(roadCenters) || roadCenters.length < 2) return 0;
  const halfDepth = SPEED_BUMP.depthM / 2;
  for (let i = 0; i < roadCenters.length; i++) {
    const rc = roadCenters[i];
    // x factor: 1 inside the strip, feathered at its ends, 0 outside.
    let xFactor = 0;
    if (rc === avenueX) {
      for (const side of [-1, 1]) {
        const c = rc + side * SPEED_BUMP.avenueOffsetM;
        const inside = SPEED_BUMP.avenueHalfSpanM - Math.abs(x - c);
        if (inside > 0) xFactor = Math.max(xFactor, smooth01(inside / SPEED_BUMP.edgeTaperM));
      }
    } else {
      const inside = SPEED_BUMP.halfSpanM - Math.abs(x - rc);
      if (inside > 0) xFactor = smooth01(inside / SPEED_BUMP.edgeTaperM);
    }
    if (xFactor <= 0) continue;
    for (let j = 0; j < roadCenters.length - 1; j++) {
      if ((i + j) % 2) continue; // alternating blocks, as drawn
      const mid = (roadCenters[j] + roadCenters[j + 1]) / 2;
      const dz = Math.abs(z - mid);
      if (dz >= halfDepth - 1e-9) continue; // face plane = road level
      return SPEED_BUMP.heightM * xFactor; // flat top, as drawn
    }
  }
  return 0;
}

// Target body pose from the four contact patches. heading follows the
// host convention (mesh rotation.y, forward = local -Z, so world
// forward = (-sin h, -cos h), world right = (cos h, -sin h)).
// Sign contract matches the host mesh rotation.set(pitch, heading,
// roll): front axle up = pitch > 0 (nose up), right side up =
// roll > 0. Body rises 90% of the mean contact height: the missing
// 10% is tyre/suspension compression, so the car sits ON the bump
// with weight instead of floating over it or sinking through it.
export function bumpPoseAt(x, z, heading, roadCenters, avenueX = 0, opts = {}) {
  const halfBase = opts.halfWheelbaseM ?? 1.35; // taxi: 2.70 m wheelbase
  const halfTrack = opts.halfTrackM ?? 0.80; // taxi track/2
  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  const rx = Math.cos(heading), rz = -Math.sin(heading);
  // r199 tyre envelope: a round wheel (r=0.33) does not sample the
  // surface only under its centre — it rides the highest surface point
  // touching the tyre, lift = max_d [ h(c+d) + sqrt(r^2-d^2) - r ].
  // Point sampling let the tyre sink into the visual box corner/top
  // mid-climb and started the climb late; the envelope starts lifting
  // as the tyre meets the ramp, keeps the contact patch on the box,
  // and lengthens the time each axle is up (contact >6 cm: 0.45 m ->
  // 1.28 m of travel), so the body visibly climbs instead of nodding.
  // Two-tier sampling along travel (lateral fixed, rolling): 5 coarse
  // probes detect a bump within tyre reach — the common case, most
  // vehicles most frames — and only then 33 fine probes resolve the
  // corner arc (coarse-only sampling let the tyre penetrate the box
  // corner by up to 3.1 cm between probes; fine probes cap it ~1 cm).
  const R = SPEED_BUMP.tyreRadiusM;
  const surfAt = (along, side, d) => bumpHeightAt(
    x + fx * (along + d) + rx * side, z + fz * (along + d) + rz * side,
    roadCenters, avenueX);
  const h = (along, side) => {
    let near = false;
    for (let k = -2; k <= 2 && !near; k++)
      if (surfAt(along, side, k * R / 2) > 0) near = true;
    if (!near) return 0;
    let best = 0;
    for (let k = -16; k <= 16; k++) {
      const d = k * R / 16;
      const surf = surfAt(along, side, d);
      if (surf <= 0) continue;
      const lift = surf + Math.sqrt(R * R - d * d) - R;
      if (lift > best) best = lift;
    }
    return best;
  };
  const fl = h(halfBase, -halfTrack), fr = h(halfBase, halfTrack);
  const rl = h(-halfBase, -halfTrack), rr = h(-halfBase, halfTrack);
  const front = (fl + fr) / 2, rear = (rl + rr) / 2;
  const left = (fl + rl) / 2, right = (fr + rr) / 2;
  const mean = (front + rear) / 2;
  // Grade along travel (rise/run, + uphill) from the mean contact
  // height sampled fore/aft: the host feeds it to stepVehicle, so
  // climbing the bump resists like a real slope and descending
  // gives the energy back. Peak ~0.15, far under the taxi's launch
  // capability, so a stopped car can always climb off a bump.
  const meanAt = (off) => (h(halfBase + off, -halfTrack) + h(halfBase + off, halfTrack)
    + h(-halfBase + off, -halfTrack) + h(-halfBase + off, halfTrack)) / 4;
  const grade = (meanAt(0.3) - meanAt(-0.3)) / 0.6;
  return {
    grade,
    heave: mean * 0.9,
    pitch: Math.atan2(front - rear, halfBase * 2) * 0.9,
    roll: Math.atan2(right - left, halfTrack * 2) * 0.9,
    front, rear, left, right,
    contacts: [fl, fr, rl, rr], // FL, FR, RL, RR — host wheel order
    max: Math.max(fl, fr, rl, rr),
    onBump: mean > 0.002,
  };
}

// Per-wheel suspension travel relative to the (sprung) body pose:
// how far each wheel must rise inside its arch so its contact patch
// stays on the bump surface while the body heaves/pitches/rolls by
// `state`. Without this the body alone rises ~2 cm at 30 km/h and
// the tyres visibly sink through the 12 cm box; with it each wheel
// climbs the crown in turn and the arch gap closes like a real car.
// Returns [FL, FR, RL, RR] metres, clamped to sane travel.
export function bumpWheelTravel(state, target, opts = {}) {
  const halfBase = opts.halfWheelbaseM ?? 1.35;
  const halfTrack = opts.halfTrackM ?? 0.80;
  const corner = (along, side) => state.heave
    + Math.sin(state.pitch) * along + Math.sin(state.roll) * side;
  const spots = [[halfBase, -halfTrack], [halfBase, halfTrack],
    [-halfBase, -halfTrack], [-halfBase, halfTrack]];
  return spots.map(([along, side], i) =>
    clamp((target.contacts?.[i] ?? 0) - corner(along, side), -0.03, 0.14));
}

// Damped-spring state so the body answers with weight: it lags the
// contact heights slightly, overshoots a touch coming off the crown
// and settles, instead of teleporting with the profile. Faster
// crossings therefore jolt more than crawling ones, for free.
export function createBumpState() {
  return { heave: 0, pitch: 0, roll: 0, heaveVel: 0, pitchVel: 0, rollVel: 0,
    prevTargetHeave: null, prevTargetPitch: null, prevTargetRoll: null,
    onBump: false, max: 0 };
}

export function stepBumpPose(state, target, dt) {
  const stepDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.25);
  let remaining = stepDt;
  // r181: the old spring alone (k90/c7) rose only 1.7 cm with 0.65 deg of
  // pitch at 30 km/h — the wheels climbed but the body looked flat, which
  // is exactly Seif's «العربية لا تطلع عليها». A real damper also pushes
  // with the wheel's vertical VELOCITY, so feed the target velocity into
  // the damping term (70% coupled, clamped): at 30 km/h the body now
  // heaves ~3.1 cm and pitches ~1.2 deg, crawl behaviour barely changes,
  // and it still settles in one damped bounce (~2.1 Hz, zeta ~0.41).
  // r199: trapezoid+envelope contacts are higher for longer, so
  // damping up a touch (cH 11->13, cA 10.5->12): post-bump dip at
  // 15 km/h -1.7 cm -> -1.3 cm, peak climb essentially unchanged.
  const kH = 180, cH = 13, kA = 150, cA = 12, ff = 0.7;
  const vel = (now, prev, cap) => (stepDt > 1e-6 && Number.isFinite(prev)
    ? clamp((now - prev) / stepDt, -cap, cap) * ff : 0);
  const tVelH = vel(target.heave, state.prevTargetHeave, 1.5);
  const tVelP = vel(target.pitch, state.prevTargetPitch, 1.2);
  const tVelR = vel(target.roll, state.prevTargetRoll, 1.2);
  state.prevTargetHeave = target.heave;
  state.prevTargetPitch = target.pitch;
  state.prevTargetRoll = target.roll;
  while (remaining > 1e-9) {
    const h = Math.min(0.016, remaining); remaining -= h;
    state.heaveVel += ((target.heave - state.heave) * kH + (tVelH - state.heaveVel) * cH) * h;
    state.heave += state.heaveVel * h;
    state.pitchVel += ((target.pitch - state.pitch) * kA + (tVelP - state.pitchVel) * cA) * h;
    state.pitch += state.pitchVel * h;
    state.rollVel += ((target.roll - state.roll) * kA + (tVelR - state.rollVel) * cA) * h;
    state.roll += state.rollVel * h;
  }
  // Hard caps: a corrupt target can never flip or launch the body.
  state.heave = clamp(state.heave, -0.02, 0.16);
  state.pitch = clamp(state.pitch, -0.09, 0.09);
  state.roll = clamp(state.roll, -0.09, 0.09);
  state.onBump = !!target.onBump;
  state.max = target.max ?? 0;
  return state;
}
