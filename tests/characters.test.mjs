import assert from 'node:assert/strict';
import { BONES, buildPersonGeometry, makeBoneRig, poseWalk, poseIdle, poseWave, walkAmpForSpeed, FINGERS,
  poseSit, poseTea, posePhone, poseArmsCrossed, poseMotorcycle, walkCycleFor, poseDoorSettle, applyDoorSettle, gazeAt,
  PHONE, PHONE_MOUNT, buildPhoneGeometry, PERSON_ATLAS,
  loadPersonAtlas, schedulePersonAtlas } from '../src/characters/person.mjs';
import { readFileSync, statSync } from 'node:fs';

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
assert.ok(width > 0.46 && width < 0.54, `shoulder/arm width ${width}`);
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
    assert.ok(geo.skinWeights[i + 3] === 0, 'ثلاثة تأثيرات كحد أقصى (انسدال الجلابية)');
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
assert.equal(BONES.length, 50, `bones ${BONES.length}`); // 17 جسم + 15/يد عقلات seq432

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
  assert.ok(Math.abs(bones.thighL.rotation.x) <= 0.55, 'thigh swing'); // ثني أمامي 0.53 لخطوة أطول (09:57)
  assert.ok(Math.abs(bones.upperArmL.rotation.x) <= 0.45, 'arm swing'); // أرجحة أوسع (08:57)
  assert.ok(bones.shinL.rotation.x >= 0 && bones.shinL.rotation.x <= 0.95, 'knee bends one way');
  assert.ok(bones.shinR.rotation.x >= 0 && bones.shinR.rotation.x <= 0.95, 'knee bends one way');
  assert.ok(bones.hips.position.y > 0.90 && bones.hips.position.y < 0.96, 'hip bob');
}
const idle = poseIdle(person, 1);
assert.ok(Math.abs(idle.upperArmL.rotation.z) < 0.15, 'idle arms rest by the body');
const wave = poseWave(person, 0.5);
assert.ok(wave.upperArmR.rotation.z > 2.2, 'wave arm raised overhead');

/* أوضاع الجلوس/الشاي/الموبايل/التقاطع: FK بنفس اتفاق THREE
   (Euler XYZ يعني R=Rx*Ry*Rz) وفحص مواضع المفاصل فعليًا */
const boneIdx = Object.fromEntries(BONES.map(([n], i) => [n, i]));
function fk(bones) {
  const rot = e => {
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(e.x), Math.sin(e.x), Math.cos(e.y),
      Math.sin(e.y), Math.cos(e.z), Math.sin(e.z)];
    const mul = (A, B) => A.map(r => B[0].map((_, j) => r[0]*B[0][j] + r[1]*B[1][j] + r[2]*B[2][j]));
    return mul([[1,0,0],[0,cx,-sx],[0,sx,cx]],
      mul([[cy,0,sy],[0,1,0],[-sy,0,cy]], [[cz,-sz,0],[sz,cz,0],[0,0,1]]));
  };
  const world = {};
  for (const [name, parent, p] of BONES) {
    const pp = parent ? BONES[boneIdx[parent]][2] : [0, 0, 0];
    const local = name === 'hips' ? [0, bones.hips.position.y, 0]
      : [p[0]-pp[0], p[1]-pp[1], p[2]-pp[2]];
    const R = rot(bones[name].rotation);
    if (!parent) world[name] = { R, t: local };
    else {
      const W = world[parent];
      const t = W.R.map(r => r[0]*local[0] + r[1]*local[1] + r[2]*local[2])
        .map((v, i) => v + W.t[i]);
      world[name] = { R: W.R.map(r => R[0].map((_, j) => r[0]*R[0][j] + r[1]*R[1][j] + r[2]*R[2][j])), t };
    }
  }
  return world;
}
const rig = () => ({ userData: { bones: makeBoneRig(), baseHipsY: 0.94 } });

for (const seatHeight of [0.32, 0.45, 0.58]) {
  const w = fk(poseSit(rig(), 1, { seatHeight }));
  assert.ok(Math.abs(w.hips.t[1] - (seatHeight + 0.135)) < 0.01, 'حوض فوق الكرسي بغوص وسادة 5مم (08:57)');
  for (const side of ['L', 'R']) {
    assert.ok(w[`foot${side}`].t[1] > 0.05 && w[`foot${side}`].t[1] < 0.11,
      `كاحل ${side} على الأرض عند كرسي ${seatHeight}: ${w[`foot${side}`].t[1]}`);
    assert.ok(w[`shin${side}`].t[2] > 0.36, 'ركبة أمام الحوض');
    assert.ok(Math.abs(w[`foot${side}`].t[2] - w[`shin${side}`].t[2]) < 0.10, 'ساق شبه عمودية');
  }
}
{ // مدخلات فاسدة لا تسمّم الوضع، والانتقال sit->idle يعيد الحوض
  const p = rig();
  const w = fk(poseSit(p, NaN, { seatHeight: NaN }));
  assert.ok(Number.isFinite(w.hips.t[1]) && w.footL.t[1] > 0.05, 'NaN آمن');
  poseIdle(p, 0);
  assert.equal(p.userData.bones.hips.position.y, 0.94, 'لا تسرّب ارتفاع جلوس');
}
{ // شاي: يد قدام الصدر، والرشفة ترفعها ناحية الفم؛ وقاعدًا يبقى قاعدًا
  const rest = fk(poseTea(rig(), 3.5)).handR.t;
  const sip = fk(poseTea(rig(), 0.8)).handR.t;
  assert.ok(rest[1] > 1.05 && rest[1] < 1.35 && rest[2] > 0.12, `يد الشاي ${rest}`);
  assert.ok(sip[1] > rest[1] + 0.05, 'الرشفة ترفع الكوباية');
  const seated = fk(poseTea(rig(), 3.5, { seated: true }));
  assert.ok(seated.hips.t[1] < 0.62 && seated.footL.t[1] < 0.11, 'شاي قاعدًا لا يوقف الشخص');
}
{ // موبايل: إيدان متقاربتان قدام الجسم وراس نازلة
  const p = rig(); const w = fk(posePhone(p, 2));
  const d = Math.hypot(w.handL.t[0] - w.handR.t[0], w.handL.t[1] - w.handR.t[1]);
  assert.ok(d < 0.22 && w.handR.t[2] > 0.20, `إيدا الموبايل ${d}`);
  assert.ok(p.userData.bones.head.rotation.x > 0.25, 'راس نازلة على الموبايل');
}
{ // دراعات متقاطعة: كل إيد عبرت خط المنتصف فعلًا وقدام الصدر
  const w = fk(poseArmsCrossed(rig(), 1));
  assert.ok(w.handL.t[0] > 0.02 && w.handR.t[0] < -0.02, 'تقاطع فعلي');
  assert.ok(w.handL.t[2] > 0.11 && w.handL.t[2] < 0.18 && w.handR.t[2] > 0.11 && w.handR.t[2] < 0.18, 'ساعدان على الصدر لا عائمان أمامه (08:12)');
}


/* إصلاحات seq375: حجاب بحافة منحنية، كاحل تحت الذيل، حذاء بمقدمة، كوع وقفة */
{
  const hj = buildPersonGeometry({ hijab: 0x243b53 });
  let hemFront = 9, hemSide = -9, ankle = 0, toe = 0;
  for (let i = 0; i < hj.positions.length; i += 3) {
    const [x, y, z] = [hj.positions[i], hj.positions[i + 1], hj.positions[i + 2]];
    if (y > 1.20 && y < 1.34 && z > 0.10 && Math.abs(x) < 0.03) hemFront = Math.min(hemFront, y);
    if (y > 1.24 && y < 1.36 && Math.abs(x) > 0.17) hemSide = Math.max(hemSide, y);
    if (y > 0.05 && y < 0.09 && Math.abs(Math.abs(x) - 0.086) < 0.03) ankle++;
    toe = Math.max(toe, z);
  }
  assert.ok(hemFront < 1.25 && hemSide > hemFront + 0.008,
    `حافة حجاب منحنية أمام ${hemFront} جانب ${hemSide}`);
  assert.ok(ankle > 10, 'كاحل مدبب تحت الذيل لا كرة');
  assert.ok(toe > 0.160 && toe < 0.175, 'مقدمة حذاء 248مم كليلة لا مهرج (11:57)');
  const idl = poseIdle(rig(), 0);
  assert.ok(idl.forearmL.rotation.x < -0.1 && idl.forearmL.rotation.x > -0.3
    && idl.forearmR.rotation.x < -0.1 && idl.forearmR.rotation.x > -0.3,
    'كوع وقفة مرتاح لا يد عائمة (08:12)');
}

/* جولة 02:42: فم بارز عن سطح الرأس، ركبة المشي في التأرجح،
   كوع الدراع الأمامية أثنى من الراجعة */
{
  let mouthZ = -9;
  for (let i = 0; i < g.positions.length; i += 3) {
    const [x, y, z] = [g.positions[i], g.positions[i + 1], g.positions[i + 2]];
    if (y > 1.522 && y < 1.545 && Math.abs(x) < 0.03) mouthZ = Math.max(mouthZ, z);
  }
  assert.ok(mouthZ > 0.080, `فم بارز لا مدفون ${mouthZ}`);
  const swing = poseWalk(rig(), Math.PI / 2); // شمال ورا، يمين قدام
  assert.ok(swing.shinL.rotation.x < 0.20, `ركبة الوقوف شبه مستقيمة ${swing.shinL.rotation.x}`);
  const mid = poseWalk(rig(), 0.2);
  assert.ok(mid.shinL.rotation.x > 0.25, `ركبة تأرجح بلا مشية عسكرية: خلوص نعل كان 204مم (12:27 FK) ${mid.shinL.rotation.x}`);
  assert.ok(swing.forearmR.rotation.x < swing.forearmL.rotation.x,
    'كوع الدراع الأمامية أثنى من الراجعة');
}

/* جولة 02:57: أنصاف أقطار الأنابيب النازلة (رجل/دراع/جلابية/ثنية)
   كانت مقلوبة فالواجهة الأمامية نورمالها لورا وتتضاء كظهر، وحوض
   الجذع يبان رقعة فاتحة (seq397). الواجهة الأمامية لازم نورمالها
   لقدام في كل منطقة. */
{
  const robeGeo = buildPersonGeometry({ robe: 0x8a7a5e, hijab: 0x243b53, beard: 0x333333 });
  const frontNormal = (geo, x0, x1, y0, y1, zMin) => {
    let best = null;
    for (let i = 0; i < geo.positions.length; i += 3) {
      const [x, y, z] = [geo.positions[i], geo.positions[i + 1], geo.positions[i + 2]];
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && z > zMin &&
          (!best || z > best.z)) best = { z, nz: geo.normals[i + 2] };
    }
    return best;
  };
  for (const [name, geo, box] of [
    ['فخذ', g, [0.07, 0.11, 0.66, 0.72, 0.06]],
    ['ساق', g, [0.07, 0.11, 0.28, 0.34, 0.03]],
    ['عضد', g, [0.17, 0.22, 1.28, 1.34, 0.03]],
    ['جلابية', robeGeo, [-0.03, 0.03, 0.42, 0.48, 0.09]], // وادي حجر أمامي أعمق (09:57)
    ['ثنية حجاب', robeGeo, [-0.03, 0.03, 1.26, 1.32, 0.12]],
    ['لحية', robeGeo, [-0.02, 0.02, 1.46, 1.50, 0.06]],
  ]) {
    const f = frontNormal(geo, ...box);
    assert.ok(f && f.nz > 0.5, `نورمال واجهة ${name} لقدام لا مقلوب: ${JSON.stringify(f)}`);
  }
}

/* نقد seq411: أصابع حقيقية بأطراف متدرجة لا كف مجداف، ودالية
   مندمجة في الجذع لا كرة منفصلة */
{
  const bands = [[0.037, 0.054], [0.016, 0.033], [-0.005, 0.012], [-0.026, -0.009]];
  const tipY = bands.map(() => 9);
  let deltoidInner = 9, deltoidOuter = 0;
  for (let i = 0; i < g.positions.length; i += 3) {
    const [x, y, z] = [g.positions[i], g.positions[i + 1], g.positions[i + 2]];
    if (x > 0.20 && y < 0.78)
      bands.forEach(([z0, z1], f) => { if (z >= z0 && z <= z1) tipY[f] = Math.min(tipY[f], y); });
    if (y > 1.376 && y < 1.380 && x > 0.10) { // حلقة الدالية بعد إعادة توزيع الكتف seq585
      deltoidInner = Math.min(deltoidInner, x);
      deltoidOuter = Math.max(deltoidOuter, x);
    }
  }
  assert.ok(tipY.every(y => y < 0.73), `أطراف أصابع موجودة ${tipY}`);
  assert.ok(tipY[1] < tipY[3] - 0.012, // خنصر أطول تشريحيًا 58مم (10:27)
     `وسطى أطول من خنصر ${tipY}`);
  assert.ok(deltoidInner < 0.15 && deltoidOuter < 0.23,
    `دالية مندمجة داخل ${deltoidInner} خارج ${deltoidOuter}`);
}


