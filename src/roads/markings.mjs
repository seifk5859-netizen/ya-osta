// علامات شارع تمارا (حزمة q، بند رفاعي seq492-8): مقاس زيبرا واقعي +
// طبقة مينيماب ثابتة (شوارع/مباني/معالم) كبيانات نقية بلا THREE/canvas/rnd،
// فتتختبر في node والمضيف يرسمها مرة واحدة في كانفس ثابت.
export const ZEBRA = {
  stripeWidth: 0.6,   // كان 1.4م (قريب من عرض التاكسي) — الواقعي 0.5-0.6
  gap: 0.6,
  pitch: 1.2,
  count: 11,          // كان 5
  bandDepth: 3.4,     // كان 2.6 (تحت الحد الأدنى القاري 3.0)
  bandInner: 7.3,     // حافة داخلية ثابتة: ممر المشاة عند 7.6 يفضل جوه الدهان
  stopOffset: 12.2,   // كان 10.6: فجوة صافية ~1.28م بعد الزيبرا (المعيار ~1.22)
  stopWidth: 0.45,
  stopLength: 5.6,
};
export const zebraBandCenter = (roadW = 14) => ZEBRA.bandInner + ZEBRA.bandDepth / 2; // 9.0
export const zebraSpan = () => (ZEBRA.count - 1) * ZEBRA.pitch + ZEBRA.stripeWidth; // 12.6

// كل خطوط الزيبرا + خطوط التوقف كقائمة {x,z,sx,sz,kind} بنفس ترتيب المضيف القديم.
// لا زيبرا خارجية عند حواف المدينة (حزمة r): النطاق الخارجي 187.3..190.7
// بره نهاية الأسفلت ±187 أصلًا (شمالًا كورنيش/بحر، وجنوبًا/شرقًا/غربًا أرض
// فاضية) — نفس منطق خطوط التوقف تحت، فكل عبور باقٍ له خط توقف مقابله.
export function planCrosswalkMarkings(roadCenters, roadW = 14, block = 60) {
  const out = [];
  const edge = Math.max(...roadCenters.map(Math.abs));
  const half = (ZEBRA.count - 1) / 2, c = zebraBandCenter(roadW);
  for (const cx of roadCenters) for (const cz of roadCenters) {
    for (const side of [-1, 1]) {
      for (let i = -half; i <= half; i++) {
        if (!(cz === -edge && side === -1) && !(cz === edge && side === 1))
          out.push({ x: cx + i * ZEBRA.pitch, z: cz + side * c, sx: ZEBRA.stripeWidth, sz: ZEBRA.bandDepth, kind: 'zebra' });
        if (!(cx === -edge && side === -1) && !(cx === edge && side === 1))
          out.push({ x: cx + side * c, z: cz + i * ZEBRA.pitch, sx: ZEBRA.bandDepth, sz: ZEBRA.stripeWidth, kind: 'zebra' });
      }
      // خط توقف في حارة الاقتراب فقط (سير يمين)، لا اقتراب من خارج المدينة عند الحواف.
      if (cz + side * block / 2 >= -edge - 1 && cz + side * block / 2 <= edge + 1 && !(cz === -edge && side === -1) && !(cz === edge && side === 1))
        out.push({ x: cx + side * 3.1, z: cz + side * ZEBRA.stopOffset, sx: ZEBRA.stopLength, sz: ZEBRA.stopWidth, kind: 'stop' });
      if (!(cx === -edge && side === -1) && !(cx === edge && side === 1))
        out.push({ x: cx + side * ZEBRA.stopOffset, z: cz - side * 3.1, sx: ZEBRA.stopWidth, sz: ZEBRA.stopLength, kind: 'stop' });
    }
  }
  return out;
}

const DISTRICT_FILL = { corniche: '#d9c7a7', market: '#d9a05b', popular: '#c08a5e', upscale: '#cfd8dc', residential: '#cbbfa5' };

