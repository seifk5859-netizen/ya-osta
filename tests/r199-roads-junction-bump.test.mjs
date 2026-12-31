// r199 roads slice: readable junction (yellow box + bigger signal
// heads with white border) and a speed bump the car actually climbs
// (trapezoid profile matching the flat-top visual box + tyre
// envelope), with advance warning bars before every bump.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planJunctionBoxes, planBumpWarnings, planMainStreetMarkings, ZEBRA }
  from '../src/roads/markings.mjs';
import { SIGNAL, MAST, planTrafficSignals } from '../src/roads/signals.mjs';
import { SPEED_BUMP, bumpHeightAt, bumpPoseAt, createBumpState, stepBumpPose, bumpWheelTravel }
  from '../src/vehicles/speed-bump.mjs';

const RC = [-180, -120, -60, 0, 60, 120, 180];

test('junction boxes: 25 interior, clear of zebra band and stop lines', () => {
  const boxes = planJunctionBoxes(RC);
  assert.equal(boxes.length, 25 * 11); // 4 border + 7 diagonal hatch
  for (const b of boxes) {
    // every paint corner stays inside |offset| < zebra inner edge 7.3
    // relative to its junction centre (nearest multiple of 60)
    const jx = Math.round(b.x / 60) * 60, jz = Math.round(b.z / 60) * 60;
    const c = Math.cos(b.ry), s = Math.sin(b.ry);
    for (const [lx, lz] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      const wx = b.x + (lx * b.sx / 2) * c - (lz * b.sz / 2) * s;
      const wz = b.z + (lx * b.sx / 2) * s + (lz * b.sz / 2) * c;
      assert.ok(Math.abs(wx - jx) < ZEBRA.bandInner && Math.abs(wz - jz) < ZEBRA.bandInner,
        `box paint reaches zebra ${JSON.stringify(b)}`);
    }
    assert.equal(b.kind, 'curb-yellow'); // host yellow paint kind
    assert.ok(b.shade > 0.4 && b.shade <= 1);
  }
  // no box at edge junctions (no signal there)
  assert.ok(!boxes.some(b => Math.abs(b.x) > 127 || Math.abs(b.z) > 127));
});

test('bump warnings: bars before every bump strip, none on zebra/dash centre', () => {
  const bars = planBumpWarnings(RC);
  // 18 normal bumps x2 sides x2 distances x2 halves + 3 avenue x2x2x2 strips
  assert.equal(bars.length, 168);
  for (const b of bars) {
    // mid-block only: far from any junction centre along z
    const dz = Math.min(...RC.map(c => Math.abs(b.z - c)));
    assert.ok(dz > 20, `warning bar near junction ${JSON.stringify(b)}`);
    // ends before edge line 5.85 from road centre
    const dx = Math.min(...RC.map(c => Math.abs(b.x - c))) + b.sx / 2;
    assert.ok(dx < 5.85, `warning bar crosses edge line ${JSON.stringify(b)}`);
  }
  // deterministic, no rnd
  assert.deepEqual(planBumpWarnings(RC), bars);
  assert.deepEqual(planJunctionBoxes(RC), planJunctionBoxes(RC));
});

test('paint budget: boxes+warnings are paint instances only', async () => {
  const { planMedian } = await import('../src/roads/median.mjs');
  const p = planMainStreetMarkings(RC, 14, 60, planMedian(RC).segments);
  // 4712 (r198, with median segments) + 275 box + 168 warnings
  assert.equal(p.paint.length, 4712 + 275 + 168);
});

test('signal heads bigger and readable, clearance kept', () => {
  assert.ok(SIGNAL.lensRadius >= 0.17, 'lens ' + SIGNAL.lensRadius);
  assert.ok(SIGNAL.headH >= 1.08 && SIGNAL.headW >= 0.42);
  assert.ok(SIGNAL.borderPlate >= 0.1, 'white border plate');
  // lenses fit inside housing
  assert.ok(SIGNAL.lensPitch + SIGNAL.lensRadius <= SIGNAL.headH / 2 + 1e-9);
  assert.ok(MAST.hangClearance >= 4.3, 'clearance ' + MAST.hangClearance);
  assert.ok(SIGNAL.poleHeight > MAST.armY);
  const { heads } = planTrafficSignals(RC, { mode: 'interior' });
  assert.equal(heads.length, 100);
});