/* عقلات الأصابع seq432: بنية وجلد وثني FK فعلي */
{
  const names = BONES.map(([n]) => n);
  assert.equal(new Set(names).size, names.length, 'أسماء عظام فريدة');
  const seen = new Set();
  for (const [name, parent] of BONES) {
    if (parent) assert.ok(seen.has(parent), `الأب قبل الابن: ${name}`);
    seen.add(name);
  }
  for (const side of ['L', 'R']) {
    for (const f of ['index', 'middle', 'ring', 'pinky']) {
      assert.equal(joint[`${f}1${side}`][1], 0.765, `${f} MCP عند نهاية الكف لا الرسغ`);
      const lens = [1, 2, 3].map(i => joint[`${f}${i}${side}`][1] -
        (i < 3 ? joint[`${f}${i + 1}${side}`][1] : 0));
      assert.ok(joint[`${f}1${side}`][1] > joint[`${f}2${side}`][1] &&
        joint[`${f}2${side}`][1] > joint[`${f}3${side}`][1], `${f} عقلات نازلة`);
    }
    assert.ok(joint[`thumb1${side}`] && joint[`thumb2${side}`] && joint[`thumb3${side}`], 'إبهام مشط+عقلتان');
  }
  /* كل عظمة عقلة مستخدمة في الجلد فعلًا في العالي */
  const used = new Set(g.skinIndices);
  for (let i = 17; i < 47; i++) assert.ok(used.has(i), `عظمة ${BONES[i][0]} بلا جلد`); // تنورة 47-49 جلابية فقط (10:42)
  /* ثني FK: طرف السبابة يتحرك نحو الكف (داخلًا) ولأعلى عند القبضة */
  const tipOf = bones => { // موضع عظمة العقلة البعيدة + اتجاهها
    const w = fk(bones); return w.index3R.t; };
  const relaxed = tipOf(poseIdle(rig(), 0));
  const gripP = rig(); posePhone(gripP, 2);
  const gripped = fk(gripP.userData.bones).index3R.t;
  assert.ok(Math.abs(gripP.userData.bones.index1R.rotation.z) < 0.56
    && Math.abs(gripP.userData.bones.pinky1R.rotation.z) > 0.85, // سند خلفي وخنصر تحت القاعدة (08:57)
    'مسكة موبايل: سبابة سند وخنصر يلف تحت القاعدة');
  assert.ok(Math.abs(gripP.userData.bones.thumb3R.rotation.z) > 0.05, 'إبهام الموبايل بعظمته');
  const teaP = rig(); poseTea(teaP, 3.5);
  assert.ok(Math.abs(teaP.userData.bones.middle2R.rotation.z) > 1.0, 'قبضة الشاي أقوى من الموبايل');
  /* لا تسرّب: بعد قبضة ثم وقفة تعود الأصابع للاسترخاء */
  poseIdle(gripP, 0);
  assert.ok(Math.abs(gripP.userData.bones.index2R.rotation.z) < 0.35, 'لا بقاء قبضة بعد الوقفة');
  const waveP = rig(); poseWave(waveP, 0.5);
  assert.ok(Math.abs(waveP.userData.bones.index2R.rotation.z) < 0.1, 'تلويح بأصابع ممدودة');
}

/* موبايل حقيقي seq432: جسم بأبعاد واقعية وشاشة ملاحة، يظهر في
   posePhone فقط بين الكفين، وينزل قاعدًا، ويمشي بصاحبه */
{
  const pg = buildPhoneGeometry();
  const pb = bounds(pg.body);
  assert.ok(Math.abs((pb.max[0] - pb.min[0]) - PHONE.width) < 0.003, 'عرض موبايل واقعي');
  assert.ok(Math.abs((pb.max[1] - pb.min[1]) - PHONE.height) < 0.002, 'طول موبايل واقعي');
  assert.ok(pb.max[2] - pb.min[2] > 0.008 && pb.max[2] - pb.min[2] < 0.014, 'سمك موبايل لا لوح');
  assert.ok(pg.body.triangles + pg.screen.triangles < 400, 'ميزانية مثلثات الموبايل');
  const sb = bounds(pg.screen);
  assert.ok(sb.max[0] < PHONE.width / 2 && sb.min[0] > -PHONE.width / 2, 'شاشة داخل الإطار');
  assert.ok(sb.max[2] < -PHONE.thickness / 2, 'شاشة على وجه صاحبها -Z');
  for (const geo of [pg.body, pg.screen]) {
    for (const v of geo.positions) assert.ok(Number.isFinite(v));
    for (const i of geo.indices) assert.ok(i < geo.vertices);
  }
  const fakePhone = () => ({ visible: false,
    position: { v: null, set(x, y, z) { this.v = [x, y, z]; } },
    rotation: { v: null, set(x, y, z) { this.v = [x, y, z]; } } });
  const rigP = () => { const r = rig(); r.userData.phone = fakePhone(); return r; };
  const p = rigP(); posePhone(p, 2);
  assert.equal(p.userData.phone.visible, true, 'الموبايل ظاهر في وضعيته');
  assert.ok(Math.abs(p.userData.phone.position.v[1] - PHONE.center[1]) < 0.02, 'مركز الموبايل بين الكفين');
  assert.ok(p.userData.phone.position.v[2] > 0.30, 'الموبايل قدام الجسم لا داخله');
  assert.ok(Math.abs(p.userData.phone.rotation.v[0] - PHONE.tilt) < 0.15, 'ميل الشاشة لعينيه');
  for (const [name, fn] of [['idle', q => poseIdle(q, 1)], ['walk', q => poseWalk(q, 1)],
      ['sit', q => poseSit(q, 1)], ['tea', q => poseTea(q, 3.5)],
      ['wave', q => poseWave(q, 0.5)], ['arms', q => poseArmsCrossed(q, 1)]]) {
    posePhone(p, 2); fn(p);
    assert.equal(p.userData.phone.visible, false, `الموبايل مخفي في ${name}`);
  }
  const seated = rigP(); posePhone(seated, 2, { seated: true, seatHeight: 0.45 });
  assert.equal(seated.userData.phone.visible, true, 'موبايل قاعدًا ظاهر');
  assert.ok(seated.userData.phone.position.v[1] < PHONE.center[1] - 0.30, 'الموبايل نزل مع الحوض قاعدًا');
  const walking = rigP(); const wb = posePhone(walking, 2, { walkPhase: Math.PI / 2 });
  assert.equal(walking.userData.phone.visible, true, 'موبايل ماشيًا ظاهر');
  assert.ok(Math.abs(wb.thighL.rotation.x) > 0.2, 'رجلان تمشيان والموبايل في الإيد');
  assert.ok(wb.head.rotation.x > 0.25, 'راس نازلة على الموبايل ماشيًا');
  /* قبضة الموبايل لا تتسرب: كل عقلات اليدين ترتخي في idle */
  const grip = rigP(); posePhone(grip, 2); poseIdle(grip, 1);
  for (const side of ['L', 'R']) for (const f of ['index', 'middle', 'ring', 'pinky'])
    assert.ok(Math.abs(grip.userData.bones[`${f}2${side}`].rotation.z) < 0.55,
      `عقلة ${f}2${side} ارتخت بعد الموبايل`);
}

console.log(`characters PASS height=${b.max[1].toFixed(3)} width=${width.toFixed(3)} ` +
  `triangles high=${g.triangles} low=${low.triangles} vertices=${g.vertices} bones=${BONES.length}`);

/* جولة 03:27: أغطية الأنابيب كانت مقلوبة كلها (وجه العين nz=-0.878)،
   وكم قصير لون مرسوم لا قماش، وفخذ يخترق الجلابية عند الورك */
{
  for (const geo of [g, buildPersonGeometry({ robe: 0x453f37, hijab: 0x93a184, glasses: 0x3a2a1c })]) {
    const seen = new Set(); let dup = 0;
    for (let t = 0; t < geo.indices.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const k = geo.indices[t + e] + '>' + geo.indices[t + (e + 1) % 3];
        if (seen.has(k)) dup++; seen.add(k);
      }
    assert.equal(dup, 0, `حواف موجهة متناقضة (أغطية مقلوبة): ${dup}`);
  }
  let eyeNz = -9;
  for (let i = 0; i < g.positions.length; i += 3) {
    const [x, y, z] = [g.positions[i], g.positions[i + 1], g.positions[i + 2]];
    if (Math.abs(Math.abs(x) - 0.0315) < 0.004 && Math.abs(y - 1.604) < 0.004 && z > 0.078)
      eyeNz = Math.max(eyeNz, g.normals[i + 2]);
  }
  assert.ok(eyeNz > 0.5, `نورمال وجه العين لقدام لا مقلوب ${eyeNz}`);
  const shortSleeve = buildPersonGeometry({ shirt: 0x2f7350, shorts: true });
  let sleeveX = 0;
  for (let i = 0; i < shortSleeve.positions.length; i += 3) {
    const [x, y] = [shortSleeve.positions[i], shortSleeve.positions[i + 1]];
    if (y > 1.26 && y < 1.29) sleeveX = Math.max(sleeveX, Math.abs(x));
  }
  assert.ok(sleeveX > 0.220 && sleeveX < 0.232, `حافة كم قصير بارزة بلا جرس أعرض من الدالية ${sleeveX}`); // seq487
}

/* وجه أقرب + حامل تابلوه (مراجعة 12 وكيلًا): لا بقعة رقبة،
   عين قاعدة متماثلة، كم بلا بالون في كل الأنواع، حامل على
   حاجب الكونسول لا مدفون فيه */
{
  const skinC = [0xc68863 >> 16, 0xc68863 >> 8, 0xc68863].map(v => (v & 255) / 255);
  let dark = 0, front = 0;
  for (let i = 0; i < g.vertices; i++) {
    const [x, y, z] = [g.positions[i * 3], g.positions[i * 3 + 1], g.positions[i * 3 + 2]];
    if (Math.abs(x) < 0.012 && y > 1.42 && y < 1.475 && z > 0.055) {
      front++;
      const ratio = g.colors[i * 3] / skinC[0];
      if (ratio > 0.60 && ratio < 0.82) dark++;
    }
  }
  assert.ok(front >= 3 && dark === 0, `بقعة رقبة: ${dark}/${front}`);
  const eyeZs = [];
  for (const sd of [-1, 1]) {
    let eyeZ = -9;
    for (let i = 0; i < g.positions.length; i += 3) {
      const [x, y, z] = [g.positions[i], g.positions[i + 1], g.positions[i + 2]];
      if (Math.abs(x - sd * 0.0315) < 0.016 && Math.abs(y - 1.604) < 0.009)
        eyeZ = Math.max(eyeZ, z);
    }
    assert.ok(eyeZ > 0.080 && eyeZ < 0.090, `عين ${sd} قاعدة لا طافية/مدفونة: ${eyeZ}`);
    eyeZs.push(eyeZ);
  }
  assert.ok(Math.abs(eyeZs[0] - eyeZs[1]) < 0.002, 'عينان متماثلتان');
  for (const [name, opts] of [['short', { shirt: 0x2f7350, shorts: true }],
      ['long', { shirt: 0x2f7350, longSleeve: true }], ['robe', { robe: 0x8a7a5e }],
      ['hijab', { hijab: 0x880e4f }]]) {
    const geo = buildPersonGeometry(opts);
    for (let y0 = 1.25; y0 < 1.42; y0 += 0.03) {
      let mx = 0;
      for (let i = 0; i < geo.positions.length; i += 3) {
        const [x, y] = [geo.positions[i], geo.positions[i + 1]];
        if (y >= y0 && y < y0 + 0.03 && Math.abs(x) > 0.19) mx = Math.max(mx, Math.abs(x));
      }
      assert.ok(mx <= (name === 'robe' ? 0.252 : 0.232), `${name} كم بالون عند y=${y0.toFixed(2)}: ${mx}`); // كم جلابية واسع مقصود (08:57)
    }
  }
  assert.ok(Object.isFrozen(PHONE_MOUNT) && Object.isFrozen(PHONE_MOUNT.position));
  const [mx, my, mz] = PHONE_MOUNT.position;
  assert.ok(my > 1.04 && my < 1.06, `قاعدة الحامل على حاجب الكونسول y=${my} لا مدفونة`);
  assert.ok(mz > -0.62 && mz < -0.52 && Math.abs(mx) < 0.10, 'حامل وسط التابلوه');
  const phoneTop = my + PHONE_MOUNT.cradle[1] + PHONE.height / 2;
  assert.ok(phoneTop < 1.21, `طرف الموبايل تحت الزجاج/المراية: ${phoneTop}`);
  {
    // أثلاث الوجه: بؤبؤ باللون، وترتيب المعالم وفجواتها من الهندسة
    const pupil = [0x14, 0x0d, 0x08].map(v => v / 255);
    let pn = 0, py = 0;
    for (let i = 0; i < g.vertices; i++) {
      const c = [g.colors[i * 3], g.colors[i * 3 + 1], g.colors[i * 3 + 2]];
      if (c.every((v, k) => Math.abs(v - pupil[k]) < 0.01)) { pn++; py += g.positions[i * 3 + 1]; }
    }
    assert.ok(pn > 10 && Math.abs(py / pn - 1.604) < 0.003, `مركز العين ${py / pn}`);
    // حاجب-عين 18مم وخط شعر أمامي 1.685 وأنف/فم مرفوعان: نوافذ وجود ضيقة
    const near = (x0, x1, y0, y1, zMin) => {
      for (let i = 0; i < g.positions.length; i += 3) {
        const [x, y, z] = [g.positions[i], g.positions[i + 1], g.positions[i + 2]];
        if (Math.abs(x) >= x0 && Math.abs(x) <= x1 && y >= y0 && y <= y1 && z > zMin) return true;
      } return false;
    };
    assert.ok(near(0.028, 0.036, 1.622, 1.632, 0.072), 'حاجب مرفوع بارز لا مدفون (11:27)');
    assert.ok(near(0, 0.006, 1.554, 1.562, 0.085), 'قاعدة أنف أعرض وأقل بروزًا (08:57)');
    assert.ok(near(0, 0.006, 1.534, 1.542, 0.080), 'شفة علوية عند 1.538');
  }
  console.log(`face/mount PASS eyeZ=${eyeZs.map(v => v.toFixed(3)).join('/')} mount=${PHONE_MOUNT.position.join(',')}`);
}