// عمليات رسم الطبقة الثابتة للمينيماب بإحداثيات كانفس (S=264، نطاق عالم -200..200،
// الشمال/البحر فوق). المضيف ينفذها مرة واحدة؛ النقط المتحركة فوقها كما هي.
export function planMinimapStatic(plan, roadCenters, medianSegments = [], S = 264, city = 360) {
  const k = S / (city + 40), X = v => (v + city / 2 + 20) * k;
  const ops = [];
  const rect = (kind, x, y, w, h, color, extra = {}) => ops.push({ kind, shape: 'rect', x, y, w, h, color, ...extra });
  const circ = (kind, x, z, r, color) => ops.push({ kind, shape: 'circle', x: X(x), y: X(z), r, color });
  rect('bg', 0, 0, S, S, '#2e3a42');
  // بلاطات البلوكات (46م) ثم شرائط الطرق بعرضها الحقيقي 14م=9.24px (كانت خط 5px)
  for (let bx = -150; bx <= 150; bx += 60) for (let bz = -150; bz <= 150; bz += 60)
    rect('slab', X(bx - 23), X(bz - 23), 46 * k, 46 * k, '#46606e');
  for (const r of roadCenters) {
    rect('road', X(r - 7), X(-187), 14 * k, 374 * k, '#1f282e');
    rect('road', X(-187), X(r - 7), 374 * k, 14 * k, '#1f282e');
  }
  for (const r of roadCenters) {
    ops.push({ kind: 'dash', shape: 'line', x: X(r), y: X(-180), x2: X(r), y2: X(180), color: 'rgba(245,240,220,.40)', lineWidth: 1.6, dash: [4, 5] });
    ops.push({ kind: 'dash', shape: 'line', x: X(-180), y: X(r), x2: X(180), y2: X(r), color: 'rgba(245,240,220,.40)', lineWidth: 1.6, dash: [4, 5] });
  }
  for (const seg of medianSegments) // جزيرة x=0 بفجواتها الحقيقية (تقاطعات/يوتيرن)
    rect('median', X(seg.minX), X(seg.z0), Math.max(2, (seg.maxX - seg.minX) * k), (seg.z1 - seg.z0) * k, '#cbbfa5');
  for (const b of plan.buildings || []) {
    rect('building', X(b.rect.minX), X(b.rect.minZ), (b.rect.maxX - b.rect.minX) * k,
      (b.rect.maxZ - b.rect.minZ) * k, DISTRICT_FILL[b.district] || '#cbbfa5', { stroke: 'rgba(10,18,24,.45)' });
    if (b.shop) { // شريط واجهة محل بلون يافطته على حافة الواجهة
      const t = 2.4, len = ((b.face === 'S' || b.face === 'N') ? b.w : b.d) * k - 2;
      const cxp = X(b.x), czp = X(b.z);
      if (b.face === 'S') rect('shop', cxp - len / 2, X(b.rect.maxZ) - t, len, t, b.shop.signBg);
      if (b.face === 'N') rect('shop', cxp - len / 2, X(b.rect.minZ), len, t, b.shop.signBg);
      if (b.face === 'E') rect('shop', X(b.rect.maxX) - t, czp - len / 2, t, len, b.shop.signBg);
      if (b.face === 'W') rect('shop', X(b.rect.minX), czp - len / 2, t, len, b.shop.signBg);
    }
  }
  // معالم: ميادين/جنينة/بنزينة/كباري/نصب (أشكال لا دوائر ملوّنة كالنقط المتحركة)
  for (const sq of plan.squares || []) {
    if (sq.garden) { circ('garden', sq.x, sq.z, 6.6, '#2e7d32'); circ('garden-tree', sq.x - 4, sq.z - 3, 1.6, '#1b5e20'); circ('garden-tree', sq.x + 4, sq.z + 3, 1.6, '#1b5e20'); }
    else if (sq.fountain) { circ('square', sq.x, sq.z, 6.6, '#7d99a6'); circ('fountain', sq.x, sq.z, 2.6, '#1478a8'); }
    else ops.push({ kind: 'monument', shape: 'diamond', x: X(sq.x), y: X(sq.z), r: 6, color: '#d8cfbc', stroke: 'rgba(10,18,24,.6)' });
  }
  if (plan.gas) {
    const g = plan.gas.rect;
    rect('gas-plot', X(g.minX), X(g.minZ), (g.maxX - g.minX) * k, (g.maxZ - g.minZ) * k, '#546e7a');
    rect('gas-canopy', X(33), X(36.5), 16 * k, 9 * k, '#8e2424');
  }
  for (const br of plan.bridges || []) {
    if (br.id === 'pedestrian') rect('bridge', X(br.x - 13.5), X(br.z - 1.7), 27 * k, 3.4 * k, '#90a4ae');
    if (br.id === 'corniche-pier') rect('pier', X(br.x - 3.5), 0, 7 * k, 20 * k, '#90a4ae');
  }
  // شريط الشمال التخطيطي: بحر + رغوة + كورنيش (الشاطئ الحقيقي z=-205 خارج النطاق)
  rect('sea', 0, 0, S, 7, '#1478a8');
  rect('foam', 0, 7, S, 1.5, 'rgba(234,246,251,.7)');
  rect('corniche', 0, 8.5, S, 20 * k - 8.5, '#cbbfa5');
  // رصيف الكورنيش فوق الشريط، والجسر يخترقه (يُعاد رسمه فوق البحر)
  for (const br of plan.bridges || []) if (br.id === 'corniche-pier')
    rect('pier', X(br.x - 3.5), 0, 7 * k, 20 * k, '#90a4ae');
  return ops;
}

