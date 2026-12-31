/* اختبارات توصيل طاقم العمارة بالمشهد: مواضع من الجداول الحقيقية. */
import assert from 'node:assert';
import { CAST_IDS } from '../src/characters/cast.mjs';
import { pickHomeBuilding, castPlacement, SURFACE_Y, groundYAt }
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
assert.ok(Math.abs(umm16.y - (6.2 + SURFACE_Y.balconySlab)) < 0.01,
  `قدم أم كريم على بلاطة البلكونة لا غائصة فيها y=${umm16.y}`);
assert.equal(umm16.pose, 'tea', 'شاي ومراقبة شارع');

/* الأم بلكونة العصاري، كريم سطح الليل، الأخ كورة الشارع */
const mother16 = castPlacement('mother', 16, home);
assert.ok(mother16.visible && mother16.place === 'balcony', 'الأم بلكونة 16');
assert.ok(Math.abs(mother16.y - (9.3 + SURFACE_Y.balconySlab)) < 0.01,
  `الأم دور ثالث على البلاطة y=${mother16.y}`);
assert.ok(Math.hypot(mother16.x - umm16.x, mother16.y - umm16.y) > 3,
  'بلكونتا الأم وأم كريم منفصلتان دورًا');
const karim21 = castPlacement('karim_student', 21, home);
assert.ok(karim21.visible && karim21.place === 'rooftop', 'كريم على السطح');
assert.ok(Math.abs(karim21.y - (15.5 + SURFACE_Y.roofSlab)) < 0.01,
  `قدم كريم على بلاطة السطح لا غائصة فيها y=${karim21.y}`);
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
assert.ok(ummBalconyIn.visible && ummBalconyIn.transit
  && ummBalconyIn.pose === 'walk' && ummBalconyIn.place === 'balcony',
  'أم كريم تخرج من باب البلكونة مشيًا لا ظهورًا فجائيًا');
assert.ok(ummBalconyIn.z > umm16.z, 'بدء الانتقال داخل الواجهة');
const ummBalconyNear = castPlacement('umm_karim', 15.04, home);
assert.ok(Math.abs(ummBalconyNear.z - umm16.z)
  < Math.abs(ummBalconyIn.z - umm16.z), 'تقترب من خانتها رتيبًا');
const karimRoofIn = castPlacement('karim_student', 20.01, home);
assert.ok(karimRoofIn.visible && karimRoofIn.transit
  && karimRoofIn.pose === 'walk' && karimRoofIn.place === 'rooftop',
  'كريم يمشي من عمق السطح لخانته لا ظهورًا فجائيًا');
assert.equal(castPlacement('mother', 0.01, home).visible, false,
  'منتصف الليل بنفس المكان لا يصنع انتقالًا');
/* مسح دقيق: لا تداخل أرضي أثناء الانتقالات */
for (let h = 0; h < 24; h += 0.01) {
  const ground = CAST_IDS.map(id => [id, castPlacement(id, h, home)])
    .filter(([, p]) => p.visible && p.y < 1);
  for (let i = 0; i < ground.length; i++)
    for (let j = i + 1; j < ground.length; j++) {
      const d = Math.hypot(ground[i][1].x - ground[j][1].x,
        ground[i][1].z - ground[j][1].z);
      assert.ok(d > 0.35,
        `@${h.toFixed(2)}: ${ground[i][0]} و${ground[j][0]} ${d.toFixed(2)}م`);
    }
}

/* أسطح الوقوف: قدم الأرضيين على الرصيف لا غائصة 18سم، والجلوس
 * فقط عند كرسيي المدخل، وبلكونة فاسدة الارتفاع لا تُظهر شخصية NaN */
assert.equal(bawab8.y, SURFACE_Y.sidewalk, 'قدم البواب على سطح الرصيف');
for (let h = 0; h < 24; h += 0.25) for (const id of CAST_IDS) {
  const p = castPlacement(id, h, home);
  if (p.pose === 'teaSeated')
    assert.ok(p.place === 'entrance'
      && (id === 'bawab' || id === 'hagg_mahmoud'),
      `@${h} ${id} جالس بلا كرسي في ${p.place}`);
  if (p.visible) assert.ok(Number.isFinite(p.x + p.y + p.z),
    `@${h} ${id} موضع غير منتهٍ`);
}
const badBalconyHome = pickHomeBuilding({ ...plan,
  balconies: plan.balconies.map(b => ({ ...b, y: NaN })) },
  { x: -3.5, z: 26 });
assert.equal(castPlacement('umm_karim', 16, badBalconyHome).visible, false,
  'بلكونات فاسدة الارتفاع = مخفية لا NaN ظاهرة');
