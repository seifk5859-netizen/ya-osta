// r217 characters: gear hand actually grasps the knob (FK fingertip
// distance; before: 113-169mm hover at gearT=1), fingers open
// mid-transit and close on knob/wheel, steering direction sign
// (right steer = inner wrist drops, hands follow wheel further),
// and geometry proportions improved at identical triangle counts.
// Run: node tests/r217-chars-gear-grip.test.mjs
import assert from 'node:assert/strict';
import { BONES, buildPersonGeometry, makeBoneRig, FINGERS, poseWalk }
  from '../src/characters/person.mjs';
import { poseDriver, drivePoseAngles, gearKnobPos, DRIVE_SEAT }
  from '../src/characters/drive-pose.mjs';

const idx = Object.fromEntries(BONES.map(([n], i) => [n, i]));
const Rx = a => [[1,0,0],[0,Math.cos(a),-Math.sin(a)],[0,Math.sin(a),Math.cos(a)]];
const Ry = a => [[Math.cos(a),0,Math.sin(a)],[0,1,0],[-Math.sin(a),0,Math.cos(a)]];
const Rz = a => [[Math.cos(a),-Math.sin(a),0],[Math.sin(a),Math.cos(a),0],[0,0,1]];
const mul = (A,B) => A.map(r => B[0].map((_,j) =>
  r[0]*B[0][j] + r[1]*B[1][j] + r[2]*B[2][j]));
const mv = (A,v) => A.map(r => r[0]*v[0] + r[1]*v[1] + r[2]*v[2]);
function fk(bones) {
  const W = {};
  for (const [name, parent, p] of BONES) {
    const e = bones[name].rotation;
    const R = mul(Rx(e.x), mul(Ry(e.y), Rz(e.z)));
    if (!parent) W[name] = { R, t: [bones[name].position.x || 0,
      bones[name].position.y || 0.94, 0] };
    else {
      const pp = BONES[idx[parent]][2];
      const off = [p[0]-pp[0], p[1]-pp[1], p[2]-pp[2]];
      W[name] = { R: mul(W[parent].R, R),
        t: mv(W[parent].R, off).map((v,i) => v + W[parent].t[i]) };
    }
  }
  return W;
}
const SY = 1.76 / 1.72;
const toCar = ([x,y,z]) => [DRIVE_SEAT.x - SY*x,
  DRIVE_SEAT.y + SY*y, DRIVE_SEAT.z - SY*z];
const rig = () => ({ userData: { bones: makeBoneRig(),
  baseHipsY: 0.94, height: 1.76 } });

// --- gear grip: every fingertip wraps the knob at gearT=1 ---
let tipMax = 0, tipSum = 0, tipN = 0;
for (const gear of [-1, 1, 2, 3, 4, 5]) {
  const knob = gearKnobPos(gear), pr = rig();
  poseDriver(pr, -0.8, 1, { t: 0, gear });
  const W = fk(pr.userData.bones);
  for (const [fname,,lens] of FINGERS) {
    const j = W[fname + '3L'];
    const tip = toCar(mv(j.R, [0,-lens[2],0]).map((v,i) => v + j.t[i]));
    const d = Math.hypot(tip[0]-knob.x, tip[1]-knob.y, tip[2]-knob.z);
    tipMax = Math.max(tipMax, d); tipSum += d; tipN++;
    assert.ok(d < 0.060,
      `gear ${gear} ${fname} tip ${(d*1000).toFixed(0)}mm from knob`);
    assert.ok(d > 0.012, `gear ${gear} ${fname} not buried in knob`);
  }
}
console.log(`gear tips mean=${(tipSum/tipN*1000).toFixed(0)}mm ` +
  `max=${(tipMax*1000).toFixed(0)}mm (before r217: 113-169mm)`);

// --- transit: fingers open mid-way, closed at both ends ---
const curlAt = gt => {
  const pr = rig(); poseDriver(pr, 0, gt, { t: 0, gear: 2 });
  return Math.abs(pr.userData.bones.middle2L.rotation.z);
};
assert.ok(curlAt(0.5) < curlAt(0) - 0.15, 'fingers open mid-transit');
assert.ok(curlAt(1) > curlAt(0.5) + 0.15, 'fingers close on knob');

// --- steering direction: right steer (-1) drops inner wrist,
//     left steer (+1) raises it; hands follow wheel further ---
const aR = drivePoseAngles(-1, 0, { t: 0 });
const aL = drivePoseAngles(1, 0, { t: 0 });
const a0 = drivePoseAngles(0, 0, { t: 0 });
assert.ok(aR.wristIn[1] < a0.wristIn[1] - 0.05, 'right=right: inner drops');
assert.ok(aL.wristIn[1] > a0.wristIn[1] + 0.05, 'left=left: inner rises');
assert.ok(Math.abs(aL.handWheel) > 0.90, 'hands follow wheel to 54deg');
assert.ok(Math.sign(aL.handWheel) === Math.sign(aL.wheel),
  'hand/wheel same sign');

// --- proportions at identical triangle budget ---
const g = buildPersonGeometry({});
const low = buildPersonGeometry({ detail: 'low' });
assert.equal(g.triangles, 6030, `high tris unchanged ${g.triangles}`);
assert.equal(low.triangles, 3908, `low tris unchanged ${low.triangles}`);
let maxX = 0, waistX = 0, chestX = 0, forearmX = 0, crotchY = 9;
for (let i = 0; i < g.positions.length; i += 3) {
  const [x, y, z] = [g.positions[i], g.positions[i+1], g.positions[i+2]];
  maxX = Math.max(maxX, Math.abs(x));
  if (y > 1.08 && y < 1.12 && Math.abs(z) < 0.02 && Math.abs(x) < 0.175)
    waistX = Math.max(waistX, Math.abs(x));
  if (y > 1.26 && y < 1.30 && Math.abs(z) < 0.02 && Math.abs(x) < 0.175)
    chestX = Math.max(chestX, Math.abs(x));
  if (y > 1.02 && y < 1.06) forearmX = Math.max(forearmX, Math.abs(x));
  if (Math.abs(x) < 0.02 && z > 0.03 && y > 0.7 && y < 0.95)
    crotchY = Math.min(crotchY, y);
}
assert.ok(maxX * 2 > 0.46 && maxX * 2 < 0.54, `width ${maxX*2}`);
assert.ok(waistX > 0.135, `waist less pinched ${waistX}`);
console.log(`waist=${waistX.toFixed(3)} chest=${chestX.toFixed(3)} forearmX=${forearmX.toFixed(3)} crotchY=${crotchY.toFixed(3)}`);
assert.ok(chestX > waistX + 0.008, 'chest broader than waist');
assert.ok(forearmX > 0.240, `forearm fuller ${forearmX}`);
assert.ok(crotchY > 0.83, `crotch raised ${crotchY}`);

// --- walk: arm swing readable, forearm pronation, no NaN ---
let swingMax = 0;
for (let phase = 0; phase < Math.PI * 2; phase += 0.1) {
  const pr = { userData: { bones: makeBoneRig(), baseHipsY: 0.94 } };
  const b = poseWalk(pr, phase, 1.0, { t: phase });
  swingMax = Math.max(swingMax, Math.abs(b.upperArmL.rotation.x));
  assert.ok(Number.isFinite(b.chest.rotation.z));
  assert.ok(Math.abs(b.forearmL.rotation.y) > 0.05, 'pronation present');
}
assert.ok(swingMax > 0.40 && swingMax <= 0.45, `arm swing ${swingMax}`);

console.log('r217 chars gear-grip PASS');
