// مدينة «بحر النور» — شريحة ناصر (seq249): مباني/أحياء/جسور/ميادين/محلات
// كلها إجرائية بالكود (أمر سيف seq24: ممنوع نماذج خارجية).
// planCity() نقية وقابلة للاختبار في Node بلا THREE؛ buildCity() تبني المشهد
// بـ InstancedMesh buckets بدل Mesh لكل مبنى/نخلة/عمود (draw calls كانت ~594+).
import { PALMS, guardPalms, palmHash01, palmVariation } from '../roads/palms.mjs'; // حارس مواضع النخل وتنويعه (تمارا)
import { LAMPS, guardStreetLamps, planStreetLampPools, poolVertexColors } from '../roads/lamps.mjs'; // حارس أعمدة الشوارع وبقَع نورها (تمارا)
import { disposeObject3D } from '../dispose.mjs'; // تحرير GPU عند إعادة البناء (تدقيق D)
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

// حدود أحياء غير منتظمة (حكم سيف seq874: لا مربعات منتظمة): حد
// الكورنيش يتموّج مع x، والسوق بقعة بيضاوية مائلة متموّجة الحافة،
// وحدّا الشعبية/الراقي يتموّجان مع z. تُستعمل لهوية الأرضية/البوابات
// فقط؛ districtAt الأصلية تفضل لمباني/محلات الخطة فلا تتزحزح نقاط
// المحلات ولا المسارات ولا المصدّمات القائمة.
export function districtAtWavy(x, z) {
  if (z < -90 + 17 * Math.sin(x / 64) + 8 * Math.sin(x / 29 + 1.3))
    return DISTRICTS[0]; // الكورنيش
  const mx = (x + 14 * Math.sin(z / 47)) / 108;
  const mz = (z - 10 * Math.sin(x / 53)) / 102;
  if (mx * mx + mz * mz < 1) return DISTRICTS[1]; // السوق
  if (x < -58 + 16 * Math.sin(z / 58) + 7 * Math.sin(z / 23))
    return DISTRICTS[2]; // الحتة الشعبية
  if (x > 58 + 16 * Math.sin(z / 61 + 2) + 7 * Math.sin(z / 27))
    return DISTRICTS[3]; // الحي الراقي
  return DISTRICTS[4]; // السكني
}
// معالم وخدمات على قطع فاضية أصلًا في الخطة (لا مبنى يُهد ولا طريق
// يُسد): جامع النور على قطعة السوق الفاضية (-41,41)، ومستشفى النور
// على قطعة (79,-19) بين السوق والراقي، وبوابات أحياء فوق شوارع
// الحدود. مستطيلاتها داخل قطعها وبعيدة عن حارات البلوك البينية
// (مراكزها x/z مضاعفات 30) وعن الأسفلت ونقاط المحلات.
export const MOSQUE = { name: 'جامع النور', x: -43.5, z: 43,
  rect: { minX: -52, maxX: -35, minZ: 36.5, maxZ: 49.5 }, hallH: 7.5,
  domeR: 4.6, minaret: { x: -36.3, z: 36.8, h: 27 } };
export const HOSPITAL = { name: 'مستشفى النور', x: 77.75, z: -18,
  rect: { minX: 69.5, maxX: 86, minZ: -27, maxZ: -9 }, h: 12.4 };
export const GATES = [
  { id: 'popular', name: 'بوابة الحتة الشعبية', x: -60, z: -30, axis: 'x', color: 0xa85f46 },
  // أعمدة البوابات في الحارات البينية لا على الأسفلت: الراقي فوق
  // x=60 عند حارة z=150 (كانت عند تقاطع z=90 فعموداها على الأسفلت)،
  // والسكني فوق z=90 عند حارة x=-30 (كانت عند تقاطع x=0).
  { id: 'upscale', name: 'بوابة الحي الراقي', x: 60, z: 150, axis: 'x', color: 0x7d8b74 },
  { id: 'residential', name: 'بوابة الحي السكني', x: -30, z: 90, axis: 'z', color: 0xc9a06a },
];
export function planLandmarks() {
  return { mosque: MOSQUE, hospital: HOSPITAL, gates: GATES,
    lots: [{ x: -41, z: 41 }, { x: 79, z: -19 }] };

}
const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
export { overlaps as rectsOverlap };
export const FACE_DIR = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };
const OPP_FACE = { S: 'N', N: 'S', E: 'W', W: 'E' };
// هاش حتمي بلا استهلاك rnd(): إضافة الفتحات لا تزيح خريطة المدينة القائمة
function hash01(n) { let x = Math.imul(Math.floor(n) | 0, 2654435761) >>> 0; x ^= x >>> 13;
  x = Math.imul(x, 1274126177) >>> 0; x ^= x >>> 16; return (x >>> 0) / 4294967296; }
const LIT_P = { market: .2, popular: .18, residential: .16, corniche: .14, upscale: .12 };
// فتحات حقيقية لكل واجهات المبنى (جولة 0015): أمامية شارع N/S، جانبية شارع
// E/W ببلكونة ركنية، ظهر، وجانب جار شبه أعمى. face دائمًا N/S لأن إزاحات
// البلوك ±11/±11، فالجانبيتان E/W دائمًا: خارجية على طريق عرضي وداخلية لجار.
function planOpenings(buildings) {
  const openings = [], balconies = [];
  buildings.forEach((b, bi) => {
    const streetSide = b.ox > 0 ? 'E' : 'W';
    const faces = [{ face: b.face, kind: 'front' }, { face: streetSide, kind: 'side' },
      { face: OPP_FACE[b.face], kind: 'back' }, { face: OPP_FACE[streetSide], kind: 'party' }];
    for (const { face, kind } of faces) {
      const span = (face === 'S' || face === 'N') ? b.w : b.d;
      const dir = FACE_DIR[face], tan = [dir[1], -dir[0]];
      const front = (face === 'S' || face === 'N') ? b.d / 2 : b.w / 2;
      const at = u => ({ x: b.x + dir[0] * front + tan[0] * u, z: b.z + dir[1] * front + tan[1] * u });
      const push = o => openings.push({ building: bi, face, faceKind: kind, depth: .30,
        protrusion: .16, ...at(o.u), ...o });
      const lit = (f, u) => hash01(bi * 100003 + face.charCodeAt(0) * 101 + f * 17 + Math.round((u + 20) * 10)) < (LIT_P[b.district] || .15);
      const shut = (f, u) => hash01(bi * 99991 + face.charCodeAt(0) * 57 + f * 29 + Math.round((u + 20) * 10)) < (kind === 'back' ? .15 : .28);
      if (kind !== 'front' || !b.shop) // أرضي: شبابيك حقيقية (واجهة المحل لها إطارها الزجاجي)
        for (const u of kind === 'party' ? [0] : [-span / 4, span / 4])
          push({ kind: 'window', floor: 0, u, y: 1.75, w: kind === 'party' ? .8 : 1.2, h: 1.3,
            lit: lit(0, u), shutter: false });
      // باي بلكونة الجانب: الأقرب لركن الواجهة الأمامية (إحساس ركن مصري)
      const cornerSign = Math.sign(tan[0] * FACE_DIR[b.face][0] + tan[1] * FACE_DIR[b.face][1]) || 1;
      for (let f = 1; f < b.floors; f++) {
        if (kind === 'party') { // جانب جار: شباك صغير واحد متناوب، بلا بلكونة
          const u = (f % 2 ? -1 : 1) * span / 5;
          push({ kind: 'small', floor: f, u, y: f * 3.1 + 1.85, w: .8, h: 1.0,
            lit: lit(f, u), shutter: false });
          continue;
        }
        if (kind === 'front' && b.shop && f === 1) continue; // يافطة/مظلة المحل تشغل الدور
        const bays = kind === 'back' ? [-span / 3, 0, span / 3]
          : [-3 * span / 8, -span / 8, span / 8, 3 * span / 8];
        const balconyUs = kind === 'front' && f >= (b.shop ? 2 : 1) && f < 7
            ? [-3 * span / 8, 3 * span / 8]
          : kind === 'side' && f < 7 ? [cornerSign * 3 * span / 8] : [];
        for (const u of bays) {
          if (balconyUs.includes(u)) {
            // مركز البلكونة الأمامية لا يقترب من عمود الركن: حافة
            // العمود الداخلية عند span/2-.53، فالسقف span/2-2.33
            // يترك خلوص .10م (كان 366 بلكونة تخترق العمود حتى .35م).
            const bu = kind === 'front'
              ? Math.sign(u) * Math.min(Math.abs(u), span / 2 - 2.33) : u;
            balconies.push({ building: bi, face, faceKind: kind, u: bu, floor: f, y: f * 3.1,
              width: 3.4, depth: 1.35, ...at(bu) });
            push({ kind: 'door', floor: f, u: bu, y: f * 3.1 + 1.33, w: 1.15, h: 2.25,
              lit: lit(f, u), shutter: false });
          } else push({ kind: 'window', floor: f, u, y: f * 3.1 + 1.7, w: 1.3, h: 1.5,
            lit: lit(f, u), shutter: shut(f, u) });
        }
      }
    }
  });
  return { openings, balconies };
}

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
    // قطع الخدمات/المعالم محجوزة قبل المباني فلا تُزرع فوق مبنى في
    // أي بذرة (كانت الخدمتان تتجولان والجامع/المستشفى فوق مبنى في
    // ~99.6% من البذور). كل قطعة جديدة تستهلك سحبة فراغ واحدة كما
    // كانت تفعل في البذرة الافتراضية فخريطتها ثابتة حرفيًا.
    { x: -79, z: 41, kind: 'clinic' }, { x: 101, z: 41, kind: 'club' },
    { x: -41, z: 41, kind: 'mosque' }, { x: 79, z: -19, kind: 'hospital' },
  ];
  const isReserved = (x, z) => reserved.some(r => r.x === x && r.z === z);
  const isLegacyReserved = (x, z) => reserved.some(r => r.x === x && r.z === z &&
    (r.kind === 'gas' || r.kind === 'square' || r.kind === 'garden'));
  let shopCursor = Math.floor(rnd() * SHOPS.length);
  for (let bx = -CITY_SIZE / 2 + BLOCK / 2; bx < CITY_SIZE / 2; bx += BLOCK)
    for (let bz = -CITY_SIZE / 2 + BLOCK / 2; bz < CITY_SIZE / 2; bz += BLOCK)
      for (const [ox, oz] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
        const x = bx + ox, z = bz + oz;
        if (isLegacyReserved(x, z)) continue;
        const emptyRoll = rnd(); // سحبة واحدة لكل قطعة غير قديمة الحجز
        if (isReserved(x, z) || emptyRoll < .06) continue; // محجوزة/أرض فاضية
        const dist = districtAt(x, z);
        const floors = dist.minFloors + Math.floor(rnd() * (dist.maxFloors - dist.minFloors + 1));
        const w = 15 + rnd() * 5, d = 15 + rnd() * 5, h = floors * 3.1;
        const hasShop = rnd() < dist.shopChance;
        const shop = hasShop ? SHOPS[shopCursor++ % SHOPS.length] : null;
        const variant = shop ? SHOPS.indexOf(shop) : SHOPS.length + Math.floor(rnd() * PLAIN_VARIANTS);
        // واجهة المحل تواجه أقرب طريق رأسي/أفقي: نختار اتجاه أقرب حافة بلوك
        const face = Math.abs(ox) > Math.abs(oz) ? (ox > 0 ? 'E' : 'W') : (oz > 0 ? 'S' : 'N');
        const vis = districtAtWavy(x, z); // هوية مبنى بحدود متموّجة
        const b = { x, z, w, d, h, floors, variant, district: vis.id, tint: vis.tint, shop, face, ox, oz,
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
          w: 1.5, h: 2.45, frameW: 2.3, frameDepth: 0.40, stepDepth: 0.72, hasShop: !!shop };
        entrances.push(ent);
        colliders.push({ kind: 'entrance',
          minX: ent.x - (dirE[1] ? 1.0 : 0) + Math.min(0, dirE[0] * 0.72),
          maxX: ent.x + (dirE[1] ? 1.0 : 0) + Math.max(0, dirE[0] * 0.72),
          minZ: ent.z - (dirE[0] ? 1.0 : 0) + Math.min(0, dirE[1] * 0.72),
          maxZ: ent.z + (dirE[0] ? 1.0 : 0) + Math.max(0, dirE[1] * 0.72) });
        if (shop) {
          // يافطة بارزة فوق واجهة المحل (لا فوق باي المدخل): قاع ثابت 3.66م (سماح 14:15: كان 3.58 فكانت المظلة تخترق إطار اليافطة حتى 6.5سم؛ دلوقتي قاع الإطار 3.54 فوق أعلى مظلة 3.525 بخلوص 1.5سم)
          // فوق المظلة/البلكونة، سمك 0.26م، هوية سماح كما هي في أطلس يفط.
          const shopW = spanE - 3.4, shopOff = -1.2;
          signs.push({ building: buildings.length - 1, face, kind: shop.kind, name: shop.name,
            offset: shopOff, shopW, w: Math.min(shop.signH * 8, shopW * 0.85), h: shop.signH, // نسبة 8:1 = خلية الأطلس 1024x128 فلا تتمدد الحروف (سماح seq893، فحص 12 وكيل)
            y: 3.66 + shop.signH / 2, bottom: 3.66, thickness: 0.26,
            x: x + dirE[0] * (frontE + 0.11) + tanE[0] * shopOff,
            z: z + dirE[1] * (frontE + 0.11) + tanE[1] * shopOff });
        }
        if (shop) {
          // نقطة تفاعل على الرصيف أمام الواجهة، 0.6م قبل حافة الأسفلت:
          // gap الثابت 4.5 كان يضع 70/70 نقطة داخل الأسفلت (توغل حتى
          // 2.5م) لأن الرصيف الفعلي 2.0-4.5م فقط (تدقيق seq551).
          // الواجهة على BLOCK/2-11 من مركز الطريق، فالفجوة تُشتق منها.
          const gap = BLOCK / 2 - 11 - ROAD_W / 2 - .6 - frontE;
          const spot = { ...shop, building: buildings.length - 1, face };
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
  colliders.push({ minX: -2.1, maxX: 2.1, minZ: -2.1, maxZ: 2.1, kind: 'monument' }); // = نصف قطر القاعدة المرئية
  colliders.push({ minX: -44.5, maxX: -37.5, minZ: -44.5, maxZ: -37.5, kind: 'fountain' }); // = نصف قطر الحوض المرئي 3.5م
  const bridges = [
    { id: 'pedestrian', name: 'كوبري مشاة السوق', x: 0, z: -90, span: 26, height: 5.6, over: 'road' },
    { id: 'corniche-pier', name: 'جسر الكورنيش', x: -60, z: -196, length: 64, over: 'sea' },
    // كوبري ثانٍ بين منطقتين (السوق ↔ الراقي/المستشفى) فوق طريق
    // x=60 على محور الحارة البينية z=-30: سطحه 5.6م فوق الأسفلت
    // فمسار العربيات تحته كما هو، وسلالمه تنزل في الحارة لا الطريق.
    { id: 'hospital', name: 'كوبري المستشفى', x: 60, z: -30, span: 27, height: 5.6, over: 'road' },
  ];
  for (const sx of [-11.5, 11.5]) colliders.push({ minX: sx - .8, maxX: sx + .8, minZ: -91, maxZ: -89, kind: 'bridge-column' });
  for (const sx of [52.2, 67.8]) colliders.push({ minX: sx - .7, maxX: sx + .7, minZ: -30.7, maxZ: -29.3, kind: 'bridge-column' });
  // مصدّمات المعالم/الخدمات على قطعها الفاضية: قاعة الجامع ومئذنته
  // والمستشفى وأعمدة البوابات (على الأرصفة/الحارات، خلوص البوابة
  // 7.2م فوق الأسفلت فلا مساس بمسار أي عربية).
  colliders.push({ ...MOSQUE.rect, kind: 'mosque' });
  colliders.push({ minX: MOSQUE.minaret.x - 1.4, maxX: MOSQUE.minaret.x + 1.4,
    minZ: MOSQUE.minaret.z - 1.4, maxZ: MOSQUE.minaret.z + 1.4, kind: 'minaret' });
  colliders.push({ ...HOSPITAL.rect, kind: 'hospital' });
  for (const g of GATES) for (const side of [-1, 1]) {
    const px = g.axis === 'x' ? g.x + side * 8.6 : g.x;
    const pz = g.axis === 'x' ? g.z : g.z + side * 8.6;
    colliders.push({ minX: px - .8, maxX: px + .8, minZ: pz - .8, maxZ: pz + .8, kind: 'gate-pillar' });
  }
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
  const { openings, balconies } = planOpenings(buildings);
  // حارس أعمدة تمارا (حزمة r): ترحيل ما وقع في زيبرا/أسفلت رأسي لركن
  // رصيف صافٍ قبل ما الخطة توصل لأي مستهلك (رسم/مصدّمات بطل)، بلا rnd
  // فخريطة المدينة ثابتة، وقطعة البنزينة مستطيل تجنّب لهدف الترحيل.
  const guardedLamps = guardStreetLamps(lamps, roadCenters, [gas.rect]).lamps;
  // أعمدة الإنارة أجسام صلبة على الرصيف: مصدّم لكل عمود محروس (كانت
  // 64 عمودًا بلا مصدّم فيمر البطل/العربية من خلالها، تدقيق seq551).
  for (const l of guardedLamps) colliders.push({ minX: l.x - .15, maxX: l.x + .15,
    minZ: l.z - .15, maxZ: l.z + .15, kind: 'lamp' });

  // خدمات وجامع وبوابات أحياء وقناة وكوبري (جولة 12:45، رد seq874):
  // إضافات حتمية على قطع فاضية فعلًا بلا استهلاك rnd، فخريطة
  // المباني/المحلات/المرور ثابتة حرفيًا ولا شريحة زميل تُمس.
  // الخدمتان على قطعتيهما المحجوزتين مباشرة: موضع ثابت في كل بذرة
  // ووجه شرقي على شارع فعلي، بلا تجوال ولا زرع فوق مبنى.
  const SERVICE_DEFS = [
    { kind: 'clinic', name: 'الوحدة الصحية', pref: [-79, 41], face: 'E', w: 16, d: 13, h: 6.2,
      color: 0xe8f4f8, roof: 0x2e7d8c, signBg: '#ffffff', signFg: '#0a6e8c' },
    { kind: 'club', name: 'مركز شباب الحي', pref: [101, 41], face: 'E', w: 17, d: 13, h: 6.2,
      color: 0xd9e8c9, roof: 0x558b2f, signBg: '#2e5d1e', signFg: '#ffffff' },
  ];
  const services = [], landmarkSigns = [];
  SERVICE_DEFS.forEach((def, i) => {
    const slot = { x: def.pref[0], z: def.pref[1] };
    const svc = { ...def, x: slot.x, z: slot.z,
      rect: { minX: slot.x - def.w / 2, maxX: slot.x + def.w / 2,
        minZ: slot.z - def.d / 2, maxZ: slot.z + def.d / 2 } };
    delete svc.pref;
    services.push(svc);
    colliders.push({ ...svc.rect, kind: 'service' });
    const dir = FACE_DIR[svc.face];
    const front = (svc.face === 'S' || svc.face === 'N') ? svc.d / 2 : svc.w / 2;
    landmarkSigns.push({ building: -1, face: svc.face, kind: svc.kind, name: svc.name,
      atlasIdx: 16 + i, offset: 0, w: 9.5, h: 1.1, thickness: .3,
      y: svc.h + .85, bottom: svc.h + .3, // فوق خط السطح فلا تغطي شباكًا
      x: svc.x + dir[0] * (front + .18), z: svc.z + dir[1] * (front + .18) });
  });
  const gates = GATES; // بوابات الأحياء: تُصدَّر في الخطة فالفحص/المينيماب يريانها
  // ترعة الحي: قناة ماء بعرض 2م في حارة x=30 بين عمودي مبانٍ
  // (أضيق نصف فجوة مقاسة 1.05م فلا تلمس واجهة)، مقطوعة عند
  // الطرق العرضية (مصرف تحت الأسفلت) فمرور تمارا لا يُمس.
  const canal = { x: 30, width: 1.1, name: 'ترعة الحي', segments: [] };
  for (let i = 0; i + 1 < roadCenters.length; i++) {
    const z0 = roadCenters[i] + ROAD_W / 2 + 1, z1 = roadCenters[i + 1] - ROAD_W / 2 - 1;
    // قصّ المقطع حول قطعة البنزينة (x30..52,z30..52) فلا ماء في ساحتها
    const pieces = [[z0, z1]];
    if (canal.x > gas.rect.minX - 1 && canal.x < gas.rect.maxX)
      for (let i = pieces.length - 1; i >= 0; i--) {
        const [a, b] = pieces[i];
        if (b > gas.rect.minZ - 1 && a < gas.rect.maxZ + 1) {
          pieces.splice(i, 1);
          if (gas.rect.minZ - 1 - a > 4) pieces.push([a, gas.rect.minZ - 1]);
          if (b - gas.rect.maxZ - 1 > 4) pieces.push([gas.rect.maxZ + 1, b]);
        }
      }
    for (const [a, b] of pieces) if (b - a > 8) canal.segments.push({ z0: a, z1: b });
  }
  // كوبري الحي: سطح مشاة فوق الشارع الرئيسي والقناة معًا عند
  // z=-30 (حارة بين صفّي مبانٍ)، من رصيف الغرب x=-16 لشرق
  // القناة x=46، خلوص 5.9م فوق الأسفلت فالمرور يعدّي تحته.
  for (const seg of canal.segments) // مصدّم ماء بفجوة عند معبري z=30/90
    for (const [a, b] of [[seg.z0, 28.4], [31.6, 88.4], [91.6, seg.z1]])
      if (Math.min(b, seg.z1) - Math.max(a, seg.z0) > 1)
        colliders.push({ kind: 'canal', minX: canal.x - .55, maxX: canal.x + .55,
          minZ: Math.max(a, seg.z0), maxZ: Math.min(b, seg.z1) });
  // سطح أقصر شرقًا (ينتهي x=39) حتى يتسع سلم شرقي هادئ قبل أسفلت
  // x=60، وسلالم 18 درجة بقائمة .351م بدل 7 بقائمة .86م (ميل
  // 51°): غربي خطوة .9م حتى x=-32.2 وشرقي .75م حتى x=52.5.
  const bridgeDeck = { minX: -16, maxX: 39, minZ: -31.45, maxZ: -28.25,
    top: 6.5, bottom: 5.4 };
  const bridgeStairs = [];
  for (let i = 0; i < 18; i++) {
    const top = .18 + (i + 1) * (6.5 - .18) / 18;
    bridgeStairs.push({ side: 'west', minX: -32.2 + i * .9, maxX: -32.2 + (i + 1) * .9,
      minZ: -31.45, maxZ: -28.25, top, bottom: top - .32 });
    bridgeStairs.push({ side: 'east', minX: 52.5 - (i + 1) * .75, maxX: 52.5 - i * .75,
      minZ: -31.45, maxZ: -28.25, top, bottom: top - .32 });
  }
  bridges.push({ id: 'hay-bridge', name: 'كوبري الحي', x: 11.5, z: -29.85, span: 55,
    height: 6.2, over: 'main-street+canal', from: 'السوق', to: 'شرق الترعة',
    deck: bridgeDeck, stairs: bridgeStairs });
  for (const cx of [-13, 13, 24, 36]) for (const cz of [-31.0, -28.7])
    colliders.push({ minX: cx - .55, maxX: cx + .55, minZ: cz - .55, maxZ: cz + .55,
      kind: 'bridge-column' });
  for (const tx of [-13, 43]) for (const cz of [-30.9, -28.8]) // أرجل برجي البوابة
    colliders.push({ minX: tx - .55, maxX: tx + .55, minZ: cz - .55, maxZ: cz + .55,
      kind: 'bridge-tower' });
  for (const [ax0, ax1] of [[22.0, 23.4], [36.6, 38.0]]) // طرفا قوس القناة
    colliders.push({ minX: ax0, maxX: ax1, minZ: -31.45, maxZ: -28.25, kind: 'bridge-arch' });
  // مصدّم لكل درجة بقمتها وقاعها: المضيف الذي يعامل top كأرضية
  // داعمة يصعد، ومن يعاملها كتلة يبقى محجوبًا في الحارة كما كان.
  // لا مصدّم سطح في colliders عمدًا: بلا عقد bottom عند المضيف
  // سيغلق الشارع الرئيسي تحت الكوبري؛ السطح في bridge.deck و
  // groundHeightAt تحت للمضيف يفعّله للبطل وحده.
  for (const st of bridgeStairs)
    colliders.push({ minX: st.minX, maxX: st.maxX, minZ: st.minZ, maxZ: st.maxZ,
      kind: 'bridge-step', top: st.top, bottom: st.bottom });
  for (const face of ['S', 'N']) landmarkSigns.push({ building: -1, face,
    kind: 'bridge', name: 'كوبري الحي', atlasIdx: 22, offset: 0, w: 9, h: 1.05,
    thickness: .3, y: 7.05, bottom: 6.52, x: 0, z: -29.85 + (face === 'S' ? 1.85 : -1.85) });
  const pois = [
    ...services.map(sv => ({ id: sv.kind, kind: sv.kind, name: sv.name, x: sv.x, z: sv.z,
      rect: sv.rect, spot: { x: sv.rect.maxX + 1.2, z: sv.z, face: 'E' } })),
    { id: 'mosque', kind: 'mosque', name: MOSQUE.name, x: MOSQUE.x, z: MOSQUE.z,
      rect: MOSQUE.rect, spot: { x: MOSQUE.x, z: 51.5, face: 'S' } },
    { id: 'hospital', kind: 'hospital', name: HOSPITAL.name, x: HOSPITAL.x, z: HOSPITAL.z,
      rect: HOSPITAL.rect, spot: { x: 68.6, z: HOSPITAL.z, face: 'W' } },
    ...gates.map(g => ({ id: g.id, kind: 'gate', name: g.name, x: g.x, z: g.z,
      spot: g.axis === 'x' ? { x: g.x + 10.5, z: g.z, face: 'W' }
        : { x: g.x, z: g.z + 10.5, face: 'N' } })),
    ...squares.map(q => ({ id: q.id || q.name, kind: 'square', name: q.name, x: q.x, z: q.z,
      spot: q.id === 'main' ? { x: 9.5, z: 9.5, face: 'NW' }
        : { x: q.x, z: q.z, face: 'S' } })),
    { id: 'gas', kind: 'gas', name: 'بنزينة الحي', x: gas.x, z: gas.z, rect: gas.rect,
      spot: { x: gas.x, z: gas.z, face: 'S' } },
    { id: 'hay-bridge', kind: 'bridge', name: 'كوبري الحي', x: 11.5, z: -29.85,
      spot: { x: -33.5, z: -29.85, face: 'E' } },
  ];
  // مصدّمات العربيات المركونة (ci): بصمة الجسم 4.2x1.75م
  // داخل الباي فلا تسد حارة ولا مدخلًا.
  for (const car of planParkedCars(entrances)) {
    const hl = car.len / 2, hw = car.width / 2;
    colliders.push(car.axis === 'v'
      ? { minX: car.x - hw, maxX: car.x + hw, minZ: car.z - hl,
          maxZ: car.z + hl, kind: 'parked-car' }
      : { minX: car.x - hl, maxX: car.x + hl, minZ: car.z - hw,
          maxZ: car.z + hw, kind: 'parked-car' });
  }
  return { seed, roadCenters, buildings, shopSpots, colliders, gas, squares, bridges, bridgeStairs, palms, lamps: guardedLamps, reserved, entrances, signs, openings, balconies, services, gates, pois, canal, landmarkSigns, landmarks: planLandmarks() };

}

// ارتفاع أرضية كوبري الحي عند نقطة: قمة الدرجة أو السطح، أو null
// بره بصمته. عقد للمضيف: البطل يقف على top ويمشي تحت bottom،
// والعربيات لا تستعملها فلا يُغلق الشارع تحت الكوبري.
export function groundHeightAt(plan, x, z) {
  const bridge = (plan.bridges || []).find(b => b.id === 'hay-bridge');
  if (!bridge) return null;
  const inside = r => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
  if (bridge.deck && inside(bridge.deck)) return bridge.deck.top;
  const step = (plan.bridgeStairs || []).find(inside);
  return step ? step.top : null;
}

// بردورة الشارع الرئيسي (x=0): بلوكات حجر مدهونة أبيض/أسود
// بالتناوب على حافة كل بلاطة رصيف (46م بين تقاطعين)، بدل دهان
// مسطح على سطح البلاطة. البلوك 1.96م بفاصل مونة 4سم، عرضه
// 30سم من حافة الأسفلت (x=±7) وقمته .24م: 6سم فوق سطح الرصيف
// (.18م) و24سم فوق الأسفلت فتُقرأ حافة مرتفعة من العربية.
// بلوك الطرف عند كل تقاطع خرساني واطي (قمته .12م، منحدر عبور)
// بلا دهان. طور التناوب ينعكس كل مقطع فيستمر عبر فجوة التقاطع
// والجهتان بنفس اللون عند نفس z كالبردورة الحقيقية. نقية بلا
// rnd فخريطة المدينة ثابتة، وبلا مصدّمات (شفّة 6سم تُخطى).
export function planMainStreetCurbs() {
  return planAllStreetCurbs().filter(b => b.axis === 'v' && b.center === 0);
}

// بردورة كل الشوارع (حزمة ba): نفس بلوك الرئيسي ممتدًا لكل محور
// رأسي وأفقي، فتُقرأ حواف الأسفلت مرتفعة أبيض/أسود في المدينة
// كلها لا شارعًا واحدًا. المحاور عند مضاعفات BLOCK، والمقاطع
// 46م بين تقاطعين فلا بلوك داخل صندوق تقاطع ولا على زبرا
// (الزبرا داخل |إزاحة|<=6.3 والبردورة عند 7.0..7.3 من المحور)،
// وبلوكا الطرف منحدرا عبور واطيان عند كل ركن. طور التناوب
// ينعكس كل مقطع ويختلف بطور المحور فلا تتطابق الشوارع المتجاورة.
// الشارعان الرئيسيان (x=0 وz=60) أصفر/أسود ممنوع الوقوف
// وباقي الشوارع أبيض/أسود فتتميز مرتبة الشارع من البردورة
// نفسها (bq). نقية بلا rnd وبلا مصدّمات.
export function planAllStreetCurbs() {
  const blocks = [], half = (BLOCK - ROAD_W) / 2; // 23م: نصف بلاطة
  const centers = [];
  // محاور الحافة ±180 بلا بردورة: بره المدينة وتفتح خلايا chunk جديدة
  for (let c = -CITY_SIZE / 2 + BLOCK; c < CITY_SIZE / 2; c += BLOCK) centers.push(c);
  for (const axis of ['v', 'h'])
    centers.forEach((center, ci) => {
      for (const side of [-1, 1]) {
        let run = 0;
        for (let bc = -CITY_SIZE / 2 + BLOCK / 2; bc < CITY_SIZE / 2; bc += BLOCK, run++)
          for (let i = 0; i < half; i++) { // 23 بلوكًا × 2م = 46م
            const t = bc - half + 1 + i * 2, ramp = i === 0 || i === half - 1;
            const off = center + side * (ROAD_W / 2 + .15);
            blocks.push({ x: axis === 'v' ? off : t, z: axis === 'v' ? t : off,
              axis, center, side, len: 1.96, width: .3,
              top: ramp ? .12 : .24, kind: ramp ? 'ramp' : 'paint',
              paint: ramp ? null : (i + run + ci) % 2 ? ((axis === 'v' && center === 0) || (axis === 'h' && center === 60) ? 'yellow' : 'white') : 'black' });
          }
      }
    });
  return blocks;
}

// بردورة الكورنيش (ds): الجهة الجنوبية (جهة المباني، z=-172.85)
// من طريق الكورنيش z=-180 كانت بلا بردورة أصلًا لأن محاور الحافة
// ±180 مستبعدة من planAllStreetCurbs. نفس بلوك الرئيسي حرفيًا:
// 1.96م بفاصل مونة 4سم، عرض 30سم، قمة .24م (6سم فوق بلاطة
// الرصيف .18 و24سم فوق الأسفلت)، أصفر/أسود ممنوع الوقوف كرئيسي
// x=0/z=60 فالكورنيش شريان رئيسي، وبلوكا طرف كل مقطع منحدرا
// عبور بلا هندسة عند فم كل تقاطع رأسي (x=-180..180) فلا بلوك
// في صندوق تقاطع ولا على زبرا. 6 مقاطع x23 = 138 بلوكًا، منها
// 126 مدهونة x4 مثلثات = +504 مثلثات chunk في خلايا الفتحات
// القائمة نفسها (cz=0 بعد قصّ الشبكة) فصفر draw calls جديدة.
// الجهة البحرية بقت في planCornicheSeaCurbs تحت (dt).
// التمويل تحت عند لافتات أسماء الشوارع/العواكس (ds).
export function planCornicheCurbs() {
  const blocks = [], half = (BLOCK - ROAD_W) / 2; // 23م
  let run = 0;
  for (let bc = -CITY_SIZE / 2 + BLOCK / 2; bc < CITY_SIZE / 2; bc += BLOCK, run++)
    for (let i = 0; i < half; i++) {
      const t = bc - half + 1 + i * 2, ramp = i === 0 || i === half - 1;
      blocks.push({ x: t, z: -CITY_SIZE / 2 + ROAD_W / 2 + .15,
        axis: 'h', center: -CITY_SIZE / 2, side: 1, len: 1.96, width: .3,
        endCap: i === 1 ? -1 : i === half - 2 ? 1 : 0, // du: غطاء نهاية عند فم التقاطع
        top: ramp ? .12 : .24, kind: ramp ? 'ramp' : 'paint',
        paint: ramp ? null : (i + run) % 2 ? 'yellow' : 'black' });
    }
  return blocks;
}

// بردورة الكورنيش البحرية (dt): مرآة الجنوبية (ds) على حافة
// بلاطة الممشى (سطحها .50م، z=-205..-187) نحو الأسفلت
// z=-187..-173: مركز z=-187.14 (du +1cm, front -186.99 no z-fight) فيمتد البلوك -187.29..-186.99،
// قمته .56م (6سم فوق البلاطة) ووجهه الأمامي عند z=-187 نحو
// الجنوب (+z) مدهونًا بكامل ارتفاعه كوجه الجنوبية، أصفر/أسود
// بنفس طور الجنوبية عند نفس x فتتطابق الجهتان عبر الطريق.
// نفس 6 مقاطع: 126 مدهونة x4 = +504 مثلثات في openingQuads
// (خلايا cz=0 القائمة بعد القص، صفر draw calls) +12 منحدرًا
// بلا هندسة (قمته .12 مدفونة في بلاطة .50) عند أفواه التقاطعات.
// التمويل: جانبا عتب المدخل المكرران مستويًا مع قائمتيه -524
// (frontUnder تحت) فصافي chunkTris ينقص ولا رفع للسقف.
export function planCornicheSeaCurbs() {
  const blocks = [], half = (BLOCK - ROAD_W) / 2; // 23م
  let run = 0;
  for (let bc = -CITY_SIZE / 2 + BLOCK / 2; bc < CITY_SIZE / 2; bc += BLOCK, run++)
    for (let i = 0; i < half; i++) {
      const t = bc - half + 1 + i * 2, ramp = i === 0 || i === half - 1;
      blocks.push({ x: t, z: -CITY_SIZE / 2 - ROAD_W / 2 - .14,
        axis: 'h', center: -CITY_SIZE / 2, side: -1, len: 1.96, width: .3,
        endCap: i === 1 ? -1 : i === half - 2 ? 1 : 0, // du: غطاء نهاية عند فم التقاطع
        top: ramp ? .12 : .56, kind: ramp ? 'ramp' : 'paint',
        paint: ramp ? null : (i + run) % 2 ? 'yellow' : 'black' });
    }
  return blocks;
}

// بولاردات أفواه تقاطعات الكورنيش (du/dw): زوج عند فم كل
// شارع رأسي (x=-180..180 كل 60م) على خط z=-188.6 داخل
// الممشى بـ1.46م من وجه البردورة البحرية، بإزاحتين
// -4.5/+4.5م فقط: البولارد الأوسط (إزاحة 0) كان واقفًا في
// قلب ممر عبور المشاة/الزيبرا عند كل فم فحُذف (dw، ملاحظة
// الحاجة توحة seq1920)، فصار الممر الأوسط خاليًا بعرض
// 8.82م بين وجهي الزوج. وفم الرصيف/الجسر x=-60 بلا
// بولاردات أصلًا (dw) كي لا تسد مدخله. يبقى 12 بولاردًا
// عند 6 أفواه تمنع صعود العربيات للممشى كما في كورنيش
// مصر الحقيقي. كل بولارد صندوق trim أسود .18x.85م فوق
// بلاطة .50 (قمته 1.35م) + شريط أبيض عاكس .20x.18م عند
// y1.06..1.24 + ظل تماس مسطح .44x.44م (dw، تحت):
// 12 بولاردًا x20 مثلثًا = 240 + 12 ظلًا x2 = 24، فالصافي
// مقابل du ‏(420) = -156 ولا رفع لسقف 121000.
// التمويل: جانبا عتب المحل المكرران مستويًا مع عموديه
// (frontUnder تحت، -4x70 محلًا = -280) + هامش dt ‏442،
// فالصافي مع أغطية نهايات البردورة (+48) = +188 ولا رفع
// لسقف 121000. بلا مصدّمات: منطقة الممشى محجوبة أصلًا
// بمصدّم الكورنيش (z<=-188) فلا تصلها عربية اللاعب.
export function planCornicheBollards() {
  const bollards = [];
  for (let mx = -180; mx <= 180; mx += 60) {
    if (mx === -60) continue; // dw: فم الرصيف/الجسر خالٍ تمامًا
    for (const off of [-4.5, 4.5]) // dw: لا أوسط في ممر العبور
      bollards.push({ x: mx + off, z: -188.6, mouth: mx,
        w: .18, h: .85, baseY: .5, bandY: 1.15, bandH: .18,
        shadowW: .44, shadowY: .508 });
  }
  return bollards;
}

// منحدرات أفواه تقاطعات الكورنيش (dx، ملاحظة الحاجة توحة
// seq1935: البلاطة عند الفم مسطحة بلا خطوط منحدر ولا درجة
// باينة): إسفين خرساني حقيقي عند كل فم شارع رأسي
// (x=-180..180 كل 60م، 7 أفواه منها فم الرصيف x=-60 بنفس
// العرض للاتساق) يجسر درجة بلاطة الممشى .50م عند وجهها
// z=-187 نزولًا لمستوى الأسفلت: طول 4.0م (z=-187..-183،
// ميل 12% تقريبًا 1:8) وعرض 7.8م متمركز في الفم فحافتاه
// عند ±3.9م داخل الممر الخالي 8.82م وبعيدتان .51م عن
// وجهي البولاردين (±4.41م) فلا تداخل. القمة مستوية مع
// سطح البلاطة .50 بلا شفة، والأنف عند y=.02 فوق الأسفلت.
// لكل منحدر 8 quads في openingQuads القائم (صفر draws):
// سطح مائل + خدّان مثلثيان + شريطا حافة صفراوان على
// الميل + 3 شرائط تحذير عرضية أصفر/أسود/أصفر مرفوعة
// 12مم على عمودي الميل فلا وميض = 16 مثلثًا x7 = +112
// مموّلة من هامش dw ‏762 فchunkTris 120238+112=120350
// بهامش 650 تحت سقف 121000 الثابت. dy (seq1945): رصف
// لمسي + خدّان مرتفعان 42 quad/منحدر = +588 مموّلة من
// هامش dx فchunkTris 120938 بهامش 62، صفر draws. بلا مصدّمات: الممشى
// محجوب أصلًا z<=-188 والمنحدر دهان/خرسانة عبور مشاة.
export function planCornicheMouthRamps() {
  const ramps = [];
  for (let mx = -180; mx <= 180; mx += 60)
    ramps.push({ mouth: mx, x0: mx - 3.9, x1: mx + 3.9, w: 7.8,
      zTop: -187, zToe: -183, run: 4, topY: .5, toeY: .02,
      stripes: 3, quads: 50, tris: 100,
      // dy (seq1945): رصف لمسي أصفر بعرض المنحدر كله
      // عند القمة على البلاطة وعند الأنف على الأسفلت،
      // شريط .40م بنقط مقببة مقطوعة 9x2، وخدّان مرتفعان
      tactile: { bandW: 7.8, depth: .4, cols: 9, rows: 2,
        dots: 18, topZ0: -187.45, topZ1: -187.05, topY: .512,
        toeZ0: -182.95, toeZ1: -182.55, toeY: .032 },
      cheek: { w: .25, h: .09 } });
  return ramps;
}

// مسار دراجات ممشى الكورنيش (dv): شريط أحمر مطفي عرضه
// 2.30م z=-190.10..-187.80 على بلاطة الممشى (سطحها .50)
// بين أعمدة إنارة الكورنيش z=-190.5 وبردورة البحر
// z=-187.29..-186.99، في 6 مقاطع طول كل منها 46م بين
// أفواه الشوارع الرأسية (فجوة 14م عند كل فم x=-180..180
// فلا يقطع المسارَ بولاردٌ z=-188.6 ولا فمُ الجسر x=-60).
// خطا حافة أبيضان + شرطات وسط + سهما اتجاه متعاكسان
// ورمز دراجة أبيض بكل مقطع + شرطات إرشاد عند الأفواه:
// 488 مثلثًا دهانًا مسطحًا في openingQuads القائم (صفر
// draws) مموّلة بحذف كشف بايات المحلات المدفون -840
// (تحت) فالصافي -352 ولا رفع لسقف 121000. بلا مصدّمات:
// الممشى محجوب أصلًا بمصدّم الكورنيش z<=-188.
export function planCornicheCycleLane() {
  const segs = [];
  for (let cx = -150; cx <= 150; cx += 60)
    segs.push({ cx, x0: cx - 23, x1: cx + 23,
      z0: -190.10, z1: -187.80, y: .515 });
  return segs;
}

// أسهم اتجاه ضخمة على الأسفلت (dr): البردورة مدهونة أصلًا
// أبيض/أسود وأصفر/أسود في كل المدينة (ba/bq)، فأكبر تفصيلة
// سطح طريق غائبة هي سهم الاتجاه. سهم أبيض 6م (ساق 3.6م
// بعرض .55م + رأس 2.4م بعرض 2.4م) في الحارة الداخلية اليمنى
// قبل كل تقاطع على الرئيسيين x=0 وz=60 (رأسه على 11م من
// مركز التقاطع فبره صندوقه والزبرا، وذيله 17م) + سهم دخول
// عند كل مدخل مدينة، فتُقرأ اتجاهات السير من العربية قبل
// التقاطع كما في شوارع مصر الحقيقية. 22 سهمًا، نقية بلا rnd
// وبلا مصدّمات (دهان مسطح y=.02 فوق الأسفلت).
export function planRoadArrows() {
  const arrows = [];
  for (const av of [{ axis: 'v', road: 0 }, { axis: 'h', road: 60 }]) {
    for (const c of [-120, -60, 0, 60, 120])
      for (const dir of [1, -1])
        arrows.push({ axis: av.axis, road: av.road, dir,
          tip: c - dir * 11, lane: (av.axis === 'v' ? -dir : dir) * 1.75, len: 6, headW: 2.4 }); // حارة يمين اتجاه السير
    if (av.axis === 'v') for (const dir of [1, -1]) // مدخلا الرئيسي الرأسي فقط (هامش مثلثات)
      arrows.push({ axis: av.axis, road: av.road, dir,
        tip: -dir * (CITY_SIZE / 2 - 14), lane: (av.axis === 'v' ? -dir : dir) * 1.75,
        len: 6, headW: 2.4 });
  }
  return arrows;
}

// عواكس طريق بارزة cat's eyes (bh): على خطوط حارات الشارع
// الرئيسي x=0 والعرضي z=60 كل 7.5م، بره صناديق التقاطعات
// والزبرا (|along-مركز|>=10م). خمسة خطوط بعرض الطريق 14م:
// حافة حمراء ±6.6، فاصل حارات أبيض ±3.5، وسط كهرماني 0 —
// ترتيب ألوان العواكس الحقيقي. كل عاكس صندوق trim معيني
// بارز 7سم فوق الأسفلت في bucket القائم (+0 draw calls)،
// بلا مصدّم (يُداس كالعاكس الحقيقي). لا مطبات في city.mjs
// فلا شيفرون مطبات في هذه الحزمة. نقية بلا rnd.
export function planRoadStuds() {
  const studs = [];
  const lines = [
    { off: -6.6, kind: 'edge', color: 0xd32f2f },
    { off: -3.5, kind: 'lane', color: 0xf5f5f0 },
    { off: 0, kind: 'center', color: 0xffb300 },
    { off: 3.5, kind: 'lane', color: 0xf5f5f0 },
    { off: 6.6, kind: 'edge', color: 0xd32f2f }];
  for (const av of [{ axis: 'v', road: 0 }, { axis: 'h', road: 60 }])
    for (let along = -172.5; along <= 172.5; along += 7.5) {
      let inJunction = false;
      for (let c = -180; c <= 180; c += BLOCK)
        if (Math.abs(along - c) < 10) inJunction = true;
      if (inJunction) continue;
      for (const ln of lines) {
        // 19:45 تمويل مدفون: عاكس داخل بصمة مطب (نفس
        // المحور والموضع ووحدته تتسع لبصمته القطرية
        // ±.184م وارتفاعه .07 = قاعدة المطب وقمته فوقه)
        // محبوس كليًا داخل حجم المطب فلا يصل لأي كاميرا:
        // 26 عاكسًا (8 رأسي ±3.5 + 18 أفقي -3.5/0/+3.5)
        // حذفها -260 مثلث chunk/Low بصفر تغيير مرئي.
        // عواكس الحافة ±6.6 بره مدى المطب 6.4 فتبقى.
        const buried = planSpeedBumps().some(bp =>
          bp.axis === av.axis && bp.along === along &&
          bp.modules.some(md => Math.abs(ln.off - md.off) +
            .184 <= md.width / 2));
        if (buried) continue;
        studs.push({
          axis: av.axis, road: av.road, along, off: ln.off,
          kind: ln.kind, color: ln.color, size: .26, height: .07,
          x: av.axis === 'v' ? av.road + ln.off : along,
          z: av.axis === 'v' ? along : av.road + ln.off });
      }
    }
  return studs;
}

// مطبات صناعية (bi): الشارع الرئيسي x=0 والعرضي z=60 في
// منتصف البلوكات بعيدًا عن التقاطعات وفتحات اليوتيرن
// (z=-30/+90). كل مطب وحدات ~1م صفراء/سوداء بالتبادل
// (شيفرون المطب المصري) بارتفاع 14سم وعمق 1م بمقطع
// مدرّج درجتين، وفجوة عند الجزيرة الوسطى في الرئيسي
// وفجوة صرف 60سم عند الرصيفين. نقية بلا rnd.
export function planSpeedBumps() {
  const bumps = [];
  const spots = [
    ...[-150, -90, 30, 150].map(along => ({ axis: 'v', road: 0, along })),
    ...[-150, -90, -30, 30, 90, 150].map(along => ({ axis: 'h', road: 60, along }))];
  for (const sp of spots) {
    const spans = sp.axis === 'v' ? [[-6.4, -1.4], [1.4, 6.4]] : [[-6.4, 6.4]];
    const modules = [];
    for (const [a, b] of spans) {
      const n = Math.ceil((b - a) / 2), w = (b - a) / n;
      for (let i = 0; i < n; i++) modules.push({
        off: a + w * (i + .5), width: w,
        color: (modules.length % 2 === 0) ? 0xf7b500 : 0x1a1a1a });
    }
    bumps.push({ ...sp, depth: 1.0, height: .14, modules,
      x: sp.axis === 'v' ? sp.road : sp.along,
      z: sp.axis === 'v' ? sp.along : sp.road });
  }
  return bumps;
}

// لافتات تحذير المطب (bj): لافتتان لكل مطب (bi)، واحدة
// لكل اتجاه سير على الرصيف الأيمن قبل المطب بـ18م، مثلث
// تحذير مصري أصفر بحافة حمراء ورمز مطب أسود. سير يمين:
// الرئيسي اتجاه +z يمينه -x، والعرضي اتجاه +x يمينه +z.
// face = اتجاه وجه اللافتة نحو القادم. نقية بلا rnd.
export function planBumpSigns() {
  const signs = [];
  for (const bp of planSpeedBumps()) for (const dir of [1, -1]) {
    const along = bp.along - dir * 18, side = bp.axis === 'v' ? -dir : dir;
    signs.push({ axis: bp.axis, road: bp.road, bumpAlong: bp.along,
      dir, along, side, offset: 8.6, warnDist: 18,
      x: bp.axis === 'v' ? side * 8.6 : along,
      z: bp.axis === 'v' ? along : bp.road + side * 8.6,
      face: bp.axis === 'v' ? { x: 0, z: -dir } : { x: -dir, z: 0 } });
  }
  return signs;
}

// أغطية بالوعات وشبكات تصريف مطر (bk، إصلاح bl لمراجعة
// الحاجة توحة seq1184): الرئيسي x=0 والعرضي z=60، خارج
// صناديق التقاطعات/الزبرا (>=15م من أي محور متقاطع).
// الأغطية مستوية مع الأسفلت (ارتفاع .02م فقط، كانت .09
// فتُقرأ مطبًا صغيرًا في نص الحارة) بإطار مسطح مقروء.
// الشبكات متماثلة تمامًا في الجهتين: نفس المحطات ونفس
// |off|=6.35 وعرض .70 فتمتد 6.00..6.70 داخل مجرى
// الأسفلت، بعيدة .30م عن حافة الأسفلت/البردورة (7) فلا
// تركب البردورة ولا الرصيف في أي جهة. نقية بلا rnd.
export function planDrainage() {
  const manholes = [], grates = [];
  for (const av of [{ axis: 'v', road: 0 }, { axis: 'h', road: 60 }]) {
    const at = (along, off) => av.axis === 'v'
      ? { x: av.road + off, z: along } : { x: along, z: av.road + off };
    [-165, -135, -105, -75, -45, -15, 15, 45, 75, 105, 135, 165]
      .forEach((along, i) => {
        const off = (i % 2 === 0 ? -1.75 : 1.75) * (av.axis === 'v' ? 1 : -1);
        manholes.push({ axis: av.axis, road: av.road, along, off,
          shape: i % 2 === 0 ? 'round' : 'square',
          size: i % 2 === 0 ? 1.0 : .95, height: .02, ...at(along, off) });
      });
    for (const along of [-138.75, -78.75, -18.75, 41.25, 101.25, 161.25])
      for (const side of [-1, 1]) {
        const off = side * 6.35;
        grates.push({ axis: av.axis, road: av.road, along, off, side,
          len: 1.6, width: .7, height: .02, ...at(along, off) });
      }
  }
  return { manholes, grates };
}


// بايات ركن مرسومة (cb): شارع جانبي x=-60 بين تقاطعي z=0
// وz=60، 6 بايات متوازية/جهة (5.5م طول × 2.2م عرض، الحافة
// الخارجية عند |off|=4.8 والداخلية على البردورة 7.0) فتُقرأ
// صف ركن مصري منظم بدل أسفلت فاضي جنب البردورة البيضاء/
// السوداء. الشارعان الرئيسيان أصفر/أسود ممنوع الوقوف فلا
// بايات عليهما. z من 13.5 لـ46.5: بعيد عن الزبرا وصناديق
// التقاطعات (>=13.5م). نقية بلا rnd وبلا مصدّمات.
// cc: مقطع ثانٍ على نفس الشارع الجانبي شمال الرئيسي z=60
// (z 73.5..106.5، نفس خلوص 13.5م من محوري z=60 وz=120
// فبعيد عن الزبرا [7.3..10.7] وخط الوقوف 12.425). التمديد
// الأوسع لكل الشوارع الجانبية يحتاج تمويل مثلثات مدفونة
// مثبتًا: كل مقطع +32 مثلثًا والهامش كان 50 فقط، فمقطع
// واحد إضافي أكبر subset مثبت تحت سقف 121000 بلا رفعه
// (120950+32=120982، هامش 18). الصافي للسير 9.6م
// (14 - 2x2.2) = حارة 4.8م/اتجاه.
// cd: تمويل مدفون مثبت -180 مثلثًا (وجوه مواقف محبوسة،
// تحت) فامتدت البايات 4 مقاطع جانبية جديدة (+128 مثلثًا):
// صافي chunkTris 120982-180+128=120930، هامش 70 تحت
// سقف 121000 الثابت. كل مقطع خلوصه 13.5م من التقاطعات.
const PARKING_SEGMENTS = [
  { axis: 'v', road: -60, from: 13.5 },
  { axis: 'v', road: -60, from: 73.5 },
  { axis: 'v', road: -120, from: 13.5 },
  { axis: 'v', road: -60, from: -46.5 },
  // cf قصّ بنزينة: قطعة البنزينة x30..52/z30..52 ومدخلها
  // من x=60، فبايات الجهة الغربية z30..46.5 كانت تسد
  // واجهة المدخل؛ الجهة دي 3 بايات بس (z13.5..30) وtrim
  // بيحدد عدد بايات جهة بعينها في الخطة والرسم معًا.
  { axis: 'v', road: 60, from: 13.5, trim: { '-1': 3 } },
  { axis: 'v', road: 120, from: 73.5 },
  // ce: تمويل مدفون مثبت -120 (ظهور شرائح صفراء لافتات
  // المطب داخل الحمراء، تحت) فامتدت البايات 5 مقاطع جديدة
  // (+160): صافي chunkTris 120930-120+160=120970، هامش 30
  // تحت سقف 121000 الثابت. 11 مقطعًا/132 بايًا على 4 شوارع.
  { axis: 'v', road: -120, from: 73.5 },
  { axis: 'v', road: -120, from: -46.5 },
  { axis: 'v', road: 120, from: 13.5 },
  { axis: 'v', road: 120, from: -46.5 },
  { axis: 'v', road: -60, from: 133.5 },
  // cf: هامش سماح r294 ‏354 مثلثًا (chunkTris 120646 تحت
  // سقف 121000 الثابت) موّل إكمال كل المقاطع الرأسية
  // الجانبية الـ20 (4 شوارع x 5 بلوكات): 9 مقاطع جديدة
  // +288 مثلثًا، وقصّ جهة البنزينة (تحت) -6، فالصافي
  // +282 وchunkTris 120928 بهامش 72. الشوارع العرضية
  // لسه بلا بايات (تحتاج تمويلًا مثبتًا جديدًا).
  { axis: 'v', road: -120, from: -106.5 },
  { axis: 'v', road: -120, from: 133.5 },
  { axis: 'v', road: -60, from: -106.5 },
  { axis: 'v', road: 60, from: -106.5 },
  { axis: 'v', road: 60, from: -46.5 },
  { axis: 'v', road: 60, from: 73.5 },
  { axis: 'v', road: 60, from: 133.5 },
  { axis: 'v', road: 120, from: -106.5 },
  { axis: 'v', road: 120, from: 133.5 },
  // cg: الشوارع العرضية الجانبية z=-120/-60/0 كاملة
  // (3x5=15 مقطعًا، +180 بايًا/+480 مثلثًا) بنفس النمط:
  // خلوص 13.5م من كل محور رأسي متقاطع فبعيد عن الزبرا/
  // خط الوقوف، وصافي سير 9.6م. z=60 عرضي رئيسي ممنوع
  // الوقوف فبلا بايات، وz=120 باقٍ لحزمة لاحقة. التمويل:
  // وجوه نهايات وحدات المطبات الداخلية المدفونة -416
  // (تحت) + هامش cf ‏72 = 488 >= 480، فchunkTris
  // 120928-416+480=120992 بهامش 8 تحت سقف 121000.
  // ch: إكمال z=120 (شارع الهرم) 5 مقاطع/+60 بايًا/+160
  // مثلثًا، مموّلة بحفر شبكات التصريف المسطحة -192 (تحت):
  // chunkTris 120992-192+160=120960 بهامش 40 تحت سقف
  // 121000 الثابت بلا رفعه. بكده كل الشوارع الجانبية
  // الرأسية والعرضية مغطاة، والرئيسيان x=0/z=60 بلا بايات.
  ...[-120, -60, 0, 120].flatMap(road =>
    [-106.5, -46.5, 13.5, 73.5, 133.5].map(from =>
      ({ axis: 'h', road, from })))];
// عربيات مركونة (ci): دهان البايات وحده كان العيب المعلن
// (seq1461/1471)، ف32 عربية حقيقية في بايات planParkingBays
// موزعة بخطوة ثابتة على المدينة كلها (كل ~15 بايًا عربية)
// بألوان مصرية متنوعة حتمية بلا rnd. العربية 4.2x1.75م داخل
// الباي 5.5x2.2 (off +-5.9 فيمتد جسمها 5.03..6.78 داخل
// 4.8..7.0) فصافي السير 9.6م كما هو ولا سد مدخل/تقاطع:
// البايات نفسها بخلوص 13.5م وقص البنزينة. اتجاه المقدمة
// يتعاكس بين الجهتين كركن حقيقي. نقية، ومصدّماتها في
// planCity بنوع parked-car.
export const PARKED_CAR_COLORS = [0xf2f2f2, 0xb8bcc2, 0x1c1e22,
  0xb71c1c, 0x1565c0, 0xc9a86a, 0x2e7d32, 0xe8e0cc,
  0x6a1b9a, 0x00838f, 0xef6c00, 0x455a64];
// cu (عيب ct: محيط اللوحتين رمادي موحّد لا لون الجسم):
// صبغة رأس محيط لوحتي الوش/الضهر بلون الجسم. cv خففتها
// (.58+.42) لأنها لمست الفوانيس. cw (نقد توحة seq1628:
// كشافات الزرقا لسه رمادية مزرقة مش بيضا صافية، إشارة
// رفيعة، محيط رمادي على البيضا والسودا، إكصدام خط رفيع):
// الفوانيس انفصلت في شريط علوي غير مصبوغ تحت فالصبغة
// رجعت أقوى .30 + .70×لون الجسم والمحيط في الأطلس بقى
// شبه أبيض، فالبيضا محيطها أبيض والسودا داكن والزرقا
// زرقا، والفوانيس فوقها بألوانها الصافية بلا صبغة.
export const parkedPanelTint = bc => bc.map(c => .30 + .70 * c);
export function planParkedCars(entrances = []) {
  // cj: 32->40 عربية (+8x32=+256 مثلثًا) مموّلة بظهر
  // بضاعة المحلات المدفون (put noBack، -218 مقاسة) وظهر
  // رمز المطب العلوي المدفون (-40 ببطنه محفوظًا تحت):
  // الصافي +38 وchunkTris 120966 بهامش 34 تحت سقف
  // 121000 الثابت. مضاعفة 64 تحتاج +1024 والاحتياطي
  // النظيف المقاس لا يكفيها بلا رفع السقف. خطوة 11
  // بايًا/عربية حتمية بلا rnd. عربية إسقاط جسمها يتداخل
  // إطار مدخل عمارة على نفس الجهة (|along-e.x|<3.25)
  // أو قدام واجهة خدمة (7 بايات ثابتة) تتنقل لأقرب باي
  // آمن داخل نفس الصف؛ المداخل وسيط من نفس الخطة حتى
  // تتطابق المصدّمات والرسم وبنفس البذرة.
  const bays = planParkingBays(), cars = [], n = 40;
  const step = Math.floor(bays.length / n);
  const svc = new Set(['v|60|1|-27.25', 'v|60|1|-21.75',
    'v|60|1|-16.25', 'v|-60|-1|38.25', 'v|-60|-1|43.75',
    'v|120|-1|38.25', 'v|120|-1|43.75']);
  const unsafe = b => svc.has(`${b.axis}|${b.road}|${b.side}|${b.along}`) ||
    (b.axis === 'h' && entrances.some(e =>
      Math.sign(e.z - b.road) === b.side &&
      Math.abs(e.z - b.road) < 14 &&
      Math.abs(b.along - e.x) < 3.25));
  const used = new Set();
  for (let k = 0; k < n; k++) {
    let idx = k * step + 5;
    if (unsafe(bays[idx]) || used.has(idx)) {
      const b0 = bays[idx];
      let found = -1;
      for (let d = 1; d < 12 && found < 0; d++)
        for (const sgn of [1, -1]) {
          const j = bays.findIndex(b => b.axis === b0.axis &&
            b.road === b0.road && b.side === b0.side &&
            Math.abs(b.along - (b0.along + sgn * d * 5.5)) < .01);
          if (j >= 0 && !used.has(j) && !unsafe(bays[j])) { found = j; break; }
        }
      if (found < 0)
        for (let t = 1; t <= bays.length; t++) {
          const j = (idx + t) % bays.length;
          if (!used.has(j) && !unsafe(bays[j])) { found = j; break; }
        }
      idx = found;
    }
    used.add(idx);
    const b = bays[idx];
    cars.push({ ...b, len: 4.2, width: 1.75,
      color: PARKED_CAR_COLORS[(k * 5 + 2) % PARKED_CAR_COLORS.length],
      dir: b.side > 0 ? 1 : -1 });
  }
  return cars;
}
export function planParkingBays() {
  const bays = [];
  for (const seg of PARKING_SEGMENTS)
    for (const side of [-1, 1])
      for (let i = 0; i < (seg.trim?.[side] ?? 6); i++) {
        const along = seg.from + 5.5 * (i + .5), off = side * 5.9;
        bays.push({ axis: seg.axis, road: seg.road, side, along, off,
          len: 5.5, width: 2.2,
          x: seg.axis === 'v' ? seg.road + off : along,
          z: seg.axis === 'v' ? along : seg.road + off });
      }
  return bays;
}

// لافتات أسماء شوارع (bm+bn+bo): لوحات مينا زرقاء مصرية
// باسم الشارع بالعربي عند التقاطعات الـ25 ذات الإشارات
// (محاور -120..120 خطوة 60). عمودان/تقاطع على ركنين
// متقابلين قطريًا (bo: كان ركنًا واحدًا): الشمالي الشرقي
// ماشيًا على أحد الشارعين بالتناوب (+11.2,+8.5) أو
// (+8.5,+11.2) من المركز، والجنوبي الغربي بنفي الإزاحتين
// وعكس اللامركزية، إلا تقاطع (60,60) فجنوبيه الغربي قطعة
// البنزينة (30..52) فالعمود في شريط الرصيف (-7.6,-11.2)
// ولوحته الأفقية لا مركزية +.7 بره حد القطعة. قياس bo على
// الـ50 كلهم (seed 20261230): صفر نقاط لوحة داخل مبانٍ/
// جامع/مستشفى/بنزينة/خدمات، صفر عمود في مدخل/مصدّم،
// أقرب مدخل 1.01م، خلوص مظلة شجرة +0.41م على الأقل.
// (bn: كان +8.9,+8.9 على بعد
// 0.92م من شجرة الركن +8.25,+8.25 في 12/25 تقاطعًا
// ومظلتها تزحم اللوحات؛ دلوقتي العمود 2.96م من الجذع
// وأقرب نقطة لوحة بره المظلة بـ0.43م على الأقل، وبره
// كل واجهات المباني والمصدّمات بقياس seed 20261230).
// اللوحة العمودية على اتجاه المشي لا مركزية (dx/dz
// -0.55 نحو التقاطع) فمداها 7.10..8.80 لا يدخل واجهة
// (أقرب واجهة 9.0) ولا ينزل فوق منحدر الركن 7..7.3
// إلا بطرفها على ارتفاع 2.46م، والزبرا |إزاحة|<=6.3
// بعيدة. لوحتان متعامدتان 1.7x.32م على
// ارتفاع مركز 2.62م: لوحة الشارع الرأسي موازية له
// (تُقرأ من العرضي) ولوحة العرضي موازية له، وكل لوحة
// بوجهي قراءة متقابلين فلا مرآة عربي. 10 أسماء حقيقية
// (5 رأسية + 5 أفقية) في شريط أطلس جديد. نقية بلا rnd.
export const STREET_NAMES = {
  v: { '-120': 'شارع شبرا', '-60': 'شارع الجمهورية',
    '0': 'شارع التحرير', '60': 'شارع رمسيس',
    '120': 'شارع صلاح سالم' },
  h: { '-120': 'شارع المعادي', '-60': 'شارع القصر العيني',
    '0': 'شارع قصر النيل', '60': 'شارع الجامعة',
    '120': 'شارع الهرم' } };
export function planStreetNameSigns() {
  const axes = [-120, -60, 0, 60, 120], signs = [];
  axes.forEach((cx, vi) => axes.forEach((cz, hi) => {
    const swap = (vi + hi) % 2 === 1; // تناوب جهة المشي
    // br: الأركان الأربعة كلها (100 عمود) بنفس إزاحات
    // bo المقاسة منعكسة على NW/SE؛ تدقيق seed 20261230:
    // صفر عمود/لوحة جديدة في مدخل/مصدّم/واجهة/مظلة شجرة.
    for (const [sx, sz, corner] of [[1, 1, 'NE'], [-1, -1, 'SW'],
        [-1, 1, 'NW'], [1, -1, 'SE']]) {
      const gasCorner = corner === 'SW' && cx === 60 && cz === 60;
      // bx: ركن NE عند (-120,0) كان عموده (-108.8,8.5) وقاعدة
      // بصمته .52×.52 (x -109.06..-108.54، z 8.24..8.76) داخلة
      // في درجة مدخل العمارة الشمالية (x -110.34..-108.34،
      // z 8.64..9.36) بتداخل .12م في z على عرض القاعدة كله
      // (تدقيق bw؛ الاختبار كان يفحص نقطة العمود بس). الإزاحة
      // شرقًا على الرصيف نفسه لـ x=-107.9 (إزاحة 12.1 بدل 11.2)
      // تسيب خلوصًا صافيًا .18م من الدرجة و.60م من الواجهة،
      // وcornerOff ثابت 8.5 فلا تقترب من زبرا/منحدر/بردورة،
      // وبعدها عن شجرة الركن 3.86م. baseHalf نصف بصمة القاعدة
      // في البيانات حتى يفحص الاختبار البصمة لا النقطة.
      // by: تدقيق المصدّمات المبنية (874 = 404 plan + 470
      // أثناء buildCity: قوائم بوابات/صناديق/أحواض/نخل...)
      // لقى 4 قواعد داخلة مصدّمات بناء، منها يافطة bx نفسها
      // بعد إزاحتها (قائم بوابة .127×.250م). الإزاحات على
      // الرصيف نفسه وcornerOff ثابت 8.5: (-120,0) NE شرقًا
      // 12.9 (خلوص .127 من القائم و.98 من الدرجة)، (-60,60)
      // NW غربًا -13.15 (كانت محصورة بين صندوق وقائم بفجوة
      // .06 بس)، (-60,120) NE شرقًا 8.9 بعيدًا عن جذع نخلة،
      // (0,0) NW غربًا -12.25 بعيدًا عن قصيص. أقرب خلوص بعد
      // الإصلاح >=.105م واختبار البصمة بقى يفحص المبني كله.
      // bz: تدقيق خلوص الـ100 قاعدة ضد المصدّمات المبنية
      // كلها (874) لقى 14 يافطة خلوصها <.25م (أضيقها .024م
      // من درجة مدخل عند (-120,-120) NE و13-14سم عند أركان
      // by). الإزاحات على الرصيف نفسه على محور المشي فقط
      // وcornerOff ثابت 8.5 فلا اقتراب من زبرا/منحدر/بردورة
      // ولا من شجرة الركن (>=2.9م محفوظة): كل الـ14 بقى
      // خلوصها >=.317م وأضيق خلوص في المدينة كلها .26م.
      // القيم أزواج [xOff,zOff] لأن إزاحات bz على المحورين.
      const clearOff = { '-120,-120,NE': [14.75, 8.5],
        '-120,0,NE': [13.15, 8.5], '-120,60,SE': [8.5, -12.95],
        '-60,-120,SE': [8.5, -12.95], '-60,60,NW': [-13.4, 8.5],
        '-60,60,SE': [11.4, -8.5], '-60,120,NE': [9.15, 11.2],
        '0,-120,SE': [13.8, -8.5], '0,-60,NE': [8.5, 12.95],
        '0,0,NW': [-13.4, 8.5], '0,60,SE': [8.5, -12.95],
        '60,-120,SE': [8.5, -12.95], '60,120,NE': [8.5, 12.95],
        '120,-60,NE': [8.5, 12.95] }[cx + ',' + cz + ',' + corner];
      // ca: ركن البنزينة SW شريطه الصافي .70م بس (حد القطعة
      // x=52 لوجه البردورة 52.7) فالقاعدة .52 مستحيل تسيب
      // .25م خلوص (أقصاها .18، تدقيق bz) وكانت .04م من
      // البردورة. الحل على نفس الرصيف: قاعدة خرسانية نحيفة
      // .18×.52م على محور الشريط (baseHalfX/Z في البيانات)
      // والعمود مزاح 5سم غربًا لمركز الشريط x=52.35، فالخلوص
      // .26م من البردورة و.26م من حد القطعة معًا، بلا أي
      // صندوق/مثلث/نداء رسم جديد.
      signs.push({ cx, cz, corner,
        baseHalfX: gasCorner ? .09 : .26, baseHalfZ: .26,
        x: cx + (gasCorner ? -7.65 : clearOff ? clearOff[0] : sx * (swap ? 8.5 : 11.2)),
        z: cz + (gasCorner ? -11.2 : clearOff ? clearOff[1] : sz * (swap ? 11.2 : 8.5)),
        cornerOff: gasCorner ? 7.65 : 8.5,
        plateW: 2.1, plateH: .5, plateY: 2.7, // bu: لوحة أطول .5 بدل .4
        poleH: 2.97, color: 0x1450b4, // bw: قمة العمود بمستوى قمة إطار اللوحة 2.97 بلا بروز (نقد توحة seq1325)
        plates: [
          { axis: 'v', road: cx, name: STREET_NAMES.v[cx],
            nameIdx: vi, faces: ['E', 'W'],
            dx: 0, dz: gasCorner || swap ? 0 : -.55 * sz },
          { axis: 'h', road: cz, name: STREET_NAMES.h[cz],
            nameIdx: 5 + hi, faces: ['S', 'N'],
            dx: gasCorner ? .7 : swap ? -.55 * sx : 0, dz: 0 }] });
    }
  }));
  return signs;
}

// مواقف ميكروباص مظللة (bb+bc): 30 موقفًا — الرئيسي x=0
// (12)، العرضي z=60 (12)، ورصيف الكورنيش الجنوبي z=-170.4
// (6، جهة المدينة فقط فلا تحجب النيل/البلاطة). كلها منتصفات
// بلوك على الرصيف ببعد 9.6م من محور الطريق وعمق 1.6م
// (8.8..10.4) فلا تلمس الأسفلت (7) ولا صف النخل (8.2) ولا
// الزبرا (30م عن التقاطع)، وطول 6م. سقف ومقعد وظهر زجاجي
// وجانبان ولوحة إعلان بلون مختلف ويافطة زرقاء، فتُقرأ محطة
// ركوب مصرية من العربية لا رصيفًا فاضيًا. نقية بلا rnd.
export function planBusStops() {
  const stops = [], adColors = [0xc1272d, 0x1565c0, 0x2e7d6b,
    0xf2c14e, 0x8e44ad, 0xe67e22];
  // ركاب منتظرون + لوحة اسم محطة (bd): تنويع حتمي من رقم
  // الموقف وحده بلا rnd. 2-3 ركاب/موقف: واقف عند حافة الرصيف
  // (v=-.45) يواجه الطريق، جالس على المقعد (v=.35)، وثالث
  // بحقيبة عند نصف المواقف. كلهم داخل بصمة المظلة
  // (|u|<=2.4, -.55<=v<=.5) فلا أسفلت ولا زبرا.
  const shirts = [0xc1272d, 0x1565c0, 0xf2c14e, 0x2e7d6b,
    0xe67e22, 0x8e44ad, 0xecf0f1, 0x16a085];
  const pants = [0x2c3e50, 0x5d4037, 0x37474f, 0x1a237e, 0x4e342e];
  const skins = [0x8d5524, 0xa9714b, 0xc68642, 0xe0ac69, 0x6b4423];
  // أسماء محطات عربية حقيقية (be): 30 اسمًا مصريًا واقعيًا،
  // واحد لكل موقف في البيانات (اللوحة ثلاثية الأبعاد أكبر
  // ومؤطرة بشريط الخط؛ نص عربي مرسوم يحتاج توسيع أطلس اليفط
  // الممتلئ وتحويل UV كل اليفط، فلم يُدّعَ هنا).
  const stationNames = ['حدائق حلوان','المعصرة','طرة البلد',
    'كورنيش المعادي','دار السلام','الملك الصالح','المنيل',
    'القصر العيني','التحرير','عبد المنعم رياض','ماسبيرو',
    'وكالة البلح','روض الفرج','الخلفاوي','المظلات',
    'كلية الزراعة','شبرا الخيمة','المؤسسة','المنيب',
    'ساقية مكي','محطة الجيزة','جامعة القاهرة','بين السرايات',
    'الدقي','العجوزة','ميت عقبة','الكيت كات','إمبابة',
    'الوراق','جزيرة محمد'];
  const hairs = [0x1a120b, 0x2b1d12, 0x3d2b1a, 0x111111, 0x5a4632];
  const routeOf = (axis, road) => axis === 'v' ? 'main'
    : road === -180 ? 'corniche' : 'cross';
  const boardColors = { main: 0xc1272d, cross: 0x1565c0,
    corniche: 0x2e7d6b };
  // أرقام خطوط مصرية معقولة لكل مسار (bg): رئيسي 14 حلوان/شبرا،
  // عرضي 27 الجيزة/مدينة نصر، كورنيش 8 للمعادي؛ الاتجاه من جهة
  // الموقف (side) فيُقرأ رقم+سهم+وجهة داخل خلية الأطلس.
  const routeNos = { main: '14', cross: '27', corniche: '8' };
  const routeDestOf = (route, side) => route === 'main'
    ? (side > 0 ? 'إلى شبرا الخيمة' : 'إلى حلوان')
    : route === 'cross' ? (side > 0 ? 'إلى مدينة نصر' : 'إلى الجيزة')
    : 'إلى المعادي';
  let i = 0;
  const add = (axis, road, along, side) => {
    const idx = i++, route = routeOf(axis, road);
    const x = axis === 'v' ? road + side * 9.6 : along;
    const z = axis === 'v' ? along : road + side * 9.6;
    const mk = (k, pose, u, v) => ({
      pose, u, v, bag: pose === 'bag',
      height: 1.58 + ((idx * 7 + k * 3) % 5) * .06,
      shirt: shirts[(idx * 3 + k) % shirts.length],
      pants: pants[(idx + k * 2) % pants.length],
      skin: skins[(idx * 2 + k) % skins.length],
      hair: hairs[(idx + k * 2) % hairs.length],
      x: axis === 'v' ? x + side * v : x + u,
      z: axis === 'v' ? z + u : z + side * v });
    const passengers = [
      mk(0, 'stand', -1.7 + (idx % 3) * .5, -.45),
      mk(1, 'sit', .4 - (idx % 2) * .9, .35)];
    if (idx % 2 === 0) passengers.push(mk(2, 'bag', 1.9, -.3));
    stops.push({
      axis, road, side, len: 6, depth: 1.6, roofY: 2.62, x, z,
      route, boardColor: boardColors[route],
      routeNo: routeNos[route], routeDest: routeDestOf(route, side),
      stationName: stationNames[idx],
      nameBoard: { u: 0, v: -.92, w: 3.4, h: .42, color: boardColors[route] },
      // dj: طرف الاقتراب وناظم وجه علمه وسهم لوحة الاسم في
      // الخطة نفسها ويستهلكها البناء/الأطلس فعلًا، فتثبّتها
      // الاختبارات لكل محور/جهة (كانت إشارة approachU وناظم
      // العلم بلا أي pin فقلبهما يمر صامتًا). يمين خلية
      // الأطلس يقع دائمًا عند طرف الاقتراب بعد دوران وجه
      // القراءة، فالسهم الصحيح مع اتجاه السير هو \u2190 في
      // المواقف الثلاثين كلها (كان من side وحده فمعكوس في
      // 12/30 عند side<0).
      approachU: (axis === 'v' ? side : -side) * 4.15, // do seq1811: بعيد عن ركن سقف المظلة (حافة داخلية 3.35 مقابل سقف 3.20 = فجوة 150مم، كانت راكبة 300مم)
      flagNormal: axis === 'v' ? [0, 0, side] : [-side, 0, 0],
      nameBoardArrow: '\u2190',
      passengers, adColor: adColors[idx % adColors.length] });
  };
  for (const z of [-150, -90, -30, 30, 90, 150])
    for (const side of [-1, 1]) add('v', 0, z, side);
  for (const x of [-150, -90, -30, 30, 90, 150])
    for (const side of [-1, 1]) add('h', 60, x, side);
  for (const x of [-150, -90, -30, 30, 90, 150]) add('h', -180, x, 1);
  return stops;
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
  // محل/مبنى على الأسفلت: شرائط الطرق حول roadCenters بعرض ROAD_W
  // (كان الفحص أعمى عنها فمرّت 70/70 نقطة محل على الأسفلت بصمت).
  for (const s of plan.shopSpots) for (const c of plan.roadCenters) {
    if (Math.abs(s.x - c) < ROAD_W / 2 || Math.abs(s.z - c) < ROAD_W / 2)
      violations.push(`shop ${s.name} on asphalt`);
  }
  solids.forEach((r, i) => { for (const c of plan.roadCenters) {
    if ((r.minX < c + ROAD_W / 2 && r.maxX > c - ROAD_W / 2) ||
        (r.minZ < c + ROAD_W / 2 && r.maxZ > c - ROAD_W / 2))
      violations.push(`building ${i} on road`);
  } });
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
    // حارس هندسي يافطة×فتحة (توحة seq989: شباك قاطع يافطة): AABB
    // ثلاثي بإطار اليافطة (قاع-.12 لقمة+.12، وجه +.28) وإطار الفتحة
    // وبروز عتبتها +.30، على أي وجه — لا اكتفاء بشرط faceKind.
    // القياس الحالي صفر تقاطع (70 يافطة × 12245 فتحة)؛ الحارس يمنع
    // رجوعه لو ظهرت يافطة على وجه لا تعتبره المدينة أماميًا.
    const sd = FACE_DIR[sg.face], st = [sd[1], -sd[0]];
    const sHx = Math.abs(sd[0]) * (sg.thickness / 2 + .02) + Math.abs(st[0]) * (sg.w / 2 + .12);
    const sHz = Math.abs(sd[1]) * (sg.thickness / 2 + .02) + Math.abs(st[1]) * (sg.w / 2 + .12);
    for (const o of plan.openings || []) {
      if (o.building !== sg.building) continue;
      if (o.y + o.h / 2 + .12 <= sg.bottom - .12 ||
          o.y - o.h / 2 - .12 >= sg.bottom + sg.h + .12) continue;
      const od = FACE_DIR[o.face], ot = [od[1], -od[0]];
      const oCx = o.x + od[0] * .14, oCz = o.z + od[1] * .14; // بروز -.02..+.30
      const oHx = Math.abs(od[0]) * .16 + Math.abs(ot[0]) * (o.w / 2 + .12);
      const oHz = Math.abs(od[1]) * .16 + Math.abs(ot[1]) * (o.w / 2 + .12);
      if (Math.abs(oCx - sg.x) < sHx + oHx && Math.abs(oCz - sg.z) < sHz + oHz)
        violations.push(`sign-opening overlap ${sg.building} ${sg.name} f${o.floor}`);
    }
  }
  for (const o of plan.openings || []) { // تجويف حقيقي داخل واجهته ودوره، بروز محدود
    const b = plan.buildings[o.building];
    const span = (o.face === 'S' || o.face === 'N') ? b.w : b.d;
    if (!(o.depth >= .12)) violations.push(`opening ${o.building} flat`);
    if (o.protrusion > .16) violations.push(`opening ${o.building} protrudes`);
    if (Math.abs(o.u) + o.w / 2 > span / 2) violations.push(`opening ${o.building} outside facade`);
    if (o.y - o.h / 2 < o.floor * 3.1 || o.y + o.h / 2 > (o.floor + 1) * 3.1)
      violations.push(`opening ${o.building} outside floor`);
    if (o.faceKind === 'party' && o.kind === 'door') violations.push(`party door ${o.building}`);
    if (o.faceKind === 'front' && b.shop && o.floor < 2) violations.push(`shop front opening ${o.building}`);
  }
  for (const bl of plan.balconies || []) { // طرف البلكونة لا يعبر الأسفلت، ولا بلكونة جار/محل f=1
    const b = plan.buildings[bl.building], dir = FACE_DIR[bl.face];
    if (bl.depth > 1.45) violations.push(`balcony ${bl.building} too deep`);
    if (bl.faceKind === 'party' || bl.faceKind === 'back') violations.push(`balcony ${bl.building} inner`);
    if (bl.faceKind === 'front' && b.shop && bl.floor < 2) violations.push(`balcony ${bl.building} over sign`);
    if (bl.faceKind === 'front') { // طرف البلكونة لا يخترق عمود الركن
      const span = (bl.face === 'S' || bl.face === 'N') ? b.w : b.d;
      if (Math.abs(bl.u) + bl.width / 2 > span / 2 - .53)
        violations.push(`balcony-pilaster ${bl.building}`);
    }
    const tipX = bl.x + dir[0] * bl.depth, tipZ = bl.z + dir[1] * bl.depth;
    for (const c of plan.roadCenters) {
      if (Math.abs(tipX - c) < ROAD_W / 2 && Math.abs(bl.x - c) >= ROAD_W / 2)
        violations.push(`balcony ${bl.building} over vertical road`);
      if (Math.abs(tipZ - c) < ROAD_W / 2 && Math.abs(bl.z - c) >= ROAD_W / 2)
        violations.push(`balcony ${bl.building} over horizontal road`);
    }
  }
  for (const svc of plan.services || []) { // خدمة على قطعة فاضية: لا مبنى ولا أسفلت
    solids.forEach((r, i) => { if (overlaps(svc.rect, r))
      violations.push(`service ${svc.kind} overlaps building ${i}`); });
    for (const c of plan.roadCenters) {
      if (svc.rect.minX < c + ROAD_W / 2 && svc.rect.maxX > c - ROAD_W / 2)
        violations.push(`service ${svc.kind} on vertical road`);
      if (svc.rect.minZ < c + ROAD_W / 2 && svc.rect.maxZ > c - ROAD_W / 2)
        violations.push(`service ${svc.kind} on horizontal road`);
    }
  }
  for (const [rect, name] of [[MOSQUE.rect, 'mosque'], [HOSPITAL.rect, 'hospital']])
    solids.forEach((r, i) => { if (overlaps(rect, r))
      violations.push(`${name} overlaps building ${i}`); });
  for (const gate of plan.gates || []) for (const side of [-1, 1]) {
    const px = gate.axis === 'x' ? gate.x + side * 8.6 : gate.x;
    const pz = gate.axis === 'x' ? gate.z : gate.z + side * 8.6;
    const pr = { minX: px - .8, maxX: px + .8, minZ: pz - .8, maxZ: pz + .8 };
    for (const c of plan.roadCenters)
      if ((pr.minX < c + ROAD_W / 2 && pr.maxX > c - ROAD_W / 2) ||
          (pr.minZ < c + ROAD_W / 2 && pr.maxZ > c - ROAD_W / 2))
        violations.push(`gate ${gate.id} column on road`);
    solids.forEach((r, i) => { if (overlaps(pr, r))
      violations.push(`gate ${gate.id} column inside building ${i}`); });
  }
  if (plan.canal) for (const seg of plan.canal.segments) {
    solids.forEach((r, i) => { if (overlaps(r, { minX: plan.canal.x - .87, maxX: plan.canal.x + .87,
      minZ: seg.z0, maxZ: seg.z1 })) violations.push(`canal through building ${i}`); });
    if (plan.gas && overlaps(plan.gas.rect, { minX: plan.canal.x - .55,
      maxX: plan.canal.x + .55, minZ: seg.z0, maxZ: seg.z1 }))
      violations.push('canal through gas station');
  }
  for (const sq of plan.squares) if (sq.r > 3)
    solids.forEach((r, i) => { if (overlaps(r, { minX: sq.x - sq.r, maxX: sq.x + sq.r, minZ: sq.z - sq.r, maxZ: sq.z + sq.r }))
      violations.push(`building ${i} overlaps ${sq.name}`); });
  return violations;
}

// شاطئ منحني حتمي (وردية ليل، seq432 مدينة مش مربعات): خط الشاطئ
// موجة جيبية مزدوجة بدل حافة مستقيمة، شرائح رمل/رغوة تتبع ميلها،
// وشماسي على الرمل بره الجدار البحري (منطقة بصرية: مصدّم الكورنيش
// القائم يمنع العربية/البطل أصلًا فلا مصدّمات جديدة). نقية بلا rnd
// فخريطة المدينة وبذرتها لا تتزحزح، وقابلة للاختبار في Node.
export function planBeach() {
  const shoreZ = x => -211 + 2.6 * Math.sin(x / 58) + 1.1 * Math.sin(x / 23 + 1.7);
  const slope = x => 2.6 / 58 * Math.cos(x / 58) + 1.1 / 23 * Math.cos(x / 23 + 1.7);
  const segments = [];
  for (let x = -247; x <= 247; x += 13) {
    const shore = shoreZ(x);
    segments.push({ x, shore, depth: -203.9 - shore + .8,
      z: (-203.9 + shore) / 2 - .2, ry: -Math.atan(slope(x)) });
  }
  const umbrellas = [];
  for (let x = -228; x <= 228; x += 24) {
    if (Math.abs(x + 60) < 14) continue; // مدخل جسر الكورنيش يفضل فاضيًا
    const ux = x + 6;
    umbrellas.push({ x: ux, z: shoreZ(ux) + 2.4,
      tilt: Math.sin(ux * 12.9898) * .07, color: umbrellas.length % 5 });
  }
  return { segments, umbrellas, shoreZ };
}

// كسر مربعات فعلي آمن (شريحة مدينة+أداء): كتل سطح مائلة بأحجام غير
// منتظمة (غرف سطح/بيت سلم مصري) فوق ~3/4 المباني، وحارات قطرية
// منحنية مرصوفة عبر القطع الفاضية وقطري الميدان/الجنينة. كلها صناديق
// في trim القائم (صفر draw calls جديدة) وبلا أي مصدّم أو تغيير في
// شبكة الطرق/المسار/نقاط المحلات: الكتلة فوق بلاطة السطح داخل حدود
// المبنى بهامش، والحارة بلاطة مسطحة داخل قطعتها لا تلمس أسفلتًا ولا
// مبنى جارًا. نقية بهاش حتمي بلا استهلاك rnd فخريطة المدينة ثابتة.
export function planIrregularMassing(plan) {
  const corners = (x, z, w, d, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]
      .map(([lx, lz]) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c }));
  };
  const ANNEX_C = [0xc9a87e, 0xb98a68, 0xd9c3a5, 0xa9714b, 0xcbbfa5, 0x9a7b5f];
  const annexes = [];
  plan.buildings.forEach((b, i) => {
    const h1 = hash01(i * 2654435761 + 1013904223);
    if (h1 >= .78) return; // ربع الأسطح يفضل فاضيًا (خزان/طبق بس)
    const ry = (hash01(i * 40503 + 7) < .5 ? -1 : 1) *
      (.07 + hash01(i * 22695477 + 13) * .17); // ميل 4..13.7 درجة عن الشبكة
    const w = 4.6 + hash01(i * 1103515245 + 29) * 3.8; // 4.6..8.4م
    const d = 3.6 + hash01(i * 134775813 + 43) * 2.8; // 3.6..6.4م
    const h = 2.25 + hash01(i * 69069 + 59) * .85; // دور سطح واحد تقريبًا
    const ex = w / 2 * Math.abs(Math.cos(ry)) + d / 2 * Math.abs(Math.sin(ry));
    const ez = w / 2 * Math.abs(Math.sin(ry)) + d / 2 * Math.abs(Math.cos(ry));
    const dx = (hash01(i * 1664525 + 71) * 2 - 1) * Math.max(0, b.w / 2 - .55 - ex) * .85;
    const dz = (hash01(i * 1566083941 + 83) * 2 - 1) * Math.max(0, b.d / 2 - .55 - ez) * .85;
    annexes.push({ building: i, x: b.x + dx, z: b.z + dz, dx, dz,
      maxDx: Math.max(0, b.w / 2 - .55 - ex), maxDz: Math.max(0, b.d / 2 - .55 - ez),
      y: b.h + .36 + h / 2, w, h, d, ry,
      color: ANNEX_C[Math.floor(hash01(i * 1812433253 + 97) * ANNEX_C.length) % ANNEX_C.length],
      shade: .9 + hash01(i * 747796405 + 103) * .18,
      corners: corners(b.x + dx, b.z + dz, w, d, ry) });
  });
  // حارات قطرية منحنية: شرائح بلاطة مسطحة على قوس خفيف (3 شرائح
  // للقطعة الفاضية، شريحتان لكل ذراع ميدان) بدل خط مستقيم موازٍ للشبكة.
  const alleys = [];
  const ALLEY_C = [0xa85f46, 0xcbbfa5];
  const curve = (pts, width, y, kind, color = null) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1) + .35; // تداخل مفصل بلا فجوة
      const ry = Math.atan2(-(z2 - z1), x2 - x1);
      const x = (x1 + x2) / 2, z = (z1 + z2) / 2;
      alleys.push({ x, z, y, w: len, h: .07, d: width, ry, kind,
        color: color ?? ALLEY_C[(alleys.length + (kind === 'square' ? 1 : 0)) % 2],
        corners: corners(x, z, len, width, ry) });
    }
  };
  const occupied = new Set([...plan.buildings.map(b => `${b.x},${b.z}`),
    ...(plan.services || []).map(sv => `${sv.x},${sv.z}`)]); // قطع الخدمات ليست فاضية
  const reservedAt = new Set((plan.reserved || []).map(r => `${r.x},${r.z}`));
  let lots = 0;
  for (let bx = -CITY_SIZE / 2 + BLOCK / 2; bx < CITY_SIZE / 2; bx += BLOCK)
    for (let bz = -CITY_SIZE / 2 + BLOCK / 2; bz < CITY_SIZE / 2; bz += BLOCK)
      for (const [ox, oz] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
        const x = bx + ox, z = bz + oz;
        if (occupied.has(`${x},${z}`) || reservedAt.has(`${x},${z}`) ||
          (x === -41 && z === 41) || (x === 79 && z === -19)) continue; // قطعتا الجامع/المستشفى
        lots++; // قطعة فاضية: حارة من ركنها الخارجي لقلب البلوك
        const sx = Math.sign(ox), sz = Math.sign(oz);
        const bow = (hash01(lots * 2654435761 + 17) < .5 ? -1 : 1) * 1.6;
        const pts = [0, 1 / 3, 2 / 3, 1].map(t => {
          const px = bx + sx * (20.5 - 17.3 * t), pz = bz + sz * (20.5 - 17.3 * t);
          const bend = Math.sin(t * Math.PI) * bow / Math.SQRT2;
          return [px + sz * bend, pz - sx * bend];
        });
        // حارة قطرية داكنة بعرض شارع جانبي (4.4م) تكسر الشبكة
        // بصريًا بلا مساس بمحاور المرور: تُقبل فقط إن بقيت أركانها
        // بره الأسفلت وجسمها بره المباني/الخدمات/المحلات (SAT)،
        // وإلا ترجع لعرض المشاة 3م كما كانت.
        const segBad = width => {
          for (let i = 0; i + 1 < pts.length; i++) {
            const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
            const len = Math.hypot(x2 - x1, z2 - z1) + .35;
            const ry = Math.atan2(-(z2 - z1), x2 - x1);
            const cs = corners((x1 + x2) / 2, (z1 + z2) / 2, len, width, ry);
            if (cs.some(c => plan.roadCenters.some(rc =>
              Math.abs(c.x - rc) < ROAD_W / 2 || Math.abs(c.z - rc) < ROAD_W / 2)))
              return true;
            const axes = [[1, 0], [0, 1], [Math.cos(ry), -Math.sin(ry)],
              [Math.sin(ry), Math.cos(ry)]];
            const hits = r => axes.every(([ax, az]) => {
              const proj = ps => ps.map(q => q.x * ax + q.z * az);
              const a = proj(cs), b2 = proj([{ x: r.minX, z: r.minZ },
                { x: r.maxX, z: r.minZ }, { x: r.maxX, z: r.maxZ },
                { x: r.minX, z: r.maxZ }]);
              return Math.max(...a) > Math.min(...b2) &&
                Math.max(...b2) > Math.min(...a);
            });
            if (plan.buildings.some(b => hits(b.rect)) ||
              (plan.services || []).some(sv => hits(sv.rect)) ||
              hits(plan.gas.rect) ||
              plan.shopSpots.some(sp => hits({ minX: sp.x - .5, maxX: sp.x + .5,
                minZ: sp.z - .5, maxZ: sp.z + .5 }))) return true;
          }
          return false;
        };
        if (!segBad(4.4)) curve(pts, 4.4, .185, 'lot', 0x3a3f44);
        else curve(pts, 3.0, .185, 'lot');
      }
  for (const [cx, cz] of [[-41, -41], [101, 101]]) { // ميدان الحي/الجنينة
    const a = Math.PI / 6, dir = [Math.cos(a), Math.sin(a)], perp = [-Math.sin(a), Math.cos(a)];
    for (const side of [-1, 1]) // ذراعان يقفان قبل حوض النافورة (r=3.5)
      curve([4.0, 7.0, 10.1].map(r => {
        const bend = Math.sin((r - 4.0) / 6.1 * Math.PI) * .8;
        return [cx + side * dir[0] * r + perp[0] * bend,
                cz + side * dir[1] * r + perp[1] * bend];
      }), 2.4, .24, 'square');
  }
  return { annexes, alleys, lots, squares: 2 };
}

// واجهات شارع أغنى وكسر شبكة أعمق (شريحة مدينة+أداء): لكل مبنى
// عمودا ركن بارزان بارتفاع متفاوت، وحزام دور فوق الأرضي، وقطعة تاج
// سطح بطول/ارتفاع/إزاحة متفاوتة تكسر خط السطح المستقيم. كلها
// صناديق trim قائمة (صفر draw calls جديدة) وبلا مصدّمات: بروز
// الأعمدة/الحزام <=0.16م من الواجهة (الرصيف الأدنى 2.01م ونقطة
// المحل عند مركز المبنى)، والتاج فوق بلاطة السطح داخل حافتها
// الأمامية بهامش عن كتل السطح المائلة (هامشها .4م+ من الحافة).
// نقية بهاش حتمي بلا استهلاك rnd فخريطة المدينة/المحلات ثابتة.
export function planStreetFrontage(plan) {
  const PIL_C = { corniche: 0xe6d7b8, market: 0xc9a06a, popular: 0xa9714b,
    upscale: 0xb8bcc0, residential: 0xd9c3a5 };
  const CAP_C = [0xc9a87e, 0xb98a68, 0xd9c3a5, 0xa9714b, 0x9a7b5f];
  const items = [], variants = new Set();
  plan.buildings.forEach((b, i) => {
    const span = (b.face === 'S' || b.face === 'N') ? b.w : b.d;
    const h1 = hash01(i * 2654435761 + 2246822519);
    const pilH = Math.min(b.h, [9.3, 12.4, 15.5][Math.floor(h1 * 3) % 3]);
    const shade = .88 + hash01(i * 40503 + 31) * .2;
    const pilC = PIL_C[b.district] || 0xd9c3a5;
    for (const side of [-1, 1]) // عمودا ركن: وجههما .16م عن الواجهة
      items.push({ building: i, kind: 'pilaster', u: side * (span / 2 - .28),
        y: pilH / 2, n: .14, w: .5, h: pilH, d: .4, color: pilC, shade,
        protrusion: .34 });
    items.push({ building: i, kind: 'band', u: 0, y: 3.35, n: .08,
      w: span - .2, h: .2, d: .4, color: pilC, shade: shade * .82,
      protrusion: .28 }); // فوق عتب المحل 3.24 وتحت قاع اليافطة 3.66
    const capLen = span * (.45 + hash01(i * 22695477 + 47) * .35);
    const capH = .38 + hash01(i * 1103515245 + 53) * .34;
    const capU = (hash01(i * 134775813 + 61) * 2 - 1) *
      Math.max(0, span / 2 - capLen / 2 - .3);
    items.push({ building: i, kind: 'cap', u: capU, y: b.h + .36 + capH / 2,
      n: .1, w: capLen, h: capH, d: .4,
      color: CAP_C[Math.floor(hash01(i * 69069 + 67) * CAP_C.length) % CAP_C.length],
      shade, protrusion: .3 });
    variants.add(`${pilH}/${capLen.toFixed(1)}/${capH.toFixed(2)}`);
  });
  return { items, variants: variants.size };
}

// عمق واجهة حقيقي r199 (حكم سيف/توحة: صناديق مسطحة ومحلات صور):
// كرانيش خرسانية بارزة عند كل بلاطة دور على الواجهة الأمامية وجانب
// الشارع الجانبي (الجانب الذي يراه السائق على الطريق العرضي)،
// وماسورة صرف رأسية عند الركن الخلفي لجانب الشارع. كلها تُلحم في Mesh المباني المدمج
// القائم نفسه (صفر draw calls جديدة) فتظهر في Low كما في High،
// وبلا مصدّمات: بروز الكورنيش <=0.36م فوق مستوى الراس، والماسورة
// 0.14م ملاصقة للحائط. نقية بهاش حتمي بلا rnd فخريطة المدينة ثابتة.
export function planFacadeDepth(plan) {
  const CORN_C = { corniche: 0xe6d7b8, market: 0xc9a06a, popular: 0xa9714b,
    upscale: 0xb8bcc0, residential: 0xd9c3a5 };
  const PIPE_C = [0x5a4632, 0x4a535a, 0x6d4c41, 0x37474f];
  const signByBuilding = new Map(plan.signs.map(sg => [sg.building, sg]));
  const items = [], variants = new Set();
  let cornices = 0, pipes = 0, headers = 0;
  let portals = 0, portalTris = 0;
  plan.buildings.forEach((b, i) => {
    const span = (b.face === 'S' || b.face === 'N') ? b.w : b.d;
    const sideSpan = (b.face === 'S' || b.face === 'N') ? b.d : b.w;
    const streetSide = b.ox > 0 ? 'E' : 'W';
    // بروز كورنيش واحد للمبنى كله (عمارة حقيقية لا قالب لكل دور)
    const protrusion = .26 + Math.floor(hash01(i * 2654435761 + 977) * 3) * .05;
    const corniceC = CORN_C[b.district] || 0xd9c3a5;
    for (let f = 1; f < b.floors; f++) {
      for (const [face, fspan] of [[b.face, span], [streetSide, sideSpan]]) {
        if (f === 1 && face === b.face) continue; // حزام/يافطة/مظلة الأرضي قائمة
        items.push({ building: i, kind: 'cornice', face, floor: f, u: 0,
          y: f * 3.1 - .04, n: (protrusion - .06) / 2, w: fspan - .12,
          h: .24, d: protrusion + .06, color: corniceC, top: f < 2,
          shade: .76 + hash01(i * 40503 + f * 131) * .2, protrusion });
        cornices++;
      }
    }
    const dirS = FACE_DIR[streetSide];
    const uBack = dirS[0] * (b.face === 'S' ? 1 : -1) * (sideSpan / 2 - 1.0);
    items.push({ building: i, kind: 'pipe', face: streetSide, u: uBack,
      y: b.h / 2, n: .04, w: .17, h: b.h - .5, d: .2,
      color: PIPE_C[Math.floor(hash01(i * 22695477 + 31) * PIPE_C.length) % PIPE_C.length],
      // جانبا الماسورة (.2م) ملاصقان للحائط ولا يُقرآن من الشارع؛
      // حذفهما (-4/مبنى) يموّل دعامات الأشرعة والشريط الأمامي يبقى.
      sides: false,
      shade: .85 + hash01(i * 1103515245 + 7) * .25, protrusion: .14 });
    pipes++;
    const sg = signByBuilding.get(i);
    if (sg) {
      // عتبتا المحل حُذفتا 16:45: سطح الرصيف y=.18 فقمة العليا
      // (.18) متطابقة معه z-fight والسفلى (.09) مدفونة كلها تحته؛
      // 12 مثلثًا/محل بلا أي عائد بصري. أرضية المحل بمستوى الرصيف
      // واقعية، وشرائط انسكاب الضوء y=.19 ترسم خط العتبة.
      // محل بلا مظلة قماش: عارضة واجهة عميقة تحت اليافطة بدل فراغ
      // مسطح بين العتب واليافطة (المظلة تقوم مقامها بصريًا عند غيره،
      // ولو وُضعت تحتها لاخترقت ميلها). بين العمودين فلا أطراف لها.
      if (b.shop && (b.shop.awning === 'none' ||
          b.shop.awning === 'roller_shutter_half')) {
        items.push({ building: i, kind: 'header', face: b.face, u: sg.offset,
          y: 3.36, n: .23, w: sg.shopW - .9, h: .28, d: .58,
          color: corniceC, shade: .82, protrusion: .52, top: false });
        headers++;
      }
      // بواكي محلات عميقة (حكم سيف seq938: محلات صور بلا عمق):
      // جدارا جانب (jamb) بسمك .28م من وجه العمود الداخلي لبروز
      // .55-.85م حسب الحي، وسقف (soffit) ببطن 2.90م ووجه بلون
      // يافطة المحل، فيقرأ المحل تجويفًا حقيقيًا بظل ومنظور أثناء
      // المشي/القيادة لا لوحًا على الحائط. العمق بسقف .85م: قائما
      // المظلة عند .92م بره السقف، وطرف طاولة العرض .925م، وبطن
      // المظلة المائلة الأسوأ 3.05م فوق سطح السقف 3.02م، ويافطة
      // اللون العمودية بره الجدار الأيسر بـ2سم، وباي المدخل
      // بره الجدار الأيمن بـ.42م، وكوم الصناديق/حوض الزرع داخل
      // التجويف بلا لمس الجدار (حافته الداخلية عند shopW/2-.50).
      // يافطة النص العمودية (أنواع خدمية) تخترق مستوى السقف
      // فقُسم السقف حولها بفجوة .36م بدل اختراقها. ~12% محلات
      // بلا بواكي بهاش حتمي فلا قالب واحد لكل الشارع. سطح الجدار
      // مغطى بسطح السقف نفسه (نفس المستوى 3.02م) فلا quad له.
      // التمويل: أسطح كرانيش دور>=2 (قمتها >=6.16م، كاميرات
      // المضيف <=6.5م فلا تُقرأ) وأسطح عارضات بلا مظلة (تحت
      // إطار اليافطة) محذوفة، وبطن حزام الدور يسقط في Low وحده.
      const PORTAL_D = { market: .85, corniche: .8, popular: .75,
        residential: .65, upscale: .55 };
      const ph = hash01(i * 2654435761 + 3266489917);
      if (ph >= .12) {
        const D = Math.min(.85, (PORTAL_D[b.district] || .65) +
          (Math.floor(hash01(i * 40503 + 12345) * 3) - 1) * .05);
        const jambU = sg.shopW / 2 - .36;
        for (const sd of [-1, 1]) {
          items.push({ building: i, kind: 'portal-jamb', face: b.face,
            u: sg.offset + sd * jambU, y: 1.60, n: (.18 + D) / 2,
            w: .28, h: 2.84, d: D - .18, color: corniceC,
            shade: .78, protrusion: D, top: false, depth: D });
          portalTris += 6;
        }
        const soffitC = parseInt((b.shop.signBg || '#8a6f52').slice(1), 16);
        const x0 = sg.offset - (sg.shopW / 2 - .22);
        const x1 = sg.offset + (sg.shopW / 2 - .22);
        const bladeKinds = ['pharmacy', 'mobile', 'barber', 'clothes',
          'stationery', 'laundry'];
        const segs = bladeKinds.includes(b.shop.kind)
          ? [[x0, sg.offset + sg.w / 2 - .16],
             [sg.offset + sg.w / 2 + .20, x1]]
          : [[x0, x1]];
        for (const [a, z] of segs) {
          items.push({ building: i, kind: 'portal-soffit', face: b.face,
            u: (a + z) / 2, y: 2.96, n: (.3 + D) / 2, w: z - a, h: .12,
            d: D - .3, color: soffitC, shade: .72, protrusion: D,
            depth: D });
          portalTris += 6;
        }
        portals++;
        variants.add(`portal/${b.district}/${D.toFixed(2)}`);
      }
    }
    variants.add(`${protrusion.toFixed(2)}/${corniceC.toString(16)}`);
  });
  // سطح كورنيش دور >=2 لا تراه كاميرا شارع/مطاردة (<=6.5م وقمته
  // >=6.16م بشريط رعي) فيُحذف ويموّل بواكي المحلات؛ عارضة بلا سطح 4
  // كسطح بلاطة السطح قبله: وجه وبطن فقط (4 بدل 6 مثلثات).
  const tris = items.reduce((a, it) => a +
    ((it.kind === 'cornice' || it.kind === 'header') && !it.top ? 4
      : it.kind === 'pipe' ? 2 : 6), 0);
  return { items, variants: variants.size, cornices, pipes,
    headers, portals, portalTris, tris };
}

// حياة مدينة أعمق (وردية ليل، شريحة مدينة+شبكة): حارات بينية فعلية
// للمشاة في الفجوة القائمة أصلًا بين عمارات البلوك (بلاطة مسطحة
// متعرجة قليلًا تكسر استقامة الشبكة، بلا مصدّم فالممر كان مفتوحًا
// ويبقى مفتوحًا، وشبكة مرور العربيات/المسار لا تُمس)، وعربيات
// كورنيش بين المقاعد، وفوط/آيس بوكس على رمل الشماسي. كلها صناديق
// trim قائمة (صفر draw calls جديدة). نقية بهاش حتمي بلا rnd.
// حارس ذاتي: كل شريحة حارة تُفحص SAT ضد المباني/البنزينة/نقاط
// المحلات وأركانها ضد الأسفلت، وما يلمس يُسقَط ويُعدّ (dropped).
export function planCityLife(plan) {
  const corners = (x, z, w, d, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]
      .map(([lx, lz]) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c }));
  };
  const obbHitsRect = (pts, ry, r) => {
    const axes = [[1, 0], [0, 1], [Math.cos(ry), -Math.sin(ry)],
      [Math.sin(ry), Math.cos(ry)]];
    const rc = [{ x: r.minX, z: r.minZ }, { x: r.maxX, z: r.minZ },
      { x: r.maxX, z: r.maxZ }, { x: r.minX, z: r.maxZ }];
    return axes.every(([ax, az]) => {
      const proj = ps => ps.map(p => p.x * ax + p.z * az);
      const a = proj(pts), b = proj(rc);
      return Math.max(...a) > Math.min(...b) && Math.max(...b) > Math.min(...a);
    });
  };
  const ALLEY_C = [0xa85f46, 0x7d8b74, 0xcbbfa5, 0x9a6a4a];
  const alleys = [];
  let corridors = 0, dropped = 0;
  const reservedBlock = (bx, bz) => (plan.reserved || [])
    .some(r => (r.kind === 'gas' || r.kind === 'square' || r.kind === 'garden') &&
      Math.abs(r.x - bx) === 11 && Math.abs(r.z - bz) === 11);
  const addCorridor = (pts, width, y, kind, seedN) => {
    corridors++;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1) + .3; // تداخل مفصل بلا فجوة
      const ry = Math.atan2(-(z2 - z1), x2 - x1);
      const x = (x1 + x2) / 2, z = (z1 + z2) / 2;
      const cs = corners(x, z, len, width, ry);
      const bad = cs.some(c => plan.roadCenters.some(rc =>
          Math.abs(c.x - rc) < ROAD_W / 2 || Math.abs(c.z - rc) < ROAD_W / 2)) ||
        plan.buildings.some(b => obbHitsRect(cs, ry, b.rect)) ||
        (plan.services || []).some(sv => obbHitsRect(cs, ry, sv.rect)) ||
        obbHitsRect(cs, ry, plan.gas.rect) ||
        plan.shopSpots.some(s => obbHitsRect(cs, ry,
          { minX: s.x - .5, maxX: s.x + .5, minZ: s.z - .5, maxZ: s.z + .5 }));
      if (bad) { dropped++; continue; }
      alleys.push({ x, z, y, w: len, h: .07, d: width, ry, kind,
        color: ALLEY_C[Math.floor(hash01(seedN * 2654435761 + i * 40503) *
          ALLEY_C.length) % ALLEY_C.length], corners: cs });
    }
  };
  let blockN = 0;
  for (let bx = -CITY_SIZE / 2 + BLOCK / 2; bx < CITY_SIZE / 2; bx += BLOCK)
    for (let bz = -CITY_SIZE / 2 + BLOCK / 2; bz < CITY_SIZE / 2; bz += BLOCK) {
      blockN++;
      if (reservedBlock(bx, bz)) continue; // بنزينة/ميدان/جنينة: لا حارة عبرها
      const bs = plan.buildings.filter(b =>
        Math.abs(b.x - bx) === 11 && Math.abs(b.z - bz) === 11);
      // فجوة رأسية بين عمارات الغرب والشرق، وأفقية بين الشمال والجنوب:
      // العرض يترك هامش تعرّج محسوبًا فأركان الشرائح داخل الفجوة
      // (امتداد الركن = bow + نصف العرض تقريبًا، انظر الاختبار).
      const gapOf = (neg, pos, loKey, hiKey) => {
        if (!neg.length || !pos.length) return null;
        const lo = Math.max(...neg.map(b => b.rect[loKey]));
        const hi = Math.min(...pos.map(b => b.rect[hiKey]));
        return hi - lo >= 2.4 ? { lo, hi, gap: hi - lo } : null;
      };
      const vg = gapOf(bs.filter(b => b.ox < 0), bs.filter(b => b.ox > 0),
        'maxX', 'minX');
      if (vg) {
        const width = Math.min(3.0, vg.gap - .9);
        const bow = Math.min(.8, (vg.gap - width) / 2 - .08) *
          (hash01(blockN * 22695477 + 3) < .5 ? -1 : 1);
        const cx = (vg.lo + vg.hi) / 2;
        addCorridor([-20.5, -6.83, 6.83, 20.5].map((dz, i) =>
          [cx + [0, bow, -bow, 0][i], bz + dz]), width, .193, 'side-v', blockN);
      }
      const hg = gapOf(bs.filter(b => b.oz < 0), bs.filter(b => b.oz > 0),
        'maxZ', 'minZ');
      if (hg) {
        const width = Math.min(3.0, hg.gap - .9);
        const bow = Math.min(.8, (hg.gap - width) / 2 - .08) *
          (hash01(blockN * 1103515245 + 5) < .5 ? -1 : 1);
        const cz = (hg.lo + hg.hi) / 2;
        // مستوى أعلى 8مم من الرأسية فتقاطعهما بلا z-fighting،
        // وكلتاهما فوق حارات القطع الفاضية (.185) لنفس السبب.
        addCorridor([-20.5, -6.83, 6.83, 20.5].map((dx, i) =>
          [bx + dx, cz + [0, bow, -bow, 0][i]]), width, .201, 'side-h', blockN + 500);
      }
    }
  // عربيات كورنيش (ذرة/ترمس) بين المقاعد على حافة البلاطة الجنوبية:
  // المقاعد عند x مضاعفات 24 من -168 وz=-201.5، فالعربيات بإزاحة
  // 12م وz=-202.35 (بين ظهر المقعد -200.95 والدرابزين -203.4)،
  // وفتحة مدخل الجسر x=-60 تفضل فاضية. البلاطة محجوبة بمصدّم
  // الكورنيش أصلًا فلا مصدّمات جديدة (كالمقاعد والشماسي).
  const CART_C = [0xc1272d, 0xe86a00, 0x2e7d8c, 0xf2c14e, 0x1565c0];
  const carts = [];
  for (let x = -156; x <= 168; x += 24) {
    if (Math.abs(x + 60) < 10) continue;
    carts.push({ x, z: -202.35, tilt: (hash01(x * 40503 + 11) - .5) * .1,
      color: CART_C[carts.length % CART_C.length] });
  }
  // فوط شاطئ + آيس بوكس جنب الشماسي: ارتفاع الرمل محسوب من ميل
  // شريحة الشاطئ نفسها (قمة .305م عند مركزها وميل .85/عمقها
  // جنوبًا) فالفوطة على الرمل لا عائمة ولا مدفونة بأكثر من سمّات.
  const beach = planBeach();
  const TOWEL_C = [0xc1272d, 0x35c4ff, 0xf2c14e, 0xad1457, 0xf3ead8, 0x2e7d32];
  const towels = beach.umbrellas.map((um, i) => {
    const shore = beach.shoreZ(um.x);
    const depth = -203.9 - shore + .8;
    const segCz = (-203.9 + shore) / 2 - .2;
    const sandTop = z => .305 + (z - segCz) * (.85 / depth);
    const tx = um.x + 1.9, tz = um.z + .3;
    return { x: tx, z: tz, y: sandTop(tz) + .02,
      ry: (hash01(i * 22695477 + 19) - .5) * 1.0,
      color: TOWEL_C[i % TOWEL_C.length], cooler: i % 2 === 0,
      coolerX: um.x - 1.6, coolerZ: um.z + .2,
      coolerY: sandTop(um.z + .2) + .22 };
  });
  return { alleys, corridors, dropped, carts, towels };
}

// زينة شارع رئيسي (شريحة أداء+مدينة): حبال أعلام ملوّنة معلّقة
// بين واجهتي عمارتين متقابلتين على محور x=0 كل 60م، مربوطة
// فعليًا بسطح الواجهة الجانبية (x مشتق من عرض كل مبنى لا رقم
// ثابت عائم)، وقاع أدنى علم 6.27م فوق أي عربية/شاحنة بكتير
// (أعمدة الجزيرة قمتها 6.68م عند x=0 لكن صفوف الحبال تبعد
// ~1م عن مواضعها في z فلا تقاطع)، فلا مصدّم ولا مساس بمسار
// أو تقاطع (أقرب تقاطع 19م). نقية بلا rnd فخريطة المدينة ثابتة.
export function planFestoon(plan) {
  const strings = [];
  const FLAG_C = [0xc1272d, 0x2e7d8c, 0xf2c14e, 0xf28bb4, 0x2e7d32, 0xf28c13];
  for (const z of [-139, -79, -19, 41, 101, 161]) {
    const west = plan.buildings.find(b => b.x === -19 && b.z === z);
    const east = plan.buildings.find(b => b.x === 19 && b.z === z);
    if (!west || !east) continue; // قطعة فاضية: لا حبل عائم
    const x0 = west.x + west.w / 2, x1 = east.x - east.w / 2;
    const attachY = 7.6, sag = .65;
    const point = t => ({ x: x0 + (x1 - x0) * t,
      y: attachY - sag * 4 * t * (1 - t), z });
    const segments = [];
    for (let i = 0; i < 5; i++) {
      const a = point(i / 5), b = point((i + 1) / 5);
      segments.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z,
        len: Math.hypot(b.x - a.x, b.y - a.y) + .06,
        rz: Math.atan2(b.y - a.y, b.x - a.x) });
    }
    const pennants = [];
    for (let i = 1; i <= 9; i++) {
      const p = point(i / 10);
      pennants.push({ x: p.x, topY: p.y - .03, bottomY: p.y - .68, z,
        color: FLAG_C[(i + strings.length * 2) % FLAG_C.length] });
    }
    strings.push({ z, x0, x1, attachY, minY: attachY - sag,
      segments, pennants });
  }
  return { strings,
    pennants: strings.reduce((a, s) => a + s.pennants.length, 0) };
}

// هوية شارع r181 (حكم سيف: مدينة مربعات منتظمة لا تكفي، ومنطقتان
// بينهما جسور وأحياء بحدود غير منتظمة وخدمات مقروءة): بلاط ركن
// قطري بلون الحي المتموّج عند كل تقاطع (اللون من districtAtWavy
// فالنمط نفسه غير منتظم رغم شبكة الطرق)، بوابات مداخل عند أفواه
// حارات الكوبريين (لا فوق الأسفلت ولا داخل مبنى/محل)، وساحات
// خدمات مقروءة: بلاط صحن الجامع القطري ومسار بوابته، وشيفرونات
// وصليب حارة إسعاف المستشفى، وتوتمات خدمة عند المدخلين. نقية
// بهاش حتمي بلا rnd فخريطة المدينة/المسارات/نقاط المحلات ثابتة،
// وكلها تُرسم في trim/pushFlat القائمين بصفر draw calls جديدة.
export const DISTRICT_PAVING = { corniche: 0x2e7d8c, market: 0xc1272d,
  popular: 0xd98a3a, upscale: 0x5a7d4f, residential: 0x9a6a8a };
export function planStreetIdentity(plan) {
  const clear = (x, z, r) => !plan.buildings.some(b =>
    x + r > b.rect.minX && x - r < b.rect.maxX &&
    z + r > b.rect.minZ && z - r < b.rect.maxZ) &&
    !plan.shopSpots.some(s => Math.hypot(s.x - x, s.z - z) < 2.2) &&
    ![MOSQUE.rect, HOSPITAL.rect, plan.gas.rect].some(rc =>
      x + r > rc.minX && x - r < rc.maxX && z + r > rc.minZ && z - r < rc.maxZ);
  const corners = [];
  for (const rx of plan.roadCenters) for (const rz of plan.roadCenters)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = rx + sx * 8.9, z = rz + sz * 8.9;
      if (Math.abs(x) > 176 || Math.abs(z) > 176 || !clear(x, z, 1.3)) continue;
      const len = 2.8 + hash01(x * 131 + z * 17) * .6;
      const ry = Math.atan2(-sz, sx); // المحور الطويل قطري نحو البلوك
      // أركان البلاطة الفعلية: لا طرف على الأسفلت ولا داخل مبنى
      const cs = Math.cos(ry), sn = Math.sin(ry);
      const bad = [[-len / 2, -.675], [len / 2, -.675],
        [len / 2, .675], [-len / 2, .675]].some(([lx, lz]) => {
        const px = x + lx * cs + lz * sn, pz = z - lx * sn + lz * cs;
        return plan.roadCenters.some(c =>
          Math.abs(px - c) < 7.05 || Math.abs(pz - c) < 7.05) ||
          plan.buildings.some(b => px > b.rect.minX - .1 &&
            px < b.rect.maxX + .1 && pz > b.rect.minZ - .1 &&
            pz < b.rect.maxZ + .1);
      });
      if (bad) continue;
      const district = districtAtWavy(x, z).id;
      corners.push({ x, z, district, color: DISTRICT_PAVING[district],
        len, ry });
    }
  // بوابات أفواه حارات الكوبريين: أعمدة عند ±2.2م من محور الحارة
  // (سلّم الكوبري عرضه 3.2م فيبقى ممره كاملًا) وعتبة خلوصها
  // السفلي 6.05م فوق المشاة، لا عمود على أسفلت ولا داخل مبنى.
  const portals = [
    { id: 'pedestrian-w', bridge: 'كوبري مشاة السوق', x: -30.5, z: -90, color: 0x2e7d8c },
    { id: 'pedestrian-e', bridge: 'كوبري مشاة السوق', x: 30.5, z: -90, color: 0x2e7d8c },
    { id: 'hospital-w', bridge: 'كوبري المستشفى', x: 30.5, z: -30, color: 0xc1272d },
    { id: 'hospital-e', bridge: 'كوبري المستشفى', x: 89.5, z: -30, color: 0xc1272d },
  ].map(p => ({ ...p, pylons: [-2.2, 2.2].map(dz =>
    ({ x: p.x, z: p.z + dz, clear: clear(p.x, p.z + dz, .35) })),
    beamY: 6.4, beamClearance: 6.05 }));
  // ساحة جامع: بلاط قطري متناوب في الصحن الجنوبي + مسار بوابة
  // أخضر حتى الرصيف؛ ساحة مستشفى: شيفرونات بيضاء على حارة
  // الإسعاف الحمراء القائمة وصليب أبيض أرضي عند مدخل الطوارئ.
  const mosqueTiles = [];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++)
    mosqueTiles.push({ x: -50.4 + i * 1.72, z: 50.35 + j * 1.05,
      ry: Math.PI / 4, color: (i + j) % 2 ? 0x1e7a6e : 0xe6d7b8 });
  for (let j = 0; j < 3; j++)
    mosqueTiles.push({ x: MOSQUE.x, z: 50.4 + j * 1.15, ry: 0,
      color: j % 2 ? 0xe6d7b8 : 0x14594f, path: true });
  const hospitalChevrons = [];
  for (let i = 0; i < 5; i++)
    hospitalChevrons.push({ x: 66.25, z: -23.4 + i * 2.7,
      ry: i % 2 ? .62 : -.62, color: 0xf5f1e6 });
  const totems = [
    { id: 'mosque', x: -41.1, z: 52.35, h: 3.4, color: 0x1e7a6e },
    { id: 'hospital', x: 68.55, z: -23.6, h: 4.2, color: 0xc1272d },
    { id: 'hospital-2', x: 68.55, z: -12.4, h: 4.2, color: 0x1565c0 },
  ].map(t => ({ ...t, clear: clear(t.x, t.z, .4) &&
    plan.roadCenters.every(c => Math.abs(t.x - c) >= 7.6 &&
      Math.abs(t.z - c) >= 7.6) }));
  return { corners, portals, mosqueTiles, hospitalChevrons, totems };
}

// بوابات أحياء قوسية r187 (حكم سيف: هوية أحياء تُقرأ من العربية
// وتغيير مرئي كبير كل ربع ساعة): ست بوابات فوق شوارع رأسية عند
// مداخل الأحياء الخمسة، لونها من DISTRICT_PAVING وحيّها من
// districtAtWavy فالحد المتموّج نفسه يتلوّن، بعمودي رصيف
// (±8.6م من محور الطريق، بره الأسفلت 7م وبره واجهات المباني)
// وقوس مكافئ قمته 10.45م ولافتة معلّقة قاعها 8.15م وحبال أعلام
// وفوانيس قاعها فوق 6.9م، فخلوص أي عربية/شاحنة محفوظ ولا مساس
// بمسار أو نقطة محل. نقية بلا rnd، وأي موضع يصطدم عموده بمبنى/
// محل/مصدّم قائم يُسقط بدل ما يزحم، وكل صناديقها trim قائم
// (40 قطعة للبوابة: 10 صناديق عمود و7 شرائح قوس وجهان+بطن
// و19 وجهًا مزدوجًا و4 فوانيس متقاطعة، صفر draw calls جديدة).
export function planDistrictGateways(plan) {
  const SPOTS = [[0, -150], [0, 30], [-120, 30],
    [120, 30], [0, 150]]; // بوابة لكل حي: كورنيش/سوق/شعبية/راقي/سكني
  const SAND = 0xe8dcc0, WHITE = 0xf5f1e6, GOLD = 0xf2c14e,
    DARK = 0x37474f;
  const FLAGS = [0xc1272d, 0x2e7d8c, 0xf2c14e, 0xf28bb4, 0x2e7d32];
  const gateways = [];
  for (const [gx, gz] of SPOTS) {
    const district = districtAtWavy(gx, gz);
    const color = DISTRICT_PAVING[district.id];
    const pillars = [-8.6, 8.6].map(dx => ({ x: gx + dx, z: gz }));
    const blocked = pillars.some(p =>
      plan.buildings.some(b => p.x + .8 > b.rect.minX &&
        p.x - .8 < b.rect.maxX && p.z + .8 > b.rect.minZ &&
        p.z - .8 < b.rect.maxZ) ||
      plan.shopSpots.some(s => Math.hypot(s.x - p.x, s.z - p.z) < 3) ||
      [MOSQUE.rect, HOSPITAL.rect, plan.gas.rect].some(rc =>
        p.x + .8 > rc.minX && p.x - .8 < rc.maxX &&
        p.z + .8 > rc.minZ && p.z - .8 < rc.maxZ) ||
      plan.colliders.some(c => p.x + .8 > c.minX &&
        p.x - .8 < c.maxX && p.z + .8 > c.minZ && p.z - .8 < c.maxZ));
    if (blocked) continue;
    const boxes = [];
    // kind: solid صندوق trim (10) / arch وجهان+بطن (6، و8 بغطاء
    // الطرف الخارجي) / quad وجهان (4) / cross وجهان متقاطعان
    // (8) — الرفيع المعلّق وسطح القوس فوق مغلّف الكاميرا لا
    // يدفعان ثمن صندوق كامل (19:30 تمويل Low نظيف).
    const B = (x, y, sx, sy, sz, c, rz = 0, kind = 'solid', cap = 0) =>
      boxes.push({ x, y, z: gz, sx, sy, sz, color: c, rz, kind, cap });
    for (const p of pillars) {
      B(p.x, .25, 1.6, .5, 1.6, 0x9a8f7a); // قاعدة حجر
      // 20:15: جسم العمود قمته 7.6م تحت التاج الأوسع
      // (1.55م، قاعه 7.6) فسطحه مدفون كليًا، والتاج قمته
      // 8.1م فوق مغلّف كاميرا اللعب (<=6.5م) فسطحه العلوي
      // يُقصّ بالظهر من أي كاميرا شارع؛ الاثنان جوانب quads
      // (+بطن التاج) في خلية الفتحات بدل صندوقي trim،
      // -4 مثلثات/عمود تموّل خدّي دور2 (تحت في الرسم).
      B(p.x, 4.05, 1.05, 7.1, 1.05, SAND, 0, 'pillar-body'); // جسم العمود
      B(p.x, 2.4, 1.25, .55, 1.25, color); // حزاما لون الحي
      B(p.x, 5.6, 1.25, .55, 1.25, color);
      B(p.x, 7.85, 1.55, .5, 1.55, color, 0, 'pillar-crown'); // تاج
    }
    const archY = dx => 8.15 + 2.3 * (1 - (dx / 8.6) ** 2);
    for (let i = 0; i < 7; i++) { // قوس مكافئ 7 شرائح
      const dx0 = -8.6 + i * 17.2 / 7, dx1 = dx0 + 17.2 / 7;
      B(gx + (dx0 + dx1) / 2, (archY(dx0) + archY(dx1)) / 2,
        Math.hypot(dx1 - dx0, archY(dx1) - archY(dx0)) + .14,
        .7, .9, i % 2 ? SAND : color,
        Math.atan2(archY(dx1) - archY(dx0), dx1 - dx0), 'arch',
        i === 0 ? -1 : i === 6 ? 1 : 0); // قوس وجهان+بطن (+غطاء طرف خارجي)
    }
    B(gx, 10.78, .8, .8, .3, GOLD, Math.PI / 4, 'quad'); // ميدالية القمة
    B(gx, 8.95, 5.2, 1.6, .18, color, 0, 'quad'); // لافتة معلّقة (قاع 8.15م)
    B(gx, 8.95, 5.26, .5, .26, GOLD, 0, 'quad'); // شريطها الذهبي أمام وجهيها
    for (const s of [-1, 1]) B(gx + s * 1.9, 9.98, .07, .72, .07, DARK, 0, 'quad');
    for (const s of [-1, 1]) { // حبل أعلام من العمود لطرف اللافتة
      const p0 = { x: gx + s * 8.0, y: 7.9 }, p1 = { x: gx + s * 2.6, y: 8.4 };
      const pt = t => ({ x: p0.x + (p1.x - p0.x) * t,
        y: p0.y + (p1.y - p0.y) * t - .25 * 4 * t * (1 - t) });
      for (let i = 0; i < 3; i++) {
        const a = pt(i / 3), b = pt((i + 1) / 3);
        B((a.x + b.x) / 2, (a.y + b.y) / 2,
          Math.hypot(b.x - a.x, b.y - a.y) + .04, .05, .05, DARK,
          Math.atan2(b.y - a.y, b.x - a.x), 'quad');
      }
      for (let i = 0; i < 4; i++) {
        const p = pt(.14 + i * .24);
        B(p.x, p.y - .42, .6, .75, .06,
          FLAGS[(i + (s > 0 ? 2 : 0) + gateways.length) % FLAGS.length],
          0, 'quad');
      }
    }
    for (const dx of [-5.2, -2.6, 2.6, 5.2]) // فوانيس تحت القوس
      B(gx + dx, archY(dx) - .58, .36, .5, .36, GOLD, 0, 'cross');
    gateways.push({ id: `gateway-${gx}-${gz}`, name: `بوابة ${district.name}`,
      district: district.id, x: gx, z: gz, color, pillars, boxes,
      clearance: 6.9, bannerBottom: 8.15, archTop: 10.45 });
  }
  return gateways;
}

// أشرعة ظل محلات مائلة r217 (حكم سيف: محلات تفاصيل 3D لا صور
// مسطحة ومدينة أقل مربعات): شراع قماشي شبه منحرف فوق يافطة كل
// محل، حافته الخارجية مزاحة قطريًا بالتناوب فتكسر استقامة
// الواجهات، ولونه لون رصف حيّه المتموّج فيُقرأ الحي من الشارع.
// ملتصق بالواجهة بلا أعمدة أرضية فلا يزحم رصيفًا ولا مدخلًا،
// لكن بدعامتين قطريتين من الواجهة (جنب اليافطة لا فوق نصها)
// لركنيه الخارجيين فلا يقرأ عائمًا (حكم سيف على r221). قاعه
// 4.94م فوق اليافطة والمشاة، وبروزه مسقوف ببعد اليافطة عن
// الأسفلت ناقص .28م فلا يعلو فوق طريق أبدًا. نقية بهاش حتمي
// بلا rnd فخريطة المدينة/المحلات ثابتة، وتُرسم وجهين (سطح
// وبطن) في خلايا الفتحات القائمة: 4 مثلثات/محل وصفر draws.
export function planShopSails(plan) {
  const sails = [];
  for (const sg of plan.signs) {
    const b = plan.buildings[sg.building];
    if (!b) continue;
    const dir = FACE_DIR[sg.face];
    const coord = (sg.face === 'N' || sg.face === 'S') ? sg.z : sg.x;
    const toAsphalt = Math.min(...plan.roadCenters.map(c =>
      Math.abs(coord - c))) - ROAD_W / 2;
    const protrude = Math.min(2.25, toAsphalt - .28);
    if (protrude < 1.2) continue; // رصيف أضيق من شراع آمن: بلا شراع
    sails.push({ building: sg.building, name: sg.name, face: sg.face,
      district: b.district, color: DISTRICT_PAVING[b.district],
      x: sg.x - dir[0] * .06, z: sg.z - dir[1] * .06,
      width: Math.min(sg.shopW * .88, 11.5), protrude, toAsphalt,
      skew: (hash01(sg.building * 7919 + 13) < .5 ? -1 : 1) * .85,
      attachY: 5.58, outerY: 4.94, bottom: 4.94,
      signTop: sg.bottom + sg.h, signHalfW: sg.w / 2,
      // دعامتان: قاعدة على الواجهة عند ±strutU (بره حافة اليافطة
      // بـ>=.95م مقاسة) على ارتفاع 3.95م فوق المظلة/البواكي،
      // وطرف عند الركن الخارجي المزاح قطريًا نفسه.
      supports: 2, strutU: Math.min(sg.shopW * .88, 11.5) / 2 - .35,
      strutBaseY: 3.95, strutTopY: 4.91 });
  }
  return sails;
}

// تشجير شوارع مصري (شريحة مدينة+أداء فوق r193): الشوارع كانت
// عريانة بلا ضل ولا لون غير النخل، فشجر فيكس وبونسيانا حمراء
// وجاكرندا بنفسجية على أركان تقاطعات مختارة بهاش حتمي (لا كل
// ركن: كسر انتظام) وشجرتين كبيرتين في كل قطعة فاضية جنب حارتها
// القطرية. النوع من الحي المتموّج (بونسيانا كورنيش/سوق،
// جاكرندا راقي/سكني، فيكس شعبي) والارتفاع/الميل/نصف القطر
// متفاوتة. الجذع على رصيف الركن (8.25م من محور الطريق، بره
// الأسفلت 7م) والمظلة مائلة نحو التقاطع كشجر الشوارع الحقيقي،
// قاعها >=3.65م فخلوص العربية/الشاحنة محفوظ، ونصف قطرها
// مسقوف ببعدها عن أقرب واجهة/عمود نور فلا تخترق بلكونة ولا
// تبتلع كرة لمبة. حارس صريح ضد المباني/نقاط المحلات/المداخل/
// الأعمدة/النخل/المصدّمات القائمة/البنزينة/الخدمات/الجامع/
// المستشفى/الميادين، فلا مسار ولا نقطة تفاعل تُمس. نقية بلا
// rnd فخريطة المدينة/المحلات ثابتة حرفيًا.
export function planStreetTrees(plan) {
  const PALETTE = {
    ficus: { top: [0x1f5c2e, 0x276b34, 0x1d5238, 0x2f7a3a],
      under: [0x1a4524, 0x1f5c2e, 0x173d26] },
    poinciana: { top: [0xb02a18, 0xc23a1e, 0x9c2415, 0xcc4a24],
      under: [0x2f6b30, 0x276b34, 0x1f5c2e] },
    jacaranda: { top: [0x64479e, 0x7355ad, 0x573d8f],
      under: [0x2a6b40, 0x1f5c2e, 0x2f6b30] },
  };
  const MIX = { // [نوع, وزن تراكمي] لكل حي
    corniche: [['poinciana', .55], ['ficus', 1]],
    market: [['ficus', .6], ['poinciana', 1]],
    popular: [['ficus', .85], ['poinciana', 1]],
    upscale: [['jacaranda', .55], ['ficus', 1]],
    residential: [['ficus', .7], ['jacaranda', 1]],
  };
  const distRect = (x, z, r) => Math.hypot(
    Math.max(r.minX - x, 0, x - r.maxX),
    Math.max(r.minZ - z, 0, z - r.maxZ));
  const keepOut = [plan.gas.rect, MOSQUE.rect, HOSPITAL.rect,
    ...(plan.services || []).map(sv => sv.rect)];
  const clear = (x, z, minBuilding) =>
    plan.buildings.every(b => distRect(x, z, b.rect) >= minBuilding) &&
    plan.shopSpots.every(s => Math.hypot(s.x - x, s.z - z) >= 3) &&
    plan.entrances.every(e => Math.hypot(e.x - x, e.z - z) >= 2.4) &&
    plan.lamps.every(l => Math.hypot(l.x - x, l.z - z) >= 2.6) &&
    plan.palms.every(p => Math.hypot(p.x - x, p.z - z) >= 3) &&
    keepOut.every(r => distRect(x, z, r) >= .45) &&
    plan.squares.every(q => q.r <= 3 ||
      Math.hypot(q.x - x, q.z - z) >= 9.8) &&
    !plan.colliders.some(c => x + .32 > c.minX && x - .32 < c.maxX &&
      z + .32 > c.minZ && z - .32 < c.maxZ);
  const trees = [];
  const addTree = (x, z, kind, seedN, leanX, leanZ) => {
    const big = kind === 'lot';
    const cx = x + leanX, cz = z + leanZ; // مركز المظلة مائل عن الجذع
    const district = districtAtWavy(x, z).id;
    const pick = hash01(seedN * 2654435761 + 1013904223);
    const species = (MIX[district] || MIX.residential)
      .find(([, w]) => pick < w)[0];
    const pal = PALETTE[species];
    let r = big ? 2.75 + hash01(seedN * 40503 + 7) * .55
      : 2.15 + hash01(seedN * 40503 + 7) * .6;
    const dFacade = Math.min(...plan.buildings.map(b =>
      distRect(cx, cz, b.rect)));
    const dLamp = Math.min(...plan.lamps.map(l =>
      Math.hypot(l.x - cx, l.z - cz)));
    r = Math.max(1.6, Math.min(r, dFacade + 1.0, dLamp - .3));
    let h = big ? 5.3 + hash01(seedN * 22695477 + 13) * 1.0
      : 4.7 + hash01(seedN * 22695477 + 13) * 1.0;
    h = Math.max(h, 3.65 + r * .51); // قاع كرة المظلة فوق أي مركبة
    trees.push({ x, z, cx, cz, kind, district, species, h, r,
      ry: hash01(seedN * 1103515245 + 29) * Math.PI,
      color: pal.top[Math.floor(hash01(seedN * 134775813 + 43) *
        pal.top.length) % pal.top.length],
      underColor: pal.under[Math.floor(hash01(seedN * 69069 + 59) *
        pal.under.length) % pal.under.length],
      bottom: h - r * .51 });
  };
  for (const rx of plan.roadCenters) for (const rz of plan.roadCenters)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = rx + sx * 8.25, z = rz + sz * 8.25;
      if (Math.abs(x) > 176 || Math.abs(z) > 176) continue;
      // أركان المحاور المركزية أكثف (شارع رئيسي/سوق) والأطراف
      // أخف: نمط غير منتظم لا شبكة شجر جديدة فوق شبكة الطرق.
      const p = (Math.abs(rx) <= 60 || Math.abs(rz) <= 60) ? .58 : .38;
      const seedN = (rx + 200) * 1009 + (rz + 200) * 37 + sx * 7 + sz * 13;
      if (hash01(seedN * 1664525 + 71) >= p) continue;
      if (!clear(x, z, .95)) continue;
      addTree(x, z, 'corner', seedN, -sx * .8, -sz * .8);
    }
  const occupied = new Set([...plan.buildings.map(b => `${b.x},${b.z}`),
    ...(plan.services || []).map(sv => `${sv.x},${sv.z}`)]);
  const reservedAt = new Set((plan.reserved || [])
    .map(r => `${r.x},${r.z}`));
  let lotN = 0;
  for (let bx = -CITY_SIZE / 2 + BLOCK / 2; bx < CITY_SIZE / 2; bx += BLOCK)
    for (let bz = -CITY_SIZE / 2 + BLOCK / 2; bz < CITY_SIZE / 2; bz += BLOCK)
      for (const [ox, oz] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
        const x = bx + ox, z = bz + oz;
        if (occupied.has(`${x},${z}`) || reservedAt.has(`${x},${z}`) ||
          (x === -41 && z === 41) || (x === 79 && z === -19)) continue;
        lotN++;
        const sx = Math.sign(ox), sz = Math.sign(oz);
        // شجرتان على جانبي الحارة القطرية (عمودي عليها ±4.4م
        // وإزاحة طولية متعاكسة) فالقطعة تبقى ممرًا مظلّلًا لا سدًا.
        for (const side of [-1, 1]) {
          const tx = x + sz * side * 3.1 - sx * side * 1.6;
          const tz = z - sx * side * 3.1 - sz * side * 1.6;
          if (!clear(tx, tz, 1.1)) continue;
          addTree(tx, tz, 'lot', lotN * 101 + side * 17,
            (hash01(lotN * 40503 + side) - .5) * .9,
            (hash01(lotN * 22695477 + side) - .5) * .9);
        }
      }
  const species = {};
  for (const t of trees) species[t.species] = (species[t.species] || 0) + 1;
  return { trees, species,
    corner: trees.filter(t => t.kind === 'corner').length,
    lot: trees.filter(t => t.kind === 'lot').length, lots: lotN };
}

/* ===== بناء المشهد ===== */
function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return { c, g: c.getContext('2d') };
}
function finishCanvas(THREE, c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function canvasTex(THREE, w, h, draw, rnd) {
  const cv = makeCanvas(w, h);
  if (!cv) return null;
  draw(cv.g, w, h, rnd);
  return finishCanvas(THREE, cv.c);
}
// أطلس حائط فقط (جولة 0015): النوافذ/البلكونات هندسة حقيقية، فلا رسم مسطح
// فوق الأرضي. الخلية تمثل 20م عرضًا × 43.4م ارتفاعًا (14 دورًا) وقصّ UV
// بالمتر مثبّت من الأرض، فخطوط الأدوار عند مضاعفات 3.1م تصطف مع الهندسة
// مهما كان ارتفاع المبنى (المدّ القديم كان يمدّ 8 أدوار مرسومة على 4-14 دورًا).
export const WALL_W = 20, WALL_H = 43.4;
// محارة واجهات المحلات لكل نوع (كانت كلها #d7b48f واحدًا عقيمًا):
// ألوان مصرية دافئة متمايزة بلا رمادي، والخامة/الخطوط كما هي.
export const SHOP_WALL_C = ['#e3c39a', '#d8b48c', '#bfe0cc', '#e6d3ae',
  '#d9c8a9', '#e8c9b0', '#c2e2dc', '#ecd9a8', '#dfb49a', '#d0c2e6',
  '#cfe0ea', '#e5d8c8', '#dcc49a', '#c8d8b8', '#e8c8c0', '#d9b380'];
export const PLAIN_WALL_C = ['#dcb98a', '#a9714b', '#d8e0c8', '#e0aa8a'];
// دهان صدور بلكونات لكل عمارة (كانت رمادية موحدة في Low، حكم
// سيف r221): طيني/تركوازي/خردلي/زيتوني/وردي/أزرق مغبر/رملي.
export const BALCONY_C = [0xc46a4a, 0x2e7d8c, 0xd9a441, 0x7d8b5a,
  0xc98a7d, 0x5a7d9a, 0xe0cfa8, 0xa85f46];
export const balconyColorOf = building =>
  BALCONY_C[Math.floor(hash01(building * 40503 + 777) *
    BALCONY_C.length) % BALCONY_C.length];
function drawWall(g, x0, y0, w, h, variant, rnd) {
  const shop = variant < SHOPS.length ? SHOPS[variant] : null;
  const plain = PLAIN_WALL_C[variant - SHOPS.length] || '#dcb98a';
  const brick = variant === SHOPS.length + 1;
  const pxM = h / WALL_H; // بكسل لكل متر رأسيًا
  g.save(); g.translate(x0, y0); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.fillStyle = shop ? SHOP_WALL_C[variant] : plain; g.fillRect(0, 0, w, h);
    if (brick) { // طوب مكشوف بمقياس ثابت: صف 0.22م، قالب 0.45م تقريبًا
      g.strokeStyle = 'rgba(90,40,25,.4)'; g.lineWidth = 1;
      const rowH = .22 * pxM;
      for (let y = h; y > 0; y -= rowH) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        const off = (Math.round((h - y) / rowH) % 2) * 2.3;
        for (let x = off; x < w; x += 4.6) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - rowH); g.stroke(); } }
    }
    // حزم دهان لكل دور (توحة seq989: الواجهة لون واحد مسطح): إشارة
    // منخفضة التردد (3.1م × عرض الواجهة) تنجو من mip الـLow بعكس
    // النقط الصغيرة تحت. hash01 فقط بلا rnd فلا تتزحزح أي خلية أو
    // مستهلك rnd بعدها؛ alpha <=.12 (محلات <=.10، طوب النصف) وبعض
    // الأدوار بلا حزمة حتى لا يصير مخططًا منتظمًا. صفر مثلثات/draws.
    for (let f = 0; f * 3.1 < WALL_H; f++) {
      if (shop && f === 0) continue; // أرضي المحل: شريطه وواجهته 3D
      const hb = hash01(variant * 100003 + f * 7919 + 17);
      if (hb < .18) continue; // 17:00: أدوار سادة 35%->18% (فحص 03)
      const bandC = ['255,240,214', '128,72,48', '46,125,140']
        [Math.floor(hash01(variant * 31337 + f * 104729) * 3) % 3];
      const alpha = (.10 + hb * .12) /*17:00 سقف .22*/ * (brick ? .5 : shop ? .83 : 1);
      g.fillStyle = `rgba(${bandC},${alpha.toFixed(3)})`;
      g.fillRect(0, h - (f + 1) * 3.1 * pxM, w, 3.1 * pxM);
    }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(60,45,30,${rnd() * .09})`;
      g.fillRect(rnd() * w, rnd() * h, 3, 3); }
    for (let i = 0; i < 26; i++) { // بقع محارة/ترقيع كبيرة بلا ارتباط بفتحات
      g.fillStyle = `rgba(${rnd() < .5 ? '255,244,220' : '96,72,50'},${.04 + rnd() * .07})`;
      g.fillRect(rnd() * w, rnd() * h, 14 + rnd() * 42, 10 + rnd() * 30); }
    for (let f = 1; f * 3.1 < WALL_H; f++) { // خط دور عند أسفل بلاطة البلكونة
      const y = h - f * 3.1 * pxM;
      g.fillStyle = 'rgba(255,250,238,.20)'; g.fillRect(0, y - 3, w, 1);
      g.fillStyle = 'rgba(70,52,36,.34)'; g.fillRect(0, y - 2, w, 2);
      // ظل متدرج تحت بروز البلاطة 0.45م: يُقرأ عمقًا من الشارع
      // حتى لو ذاب الخط الرفيع في mip الـLow (seq989).
      for (let k = 0; k < 3; k++) {
        g.fillStyle = `rgba(70,52,36,${[.20, .12, .06][k]})`;
        g.fillRect(0, y + k * .15 * pxM, w, .15 * pxM);
      } }
    for (let i = 0; i < 18; i++) { // سيلان مطر رأسي
      g.fillStyle = `rgba(66,50,36,${.05 + rnd() * .08})`;
      const sx = rnd() * w, sy = rnd() * h * .8; g.fillRect(sx, sy, 2, 30 + rnd() * 90); }
    if (shop) { // شريط أرضي بلون المحل خلف إطار الواجهة 3D (الاسم على اليافطة)
      const gy = h - 3.1 * pxM;
      g.fillStyle = '#c9a87e'; g.fillRect(0, gy, w, 3.1 * pxM);
      g.fillStyle = shop.signBg; g.globalAlpha = .5; g.fillRect(0, gy, w, 4); g.globalAlpha = 1;
    }
    // سيلان من خطوط الأدوار السفلى (hash، الثلثان الأوسطان حتى لا
    // يُقصّ في المباني الضيقة) + رطوبة قاع متدرجة 0-2.2م فوق الوزرة.
    for (let i = 0; i < 10; i++) {
      const hs = hash01(variant * 65599 + i * 8191 + 3);
      const f0 = 1 + Math.floor(hs * 4) % 4;
      g.fillStyle = `rgba(66,50,36,${(.10 + hs * .06).toFixed(3)})`;
      g.fillRect(w * (.25 + hash01(variant * 4099 + i * 131) * .5),
        h - f0 * 3.1 * pxM, 3 + hs * 3, (.8 + hs * 1.2) * pxM);
    }
    for (let k = 0; k < 8; k++) {
      g.fillStyle = `rgba(74,58,40,${(.20 * (1 - k / 8)).toFixed(3)})`;
      g.fillRect(0, h - (k + 1) * .275 * pxM, w, .275 * pxM);
    }
    g.fillStyle = 'rgba(58,44,30,.35)'; g.fillRect(0, h - .6 * pxM, w, .6 * pxM); // وزرة متسخة
  g.restore();
}

// جيل البناء: كل بناء جديد يلغي تحميلات البناء الأقدم المؤجلة، وdispose()
// يلغي تحميلات هذا البناء نفسه، فلا يصل تكستشر متأخر لمدينة ميتة/مستبدلة.
let cityGeneration = 0;
// البناء مولّد دفعات: كل yield حدّ قسم حقيقي (طرق/مباني/محلات/فتحات...)
// بقيمة تقدم 0..1. buildCity يفرّغه متزامنًا (عقد قديم)، وbuildCityAsync
// يتنفس بين الدفعات فلا كتلة متزامنة واحدة تجمّد اللودر.
function* buildCitySteps(THREE, { seed = 20261230 } = {}) {
  const generation = ++cityGeneration;
  let disposed = false;
  const deferredCancels = new Set();
  const alive = () => !disposed && generation === cityGeneration;
  // تقطيع أدق داخل الأقسام (ناصر، فوق دفعات رفاعي القسمية): الكتل الذرية
  // الباقية كانت أطالس الكانفس وحلقة واجهات المحلات وquadGeo الفتحات.
  // due() بميزانية 24ms عملًا ثم yield بنفس prog الحالي (لا رجوع في
  // التقدم)، وكل yield حد عنصر كامل بنفس ترتيب التنفيذ حرفيًا: لا توازي
  // ولا إعادة ترتيب، فـrnd وtrim/spill وترتيب الأبناء والعدّادات ثابتة.
  // في البناء المتزامن تُفرَّغ الـyields فورًا فلا يتغير العقد ولا الناتج.
  let prog = 0;
  const nowMs = () => (typeof performance !== 'undefined' && performance.now)
    ? performance.now() : Date.now();
  let sliceAt = nowMs();
  const due = () => {
    const t = nowMs();
    if (t - sliceAt < 24) return false;
    sliceAt = t; return true;
  };
  const plan = planCity(seed);
  // حارس نخل تمارا: ترحيل ما وقع في زيبرا/أسفلت تقاطع/مدخل جسر قبل
  // البناء، ومصدّم جذع ±0.3م لكل نخلة بره بلاطة الكورنيش (المحجوبة
  // أصلًا بصندوقها) فيصل للتاكسي والبطل من نفس مصفوفة colliders.
  const palmGuard = guardPalms(plan.palms, plan.roadCenters);
  plan.palms = palmGuard.palms;
  for (const p of plan.palms) if (p.z > -188)
    plan.colliders.push({ minX: p.x - PALMS.trunkR, maxX: p.x + PALMS.trunkR,
      minZ: p.z - PALMS.trunkR, maxZ: p.z + PALMS.trunkR, kind: 'palm', top: 6 });
  let s = (seed ^ 0x9e3779b9) >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const group = new THREE.Group(); group.name = 'naser-city';
  const detail = new THREE.Group(); detail.name = 'city-detail'; group.add(detail);
  let drawCalls = 0, triangles = 0;
  const dummy = new THREE.Object3D();
  // تقسيم مكاني (شريحة أداء Low): أثقل buckets كانت مدمجة على مستوى
  // المدينة كلها فكرة إحاطتها ~250م والـfrustum لا يحجبها أبدًا، فيُرسَم
  // كل مثلثاتها كل فريم مهما كان اتجاه الكاميرا. دلوقتي تتقسم خلايا
  // 120م (3x3 على المدينة + صف كورنيش) فيحجب الـfrustum ما خلف
  // الكاميرا/جانبها، وفي Low تُخفى الخلية كلها لو أقرب نقطة فيها أبعد
  // من حد نوعها (updateCulling تحت) — حد سخي 210م فوق ضباب Low
  // (95..330م) فلا فراغ بصري: الفتحات/الترم عند 210م أصلًا
  // ~50% ضباب وأصغر من بكسل. الثمن draw calls مرسومة أكثر بقليل
  // (خلية مرئية لكل bucket بدل واحد) مقابل مثلثات مرسومة أقل بكثير؛
  // لذلك التقسيم للأثقل فقط (فتحات/ترم، وتفاصيل بلكونة/تجويف مخفية
  // في Low أصلًا) لا لكل bucket صغير. الأرقام في tests/city.test.mjs.
  // المباني/الطرق/الأسطح بلا تقسيم: صورة المدينة البعيدة تفضل كاملة.
  const CELL = 120, chunks = [];
  let quality = 'high', cullAt = null;
  const cellOf = (x, z) => [Math.floor((x + 180) / CELL), Math.floor((z + 180) / CELL)];
  const registerChunk = (mesh, cx, cz, kind, tris, limit, detailChunk = false,
      lowTris = tris) => {
    mesh.name = `chunk-${kind}-${cx}-${cz}`;
    chunks.push({ mesh, cx, cz, kind, tris, lowTris, limit, detail: detailChunk });
    return mesh;
  };
  // LOD Low فقط بصفر draw calls جديدة: فهارس مرتبة (يبقى ثم
  // يسقط) تُقصّ بـdrawRange على نفس الـMesh، وmedium/high
  // يرجعان للفهرس الكامل. setDrawRange رسميًا في THREE الحقيقي،
  // وخاصية مباشرة لstub الاختبارات الذي يقرأها عدّاد low-budget.
  const lowDropRanges = []; // {mesh, keep} بعدد فهارس الباقي في Low
  const setDrawRangeCount = (geo, count) => {
    if (geo.setDrawRange) geo.setDrawRange(0, count);
    else geo.drawRange = { start: 0, count };
  };
  // إخفاء مسافة Low فقط؛ في medium/high كل الخلايا ظاهرة والـfrustum
  // وحده يحجب. يُستدعى من onBeforeRender الأرض بموضع الكاميرا (بلا
  // تعديل مضيف) أو مباشرة من المضيف/الاختبار. يرجع عدّاد الخلايا
  // والمثلثات الظاهرة بالمسافة (قبل حجب frustum الإضافي).
  const updateCulling = (x, z) => {
    cullAt = [x, z];
    let visibleChunks = 0, visibleTris = 0, chunkTris = 0;
    // عدّ فعلي بالجودة: خلايا الفتحات في Low بلا quads الـlowDrop
    // (lowTris تحت)، وباقي الخلايا مثلثاتها كما هي في كل جودة.
    const trisOf = c => quality === 'low' ? (c.lowTris ?? c.tris) : c.tris;
    for (const c of chunks) {
      if (!(quality === 'low' && c.detail)) chunkTris += trisOf(c);
      const x0 = c.cx * CELL - 180, z0 = c.cz * CELL - 180;
      const dx = Math.max(x0 - x, 0, x - (x0 + CELL));
      const dz = Math.max(z0 - z, 0, z - (z0 + CELL));
      c.mesh.visible = quality !== 'low' || Math.hypot(dx, dz) <= c.limit;
      if (c.mesh.visible && !(quality === 'low' && c.detail)) {
        visibleChunks++; visibleTris += trisOf(c);
      }
    }
    return { visibleChunks, totalChunks: chunks.length, visibleTris, chunkTris };
  };
  const inst = (geo, mat, mats, { shadow = false, receive = false, colors = null,
      parent = group, chunkKind = null, chunkLimit = 190 } = {}) => { // r205 LOW_LOD.cityChunkHideM
    if (!mats.length) return null;
    const idx = geo.index ? geo.index.count : geo.attributes.position.count;
    const per = idx / 3;
    triangles += per * mats.length;
    // تقسيم حسب خلية موضع كل instance (M يوسم المصفوفة بموضعها)؛
    // بلا وسم (لا يحدث في البناء الحالي) يرجع bucket واحدًا آمنًا.
    let groups = [[null, mats, colors]];
    if (chunkKind && mats.every(m => typeof m._px === 'number')) {
      const byCell = new Map();
      mats.forEach((mtx, i) => {
        const [cx, cz] = cellOf(mtx._px, mtx._pz), key = cx + ',' + cz;
        if (!byCell.has(key)) byCell.set(key, [cx, cz, [], []]);
        const g = byCell.get(key); g[2].push(mtx); if (colors) g[3].push(colors[i]);
      });
      groups = [...byCell.values()].map(([cx, cz, ms, cs]) =>
        [[cx, cz], ms, colors ? cs : null]);
    }
    const made = groups.map(([cell, ms, cs]) => {
      const m = new THREE.InstancedMesh(geo, mat, ms.length);
      ms.forEach((mtx, i) => { m.setMatrixAt(i, mtx); if (cs) m.setColorAt(i, cs[i]); });
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere?.(); // كرة إحاطة الخلية: frustum يحجب البعيد/الخلفي
      m.castShadow = shadow; m.receiveShadow = receive;
      m.matrixAutoUpdate = false;
      parent.add(m); drawCalls++;
      if (cell) registerChunk(m, cell[0], cell[1], chunkKind, per * ms.length,
        chunkLimit, parent === detail);
      return m;
    });
    return made.length === 1 ? made[0] : made;
  };
  const M = (x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) => {
    dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(rx, ry, rz); dummy.updateMatrix();
    const m = dummy.matrix.clone(); m._px = x; m._pz = z; // وسم خلية التقسيم
    m._py = y; m._sx = sx; m._sy = sy; m._sz = sz; m._ry = ry; // وسم بطن/سطح trim
    return m;
  };
  // صندوق واجهة (مظلة/تكييف) بمصفوفة يدوية Ry(dir)*Rx(slope):
  // المحلي +z دائمًا لبره الشارع و-z ملاصق للحائط مهما كانت
  // الواجهة، فيُحذف وجهه الخلفي من الهندسة (boxGeoWithoutFace(5)
  // تحت: 10 بدل 12 مثلثًا) بلا draw calls جديدة. مواضع الأركان
  // مطابقة حرفيًا للترميز القديم (مقياس مبدّل + rx/rz حسب الجهة)
  // — تحقق عددي بأركان الجهات الأربع، واختبار perf-low يقيس
  // المثلثات. يدوي بلا Euler order حتى يعمل مع THREE stub
  // الاختبارات الذي يتجاهل order. الثمن: UV قماش المظلة على
  // واجهات E/W يتبدل محوراه (نسيج محايد، والشرائط instanceColor).
  const Mface = (x, y, z, w, h, d, dir, slope = 0) => {
    const cs = Math.cos(slope), sn = Math.sin(slope);
    const m = new THREE.Matrix4();
    m.elements = [
      w * dir[1], 0, -w * dir[0], 0,
      h * sn * dir[0], h * cs, h * sn * dir[1], 0,
      d * cs * dir[0], -d * sn, d * cs * dir[1], 0,
      x, y, z, 1];
    m._px = x; m._pz = z; m._py = y;
    m._sx = w; m._sy = h; m._sz = d; m._ry = Math.atan2(dir[0], dir[1]);
    return m;
  };
  const std = o => new THREE.MeshStandardMaterial(o);
  // تكستشرات AI WebP لتمارا (seq466/467، حزمة p): تحميل غير متزامن، والخامة
  // الإجرائية/اللون السادة يفضلوا بديل لحد التحميل ولو فشل — لا أسطح سوداء.
  const aiTex = (file, rx, ry, apply) => {
    if (typeof document === 'undefined' || !THREE.TextureLoader) return;
    const url = new URL('../../assets/textures/' + file, import.meta.url).href;
    new THREE.TextureLoader().load(url, tex => {
      if (!alive()) { tex.dispose?.(); return; } // تحميل جيل قديم/مدينة ميتة
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(rx, ry);
      apply(tex);
    }, undefined, () => {});
  };
  // UV من إحداثيات العالم XZ بالمتر: كثافة ثابتة مهما كان مقاس/اتجاه الـinstance،
  // فالطرق الرأسية والأفقية وبلاطة الكورنيش يفضلوا في buckets واحدة بلا
  // draw calls إضافية (سقف المدينة 43 في tests/city.test.mjs).
  const worldUV = (mat, tileX, tileZ) => {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTamaraTile = { value: new THREE.Vector2(tileX, tileZ) };
      sh.vertexShader = 'varying vec2 vTamaraXZ;\n' + sh.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
         vec4 tamaraWP = modelMatrix *
         #ifdef USE_INSTANCING
           instanceMatrix *
         #endif
           vec4(transformed, 1.0);
         vTamaraXZ = tamaraWP.xz;`);
      sh.fragmentShader = 'varying vec2 vTamaraXZ;\nuniform vec2 uTamaraTile;\n' +
        sh.fragmentShader.replace('#include <map_fragment>',
        `#ifdef USE_MAP
           diffuseColor *= texture2D(map, vTamaraXZ / uTamaraTile);
         #endif`);
    };
    mat.customProgramCacheKey = () => 'tamara-world-uv';
    return mat;
  };
  const deferredShopTex = []; // تسجيل مؤجلات المحلات يُرحَّل لذيل البناء (تحت)
  const trimMats = [], trimColors = []; // صناديق صلبة ملوّنة: مداخل/يفط/جدار بحري/مقاعد/درجات
  const landmarkParts = []; // قبة/مئذنة/تيجان كوبري: تُدمج مع معالم الحجر تحت
  let landmarkTrimBoxes = 0, landmarkQuads = 0, balconyLowQuads = 0;
  let landmarkFaceQuads = 0; // 19:30 شبابيك/شرائط معالم وجه فقط
  let balconyRailOpenQuads = 0, balconyRailOpenCount = 0; // 18:30 سور دور4 مفتوح
  let balconyRailCopingLow = 0, busStopGlassFrameQuadBoxes = 0; // 23:15 كوبنج سور + تمويل إطارات زجاج مواقف
  let balconyRailEndStripLow = 0, balconyRailInnerLow = 0; // 00:15 أطراف أمامية + وجه داخلي
  let balconyFloor23UnderLow = 0, balconyUnderFlushLow = 0, landmarkSideQuadBoxes = 0; // 00:30 بطن دورَي2/3 + صناديق معالم جوانب فقط مدفونة السطح
  const beach = planBeach(); // شاطئ/شماسي حتمية، تُرسم في buckets قائمة
  const irregular = planIrregularMassing(plan); // كتل سطح مائلة + حارات قطرية (trim)
  const annexByBuilding = new Map(irregular.annexes.map(a => [a.building, a]));
  let irregularAnnexes = 0; // ما وُضع فعلًا بعد تجنّب الخزان/الطبق (تحت)
  let sidewalkCrates = 0; // صناديق حياة رصيف أمام محلات مفتوحة (تحت)
  let sidewalkPlanters = 0; // أحواض زرع أمام محلات مفتوحة بلا صناديق (تحت)
  // حياة إضافية في trim المُقسّم خلايا (شريحة أداء+مدينة): صفر
  // draw calls جديدة، وتُحجب بالمسافة/frustum مع خليتها في Low.
  let cornicheFlags = 0, seaBoats = 0, lifeguardTowers = 0, beachCabins = 0;
  let laundryCloths = 0, shopLanterns = 0, cornerPaving = 0, cornicheBenches = 0;
  let openingFrameLow = 0, openingFrameDetail = 0, openingInnerDetail = 0;
  let balconyDoorFrameMovedLow = 0, balconyDoorHandlesLow = 0; // 22:45 باب بلكونة الشريط
  let openingFrameLowDrop = 0, balconyLowDropQuads = 0; // تعويض مثلثات الشجر في Low
  let trimUndersideLowDrop = 0, facadeUndersideLowDrop = 0, lanternLowDropQuads = 0;
  let bikeRacks = 0, volleyNets = 0, fountainJets = 0;
  let fishingRods = 0, railingPlanters = 0, curbPaintSegs = 0;
  let curbBlocks = 0, curbRampBlocks = 0, curbEndCaps = 0, cornicheBollards = 0, bollardShadows = 0, mouthRamps = 0; // du/dw/dx // بردورة رئيسي (planMainStreetCurbs)
  let roadArrows = 0; // أسهم اتجاه الأسفلت (dr)
  let cycleLaneSegs = 0, cycleLaneQuads = 0; // dv: مسار دراجات الكورنيش
  let busStops = 0, busStopBoxes = 0, busStopSideQuadBoxes = 0, busStopEndQuadBoxes = 0, busStopFbQuadBoxes = 0, busStopFrontQuadBoxes = 0, busPassengers = 0, busNameBoards = 0, busStopBraceQuadBoxes = 0, busStopApproachFlags = 0; // مواقف (bb/bd)؛ dd دعامات؛ dh علم اقتراب
  let roadStuds = 0; // عواكس طريق (bh)
  let speedBumps = 0, speedBumpModules = 0, speedBumpBuriedEnds = 0; // مطبات (bi) + وجوه نهايات مدفونة محذوفة (cg)
  let bumpSigns = 0, bumpSignBoxes = 0, bumpSignQuadBoxes = 0; // لافتات مطب (bj/ce)
  let manholes = 0, drainGrates = 0, drainageBoxes = 0, drainagePitQuads = 0; // ch: حفر شبكات سطحية // بالوعات/تصريف (bk)
  let parkingBays = 0, parkingBayQuads = 0; // بايات ركن (cb)
  let parkedCars = 0; // عربيات مركونة (ci)
  let streetNameSigns = 0, streetNameBoxes = 0, streetNameFaces = 0, streetNameQuadBoxes = 0; // لافتات أسماء (bm)
  let busPoleSignFaces = 0, busPoleCapQuads = 0; // dk وجها اليافطة؛ dp quads غطاء العمود الإضافية (بطن+تنورة)
  let ahwaSets = 0, flatQuadSegs = 0;
  let alleyDashes = 0, towelQuads = 0, foamQuads = 0, lowSillQuads = 0;
  let entranceDetailQuads = 0, glassPatternQuads = 0; // جولة 17:30
  let shopDisplays = 0, landmarkBoxes = 0; // طاولات عرض محلات + صناديق معالم (trim)
  let shopBladeSigns = 0, shopBladeGlowTris = 0, identityFlatSegs = 0;
  let shopShuttersClosed = 0, shopShuttersHalf = 0;
  let shopInteriorStretchAfterMax = 0, shopInteriorRepeatMax = 1; // سماح 18:30 // شيش محلات مقفول/نصف (سماح 17:45) // يفط عمودية + بلاط هوية r181
  // أنواع خدمية لها يافطة عمودية نصية من الأطلس (تحت)؛ تعريف واحد
  // مشترك حتى لا يحصل المحل على يافطتين عموديتين (سماح 14:30:
  // كانت 28 محلًا من 70 بيافطة لون بلا نص + يافطة نص معًا).
  const BLADE_KINDS = new Set(['pharmacy', 'mobile', 'barber', 'clothes', 'stationery', 'laundry']);
  let hopscotchCourts = 0, openingGlowTris = 0;
  // صناديق واجهة ظهرها داخل الحائط/ملاصق له (put تحت): quads
  // بلا وجه خلفي ملحومة في خلايا الفتحات بدل صناديق trim.
  let facadeQuadBoxes = 0, facadeQuadUndersides = 0, frontageQuadTris = 0;
  let hiddenFaceBoxes = 0, hiddenFaceTrisSaved = 0; // وجوه مدفونة محذوفة تموّل عمق Low (جولة 14:30)
  // LOD Low (شريحة أداء): سطح/جانبا صندوق الواجهة الرفيع
  // (عمق <=0.4م) lowDrop يسقطان بـdrawRange، وحواف سمك اليفط
  // كذلك، والمظلات بهندسة Low بلا جوانب/ظهر في نفس الـMesh.
  let facadeLowDropQuads = 0, signLowDropTris = 0;
  let awningMesh = null, metalAwningMesh = null, awningGeoHigh = null, awningGeoLow = null;
  const festoon = planFestoon(plan); // حبال زينة الشارع الرئيسي (تحت)
  // بطون صناديق trim المرتفعة (شريحة أداء night10): صندوق trim
  // بلا وجه سفلي (10 بدل 12 مثلثًا)، والبطن الظاهر فعلًا (قاع
  // >0.55م وعمق >=9سم) يرجع quad واحدًا (مثلثان) في خلايا
  // الفتحات القائمة، وبطون الكورنيش (z<-180، لا خلايا فتحات
  // هناك) مدمجة في معالم الحجر. البطون
  // الأرضية/الرفيعة (<9سم: شرائح شيش/أعلام/شراع) لا تُرسم.
  const trimUndersides = [], cornicheUndersides = [];
  const umbrellaCanopies = []; // قباب شماسي تُدمج مع معالم الحجر تحت
  let frondMesh = null, frondConeGeo = null, frondCrossGeo = null;
  const cityLife = planCityLife(plan); // حارات بينية + عربيات كورنيش + فوط شاطئ (trim)
  const streetIdentity = planStreetIdentity(plan); // هوية أحياء/بوابات جسور/ساحات خدمات r181
  const districtGateways = planDistrictGateways(plan); // بوابات أحياء قوسية r187
  const shopSails = planShopSails(plan); // أشرعة ظل محلات مائلة r217
  let gatewayFins = 0, bridgeStripes = 0, landmarkTextSigns = 0;
  const spillMats = [], spillColors = []; // انسكاب ضوء المحلات: bucket مستقل لخامة متوهجة (سماح)
  const pushTrim = (mtx, color, noUnderside = false) => {
    trimMats.push(mtx); trimColors.push(color);
    // بطن ظاهر لصندوق مرتفع: quad بمصفوفة الصندوق نفسها ولونه،
    // في خلية الفتحات القائمة (أو Mesh بطون الكورنيش). بلا
    // elements (stub اختبار المدينة) يُتخطى البطن فقط.
    if (noUnderside || !mtx.elements || mtx._py - mtx._sy / 2 <= .55 ||
        Math.min(mtx._sx, mtx._sz) < .09) return;
    const e = mtx.elements;
    const corner = (lx, lz) => [
      e[0] * lx + e[4] * -.5 + e[8] * lz + e[12],
      e[1] * lx + e[5] * -.5 + e[9] * lz + e[13],
      e[2] * lx + e[6] * -.5 + e[10] * lz + e[14]];
    const down = [-e[4], -e[5], -e[6]];
    const dl = Math.hypot(...down) || 1;
    const quad = [corner(-.5, -.5), corner(.5, -.5), corner(.5, .5),
      corner(-.5, .5),
      [color.r ?? 1, color.g ?? 1, color.b ?? 1],
      down.map(v => v / dl)];
    if (mtx._pz < -180 || Math.abs(mtx._px) > 180)
      cornicheUndersides.push(quad);
    else {
      // بطن صندوق رفيع عالٍ (غسيل/حبل زينة/ذراع) يسقط في Low
      // وحده تعويضًا لشجر الشوارع؛ بطون الأقواس/الأسطح العريضة
      // والمنخفضة عند العين تفضل كما هي.
      if (mtx._py - mtx._sy / 2 > 3.6 &&
          Math.min(mtx._sx, mtx._sz) < .4) {
        quad.lowDrop = true; trimUndersideLowDrop++;
      }
      trimUndersides.push(quad);
    }
  };
  // بلاطات مسطحة (حارات/دهان رصيف/بلاط ركن، سمكها 5-7سم):
  // كانت صناديق trim بـ10 مثلثات 8 منها جوانب لا تُقرأ من
  // الشارع، وسطحها العلوي وحده quad بمثلثين يُلحم في خلية
  // الفتحات القائمة كالبطون فوق (صفر draw calls، وحجب خلية
  // 185م بدل 210م: بلاطة عند 185م في ضباب Low غير مقروءة
  // أصلًا). نفس الموضع/المقاس/اللون ونفس سطح المشي البصري،
  // وبلا مصدّم كما كانت. أعلام الزينة quads مزدوجة الوجه
  // تنضم لنفس اللحام تحت.
  const openingQuads = [];
  const pushFlat = (mtx, color) => {
    const y = mtx._py + mtx._sy / 2, hw = mtx._sx / 2, hd = mtx._sz / 2;
    const c = Math.cos(mtx._ry || 0), s = Math.sin(mtx._ry || 0);
    const corner = (lx, lz) => [mtx._px + lx * c + lz * s, y,
      mtx._pz - lx * s + lz * c];
    openingQuads.push([corner(-hw, -hd), corner(hw, -hd),
      corner(hw, hd), corner(-hw, hd),
      [color.r ?? 1, color.g ?? 1, color.b ?? 1], [0, 1, 0]]);
    flatQuadSegs++;
  };
  const add = (mesh, tris) => { mesh.geometry?.computeBoundingSphere?.();
    group.add(mesh); drawCalls++; triangles += tris; return mesh; };
  const rgb = hex => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  // عمود مربع قائم قمته داخل كرة/كانوبي/قضيب وقاعه على الأرض/
  // البلاطة (أعمدة نور وبنزينة وقوائم درابزين كورنيش): وجهاه
  // العلوي والسفلي لا يُريان أبدًا، فبدل صندوق trim بـ10 مثلثات
  // 4 جوانب quad بـ8 بنفس الأركان واللون تُلحم في خلية الفتحات
  // القائمة (صفر draw calls جديدة). الثمن: خامة الفتحات بدل
  // trim وحجب مسافة Low عند 185م بدل 210م — وهو حد كرة اللمبة
  // نفسها فلا عمود بلا كرة ولا كرة بلا عمود في أي مسافة.
  let poleQuadPoles = 0;
  const pushPole = (x, z, y0, y1, half, hex) => {
    const col = rgb(hex);
    const c = [[x - half, z - half], [x + half, z - half],
      [x + half, z + half], [x - half, z + half]];
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4];
      const nx = (a[0] + b[0]) / 2 - x, nz = (a[1] + b[1]) / 2 - z;
      const nl = Math.hypot(nx, nz) || 1;
      openingQuads.push([[a[0], y0, a[1]], [b[0], y0, b[1]],
        [b[0], y1, b[1]], [a[0], y1, a[1]], col, [nx / nl, 0, nz / nl]]);
    }
    poleQuadPoles++;
  };
  // 20:15: صندوق trim سطحه مدفون داخل ما فوقه (قائم حامل
  // عجل داخل قضيبه، جسم كبينة تحت سقفها، جسم طلمبة تحت
  // غطائها، عمود كوبري داخل سطحه) يصير 4 جوانب quad في
  // خلية الفتحات القائمة (8 بدل 10 مثلثات) بنفس الأركان
  // ولون مكوّنات Color كصندوق trim، فيموّل خدّي دور2
  // بصفر draws. الثمن: خامة الفتحات وحجب Low عند حد
  // خليتها بدل trim.
  const pushSideQuads = (x, y, z, sx, sy, sz, hex) => {
    const cc = new THREE.Color(hex);
    const col = [cc.r, cc.g, cc.b];
    const x0 = x - sx / 2, x1 = x + sx / 2;
    const y0 = y - sy / 2, y1 = y + sy / 2;
    const z0 = z - sz / 2, z1 = z + sz / 2;
    openingQuads.push(
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, [0, 0, 1]],
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col, [0, 0, -1]],
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col, [1, 0, 0]],
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, [-1, 0, 0]]);
  };
  // شجر الشوارع (planStreetTrees فوق): جذع موشور مدبّب + كرة
  // مظلة إيكوسا مفلطحة بلون النوع + حوض تراب، 30 مثلثًا للشجرة، كلها soup واحد بألوان رؤوس يُدمج في Mesh
  // المعالم الحجرية القائم تحت (صفر draw calls جديدة، وظل
  // المظلة حقيقي في High لأن Mesh المعالم يلقي ظلًا أصلًا).
  // مصدّم جذع لكل شجرة بقمتها، والمواضع محروسة في الخطة ضد
  // المسار/المحلات/المداخل فلا شجرة تسد شيئًا.
  const streetTreePlan = planStreetTrees(plan);
  const streetTrees = streetTreePlan.trees;
  let streetTreeGeo = null;
  {
    const pos = [], nor = [], col = [];
    const tri = (a, b, c, hex) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const cc = rgb(hex);
      for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]);
        nor.push(nx, ny, nz); col.push(cc[0], cc[1], cc[2]); }
    };
    const quad = (a, b, c, d, hex) => { tri(a, b, c, hex); tri(a, c, d, hex); };
    // كرة مظلة إيكوسا مفلطحة (20 مثلثًا): صورة ورق شجر مقروءة
    // من الشارع ومن فوق، بدل معيّن أوكتا كان يقرأ شمسية.
    const ICO_T = (1 + Math.sqrt(5)) / 2;
    const ICO_V = [[-1, ICO_T, 0], [1, ICO_T, 0], [-1, -ICO_T, 0],
      [1, -ICO_T, 0], [0, -1, ICO_T], [0, 1, ICO_T], [0, -1, -ICO_T],
      [0, 1, -ICO_T], [ICO_T, 0, -1], [ICO_T, 0, 1], [-ICO_T, 0, -1],
      [-ICO_T, 0, 1]];
    const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10],
      [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6],
      [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8],
      [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7],
      [9, 8, 1]];
    const canopy = (cx, cy, cz, r, ry, hex, underHex) => {
      const cs = Math.cos(ry), sn = Math.sin(ry), inv = r / 1.902;
      const v = ICO_V.map(([vx, vy, vz]) => {
        const lx = vx * inv, lz = vz * inv * .88;
        return [cx + lx * cs + lz * sn, cy + vy * inv * .6,
          cz - lx * sn + lz * cs];
      });
      // وش سفلي أخضر وعلوي بلون النوع (بونسيانا/جاكرندا مزهرة
      // فوق ورقها) بنفس الـ20 مثلثًا.
      for (const [a, b, c] of ICO_F)
        tri(v[a], v[b], v[c],
          (ICO_V[a][1] + ICO_V[b][1] + ICO_V[c][1]) < -.2 ? underHex : hex);
    };
    for (const t of streetTrees) {
      const cs = Math.cos(t.ry / 2), sn = Math.sin(t.ry / 2);
      const pit = [[-.8, -.8], [-.8, .8], [.8, .8], [.8, -.8]]
        .map(([lx, lz]) => [t.x + lx * cs + lz * sn, .235,
          t.z - lx * sn + lz * cs]);
      quad(pit[0], pit[1], pit[2], pit[3], 0x4a3826); // حوض تراب
      const leanX = (t.cx - t.x) * .55, leanZ = (t.cz - t.z) * .55;
      const bark = Math.abs(Math.round(t.x * 7 + t.z * 13)) % 2
        ? 0x5d4632 : 0x6d4c41;
      const botC = [[-.28, -.28], [.28, -.28], [.28, .28], [-.28, .28]]
        .map(([lx, lz]) => [t.x + lx, .18, t.z + lz]);
      const topC = [[-.17, -.17], [.17, -.17], [.17, .17], [-.17, .17]]
        .map(([lx, lz]) => [t.x + leanX + lx, t.h - .35, t.z + leanZ + lz]);
      for (let i = 0; i < 4; i++)
        quad(botC[(i + 1) % 4], botC[i], topC[i], topC[(i + 1) % 4], bark);
      canopy(t.cx, t.h, t.cz, t.r, t.ry, t.color, t.underColor);
      plan.colliders.push({ minX: t.x - .3, maxX: t.x + .3,
        minZ: t.z - .3, maxZ: t.z + .3, kind: 'tree', top: t.h });
    }
    if (streetTrees.length) {
      streetTreeGeo = new THREE.BufferGeometry();
      streetTreeGeo.setAttribute('position',
        new THREE.Float32BufferAttribute(pos, 3));
      streetTreeGeo.setAttribute('normal',
        new THREE.Float32BufferAttribute(nor, 3));
      streetTreeGeo.setAttribute('color',
        new THREE.Float32BufferAttribute(col, 3));
    }
  }
  // هندسة quads مدمجة بألوان vertex: كل quad =
  // [p1,p2,p3,p4,color,desiredNormal,night?] وnight (aNight)
  // عامل توهج الليل: 1 للشباك المضاء و0 لغيره (شريحة أداء+مدينة:
  // المضاء كان Mesh مدينة كاملة مع كرات اللمبات، دلوقتي ملحوم في
  // خلية فتحاته فيُحجب معها وخامة الفتحات تتوهج بمقداره وحده).
  const quadGeoSteps = function* (quads) {
    const pos = [], nor = [], col = [], night = [], uvA = [], idx = [];
    for (let qi = 0; qi < quads.length; qi++) {
      const [p1, p2, p3, p4, color, want, nightF = 0] = quads[qi];
      let pts = [p1, p2, p3, p4], ptIdx = [0, 1, 2, 3];
      const ax = p2[0] - p1[0], ay = p2[1] - p1[1], az = p2[2] - p1[2];
      const bx = p4[0] - p1[0], by = p4[1] - p1[1], bz = p4[2] - p1[2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      if (want && nx * want[0] + ny * want[1] + nz * want[2] < 0) {
        pts = [p1, p4, p3, p2]; ptIdx = [0, 3, 2, 1];
        nx = -nx; ny = -ny; nz = -nz; }
      const len = Math.hypot(nx, ny, nz) || 1;
      // UV أطلس الزجاج (جولة 17:30، نقد توحة seq1122): quad
      // الزجاج/الشيش/الستارة يحمل .uv=[u0,v0,u1,v1] لخليته،
      // وكل quad آخر يأخذ بكسلًا أبيض محايدًا فلا يتغير لونه
      // على خامة الفتحات المشتركة. صفر مثلثات/draw calls.
      const uvr = quads[qi].uv || [.125, .75, .125, .75];
      const cornerUv = [[uvr[0], uvr[1]], [uvr[2], uvr[1]],
        [uvr[2], uvr[3]], [uvr[0], uvr[3]]];
      pts.forEach((p, k) => { pos.push(p[0], p[1], p[2]);
        nor.push(nx / len, ny / len, nz / len); col.push(color[0], color[1], color[2]);
        night.push(nightF); uvA.push(...cornerUv[ptIdx[k]]); });
      idx.push(qi * 4, qi * 4 + 1, qi * 4 + 2, qi * 4, qi * 4 + 2, qi * 4 + 3);
      if ((qi & 1023) === 1023 && due()) yield prog;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aNight', new THREE.Float32BufferAttribute(night, 1));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvA, 2));
    geo.setIndex(idx);
    return geo;
  };
  const quadGeo = quads => { // تفريغ متزامن للوحدات الصغيرة (بلكونة)
    const it = quadGeoSteps(quads); let r = it.next();
    while (!r.done) r = it.next();
    return r.value;
  };
  // دمج أجسام ثابتة بنفس الخامة في Mesh واحد (شريحة أداء): تحويل
  // يدوي مقياس→دوران محور واحد→إزاحة، بلا Matrix4 حتى يعمل مع
  // THREE stub في الاختبارات. الأجزاء {geo,x,y,z,ry?,rx?,sx?,sy?,sz?}
  // والمثلثات تُعدّ من فهرس كل جزء فلا رقم مختلق في stats.
  const mergeParts = parts => {
    const pos = [], nor = [], uvA = [], colA = [], idx = [];
    let vBase = 0, tris = 0;
    for (const p of parts) {
      const bp = p.geo.attributes.position, bn = p.geo.attributes.normal;
      const bu = p.geo.attributes.uv, bi = p.geo.index;
      const cy = Math.cos(p.ry || 0), sy = Math.sin(p.ry || 0);
      const cx = Math.cos(p.rx || 0), sxr = Math.sin(p.rx || 0);
      const rot = (x, y, z) => { // دوران X ثم Y (كل جزء محور واحد فعليًا)
        const y1 = y * cx - z * sxr, z1 = y * sxr + z * cx;
        return [x * cy + z1 * sy, y1, -x * sy + z1 * cy];
      };
      for (let i = 0; i < bp.count; i++) {
        const [rx2, ry2, rz2] = rot(bp.getX(i) * (p.sx ?? 1),
          bp.getY(i) * (p.sy ?? 1), bp.getZ(i) * (p.sz ?? 1));
        pos.push(rx2 + p.x, ry2 + p.y, rz2 + p.z);
        const [nx, ny, nz] = rot(bn.getX(i), bn.getY(i), bn.getZ(i));
        const nl = Math.hypot(nx, ny, nz) || 1;
        nor.push(nx / nl, ny / nl, nz / nl);
        uvA.push(bu ? bu.getX(i) : 0, bu ? bu.getY(i) : 0);
        // لون الجزء الصريح، وإلا ألوان رؤوس هندسته (بطون trim)
        const bcol = p.geo.attributes.color;
        const pc = p.color || (bcol
          ? [bcol.getX(i), bcol.getY(i), bcol.getZ(i)] : [1, 1, 1]);
        colA.push(pc[0], pc[1], pc[2]);
      }
      const nIdx = bi ? bi.count : bp.count;
      for (let i = 0; i < nIdx; i++) idx.push((bi ? bi.getX(i) : i) + vBase);
      tris += nIdx / 3; vBase += bp.count;
      p.geo.dispose?.(); // هندسة جزء مؤقتة لا تصل GPU
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvA, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
    geo.setIndex(idx);
    return { geo, tris };
  };
  const frontage = planStreetFrontage(plan); // واجهات أغنى في trim تحت
  const facadeDepth = planFacadeDepth(plan); // كرانيش/مواسير/عتبات r199 في Mesh المباني
  const depthByBuilding = new Map();
  for (const it of facadeDepth.items) {
    if (!depthByBuilding.has(it.building)) depthByBuilding.set(it.building, []);
    depthByBuilding.get(it.building).push(it);
  }
  // مصدّم لكل جدار بواكي ببصمته المرئية وقمته 3.02م فالبطل لا
  // يمر خلاله، والممر بين الجدارين مفتوح لنقطة تفاعل المحل.
  for (const it of facadeDepth.items) {
    if (it.kind !== 'portal-jamb') continue;
    const b = plan.buildings[it.building];
    const dir = FACE_DIR[it.face], tan = [dir[1], -dir[0]];
    const front = (it.face === 'S' || it.face === 'N') ? b.d / 2 : b.w / 2;
    const cx = b.x + dir[0] * (front + it.n) + tan[0] * it.u;
    const cz = b.z + dir[1] * (front + it.n) + tan[1] * it.u;
    const hx = dir[1] ? it.w / 2 : it.d / 2, hz = dir[1] ? it.d / 2 : it.w / 2;
    plan.colliders.push({ minX: cx - hx, maxX: cx + hx,
      minZ: cz - hz, maxZ: cz + hz, kind: 'portal-jamb', top: 3.02 });
  }
  // صندوق بلا وجه واحد (10 بدل 12 مثلثًا). ترتيب وجوه
  // BoxGeometry: ‏+x,-x,+y,-y,+z,-z فالسفلي 3 والخلفي -z هو 5.
  // بلا سفلي للأرصفة (قاعها على الأرض/تحتها) ولـtrim (بطونه
  // الظاهرة quads فوق)، وبلا خلفي لصناديق الواجهة Mface فوق
  // (ظهرها ملاصق للحائط/داخله فلا يُرى من الشارع أبدًا).
  const boxGeoWithoutFace = face => {
    const dropFaces = new Set(Array.isArray(face) ? face : [face]);
    const base = new THREE.BoxGeometry(1, 1, 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(
      Array.from(base.attributes.position.array), 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(
      Array.from(base.attributes.normal.array), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(
      Array.from(base.attributes.uv.array), 2));
    const bi = base.index, idx = [];
    for (let i = 0; i < bi.count; i++) {
      if (dropFaces.has(Math.floor(i / 6))) continue;
      idx.push(bi.getX(i));
    }
    geo.setIndex(idx);
    base.dispose?.();
    return geo;
  };
  const openBottomBoxGeo = () => boxGeoWithoutFace(3);

  // أرض + بحر + كورنيش (إصلاح تمارا: الأرض كانت بتمتد لـz=-300 فوق البحر
  // y=-0.4 فبتحجبه بشريط رملي ~96م؛ دلوقتي الأرض بتنتهي عند حافة الكورنيش
  // z=-204 والبلاطة 18م ملاصقة الطريق الشمالي (-187) والبحر (-205) بلا فجوات)
  // الأرض نفسها instance في bucket الأرصفة تحت (شريحة أداء:
  // -1 draw call في كل فريم، سطحها عند y=-0.05 كما كان، ولونها
  // رملي عبر instanceColor فوق بلاط الرصيف فتبقى هوامش المدينة
  // مبلطة رملية لا أسفلت). البحر يفضل Mesh مستقلًا لأن المضيف
  // يحرّك مدّه sea.position.y كل فريم.
  // محرك إخفاء مسافة Low: bucket الأرصفة ظاهر دائمًا، فمنه نقرأ
  // موضع الكاميرا كلما تحركت >10م ونحدّث رؤية الخلايا (يسري
  // الفريم التالي لأن قائمة الرسم بُنيت أصلًا؛ حد 210م+ وهسترة
  // 10م فلا وميض عند الحافة). بلا أي تعديل في index/المضيف.
  const cullDriver = (renderer, scene, camera) => {
    if (quality !== 'low' || !camera?.position) return;
    const { x, z } = camera.position;
    if (!cullAt || Math.hypot(x - cullAt[0], z - cullAt[1]) > 10) updateCulling(x, z);
  };
  const sea = add(new THREE.Mesh(new THREE.PlaneGeometry(1400, 420),
    std({ color: 0x1478a8, roughness: .25, metalness: .1 })), 2); // معتم: لا مزج شفافية على أكبر سطح
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.4, -CITY_SIZE / 2 - 235);
  // كرة إحاطة أصغر من المستوى 1400x420 (شريحة أداء): الكرة الحقيقية
  // نصف قطرها ~760م فلا يُحجب البحر أبدًا حتى والكاميرا مدياله ضهرها
  // في جنوب المدينة. كرة 200م حول مركزه (0,-415) تُحجب عند النظر
  // جنوبًا من الكورنيش/البداية، وتفضل ظاهرة من أقصى جنوب المدينة
  // شمالًا (مسافة المركز 592-200=392 < far ‏430) ومن اللسان نفسه.
  sea.geometry.boundingSphere = THREE.Sphere
    ? new THREE.Sphere(new THREE.Vector3(0, 0, 0), 200)
    : { center: { x: 0, y: 0, z: 0 }, radius: 200 };
  // بلاطة الكورنيش (نفس اللون/الخشونة/استقبال الظل) تُرسم instance
  // في bucket الأرصفة تحت بدل Mesh مستقل: تعويض draw call الـspillMat
  // (قرار رفاعي seq410: سقف 43 هو المعتمد) بلا أي تغيير بصري.
  // جدار بحري + درابزين + رغوة شاطئ: حتمي بلا rnd، فتحة عند مدخل جسر الكورنيش x=-60
  // جدار بحري في trim مقسّم 5 قطع: قطعة واحدة 520م مركزها خلية
  // واحدة كانت ستختفي من طرف الكورنيش عند إخفاء خلية مركزها.
  // 00:30 تمويل مدفون لبطن دورَي2/3: قطع الجدار البحري
  // الخمس متصلة بلا فاصل (-260..260) فوجها طرف كل قطعة
  // عند مفصلها منطبقان على وجهي طرف جارتيها بنفس المقاس
  // داخل حجم الاتحاد ولا يصلهما نظر؛ القطع quads بنفس
  // الأركان واللون في openingQuads القائم بحذف الأطراف
  // الداخلية فقط (وسطى 6 مثلثات وطرفية 8 بدل 10):
  // -16 مثلث chunk/Low بصفر تغيير مرئي وصفر draws.
  // الثمن المعلن: خامة فتحات وحجب Low عند حد خليتها
  // 170م بدل trim 190م.
  [-208, -104, 0, 104, 208].forEach((wx, wi) => {
    const x0 = wx - 52, x1 = wx + 52, y0 = -.7, y1 = .5;
    const z0 = -205, z1 = -204.4;
    const sc = new THREE.Color(0x9a8f7a), col = [sc.r, sc.g, sc.b]; // مكوّنات Color لا rgb خام حتى لا يتغير اللون المرئي
    // ck: سطح الجدار منطبق على سطح بلاطة الكورنيش ووجهه
    // الجنوبي داخلها (z=-204.4 داخل -205..-187، y0..5) فلا
    // يُريان؛ يبقى وجه البحر تحت y=0 والطرفان بنفس الارتفاع:
    // -4 مثلثات/قطعة = -20 chunk تموّل لوحات ck.
    openingQuads.push(
      [[x1, y0, z0], [x0, y0, z0], [x0, 0, z0], [x1, 0, z0], col, [0, 0, -1]]);
    if (wi === 4) openingQuads.push(
      [[x1, y0, z1], [x1, y0, z0], [x1, 0, z0], [x1, 0, z1], col, [1, 0, 0]]);
    if (wi === 0) openingQuads.push(
      [[x0, y0, z0], [x0, y0, z1], [x0, 0, z1], [x0, 0, z0], col, [-1, 0, 0]]);
  });
  // درابزين الكورنيش في خلايا trim (شريحة أداء): كان bucket دائم
  // الظهور؛ دلوقتي يُحجب بالمسافة/الـfrustum مع خليته، والقضبان
  // الطويلة مقسمة 26م حتى لا تختفي قطعة ممتدة لحجب خليتها.
  // الثمن: لون مسطح بدل معدن/تكستشر أثاث الشارع على الدرابزين.
  for (let x = -260; x <= 260; x += 4) if (Math.abs(x + 60) > 4)
    // قائمة داخل شبكة الخلايا: جوانب quad (قمتها داخل القضيب
    // العلوي وقاعها على البلاطة)؛ بره |x|>180 تفضل trim حتى لا
    // تتضخم كرة إحاطة خلية الفتحات المقصوصة إليها فتضعف حجبها.
    if (Math.abs(x) <= 180) pushPole(x, -203.4, .5, 1.2, .045, 0x546e7a);
    else pushTrim(M(x, .85, -203.4, .09, .7, .09), new THREE.Color(0x546e7a));
  // 20:15 تمويل مدفون نظيف لخدّي دور2: قضبان الدرابزين
  // كانت صناديق trim (10 مثلثات/قطعة: سطح+وجهان+طرفان،
  // بلا قاع أصلًا) وأطراف القطع الداخلية منطبقة على أطراف
  // جاراتها في مفصل مستمر فلا تُرى من أي كاميرا. دلوقتي
  // سطح+وجهان quads في خلية الفتحات القائمة (6/قطعة)
  // وغطاء الطرف عند طرفَي كل امتداد وحدهما (فتحة الجسر
  // والطرفان الخارجيان)، فـ42 قطعة: 420 -> 268 مثلثًا
  // (-152 chunk وLow، صفر draws). الثمن المعلن: خامة
  // الفتحات بدل trim وحجب Low عند حد خلية الفتحات كقوائم
  // الدرابزين نفسها أصلًا، والقاع مفتوح كما كان.
  for (const [cx, len] of [[-162, 196], [102, 316]]) {
    const n = Math.ceil(len / 26), piece = len / n;
    const rc = new THREE.Color(0x546e7a);
    const railCol = [rc.r, rc.g, rc.b]; // مكوّنات Color كصندوق trim السابق
    for (let i = 0; i < n; i++) {
      const x0 = cx - len / 2 + piece * i, x1 = x0 + piece;
      for (const [ry, rh] of [[1.18, .08], [.88, .06]]) {
        const y0 = ry - rh / 2, y1 = ry + rh / 2;
        const z0 = -203.4 - rh / 2, z1 = -203.4 + rh / 2;
        openingQuads.push(
          [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
            railCol, [0, 1, 0]],
          [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
            railCol, [0, 0, 1]],
          [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0],
            railCol, [0, 0, -1]]);
        if (i === 0) openingQuads.push(
          [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0],
            railCol, [-1, 0, 0]]);
        if (i === n - 1) openingQuads.push(
          [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1],
            railCol, [1, 0, 0]]);
      }
    }
  }
  // شاطئ رملي منحني + رغوة تتبع الانحناء + أقواس بلاط على بلاطة
  // الكورنيش (وردية ليل): كلها صناديق trim قائمة فصفر draw calls
  // جديدة، وخط الرغوة المستقيم القديم (Mesh شفاف مستقل) اتشال
  // فالمدينة -1 draw call. الرمل مايل من قمة .72م خلف الجدار
  // (قمته .5م) فيبان من كاميرا واطية، لحافة -.1م فوق البحر (-.4م)، والرغوة شريط معتم
  // رفيع عند خط الشاطئ نفسه لا خط مستقيم يقطع الخلجان.
  const SAND_C = [0xe3c98f, 0xdbbd7f, 0xe9d29c];
  beach.segments.forEach((sg, i) => {
    pushTrim(M(sg.x, 0.03, sg.z, 13.6, .55, sg.depth, sg.ry,
      -Math.atan(.85 / sg.depth)), new THREE.Color(SAND_C[i % 3]));
    pushFlat(M(sg.x, -0.30, sg.shore - .2, 13.6, .07, 1.0, sg.ry),
      new THREE.Color(0xeaf6fb)); // رغوة منحنية سطح quad
    foamQuads++;
  });
  // أقواس بلاط ملوّنة على البلاطة تكسر استقامتها من الشارع: 9 أقواس
  // نصف قطر 6.5م، أقصاها شمالًا z=-200.3 فلا تلمس المقاعد (-200.95)
  // ولا النخل (-198 عند مضاعفات 24 بره الأقواس)، بلا مصدّم لأن
  // البلاطة محجوبة أصلًا بمصدّمها. سطحها العلوي وحده quad ملحوم
  // في خلية الفتحات (pushFlat كالحجلة/دهان الرصيف): نفس الموضع/
  // المقاس/اللون وسطح .56م فوق البلاطة (.5م)، 2 بدل 10 مثلثات
  // للشريحة (-504 إجمالًا) وصفر draw calls؛ الثمن جوانب 6سم لا
  // تُقرأ من الشارع وحجب خلية الفتحات 185م بدل trim ‏210م في Low.
  let cornicheScallopSegs = 0;
  for (let cx = -192; cx <= 192; cx += 48)
    for (let ai = -3; ai <= 3; ai++) {
      const a = ai * Math.PI / 9; // -60..60 درجة بخطوة 20
      pushFlat(M(cx + Math.sin(a) * 6.5, .53, -193.5 - Math.cos(a) * 6.5,
        2.4, .06, .55, -a),
        new THREE.Color((ai + cx / 48) % 2 ? 0x2e7d8c : 0xd9b878));
      cornicheScallopSegs++;
    }
  // مراكب صيد على البحر + أبراج إنقاذ وكبائن شاطئ (حياة كورنيش):
  // صناديق trim في خلية الشاطئ (cz=-1) فتُحجب من جنوب المدينة في
  // Low، وصفر draw calls. البحر/الشاطئ محجوبان بمصدّم الكورنيش
  // أصلًا فلا مصدّمات جديدة ولا مساس بمسار الجسر (x=-60).
  for (const [bx, bz, hullC, sailC, ryB] of [
      [-170, -242, 0x1565c0, 0xf3ead8, .4], [-105, -256, 0xc1272d, 0xf2c14e, -.3],
      [15, -238, 0x2e7d8c, 0xf3ead8, .2], [85, -252, 0xe86a00, 0xffffff, -.45],
      [155, -240, 0x2e7d32, 0xf3ead8, .35]]) {
    pushTrim(M(bx, .12, bz, 4.6, .85, 1.5, ryB), new THREE.Color(hullC)); // بدن
    pushTrim(M(bx + Math.cos(ryB) * 2.6, .2, bz - Math.sin(ryB) * 2.6,
      1.4, .7, 1.0, ryB + .55), new THREE.Color(hullC).multiplyScalar(1.15)); // مقدمة مائلة
    pushTrim(M(bx, 1.9, bz, .09, 3.0, .09, ryB), new THREE.Color(0x6d4c41)); // صاري
    pushTrim(M(bx - Math.cos(ryB) * .75, 2.15, bz + Math.sin(ryB) * .75,
      1.7, 2.3, .05, ryB, 0, .28), new THREE.Color(sailC)); // شراع مايل
    seaBoats++;
  }
  for (const [tx, roofC] of [[-135, 0xc1272d], [55, 0x2e7d8c], [150, 0xf2c14e]]) {
    for (const [lx, lz] of [[-.75, -.55], [.75, -.55], [-.75, .55], [.75, .55]])
      pushTrim(M(tx + lx, 1.15, -207.6 + lz, .12, 2.3, .12),
        new THREE.Color(0xe8e0d0)); // أرجل برج إنقاذ على الرمل
    pushTrim(M(tx, 2.42, -207.6, 1.9, .16, 1.4), new THREE.Color(0xf3ead8)); // منصة
    pushTrim(M(tx, 2.95, -207.15, 1.7, .95, .12), new THREE.Color(0xe8e0d0)); // ظهر كرسي
    pushTrim(M(tx, 3.62, -207.6, 2.3, .1, 1.8, 0, .16),
      new THREE.Color(roofC)); // سقف مايل
    lifeguardTowers++;
  }
  for (const [cx2, cabC] of [[-95, 0x2e7d8c], [-88, 0xc1272d],
      [70, 0xf2c14e], [77, 0x1565c0]]) {
    // 20:15: سطح جسم الكبينة (2.65م) تحت سقفها الأوسع
    // (قاعه 2.65) مدفون، وظهر بابها داخل حائطها؛ الجسم
    // جوانب quads والباب وجه+جانبان+سطح، -4 مثلثات/كبينة
    // تموّل خدّي دور2 بصفر تغيير مرئي.
    pushSideQuads(cx2, 1.55, -205.65, 2.2, 2.2, 1.1, cabC); // كبينة تغيير
    pushTrim(M(cx2, 2.72, -205.65, 2.5, .14, 1.4),
      new THREE.Color(0xf3ead8)); // سقفها
    {
      const dc = new THREE.Color(0x37474f);
      const dcol = [dc.r, dc.g, dc.b];
      const dx0 = cx2 - .425, dx1 = cx2 + .425;
      openingQuads.push(
        [[dx0, .5, -206.25], [dx1, .5, -206.25], [dx1, 2.4, -206.25],
          [dx0, 2.4, -206.25], dcol, [0, 0, -1]],
        [[dx0, .5, -206.19], [dx0, .5, -206.25], [dx0, 2.4, -206.25],
          [dx0, 2.4, -206.19], dcol, [-1, 0, 0]],
        [[dx1, .5, -206.25], [dx1, .5, -206.19], [dx1, 2.4, -206.19],
          [dx1, 2.4, -206.25], dcol, [1, 0, 0]],
        [[dx0, 2.4, -206.19], [dx1, 2.4, -206.19], [dx1, 2.4, -206.25],
          [dx0, 2.4, -206.25], dcol, [0, 1, 0]]);
    } // بابها نحو البحر بلا ظهر مدفون
    beachCabins++;
  }

  yield (prog = 0.08); // أرض/بحر/كورنيش خلصت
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
  const roadMat = worldUV(std({ map: asphaltTex, roughness: .95 }), 7, 7); // بلاطة أسفلت 7م
  inst(new THREE.PlaneGeometry(1, 1), roadMat, roadMats, { receive: true });
  aiTex('road-asphalt.webp', 1, 1, tex => {
    roadMat.map = tex; roadMat.needsUpdate = true;
    if (asphaltTex && asphaltTex.dispose) asphaltTex.dispose();
  });
  // خطوط الطريق (داشات+حواف) عند تمارا في index — لا نكررها هنا

  yield (prog = 0.16); // طرق خلصت
  // أرصفة بلوكات
  const walkMats = [], walkColors = [];
  // هوية أرضية لكل حي بحدود متموّجة (districtAtWavy): لون بلاطة
  // البلوك يتبدل عند حد غير منتظم لا خط مستقيم، بصفر مثلثات/draw
  // calls (instanceColor قائم أصلًا) وبلا مساس بخطة المباني/المحلات.
  const DISTRICT_GROUND = { corniche: 0x9fd4c4, market: 0xe8c9a0,
    popular: 0xd9a583, upscale: 0xb5d0a0, residential: 0xe6d7b8 };
  for (let bx = -CITY_SIZE / 2 + BLOCK / 2; bx < CITY_SIZE / 2; bx += BLOCK)
    for (let bz = -CITY_SIZE / 2 + BLOCK / 2; bz < CITY_SIZE / 2; bz += BLOCK) {
      walkMats.push(M(bx, .09, bz, BLOCK - ROAD_W, .18, BLOCK - ROAD_W)); // 46م: لا تتجاوز حافة الأسفلت
      walkColors.push(new THREE.Color(DISTRICT_GROUND[districtAtWavy(bx, bz).id]));
    }
  // dz: بلاطة ممشى الكورنيش كانت instance رملية واحدة 520x18م
  // سادة بطول الكورنيش كله. بقت 3 أشرطة بلاط طولية بنفس القمة
  // y=.5 ونفس الخامة/الملمس: شريط بحري فيروزي z=-205..-199،
  // أوسط رملي دافئ -199..-193 (لون 17:00 الأصلي)، وشريط جهة
  // الطريق طيني -193..-187 تحت مسار الدراجات والأقواس. +2
  // instance في نفس InstancedMesh فصفر draw calls وchunkTris
  // ثابتة (المثلثات الكلية +20 صندوقًا مفتوح القاع)، وبلا أي
  // تغيير ارتفاع فالمقاعد/النخل/البولاردات/المنحدرات كما هي.
  // ea (رد توحة seq1970): الأشرطة التلاتة كانت ألوانًا سادة
  // مستقيمة 520م بلا فواصل. كل شريط اتقسم 20 باية 26م بدرجتين
  // متناوبتين مزاحتين بين الأشرطة (رقعة بلاط)، وفاصل عرضي داكن
  // .35م عند كل حد باية عبر الممشى كله (19 فاصلًا instances في
  // نفس InstancedMesh الرصيف كالأشرطة، فchunkTris ثابت 120938
  // بهامش 62 وصفر draws). القمة y=.5 كما هي والفواصل سطحها
  // .51 فتُداس كدهان، بلا مصدّمات جديدة.
  const PROM_BANDS = [[-202, 0x8fc7b8, 0x6fb3a4], [-196, 0xf0dcb4, 0xe3c491],
    [-190, 0xe0a37e, 0xc9825c]];
  PROM_BANDS.forEach(([bz, bc, bc2], bi) => {
    for (let bay = 0; bay < 20; bay++) {
      walkMats.push(M(-247 + bay * 26, .25, bz, 26, .5, 6)); // باية بلاط ممشى
      walkColors.push(new THREE.Color((bay + bi) % 2 ? bc2 : bc));
    }
  });
  for (let jx = -234; jx <= 234; jx += 26) {
    walkMats.push(M(jx, .50, -196, .35, .02, 18)); // فاصل عرضي ممشى
    walkColors.push(new THREE.Color(0x4a5d58));
  }
  walkMats.push(M(0, -.1, 48, CITY_SIZE + 240, .1, CITY_SIZE + 144)); // أرض المدينة وهوامشها
  walkColors.push(new THREE.Color(0x9a8a6e));
  const walkMat = worldUV(std({ color: 0xcbbfa5, roughness: 1 }), 5.75, 2.875); // بلاطة رصيف
  const walkMesh = inst(openBottomBoxGeo(), walkMat, walkMats, // بلا قاع: -2/بلاطة
    { receive: true, colors: walkColors });
  walkMesh.onBeforeRender = cullDriver; // محرك إخفاء مسافة Low (فوق)
  aiTex('sidewalk-paving.webp', 1, 1, tex => {
    walkMat.map = tex; walkMat.color.set(0xffffff); walkMat.needsUpdate = true;
  });
  // بلاط قطري عند ركن بلوك واحد لكل بلوك (كسر مربعات الرصيف):
  // شريط مسطح في trim بلا مصدّم (يُداس كالحارات القطرية)، يُترك
  // لو لامس مبنى بهامش أو نقطة تفاعل محل، فلا يغطي مدخلًا.
  {
    // فحص SAT لشريط مائل ضد مستطيل مبنى (نفس منطق اختبارات الحارات)
    const stripHits = (pts, r) => {
      const e = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]];
      const rc = [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
      return [[1, 0], [0, 1], e, [-e[1], e[0]]].every(([ax, az]) => {
        const pa = pts.map(q => q[0] * ax + q[1] * az);
        const pb = rc.map(q => q[0] * ax + q[1] * az);
        return Math.max(...pa) > Math.min(...pb) && Math.max(...pb) > Math.min(...pa);
      });
    };
    for (let bx = -CITY_SIZE / 2 + BLOCK / 2; bx < CITY_SIZE / 2; bx += BLOCK)
      for (let bz = -CITY_SIZE / 2 + BLOCK / 2; bz < CITY_SIZE / 2; bz += BLOCK) {
        let ph = Math.imul(Math.round(bx * 100), 0x9E3779B1) ^
          Math.imul(Math.round(bz * 100), 0x85EBCA6B) ^ 0x51ED270B;
        ph ^= ph >>> 13; ph = Math.imul(ph, 0xC2B2AE35); ph ^= ph >>> 16;
        const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
        const start = (ph >>> 0) % 4; // ترتيب أركان حتمي لكل بلوك
        for (let ci = 0; ci < 4; ci++) {
          const [sx, sz] = corners[(start + ci) % 4];
          const px = bx + sx * 19.5, pz = bz + sz * 19.5;
          const ry = -Math.atan2(sz, sx), c = Math.cos(ry), sn = Math.sin(ry);
          const pts = [[-3.5, -.5], [3.5, -.5], [3.5, .5], [-3.5, .5]]
            .map(([lx, lz]) => [px + lx * c + lz * sn, pz - lx * sn + lz * c]);
          if (pts.some(q => Math.abs(q[0] - bx) > 22.8 ||
              Math.abs(q[1] - bz) > 22.8)) continue; // لا ينزل على الأسفلت
          if (plan.buildings.some(b => stripHits(pts,
              { minX: b.rect.minX - .6, maxX: b.rect.maxX + .6,
                minZ: b.rect.minZ - .6, maxZ: b.rect.maxZ + .6 }))) continue;
          if (plan.shopSpots.some(sp => Math.hypot(sp.x - px, sp.z - pz) < 4)) continue;
          if ([MOSQUE.rect, HOSPITAL.rect].some(r => px > r.minX - 4 && px < r.maxX + 4 &&
              pz > r.minZ - 4 && pz < r.maxZ + 4)) continue; // لا بلاط قطري عبر جامع/مستشفى
          pushFlat(M(px, .205, pz, 7, .05, 1.0, ry),
            new THREE.Color((ph >>> 3) % 2 ? 0x2e7d8c : 0xd9b878));
          cornerPaving++;
          break;
        }
      }
  }

  yield (prog = 0.24); // أرصفة خلصت
  // مباني: bucket لكل نمط واجهة + لون حي عبر instanceColor + بلاطة سطح + بلكونات/مداخل
  const byVariant = new Map();
  for (const b of plan.buildings) {
    if (!byVariant.has(b.variant)) byVariant.set(b.variant, []);
    byVariant.get(b.variant).push(b);
  }
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  { // كل المباني في Mesh واحد: أطلس حائط 5×4 + قصّ UV بالمتر + لون حي vertex color
    const COLS = 5, ROWS = 4, CW = 204, CH = 512;
    // أطلس الحائط خليةً خلية بينها تنفس: نفس ترتيب drawWall واستهلاك rnd
    // حرفيًا، والتكستشر يُنشأ بعد آخر خلية فلا رفع جزئي ولا خلايا شفافة.
    const atlasCv = makeCanvas(COLS * CW, ROWS * CH);
    let atlas = null;
    if (atlasCv) {
      for (let v = 0; v < SHOPS.length + PLAIN_VARIANTS; v++) {
        drawWall(atlasCv.g, (v % COLS) * CW, Math.floor(v / COLS) * CH, CW, CH, v, rnd);
        if (due()) yield prog;
      }
      atlas = finishCanvas(THREE, atlasCv.c);
    }
    const base = new THREE.BoxGeometry(1, 1, 1);
    const bp = base.attributes.position, bn = base.attributes.normal, bu = base.attributes.uv, bi = base.index;
    const pos = [], nor = [], uv = [], col = [], idx = [];
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3();
    for (let bi2 = 0; bi2 < plan.buildings.length; bi2++) { const b = plan.buildings[bi2];
      if (bi2 && bi2 % 32 === 0) yield (prog = 0.24 + 0.18 * bi2 / plan.buildings.length);
      mtx.compose(new THREE.Vector3(b.x, b.h / 2, b.z), q,
        new THREE.Vector3(b.w, b.h, b.d));
      // عائلة حائط واحدة للمبنى من بذرته؛ واجهة المحل على جهة الشارع فقط،
      // جانب الجار طوب مكشوف دائمًا، وجانب الشارع/الظهر بعائلة المبنى
      const family = b.shop ? SHOPS.length + Math.floor(b.seed * PLAIN_VARIANTS) % PLAIN_VARIANTS
        : b.variant;
      const streetSide = b.ox > 0 ? 'E' : 'W';
      const faceVariant = f => {
        const name = ['E', 'W', 'T', 'B', 'S', 'N'][f];
        if (name === 'T' || name === 'B') return SHOPS.length; // سطح تحت بلاطة السطح
        if (name === b.face) return b.variant;
        if (name !== streetSide && (name === 'E' || name === 'W'))
          return SHOPS.length + 1; // جانب جار: طوب مكشوف
        return family;
      };
      // وجها المبنى العلوي/السفلي محذوفان (شريحة أداء): العلوي تحت
      // بلاطة السطح الأوسع منه والسفلي تحت الأرض، فلا يظهران أبدًا.
      // وبلاطة السطح نفسها مدمجة هنا بنقطة UV من خلية سادة ولون
      // vertex يعادل خامة البلاطة القديمة 0x8d7d68، فتختفي
      // InstancedMesh الأسطح كلها: -1 draw call و-4 مثلثات/مبنى
      // (جدران 8 + بلاطة 10 بلا قاع بدل 12+12) بلا تغيير بصري مقصود.
      const remap = new Map(), vOff = pos.length / 3;
      for (let i = 0; i < bp.count; i++) {
        const f = Math.floor(i / 4), name = ['E', 'W', 'T', 'B', 'S', 'N'][f];
        if (name === 'T' || name === 'B') continue;
        remap.set(i, remap.size);
        const variant = faceVariant(f);
        const span = (name === 'S' || name === 'N') ? b.w : b.d;
        const cellU = (variant % COLS) / COLS, cellV = 1 - (Math.floor(variant / COLS) + 1) / ROWS;
        v3.fromBufferAttribute(bp, i).applyMatrix4(mtx); pos.push(v3.x, v3.y, v3.z);
        nor.push(bn.getX(i), bn.getY(i), bn.getZ(i));
        // قصّ بالمتر: أفقي متمركز، رأسي مثبّت من الأرض. إزاحة نصف
        // بكسل داخل الخلية (تشوه مبانٍ لعب حي): وجه بعرض 20م كان
        // يلمس حافة الخلية بالضبط فيسرّب mip لون الخلية المجاورة
        // على حواف المبنى، وقمة وجه طويل تسرّب شريط محل الخلية فوقها.
        const insetU = 0.5 / (COLS * CW), insetV = 0.5 / (ROWS * CH);
        uv.push(
          cellU + insetU + ((WALL_W - span) / 2 + bu.getX(i) * span) / WALL_W *
            (1 / COLS - 2 * insetU),
          cellV + insetV + bu.getY(i) * b.h / WALL_H *
            (1 / ROWS - 2 * insetV));
        const shadeB = .84 + hash01(bi2 * 2654435761 + 97) * .3; // تفاوت لون مبنى/مبنى
        col.push(b.tint[0] * shadeB, b.tint[1] * shadeB,
          b.tint[2] * (.9 + hash01(bi2 * 40503 + 13) * .2));
      }
      for (let i = 0; i < bi.count; i++) {
        const face = Math.floor(i / 6); // كل وجه 6 فهارس في BoxGeometry
        if (face === 2 || face === 3) continue; // علوي/سفلي
        idx.push(remap.get(bi.getX(i)) + vOff);
      }
      const slabOff = pos.length / 3;
      const slabU = (SHOPS.length % COLS) / COLS + .5 / COLS;
      const slabV = 1 - (Math.floor(SHOPS.length / COLS) + 1) / ROWS + .98 / ROWS;
      for (let i = 0; i < bp.count; i++) {
        pos.push(b.x + bp.getX(i) * (b.w + .5), b.h + .18 + bp.getY(i) * .36,
          b.z + bp.getZ(i) * (b.d + .5));
        nor.push(bn.getX(i), bn.getY(i), bn.getZ(i));
        uv.push(slabU, slabV);
        col.push(b.tint[0] * .65, b.tint[1] * .64, b.tint[2] * .63);
      }
      // Slab bottom sits inside the building top and its top face is
      // above every camera the host uses (chase/orbit <= ~6.5m, lowest
      // roof 12.4m): skip both, -4 tris/building, side band remains.
      for (let i = 0; i < bi.count; i++) {
        const f2 = Math.floor(i / 6);
        if (f2 === 2 || f2 === 3) continue; // top + bottom faces
        idx.push(bi.getX(i) + slabOff);
      }
      // عمق واجهة r199 ملحوم هنا: كرانيش أدوار/ماسورة صرف/عتبة محل
      // بنفس خامة المباني (نقطة UV بلاطة السطح ولون رأس مقسوم على
      // لون خلية المحارة فالناتج لون العنصر نفسه تقريبًا). صفر draw
      // calls جديدة ويظهر في Low؛ وجوه مخفية محذوفة (ظهر داخل
      // الحائط، أطراف كورنيش داخل الركن، قاع عتبة على الأرض).
      for (const it of depthByBuilding.get(bi2) || []) {
        const dir = FACE_DIR[it.face], tan = [dir[1], -dir[0]];
        const front = (it.face === 'S' || it.face === 'N') ? b.d / 2 : b.w / 2;
        const P = (u, y, n) => [b.x + dir[0] * (front + n) + tan[0] * u, y,
          b.z + dir[1] * (front + n) + tan[1] * u];
        const cc = [((it.color >> 16) & 255) / 255, ((it.color >> 8) & 255) / 255,
          (it.color & 255) / 255];
        const vc = [Math.min(1.15, cc[0] * it.shade / .85),
          Math.min(1.15, cc[1] * it.shade / .765),
          Math.min(1.15, cc[2] * it.shade / .647)];
        const u0 = it.u - it.w / 2, u1 = it.u + it.w / 2;
        const y0 = it.y - it.h / 2, y1 = it.y + it.h / 2;
        const n0 = it.n - it.d / 2, n1 = it.n + it.d / 2;
        const quad = (pts, normal) => {
          const [a, bq, cq] = pts;
          const ux = bq[0] - a[0], uy = bq[1] - a[1], uz = bq[2] - a[2];
          const vx = cq[0] - a[0], vy = cq[1] - a[1], vz = cq[2] - a[2];
          const dot = (uy * vz - uz * vy) * normal[0] +
            (uz * vx - ux * vz) * normal[1] + (ux * vy - uy * vx) * normal[2];
          const ordered = dot < 0 ? [pts[0], pts[3], pts[2], pts[1]] : pts;
          const off = pos.length / 3;
          for (const p of ordered) {
            pos.push(p[0], p[1], p[2]); nor.push(normal[0], normal[1], normal[2]);
            uv.push(slabU, slabV); col.push(vc[0], vc[1], vc[2]);
          }
          idx.push(off, off + 1, off + 2, off, off + 2, off + 3);
        };
        quad([P(u0, y0, n1), P(u1, y0, n1), P(u1, y1, n1), P(u0, y1, n1)],
          [dir[0], 0, dir[1]]); // وجه نحو الشارع
        if (it.kind !== 'pipe' && it.top !== false) quad([P(u0, y1, n0), P(u1, y1, n0),
          P(u1, y1, n1), P(u0, y1, n1)], [0, 1, 0]); // سطح
        if (it.kind === 'cornice' || it.kind === 'header' ||
            it.kind === 'portal-soffit') quad([P(u0, y0, n0), P(u1, y0, n0),
          P(u1, y0, n1), P(u0, y0, n1)], [0, -1, 0]); // بطن ظل/سقف بواكي
        if (it.kind !== 'cornice' && it.kind !== 'header' &&
            it.kind !== 'portal-soffit' && it.sides !== false)
          for (const sd of [-1, 1]) {
          const uu = sd < 0 ? u0 : u1;
          quad([P(uu, y0, n0), P(uu, y0, n1), P(uu, y1, n1), P(uu, y1, n0)],
            [sd * tan[0], 0, sd * tan[1]]); // طرف/جانب
        }
      }
    }
    base.dispose?.(); // هندسة قالب مؤقتة لا تصل GPU أصلًا
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    const buildingsMesh = add(new THREE.Mesh(geo,
      std({ map: atlas, roughness: .92, vertexColors: true })),
      plan.buildings.length * 16 + facadeDepth.tris);
    buildingsMesh.castShadow = true; buildingsMesh.receiveShadow = true;
    buildingsMesh.matrixAutoUpdate = false;
  }
  yield (prog = 0.46); // مباني (ببلاطات أسطحها مدمجة) وأطلس حائط خلصت
  // بلكونات حقيقية (أمامية + ركنية جانبية E/W): وحدة هندسية واحدة مدمجة
  // (بلاطة/صدر/خدود/درابزين = 12 quad) تُستنسخ لكل بلكونة في detail،
  // وبابها الغائر في هندسة الفتحات تحت. تكييفات على الحائط جنب الشبابيك.
  const acMats = [], tankMats = [], dishMats = [], awningMats = [], awningColors = [], metalAwningMats = [], metalAwningColors = []; // المعدنية bucket منفصل (سماح 14:15)
  const awningVariants = new Set(); // تنوع ميل/عمق/سمك المظلات لكل محل (سماح)
  const shopFacadeVariants = new Set(); // تنوع واجهة كل محل (سماح seq432)
  {
    const conc = rgb(0xbfae94), concD = rgb(0x9a8a70), railC = rgb(0x1f2a30); // سور أغمق/أثخن (seq989)
    const Q = (x1, y1, z1, x2, y2, z2, x3, y3, z3, x4, y4, z4, c, want) =>
      [[x1, y1, z1], [x2, y2, z2], [x3, y3, z3], [x4, y4, z4], c, want];
    const unit = quadGeo([
      Q(-1.5,.29,0, 1.5,.29,0, 1.5,.29,1.1, -1.5,.29,1.1, conc, [0,1,0]),       // بلاطة علوية
      Q(-1.5,.11,1.1, 1.5,.11,1.1, 1.5,.29,1.1, -1.5,.29,1.1, concD, [0,0,1]), // واجهة بلاطة
      Q(-1.5,.11,0, 1.5,.11,0, 1.5,.11,1.1, -1.5,.11,1.1, concD, [0,-1,0]),    // بطن بلاطة
      Q(-1.5,.29,1.1, 1.5,.29,1.1, 1.5,.89,1.1, -1.5,.89,1.1, conc, [0,0,1]),   // صدر أمامي
      Q(-1.5,.89,.98, 1.5,.89,.98, 1.5,.89,1.1, -1.5,.89,1.1, conc, [0,1,0]),   // كتف الصدر
      Q(-1.5,.29,.98, 1.5,.29,.98, 1.5,.89,.98, -1.5,.89,.98, concD, [0,0,-1]), // صدر داخلي
      Q(-1.5,.29,0, -1.5,.29,1.1, -1.5,.89,1.1, -1.5,.89,0, conc, [-1,0,0]),    // خد أيسر خارجي
      Q(-1.5,.89,0, -1.38,.89,0, -1.38,.89,1.1, -1.5,.89,1.1, conc, [0,1,0]),
      Q(1.5,.29,0, 1.5,.29,1.1, 1.5,.89,1.1, 1.5,.89,0, conc, [1,0,0]),         // خد أيمن
      Q(1.38,.89,0, 1.5,.89,0, 1.5,.89,1.1, 1.38,.89,1.1, conc, [0,1,0]),
      Q(-1.5,.95,1.08, 1.5,.95,1.08, 1.5,1.11,1.08, -1.5,1.11,1.08, railC, [0,0,1]), // درابزين .16م (كان .06 خطًا متقطعًا seq989)
      Q(-1.5,1.11,1.0, 1.5,1.11,1.0, 1.5,1.11,1.08, -1.5,1.11,1.08, railC, [0,1,0]),
    ]);
    const ryOf = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };
    // لون دهان لكل عمارة يضرب ألوان رؤوس الوحدة (instanceColor
    // في نفس الـbucket): الصدر يتلون والسور الغامق يفضل غامقًا.
    const balcTint = bl => {
      const c = rgb(balconyColorOf(bl.building)), m = Math.max(...c);
      const col = new THREE.Color(0xffffff);
      col.r = .45 + .55 * c[0] / m; col.g = .45 + .55 * c[1] / m;
      col.b = .45 + .55 * c[2] / m; return col;
    };
    inst(unit, std({ roughness: .85, vertexColors: true }),
      plan.balconies.map(bl => M(bl.x, bl.y, bl.z, bl.width / 3, 1, bl.depth / 1.1, ryOf[bl.face])),
      { parent: detail, chunkKind: 'balcony', chunkLimit: 190,
        colors: plan.balconies.map(balcTint) }); // r205 حد أقصر؛ بلا castShadow: توفير تمريرة الظل
    // صدر وبطن بلكونة في Low لعمارات الشارع الرئيسي (البلكونة
    // الكاملة detail مخفية في Low فكانت الواجهة مسطحة على موبايل
    // سيف): quadان/بلكونة ملحومان في خلايا الفتحات، صفر draws.
    for (const bl of plan.balconies) {
      const bb = plan.buildings[bl.building];
      // أمامية حتى دور 5 كما كانت، وجانبية ركنية حتى دور 3 ترجع
      // في Low (كانت تختفي فالركن نصف مكسور على موبايل سيف).
      if (!((bl.faceKind === 'front' && bl.floor < 6) ||
            (bl.faceKind === 'side' && bl.floor <= 2)) ||
          Math.abs(bb.x) > 41 || Math.abs(bb.z) > 101) continue;
      const dir = FACE_DIR[bl.face], tan = [dir[1], -dir[0]];
      const P = (u, y, n) => [bl.x + dir[0] * n + tan[0] * u, y,
        bl.z + dir[1] * n + tan[1] * u];
      const hw = bl.width / 2;
      // 18:30 كسر تكرار الواجهة بصفر مثلثات (توحة seq1156): درجة
      // دهان حتمية لكل بلكونة (عمارة+دور+موضع) فلا نسخ متطابقة
      // في عمود الواجهة، بلا rnd فلا تتزحزح المدينة.
      const paintShade = .90 + .18 * hash01(bl.building * 40503 +
        bl.floor * 7919 + Math.round((bl.x + 200) * 10) * 131 +
        Math.round((bl.z + 200) * 10));
      const paint = rgb(balconyColorOf(bl.building))
        .map(v => Math.min(1, v * paintShade));
      // 18:45 صدر أمامي أدوار1-4 يمتد لأسفل حتى .095 وعرضه
      // hw+.012 بصفر مثلثات: يغلق واجهة البلاطة الأمامية
      // (.095-.29 كانت شقًّا مفتوحًا في Low) ويلاقي الخدّين
      // عند الركن بدل شق قطري ~17مم (فحص 07).
      const frontLow = bl.faceKind === 'front' && bl.floor <= 4;
      const chw = frontLow ? hw + .012 : hw, cy0 = frontLow ? .095 : .29;
      const frontQ = [P(-chw, bl.y + cy0, bl.depth + .012),
        P(chw, bl.y + cy0, bl.depth + .012),
        P(chw, bl.y + .95, bl.depth + .012), P(-chw, bl.y + .95, bl.depth + .012),
        paint, [dir[0], 0, dir[1]]]; // صدر مدهون بلون العمارة لا رمادي
      // 01:00 إغلاق الشق المحيطي 12مم (عيب 00:45 المفتوح):
      // بطن الأمامية أدوار1-4 يمتد بنفس الـquad صفر-المثلثات
      // حتى مستويي الخدّين +-(hw+.012) ومستوى الصدر
      // depth+.012 فيلاقيهما في خطوط مشتركة بلا شق وبلا
      // تداخل مساحي/z-fighting؛ الجانبية دور1 بلا خدّين
      // وصدرها عند hw فتبقى بأبعادها الأصلية.
      const uw = frontLow ? hw + .012 : hw,
        ud = frontLow ? bl.depth + .012 : bl.depth;
      const underQ = [P(-uw, bl.y + .095, 0), P(uw, bl.y + .095, 0),
        P(uw, bl.y + .095, ud), P(-uw, bl.y + .095, ud),
        paint.map(v => v * .52), [0, -1, 0]]; // بطن بلاطة بظل دافئ من لونها
      // 18:45 تمويل مدفون: صدر دور5 الأمامي كان lowDrop (لا
      // يُرسم في Low) ونسخة دهان فوق صدر وحدة detail؛ حذفه
      // -92 مثلث chunk وصفر تغيير Low، وثمنه أن صدر دور5 في
      // medium/high يرجع للون وحدة detail (كبطن 17:30).
      // 17:30 تمويل مدفون مدينة فقط: بطن بلكونة دور>=2 كان
      // lowDrop (لا يُرسم في Low أصلًا) ونسخة دهان فوق وحدة
      // detail بإزاحة 12مم؛ حذفه صفر تغيير Low ويموّل المدخل
      // في عدّ chunk، وثمنه المعلن أن بطن medium/high يرجع
      // للون وحدة detail. بطن دور<2 المرئي من الشارع يبقى.
      if (bl.floor < 5) { openingQuads.push(frontQ); balconyLowQuads++; }
      // 18:45 بطن دور4 الأمامي يرجع في Low (58 quad، +116
      // مثلث chunk/Low): صدر بلا قاعدة من عبر الشارع (فحص 02)؛
      // في medium/high نسخة دهان ×.52 تحت بطن detail بـ15مم.
      // 00:30 بطن دورَي2/3 الأمامي يرجع في Low (58+58=116
      // quad/+232 مثلث chunk/Low): كان غائبًا بين بطنَي
      // دور1 ودور4 فالصدر عائم من الشارع الواطئ؛ نفس
      // underQ القائم (3.4x1.35م عند bl.y+.095، دهان x.52،
      // 15مم تحت بطن detail فلا z-fighting، وفي medium/high
      // نسخة دهان كدورَي1/4). مموّل بوجوه مدفونة -232 تحت
      // فchunkTris ثابت 120960 بهامش 40 تحت سقف 121000
      // الثابت بلا رفع (فوق ch) وصفر draws.
      // بطن جانبية دور2 وأمامية دور5+ يبقى غائبًا معلنًا؛
      // شق 12مم حول حافة بطن الأمامية أدوار1-4 أُغلق 01:00
      // بتمديد underQ أعلاه صفر-المثلثات.
      if (bl.floor < 2 || (bl.faceKind === 'front' &&
          bl.floor >= 2 && bl.floor <= 4)) {
        openingQuads.push(underQ); balconyLowQuads++;
        if (bl.faceKind === 'front' && bl.floor >= 2 && bl.floor <= 3)
          balconyFloor23UnderLow++;
        if (frontLow) balconyUnderFlushLow++; }
      if (bl.faceKind === 'front' && bl.floor <= 4) {
        // 18:45 خدّا دور4 يرجعان في Low (116 quad، صفر chunk
        // و+232 مثلث Low معلن): صدر عائم من المائل الحاد.
        // خدّا دورَي2-3 كانا lowDrop ونسخة دهان فوق خدّي وحدة
        // detail؛ حذفهما تمويل مدفون -464 مثلث chunk وصفر
        // تغيير Low، وثمنه أن خدّي2-3 في medium/high يرجعان
        // لوحدة detail الأصغر (.29-.89) وخدّا2-3 يبقيان غائبين
        // في Low عيبًا مفتوحًا معلنًا. عمق الخد حتى depth+.012
        // فيلاقي الصدر عند الركن بصفر مثلثات.
        // 20:15 (نقد توحة seq1235: خد جانب واحد وغياب خدّي
        // دور2-3 في Low): خدّا دور2 يرجعان في Low (58 بلكونة
        // x خدّين = 116 quad/+232 مثلث chunk وLow) فلا صدر
        // عائم من المائل على أقرب الأدوار للعين بعد الأرضي،
        // مموّلة بوجوه مدينة مدفونة نظيفة تحت (قضبان درابزين
        // كورنيش -152/أعمدة بوابات -40/لوحات festoon -24/
        // حوامل عجل وكبائن وشبك وطلمبات وأعمدة كوبري -74)
        // فالصافي سالب في العدّادين وصفر draws. وفي
        // medium/high خدّ دور2 نسخة دهان x.82 فوق خد وحدة
        // detail بـ12مم كدورَي1/4 أصلًا.
        // 20:45 (نقد توحة seq1246/1257: خدّا دور3 غائبان في
        // Low): خدّا دور3 الأمامي يرجعان في Low (58 بلكونة
        // x خدّين = 116 quad/+232 مثلث chunk وLow، ارتفاع
        // .855م وعمق depth+.012=1.362م فيلاقيان الصدر
        // والحائط) فتكتمل خدّا أدوار1-4 الأمامية في شريط
        // الشارع الرئيسي، ممولة بعارضة مقعد مواقف مدفونة
        // كليًا داخل بلاطة الرصيف تحت (-300 مثلث) فالصافي
        // سالب في العدّادين وصفر draws. بطن دور3 يبقى
        // غائبًا في Low كدور2، وخدّا الجانبية/دور5+ غائبان
        // عيبًا مفتوحًا معلنًا، وفي medium/high خدّ دور3
        // نسخة دهان x.82 فوق خد وحدة detail بـ12مم كأخواته.
        {
          // 21:15 (نقد توحة seq1282): قمة الخد كانت .95 وقمة
          // السور 1.25 فبينهما فراغ جانبي مفتوح .30م على عمق
          // 1.362م والسور معلّق فوق ركن فارغ. قمة الخد ترتفع
          // لقمة السور 1.25 (.96م فوق البلاطة) بنفس الـquad
          // فصفر مثلثات، ودرجة دهانه .82<-.70 لفصله عن الحائط
          // والصدر البيج بدل الاندماج فيه. الخد يبقى quad
          // أحاديًا بلا سمك/كتف علوي عيبًا مفتوحًا معلنًا، وفي
          // medium/high نسخة الدهان الأطول فوق خد وحدة detail
          // كأخواتها قبلًا.
          for (const sd of [-1, 1]) {
            openingQuads.push([P(sd * (hw + .012), bl.y + .095, 0),
              P(sd * (hw + .012), bl.y + .095, bl.depth + .012),
              P(sd * (hw + .012), bl.y + 1.25, bl.depth + .012),
              P(sd * (hw + .012), bl.y + 1.25, 0),
              paint.map(v => v * .58), [sd * tan[0], 0, sd * tan[1]]]);
            // 21:30 (عيب توحة seq1282 المعلن): غطاء قمة الخد
            // كتف أفقي .12م للداخل عند 1.25 (حتى +-1.592) بنفس
            // درجة الدهان .58 (21:45: .70 بالكاد فارقة عن الحائط
            // فنزلت لـ.58 قيمًا فقط صفر مثلثات) وناظم لأعلى، فالخد له سمك مقروء
            // من فوق/المائل بدل حافة سكين. 188x2 quad = +752
            // مثلث chunk/Low، ممولة بأحذية ركاب مواقف مدفونة
            // كليًا داخل بلاطة الرصيف تحت (-1500) فالصافي سالب
            // في العدّادين وصفر draws. وجه الخد الداخلي ما زال
            // غائبًا (الغطاء أحادي لأعلى) عيبًا معلنًا، وفي
            // medium/high الغطاء فوق غطاء وحدة detail الأوطى
            // (.89) بلا تطابق سطح فلا z-fighting.
            openingQuads.push([P(sd * (hw + .012), bl.y + 1.25, 0),
              P(sd * (hw + .012), bl.y + 1.25, bl.depth + .012),
              P(sd * (hw - .108), bl.y + 1.25, bl.depth + .012),
              P(sd * (hw - .108), bl.y + 1.25, 0),
              paint.map(v => v * .58), [0, 1, 0]]);
            // 22:30 (توحة seq1345): وجه الخد الداخلي كان غائبًا
            // فالخد أحادي الوجه يُقصّ ظهره من داخل البلكونة ومن
            // الشارع المائل (مرئي في 130/188 أدوار1-3). وجه رأسي
            // عند +-1.592 = الحافة الداخلية للغطاء حرفيًا، نفس
            // الارتفاع والعمق والدرجة .58، ناظمه للداخل، فيلتقي
            // بالغطاء في خط مشترك بلا فجوة ولا z-fighting وسمك
            // الخد .12م مقروء. 188x2 quad = +752 مثلث chunk/Low
            // ممولة من هامش السقف القائم (120162+752=120914 تحت
            // 121000، الهامش 838->86) وصفر draws (نفس openingQuads).
            // يبقى معلنًا: شريط طرف أمامي .12x.22م مفتوح، بطن
            // الغطاء أحادي لأعلى، بطن دورَي2/3 غائب في Low، وفي
            // medium/high غطاء detail عند .89 يبرز 28مم داخل
            // الوجه الداخلي كرفّ (لا z-fighting).
            openingQuads.push([P(sd * (hw - .108), bl.y + .095, 0),
              P(sd * (hw - .108), bl.y + .095, bl.depth + .012),
              P(sd * (hw - .108), bl.y + 1.25, bl.depth + .012),
              P(sd * (hw - .108), bl.y + 1.25, 0),
              paint.map(v => v * .58), [-sd * tan[0], 0, -sd * tan[1]]]);
          }
          balconyLowQuads += 6;
        }
        // 18:45 نقد توحة seq1156/1166: أسوار أدوار1-3 الأمامية
        // (130 بلكونة) كانت شريطًا مصمتًا .31م بقمة 1.11 يتقرأ
        // عتبة تحت سور دور4 المفتوح. دلوقتي سور مفتوح بقمة
        // 1.25 موحدة لأدوار1-4 (.96م فوق البلاطة): دور4 قضيب
        // +4 قوائم .06م كما 18:30، وأدوار1-3 حل أرخص مبرر
        // بالقياس (فحص 06): قضيب .08م + قائمتان .09م عند
        // ±.57 فثلاث فتحات ~1.07م ونفس الشريط المضيء .22م
        // الذي يحمل قراءة الفراغ من 15-25م، +4 مثلثات/بلكونة
        // بدل +8. القوائم تنتهي عند قاع القضيب لا قمته فلا
        // رقع منطبقة z-fighting (فحص 07). لون معدني 3 درجات
        // بهاش فيه x فينكسر تطابق الزوج الأفقي (فحص 11).
        // التمويل مدفون/رعي مدينة فقط: خدّا2-3 وصدر5 الـlowDrop
        // المحذوفان فوق (-556) وسطح حزام الدور الرعي (-262)
        // في put تحت، فصافي chunk سالب وصفر draws جديدة؛
        // كلفة Low المرسومة +868 معلنة منفصلة في التقرير.
        // في medium/high شريط detail المصمت .95-1.11 خلف
        // الفتحات كما دور4 أصلًا: سور مزدوج عيب مفتوح معلن.
        const railC = rgb([0x1f3a3a, 0x24333d, 0x2e2a24][
          Math.floor(hash01(bl.building * 31337 + bl.floor * 104729 +
            Math.round((bl.x + 200) * 10) * 131 +
            Math.round((bl.z + 200) * 10)) * 3) % 3]);
        // 21:15 (توحة seq1282): القضيب كان +-1.700 فيقصر
        // 12مم عن كل خد (+-1.712) ويطفو 8مم قدام الصدر
        // (rn=depth+.020) فيتقرأ معلّقًا/متجاوزًا بالمنظور.
        // دلوقتي يمتد ل+-1.712 منطبقًا على مستويي الخدين بلا
        // تجاوز، ومستواه depth+.012 = وجه الصدر وحافة الخد
        // الأمامية، بصفر مثلثات.
        const rn = bl.depth + .012;
        const topY = bl.floor === 4 ? 1.18 : 1.17;
        openingQuads.push(
          [P(-(hw + .012), bl.y + topY, rn), P(hw + .012, bl.y + topY, rn),
           P(hw + .012, bl.y + 1.25, rn), P(-(hw + .012), bl.y + 1.25, rn),
           railC, [dir[0], 0, dir[1]]]); // قضيب علوي واصل للخدين
        // 23:15 (توحة seq1374): القضيب العلوي كان quad رأسيًا
        // أحاديًا بلا وجه أفقي فحافته سكين من فوق/المائل.
        // كوبنج أفقي .07م عند قمة 1.25 من وجه الصدر rn
        // للداخل (rn-.07) بعرض القضيب نفسه واصلًا للخدين،
        // لونه درجة القضيب ×1.35 فيقرأ غطاءً معدنيًا مضيئًا
        // من فوق بدل خط، وناظمه لأعلى. 188 quad = +376 مثلث
        // chunk/Low، مموّلة بوجوه إطارات زجاج مواقف مدفونة
        // -480 تحت فالهامش يكبر ولا رفع لسقف 121000 وصفر
        // draws (نفس openingQuads). الوجه الداخلي الرأسي
        // للسور وشريط الطرف الأمامي .12×.22 يبقيان مفتوحين.
        // 00:15 قصّ الكوبنج عند +-1.592 (حافة الخد الداخلية)
        // بدل +-1.712: كان يتداخل مستويًا .12x.07م مع غطاء
        // قمة الخد عند y=1.25 نفسه (z-fighting ركني، فحص
        // خصمي)؛ القصّ صفر مثلثات والركن يقرأ غطاء خد.
        openingQuads.push(
          [P(-(hw - .108), bl.y + 1.25, rn - .07),
           P(hw - .108, bl.y + 1.25, rn - .07),
           P(hw - .108, bl.y + 1.25, rn),
           P(-(hw - .108), bl.y + 1.25, rn),
           railC.map(v => Math.min(1, v * 1.35)), [0, 1, 0]]);
        balconyLowQuads++; balconyRailCopingLow++;
        // 00:15 إغلاق شريط الطرف الأمامي والوجه الداخلي
        // للسور (عيبا 22:45/00:00 المفتوحان): طرفا .12م
        // عند u بين +-1.592 و+-1.712 من قمة الصدر .95
        // لقاع القضيب topY (.22م أدوار1-3 و.23م دور4) في
        // مستوى الصدر rn نفسه بلون دهانه فيتصل إطار الركن
        // .095..1.25، ووجه داخلي رأسي عند rn-.07 (حافة
        // الكوبنج الداخلية) من topY لقمة 1.25 بعرض +-1.592
        // وناظم للداخل ولون قضيب أغمق x.8 فيقرأ سمك قضيب
        // من داخل البلكونة/فوق. 376+188 quad = +1128 مثلث
        // chunk/Low، مموّلة بوجوه مدفونة -1128 تحت
        // فالهامش ثابت تحت سقف 121000 بلا رفع
        // وصفر draws (نفس openingQuads). يبقى معلنًا: بطن
        // قناة الكوبنج وأوجه القوائم الداخلية غائبة، ومن
        // داخل البلكونة ظهرا الطرفين مقصوصان (يحجبهما الخد
        // الداخلي)، وسور detail المزدوج في medium/high.
        for (const sd of [-1, 1])
          openingQuads.push(
            [P(sd * (hw - .108), bl.y + .95, rn),
             P(sd * (hw + .012), bl.y + .95, rn),
             P(sd * (hw + .012), bl.y + topY, rn),
             P(sd * (hw - .108), bl.y + topY, rn),
             paint, [dir[0], 0, dir[1]]]);
        openingQuads.push(
          [P(-(hw - .108), bl.y + topY, rn - .07),
           P(hw - .108, bl.y + topY, rn - .07),
           P(hw - .108, bl.y + 1.25, rn - .07),
           P(-(hw - .108), bl.y + 1.25, rn - .07),
           railC.map(v => v * .8), [-dir[0], 0, -dir[1]]]);
        balconyLowQuads += 3;
        balconyRailEndStripLow += 2; balconyRailInnerLow++;
        // 19:45 (مراجعة توحة): 4 قوائم .07م موحدة أدوار1-4
        // عند ±.347/±1.041 فخمس فتحات .624م متساوية
        // ((3.4-4x.07)/5) تقرأ فراغًا قدام داخل غامق، بدل
        // قائمتين .09 بفتحات ~1.07م تقرأ إطار شباك في1-3
        // وقوائم دور4 عند الطرفين. صافي +2 quad/بلكونة في
        // أدوار1-3 (130x4=+520 مثلث chunk/Low) وصفر في
        // دور4، مموّلة بوجوه مدفونة نظيفة تحت (عواكس داخل
        // مطبات/قواعد لافتات في رصيف/غيرها) وصفر draws.
        const posts = [[-1.041, .035], [-.347, .035],
          [.347, .035], [1.041, .035]];
        for (const [pu, pw2] of posts)
          openingQuads.push(
            [P(pu - pw2, bl.y + .95, rn), P(pu + pw2, bl.y + .95, rn),
             P(pu + pw2, bl.y + topY, rn), P(pu - pw2, bl.y + topY, rn),
             railC, [dir[0], 0, dir[1]]]); // قائمة
        balconyLowQuads += 1 + posts.length;
        balconyRailOpenQuads += 1 + posts.length; balconyRailOpenCount++;
      }
    }
  }
  for (let bi = 0; bi < plan.buildings.length; bi++) { const b = plan.buildings[bi];
    const dir = FACE_DIR[b.face], tan = [dir[1], -dir[0]];
    const front = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
    const span = (b.face === 'S' || b.face === 'N') ? b.w : b.d;
    for (let f = 2; f < Math.min(b.floors, 7); f++) for (const u of [-span / 8, span / 8])
      if (rnd() < .4) { const uu = u + 1.05; // تكييف على الحائط جنب شباك داخلي
        acMats.push(Mface(b.x + dir[0] * (front + .3) + tan[0] * uu, f * 3.1 + .62,
          b.z + dir[1] * (front + .3) + tan[1] * uu, .9, .7, .5, dir)); }
    if (b.shop && b.shop.awning !== 'none' && b.shop.awning !== 'roller_shutter_half') { // مظلة فوق قطاع المحل فقط؛ الشيش النصف مفتوح شيش رأسي لا تندة قماش (سماح 13:15)
      const aw = Math.min((span - 3.4) * .92, 11);
      // مظلات مايلة غير منتظمة لكل محل (سماح، seq432 مدينة مش
      // مربعات): كانت كلها صندوقًا مسطحًا واحدًا y=3.38 عمق1.6
      // سمك.14. دلوقتي بهاش موضع حتمي بلا rnd (لا تتزحزح المدينة):
      // ميل 9-16 درجة نازل لبره، عمق 1.30-1.80م، سمك .09-.15م،
      // وحافة الحائط 3.40-3.45م تحت إطار اليافطة (قاعه 3.54 بعد رفع اليافطة 14:15؛ أعلى المظلة 3.525) مع
      // سقف هبوط .42م فالحافة الخارجية >=2.98م فوق الراس. نفس
      // bucket ونفس عدد الشرائح والمثلثات وبلا draw call جديد؛
      // المخططة 9 شرائح متناوبة كما هي وباقي الأنواع شريحة واحدة.
      let ah = Math.imul(Math.round(b.x * 100), 0x9E3779B1) ^
        Math.imul(Math.round(b.z * 100), 0x85EBCA6B) ^ 0xA24B5EED;
      ah ^= ah >>> 13; ah = Math.imul(ah, 0xC2B2AE35); ah ^= ah >>> 16;
      const slope = (9 + ((ah >>> 0) % 8)) * Math.PI / 180; // 9..16deg
      const depth = Math.min(1.3 + ((ah >>> 3) % 6) * .1, .42 / Math.sin(slope));
      const thick = .09 + ((ah >>> 6) % 4) * .02; // .09..15
      const wallY = 3.4 + ((ah >>> 8) % 6) * .01; // 3.40..3.45
      awningVariants.add(`${Math.round(slope * 180 / Math.PI)}/${depth.toFixed(2)}/${thick.toFixed(2)}`);
      const cn = depth / 2 * Math.cos(slope), cy = wallY - depth / 2 * Math.sin(slope);
      const seg = b.shop.awning.startsWith('striped_') ? 9 : 1;
      for (let i = 0; i < seg; i++) {
        const u = -1.2 - aw / 2 + aw * (i + .5) / seg;
        // المعدنية صاج لا قماش: bucket منفصل بلا تكستشر النسيج
        // وبمعدنية حقيقية، نفس الهندسة والمثلثات (سماح 14:15).
        const metal = b.shop.awning === 'metal_awning';
        (metal ? metalAwningMats : awningMats).push(Mface(b.x + dir[0] * (front + cn) + tan[0] * u, cy,
          b.z + dir[1] * (front + cn) + tan[1] * u,
          aw / seg, thick, depth, dir, slope));
        (metal ? metalAwningColors : awningColors).push(new THREE.Color(i % 2 ? '#f3ead8' : metal ? '#9aa5ad' : b.shop.signBg)); // المعدنية صاج رمادي لا لون يافطة
      }
    }
    const tankX = b.x + (b.seed - .5) * b.w * .5, tankZ = b.z + (rnd() - .5) * b.d * .5;
    tankMats.push(M(tankX, b.h + 1.05, tankZ, 1, 1, 1));
    const dishX = b.x + (rnd() - .5) * b.w * .6, dishZ = b.z + (rnd() - .5) * b.d * .6;
    dishMats.push(M(dishX, b.h + .8, dishZ, 1, 1, 1, rnd() * 3, .7));
    // كتلة سطح مائلة في trim: جرّب موضعها المخطط ومراياه حتى لا
    // تخترق خزان السطح (r=.8) ولا الطبق (r=.55)؛ إن ضاق السطح تُترك
    // بلا كتلة بدل اختراق بصري. بلا rnd فترتيب المدينة لا يتزحزح.
    const annex = annexByBuilding.get(bi);
    if (annex) {
      const clearOf = (cx, cz, aw, ad, px, pz, r) => {
        const wx = px - cx, wz = pz - cz, c = Math.cos(annex.ry), s = Math.sin(annex.ry);
        const lx = Math.max(-aw / 2, Math.min(aw / 2, wx * c - wz * s));
        const lz = Math.max(-ad / 2, Math.min(ad / 2, wx * s + wz * c));
        return Math.hypot(wx * c - wz * s - lx, wx * s + wz * c - lz) >= r + .25;
      };
      // شبكة مواضع داخل هامش السطح مرتبة قرب المخطط، وتصغير تدريجي
      // عند الحاجة: كتلة أصغر صادقة خير من اختراق خزان أو غياب كامل.
      let placed = false;
      for (const scale of [1, .82, .66]) {
        if (placed) break;
        const aw = annex.w * scale, ad = annex.d * scale;
        const ex = aw / 2 * Math.abs(Math.cos(annex.ry)) + ad / 2 * Math.abs(Math.sin(annex.ry));
        const ez = aw / 2 * Math.abs(Math.sin(annex.ry)) + ad / 2 * Math.abs(Math.cos(annex.ry));
        const mDx = Math.max(0, b.w / 2 - .55 - ex), mDz = Math.max(0, b.d / 2 - .55 - ez);
        const cands = [];
        for (const fx of [-1, -.5, 0, .5, 1]) for (const fz of [-1, -.5, 0, .5, 1])
          cands.push([fx * mDx, fz * mDz]);
        cands.sort((p, q) => Math.hypot(p[0] - annex.dx, p[1] - annex.dz) -
          Math.hypot(q[0] - annex.dx, q[1] - annex.dz));
        for (const [ox, oz] of cands) {
          const cx = b.x + ox, cz = b.z + oz;
          if (!clearOf(cx, cz, aw, ad, tankX, tankZ, .8) ||
              !clearOf(cx, cz, aw, ad, dishX, dishZ, .55)) continue;
          // 18:00 كتلة السطح جوانب فقط في خلية الفتحات القائمة:
          // سطحها عند >=15م فوق مغلّف كاميرا الشارع (<=6.5م) لا
          // يُرى من أي كاميرا لعب، وبطنها جالس على بلاطة السطح
          // (فحص 01 جولة 16:15)؛ حذف السطح -2 مثلث/كتلة في
          // chunk وLow والإجمالي معًا يموّل زعنفة المقبض، صفر
          // draws جديدة. الثمن: جوانب الكتلة على خامة الفتحات
          // وحد حجب خليتها في Low بدل trim، وكتلة مفتوحة من فوق
          // لو ظهرت كاميرا أسطح يومًا.
          {
            const acol = rgb(annex.color).map(v => v * annex.shade);
            const ac = Math.cos(annex.ry), as = Math.sin(annex.ry);
            const y0a = annex.y - annex.h / 2, y1a = annex.y + annex.h / 2;
            const cornerA = (lx, lz) => [cx + lx * ac + lz * as,
              cz - lx * as + lz * ac];
            const pts = [cornerA(-aw / 2, -ad / 2), cornerA(aw / 2, -ad / 2),
              cornerA(aw / 2, ad / 2), cornerA(-aw / 2, ad / 2)];
            for (let i2 = 0; i2 < 4; i2++) {
              const a2 = pts[i2], b2 = pts[(i2 + 1) % 4];
              const nx = (a2[0] + b2[0]) / 2 - cx, nz = (a2[1] + b2[1]) / 2 - cz;
              const nl = Math.hypot(nx, nz) || 1;
              openingQuads.push([[a2[0], y0a, a2[1]], [b2[0], y0a, b2[1]],
                [b2[0], y1a, b2[1]], [a2[0], y1a, a2[1]], acol,
                [nx / nl, 0, nz / nl]]);
            }
          }
          irregularAnnexes++; placed = true;
          break;
        }
      }
    }
    if (due()) yield prog;
  }
  const detailBoxMats = [...acMats]; // تُدمج مع مقاعد الكورنيش تحت
  const detailBoxColors = acMats.map(() => new THREE.Color(0xe8e8e8));
  // قماش المظلات تكستشر AI محايد WebP (seq466، سماح): نسيج وخياطة
  // تُضرب في لون كل شريحة (instanceColor) فتفضل ألوان المحلات كما هي.
  // 512x512 جودة 76 (~27KB). لحد ما يحمل، ولو فشل، اللون السادة هو
  // البديل بلا كسر. نفس الـInstancedMesh: صفر draw calls إضافية.
  const awningMat = std({ roughness: .85 });
  // تأجيل أصول المحلات (أمر أداء رفاعي seq501، توزيع سماح): داخليات
  // ~248KB + مظلات ~27KB لا تُطلب أثناء بناء المدينة/البداية، بل عند أول
  // خمول أو أول تفاعل أيهما أسبق (سقف 4 ثوانٍ)، والبديل الإجرائي/السادة
  // ظاهر لحد وصولها ولو فشلت. لا حبس للخيط الرئيسي ولا شاشة سوداء.
  const deferShopTex = load => {
    if (typeof document === 'undefined' || !THREE.TextureLoader) return;
    let done = false, idleId = null, timerId = null;
    const cleanup = () => {
      deferredCancels.delete(cancel);
      if (idleId !== null && typeof cancelIdleCallback === 'function')
        cancelIdleCallback(idleId);
      if (timerId !== null) clearTimeout(timerId);
      if (typeof removeEventListener === 'function') {
        removeEventListener('pointerdown', go);
        removeEventListener('keydown', go);
      }
    };
    const cancel = () => { if (!done) { done = true; cleanup(); } };
    const go = () => { if (!done) { done = true; cleanup(); if (alive()) load(); } };
    deferredCancels.add(cancel); // dispose() يلغي المؤجل قبل ما يبدأ أصلًا
    if (typeof requestIdleCallback === 'function')
      idleId = requestIdleCallback(go, { timeout: 4000 });
    else timerId = setTimeout(go, 1500);
    if (typeof addEventListener === 'function') {
      addEventListener('pointerdown', go, { once: true, passive: true });
      addEventListener('keydown', go, { once: true });
    }
  };
  deferredShopTex.push(() => {
    const url = new URL('../../assets/textures/shop-awning.webp', import.meta.url).href;
    new THREE.TextureLoader().load(url, tex => {
      if (!alive()) { tex.dispose?.(); return; }
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      awningMat.map = tex; awningMat.needsUpdate = true;
      group.userData.shopAwningTex = 'webp';
    }, undefined, () => { group.userData.shopAwningTex = 'plain-fallback'; });
  });
  // وجه المظلة الخلفي ملاصق للحائط (Mface): 10 بدل 12 مثلثًا/شريحة
  // في كل الجودات، صفر draw calls جديدة وبلا تغيير موضع/مقاس/ميل.
  // Low وحده: هندسة بلا جوانب/ظهر (وجوه 0/1/5) = 6/شريحة (سطح/
  // بطن/حافة خارجية) تتبدل في نفس الـInstancedMesh بـsetQuality
  // كسعف النخل، والاحتياطية يحررها dispose. الثمن: خدّ المظلة
  // مفتوح من الجانب في Low بسمكها .09-.15م.
  awningGeoHigh = boxGeoWithoutFace(5);
  awningGeoLow = boxGeoWithoutFace([0, 1, 5]);
  awningMesh = inst(awningGeoHigh, awningMat, awningMats,
    { colors: awningColors, shadow: true });
  // صاج معدني: نفس الهندسة، خامة معدنية بلا نسيج قماش (+1 draw
  // call، صفر مثلثات جديدة)؛ القماش والمخطط يفضلوا على awningMat.
  if (metalAwningMats.length) metalAwningMesh = inst(awningGeoHigh,
    std({ roughness: .45, metalness: .65 }), metalAwningMats,
    { colors: metalAwningColors, shadow: true });
  // خزان سطح: قاعه على بلاطة السطح فلا يُرسم؛ أسطوانة مفتوحة +
  // قرص علوي مدمجان وحدة واحدة (24 بدل 32 مثلثًا/خزان، detail).
  const tankUnit = mergeParts([
    { geo: new THREE.CylinderGeometry(.8, .8, 1.4, 8, 1, true),
      x: 0, y: 0, z: 0, color: rgb(0x222222) },
    { geo: new THREE.CircleGeometry(.8, 8),
      x: 0, y: .7, z: 0, rx: -Math.PI / 2, color: rgb(0x222222) },
  ]).geo;
  inst(tankUnit, std({ color: 0x222222, roughness: .9 }), tankMats, { parent: detail });
  // طبق سطح قرص رفيع مزدوج الوجه بدل أسطوانة مقفولة: نفس نصف
  // القطر/المواضع/الميل (rx=.7 في المصفوفات)، 10 بدل 40 مثلثًا
  // للطبق في detail (medium/high) وصفر draw calls؛ الثمن سمك
  // 8سم لا يُقرأ من الشارع وحافة حادة عند النظر الجانبي تمامًا.
  const dishGeo = new THREE.CircleGeometry(.55, 10);
  dishGeo.rotateX?.(-Math.PI / 2); // وجه القرص لأعلى كغطاء الأسطوانة
  inst(dishGeo, std({ color: 0xe8e8e8, roughness: .8, side: THREE.DoubleSide }),
    dishMats, { parent: detail });

  yield (prog = 0.54); // بلكونات/مظلات/أسطح خلصت
  // نخل متنوع حتميًا (تمارا) — شريحة أداء Low: جذع+قلب وحدة
  // مدمجة واحدة مستنسخة لكل نخلة (لون الرأس للجذع/القلب وinstance
  // tint للتنوع)، سعف أساسي 5/نخلة والسعف الزائد (6-9) في detail
  // يختفي في Low، وعناقيد التمر في detail أيضًا. Low = رسمان
  // للنخل كله (وحدة+سعف) بدل 3، وبمثلثات أقل بكثير.
  {
    const trunkMats = [], trunkColors = [], frondMats = [], frondColors = [];
    const extraFrondMats = [], extraFrondColors = [];
    const dateMats = [], dateColors = [];
    const mix = (a, b, t, k = 1) => new THREE.Color([16, 8, 0].reduce((acc, sh) =>
      acc | (Math.min(255, Math.round((((a >> sh) & 255) +
        (((b >> sh) & 255) - ((a >> sh) & 255)) * t) * k)) << sh), 0));
    for (const p of plan.palms) {
      const v = palmVariation(p.x, p.z);
      const baseY = p.z <= -188 ? .5 : 0;
      const topY = baseY + 6 * v.heightScale;
      const leanX = Math.cos(v.leanDir) * v.lean * 6 * v.heightScale;
      const leanZ = Math.sin(v.leanDir) * v.lean * 6 * v.heightScale;
      trunkMats.push(M(p.x + leanX / 2, baseY + 3 * v.heightScale, p.z + leanZ / 2,
        v.trunkScale, v.heightScale, v.trunkScale,
        0, Math.sin(v.leanDir) * v.lean, -Math.cos(v.leanDir) * v.lean));
      const tint = .82 + v.trunkTint * .36;
      trunkColors.push(new THREE.Color(
        (Math.round(255 * tint) << 16) | (Math.round(255 * tint) << 8) |
        Math.round(255 * tint)));
      const cx = p.x + leanX, cz = p.z + leanZ;
      for (let i = 0; i < v.fronds; i++) {
        const a = v.crownYaw + i / v.fronds * Math.PI * 2;
        const jit = palmHash01(p.x, p.z, 100 + i);
        const len = v.frondScale * (0.92 + jit * 0.16);
        const droop = v.droop + (jit - .5) * 0.22;
        const mats = i < 5 ? frondMats : extraFrondMats;
        const colors = i < 5 ? frondColors : extraFrondColors;
        mats.push(M(cx + Math.cos(a) * 1.3 * len, topY + .4 * v.heightScale,
          cz + Math.sin(a) * 1.3 * len, len, len, len,
          0, Math.sin(a) * droop, -Math.cos(a) * droop));
        colors.push(v.dry ? mix(0x7a7a2e, 0x7a7a2e, 0, 0.9 + jit * 0.2)
          : mix(0x1b5e20, 0x558b2f, v.frondTint, 0.9 + jit * 0.2));
      }
      if (v.dates) for (const sd of [-1, 1]) {
        const a = v.crownYaw + sd * 1.1;
        dateMats.push(M(cx + Math.cos(a) * .55, topY - .35, cz + Math.sin(a) * .55, 1, 1.5, 1));
        dateColors.push(mix(0xd98a1f, 0xd98a1f, 0, 0.9 + palmHash01(p.x, p.z, 200 + sd) * 0.2));
      }
      if (due()) yield prog;
    }
    // شماسي الشاطئ: القبة في bucket السعف، والعمود صندوق trim
    // (كان جذعًا مصغرًا؛ الوحدة المدمجة فيها قلب نخلة لا يناسب شمسية).
    const UMB_C = [0xc1272d, 0x2e7d8c, 0xf2c14e, 0x1565c0, 0xf3ead8];
    for (const um of beach.umbrellas) {
      // ck: قمة العمود (y=2.1) داخل مخروط القبة (قاعدته 1.64
      // وقمته 2.46) فوجها العلوي مدفون؛ جوانب quads مستقيمة
      // بنفس الموضع/المقاس 8 بدل 10 = -36 chunk (18 شمسية).
      pushSideQuads(um.x, 1.05, um.z, .1, 2.1, .1, 0xe8e0d0);
      // القبة تُدمج مع معالم الحجر تحت (نفس المقاس/الموضع) حتى يبقى
      // bucket السعف نخلًا فقط فيتبدل هندسته في Low (تحت) بلا تشويهها.
      umbrellaCanopies.push({ x: um.x, y: 2.05, z: um.z, tilt: um.tilt,
        color: UMB_C[um.color] });
    }
    // جذع 5 أوجه وقلب رباعي 4 مثلثات (شريحة أداء+مدينة: كان
    // أوكتا 8 وقبلها كرة 4x2 بـ16): القلب مغطى بالسعف غالبًا،
    // والرباعي بنفس عرض/ارتفاع الأوكتا بعد التحجيم تقريبًا
    // (1.12x.68م مقابل 1.09x.70م) فيوفر 4 مثلثات/نخلة بلا
    // تغيير موضع أو مقاس يُقرأ من الشارع.
    const heartGeo = new THREE.BufferGeometry();
    {
      const v = [[0,.38,0],[0,-.24,.38],[-.329,-.24,-.19],[.329,-.24,-.19]];
      heartGeo.setAttribute('position',
        new THREE.Float32BufferAttribute(v.flat(), 3));
      heartGeo.setAttribute('normal', new THREE.Float32BufferAttribute(
        v.map(([x, y, z]) => { const l = Math.hypot(x, y, z) || 1;
          return [x / l, y / l, z / l]; }).flat(), 3));
      heartGeo.setAttribute('uv',
        new THREE.Float32BufferAttribute(new Array(8).fill(0), 2));
      heartGeo.setIndex([0,1,3, 0,3,2, 0,2,1, 1,2,3]);
    }
    const palmUnit = mergeParts([
      { geo: new THREE.CylinderGeometry(.16, .24, 6, 5, 1, true),
        x: 0, y: 0, z: 0, color: rgb(0x7a5a3c) },
      { geo: heartGeo,
        x: 0, y: 3.25, z: 0, sx: 1.7, sy: 1.1, sz: 1.7, color: rgb(0x5d6b2f) },
    ]).geo;
    inst(palmUnit, std({ roughness: .95, vertexColors: true }),
      trunkMats, { shadow: true, colors: trunkColors });
    const frondMat = std({ roughness: .9, flatShading: true, side: THREE.DoubleSide });
    // سعف Low: ورقتان معينيتان متقاطعتان (4 مثلثات) بدل مخروط
    // مفتوح 5 أوجه (10) لنفس المقاس/المواضع/الألوان: -6/سعفة في
    // Low فقط، وmedium/high يرجعان للمخروط بتبديل هندسة نفس
    // الـInstancedMesh في setQuality (صفر draw calls جديدة).
    frondConeGeo = new THREE.ConeGeometry(.5, 3.4, 5, 1, true);
    frondCrossGeo = new THREE.BufferGeometry();
    frondCrossGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      0,-1.7,0, .5,0,0, 0,1.7,0, -.5,0,0,
      0,-1.7,0, 0,0,.5, 0,1.7,0, 0,0,-.5], 3));
    frondCrossGeo.setAttribute('normal', new THREE.Float32BufferAttribute(
      new Array(8).fill([0, 1, 0]).flat(), 3));
    frondCrossGeo.setAttribute('uv', new THREE.Float32BufferAttribute(
      new Array(16).fill(0), 2));
    frondCrossGeo.setIndex([0,1,2, 0,2,3, 4,5,6, 4,6,7]);
    frondMesh = inst(frondConeGeo, frondMat,
      frondMats, { colors: frondColors });
    if (extraFrondMats.length)
      inst(new THREE.ConeGeometry(.5, 3.4, 5, 1, true), frondMat,
        extraFrondMats, { parent: detail, colors: extraFrondColors });
    if (dateMats.length)
      inst(new THREE.SphereGeometry(.32, 4, 3), std({ roughness: .85 }),
        dateMats, { parent: detail, colors: dateColors });
  }
  yield (prog = 0.62); // نخل خلص
  // عواميد نور — شريحة أداء: الأعمدة صناديق trim مربعة في خلاياها
  // (تُحجب بالمسافة/frustum) بدل bucket أسطواني دائم الظهور،
  // وكرات اللمبات تُلحق بخلايا الفتحات تحت (openingMat/aNight)
  // فلا bucket مستقل لها، وlampGlowMat تفضل لكرات جزيرة المضيف.
  // الثمن: عمود مربع بلا تكستشر أثاث شارع.
  const lampGlowMat = std({ color: 0xfff8e1, emissive: 0xffca28, emissiveIntensity: 0 });
  const cornicheLampX = [];
  for (let x = -176; x <= 176; x += 32) cornicheLampX.push(x);
  const lampGlobePos = [
    ...plan.lamps.map(p => [p.x, 6.6, p.z]),
    ...cornicheLampX.map(x => [x, 7.1, -190.5]),
  ];
  for (const p of plan.lamps)
    pushPole(p.x, p.z, 0, 6.5, .09, 0x455a64); // قمته داخل كرة اللمبة
  for (const x of cornicheLampX) {
    pushPole(x, -190.5, .5, 7, .09, 0x455a64); // قاعه بلاطة وقمته داخل الكرة
    // علم مايل على عمود الكورنيش (حياة بلا draw call): فوق الراس
    // بكتير، وميل/لون حتميان من موضعه فلا صف أعلام متطابق.
    let fh = Math.imul(Math.round(x * 100), 0x27D4EB2F) ^ 0x165667B1;
    fh ^= fh >>> 13; fh = Math.imul(fh, 0xC2B2AE35); fh ^= fh >>> 16;
    pushTrim(M(x + .68, 6.05, -190.5, 1.3, .72, .05,
      ((fh >>> 0) % 5 - 2) * .14, 0, -.07 - ((fh >>> 3) % 3) * .04),
      new THREE.Color([0x2e7d8c, 0xc1272d, 0xf2c14e, 0xf3ead8][(fh >>> 5) % 4]));
    cornicheFlags++;
  }
  for (const [a, b] of [[-7, -5], [7, -5], [-7, 5], [7, 5]])
    pushPole(plan.gas.x + a, plan.gas.z + b, 0, 5.4, .25, 0x455a64); // قمته داخل الكانوبي
  const cornicheBenchMats = [];
  for (let x = -168; x <= 168; x += 24) if (Math.abs(x + 60) > 8) {
    cornicheBenchMats.push(M(x, .95, -201.5, 2.2, .14, .6));
    cornicheBenchMats.push(M(x, 1.35, -200.95, 2.2, .7, .12));
  }
  // مقاعد الكورنيش في trim المُقسّم لا detail: كانت تختفي كلها في
  // Low رغم أنها حياة الكورنيش الأساسية، ودلوقتي ظاهرة ومحجوبة
  // بخليتها من بعيد. التكييفات وحدها تفضل detail.
  for (const bm of cornicheBenchMats) {
    pushTrim(bm, new THREE.Color(0x6d4c41)); cornicheBenches++;
  }
  // تكييفات فقط (مقاعد الكورنيش في trim): ظهرها على الحائط
  // (Mface) فهندسة بلا وجه خلفي، 10 بدل 12 مثلثًا/وحدة detail.
  inst(boxGeoWithoutFace(5), std({ roughness: .9 }), detailBoxMats,
    { parent: detail, colors: detailBoxColors });

  yield (prog = 0.68); // عواميد ومقاعد خلصت
  // مداخل عمارات بارزة/غائرة + واجهات محلات بإطار + يفط بارزة بسمك وإطار.
  // كل الصناديق الصلبة في bucket واحد ملوّن (trim)، الزجاج bucket، واليفط
  // Mesh مدمج واحد بأطلس يفط من بيانات سماح — الأساسي ظاهر حتى في Low.
  {
    const glassPanels = []; // لوحات داخليات مدمجة (سماح) — trim معرّف أعلى buildCity
    const C = h => new THREE.Color(h);
    const stoneC = C(0xd8cfbc), stepC = C(0x9a8f7a), doorC = C(0x4a3421);
    // صندوق على واجهة مبنى: u إزاحة على الواجهة، n بروز من سطحها، w عرض، d عمق
    const put = (b, u, y, n, w, h, d, color, mats = trimMats, colors = trimColors, keepSides = false, faceOnly = false, noUnderside = false) => {
      const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
      const tan = [dir[1], -dir[0]];
      const front = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
      // شريحة أداء/مدينة: صندوق ظهره داخل الحائط أو على بعد
      // <=5سم منه (مداخل/واجهات شارع/أعمدة وعتب محلات/قوائم
      // وكشف/إطارات يفط) وجهه الخلفي لا يُرى من الشارع أبدًا —
      // رؤيته تتطلب كاميرا خلف مستوى الواجهة أي داخل المبنى —
      // فبدل صندوق trim بـ10 مثلثات يُبنى 4 quads (وجه/سطح/
      // جانبان = 8) بنفس الأركان واللون تمامًا، وبطنه الظاهر
      // بنفس قاعدة pushTrim (قاع >0.55م وأصغر بعد >=9سم)
      // quad خامسًا، وكلها تُلحم في خلية الفتحات القائمة
      // (openingQuads كالبطون/البلاطات المسطحة): صفر draw
      // calls جديدة و-2 مثلث/صندوق. الثمن: خامة الفتحات
      // (roughness .35/metalness .1) بدل trim (.85/0) على هذه
      // الصناديق، وحجب مسافة Low عند 185م بدل 210م كفتحات
      // مبناها نفسه. ما ظهره أبعد من 5سم (شيش/بضاعة/فانوس/
      // قعدة قهوة/غسيل) يفضل صندوق trim كما هو حرفيًا.
      // وجه أمامي فقط (+سطح عند 'faceTop') لعناصر ظهرها/جوانبها
      // مدفونة خلف زجاج/شيش/أعمدة ولا تُرى من الشارع أبدًا
      // (شرائح شيش/بضاعة جانبية/قاعدة محل): 2-4 مثلثات بدل
      // صندوق trim بـ10، في خلية الفتحات القائمة، صفر draws.
      if (faceOnly && mats === trimMats) {
        const P = (uu, yy, nn) => [b.x + dir[0] * (front + nn) + tan[0] * uu,
          yy, b.z + dir[1] * (front + nn) + tan[1] * uu];
        const col = [color.r ?? 1, color.g ?? 1, color.b ?? 1];
        const u0 = u - w / 2, u1 = u + w / 2, y0 = y - h / 2, y1 = y + h / 2;
        openingQuads.push([P(u0, y0, n + d / 2), P(u1, y0, n + d / 2),
          P(u1, y1, n + d / 2), P(u0, y1, n + d / 2), col, [dir[0], 0, dir[1]]]);
        let tris = 2;
        if (faceOnly === 'faceTop') { openingQuads.push(
          [P(u0, y1, n - d / 2), P(u1, y1, n - d / 2), P(u1, y1, n + d / 2),
           P(u0, y1, n + d / 2), col, [0, 1, 0]]); tris = 4; }
        // 23:45 سكة شيش: وجه + جانبها الداخلي فقط (الخارجي ملاصق
        // لعمود الواجهة والسطح تحت العتب والقاع على الرصيف/قضيب
        // القاع): 4 مثلثات بدل صندوق trim بـ10، تموّل شرائح الشيش
        // الأدق تحت. faceSide1 جانب u1 وfaceSide0 جانب u0.
        if (faceOnly === 'faceSide1') { openingQuads.push(
          [P(u1, y0, n + d / 2), P(u1, y0, n - d / 2),
           P(u1, y1, n - d / 2), P(u1, y1, n + d / 2),
           col, [tan[0], 0, tan[1]]]); tris = 4; }
        if (faceOnly === 'faceSide0') { openingQuads.push(
          [P(u0, y0, n - d / 2), P(u0, y0, n + d / 2),
           P(u0, y1, n + d / 2), P(u0, y1, n - d / 2),
           col, [-tan[0], 0, -tan[1]]]); tris = 4; }
        // 18:00 مقبض زعنفة T: وجه أمامي عند n+d/2 وزعنفة عمودية
        // على الواجهة في منتصفه من n-d/2 (مدفونة خلف الحشوة) إلى
        // ظهر الوجه، وجهان متعاكسان لأن خامة الفتحات أحادية الوجه
        // فتُقرأ من الجانبين. عمق مكشوف حقيقي بدل quad مسطح يختفي
        // من المائل الحاد، في خلية الفتحات القائمة بصفر draws.
        if (faceOnly === 'faceFin') {
          // 19:30 (نقد توحة seq1190: زعنفة دهبي عائمة بلا ساق/
          // وردة): الزعنفة كاملة الارتفاع صارت ساقًا وسطى قصيرة
          // .14م (y+-.07) بوجهين متعاكسين تصل منتصف القبضة
          // بالباب، وفراغ أصابع حر فوقها وتحتها، ولوحة وردة
          // تثبيت .14x.50م على وجه الحشوة (مستوى n-.02=.04،
          // 5مم أمام الحشوة .035 فلا z-fighting) بلون نحاسي
          // أغمق يفصلها عن القبضة. +1 quad/مدخل في خلية
          // الفتحات القائمة، صفر draws، ومموّل تحت بوجوه
          // معالم/بوابات نظيفة ومهبط محجوب.
          const fin = [P(u, y - .07, n - d / 2), P(u, y - .07, n + d / 2),
            P(u, y + .07, n + d / 2), P(u, y + .07, n - d / 2)];
          const ros = new THREE.Color(0xb08a2e);
          openingQuads.push(
            [P(u - .07, y - .25, n - .02), P(u + .07, y - .25, n - .02),
             P(u + .07, y + .25, n - .02), P(u - .07, y + .25, n - .02),
             [ros.r, ros.g, ros.b], [dir[0], 0, dir[1]]],
            [...fin, col, [tan[0], 0, tan[1]]],
            [...fin, col, [-tan[0], 0, -tan[1]]]);
          tris = 8; }
        hiddenFaceBoxes++; hiddenFaceTrisSaved += 10 - tris;
        return tris;
      }
      if (mats === trimMats && (n - d / 2 <= .05 || keepSides === 'noBack')) {
        const P = (uu, yy, nn) => [b.x + dir[0] * (front + nn) + tan[0] * uu,
          yy, b.z + dir[1] * (front + nn) + tan[1] * uu];
        const col = [color.r ?? 1, color.g ?? 1, color.b ?? 1];
        const u0 = u - w / 2, u1 = u + w / 2;
        const y0 = y - h / 2, y1 = y + h / 2, n0 = n - d / 2, n1 = n + d / 2;
        // LOD Low: الرفيع (عمق <=0.4م: أعمدة/عتب/قوائم/إطارات
        // يفط وواجهات شارع ومداخل) سطحه وجانباه lowDrop يسقطون
        // بـdrawRange على خلية الفتحات، والوجه الشارعي والبطن
        // يفضلان. الدرجة .72 والكابولي .8 وذراع الفانوس .6 بره
        // القطع بعمقها. الثمن: وجه عائم بلا عمق من فوق/الجانب
        // في Low. الشيش/الغسيل صناديق trim أصلًا لا quads هنا.
        const lowDrop = d <= .4 && keepSides !== 'noBack'; // cj: بضاعة وسطى بلا ظهر فقط، سطحها وجانباها يبقيان في Low كما كانا
        const topQ = [P(u0, y1, n0), P(u1, y1, n0), P(u1, y1, n1),
          P(u0, y1, n1), col, [0, 1, 0]]; // سطح
        const side0Q = [P(u0, y0, n0), P(u0, y0, n1), P(u0, y1, n1),
          P(u0, y1, n0), col, [-tan[0], 0, -tan[1]]]; // جانب u0
        const side1Q = [P(u1, y0, n1), P(u1, y0, n0), P(u1, y1, n0),
          P(u1, y1, n1), col, [tan[0], 0, tan[1]]]; // جانب u1
        if (lowDrop) {
          // أعمدة/حزام الواجهة: جانبان يبقيان في Low فلا وجه عائم
          // بلا سمك، والسطح وحده يسقط (لا يُقرأ من الشارع).
          topQ.lowDrop = true;
          if (!keepSides || keepSides === 'noTop' ||
              keepSides === 'noTopBottom' || keepSides === 'noFront')
            side0Q.lowDrop = side1Q.lowDrop = true;
          // noTopKeepSides (16:30): سطحه محذوف وجانباه يبقيان في
          // Low كعمود الركن قبلًا، فلا وجه عائم ولا تغيير Low.
          // noSides: سطحه وحده يسقط كالحزام قبلًا؛ noTop/noTopBottom:
          // جانباه وحدهما يسقطان وسطحه محذوف أصلًا.
          facadeLowDropQuads += keepSides === 'frontUnder' ? 0 : // dt: جانباه محذوفان أصلًا لا ساقطان في Low
            keepSides === 'noTop' ||
            keepSides === 'noTopBottom' ? 2 :
            keepSides === 'noTopKeepSides' ||
            keepSides === 'frontOnly' ||
            keepSides === 'noSidesNoTopUnderDrop' ? 0 :
            keepSides === 'noFront' ? 3 : keepSides ? 1 : 3;
        }
        // حزام الدور: جانباه مدفونان داخل عمودي الركن (ينتهي عند
        // span/2-.10 والعمود يغطي حتى span/2-.03 وبعمق أكبر)
        // فحذفهما صفر تغيير مرئي ويموّل عمق Low.
        if (keepSides === 'noSides' || keepSides === 'noSidesUnderDrop') {
          openingQuads.push(
          [P(u0, y0, n1), P(u1, y0, n1), P(u1, y1, n1), P(u0, y1, n1),
            col, [dir[0], 0, dir[1]]], topQ);
          hiddenFaceTrisSaved += 4; }
        // 18:45 سطح حزام الدور (y=3.45، عمق .28م مكشوف) كان
        // lowDrop لا يُرسم في Low، ووجهه العلوي من عين 1.7م
        // مقصوص بالظهر ومن كاميرا 6.5م عبر الشارع شريط رعي
        // ~6سم مسقطًا؛ حذفه -262 مثلث chunk وصفر تغيير Low
        // يموّل أسوار أدوار1-3، وثمنه المعلن غياب شريط سطح
        // الحزام في medium/high من كاميرا عالية قريبة.
        else if (keepSides === 'noSidesNoTopUnderDrop') {
          openingQuads.push(
          [P(u0, y0, n1), P(u1, y0, n1), P(u1, y1, n1), P(u0, y1, n1),
            col, [dir[0], 0, dir[1]]]);
          hiddenFaceTrisSaved += 6; }
        // dt: وجه + بطن فقط (عتب مدخل: جانباه في مستوى قائمتيه
        // نفسه وبنفس العمق واللون فمكرران مستويًا يومضان، وقائمتاه
        // مُدّتا لقمته فلا خسارة مرئية في أي جودة؛ كانا lowDrop
        // فصفر تغيير Low مرسوم) -4 مثلثات/مدخل تموّل بردورة البحر.
        else if (keepSides === 'frontUnder') { openingQuads.push(
          [P(u0, y0, n1), P(u1, y0, n1), P(u1, y1, n1), P(u0, y1, n1),
            col, [dir[0], 0, dir[1]]]);
          hiddenFaceTrisSaved += 6; }
        else if (keepSides === 'noTop' || keepSides === 'noTopKeepSides') { openingQuads.push(
          [P(u0, y0, n1), P(u1, y0, n1), P(u1, y1, n1), P(u0, y1, n1),
            col, [dir[0], 0, dir[1]]], side0Q, side1Q);
          hiddenFaceTrisSaved += 2; } // سطح مدفون/فوق مغلّف الكاميرا (قائما المدخل، عمود ركن/تاج 16:30)
        else if (keepSides === 'noTopBottom') { openingQuads.push(
          [P(u0, y0, n1), P(u1, y0, n1), P(u1, y1, n1), P(u0, y1, n1),
            col, [dir[0], 0, dir[1]]], side0Q, side1Q);
          hiddenFaceTrisSaved += 4; } // سطحه وبطنه نسختان متطابقتان من قضيبي الإطار
        // 18:00 تاج سطح وجه فقط: جانباه كانا lowDrop (لا يُرسمان في
        // Low أصلًا) وغطاءا طرف عند >=12.76م فوق مغلّف كاميرا
        // الشارع؛ حذفهما يموّل زعنفة المقبض في chunk وصفر تغيير
        // Low، وثمنه المعلن أن التاج في medium/high شريط بلا غطاءي
        // طرف من الجانب الحاد.
        else if (keepSides === 'frontOnly') { openingQuads.push(
          [P(u0, y0, n1), P(u1, y0, n1), P(u1, y1, n1), P(u0, y1, n1),
            col, [dir[0], 0, dir[1]]]);
          hiddenFaceTrisSaved += 8; }
        // cm: وجه أمامي مدفون كليًا داخل حجم قائمة الباية
        // (كشف المحل: عرض .06 داخل قائمة .10-.16 بنفس المركز،
        // وجهه n=.13 داخل عمقها .04-.16، وارتفاعه داخلها) فلا
        // يصله أي شعاع نظر؛ حذفه -2 مثلث/كشف صفر خسارة مرئية
        // ويموّل وجه العربية المركونة. السطح والجانبان يبقيان.
        else if (keepSides === 'noFront') { openingQuads.push(
          topQ, side0Q, side1Q);
          hiddenFaceTrisSaved += 2; }
        else openingQuads.push(
          [P(u0, y0, n1), P(u1, y0, n1), P(u1, y1, n1), P(u0, y1, n1),
            col, [dir[0], 0, dir[1]]], // وجه نحو الشارع
          topQ, side0Q, side1Q);
        facadeQuadBoxes++;
        if (keepSides === 'noTopBottom') return 6; // وجه وجانبان فقط
        if (keepSides === 'frontOnly') return 2; // وجه شارعي فقط
        if (y0 > .55 && Math.min(w, d) >= .09) {
          const underQ = [P(u0, y0, n0), P(u1, y0, n0),
            P(u1, y0, n1), P(u0, y0, n1), col, [0, -1, 0]]; // بطن ظاهر
          if (y0 > 4.0) { underQ.lowDrop = true; facadeUndersideLowDrop++; }
          // بطن حزام الدور (y3.25 فوق يافطة/مظلة) يسقط في Low وحده
          // كسطحه وجانبيه قبله: الوجه الشارعي يفضل وشريط الظل .28م
          // لا يُقرأ عند مستوى الشارع، ويموّل بواكي المحلات.
          if (keepSides === 'noSidesUnderDrop' ||
              keepSides === 'noSidesNoTopUnderDrop') {
            underQ.lowDrop = true; facadeLowDropQuads++; }
          openingQuads.push(underQ);
          facadeQuadUndersides++;
          return keepSides === 'frontUnder' ? 4 :
            keepSides === 'noSidesNoTopUnderDrop' ? 4 :
            keepSides === 'noSides' ||
            keepSides === 'noSidesUnderDrop' ? 6 :
            keepSides === 'noTop' || keepSides === 'noTopKeepSides' ? 8 : 10;
        }
        return keepSides === 'frontUnder' ? 2 :
          keepSides === 'noSidesNoTopUnderDrop' ? 2 :
          keepSides === 'noSides' ||
          keepSides === 'noSidesUnderDrop' ? 4 :
          keepSides === 'noTop' || keepSides === 'noTopKeepSides' ||
          keepSides === 'noFront' ? 6 : 8;
      }
      const mtx = M(b.x + dir[0] * (front + n) + tan[0] * u, y,
        b.z + dir[1] * (front + n) + tan[1] * u,
        dir[1] ? w : d, h, dir[1] ? d : w);
      // trim عبر pushTrim حتى يأخذ بطنه الظاهر quad؛ spill لا.
      if (mats === trimMats) pushTrim(mtx, color, noUnderside);
      else { mats.push(mtx); colors.push(color); }
      return 10;
    };
    // حالة إغلاق حتمية لكل محل (سماح): هاش موضع المبنى+النوع، بلا rnd
    // حتى لا تتزحزح المدينة. صيدلية وكشك لا يقفلان أبدًا (خدمة ليلية)،
    // وباقي الأنواع بنسب نهارية واقعية: 0 مفتوح، 1 شيش نصف نازل، 2 مقفول.
    const CLOSED_P = { mechanic: .3, barber: .25, stationery: .25, clothes: .2,
      laundry: .2, hardware: .2, mobile: .15, butcher: .15, food: .1,
      greengrocer: .1, juice: .1, market: .05, bakery: .18, cafe: .05,
      pharmacy: 0, kiosk: 0 };
    const closedState = (b, kind) => {
      let hh = Math.imul(Math.round(b.x * 100), 0x9E3779B1) ^
        Math.imul(Math.round(b.z * 100), 0x85EBCA6B) ^ 0x27D4EB2F;
      hh ^= hh >>> 13; hh = Math.imul(hh, 0xC2B2AE35); hh ^= hh >>> 16;
      const r = (hh >>> 0) / 4294967296, pc = CLOSED_P[kind] ?? .1;
      const cs = r < pc * .65 ? 2 : r < pc ? 1 : 0;
      // قهوة مفتوحة الواجهة وسوبر ماركت زجاجي لا يُنصَّفان أبدًا (فحص agent07)
      return cs === 1 && (kind === 'cafe' || kind === 'market') ? 0 : cs;
    };
    for (const e of plan.entrances) {
      const b = plan.buildings[e.building], u = e.offset;
      const frameC = b.variant === SHOPS.length + 1 ? stoneC : C(0x8a6f52); // طوب: إطار حجر فاتح
      // قائما الإطار: قمتهما 2.925م داخل حجم العتب فوقهما
      // (2.65-2.95م، نفس العمق والعرض يغطيهما) فسطحاهما
      // مدفونان تمامًا لا يراهما أي كاميرا؛ حذفهما (noTop)
      // يموّل إطار شبابيك Low جولة 14:45 بلا تغيير مرئي.
      put(b, u - 1.0, 1.5625, .18, .3, 2.775, .4, frameC, trimMats, trimColors, 'noTop'); // dt: قمة 2.95 = قمة العتب
      put(b, u + 1.0, 1.5625, .18, .3, 2.775, .4, frameC, trimMats, trimColors, 'noTop'); // dt: تغطي شريط جانب العتب
      // جولة 16:00 (فحص 01): سطح العتب العلوي 2.95 تحت كابولي
      // المدخل (قاعه 2.96، أعرض وأعمق) بفاصل 1سم مغطى بالكامل،
      // وجانبا ضلفة الباب عند u=+-0.84 خلف قائمي الإطار
      // (+-0.85 بعمق أكبر) وسطحها 2.625 تحت العتب الأعمق
      // وقاعها على الدرجة: وجوه مدفونة هندسيًا، حذفها
      // (noTop/faceOnly) صفر تغيير مرئي ويموّل إطارات Low.
      put(b, u, 2.8, .18, 2.3, .3, .4, frameC, trimMats, trimColors, 'frontUnder'); // dt: وجه+بطن، جانباه مكرران مع القائمتين
      put(b, u, 1.47, -.02, 1.68, 2.31, .08, doorC, trimMats, trimColors, false, 'faceOnly'); // ضلفة وجه فقط، جوانبها/سطحها مدفونان
      // 17:30 (نقد توحة seq1122: مدخل بلا مقبض/عتبة، ضلفة
      // مستطيل غامق): حقل حشوة أفتح 1.44x1.60م يقسمه فاصل
      // ضلفتين غامق، ومقبض شدّ نحاسي رأسي .06x.38م عند
      // u+.14 ومركز 1.05م، وعتبة حجر فاتحة 1.68x.05م قمتها
      // .37م فوق الدرجة .32م بوجه وسطح. كلها quads في خلية
      // الفتحات القائمة: صفر draw calls، و10 مثلثات/مدخل
      // ممولة تحت بوجوه مدينة مدفونة (عتبات شبابيك لا تُرى
      // من الشارع + بطن تاج/بلكونة lowDrop). المقبض quad
      // مسطح لا زعنفة بارزة: قراءته من المائل الحاد عيب
      // مفتوح معلن، وكل شيء داخل بصمة المدخل/الدرجة القائمة
      // فلا مصدّم جديد.
      put(b, u, 1.38, -.005, 1.44, 1.60, .08, C(0x6b4a2e), trimMats, trimColors, false, 'faceOnly'); // حشوة
      put(b, u, 1.47, 0, .05, 2.31, .08, C(0x241708), trimMats, trimColors, false, 'faceOnly'); // فاصل ضلفتين
      // 18:00 المقبض زعنفة T بعمق حقيقي: وجه .06x.38م عند بروز
      // .11م وزعنفة عمودية من .01م (خلف وجه الحشوة .035م) إلى
      // .11م، عمق مكشوف 7.5سم أمام الحشوة يُقرأ من المائل الحاد
      // حيث كان المسطح يختفي. +2 quad/مدخل في خلية الفتحات
      // القائمة، داخل بصمة الإطار/الدرجة فلا مصدّم جديد، ومموّل
      // تحت بسطح كتل السطح وجانبي تاج lowDrop (مدينة فقط).
      put(b, u + .14, 1.05, .06, .06, .38, .10, C(0xd4af37), trimMats, trimColors, false, 'faceFin'); // مقبض نحاسي بزعنفة
      put(b, u, .345, .10, 1.68, .05, .24, stoneC, trimMats, trimColors, false, 'faceTop'); // عتبة حجر
      entranceDetailQuads += 8; // حشوة+فاصل+مقبض(وردة+وجه+ساق وجهين)+عتبة(وجه+سطح)

      put(b, u, .25, .36, 2.0, .14, .72, stepC);           // درجة حجر على الرصيف
      // كابولي بلون الإطار لا الخرسانة الفاتحة (نقد توحة seq1043
      // مدخل مش باين؛ فحص 06: تباينه 1.03 ذائب لونيًا فيصير
      // 2.10 وسيلويت بوابة واحد مع الإطار، صفر مثلثات جديدة،
      // وضلفة الباب فُتّحت 16:30 من 0x241a12 إلى 0x4a3421 بعد نقد توحة باب غامق، صفر مثلثات).
      put(b, u, 3.02, .38, 2.7, .12, .8, frameC);         // مظلة كابولي فوق المدخل
      if (due()) yield prog;
    }
    // واجهات أغنى (planStreetFrontage): أعمدة ركن/حزام دور/تاج سطح
    // في trim نفسه فصفر draw calls جديدة، وألوانها بلون حيّها.
    for (const it of frontage.items) {
      const b = plan.buildings[it.building];
      frontageQuadTris += put(b, it.u, it.y, it.n, it.w, it.h, it.d,
        C(it.color).multiplyScalar(it.shade), trimMats, trimColors,
        // 16:30 (فحص 02): سطحا عمودي الركن (قمتاهما 9.3-15.5م)
        // وسطح التاج (>=13.15م) فوق مغلّف كاميرات المضيف
        // <=6.5م الموثّق في الكود، كسطح بلاطة السطح المحذوف
        // أصلًا، وكانت lowDrop فحذفها صفر تغيير في Low المرسوم
        // ويموّل إطارات جانبي دور5 في عدّ chunk. بطن التاج
        // يبقى سوفيتًا مرئيًا، وجانبا العمود يبقيان في Low.
        it.kind === 'pilaster' ? 'noTopKeepSides'
          : it.kind === 'band' ? 'noSidesNoTopUnderDrop' // 18:45 سطح الحزام الرعي محذوف تمويلًا لأسوار1-3
          : 'frontOnly'); // 18:00: جانبا التاج lowDrop حُذفا تمويلًا لزعنفة المقبض (صفر Low)؛ 17:30 بطن التاج حُذف قبلهما
    }
    // غسيل منشور تحت شباك الدور الأخير (حياة واجهة في Low، حيث
    // البلكونات detail مخفية): قطعة أو قطعتان لثلث المباني بهاش
    // موضع حتمي بلا rnd، في trim نفسه وصفر draw calls ومصدّمات.
    const LAUNDRY_C = [0xf3ead8, 0x35c4ff, 0xc1272d, 0xf2c14e, 0x7ee787, 0xf28c13];
    for (const b of plan.buildings) {
      let lh = Math.imul(Math.round(b.x * 100), 0x85EBCA6B) ^
        Math.imul(Math.round(b.z * 100), 0x27D4EB2F) ^ 0x6A09E667;
      lh ^= lh >>> 13; lh = Math.imul(lh, 0xC2B2AE35); lh ^= lh >>> 16;
      if ((lh >>> 0) / 4294967296 >= .34) continue;
      const span2 = (b.face === 'S' || b.face === 'N') ? b.w : b.d;
      const nCloth = ((lh >>> 5) % 5) < 3 ? 2 : 1;
      for (let k = 0; k < nCloth; k++) {
        const u = (k - (nCloth - 1) / 2) * span2 / 3.4 +
          (((lh >>> (7 + k * 3)) % 9) - 4) * .12;
        // وجهان quad بدل صندوق واجهة 8 مثلثات: سمك 4سم عند دور
        // أخير لا يُقرأ، ونفس المقاس/اللون/الموضع.
        const lw = .82 + ((lh >>> (10 + k * 2)) % 3) * .07;
        const lhgt = 1.0 + ((lh >>> (12 + k * 2)) % 3) * .08;
        const ly = (b.floors - 1) * 3.1 - .55;
        const ldir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
        const ltan = [ldir[1], -ldir[0]];
        const lfront = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
        const LP = (uu, yy, nn) => [b.x + ldir[0] * (lfront + nn) + ltan[0] * uu,
          yy, b.z + ldir[1] * (lfront + nn) + ltan[1] * uu];
        const lcol = rgb(LAUNDRY_C[(lh >>> (14 + k * 3)) % LAUNDRY_C.length]);
        // وجه واحد: ظهر القطعة يواجه الحائط على بعد .14م ولا
        // يُرى إلا من داخل المبنى (تمويل عمق Low، جولة 14:30).
        openingQuads.push(
          [LP(u - lw / 2, ly - lhgt / 2, .18), LP(u + lw / 2, ly - lhgt / 2, .18),
           LP(u + lw / 2, ly + lhgt / 2, .18), LP(u - lw / 2, ly + lhgt / 2, .18),
           lcol, [ldir[0], 0, ldir[1]]]);
        hiddenFaceTrisSaved += 2;
        laundryCloths++;
      }
    }
    for (const sg of plan.signs) {
      const b = plan.buildings[sg.building], shop = b.shop, u = sg.offset, sw = sg.shopW;
      // كسر قالب قشرة الواجهة الواحد (سماح، seq432 مدينة مش منتظمة،
      // فحص 12 وكيل): كانت كل المحلات أعمدة .55م وعتب .32م وبايات
      // .3/.4/.3 وقوائم عند +-sw/6 وقاعدة .36م. دلوقتي بهاش موضع
      // مستقل (ملح 0x6A09E667 + مبنى/وجه/إزاحة، بلا rnd فلا تتزحزح
      // المدينة ولا حالة الإغلاق): عمود .465-.675م حافته الداخلية
      // ثابتة عند sw/2-.555 فلا يدفن سكة الشيش ولا يزحم باي المدخل،
      // عمقه .32-.36م ووجهه <=.33م تحت مظلة مايلة خلوصها 2.4مم،
      // عتب قاعه 2.91-2.95م وقمته 3.24م ثابتة وعرضه مع الأعمدة،
      // باية وسطى .37/.40/.43 من W والجانبيتان الباقي، قوائم وكشف
      // على فواصل البايات نفسها (الكشف متراجع وجهه .13م فلا z-fight
      // مع القائم .16م)، قاعدة سفلية .28-.36م وقاع الشيش المقفول
      // يتبعها ناقص .02م فلا شريط زجاج مكشوف تحتها ولا بضاعة مدفونة
      // (قاعها >=.36م)، وعمق زجاج جانبي n=.08-.10 ووسطي -.01..01
      // فتبقى البضاعة أمامه بـ>=1سم. نفس الصناديق والمثلثات وdraw
      // calls؛ التغيير مقاسات ومواضع فقط في trim bucket نفسه.
      let fh = Math.imul(Math.round(b.x * 100) + sg.building * 31337, 0x27D4EB2F) ^
        Math.imul(Math.round(b.z * 100) - sg.building * 17, 0x165667B1) ^
        Math.imul(b.face.charCodeAt(0) * 131 + Math.round(u * 100), 0x9E3779B1) ^ 0x6A09E667;
      fh ^= fh >>> 13; fh = Math.imul(fh, 0xC2B2AE35); fh ^= fh >>> 16;
      const pilW = .465 + ((fh >>> 0) % 8) * .03;        // .465..675
      const pilD = .32 + ((fh >>> 3) % 3) * .02;         // .32..36 وجهه .29..33
      const lintelBot = 2.91 + ((fh >>> 5) % 3) * .02;   // 2.91..95
      const bayC = .37 + ((fh >>> 7) % 3) * .03;         // .37/.40/.43
      const mullW = .10 + ((fh >>> 9) % 4) * .02;        // .10..16
      const stallH = .28 + ((fh >>> 11) % 5) * .02;      // .28..36
      const sideN = .08 + ((fh >>> 14) % 3) * .01;       // .08..10
      const centN = -.01 + ((fh >>> 16) % 3) * .01;      // -.01..01
      const lintelD = .26 + ((fh >>> 18) % 3) * .02;     // .26..30 وجهه .24..28
      shopFacadeVariants.add([pilW, pilD, lintelBot, bayC, stallH]
        .map(v => v.toFixed(3)).join('/'));
      const pilC = C(shop.signBg).multiplyScalar(.72 + ((fh >>> 20) % 5) * .04);
      const pilOff = sw / 2 - .555 + pilW / 2; // حافة داخلية ثابتة
      // cn تمويل مدفون: سطحا عمودي واجهة المحل (y=3.225)
      // تحت العتب (قمته 3.24) وحزام الدور (قاعه 3.25)
      // فلا يصلهما نظر إلا شريط أمامي 1-5سم بشق 25مم من
      // كاميرا عالية بعيدة؛ حذفهما noTop ‏-4 مثلثات/محل.
      put(b, u - pilOff, 1.7075, pilD / 2 - .03, pilW, 3.065, pilD, pilC, // dv: قمته 3.24 = قمة العتب فلا شريط 15مم
        trimMats, trimColors, 'noTop'); // عمود أيسر بلا سطح مدفون
      put(b, u + pilOff, 1.7075, pilD / 2 - .03, pilW, 3.065, pilD, pilC,
        trimMats, trimColors, 'noTop'); // عمود أيمن بلا سطح مدفون
      // سطحه 3.24 تحت حزام الدور (قاعه 3.25 وأعرض منه بكتير):
      // مدفون تمامًا، حذفه noTop يموّل إطارات Low (جولة 16:00).
      // du تمويل مدفون: جانبا العتب في مستوى الحافتين
      // الخارجيتين لعموديه نفسه (نصف عرضه sw/2+pilW-.555 =
      // حافة العمود الخارجية) وبعمق أقل منهما، فمكرران
      // مستويًا يومضان إلا شريط 15مم فوق قمة العمود
      // (3.225..3.24) خسارته معلنة؛ حذفهما frontUnder
      // (وجه+بطن باقيان) -4 مثلثات/محل x70 = -280 تموّل
      // بولاردات الكورنيش. كانا lowDrop فصفر تغيير Low.
      put(b, u, (3.24 + lintelBot) / 2, lintelD / 2 - .02,
        sw + 2 * (pilW - .555), 3.24 - lintelBot, lintelD, pilC,
        trimMats, trimColors, 'frontUnder'); // عتب: وجه+بطن، جانباه مكرران مع عموديه
      const W0 = sw - .9;
      for (const mu of [-bayC / 2 * W0, bayC / 2 * W0])
        // cn: سطح القائمة y=2.895 تحت بطن العتب 2.91-2.95
        // وداخل بصمته فمدفون؛ حذفه noTop ‏-4 مثلثات/محل.
        // مجموع تمويل cn ‏-560 يموّل أذرع مرايات ومقابض
        // أبواب العربيات المركونة +480 فالصافي -80.
        put(b, u + mu, 1.57, .1, mullW, 2.65, .12, C(0x37474f),
          trimMats, trimColors, 'noTop'); // قوائم بلا سطح مدفون
      // لوح زجاج/داخلية: نفس موضع/مقاس الزجاج القديم، لكن وجهه أطلس داخليات
      // لكل نوع (رفوف/كاونتر/بضاعة) بدل لون مصمت — يُبنى مدمجًا تحت.
      { const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
        const tan = [dir[1], -dir[0]];
        const front = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
        // عمق داخلية بثلاث بايات متدرجة (سماح): جانبيتان متقدمتان 0.14م
        // ووسطى متراجعة لوجه 0.05م، فيتحرك المنظور بينها وبين الأعمدة
        // (وجهها 0.33م) أثناء المشي بدل لوح مسطح واحد. خلية الداخلية
        // نفسها مقسومة على البايات بحصصها الفيزيائية (uf0/uf1 تحت)
        // فكثافة التكسل ثابتة عبر القوائم، وكلها في نفس
        // الـMesh المدمج: +24 مثلثًا/محل وصفر draw calls. قاعدة سفلية
        // (stallriser) بارتفاع 0.36م بلون اليافطة الغامق أمام أسفل الزجاج
        // كما في واجهات المحلات الحقيقية، وشريطا كشف غامقان يسدان درجة
        // العمق بين الوسطى والجانبيتين.
        const W = sw - .9;
        // تمدد الداخلية أفقيًا (سماح 18:30): قصّ الخلية 491.5x121px
        // نسبته 4.06 وارتفاع اللوح 2.71م فيطابق عرض 11.01م؛ أوسع من
        // كده كانت الصورة كلها تتمدد حتى 1.43 مرة (ثلاجة السوق
        // المرسومة 74px تقرأ 2.36م عرضًا عند W=15.7م). الحل في
        // حلقة UV تحت: تكرار مرآتي بعامل W/11.01 للمحلات الأوسع
        // فقط فكثافة التكسل ثابتة والتمدد 1.00، +مثلثان/محل متأثر وصفر draws.
        shopInteriorStretchAfterMax = Math.max(shopInteriorStretchAfterMax, Math.min(1, W / 11.01));
        shopInteriorRepeatMax = Math.max(shopInteriorRepeatMax, W / 11.01);
        const cs = closedState(b, shop.kind); // قبل البايات: يُخزَّن فيها لإطفاء توهج ليل المقفول
        const bayS = (1 - bayC) / 2;
        const bays = [[-(1 + bayC) / 4, bayS, sideN],
          [0, bayC, centN], [(1 + bayC) / 4, bayS, sideN]];
        // خط مرآة الداخلية (سماح 18:30): عند frac=11.01/W داخل باية
        // غالبًا، وUV الرؤوس وحدها لا تطوي داخل الquad (استكمال خطي
        // يجمّد شريحة)، فالباية التي فيها الخط تنقسم لوحين متلاصقين
        // عند الخط نفسه بلا فجوة إضافية: +مثلثان/محل متأثر وصفر
        // draw calls، والطيّ عند رأس فعلي في حلقة UV تحت.
        const seamF = W > 11.01 ? 11.01 / W : 2;
        for (const [fc, fw, n] of bays) {
          // حصة الخلية بحسب موضع اللوح الفيزيائي لا ثلث ثابت (سماح
          // 16:30): البايات غير متساوية (وسطى bayC وجانبية bayS) فالثلث
          // كان يكسر مقياس الصورة عند القوائم حتى 1.51 مرة. uf0/uf1
          // على حواف اللوح نفسه (fw*W-.04) فالكثافة 1/W في الثلاث،
          // والفجوة .04/W خلف القائمة (عرضها .10-.16) محجوبة أصلًا.
          const a0 = .5 + fc - (fw * W - .04) / (2 * W);
          const a1 = .5 + fc + (fw * W - .04) / (2 * W);
          const spans = (seamF > a0 && seamF < a1)
            ? [[a0, seamF], [seamF, a1]] : [[a0, a1]];
          for (const [sa, sb] of spans)
            glassPanels.push({ x: b.x + dir[0] * (front + n) +
                tan[0] * (u + ((sa + sb) / 2 - .5) * W),
              y: 1.605, z: b.z + dir[1] * (front + n) +
                tan[1] * (u + ((sa + sb) / 2 - .5) * W), // قمة 2.96 خلف العتب (أعلى قاع عتب 2.95) فلا شق 2سم، والقاع ثابت .25 (سماح 14:45)
              w: (sb - sa) * W, h: 2.71, d: .08, face: b.face, kind: shop.kind, cs,
              glassW: W, uf0: sa, uf1: sb,
              flip: ((fh >>> 23) & 1) === 0, bright: .78 + ((fh >>> 24) % 4) * .07 }); // قلب/سطوع للمحل كله لا لكل باية (سماح 13:45)
        }
        // dv تمويل مدفون: كشفا البايات (كانا noFront بسطح
        // وجانبين) أضيق من قائمتيهما (.06 داخل .10-.16 بنفس
        // المركز) وخلف وجهيهما، وسطحهما y=2.85 تحت بطن
        // العتب، فلا يصل إليهما شعاع نظر من الشارع؛ حذفهما
        // -12 مثلثًا/محل x70 = -840 chunk (كانا lowDrop فصفر
        // تغيير Low مرسوم) يموّل مسار دراجات الكورنيش +488
        // فالصافي -352. الخسارة المعلنة: شريحة <=1سم في
        // 30/70 محلًا عند ميل حاد أقصى (فحص du).
        hiddenFaceTrisSaved += 16; // كشفان محذوفان كليًا: 8+8 بدل 2+2
        put(b, u, stallH / 2, .13, W, stallH, .1, pilC, trimMats, trimColors, false, 'faceTop'); // ظهرها نحو الزجاج وجانباها في عمودي الواجهة
        if (cs < 2) put(b, u, .355, .13, W - .21, .03, .14, C(0x5a4632), trimMats, trimColors, false, 'faceTop'); // لوح رف قمته .37م = قاع البضاعة فلا تطفو فوق قاعدة .28-.36م (سماح 13:45)
        // ظلال بضاعة أمامية (سماح): 3 صناديق trim لكل نوع محل أمام الباية
        // الوسطى فقط، فيتحرك المنظور فوق أطلس الداخلية بدل صورة مسطحة.
        // الغلاف الآمن (فحص agent01/12): n=.095 d=.07 فوجهها .13م — أمام
        // وجه الوسطى .05م وخلف الجانبيتين .14م والأعمدة .33م، وقاعها
        // >=.37م فوق stallriser. مقفول كليًا: لا بضاعة (مخفية خلف الشيش).
        // نصف مقفول: المنخفض فقط قمته <=1.40م تحت حافة الشيش 1.42م
        // (فحص agent02). اللون ظل داكن بسقف إضاءة خطية .035 مع نزع تشبع
        // نحو بني دافئ، فيقرأ ظلًا نهارًا وليلًا لا كتلة مشبعة (agent07).
        // إزاحة/مقياس حتميان بهاش مستقل عن هاش الإغلاق (agent09):
        // جانبي +-0.12م ومقياس .94-1.06 مع تثبيت القاع، فلا واجهتان متطابقتان.
        // [dx كسر من W, مركز y, عرض, ارتفاع, لون] بمقاسات مترية لكل نوع.
        if (cs < 2) {
          const GOODS = {
            food: [[0, .68, 1.6, .62, 0x8a3324], [-.11, 1.14, .55, .38, 0xb0bec5], [.12, 1.38, .38, .85, 0x6d4c41]],
            market: [[-.13, 1.32, .7, 1.9, 0xdfe9ee], [.02, 1.06, 1.8, 1.4, 0x2e7d32], [.14, .81, .6, .9, 0xc98a3a]],
            pharmacy: [[-.03, .84, 2.2, .95, 0xe8f5e9], [.14, 1.95, .18, .72, 0x0a7a3d], [.14, 2.07, .54, .18, 0x0a7a3d]],
            cafe: [[0, .68, 1.8, .62, 0x4e342e], [.13, .72, .2, .7, 0x8e6b3a], [-.12, 1.13, .3, .28, 0xc0c0c0]],
            mechanic: [[-.12, .62, .78, .5, 0x1c1e20], [-.12, 1.12, .72, .48, 0x232628], [.13, .68, .85, .62, 0xc1272d]],
            kiosk: [[-.08, .78, 1.6, .82, 0xe8a13a], [-.08, 1.62, 1.6, .6, 0xc1272d], [.15, 1.25, .52, 1.76, 0xdfe9ee]],
            juice: [[0, .68, 1.7, .62, 0xe86a00], [-.11, 1.18, .8, .45, 0xf28c13], [.14, 1.06, .18, 1.38, 0x7a9a3a]],
            bakery: [[-.05, .76, 1.8, .78, 0xc98a3a], [-.05, 1.7, 2.0, .1, 0x8a6f52], [.14, 1.21, .65, 1.68, 0x3a3a3a]],
            butcher: [[-.03, 2.3, 2.4, .08, 0x9aa3ab], [-.12, 1.72, .55, 1.05, 0x8e2424], [.13, .76, .62, .78, 0x9a7b5a]],
            clothes: [[0, 1.9, 2.2, .08, 0x9aa3ab], [-.1, 1.28, .48, 1.16, 0xad1457], [.05, 1.36, .48, 1.0, 0x1565c0]],
            mobile: [[0, .84, 2.4, .95, 0x283593], [0, 1.35, 2.2, .08, 0x35c4ff], [-.14, 1.01, .6, 1.28, 0x111827]],
            barber: [[-.1, .55, .6, .36, 0x9aa3ab], [-.1, 1.05, .58, .7, 0x263238], [.13, 1.07, .5, 1.4, 0xb0bec5]],
            greengrocer: [[-.11, .53, .9, .32, 0x558b2f], [-.11, .85, .84, .32, 0xe8a13a], [.12, .55, .8, .36, 0x2e7d32]],
            laundry: [[-.12, .88, .68, 1.02, 0xeceff1], [0, .88, .68, 1.02, 0xdfe9ee], [.14, 1.75, .7, .9, 0x4fc3f7]],
            hardware: [[-.13, 1.36, .55, 1.98, 0xe0e0e0], [.1, .67, .6, .6, 0xb3540e], [.1, 1.2, .45, .45, 0x1565c0]],
            stationery: [[.12, .8, .9, .86, 0xeceff1], [-.13, 1.45, .45, .6, 0xc1272d], [-.05, 1.35, .45, .6, 0x1565c0]],
          };
          // بضاعة ملوّنة حقيقية لا ظلال سوداء (سماح، ردًا على seq874):
          // كانت sil تسقف الإضاءة عند .035 فاختفت البضاعة وبقي أطلس
          // الداخلية صورة مسطحة. دلوقتي اللون نفسه مظلل 18% للوسطى
          // و32% للجانبيتين مع سقف إضاءة .55 ضد وهج الأبيض، فتقرأ
          // بضاعة 3D أمام التكستشر لا بديلًا عنه.
          const sil = (hex, shade = .82) => {
            const c = C(hex);
            const lum = .2126 * c.r + .7152 * c.g + .0722 * c.b;
            return c.multiplyScalar(Math.min(shade, .55 / Math.max(lum, 1e-4)));
          };
          let kh = 0; for (const ch of shop.kind) kh = (kh * 31 + ch.charCodeAt(0)) | 0;
          (GOODS[shop.kind] || []).forEach(([fx, gy, gw, gh, gc], gi) => {
            if (cs === 1 && gy + gh / 2 > 1.40) return; // فوق حافة الشيش النصف
            let hh = Math.imul(Math.round(b.x * 100) + gi * 7919, 0x85EBCA6B) ^
              Math.imul(Math.round(b.z * 100) - gi * 104729, 0x27D4EB2F) ^ kh;
            hh ^= hh >>> 13; hh = Math.imul(hh, 0xC2B2AE35); hh ^= hh >>> 16;
            const jx = ((hh >>> 0) % 25 - 12) / 100;
            const sc = .94 + ((hh >>> 5) % 13) / 100;
            const bot = gy - gh / 2, h2 = cs === 1 ? Math.min(gh * sc, 1.40 - bot) : gh * sc; // سقف فعلي بعد القياس: قمة <=1.40 تحت حافة الشيش 1.42
            put(b, u + fx * W * bayC / .4 + jx, bot + h2 / 2, .115, gw * sc, h2, .12, sil(gc), trimMats, trimColors, 'noBack'); // cj: ظهرها .055 أمام الزجاج لا يُرى، حذفه -2/صندوق يموّل عربيات cj // عمق .12م: ظهر .055 أمام الزجاج ووجه .175 خلف الشيش .215 // fx مع عرض الباية الوسطى
          });
          // بضاعة البايتين الجانبيتين (سماح): عنصر قائم يسارًا وكومة منخفضة
          // يمينًا لكل نوع (فحص agent04)، فلا تبقى الجانبيتان صورة مسطحة
          // بينما الوسطى بعمق. الغلاف (agent01/08): n=.17 d=.04 فالظهر
          // .15م أمام وجه الجانبية .14م والوجه .19م خلف الشيش .215م
          // والأعمدة .33م؛ العرض <=.80م داخل صافي الباية >=3.07م
          // (agent03/10) والقاع .37م فوق stallriser .36م (agent09).
          // سقف إضاءة .030 أخفت من الوسطى .035 فتبقى البؤرة وسطًا
          // (agent05) ولا كتل سوداء عريضة (agent11). هاش مستقل بملح
          // 0x165667B1 وإزاحة +-0.08م (agent08) بلا rnd فلا تتزحزح
          // المدينة ولا حالة الإغلاق. نصف مقفول: القمة الفعلية بعد
          // المقياس <=1.40م تحت حافة الشيش 1.42م (agent02)، فالكومة
          // اليمنى المنخفضة تبقى والقائم الطويل يختفي خلف الشيش.
          // [عرض, ارتفاع, لون] يسار ثم يمين، بمقاسات مترية لكل نوع.
          const SIDE = {
            food: [[.42, 1.45, 0x6d4c41], [.7, .62, 0x8a3324]],
            market: [[.55, 1.55, 0xc98a3a], [.8, .7, 0x2e7d32]],
            pharmacy: [[.6, 1.05, 0x0a7a3d], [.75, .8, 0xe8f5e9]],
            cafe: [[.28, 1.1, 0x8e6b3a], [.65, .6, 0x4e342e]],
            mechanic: [[.65, 1.3, 0x1c1e20], [.7, .55, 0xc1272d]],
            kiosk: [[.8, .85, 0xdfe9ee], [.6, .75, 0xe8a13a]],
            juice: [[.35, 1.8, 0x7a9a3a], [.7, .6, 0xe86a00]],
            bakery: [[.7, 1.6, 0x8a6f52], [.75, .65, 0xc98a3a]],
            butcher: [[.6, .75, 0x9a7b5a], [.55, .85, 0x8e2424]],
            clothes: [[.45, 1.65, 0xad1457], [.5, .8, 0x1565c0]],
            mobile: [[.5, 1.6, 0x35c4ff], [.7, .7, 0x283593]],
            barber: [[.3, 1.4, 0xb0bec5], [.55, .65, 0x263238]],
            greengrocer: [[.75, 1.1, 0x558b2f], [.7, .6, 0xe8a13a]],
            laundry: [[.45, 1.35, 0x4fc3f7], [.65, .85, 0xeceff1]],
            hardware: [[.5, 1.85, 0xe0e0e0], [.6, .6, 0xb3540e]],
            stationery: [[.55, 1.5, 0xc1272d], [.65, .7, 0x1565c0]],
          };
          (SIDE[shop.kind] || []).forEach(([sw2, sh2, sc2], si) => {
            let hh = Math.imul(Math.round(b.x * 100) + (si + 1) * 9541, 0x85EBCA6B) ^
              Math.imul(Math.round(b.z * 100) - (si + 1) * 20333, 0x27D4EB2F) ^
              kh ^ 0x165667B1 ^ Math.imul(Math.round(u * 100), 0x9E3779B1);
            hh ^= hh >>> 13; hh = Math.imul(hh, 0xC2B2AE35); hh ^= hh >>> 16;
            const jx = ((hh >>> 0) % 17 - 8) / 100;
            const sc = .94 + ((hh >>> 8) % 13) / 100, h2 = sh2 * sc;
            if (cs === 1 && .37 + h2 > 1.40) return; // قمة فعلية فوق حافة الشيش النصف
            put(b, u + (si ? 1 : -1) * (1 + bayC) / 4 * W + jx, .37 + h2 / 2, .17,
              sw2 * sc, h2, .04, sil(sc2, .68), trimMats, trimColors, false, true); // وجه فقط: ظهرها على بعد .01-.03م من زجاج الباية لا يُرى
          });
        }
        // شيش صاج لمحل مقفول/نصف مقفول (سماح): شرائح أفقية حقيقية في
        // نفس trim bucket المدمج أمام البايات (وجهها .20م، خلف الأعمدة
        // .33م) بلا أطلس ولا draw calls. الشريحة بخطوة حقيقية ~0.09م (سماح 23:45 بأمر سيف seq1418: كانت 0.185م أخشن من الحقيقي 0.075-0.10م بمرتين)،
        // ألوان مجلفنة/مدهونة متناوبة خفيفة، سكتا جانب وقضيب قاع وقفل.
        if (cs) {
          const topY = 2.95, botY = cs === 2 ? .18 : 1.42; // قاع المقفول على وش الرصيف .18م (كان stallH-.02=.26-.34م ففجوة .08-.16م فوق الرصيف تبيّن القاعدة؛ سماح 17:45) والنصف ثابت 1.42م فوق سقف البضاعة 1.40م
          if (cs === 2) shopShuttersClosed++; else shopShuttersHalf++;
          const shutC = [C(0x8d99a3), C(0x7e8b94), C(0x6f7d84)];
          // خطوة مضبوطة على الارتفاع فتنتهي آخر شريحة عند botY تمامًا،
          // لا تتجاوزه .165م وتترك القضيب عائمًا فوق الحافة (فحص agent03/10)
          const nSlat = Math.ceil((topY - botY) / .0925), pitch = (topY - botY) / nSlat; // مقفول 30 شريحة بخطوة .0923م ونصف 17 بخطوة .090م
          for (let si = 0; si < nSlat; si++)
            put(b, u, topY - pitch * (si + .5), .19, W - .06, pitch, .05, shutC[si % 3], trimMats, trimColors, false, true); // وجه فقط: ظهر الشريحة نحو الزجاج وطرفاها خلف السكتين
          // سكتا جانب داخل الفتحة ملاصقتان لوجه العمود الداخلي، لا مدفونتين فيه
          put(b, u - W / 2 + .155, (topY + botY) / 2, .20, .1, topY - botY, .08, C(0x4a535a), trimMats, trimColors, false, 'faceSide1');
          put(b, u + W / 2 - .155, (topY + botY) / 2, .20, .1, topY - botY, .08, C(0x4a535a), trimMats, trimColors, false, 'faceSide0');
          put(b, u, botY + .06, .21, W - .02, .12, .09, C(0x3d454c), trimMats, trimColors, false, 'faceTop'); // قضيب قاع: وجه+سطح، بطن النصف عند 1.42م لا يُرى من عين الشارع
          if (cs === 2) put(b, u, .29, .245, .16, .22, .06, C(0x2b2f33), trimMats, trimColors, 'noBack'); // ck: ظهر القفل منطبق على وجه الشرائح .215 فمحذوف، -2/قفل // قفل على قضيب القاع (.18-.30م) يلامس وجه الشرائح .215؛ كان مركز .58م عائمًا فوق القضيب بفجوة شرائح مكشوفة (سماح 17:45)
        } }
      // إطار اليافطة: 4 قضبان تتقدم عن وجهها، لونه الأغمق من خلفية/حروف سماح
      const bg = C(shop.signBg), fg = C(shop.signFg);
      const lum = c => .3 * c.r + .59 * c.g + .11 * c.b;
      const frameC = (lum(bg) < lum(fg) ? bg : fg).multiplyScalar(.55);
      // قضيبا الإطار الأفقيان: غطاءا طرفيهما مغطيان بقائمي الإطار بنفس اللون
      // والمستوى (z-fighting) فبلا جوانب: -8 مثلثات/يافطة، Low كما هو (سماح 14:45)
      put(b, u, sg.y + sg.h / 2 + .06, .13, sg.w + .24, .12, .3, frameC, trimMats, trimColors, 'noSides');
      put(b, u, sg.y - sg.h / 2 - .06, .13, sg.w + .24, .12, .3, frameC, trimMats, trimColors, 'frontOnly'); // 23:45 سطحه عند قاع اليافطة فوق عين الشارع لا يُرى منها، حذفه يموّل شرائح الشيش (عيب معلن: شق من كاميرا عالية قريبة)
      // قائما الإطار: سطحهما وبطنهما منطبقان تمامًا على سطح القضيب
      // العلوي وبطن السفلي وبنفس اللون والعمق، فحذفهما يزيل
      // z-fighting ولا يغير بكسلًا: -8 مثلثات/يافطة، و-4 في Low
      // لأن السطح كان يسقط أصلًا (سماح 15:30).
      put(b, u - sg.w / 2 - .06, sg.y, .13, .12, sg.h + .24, .3, frameC, trimMats, trimColors, 'noTopBottom');
      put(b, u + sg.w / 2 + .06, sg.y, .13, .12, sg.h + .24, .3, frameC, trimMats, trimColors, 'noTopBottom');
      // يافطة عمودية بارزة عمودية على الواجهة (r181): تُقرأ من
      // بعيد على امتداد الرصيف لا من أمام المحل فقط، عند طرف
      // المبنى البعيد عن باي المدخل وخارج قطاع المظلة فلا تخترقها،
      // قاعها 2.6م فوق الراس وطرفها 1.45م من الواجهة. لوحها
      // quadان مزدوجا الوجه + شريطا لون الحروف في خلايا الفتحات
      // وذراعها صندوق واجهة put: صفر draw calls، والتكستشر
      // الداخلي/اليافطة الأصلية كما هما لا بديل عنهما.
      // محل له يافطة نصية (BLADE_KINDS) لا يأخذ يافطة اللون هذه:
      // يافطة عمودية واحدة لكل محل، وتوفير 28x16=448 مثلثًا.
      if (!BLADE_KINDS.has(shop.kind)) {
        const dirB = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
        const tanB = [dirB[1], -dirB[0]];
        const spanB = (b.face === 'S' || b.face === 'N') ? b.w : b.d;
        const frontB = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
        const uB = -(spanB / 2 - .7);
        const P = (nn, yy, off = 0) => [
          b.x + dirB[0] * (frontB + nn) + tanB[0] * (uB + off),
          yy,
          b.z + dirB[1] * (frontB + nn) + tanB[1] * (uB + off)];
        const csB = closedState(b, shop.kind);
        const dimB = csB === 2 ? .82 : csB === 1 ? .92 : 1;
        const nightB = csB === 2 ? 0 : csB === 1 ? .12 : .35; // توهج بلون اليافطة مخفف لا 1 (سماح 15:45)
        const bgC = C(shop.signBg), fgC = C(shop.signFg);
        const bgRgb = [bgC.r * dimB, bgC.g * dimB, bgC.b * dimB];
        const fgRgb = [fgC.r * dimB, fgC.g * dimB, fgC.b * dimB];
        for (const side of [-1, 1]) {
          openingQuads.push(
            [P(.3, 2.6, side * .015), P(1.45, 2.6, side * .015),
             P(1.45, 3.95, side * .015), P(.3, 3.95, side * .015),
             bgRgb, [tanB[0] * side, 0, tanB[1] * side], nightB],
            [P(.5, 3.05, side * .03), P(1.25, 3.05, side * .03),
             P(1.25, 3.5, side * .03), P(.5, 3.5, side * .03),
             fgRgb, [tanB[0] * side, 0, tanB[1] * side], nightB]);
        }
        put(b, uB, 3.97, .70, .04, .07, 1.48, frameC); // ذراع: بطنه 3.935 داخل قمة اللوح 3.95 بـ15مم (كان عائمًا 65مم)، عرضه 40مم يغطي شق اللوح 30مم وجذره مغروس 40مم في الواجهة وطرفه 1.44 كما هو (سماح 15:45)
        if (nightB > 0) shopBladeGlowTris += 8; // 4 quads متوهجة كانت خارج عدّاد openingGlowTris
        shopBladeSigns++;
      }
      // انسكاب ضوء المحل على عتبة الرصيف (سماح): شريطان trim متدرجان
      // أمام الواجهة، لونهما من كلفن النوع (لا signBg: أبيض 6/16،
      // agent01/11) وشدتهما بهاش هجين موضع+مبنى+ملح 0xA24BAED5
      // (5 درجات .58-1.0 فريدة 70/70، agent11) بلا rnd فلا تتزحزح
      // المدينة. الهندسة (agent06/09): سطح الرصيف y=.18 فالشريط
      // y=.19 بسمك .02، وعمقه n=.36-.72م بعد وجه الأعمدة .33م
      // وتارك ممرًا حرًا >=1.28م في أضيق رصيف 2.0م، وعرضه sw-1.6م
      // داخل الأعمدة لا يمتد لباي المدخل. مقفول كليًا: لا شريط
      // (agent04)؛ نصف مقفول: الشريط القريب فقط بشدة .3 وعمق
      // النصف، تسريب تحت حافة الشيش لا بركة كاملة. من جولة 03:00
      // الشريطان في bucket مستقل spillMat متوهج (لا trim) ونفس
      // المثلثات؛ الـ+1 draw call عُوّض بدمج بلاطة الكورنيش في
      // bucket الأرصفة (03:15) فالسقف المعتمد 43 كما هو، وemissive
      // خطي بلون الـinstance نفسه فيبقى كلفن/درجة/نصف-مقفول ليلًا.
      // emissiveIntensity يبدأ صفرًا (نهار مطابق حرفيًا) والمضيف
      // يرفعه بعامل الغسق: city.spillMat.emissiveIntensity=1.35*dusk.
      const csS = closedState(b, shop.kind);
      if (csS < 2) {
        let hh = Math.imul(Math.round(b.x * 100), 0x9E3779B1) ^
          Math.imul(Math.round(b.z * 100), 0x85EBCA6B) ^
          Math.imul(sg.building + 1, 0x27D4EB2F) ^ 0xA24BAED5;
        hh ^= hh >>> 13; hh = Math.imul(hh, 0xC2B2AE35); hh ^= hh >>> 16;
        const grade = .58 + ((hh >>> 0) % 5) * .105; // .58..1.0
        const warm = shop.kelvin <= 3000 ? [1, .82, .6] : shop.kelvin <= 4000
          ? [1, .88, .72] : shop.kelvin <= 5000 ? [.94, .94, .9] : [.82, .9, 1];
        const spillC = k => { const c = C(0x000000);
          c.r = warm[0] * k; c.g = warm[1] * k; c.b = warm[2] * k; return c; };
        const base = grade * (csS === 1 ? .3 : 1);
        // ×2 تعويض تدرج القرص تحت (متوسطه ثلث المركز) فلا يخفت
        // انسكاب المحل عن مستواه القديم رغم نعومة حوافه الجديدة.
        put(b, u, .19, .36, sw - 1.6, .02, .36, spillC(.76 * base), spillMats, spillColors); // يبدأ من وجه العتبة .18م لا .36م فلا شريط مظلم (سماح seq893)
        if (csS === 0)
          put(b, u, .19, .63, sw - 1.6, .02, .18, spillC(.4 * base), spillMats, spillColors);
      }
      // فانوس معلق بذراع أمام محلات الأكل/البيع المفتوحة (حياة
      // واجهة ليلية في trim): قاعه 2.42م فوق الراس، وبعيد عن باي
      // المدخل، ولونه من كلفن المحل. صندوقان/محل وصفر draw calls.
      if (csS === 0 && ['cafe', 'food', 'kiosk', 'juice', 'bakery',
          'market'].includes(shop.kind)) {
        const uL = u + sw / 2 - .8;
        put(b, uL, 2.85, .3, .06, .06, .6, C(0x37474f)); // ذراع قاعها 2.82 على قمة الفانوس بلا فجوة (سماح 13:45)
        put(b, uL, 2.62, .58, .3, .4, .3,
          C(shop.kelvin <= 3000 ? 0xffb74d : shop.kelvin <= 4000
            ? 0xffcc80 : 0xfff3e0)); // فانوس
        // ألواح زجاج متوهجة ليلًا على وجهي الفانوس وجانبيه في openingQuads
        // (aNight=1) فتتوهج مع الغسق كالشبابيك المضاءة، صفر draw calls
        // و+6 مثلثات/فانوس؛ نهارًا نفس لون كلفن كزجاج مضاء بإطار 2سم (سماح 13:45)
        const dirL = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
        const tanL = [dirL[1], -dirL[0]];
        const frontL = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
        const PL = (uu, yy, nn) => [b.x + dirL[0] * (frontL + nn) + tanL[0] * uu,
          yy, b.z + dirL[1] * (frontL + nn) + tanL[1] * uu];
        const lc = rgb(shop.kelvin <= 3000 ? 0xffb74d
          : shop.kelvin <= 4000 ? 0xffcc80 : 0xfff3e0);
        openingQuads.push(
          [PL(uL - .13, 2.44, .732), PL(uL + .13, 2.44, .732),
           PL(uL + .13, 2.80, .732), PL(uL - .13, 2.80, .732),
           lc, [dirL[0], 0, dirL[1]], 1]);
        // جانبا التوهج يسقطان في Low وحده (الوجه الأمامي يفضل
        // ليلًا) تعويضًا لشجر الشوارع؛ medium/high كاملان.
        for (const sd of [-1, 1]) {
          const sideQ = [PL(uL + sd * .152, 2.44, .45),
            PL(uL + sd * .152, 2.44, .71), PL(uL + sd * .152, 2.80, .71),
            PL(uL + sd * .152, 2.80, .45), lc,
            [sd * tanL[0], 0, sd * tanL[1]], 1];
          if (sd < 0) { // ترتيب أركان الجانب الأيسر كما كان حرفيًا
            [sideQ[0], sideQ[1]] = [sideQ[1], sideQ[0]];
            [sideQ[2], sideQ[3]] = [sideQ[3], sideQ[2]];
          }
          sideQ.lowDrop = true; lanternLowDropQuads++;
          openingQuads.push(sideQ);
        }
        shopLanterns++;
      }
      // حياة رصيف (وردية ليل): كوم صناديق/شوال أمام محلات أكل/بيع
      // مفتوحة فقط، ملاصق للواجهة عند طرفها البعيد عن باي المدخل
      // (المدخل عند u موجب، الكوم عند u سالب قرب العمود)، طرفه
      // الخارجي .65م من الواجهة فيبقى >=1.36م ممرًا في أضيق رصيف
      // (2.01م)، وظهره .19م فلا يلمس زجاج الباية (.14م). هاش موضع
      // مستقل بلا rnd، 3 صناديق trim لكل كوم وصفر draw calls،
      // ومصدّم AABB بقمة 1.0م فالبطل/الكاميرا لا يمران خلاله ولا
      // يغطي نقطة تفاعل المحل (عند مركز المبنى، الكوم بعيد عنها).
      if (csS === 0 && ['food', 'market', 'greengrocer', 'bakery',
          'kiosk', 'juice'].includes(shop.kind)) {
        let ch = Math.imul(Math.round(b.x * 100), 0x165667B1) ^
          Math.imul(Math.round(b.z * 100), 0x27D4EB2F) ^ 0x9FB21C65;
        ch ^= ch >>> 13; ch = Math.imul(ch, 0xC2B2AE35); ch ^= ch >>> 16;
        if ((ch >>> 0) / 4294967296 < .8) {
          const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
          const tan = [dir[1], -dir[0]];
          const front = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
          const uC = u - (sw / 2 - .9), ryB = dir[0] ? Math.PI / 2 : 0;
          const at = (uu, n) => [b.x + dir[0] * (front + n) + tan[0] * uu,
            b.z + dir[1] * (front + n) + tan[1] * uu];
          const crateC = [0x8a6f52, 0xa9714b, 0x6d8a4a, 0xb3540e][(ch >>> 4) % 4];
          const [x1, z1] = at(uC, .42), [x2, z2] = at(uC + .78, .40);
          pushTrim(M(x1, .39, z1, .62, .42, .46, ryB), C(crateC));
          pushTrim(M(x1, .78, z1, .5, .36, .4, ryB + .18), C(crateC).multiplyScalar(1.12));
          pushTrim(M(x2, .38, z2, .42, .4, .42, ryB - .12),
            C(shop.kind === 'greengrocer' ? 0x558b2f : 0xc9b18a)); // شوال/خضرة
          const [mx, mz] = at(uC + .35, .41); // مصدّم على غلاف الصناديق المرئي 1.38x.56 لا 1.90x.76 (سماح 14:00)
          const hx = dir[1] ? .69 : .28, hz = dir[1] ? .28 : .69;
          plan.colliders.push({ minX: mx - hx, maxX: mx + hx,
            minZ: mz - hz, maxZ: mz + hz, kind: 'crate', top: 1.0 });
          sidewalkCrates++;
        }
      } else if (csS === 0) {
        // حوض زرع أمام محل مفتوح بلا صناديق (ملابس/موبايلات/حلاق...):
        // نفس غلاف كوم الصناديق وحافته اليسرى، ومركزه مزاح +0.24م (طرف خارجي .645م من الواجهة
        // فيبقى >=1.36م ممرًا، وبعيد عن باي المدخل ونقطة التفاعل)،
        // صندوقان trim (حوض + خضرة) ومصدّم بقمة .85م. هاش مستقل
        // بملح آخر بلا rnd فلا تتزحزح المدينة ولا حالة الإغلاق.
        let ph = Math.imul(Math.round(b.x * 100), 0x27D4EB2F) ^
          Math.imul(Math.round(b.z * 100), 0x165667B1) ^ 0x85EBCA6B;
        ph ^= ph >>> 13; ph = Math.imul(ph, 0xC2B2AE35); ph ^= ph >>> 16;
        if ((ph >>> 0) / 4294967296 < .75) {
          const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
          const tan = [dir[1], -dir[0]];
          const front = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
          const uP = u - (sw / 2 - 1.14), ryP = dir[0] ? Math.PI / 2 : 0; // +0.24م عن مركز الصناديق: القصيص 1.1م كان يخترق قائم البوابة 0.15م (مصدّمه 0.20م)؛ حافته اليسرى rel+0.59 كالصناديق، خلوص 0.09م بصري/0.04م مصدّم من وجه القائم +0.50 (سماح 18:00)
          const px = b.x + dir[0] * (front + .42) + tan[0] * uP;
          const pz = b.z + dir[1] * (front + .42) + tan[1] * uP;
          const potC = [0xa85f46, 0x8a6f52, 0x6d4c41][(ph >>> 4) % 3];
          // نسبة القصيص/الخضرة (سماح 18:15): القصيص كان .50م من .67م فوق الرصيف
          // والخضرة باينة .17م بس فبيقرأ دكّة بغطاء أخضر؛ قصيص .34م (.18-.52)
          // وخضرة .36م (.49-.85، تداخل .03م في القصيص) فالباين .33م، نفس الغلاف
          // والقمة .85م والمصدّم، وبطن الخضرة المخفي داخل القصيص (قاعها .67>.55)
          // يزول بقاع .49 فيوفر مثلثين/حوض في كل الجودات، صفر draw calls جديدة.
          // الخضرة أوسع قليلًا 1.04x.40 (حافة قصيص باينة .03/.025م) فلا تقرأ طوبة.
          pushTrim(M(px, .35, pz, 1.1, .34, .45, ryP), C(potC));
          pushTrim(M(px, .67, pz, 1.04, .36, .40, ryP),
            C([0x2e7d32, 0x558b2f, 0x33691e][(ph >>> 6) % 3]));
          const hx = dir[1] ? .6 : .28, hz = dir[1] ? .28 : .6;
          plan.colliders.push({ minX: px - hx, maxX: px + hx,
            minZ: pz - hz, maxZ: pz + hz, kind: 'planter', top: .85 });
          sidewalkPlanters++;
        }
      }
      // قعدة قهوة على الرصيف (حياة شارع): طاولة وكرسيان متقابلان
      // أمام قهوة مفتوحة فقط، عند u=-3.35 بعيدًا عن باي المدخل
      // (u موجب) ونقطة تفاعل المحل (u=0) وحوض الزرع (طرفه
      // u<=-4.54)، وطرفها الخارجي .93م من الواجهة فيبقى >=1.08م
      // ممرًا في أضيق رصيف (2.01م). 6 صناديق trim ومصدّم بقمة
      // 1.1م (قمة ظهر الكرسي) فالبطل لا يمر خلالها، وصفر draw calls.
      if (csS === 0 && shop.kind === 'cafe') {
        const chairC = C(sg.building % 2 ? 0x2e7d8c : 0xc1272d);
        put(b, -3.35, .72, .55, .85, .07, .7, C(0x8a6f52)); // سطح طاولة
        put(b, -3.35, .36, .55, .09, .65, .09, C(0x37474f)); // رجلها
        put(b, -4.15, .46, .55, .44, .07, .44, chairC); // كرسي غربي
        put(b, -4.42, .78, .55, .07, .62, .44, chairC); // ظهره
        put(b, -2.55, .46, .55, .44, .07, .44, chairC); // كرسي شرقي
        put(b, -2.28, .78, .55, .07, .62, .44, chairC); // ظهره
        const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
        const tan = [dir[1], -dir[0]];
        const front = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
        const mx = b.x + dir[0] * (front + .55) + tan[0] * -3.35;
        const mz = b.z + dir[1] * (front + .55) + tan[1] * -3.35;
        const hx = dir[1] ? 1.15 : .38, hz = dir[1] ? .38 : 1.15;
        plan.colliders.push({ minX: mx - hx, maxX: mx + hx,
          minZ: mz - hz, maxZ: mz + hz, kind: 'ahwa', top: 1.1 });
        ahwaSets++;
      }
      // طاولة عرض 3D أمام كل محل مفتوح (غير القهوة): سطح + واجهة
      // + بضاعة مكدّسة بلون النوع، عند u=2.35 بعيدًا عن نقطة التفاعل
      // (u=0) وباي المدخل (u موجب كبير) وكوم الصناديق (u سالب).
      // كانت عند 2.6 فطرفها اليمين 3.80 يخترقه قائم المظلة الأيمن
      // (مركزه 3.686 في أضيق قطاع) حتى .149م (سماح 15:00، فحص 12
      // وكيل)؛ الإزاحة .25م شمالًا تخلي الطرف 3.55 وخلوص >=.10م من
      // وجه القائم في كل القطاعات. طرفها الخارجي .925م بصريًا و.97م
      // بالمصدّم فيبقى >=1.04م ممرًا في أضيق رصيف (2.01م). التكستشر
      // فوق تفاصيل 3D لا بديل عنها (seq874). مصدّم بقمة 1.18م =
      // قمة البضاعة الفعلية (1.02+.16) لا 1.05، وصفر draw calls.
      if (csS === 0 && shop.kind !== 'cafe') {
        const DISP_C = { food: 0xc1272d, market: 0x2e7d32, pharmacy: 0x0a7a3d,
          mechanic: 0x37474f, kiosk: 0x1446a0, juice: 0xe86a00, bakery: 0xc98d4b,
          butcher: 0x8e2424, clothes: 0xad1457, mobile: 0x35c4ff, barber: 0x37474f,
          greengrocer: 0x558b2f, laundry: 0x2a7fbf, hardware: 0xb3540e,
          stationery: 0xf2c14e };
        const dc = C(DISP_C[shop.kind] || 0xc9a06a);
        put(b, 2.35, .82, .55, 2.4, .08, .75, C(0x8a6f52)); // سطح الطاولة
        { // واجهة ملوّنة نحو الشارع؛ سطحها .78 منطبق على قاع
          // سطح الطاولة وبصمتها n .84..92 داخل بصمته
          // n .175..925 فمدفون كليًا (00:15 تمويل أطراف/وجه
          // داخلي سور): وجه+ظهر+طرفان quads بنفس الأركان
          // واللون (8 بدل 10 مثلثات، 54 طاولة=-108) في
          // خلية الفتحات القائمة صفر draws، بنفس ثمن خامة
          // الفتحات وحجب Low المعلن. القاع لم يكن مرسومًا
          // أصلًا (أصغر بعد .08) فيبقى غائبًا كما كان.
          const ddir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
          const dtan = [ddir[1], -ddir[0]];
          const dfront = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
          const DP = (uu, yy, nn) => [b.x + ddir[0] * (dfront + nn) + dtan[0] * uu,
            yy, b.z + ddir[1] * (dfront + nn) + dtan[1] * uu];
          const dcol = [dc.r ?? 1, dc.g ?? 1, dc.b ?? 1];
          openingQuads.push(
            [DP(1.15, .06, .92), DP(3.55, .06, .92), DP(3.55, .78, .92), DP(1.15, .78, .92), dcol, [ddir[0], 0, ddir[1]]],
            [DP(3.55, .06, .84), DP(1.15, .06, .84), DP(1.15, .78, .84), DP(3.55, .78, .84), dcol, [-ddir[0], 0, -ddir[1]]],
            [DP(3.55, .06, .92), DP(3.55, .06, .84), DP(3.55, .78, .84), DP(3.55, .78, .92), dcol, [dtan[0], 0, dtan[1]]],
            [DP(1.15, .06, .84), DP(1.15, .06, .92), DP(1.15, .78, .92), DP(1.15, .78, .84), dcol, [-dtan[0], 0, -dtan[1]]]);
        }
        // قاعا البضاعتين .86 = قمة سطح الطاولة وبصمتاهما داخلها
        // (فحص 02 جولة 16:15): بطون مدفونة تُحذف صفر تغيير مرئي.
        put(b, 1.8, 1.02, .55, 1.0, .32, .6, dc,
          trimMats, trimColors, false, false, true); // بضاعة مكدّسة
        put(b, 2.95, .98, .55, .85, .24, .55,
          dc.clone ? dc.clone().multiplyScalar(1.3) : dc,
          trimMats, trimColors, false, false, true);
        const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
        const tan = [dir[1], -dir[0]];
        const front = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
        const mx = b.x + dir[0] * (front + .55) + tan[0] * 2.35;
        const mz = b.z + dir[1] * (front + .55) + tan[1] * 2.35;
        const hx = dir[1] ? 1.25 : .42, hz = dir[1] ? .42 : 1.25;
        plan.colliders.push({ minX: mx - hx, maxX: mx + hx,
          minZ: mz - hz, maxZ: mz + hz, kind: 'display', top: 1.18 });
        shopDisplays++;
      }
      // قائما مظلة حقيقيان عند طرفي قطاع المحل (المظلة لم تعد لوحًا
      // عائمًا): قاعهما على الرصيف وقمتهما تحت حافة المظلة المائلة.
      // بلا شرط إغلاق (سماح 15:00): البلاطة نفسها تُبنى للمقفل كليًا
      // فكانت تطفو بلا قوائم (مخبز واحد في البذرة الحالية، +20 مثلثًا
      // ومصدّمان)؛ القوائم إنشاء دائم كالبلاطة لا زينة محل مفتوح.
      if (shop.awning !== 'none' && shop.awning !== 'roller_shutter_half') {
        const dirP = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[b.face];
        const tanP = [dirP[1], -dirP[0]];
        const frontP = (b.face === 'S' || b.face === 'N') ? b.d / 2 : b.w / 2;
        // القائمان تحت بلاطة المظلة فعلًا (سماح 14:00): العرض بسقف
        // البلاطة نفسه min(sw*.92,11) لا sw كاملًا (كانا يبعدان حتى
        // 2.35م عن طرفيها في المحلات الواسعة)، والقمة لباطن البلاطة
        // عند n=.92 بنفس هاش ميلها/سمكها (كانت فجوة .10-.30م).
        let ph2 = Math.imul(Math.round(b.x * 100), 0x9E3779B1) ^
          Math.imul(Math.round(b.z * 100), 0x85EBCA6B) ^ 0xA24B5EED;
        ph2 ^= ph2 >>> 13; ph2 = Math.imul(ph2, 0xC2B2AE35); ph2 ^= ph2 >>> 16;
        const pSlope = (9 + ((ph2 >>> 0) % 8)) * Math.PI / 180;
        const pThick = .09 + ((ph2 >>> 6) % 4) * .02;
        const pWallY = 3.4 + ((ph2 >>> 8) % 6) * .01;
        const pTop = pWallY - .92 * Math.tan(pSlope) -
          pThick / 2 / Math.cos(pSlope) + .02; // غرس 2سم في الباطن
        const pOff = Math.min(sw * .92, 11) / 2 - .45;
        for (const pu of [u - pOff, u + pOff]) {
          const px = b.x + dirP[0] * (frontP + .92) + tanP[0] * pu;
          const pz = b.z + dirP[1] * (frontP + .92) + tanP[1] * pu;
          // قائمة جوانب فقط (فحص 03 جولة 16:15): قمتها مغروسة
          // 2سم في باطن المظلة وقاعها مغروس تحت الرصيف، فسطحها
          // وقاعها مدفونان؛ 8 بدل 10 مثلثات. اللون خطّي مكافئ
          // لـ0x37474f لأن quads الفتحات لا تحوّل مساحة لونية.
          // الثمن: حجب خلية الفتحات 170م بدل trim 190م في Low.
          pushPole(px, pz, 0, pTop, .035, 0x0a1014); // n=.92: ممر حر >=1.05م
          plan.colliders.push({ minX: px - .035, maxX: px + .035,
            minZ: pz - .035, maxZ: pz + .035, kind: 'awning-post', top: pTop }); // مصدّم ببصمة القائم فلا مرور خلاله (سماح 13:45)
        }
      }
      if (due()) yield prog;
    }
    yield (prog = 0.76); // مداخل وواجهات محلات خلصت
    // أطلس داخليات 2x8 (خلية 512x144 ≈ نسبة اللوح): كل نوع محل داخلية مرسومة
    // بظلال بضاعته وإضاءة كلفنه، بدل زجاج مصمت. Mesh مدمج واحد = نفس draw
    // call الزجاج القديم ونفس مثلثاته (12/لوح)، بلا أنوار إضافية.
    const interiorCv = makeCanvas(1024, 1152);
    let interiorAtlas = null;
    if (interiorCv) { const g = interiorCv.g;
      const wall = k => k <= 3000 ? '#926439' : k <= 4000 ? '#927762'
        : k <= 5000 ? '#928376' : '#928c86';
      const lamp = k => k <= 3000 ? '#ffd7b3' : k <= 4000 ? '#ffe9d7'
        : k <= 5000 ? '#fff3e9' : '#fffbf7';
      for (let i = 0; i < SHOPS.length; i++) { const shop = SHOPS[i];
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
            const sn = Math.floor(w / 18), gx = x + (w - ((sn - 1) * 18 + 13)) / 2;
            for (let cxi = 0; cxi < sn; cxi++)
              R(gx + cxi * 18, sy + 4 + ((cxi + r) % 3) * 2, 13, 18 - ((cxi + r) % 3) * 2,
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
        if (due()) yield prog;
      }
      interiorAtlas = finishCanvas(THREE, interiorCv.c);
    }
    { // لوحات الداخلية مدمجة: وجه أمامي واحد/لوح (شريحة أداء):
      // كان صندوقًا 10 مثلثات بلا ظهر، وجوانبه الرفيعة (.08م) مخفية
      // خلف القوائم/الكشف/القاعدة أصلًا، فالوجه وحده بنفس الموضع
      // والـUV والتوهج = مثلثان/لوح وصفر تغيير مقصود من الشارع.
      const pos = [], nor = [], uv = [], idx = [], col = [], night = []; // تلوين + عامل توهج ليل لكل لوح
      const mtx = new THREE.Matrix4(), v3 = new THREE.Vector3();
      const ryOf = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };
      for (let pi = 0; pi < glassPanels.length; pi++) { const pn = glassPanels[pi];
        const shopIdx = Math.max(0, SHOPS.findIndex(x => x.kind === pn.kind));
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ryOf[pn.face]);
        mtx.compose(new THREE.Vector3(pn.x, pn.y, pn.z), q, new THREE.Vector3(pn.w, pn.h, pn.d));
        const u0 = (shopIdx % 2) / 2, vTop = 1 - Math.floor(shopIdx / 2) / 8;
        // كسر تكرار نفس خلية النوع بين المحلات: هاش صحيح ثابت من موضع اللوح
        // بالسنتيمتر (لا عشوائية ولا ترتيب) يختار قلبًا أفقيًا ودرجة حرارة
        // لون وإضاءة. القصّ مرفوض بالفحص: هامش الخلية الآمن 12px فقط.
        // كله في نفس الـMesh المدمج: صفر draw calls ومثلثات إضافية.
        const flip = pn.flip; // موحّد على بايات المحل الثلاث فتتصل حصص الداخلية (سماح 13:45)
        // حرارة اللون من كلفن نوع المحل نفسه (لا هاش أعمى: صيدلية 6000K
        // لا تأخذ أدفأ لوحة وقهوة 2700K لا تأخذ أبردها)؛ الهاش للقلب
        // والإضاءة فقط. الإضاءة أوسع من قبل (.78..99) لأن إزاحة .82
        // القديمة ضغطت التباين الفعلي إلى .956..1.0 فلا يُرى ليلًا.
        const kelvin = SHOPS[shopIdx].kelvin;
        const warm = kelvin <= 3000 ? [1, .92, .84] : kelvin <= 4000 ? [1, .95, .88]
          : kelvin <= 5000 ? [.96, .96, .96] : [.9, .94, 1];
        const bright = pn.bright; // .78/.85/.92/.99 موحّد على المحل (سماح 13:45)
        const tint = warm.map(c => .25 + .75 * c * bright); // فعلي ~.74..99
        const nrm = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
        for (const [lx, ly] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]) {
          v3.set(lx, ly, .5).applyMatrix4(mtx); pos.push(v3.x, v3.y, v3.z);
          nor.push(nrm.x, nrm.y, nrm.z);
          // مقفول كليًا: داخليته مطفأة ليلًا (aNight=0) فلا تتوهج خلف الشيش،
          // ونصف المقفول تسريب خافت .3 تحت الحافة لا توهج محل مفتوح
          night.push(pn.cs === 2 ? 0 : pn.cs === 1 ? .3 : 1);
          const frac = pn.uf0 + (lx + .5) * (pn.uf1 - pn.uf0); // حصة فيزيائية لا ثلث (سماح 16:30)
          // تكرار مرآتي (سماح 18:30): المحل الأوسع من 11.01م يعيد
          // آخر شريط من الخلية مرآتيًا بدل تمديد الصورة كلها، فالثلاجة
          // والرفوف بمقياس واحد في كل محل. خط المرآة عند frac=11.01/W
          // متصل بلا قفزة UV؛ عيبه المعلن تكرار مرآتي لآخر 43% كحد
          // أقصى من الداخلية عند أوسع محل، أهون من تشويه 1.43 مرة.
          const rep = Math.max(1, (pn.glassW || 11.01) / 11.01);
          const sc = frac * rep, pp = sc > 1 ? 2 - sc : sc;
          uv.push(u0 + .01 + (flip ? 1 - pp : pp) * .48,
            vTop - .01 - (.5 - ly) * .105);
          col.push(tint[0], tint[1], tint[2]);
        }
        idx.push(pi * 4, pi * 4 + 1, pi * 4 + 2, pi * 4, pi * 4 + 2, pi * 4 + 3);
        if (due()) yield prog;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setAttribute('aNight', new THREE.Float32BufferAttribute(night, 1));
      geo.setIndex(idx);
      const glassMat = std({ map: interiorAtlas, roughness: .18, metalness: 0, vertexColors: true, // زجاج عازل لا معدن: لمعة أضيق بلا خصم داخلية
        emissive: 0xffffff, emissiveMap: interiorAtlas, emissiveIntensity: .32 });
      // توهج الليل لكل محل على حدة (سماح): لون اللوح نفسه — حرارة اللون
      // والإضاءة من هاش الموضع — يضرب الـemissive، فمحل دافئ خافت ومحل
      // أبيض ساطع بدل توهج موحد لكل المحلات. التربيع يوسّع الفرق
      // (~.74^2*1.25=.69 .. ~.99^2*1.25=1.23). نفس الـMesh والبرنامج: صفر draw calls.
      glassMat.onBeforeCompile = sh => {
        if (!sh.fragmentShader.includes('#include <emissivemap_fragment>') ||
            !sh.vertexShader.includes('#include <begin_vertex>'))
          console.warn('shop glass: shader chunk missing, night tint skipped');
        sh.vertexShader = 'attribute float aNight; varying float vNight;\n' + sh.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvNight = aNight;');
        sh.fragmentShader = 'varying float vNight;\n' + sh.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor * vColor * 1.25 * vNight;');
      };
      glassMat.customProgramCacheKey = () => 'shop-glass-emissive-vcolor-anight';
      // تكستشر داخليات مولّد بالذكاء الاصطناعي WebP (أمر سيف seq466):
      // أطلس 2x8 بنفس ترتيب SHOPS وUV الحالية، 1024x1152 جودة 76
      // (~248KB). الـcanvas الإجرائي يفضل ظاهرًا كبديل لحد ما الـWebP
      // يحمل، ولو فشل التحميل يفضل البديل بلا كسر. نفس الـMesh والمادة:
      // صفر draw calls ومثلثات إضافية، وذاكرة GPU نفس أبعاد الـcanvas.
      deferredShopTex.push(() => {
        const url = new URL('../../assets/textures/shop-interiors.webp', import.meta.url).href;
        new THREE.TextureLoader().load(url, tex => {
          if (!alive()) { tex.dispose?.(); return; }
          tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
          const oldAtlas = glassMat.map; // أطلس canvas الإجرائي المستبدل
          glassMat.map = tex; glassMat.emissiveMap = tex;
          glassMat.needsUpdate = true;
          if (oldAtlas && oldAtlas !== tex) oldAtlas.dispose?.();
          group.userData.shopInteriorTex = 'webp';
        }, undefined, () => { group.userData.shopInteriorTex = 'canvas-fallback'; });
      });
      const glassMesh = add(new THREE.Mesh(geo, glassMat), glassPanels.length * 2);
      glassMesh.receiveShadow = true; glassMesh.matrixAutoUpdate = false;
      group.userData.glassMat = glassMat; // لرفع التوهج ليلًا من المضيف
    }
    yield (prog = 0.84); // داخليات محلات خلصت
    // أطلس يفط 2x8: كل خلية اسم محل بألوان سماح؛ جوانب الصندوق من ركن الخلية
    // أطلس 2048x1536: الثلثان العلويان يفط أفقية (خلية 1024x128)، والثلث
    // السفلي خلايا مربعة 256x256 ليفط عمودية (blade) باسم مكدّس الأسطر —
    // فرض خلية 8:1 على وجه عمودي يشوّه الحروف ~14 مرة (فحص agent02).
    const landmarkSignsDrawn = new Set();
    // ضغط الأطلس 2048x2048 <- 2048x1536 (سماح 16:15): صفوف أفقية
    // 0..9 (محلات 0..15 + خدمات 16/17 + كوبري مضغوط 22->18 داخل
    // البنّاء فقط، atlasIdx في الخطة ثابت) ثم شريط blade واحد
    // y1280..1536 بست خلايا للأنواع الستة فقط لا 16. بلا تصغير أي
    // خلية/خط: -25% بكسلات (~5.3MiB GPU مع mips)، صفر مثلثات/draw.
    const bladeSlot = new Map([...BLADE_KINDS].map((k, slot) => [k, slot]));
    const compactIdx = idx => idx === 22 ? 18 : idx;
    const signCv = makeCanvas(2048, 2560); // bm: +شريط 512px لأسماء الشوارع تحت شريط المحطات bf
    let signAtlas = null;
    if (signCv) { const g = signCv.g;
      for (let i = 0; i < SHOPS.length; i++) { const shop = SHOPS[i];
        const x0 = (i % 2) * 1024, y0 = Math.floor(i / 2) * 128;
        g.fillStyle = shop.signBg; g.fillRect(x0, y0, 1024, 128);
        g.fillStyle = shop.signFg; g.font = 'bold 84px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(shop.name, x0 + 512, y0 + 68, 960);
        if (bladeSlot.has(shop.kind)) {
          const bx = bladeSlot.get(shop.kind) * 256, by = 1280;
          g.fillStyle = shop.signBg; g.fillRect(bx, by, 256, 256);
          g.strokeStyle = shop.signFg; g.lineWidth = 10;
          g.strokeRect(bx + 8, by + 8, 240, 240);
          g.fillStyle = shop.signFg; g.font = 'bold 46px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif';
          const words = shop.name.split(' ');
          words.forEach((wd, wi) =>
            g.fillText(wd, bx + 128, by + 128 + (wi - (words.length - 1) / 2) * 56, 224));
          // مسامير تثبيت اللوحة (سماح 17:30): 4 رؤوس مرسومة في
          // أركان الخلية داخل الإطار، باينة على وجهي القراءة،
          // صفر مثلثات/draw. نصف قطر 6px من 256 على لوحة .8م
          // = رأس ~3.8سم، وشق مفك أفقي خافت لا يتوهج ليلًا.
          for (const [sx2, sy2] of [[28, 28], [228, 28], [28, 228], [228, 228]]) {
            g.fillStyle = '#3a3a3a'; g.beginPath();
            g.arc(bx + sx2, by + sy2, 6, 0, Math.PI * 2); g.fill();
            g.strokeStyle = '#666666'; g.lineWidth = 2; g.beginPath();
            g.moveTo(bx + sx2 - 4, by + sy2); g.lineTo(bx + sx2 + 4, by + sy2); g.stroke();
          }
        }
        if (due()) yield prog;
      }
      for (const sg of plan.landmarkSigns || []) {
        if (sg.atlasIdx < 16 || landmarkSignsDrawn.has(sg.atlasIdx)) continue;
        landmarkSignsDrawn.add(sg.atlasIdx);
        const def = [...(plan.services || []), ...(plan.gates || []),
          { kind: 'bridge', name: 'كوبري الحي', signBg: '#14506e', signFg: '#ffe9a8' }]
          .find(d => d.name === sg.name);
        const cIdx = compactIdx(sg.atlasIdx);
        const x0 = (cIdx % 2) * 1024, y0 = Math.floor(cIdx / 2) * 128;
        g.fillStyle = def?.signBg || '#14506e'; g.fillRect(x0, y0, 1024, 128);
        g.strokeStyle = def?.signFg || '#ffe9a8'; g.lineWidth = 6;
        g.strokeRect(x0 + 10, y0 + 10, 1004, 108);
        g.fillStyle = def?.signFg || '#ffe9a8';
        g.font = 'bold 76px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(sg.name, x0 + 512, y0 + 68, 940);
      }
      // يافطتا جامع/مستشفى r217 في خليتين فاضيتين أصلًا من نفس
      // الأطلس (أفقية 19 جنب الكوبري، ومربعة 6 في شريط blade):
      // كان الجامع والمستشفى بلا اسم مقروء، صفر بكسلات جديدة.
      g.fillStyle = '#14594f'; g.fillRect(1024, 1152, 1024, 128);
      g.strokeStyle = '#ffe9a8'; g.lineWidth = 6;
      g.strokeRect(1034, 1162, 1004, 108);
      g.fillStyle = '#ffe9a8';
      g.font = 'bold 90px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(MOSQUE.name, 1536, 1220, 940);
      g.fillStyle = '#1565c0'; g.fillRect(1536, 1280, 256, 256);
      g.strokeStyle = '#c1272d'; g.lineWidth = 12;
      g.strokeRect(1546, 1290, 236, 236);
      g.fillStyle = '#ffffff';
      g.font = 'bold 58px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif';
      g.fillText('مستشفى', 1664, 1380, 224);
      g.fillText('النور', 1664, 1448, 224);
      // dk: خلية blade 7 الفاضية الوحيدة (0-5 محلات، 6 مستشفى)
      // ليافطة عمود الموقف الزرقاء: رمز أتوبيس أبيض + «موقف»
      // على أزرق بإطار أبيض، تُقرأ من الطريق ومن ظهر المظلة.
      // صفر بكسلات أطلس جديدة وصفر draws (نفس signsMesh).
      g.fillStyle = '#1565c0'; g.fillRect(1792, 1280, 256, 256);
      // dn (seq1803): وجه الطريق كبر 1.40x1.16م فالخلية
      // المربعة تتمدد أفقيًا x1.207؛ رسم الخلية مضغوط
      // أفقيًا x0.8286 حول مركزها فيلغي التمدد على الوجه
      // (الأتوبيس و«موقف» بنسبهما الأصلية) صفر مثلثات.
      g.save(); g.translate(1920, 0); g.scale(1.30 / 1.60, 1); // do: وجه طريق 1.60x1.30
      g.translate(-1920, 0);
      g.strokeStyle = '#ffffff'; g.lineWidth = 10;
      g.strokeRect(1804, 1292, 232, 232);
      g.fillStyle = '#ffffff'; // جسم الأتوبيس
      g.beginPath(); g.roundRect(1840, 1318, 160, 104, 18); g.fill();
      g.fillStyle = '#1565c0'; // زجاج أمامي مقسوم + شريط
      g.fillRect(1856, 1334, 58, 40); g.fillRect(1926, 1334, 58, 40);
      g.fillRect(1840, 1388, 160, 10);
      g.fillStyle = '#f2c14e'; // فوانيس
      g.beginPath(); g.arc(1864, 1410, 9, 0, Math.PI * 2);
      g.arc(1976, 1410, 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#10243e'; // عجلتان بقاع الجسم
      g.beginPath(); g.arc(1876, 1426, 17, 0, Math.PI * 2);
      g.arc(1964, 1426, 17, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(1876, 1426, 7, 0, Math.PI * 2);
      g.arc(1964, 1426, 7, 0, Math.PI * 2); g.fill();
      g.font = 'bold 70px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('موقف', 1920, 1490, 230); // dl: خط أكبر داخل الخلية
      g.restore(); // dn: نهاية ضغط خلية وجه الطريق
      // أسماء محطات الميكروباص (bf): الشريط الجديد y1536..2048
      // خلايا 512x64 (4/صف × 8 صفوف = 32 >= 30 موقفًا)، بيضاء
      // بشريط ومربع هوية بلون الخط واسم عربي داكن مقروء من
      // الطريق على لوحة 3.4x.42م (نسبة 8.1 ≈ خلية 8:1).
      planBusStops().forEach((st, i) => {
        const x0 = (i % 4) * 512, y0 = 1536 + Math.floor(i / 4) * 64;
        const routeCss = '#' + st.boardColor.toString(16).padStart(6, '0');
        g.fillStyle = '#ffffff'; g.fillRect(x0, y0, 512, 64);
        g.fillStyle = routeCss; g.fillRect(x0, y0 + 52, 512, 12);
        g.fillRect(x0 + 424, y0 + 2, 80, 48); // مربع هوية الخط يمينًا (بداية RTL)
        g.fillStyle = '#ffffff'; // رقم الخط + سهم الاتجاه (bg، كان فاضيًا)
        g.font = 'bold 32px system-ui,sans-serif'; // dn: رقم 29->32px (seq1803 أصغر من قبل)
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(st.routeNo, x0 + 464, y0 + 14);
        g.font = 'bold 28px system-ui,sans-serif'; // dn: سهم 26->28px صفر مثلثات
        g.fillText(st.nameBoardArrow, x0 + 464, y0 + 38); // dj: \u2190 دائمًا (يمين الخلية عند طرف الاقتراب)
        g.fillStyle = '#10243e';
        g.font = 'bold 46px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif';
        g.fillText(st.stationName, x0 + 205, y0 + 25, 400);
        // ds (توحة seq1860): نص وجهة 11px (~73مم) في شريط
        // y+52..64 كان يظهر على لوحة اسم المظلة وحدها (وجه
        // يافطة العمود مقصوص عند 52px) مكررًا وجهة dq الكبيرة
        // 96مم؛ حُذف النص وبقي الشريط شريط هوية بلون الخط
        // بلا نص صغير. صفر مثلثات/draws، وبلا مساس بقصّ العمود.
      });
      // أسماء الشوارع (bm): شريط y2048..2560 خلايا 512x96
      // (4/صف، 10 أسماء في 3 صفوف) مينا أزرق مصري #123e8f
      // بإطار أبيض داخلي واسم عربي أبيض عريض، نسبة خلية
      // 5.33 = نسبة اللوحة 1.7/.32 فلا تشوّه حروف.
      const streetNames = [...Object.values(STREET_NAMES.v),
        ...Object.values(STREET_NAMES.h)];
      streetNames.forEach((nm, i) => {
        const x0 = (i % 4) * 512, y0 = 2048 + Math.floor(i / 4) * 96;
        g.fillStyle = '#1450b4'; g.fillRect(x0, y0, 512, 96);
        g.strokeStyle = '#f4f1e6'; g.lineWidth = 4;
        g.strokeRect(x0 + 7, y0 + 7, 498, 82);
        g.fillStyle = '#ffffff';
        g.font = 'bold 52px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(nm, x0 + 256, y0 + 46, 470); // bu: خلوص ذيول الحروف
      });
      // dq: وجهات لافتة العمود بخمس نسخ كبيرة في شريط الأطلس
      // الحر أسفل خلايا أسماء الشوارع (تنتهي y2336): منطقة
      // 760x66px لكل وجهة (نسبة 11.515 = شريط 1520x132مم فلا
      // تشوّه) بخط 48px فيصير النص 96مم بدل 44.7 (2.15x)،
      // وأطول وجهة «إلى شبرا الخيمة» 323px في 760 بهامش
      // 218px/جهة بلا قص ولا ضغط maxWidth. صفر بكسلات أطلس
      // جديدة (نفس 2048x2560) وصفر draws (نفس signsMesh).
      const busDestVariants = [
        ['\u0625\u0644\u0649 \u0634\u0628\u0631\u0627 \u0627\u0644\u062e\u064a\u0645\u0629', '#c1272d'],
        ['\u0625\u0644\u0649 \u062d\u0644\u0648\u0627\u0646', '#c1272d'],
        ['\u0625\u0644\u0649 \u0645\u062f\u064a\u0646\u0629 \u0646\u0635\u0631', '#1565c0'],
        ['\u0625\u0644\u0649 \u0627\u0644\u062c\u064a\u0632\u0629', '#1565c0'],
        ['\u0625\u0644\u0649 \u0627\u0644\u0645\u0639\u0627\u062f\u064a', '#2e7d6b']];
      busDestVariants.forEach(([dest, css], k) => {
        const dx = (k % 2) * 760, dy = 2350 + Math.floor(k / 2) * 66;
        g.fillStyle = css; g.fillRect(dx, dy, 760, 66);
        g.fillStyle = '#ffffff';
        g.font = 'bold 48px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(dest, dx + 380, dy + 34);
      });
      signAtlas = finishCanvas(THREE, signCv.c);
    }
    const base = new THREE.BoxGeometry(1, 1, 1);
    const bp = base.attributes.position, bn = base.attributes.normal, bu = base.attributes.uv, bi = base.index;
    const pos = [], nor = [], uv = [], col = [], night = []; // تلوين + عامل توهج ليل لكل يافطة
    // فهرس مرتب (يبقى ثم يسقط): وجه القراءة وذراع اليفطة
    // العمودية يبقيان، وحواف السمك lowDrop تسقط في Low
    // بـdrawRange على نفس الـMesh وترجع كاملة في medium/high.
    const idxKeep = [], idxDrop = [];
    const mtx = new THREE.Matrix4(), v3 = new THREE.Vector3();
    const ryOf = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };
    let vBase = 0, bladeCount = 0;
    // يافطة الجامع على واجهته الجنوبية فوق بوابته (إطارها trim
    // تحت فحواف سمكها محجوبة كيُفط المحلات) في نفس Mesh اليُفط.
    const allSigns = [...plan.signs, ...(plan.landmarkSigns || []),
      // يافطة جامع أكبر (9.6×1.2م) بارزة عن النوافذ الماسية
      // بكوابيل trim تحت، ولوحة مدخل على توتم الصحن بمستوى
      // الشارع فتقرأ من كاميرا لعب لا من فوق فقط (r221: خارج الكادر).
      { building: -1, framed: true, face: 'S', kind: 'mosque',
        name: MOSQUE.name, atlasIdx: 19, w: 9.6, h: 1.2, thickness: .24,
        y: 6.82, bottom: 6.22, x: MOSQUE.x, z: MOSQUE.z + 6.92 },
      { building: -1, framed: true, face: 'S', kind: 'mosque',
        name: MOSQUE.name, atlasIdx: 19, w: 3.4, h: .45, thickness: .18,
        y: 2.92, bottom: 2.7, x: -41.1, z: 52.72 }];
    landmarkTextSigns = 4; // جامع واجهة+مدخل ومستشفى واجهة+توتم
    for (let si = 0; si < allSigns.length; si++) { const sg = allSigns[si];
      // تباين اليُفط لكل محل (سماح): هاش ثابت من موضع اليافطة بالسنتيمتر
      // يختار إضاءة .80/.87/.94/1.0 ولمحة دافئة أو باردة خفيفة، فلا تتوهج
      // كل اليُفط بنفس الدرجة ليلًا ولا تبدو جديدة كلها نهارًا. الحد الأدنى
      // .80 حتى يبقى الاسم مقروءًا. نفس الـMesh: صفر draw calls إضافية.
      let hh = Math.imul(Math.round(sg.x * 100), 0x9E3779B1) ^
        Math.imul(Math.round(sg.z * 100), 0x85EBCA6B) ^ 0x51ED270B;
      hh ^= hh >>> 13; hh = Math.imul(hh, 0xC2B2AE35); hh ^= hh >>> 16;
      const hu = hh >>> 0, bright = .80 + (hu % 4) * .07; // .80..1.01
      const lean = ((hu >>> 5) % 3) - 1; // -1 بارد، 0 محايد، 1 دافئ
      const csSign = sg.building >= 0 ? closedState(plan.buildings[sg.building], sg.kind) : 0;
      // النهار: وجه المقفول باهت قليلًا لكن مقروء (.82)؛ الليل: aNight يطفئ
      // التوهج وحده (مقفول 0، نصف .35) بدل ظلم النهار بـdim=.32 (فحص agent02)
      const dim = csSign === 2 ? .82 : csSign === 1 ? .92 : 1;
      const nightF = csSign === 2 ? 0 : csSign === 1 ? .35 : 1;
      const tint = [bright * (1 + lean * .03), bright, bright * (1 - lean * .04)]
        .map(c => Math.min(1, c * dim));
      const shopIdx = sg.atlasIdx ?? SHOPS.findIndex(x => x.kind === sg.kind);
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ryOf[sg.face]);
      mtx.compose(new THREE.Vector3(sg.x, sg.y, sg.z), q,
        new THREE.Vector3(sg.w, sg.h, sg.thickness));
      const cIdx = compactIdx(shopIdx);
      const u0 = (cIdx % 2) / 2, vTop = 1 - Math.floor(cIdx / 2) / 20; // bm: 128/2560
      for (let i = 0; i < bp.count; i++) {
        v3.fromBufferAttribute(bp, i).applyMatrix4(mtx); pos.push(v3.x, v3.y, v3.z);
        const n = new THREE.Vector3(bn.getX(i), bn.getY(i), bn.getZ(i)).applyQuaternion(q);
        nor.push(n.x, n.y, n.z);
        night.push(bn.getZ(i) > .5 ? nightF : 0); // وجه القراءة بس يتوهج؛ الجوانب والظهر مطفية
        if (bn.getZ(i) > .5) { // وجه +z المحلي = وجه اليافطة نحو الشارع (نفس معيار الزجاج)
          uv.push(u0 + (.01 + bu.getX(i) * .98) / 2, vTop - (.01 + (1 - bu.getY(i)) * .98) / 20); // هامش UV ضد تسرب الصف المجاور
          col.push(tint[0], tint[1], tint[2]);
        } else { // جوانب/ظهر: لون خلفية الخلية مخفوتًا لا حافة مشبعة
          uv.push(u0 + .004, vTop - .004); col.push(.55, .53, .51);
        }
      }
      // ظهر اليافطة ملاصق للحائط لا يُرى: حذفه مثلثان/يافطة.
      // حواف سمك يافطة المحل (0..3) محجوبة كليًا بإطارها: الإطار
      // عمقه .30م من -.02 إلى +.28 واللوح .26م من -.02 إلى +.24،
      // وقضبان الإطار تحيط باللوح بلا فجوة وبروز .04م أمامه، فلا
      // زاوية خارجية ترى الحواف في أي جودة — حذفها نهائيًا (سماح
      // 16:00، -8 مثلثات × 70 محلًا = -560 في Medium/High، وLow
      // كان يسقطها أصلًا). يفط المعالم بلا إطار: حوافها تبقى
      // idxDrop كما هي. ظل اللوح يبقى من وجه القراءة وحده.
      for (let i = 0; i < bi.count; i++) {
        const face = Math.floor(i / 6);
        if (face === 5) continue;
        if (face < 4 && (sg.building >= 0 || sg.framed)) continue;
        (face === 4 ? idxKeep : idxDrop).push(bi.getX(i) + vBase);
      }
      vBase += bp.count;
      // يافطة عمودية (سماح) لأنواع خدمية تُقرأ من امتداد الرصيف: لوحة
      // .8x.72م بارزة .8م عن الواجهة، قاعها 2.43م أي خلوص 2.25م فوق سطح
      // الرصيف (.18م) فيعدّي معيار المشاة 2.2م بهامش 5سم، وقمتها 3.15م
      // تحت عارضة الواجهة (قاعها 3.22م) وقاع اليافطة الأفقية (3.66م)؛
      // قُصّرت 8سم 17:15 (كانت .8م قاعها 2.35م = خلوص 2.17م فقط فوق
      // الرصيف) بعد نقد توحة seq1109، وضغط النص الرأسي 10% معلن.
      // نفس الـMesh والأطلس والـtint: صفر draw calls، +24 مثلثًا للمحل
      // (لوحة + ذراع تثبيت) لأنواع مختارة فقط لا كل المحلات.
      if (BLADE_KINDS.has(sg.kind)) {
        bladeCount++; shopBladeSigns++; // عدّاد واحد: يافطة عمودية/محل
        const dir = FACE_DIR[sg.face], tan = [dir[1], -dir[0]];
        const endU = sg.w / 2 + .02; // عند طرف اليافطة الأفقية
        const cx = sg.x + tan[0] * endU + dir[0] * .29;
        const cz = sg.z + tan[1] * endU + dir[1] * .29;
        const bu0 = bladeSlot.get(sg.kind) / 8, bvTop = 1 / 2; // bm: 1-1280/2560
        const qb = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0), ryOf[sg.face] + Math.PI / 2);
        const boxes = [
          { x: cx, y: 2.79, z: cz, sx: .8, sy: .72, sz: .09, blade: true }, // قاع 2.43 (خلوص 2.25 فوق الرصيف) وقمة 3.15
          { x: cx - dir[0] * .015, y: 3.17, z: cz - dir[1] * .015, sx: .81, sy: .05, sz: .05, blade: false }, // ذراع .81م مزاح 1.5سم نحو الواجهة: جذره مدفون 2سم في الواجهة وطرفه عند .79م داخل حافة اللوحة (.8م) بـ1سم فلا يبرز عنها (كان .84م متمركزًا يبرز 2سم عند الطرف، نقد توحة seq1123؛ تقصيره متمركزًا كان يفصله عن الواجهة)؛ بطنه 3.145 داخل قمة اللوحة 3.15 بـ5مم، وقمته 3.195 تحت قاع العارضة 3.22 بـ25مم (سماح 17:30)
        ];
        for (const bx of boxes) {
          mtx.compose(new THREE.Vector3(bx.x, bx.y, bx.z), qb,
            new THREE.Vector3(bx.sx, bx.sy, bx.sz));
          for (let i = 0; i < bp.count; i++) {
            v3.fromBufferAttribute(bp, i).applyMatrix4(mtx); pos.push(v3.x, v3.y, v3.z);
            const n = new THREE.Vector3(bn.getX(i), bn.getY(i), bn.getZ(i)).applyQuaternion(qb);
            nor.push(n.x, n.y, n.z);
            night.push(bx.blade && Math.abs(bn.getZ(i)) > .5 ? nightF : 0); // الذراع والحواف مطفية
            if (bx.blade && Math.abs(bn.getZ(i)) > .5) { // وجها القراءة على الرصيف
              const uu = bu.getX(i); // UV الصندوق غير معكوسة أصلًا على -z؛ القلب كان يصنع المرآة (سماح 14:00)
              uv.push(bu0 + (.01 + uu * .98) / 8, bvTop - (.01 + (1 - bu.getY(i)) * .98) / 10); // 256/2560
              col.push(tint[0], tint[1], tint[2]);
            } else {
              uv.push(u0 + .004, vTop - .004); col.push(.4, .38, .36);
            }
          }
          // لوحة عمودية وذراعها: وجهَا القراءة +-z (4/5) يبقيان
          // وحواف السمك تسقط في Low (الذراع قضيب .05م فوق اللوحة:
          // وجهاه الجانبيان بنفس ظلّه من الرصيف، وحوافه لا تُقرأ).
          for (let i = 0; i < bi.count; i++) {
            const face = Math.floor(i / 6);
            (face < 4 ? idxDrop : idxKeep).push(bi.getX(i) + vBase);
          }
          vBase += bp.count;
        }
      }
      if (due()) yield prog;
    }
    // لوحتا مستشفى النور المربعتان: واجهة غربية أكبر (3×3م) فوق
    // مظلة الطوارئ وتحت الصليب، ولوحة توتم عند حارة الإسعاف
    // بمستوى الشارع. وجه قراءة واحد من خلية blade 6 لكل لوحة،
    // وإطاراهما trim تحت فبلا حواف سمك (مثلثان/لوحة).
    for (const panel of [
      { x: HOSPITAL.x - 8.72, y: 5.55, z: HOSPITAL.z, s: 3.0 },
      { x: 68.12, y: 3.65, z: -23.6, s: 1.7 }]) {
      const qb = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0), ryOf.W);
      mtx.compose(new THREE.Vector3(panel.x, panel.y, panel.z),
        qb, new THREE.Vector3(panel.s, panel.s, .18));
      for (let i = 0; i < bp.count; i++) {
        v3.fromBufferAttribute(bp, i).applyMatrix4(mtx);
        pos.push(v3.x, v3.y, v3.z);
        const n = new THREE.Vector3(bn.getX(i), bn.getY(i), bn.getZ(i))
          .applyQuaternion(qb);
        nor.push(n.x, n.y, n.z);
        night.push(bn.getZ(i) > .5 ? 1 : 0);
        if (bn.getZ(i) > .5) {
          uv.push(6 / 8 + (.01 + bu.getX(i) * .98) / 8,
            1 / 2 - (.01 + (1 - bu.getY(i)) * .98) / 10); // bm أطلس 2560
          col.push(1, 1, 1);
        } else { uv.push(.754, .49); col.push(.4, .38, .36); } // داخل خلية مستشفى bm
      }
      for (let i = 0; i < bi.count; i++) {
        if (Math.floor(i / 6) !== 4) continue;
        idxKeep.push(bi.getX(i) + vBase);
      }
      vBase += bp.count;
    }
    // وجوه قراءة أسماء المحطات (bf): وجه واحد/موقف من خليته
    // 512x64 في الشريط السفلي، ملاصق لوجه اللوحة البيضاء trim
    // (v=-.955) وبارز عنها نحو الطريق، في نفس signsMesh والأطلس
    // الممدود: +0 draw calls و+2 مثلث/موقف = +60. الاتجاه نحو
    // الطريق: محور v -> وجه E/W، محور h -> وجه S/N حسب الجهة.
    planBusStops().forEach((st, i) => {
      const face = st.axis === 'v' ? (st.side > 0 ? 'W' : 'E')
        : (st.side > 0 ? 'N' : 'S');
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0), ryOf[face]);
      const bx = st.axis === 'v' ? st.x + st.side * -.96 : st.x;
      const bz = st.axis === 'v' ? st.z : st.z + st.side * -.96;
      mtx.compose(new THREE.Vector3(bx, st.roofY - .14, bz), q,
        new THREE.Vector3(3.4, .42, .02));
      const u0 = (i % 4) / 4, vTop = 1 - (1536 + Math.floor(i / 4) * 64) / 2560;
      for (let k = 0; k < bp.count; k++) {
        v3.fromBufferAttribute(bp, k).applyMatrix4(mtx);
        pos.push(v3.x, v3.y, v3.z);
        const n = new THREE.Vector3(bn.getX(k), bn.getY(k), bn.getZ(k))
          .applyQuaternion(q);
        nor.push(n.x, n.y, n.z);
        night.push(bn.getZ(k) > .5 ? 1 : 0);
        if (bn.getZ(k) > .5) {
          uv.push(u0 + (.005 + bu.getX(k) * .99) / 4,
            vTop - (.01 + (1 - bu.getY(k)) * .98) / 40); // 64/2560
          col.push(1, 1, 1);
        } else { uv.push(u0 + .002, vTop - .002); col.push(.4, .38, .36); }
      }
      for (let k = 0; k < bi.count; k++) {
        if (Math.floor(k / 6) !== 4) continue;
        idxKeep.push(bi.getX(k) + vBase);
      }
      vBase += bp.count;
    });
    // dn (نقد توحة seq1803: الاسم/الرقم لا يُقرآن على مسافة
    // مشهد): اليافطة كلها كبرت .95x.95 -> 1.40x1.16م مركز
    // y3.14 (قاعها 2.56 فوق طرف العلم 2.52 بـ4سم وقمتها
    // 3.72) فلوحة الخط 1.32x.792م مركز y3.284 نسبتها
    // 1.667 = مربع الخط 80/48 فلا تمدد، وشريط الاسم
    // 1.32x.202م مركز y2.727 من منطقة 340x52px في خليته
    // (نسبة 6.54 = 1.32/.202 فلا تشوّه). قياس خط اللعبة
    // الفعلي (YaOsta Arabic = Noto Sans Arabic Bold
    // المضمّن، لا Naskh الوكيل في dm): أطول اسم «عبد المنعم
    // رياض» 278.6px عند 38px و«كورنيش المعادي» 273.0px،
    // فيسعان منطقة 340px بهامش 30.7/33.5px لكل جهة بلا
    // قص (منطقة dm ‏300px كان هامشها 10.7px فقط). حروف
    // الاسم 12.0 -> 14.8سم (+23%) والرقم 32px على لوحة
    // أطول 39% فيكبر ~50%. وجه الطريق 1.40x1.16 ورسم
    // خليته مضغوط أفقيًا فوق فلا تمدد. صفر مثلثات جديدة
    // (تكبير quads قائمة + UV) وصفر draws؛ إطار أزرق 4سم
    // حول اللوحتين فعرضاهما متساويان 1320مم بالضبط.
    for (const [si, st] of planBusStops().entries()) {
      const roadFace = st.axis === 'v' ? (st.side > 0 ? 'W' : 'E')
        : (st.side > 0 ? 'N' : 'S');
      const opp = { E: 'W', W: 'E', N: 'S', S: 'N' };
      for (const [face, vv, kind] of [[roadFace, -.775, 'road'],
        [opp[roadFace], -.705, 'route'], [opp[roadFace], -.705, 'name'],
        [opp[roadFace], -.705, 'dest']]) { // dq: +وجه وجهة/موقف
        const q = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0), ryOf[face]);
        const fx = st.axis === 'v' ? st.x + st.side * vv : st.x + st.approachU;
        const fz = st.axis === 'v' ? st.z + st.approachU : st.z + st.side * vv;
        // do seq1811: يافطة 1.60x1.30 مركز y3.21 (قاع2.56 قمة3.86)،
        // لوحة خط 1.52x.912 مركز3.38 (نسبة1.667)، شريط اسم
        // 1.52x.260 مركز2.71 من منطقة 374x64px (نسبة5.84=
        // 1.52/.26) بخط46px فحروف الاسم 18.7سم بدل14.8؛
        // أطول اسمين 337.2/330.5px بهامش18.4/21.8px بلا قص.
        // dq: وجه المظلة أعيد توزيعه داخل نفس 2.58..3.836:
        // وجهة 132مم (2.58..2.712 مركز2.646) + فجوة12 + اسم
        // 212مم (2.724..2.936 مركز2.830، UV مقصوص عند 52px
        // من الخلية فحروف الاسم 187.5مم كما هي) + فجوة12 +
        // لوحة خط 888مم (2.948..3.836 مركز3.392، انضغاط
        // رأسي 2.6% للرقم/السهم) بدل وجهة 48.75/اسم260/
        // خط912 وفجوة84. قمة/قاع اللافتة والهوامش ثابتة.
        mtx.compose(new THREE.Vector3(fx,
          kind === 'road' ? 3.21 : kind === 'route' ? 3.392
            : kind === 'name' ? 2.830 : 2.646, fz), q,
          new THREE.Vector3(kind === 'road' ? 1.60 : 1.52,
            kind === 'road' ? 1.30 : kind === 'route' ? .888
              : kind === 'name' ? .212 : .132, .02));
        for (let k = 0; k < bp.count; k++) {
          v3.fromBufferAttribute(bp, k).applyMatrix4(mtx);
          pos.push(v3.x, v3.y, v3.z);
          const n = new THREE.Vector3(bn.getX(k), bn.getY(k), bn.getZ(k))
            .applyQuaternion(q);
          nor.push(n.x, n.y, n.z);
          night.push(bn.getZ(k) > .5 ? 1 : 0);
          if (bn.getZ(k) > .5) {
            if (kind === 'road') uv.push(7 / 8 + (.01 + bu.getX(k) * .98) / 8,
              1 / 2 - (.01 + (1 - bu.getY(k)) * .98) / 10); // خلية 7: 256/2560
            else if (kind === 'route') uv.push(((si % 4) * 512 + 424 + bu.getX(k) * 80) / 2048,
              1 - (1536 + Math.floor(si / 4) * 64 + 2 +
                (.01 + (1 - bu.getY(k)) * .98) * 48) / 2560); // مربع الخط/السهم
            else if (kind === 'name') uv.push(((si % 4) * 512 + 18 + bu.getX(k) * 374) / 2048,
              1 - (1536 + Math.floor(si / 4) * 64 +
                (1 - bu.getY(k)) * 52) / 2560); // dq: اسم 374x52px (شريط الوجهة القديم12px خارج القص، يبقى على لوحة المظلة)
            else { const dk2 = st.route === 'main' ? (st.side > 0 ? 0 : 1)
                : st.route === 'cross' ? (st.side > 0 ? 2 : 3) : 4;
              uv.push(((dk2 % 2) * 760 + bu.getX(k) * 760) / 2048,
                1 - (2350 + Math.floor(dk2 / 2) * 66 +
                  (1 - bu.getY(k)) * 66) / 2560); } // dq: وجهة 760x66px خط48
            col.push(1, 1, 1);
          } else { uv.push(.88, .49); col.push(.1, .25, .55); }
        }
        for (let k = 0; k < bi.count; k++) {
          if (Math.floor(k / 6) !== 4) continue;
          idxKeep.push(bi.getX(k) + vBase);
        }
        vBase += bp.count; busPoleSignFaces++;
      }
    }
    // وجوه قراءة لافتات أسماء الشوارع (bm+bo+br): 4 وجوه/عمود
    // × 100 عمود (لوحتان متعامدتان × وجهين، كل وجه من خليته
    // 512x96 في شريط y2048) في signsMesh نفسه: +0 draw
    // calls و+8 مثلثات/تقاطع. اللوحة الرأسية وجها E/W على
    // x=العمود±.035 والأفقية S/N على z=العمود±.035، ملاصقة
    // لظهرَي اللوحتين trim الأزرقين تحت.
    for (const sg of planStreetNameSigns()) {
      for (const pl of sg.plates) for (const face of pl.faces) {
        const q = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0), ryOf[face]);
        const fx = sg.x + pl.dx + (pl.axis === 'v' ? (face === 'E' ? .035 : -.035) : 0);
        const fz = sg.z + pl.dz + (pl.axis === 'h' ? (face === 'S' ? .035 : -.035) : 0);
        mtx.compose(new THREE.Vector3(fx, sg.plateY, fz), q,
          new THREE.Vector3(sg.plateW, sg.plateH, .02));
        const u0 = (pl.nameIdx % 4) / 4;
        const vTop = 1 - (2048 + Math.floor(pl.nameIdx / 4) * 96) / 2560;
        for (let k = 0; k < bp.count; k++) {
          v3.fromBufferAttribute(bp, k).applyMatrix4(mtx);
          pos.push(v3.x, v3.y, v3.z);
          const n = new THREE.Vector3(bn.getX(k), bn.getY(k), bn.getZ(k))
            .applyQuaternion(q);
          nor.push(n.x, n.y, n.z);
          night.push(bn.getZ(k) > .5 ? 1 : 0);
          if (bn.getZ(k) > .5) {
            uv.push(u0 + (.005 + bu.getX(k) * .99) / 4,
              vTop - (.01 + (1 - bu.getY(k)) * .98) * 96 / 2560);
            col.push(1, 1, 1);
          } else { uv.push(u0 + .002, vTop - .002); col.push(.1, .2, .45); }
        }
        for (let k = 0; k < bi.count; k++) {
          if (Math.floor(k / 6) !== 4) continue;
          idxKeep.push(bi.getX(k) + vBase);
        }
        vBase += bp.count; streetNameFaces++;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aNight', new THREE.Float32BufferAttribute(night, 1));
    geo.setIndex([...idxKeep, ...idxDrop]);
    signLowDropTris = idxDrop.length / 3;
    const signMat = std({ map: signAtlas, roughness: .55, vertexColors: true,
      emissive: 0xffffff, emissiveMap: signAtlas, emissiveIntensity: .18 });
    // توهج اليافطة ليلًا يتبع لونها نفسه (إضاءة ولمحة الهاش): عامل فعلي
    // ~.83..1.30 بدل درجة موحدة، والجوانب المخفوتة (.55) تخفت أكثر.
    signMat.onBeforeCompile = sh => {
      if (!sh.fragmentShader.includes('#include <emissivemap_fragment>') ||
          !sh.vertexShader.includes('#include <begin_vertex>'))
        console.warn('shop sign: shader chunk missing, night tint skipped');
      sh.vertexShader = 'attribute float aNight; varying float vNight;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvNight = aNight;');
      sh.fragmentShader = 'varying float vNight;\n' + sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor * vColor * 1.3 * vNight;');
    };
    signMat.customProgramCacheKey = () => 'shop-sign-emissive-vcolor-anight';
    base.dispose?.();
    const signsMesh = add(new THREE.Mesh(geo, signMat), allSigns.length * 10 - plan.signs.length * 8 - 16 + 4 + bladeCount * 24 + 60 + 400 + 120); // +60 محطات bf +400 وجوه أسماء شوارع bm+bo (200 وجه×2) +120 وجها يافطة عمود dk (60 وجه×2)
    lowDropRanges.push({ mesh: signsMesh, keep: idxKeep.length });
    signsMesh.castShadow = true; signsMesh.receiveShadow = true;
    signsMesh.matrixAutoUpdate = false;
    group.userData.signMat = signMat;
  }


  yield (prog = 0.90); // يفط خلصت
  // فتحات حقيقية على الواجهات الأربع (جولة 0015): إطار/تجويف غائر 0.14م
  // (detail، يختفي في Low) + زجاج/شيش/مضاء في الأساسي حتى تبقى الواجهة
  // مقروءة في Low بلا رسم أطلس. المضاء وكرات اللمبات ملحومان في
  // خلايا الفتحات نفسها (شريحة أداء+مدينة): كانا Mesh مدينة كاملة
  // واحدًا (3562 مثلثًا) يُرسَم كل فريم مهما كان اتجاه الكاميرا،
  // دلوقتي يُحجبان بالـfrustum ومسافة Low مع خليتهما و-1 draw
  // call، بنفس المواضع والألوان. التوهج بخامة الفتحات نفسها:
  // emissive أبيض × vColor يقنّعه aNight (1 للمضاء/الكرة و0
  // لزجاج/شيش/إطار) والمضيف يرفع openingMat بنفس صيغة
  // lampGlowMat (glowMax*dusk) فشدة الليل حرفيًا كما كانت.
  // كرات الكورنيش (z=-190.5، خلية cz=-1 بلا فتحات) تُلحق بأقرب
  // خلية فتحات (cz=0): كرة إحاطة الخلية تشملها فلا حجب خاطئ،
  // وإخفاؤها في Low من أقصى الجنوب (>185م لخليتها) في ضباب
  // كامل أصلًا. فوق الدور 7 بلا تجويف (LOD).
  {
    const glassQ = [], revealQ = [];
    let litCount = 0;
    const FRAME_C = { corniche: 0x5d4632, market: 0x6b4a2f, popular: 0x74563a,
      upscale: 0x3a3f44, residential: 0x5d4632 };
    const SHUT_C = { corniche: [0x2e7d8c, 0x24507a], market: [0x4a7a5a, 0x7a4a2e],
      popular: [0x4a7a72, 0x5a7a9a, 0xb98a3a], upscale: [0x1f4a3a, 0x333a40],
      residential: [0x3f6b4f, 0x6b4a2f] };
    const sillC = rgb(0xd8cfbc), glassC = rgb(0x22384a), curtainC = rgb(0x8a7a5e);
    let oi = 0;
    for (const o of plan.openings) {
      if (oi && oi % 2000 === 0) yield (prog = 0.90 + 0.05 * oi / plan.openings.length);
      oi++;
      const b = plan.buildings[o.building], dir = FACE_DIR[o.face], tan = [dir[1], -dir[0]];
      const front = (o.face === 'S' || o.face === 'N') ? b.d / 2 : b.w / 2;
      const P = (u, y, n) => [b.x + dir[0] * (front + n) + tan[0] * u, y,
        b.z + dir[1] * (front + n) + tan[1] * u];
      const rect = (arr, w, h, n, color) => arr.push([
        P(o.u - w / 2, o.y - h / 2, n), P(o.u + w / 2, o.y - h / 2, n),
        P(o.u + w / 2, o.y + h / 2, n), P(o.u - w / 2, o.y + h / 2, n),
        color, [dir[0], 0, dir[1]]]);
      const frameC = rgb(FRAME_C[b.district] || 0x5d4632);
      const stripDoor = o.kind === 'door' && o.faceKind === 'front' &&
        o.floor >= 1 && o.floor <= 4 &&
        Math.abs(b.x) <= 41 && Math.abs(b.z) <= 101; // 22:45 شريط باب البلكونة
      if (o.faceKind === 'front' || o.faceKind === 'side') {
        // إطار الفتحة: أدوار الشارع (أرضي..ثاني) في الأساسي ظاهر
        // في Low، وما فوقها في detail مع التجويف (شريحة أداء):
        // شريط إطار .12م فوق 10م أصغر من أن يُقرأ من الشارع على
        // Low، و medium/high يريانه كاملًا كما كان. يوفر ~11.5k
        // مثلث من إطار Low الكلي، والزجاج/الشيش نفسه لا يتغير.
        // جولة 14:30 (حكم توحة seq958: شبابيك بلا إطار/عمق في
        // Low): إطار الشبابيك الأمامية أدوار 2-4 يرجع للأساسي
        // فيُقرأ من الشارع على الموبايل، مموّلًا بحذف وجوه
        // مدفونة (hiddenFaceTrisSaved) فلا رفع لسقف chunkTris
        // ولا draw calls جديدة. أبواب البلكونة تفضل detail
        // (عتبتها تخترق بلاطتها أصلًا) والجانبية كما هي.
        // جولة 14:45: الإطار يمتد لشبابيك أمامية دورَي 5-6
        // وجانبية دور 2 (واجهة الشارع الرئيسي، تُرى مائلة
        // باستمرار) في Low، مموّلًا بحذف سطحَي قائمَي المدخل
        // المدفونين + هامش حذف وجوه سماح، بلا رفع سقف ولا
        // draw calls. العتبة لم تُمَدّ عمدًا: وجهها العلوي
        // أحادي يُقصّ من كاميرا الشارع تحتها فلا تُرى أصلًا
        // (مراجعة 08/10)؛ نقلها كان سيُحسب عمقًا وهميًا.
        // جولة 16:30 (نقد توحة seq1043/1008): إطار جانبي دور 5
        // كاملًا في Low (+327 إطارًا/654 مثلثًا نقل لا نسخ)،
        // مموّلًا في عدّ chunk بحذف أسطح أعمدة الركن والتاج
        // (-786، كانت lowDrop فصافي Low المرسوم +654 بصراحة).
        // أبواب البلكونة تفضل detail، وخط القطع ينتقل لدور 6.
        // جولة 16:15 (نقد توحة seq1043): إطار جانبي دور 4 كاملًا
        // في Low (+375 إطارًا/750 مثلثًا نقل لا نسخ)، مموّلًا
        // بحذف بطون مدفونة (كتل سطح 99 + بضاعة عرض 108 =
        // -414 مرسومة فعلًا في Low) وقوائم مظلة جوانب فقط
        // (-152)، فصافي Low المرسوم +184 وبسقف chunkTris
        // بعدّ stub: -304 قوائم +750 إطارات. أبواب البلكونة
        // تفضل detail كما هي.
        // جولة 16:00 (نقد توحة seq1008 شبابيك طرفية بلا إطار):
        // إطار شبابيك الوجه الجانبي يمتد لدور 3 كاملًا في Low
        // (+393 إطارًا/786 مثلثًا، نقل detail لا نسخ فصفر
        // z-fighting وصفر draw calls)، مموّلًا بحذف وجوه مدفونة
        // مثبتة بالقياس (ضلفة مدخل faceOnly + سطحا عتبي المدخل
        // والمحل noTop = -1188) فصافي chunkTris ينقص ولا رفع
        // لسقف 68k. أبواب البلكونة تفضل detail كما هي.
        // 22:45 (توحة seq1345): إطار باب بلكونة الشريط الأمامي
        // أدوار2-4 (174) يرجع للأساسي فيظهر في Low كإطار دور1،
        // نقل لا نسخ فصفر z-fighting وصفر draws، والمقبض تحت.
        // الكلفة +348 إطارًا +376 مقبضًا = +724 chunk/Low،
        // مموّلة بوجوه مواقف مدفونة -720 تحت فلا رفع لسقف
        // 121000 (الهامش 86->82). أبواب بره الشريط/جانبية/
        // دور5+ تفضل detail عيبًا معلنًا، والقائم .07 يفضل detail.
        if (o.floor < 2 || stripDoor || (o.kind !== 'door' &&
            ((o.faceKind === 'front' && o.floor <= 6) ||
             (o.faceKind === 'side' && o.floor <= 5)))) {
          rect(glassQ, o.w + .24, o.h + .24, .012, frameC); openingFrameLow++;
          if (stripDoor && o.floor >= 2) balconyDoorFrameMovedLow++; }
        else { rect(revealQ, o.w + .24, o.h + .24, .012, frameC); openingFrameDetail++; }
      }
      const pick = hash01(o.building * 7919 + o.floor * 31 + Math.round((o.u + 20) * 10));
      // LOD Low: زجاج/شيش الواجهات الداخلية (ظهر/جار) فوق الدور
      // الثاني يروح detail مع التجويف: من الشارع محجوب بالمبنى
      // الجار أصلًا، وmedium/high يريانه كاملًا. المضاء يفضل في
      // الأساسي حتى لا ينطفئ نمط الليل من الحارات البينية.
      const innerHigh = (o.faceKind === 'back' || o.faceKind === 'party') &&
        (!(o.lit && !o.shutter) || o.floor >= 4); // ظهر/جار detail في Low (حارة بينية لا شارع)؛ مضاء الأدوار القريبة يفضل لنمط الليل، ومضاء الرابع فأعلى يموّل شجر الشوارع
      if (innerHigh) openingInnerDetail++;
      const glassArr = innerHigh ? revealQ : glassQ;
      // 17:30 أطلس زجاج صفري المثلثات (نقد توحة seq1122:
      // شبابيك مستطيلات غامقة بلا زجاج/تقسيم): خلية نمط
      // لكل زجاج/باب بلكونة/شيش/ستارة على openingMat
      // القائمة، و3 تنويعات زجاج + عكس أفقي بالهاش لكسر
      // تكرار اللمعة، وتنويع tint خفيف. الإطار الهندسي
      // والعتبة كما هما؛ النمط لا يدّعي عمقًا من المائل.
      const cellUv = (col, row, flip) => { const u0 = col / 4 + .004,
        u1 = (col + 1) / 4 - .004, v1 = 1 - row / 2 - .004,
        v0 = 1 - (row + 1) / 2 + .004;
        return flip ? [u1, v0, u0, v1] : [u0, v0, u1, v1]; };
      const glassUv = o.kind === 'door' ? cellUv(0, 1, pick < .5)
        : cellUv(1 + Math.floor(pick * 3) % 3, 0, pick < .5);
      if (o.lit && !o.shutter) { rect(glassQ, o.w, o.h, .025, rgb(0xfff2cc));
        glassQ[glassQ.length - 1].push(1); // aNight=1
        glassQ[glassQ.length - 1].uv = glassUv; glassPatternQuads++; litCount++; }
      else if (o.shutter) { const sc = SHUT_C[b.district] || SHUT_C.residential;
        rect(glassArr, o.w, o.h, .025, rgb(sc[Math.floor(pick * sc.length) % sc.length]));
        glassArr[glassArr.length - 1].uv = cellUv(1, 1, false); glassPatternQuads++; }
      else { const tint = [0x22384a, 0x2a4258, 0x1e3040][Math.floor(pick * 3) % 3];
        rect(glassArr, o.w, o.h, .025, pick < .2 ? curtainC : rgb(tint));
        glassArr[glassArr.length - 1].uv = pick < .2
          ? cellUv(2, 1, pick < .1) : glassUv; glassPatternQuads++; }
      // 22:45 مقبض باب البلكونة الهندسي لشريط أدوار1-4 (188
      // quad): .10x.38م برونزي ثابت 0xbf8f00 بلون رأس مستقل
      // لا يُضرب في تنت اللوح الغامق (المقبض المرسوم في
      // الأطلس كان يذوب فيه)، عند n=.05 أمام اللوح .025،
      // وجهته ومركزه (±.153، o.y-.18) على مقبض الأطلس نفسه
      // فيغطيه ولا يظهر مقبضان. بلا uv (بكسل محايد) وaNight=0
      // فلا توهج ليلي. من الشارع الواطي أغلبه خلف صدر/سور
      // البلكونة (فحص 06/11) فمكسبه قريب/مائل، والإطار فوق
      // هو مكسب الشارع؛ لا ادعاء قراءة شارع للمقبض وحده.
      if (stripDoor) {
        // 23:15 (توحة seq1374): المقبض كان شريطًا أصفر عائمًا
        // 0xbf8f00 لا يقرأ برونزيًا. نفس الـquad بلا مثلث
        // جديد: أضيق .08×.34 وبرونزي غامق 0x8f6220 فيقرأ
        // لوحة مقبض معدنية على اللوح لا شريطًا مضيئًا،
        // ومركزه ثابت على مقبض الأطلس فيغطيه. ذراع أفقي
        // حقيقي يحتاج quad إضافيًا ويبقى مفتوحًا معلنًا.
        const hu = o.u + (pick < .5 ? -1 : 1) * .153, hy = o.y - .18;
        glassQ.push([P(hu - .04, hy - .17, .05), P(hu + .04, hy - .17, .05),
          P(hu + .04, hy + .17, .05), P(hu - .04, hy + .17, .05),
          rgb(0x8f6220), [dir[0], 0, dir[1]]]);
        balconyDoorHandlesLow++;
      }
      if (o.floor < 8 && o.faceKind !== 'party') { // تجويف غائر 0.30م: جوانب + عتبة (جانب الجار بلا تجويف: لا يُرى)
        const ow = o.w + .24, oh = o.h + .24, dark = frameC.map(v => v * .72);
        // عتبة الواجهة الأمامية دورَي الشارع في الأساسي فتظهر في
        // Low (أقوى إشارة عمق عند مستوى العين) بدل detail؛ نقل
        // لا نسخ فلا z-fighting في medium/high.
        // 17:30 تمويل مدفون: عتبة باب بلكونة أمامي دور1 تحت
        // بلاطة بلكونتها نفسها لا تُرى أبدًا، وعتبة شباك
        // أمامي دور4 وجهها العلوي يُقصّ من كاميرا الشارع
        // تحتها (شريط رعي شبه معدوم عند أبعد كاميرا)؛ نقل
        // الاثنتين detail يموّل المدخل في chunk وLow معًا
        // وmedium/high مطابق حرفيًا. عتبات شبابيك 1-3 تبقى.
        // 18:30 تمويل السور المفتوح: عتبة شباك أمامي دور3
        // (262 quad) تنتقل detail كأختها دور4 (17:30): وجهها
        // العلوي شريط رعي شبه معدوم من كاميرا شارع تحتها
        // (معدوم عند عين 1.7م عبر الشارع، ~3px عند كاميرا
        // 6.5م) وmedium/high مطابق حرفيًا؛ عتبتا دور1-2
        // الأقرب للعين تبقيان في Low. -524 chunk/Low.
        // 19:45 تمويل محجوب هندسيًا: عتبة شباك دور>=2
        // وجه علوي واحد (normal لأعلى) حافته الخارجية عند
        // floor*3.1+.83 أي 7.03م فأعلى، فوق مغلّف كاميرا
        // المضيف الموثق <=6.5م، فيُقصّ بالظهر من أي كاميرا
        // شارع/مطاردة ولا يُرى أبدًا (كأسطح كرانيش دور>=2
        // وقوس البوابات قبلًا). حذفها: أمامي دور2 وحده في
        // Low ‏262 quad = -524 مثلث chunk/Low، وباقي
        // دور>=2 في detail فينقص الإجمالي وحده. عتبتا
        // أرضي/دور1 الأقرب للعين تبقيان، وعتبة باب
        // البلكونة تبقى كما هي. الثمن المعلن: لو ظهرت
        // كاميرا فوق 7م يومًا فلن تكون هناك عتبات دور>=2.
        if (o.kind === 'door' || o.floor < 2) {
          const sillArr = (o.faceKind === 'front' && o.kind !== 'door' && o.floor === 1) ? glassQ : revealQ;
          if (sillArr === glassQ) lowSillQuads++;
          sillArr.push([P(o.u - ow/2, o.y - oh/2, o.depth), P(o.u + ow/2, o.y - oh/2, o.depth),
            P(o.u + o.w/2, o.y - o.h/2, .02), P(o.u - o.w/2, o.y - o.h/2, .02), sillC, [0,1,0]]);
        }
        revealQ.push([P(o.u - ow/2, o.y - oh/2, o.depth), P(o.u - ow/2, o.y + oh/2, o.depth),
          P(o.u - o.w/2, o.y + o.h/2, .02), P(o.u - o.w/2, o.y - o.h/2, .02), frameC,
          [tan[0], 0, tan[1]]]);
        revealQ.push([P(o.u + ow/2, o.y - oh/2, o.depth), P(o.u + ow/2, o.y + oh/2, o.depth),
          P(o.u + o.w/2, o.y + o.h/2, .02), P(o.u + o.w/2, o.y - o.h/2, .02), frameC,
          [-tan[0], 0, -tan[1]]]);
        if (o.kind === 'door') rect(revealQ, .07, o.h, .04, dark); // قائم باب البلكونة
      }
    }
    // الفتحات أثقل bucket في Low: تقسيم quads على خلايا 120م
    // بمركز كل quad، فالـfrustum يحجب واجهات خلف الكاميرا وإخفاء
    // مسافة Low يطفي الصف البعيد. نفس الـquads حرفيًا، صفر تغيير
    // بصري داخل الحد. soup اختياري (كرات لمبات أوكتا) يُلحم في
    // هندسة خلية كل كرة بنفس سمات position/normal/color/aNight.
    const quadChunks = function* (quads, mat, kind, parent, limit = 190, // r205
        soupByCell = null) {
      const byCell = new Map();
      for (const q of quads) {
        const [cx, cz] = cellOf((q[0][0] + q[2][0]) / 2, (q[0][2] + q[2][2]) / 2);
        const key = cx + ',' + cz;
        if (!byCell.has(key)) byCell.set(key, [cx, cz, []]);
        byCell.get(key)[2].push(q);
      }
      // خلية soup بلا quads (لا يحدث في شبكة 3x3 الحالية) تأخذ
      // chunk خاصًا بدل ضياع كراتها صامتًا.
      if (soupByCell) for (const key of soupByCell.keys()) {
        if (byCell.has(key)) continue;
        const [cx, cz] = key.split(',').map(Number);
        byCell.set(key, [cx, cz, []]);
      }
      for (const [cx, cz, qs] of byCell.values()) {
        let geo = yield* quadGeoSteps(qs);
        let tris = qs.length * 2;
        const soup = soupByCell?.get(cx + ',' + cz);
        if (soup) {
          const merged = new THREE.BufferGeometry();
          for (const name of ['position', 'normal', 'color', 'aNight', 'uv']) {
            const at = geo.attributes[name];
            merged.setAttribute(name, new THREE.Float32BufferAttribute(
              [...Array.from(at.array), ...soup[name]], at.itemSize));
          }
          const off = geo.attributes.position.count, idx = [];
          for (let i = 0; i < geo.index.count; i++) idx.push(geo.index.getX(i));
          for (const i of soup.index) idx.push(i + off);
          merged.setIndex(idx);
          geo.dispose?.(); geo = merged; tris += soup.index.length / 3;
        }
        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
        mesh.geometry?.computeBoundingSphere?.();
        parent.add(mesh); drawCalls++; triangles += tris;
        registerChunk(mesh, cx, cz, kind, tris, limit, parent === detail);
      }
    };
    // كرات لمبات الأعمدة أوكتا (8 مثلثات/كرة، قطر .48م) soup لكل
    // خلية فتحات مقصوصة لشبكة 3x3، لونها الكريمي القديم
    // 0xfff8e1 وaNight=1 فتتوهج كالمضاء تمامًا.
    const globeSoup = new Map();
    {
      const v = [[0,.3,0],[.26,-.18,.15],[-.26,-.18,.15],[0,-.18,-.3]];
      const faces = [2,1,0, 1,3,0, 3,2,0, 2,3,1]; // رباعي بدل أوكتا، وجوهه لبرّه (فحص وكيل 11)
      const cream = rgb(0xfff8e1);
      for (const [gx, gy, gz] of lampGlobePos) {
        const [ccx, ccz] = cellOf(gx, gz);
        const key = Math.min(2, Math.max(0, ccx)) + ',' +
          Math.min(2, Math.max(0, ccz));
        if (!globeSoup.has(key)) globeSoup.set(key,
          { position: [], normal: [], color: [], aNight: [], uv: [], index: [] });
        const soup = globeSoup.get(key), off = soup.position.length / 3;
        for (const [vx, vy, vz] of v) {
          soup.position.push(gx + vx, gy + vy, gz + vz);
          const l = Math.hypot(vx, vy, vz) || 1;
          soup.normal.push(vx / l, vy / l, vz / l);
          soup.color.push(cream[0], cream[1], cream[2]);
          soup.aNight.push(1); soup.uv.push(.125, .75); // بكسل محايد
        }
        for (const i of faces) soup.index.push(i + off);
      }
    }
    openingGlowTris = litCount * 2 + lampGlobePos.length * 4 + shopLanterns * 6 + shopBladeGlowTris; // +فوانيس (13:45) +يفط لون عمودية (15:45)
    // أطلس نمط الزجاج 256x256 (4x2 خلايا 64x128): محايد
    // أبيض، 3 زجاج بتقسيم ولمعة مائلة، باب بلكونة بإطار
    // وقائم ومقبض مرسوم، شيش بشرائح، ستارة بطيّات. النمط
    // قيمة رمادية تُضرب في لون الرأس القائم؛ بلا canvas
    // يبقى map=null والشكل الحالي هو الاحتياط.
    // db (نقد توحة seq1686): قوائم كابينة عريضة 5px وزجاج
    // أفتح في الأطلس القائم فتتفصل الشبابيك عن القوائم،
    // ولوحة أرقام غائرة (تحت) — صفر مثلثات/draws جديدة،
    // chunkTris ثابت 120976/121000 بهامش 24 بلا رفع السقف.
    const parkedCabPillarPx = 5, parkedCabEndPillarPx = 7;
    const parkedPlateRecessPx = 36; // عرض إطار الغائر الداكن
    const windowAtlas = canvasTex(THREE, 256, 256, g => {
      const cell = (col, row, draw) => { g.save();
        g.translate(col * 64, row * 128); g.beginPath();
        g.rect(0, 0, 64, 128); g.clip(); draw(); g.restore(); };
      const sheen = (x0, x1) => { g.fillStyle = 'rgba(255,255,255,.55)';
        g.beginPath(); g.moveTo(x0, 128); g.lineTo(x0 + 26, 0);
        g.lineTo(x1, 0); g.lineTo(x1 - 26, 128); g.closePath(); g.fill(); };
      const frame = (w, c) => { g.strokeStyle = c; g.lineWidth = w;
        g.strokeRect(w / 2, w / 2, 64 - w, 128 - w); };
      cell(0, 0, () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 128);
        // cs (نقد توحة seq1594: لوحة بيضا بلا أرقام، بلا فوانيس
        // خلفية، بلا خط باب سفلي، كابينة مستطيل أسود، حدود لوحة
        // تثبيت المراية غير مميزة): خلية (0,0) كانت بيضاء غير
        // مستخدمة إلا بكسل محايد عند (32,64) يبقى أبيض بهامش،
        // فبقت شرائط العربية المركونة: لوحتا مقدمة/مؤخرة 60x18px
        // بأرقام وفوانيس، خط عتبة، عجلة بجنط، وزجاج كابينة بقائم.
        // ct (نقد توحة seq1602: لوحة سودا تاكل المؤخرة،
        // إكصدام مش مميز، بلا «مصر» ونفس 1234، جنط سادة):
        // محيط فاتح متدرج #c3c9cf->#98a0a8 بدل الفحمي فتُقرأ
        // فوانيس+لوحة على جسم فاتح لا كتلة سودا، إكصدام رمادي
        // #6e757d بحافة علوية مضيئة #eef2f5 وظل سفلي، ولوحة
        // منفصلة (تحت) بـ4 تنويعات أرقام وكلمة «مصر».
        // cw (seq1628): المحيط شبه أبيض في الأطلس والصبغة
        // الأقوى تلوّنه بلون الجسم، والنصف العلوي من كل
        // شريط بقى شريط فوانيس داكن غير مصبوغ (quad منفصل
        // بلون رأس أبيض تحت) فالكشاف أبيض صافي والإشارة
        // برتقالية صافية على أي لون جسم. التدرج كامل
        // الارتفاع ثم الشريط الداكن يغطي نصفه العلوي فلا
        // خط فاتح عند الفصل. إكصدام 5px (.12م) بدل 3.
        const surround = (y) => { const gr = g.createLinearGradient(0, y, 0, y + 18);
          gr.addColorStop(0, '#fbfcfd'); gr.addColorStop(.55, '#eef1f4');
          gr.addColorStop(1, '#d9dee3'); g.fillStyle = gr; g.fillRect(2, y, 60, 18);
          g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(2, y, 60, 1); };
        const bumper = (y) => { g.fillStyle = '#3c434b'; g.fillRect(2, y, 60, 5); // cw: إكصدام أسمك
          g.fillStyle = '#eef2f5'; g.fillRect(2, y, 60, 1); // حافة مضيئة
          g.fillStyle = '#14171b'; g.fillRect(2, y + 4, 60, 1); };
        // db: إطار غائر داكن أعرض من اللوحة (.62م) فيُقرأ
        // حولها من قدام، بظل علوي وحافة سفلية مضيئة
        const recess = (y) => { g.fillStyle = '#23272c';
          g.fillRect(14, y, parkedPlateRecessPx, 4);
          g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(14, y, parkedPlateRecessPx, 1);
          g.fillStyle = 'rgba(255,255,255,.35)';
          g.fillRect(14, y + 3, parkedPlateRecessPx, 1); };
        // مؤخرة y3-21: شريط فوانيس داكن y3-12 فوق محيط مصبوغ
        surround(3);
        g.fillStyle = '#191c20'; g.fillRect(2, 3, 60, 9); // شريط بين الفوانيس
        g.fillStyle = '#6b737c'; g.fillRect(18, 7, 28, 1); // خط كروم يصل الفانوسين
        for (const x of [4, 48]) { g.fillStyle = '#3a0d10'; g.fillRect(x, 4, 12, 8);
          g.fillStyle = '#f01822'; g.fillRect(x + 1, 5, 10, 5);
          g.fillStyle = '#ff2a30'; g.fillRect(x + 2, 6, 8, 3); // قلب أحمر صافي
          g.fillStyle = '#f2f4f5'; g.fillRect(x + 8, 5, 3, 3); // عاكس/رجوع
          g.fillStyle = '#ff8f00'; g.fillRect(x + 1, 10, 10, 2); } // cw: إشارة 2px بدل 1
        recess(12); bumper(16);
        // مقدمة y25-43: شريط كشافات/شبكة داكن y25-34 فوق محيط
        surround(25);
        g.fillStyle = '#1d2126'; g.fillRect(2, 25, 60, 9); // لوح شبكة داكن
        for (const x of [6, 46]) { g.fillStyle = '#7d868f'; g.fillRect(x, 26, 12, 8);
          g.fillStyle = '#fff6d8'; g.fillRect(x + 1, 27, 10, 6);
          g.fillStyle = '#ffffff'; g.fillRect(x + 3, 28, 6, 4); } // cw: قلب كشاف أبيض صافي
        g.fillStyle = '#ff8f00'; g.fillRect(2, 26, 4, 8); // cw: إشارة ركنية أسمك
        g.fillRect(58, 26, 4, 8);
        g.fillStyle = '#ffa726'; g.fillRect(3, 28, 2, 4); g.fillRect(59, 28, 2, 4);
        g.fillStyle = '#22262b'; g.fillRect(20, 27, 24, 6); // شبكة
        g.fillStyle = '#9aa3ab'; for (let x = 22; x < 44; x += 4) g.fillRect(x, 27, 2, 6);
        recess(34); bumper(38);
        // ct: 4 شرائط لوحات 30x10 في فراغ الخلية (x2-32,y54/65
        // وx2/33,y117) بشريط أزرق وكلمة «مصر» وأرقام مختلفة
        // df: نمرة مصرية حقيقية الشكل: شريط أزرق «مصر» + 3 أرقام
        // + فاصل + 3 حروف عربية منفصلة (كل حرف لوحده فلا يتشابك
        // خطيًا، والأول يمينًا كما تُقرأ النمرة) بدل أرقام فقط.
        // نفس شريط الأطلس 30x10 ونفس quad اللوحة: صفر مثلثات/draws.
        const plateVar = (x, y, letters, digits) => {
          g.fillStyle = '#f7f9fa'; g.fillRect(x, y, 30, 10);
          g.fillStyle = '#0d3f7d'; g.fillRect(x, y, 7, 10); // cv: شريط أغمق يتباين مع محيط الزرقا
          g.fillStyle = '#fff'; g.font = 'bold 5px sans-serif'; g.textAlign = 'center';
          g.fillText('مصر', x + 3.5, y + 7); g.fillStyle = '#101214';
          g.font = 'bold 7px monospace'; g.fillText(digits, x + 12.5, y + 8);
          g.fillRect(x + 18, y + 1, 1, 8); // فاصل الأرقام/الحروف
          g.font = 'bold 6px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif';
          letters.forEach((ch, i) => g.fillText(ch, x + 27 - i * 3.5, y + 7.5));
          g.strokeStyle = '#22262b'; g.lineWidth = 1; g.strokeRect(x + .5, y + .5, 29, 9); };
        plateVar(2, 54, ['ن', 'ص', 'ر'], '731');
        plateVar(2, 65, ['ق', 'ا', 'ه'], '208');
        plateVar(2, 117, ['س', 'ي', 'ف'], '964');
        plateVar(33, 117, ['ع', 'ي', 'ن'], '517');
        // خط عتبة باب y47-53: حافة علوية فاتحة فوق جسم داكن
        g.fillStyle = '#17191c'; g.fillRect(2, 47, 60, 6);
        g.fillStyle = '#8b939c'; g.fillRect(2, 47, 60, 2);
        g.fillStyle = '#050607'; g.fillRect(2, 52, 60, 1);
        // عجلة بجنط x36-60,y46-70 (بعيد عن البكسل المحايد 32,64)
        g.fillStyle = '#0c0d0f'; g.beginPath(); g.arc(48, 58, 12, 0, 7); g.fill();
        g.fillStyle = '#2a2d31'; g.beginPath(); g.arc(48, 58, 9.5, 0, 7); g.fill();
        g.fillStyle = '#ccd2d9'; g.beginPath(); g.arc(48, 58, 6.5, 0, 7); g.fill();
        // ct: مسامير جنط داكنة كبيرة بحافة فاتحة + فتحات بينها
        for (let k = 0; k < 5; k++) { const t = k * 1.257 + .63;
          g.fillStyle = '#3c4249'; g.beginPath();
          g.arc(48 + 4.6 * Math.cos(t), 58 + 4.6 * Math.sin(t), 1.5, 0, 7); g.fill(); }
        for (let k = 0; k < 5; k++) { const t = k * 1.257;
          g.fillStyle = '#e8edf1'; g.beginPath();
          g.arc(48 + 3.9 * Math.cos(t), 58 + 3.9 * Math.sin(t), 1.9, 0, 7); g.fill();
          g.fillStyle = '#101214'; g.beginPath();
          g.arc(48 + 3.9 * Math.cos(t), 58 + 3.9 * Math.sin(t), 1.55, 0, 7); g.fill(); }
        g.fillStyle = '#22262b'; g.beginPath(); g.arc(48, 58, 2.1, 0, 7); g.fill();
        g.strokeStyle = '#e8edf1'; g.lineWidth = 1; g.beginPath(); g.arc(48, 58, 2.1, 0, 7); g.stroke();
        // زجاج كابينة جانبي y76-94 بقائم وسط، وأمامي/خلفي y98-116
        // db: زجاج أفتح بكتير وقوائم سودا عريضة فالشبابيك
        // تتفصل عن القوائم بدل صندوق غامق واحد: جانبي
        // قائما طرف A/C ‏5px وقائم B وسط 5px = شباكان،
        // وطرفي (زجاج أمامي/خلفي) قائما A ‏7px على الحواف
        const cabGlass = (y, pillar) => { const gr2 = g.createLinearGradient(0, y, 0, y + 18);
          gr2.addColorStop(0, '#7fa3b8'); gr2.addColorStop(.5, '#4a6a80');
          gr2.addColorStop(1, '#31485c'); g.fillStyle = gr2; g.fillRect(2, y, 60, 18);
          g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath();
          g.moveTo(10, y + 18); g.lineTo(26, y); g.lineTo(36, y);
          g.lineTo(20, y + 18); g.closePath(); g.fill(); // لمعة
          g.fillStyle = '#0d0f11'; g.fillRect(2, y, 60, 3); g.fillRect(2, y + 15, 60, 3);
          // dg: رسم A العمودي (يمين الخلية=a الأمامي) اتشال من
          // الزجاج الجانبي فلا يظهر قائم مزدوج تحت قائم A
          // الهندسي المائل (تحت)؛ C يسار وB وسط باقيان تحت
          // قائميهما الهندسيين المنطبقين. زجاج الطرفين (else)
          // بقائميه 7px كما هو: A من قدام لسه مرسوم.
          if (pillar) { g.fillRect(2, y, parkedCabPillarPx, 18);
            g.fillRect(30, y, parkedCabPillarPx, 18); } // C/B
          else { g.fillRect(2, y, parkedCabEndPillarPx, 18);
            g.fillRect(62 - parkedCabEndPillarPx, y, parkedCabEndPillarPx, 18); }
          g.fillStyle = '#c8d2d9'; g.fillRect(2, y + 14, 60, 1); }; // حافة كروم سفلية
        cabGlass(76, true); cabGlass(98, false); });
      const glassCell = (col, flip, transomY) => cell(col, 0, () => {
        g.fillStyle = '#cfd8dc'; g.fillRect(0, 0, 64, 128);
        sheen(flip ? 34 : 4, flip ? 62 : 32);
        g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(0, 0, 64, 34);
        g.fillStyle = '#2e2e2e'; g.fillRect(29, 0, 6, 128);
        g.fillRect(0, transomY, 64, 6); frame(7, '#454545');
        const gr = g.createLinearGradient(0, 104, 0, 128);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.38)');
        g.fillStyle = gr; g.fillRect(0, 104, 64, 24); }); // ظل عتبة سفلي
      glassCell(1, false, 58); glassCell(2, true, 58); glassCell(3, false, 38);
      cell(0, 1, () => { g.fillStyle = '#c8d2d6'; g.fillRect(0, 0, 64, 128);
        sheen(6, 34); g.fillStyle = '#2e2e2e'; g.fillRect(29, 0, 6, 128);
        g.fillRect(0, 62, 64, 6); frame(9, '#3d3d3d');
        g.fillStyle = '#d4af37'; g.fillRect(38, 66, 5, 18); }); // مقبض باب
      cell(1, 1, () => { g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 64, 128);
        g.fillStyle = '#8a8a8a';
        for (let y = 6; y < 128; y += 11) g.fillRect(0, y, 64, 3);
        g.fillStyle = '#555555'; g.fillRect(30, 0, 4, 128); frame(6, '#666666'); });
      cell(2, 1, () => { g.fillStyle = '#f2eee6'; g.fillRect(0, 0, 64, 128);
        for (let x = 0; x < 64; x += 10) { g.fillStyle = 'rgba(0,0,0,.20)';
          g.fillRect(x, 0, 4, 128); g.fillStyle = 'rgba(255,255,255,.5)';
          g.fillRect(x + 5, 0, 3, 128); } frame(6, '#777777'); });
      // cr (نقد توحة seq1578): خلية (3,1) كانت بيضاء غير
      // مستخدمة، بقت هيكل مراية العربية المركونة (أعلى
      // 58x80px: إطار هيكل داكن 8px≈2.2سم حول زجاج فاتح
      // بلمعة) وشريط قاعدة ذراعها (أسفل: لوحة تثبيت داكنة
      // بمسامير فاتحة عند طرف الكابينة ثم ذراع). ألوان
      // حقيقية تُضرب في لون رأس شبه أبيض، صفر مثلثات/draws.
      cell(3, 1, () => { g.fillStyle = '#101214'; g.fillRect(0, 0, 64, 128);
        g.fillStyle = '#2c3036'; g.fillRect(6, 5, 52, 74); // حافة هيكل مائلة فاتحة
        g.fillStyle = '#17191c'; g.fillRect(8, 7, 48, 70); // جسم الهيكل
        const mg = g.createLinearGradient(0, 10, 0, 74);
        mg.addColorStop(0, '#c3d5df'); mg.addColorStop(.55, '#93aebc');
        mg.addColorStop(1, '#6d8798');
        g.fillStyle = mg; g.fillRect(11, 10, 42, 64); // زجاج داخل إطار 2.2سم
        g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath();
        g.moveTo(16, 74); g.lineTo(34, 10); g.lineTo(46, 10);
        g.lineTo(28, 74); g.closePath(); g.fill(); // لمعة زجاج
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(11, 10, 42, 3);
        g.fillRect(11, 71, 42, 3); // ظل حافة الزجاج العلوية/السفلية
        g.fillStyle = '#26292e'; g.fillRect(0, 88, 64, 38); // ذراع
        g.fillStyle = '#141619'; g.fillRect(0, 88, 36, 38); // لوحة قاعدة التثبيت
        // cs: إطار فاتح حول لوحة التثبيت فحدودها تتميز عن
        // الدراع والكابينة، وطوق فاتح عند طرف الدراع قبل
        // المراية فوصلة الطرف تُرى (نقد توحة seq1594)
        g.strokeStyle = '#9aa3ab'; g.lineWidth = 3;
        g.strokeRect(1.5, 89.5, 33, 35);
        g.fillStyle = '#6b737c'; g.fillRect(56, 88, 5, 38); // طوق طرف الدراع
        g.fillStyle = '#454b52'; g.fillRect(34, 88, 2, 38); // حافة اللوحة
        g.fillRect(0, 88, 64, 2); // لمعة علوية للذراع/القاعدة
        g.fillStyle = '#0c0d0f'; g.fillRect(0, 124, 64, 2);
        for (const by of [97, 117]) { g.fillStyle = '#c8ccd0';
          g.beginPath(); g.arc(27, by, 3.5, 0, 7); g.fill();
          g.fillStyle = '#3a3f45'; g.beginPath();
          g.arc(27, by, 1.4, 0, 7); g.fill(); } }); // مسمارا القاعدة
    });
    const openingMat = std({ roughness: .35, metalness: .1, vertexColors: true,
      map: windowAtlas, emissiveMap: windowAtlas,
      emissive: 0xffffff, emissiveIntensity: 0 });
    openingMat.onBeforeCompile = sh => {
      if (!sh.fragmentShader.includes('#include <emissivemap_fragment>') ||
          !sh.vertexShader.includes('#include <begin_vertex>'))
        console.warn('opening glow: shader chunk missing, night tint skipped');
      sh.vertexShader = 'attribute float aNight; varying float vNight;\n' +
        sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n\tvNight = aNight;');
      sh.fragmentShader = 'varying float vNight;\n' + sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor * vNight;'); // كل quad بلونه: يافطة بلونها وفانوس بكلفنه (سماح 15:45)
    };
    openingMat.customProgramCacheKey = () => 'opening-glow-vcolor-anight';
    group.userData.openingMat = openingMat; // المضيف يرفعه مع lampGlowMat
    // حد إخفاء الفتحات 185م (أقصر من trim 210م): فتحة 1.2م عند
    // 185م في ضباب Low (~38%) أصغر من بكسلين، فإطفاء خليتها لا
    // يفرّغ واجهة مقروءة، والمباني/اليفط/trim تفضل لحد 210م.
    yield* quadChunks(glassQ, openingMat, 'opening', group, 170, globeSoup); // r205 LOW_LOD.cityOpeningHideM
    yield* quadChunks(revealQ,
      std({ roughness: .85, vertexColors: true }), 'reveal', detail);
  }

  yield (prog = 0.96); // فتحات خلصت
  // بنزينة على قطعتها المحجوزة: كانوبي/أعمدة/طلمبات/كشك/يافطة/برج سعر
  const gas = plan.gas;
  // كانوبي البنزينة يُدمج مع سقف برجولة الجسر الأحمر تحت (نفس اللون)
  // أعمدة الكانوبي صناديق trim فوق مع أعمدة النور
  // طلمبات البنزينة صناديق trim في خليتها (شريحة أداء: بلا bucket
  // مستقل دائم الظهور لطلمبتين).
  for (const p of gas.pumps) {
    // 20:15: سطح جسم الطلمبة (1.5م) داخل غطائها الأوسع
    // (1.2-1.5م) مدفون؛ الجسم جوانب quads، -2/طلمبة.
    pushSideQuads(p.x, .75, p.z, 1.1, 1.5, .6, 0xf5f5f5);
    pushTrim(M(p.x, 1.35, p.z, 1.16, .3, .66), new THREE.Color(0xc62828));
  }
  const kiosk = add(new THREE.Mesh(new THREE.BoxGeometry(gas.kiosk.w, 3.4, gas.kiosk.d),
    std({ map: canvasTex(THREE, 512, 256, (g, w, h) => {
      g.fillStyle = '#eceff1'; g.fillRect(0, 0, w, h); g.fillStyle = '#c62828'; g.fillRect(0, 0, w, 64);
      g.fillStyle = '#fff'; g.font = 'bold 44px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif'; g.textAlign = 'center';
      g.fillText('بنزينة النور ⛽', w / 2, 48);
      g.fillStyle = '#14202acc'; g.fillRect(30, 90, w - 60, 130);
    }, rnd), roughness: .6 })), 12);
  kiosk.position.set(gas.kiosk.x, 1.7, gas.kiosk.z); kiosk.castShadow = true;
  // إخفاء مسافة Low للكشك/برج السعر (شريحة أداء): يافطتاهما لا
  // تُقرآن بعد ~160م في ضباب Low، والكانوبي/الطلمبات يفضلان
  // ظاهرين في معالم/trim فلا تختفي البنزينة نفسها.
  registerChunk(kiosk, ...cellOf(gas.kiosk.x, gas.kiosk.z), 'gas-kiosk', 12, 130);
  const totem = add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.4, .5),
    std({ map: canvasTex(THREE, 256, 512, (g, w, h) => {
      g.fillStyle = '#c62828'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff';
      g.font = 'bold 64px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif'; g.textAlign = 'center'; g.fillText('بنزين', w / 2, 110);
      g.font = 'bold 88px "YaOsta Arabic",system-ui,"Noto Sans Arabic",Tahoma,sans-serif'; g.fillText('92', w / 2, 230); g.fillText('95', w / 2, 360);
    }, rnd), roughness: .5 })), 12);
  totem.position.set(50.5, 3.2, 50.5);
  registerChunk(totem, ...cellOf(50.5, 50.5), 'gas-totem', 12, 130);

  // ميادين: نصب الميدان الرئيسي + نافورة ميدان الحي + جنينة
  // أجسام الحجر الثابتة (قاعدة نصب/مسلة/حوض/عمود نافورة/لسان جسر)
  // تُدمج في Mesh واحد تحت بدل خمسة: -4 draw calls بنفس الهندسات.
  // كرة النصب وماء النافورة يُدمجان في معالم الحجر تحت (نفس
  // المواضع والمقاسات، ألوان رؤوس): -2 draw call. الثمن: الكرة
  // ذهبية مطفية بدل متوهجة، والماء معتم بدل شفاف جزئيًا.
  const benchMats = [];
  for (const [cx, cz] of [[-41, -41], [101, 101]]) for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    benchMats.push(M(cx + Math.cos(a) * 7.4, .45, cz + Math.sin(a) * 7.4, 2.2, .14, .6, -a));
  }
  for (const bm of benchMats) pushTrim(bm, new THREE.Color(0x6d4c41)); // مقاعد في trim

  // كوبري مشاة فوق الشارع الرئيسي عند z=-90 + جسر/لسان الكورنيش فوق البحر
  const bridgeMat = std({ color: 0x90a4ae, roughness: .55, metalness: .35 });
  // سطح الكوبري صندوق trim في خليته بدل Mesh مستقل (شريحة أداء).
  pushTrim(M(0, 5.6, -90, 27, .5, 3.4), new THREE.Color(0x90a4ae));
  // أعمدة الكوبري وأوتاد اللسان صناديق trim في خلاياها (شريحة
  // أداء: كان bucket أسطواني دائم الظهور لعشرة أعمدة، دلوقتي
  // تُحجب بالمسافة/frustum مع خليتها و-1 draw call؛ عمود مربع
  // كأعمدة النور، ومصدّمات bridge-column في الخطة كما هي).
  // 20:15: قمة عمود الكوبري (5.6م) داخل صندوق سطحه
  // (5.35-5.85م) مدفونة؛ العمود جوانب quads، -2/عمود.
  for (const px of [-11.5, 11.5])
    pushSideQuads(px, 2.8, -90, .84, 5.6, .84, 0x90a4ae);
  // 00:30 تمويل مدفون: سطح وتد اللسان y=1.1 داخل حجم
  // بلاطة اللسان الحجرية (y.75..1.45) وبصمته .67x.67
  // داخل بصمتها عند المواضع الثمانية؛ جوانب quads فقط
  // (8 بدل 10): -16 مثلث chunk/Low بصفر تغيير مرئي.
  for (const pz of [-206, -222, -238, -254]) for (const px of [-63, -57])
    pushSideQuads(px, 0, pz, .67, 2.2, .67, 0x90a4ae);
  const railMats = [], stepMats = [];
  for (let x = -13; x <= 13; x += 2) for (const dz of [-1.55, 1.55]) railMats.push(M(x, 6.35, -90 + dz, .09, 1.1, .09));
  for (const dz of [-1.55, 1.55]) railMats.push(M(0, 6.92, -90 + dz, 27, .1, .1));
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++)
    stepMats.push(M(side * (14.2 + i * .85), 5.25 - i * .62, -90, .9, .28, 3.2));
  for (const sm of stepMats) pushTrim(sm, new THREE.Color(0xd8cfbc)); // درجات كوبري في trim
  const pierRail = [];
  for (let z = -198; z >= -258; z -= 4) for (const dx of [-3.3, 3.3]) pierRail.push(M(-60 + dx, 2.0, z, .09, 1.1, .09));
  for (const dx of [-3.3, 3.3]) pierRail.push(M(-60 + dx, 2.56, -228, .1, .1, 64));
  inst(boxGeo, bridgeMat, [...railMats, ...pierRail], { parent: detail }); // درابزينان في bucket
  // جامع/خدمات/بوابات/قناة/كوبري الحي (جولة 12:45): صناديق trim
  // وquads فتحات ومعالم حجر قائمة فقط — صفر draw calls جديدة،
  // وكلها في الأساس فتظهر في Low على موبايل سيف لا في detail.
  {
    const T = (x, y, z, sx, sy, sz, hex, ry = 0, rz = 0) => {
      pushTrim(M(x, y, z, sx, sy, sz, ry, 0, rz), new THREE.Color(hex));
      landmarkTrimBoxes++;
    };
    const Q = (x, y, z, w, h, face, hex, n = .03) => {
      const dir = FACE_DIR[face], tan = [dir[1], -dir[0]];
      const P = (u, yy) => [x + dir[0] * n + tan[0] * u, yy,
        z + dir[1] * n + tan[1] * u];
      openingQuads.push([P(-w / 2, y - h / 2), P(w / 2, y - h / 2),
        P(w / 2, y + h / 2), P(-w / 2, y + h / 2), rgb(hex), [dir[0], 0, dir[1]]]);
      landmarkQuads++;
    };
    for (const svc of plan.services || []) {
      const dir = FACE_DIR[svc.face], tan = [dir[1], -dir[0]];
      const front = (svc.face === 'S' || svc.face === 'N') ? svc.d / 2 : svc.w / 2;
      const span = (svc.face === 'S' || svc.face === 'N') ? svc.w : svc.d;
      const at = (u, n) => [svc.x + dir[0] * n + tan[0] * u,
        svc.z + dir[1] * n + tan[1] * u];
      T(svc.x, svc.h / 2, svc.z, svc.w, svc.h, svc.d, svc.color); // جسم الخدمة
      T(svc.x, svc.h + .28, svc.z, svc.w + .9, .56, svc.d + .9, svc.roof); // بلاطة سطح بارزة
      for (const side of [-1, 1]) { // قائما يافطة فوق خط السطح
        const [px2, pz2] = at(side * 3.6, front + .18);
        T(px2, svc.h + .55, pz2, .16, 1.7, .16, 0x546e7a);
      }
      T(svc.x, svc.h - .55, svc.z, svc.w + .5, .5, svc.d + .5, svc.roof); // كورنيش
      const floors = Math.max(1, Math.round(svc.h / 3.1));
      for (let f = 0; f < floors; f++) for (const u of [-span / 3, 0, span / 3]) {
        if (f === 0 && u === 0) continue; // باب في المنتصف
        const [wx, wz] = at(u, front);
        Q(wx, f * 3.1 + 1.85, wz, 1.7, 1.9, svc.face, 0xd8cfbc); // إطار
        Q(wx, f * 3.1 + 1.85, wz, 1.4, 1.6, svc.face,
          svc.kind === 'mosque' ? 0xffe9a8 : 0x22384a, .06); // زجاج أمام الإطار لا في مستواه
      }
      const [dx, dz] = at(0, front);
      Q(dx, 1.35, dz, 2.2, 2.7, svc.face, 0x3e2f22); // باب
      const [sx, sz] = at(0, front + .55);
      T(sx, .18, sz, dir[1] ? 3.4 : 1.1, .36, dir[1] ? 1.1 : 3.4, 0x9a8f7a); // درجة
      if (svc.kind === 'mosque') {
        // قبة خضراء على رقبة + مئذنة بركن القطعة (حجر مدمج تحت)
        landmarkParts.push(
          { geo: new THREE.CylinderGeometry(4.5, 4.7, 1.1, 10, 1, true),
            x: svc.x, y: svc.h + 1.05, z: svc.z, color: rgb(0xf3ead8) },
          { geo: new THREE.SphereGeometry(4.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
            x: svc.x, y: svc.h + 1.6, z: svc.z, sy: .82, color: rgb(0x2e7d6b) },
          { geo: new THREE.ConeGeometry(.5, 1.6, 6),
            x: svc.x, y: svc.h + 5.9, z: svc.z, color: rgb(0xffd54f) });
        const mx = svc.x - svc.w / 2 + 1.6, mz = svc.z + svc.d / 2 - 1.6;
        T(mx, 5.5, mz, 2.6, 11, 2.6, 0xf3ead8); // قاعدة مئذنة مربعة
        T(mx, 11.4, mz, 3.4, .8, 3.4, 0x2e7d6b); // شرفة
        landmarkParts.push(
          { geo: new THREE.CylinderGeometry(.95, 1.15, 9, 8, 1, true),
            x: mx, y: 16.3, z: mz, color: rgb(0xf3ead8) },
          { geo: new THREE.CylinderGeometry(1.5, 1.5, .7, 8, 1, true),
            x: mx, y: 21.1, z: mz, color: rgb(0x2e7d6b) },
          { geo: new THREE.ConeGeometry(1.45, 4.2, 8),
            x: mx, y: 23.5, z: mz, color: rgb(0x1e5d4e) },
          { geo: new THREE.SphereGeometry(.34, 6, 4),
            x: mx, y: 25.85, z: mz, color: rgb(0xffd54f) });
        for (const side of [-1, 1]) { // عمودا بوابة مقوسة أمام الباب
          const [px, pz] = at(side * 2.1, front + .7);
          T(px, 2.1, pz, .7, 4.2, .7, 0xd8cfbc);
        }
        const [ax, az] = at(0, front + .7);
        T(ax, 4.45, az, dir[1] ? 5.4 : .8, .7, dir[1] ? .8 : 5.4, 0x2e7d6b);
      } else if (svc.kind === 'school') {
        const [fx, fz] = at(span / 2 - 1.5, front + 2.2);
        pushPole(fx, fz, 0, 9.5, .07, 0x546e7a); // سارية علم
        Q(fx + .85, 8.9, fz, 1.7, 1.05, 'S', 0xc1272d); // علم
        Q(fx + .85, 8.9, fz, 1.7, 1.05, 'N', 0xc1272d);
        for (let i = 0; i < 6; i++) { // سور مدرسة: قوائم + قضيبان أفقيان
          const [gx, gz] = at(-span / 2 + 1 + i * (span - 2) / 5, front + 2.6);
          T(gx, .75, gz, .18, 1.5, .18, 0x37474f);
        }
        for (const ry2 of [.55, 1.25]) {
          const [rx2, rz2] = at(0, front + 2.6);
          T(rx2, ry2, rz2, dir[1] ? span - 2 : .1, .1, dir[1] ? .1 : span - 2, 0x37474f);
        }
      } else if (svc.kind === 'clinic') {
        const [cx2, cz2] = at(span / 3, front + .22); // صليب طبي بارز
        T(cx2, svc.h - 2.6, cz2, dir[1] ? .55 : .3, 1.9, dir[1] ? .3 : .55, 0xc62828);
        T(cx2, svc.h - 2.6, cz2, dir[1] ? 1.5 : .3, .55, dir[1] ? .3 : 1.5, 0xc62828);
      } else if (svc.kind === 'club') {
        const [hx, hz] = at(-span / 2 + 2, front + 2.6); // سلة كرة
        pushPole(hx, hz, 0, 3.4, .09, 0x546e7a);
        Q(hx, 3.55, hz, 1.7, 1.05, svc.face, 0xf3ead8);
        const [lx, lz] = at(1.5, front + 2.9); // خط ملعب
        pushFlat(M(lx, .21, lz, dir[1] ? 7 : .35, .05, dir[1] ? .35 : 7),
          new THREE.Color(0xffffff));
      }
    }
    // قناة: ماء مسطح أزرق + ضفتان حجر + كباري مشاة صغيرة
    if (plan.canal) {
      for (const seg of plan.canal.segments) {
        const len = seg.z1 - seg.z0, cz = (seg.z0 + seg.z1) / 2;
        pushFlat(M(plan.canal.x, .215, cz, plan.canal.width, .05, len),
          new THREE.Color(0x1b7fa8));
        for (const side of [-1, 1])
          pushFlat(M(plan.canal.x + side * .72, .205, cz, .3, .05, len),
            new THREE.Color(0xb8a888));
      }
      for (const fz of [30, 90]) { // معبر مشاة فوق القناة بحارة بينية
        T(plan.canal.x, .5, fz, 6.4, .35, 3.0, 0xd8cfbc);
        for (const side of [-1, 1])
          T(plan.canal.x, 1.15, fz + side * 1.42, 6.4, .09, .09, 0x546e7a);
      }
    }
    // كوبري الحي فوق الشارع الرئيسي والقناة (z=-30)
    {
      const deckY = 6.2, bz = -29.85;
      T(11.5, deckY, bz, 55, .6, 3.2, 0xd8cfbc); // سطح أقصر شرقًا ليتسع السلم الهادئ
      T(11.5, deckY - .55, bz, 55, .5, 2.6, 0xb8a888); // بطن/عارضة (خلوص 5.4م فوق الأسفلت)
      for (const side of [-1, 1]) {
        T(11.5, deckY + 1.32, bz + side * 1.52, 55, .1, .1, 0x2e7d6b); // درابزين علوي
        T(11.5, deckY + .75, bz + side * 1.52, 55, .07, .07, 0x546e7a);
        for (let px = -14; px <= 38; px += 5.8)
          Q(px, deckY + .72, bz + side * 1.52, .14, 1.35, side > 0 ? 'S' : 'N', 0x37474f);
      }
      for (const cx of [-13, 13, 24, 36]) for (const side of [-1, 1])
        T(cx, deckY / 2 - .3, bz + side * 1.15, 1.1, deckY - .6, 1.1, 0x9a8f7a); // أعمدة
      for (const tx of [-13, 43]) { // برجا بوابة الكوبري
        for (const side of [-1, 1])
          T(tx, 6.5, bz + side * 1.05, 1.1, 13, 1.1, 0xf3ead8);
        T(tx, 12.6, bz, 1.7, 1.0, 3.2, 0x2e7d6b);
        landmarkParts.push({ geo: new THREE.ConeGeometry(1.6, 2.6, 4),
          x: tx, y: 14.4, z: bz, ry: Math.PI / 4, color: rgb(0x1e5d4e) });
        // كابلات مائلة من قمة البرج لسطح الكوبري (جهتا البرج)
        for (const sgn of [-1, 1]) for (let i = 1; i <= 3; i++) {
          const x1 = tx, y1 = 12.1, x2 = tx + sgn * i * 6.5, y2 = deckY + .35;
          if (x2 < -15 || x2 > 45) continue;
          const len = Math.hypot(x2 - x1, y2 - y1);
          T((x1 + x2) / 2, (y1 + y2) / 2, bz + 1.52, len, .07, .07, 0x37474f,
            0, Math.atan2(y2 - y1, x2 - x1));
          T((x1 + x2) / 2, (y1 + y2) / 2, bz - 1.52, len, .07, .07, 0x37474f,
            0, Math.atan2(y2 - y1, x2 - x1));
        }
      }
      // قوس فوق القناة x=30 تحت السطح
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (i + .5) / 7;
        T(30 + Math.cos(a) * 7.5, 1.2 + Math.sin(a) * 4.1, bz,
          3.6, .65, 3.2, 0xb8a888, 0, a - Math.PI / 2);
      }
      // سلالم هادئة من بيانات الخطة نفسها (18 درجة/طرف، قائمة
      // .351م) فالصورة والمصدّمات لا ينحرفان، مع كمرة جانبية
      // ودرابزين مائل لكل سلم بدل درجات عائمة.
      for (const st of plan.bridgeStairs || [])
        T((st.minX + st.maxX) / 2, st.top - .16, bz,
          st.maxX - st.minX + .04, .32, 3.2, 0xd8cfbc);
      for (const [cx2, run, sgn] of [[-24.1, 16.2, 1], [45.75, 13.5, -1]]) {
        const rise = 6.5 - .18, len = Math.hypot(run, rise);
        const ang = sgn * Math.atan2(rise, run);
        for (const side of [-1, 1]) {
          T(cx2, (6.5 + .18) / 2 - .42, bz + side * 1.55, len, .5, .12,
            0x9a8f7a, 0, ang); // كمرة جانبية
          T(cx2, (6.5 + .18) / 2 + .62, bz + side * 1.55, len, .08, .08,
            0x2e7d6b, 0, ang); // درابزين مائل
        }
      }
    }
  }

  // حارات قطرية منحنية (قطع فاضية + ميدان/جنينة) سطح quad
  // ملحوم في خلايا الفتحات: بلا مصدّم فلا تكسر مسارًا ولا
  // تصادمًا، وصفر draw calls جديدة (pushFlat فوق).
  for (const seg of irregular.alleys) {
    pushFlat(M(seg.x, seg.y, seg.z, seg.w, seg.h, seg.d, seg.ry),
      new THREE.Color(seg.color));
    if (seg.kind === 'lot' && seg.d > 4) { // داشات خط وسط الحارة القطرية
      const dx = Math.cos(seg.ry), dz = -Math.sin(seg.ry);
      for (let t = -seg.w / 2 + 1.2; t < seg.w / 2 - .6; t += 2.2) {
        pushFlat(M(seg.x + dx * t, seg.y + .012, seg.z + dz * t,
          1.1, .02, .18, seg.ry), new THREE.Color(0xf3ead8));
        alleyDashes++;
      }
    }
  }
  // حياة المدينة (planCityLife): حارات بينية سطح quad ملحوم،
  // وعربية كورنيش/فوطة/آيس بوكس صناديق trim. صفر draw calls
  // جديدة (خلايا قائمة).
  for (const seg of cityLife.alleys)
    pushFlat(M(seg.x, seg.y, seg.z, seg.w, seg.h, seg.d, seg.ry),
      new THREE.Color(seg.color));
  for (const cart of cityLife.carts) {
    const cc = new THREE.Color(cart.color);
    pushTrim(M(cart.x, 1.01, cart.z, 2.2, 1.02, 1.05), cc); // جسم على بلاطة .5م
    pushTrim(M(cart.x, 2.32, cart.z, 2.7, .07, 1.6, 0, 0, cart.tilt),
      cc.clone ? cc.clone().multiplyScalar(1.25) : cc); // مظلة
    for (const dx of [-1.05, 1.05])
      pushTrim(M(cart.x + dx, 1.92, cart.z, .07, .8, .07),
        new THREE.Color(0x6d4c41)); // عمودا المظلة
  }
  for (const tw of cityLife.towels) {
    pushFlat(M(tw.x, tw.y, tw.z, 1.7, .06, .85, tw.ry),
      new THREE.Color(tw.color)); // فوطة سطح quad على الرمل المحسوب
    towelQuads++;
    if (tw.cooler)
      pushTrim(M(tw.coolerX, tw.coolerY, tw.coolerZ, .45, .44, .45, tw.ry),
        new THREE.Color(0xe8f0f2)); // آيس بوكس
  }
  // حياة كورنيش/شاطئ/ميدان إضافية في trim نفسه (صفر draw calls،
  // بلا مصدّمات: البلاطة/الشاطئ محجوبان بمصدّم الكورنيش وحوض
  // النافورة بمصدّمه، فلا مسار يُكسر): حوامل عجل بين المقاعد
  // والعربيات، شبكتا كرة طائرة على الرمل بعيدًا عن الشماسي
  // والكبائن ومدخل الجسر، ونفاثات نافورة ميدان الحي.
  for (const rx2 of [-132, -84, -36, 12, 60, 108, 156]) {
    // 20:15: قمة قائم حامل العجل (1.34م) داخل قضيبه
    // (1.305-1.375م) وطرفا القضيب منطبقان على وجهي
    // القائمين الخارجيين؛ القائمان جوانب quads والقضيب
    // سطح+وجهان+بطن، -6 مثلثات/حامل تموّل خدّي دور2.
    for (const dx of [-.55, .55])
      pushSideQuads(rx2 + dx, .92, -199.7, .07, .84, .07, 0x78909c);
    {
      const bc = new THREE.Color(0x546e7a);
      const bcol = [bc.r, bc.g, bc.b];
      const bx0 = rx2 - .585, bx1 = rx2 + .585;
      openingQuads.push(
        [[bx0, 1.375, -199.735], [bx1, 1.375, -199.735],
          [bx1, 1.375, -199.665], [bx0, 1.375, -199.665], bcol, [0, 1, 0]],
        [[bx0, 1.305, -199.665], [bx1, 1.305, -199.665],
          [bx1, 1.375, -199.665], [bx0, 1.375, -199.665], bcol, [0, 0, 1]],
        [[bx1, 1.305, -199.735], [bx0, 1.305, -199.735],
          [bx0, 1.375, -199.735], [bx1, 1.375, -199.735], bcol, [0, 0, -1]],
        [[bx0, 1.305, -199.735], [bx0, 1.305, -199.665],
          [bx1, 1.305, -199.665], [bx1, 1.305, -199.735], bcol, [0, -1, 0]]);
    } // قضيبه العلوي بلا طرفين مدفونين
    bikeRacks++;
  }
  for (const nx of [42, -102]) {
    for (const dx of [-4.5, 4.5])
      pushTrim(M(nx + dx, 1.35, -207.8, .09, 2.3, .09),
        new THREE.Color(0xe8e0d0)); // عمودا شبكة على الرمل
    // 20:15: طرفا شريطي الشبكة داخل عموديها عند +-4.5م
    // مدفونان؛ الشريطان وجهان+سطح+بطن quads، -4/شبكة.
    for (const [sy, sh, shex] of [[2.5, .09, 0xf3ead8], [1.5, .06, 0x2e7d8c]]) {
      const sc = new THREE.Color(shex);
      const scol = [sc.r, sc.g, sc.b];
      const sx0 = nx - 4.5, sx1 = nx + 4.5;
      const sy0 = sy - sh / 2, sy1 = sy + sh / 2;
      openingQuads.push(
        [[sx0, sy0, -207.775], [sx1, sy0, -207.775], [sx1, sy1, -207.775],
          [sx0, sy1, -207.775], scol, [0, 0, 1]],
        [[sx1, sy0, -207.825], [sx0, sy0, -207.825], [sx0, sy1, -207.825],
          [sx1, sy1, -207.825], scol, [0, 0, -1]],
        [[sx0, sy1, -207.825], [sx1, sy1, -207.825], [sx1, sy1, -207.775],
          [sx0, sy1, -207.775], scol, [0, 1, 0]],
        [[sx0, sy0, -207.825], [sx0, sy0, -207.775], [sx1, sy0, -207.775],
          [sx1, sy0, -207.825], scol, [0, -1, 0]]);
    } // شريطا الشبكة بلا طرفين مدفونين
    // 00:30 تمويل مدفون: سطح الخيط الرأسي y=2.5 داخل
    // شريط الشبكة العلوي (y2.455..2.545، سمك z .05 يحوي
    // سمك الخيط .04 وطوله يحوي مواضع الخيوط)؛ جوانب
    // quads فقط: 10 خيوط = -20 مثلث chunk/Low.
    for (const dx of [-3, -1.5, 0, 1.5, 3])
      pushSideQuads(nx + dx, 2.0, -207.8, .05, 1.0, .04, 0xdfe9ee); // خيوط رأسية
    volleyNets++;
  }
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    pushTrim(M(-41 + Math.cos(a) * 1.3, 2.05, -41 + Math.sin(a) * 1.3,
      2.6, .07, .07, -a, 0, -.45), new THREE.Color(0xbfe6ff));
    fountainJets++; // نفاثة مائلة من عمود النافورة لحوضها
  }
  // حياة كورنيش/شارع رئيسي (night10) في trim نفسه، صفر draw
  // calls جديدة وبلا مصدّمات: صنارات صيد مسنودة على الدرابزين
  // بخيط نازل للبحر وجردل على البلاطة المحجوبة أصلًا بمصدّمها،
  // أحواض ورد على الدرابزين بعيدًا عن فتحة الجسر (x=-60)،
  // وبردورة الشارع الرئيسي بلوكات مرتفعة أبيض/أسود (تحت).
  for (const fx of [-156, -108, -36, 12, 84, 132, 156]) {
    // في فجوات المقاعد (كل 24م) ومسنودة على قضيب الدرابزين
    // العلوي (y1.22 عند z=-203.4) وطرفها فوق الماء.
    pushTrim(M(fx, 1.66, -204.2, .045, .045, 3.2, 0, .5),
      new THREE.Color(0x4e342e)); // صنارة مايلة فوق البحر
    pushTrim(M(fx, 1.2, -205.62, .016, 2.4, .016),
      new THREE.Color(0xdfe9ee)); // خيط نازل للماء
    pushTrim(M(fx + .55, .71, -202.2, .42, .42, .42),
      new THREE.Color([0xc1272d, 0x1565c0, 0xf2c14e][
        fishingRods % 3])); // جردل صيد على البلاطة
    fishingRods++;
  }
  {
    const FLOWER_C = [0xc1272d, 0xf28bb4, 0xf2c14e, 0x8e44ad];
    let fi = 0;
    for (let x = -160; x <= 160; x += 32) {
      if (Math.abs(x + 60) < 10) continue; // فتحة مدخل الجسر
      pushTrim(M(x, 1.32, -203.4, 1.6, .28, .34),
        new THREE.Color(0xa85b3a)); // حوض فخاري على الدرابزين
      // 20:15: بطن الورد عند 1.46م منطبق على سطح الحوض
      // (قمته 1.46) وبصمته 1.5x.28 داخل بصمة الحوض
      // 1.6x.34 فهو مدفون/مصدر وميض لا يُرى؛ حذفه
      // -2 مثلث/حوض (10 أحواض = -20 chunk وLow) يموّل
      // خدّي دور2 بصفر تغيير مرئي.
      pushTrim(M(x, 1.55, -203.4, 1.5, .18, .28),
        new THREE.Color(FLOWER_C[fi++ % 4]), true); // ورد بلا بطن مدفون
      railingPlanters++;
    }
  }
  // بردورة مرتفعة في trim القائم نفسه (instanced مقسّم خلايا):
  // صفر draw calls جديدة، و10 مثلثات/بلوك بلا قاع. تدرّج لون
  // حتمي خفيف لكل بلوك (دهان مستهلك لا بلاستيك موحّد)، والأبيض
  // دافئ والأصفر/الأسود المسطح القديم اتشال فلا طبقتين متنافستين.
  for (const b of [...planAllStreetCurbs(), ...planCornicheCurbs(), ...planCornicheSeaCurbs()]) { // ds جنوبية + dt بحرية
    const base = b.kind === 'ramp' ? 0xb8ab90
      : b.paint === 'white' ? 0xffffff : b.paint === 'yellow' ? 0xffc400 : 0x101214; // dr: تباين دهان أعلى يُقرأ من العربية، صفر مثلثات
    // المنحدرات بلون خرساني موحّد: منحدرا الركن (رأسي/أفقي)
    // يتداخلان في مربع 28سم عند كل ركن، فتوحيد اللون يجعل
    // التداخل غير مرئي بدل وميض وجهين بلونين.
    const col = new THREE.Color(base);
    if (b.kind !== 'ramp')
      col.multiplyScalar(.96 + hash01((b.axis === 'h' ? b.x : b.z) * 10 + b.side + (b.center || 0)) * .04); // dr: استهلاك أخف
    if (b.kind === 'ramp') { // منحدر تقاطع: عدّ مخطط فقط، بلا هندسة
      // 16:45: صندوق المنحدر (قمته .12م) بصمته كاملة فوق بلاطة
      // الرصيف (46x46م، سطحها .18م) في الـ240 كلهم، فهو مدفون
      // كليًا داخل البلاطة ووجهه نحو الأسفلت منطبق على جانبها
      // (مصدر وميض)؛ حذفه -2400 مثلث مرسوم فعلًا في Low بصفر
      // تغيير مرئي، ويموّل إطارات جانبي دور5 (+654) ويعيد
      // chunkTris تحت سقف 79k بعد مواقف bb. الخطة والعدّ باقيان
      // حتى يقرر صاحب البردورة منحدرًا ظاهرًا فوق البلاطة.
      curbRampBlocks++;
    } else if (b.axis === 'h') {
      // نفس البلوك المدهون 3 أوجه مدوّرًا للشوارع الأفقية:
      // سطح + وجه أسفلت (نحو المحور) + وجه رصيف.
      const cc = [col.r ?? 1, col.g ?? 1, col.b ?? 1];
      const x0 = b.x - b.len / 2, x1 = b.x + b.len / 2;
      const z0 = b.z - b.width / 2, z1 = b.z + b.width / 2;
      openingQuads.push(
        [[x0, b.top, z0], [x1, b.top, z0], [x1, b.top, z1], [x0, b.top, z1], cc, [0, 1, 0]],
        [[x0, 0, b.z - b.side * b.width / 2], [x1, 0, b.z - b.side * b.width / 2],
         [x1, b.top, b.z - b.side * b.width / 2], [x0, b.top, b.z - b.side * b.width / 2],
         cc, [0, 0, -b.side]]); // وجه الرصيف 6سم فوق البلاطة يُحذف توفيرًا (ba)
      // du: غطاء نهاية البلوك الطرفي عند فم التقاطع (12/جهة
      // كورنيش x2 جهة = 24 غطاءً x2 مثلثًا) بنفس لون الدهان
      // فلا يبدو البلوك جدارًا مخططًا بلا نهاية عند الفجوة.
      if (b.endCap) {
        const ex = b.x + b.endCap * b.len / 2;
        openingQuads.push(b.endCap > 0
          ? [[ex, 0, z1], [ex, 0, z0], [ex, b.top, z0], [ex, b.top, z1], cc, [1, 0, 0]]
          : [[ex, 0, z0], [ex, 0, z1], [ex, b.top, z1], [ex, b.top, z0], cc, [-1, 0, 0]]);
        curbEndCaps++;
      }
      curbPaintSegs++;
    } else {
      // بلوك مدهون وجهين (سطح+وجه أسفلت+وجه رصيف) بدل صندوق
      // 10 مثلثات: وجها الطرفين داخل فاصل مونة 4سم لا يُقرآن.
      const cc = [col.r ?? 1, col.g ?? 1, col.b ?? 1];
      const x0 = b.x - b.width / 2, x1 = b.x + b.width / 2;
      const z0 = b.z - b.len / 2, z1 = b.z + b.len / 2;
      openingQuads.push(
        [[x0, b.top, z0], [x1, b.top, z0], [x1, b.top, z1], [x0, b.top, z1], cc, [0, 1, 0]],
        [[b.x - b.side * b.width / 2, 0, z0], [b.x - b.side * b.width / 2, 0, z1],
         [b.x - b.side * b.width / 2, b.top, z1], [b.x - b.side * b.width / 2, b.top, z0],
         cc, [-b.side, 0, 0]]); // وجه الرصيف 6سم فوق البلاطة يُحذف توفيرًا (ba)
      curbPaintSegs++;
    }
    curbBlocks++;
  }


  // بولاردات أفواه الكورنيش (du/dw) في trim القائم: جسم
  // أسود + شريط أبيض، بلا بطن (حلقة 1سم تحت الشريط لا
  // تُقرأ)، وظل تماس مسطح داكن .44x.44م في openingQuads
  // القائم عند y=.508 (8مم فوق بلاطة .50 فلا وميض، وتحت
  // دهان مسار الدراجات .515) يرسّخ كل بولارد على الممشى
  // (dw، ملاحظة توحة seq1920): 12 ظلًا x2 = +24 مثلثًا
  // مموّلة من حذف 9 بولاردات -180 فالصافي -156.
  for (const bo of planCornicheBollards()) {
    const hw = bo.shadowW / 2;
    openingQuads.push([[bo.x - hw, bo.shadowY, bo.z - hw],
      [bo.x + hw, bo.shadowY, bo.z - hw],
      [bo.x + hw, bo.shadowY, bo.z + hw],
      [bo.x - hw, bo.shadowY, bo.z + hw],
      [.16, .15, .14], [0, 1, 0]]);
    bollardShadows++;
    pushTrim(M(bo.x, bo.baseY + bo.h / 2, bo.z, bo.w, bo.h, bo.w),
      new THREE.Color(0x14181a), true);
    pushTrim(M(bo.x, bo.bandY, bo.z, bo.w + .02, bo.bandH, bo.w + .02),
      new THREE.Color(0xf5f5f0), true);
    cornicheBollards++;
  }

  // منحدرات أفواه الكورنيش (dx) في openingQuads القائم:
  // سطح مائل خرساني فاتح من قمة البلاطة .50 عند z=-187
  // لأنف .02 عند z=-183 + خدّان مثلثيان (quad منحل)
  // بلون أغمق يبينان الدرجة من الجنب + شريطا حافة
  // صفراوان و3 شرائط تحذير عرضية على الميل مرفوعة 12مم
  // فتُقرأ خطوط المنحدر من العربية والممشى (seq1935).
  for (const r of planCornicheMouthRamps()) {
    const yAt = z => r.topY - (z - r.zTop) * (r.topY - r.toeY) / r.run + .012;
    const conc = [.78, .74, .66], cheek = [.55, .51, .44];
    const yel = [1, .77, 0], blk = [.07, .08, .09];
    const nrm = [0, .993, .119];
    openingQuads.push(
      [[r.x0, r.topY, r.zTop], [r.x1, r.topY, r.zTop],
       [r.x1, r.toeY, r.zToe], [r.x0, r.toeY, r.zToe], conc, nrm],
      [[r.x0, r.topY, r.zTop], [r.x0, r.toeY, r.zToe],
       [r.x0, 0, r.zTop], [r.x0, 0, r.zTop], cheek, [-1, 0, 0]],
      [[r.x1, r.toeY, r.zToe], [r.x1, r.topY, r.zTop],
       [r.x1, 0, r.zTop], [r.x1, 0, r.zTop], cheek, [1, 0, 0]]);
    for (const ex of [r.x0 + .05, r.x1 - .35]) // شريطا الحافة
      openingQuads.push([[ex, yAt(-186.9), -186.9],
        [ex + .3, yAt(-186.9), -186.9], [ex + .3, yAt(-183.1), -183.1],
        [ex, yAt(-183.1), -183.1], yel, nrm]);
    for (let i = 0; i < r.stripes; i++) { // شرائط التحذير
      const za = -186.55 + i * 1.15, zb = za + .5;
      openingQuads.push([[r.x0 + .45, yAt(za), za],
        [r.x1 - .45, yAt(za), za], [r.x1 - .45, yAt(zb), zb],
        [r.x0 + .45, yAt(zb), zb], i % 2 ? blk : yel, nrm]);
    }
    // dy: رصف لمسي أصفر (شريط + 18 نقطة مقببة كهرمانية
    // بارزة 12مم) بعرض 7.8م كاملًا عند القمة والأنف،
    // وخدّ مرتفع 9سم بعرض .25م على كل جهة (غطاء فحمي +
    // وجه داخلي أصفر) فتُقرأ ثباتية العرض (seq1945).
    const tac = r.tactile, dome = [.82, .5, 0];
    for (const [bz0, bz1, by] of [[tac.topZ0, tac.topZ1, tac.topY],
        [tac.toeZ0, tac.toeZ1, tac.toeY]]) {
      openingQuads.push([[r.x0, by, bz0], [r.x1, by, bz0],
        [r.x1, by, bz1], [r.x0, by, bz1], yel, [0, 1, 0]]);
      for (let ci = 0; ci < tac.cols; ci++)
        for (let ri = 0; ri < tac.rows; ri++) {
          const dx = r.mouth - 3.6 + ci * .9;
          const dz = (bz0 + bz1) / 2 + (ri ? .1 : -.1);
          openingQuads.push([[dx - .09, by + .012, dz - .09],
            [dx + .09, by + .012, dz - .09],
            [dx + .09, by + .012, dz + .09],
            [dx - .09, by + .012, dz + .09], dome, [0, 1, 0]]);
        }
    }
    for (const sd of [-1, 1]) { // الخدّان المرتفعان
      const ex = sd < 0 ? r.x0 : r.x1, ix = ex - sd * r.cheek.w;
      const za = -186.95, zb = -183.05;
      openingQuads.push( // غطاء فحمي مائل مرتفع 9سم
        [[ex, yAt(za) + .078, za], [ix, yAt(za) + .078, za],
         [ix, yAt(zb) + .078, zb], [ex, yAt(zb) + .078, zb],
         blk, nrm],
        [[ix, yAt(za) + .078, za], [ix, yAt(za) - .012, za],
         [ix, yAt(zb) - .012, zb], [ix, yAt(zb) + .078, zb],
         yel, [sd, 0, 0]]); // وجه داخلي أصفر
    }
    mouthRamps++;
  }

  // أسهم الاتجاه (dr) في خلية الفتحات القائمة: ساق quad +
  // رأس مثلث (quad منحل) = 4 مثلثات/سهم، صفر draw calls،
  // أبيض مستهلك خفيف y=.02 فوق الأسفلت فلا وميض معه.
  for (const a of planRoadArrows()) {
    const P = (along, off) => a.axis === 'v'
      ? [a.road + off, .02, along] : [along, .02, a.road + off];
    const tip = a.tip, hb = tip - a.dir * 2.4, tail = tip - a.dir * a.len;
    const cc = [.96, .95, .92];
    openingQuads.push(
      [P(tail, a.lane - .275), P(tail, a.lane + .275),
       P(hb, a.lane + .275), P(hb, a.lane - .275), cc, [0, 1, 0]],
      [P(tip, a.lane), P(hb, a.lane - a.headW / 2),
       P(hb, a.lane + a.headW / 2), P(hb, a.lane + a.headW / 2),
       cc, [0, 1, 0]]);
    roadArrows++;
  }

  // مسار دراجات الكورنيش (dv) دهان مسطح في openingQuads:
  // شريط أحمر مطفي y=.515 + خطوط/شرطات بيضاء y=.522 +
  // أسهم ورموز دراجة y=.53 فلا وميض بين الطبقات ولا مع
  // سطح البلاطة .50، وكلها تحت قمة بردورة البحر .56.
  {
    const redC = new THREE.Color(0x8f3a30);
    const red = [redC.r, redC.g, redC.b], white = [.96, .95, .92];
    const flat = (x0, z0, x1, z1, y, col) => {
      openingQuads.push([[x0, y, z0], [x1, y, z0], [x1, y, z1],
        [x0, y, z1], col, [0, 1, 0]]); cycleLaneQuads++; };
    const bar = (ax, az, bx, bz, w, y) => { // شريط بين نقطتين (إطار الدراجة)
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      const px = -dz / L * w / 2, pz = dx / L * w / 2;
      openingQuads.push([[ax + px, y, az + pz], [bx + px, y, bz + pz],
        [bx - px, y, bz - pz], [ax - px, y, az - pz], white, [0, 1, 0]]);
      cycleLaneQuads++; };
    for (const sg of planCornicheCycleLane()) {
      flat(sg.x0, sg.z0, sg.x1, sg.z1, sg.y, red); // الشريط
      flat(sg.x0, sg.z0 + .06, sg.x1, sg.z0 + .18, .522, white); // حافة بحرية
      flat(sg.x0, sg.z1 - .18, sg.x1, sg.z1 - .06, .522, white); // حافة طريق
      for (let dx = sg.x0 + 2; dx + 2 <= sg.x1 - 1; dx += 4)
        flat(dx, -189.0, dx + 2, -188.9, .522, white); // شرطات الوسط 11/مقطع
      for (const [dir, az] of [[1, -189.5], [-1, -188.4]]) {
        const tip = sg.cx + dir * 13.5, hb = tip - dir * 1.2;
        const tail = tip - dir * 3;
        openingQuads.push(
          [[tail, .53, az - .175], [tail, .53, az + .175],
           [hb, .53, az + .175], [hb, .53, az - .175], white, [0, 1, 0]],
          [[tip, .53, az], [hb, .53, az - .6], [hb, .53, az + .6],
           [hb, .53, az + .6], white, [0, 1, 0]]);
        cycleLaneQuads += 2;
      }
      // رمز دراجة أبيض بوسط المقطع: عجلتان مربعتا الإطار
      // (.55م) + إطار مثلثي، 11 quad = 22 مثلثًا/رمز.
      const cz = -188.95, wx = [sg.cx - .78, sg.cx + .78];
      for (const cxx of wx) {
        flat(cxx - .275, cz - .275, cxx + .275, cz - .185, .53, white);
        flat(cxx - .275, cz + .185, cxx + .275, cz + .275, .53, white);
        flat(cxx - .275, cz - .185, cxx - .185, cz + .185, .53, white);
        flat(cxx + .185, cz - .185, cxx + .275, cz + .185, .53, white);
      }
      bar(wx[0], cz, sg.cx - .1, cz + .42, .09, .53); // أنبوب مقعد
      bar(sg.cx - .1, cz + .42, wx[1], cz, .09, .53); // أنبوب علوي/أمامي
      bar(wx[0], cz, sg.cx + .25, cz - .38, .09, .53); // أنبوب سفلي
      cycleLaneSegs++;
    }
    // شرطات إرشاد بيضاء عند أفواه التقاطعات السبعة على
    // امتداد خطي الحافة فتُقرأ استمرارية المسار عبر الفم
    // (والبولاردات بينهما عند z=-188.6 بلا تعارض).
    for (let mx = -180; mx <= 180; mx += 60)
      for (const ez of [-190.04, -187.98])
        for (let dx = mx - 6.3; dx < mx + 6; dx += 2.8)
          flat(dx, ez, dx + 1.4, ez + .12, .522, white);
  }

  // عواكس الطريق في trim القائم: صندوق معيني بارز لكل عاكس
  // بلون خطه، صفر draw calls جديدة و10 مثلثات/عاكس.
  for (const st of planRoadStuds()) {
    pushTrim(M(st.x, st.height / 2, st.z, st.size, st.height, st.size,
      Math.PI / 4), new THREE.Color(st.color));
    roadStuds++;
  }


  // المطبات في trim القائم: درجتان لكل وحدة (قاعدة عمق 1م
  // بارتفاع 7سم وقمة عمق 45سم حتى 14سم) بلون الشيفرون،
  // صفر draw calls جديدة و20 مثلثًا/وحدة.
  for (const bp of planSpeedBumps()) {
    for (const md of bp.modules) {
      const cx = bp.axis === 'v' ? bp.road + md.off : bp.along;
      const cz = bp.axis === 'v' ? bp.along : bp.road + md.off;
      // cg تمويل مثبت: وحدات المطب متلاصقة بلا فجوة على
      // امتدادها (off/width من planSpeedBumps: امتدادات
      // [-6.4,-1.4]/[1.4,6.4] رأسي و[-6.4,6.4] عرضي مقسومة
      // وحدات متساوية)، فوجه نهاية الوحدة الذي يشاركه جار
      // في نفس المطب محبوس كليًا بين حجمين متطابقَي المقطع
      // (قاعدة .07 + قمة .07 بنفس العرض) فلا يصل لأي كاميرا.
      // 52 تجاورًا (رأسي 4x2x2 + عرضي 6x6) x وجهان/تجاور/
      // طبقة x طبقتان = 208 وجوه = 416 مثلثًا. الصندوقان
      // يصيران quads بنفس الأركان/اللون في openingQuads
      // القائم بلا الوجوه المدفونة وبلا قاع (كما كان trim
      // بلا قاع): داخلي 6 مثلثات/صندوق وطرفي 8 بدل 10.
      // الثمن المعلن: خامة الفتحات وحجب Low عند حد خليتها
      // (185م بدل trim ‏190م) — مطب 14سم عند 185م في ضباب
      // Low غير مقروء أصلًا، وبصفر draw calls جديدة.
      const lo = md.off - md.width / 2, hi = md.off + md.width / 2;
      const buriedLo = bp.modules.some(o => o !== md &&
        Math.abs(o.off + o.width / 2 - lo) < 1e-9);
      const buriedHi = bp.modules.some(o => o !== md &&
        Math.abs(o.off - o.width / 2 - hi) < 1e-9);
      const cc = new THREE.Color(md.color);
      const col = [cc.r, cc.g, cc.b];
      const box = (y, across, alongD) => {
        const sx = bp.axis === 'v' ? across : alongD;
        const sz = bp.axis === 'v' ? alongD : across;
        const x0 = cx - sx / 2, x1 = cx + sx / 2;
        const z0 = cz - sz / 2, z1 = cz + sz / 2;
        const y0 = y - .035, y1 = y + .035;
        openingQuads.push( // سطح علوي
          [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], col, [0, 1, 0]]);
        if (bp.axis === 'v') { // جانبا السير ±z دائمًا، والنهايتان ±x
          openingQuads.push(
            [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, [0, 0, 1]],
            [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col, [0, 0, -1]]);
          if (!buriedHi) openingQuads.push(
            [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col, [1, 0, 0]]);
          else speedBumpBuriedEnds++;
          if (!buriedLo) openingQuads.push(
            [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, [-1, 0, 0]]);
          else speedBumpBuriedEnds++;
        } else { // جانبا السير ±x دائمًا، والنهايتان ±z
          openingQuads.push(
            [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col, [1, 0, 0]],
            [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, [-1, 0, 0]]);
          if (!buriedHi) openingQuads.push(
            [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, [0, 0, 1]]);
          else speedBumpBuriedEnds++;
          if (!buriedLo) openingQuads.push(
            [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col, [0, 0, -1]]);
          else speedBumpBuriedEnds++;
        }
      };
      box(.035, md.width, bp.depth); // قاعدة عمق 1م
      box(.105, md.width, .45);      // قمة عمق 45سم
      speedBumpModules++;
    }
    speedBumps++;
  }


  // لافتات تحذير المطب في trim القائم: عمود رمادي وقاعدة،
  // ومثلث مدرّج 3 شرائح حمراء خلف 3 صفراء أصغر ورمز مطب
  // أسود شريحتان على الوجه، صفر draw calls جديدة.
  for (const sg of planBumpSigns()) {
    const v = sg.axis === 'v';
    const B = (u, y, su, sy, thick, color, lift = 0) => {
      const fx = sg.x + sg.face.x * lift, fz = sg.z + sg.face.z * lift;
      pushTrim(v ? M(fx + u, y, fz, su, sy, thick)
        : M(fx, y, fz + u, thick, sy, su), new THREE.Color(color));
      bumpSignBoxes++;
    };
    // cl: عمود لافتة المطب جوانب quads بنفس الموضع/المقاس/
    // اللون (8 بدل 10): قمته 2.6 داخل الشريحة الحمراء العلوية
    // (2.47-2.69) وقاعه في بلاطة الرصيف؛ 20 عمودًا = -40
    // تموّل لوحات/مرايات cl. خسارة معلنة: شريحة سطح علوية
    // بعرض 1.5سم من كل جهة كانت تُرى من فوق مباشرة فقط.
    pushSideQuads(sg.x, 1.3, sg.z, .09, 2.6, .09, 0x546e7a);
    bumpSignBoxes++; bumpSignQuadBoxes++;
    // 19:45 تمويل مدفون: قاعدة اللافتة (.42x.18x.42 عند
    // 8.6م من المحور) كانت حجمها كله داخل بلاطة الرصيف
    // (7..53م، سطحها .18م) وسطحها منطبق على سطح البلاطة
    // مصدر وميض لا قاعدة مقروءة؛ حذف 20 صندوقًا -200
    // مثلث chunk/Low بصفر تغيير مرئي والعمود يخرج من
    // البلاطة مباشرة.
    for (let i = 0; i < 3; i++) {                // مثلث مدرّج
      const y = 2.04 + i * .27, w = 1.06 - i * .36;
      B(0, y, w, .22, .06, 0xc1272d);
      // ce: الشريحة الصفراء ظهرها عند -0.0255م داخل الحمراء
      // (سمكها .06 ورفع الصفراء .012) وبصمتها أصغر بـ.17/.03
      // فظهرها مدفون كليًا لا يُرى من أي زاوية: تُرسم وجهًا
      // وسطحًا وطرفين quads في openingQuads القائم (8 بدل 10
      // مثلثات، 60 شريحة = -120 تموّل بايات ce) بنفس الأركان
      // واللون، +0 draws. الثمن: حجب Low عند حد خلية الفتحات
      // بدل trim (أبعد من قراءة لافتة مطب أصلًا).
      {
        const yw = Math.max(.12, w - .17), hw = yw / 2, ht = .075 / 2;
        const fx = sg.x + sg.face.x * .012, fz = sg.z + sg.face.z * .012;
        const sgn = v ? sg.face.z : -sg.face.x;
        const P = (u, d, yy) => v
          ? [fx + sgn * u, yy, fz + sg.face.z * d]
          : [fx + sg.face.x * d, yy, fz + sgn * u];
        const cc = new THREE.Color(0xf7b500), col = [cc.r, cc.g, cc.b];
        const y0 = y - .095, y1 = y + .095;
        const nF = [sg.face.x, 0, sg.face.z];
        const nU = v ? [sgn, 0, 0] : [0, 0, sgn];
        openingQuads.push(
          [P(-hw, ht, y0), P(hw, ht, y0), P(hw, ht, y1), P(-hw, ht, y1), col, nF],
          [P(-hw, ht, y1), P(hw, ht, y1), P(hw, -ht, y1), P(-hw, -ht, y1), col, [0, 1, 0]],
          [P(hw, ht, y0), P(hw, -ht, y0), P(hw, -ht, y1), P(hw, ht, y1), col, nU],
          [P(-hw, -ht, y0), P(-hw, ht, y0), P(-hw, ht, y1), P(-hw, -ht, y1), col,
            [-nU[0], 0, -nU[2]]]);
        bumpSignBoxes++; bumpSignQuadBoxes++;
      }
    }
    B(0, 2.16, .62, .09, .09, 0x1a1a1a, .03);    // رمز المطب
    // cj: الشريحة العلوية للرمز ظهرها عند رفع -.015 داخل
    // الشريحة الحمراء الوسطى (سمك .06) وبصمتها داخلها،
    // فتُرسم وجهًا وسطحًا وطرفين quads كالصفراء (8 بدل 10،
    // 20 لافتة = -40 تموّل عربيات cj) بنفس الأركان/اللون.
    {
      const hw = .2, ht = .045;
      const fx = sg.x + sg.face.x * .03, fz = sg.z + sg.face.z * .03;
      const sgn = v ? sg.face.z : -sg.face.x;
      const P = (u, d, yy) => v
        ? [fx + sgn * u, yy, fz + sg.face.z * d]
        : [fx + sg.face.x * d, yy, fz + sgn * u];
      const cc = new THREE.Color(0x1a1a1a), col = [cc.r, cc.g, cc.b];
      const y0 = 2.215, y1 = 2.305;
      const nF = [sg.face.x, 0, sg.face.z];
      const nU = v ? [sgn, 0, 0] : [0, 0, sgn];
      openingQuads.push(
        [P(-hw, ht, y0), P(hw, ht, y0), P(hw, ht, y1), P(-hw, ht, y1), col, nF],
        [P(-hw, ht, y1), P(hw, ht, y1), P(hw, -ht, y1), P(-hw, -ht, y1), col, [0, 1, 0]],
        [P(hw, ht, y0), P(hw, -ht, y0), P(hw, -ht, y1), P(hw, ht, y1), col, nU],
        [P(-hw, -ht, y0), P(-hw, ht, y0), P(-hw, ht, y1), P(-hw, -ht, y1), col,
          [-nU[0], 0, -nU[2]]],
        // بطن الرمز محفوظ (كان quad إضافيًا من pushTrim):
        // حذفه يفتح ثقبًا مرئيًا من أسفل-أمام، فالتوفير
        // الحقيقي -2/لافتة لا -4.
        [P(-hw, -ht, y0), P(hw, -ht, y0), P(hw, ht, y0), P(-hw, ht, y0), col,
          [0, -1, 0]]);
      bumpSignBoxes++; bumpSignQuadBoxes++;
    }
    bumpSigns++;
  }


  // أغطية بالوعات وشبكات تصريف في trim القائم: صفر draw
  // calls جديدة (bl). كل الأسطح مستوية: أعلى نقطة .02م
  // فوق الأسفلت فلا مطب. الدائري 4 صناديق (صليب إطار مسطح
  // + قلب أفتح + صرّة غامقة)، والمربع 3 (إطار + قلب + شق)،
  // والشبكة 3 (حفرة مجرى سوداء + قضيبان عريضان) فيُقرأ
  // مجرى الماء بفتحاته. المجموع 156 صندوقًا بدل 240
  // (-84 صندوقًا) فتنزل chunkTris تحت سقف 121k دون رفعه.
  {
    const iron = new THREE.Color(0x2e3236), ironLit = new THREE.Color(0x565e66);
    const pit = new THREE.Color(0x0d0f11), bar = new THREE.Color(0x7d868f);
    const { manholes: mhs, grates } = planDrainage();
    for (const mh of mhs) {
      const v = mh.axis === 'v';
      // ci تمويل مثبت: كل صناديق الصرف المسطحة المتبقية
      // (سمك 1.6سم على أسفلت غامق، كحفرة ch تمامًا) تصير
      // quad سطحيًا بنفس الأركان واللون وارتفاع السطح في
      // openingQuads القائم: 2 بدل 10 مثلثات. أغطية
      // بالوعات 84 صندوقًا + قضبان شبكات 48 = 132x8 =
      // -1056 مثلثًا يموّل العربيات المركونة (تحت) بصفر
      // draw calls وقراءة flush مستوية. الثمن المعلن:
      // خامة الفتحات وحجب Low عند حد خليتها بدل trim.
      const B = (y, sa, sy, so, color) => {
        const top = y + sy / 2, ha = sa / 2, ho = so / 2;
        const P = (da, doff) => v
          ? [mh.x + doff, top, mh.z + da]
          : [mh.x + da, top, mh.z + doff];
        openingQuads.push([P(-ha, -ho), P(ha, -ho), P(ha, ho),
          P(-ha, ho), [color.r, color.g, color.b], [0, 1, 0]]);
        drainageBoxes++; drainagePitQuads++;
      };
      if (mh.shape === 'round') {
        B(.008, .98, .016, .58, iron); B(.008, .58, .016, .98, iron);
        B(.012, .66, .016, .66, ironLit);
        B(.014, .2, .012, .2, pit);
      } else {
        B(.008, .95, .016, .95, iron);
        B(.012, .76, .016, .76, ironLit);
        B(.014, .76, .012, .09, pit);
      }
      manholes++;
    }
    for (const gr of grates) {
      const v = gr.axis === 'v';
      const B = (da, y, sa, sy, so, color) => {
        // ci: قضيبا الشبكة سطحيان كالحفرة (تمويل فوق)
        const top = y + sy / 2, ha = sa / 2, ho = so / 2;
        const P = (a, o) => v
          ? [gr.x + o, top, gr.z + da + a]
          : [gr.x + da + a, top, gr.z + o];
        openingQuads.push([P(-ha, -ho), P(ha, -ho), P(ha, ho),
          P(-ha, ho), [color.r, color.g, color.b], [0, 1, 0]]);
        drainageBoxes++; drainagePitQuads++;
      };
      // ch تمويل مثبت: حفرة الشبكة صندوق أسود سمكه 1.6سم
      // سطحه .016م في مجرى الأسفلت وقضيباها فوقه (.02م)؛
      // جوانبه الـ1.6سم السوداء على أسفلت غامق لا تُقرأ من
      // أي كاميرا لعب (كسوابق pushFlat لبلاطات 5-7سم)،
      // فتصير quad سطحيًا بنفس الأركان واللون وارتفاع
      // السطح في openingQuads القائم: 2 بدل 10 مثلثات،
      // 24 شبكة = -192 مثلثًا يموّل بايات z=120 (+160).
      // الثمن المعلن: خامة الفتحات وحجب Low عند حد خليتها
      // بدل trim، وقراءة الشبكة مستوية flush كما طلبت
      // مراجعة bl. صفر draw calls جديدة.
      {
        const hl = gr.len / 2, hw = gr.width / 2;
        const P = (da, doff) => v
          ? [gr.x + doff, .016, gr.z + da]
          : [gr.x + da, .016, gr.z + doff];
        openingQuads.push([P(-hl, -hw), P(hl, -hw), P(hl, hw),
          P(-hl, hw), [pit.r, pit.g, pit.b], [0, 1, 0]]);
        drainageBoxes++; drainagePitQuads++;
      }
      for (const da of [-.4, .4])
        B(da, .012, .18, .016, .62, bar);
      drainGrates++;
    }
  }

  // بايات الركن في openingQuads القائم: خط خارجي متصل/
  // جهة + 7 شرطات تقسيم = 16 quad/مقطع (cc: مقطعان = 32 quad/64 مثلثًا) بصفر
  // draw calls جديدة، دهان أبيض مستهلك على الأسفلت y=.021
  // فوق سطحه وتحت أي غطاء بالوعة (.02) فلا وميض مع البردورة
  // (تبدأ عند 7.0 والباي ينتهي عندها بالضبط).
  {
    const paint = [0.93, 0.92, 0.88];
    for (const seg of PARKING_SEGMENTS)
    for (const side of [-1, 1]) {
      const n = seg.trim?.[side] ?? 6; // cf: قصّ جهة البنزينة
      // cg: نفس الرسم للمحورين — P(along, off) نقطة على
      // المقطع؛ الخط الخارجي عند |off|=4.8 وشرطات التقسيم
      // من 4.8 للبردورة 7.0 كل 5.5م (16 quad/مقطع كامل).
      const P = (along, off) => seg.axis === 'v'
        ? [seg.road + off, .021, along] : [along, .021, seg.road + off];
      const oOut = side * 4.8, oCurb = side * 7;
      openingQuads.push(
        [P(seg.from, oOut - .075), P(seg.from, oOut + .075),
         P(seg.from + n * 5.5, oOut + .075),
         P(seg.from + n * 5.5, oOut - .075), paint, [0, 1, 0]]);
      parkingBayQuads++;
      for (let i = 0; i <= n; i++) {
        const a = seg.from + i * 5.5;
        openingQuads.push(
          [P(a - .075, oOut), P(a - .075, oCurb),
           P(a + .075, oCurb), P(a + .075, oOut), paint, [0, 1, 0]]);
        parkingBayQuads++;
      }
    }
    parkingBays = planParkingBays().length;
  }

  // عربيات مركونة (ci) في trim/openingQuads القائمين بصفر
  // draw calls جديدة، 32 مثلثًا/عربية: هيكل trim 4.2x.55x1.75
  // قمته .83م (10)، كابينة زجاج غامق 2.0x.5x1.58 قمتها 1.32م
  // بلا بطن لأنه مدفون في سطح الهيكل (10)، سقف quad بلون
  // الجسم عند 1.33م يُقرأ من فوق (2)، 4 عجلات quad سوداء
  // .62م على وجهي الجسم الخارجيين (8)، وظل أرضي quad عند
  // .022م فوق دهان الباي يثبّتها على الأسفلت (2). التمويل:
  // تسطيح صناديق الصرف -1056 (فوق) + هامش ch ‏40، فالصافي
  // chunkTris 120960-1056+1024=120928 بهامش 72 تحت سقف
  // 121000 الثابت بلا رفعه.
  // cp (نقد توحة seq1557/1558): مقابض عند الحافة الخلفية
  // لكل باب وذراع مراية متداخل مع جسم الكابينة، نقل
  // quads موجودة فقط = صفر مثلثات. فواصل co عند
  // a=.72/-.12/-.98: الباب الأمامي -.12..72 والخلفي
  // -.98..-.12، فمركزا المقبض .01/-.85 يضعان حافته
  // الخلفية (المركز-.11) على بعد 2سم قدام فاصل كل باب
  // (قائم النص/القائم الخلفي) بدل .20/-.80. ذراع المراية
  // يمتد من o=+-.74 (5سم جوه وجه الكابينة +-.79) إلى
  // حافة المراية +-.87 بدل وصلة طرفية عند .79.
  const parkedHandleA = [.01, -.85];
  const parkedDoorSeamA = [.72, -.12, -.98];
  const parkedMirrorArmInner = .74, parkedMirrorArmOuter = .90;
  // cq (نقد توحة seq1570): مراية .16x.22م (كانت .12x.14)
  // مركزها o=+-.95 فحافتها .87-1.03 بره وجه الكابينة .79
  // وجسم .875 وظل الأرض .98، y .93-1.15، وزجاجها أفتح
  // فيُقرأ بره ظل الكابينة؛ ذراعها أسمك y .995-1.085
  // ويمتد لـ.90 متداخلًا 3سم جوه حافة المراية. نقل/
  // تكبير quads موجودة فقط = صفر مثلثات، chunkTris
  // ثابت 120976/121000 وdraw calls ثابتة 61.
  const parkedMirrorO = .95, parkedMirrorW = .16, parkedMirrorH = .22;
  const parkedMirrorY = [.93, 1.15], parkedMirrorArmY = [.995, 1.085];
  // cr (seq1578: مراية مستطيل زجاج بلا هيكل/إطار وذراع بلا
  // قاعدة تثبيت على الكابينة): نفس quadَي المراية/الذراع
  // بصفر مثلثات جديدة — المراية تأخذ UV خلية الأطلس (3,1)
  // المرسومة فوق (هيكل داكن بإطار 2.2سم حول زجاج بلمعة،
  // بدل مستطيل زجاج سادة)، والذراع يبقى شبه منحرف: حافته
  // عند الكابينة y .94-1.14 (.20م) تتسع كقاعدة/جوسيت
  // وتضيق ل.09م عند المراية، وUV شريط القاعدة يرسم لوحة
  // التثبيت بمساميرها عند o≈.81 (بره وجه الكابينة .79
  // فتُرى) وحافة اللوحة عند o≈.83. chunkTris ثابت
  // 120976/121000 وdraw calls ثابتة 61. يبقى معلنًا: وجه
  // المراية أحادي الجانب فظهر الهيكل لا يُرى من قدام.
  const parkedMirrorRimM = .022, parkedMirrorArmBaseY = [.94, 1.14];
  const parkedMirrorUv = [195 / 256, 46 / 256, 253 / 256, 126 / 256];
  const parkedMirrorArmUv = [193 / 256, 3 / 256, 255 / 256, 39 / 256];
  // cs (seq1594): لوحتا مقدمة/مؤخرة 1.60x.465م (y .295-.76)
  // من شرائط أطلس (0,0): أرقام لوحة وشريط أزرق، فوانيس خلفية
  // حمراء بإشارة كهرمانية، كشافان/شبكة/إكصدامان مرسومون.
  // دمج واجهة المقدمة (4 quads كشافين/شبكة/إكصدام coplanar
  // أصلًا) في quad اللوحة الأمامية الموسّع موّل خط عتبة باب
  // لكل جانب (a -.98..72، y .29-.35، o +-.888) وبقي فائض:
  // -2 quad/عربية = -160 مثلثًا، chunkTris 120976-160=120816
  // بهامش 184 تحت سقف 121000 الثابت، draws ثابتة 61. زجاج
  // الكابينة بقائم B والعجلات بجنط من نفس الخلية بصفر مثلثات.
  const parkedPanelW = 1.52, parkedPanelY = [.32, .75]; // ct أضيق/أقصر
  // ct: لوحة أرقام منفصلة .62x.14م قدام/ورا بـ4 تنويعات
  // (7315/2084/9642/5179 + «مصر») تتوزع على 40 عربية بالتناوب،
  // +4 مثلثات/عربية = +160 من هامش cs ‏184 فchunkTris
  // 120816+160=120976 بهامش 24 تحت سقف 121000 بلا رفعه.
  const parkedPlateW = .62, parkedPlateY = [.395, .535]; // cw: قمتها عند خط فصل الشريط
  // cw (seq1628): فصل كل لوحة وش/ضهر عند y=.535 (منتصف
  // .32-.75 = حد 9px في شريط الأطلس): شريط فوانيس علوي
  // quad غير مصبوغ بلون رأس [1,1,1] فالكشاف أبيض صافي
  // والإشارة برتقالية على أي جسم، ومحيط سفلي quad مصبوغ
  // بلون الجسم الأقوى. مستويان عند a=+-2.115 فلا درجة.
  // إكصدام أسمك في الأطلس (5px=.12م، قمته y=.439) ووجه
  // علوي quad يبرز 4سم لبره فيُقرأ سمكه من الجنب/فوق،
  // ولوحة الأرقام اتقدمت لـa=+-2.16 قدام وجه الإكصدام
  // فتُقرأ راكبة على وشه. +8 مثلثات/عربية (شريطا فوانيس
  // +وجها إكصدام علويان) x40 = +320، مموّلة -480 من
  // نهايات عوارض جوانب مواقف الميكروباص المدفونة في
  // القوائم تحت، فchunkTris 120976+320-480=120816
  // بهامش 184 تحت سقف 121000 الثابت بلا رفعه، draws 61.
  const parkedLampBandY = [.535, .75], parkedSurroundY = [.32, .535];
  // cx: شريط الفوانيس بقى عدسة بارزة بحواف رجوع علوية/
  // سفلية/جانبية تصله بالجسم فتُقرأ هيكل فانوس من الجنب/
  // فوق لا خط مرسوم. 8 quads رجوع/عربية = +16 مثلثًا
  // x40 = +640، مموّلة -600 من احتياطي cw المدفون تحت
  // (نهايات قضبان إطار زجاج ظهر المواقف -360 + عارضة
  // الزجاج الجانبي الوسطى -240) فchunkTris
  // 120816+640-600=120856 بهامش 144 تحت سقف 121000
  // الثابت بلا رفعه، draws ثابتة 61.
  // cy (نقد توحة seq1652: بروز 5سم غير واقعي): الوش
  // رجع من a=+-2.165 إلى +-2.145 فالبروز عن وش اللوحة
  // +-2.115 بقى 3سم بدل 5، وحواف الرجوع قصرت معاه
  // واتلونت بلون جسم كل عربية (علوي pc كالمحيط السفلي،
  // جانبي/سفلي bc*0.8) بدل الداكن الموحد — ألوان رؤوس
  // في openingQuads القائم فصفر مثلثات وdraws جديدة،
  // وchunkTris ثابت 120856. الوش بقى ورا لوحة الأرقام
  // a=+-2.16 وحافة الإكصدام +-2.155 كالعربيات الحقيقية.
  // cz (نقد توحة seq1663: بروز 3سم لسه بارز): الوش
  // رجع من a=+-2.145 إلى +-2.135 فالبروز عن وش اللوحة
  // +-2.115 بقى 2سم، وحواف الرجوع قصرت معاه تلقائيًا.
  // نقل وش موجود فقط: صفر مثلثات وdraws جديدة،
  // وchunkTris ثابت 120856 بهامش 144 تحت سقف 121000.
  // قوس العجل (arch) غير مموّل: شريط علوي واحد/عجلة =
  // 4 quads/عربية = +320 مثلثًا > هامش 144، فلم يُشحن.
  const parkedLampFaceA = 2.135;
  // da (نقد توحة seq1676: لا قوس عجل): قوس مقلوب U من 3 quads
  // داكنة/عجلة في openingQuads القائم (+0 draws): شريط علوي
  // فوق العجلة .62 لحد .70م وساقان .06م على جانبيها لحد .22م،
  // على o=+-.892 (7مم قدام وش العجلة .885 و17مم قدام جسم
  // .875 فلا z-fighting). 12 quad/عربية = +24 مثلثًا x40 =
  // +960، مموّلة -840 وجوه مواقف مدفونة تحت (زجاج جانبي
  // -240 + زجاج ظهر -120 + لمعات جانبية -240 + لمعات ظهر
  // قطرية -240) فchunkTris 120856+960-840=120976 بهامش 24
  // تحت سقف 121000 الثابت بلا رفعه، draws ثابتة 61.
  const parkedArchO = .892, parkedArchHalfW = .37,
    parkedArchLegW = .06, parkedArchTopY = [.62, .70],
    parkedArchLegY = [.22, .62];
  const parkedRearLampUv = [2 / 256, 244 / 256, 62 / 256, 253 / 256];
  const parkedFrontLampUv = [2 / 256, 222 / 256, 62 / 256, 231 / 256];
  const parkedRearSurroundUv = [2 / 256, 235 / 256, 62 / 256, 244 / 256];
  const parkedFrontSurroundUv = [2 / 256, 213 / 256, 62 / 256, 222 / 256];
  const parkedBumperTopY = .439, parkedBumperLedgeA = 2.155;
  // dc: حافة الإكصدام العلوية اتقسمت قطعتين بفتحة .70م
  // فوق لوحة الأرقام (.62م، خلوص 4سم/جانب) فاللوحة الغائرة
  // كلها باينة من فوق بدل ما الحافة تخفي أسفلها. +2 quad/
  // عربية = +160 مثلثًا، مموّلة حذف وجه رجوع الفوانيس
  // السفلي (وشه لتحت عند y=.535 لا يُرى من كاميرا فوقه،
  // والجانبان والعلوي باقون) -2 quad/عربية = -160، فالصافي
  // صفر وchunkTris ثابت 120976 بهامش 24 تحت سقف 121000
  // الثابت وdraws ثابتة 61 (نفس openingQuads).
  const parkedBumperNotchHalfW = .35, parkedLampBottomReturns = 0;
  // db: اللوحة رجعت من a=+-2.160 البارزة قدام الإكصدام
  // إلى +-2.125: 1سم قدام وجه المحيط +-2.115 (فلا
  // z-fighting) وغائرة 1سم ورا وش الفوانيس +-2.135 و3سم
  // ورا حافة الإكصدام +-2.155 فتُقرأ راكبة في تجويف من
  // الجنب، والإطار الداكن في الأطلس حولها من قدام.
  // نقل quad موجود + رسم أطلس = صفر مثلثات/draws.
  const parkedPlateA = 2.125, parkedPlateBackingA = 2.115;
  const parkedCabPillarPx = 5, parkedCabEndPillarPx = 7,
    parkedPlateRecessPx = 36; // db: نفس قيم رسم الأطلس فوق
  const parkedPlateUv = [[2 / 256, 192 / 256, 32 / 256, 202 / 256],
    [2 / 256, 181 / 256, 32 / 256, 191 / 256],
    [2 / 256, 129 / 256, 32 / 256, 139 / 256],
    [33 / 256, 129 / 256, 63 / 256, 139 / 256]];
  const parkedPlateDigits = ['731', '208', '964', '517']; // df: 3 أرقام + 3 حروف
  const parkedPlateLetters = [['ن', 'ص', 'ر'], ['ق', 'ا', 'ه'],
    ['س', 'ي', 'ف'], ['ع', 'ي', 'ن']];
  let parkedPlateUvFlips = 0; // df: عربيات كانت نمرتها معكوسة
  // dd: قائم B هندسي بارز 8مم قدام زجاج الكابينة الجانبي
  // (كان رسم أطلس فقط) عند فاصل البابين a=-.12، عرض .08م
  // وارتفاع الكابينة كله .82-1.32، بلون داكن في openingQuads
  // القائم (+0 draws). 2 quad/عربية = +4 مثلثات x40 = +160،
  // مموّلة -240 من دعامات سقف مواقف الميكروباص تحت (طرفاها
  // مدفونان في القائمة/السقف فوجها النهايتين محذوفان)،
  // فالصافي -80 وchunkTris 120976-80=120896 بهامش 104 تحت
  // سقف 121000 الثابت بلا رفعه، draws ثابتة 61.
  const parkedBPillarA = -.12, parkedBPillarHalfW = .04,
    parkedBPillarO = .798, parkedBPillarY = [.82, 1.32];
  // de: قائما A/C هندسيان بارزان 8مم قدام زجاج الكابينة
  // الجانبي (كانا رسم أطلس فقط بعد dd) بنفس لون/ارتفاع B:
  // A عرض .10م عند a=.80..90 منطبق على حافة الكابينة
  // الأمامية، وC أعرض .14م عند a=-1.10..-.96 منطبق على
  // الحافة الخلفية كقائم C الحقيقي، في openingQuads القائم
  // (+0 draws). 4 quads/عربية = +8 مثلثات x40 = +320،
  // مموّلة -300 من سطوح قوائم إطار زجاج ظهر المواقف تحت
  // (غطاء 7سم عند y2.42 فوق العارضة العليا 2.415 بـ5مم
  // فقط، خسارة معلنة من فوق مباشرة كسابقة co)، فالصافي
  // +20 وchunkTris 120896+20=120916 بهامش 84 تحت سقف
  // 121000 الثابت بلا رفعه، draws ثابتة 61.
  // dg: قائم A بقى مائلًا كميل البربريز: قاعدته عند حافة
  // الكابينة الأمامية a=.80..90 (y.82 على الكبوت/الجسم)
  // وقمته راجعة .30م لورا a=.50..60 عند السقف (y1.32 تحت
  // لوح السقف a لحد .975) = ميل ~31° من العمودي. نفس
  // quad de بنفس عدد الرؤوس: صفر مثلثات/draws جديدة،
  // chunkTris ثابت 120916/121000 هامش 84 والسقف لا يُرفع.
  // عيب معلن: زجاج الجنب مستطيل فمثلث زجاج صغير قدام
  // القائم المائل عند القمة (يقرأ كربع شباك)، والبربريز
  // الأمامي لسه عموديًا في صندوق الكابينة.
  const parkedAPillarA = .85, parkedAPillarHalfW = .05,
    parkedAPillarTopA = .55, parkedAPillarRake = .30,
    parkedCPillarA = -1.03, parkedCPillarHalfW = .07;
  const parkedSillA = [-.98, .72], parkedSillY = [.29, .35];
  const parkedSillUv = [2 / 256, 203 / 256, 62 / 256, 209 / 256];
  const parkedWheelUv = [36 / 256, 186 / 256, 60 / 256, 210 / 256];
  const parkedCabSideUv = [2 / 256, 162 / 256, 62 / 256, 180 / 256];
  const parkedCabEndUv = [2 / 256, 140 / 256, 62 / 256, 158 / 256];
  {
    const glass = new THREE.Color(0x14202b);
    const tyre = [0.05, 0.05, 0.06], shade = [0.08, 0.08, 0.09];
    for (const [carIdx, car] of planParkedCars(plan.entrances).entries()) {
      const v = car.axis === 'v';
      const body = new THREE.Color(car.color);
      const bc = [body.r, body.g, body.b];
      const pc = parkedPanelTint(bc); // cu: محيط بلون الجسم
      // P(along, across, y): نقطة محلية على العربية، المقدمة
      // عند +dir على المحور
      const P = (a, o, y) => v
        ? [car.x + o, y, car.z + a * car.dir]
        : [car.x + a * car.dir, y, car.z + o];
      pushTrim(v ? M(car.x, .55, car.z, 1.75, .55, 4.2)
        : M(car.x, .55, car.z, 4.2, .55, 1.75), body);
      // cm: كابينة 4 جوانب quads بدل صندوق trim: سطحها
      // (y=1.32) محجوب كليًا بـquad السقف الأوسع عند 1.33
      // وبطنها محذوف أصلًا، فحذف السطح -2 مثلث/عربية صفر
      // خسارة مرئية. نفس الأركان/اللون (a -1.1..9، o +-.79،
      // y .82-1.32) في openingQuads القائم.
      const gc = [.96, .97, .98]; // cs: ألوان زجاج الأطلس حقيقية
      const fn = v ? [0, 0, car.dir] : [car.dir, 0, 0];
      const rn = v ? [0, 0, -car.dir] : [-car.dir, 0, 0];
      openingQuads.push(
        [P(.9, .79, .82), P(.9, -.79, .82), P(.9, -.79, 1.32),
         P(.9, .79, 1.32), gc, fn],
        [P(-1.1, -.79, .82), P(-1.1, .79, .82), P(-1.1, .79, 1.32),
         P(-1.1, -.79, 1.32), gc, rn]);
      openingQuads[openingQuads.length - 2].uv = parkedCabEndUv;
      openingQuads[openingQuads.length - 1].uv = parkedCabEndUv;
      for (const o of [-.79, .79]) { openingQuads.push(
        [P(-1.1, o, .82), P(.9, o, .82), P(.9, o, 1.32),
         P(-1.1, o, 1.32), gc,
         v ? [Math.sign(o), 0, 0] : [0, 0, Math.sign(o)]]);
        openingQuads[openingQuads.length - 1].uv = parkedCabSideUv; }
      for (const o of [-parkedBPillarO, parkedBPillarO]) { // dd قائم B بارز
        openingQuads.push(
          [P(parkedBPillarA - parkedBPillarHalfW, o, parkedBPillarY[0]),
           P(parkedBPillarA + parkedBPillarHalfW, o, parkedBPillarY[0]),
           P(parkedBPillarA + parkedBPillarHalfW, o, parkedBPillarY[1]),
           P(parkedBPillarA - parkedBPillarHalfW, o, parkedBPillarY[1]),
           [.05, .05, .06],
           v ? [Math.sign(o), 0, 0] : [0, 0, Math.sign(o)]]); }
      for (const o of [-parkedBPillarO, parkedBPillarO]) { // de/dg
        const sn = v ? [Math.sign(o), 0, 0] : [0, 0, Math.sign(o)];
        openingQuads.push( // dg: A مائل، قمة راجعة .30م
          [P(parkedAPillarA - parkedAPillarHalfW, o, parkedBPillarY[0]),
           P(parkedAPillarA + parkedAPillarHalfW, o, parkedBPillarY[0]),
           P(parkedAPillarTopA + parkedAPillarHalfW, o, parkedBPillarY[1]),
           P(parkedAPillarTopA - parkedAPillarHalfW, o, parkedBPillarY[1]),
           [.05, .05, .06], sn],
          [P(parkedCPillarA - parkedCPillarHalfW, o, parkedBPillarY[0]),
           P(parkedCPillarA + parkedCPillarHalfW, o, parkedBPillarY[0]),
           P(parkedCPillarA + parkedCPillarHalfW, o, parkedBPillarY[1]),
           P(parkedCPillarA - parkedCPillarHalfW, o, parkedBPillarY[1]),
           [.05, .05, .06], sn]); }
      openingQuads.push(
        [P(-1.175, -.84, 1.33), P(.975, -.84, 1.33),
         P(.975, .84, 1.33), P(-1.175, .84, 1.33), bc, [0, 1, 0]],
        [P(-2.2, -.98, .022), P(2.2, -.98, .022),
         P(2.2, .98, .022), P(-2.2, .98, .022), shade, [0, 1, 0]]);
      // ck: لوحة معدنية خلفية بيضاء .46x.17م على وجه المؤخرة
      // (a=-2.11، y .38-.55) quad واحد = +2 مثلث/عربية،
      // مموّلة بجدار بحري -20 وأقفال شيش -12 وأعمدة شماسي -36.
      const pn = v ? [0, 0, -car.dir] : [-car.dir, 0, 0];
      openingQuads.push( // cw: محيط مؤخرة سفلي مصبوغ بلون الجسم
        [P(-2.115, -parkedPanelW / 2, parkedSurroundY[0]),
         P(-2.115, parkedPanelW / 2, parkedSurroundY[0]),
         P(-2.115, parkedPanelW / 2, parkedSurroundY[1]),
         P(-2.115, -parkedPanelW / 2, parkedSurroundY[1]),
         pc, pn]);
      openingQuads[openingQuads.length - 1].uv = parkedRearSurroundUv;
      openingQuads.push( // cx: وش فوانيس خلفية بارز 3سم غير مصبوغ
        [P(-parkedLampFaceA, -parkedPanelW / 2, parkedLampBandY[0]),
         P(-parkedLampFaceA, parkedPanelW / 2, parkedLampBandY[0]),
         P(-parkedLampFaceA, parkedPanelW / 2, parkedLampBandY[1]),
         P(-parkedLampFaceA, -parkedPanelW / 2, parkedLampBandY[1]),
         [1, 1, 1], pn]);
      openingQuads[openingQuads.length - 1].uv = parkedRearLampUv;
      { // cx: حواف رجوع هيكل الفانوس الخلفي (علوي/سفلي/جانبان)
        const hw = parkedPanelW / 2, y0 = parkedLampBandY[0],
          y1 = parkedLampBandY[1], top = pc,
          dark = bc.map(c => c * .8); // cy: بلون الجسم
        openingQuads.push( // dc: بلا وجه سفلي (تمويل فتحة الإكصدام)
          [P(-2.115, hw, y1), P(-parkedLampFaceA, hw, y1),
           P(-parkedLampFaceA, -hw, y1), P(-2.115, -hw, y1), top, [0, 1, 0]]);
        for (const o of [-hw, hw]) openingQuads.push(
          [P(-2.115, o, y0), P(-parkedLampFaceA, o, y0),
           P(-parkedLampFaceA, o, y1), P(-2.115, o, y1), dark,
           v ? [Math.sign(o), 0, 0] : [0, 0, Math.sign(o)]]); }
      for (const [o0, o1] of [[-parkedPanelW / 2, -parkedBumperNotchHalfW],
          [parkedBumperNotchHalfW, parkedPanelW / 2]])
        openingQuads.push( // dc: قطعة إكصدام خلفية بفتحة فوق اللوحة
          [P(-2.115, o1, parkedBumperTopY),
           P(-parkedBumperLedgeA, o1, parkedBumperTopY),
           P(-parkedBumperLedgeA, o0, parkedBumperTopY),
           P(-2.115, o0, parkedBumperTopY),
           [.20, .22, .25], [0, 1, 0]]);
      // cl: لوحة أمامية بيضاء بنفس مقاس الخلفية على وجه
      // المقدمة (a=+2.11) + مرايتان جانبيتان داكنتان .12x.14م
      // عند قائم الكابينة الأمامي (a=.82، o=+-.93، وجههما
      // للخلف كزجاج مراية يُقرأ من ورا العربية) = +6 مثلثات/
      // عربية x40 = +240، مموّلة بجوانب أعمدة لافتات الشوارع
      // (-200) والمطبات (-40) تحت، فchunkTris ثابت بهامش 24.
      openingQuads.push( // cw: محيط مقدمة سفلي مصبوغ بلون الجسم
        [P(2.115, parkedPanelW / 2, parkedSurroundY[0]),
         P(2.115, -parkedPanelW / 2, parkedSurroundY[0]),
         P(2.115, -parkedPanelW / 2, parkedSurroundY[1]),
         P(2.115, parkedPanelW / 2, parkedSurroundY[1]),
         pc, v ? [0, 0, car.dir] : [car.dir, 0, 0]]);
      openingQuads[openingQuads.length - 1].uv = parkedFrontSurroundUv;
      openingQuads.push( // cx: وش كشافات/إشارات بارز 3سم غير مصبوغ
        [P(parkedLampFaceA, parkedPanelW / 2, parkedLampBandY[0]),
         P(parkedLampFaceA, -parkedPanelW / 2, parkedLampBandY[0]),
         P(parkedLampFaceA, -parkedPanelW / 2, parkedLampBandY[1]),
         P(parkedLampFaceA, parkedPanelW / 2, parkedLampBandY[1]),
         [1, 1, 1], v ? [0, 0, car.dir] : [car.dir, 0, 0]]);
      openingQuads[openingQuads.length - 1].uv = parkedFrontLampUv;
      { // cx: حواف رجوع هيكل الكشافات (علوي/سفلي/جانبان)
        const hw = parkedPanelW / 2, y0 = parkedLampBandY[0],
          y1 = parkedLampBandY[1], top = pc,
          dark = bc.map(c => c * .8); // cy: بلون الجسم
        openingQuads.push( // dc: بلا وجه سفلي (تمويل فتحة الإكصدام)
          [P(2.115, -hw, y1), P(parkedLampFaceA, -hw, y1),
           P(parkedLampFaceA, hw, y1), P(2.115, hw, y1), top, [0, 1, 0]]);
        for (const o of [-hw, hw]) openingQuads.push(
          [P(parkedLampFaceA, o, y0), P(2.115, o, y0),
           P(2.115, o, y1), P(parkedLampFaceA, o, y1), dark,
           v ? [Math.sign(o), 0, 0] : [0, 0, Math.sign(o)]]); }
      for (const [o0, o1] of [[-parkedPanelW / 2, -parkedBumperNotchHalfW],
          [parkedBumperNotchHalfW, parkedPanelW / 2]])
        openingQuads.push( // dc: قطعة إكصدام أمامية بفتحة فوق اللوحة
          [P(2.115, o0, parkedBumperTopY),
           P(parkedBumperLedgeA, o0, parkedBumperTopY),
           P(parkedBumperLedgeA, o1, parkedBumperTopY),
           P(2.115, o1, parkedBumperTopY),
           [.20, .22, .25], [0, 1, 0]]);
      // ct: لوحتا أرقام بتنويعة العربية (نفس الرقم قدام/ورا)
      // df: P لا يعكس o مع dir فالنمرة كانت معكوسة على 14/40
      // عربية (axis/dir معينة)؛ قلب u شرطيًا لتلك الفئة فقط
      // فتُقرأ الحروف والأرقام صح قدام وورا، صفر مثلثات/draws.
      const plateUvBase = parkedPlateUv[carIdx % 4];
      const plateFlip = v === (car.dir === 1);
      if (plateFlip) parkedPlateUvFlips++;
      const plateUv = plateFlip
        ? [plateUvBase[2], plateUvBase[1], plateUvBase[0], plateUvBase[3]]
        : plateUvBase;
      openingQuads.push( // cw: لوحة قدام وجه الإكصدام البارز
        [P(-parkedPlateA, -parkedPlateW / 2, parkedPlateY[0]),
         P(-parkedPlateA, parkedPlateW / 2, parkedPlateY[0]),
         P(-parkedPlateA, parkedPlateW / 2, parkedPlateY[1]),
         P(-parkedPlateA, -parkedPlateW / 2, parkedPlateY[1]), [.98, .98, .98], pn],
        [P(parkedPlateA, parkedPlateW / 2, parkedPlateY[0]),
         P(parkedPlateA, -parkedPlateW / 2, parkedPlateY[0]),
         P(parkedPlateA, -parkedPlateW / 2, parkedPlateY[1]),
         P(parkedPlateA, parkedPlateW / 2, parkedPlateY[1]), [.98, .98, .98],
         v ? [0, 0, car.dir] : [car.dir, 0, 0]]);
      openingQuads[openingQuads.length - 2].uv = plateUv;
      openingQuads[openingQuads.length - 1].uv = plateUv;
      for (const o of [-parkedMirrorO, parkedMirrorO]) {
        openingQuads.push(
          [P(.82, o - parkedMirrorW / 2, parkedMirrorY[0]),
           P(.82, o + parkedMirrorW / 2, parkedMirrorY[0]),
           P(.82, o + parkedMirrorW / 2, parkedMirrorY[1]),
           P(.82, o - parkedMirrorW / 2, parkedMirrorY[1]),
           [.92, .95, .97], pn]); // cr: لون شبه أبيض فألوان هيكل الأطلس حقيقية
        openingQuads[openingQuads.length - 1].uv = parkedMirrorUv; }
      // cn (نقد توحة seq1537: مرايات عائمة بلا ذراع/هيكل
      // ومقابض أبواب غائبة): ذراع مراية .08x.06م عند
      // a=.82 تصل حافة المراية الداخلية o=+-.87 بجسم
      // الكابينة (cp: يمتد 5سم جواها، y .99-1.05 في منتصف
      // المراية .95-1.09) بلون أفتح قليلًا فيُقرأ الوصل،
      // ومقبضا بابين لكل جانب .22x.06م على وجه الجسم
      // o=+-.885 (1سم قدام وجهه .875 كالعجلات) عند
      // a=.01/-.85 (cp: الحافة الخلفية لكل باب)
      // وy .70-.76 تحت حافة الكابينة. 6 quads = +12
      // مثلثًا/عربية x40 = +480، مموّلة أسطح أعمدة
      // وقوائم واجهات محلات مدفونة -560 فوق فالصافي -80.
      for (const s of [-1, 1]) { // cr: قاعدة عريضة عند الكابينة تضيق للمراية
        openingQuads.push(
          [P(.82, s * parkedMirrorArmInner, parkedMirrorArmBaseY[0]),
           P(.82, s * parkedMirrorArmOuter, parkedMirrorArmY[0]),
           P(.82, s * parkedMirrorArmOuter, parkedMirrorArmY[1]),
           P(.82, s * parkedMirrorArmInner, parkedMirrorArmBaseY[1]),
           [.92, .92, .92], pn]);
        openingQuads[openingQuads.length - 1].uv = parkedMirrorArmUv; }
      for (const o of [-.885, .885]) {
        const n = v ? [Math.sign(o), 0, 0] : [0, 0, Math.sign(o)];
        for (const a of parkedHandleA) openingQuads.push(
          [P(a - .11, o, .70), P(a + .11, o, .70),
           P(a + .11, o, .76), P(a - .11, o, .76),
           [.08, .08, .09], n]);
        // co: خطوط فواصل أبواب رأسية داكنة .03م عرضًا
        // y .32-.82 على وجه الجسم o=+-.885 (نفس مستوى
        // المقابض/العجلات): حافة الباب الأمامي a=.72
        // والفاصل بين البابين a=-.12 وحافة الباب الخلفي
        // a=-.98 تحت أركان الكابينة (-1.1..9) فتُقرأ
        // بابان لكل جانب لا صندوق سادة. 6 quads = +12
        // مثلثًا/عربية x40 = +480، مموّلة -360 وجوه مواقف
        // مدفونة تحت + هامش cn ‏144 فالصافي +120.
        for (const a of parkedDoorSeamA) openingQuads.push( // -.98 بره مدى العجلة الخلفية فلا يختفي خلفها
          [P(a - .015, o, .32), P(a + .015, o, .32),
           P(a + .015, o, .82), P(a - .015, o, .82),
           [.07, .07, .08], n]);
      }
      // cs: خط عتبة باب لكل جانب تحت البابين (مموّل فوق)
      for (const o of [-.888, .888]) { const n = v ? [Math.sign(o), 0, 0]
          : [0, 0, Math.sign(o)];
        openingQuads.push(
          [P(parkedSillA[0], o, parkedSillY[0]),
           P(parkedSillA[1], o, parkedSillY[0]),
           P(parkedSillA[1], o, parkedSillY[1]),
           P(parkedSillA[0], o, parkedSillY[1]),
           [.96, .96, .96], n]);
        openingQuads[openingQuads.length - 1].uv = parkedSillUv; }
      for (const a of [-1.35, 1.35]) for (const o of [-.885, .885]) {
        const n = v ? [Math.sign(o), 0, 0] : [0, 0, Math.sign(o)];
        openingQuads.push(
          [P(a - .31, o, 0), P(a + .31, o, 0),
           P(a + .31, o, .62), P(a - .31, o, .62), [.96, .96, .96], n]);
        openingQuads[openingQuads.length - 1].uv = parkedWheelUv; // cs جنط
      }
      for (const a of [-1.35, 1.35]) for (const sgn of [-1, 1]) {
        const o = sgn * parkedArchO;
        const n = v ? [sgn, 0, 0] : [0, 0, sgn];
        const dark = [.07, .07, .08];
        const hw = parkedArchHalfW, lw = parkedArchLegW;
        openingQuads.push( // da: شريط القوس العلوي فوق العجلة
          [P(a - hw, o, parkedArchTopY[0]), P(a + hw, o, parkedArchTopY[0]),
           P(a + hw, o, parkedArchTopY[1]), P(a - hw, o, parkedArchTopY[1]),
           dark, n]);
        for (const e of [-1, 1]) { // da: ساقا القوس على جانبي العجلة
          const a0 = a + e * (hw - lw), a1 = a + e * hw;
          openingQuads.push(
            [P(Math.min(a0, a1), o, parkedArchLegY[0]),
             P(Math.max(a0, a1), o, parkedArchLegY[0]),
             P(Math.max(a0, a1), o, parkedArchLegY[1]),
             P(Math.min(a0, a1), o, parkedArchLegY[1]), dark, n]);
        }
      }
      parkedCars++;
    }
  }

  // أعمدة وظهرا لافتات أسماء الشوارع (bm+bo+br+bs+bt) في trim
  // القائم: +0 draw calls. 5 صناديق/عمود × 100 = 500: قاعدة
  // خرسانية .52×.30×.52 فوق بلاطة الرصيف (.18..48م؛ bt
  // كبّرتها من .34×.18 بعد مراجعة توحة seq1288 إنها بالكاد
  // تُرى، بنفس عدد الصناديق فصفر مثلثات جديدة)، عمود مجلفن
  // 2.97م بمستوى قمة الإطار (bw)، ظهرا لوحتين متعامدتين بإطار أبيض 2سم/جهة (bv،
  // سمك .05م فوجها القراءة عند ±.035 لا يطفوان والعمود
  // يخترقهما)، وطوق دعم مجلفن فاتح .54×.20×.54 تحت اللوحتين
  // قمته عند حد الإطار السفلي 2.43 وقاعه 2.23 (bw seq1325).
  // بلا مصدّمات (ركن رصيف بره الأسفلت).
  for (const sg of planStreetNameSigns()) {
    const galv = new THREE.Color(0x8a9299);
    const conc = new THREE.Color(0x9a958c); // bw: خرسانة فاتحة تُقرأ قاعدة تثبيت فوق البلاطة لا صندوق بني (seq1325)
    const rim = new THREE.Color(0xf4f1e6); // bu: إطار أبيض عاكس حول اللوحة الزرقاء
    const clamp = new THREE.Color(0xaeb8bf); // bw: طوق مجلفن فاتح يُقرأ من الأمام لا شق داكن (seq1325)
    const B = (x, y, z, sx, sy, sz, color) => {
      pushTrim(M(x, y, z, sx, sy, sz), color); streetNameBoxes++; };
    B(sg.x, .33, sg.z, sg.baseHalfX * 2, .3, sg.baseHalfZ * 2, conc); // قاعدة خرسانية فوق البلاطة، بصمتها baseHalfX/Z في البيانات (bx؛ ca نحيفة .18 عند البنزينة)
    // cl: عمود اللافتة جوانب quads بنفس الموضع/المقاس/اللون
    // (8 بدل 10): قمته عند 2.97 منطبقة على قمة إطاري اللوحتين
    // وداخلهما فلا تُرى، وقاعه داخل القاعدة الخرسانية؛
    // 100 عمود = -200 تموّل لوحات/مرايات cl. الثمن: خامة
    // فتحات وحجب Low عند حد خليتها بدل trim.
    pushSideQuads(sg.x, sg.poleH / 2, sg.z, .12, sg.poleH, .12, 0x8a9299);
    streetNameBoxes++; streetNameQuadBoxes++;
    B(sg.x + sg.plates[0].dx, sg.plateY, sg.z + sg.plates[0].dz, .05, sg.plateH + .04, sg.plateW + .04, rim); // ظهر رأسي بإطار أبيض bv: 2سم/جهة بدل 4
    B(sg.x + sg.plates[1].dx, sg.plateY, sg.z + sg.plates[1].dz, sg.plateW + .04, sg.plateH + .04, .05, rim); // ظهر أفقي بإطار أبيض bv: 2سم/جهة بدل 4
    B(sg.x, sg.plateY - sg.plateH / 2 - .12, sg.z, .54, .2, .54, clamp); // bw: طوق .54×.20 قمته عند حد الإطار السفلي 2.43 وقاعه 2.23 فوق راس المشاة، يلمس قاع اللوحتين المتعامدتين حول العمود
    streetNameSigns++;
  }

  // مواقف الميكروباص في trim القائم نفسه: صفر draw calls جديدة،
  // 15 صندوقًا/موقف × 30 = 450 صندوقًا، بلا مصدّمات (الرصيف
  // نفسه محجوب بحافة الأسفلت عن العربية، والبطل يمر). إحداثيات
  // محلية: u على طول الطريق، v بعيدًا عنه (الموجب = الظهر).
  for (const st of planBusStops()) {
    const steel = new THREE.Color(0x37474f);
    const B = (u, v, y, su, sy, sv, color) => {
      pushTrim(st.axis === 'v'
        ? M(st.x + st.side * v, y, st.z + u, sv, sy, su)
        : M(st.x + u, y, st.z + st.side * v, su, sy, sv), color);
      busStopBoxes++;
    };
    // صندوق قطري في مستوي u-y (bg): دعامات سقف ولمعات زجاج مائلة،
    // في trim القائم نفسه (+0 draw calls). ang ميل خط الصندوق عن
    // محور u، وdepth سمكه في v.
    // dd تمويل مدفون: طرفا دعامة السقف مدفونان (السفلي داخل
    // قائمة الركن u=+-2.8، والعلوي داخل لوح السقف
    // y2.575-2.665) فوجها النهايتين لا يصلهما نظر؛ ترسم
    // أوجهها الطولية الأربعة quads فقط (8 بدل 10 مثلثات،
    // -2/دعامة): 4/موقف x30 = 120 دعامة -240 مثلثًا تموّل
    // قائم B الهندسي للعربيات المركونة (+160) وفائض -80.
    // الثمن المعلن كسوابق BS: خامة فتحات وحجب Low 170م.
    const BR = (u, v, y, len, ang, thick, color, depth = thick) => {
      const col = [color.r ?? 1, color.g ?? 1, color.b ?? 1];
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const W = (lu, lt, dv) => { const uu = u + ca * lu - sa * lt,
          yy = y + sa * lu + ca * lt, vv = v + dv;
        return st.axis === 'v' ? [st.x + st.side * vv, yy, st.z + uu]
          : [st.x + uu, yy, st.z + st.side * vv]; };
      const N = (du, dy) => st.axis === 'v' ? [0, dy, du] : [du, dy, 0];
      const hl = len / 2, ht = thick / 2, hd = depth / 2;
      openingQuads.push(
        [W(-hl, -ht, -hd), W(hl, -ht, -hd), W(hl, ht, -hd),
         W(-hl, ht, -hd), col, st.axis === 'v'
           ? [-st.side, 0, 0] : [0, 0, -st.side]],
        [W(hl, -ht, hd), W(-hl, -ht, hd), W(-hl, ht, hd),
         W(hl, ht, hd), col, st.axis === 'v'
           ? [st.side, 0, 0] : [0, 0, st.side]],
        [W(-hl, ht, -hd), W(hl, ht, -hd), W(hl, ht, hd),
         W(-hl, ht, hd), col, N(-sa, ca)],
        [W(hl, -ht, -hd), W(-hl, -ht, -hd), W(-hl, -ht, hd),
         W(hl, -ht, hd), col, N(sa, -ca)]);
      busStopBoxes++; busStopSideQuadBoxes++; busStopBraceQuadBoxes++;
    };
    // da تمويل مدفون: لمعة ظهر قطرية بلا وجهها الخلفي
    // (v=.7125 قدام زجاج الظهر المعتم .715 فمحجوب/مقلوب):
    // أمامي+حافة علوية+طرفان quads (8 بدل 10): -2x120=-240.
    const BG = (u, v, y, len, ang, thick, color, depth) => {
      const col = [color.r ?? 1, color.g ?? 1, color.b ?? 1];
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const W = (lu, lt, dv) => { const uu = u + ca * lu - sa * lt,
          yy = y + sa * lu + ca * lt, vv = v + dv;
        return st.axis === 'v' ? [st.x + st.side * vv, yy, st.z + uu]
          : [st.x + uu, yy, st.z + st.side * vv]; };
      const N = (du, dy) => st.axis === 'v' ? [0, dy, du] : [du, dy, 0];
      const hl = len / 2, ht = thick / 2, hd = depth / 2;
      openingQuads.push(
        [W(-hl, -ht, -hd), W(hl, -ht, -hd), W(hl, ht, -hd),
         W(-hl, ht, -hd), col, st.axis === 'v'
           ? [-st.side, 0, 0] : [0, 0, -st.side]],
        [W(-hl, ht, -hd), W(hl, ht, -hd), W(hl, ht, hd),
         W(-hl, ht, hd), col, N(-sa, ca)],
        [W(hl, -ht, -hd), W(hl, -ht, hd), W(hl, ht, hd),
         W(hl, ht, -hd), col, N(ca, sa)],
        [W(-hl, -ht, hd), W(-hl, -ht, -hd), W(-hl, ht, -hd),
         W(-hl, ht, hd), col, N(-ca, -sa)]);
      busStopBoxes++; busStopSideQuadBoxes++;
    };
    // 22:45 تمويل مدفون لباب البلكونة: صندوق موقف وجهه
    // المحذوف مدفون كليًا (سطح داخل ما فوقه أو ظهر منطبق على
    // وجه لوح) يصير 4 quads بنفس الأركان واللون في خلايا
    // الفتحات القائمة (8 بدل 10 مثلثات، صفر draws)، كسوابق
    // pushSideQuads. الثمن المعلن: خامة الفتحات (لمعة أحدّ)
    // وحجب Low عند حد خليتها 170م بدل trim 190م. الظل
    // والتصادم بلا تغيير (الطرفان يستقبلان فقط، ولا مصدّمات
    // للمواقف أصلًا). المحوَّل هنا 12/موقف = 360 صندوقًا
    // -720 مثلثًا: قوائم سقف 120 + قوائم مقعد 120 + دعامتا
    // مسند 60 (سطحها مدفون) + شريحتا ظهر مقعد 60 (ظهرها
    // منطبق على وجه لوح الظهر، dropBack). يبقى من احتياطي
    // المواقف الموثق 840-720=120 (إعلان/لوحة اسم) غير مصروف.
    const BS = (u, v, y, su, sy, sv, color, dropBack = false,
      dropEnds = false, faces = null) => { // cx/da: أوجه مدفونة
      const col = [color.r ?? 1, color.g ?? 1, color.b ?? 1];
      const W = (uu, vv, yy) => st.axis === 'v'
        ? [st.x + st.side * vv, yy, st.z + uu]
        : [st.x + uu, yy, st.z + st.side * vv];
      const D = (du, dv) => st.axis === 'v'
        ? [st.side * dv, 0, du] : [du, 0, st.side * dv];
      const u0 = u - su / 2, u1 = u + su / 2, v0 = v - sv / 2,
        v1 = v + sv / 2, y0 = y - sy / 2, y1 = y + sy / 2;
      const front = [W(u0, v0, y0), W(u1, v0, y0), W(u1, v0, y1),
        W(u0, v0, y1), col, D(0, -1)];
      const back = [W(u1, v1, y0), W(u0, v1, y0), W(u0, v1, y1),
        W(u1, v1, y1), col, D(0, 1)];
      const endP = [W(u1, v0, y0), W(u1, v1, y0), W(u1, v1, y1),
        W(u1, v0, y1), col, D(1, 0)];
      const endM = [W(u0, v1, y0), W(u0, v0, y0), W(u0, v0, y1),
        W(u0, v1, y1), col, D(-1, 0)];
      const top = [W(u0, v0, y1), W(u1, v0, y1), W(u1, v1, y1),
        W(u0, v1, y1), col, [0, 1, 0]];
      const bottom = [W(u0, v1, y0), W(u1, v1, y0), W(u1, v0, y0),
        W(u0, v0, y0), col, [0, -1, 0]]; // dm: حافة سفلية
      // da: ends=الوجهان الكبيران فقط (زجاج جانبي، 4 مثلثات)،
      // fbt=أمامي+خلفي+سطح (زجاج ظهر، 6)، dropEndP/M=حذف وجه
      // نهاية واحد مدفون مع السطح (لمعة جانبية، 8).
      if (faces === 'front') { // ds: وجه أمامي فقط (عين راكب مسطحة)
        openingQuads.push(front);
        busStopFrontQuadBoxes++; busStopBoxes++; return; }
      else if (faces === 'fb') { // dn: أمامي+خلفي فقط (سطح مدفون تحت سقف/عارضة)
        openingQuads.push(front, back);
        busStopEndQuadBoxes++; busStopFbQuadBoxes++; busStopBoxes++; return; }
      else if (faces === 'sidesTopCap') { // dp seq1825: غطاء مغلق ببطن وحافة تنقيط
        // كان وجهًا علويًا واحدًا 160x80مم ببروز10مم فمن تحت
        // البروز فراغ. صار لوحًا مغلقًا 240x160مم (بروز50مم
        // حول عمود140x60) سمكه50مم: سطح y3.98 وبطن سفلي
        // داكن y3.93 وتنورة تنقيط رأسية 50مم بالأوجه
        // الأربعة، فتُقرأ الحافة من مستوى نظر اللاعب.
        // +5 quads/موقف=+300 مثلث مموّلة تحت (سطح رأس
        // راكب مدفون في الشعر -150 ووجها حزامي لوحة الاسم
        // المدفونان -240) فالصافي -90 وchunkTris
        // 120976->120886 بهامش114
        // تحت سقف121000 الثابت وصفر draws (openingQuads).
        const cu0 = u0 - .05, cu1 = u1 + .05, cv0 = v0 - .05,
          cv1 = v1 + .05, yb = y1 - .05;
        const capC = [21 / 255, 101 / 255, 192 / 255];
        const underC = [13 / 255, 71 / 255, 161 / 255];
        openingQuads.push(front, endP, endM, back,
          [W(cu0, cv0, y1), W(cu1, cv0, y1), W(cu1, cv1, y1),
            W(cu0, cv1, y1), capC, [0, 1, 0]],
          [W(cu0, cv1, yb), W(cu1, cv1, yb), W(cu1, cv0, yb),
            W(cu0, cv0, yb), underC, [0, -1, 0]],
          [W(cu0, cv0, yb), W(cu1, cv0, yb), W(cu1, cv0, y1),
            W(cu0, cv0, y1), capC, D(0, -1)],
          [W(cu1, cv1, yb), W(cu0, cv1, yb), W(cu0, cv1, y1),
            W(cu1, cv1, y1), capC, D(0, 1)],
          [W(cu1, cv0, yb), W(cu1, cv1, yb), W(cu1, cv1, y1),
            W(cu1, cv0, y1), capC, D(1, 0)],
          [W(cu0, cv1, yb), W(cu0, cv0, yb), W(cu0, cv0, y1),
            W(cu0, cv1, y1), capC, D(-1, 0)]);
        busPoleCapQuads += 5;
        busStopBoxes++; return; }
      else if (faces === 'endsTop') { // dm: طرفان+سطح (أمامي مدفون)
        openingQuads.push(endP, endM, top);
        busStopEndQuadBoxes++; busStopBoxes++; return; }
      else if (faces === 'backEndsTopBottom') { // dm: ظهر+طرفان+علوية+سفلية
        openingQuads.push(back, endP, endM, top, bottom);
        busStopBoxes++; return; }
      else if (faces === 'backEndsTop') { // dp: ظهر+طرفان+سطح (أمامي مدفون)
        openingQuads.push(back, endP, endM, top);
        busStopBoxes++; busStopSideQuadBoxes++; return; }
      else if (faces === 'frontEnds') { // de: أمامي+طرفان بلا سطح
        openingQuads.push(front, endP, endM);
        busStopEndQuadBoxes++; busStopBoxes++; return; }
      else if (faces === 'ends') { openingQuads.push(endP, endM);
        busStopEndQuadBoxes++; }
      else if (faces === 'fbt') { openingQuads.push(front, back, top);
        busStopEndQuadBoxes++; busStopBoxes++; return; }
      else if (faces === 'dropEndP' || faces === 'dropEndM')
        openingQuads.push(front, back, top,
          faces === 'dropEndP' ? endM : endP);
      else if (dropEnds) { openingQuads.push(front, dropBack ? top : back);
        busStopEndQuadBoxes++; } // cx: وجهان فقط (4 مثلثات)
      else openingQuads.push(front, endP, endM, dropBack ? top : back);
      busStopBoxes++; busStopSideQuadBoxes++;
    };
    // cw تمويل مدفون: عارضة جانب موقف طولها على v ونهايتاها
    // عند v=+-.75 داخل حجم قائمتي الركن (u=+-2.8+-.065،
    // v=+-.74+-.065، y0-2.62) فوجها النهايتين لا يصلهما نظر
    // من أي زاوية؛ ترسم وجهيها الطوليين وسطحها quads فقط
    // (6 بدل 10 مثلثات، -4/عارضة) بنفس الأركان واللون.
    // المحوَّل عارضتا إطار الزجاج الجانبي العلوي/السفلي
    // (y .52/2.38) عند الطرفين = 4/موقف x30 = 120 عارضة
    // -480 مثلثًا تموّل فصل فوانيس العربيات المركونة cw.
    // الثمن المعلن كسوابق BS: خامة فتحات وحجب Low 170م.
    // العارضة الوسطى y1.45 اتصرفت في cx بنفس التحويل
    // (-240) لعمق فوانيس العربيات المركونة.
    const BE = (u, v, y, su, sy, sv, color) => {
      const col = [color.r ?? 1, color.g ?? 1, color.b ?? 1];
      const W = (uu, vv, yy) => st.axis === 'v'
        ? [st.x + st.side * vv, yy, st.z + uu]
        : [st.x + uu, yy, st.z + st.side * vv];
      const D = (du, dv) => st.axis === 'v'
        ? [st.side * dv, 0, du] : [du, 0, st.side * dv];
      const u0 = u - su / 2, u1 = u + su / 2, v0 = v - sv / 2,
        v1 = v + sv / 2, y0 = y - sy / 2, y1 = y + sy / 2;
      openingQuads.push(
        [W(u1, v0, y0), W(u1, v1, y0), W(u1, v1, y1), W(u1, v0, y1), col, D(1, 0)],
        [W(u0, v1, y0), W(u0, v0, y0), W(u0, v0, y1), W(u0, v1, y1), col, D(-1, 0)],
        [W(u0, v0, y1), W(u1, v0, y1), W(u1, v1, y1), W(u0, v1, y1), col, [0, 1, 0]]);
      busStopBoxes++; busStopEndQuadBoxes++;
    };
    for (const u of [-2.8, 2.8]) for (const v of [-.74, .74]) {
      BS(u, v, 1.31, .13, 2.62, .13, steel); // 4 قوائم سقف واصلة للأرض، سطحها 2.62 داخل السقف 2.575..2.665 (22:45 مدفون)
      // bs تمويل مدفون: قاعدة القائمة المعدنية (.3×.06×.3 عند
      // y0...06م) كانت كلها داخل بلاطة رصيف البلوك (سطحها
      // .18م) في المواقف الثلاثين، فحذف 120 صندوقًا -1200
      // مثلث chunk/Low بصفر تغيير مرئي يموّل قواعد/قمم
      // لافتات أسماء الشوارع (bs) دون رفع سقف 121k.
    }
    B(0, 0, st.roofY, 6.4, .09, 1.9, new THREE.Color(0x2e7d6b)); // سقف أخضر
    BS(0, -.86, st.roofY - .16, 6.4, .34, .06,
      new THREE.Color(0xf4efe2)); // حافة بيضاء؛ سطحها 2.63 داخل لوح السقف 2.575..2.665 فمحذوف (cd مدفون -60)
    // دعامات قطرية لطرفي السقف (bg): من القائمة (u=\u00b12.8،
    // y1.85) لطرف السقف الكريمي (u=\u00b13.18، y2.60) أمامًا
    // وخلفًا، فلا طرف عائم بره القوائم.
    for (const us of [-1, 1]) for (const v of [-.74, .74])
      BR(us * 2.99, v, 2.22, .86, us * 1.1, .09, steel);
    // da تمويل مدفون: طرفا زجاج الظهر (u=+-2.8) داخل قائمتي
    // الركن فأمامي+خلفي فقط (4 بدل 10): dn سطحه y2.40
    // تحت عارضة الإطار العليا (2.345..2.415) ولوح السقف
    // (2.575..2.665، v+-.95) فلا يصله نظر من فوق ولا من
    // خلف؛ حذفه -2x30=-60 يموّل غطاء قمة عمود اليافطة
    // +60 تحت فchunkTris ثابت بهامش 24 والسقف لا يُرفع.
    BS(0, .74, 1.45, 5.6, 1.9, .05, new THREE.Color(0x7fb3b0),
      false, false, 'fb'); // ظهر زجاجي
    // 00:30 تمويل مدفون لبطن دورَي2/3: سطح لوح الزجاج
    // الجانبي y=2.40 داخل عارضة إطاره العليا (y2.345..2.415،
    // u+-.035 حول اللوح +-.025، v+-.75 منطبقة) فلا يصله
    // نظر؛ تحويله BS (أمامي+ظهر+طرفان، 8 بدل 10) يوفر
    // -2/لوح: 60 لوحًا = -120 مثلث chunk/Low بصفر تغيير
    // مرئي، بنفس ثمن 22:45 المعلن (خامة فتحات وحجب 170م).
    // da تمويل مدفون: وجهَا نهاية الزجاج الجانبي (v=+-.75)
    // داخل قائمتي الركن فالوجهان الكبيران فقط (4 بدل 8):
    // -4x60=-240.
    for (const u of [-2.8, 2.8])
      BS(u, 0, 1.45, .05, 1.9, 1.5, new THREE.Color(0x9fc6c2),
        false, false, 'ends'); // جانبان
    // إطارات زجاج (be): قوائم رأسية وأفقية معدنية تقسّم الظهر
    // لثماني خانات + لمعات انعكاس فاتحة مائلة القراءة على الوجه
    // الأمامي، فلا يعود سطحًا تركوازيًا مسطحًا واحدًا.
    // 23:15 تمويل مدفون لكوبنج السور: ظهر إطارات زجاج
    // الموقف عند v=.755 داخل حجم لوح الظهر الزجاجي
    // (.715..765م، y.5..2.4، |u|<=2.8) فلا يصله نظر من
    // خلف (وجه اللوح الخلفي .765 يحجبه) ولا من أمام
    // (وجه الإطار الأمامي .685 يحجبه)؛ الشريطا 2سم فوق/
    // تحت اللوح عند طرفي القوائم خلف العارضة الأفقية
    // العليا/السفلى بنفس العمق. تحويلها BS بـdropBack
    // (أمامي+طرفان+سطح، 8 بدل 10) يوفر -2/صندوق:
    // قوائم 5×30=150 (-300) وعوارض 3×30=90 (-180) =
    // -480 مثلث chunk/Low بصفر تغيير مرئي، بنفس ثمن
    // 22:45 المعلن (خامة فتحات وحجب Low 170م بدل 190).
    for (const u of [-2.8, -1.4, 0, 1.4, 2.8]) {
      // de تمويل: سطح القائمة y2.42 فوق عارضة الإطار العليا
      // (2.345..2.415) بـ5مم فقط فغطاؤها 7سم لا يُرى إلا من
      // فوق مباشرة؛ أمامي+طرفان فقط (6 بدل 8 مثلثات):
      // 150 قائمة = -300 تموّل قائمي A/C للعربيات المركونة.
      BS(u, .72, 1.45, .07, 1.94, .07, steel, true, false,
        'frontEnds');
      busStopGlassFrameQuadBoxes++; }
    for (const y of [.52, 1.45, 2.38]) {
      // cx تمويل مدفون (احتياطي cw): نهايتا قضيب إطار زجاج
      // الظهر الأفقي عند u=+-2.835 داخل حجم قائمتي الركن
      // (u=+-2.8+-.065، v=.72 داخل .74+-.065، y داخل
      // 0-2.62) فوجها النهايتين لا يصلهما نظر؛ وجه أمامي
      // وسطح فقط (4 بدل 8 مثلثات): 90 قضيبًا = -360 تموّل
      // عمق فوانيس العربيات المركونة cx. الثمن المعلن
      // كسوابق BS: خامة فتحات وحجب Low 170م بدل trim.
      BS(0, .72, y, 5.67, .07, .07, steel, true, true);
      busStopGlassFrameQuadBoxes++; }
    for (const u of [-2.8, 2.8]) for (const y of [.52, 2.38])
      BE(u, 0, y, .07, .07, 1.5, steel); // cw: نهايتاها داخل قائمتي الركن
    const glint = new THREE.Color(0xe8f4f2);
    // لمعات انعكاس قطرية على الظهر (bg) بدل شرائط رأسية مسطحة
    for (const [u, y] of [[-2.05, 1.95], [-.65, 1.0], [.75, 1.95], [2.1, 1.0]])
      BG(u, .705, y, .85, 1.05, .14, glint, .015); // da: بلا وجه خلفي مدفون
    // زجاج جانبي مؤطر (bg): قائمة وسطى وعارضة وسطى ولمعتان لكل
    // جانب، فالجانب زجاج مقسّم لا لوح فيروزي صامت.
    for (const u of [-2.8, 2.8]) {
      BS(u, 0, 1.45, .07, 1.94, .07, steel); // co: سطحها 2.42 فوق العارضة العليا 2.415 بـ5مم فقط وتحت سقف المظلة، حذف سطحها -2x60=-120 (خسارة معلنة: غطاء 7سم لا يُرى إلا من فوق مباشرة)
      BE(u, 0, 1.45, .07, .07, 1.5, steel); // cx: احتياطي cw الموثق؛ نهايتاها v=+-.75 داخل قائمتي الركن فوجها النهايتين مدفونان (6 بدل 10): 60 عارضة = -240
      const gi = u - Math.sign(u) * .04;
      // da تمويل مدفون: وجه اللمعة الجانبية ناحية الزجاج
      // الجانبي المعتم محجوب/مقلوب فحذفه وحده (8 بدل 10):
      // -2x120=-240.
      const drop = u > 0 ? 'dropEndP' : 'dropEndM';
      BS(gi, -.35, 1.9, .015, .55, .16, glint, false, false, drop);
      BS(gi, .35, 1.0, .015, .55, .16, glint, false, false, drop);
    }
    B(0, .35, .62, 4.6, .08, .55, new THREE.Color(0x8d6e63)); // مقعد خشبي
    BS(0, .62, .95, 4.6, .55, .06, new THREE.Color(0x6d4c41), true); // ظهر المقعد؛ co: ظهره v=.65 خلف زجاج الظهر المعتم v=.715..765 وبكامل ارتفاعه داخل الزجاج y.5-2.4 فمحذوف -2x30=-60
    // قوائم مقعد معدنية ومساند (be): المقعد يقف على الأرض
    // بأربع قوائم، ومسند ذراع عند كل طرف،
    // وشريحتا ظهر أماميتان، فلا لوحان عائمان.
    for (const u of [-2.05, 2.05]) for (const v of [.16, .54])
      BS(u, v, .31, .08, .62, .08, steel); // سطحها .62 داخل لوح المقعد .58..66 (22:45 مدفون)
    // 20:45 تمويل مدفون نظيف لخدّي دور3: العارضة السفلية
    // بين قوائم المقعد كانت y.11-.17م وبصمتها داخل بلاطة
    // رصيف البلوك (سطحها .18م، 7-53م من المحور) في
    // المواقف الثلاثين كلها، فهي محبوسة كليًا داخل جسم
    // معتم ولا تصلها كاميرا؛ حذفها -300 مثلث chunk/Low
    // بصفر تغيير مرئي (كقاعدة لافتة المطب 19:45).
    for (const u of [-2.28, 2.28]) {
      // dh تمويل مدفون: وجه نهاية مسند الذراع الخلفي (v=.66)
      // خلف ظهر المقعد (v=.59..65) ومحجوب من الخلف بزجاج
      // الظهر المعتم (v=.715..765) فلا يصله نظر؛ BS بـdropBack
      // (أمامي+طرفان+سطح، 8 بدل 10): 60 مسندًا = -120 تموّل
      // علم اقتراب الموقف +60 وصافي -60. الثمن المعلن كسوابق
      // BS: خامة فتحات وحجب Low 170م بدل trim، وطرف 1سم خلف
      // ظهر المقعد بلا غطاء نهاية (محجوب بالزجاج من الخلف).
      BS(u, .35, .86, .07, .06, .62, steel, true); // مسند ذراع
      BS(u, .14, .72, .06, .34, .06, steel); // دعامة سطحها .89 منطبق على سطح المسند وبصمتها داخله (22:45 مدفون، يزول z-fighting)
    }
    for (const y of [.82, 1.08])
      BS(0, .575, y, 4.6, .1, .03, new THREE.Color(0x8d6e63), true); // ظهرها v=.59 منطبق على وجه لوح الظهر وبصمتها داخله (22:45 مدفون)
    BS(1.9, .68, 1.5, 1.5, 1.5, .04, new THREE.Color(st.adColor), true); // إعلان؛ ظهره v=.70 محجوب بزجاج الظهر v=.715..765 فمحذوف (cd مدفون -60)
    // dh: طرف الاقتراب يتبدل بجهة المرور يمينًا: رئيسي u
    // باتجاه side وعرضي/كورنيش عكسه، فالعمود واليافطة
    // والعلم عند الطرف الأعلى مجرى (نقل صفر مثلثات؛ كان
    // u=-3.6 ثابتًا فعند نصف المواقف طرف مغادرة).
    const approachU = st.approachU; // dj: من الخطة المثبتة بالاختبار
    // dn (seq1803: نهاية العمود مربع رمادي مفتوح من فوق
    // بلا غطا): العمود .14م عرضًا مجلفن يخترق اليافطة
    // الأكبر ويطلع 13سم فوق قمتها (3.85 فوق 3.72)، وقمته
    // مقفولة بغطاء أزرق بلون اليافطة .14x.06م عند y3.85
    // يربطها بها بصريًا ويقفل الفتحة من فوق ومن زاوية
    // اللعب؛ +1 quad/موقف=+60 chunk مموّلة بسطح زجاج
    // الظهر المدفون -60 فوق فchunkTris ثابت 120976.
    BS(approachU, -.74, 1.99, .14, 3.98, .06, // do: قمة3.98 فوق يافطة3.86
      new THREE.Color(0x8a9299), false, false, 'sidesTopCap');
    // dm: صندوق اليافطة ظهر+طرفان+حافتان علوية/سفلية
    // (5 quads، +2/موقف=+60 chunk) بدل أمامي+ظهر+طرفان؛
    // الأمامي الأزرق v=-.765 كان مدفونًا كليًا خلف وجه
    // الأطلس .95x.95 عند v=-.775 فحذفه صفر تغيير مرئي،
    // والظهر باقي إطارًا أزرق حول لوحتي المظلة. مموّلة
    // بحذف أمامي لوحة الاسم المدفون تحت (dm) فchunk ثابت.
    BS(approachU, -.74, 3.21, 1.60, 1.30, .05, // do seq1811: يافطة 1.60x1.30 منفصلة عن ركن السقف بفجوة150مم
      new THREE.Color(0x1565c0), false, false, 'backEndsTopBottom');
    // di علم اقتراب الموقف مزدوج الوجه وأوضح (نقد توحة
    // seq1749: كان شريحة صغيرة وجهًا واحدًا): راية مدببة
    // بلون الخط على عمود اليافطة عند طرف الاقتراب approachU،
    // كبرت من .96م إلى 1.30م ناحية الطريق (v=-.70..-2.00
    // فطرفها 7.60م من محور الطريق، فوق الرصيف لا الأسفلت)
    // ومن ارتفاع .48م إلى .58م (1.94..2.52م عند العمود،
    // و2.06..2.40م عند الطرف، تحت اليافطة 2.54..3.16).
    // وجه الاقتراب مقسوم: علوي بلون الخط وسفلي شريط أبيض
    // (1.94..2.14م) يقرأ كعلامة موقف من بعيد، ووجه مغادرة
    // كامل بلون الخط بناظم معاكس ومزاح 6مم نحو المظلة فلا
    // يختفي العلم من جهة المغادرة ولا يتصارع الوجهان على
    // العمق. 3 quads/موقف بمثلثين في openingQuads القائم:
    // 30x6=180 بدل 60 فالصافي +120 من هامش dh البالغ 144،
    // فchunkTris 120856->120976 بهامش 24 تحت سقف 121000
    // الثابت وصفر draws، بلا حذف أي هندسة مرئية أو مدفونة.
    // عيب معلن: الشريط الأبيض على وجه الاقتراب فقط (وجه
    // المغادرة لون خط كامل) وبلا نص/سهم.
    // dj (نقد توحة seq1758: الشريط رفيع والطرف مدبب صغير):
    // نفس 3 quads/موقف صفر مثلثات/draws، الشريط الأبيض
    // أسمك (عند العمود 1.94..2.22م=.28م بدل .20، وعند
    // الطرف 2.00..2.20م=.20م بدل .12، مساحته +50%) وطرف
    // العلم أقل تدببًا (ارتفاعه .34->.46م، 2.00..2.46م تحت
    // اليافطة 2.54، مساحة العلم +13%)، فchunkTris ثابت
    // 120976/121000 بهامش 24 وdraws ثابتة 61.
    { const fc = new THREE.Color(st.boardColor);
      const FW = (uu, vv, yy) => st.axis === 'v'
        ? [st.x + st.side * vv, yy, st.z + uu]
        : [st.x + uu, yy, st.z + st.side * vv];
      const nA = st.flagNormal; // dj: ناظم وجه الاقتراب من الخطة
      const nD = [-nA[0], 0, -nA[2]];
      const depU = approachU - Math.sign(approachU) * .006;
      openingQuads.push(
        [FW(approachU, -.70, 2.22), FW(approachU, -2.00, 2.20),
          FW(approachU, -2.00, 2.46), FW(approachU, -.70, 2.52),
          [fc.r, fc.g, fc.b], nA],
        [FW(approachU, -.70, 1.94), FW(approachU, -2.00, 2.00),
          FW(approachU, -2.00, 2.20), FW(approachU, -.70, 2.22),
          [1, 1, 1], nA],
        [FW(depU, -.70, 2.22), FW(depU, -2.00, 2.20),
          FW(depU, -2.00, 2.46), FW(depU, -.70, 2.52),
          [fc.r, fc.g, fc.b], nD],
        [FW(depU, -.70, 1.94), FW(depU, -2.00, 2.00),
          FW(depU, -2.00, 2.20), FW(depU, -.70, 2.22),
          [1, 1, 1], nD]); // dl: شريط أبيض لوجه المغادرة كوجه الاقتراب (+1 quad/موقف=+60)
      busStopApproachFlags++; }
    // لوحة اسم المحطة (bd) على حافة السقف الأمامية: بيضاء
    // بشريط بلون الخط (رئيسي أحمر/عرضي أزرق/كورنيش أخضر)
    // وشرطات داكنة كحروف، تُقرأ من الطريق.
    B(0, -.9, st.roofY - .14, 3.56, .56, .05, steel); // إطار اللوحة
    BS(st.nameBoard.u, st.nameBoard.v, st.roofY - .14, 3.4, .42, .07,
      new THREE.Color(0xffffff), false, false, 'endsTop'); // dm: أماميها v=-.955 مدفون كليًا خلف وجه أطلس الاسم 3.4x.42 عند v=-.96 وظهرها محجوب بإطار الصلب الأكبر v=-.875 فطرفان+سطح فقط (6 بدل 8، -60 chunk) تموّل حافتي اليافطة العلوية/السفلية
    // حاملا لوحة الاسم (bf): شريطان رأسيان خلف اللوحة يصلانها
    // بحافة السقف + ذراعان أفقيتان فوق السقف لقمة إطارها، فلا
    // لوحة عائمة. شريط/مربع الخط صارا مرسومين في خلية الأطلس.
    for (const u of [-1.62, 1.62]) { // عند الطرفين فلا يغطيان رقم الخط
      BS(u, -.86, 2.62, .12, .52, .12, steel, false, false, 'backEndsTop'); // شريط خلفي؛ dp أماميه v=-.92 داخل إطار لوحة الاسم عدا شريحة12سم فوق قمته معلنة، حذفه -120 يموّل غطاء العمود
      BS(u, -.975, 2.42, .13, .74, .04, steel, true); // حزام أمامي؛ dp ظهره v=-.955 ملاصق لوجه اللوحة عدا شريحة22سم تحت قاعها معلنة، حذفه -120 يموّل غطاء العمود
      B(u, -.72, 2.72, .13, .12, .56, steel); // ذراع علوية سميكة للسقف
      BS(u, -1.0, 2.28, .07, .07, .03, glint, true); // مسمار الحزام؛ ظهره داخل حجم الحزام الأمامي (00:15 مدفون -120)
    }
    busNameBoards++;
    // ركاب منتظرون (bd): صناديق trim بسيطة (رجلان/جذع/ذراعان/
    // رأس) بأطوال وألوان وبشرات متنوعة حتميًا، +0 draw calls.
    for (const ps of st.passengers) {
      const h = ps.height, shirt = new THREE.Color(ps.shirt);
      const pant = new THREE.Color(ps.pants), skin = new THREE.Color(ps.skin);
      const hair = new THREE.Color(ps.hair), shoe = new THREE.Color(0x212121);
      const head = (u, v, y) => { // رقبة + رأس + شعر + عينان للطريق
        // 00:15 تمويل مدفون لشريط طرف/وجه داخلي سور
        // البلكونة: رقبة سطحها داخل حجم الرأس وبطنها داخل
        // الجذع (75=-150)، شعر خلفي سطحه داخل الشعر العلوي
        // (75=-150)، عينان ظهرهما داخل حجم الرأس
        // (150=-300)، وساقا الواقف سطحهما منطبق على قاع
        // الجذع (90=-180)، ومسامير حزام لوحة الاسم فوق
        // ظهرها داخل الحزام (60=-120)، وسحّاب/شريط شنطة
        // ظهرهما منطبق على وجهها (30=-60) وقائمتا مقبضها
        // سطحهما داخل قضيبه (30=-60)، وواجهة طاولة عرض
        // محل سطحها منطبق على قاع سطح الطاولة (54=-108):
        // المجموع -1128 مثلث
        // chunk/Low بصفر تغيير مرئي، بنفس ثمن 22:45 المعلن
        // (خامة فتحات وحجب Low 170م بدل 190م للمحوَّل).
        BS(u, v, y - .2, .11, .14, .11, skin);
        // dp تمويل مدفون: سطح الرأس y+.15 داخل صندوق الشعر
        // العلوي (y+.115..+.205 وبصمته أكبر، وشعره مزاح
        // +.01 بدل+.015 فيغطي شريحة الجبهة5مم كليًا) فلا
        // يصله نظر؛ BS أمامي+خلفي+طرفان (8 بدل10) مع إعادة
        // بطن الفك quad صريحًا بنفس الأركان (بشرط elements
        // نفسه في pushTrim فعدّ الاختبار لا يتغير) فلا خسارة
        // مرئية: 75 رأسًا = -150 تموّل غطاء عمود اليافطة.
        BS(u, v, y, .25, .3, .24, skin);
        if (M(0, 0, 0).elements) { const HW = (uu, vv, yy) => st.axis === 'v'
            ? [st.x + st.side * vv, yy, st.z + uu]
            : [st.x + uu, yy, st.z + st.side * vv];
          trimUndersides.push(
            [HW(u - .125, v + .12, y - .15), HW(u + .125, v + .12, y - .15),
             HW(u + .125, v - .12, y - .15), HW(u - .125, v - .12, y - .15),
             [skin.r, skin.g, skin.b], [0, -1, 0]]); }
        B(u, v + .01, y + .16, .27, .09, .26, hair); // شعر علوي
        BS(u, v + .11, y + .02, .27, .24, .05, hair); // شعر خلفي؛ سطحه داخل الشعر العلوي (00:15 مدفون)
        for (const du of [-.06, .06])
          // ds تمويل حقيقي لبردورة الكورنيش: عين الراكب صندوق
          // 3.5x4.5سم بعمق 1.5سم، جوانبه وسطحه لا تُقرأ من أي
          // كاميرا لعب (كسوابق تسطيح الصرف ci) فتصير وجهًا
          // أماميًا واحدًا بنفس المقاس/اللون ملاصقًا لوجه الرأس
          // (1مم بروز بدل 12.5مم عائم): 150 عينًا x -6 مثلثات
          // (8->2) = -900 مثلث chunk/Low، صفر draws جديدة.
          BS(u + du, v - .1135, y + .02, .035, .045, .015, shoe,
            false, false, 'front'); // عين مسطحة على وجه الرأس (ds)
      };
      if (ps.pose === 'sit') { // قاعد حقيقي: وركه على المقعد (.66)
        for (const du of [-.15, .15]) {
          B(ps.u + du, .2, .71, .17, .14, .56, pant); // فخذ أفقي للأمام بره حافة المقعد
          B(ps.u + du, -.08, .72, .16, .15, .1, pant); // ركبة بارزة
          BS(ps.u + du, -.06, .36, .15, .62, .15, pant); // ساق نازلة؛ co: سطحها .67 داخل اتحاد الركبة (.645-.795) والفخذ (.64-.78 وبصمته تغطي شريطها الأمامي) فمحذوف -2x60=-120
          // 21:30 تمويل مدفون: حذاء الجالس كان y0...09 داخل
          // بلاطة رصيف البلوك (سطحها .18) فلا يُرى أبدًا؛ حذف
          // 60 صندوقًا هنا و90 عند الواقف/الحقيبة = -1500
          // مثلث chunk/Low بصفر تغيير مرئي (تحقق عددي: بصمات
          // الأحذية الـ150 كلها داخل بلاطاتها، كورنيش ضمنًا).
        }
        B(ps.u, .44, 1.06, .44, .6, .26, shirt); // جذع فوق المقعد
        for (const du of [-.29, .29]) {
          B(ps.u + du, .42, 1.08, .1, .44, .11, shirt); // عضد
          B(ps.u + du, .2, .84, .09, .09, .42, skin); // ساعد على الفخذ
          B(ps.u + du, -.03, .8, .1, .07, .14, skin); // يد عند الركبة
        }
        head(ps.u, .44, 1.58);
      } else { // واقف يواجه الطريق: ذراعان ويدان وحذاء وشعر
        const legH = h * .46, torsoH = h * .34, top = legH + torsoH;
        for (const du of [-.12, .12]) {
          BS(ps.u + du, ps.v, legH / 2 + .04, .15, legH - .08, .16, pant); // سطحها منطبق على قاع الجذع (00:15 مدفون)
          // حذاء الواقف/الحقيبة مدفون كالجالس فوق، حُذف 21:30.
        }
        B(ps.u, ps.v, legH + torsoH / 2, .45, torsoH, .26, shirt);
        for (const du of [-.3, .3]) {
          B(ps.u + du, ps.v, legH + torsoH * .52, .1, torsoH * .82, .11, shirt);
          B(ps.u + du, ps.v - .01, legH + torsoH * .06, .09, .16, .1, skin); // يد
        }
        head(ps.u, ps.v, top + .24);
        if (ps.bag) { // شنطة بعجل وسحّاب ويد تلسكوبية
          const bagC = new THREE.Color(0x7a4a2b);
          B(ps.u + .5, ps.v + .06, .34, .36, .58, .22, bagC);
          BS(ps.u + .5, ps.v - .06, .36, .3, .05, .02, shoe, true); // سحّاب؛ ظهره منطبق على وجه الشنطة (00:15 مدفون)
          BS(ps.u + .5, ps.v - .06, .58, .3, .04, .02, glint, true); // شريط؛ ظهره منطبق على وجه الشنطة (00:15 مدفون)
          // bs تمويل مدفون: عجلتا الشنطة (y0...10م) داخل بلاطة
          // الرصيف (.18م) فلا تُريان؛ حذف 30 صندوقًا -300 مثلث.
          for (const du of [.42, .58])
            BS(ps.u + du, ps.v + .14, .82, .035, .42, .035, steel); // سطحها داخل قضيب المقبض (00:15 مدفون)
          B(ps.u + .5, ps.v + .14, 1.05, .24, .05, .06, shoe); // مقبض
        }
      }
      busPassengers++;
    }
    busStops++;
  }
  // حجلة مرسومة على بلاطة الكورنيش (حياة مدينة، شريحة أداء+مدينة):
  // 6 ملاعب طباشير ملوّنة بين المقاعد (كل 24م) وصف أعمدة النور
  // (z=-190.5) وأقواس البلاط (z<=-196.75)، مركزها z=-192.5 على
  // سطح البلاطة (y=.5) فلا تلمس مقعدًا/عربية كورنيش (z=-202.35)/
  // حامل عجل (z=-199.7)/مدخل الجسر (x=-60 مستبعد) ولا أسفلتًا.
  // مربعات مسطحة pushFlat تُلحم في خلية الفتحات الأقرب (cz=0):
  // صفر draw calls ومصدّمات (دهان يُداس)، 8 مربعات/ملعب بمثلثين.
  for (const hx of [-156, -108, -12, 36, 84, 132]) {
    const chalk = [0xf3ead8, 0x2e7d8c, 0xf2c14e, 0xc1272d];
    const cells = [[-1.5, 0], [-.9, 0], [-.3, -.32], [-.3, .32],
      [.3, 0], [.9, -.32], [.9, .32], [1.5, 0]];
    cells.forEach(([dx, dz], ci2) => pushFlat(
      M(hx + dx, .515, -192.5 + dz, .52, .03, .52),
      new THREE.Color(chalk[(ci2 + (hx > 0 ? 1 : 0)) % chalk.length])));
    hopscotchCourts++;
  }
  // حبال زينة الشارع الرئيسي (planFestoon): الحبل نفسه 5 شرائح
  // trim رفيعة مائلة على قوس التدلّي + لوحتا تثبيت على الواجهتين،
  // والأعلام 9/حبل quads شبه منحرفة مزدوجة الوجه (4 مثلثات/علم)
  // ملحومة في خلايا الفتحات كالبلاطات المسطحة. صفر draw calls
  // وبلا مصدّمات (أدنى علم 6.27م فوق الطريق).
  for (const st of festoon.strings) {
    for (const seg of st.segments) {
      // حبل وجهان quad بدل صندوق trim بـ10 مثلثات: يُقرأ من
      // الشارع الرئيسي كالأعلام نفسها، والتوفير يموّل الدعامات.
      const cs = Math.cos(seg.rz), sn = Math.sin(seg.rz);
      const ax = seg.x - cs * seg.len / 2, ay = seg.y - sn * seg.len / 2;
      const bx = seg.x + cs * seg.len / 2, by = seg.y + sn * seg.len / 2;
      const px = -sn * .028, py = cs * .028, col = rgb(0x37474f);
      const quad = [[ax - px, ay - py, seg.z], [bx - px, by - py, seg.z],
        [bx + px, by + py, seg.z], [ax + px, ay + py, seg.z], col];
      openingQuads.push([...quad, [0, 0, 1]], [...quad, [0, 0, -1]]);
    }
    // 20:15 تمويل مدفون لخدّي دور2: لوحتا التثبيت كانتا
    // صندوقي trim ظهر كل منهما منطبق على واجهته (وجه
    // خلفي مدفون لا يُرى إلا من داخل المبنى) + بطن quad.
    // دلوقتي وجه خارجي+سطح+جانبان+بطن quads في خلية
    // الفتحات القائمة (10 مثلثات بدل 12/لوحة، 12 لوحة
    // = -24 chunk وLow، صفر draws) بنفس الأركان واللون.
    // الثمن: خامة الفتحات وحجب Low عند حد خليتها كحبل
    // الزينة وأعلامه أصلًا.
    for (const [px, sgn] of [[st.x0 + .06, 1], [st.x1 - .06, -1]]) {
      const pc = new THREE.Color(0x455a64);
      const plateCol = [pc.r, pc.g, pc.b]; // مكوّنات Color كصندوق trim السابق
      const xa = px - .06, xb = px + .06;
      const y0 = st.attachY - .25, y1 = st.attachY + .25;
      const z0 = st.z - .25, z1 = st.z + .25;
      const xf = sgn > 0 ? xb : xa;
      openingQuads.push(
        [[xf, y0, z0], [xf, y0, z1], [xf, y1, z1], [xf, y1, z0],
          plateCol, [sgn, 0, 0]],
        [[xa, y1, z0], [xb, y1, z0], [xb, y1, z1], [xa, y1, z1],
          plateCol, [0, 1, 0]],
        [[xa, y0, z0], [xb, y0, z0], [xb, y1, z0], [xa, y1, z0],
          plateCol, [0, 0, -1]],
        [[xb, y0, z1], [xa, y0, z1], [xa, y1, z1], [xb, y1, z1],
          plateCol, [0, 0, 1]],
        [[xa, y0, z0], [xa, y0, z1], [xb, y0, z1], [xb, y0, z0],
          plateCol, [0, -1, 0]]);
      // بطن اللوحة الرفيعة العالية كان lowDrop في Low وحده
      // كبطون trim الرفيعة العالية أصلًا، فيبقى كذلك.
      openingQuads[openingQuads.length - 1].lowDrop = true;
    }
    for (const pn of st.pennants) {
      const col = rgb(pn.color);
      const quad = [[pn.x - .275, pn.topY, pn.z], [pn.x + .275, pn.topY, pn.z],
        [pn.x + .17, pn.bottomY, pn.z], [pn.x - .17, pn.bottomY, pn.z], col];
      openingQuads.push([...quad, [0, 0, 1]], [...quad, [0, 0, -1]]);
    }
  }
  // معالم وخدمات وكباري وبوابات (seq874): كلها صناديق trim في
  // خلاياها القائمة + أجزاء حجر مدمجة تحت (قبة/مئذنة/خزان)، صفر
  // draw calls جديدة وظاهرة في Low. المصدّمات في الخطة (planCity)
  // على القطع الفاضية/الأرصفة، وخلوص الكباري/البوابات فوق الأسفلت
  // >=5.1م فلا مسار عربية يُمس.
  const landmarkStone = [];
  {
    const T = (x, y, z, w, h, d, c, ry = 0, rz = 0) => {
      pushTrim(M(x, y, z, w, h, d, ry, 0, rz), new THREE.Color(c));
      landmarkBoxes++;
    };
    // 19:30 تمويل Low نظيف (دين +868 من 18:45): شبابيك/شرائط
    // المعالم ظهرها منطبق على حائطها ووجهها الأمامي وحده هو
    // المقروء من الشارع، فصارت وجهًا واحدًا عند مستوى وجه
    // الصندوق الحالي حرفيًا (نفس الموضع/المقاس/اللون بمكوّنات
    // THREE.Color كـput لا rgb الخام) في خلية الفتحات القائمة:
    // 52 صندوقًا، -520 chunk و-454 Low مرسومة، صفر draws.
    // الثمن المعلن: رجعة عمق .10-.16م تختفي من المائل الحاد
    // فيقرأ الشباك ملصقًا مسطحًا، وحجب Low عند 170م بدل 190م
    // كفتحات مباني الخلية نفسها. w عرض على المماس، (nx,nz)
    // الناظم الخارجي، و(x,z) مركز مستوى الوجه الأمامي.
    const F = (x, y, z, w, h, c, nx, nz) => {
      const col = new THREE.Color(c), tx = nz, tz = -nx;
      openingQuads.push([
        [x - tx * w / 2, y - h / 2, z - tz * w / 2],
        [x + tx * w / 2, y - h / 2, z + tz * w / 2],
        [x + tx * w / 2, y + h / 2, z + tz * w / 2],
        [x - tx * w / 2, y + h / 2, z - tz * w / 2],
        [col.r, col.g, col.b], [nx, 0, nz]]);
      landmarkFaceQuads++;
    };
    const sand = 0xe6d7b8, sandD = 0xc9a87e, teal = 0x1e7a6e,
      tealD = 0x14594f, white = 0xf5f1e6, gold = 0xd9a441;
    // جامع النور: قاعة حجرية + شريط أخضر + نوافذ مقوّسة (إطار أبيض
    // + زجاج أخضر غائر + رأس مدبّب مائل) + بوابة دخول جنوبية بدرجات
    // + سور صحن منخفض بفتحة + قبة على طبلة + مئذنة بشرفة ومخروط.
    const mq = MOSQUE;
    T(mq.x, mq.hallH / 2, mq.z, 17, mq.hallH, 13, sand);
    T(mq.x, mq.hallH + .35, mq.z, 17.7, .7, 13.7, sandD); // كورنيش سقف
    F(mq.x, 6.55, mq.z + 6.62, 17.1, .85, teal, 0, 1); // شريط أخضر جنوبي وجه فقط
    F(mq.x, 6.55, mq.z - 6.62, 17.1, .85, teal, 0, -1);
    F(mq.x + 8.62, 6.55, mq.z, 13.1, .85, teal, 1, 0);
    F(mq.x - 8.62, 6.55, mq.z, 13.1, .85, teal, -1, 0);
    for (const wx of [-6.4, -3.2, 3.2, 6.4]) { // نوافذ جنوبية (بوابة بالوسط)
      F(mq.x + wx, 3.4, mq.z + 6.66, 1.5, 4.4, white, 0, 1);
      F(mq.x + wx, 3.4, mq.z + 6.73, 1.1, 4.0, tealD, 0, 1);
      T(mq.x + wx, 5.85, mq.z + 6.62, 1.06, 1.06, .12, teal, 0, Math.PI / 4);
    }
    for (const wz of [-4, 0, 4]) { // نوافذ شرقية نحو الشارع
      F(mq.x + 8.66, 3.4, mq.z + wz, 1.5, 4.4, white, 1, 0);
      F(mq.x + 8.73, 3.4, mq.z + wz, 1.1, 4.0, tealD, 1, 0);
      T(mq.x + 8.62, 5.85, mq.z + wz, .12, 1.06, 1.06, teal, 0, 0);
    }
    T(mq.x, 3.1, mq.z + 6.95, 3.6, 6.2, .9, sandD); // بوابة دخول بارزة
    T(mq.x, 2.35, mq.z + 7.45, 2.2, 4.7, .12, 0x3e2f22); // باب خشبي
    T(mq.x, 5.6, mq.z + 7.45, 2.6, .7, .12, teal); // لوحة فوق الباب
    T(mq.x, .18, mq.z + 7.9, 4.2, .36, 1.6, 0x9a8f7a); // درجات
    for (const [tx, tz] of [[-8.2, -6.2], [8.2, -6.2], [-8.2, 6.2], [8.2, 6.2]])
      T(mq.x + tx, mq.hallH + 1.1, mq.z + tz, 1.1, 1.5, 1.1, sandD); // أبراج ركن
    // سور صحن جنوبي/غربي بفتحة بوابة (بلا مصدّم: منخفض يُقرأ حدًا)
    T(-48.95, .65, 51.6, 6.5, 1.3, .35, sandD); // سور جنوبي لا يمتد فوق أسفلت x=-60
    T(mq.x + 5.6, .65, 51.6, 9.2, 1.3, .35, sandD);
    T(-52.2, .65, mq.z + 2, .35, 1.3, 17, sandD); // سور غربي على الرصيف لا الأسفلت
    landmarkStone.push(
      { geo: new THREE.CylinderGeometry(5.1, 5.4, 1.5, 14, 1, true),
        x: mq.x, y: mq.hallH + 1.4, z: mq.z, color: rgb(sandD) }, // طبلة القبة
      { geo: new THREE.SphereGeometry(mq.domeR, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2),
        x: mq.x, y: mq.hallH + 2.1, z: mq.z, sy: 1.18, color: rgb(teal) }, // القبة
      { geo: new THREE.ConeGeometry(.32, 1.7, 8),
        x: mq.x, y: mq.hallH + 2.1 + mq.domeR * 1.18 + .7, z: mq.z, color: rgb(gold) },
      // المئذنة: قاعدة مربعة + بدن أسطواني + شرفة + مخروط أخضر
      { geo: new THREE.CylinderGeometry(1.25, 1.55, 9.5, 10, 1, true),
        x: mq.minaret.x, y: 13.7, z: mq.minaret.z, color: rgb(sand) },
      { geo: new THREE.CylinderGeometry(2.0, 1.5, .8, 12, 1, true),
        x: mq.minaret.x, y: 18.8, z: mq.minaret.z, color: rgb(sandD) }, // شرفة
      { geo: new THREE.CylinderGeometry(.95, 1.15, 3.6, 10, 1, true),
        x: mq.minaret.x, y: 21.0, z: mq.minaret.z, color: rgb(white) },
      { geo: new THREE.ConeGeometry(1.55, 3.6, 12),
        x: mq.minaret.x, y: 24.6, z: mq.minaret.z, color: rgb(teal) },
      { geo: new THREE.ConeGeometry(.2, 1.4, 8),
        x: mq.minaret.x, y: 27.0, z: mq.minaret.z, color: rgb(gold) });
    T(mq.minaret.x, 4.5, mq.minaret.z, 2.8, 9, 2.8, sandD); // قاعدة المئذنة
    T(mq.minaret.x, 9.25, mq.minaret.z, 3.3, .5, 3.3, teal); // حزامها
    // مستشفى النور: كتلة بيضاء 4 أدوار + شريط أزرق + شبابيك غائرة
    // غربًا/جنوبًا + صليب أحمر 3D + مدخل طوارئ بمظلة وأعمدة +
    // مهبط سطح وخزان. واجهتها الغربية على طريق x=60.
    const hs = HOSPITAL;
    T(hs.x, hs.h / 2, hs.z, 16.5, hs.h, 18, white);
    T(hs.x, hs.h + .3, hs.z, 17.2, .6, 18.7, 0xb8c4cc); // كورنيش
    F(hs.x - 8.37, 10.6, hs.z, 18.1, 1.5, 0x1565c0, -1, 0); // شريط أزرق غربي وجه فقط
    F(hs.x, 10.6, hs.z + 9.12, 16.6, 1.5, 0x1565c0, 0, 1);
    for (let f = 0; f < 4; f++) for (const wz of [-6.4, -3.2, 0, 3.2, 6.4])
      F(hs.x - 8.39, 2.0 + f * 2.9, hs.z + wz, 1.9, 1.7,
        f === 0 ? 0x9fc6d8 : 0x2e4a5a, -1, 0); // شبابيك غرب وجه فقط
    for (let f = 1; f < 4; f++) for (const wx of [-5.4, -1.8, 1.8, 5.4])
      F(hs.x + wx, 2.0 + f * 2.9, hs.z + 9.14, 1.9, 1.7, 0x2e4a5a, 0, 1);
    T(hs.x - 8.45, 8.6, hs.z, .22, 3.4, 1.1, 0xc1272d); // صليب أحمر 3D
    T(hs.x - 8.45, 8.6, hs.z, .22, 1.1, 3.4, 0xc1272d);
    T(hs.x - 9.6, 3.6, hs.z, 2.6, .35, 7.5, 0xc1272d); // مظلة طوارئ
    // 00:30 تمويل مدفون: سطح عمود مظلة الطوارئ y=3.6 داخل
    // حجم المظلة (y3.425..3.775) وبصمته داخله؛ جوانب فقط.
    for (const dz of [-3.4, 3.4]) {
      pushSideQuads(hs.x - 10.7, 1.8, hs.z + dz, .28, 3.6, .28, 0x90a4ae);
      landmarkSideQuadBoxes++; }
    T(hs.x - 8.36, 1.55, hs.z, .14, 3.1, 4.6, 0x37474f); // باب زجاجي
    pushFlat(M(hs.x - 11.5, .2, hs.z, 3.4, .05, 8.5), new THREE.Color(0xc1272d)); // حارة إسعاف
    // 19:30 مهبط السطح وأشرطة H حُذفا تمويلًا (-38 chunk/Low):
    // سطحه عند 13.045 خلف كورنيش قمته 13.0 بتراجع >=2.6م،
    // فلا كاميرا شارع/مطاردة <=6.5م داخل المدينة تراه هندسيًا
    // (يلزم >239م)، ولا دور gameplay له. سطح الكورنيش يبقى.
    landmarkStone.push({ geo: new THREE.CylinderGeometry(1.5, 1.5, 2.2, 10, 1, true),
      x: hs.x - 5, y: hs.h + 1.7, z: hs.z + 5.5, color: rgb(0x90a4ae) }); // خزان سطح
    // بوابات أحياء: عمودان + عتبة + شريط لون الحي + قبيبات ركن،
    // خلوص 7.2م فوق الأسفلت والأعمدة على رصيف/حارة بمصدّماتها.
    for (const g of GATES) {
      const alongX = g.axis === 'x';
      for (const side of [-1, 1]) {
        const px = alongX ? g.x + side * 8.6 : g.x;
        const pz = alongX ? g.z : g.z + side * 8.6;
        // 00:30 تمويل مدفون: سطح عمود البوابة y=7.2 منطبق
        // على قاع تاجه الأوسع (2.1x2.1) وبصمته 1.6x1.6
        // داخله؛ جوانب quads فقط: 6 أعمدة = -12 مثلث.
        pushSideQuads(px, 3.6, pz, 1.6, 7.2, 1.6, sand);
        landmarkSideQuadBoxes++;
        T(px, 7.55, pz, 2.1, .7, 2.1, g.color);
        T(px, 8.45, pz, 1.15, 1.15, 1.15, teal, 0, Math.PI / 4);
      }
      T(g.x, 7.55, g.z, alongX ? 18.8 : 1.3, .9, alongX ? 1.3 : 18.8, sand);
      T(g.x, 6.95, g.z, alongX ? 18.8 : 1.42, .35, alongX ? 1.42 : 18.8, g.color);
    }
    // كوبري المستشفى (السوق ↔ الراقي) فوق x=60: سطح + درابزين +
    // أعمدة على الرصيفين + سلالم تنزل في الحارة البينية z=-30.
    const steel = 0x2e7d8c, deckC = 0xd8cfbc;
    T(60, 5.6, -30, 27, .5, 3.2, deckC);
    T(60, 5.28, -30, 27, .18, 3.5, steel);
    for (const dz of [-1.5, 1.5]) {
      T(60, 6.75, -30 + dz, 27, .1, .1, steel);
      // 00:30 تمويل مدفون: قمة قائمة الدرابزين 6.775 داخل
      // القضيب العلوي (y6.7..6.8) وقاعها 5.825 داخل سطح
      // الكوبري (y5.35..5.85)؛ جوانب quads فقط:
      // 22 قائمة = -44 مثلث chunk/Low بصفر تغيير مرئي.
      for (let x = 47.5; x <= 72.5; x += 2.5) {
        pushSideQuads(x, 6.3, -30 + dz, .09, .95, .09, steel);
        landmarkSideQuadBoxes++; }
    }
    for (const px of [52.2, 67.8]) T(px, 2.65, -30, 1.1, 5.3, 2.6, 0x90a4ae);
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++)
      T(60 + side * (14.1 + i * .85), 5.25 - i * .62, -30, .9, .28, 3.0, deckC);
    // تقوية كوبري مشاة السوق القائم (الكورنيش ↔ السوق): قوسان
    // جانبيان بشرائح + برجان فوق العمودين + كابلات مائلة للسطح،
    // بلا تغيير سطحه/سلالمه/مصدّماته وخلوصه فوق z=-90 كما هو.
    for (const dz of [-1.9, 1.9]) {
      for (let i = 0; i < 9; i++) {
        const x0 = -12 + i * 3, x1 = x0 + 3;
        const y0 = 3.1 + 2.1 * (1 - (x0 / 13) ** 2), y1 = 3.1 + 2.1 * (1 - (x1 / 13) ** 2);
        T((x0 + x1) / 2, (y0 + y1) / 2, -90 + dz,
          Math.hypot(x1 - x0, y1 - y0) + .15, .42, .3, steel, 0,
          Math.atan2(y1 - y0, x1 - x0));
      }
      for (const px of [-11.5, 11.5]) {
        T(px, 8.6, -90 + dz, .55, 5.6, .55, steel); // برج
        for (const tx of [-6, 0, 6]) { // كابل من قمة البرج لنقطة سطح
          const dx = tx - px, dy = 5.95 - 11.3;
          T((px + tx) / 2, (11.3 + 5.95) / 2, -90 + dz,
            Math.hypot(dx, dy), .07, .07, 0x37474f, 0, Math.atan2(dy, dx));
        }
      }
    }
    T(0, 5.28, -90, 27, .18, 3.7, steel); // حافة سطح ملوّنة
    // هوية شارع r181 في trim/pushFlat القائمين (صفر draw calls):
    // بلاط ركن قطري بلون الحي المتموّج، بوابات أفواه حارات
    // الكوبريين بأعمدة بمصدّماتها وعتبة ولافتة معلّقة، بلاط صحن
    // الجامع ومسار بوابته، شيفرونات/صليب حارة إسعاف المستشفى،
    // وتوتمات خدمة بمصدّماتها عند مدخلي الجامع والمستشفى.
    const flatId = (x, y, z, w, d, ry, c) => {
      pushFlat(M(x, y, z, w, .05, d, ry), new THREE.Color(c));
      identityFlatSegs++;
    };
    for (const cn of streetIdentity.corners)
      flatId(cn.x, .2, cn.z, cn.len, 1.35, cn.ry, cn.color);
    for (const pt of streetIdentity.portals) {
      for (const py of pt.pylons) {
        T(py.x, 3.2, py.z, .8, 6.4, .8, sand);
        T(py.x, 5.55, py.z, .98, .62, .98, pt.color); // حزام لون الكوبري
        T(py.x, 6.72, py.z, .9, .64, .9, sandD, 0, Math.PI / 4); // تاج مائل
        plan.colliders.push({ minX: py.x - .38, maxX: py.x + .38,
          minZ: py.z - .38, maxZ: py.z + .38, kind: 'bridge-portal', top: 6.4 });
      }
      T(pt.x, pt.beamY, pt.z, .6, .75, 5.7, pt.color); // عتبة بلون الكوبري فوق ممر الحارة
      T(pt.x, pt.beamY - .55, pt.z, .66, .34, 5.7, sand);
      T(pt.x, 5.3, pt.z, .16, 1.3, 3.3, pt.color); // لافتة معلّقة بوسط البوابة
      T(pt.x, 5.3, pt.z, .2, .42, 3.3, white); // شريطها الأبيض
    }
    for (const tl of streetIdentity.mosqueTiles)
      flatId(tl.x, .2, tl.z, tl.path ? 2.6 : 1.45, tl.path ? 1.05 : 1.45,
        tl.ry, tl.color);
    for (const ch of streetIdentity.hospitalChevrons)
      flatId(ch.x, .245, ch.z, 2.5, .62, ch.ry, ch.color);
    flatId(66.25, .25, HOSPITAL.z, .85, 3.1, 0, white); // صليب أرضي: رأسي
    flatId(66.25, .255, HOSPITAL.z, 2.5, .85, 0, white); // وأفقي فوق حارة الإسعاف
    for (const tt of streetIdentity.totems) {
      T(tt.x, tt.h / 2, tt.z, .55, tt.h, .55, white);
      T(tt.x, tt.h - .55, tt.z, .68, .95, .68, tt.color); // رأس لون الخدمة
      T(tt.x, tt.h - .55, tt.z, .74, .3, .74, white); // شريط أبيض يقطعه
      plan.colliders.push({ minX: tt.x - .36, maxX: tt.x + .36,
        minZ: tt.z - .36, maxZ: tt.z + .36, kind: 'service-totem', top: tt.h });
    }
    // بوابات أحياء قوسية r187 في trim نفسه (صفر draw calls):
    // عمودا رصيف بمصدّميهما وقوس ولافتة وأعلام وفوانيس فوق
    // خلوص 6.9م، فلا مسار عربية ولا نقطة محل تُمس.
    for (const gw of districtGateways) {
      for (const bx of gw.boxes) {
        if (bx.kind === 'solid') {
          T(bx.x, bx.y, bx.z, bx.sx, bx.sy, bx.sz, bx.color, 0, bx.rz);
          continue;
        }
        if (bx.kind === 'pillar-body' || bx.kind === 'pillar-crown') {
          // 20:15 تمويل مدفون لخدّي دور2: جسم العمود بلا
          // سطح (مدفون تحت التاج) 8 مثلثات بدل 10، والتاج
          // بلا سطح علوي (فوق مغلّف الكاميرا) جوانب+بطن
          // 10 بدل صندوق trim وبطن 12؛ 10 أعمدة = -40
          // chunk وLow، صفر draws، والثمن خامة الفتحات
          // وحجب Low عند حد خليتها كلافتة البوابة أصلًا.
          const cc = new THREE.Color(bx.color);
          const pcol = [cc.r, cc.g, cc.b];
          const x0 = bx.x - bx.sx / 2, x1 = bx.x + bx.sx / 2;
          const y0 = bx.y - bx.sy / 2, y1 = bx.y + bx.sy / 2;
          const z0 = bx.z - bx.sz / 2, z1 = bx.z + bx.sz / 2;
          openingQuads.push(
            [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
              pcol, [0, 0, 1]],
            [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0],
              pcol, [0, 0, -1]],
            [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1],
              pcol, [1, 0, 0]],
            [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0],
              pcol, [-1, 0, 0]]);
          if (bx.kind === 'pillar-crown') openingQuads.push(
            [[x0, y0, z0], [x0, y0, z1], [x1, y0, z1], [x1, y0, z0],
              pcol, [0, -1, 0]]);
          landmarkQuads += bx.kind === 'pillar-crown' ? 5 : 4;
          continue;
        }
        // وجهان متقابلان على بعد sz (لافتة/علم/حبل) ملحومان في
        // خلايا الفتحات كأعلام الزينة؛ الفانوس cross يضيف وجهين
        // عموديين فيُقرأ جسمًا من أي زاوية شارع.
        const cs = Math.cos(bx.rz), sn = Math.sin(bx.rz);
        const corner = (lx, ly, z) => [bx.x + lx * cs - ly * sn,
          bx.y + lx * sn + ly * cs, z];
        const col = rgb(bx.color), hw = bx.sx / 2, hh = bx.sy / 2;
        if (bx.kind === 'arch') {
          // 19:30 شريحة قوس: وجهان أمامي/خلفي + بطن (السطح
          // العلوي فوق مغلّف كاميرا 6.5م ووجهه لأعلى فيُقصّ من
          // تحت، وأغطية الوصلات الداخلية مدفونة بتداخل .14م)،
          // وغطاء الطرف الخارجي وحده يبقى فوق تاج العمود فلا
          // شق. لون بمكوّنات THREE.Color كصندوق trim السابق.
          // -38 مثلثًا/بوابة chunk وLow، صفر draws، وثمنه حجب
          // Low عند 170م بدل 190م كلافتة البوابة نفسها.
          const cc = new THREE.Color(bx.color);
          const acol = [cc.r, cc.g, cc.b];
          for (const s of [-1, 1])
            openingQuads.push([corner(-hw, -hh, bx.z + s * bx.sz / 2),
              corner(hw, -hh, bx.z + s * bx.sz / 2),
              corner(hw, hh, bx.z + s * bx.sz / 2),
              corner(-hw, hh, bx.z + s * bx.sz / 2), acol, [0, 0, s]]);
          openingQuads.push([corner(-hw, -hh, bx.z - bx.sz / 2),
            corner(hw, -hh, bx.z - bx.sz / 2),
            corner(hw, -hh, bx.z + bx.sz / 2),
            corner(-hw, -hh, bx.z + bx.sz / 2), acol, [sn, -cs, 0]]);
          if (bx.cap) openingQuads.push([
            corner(bx.cap * hw, -hh, bx.z - bx.sz / 2),
            corner(bx.cap * hw, -hh, bx.z + bx.sz / 2),
            corner(bx.cap * hw, hh, bx.z + bx.sz / 2),
            corner(bx.cap * hw, hh, bx.z - bx.sz / 2), acol,
            [bx.cap * cs, bx.cap * sn, 0]]);
          landmarkQuads += bx.cap ? 4 : 3;
          continue;
        }
        for (const s of [-1, 1])
          openingQuads.push([corner(-hw, -hh, bx.z + s * bx.sz / 2),
            corner(hw, -hh, bx.z + s * bx.sz / 2),
            corner(hw, hh, bx.z + s * bx.sz / 2),
            corner(-hw, hh, bx.z + s * bx.sz / 2), col, [0, 0, s]]);
        if (bx.kind === 'cross') for (const s of [-1, 1])
          openingQuads.push([[bx.x + s * bx.sx / 2, bx.y - hh, bx.z - hw],
            [bx.x + s * bx.sx / 2, bx.y - hh, bx.z + hw],
            [bx.x + s * bx.sx / 2, bx.y + hh, bx.z + hw],
            [bx.x + s * bx.sx / 2, bx.y + hh, bx.z - hw], col, [s, 0, 0]]);
        landmarkQuads += bx.kind === 'cross' ? 4 : 2;
      }
      for (const p of gw.pillars)
        plan.colliders.push({ minX: p.x - .8, maxX: p.x + .8,
          minZ: p.z - .8, maxZ: p.z + .8, kind: 'district-gateway', top: 8.1 });
      // زعنفة هوية عمودية على وجه كل عمود الداخلي بلون الحي
      // (وجهان في خلايا الفتحات، 4 مثلثات) فتُقرأ البوابة من
      // امتداد الشارع لا من تحتها فقط، وبلا مصدّم جديد لأنها
      // داخل بصمة العمود المحسوبة أصلًا.
      for (const p of gw.pillars) {
        const fx = p.x - Math.sign(p.x - gw.x) * .56;
        const col = rgb(gw.color);
        for (const s of [-1, 1])
          openingQuads.push([[fx, 2.7, p.z - 1.0], [fx, 2.7, p.z + 1.0],
            [fx, 7.6, p.z + 1.0], [fx, 7.6, p.z - 1.0], col, [s, 0, 0]]);
        gatewayFins++;
      }
    }
    // أشرعة ظل المحلات: سطح بلون الحي كامل الإضاءة (كان مخفوتًا
    // فيقرأ رماديًا) وبطن بظل دافئ، ودعامتان قطريتان متقاطعتا
    // الشريطين من الواجهة لركنيه الخارجيين فلا يطفو (r221).
    // 12 مثلثًا/محل في خلايا الفتحات، صفر draws، وتمويلها
    // جانبا ماسورة الصرف وحبال الزينة فوق.
    for (const sl of shopSails) {
      const dir = FACE_DIR[sl.face], tan = [dir[1], -dir[0]];
      const P = (u, n, y) => [sl.x + tan[0] * u + dir[0] * n, y,
        sl.z + tan[1] * u + dir[1] * n];
      const hw = sl.width / 2;
      const a = P(-hw, 0, sl.attachY), b = P(hw, 0, sl.attachY);
      const c = P(hw + sl.skew, sl.protrude, sl.outerY);
      const d = P(-hw + sl.skew, sl.protrude, sl.outerY);
      const top = rgb(sl.color).map(v => Math.min(1, v * 1.02 + .04));
      const under = [top[0] * .72, top[1] * .66, top[2] * .6];
      const nTop = [dir[0] * .34, .94, dir[1] * .34];
      openingQuads.push([a, b, c, d, top, nTop]);
      openingQuads.push([b, a, d, c, under,
        [-nTop[0], -nTop[1], -nTop[2]]]);
      const steel = rgb(0x2f3a40);
      const dn = sl.protrude - .08, dy = sl.strutTopY - sl.strutBaseY;
      const pl = Math.hypot(dn, dy) || 1;
      const off = [dir[0] * dy / pl * .05, -dn / pl * .05,
        dir[1] * dy / pl * .05]; // عمودي على محور الدعامة
      for (const sd of [-1, 1]) {
        const A = P(sd * sl.strutU, .02, sl.strutBaseY);
        const B = P(sd * sl.strutU + sl.skew, sl.protrude - .06,
          sl.strutTopY);
        const tOff = [tan[0] * .05, 0, tan[1] * .05];
        const shift = (pt, o, k) => [pt[0] + o[0] * k,
          pt[1] + o[1] * k, pt[2] + o[2] * k];
        openingQuads.push([shift(A, tOff, -1), shift(A, tOff, 1),
          shift(B, tOff, 1), shift(B, tOff, -1), steel,
          [dir[0] * dy / pl, -dn / pl, dir[1] * dy / pl]]);
        openingQuads.push([shift(A, off, -1), shift(A, off, 1),
          shift(B, off, 1), shift(B, off, -1), steel,
          [tan[0], 0, tan[1]]]);
      }
    }
    // إطارا يافطتي الجامع والمستشفى (trim قائم) يحجبان حواف
    // سمكهما فلا تُرسم، وشرائط لون على جانبي سطحي كوبري
    // المستشفى (أحمر) وكوبري مشاة السوق/الكورنيش (تركوازي)
    // تربط المعالم بلون خدمتها من بعيد.
    // إطارا اليافطتين المكبرتين + كوابيل تثبيتهما بالواجهة
    // (لا لوحة عائمة) وخلفيتا لوحتي المدخل على توتميهما.
    T(MOSQUE.x, 7.5, MOSQUE.z + 6.92, 9.92, .16, .34, 0x0e3d36);
    T(MOSQUE.x, 6.14, MOSQUE.z + 6.92, 9.92, .16, .34, 0x0e3d36);
    T(MOSQUE.x - 4.88, 6.82, MOSQUE.z + 6.92, .16, 1.52, .34, 0x0e3d36);
    T(MOSQUE.x + 4.88, 6.82, MOSQUE.z + 6.92, .16, 1.52, .34, 0x0e3d36);
    for (const dx of [-4.2, 4.2])
      T(MOSQUE.x + dx, 6.82, MOSQUE.z + 6.72, .14, .14, .55, 0x37474f);
    T(-41.1, 2.92, 52.56, 3.56, .61, .14, 0x14594f); // خلفية لوحة مدخل الجامع
    T(HOSPITAL.x - 8.72, 7.13, HOSPITAL.z, .34, .16, 3.32, 0x0d47a1);
    T(HOSPITAL.x - 8.72, 3.97, HOSPITAL.z, .34, .16, 3.32, 0x0d47a1);
    T(HOSPITAL.x - 8.72, 5.55, HOSPITAL.z - 1.58, .34, 3.32, .16, 0x0d47a1);
    T(HOSPITAL.x - 8.72, 5.55, HOSPITAL.z + 1.58, .34, 3.32, .16, 0x0d47a1);
    for (const dz of [-1.2, 1.2])
      T(HOSPITAL.x - 8.45, 5.55, HOSPITAL.z + dz, .6, .14, .14, 0x37474f);
    T(68.28, 3.65, -23.6, .14, 1.86, 1.86, 0x1565c0); // خلفية لوحة توتم المستشفى
    for (const dz of [-1.72, 1.72]) {
      T(60, 5.62, -30 + dz, 27, .3, .12, 0xc1272d); bridgeStripes++;
      T(0, 5.62, -90 + dz, 27, .3, .12, 0x2e7d8c); bridgeStripes++;
    }
  }
  { // معالم ثابتة مدمجة بألوان رؤوس (شريحة أداء): حجر النصب/
    // النافورة/اللسان + قرصا الميدان والجنينة + أحمر كانوبي
    // البنزينة وسقف البرجولة في Mesh واحد بدل ثلاثة. كرة إحاطتها
    // واسعة أصلًا في كلٍّ منها فلا خسارة حجب تُذكر.
    const stoneC2 = rgb(0xd8cfbc), redC = rgb(0xc62828);
    // قيعان مدفونة تحت الأرض/داخل القاعدة لا تُرسم (شريحة
    // أداء+مدينة): الأسطوانات مفتوحة وسطحها قرص بنفس نصف
    // القطر/الموضع، والمسلة مفتوحة الطرفين (قمتها داخل كرة
    // النصب وقاعدتها داخل قاعدتها) — -66 مثلثًا بلا تغيير مرئي.
    const { geo, tris } = mergeParts([
      { geo: new THREE.CylinderGeometry(1.9, 2.1, .7, 12, 1, true), x: 0, y: .35, z: 0, color: stoneC2 },
      { geo: new THREE.CircleGeometry(1.9, 12), x: 0, y: .7, z: 0, rx: -Math.PI / 2, color: stoneC2 },
      { geo: new THREE.CylinderGeometry(.32, .85, 7.5, 4, 1, true), x: 0, y: 4.4, z: 0, ry: Math.PI / 4, color: stoneC2 },
      { geo: new THREE.CylinderGeometry(3.2, 3.5, .9, 14, 1, true), x: -41, y: .45, z: -41, color: stoneC2 },
      { geo: new THREE.CircleGeometry(3.2, 14), x: -41, y: .9, z: -41, rx: -Math.PI / 2, color: stoneC2 },
      { geo: new THREE.CylinderGeometry(.22, .4, 2.2, 8), x: -41, y: 1.6, z: -41, color: stoneC2 },
      { geo: new THREE.BoxGeometry(7, .7, 66), x: -60, y: 1.1, z: -226, color: stoneC2 },
      { geo: new THREE.CylinderGeometry(10.5, 10.5, .22, 16, 1, true), x: -41, y: .11, z: -41, color: rgb(0xd6c9ae) },
      { geo: new THREE.CircleGeometry(10.5, 16), x: -41, y: .22, z: -41, rx: -Math.PI / 2, color: rgb(0xd6c9ae) },
      { geo: new THREE.CylinderGeometry(10.5, 10.5, .22, 16, 1, true), x: 101, y: .1, z: 101, color: rgb(0x558b2f) },
      { geo: new THREE.CircleGeometry(10.5, 16), x: 101, y: .21, z: 101, rx: -Math.PI / 2, color: rgb(0x558b2f) },
      { geo: new THREE.BoxGeometry(18, .6, 14), x: gas.x, y: 5.4, z: gas.z, color: redC },
      { geo: new THREE.ConeGeometry(4.6, 2.6, 8), x: -60, y: 5.4, z: -256, color: redC },
      { geo: new THREE.SphereGeometry(.62, 7, 5), x: 0, y: 8.6, z: 0, color: rgb(0xffd54f) },
      { geo: new THREE.CylinderGeometry(2.9, 2.9, .15, 12, 1, true),
        x: -41, y: .92, z: -41, color: rgb(0x29b6f6) },
      { geo: new THREE.CircleGeometry(2.9, 12), x: -41, y: .995, z: -41,
        rx: -Math.PI / 2, color: rgb(0x29b6f6) },
      // قباب شماسي الشاطئ بنفس مقاسها القديم (قطر 3.4م، ارتفاع
      // .82م، مخروط مفتوح 5 أوجه) مدمجة هنا بدل bucket السعف.
      ...landmarkParts,
      ...umbrellaCanopies.map(u => ({
        geo: new THREE.ConeGeometry(1.7, .82, 5, 1, true),
        x: u.x, y: u.y, z: u.z, rx: u.tilt, color: rgb(u.color) })),
      // بطون trim الكورنيش الظاهرة (لا خلايا فتحات عند z<-180)
      // مدمجة هنا بألوان رؤوسها: صفر draw calls جديدة.
      // شجر الشوارع soup واحد في نفس الـMesh (صفر draws، ظل حقيقي)
      ...(streetTreeGeo ? [{ geo: streetTreeGeo, x: 0, y: 0, z: 0 }] : []),
      ...landmarkStone, // قبة/مئذنة الجامع وخزان المستشفى
      ...(cornicheUndersides.length
        ? [{ geo: quadGeo(cornicheUndersides), x: 0, y: 0, z: 0 }] : []),
    ]);
    const stoneMesh = add(new THREE.Mesh(geo,
      std({ roughness: .8, vertexColors: true })), tris);
    stoneMesh.castShadow = true; stoneMesh.receiveShadow = true;
    stoneMesh.matrixAutoUpdate = false;
  }
  inst(openBottomBoxGeo(), std({ roughness: .85 }), trimMats,
    { colors: trimColors, receive: true, chunkKind: 'trim', chunkLimit: 190 }); // r205
  // لحام بطون trim الظاهرة في هندسة خلية الفتحات نفسها (صفر
  // draw calls جديدة داخل شبكة المدينة): كل quad بطن يروح لخلية
  // مركزه، وهي خلية فتحات قائمة أصلًا في الشبكة 3x3، وبطون
  // الكورنيش مدمجة في معالم الحجر فوق بصفر draw calls جديدة.
  // quads الكورنيش المسطحة (حجلة مرسومة z=-192.5) خليتها cz=-1
  // بلا فتحات فتُقصّ لأقرب خلية (cz=0) ككرات لمبات الكورنيش:
  // كرة إحاطة الخلية تشملها فلا حجب خاطئ ولا Mesh يتيم جديد.
  {
    const byCell = new Map(), orphanUndersides = [];
    for (const q of [...trimUndersides, ...openingQuads]) {
      const [ccx, ccz] = cellOf((q[0][0] + q[2][0]) / 2,
        (q[0][2] + q[2][2]) / 2);
      const cx = Math.min(2, Math.max(0, ccx));
      const cz = Math.min(2, Math.max(0, ccz));
      const key = cx + ',' + cz;
      if (!byCell.has(key)) byCell.set(key, [cx, cz, []]);
      byCell.get(key)[2].push(q);
    }
    for (const [cx, cz, qs] of byCell.values()) {
      const chunk = chunks.find(c => c.kind === 'opening' &&
        c.cx === cx && c.cz === cz);
      if (!chunk) { orphanUndersides.push(...qs); continue; }
      // فهرس مرتب داخل الخلية: الباقي (زجاج/بطون/وجوه شارع)
      // أولًا وlowDrop آخرًا فيقصّه drawRange في Low وحده.
      // ترتيب ثابت (sort مستقر) وخامة معتمة واحدة بلا مزج.
      qs.sort((a, b) => (a.lowDrop ? 1 : 0) - (b.lowDrop ? 1 : 0));
      const lowDropQuads = qs.filter(q => q.lowDrop).length;
      // تنفس بين الخلايا: اللحام صار يشمل quads صناديق الواجهة
      // (~8.5k quad) فلا يُبنى كله دفعة متزامنة عند ذيل التحميل.
      const extra = yield* quadGeoSteps(qs), old = chunk.mesh.geometry;
      const geo = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'color', 'aNight', 'uv']) {
        const a = old.attributes[name], b = extra.attributes[name];
        geo.setAttribute(name, new THREE.Float32BufferAttribute(
          [...Array.from(a.array), ...Array.from(b.array)], a.itemSize));
      }
      const off = old.attributes.position.count, idx = [];
      for (let i = 0; i < old.index.count; i++) idx.push(old.index.getX(i));
      for (let i = 0; i < extra.index.count; i++)
        idx.push(extra.index.getX(i) + off);
      geo.setIndex(idx);
      geo.computeBoundingSphere?.();
      chunk.mesh.geometry = geo;
      old.dispose?.(); extra.dispose?.();
      chunk.tris += qs.length * 2; triangles += qs.length * 2;
      chunk.lowTris += (qs.length - lowDropQuads) * 2;
      if (lowDropQuads) lowDropRanges.push({ mesh: chunk.mesh,
        keep: geo.index.count - lowDropQuads * 6 });
      if (due()) yield prog;
    }
    // احتياطي فقط لو خلية فتحات مفقودة (لا يحدث في شبكة 3x3):
    if (orphanUndersides.length) {
      orphanUndersides.sort((a, b) =>
        (a.lowDrop ? 1 : 0) - (b.lowDrop ? 1 : 0));
      const orphanDrop = orphanUndersides.filter(q => q.lowDrop).length;
      const under = add(new THREE.Mesh(quadGeo(orphanUndersides),
        std({ roughness: .6, vertexColors: true })),
        orphanUndersides.length * 2);
      if (orphanDrop) lowDropRanges.push({ mesh: under,
        keep: (orphanUndersides.length - orphanDrop) * 6 });
      under.receiveShadow = true; under.matrixAutoUpdate = false;
    }
  }
  // خامة انسكاب ضوء المحلات (سماح): emissive أبيض يضربه لون كل
  // instance خطيًا (لا تربيع اليافطة/الزجاج: نصف المقفول .3 يبقى
  // .3 لا .09، فحص agent04/07) فيتوهج كل محل بكلفنه ودرجته وتدرج
  // قريب/بعيد 1.9. الشدة صفر افتراضيًا حتى يحرّكها المضيف بالغسق،
  // فالنهار مطابق لما قبل النقل. يستقبل ظلًا ولا يلقي (بركة ضوء).
  // color أسود + discard عند توهج صفري (فحص agent01): الأسود وحده
  // يترك شريطًا أسود معتمًا نهارًا، والـdiscard يلغي الفراجمنت
  // فيبان الرصيف؛ العتبة .0001 تتحقق عند dusk~.001 فلا pop-in،
  // وتوهج الليل 1.35*dusk*vColor كما هو بلا diffuse ملوّن.
  // additive + تدرج رؤوس: حافة البقعة/الشريط السوداء لا تضيف
  // شيئًا فتذوب في الأسفلت/الرصيف بدل قرص معتم بحافة داكنة،
  // وdepthWrite مطفي فلا تحجب البقَع بعضها ولا دهان الطريق.
  const spillMat = std({ color: 0x000000, roughness: .85, emissive: 0xffffff,
    emissiveIntensity: 0, vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending });
  spillMat.onBeforeCompile = sh => {
    if (!sh.fragmentShader.includes('#include <emissivemap_fragment>'))
      console.warn('shop spill: shader chunk missing, night tint skipped');
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor;' +
      '\n\tif (max(max(totalEmissiveRadiance.r, totalEmissiveRadiance.g), totalEmissiveRadiance.b) < 0.0001) discard;');
  };
  spillMat.customProgramCacheKey = () => 'shop-spill-emissive-instancecolor';
  // بقَع نور أعمدة الشوارع/الكورنيش في bucket الانسكاب نفسه
  // (اتساق ليلي مع بقَع الجزيرة، صفر draw calls جديدة): قرص
  // مثمّن متدرج واحد يخدم الشريط (بيضاوي ناعم الحواف بنفس
  // الامتداد) والبقعة (دائرة)، 8 مثلثات/نسخة بدل 2 للشريط
  // المستطيل — الثمن ~+6/شريط و+8/بقعة ليلًا فقط (الـmesh مخفي
  // نهارًا والمضيف يظهره بالغسق كما كان).
  const shopSpillStrips = spillMats.length;
  const lampPools = planStreetLampPools(plan.lamps, plan.roadCenters, cornicheLampX);
  for (const p of lampPools) {
    spillMats.push(M(p.x, p.y, p.z, p.r * 2, 1, p.r * 2));
    const c = new THREE.Color(0x000000);
    c.r = .38; c.g = .304; c.b = .198; // دافئ: مركز البقعة ~.51 عند توهج 1.35
    spillColors.push(c);
  }
  const spillGeo = new THREE.CircleGeometry(.5, LAMPS.poolSegments);
  spillGeo.setAttribute('color', new THREE.Float32BufferAttribute(
    poolVertexColors(LAMPS.poolSegments), 3));
  spillGeo.rotateX?.(-Math.PI / 2); // stub الاختبار بلا rotateX
  const spillMesh = inst(spillGeo, spillMat, spillMats,
    { colors: spillColors, receive: true });
  // مخفي ابتدائيًا: المضيف يظهره عند الغسق (spillMesh.visible=
  // dusk>.01) فلا رسم نهاري لبركة ضوء مطفأة أصلًا بالـdiscard.
  if (spillMesh) spillMesh.visible = false;
  yield (prog = 0.99); // بنزينة/ميادين/جسور/trim خلصت
  // تسجيل مؤجلات المحلات هنا بعد آخر yield: أثناء الدفعات لا مستمع
  // pointerdown/keydown ولا خمول يطلق تحميلها منافسًا لبقية الإقلاع
  // (قصد seq501)، والبديل الإجرائي ظاهر حتى وصولها كما كان، وإلغاء
  // الجيل/dispose عند رفاعي يبقى كما هو لأنه داخل deferShopTex نفسها.
  for (const load of deferredShopTex) deferShopTex(load);
  const stats = {
    buildings: plan.buildings.length, shops: plan.shopSpots.length,
    palms: plan.palms.length, palmsMoved: palmGuard.moved, palmsDropped: palmGuard.dropped,
    palmDrawCalls: 2, // وحدة جذع+قلب + سعف أساسي في Low (زائد/تمر detail)
    // في نفس InstancedMesh (حزمة t)؛ المضيف يضيف أعمدة الجزيرة في index
    // فيصير lamps = 64+12+12 = 88. التفصيل للتحقق، medianLamps يملؤه المضيف.
    lamps: plan.lamps.length + cornicheLampX.length,
    streetLamps: plan.lamps.length, cornicheLamps: cornicheLampX.length, medianLamps: 0,
    facadeVariants: byVariant.size, drawCalls, triangles: Math.round(triangles),
    generation, // جيل البناء الذي يلغي التحميلات المؤجلة الأقدم
    spillStrips: shopSpillStrips, lampPools: lampPools.length,
    lampPoolTris: lampPools.length * LAMPS.poolSegments,
    awningSegs: awningMats.length + metalAwningMats.length, metalAwningSegs: metalAwningMats.length, awningVariants: awningVariants.size,
    // وجوه مخفية محذوفة (شريحة أداء): مظلة/تكييف بلا ظهر حائط
    // (10/وحدة) وخزان سطح بلا قاع (24/خزان) — عدّاد كود لا FPS.
    awningTris: (awningMats.length + metalAwningMats.length) * 10, awningLowTris: (awningMats.length + metalAwningMats.length) * 6,
    acTris: acMats.length * 10,
    tankTris: tankMats.length * 24, dishTris: dishMats.length * 10,
    beachSegs: beach.segments.length, umbrellas: beach.umbrellas.length,
    cornicheScallopSegs, promenadeBands: 3, promenadeBays: 20, promenadeJoints: 19, sidewalkCrates, sidewalkPlanters, planterJambClearance: .09, planterPotHeight: .34, planterGreeneryVisible: .33, // 18:00/18:15 خلوص قصيص الحوض من وجه قائم البوابة (المصدّم .04م)
    // حياة مدينة (planCityLife): حارات بينية بشرائحها وما أسقطه
    // حارسها، عربيات كورنيش (4 صناديق/عربية)، فوط+آيس بوكس،
    // وأحواض رصيف (صندوقان/حوض) — الحارات سطح quad بمثلثين
    // (شريحة أداء+مدينة) وباقيها 10/صندوق trim بلا قاع، وصفر
    // draw calls جديدة (سقوف الاختبار هي الحكم).
    sideStreets: cityLife.corridors, sideStreetSegs: cityLife.alleys.length,
    sideStreetDropped: cityLife.dropped,
    cornicheCarts: cityLife.carts.length, beachTowels: cityLife.towels.length,
    cityLifeTris: cityLife.alleys.length * 2 +
      (cityLife.carts.length * 4 + cityLife.towels.length +
      cityLife.towels.filter(t => t.cooler).length +
      sidewalkPlanters * 2) * 10,
    // كسر المربعات: كتل سطح مائلة موضوعة فعلًا/مخططة (10/صندوق)
    // + شرائح حارات قطرية سطح quad بمثلثين، وصفر draw calls إضافية.
    irregularAnnexes, irregularAnnexPlanned: irregular.annexes.length,
    diagonalAlleySegs: irregular.alleys.length,
    diagonalAlleyLots: irregular.lots,
    irregularTris: irregularAnnexes * 10 + irregular.alleys.length * 2,
    // واجهات أغنى: 4 صناديق/مبنى quads بلا ظهر (put فوق)
    // وصفر draw calls جديدة؛ مثلثاتها الفعلية بعدّ put نفسه
    // (عمودا ركن 8+8 وحزام/تاج 10+10 ببطنيهما = 36/مبنى).
    frontageBoxes: frontage.items.length,
    frontageVariants: frontage.variants,
    frontageTris: frontageQuadTris,
    facadeQuadBoxes, facadeQuadUndersides, hiddenFaceBoxes, hiddenFaceTrisSaved,
    facadeQuadTris: facadeQuadBoxes * 8 + facadeQuadUndersides * 2,
    // LOD Low وحده: quads سطح/جانبي الرفيع وحواف سمك اليفط
    // تسقط بـdrawRange (أرقام كاملة ترجع في medium/high).
    facadeLowDropQuads, facadeLowDropTris: facadeLowDropQuads * 2,
    signLowDropTris, signAtlasPx: '2048x2560', stationNameSigns: 30, shopBayUv: 'physical', // bm أطلس ممدود +~5.6MiB GPU فوق bf لقياس رفاعي
    // أعمدة/قوائم جوانب quad (pushPole فوق): 8 بدل 10/عمود في
    // كل الجودات، وحواف ذراع اليافطة العمودية داخل signLowDrop.
    poleQuadPoles, poleQuadTris: poleQuadPoles * 8,
    shopFacadeVariants: shopFacadeVariants.size,
    // حياة trim الإضافية (صفر draw calls؛ 10/صندوق بلا قاع،
    // وبلاط الركن/دهان الرصيف سطح quad بمثلثين، وقعدة القهوة
    // 6 صناديق):
    cornicheFlags, seaBoats, lifeguardTowers, beachCabins,
    laundryCloths, shopLanterns, cornerPaving, cornicheBenches,
    trimLifeTris: (cornicheFlags + seaBoats * 4 + lifeguardTowers * 7 +
      beachCabins * 3 + laundryCloths + shopLanterns * 2 +
      cornicheBenches + bikeRacks * 3 + volleyNets * 9 + fountainJets +
      fishingRods * 3 + railingPlanters * 2 + ahwaSets * 6) * 10 -
      beachCabins * 4 - bikeRacks * 6 - volleyNets * 14 -
      laundryCloths * 8 - shopLanterns * 2 + // 01:00: خيوط شبكة جوانب فقط -10/شبكة، غسيل وجه quad واحد (2 لا 10)، ذراع فانوس quads واجهة (8 لا 10)
      cornerPaving * 2 + curbPaintSegs * 4 + curbEndCaps * 2 + cornicheBollards * 20 + bollardShadows * 2 + mouthRamps * 100, // du/dw/dx/dy: +48 أغطية نهايات +240 بولاردات +24 ظل تماس +700 منحدرات/لمسي/خدود
    // زينة الشارع الرئيسي + بلاطات مسطحة سطح quad (شريحة
    // أداء+مدينة): الحبل/اللوحتان صناديق trim والأعلام quads
    // مزدوجة، وكلها في خلايا قائمة بصفر draw calls جديدة.
    ahwaSets, flatQuadSegs, hopscotchCourts, openingGlowTris, shopBladeGlowTris,
    festoonStrings: festoon.strings.length,
    festoonPennants: festoon.pennants,
    festoonTris: festoon.strings.length * 40 + festoon.pennants * 4, // حبال quads + لوحتا تثبيت trim
    openingFrameLow, openingFrameDetail, openingInnerDetail,
    openingFrameLowDrop, balconyLowDropQuads,
    bikeRacks, volleyNets, fountainJets,
    fishingRods, railingPlanters, curbPaintSegs,
    curbBlocks, curbRampBlocks, curbEndCaps, curbTris: curbPaintSegs * 4 + curbEndCaps * 2, // du: +24 غطاء نهاية
    cornicheBollards, cornicheBollardTris: cornicheBollards * 20, // dw: 12 بولاردًا
    bollardShadows, bollardShadowTris: bollardShadows * 2, // dw: ظل تماس/بولارد
    mouthRamps, mouthRampTris: mouthRamps * 100, // dx/dy: 7 منحدرات x100
    tactileBands: mouthRamps * 2, tactileDots: mouthRamps * 36, // dy: شريطان و36 نقطة/منحدر
    raisedCheeks: mouthRamps * 2, // dy: خدّان مرتفعان/منحدر
    cornicheCurbBlocks: planCornicheCurbs().length, // ds: 138 جنوبية
    cornicheCurbPaintSegs: planCornicheCurbs().filter(b => b.kind === 'paint').length, // ds: 126 مدهونة أصفر/أسود
    cornicheSeaCurbBlocks: planCornicheSeaCurbs().length, // dt: 138 بحرية
    cornicheSeaCurbPaintSegs: planCornicheSeaCurbs().filter(b => b.kind === 'paint').length, // dt: 126 مدهونة قمة .56
    roadArrows, roadArrowTris: roadArrows * 4, // dr: 22 سهمًا x4
    cycleLaneSegs, cycleLaneQuads, cycleLaneTris: cycleLaneQuads * 2, // dv: 6 مقاطع/244 quad
    busStops, busStopBoxes, busStopSideQuadBoxes, busStopEndQuadBoxes, busStopFbQuadBoxes, busStopFrontQuadBoxes,
    busStopTris: busStopBoxes * 10 - busStopSideQuadBoxes * 2 - busStopEndQuadBoxes * 4 - busStopFbQuadBoxes * 2 - busStopFrontQuadBoxes * 8 + busStopApproachFlags * 8 + busPoleCapQuads * 2, busPoleCapQuads, busStopApproachFlags, busPassengers, busNameBoards, busPoleSignFaces,
    busPoleSignW: 1.60, busPoleSignH: 1.30, busRoutePanelW: 1.52, busRoutePanelH: .888, busNameBandW: 1.52, busNameBandH: .212, busPoleCapY: 3.98, busPoleCapW: .24, busPoleCapD: .16, busPoleCapUndersideY: 3.93, busPoleCapSkirtH: .05, busSignRoofGap: .15, busNameGlyphH: .188, busDestStripH: .132, busDestTextH: .096, // dq: وجهة مستقلة1520x132مم نصها96مم (48px في منطقة760x66) بدل48.75/44.7، اسم212مم بحروف187.5مم، خط888مم
    roadStuds, roadStudTris: roadStuds * 10,
    speedBumps, speedBumpModules, speedBumpBuriedEnds,
    speedBumpTris: speedBumpModules * 20 - speedBumpBuriedEnds * 2, // cg: -416 وجوه نهايات مدفونة
    bumpSigns, bumpSignBoxes, bumpSignQuadBoxes,
    bumpSignTris: bumpSignBoxes * 10 - bumpSignQuadBoxes * 2, // ce: -120 ظهر مدفون
    manholes, drainGrates, drainageBoxes, drainagePitQuads,
    drainageTris: drainageBoxes * 10 - drainagePitQuads * 8, // ch: -192 حفر سطحية
    parkingBays, parkingBayQuads, parkingBayTris: parkingBayQuads * 2,
    parkedCars, parkedCarTris: parkedCars * 130, parkedBPillarA, parkedBPillarHalfW, parkedBPillarO, parkedBPillarY, parkedAPillarA, parkedAPillarHalfW, parkedAPillarTopA, parkedAPillarRake, parkedCPillarA, parkedCPillarHalfW, busStopBraceQuadBoxes, parkedArchO, parkedArchHalfW, parkedArchLegW, parkedArchTopY, parkedArchLegY, parkedLampFaceA, parkedHandleA, parkedDoorSeamA, parkedMirrorArmInner, parkedMirrorArmOuter, parkedMirrorO, parkedMirrorW, parkedMirrorH, parkedMirrorY, parkedMirrorArmY, parkedMirrorRimM, parkedMirrorArmBaseY, parkedMirrorUv, parkedMirrorArmUv, parkedPanelW, parkedPanelY, parkedLampBandY, parkedSurroundY, parkedRearLampUv, parkedFrontLampUv, parkedRearSurroundUv, parkedFrontSurroundUv, parkedBumperTopY, parkedBumperLedgeA, parkedBumperNotchHalfW, parkedLampBottomReturns, parkedPlateA, parkedPlateBackingA, parkedCabPillarPx, parkedCabEndPillarPx, parkedPlateRecessPx, parkedSillA, parkedSillY, parkedSillUv, parkedWheelUv, parkedCabSideUv, parkedCabEndUv, parkedPlateW, parkedPlateY, parkedPlateUv, parkedPlateDigits, parkedPlateLetters, parkedPlateUvFlips, parkedPanelTintBase: .30, parkedPanelTintMix: .70, // co: 58 + فواصل أبواب 12؛ cp نقل فقط صفر مثلثات
    streetNameSigns, streetNameBoxes, streetNameFaces, streetNameQuadBoxes,
    streetNameTris: streetNameBoxes * 10 - streetNameQuadBoxes * 2 + streetNameFaces * 2, // cl: -200 جوانب أعمدة
    streetNameBaseW: .52, streetNameBaseH: .3, streetNameBaseColor: 0x9a958c, streetNameClampW: .54, streetNameClampH: .2, streetNameClampColor: 0xaeb8bf, streetNameRim: .02, streetNamePlateH: .5, streetNamePoleW: .12, streetNamePoleH: 2.97, // bw seq1325
    alleyDashes, towelQuads, foamQuads, lowSillQuads,
    entranceDetailQuads, entranceDetailTris: entranceDetailQuads * 2,
    // 18:00 مقبض زعنفة T لكل مدخل (وجه+زعنفة وجهين) وعدد صدور
    // بلكونة دور4 الأمامية الراجعة في Low صريحًا لا دلتا عدّاد.
    entranceHandleQuads: plan.entrances.length * 4,
    entranceHandleFrontN: .11, entranceHandleFinDepth: .075,
    entranceHandleStemH: .14, entranceHandleRosetteW: .14,
    entranceHandleRosetteH: .5, entranceHandleRosetteN: .04,
    balconyFloor4FrontLow: plan.balconies.filter(bl => {
      const bb = plan.buildings[bl.building];
      return bl.faceKind === 'front' && bl.floor === 4 &&
        Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; }).length,
    balconyRailOpenQuads, balconyRailOpenCount,
    balconyRailTopM: 1.25, balconyRailPosts: 4, balconyRailOpeningM: .624, balconyRailPostW: .07,
    balconyCheekTopM: 1.25, balconyCheekShade: .58, balconyRailHalfSpanM: 1.712, // 21:15 توحة seq1282
    // 21:30 غطاء قمة الخد .12م للداخل (188 بلكونة x خدّين)
    balconyCheekCapW: .12,
    balconyCheekCapsLow: plan.balconies.filter(bl => {
      const bb = plan.buildings[bl.building];
      return bl.faceKind === 'front' && bl.floor >= 1 && bl.floor <= 4 &&
        Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; }).length * 2,
    // 22:30 وجه خد داخلي عند +-1.592 (188 بلكونة x خدّين)
    // 22:45 باب بلكونة الشريط: إطار منقول 174 + مقبض 188
    balconyDoorFrameMovedLow, balconyDoorHandlesLow, balconyRailCopingLow, busStopGlassFrameQuadBoxes,
    balconyRailEndStripLow, balconyRailInnerLow, balconyFloor23UnderLow,
    balconyUnderFlushLow, balconyUnderHalfSpanM: 1.712, balconyUnderDepthM: 1.362, // 01:00 بطن أمامي واصل للخدّين/الصدر
    balconyCheekInnerU: 1.592,
    balconyCheekInnerLow: plan.balconies.filter(bl => {
      const bb = plan.buildings[bl.building];
      return bl.faceKind === 'front' && bl.floor >= 1 && bl.floor <= 4 &&
        Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; }).length * 2,
    // 18:45 عدّ صريح من الخطة: خدّا وبطن دور4 الأمامي في Low
    balconyFloor4CheeksLow: plan.balconies.filter(bl => {
      const bb = plan.buildings[bl.building];
      return bl.faceKind === 'front' && bl.floor === 4 &&
        Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; }).length * 2,
    balconyFloor4UnderLow: plan.balconies.filter(bl => {
      const bb = plan.buildings[bl.building];
      return bl.faceKind === 'front' && bl.floor === 4 &&
        Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; }).length,
    // 20:15 عدّ صريح من الخطة: خدّا دور2 الأمامي في Low
    balconyFloor2CheeksLow: plan.balconies.filter(bl => {
      const bb = plan.buildings[bl.building];
      return bl.faceKind === 'front' && bl.floor === 2 &&
        Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; }).length * 2,
    // 20:45 عدّ صريح من الخطة: خدّا دور3 الأمامي في Low
    balconyFloor3CheeksLow: plan.balconies.filter(bl => {
      const bb = plan.buildings[bl.building];
      return bl.faceKind === 'front' && bl.floor === 3 &&
        Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; }).length * 2,
    glassPatternQuads, windowAtlasPx: '256x256',
    trimUndersides: trimUndersides.length + cornicheUndersides.length,
    shopInteriorTexture: 'assets/textures/shop-interiors.webp',
    shopAwningTexture: 'assets/textures/shop-awning.webp',
    roadTexture: 'assets/textures/road-asphalt.webp',
    sidewalkTexture: 'assets/textures/sidewalk-paving.webp',
    streetFurnitureTexture: 'assets/textures/street-furniture.webp',
    chunks: chunks.length,
    chunkTris: Math.round(chunks.filter(c => !c.detail)
      .reduce((a, c) => a + c.tris, 0)),
    cellSize: CELL,
    entrances: plan.entrances.length, signs: plan.signs.length,
    openings: plan.openings.length, balconies: plan.balconies.length,
    litWindows: plan.openings.filter(o => o.lit && !o.shutter).length,
    violations: validatePlacement(plan),
    districts: [...new Set(plan.buildings.map(b => b.district))],
    squares: plan.squares.map(q => q.name), bridges: plan.bridges.map(b => b.name),

    services: (plan.services || []).map(sv => sv.name),
    gates: (plan.gates || []).map(g => g.name),
    canalSegs: plan.canal ? plan.canal.segments.length : 0,
    landmarkTrimBoxes, landmarkQuads, balconyLowQuads,

    landmarks: [MOSQUE.name, HOSPITAL.name, ...GATES.map(g => g.name)],
    landmarkBoxes, landmarkSideQuadBoxes,
    landmarkTris: landmarkBoxes * 10 + landmarkSideQuadBoxes * 8, // 00:30 جوانب فقط مدفونة السطح
    shopDisplays, shopDisplayTris: shopDisplays * 40, minaretH: MOSQUE.minaret.h,

    shopBladeSigns, shopBladePanelTopY: 3.15, shopBladePanelBottomY: 2.43, shopBladeArmTopY: 3.195, shopBladeArmLen: .81, shopBladePanelLen: .8, shopBladeArmTip: .79, shopBladeArmRoot: -.02, shopBladeScrewsPerPanel: 4, identityFlatSegs, shopShuttersClosed, shopShuttersHalf, shopShutterClosedBottomY: .18, shopShutterHalfBottomY: 1.42, shopShutterTopY: 2.95, shopShutterClosedSlats: 30, shopShutterHalfSlats: 17, shopShutterLockY: .29, shopInteriorStretchAfterMax: +shopInteriorStretchAfterMax.toFixed(3), shopInteriorRepeatMax: +shopInteriorRepeatMax.toFixed(3), shopInteriorFridgeMaxW: 1.66, // 17:45 قاع الشيش المقفول على الرصيف وقفله على قضيب القاع // 17:00 تحت قاع العارضة 3.22
    // عمق واجهة r199 في Mesh المباني القائم (صفر draws، يظهر Low)
    facadeDepthItems: facadeDepth.items.length,
    facadeDepthCornices: facadeDepth.cornices,
    facadeDepthPipes: facadeDepth.pipes,
    facadeDepthThresholds: 0, // 16:45: عتبات مدفونة تحت الرصيف حُذفت (-840 مثلثًا)
    facadeDepthHeaders: facadeDepth.headers,
    shopPortals: facadeDepth.portals,
    shopPortalTris: facadeDepth.portalTris,
    facadeDepthTris: facadeDepth.tris,
    districtCorners: streetIdentity.corners.length,
    bridgePortals: streetIdentity.portals.length,
    districtGateways: districtGateways.length,
    gatewayDistricts: districtGateways.map(g => g.district),
    gatewayBoxes: districtGateways.reduce((a, g) => a + g.boxes.length, 0),
    gatewayTris: districtGateways.reduce((a, g) => a + g.boxes.reduce(
      (n, b) => n + (b.kind === 'solid' || b.kind === 'pillar-crown' ? 10
        : b.kind === 'pillar-body' ? 8 : b.kind === 'arch' ?
        (b.cap ? 8 : 6) : b.kind === 'cross' ? 8 : 4), 0), 0),
    gatewayArchSegs: districtGateways.reduce((a, g) =>
      a + g.boxes.filter(b => b.kind === 'arch').length, 0),
    landmarkFaceQuads,
    // شجر شوارع فوق r193: 30 مثلثًا للشجرة في Mesh المعالم
    // القائم (صفر draws)، وتعويض Low فوق (إطارات/عتبات دور أول
    // وبلكونات عالية lowDrop) يغطيها أو يزيد في Low وحده.
    streetTrees: streetTrees.length,
    streetTreeCorner: streetTreePlan.corner,
    streetTreeLot: streetTreePlan.lot,
    streetTreeSpecies: streetTreePlan.species,
    streetTreeTris: streetTrees.length * 30,
    // r217: أشرعة محلات (4/محل) + زعانف بوابات (4/عمود) +
    // شرائط كوبري trim (10/شريط) + يافطتا جامع/مستشفى نصيتان،
    // كلها في buckets قائمة بصفر draw calls جديدة.
    shopSails: shopSails.length, shopSailTris: shopSails.length * 12,
    shopSailStruts: shopSails.length * 2,
    shopSailDistricts: [...new Set(shopSails.map(s => s.district))],
    gatewayFins, gatewayFinTris: gatewayFins * 4,
    bridgeStripes, bridgeStripeTris: bridgeStripes * 10,
    landmarkTextSigns,
    lowDropOffsetTris: (openingFrameLowDrop +
      balconyLowDropQuads + trimUndersideLowDrop +
      facadeUndersideLowDrop + lanternLowDropQuads) * 2,
  };
  // تكستشرات المدينة الفريدة مرتبة بالأكبر: المضيف يرفعها للـGPU
  // واحدة واحدة بين رسمات اللودر (initTexture) بدل ما تتراكم كلها
  // في أول render عند 95% (تجميد حي 10.9-12.7ث على موبايل سيف).
  // المؤجلة (داخليات/مظلات AI) ليست هنا عمدًا: تصل بعد البدء.
  const warmupTextures = [];
  { const seenTex = new Set();
    group.traverse?.(o => {
      for (const m of [o.material].flat())
        for (const t of [m?.map, m?.emissiveMap])
          if (t && !seenTex.has(t)) { seenTex.add(t); warmupTextures.push(t); }
    });
    warmupTextures.sort((a, b) =>
      ((b.image?.width || 0) * (b.image?.height || 0)) -
      ((a.image?.width || 0) * (a.image?.height || 0))); }
  return { group, detail, plan, stats, colliders: plan.colliders, shopSpots: plan.shopSpots,
    pois: plan.pois, services: plan.services, bridges: plan.bridges,
    groundHeightAt: (x, z) => groundHeightAt(plan, x, z),
    GAS: { x: gas.x - 16, z: gas.z - 16 }, lampGlowMat, openingMat: group.userData.openingMat, spillMat, spillMesh, sea, signMat: group.userData.signMat, glassMat: group.userData.glassMat,
    warmupTextures,
    updateCulling,
    setQuality(q) { quality = q; detail.visible = q !== 'low';
      if (frondMesh) frondMesh.geometry = q === 'low' ? frondCrossGeo : frondConeGeo;
      if (awningMesh) awningMesh.geometry =
        q === 'low' ? awningGeoLow : awningGeoHigh;
      if (metalAwningMesh) metalAwningMesh.geometry =
        q === 'low' ? awningGeoLow : awningGeoHigh;
      for (const r of lowDropRanges)
        setDrawRangeCount(r.mesh.geometry, q === 'low' ? r.keep : Infinity);
      if (q !== 'low') for (const c of chunks) c.mesh.visible = true;
      else if (cullAt) updateCulling(cullAt[0], cullAt[1]); },
    // إعادة بناء بلا تسريب GPU: إلغاء المؤجل، إبطال الجيل، ثم dispose
    // لكل geometry/material/texture/instance buffers مرة واحدة (مكرر
    // آمن). بعدها مراجع المضيف (lampGlowMat/openingMat/spillMat/sign/glass) ميتة
    // ولازم تتربط ببناء جديد، لا تُستعمل.
    dispose() {
      if (disposed) return { geometries: 0, materials: 0, textures: 0, instanced: 0 };
      disposed = true;
      if (generation === cityGeneration) cityGeneration++;
      for (const cancel of [...deferredCancels]) cancel();
      deferredCancels.clear();
      // هندسات السعف/المظلات غير المعروضة (Low/High) خارج
      // الشجرة: تُحرر هنا وتُحسب، والمعروضة يحررها
      // disposeObject3D مرة واحدة.
      const spares = [
        frondMesh?.geometry === frondConeGeo ? frondCrossGeo : frondConeGeo,
        ...(awningMesh
          ? [awningMesh.geometry === awningGeoHigh
              ? awningGeoLow : awningGeoHigh]
          : [awningGeoHigh, awningGeoLow]),
      ].filter(Boolean);
      for (const g of spares) g.dispose?.();
      const freed = disposeObject3D(group);
      return spares.length
        ? { ...freed, geometries: freed.geometries + spares.length } : freed;
    } };
}

// عقد قديم متزامن: نفس النتيجة، بلا تنفس بين الدفعات.
export function buildCity(THREE, opts = {}) {
  const steps = buildCitySteps(THREE, opts);
  let r;
  do { r = steps.next(); } while (!r.done);
  return r.value;
}

// بناء دفعات للودر: onProgress(0..1) عند كل حد قسم حقيقي، وyieldFn
// اختياري للتنفس (افتراضيًا rAF مع مهلة setTimeout حتى لا يجمّد تبويب
// خلفي). التقدم حصص أقسام لا قياس زمن، لكنه لا يتقدم إلا بشغل خلص فعلًا.
export async function buildCityAsync(THREE, { seed = 20261230, onProgress, yieldFn } = {}) {
  const breathe = yieldFn || (() => new Promise(res => {
    let done = false;
    const go = () => { if (!done) { done = true; res(); } };
    if (typeof requestAnimationFrame === 'function')
      requestAnimationFrame(() => setTimeout(go, 0));
    setTimeout(go, 60);
  }));
  const steps = buildCitySteps(THREE, { seed });
  let r = steps.next(), lastProgress = -1;
  while (!r.done) {
    const p = Math.min(.999999, Math.max(r.value, lastProgress + .000001)); lastProgress = p;
    if (onProgress) await onProgress(p); // دفعات زمنية بنفس حصة القسم لا ترجع/تقف في التقدم
    await breathe(r.value);
    r = steps.next();
  }
  if (onProgress) await onProgress(1);
  return r.value;
}
