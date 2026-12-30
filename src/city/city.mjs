// مدينة «بحر النور» — شريحة ناصر (seq249): مباني/أحياء/جسور/ميادين/محلات
// كلها إجرائية بالكود (أمر سيف seq24: ممنوع نماذج خارجية).
// planCity() نقية وقابلة للاختبار في Node بلا THREE؛ buildCity() تبني المشهد
// بـ InstancedMesh buckets بدل Mesh لكل مبنى/نخلة/عمود (draw calls كانت ~594+).
export const CITY_SIZE = 360, BLOCK = 60, ROAD_W = 14;
export const SHOPS = [
  { name: 'كشري البحر', color: '#b71c1c', kind: 'food' , signBg: '#c1272d', signFg: '#ffd23f', signH: 1.0, kelvin: 2700, awning: 'canvas_awning_red', fixtures: 4 },
  { name: 'سوبر ماركت النور', color: '#1565c0', kind: 'market' , signBg: '#0b6e2f', signFg: '#ffffff', signH: 1.0, kelvin: 5000, awning: 'striped_awning_green', fixtures: 5 },
  { name: 'صيدلية الشفا', color: '#2e7d32', kind: 'pharmacy' , signBg: '#ffffff', signFg: '#0a7a3d', signH: 0.9, kelvin: 6000, awning: 'none', fixtures: 4 },
  { name: 'قهوة الأسطى', color: '#4e342e', kind: 'cafe' , signBg: '#3d2b1f', signFg: '#f2c14e', signH: 0.9, kelvin: 2700, awning: 'canvas_awning_brown', fixtures: 4 },
  { name: 'ميكانيكي الحاج', color: '#37474f', kind: 'mechanic' , signBg: '#222222', signFg: '#ff8c1a', signH: 1.0, kelvin: 4000, awning: 'roller_shutter_half', fixtures: 4 },
  { name: 'كشك السعادة', color: '#6a1b9a', kind: 'kiosk' , signBg: '#1446a0', signFg: '#ffffff', signH: 0.6, kelvin: 4000, awning: 'metal_awning', fixtures: 4 },
  { name: 'عصير قصب طازة', color: '#00838f', kind: 'juice' , signBg: '#e86a00', signFg: '#ffffff', signH: 0.9, kelvin: 5000, awning: 'striped_awning_orange', fixtures: 4 },
  { name: 'مخبز البلدي', color: '#ef6c00', kind: 'bakery' , signBg: '#8a4b16', signFg: '#fff3d6', signH: 0.9, kelvin: 2700, awning: 'canvas_awning_beige', fixtures: 4 },
  { name: 'جزارة الحاج علي', color: '#8e2424', kind: 'butcher' , signBg: '#7a1020', signFg: '#ffffff', signH: 0.9, kelvin: 4500, awning: 'striped_awning_red', fixtures: 4 },
  { name: 'ملابس النور', color: '#ad1457', kind: 'clothes' , signBg: '#5b2a86', signFg: '#ffd7f2', signH: 0.9, kelvin: 3500, awning: 'none', fixtures: 4 },
  { name: 'موبايلات تك', color: '#283593', kind: 'mobile' , signBg: '#0d1b3e', signFg: '#35c4ff', signH: 0.9, kelvin: 6000, awning: 'none', fixtures: 4 },
  { name: 'حلاق الأسطى', color: '#00695c', kind: 'barber' , signBg: '#111111', signFg: '#e8e8e8', signH: 0.8, kelvin: 5000, awning: 'none', fixtures: 4 },
  { name: 'خضري الحتة', color: '#558b2f', kind: 'greengrocer' , signBg: '#1e7a1e', signFg: '#fff7ae', signH: 0.8, kelvin: 4000, awning: 'canvas_awning_green', fixtures: 3 },
  { name: 'مغسلة الصفا', color: '#0277bd', kind: 'laundry' , signBg: '#2a7fbf', signFg: '#ffffff', signH: 0.8, kelvin: 5000, awning: 'none', fixtures: 3 },
  { name: 'سباكة وكهربا', color: '#6d4c41', kind: 'hardware' , signBg: '#b3540e', signFg: '#ffffff', signH: 0.9, kelvin: 4000, awning: 'metal_awning', fixtures: 3 },
  { name: 'مكتبة المعرفة', color: '#4527a0', kind: 'stationery' , signBg: '#274690', signFg: '#ffe45e', signH: 0.8, kelvin: 5000, awning: 'none', fixtures: 3 },
];
// واجهات سادة (بلا محل) — 4 أنماط: محارة/طوب/حديث/قديم
export const PLAIN_VARIANTS = 4;
export const DISTRICTS = [
  { id: 'corniche', name: 'الكورنيش', tint: [1.06, 1.04, 1.0], minFloors: 8, maxFloors: 14, shopChance: .45 },
  { id: 'market', name: 'السوق', tint: [1.02, .94, .82], minFloors: 5, maxFloors: 9, shopChance: .9 },
  { id: 'popular', name: 'الحتة الشعبية', tint: [.92, .78, .68], minFloors: 4, maxFloors: 8, shopChance: .55 },
  { id: 'upscale', name: 'الحي الراقي', tint: [1.08, 1.06, 1.02], minFloors: 7, maxFloors: 13, shopChance: .3 },
  { id: 'residential', name: 'السكني', tint: [1.0, .96, .88], minFloors: 5, maxFloors: 11, shopChance: .5 },
];
export function districtAt(x, z) {
  if (z <= -90) return DISTRICTS[0];
  if (Math.abs(x) <= 90 && Math.abs(z) <= 90) return DISTRICTS[1];
  if (x < -60) return DISTRICTS[2];
  if (x > 60) return DISTRICTS[3];
  return DISTRICTS[4];
}
const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
export { overlaps as rectsOverlap };