const noBalconyHome = { ...home, balconies: [] };
assert.equal(castPlacement('umm_karim', 16, noBalconyHome).visible, false,
  'بلا بلكونات = مخفية');
const shortHome = { ...home,
  balconies: home.balconies.filter(b => b.floor < 5) };
const abuFallback = castPlacement('abu_fady', 21.5, shortHome);
assert.ok(abuFallback.visible && abuFallback.place === 'balcony'
  && Math.abs(abuFallback.y - (12.4 + SURFACE_Y.balconySlab)) < 0.01,
  `أبو فادي على أقرب بلكونة y=${abuFallback.y}`);
assert.ok(Math.abs(abuFallback.x - 11.6) <= 1,
  `إزاحة أبو فادي داخل خد البلكونة x=${abuFallback.x}`);
const noHeightHome = { ...home,
  building: { ...home.building, h: NaN } };
assert.ok(Math.abs(castPlacement('karim_student', 21, noHeightHome).y
  - (15.5 + SURFACE_Y.roofSlab)) < 0.01,
  'سطح بلا h يُشتق من عدد الأدوار');

/* سطح الوقوف: أسفلت صفر، رصيف .18، منحدر بردورة بينهما */
const RC = [-60, 0, 60];
assert.equal(groundYAt(0, 30, RC), 0, 'قلب الأسفلت صفر');
assert.equal(groundYAt(9.4, 30, RC), SURFACE_Y.sidewalk, 'حارة مشاة الرصيف .18');
assert.equal(groundYAt(30, 30, RC), SURFACE_Y.sidewalk, 'قلب البلوك .18');
assert.equal(groundYAt(7.8, 30, RC), SURFACE_Y.sidewalk, 'راكب الرصيف .18');
const curb = groundYAt(7.05, 30, RC);
assert.ok(curb > 0 && curb < SURFACE_Y.sidewalk, `منحدر البردورة ${curb}`);
assert.ok(groundYAt(6.8, 30, RC) < curb && curb < groundYAt(7.3, 30, RC),
  'المنحدر رتيب عبر البردورة');
assert.equal(groundYAt(NaN, 30, RC), 0, 'x فاسد = صفر');
assert.equal(groundYAt(30, 30, null), 0, 'بلا مراكز = صفر');
assert.equal(groundYAt(30, 30, [NaN]), 0, 'مراكز فاسدة = صفر');
assert.equal(groundYAt(30, 300, RC), 0, 'خارج الشبكة = صفر لا طفو');

console.log('cast-scene PASS maxVisible', maxVisible,
  'home entrance', home.entrance.x, home.entrance.z);

/* قمع التوأم: الحاج راكب تاكسي فلا يظهر في العمارة في نفس الوقت */
assert.equal(castPlacement('hagg_mahmoud', 9, home, new Set(['hagg_mahmoud'])).visible,
  false, 'الحاج مقموع أثناء مشواره');
assert.equal(castPlacement('hagg_mahmoud', 9, home, ['umm_karim']).visible,
  true, 'قمع غيره لا يخفيه');
assert.equal(castPlacement('umm_karim', 16, home, new Set(['umm_karim'])).visible,
  false, 'أم كريم مقموعة أثناء مشوارها');
console.log('cast-scene suppression PASS');