// ===== حزمة (ao) وجه05: علامات باينة مصرية على الشارع الرئيسي x=0 =====
// كلها حتمية من الإحداثيات (hash) بلا rnd: توليد المدينة لا يتغير،
// وكل عنصر {x,z,sx,sz,ry,shade,kind} يترسم في bucket الخطوط الحالي
// نفسه (InstancedMesh + setColorAt) فصفر draw calls جديدة للدهان.
// shade 0..1 يضرب لون lineMat الكريمي: 1=دهان جديد، ~0.55=ممسوح/مصفر.
export const hash01 = (a, b = 0) => {
  let h = Math.imul((a * 374761393 + b * 668265263) | 0, 1274126177);
  h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000;
};
const wornShade = (a, b) => 0.52 + 0.48 * hash01(a, b); // لا أبيض نقي متكرر

// داشات حارة ممسوحة: طول/عرض/إزاحة جانبية/درجة بتتغير داش داش،
// وداش من كل ~9 مفقودة جزئيًا (طول 40%) كأن الدهان اتاكل من الكاوتش.
export function planWornLaneDashes(roadCenters, city = 360, medianSegments = []) {
  const out = [];
  for (const c of roadCenters) for (const vertical of [true, false]) {
    for (let s = -city / 2 + 4, k = 0; s < city / 2 - 2; s += 8, k++) {
      if (roadCenters.some(rc => Math.abs(s - rc) < 10.5)) continue;
      if (vertical && c === 0 && medianSegments.some(seg => s + 1.6 > seg.z0 && s - 1.6 < seg.z1)) continue;
      const h1 = hash01(c * 3 + (vertical ? 1 : 2), k), h2 = hash01(k, c * 5 + (vertical ? 7 : 11));
      const eaten = h1 > 0.88;
      const len = (2.5 + 0.9 * h2) * (eaten ? 0.42 : 1);
      const off = (h1 - 0.5) * 0.1; // انحراف دهان بسيط لا خط مسطرة
      out.push({ x: vertical ? c + off : s, z: vertical ? s : c + off,
        sx: vertical ? 0.26 + 0.05 * h2 : len, sz: vertical ? len : 0.26 + 0.05 * h2,
        ry: 0, shade: wornShade(c + k, vertical ? 3 : 4), kind: eaten ? 'dash-eaten' : 'dash' });
    }
  }
  return out;
}

