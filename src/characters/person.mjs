/* شخصية إجرائية بجسم واحد — شريحة شهد (الشخصيات والبيت)
 *
 * أمر سيف seq249: «الشخصيات عايز شكلها واقعي وجسم واحد مش مقسوم
 * والمفاصل تحسها بعيدة عن بعض وتحسه كرتوني».
 *
 * بدل كبسولات منفصلة (جذع/راس/دراعات/رجلين كل واحدة Mesh وبعيدة عن
 * بعض)، هنا الشخصية كلها SkinnedMesh واحد:
 *  - شبكة واحدة مدموجة (positions/normals/colors/skinIndex/skinWeight)
 *    برسم واحد (draw call واحد) لكل شخصية.
 *  - هيكل عظام واحد من 17 عظمة بمفاصل تشريحية داخل حجم الجسم:
 *    الكتف عند ±0.20م والجذع نصف عرضه 0.166م، فالعضلة الدالية
 *    (نصف قطرها 0.065م) تتداخل مع الجذع ولا تترك فجوة.
 *  - مقاسات بالغ واقعية لطول 1.72م: الرأس 0.23م (1/7.5 من الطول)،
 *    العضد 0.29م، الساعد 0.26م، اليد 0.18م، الفخذ 0.43م،
 *    الساق 0.39م، القدم 0.26م.
 *  - أوزان جلد ناعمة smoothstep حول كل مفصل (تأثيران كحد أقصى لكل
 *    رأس، والمجموع 1 دائمًا) حتى لا تنفصل الأطراف عند الثني.
 *  - ملامح: أنف وأذنان وعينان مدمجة في نفس الشبكة، وشعر أو حجاب
 *    بثنية على الكتفين، وملابس بألوان رؤوس (قميص/بنطلون/حذاء).
 *
 * buildPersonGeometry لا يعتمد على THREE ويُختبر في Node مباشرة.
 * makePerson يركّب الناتج على THREE الممرَّر من index.html.
 */

export const PERSON_HEIGHT = 1.72;

/* العظام: الاسم، الأب، وموضع المفصل العالمي في وضع الربط (متر).
   +Y لأعلى، +Z للأمام، اليسار عند -X مثل كود index الحالي. */
export const BONES = [
  ['hips', null, [0, 0.94, 0]],
  ['spine', 'hips', [0, 1.06, 0]],
  ['chest', 'spine', [0, 1.22, 0]],
  ['neck', 'chest', [0, 1.44, 0]],
  ['head', 'neck', [0, 1.52, 0.01]],
  ['upperArmL', 'chest', [-0.20, 1.42, 0]],
  ['forearmL', 'upperArmL', [-0.20, 1.13, 0]],
  ['handL', 'forearmL', [-0.20, 0.87, 0]],
  ['upperArmR', 'chest', [0.20, 1.42, 0]],
  ['forearmR', 'upperArmR', [0.20, 1.13, 0]],
  ['handR', 'forearmR', [0.20, 0.87, 0]],
  ['thighL', 'hips', [-0.095, 0.90, 0]],
  ['shinL', 'thighL', [-0.09, 0.47, 0.005]],
  ['footL', 'shinL', [-0.085, 0.08, -0.02]],
  ['thighR', 'hips', [0.095, 0.90, 0]],
  ['shinR', 'thighR', [0.09, 0.47, 0.005]],
  ['footR', 'shinR', [0.085, 0.08, -0.02]],
];
const BONE_INDEX = Object.fromEntries(BONES.map(([n], i) => [n, i]));

const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = (v, a, b) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = c => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
const shade = (c, f) => c.map(v => Math.max(0, Math.min(1, v * f)));

/* وزن بين عظمتين حول مفصل عند ارتفاع yJoint: انتقال smoothstep
   بعرض يقارب قطر الطرف، و50/50 عند خط المفصل نفسه فقط. */
function jointWeight(y, yJoint, halfWidth, parent, child) {
  const w = smooth(yJoint - y, -halfWidth, halfWidth); // أسفل المفصل = العظمة الابن
  return [[parent, 1 - w], [child, w]];
}

const safeHex = (v, dflt) => (Number.isFinite(v) ? hex(v & 0xffffff) : hex(dflt));

