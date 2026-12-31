/* اختبارات طاقم العمارة: 11 مظهرًا معروفًا على جسم واحد. */
import assert from 'node:assert';
import { buildPersonGeometry, BONES } from '../src/characters/person.mjs';
import { CAST, CAST_IDS, castOpts, makeCastMember } from '../src/characters/cast.mjs';

const EXPECTED = ['mother', 'father', 'sister', 'brother', 'bawab',
  'hagg_mahmoud', 'umm_karim', 'ostaz_samy', 'doaa_nurse',
  'karim_student', 'abu_fady'];
assert.deepStrictEqual([...CAST_IDS].sort(), [...EXPECTED].sort(), 'ids الطاقم');

function checkGeometry(g, label) {
  for (const arr of [g.positions, g.normals, g.colors, g.skinWeights])
    for (const v of arr) assert.ok(Number.isFinite(v), `${label}: قيمة غير منتهية`);
  for (let i = 0; i < g.vertices; i++) {
    const w = g.skinWeights.slice(i * 4, i * 4 + 4);
    assert.ok(Math.abs(w[0] + w[1] + w[2] + w[3] - 1) < 1e-5, `${label}: أوزان ${i}`);
    for (const b of g.skinIndices.slice(i * 4, i * 4 + 4))
      assert.ok(b < BONES.length, `${label}: عظمة خارج النطاق`);
  }
  for (const ix of g.indices) assert.ok(ix < g.vertices, `${label}: فهرس خارج النطاق`);
}

let totalTris = 0;
const signatures = new Set();
for (const id of CAST_IDS) {
  const g = buildPersonGeometry(castOpts(id));
  checkGeometry(g, id);
  assert.ok(g.triangles <= 6750, // +حلقتا انسدال جلابية للجلوس
     `${id}: ${g.triangles} مثلثًا فوق السقف`);
  totalTris += g.triangles;
  const low = buildPersonGeometry(castOpts(id, { detail: 'low' }));
  checkGeometry(low, `${id}/low`);
  assert.ok(low.triangles < g.triangles, `${id}: low لا يقلل المثلثات`);
  assert.ok(low.triangles <= 4250, `${id}/low: ${low.triangles} مثلثًا`);
  // بصمة لونية: متوسط الألوان يفرّق كل شخصية عن غيرها
  const sig = [0, 1, 2].map(c => {
    let s = 0; for (let i = c; i < g.colors.length; i += 3) s += g.colors[i];
    return (s / g.vertices).toFixed(4);
  }).join(',');
  assert.ok(!signatures.has(sig), `${id}: بصمة مكررة`);
  signatures.add(sig);
  console.log(id, CAST[id].name, g.triangles, 'tris, low', low.triangles);
}
assert.ok(totalTris <= 70000, `مجموع الطاقم ${totalTris} مثلثًا`);
console.log('cast total tris', totalTris);

/* كل إضافة وحدها ومجمعة: سليمة وتضيف هندسة فعلًا */
const base = buildPersonGeometry({}).triangles;
for (const [k, v] of [['robe', 0x9a8f7a], ['beard', 0xededed],
  ['moustache', 0x4a403a], ['cap', 0xfafaf7], ['glasses', 0x2b2b2b],
  ['backpack', 0x6b7c3f], ['apron', 0x6b4a2f]]) {
  const g = buildPersonGeometry({ [k]: v });
  checkGeometry(g, k);
  // المريلة تخفي أزرار القميص (seq487)، والجلابية تخفي جذعًا/رجلين
  // بقطاعات أقل (06:27) فصافيهما أقل من الأساس قصدًا
  assert.ok(k === 'apron' ? g.triangles > base - 20
    : k === 'robe' ? g.triangles > base - 400 && g.triangles < base + 400 // أساس أرخص قطاعات فالجلابية تضيف صافيًا (10:27)
    
    : g.triangles > base, `${k} لا يضيف هندسة`);
}
checkGeometry(buildPersonGeometry({ robe: 0xf2efe6, cap: 0xfafaf7,
  beard: 0xededed, glasses: 0x2b2b2b, backpack: 0x111111, apron: 0x6b4a2f,
  moustache: 0x222222, shorts: true }), 'all-extras');

/* مواضع الإضافات: طاقية فوق خط الشعر، نضارة أمام العين، ذيل جلابية عند الكاحل */
function bbox(g) {
  const b = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
  for (let i = 0; i < g.positions.length; i += 3)
    for (let c = 0; c < 3; c++) {
      b.min[c] = Math.min(b.min[c], g.positions[i + c]);
      b.max[c] = Math.max(b.max[c], g.positions[i + c]);
    }
  return b;
}
assert.ok(bbox(buildPersonGeometry({ cap: 0xfafaf7 })).max[1] > 1.73, 'طاقية فوق الرأس');
assert.ok(bbox(buildPersonGeometry({ robe: 0x9a8f7a })).max[0] > 0.20, 'جلابية واسعة عند الذيل');
assert.ok(bbox(buildPersonGeometry({ backpack: 0x6b7c3f })).min[2] < -0.24, 'شنطة خلف الجذع');

/* خيارات فاسدة لا توقع ولا تسمم الشبكة */
for (const bad of [null, undefined, 42, 'x', { shirt: '#fff', height: NaN },
  { robe: 'red', beard: NaN, cap: Infinity, glasses: null },
  { shirt: -1, pants: 0x1000000, skin: 1.5 }]) {
  checkGeometry(buildPersonGeometry(bad), `corrupt ${JSON.stringify(bad)}`);
}
/* جلد الأخت المقصود حاضر فعلًا (كان داخل تعليق فأخذت لون أم كريم) */
assert.strictEqual(castOpts('sister').skin, 0xb87a52, 'skin الأخت');
assert.notStrictEqual(castOpts('sister').skin, castOpts('umm_karim').skin);
assert.ok(!('0' in castOpts('sister', ['low'])), 'extra مصفوفة لا تلوث الخيارات');
/* r162: قيم كانت بعد // في نفس السطر فابتلعها التعليق ولم تُطبق */
assert.deepStrictEqual(
  [castOpts('umm_karim').shirt, castOpts('umm_karim').pants, castOpts('umm_karim').shoe],
  [0x5d3a68, 0x2e2a33, 0x1f1b1e], 'ملابس أم كريم المقصودة حاضرة');
assert.deepStrictEqual([castOpts('ostaz_samy').height, castOpts('ostaz_samy').build],
  [1.63, 1.00], 'طول وبنية الأستاذ سامي المقصودان حاضران (بنية متوسطة 11:42)');
assert.deepStrictEqual(
  [castOpts('abu_fady').noseW, castOpts('abu_fady').browT, castOpts('abu_fady').eyeGap,
   castOpts('abu_fady').height, castOpts('abu_fady').build],
  [1.12, 1.15, 0.94, 1.78, 1.30], 'وش وطول وبنية أبو فادي المقصودة حاضرة');
assert.strictEqual(castOpts('nobody'), null);
assert.strictEqual(castOpts('constructor'), null);
assert.strictEqual(makeCastMember({}, 'nobody'), null);

console.log('cast.test.mjs PASS');

/* حارس تعليق مبتلع عام (10:42): كل مفتاح أساسي حاضر وعددي */
for (const id of CAST_IDS)
  for (const k of ['height', 'build', 'skin', 'shirt', 'pants', 'shoe',
    'faceW', 'jawW', 'noseW', 'browT', 'eyeGap'])
    assert.ok(Number.isFinite(CAST[id].opts[k]), `${id}: مفتاح ميت/مفقود ${k}`);
console.log('cast dead-key guard PASS');
