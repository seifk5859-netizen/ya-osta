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
// r240: Tamara's city bumps (city.mjs planSpeedBumps, seq1164) are
// visual only — she declared no physics — so cars drove flat through
// the cross-road bumps at z=60 and the avenue bump at z=-150, while
// z=-90/30/150 stack her two-step boxes (.07 base depth 1.0, .14 top
// depth .45, spans x [-6.4,-1.4]&[1.4,6.4]) over the older index
// boxes (.12). The height field below is the MAX of both systems,
// never the sum: a wheel rides the highest visible surface. The
// visual stacking itself is Tamara's to clean up; if either layer is
// removed visually its rects here must go in the same change, or a
// ghost bump remains. tests/speed-bump.test.mjs pins these rects to
// planSpeedBumps() so drift fails a test instead of going silent.
// The .07/.45 step split is hardcoded in city.mjs rendering
// (pushTrim at y .035/.105), not in planSpeedBumps output.
//
// r250: Tamara's drainage ironwork (city.mjs planDrainage, bk/bl
// seq1192: manhole covers 1.0/.95 m at off +-1.75, drain grates
// 1.6x0.7 m at |off| 6.35, both drawn 0.02 m proud of the asphalt
// on the avenue x=0 and cross road z=60) had no crossing physics:
// a wheel drove flat through the drawn 2 cm iron. Touha seq1193
// asked who owns wheel crossing over the covers; this slice does.
// The drainage rects are a SEPARATE list from bumpRects on purpose:
// traffic slowing (traffic.mjs) and the fast-crossing penalty read
// bumpRects/onBump/max, and a 2 cm cover must neither brake the
// traffic nor charge comfort/damage (it is inside tyre squash).
// Only the pose (heave/pitch/roll/wheel travel/grade) rides the
// combined surface, max not sum. No clunk sound yet: the sfx slice
// is Touha's, declared open in the group.
//
// r252: Touha seq1215 asked for the crossing event contract (name,
// speed, wheel side, cover/grate kind) plus a lane-change test
// showing front-then-rear timing. bumpPoseAt now also returns
// drainContacts/drainKinds per wheel, and stepDrainageCrossing is
// the pure edge detector the host feeds for the PLAYER only; it
// emits enter/exit events and touches no penalty/traffic/speed
// state, so the iron stays sound-only. The host dispatches them as
// window CustomEvent 'yaosta:drainage-crossing' for Touha's sfx /
// Mokhtar's wiring; audibility vs speed is the sfx slice's call.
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
// One rect per visible box: [x0,x1,z0,z1,height,featherAxis].
// featherAxis is the SPAN axis ('x' legacy/avenue, 'z' cross road):
// the .2 m feather lives inside the span ends only, never on the
// travel faces, so the tyre envelope still climbs the drawn face
// with zero interpenetration (r199 invariant).
export function bumpRects(roadCenters, avenueX = 0) {
  const rects = [];
  if (Array.isArray(roadCenters) && roadCenters.length >= 2) {
    const halfDepth = SPEED_BUMP.depthM / 2;
    for (let i = 0; i < roadCenters.length; i++) {
      const rc = roadCenters[i];
      const strips = rc === avenueX
        ? [[rc - SPEED_BUMP.avenueOffsetM, SPEED_BUMP.avenueHalfSpanM],
           [rc + SPEED_BUMP.avenueOffsetM, SPEED_BUMP.avenueHalfSpanM]]
        : [[rc, SPEED_BUMP.halfSpanM]];
      for (let j = 0; j < roadCenters.length - 1; j++) {
        if ((i + j) % 2) continue;
        const mid = (roadCenters[j] + roadCenters[j + 1]) / 2;
        for (const [c, half] of strips)
          rects.push([c - half, c + half, mid - halfDepth, mid + halfDepth,
            SPEED_BUMP.heightM, 'x']);
      }
    }
  }
  // r240 city bumps (see header): avenue two strips, cross road one
  // span; base .07 over depth 1.0, top .14 over depth .45.
  for (const along of [-150, -90, 30, 150])
    for (const [a, b] of [[-6.4, -1.4], [1.4, 6.4]]) {
      rects.push([a, b, along - 0.5, along + 0.5, 0.07, 'x']);
      rects.push([a, b, along - 0.225, along + 0.225, 0.14, 'x']);
    }
  for (const along of [-150, -90, -30, 30, 90, 150]) {
    rects.push([along - 0.5, along + 0.5, 53.6, 66.4, 0.07, 'z']);
    rects.push([along - 0.225, along + 0.225, 53.6, 66.4, 0.14, 'z']);
  }
  return rects;
}

