/* شخصية إجرائية بجسم واحد — شريحة شهد (الشخصيات والبيت)
 *
 * أمر سيف seq249: «الشخصيات عايز شكلها واقعي وجسم واحد مش مقسوم
 * والمفاصل تحسها بعيدة عن بعض وتحسه كرتوني».
 *
 * بدل كبسولات منفصلة (جذع/راس/دراعات/رجلين كل واحدة Mesh وبعيدة عن
 * بعض)، هنا الشخصية كلها SkinnedMesh واحد:
 *  - شبكة واحدة مدموجة (positions/normals/colors/skinIndex/skinWeight)
 *    برسم واحد (draw call واحد) لكل شخصية.
 *  - هيكل عظام واحد من 47 عظمة بمفاصل تشريحية داخل حجم الجسم:
 *    17 للجسم + 15 لكل يد (3 عقلات لكل إصبع، ومشط وعقلتان
 *    للإبهام) بأمر سيف seq432 «حتى عقلة الصباع ليها عظمة».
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
 * v2 (seq275: سيف حكم إن الشخصيات وحشة): أكتاف منحدرة أضيق،
 * وجه بملامح كاملة، تفاصيل ملابس وطيات وتظليل بألوان الرؤوس.
 * buildPersonGeometry لا يعتمد على THREE ويُختبر في Node مباشرة.
 * makePerson يركّب الناتج على THREE الممرَّر من index.html.
 */

export const PERSON_HEIGHT = 1.72;

/* العظام: الاسم، الأب، وموضع المفصل العالمي في وضع الربط (متر).
   +Y لأعلى، +Z للأمام، اليسار عند -X مثل كود index الحالي. */
/* أصابع اليد: z على الكف (سبابة أمامية +Z حتى خنصر)، وأطوال
   العقلات الثلاث بالمتر (قريبة/وسطى/بعيدة) بنسب تشريحية
   ~47/31/22 من طول الإصبع، ومفصل MCP عند نهاية الكف y=0.775.
   الإبهام مشط + عقلتان على مسار أنبوبه المائل للأمام. */
export const FINGERS = [
  ['index', 0.0445, [0.032, 0.021, 0.015]], // سبابة 68مم نسبة 0.91 من الوسطى (10:27)
  ['middle', 0.0240, [0.035, 0.024, 0.016]],
  ['ring', 0.0035, [0.033, 0.022, 0.015]],
  ['pinky', -0.0170, [0.027, 0.018, 0.013]], // خنصر 58مم نسبة 0.77 لا جذع (10:27) // أقصر وأسمك: يد 179مم لا أصابع بيانو (08:57)
];
export const KNUCKLE_Y = 0.765; // كف 105مم وأصابع أقصر: توزيع تشريحي لا أصابع طويلة (07:57)

export const BONES = [
  ['hips', null, [0, 0.94, 0]],
  ['spine', 'hips', [0, 1.06, 0]],
  ['chest', 'spine', [0, 1.22, 0]],
  ['neck', 'chest', [0, 1.44, 0]],
  ['head', 'neck', [0, 1.52, 0.01]],
  ['upperArmL', 'chest', [-0.188, 1.42, 0]],
  ['forearmL', 'upperArmL', [-0.198, 1.13, 0]],
  ['handL', 'forearmL', [-0.208, 0.87, 0]],
  ['upperArmR', 'chest', [0.188, 1.42, 0]],
  ['forearmR', 'upperArmR', [0.198, 1.13, 0]],
  ['handR', 'forearmR', [0.208, 0.87, 0]],
  ['thighL', 'hips', [-0.095, 0.90, 0]],
  ['shinL', 'thighL', [-0.09, 0.47, 0.005]],
  ['footL', 'shinL', [-0.085, 0.08, -0.02]],
  ['thighR', 'hips', [0.095, 0.90, 0]],
  ['shinR', 'thighR', [0.09, 0.47, 0.005]],
  ['footR', 'shinR', [0.085, 0.08, -0.02]],
  ...fingerBones(),
  ['skirtFront', 'hips', [0, 0.90, 0.02]], // عظام قماش تنورة: لا عظمة حالية لا تنزل ولا تتقدم جالسة (10:42)
  ['skirtBackL', 'hips', [-0.02, 0.90, -0.02]],
  ['skirtBackR', 'hips', [0.02, 0.90, -0.02]],
];

function fingerBones() {
  const out = [];
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? -1 : 1;
    for (const [name, z, lens] of FINGERS) {
      let y = KNUCKLE_Y, parent = `hand${side}`;
      lens.forEach((len, i) => {
        out.push([`${name}${i + 1}${side}`, parent, [sx * (0.232 - 0.002 * i), y, z]]);
        parent = `${name}${i + 1}${side}`; y -= len;
      });
    }
    out.push([`thumb1${side}`, `hand${side}`, [sx * 0.226, 0.828, 0.042]]);
    out.push([`thumb2${side}`, `thumb1${side}`, [sx * 0.220, 0.792, 0.054]]);
    out.push([`thumb3${side}`, `thumb2${side}`, [sx * 0.216, 0.762, 0.063]]);
  }
  return out;
}
const BONE_INDEX = Object.fromEntries(BONES.map(([n], i) => [n, i]));

/* فصل البنية عن الرأس: build كان مقياس مجموعة أفقيًا يوسّع
   الرأس واليدين والقدمين والموبايل بنفس نسبة الجذع (رأس الأم
   build=1.22 أعرض 22%، والنحيف 0.88 أضيق 12%). الآن يُخبز في
   الهندسة شعاعيًا حول محور كل عظمة بمعامل منطقة k ممزوج بأوزان
   الجلد نفسها (لا عظمة غالبة، فلا درجات عند الحدود):
   [kx, kz, shift] — الرأس/الأصابع صفر، الرقبة جزئية (دهن)،
   الجذع/الحوض كامل، الذراع/الفخذ أغلب، اليد/القدم شبه ثابتة
   وطول القدم ثابت (kz=0). shift يباعد مراكز الأطراف مخففًا
   حتى لا يبتلع الجذع السمين الذراع ولا يتقاطع فخذاه، وتتحرك
   عظام السلسلة بنفس المقدار قبل bind فيبقى محور الدوران صحيحًا
   ومقياس المجموعة موحّدًا فلا قصّ ولا موبايل مشوّه. */
const BUILD_REGION = {
  hips: [1, 1, 0], spine: [0.95, 1.1, 0], chest: [0.88, 0.85, 0],
  neck: [0.58, 0.58, 0], head: [0, 0, 0],
  upperArmL: [0.75, 0.75, 0.55], upperArmR: [0.75, 0.75, 0.55],
  forearmL: [0.5, 0.5, 0.45], forearmR: [0.5, 0.5, 0.45],
  handL: [0.1, 0.1, 0.45], handR: [0.1, 0.1, 0.45],
  thighL: [0.85, 0.85, 0.5], thighR: [0.85, 0.85, 0.5],
  shinL: [0.55, 0.55, 0.4], shinR: [0.55, 0.55, 0.4],
  footL: [0.08, 0, 0.3], footR: [0.08, 0, 0.3],
  skirtFront: [0.85, 0.85, 0], skirtBackL: [0.85, 0.85, 0.5], skirtBackR: [0.85, 0.85, 0.5],
};
/* ذراعا الممتلئ كانتا أنحف من جذعه (نقد seq546): الساعد يكبر
   11% فقط مقابل الحوض 22%. عند d>0 فقط يرتفع معامل الذراع
   وإزاحتها، فيبقى النحيف كما هو تمامًا والاستمرارية عند d=0. */
const BUILD_HEAVY = { upperArmL: [1.02, 1.02, 0.42], upperArmR: [1.02, 1.02, 0.42],
  forearmL: [0.98, 0.98, 0.38], forearmR: [0.98, 0.98, 0.38] }; // دهن لا يوسّع الكتف كرافع أثقال (08:12)
const buildRegion = (name, d = 0) => (d > 0 && BUILD_HEAVY[name])
  || BUILD_REGION[name] || [0, 0, 0.35]; // أصابع: إزاحة يد فقط
export const clampBuild = v => Number.isFinite(v)
  ? Math.max(0.7, Math.min(1.35, v)) : 1;
/* موضع مفصل عظمة بعد تباعد البنية (x فقط، y/z ثابتان) */
export function buildJointX(name, build) {
  const p = BONES[BONE_INDEX[name]][2];
  const d = clampBuild(build) - 1;
  return p[0] * (1 + d * buildRegion(name, d)[2]);
}

const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = (v, a, b) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = c => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
const shade = (c, f) => { const o = c.map(v => Math.max(0, Math.min(1, v * f)));
  o.tile = c.tile; return o; };

/* وزن بين عظمتين حول مفصل عند ارتفاع yJoint: انتقال smoothstep
   بعرض يقارب قطر الطرف، و50/50 عند خط المفصل نفسه فقط. */
function jointWeight(y, yJoint, halfWidth, parent, child) {
  const w = smooth(yJoint - y, -halfWidth, halfWidth); // أسفل المفصل = العظمة الابن
  return [[parent, 1 - w], [child, w]];
}

const safeHex = (v, dflt) => (Number.isFinite(v) ? hex(v & 0xffffff) : hex(dflt));
/* mix يرث وسم بلاطة الغالب: حد الحجاب/الجلد يقع في منتصف المزج */
const mix = (a, b, t) => { const o = a.map((v, i) => v + (b[i] - v) * t);
  o.tile = (t < 0.5 ? a : b).tile; return o; };

/* ---- أطلس تكستشرات مولّدة بالذكاء الاصطناعي (أمر سيف seq466) ----
   كل التكستشرات AI وبصيغة WebP للمتصفح، ورفاعي يتابع الأداء.
   أول دفعة لشريحة الشخصيات: أطلس واحد 1024×512 (4×2 بلاطة
   256×256) تفاصيله شبه بيضاء محايدة تُضرب في ألوان الرؤوس،
   فتبقى هوية كل شخصية ولونها كما هي ويبقى رسم واحد/شخصية.
   البلاطات بالترتيب: قطن قميص، دنيم، جلابية، جلد بشري،
   شعر، شيفون حجاب، جلد حذاء، تريكو. وسم البلاطة يولد مع
   لون القطعة نفسه (provenance) ويرثه shade/ao/mix، فلا
   تصنيف لاحق باللون يخطئ بين جلابية بيج وجلد أو شعر وبنطلون. */
export const PERSON_ATLAS = Object.freeze({
  path: 'assets/textures/characters/person-atlas.webp',
  width: 1024, height: 512, cols: 4, rows: 2,
  tiles: Object.freeze(['cotton', 'denim', 'galabeya', 'skin',
    'hair', 'chiffon', 'leather', 'knit']),
});
const TILE = { cotton: 0, denim: 1, galabeya: 2, skin: 3,
  hair: 4, chiffon: 5, leather: 6, knit: 7 };
/* مقاس تكرار البلاطة بالمتر على سطح الجسم: خيط القطن ~1.6مم
   ومسام الجلد أدق، فلا يتمدد النسيج بين جذع وإصبع */
const TILE_SCALE = [0.24, 0.14, 0.09, 0.08, 0.10, 0.16, 0.10, 0.12]; // جلابية تكرار أصغر فلا إيقاع ألواح، وشيفون/قطن طيات أكبر تنجو من mip (seq487)
const frac = v => ((v % 1) + 1) % 1;
function tileUV(tile, lu, lv) {
  const col = tile % 4, row = Math.floor(tile / 4); // صف 0 أعلى الصورة
  const inset = 0.05, span = 1 - 2 * inset; // هامش ضد نزيف mip بين البلاطات
  return [(col + inset + frac(lu) * span) / 4,
    ((row === 0 ? 1 : 0) + inset + frac(lv) * span) / 2];
}
/* تظليل محيطي بألوان الرؤوس: الأمام (+Z) مضيء، الجوانب أغمق،
   والظهر أغمق — يكسر تسطّح اللون الواحد الذي جعل الشكل كرتونيًا */
const ao = (c, a, k = 1) => shade(c, 1 - k * (0.15 * Math.abs(Math.cos(a)) + 0.11 * Math.max(0, -Math.sin(a))));

/* انتقال ربط/فك الحزام داخل نفس الشبكة (صفر مثلثات/رسم جديد):
   كل قطاع من قطاعات الحزام السبعة ينكمش/يمتد حول مركزه بنافذة
   متتابعة من progress (0 مفكوك تمامًا، 1 مربوط تمامًا): حزام
   الحوض أولًا، ثم القطري من الكتف للحوض، والقفل أخيرًا — والفك
   بنفس النوافذ معكوسًا فيختفي القفل أولًا ويرجع القطري للكتف
   والحوض أخيرًا. base لقطة مواضع القطاع الأصلية فالتطبيق
   متكرر بلا تراكم، وعند 1 يستعيد المواضع حرفيًا. دالة نقية بلا
   THREE: positions مصفوفة المواضع نفسها تُعدَّل في مكانها. */
export function applySeatbeltProgress(positions, seatbelt, progress) {
  const p = Number.isFinite(progress) ? clamp01(progress) : 1;
  if (!positions || typeof positions.length !== 'number'
      || !Array.isArray(seatbelt?.segments)) return p;
  for (const seg of seatbelt.segments) {
    if (!seg || !Array.isArray(seg.vertices) || !seg.base
        || !Array.isArray(seg.center) || !Array.isArray(seg.window)) continue;
    const scale = smooth(p, seg.window[0], seg.window[1]);
    const [cx, cy, cz] = seg.center;
    seg.vertices.forEach((vi, i) => {
      positions[vi * 3] = cx + (seg.base[i * 3] - cx) * scale;
      positions[vi * 3 + 1] = cy + (seg.base[i * 3 + 1] - cy) * scale;
      positions[vi * 3 + 2] = cz + (seg.base[i * 3 + 2] - cz) * scale;
    });
  }
  return p;
}

