/* اختبارات مظاهر الركاب الستة: ترتيب الأسماء مطابق لجدول
   PASSENGERS في index.html، وكل مظهر جسم واحد سليم ومميز. */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { buildPersonGeometry, BONES } from '../src/characters/person.mjs';
import { PASSENGER_LOOKS, passengerLook, passengerEntry }
  from '../src/characters/passenger-looks.mjs';

/* الأسماء من index نفسه: انحراف ترتيب بين الجدولين يوقع الاختبار */
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const table = index.match(/const PASSENGERS = \[([\s\S]*?)\n\];/);
assert.ok(table, 'جدول PASSENGERS غير موجود في index');
const names = [...table[1].matchAll(/name: '([^']+)'/g)].map(m => m[1]);
assert.deepStrictEqual(PASSENGER_LOOKS.map(l => l.name), names,
  'ترتيب مظاهر الركاب لا يطابق جدول PASSENGERS');
const ids = [...table[1].matchAll(/id: '([^']+)'/g)].map(m => m[1]);
assert.deepStrictEqual(PASSENGER_LOOKS.map(l => l.id), ids,
  'معرفات مظاهر الركاب لا تطابق جدول PASSENGERS');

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

const signatures = new Set();
let poolTris = 0;
PASSENGER_LOOKS.forEach((look, idx) => {
  const g = buildPersonGeometry(passengerLook(idx));
  checkGeometry(g, look.name);
  assert.ok(g.triangles <= 6750, `${look.name}: ${g.triangles} مثلثًا فوق السقف`);
  const low = buildPersonGeometry(passengerLook(idx, { detail: 'low' }));
  checkGeometry(low, `${look.name}/low`);
  assert.ok(low.triangles < g.triangles, `${look.name}: low لا يقلل المثلثات`);
  assert.ok(low.triangles <= 4250, `${look.name}/low: ${low.triangles} مثلثًا`);
  poolTris += g.triangles + low.triangles;
  const sig = [0, 1, 2].map(c => {
    let s = 0; for (let i = c; i < g.colors.length; i += 3) s += g.colors[i];
    return (s / g.vertices).toFixed(4);
  }).join(',');
  assert.ok(!signatures.has(sig), `${look.name}: بصمة لونية مكررة`);
  signatures.add(sig);
  /* طول آمن للكنبة: التاج قاعدًا تحت سقف 1.404م عند BACK_SEAT.y=0.18 */
  assert.ok(look.opts.height <= 1.74, `${look.name}: طول ${look.opts.height} يخبط السقف`);
  assert.ok(!look.opts.backpack, `${look.name}: شنطة تخبط مسند الظهر قاعدًا`);
  console.log(idx, look.name, g.triangles, 'tris, low', low.triangles);
});
console.log('passenger pool tris (6 waiting + 6 seated, 1+1 visible)', poolTris);

/* النساء والحاجة بحجاب فعلًا لا نفس الرجل، والكابتن بشورت */
for (const idx of [1, 3, 5])
  assert.ok(Number.isFinite(PASSENGER_LOOKS[idx].opts.hijab),
    `${PASSENGER_LOOKS[idx].name}: بلا حجاب`);
assert.ok(PASSENGER_LOOKS[2].opts.shorts, 'كابتن سامح بلا شورت');
assert.ok(Number.isFinite(PASSENGER_LOOKS[0].opts.beard), 'الحاج محمود بلا لحية');

/* idx فاسد يرجع null لا يوقع، وextra فاسد يُتجاهل */
for (const bad of [-1, 6, 99, NaN, 1.5, '2', null, undefined])
  assert.strictEqual(passengerLook(bad), null, `idx فاسد ${bad}`);
assert.ok(passengerLook(0, 'junk').height > 0, 'extra فاسد');
assert.ok(!('0' in passengerLook(0, ['low'])), 'extra مصفوفة لا تلوث الخيارات');
assert.strictEqual(passengerEntry(99), null);
assert.strictEqual(passengerEntry('2'), null, 'idx نصي لا يُكرَه');
/* الحاج وأم كريم نفس شخصيتي الطاقم: castId لقمع التوأم أثناء المشوار */
assert.strictEqual(PASSENGER_LOOKS[0].castId, 'hagg_mahmoud');
assert.strictEqual(PASSENGER_LOOKS[3].castId, 'umm_karim');
for (const i of [1, 2, 4, 5])
  assert.strictEqual(PASSENGER_LOOKS[i].castId, null);
assert.strictEqual(passengerLook(0, { detail: 'low' }).detail, 'low');
/* ذيل الجلابية مربوط بالفخذ/الساق لا الحوض حتى لا يغوص عبر
   المقعد قاعدًا (تجميع حجر seq627) */
{
  const g = buildPersonGeometry(passengerLook(0));
  const thighIdx = new Set([11, 12, 14, 15, 47, 48, 49]); // thigh+shin+skirt قماش (10:42)
  let checked = 0;
  for (let i = 0; i < g.vertices; i++) {
    const y = g.positions[i * 3 + 1], z = g.positions[i * 3 + 2];
    if (y > 0.09 && y < 0.14 && z < -0.10) { // ذيل خلفي أنحف جرسًا (11:27)
      let tw = 0;
      for (let k = 0; k < 4; k++)
        if (thighIdx.has(g.skinIndices[i * 4 + k])) tw += g.skinWeights[i * 4 + k];
      assert.ok(tw >= 0.90, `ذيل خلفي وزن فخذ+ساق+تنورة ${tw.toFixed(2)} يغوص قاعدًا`);
      checked++;
    }
  }
  assert.ok(checked > 0, 'رؤوس ذيل خلفي موجودة');
}
console.log('passenger-looks PASS');

/* جولة 13:12: مشية لكل راكب وترتيب سرعة */
{
  const speeds = PASSENGER_LOOKS.map(p => p.opts.gait?.speed);
  assert.ok(speeds.every(s => Number.isFinite(s)), 'مشية معلنة للركاب الستة');
  assert.ok(speeds[5] < speeds[0] && speeds[2] > speeds[4],
    'تيتة أبطأ من الحاج وسامح أسرع من عمر');
  const gaits = PASSENGER_LOOKS.map(p => JSON.stringify(p.opts.gait));
  assert.equal(new Set(gaits).size, 6, 'ست مشيات متميزة لا توائم');
}
console.log('round1312 looks PASS');
