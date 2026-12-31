// حزام راكب الكنبة بجهة القعدة: القاعد يمين لابس حزام كتفه
// الخارجي، وجسم الانتظار/المشي بلا حزام، وفك الحزام عند باب
// النزول بتبديل الجسم لا بمشي الحزام على الرصيف.
// Run: node tests/passenger-seatbelt.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BACK_SEAT, seatbeltSideForSeatX }
  from '../src/characters/passenger-ride.mjs';
import { PASSENGER_LOOKS, passengerLook }
  from '../src/characters/passenger-looks.mjs';
import { buildPersonGeometry } from '../src/characters/person.mjs';

/* جهة الكتف من موضع القعدة: الكنبة يمين -1 محليًا (اللفة π
 * تعكس x)، والسواق شمال +1 زي حزام r163، والفاسد بلا حزام. */
assert.equal(seatbeltSideForSeatX(BACK_SEAT.x), -1, 'كنبة يمين: كتف خارجي يمين');
assert.equal(seatbeltSideForSeatX(-0.38), 1, 'سواق شمال: نفس جهة r163');
assert.equal(seatbeltSideForSeatX(0), 0);
assert.equal(seatbeltSideForSeatX(NaN), 0);
assert.equal(seatbeltSideForSeatX('right'), 0);

/* كل مظهر: القاعد low +84 مثلثًا بالضبط (7 صناديق في نفس
 * الشبكة، صفر رسم جديد) وتحت سقف low المعلن 4250. */
let poolDelta = 0;
for (let i = 0; i < PASSENGER_LOOKS.length; i++) {
  const plain = buildPersonGeometry(passengerLook(i, { detail: 'low' }));
  const belted = buildPersonGeometry(passengerLook(i,
    { detail: 'low', seatbelt: seatbeltSideForSeatX(BACK_SEAT.x) }));
  assert.equal(belted.triangles - plain.triangles, 84,
    `${PASSENGER_LOOKS[i].name}: حزام 7 صناديق في نفس الشبكة`);
  assert.ok(belted.triangles <= 4250,
    `${PASSENGER_LOOKS[i].name}/low محزّم ${belted.triangles} فوق سقف 4250`);
  poolDelta += belted.triangles - plain.triangles;
}
assert.equal(poolDelta, 504, 'تجميعة القاعدين الستة +504، والظاهر واحد +84');

/* الجهة مرئية في الهندسة لا رقم بس: أعلى رأس يختلف بين
 * حزام -1 و+1 هو طرف الكتف، وإشارته تتبع الجهة المطلوبة. */
{
  const left = buildPersonGeometry({ detail: 'low', seatbelt: -1 });
  const right = buildPersonGeometry({ detail: 'low', seatbelt: 1 });
  assert.equal(left.vertices, right.vertices);
  let top = null;
  for (let v = 0; v < left.vertices; v++) {
    const lx = left.positions[v * 3], rx = right.positions[v * 3];
    if (Math.abs(lx - rx) < 1e-6) continue;
    const y = left.positions[v * 3 + 1];
    if (!top || y > top.y) top = { y, lx, rx };
  }
  assert.ok(top && top.y > 1.35, 'طرف كتف الحزام موجود أعلى الصدر');
  assert.ok(top.lx < 0 && top.rx > 0,
    `كتف -1 شمال محليًا و+1 يمين (${top.lx.toFixed(3)}/${top.rx.toFixed(3)})`);
}

/* توصيل المضيف: الكنبة محزّمة، الانتظار لا، والتبديل عند
 * باب النزول وإبقاء جسم المشي في المشهد لكشف جاي. */
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(idx.includes('seatbelt: seatbeltSideForSeatX(BACK_SEAT.x)'),
  'جسم الكنبة يبنى بحزام جهة قعدته');
assert.ok(idx.includes('const m = makePerson(THREE, passengerLook(i));'),
  'جسم الانتظار/المشي يبنى بلا حزام');
assert.ok(idx.includes('passengerMesh.position.copy(belted.position)')
  && idx.includes('rideAnim.mesh = passengerMesh'),
  'فك الحزام عند الباب: المشي يكمل بجسم بلا حزام من نفس الموضع');
assert.ok(idx.includes('belted.position.set(BACK_SEAT.x, BACK_SEAT.y, BACK_SEAT.z)'),
  'جسم الكنبة المحزّم يرجع قعدته مخفيًا بعد النزول');
assert.ok(idx.includes('rideAnim.mesh === waitingPool[i]'),
  'كشف نفس الراكب أثناء مشي نزوله ينهي النزول لا يسرق الجسم');
assert.ok(idx.includes('passengerMesh.visible = true; // نفس الراكب راكب تاني'),
  'ركوب نفس الراكب بعد مشي نزوله لا يمشي مخفيًا');

console.log('passenger-seatbelt: OK (+84 visible tris, +0 draws)');