export function buildPersonGeometry(opts = {}) {
  if (!opts || typeof opts !== 'object') opts = {};
  const shirt = safeHex(opts.shirt, 0x1565c0);
  const pants = safeHex(opts.pants, 0x263238);
  const skin = safeHex(opts.skin, 0xc68863);
  const hijab = Number.isFinite(opts.hijab) ? hex(opts.hijab & 0xffffff) : null;
  /* r199 تنويع مظهر من البذرة: المشاة في المضيف يمررون seed ولا
     يمررون شعرًا/لحية/طاقية/نضارة/شنطة، فكان الحشد كله نفس الشعر
     والوجه والقميص السادة بألوان مختلفة بس (حكم سيف: شكل سيئ).
     البذرة تملأ ما لم يُصرَّح به فقط — البطل والطاقم والراكب بلا
     seed فيبقون حرفيًا، وأي خيار صريح يغلب البذرة دائمًا. نفس
     الشبكة الواحدة ونفس رسم واحد؛ إضافات قليلة المثلثات تُقاس في
     اختبار r199. */
  const seeded = Number.isFinite(opts.seed) && !Number.isFinite(opts.robe)
    && !Number.isFinite(opts.apron);
  const sh = n => { if (!seeded) return 0.5;
    const x = Math.sin(opts.seed * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x); };
  const pickSeed = (n, pal) => pal[Math.min(pal.length - 1,
    Math.floor(sh(n) * pal.length))];
  const hair = safeHex(opts.hair, seeded
    ? pickSeed(1, [0x14100c, 0x201612, 0x2e1d12, 0x3a2a1a, 0x0d0d0f, 0x55483c])
    : 0x201612);
  const shoe = safeHex(opts.shoe, seeded
    ? pickSeed(9, [0x2b2118, 0x1c1c1e, 0x4a3220, 0xe8e4da, 0x37474f])
    : 0x2b2118);
  /* إضافات الطاقم (cast.mjs): جلابية/عباية، لحية، شنب، طاقية،
     نضارة، شنطة ظهر، مريلة، شورت كورة — كلها في نفس الشبكة الواحدة */
  const robe = Number.isFinite(opts.robe) ? hex(opts.robe & 0xffffff) : null;
  const beard = Number.isFinite(opts.beard) ? hex(opts.beard & 0xffffff)
    : seeded && !hijab && sh(2) < 0.38
      ? hex(pickSeed(3, [0x1c1410, 0x2a1c12, 0x3d332a, 0x6e6257])) : null;
  const moustache = Number.isFinite(opts.moustache)
    ? hex(opts.moustache & 0xffffff)
    : seeded && !hijab && !beard && sh(2) < 0.62
      ? hex(pickSeed(3, [0x1c1410, 0x2a1c12, 0x3d332a])) : null;
  const cap = Number.isFinite(opts.cap) ? hex(opts.cap & 0xffffff)
    : seeded && !hijab && sh(4) < 0.30
      ? hex(pickSeed(10, [0xe9e3d3, 0x4a3826, 0x263238, 0x5d4037, 0x37474f]))
      : null;
  const glasses = Number.isFinite(opts.glasses) ? hex(opts.glasses & 0xffffff)
    : seeded && sh(5) < 0.22 ? hex(0x1a1a1e) : null;
  const backpack = Number.isFinite(opts.backpack)
    ? hex(opts.backpack & 0xffffff)
    : seeded && sh(6) < 0.28
      ? hex(pickSeed(11, [0x37474f, 0x6d4c2f, 0x2e4a3a, 0x5a2e35, 0x263238]))
      : null;
  const apron = Number.isFinite(opts.apron) ? hex(opts.apron & 0xffffff) : null;
  const shorts = !!opts.shorts;
  const seatbelt = opts.seatbelt === -1 || opts.seatbelt === 1 ? opts.seatbelt : 0; // r163 حزام أمان مرئي للقاعد بس، جهة الكتف صريحة
  const longSleeve = !!opts.longSleeve || !!hijab
    || (seeded && sh(7) < 0.35);
  /* نقشة قميص من البذرة (صفر مثلثات، ألوان رؤوس بس): سادة/خطوط
     أفقية/خطوط رأسية/كاروهات — داخل بلاطة القطن نفسها في الأطلس */
  const shirtPattern = seeded && !robe ? Math.floor(sh(8) * 4) : 0;
  const patternF = (a, y) => shirtPattern === 1
    ? ((y > 1.04 && y < 1.10) || (y > 1.20 && y < 1.27)
      || (y > 1.36 && y < 1.42) ? 0.56 : 1.10)
    : shirtPattern === 2 ? (Math.cos(6 * a) > 0.25 ? 0.60 : 1.08)
    : shirtPattern === 3
      ? ((Math.cos(6 * a) > 0.25) !== (y > 1.14 && y < 1.30) ? 0.62 : 1.08)
      : 1;
  /* وسم بلاطة الأطلس على لون كل قطعة من منشئها (seq466) */
  shirt.tile = TILE.cotton; pants.tile = TILE.denim; skin.tile = TILE.skin;
  hair.tile = TILE.hair; shoe.tile = TILE.leather;
  if (hijab) hijab.tile = TILE.chiffon;
  if (robe) robe.tile = TILE.galabeya;
  if (beard) beard.tile = TILE.hair;
  if (moustache) moustache.tile = TILE.hair;
  if (cap) cap.tile = TILE.knit;
  if (glasses) glasses.tile = TILE.leather;
  if (backpack) backpack.tile = TILE.knit;
  if (apron) apron.tile = TILE.denim;
  // r131 far tier for distant walkers (host culls walkers at 52 m
  // on Low): same body/bones/poses, coarser tubes. Measured tris
  // in tests/characters.test.mjs; 'low' and high unchanged.
  const farDetail = opts.detail === 'far';
  const segScale = farDetail ? 0.38 : opts.detail === 'low' ? 0.55 : 1;
  const lowDetail = opts.detail === 'low' || farDetail;
  const seg = n => Math.max(farDetail ? 6 : 8, Math.round(n * segScale));
  /* ملامح لكل شخصية (09:57): مضاعِفات وجه من cast.mjs، الافتراضي 1
     فكل مستدعٍ قديم يبقى حرفيًا، والقيم الفاسدة ترجع 1 */
  const fmul = (v, lo, hi, dflt = 1) => Number.isFinite(v)
    ? Math.max(lo, Math.min(hi, v)) : dflt;
  /* r199: وجه لكل ماشٍ من بذرته إن لم يُصرَّح — عرض وجه/فك/أنف/
     حاجب/تباعد عينين بنسب صغيرة لا تشوّه */
  const faceW = fmul(opts.faceW, 0.88, 1.10, seeded ? 0.94 + sh(12) * 0.12 : 1),
    jawW = fmul(opts.jawW, 0.80, 1.14, seeded ? 0.92 + sh(13) * 0.16 : 1); // حدود لا تمحو قصد الطاقم: أخت 0.84 وسامي 0.90 كانا يُقصان صامتًا (10:42)
  const noseW = fmul(opts.noseW, 0.85, 1.20, seeded ? 0.92 + sh(14) * 0.20 : 1),
    browT = fmul(opts.browT, 0.70, 1.40, seeded ? 0.85 + sh(15) * 0.40 : 1); // حد لا يمحو سلم حواجب الطاقم 1.28-1.35 (11:42)
  const eyeGap = fmul(opts.eyeGap, 0.92, 1.08, seeded ? 0.96 + sh(16) * 0.08 : 1);

  const pos = [], col = [], uv = [], matIds = [], skinIdx = [], skinW = [], idx = [];
  const rigidVerts = new Map(); // رأس -> [tx,tz,محورZ,مقياسZ]: يتنقل مع البنية ولا يكبر

  /* أنبوب حلقات إهليجية مدمج في الشبكة الواحدة.
     ring: {c:[x,y,z], rx, rz, u?, v?} — u/v محورا مقطع الحلقة.
     colorAt(ring, angle) وweightAt(ring, angle) لكل رأس (حتى 4 تأثيرات). */
  /* أوزان موحدة: دمج مكرر وحذف ضئيل وترتيب وتطبيع لأعلى 4،
     فلا غطاء/صندوق يقطع تأثيرات صامتًا ويشوه الرأس (11:42) */
  function pushW(w) {
    const merged = new Map();
    for (const [bk, wk] of w) if (wk > 0.0001) merged.set(bk, (merged.get(bk) || 0) + wk);
    const top = [...merged.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((acc, [, wk]) => acc + wk, 0) || 1;
    for (let k = 0; k < 4; k++) {
      if (top[k]) { skinIdx.push(BONE_INDEX[top[k][0]]); skinW.push(top[k][1] / sum); }
      else { skinIdx.push(0); skinW.push(0); } // حشو لا يكرر عظمة بوزن صفر (11:42)
    }
  }
  function tube(rings, radial, colorAt, weightAt, capStart = true, capEnd = true, flip = false) {
    const base = pos.length / 3;
    const idxStart = idx.length;
    const ringStart = [];
    const rAvgTube = rings.reduce((acc, r) => acc + (r.rx + r.rz) / 2, 0) / rings.length; // تكرارات UV صحيحة فلا عمود ممسوح عند الخياطة (11:57)
    const arc = [0]; // طول قوس مراكز الحلقات: lv على محور الأنبوب أيًا كان اتجاهه (08:42)
    for (let k = 1; k < rings.length; k++) arc.push(arc[k - 1] + Math.hypot(
      rings[k].c[0] - rings[k - 1].c[0], rings[k].c[1] - rings[k - 1].c[1],
      rings[k].c[2] - rings[k - 1].c[2]));
    rings.forEach((r, ri) => {
      ringStart.push(pos.length / 3);
      const u = r.u || [1, 0, 0], v = r.v || [0, 0, 1];
      for (let i = 0; i < radial; i++) {
        const a = (r.phase ?? 0) + (i / radial) * Math.PI * 2; // طور نصف خطوة: رأس لا يقف على خط الوسط (11:42)
        const shp = r.shape ?? 1; // مقطع حذاء شبه مستطيل: قاع/جوانب مسطحة (seq627)
        const ca = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** shp;
        const sa = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** shp;
        const m = r.mod ? r.mod(a) : 1; // طيات قماش/فك/خد: نصف قطر حسب الزاوية
        pos.push(
          r.c[0] + (u[0] * ca * r.rx + v[0] * sa * r.rz) * m,
          r.c[1] + (u[1] * ca * r.rx + v[1] * sa * r.rz) * m + (r.dy ? r.dy(a) : 0),
          r.c[2] + (u[2] * ca * r.rx + v[2] * sa * r.rz) * m);
        const cAt = colorAt(r, a);
        col.push(...cAt);
        const tile = cAt.tile ?? TILE.skin;
        matIds.push(tile);
        uv.push(...tileUV(tile,
          (a / (Math.PI * 2)) * Math.max(1, Math.round(Math.PI * 2 * rAvgTube / TILE_SCALE[tile])),
          arc[ri] / TILE_SCALE[tile]));
        pushW(weightAt(r, a));
      }
    });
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
      const cCap = colorAt(ring, 0);
      col.push(...cCap);
      const tileCap = cCap.tile ?? TILE.skin;
      matIds.push(tileCap);
      uv.push(...tileUV(tileCap, (ring.c[0] + ring.c[2]) / TILE_SCALE[tileCap], arc[rings.indexOf(ring)] / TILE_SCALE[tileCap])); // مركز غطاء مسقط لا مركز بلاطة (08:42)
      pushW(weightAt(ring, Math.PI / 2)); // غطاء بأوزان أمامية لا +X وكل التأثيرات (11:42)
      const s = ringStart[rings.indexOf(ring)];
      for (let i = 0; i < radial; i++) {
        const j = (i + 1) % radial;
        if (flip !== capFlip) idx.push(ci, s + i, s + j); else idx.push(ci, s + j, s + i); // أغطية كانت مقلوبة كلها (وجه العين nz=-0.878)
      }
    };
    if (capStart) cap(rings[0], true);
    if (capEnd) cap(rings[rings.length - 1], false);
    /* توجيه تلقائي: الأنابيب النازلة (رجلان/دراعات/جلابية/ثنية حجاب)
       كانت حلقاتها مرتبة عكس الصاعدة فانقلبت أنصاف أقطارها — الواجهة
       الأمامية نورمالها لورا فتتضاء كأنها ظهر، وحوض الجذع الصحيح
       الإضاءة يبان رقعة فاتحة قدامها (نقد توحة seq397). الحجم
       الموقّع حول مركز الأنبوب يقرر: سالب يعني اقلب كل مثلث. */
    {
      let cx = 0, cy = 0, cz = 0;
      const nv = pos.length / 3 - base;
      for (let i = base; i < base + nv; i++) {
        cx += pos[i * 3]; cy += pos[i * 3 + 1]; cz += pos[i * 3 + 2];
      }
      cx /= nv; cy /= nv; cz /= nv;
      let vol = 0;
      for (let t = idxStart; t < idx.length; t += 3) {
        const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
        const ux = pos[b*3]-pos[a*3], uy = pos[b*3+1]-pos[a*3+1], uz = pos[b*3+2]-pos[a*3+2];
        const vx = pos[c*3]-pos[a*3], vy = pos[c*3+1]-pos[a*3+1], vz = pos[c*3+2]-pos[a*3+2];
        vol += (uy*vz-uz*vy) * ((pos[a*3]+pos[b*3]+pos[c*3])/3 - cx)
             + (uz*vx-ux*vz) * ((pos[a*3+1]+pos[b*3+1]+pos[c*3+1])/3 - cy)
             + (ux*vy-uy*vx) * ((pos[a*3+2]+pos[b*3+2]+pos[c*3+2])/3 - cz);
      }
      if (vol < 0) for (let t = idxStart; t < idx.length; t += 3)
        [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
    }
    return base;
  }

  /* صندوق مدمج (نضارة/شنطة/مريلة) بنفس ألوان الرؤوس والأوزان */
  function box(cx, cy, cz, hx, hy, hz, color, weight, rigid = null) {
    /* رؤوس مكررة لكل وجه: تظليل وجهي (أعلى أفتح، أسفل أغمق) بدل
       لون مصمت واحد يقرأ كرتونًا مسطحًا (مريلة/شنطة/إبزيم) */
    const corners = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
    const faces = [ // ظهر، أمام، شمال، يمين، أعلى، أسفل
      [[0,1,2,3], 0.74], [[5,4,7,6], 0.97], [[4,0,3,7], 0.82],
      [[1,5,6,2], 0.88], [[3,2,6,7], 1.04], [[4,5,1,0], 0.66]];
    for (const [[a, b, c, d], f] of faces) {
      const base = pos.length / 3;
      if (rigid) for (let i = 0; i < 4; i++) rigidVerts.set(base + i, rigid);
      for (const i of [a, b, c, d]) {
        const [dx, dy, dz] = corners[i];
        pos.push(cx + dx * hx, cy + dy * hy, cz + dz * hz);
        col.push(...shade(color, f));
        const tileBox = color.tile ?? TILE.cotton;
        matIds.push(tileBox);
        uv.push(...tileUV(tileBox,
          (cx + dx * hx + cz + dz * hz) / TILE_SCALE[tileBox],
          (cy + dy * hy) / TILE_SCALE[tileBox]));
        pushW(weight);
      }
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2); // نورمال لبرا
    }
  }

  /* زر دائري مثمّن مفتوح الظهر (seq487: المربع كان صريحًا) */
  const button = (x, y, z, r, hz, color, weight) => tube([
      ring(x, y, z - hz - 0.002, r, r, { u: [1, 0, 0], v: [0, 1, 0] }),
      ring(x, y, z + hz, r * 0.94, r * 0.94, { u: [1, 0, 0], v: [0, 1, 0] })], 6, // زر 6 دائمًا يموّل العين (11:57)
    rArg => shade(color, rArg.c[2] >= z ? 1.03 : 0.80),
    () => weight, false, true);

  const ring = (x, y, z, rx, rz, extra = {}) => ({ c: [x, y, z], rx, rz, ...extra });

  const seg4 = n => Math.max(8, Math.round(seg(n) / 4) * 4); // منخفض: رجل 8 لا 12 قسرية، توفير ~304 (10:27) // رأس أمامي دقيق لخط الأزرار
  const clothF = (a, y, n = 6, amp = 0.028) =>
    1 + amp * Math.cos(n * a + 1.1 * Math.sin(7 * y)); // طيات قماش خفيفة

  /* ---- الجذع والرقبة: كتف منحدر وخصر وحوض بنِسب بشرية ---- */
  const torsoProfile = [
    // y, rx (نصف العرض), rz (نصف العمق), z المركز
    [0.852, 0.102, 0.078, -0.006], [0.86, 0.158, 0.110, -0.008], // r217: كتلة الحوض بين الفخذين مرفوعة/أضيق فلا حرف U صندوقي
    [0.90, 0.170, 0.114, -0.010], [0.955, 0.164, 0.112, -0.003],
    [0.972, 0.158, 0.108, -0.002], [0.99, 0.156, 0.105, 0.002],
    [1.008, 0.155, 0.104, 0.002], [1.05, 0.149, 0.102, 0.004],
    [1.10, 0.144, 0.099, 0.004], [1.16, 0.153, 0.104, 0.005], // r217: خصر أقل انضغاطًا (كان زجاجة) ويقرأ تحت الجلابية
    [1.22, 0.163, 0.112, 0.006], [1.28, 0.174, 0.114, 0.005],
    [1.34, 0.172, 0.108, 0.002], [1.40, 0.166, 0.100, 0.000],
    [1.44, 0.150, 0.092, -0.002], [1.455, 0.120, 0.083, -0.002],
    [1.470, 0.096, 0.068, -0.001], [1.486, 0.062, 0.057, 0.000], // مخروط أنحف فالياقة تبرز لا تُدفن (07:27)
    [1.502, 0.046, 0.048, 0.000], [1.54, 0.041, 0.045, 0.002], // رقبة أنحف من الفك فيظهر أخدود تحت الفك
  ];
  const shelf = { 1.28: 0.001, 1.34: 0.002, 1.40: 0.003, 1.44: 0.002, 1.455: 0.002, 1.47: 0.001 }; // رف أقل: كان يصنع قبعة كتف مربعة (seq585) // نصف الرف: كان يملأ وادي الرقبة-الكتف فيقرأ مربعًا
  tube(torsoProfile.map(([y, rx, rz, z]) => ring(0, y, z,
      (rx + (hijab ? 0 : (shelf[y] || 0))) * (robe && y < 1.01 ? 0.93 : robe && y < 1.42 ? 0.90 : 1), // حوض/صدر مخفيان أصغر فلا بقعة ولا اختراق خصر (11:57)
      rz * (robe && y < 1.34 ? (y > 1.05 ? 0.78 : 0.85) : 1), { // ظهر حوض مخفي أبعد عن الجلابية (11:57)
      // انحدار كتف: الجانبان ينزلان عن خط الرقبة بدل رف أفقي مربع
      dy: a => (y > 1.40 && y < 1.50)
        ? -0.020 * Math.sin(((y - 1.40) / 0.10) * Math.PI) * Math.abs(Math.cos(a)) ** 2 : 0,
    })), robe ? (farDetail ? 6 : 8) : seg4(20), // جذع مخفي تحت الجلابية 8 دائمًا يموّل التفصيل (10:42) // جذع مخفي بعيد 6 (10:27) // جذع مخفي تحت الجلابية؛ منخفض 8 يموّل حلقات جلابية/حذاء (seq627)
    (r, a) => {
      const y = r.c[1], s = Math.sin(a), c = Math.cos(a);
      if (y > (hijab ? 1.472 : 1.481)) return ao(shade(hijab || skin, hijab ? 0.82 : 0.94), a, 0.7); // رقبة الحجاب طبقة داخلية لا جلد عارٍ (08:42) // رقبة ظاهرة فوق ياقة أخفض (seq585) // بلا حجاب الياقة الحقيقية تؤطر الرقبة، لا مريلة جلد عارية
      if (y < 0.965) { // حوض البنطلون: طيات قماش وسحّاب وجيوب وظل أسفل
        let base = shade(pants, clothF(a, y, 6, 0.035));
        if (s > 0.90 && Math.abs(c) < 0.11) base = shade(pants, 0.78); // سحّاب يقرأ
        if (s > 0.45 && Math.abs(c) > 0.55 && Math.abs(c) < 0.85 && y > 0.86) base = shade(pants, 0.82);
        if (y < 0.88 && s > 0.3) base = shade(base, 0.92); // ظل انحناء الحوض
        return ao(base, a);
      }
      if (y < 1.005) { // حزام وإبزيم وعروات
        // الإبزيم جيومتري منفصلة لا عمود رؤوس مدهون يتمدد رقعة
        if (Math.abs(Math.abs(c) - 0.5) < 0.09) return shade(pants, 0.5);
        return ao(shade(pants, 0.66), a);
      }
      // قميص: ياقة V وشريط أزرار وجيب صدر وطيات وخياطة جانبية
      if (y > 1.42 && s > 0.55 && Math.abs(c) < Math.min(0.28, (y - 1.42) * 6.5))
        return ao(shade(shirt, 0.94), a, 0.7); // ظل مرد تحت الياقة الحقيقية لا حفرة
      let base = shade(shirt, clothF(a, y, 6, y > 1.34 ? 0.016 : 0.045)); // طيات تهدأ عند الكتف فلا تنفصل الدالية لونيًا
      if (s > 0.85 && Math.abs(c) < 0.14 && !robe && !apron)
        base = shade(shirt, 0.97); // مردّ خفيف فقط؛ الأزرار جيومتري منفصلة لا شريط مدهون
      if (y > 1.26 && y < 1.36 && a > 2.02 && a < 2.30 && !robe && !apron && !hijab) // فرع فتحة الجيب كان ميتًا (09:12)
        base = shade(shirt, y > 1.30 ? 0.78 : 0.94); // جيب صدر أيسر وفتحته
      if (hijab && s > 0 && y > 1.20 && y < 1.25) base = shade(base, 0.80 + 0.12 * c * c); // ظل تماس ثنية الحجاب
      if (y < 1.34 && Math.abs(c) > 0.80 && Math.abs(c) < 0.86) base = shade(base, 0.93); // خياطة جانبية تنتهي قبل الكتف
      if (y < 1.03) base = shade(base, 0.92); // حافة القميص
      if (shirtPattern && !robe && !apron) base = shade(base, patternF(a, y)); // نقشة r199
      return ao(base, a);
    },
    r => {
      const y = r.c[1];
      if (y < 1.00) return jointWeight(y, 1.00, 0.07, 'spine', 'hips');
      if (y < 1.30) return jointWeight(y, 1.16, 0.08, 'chest', 'spine');
      return jointWeight(y, 1.465, 0.035, 'neck', 'chest'); // لف رأس لا يسحب الكتفين (10:27)
    }, true, false); // غطاء رقبة مدفون في الرأس محذوف (10:42)

  /* ياقة حقيقية بارزة (نقد seq546: فتحة 198مم بلا ياقة مقروءة):
     شريط crew/polo ثلاث حلقات، السفلية مدفونة في منحدر الترابيس
     فحافتها السفلية هي منحنى التقاطع، والداخلية تلتف للرقبة. */
  if (!hijab) {
    const collar = robe || shirt;
    /* ياقة شريط قائم ضيق بطرفين وفتحة V لا طوق متماثل (07:42):
       نفس 4 حلقات/16 قطاعًا، صفر مثلثات إضافية */
    const F = a => Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2));
    const pt = a => Math.exp(-(((Math.abs(F(a)) - 0.40) / 0.22) ** 2)); // طرف أحدّ لا طية عريضة (09:57) // طرفا ياقة طيتان عريضتان لا نابان (09:12)
    const nt = a => Math.exp(-((F(a) / 0.28) ** 2)); // شق V أعرض من رأس واحد (09:27)
    const csx = robe ? 0.98 : 1, csz = robe ? 0.92 : 1; const ptK = robe ? 0 : 1; const ntK = robe ? 2.2 : 1; // ياقة جلابية لا صحن عائم: خارج 94/77 وداخل فجوة 4مم وشق أمامي (10:42) // لا صحن جانبي (08:42) // نقاط جلابية مدفونة: شريط فقط (07:57)
    tube([ring(0, 1.460 + (robe ? 0.010 : 0), 0.002, 0.096 * csx, 0.084 * csz, { k: 0, // أمام ياقة بارز من الجذع لا مدفون 5مم (09:27)
            dy: a => -0.010 * Math.abs(Math.cos(a)) ** 2 - 0.014 * Math.max(0, Math.sin(a)) ** 4
              - 0.014 * ptK * pt(a) - 0.004 * ntK * nt(a), // طرفا ياقة فوق الزر العلوي (08:42) // شق V يهبط لا يصعد (08:12)
            mod: a => 1 + 0.06 * Math.sin(a) + 0.18 * ptK * pt(a) - 0.12 * ntK * nt(a) }), // طرف بارز 5مم عن الصدر (09:57)
          ring(0, 1.486 + (robe ? 0.010 : 0), 0.003, 0.076 * (robe ? 1 : csx), 0.070 * (robe ? 1 : csz), { k: 1, /* r361: k1 جلابية بمقاس القميص كالداخليتين r360 — الشريط الأمامي k1-k2 كان 1.7مم عند build1 ومقلوبًا -0.7 عند النحيف 0.7 فالداخلية تبرز عن الخارجية، صار 7.0/3.2مم وجانب 15.5->17.0 وظهر 7.2->12.6 كالقميص؛ k0 منكمشة كما هي قاعدة مدفونة فلا صحن */ // شريط جانبي 18مم وأمام +6مم (09:27) // شفة ياقة 7مم لا رف 15مم (08:42)
            dy: a => -0.020 * Math.max(0, Math.sin(a)) ** 2 + 0.003 * Math.max(0, -Math.sin(a)) ** 2
              - 0.008 * ptK * pt(a) - 0.002 * ntK * nt(a),
            mod: a => 1 + 0.03 * Math.sin(a) + 0.20 * ptK * pt(a) - 0.04 * ntK * nt(a) }), // فتحة V تبرز من الصدر لا مدفونة فيه (08:42)
          ring(0, 1.492 + (robe ? 0.010 : 0), 0.003, 0.059 * (robe ? 1 : csx), 0.057 * (robe ? 1 : csz), { k: 2, /* r360: داخليتا الجلابية بمقاس القميص لا منكمشتين csx/csz */ // فجوة أمامية كالجنبين لا خندق (09:12)
            dy: a => -0.020 * Math.max(0, Math.sin(a)) ** 2 + 0.003 * Math.max(0, -Math.sin(a)) ** 2,
            mod: a => 1 + 0.03 * Math.sin(a) }),
          ring(0, 1.482 + (robe ? 0.010 : 0), 0.002, 0.054 * (robe ? 1 : csx), 0.050 * (robe ? 1 : csz), { k: 3,
            dy: a => -0.014 * Math.max(0, Math.sin(a)) ** 2,
            mod: a => 1 + 0.05 * Math.sin(a) })],
      farDetail ? 8 : lowDetail ? 12 : 16,
      (r, a) => ao(shade(collar, (robe ? [0.88, 0.96, 0.90, 0.70] : [0.78, 1.03, 0.95, 0.64])[r.k]
        * (r.k < 2 ? 1 - 0.38 * nt(a) : 1)), a), // خياطة/طية مضيئة/عودة مظللة وشق V (07:42)
      /* r357/shahd-0942: وزن رقبة متدرج للداخل — الحلقة الداخلية
         كانت chest0.90 عكس جلد الرقبة (~neck0.9 عند y1.486) فالدوران
         النسبي ~0.8 من لف/ميل الرقبة: قياس point-triangle موقّع
         (k2، 8 أوضاع، بنيات 0.7-1.35) أظهر اختراقًا حتى -11.3مم
         نحيفًا عند pitch و-7.4 عند roll، و-3.4 راحةً عند build1
         (أمام مدفون في منحدر الترابيس بالتصميم). k0/k1 ثابتتان
         (فتحة V والطرفان)، k2 ‏0.50/0.50 وk3 ‏0.30/0.70 (أخف 0.65/0.35 أسوأه -5.8 فمرفوض) فتتبع
         الداخلية جلد الرقبة حركةً وخبزَ بنية (kx أقرب للرقبة:
         النحيف لا ينكمش أسرع منها والممتلئ لا يطفو). */
      r => r.k >= 3 ? [['chest', 0.30], ['neck', 0.70]]
        : r.k === 2 ? [['chest', 0.50], ['neck', 0.50]]
        : [['chest', 0.90], ['neck', 0.10]], false, false);
  }

  /* ---- الرأس: فك وذقن وخد، لا بيضة ---- */
  const foldN = farDetail ? 3 : lowDetail ? 4 : 5; // طيات أعرض أقل انتظامًا وعينات/طية لا تنهار منخفضًا (11:42) // طيات حجاب: رأس وثنية بنفس الطور (11:27)
  const headProfile = [
    [1.470, 0.046, 0.044, 0.011], [1.50, 0.057, 0.063, 0.011],
    [1.512, 0.0615, 0.067, 0.012], [1.525, 0.0635, 0.071, 0.010], // بروفايل أنعم: لا زجزاج فك/خد/جبهة (11:27)
    [1.545, 0.0675, 0.076, 0.006], [1.565, 0.0715, 0.082, 0.002],
    [1.585, 0.0718, 0.087, -0.001], [1.605, 0.072, 0.090, -0.004],
    [1.625, 0.0725, 0.0885, -0.005], [1.635, 0.0728, 0.0898, -0.0055], [1.645, 0.0730, 0.0898, -0.0045], // جبهة محدبة وغور بين الحاجبين (11:57) // حلقة خط شعر جانبي فلا شريط 20مم (11:42) // لا اتساع جبهة فوق الحاجب فلا رف (11:27)
    [1.665, 0.0705, 0.0868, -0.006], [1.685, 0.0655, 0.0775, -0.008],
    [1.705, 0.0535, 0.070, -0.007], [1.719, 0.035, 0.048, -0.005],
    [1.729, 0.014, 0.022, -0.004], // قمة شعر مرفوعة لا جمجمة عارية (07:42)
  ];
  const hairlineAt = a => { const s = Math.sin(a), c = Math.cos(a);
    return 1.642 + 0.028 * s - 0.012 * Math.abs(c) + 0.008 * smooth(s, 0.25, 0.65) // جبهة ~56مم لا 41 مضغوطة (09:27)
      - 0.018 * smooth(-s, 0.35, 0.95) // قفا ينزل فلا مؤخرة عارية (07:42)
      - 0.003 * Math.exp(-((c / 0.30) ** 2)) * smooth(s, 0.70, 0.95) // ذروة أرملة
      + 0.010 * Math.exp(-(((Math.abs(c) - 0.72) / 0.26) ** 2)) * smooth(s, 0.35, 0.75) // زاوية صدغ مقروءة (08:57)
      + (lowDetail ? 0.0018 * Math.sin(5 * a + 1.3)
        : 0.0014 * Math.sin(5 * a + 1.3) + 0.0006 * Math.sin(9 * a - 0.7)) // حافة غير منتظمة
      + (cap ? 0.004 * Math.abs(c) + 0.024 * Math.max(0, -s) : 0); }; // شريط شعر خلفي تحت الطاقية 19مم لا 35 (10:27)
  tube((hijab || farDetail ? headProfile : [...headProfile.slice(0, 12), [1.671, 0.0695, 0.085, -0.0065], [1.679, 0.0678, 0.0805, -0.008], ...headProfile.slice(12)] ) // حلقتا خط شعر أمامي (11:42)
    .map(([y, rx, rz, z]) => ring(0, y, z, rx * faceW * (1 + (jawW - 1) * smooth(1.565 - y, 0, 0.04)) * (1 - (faceW - 1) * smooth(y, 1.68, 1.71)), rz, { phase: Math.PI / (lowDetail ? 12 : 20), // عينات غاوسيات الوجه على قممها لا بينها ويتلاشى عرض الوجه عند التاج (11:42)
    // تضييق الفك من الأمام وتوسيع الخد قليلًا
    mod: a => 1 - 0.05 * Math.max(0, Math.sin(a)) * Math.max(0, 1.555 - y) * 6
      - 1.25 * Math.max(0, 1.555 - y) * Math.abs(Math.cos(a)) ** 2 // فك يضيق جانبيًا فعلًا لا عمود (seq627)
      + 0.038 * (Math.cos(a) < 0 ? 0.92 : 1.0) * Math.exp(-(((Math.abs(Math.cos(a)) - 0.68) / 0.30) ** 2))
        * Math.max(0, Math.sin(a)) ** 1.2 * Math.exp(-(((y - 1.584) / 0.030) ** 2)) // خد أمامي الإغاثة لا توسيع سيلويت (11:57) // غاوسيات أوسع من تباعد القطاعات فلا رف رأس واحد (10:42) // عظمة خد جانبية تظهر في السيلويت لا كمامة أمامية (10:27) // خد على رأس مأخوذ 45° لا بين رأسين (09:57)
      - 0.018 * Math.exp(-(((y - 1.558) / 0.024) ** 2)) * Math.exp(-(((Math.abs(Math.cos(a)) - 0.66) / 0.28) ** 2)) * Math.max(0, Math.sin(a)) // عامل sin كان داخل التعليق فالجوف يلف الرأس كله (10:42)
      + 0.045 * Math.exp(-(((y - 1.505) / 0.022) ** 2)) * Math.exp(-((Math.cos(a) / 0.38) ** 2)) * Math.max(0, Math.sin(a)) ** 2 // عاملا الوسادة كانا داخل التعليق فهي حلقة حول الرقبة (10:42)
      - 0.022 * Math.exp(-(((y - 1.518) / 0.020) ** 2)) * Math.exp(-((Math.cos(a) / 0.38) ** 2)) * Math.max(0, Math.sin(a)) ** 2 // أخدود عقلي (09:57)
      + 0.038 * Math.exp(-(((y - 1.515) / 0.028) ** 2)) * Math.exp(-(((Math.abs(Math.cos(a)) - 0.92) / 0.30) ** 2)) * smooth(Math.sin(a), -0.30, 0.30) // زاوية فك أمامية/جانبية لا فصوص خلفية (10:27) // زاوية فك حقيقية (09:57)
      - 0.020 * Math.exp(-(((y - 1.545) / 0.014) ** 2)) * Math.exp(-(((Math.abs(Math.cos(a)) - 0.34) / 0.32) ** 2)) * Math.max(0, Math.sin(a)) ** 2 // خط أنفي شفوي هندسي (09:57)
      - 0.024 * Math.exp(-(((y - 1.645) / 0.026) ** 2)) * Math.exp(-(((Math.abs(Math.cos(a)) - 0.85) / 0.32) ** 2)) * smooth(Math.sin(a), -0.2, 0.5) // صدغ غائر (09:57) // عظمة خد جانبية لا كمامة أمامية (09:12) // خد 4.4مم لا 3.2 (08:57) // خد منتشر لا خيمة رأس واحد (08:42) // خد بحجم عينة الحلقات لا شريط (08:12) // خد غير متماثل فلا دمية (07:42)
      + 0.026 * Math.exp(-(((y - 1.624) / 0.014) ** 2)) * Math.exp(-(((Math.abs(Math.cos(a)) - 0.50) / 0.42) ** 2)) * Math.max(0, Math.sin(a)) // حافة حاجب +2.3مم (09:57) // حافة حاجب هندسية
      - 0.032 * Math.exp(-(((y - 1.608) / 0.018) ** 2)) * Math.exp(-(((Math.abs(Math.cos(a)) - 0.46) / 0.28) ** 2)) * Math.max(0, Math.sin(a)) // محجر −2.8مم وخطوة 5.1مم (09:57) // محجر موضعي (08:42) // محجر غائر يظلل بالنورمال
      + (!hijab ? (cap ? 0.008 : 0.040 * (1 - 0.40 * smooth(-Math.sin(a), 0.45, 0.95))) * smooth(y - hairlineAt(a), -0.002, 0.014) // حجم شعر بلا رف جبهة (11:42) // قفا أخف وخصلة تحت الطاقية (08:57)
        : smooth((Math.abs((Math.cos(a) * rx - 0.0025) / ((0.066 - 0.075 * Math.max(0, y - 1.588) - 0.13 * Math.max(0, 1.588 - y)) * faceW)) ** 2.25 // لفة قماش لا متماثلة 5مم (11:42)
            + Math.abs((y - 1.588) / (y > 1.588 ? 0.068 : 0.082)) ** 2.25), 0.88, 1.22)
            * (0.040 + 0.010 * Math.cos(foldN * (a - Math.PI / 2) + 1.05 * (1.42 - y) + 0.35) * smooth((Math.abs((Math.cos(a) * rx - 0.0025) / ((0.066 - 0.075 * Math.max(0, y - 1.588) - 0.13 * Math.max(0, 1.588 - y)) * faceW)) ** 2.25 + Math.abs((y - 1.588) / (y > 1.588 ? 0.068 : 0.082)) ** 2.25), 1.10, 1.48) * (0.35 + 0.65 * Math.abs(Math.cos(a))) * (1 - smooth(y, 1.665, 1.70)))), // طيات غطاء أهدأ لا تسنن حافة الوجه (11:42) // طيات غطاء رأس ±1.9مم تتلاشى عند التاج (11:27) // فتحة 152مم وذقن مكشوفة لا مريلة (10:42) // فتحة بيضاوية بحافة ملفوفة لا مستطيل مدهون (09:12) // فوق-إهليجية: ذيل حاجب داخل الفتحة (08:42) // سمك قماش حجاب حول فتحة الوجه (08:12) // حجم شعر فوق خطه لا دهان (07:42)
  })), lowDetail ? 12 : 20, // رأس 20 يموّل الحاجب/الأربطة (10:27)
    (r, a) => {
      const y = r.c[1], s = Math.sin(a), c = Math.cos(a);
      /* جلد وجه متصل التدرج (مراجعة 12): تجويف عين يرحم الجسر،
         فك وتحت ذقن يتلاشيان، خد وجسر مضيئان — لا أشرطة ثنائية */
      const g = (v, m, w) => Math.exp(-(((v - m) / w) ** 2));
      const f = 1
        - 0.045 * g(y, 1.605, 0.024) * g(Math.abs(c), 0.42, 0.20) * smooth(s, 0.25, 0.65)
        - 0.065 * smooth(1.540 - y, 0, 0.025) * (0.35 + 0.65 * smooth(Math.abs(c), 0.35, 0.85))
        - 0.060 * smooth(1.520 - y, 0, 0.040) * smooth(s, 0.20, 0.90)
        + 0.025 * (c < 0 ? 0.85 : 1.1) * g(y, 1.585, 0.022) * g(Math.abs(c), 0.72, 0.30) * smooth(s, 0.10, 0.50)
        - 0.020 * g(y, 1.565, 0.020) * g(Math.abs(c), 0.58, 0.34) * smooth(s, 0.20, 0.60) // جوف تحت خد أعمق (08:57)
        - 0.015 * g(y, 1.545, 0.020) * g(Math.abs(c), Math.max(0.22, Math.min(0.45, 0.30 + (1.558 - y) * 6)), 0.18) * smooth(s, 0.70, 0.95) // خط أنفي شفوي قطري من الجناح لزاوية الفم (08:42)
        + 0.012 * g(y, 1.606, 0.030) * (1 - smooth(Math.abs(c), 0, 0.35)) * smooth(s, 0.70, 0.95)
        - 0.032 * g(y, 1.545, 0.026) * (1 - smooth(Math.abs(c), 0.04, 0.40)) * smooth(s, 0.85, 0.98); // نثرة متدرجة لا نقطة (08:42)
      let faceSkin = shade(skin, f *
        (1 - 0.38 * (0.16 * c * c + 0.11 * Math.max(0, -s) ** 2)));
      const blush = skin.map((v, i) => v * [1.08, 0.90, 0.85][i]); blush.tile = TILE.skin;
      faceSkin = mix(faceSkin, blush, 0.035 * g(y, 1.588, 0.024) * g(Math.abs(c), 0.58, 0.34) // احمرار أهدأ لا مكياج (08:57)
        * smooth(s, 0.15, 0.55)); // احمرار خد نسبي لأي لون جلد (07:42)
      if (hijab) {
        // فتحة وجه بيضاوية أوسع عند العين/الحاجب، وحافة قماش مظللة
        const w = (0.066 - 0.075 * Math.max(0, y - 1.588) - 0.13 * Math.max(0, 1.588 - y)) * faceW; // ذيل حاجب داخل الفتحة (10:27) // فتحة تتبع عرض الوجه (09:57) // حاجب داخل الفتحة لا فوق القماش (08:12)
        const ry = y > 1.588 ? 0.068 : 0.082; // فتحة أقل تربيعًا تلف الفك (11:57) // قمة 1.652 وقاع 1.500: ذقن مكشوفة والحجاب يلف جانبي الفك (10:42)
        const e = Math.abs((c * r.rx - 0.0025) / w) ** 2.25 + Math.abs((y - 1.588) / ry) ** 2.25; // نفس فوق-الإهليجية هندسةً ولونًا (08:42)
        const under = y < 1.495 && s > 0 ? 0.70 : 1; // تحت الذقن ظل قماش لا دقن
        const rim = s > 0.15 ? 0.86 + 0.14 * smooth(e, 1.02, 1.22) : 1; // بطانة أضيق (11:57) // بطانة أخف فلا إطار مرسوم (11:42) // بطانة أضيق لا حافة متسخة 14مم (10:27) // شريط بطانة أغمق داخل الحافة (09:27)
        const phH = foldN * (a - Math.PI / 2) + 1.05 * (1.42 - y) + 0.35;
        const cloth = ao(shade(hijab, under * rim * (1 + 0.035 * Math.cos(phH) - 0.02 * Math.max(0, -Math.cos(phH))) ), a, 0.8); // قمة +10% وقاع −16% بطور الهندسة (11:27) // طيات رأس بطور الثنية لا خطوط وهمية (08:42) // دهان لا يضاعف هندسة الطية (11:42)
        if (s <= 0.15) return cloth;
        return mix(faceSkin, cloth, smooth(e, 0.97, 1.08));
      }
      const hairline = hairlineAt(a);
      const hairC = ao(shade(hair, (cap ? 0.96 : 1) * (0.72 + 0.23 * smooth(y - hairline, 0, 0.028)) * (1 + 0.09 * Math.cos((lowDetail ? 3 : 5) * (a - Math.PI / 2) + 45 * (y - hairline)))), a, 0.6); // خصلات بلا وميض aliasing (09:12) // خصلات قطرية بلا aliasing (08:57) // خصلات لا خوذة سباحة (08:42) // جذر غامق وقمة مضيئة (07:42)
      if (y > hairline - 0.004)
        return mix(faceSkin, hairC, smooth(y - hairline, -0.002, 0.003)); // حلقة شعر كاملة لا نصف مدهونة (08:57)
      const sb = 0.82 * smooth(s, 0.02, 0.28) * smooth(Math.abs(c), 0.72 - 0.02 * smooth(y, 1.585, 1.635), 0.99) // سالف يتدرج لا شريط مصمت (11:57) // سالف أوسع يصل اللحية (09:57) // سالف يصل فعلًا (08:42) // سالف مدبب (07:42)
        * smooth(y, beard ? 1.545 : 1.578, beard ? 1.570 : 1.598)
        * (1 - smooth(y, 1.632, 1.652))
        * (cap ? 1 - smooth(y, 1.630, 1.645) : 1); // سالف يصل اللحية/الطاقية بلا فجوة جلد (seq627)
      const soul = beard ? smooth(s, 0.80, 0.95) * (1 - smooth(Math.abs(c), 0.12, 0.25))
        * smooth(y, 1.512, 1.524) * (1 - smooth(y, 1.540, 1.550)) : 0; // جسر شنب-لحية بلا هندسة
      if (soul > 0) return mix(faceSkin, ao(shade(beard, 0.82), a, 0.45), soul * 0.95); // بقيمة جذر اللحية (07:42) // قيمة وصل الشنب-اللحية (07:27)
      const sbC = beard ? mix(hairC, ao(shade(beard, 0.68), a, 0.45),
        (1 - smooth(y, 1.558, 1.588)) * 0.85) : ao(shade(hair, 0.86), a, 0.6);
      return sb > 0 ? mix(faceSkin, sbC, sb) : faceSkin; // سالف يتدرج للحية بلا خطوة (07:42)
    },
    r => jointWeight(r.c[1], 1.49, 0.065, 'head', 'neck') , false, true); // قاع رأس مدفون في الرقبة محذوف (10:42) // مزج فك أوسع لا حلقة التواء واحدة (11:42)

  /* ملامح: أنف ضيق وفتحتا أنف وأذنان وعينان ببياض وقزحية وحواجب وفم */
  const faceWeight = r => jointWeight(r?.c?.[1] ?? 1.60, 1.49, 0.065, 'head', 'neck'); // ملامح تتبع سطح الرأس فلا قص عند اللف (11:57)
  const browK = lowDetail && !farDetail ? Math.max(browT, 0.80) : browT; // أرضية حاجب منخفض فقط يعبر بكسل 5م (10:42)
  /* أنف مقاطع XZ مكدسة: الحلقات العمودية كانت فوهة بقرص مسطح
     غائر 12مم من الأمام؛ هنا الطرف محدب والقاعدة أعرض (34مم)
     وشريط فتحتين غامق تحتها وظهر مضيء (مراجعة 12) */
  const nosePhase = Math.PI / (farDetail ? 4 : lowDetail ? 8 : 12); // سطح ظهر مسطح لا عارضة وتد (11:57)
  tube([ring(0, 1.612, 0.074, 0.0062 * noseW, 0.011, { phase: nosePhase }),
        ring(0, 1.595, 0.076, 0.0074 * noseW, 0.0125, { phase: nosePhase }),
        ring(0, 1.572, 0.0810, 0.0096 * noseW, 0.0145, { phase: nosePhase }),
        ring(0, 1.566, 0.0825, 0.0115 * noseW, 0.014, { phase: nosePhase }), // كرة طرف أعرض من فوقها (11:57)
        ring(0, 1.560, 0.0775, 0.0124 * noseW, 0.012, { phase: nosePhase,
          mod: a => 1 - 0.06 * Math.exp(-(((Math.abs(Math.cos(a)) - 0.72) / 0.26) ** 2)) * Math.max(0, Math.sin(a)) }), // أخدود جناح حقيقي (11:57)
        ring(0, 1.554, 0.074, 0.0156 * noseW, 0.0125, { phase: nosePhase }),
        ring(0, 1.549, 0.070, 0.0132 * noseW, 0.010, { phase: nosePhase })], // باطن مائل بفتحتين لا قرص أفقي (11:57)
    farDetail ? 4 : lowDetail ? 8 : 12, (r, a) => { // أنف 12 عاليًا و4 بعيدًا (11:42)
      const sn = Math.sin(a);
      if (r.c[1] <= 1.549 && sn > 0.35) // دهان فتحتين على الباطن لا وجه الوتد (11:57)
        return shade(skin, Math.abs(Math.cos(a)) > 0.30 && Math.abs(Math.cos(a)) < 0.88 ? 0.45 : 0.86); // فتحتا أنف غائرتان وحاجز فاتح (11:42) // عمق من الهندسة لا الدهان (08:57) // حاجز أنف فاتح بين الفتحتين (08:42) // قاعدة أنف مظللة لا لوح فاتح (08:12) // فتحتان أعمق وحاجز أفتح (07:42)
      return shade(skin, 0.93 + 0.09 * Math.max(0, sn) ** 2
        - 0.06 * Math.abs(Math.cos(a)) ** 2 * (r.c[1] < 1.575 ? 1 : 0.4)); // ظهر مضيء وأخدود جناح متصل
    }, faceWeight, false, true, true); // غطاء جسر مدفون محذوف (11:57)
  for (const s of [-1, 1]) {
    if (!hijab && !farDetail) { // أذن تختفي تحت الحجاب وفي البعيد (10:27)
      const ear = { u: [s * 0.10, 0.975, -0.32], v: // شحمة ظاهرة لا وتد علوي (09:12)
         [-s * 0.27, 0, 0.963], // قمة للخارج وشحمة ملاصقة (08:57)
         mod: a => 1 + 0.10 * Math.max(0, -Math.sin(a)) ** 2 - 0.10 * Math.max(0, -Math.cos(a)) ** 3, // حافة خلفية ممتلئة وشحمة أضيق (11:42)
         dy: a => -0.005 * Math.max(0, -Math.cos(a)) ** 2 }; // تدلي شحمة (11:42)
      tube([ring(s * 0.062 * faceW, 1.590, -0.007, 0.031, 0.016, ear),
            ring(s * 0.070 * faceW, 1.590, -0.007, 0.032, 0.017, ear), // أذن بارزة ~8.5مم لا 15.5 على ساق (10:27)
            ring(s * 0.078 * faceW, 1.591, -0.008, 0.026, 0.011, ear), // حافة أبرز (11:57)
            ring(s * 0.065 * faceW, 1.592, -0.005, 0.016, 0.0075, ear)] , // محارة غائرة 6مم عن الحافة (09:27) // محارة غائرة لا لوح بيضاوي (11:42)
        lowDetail ? 6 : 8, (r, a) => shade(skin, r.rx < 0.02
          ? 0.62 + 0.08 * Math.max(0, -Math.sin(a))
          : 0.88 + 0.12 * Math.max(0, -Math.sin(a)) ** 2 - 0.06 * Math.max(0, Math.sin(a)) + 0.05 * Math.max(0, -Math.cos(a))), // محارة/حافة/شحمة بلون زاوي (08:57)
        faceWeight, false, true, s > 0);
    }
    /* عين مائلة مع انحناء الوجه: القرص المستوي كان نصفه مدفونًا
       ونصفه طافيًا فلا يقرأ إلا نقطة القزحية (نقد seq411) */
    const eye = { u: [0.85, 0, -s * 0.53], v: [0, 1, 0] }; // بياض أطول التفافًا (11:57)
    const eyeDz = 0.0004; // أقل عملة (11:57) // عين أقل بروزًا كعملة، وبعيد بنفس قطاعات منخفض (10:27) // عين في محجرها لا قرص طافٍ (09:57) // عين بارزة من سطح الرأس بكل مستوى (09:12)
    /* عين قاعدة في محجرها لا عملات طافية 3-5مم: بياض شبه مستوٍ
       مع الجلد، قزحية 12مم مقصوصة بالجفن رأسيًا فلا تقرأ شقًا،
       وإطار جفن علوي/سفلي بلون الجلد (مراجعة 12، −40 مثلثًا) */
    if (!farDetail) tube([ring(s * 0.0315 * eyeGap, 1.604, 0.0734 + eyeDz, 0.0155, 0.0060, eye), // بياض أضيق فلا نظرة جانبية (r217)
          ring(s * 0.0315 * eyeGap, 1.604, 0.0754 + eyeDz, 0.0153, 0.0058, eye)],
      lowDetail ? 8 : 12, (r, a) => mix(mix(mix(
        shade(Object.assign(hex(0xf4efe4), { tile: TILE.cotton }), 0.97 + 0.02 * Math.sin(a) - 0.07 * smooth(Math.sin(a), 0.35, 0.95) - 0.03 * Math.abs(Math.cos(a)) ** 3), // بياض أفتح (11:57)
        shade(skin, 0.42), smooth(Math.sin(a), 0.86, 0.99)), // رمش أحدّ لا يأكل الارتفاع (11:57)
        shade(skin, 0.60), smooth(-Math.sin(a), 0.70, 0.97) * 0.18),
        Object.assign(hex(0xb98a7a), { tile: TILE.skin }), 0.35 * smooth(-s * Math.cos(a), 0.82, 0.99)), // لحمة داخلية (11:57)
      faceWeight, false, true, true);
    tube(lowDetail ? [ring(s * 0.0315 * eyeGap, 1.604, (farDetail ? 0.0768 : 0.0760) + eyeDz, farDetail ? 0.0092 : 0.0066, farDetail ? 0.0068 : 0.0054, eye)]
        : [ring(s * 0.0315 * eyeGap, 1.604, 0.0758 + eyeDz, 0.0072, 0.0058, eye), // قزحية أوضح (r217)
           ring(s * 0.0315 * eyeGap, 1.604, 0.0764 + eyeDz, 0.0042, 0.0036, eye)],
      seg(10), (r, a) => mix(shade(Object.assign(hex(lowDetail ? 0x3a2412 : 0x4a2c14), { tile: TILE.cotton }), lowDetail ? 1 : r.rx > 0.005 ? 0.62 : 1.28), Object.assign(hex(0xd8e2e2), { tile: TILE.cotton }), (lowDetail ? 0.30 : r.rx > 0.005 ? 0.06 : 0.38) * Math.exp(-(((a - 0.8) / 0.55) ** 2))), faceWeight, false, true, true); // لمعة مقروءة (11:57)
    if (!farDetail) tube([ring(s * 0.0315 * eyeGap, 1.604, (lowDetail ? 0.0764 : 0.0768) + eyeDz, 0.0016, 0.0015, eye)], // بؤبؤ أصغر من القزحية (11:57)
      seg(8), () => hex(0x140d08), faceWeight, false, true, true);
    // حاجب أرفع ملاصق للجبهة لا سجق طافٍ
    tube([ring(s * 0.011, 1.6220 + (glasses ? 0.0030 : 0) + (farDetail && glasses ? 0.0025 : 0), 0.0853, (farDetail ? 0.0024 : 0.0018) * browK, 0.0010, { u: [0, 1, 0], v: [0, 0, 1] }), // طرف داخلي مرفوع: ميل 12° لا 21° غاضب (11:27) // حاجب مسطح لا سجق بارز (11:42)
          ring(s * 0.020, 1.6245 + (glasses ? 0.0030 : 0), 0.0810, (farDetail ? 0.0034 : 0.0033) * browK, 0.0012, { u: [0, 1, 0], v: [0, 0, 1] }),
          ring(s * 0.034, 1.6255 + (glasses ? 0.0030 : 0), 0.0758, (farDetail ? 0.0036 : 0.0032) * browK, 0.0012, { u: [0, 1, 0], v: [0, 0, 1] }),
          ring(s * 0.046, 1.6240 + (glasses ? 0.0030 : 0), 0.0647, (farDetail ? 0.0028 : 0.0024) * browK, 0.0011, { u: [0, 1, 0], v: [0, 0, 1] }),
          ring(s * 0.055, 1.6188 + (glasses ? 0.0030 : 0), 0.0530, (farDetail ? 0.0016 : 0.0012) * browK, 0.0009, { u: [0, 1, 0], v: [0, 0, 1] })], // طرف داخلي لا يخترق قضيب النضارة وحاجب بعيد يقرأ (10:42) // حاجب 5 حلقات يتبع الجبهة وذيله لا يطفو 9.6مم (10:27) // حاجب 50مم بقوس وذيل هابط (09:27) // حاجب أسمك وأقرب للعين (08:57) // حاجب 43مم بارز بذيل هابط (08:42) // حاجب قوس رفيع فوق إطار النظارة (08:12) // وسط أسمك وطرفان مدببان يقرأ من بعيد بلا شريط (seq585) // ذيل حاجب مدبب هابط (11:42)
      farDetail ? 4 : 6, (r, a) => shade(hijab ? hex(0x4a3423) : hair, ((hair[0] + hair[1] + hair[2]) / 3 > 0.35 ? (farDetail ? 0.62 : lowDetail ? 0.70 : 0.80) : 0.86) * (1 - 0.25 * smooth(Math.abs(r.c[0]), 0.040, 0.056)) * (0.96 + 0.04 * Math.max(0, Math.sin(a)))), faceWeight, true, true, s > 0); // أعلى الحاجب مضيء بلا مطابقة لون بؤبؤ (11:42) // حاجب أفتح وذيله يتلاشى (11:27) // حاجب رمادي كان أفتح من جلد البواب (10:42) // حاجب بسطوع الشعر لا بوجود طاقية (07:27) // حاجب 6 قطاعات يمول الأنف وأعلاه مضيء (11:42)
  }
  if (!farDetail) { /* فم: شفتان مدببتا الزوايا بينهما جلد، ولون مشتق
       من الجلد — الأنبوبان الغليظان المتلامسان كانا بقعة (seq411) */
    const lip = { u: [0, 1, 0], v: [0, 0, 1] };
    /* لون شفة مضاعِف من الجلد: المزج الثابت كان يمحو الفم على
       الجلد الغامق؛ زوايا بارزة فعلًا وخط فم غامق (مراجعة 12) */
    const lipU = skin.map((v, i) => v * [0.88, 0.62, 0.62][i]); lipU.tile = TILE.skin; // تشبع أخف (08:57)
    const lipL = skin.map((v, i) => v * [0.94, 0.70, 0.70][i]); lipL.tile = TILE.skin;
    tube([ring(-0.0265, 1.5360, 0.0742, 0.0016, 0.0018, lip),
          ...(lowDetail ? [] : [ring(-0.0165, 1.5382, 0.0788, 0.0031, 0.0030, lip)]),
          ring(-0.006, 1.5392, 0.0804, 0.0037, 0.0040, lip), // قوس كيوبيد بارز لا خط (11:57)
          ring(0, 1.5384, 0.0810, 0.0034, 0.0042, lip), ring(0.006, 1.5392, 0.0804, 0.0037, 0.0040, lip),
          ...(lowDetail ? [] : [ring(0.0165, 1.5382, 0.0788, 0.0031, 0.0030, lip)]),
          ring(0.0265, 1.5355, 0.0742, 0.0016, 0.0018, lip)], // زوايا فوق سطح الجلد (11:57)
      seg(8), (r, a) => shade(lipU, (1 - 0.55 * Math.max(0, -Math.cos(a)) ** 2)
        * (1 - 0.28 * smooth(Math.abs(r.c[0]), 0.016, 0.027))
        + 0.07 * Math.exp(-((r.c[0] / 0.009) ** 2)) * Math.max(0, Math.sin(a))), // زوايا غامقة ومركز يلتقط ضوءًا (07:42)
      faceWeight, true, true, false);
    tube([ring(-0.0250, 1.5306, 0.0746, 0.0024, 0.0019, lip),
          ...(lowDetail ? [] : [ring(-0.0145, 1.5301, 0.0792, 0.0039, 0.0031, lip)]),
          ring(0, 1.5298, 0.0804, 0.0048, 0.0044, lip), // شفة سفلى ممتلئة (11:57)
          ...(lowDetail ? [] : [ring(0.0145, 1.5301, 0.0792, 0.0039, 0.0031, lip)]),
          ring(0.0250, 1.5306, 0.0746, 0.0024, 0.0019, lip)],
      seg(8), (r, a) => shade(lipL, (1 - 0.45 * Math.max(0, Math.cos(a)) ** 2)
        * (1 - 0.28 * smooth(Math.abs(r.c[0]), 0.014, 0.0235))
        + 0.09 * Math.exp(-((r.c[0] / 0.009) ** 2)) * Math.max(0, Math.sin(a))),
      faceWeight, true, true, false);
    /* خط تماس حقيقي غائر بين الشفتين (فجوة 1.4مم): الشفتان كانتا
       متداخلتين 0.2مم فلا خط ينجو على مقياس الصورة (seq585).
       +48 مثلثًا معلنة، بلا أي شبكة/رسم إضافي. */
    { // خط تماس في المستويين: العالي +48، والمنخفض 24 ممولة من حذف البؤبؤين (صافي -40)
      const contact = skin.map((v, i) => v * [0.42, 0.30, 0.30][i]); contact.tile = TILE.skin; // أخدود لا شريط أحمر (08:57)
      if (lowDetail) tube([ring(-0.0215, 1.5335, 0.0766, 0.0008, 0.0012, lip),
            ring(0, 1.5335, 0.0800, 0.0010, 0.0012, lip),
            ring(0.0215, 1.5335, 0.0766, 0.0008, 0.0012, lip)],
        4, r => shade(contact, 1 + 1.1 * smooth(Math.abs(r.c[0]), 0.013, 0.023)), faceWeight, false, false, false); // أغطية مدفونة في الزوايا محذوفة (11:27)
      else tube([ring(-0.0215, 1.5345, 0.0778, 0.0004, 0.0010, lip),
            ring(0, 1.5330, 0.0810, 0.00055, 0.0006, lip), // أخدود منحني غائر (11:57)
            ring(0.0215, 1.5345, 0.0778, 0.0004, 0.0010, lip)], // خط فم ظاهر وسطًا غائر زوايا (08:12)
        4, r => shade(contact, 1 + 1.1 * smooth(Math.abs(r.c[0]), 0.013, 0.023)), faceWeight, false, false, false); // خط تماس 4 قطاعات يمول الشفتين (11:42)
    }
  }

  /* ثنية الحجاب: تتسع فوق الكتف ثم تسقط شبه عمودية، بحافة مفتوحة */
  if (hijab) {
    const hemDy = k => a => k * (-0.014 * Math.max(0, Math.sin(a)) ** 2
      - 0.026 * Math.exp(-(((Math.atan2(Math.cos(a), Math.sin(a)) - 0.18) / 0.55) ** 2)) * Math.max(0, Math.sin(a)) // نقطة أعرض وأخف وأكثر لا تماثلًا (11:42)
      - 0.028 * Math.max(0, -Math.sin(a)) ** 2 - 0.009 * Math.abs(Math.cos(a)) ** 2 // ظهر يتدلى أطول من الجنبين (11:42)
      + 0.010 * Math.max(0, Math.sin(a)) * Math.cos(a)
      - 0.0025 * (0.5 + 0.5 * Math.cos(foldN * (a - Math.PI / 2) + 0.52)) ** 1.5 * // حافة وزن قماش (11:57) // تموج حافة 4مم لا أسنان شراشيب (11:42)
        Math.sin(a) ** 2);
    /* ثنية تلاصق الصدر بفجوة ثابتة ~12مم بدل إسفين طافٍ 32مم
       عند الحافة كان يقرأ لوحًا مسطحًا عريضًا (نقد seq411) */
    const drape = [ // آخر عنصر تظليل الحلقة: حافة ملفوفة بعودة داخلية لا شطفة 45° (seq487)
      [1.552, 0.074, 0.078, 0.002, 0, 0.92], [1.488, // انسياب فك-كتف بلا كسر مصباح (11:57)
         0.098, 0.096, -0.003, 0, 1],
      [1.466, 0.142, 0.112, -0.004, 0, 1], [1.438, 0.163, 0.121, -0.006, 0, 1], [1.392, 0.174, 0.128, 0.001, 0, 1],
      [1.355, 0.168, 0.122, 0.002, 0.25, 1], [1.300, 0.162, 0.124, 0.002, 0.65, 1], // منحنى S لا جدار عمودي (08:57)
      [1.264, 0.1595, 0.1275, 0.001, 1, 1.02], [1.257, 0.1545, 0.1225, 0.001, 0.99, 0.82], // حافة ملفوفة بتباين أهدأ لا شريط مطاطي (11:42)
      [1.271, 0.1510, 0.1190, 0.001, 0.94, 0.72], [1.289, 0.1500, 0.1180, 0.001, 0.88, 0.84], // حافة لا تقطع الجذع ولا تتوهج خلفًا وعودة أهدأ (10:27) // عودة غير موازية وبطن غامق يقرأ قماشًا لا لوح 4.5مم (09:57)
    ];
    /* 36 قطاعًا بدل 28: حافة الثنية كانت مسننة شراشيب لأن 5 طيات
       على 28 قطاعًا تعني 5.6 عيّنة للطية وشرائط ظل تنتهي فجأة */
    tube(drape.map(([y, rx, rz, z, k, sh]) => ring(0, y,
      z + (robe ? 0 : 0.005), (rx + (robe ? 0.025 * clamp01((1.50 - y) / 0.24) : 0)) * (1 + 0.05 * Math.max(0, clampBuild(opts.build) - 1)), rz * (robe ? 1.10 : 0.90), { // ثنية أوسع فوق العباية فلا رقع كتف (11:42 إثبات)
      // أمام الثنية ينزل تحت الفم/الذقن لا يغطيهما (إثبات بصري)
      dy: a => hemDy(k)(a) - (y > 1.44 ? (y - 1.44) * 0.50 * Math.max(0, Math.sin(a)) ** 3 : 0) // حافة مدسوسة تحت الذقن لا لوح أمامها (10:42)
        - (0.016 + 0.009 * Math.cos(a)) * smooth(y, 1.26, 1.38) * (1 - smooth(y, 1.44, 1.52)) * Math.abs(Math.cos(a)) ** 2, sh, // منحدر كتف أوسع وأقل تماثلًا (11:42) // منحدر كتف غير متماثل بلا كسر (09:57) // منحدر كتف لا غطاء مصباح (09:12)
      // قيعان مقصوصة عند -0.15: تلاصق الصدر ولا تغوص فيه فتظهر العباية رقعًا
      mod: a => 1 + 0.048 * Math.exp(-(((y - 1.385) / 0.13) ** 2)) * // غطاء كتف أوسع (11:57) // غطاء كتف يبتلع قمم العباية بلا رقع سوداء (11:42 إثبات) // غطاء بلا كسر منحدر (07:27)
          Math.abs(Math.cos(a)) ** 3 // غطاء قطري أعرض يبتلع قمم طيات العباية (07:42)
        + 0.046 * Math.max(0, Math.min(1, (1.50 - y) / 0.24)) * (0.95 + 0.10 * Math.cos(a - 0.85) + 0.08 * Math.cos(2 * (a - Math.PI / 2) + 0.7)) * // عمق كل طية يختلف عن جارتها (11:42) // طيات تبدأ أعلى فلا قشرة ناعمة من الذقن للصدر (10:42) // طيات أعمق غير متساوية (09:57)
        ((f) => f > 0 ? 0.86 * f ** 1.25 : ((y > 1.28 ? 0.22 : 0.30) + 0.08 * Math.max(0, Math.sin(a)) ** 2) * f)(Math.cos(foldN * (a - Math.PI / 2) + 1.05 * (1.42 - y) + 0.35) + 0.30 * Math.cos(3 * (a - Math.PI / 2) - 0.6 * (1.42 - y) - 0.9)) // طيات غير منتظمة وقيعان أضحل (11:57) // قيعان -2..-4.5مم متباعدة بلا انتظام (11:42) // قمم مهدأة وقيعان −8مم قنوات ظل (11:27) // التواء أعمق وقمم +8.4/قيعان −4.4 بلا اختراق صدر (09:57)
        * // طيات تتدلى بالجاذبية لا حلزون (09:12) // طية قطرية أعمق للخارج (08:57) // قنوات غائرة أمامًا وطيات قطرية (07:42)
        (0.38 + 0.34 * Math.cos(a) ** 2 + 0.34 * Math.max(0, Math.sin(a)) ** 2 * (1 + 0.22 * Math.cos(a))),
    })), farDetail ? 12 : lowDetail ? 16 : 30, // ثنية 30 = 5 طيات×6 (11:57) // ثنية 32 عاليًا و16 منخفضًا مع 4 طيات (11:42) // ثنية 36 تموّل حلقة الكتف (10:27) // بعيد لا يدفع ثمن المنخفض (08:42) // 8 عينات/طية ورأس أمامي: 25 كانت أسنانًا متعرجة
      (r, a) => {
        const y = r.c[1], t = Math.max(0, Math.min(1, (1.50 - y) / 0.24));
        const env = 0.38 + 0.34 * Math.cos(a) ** 2 + 0.34 * Math.max(0, Math.sin(a)) ** 2 * (1 + 0.22 * Math.cos(a));
        const ph = foldN * (a - Math.PI / 2) + 1.05 * (1.42 - y) + 0.35; // طور لون = طور هندسة (11:42)
        const f = (Math.cos(ph) + 0.30 * Math.cos(3 * (a - Math.PI / 2) - 0.6 * (1.42 - y) - 0.9)) * env * (0.95 + 0.10 * Math.cos(a - 0.85) + 0.08 * Math.cos(2 * (a - Math.PI / 2) + 0.7));
        const fold = (0.90 + 0.10 * t) * (1 + t * ((f > 0 ? 0.06 : 0.085) * f + 0.030 * Math.sin(ph) * env)); // دهان لا يضاعف القنوات (11:42)
        return ao(shade(hijab, (r.sh ?? 1) * fold), a, 0.85); // ظل حضيض + جنب طية مضيء
      },
      r => { const y = r.c[1]; // مزج ثلاثي متصل فلا جرف وزن رأس عند الرقبة (11:42)
        const headW = 0.90 * smooth(y, 1.42, 1.54), chestW = 0.90 * (1 - smooth(y, 1.34, 1.46));
        return [['head', headW], ['neck', Math.max(0, 1 - headW - chestW)], ['chest', chestW]]; }, false, false);
  }

  /* ---- الدراعات واليدان: ميل خفيف للخارج، كف للفخذ، إبهام ---- */
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? -1 : 1;
    const armProfile = [
      /* y, x, rx, rz — دالية مندمجة في رف الكتف (تداخل 28مم بدل
         كرة منفصلة بفجوة 18مم عند قبتها، نقد seq411)، ثم خط
         مركز يبتعد تدريجيًا فتفتح فجوة ضوئية أسفل الدالية،
         وعضد أتخن من الساعد، وكف ينتهي عند المفاصل والأصابع
         صناديق منفصلة أسفله */
      [1.442, 0.146, 0.014, 0.020], [1.432, 0.156, 0.028, 0.032], // دالية تملأ منحدر الكتف لا عصاية (11:27)
      [1.418, 0.166, 0.032, 0.036], [1.400, 0.176, 0.036, 0.038],
      [1.378, 0.184, 0.044, 0.046], [1.350, 0.187, 0.0415, 0.043], // r217: دالية أقل كروية وعضد أملى
      [1.310, 0.190, 0.039, 0.0425], [1.282, 0.193, 0.0375, 0.0415], // عضد أملى لا عصاية (r217)
      [1.268, 0.194, 0.0345, 0.036], [1.261, 0.195, 0.030, 0.0325], // حافة كم أوسع فلا كرة فوق عصاية (r217) // درجة حافة كم 6مم لا تدرج كدمة (10:27) // جلد أنحف من حافة الكم
      [1.20, 0.198, 0.0345, 0.037], [1.160, 0.201, 0.0335, 0.035], // ساعد أملى (r217)
      [1.13, 0.203, 0.027, 0.0295], [1.105, 0.206, 0.028, 0.030],
      [1.09, 0.210, 0.030, 0.032], [1.04, 0.215, 0.0335, 0.037], // بطن ساعد أوضح ثم يضيق للرسغ (r217)
      [0.97, 0.220, 0.031, 0.0325], [0.91, 0.225, 0.024, 0.029],
      [0.886, 0.228, 0.0165, 0.0265], [0.848, 0.230, 0.016, 0.0315],
      [0.795, 0.232, 0.015, 0.046], [0.780, 0.232, 0.0125, 0.043], // جدار ويب متراجع: V بين الأصابع (11:57) // كف لا يبرز كجدار ويب بين الأصابع (10:42) // كف أعرض بأصابع أطول (08:42) // معصم بيضاوي 33x53 وكف أعرض (07:57) // كف ينساب للمفاصل لا مجداف (07:42) // كف أرق/أضيق لا مجداف (seq627)
    ];
    /* تجويف كتف أصغر يبقى مع الصدر حتى لا تنفصل الدراع عند رفعها */
    tube([ring(sx * (hijab ? 0.132 : 0.150), 1.378, 0.002, hijab ? 0.024 : 0.030, 0.036),
          ring(sx * (hijab ? 0.133 : 0.151), 1.410, 0.002, hijab ? 0.022 : 0.028, 0.034),
          ring(sx * (hijab ? 0.128 : 0.146), 1.428, 0.002, hijab ? 0.016 : 0.020, 0.024)], 4, // حلقة مكررة وغطاء مدفون محذوفان (11:27) // تجويف مخفي 4 دائمًا (10:42) // تجويف مخفي أرخص منخفضًا/بعيدًا (10:27) // تجويف بلا قرص كتف مسطح (09:12) // تجويف تحت الحجاب كليًا لا مثلثات داكنة (07:27)
      (r, a) => ao(shade(hijab || robe || shirt, clothF(a, r.c[1], 6, 0.016)), a),
      r => { const cw = 0.20 + 0.35 * smooth(1.428 - r.c[1], 0, 0.05); return [['chest', cw], [`upperArm${side}`, 1 - cw]]; }, // تجويف كتف متدرج لا خطوة (11:42)
      false, false);
    const armRings = (robe || longSleeve)
      ? [...armProfile.filter(([y]) => y !== 1.282 && y !== 1.261 && y !== 1.20 && !(robe && (y === 0.97 || y === 0.91))),
         ...(robe ? [[0.97, 0.220, 0.031, 0.035], [0.925, 0.226, 0.032, 0.037],
                    ...(lowDetail ? [] : [[0.898, 0.229, 0.035, 0.041]]), [0.891, 0.230, 0.029, 0.035]] // أسورة أعرض (11:57) // أسورة ملفوفة بشفة وعودة لا فم أنبوبة (11:27)
                  : [[0.896, 0.224, 0.029, 0.024]])] // أسورة جلابية 70x85 لا أنبوبة (10:42) // أسورة قميص أسطوانة Ø58 بخطوة 10مم عن الرسغ لا أنبوب مدبب (09:57)
        .sort // أسورة متدرجة لا بوق مفاجئ (09:12)
        ((p, q) => q[0] - p[0]) : armProfile; // أسورة جلابية 70×82مم مفتوحة (08:57)
    // حلقة شفة أسورة بدل حلقة عضد مستقيمة: صفر مثلثات صافي (seq585)
    /* بدل قماش حقيقي صغير: القصير 2.5مم لا جرس، والطويل/جلابية
       فوق بروفايل أنحف فلا بالون ساعد (مراجعة 12) */
    const shortSleeve0 = !robe && !longSleeve;
    const sleeveOff = y => robe ? 0.0065 * clamp01((y - 0.894) / 0.25)
      : longSleeve ? 0.0025 * clamp01((y - 0.894) / 0.15) : 0; // أسورة تلتصق بالرسغ لا بوق (08:42)
    const robeOffX = y => (0.008 + 0.006 * smooth(y, 1.02, 1.34)) * (1 - 0.65 * smooth(y, 1.38, 1.434)) * clamp01((y - 0.852) / 0.039); // لا ينفخ الكف تحت الأسورة (11:27) // كم يضيق عند الكوع ويتسع عند الأسورة فقط (11:42)
    const robeOffZ = y => (0.010 + 0.006 * smooth(y, 1.02, 1.34)) * (1 - 0.65 * smooth(y, 1.38, 1.434)) * clamp01((y - 0.852) / 0.039); // حجم كم للداخل فلا فجوة ضوئية ولا عصاية (10:42) // كم واسع لا أنبوبة (08:57)
    /* كم قصير: قبة مسطحة وعمق أقل فلا كرة/جرس من بعيد (07:42) */
    const SHORT_OFF = { 1.434: [0.004, 0.0025], 1.428: [0.0045, 0.0015], 1.418: [0.0025, 0.0005],
      1.400: [0.0015, 0], 1.378: [0.0015, 0], 1.350: [0.0025, 0.0008], 1.310: [0.0025, 0.0012],
      1.282: [0.001, 0.0018], 1.268: [0.0015, 0.002] }; // شفة كم فوق الجلد لا شريط كدمة (09:12) // حافة كم داخل خط الدالية (08:42) // حافة كم لا أعرض من الدالية (08:12)
    const offX = y => shortSleeve0 ? (SHORT_OFF[y]?.[0] ?? 0) : robe ? robeOffX(y) : sleeveOff(y);
    const offZ = y => shortSleeve0 ? (SHORT_OFF[y]?.[1] ?? 0) : robe ? robeOffZ(y) : sleeveOff(y);
    const shortSleeve = shortSleeve0;
    tube(armRings.map(([y, lx, rx, rz]) => ring(sx * (hijab && robe && y >= 1.434 ? lx - 0.006 : lx + (robe ? (0.002 + 0.004 * smooth(y, 0.90, 1.16)) * (1 - 0.40 * smooth(y, 1.34, 1.44)) : 0)), y, // مركز كم للخارج: فتحة ضوئية (11:57) // قبة كم مدسوسة تحت الثنية (07:42)
        0.006 - 0.014 * Math.exp(-(((y - 1.13) / 0.05) ** 2)) // كوع لورا
        + 0.008 * Math.max(0, Math.min(1, (0.95 - y) / 0.10))
        - (robe ? 0.010 * clamp01((y - 0.92) / 0.25) : 0), // تدلي قماش خلفي واليد ثابتة (08:57)
        rx * (hijab && robe && y >= 1.434 ? 0.68 : 1) + offX(y), rz + offZ(y), {
        mod: a => 1 // طيات هندسية وباطن مسطح وعضد/ثلاثية: لا أنبوب دائري (seq627)
          + (shortSleeve && y > 1.26 ? (lowDetail ? 0.014 : 0.022) * clamp01((1.365 - y) / 0.085) // تخديد أهدأ بعيدًا عن القبة (07:42)
              * Math.cos(3 * (a - sx * 0.55)) : 0)
          + (robe && y > 0.885 ? 0.085 * clamp01((1.44 - y) / 0.34) * (y < 0.94 ? 0.55 : 1)
              * Math.cos(2 * (sx > 0 ? a : Math.PI - a) + 0.8 * (1.30 - y)) : 0) // لوحا تدلٍّ عريضان من الدالية لا عصاية (11:27)
           + (robe && y > 0.888 ? 0.10 * clamp01((1.36 - y) / 0.22) * Math.max(0, -Math.sin(a)) ** 2 : 0) // حد ظهر يمتد للساعد (08:57)
          - (robe ? 0.10 : 0.07) * Math.max(0, -sx * Math.cos(a)) ** 2 * (y > 1.13 ? 1 : 0.4)
          + (y < 1.27 && y > 1.14 ? 0.045 * Math.max(0, Math.sin(a)) ** 2 : 0)
          + (y < 1.25 && y > 1.12 ? 0.040 * Math.max(0, -Math.sin(a)) ** 2 : 0),
        dy: a => shortSleeve && y <= 1.282 && y >= 1.268 // حافة مائلة أطول خارجيًا
          ? -(y === 1.268 ? 0.003 : 0.0015) * Math.max(0, sx * Math.cos(a)) ** 1.5 : 0, // لا نقطة جرس خارجية (07:42)
        })), seg(12), // 12 لا 14: ثمن مثلثات عقلات الأصابع
      (r, a) => {
        const y = r.c[1];
        const sleeve = robe || shirt; // الجلابية كمّها من لونها حتى الرسغ
        if (y < 0.888) { // ظهر يد أفتح وراحة أغمق وشريط مفاصل (seq627)
          const dorsal = Math.max(0, sx * Math.cos(a));
          return ao(shade(skin, 0.90 + 0.10 * dorsal
            - 0.07 * Math.exp(-(((y - 0.788) / 0.014) ** 2)) * dorsal), a, 0.5);
        }
        if (robe || longSleeve) {
          if (y > 0.94) return ao(shade(sleeve, (robe
              ? 0.94 + 0.055 * clamp01((1.44 - y) / 0.34) * Math.cos(2 * (sx > 0 ? a : Math.PI - a) + 0.8 * (1.30 - y)) // دهان بطور هندسة الكم (11:27)
              : clothF(a, y, 6, y > 1.34 ? 0.016 : 0.04))
            * (hijab && y > 1.34 ? 0.72 : 1)
            * (1 - (robe ? 0.30 : 0.16) * Math.max(0, -sx * Math.cos(a)) ** 2
                * (robe ? 1 : smooth(y, 1.02, 1.18)) * (1 - smooth(y, robe ? 1.38 : 1.34, robe ? 1.45 : 1.44))) // شق ضوئي بطول الكم
            * (robe ? 1 : patternF(a, y))
            * (1 - 0.10 * Math.exp(-(((y - 1.13) / 0.022) ** 2)) * Math.max(0, -Math.sin(a)))), a); // ثنية كوع
          return ao(shade(sleeve, robe ? (y > 0.894 ? 0.94 : 0.58) : (y > 0.898 ? 0.88 : 0.85)), a); // شفة أسورة مضيئة وبطنها غامق (11:27)
        }
        if (y > 1.275) { // لون طية بنفس طور الهندسة + تجعيدة فتحة كم (seq627)
          const foldEnv = clamp01((1.365 - y) / 0.085);
          const crease = y > 1.31 && y < 1.40 && Math.abs(Math.sin(a)) > 0.8
            && sx * Math.cos(a) < 0 ? 0.85 : 1;
          return ao(shade(shirt, crease * patternF(a, y) * (1 + 0.055 * foldEnv * Math.cos(3 * (a - sx * 0.55))) // تباين ينجو من البعد وبطور الهندسة (07:27)
            * (1 - 0.22 * Math.max(0, -sx * Math.cos(a)) ** 2 * (1 - smooth(y, 1.36, 1.45))) // ظل إبط يرسم خط الكم
            * (y >= 1.40 ? 0.99 : 1)), a); // لا شريط خط استواء يقسم القبة (07:42)
        }
        if (y > 1.262) return ao(shade(shirt, 0.90), a); // لا كدمة داكنة على العضد (08:42) // ظل تحت الحافة يفصل الكم عن الجلد من بعيد (07:27)
        return ao(skin, a, 0.7);
      },
      (r, a) => {
        const y = r.c[1];
        if (y > 1.34) { const w = jointWeight(y, 1.42, 0.06, 'chest', `upperArm${side}`);
          const outer = 0.25 + 0.75 * Math.max(0, sx * Math.cos(a ?? 0)); // دالية خارجية تدور مع الذراع لا مربوطة بالصدر (09:27)
          const innerFloor = 0.35 * Math.max(0, -sx * Math.cos(a ?? 0)) * (1 - smooth(y, 1.34, 1.44)); // إبط داخلي يبقى مع الصدر فلا ثقب رفع (11:42)
          const cw = Math.max(w[0][1] * (1 - outer) + w[0][1] * outer * 0.25, innerFloor);
          return [['chest', cw], [`upperArm${side}`, 1 - cw]]; }
        if (y > 0.99) { const back = Math.max(0, -Math.sin(a ?? 0)), front = Math.max(0, Math.sin(a ?? 0));
          return jointWeight(y, 1.13 - 0.015 * back + 0.015 * front, // نتوء كوع يتبع الساعد وثنية تنطوي (09:27)
            0.055 + 0.015 * back - 0.010 * front, `upperArm${side}`, `forearm${side}`); } // ثني كوع موزع لا انهيار حلوى (11:42)
        return jointWeight(y, 0.87, 0.032, `forearm${side}`, `hand${side}`);
      }, false, true); // قمة ذراع مدفونة في الجذع محذوفة (10:42)
    /* أصابع حقيقية بصناديق متدرجة (12 مثلثًا للقطعة): الكف
       المسطح المدهون بخطوط كان بلا أصابع (نقد seq411). قطعتان
       لكل إصبع في العالي وقطعة في المنخفض، أطراف متدرجة
       ووسطى أطول، وثنية خفيفة للداخل */
    for (const [fname, z, lens] of FINGERS) {
      const fw = { index: 0.0070, middle: 0.0072, ring: 0.0069, pinky: 0.0060 }[fname]; // أضيق عرضًا ففواصل حقيقية (11:57)
      const hx0 = { index: 0.0088, middle: 0.0090, ring: 0.0085, pinky: 0.0073 }[fname]; // سمك تماس محفوظ مع طور جديد (11:57)
      const y1 = KNUCKLE_Y - lens[0], y2 = y1 - lens[1], y3 = y2 - lens[2];
      /* أنبوب متصل واحد لكل إصبع (11:27): 9 حلقات برؤوس مفاصل
         وخصور ووسادة ممتلئة وقبة، بدل 3 مناشير بصناديق مسطحة
         ملزوقة في حافة الموبايل. المنخفض 4 حلقات بنفس الأنبوب. */
      const spec = farDetail
        ? [[KNUCKLE_Y + 0.006, 0.95, 0], [y1, 0.96, 0.0009], [y2, 0.89, 0.0018], [y3 + 0.002, 0.68, 0.0026]] // بعيد يستخدم عظمة القريبة وطرف كليل (11:42)
        : lowDetail
        ? [[KNUCKLE_Y + 0.008, 0.95, 0], [y1, 0.96, 0.0009], [y2, 0.89, 0.0018], [y3 + 0.002, 0.70, 0.0026]]
        : [[KNUCKLE_Y + 0.010, 0.92, 0], [KNUCKLE_Y - 0.002, 1.00, 0], [y1 + 0.004, 0.93, 0.0006],
           [y1 - 0.004, 0.97, 0.0009], [y2 + 0.004, 0.87, 0.0015], [y2 - 0.004, 0.90, 0.0018],
           [(y2 + y3) / 2, 0.82, 0.0022], [y3 + 0.0025, 0.74, 0.0026], [y3 - 0.0022, 0.36, 0.0030]]; // وسادة طرف كليلة لا سن قلم (11:42)
      const nailC = skin.map((v, i) => Math.min(1, v * [1.22, 1.08, 1.00][i])); nailC.tile = TILE.skin;
      tube(spec.map(([y, k, palm], ri) => ring(sx * 0.232 - sx * palm, y, z,
          hx0 * k, fw * k * (ri === 0 ? 1.10 : 1), { phase: Math.PI / 6, // رأس عند الأخدود لا وجه مسطح (11:57)
          nail: !lowDetail && ri >= 5, // ظفر 12مم يبدأ قبل المفصل الأخير (11:42)
          mod: a => 1 - 0.07 * Math.max(0, -sx * Math.cos(a)) ** 2
            + 0.03 * Math.max(0, sx * Math.cos(a)) ** 2 })), // مقطع D: وسادة مسطحة وظهر مقوس
        farDetail ? 4 : lowDetail ? 5 : 6,
        (r, a) => ao(mix(shade(skin, (0.98 + 0.04 * Math.max(0, sx * Math.cos(a))) * (1 - 0.20 * Math.abs(Math.sin(a)) ** 4)), // خياطة بين الأصابع متماثلة (11:57)
          nailC, r.nail ? 0.70 * clamp01((sx * Math.cos(a) - 0.45) / 0.35) : 0), a, 0.5),
        (r, a) => { // مزج حول المفاصل: تجعيدة كفية وشد ظهري لا وتد
          const joints = [[KNUCKLE_Y, `hand${side}`, `${fname}1${side}`],
            [y1, `${fname}1${side}`, `${fname}2${side}`], [y2, `${fname}2${side}`, `${fname}3${side}`]];
          const hw = 0.0045 + 0.0025 * Math.max(0, sx * (a === undefined ? 0 : Math.cos(a))); // مزج مفصل كفي/ظهري لا تجعيدة صلبة (11:42)
          for (const [jy, above, below] of joints) {
            const d = (r.c[1] - jy + 0.0015 * sx * (a === undefined ? 0 : Math.cos(a))) / hw;
            if (Math.abs(d) < 1) { const w = 0.5 + 0.5 * d; return [[above, w], [below, 1 - w]]; }
          }
          return [[r.c[1] > KNUCKLE_Y ? `hand${side}` : r.c[1] > y1 ? `${fname}1${side}`
            : r.c[1] > y2 ? `${fname}2${side}` : `${fname}3${side}`, 1]];
        }, false, true);
    }
    /* إبهام أنحف يبرز أمام حافة الكف فعليًا لا مدفونًا فيها،
       وكل حلقة على عظمتها (مشط/قريبة/بعيدة) */
    tube([...(farDetail ? [] : [ring(sx * 0.231, 0.845, 0.030, 0.009, 0.010)]), // قاعدة مدفونة لا حافة مفتوحة (11:27)
          ring(sx * 0.227, 0.828, 0.042, 0.0090, 0.0098), ring(sx * 0.221, 0.792, 0.054, 0.0086, 0.0095), // إبهام أسمك من السبابة ومستوى وسادته ثابت (11:42)
          ring(sx * 0.217, 0.762, 0.063, 0.0076, 0.0090),
          ...(farDetail ? [] : [ring(sx * 0.2135, 0.746, 0.070, 0.0070, 0.0080, { // وسادة إبهام مسطحة
            mod: a => 1 - 0.07 * Math.max(0, -sx * Math.cos(a)) ** 2 })]),
          ring(sx * 0.211, 0.738, 0.0715, 0.0028, 0.0036)], farDetail ? 4 : lowDetail ? 5 : 6, // طرف إبهام مقبب بحلقة أخيرة لا وجه سداسي مسطح (10:42) // إبهام بعيد 4 (10:27) // إبهام مسطح الوسادة لا سجق (09:12) // إبهام بمشط غالب لا خرطوم متساوٍ (08:42) // طرف إبهام مدبب (08:12) // طرف إبهام مدبب (07:42)
      (r, a) => r.c[1] < 0.75 && sx * Math.cos(a) > 0.30
        ? ao(mix(shade(skin, 1.02), Object.assign(hex(0xd9c9b4), { tile: TILE.skin }), 0.60 * clamp01((sx * Math.cos(a) - 0.30) / 0.50)), a, 0.7) // ظفر إبهام عريض متدرج (11:42)
        : ao(shade(skin, (0.94 + 0.08 * Math.max(0, sx * Math.cos(a))) * (1 - 0.16 * Math.abs(Math.sin(a)) ** 4)), a, 0.7),
      r => r.c[1] > 0.81 ? [[`thumb1${side}`, 0.85], [`hand${side}`, 0.15]] : r.c[1] > 0.777 ? [[`thumb1${side}`, 0.25], [`thumb2${side}`, 0.75]] : r.c[1] > 0.75 ? [[`thumb2${side}`, 0.25], [`thumb3${side}`, 0.75]] : [[`thumb3${side}`, 1]], // كل عقلة إبهام على عظمتها غالبًا لا مطاط (11:42)
      false, true);
  }

  /* ---- الرجلان والقدمان ---- */
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? -1 : 1;
    const legProfile = [
      // y, x, rx, rz, z — رضفة لقدام وبطة لورا، لا أنبوب متماثل
      [0.975, 0.092, 0.084, 0.094, 0.002], [0.93, 0.092, 0.086, 0.096, 0.002],
      [0.885, 0.091, 0.082, 0.092, 0.002], [0.84, 0.091, 0.082, 0.092, 0.003],
      [0.78, 0.090, 0.077, 0.086, 0.004], [0.68, 0.090, 0.069, 0.077, 0.005], // فخذ يتدرج للركبة لا أنبوب (r217)
      [0.612, 0.090, 0.063, 0.070, 0.006], [0.606, 0.090, 0.063, 0.070, 0.006],
      [0.588, 0.089, 0.062, 0.069, 0.006], [0.582, 0.089, 0.061, 0.068, 0.006],
      [0.58, 0.089, 0.061, 0.068, 0.006], [0.505, 0.089, 0.057, 0.058, 0.008],
      [0.478, 0.089, 0.049, 0.062, 0.016], [0.435, 0.088, 0.056, 0.057, -0.002], // رضفة بارزة بجوفين (seq627)
      [0.38, 0.088, 0.057, 0.062, -0.010], [0.31, 0.087, 0.056, 0.059, -0.008],
      [0.23, 0.086, 0.052, 0.054, -0.004], [0.178, 0.086, 0.050, 0.053, -0.006],
      [0.165, 0.086, 0.050, 0.053, -0.008], [0.130, 0.086, 0.052, 0.054, -0.010],
      [0.108, 0.086, 0.052, 0.054, -0.012], [0.085, 0.086, 0.044, 0.047, -0.012], // حافة بنطلون فوق ياقة الحذاء لا ذائبة فيه (07:27)
      [0.060, 0.086, 0.035, 0.039, -0.012],
    ];
    // حلقات حافة الشورت لمن يلبسه فقط، لا تكلفة مثلثات على الكل
    const legRings = shorts ? legProfile
      : legProfile.filter(([y]) => ![0.612, 0.606, 0.588, 0.582].includes(y));
    const robeK = y => robe ? 0.80 + 0.20 * clamp01((0.84 - y) / 0.18) : 1; // فخذ مخفي أصغر (11:57) // فخذ مخفي تحت الجلابية كان يخترقها قطريًا عند الورك (مثلثات سودا)
    const LEG_OFF = { 0.478: [0.052, 0.060, 0.010], 0.435: [0.055, 0.058, 0.000], 0.38: [0.060, 0.064, -0.010], 0.31: [0.0575, 0.060, -0.009], 0.23: [0.051, 0.053, -0.005], 0.178: [0.042, 0.045, -0.007], 0.165: [0.0405, 0.044, -0.008], 0.130: [0.043, 0.046, -0.009], 0.108: [0.044, 0.048, -0.006], 0.085: [0.048, 0.054, -0.004], 0.060: [0.033, 0.037, -0.016] }; // بطة أوضح وكاحل أنحف (r217) // تضييق تدريجي حافة 86×92مم (08:57) // بنطلون فقط: تدرج ساق وحافة فوق الحذاء (07:57)
    tube(legRings.map(([y0, lx, rx0, rz0, z0]) => { const ov = shorts ? null : LEG_OFF[y0];
        const y = ov && y0 === 0.165 ? 0.138 : ov && y0 === 0.130 ? 0.128 : ov && y0 === 0.108 ? 0.104 : ov && y0 === 0.085 ? 0.086 : y0; // حافة أخفض تغطي الحذاء (11:57) // حافة أعلى تكشف شرابًا وأربطة (09:57)
        const [rx, rz, z] = ov || [rx0, rz0, z0]; return ring(sx * lx, y, z,
        rx * robeK(y) + (shorts && y > 0.582 ? 0.007 : 0), // شورت قماش أوسع من الرجل
        rz * robeK(y) + (shorts && y > 0.582 ? 0.007 : 0), shorts ? {} : {
        dy: a => (y === 0.086 ? 0.002 * Math.max(0, Math.sin(a)) ** 2 - 0.003 * Math.max(0, -Math.sin(a)) ** 2 : y === 0.104 ? 0.45 * (0.002 * Math.max(0, Math.sin(a)) ** 2 - 0.003 * Math.max(0, -Math.sin(a)) ** 2) : 0), // أمام 95 وخلف 88: كسر كاحل (09:57) // كسرة على الحافة نفسها ترتاح على اللسان (09:12) // كسرة على اللسان لا ابتلاع ياقة (08:57) // كسرة أمام على اللسان وخلف أقصر (08:42)
        mod: a => 1 + (y === 0.104 ? 0.050 : y === 0.128 ? 0.030 : y === 0.138 ? 0.012 : y === 0.086 ? 0.045 : 0) * Math.cos(3 * a - sx * 0.6) // طيات تكديس ±4مم عند الحافة (09:57) // طيات لا تنفخ الحافة (08:57)
          + (y > 0.13 && y < 0.90 ? 0.018 * Math.exp(-((Math.cos(a) / 0.30) ** 2)) * (Math.sin(a) > 0 ? Math.sin(a) : -0.65 * Math.sin(a)) : 0) }); }), robe ? 8 : seg4(12), // رجلان مخفيتان تحت الجلابية 8 دائمًا (10:42) // رجلان مخفيتان؛ منخفض يموّل (seq627) // ساق 12 تموّل (10:27)
      (r, a) => {
        const y = r.c[1], s = Math.sin(a), c = Math.cos(a);
        if (shorts) { // شورت كورة: حلقات متقاربة عند الحافة فلا شريط رمادي مسنن
          if (y > 0.609) return ao(shade(pants, clothF(a, y, 4, 0.02)), a);
          if (y > 0.585) return ao(Object.assign(hex(0xd0d0cc), { tile: TILE.knit }), a, 0.6);
          if (y > 0.17) return ao(skin, a, 0.7);
          return ao(shade(Object.assign(hex(0xc6c0b1), { tile: TILE.knit }), y > 0.15 ? 0.85 : 1), a, 0.5); // شراب سادة مدبب مع الكاحل
        }
        if (y < 0.086) return ao(Object.assign(hex(0x6b6257), { tile: TILE.knit }), a, 0.6); // شراب أفتح يفصل الحافة عن الحذاء (09:57) // شراب غامق لا كاحل عارٍ في حذاء رسمي (08:42)
        let base = shade(pants, clothF(a, y, 4, 0.022));
        if (Math.abs(c) < 0.13 && Math.abs(s) > 0.9 && y < 0.90) base = shade(pants, s > 0 ? 1.04 : 0.97); // خط كي
        if (s > 0.45 && sx * c > 0.5 && sx * c < 0.88 && y > 0.84) base = shade(pants, 0.88); // جيب خارجي فقط لا باطن فخذ (08:12)
        if (s < -0.65 && y > 0.80 && y < 0.90) base = shade(pants, 0.84); // جيب خلفي
        if (s < -0.65 && y > 0.44 && y < 0.50) base = shade(base, 0.88); // ثنية خلف الركبة (07:27)
        if (y < 0.094) base = shade(pants, 1.12); else if (y < 0.109) base = shade(pants, 0.96); else if (y < 0.129) base = shade(pants, 0.93); // ثنية حافة تلتقط ضوءًا لا تذوب في الحذاء (09:57) // لا أشرطة حمار وحشي (09:12) // خياطة حافة لا شريط (07:57) // ثنية حافة، لا كاحل أسود تحت العباية (seq585)
        return ao(base, a);
      },
      (r, a) => {
        const y = r.c[1];
        if (y > 0.72) return jointWeight(y, 0.90, 0.06, 'hips', `thigh${side}`);
        if (y > 0.28) { const front = Math.max(0, Math.sin(a ?? 0)), back = Math.max(0, -Math.sin(a ?? 0));
          return jointWeight(y, 0.47 - 0.022 * front + 0.025 * back, // رضفة تتبع الفخذ وثنية خلفية تنطوي (09:27)
            0.065 - 0.015 * front, `thigh${side}`, `shin${side}`); } // ثني ركبة موزع على مقطعين (11:42)
        return jointWeight(y, 0.071, 0.011, `shin${side}`, `foot${side}`); // حافة على الساق وشراب مع الحذاء (09:12)
      }, false, false); // قاع رجل داخل الحذاء وقمتها في الحوض: بلا أغطية (11:27)
    /* قدم وحذاء: نعل فاتح ومقدمة أغمق وأربطة */
    const footProfile = [
      /* z, y, rx, ry, shape — نفس 258مم لكن الكتلة موزعة (11:27):
         كعب 54مم ولسان 66 ومقدمة تحتفظ بعرضها ثم تنحني بسرعة
         لطرف كليل 40×16، فلا مخروط مهرج طويل */
      [-0.080, 0.030, 0.029, 0.030, 0.82], [-0.070, 0.031, 0.031, 0.031, 0.84], // كعب يوازن المقدمة (11:57)
      [-0.050, 0.032, 0.0365, 0.032, 0.82], [-0.008, 0.0325, 0.0405, 0.0325, 0.88],
      [0.014, 0.029, 0.039, 0.027, 0.88], [0.038, 0.028, 0.040, 0.025, 0.92], // مشط أعلى: هضبة لا وتد (11:57)
      [0.062, 0.027, 0.044, 0.025, 0.93], [0.084, 0.025, 0.047, 0.025, 0.94], // مقدمة أعرض لا شبشب (r217)
      [0.102, 0.023, 0.047, 0.023, 0.95], [0.124, 0.021, 0.045, 0.019, 0.90],
      [0.142, 0.0185, 0.038, 0.0165, 0.85], [0.156, 0.0165, 0.032, 0.0135, 0.82],
      [0.168, 0.013, 0.021, 0.0105, 0.80], // طول 248 وطرف كليل 42x23.5 (11:57)
    ];
    tube(footProfile.filter(([z]) => !farDetail || ![0.038, 0.084].includes(z)).map(([z, y, rx, ry, shape]) => // بعيد أرخص (10:42)
      
      ring(sx * 0.086, y, z, rx, ry, { u: [1, 0, 0], v: [0, 1, 0], shape,
        mod: a => 1 - 0.02 * smooth(z, 0.124, 0.168) * Math.max(0, sx * Math.cos(a)) })), // جانب خارجي يضيق: إبهام لا مرآة (08:42)
      farDetail ? 8 : lowDetail ? 10 : 12, // قدم 12 قطاعًا بخط نعل فعلي (11:42)
      (r, a) => {
        const dark = shoe[0] + shoe[1] + shoe[2] < 0.75;
        const vy = r.c[1] + Math.sign(Math.sin(a))
          * Math.abs(Math.sin(a)) ** (r.shape ?? 1) * r.ry;
        const soleTop = 0.010 + 0.010 * (1 - smooth(r.c[2], -0.012, 0.040)); // نعل أمامي 10مم يصل الطرف (11:57) // كعب/ويلت 20مم خلفًا يتناقص عبر الخصر (11:42)
        const soleK = (1 - smooth(vy, soleTop - 0.003, soleTop)) * (1 - 0.15 * smooth(r.c[2], 0.124, 0.168)); // نعل أرفع ويتلاشى عند الطرف فلا نصل مدبب (11:27) // ويلت بالارتفاع فيظهر على الجدار الجانبي لا صفرًا (10:42) // ويلت بنفس النسبة على كل حلقة لا خط مهتز (10:27) // ويلت بارتفاع فقط لا يقطع الجدار قطريًا (09:12) // شريط نعل مقروء من الجنب (08:57)
        if (soleK > 0.02) return mix(shoe, Object.assign(dark ? hex(0x8a6f4d) : hex(0xbfb7a6),
          { tile: TILE.leather }), soleK); // خط ويلت ثابت ~10مم لا قفزة (08:42)
        if (r.c[2] <= -0.050) return shade(shoe, 0.80); // كعب يلف الجنب (07:42)
        if (r.c[2] >= 0.140) return shade(shoe, 0.88); // غطاء مقدمة 44مم (11:57) // مقدمة لا بقعة سوداء (09:57) // مقدمة مفصولة
        if (Math.abs(r.c[2] - 0.124) < 0.005 && Math.sin(a) > 0.10) return shade(shoe, 0.84); // خياطة لا لطخة (09:12) // خياطة تصل جدار الجنب (07:42)
        if (Math.sin(a) > 0.78 && r.c[2] > -0.056 && r.c[2] < 0.000) // حافة فتحة حول الكاحل (11:42)
          return shade(shoe, 0.55); // ظل فتحة حذاء حول الكاحل (08:42)
        return shoe; // الأربطة هندسة قضبان لا عمود رأس ملوّن واحد (10:42)
      },
      () => [[`foot${side}`, 1]], true, true, true);
    if (!farDetail) { // 4 قضبان رباط تصل الجنب وتُرى جانبيًا (10:42)
      const laceC = Object.assign(shoe[0] + shoe[1] + shoe[2] < 0.75
        ? hex(0xcbb99b) : shade(shoe, 0.45), { tile: TILE.knit });
      for (const [lz, ly] of [[0.008, 0.060], [0.032, 0.055], [0.056, 0.0535], [0.080, 0.0515]]) // أربطة على المشط الجديد (11:57)
        box(sx * 0.086, ly, lz, 0.026, 0.0018, 0.0028, laceC, [[`foot${side}`, 1]]); // أربطة أعرض وأرق تجلس على المشط الجديد (11:42)
    }
  }

  /* ---- إضافات الطاقم: كلها مدمجة في نفس الشبكة والرسم الواحد ---- */
  if (robe) { // جلابية/عباية أضيق بخنصرة وطيات عمودية ومرد وأزرار
    const robeRings = [ // خصر مقروء بانعطاف تحت الصدر (seq585): صدر 34.4، خصر 29، حوض 34.8، ذيل 46.8سم
      [1.482, 0.092, 0.070], [1.478, 0.126, 0.085], [1.455, 0.156, 0.106],
      [1.425, 0.168, 0.112, -0.002], [1.40, 0.174, 0.112, 0.002], // كتف أضيق منحدر (11:57) // ظهر مسطح وطرف كتف فوق الدالية (11:42)
      [1.30, 0.166, 0.106, 0.003], [1.20, 0.144, 0.094, 0.003], [1.12, 0.134, 0.086, 0.007], // خصر 268 (11:57) // خصر 282 بحز لا مخروط V (11:42)
      [1.01, 0.162, 0.107, 0.002], [0.90, 0.182, 0.126, -0.008], [0.70, 0.172, 0.112, -0.002], // لوح مقعدة أعرض وأعمق يغطي البقعة (11:57)
      [0.60, 0.166, 0.108, -0.005], [0.48, 0.174, 0.109, -0.008], [0.40, 0.182, 0.106, -0.010],
      [0.36, 0.186, 0.104, -0.011], [0.32, 0.188, 0.103, -0.0115], [0.24, 0.192, 0.110, -0.009], [0.20, 0.190, 0.109, -0.008], // اتساع عند الحافة فقط (11:57)
      [0.125, 0.194, 0.110, -0.008], // لا أسطوانة سفلية ثابتة (11:42) // ذيل بلا اتساع جرس نازل جالسًا (11:27) // ذيل 416مم وحلقة كسر فلا مخروط جالس 476مم (10:27) // اتساع عند الذيل فقط لتجمع قماش (09:57) // ظهر ينزل شبه عمودي لا مخروط (08:57) // خصر أطول وذيل فوق الكاحل لا خيمة قاعدًا (07:57) // عمق سفلي أقل: لوح أمامي يسقط عموديًا قاعدًا لا خيمة
    ];
    const backRelief = (y, c) => ({ // لوحا كتف وأخدود عمود: ظهر لا عمود واحد (seq627)
      spine: Math.exp(-((c / 0.20) ** 2)) * (0.35 + 0.65 * smooth(y, 0.45, 0.90)) * (1 - smooth(y, 1.24, 1.40)), // أخدود يمتد للذيل (08:57)
      scap: Math.exp(-(((Math.abs(c) - 0.58) / 0.19) ** 2)) * Math.exp(-(((y - 1.30) / 0.15) ** 2)), // لوحان يمتدان للخصر (11:27)
      glute: Math.exp(-(((Math.abs(c) - 0.57) / 0.20) ** 2)) * Math.exp(-(((y - 0.90) / 0.11) ** 2)),
    });
    tube(robeRings.filter(([y]) => !(lowDetail && y === 0.36)).map(([y, rx, rz, zc = 0]) => ring(0, y, zc, // حلقة ذيل أقل منخفضًا (11:42)
      rx * (hijab ? 1 - 0.22 * smooth(y, 1.26, 1.38) : 1), rz * (hijab ? 1 - 0.16 * smooth(y, 1.26, 1.38) : 1), { phase: Math.PI / (farDetail ? 10 : lowDetail ? 12 : 22), shape: y >= 1.01 ? 0.82 : y >= 0.60 ? 0.85 : 0.88, // ظهر مسطح لا أنبوب (11:57) // مقطع أقل لوحية (11:57) // طور وسط أمامي معاين (11:42) // مقطع فوق-إهليجي: ظهر مسطح وركن جنب لا أنبوب (11:42)
      /* 8 طيات رأسية تظهر من الأمام أيضًا: القمع الأمامي 85%
         والسعة المنهارة فوق الصدر كانا يخفيانها (نقد seq411)،
         وتجويف عند فتحة الرقبة حتى لا تقرأ لوحًا محدبًا */
      dy: a => (y < 0.15 ? -0.014 * Math.max(0, Math.sin(a)) ** 3
        + 0.013 * Math.max(0, -Math.sin(a)) ** 3 - 0.005 * Math.abs(Math.cos(a)) ** 3 // حافة مستوية واقفًا: أمام/خلف 22مم لا 48 (11:42)
        + 0.004 * Math.cos(a) : 0)
        - (y > 1.36 ? 0.038 * smooth(y, 1.37, 1.46) * Math.abs(Math.cos(a)) ** 2 : 0), // هبوط كتف أكبر (11:57) // انحدار كتف لا يخترق ثنية الحجاب قطريًا (11:42 إثبات)
      mod: a => { const f = Math.max(-1, Math.min(1, (-0.55 * Math.cos(2 * a + 0.10 + 0.18 * (1.30 - y)) + 0.75 * Math.cos(4 * a + 0.18 + 0.35 * (1.30 - y)) + (lowDetail ? 0 : 0.14) * Math.cos(7 * a + 4.55 + 0.70 * (1.30 - y))) / 1.25 )); // وديان على الأمام/الجنب/الخلف (11:27) // توافقية 7 تتلاشى منخفضًا لا تنعكس (08:42) // 4 طيات تنجو من البعد والمنخفض (07:57) // طيات قطرية غير متساوية (07:42) // وديان قطرية ثابتة وظهر وسط مسطح (11:42)
        const amp = Math.min(y > 0.62 && y < 1.01 ? 0.028 : 0.056, (0.030 + 0.022 * Math.max(0, Math.min(1, (1.30 - y) / 1.15)))
          * (y < 0.70 ? 1.20 - 0.10 * Math.abs(Math.cos(a)) + 0.10 * Math.max(0, -Math.sin(a)) ** 2 : 0.95 - 0.42 * Math.max(0, -Math.sin(a)) ** 2 + 0.55 * Math.max(0, -Math.sin(a)) ** 2 * smooth(0.95 - y, 0, 0.25)) * (1 + 0.18 * Math.cos(a))) // طيات ظهر هادئة فوق المقعدة فلا تلغي التضاريس (11:57) // وديان ظهر 4-7مم لا تخديد عمود (11:42) // طيات ظهر 5-10مم لا 2مم (11:27) // وديان أمامية جالسًا وغير متماثلة (09:57) // طيات ظهر حقيقية والأمام أهدأ (08:57)
          * (hijab && y > 1.26 ? 0.35 : 1); // طيات أضحل تحت الثنية فلا مثلثات (07:42)
        const { spine, scap, glute } = backRelief(y, Math.cos(a));
        const kneeBand = Math.exp(-(((y - 0.56) / 0.11) ** 2));
        const kneeLobe = 1 + kneeBand * Math.max(0, Math.sin(a)) ** 2 *
          (0.065 * Math.exp(-(((Math.abs(Math.cos(a)) - 0.62) / 0.20) ** 2))
           - 0.105 * Math.exp(-((Math.cos(a) / 0.26) ** 2))); // فصا ركبة ووادي حجر 20مم لا لوح (09:57)
        return (1 + amp *
        (1 - 0.08 * Math.exp(-(((y - 1.11) / 0.07) ** 2))) * // طيات تتقارب عند الخصر لا تُمحى (11:42)
        Math.sign(f) * Math.abs(f) ** (f < 0 ? 0.80 : 0.62) + (y < 0.48 ? 0.018 * Math.cos(6 * a + 1.7) : 0) // وديان أحدّ (11:27) // أخاديد أضيق وقمم أعرض (11:42)
         + (0.105 * scap + 0.098 * glute - 0.088 * spine - 0.016 * spine * smooth(y, 1.02, 1.22) * (1 - smooth(y, 1.36, 1.46)) + 0.015 * Math.exp(-((Math.cos(a) / 0.34) ** 2)) * (1 - smooth(y, 1.02, 1.22))) * // ظهر مسطح بلوحين لا وسط بارز 11مم (10:42) // لا خندق وسط ظهر للذيل (09:12) // تضاريس لا توسع الأنبوب جانبيًا (11:42)
          Math.max(0, -Math.sin(a)) ** 2 * (hijab && y > 1.26 ? 0.45 : 1)) * kneeLobe // تضاريس ظهر تُقرأ (08:57) // تشريح ظهر ينافس الطيات (07:42)
        * (y > 1.40 ? 1 - 0.10 * Math.exp(-(((a - Math.PI / 2) / 0.38) ** 2)) * // فتحة V ناعمة لا سن واحد (08:42)
            Math.max(0, Math.min(1, (y - 1.40) / 0.09)) *
            (y > 1.478 ? Math.max(0, 1 - (y - 1.478) / 0.012) : 1) : 1); }, // التجويف يختفي عند القمة فلا يخترق الجلد الجلابية
    })), farDetail ? 10 : lowDetail ? 12 : 22, // جلابية عالية 22 قطاعًا (11:27) تموّل حلقة الذيل (10:27)
      (r, a) => {
        const y = r.c[1], s = Math.sin(a), c = Math.cos(a);
        const rf = Math.max(-1, Math.min(1, (-0.55 * Math.cos(2 * a + 0.10 + 0.18 * (1.30 - y)) + 0.75 * Math.cos(4 * a + 0.18 + 0.35 * (1.30 - y)) + (lowDetail ? 0 : 0.14) * Math.cos(7 * a + 4.55 + 0.70 * (1.30 - y))) / 1.25 )); // وديان قطرية ثابتة وظهر وسط مسطح (11:42)
        let base = shade(robe, 1 + (0.45 + 0.55 *
          Math.max(0, Math.min(1, (1.30 - y) / 1.15))) * (rf > 0 ? 0.035 * rf : 0.105 * rf) // دهان لا يضاعف التخديد (11:42)
          * (0.92 - 0.30 * Math.max(0, -s) ** 2)); // دهان لا يرسم قمة عمود (11:57) // دهان طيات ظهر حقيقي (07:57) // دهان طيات أهدأ ومركز ظهر شبه خالٍ (07:42)
        /* فتحة رقبة ضيقة قصيرة معتمة يؤطرها شريط ياقة: الرقعة
           الواسعة الفاتحة كانت لوحًا برتقاليًا (نقد seq411) */
        if (!hijab && y > 1.44 && s > 0.55 && Math.abs(c) < (y - 1.44) * 2.2)
          return ao(shade(robe, 0.78), a, 0.9); // ياقة جلابية لا رقعة جلد على الصدر
        if (!hijab && y > 1.43 && s > 0.55 && Math.abs(c) < 0.30)
          return ao(shade(robe, 0.82), a, 0.9); // ياقة
        if (hijab && y > 1.16 && y < 1.46) // ظل تماس ثنية على العباية نفسها لا القميص المخفي (seq627)
          base = shade(base, 0.78 + 0.22 * clamp01((1.30 - y) / 0.12));
        if (s < -0.25) { const { spine, scap, glute } = backRelief(y, c);
          const lat = smooth(y, 1.02, 1.12) * (1 - smooth(y, 1.24, 1.34))
            * Math.exp(-(((Math.abs(c) - 0.78) / 0.20) ** 2));
          const trap = Math.exp(-(((y - 1.425) / 0.035) ** 2)) * (1 - Math.abs(c));
          const vent = Math.exp(-((c / 0.24) ** 2)) * (1 - smooth(y, 0.62, 0.88));
          base = shade(base, 1 + smooth(-s, 0.25, 0.85)
            * (-0.20 * spine + 0.10 * scap + 0.09 * glute - 0.12 * lat - 0.090 * trap - 0.03 * vent
              - 0.12 * Math.exp(-(((Math.abs(c) - 0.88) / 0.07) ** 2)) * smooth(y, 1.28, 1.36) * (1 - smooth(y, 1.42, 1.46)) // خط خياطة كتف (11:27)
              - 0.040 * Math.exp(-(((y - 1.11) / 0.075) ** 2)) // الخصر هندسة لا شريط دهان (11:42)
              - 0.055 * (1 - smooth(y, 0.30, 0.95)))); } // مناطق كتف/خصر/ورك/ذيل لا عمود (07:42)
        base = shade(base, 1 - 0.15 * smooth(Math.abs(c), 0.72, 0.95)
          * smooth(y, 0.92, 1.06) * (1 - smooth(y, 1.34, 1.44))); // ظل تماس ذراع على الخاصرة
        if (s > 0.88 && Math.abs(c) < 0.13 && y > 0.98)
          base = shade(base, 0.965); // ظل خياطة لا بقعة مرد (08:12) // مرد مضاعِف لا يمحو الطيات؛ الأزرار جيومتري منفصلة
        if (y < 0.15) base = shade(base, 0.88 + 0.05 * rf); // حافة ذيل مضاعِفة
        return ao(base, a, 0.9);
      },
      (r, a) => {
        const y = r.c[1];
        if (y > 1.30) return jointWeight(y, 1.44, 0.05, 'neck', 'chest');
        if (y > 1.02) return jointWeight(y, 1.16, 0.08, 'chest', 'spine');
        if (y > 0.92) return jointWeight(y, 1.00, 0.07, 'spine', 'hips');
        /* أسفل الجلابية ينسدل على الرجلين: الأمام على الفخذ ثم
           الساق عند الذيل، والظهر يتشد مع فخذ جهته — فعند الجلوس
           تغطي الفخذين والركب بدل أن تخترقها الرجلان أو يغوص
           الذيل تحت الأرض مع نزول الحوض. */
        /* تجميع على الحجر ثم سقوط على الساق، موزع على الرجلين:
           وزن حوض غالب كان ينزل بالذيل ككتلة عبر صندوق المقعد
           وتحت الأرض (seq627). تقسيم الرجلين يمنع انشقاق المشي */
        const side = Math.cos(a) < 0 ? 'L' : 'R';
        const other = side === 'L' ? 'R' : 'L';
        const f = Math.max(0, Math.sin(a));
        const gather = clamp01(((0.72 + 0.24 * f) - y) / (0.20 - 0.06 * f)); // جنب/ظهر يبقيان مع الحوض حتى تحت المقعد (11:57) // حجر يصل سطح الفخذ (08:12)
        let hipsW = 0.85 * (1 - gather) + 0.02 * gather
          + 0.28 * Math.exp(-((Math.cos(a) / 0.24) ** 2)) * Math.exp(-(((y - 0.58) / 0.16) ** 2)) * f * f; // وسط الحجر يتدلى لا يُدفع كلوح (09:57)
        const shinT = clamp01(((0.62 + 0.06 * f - 0.10 * f * f) - y) / (0.22 + 0.08 * f)); // سقوط بعد الركبة لا لوح أمامها (08:12)
        let shinW = (1 - hipsW) * shinT * 0.99 * (0.72 + 0.28 * smooth(Math.sin(a), -0.9, 0.1));
        const backK = smooth(-Math.sin(a), 0.35, 0.85); // ظهر ينسدل خلف الساقين لا يقطع المقعد (08:12)
        if (backK > 0) { const hb = 0.87 - 0.82 * clamp01((0.72 - y) / 0.62); // ذيل يتبع الساق غالبًا (08:12)
          hipsW += (hb - hipsW) * backK; shinW += ((1 - hb) * (1 - smooth(y, 0.40, 0.62)) - shinW) * backK; } // لا جر ساق للوحة الظهر (11:57)
        let thighW = Math.max(0, 1 - hipsW - shinW);
        const totW = hipsW + shinW + thighW; hipsW /= totW; shinW /= totW; thighW /= totW;
        if (y < 0.32 && shinW > 0.62 && Math.sin(a) > -0.2) { const cap = 0.55 + 0.13 * clamp01((0.32 - y) / 0.16); thighW // ذيل يتبع الساق 68% لا 85% (10:27)
           += Math.max(0, shinW - cap); shinW = Math.min(shinW, cap); } // فائض الذيل للفخذ لا الحوض فلا قفزة وزن تخترق الأرض (09:27)
        const own = 0.5 + 0.32 * Math.abs(Math.cos(a)) ** 0.5 + 0.06 * Math.exp(-(((y - 0.50) / 0.25) ** 2)) * f;
        let baseW;
        if (shinW < 0.01) { thighW += shinW; baseW = [[`thigh${side}`, thighW * own],
          [`thigh${other}`, thighW * (1 - own)], ['hips', hipsW]]; }
        else if (hipsW > 0.02) baseW = [[`thigh${side}`, thighW * own],
          [`thigh${other}`, thighW * (1 - own)], ['hips', hipsW], [`shin${side}`, shinW]];
        else { thighW += hipsW; baseW = [[`thigh${side}`, thighW * own],
          [`thigh${other}`, thighW * (1 - own)], [`shin${side}`, shinW * own],
          [`shin${other}`, shinW * (1 - own)]]; }
        /* قماش تنورة جالسًا (10:42): الأمام لوح عمودي والجنب/الظهر
           ينسدلان بجانب صندوق المقعد وخلفه بدل مخروط فوقه */
        const frontK = smooth(Math.sin(a), 0.02, 0.62); // ركن قطري يتبع الأمام فلا ينشق (11:27)
        let skirtW = frontK * clamp01((0.72 - y) / 0.26)
          + (1 - frontK) * clamp01((0.92 - y) / 0.38); // أوزان تنورة تبدأ أعلى (11:57) // لوح سفلي فقط خلف المقعد لا كل الظهر (11:42)
        skirtW *= 0.85; // يبقى 15% تتبع رجل فلا تخترق الساق الذيل ماشيًا (11:42)
        const rfW = -0.55 * Math.cos(2 * a + 0.10 + 0.18 * (1.30 - y)) + 0.75 * Math.cos(4 * a + 0.18 + 0.35 * (1.30 - y));
        skirtW *= 1 - (0.01 + 0.08 * frontK) * Math.max(0, -rfW) * clamp01((0.30 - y) / 0.18); // خلفًا شبه ثابت فلا يغوص الذيل // وديان حافة ترتفع جالسًا فتنكسر الاستقامة
        if (skirtW <= 0.01) return baseW;
        const merged = new Map(baseW.map(([n, w]) => [n, w * (1 - skirtW)]));
        const addW = (n, w) => merged.set(n, (merged.get(n) || 0) + w);
        addW('skirtFront', skirtW * frontK * 0.70); // لوح أمامي يتبع الساق أكثر فلا يقطعها (11:42)
        addW(`shin${side}`, skirtW * frontK * 0.30 * own); // وسط أمامي مقسم على الساقين لا خياطة متعرجة (11:42)
        addW(`shin${other}`, skirtW * frontK * 0.30 * (1 - own));
        addW(`skirtBack${side}`, skirtW * (1 - frontK) * 0.92 * own);
        addW(`skirtBack${other}`, skirtW * (1 - frontK) * 0.92 * (1 - own));
        addW('hips', skirtW * (1 - frontK) * 0.08);
        const top4 = [...merged.entries()].filter(([, w]) => w > 0.001)
          .sort((p, q) => q[1] - p[1]).slice(0, 4);
        const sum4 = top4.reduce((acc, [, w]) => acc + w, 0) || 1;
        return top4.map(([n, w]) => [n, w / sum4]);
      }, false, false);
    const pearl = hex(0x9a8a68); pearl.tile = TILE.cotton; // زر يقرأ على جلابية فاتحة وعباية غامقة (seq627)
    for (const [y, z] of [[1.42, 0.114], [1.35, 0.119], [1.28, 0.115], [1.21, 0.108], [1.14, 0.105]]) { // بروز أزرار منتظم والسفلي لا يدفن (10:27) // أزرار بارزة 5مم لا دهان مسطح (09:57) // خمسة أزرار بمسافة 70مم حتى الخصر لا تنتهي مبكرًا (09:27)
      if (farDetail || (hijab && y > 1.14)) continue; // لا أزرار بعيدة ولا تحت الثنية (10:27) // تحت ثنية الحجاب لا تخترقها (08:12)
      button(0, y, z, 0.0055, 0.0025, pearl, // زر 11مم لا 14 (10:27)
        [[y > 1.16 ? 'chest' : 'spine', 1]]); } // أزرار صدفية دائرية منفصلة
  }
  if (beard) { // لحية شعر بخصل وطرف U مدور لا قناع مدبب (11:27)
    const beardWhite = smooth((beard[0] + beard[1] + beard[2]) / 3, 0.30, 0.48);
    const beardShadow = Object.assign(hex(0x6f675a), { tile: TILE.hair }); // جذر أعمق (11:57) // ظل جذر أعمق
    const beardWarm = Object.assign(hex(0xb7a37f), { tile: TILE.hair });
    const beardW = faceW * (0.92 + 0.08 * jawW);
    const strandPhase = y => (1.542 - y) * 6; // خصل تتدلى لا تلتوي قطريًا
    const beardMod = (k, y) => a => { const th = a - Math.PI / 2, ph = strandPhase(y);
      return 1 - 0.55 * smooth(-Math.sin(a), 0.05, 0.65)
        + k * (0.050 * Math.cos(6 * th + ph) + 0.018 * Math.cos(11 * th - 0.6 + ph)) // خصل تكسر الحافة (11:57)
          * smooth(Math.sin(a), -0.45, 0.25); }; // طور واحد هندسة ودهانًا ومتماثل
    const scallop = (a, y) => 0.005 * (0.5 + 0.5 * Math.cos(6 * (a - Math.PI / 2) + strandPhase(y)))
      * Math.max(0, Math.sin(a)) ** 2; // قمم خصل تتدلى تحت الأخاديد
    tube([ring(0, 1.554, 0.005, 0.071 * beardW, 0.079, { k: 0, mod: beardMod(0.60, 1.554),
            dy: a => -0.014 * Math.max(0, Math.sin(a)) ** 6 + 0.010 * Math.cos(a) ** 2 }), // تدرج حافة فك لا رف (11:57)
          ring(0, 1.558, 0.002, 0.0745 * beardW, 0.081, { k: 1, mod: beardMod(0.80, 1.558),
            dy: a => -0.036 * Math.max(0, Math.sin(a)) ** 6
              + 0.005 * Math.cos(a) ** 2 + 0.0035 * Math.cos(6 * (a - Math.PI / 2) + 0.2) * Math.abs(Math.cos(a)) }),
          ring(0, 1.534, 0.006, 0.071 * beardW, 0.080, { k: 2, mod: beardMod(0.75, 1.534),
            dy: a => -0.012 * Math.max(0, Math.sin(a)) ** 6 + 0.004 * Math.cos(a) ** 2 }),
          ring(0, 1.508, 0.009, 0.064 * beardW, 0.075, { k: 3, mod: beardMod(1.0, 1.508),
            dy: a => -0.004 * Math.max(0, Math.sin(a)) ** 2 + 0.012 * Math.abs(Math.cos(a)) ** 2 }),
          ring(0, 1.486, 0.018, 0.057, 0.064, { k: 4, mod: beardMod(1.15, 1.486),
            dy: a => 0.005 * Math.cos(a) ** 2 - 0.002 * Math.sin(a) ** 2 }),
          ring(0, 1.474, 0.036, 0.047, 0.044, { k: 5, mod: beardMod(1.30, 1.474),
            dy: a => 0.009 * Math.cos(a) ** 2 - 0.003 * Math.sin(a) ** 2 - scallop(a, 1.474) }),
          ring(0, 1.464, 0.050, 0.034, 0.028, { k: 6, mod: beardMod(1.35, 1.464),
            dy: a => 0.013 * Math.cos(a) ** 2 - 0.005 * Math.sin(a) ** 2 - 1.4 * scallop(a, 1.464) }),
          ring(0, 1.458, 0.060, 0.017, 0.014, { k: 7, mod: beardMod(0.90, 1.458),
            dy: a => 0.016 * Math.cos(a) ** 2 - 0.006 * Math.sin(a) ** 2 })].filter(r => !lowDetail || r.k !== 4), // طرف U وحلقة منخفض أقل (11:57)
      lowDetail ? 6 : 18, (r, a) => { // لحية منخفضة/بعيدة 6 قطاعات (11:42)
        const th = a - Math.PI / 2, ph = strandPhase(r.c[1]);
        const strand = 0.17 * Math.cos(6 * th + ph) + 0.06 * Math.cos(11 * th - 0.6 + ph)
          - 0.11 * Math.max(0, -Math.cos(6 * th + ph)) ** 2; // تباين خصل أكبر (11:57) // تباين خصل مقروء
        const base = [0.70, 0.73, 0.76, 0.79, 0.81, 0.80, 0.76, 0.71][r.k]; // بيضاء بلا قص ولا رمادي (11:57) // لا قص أبيض (11:57)
        const f = Math.max(0.52, Math.min(0.90, base + 0.025 * Math.sin(a) ** 2
          - 0.045 * Math.cos(a) ** 2 + strand * (0.65 + 0.35 * beardWhite))); // لا قص أبيض مسطح
        const shadowT = beardWhite * 0.40 * (1 - smooth(f, 0.62, 0.88));
        let rooted = mix(shade(beard, f), beardShadow, shadowT);
        rooted = mix(rooted, beardWarm,
          Math.max(0.02, Math.min(0.26, 0.13 + 0.11 * Math.cos(5 * th + 1.1))) * beardWhite);
        const feather = Math.max(0, Math.min(0.78,
          [0.68, 0.52, 0.30, 0.12, 0.04, 0, 0, 0][r.k] + (0.14 + 0.18 * Math.cos(a) ** 2) * Math.cos(6 * th + ph))); // ترييش أقوى جانبيًا (11:57)
        return ao(feather > 0 ? mix(rooted, shade(skin, 0.90), feather) : rooted, a, 0.65); // حافة تتفكك خصلًا
      },
      r => r.c[1] > 1.49 ? [['head', 1]]
        : r.c[1] > 1.475 ? [['head', 0.85], ['neck', 0.15]]
        : [['head', 0.65], ['neck', 0.35]], false, true);
  }
  if (moustache) { // فصّان مدببان يتبعان انحناء الوجه
    for (const s of [-1, 1]) {
      const mo = { u: [0, 1, 0], v: [0, 0, 1] };
      tube([ring(s * 0.0025, 1.547, 0.0813, 0.0048, 0.0032, mo), ring(s * 0.020, 1.545, 0.0778, 0.0044, 0.0032, mo), // شنب بارز 2.6-3.2مم لا مدفون 0.13مم (10:27)
            ring(s * 0.026, 1.538, 0.0745, 0.0040, 0.0028, mo), ring(s * 0.033, 1.536, 0.0718, 0.0012, 0.0012, mo)], // شنب 66مم بطرف مدبب (09:57)
        lowDetail ? 4 : 6, (r, a) => ao(shade(moustache, 0.66 + 1.2 * Math.abs(r.c[0])
          + 0.12 * Math.cos(3 * a + 140 * Math.abs(r.c[0]))
          - 0.20 * Math.max(0, -Math.cos(a))), a, 0.45), faceWeight); // شنب بقيمة جذر اللحية (11:57) // خصلات وقاع مظلل (09:57) // شنب متصل مدبب بارز (08:12) // شنب بقيمة جذر اللحية (07:42)
    }
  }
  if (cap) { // طاقية قماش بشريط وأخدود خياطة لا خوذة برف (11:27)
    const capW = y => faceW * (1 - (faceW - 1) * smooth(y, 1.68, 1.71));
    const mk = farDetail ? 0 : lowDetail ? 0.45 : 1;
    const dyT = (f, b, lat) => a => f * Math.max(0, Math.sin(a)) ** 2
      - b * Math.max(0, -Math.sin(a)) ** 2 + lat * Math.cos(a); // ميل كلي يتلاشى للقمة + جانبي 2.2مم
    const bandMod = a => 1 + mk * 0.010 * Math.cos(6 * a + 0.4);
    const crownMod = a => 1 + mk * (-0.018 * Math.max(0, Math.cos(6 * a + 0.4)) ** 8 // ألواح قماش (11:57)
      + 0.005 * Math.cos(3 * a + 1.2)); // أخاديد ألواح وعدم تماثل قماش
    const R = (y, rx, rz, z, k, dy, mod) => ring(0, y, z, rx * capW(y), rz, { k, dy, mod });
    tube([
      R(1.646, 0.0762, 0.0902, -0.0085, 0, dyT(0.009, 0.005, 0.0022), bandMod),
      R(1.662, 0.0742, 0.0882, -0.0085, 1, dyT(0.0075, 0.004, 0.0019), bandMod),
      R(1.666, 0.0726, 0.0866, -0.0083, 2, dyT(0.007, 0.0038, 0.0018), crownMod), // أخدود للداخل
      R(1.680, 0.0688, 0.0818, -0.0080, 3, dyT(0.005, 0.0028, 0.0014), crownMod),
      R(1.694, 0.0625, 0.0760, -0.0075, 4, dyT(0.0035, 0.002, 0.0010), crownMod),
      R(1.708, 0.0520, 0.0670, -0.0065, 5, dyT(0.002, 0.0012, 0.0006), crownMod),
      R(1.721, 0.0385, 0.0520, -0.0055, 6, dyT(0.001, 0.0006, 0.0003), crownMod),
      R(1.731, 0.0190, 0.0280, -0.0045, 7, dyT(0, 0, 0), crownMod),
    ], lowDetail ? 6 : 20, (r, a) => {
       /* r199 (توحة seq992: «السائق أشقر»): طاقية صفراء صارخة
          بسطح واحد كانت تقرأ شعرًا أشقر. الآن طاقية قماش بلونين:
          شريط سفلي منسوج غامق (حلقتا k0/k1) وأخدود فاصل أغمق،
          وألواح تاج بخياطة أقوى، والأصفر الصارخ يُعمَّق لعنبري
          قماشي بمزج بني — الطاقية البيضاء/الغامقة تبقى كما هي.
          صفر مثلثات: ألوان رؤوس بس، داخل بلاطة التريكو نفسها. */
       const loud = cap[0] > 0.80 && cap[1] > 0.40 && cap[1] < 0.78
         && cap[2] < 0.38;
       const crown = loud ? mix(cap, hex(0x5d3f24), 0.58) : cap;
       const band = mix(cap, hex(0x2e2015), loud ? 0.72 : 0.45);
       band.tile = TILE.knit; crown.tile = TILE.knit;
       const base = r.k <= 2 ? band : crown; // شريط+أخدود غامقان يفصلان الطاقية عن الشعر
       return ao(shade(base, // طاقية 18=6 أخاديد×3 (11:57) // طاقية منخفضة/بعيدة 6 قطاعات (11:42)
         [0.92, 1.0, 0.58, 0.90, 0.94, 0.96, 0.97, 0.97][r.k] // شريط وأخدود يقرآن من بعيد
         * (r.k >= 2 ? 1 - 0.26 * Math.max(0, Math.cos(6 * a + 0.4)) ** 8 : 1)
         * (r.k <= 1 ? 1 - 0.18 * Math.max(0, Math.cos(12 * a)) ** 4 : 1)), a, 0.7);
     },
     faceWeight, false, true); // بلا قرص رف: الحافة تلاصق الشعر
  }
  if (glasses) { // إطار يتبع مركز العين لا faceW وحده (10:42)
    const gx = 1 + (faceW - 1) * 0.45 + (eyeGap - 1) * 0.35;
    const gCol = farDetail ? shade(glasses, 0.72) : glasses;
    const gHy = farDetail ? 0.0033 : 0.0022, gHx = farDetail ? 0.0032 : 0.0022; // إطار أرفع تملؤه العين (11:57)
    for (const s of [-1, 1]) {
      // r217: إطار أقرب للعين وذراع تصل للأذن فلا نضارة طافية قدام الوش
      box(s * 0.033 * gx, 1.6195, 0.0775, 0.0255, gHy, 0.0028, gCol, faceWeight());
      box(s * 0.033 * gx, 1.5825, 0.0775, 0.0255, gHy, 0.0028, gCol, faceWeight());
      box(s * 0.0585 * gx, 1.6010, 0.0740, gHx, 0.0185, 0.0028, gCol, faceWeight());
      box(s * 0.0075 * gx, 1.6010, 0.0800, gHx, 0.0185, 0.0028, gCol, faceWeight());
      if (hijab) box(s * 0.0635 * gx, 1.618, 0.048, farDetail ? 0.0022 : 0.0018, farDetail ? 0.0034 : 0.0030, 0.026, gCol, faceWeight());
      else box(s * 0.0655 * gx, 1.618, 0.028, farDetail ? 0.0022 : 0.0018, farDetail ? 0.0034 : 0.0030, 0.048, gCol, faceWeight());
    }
    box(0, 1.609, 0.0795, 0.006, gHy, 0.003, gCol, faceWeight());
  }
  if (backpack) { // شنطة أصغر بأحزمة كتف على الصدر ومقبض وجيب
    const w = [['chest', 0.65], ['spine', 0.35]];
    const packRigid = [0, -0.0938]; // وجه أمامي يلاصق الظهر، حجم ثابت مهما اتسع الصدر
    // r217: جسم متدرج (واسع تحت/أضيق فوق) بدل لوح مستطيل واحد
    box(0, 1.13, -0.156, 0.138, 0.135, 0.056, backpack, w, packRigid);
    box(0, 1.10, -0.228, 0.088, 0.088, 0.014, shade(backpack, 0.72), w, packRigid);
    box(0, 1.335, -0.152, 0.118, 0.085, 0.052, shade(backpack, 0.92), w, packRigid);
    box(0, 1.445, -0.168, 0.045, 0.018, 0.014, shade(backpack, 0.6), [['chest', 1]], packRigid); // مقبض
    for (const s of [-1, 1]) { // حزام كتف: فوق الكتف وينزل على الصدر
      box(s * 0.103, 1.435, -0.020, 0.021, 0.011, 0.105, shade(backpack, 0.8), [['chest', 1]],
        [s * 0.092, 0, -0.006, 0.79]); // يطول حول محور فيصل الصدر بالشنطة بلا عرض زائد
      const strapRigid = [s * 0.097, 0.081];
      box(s * 0.106, 1.27, 0.096, 0.020, 0.155, 0.009, shade(backpack, 0.8), [['chest', 0.7], ['spine', 0.3]], strapRigid); // حزام أرفع لا لوح (r217)
      box(s * 0.106, 1.12, 0.102, 0.022, 0.028, 0.011, shade(backpack, 0.55), [['spine', 1]], strapRigid); // مشبك
    }
  }
  if (apron) { // مريلة رفيعة شرائح تتبع الجسم، حزام رقبة ووسط وجيبان
    const strips = [
      [1.36, 0.095, 0.096, 'chest'], [1.24, 0.112, 0.112, 'chest'],
      [1.12, 0.126, 0.104, 'spine'], [1.00, 0.138, 0.108, 'spine'],
      [0.88, 0.146, 0.112, 'hips'], [0.76, 0.150, 0.108, 'hips'],
    ];
    for (const [y, hx, z, bone] of strips)
      box(0, y, z, hx, 0.062, 0.006, apron, [[bone, 1]]);
    box(0, 0.86, 0.122, 0.065, 0.075, 0.008, shade(apron, 0.8), [['hips', 1]]); // جيب سفلي
    box(0, 1.28, 0.120, 0.050, 0.055, 0.008, shade(apron, 0.85), [['chest', 1]]); // جيب صدر
    for (const s of [-1, 1]) // حزام رقبة
      box(s * 0.062, 1.415, 0.092, 0.014, 0.045, 0.006, shade(apron, 0.75), [['chest', 1]]); // حزام على الصدر لا طرف طافٍ عند الفك (07:27)
    box(0, 1.02, 0.0, 0.165, 0.016, 0.112, shade(apron, 0.7), [['spine', 1]]); // رباط وسط يلف الجسم
  }

  if (!robe && !apron) { // إبزيم صغير بإطار وفراغ غامق لا لوح فاتح
    box(0, 0.985, 0.104, 0.017, 0.012, 0.003, hex(0x8a7648), [['spine', 0.5], ['hips', 0.5]]);
    box(0, 0.985, 0.106, 0.011, 0.007, 0.002, shade(pants, 0.55), [['spine', 0.5], ['hips', 0.5]]);
  }
  const seatbeltRaw = []; // قطاعات الحزام الخام قبل إعادة إسقاط UV
  if (seatbelt) { // r163 حزام قطري + حزام حوض + قفل، في نفس الشبكة: صفر رسم جديد
    const belt = hex(0x20242a); belt.tile = TILE.denim;
    const buckle = hex(0xb3261e); buckle.tile = TILE.leather;
    const beltBox = (kind, window, cx, cy, cz, hx, hy, hz, color, weight) => {
      const start = pos.length / 3;
      box(cx, cy, cz, hx, hy, hz, color, weight);
      seatbeltRaw.push({ kind, window, start, count: pos.length / 3 - start });
    };
    for (let i = 0; i < 5; i++) { // قطري كتف→حوض: نافذته تتأخر كلما نزل
      const t = i / 4, y = 1.405 - t * 0.405;
      const x = seatbelt * (0.118 - t * 0.226);
      const z = 0.096 + Math.sin(t * Math.PI) * 0.018;
      const bone = y > 1.22 ? 'chest' : y > 1.08 ? 'spine' : 'hips';
      beltBox('diagonal', [0.18 + i * 0.11, 0.48 + i * 0.11],
        x, y, z, 0.027, 0.058, 0.007, belt, [[bone, 1]]);
    }
    beltBox('lap', [0, 0.30], 0, 0.972, 0.116, 0.142, 0.023, 0.007,
      belt, [['hips', 1]]); // الحوض أول ما يمتد وآخر ما ينكمش
    beltBox('buckle', [0.82, 1], -seatbelt * 0.118, 0.985, 0.126,
      0.020, 0.026, 0.010, buckle, [['hips', 1]]); // القفل آخر ما يظهر
  }
  if (!robe && !apron) { // أزرار قميص منفصلة لا شريط مدهون
    for (const [y, z] of [[1.42, 0.094], [1.345, 0.106], [1.27, 0.113], [1.195, 0.110], [1.12, 0.099]]) { // بروز أزرار موحد (09:57) // زر علوي بين طرفي الياقة (07:42)
      if (farDetail || (hijab && y >= 1.28)) continue; // بعيد: أزرار غير مقروءة (08:57)
      button(0, y, z, 0.006, 0.004, shade(shirt, 1.18),
        [[y > 1.16 ? 'chest' : 'spine', 1]]);
    }
  }

  /* خبز البنية في المواضع قبل النورمالز فتُحسب صحيحة تلقائيًا
     بلا inverse-transpose يدوي. لكل رأس: مرساة = متوسط مفاصل
     عظامه الموزون، والمعامل ممزوج بالأوزان نفسها. */
  const build = clampBuild(opts.build);
  if (build !== 1) {
    const d = build - 1;
    for (let vi = 0; vi < pos.length / 3; vi++) {
      const rg = rigidVerts.get(vi);
      if (rg) { // شنطة صلبة: وجهها يلاصق الظهر المتسع وحجمها ثابت
        pos[vi * 3] += d * rg[0];
        pos[vi * 3 + 2] = rg[3] ? rg[2] + (pos[vi * 3 + 2] - rg[2]) * (1 + d * rg[3])
          : pos[vi * 3 + 2] + d * rg[1];
        continue;
      }
      let ax = 0, az = 0, axS = 0, kx = 0, kz = 0;
      for (let k = 0; k < 4; k++) {
        const w = skinW[vi * 4 + k]; if (!w) continue;
        const [name, , jp] = BONES[skinIdx[vi * 4 + k]];
        const [rkx, rkz, shift] = buildRegion(name, d);
        ax += w * jp[0]; az += w * jp[2];
        axS += w * jp[0] * (1 + d * shift);
        kx += w * rkx; kz += w * rkz;
      }
      pos[vi * 3] = axS + (pos[vi * 3] - ax) * (1 + d * kx);
      pos[vi * 3 + 2] = az + (pos[vi * 3 + 2] - az) * (1 + d * kz);
    }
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

  /* مثلث واحد = بلاطة واحدة (seq487): 312 مثلثًا كان يعبر بلاطتين
     فيستوفي UV عبر الأطلس ويرسم شريطًا من بلاطة مجاورة عند كل حد
     قماش/جلد. نكرر رأس الحد لكل بلاطة يشارك فيها ونعيد إسقاط UV
     داخل بلاطة مثلثه، بلا مثلثات إضافية والنورمال الناعم محفوظ. */
  const inset = 0.05, span = 1 - 2 * inset;
  const remapUV = (u, v, from, to) => {
    const fc = from % 4, fr = Math.floor(from / 4);
    const lu = Math.max(0, Math.min(1, (u * 4 - fc - inset) / span));
    const lv = Math.max(0, Math.min(1, (v * 2 - (fr === 0 ? 1 : 0) - inset) / span));
    return tileUV(to, lu, lv);
  };
  const vMap = new Map(), nPos = [], nNor = [], nCol = [], nUv = [],
    nMat = [], nSkinI = [], nSkinW = [], nIdx = [];
  const localUV = (vi, tile) => { // إحداثيات داخل البلاطة 0..1
    const [u, v] = remapUV(uv[vi * 2], uv[vi * 2 + 1], matIds[vi], tile);
    const colT = tile % 4, rowT = Math.floor(tile / 4);
    return [Math.max(0, Math.min(1, (u * 4 - colT - inset) / span)),
            Math.max(0, Math.min(1, (v * 2 - (rowT === 0 ? 1 : 0) - inset) / span))];
  };
  const emit = (vi, tile, lu, lv) => {
    const key = (vi * 8 + tile) * 4 + (lu > 1 ? 2 : 0) + (lv > 1 ? 1 : 0);
    let ni = vMap.get(key);
    if (ni !== undefined) return ni;
    ni = nPos.length / 3; vMap.set(key, ni);
    nPos.push(pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]);
    nNor.push(normals[vi * 3], normals[vi * 3 + 1], normals[vi * 3 + 2]);
    nCol.push(col[vi * 3], col[vi * 3 + 1], col[vi * 3 + 2]);
    const colT = tile % 4, rowT = Math.floor(tile / 4);
    nUv.push((colT + inset + Math.min(1, lu) * span) / 4,
      ((rowT === 0 ? 1 : 0) + inset + Math.min(1, lv) * span) / 2);
    nMat.push(tile);
    for (let k = 0; k < 4; k++) {
      nSkinI.push(skinIdx[vi * 4 + k]); nSkinW.push(skinW[vi * 4 + k]);
    }
    return ni;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const tri = [idx[t], idx[t + 1], idx[t + 2]];
    const tiles = tri.map(vi => matIds[vi]);
    const tile = tiles[0] === tiles[1] || tiles[0] === tiles[2] ? tiles[0] : tiles[1];
    /* فك التفاف UV لكل مثلث (08:57): مثلث يعبر حد تكرار البلاطة
       كان يستوفي عبر عرضها كله فيمسح شريطًا بأخشن mip. نزيح
       الرؤوس المنخفضة دورة كاملة ونقصّ عند حافة البلاطة، فلا
       عبور لبلاطة مجاورة ولا مسح. صفر مثلثات إضافية. */
    const luv = tri.map(vi => localUV(vi, tile));
    for (let ax = 0; ax < 2; ax++) {
      const vals = luv.map(p => p[ax]);
      if (Math.max(...vals) - Math.min(...vals) > 0.5)
        for (const p of luv) if (p[ax] < 0.5) p[ax] += 1.0001; // علامة إزاحة لمفتاح الكاش
    }
    tri.forEach((vi, i) => nIdx.push(emit(vi, tile, luv[i][0], luv[i][1])));
  }

  /* قطاعات الحزام بفهارس الشبكة النهائية (بعد تكرار رؤوس حدود
     البلاطات): المركز من متوسط رؤوس الصندوق الخام المتماثلة بعد
     خبز البنية، وbase لقطة مواضع كل رأس نهائي للاستعادة عند 1. */
  const seatbeltSegments = seatbeltRaw.map(raw => {
    const vertices = [];
    for (const [key, ni] of vMap) {
      const vi = Math.floor(key / 32); // مفتاح emit: (vi*8+tile)*4+علامتا UV
      if (vi >= raw.start && vi < raw.start + raw.count) vertices.push(ni);
    }
    vertices.sort((a, b) => a - b);
    const center = [0, 0, 0];
    for (let vi = raw.start; vi < raw.start + raw.count; vi++)
      for (let a = 0; a < 3; a++) center[a] += pos[vi * 3 + a] / raw.count;
    const base = new Float32Array(vertices.length * 3);
    vertices.forEach((vi, i) => {
      base[i * 3] = nPos[vi * 3];
      base[i * 3 + 1] = nPos[vi * 3 + 1];
      base[i * 3 + 2] = nPos[vi * 3 + 2];
    });
    return { kind: raw.kind, window: raw.window, center, vertices, base };
  });

  return {
    seatbelt: { side: seatbelt, segments: seatbeltSegments },
    positions: new Float32Array(nPos),
    normals: new Float32Array(nNor),
    colors: new Float32Array(nCol),
    uvs: new Float32Array(nUv),
    materialIds: new Uint8Array(nMat),
    skinIndices: new Uint16Array(nSkinI),
    skinWeights: new Float32Array(nSkinW),
    indices: new Uint32Array(nIdx),
    triangles: nIdx.length / 3,
    vertices: nPos.length / 3,
  };
}

