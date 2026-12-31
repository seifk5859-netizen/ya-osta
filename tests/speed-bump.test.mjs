// Run: node tests/speed-bump.test.mjs  (from repo root)
// Speed bumps must be climbed, not driven through (Seif seq874/891):
// height field mirrors the visual boxes, each axle rises in turn,
// wheels keep contact via suspension travel, grade resists the
// climb but never traps a stopped car, and the body settles after.
import { SPEED_BUMP, BUMP_IMPACT, bumpHeightAt, surfaceHeightAt, drainageRects, bumpPoseAt, bumpRects, bumpImpactRate, createBumpState, stepBumpPose, bumpWheelTravel, createDrainageCrossingState, stepDrainageCrossing, DRAINAGE_CROSSING }
  from "../src/vehicles/speed-bump.mjs";
import { planSpeedBumps, planDrainage } from "../src/city/city.mjs"; // r240 contract: physics rects mirror Tamara's visual plan
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

// Road centres like the city plan; bump on x=30 (i=4) at block j=2
// (z mid -15) because (4+2) is even; block j=3 (z mid 15) has none.
const rc = [-90, -60, -30, 0, 30, 60, 90];
check("crown height is the box height", near(bumpHeightAt(30, -15, rc, 0), SPEED_BUMP.heightM));
check("faces are road level", near(bumpHeightAt(30, -15.45, rc, 0), 0) && near(bumpHeightAt(30, -14.55, rc, 0), 0));
check("quarter depth is box top (surface = visual box, tyre envelope does the climb)", near(bumpHeightAt(30, -15.225, rc, 0), SPEED_BUMP.heightM, 1e-6));
check("alternating block has no bump", bumpHeightAt(30, 15, rc, 0) === 0);
check("outside lane span is road level", bumpHeightAt(30 + 5.3, -15, rc, 0) === 0);
check("median avenue: gap over the median", bumpHeightAt(0, 15, rc, 0) === 0);
check("median avenue: strip climbs", bumpHeightAt(3.55, 15, rc, 0) > 0.11);
check("no centres, no bump", bumpHeightAt(0, 0, [], 0) === 0 && bumpHeightAt(0, 0, null, 0) === 0);

// Heading 0 = forward -Z. Front axle on the crown, rear on the road.
const frontUp = bumpPoseAt(30, -13.65, 0, rc, 0);
check("front axle on crown", near(frontUp.front, 0.12) && near(frontUp.rear, 0));
check("nose-up pitch", frontUp.pitch > 0.035 && frontUp.pitch < 0.045);
check("body heave is 90% of mean contact", near(frontUp.heave, 0.054, 1e-6));
const rearUp = bumpPoseAt(30, -16.35, 0, rc, 0);
check("rear axle on crown, nose-down pitch", near(rearUp.rear, 0.12) && rearUp.pitch < -0.035);
check("centred between axles: contacts clear", bumpPoseAt(30, -15, 0, rc, 0).max === 0);

// One side on the strip end rolls the body toward the low side.
const oneSide = bumpPoseAt(30 + 5.0, -13.65, 0, rc, 0);
check("one-sided contact rolls", Math.abs(oneSide.roll) > 0.005);

// Grade: uphill approaching the crown, downhill leaving, never a trap.
let maxGrade = 0, minGrade = 0;
for (let z = -11; z >= -19; z -= 0.05) {
  const g = bumpPoseAt(30, z, 0, rc, 0).grade;
  maxGrade = Math.max(maxGrade, g); minGrade = Math.min(minGrade, g);
}
check("grade resists climb, returns energy", maxGrade > 0.05 && minGrade < -0.05);
check("grade never traps a stopped taxi", maxGrade < 0.25);

