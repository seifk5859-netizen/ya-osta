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