test('bump surface is the drawn flat-top box', () => {
  // bump on x=60 (i=4), block j=2 mid z=-30
  assert.equal(bumpHeightAt(60, -30, RC, 0), SPEED_BUMP.heightM);
  assert.equal(bumpHeightAt(60, -30.3, RC, 0), SPEED_BUMP.heightM);
  assert.equal(bumpHeightAt(60, -29.7, RC, 0), SPEED_BUMP.heightM);
  assert.equal(bumpHeightAt(60, -30.45, RC, 0), 0); // face plane
  assert.equal(bumpHeightAt(60, -29.55, RC, 0), 0);
});

test('tyre envelope: wheel arcs the corner, never penetrates the box', () => {
  const R = SPEED_BUMP.tyreRadiusM;
  let worstPen = 0, prevLift = null, maxStep = 0;
  for (let dz = 1.2; dz >= -1.2; dz -= 0.01) {
    const t = bumpPoseAt(56.6, -30 + dz + 1.35, 0, RC, 0);
    const lift = t.front;
    // distance from wheel centre (dz, R+lift) to box rect
    // [-0.45,0.45]x[0,0.12]; penetration = R - distance
    const cx = Math.max(-0.45, Math.min(0.45, dz));
    const cy = Math.max(0, Math.min(SPEED_BUMP.heightM, R + lift));
    const dist = Math.hypot(dz - cx, R + lift - cy);
    worstPen = Math.max(worstPen, R - dist);
    if (prevLift !== null) maxStep = Math.max(maxStep, Math.abs(lift - prevLift));
    prevLift = lift;
  }
  assert.ok(worstPen < 0.015, `worst tyre/box penetration ${(worstPen * 100).toFixed(1)}cm`);
  assert.ok(maxStep < 0.025, `contact lift step per 1cm travel ${maxStep}`);
  // contact starts lifting before centre reaches the face (dz=0.45)
  const early = bumpPoseAt(56.6, -30 + 0.6 + 1.35, 0, RC, 0);
  assert.ok(early.front > 0.01, 'envelope lifts early ' + early.front);
  // full height across the whole top
  for (const dz of [-0.4, -0.2, 0, 0.2, 0.4]) {
    const t = bumpPoseAt(56.6, -30 + dz + 1.35, 0, RC, 0);
    assert.ok(Math.abs(t.front - SPEED_BUMP.heightM) < 1e-9, `top lift at ${dz}`);
  }
});

test('crossing: body climbs visibly at 15 and 30 km/h, settles, grade safe', () => {
  for (const [kmh, minHeave, minPitch] of [[15, 0.058, 0.042], [30, 0.047, 0.035]]) {
    const v = kmh / 3.6, s = createBumpState();
    let peakHeave = 0, peakPitch = 0, maxGrade = 0, worstSink = 0;
    for (let z = -22; z >= -38; z -= v / 120) {
      const t = bumpPoseAt(56.6, z, 0, RC, 0);
      stepBumpPose(s, t, 1 / 120);
      const travel = bumpWheelTravel(s, t);
      peakHeave = Math.max(peakHeave, s.heave);
      peakPitch = Math.max(peakPitch, Math.abs(s.pitch));
      maxGrade = Math.max(maxGrade, Math.abs(t.grade));
      const corners = [1.35, 1.35, -1.35, -1.35].map(a => s.heave + Math.sin(s.pitch) * a);
      for (let i = 0; i < 4; i++)
        worstSink = Math.max(worstSink, t.contacts[i] - corners[i] - travel[i]);
    }
    assert.ok(peakHeave > minHeave, `${kmh}km/h heave ${(peakHeave * 100).toFixed(1)}cm`);
    assert.ok(peakPitch > minPitch, `${kmh}km/h pitch ${(peakPitch * 57.3).toFixed(2)}deg`);
    assert.ok(maxGrade < 0.25, 'grade never traps ' + maxGrade);
    assert.ok(worstSink <= 0.005, 'tyre keeps contact, sink ' + worstSink);
    for (let i = 0; i < 240; i++) stepBumpPose(s, bumpPoseAt(56.6, -38, 0, RC, 0), 1 / 120);
    assert.ok(Math.abs(s.heave) < 0.002 && Math.abs(s.pitch) < 0.002, 'settles');
  }
});