// خطوط حواف: كانت قطع 40م صلبة عند ±5.85. دلوقتي مقاطع 5.4م بفجوة
// تآكل 0.6م ودرجات مختلفة، وبتقف قبل الزيبرا (لا تخترق العبور)،
// وعلى الرئيسي شريط أصفر متقطع ملاصق للرصيف (ممنوع وقوف مصري).
export function planEdgeLines(roadCenters, roadW = 14) {
  const out = [], edgeOff = roadW / 2 - 1.15; // 5.85 كما الحالي
  for (const c of roadCenters) for (const vertical of [true, false])
    for (let j = 0; j < roadCenters.length - 1; j++) {
      const a = roadCenters[j] + 11.4, b = roadCenters[j + 1] - 11.4; // بره نطاق الزيبرا 7.3..10.7+وقف
      for (const side of [-1, 1]) for (let s = a + 2.7, k = 0; s < b - 2; s += 6, k++) {
        const h = hash01(c * 7 + side, j * 31 + k + (vertical ? 0 : 500));
        out.push({ x: vertical ? c + side * edgeOff : s, z: vertical ? s : c + side * edgeOff,
          sx: vertical ? 0.18 : 5.4, sz: vertical ? 5.4 : 0.18, ry: 0,
          shade: 0.6 + 0.4 * h, kind: 'edge' });
        // أصفر ممنوع الوقوف: الرئيسي x=0 + الأفقي الأوسط z=0 + الكورنيش
        if ((vertical && c === 0) || (!vertical && (c === 0 || c === Math.min(...roadCenters))))
          out.push({ x: vertical ? side * (roadW / 2 - 0.28) : s,
            z: vertical ? s : c + side * (roadW / 2 - 0.28),
            sx: vertical ? 0.22 : 5.4, sz: vertical ? 5.4 : 0.22, ry: 0,
            shade: 0.75 + 0.25 * h, kind: 'curb-yellow' });
      }
    }
  return out;
}

// أسهم اتجاه مستقيمة على الرئيسي: حارة شرقية x=+3.4 رايحة شمال (-z)،
// غربية x=-3.4 رايحة جنوب (+z) — نفس اتفاق أسهم اليوتيرن الحالية.
// سهم قبل كل تقاطع بـ17.5م (ورا خط الوقف 12.2 بمسافة قراءة)،
// ساق 3.4×0.42 + رأس شيفرونين مدوّرين، كلها قضبان في نفس bucket.
export function planDirectionArrows(roadCenters) {
  const out = [], lo = Math.min(...roadCenters), hi = Math.max(...roadCenters);
  const arrowV = (x, z, dir) => { // dir=+1 سفر +z، -1 سفر -z
    out.push({ x, z, sx: 0.42, sz: 3.4, ry: 0, shade: 0.92, kind: 'arrow-shaft' });
    for (const sd of [-1, 1])
      // r199: ry sign flipped — host flat-plane rotation maps local
      // +y to world (-sin ry, -cos ry), so the old sign drew the
      // chevron apex toward the approaching driver (arrow pointing
      // backward). Verified by rotation-matrix derivation + harness.
      out.push({ x: x + sd * 0.62, z: z + dir * 1.95, sx: 0.4, sz: 1.9,
        ry: -sd * dir * 0.72, shade: 0.92, kind: 'arrow-head' });
  };
  const arrowH = (x, z, dir) => { // dir=+1 سفر +x (شرق)، -1 سفر -x (غرب)
    out.push({ x, z, sx: 3.4, sz: 0.42, ry: 0, shade: 0.92, kind: 'arrow-shaft' });
    for (const sd of [-1, 1])
      out.push({ x: x + dir * 1.95, z: z + sd * 0.62, sx: 1.9, sz: 0.4,
        ry: sd * dir * 0.72, shade: 0.92, kind: 'arrow-head' }); // r199 sign, see arrowV
  };
  // كل شارع رأسي: حارة +z عند c-3.4 وحارة -z عند c+3.4 (سير يمين)
  for (const c of roadCenters) for (const cz of roadCenters) {
    if (cz > lo) arrowV(c - 3.4, cz - 17.5, 1);
    if (cz < hi) arrowV(c + 3.4, cz + 17.5, -1);
  }
  // كل شارع أفقي: شرقًا (+x) حارته c+3.4، غربًا (-x) حارته c-3.4
  for (const c of roadCenters) for (const cx of roadCenters) {
    if (cx > lo) arrowH(cx - 17.5, c + 3.4, 1);
    if (cx < hi) arrowH(cx + 17.5, c - 3.4, -1);
  }
  return out;
}