// r250 drainage ironwork rects, mirroring planDrainage() exactly
// (tests pin every centre). Feather axis is across the road, so
// clipping a cover's side edge rolls while the travel faces are
// climbed by the tyre envelope like the drawn step. Cached: the
// plan is static, and pose calls run per vehicle per frame.
let drainageCache = null;
export function drainageRects() {
  if (drainageCache) return drainageCache;
  const rects = [];
  for (const av of [{ axis: 'v', road: 0 }, { axis: 'h', road: 60 }]) {
    const v = av.axis === 'v';
    [-165, -135, -105, -75, -45, -15, 15, 45, 75, 105, 135, 165]
      .forEach((along, i) => {
        const off = (i % 2 === 0 ? -1.75 : 1.75) * (v ? 1 : -1);
        const size = i % 2 === 0 ? 1.0 : 0.95, half = size / 2;
        const cx = v ? av.road + off : along, cz = v ? along : av.road + off;
        rects.push([cx - half, cx + half, cz - half, cz + half, 0.02, v ? 'x' : 'z', 'cover']); // r252 kind
      });
    for (const along of [-138.75, -78.75, -18.75, 41.25, 101.25, 161.25])
      for (const side of [-1, 1]) {
        const off = side * 6.35;
        if (v) rects.push([off - 0.35, off + 0.35, along - 0.8, along + 0.8, 0.02, 'x', 'grate']); // r252 kind
        else rects.push([along - 0.8, along + 0.8, av.road + off - 0.35, av.road + off + 0.35, 0.02, 'z', 'grate']); // r252 kind
      }
  }
  drainageCache = rects;
  return rects;
}

function heightAtRects(x, z, rects) {
  let best = 0;
  for (const [x0, x1, z0, z1, hgt, axis] of rects) {
    if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
    const inside = axis === 'x' ? Math.min(x - x0, x1 - x)
      : Math.min(z - z0, z1 - z);
    best = Math.max(best, hgt * smooth01(inside / SPEED_BUMP.edgeTaperM));
  }
  return best;
}

// Bump-only height (traffic slowing + penalty semantics).
export function bumpHeightAt(x, z, roadCenters, avenueX = 0) {
  return heightAtRects(x, z, bumpRects(roadCenters, avenueX));
}