export function buildPersonGeometry(opts = {}) {
  if (!opts || typeof opts !== 'object') opts = {};
  const shirt = safeHex(opts.shirt, 0x1565c0);
  const pants = safeHex(opts.pants, 0x263238);
  const skin = safeHex(opts.skin, 0xc68863);
  const hijab = Number.isFinite(opts.hijab) ? hex(opts.hijab & 0xffffff) : null;
  const hair = safeHex(opts.hair, 0x201612);
  const shoe = safeHex(opts.shoe, 0x2b2118);
  /* إضافات الطاقم (cast.mjs): جلابية/عباية، لحية، شنب، طاقية،
     نضارة، شنطة ظهر، مريلة، شورت كورة — كلها في نفس الشبكة الواحدة */
  const robe = Number.isFinite(opts.robe) ? hex(opts.robe & 0xffffff) : null;
  const beard = Number.isFinite(opts.beard) ? hex(opts.beard & 0xffffff) : null;
  const moustache = Number.isFinite(opts.moustache) ? hex(opts.moustache & 0xffffff) : null;
  const cap = Number.isFinite(opts.cap) ? hex(opts.cap & 0xffffff) : null;
  const glasses = Number.isFinite(opts.glasses) ? hex(opts.glasses & 0xffffff) : null;
  const backpack = Number.isFinite(opts.backpack) ? hex(opts.backpack & 0xffffff) : null;
  const apron = Number.isFinite(opts.apron) ? hex(opts.apron & 0xffffff) : null;
  const shorts = !!opts.shorts;
  const longSleeve = !!opts.longSleeve || !!hijab;
  const segScale = opts.detail === 'low' ? 0.55 : 1;
  const seg = n => Math.max(8, Math.round(n * segScale));

  const pos = [], col = [], skinIdx = [], skinW = [], idx = [];

  /* أنبوب حلقات إهليجية مدمج في الشبكة الواحدة.
     ring: {c:[x,y,z], rx, rz, u?, v?} — u/v محورا مقطع الحلقة.
     colorAt(ring, angle) وweightAt(ring) لكل حلقة. */
  function tube(rings, radial, colorAt, weightAt, capStart = true, capEnd = true, flip = false) {
    const base = pos.length / 3;
    const ringStart = [];
    for (const r of rings) {
      ringStart.push(pos.length / 3);
      const u = r.u || [1, 0, 0], v = r.v || [0, 0, 1];
      const w = weightAt(r);
      for (let i = 0; i < radial; i++) {
        const a = (i / radial) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(
          r.c[0] + u[0] * ca * r.rx + v[0] * sa * r.rz,
          r.c[1] + u[1] * ca * r.rx + v[1] * sa * r.rz,
          r.c[2] + u[2] * ca * r.rx + v[2] * sa * r.rz);
        col.push(...colorAt(r, a));
        const [b0, w0] = w[0], [b1, w1] = w[1] || [b0, 0];
        skinIdx.push(BONE_INDEX[b0], BONE_INDEX[b1], 0, 0);
        skinW.push(w0, w1, 0, 0);
      }
    }
    for (let k = 0; k < rings.length - 1; k++) {
      const a0 = ringStart[k], b0 = ringStart[k + 1];
      for (let i = 0; i < radial; i++) {
        const j = (i + 1) % radial;
        if (flip) idx.push(a0 + i, a0 + j, b0 + i, a0 + j, b0 + j, b0 + i);
        else idx.push(a0 + i, b0 + i, a0 + j, a0 + j, b0 + i, b0 + j);
      }
    }
    const cap = (ring, capFlip) => {
      const ci = pos.length / 3;
      pos.push(...ring.c);
      col.push(...colorAt(ring, 0));
      const w = weightAt(ring);
      const [b0, w0] = w[0], [b1, w1] = w[1] || [b0, 0];
      skinIdx.push(BONE_INDEX[b0], BONE_INDEX[b1], 0, 0);
      skinW.push(w0, w1, 0, 0);
      const s = ringStart[rings.indexOf(ring)];
      for (let i = 0; i < radial; i++) {
        const j = (i + 1) % radial;
        if (flip !== capFlip) idx.push(ci, s + j, s + i); else idx.push(ci, s + i, s + j);
      }
    };
    if (capStart) cap(rings[0], true);
    if (capEnd) cap(rings[rings.length - 1], false);
    return base;
  }

  /* صندوق مدمج (نضارة/شنطة/مريلة) بنفس ألوان الرؤوس والأوزان */
  function box(cx, cy, cz, hx, hy, hz, color, weight) {
    const base = pos.length / 3;
    for (const [dx, dy, dz] of [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]) {
      pos.push(cx + dx * hx, cy + dy * hy, cz + dz * hz);
      col.push(...color);
      const [b0, w0] = weight[0], [b1, w1] = weight[1] || [b0, 0];
      skinIdx.push(BONE_INDEX[b0], BONE_INDEX[b1], 0, 0);
      skinW.push(w0, w1, 0, 0);
    }
    for (const [a, b, c, d] of [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]])
      idx.push(base + a, base + b, base + c, base + a, base + c, base + d);
  }

  const ring = (x, y, z, rx, rz, extra = {}) => ({ c: [x, y, z], rx, rz, ...extra });

  /* ---- الجذع والرقبة: بروفايل حوض/وسط/صدر/كتف، لا كبسولة ---- */
  const torsoProfile = [
    // y, rx (نصف العرض), rz (نصف العمق), z المركز
    [0.80, 0.115, 0.085, -0.005], [0.86, 0.148, 0.105, -0.008],
    [0.90, 0.158, 0.105, -0.010], [0.96, 0.152, 0.105, -0.003],
    [0.972, 0.150, 0.103, -0.002], [1.00, 0.146, 0.098, 0.002],
    [1.012, 0.145, 0.097, 0.002], [1.06, 0.138, 0.092, 0.004],
    [1.10, 0.134, 0.088, 0.004], [1.16, 0.144, 0.096, 0.005],
    [1.22, 0.156, 0.105, 0.006], [1.28, 0.161, 0.106, 0.005],
    [1.34, 0.161, 0.100, 0.002], [1.40, 0.163, 0.093, 0.000],
    [1.435, 0.148, 0.086, -0.002], [1.46, 0.118, 0.076, -0.002],
    [1.475, 0.088, 0.068, -0.001], [1.50, 0.066, 0.062, 0.000],
    [1.54, 0.056, 0.058, 0.002],
  ];
  tube(torsoProfile.map(([y, rx, rz, z]) => ring(0, y, z, rx, rz)), seg(24),
    r => {
      const y = r.c[1];
      if (y > 1.472) return shade(skin, 0.96);            // رقبة
      if (y < 0.965) return pants;                        // حوض البنطلون
      if (y < 1.005) return shade(pants, 0.72);           // حزام
      return shirt;
    },
    r => {
      const y = r.c[1];
      if (y < 1.00) return jointWeight(y, 1.00, 0.07, 'spine', 'hips');
      if (y < 1.30) return jointWeight(y, 1.16, 0.08, 'chest', 'spine');
      return jointWeight(y, 1.44, 0.05, 'neck', 'chest');
    });

  /* ---- الرأس: جمجمة وفك متدرجان، لا كرة ---- */
  const headProfile = [
    [1.475, 0.034, 0.042, 0.018], [1.50, 0.050, 0.058, 0.012],
    [1.525, 0.058, 0.068, 0.006], [1.555, 0.068, 0.078, 0.002],
    [1.585, 0.074, 0.086, -0.002], [1.615, 0.077, 0.092, -0.006],
    [1.645, 0.076, 0.094, -0.008], [1.675, 0.070, 0.088, -0.008],
    [1.700, 0.056, 0.072, -0.006], [1.715, 0.034, 0.048, -0.004], [1.722, 0.012, 0.020, -0.003],
  ];
  tube(headProfile.map(([y, rx, rz, z]) => ring(0, y, z, rx, rz)), seg(24),
    (r, a) => {
      const y = r.c[1];
      const front = Math.sin(a); // +Z أمام
      if (hijab) {
        // فتحة وجه بيضاوية: الأمام يبقى بشرة، والباقي حجاب
        const face = front > 0.45 && y > 1.495 && y < 1.66 && Math.abs(Math.cos(a)) < 0.82;
        return face ? skin : hijab;
      }
      const hairline = 1.655 - 0.035 * Math.max(0, -front); // الشعر ينزل خلفًا
      return y > hairline ? hair : skin;
    },
    r => jointWeight(r.c[1], 1.50, 0.045, 'head', 'neck'));

  /* أنف وأذنان وعينان: مدمجة في نفس الشبكة ومتداخلة مع الرأس */
  const faceWeight = () => [['head', 1]];
  const fwd = { u: [1, 0, 0], v: [0, 1, 0] };
  tube([ring(0, 1.592, 0.082, 0.009, 0.014, fwd), ring(0, 1.572, 0.100, 0.011, 0.016, fwd),
        ring(0, 1.556, 0.104, 0.016, 0.012, fwd), ring(0, 1.548, 0.092, 0.017, 0.009, fwd)],
    seg(10), () => shade(skin, 0.94), faceWeight, true, true, true);
  for (const s of [-1, 1]) {
    const ear = { u: [0, 1, 0], v: [0, 0, 1] };
    tube([ring(s * 0.068, 1.595, -0.004, 0.028, 0.015, ear), ring(s * 0.079, 1.595, -0.004, 0.031, 0.017, ear),
          ring(s * 0.084, 1.595, -0.004, 0.022, 0.012, ear)],
      seg(10), () => shade(skin, 0.92), faceWeight, true, true, s > 0);
    tube([ring(s * 0.031, 1.605, 0.078, 0.012, 0.007, fwd), ring(s * 0.031, 1.605, 0.087, 0.010, 0.006, fwd)],
      seg(10), () => hex(0x241a12), faceWeight, true, true, true);
  }

  /* ثنية الحجاب على الكتفين والصدر */
  if (hijab) {
    tube([ring(0, 1.548, -0.014, 0.094, 0.094), ring(0, 1.492, -0.016, 0.114, 0.104), ring(0, 1.432, -0.014, 0.140, 0.118),
          ring(0, 1.372, -0.010, 0.170, 0.132), ring(0, 1.318, -0.008, 0.188, 0.140)],
      seg(24), () => hijab,
      r => jointWeight(r.c[1], 1.44, 0.05, 'neck', 'chest'));
  }

  /* ---- الدراعات واليدان ---- */
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? -1 : 1;
    const x = sx * 0.20;
    const armProfile = [
      // y, rx, rz — دالية متداخلة مع الجذع ثم تضييق طبيعي
      [1.492, 0.028, 0.032], [1.468, 0.048, 0.050], [1.44, 0.059, 0.058], [1.40, 0.058, 0.055],
      [1.34, 0.056, 0.052], [1.27, 0.052, 0.048], [1.242, 0.049, 0.046], [1.228, 0.048, 0.045], [1.20, 0.047, 0.044],
      [1.145, 0.044, 0.041], [1.13, 0.043, 0.040], [1.10, 0.046, 0.042],
      [1.04, 0.044, 0.040], [0.97, 0.038, 0.034], [0.91, 0.031, 0.027],
      [0.87, 0.028, 0.022], [0.845, 0.034, 0.018], [0.79, 0.042, 0.016],
      [0.74, 0.040, 0.015], [0.705, 0.033, 0.013], [0.685, 0.020, 0.010],
    ];
    /* تجويف كتف يبقى مع الصدر حتى لا تنفصل الدراع عند رفعها */
    tube([ring(sx * 0.182, 1.365, 0.002, 0.046, 0.050), ring(sx * 0.180, 1.40, 0.002, 0.064, 0.062),
          ring(sx * 0.180, 1.435, 0.002, 0.069, 0.066), ring(sx * 0.178, 1.47, 0.002, 0.055, 0.054),
          ring(sx * 0.178, 1.495, 0.002, 0.032, 0.034)], seg(16),
      () => shirt,
      r => jointWeight(r.c[1], 1.42, 0.07, 'chest', `upperArm${side}`));
    tube(armProfile.map(([y, rx, rz]) => ring(x, y, 0.004, rx, rz)), seg(16),
      r => {
        const y = r.c[1];
        if (y < 0.87) return skin;                        // يد
        if (longSleeve) return y > 0.90 ? shirt : skin;
        return y > 1.235 ? shirt : skin;                  // كم قصير
      },
      r => {
        const y = r.c[1];
        if (y > 1.34) return jointWeight(y, 1.42, 0.055, 'chest', `upperArm${side}`);
        if (y > 0.99) return jointWeight(y, 1.13, 0.045, `upperArm${side}`, `forearm${side}`);
        return jointWeight(y, 0.87, 0.035, `forearm${side}`, `hand${side}`);
      });
  }

  /* ---- الرجلان والقدمان ---- */
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? -1 : 1;
    const legProfile = [
      // y, x, rx, rz — فخذ داخل الحوض، ركبة، بطة، كاحل
      [0.975, 0.095, 0.082, 0.092], [0.93, 0.095, 0.086, 0.095],
      [0.87, 0.094, 0.082, 0.090], [0.78, 0.092, 0.076, 0.082],
      [0.68, 0.091, 0.068, 0.072], [0.58, 0.090, 0.060, 0.064],
      [0.505, 0.090, 0.054, 0.058], [0.47, 0.090, 0.052, 0.056],
      [0.435, 0.089, 0.054, 0.058], [0.38, 0.088, 0.058, 0.062],
      [0.31, 0.087, 0.050, 0.054], [0.23, 0.086, 0.042, 0.046],
      [0.16, 0.085, 0.036, 0.040], [0.115, 0.085, 0.033, 0.038],
      [0.085, 0.085, 0.034, 0.040],
    ];
    tube(legProfile.map(([y, lx, rx, rz]) => ring(sx * lx, y, 0.002, rx, rz)), seg(16),
      r => {
        const y = r.c[1];
        if (shorts) { // شورت كورة: بنطلون قصير، حافة بيضاء، رجل عارية، شراب أبيض
          if (y > 0.63) return pants;
          if (y > 0.55) return hex(0xf5f5f5);
          if (y > 0.17) return skin;
          return hex(0xf5f5f5);
        }
        return y > 0.115 ? pants : shade(skin, 0.95);
      },
      r => {
        const y = r.c[1];
        if (y > 0.72) return jointWeight(y, 0.90, 0.06, 'hips', `thigh${side}`);
        if (y > 0.28) return jointWeight(y, 0.47, 0.05, `thigh${side}`, `shin${side}`);
        return jointWeight(y, 0.10, 0.04, `shin${side}`, `foot${side}`);
      });
    /* قدم وحذاء: أنبوب أفقي من الكعب لأطراف الأصابع (0.26م) */
    const footProfile = [
      // z, y المركز, rx (نصف العرض), ry (نصف الارتفاع)
      [-0.065, 0.038, 0.036, 0.038], [-0.03, 0.045, 0.042, 0.045],
      [0.02, 0.042, 0.045, 0.042], [0.08, 0.034, 0.046, 0.034],
      [0.14, 0.027, 0.044, 0.027], [0.185, 0.021, 0.038, 0.021],
      [0.205, 0.015, 0.028, 0.015],
    ];
    tube(footProfile.map(([z, y, rx, ry]) =>
      ring(sx * 0.085, y, z, rx, ry, { u: [1, 0, 0], v: [0, 1, 0] })), seg(14),
      (r, a) => (Math.sin(a) < -0.55 ? shade(shoe, 0.55) : shoe), // نعل أغمق
      () => [[`foot${side}`, 1]], true, true, true);
  }

  /* ---- إضافات الطاقم: كلها مدمجة في نفس الشبكة والرسم الواحد ---- */
  if (robe) { // جلابية/عباية: أنبوب واسع من الكتف للكاحل يغطي الجذع والرجلين
    tube([ring(0, 1.455, -0.002, 0.165, 0.115), ring(0, 1.38, 0, 0.190, 0.135),
          ring(0, 1.22, 0.002, 0.195, 0.140), ring(0, 1.02, 0, 0.205, 0.148),
          ring(0, 0.82, 0, 0.225, 0.162), ring(0, 0.60, 0, 0.250, 0.180),
          ring(0, 0.38, 0, 0.275, 0.200), ring(0, 0.20, 0, 0.295, 0.215),
          ring(0, 0.115, 0, 0.305, 0.222), ring(0, 0.095, 0, 0.308, 0.225)],
      seg(24), r => (r.c[1] < 0.105 ? shade(robe, 0.82) : robe),
      r => {
        const y = r.c[1];
        // نفس مفاصل الجذع (1.44/1.16/1.00) حتى لا تنقصّ الجلابية عنه
        if (y > 1.30) return jointWeight(y, 1.44, 0.05, 'neck', 'chest');
        if (y > 1.02) return jointWeight(y, 1.16, 0.08, 'chest', 'spine');
        if (y > 0.86) return jointWeight(y, 1.00, 0.07, 'spine', 'hips');
        return [['hips', 1]];
      }, true, false);
  }
  if (beard) { // لحية أمام الفك السفلي، تنزل مدببة تحت الذقن
    tube([ring(0, 1.575, 0.062, 0.052, 0.030), ring(0, 1.540, 0.070, 0.058, 0.034),
          ring(0, 1.505, 0.068, 0.052, 0.032), ring(0, 1.468, 0.058, 0.038, 0.026),
          ring(0, 1.438, 0.046, 0.020, 0.018)],
      seg(14), () => beard, faceWeight);
  }
  if (moustache) {
    tube([ring(0, 1.568, 0.088, 0.030, 0.010), ring(0, 1.560, 0.094, 0.046, 0.012),
          ring(0, 1.550, 0.090, 0.050, 0.010)],
      seg(12), () => moustache, faceWeight);
  }
  if (cap) { // طاقية: قبة ملتصقة بالجمجمة وحافة سفلية أغمق
    tube([ring(0, 1.652, -0.008, 0.082, 0.096), ring(0, 1.672, -0.008, 0.084, 0.098),
          ring(0, 1.700, -0.007, 0.072, 0.086), ring(0, 1.722, -0.006, 0.050, 0.064),
          ring(0, 1.736, -0.005, 0.022, 0.032)],
      seg(20), r => (r.c[1] < 1.665 ? shade(cap, 0.85) : cap), faceWeight);
  }
  if (glasses) { // إطار مستطيل: قضبان علوية/سفلية/جانبية وجسر، بلا عدسات معتمة
    for (const s of [-1, 1]) {
      box(s * 0.032, 1.618, 0.093, 0.027, 0.0022, 0.0025, glasses, faceWeight());
      box(s * 0.032, 1.592, 0.093, 0.027, 0.0022, 0.0025, glasses, faceWeight());
      box(s * 0.058, 1.605, 0.093, 0.0035, 0.016, 0.003, glasses, faceWeight());
      box(s * 0.006, 1.605, 0.093, 0.0035, 0.016, 0.003, glasses, faceWeight());
      box(s * 0.068, 1.612, 0.040, 0.003, 0.003, 0.048, glasses, faceWeight()); // ذراع للأذن
    }
    box(0, 1.612, 0.095, 0.010, 0.003, 0.003, glasses, faceWeight());
  }
  if (backpack) { // شنطة ظهر خلف الجذع وجيب أمامي أغمق
    const w = [['chest', 0.65], ['spine', 0.35]];
    box(0, 1.16, -0.175, 0.165, 0.225, 0.075, backpack, w);
    box(0, 1.04, -0.258, 0.115, 0.115, 0.018, shade(backpack, 0.72), w);
    box(0, 1.385, -0.175, 0.150, 0.028, 0.070, shade(backpack, 0.85), w);
  }
  if (apron) { // مريلة ورشة: صدرية أمامية وحزام وسط وجيب
    box(0, 1.05, 0.115, 0.128, 0.285, 0.014, apron, [['spine', 0.55], ['hips', 0.45]]);
    box(0, 0.98, 0.135, 0.088, 0.070, 0.010, shade(apron, 0.78), [['hips', 1]]);
    box(0, 1.315, 0.112, 0.115, 0.045, 0.014, shade(apron, 0.9), [['chest', 1]]);
  }

  /* أنصاف أقطار ناعمة: متوسط موزون بمساحة المثلثات */
  const normals = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    const A = pos.slice(a * 3, a * 3 + 3), B = pos.slice(b * 3, b * 3 + 3), C = pos.slice(c * 3, c * 3 + 3);
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, b, c]) {
      normals[i * 3] += nx; normals[i * 3 + 1] += ny; normals[i * 3 + 2] += nz;
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l;
  }

  return {
    positions: new Float32Array(pos),
    normals,
    colors: new Float32Array(col),
    skinIndices: new Uint16Array(skinIdx),
    skinWeights: new Float32Array(skinW),
    indices: new Uint32Array(idx),
    triangles: idx.length / 3,
    vertices: pos.length / 3,
  };
}

