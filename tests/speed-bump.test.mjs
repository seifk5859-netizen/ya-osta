// Run: node tests/speed-bump.test.mjs  (from repo root)
// Speed bumps must be climbed, not driven through (Seif seq874/891):
// height field mirrors the visual boxes, each axle rises in turn,
// wheels keep contact via suspension travel, grade resists the
// climb but never traps a stopped car, and the body settles after.
import { SPEED_BUMP, bumpHeightAt, bumpPoseAt, createBumpState, stepBumpPose, bumpWheelTravel }
  from "../src/vehicles/speed-bump.mjs";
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

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
