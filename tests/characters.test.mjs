import assert from 'node:assert/strict';
import { BONES, buildPersonGeometry, makeBoneRig, poseWalk, poseIdle, poseWave } from '../src/characters/person.mjs';

const g = buildPersonGeometry({ shirt: 0x1565c0, pants: 0x263238, skin: 0xc68863 });
const low = buildPersonGeometry({ detail: 'low', hijab: 0x880e4f });

function bounds(geo) {
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (let i = 0; i < geo.positions.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], geo.positions[i + a]);
      max[a] = Math.max(max[a], geo.positions[i + a]);
    }
  }
  return { min, max };
}

const b = bounds(g);
assert.ok(b.max[1] > 1.70 && b.max[1] < 1.74, `height ${b.max[1]}`);
assert.ok(b.min[1] >= -0.001 && b.min[1] < 0.01, `feet on ground ${b.min[1]}`);
const width = b.max[0] - b.min[0];
assert.ok(width > 0.50 && width < 0.58, `shoulder/arm width ${width}`);
const depth = b.max[2] - b.min[2];
assert.ok(depth > 0.24 && depth < 0.34, `depth incl. feet ${depth}`);

/* شبكة واحدة سليمة: مؤشرات داخل النطاق، لا NaN، مثلثات ضمن الميزانية */
for (const geo of [g, low]) {
  assert.ok(geo.triangles > 800 && geo.triangles < 6500, `triangles ${geo.triangles}`);
  for (const v of geo.positions) assert.ok(Number.isFinite(v));
  for (const i of geo.indices) assert.ok(i < geo.vertices, `index ${i}`);
  /* أوزان الجلد: مجموعها 1، تأثيران كحد أقصى، عظام موجودة */
  for (let i = 0; i < geo.skinWeights.length; i += 4) {
    const sum = geo.skinWeights[i] + geo.skinWeights[i + 1] + geo.skinWeights[i + 2] + geo.skinWeights[i + 3];
    assert.ok(Math.abs(sum - 1) < 1e-5, `weight sum ${sum}`);
    assert.equal(geo.skinWeights[i + 2] + geo.skinWeights[i + 3], 0);
    assert.ok(geo.skinIndices[i] < BONES.length && geo.skinIndices[i + 1] < BONES.length);
  }
  /* أنصاف الأقطار وحدة الطول */
  for (let i = 0; i < geo.normals.length; i += 3) {
    const l = Math.hypot(geo.normals[i], geo.normals[i + 1], geo.normals[i + 2]);
    assert.ok(Math.abs(l - 1) < 1e-4, `normal length ${l}`);
  }
}
assert.ok(low.triangles < g.triangles, 'low detail is cheaper');

/* مفاصل قريبة من الجسم: الكتف داخل عرض الجذع + الدالية، لا فجوة */
const joint = Object.fromEntries(BONES.map(([n, , p]) => [n, p]));
assert.ok(Math.abs(joint.upperArmL[0]) <= 0.21, 'shoulder joint close to torso');
assert.ok(Math.abs(joint.thighL[0]) <= 0.10, 'hip joint inside pelvis');
assert.ok(Math.abs(joint.upperArmL[1] - joint.forearmL[1] - 0.29) < 0.01, 'upper arm 0.29m');
assert.ok(Math.abs(joint.forearmL[1] - joint.handL[1] - 0.26) < 0.01, 'forearm 0.26m');
assert.ok(Math.abs(joint.thighL[1] - joint.shinL[1] - 0.43) < 0.01, 'thigh 0.43m');
assert.ok(BONES.length <= 24, `bones ${BONES.length}`);

/* ألوان: قميص وبنطلون وبشرة وحجاب موجودة فعلًا في الشبكة */
function hasColor(geo, hex) {
  const c = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  for (let i = 0; i < geo.colors.length; i += 3) {
    if (Math.abs(geo.colors[i] - c[0]) < 0.01 && Math.abs(geo.colors[i + 1] - c[1]) < 0.01 &&
        Math.abs(geo.colors[i + 2] - c[2]) < 0.01) return true;
  }
  return false;
}
assert.ok(hasColor(g, 0x1565c0) && hasColor(g, 0x263238) && hasColor(g, 0xc68863));
assert.ok(hasColor(low, 0x880e4f), 'hijab color present');

/* الحركات ضمن حدود بشرية والركبة لا تنثني للخلف */
const person = { userData: { bones: makeBoneRig(), baseHipsY: 0.94 } };
for (let phase = 0; phase < Math.PI * 2; phase += 0.2) {
  const bones = poseWalk(person, phase);
  assert.ok(Math.abs(bones.thighL.rotation.x) <= 0.40, 'thigh swing');
  assert.ok(Math.abs(bones.upperArmL.rotation.x) <= 0.32, 'arm swing');
  assert.ok(bones.shinL.rotation.x >= 0 && bones.shinL.rotation.x <= 0.95, 'knee bends one way');
  assert.ok(bones.shinR.rotation.x >= 0 && bones.shinR.rotation.x <= 0.95, 'knee bends one way');
  assert.ok(bones.hips.position.y > 0.90 && bones.hips.position.y < 0.96, 'hip bob');
}
const idle = poseIdle(person, 1);
assert.ok(Math.abs(idle.upperArmL.rotation.z) < 0.15, 'idle arms rest by the body');
const wave = poseWave(person, 0.5);
assert.ok(wave.upperArmR.rotation.z > 2.4, 'wave arm raised overhead');

console.log(`characters PASS height=${b.max[1].toFixed(3)} width=${width.toFixed(3)} ` +
  `triangles high=${g.triangles} low=${low.triangles} vertices=${g.vertices} bones=${BONES.length}`);