// منحدرات رصيف عند أركان التقاطعات (حزمة ar: إصلاح تقاطع منحدرات
// الأركان المعلن في seq940). قبل كده كل ركن كان فيه وتدان متعامدان
// بيتقاطعوا في مربع ~1.6x1.6م عند ناصية الرصيف. دلوقتي الركن اللي
// له عبورين (كل الأركان الداخلية) بياخد منحدرًا قطريًا واحدًا عرضه
// 2.6م وعمقه 1.9م مركزه على بعد 8.6م من مركز التقاطع في المحورين،
// فحافته السفلية عند خطي الرصيف بالضبط (أركان بصمته 7.01م) ولا
// يخترق الأسفلت ولا يلمس منحدرًا تاني. الركن اللي له عبور واحد
// (حواف المدينة) بيحتفظ بمنحدره المتعامد كما كان. بلاطات التحذير
// الصفرا: 3 مربعات على خط عرض المنحدر القطري، و3 قضبان للمتعامد.
export function planCurbRamps(roadCenters, roadW = 14, curbH = 0.15) {
  const wedges = [], paint = [], c = zebraBandCenter(roadW);
  const lo = Math.min(...roadCenters), hi = Math.max(...roadCenters);
  const half = roadW / 2;
  for (const cx of roadCenters) for (const cz of roadCenters)
    for (const xs of [-1, 1]) for (const zs of [-1, 1]) {
      // عبور الشارع الرأسي على جهة zs وطرفه xs، وعبور الأفقي بالعكس
      const vert = !(cz === lo && zs === -1) && !(cz === hi && zs === 1);
      const horiz = !(cx === lo && xs === -1) && !(cx === hi && xs === 1);
      if (vert && horiz) {
        // وتد محليًا منحدره نحو +x؛ ry يوجه المنحدر نحو مركز التقاطع
        wedges.push({ x: cx + xs * (half + 1.6), z: cz + zs * (half + 1.6),
          sx: 1.9, sz: 2.6, h: curbH, ry: Math.atan2(zs, -xs),
          kind: 'curb-ramp-diagonal' });
        const tx = -xs / Math.SQRT2, tz = -zs / Math.SQRT2; // نحو المركز
        const wx = xs / Math.SQRT2, wz = -zs / Math.SQRT2;  // على عرض المنحدر
        for (let i = -1; i <= 1; i++)
          paint.push({ x: cx + xs * (half + 1.6) + tx * 0.55 + wx * i * 0.85,
            z: cz + zs * (half + 1.6) + tz * 0.55 + wz * i * 0.85,
            sx: 0.34, sz: 0.34, ry: 0, shade: 0.85, kind: 'ramp-tactile' });
      } else if (vert) {
        wedges.push({ x: cx + xs * (half + 0.95), z: cz + zs * c,
          sx: 1.9, sz: ZEBRA.bandDepth, h: curbH,
          ry: xs > 0 ? Math.PI : 0, kind: 'curb-ramp' });
        for (let i = -1; i <= 1; i++)
          paint.push({ x: cx + xs * (half + 0.45), z: cz + zs * c + i * 1.05,
            sx: 0.7, sz: 0.32, ry: 0, shade: 0.85, kind: 'ramp-tactile' });
      } else if (horiz) {
        wedges.push({ x: cx + xs * c, z: cz + zs * (half + 0.95),
          sx: 1.9, sz: ZEBRA.bandDepth, h: curbH,
          ry: zs < 0 ? -Math.PI / 2 : Math.PI / 2, kind: 'curb-ramp' });
        for (let i = -1; i <= 1; i++)
          paint.push({ x: cx + xs * c + i * 1.05, z: cz + zs * (half + 0.45),
            sx: 0.32, sz: 0.7, ry: 0, shade: 0.85, kind: 'ramp-tactile' });
      }
    }
  return { wedges, paint };
}