/* تأجيل بناء الطاقم (رفاعي seq501): صفر بناء عند التركيب/البعيد،
 * ظاهر واحد في كل update قريب، مقموع لا يُبنى عاجلًا. */
{
  const { mountCastScene } = await import('../src/characters/cast-scene.mjs');
  let builds = 0;
  const { makeBoneRig } = await import('../src/characters/person.mjs');
  const fakeMesh = () => ({ visible: true,
    userData: { bones: makeBoneRig(), baseHipsY: 0.95 },
    position: { set() {} }, rotation: { y: 0 } });
  const THREE = { MeshStandardMaterial: class {},
    Mesh: class { constructor() { this.position = { set() {} }; } },
    BoxGeometry: class {},
    BufferGeometry: class { setAttribute() {} setIndex() {} },
    Float32BufferAttribute: class {} };
  const added = [];
  const scene = { add: o => added.push(o) };
  const cs = mountCastScene(THREE, scene, plan,
    { near: { x: -3.5, z: 26 },
      buildMember: () => { builds++; return fakeMesh(); } });
  assert.ok(cs, 'تركيب كسول ينجح');
  assert.equal(builds, 0, 'صفر بناء شخصيات عند التركيب');
  assert.equal(cs.members.length, 11, 'سجلات الـ11 موجودة');
  assert.ok(cs.members.every((m, i) => m.mesh === null
    && m.phase === i * 1.7), 'طور ثابت بترتيب CAST_IDS');
  assert.equal(added.length, 1, 'الكرسيان مدمجان Mesh واحد عند التركيب');
  assert.equal(cs.update(8, 0, 500, 500), 0, 'بعيد = صفر ظاهر');
  assert.equal(builds, 0, 'بعيد = صفر بناء');
  const v1 = cs.update(8, 0, home.entrance.x, home.entrance.z);
  assert.equal(builds, 1, 'قريب: بناء ظاهر واحد فقط في أول update');
  assert.equal(v1, 1, 'الظاهر فعلًا واحد والباقي pending');
  const first = cs.members.find(m => m.mesh);
  cs.update(8, 0.1, home.entrance.x, home.entrance.z);
  assert.equal(builds, 2, 'update ثانٍ = بناء ثانٍ واحد');
  assert.equal(cs.members.find(m => m.mesh), first, 'لا إعادة بناء');
  assert.equal(cs.builtCount, 2, 'builtCount يطابق');
  const cs2 = mountCastScene(THREE, { add() {} }, plan,
    { near: { x: -3.5, z: 26 },
      buildMember: () => { builds++; return fakeMesh(); } });
  const before = builds;
  cs2.update(8, 0, home.entrance.x, home.entrance.z, new Set(CAST_IDS));
  assert.equal(builds, before, 'الكل مقموع = صفر بناء عاجل');
  assert.equal(mountCastScene(THREE, scene, null), null, 'خطة فاسدة = null');
  console.log('cast-scene lazy-build PASS builds', builds);
}

/* بلكونة لا تلزق في الواجهة + نسخة بلكونات Low (لعب حي r128/r134) */
{
  const p = castPlacement('umm_karim', 16, home);
  // واجهة شمالية z=10.7 والخارج -z: منتصف البلاطة على بعد 0.58
  assert.ok(Math.abs((10.7 - p.z) - 0.58) < 0.01,
    `شخصية البلكونة في منتصف البلاطة لا ملزوقة z=${p.z}`);
}
{
  const { mountCastScene } = await import('../src/characters/cast-scene.mjs');
  class Attr { constructor(a, n) { this.array = a; this.itemSize = n; } }
  class Geo { setAttribute() {} setIndex(i) { this.index = i; } }
  class Mesh { constructor(g, m) { this.geometry = g; this.material = m; this.visible = true; } }
  const THREE = { BufferGeometry: Geo, Float32BufferAttribute: Attr, Mesh,
    MeshStandardMaterial: class { constructor(o) { Object.assign(this, o); } },
    BoxGeometry: class {}, };
  const added = [];
  const scene = { add: o => added.push(o) };
  const cs = mountCastScene(THREE, scene, plan,
    { near: { x: -3.5, z: 26 }, quality: 'low',
      buildMember: () => ({ visible: false, position: { set() {} },
        rotation: {}, userData: {} }) });
  assert.ok(cs.balconyMesh, 'نسخة بلكونات Low اتبنت عند تركيب Low');
  assert.equal(cs.balconyMesh.visible, true, 'ظاهرة على Low');
  assert.equal(cs.balconyMesh.name, 'homeBalconiesLow');
  const tris = cs.balconyMesh.geometry.index.length / 3;
  assert.ok(tris > 0 && tris <= 400, `بلكونات الطاقم بس مثلثات=${tris}`);
  cs.setQuality('medium');
  assert.equal(cs.balconyMesh.visible, false, 'مخفية على Medium لا تضاعف');
  cs.setQuality('low');
  assert.equal(cs.balconyMesh.visible, true, 'ترجع على Low');
  console.log('cast-scene balcony-low PASS tris', tris);
}

