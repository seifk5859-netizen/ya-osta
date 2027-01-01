// Run: node tests/drive-pose.test.mjs  (from repo root)
// r181: steering direction contract. steer>0 = LEFT turn; the rim,
// both wrists, chest and head must all turn left (counter-clockwise
// in the driver's view), and the inner hand must land on the gear
// knob in its gate slot. The old pose mirrored every one of these.
import { drivePoseAngles, rimWristCar, gearWristCar, gearKnobPos,
  gearKnobCentre,
  makeGripState, stepGrip, handSteerAngle, poseDriver,
  DRIVE_WHEEL, DRIVE_SEAT }
  from "../src/characters/drive-pose.mjs";
import { makeBoneRig, BONES, FINGERS } from "../src/characters/person.mjs";
import { STEERING_WHEEL_SIGN } from "../src/vehicles/car_model.mjs";
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++;
  console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

// Rim wrist: inner (3 o'clock) hand rises on a left turn, drops on
// a right turn; outer hand does the opposite. Same sense as the
// rim rotation the host applies (STEERING_WHEEL_SIGN * steer).
const inL = rimWristCar(0, 0.55), inR = rimWristCar(0, -0.55);
const outL = rimWristCar(Math.PI, 0.55), out0 = rimWristCar(Math.PI, 0);
check("left turn: inner wrist rises", inL[1] > 1.0);
check("right turn: inner wrist drops", inR[1] < 0.85);
check("left turn: outer wrist drops", outL[1] < out0[1] - 0.1);
check("wheel angle sign matches host contract",
  Math.sign(drivePoseAngles(0.55).wheel) === STEERING_WHEEL_SIGN
  && Math.sign(drivePoseAngles(-0.55).wheel) === -STEERING_WHEEL_SIGN);

// Chest/head turn INTO the turn, both ways.
check("head/chest turn left on left steer",
  drivePoseAngles(0.55).headY > 0 && drivePoseAngles(0.55).chestY > 0);
check("head/chest turn right on right steer",
  drivePoseAngles(-0.55).headY < 0 && drivePoseAngles(-0.55).chestY < 0);
check("straight ahead is centred",
  drivePoseAngles(0).headY === 0 && drivePoseAngles(0).chestY === 0);

// Wrists actually reach the rim at working lock, near-reach at full.
for (const s of [-0.55, 0, 0.55]) {
  const a = drivePoseAngles(s, 0, {});
  check(`reach at steer ${s}`, a.reachErrorIn < 0.005 && a.reachErrorOut < 0.005);
}
for (const s of [-1, 1]) {
  const a = drivePoseAngles(s, 0, {});
  check(`full lock reach steer ${s}`,
    a.reachErrorIn < 0.03 && a.reachErrorOut < 0.03);
}

// Gear hand: wrist target tracks the knob's gate slot per gear,
// palm offset measured by FK (fingers extend past the wrist).
for (const gear of [-1, 1, 2, 3, 4, 5]) {
  const w = gearWristCar(gear), k = gearKnobPos(gear);
  check(`gear ${gear} wrist near knob`,
    Math.abs(w[0] - k.x) < 0.08 && Math.abs(w[2] - k.z) < 0.08
    && w[1] > k.y && w[1] < k.y + 0.12);
}
check("gear slots move the wrist fore/aft",
  gearWristCar(1)[2] < gearWristCar(2)[2] - 0.05);
const g = drivePoseAngles(0.3, 1, { gear: 2 });
check("gear reach + blend", g.reachErrorIn < 0.005 && g.gearBlend === 1);

// Corrupt input never poisons the pose.
const bad = drivePoseAngles(NaN, Infinity, { gear: "x", pitch: NaN });
check("NaN/Infinity sanitized",
  [bad.wheel, bad.headY, bad.upperArmLX, bad.forearmRZ].every(Number.isFinite));