// أعمدة منع وقوف (bollards) سودا/بيضا عند أركان الأرصفة حول الزيبرا
// (حزمة ar): عمودان لكل ركن على خط الرصيف ورا نطاق الزيبرا
// (12.4م من مركز التقاطع، الزيبرا بتخلص 10.7) وعلى بعد 0.45م جوه
// الرصيف، فلا تسد ممر المشاة ولا تلمس المنحدر القطري (بصمته
// بتخلص 10.19) ولا عمود الإشارة (8.2,8.2). المضيف يرسمها
// InstancedMesh واحدة بألوان رؤوس (أسود/أبيض/أسود) + مصدّم لكل عمود.
export function planCornerBollards(roadCenters, roadW = 14) {
  const out = [], half = roadW / 2;
  const lo = Math.min(...roadCenters), hi = Math.max(...roadCenters);
  for (const cx of roadCenters) for (const cz of roadCenters)
    for (const xs of [-1, 1]) for (const zs of [-1, 1]) {
      const vert = !(cz === lo && zs === -1) && !(cz === hi && zs === 1);
      const horiz = !(cx === lo && xs === -1) && !(cx === hi && xs === 1);
      if (!vert && !horiz) continue; // ركن خارجي بلا عبور: لا أعمدة
      if (horiz) out.push({ x: cx + xs * (half + 0.45), z: cz + zs * 12.4, kind: 'bollard' });
      if (vert) out.push({ x: cx + xs * 12.4, z: cz + zs * (half + 0.45), kind: 'bollard' });
    }
  return out;
}

// شبكة صفراء (box junction) داخل التقاطعات الإشارية الداخلية الـ25
// (r199): إطار + هاتش قطري أصفر «ممنوع الوقوف داخل التقاطع» — كانت
// قلوب التقاطعات أسفلت فاضي فالتقاطع مش مقروء من عين السواق.
// الإطار عند ±6.6م: جوه حافة الزيبرا الداخلية 7.3 بفجوة 0.5م، ولا
// يلمس خط وقف (12.2) ولا داشات (بتقف على 10.5 من المركز). دهان فقط
// في نفس bucket الخطوط (صفر draw calls)، وkind='curb-yellow' لأن
// المضيف يلوّن الأصفر بهذا الاسم فقط. على الرئيسي x=0 الشبكة فوق
// فجوة الجزيرة عند التقاطع (12م) فلا دهان فوق خرسانة الجزيرة.
export function planJunctionBoxes(roadCenters) {
  const out = [], edge = Math.max(...roadCenters.map(Math.abs));
  const H = 6.6, bw = 0.35, inner = H - bw;
  for (const cx of roadCenters) for (const cz of roadCenters) {
    if (Math.abs(cx) === edge || Math.abs(cz) === edge) continue;
    const shade = 0.82 + 0.18 * hash01(cx + 31, cz - 17);
    for (const s of [-1, 1]) {
      out.push({ x: cx, z: cz + s * (H - bw / 2), sx: 2 * H, sz: bw, ry: 0, shade, kind: 'curb-yellow' });
      out.push({ x: cx + s * (H - bw / 2), z: cz, sx: bw, sz: 2 * inner, ry: 0, shade, kind: 'curb-yellow' });
    }
    // هاتش قطري 45°: وتر المربع الداخلي عند إزاحة عمودية t
    for (let t = -7.2; t <= 7.21; t += 2.4) {
      const len = 2 * (Math.SQRT2 * inner - Math.abs(t)) - 0.3;
      if (len < 1) continue;
      out.push({ x: cx + t / Math.SQRT2, z: cz + t / Math.SQRT2,
        sx: len, sz: 0.32, ry: Math.PI / 4, shade: shade * 0.94, kind: 'curb-yellow' });
    }
  }
  return out;
}