/* round1327: مشاة شارع بلا بندول موحد (شهد) */
{
  const { streetProfileFor, streetSwingAt, streetAvoidAt } =
    await import('../src/characters/cast-scene.mjs');
  const profs = CAST_IDS.map(streetProfileFor);
  assert.ok(profs.every(p => p.amp >= 2.15 && p.amp <= 3.40
    && p.laneOut >= 2.55 && p.laneOut <= 3.25
    && (p.dwell === 0 || (p.dwell >= 0.8 && p.dwell <= 3.2))),
    'ملفات شارع داخل مديات آمنة');
  assert.ok(new Set(profs.map(p => p.amp.toFixed(3))).size >= 8
    && new Set(profs.map(p => p.laneOut.toFixed(3))).size >= 8,
    'سعات وحارات متنوعة لا خط واحد');
  assert.equal(streetSwingAt(1.7, 1.7, 3), 0, 'دخول بلا قفزة عند الطور');
  const vMid = (streetSwingAt(0.01, 0, 3) - streetSwingAt(-0.01, 0, 3)) / 0.02;
  const v60 = (streetSwingAt(Math.PI / 3 + 0.01, 0, 3)
    - streetSwingAt(Math.PI / 3 - 0.01, 0, 3)) / 0.02;
  assert.ok(v60 / vMid > 0.75,
    `سرعة أثبت: عند60° ${(v60 / vMid).toFixed(2)} من الذروة لا 0.50`);
  const headOn = streetAvoidAt(0, 0, [1, 0], [0, 1], [[1.5, 0]], 0);
  assert.ok(headOn.threat > 0 && headOn.side !== 0 && headOn.slow < 1
    && headOn.lookAmt <= 0.24, 'مواجهة: جهة مثبّتة وإبطاء ونظرة مسقوفة');
  const again = streetAvoidAt(0, 0, [1, 0], [0, 1], [[1.2, 0.02]], headOn.side);
  assert.equal(again.side, headOn.side, 'الجهة لا تقلب إطاريًا');
  const behind = streetAvoidAt(0, 0, [1, 0], [0, 1], [[-2, 0]], 0);
  assert.equal(behind.threat, 0, 'خطر وراه لا يفعّل تجنبًا');
  const far = streetAvoidAt(0, 0, [1, 0], [0, 1], [[5, 0]], 0);
  assert.equal(far.threat, 0, 'بعيد خارج المخروط');
  console.log('round1327 street PASS amps',
    profs.map(p => p.amp.toFixed(2)).join(','));
}

/* round1342: مشاة مدينة بشخصية ووقفات وحدّ لا يهرب (شهد) */
{
  const { walkerProfileFor, walkerDwellFor, walkerPaceAt,
    walkerEdgeReflect, streetAvoidAt } =
    await import('../src/characters/cast-scene.mjs');
  const ps = Array.from({ length: 26 }, (_, i) => walkerProfileFor(i));
  assert.ok(ps.every(p => p.speed >= 0.82 && p.speed <= 1.80
    && p.laneOff >= 7.7 && p.laneOff <= 8.1
    && p.stride >= 0.94 && p.stride <= 1.06
    && (p.dwellEvery === 0 || (p.dwellEvery >= 30 && p.dwellEvery <= 75))),
    'ملفات مشاة داخل مديات آمنة');
  const mean = ps.reduce((a, p) => a + p.speed, 0) / ps.length;
  assert.ok(mean > 1.15 && mean < 1.45, `متوسط سرعة واقعي ${mean.toFixed(2)} لا 1.55`);
  assert.ok(ps.some(p => p.speed < 1.05) && ps.some(p => p.speed > 1.55),
    'بطيء ومستعجل معًا');
  assert.ok(new Set(ps.map(p => p.laneOff.toFixed(3))).size >= 20
    && new Set(ps.map(p => p.gait.arm.toFixed(3))).size >= 20,
    'حارات ومشيات متنوعة لا خط/نسخة واحدة');
  assert.deepEqual(walkerProfileFor(3), walkerProfileFor(3), 'حتمي بالمؤشر');
  for (let c = 0; c < 5; c++) { const d = walkerDwellFor(2, c);
    assert.ok(d.every >= 30 && d.every <= 75 && d.dur >= 2.5 && d.dur <= 6.5,
      'وقفة دورة داخل المدى'); }
  for (let t = 0; t < 400; t += 3.7) { const m = walkerPaceAt(2.399, t);
    assert.ok(m >= 0.89 && m <= 1.11, 'انجراف إيقاع محدود'); }
  let s = 179.9, dir = 1, flips = 0;
  for (let f = 0; f < 600; f++) { s += dir * 1.4 / 60;
    const er = walkerEdgeReflect(s, dir, 180);
    s = er.s; dir = er.dir; if (er.flipped) flips++;
    assert.ok(Math.abs(s) <= 180, 'لا خروج من المدينة'); }
  assert.equal(flips, 1, `قلب واحد عند الحد لا كل إطار (${flips})`);
  assert.ok(s < 179, 'رجع للداخل فعلًا');
  assert.equal(streetAvoidAt(0, 0, undefined, null, [[1, 0]]).threat, 0,
    'مدخلات فاسدة بلا استثناء');
  console.log('round1342 walkers PASS meanSpeed', mean.toFixed(2),
    'dwellers', ps.filter(p => p.dwellEvery).length + '/26');
}