/* أطلس تكستشرات AI WebP (أمر سيف seq466): UV لكل رأس داخل بلاطته،
   وكل بلاطة مستخدمة فعلًا، وملف WebP سليم الأبعاد والحجم */
{
  const robeHijab = buildPersonGeometry({ robe: 0x1f6464, hijab: 0x8a3542, backpack: 0xd64570 });
  for (const geo of [g, low, robeHijab]) {
    assert.equal(geo.uvs.length, geo.vertices * 2, 'UV لكل رأس');
    assert.equal(geo.materialIds.length, geo.vertices, 'بلاطة لكل رأس');
    for (let i = 0; i < geo.vertices; i++) {
      const tile = geo.materialIds[i];
      assert.ok(tile >= 0 && tile < 8, `بلاطة معلنة ${tile}`);
      const u = geo.uvs[i * 2], v = geo.uvs[i * 2 + 1];
      assert.ok(Number.isFinite(u) && Number.isFinite(v), 'UV منتهية');
      const col = tile % 4, row = Math.floor(tile / 4);
      assert.ok(u >= col / 4 && u <= (col + 1) / 4, `u داخل بلاطة ${tile}: ${u}`);
      const vLo = row === 0 ? 0.5 : 0;
      assert.ok(v >= vLo && v <= vLo + 0.5, `v داخل بلاطة ${tile}: ${v}`);
    }
  }
  const used = new Set([...g.materialIds, ...robeHijab.materialIds]);
  assert.equal(used.size, 8, `كل البلاطات الثماني مستخدمة: ${[...used]}`);
  const again = buildPersonGeometry({ shirt: 0x1565c0, pants: 0x263238, skin: 0xc68863 });
  assert.deepEqual([...again.uvs], [...g.uvs], 'UV حتمية بين بناءين');
  const atlasUrl = new URL('../' + PERSON_ATLAS.path, import.meta.url);
  const buf = readFileSync(atlasUrl);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', 'توقيع RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP', 'توقيع WEBP');
  assert.equal(buf.readUInt32LE(4), buf.length - 8, 'حجم RIFF مطابق للملف');
  assert.ok(buf.length > 10000 && buf.length <= 300000,
    `حجم أطلس WebP ضمن الميزانية: ${buf.length}`);
  assert.equal(statSync(atlasUrl).size, buf.length, 'ملف الأطلس موجود فعلًا');
  const chunk = buf.toString('ascii', 12, 16);
  let w = 0, h = 0;
  if (chunk === 'VP8 ') { w = buf.readUInt16LE(26) & 0x3fff; h = buf.readUInt16LE(28) & 0x3fff; }
  else if (chunk === 'VP8L') { const n = buf.readUInt32LE(21); w = (n & 0x3fff) + 1; h = ((n >> 14) & 0x3fff) + 1; }
  else if (chunk === 'VP8X') { w = buf.readUIntLE(24, 3) + 1; h = buf.readUIntLE(27, 3) + 1; }
  assert.equal(w, PERSON_ATLAS.width, `عرض الأطلس ${w}`);
  assert.equal(h, PERSON_ATLAS.height, `ارتفاع الأطلس ${h}`);
  for (const geo of [g, robeHijab]) { // seq487: مثلث واحد = بلاطة واحدة
    let mixed = 0;
    for (let t = 0; t < geo.indices.length; t += 3)
      if (new Set([0, 1, 2].map(k => geo.materialIds[geo.indices[t + k]])).size > 1) mixed++;
    assert.equal(mixed, 0, `مثلثات تعبر بلاطتين: ${mixed}`);
  }
  { // seq487: أزرار دائرية مثمنة لا مربعات — رؤوس على محيط لا زوايا صندوق
    let n = 0;
    for (let i = 0; i < g.vertices; i++) {
      const [x, y, z] = [g.positions[i * 3], g.positions[i * 3 + 1], g.positions[i * 3 + 2]];
      if (Math.abs(y - 1.27) < 0.007 && z > 0.112 && Math.abs(x) > 0.003 && Math.abs(x) < 0.0065) n++;
    }
    assert.ok(n >= 3, `رؤوس محيط زر سداسي عند 1.27: ${n}`); // زر 6 يموّل العين (11:57)
  }
  console.log(`atlas PASS webp=${buf.length}B ${w}x${h} tiles=${used.size}/8`);
}

/* تأجيل الأطلس (رفاعي seq501): بلا شخصية مبنية لا تحميل ولا استثناء */
assert.equal(loadPersonAtlas({}), false, 'load قبل makePerson = false آمن');
assert.equal(typeof schedulePersonAtlas, 'function', 'جدولة الأطلس مصدّرة');
console.log('atlas deferral PASS');

/* فصل البنية عن الرأس: build يُخبز في الهندسة بمعامل منطقة،
   فلا يتسع رأس السمين ولا يضيق رأس النحيف، والجذع وحده يتغير */
{
  const { buildJointX } = await import('../src/characters/person.mjs');
  const span = (geo, pred, ax) => {
    let mn = 1e9, mx = -1e9;
    for (let v = 0; v < geo.vertices; v++) if (pred(v, geo)) {
      mn = Math.min(mn, geo.positions[v * 3 + ax]);
      mx = Math.max(mx, geo.positions[v * 3 + ax]);
    }
    return mx - mn;
  };
  const boneW = (geo, name, minW) => {
    const bi = BONES.findIndex(([n]) => n === name);
    return v => { for (let k = 0; k < 4; k++)
      if (geo.skinIndices[v * 4 + k] === bi && geo.skinWeights[v * 4 + k] > minW) return true;
      return false; };
  };
  const slim = buildPersonGeometry({ build: 0.88 });
  const heavy = buildPersonGeometry({ build: 1.22 });
  const headBand = (v, geo) => geo.positions[v * 3 + 1] > 1.585
    && geo.positions[v * 3 + 1] < 1.645;
  const headS = span(slim, headBand, 0), headH = span(heavy, headBand, 0);
  assert.ok(Math.abs(headH - headS) < 0.002,
    `عرض الرأس ثابت مع البنية ${headS} vs ${headH}`);
  const chestBand = geo => { const bw = boneW(geo, 'chest', 0.5);
    return v => bw(v) && geo.positions[v * 3 + 1] > 1.22
      && geo.positions[v * 3 + 1] < 1.34; };
  const chestS = span(slim, chestBand(slim), 0);
  const chestH = span(heavy, chestBand(heavy), 0);
  assert.ok(chestH / chestS > 1.28 && chestH / chestS < 1.42,
    `الصدر يتسع مع البنية ${chestS} -> ${chestH}`);
  const footS = span(slim, boneW(slim, 'footR', 0.9), 2);
  const footH = span(heavy, boneW(heavy, 'footR', 0.9), 2);
  assert.ok(Math.abs(footH - footS) < 0.002, `طول القدم ثابت ${footS} vs ${footH}`);
  const handS = span(slim, boneW(slim, 'handR', 0.9), 2);
  const handH = span(heavy, boneW(heavy, 'handR', 0.9), 2);
  assert.ok(Math.abs(handH - handS) < 0.006, `الكف شبه ثابت ${handS} vs ${handH}`);
  assert.ok(buildJointX('upperArmR', 1.22) > buildJointX('upperArmR', 0.88),
    'الكتف يتباعد مع البنية');
  assert.ok(buildJointX('thighR', 1.35) > 0.10, 'الفخذ يتباعد عند الحد الأقصى');
  assert.equal(buildJointX('head', 1.35), 0, 'الرأس على المحور دائمًا');
  console.log(`build/head separation PASS head=${headS.toFixed(3)} chest=${chestS.toFixed(3)}->${chestH.toFixed(3)}`);
}

/* نقد توحة seq546: أكتاف مربعة، ياقة غائبة، ذراعا ممتلئ رفيعان،
   بقع عباية تخترق ثنية الحجاب، عباية أسطوانية، شنطة تكبر، قبضة موبايل */
{
  const spanX = (geo, pred) => { let mn = 1e9, mx = -1e9;
    for (let v = 0; v < geo.vertices; v++) if (pred(v, geo)) {
      mn = Math.min(mn, geo.positions[v * 3]); mx = Math.max(mx, geo.positions[v * 3]); }
    return mx - mn; };
  const bi = BONES.findIndex(([n]) => n === 'forearmR');
  const foreDiam = build => { const geo = buildPersonGeometry({ build });
    return spanX(geo, (v, g) => { let w = 0;
      for (let k = 0; k < 4; k++) if (g.skinIndices[v * 4 + k] === bi) w = g.skinWeights[v * 4 + k];
      return w > 0.9 && g.positions[v * 3 + 1] > 1.02 && g.positions[v * 3 + 1] < 1.06; }); };
  assert.ok(foreDiam(1.22) > 0.073, `ساعد الممتلئ أتخن ${foreDiam(1.22)}`); // seq585: 75.8مم
  assert.ok(foreDiam(0.88) > 0.058 && foreDiam(0.88) < 0.064, `ساعد النحيف أملى r217 ${foreDiam(0.88)}`);
  const packW = build => spanX(buildPersonGeometry({ build, backpack: 0xd64570 }),
    (v, g) => g.positions[v * 3 + 2] < -0.18 && g.positions[v * 3 + 1] > 0.95
      && g.positions[v * 3 + 1] < 1.25);
  assert.ok(Math.abs(packW(1.35) - packW(0.7)) < 0.002, 'الشنطة تتنقل ولا تكبر مع البنية');
  const phoneZ = build => posePhone(
    { userData: { bones: makeBoneRig(), baseHipsY: 0.94, build } }, 0).forearmL.rotation.z;
  assert.ok(phoneZ(1.22) > phoneZ(1) + 0.05 && phoneZ(0.88) < phoneZ(1) - 0.02,
    'قبضة الموبايل تعوّض تباعد الكتفين مع البنية');
  const mother = buildPersonGeometry({ build: 1.22, hijab: 0x8a3542, robe: 0x1f6464,
    shirt: 0x1f6464, longSleeve: true });
  let drapeZ = 9, drapeCrest = -9, robeZ = -9;
  for (let v = 0; v < mother.vertices; v++) {
    const x = mother.positions[v * 3], y = mother.positions[v * 3 + 1], z = mother.positions[v * 3 + 2];
    const r = mother.colors[v * 3], g = mother.colors[v * 3 + 1], b = mother.colors[v * 3 + 2];
    if (y > 1.22 && y < 1.30 && Math.abs(x) < 0.035 && z > 0.05) {
      if (r > 0.3 && g < 0.28 && r > b) { drapeZ = Math.min(drapeZ, z); drapeCrest = Math.max(drapeCrest, z); }
      if (g > 0.2 && r < 0.15) robeZ = Math.max(robeZ, z);
    }
  }
  assert.ok(drapeCrest > robeZ + 0.003 && drapeZ > robeZ - 0.006,
    `ثنية: قمم خارج العباية وقيعان تلامسها لا لوح طافٍ ولا غوص ${drapeZ}/${drapeCrest} vs ${robeZ}`); // seq627
  console.log('seq546 critique fixes PASS');
}

/* مراجعة 12 (2026-12-31): ياقة مفتوحة، ثنية فوق الكم، خصر جلابية،
   حافة بنطلون، عمق قبضة موبايل — بلا مثلثات جديدة */
{
  assert.equal(g.triangles, 6030, 'عين/أنف +60 وزر/غطاء أنف -30: صافي +30 جولة 11:57');
  const spanAt = (geo, y0, y1) => { let mn = 1e9, mx = -1e9;
    for (let v = 0; v < geo.vertices; v++) { const y = geo.positions[v * 3 + 1];
      if (y > y0 && y < y1 && Math.abs(geo.positions[v * 3]) < 0.19) { mn = Math.min(mn, geo.positions[v * 3]);
        mx = Math.max(mx, geo.positions[v * 3]); } } return mx - mn; };
  const mother = buildPersonGeometry({ build: 1.22, hijab: 0x8a3542, robe: 0x1f6464,
    shirt: 0x1f6464, longSleeve: true });
  assert.ok(spanAt(mother, 1.24, 1.28) > 0.36,
    `ثنية الحجاب خارج الكم جانبيًا ${spanAt(mother, 1.24, 1.28)}`);
  const robeSpanAt = (y0, y1) => { let mn = 1e9, mx = -1e9;
    for (let v = 0; v < mother.vertices; v++) { const y = mother.positions[v * 3 + 1];
      if (mother.materialIds[v] === 2 && y > y0 && y < y1) {
        mn = Math.min(mn, mother.positions[v * 3]); mx = Math.max(mx, mother.positions[v * 3]); } }
    return mx - mn; }; // جلابية فقط: الدراع كان يلوث القياس (08:12)
  const waist = robeSpanAt(1.07, 1.12), hip = robeSpanAt(0.88, 0.92);
  assert.ok(hip - waist > 0.004, `خصر الجلابية أضيق من الحوض ${waist} vs ${hip}`);
  const phoneAt = build => { const person = { userData: { bones: makeBoneRig(),
      baseHipsY: 0.94, build, phone: { position: { set(x, y, z) { this.z = z; } },
      rotation: { set() {} } } } };
    posePhone(person, 0); return person.userData.phone.position.z; };
  assert.ok(phoneAt(1.35) < phoneAt(1) - 0.015 && phoneAt(0.7) > phoneAt(1) + 0.012,
    'الموبايل يتحرك مع عمق قبضة البنية');
  console.log('review12 fixes PASS');
}