// r231 anchored grip + staggered re-grip: closed fingers never
// slip (travel follows wheel 1:1), hands open one at a time,
// held full lock ends closed, gear hand never re-grips the rim.
for (const to of [1, -1]) {
  const st = makeGripState(0);
  let maxL = 0, maxR = 0, both = 0, closedSlip = 0, prev = null;
  for (let i = 0; i <= 180; i++) {
    const s = to * Math.min(1, i / 180 * 1.4);
    stepGrip(st, s, 1 / 60);
    maxL = Math.max(maxL, st.openL); maxR = Math.max(maxR, st.openR);
    if (st.openL > 0.05 && st.openR > 0.05) both++;
    if (prev && st.openL < 0.01 && prev.openL < 0.01)
      closedSlip = Math.max(closedSlip,
        Math.abs((st.travelL - prev.travelL) - (s - prev.s) * 2.4));
    prev = { ...st, s };
  }
  for (let i = 0; i < 120; i++) stepGrip(st, to, 1 / 60);
  check(`regrip both hands open in turn steer ${to}`,
    maxL > 0.9 && maxR > 0.9 && both === 0);
  check(`closed grip zero slip steer ${to}`, closedSlip < 1e-9);
  check(`held lock closed, travel readable steer ${to}`,
    st.openL === 0 && st.openR === 0
    && Math.abs(st.travelL) < 0.65 && Math.abs(st.travelR) < 0.65);
}
{
  const st = makeGripState(0);
  for (let i = 0; i <= 180; i++)
    stepGrip(st, Math.min(1, i / 180 * 1.4), 1 / 60, 1);
  check("gear hand never re-grips rim", st.openL === 0);
  const small = makeGripState(0);
  for (let i = 0; i <= 60; i++) stepGrip(small, 0.2 * i / 60, 1 / 60);
  check("small steer anchored, no regrip",
    small.openL === 0 && small.openR === 0
    && Math.abs(small.travelL - 0.48) < 1e-9);
  check("pure defaults unchanged",
    drivePoseAngles(0.55, 0, { t: 0 }).travelL === handSteerAngle(0.55));
  const badSt = makeGripState(NaN);
  stepGrip(badSt, NaN, NaN, NaN);
  check("grip state NaN-safe",
    [badSt.travelL, badSt.openR].every(Number.isFinite));
}

// r232: gear-hand wrist orientation is continuous across the
// transition at every lock (was an 82-96deg jump in one gearT step
// at strong left lock from per-axis euler blending of near-
// antipodal local frames; now car-space frame slerp).
{
  const quat = e => {
    const [x, y, z] = [e.x / 2, e.y / 2, e.z / 2];
    const qx = [Math.sin(x), 0, 0, Math.cos(x)];
    const qy = [0, Math.sin(y), 0, Math.cos(y)];
    const qz = [0, 0, Math.sin(z), Math.cos(z)];
    const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
    return mul(mul(qx, qy), qz);
  };
  for (const steer of [-1, 0, 0.8, 1]) {
    let prev = null, maxStep = 0;
    for (let i = 0; i <= 400; i++) {
      const person = { userData: { bones: makeBoneRig(),
        baseHipsY: 0.94, height: 1.76 } };
      poseDriver(person, steer, i / 400, { t: 0, gear: 2 });
      const q = quat(person.userData.bones.handL.rotation);
      if (prev) {
        const dot = Math.abs(q.reduce((n, v, k) => n + v * prev[k], 0));
        maxStep = Math.max(maxStep,
          2 * Math.acos(Math.min(1, dot)) * 180 / Math.PI);
      }
      prev = q;
    }
    check(`gear wrist continuous steer ${steer}`, maxStep < 3);
  }
  // Spawn seated at full lock: no instant shuffle.
  const spawn = makeGripState(1);
  let opened = 0;
  for (let i = 0; i < 120; i++) {
    stepGrip(spawn, 1, 1 / 60);
    opened = Math.max(opened, spawn.openL, spawn.openR);
  }
  check("spawn at lock no instant regrip", opened === 0);
  // Fast reversal mid-regrip cannot teleport the hand.
  const rev = makeGripState(0);
  for (let i = 0; i <= 180 && rev.phaseR < 0 && rev.phaseL < 0; i++)
    stepGrip(rev, Math.min(1, i / 180 * 1.4), 1 / 60);
  const beforeRev = rev.phaseR >= 0 ? rev.travelR : rev.travelL;
  stepGrip(rev, (rev.theta - 0.49) / 2.4, 1 / 60);
  const afterRev = rev.phaseR >= 0 || beforeRev === rev.travelR
    ? rev.travelR : rev.travelL;
  check("fast reversal no hand teleport",
    Math.abs(afterRev - beforeRev) < 0.3);
  // Gear engagement cancels the left hand's regrip phase.
  const gearSt = makeGripState(0);
  gearSt.phaseL = 0.4; gearSt.openL = 1; gearSt.fromL = 0.62;
  stepGrip(gearSt, 0, 1 / 60, 0.5);
  check("gear cancels left regrip", gearSt.phaseL === -1
    && gearSt.openL === 0);
}