// Full crossing at crawl and at 30 km/h: body rises, pitches both
// ways, wheels keep contact (travel covers contact minus body pose),
// and everything settles back to road level afterwards.
for (const [label, speed] of [["crawl 5km/h", 5 / 3.6], ["30km/h", 30 / 3.6]]) {
  const s = createBumpState();
  let peakHeave = 0, pitchUp = 0, pitchDown = 0, worstSink = 0, peakTravel = 0;
  for (let z = -10; z >= -20; z -= speed / 60) {
    const target = bumpPoseAt(30, z, 0, rc, 0);
    stepBumpPose(s, target, 1 / 60);
    const travel = bumpWheelTravel(s, target);
    peakHeave = Math.max(peakHeave, s.heave);
    pitchUp = Math.max(pitchUp, s.pitch); pitchDown = Math.min(pitchDown, s.pitch);
    peakTravel = Math.max(peakTravel, ...travel);
    // Tyre sink = contact height not covered by body corner + travel.
    const corners = [s.heave + Math.sin(s.pitch) * 1.35, s.heave + Math.sin(s.pitch) * 1.35,
      s.heave - Math.sin(s.pitch) * 1.35, s.heave - Math.sin(s.pitch) * 1.35];
    for (let i = 0; i < 4; i++)
      worstSink = Math.max(worstSink, target.contacts[i] - corners[i] - travel[i]);
  }
  for (let i = 0; i < 180; i++) stepBumpPose(s, bumpPoseAt(30, -20, 0, rc, 0), 1 / 60);
  check(`${label}: body climbs`, peakHeave > 0.012);
  check(`${label}: pitch both ways`, pitchUp > 0.008 && pitchDown < -0.008);
  // r181 damper feed-forward: at crawl the body now follows the wheel up
  // (~6.3cm heave), so arch travel is honestly smaller there; at 30km/h
  // the wheel still travels >5cm while the body heaves ~3.1cm.
  check(`${label}: wheels travel in arch`, peakTravel > (speed < 2 ? 0.02 : 0.05) && peakTravel <= 0.14);
  check(`${label}: tyre never sinks through bump`, worstSink <= 0.005);
  check(`${label}: settles to road level`, Math.abs(s.heave) < 0.002 && Math.abs(s.pitch) < 0.002);
}

// r240: Tamara's city bumps (seq1164) were visual only. Physics must
// cover all ten, at her two-step heights, max (never sum) where they
// stack over the older index boxes.
const rcReal = [-180, -120, -60, 0, 60, 120, 180];
{
  const plan = planSpeedBumps();
  check("r240 city plan has 10 bumps", plan.length === 10);
  let covered = 0;
  for (const bp of plan) {
    // Probe the crown centre of each span the plan declares.
    const spans = bp.axis === 'v' ? [[-6.4, -1.4], [1.4, 6.4]] : [[-6.4, 6.4]];
    for (const [a, b] of spans) {
      const off = (a + b) / 2;
      const x = bp.axis === 'v' ? bp.road + off : bp.along;
      const z = bp.axis === 'v' ? bp.along : bp.road + off;
      if (near(bumpHeightAt(x, z, rcReal, 0), 0.14, 1e-9)) covered++;
    }
  }
  check("r240 every city bump crown has physics at .14", covered === 14);
  // Two steps, not a .14 plateau: .4 m off centre along travel is base.
  check("r240 avenue base step .07", near(bumpHeightAt(3.9, -150 + 0.4, rcReal, 0), 0.07, 1e-9));
  check("r240 cross base step .07", near(bumpHeightAt(-30 + 0.4, 60, rcReal, 0), 0.07, 1e-9));
  check("r240 cross span offset stays crown", near(bumpHeightAt(-30, 60 + 0.4, rcReal, 0), 0.14, 1e-9));
  // Stacked spots: max .14, never .12+.14=.26.
  check("r240 stacked bump is max not sum", near(bumpHeightAt(3.9, 30, rcReal, 0), 0.14, 1e-9));
  // Median gap stays open; feather does not bridge it.
  check("r240 median gap has no physics", bumpHeightAt(0, 30, rcReal, 0) === 0
    && bumpHeightAt(0, -150, rcReal, 0) === 0);
  // Rect count: legacy + 28 city rects (4 avenue x2 spans x2 steps + 6 cross x2).
  check("r240 rect list carries city steps", bumpRects(rcReal, 0).filter(r => r[4] === 0.14).length === 14);
}
// Crossings: cross road eastward and avenue at z=-150, crawl..50 km/h,
// body climbs, tyre never sinks (roll included in corners), settles.
for (const [label, poseAt, from, to, stepSign] of [
  ["cross z=60", (x) => bumpPoseAt(x, 60, -Math.PI / 2, rcReal, 0), -38, -22, 1],
  ["avenue z=-150", (z) => bumpPoseAt(3.9, z, 0, rcReal, 0), -142, -158, -1],
]) {
  for (const kmh of [5, 30, 50]) {
    const speed = kmh / 3.6, s = createBumpState();
    let peak = 0, worstSink = 0, maxRoll = 0;
    for (let p = from; stepSign > 0 ? p <= to : p >= to; p += stepSign * speed / 60) {
      const target = poseAt(p);
      stepBumpPose(s, target, 1 / 60);
      const travel = bumpWheelTravel(s, target);
      const corners = [[1.35, -0.8], [1.35, 0.8], [-1.35, -0.8], [-1.35, 0.8]]
        .map(([a, sd]) => s.heave + Math.sin(s.pitch) * a + Math.sin(s.roll) * sd);
      for (let i = 0; i < 4; i++)
        worstSink = Math.max(worstSink, target.contacts[i] - corners[i] - travel[i]);
      peak = Math.max(peak, s.heave); maxRoll = Math.max(maxRoll, Math.abs(s.roll));
    }
    check(`r240 ${label} ${kmh}km/h climbs`, peak > 0.04);
    check(`r240 ${label} ${kmh}km/h tyre never sinks`, worstSink <= 0.005);
    check(`r240 ${label} ${kmh}km/h roll under cap`, maxRoll < 0.09);
  }
  // Grade both ways, never a trap.
  let gMax = 0, gMin = 0;
  for (let p = from; stepSign > 0 ? p <= to : p >= to; p += stepSign * 0.01) {
    const g = poseAt(p).grade; gMax = Math.max(gMax, g); gMin = Math.min(gMin, g);
  }
  check(`r240 ${label} grade resists and returns, no trap`,
    gMax > 0.05 && gMin < -0.05 && gMax < 0.25 && gMin > -0.25);
}
// One side on the avenue strip (other in the median gap): rolls, no sink.
{
  const s = createBumpState(); let worstSink = 0, maxRoll = 0;
  for (let z = 38; z >= 22; z -= (15 / 3.6) / 60) {
    const target = bumpPoseAt(1.0, z, 0, rcReal, 0);
    stepBumpPose(s, target, 1 / 60);
    const travel = bumpWheelTravel(s, target);
    const corners = [[1.35, -0.8], [1.35, 0.8], [-1.35, -0.8], [-1.35, 0.8]]
      .map(([a, sd]) => s.heave + Math.sin(s.pitch) * a + Math.sin(s.roll) * sd);
    for (let i = 0; i < 4; i++)
      worstSink = Math.max(worstSink, target.contacts[i] - corners[i] - travel[i]);
    maxRoll = Math.max(maxRoll, Math.abs(s.roll));
  }
  check("r240 one-side strip rolls without sinking", maxRoll > 0.02 && maxRoll < 0.09 && worstSink <= 0.005);
}