/* نقد توحة seq585: كتف منحدر، ثنية مموّجة، خصر مقروء، ياقة أخفض،
   ذراع ممتلئ، أسورة بحافة، ذيل عباية أطول — قياسات لا ادعاءات */
{
  const armIdx = new Set(BONES.map(([n], i) => [n, i])
    .filter(([n]) => /Arm|forearm|hand/.test(n)).map(([, i]) => i));
  const robeSpan = (geo, y0, y1) => { let mn = 1e9, mx = -1e9;
    for (let v = 0; v < geo.vertices; v++) { const y = geo.positions[v * 3 + 1];
      if (geo.materialIds[v] !== 2 || y <= y0 || y >= y1) continue;
      let aw = 0; for (let k = 0; k < 4; k++)
        if (armIdx.has(geo.skinIndices[v * 4 + k])) aw += geo.skinWeights[v * 4 + k];
      if (aw > 0.1) continue;
      mn = Math.min(mn, geo.positions[v * 3]); mx = Math.max(mx, geo.positions[v * 3]); }
    return mx - mn; };
  for (const build of [0.88, 1.22]) {
    const robe = buildPersonGeometry({ build, robe: 0xcac2ae, shirt: 0xcac2ae, longSleeve: true });
    const chest = robeSpan(robe, 1.28, 1.32), waist = robeSpan(robe, 1.11, 1.15),
      hip = robeSpan(robe, 0.94, 0.98);
    assert.ok(waist / chest <= 0.90 && waist / hip <= 0.85, // جلابية مستقيمة لا ساعة رملية (09:27)
      `خصر جلابية مقروء build=${build}: ${waist}/${chest}/${hip}`);
  }
  const mother = buildPersonGeometry({ build: 1.22, hijab: 0x8a3542, robe: 0x1f6464,
    shirt: 0x1f6464, longSleeve: true, pants: 0x3b332e, shoe: 0x5a3a28 });
  const hemYs = [];
  let robeHemFront = 9;
  for (let v = 0; v < mother.vertices; v++) {
    const [x, y, z] = [mother.positions[v * 3], mother.positions[v * 3 + 1], mother.positions[v * 3 + 2]];
    if (mother.materialIds[v] === 5 && y < 1.27 && z > 0.09 && Math.abs(x) < 0.16) hemYs.push(y);
    if (mother.materialIds[v] === 2 && z > 0.10) robeHemFront = Math.min(robeHemFront, y);
  }
  assert.ok(Math.max(...hemYs) - Math.min(...hemYs) >= 0.015,
    `حافة حجاب مموّجة لا خط مستقيم ${Math.min(...hemYs)}..${Math.max(...hemYs)}`);
  assert.ok(robeHemFront <= 0.12, `ذيل عباية فوق الحذاء بفجوة صغيرة ${robeHemFront}`);
  let skinNeck = 0;
  for (let v = 0; v < g.vertices; v++) { const y = g.positions[v * 3 + 1];
    if (g.materialIds[v] === 3 && y > 1.488 && y < 1.505) skinNeck++; }
  assert.ok(skinNeck > 20, `جلد رقبة ظاهر فوق الياقة ${skinNeck}`);
  const ls = buildPersonGeometry({ longSleeve: true });
  const outerX = (y0, y1) => { let mx = 0;
    for (let v = 0; v < ls.vertices; v++) { const y = ls.positions[v * 3 + 1], x = ls.positions[v * 3];
      if (y > y0 && y < y1 && x > 0.15) mx = Math.max(mx, x); } return mx; };
  assert.ok(outerX(0.894, 0.898) - outerX(0.884, 0.888) >= 0.001,
    `أسورة كم متدرجة لا بوق ${outerX(0.894, 0.898)} vs رسغ ${outerX(0.884, 0.888)}`); // 09:12
  assert.equal(ls.triangles, 5934, 'كم طويل جولة 11:57');
  console.log('seq585 critique fixes PASS');
}

/* جولة 06:27 (12 مراجعة): ثنية متضيقة، كم رتيب، خصر جانبي، حذاء
   بكعب/قوس، خط فم منخفض ممول من البؤبؤ، مشي بسعة سرعة */
{
  const mother = buildPersonGeometry({ build: 1.22, hijab: 0x8a3542, robe: 0x1f6464,
    shirt: 0x1f6464, longSleeve: true, pants: 0x3b332e, shoe: 0x5a3a28 });
  const spanMat = (geo, mat, y0, y1) => { let mn = 1e9, mx = -1e9, fz = -1e9;
    for (let v = 0; v < geo.vertices; v++) { const y = geo.positions[v * 3 + 1];
      if (geo.materialIds[v] !== mat || y <= y0 || y >= y1) continue;
      mn = Math.min(mn, geo.positions[v * 3]); mx = Math.max(mx, geo.positions[v * 3]);
      if (Math.abs(geo.positions[v * 3]) < 0.03) fz = Math.max(fz, geo.positions[v * 3 + 2]); }
    return { w: mx - mn, fz }; };
  assert.ok(spanMat(mother, 5, 1.24, 1.28).w < spanMat(mother, 5, 1.34, 1.41).w, // منحدر كتف الثنية (09:12)
    'ثنية الحجاب تتضيق نزولًا تتبع الصدر لا أسطوانة لوح');
  const chestF = spanMat(mother, 2, 1.28, 1.32).fz, waistF = spanMat(mother, 2, 1.09, 1.13).fz,
    hipF = spanMat(mother, 2, 0.88, 0.92).fz;
  assert.ok(chestF - waistF > 0.006 && hipF - waistF > 0.008, // صدر أنحف وخصر 268 (11:57) // خصر هادئ مستقيم (09:27)
    `خصر جلابية مقروء من الجنب ${chestF}/${waistF}/${hipF}`);
  let toeZ = -9, toeW = 0, heelZ = 9;
  for (let v = 0; v < g.vertices; v++) { if (g.materialIds[v] !== 6) continue;
    const [x, y, z] = [g.positions[v * 3], g.positions[v * 3 + 1], g.positions[v * 3 + 2]];
    toeZ = Math.max(toeZ, z); heelZ = Math.min(heelZ, z);
    if (z > 0.155 && x > 0) toeW = Math.max(toeW, Math.abs(x - 0.086)); }
  assert.ok(toeZ < 0.175 && heelZ > -0.082 && toeW > 0.015, // حذاء 248 كليل (11:57) // حذاء 258مم (10:42) // مقدمة أضيق مدورة (09:57)
    `حذاء بمقدمة عريضة قصيرة وكعب ${toeZ}/${heelZ}/${toeW}`);
  const lowM = buildPersonGeometry({ detail: 'low' });
  let mouthVerts = 0;
  for (let v = 0; v < lowM.vertices; v++) { const y = lowM.positions[v * 3 + 1],
      z = lowM.positions[v * 3 + 2];
    if (lowM.materialIds[v] === 3 && y > 1.532 && y < 1.535
      && Math.abs(lowM.positions[v * 3]) < 0.024 && z > 0.074) mouthVerts++; }
  assert.ok(mouthVerts >= 6, `خط فم في منخفض التفاصيل ${mouthVerts}`);
  const still = poseWalk(rig(), Math.PI / 2, 0), full = poseWalk(rig(), Math.PI / 2, 1);
  assert.ok(Math.abs(still.thighL.rotation.x + 0.035) < 0.01
    && Math.abs(full.thighL.rotation.x) > 0.3,
    'سعة صفر = وقفة idle بقدم متقدمة لا محايد قفزة تبديل (12:42)');
  console.log('round0627 fixes PASS');
}

/* نقد توحة seq627: حجاب/كم/لحية/حذاء/جلوس/قبضة/ظهر — قياسات */
{
  let toeMin = 9, toeMax = -9, minY = 9;
  for (let v = 0; v < g.vertices; v++) {
    const [x, y, z] = [g.positions[v * 3], g.positions[v * 3 + 1], g.positions[v * 3 + 2]];
    minY = Math.min(minY, y);
    if (g.materialIds[v] === 6 && z > 0.155 && x > 0) { // طرف كليل (11:57)
      toeMin = Math.min(toeMin, x); toeMax = Math.max(toeMax, x);
    }
  }
  assert.ok(toeMax - toeMin > 0.030 && minY >= -0.001, // طرف 20مم (10:42) // طرف أضيق مدور (08:57)
    `مقدمة حذاء عريضة على الأرض ${toeMax - toeMin}/${minY}`);
  const gripP = rig(); posePhone(gripP, 0);
  assert.ok(Math.abs(gripP.userData.bones.index2R.rotation.z) > 0.25
    && Math.abs(gripP.userData.bones.pinky2R.rotation.z) > 0.55,
    'قبضة 07:27: الثني موزع على العقلات لا سبابة مسطحة وخنصر وحده');
  const mother = buildPersonGeometry({ build: 1.22, hijab: 0xa84357,
    robe: 0x175050, shirt: 0x175050, longSleeve: true });
  const hipsIdx = BONES.findIndex(b => b[0] === 'hips');
  let hemHips = 0, hemChecked = 0;
  for (let v = 0; v < mother.vertices; v++) {
    const y = mother.positions[v * 3 + 1], z = mother.positions[v * 3 + 2];
    if (y > 0.09 && y < 0.14 && z < -0.13) { hemChecked++;
      for (let k = 0; k < 4; k++)
        if (mother.skinIndices[v * 4 + k] === hipsIdx)
          hemHips = Math.max(hemHips, mother.skinWeights[v * 4 + k]);
    }
  }
  assert.ok(hemChecked > 0 && hemHips <= 0.101, // الباقي عظام تنورة تنسدل خلف المقعد (10:42)
    `ذيل عباية لا يتبع الحوض قاعدًا ${hemHips}`);
  console.log('seq627 critique fixes PASS');
}

/* جولة 07:12 (12 مراجعة): قبضة متدرجة، خصر حذاء، جلابية تتبع الساق */
{
  const gripP = rig(); posePhone(gripP, 0);
  const b = gripP.userData.bones;
  assert.ok(Math.abs(b.index2R.rotation.z) < Math.abs(b.middle2R.rotation.z)
    && Math.abs(b.middle2R.rotation.z) < Math.abs(b.ring2R.rotation.z)
    && Math.abs(b.ring2R.rotation.z) < Math.abs(b.pinky2R.rotation.z),
    'ثني قبضة الموبايل متدرج نحو الخنصر لا ألواح متوازية');
  let waistMinY = 9;
  for (let v = 0; v < g.vertices; v++) {
    if (g.materialIds[v] !== 6) continue;
    const y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
    if (z > -0.030 && z < 0.010) waistMinY = Math.min(waistMinY, y);
  }
  assert.ok(waistMinY <= 0.003, `نعل الحذاء يلامس الأرض بلا قبو عائم ${waistMinY}`); // 09:12
  const mother = buildPersonGeometry({ build: 1.22, hijab: 0xa84357,
    robe: 0x175050, shirt: 0x175050, longSleeve: true });
  const shinIdx = new Set(BONES.map(([n], i) => [n, i])
    .filter(([n]) => /^(shin|skirt)/.test(n)).map(([, i]) => i)); // تنورة قماش (10:42)
  let shinW = 0;
  for (let v = 0; v < mother.vertices; v++) {
    const x = mother.positions[v * 3], y = mother.positions[v * 3 + 1];
    if (y < 0.32 || y > 0.40 || Math.abs(x) < 0.15) continue;
    let w = 0;
    for (let k = 0; k < 4; k++)
      if (shinIdx.has(mother.skinIndices[v * 4 + k])) w += mother.skinWeights[v * 4 + k];
    shinW = Math.max(shinW, w);
  }
  assert.ok(shinW > 0.6, `جلابية عند الساق تتبع الساق قاعدًا ${shinW}`);
  console.log('round0712 fixes PASS');
}