/* هيكل عظام عادي (بلا THREE) للاختبار، ونفس الحقول على عظام THREE */
export function makeBoneRig() {
  const bones = {};
  for (const [name] of BONES) {
    bones[name] = { name, rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
  }
  return bones;
}

function resetPose(b) {
  for (const name in b) { b[name].rotation.x = 0; b[name].rotation.y = 0; b[name].rotation.z = 0; }
}

/* مشية: فخذ ±0.38، كتف معاكس ±0.30، ركبة تنثني في طور التأرجح،
   دوران حوض/صدر متعاكس واهتزاز عمودي — بدل أرجحة كبسولات ±0.55. */
export function poseWalk(person, phase) {
  const b = person.userData.bones;
  resetPose(b);
  const s = Math.sin(phase), c = Math.cos(phase);
  b.thighL.rotation.x = -0.38 * s;
  b.thighR.rotation.x = 0.38 * s;
  b.shinL.rotation.x = 0.10 + 0.80 * Math.pow(Math.max(0, Math.sin(phase - 2.35)), 1.6);
  b.shinR.rotation.x = 0.10 + 0.80 * Math.pow(Math.max(0, Math.sin(phase + Math.PI - 2.35)), 1.6);
  b.footL.rotation.x = -0.16 * Math.sin(phase + 0.7) - b.shinL.rotation.x * 0.35;
  b.footR.rotation.x = 0.16 * Math.sin(phase + 0.7) - b.shinR.rotation.x * 0.35;
  b.upperArmL.rotation.x = 0.30 * s;
  b.upperArmR.rotation.x = -0.30 * s;
  b.upperArmL.rotation.z = -0.07;
  b.upperArmR.rotation.z = 0.07;
  b.forearmL.rotation.x = -0.30 - 0.16 * Math.max(0, s);
  b.forearmR.rotation.x = -0.30 - 0.16 * Math.max(0, -s);
  b.hips.rotation.y = 0.10 * s;
  b.hips.rotation.z = 0.055 * c;
  b.chest.rotation.y = -0.085 * s;
  b.chest.rotation.x = 0.07;
  b.head.rotation.y = 0.03 * s;
  b.hips.position.y = person.userData.baseHipsY - 0.018 + 0.016 * Math.abs(c);
  return b;
}

/* وقفة حية: تنفس خفيف ودراعات مرتاحة بجانب الجسم */
export function poseIdle(person, t = 0) {
  const b = person.userData.bones;
  resetPose(b);
  const breath = Math.sin(t * 1.4);
  b.chest.rotation.x = 0.03 + 0.012 * breath;
  b.head.rotation.y = 0.08 * Math.sin(t * 0.45);
  b.upperArmL.rotation.z = -0.085 - 0.008 * breath;
  b.upperArmR.rotation.z = 0.085 + 0.008 * breath;
  b.forearmL.rotation.x = -0.20;
  b.forearmR.rotation.x = -0.24;
  b.thighL.rotation.z = -0.03;
  b.thighR.rotation.z = 0.045;
  b.hips.position.y = person.userData.baseHipsY;
  return b;
}

/* تلويح الراكب: دراع يمين مرفوعة فوق الراس وساعد يلوّح */
export function poseWave(person, t = 0) {
  const b = poseIdle(person, t);
  b.upperArmR.rotation.z = 2.72;
  b.upperArmR.rotation.x = -0.10;
  b.forearmR.rotation.x = -0.12;
  b.forearmR.rotation.z = 0.38 * Math.sin(t * 7.0);
  b.head.rotation.z = 0.06;
  return b;
}

const materialCache = new WeakMap();

export function makePerson(THREE, opts = {}) {
  const height = Number.isFinite(opts.height)
    ? Math.max(1.2, Math.min(2.0, opts.height)) : PERSON_HEIGHT;
  const build = Number.isFinite(opts.build)
    ? Math.max(0.7, Math.min(1.35, opts.build)) : 1;
  const data = buildPersonGeometry(opts);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(data.skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(data.skinWeights, 4));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.25);

  let mat = materialCache.get(THREE);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
    materialCache.set(THREE, mat);
  }

  const bones = {};
  const boneList = [];
  for (const [name, parent, p] of BONES) {
    const bone = new THREE.Bone();
    bone.name = name;
    const pp = parent ? BONES[BONE_INDEX[parent]][2] : [0, 0, 0];
    bone.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
    if (parent) bones[parent].add(bone);
    bones[name] = bone;
    boneList.push(bone);
  }

  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true;
  mesh.add(bones.hips);
  mesh.bind(new THREE.Skeleton(boneList));

  const group = new THREE.Group();
  group.add(mesh);
  const sy = height / PERSON_HEIGHT;
  group.scale.set(sy * build, sy, sy * build);
  group.userData.bones = bones;
  group.userData.baseHipsY = BONES[0][2][1];
  group.userData.mesh = mesh;
  group.userData.triangles = data.triangles;
  /* توافق مع كود المشاة/الراكب القديم في index */
  group.userData.limbs = {
    armL: bones.upperArmL, armR: bones.upperArmR,
    legL: bones.thighL, legR: bones.thighR,
  };
  poseIdle(group, 0);
  return group;
}