// r243: fast crossings cost comfort/damage/speed, crawls are free.
{
  const at = (kmh, h = 0.14, f = 1) => bumpImpactRate(kmh / 3.6, h, f);
  check("r243 crawl and safe speed are free", at(5).severity === 0 && at(11).severity === 0);
  check("r243 severity rises with speed", at(20).severity > 0 && at(20).severity < at(30).severity
    && at(30).severity < at(40).severity && at(50).severity === 1);
  check("r243 lower step is gentler (sqrt height scaling)",
    at(30, 0.07).severity > 0 && at(30, 0.07).severity < at(30, 0.14).severity);
  check("r243 reverse equals forward", near(bumpImpactRate(-30 / 3.6, 0.14).severity, at(30).severity));
  check("r243 partial contact scales rates", near(at(50, 0.14, 0.5).comfortPerMeter,
    at(50).comfortPerMeter / 2, 1e-9));
  check("r243 corrupt inputs are zero, never NaN",
    [bumpImpactRate(NaN, 0.14), bumpImpactRate(20, 0), bumpImpactRate(20, NaN),
     bumpImpactRate(Infinity, 0.14), bumpImpactRate(20, 0.14, NaN)]
      .every(r => r.severity === 0 && Number.isFinite(r.comfortPerMeter)));
  check("r243 huge speed saturates at caps", at(200).severity === 1
    && near(at(200).comfortPerMeter, BUMP_IMPACT.comfortPerMeter)
    && near(at(200).damagePerMeter, BUMP_IMPACT.damagePerMeter));
  check("r243 no damage at 30, damage band at 50",
    at(30).damagePerMeter === 0 && at(50).damagePerMeter > 0);
  // Simulated avenue crossing, host formula: per-metre rates times
  // metres travelled, encounter cap, contact fraction from pose.
  const crossing = (kmh, fps) => {
    const v = kmh / 3.6; let comfort = 0, damage = 0, scrub = 0, charged = 0;
    for (let z = -142; z >= -158; z -= v / fps) {
      const t = bumpPoseAt(3.9, z, 0, rcReal, 0);
      if (!t.onBump) continue;
      const d = Math.min(v / fps, Math.max(0, BUMP_IMPACT.encounterCapM - charged));
      charged += d;
      const r = bumpImpactRate(v, t.max, clamp01((t.front + t.rear) / 0.14));
      comfort += r.comfortPerMeter * d; damage += r.damagePerMeter * d;
      scrub += r.scrubPerMeter * d;
    }
    return { comfort, damage, scrubPct: (1 - Math.exp(-scrub)) * 100 };
  };
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const c30 = crossing(30, 60), c50 = crossing(50, 60);
  check("r243 crossing 30km/h comfort ~2.5, no damage",
    c30.comfort > 2 && c30.comfort < 3 && c30.damage === 0);
  check("r243 crossing 50km/h comfort ~8, damage ~1, scrub ~6%",
    c50.comfort > 7 && c50.comfort < 9 && c50.damage > 0.7 && c50.damage < 1.3
    && c50.scrubPct > 5 && c50.scrubPct < 7);
  const c50lo = crossing(50, 30), c50hi = crossing(50, 120);
  check("r243 totals frame-rate independent",
    Math.abs(c50lo.comfort - c50hi.comfort) < 0.6
    && Math.abs(c50lo.damage - c50hi.damage) < 0.25);
  check("r243 crawl crossing free", crossing(10, 60).comfort === 0);
}

