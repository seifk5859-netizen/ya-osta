// Microbus stop boarding/alighting — pure timeline, no THREE/DOM.
//
// r147 gave the sliding door a dwell animation but nobody ever got
// on or off: the panel slid over a solid body/glass band and the
// cabin floor sat at 1.44 m, so a standing passenger's head would
// have poked through the 2.5 m roof. This module is the visual
// choreography for ONE nearby stop at a time (host-enforced):
// a seated passenger stands, walks the aisle, steps down to the
// curb and walks away along the sidewalk while one or two waiting
// passengers step up, walk the aisle and sit on empty benches.
// The door only opens inside this sequence — a microbus stuck in
// traffic or in an intersection keeps its door shut.
//
// Coordinates are bus-local (forward -Z, door on +X, ground y=0),
// matching traffic_bodies.mjs. The host transforms to world with
// the bus pose, holds the bus still while `hold` is true, and
// after the door closes keeps the boarded passenger seated in the
// moving bus and the alighted one walking in world space until
// both are far from the actor (near-only visuals, Low budget:
// at most 3 pooled far-detail people, 1 draw each, only here).

export const MICROBUS_DOOR = Object.freeze({
  x: 1.01, z: -0.35, spanLo: -0.99, spanHi: 0.29, // doorway in the shell
  floorY: 0.60, stepY: 0.30, thresholdY: 0.45,    // ground -> step -> floor
  queueX: 2.05, curbX: 3.55,                      // road queue / sidewalk
  nearM: 30, hideM: 42,                           // trigger / abort radii
  seatHeight: 0.345,                              // cushion top - floor
});

const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
const clamp01 = v => Math.min(1, Math.max(0, fin(v)));
const smooth = v => { const t = clamp01(v); return t * t * (3 - 2 * t); };

/**
 * May this dwell become a passenger stop? All gates must pass:
 * a real stop (not rolling), near the actor (visuals are pooled
 * and near-only), mid-block (never in an intersection/crosswalk),
 * door side clear of the player/other vehicles/buildings (host
 * computes doorClear), and cooldowns expired. Returns a reason
 * string for diagnostics; ok=true only when every gate passes.
 */
export function boardingEligible(o = {}) {
  o = o && typeof o === "object" ? o : {}; // null من المضيف لا يرمي
  const fail = reason => ({ ok: false, reason });
  if (o.type !== "microbus") return fail("type");
  if (o.active) return fail("active");            // one stop at a time
  // abs: سرعة سالبة (رجوع للخلف) كانت تعدي كبوابة وقوف والباب يفتح متحركًا
  if (!(Math.abs(fin(o.speed, 99)) < 0.3)) return fail("rolling");
  if (!(fin(o.dwell) > 0.6)) return fail("dwell");
  const dist = fin(o.dist, 1e9);
  if (!(dist >= 0 && dist <= MICROBUS_DOOR.nearM)) return fail("far");
  if (o.turning) return fail("turning");
  const len = fin(o.edgeLength, 60), s = fin(o.edgeS, -1);
  if (!(s > 11 && s < len - 11)) return fail("intersection");
  if (!o.doorClear) return fail("door-blocked");
  if (fin(o.cooldown) > 0) return fail("cooldown");
  return { ok: true, reason: "stop" };
}

// Waypoint path: [x, y, z, pose] with per-segment speed derived
// from pose (aisle shuffle slower than sidewalk walk). A point
// may carry wait seconds (queue / fare pause at the door).
function makePath(points, startAt) {
  const segs = [];
  let t = startAt, dist = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (i > 0) {
      const q = points[i - 1];
      const d = Math.hypot(p[0] - q[0], p[2] - q[2]);
      const speed = p[3] === "aisle" ? 1.1 : p[3] === "step" ? 0.8 : 1.5;
      const dur = Math.max(0.18, d / speed);
      segs.push({ from: q, to: p, t0: t, t1: t + dur, d0: dist, d });
      t += dur; dist += d;
    }
    if (p[4] > 0) { // wait at this point, pose from the point
      segs.push({ from: p, to: p, t0: t, t1: t + p[4], d0: dist, d: 0 });
      t += p[4];
    }
  }
  return { points, segs, startAt, endAt: t };
}