// r250 combined drivable surface: bumps + drainage iron, max not sum.
export function surfaceHeightAt(x, z, roadCenters, avenueX = 0) {
  return Math.max(bumpHeightAt(x, z, roadCenters, avenueX),
    heightAtRects(x, z, drainageRects()));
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
  // r217 analytic tyre envelope. The old 33-probe sampling missed
  // the exact corner arc by up to 8.2 mm, so the tyre visibly sank
  // into the drawn box at first contact. Each bump is an axis-aligned
  // rectangle; a wheel path is a ray segment d in [-R, R]. Intersect
  // the segment with every rectangle (slab method), then maximise
  // lift(d) = h(x(d)) + sqrt(R^2-d^2) - R over the intersection.
  // On the full-height core the maximum is exact at d clamped to 0;
  // in the feathered strip ends 33 samples over the (<=0.66 m)
  // intersection bound the error under a millimetre. No allocation
  // beyond the small rectangle list, rebuilt per pose.
  const R = SPEED_BUMP.tyreRadiusM;
  // r240: only rects near the car can touch a wheel (halfBase<=1.9,
  // halfTrack<=1, grade probe +0.3, envelope R): 3 m box reject keeps
  // the doubled rect list cheaper than the old full scan.
  const near = ([x0, x1, z0, z1]) =>
    x > x0 - 3 && x < x1 + 3 && z > z0 - 3 && z < z1 + 3;
  const bumpOnly = bumpRects(roadCenters, avenueX).filter(near);
  // r250 pose rides bumps + drainage iron; bumpOnly stays separate
  // so onBump/bumpMax (penalty + traffic semantics) never see a cover.
  const drainOnly = drainageRects().filter(near);
  const rects = bumpOnly.concat(drainOnly);
  let hKind = null; // r252: kind of the rect that produced h()'s best
  const h = (along, side, list = rects) => {
    hKind = null;
    if (!list.length) return 0;
    const cx = x + fx * along + rx * side;
    const cz = z + fz * along + rz * side;
    let best = 0;
    for (const [x0, x1, z0, z1, rectH, axis, kind] of list) {
      let d0 = -R, d1 = R;
      // Slab intersection of p(d) = (cx+fx*d, cz+fz*d) with the rect.
      if (Math.abs(fx) < 1e-9) { if (cx <= x0 || cx >= x1) continue; }
      else {
        let ta = (x0 - cx) / fx, tb = (x1 - cx) / fx;
        if (ta > tb) [ta, tb] = [tb, ta];
        d0 = Math.max(d0, ta); d1 = Math.min(d1, tb);
      }
      if (Math.abs(fz) < 1e-9) { if (cz <= z0 || cz >= z1) continue; }
      else {
        let ta = (z0 - cz) / fz, tb = (z1 - cz) / fz;
        if (ta > tb) [ta, tb] = [tb, ta];
        d0 = Math.max(d0, ta); d1 = Math.min(d1, tb);
      }
      if (d0 > d1) continue;
      const liftAt = (d) => {
        const p = axis === 'x' ? cx + fx * d : cz + fz * d;
        const inside = axis === 'x' ? Math.min(p - x0, x1 - p)
          : Math.min(p - z0, z1 - p);
        if (inside <= 0) return 0;
        const surf = rectH * smooth01(inside / SPEED_BUMP.edgeTaperM);
        return Math.max(0, surf + Math.sqrt(Math.max(0, R * R - d * d)) - R);
      };
      // Exact candidate on the full-height core + endpoints.
      const lo = axis === 'x' ? x0 : z0, hi = axis === 'x' ? x1 : z1;
      const pc = axis === 'x' ? cx : cz, pf = axis === 'x' ? fx : fz;
      const core0 = lo + SPEED_BUMP.edgeTaperM, core1 = hi - SPEED_BUMP.edgeTaperM;
      let c0 = d0, c1 = d1;
      if (Math.abs(pf) >= 1e-9) {
        let ta = (core0 - pc) / pf, tb = (core1 - pc) / pf;
        if (ta > tb) [ta, tb] = [tb, ta];
        c0 = Math.max(c0, ta); c1 = Math.min(c1, tb);
      } else if (pc <= core0 || pc >= core1) { c0 = 1; c1 = -1; }
      let rectBest = Math.max(liftAt(d0), liftAt(d1));
      if (c0 <= c1) rectBest = Math.max(rectBest, liftAt(clamp(0, c0, c1)));
      // Feathered ends: dense samples only when the path crosses one.
      const p0 = pc + pf * d0, p1 = pc + pf * d1;
      if (Math.min(p0, p1) < core0 || Math.max(p0, p1) > core1)
        for (let k = 1; k < 32; k++)
          rectBest = Math.max(rectBest, liftAt(d0 + (d1 - d0) * k / 32));
      if (rectBest > best) { best = rectBest; hKind = kind ?? null; } // r252
      if (best >= 0.14) break; // r240: city top is the highest surface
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
  // r250 bump-only contacts for penalty/traffic semantics: a cover
  // under one wheel lifts the pose but is not a bump encounter.
  const bfl = h(halfBase, -halfTrack, bumpOnly), bfr = h(halfBase, halfTrack, bumpOnly);
  const brl = h(-halfBase, -halfTrack, bumpOnly), brr = h(-halfBase, halfTrack, bumpOnly);
  const bumpMean = (bfl + bfr + brl + brr) / 4;
  const drainMax = Math.max(fl - bfl, fr - bfr, rl - brl, rr - brr, 0);
  // r252 per-wheel drainage contact + kind for the crossing event:
  // same envelope over the drainage list alone, so a cover under a
  // bump still reports its kind, and kind is null off the iron.
  const drainContacts = [], drainKinds = [];
  for (const [along, side] of [[halfBase, -halfTrack], [halfBase, halfTrack],
      [-halfBase, -halfTrack], [-halfBase, halfTrack]]) {
    const c = h(along, side, drainOnly);
    drainContacts.push(c);
    drainKinds.push(c > 0.002 ? hKind : null);
  }
  return {
    grade,
    heave: mean * 0.9,
    pitch: Math.atan2(front - rear, halfBase * 2) * 0.9,
    roll: Math.atan2(right - left, halfTrack * 2) * 0.9,
    front, rear, left, right,
    contacts: [fl, fr, rl, rr], // FL, FR, RL, RR — host wheel order
    max: Math.max(fl, fr, rl, rr),
    onBump: bumpMean > 0.002,
    bumpFront: (bfl + bfr) / 2, bumpRear: (brl + brr) / 2,
    bumpMax: Math.max(bfl, bfr, brl, brr),
    onDrainage: drainMax > 0.002, drainMax,
    drainContacts, drainKinds, // r252 FL,FR,RL,RR; kind 'cover'|'grate'|null
  };
}

// r252 drainage crossing detector (Touha seq1215 contract). Pure
// edge detector over bumpPoseAt's drainContacts/drainKinds: enter
// at >= 8 mm contact (a real clip, not a feather graze; ~3 ms after
// first tyre touch at 30 km/h), exit/re-arm at <= 3 mm, so standing
// or steering on the edge cannot machine-gun events. One latch per
// wheel: front then rear are two events 2.70 m apart in travel
// (324 ms at 30 km/h), left/right stay separate for stereo pan, and
// reverse crossing fires too (rear leads, speedMps signed). The
// first step only primes the latches, so spawning on a cover is
// silent. Events are written into a reused array on the state —
// consume them before the next step. Sound only: nothing here
// reads or writes comfort/damage/speed/traffic state.
export const DRAINAGE_CROSSING = Object.freeze({
  eventName: 'yaosta:drainage-crossing',
  enterM: 0.008, exitM: 0.003,
});
const DRAIN_WHEELS = [
  { wheel: 'FL', axle: 'front', side: 'left' },
  { wheel: 'FR', axle: 'front', side: 'right' },
  { wheel: 'RL', axle: 'rear', side: 'left' },
  { wheel: 'RR', axle: 'rear', side: 'right' },
];
export function createDrainageCrossingState() {
  return { primed: false, inside: [false, false, false, false],
    kinds: [null, null, null, null], events: [] };
}
export function stepDrainageCrossing(state, target, speedMps) {
  const events = state.events;
  events.length = 0;
  const contacts = target?.drainContacts ?? [];
  const kinds = target?.drainKinds ?? [];
  for (let i = 0; i < 4; i++) {
    const c = Number.isFinite(contacts[i]) ? contacts[i] : 0;
    if (!state.primed) {
      state.inside[i] = c >= DRAINAGE_CROSSING.enterM;
      state.kinds[i] = state.inside[i] ? (kinds[i] ?? null) : null;
      continue;
    }
    if (!state.inside[i] && c >= DRAINAGE_CROSSING.enterM) {
      state.inside[i] = true;
      state.kinds[i] = kinds[i] ?? null;
      events.push({ type: DRAINAGE_CROSSING.eventName, phase: 'enter',
        ...DRAIN_WHEELS[i], kind: state.kinds[i],
        speedMps: Number.isFinite(speedMps) ? speedMps : 0, contactM: c });
    } else if (state.inside[i] && c <= DRAINAGE_CROSSING.exitM) {
      state.inside[i] = false;
      events.push({ type: DRAINAGE_CROSSING.eventName, phase: 'exit',
        ...DRAIN_WHEELS[i], kind: state.kinds[i],
        speedMps: Number.isFinite(speedMps) ? speedMps : 0, contactM: c });
      state.kinds[i] = null;
    }
  }
  state.primed = true;
  return events;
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
  const stepDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05); // r217: tab-resume dt cannot teleport the body
  let remaining = stepDt;
  // r181: the old spring alone (k90/c7) rose only 1.7 cm with 0.65 deg of
  // pitch at 30 km/h — the wheels climbed but the body looked flat, which
  // is exactly Seif's «العربية لا تطلع عليها». A real damper also pushes
  // with the wheel's vertical VELOCITY, so feed the target velocity into
  // the damping term. r217 retune (k240/c22, k200/c20, 65% coupled):
  // the body still climbs ~5.9 cm at 15 km/h and ~5.5 cm at 30 km/h
  // and pitches both ways, but the post-bump dip falls from ~1.3 cm
  // to under 5 mm and no frame-to-frame jump survives the caps below.
  const kH = 240, cH = 22, kA = 200, cA = 20, ff = 0.65;
  const vel = (now, prev, cap) => (stepDt > 1e-6 && Number.isFinite(prev)
    ? clamp((now - prev) / stepDt, -cap, cap) * ff : 0);
  const tVelH = vel(target.heave, state.prevTargetHeave, 1.5);
  const tVelP = vel(target.pitch, state.prevTargetPitch, 1.2);
  const tVelR = vel(target.roll, state.prevTargetRoll, 1.2);
  state.prevTargetHeave = target.heave;
  state.prevTargetPitch = target.pitch;
  state.prevTargetRoll = target.roll;
  while (remaining > 1e-9) {
    const h = Math.min(0.008, remaining); remaining -= h;
    state.heaveVel = clamp(state.heaveVel
      + ((target.heave - state.heave) * kH + (tVelH - state.heaveVel) * cH) * h, -1.2, 1.2);
    state.heave += state.heaveVel * h;
    state.pitchVel = clamp(state.pitchVel
      + ((target.pitch - state.pitch) * kA + (tVelP - state.pitchVel) * cA) * h, -0.9, 0.9);
    state.pitch += state.pitchVel * h;
    state.rollVel = clamp(state.rollVel
      + ((target.roll - state.roll) * kA + (tVelR - state.rollVel) * cA) * h, -0.9, 0.9);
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

// r243: crossing fast finally costs something. Until now grade
// resisted the climb and handed the energy back downhill, so a
// 50 km/h crossing was free: no comfort loss, no damage, no speed
// scrub — while Tamara's warning signs (seq1172) now tell the
// player a bump is coming 18 m ahead. Severity is 0 at a crawl
// (3.3 m/s ~ 12 km/h on the .14 city top; a loaded taxi crosses
// slower than the 15 km/h first proposed) and saturates at
// 12 m/s. Safe speed scales with 1/sqrt(height): vertical
// acceleration grows with v^2*h for a given profile, so the .07
// base step alone is gentler than the .14 top, but not twice as
// gentle. Rates are PER METRE travelled on the bump, scaled by
// contactFraction (mean contact / .07, so one axle fully on = 1,
// a feathered clip = partial): the host multiplies by the metres
// actually travelled this frame, so totals are frame-rate
// independent and a car stopped on the crown pays nothing.
// Calibrated by simulating the avenue crossing: comfort -2.5 at
// 30 km/h and -8.2 at 50 (below a collision's -10, one fast bump
// keeps five stars, repeated ones cost it), damage 0 up to
// ~37 km/h then ~1.0 at 50, speed scrub 1.8% at 30 and 6% at 50
// (suspension dissipation the grade model handed back for free).
export const BUMP_IMPACT = Object.freeze({
  safeMpsAtTop: 3.3, // ~12 km/h on the .14 m city top
  topHeightM: 0.14,
  saturateMps: 12, // severity 1 from ~43 km/h
  comfortPerMeter: 4, // at severity 1, full contact
  damagePerMeter: 0.5, // at severity 1, full contact
  damageFromSeverity: 0.85, // damage only in the top severity band
  scrubPerMeter: 0.03, // exponential speed decay rate at severity 1
  encounterCapM: 4.5, // host: max charged metres per encounter
});
export function bumpImpactRate(speedMps, contactHeightM, contactFraction = 1) {
  const zero = { severity: 0, comfortPerMeter: 0, damagePerMeter: 0, scrubPerMeter: 0 };
  if (!Number.isFinite(speedMps) || !Number.isFinite(contactHeightM)
    || !Number.isFinite(contactFraction) || contactHeightM <= 0) return zero;
  const h = clamp(contactHeightM, 0.05, BUMP_IMPACT.topHeightM);
  const safe = BUMP_IMPACT.safeMpsAtTop * Math.sqrt(BUMP_IMPACT.topHeightM / h);
  const severity = clamp((Math.abs(speedMps) - safe)
    / (BUMP_IMPACT.saturateMps - safe), 0, 1);
  if (severity <= 0) return zero;
  const frac = clamp(contactFraction, 0, 1);
  const sev2 = severity * severity;
  const dmgBand = clamp((severity - BUMP_IMPACT.damageFromSeverity)
    / (1 - BUMP_IMPACT.damageFromSeverity), 0, 1);
  return {
    severity,
    comfortPerMeter: BUMP_IMPACT.comfortPerMeter * sev2 * frac,
    damagePerMeter: BUMP_IMPACT.damagePerMeter * dmgBand * dmgBand * frac,
    scrubPerMeter: BUMP_IMPACT.scrubPerMeter * sev2 * frac,
  };
}