// خطوط تحذير عرضية صفراء قبل كل مطب (r199): قضيبان على كل جهة
// اقتراب (2.6م و3.9م من مركز المطب) بعرض شريط المطب نفسه، فالسواق
// يشوف التحذير قبل ما العجلة توصل — المطبات كانت بتظهر فجأة في
// منتصف البلوك. أماكن المطبات مرآة عقد speed-bump.mjs/index.html:
// طريق رأسي i وبلوك j و(i+j) زوجي، والرئيسي x=0 شريطان حوالين
// الجزيرة. القضيب منقسم عند داش المنتصف (فجوة 0.7م) فلا دهان فوق
// دهان بنفس الارتفاع (z-fighting)، ونهاياته قبل خط الحافة 5.85.
export function planBumpWarnings(roadCenters, avenueX = 0) {
  const out = [];
  for (let i = 0; i < roadCenters.length; i++)
    for (let j = 0; j < roadCenters.length - 1; j++) {
      if ((i + j) % 2) continue;
      const mid = (roadCenters[j] + roadCenters[j + 1]) / 2;
      const strips = roadCenters[i] === avenueX
        ? [[-3.55, 1.95], [3.55, 1.95]] : [[0, 5.2]];
      for (const [off, half] of strips)
        for (const side of [-1, 1]) for (const dist of [2.6, 3.9]) {
          const z = mid + side * dist, shade = 0.88 + 0.12 * hash01(i * 7 + j, dist * 10);
          if (roadCenters[i] === avenueX) {
            out.push({ x: off, z, sx: (half - 0.3) * 2, sz: 0.42, ry: 0, shade, kind: 'curb-yellow' });
          } else {
            for (const s of [-1, 1])
              out.push({ x: roadCenters[i] + s * (0.35 + (half - 0.3 - 0.35) / 2), z,
                sx: half - 0.65, sz: 0.42, ry: 0, shade, kind: 'curb-yellow' });
          }
        }
    }
  return out;
}

// تجميعة الرئيسي الجاهزة للمضيف: دهان (داشات+حواف+أسهم+تحذير منحدر)
// + أوتاد منحدرات + زيبرا/وقف الحاليين بدرجة ممسوحة خفيفة.
export function planMainStreetMarkings(roadCenters, roadW = 14, block = 60, medianSegments = []) {
  const ramps = planCurbRamps(roadCenters, roadW);
  const zebra = planCrosswalkMarkings(roadCenters, roadW, block)
    .map((m, i) => ({ ...m, ry: 0, shade: m.kind === 'stop' ? 0.95 : 0.68 + 0.32 * hash01(i, 9) }));
  return {
    bollards: planCornerBollards(roadCenters, roadW),
    paint: [...planWornLaneDashes(roadCenters, 360, medianSegments),
      ...planEdgeLines(roadCenters, roadW), ...planDirectionArrows(roadCenters),
      ...planJunctionBoxes(roadCenters), ...planBumpWarnings(roadCenters),
      ...ramps.paint, ...zebra],
    wedges: ramps.wedges,
  };
}