function samplePath(path, t) {
  const first = path.points[0], last = path.points[path.points.length - 1];
  const poseOf = p => p[3] === "sit" ? "sit" : p[3] === "idle" ? "idle" : "walk";
  if (t <= path.startAt)
    return { x: first[0], y: first[1], z: first[2], heading: Math.PI,
      pose: poseOf(first), dist: 0, duck: 0, done: false };
  for (const s of path.segs) {
    if (t > s.t1) continue;
    const k = s.t1 > s.t0 ? clamp01((t - s.t0) / (s.t1 - s.t0)) : 1;
    const e = s.d === 0 ? 0 : k; // waits hold position
    const dx = s.to[0] - s.from[0], dz = s.to[2] - s.from[2];
    const stepSeg = s.to[3] === "step" || s.from[3] === "step";
    const y = s.from[1] + (s.to[1] - s.from[1]) * (stepSeg ? smooth(k) : k);
    // Duck under the door header while crossing the threshold:
    // head clearance is the door top (2.12 m) minus step height.
    const x = s.from[0] + dx * e;
    const duck = x > 0.45 && x < 1.55 && y > 0.12 ? 0.8 : 0;
    return { x, y, z: s.from[2] + dz * e,
      heading: s.d > 0.01 ? Math.atan2(dx, dz)
        : (s.to[3] === "sit" ? Math.PI : Math.atan2(-1, 0.001)),
      pose: s.d === 0 ? (s.to[3] === "sit" ? "sit" : "idle") : "walk",
      dist: s.d0 + s.d * k, duck, done: false };
  }
  return { x: last[0], y: last[1], z: last[2],
    heading: last[3] === "sit" ? Math.PI : Math.atan2(last[0] - 3.55, 0.001),
    // dist النهاية = بداية آخر مقطع + طوله: كان d0 وحده (4.88 للنازل
    // بدل 19.38) فقفز طور المشي للخلف عند done لو المضيف عيّن بعد النهاية
    pose: poseOf(last),
    dist: (path.segs.at(-1)?.d0 ?? 0) + (path.segs.at(-1)?.d ?? 0),
    duck: 0, done: true };
}

/**
 * One stop plan. boarders 1..2 (pool cap), spawnDir ±1 picks the
 * sidewalk direction the queue walks in from / the alighted
 * passenger walks off toward (host picks away from the actor so
 * the spawn is occluded by the bus body where possible).
 * Timeline: queue approaches while the door opens, alighting
 * first (Egyptian microbus order), then boarding, door closes.
 */
export function createBoardingPlan(o = {}) {
  o = o && typeof o === "object" ? o : {};
  const boarders = Math.max(1, Math.min(2, Math.floor(fin(o.boarders, 1)) || 1));
  const dir = o.spawnDir === -1 ? -1 : 1;
  const D = MICROBUS_DOOR;
  const doorOpenAt = 0.4, doorOpenDur = 0.8;
  const alightStart = doorOpenAt + doorOpenDur;      // door fully open first
  const alighter = makePath([
    [0.48, D.floorY, 1.45, "sit"],
    [0.55, D.floorY, 1.02, "aisle"],
    [0.55, D.floorY, D.z, "aisle", 0.25],            // fare hand-off pause
    [0.95, D.thresholdY, D.z, "step"],
    [1.25, D.stepY, D.z, "step"],
    [1.90, 0, D.z, "step"],
    [D.curbX, 0, D.z - 0.5, "walk"], // steps aside, clear of the queue
    [D.curbX, 0, D.z + dir * 14, "walk"],            // away along sidewalk
  ], alightStart);
  const boardStart = alightStart + 3.2;             // alighter clear of door
  const seats = [[0.48, 1.45], [0.48, 2.22]];        // empty bench seats
  const boarderPaths = [];
  for (let i = 0; i < boarders; i++) {
    const [sx, sz] = seats[i];
    boarderPaths.push(makePath([
      [D.curbX, 0, D.z + dir * (4.2 + i * 1.1), "walk"],
      [D.queueX, 0, D.z + 0.55 + i * 0.75, "walk", 9], // wait for alighting
      [1.90, 0, D.z, "walk"],
      [1.25, D.stepY, D.z, "step"],
      [0.95, D.thresholdY, D.z, "step"],
      [0.55, D.floorY, D.z, "aisle", 0.3],           // fare to the driver
      [0.55, D.floorY, sz - 0.43, "aisle"],
      [sx, D.floorY, sz, "sit"],
    ], i * 0.85));
    // The queue wait is long on paper; trim it so boarding starts
    // at boardStart (+ stagger) regardless of approach distance.
    const p = boarderPaths[i];
    const wait = p.segs.find(s => s.d === 0 && s.from[3] === "walk");
    const want = Math.max(boardStart + i * 1.0, wait.t0 + 0.1);
    if (wait && wait.t1 > want) {
      const cut = wait.t1 - want;
      wait.t1 -= cut;
      for (const s of p.segs) if (s.t0 >= wait.t1 + cut - 1e-9 && s !== wait) {
        s.t0 -= cut; s.t1 -= cut;
      }
      p.endAt -= cut;
    }
  }
  const lastSit = Math.max(...boarderPaths.map(p => p.endAt));
  const doorCloseAt = lastSit + 0.35, doorCloseDur = 0.75;
  return Object.freeze({
    boarders, dir, doorOpenAt, doorOpenDur, doorCloseAt, doorCloseDur,
    duration: doorCloseAt + doorCloseDur, // bus held until here
    alighter, boarderPaths,
  });
}