/* ---- موبايل حقيقي في الإيد وعلى مثبت التابلوه (seq432) ----
   كان posePhone قبضة حول فراغ: لا جسم موبايل في اللعبة كلها،
   والبطل نفسه لم يستدعِ posePhone أصلًا. هنا جسم إجرائي واحد
   مشترك الهندسة/الخامة بين كل الشخصيات (مخفي = صفر رسم):
   - جسم 75×155×9مم بحواف مستديرة مشطوفة، أزرار جانبية بارزة،
     كاميرا خلفية بعدسة، وسماعة أمامية.
   - شاشة ملاحة مرسومة بهندسة مسطحة ملونة (خريطة وطريق ومسار
     برتقالي وسهم ونقطة لاعب ووجهة وزرا قبول/رفض وشريط حالة)
     بخامة Basic مضيئة بلا texture — تُقرأ من مسافة اللعب.
   - الشاشة على وجه -Z (نحو صاحب الموبايل في وضع الربط)،
     والظهر +Z. إطفاء الشاشة يخفي طبقتها فقط فيبقى الجسم.
   موضع الإيد من FK فعلي لposePhone: الكفان عند z≈0.30 والأصابع
   تلتف حتى z≈0.41 والإبهامان z≈0.40، فاللوح مائل 0.92 راد
   ومركزه (0,1.098,0.378) يجعل أطراف الأصابع خلف ظهره والإبهام
   على وجه شاشته. لا يُعلَّق على عظمة يد: مقياس المجموعة غير
   المنتظم كان سيشوّهه، واليدان ثابتتان في الوضعية أصلًا. */