export function planCity(seed = 20261230) {
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const roadCenters = [];
  for (let i = -CITY_SIZE / 2; i <= CITY_SIZE / 2; i += BLOCK) roadCenters.push(i);
  const buildings = [], shopSpots = [], colliders = [], palms = [], lamps = [];
  const entrances = [], signs = []; // مداخل/يفط بارزة 3D (جولة seq249 الثانية)
  // قطع محجوزة بلا مباني: بنزينة (ربع بلوك 30,30)، ميدان حي (-41,-41)، حديقة صغيرة (101,101)
  const reserved = [
    { x: 41, z: 41, kind: 'gas' }, { x: -41, z: -41, kind: 'square' }, { x: 101, z: 101, kind: 'garden' },
  ];
  const isReserved = (x, z) => reserved.some(r => r.x === x && r.z === z);
  let shopCursor = Math.floor(rnd() * SHOPS.length);
  for (let bx = -CITY_SIZE / 2 + BLOCK / 2; bx < CITY_SIZE / 2; bx += BLOCK)
    for (let bz = -CITY_SIZE / 2 + BLOCK / 2; bz < CITY_SIZE / 2; bz += BLOCK)
      for (const [ox, oz] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
        const x = bx + ox, z = bz + oz;
        if (isReserved(x, z)) continue;
        if (rnd() < .06) continue; // أرض فاضية
        const dist = districtAt(x, z);
        const floors = dist.minFloors + Math.floor(rnd() * (dist.maxFloors - dist.minFloors + 1));
        const w = 15 + rnd() * 5, d = 15 + rnd() * 5, h = floors * 3.1;
        const hasShop = rnd() < dist.shopChance;
        const shop = hasShop ? SHOPS[shopCursor++ % SHOPS.length] : null;
        const variant = shop ? SHOPS.indexOf(shop) : SHOPS.length + Math.floor(rnd() * PLAIN_VARIANTS);
        // واجهة المحل تواجه أقرب طريق رأسي/أفقي: نختار اتجاه أقرب حافة بلوك
        const face = Math.abs(ox) > Math.abs(oz) ? (ox > 0 ? 'E' : 'W') : (oz > 0 ? 'S' : 'N');
        const b = { x, z, w, d, h, floors, variant, district: dist.id, tint: dist.tint, shop, face,
          rect: { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 },
          seed: rnd() };
        buildings.push(b);
        colliders.push({ ...b.rect, kind: 'building' });
        // مدخل عمارة حقيقي على واجهة الشارع: في المنتصف للسادة، وباي جانبي
        // جنب المحل لمباني المحلات (المحل لا يبتلع باب العمارة). بروز الدرجة
        // 0.72م كحد أقصى: الرصيف الفعلي 2.01-4.46م فيبقى ممر حر >=1.29م.
        const dirE = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[face];
        const tanE = [dirE[1], -dirE[0]];
        const spanE = (face === 'S' || face === 'N') ? w : d;
        const frontE = (face === 'S' || face === 'N') ? d / 2 : w / 2;
        const offE = shop ? spanE / 2 - 1.55 : 0;
        const ent = { building: buildings.length - 1, face, offset: offE,
          x: x + dirE[0] * frontE + tanE[0] * offE,
          z: z + dirE[1] * frontE + tanE[1] * offE,
          w: 1.5, h: 2.45, frameW: 2.3, frameDepth: 0.34, stepDepth: 0.72, hasShop: !!shop };
        entrances.push(ent);
        colliders.push({ kind: 'entrance',
          minX: ent.x - (dirE[1] ? 1.0 : 0) + Math.min(0, dirE[0] * 0.72),
          maxX: ent.x + (dirE[1] ? 1.0 : 0) + Math.max(0, dirE[0] * 0.72),
          minZ: ent.z - (dirE[0] ? 1.0 : 0) + Math.min(0, dirE[1] * 0.72),
          maxZ: ent.z + (dirE[0] ? 1.0 : 0) + Math.max(0, dirE[1] * 0.72) });
        if (shop) {
          // يافطة بارزة فوق واجهة المحل (لا فوق باي المدخل): قاع ثابت 3.58م
          // فوق المظلة/البلكونة، سمك 0.26م، هوية سماح كما هي في أطلس يفط.
          const shopW = spanE - 3.4, shopOff = -1.2;
          signs.push({ building: buildings.length - 1, face, kind: shop.kind, name: shop.name,
            offset: shopOff, shopW, w: Math.min(shop.signH * 9, shopW * 0.85), h: shop.signH, // نسبة 9:1 حتى لا تتمدد الحروف
            y: 3.58 + shop.signH / 2, bottom: 3.58, thickness: 0.26,
            x: x + dirE[0] * (frontE + 0.11) + tanE[0] * shopOff,
            z: z + dirE[1] * (frontE + 0.11) + tanE[1] * shopOff });
        }
        if (shop) {
          // نقطة تفاعل على حافة الطريق أمام الواجهة (بره المبنى، على الأسفلت/الرصيف)
          const gap = 4.5;
          const spot = { ...shop, building: buildings.length - 1 };
          if (face === 'S') { spot.x = x; spot.z = z + d / 2 + gap; }
          if (face === 'N') { spot.x = x; spot.z = z - d / 2 - gap; }
          if (face === 'E') { spot.x = x + w / 2 + gap; spot.z = z; }
          if (face === 'W') { spot.x = x - w / 2 - gap; spot.z = z; }
          shopSpots.push(spot);
        }
      }
  // بنزينة: مركزها (41,41) على قطعة محجوزة 22×22، مدخل من طريق x=60 وz=60
  const gas = { x: 41, z: 41, rect: { minX: 30, maxX: 52, minZ: 30, maxZ: 52 },
    pumps: [{ x: 37, z: 41 }, { x: 45, z: 41 }], kiosk: { x: 35, z: 35, w: 8, d: 6 } };
  colliders.push({ minX: 31, maxX: 39, minZ: 32, maxZ: 38, kind: 'gas-kiosk' });
  for (const p of gas.pumps) colliders.push({ minX: p.x - 1.6, maxX: p.x + 1.6, minZ: p.z - .8, maxZ: p.z + .8, kind: 'pump' });
  const squares = [
    { id: 'main', name: 'ميدان بحر النور', x: 0, z: 0, r: 2.0, monument: true },
    { id: 'hay', name: 'ميدان الحي', x: -41, z: -41, r: 10, fountain: true },
    { id: 'garden', name: 'جنينة النور', x: 101, z: 101, r: 10, garden: true },
  ];
  colliders.push({ minX: -1.7, maxX: 1.7, minZ: -1.7, maxZ: 1.7, kind: 'monument' });
  colliders.push({ minX: -43.4, maxX: -38.6, minZ: -43.4, maxZ: -38.6, kind: 'fountain' });
  const bridges = [
    { id: 'pedestrian', name: 'كوبري مشاة السوق', x: 0, z: -90, span: 26, height: 5.6, over: 'road' },
    { id: 'corniche-pier', name: 'جسر الكورنيش', x: -60, z: -196, length: 64, over: 'sea' },
  ];
  for (const sx of [-11.5, 11.5]) colliders.push({ minX: sx - .8, maxX: sx + .8, minZ: -91, maxZ: -89, kind: 'bridge-column' });
  // بلاطة الكورنيش نفسها (تمارا): العربية ما تغوصش فيها ولا توصل لحافة البحر؛
  // الرد جنوبًا عند z=-186.65 بنصف قطر العربية، وقصّ -190 في index شبكة أمان.
  colliders.push({ minX: -260, maxX: 260, minZ: -205, maxZ: -188, kind: 'corniche' });
  // نخل وعواميد على أرصفة الشوارع (حتمي، خارج الأسفلت: إزاحة 9.2م من مركز الطريق)
  for (const c of roadCenters) for (let t = -CITY_SIZE / 2 + 18; t < CITY_SIZE / 2; t += 36) {
    if (rnd() < .75) palms.push({ x: c + ROAD_W / 2 + 1.2, z: t + rnd() * 6 }) // رصيف: قبل واجهات المباني (≥9م);
    if (rnd() < .8) lamps.push({ x: t + rnd() * 6, z: c - ROAD_W / 2 - 1.4 });
  }
  for (let x = -CITY_SIZE / 2; x <= CITY_SIZE / 2; x += 24) palms.push({ x, z: -CITY_SIZE / 2 - 18 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2;
    palms.push({ x: -41 + Math.cos(a) * 8.6, z: -41 + Math.sin(a) * 8.6 });
    palms.push({ x: 101 + Math.cos(a) * 8.6, z: 101 + Math.sin(a) * 8.6 }); }
  return { seed, roadCenters, buildings, shopSpots, colliders, gas, squares, bridges, palms, lamps, reserved, entrances, signs };
}

export function validatePlacement(plan) {
  const violations = [];
  const solids = plan.buildings.map(b => b.rect);
  for (const s of plan.shopSpots) {
    const p = { minX: s.x - .5, maxX: s.x + .5, minZ: s.z - .5, maxZ: s.z + .5 };
    solids.forEach((r, i) => { if (overlaps(p, r)) violations.push(`shop ${s.name} inside building ${i}`); });
    if (overlaps(p, plan.gas.rect)) violations.push(`shop ${s.name} inside gas plot`);
  }
  solids.forEach((r, i) => { if (overlaps(r, plan.gas.rect)) violations.push(`building ${i} overlaps gas plot`); });
  for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++)
    if (overlaps(solids[i], solids[j])) violations.push(`buildings ${i}/${j} overlap`);
  for (const e of plan.entrances || []) { // درجة المدخل لا تنزل على الأسفلت
    const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[e.face];
    const tipX = e.x + dir[0] * e.stepDepth, tipZ = e.z + dir[1] * e.stepDepth;
    for (const c of plan.roadCenters) {
      if (Math.abs(tipX - c) < ROAD_W / 2 && Math.abs(e.x - c) >= ROAD_W / 2)
        violations.push(`entrance ${e.building} step on vertical road`);
      if (Math.abs(tipZ - c) < ROAD_W / 2 && Math.abs(e.z - c) >= ROAD_W / 2)
        violations.push(`entrance ${e.building} step on horizontal road`);
    }
  }
  for (const sg of plan.signs || []) {
    if (!(sg.thickness > 0)) violations.push(`sign ${sg.name} flat`);
    if (sg.bottom < 3.5) violations.push(`sign ${sg.name} too low`);
  }
  for (const sq of plan.squares) if (sq.r > 3)
    solids.forEach((r, i) => { if (overlaps(r, { minX: sq.x - sq.r, maxX: sq.x + sq.r, minZ: sq.z - sq.r, maxZ: sq.z + sq.r }))
      violations.push(`building ${i} overlaps ${sq.name}`); });
  return violations;
}