/** Sample the plan at t seconds: door amount, bus hold, people. */
export function sampleBoarding(plan, t) {
  // t=Infinity (فريم فاسد) = نهاية الخطة وباب مقفول، لا رجوع لزمن صفر وباب يفتح من جديد
  const time = t === Infinity ? fin(plan?.duration) : Math.max(0, fin(t));
  const door01 = time < plan.doorOpenAt ? 0
    : time < plan.doorCloseAt
      ? smooth((time - plan.doorOpenAt) / plan.doorOpenDur)
      : 1 - smooth((time - plan.doorCloseAt) / plan.doorCloseDur);
  const people = [
    { role: "alight", ...samplePath(plan.alighter, time) },
    ...plan.boarderPaths.map((p, i) =>
      ({ role: `board${i}`, ...samplePath(p, time) })),
  ];
  return {
    t: time, door01,
    hold: time < plan.duration,
    done: time >= plan.duration,
    people,
  };
}

/**
 * May a moving microbus plan a passenger stop near the actor?
 * Without this the choreography only fired when traffic happened
 * to jam a bus mid-block beside the player. The host decelerates
 * the bus to a stop point ahead (IDM still owns following gaps),
 * then the dwell gates above decide whether the door opens.
 * Never plan in/near an intersection, never when the actor is
 * already behind the bus, and never during cooldown/another stop.
 */
export function shouldPlanStop(o = {}) {
  o = o && typeof o === "object" ? o : {};
  if (o.type !== "microbus" || o.active || o.turning) return false;
  const speed = fin(o.speed, 0), dist = fin(o.dist, 1e9);
  if (!(speed > 1 && speed < 11)) return false;
  if (!(dist >= 13 && dist <= MICROBUS_DOOR.nearM)) return false;
  const len = fin(o.edgeLength, 60), s = fin(o.edgeS, -1);
  if (!(s > 13 && s < len - 20)) return false;
  const actorLocalZ = fin(o.actorLocalZ, 99); // -Z is bus forward
  if (!(actorLocalZ > -26 && actorLocalZ < 6)) return false;
  if (fin(o.cooldown) > 0 || !o.doorClear) return false;
  return true;
}

/** Speed cap while approaching a planned stop point (m/s). */
export function stopApproachCap(remainingM) {
  // Infinity = باقي كتير فلا سقف عملي، لا صفر يجمّد الميكروباص مكانه؛
  // والسقف نفسه محدود (60م) فلا يسمّم سرعة المضيف بقيمة لا نهائية
  const r = remainingM === Infinity ? 60
    : Math.min(60, Math.max(0, fin(remainingM)));
  return r < 0.25 ? 0 : Math.sqrt(2 * 1.8 * r);
}