export const PHONE = Object.freeze({
  width: 0.075, height: 0.155, thickness: 0.009, corner: 0.012,
  tilt: 0.68, center: Object.freeze([0, 1.1954, 0.4408]), // مركز أعلى على الخنصرين الأطول فلا أطراف داخل الجسم (10:42 FK) // مركز من FK: وسادات على الظهر وخنصر تحت القاعدة وإبهام على الشاشة (09:57) // ظهر يوازي مستوى الكفين ومسكة نصف سفلي (seq627 FK)
});

export function buildPhoneGeometry() {
  const { width: W, height: H, thickness: T, corner: R } = PHONE;
  const body = { pos: [], col: [], idx: [] };
  const scr = { pos: [], col: [], idx: [] };
  const push = (g, p, c) => { g.pos.push(p[0], p[1], p[2]); g.col.push(c[0], c[1], c[2]); return g.pos.length / 3 - 1; };
  const tri = (g, a, b, c) => g.idx.push(a, b, c);
  const quad = (g, p1, p2, p3, p4, c) => {
    const a = push(g, p1, c), b = push(g, p2, c), d = push(g, p3, c), e = push(g, p4, c);
    tri(g, a, b, d); tri(g, a, d, e);
  };
  /* محيط مستطيل مستدير الزوايا CCW من +Z، 4 نقاط لكل زاوية */
  const outline = (w, h, r) => {
    const pts = [], cx = w / 2 - r, cy = h / 2 - r;
    for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, 3 * Math.PI / 2]])
      for (let i = 0; i <= 3; i++) {
        const a = a0 + i * Math.PI / 6;
        pts.push([sx * cx + r * Math.cos(a), sy * cy + r * Math.sin(a)]);
      }
    return pts;
  };
  const graphite = hex(0x232830), backCol = hex(0x3a4356), edgeCol = hex(0x2b323e); // ظهر يقرأ موبايلًا من قدام لا لوح أسود (10:42)
  /* حلقات شطف: وجهان أصغر قليلًا وحافة كاملة بينهما */
  const rings = [[-T / 2, 0.93], [-T / 2 + 0.0022, 1], [T / 2 - 0.0022, 1], [T / 2, 0.93]]
    .map(([z, s]) => outline(W * s, H * s, R * s).map(([x, y]) => [x, y, z]));
  for (let r = 0; r < rings.length - 1; r++) {
    const A = rings[r], B = rings[r + 1];
    for (let i = 0; i < A.length; i++) {
      const j = (i + 1) % A.length;
      quad(body, A[i], A[j], B[j], B[i], r === 1 ? edgeCol : graphite);
    }
  }
  const fan = (ring, c, flip) => {
    const ctr = push(body, [0, 0, ring[0][2]], c);
    const ids = ring.map(p => push(body, p, c));
    for (let i = 0; i < ids.length; i++) {
      const j = (i + 1) % ids.length;
      if (flip) tri(body, ctr, ids[j], ids[i]); else tri(body, ctr, ids[i], ids[j]);
    }
  };
  fan(rings[0], graphite, true);   // وجه الشاشة -Z
  fan(rings[3], backCol, false);   // الظهر +Z
  /* كاميرا خلفية: قرص داكن وعدسة أفتح بلمعة صغيرة */
  const disc = (g, cx, cy, z, r, c, flip, seg = 10) => {
    const ctr = push(g, [cx, cy, z], c);
    const ids = [];
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2;
      ids.push(push(g, [cx + r * Math.cos(a), cy + r * Math.sin(a), z], c));
    }
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      if (flip) tri(g, ctr, ids[j], ids[i]); else tri(g, ctr, ids[i], ids[j]);
    }
  };
  disc(body, -W / 2 + 0.018, H / 2 - 0.020, T / 2 + 0.0012, 0.0095, hex(0x0c0e12), false);
  disc(body, -W / 2 + 0.018, H / 2 - 0.020, T / 2 + 0.0018, 0.0058, hex(0x2c4a6e), false);
  disc(body, -W / 2 + 0.0155, H / 2 - 0.0175, T / 2 + 0.0021, 0.0018, hex(0xbfe0ff), false, 6);
  /* أزرار جانبية بارزة على حافة +X: صوت طويل وباور قصير */
  const box = (g, cx, cy, cz, hx, hy, hz, c) => {
    const v = [];
    for (const [dx, dy, dz] of [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]])
      v.push(push(g, [cx + dx * hx, cy + dy * hy, cz + dz * hz], c));
    for (const [a, b, d, e] of [[0,3,2,1],[4,5,6,7],[0,1,5,4],[2,3,7,6],[1,2,6,5],[0,4,7,3]])
      { tri(g, v[a], v[b], v[d]); tri(g, v[a], v[d], v[e]); }
  };
  box(body, W / 2 + 0.0007, 0.032, 0, 0.0009, 0.016, 0.0022, edgeCol);
  box(body, W / 2 + 0.0007, -0.002, 0, 0.0009, 0.009, 0.0022, edgeCol);
  box(body, -0.0195, 0.0495, T / 2 + 0.0006, 0.016, 0.024, 0.0006, hex(0x313a48)); // جزيرة كاميرا (10:42)
  disc(body, -0.0195, 0.0415, T / 2 + 0.0012, 0.0095, hex(0x0c0e12), false); // عدسة ثانية
  disc(body, -0.0195, 0.0415, T / 2 + 0.0018, 0.0058, hex(0x2c4a6e), false);
  disc(body, -0.008, 0.0575, T / 2 + 0.0012, 0.0028, hex(0xf5e6b8), false, 8); // فلاش
  disc(body, 0, 0.008, T / 2 + 0.0005, 0.0045, hex(0x8fa3bf), false, 12); // شعار
  /* سماعة أمامية فوق الشاشة */
  quad(body, [-0.011, H / 2 - 0.0075, -T / 2 - 0.0004], [-0.011, H / 2 - 0.0055, -T / 2 - 0.0004],
    [0.011, H / 2 - 0.0055, -T / 2 - 0.0004], [0.011, H / 2 - 0.0075, -T / 2 - 0.0004], hex(0x05070a));

  /* الشاشة: طبقات مسطحة على z أبعد من الوجه بـ0.8مم، وجهها -Z.
     إحداثي المشاهد معكوس X (ينظر من -Z)، فزر القبول الأخضر
     عند x سالب يظهر يمينه. */
  const z = -T / 2 - 0.0011, sw = W / 2 - 0.0025, sh = H / 2 - 0.009; // شاشة 70x137مم أبرز من الإطار (10:42)
  const rect = (x0, y0, x1, y1, c, dz = 0) =>
    quad(scr, [x0, y0, z - dz], [x0, y1, z - dz], [x1, y1, z - dz], [x1, y0, z - dz], c);
  rect(-sw, -sh, sw, sh, hex(0xdfe8d2));                       // خلفية خريطة
  rect(-sw, sh - 0.009, sw, sh, hex(0x14202e), 0.0002);       // شريط حالة
  for (let i = 0; i < 4; i++)                                  // أبراج إشارة
    rect(sw - 0.016 + i * 0.0035, sh - 0.0075, sw - 0.0142 + i * 0.0035, sh - 0.0075 + 0.0016 * (i + 1), hex(0xe8f4ff), 0.0004);
  rect(-sw + 0.003, sh - 0.0072, -sw + 0.014, sh - 0.0042, hex(0x9fd08a), 0.0004); // بطارية
  rect(-0.006, -sh + 0.026, 0.004, sh - 0.009, hex(0xb9c0b4), 0.0002);  // طريق رأسي
  rect(-sw, 0.004, sw, 0.013, hex(0xb9c0b4), 0.0002);                   // طريق أفقي
  rect(-sw, -0.030, -0.012, -0.021, hex(0x9fd0e8), 0.0002);             // ترعة/نيل
  rect(0.010, 0.020, sw, 0.038, hex(0xa8cc96), 0.0002);                 // جنينة
  /* مسار الرحلة البرتقالي: قطع سميكة من نقطة اللاعب للوجهة */
  const seg2 = (x0, y0, x1, y1, wdt, c) => {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l * wdt / 2, ny = dx / l * wdt / 2;
    quad(scr, [x0 + nx, y0 + ny, z - 0.0005], [x1 + nx, y1 + ny, z - 0.0005],
      [x1 - nx, y1 - ny, z - 0.0005], [x0 - nx, y0 - ny, z - 0.0005], c);
  };
  seg2(-0.001, -0.038, -0.001, 0.0085, 0.0045, hex(0xf28c1e));
  seg2(-0.001, 0.0085, -0.024, 0.0085, 0.0045, hex(0xf28c1e));
  seg2(-0.024, 0.0085, -0.024, 0.034, 0.0045, hex(0xf28c1e));
  disc(scr, -0.001, -0.038, z - 0.0007, 0.0052, hex(0xffffff), true);   // هالة لاعب
  disc(scr, -0.001, -0.038, z - 0.0009, 0.0036, hex(0x1e6fd9), true);   // نقطة لاعب
  disc(scr, -0.024, 0.038, z - 0.0007, 0.0055, hex(0xd92b2b), true);     // وجهة
  disc(scr, -0.024, 0.038, z - 0.0009, 0.0022, hex(0xffffff), true);
  /* سهم ملاحة كبير أعلى الخريطة */
  quad(scr, [0.016, 0.030, z - 0.0006], [0.023, 0.046, z - 0.0006],
    [0.030, 0.030, z - 0.0006], [0.023, 0.035, z - 0.0006], hex(0x1450a0));
  /* بطاقة عرض أعلى الشاشة بسطرين تمثيليين */
  rect(-sw + 0.003, sh - 0.026, sw - 0.003, sh - 0.011, hex(0xffffff), 0.0005);
  rect(-sw + 0.006, sh - 0.017, sw - 0.012, sh - 0.0145, hex(0x3a4656), 0.0007);
  rect(-sw + 0.006, sh - 0.023, sw - 0.020, sh - 0.0205, hex(0x8a96a6), 0.0007);
  /* زرا قبول/رفض كبيران أسفل الشاشة بعلامتين */
  rect(-sw + 0.002, -sh + 0.002, -0.002, -sh + 0.022, hex(0x1d9e4b), 0.0005); // قبول (يمين المشاهد)
  rect(0.002, -sh + 0.002, sw - 0.002, -sh + 0.022, hex(0xd92b2b), 0.0005);   // رفض
  seg2(-0.026, -sh + 0.011, -0.021, -sh + 0.007, 0.0028, hex(0xffffff));
  seg2(-0.021, -sh + 0.007, -0.011, -sh + 0.017, 0.0028, hex(0xffffff));
  seg2(0.013, -sh + 0.007, 0.023, -sh + 0.017, 0.0028, hex(0xffffff));
  seg2(0.023, -sh + 0.007, 0.013, -sh + 0.017, 0.0028, hex(0xffffff));

  const finish = g => {
    const normals = new Float32Array(g.pos.length);
    for (let t = 0; t < g.idx.length; t += 3) {
      const [a, b, c] = [g.idx[t], g.idx[t + 1], g.idx[t + 2]];
      const A = g.pos.slice(a * 3, a * 3 + 3), B = g.pos.slice(b * 3, b * 3 + 3), C = g.pos.slice(c * 3, c * 3 + 3);
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
      const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const i of [a, b, c]) { normals[i * 3] += nx; normals[i * 3 + 1] += ny; normals[i * 3 + 2] += nz; }
    }
    for (let i = 0; i < normals.length; i += 3) {
      const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
      normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l;
    }
    return { positions: new Float32Array(g.pos), normals, colors: new Float32Array(g.col),
      indices: new Uint32Array(g.idx), triangles: g.idx.length / 3, vertices: g.pos.length / 3 };
  };
  return { body: finish(body), screen: finish(scr) };
}