/* جولة 07:27 (12 مراجعة): قبضة موزعة، مقدمة حذاء، ياقة بارزة، ظهر ذيل حر */
{
  assert.ok(Math.abs(walkCycleFor(1) - 1.203) < 1e-9, 'دورة مشي بثني فخذ أقصر (11:42)');
  const gripP = rig(); posePhone(gripP, 0);
  const b = gripP.userData.bones;
  assert.ok(Math.abs(b.index2R.rotation.z) > 0.25
    && Math.abs(b.index2R.rotation.z) < Math.abs(b.pinky2R.rotation.z),
    'ثني العقلة الوسطى حقيقي ومتدرج لا شريط مستقيم');
  let toeMaxX = 0, collarMaxX = 0;
  for (let v = 0; v < g.vertices; v++) {
    const x = Math.abs(g.positions[v * 3]), y = g.positions[v * 3 + 1],
      z = g.positions[v * 3 + 2];
    if (g.materialIds[v] === 6 && z > 0.16) toeMaxX = Math.max(toeMaxX, x);
    if (g.materialIds[v] === 0 && y > 1.47 && y < 1.50 && Math.abs(z) < 0.02)
      collarMaxX = Math.max(collarMaxX, x);
  }
  assert.ok(toeMaxX > 0 && toeMaxX < 0.12, `طرف حذاء أضيق مرفوع ${toeMaxX}`);
  assert.ok(collarMaxX > 0.070 && collarMaxX < 0.090, `ياقة شريط ضيق بارز لا طوق ${collarMaxX}`); // 07:42
  const mother = buildPersonGeometry({ build: 1.22, hijab: 0xa84357,
    robe: 0x175050, shirt: 0x175050, longSleeve: true });
  const shinIdx = new Set(BONES.map(([n], i) => [n, i])
    .filter(([n]) => /^(shin|skirt)/.test(n)).map(([, i]) => i)); // تنورة قماش (10:42)
  let backShin = 0, frontShin = 0;
  for (let v = 0; v < mother.vertices; v++) {
    const y = mother.positions[v * 3 + 1], z = mother.positions[v * 3 + 2];
    if (y > 0.20) continue;
    let w = 0;
    for (let k = 0; k < 4; k++)
      if (shinIdx.has(mother.skinIndices[v * 4 + k])) w += mother.skinWeights[v * 4 + k];
    if (z < -0.12) backShin = Math.max(backShin, w);
    if (z > 0.10) frontShin = Math.max(frontShin, w); // ذيل أمامي أقرب (11:27)
  }
  assert.ok(backShin > 0.55, `ظهر ذيل الجلابية يتبع التنورة قاعدًا فلا بنطلون مكشوف ${backShin}`); // 07:42
  assert.ok(frontShin > 0.5, `أمام الذيل يتبع التنورة/الساق قاعدًا ${frontShin}`);
  console.log('round0727 fixes PASS');
}

/* جولة 07:42 (12 مراجعة): ياقة بطرفين، شعر بحجم، لحية خصلات، مشي شبه خطي */
{
  for (const opts of [{}, { robe: 0xdddddd, beard: 0xd8d2c4 },
      { hijab: 0xa84357, robe: 0x175050, shirt: 0x175050, longSleeve: true, build: 1.22 },
      { detail: 'low', beard: 0xd8d2c4, cap: 0xeeeeee }]) {
    const geo = buildPersonGeometry(opts);
    for (const v of geo.positions) assert.ok(Number.isFinite(v), 'لا NaN في أي variant');
    assert.ok(geo.triangles < 6500, `ميزانية مثلثات ${geo.triangles}`);
  }
  const wp = rig(); poseWalk(wp, Math.PI / 2);
  const wb = wp.userData.bones;
  assert.ok(Math.abs(wb.thighL.rotation.x + 0.34984056122448975) < 1e-9, 'ذروة ثني فخذ أقصر بلا طيران عند ربع الدورة (11:42 FK)');
  poseWalk(wp, Math.PI / 6);
  assert.ok(wb.thighL.rotation.x < -0.12 && wb.thighL.rotation.x > -0.19, `موجة شبه خطية أسرع من الجيبية ${wb.thighL.rotation.x}`);
  assert.ok(Math.abs(wb.chest.rotation.y + wb.hips.rotation.y + wb.head.rotation.y) < 0.06, 'صافي ياو رأس صغير رغم كتف/حوض أكبر (12:27)');
  console.log('round0742 fixes PASS');
}

/* جولة 07:57 (12 مراجعة): حذاء بملف حاد، أصابع أعرض، ظهر جلابية بطيات،
   قبضة موبايل من العقلات، قدم قاعد مسطحة — صفر مثلثات جديدة */
{
  const gp = rig(); posePhone(gp, 0); const pb = gp.userData.bones;
  assert.ok(Math.abs(pb.pinky2R.rotation.z) > 0.60 && Math.abs(pb.index2R.rotation.z) < 0.50, 'مسكة سند/لف وخنصر خارج جسم الموبايل (11:27 FK)');
  assert.ok(Math.abs(pb.thumb2R.rotation.z) < 0.45, 'إبهام مسطح على الشاشة لا مخلب');
  const wp = rig(); poseWalk(wp, Math.PI); const wb = wp.userData.bones;
  assert.ok(wb.head.rotation.y !== 0 || wb.head.rotation.x !== 0, 'رأس مشي حي');
  const sp = rig(); poseSit(sp, 0, { seatHeight: 0.45 }); const sb = sp.userData.bones;
  assert.ok(sb.handL.rotation.y > 0.25 && sb.handR.rotation.y < -0.25, 'كف قاعد على محور الفخذ لا قطري'); // (10:42)
  let hemMin = 9, shoeSide = 0;
  for (let v = 0; v < g.vertices; v++) {
    const y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
    if (y > 0.08 && y < 0.13 && z < -0.05) hemMin = Math.min(hemMin, y);
    if (g.materialIds[v] === 6 && z > 0.15) shoeSide = Math.max(shoeSide, Math.abs(g.positions[v * 3]));
  }
  assert.ok(shoeSide > 0 && shoeSide < 0.125, `مقدمة حذاء أضيق ${shoeSide}`);
  console.log('round0757 fixes PASS');
}

/* جولة 08:12 (12 مراجعة): عين/حجاب/جلابية قاعدة/مشي/شاي/تقاطع — صفر مثلثات */
{
  const tp = rig(); poseTea(tp, 0.8); const tb = tp.userData.bones;
  assert.ok(tb.upperArmR.rotation.x < -0.6, 'رشفة الشاي ترفع العضد للفم');
  const cp = rig(); poseArmsCrossed(cp, 1); const cb = cp.userData.bones;
  assert.ok(cb.forearmL.rotation.x < -1.6 && cb.forearmR.rotation.x < -1.7, 'ساعدان متقاطعان على الصدر');
  const pp = rig(); posePhone(pp, 0); const pb2 = pp.userData.bones;
  assert.ok(Math.abs(pb2.pinky2L.rotation.z) < Math.abs(pb2.pinky2R.rotation.z) + 0.2, 'قبضتا موبايل غير متماثلتين');
  assert.ok(Math.abs(pb2.index2L.rotation.z) > Math.abs(pb2.index2R.rotation.z), 'يمين الموبايل أخف قبضة');
  const sp2 = rig(); poseSit(sp2, 0, { seatHeight: 0.45, lean: 0.65, duck: 1 });
  assert.ok(sp2.userData.bones.thighL.rotation.x < -1.5, 'ميل/وطي الجلوس يعوض الفخذ');
  console.log('round0812 fixes PASS');
}

/* جولة 08:42 (12 مراجعة): عين/نظارة/حجاب/يد/جلابية/حذاء/مشي/جلوس */
{
  assert.equal(walkAmpForSpeed(0), 0, 'سرعة صفر = وقوف لا مشي في المكان');
  assert.ok(walkAmpForSpeed(1.4) > 0.99, 'سرعة مشي كاملة سعة كاملة');
  const mid = FINGERS[1][2].reduce((a, b) => a + b, 0);
  assert.ok(mid >= 0.072 && mid <= 0.076, `وسطى أقصر وأسمك ${mid}`); // (08:57)
  const wp = rig(); poseWalk(wp, 0.4); const wb = wp.userData.bones;
  assert.ok(wb.thighL.rotation.z !== 0, 'نقل وزن معوّض بالفخذ لا زحلقة قدم');
  const half = rig(); poseSit(half, 0, { seatHeight: 0.18, amount: 0.5 });
  const full = rig(); poseSit(full, 0, { seatHeight: 0.18 });
  assert.ok(Math.abs(half.userData.bones.thighL.rotation.x)
    < Math.abs(full.userData.bones.thighL.rotation.x) * 0.75, // رجلان أسرع من الحوض (08:57)
    'انتقال ركوب amount يمزج الوقوف بالجلوس');
  assert.ok(half.userData.bones.hips.position.y
    > full.userData.bones.hips.position.y, 'حوض نصف انتقال أعلى من الجالس');
  for (const opts of [{ glasses: 0x222222 }, { hijab: 0x880e4f, glasses: 0x222222 },
      { detail: 'far', hijab: 0x880e4f, robe: 0x175050, glasses: 0x222222 },
      { beard: 0xd8d2c4, cap: 0xeeeeee, robe: 0xbfb298 }]) {
    const geo = buildPersonGeometry(opts);
    for (const v of geo.positions) assert.ok(Number.isFinite(v), 'لا NaN');
    let wsumBad = 0;
    for (let v = 0; v < geo.vertices; v++) {
      let sum = 0; for (let k = 0; k < 4; k++) sum += geo.skinWeights[v * 4 + k];
      if (Math.abs(sum - 1) > 0.01) wsumBad++;
    }
    assert.equal(wsumBad, 0, 'مجموع أوزان الجلد 1 لكل رأس');
  }
  const far = buildPersonGeometry({ detail: 'far', hijab: 0x880e4f, robe: 0x175050 });
  const low2 = buildPersonGeometry({ detail: 'low', hijab: 0x880e4f, robe: 0x175050 });
  assert.ok(far.triangles < low2.triangles, `بعيد أخف من منخفض ${far.triangles}/${low2.triangles}`);
  console.log('round0842 fixes PASS');
}

/* جولة 08:57 (12 مراجعة، نقد توحة seq717): عين لا نقطة، أنف لا وتد،
   ثنية حجاب مطوية، لحية مموّهة، حذاء أقصر، ظهر لا A-line، UV بلا مسح،
   بعيد بلا ملامح وجه، مشي/جلوس/موبايل طبيعي */
{
  for (const opts of [{}, { detail: 'low' }, { detail: 'far' },
      { hijab: 0x880e4f, robe: 0x175050 }]) {
    const geo = buildPersonGeometry(opts);
    let badU = 0, badV = 0;
    for (let t = 0; t < geo.indices.length; t += 3) {
      const us = [0, 1, 2].map(k => geo.uvs[geo.indices[t + k] * 2]);
      const vs = [0, 1, 2].map(k => geo.uvs[geo.indices[t + k] * 2 + 1]);
      if (Math.max(...us) - Math.min(...us) > 0.20) badU++;
      if (Math.max(...vs) - Math.min(...vs) > 0.40) badV++;
    }
    assert.equal(badU + badV, 0, `UV بلا مسح عبر البلاطة ${badU}/${badV}`);
  }
  const farPlain = buildPersonGeometry({ detail: 'far' });
  assert.ok(farPlain.triangles <= 2670, `بعيد بقزحية وحاجب فقط ${farPlain.triangles}`); // 09:12
  // طرف أنف منحنى لا وتد، وخط تماس غائر خلف الشفتين
  let tipZ = 0, lipZ = 0, contactZ = 0;
  for (let v = 0; v < g.vertices; v++) {
    const x = g.positions[v * 3], y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
    if (Math.abs(x) < 0.003 && y > 1.56 && y < 1.58) tipZ = Math.max(tipZ, z);
    if (Math.abs(x) < 0.003 && y > 1.524 && y < 1.543) lipZ = Math.max(lipZ, z);
    if (Math.abs(x) < 0.003 && y > 1.5325 && y < 1.5345) contactZ = Math.max(contactZ, z);
  }
  assert.ok(tipZ >= 0.095 && tipZ <= 0.0985, // طرف 96.5مم وسقوط أهدأ (10:42)
     `طرف أنف ${tipZ}`);
  assert.ok(lipZ >= 0.083, `شفتان بارزتان لا خط ${lipZ}`);
  // حذاء 262مم وحافة بنطلون ضيقة
  let toeZ = -9, heelZ = 9;
  for (let v = 0; v < g.vertices; v++) {
    const y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
    if (y < 0.03 && Math.abs(g.positions[v * 3]) > 0.04) {
      toeZ = Math.max(toeZ, z); heelZ = Math.min(heelZ, z);
    }
  }
  assert.ok(toeZ - heelZ >= 0.246 && toeZ - heelZ <= 0.252, `طول حذاء ${toeZ - heelZ}`); // 252مم (11:42)
  // لحية رمادية خصلاتها مقروءة لا كتلة
  const hagg = buildPersonGeometry({ beard: 0xb0aca4, cap: 0xeeeeee, robe: 0xbfb298 });
  let lo = 9, hi = -9, robeTail = 0, robeSleeve = 0;
  for (let v = 0; v < hagg.vertices; v++) {
    const x = hagg.positions[v * 3], y = hagg.positions[v * 3 + 1], z = hagg.positions[v * 3 + 2];
    if (y > 1.50 && y < 1.52 && z > 0.05) {
      const l = (hagg.colors[v * 3] + hagg.colors[v * 3 + 1] + hagg.colors[v * 3 + 2]) / 3;
      lo = Math.min(lo, l); hi = Math.max(hi, l);
    }
    if (y < 0.15) robeTail = Math.max(robeTail, Math.abs(x));
    if (y > 1.00 && y < 1.08) robeSleeve = Math.max(robeSleeve, Math.abs(x));
  }
  assert.ok(hi - lo > 0.15, `تباين خصلات لحية ${hi - lo}`);
  assert.ok(robeTail <= 0.245, `ذيل جلابية بلا A-line ${robeTail}`);
  assert.ok(robeSleeve >= 0.240, `كم جلابية واسع ${robeSleeve}`);
  console.log('round0857 fixes PASS');
}

/* جولة 09:12 (12 مراجعة): عين بارزة، ركب جلوس للداخل، مثلثات بعيدة */
{
  const far = buildPersonGeometry({ detail: 'far', glasses: 0x222222 });
  assert.ok(far.triangles > 2400 && far.triangles < 2900, `بعيد بقزحية وحاجب وإطار كامل ${far.triangles}`);
  const rigSit = { userData: { bones: makeBoneRig(), baseHipsY: 0.94 } };
  poseSit(rigSit, 0, { seatHeight: 0.45, lean: 0.3 });
  const b = rigSit.userData.bones;
  assert.ok(b.thighL.rotation.z > 0 && b.thighR.rotation.z < 0, 'ركب الجلوس للداخل لا للجار');
  assert.ok(Math.abs(b.footL.rotation.x + 0.075) < 1e-9, // نعل مستوٍ لا طفو يسار (11:27 FK)
     'قدم الجلوس لا تغوص مع الميلان');
  console.log('round0912 fixes PASS');
}