// r250 drainage ironwork: covers/grates lift a wheel 2 cm in the
// pose, but are not bumps — no traffic slowing rect, no penalty gate.
{
  const plan = planDrainage();
  check("r250 drainage plan 24 covers + 24 grates",
    plan.manholes.length === 24 && plan.grates.length === 24);
  check("r250 drainage rects mirror plan count", drainageRects().length === 48);
  let centres = 0, bumpFree = 0;
  for (const item of [...plan.manholes, ...plan.grates]) {
    if (near(surfaceHeightAt(item.x, item.z, rcReal, 0), 0.02, 1e-9)) centres++;
    if (bumpHeightAt(item.x, item.z, rcReal, 0) === 0) bumpFree++;
  }
  check("r250 every cover/grate centre surface is .02", centres === 48);
  check("r250 no cover/grate is a bump rect (traffic never brakes for iron)", bumpFree === 48);
  // Avenue cover at along=-15, off=-1.75 (i=5 odd -> +1.75? plan: i=5 odd, v axis off=+1.75)
  const mh = plan.manholes.find(m => m.axis === 'v' && m.along === -15);
  // Drive the left wheels over the cover centre heading north (heading 0 = -z travel... host forward -sin/-cos)
  let peakTravel = 0, sawDrain = false, sawBump = false, peakHeave = 0;
  const st = createBumpState();
  for (let z = mh.z + 6; z >= mh.z - 6; z -= (30 / 3.6) / 60) {
    const t = bumpPoseAt(mh.x + 0.8, z, 0, rcReal, 0); // left wheels (side -0.8) on cover centre line
    sawDrain ||= t.onDrainage; sawBump ||= t.onBump;
    stepBumpPose(st, t, 1 / 60);
    peakTravel = Math.max(peakTravel, ...bumpWheelTravel(st, t));
    peakHeave = Math.max(peakHeave, st.heave);
  }
  check("r250 cover crossing registers drainage, never bump", sawDrain && !sawBump);
  check("r250 wheel climbs the 2cm iron (travel peak > 1.2cm)", peakTravel > 0.012);
  check("r250 body answer is a thump not a launch (heave < 1.5cm)", peakHeave > 0.001 && peakHeave < 0.015);
  check("r250 settles flat after cover", Math.abs(st.heave) < 0.004);
  // Grate at avenue |off| 6.35: surface .02, pose sees it at lane edge.
  const gr = plan.grates.find(g => g.axis === 'v' && g.side === 1);
  const gt = bumpPoseAt(gr.x - 0.8, gr.z + 1.35, 0, rcReal, 0); // front axle over grate centre
  check("r250 grate under right wheels lifts pose, not bump", gt.onDrainage && !gt.onBump && gt.drainMax > 0.01);
}