const phoneCache = new WeakMap();
function phoneParts(THREE) {
  let parts = phoneCache.get(THREE);
  if (parts) return parts;
  const data = buildPhoneGeometry();
  const geo = d => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(d.normals, 3));
    g.setAttribute('color', new THREE.BufferAttribute(d.colors, 3));
    g.setIndex(new THREE.BufferAttribute(d.indices, 1));
    return g;
  };
  parts = {
    bodyGeo: geo(data.body), screenGeo: geo(data.screen),
    bodyMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 }),
    screenMat: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    triangles: data.body.triangles + data.screen.triangles,
  };
  phoneCache.set(THREE, parts);
  return parts;
}

/* جسم موبايل واحد: رسمان فقط وهو ظاهر (جسم + شاشة)، وصفر وهو
   مخفي. userData.setScreen(false) يطفئ الشاشة ويبقي الجسم. */
export function makePhoneProp(THREE) {
  const parts = phoneParts(THREE);
  const group = new THREE.Group();
  group.name = 'phoneProp';
  const body = new THREE.Mesh(parts.bodyGeo, parts.bodyMat);
  body.castShadow = true;
  const screen = new THREE.Mesh(parts.screenGeo, parts.screenMat);
  group.add(body, screen);
  group.userData.screen = screen;
  group.userData.triangles = parts.triangles;
  group.userData.setScreen = on => { screen.visible = !!on; };
  return group;
}

/* مثبت تابلوه: قاعدة وذراع ومهد بمشابك جانبية وشفة سفلية،
   والموبايل فيه شاشته للسائق مائلة لفوق وموجّهة ناحيته.
   الأصل عند قاعدة المثبت على الكونسول، والموبايل فوقه بـ7.5سم.
   userData.phone هو الموبايل نفسه ليُخفى لما يبقى في إيد البطل،
   والمهد الفاضي يفضل باين في العربية. */
