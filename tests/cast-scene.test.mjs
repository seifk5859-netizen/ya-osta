/* اختبارات توصيل طاقم العمارة بالمشهد: مواضع من الجداول الحقيقية. */
import assert from 'node:assert';
import { CAST_IDS } from '../src/characters/cast.mjs';
import { pickHomeBuilding, castPlacement }
  from '../src/characters/cast-scene.mjs';

/* خطة مدينة مصغّرة: عمارة قريبة قصيرة تُتخطى، وعمارة البطل 5 أدوار
 * واجهتها شمالية (مدخل عند z=10.7) وبلكونات لكل دور. */
const plan = {
  buildings: [
    { x: 0, z: 20, w: 16, d: 16, h: 6.2, floors: 2 },
    { x: 19, z: 19, w: 19.8, d: 16.6, h: 15.5, floors: 5 },
  ],
  entrances: [
    { building: 0, face: 'W', x: -8, z: 20 },
    { building: 1, face: 'N', x: 12.8, z: 10.7 },
  ],
  balconies: [1, 2, 3, 4, 5].map(f => ({
    building: 1, face: 'N', floor: f, y: f * 3.1, x: 11.6, z: 10.7 })),
};
const home = pickHomeBuilding(plan, { x: -3.5, z: 26 });
assert.ok(home, 'عمارة البطل موجودة');
assert.equal(home.building.floors, 5, 'تخطّي العمارة القصيرة القريبة');
assert.equal(home.balconies.length, 5, 'بلكونات عمارة البطل فقط');
assert.equal(pickHomeBuilding(null), null, 'خطة فاسدة = null');
assert.equal(pickHomeBuilding({ buildings: [], entrances: [] }), null,
  'بلا مداخل = null');

/* البواب والحاج قعدة المدخل صباحًا: ظاهرين، شاي قاعدين، بلا تداخل */
const bawab8 = castPlacement('bawab', 8, home);
const hagg9 = castPlacement('hagg_mahmoud', 9, home);
for (const p of [bawab8, hagg9]) {
  assert.ok(p.visible && p.place === 'entrance', 'قعدة مدخل ظاهرة');
  assert.equal(p.pose, 'teaSeated', 'شاي وهو قاعد');
  assert.ok(p.z < 10.7 && p.z > 8, `قدام الواجهة على الرصيف z=${p.z}`);
}
assert.ok(Math.abs(bawab8.x - hagg9.x) > 2, 'خانتان منفصلتان لا تداخل');

/* أم كريم شاي البلكونة عصرًا في دورها الثاني فعلًا */
const umm16 = castPlacement('umm_karim', 16, home);
assert.ok(umm16.visible && umm16.place === 'balcony', 'أم كريم في البلكونة');
assert.ok(Math.abs(umm16.y - 6.2) < 0.01, `دور ثانٍ y=${umm16.y}`);
assert.equal(umm16.pose, 'tea', 'شاي ومراقبة شارع');

/* الأم بلكونة العصاري، كريم سطح الليل، الأخ كورة الشارع */
assert.ok(castPlacement('mother', 16, home).visible, 'الأم بلكونة 16');
const karim21 = castPlacement('karim_student', 21, home);
assert.ok(karim21.visible && karim21.place === 'rooftop', 'كريم على السطح');
assert.ok(Math.abs(karim21.y - 15.5) < 0.01, 'ارتفاع سطح العمارة');
const bro15 = castPlacement('brother', 15.5, home);
assert.ok(bro15.visible && bro15.pose === 'walk', 'الأخ في الشارع ماشيًا');

/* داخل الشقة/الشغل/النوم = مخفي، والمجهول والفاسد لا يوقع المشهد */
assert.equal(castPlacement('father', 10, home).visible, false, 'الأب في الشغل');
assert.equal(castPlacement('doaa_nurse', 10, home).visible, false, 'دعاء نائمة');
assert.equal(castPlacement('mother', 13, home).visible, false, 'الأم في المطبخ');
assert.equal(castPlacement('constructor', 9, home).visible, false, 'id مجهول');
assert.equal(castPlacement('bawab', NaN, home).visible, false, 'ساعة فاسدة');
assert.equal(castPlacement('bawab', 8, null).visible, false, 'بلا عمارة');