// r235 finger wrap: FK fingertip distance to the rim tube axis
// (torus centreline) across a settled steer ramp, both hands.
// Before: middle 4-13mm (inside the 18.9mm half-thickness tube),
// pinky 34-45mm hovering. Guard keeps every tip in 15-36mm and
// straight-ahead in 17-30mm; segment/live look still open.
{
  const rest = {}; for (const [n, par, pos] of BONES) rest[n] = { par, pos };
  const rot = (e, v) => { let [x, y, z] = v; const [ex, ey, ez] = e;
    let c = Math.cos(ez), sn = Math.sin(ez);
    [x, y] = [x * c - y * sn, x * sn + y * c];
    c = Math.cos(ey); sn = Math.sin(ey);
    [x, z] = [x * c + z * sn, -x * sn + z * c];
    c = Math.cos(ex); sn = Math.sin(ex);
    [y, z] = [y * c - z * sn, y * sn + z * c]; return [x, y, z]; };
  const SY = 1.76 / 1.72;
  const tipDist = (bones, name) => {
    const world = {};
    for (const [n, par, pos] of BONES) {
      const e = [bones[n].rotation.x, bones[n].rotation.y,
        bones[n].rotation.z];
      if (!par) { world[n] = { pos: [0, bones.hips.position.y, 0],
        chain: [e] }; continue; }
      const pp = rest[par].pos;
      let v = [pos[0] - pp[0], pos[1] - pp[1], pos[2] - pp[2]];
      for (const ce of [...world[par].chain].reverse()) v = rot(ce, v);
      world[n] = { pos: world[par].pos.map((a, k) => a + v[k]),
        chain: [...world[par].chain, e] };
    }
    const [x, y, z] = world[name].pos;
    const car = [DRIVE_SEAT.x - x * SY, DRIVE_SEAT.y + y * SY,
      DRIVE_SEAT.z - z * SY];
    const d = [car[0] - DRIVE_WHEEL.x, car[1] - DRIVE_WHEEL.y,
      car[2] - DRIVE_WHEEL.z];
    const pv = d[1] * Math.cos(0.42) - d[2] * Math.sin(0.42);
    const rad = Math.hypot(d[0], pv) - DRIVE_WHEEL.radius;
    const dep = d[1] * Math.sin(0.42) + d[2] * Math.cos(0.42);
    return { rad: rad * 1000, dep: dep * 1000,
      d: Math.hypot(rad, dep) * 1000 }; // r236 rad/dep بإشارة
  };
  let lo = 1e9, hi = 0, lo0 = 1e9, hi0 = 0;
  for (const steer of [-1, -0.55, 0, 0.55, 1]) {
    const person = { userData: { bones: makeBoneRig(),
      baseHipsY: 0.94, height: 1.76 } };
    for (let i = 0; i <= 240; i++)
      poseDriver(person, steer * Math.min(1, i / 120), 0,
        { t: i / 60 });
    for (const sd of ["L", "R"])
      for (const f of ["index", "middle", "ring", "pinky"]) {
        const d = tipDist(person.userData.bones, f + "3" + sd).d;
        lo = Math.min(lo, d); hi = Math.max(hi, d);
        if (steer === 0) { lo0 = Math.min(lo0, d);
          hi0 = Math.max(hi0, d); }
      }
  }
  check(`finger tips wrap tube steer -1..1 (${lo.toFixed(0)}-`
    + `${hi.toFixed(0)}mm)`, lo >= 15 && hi <= 36);
  check(`finger tips wrap tube straight (${lo0.toFixed(0)}-`
    + `${hi0.toFixed(0)}mm)`, lo0 >= 17 && hi0 <= 30);
  // r236 thumb opposition: tip must press the FRONT face, so
  // signed rad/dep are guarded, not distance alone (before:
  // rad+28/dep+11 straight, rad up to +42 at full lock, d30
  // nearly passed a distance band while floating outboard).
  let tRadLo = 1e9, tRadHi = -1e9, tDepLo = 1e9, tDepHi = -1e9;
  let tDLo = 1e9, tDHi = 0, sRad = [], sDep = [];
  for (const steer of [-1, -0.55, 0, 0.55, 1]) {
    const person = { userData: { bones: makeBoneRig(),
      baseHipsY: 0.94, height: 1.76 } };
    for (let i = 0; i <= 240; i++)
      poseDriver(person, steer * Math.min(1, i / 120), 0,
        { t: i / 60 });
    for (const sd of ["L", "R"]) {
      const m = tipDist(person.userData.bones, "thumb3" + sd);
      tRadLo = Math.min(tRadLo, m.rad); tRadHi = Math.max(tRadHi, m.rad);
      tDepLo = Math.min(tDepLo, m.dep); tDepHi = Math.max(tDepHi, m.dep);
      tDLo = Math.min(tDLo, m.d); tDHi = Math.max(tDHi, m.d);
      if (steer === 0) { sRad.push(m.rad); sDep.push(m.dep); }
    }
  }
  check(`thumb tip on front face steer -1..1 (rad ${tRadLo.toFixed(0)}`
    + `..${tRadHi.toFixed(0)} dep ${tDepLo.toFixed(0)}..${tDepHi.toFixed(0)}`
    + ` d ${tDLo.toFixed(0)}..${tDHi.toFixed(0)}mm)`,
    tRadLo >= -6 && tRadHi <= 22 && tDepLo >= 10 && tDepHi <= 24
    && tDLo >= 15 && tDHi <= 28);
  check(`thumb tip front face straight (rad ${sRad.map(x => x.toFixed(0))}`
    + ` dep ${sDep.map(x => x.toFixed(0))}mm)`,
    sRad.every(x => x >= -2 && x <= 10)
    && sDep.every(x => x >= 14 && x <= 20));
  // Gear hand thumb untouched by the wheel opposition offsets:
  // left thumb stays far from the rim, right thumb keeps contact.
  const gp = { userData: { bones: makeBoneRig(),
    baseHipsY: 0.94, height: 1.76 } };
  for (let i = 0; i <= 120; i++)
    poseDriver(gp, 0, Math.min(1, i / 60), { t: i / 60, gear: 2 });
  const gL = tipDist(gp.userData.bones, "thumb3L");
  const gR = tipDist(gp.userData.bones, "thumb3R");
  check(`gear thumb off rim, wheel thumb on face (L d${gL.d.toFixed(0)}`
    + ` R rad${gR.rad.toFixed(0)}/dep${gR.dep.toFixed(0)}mm)`,
    gL.d >= 250 && gR.rad >= -2 && gR.rad <= 10
    && gR.dep >= 14 && gR.dep <= 20);
  // r362 proximal segment wrap: fingertips alone hid a fingertip
  // grip (proximal phalanx hovering 25.5/29.6/34.1/39.9mm from
  // the tube axis straight). Segment-sampled proximal minima,
  // per finger straight + range max; reverting WHEEL_GRIP to the
  // r235 values fails every cap. Bone centre, not skin surface.
  const worldOf = (bones) => {
    const world = {};
    for (const [n, par, pos] of BONES) {
      const e = [bones[n].rotation.x, bones[n].rotation.y,
        bones[n].rotation.z];
      if (!par) { world[n] = { pos: [0, bones.hips.position.y, 0],
        chain: [e] }; continue; }
      const pp = rest[par].pos;
      let v = [pos[0] - pp[0], pos[1] - pp[1], pos[2] - pp[2]];
      for (const ce of [...world[par].chain].reverse()) v = rot(ce, v);
      world[n] = { pos: world[par].pos.map((a, k) => a + v[k]),
        chain: [...world[par].chain, e] };
    }
    return world;
  };
  const segTube = (world, a, b) => {
    let best = 1e9;
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const p = world[a].pos.map((v, k) =>
        v + (world[b].pos[k] - v) * t);
      const car = [DRIVE_SEAT.x - p[0] * SY, DRIVE_SEAT.y + p[1] * SY,
        DRIVE_SEAT.z - p[2] * SY];
      const d = [car[0] - DRIVE_WHEEL.x, car[1] - DRIVE_WHEEL.y,
        car[2] - DRIVE_WHEEL.z];
      const pv = d[1] * Math.cos(0.42) - d[2] * Math.sin(0.42);
      const rad = Math.hypot(d[0], pv) - DRIVE_WHEEL.radius;
      const dep = d[1] * Math.sin(0.42) + d[2] * Math.cos(0.42);
      best = Math.min(best, Math.hypot(rad, dep) * 1000);
    }
    return best;
  };
  const proxCaps = { index: 24, middle: 27.5, ring: 32, pinky: 36 }; // r363 pinky fan 0.48->0.56: straight 36.4->35.4, reverting fan fails this cap
  let proxRangeMax = 0;
  for (const steer of [-1, -0.55, 0, 0.55, 1]) {
    const person = { userData: { bones: makeBoneRig(),
      baseHipsY: 0.94, height: 1.76 } };
    for (let i = 0; i <= 240; i++)
      poseDriver(person, steer * Math.min(1, i / 120), 0,
        { t: i / 60 });
    const world = worldOf(person.userData.bones);
    for (const sd of ["L", "R"])
      for (const f of ["index", "middle", "ring", "pinky"]) {
        const d = segTube(world, f + "1" + sd, f + "2" + sd);
        proxRangeMax = Math.max(proxRangeMax, d);
        if (steer === 0)
          check(`proximal ${f}${sd} wraps tube straight `
            + `(${d.toFixed(1)}mm <= ${proxCaps[f]})`,
            d <= proxCaps[f]);
      }
  }
  check(`proximal range max steer -1..1 (${proxRangeMax.toFixed(1)}mm)`,
    proxRangeMax <= 40);
  // r364 pinky guards named by scope (Touha seq1910: the 40.6
  // range max beside the 36 straight cap read as a breach, and
  // the green after-bar hid a worse tip). Dense steer grid:
  // pinky proximal RANGE cap is 41 (straight cap 36 above is a
  // different metric), and pinky tip range MIN floor is 19.0mm,
  // above the 18.9 tube half-thickness; reverting pinky PIP
  // 1.59->1.29 drops the tip min to 17.4 and fails the floor.
  let pinkyProxRangeMax = 0, pinkyTipRangeMin = 1e9;
  for (const steer of [-1, -0.75, -0.55, -0.25, 0, 0.25, 0.55,
    0.75, 1]) {
    const person = { userData: { bones: makeBoneRig(),
      baseHipsY: 0.94, height: 1.76 } };
    for (let i = 0; i <= 240; i++)
      poseDriver(person, steer * Math.min(1, i / 120), 0,
        { t: i / 60 });
    const world = worldOf(person.userData.bones);
    for (const sd of ["L", "R"]) {
      pinkyProxRangeMax = Math.max(pinkyProxRangeMax,
        segTube(world, "pinky1" + sd, "pinky2" + sd));
      pinkyTipRangeMin = Math.min(pinkyTipRangeMin,
        tipDist(person.userData.bones, "pinky3" + sd).d);
    }
  }
  check(`pinky proximal RANGE max dense steer `
    + `(${pinkyProxRangeMax.toFixed(1)}mm <= 41 range cap, `
    + `straight cap 36 is separate)`, pinkyProxRangeMax <= 41);
  check(`pinky tip RANGE min dense steer `
    + `(${pinkyTipRangeMin.toFixed(1)}mm >= 19.0 floor, `
    + `tube half-thickness 18.9)`, pinkyTipRangeMin >= 19.0);
  // r365 index/ring tip floors, same dense grid and scope
  // naming as pinky (Touha seq1925): index MCP1.31/PIP1.17
  // tip min 18.0->19.8, ring MCP0.92/PIP0.67 tip min
  // 17.0->19.6; reverting either pair drops it below the
  // 19.0 floor (tube half-thickness 18.9). Bone centre,
  // not skin contact.
  let indexTipRangeMin = 1e9, ringTipRangeMin = 1e9;
  for (const steer of [-1, -0.75, -0.55, -0.25, 0, 0.25, 0.55,
    0.75, 1]) {
    const person = { userData: { bones: makeBoneRig(),
      baseHipsY: 0.94, height: 1.76 } };
    for (let i = 0; i <= 240; i++)
      poseDriver(person, steer * Math.min(1, i / 120), 0,
        { t: i / 60 });
    for (const sd of ["L", "R"]) {
      indexTipRangeMin = Math.min(indexTipRangeMin,
        tipDist(person.userData.bones, "index3" + sd).d);
      ringTipRangeMin = Math.min(ringTipRangeMin,
        tipDist(person.userData.bones, "ring3" + sd).d);
    }
  }
  check(`index tip RANGE min dense steer `
    + `(${indexTipRangeMin.toFixed(1)}mm >= 19.0 floor, `
    + `tube half-thickness 18.9)`, indexTipRangeMin >= 19.0);
  check(`ring tip RANGE min dense steer `
    + `(${ringTipRangeMin.toFixed(1)}mm >= 19.0 floor, `
    + `tube half-thickness 18.9)`, ringTipRangeMin >= 19.0);
  // r366 gear-knob centre: the rendered knob tilts about the
  // lever base, dropping 10.1-21.6mm below gearKnobPos; the
  // hand targeted gearKnobPos, so settled segment minima to
  // the ACTUAL centre spanned 17.9mm (ring inside the r31
  // sphere, gear -1) to 51.5mm (thumb hover, gear 1).
  // gearWristCar now targets gearKnobCentre; reverting it
  // fails both bounds. Bone centre, not skin contact: ring
  // still grazes 29.1mm at gear -1, index hovers ~45mm.
  const segKnob = (world, a, b, c) => {
    let best = 1e9;
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const p = world[a].pos.map((v, k) =>
        v + (world[b].pos[k] - v) * t);
      const car = [DRIVE_SEAT.x - p[0] * SY, DRIVE_SEAT.y + p[1] * SY,
        DRIVE_SEAT.z - p[2] * SY];
      best = Math.min(best, Math.hypot(car[0] - c.x, car[1] - c.y,
        car[2] - c.z) * 1000);
    }
    return best;
  };
  let knobSegMin = 1e9, knobSegMax = 0;
  let ringKnobMin = 1e9, indexKnobMax = 0; // r367 named scopes
  // r368 distal segment 3L->virtual tip (rest offset rotated by
  // the full 3L chain, mesh tip y3-0.0022): was 31.3-37.4mm,
  // tip bone centre at the r31 surface. Thumb excluded: its
  // distal is unchanged and its tip offset is approximate.
  const distalMin = { index: 1e9, middle: 1e9, ring: 1e9,
    pinky: 1e9 };
  const distalLen = Object.fromEntries(
    FINGERS.map(([n, , lens]) => [n, lens[2]]));
  // r369 gear thumb opposition: distal was 42.9-45.3 and
  // virtual tip 59.2-63.0mm; caps below fail on revert.
  let thumbDistalMin = 1e9, thumbDistalMax = 0, thumbTipMax = 0;
  for (const gear of [-1, 1, 2, 3, 4, 5]) {
    const person = { userData: { bones: makeBoneRig(),
      baseHipsY: 0.94, height: 1.76 } };
    for (let i = 0; i <= 240; i++)
      poseDriver(person, 0, Math.min(1, i / 120),
        { t: i / 60, gear });
    const world = worldOf(person.userData.bones);
    const c = gearKnobCentre(gear);
    for (const f of ["index", "middle", "ring", "pinky", "thumb"]) {
      const d = Math.min(segKnob(world, f + "1L", f + "2L", c),
        segKnob(world, f + "2L", f + "3L", c));
      knobSegMin = Math.min(knobSegMin, d);
      knobSegMax = Math.max(knobSegMax, d);
      if (f === "ring") ringKnobMin = Math.min(ringKnobMin, d);
      if (f === "index") indexKnobMax = Math.max(indexKnobMax, d);
      if (f in distalMin || f === "thumb") {
        let v = f === "thumb" ? [0.004, -0.030, 0.009]
          : [0.002, -distalLen[f], 0];
        for (const ce of [...world[f + "3L"].chain].reverse())
          v = rot(ce, v);
        const tip = world[f + "3L"].pos.map((a, k) => a + v[k]);
        let best = 1e9;
        for (let i = 0; i <= 20; i++) {
          const t = i / 20;
          const pp = world[f + "3L"].pos.map((a, k) =>
            a + (tip[k] - a) * t);
          const car = [DRIVE_SEAT.x - pp[0] * SY,
            DRIVE_SEAT.y + pp[1] * SY, DRIVE_SEAT.z - pp[2] * SY];
          best = Math.min(best, Math.hypot(car[0] - c.x,
            car[1] - c.y, car[2] - c.z) * 1000);
        }
        if (f === "thumb") {
          thumbDistalMin = Math.min(thumbDistalMin, best);
          thumbDistalMax = Math.max(thumbDistalMax, best);
          const tc = [DRIVE_SEAT.x - tip[0] * SY,
            DRIVE_SEAT.y + tip[1] * SY, DRIVE_SEAT.z - tip[2] * SY];
          thumbTipMax = Math.max(thumbTipMax, Math.hypot(
            tc[0] - c.x, tc[1] - c.y, tc[2] - c.z) * 1000);
        } else distalMin[f] = Math.min(distalMin[f], best);
      }
    }
  }
  // r367 differential GEAR_GRIP: reverting its rows fails
  // the named ring floor (29.1) and index cap (45.4).
  // r368 opening PIP/DIP for the distal segment trades mid
  // hover (index 43.3, pinky 46.5 gear 1) so hover caps
  // widened 42.5->44 and 46->47.5 declared, while distal
  // floors below fail on revert (was 31.3-32.1 minima).
  check(`ring knob segment RANGE min settled all gears `
    + `(${ringKnobMin.toFixed(1)}mm >= 36.5 floor, was 29.1)`,
    ringKnobMin >= 36.5);
  check(`index knob segment RANGE max settled all gears `
    + `(${indexKnobMax.toFixed(1)}mm <= 44 hover cap r368, was 45.4)`,
    indexKnobMax <= 44);
  check(`gear knob segment min settled all gears `
    + `(${knobSegMin.toFixed(1)}mm >= 36.0, knob radius 31)`,
    knobSegMin >= 36.0);
  check(`gear knob segment max settled all gears `
    + `(${knobSegMax.toFixed(1)}mm <= 47.5 hover cap r368)`,
    knobSegMax <= 47.5);
  for (const [f, floor] of [["index", 34.5], ["middle", 34.5],
      ["ring", 35], ["pinky", 33.5]])
    check(`${f} distal segment RANGE min settled all gears `
      + `(${distalMin[f].toFixed(1)}mm >= ${floor} floor r368)`,
      distalMin[f] >= floor);
  check(`thumb distal segment RANGE settled all gears `
    + `(${thumbDistalMin.toFixed(1)}-${thumbDistalMax.toFixed(1)}mm `
    + `within 39.5-44 r369, was 42.9-45.3)`,
    thumbDistalMin >= 39.5 && thumbDistalMax <= 44);
  check(`thumb virtual tip RANGE max settled all gears `
    + `(${thumbTipMax.toFixed(1)}mm <= 58 cap r369, was 63.0)`,
    thumbTipMax <= 58);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