/* جولة 09:27 (12 مراجعة): مشي أطول خطوة، وش أوسع ملامح، حجاب
   مشروط، جلابية مستقيمة، أوزان زاوية، جلوس كنبة واطية */
{
  const wp = rig(); poseWalk(wp, Math.PI / 2);
  const wb = wp.userData.bones;
  poseWalk(wp, 3 * Math.PI / 2);
  assert.ok(wb.thighL.rotation.x > 0.24 && wb.thighL.rotation.x < 0.32, // بسط 0.288 بلا طيران (10:42)
    `بسط خلفي أقصر من الثني الأمامي ${wb.thighL.rotation.x}`);
  // أنف أعرض وفم أوسع من الهندسة نفسها
  let noseW = 0, mouthW = 0;
  for (let v = 0; v < g.vertices; v++) {
    const x = Math.abs(g.positions[v * 3]), y = g.positions[v * 3 + 1],
      z = g.positions[v * 3 + 2];
    if (y > 1.550 && y < 1.562 && z > 0.06) noseW = Math.max(noseW, x);
    if (y > 1.528 && y < 1.542 && z > 0.07) mouthW = Math.max(mouthW, x);
  }
  assert.ok(noseW > 0.0145 && noseW < 0.017, `جناحا أنف 31مم بأخدود ${noseW}`); // (11:57)
  assert.ok(mouthW > 0.024, `فم أوسع ${mouthW}`);
  // جلوس كنبة واطية: ساق مائلة لقدام لا عمودية بركب مرفوعة
  const lowSeat = rig(); poseSit(lowSeat, 0, { seatHeight: 0.18 });
  const lb = lowSeat.userData.bones;
  assert.ok(lb.shinL.rotation.x - Math.abs(lb.thighL.rotation.x) < 0.35,
    `ساق الكنبة الواطية لقدام ${lb.shinL.rotation.x}`);
  for (const opts of [{}, { hijab: 0x880e4f }, { hijab: 0x880e4f, robe: 0x175050 },
      { robe: 0xbfb298, beard: 0xd8d2c4, cap: 0xeeeeee },
      { detail: 'far', hijab: 0x880e4f, robe: 0x175050 }]) {
    const geo = buildPersonGeometry(opts);
    for (const v of geo.positions) assert.ok(Number.isFinite(v), 'لا NaN');
    let bad = 0;
    for (let v = 0; v < geo.vertices; v++) {
      let sum = 0; for (let k = 0; k < 4; k++) sum += geo.skinWeights[v * 4 + k];
      if (Math.abs(sum - 1) > 0.01) bad++;
    }
    assert.equal(bad, 0, 'أوزان زاوية مجموعها 1');
  }
  console.log('round0927 fixes PASS');
}