/* مسح يوم كامل للطاقم كله: قيم منتهية، وظهور في أماكن المشهد فقط،
 * ولا اثنين في نفس النقطة على الأرض في نفس الساعة */
const VISIBLE_PLACES = new Set(
  ['entrance', 'elevator', 'stairs', 'street', 'balcony', 'rooftop']);
let maxVisible = 0;
for (let h = 0; h < 24; h += 0.25) {
  const ground = [];
  let vis = 0;
  for (const id of CAST_IDS) {
    const p = castPlacement(id, h, home);
    for (const v of [p.x, p.y, p.z, p.facing])
      assert.ok(Number.isFinite(v), `${id}@${h}: قيمة غير منتهية`);
    if (!p.visible) continue;
    vis++;
    assert.ok(VISIBLE_PLACES.has(p.place), `${id}@${h}: مكان ${p.place}`);
    if (p.y === 0) ground.push([id, p.x, p.z]);
  }
  maxVisible = Math.max(maxVisible, vis);
  for (let i = 0; i < ground.length; i++)
    for (let j = i + 1; j < ground.length; j++) {
      const d = Math.hypot(ground[i][1] - ground[j][1],
        ground[i][2] - ground[j][2]);
      assert.ok(d > 0.7,
        `@${h}: ${ground[i][0]} و${ground[j][0]} متداخلان ${d.toFixed(2)}م`);
    }
}
assert.ok(maxVisible >= 3 && maxVisible <= 8,
  `أقصى ظاهرين معًا ${maxVisible} (لا فراغ ولا زحمة 11)`);
/* انتقالات المشي عند حدود الجدول */
const abuIn = castPlacement('abu_fady', 7.01, home);
assert.ok(abuIn.visible && abuIn.transit && abuIn.pose === 'walk',
  'أبو فادي يخرج من الباب ماشيًا لا يظهر فجأة عند خانته');
const abuSettled = castPlacement('abu_fady', 7.2, home);
assert.ok(!abuSettled.transit, 'أبو فادي استقر بعد الانتقال');
assert.ok(Math.hypot(abuIn.x - abuSettled.x, abuIn.z - abuSettled.z) > 0.5,
  'بداية الانتقال عند الباب بعيدة عن الخانة');
const abuOut = castPlacement('abu_fady', 7.49, home);
assert.ok(abuOut.visible && abuOut.transit && abuOut.pose === 'walk',
  'أبو فادي يمشي لآخر الرصيف قبل الشغل لا يختفي فجأة');
assert.equal(castPlacement('abu_fady', 7.6, home).visible, false,
  'أبو فادي في الشغل مخفي بعد الانتقال');
const haggOut = castPlacement('hagg_mahmoud', 10.99, home);
assert.ok(haggOut.transit && haggOut.z > hagg9.z,
  'الحاج يمشي راجعًا للباب قبل دخول شقته');
const fatherIn = castPlacement('father', 15.01, home);
assert.ok(fatherIn.transit && fatherIn.pose === 'walk',
  'الأب راجع من الشغل يمشي من آخر الرصيف');
const ummBalconyIn = castPlacement('umm_karim', 15.01, home);
assert.ok(ummBalconyIn.visible && !ummBalconyIn.transit
  && ummBalconyIn.place === 'balcony',
  'البلكونة بلا مشي أرضي وهمي');
assert.equal(castPlacement('mother', 0.01, home).visible, false,
  'منتصف الليل بنفس المكان لا يصنع انتقالًا');
/* مسح دقيق: لا تداخل أرضي أثناء الانتقالات */
for (let h = 0; h < 24; h += 0.01) {
  const ground = CAST_IDS.map(id => [id, castPlacement(id, h, home)])
    .filter(([, p]) => p.visible && p.y === 0);
  for (let i = 0; i < ground.length; i++)
    for (let j = i + 1; j < ground.length; j++) {
      const d = Math.hypot(ground[i][1].x - ground[j][1].x,
        ground[i][1].z - ground[j][1].z);
      assert.ok(d > 0.35,
        `@${h.toFixed(2)}: ${ground[i][0]} و${ground[j][0]} ${d.toFixed(2)}م`);
    }
}

console.log('cast-scene PASS maxVisible', maxVisible,
  'home entrance', home.entrance.x, home.entrance.z);