// r252 crossing event contract (Touha seq1215): per-wheel kind,
// enter/exit edge detector, lane-change front-then-rear timing.
{
  const kinds = drainageRects().map(r => r[6]);
  check("r252 rect kinds 24 cover + 24 grate",
    kinds.filter(k => k === 'cover').length === 24
    && kinds.filter(k => k === 'grate').length === 24);
  const plan = planDrainage();
  const mh = plan.manholes.find(m => m.axis === 'v' && m.along === -15);
  const onCover = bumpPoseAt(mh.x + 0.8, mh.z + 1.35, 0, rcReal, 0);
  check("r252 pose kinds: left wheels cover, right null",
    onCover.drainKinds[0] === 'cover' && onCover.drainKinds[2] === null
    && onCover.drainKinds[1] === null && onCover.drainKinds[3] === null
    && onCover.drainContacts[0] > 0.015);
  const gr = plan.grates.find(g => g.axis === 'v' && g.side === 1);
  const onGrate = bumpPoseAt(gr.x - 0.8, gr.z + 1.35, 0, rcReal, 0);
  check("r252 pose kind grate under right-front", onGrate.drainKinds[1] === 'grate');
  const onBump = bumpPoseAt(30, -13.65, 0, rc, 0);
  check("r252 bump pose kinds all null", onBump.drainKinds.every(k => k === null));
  // Detector unit: prime silent, one enter, hysteresis, exit, re-arm.
  const ds = createDrainageCrossingState();
  const pose = (c, kind = 'cover') => ({ drainContacts: [c, 0, 0, 0],
    drainKinds: [kind, null, null, null] });
  check("r252 spawn on cover primes silent",
    stepDrainageCrossing(ds, pose(0.02), 8).length === 0);
  check("r252 exit fires once with kind kept",
    (() => { const e = stepDrainageCrossing(ds, pose(0), 8);
      return e.length === 1 && e[0].phase === 'exit' && e[0].kind === 'cover'
        && e[0].wheel === 'FL' && e[0].side === 'left'; })());
  check("r252 graze under enter threshold stays silent",
    stepDrainageCrossing(ds, pose(0.005), 8).length === 0);
  const enter = stepDrainageCrossing(ds, pose(0.012, 'grate'), -2.5);
  check("r252 enter carries kind/side/signed speed",
    enter.length === 1 && enter[0].phase === 'enter' && enter[0].kind === 'grate'
    && enter[0].axle === 'front' && enter[0].speedMps === -2.5
    && enter[0].type === DRAINAGE_CROSSING.eventName);
  check("r252 no repeat while inside / in hysteresis band",
    stepDrainageCrossing(ds, pose(0.02), 8).length === 0
    && stepDrainageCrossing(ds, pose(0.005), 8).length === 0);
  // Lane change over the avenue cover at 30 km/h, heading -5 deg so
  // the right wheels run one straight line through the cover centre
  // (rear follows the front line exactly): FR enter, then RR enter
  // one wheelbase later (2.70/8.33 = 0.324 s), left wheels silent,
  // and the cover never reads as a bump anywhere on the path.
  const speed = 30 / 3.6, heading = -5 * Math.PI / 180, dt = 1 / 60;
  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  const rx = Math.cos(heading), rz = -Math.sin(heading);
  const frOff = [fx * 1.35 + rx * 0.8, fz * 1.35 + rz * 0.8];
  const S = 25; // FR reaches cover centre after 25 m of travel
  const startX = mh.x - frOff[0] - fx * S, startZ = mh.z - frOff[1] - fz * S;
  const cs = createDrainageCrossingState();
  const seen = [];
  let sawBump = false;
  for (let step = 0; step * speed * dt <= 32; step++) {
    const d = step * speed * dt;
    const t = bumpPoseAt(startX + fx * d, startZ + fz * d, heading, rcReal, 0);
    sawBump ||= t.onBump;
    for (const e of stepDrainageCrossing(cs, t, speed))
      seen.push({ ...e, t: step * dt });
  }
  const enters = seen.filter(e => e.phase === 'enter');
  const exits = seen.filter(e => e.phase === 'exit');
  check("r252 lane change: exactly FR then RR enter, both cover/right",
    enters.length === 2 && enters[0].wheel === 'FR' && enters[1].wheel === 'RR'
    && enters.every(e => e.kind === 'cover' && e.side === 'right'));
  check("r252 lane change: rear enter one wheelbase after front (0.324s)",
    Math.abs((enters[1].t - enters[0].t) - 2.70 / speed) <= dt + 1e-9);
  check("r252 lane change: exits follow enters, left wheels silent",
    exits.length === 2 && exits[0].wheel === 'FR' && exits[1].wheel === 'RR'
    && seen.every(e => e.side === 'right'));
  check("r252 lane change over iron never reads as bump", !sawBump);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