/* جولة 09:57 (12 مراجعة): قبضة موبايل FK، وش بملامح لكل شخصية،
   حجاب منحني، لحية مريّشة، حذاء متوازن، عباية جالسة، مشي أهدأ */
{
  assert.ok(Math.abs(PHONE.center[1] - 1.1954) < 1e-9
    && Math.abs(PHONE.center[2] - 0.4408) < 1e-9, 'مركز موبايل FK بين الوسادات (11:27)');
  const gp = rig(); posePhone(gp, 0);
  const gb = gp.userData.bones;
  assert.ok(gb.pinky1L.rotation.z > 0.9, `خنصر تحت قاعدة الموبايل ${gb.pinky1L.rotation.z}`);
  // ملامح وجه: وجه أعرض يوسع الرأس فعلًا، والافتراضي ثابت
  const wide = buildPersonGeometry({ faceW: 1.10, jawW: 1.12 });
  let wideX = 0, baseX = 0;
  for (let v = 0; v < wide.vertices; v++) {
    const y = wide.positions[v * 3 + 1];
    if (y > 1.55 && y < 1.62) wideX = Math.max(wideX, Math.abs(wide.positions[v * 3]));
  }
  for (let v = 0; v < g.vertices; v++) {
    const y = g.positions[v * 3 + 1];
    if (y > 1.55 && y < 1.62) baseX = Math.max(baseX, Math.abs(g.positions[v * 3]));
  }
  assert.ok(wideX > baseX + 0.004, `وجه أعرض هندسيًا ${wideX} مقابل ${baseX}`);
  const corrupt = buildPersonGeometry({ faceW: NaN, jawW: 'x', noseW: Infinity });
  for (const v of corrupt.positions) assert.ok(Number.isFinite(v), 'ملامح فاسدة لا NaN');
  // حذاء متوازن: كعب خلف الكاحل ومقدمة أقصر
  let minZ = 9, maxZ = -9;
  for (let v = 0; v < g.vertices; v++) {
    const y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
    if (y < 0.09) { minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  }
  assert.ok(minZ < -0.065 && maxZ < 0.21, `حذاء متوازن ${minZ}..${maxZ}`);
  for (const opts of [{}, { hijab: 0x880e4f }, { hijab: 0x880e4f, robe: 0x175050 },
      { robe: 0xbfb298, beard: 0xd8d2c4, cap: 0xeeeeee, faceW: 0.93, jawW: 0.88 },
      { detail: 'far', hijab: 0x880e4f, robe: 0x175050 }]) {
    const geo = buildPersonGeometry(opts);
    for (const v of geo.positions) assert.ok(Number.isFinite(v), 'لا NaN');
    let bad = 0;
    for (let v = 0; v < geo.vertices; v++) {
      let sum = 0; for (let k = 0; k < 4; k++) sum += geo.skinWeights[v * 4 + k];
      if (Math.abs(sum - 1) > 0.01) bad++;
    }
    assert.equal(bad, 0, 'أوزان مجموعها 1');
  }
  console.log('round0957 fixes PASS');
}

/* جولة 10:27: استعادة 09:57 بعد كتابة فوقها + 12 مراجعة */
{
  const lens = FINGERS.map(([, , l]) => l[0] + l[1] + l[2]);
  assert.ok(lens[0] / lens[1] > 0.88 && lens[3] / lens[1] > 0.74,
    `نسب أصابع تشريحية ${lens}`); // سبابة/خنصر لا جذوع
  const amp14 = walkAmpForSpeed(1.4);
  assert.ok(amp14 > 1.08 && amp14 < 1.16, `سعة مشي 1.4م/ث ${amp14}`); // إيقاع ~119
  assert.equal(walkAmpForSpeed(0), 0, 'وقوف عند سرعة صفر');
  const far = buildPersonGeometry({ detail: 'far' });
  assert.ok(far.triangles <= 2670, `بعيد داخل السقف ${far.triangles}`);
  const low = buildPersonGeometry({ detail: 'low' });
  assert.ok(low.triangles < 3950, `منخفض أرخص ${low.triangles}`);
  console.log('round1027 fixes PASS');
}

/* جولة 10:42 (12 مراجعة، نقد توحة seq806): ذقن أم مكشوفة، طاقية/
   لحية حاج، حذاء 258مم بأربطة قضبان، تنورة قماش، قبضة FK، مشي بلا طيران */
{
  // حذاء: طول وعرض وطرف وأربطة تصل الجنب
  let zMin = 9, zMax = -9, halfW = 0;
  const laceBands = [0.008, 0.032, 0.056, 0.080].map(() => 0);
  for (let v = 0; v < g.vertices; v++) {
    const x = g.positions[v * 3], y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
    if (g.materialIds[v] === 6 && y < 0.09 && x > 0) {
      zMin = Math.min(zMin, z); zMax = Math.max(zMax, z);
      halfW = Math.max(halfW, x - 0.086);
    }
    if (g.materialIds[v] === 7 && y > 0.045 && y < 0.08 && x > 0.10)
      laceBands.forEach((_, i) => { if (Math.abs(z - [0.008, 0.032, 0.056, 0.080][i]) < 0.004) laceBands[i]++; });
  }
  assert.ok(zMax - zMin <= 0.262 && halfW <= 0.0475, `حذاء 258مم كرة 94مم لا مهرج ${zMax - zMin}/${halfW}`);
  assert.ok(laceBands.every(n => n >= 2), `أربطة قضبان تصل الجنب ${laceBands}`);
  // أم: ذقن جلد مكشوفة ولا قماش ثنية أمامها
  const mother = buildPersonGeometry({ faceW: 1.06, jawW: 1.04, height: 1.58,
    build: 1.22, skin: 0xb07d5f, hijab: 0xa84357, robe: 0x1c1c1e, longSleeve: true });
  let chinY = 9, clothFront = 0;
  for (let v = 0; v < mother.vertices; v++) {
    const x = mother.positions[v * 3], y = mother.positions[v * 3 + 1], z = mother.positions[v * 3 + 2];
    const r = mother.colors[v * 3], gg = mother.colors[v * 3 + 1], bb = mother.colors[v * 3 + 2];
    if (Math.abs(x) < 0.015 && z > 0.05 && y > 1.45 && y < 1.56 && r > 0.3 && r > gg && gg > bb) // طور رأس نصف خطوة (11:42)
      chinY = Math.min(chinY, y);
    if (mother.materialIds[v] === 5 && Math.abs(x) < 0.015 && y > 1.48 && y < 1.54 && z > 0.085) clothFront++;
  }
  assert.ok(chinY <= 1.515, `ذقن الأم مكشوفة ${chinY}`);
  assert.ok(clothFront <= 6, `لا مريلة حجاب أمام الذقن ${clothFront}`);
  // حاج: طاقية لا خوذة ولحية بارزة عن الخد وأفتح
  const hagg = buildPersonGeometry({ faceW: 0.96, jawW: 0.91, browT: 1.35,
    build: 0.82, skin: 0xa9714b, robe: 0xa89a7c, cap: 0xe9e3d3,
    beard: 0xf4f1e8, hair: 0x9d988e, longSleeve: true });
  let capX = 0, beardX = 0, lum = 0, lumN = 0;
  for (let v = 0; v < hagg.vertices; v++) {
    const x = hagg.positions[v * 3], y = hagg.positions[v * 3 + 1], z = hagg.positions[v * 3 + 2];
    if (hagg.materialIds[v] === 7 && y > 1.63) capX = Math.max(capX, Math.abs(x));
    if (hagg.materialIds[v] === 4) {
      beardX = Math.max(beardX, Math.abs(x));
      if (Math.abs(x) < 0.03 && z > 0.04) {
        lum += (hagg.colors[v * 3] + hagg.colors[v * 3 + 1] + hagg.colors[v * 3 + 2]) / 3; lumN++;
      }
    }
  }
  assert.ok(capX <= 0.078, `طاقية تتبع الوجه لا خوذة ${capX}`);
  assert.ok(beardX >= 0.068 && lum / lumN >= 0.45 && lum / lumN <= 0.62, `لحية بارزة فاتحة ${beardX}/${lum / lumN}`);
  // تنورة قماش: عظام مستخدمة في الجلابية، جلوس يزيحها ووقوف يعيدها
  const robeGeo = buildPersonGeometry({ robe: 0xbfb298, longSleeve: true });
  const usedRobe = new Set(robeGeo.skinIndices);
  for (const i of [47, 48, 49]) assert.ok(usedRobe.has(i), `عظمة تنورة ${i} مستخدمة`);
  const sitP = rig(); poseSit(sitP, 0, { seatHeight: 0.45 });
  assert.ok(sitP.userData.bones.skirtFront.position.z > 0.30, 'لوح تنورة أمامي جالسًا');
  assert.ok(sitP.userData.bones.skirtBackL.position.z < -0.09, 'ظهر تنورة خلف المقعد');
  poseIdle(sitP, 0);
  assert.ok(Math.abs(sitP.userData.bones.skirtFront.position.z - 0.02) < 1e-9,
    'تنورة تعود لموضع الربط واقفة بلا تسرب');
  // موبايل: ظهر وشاشة يقرآن، ومركز FK الجديد
  const pg = buildPhoneGeometry();
  assert.ok(pg.body.triangles + pg.screen.triangles < 400, 'موبايل داخل الميزانية');
  assert.ok(hasColor(pg.body, 0x3a4356) && hasColor(pg.body, 0x8fa3bf),
    'ظهر موبايل وجزيرة/شعار لا لوح أسود');
  let scrMaxX = 0, scrMaxY = 0;
  for (let v = 0; v < pg.screen.vertices; v++) {
    scrMaxX = Math.max(scrMaxX, Math.abs(pg.screen.positions[v * 3]));
    scrMaxY = Math.max(scrMaxY, Math.abs(pg.screen.positions[v * 3 + 1]));
  }
  assert.ok(scrMaxX > 0.034 && scrMaxY > 0.068, `شاشة 70x137 ${scrMaxX}/${scrMaxY}`);
  console.log('round1042 fixes PASS');
}

{ // جولة 11:27: رد على نقد توحة seq822 (حجاب لوح، حواجب غاضبة، لحية قناع،
  // طاقية خوذة، أصابع صناديق، حذاء مهرج، تنورة صندوق، جلابية أنبوبة)
  const mother2 = buildPersonGeometry({ faceW: 1.06, jawW: 1.04, build: 1.22,
    skin: 0xb07d5f, hijab: 0x9a3548, robe: 0x1c1c1e, longSleeve: true });
  // حجاب: طيات أمامية بعمق مقاس وحافة ملفوفة غامقة البطن
  let drapeZ = [], hemDark = 0;
  for (let v = 0; v < mother2.vertices; v++) {
    const x = mother2.positions[v * 3], y = mother2.positions[v * 3 + 1], z = mother2.positions[v * 3 + 2];
    if (mother2.materialIds[v] === 5 && y > 1.24 && y < 1.30 && z > 0.08) drapeZ.push([x, z]);
    if (mother2.materialIds[v] === 5 && y > 1.24 && y < 1.28 &&
        (mother2.colors[v * 3] + mother2.colors[v * 3 + 1] + mother2.colors[v * 3 + 2]) / 3 < 0.23) hemDark++;
  }
  const zRange = Math.max(...drapeZ.map(d => d[1])) - Math.min(...drapeZ.map(d => d[1]));
  assert.ok(zRange > 0.012, `طيات حجاب بعمق ${zRange}`);
  assert.ok(hemDark >= 4, `بطن حافة حجاب غامق ${hemDark}`);
  // حواجب: لا رأس حاجب داخل 10مم من الوسط، والطرف الداخلي ليس أخفض من الخارجي بكثير
  const plain = buildPersonGeometry({});
  let browInnerY = [], browOuterY = [], browNearMid = 0;
  for (let v = 0; v < plain.vertices; v++) {
    const x = plain.positions[v * 3], y = plain.positions[v * 3 + 1], z = plain.positions[v * 3 + 2];
    const lum = (plain.colors[v * 3] + plain.colors[v * 3 + 1] + plain.colors[v * 3 + 2]) / 3;
    if (y > 1.615 && y < 1.635 && z > 0.045 && lum < 0.16) {
      if (Math.abs(x) < 0.010) browNearMid++;
      if (Math.abs(x) > 0.010 && Math.abs(x) < 0.024) browInnerY.push(y);
      if (Math.abs(x) > 0.042 && Math.abs(x) < 0.056) browOuterY.push(y);
    }
  }
  assert.equal(browNearMid, 0, 'فجوة بين الحاجبين 22مم');
  const mean = a => a.reduce((p, q) => p + q, 0) / a.length;
  assert.ok(browInnerY.length && browOuterY.length &&
    mean(browInnerY) > mean(browOuterY) - 0.002,
    `حاجب لا يغضب: داخلي ${mean(browInnerY)} خارجي ${mean(browOuterY)}`);
  // لحية: عرض يتناقص لأعلى (ترييش) ولأسفل (طرف U) لا لوح
  const hagg2 = buildPersonGeometry({ faceW: 0.96, jawW: 0.91, build: 0.82,
    skin: 0xa9714b, robe: 0xa89a7c, cap: 0xe9e3d3, beard: 0xf4f1e8, hair: 0x9d988e, longSleeve: true });
  const bandX = (y0, y1) => { let m = 0;
    for (let v = 0; v < hagg2.vertices; v++)
      if (hagg2.materialIds[v] === 4 && hagg2.positions[v * 3 + 1] > y0 && hagg2.positions[v * 3 + 1] < y1)
        m = Math.max(m, Math.abs(hagg2.positions[v * 3]));
    return m; };
  assert.ok(bandX(1.54, 1.57) < bandX(1.47, 1.50) * 1.35, 'لحية أعرض عند الخد بحد معقول');
  assert.ok(bandX(1.44, 1.47) < bandX(1.47, 1.50) * 0.75,
    `طرف لحية U ضيق ${bandX(1.44, 1.47)}/${bandX(1.47, 1.50)}`);
  // طاقية: لا رف — عرضها قريب من الرأس العاري وقمتها فوقه بقليل
  const bare = buildPersonGeometry({ faceW: 0.96, jawW: 0.91 });
  let capTop = 0, capW2 = 0, headTop = 0, headW = 0;
  for (let v = 0; v < hagg2.vertices; v++) {
    if (hagg2.materialIds[v] === 7 && hagg2.positions[v * 3 + 1] > 1.63) {
      capTop = Math.max(capTop, hagg2.positions[v * 3 + 1]);
      capW2 = Math.max(capW2, Math.abs(hagg2.positions[v * 3]));
    }
  }
  for (let v = 0; v < bare.vertices; v++) {
    headTop = Math.max(headTop, bare.positions[v * 3 + 1]);
    if (bare.positions[v * 3 + 1] > 1.63 && bare.positions[v * 3 + 1] < 1.68)
      headW = Math.max(headW, Math.abs(bare.positions[v * 3]));
  }
  assert.ok(capW2 <= headW + 0.012, `طاقية ملاصقة ${capW2}/${headW}`);
  assert.ok(capTop - headTop > 0.001 && capTop - headTop < 0.035, `قمة طاقية ${capTop - headTop}`);
  // أصابع: نورمال قطرية (أنبوب لا صندوق) في منطقة الأصابع
  let diag = 0, fingerVerts = 0;
  for (let v = 0; v < plain.vertices; v++) {
    const x = plain.positions[v * 3], y = plain.positions[v * 3 + 1];
    if (Math.abs(x) > 0.20 && y > 0.68 && y < 0.78) {
      fingerVerts++;
      const n = [plain.normals[v * 3], plain.normals[v * 3 + 1], plain.normals[v * 3 + 2]];
      if (n.every(c => Math.abs(c) < 0.85)) diag++;
    }
  }
  assert.ok(fingerVerts > 40 && diag / fingerVerts > 0.15,
    `أصابع أنبوبية ${diag}/${fingerVerts}`);
  // حذاء: طرف كليل عريض وارتفاعه لا ينهار
  let tipW = 0, ballW = 0, tipTop = 0;
  for (let v = 0; v < plain.vertices; v++) {
    const x = plain.positions[v * 3], y = plain.positions[v * 3 + 1], z = plain.positions[v * 3 + 2];
    if (plain.materialIds[v] === 6 && x > 0) {
      if (z > 0.16) { tipW = Math.max(tipW, Math.abs(x - 0.086)); tipTop = Math.max(tipTop, y); }
      if (z > 0.08 && z < 0.12) ballW = Math.max(ballW, Math.abs(x - 0.086));
    }
  }
  assert.ok(tipW > 0.014 && tipW / ballW > 0.35, `طرف حذاء كليل ${tipW}/${ballW}`);
  assert.ok(tipTop > 0.018, `ارتفاع طرف الحذاء ${tipTop}`);
  // جلابية: عمق/عرض مقطع الخصر والذيل لا مستطيل
  const robe2 = buildPersonGeometry({ robe: 0xbfb298, longSleeve: true });
  const section = (y0, y1, clip = 0.175) => { let mx = 0, mz0 = 9, mz1 = -9;
    for (let v = 0; v < robe2.vertices; v++) {
      const y = robe2.positions[v * 3 + 1];
      if (robe2.materialIds[v] === 2 && y > y0 && y < y1 && Math.abs(robe2.positions[v * 3]) < clip) { // جسم الجلابية لا أكمامها
        mx = Math.max(mx, Math.abs(robe2.positions[v * 3]));
        mz0 = Math.min(mz0, robe2.positions[v * 3 + 2]); mz1 = Math.max(mz1, robe2.positions[v * 3 + 2]);
      }
    } return [mx * 2, mz1 - mz0]; };
  const [waistW, waistD] = section(1.09, 1.13), [hemW, hemD] = section(0.10, 0.16, 0.30); // ذيل بلا قص يخنق قياسه (11:42)
  assert.ok(waistD / waistW > 0.45 && waistD / waistW < 0.9, `مقطع خصر ${waistD / waistW}`);
  assert.ok(hemW > waistW * 1.02, `ذيل أوسع من الخصر ${hemW}/${waistW}`);
  // تنورة جالسة: دوران قماش لا ترجمة فقط، وعودة نظيفة
  const sit2 = rig(); poseSit(sit2, 0, { seatHeight: 0.45 });
  assert.ok(sit2.userData.bones.skirtFront.rotation.x > 0.04, 'لوح أمامي يتناقص بدوران');
  assert.ok(sit2.userData.bones.skirtBackL.rotation.x < -0.05, 'ظهر تنورة يتقارب بدوران');
  assert.ok(Math.abs(sit2.userData.bones.skirtBackL.position.x) < 0.06, 'جنب تنورة لا ينتشر كصندوق');
  poseIdle(sit2, 0);
  assert.ok(Math.abs(sit2.userData.bones.skirtFront.rotation.x) < 1e-9, 'دوران تنورة يعود واقفًا');
  // فرامل موتوسيكل تطبق فعلًا، وخيارات idle لا تسقط في الشاي
  const moto = rig(); poseMotorcycle(moto, 0, { brake: 1 });
  const moto0 = rig(); poseMotorcycle(moto0, 0, {});
  assert.ok(moto.userData.bones.footR.rotation.x > moto0.userData.bones.footR.rotation.x + 0.1,
    'فرامل تضغط القدم');
  assert.ok(moto.userData.bones.chest.rotation.x > moto0.userData.bones.chest.rotation.x + 0.05,
    'جسم يندفع مع الفرملة');
  console.log('round1127 fixes PASS');
}

/* جولة 11:42 (12 مراجعة): دورة مشي، سلم حواجب، حذاء جهتين، تنورة متماثلة */
{
  assert.ok(Math.abs(walkCycleFor(0) - 0.094) < 1e-9 && Math.abs(walkCycleFor(2) - 1.617) < 1e-9
    && Math.abs(walkCycleFor(NaN) - 1.203) < 1e-9, 'دورة مشي مقصوصة الطرفين وفاسد آمن');
  let prev = 0;
  for (const a of [0.08, 0.3, 0.5, 0.71, 0.85, 1, 1.25, 1.45]) {
    assert.ok(walkCycleFor(a) > prev, `دورة مشي رتيبة عند ${a}`); prev = walkCycleFor(a);
  }
  const browSpan = browT => { const geo = buildPersonGeometry({ browT });
    let mn = 9, mx = -9;
    for (let v = 0; v < geo.vertices; v++) {
      const x = geo.positions[v * 3], y = geo.positions[v * 3 + 1], z = geo.positions[v * 3 + 2];
      if (x > 0.008 && x < 0.06 && y > 1.612 && y < 1.642 && z > 0.04) {
        mn = Math.min(mn, y); mx = Math.max(mx, y);
      }
    } return mx - mn; };
  const browGeo125 = buildPersonGeometry({ browT: 1.25 });
  const browGeo135 = buildPersonGeometry({ browT: 1.35 });
  let browDelta = 0;
  for (let i = 0; i < browGeo125.positions.length; i++)
    browDelta = Math.max(browDelta, Math.abs(browGeo125.positions[i] - browGeo135.positions[i]));
  assert.ok(browDelta > 0.0002 && browSpan(1.25) > browSpan(0.7),
    `حاجب 1.35 يختلف هندسيًا عن 1.25 لا قص صامت ${browDelta}`);
  for (const side of [-1, 1]) {
    let toe = -9, heel = 9, ball = 0;
    for (let v = 0; v < g.vertices; v++) {
      const x = g.positions[v * 3], y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
      if (g.materialIds[v] === 6 && Math.sign(x) === side && y < 0.07) {
        toe = Math.max(toe, z); heel = Math.min(heel, z);
        ball = Math.max(ball, Math.abs(Math.abs(x) - 0.086));
      }
    }
    assert.ok(toe - heel >= 0.246 && toe - heel <= 0.252 && ball > 0.03 && ball <= 0.0475,
      `حذاء جهة ${side}: طول ${toe - heel} وعرض مشط ${ball * 2}`);
  }
  const sit3 = rig(); poseSit(sit3, 0, { seatHeight: 0.45 });
  const sb = sit3.userData.bones;
  assert.ok(Math.abs(sb.skirtBackL.position.x + sb.skirtBackR.position.x) < 1e-9
    && Math.abs(sb.skirtBackL.position.z - sb.skirtBackR.position.z) < 1e-9
    && Math.abs(sb.skirtBackL.rotation.z + sb.skirtBackR.rotation.z) < 1e-9,
    'تنورة خلفية متماثلة الجهتين');
  poseWalk(sit3, 0, 1);
  assert.ok(Math.abs(sb.skirtFront.position.z - 0.02) < 1e-9
    && Math.abs(sb.skirtBackL.position.x + 0.02) < 1e-9
    && Math.abs(sb.skirtBackR.position.x - 0.02) < 1e-9,
    'مواضع تنورة تعود لوضع الربط بعد الجلوس ثم المشي');
  console.log('round1142 fixes PASS');
}

/* جولة 11:57 (12 مراجعة، نقد توحة seq860): عين لا نقطة، أنف بسطح
   وكرة طرف، لحية مريّشة بلا قص أبيض، حذاء كليل أعلى مشطًا، ظهر
   جلابية بلوحين، أصابع منفصلة، مقعدة مغطاة */
{
  let scl = [9, -9, 9, -9], iri = [9, -9, 9, -9];
  for (let v = 0; v < g.vertices; v++) {
    const x = g.positions[v * 3], y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
    if (g.materialIds[v] !== 0 || Math.abs(y - 1.604) > 0.014
      || Math.abs(x - 0.0315) > 0.02 || z < 0.055) continue;
    const lum = (g.colors[v * 3] + g.colors[v * 3 + 1] + g.colors[v * 3 + 2]) / 3;
    const t = lum > 0.65 ? scl : lum < 0.4 ? iri : null;
    if (!t) continue;
    t[0] = Math.min(t[0], x); t[1] = Math.max(t[1], x);
    t[2] = Math.min(t[2], y); t[3] = Math.max(t[3], y);
  }
  assert.ok(scl[1] - scl[0] >= 0.026 && scl[3] - scl[2] >= 0.0105,
    `بياض عين مقروء ${scl[1] - scl[0]}x${scl[3] - scl[2]}`);
  assert.ok(iri[1] - iri[0] >= 0.0105, `قزحية لا نقطة ${iri[1] - iri[0]}`);
  let tipZ = 0;
  for (let v = 0; v < g.vertices; v++) {
    const x = g.positions[v * 3], y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
    if (Math.abs(x) < 0.025 && y > 1.55 && y < 1.585 && z > 0.055) tipZ = Math.max(tipZ, z);
  }
  let hw6 = 0;
  for (let v = 0; v < g.vertices; v++) {
    const x = Math.abs(g.positions[v * 3]), y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
    if (y > 1.55 && y < 1.585 && z > tipZ - 0.006) hw6 = Math.max(hw6, x);
  }
  assert.ok(tipZ > 0.093 && tipZ < 0.099 && hw6 >= 0.007,
    `طرف أنف بسطح لا وتد ${tipZ}/${hw6}`);
  const hagg57 = buildPersonGeometry({ beard: 0xf4f1e8, cap: 0xe9e3d3,
    robe: 0xa89a7c, skin: 0xa9714b });
  let bn = 0, bmid = 0, bmax = 0;
  for (let v = 0; v < hagg57.vertices; v++) {
    const y = hagg57.positions[v * 3 + 1], z = hagg57.positions[v * 3 + 2];
    if (hagg57.materialIds[v] !== 4 || y < 1.52 || y > 1.56 || z < 0.02) continue;
    const lum = (hagg57.colors[v * 3] + hagg57.colors[v * 3 + 1]
      + hagg57.colors[v * 3 + 2]) / 3;
    bn++; bmax = Math.max(bmax, lum);
    if (lum > 0.25 && lum < 0.55) bmid++;
  }
  assert.ok(bn > 10 && bmid / bn >= 0.35 && bmax <= 0.75,
    `حافة لحية مريّشة بلا قص ${bmid}/${bn}/${bmax}`);
  for (const [z0, topMin] of [[0.084, 0.048], [0.124, 0.038], [0.156, 0.028]]) {
    let top = 0;
    for (let v = 0; v < g.vertices; v++) {
      const x = g.positions[v * 3], y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
      if (g.materialIds[v] === 6 && x > 0 && Math.abs(z - z0) < 0.004) top = Math.max(top, y);
    }
    assert.ok(top >= topMin, `مشط حذاء عالٍ عند ${z0}: ${top}`);
  }
  const robe57 = buildPersonGeometry({ robe: 0xbfb298, longSleeve: true });
  const backZ = c => { let mz = 9;
    for (let v = 0; v < robe57.vertices; v++) {
      const x = robe57.positions[v * 3], y = robe57.positions[v * 3 + 1],
        z = robe57.positions[v * 3 + 2];
      if (robe57.materialIds[v] === 2 && y > 1.24 && y < 1.32
        && Math.abs(Math.abs(x) - c) < 0.02) mz = Math.min(mz, z);
    } return mz; };
  assert.ok(backZ(0.06) < backZ(0) - 0.002,
    `لوحا كتف أبرز من أخدود العمود ${backZ(0.06)}/${backZ(0)}`);
  const fz = FINGERS.map(f => f[1]);
  for (let i = 0; i < 3; i++)
    assert.ok(fz[i] - fz[i + 1] >= 0.020, `تباعد أصابع ${fz}`);
  const gp57 = rig(); posePhone(gp57, 0);
  const fans = ['index1L', 'middle1L', 'ring1L', 'pinky1L']
    .map(n => gp57.userData.bones[n].rotation.y);
  const fansR = ['index1R', 'middle1R', 'ring1R', 'pinky1R']
    .map(n => gp57.userData.bones[n].rotation.y);
  assert.ok(Math.abs(fansR[0] - fans[0]) > 0.03, 'صفوف قبضة متشابكة لا متطابقة');
  const wp57 = rig(); poseWalk(wp57, 5.59, 1.12);
  assert.ok(wp57.userData.bones.shinL.rotation.x > 0.5
    || wp57.userData.bones.shinR.rotation.x > 0.5, 'ركبة تأرجح مثنية فعلًا');
  console.log('round1157 fixes PASS');
}

/* جولة 12:27 (12 مراجعة حركة): أرجحة تُقرأ من الخلف، شخصية
   مشية لكل فرد، وقفة بحدث، تلويح بغلاف — صفر مثلثات */
{
  const rigG = gait => ({ userData: { bones: makeBoneRig(), baseHipsY: 0.94,
    seed: 3, gait } });
  const plain = rigG(undefined);
  let armMax = 0, chestYaw = 0;
  for (let ph = 0; ph < Math.PI * 2; ph += 0.1) {
    const bb = poseWalk(plain, ph, 1.12);
    armMax = Math.max(armMax, Math.abs(bb.upperArmL.rotation.x));
    chestYaw = Math.max(chestYaw, Math.abs(bb.chest.rotation.y));
  }
  assert.ok(armMax > 0.38, `أرجحة ذراع تقرأ من الخلف ${armMax}`);
  assert.ok(chestYaw > 0.13, `كتف ضد حوض ${chestYaw}`);
  const hagg = rigG({ arm: 0.55, stoop: 0.16, sway: 0.7, bob: 0.55, knee: 0.65,
    spread: 1, toe: 1, stride: 0.82, speed: 0.72 });
  const bro = rigG({ arm: 1.25, stoop: 0.02, sway: 0.8, bob: 1.3, knee: 1.25,
    spread: 1, toe: 1, stride: 1.05, speed: 1.18 });
  poseWalk(hagg, 1.2, 1.12); poseWalk(bro, 1.2, 1.12);
  assert.ok(Math.abs(bro.userData.bones.upperArmL.rotation.x)
    > Math.abs(hagg.userData.bones.upperArmL.rotation.x) + 0.1,
    'شخصية مشية: أخ أرجح من حاج');
  assert.ok(hagg.userData.bones.chest.rotation.x
    > bro.userData.bones.chest.rotation.x + 0.08, 'انحناء حاج ظاهر');
  const w0 = poseWave(rigG(undefined), 0.5, { amount: 0 });
  const w1 = poseWave(rigG(undefined), 0.5, { amount: 1 });
  assert.ok(w0.upperArmR.rotation.z < 0.3 && w1.upperArmR.rotation.z > 2.2,
    'تلويح بغلاف رفع/إنزال');
  let fidSeen = false, swayMax = 0;
  const idl = rigG(undefined);
  for (let t = 0; t < 30; t += 0.25) {
    const bb = poseIdle(idl, t);
    if (bb.forearmL.rotation.x < -0.45 || bb.forearmR.rotation.x < -0.5)
      fidSeen = true;
    swayMax = Math.max(swayMax, Math.abs(bb.hips.position.x));
  }
  assert.ok(fidSeen, 'فيدجت وقفة مجدول يحدث فعلًا');
  assert.ok(swayMax > 0.03, `نقل وزن وقفة يقرأ ${swayMax}`);
  console.log('round1227 fixes PASS');
}

/* انتقالات 12:42: وقوف/مشي/لف/قعود/موبايل بلا قفزات */
{
  const still = poseWalk(rig(), Math.PI / 2, 0);
  const idle = poseIdle(rig(), 0);
  assert.ok(Math.abs(still.thighL.rotation.x - idle.thighL.rotation.x) < 0.02
    && Math.abs(still.hips.position.y - 0.94) < 0.006,
    'سعة صفر تتقارب لوقفة idle لا محايد');
  const capped = poseWalk(rig(), Math.PI / 2, 0.81, { speed: 0.12 });
  const uncapped = poseWalk(rig(), Math.PI / 2, 0.81);
  assert.ok(Math.abs(capped.thighL.rotation.x)
    < Math.abs(uncapped.thighL.rotation.x) * 0.6,
    'سعة مقصوصة بالسرعة عند الفرملة');
  const turn = poseWalk(rig(), 0.4, 1, { turnRate: 2 });
  const straight = poseWalk(rig(), 0.4, 1);
  assert.ok(turn.head.rotation.y > straight.head.rotation.y + 0.3
    && turn.chest.rotation.z < straight.chest.rotation.z - 0.05,
    'رأس يقود اللفة وميل لداخل المنعطف');
  const accel = poseWalk(rig(), 0.4, 1, { accel: 2 });
  assert.ok(accel.chest.rotation.x > straight.chest.rotation.x + 0.04,
    'ميل تسارع بالجذع');
  const sit0 = poseSit(rig(), 0, { seatHeight: 0.18, amount: 0 });
  assert.ok(Math.abs(sit0.thighL.rotation.x - idle.thighL.rotation.x) < 0.02
    && sit0.upperArmL.rotation.z < -0.05,
    'قعود amount=0 وقفة حية لا صفر');
  const sitMid = poseSit(rig(), 0, { seatHeight: 0.18, amount: 0.5, duck: 1 });
  const sitFull = poseSit(rig(), 0, { seatHeight: 0.18, amount: 1, duck: 1 });
  assert.ok(sitMid.chest.rotation.x > sitFull.chest.rotation.x * 0.7,
    'وطي باب لا يتقلص مع مزج القعود');
  const ph0 = posePhone(rig(), 0, { amount: 0 });
  assert.ok(ph0.forearmL.rotation.x > -0.6, 'موبايل amount=0 بلا قفزة كوع');
  let prev = null, maxJump = 0;
  for (let a = 0; a <= 1.001; a += 1 / 60) {
    const w = poseWave(rig(), 0.5, { amount: a, waveT: 0.5 });
    if (prev !== null) maxJump = Math.max(maxJump,
      Math.abs(w.index1R.rotation.z - prev));
    prev = w.index1R.rotation.z;
  }
  assert.ok(maxJump < 0.05, `أصابع تلويح مستمرة بلا عتبة ${maxJump}`);
  console.log('round1242 fixes PASS');
}

/* جولة 13:12: استقرار باب، ضمّ قدمين، مقبض سقف متدرج، إحياء وضعيات */
{
  const settle0 = poseDoorSettle(rig(), 0, { amount: 0 });
  const settle1 = poseDoorSettle(rig(), 0, { amount: 1 });
  const idle0 = poseIdle(rig(), 0);
  assert.ok(settle0.hips.position.y < idle0.hips.position.y - 0.08
    && settle0.chest.rotation.x > idle0.chest.rotation.x + 0.1,
    'استقرار باب يبدأ منحنيًا من العتبة');
  assert.ok(Math.abs(settle1.chest.rotation.x - idle0.chest.rotation.x) < 1e-9
    && Math.abs(settle1.hips.position.y - idle0.hips.position.y) < 1e-9,
    'استقرار باب amount=1 وقفة idle حرفيًا');
  const driveRig = rig(); const chestBefore = driveRig.userData.bones.chest.rotation.x;
  applyDoorSettle(driveRig, 0, 1);
  assert.ok(driveRig.userData.bones.chest.rotation.x > chestBefore + 0.05,
    'استقرار قعود جمعي فوق قبضة الطارة');
  const noTuck = poseSit(rig(), 0, { seatHeight: 0.18 });
  const tucked = poseSit(rig(), 0, { seatHeight: 0.18, tuck: 1 });
  assert.ok(tucked.shinL.rotation.x > noTuck.shinL.rotation.x + 0.4
    && tucked.footL.rotation.x > noTuck.footL.rotation.x + 0.2,
    'ضمّ قدمين يرفع النعلين عن أرضية الانزلاق');
  const strapMid = poseSit(rig(), 0, { seatHeight: 0.18, strapAmt: 0.5 });
  const strapFull = poseSit(rig(), 0, { seatHeight: 0.18, strapAmt: 1 });
  assert.ok(strapMid.upperArmR.rotation.x < noTuck.upperArmR.rotation.x - 0.5
    && strapMid.upperArmR.rotation.x > strapFull.upperArmR.rotation.x + 0.5,
    'مقبض سقف يتمزج لا يقفز فخذ↔سقف');
  const look0 = poseIdle(rig(), 3, { seed: 3.7, lookYaw: 0, lookAmt: 0 });
  const lookNone = poseIdle(rig(), 3, { seed: 3.7 });
  assert.ok(Math.abs(look0.head.rotation.y - lookNone.head.rotation.y) < 0.02,
    'lookYaw=0 لا يقفز بالرأس (مزج محدب)');
  let blinks = 0, prevBlink = 0;
  for (let t = 0; t < 120; t += 0.05) {
    const bl = gazeAt(t, 3.7).blink;
    if (bl > 0.5 && prevBlink <= 0.5) blinks++;
    prevBlink = bl;
  }
  assert.ok(blinks >= 8 && blinks <= 40, `غمضات منفصلة معقولة العدد ${blinks}`);
  const armsA = poseArmsCrossed(rig(), 1, { seed: 1 });
  const armsB = poseArmsCrossed(rig(), 1, { seed: 8 });
  assert.ok(Math.abs(armsA.forearmL.rotation.x - armsB.forearmL.rotation.x) > 0.01
    || Math.abs(armsA.forearmR.rotation.x - armsB.forearmR.rotation.x) > 0.01,
    'ذراعان متقاطعتان تختلفان بالبذرة');
  console.log('round1312 fixes PASS');
}