/* ===== بناء المشهد ===== */
function canvasTex(THREE, w, h, draw, rnd) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h, rnd);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function drawFacade(g, x0, y0, w, h, variant, rnd) {
  const shop = variant < SHOPS.length ? SHOPS[variant] : null;
  const plain = ['#d9c3a5', '#a9714b', '#e8e0d0', '#c8a87e'][variant - SHOPS.length] || '#d9c3a5';
  const brick = variant === SHOPS.length + 1;
  g.save(); g.translate(x0, y0); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.fillStyle = shop ? '#d7b48f' : plain; g.fillRect(0, 0, w, h);
    if (brick) { g.strokeStyle = 'rgba(90,40,25,.35)'; g.lineWidth = 2;
      for (let y = 0; y < h; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        for (let x = (y / 14 % 2) * 18; x < w; x += 36) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 14); g.stroke(); } } }
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(60,45,30,${rnd() * .1})`; g.fillRect(rnd() * w, rnd() * h, 3, 3); }
    const floors = 8, fh = h / (floors + 1), cols = 4;
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
      const x = 12 + c * (w - 24) / cols, y = 10 + f * fh, ww = (w - 24) / cols - 12, hh = fh - 20;
      g.fillStyle = '#5d4632'; g.fillRect(x - 3, y - 3, ww + 6, hh + 6); // إطار شيش
      g.fillStyle = rnd() < .16 ? '#ffd98a' : '#22384a'; g.fillRect(x, y, ww, hh);
      g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x, y, ww, 4);
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x - 4, y + hh + 3, ww + 8, 6); // ظل بلكونة
      if (rnd() < .45) { g.fillStyle = '#eceff1'; g.fillRect(x + ww - 15, y + hh + 9, 14, 10); }
      if (rnd() < .3) { const cols2 = ['#c96f6f', '#7fa8c9', '#d9c97a', '#9db98a'];
        for (let k = 0; k < 3; k++) { g.fillStyle = cols2[Math.floor(rnd() * 4)];
          g.fillRect(x + 2 + k * ww / 3, y + hh + 9, ww / 3 - 4, 12); } }
    }
    if (shop) { // الشريط الأرضي هادئ: الاسم على يافطة 3D بارزة بأطلس يفط من
      // نفس بيانات سماح (signBg/signFg/signH)، والواجهة الزجاجية/المظلة 3D.
      // الشريط المرسوم القديم كان يتحرك مع ارتفاع المبنى (1.38-4.82م) ويكرر الاسم.
      const gy = h - fh;
      g.fillStyle = '#c9a87e'; g.fillRect(0, gy, w, fh); // فاشيا حائط بلا نص
      g.fillStyle = shop.signBg; g.globalAlpha = .55; g.fillRect(0, gy, w, 5); g.globalAlpha = 1;
      g.fillStyle = '#1a2833'; g.fillRect(14, gy + 12, w - 28, fh - 16); // زجاج خلف إطار 3D
      const glow = shop.kelvin <= 3000 ? '#ffb45e' : shop.kelvin <= 4000 ? '#ffd9a0'
        : shop.kelvin <= 5000 ? '#fff2cc' : '#dff2ff';
      g.fillStyle = glow; g.globalAlpha = .5;
      const n = shop.fixtures + 2;
      for (let i = 0; i < n; i++) {
        const fx = 24 + i * (w - 48) / n;
        g.fillRect(fx, gy + fh - 16, (w - 48) / n - 8, 8);
      }
      g.globalAlpha = 1;
      if (shop.kind === 'pharmacy') { g.fillStyle = '#0a7a3d';
        g.fillRect(w - 44, gy + 16, 10, 26); g.fillRect(w - 54, gy + 24, 30, 10); }
      if (shop.kind === 'barber') for (let i = 0; i < 5; i++) {
        g.fillStyle = ['#c1272d', '#f5efe2', '#1446a0'][i % 3];
        g.fillRect(20, gy + 14 + i * 7, 12, 7); }
    } else { // دور أرضي سادة: شبابيك فقط — الباب 3D على واجهة الشارع وحدها
      // (المرسوم القديم كان يظهر على كل جهات المبنى بما فيها الضهر)
      for (const wx of [w * .18, w * .68]) {
        g.fillStyle = '#5d4632'; g.fillRect(wx - 3, h - fh + 12, 34, fh - 24);
        g.fillStyle = '#22384a'; g.fillRect(wx, h - fh + 15, 28, fh - 30);
      }
    }
  g.restore();
}

export function buildCity(THREE, { seed = 20261230 } = {}) {
  const plan = planCity(seed);
  let s = (seed ^ 0x9e3779b9) >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const group = new THREE.Group(); group.name = 'naser-city';
  const detail = new THREE.Group(); detail.name = 'city-detail'; group.add(detail);
  let drawCalls = 0, triangles = 0;
  const dummy = new THREE.Object3D();
  const inst = (geo, mat, mats, { shadow = false, receive = false, colors = null, parent = group } = {}) => {
    if (!mats.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((mtx, i) => { m.setMatrixAt(i, mtx); if (colors) m.setColorAt(i, colors[i]); });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = shadow; m.receiveShadow = receive;
    m.matrixAutoUpdate = false;
    parent.add(m); drawCalls++;
    const idx = geo.index ? geo.index.count : geo.attributes.position.count;
    triangles += (idx / 3) * mats.length;
    return m;
  };
  const M = (x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) => {
    dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(rx, ry, rz); dummy.updateMatrix(); return dummy.matrix.clone();
  };
  const std = o => new THREE.MeshStandardMaterial(o);
  const add = (mesh, tris) => { group.add(mesh); drawCalls++; triangles += tris; return mesh; };

  // أرض + بحر + كورنيش (إصلاح تمارا: الأرض كانت بتمتد لـz=-300 فوق البحر
  // y=-0.4 فبتحجبه بشريط رملي ~96م؛ دلوقتي الأرض بتنتهي عند حافة الكورنيش
  // z=-204 والبلاطة 18م ملاصقة الطريق الشمالي (-187) والبحر (-205) بلا فجوات)
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(CITY_SIZE + 240, CITY_SIZE + 144),
    std({ color: 0xb8a888, roughness: 1 })), 2);
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.05, 48); ground.receiveShadow = true;
  const sea = add(new THREE.Mesh(new THREE.PlaneGeometry(1400, 420),
    std({ color: 0x1478a8, roughness: .25, metalness: .1 })), 2); // معتم: لا مزج شفافية على أكبر سطح
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.4, -CITY_SIZE / 2 - 235);
  const corniche = add(new THREE.Mesh(new THREE.BoxGeometry(CITY_SIZE + 160, .5, 18),
    std({ color: 0xcbbfa5, roughness: 1 })), 12);
  corniche.position.set(0, .25, -CITY_SIZE / 2 - 16); corniche.receiveShadow = true;
  // جدار بحري + درابزين + رغوة شاطئ: حتمي بلا rnd، فتحة عند مدخل جسر الكورنيش x=-60
  const seawall = add(new THREE.Mesh(new THREE.BoxGeometry(CITY_SIZE + 160, 1.2, .6),
    std({ color: 0x9a8f7a, roughness: .95 })), 12);
  seawall.position.set(0, -0.1, -204.7);
  const railMatC = std({ color: 0x546e7a, roughness: .45, metalness: .55 });
  const postMats = [];
  for (let x = -260; x <= 260; x += 4) if (Math.abs(x + 60) > 4) postMats.push(M(x, .85, -203.4, .09, .7, .09));
  const railSegs = [[-162, 196], [102, 316]]; // [مركز, طول] على جانبي فتحة الجسر (-64..-56)
  inst(new THREE.BoxGeometry(1, 1, 1), railMatC, // أعمدة+قضبان bucket واحد، دايمًا ظاهر
    [...postMats, ...railSegs.flatMap(([cx, len]) =>
      [M(cx, 1.18, -203.4, len, .08, .08), M(cx, .88, -203.4, len, .06, .06)])]);
  const foam = add(new THREE.Mesh(new THREE.PlaneGeometry(CITY_SIZE + 160, 1.4),
    new THREE.MeshBasicMaterial({ color: 0xeaf6fb, transparent: true, opacity: .55 })), 2);
  foam.rotation.x = -Math.PI / 2; foam.position.set(0, -0.3, -205.8);

  // طرق (instanced) + داشات (instanced) بدل Mesh لكل شارع وداش
  const asphaltTex = canvasTex(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = '#33373c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(160,160,160,${rnd() * .16})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  }, rnd);
  if (asphaltTex) { asphaltTex.wrapS = asphaltTex.wrapT = THREE.RepeatWrapping; asphaltTex.repeat.set(2, 40); }
  const roadMats = [];
  for (const c of plan.roadCenters) {
    roadMats.push(M(c, 0.01, 0, ROAD_W, CITY_SIZE + ROAD_W, 1, 0, -Math.PI / 2));
    roadMats.push(M(0, 0.012, c, CITY_SIZE + ROAD_W, ROAD_W, 1, 0, -Math.PI / 2));
  }
  inst(new THREE.PlaneGeometry(1, 1), std({ map: asphaltTex, roughness: .95 }), roadMats, { receive: true });
  // خطوط الطريق (داشات+حواف) عند تمارا في index — لا نكررها هنا

  // أرصفة بلوكات
  const walkMats = [];
  for (let bx = -CITY_SIZE / 2 + BLOCK / 2; bx < CITY_SIZE / 2; bx += BLOCK)
    for (let bz = -CITY_SIZE / 2 + BLOCK / 2; bz < CITY_SIZE / 2; bz += BLOCK)
      walkMats.push(M(bx, .09, bz, BLOCK - ROAD_W, .18, BLOCK - ROAD_W)); // 46م: لا تتجاوز حافة الأسفلت
  inst(new THREE.BoxGeometry(1, 1, 1), std({ color: 0xcbbfa5, roughness: 1 }), walkMats, { receive: true });

  // مباني: bucket لكل نمط واجهة + لون حي عبر instanceColor + بلاطة سطح + بلكونات/مداخل
  const byVariant = new Map();
  for (const b of plan.buildings) {
    if (!byVariant.has(b.variant)) byVariant.set(b.variant, []);
    byVariant.get(b.variant).push(b);
  }
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  { // كل المباني في Mesh واحد: أطلس واجهات 5×4 + UV لكل مبنى + لون حي vertex color
    const COLS = 5, ROWS = 4, CW = 204, CH = 512;
    const atlas = canvasTex(THREE, COLS * CW, ROWS * CH, g => {
      for (let v = 0; v < SHOPS.length + PLAIN_VARIANTS; v++)
        drawFacade(g, (v % COLS) * CW, Math.floor(v / COLS) * CH, CW, CH, v, rnd);
    }, rnd);
    const base = new THREE.BoxGeometry(1, 1, 1);
    const bp = base.attributes.position, bn = base.attributes.normal, bu = base.attributes.uv, bi = base.index;
    const pos = [], nor = [], uv = [], col = [], idx = [];
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3();
    plan.buildings.forEach((b, bi2) => {
      mtx.compose(new THREE.Vector3(b.x, b.h / 2, b.z), q,
        new THREE.Vector3(b.w, b.h, b.d));
      // واجهة المحل على جهة الشارع فقط؛ باقي الجهات سادة (لا يفط على الضهر/الزقاق)
      const faceVariant = f => {
        const names = ['E', 'W', 'T', 'B', 'S', 'N'];
        if (b.shop && names[f] !== b.face) return SHOPS.length + (bi2 % PLAIN_VARIANTS);
        return b.variant;
      };
      for (let i = 0; i < bp.count; i++) {
        const variant = faceVariant(Math.floor(i / 4));
        const u0 = (variant % COLS) / COLS, vTop = 1 - Math.floor(variant / COLS) / ROWS;
        v3.fromBufferAttribute(bp, i).applyMatrix4(mtx); pos.push(v3.x, v3.y, v3.z);
        nor.push(bn.getX(i), bn.getY(i), bn.getZ(i));
        uv.push(u0 + bu.getX(i) / COLS, vTop - (1 - bu.getY(i)) / ROWS);
        col.push(b.tint[0], b.tint[1], b.tint[2]);
      }
      for (let i = 0; i < bi.count; i++) idx.push(bi.getX(i) + bi2 * bp.count);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    const buildingsMesh = add(new THREE.Mesh(geo,
      std({ map: atlas, roughness: .92, vertexColors: true })), plan.buildings.length * 12);
    buildingsMesh.castShadow = true; buildingsMesh.receiveShadow = true;
    buildingsMesh.matrixAutoUpdate = false;
  }
  inst(boxGeo, std({ color: 0x8d7d68, roughness: 1 }),
    plan.buildings.map(b => M(b.x, b.h + .18, b.z, b.w + .5, .36, b.d + .5)), { shadow: true });
  // بلكونات بارزة حقيقية على الواجهة الأمامية + تكييفات + خزانات + دش (تفاصيل تُخفى في Low بعيدًا)
  const balconyMats = [], acMats = [], tankMats = [], dishMats = [], awningMats = [], awningColors = [];
  for (const b of plan.buildings) {
    const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
    const front = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
    const span = (b.face === 'S' || b.face === 'N') ? b.w : b.d;
    for (let f = b.shop ? 2 : 1; f < Math.min(b.floors, 7); f++) for (const off of [-span / 4, span / 4]) { // بلكونة f=1 كانت تقص مظلة/يافطة المحل
      const px = b.x + dir[0] * (front + .55) + (dir[1] ? off : 0);
      const pz = b.z + dir[1] * (front + .55) + (dir[0] ? off : 0);
      balconyMats.push(M(px, f * 3.1 + .2, pz, dir[1] ? 3.4 : 1.1, .18, dir[1] ? 1.1 : 3.4));
      if (rnd() < .5) acMats.push(M(px + (dir[1] ? 1.2 : dir[0] * .2), f * 3.1 + 1.6, pz + (dir[0] ? 1.2 : dir[1] * .2), .9, .7, .5));
    }
    if (b.shop && b.shop.awning !== 'none') { // مظلة فوق قطاع المحل فقط (لا باي المدخل)،
      // عمق 1.6م لا ينزل على الأسفلت، وقاع اليافطة 3.58 فوقها بلا قص
      const tan = [dir[1], -dir[0]], aw = Math.min((span - 3.4) * .92, 11);
      awningMats.push(M(b.x + dir[0] * (front + .8) + tan[0] * -1.2, 3.38,
        b.z + dir[1] * (front + .8) + tan[1] * -1.2,
        dir[1] ? aw : 1.6, .14, dir[1] ? 1.6 : aw));
      awningColors.push(new THREE.Color(b.shop.signBg));
    }
    tankMats.push(M(b.x + (b.seed - .5) * b.w * .5, b.h + 1.05, b.z + (rnd() - .5) * b.d * .5, 1, 1, 1));
    dishMats.push(M(b.x + (rnd() - .5) * b.w * .6, b.h + .8, b.z + (rnd() - .5) * b.d * .6, 1, 1, 1, rnd() * 3, .7));
  }
  const detailBoxMats = [...balconyMats, ...acMats]; // تُدمج مع مقاعد الكورنيش تحت
  const detailBoxColors = [...balconyMats.map(() => new THREE.Color(0xbfae94)),
    ...acMats.map(() => new THREE.Color(0xe8e8e8))];
  inst(boxGeo, std({ roughness: .7 }), awningMats, { colors: awningColors, shadow: true });
  inst(new THREE.CylinderGeometry(.8, .8, 1.4, 10), std({ color: 0x222222, roughness: .9 }), tankMats, { parent: detail });
  inst(new THREE.CylinderGeometry(.55, .55, .08, 12), std({ color: 0xe8e8e8, roughness: .8 }), dishMats, { parent: detail });

  // نخل: جذوع bucket + سعف bucket واحد لكل النخل
  inst(new THREE.CylinderGeometry(.16, .24, 6, 7), std({ color: 0x7a5c3e, roughness: 1 }),
    plan.palms.map(p => M(p.x, 3, p.z)), { shadow: true });
  const frondMats = [];
  for (const p of plan.palms) for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2;
    frondMats.push(M(p.x + Math.cos(a) * 1.3, 6.4, p.z + Math.sin(a) * 1.3, 1, 1, 1, 0, Math.sin(a) * 1.15, -Math.cos(a) * 1.15));
  }
  inst(new THREE.ConeGeometry(.5, 3.4, 5), std({ color: 0x2e7d32, roughness: .9 }), frondMats);
  // عواميد نور: أعمدة + لمبات (مادة واحدة يتحكم فيها الليل)
  const lampGlowMat = std({ color: 0xfff8e1, emissive: 0xffca28, emissiveIntensity: 0 });
  const lampMat = std({ color: 0x455a64, roughness: .6, metalness: .5 });
  const lampPoleMats = plan.lamps.map(p => M(p.x, 3.25, p.z));
  const lampGlobeMats = plan.lamps.map(p => M(p.x, 6.6, p.z));
  // عواميد كورنيش مقصودة كل 32م على حافة البلاطة الجنوبية + مقاعد تواجه البحر
  // بين النخل (نخل الكورنيش كل 24م عند z=-198)، بنفس خامة التوهج الليلي
  const cornicheLampX = [];
  for (let x = -176; x <= 176; x += 32) cornicheLampX.push(x);
  inst(new THREE.CylinderGeometry(.09, .11, 6.5, 6), lampMat,
    [...lampPoleMats, ...cornicheLampX.map(x => M(x, 3.25 + .5, -190.5))]);
  inst(new THREE.SphereGeometry(.24, 10, 8), lampGlowMat,
    [...lampGlobeMats, ...cornicheLampX.map(x => M(x, 7.1, -190.5))]);
  const cornicheBenchMats = [];
  for (let x = -168; x <= 168; x += 24) if (Math.abs(x + 60) > 8) {
    cornicheBenchMats.push(M(x, .95, -201.5, 2.2, .14, .6));      // قاعدة على البلاطة y=.5
    cornicheBenchMats.push(M(x, 1.35, -200.95, 2.2, .7, .12));    // ظهر جنوبي: القاعد يواجه البحر شمالًا
  }
  inst(boxGeo, std({ roughness: .9 }), // بلكونات+تكييف+مقاعد كورنيش: bucket تفاصيل واحد
    [...detailBoxMats, ...cornicheBenchMats],
    { parent: detail, colors: [...detailBoxColors,
      ...cornicheBenchMats.map(() => new THREE.Color(0x6d4c41))] });

  // مداخل عمارات بارزة/غائرة + واجهات محلات بإطار + يفط بارزة بسمك وإطار.
  // كل الصناديق الصلبة في bucket واحد ملوّن (trim)، الزجاج bucket، واليفط
  // Mesh مدمج واحد بأطلس يفط من بيانات سماح — الأساسي ظاهر حتى في Low.
  {
    const trimMats = [], trimColors = [], glassPanels = []; // لوحات داخليات مدمجة (سماح)
    const C = h => new THREE.Color(h);
    const stoneC = C(0xd8cfbc), stepC = C(0x9a8f7a), doorC = C(0x3e2f22), canopyC = C(0xbfae94);
    // صندوق على واجهة مبنى: u إزاحة على الواجهة، n بروز من سطحها، w عرض، d عمق
    const put = (b, u, y, n, w, h, d, color, mats = trimMats, colors = trimColors) => {
      const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
      const tan = [dir[1], -dir[0]];
      const front = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
      mats.push(M(b.x + dir[0] * (front + n) + tan[0] * u, y,
        b.z + dir[1] * (front + n) + tan[1] * u,
        dir[1] ? w : d, h, dir[1] ? d : w));
      colors.push(color);
    };
    for (const e of plan.entrances) {
      const b = plan.buildings[e.building], u = e.offset;
      const frameC = b.variant === SHOPS.length + 1 ? stoneC : C(0x8a6f52); // طوب: إطار حجر فاتح
      put(b, u - 1.0, 1.55, .15, .3, 2.75, .34, frameC);   // قائم إطار أيسر بارز
      put(b, u + 1.0, 1.55, .15, .3, 2.75, .34, frameC);   // قائم أيمن
      put(b, u, 2.8, .15, 2.3, .3, .34, frameC);           // عتب علوي
      put(b, u, 1.4, .03, 1.5, 2.45, .08, doorC);          // ضلفة حديد غائرة خلف وجه الإطار بـ0.25م
      put(b, u, .25, .36, 2.0, .14, .72, stepC);           // درجة حجر على الرصيف
      put(b, u, 3.02, .38, 2.7, .12, .8, canopyC);         // مظلة كابولي خرسانية فوق المدخل
    }
    for (const sg of plan.signs) {
      const b = plan.buildings[sg.building], shop = b.shop, u = sg.offset, sw = sg.shopW;
      const pilC = C(shop.signBg).multiplyScalar(.8);
      put(b, u - sw / 2 + .28, 1.7, .15, .55, 3.05, .36, pilC);  // عمود واجهة أيسر
      put(b, u + sw / 2 - .28, 1.7, .15, .55, 3.05, .36, pilC);  // عمود أيمن
      put(b, u, 3.08, .13, sw, .32, .3, pilC);                   // عتب واجهة تحت اليافطة
      for (const mu of [-sw / 6, sw / 6])
        put(b, u + mu, 1.57, .1, .12, 2.65, .12, C(0x37474f));   // قوائم زجاج
      // لوح زجاج/داخلية: نفس موضع/مقاس الزجاج القديم، لكن وجهه أطلس داخليات
      // لكل نوع (رفوف/كاونتر/بضاعة) بدل لون مصمت — يُبنى مدمجًا تحت.
      { const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
        const tan = [dir[1], -dir[0]];
        const front = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
        glassPanels.push({ x: b.x + dir[0] * (front + .02) + tan[0] * u, y: 1.55,
          z: b.z + dir[1] * (front + .02) + tan[1] * u, w: sw - .9, h: 2.6, d: .08,
          face: b.face, kind: shop.kind }); }
      // إطار اليافطة: 4 قضبان تتقدم عن وجهها، لونه الأغمق من خلفية/حروف سماح
      const bg = C(shop.signBg), fg = C(shop.signFg);
      const lum = c => .3 * c.r + .59 * c.g + .11 * c.b;
      const frameC = (lum(bg) < lum(fg) ? bg : fg).multiplyScalar(.55);
      put(b, u, sg.y + sg.h / 2 + .06, .13, sg.w + .24, .12, .3, frameC);
      put(b, u, sg.y - sg.h / 2 - .06, .13, sg.w + .24, .12, .3, frameC);
      put(b, u - sg.w / 2 - .06, sg.y, .13, .12, sg.h + .24, .3, frameC);
      put(b, u + sg.w / 2 + .06, sg.y, .13, .12, sg.h + .24, .3, frameC);
    }
    inst(boxGeo, std({ roughness: .85 }), trimMats, { colors: trimColors, receive: true });
    // أطلس داخليات 2x8 (خلية 512x144 ≈ نسبة اللوح): كل نوع محل داخلية مرسومة
    // بظلال بضاعته وإضاءة كلفنه، بدل زجاج مصمت. Mesh مدمج واحد = نفس draw
    // call الزجاج القديم ونفس مثلثاته (12/لوح)، بلا أنوار إضافية.
    const interiorAtlas = canvasTex(THREE, 1024, 1152, g => {
      const wall = k => k <= 3000 ? '#926439' : k <= 4000 ? '#927762'
        : k <= 5000 ? '#928376' : '#928c86';
      const lamp = k => k <= 3000 ? '#ffd7b3' : k <= 4000 ? '#ffe9d7'
        : k <= 5000 ? '#fff3e9' : '#fffbf7';
      SHOPS.forEach((shop, i) => {
        const x0 = (i % 2) * 512, y0 = Math.floor(i / 2) * 144, W = 512, H = 144;
        g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip(); g.translate(x0, y0);
        const grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, lamp(shop.kelvin)); grad.addColorStop(.35, wall(shop.kelvin));
        grad.addColorStop(1, '#4a3a2c');
        g.fillStyle = grad; g.fillRect(0, 0, W, H);
        // لمبات سقف بعدد fixtures
        for (let f = 0; f < shop.fixtures; f++) {
          const lx = 60 + f * (W - 120) / Math.max(1, shop.fixtures - 1);
          g.strokeStyle = 'rgba(40,30,20,.7)'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx, 14); g.stroke();
          g.fillStyle = lamp(shop.kelvin);
          g.beginPath(); g.arc(lx, 19, 7, 0, 7); g.fill();
        }
        const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
        const O = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
        const shelf = (x, y, w, rows, cols) => { // رفوف بضاعة ملونة
          for (let r = 0; r < rows; r++) {
            const sy = y + r * 26;
            for (let cxi = 0; cxi < Math.floor(w / 18); cxi++)
              R(x + cxi * 18 + 2, sy + 4 + ((cxi + r) % 3) * 2, 13, 18 - ((cxi + r) % 3) * 2,
                cols[(cxi + r * 2) % cols.length]);
            R(x - 3, sy + 23, w + 6, 4, '#3a2c20');
          }
        };
        const counter = (x, w, c) => { R(x, 104, w, 40, c); R(x - 4, 100, w + 8, 6, '#2c2118'); };
        const goods = ['#c1272d', '#e8a13a', '#2e7d32', '#1565c0', '#f2e3c6', '#7b4b94'];
        switch (shop.kind) {
          case 'food': // حلل كشري على كاونتر + سيخ شاورما
            shelf(30, 34, 200, 2, goods); counter(20, 300, '#8a3324');
            for (const px of [60, 130, 200]) { O(px, 92, 24, '#b9c0c6'); R(px - 26, 92, 52, 10, '#7d868d'); }
            R(400, 30, 10, 80, '#5a4632'); O(405, 58, 26, '#a9713f'); O(405, 84, 20, '#8a5a30');
            break;
          case 'market': // تلاجة مشروبات + رفوف + كاشير
            R(24, 26, 74, 118, '#dfe9ee'); R(30, 32, 62, 78, '#9fc6d8');
            for (let r = 0; r < 4; r++) for (let cxi = 0; cxi < 5; cxi++) R(34 + cxi * 12, 36 + r * 19, 8, 14, goods[(cxi + r) % 6]);
            shelf(130, 30, 240, 3, goods); counter(400, 92, '#24507a'); R(428, 78, 34, 24, '#22262b');
            break;
          case 'pharmacy': // رفوف بيضاء + صليب أخضر + فاترينة
            shelf(26, 28, 300, 3, ['#ffffff', '#cfe8d8', '#e8f2ff', '#f6e8c9']);
            R(420, 34, 14, 44, '#0a7a3d'); R(405, 49, 44, 14, '#0a7a3d');
            counter(60, 300, '#e8f0ea');
            for (const px of [110, 180, 250]) { R(px, 72, 20, 30, '#bcd8c6'); R(px + 6, 64, 8, 8, '#0a7a3d'); }
            break;
          case 'cafe': // طاولات وكراسي + بار + شيشة
            shelf(330, 30, 150, 2, ['#f2c14e', '#e8e0d0', '#a9713f']);
            counter(330, 160, '#4e342e'); R(356, 72, 44, 30, '#9aa3ab');
            for (const px of [80, 190, 290]) { O(px, 104, 30, '#6d4c41'); R(px - 3, 104, 6, 34, '#3a2c20');
              R(px - 52, 108, 20, 30, '#5a4632'); R(px + 34, 108, 20, 30, '#5a4632'); }
            R(150, 62, 5, 44, '#37474f'); O(152, 56, 9, '#c1272d'); O(152, 116, 13, '#1565c0');
            break;
          case 'mechanic': // كاوتش مكدس + علب زيت + لوح عدة
            for (const [px, py] of [[70, 112], [70, 74], [150, 112], [150, 74]]) {
              O(px, py, 30, '#1c1e20'); O(px, py, 14, '#8d949b'); }
            shelf(250, 32, 130, 2, ['#c1272d', '#e8a13a', '#37474f']);
            for (let cxi = 0; cxi < 4; cxi++) R(410 + cxi * 24, 92, 18, 48, goods[cxi]);
            counter(240, 150, '#37474f');
            break;
          case 'kiosk': // رفوف كثيفة للسقف + تلاجة + جرايد
            shelf(24, 24, 300, 4, goods);
            R(356, 24, 62, 120, '#dfe9ee'); R(362, 30, 50, 84, '#9fc6d8');
            for (let r = 0; r < 4; r++) for (let cxi = 0; cxi < 4; cxi++) R(366 + cxi * 12, 34 + r * 20, 8, 15, goods[(cxi + r) % 6]);
            for (let cxi = 0; cxi < 3; cxi++) R(438 + cxi * 22, 84 - cxi * 8, 18, 56, '#e8e0d0');
            break;
          case 'juice': // هرم برتقال + خلاطات + سباطة موز
            for (let r = 0; r < 4; r++) for (let cxi = 0; cxi < 6 - r; cxi++)
              O(60 + cxi * 30 + r * 15, 122 - r * 24, 14, r % 2 ? '#e86a00' : '#f49c2e');
            counter(270, 220, '#00838f');
            for (const px of [310, 380, 450]) { R(px - 14, 62, 28, 40, '#cfd8dc'); R(px - 9, 48, 18, 16, '#e86a00'); }
            for (let cxi = 0; cxi < 5; cxi++) O(238 + cxi * 10, 44 + Math.abs(cxi - 2) * 6, 8, '#f2c14e');
            break;
          case 'bakery': // رفوف عيش بلدي + بُق فرن متوهج
            for (let r = 0; r < 3; r++) { for (let cxi = 0; cxi < 9; cxi++)
              O(46 + cxi * 34, 52 + r * 32, 15, r % 2 ? '#c98d4b' : '#dfae6d');
              R(24, 64 + r * 32, 320, 5, '#5a4632'); }
            R(380, 44, 104, 100, '#4a3428'); O(432, 104, 34, '#ff8c1a'); O(432, 108, 20, '#ffd23f');
            break;
          case 'butcher': // لحمة معلقة على خطافات + قرمة
            R(30, 34, 340, 6, '#5a4632');
            for (const px of [80, 160, 240, 320]) { R(px - 2, 40, 4, 16, '#9aa3ab');
              O(px, 82, 27, '#9e2b35'); O(px - 8, 72, 12, '#c14b55'); R(px - 3, 50, 7, 18, '#f2e3c6'); }
            O(440, 112, 30, '#a9713f'); R(436, 66, 6, 34, '#5a4632'); R(424, 58, 30, 12, '#b9c0c6');
            counter(40, 320, '#e8e0d0');
            break;
          case 'clothes': // علّاقة هدوم + مانيكان
            R(30, 44, 330, 6, '#37474f');
            for (let cxi = 0; cxi < 9; cxi++) { const px = 48 + cxi * 36;
              R(px, 50, 26, 58 + (cxi % 3) * 10, goods[cxi % 6]); }
            O(438, 52, 13, '#e8c39e'); R(420, 66, 36, 52, '#ad1457'); R(434, 118, 6, 24, '#37474f');
            break;
          case 'mobile': // حيطة موبايلات مضيئة + فاترينة
            for (let r = 0; r < 3; r++) for (let cxi = 0; cxi < 10; cxi++) {
              R(34 + cxi * 34, 30 + r * 34, 24, 28, '#101c33');
              R(38 + cxi * 34, 34 + r * 34, 16, 18, ['#35c4ff', '#ffd23f', '#7ee787'][ (cxi + r) % 3]); }
            counter(120, 280, '#283593'); R(130, 84, 260, 18, '#bfe6ff');
            break;
          case 'barber': // مرايات + كراسي حلاقة + عمود
            for (const px of [90, 230, 370]) { R(px - 42, 30, 84, 62, '#cfd8dc'); R(px - 36, 36, 72, 50, '#eaf4f8');
              R(px - 24, 104, 48, 12, '#37474f'); R(px - 26, 84, 12, 34, '#263238'); R(px - 4, 116, 8, 24, '#9aa3ab'); }
            for (let r = 0; r < 6; r++) R(478, 34 + r * 16, 18, 16, ['#c1272d', '#f5efe2', '#1446a0'][r % 3]);
            break;
          case 'greengrocer': // أقفاص خضار هرمية + بطيخ
            for (let r = 0; r < 3; r++) for (let cxi = 0; cxi < 4 - r; cxi++) {
              const px = 40 + cxi * 92 + r * 46, py = 96 - r * 38;
              R(px, py, 84, 40, '#8a6f52');
              for (let k = 0; k < 4; k++) O(px + 14 + k * 19, py - 2, 11, ['#2e7d32', '#c1272d', '#e8a13a', '#7cb342'][(k + r) % 4]); }
            for (const [px, py] of [[440, 118], [440, 84], [472, 118]]) { O(px, py, 20, '#1e6b2e'); O(px - 6, py - 6, 6, '#7cb342'); }
            break;
          case 'laundry': // غسالات بفتحات دائرية + هدوم معلقة
            for (let cxi = 0; cxi < 4; cxi++) { const px = 36 + cxi * 78;
              R(px, 62, 68, 80, '#eceff1'); O(px + 34, 102, 24, '#37474f'); O(px + 34, 102, 15, '#90a4ae'); }
            R(360, 40, 130, 5, '#37474f');
            for (let cxi = 0; cxi < 4; cxi++) R(368 + cxi * 32, 46, 24, 44, goods[cxi]);
            break;
          case 'hardware': // سلم + مواسير + علب دهان
            g.strokeStyle = '#8a6f52'; g.lineWidth = 7;
            g.beginPath(); g.moveTo(70, 142); g.lineTo(120, 26); g.moveTo(130, 142); g.lineTo(176, 26); g.stroke();
            for (let r = 0; r < 5; r++) R(82 + r * 11, 116 - r * 22, 52, 6, '#a9713f');
            for (let cxi = 0; cxi < 5; cxi++) R(230 + cxi * 16, 34 + (cxi % 2) * 10, 10, 108, '#eceff1');
            shelf(340, 44, 140, 3, ['#c1272d', '#1565c0', '#e8a13a', '#2e7d32']);
            break;
          case 'stationery': // رفوف كتب + شنط معلقة + ماكينة تصوير
            shelf(26, 28, 260, 3, ['#4527a0', '#c1272d', '#1565c0', '#2e7d32', '#e8a13a']);
            for (const px of [340, 396]) { R(px, 44, 40, 52, px === 340 ? '#c1272d' : '#1565c0');
              R(px + 8, 34, 24, 12, '#37474f'); }
            R(420, 92, 76, 50, '#eceff1'); R(428, 80, 60, 12, '#b0bec5');
            break;
          default:
            shelf(30, 32, 300, 3, goods); counter(60, 300, '#6d4c41');
        }
        // انعكاس زجاج خفيف فوق الكل
        g.fillStyle = 'rgba(255,255,255,.10)';
        g.beginPath(); g.moveTo(90, 144); g.lineTo(210, 0); g.lineTo(290, 0); g.lineTo(170, 144); g.fill();
        g.restore();
      });
    }, rnd);
    { // لوحات الداخلية مدمجة بنفس نمط اليُفط (وجه +z المحلي نحو الشارع)
      const base = new THREE.BoxGeometry(1, 1, 1);
      const bp = base.attributes.position, bn = base.attributes.normal, bu = base.attributes.uv, bi = base.index;
      const pos = [], nor = [], uv = [], idx = [];
      const mtx = new THREE.Matrix4(), v3 = new THREE.Vector3();
      const ryOf = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };
      glassPanels.forEach((pn, pi) => {
        const shopIdx = Math.max(0, SHOPS.findIndex(x => x.kind === pn.kind));
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ryOf[pn.face]);
        mtx.compose(new THREE.Vector3(pn.x, pn.y, pn.z), q, new THREE.Vector3(pn.w, pn.h, pn.d));
        const u0 = (shopIdx % 2) / 2, vTop = 1 - Math.floor(shopIdx / 2) / 8;
        for (let i = 0; i < bp.count; i++) {
          v3.fromBufferAttribute(bp, i).applyMatrix4(mtx); pos.push(v3.x, v3.y, v3.z);
          const n = new THREE.Vector3(bn.getX(i), bn.getY(i), bn.getZ(i)).applyQuaternion(q);
          nor.push(n.x, n.y, n.z);
          if (bn.getZ(i) === 1) // وجه الشارع: خلية الداخلية بهامش ضد نزيف الـmips
            uv.push(u0 + .01 + bu.getX(i) * .48, vTop - .01 - (1 - bu.getY(i)) * .105);
          else uv.push(u0 + .004, vTop - .004);
        }
        for (let i = 0; i < bi.count; i++) idx.push(bi.getX(i) + pi * bp.count);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      const glassMat = std({ map: interiorAtlas, roughness: .35, metalness: .1,
        emissive: 0xffffff, emissiveMap: interiorAtlas, emissiveIntensity: .32 });
      const glassMesh = add(new THREE.Mesh(geo, glassMat), glassPanels.length * 12);
      glassMesh.receiveShadow = true; glassMesh.matrixAutoUpdate = false;
      group.userData.glassMat = glassMat; // لرفع التوهج ليلًا من المضيف
    }
    // أطلس يفط 2x8: كل خلية اسم محل بألوان سماح؛ جوانب الصندوق من ركن الخلية
    const signAtlas = canvasTex(THREE, 2048, 1024, g => { // خلية 1024x128 = نسبة اليافطة 8-9:1
      SHOPS.forEach((shop, i) => {
        const x0 = (i % 2) * 1024, y0 = Math.floor(i / 2) * 128;
        g.fillStyle = shop.signBg; g.fillRect(x0, y0, 1024, 128);
        g.fillStyle = shop.signFg; g.font = 'bold 84px system-ui';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(shop.name, x0 + 512, y0 + 68, 960);
      });
    }, rnd);
    const base = new THREE.BoxGeometry(1, 1, 1);
    const bp = base.attributes.position, bn = base.attributes.normal, bu = base.attributes.uv, bi = base.index;
    const pos = [], nor = [], uv = [], idx = [];
    const mtx = new THREE.Matrix4(), v3 = new THREE.Vector3();
    const ryOf = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };
    plan.signs.forEach((sg, si) => {
      const shopIdx = SHOPS.findIndex(x => x.kind === sg.kind);
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ryOf[sg.face]);
      mtx.compose(new THREE.Vector3(sg.x, sg.y, sg.z), q,
        new THREE.Vector3(sg.w, sg.h, sg.thickness));
      const u0 = (shopIdx % 2) / 2, vTop = 1 - Math.floor(shopIdx / 2) / 8;
      for (let i = 0; i < bp.count; i++) {
        v3.fromBufferAttribute(bp, i).applyMatrix4(mtx); pos.push(v3.x, v3.y, v3.z);
        const n = new THREE.Vector3(bn.getX(i), bn.getY(i), bn.getZ(i)).applyQuaternion(q);
        nor.push(n.x, n.y, n.z);
        if (Math.floor(i / 4) === 4) // وجه +z المحلي = وجه اليافطة نحو الشارع
          uv.push(u0 + bu.getX(i) / 2, vTop - (1 - bu.getY(i)) / 8);
        else uv.push(u0 + .004, vTop - .004); // جوانب/ظهر بلون خلفية الخلية
      }
      for (let i = 0; i < bi.count; i++) idx.push(bi.getX(i) + si * bp.count);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const signMat = std({ map: signAtlas, roughness: .55,
      emissive: 0xffffff, emissiveMap: signAtlas, emissiveIntensity: .18 });
    const signsMesh = add(new THREE.Mesh(geo, signMat), plan.signs.length * 12);
    signsMesh.castShadow = true; signsMesh.receiveShadow = true;
    signsMesh.matrixAutoUpdate = false;
    group.userData.signMat = signMat;
  }

  // بنزينة على قطعتها المحجوزة: كانوبي/أعمدة/طلمبات/كشك/يافطة/برج سعر
  const gas = plan.gas;
  const canopy = add(new THREE.Mesh(new THREE.BoxGeometry(18, .6, 14), std({ color: 0xc62828, roughness: .5 })), 12);
  canopy.position.set(gas.x, 5.4, gas.z); canopy.castShadow = true;
  inst(new THREE.CylinderGeometry(.25, .25, 5.4, 8), lampMat,
    [[-7, -5], [7, -5], [-7, 5], [7, 5]].map(([a, b]) => M(gas.x + a, 2.7, gas.z + b)));
  inst(boxGeo, std({ roughness: .5 }),
    [...gas.pumps.map(p => M(p.x, .75, p.z, 1.1, 1.5, .6)),
     ...gas.pumps.map(p => M(p.x, 1.35, p.z, 1.16, .3, .66))],
    { colors: [...gas.pumps.map(() => new THREE.Color(0xf5f5f5)),
               ...gas.pumps.map(() => new THREE.Color(0xc62828))] });
  const kiosk = add(new THREE.Mesh(new THREE.BoxGeometry(gas.kiosk.w, 3.4, gas.kiosk.d),
    std({ map: canvasTex(THREE, 512, 256, (g, w, h) => {
      g.fillStyle = '#eceff1'; g.fillRect(0, 0, w, h); g.fillStyle = '#c62828'; g.fillRect(0, 0, w, 64);
      g.fillStyle = '#fff'; g.font = 'bold 44px system-ui'; g.textAlign = 'center';
      g.fillText('بنزينة النور ⛽', w / 2, 48);
      g.fillStyle = '#14202acc'; g.fillRect(30, 90, w - 60, 130);
    }, rnd), roughness: .6 })), 12);
  kiosk.position.set(gas.kiosk.x, 1.7, gas.kiosk.z); kiosk.castShadow = true;
  const totem = add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.4, .5),
    std({ map: canvasTex(THREE, 256, 512, (g, w, h) => {
      g.fillStyle = '#c62828'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff';
      g.font = 'bold 64px system-ui'; g.textAlign = 'center'; g.fillText('بنزين', w / 2, 110);
      g.font = 'bold 88px system-ui'; g.fillText('92', w / 2, 230); g.fillText('95', w / 2, 360);
    }, rnd), roughness: .5 })), 12);
  totem.position.set(50.5, 3.2, 50.5);

  // ميادين: نصب الميدان الرئيسي + نافورة ميدان الحي + جنينة
  const stone = std({ color: 0xd8cfbc, roughness: .9 });
  const monumentBase = add(new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, .7, 18), stone), 72);
  monumentBase.position.set(0, .35, 0);
  const obelisk = add(new THREE.Mesh(new THREE.CylinderGeometry(.32, .85, 7.5, 4), stone), 24);
  obelisk.position.set(0, 4.4, 0); obelisk.rotation.y = Math.PI / 4; obelisk.castShadow = true;
  const orb = add(new THREE.Mesh(new THREE.SphereGeometry(.62, 14, 10),
    std({ color: 0xffd54f, emissive: 0xffb300, emissiveIntensity: .35, roughness: .35 })), 280);
  orb.position.set(0, 8.6, 0);
  const plaza = add(new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, .22, 28),
    std({ color: 0xd6c9ae, roughness: 1 })), 112);
  plaza.position.set(-41, .11, -41); plaza.receiveShadow = true;
  const basin = add(new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, .9, 20), stone), 80);
  basin.position.set(-41, .45, -41);
  const water = add(new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, .15, 20),
    std({ color: 0x29b6f6, roughness: .15, transparent: true, opacity: .85 })), 80);
  water.position.set(-41, .92, -41);
  const fountainPost = add(new THREE.Mesh(new THREE.CylinderGeometry(.22, .4, 2.2, 10), stone), 40);
  fountainPost.position.set(-41, 1.6, -41);
  const gardenDisc = add(new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, .2, 28),
    std({ color: 0x558b2f, roughness: 1 })), 112);
  gardenDisc.position.set(101, .1, 101); gardenDisc.receiveShadow = true;
  const benchMats = [];
  for (const [cx, cz] of [[-41, -41], [101, 101]]) for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    benchMats.push(M(cx + Math.cos(a) * 7.4, .45, cz + Math.sin(a) * 7.4, 2.2, .14, .6, -a));
  }
  inst(boxGeo, std({ color: 0x6d4c41, roughness: .9 }), benchMats);

  // كوبري مشاة فوق الشارع الرئيسي عند z=-90 + جسر/لسان الكورنيش فوق البحر
  const bridgeMat = std({ color: 0x90a4ae, roughness: .55, metalness: .35 });
  const deck = add(new THREE.Mesh(new THREE.BoxGeometry(27, .5, 3.4), bridgeMat), 12);
  deck.position.set(0, 5.6, -90); deck.castShadow = true;
  inst(new THREE.CylinderGeometry(.42, .5, 5.6, 10), bridgeMat, [M(-11.5, 2.8, -90), M(11.5, 2.8, -90)], { shadow: true });
  const railMats = [], stepMats = [];
  for (let x = -13; x <= 13; x += 2) for (const dz of [-1.55, 1.55]) railMats.push(M(x, 6.35, -90 + dz, .09, 1.1, .09));
  for (const dz of [-1.55, 1.55]) railMats.push(M(0, 6.92, -90 + dz, 27, .1, .1));
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++)
    stepMats.push(M(side * (14.2 + i * .85), 5.25 - i * .62, -90, .9, .28, 3.2));
  inst(boxGeo, bridgeMat, railMats, { parent: detail });
  inst(boxGeo, stone, stepMats);
  const pier = add(new THREE.Mesh(new THREE.BoxGeometry(7, .7, 66), stone), 12);
  pier.position.set(-60, 1.1, -196 - 30); pier.castShadow = true;
  inst(new THREE.CylinderGeometry(.35, .45, 2.2, 8), bridgeMat,
    [-206, -222, -238, -254].flatMap(z => [M(-63, 0, z), M(-57, 0, z)]));
  const pierRail = [];
  for (let z = -198; z >= -258; z -= 4) for (const dx of [-3.3, 3.3]) pierRail.push(M(-60 + dx, 2.0, z, .09, 1.1, .09));
  for (const dx of [-3.3, 3.3]) pierRail.push(M(-60 + dx, 2.56, -228, .1, .1, 64));
  inst(boxGeo, bridgeMat, pierRail, { parent: detail });
  const pavilion = add(new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.6, 8), std({ color: 0xc62828, roughness: .7 })), 32);
  pavilion.position.set(-60, 5.4, -256);

  const stats = {
    buildings: plan.buildings.length, shops: plan.shopSpots.length,
    palms: plan.palms.length, lamps: plan.lamps.length,
    facadeVariants: byVariant.size, drawCalls, triangles: Math.round(triangles),
    entrances: plan.entrances.length, signs: plan.signs.length,
    violations: validatePlacement(plan),
    districts: [...new Set(plan.buildings.map(b => b.district))],
    squares: plan.squares.map(q => q.name), bridges: plan.bridges.map(b => b.name),
  };
  return { group, detail, plan, stats, colliders: plan.colliders, shopSpots: plan.shopSpots,
    GAS: { x: gas.x - 16, z: gas.z - 16 }, lampGlowMat, sea, signMat: group.userData.signMat,
    setQuality(q) { detail.visible = q !== 'low'; } };
}