/* موضع الحامل في عربية تامر (car_model): قاعدته على حاجب
   الكونسول الأوسط (سطحه y≈1.051، z −0.65..−0.544) لا مدفونة
   فيه كما كان (0.02,0.93,−0.58) حيث اختفت القاعدة والذراع
   داخل الكونسول وحجب الموبايل أعلى شاشة الوسط. المهد أقصر
   (0.075) حتى لا يخترق الطرف الزجاج الأمامي (مراجعة 12):
   مركز الموبايل (0.02,1.124,−0.547)، من عين السائق
   (−0.38,1.25,0) مسافة 0.69م وزاوية 36° يمينًا و10.5° لتحت،
   وخلوص زجاج ~14مم وطارة 174مم. */
export const PHONE_MOUNT = Object.freeze({
  position: Object.freeze([0.02, 1.049, -0.565]),
  cradle: Object.freeze([0, 0.075, 0.018]),
});
// صناديق مدمجة في هندسة واحدة (شريحة أداء): كل صندوق
// {w,h,d,x,y,z,rx?} بنفس مواضع/مقاسات الصناديق المنفصلة حرفيًا،
// فالمثبت كله رسمان (قاعدة+ذراع، مهد) بدل ستة.
export function buildMergedBoxesGeometry(boxes) {
  const pos = [], nor = [], idx = [];
  const FACES = [
    [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
    [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
    [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
    [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
    [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
    [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
  ];
  for (const b of boxes) {
    const cx = Math.cos(b.rx || 0), sx = Math.sin(b.rx || 0);
    const cy = Math.cos(b.ry || 0), sy = Math.sin(b.ry || 0);
    // Euler XYZ as THREE applies it: Ry first, then Rx (rz unused).
    const rot = ([x, y, z]) => {
      const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      return [x1, y * cx - z1 * sx, y * sx + z1 * cx];
    };
    for (const [n, corners] of FACES) {
      const base = pos.length / 3, rn = rot(n);
      for (const [dx, dy, dz] of corners) {
        const p = rot([dx * b.w / 2, dy * b.h / 2, dz * b.d / 2]);
        pos.push(p[0] + b.x, p[1] + b.y, p[2] + b.z);
        nor.push(rn[0], rn[1], rn[2]);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return { positions: new Float32Array(pos), normals: new Float32Array(nor),
    indices: new Uint32Array(idx), triangles: idx.length / 3 };
}
function mergedBoxesMesh(THREE, boxes, mat) {
  const data = buildMergedBoxesGeometry(boxes);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}
export function makePhoneMount(THREE) {
  const group = new THREE.Group();
  group.name = 'phoneMount';
  const dark = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.8 });
  // Base + arm + cradle in ONE merged mesh (perf slice: mount was
  // 4 draws, now 3 with phone body+screen). Cradle boxes are baked
  // through the cradle transform (Euler XYZ: Ry then Rx, as THREE)
  // so every box keeps its exact place/orientation; the cradle
  // group itself now only carries the phone.
  const cradleRx = -0.28, cradleRy = Math.PI - 0.42;
  const [ccx, ccy, ccz] = PHONE_MOUNT.cradle;
  const cosX = Math.cos(cradleRx), sinX = Math.sin(cradleRx);
  const cosY = Math.cos(cradleRy), sinY = Math.sin(cradleRy);
  const inCradle = b => {
    const x1 = b.x * cosY + b.z * sinY, z1 = -b.x * sinY + b.z * cosY;
    return { ...b, rx: cradleRx, ry: cradleRy,
      x: ccx + x1, y: ccy + b.y * cosX - z1 * sinX,
      z: ccz + b.y * sinX + z1 * cosX };
  };
  group.add(mergedBoxesMesh(THREE, [
    { w: 0.055, h: 0.014, d: 0.045, x: 0, y: 0.007, z: 0 },              // قاعدة لاصقة
    { w: 0.020, h: 0.068, d: 0.014, x: 0, y: 0.044, z: -0.004, rx: 0.18 }, // ذراع قصيرة
    inCradle({ w: 0.084, h: 0.100, d: 0.005, x: 0, y: -0.018, z: 0.009 }),       // ظهر المهد
    inCradle({ w: 0.084, h: 0.012, d: 0.020, x: 0, y: -(PHONE.height / 2 + 0.004), z: -0.001 }), // شفة سفلية
    inCradle({ w: 0.008, h: 0.055, d: 0.018, x: -0.0415, y: -0.030, z: -0.001 }), // مشبك جانب
    inCradle({ w: 0.008, h: 0.055, d: 0.018, x: 0.0415, y: -0.030, z: -0.001 }),
  ], dark));
  const cradle = new THREE.Group();
  cradle.position.set(...PHONE_MOUNT.cradle);
  cradle.rotation.set(cradleRx, cradleRy, 0); // شاشة (-Z محلي) للسائق يسارًا ولأعلى
  group.add(cradle);
  const phone = makePhoneProp(THREE);
  cradle.add(phone);
  group.userData.phone = phone;
  group.userData.setScreen = on => phone.userData.setScreen(on);
  return group;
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
  if (b.hips?.position) b.hips.position.x = 0;
  // مواضع تنورة الجلوس لا تتسرب للمشي (10:42)
  if (b.skirtFront?.position) { b.skirtFront.position.x = 0; b.skirtFront.position.y = -0.04; b.skirtFront.position.z = 0.02; }
  if (b.skirtBackL?.position) { b.skirtBackL.position.x = -0.02; b.skirtBackL.position.y = -0.04; b.skirtBackL.position.z = -0.02; }
  if (b.skirtBackR?.position) { b.skirtBackR.position.x = 0.02; b.skirtBackR.position.y = -0.04; b.skirtBackR.position.z = -0.02; }
}

/* جسم الموبايل يظهر في posePhone فقط؛ كل وضعية أساسية تخفيه
   فترثها wave/tea/armsCrossed. rig الاختبار بلا phone يُتخطى. */
function hidePhone(person) {
  if (person.userData.phone) person.userData.phone.visible = false;
  if (person.userData.jerrycan) person.userData.jerrycan.visible = false;
  if (person.userData.wrench) person.userData.wrench.visible = false;
}

/* جركن بنزين أحمر في اليد اليمين: 6 صناديق مدمجة (72 مثلثًا، رسم
   واحد) يظهر بس وانت شايل، ويتأرجح بندوليًا مع خطوة المشي بدل ما
   يلزق في الجسم. المقبض فوق والغطا على جنب زي جركن مصري حقيقي. */
export function buildJerrycanGeometry() {
  return buildMergedBoxesGeometry([
    { w: 0.30, h: 0.32, d: 0.16, x: 0, y: 0, z: 0 },              // جسم
    { w: 0.26, h: 0.05, d: 0.13, x: 0, y: 0.185, z: 0 },          // كتف علوي
    { w: 0.18, h: 0.032, d: 0.034, x: -0.02, y: 0.252, z: 0 },    // مقبض أرقّ وأقصر: قبضة أصابع لا قضيب 45مم (توحة seq1069)
    { w: 0.032, h: 0.065, d: 0.034, x: -0.094, y: 0.218, z: 0 },  // رجل مقبض: فراغ داخلي 116مم لصف الأصابع
    { w: 0.032, h: 0.065, d: 0.034, x: 0.054, y: 0.218, z: 0 },
    { w: 0.07, h: 0.07, d: 0.07, x: 0.13, y: 0.20, z: 0 },        // غطا/بوز
  ]);
}
export function makeJerrycanProp(THREE) {
  const data = buildJerrycanGeometry();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  const mesh = new THREE.Mesh(geo,
    new THREE.MeshStandardMaterial({ color: 0xb4232a, roughness: 0.55 }));
  mesh.name = 'jerrycanProp'; mesh.castShadow = true;
  mesh.userData.triangles = data.triangles;
  return mesh;
}
/* مفتاح ربط بلدي مفتوح الطرف (r245): يد ركوع التصليح كانت
   فارغة فتقرأ إيماءً لا شغلًا. ابن لعظمة handR نفسها فيتبع
   اليد بلا FK يدوي ولا تخصيص كل فريم، ومخفي افتراضيًا ولا
   يظهر إلا أثناء fixing (المضيف يكتب visible كل فريم).
   المحلي: أصل القبضة، العمود على Z (محور لفّ الأصابع كما
   مقبض الجركن)، الفك +Z بعد السبابة والإبهام (يبدأ z=0.11
   حتى لا يخترق الإبهام عند z~0.05)، والحلقة -Z بعد الخنصر
   بإطار حقيقي مثقوب من 4 صناديق لا كتلة مصمتة. طول كلي
   222مم وفك 48مم بفتحة 20مم: أكبر قليلًا من مفتاح 17 واقعي
   (210مم/فك 40مم) ليقرأ من 3-5م، وسماكة 9مم. 8 صناديق
   مدمجة = 96 مثلثًا ورسم واحد، هندسة وخامة مشتركتان
   WeakMap كالموبايل، وبلا ظل (ظل رفيع لا يُرى ويضاعف الرسم). */
/* r283/shahd-2242: x من 0.008 إلى 0.002 (العمود -6مم داخل
   الكف) حتى تصل وسادات أطراف الأصابع إليه بالتفاف تشريحي؛
   الفك يتحرك معه وقياساته معوّضة في clips.mjs. */
export const WRENCH_GRIP = Object.freeze([0.002, -0.097, 0.014]); // r290 +1مم x: مثلثات بطل 1.04 بلا عينة داخل العمود
export function buildWrenchGeometry() {
  return buildMergedBoxesGeometry([
    { w: 0.009, h: 0.024, d: 0.160, x: 0, y: 0, z: 0.015 },       // عمود
    { w: 0.009, h: 0.034, d: 0.035, x: 0, y: 0, z: 0.0925 },      // رقبة الفك
    { w: 0.009, h: 0.014, d: 0.035, x: 0, y: 0.017, z: 0.1275 },  // سن فك علوي
    { w: 0.009, h: 0.014, d: 0.035, x: 0, y: -0.017, z: 0.1275 }, // سن فك سفلي: فتحة 20مم
    { w: 0.010, h: 0.008, d: 0.030, x: 0, y: 0.013, z: -0.062 },  // إطار حلقة
    { w: 0.010, h: 0.008, d: 0.030, x: 0, y: -0.013, z: -0.062 },
    { w: 0.010, h: 0.018, d: 0.007, x: 0, y: 0, z: -0.0505 },
    { w: 0.010, h: 0.018, d: 0.007, x: 0, y: 0, z: -0.0735 },     // ثقب 18x16مم
  ]);
}
const wrenchCache = new WeakMap();
export function makeWrenchProp(THREE) {
  let parts = wrenchCache.get(THREE);
  if (!parts) {
    const data = buildWrenchGeometry();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
    parts = { geo, triangles: data.triangles,
      mat: new THREE.MeshStandardMaterial({ color: 0x9aa3ab,
        roughness: 0.38, metalness: 0.85 }) };
    wrenchCache.set(THREE, parts);
  }
  const mesh = new THREE.Mesh(parts.geo, parts.mat);
  mesh.name = 'wrenchProp'; mesh.castShadow = false;
  mesh.userData.triangles = parts.triangles;
  return mesh;
}
/* الجركن كله ملفوف 90° (توحة seq1069): المقبض كان على X
   والأصابع مصفوفة على Z فإصبعان يفوتانه. باللف يصير المقبض
   على Z مع البعد الطويل، والجسم 0.16 في X و0.30 في Z وجهه
   العريض جنب الرجل كشنطة، والغطا ورا. المركز معاير FK:
   مركز المقبض (0.265,0.787,0.10) بين البراجم وأطراف
   الأصابع واقفًا، وx يتبع تمايل اليد ماشيًا بسعة المشي. */
/* ربط FK بالرسغ (16:57): الصيغة القديمة (تمايل sin/cos مستقل)
   كانت تنزلق ضد اليد عشرات المليمترات ماشيًا وواقفًا — عبور
   الإبهام سالب نصف دورة المشي والخنصر يخرج من فراغ المقبض،
   لأن اليد تتبع الحوض/الصدر/الذراع والجركن لا يراها. دلوقتي
   مركز المقبض = رسغ FK + إزاحة في إطار اليد تدور مع سلسلة
   الذراع (معايرة عند وقوف t=0 على نفس موضع ذيل الرفع)،
   وموضع الجسم يُشتق
   بتعويض الدوران حول نقطة القبضة لا مركز الجركن، فالبندول
   يحرّك القاع لا المقبض داخل الأصابع. التمايل الدوراني
   يُقاس بسعة المشي فالواقف ساكن. سلسلة 6 عظام بمتغيرات
   قياسية وخدش ثابت: صفر تخصيص وصفر مثلثات إضافية.
   عظام غائبة/فاسدة = الصيغة القديمة احتياطًا. */
const GRIP_REST = [['hips', 0, 0.94, 0], ['spine', 0, 1.06, 0],
  ['chest', 0, 1.22, 0], ['upperArmR', 0.188, 1.42, 0],
  ['forearmR', 0.198, 1.13, 0], ['handR', 0.208, 0.87, 0]];
const gripScratch = new Float64Array(18);
const rotEuler = (ex, ey, ez, v) => { // نفس اتفاقية FK الاختبار
  let c = Math.cos(ez), sn = Math.sin(ez);
  let x = v[0] * c - v[1] * sn, y = v[0] * sn + v[1] * c, z = v[2];
  c = Math.cos(ey); sn = Math.sin(ey);
  [x, z] = [x * c + z * sn, -x * sn + z * c];
  c = Math.cos(ex); sn = Math.sin(ex);
  [y, z] = [y * c - z * sn, y * sn + z * c];
  v[0] = x; v[1] = y; v[2] = z; return v;
};
const showJerrycan = (person, phase = 0, walkAmp = 0) => {
  const j = person.userData.jerrycan; if (!j) return;
  j.visible = true;
  const ph = Number.isFinite(phase) ? phase : 0;
  const sw = Math.sin(ph);
  const a = Number.isFinite(walkAmp) ? Math.max(0, Math.min(1.45, walkAmp)) : 0;
  const k = Math.min(1, a);
  const rx = 0.06 * sw * k, rz = 0.03 * Math.cos(ph) * k;
  if (j.rotation?.set) j.rotation.set(rx, Math.PI / 2, rz);
  const b = person.userData.bones;
  let ok = !!b;
  if (ok) for (let i = 0; i < 6; i++) {
    const r = b[GRIP_REST[i][0]]?.rotation;
    if (!r || !Number.isFinite(r.x + r.y + r.z)) { ok = false; break; }
    gripScratch[i * 3] = r.x; gripScratch[i * 3 + 1] = r.y;
    gripScratch[i * 3 + 2] = r.z;
  }
  if (!ok || !j.position?.set) {
    if (j.position?.set) j.position.set(0.265 + 0.035 * a * Math.cos(ph),
      0.535 + 0.006 * Math.cos(2 * ph), 0.08 + 0.018 * sw * k);
    return;
  }
  const hp = b.hips.position;
  let x = Number.isFinite(hp?.x) ? hp.x : 0;
  let y = Number.isFinite(hp?.y) ? hp.y : 0.94;
  let z = Number.isFinite(hp?.z) ? hp.z : 0;
  const v = [0, 0, 0];
  for (let i = 1; i < 6; i++) {
    v[0] = GRIP_REST[i][1] - GRIP_REST[i - 1][1];
    v[1] = GRIP_REST[i][2] - GRIP_REST[i - 1][2];
    v[2] = GRIP_REST[i][3] - GRIP_REST[i - 1][3];
    for (let m = i - 1; m >= 0; m--)
      rotEuler(gripScratch[m * 3], gripScratch[m * 3 + 1],
        gripScratch[m * 3 + 2], v);
    x += v[0]; y += v[1]; z += v[2];
  }
  // مركز المقبض عند القبضة، والجسم يدور حوله لا العكس.
  // الإزاحة في إطار اليد نفسه (-0.012,-0.114,0: نزول على
  // محور الكف) وتدور بسلسلة الذراع، فلا تنزلق مع لفّ الصدر
  // أو نقل الوزن واقفًا — إزاحة ثابتة المحاور كانت تفقد
  // عبور الإبهام عند أطراف نقل الوزن (قياس FK 16:57).
  v[0] = -0.0122; v[1] = -0.1136; v[2] = 0;
  for (let m = 5; m >= 0; m--)
    rotEuler(gripScratch[m * 3], gripScratch[m * 3 + 1],
      gripScratch[m * 3 + 2], v);
  const ho = rotEuler(rx, Math.PI / 2, rz, [-0.02, 0.252, 0]);
  j.position.set(x + v[0] - ho[0], y + v[1] - ho[1],
    z + v[2] - ho[2]);
};

/* ثني أصابع يد: الكف في مستوى YZ ووجها للداخل، فالثني دوران
   حول Z بإشارة معاكسة بين اليدين (rotation.z = -sx*curl،
   تحقق FK). curls مصفوفة [MCP,PIP,DIP] لكل إصبع سبابة..خنصر،
   وthumb [مشط,قريبة,بعيدة] بمقابلة مركبة. عظام غائبة تُتخطى. */
export function curlHand(b, side, curls, thumb = [0.2, 0.25, 0.15], fan = null, spread = 0) {
  const sx = side === 'L' ? -1 : 1;
  FINGERS.forEach(([name], f) => {
    for (let i = 0; i < 3; i++) {
      const bone = b[`${name}${i + 1}${side}`];
      if (bone) {
        bone.rotation.z = -sx * (curls[f]?.[i] ?? 0);
        if (i === 0 && fan) bone.rotation.y = sx * (fan[f] ?? 0); // تباعد قبضة موبايل (seq627)
        bone.rotation.x = spread * [-0.10, -0.03, 0.05, 0.13][f] * (i === 0 ? 1 : i === 1 ? 0.35 : 0); // تباعد راحة
      }
    }
  });
  const [t1, t2, t3] = [b[`thumb1${side}`], b[`thumb2${side}`], b[`thumb3${side}`]];
  /* مقابلة الإبهام: مسح عبر الكف نحو الخنصر rotation.x موجب،
     وتقريب كفي z، ولف اللب ليواجه الأصابع y — لا ثني فقط */
  if (t1) { t1.rotation.z = -sx * thumb[0] * 0.75; t1.rotation.x = 1.05 * thumb[0]; t1.rotation.y = sx * 1.45 * thumb[0]; } // مقابلة أهدأ لا لف مفرط (08:57)
  if (t2) { t2.rotation.z = -sx * thumb[1]; t2.rotation.x = 0.5 * thumb[1]; }
  if (t3) { t3.rotation.z = -sx * thumb[2]; t3.rotation.x = 0.4 * thumb[2]; }
}
/* قبضة مقبض جركن واحدة للمشي والوقوف (16:27): أصابع قضيب
   32مم بتدرج سبابة→خنصر وPIP لف رئيسي، وإبهام يلف فوق
   القضيب لا يقف قدامه — ثني أعمق [0.48,0.60,0.42] ومسح
   مشط إضافي x+0.42 عبر الكف نحو الوسطى وتدوير رسغ خفيف
   (x+0.02,y-0.10). بالقياس FK واقفًا: طرف الإبهام الممتد
   كان عند وجه القضيب الداخلي تمامًا ومتجاوزًا السبابة في Z،
   صار عابرًا الوجه الداخلي بـ3مم وبين السبابة والوسطى في Z.
   gripK في index يدرّج دورانات الإبهام كلها فلا قفزة أول إطار. */
const BAG_CURL = [[0.60, 1.20, 0.55], [0.65, 1.25, 0.60],
  [0.70, 1.30, 0.60], [0.80, 1.35, 0.55]];
function bagGrip(b) {
  curlHand(b, 'R', BAG_CURL, [0.48, 0.60, 0.42], null, 0.2);
  if (b.handR) { b.handR.rotation.x += 0.02; b.handR.rotation.y -= 0.10; }
  if (b.thumb1R) { b.thumb1R.rotation.x += 0.42; b.thumb1R.rotation.y -= 0.06; }
  // تعميق عبور الإبهام (16:42): لفّ مشط y-0.06 + مقابلة
  // thumb2/3 x فالطرف الممتد يعبر الوجه الداخلي 9مم بدل 3مم
  // (x-26/y+3/z+30مم من مركز القضيب واقفًا) دون مسّ الأصابع
  // الأربع أو الرسغ، فهامش الخنصر ثابت وبُعد الطرف عن
  // السبابة/الوسطى 24/19مم. gripK يدرّجها مع باقي الإبهام.
  if (b.thumb2R) b.thumb2R.rotation.x += 0.12;
  if (b.thumb3R) b.thumb3R.rotation.x += 0.06;
}
/* شلال استرخاء طبيعي: الخنصر أثنى من السبابة دائمًا */
const RELAXED = [[0.22, 0.28, 0.12], [0.26, 0.34, 0.15], [0.30, 0.40, 0.18], [0.36, 0.46, 0.22]];

/* تنحّي كلاكس جانبي (متر، موقعّع على محور الرصيف): المضيف يمرر
   قوة الالتفات lookAmt وإشارة البعد عن العربية، فالماشي يوسّع
   لحد 0.55م بسرعة خطوة بشرية ويرجع أبطأ بعد رفع الصباع.
   أي قيمة فاسدة (NaN/Infinity/إشارة صفر) = تلاشٍ آمن لصفر،
   والسقف صلب فلا انجراف متراكم مهما طال الكلاكس. */
export function hornStepOffset(cur, amt, sign, dt) {
  const c = Number.isFinite(cur) ? Math.max(-0.55, Math.min(0.55, cur)) : 0;
  const a = Number.isFinite(amt) ? Math.max(0, Math.min(1, amt)) : 0;
  const sg = sign > 0 ? 1 : sign < 0 ? -1 : 0;
  const target = sg * 0.55 * Math.max(0, Math.min(1, (a - 0.3) / 0.7));
  const hdt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;
  const rate = Math.abs(target) > Math.abs(c) ? 0.9 : 0.35;
  return c + Math.max(-rate * hdt, Math.min(rate * hdt, target - c));
}
/* رفع إيد «استنى/وسّع» مع الكلاكس القريب: الإيد الحرة بس
   (حمل يمين = شمال تترفع، حزام شمال = يمين، الاتنين مشغولين
   = لا رفع)، بمزج ناعم من أرجحة المشي وكف يفتح تدريجيًا.
   تحت lookAmt 0.25 التفات بس، والرفع الكامل عند 1. */
const raiseHornHand = (b, amt, carry, strap) => {
  const u = Math.max(0, Math.min(1, (amt - 0.25) / 0.75));
  const wave = u * u * (3 - 2 * u);
  if (!wave) return;
  const side = !carry ? 'R' : !strap ? 'L' : null;
  if (!side) return;
  const sx = side === 'L' ? -1 : 1;
  const arm = b[`upperArm${side}`], fore = b[`forearm${side}`];
  arm.rotation.x += (-2.35 - arm.rotation.x) * wave;
  arm.rotation.z += (sx * 0.30 - arm.rotation.z) * wave;
  fore.rotation.x += (-0.30 - fore.rotation.x) * wave;
  fore.rotation.z = (fore.rotation.z || 0) * (1 - wave);
  const open = [[0.06, 0.08, 0.04], [0.05, 0.07, 0.03],
    [0.06, 0.08, 0.04], [0.08, 0.10, 0.05]];
  curlHand(b, side,
    RELAXED.map((c, f) => c.map((v, i) => v + (open[f][i] - v) * wave)),
    [0.16, 0.20, 0.10].map(v => v * (1 - 0.5 * wave)), null, 1);
};

/* مشية: فخذ ±0.38، كتف معاكس ±0.30، ركبة تنثني في طور التأرجح،
   دوران حوض/صدر متعاكس واهتزاز عمودي — بدل أرجحة كبسولات ±0.55. */
/* دورة المشي من جدول FK مقاس (سفر كاحل الارتكاز ×2 ×0.837
   معامل تماس النعل المعاير قبلًا): amp .3→0.34، .5→0.56،
   .71→0.79، .85→0.94، 1→1.10، 1.25→1.33، 1.4→1.47.
   phase += dist*2π/walkCycleFor(amp) فلا انزلاق قدم. */
const WALK_CYCLE = [[0.08, 0.094], [0.3, 0.357], [0.5, 0.592], [0.71, 0.846],
  [0.85, 1.015], [1, 1.203], [1.25, 1.429], [1.45, 1.617]]; // ×0.94 مع ثني فخذ أقصر فلا انزلاق 9% (11:42 FK)
export const walkCycleFor = amp => {
  const a = Math.max(0.08, Math.min(1.45, Number.isFinite(amp) ? amp : 1));
  for (let i = 1; i < WALK_CYCLE.length; i++)
    if (a <= WALK_CYCLE[i][0]) {
      const [a0, c0] = WALK_CYCLE[i - 1], [a1, c1] = WALK_CYCLE[i];
      return c0 + (c1 - c0) * (a - a0) / (a1 - a0);
    }
  return WALK_CYCLE.at(-1)[1];
};
export const walkAmpForSpeed = speed => Math.min(1.45, // عند 1.4م/ث سعة 1.12: خطوة ~0.70م وإيقاع ~119 لا 131، والجدول نفسه فلا انزلاق (10:27)
  0.88 * Math.pow(Number.isFinite(speed) ? Math.abs(speed) : 1.4, 0.72)); // خطوة 0.656 وإيقاع 128 عند 1.4 (11:57)
// opts.carry: 'bag'|'phone'|'tray' — right arm holds the load
// (swing damped, elbow bent, fingers curled on the grip) and the
// left arm swings wider to compensate; opts.strap: left arm up in
// a hanging grab strap; opts.sway {pitch,roll} vehicle motion the
// body rides. Default walk unchanged.
/* شخصية مشية لكل فرد (12:27): الحاج منحني بطيء الأذرع، الأم
   تمايل أوسع، الأخ أرجحة وبوب أكبر — لا روبوتات بملابس مختلفة.
   تُطبَّع مرة في makePerson وتُحفظ في userData.gait فلا تخصيص
   لكل إطار؛ opts.gait تجاوز نادر يُطبَّع عند الحاجة. */
const GAIT_KEYS = { arm: [1, 0.4, 1.6], spread: [1, 0.5, 1.8],
  stoop: [0, -0.05, 0.25], sway: [1, 0.5, 1.6], bob: [1, 0.4, 1.5],
  knee: [1, 0.5, 1.4], toe: [1, 0.5, 1.6], stride: [1, 0.7, 1.25],
  speed: [1, 0.55, 1.3] };
export function normalizeGait(g) {
  const out = {};
  for (const [k, [d, lo, hi]] of Object.entries(GAIT_KEYS))
    out[k] = Number.isFinite(g?.[k]) ? Math.max(lo, Math.min(hi, g[k])) : d;
  return out;
}
const GAIT_DEFAULT = Object.freeze(normalizeGait(null));
const gaitOf = (person, opts) => opts?.gait ? normalizeGait(opts.gait)
  : (person?.userData?.gait ?? GAIT_DEFAULT);
/* انتقالات (12:42): بوابة ناعمة للثوابت، ولقطة/مزج وضعية عند
   amount<1 فقط فلا تخصيص في الإطار المستقر. */
const sstep = (a, b, v) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u); };
const amountOf = opts => Number.isFinite(opts?.amount)
  ? Math.max(0, Math.min(1, opts.amount)) : 1;
function snapPose(b) { const s = {};
  for (const n in b) s[n] = [b[n].rotation.x, b[n].rotation.y, b[n].rotation.z];
  s._hips = [b.hips.position.x, b.hips.position.y]; return s; }
function blendPose(b, s, e, legs = true) {
  for (const n in b) { if (!legs && /^(thigh|shin|foot|skirt)/.test(n)) continue;
    const v = s[n]; if (!v) continue;
    b[n].rotation.x = v[0] + (b[n].rotation.x - v[0]) * e;
    b[n].rotation.y = v[1] + (b[n].rotation.y - v[1]) * e;
    b[n].rotation.z = v[2] + (b[n].rotation.z - v[2]) * e; }
  if (legs && s._hips) { b.hips.position.x = s._hips[0]
      + (b.hips.position.x - s._hips[0]) * e;
    b.hips.position.y = s._hips[1] + (b.hips.position.y - s._hips[1]) * e; } }

export function poseWalk(person, phase, amp = 1, opts = {}) {
  const b = person.userData.bones;
  const g = gaitOf(person, opts);
  hidePhone(person);
  resetPose(b);
  let A = Math.max(0, Math.min(1.45, Number.isFinite(amp) ? amp : 1)); // سعة بسرعة الجسم حتى جري خفيف
  if (Number.isFinite(opts?.speed)) // سعة لا تسبق الجسم عند الفرملة: أرضية البطل كانت 0.81 عند 0.12م/ث (12:42)
    A = Math.min(A, walkAmpForSpeed(opts.speed) * 1.35 + 0.08);
  const gate = sstep(0, 0.30, A), settle = 1 - sstep(0, 0.35, A);
  const turnRate = Number.isFinite(opts?.turnRate)
    ? Math.max(-2.5, Math.min(2.5, opts.turnRate)) : 0;
  const accel = Number.isFinite(opts?.accel)
    ? Math.max(-3, Math.min(3, opts.accel)) : 0;
  const turnK = Math.max(-1, Math.min(1, turnRate / 2));
  /* محاذاة طور عند الإقلاع: أول خطوة من مرور الرجلين لا انفتاح
     مقص من طور متجمد منتصف خطوة، وتتحرر مع نمو السعة (12:42) */
  const ud = person.userData;
  if (A < 0.05) ud._walkOff = undefined;
  else if (ud._walkOff === undefined && (ud._prevA ?? 0) < 0.05)
    ud._walkOff = phase - Math.round(phase / Math.PI) * Math.PI;
  ud._prevA = A;
  if (ud._walkOff) phase -= ud._walkOff * (1 - Math.min(1, A / 0.6)) ** 2;
  const s = Math.sin(phase) * Math.min(1.2, A), c = Math.cos(phase) * Math.min(1.2, A); // جذع لا يتجمد في المشي السريع (09:12)
  /* موجة فخذ مشكّلة بتوافقية ثالثة: بعد تقصير الثني ضد الطيران
     (10:42) صارت 0.12 ترجع انتشار ارتكاز 0.147؛ قياس FK r163:
     0.06 انتشار 0.030 ومدى 0.699م، ورفع حوض 16مم يمنع غوص النعل. */
  const gait = (Math.sin(phase) - 0.06 * Math.sin(3 * phase)) / 1.12 * A;
  const shinA = A <= 1 ? A : 1 + 0.55 * (A - 1); // ركبة الجري لا تضرب الكعب في المؤخرة
  /* فخذ غير متماثل: ثني أمامي 0.44 وبسط خلفي 0.30 عند amp=1
     (خطوة 0.52م/162 خطوة-دقيقة كانت قصيرة سريعة الإيقاع،
     قياس FK 09:27) بصيغة ناعمة f(g)=0.38g+0.08g|g| */
  const kFly = Math.max(0, Math.min(1, (A - 0.4) / 0.7)); // طيران 25% كان جريًا متنكرًا عند سرعة المشي (10:42 FK)
  const flex = g => (0.365 - 0.052 * kFly) * g + 0.052 * g * g / Math.max(0.35, A); // طفو نعل +34→+20مم وغوص دفع أقل (11:42 FK)
  b.thighL.rotation.x = -flex(gait * (1 + 0.14 * turnK)); // خطوة خارجية أطول في المنعطف
  b.thighR.rotation.x = -flex(-gait * (1 - 0.14 * turnK));
  // الركبة تنثني في التأرجح لا في الوقوف: ذروة الثني منتصف التأرجح
  b.shinL.rotation.x = 0.03 + (0.74 - 0.16 * kFly) * g.knee * shinA * Math.pow(Math.max(0, Math.sin(phase - 4.02)), 2.0) + 0.11 * A * Math.pow(Math.max(0, Math.sin(phase - 0.61)), 8); /* r324 حد ركبة يسار كان مبلوعًا في تعليق فالمشية الحية غير متماثلة 0.11راد */ // ركبة تأرجح ~51° + ركبة أبكر وحمل بعد الكعب
  b.shinR.rotation.x = 0.03 + (0.74 - 0.16 * kFly) * g.knee * shinA * Math.pow(Math.max(0, Math.sin(phase + Math.PI - 4.02)), 2.0) + 0.11 * A * Math.pow(Math.max(0, Math.sin(phase + Math.PI - 0.61)), 8);
  /* معامل ساق أكبر بلا حد دفع: القدم كانت تجرّ إصبعها 34مم
     تحت الأرض في التأرجح (فحص FK) */
  b.footL.rotation.x = -0.75 * b.thighL.rotation.x - 0.84 * b.shinL.rotation.x + 0.09 * A * Math.pow(Math.max(0, Math.sin(phase - 3.15)), 3) - 0.11 * A * Math.pow(Math.max(0, Math.sin(phase - 5.60)), 3); // كعب أولًا ودفع أخير يقرأ من الخلف (12:27)
  b.footR.rotation.x = -0.75 * b.thighR.rotation.x - 0.84 * b.shinR.rotation.x + 0.09 * A * Math.pow(Math.max(0, Math.sin(phase + Math.PI - 3.15)), 3) - 0.11 * A * Math.pow(Math.max(0, Math.sin(phase + Math.PI - 5.60)), 3);
  /* عند A→0 تتقارب الوضعية لوقفة idle نفسها فلا قفزة تبديل:
     قدم متقدمة، ركبة حمل، كوعان وحوض بمقادير الوقوف (12:42) */
  b.thighL.rotation.x += -0.035 * settle; b.thighR.rotation.x += 0.015 * settle;
  b.shinL.rotation.x += 0.02 * settle; b.shinR.rotation.x += -0.01 * settle;
  const carry = ['bag', 'phone', 'tray'].includes(opts?.carry) ? opts.carry : null;
  const strap = opts?.strap === true;
  const armA = Math.min(1.2, A / (A + 0.22) * 1.22) * (0.25 + 0.75 * gate); // غلاف محدود المشتقة: sqrt كانت تضخم أول إطار (12:42)
  /* أرجحة تُقرأ من كاميرا مطاردة خلفية: أكبر وغير متماثلة
     الطور/السعة بين الجهتين، وكوع ورسغ يتأخران عن الكتف
     (سلسلة طور 0.24←0.38←0.70) فلا مترونوم مرآة (12:27) */
  b.upperArmL.rotation.x = carry ? 0.40 * g.arm * Math.sin(phase - 0.24) * armA - 0.05 * A * Math.max(0, -Math.sin(phase - 0.24))
    : 0.415 * g.arm * Math.sin(phase - 0.24) * armA - 0.03 * A * Math.max(0, -Math.sin(phase - 0.24)); // r217 أرجحة أوضح ضمن حد 0.45
  b.upperArmR.rotation.x = carry === 'bag' ? -0.04 * s - 0.06 : carry === 'phone' ? -0.05 * s - 0.38 : carry === 'tray' ? -0.28 : -0.415 * g.arm * Math.sin(phase - 0.06) * armA - 0.04 * A * Math.max(0, Math.sin(phase - 0.06));
  b.upperArmL.rotation.z = -(0.11 + 0.02 * settle + 0.05 * A * Math.max(0, Math.sin(phase - 0.25))) * g.spread;
  /* قدم التأرجح تستبق اتجاه اللف، والمزروعة لا تُفرك (12:42) */
  b.footL.rotation.y = (-0.08 - 0.04 * settle) * g.toe
    + Math.max(-0.28, Math.min(0.28, 0.14 * turnRate))
      * Math.max(0, Math.min(1, b.shinL.rotation.x / 0.6));
  b.footR.rotation.y = (0.08 + 0.02 * settle) * g.toe
    + Math.max(-0.28, Math.min(0.28, 0.14 * turnRate))
      * Math.max(0, Math.min(1, b.shinR.rotation.x / 0.6));
  b.upperArmR.rotation.z = (0.12 + 0.02 * settle + 0.04 * A * Math.max(0, -Math.sin(phase - 0.25))) * g.spread;
  const elbL = Math.sin(phase - 0.38), elbR = Math.sin(phase + Math.PI - 0.38);
  b.forearmL.rotation.x = -(0.16 + 0.06 * gate + 0.06 * A) - 0.34 * armA * Math.max(0, -elbL) ** 1.5 + 0.04 * gate * Math.max(0, elbL);
  b.forearmR.rotation.x = carry === 'bag' ? -0.18 - 0.03 * Math.max(0, s) : carry === 'phone' ? -1.05 + 0.02 * Math.sin(2 * phase - 0.6) * A : carry === 'tray' ? -1.42 + 0.03 * Math.sin(2 * phase - 0.8) * A : -(0.21 + 0.05 * gate + 0.06 * A) - 0.34 * armA * Math.max(0, -elbR) ** 1.5 + 0.04 * gate * Math.max(0, elbR); // صينية: ساعد أفقي وكف مسطحة تحتها
  b.forearmL.rotation.y = -0.12 * gate; b.forearmR.rotation.y = carry ? 0 : 0.12 * gate; // كف يلف للداخل طبيعيًا لا لوح موازٍ للفخذ (r217)
  b.handL.rotation.x = 0.13 * A * Math.sin(phase - 0.70); // رسغ يتأخر عن الكوع
  if (!carry) b.handR.rotation.x = -0.11 * A * Math.sin(phase - 0.85);
  b.hips.rotation.y = 0.10 * s;
  b.hips.rotation.z = -0.06 * A * Math.cos(phase + 0.45); // جانب التأرجح يرتفع لا يغوص
  b.hips.position.x = 0.032 * g.sway * c; b.thighL.rotation.z = -0.039 * g.sway * c; b.thighR.rotation.z = -0.039 * g.sway * c; // تعويض يتناسب مع sway فلا انزلاق قدم عند المتمايلين (12:42) // نقل وزن يقرأ من الخلف بلا زحلقة جانبية (12:27)
  /* رد فعل كلاكس (وردية ليل): opts.lookYaw اتجاه مصدر الصوت نسبيًا
     لوش الماشي وlookAmt قوة الالتفات 0..1 من المضيف (قرب+ضغطة).
     الرأس يلف لحد ±0.85 والصدر يتبعه بجزء صغير فيبان الالتفات
     من كاميرا المطاردة، بلا لمس خطوة/مسار فلا انزلاق ولا اختراق.
     غياب/فساد القيم = المشي الأصلي حرفيًا. */
  const lookAmt = Number.isFinite(opts?.lookAmt)
    ? Math.max(0, Math.min(1, opts.lookAmt)) : 0;
  const lookYaw = Number.isFinite(opts?.lookYaw)
    ? Math.max(-0.85, Math.min(0.85, opts.lookYaw)) : 0;
  b.spine.rotation.y = -0.04 * Math.sin(phase - 0.05) * Math.min(1.2, A); // عمود يشارك لا لوح جذع واحد (13:12)
  b.chest.rotation.y = -0.13 * Math.sin(phase - 0.10) * Math.min(1.2, A) + lookYaw * 0.18 * lookAmt; // معاملات التفات مجموعها 1.0 لا 1.24 (12:42) // كتف ضد حوض متأخر عنه: ~19° نسبي يقرأ من الخلف (12:27)
  b.chest.rotation.x = 0.07 * A + g.stoop + 0.03 * settle + 0.028 * A * Math.cos(2 * phase - 0.6)
    + 0.008 * Math.sin(0.25 * phase + personSeed(person, opts) * 2.3) * gate; // تنفس مشي لا جذع ميت (13:12)
  b.spine.rotation.x = 0.010 * A * Math.cos(2 * phase - 0.6); // انحناء شخصية + ظهر يشتغل مع الخطوة
  b.chest.rotation.z = 0.056 * A * Math.cos(phase + 0.20); // تمايل كتفين أوضح (r217)
  const glance = 0.09 * Math.tanh(1.8 * Math.sin(phase * 0.17
    + personSeed(person, opts) * 2.7)) * (1 - lookAmt) * gate; // لمحة حوله أثناء المشي لا رأس مقفل ولا كاملة قبل أول خطوة
  if (b.neck) b.neck.rotation.y = 0.22 * lookYaw * lookAmt; // الالتفات موزع رقبة/رأس لا مفصل واحد 49°
  b.head.rotation.y = (0.11 * Math.sin(phase - 0.35) * Math.min(1.2, A) + glance) * (1 - lookAmt)
    + 0.60 * lookYaw * lookAmt;
  b.head.rotation.x = -0.025 * A - g.stoop * 0.55 + 0.026 * A * Math.cos(2 * phase - 1.1)
    - 0.005 * Math.sin(0.25 * phase + personSeed(person, opts) * 2.3) * gate
    + 0.02 * Math.sin(0.11 * phase + personSeed(person, opts)) * gate; // رأس لا يتنفس مع الصدر كقطعة واحدة (13:12)
  b.head.rotation.z = -0.010 * A * Math.cos(phase - 0.05); // أفق حي لا تثبيت ميت
  if (turnRate) { // رأس وصدر يقودان اللفة، حوض يتأخر، ميل لداخل المنعطف (12:42)
    b.head.rotation.y += Math.max(-0.38, Math.min(0.38, 0.22 * turnRate));
    b.chest.rotation.y += Math.max(-0.28, Math.min(0.28, 0.14 * turnRate));
    b.hips.rotation.y -= Math.max(-0.10, Math.min(0.10, 0.05 * turnRate));
    b.hips.rotation.z -= Math.max(-0.07, Math.min(0.07, 0.035 * turnRate));
    b.chest.rotation.z -= Math.max(-0.10, Math.min(0.10, 0.05 * turnRate));
    b.head.rotation.z += Math.max(-0.06, Math.min(0.06, 0.03 * turnRate)); }
  if (accel) { // ميل تسارع/فرملة بجسمه لا سرعة تتغير والجذع ثابت (12:42)
    b.chest.rotation.x += 0.032 * accel; b.hips.rotation.x += 0.015 * accel;
    b.head.rotation.x -= 0.018 * accel; }
  /* اهتزاز بطور صحيح: الحوض أعلى في منتصف الارتكاز لا أدنى */
  const sway = 0.05 * s;
  curlHand(b, 'L', RELAXED.map((c, f) => c.map((v, i) => v + sway * [0.6, 0.85, 1.0, 1.15][f] * [1, 0.7, 0.4][i])), [0.18 + 0.02 * s, 0.22, 0.12], null, 1); // أصابع متدرجة لا مخلب واحد (13:12)
  if (carry === 'bag') bagGrip(b); // إبهام فوق القضيب (16:27)
  else if (carry === 'phone') // أصابع خلف ظهر الموبايل وخنصر تحت قاعدته
    curlHand(b, 'R', [[0.38,0.3,0.2],[0.42,0.34,0.22],[0.46,0.38,0.24],[0.6,0.5,0.35]], [0.4,0.45,0.3], null, 0.4);
  else if (carry === 'tray') // أصابع مفرودة تحت الصينية لا قبضة
    curlHand(b, 'R', [[0.15,0.10,0.05],[0.10,0.08,0.04],[0.15,0.10,0.05],[0.25,0.18,0.08]], [0.35,0.30,0.15], null, 0.9);
  else curlHand(b, 'R', RELAXED.map((c, f) => c.map((v, i) => v - sway * [0.6, 0.85, 1.0, 1.15][f] * [1, 0.7, 0.4][i])), [0.18 - 0.02 * s, 0.22, 0.12], null, 1);
  if (strap) { // شمال مرفوعة خطاف في الحزام، والجسم يركب اهتزاز العربية تحتها
    const sAmt = Number.isFinite(opts?.strapAmt)
      ? Math.max(0, Math.min(1, opts.strapAmt)) : 1;
    const sSnap = sAmt < 1 ? snapPose(b) : null;
    b.upperArmL.rotation.x = -2.62 + 0.05 * Math.sin(phase - 0.5) * A; b.upperArmL.rotation.z = -0.28; // يد مثبتة في الحزام والجسم يتمايل تحتها (13:12)
    b.forearmL.rotation.x = -0.28 - 0.04 * Math.sin(phase - 0.5) * A;
    curlHand(b, 'L', [[0.78,0.85,0.6],[0.84,0.92,0.65],[0.88,0.96,0.7],[0.90,0.98,0.72]], [0.30,0.28,0.15], null, 0.3);
    if (sSnap) blendPose(b, sSnap, sstep(0, 1, sAmt), false); // رفع متدرج لا قفزة 150° (12:42)
  }
  raiseHornHand(b, lookAmt, carry, strap); // كلاكس قريب: إيد حرة تترفع فوق الالتفات
  const swP = Number.isFinite(opts?.sway?.pitch) ? Math.min(1, Math.max(-1, opts.sway.pitch)) : 0;
  const swR = Number.isFinite(opts?.sway?.roll) ? Math.min(1, Math.max(-1, opts.sway.roll)) : 0;
  if (swP || swR) { b.chest.rotation.x += swP * 0.10; b.chest.rotation.z += swR * 0.12;
    b.hips.rotation.z += swR * 0.05; b.head.rotation.z -= swR * 0.08; }
    b.hips.position.y = person.userData.baseHipsY + 0.0175 * gate /* r222 نعل كان يغوص 17مم عند سعة1.12 FK */
       - 0.004 * Math.max(0, A - 0.85) // هبوط بسعة: عند 1.4م/ث النعل كان عائمًا +2..8مم 43% من الدورة (12:27 FK)
       - Math.min(0.052, (0.034 + 0.003 * kFly) * g.bob * A * (0.5 - 0.5 * Math.cos(2 * phase)) ** 1.5); // هبوط أبكر لا قمة مسطحة ولا غوص 93مم عند تراكب السعة والشخصية
  if (b.skirtFront) { b.skirtFront.rotation.x = -0.08 * flex(gait); // تأرجح قماش مخمّد ماشية (10:42)
    b.skirtBackL.rotation.x = -0.14 * flex(gait); b.skirtBackR.rotation.x = -0.14 * flex(-gait); }
  if (carry === 'bag') showJerrycan(person, phase, A); // بعد hips.y النهائي فلا تأخر إطار (16:57)
  return b;
}

/* نظرة سكادية: العين تقفز لهدف وتثبت ~2ث لا مسح جيبي روبوتي.
   حتمية من (t,seed) فلا حالة ولا تخصيص، وصفر مثلثات: الرأس
   يتبع النظرة جزئيًا والرمشة غمضة رأس دقيقة (الجفن هندسة ثابتة
   في الشبكة الواحدة، فلا ادعاء جفن متحرك). */
const hash01 = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x); };
export function gazeAt(t = 0, seed = 0) {
  const sd = Number.isFinite(seed) ? seed : 0;
  const tt = (Number.isFinite(t) ? t : 0) + sd * 7.31;
  const segLen = 2.5 + hash01(sd * 13) * 2.5; // ثبات أطول وانحياز للأمام: مسح منتظم ±22° كان قلقًا (12:42)
  const seg = Math.floor(tt / segLen), f = tt / segLen - seg;
  const bias = h => Math.sign(h) * 0.30 * Math.abs(h) ** 1.9; // نظرة أهدأ: ±22° كل 4ث كانت قلقًا (13:12)
  const hold = hash01(seg * 7 + sd * 29) < 0.30; // ~30% من المقاطع تثبيت على الهدف نفسه لا قفزة إجبارية
  const y0 = bias(hash01((seg - 1) * 3 + sd * 17) * 2 - 1);
  const p0 = (hash01((seg - 1) * 3 + 1 + sd * 17) - 0.42) * 0.30;
  const y1 = hold ? y0 : bias(hash01(seg * 3 + sd * 17) * 2 - 1);
  const p1 = hold ? p0 : (hash01(seg * 3 + 1 + sd * 17) - 0.42) * 0.30;
  const dur = 0.18 + 0.35 * Math.abs(y1 - y0); // مدة على قدر الزاوية فلا سرعة رأس 4.4راد/ث
  const u = Math.min(1, f * segLen / dur), e = u * u * (3 - 2 * u);
  /* غمضة رأس منفصلة عن القفزة: ~65% من المقاطع و15% مزدوجة،
     مدة وطور بالهاش فلا مترونوم رمش (13:12) */
  const blinkOn = hash01(seg * 11 + sd * 37) < 0.65;
  const blinkAt = 0.25 + hash01(seg * 13 + sd * 41) * Math.max(0.2, segLen - 0.7);
  const blinkDur = 0.10 + hash01(seg * 17 + sd * 43) * 0.08;
  const bt = f * segLen - blinkAt;
  const env = x => x >= 0 && x < blinkDur
    ? Math.sin(Math.min(1, x / blinkDur) ** 0.7 * Math.PI) : 0;
  const blink = blinkOn ? Math.max(env(bt),
    hash01(seg * 19 + sd * 47) < 0.15 ? env(bt - 0.28) : 0) : 0;
  const drift = 0.005 * Math.sin(tt * 9.0 + sd * 3.1); // انجراف دقيق أثناء التثبيت لا تمثال
  return { yaw: y0 + (y1 - y0) * e + drift, pitch: p0 + (p1 - p0) * e,
    blink };
}
const personSeed = (person, opts) => Number.isFinite(opts?.seed) ? opts.seed
  : Number.isFinite(person?.userData?.seed) ? person.userData.seed : 0;

/* وقفة حية: تنفس ونظرة سكادية ونقل وزن بطيء، بذرة لكل شخصية
   فلا حشد يتنفس ويبص في نفس اللحظة. opts.lookYaw يفرض بصّة
   (ماشي واقف عند عبور يبص يمين وشمال) ويُقص ±0.85. */
export function poseIdle(person, t = 0, opts = {}) {
  t = safeT(t);
  const b = person.userData.bones;
  hidePhone(person);
  resetPose(b);
  const seed = personSeed(person, opts);
  const g = gaitOf(person, opts);
  const breath = Math.sin(t * (1.05 + hash01(seed * 3.7) * 0.55) + seed * 2.3) * (0.85 + 0.15 * Math.sin(t * 0.07 + seed)); // معدل/سعة تنفس بالهاش لا seed%1 (13:12)
  const gaze = gazeAt(t, seed);
  /* نقل وزن بحدث: ثبات ثم انتقال smoothstep كل ~9ث ببذرة،
     لا موجة 27ث لا تُدرك (12:27) */
  const wobCycle = 7 + (seed % 3) * 2, wobT = (t + seed * 3.1) % (wobCycle * 2);
  const wobRaw = wobT < wobCycle ? -1 + 2 * Math.min(1, Math.max(0, (wobT - wobCycle + 1.6) / 1.6))
    : 1 - 2 * Math.min(1, Math.max(0, (wobT - 2 * wobCycle + 1.6) / 1.6));
  const wob = wobRaw * (3 - wobRaw * wobRaw) / 2; // smoothstep على الزمن: لا توقف ميت في المنتصف (12:42)
  const lookAmt = Number.isFinite(opts?.lookAmt)
    ? Math.max(0, Math.min(1, opts.lookAmt)) : 0;
  const lookYaw = Number.isFinite(opts?.lookYaw)
    ? Math.max(-0.85, Math.min(0.85, opts.lookYaw)) : 0;
  b.chest.rotation.x = 0.03 + g.stoop + 0.031 * breath; /* r222 تنفس يُقرأ من مسافة لعب لا 1.3° */
  b.spine.rotation.x = 0.008 * Math.sin(t * 1.4 + seed * 2.3 - 0.5); // تنفس بطبقات متأخرة
  const lookK = Math.max(lookAmt, Number.isFinite(opts?.lookBlend)
    ? Math.max(0, Math.min(1, opts.lookBlend)) : 0); // lookBlend للمسح بلا رفع يد كلاكس
  if (b.neck) { b.neck.rotation.x = -0.012 * breath - g.stoop * 0.4;
    b.neck.rotation.y = 0.20 * lookYaw * lookK + 0.18 * gaze.yaw * (1 - lookK); } // مزج محدب: lookYaw=0 لا يقفز بالرأس 12° (13:12)
  b.chest.rotation.y = lookYaw * 0.15 * lookK + gaze.yaw * 0.10 * (1 - lookK); // صدر يتبع النظرة، والمجموع 1.0 لا 1.42 (12:42)
  b.head.rotation.y = lookYaw * 0.65 * lookK + gaze.yaw * 0.72 * (1 - lookK);
  b.head.rotation.x = gaze.pitch * 0.55 * (1 - 0.75 * lookK) + gaze.blink * 0.008;
  b.head.rotation.z = -0.02 * wob + 0.03 * Math.sin(seed * 7.7); // ميل رأس ثابت لكل شخصية
  b.hips.position.x = 0.036 * g.sway * wob; // نقل وزن يفرّغ رجلًا ويُقرأ
  b.hips.rotation.y = 0.05 * wob + 0.04 * Math.sin(seed * 5.3);
  b.upperArmL.rotation.z = (-0.13 - 0.018 * breath) * g.spread; // فجوة ضوئية عن الجسم
  b.upperArmR.rotation.z = (0.14 + 0.013 * Math.sin(t * 1.4 + seed * 2.3 - 0.6)) * g.spread;
  b.upperArmL.rotation.x = 0.02 + 0.045 * Math.sin(t * 0.31 + seed);
  b.upperArmR.rotation.x = -0.03 + 0.045 * Math.sin(t * 0.43 + seed * 1.7);
  b.forearmL.rotation.x = -0.16 - 0.045 * Math.sin(t * 0.31 + seed) - 0.03 * wob; // دراع تستجيب لنقل الوزن
  b.forearmR.rotation.x = -0.21 - 0.04 * Math.sin(t * 0.43 + seed * 1.7) + 0.025 * wob;
  b.handL.rotation.x = 0.04 * Math.sin(t * 0.37 + seed);
  b.handR.rotation.x = 0.04 * Math.sin(t * 0.29 + seed * 2.1);
  /* فيدجت مجدول: كل ~11ث إيد لجيب/كم 1.6ث بجانب متناوب —
     حدث يكسر التعقيم لا موجة (12:27)؛ يُكتم مع حمل/حزام/كلاكس */
  const fidCycle = 9 + hash01(seed * 5.9) * 8, fidT = (t + seed * 4.7) % fidCycle;
  const fidIdx = Math.floor((t + seed * 4.7) / fidCycle);
  const fidDur = 1.1 + hash01(fidIdx * 3 + seed * 7.3) * 1.2;
  const fidOn = hash01(fidIdx * 5 + seed * 9.1) >= 0.40; // ~40% من الدورات بلا فيدجت فلا مضخة ذراع مجدولة (13:12)
  const fid = (fidOn && !opts?.carry && opts?.strap !== true && lookK < 0.3 && fidT < fidDur)
    ? Math.sin(Math.min(1, fidT / fidDur) ** 0.8 * Math.PI) ** 2 : 0;
  if (fid > 0) {
    const side = hash01(fidIdx * 7 + seed * 11.7) < 0.5 ? 'R' : 'L';
    const fidAmp = 0.24 + hash01(fidIdx * 11 + seed * 13.3) * 0.24;
    b[`forearm${side}`].rotation.x -= fidAmp * fid;
    b[`upperArm${side}`].rotation.x -= fidAmp * 0.37 * fid;
    b.head.rotation.y += (side === 'R' ? 0.16 : -0.16) * fid; // لمحة ناحية الإيد
    b.head.rotation.x += 0.10 * fid; // يبص على إيده لا يلف بس
  }
  b.thighL.rotation.z = -0.025;
  b.thighR.rotation.z = 0.035;
  b.thighL.rotation.x = -0.035; // قدم متقدمة قليلًا
  b.thighR.rotation.x = 0.015;
  b.shinL.rotation.x = 0.05 + 0.05 * Math.max(0, -wob); // ركبة رجل الحمل ترتاح: الإشارة كانت معكوسة (12:42)
  b.shinR.rotation.x = 0.02 + 0.05 * Math.max(0, wob);
  b.footL.rotation.x = 0.05 * Math.max(0, wob); // كعب الرجل الحرة يرتفع
  b.footR.rotation.x = 0.05 * Math.max(0, -wob);
  b.footL.rotation.y = -0.07 - hash01(seed * 17.9) * 0.10; // وقفة لكل شخصية لا سيلويت مستنسخ (13:12)
  b.footR.rotation.y = 0.05 + hash01(seed * 19.3) * 0.10;
  b.thighL.rotation.z += -0.044 * g.sway * wob; b.thighR.rotation.z += -0.044 * g.sway * wob; // تعويض يتناسب مع sway فلا انزلاق 29مم (12:42)
  b.hips.rotation.z = 0.025 + 0.018 * wob;
  b.chest.rotation.z = -0.02 - 0.014 * wob;
  curlHand(b, 'L', RELAXED.map(c => c.map(v => v + 0.03 + 0.02 * Math.sin(t * 0.37 + seed))), [0.16, 0.20, 0.10], null, 1);
  curlHand(b, 'R', RELAXED.map(c => c.map(v => v - 0.02 + 0.02 * Math.sin(t * 0.29 + seed * 2.1))), [0.16, 0.20, 0.10], null, 1);
  if (opts?.carry === 'bag') { // واقف شايل: دراع يمين نازلة بقبضة مقبض وميل خفيف ناحية الحمل
    b.upperArmR.rotation.x = -0.06; b.forearmR.rotation.x = -0.18;
    b.chest.rotation.z = 0.045;
    bagGrip(b); // نفس قبضة المشي حرفيًا فلا قفزة إبهام عند الوقوف (16:27)
  } else if (opts?.carry === 'tray') {
    b.upperArmR.rotation.x = -0.28; b.forearmR.rotation.x = -1.42;
    curlHand(b, 'R', [[0.15,0.10,0.05],[0.10,0.08,0.04],[0.15,0.10,0.05],[0.25,0.18,0.08]], [0.35,0.30,0.15], null, 0.9);
  }
  if (opts?.strap === true) { // واقف في ميكروباص ماسك الحزام وبيتمايل مع العربية
    const sAmt = Number.isFinite(opts?.strapAmt)
      ? Math.max(0, Math.min(1, opts.strapAmt)) : 1;
    const sSnap = sAmt < 1 ? snapPose(b) : null;
    b.upperArmL.rotation.x = -2.62; b.upperArmL.rotation.z = -0.28;
    b.forearmL.rotation.x = -0.28;
    curlHand(b, 'L', [[0.78,0.85,0.6],[0.84,0.92,0.65],[0.88,0.96,0.7],[0.90,0.98,0.72]], [0.30,0.28,0.15], null, 0.3);
    if (sSnap) blendPose(b, sSnap, sstep(0, 1, sAmt), false);
    const swP = Number.isFinite(opts?.sway?.pitch) ? Math.min(1, Math.max(-1, opts.sway.pitch)) : 0;
    const swR = Number.isFinite(opts?.sway?.roll) ? Math.min(1, Math.max(-1, opts.sway.roll)) : 0;
    b.chest.rotation.x += swP * 0.10; b.chest.rotation.z += swR * 0.12;
    b.head.rotation.z -= swR * 0.08;
  }
  raiseHornHand(b, lookAmt,
    ['bag', 'tray'].includes(opts?.carry) ? opts.carry : null,
    opts?.strap === true); // واقف عند عبور وكلاكس قريب: إيد حرة تترفع
  b.hips.position.y = person.userData.baseHipsY - 0.004 * (1 - wob * wob) - 0.012 * Math.abs(wob) * (1 - Math.abs(wob)); // غوص أثناء نقل الوزن لا عند الثبات (13:12)
  if (opts?.carry === 'bag') showJerrycan(person, t * 1.4); // FK بعد hips.y، وبلا سعة مشي فلا بندول واقفًا (16:57)
  return b;
}

/* راكب موتوسيكل: رجلين مفرودتين حوالين التانك وقدمين على الدواسات،
   دراعين لقدام على الجادون بقبضة ملفوفة، وجسم يميل مع الملف وراس
   تثبّت أفقها عكسه. opts: steer/lean راديان، throttle/brake 0..1
   لثني الرسغ اليمين مع البنزين. صفر مثلثات: وضعية عظام بس. */
export function poseMotorcycle(person, t = 0, opts = {}) {
  const b = person.userData.bones;
  hidePhone(person); resetPose(b); t = safeT(t);
  const steer = Number.isFinite(opts?.steer) ? Math.min(0.65, Math.max(-0.65, opts.steer)) : 0;
  const lean = Number.isFinite(opts?.lean) ? Math.min(0.7, Math.max(-0.7, opts.lean)) : 0;
  const thr = Number.isFinite(opts?.throttle) ? Math.min(1, Math.max(0, opts.throttle)) : 0;
  const brake = Number.isFinite(opts?.brake) ? Math.min(1, Math.max(0, opts.brake)) : 0; // فرامل كانت موثقة وميتة (11:27)
  b.hips.position.y = person.userData.baseHipsY - 0.34; // قاعد على كرسي الموتوسيكل
  b.hips.rotation.x = 0.18; b.hips.rotation.z = lean * 0.55;
  b.thighL.rotation.x = -1.12; b.thighR.rotation.x = -1.12;
  b.thighL.rotation.z = -0.40; b.thighR.rotation.z = 0.40; // ركب حاضنة التانك
  b.shinL.rotation.x = 1.52; b.shinR.rotation.x = 1.52;
  b.footL.rotation.x = -0.35; b.footR.rotation.x = -0.35 - thr * 0.12 + brake * 0.18; // قدم فرامل تضغط // قدم بنزين/فرامل خلفية
  b.chest.rotation.x = 0.30 + brake * 0.10 + 0.02 * Math.sin(t * 9) * (0.4 + thr); // جسم يندفع مع الفرملة // اهتزاز موتور خفيف
  b.chest.rotation.y = steer * 0.35; b.chest.rotation.z = lean * 0.75;
  b.head.rotation.z = -lean * 0.62; b.head.rotation.y = steer * 0.55;
  b.head.rotation.x = -0.12;
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    b[`upperArm${side}`].rotation.x = -0.88 - steer * s * 0.18;
    b[`upperArm${side}`].rotation.z = s * 0.38;
    b[`forearm${side}`].rotation.x = -0.52;
    b[`hand${side}`].rotation.x = side === 'R' ? 0.22 + thr * 0.38 - brake * 0.15 : 0.22 - brake * 0.10; // أصابع على ذراع الفرامل // رسغ بنزين يلف مع الدعسة
    curlHand(b, side, [[0.86,0.95,0.7],[0.90,1.0,0.75],[0.92,1.02,0.78],[0.88,0.98,0.72]], [0.55,0.5,0.35], null, 0.15);
  }
  return b;
}

/* تلويح الراكب: دراع يمين مرفوعة فوق الراس وساعد يلوّح */
export function poseWave(person, t = 0, opts = {}) {
  const b = poseIdle(person, t, opts);
  /* غلاف رفع/إنزال opts.amount 0..1: ذراع تصعد وتنزل بلا
     قفزة من الوقفة للتلويح (12:27)؛ غيابه = تلويح كامل كما كان */
  const amt = amountOf(opts);
  const e = amt * amt * (3 - 2 * amt);
  const wt = Number.isFinite(opts?.waveT) ? opts.waveT : t; // طور النوبة لا ساعة مطلقة تقفز بعد إيقاف
  b.upperArmR.rotation.z += (2.35 - b.upperArmR.rotation.z) * e;
  b.upperArmR.rotation.x += (-0.10 - b.upperArmR.rotation.x) * e;
  b.forearmR.rotation.x += (-0.12 - b.forearmR.rotation.x) * e;
  const waveEnv = 0.75 + 0.25 * Math.sin(wt * 0.9 + personSeed(person, opts)); // سعة تتنفس لا مترونوم 0.89Hz ثابت (13:12)
  b.forearmR.rotation.z = e * (0.65 + 0.42 * waveEnv * Math.sin(wt * (5.2 + hash01(personSeed(person, opts) * 23.7) * 0.9)));
  b.handR.rotation.z = e * 0.18 * Math.sin(wt * 5.6 - 0.7); // رسغ يتأخر عن الساعد
  const open = [[0.04, 0.05, 0.02], [0.04, 0.05, 0.02], [0.05, 0.06, 0.03], [0.06, 0.08, 0.04]];
  curlHand(b, 'R', RELAXED.map((c, f) => c.map((v, i) => v + (open[f][i] - v) * e)),
    [0.16, 0.20, 0.10].map((v, i) => v + ([0.10, 0.12, 0.06][i] - v) * e), null, 1); // أصابع تتدرج لا عتبة 0.5
  b.handR.rotation.y = 1.45 * e; // كف التلويح للأمام لا حافة كاراتيه
  if (Number.isFinite(opts?.scanYaw)) { // مسح موزع رأس/رقبة/صدر لا رأس بومة (13:12)
    const scan = Math.max(-0.85, Math.min(0.85, opts.scanYaw)) * (1 - e);
    b.head.rotation.y = scan * 0.62;
    if (b.neck) b.neck.rotation.y = scan * 0.23;
    b.chest.rotation.y += scan * 0.15; }
  else b.head.rotation.y *= (1 - e);
  b.head.rotation.x *= (1 - e); // بيبص للتاكسي اللي بيشاور له
  b.head.rotation.z = e * (0.06 + 0.03 * Math.sin(wt * 5.6)); // رأس يهز مع التلويح
  return b;
}

/* زمن/خيارات فاسدة لا تسمّم الوضع: NaN يرجع صفرًا */
const safeT = t => (Number.isFinite(t) ? t : 0);

/* جلوس على كرسي (بواب المدخل/الحاج على القهوة): الفخذ شبه أفقي
   والساق شبه عمودية والقدم مسطحة على الأرض. زاوية الفخذ تُحل من
   ارتفاع الكرسي بحيث يبقى الكاحل عند 0.08م مهما كان الكرسي:
   kneeY = 0.08 + 0.39*cos(0.10)، وcos(thigh) = (hipY-kneeY)/0.43.
   opts.seatHeight بالمتر (افتراضي 0.45، يُقص 0.16–0.60: كنبة
   التاكسي الخلفية 0.18 فوق أرضيتها بعد تنزيلها)،
   وopts.handsOnThighs افتراضيًا true، وopts.lean ميلان جذع
   لقدام بالراديان (راكب بيوطّي تحت سقف واطي، يُقص 0–0.65)
   موزع على الحوض/العمود/الصدر مع تعويض رأس فلا يبص في حجره. */
export function poseSit(person, t = 0, opts = {}) {
  const b = person.userData.bones;
  t = safeT(t);
  const sitAmt = amountOf(opts);
  /* مزج من وقفة idle الحية لا من صفر: ذراعان ملتصقتان وأصابع
     مفرودة عند amount=0 كانت قفزة ثانية (12:42) */
  const idleSnap = sitAmt < 1
    ? (poseIdle(person, t, { seed: opts?.seed }), snapPose(b)) : null;
  hidePhone(person);
  resetPose(b);
  const sy = Number.isFinite(person.userData.heightScale) && person.userData.heightScale > 0
    ? person.userData.heightScale : 1;
  const seatWorld = Number.isFinite(opts?.seatHeight)
    ? Math.max(0.16, Math.min(0.60, opts.seatHeight)) : 0.45;
  const lean = Number.isFinite(opts?.lean)
    ? Math.max(0, Math.min(0.65, opts.lean)) : 0;
  /* حركة عربية: pitch موجب = فرملة (الجسم يندفع لقدام)، سالب =
     تسارع (يرجع للمسند)؛ roll موجب = ميل لليمين في ملف شمال.
     المضيف يمرر قيمًا منعّمة -1..1؛ بلا opts الوضعية كما كانت. */
  const mPitch = Number.isFinite(opts?.motion?.pitch)
    ? Math.max(-1, Math.min(1, opts.motion.pitch)) : 0;
  const mRoll = Number.isFinite(opts?.motion?.roll)
    ? Math.max(-1, Math.min(1, opts.motion.roll)) : 0;
  const duck = Number.isFinite(opts?.duck)
    ? Math.max(0, Math.min(1, opts.duck)) : 0; // وطّي دخول/خروج باب
  const headYaw = Number.isFinite(opts?.headYaw)
    ? Math.max(-0.9, Math.min(0.9, opts.headYaw)) : null;
  const seat = seatWorld / sy; // ارتفاع الكرسي عالمي، والعظام محلية
  const hipY = seat + 0.135; // غوص وسادة 5مم انضغاطًا لا 20 (08:57)
  const lowSeat = clamp01((0.32 - seatWorld) / 0.14); // كنبة واطية: قدمان لقدام فلا ركب 200مم فوق الحوض (09:27)
  const kneeY = 0.074 + 0.39 * Math.cos(0.10) - 0.008 * lowSeat; // نعل كنبة واطية على الأرض لا عائم 10مم (11:42 FK) // نعل 3-9مم فوق الأرض لا عائم 13-29 (10:42 FK) // نعل لا يغوص 6مم (09:12)
  const thighA = Math.acos(Math.max(-1, Math.min(1, (hipY - duck * 0.04 - 0.04 - kneeY) / 0.43))); // وطي لا يغرق في الوسادة (09:12) // الوطي لا يغرق القدم (08:12) // مفصل الفخذ تحت الحوض بـ0.04
  const breath = Math.sin(t * (1.18 + hash01(personSeed(person, opts) * 3.7) * 0.34) + personSeed(person, opts) * 2.3); // معدل تنفس لكل قاعد لا 13.4/دقيقة للكل (13:12)
  b.thighL.rotation.x = -thighA - 0.025 - (lean + duck * 0.34 + mPitch * 0.13) * 0.25; // تعويض ميل الحوض (08:12)
  b.thighR.rotation.x = -thighA - 0.020 - (lean + duck * 0.34 + mPitch * 0.13) * 0.25; // تعويض ميل الحوض فالقدم مسطحة (07:57) // رجل أريح من التانية
  b.thighL.rotation.z = 0.010; // ركب 169مم لا مضغوطة 135 (10:27) // ركب أقرب فعلًا: الإشارة كانت معكوسة (09:12)
  b.thighR.rotation.z = -0.015;
  b.shinL.rotation.z = 0.008; b.shinR.rotation.z = -0.002; // حذاء لا يركب جاره
  b.shinL.rotation.x = thighA + 0.095 - 0.38 * lowSeat;
  b.shinR.rotation.x = thighA + 0.065 - 0.38 * lowSeat;
  const dynLean = lean + duck * 0.34 + mPitch * 0.13;
  b.footL.rotation.x = -0.075 + 0.38 * lowSeat; // نعل مستوٍ عند المقعد الواطي لا أصابع في الهواء (10:27) // ميل الحوض والفخذ يلغيانه، لا غوص أصابع (09:12) // نعل مستوٍ مع الميلان (08:57)
  const footTapGate = sstep(0.35, 0.65, Math.sin(t * 0.23 + personSeed(person, opts) * 5.1)); // بوابة ناعمة: ثنائية كانت تقفز بالقدم 0.06 في فريم (13:12)
  b.footR.rotation.x = -0.060 + 0.38 * lowSeat - 0.06 * footTapGate * Math.max(0, Math.sin(t * (2.2 + hash01(personSeed(person, opts) * 6.1) * 0.8) + personSeed(person, opts) * 2.71)) ** 2; // نقر قدم بنوبات لا مترونوم
  b.footL.rotation.y = -0.07;
  b.footR.rotation.y = 0.08;
  const tuck = Number.isFinite(opts?.tuck) ? Math.max(0, Math.min(1, opts.tuck)) : 0;
  if (tuck > 0) { // انزلاق قاعد: قدمين مضمومتين عن الأرضية لا جرّ نعل (13:12)
    b.shinL.rotation.x += 0.55 * tuck; b.shinR.rotation.x += 0.62 * tuck;
    b.thighL.rotation.x -= 0.10 * tuck; b.thighR.rotation.x -= 0.13 * tuck;
    b.footL.rotation.x += 0.35 * tuck; b.footR.rotation.x += 0.38 * tuck; }
  b.hips.rotation.x = 0.02 + dynLean * 0.25; // جذع أقل انحناء افتراضيًا (10:27)
  b.hips.rotation.z = mRoll * 0.05;
  b.spine.rotation.x = 0.02 + dynLean * 0.35;
  b.spine.rotation.z = mRoll * 0.07;
  b.chest.rotation.x = 0.02 + dynLean * 0.55 + 0.016 * breath; // انحناء عمودي مركز فالتاج تحت السقف فعلًا (11:42 FK)
  b.chest.rotation.z = mRoll * 0.09;
  b.chest.rotation.y = mRoll * 0.05; // كتف يقدم مع الميل لا لوح صلب
  if (b.neck) { b.neck.rotation.x = -dynLean * 0.30; b.neck.rotation.z = -mRoll * 0.06; } // لا ينظر لحجره (08:57)
  const gaze = gazeAt(t, personSeed(person, opts));
  b.head.rotation.y = headYaw !== null ? headYaw * 0.76 : (gaze.yaw * 0.7
    + Math.max(-0.22, Math.min(0.22, -0.35 * mRoll))); // التفات الباب موزع لا بومة (13:12) // رأس يلف داخل الملف (12:27)
  if (headYaw !== null) { if (b.neck) b.neck.rotation.y = headYaw * 0.16;
    b.chest.rotation.y += headYaw * 0.08; }
  b.head.rotation.x = 0.03 - dynLean * 0.30 + (mPitch > 0 ? mPitch * 0.07 : mPitch * 0.035) // فرملة تندفع أكثر من تسارع
    + (headYaw === null ? gaze.pitch * 0.4 + gaze.blink * 0.008
      : (gaze.pitch * 0.4 + gaze.blink * 0.008) * 0.35); // رأس الباب لا يتجمد كليًا
  b.head.rotation.z = -mRoll * 0.10 + 0.02 * Math.sin(personSeed(person, opts) * 7.7); // أفق + ميل شخصية (13:12)
  if (opts?.handsOnThighs === false) {
    b.upperArmL.rotation.z = -(0.16 + 0.012 * breath);
    b.upperArmR.rotation.z = 0.16 + 0.010 * breath;
    b.forearmL.rotation.x = -0.14;
    b.forearmR.rotation.x = -0.23; // غير مرآة وأصابع مرتخية لا مستقيمة صفرية (13:12)
    curlHand(b, 'L', RELAXED, [0.16, 0.20, 0.10], null, 1);
    curlHand(b, 'R', RELAXED.map(c => c.map(v => v + 0.04)), [0.18, 0.22, 0.12], null, 1);
  } else {
    b.upperArmL.rotation.x = 0.02 - dynLean * 0.60 - 0.5 * (seatWorld - 0.45) - 0.012 * breath; // تعويض تنفس: كف لا تفرك الفخذ ±10مم (13:12) // ميلان لا يرمي اليدين بعد الركب (10:42) // كف يبقى على الفخذ مع الميل والمقعد (10:27) // مع الميلان الكف يفضل على الفخذ
    b.upperArmR.rotation.x = 0.04 - dynLean * 0.60 - 0.5 * (seatWorld - 0.45) - 0.011 * breath; // يد يمنى خارج الفخذ لا مدفونة (10:27)
    const brace = Math.max(0, mPitch);
    const seatK = Math.max(-0.15, Math.min(0.27, 0.45 - seatWorld)) * 2.1; // تعويض مقعد بقياس FK (11:42)
    b.forearmL.rotation.x = -0.925 - seatK + 0.10 * dynLean - brace * 0.10 - Math.max(0, -mRoll) * 0.08; // كف تلامس الفخذ على الكرسي لا تحوم 21مم (11:42 FK)
    b.forearmR.rotation.x = -0.99 - seatK + 0.10 * dynLean - brace * 0.10 - Math.max(0, mRoll) * 0.08; // كفان غير مرآة // كف على الفخذ عند أي ارتفاع مقعد (08:42)
    b.upperArmL.rotation.z = 0.11; // كف على حافة الحجر الأخفض (11:57)
    b.upperArmR.rotation.z = -0.11;
    b.forearmL.rotation.y = 0.85; // كف على محور الفخذ لا قطري في الحجر (10:42 FK)
    b.forearmR.rotation.y = -0.85;
    b.handL.rotation.x = -0.40 + 1.5 * (seatWorld - 0.45); b.handL.rotation.y = 0.30; b.handL.rotation.z = -0.25; // كف مسطحة على الفخذ (07:57)
    b.handR.rotation.x = -0.40 + 1.5 * (seatWorld - 0.45); b.handR.rotation.y = -0.30; b.handR.rotation.z = 0.25;
    const drape = [[0.10, 0.14, 0.06], [0.12, 0.16, 0.08], [0.14, 0.18, 0.09], [0.16, 0.20, 0.10]];
    const fingerDrift = 0.025 * Math.sin(t * 0.33 + personSeed(person, opts));
    curlHand(b, 'L', drape.map(c => c.map(v => v + 0.03 + fingerDrift)), [0.09, 0.13, 0.06], null, 0.55);
    curlHand(b, 'R', drape.map(c => c.map(v => v - 0.015 - fingerDrift)), [0.16, 0.20, 0.10], null, 0.80); // يدان غير مرآة وأصابع مفرودة (13:12)
    // نقر سبابة على الفخذ نوبات قصيرة: صبر الراكب له إيقاع
    const tapGate = sstep(0.20, 0.55, Math.sin(t * 0.31 + personSeed(person, opts) * 3.7))
      * (1 - sstep(0.35, 0.65, Math.max(Math.abs(mPitch), Math.abs(mRoll)))); // بوابة ناعمة وتسكت في الفرملة الجامدة (13:12)
    const tap = tapGate * Math.max(0, Math.sin(t * 5.2 + personSeed(person, opts) * 1.93)) ** 8;
    if (b.index1R) b.index1R.rotation.z -= tap * 0.20;
    if (b.index2R) b.index2R.rotation.z -= tap * 0.10;
  }
  const strapAmt = Number.isFinite(opts?.strapAmt)
    ? Math.max(0, Math.min(1, opts.strapAmt)) : (opts?.strap === true ? 1 : 0);
  if (strapAmt > 0) { // يمين لمقبض السقف بمزج متدرج لا قفزة فخذ↔سقف عند العتبة (13:12)
    const strapSnap = strapAmt < 1 ? snapPose(b) : null;
    b.upperArmR.rotation.x = -2.45; b.upperArmR.rotation.z = 0.34;
    b.forearmR.rotation.x = -0.30 - 0.10 * mRoll; b.forearmR.rotation.y = 0; // يد مثبتة والجسم يميل تحتها
    b.handR.rotation.x = 0; b.handR.rotation.y = 0; b.handR.rotation.z = 0;
    curlHand(b, 'R', [[0.78,0.85,0.6],[0.84,0.92,0.65],[0.88,0.96,0.7],[0.90,0.98,0.72]], [0.30,0.28,0.15], null, 0.3);
    if (strapSnap) blendPose(b, strapSnap, sstep(0, 1, strapAmt), false);
  }
  b.hips.position.y = hipY - duck * 0.04; // يوطّي بجسمه كله تحت سقف الباب
  const amount = sitAmt;
  if (amount < 1 && idleSnap) { // انتقال ركوب/نزول: وقوف حي→جلوس بلا قفزة (12:42)
    const legK = amount ** 0.56; // لا غوص نعل في نصف الانتقال (11:27 FK)
    for (const name in b) {
      const k = /^(thigh|shin|foot)/.test(name) ? legK : amount;
      const v = idleSnap[name]; if (!v) continue;
      b[name].rotation.x = v[0] + (b[name].rotation.x - v[0]) * k;
      b[name].rotation.y = v[1] + (b[name].rotation.y - v[1]) * k;
      b[name].rotation.z = v[2] + (b[name].rotation.z - v[2]) * k;
    }
    const standY = Number.isFinite(person.userData.baseHipsY)
      ? person.userData.baseHipsY : 0.94;
    b.hips.position.x = idleSnap._hips[0] * (1 - amount);
    b.hips.position.y = standY + (b.hips.position.y - standY) * amount;
    /* وطي الباب ونظرة الباب لا يتقلصان مع المزج: خلوص السقف
       في منتصف الدخول أهم منه عند القعود الكامل (12:42) */
    b.chest.rotation.x += (1 - amount) * duck * 0.34 * 0.55;
    b.spine.rotation.x += (1 - amount) * duck * 0.34 * 0.35;
    b.hips.rotation.x += (1 - amount) * duck * 0.34 * 0.25;
    b.head.rotation.x -= (1 - amount) * duck * 0.34 * 0.30;
    if (headYaw !== null) b.head.rotation.y = headYaw;
  }
  if (b.skirtFront?.position) { // قماش حول صندوق المقعد لا مخروط فوقه (10:42)
    const skirtDy = (0.94 - (hipY - duck * 0.04)) * amount;
    b.skirtFront.position.y = -0.04 + skirtDy + 0.014 * amount;
    b.skirtFront.position.z = 0.02 + (0.38 + 0.14 * lowSeat) * amount; // لوح أمامي على سطح الساق لا داخلها (11:42 FK)
    b.skirtFront.rotation.x = 0.065 * amount; // لوح أمامي يتناقص نحو الساقين لا عمودي
    b.skirtBackL.position.x = -0.02 - 0.034 * amount;
    b.skirtBackR.position.x = 0.02 + 0.034 * amount;
    b.skirtBackL.position.y = b.skirtBackR.position.y = -0.04 + skirtDy + 0.020 * amount; // لوح خلفي أوسع وأخفض حول المقعد (11:57) // حافة خلفية ترتاح على الوسادة لا تغوص فيها (11:42 FK)
    b.skirtBackL.position.z = b.skirtBackR.position.z = -0.02 - 0.125 * amount;
    b.skirtBackL.rotation.x = b.skirtBackR.rotation.x = -0.07 * amount; // قص لوح أقل (11:42)
    b.skirtBackL.rotation.z = 0.018 * amount; b.skirtBackR.rotation.z = -0.018 * amount;
  }
  return b;
}

/* كوباية شاي في اليمين: ساعد مرفوع والكوباية قدام الصدر، وكل
   ~7 ثواني رشفة ترفعها ناحية الفم مع إيماءة راس خفيفة.
   يد الكوباية شبه ثابتة (أي هز فيها يقرأ انسكابًا). */
export function poseTea(person, t = 0, opts = {}) {
  const b = opts?.seated ? poseSit(person, safeT(t), opts) : poseIdle(person, safeT(t), opts);
  const teaSnap = amountOf(opts) < 1 ? snapPose(b) : null;
  t = safeT(t);
  b.forearmR.rotation.y = 0; b.handR.rotation.z = 0;
  const teaPeriod = 6 + hash01(personSeed(person, opts) * 27.1) * 5; // دورة 6-11ث لكل شخص لا 7 ثابتة (13:12)
  const cycle = (((t + personSeed(person, opts) * 2.9) % teaPeriod) + teaPeriod) % teaPeriod;
  const sip = cycle < 1.6 ? Math.sin((cycle / 1.6) * Math.PI) ** 2 : 0;
  const teaBreath = 0.012 * Math.sin(t * 1.3 + personSeed(person, opts) * 2.3); // كوباية تتنفس مع الصدر 1-2مم لا منفصلة
  b.upperArmR.rotation.x = -0.12 - 0.55 * sip + teaBreath; // رشفة تصل الفم فعلًا (08:12 FK)
  b.upperArmR.rotation.y = -0.55 - 0.35 * sip;
  b.upperArmR.rotation.z = 0.20 - 0.35 * sip;
  b.forearmR.rotation.x = -1.90 - 0.55 * sip;
  b.handR.rotation.x = 0.25 + 0.30 * sip; // معصم يعوّض حتى لا يميل الكوب
  curlHand(b, 'R', [[0.90, 1.00, 0.40], [0.98, 1.08, 0.45], [1.06, 1.16, 0.50], [1.14, 1.24, 0.55]], [0.45, 0.45, 0.30]); // قبضة كوباية زجاج بلا يد
  b.head.rotation.x = 0.06 + 0.14 * sip;
  b.head.rotation.y = gazeAt(t, personSeed(person, opts)).yaw * 0.45; // نظرة سكادية لا بندول
  if (!opts?.seated) b.forearmL.rotation.x += -0.26; // شمال حية بإزاحة لا تثبيت يقتل تأرجح الوقفة (13:12)
  if (teaSnap) blendPose(b, teaSnap, sstep(0, 1, amountOf(opts)), false);
  return b;
}

/* موبايل بإيدين قدام البطن/الصدر وراس نازلة عليه، مع رفعة راس
   عرضية كل ~9 ثواني يبص على الشارع ويرجع. جسم الموبايل نفسه
   يظهر هنا فقط بين الكفين (PHONE.center من FK)، وينزل مع
   الحوض قاعدًا ويهتز معه ماشيًا. opts.walkPhase طور مشي:
   الرجلان والحوض من poseWalk والدراعان والراس على الموبايل،
   لأن البطل يمشي والموبايل مفتوح في يده (مسكة ×0.72). */
export function posePhone(person, t = 0, opts = {}) {
  const baseOpts = { ...opts, carry: undefined, strap: undefined }; // لا جركن وموبايل معًا (12:42)
  const b = opts?.seated ? poseSit(person, safeT(t), baseOpts)
    : Number.isFinite(opts?.walkPhase) ? poseWalk(person, opts.walkPhase, opts.walkAmp ?? 1, baseOpts)
    : poseIdle(person, safeT(t), baseOpts);
  const phoneSnap = amountOf(opts) < 1 ? snapPose(b) : null;
  t = safeT(t);
  b.forearmL.rotation.y = 0; b.forearmR.rotation.y = 0;
  b.handL.rotation.x = 0; b.handR.rotation.x = 0;
  const phonePeriod = 7 + hash01(personSeed(person, opts) * 31.7) * 7; // لمحة كل 7-14ث لا 9 بالساعة (13:12)
  const cycle = (((t + personSeed(person, opts) * 3.7) % phonePeriod) + phonePeriod) % phonePeriod;
  const glance = cycle > phonePeriod - 1.4 ? Math.sin(((cycle - (phonePeriod - 1.4)) / 1.4) * Math.PI) ** 2 : 0;
  const elbowDrop = (hash01(personSeed(person, opts) * 33.1) - 0.5) * 0.10; // كوع أخفض من التاني لكل شخص
  b.upperArmL.rotation.x = -0.30 + elbowDrop; // كوعان لاصقان بالجانبين لا مرفوعان
  b.upperArmR.rotation.x = -0.30 - elbowDrop;
  b.upperArmL.rotation.z = 0.10; // كوعين داخلين لجوه
  b.upperArmR.rotation.z = -0.10;
  b.forearmL.rotation.x = -1.55;
  b.forearmR.rotation.x = -1.55; // مستوى كف يوازي ظهر الموبايل (seq627 FK)
  b.handL.rotation.set ? b.handL.rotation.set(0.48, -0.26, 0.08)
    : Object.assign(b.handL.rotation, { x: 0.48, y: -0.26, z: 0.08 });
  b.handR.rotation.set ? b.handR.rotation.set(0.44, 0.26, -0.08)
    : Object.assign(b.handR.rotation, { x: 0.44, y: 0.26, z: -0.08 }); // كفان شبه متوازيين على ظهر اللوح (08:57)
  // تعويض بنية: كتفا الممتلئ أبعد 33مم فكانت قبضته حول فراغ
  const fz = 0.38 + 0.28 * (clampBuild(person.userData?.build) - 1);
  b.forearmL.rotation.z = fz;
  b.forearmR.rotation.z = -fz;
  const grip = [[0.515, 0.50, 0.27], [0.615, 0.57, 0.31],
    [0.695, 0.63, 0.35], [0.96, 0.72, 0.36]] // وسادات تلمس الظهر لا تحوم 3-4مم (11:27 FK) // إعادة قياس FK بعد إطالة الأصابع: خنصر تحت القاعدة لا داخل الجسم (10:42)
  const gripR = [[0.50, 0.45, 0.25], [0.58, 0.52, 0.29], // وسادات يمين على الظهر لا بحافته (11:42)
    [0.625, 0.58, 0.33], [0.88, 0.64, 0.26]]; // خنصر يمين خارج جسم الموبايل
  const fan = [0.16, 0.02, -0.10, -0.26]; // صفوف يمين/شمال متباعدة 13-16مم لا تخترق بعضها (10:42)
  curlHand(b, 'L', grip, [0.43, 0.41, 0.195], fan);
  const scrollBurst = sstep(0.1, 0.6, Math.sin(t * 0.47 + personSeed(person, opts) * 4.3)); // سكرول بنوبات ووقفات لا مترونوم إبهام (13:12)
  curlHand(b, 'R', gripR, [0.53 + 0.035 * scrollBurst * Math.sin(t * 3.1),
    0.39 + 0.012 * scrollBurst * Math.sin(t * 3.1), 0.175], [0.22, 0.08, -0.04, -0.20]); // صفوف يمين/شمال تتشابك لا تتطابق (11:57)
  b.chest.rotation.x = 0.13 - 0.05 * glance + 0.010 * Math.sin(t * 1.25 + personSeed(person, opts) * 2.3); // انحناء + تنفس لا صدر ميت
  b.neck.rotation.x = 0.20 * (1 - glance); // مجموعه 0.71 راد على الموبايل
  b.head.rotation.x = 0.38 * (1 - glance) + 0.015 * Math.sin(t * 1.1);
  b.head.rotation.y = gazeAt(t, personSeed(person, opts)).yaw * 0.12 + (hash01(Math.floor((t + personSeed(person, opts) * 3.7) / phonePeriod) * 3 + personSeed(person, opts)) < 0.5 ? -0.18 : 0.18) * glance; // لمحة بجهة هاش ونظرة دقيقة على الشاشة (13:12)
  const phone = person.userData.phone;
  if (phone) {
    phone.visible = true;
    const bd = clampBuild(person.userData?.build) - 1; // عمق القبضة ينزاح مع البنية فالموبايل يتحرك مع اليدين
    const wp = Number.isFinite(opts?.walkPhase) ? opts.walkPhase : 0;
    if (phone.position?.set) phone.position.set(
      PHONE.center[0] + (wp ? 0.41 * b.hips.position.x - 0.030 * Math.sin(wp) : 0), // موبايل يتبع اليدين ماشيًا لا ينزلق في الأصابع (07:42)
      PHONE.center[1] + (b.hips.position.y - 0.94) - 0.0015 * glance + 0.007 * bd, // موبايل لا ينزلق 10مم عبر قبضة ثابتة (11:42)
      PHONE.center[2] - 0.053 * bd);
    if (phone.rotation?.set) phone.rotation.set(PHONE.tilt - 0.015 * glance,
      wp ? -0.08 * Math.sin(wp) : 0, wp ? 0.02 * Math.cos(wp) : 0);
  }
  if (phoneSnap) { blendPose(b, phoneSnap, sstep(0, 1, amountOf(opts)), false);
    if (phone) phone.visible = amountOf(opts) > 0.02; }
  return b;
}

/* دراعات متقاطعة على الصدر: وقفة بواب/أستاذ بيتفرج ويراقب.
   الساعدان أفقيان متقاطعان أمام الصدر، واليمين فوق الشمال. */
export function poseArmsCrossed(person, t = 0, opts = {}) {
  const b = opts?.seated ? poseSit(person, safeT(t), opts) : poseIdle(person, safeT(t), opts);
  const armsSnap = amountOf(opts) < 1 ? snapPose(b) : null;
  t = safeT(t);
  b.forearmL.rotation.y = 0; b.forearmR.rotation.y = 0;
  b.handL.rotation.x = 0; b.handR.rotation.x = 0;
  const topR = hash01(personSeed(person, opts) * 37.9) < 0.5; // ذراع علوية بالبذرة لا يمين فوق شمال للكل (13:12)
  const asym = (hash01(personSeed(person, opts) * 39.7) - 0.5) * 0.12;
  b.upperArmL.rotation.x = -0.15 - (topR ? 0 : 0.06) + asym * 0.5; // ساعدان على الصدر لا عائمان أمامه (08:12 FK)
  b.upperArmR.rotation.x = -0.15 - (topR ? 0.06 : 0) - asym * 0.5;
  b.upperArmL.rotation.z = 0.20;
  b.upperArmR.rotation.z = -0.20;
  b.forearmL.rotation.x = -1.70 - (topR ? 0 : 0.13) + asym;
  b.forearmR.rotation.x = -1.70 - (topR ? 0.13 : 0) - asym;
  b.forearmL.rotation.z = 1.20;
  b.forearmR.rotation.z = -1.20;
  b.handL.rotation.z = 0.20;
  b.handR.rotation.z = -0.20;
  b.chest.rotation.x = 0.02 + 0.014 * Math.sin(t * (1.1 + hash01(personSeed(person, opts) * 3.7) * 0.4) + personSeed(person, opts) * 2.3); // تنفس لا صدر ميت
  const drum = sstep(0.3, 0.7, Math.sin(t * 0.29 + personSeed(person, opts) * 6.7))
    * Math.max(0, Math.sin(t * 4.6 + personSeed(person, opts))) ** 6; // نقر أصابع على العضد بنوبات
  curlHand(b, topR ? 'R' : 'L', RELAXED.map(c => c.map(v => v + 0.10)), [0.20, 0.24, 0.12], null, 0.6);
  curlHand(b, topR ? 'L' : 'R', RELAXED.map(c => c.map(v => v + 0.04)), [0.16, 0.20, 0.10], null, 0.6);
  if (b.index1R && topR) b.index1R.rotation.z -= drum * 0.18;
  if (b.index1L && !topR) b.index1L.rotation.z += drum * 0.18;
  const gaze = gazeAt(t, personSeed(person, opts));
  b.head.rotation.y = gaze.yaw * 0.95; // نظرات أوسع: مراقبة سكادية
  b.head.rotation.x = 0.02 + gaze.pitch * 0.5 + gaze.blink * 0.018;
  b.hips.rotation.z = 0.035 + 0.010 * Math.sin(t * 0.4 + personSeed(person, opts) * 5.3); // نقل وزن ببذرة لا تأرجح جماعي
  if (armsSnap) blendPose(b, armsSnap, sstep(0, 1, amountOf(opts)), false);
  return b;
}

/* استقرار باب السائق (13:12): تبديل جسمي الركوب/النزول كان
   لحظيًا — واقف كامل فجأة عند الباب وقاعد ماسك الطارة فجأة.
   amount=0 انحناءة عتبة (حوض نازل، صدر وطي، ركبة مثنية،
   إيد ناحية الباب) وamount=1 وقفة idle نفسها حرفيًا. */
export function poseDoorSettle(person, t = 0, opts = {}) {
  const amt = amountOf(opts);
  const b = poseIdle(person, safeT(t), opts);
  if (amt >= 1) return b;
  const side = opts?.side === -1 ? -1 : 1;
  const k = 1 - amt * amt * (3 - 2 * amt);
  const legK = k ** 0.56;
  b.hips.position.y -= 0.12 * k;
  b.chest.rotation.x += 0.20 * k;
  b.spine.rotation.x += 0.12 * k;
  b.hips.rotation.x += 0.08 * k;
  if (b.neck) b.neck.rotation.x -= 0.10 * k;
  b.head.rotation.x -= 0.08 * k;
  b.head.rotation.y += side * 0.30 * k; // يبص ناحية الباب وهو طالع
  b.thighL.rotation.x -= 0.45 * legK; b.shinL.rotation.x += 0.55 * legK;
  b.thighR.rotation.x += 0.18 * legK; b.shinR.rotation.x += 0.22 * legK;
  b[`upperArm${side > 0 ? 'R' : 'L'}`].rotation.x += 0.35 * k; // إيد تدفع إطار الباب
  b[`forearm${side > 0 ? 'R' : 'L'}`].rotation.x -= 0.30 * k;
  return b;
}
/* نسخة جمعية فوق poseHeroDrive: استقرار قعود بعد الركوب بلا
   لمس الذراعين فقبضة الطارة لا تنكسر. amount=1 بلا أثر. */
export function applyDoorSettle(person, amount = 1, side = 1) {
  const b = person?.userData?.bones; if (!b) return b;
  const amt = Number.isFinite(amount) ? Math.max(0, Math.min(1, amount)) : 1;
  if (amt >= 1) return b;
  const k = 1 - amt * amt * (3 - 2 * amt);
  b.chest.rotation.x += 0.10 * k;
  b.spine.rotation.x += 0.06 * k;
  b.head.rotation.y += (side === -1 ? -1 : 1) * 0.22 * k;
  b.head.rotation.x -= 0.05 * k;
  if (b.hips?.position) b.hips.position.y -= 0.015 * Math.sin(k * Math.PI); // هبوط وسادة
  return b;
}

const materialCache = new WeakMap();
const atlasState = new WeakMap(); // THREE -> {mat, placeholder, url, state}

/* أطلس الشخصيات مؤجل عن الإقلاع (رفاعي seq501): makePerson يركّب
   placeholder أبيض فقط، والتحميل يبدأ صراحة بعد أول فريم عبر
   schedulePersonAtlas في index، أو بمؤقّت احتياطي 6ث لو نُسيت
   الجدولة. حارس حالة: تحميل واحد فقط، وفشل = ألوان رؤوس بلا
   إعادة محاولة. الـplaceholder يبقي USE_MAP في الشيدر من أول
   فريم فلا إعادة تجميع عند وصول الأطلس. */
export function loadPersonAtlas(THREE) {
  const st = atlasState.get(THREE);
  if (!st || st.state !== 'pending'
      || typeof document === 'undefined' || !THREE.TextureLoader)
    return false;
  st.state = 'loading';
  try {
    new THREE.TextureLoader().load(st.url, tex => {
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      if (THREE.ClampToEdgeWrapping)
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.flipY = true;
      tex.anisotropy = 2; // موبايل ضعيف: شخصيات عمودية لا تحتاج أكثر
      const old = st.mat.map;
      st.mat.map = tex;
      st.state = 'loaded';
      if (!st.placeholder) st.mat.needsUpdate = true;
      if (old && old !== tex && old.dispose) old.dispose();
    }, undefined, () => {
      st.state = 'failed';
      if (typeof console !== 'undefined')
        console.warn('person atlas failed, vertex colors only');
    });
  } catch {
    st.state = 'failed';
    if (typeof console !== 'undefined')
      console.warn('person atlas failed, vertex colors only');
    return false;
  }
  return true;
}
export function schedulePersonAtlas(THREE, delayMs = 1200) {
  if (typeof setTimeout === 'undefined') return;
  const d = Number.isFinite(delayMs) ? Math.max(0, delayMs) : 1200;
  setTimeout(() => {
    if (typeof requestIdleCallback === 'function')
      requestIdleCallback(() => loadPersonAtlas(THREE), { timeout: 1000 });
    else loadPersonAtlas(THREE);
  }, d);
}

export function makePerson(THREE, opts = {}) {
  const height = Number.isFinite(opts.height)
    ? Math.max(1.2, Math.min(2.0, opts.height)) : PERSON_HEIGHT;
  const build = clampBuild(opts.build);
  const data = buildPersonGeometry(opts);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(data.positions, 3);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(data.skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(data.skinWeights, 4));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.25);

  let mat = materialCache.get(THREE);
  if (!mat) {
    /* أطلس AI WebP (seq466) يُحمَّل مرة واحدة للخامة المشتركة:
       placeholder أبيض 1×1 من أول فريم فلا شخصيات سوداء أثناء
       التحميل ولا إعادة تجميع شيدر عند وصوله، وفشل التحميل
       يبقي ألوان الرؤوس كما هي. الإسناد في onLoad فقط. */
    let placeholder = null;
    if (THREE.DataTexture) {
      placeholder = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      if (THREE.SRGBColorSpace) placeholder.colorSpace = THREE.SRGBColorSpace;
      placeholder.needsUpdate = true;
    }
    mat = new THREE.MeshStandardMaterial({ vertexColors: true,
      ...(placeholder ? { map: placeholder } : {}),
      roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
    materialCache.set(THREE, mat);
    atlasState.set(THREE, { mat, placeholder,
      url: typeof opts.textureUrl === 'string'
        ? opts.textureUrl : PERSON_ATLAS.path,
      state: opts.texture === false ? 'disabled' : 'pending' });
    if (opts.texture !== false && typeof document !== 'undefined'
        && typeof setTimeout !== 'undefined') {
      const t = setTimeout(() => loadPersonAtlas(THREE), 6000);
      if (t && t.unref) t.unref();
    }
  }

  const bones = {};
  const boneList = [];
  for (const [name, parent, p] of BONES) {
    const bone = new THREE.Bone();
    bone.name = name;
    const pp = parent ? BONES[BONE_INDEX[parent]][2] : [0, 0, 0];
    /* x محلي من هدفي البنية العالميين حتى تطابق العظام مراكز
       الهندسة المتباعدة قبل bind (أصابع تتبع إزاحة اليد فقط) */
    const wx = buildJointX(name, build);
    const px = parent ? buildJointX(parent, build) : 0;
    bone.position.set(wx - px, p[1] - pp[1], p[2] - pp[2]);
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
  if (opts.phone !== false) { // موبايل مخفي حتى posePhone، هندسة مشتركة
    const phone = makePhoneProp(THREE);
    phone.visible = false;
    group.add(phone);
    group.userData.phone = phone;
  }
  if (opts.jerrycan) { // جركن مخفي حتى وضعية حمل bag
    const jerrycan = makeJerrycanProp(THREE);
    jerrycan.visible = false;
    group.add(jerrycan);
    group.userData.jerrycan = jerrycan;
  }
  if (opts.wrench) { // مفتاح تصليح مخفي حتى fixing، ابن اليد نفسها (r245)
    const wrench = makeWrenchProp(THREE);
    wrench.visible = false;
    wrench.position.set(...WRENCH_GRIP);
    bones.handR.add(wrench);
    group.userData.wrench = wrench;
  }
  const sy = height / PERSON_HEIGHT;
  group.scale.set(sy, sy, sy); // البنية مخبوزة في الهندسة، لا قصّ
  group.userData.build = build;
  group.userData.gait = normalizeGait(opts.gait); // شخصية مشية محفوظة مرة
  group.userData.seed = Number.isFinite(opts.seed) ? opts.seed
    : ((opts.shirt ?? 0) ^ (opts.pants ?? 0) ^ (opts.skin ?? 0)
      ^ (opts.hijab ?? 0) ^ (opts.robe ?? 0) ^ (opts.beard ?? 0)
      ^ Math.round(height * 100) * 7919) % 997 / 97; // بذرة مظهر: حشد لا يتزامن
  group.userData.bones = bones;
  group.userData.baseHipsY = BONES[0][2][1];
  group.userData.heightScale = sy;
  group.userData.mesh = mesh;
  group.userData.triangles = data.triangles;
  /* توافق مع كود المشاة/الراكب القديم في index */
  group.userData.limbs = {
    armL: bones.upperArmL, armR: bones.upperArmR,
    legL: bones.thighL, legR: bones.thighR,
  };
  poseIdle(group, 0);
  // r131 far LOD swap (opt-in opts.farLod, walkers): far geometry
  // is built NOW (boot, chunked by host) not lazily on first
  // crossing — a 13 ms build mid-frame would hitch. Same bones/
  // material/poses, only the tube resolution drops (low 3782 ->
  // far 2970 tris). Hysteresis 20/15 m (r205); 1 draw either way.
  let farOn = false, farGeo = null, farData = null, farPosAttr = null;
  if (opts.farLod && opts.detail === 'low') {
    const fd = buildPersonGeometry({ ...opts, detail: 'far' });
    farData = fd;
    farGeo = new THREE.BufferGeometry();
    farPosAttr = new THREE.BufferAttribute(fd.positions, 3);
    farGeo.setAttribute('position', farPosAttr);
    farGeo.setAttribute('normal', new THREE.BufferAttribute(fd.normals, 3));
    farGeo.setAttribute('color', new THREE.BufferAttribute(fd.colors, 3));
    farGeo.setAttribute('uv', new THREE.BufferAttribute(fd.uvs, 2));
    farGeo.setAttribute('skinIndex', new THREE.BufferAttribute(fd.skinIndices, 4));
    farGeo.setAttribute('skinWeight', new THREE.BufferAttribute(fd.skinWeights, 4));
    farGeo.setIndex(new THREE.BufferAttribute(fd.indices, 1));
    farGeo.boundingSphere = geo.boundingSphere;
    group.userData.farTriangles = fd.triangles;
  }
  group.userData.setDetailDistance = dist => {
    if (!farGeo || !Number.isFinite(dist)) return farOn;
    const want = farOn ? dist > 15 : dist > 20; // r205 LOW_LOD.personFarOn/OffM (was 26/20)
    if (want !== farOn) {
      farOn = want;
      mesh.geometry = want ? farGeo : geo;
      group.userData.triangles = want
        ? group.userData.farTriangles : data.triangles;
    }
    return farOn;
  };
  Object.defineProperty(group.userData, 'farDetailOn',
    { get: () => farOn });
  /* ربط/فك تدريجي في نفس الشبكة: الافتراضي مربوط كامل (1) فكل
     مستدعٍ قديم كما هو، والضبط يغطي هندسة far كمان فتبديل LOD
     أثناء الانتقال لا يرجّع حزامًا كاملًا فجأة. قيمة فاسدة لا
     تحرك الحزام. صفر مثلثات/رسم: مواضع قطاعات موجودة بس. */
  let seatbeltProgress = 1;
  group.userData.setSeatbeltProgress = p => {
    if (!Number.isFinite(p)) return seatbeltProgress;
    const next = clamp01(p);
    if (next === seatbeltProgress) return seatbeltProgress;
    seatbeltProgress = next;
    applySeatbeltProgress(data.positions, data.seatbelt, next);
    posAttr.needsUpdate = true;
    if (farData) {
      applySeatbeltProgress(farData.positions, farData.seatbelt, next);
      farPosAttr.needsUpdate = true;
    }
    return seatbeltProgress;
  };
  Object.defineProperty(group.userData, 'seatbeltProgress', {
    get: () => seatbeltProgress,
    set: v => group.userData.setSeatbeltProgress(v), enumerable: true });
  return group;
}
