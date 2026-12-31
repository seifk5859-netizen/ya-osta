// Run: node tests/drive-pose.test.mjs  (from repo root)
// r181: steering direction contract. steer>0 = LEFT turn; the rim,
// both wrists, chest and head must all turn left (counter-clockwise
// in the driver's view), and the inner hand must land on the gear
// knob in its gate slot. The old pose mirrored every one of these.
import { drivePoseAngles, rimWristCar, gearWristCar, gearKnobPos }
  from "../src/characters/drive-pose.mjs";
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
