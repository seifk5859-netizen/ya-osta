import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCity, planBeach, planIrregularMassing, planStreetFrontage, planCityLife, planFestoon, planLandmarks, planStreetIdentity, groundHeightAt, districtAtWavy, planAllStreetCurbs, planMainStreetCurbs, planCornicheCurbs, planCornicheSeaCurbs, planCornicheBollards, planCornicheMouthRamps, planCornicheCycleLane, planRoadArrows, planBusStops, planRoadStuds, planSpeedBumps, planBumpSigns, planDrainage, planParkingBays, planParkedCars, parkedPanelTint, PARKED_CAR_COLORS, planStreetNameSigns, STREET_NAMES, MOSQUE, HOSPITAL, GATES, buildCity, validatePlacement, rectsOverlap, SHOPS, DISTRICTS } from '../src/city/city.mjs';

const plan = planCity(20261230);

test('deterministic: نفس seed = نفس مدينة', () => {
  assert.deepEqual(planCity(20261230).buildings, plan.buildings);
  assert.notDeepEqual(planCity(7).buildings, plan.buildings);
});
test('لا انتهاكات مواضع: محلات/بنزينة/ميادين بره المباني', () => {
  assert.deepEqual(validatePlacement(plan), []);
});
test('كل أنواع المحلات الـ16 موجودة فعليًا في المدينة', () => {
  assert.equal(new Set(plan.shopSpots.map(s => s.kind)).size, SHOPS.length);
  assert.ok(plan.shopSpots.length >= 40);
});
test('نقاط تفاعل المحلات بره كل المباني وقريبة من واجهتها', () => {
  for (const s of plan.shopSpots) {
    const b = plan.buildings[s.building];
    assert.ok(Math.hypot(s.x - b.x, s.z - b.z) < 22);
    for (const o of plan.buildings)
      assert.ok(!(s.x > o.rect.minX && s.x < o.rect.maxX && s.z > o.rect.minZ && s.z < o.rect.maxZ),
        `${s.name} داخل مبنى`);
  }
});
test('البنزينة على قطعة محجوزة خالية من المباني', () => {
  for (const b of plan.buildings) assert.ok(!rectsOverlap(b.rect, plan.gas.rect));
  assert.equal(plan.gas.pumps.length, 2);
});
test('collider لكل مبنى مطابق لأبعاده', () => {
  const bc = plan.colliders.filter(c => c.kind === 'building');
  assert.equal(bc.length, plan.buildings.length);
  plan.buildings.forEach((b, i) => assert.deepEqual(
    { minX: bc[i].minX, maxX: bc[i].maxX, minZ: bc[i].minZ, maxZ: bc[i].maxZ }, b.rect));
});
test('خمسة أحياء مأهولة وارتفاعات على شبكة أدوار 3.1م (لا تمدد واجهة)', () => {
  assert.equal(new Set(plan.buildings.map(b => b.district)).size, DISTRICTS.length);
  for (const b of plan.buildings) assert.ok(Math.abs(b.h - b.floors * 3.1) < 1e-9);
});
test('أربعة جسور وميدانان+ وبلا مبانٍ فوق الميادين الواسعة', () => {

  assert.equal(plan.bridges.length, 4);
  assert.ok(plan.squares.length >= 3);
});
test('المباني داخل حدود المدينة ولا تسد الطرق', () => {
  for (const b of plan.buildings) {
    assert.ok(Math.abs(b.x) + b.w / 2 <= 180 && Math.abs(b.z) + b.d / 2 <= 180);
    for (const c of plan.roadCenters) {
      assert.ok(b.rect.maxX <= c - 7 || b.rect.minX >= c + 7, 'مبنى فوق طريق رأسي');
      assert.ok(b.rect.maxZ <= c - 7 || b.rect.minZ >= c + 7, 'مبنى فوق طريق أفقي');
    }
  }
});
test('أعداد معقولة لميزانية buckets (مبانٍ/نخل/عواميد)', () => {
  assert.ok(plan.buildings.length > 100 && plan.buildings.length < 160);
  assert.ok(new Set(plan.buildings.map(b => b.variant)).size <= 20);
});
test('مدخل عمارة لكل مبنى على واجهة الشارع، وباي جانبي جنب المحل', () => {
  assert.equal(plan.entrances.length, plan.buildings.length);
  for (const e of plan.entrances) {
    const b = plan.buildings[e.building];
    assert.equal(e.face, b.face);
    assert.ok(e.stepDepth <= 0.72 && e.frameDepth > 0);
    if (b.shop) assert.ok(Math.abs(e.offset) > 3, 'مدخل المحل لا يحجب واجهته');
    else assert.equal(e.offset, 0);
  }
});
test('يافطة بارزة لكل محل: سمك حقيقي وقاع فوق المظلة ولا فوق باي المدخل', () => {
  assert.equal(plan.signs.length, plan.shopSpots.length);
  assert.equal(new Set(plan.signs.map(s => s.kind)).size, SHOPS.length);
  for (const sg of plan.signs) {
    assert.ok(sg.thickness >= 0.2, `${sg.name} يافطة مسطحة`);
    assert.ok(sg.bottom >= 3.5 && sg.h >= 0.6 && sg.h <= 1.0);
    const e = plan.entrances[sg.building];
    assert.ok(Math.abs(sg.offset - e.offset) > sg.w / 2, `${sg.name} فوق المدخل`);
  }
});
test('درجات المداخل لا تنزل على الأسفلت (validatePlacement تشملها)', () => {
  assert.deepEqual(validatePlacement(plan).filter(v => v.includes('entrance')), []);
  for (const e of plan.entrances)
    for (const c of plan.roadCenters) {
      const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[e.face];
      assert.ok(Math.abs(e.x + dir[0] * e.stepDepth - c) >= 7 || Math.abs(e.x - c) < 7);
      assert.ok(Math.abs(e.z + dir[1] * e.stepDepth - c) >= 7 || Math.abs(e.z - c) < 7);
    }
});

test('واجهات جانبية E/W حقيقية لكل مبنى (شارع + جار) وظهر، بلا تسرب محل للجانب', () => {
  for (let i = 0; i < plan.buildings.length; i++) {
    const kinds = new Set(plan.openings.filter(o => o.building === i).map(o => o.faceKind));
    assert.deepEqual([...kinds].sort(), ['back', 'front', 'party', 'side']);
    const sideFaces = new Set(plan.openings.filter(o => o.building === i &&
      (o.faceKind === 'side' || o.faceKind === 'party')).map(o => o.face));
    assert.deepEqual([...sideFaces].sort(), ['E', 'W']);
  }
  for (const sg of plan.signs) assert.ok(sg.face === 'N' || sg.face === 'S');
});
test('تجاويف حقيقية لا رسم مسطح: عمق وبروز ومواضع داخل الواجهة والدور', () => {
  assert.ok(plan.openings.length > 8000);
  for (const o of plan.openings) {
    assert.ok(o.depth >= .28 && o.protrusion <= .16);
    const b = plan.buildings[o.building];
    const span = (o.face === 'S' || o.face === 'N') ? b.w : b.d;
    assert.ok(Math.abs(o.u) + o.w / 2 <= span / 2 + 1e-9);
    assert.ok(o.y - o.h / 2 >= o.floor * 3.1 - 1e-9 && o.y + o.h / 2 <= (o.floor + 1) * 3.1 + 1e-9);
    if (o.faceKind === 'front' && b.shop) assert.ok(o.floor >= 2, 'فتحة فوق يافطة محل');
  }
  const lit = plan.openings.filter(o => o.lit && !o.shutter).length / plan.openings.length;
  assert.ok(lit > .05 && lit < .25, `نسبة مضاء ${lit}`);
});
test('بلكونات أمامية وركنية جانبية، ولا بلكونة جار/ظهر ولا فوق يافطة', () => {
  const front = plan.balconies.filter(b => b.faceKind === 'front');
  const side = plan.balconies.filter(b => b.faceKind === 'side');
  assert.ok(front.length > 1000 && side.length > 400);
  for (const bl of plan.balconies) {
    assert.ok(bl.depth <= 1.45 && bl.width >= 3.4 && bl.floor >= 1 && bl.floor < 7);
    const b = plan.buildings[bl.building];
    if (bl.faceKind === 'front' && b.shop) assert.ok(bl.floor >= 2);
    // باب بلكونة مطابق لكل بلكونة
    assert.ok(plan.openings.some(o => o.building === bl.building && o.face === bl.face &&
      o.kind === 'door' && o.floor === bl.floor && Math.abs(o.u - bl.u) < 1e-9));
  }
  assert.deepEqual(validatePlacement(plan).filter(v => v.includes('balcony')), []);
});
test('حارس يافطة×فتحة هندسي: صفر تقاطع فعلي ويمسك شباكًا مزروعًا فوق يافطة', () => {
  assert.deepEqual(validatePlacement(plan).filter(v => v.includes('sign-opening')), []);
  const sg = plan.signs[0];
  const fake = { ...plan, openings: [...plan.openings,
    { building: sg.building, face: sg.face, faceKind: 'side', kind: 'window',
      floor: 1, u: sg.offset, y: 4.8, w: 1.3, h: 1.5, depth: .30, protrusion: .16,
      x: sg.x, z: sg.z, lit: false, shutter: false }] };
  assert.ok(validatePlacement(fake).some(v => v.includes('sign-opening')),
    'الحارس لم يمسك شباك دور أول على وجه اليافطة');
});
test('حتمية الفتحات/البلكونات مع البذرة', () => {
  assert.deepEqual(planCity(20261230).openings, plan.openings);
  assert.deepEqual(planCity(20261230).balconies, plan.balconies);
});
test('تقسيم مكاني بعدّ THREE stub: خلايا 120م وإخفاء مسافة Low', () => {
  class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}
    set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
    fromBufferAttribute(a,i){this.x=a.getX(i);this.y=a.getY(i);this.z=a.getZ(i);return this;}
    applyMatrix4(){return this;} applyQuaternion(){return this;} }
  class Attr { constructor(arr,n){this.array=arr;this.itemSize=n;this.count=arr.length/n;}
    getX(i){return this.array[i*this.itemSize];} getY(i){return this.array[i*this.itemSize+1];}
    getZ(i){return this.array[i*this.itemSize+2];} }
  class Geo { constructor(){ this.attributes={ position:new Attr(new Array(72).fill(.5),3),
      normal:new Attr(new Array(72).fill(0),3), uv:new Attr(new Array(48).fill(0),2) };
      this.index=new Attr(Array.from({length:36},(_,i)=>i%24),1); }
    setAttribute(n,a){this.attributes[n]=a;} setIndex(i){this.index=Array.isArray(i)?new Attr(i,1):i;} }
  class Obj { constructor(){this.children=[];this.position=new V3();this.rotation=new V3();
      this.scale=new V3(1,1,1);this.visible=true;this.userData={};}
    add(o){this.children.push(o);} updateMatrix(){} }
  class Mesh extends Obj { constructor(g,m){super();this.geometry=g;this.material=m;this.isMesh=true;} }
  class Inst extends Mesh { constructor(g,m,n){super(g,m);this.count=n;
      this.instanceMatrix={needsUpdate:false};}
    setMatrixAt(){} setColorAt(){this.instanceColor={needsUpdate:false};} }
  class Color { constructor(h=0xffffff){this.r=((h>>16)&255)/255;this.g=((h>>8)&255)/255;this.b=(h&255)/255;}
    multiplyScalar(k){this.r*=k;this.g*=k;this.b*=k;return this;} }
  const THREE = { Group:Obj, Object3D:class extends Obj{constructor(){super();this.matrix={clone:()=>({})};}},
    Mesh, InstancedMesh:Inst, BoxGeometry:Geo, PlaneGeometry:Geo, CylinderGeometry:Geo,
    SphereGeometry:Geo, ConeGeometry:Geo, CircleGeometry:Geo, BufferGeometry:Geo, Float32BufferAttribute:Attr,
    Vector3:V3, Color, Matrix4:class{compose(){}}, Quaternion:class{setFromAxisAngle(){return this;}},
    MeshStandardMaterial:class{constructor(o){Object.assign(this,o);}},
    MeshBasicMaterial:class{constructor(o){Object.assign(this,o);}},
    SRGBColorSpace:'srgb', RepeatWrapping:1 };
  const city = buildCity(THREE, { seed: 20261230 });
  const count = o => { let n = 0; const walk = x => { if (x.visible === false) return;
    if (x.isMesh) n++; (x.children || []).forEach(walk); }; walk(o); return n; };
  // تقسيم مكاني 120م (شريحة أداء Low): أثقل buckets (فتحات/ترم +
  // بلكونة/تجويف detail) لم تعد مدينة كاملة فالـfrustum يحجب خلف
  // الكاميرا، وإخفاء مسافة Low يطفي الخلايا أبعد من 210م.
  // شريحة مدينة+أداء بعدها: دمج بلاطات الأسطح في Mesh المباني
  // وحجر الميادين/الأحمر الثابت وأعمدة كانوبي/كوبري في buckets
  // قائمة، وحذف أغطية/وجوه مخفية، وواجهات أغنى (+6288 مثلثًا
  // trim) — الصافي عدّاد كود: Low ‏57 mesh/108745 مثلثًا ←
  // 49/106146 قبل frustum، ومركز 55/108265 ← 47/105666،
  // وجنوب 46/83075 ← 38/78268. لا ادعاء FPS.
  // شريحة أداء Low الكلي: دمج معالم/أعمدة/درابزين/نخل/لمبات
  // خفض المدينة 71/49 ← 65/41 mesh (عدّ stub، قبل frustum).
  // شريحة أداء+مدينة: دمج أرض/أعمدة كوبري/كرة نصب/ماء نافورة
  // خفض الكلي 65/41 ← 61/37 mesh، وإطارات فتحات فوق الدور
  // الثاني لـdetail خفضت مثلثات Low الكلية ~10k رغم حياة trim
  // الإضافية تحت (مقاعد/أعلام/مراكب/غسيل/فوانيس/بلاط قطري).
  city.setQuality('high'); assert.ok(count(city.group) <= 63, `high ${count(city.group)}`);
  city.setQuality('low'); assert.ok(count(city.group) <= 38, `low ${count(city.group)}`);
  assert.equal(city.stats.cellSize, 120);
  assert.ok(city.stats.chunks >= 40, `chunks ${city.stats.chunks}`);
  // night9: زجاج الفتحات الداخلية العالية راح detail فchunkTris
  // نزلت 71992 ← 67544 رغم حياة trim الإضافية تحت.
  // night10: صندوق trim بلا قاع (10 بدل 12) وبطونه الظاهرة
  // quads في خلايا الفتحات/الحجر، فchunkTris نزلت لـ61024
  // بعدّ stub المدينة (بلا بطون: لا elements في مصفوفاته)
  // رغم صنارات/أحواض درابزين/دهان رصيف تحت. أقواس بلاط
  // الكورنيش سطح quad بدل صندوق trim: -504 فصارت 60520.

  // seq874: جامع/مستشفى/بوابات/كوبري ثانٍ/طاولات عرض محلات في trim
  // القائم (صفر draw calls) فوق r177.
  // r181: يفط عمودية/بلاط هوية في خلايا الفتحات +~1.4k مثلثًا
  // بصفر draw calls (سقوف 63/38 فوق هي الحكم) فالسقف 68k.
  // ba: بردورة كل الشوارع +~10.7k مثلثًا بصفر draw calls جديدة
  // (63/38 ثابتان) فالسقف 79k لقياس رفاعي، لا ادعاء FPS.
  // r220 شراع محلات/يافطتا جامع ومستشفى في mesh قائم: chunkTris مقاسة 80438 فالسقف 82k، draws ثابتة.
  // bd: 75 راكبًا + 30 لوحة اسم في trim القائم +~8.25k مثلثًا، draws ثابتة فالسقف 90k.
  // be: قاعد/واقف حقيقيان وشعر/حذاء/يدان وقوائم مقعد وإطارات زجاج
  // ولمعات وشنطة بعجل في trim القائم +0 draw calls، فالسقف 115k.
  assert.equal(city.stats.busPassengers, 75);
  assert.equal(city.stats.busNameBoards, 30);
  // bj: 20 لافتة تحذير مطب ×10 صناديق في trim القائم +0 draw
  // calls، chunkTris مقاسة 116884 فالسقف 118k لقياس رفاعي.
  assert.equal(city.stats.bumpSigns, 20);
  assert.equal(city.stats.bumpSignBoxes, 180); // 19:45: 20 قاعدة مدفونة كليًا في بلاطة الرصيف حُذفت تمويلًا (-200 chunk/Low)
  // bk: 24 غطاء بالوعة + 24 شبكة تصريف في trim القائم +0 draw
  // calls، chunkTris مقاسة 119102 فالسقف 121k لقياس رفاعي.
  // bl: أغطية مستوية .02 وشبكات متماثلة وصناديق 240->156
  // فالسقف 121k ثابت لا يُرفع وتنزل chunkTris تحته.
  assert.equal(city.stats.manholes, 24);
  assert.equal(city.stats.drainGrates, 24);
  assert.equal(city.stats.drainageBoxes, 156);
  assert.equal(city.stats.drainagePitQuads, 156); // ch+ci: كل الصرف سطحي flush
  assert.equal(city.stats.drainageTris, 156 * 10 - 156 * 8); // ci: -1056 تمويل عربيات
  // bm+bo: 50 عمود لافتة اسم شارع (ركنان متقابلان × 25
  // تقاطعًا) ×5 صناديق trim + 200 وجه قراءة في signsMesh
  // القائم +0 draw calls، أطلس 2048x2560 بلا نمو. chunkTris
  // مقاسة قبل bo ‏119206 وبعدها تحت سقف 121k الثابت.
  assert.equal(city.stats.streetNameSigns, 100); // br: 4 أركان
  assert.equal(city.stats.streetNameBoxes, 500); // bs: 5/عمود بقاعدة خرسانية فوق البلاطة وقمة زرقاء، مموّلة بحذف 150 صندوقًا مدفونًا عند مواقف الميكروباص فالسقف 121k ثابت
  assert.equal(city.stats.streetNameFaces, 400);
  // bt: قاعدة/قمة أكبر بنفس الصناديق (seq1288: بالكاد تُرى) فصفر مثلثات
  assert.equal(city.stats.streetNameBaseW, .52);
  assert.equal(city.stats.streetNameBaseH, .3);
  assert.equal(city.stats.streetNameClampW, .54); // bw: طوق أكبر يُقرأ من الأمام (seq1325)
  assert.equal(city.stats.streetNameClampH, .2);
  assert.equal(city.stats.streetNameClampColor, 0xaeb8bf); // bw مجلفن فاتح
  assert.equal(city.stats.streetNameBaseColor, 0x9a958c); // bw قاعدة خرسانية فاتحة
  assert.equal(city.stats.streetNamePoleH, 2.97); // bw العمود ينتهي عند قمة الإطار بلا بروز
  assert.equal(city.stats.streetNameRim, .02); // bv: إطار أبيض 2سم/جهة بدل 4
  assert.equal(city.stats.streetNamePlateH, .5);
  assert.equal(city.stats.streetNamePoleW, .12);
  assert.equal(city.stats.signAtlasPx, '2048x2560');
  assert.ok(city.stats.chunkTris > 57000 && city.stats.chunkTris < 121000,
    `chunkTris ${city.stats.chunkTris}`);
  // مركز المدينة: لا إخفاء مسافة يُذكر (كل الخلايا قريبة)
  const center = city.updateCulling(0, 0);
  assert.ok(center.visibleTris > center.chunkTris * .95,
    `center ${center.visibleTris}/${center.chunkTris}`);
  // حافة جنوبية: الصف الشمالي البعيد (>210م) مطفي في Low
  const south = city.updateCulling(0, 170);
  assert.ok(south.visibleTris < south.chunkTris * .7,
    `south ${south.visibleTris}/${south.chunkTris}`);
  assert.ok(count(city.group) <= 27, `low south visible ${count(city.group)}`);
  // الرجوع لـhigh يعيد كل الخلايا (لا إخفاء مسافة خارج Low)
  city.setQuality('high');
  const highSouth = city.updateCulling(0, 170);
  assert.equal(highSouth.visibleTris, highSouth.chunkTris);
  // updateCulling يعد فعليًا بالجودة: مجموع Low (بلا detail)
  // هو stats.chunkTris الكامل ناقص lowDrop الواجهات وحده
  // (اليافطة/المظلة بره الخلايا، وdetail بره عدّ Low أصلًا).
  assert.ok(Math.abs(south.chunkTris - (city.stats.chunkTris -
    city.stats.facadeLowDropTris - city.stats.lowDropOffsetTris)) <= 140,
    `south chunkTris ${south.chunkTris}`); // 140 = طبقة lowDrop أقدم خارج عدّ الشجر
  city.setQuality('low');
  // drawRange على خلايا الفتحات/اليافطة في Low وحده، ويرجع
  // كاملًا في High ثم يسقط تاني في Low (صفر draw calls جديدة).
  const finiteRanges = () => { let n = 0; const walk = x => {
    if (x.isMesh && Number.isFinite(x.geometry?.drawRange?.count)) n++;
    (x.children || []).forEach(walk); }; walk(city.group); return n; };
  const lowRanges = finiteRanges();
  assert.ok(lowRanges > 0, `low drawRanges ${lowRanges}`);
  city.setQuality('high'); assert.equal(finiteRanges(), 0);
  city.setQuality('low'); assert.equal(finiteRanges(), lowRanges);
  assert.equal(city.stats.beachSegs, 39);
  assert.equal(city.stats.umbrellas, 19);
  assert.equal(city.stats.cornicheScallopSegs, 63);
  assert.equal(city.stats.promenadeBands, 3, 'dz: 3 أشرطة بلاط طولية لممشى الكورنيش');
  assert.equal(city.stats.promenadeBays, 20, 'ea: 20 باية بلاط 26م متناوبة الدرجات');
  assert.equal(city.stats.promenadeJoints, 19, 'ea: 19 فاصلًا عرضيًا داكنًا عبر الممشى');
  assert.ok(city.stats.sidewalkCrates > 0, `crates ${city.stats.sidewalkCrates}`);
  const crates = city.plan.colliders.filter(k => k.kind === 'crate');
  assert.equal(crates.length, city.stats.sidewalkCrates);
  for (const k of crates) {
    assert.equal(k.top, 1.0);
    for (const s of plan.shopSpots) // لا تغطي نقطة تفاعل أي محل
      assert.ok(!(s.x > k.minX && s.x < k.maxX && s.z > k.minZ && s.z < k.maxZ),
        `crate over shop ${s.name}`);
    for (const c of plan.roadCenters) // ولا تنزل على الأسفلت
      assert.ok(k.maxX <= c - 7 || k.minX >= c + 7, 'crate on vertical road');
    for (const c of plan.roadCenters)
      assert.ok(k.maxZ <= c - 7 || k.minZ >= c + 7, 'crate on horizontal road');
  }
  assert.equal(city.stats.openings, plan.openings.length);
  // حزمة t: عدّاد الأعمدة يشمل صف الكورنيش المرسوم (12) لا خطة الشوارع فقط؛
  // المضيف يضيف أعمدة الجزيرة الـ12 في index فيصير المجموع المرسوم 88.
  assert.equal(city.stats.streetLamps, plan.lamps.length);
  assert.equal(city.stats.cornicheLamps, 12);
  assert.equal(city.stats.lamps, plan.lamps.length + 12);
  assert.equal(city.stats.balconies, plan.balconies.length);
  assert.deepEqual(city.stats.violations, []);
  // عقد الغسق مع المضيف (سماح): spillMat مصدّر وشدة صفر نهارًا حتى
  // يرفعها المضيف 1.35*dusk، واليافطة/الزجاج مصدّران معه، وشرائط
  // الانسكاب موجودة فعلًا لا bucket فارغ.
  assert.ok(city.spillMat, 'spillMat exported');
  assert.equal(city.spillMat.emissiveIntensity, 0);
  assert.ok(city.signMat && city.glassMat, 'sign/glass exported');
  assert.ok(city.stats.spillStrips > 0, `spillStrips ${city.stats.spillStrips}`);
  // بقَع نور أعمدة الشوارع/الكورنيش في bucket الانسكاب نفسه:
  // 76 بقعة (64+12) بصفر draw calls جديدة (سقوف 63/38 فوق)،
  // وخامة additive متدرجة فلا قرص معتم بحافة داكنة ليلًا.
  assert.equal(city.stats.lampPools, 76);
  assert.equal(city.stats.lampPoolTris, 76 * 8);
  assert.equal(city.spillMat.transparent, true);
  assert.equal(city.spillMat.depthWrite, false);
  assert.equal(city.spillMat.vertexColors, true);
  assert.ok(city.stats.awningSegs > 0, `awningSegs ${city.stats.awningSegs}`);
  // وجوه مخفية محذوفة: مظلة/تكييف بلا ظهر ملاصق للحائط
  // (10 بدل 12 مثلثًا/وحدة) وخزان سطح بلا قاع على البلاطة
  // (24 بدل 32/خزان، خزان لكل مبنى) بلا draw calls جديدة.
  assert.equal(city.stats.awningTris, city.stats.awningSegs * 10);
  // LOD Low: مظلة بلا جوانب/ظهر 6/شريحة، وحواف سمك اليفط
  // (70+28 عمودية+28 ذراعها)×8 تسقط بـdrawRange ووجه القراءة
  // يفضل. أعمدة/قوائم جوانب quad: 168×8 بدل 10 صندوق trim.
  assert.equal(city.stats.awningLowTris, city.stats.awningSegs * 6);
  assert.equal(city.stats.signLowDropTris, 480);
  assert.equal(city.stats.signAtlasPx, '2048x2560'); // bm // bf: شريط أسماء محطات
  assert.equal(city.stats.stationNameSigns, 30); // وجه اسم عربي مرسوم/موقف
  // بايات المحل تأخذ حصصها الفيزيائية من خلية الداخلية لا أثلاثًا
  // ثابتة (سماح 16:30): كثافة تكسل واحدة عبر القوائم بلا كسر مقياس.
  assert.equal(city.stats.shopBayUv, 'physical');
  for (const bayC of [.37, .40, .43]) { const bayS = (1 - bayC) / 2, W = 3.1;
    for (const [fc, fw] of [[-(1 + bayC) / 4, bayS], [0, bayC], [(1 + bayC) / 4, bayS]]) {
      const uf0 = .5 + fc - (fw * W - .04) / (2 * W);
      const uf1 = .5 + fc + (fw * W - .04) / (2 * W);
      assert.ok(uf0 > 0 && uf1 < 1, `bay uv bounds ${uf0},${uf1}`);
      assert.ok(Math.abs((uf1 - uf0) / (fw * W - .04) - 1 / W) < 1e-12,
        'bay texel density 1/W'); } }
  { let signMesh = null; const walk = x => {
      if (x.isMesh && x.material === city.signMat) signMesh = x;
      (x.children || []).forEach(walk); }; walk(city.group);
    assert.ok(signMesh, 'sign mesh');
    const uvA = signMesh.geometry.attributes.uv; let bridgeCorner = false, mosqueCorner = false, hospitalCorner = false, stationCorner = false, streetCorner = false;
    for (let i = 0; i < uvA.count; i++) { const u = uvA.getX(i), v = uvA.getY(i);
      assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1, `sign uv ${u},${v}`);
      if (Math.abs(u - .504) < 1e-9 && Math.abs(v - .546) < 1e-9) mosqueCorner = true; // bm أطلس 2560: صف9 vTop=.55
      if (u > .75 && u < .875 && v > .4 && v < .5) hospitalCorner = true; // bm شريط blade v .4..5
      if (Math.abs(u - .004) < 1e-9 && Math.abs(v - .546) < 1e-9) bridgeCorner = true;
      if (v > .36 && v < .4 && u < .25) stationCorner = true;
      if (v > .08 && v < .2 && u < .25) streetCorner = true; } // bm خلية اسم شارع 512x96
    assert.ok(bridgeCorner, 'bridge compacted corner uv');
    assert.ok(mosqueCorner, 'mosque sign cell19 uv');
    assert.ok(hospitalCorner, 'hospital sign blade cell6 uv');
    assert.ok(stationCorner, 'station name cell uv');
    assert.ok(streetCorner, 'street name cell uv'); } // معالم 4×8 + يفط عمودية وأذرعها؛ حواف سمك المحلات محذوفة نهائيًا (محجوبة بالإطار)
  assert.equal(city.stats.poleQuadPoles, 245); // 16:15: +76 قائمة مظلة جوانب فقط (قمة/قاع مدفونان)
  assert.equal(city.stats.poleQuadTris, 245 * 8);
  assert.ok(city.stats.acTris > 0 && city.stats.acTris % 10 === 0,
    `acTris ${city.stats.acTris}`);
  assert.equal(city.stats.tankTris, plan.buildings.length * 24);
  // طبق سطح قرص مزدوج الوجه: 10 بدل 40 مثلثًا/مبنى (detail).
  assert.equal(city.stats.dishTris, plan.buildings.length * 10);
  // انسكاب نهارًا غير مرئي: diffuse أسود والتوهج وحده من الغسق،
  // ومظلات مايلة غير منتظمة فعلًا لا قالب مسطح واحد (seq432).
  assert.equal(city.spillMat.color, 0x000000);
  assert.ok(city.stats.awningVariants >= 12, `awningVariants ${city.stats.awningVariants}`);
  // واجهات المحلات مش قالب قشرة واحد: تركيبات عمود/عتب/بايات/قاعدة
  // مختلفة فعلًا بين المحلات (seq432)، بنفس سقف draw calls فوق.
  assert.ok(city.stats.shopFacadeVariants >= 24,
    `shopFacadeVariants ${city.stats.shopFacadeVariants}`);
  // داخليات المحلات تكستشر AI بصيغة WebP (seq466) مع بديل canvas:
  // المرجع ثابت في stats والبناء في Node بلا document لا يكسر.
  assert.equal(city.stats.shopInteriorTexture,
    'assets/textures/shop-interiors.webp');
  // قماش المظلات تكستشر AI WebP محايد (seq466) مع بديل لون سادة.
  assert.equal(city.stats.shopAwningTexture,
    'assets/textures/shop-awning.webp');
  // كسر مربعات في trim: كتل سطح مائلة + حارات قطرية بلا draw calls
  // جديدة (سقوف 71/49 فوق هي الحكم) وبلا مصدّمات من نوعهما.
  assert.ok(city.stats.irregularAnnexes > 70,
    `annexes ${city.stats.irregularAnnexes}/${city.stats.irregularAnnexPlanned}`);
  assert.ok(city.stats.diagonalAlleySegs > 24,
    `alley segs ${city.stats.diagonalAlleySegs}`);
  // الحارات القطرية سطح quad بمثلثين (شريحة أداء+مدينة) لا صندوق 10.
  assert.equal(city.stats.irregularTris,
    city.stats.irregularAnnexes * 10 + city.stats.diagonalAlleySegs * 2);
  assert.equal(city.plan.colliders.filter(k =>
    k.kind === 'annex' || k.kind === 'alley').length, 0);
  // واجهات أغنى: 4 صناديق/مبنى quads بلا وجه خلفي (ظهرها
  // داخل الحائط) ملحومة في خلايا الفتحات، بلا draw calls
  // جديدة وبلا مصدّمات من أنواعها. مثلثاتها 36/مبنى بالضبط:
  // عمودا ركن 8+8 وحزام/تاج 10+10 ببطنيهما الظاهرين، بدل
  // 40/مبنى صناديق trim (والبطون كانت quads إضافية فوقها).
  assert.equal(city.stats.frontageBoxes, plan.buildings.length * 4);
  assert.ok(city.stats.frontageVariants > 100,
    `frontageVariants ${city.stats.frontageVariants}`);
  assert.equal(city.stats.frontageTris, plan.buildings.length * 18); // 18:45: سطح حزام الدور الرعي محذوف تمويلًا لأسوار1-3 (-2/مبنى) // 18:00: جانبا التاج lowDrop حُذفا تمويلًا لزعنفة المقبض (-4/مبنى؛ كان 24 بعد بطن التاج 17:30)
  // كل صناديق الواجهة الملاصقة للحائط (مداخل/واجهات/محلات/
  // إطارات يفط) quads بلا ظهر: عدّها ومثلثاتها متسقان،
  // والتوفير مثلثان/صندوق عن صندوق trim وبطنه.
  assert.ok(city.stats.facadeQuadBoxes > 2000,
    `facadeQuadBoxes ${city.stats.facadeQuadBoxes}`);
  assert.equal(city.stats.facadeQuadTris,
    city.stats.facadeQuadBoxes * 8 + city.stats.facadeQuadUndersides * 2);
  // الرفيع (عمق <=0.4م) 1,818 من 2,103: سطحه وجانباه lowDrop
  // في Low وحده؛ الدرجة .72 والكابولي .8 وذراع الفانوس .6 بره.
  // جوانب عمود الركن/الحزام تبقى في Low (لا وجه عائم): الساقط
  // سطحها وحده، فالعدد نزل 5454 ← 4668 بلا مثلثات جديدة في chunk.
  assert.equal(city.stats.shopBladePanelTopY, 3.15); // 17:00 يافطة عمودية خُفضت 10سم فلا تقصها العارضة (قاعها 3.22)
  assert.ok(city.stats.shopBladeArmTopY <= 3.195);
  assert.ok(city.stats.shopBladeArmTip <= city.stats.shopBladePanelLen,
    `blade arm tip ${city.stats.shopBladeArmTip} protrudes past panel ${city.stats.shopBladePanelLen}`); // 17:30 توحة seq1123
  assert.ok(city.stats.shopBladeArmRoot < 0,
    `blade arm root ${city.stats.shopBladeArmRoot} detached from facade`);
  assert.equal(city.stats.shopBladeScrewsPerPanel, 4); // مسامير مرسومة في الأطلس، صفر مثلثات
  // 17:15 قُصّرت اللوحة 8سم: قاعها 2.43م = خلوص 2.25م فوق رصيف .18م،
  // فوق معيار المشاة 2.2م (كانت 2.17م، نقد توحة seq1109)
  assert.equal(city.stats.shopBladePanelBottomY, 2.43);
  assert.ok(city.stats.shopBladePanelBottomY - .18 >= 2.2,
    `blade clearance ${city.stats.shopBladePanelBottomY - .18}`);
  assert.ok(Math.abs(city.stats.shopBladePanelTopY -
    city.stats.shopBladePanelBottomY - .72) < 1e-9);
  // 17:45 الشيش المقفول كليًا ينزل لوش الرصيف .18م بلا فجوة (كان
  // قاعه stallH-.02 = .26-.34م)، والنصف ثابت 1.42م، والقفل على
  // قضيب القاع .18-.30م لا عائمًا عند .58م. الشرائح 15 كما هي.
  assert.equal(city.stats.shopShutterClosedBottomY, .18);
  assert.equal(city.stats.shopShutterHalfBottomY, 1.42);
  assert.equal(city.stats.shopShutterTopY, 2.95);
  assert.ok(Math.abs(city.stats.shopShutterTopY -
    city.stats.shopShutterClosedBottomY - 2.77) < 1e-9);
  assert.equal(city.stats.shopShutterClosedSlats, 30); // 23:45 خطوة .0923م حقيقية بأمر سيف seq1418
  assert.equal(city.stats.shopShutterHalfSlats, 17);
  assert.ok((city.stats.shopShutterTopY -
    city.stats.shopShutterClosedBottomY) /
    city.stats.shopShutterClosedSlats <= .10, 'closed slat pitch');
  assert.ok((city.stats.shopShutterTopY -
    city.stats.shopShutterHalfBottomY) /
    city.stats.shopShutterHalfSlats <= .10, 'half slat pitch');
  assert.ok(city.stats.shopShutterLockY - .11 <= .30 &&
    city.stats.shopShutterLockY + .11 > .30, 'lock on bottom bar');
  assert.ok(city.stats.shopShuttersClosed > 0 &&
    city.stats.shopShuttersHalf > 0,
    `shutters closed ${city.stats.shopShuttersClosed} half ${city.stats.shopShuttersHalf}`);
  assert.ok(city.stats.shopShuttersClosed +
    city.stats.shopShuttersHalf <= plan.signs.length);
  // 18:30 داخلية المحل لا تتمدد مع عرض المبنى: قصّ الخلية
  // 491.5x121px يناسب لوحًا عرضه 11.01م بارتفاع 2.71م، والأوسع
  // (حتى 15.7م) يكرر آخر شريط مرآتيًا بعامل حتى 1.43 بدل تمديد
  // الصورة 1.43 مرة، فالتمدد الفعلي <=1.00 وثلاجة السوق المرسومة
  // 74px سقف عرضها 1.66م لا 2.36م. صفر مثلثات/draw calls جديدة.
  assert.ok(city.stats.shopInteriorRepeatMax > 1.3 &&
    city.stats.shopInteriorRepeatMax <= 1.43,
    `interior repeat ${city.stats.shopInteriorRepeatMax}`);
  assert.ok(city.stats.shopInteriorStretchAfterMax <= 1.001,
    `interior stretch ${city.stats.shopInteriorStretchAfterMax}`);
  assert.ok(city.stats.shopInteriorFridgeMaxW <= 1.66,
    `fridge width ${city.stats.shopInteriorFridgeMaxW}`);
  assert.equal(city.stats.facadeDepthThresholds, 0); // 16:45: عتبتا محل مدفونتان تحت رصيف y=.18 حُذفتا (-12 مثلثًا/محل)
  assert.equal(city.stats.facadeLowDropQuads, 1565); // dv: -420 كشفا بايات محذوفان كليًا (3 quads x140) // cn: -280 سطح عمود/قائمة محل محذوف أصلًا تمويلًا لأذرع مرايات/مقابض // 23:45: -70 سطح قضيب إطار يافطة سفلي محذوف أصلًا تمويلًا للشيش // 18:45: -131 سطح حزام محذوف أصلًا تمويلًا // 18:00: -262 جانبا تاج محذوفان أصلًا تمويلًا لزعنفة المقبض (كان 3130)
  assert.equal(city.stats.facadeLowDropTris, 3130); // dv: 1565x2 // cn: 2387x2
  assert.equal(city.stats.lowSillQuads, 122); // 19:45: عتبة شباك دور>=2 وجه علوي فوق مغلّف كاميرا 6.5م حُذفت تمويلًا (أمامي دور2 -524 chunk/Low) وعتبة دور1 وحدها في Low // 18:30: عتبة دور3 انتقلت detail تمويلًا للسور المفتوح (كانت 646) // 17:30: عتبة باب دور1 المدفونة تحت بلاطتها وعتبة شباك دور4 المقصوصة من الشارع نُقلتا detail تمويلًا للمدخل (كانت 1018)
  assert.equal(city.stats.balconyLowQuads, 3283); // 00:30/00:45: +116 بطن دورَي2/3 أمامي مموّل مدفون -232 // 00:15: +564 أطراف أمامية/وجه داخلي سور // 00:00: +188 كوبنج سور // 22:30: +376 وجه خد داخلي (188x2) من هامش السقف 838->86 // 21:30: +376 غطاء قمة خد (188x2) ممولة بأحذية ركاب مدفونة -1500 مثلث // 20:45: خدّا دور3 في Low +116 quad ممولة بعارضة مقعد مواقف مدفونة داخل بلاطة الرصيف -300 مثلث // 20:15: خدّا دور2 في Low +116 quad ممولة بوجوه مدينة مدفونة  // 19:45: قوائم سور أدوار1-3 من 2 إلى 4 (+260 quad) // 18:45: سور1-3 مفتوح +260 وبطن دور4 +58 وخدّا2-3 وصدر5 محذوفان -278 // 18:30: +232 quad سور دور4 المفتوح (58x4 زيادة عن المصمت) // 17:30: بطن بلكونة دور>=2 الـlowDrop حُذف تمويلًا (كان 1148)
  assert.equal(city.stats.balconyLowDropQuads, 0); // 18:45: خدّا دور4 رجعا Low وخدّا2-3/صدر5 حُذفا تمويلًا فلا lowDrop بلكونة // 17:30: -249 بطن بلكونة محذوف أصلًا لا ساقط في Low // 17:00: صدر دور4 (58) رجع Low فرسّخ سوره العائم، chunkTris ثابت // 14:30: +188 شريط سور بلكونة أمامية <=4 في Low (كانت 960)
  assert.equal(city.stats.hiddenFaceBoxes, 1230); // 23:45: +138 شريحة شيش +36 سكة/قضيب قاع وجه+جانب/سطح // 17:30: +524 حشوة/فاصل/مقبض/عتبة مدخل (4/مدخل) // 16:00: +131 ضلفة مدخل وجه فقط موّلت إطارات جانبي دور3
  assert.equal(city.stats.hiddenFaceTrisSaved, 15766); // dv: +840 كشف بايات محلات مدفون كليًا // cn: +560 أسطح أعمدة/قوائم محلات مدفونة // cm: +280 وجه كشف بايات محلات مدفون داخل القائمة // 23:45: +1104 شرائح +216 سكك/قضيب +280 سطح إطار يافطة // 19:30: -262 وردة مقبض (+1 quad/مدخل) // 18:45: +262 سطح حزام رعي // 17:30: +3930 مدخل +262 بطن تاج // 16:30: +786 أسطح عمودي ركن/تاج فوق مغلّف الكاميرا (كان 6704)
  assert.equal(city.plan.colliders.filter(k =>
    ['pilaster', 'band', 'cap'].includes(k.kind)).length, 0);
  // حياة مدينة في trim: حارات بينية/عربيات كورنيش/فوط/أحواض بلا
  // draw calls جديدة (سقوف 71/49 فوق) ومثلثاتها 10/صندوق بلا قاع بالضبط،
  // ومصدّمات جديدة للأحواض فقط (الحارات ممر مفتوح والكورنيش/الشاطئ
  // محجوبان أصلًا).
  assert.ok(city.stats.sideStreets >= 55, `sideStreets ${city.stats.sideStreets}`);
  assert.equal(city.stats.sideStreetSegs, city.stats.sideStreets * 3);
  assert.equal(city.stats.sideStreetDropped, 0);
  assert.equal(city.stats.cornicheCarts, 13);
  assert.equal(city.stats.beachTowels, city.stats.umbrellas);
  assert.equal(city.stats.planterJambClearance, .09); // 18:00 حافة القصيص 9سم عن وجه قائم البوابة (المصدّم 4سم)
  assert.equal(city.stats.planterPotHeight, .34); // 18:15 قصيص .34م لا .50م
  assert.equal(city.stats.planterGreeneryVisible, .33); // 18:15 خضرة باينة .33م لا .17م، والقمة .85م ثابتة
  assert.ok(city.stats.sidewalkPlanters > 10,
    `planters ${city.stats.sidewalkPlanters}`);
  const planters = city.plan.colliders.filter(k => k.kind === 'planter');
  assert.equal(planters.length, city.stats.sidewalkPlanters);
  for (const k of planters) {
    assert.equal(k.top, .85);
    for (const s of plan.shopSpots)
      assert.ok(!(s.x > k.minX && s.x < k.maxX && s.z > k.minZ && s.z < k.maxZ),
        `planter over shop ${s.name}`);
    for (const c of plan.roadCenters) {
      assert.ok(k.maxX <= c - 7 || k.minX >= c + 7, 'planter on vertical road');
      assert.ok(k.maxZ <= c - 7 || k.minZ >= c + 7, 'planter on horizontal road');
    }
  }
  assert.equal(city.plan.colliders.filter(k =>
    ['side-alley', 'cart', 'towel'].includes(k.kind)).length, 0);
  // by: بصمة قواعد الـ100 يافطة ضد المصدّمات المبنية كلها
  // (874 = 404 plan + 470 أثناء البناء: قوائم بوابات/صناديق/
  // أحواض/نخل/أشجار...) لا مصدّمات الـplan بس؛ اختبار bx كان
  // أعمى عن الـ470 فعدّت 4 قواعد داخلة مصدّمات بناء.
  assert.ok(city.colliders.length > plan.colliders.length + 400,
    'مصدّمات البناء مش موجودة في الفحص');
  for (const sg of planStreetNameSigns()) {
    const foot = { minX: sg.x - sg.baseHalfX, maxX: sg.x + sg.baseHalfX,
      minZ: sg.z - sg.baseHalfZ, maxZ: sg.z + sg.baseHalfZ };
    for (const c of city.colliders)
      assert.ok(!rectsOverlap(foot, c),
        `بصمة قاعدة يافطة (${sg.x},${sg.z}) داخلة مصدّم بناء ${c.kind}`);
    // bz: هامش خلوص أدنى معلن .25م بين بصمة كل قاعدة
    // وأقرب مصدّم مبني (درجات مداخل ضمنها)؛ قبل bz كان
    // 14 قاعدة تحت .25م أضيقها .024م، وبعدها أضيق خلوص
    // في المدينة .26م فلا استثناءات.
    let nearest = 1e9;
    for (const c of city.colliders) {
      const dx = Math.max(c.minX - foot.maxX, foot.minX - c.maxX);
      const dz = Math.max(c.minZ - foot.maxZ, foot.minZ - c.maxZ);
      nearest = Math.min(nearest,
        dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz));
    }
    assert.ok(nearest >= .25,
      `خلوص قاعدة يافطة (${sg.x},${sg.z}) ${nearest.toFixed(3)}م تحت هامش .25م`);
    // ca: نفس هامش .25م ضد بلوكات البردورة/المنحدر كلها
    // بلا استثناء؛ قبل ca كانت قاعدة ركن البنزينة (52.4,48.8)
    // على .04م من البردورة في شريط صافيه .70م، وبعد القاعدة
    // النحيفة .18م والإزاحة لمركز الشريط بقى .26م.
    let nearestCurb = 1e9;
    for (const b of planAllStreetCurbs()) {
      const r = b.axis === 'v'
        ? { minX: b.x - b.width / 2, maxX: b.x + b.width / 2,
            minZ: b.z - b.len / 2, maxZ: b.z + b.len / 2 }
        : { minX: b.x - b.len / 2, maxX: b.x + b.len / 2,
            minZ: b.z - b.width / 2, maxZ: b.z + b.width / 2 };
      const dx = Math.max(r.minX - foot.maxX, foot.minX - r.maxX);
      const dz = Math.max(r.minZ - foot.maxZ, foot.minZ - r.maxZ);
      nearestCurb = Math.min(nearestCurb,
        dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz));
    }
    assert.ok(nearestCurb >= .25,
      `خلوص قاعدة يافطة (${sg.x},${sg.z}) من البردورة ${nearestCurb.toFixed(3)}م تحت هامش .25م`);
  }
  // الحارات البينية سطح quad بمثلثين فالمجموع لم يعد مضاعف 10.
  assert.ok(city.stats.cityLifeTris > 1200 && city.stats.cityLifeTris < 3000,
    `cityLifeTris ${city.stats.cityLifeTris}`);
  // حياة trim الإضافية: كلها صناديق في خلايا قائمة بصفر draw
  // calls (سقوف 63/38 فوق هي الحكم) وبلا مصدّمات من أنواعها؛
  // مقاعد الكورنيش صارت ظاهرة في Low لا detail.
  assert.equal(city.stats.cornicheFlags, 12);
  assert.equal(city.stats.seaBoats, 5);
  assert.equal(city.stats.lifeguardTowers, 3);
  assert.equal(city.stats.beachCabins, 4);
  assert.ok(city.stats.cornicheBenches >= 26,
    `benches ${city.stats.cornicheBenches}`);
  assert.ok(city.stats.laundryCloths > 50, `laundry ${city.stats.laundryCloths}`);
  assert.ok(city.stats.shopLanterns > 15, `lanterns ${city.stats.shopLanterns}`);
  assert.ok(city.stats.cornerPaving >= 8, `paving ${city.stats.cornerPaving}`); // 12 بلوكًا ركنهم فاضي فعلًا
  // بلاط الركن/دهان الرصيف سطح quad بمثلثين وقعدات القهوة صناديق.
  assert.equal(city.stats.trimLifeTris, 14666); // dy: +588 رصف لمسي وخدود (كان 14078 بعد dx)
  assert.equal(city.stats.volleyNets, 2);
  assert.equal(city.stats.laundryCloths, 73);
  assert.equal(city.stats.shopLanterns, 23);
  assert.equal(city.plan.colliders.filter(k =>
    ['boat', 'flag', 'lantern', 'laundry', 'paving', 'bench'].includes(k.kind)).length, 0);
  // إطارات الفتحات: أدوار الشارع في الأساسي (Low) وما فوقها
  // detail، فلا واجهة عارية عند مستوى العين في Low.
  // 17:30 نقد توحة seq1122: مدخل بمقبض وعتبة + زجاج مقسم
  assert.equal(city.stats.entranceDetailQuads, 1048); // 8 quads x131 مدخلًا (19:30 المقبض وردة+وجه+ساق وجهين)
  assert.equal(city.stats.entranceDetailTris, 2096);
  // 18:00 مقبض زعنفة T صريح لا داخل مجموع: 3 quads/مدخل ووجهه
  // عند بروز .11م وعمق مكشوف .075م أمام الحشوة.
  assert.equal(city.stats.entranceHandleQuads, plan.entrances.length * 4);
  assert.equal(city.stats.entranceHandleFrontN, .11);
  assert.equal(city.stats.entranceHandleFinDepth, .075);
  // 19:30 ساق وسطى قصيرة + وردة تثبيت على الحشوة (نقد توحة
  // seq1190)، وتمويل Low النظيف: 52 وجه معالم + قوس بوابات.
  assert.equal(city.stats.entranceHandleStemH, .14);
  assert.equal(city.stats.entranceHandleRosetteW, .14);
  assert.equal(city.stats.entranceHandleRosetteH, .5);
  assert.equal(city.stats.entranceHandleRosetteN, .04);
  assert.equal(city.stats.landmarkFaceQuads, 52);
  assert.equal(city.stats.gatewayArchSegs, city.stats.districtGateways * 7);
  // 58 صدر بلكونة دور4 أمامي في Low بعدّ صريح من الخطة بحدود
  // الشارع الرئيسي نفسها، لا دلتا عدّاد (نقد توحة seq1132).
  assert.equal(city.stats.balconyFloor4FrontLow, 58);
  assert.equal(city.stats.balconyFloor4FrontLow, plan.balconies.filter(bl => {
    const bb = plan.buildings[bl.building];
    return bl.faceKind === 'front' && bl.floor === 4 &&
      Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; }).length);
  // 18:45 سور مفتوح أدوار1-4 أمامي: دور4 58x5 quads (قضيب+4
  // قوائم) وأدوار1-3 130x3 (قضيب+قائمتان، حل أرخص مقاس)
  // وقمة 1.25م موحدة، بعدّ صريح من الخطة لا دلتا.
  assert.equal(city.stats.balconyRailOpenCount, 188);
  assert.equal(city.stats.balconyRailOpenCount, plan.balconies.filter(bl => {
    const bb = plan.buildings[bl.building];
    return bl.faceKind === 'front' && bl.floor >= 1 && bl.floor <= 4 &&
      Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; }).length);
  assert.equal(city.stats.balconyRailOpenQuads, 188 * 5); // 19:45: قضيب+4 قوائم موحدة أدوار1-4
  assert.equal(city.stats.balconyRailOpeningM, .624); // خمس فتحات (3.4-4x.07)/5
  assert.equal(city.stats.balconyRailPostW, .07);
  assert.equal(city.stats.balconyFloor4CheeksLow, 116);
  assert.equal(city.stats.balconyFloor2CheeksLow, 116); // 20:15: 58 بلكونة دور2 x خدّين في Low
  assert.equal(city.stats.balconyFloor3CheeksLow, 116); // 20:45: 58 بلكونة دور3 أمامية x خدّين في Low، ممولة بعارضة مدفونة -300
  assert.equal(city.stats.balconyFloor4UnderLow, 58);
  assert.equal(city.stats.balconyFloor23UnderLow, 116); // 00:30: 58+58 بطن دورَي2/3 أمامي في Low (+232 مموّل مدفون -232: جدار بحري -16 + أوتاد لسان -16 + خيوط شبكة -20 + زجاج جوانب مواقف -120 + معالم جوانب فقط -60)
  assert.equal(city.stats.balconyUnderFlushLow, 188); // 01:00: بطن أمامي أدوار1-4 ممتد صفر-المثلثات حتى الخدّين/الصدر فلا شق 12مم
  assert.equal(city.stats.balconyUnderHalfSpanM, 1.712);
  assert.equal(city.stats.balconyUnderDepthM, 1.362);
  assert.equal(city.stats.landmarkSideQuadBoxes, 30); // 00:30: 2 مظلة مستشفى + 6 أعمدة بوابات + 22 قائمة كوبري، سطحها مدفون
  assert.equal(city.stats.balconyRailTopM, 1.25);
  // 21:15 (توحة seq1282): قمة الخد = قمة السور 1.25 فلا فراغ
  // جانبي .30م، ودرجة دهانه .70 لفصله عن الحائط، ونصف امتداد
  // القضيب 1.712 = مستوي الخد فلا قصر 12مم ولا تجاوز.
  assert.equal(city.stats.balconyCheekTopM, 1.25);
  assert.equal(city.stats.balconyCheekShade, .58); // 21:45 فصل أوضح عن الحائط
  assert.equal(city.stats.balconyRailHalfSpanM, 1.712);
  // 21:30 غطاء قمة خد .12م للداخل على 188 بلكونة أمامية
  // أدوار1-4 x خدّين = 376 quad، بعدّ صريح من الخطة، ممول
  // بأحذية ركاب مدفونة داخل بلاطة الرصيف (-1500 مثلث).
  assert.equal(city.stats.balconyCheekCapW, .12);
  assert.equal(city.stats.balconyCheekCapsLow, 376);
  assert.equal(city.stats.balconyCheekCapsLow, plan.balconies.filter(bl => {
    const bb = plan.buildings[bl.building];
    return bl.faceKind === 'front' && bl.floor >= 1 && bl.floor <= 4 &&
      Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; }).length * 2);
  // 22:30 (توحة seq1345): وجه الخد الداخلي عند +-1.592 على
  // 188 بلكونة أمامية أدوار1-4 x خدّين = 376 quad/+752 مثلث،
  // بعدّ صريح من الخطة، والميزانية تحت سقف 121000 بلا رفع.
  assert.equal(city.stats.balconyCheekInnerU, 1.592);
  assert.equal(city.stats.balconyCheekInnerLow, 376);
  assert.equal(city.stats.balconyCheekInnerLow, plan.balconies.filter(bl => {
    const bb = plan.buildings[bl.building];
    return bl.faceKind === 'front' && bl.floor >= 1 && bl.floor <= 4 &&
      Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; }).length * 2);
  assert.equal(city.stats.balconyCheekInnerLow,
    city.stats.balconyCheekCapsLow); // وجه داخلي لكل غطاء
  // cb: بايات ركن x=-60 ‏16 quad/+32 مثلثًا في openingQuads
  // القائم (+0 draws) فchunkTris 120918<-120950، هامش 50
  // تحت سقف 121000 الثابت بلا رفعه.
  // cc: مقطع ثانٍ x=-60 z73.5..106.5 (+16 quad/+32 مثلثًا)
  // فchunkTris 120950<-120982، هامش 18 تحت سقف 121000 الثابت.
  // cd: تمويل مدفون -180 (حافة سقف موقف + ظهر إعلان + ظهر
  // لوحة اسم، 3x30 صندوقًا) و4 مقاطع بايات جديدة +128
  // فchunkTris 120982-52=120930، هامش 70 تحت سقف 121000.
  // ce: تمويل مدفون -120 (ظهور صفراء لافتات المطب داخل
  // الحمراء، 60 شريحة) و5 مقاطع بايات جديدة +160
  // فchunkTris 120930+40=120970، هامش 30 تحت سقف 121000.
  // cf: إكمال المقاطع الرأسية الـ20 (9 جديدة +288) وقصّ
  // 3 بايات جهة البنزينة الغربية (-6) فالصافي +282.
  // cg: 15 مقطعًا عرضيًا جديدًا (z=-120/-60/0 كاملة)
  // +180 بايًا/+480 مثلثًا مموّلة بوجوه نهايات مطبات
  // داخلية مدفونة -416 (208 وجوه بين وحدات متلاصقة).
  // ch: z=120 كامل +60 بايًا/+160 مثلثًا مموّلة بحفر
  // شبكات تصريف سطحية -192 (24x8) فالصافي -32.
  // ci: 32 عربية مركونة في بايات حقيقية، 32 مثلثًا/عربية
  // مموّلة بتسطيح صناديق الصرف -1056، ومصدّم لكل عربية
  // داخل بايها فصافي السير 9.6م كما هو.
  assert.equal(planParkedCars().length, 40);
  assert.equal(city.stats.parkedCars, 40);
  assert.equal(city.stats.parkedCarTris, 40 * 130); // de: +قائما A/C هندسيان 8/عربية فوق dd
  // cp (توحة seq1557/1558): كل مقبض داخل بابه وحافته
  // الخلفية 2سم قدام فاصل الباب الخلفي (قائم النص
  // للباب الأمامي والقائم الخلفي للخلفي)، وذراع المراية
  // يتداخل 5سم جوه وجه الكابينة +-.79 بدل وصلة طرفية.
  // نقل quads موجودة فقط: مثلثات/رسم ثابتان.
  assert.deepEqual(city.stats.parkedDoorSeamA, [.72, -.12, -.98]);
  assert.deepEqual(city.stats.parkedHandleA, [.01, -.85]);
  const [seamF, seamB, seamR] = city.stats.parkedDoorSeamA;
  const [handleF, handleR] = city.stats.parkedHandleA;
  assert.ok(handleF - .11 > seamB && handleF + .11 < seamF,
    'مقبض أمامي داخل بابه');
  assert.ok(Math.abs((handleF - .11) - seamB - .02) < 1e-9,
    'مقبض أمامي عند قائم النص');
  assert.ok(handleR - .11 > seamR && handleR + .11 < seamB,
    'مقبض خلفي داخل بابه');
  assert.ok(Math.abs((handleR - .11) - seamR - .02) < 1e-9,
    'مقبض خلفي عند القائم الخلفي');
  assert.equal(city.stats.parkedMirrorArmInner, .74);
  assert.equal(city.stats.parkedMirrorArmOuter, .90);
  // cq (توحة seq1570): مراية .16x.22م مركز o=+-.95
  // (حافة .87-1.03 بره الكابينة .79 والجسم .875 وظل
  // الأرض .98) y .93-1.15، ذراع أسمك .09م يتداخل 3سم
  // جوه حافتها الداخلية؛ نقل quads فقط صفر مثلثات.
  assert.equal(city.stats.parkedMirrorO, .95);
  assert.equal(city.stats.parkedMirrorW, .16);
  assert.equal(city.stats.parkedMirrorH, .22);
  assert.deepEqual(city.stats.parkedMirrorY, [.93, 1.15]);
  assert.deepEqual(city.stats.parkedMirrorArmY, [.995, 1.085]);
  assert.ok(Math.abs(city.stats.parkedMirrorY[1] -
    city.stats.parkedMirrorY[0] - city.stats.parkedMirrorH) < 1e-9);
  assert.ok(city.stats.parkedMirrorO - city.stats.parkedMirrorW / 2 > .79,
    'حافة مراية داخلية بره وجه الكابينة');
  assert.ok(city.stats.parkedMirrorO + city.stats.parkedMirrorW / 2 > .98,
    'طرف مراية بره ظل الأرض');
  assert.ok(Math.abs(city.stats.parkedMirrorArmOuter -
    (city.stats.parkedMirrorO - city.stats.parkedMirrorW / 2) - .03) < 1e-9,
    'ذراع متداخل 3سم جوه المراية');
  assert.ok(Math.abs(.79 - city.stats.parkedMirrorArmInner - .05) < 1e-9,
    'ذراع مراية متداخل 5سم جوه الكابينة');
  // cr (توحة seq1578): هيكل مراية بإطار 2.2سم من خلية أطلس
  // (3,1) على نفس الـquad، وذراع شبه منحرف قاعدته عند
  // الكابينة .20م تضيق ل.09م عند المراية ولوحة تثبيته
  // بمساميرها بره وجه الكابينة .79؛ صفر مثلثات جديدة.
  assert.equal(city.stats.parkedMirrorRimM, .022);
  assert.deepEqual(city.stats.parkedMirrorArmBaseY, [.94, 1.14]);
  assert.deepEqual(city.stats.parkedMirrorUv,
    [195 / 256, 46 / 256, 253 / 256, 126 / 256]);
  assert.deepEqual(city.stats.parkedMirrorArmUv,
    [193 / 256, 3 / 256, 255 / 256, 39 / 256]);
  assert.ok(Math.abs((city.stats.parkedMirrorArmBaseY[1] -
    city.stats.parkedMirrorArmBaseY[0]) - .20) < 1e-9,
    'قاعدة ذراع المراية .20م عند الكابينة');
  assert.ok(city.stats.parkedMirrorArmBaseY[0] <
    city.stats.parkedMirrorArmY[0] &&
    city.stats.parkedMirrorArmBaseY[1] >
    city.stats.parkedMirrorArmY[1], 'قاعدة أوسع من طرف الذراع');
  // مسمار القاعدة (canvas x=27 من عينة 1..63) عند o≈.807
  // وحافة لوحتها (x=36) عند o≈.830: الاتنين بره الكابينة .79
  const armSpan = city.stats.parkedMirrorArmOuter -
    city.stats.parkedMirrorArmInner;
  assert.ok(city.stats.parkedMirrorArmInner + 26 / 62 * armSpan > .79,
    'مسامير قاعدة المراية بره وجه الكابينة');
  assert.ok(Math.abs(city.stats.parkedMirrorArmInner +
    35 / 62 * armSpan - .83) < .001, 'حافة لوحة القاعدة عند .83');
  // cs (نقد توحة seq1594): لوحتا مقدمة/مؤخرة 1.60م بأرقام
  // وفوانيس خلفية حمراء من أطلس (0,0)، خط عتبة تحت البابين،
  // جنط وزجاج كابينة بقائم؛ صافي -4 مثلثات/عربية.
  // ct (seq1602): لوحة أضيق/أقصر بمحيط فاتح وإكصدام مميز،
  // ولوحة أرقام .62x.14م بـ4 تنويعات «مصر» على 40 عربية.
  assert.equal(city.stats.parkedPanelW, 1.52);
  assert.deepEqual(city.stats.parkedPanelY, [.32, .75]);
  assert.ok(city.stats.parkedPanelW < 1.75, 'محيط لا ياكل عرض الجسم');
  assert.equal(city.stats.parkedPlateW, .62);
  assert.deepEqual(city.stats.parkedPlateY, [.395, .535]); // cw قمتها عند فصل الشريط
  assert.ok(city.stats.parkedPlateY[0] > city.stats.parkedPanelY[0] &&
    city.stats.parkedPlateY[1] < city.stats.parkedPanelY[1],
    'لوحة الأرقام جوه اللوحة فوق الإكصدام');
  // df: نمرة مصرية: 3 أرقام + 3 حروف عربية منفصلة لكل تنويعة
  assert.deepEqual(city.stats.parkedPlateDigits,
    ['731', '208', '964', '517']);
  assert.equal(new Set(city.stats.parkedPlateDigits).size, 4);
  assert.deepEqual(city.stats.parkedPlateLetters,
    [['ن', 'ص', 'ر'], ['ق', 'ا', 'ه'], ['س', 'ي', 'ف'], ['ع', 'ي', 'ن']]);
  for (const letters of city.stats.parkedPlateLetters) {
    assert.equal(letters.length, 3);
    for (const ch of letters) assert.match(ch, /^[\u0621-\u064A]$/); }
  // df: 14/40 عربية كانت نمرتها معكوسة (P لا يعكس o) فقلب u شرطي
  assert.equal(city.stats.parkedPlateUvFlips, 14);
  // cw (نقد توحة seq1628): الفوانيس انفصلت في شريط علوي
  // غير مصبوغ فالصبغة رجعت أقوى (.30+.70) والمحيط شبه
  // أبيض في الأطلس: البيضا بيضا والسودا داكنة والزرقا زرقا
  assert.equal(city.stats.parkedPanelTintBase, .30);
  assert.equal(city.stats.parkedPanelTintMix, .70);
  assert.deepEqual(city.stats.parkedLampBandY, [.535, .75]);
  assert.deepEqual(city.stats.parkedSurroundY, [.32, .535]);
  assert.equal(city.stats.parkedLampBandY[0],
    city.stats.parkedSurroundY[1], 'فصل الشريط بلا فجوة');
  assert.equal(city.stats.parkedPlateY[1],
    city.stats.parkedLampBandY[0], 'قمة اللوحة عند خط الفصل');
  assert.ok(city.stats.parkedBumperTopY > city.stats.parkedPlateY[0] &&
    city.stats.parkedBumperTopY < city.stats.parkedPlateY[1],
    'قمة الإكصدام خلف لوحة الأرقام');
  // db (seq1686): اللوحة غائرة لا بارزة: قدام المحيط 1سم
  // وورا وش الفوانيس 1سم وورا حافة الإكصدام 3سم، بإطار
  // غائر داكن أعرض منها في الأطلس
  assert.equal(city.stats.parkedPlateA, 2.125);
  assert.equal(city.stats.parkedPlateBackingA, 2.115);
  assert.ok(Math.abs(city.stats.parkedPlateA -
    city.stats.parkedPlateBackingA - .01) < 1e-9, 'اللوحة 1سم قدام المحيط');
  assert.ok(Math.abs(city.stats.parkedLampFaceA -
    city.stats.parkedPlateA - .01) < 1e-9, 'اللوحة غائرة 1سم ورا الفوانيس');
  assert.ok(Math.abs(city.stats.parkedBumperLedgeA -
    city.stats.parkedPlateA - .03) < 1e-9, 'اللوحة غائرة 3سم ورا الإكصدام');
  assert.ok(city.stats.parkedPlateRecessPx / 60 * city.stats.parkedPanelW >
    city.stats.parkedPlateW + .2, 'إطار الغائر أعرض من اللوحة فيُقرأ حولها');
  // db: قوائم كابينة عريضة في الأطلس تفصل الشبابيك
  assert.equal(city.stats.parkedCabPillarPx, 5);
  assert.equal(city.stats.parkedCabEndPillarPx, 7);
  assert.ok(city.stats.parkedCabPillarPx / 60 * 2.0 > .15,
    'قائم B الجانبي أعرض من 15سم فيُقرأ من بعيد');
  assert.ok(Math.abs(city.stats.parkedBumperLedgeA - 2.115 - .04) < 1e-9,
    'وجه الإكصدام العلوي يبرز 4سم');
  // dc: فتحة .70م في حافة الإكصدام فوق اللوحة (.62م) فلا
  // حجب من فوق، مموّلة حذف رجوع الفوانيس السفلي، صافي صفر
  assert.equal(city.stats.parkedBumperNotchHalfW, .35);
  assert.ok(city.stats.parkedBumperNotchHalfW * 2 >
    city.stats.parkedPlateW, 'فتحة الإكصدام أعرض من اللوحة');
  assert.ok(Math.abs(city.stats.parkedBumperNotchHalfW -
    city.stats.parkedPlateW / 2 - .04) < 1e-9, 'خلوص 4سم/جانب');
  assert.equal(city.stats.parkedLampBottomReturns, 0);
  assert.equal(city.stats.parkedCarTris, 5200,
    'de: +8 قائما A/C/عربية فوق dd');
  // dd: قائم B بارز قدام زجاج الكابينة عند فاصل البابين،
  // مموّل دعامات سقف مواقف quads بلا وجهي نهاية مدفونين
  assert.equal(city.stats.parkedBPillarA, -.12);
  assert.equal(city.stats.parkedBPillarHalfW, .04);
  assert.ok(Math.abs(city.stats.parkedBPillarO - .79 - .008) < 1e-9,
    'قائم B بارز 8مم قدام وجه الزجاج');
  assert.deepEqual(city.stats.parkedBPillarY, [.82, 1.32]);
  assert.equal(city.stats.busStopBraceQuadBoxes, 120);
  // de: قائما A/C بارزان 8مم قدام الزجاج الجانبي كقائم B،
  // A ‏.10م منطبق على حافة الكابينة الأمامية a=.9 وC ‏.14م
  // منطبق على الخلفية a=-1.1، مموّلان سطوح قوائم إطار زجاج
  // ظهر المواقف -300 فالصافي +20 تحت السقف الثابت
  assert.equal(city.stats.parkedAPillarA, .85);
  assert.equal(city.stats.parkedAPillarHalfW, .05);
  assert.ok(Math.abs(city.stats.parkedAPillarA +
    city.stats.parkedAPillarHalfW - .9) < 1e-9,
    'قاعدة قائم A تنتهي عند حافة الكابينة الأمامية');
  // dg: قائم A مائل كميل البربريز، قمته راجعة .30م عن
  // قاعدته وتحت لوح السقف، بنفس quad فصفر مثلثات جديدة
  assert.equal(city.stats.parkedAPillarTopA, .55);
  assert.equal(city.stats.parkedAPillarRake, .30);
  assert.ok(Math.abs(city.stats.parkedAPillarA -
    city.stats.parkedAPillarTopA -
    city.stats.parkedAPillarRake) < 1e-9, 'ميل A ‏.30م');
  assert.ok(city.stats.parkedAPillarTopA +
    city.stats.parkedAPillarHalfW < .975,
    'قمة A تحت لوح السقف');
  assert.equal(city.stats.parkedCPillarA, -1.03);
  assert.equal(city.stats.parkedCPillarHalfW, .07);
  assert.ok(Math.abs(city.stats.parkedCPillarA -
    city.stats.parkedCPillarHalfW + 1.1) < 1e-9,
    'قائم C يبدأ عند حافة الكابينة الخلفية');
  assert.ok(city.stats.parkedCPillarHalfW >
    city.stats.parkedAPillarHalfW, 'قائم C أعرض من A');
  assert.ok(Math.abs(city.stats.parkedLampFaceA - 2.115 - .02) < 1e-9,
    'cz: وش شريط الفوانيس يبرز 2سم بحواف رجوع بلون الجسم');
  const tints = PARKED_CAR_COLORS.map(hex => parkedPanelTint(
    [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255]));
  assert.equal(new Set(tints.map(t => t.join(','))).size,
    PARKED_CAR_COLORS.length, 'صبغة مميزة لكل لون جسم');
  for (const t of tints) for (const c of t)
    assert.ok(c >= .30 && c <= 1, `صبغة ${c} بره [.30,1]`);
  assert.ok(tints[3][0] > tints[3][1] + .15, 'الأحمر يقرأ أحمر');
  assert.ok(tints[4][2] > tints[4][0] + .15, 'الأزرق يقرأ أزرق');
  assert.ok(Math.max(...tints[2]) < .65, 'الأسود يفضل داكنًا مقروء الفوانيس');
  // cw: الإشارة في الشريط غير المصبوغ فلونها #ff8f00
  // الصافي على الزرقا كما هو بلا ضرب في صبغة الجسم
  const ind = [1, 143 / 255, 0];
  assert.ok(ind[0] > ind[1] + .15, `إشارة الزرقا زيتونية ${ind}`);
  assert.ok(tints[0].every(c => c > .9), 'محيط البيضا أبيض لا رمادي');
  assert.ok(Math.max(...tints[2]) < .45, 'محيط السودا داكن لا رمادي');
  assert.equal(city.stats.parkedPlateUv.length, 4);
  assert.equal(new Set(city.stats.parkedPlateUv.map(
    u => u.join(','))).size, 4, '4 شرائط أطلس مختلفة');
  for (const u of city.stats.parkedPlateUv) {
    assert.ok(Math.abs((u[2] - u[0]) - 30 / 256) < 1e-9);
    assert.ok(Math.abs((u[3] - u[1]) - 10 / 256) < 1e-9); }
  assert.ok(city.stats.chunkTris <= 120976 &&
    121000 - city.stats.chunkTris >= 24, 'هامش da تحت السقف الثابت');
  assert.equal(city.stats.parkedArchO, .892);
  assert.deepEqual(city.stats.parkedArchTopY, [.62, .70]);
  assert.deepEqual(city.stats.parkedArchLegY, [.22, .62]);
  assert.deepEqual(city.stats.parkedRearLampUv,
    [2 / 256, 244 / 256, 62 / 256, 253 / 256]);
  assert.deepEqual(city.stats.parkedFrontLampUv,
    [2 / 256, 222 / 256, 62 / 256, 231 / 256]);
  assert.deepEqual(city.stats.parkedRearSurroundUv,
    [2 / 256, 235 / 256, 62 / 256, 244 / 256]);
  assert.deepEqual(city.stats.parkedFrontSurroundUv,
    [2 / 256, 213 / 256, 62 / 256, 222 / 256]);
  assert.deepEqual(city.stats.parkedSillA, [-.98, .72]);
  assert.deepEqual(city.stats.parkedSillY, [.29, .35]);
  assert.ok(city.stats.parkedSillA[0] >= seamR &&
    city.stats.parkedSillA[1] <= seamF, 'عتبة تحت البابين بين الفاصلين');
  assert.ok(city.stats.parkedSillY[1] < .70, 'عتبة تحت المقابض');
  assert.deepEqual(city.stats.parkedWheelUv,
    [36 / 256, 186 / 256, 60 / 256, 210 / 256]);
  assert.deepEqual(city.stats.parkedCabSideUv,
    [2 / 256, 162 / 256, 62 / 256, 180 / 256]);
  assert.deepEqual(city.stats.parkedCabEndUv,
    [2 / 256, 140 / 256, 62 / 256, 158 / 256]);
  assert.equal(city.stats.drawCalls, 61);
  assert.equal(city.plan.colliders.filter(
    c => c.kind === 'parked-car').length, 40);
  for (const car of planParkedCars()) {
    assert.ok(Math.abs(car.off) + car.width / 2 <= 7.0);
    assert.ok(Math.abs(car.off) - car.width / 2 >= 4.8);
  }
  assert.equal(city.stats.parkingBays, 477);
  assert.equal(city.stats.parkingBayQuads, 637);
  assert.equal(city.stats.parkingBayTris, 1274);
  assert.equal(city.stats.speedBumpBuriedEnds, 208);
  assert.equal(city.stats.speedBumpTris, 66 * 20 - 416);
  assert.equal(city.stats.bumpSignQuadBoxes, 100); // cl: +20 عمود جوانب
  assert.equal(city.stats.bumpSignTris, 180 * 10 - 200);
  assert.equal(city.stats.streetNameQuadBoxes, 100); // cl: أعمدة لافتات جوانب -200
  // 00:00 كوبنج سور +376 مموّلًا بظهر إطارات زجاج مواقف
  // مدفون -480 فوق رأس ce ‏120970 فالصافي 120866، هامش
  // 134 تحت سقف 121000 الثابت بلا رفعه.
  // 23:45 شيش سماح بأمر سيف seq1418: شرائح 15/9->30/17
  // +276 مثلثًا، مموّلة 216 سكك/قضيب قاع الشيش و280 سطح
  // قضيب إطار اليافطة السفلي فصافي -220 وchunkTris 120646،
  // هامش 354 تحت سقف 121000 الثابت بلا رفعه.
  // cf فوق رأس سماح 120646: +282 صافي بايات فالسقف
  // الداخلي 120928 (هامش 72 تحت 121000 الثابت بلا رفعه).
  // 00:15 فوق cf: أطراف/وجه داخلي سور +1128 مموّلة
  // كليًا بوجوه مدفونة -1128 فchunkTris ثابت 120928.
  // cg فوق cf: -416 تمويل مطبات +480 بايات عرضية
  // فchunkTris 120992 بهامش 8 تحت سقف 121000 الثابت.
  // ch فوق cg: -192 تمويل حفر شبكات +160 بايات z=120
  // فchunkTris 120960 بهامش 40 تحت سقف 121000 الثابت.
  // 00:30 فوق ch: بطن دورَي2/3 +232 مموّل مدفون -232
  // فchunkTris ثابت 120960 بهامش 40 بلا رفع السقف.
  // cl: لوحات أمامية+مرايات +240 مموّلة جوانب أعمدة
  // لافتات شوارع -200 ومطبات -40 فchunkTris ثابت 120976.
  // cm: وجه أمامي للمركونة +320 (كشافان/شبكة/إكصدام x40)
  // مموّل كشف بايات مدفون -280 وسطح كابينة مدفون -80
  // فالصافي -40 وchunkTris 120936 بهامش 64 بلا رفع السقف.
  // cn: أذرع مرايات ومقابض أبواب مركونة +480 مموّلة أسطح
  // عمودي وقوائم واجهات محلات مدفونة تحت العتب/الحزام
  // -560 فالصافي -80 وchunkTris 120856 بهامش 144.
  assert.ok(city.stats.chunkTris <= 120976,
    `chunkTris ${city.stats.chunkTris} فوق 120976 بعد co`);
  // 22:45 (توحة seq1345): إطار باب بلكونة الشريط الأمامي
  // أدوار2-4 منقول detail->Low (174) + مقبض هندسي أدوار1-4
  // (188)، بعدّ صريح من الخطة، مموّلًا بوجوه مواقف مدفونة
  // محوّلة 360 صندوقًا -720 مثلثًا فصافي chunk +4 والهامش
  // 82 تحت سقف 121000 بلا رفع.
  const stripDoors = plan.openings.filter(o => {
    const bb = plan.buildings[o.building];
    return o.kind === 'door' && o.faceKind === 'front' &&
      o.floor >= 1 && o.floor <= 4 &&
      Math.abs(bb.x) <= 41 && Math.abs(bb.z) <= 101; });
  assert.equal(stripDoors.length, 188);
  assert.equal(city.stats.balconyDoorHandlesLow, 188);
  assert.equal(city.stats.balconyDoorHandlesLow, stripDoors.length);
  assert.equal(city.stats.balconyDoorFrameMovedLow, 174);
  assert.equal(city.stats.balconyDoorFrameMovedLow,
    stripDoors.filter(o => o.floor >= 2).length);
  assert.equal(city.stats.busStopSideQuadBoxes, 1695); // ds: -150 عين راكب صارت وجهًا أماميًا مسطحًا تمويلًا لبردورة الكورنيش
  assert.equal(city.stats.busStopFrontQuadBoxes, 150); // ds: عيون مسطحة -900 مثلث
  assert.equal(city.stats.busStopEndQuadBoxes, 540); // dm: +30 لوحة اسم طرفان+سطح (أمامي مدفون خلف وجه الأطلس)
  // di: علم اقتراب مزدوج الوجه أكبر (1.30م ناحية الطريق،
  // ارتفاع .58م) بشريط أبيض على وجه الاقتراب ووجه مغادرة
  // كامل بلون الخط: 3 quads/موقف = 180 مثلثًا بدل 60
  // فالصافي +120 من هامش dh، وchunk 120856->120976 بهامش
  // 24 تحت سقف 121000 الثابت وصفر draws وبلا حذف هندسة
  assert.equal(city.stats.busStopApproachFlags, 30);
  assert.equal(city.stats.busStopFbQuadBoxes, 30); // dn: زجاج ظهر أمامي+خلفي (سطحه مدفون تحت العارضة/السقف)
  assert.equal(city.stats.busStopTris,
    city.stats.busStopBoxes * 10 - 1695 * 2 - 540 * 4 - 30 * 2 - 150 * 8 + 30 * 8 + 150 * 2); // ds: عيون مسطحة -900 تموّل بردورة كورنيش +504
  assert.equal(city.stats.busPoleSignW, 1.60); // do seq1811
  assert.equal(city.stats.busPoleSignH, 1.30);
  assert.equal(city.stats.busRoutePanelW, 1.52); // do: لوحة خط وشريط اسم 1520مم
  assert.equal(city.stats.busNameBandW, city.stats.busRoutePanelW);
  assert.equal(city.stats.busRoutePanelH, .888); // dq: لوحة خط888 بدل912 لتمويل الوجهة
  assert.equal(city.stats.busNameBandH, .212); // dq: شريط اسم212 (UV 52px) حروفه ثابتة
  assert.equal(city.stats.busSignRoofGap, .15); // do: فجوة150مم عن ركن السقف (كانت ركوب300مم)
  assert.equal(city.stats.busNameGlyphH, .188); // dq: حروف اسم187.5مم محفوظة رغم قص UV
  assert.equal(city.stats.busPoleCapW, .24); assert.equal(city.stats.busPoleCapD, .16); // dp: غطاء240x160 بروز50مم/جهة حول عمود140x60
  assert.equal(city.stats.busPoleCapUndersideY, 3.93); // بطن سفلي مرسوم تحت السطح3.98
  assert.equal(city.stats.busPoleCapSkirtH, .05); // حافة تنقيط رأسية50مم بالأوجه الأربعة
  assert.equal(city.stats.busPoleCapQuads, 150); // 5 quads إضافية x30 موقفًا
  assert.equal(city.stats.busDestStripH, .132); // dq: شريط وجهة مستقل132مم (2.71x من48.75)
  assert.ok(city.stats.busDestTextH > .095 && city.stats.busDestTextH < .097 &&
    city.stats.busDestTextH > 2 * .0446875); // dq: نص وجهة96مم أكثر من ضعف44.7
  assert.equal(city.stats.busPoleCapY, 3.98); // do: فوق يافطة3.86
  // dk: يافطة عمود الموقف بقت رمز أتوبيس + «موقف» على وجهيها
  // من خلية أطلس blade 7 الفاضية (60 وجهًا في signsMesh
  // +120 مثلثًا كليًا، برّه عدّ chunk كوجوه أسماء المحطات)
  // مموّلة بتحويل صندوقها الأزرق لوجهين (-180 chunk) فصافي
  // المثلثات الكلي -60 وchunk بهامش 204 تحت سقف 121000
  // الثابت وصفر draws.
  assert.equal(city.stats.busPoleSignFaces, 120); // dq: +30 وجه وجهة على وجه المظلة (90+30)
  assert.equal(city.stats.chunkTris, 120938, // dy: رصف لمسي وخدود +588 من هامش dx ‏650
    'ea: بايات/فواصل ممشى instances في mesh الرصيف، chunkTris ثابت هامش62 تحت سقف121000، صفر draws');
  assert.equal(city.stats.drawCalls, 61);
  // 23:15 (توحة seq1374): كوبنج أفقي .07م على قمة سور
  // بلكونات الشريط الأمامي أدوار1-4 (188 quad/+376) مموّلًا
  // بظهر إطارات زجاج مواقف مدفون داخل لوح الظهر (240
  // صندوقًا/-480) فصافي chunk -104 والهامش 134 تحت سقف
  // 121000 بلا رفع وصفر draws.
  assert.equal(city.stats.balconyRailCopingLow, 188);
  assert.equal(city.stats.balconyRailCopingLow,
    city.stats.balconyRailOpenCount);
  assert.equal(city.stats.busStopGlassFrameQuadBoxes, 240); // (5 قوائم+3 عوارض) x30
  // 00:15: شريطا طرف أمامي .12x.22م أدوار1-3 و.12x.23م
  // دور4 (376 quad/+752) ووجه داخلي رأسي لقضيب السور
  // عند rn-.07 (188 quad/+376) لبلكونات الشريط الـ188،
  // مموّلة بوجوه مدفونة: رقاب/شعر خلفي/عيون/سيقان/شنط
  // ركاب مواقف ومسامير حزام لوحة الاسم (510 صناديق
  // /-1020) وواجهة طاولة عرض محل (54/-108) فالمجموع
  // -1128 وصافي chunk صفر والهامش 72 تحت سقف 121000 بلا
  // رفع وصفر draws. الكوبنج قُصّ عند +-1.592 صفر مثلثات
  // فلا تداخل مستوٍ مع غطاء قمة الخد عند الركنين.
  assert.equal(city.stats.balconyRailEndStripLow, 376);
  assert.equal(city.stats.balconyRailEndStripLow,
    city.stats.balconyRailOpenCount * 2);
  assert.equal(city.stats.balconyRailInnerLow, 188);
  assert.equal(city.stats.balconyRailInnerLow,
    city.stats.balconyRailOpenCount);
  assert.equal(city.stats.balconyRailPosts, 4);
  assert.equal(city.stats.glassPatternQuads, 12245); // كل فتحة بخلية نمط
  assert.equal(city.stats.windowAtlasPx, '256x256');
  assert.equal(city.stats.openingFrameLow, 4000); // 22:45: +174 إطار باب بلكونة شريط أدوار2-4 نقلًا من detail // 16:00: +393 جانبي دور3؛ 16:15: +375 دور4؛ 16:30: +327 دور5 كاملًا في Low (توحة seq1043/1008)
  assert.equal(city.stats.openingFrameDetail, 3936); // 22:45: -174 نقلًا للأساسي لا نسخًا // 16:30: -327 نقلًا للأساسي لا نسخًا
  assert.ok(city.stats.streetTrees >= 60, `streetTrees ${city.stats.streetTrees}`);
  assert.deepEqual(Object.keys(city.stats.streetTreeSpecies).sort(), ['ficus', 'jacaranda', 'poinciana']);
  assert.equal(city.stats.streetTreeTris, city.stats.streetTrees * 30);
  assert.ok(city.stats.lowDropOffsetTris > 0, `offset ${city.stats.lowDropOffsetTris}`);
  assert.equal(city.plan.colliders.filter(k => k.kind === 'tree').length, city.stats.streetTrees);
  // LOD الفتحات الداخلية: زجاج ظهر/جار فوق الدور الثاني في detail
  // (يختفي Low ويرجع medium/high)، والمضاء يفضل في الأساسي.
  assert.ok(city.stats.openingInnerDetail > 2000,
    `innerDetail ${city.stats.openingInnerDetail}`);
  // حياة كورنيش/شاطئ/ميدان في trim: حوامل عجل وشبكتا طائرة
  // ونفاثات نافورة، بلا مصدّمات جديدة (مناطق محجوبة أصلًا).
  assert.equal(city.stats.bikeRacks, 7);
  assert.equal(city.stats.volleyNets, 2);
  assert.equal(city.stats.fountainJets, 8);
  assert.equal(city.plan.colliders.filter(k =>
    ['bike-rack', 'volley', 'jet'].includes(k.kind)).length, 0);
  // حياة night10 في trim: صنارات كورنيش وأحواض ورد درابزين
  // ودهان حافة رصيف الشارع الرئيسي، بلا مصدّمات جديدة.
  assert.equal(city.stats.fishingRods, 7);
  assert.equal(city.stats.railingPlanters, 10);
  assert.equal(city.stats.curbPaintSegs, 2772); // ds: 2520 كل الشوارع (ba) +126 كورنيش جنوبية
  assert.equal(city.stats.curbBlocks, 3036); // ds: +252 منحدر تقاطع (240+12 كورنيش)
  assert.equal(city.stats.curbRampBlocks, 264); // ds: +12 منحدر كورنيش
  assert.equal(city.stats.curbTris, 11136); // ds: +504 بردورة كورنيش جنوبية
  // ds: بردورة كورنيش z=-180 جهة جنوبية فقط أصفر/أسود،
  // 138 بلوكًا/126 مدهونة، فجوات عند كل تقاطع رأسي، وبلا
  // بلوك في فم تقاطع؛ التمويل عيون ركاب مسطحة -900 فالهامش
  // يكبر والسقف 121000 ثابت لا يُرفع.
  assert.equal(city.stats.cornicheCurbBlocks, 138);
  assert.equal(city.stats.cornicheCurbPaintSegs, 126);
  assert.equal(city.stats.cornicheSeaCurbBlocks, 138); // dt
  assert.equal(city.stats.cornicheSeaCurbPaintSegs, 126);
  {
    const sc = planCornicheSeaCurbs();
    assert.equal(sc.length, 138);
    assert.ok(sc.every(b => b.axis === 'h' && b.center === -180 && b.side === -1));
    assert.ok(sc.every(b => Math.abs(b.z + 187.14) < 1e-9 && b.width === .3));
    const sp = sc.filter(b => b.kind === 'paint');
    assert.equal(sp.length, 126);
    assert.ok(sp.every(b => b.top === .56 && (b.paint === 'yellow' || b.paint === 'black')));
    assert.equal(sp.filter(b => b.paint === 'yellow').length, 63);
    assert.equal(sp.filter(b => b.paint === 'black').length, 63);
    for (const b of sp) for (const c of [-180,-120,-60,0,60,120,180])
      assert.ok(Math.abs(b.x - c) >= 9, `بلوك بحري في فم تقاطع ${b.x}/${c}`);
  }
  // du/dw: أغطية نهايات بردورة الكورنيش عند أفواه
  // التقاطعات (12/جهة) + 12 بولاردًا أسود بشريط أبيض
  // وظل تماس عند 6 أفواه (لا أوسط في ممر العبور ولا
  // بولاردات عند فم الرصيف x=-60، dw ملاحظة توحة
  // seq1920)، مموّلة أصلًا بجانبي عتب المحلات -280.
  assert.equal(city.stats.curbEndCaps, 24);
  assert.equal(city.stats.cornicheBollards, 12);
  assert.equal(city.stats.cornicheBollardTris, 240);
  assert.equal(city.stats.bollardShadows, 12);
  assert.equal(city.stats.bollardShadowTris, 24);
  assert.equal(planCornicheSeaCurbs().filter(b => b.endCap).length, 12);
  assert.equal(planCornicheCurbs().filter(b => b.endCap).length, 12);
  {
    const bo = planCornicheBollards();
    assert.equal(bo.length, 12);
    assert.ok(bo.every(b => b.z === -188.6 && b.baseY === .5 &&
      b.h === .85 && Math.abs(b.baseY + b.h - 1.35) < 1e-9));
    assert.ok(bo.every(b => b.shadowW === .44 && b.shadowY === .508));
    assert.deepEqual([...new Set(bo.map(b => b.mouth))],
      [-180, -120, 0, 60, 120, 180]);
    // dw: لا بولارد في ممر عبور المشاة الأوسط عند أي فم
    // (الإزاحة 0 محذوفة، الممر الخالي 8.82م بين الوجهين)
    // ولا بولارد أصلًا في فجوة فم الرصيف x=-60.
    for (const m of [-180,-120,0,60,120,180]) {
      assert.deepEqual(bo.filter(b => b.mouth === m).map(b => b.x - m),
        [-4.5, 4.5]);
      assert.ok(bo.every(b => Math.abs(b.x - m) >= 4.5 - 1e-9),
        `بولارد في ممر عبور الفم ${m}`);
    }
    assert.equal(bo.filter(b => b.mouth === -60).length, 0);
    assert.ok(bo.every(b => Math.abs(b.x + 60) > 7),
      'بولارد داخل فجوة فم الرصيف x=-60');
  }
  // dx: منحدرات إسفينية عند أفواه الكورنيش السبعة تجسر
  // درجة البلاطة .50م (seq1935): عرض 7.8 داخل الممر
  // الخالي وبعيد عن وجوه البولاردات، قمة مستوية مع
  // البلاطة وأنف عند الأسفلت، +112 مثلثًا من هامش 762.
  assert.equal(city.stats.mouthRamps, 7);
  assert.equal(city.stats.mouthRampTris, 700); // dy: 7x100
  assert.equal(city.stats.tactileBands, 14); // dy: قمة+أنف x7
  assert.equal(city.stats.tactileDots, 252); // dy: 36 نقطة/منحدر
  assert.equal(city.stats.raisedCheeks, 14); // dy: خدّان/منحدر
  {
    const rm = planCornicheMouthRamps();
    assert.deepEqual(rm.map(r => r.mouth),
      [-180, -120, -60, 0, 60, 120, 180]); // منها فم الرصيف -60
    for (const r of rm) {
      assert.ok(Math.abs(r.w - 7.8) < 1e-9 && r.topY === .5 &&
        r.toeY === .02 && r.run === 4 && r.zTop === -187 &&
        r.zToe === -183 && r.stripes === 3 && r.tris === 100);
      // dy: شريطا لمسي بعرض المنحدر كله .40م + خدّان .25x.09
      assert.ok(r.tactile.bandW === r.w && r.tactile.depth === .4 &&
        r.tactile.cols === 9 && r.tactile.rows === 2 &&
        r.tactile.dots === 18 && r.cheek.w === .25 && r.cheek.h === .09);
      assert.ok(Math.abs(r.tactile.topZ1 - r.tactile.topZ0 - .4) < 1e-9 &&
        Math.abs(r.tactile.toeZ1 - r.tactile.toeZ0 - .4) < 1e-9 &&
        r.tactile.topZ1 < r.zTop && r.tactile.toeZ0 > r.zToe &&
        r.tactile.topY > r.topY && r.tactile.toeY > r.toeY,
        'مواضع الشريطين اللمسيين عند القمة والأنف');
      assert.ok(Math.abs((r.topY - r.toeY) / r.run - .12) < 1e-9,
        'ميل المنحدر 12%');
      // الحافتان داخل الممر الخالي 8.82 ولا تمسان بولاردًا
      assert.ok(Math.abs(r.x0 - r.mouth + 3.9) < 1e-9 && Math.abs(r.x1 - r.mouth - 3.9) < 1e-9);
      for (const bo of planCornicheBollards())
        assert.ok(bo.x + bo.w / 2 <= r.x0 || bo.x - bo.w / 2 >= r.x1 ||
          Math.abs(bo.mouth - r.mouth) > 30,
          `منحدر يتداخل مع بولارد عند فم ${r.mouth}`);
    }
    assert.ok(121000 - city.stats.chunkTris >= 62 &&
      city.stats.chunkTris <= 121000,
      'هامش dy تحت السقف الثابت');
  }
  // dv: مسار دراجات ممشى الكورنيش 6 مقاطع حمراء 46م
  // z=-190.10..-187.80 بفجوات 14م عند أفواه الشوارع
  // (منها فم الجسر x=-60) فلا يمس بولاردًا ولا بردورة،
  // 244 quad دهان = 488 مثلثًا مموّلة كشف بايات -840.
  assert.equal(city.stats.cycleLaneSegs, 6);
  assert.equal(city.stats.cycleLaneQuads, 244);
  assert.equal(city.stats.cycleLaneTris, 488);
  {
    const lane = planCornicheCycleLane();
    assert.equal(lane.length, 6);
    assert.deepEqual(lane.map(g => g.cx), [-150, -90, -30, 30, 90, 150]);
    for (const g of lane) {
      assert.equal(g.x1 - g.x0, 46);
      assert.ok(Math.abs(g.z1 - g.z0 - 2.3) < 1e-9 && g.y === .515);
      for (const m of [-180,-120,-60,0,60,120,180])
        assert.ok(g.x1 <= m - 7 || g.x0 >= m + 7, `مسار في فم تقاطع ${g.cx}/${m}`);
      for (const bo of planCornicheBollards())
        assert.ok(bo.x < g.x0 || bo.x > g.x1, 'بولارد داخل مقطع مسار');
    }
  }
  {
    const cc = planCornicheCurbs();
    assert.equal(cc.length, 138);
    assert.ok(cc.every(b => b.axis === 'h' && b.center === -180 && b.side === 1));
    assert.ok(cc.every(b => Math.abs(b.z + 172.85) < 1e-9 && b.width === .3));
    const painted = cc.filter(b => b.kind === 'paint');
    assert.equal(painted.length, 126);
    assert.ok(painted.every(b => b.top === .24 &&
      (b.paint === 'yellow' || b.paint === 'black')));
    assert.equal(painted.filter(b => b.paint === 'yellow').length, 63);
    assert.equal(painted.filter(b => b.paint === 'black').length, 63);
    for (const b of painted) for (const c of [-180,-120,-60,0,60,120,180])
      assert.ok(Math.abs(b.x - c) >= 9, `بلوك كورنيش في فم تقاطع ${b.x}/${c}`);
    assert.ok(Math.min(...painted.map(b => b.x)) === -170 &&
      Math.max(...painted.map(b => b.x)) === 170);
  }
  // dr: 22 سهم اتجاه 6م على الرئيسيين، رأس بره صندوق التقاطع
  assert.equal(planRoadArrows().length, 22);
  assert.equal(city.stats.roadArrows, 22);
  assert.equal(city.stats.roadArrowTris, 88);
  for (const a of planRoadArrows()) {
    assert.equal(a.len, 6); assert.equal(Math.abs(a.lane), 1.75);
    assert.ok(Math.abs(a.tip) <= 180 - 14 + 11);
  } // 16:45: 2520 مدهون x4؛ 240 منحدرًا مدفونًا داخل بلاطة الرصيف حُذفت هندسته (-2400)
  assert.equal(city.plan.colliders.filter(k =>
    ['fishing', 'railing-planter', 'curb-paint'].includes(k.kind)).length, 0);
  // شريحة أداء+مدينة: بلاطات مسطحة سطح quad ملحوم في خلايا
  // الفتحات (حارات قطرية/بينية + دهان رصيف + بلاط ركن) بصفر
  // draw calls (سقوف 63/38 فوق هي الحكم)، وزينة شارع رئيسي
  // وقعدات قهوة بمصدّماتها وحدها.
  assert.equal(city.stats.flatQuadSegs, city.stats.diagonalAlleySegs +
    city.stats.sideStreetSegs +
    city.stats.cornerPaving + city.stats.hopscotchCourts * 8 +
    city.stats.cornicheScallopSegs + 1 + city.stats.canalSegs * 3 + 1 + // 19:30: -1 مهبط مستشفى محجوب حُذف تمويلًا
    city.stats.identityFlatSegs + city.stats.alleyDashes +
    city.stats.towelQuads + city.stats.foamQuads); // + داشات حارة قطرية/فوط/رغوة سطح quad
  // حجلة كورنيش مرسومة (حياة بصفر draw calls ومصدّمات) وشبابيك
  // مضيئة/كرات لمبات ملحومة في خلايا الفتحات بدل Mesh مدينة
  // كاملة: openingGlowTris = مضاء×2 + لمبات×8، وخامة الفتحات
  // تتوهج بـaNight وحده والمضيف يرفعها مع lampGlowMat.
  assert.equal(city.stats.hopscotchCourts, 6);
  assert.equal(city.plan.colliders.filter(k => k.kind === 'hopscotch').length, 0);
  assert.equal(city.stats.openingGlowTris,
    city.stats.litWindows * 2 + city.stats.lamps * 4 +
    city.stats.shopLanterns * 6 + city.stats.shopBladeGlowTris); // +فوانيس (13:45) +يفط لون (15:45)
  assert.ok(city.stats.shopBladeGlowTris > 0 &&
    city.stats.shopBladeGlowTris % 8 === 0,
    `blade glow tris ${city.stats.shopBladeGlowTris}`);
  assert.ok(city.openingMat, 'openingMat exported');
  assert.equal(city.openingMat.emissiveIntensity, 0);
  assert.equal(city.openingMat.emissive, 0xffffff); // التوهج بلون كل quad لا كهرماني موحد (سماح 15:45)
  assert.equal(city.openingMat.vertexColors, true);
  assert.equal(city.openingMat.customProgramCacheKey(), 'opening-glow-vcolor-anight');
  const fakeSh = { vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <emissivemap_fragment>' };
  city.openingMat.onBeforeCompile(fakeSh);
  assert.match(fakeSh.fragmentShader,
    /totalEmissiveRadiance \*= vColor \* vNight;/);
  assert.doesNotMatch(fakeSh.fragmentShader,
    /totalEmissiveRadiance \*= vNight;/);
  assert.ok(city.stats.festoonStrings >= 5,
    `festoon ${city.stats.festoonStrings}`);
  assert.equal(city.stats.festoonPennants, city.stats.festoonStrings * 9);
  assert.equal(city.stats.festoonTris,
    city.stats.festoonStrings * 40 + city.stats.festoonPennants * 4);
  assert.equal(city.plan.colliders.filter(k => k.kind === 'festoon').length, 0);
  assert.ok(city.stats.ahwaSets > 0, `ahwa ${city.stats.ahwaSets}`);
  const ahwa = city.plan.colliders.filter(k => k.kind === 'ahwa');
  assert.equal(ahwa.length, city.stats.ahwaSets);
  for (const k of ahwa) {
    assert.equal(k.top, 1.1);
    for (const sp of plan.shopSpots) // لا تغطي نقطة تفاعل أي محل
      assert.ok(!(sp.x > k.minX && sp.x < k.maxX && sp.z > k.minZ && sp.z < k.maxZ),
        `ahwa over shop ${sp.name}`);
    for (const c of plan.roadCenters) { // ولا تنزل على الأسفلت
      assert.ok(k.maxX <= c - 7 || k.minX >= c + 7, 'ahwa on vertical road');
      assert.ok(k.maxZ <= c - 7 || k.minZ >= c + 7, 'ahwa on horizontal road');
    }
  }
  // انسكاب الضوء مخفي ابتدائيًا والمضيف يظهره عند الغسق.
  assert.equal(city.spillMesh.visible, false);
  // r181: يافطة عمودية لكل محل وبوابات جسور/توتمات بمصدّماتها
  assert.equal(city.stats.shopBladeSigns, plan.signs.length);
  assert.equal(city.stats.bridgePortals, 4);
  assert.ok(city.stats.districtCorners > 100,
    `corners ${city.stats.districtCorners}`);
  assert.equal(city.plan.colliders.filter(k => k.kind === 'bridge-portal').length, 8);
  assert.equal(city.plan.colliders.filter(k => k.kind === 'service-totem').length, 3);
  for (const k of city.plan.colliders.filter(k =>
    k.kind === 'bridge-portal' || k.kind === 'service-totem')) {
    for (const sp of plan.shopSpots)
      assert.ok(!(sp.x > k.minX && sp.x < k.maxX && sp.z > k.minZ && sp.z < k.maxZ),
        `${k.kind} over shop ${sp.name}`);
    for (const c of plan.roadCenters) {
      assert.ok(k.maxX <= c - 7 || k.minX >= c + 7, `${k.kind} on vertical road`);
      assert.ok(k.maxZ <= c - 7 || k.minZ >= c + 7, `${k.kind} on horizontal road`);
    }
  }
});

test('واجهات شارع: أعمدة ركن/حزام/تاج متفاوتة داخل حدود واجهتها وبلا مساس بالخطة', () => {
  const fr = planStreetFrontage(plan);
  assert.deepEqual(planStreetFrontage(plan).items, fr.items);
  assert.equal(fr.items.length, plan.buildings.length * 4);
  assert.ok(fr.variants > 100, `variants ${fr.variants}`);
  for (const it of fr.items) {
    const b = plan.buildings[it.building];
    const span = (b.face === 'S' || b.face === 'N') ? b.w : b.d;
    assert.ok(Math.abs(it.u) + it.w / 2 <= span / 2 + 1e-9,
      `${it.kind} خارج واجهة ${it.building}`);
    assert.ok(it.protrusion <= .35, `${it.kind} بروز ${it.protrusion}`);
    if (it.kind === 'pilaster') assert.ok(it.h <= b.h && it.y - it.h / 2 === 0);
    if (it.kind === 'band') // فوق عتب المحل وتحت قاع اليافطة
      assert.ok(it.y - it.h / 2 >= 3.24 && it.y + it.h / 2 <= 3.58);
    if (it.kind === 'cap') // قاعدته على بلاطة السطح وطوله متفاوت
      assert.ok(Math.abs(it.y - it.h / 2 - (b.h + .36)) < 1e-9);
  }
  assert.ok(new Set(fr.items.filter(i => i.kind === 'cap')
    .map(i => i.w.toFixed(1))).size > 50, 'تيجان منتظمة');
  assert.ok(new Set(fr.items.filter(i => i.kind === 'pilaster')
    .map(i => i.h)).size >= 3, 'أعمدة بارتفاع واحد');
  // الخطة الأصلية لا تتزحزح: لا مصدّمات/محلات جديدة من الواجهات
  assert.deepEqual(validatePlacement(plan), []);
  assert.equal(plan.colliders.filter(k => k.kind === 'crate').length, 0);
});

test('كتل سطح مائلة غير منتظمة داخل حدود مبناها، وحارات قطرية بره الأسفلت والمباني', () => {
  const irr = planIrregularMassing(plan);
  assert.deepEqual(planIrregularMassing(plan).annexes, irr.annexes);
  assert.deepEqual(planIrregularMassing(plan).alleys, irr.alleys);
  assert.ok(irr.annexes.length > 80 && irr.annexes.length < plan.buildings.length);
  assert.ok(new Set(irr.annexes.map(a => a.w.toFixed(2))).size > 50, 'أحجام منتظمة');
  assert.ok(new Set(irr.annexes.map(a => a.ry.toFixed(3))).size > 50, 'ميل واحد مكرر');
  for (const a of irr.annexes) {
    const b = plan.buildings[a.building];
    assert.ok(Math.abs(a.ry) >= .06 && Math.abs(a.ry) <= .25, `ميل ${a.ry}`);
    assert.ok(Math.abs(a.y - a.h / 2 - (b.h + .36)) < 1e-9, 'قاعدة الكتلة على بلاطة السطح');
    for (const c of a.corners) // ركن مائل لا يخرج عن سطح مبناه
      assert.ok(c.x >= b.rect.minX + .4 && c.x <= b.rect.maxX - .4 &&
        c.z >= b.rect.minZ + .4 && c.z <= b.rect.maxZ - .4,
        `annex corner outside roof ${a.building}`);
  }
  assert.ok(irr.lots >= 5, `empty lots ${irr.lots}`);
  assert.equal(irr.alleys.filter(s => s.kind === 'square').length, 8);
  // SAT: شريحة حارة (OBB) ضد مستطيل مبنى (AABB)
  const obbHitsRect = (seg, r) => {
    const axes = [[1, 0], [0, 1],
      [Math.cos(seg.ry), -Math.sin(seg.ry)], [Math.sin(seg.ry), Math.cos(seg.ry)]];
    const rc = [{ x: r.minX, z: r.minZ }, { x: r.maxX, z: r.minZ },
      { x: r.maxX, z: r.maxZ }, { x: r.minX, z: r.maxZ }];
    return axes.every(([ax, az]) => {
      const proj = pts => pts.map(p => p.x * ax + p.z * az);
      const a = proj(seg.corners), b2 = proj(rc);
      return Math.max(...a) > Math.min(...b2) && Math.max(...b2) > Math.min(...a);
    });
  };
  for (const seg of irr.alleys) {
    assert.ok(Math.abs(Math.sin(seg.ry)) > .2 && Math.abs(Math.cos(seg.ry)) > .2,
      'حارة موازية للشبكة');
    for (const c of seg.corners) for (const rc of plan.roadCenters)
      assert.ok(Math.abs(c.x - rc) >= 7 && Math.abs(c.z - rc) >= 7,
        `alley corner on asphalt ${c.x},${c.z}`);
    for (const b of plan.buildings)
      assert.ok(!obbHitsRect(seg, b.rect), 'حارة تخترق مبنى');
    for (const s of plan.shopSpots) // ولا تغطي نقطة تفاعل محل
      assert.ok(!obbHitsRect(seg, { minX: s.x - .5, maxX: s.x + .5,
        minZ: s.z - .5, maxZ: s.z + .5 }), `alley over shop ${s.name}`);
  }
  // الخطة الأصلية لا تتزحزح: لا مصدّمات/محلات جديدة من الكسر البصري
  assert.deepEqual(validatePlacement(plan), []);
});

test('شاطئ منحني حتمي: خط شاطئ متموّج وشماسي بره مدخل الجسر', () => {
  const beach = planBeach();
  assert.deepEqual(planBeach().segments, beach.segments);
  assert.equal(beach.segments.length, 39);
  const shores = beach.segments.map(s => s.shore);
  assert.ok(Math.max(...shores) - Math.min(...shores) > 4,
    `تموّج الشاطئ ${Math.max(...shores) - Math.min(...shores)}م`);
  for (const s of beach.segments) assert.ok(s.depth > 3 && s.shore < -206);
  assert.equal(beach.umbrellas.length, 19);
  for (const um of beach.umbrellas) {
    assert.ok(Math.abs(um.x + 60) >= 14, 'شمسية عند مدخل الجسر');
    assert.ok(um.z > beach.shoreZ(um.x) && um.z < -203.9, 'شمسية بره الرمل');
  }
  // الخطة النقية لا تتزحزح: لا مصدّمات صناديق قبل البناء
  assert.equal(plan.colliders.filter(k => k.kind === 'crate').length, 0);
});

test('نقاط المحلات على الرصيف لا الأسفلت، ولكل عمود مصدّم (seq551)', () => {
  for (const seed of [20261230, 7, 1, 42, 2026]) {
    const p = planCity(seed);
    for (const s of p.shopSpots) {
      assert.ok(s.face, 'shop face exported');
      for (const c of p.roadCenters)
        assert.ok(Math.abs(s.x - c) >= 7 && Math.abs(s.z - c) >= 7,
          `seed ${seed} shop ${s.name} on asphalt`);
      assert.ok(!p.colliders.some(k => s.x > k.minX && s.x < k.maxX &&
        s.z > k.minZ && s.z < k.maxZ), `seed ${seed} shop ${s.name} in collider`);
    }
    assert.equal(p.colliders.filter(k => k.kind === 'lamp').length, p.lamps.length);
    assert.deepEqual(validatePlacement(p), []);
  }
  const mon = plan.colliders.find(k => k.kind === 'monument');
  assert.ok(mon.maxX >= 2.1 && mon.minX <= -2.1, 'monument collider covers base');
  const fou = plan.colliders.find(k => k.kind === 'fountain');
  assert.ok(fou.maxX - fou.minX >= 7, 'fountain collider covers basin');
  // اختبار سلبي: نقل محل للأسفلت يجب أن يُدان لا أن يمر بصمت
  const bad = structuredClone(plan);
  bad.shopSpots[0].x = 0; bad.shopSpots[0].z = 30;
  assert.ok(validatePlacement(bad).some(v => v.includes('on asphalt')));
});

test('حارات بينية فعلية للمشاة: في فجوات البلوكات، بره الأسفلت والمباني والمحلات', () => {
  const life = planCityLife(plan);
  assert.deepEqual(planCityLife(plan).alleys, life.alleys); // حتمية
  assert.ok(life.corridors >= 55, `corridors ${life.corridors}`);
  assert.equal(life.alleys.length, life.corridors * 3);
  assert.equal(life.dropped, 0, 'حارس الحارات أسقط شريحة');
  const obbHitsRect = (seg, r) => {
    const axes = [[1, 0], [0, 1],
      [Math.cos(seg.ry), -Math.sin(seg.ry)], [Math.sin(seg.ry), Math.cos(seg.ry)]];
    const rc = [{ x: r.minX, z: r.minZ }, { x: r.maxX, z: r.minZ },
      { x: r.maxX, z: r.maxZ }, { x: r.minX, z: r.maxZ }];
    return axes.every(([ax, az]) => {
      const proj = pts => pts.map(p => p.x * ax + p.z * az);
      const a = proj(seg.corners), b2 = proj(rc);
      return Math.max(...a) > Math.min(...b2) && Math.max(...b2) > Math.min(...a);
    });
  };
  let devMax = 0;
  for (const seg of life.alleys) {
    assert.ok(seg.d >= 1.4 && seg.d <= 3.0, `عرض حارة ${seg.d}`);
    // انحراف عن محور الشبكة: رأسية ry≈±90° وأفقية ry≈0، والفرق هو التعرّج
    const dev = seg.kind === 'side-v'
      ? Math.abs(Math.abs(seg.ry) - Math.PI / 2) : Math.abs(seg.ry);
    devMax = Math.max(devMax, dev);
    for (const c of seg.corners) for (const rc of plan.roadCenters)
      assert.ok(Math.abs(c.x - rc) >= 7 && Math.abs(c.z - rc) >= 7,
        `ركن حارة على الأسفلت ${c.x},${c.z}`);
    for (const b of plan.buildings)
      assert.ok(!obbHitsRect(seg, b.rect), 'حارة تخترق مبنى');
    assert.ok(!obbHitsRect(seg, plan.gas.rect), 'حارة عبر البنزينة');
    for (const s of plan.shopSpots)
      assert.ok(!obbHitsRect(seg, { minX: s.x - .5, maxX: s.x + .5,
        minZ: s.z - .5, maxZ: s.z + .5 }), `حارة فوق محل ${s.name}`);
  }
  assert.ok(devMax > .03, `تعرّج الحارات ${devMax} راديان`);
  assert.ok(new Set(life.alleys.map(a => a.d.toFixed(2))).size > 20,
    'عروض حارات منتظمة');
  // بذور أخرى: الحارس لا يسقط شيئًا والخطة الأصلية لا تتزحزح
  for (const seed of [7, 1, 42]) {
    const p = planCity(seed), l = planCityLife(p);
    assert.ok(l.dropped <= 4, `seed ${seed} dropped ${l.dropped}`); // حارس الحارات يرفض شرائح تعبر قطع الخدمات (وجه شارع مفضّل) — الرفض هو الحارس شغال لا عطل، والممرات ثابتة تحت
    assert.ok(l.corridors >= 55, `seed ${seed} corridors ${l.corridors}`);
    assert.deepEqual(validatePlacement(p), []);
  }
});

test('عربيات كورنيش وفوط شاطئ: بين المقاعد وبره مدخل الجسر وعلى الرمل', () => {
  const life = planCityLife(plan);
  assert.equal(life.carts.length, 13);
  for (const cart of life.carts) {
    assert.ok(Math.abs(cart.x + 60) >= 10, 'عربية عند مدخل الجسر');
    assert.ok(cart.z - .8 > -203.4 && cart.z + .8 < -200.95,
      'عربية تلمس الدرابزين أو ظهر مقعد');
    for (let bx = -168; bx <= 168; bx += 24) // لا تصطدم بمقعد كورنيش
      assert.ok(Math.abs(cart.x - bx) > 2.5, `عربية فوق مقعد ${bx}`);
  }
  const beach = planBeach();
  assert.equal(life.towels.length, beach.umbrellas.length);
  life.towels.forEach((tw, i) => {
    const um = beach.umbrellas[i];
    assert.ok(Math.hypot(tw.x - um.x, tw.z - um.z) < 2.5, 'فوطة بعيدة عن شمسيتها');
    assert.ok(tw.y > -.1 && tw.y < .55, `ارتفاع فوطة ${tw.y}`); // رمل ضيق منحدر عند انتفاخ الشاطئ
    assert.ok(tw.z > beach.shoreZ(tw.x) && tw.z < -203.9, 'فوطة بره الرمل');
  });
  assert.ok(life.towels.filter(t => t.cooler).length >= 8);
});

test('زينة شارع رئيسي: حبال مربوطة بواجهات متقابلة وخلوص فوق الطريق', () => {
  const fest = planFestoon(plan);
  assert.deepEqual(planFestoon(plan), fest); // حتمية بلا rnd
  assert.ok(fest.strings.length >= 5, `strings ${fest.strings.length}`);
  assert.equal(fest.pennants, fest.strings.length * 9);
  for (const st of fest.strings) {
    const west = plan.buildings.find(b => b.x === -19 && b.z === st.z);
    const east = plan.buildings.find(b => b.x === 19 && b.z === st.z);
    assert.ok(west && east, `حبل عائم عند z=${st.z}`);
    // الطرفان على سطح الواجهة الجانبية فعلًا لا في الهواء
    assert.ok(Math.abs(st.x0 - (west.x + west.w / 2)) < 1e-9);
    assert.ok(Math.abs(st.x1 - (east.x - east.w / 2)) < 1e-9);
    assert.ok(st.x0 < -7 && st.x1 > 7, 'الحبل لا يعبر الشارع كله');
    // بره التقاطعات وخلوص أدنى علم فوق أي مركبة/بطل
    for (const c of plan.roadCenters)
      assert.ok(Math.abs(st.z - c) >= 19, `حبل عند تقاطع ${c}`);
    assert.ok(st.minY >= 6.9, `تدلّي الحبل ${st.minY}`);
    for (const pn of st.pennants)
      assert.ok(pn.bottomY >= 6.2, `علم واطي ${pn.bottomY}`);
    assert.equal(st.segments.length, 5);
  }
  // بذرة أخرى: لا حبل بلا عمارتين متقابلتين ولا انتهاكات خطة
  const p2 = planCity(7);
  for (const st of planFestoon(p2).strings)
    assert.ok(p2.buildings.some(b => b.x === -19 && b.z === st.z) &&
      p2.buildings.some(b => b.x === 19 && b.z === st.z));
  assert.deepEqual(validatePlacement(p2), []);
});


test('عيادة ونادٍ وترعة وكوبري حي فوق معالم main (جولة 13:00 seq874)', () => {
  assert.deepEqual(plan.services.map(sv => sv.kind),
    ['clinic', 'club']);
  for (const sv of plan.services) {
    assert.ok(!plan.buildings.some(b => b.x === sv.x && b.z === sv.z),
      `${sv.kind} فوق مبنى`);
    assert.ok(plan.colliders.some(c => c.kind === 'service' && !('top' in c) &&
      c.minX === sv.rect.minX && c.maxZ === sv.rect.maxZ));
  }
  assert.ok(plan.colliders.some(c => c.kind === 'canal'));
  assert.ok(plan.colliders.some(c => c.kind === 'bridge-tower'));
  assert.ok(plan.canal.segments.every(seg => seg.z1 <= 29 || seg.z0 >= 53 ||
    seg.z1 <= 8 || seg.z0 >= 52)); // لا ماء في ساحة البنزينة
  assert.ok(plan.canal.segments.length >= 5);
  const bridge = plan.bridges.find(b => b.id === 'hay-bridge');
  assert.ok(bridge && bridge.height >= 6 && bridge.span >= 55);
  assert.equal(bridge.deck.top, 6.5); assert.equal(bridge.deck.bottom, 5.4);
  assert.equal(plan.bridgeStairs.length, 36); // 18 درجة/طرف بقائمة هادئة
  assert.equal(plan.landmarkSigns.length, 4); // عيادة + نادٍ + كوبري×وجهان
  assert.deepEqual(validatePlacement(plan), []);
  for (const seed of [7, 1, 42, 2026]) {
    const p = planCity(seed);
    assert.equal(p.services.length, 2);
    assert.deepEqual(validatePlacement(p), [], `seed ${seed}`);
    // خريطة المباني/المحلات لا تتزحزح بإضافة الخدمات (صفر rnd)
    assert.equal(p.buildings.length, planCity(seed).buildings.length);
  }
  // سلبي: نقل خدمة فوق مبنى يُدان
  const bad = structuredClone(plan);
  bad.services[0].rect = { ...bad.buildings[0].rect };
  assert.ok(validatePlacement(bad).some(v => v.includes('service clinic')));
});
test('معالم وخدمات seq874: جامع/مستشفى/بوابات على قطع فاضية بلا كسر مسار', () => {
  const lm = planLandmarks();
  assert.equal(lm.mosque.name, 'جامع النور');
  assert.ok(lm.mosque.minaret.h >= 24 && lm.mosque.domeR >= 4);
  assert.equal(lm.hospital.name, 'مستشفى النور');
  assert.equal(lm.gates.length, 3);
  // لا مبنى/محل/أسفلت تحت الجامع أو المستشفى، ومصدّم لكل منهما
  for (const r of [MOSQUE.rect, HOSPITAL.rect]) {
    for (const b of plan.buildings) assert.ok(!rectsOverlap(b.rect, r));
    for (const sp of plan.shopSpots)
      assert.ok(!(sp.x > r.minX && sp.x < r.maxX && sp.z > r.minZ && sp.z < r.maxZ));
    for (const c of plan.roadCenters) {
      assert.ok(r.maxX <= c - 7 || r.minX >= c + 7, 'معلم فوق طريق رأسي');
      assert.ok(r.maxZ <= c - 7 || r.minZ >= c + 7, 'معلم فوق طريق أفقي');
    }
  }
  for (const kind of ['mosque', 'minaret', 'hospital'])
    assert.equal(plan.colliders.filter(c => c.kind === kind).length, 1, kind);
  assert.equal(plan.colliders.filter(c => c.kind === 'gate-pillar').length, 6);
  // كوبري المستشفى بين السوق والراقي فوق x=60 بخلوص سطح 5.6م
  const br = plan.bridges.find(b => b.id === 'hospital');
  assert.ok(br && br.x === 60 && br.height >= 5.5);
  assert.equal(plan.colliders.filter(c => c.kind === 'bridge-column').length, 12); // سوق2+مستشفى2+حي8
});

test('حدود أحياء متموّجة seq874: الحد يتحرك مع المحور لا خط مستقيم', () => {
  // حد الكورنيش عند z=-90 يتبدل حيّه بتبدل x (تموّج فعلي)
  const row = [-150, -90, -30, 30, 90, 150].map(x => districtAtWavy(x, -90).id);
  assert.ok(new Set(row).size >= 2, row.join(','));
  const col = [-150, -90, -30, 30, 90, 150].map(z => districtAtWavy(-58, z).id);
  assert.ok(new Set(col).size >= 2, col.join(','));
  // الأحياء الخمسة كلها حاضرة على شبكة البلوكات
  const ids = new Set();
  for (let bx = -150; bx < 180; bx += 60)
    for (let bz = -150; bz < 180; bz += 60) ids.add(districtAtWavy(bx, bz).id);
  assert.equal(ids.size, DISTRICTS.length);
  for (const g of GATES) assert.ok(g.name.startsWith('بوابة'));

});

test('هوية شارع r181: بلاط أركان بألوان أحياء متموّجة وبوابات جسور وساحات خدمات', () => {
  const id = planStreetIdentity(plan);
  assert.deepEqual(planStreetIdentity(plan).corners, id.corners); // حتمية
  assert.ok(id.corners.length > 100, `corners ${id.corners.length}`);
  // الأحياء الخمسة ممثلة واللون يتبع الحد المتموّج لا الشبكة
  assert.equal(new Set(id.corners.map(c => c.district)).size, DISTRICTS.length);
  assert.ok(new Set(id.corners.map(c => c.len.toFixed(2))).size > 40,
    'أطوال بلاط منتظمة');
  for (const cn of id.corners) {
    assert.equal(cn.district, districtAtWavy(cn.x, cn.z).id);
    for (const c of plan.roadCenters) // بره الأسفلت مركزًا وأطرافًا
      assert.ok(Math.abs(cn.x - c) >= 7.9 && Math.abs(cn.z - c) >= 7.9);
    const cs = Math.cos(cn.ry), sn = Math.sin(cn.ry);
    for (const [lx, lz] of [[-cn.len / 2, -.675], [cn.len / 2, .675]])
      for (const c of plan.roadCenters)
        assert.ok(Math.abs(cn.x + lx * cs + lz * sn - c) >= 7.05 &&
          Math.abs(cn.z - lx * sn + lz * cs - c) >= 7.05, 'طرف بلاط على الأسفلت');
    for (const b of plan.buildings)
      assert.ok(!(cn.x > b.rect.minX - 1 && cn.x < b.rect.maxX + 1 &&
        cn.z > b.rect.minZ - 1 && cn.z < b.rect.maxZ + 1), 'بلاط داخل مبنى');
    for (const sp of plan.shopSpots)
      assert.ok(Math.hypot(sp.x - cn.x, sp.z - cn.z) >= 2.2, 'بلاط فوق محل');
  }
  // أربع بوابات (مدخلا كل كوبري) أعمدتها صافية وخلوصها فوق المشاة
  assert.equal(id.portals.length, 4);
  for (const pt of id.portals) {
    assert.ok(pt.beamClearance >= 6, `خلوص بوابة ${pt.beamClearance}`);
    for (const py of pt.pylons) assert.ok(py.clear, `عمود بوابة ${pt.id} مسدود`);
  }
  assert.ok(id.mosqueTiles.length >= 20 && id.hospitalChevrons.length === 5);
  for (const tt of id.totems) assert.ok(tt.clear, `توتم ${tt.id} مسدود`);
  // الخطة الأصلية لا تتزحزح: لا انتهاكات ولا مصدّمات هوية في الخطة النقية
  assert.deepEqual(validatePlacement(plan), []);
  assert.equal(plan.colliders.filter(k =>
    k.kind === 'bridge-portal' || k.kind === 'service-totem').length, 0);
});

test('جولة 13:15: صفر تداخل بلكونة×عمود وخدمات محجوزة وسلالم هادئة وبوابات بره الأسفلت', () => {
  for (const seed of [20261230, 7, 1, 42, 2026]) {
    const p = planCity(seed);
    const pil = new Map();
    for (const it of planStreetFrontage(p).items)
      if (it.kind === 'pilaster') pil.set(it.building, it);
    for (const bl of p.balconies.filter(b => b.faceKind === 'front')) {
      const c = pil.get(bl.building);
      const ovU = Math.min(Math.abs(bl.u) + bl.width / 2, Math.abs(c.u) + c.w / 2)
        - Math.max(Math.abs(bl.u) - bl.width / 2, Math.abs(c.u) - c.w / 2);
      const ovY = Math.min(bl.y + 1.11, c.h) - Math.max(bl.y + .11, 0);
      assert.ok(!(ovU > 1e-9 && ovY > 0),
        `seed ${seed} balcony ${bl.building} f${bl.floor} in pilaster ${ovU}`);
      if (ovY > 0) assert.ok(-ovU >= .099, `clearance ${-ovU}`);
    }
    assert.deepEqual(validatePlacement(p), [], `seed ${seed}`);
  }
  // خدمات/جامع/مستشفى على قطع محجوزة ثابتة في كل بذرة مفحوصة
  for (let seed = 0; seed < 200; seed++) {
    const p = planCity(seed);
    assert.deepEqual(p.services.map(sv => [sv.x, sv.z]), [[-79, 41], [101, 41]]);
    for (const [x, z] of [[-79, 41], [101, 41], [-41, 41], [79, -19]])
      assert.ok(!p.buildings.some(b => b.x === x && b.z === z),
        `seed ${seed} مبنى فوق قطعة محجوزة ${x},${z}`);
    assert.deepEqual(validatePlacement(p), [], `seed ${seed}`);
  }
  // سلالم كوبري الحي: قائمة <=.36م من الأرض للسطح، وgroundHeightAt
  const tops = [...new Set(plan.bridgeStairs.map(st => st.top))].sort((a, b) => a - b);
  assert.equal(tops.length, 18);
  assert.ok(tops[0] - .18 <= .36 && 6.5 - tops[17] <= .36);
  for (let i = 1; i < 18; i++) assert.ok(tops[i] - tops[i - 1] <= .36);
  assert.equal(groundHeightAt(plan, 0, -29.85), 6.5); // فوق الشارع الرئيسي
  assert.ok(groundHeightAt(plan, -31.7, -29.85) < 1); // أدنى درجة غربًا
  assert.equal(groundHeightAt(plan, 0, 0), null);
  assert.ok(!plan.colliders.some(c => c.kind === 'bridge-stair'));
  assert.equal(plan.colliders.filter(c => c.kind === 'bridge-step').length, 36);
  // أعمدة البوابات بره الأسفلت والمباني، وPOI بنقاط تفاعل بره الأسفلت
  assert.equal(plan.gates.length, 3);
  for (const c of plan.colliders.filter(k => k.kind === 'gate-pillar'))
    for (const rc of plan.roadCenters)
      assert.ok(c.maxX <= rc - 7 || c.minX >= rc + 7 ||
        c.maxZ <= rc - 7 || c.minZ >= rc + 7, 'عمود بوابة على أسفلت');
  assert.ok(plan.pois.length >= 12);
  for (const poi of plan.pois) {
    assert.ok(poi.spot && Number.isFinite(poi.spot.x), poi.id);
    for (const rc of plan.roadCenters)
      assert.ok(Math.abs(poi.spot.x - rc) >= 7 || Math.abs(poi.spot.z - rc) >= 7,
        `spot ${poi.id} على أسفلت`);
  }
});

test('بردورة كل الشوارع (ba): لا بلوك في صندوق تقاطع ولا على زبرا', () => {
  const all = planAllStreetCurbs();
  assert.equal(all.length, 2760);
  assert.equal(planMainStreetCurbs().length, 276);
  assert.equal(all.filter(b => b.axis === 'v').length, 1380);
  assert.equal(all.filter(b => b.axis === 'h').length, 1380);
  // bq: الرئيسيان x=0/z=60 أصفر/أسود ممنوع الوقوف، والباقي أبيض/أسود
  assert.equal(all.filter(b => b.paint === 'yellow').length, 252);
  assert.equal(all.filter(b => b.paint === 'white').length, 1008);
  assert.equal(all.filter(b => b.paint === 'yellow' &&
    !((b.axis === 'v' && b.center === 0) ||
      (b.axis === 'h' && b.center === 60))).length, 0);
  assert.equal(all.filter(b => b.paint === 'white' &&
    ((b.axis === 'v' && b.center === 0) ||
      (b.axis === 'h' && b.center === 60))).length, 0);
  for (const b of all) {
    const off = Math.abs((b.axis === 'v' ? b.x : b.z) - b.center);
    assert.ok(off >= 7 && off <= 7.31, `بردورة بره حافة الأسفلت ${off}`);
    const t = b.axis === 'v' ? b.z : b.x;
    for (const c of plan.roadCenters)
      assert.ok(Math.abs(t - c) >= 7, `بلوك بردورة في صندوق تقاطع ${t}`);
  }
});

test('مواقف ميكروباص (bb+bc): 30 مظلة رئيسي/عرضي/كورنيش بلا أسفلت/زبرا', () => {
  const stops = planBusStops();
  assert.equal(stops.length, 30);
  assert.equal(stops.filter(s => s.axis === 'v').length, 12);
  assert.equal(stops.filter(s => s.road === 60).length, 12);
  assert.equal(stops.filter(s => s.road === -180).length, 6);
  assert.equal(new Set(stops.map(s => s.adColor)).size, 6); // إعلان مختلف
  for (const s of stops) {
    const perp = s.axis === 'v' ? Math.abs(s.x - s.road) : Math.abs(s.z - s.road);
    assert.ok(perp - s.depth / 2 >= 8.79, 'موقف على الأسفلت');
    const along = s.axis === 'v' ? s.z : s.x;
    for (const c of plan.roadCenters)
      assert.ok(Math.abs(along - c) >= 20, 'موقف قرب تقاطع/زبرا');
    if (s.road === -180) assert.equal(s.z, -170.4); // جهة المدينة فقط
  }
  for (let i = 0; i < stops.length; i++)
    for (let j = i + 1; j < stops.length; j++)
      assert.ok(Math.hypot(stops[i].x - stops[j].x,
        stops[i].z - stops[j].z) >= 12, 'موقفان متلاصقان');
});
test('ركاب منتظرون ولوحات أسماء (bd): 75 راكبًا و30 لوحة بلا أسفلت', () => {
  const stops = planBusStops();
  const pax = stops.flatMap(s => s.passengers);
  assert.equal(pax.length, 75);
  assert.equal(stops.filter(s => s.nameBoard).length, 30);
  assert.equal(new Set(stops.map(s => s.stationName)).size, 30);
  for (const s of stops) {
    assert.ok(/[\u0600-\u06FF]/.test(s.stationName), 'اسم محطة عربي');
    assert.ok(s.nameBoard.w >= 3.4 && s.nameBoard.h >= .42);
  }
  assert.ok(pax.every(p => p.hair !== undefined));
  assert.equal(new Set(stops.map(s => s.boardColor)).size, 3);
  assert.deepEqual([...new Set(stops.map(s => s.route))].sort(),
    ['corniche', 'cross', 'main']);
  // bg: رقم خط ووجهة لكل مسار يُرسمان في مربع الهوية وشريط الأطلس
  assert.deepEqual([...new Set(stops.map(s => s.routeNo))].sort(),
    ['14', '27', '8']);
  assert.ok(stops.every(s => s.routeDest.startsWith('إلى ')));
  // dj: pin إشارة approachU وناظم وجه علم الاقتراب وسهم لوحة
  // الاسم لكل محور/جهة (كانت بلا أي اختبار فقلب الإشارة يمر
  // صامتًا). طرف الاقتراب عكس اتجاه سير الحارة المجاورة:
  // رأسي heading_u=-side وأفقي heading_u=+side، والعمود/العلم
  // عند u=-heading_u*3.6 وناظم وجه الاقتراب -heading_u على
  // محور u. يمين خلية الأطلس عند طرف الاقتراب دائمًا فسهم
  // الخلية الصحيح مع السير هو \u2190 في الثلاثين (كان معكوسًا
  // في 12/30 عند side<0 لأنه كان يُرسم من side وحده).
  for (const s of stops) {
    const headingU = s.axis === 'v' ? -s.side : s.side;
    assert.equal(s.approachU, -headingU * 4.15, // do seq1811
      `approachU ${s.axis}/${s.side}`);
    assert.deepEqual(s.flagNormal,
      s.axis === 'v' ? [0, 0, -headingU] : [-headingU, 0, 0],
      `flagNormal ${s.axis}/${s.side}`);
    assert.equal(s.nameBoardArrow, '\u2190',
      `nameBoardArrow ${s.axis}/${s.side}`);
  }
  assert.equal(stops.filter(s => s.approachU > 0).length, 12);
  assert.equal(stops.filter(s => s.approachU < 0).length, 18);
  for (const s of stops) {
    assert.ok(s.passengers.length >= 2 && s.passengers.length <= 3);
    assert.ok(s.passengers.some(p => p.pose === 'stand'));
    assert.ok(s.passengers.some(p => p.pose === 'sit'));
    for (const p of s.passengers) {
      const perp = s.axis === 'v' ? Math.abs(p.x - s.road)
        : Math.abs(p.z - s.road);
      assert.ok(perp >= 8.8, 'راكب على الأسفلت');
      assert.ok(Math.abs(p.u) <= 2.4 && p.v >= -.55 && p.v <= .5);
      assert.ok(p.height >= 1.55 && p.height <= 1.85);
    }
  }
  assert.equal(pax.filter(p => p.bag).length, 15);
  assert.ok(new Set(pax.map(p => p.shirt)).size >= 6);
  assert.ok(new Set(pax.map(p => p.skin)).size >= 4);
  assert.deepEqual(planBusStops(), stops); // حتمي بلا rnd
});

test('عواكس طريق (bh): 274 عاكسًا رئيسي/عرضي بره التقاطعات والمطبات بألوان خطوطها', () => {
  const studs = planRoadStuds();
  // 19:45: 26 عاكسًا داخل بصمة مطب محبوسًا كليًا في حجمه
  // حُذف تمويلًا مدفونًا (-260 chunk/Low) فبقي 274.
  assert.equal(studs.length, 274);
  assert.equal(studs.filter(s => s.axis === 'v' && s.road === 0).length, 142);
  assert.equal(studs.filter(s => s.axis === 'h' && s.road === 60).length, 132);
  for (const bp of planSpeedBumps())
    assert.ok(!studs.some(s => s.axis === bp.axis &&
      s.along === bp.along && bp.modules.some(md =>
        Math.abs(s.off - md.off) + .184 <= md.width / 2)),
      'عاكس مدفون داخل مطب'); // عاكس وسط الرئيسي في فجوة الجزيرة يبقى
  const byKind = k => studs.filter(s => s.kind === k);
  assert.equal(byKind('center').length, 54);
  assert.equal(byKind('lane').length, 100);
  assert.equal(byKind('edge').length, 120);
  assert.ok(byKind('center').every(s => s.off === 0 && s.color === 0xffb300));
  assert.ok(byKind('lane').every(s => Math.abs(s.off) === 3.5 && s.color === 0xf5f5f0));
  assert.ok(byKind('edge').every(s => Math.abs(s.off) === 6.6 && s.color === 0xd32f2f));
  for (const s of studs) {
    assert.ok(Math.abs(s.off) < 7, 'عاكس بره الأسفلت');
    assert.ok(s.height >= .05 && s.height <= .1, 'بروز العاكس');
    for (const c of plan.roadCenters)
      assert.ok(Math.abs(s.along - c) >= 10, 'عاكس في صندوق تقاطع/زبرا');
    if (s.axis === 'v') assert.equal(s.x, s.off);
    else assert.equal(s.z, 60 + s.off);
  }
  assert.deepEqual(planRoadStuds(), studs); // حتمي بلا rnd
});

test('مطبات صناعية (bi): 10 مطبات شيفرون رئيسي/عرضي بره التقاطعات واليوتيرن', () => {
  const bumps = planSpeedBumps();
  assert.equal(bumps.length, 10);
  assert.equal(bumps.filter(b => b.axis === 'v').length, 4);
  assert.equal(bumps.filter(b => b.axis === 'h').length, 6);
  assert.equal(bumps.reduce((n, b) => n + b.modules.length, 0), 66);
  for (const b of bumps) {
    assert.equal(b.height, .14); assert.equal(b.depth, 1.0);
    for (const c of plan.roadCenters)
      assert.ok(Math.abs(b.along - c) >= 25, 'مطب قريب من تقاطع');
    if (b.axis === 'v') {
      assert.ok(![-30, 90].includes(b.along), 'مطب على فتحة يوتيرن');
      // فجوة الجزيرة الوسطى: لا وحدة تعبر |off|<1.4
      for (const m of b.modules)
        assert.ok(Math.abs(m.off) - m.width / 2 >= 1.39, 'وحدة فوق الجزيرة');
    }
    for (const m of b.modules) {
      assert.ok(Math.abs(m.off) + m.width / 2 <= 6.41, 'وحدة بره الأسفلت/على الرصيف');
      assert.ok([0xf7b500, 0x1a1a1a].includes(m.color));
    }
    // شيفرون متناوب فعلًا
    for (let i = 1; i < b.modules.length; i++)
      assert.notEqual(b.modules[i].color, b.modules[i - 1].color);
  }
  assert.deepEqual(planSpeedBumps(), bumps); // حتمي بلا rnd
});

test('لافتات تحذير مطب (bj): 20 لافتة، اتجاهان لكل مطب على الرصيف الأيمن قبله بـ18م', () => {
  const signs = planBumpSigns(), bumps = planSpeedBumps();
  assert.equal(signs.length, 20);
  for (const b of bumps) {
    const mine = signs.filter(g => g.axis === b.axis && g.bumpAlong === b.along);
    assert.equal(mine.length, 2);
    assert.deepEqual(mine.map(g => g.dir).sort(), [-1, 1]);
  }
  for (const g of signs) {
    assert.equal(g.warnDist, 18);
    assert.equal(g.along, g.bumpAlong - g.dir * 18);
    assert.equal(Math.abs(g.offset), 8.6); // على الرصيف بره الأسفلت (7)
    for (const c of plan.roadCenters)
      assert.ok(Math.abs(g.along - c) >= 12, 'لافتة في صندوق تقاطع/زبرا');
    if (g.axis === 'v') { // يمين اتجاه +z هو -x
      assert.equal(g.x, -g.dir * 8.6); assert.equal(g.z, g.along);
      assert.deepEqual(g.face, { x: 0, z: -g.dir });
    } else {              // يمين اتجاه +x هو +z
      assert.equal(g.z, 60 + g.dir * 8.6); assert.equal(g.x, g.along);
      assert.deepEqual(g.face, { x: -g.dir, z: 0 });
    }
  }
  assert.deepEqual(planBumpSigns(), signs); // حتمي بلا rnd
});

test('بالوعات وتصريف (bk+bl): 24 غطاءً مستويًا و24 شبكة مجرى متماثلة بره التقاطعات', () => {
  const { manholes, grates } = planDrainage();
  assert.equal(manholes.length, 24);
  assert.equal(grates.length, 24);
  assert.equal(manholes.filter(m => m.shape === 'round').length, 12);
  assert.equal(manholes.filter(m => m.shape === 'square').length, 12);
  for (const m of manholes) {
    assert.equal(Math.abs(m.off), 1.75); // منتصف حارة
    assert.ok(m.size >= .95 && m.height <= .02, 'غطاء مش مستوٍ'); // bl: لا مطب 9سم
    for (const c of plan.roadCenters)
      assert.ok(Math.abs(m.along - c) >= 15, 'غطاء في صندوق تقاطع/زبرا');
    if (m.axis === 'v') { assert.equal(m.x, m.off); assert.equal(m.z, m.along); }
    else { assert.equal(m.z, 60 + m.off); assert.equal(m.x, m.along); }
  }
  for (const g of grates) {
    assert.equal(Math.abs(g.off), 6.35); // bl: متماثلة في الجهتين
    assert.equal(g.width, .7); assert.ok(g.height <= .02);
    assert.ok(Math.abs(g.off) - g.width / 2 >= 6, 'شبكة بره مجرى الأسفلت');
    assert.ok(Math.abs(g.off) + g.width / 2 <= 6.7, 'شبكة راكبة البردورة/الرصيف');
    for (const c of plan.roadCenters)
      assert.ok(Math.abs(g.along - c) - g.len / 2 >= 12, 'شبكة في صندوق تقاطع/زبرا');
    if (g.axis === 'v') { assert.equal(g.x, g.off); assert.equal(g.z, g.along); }
    else { assert.equal(g.z, 60 + g.off); assert.equal(g.x, g.along); }
  }
  // لا غطاء فوق شبكة ولا فوق مطب (bi)
  for (const m of manholes) for (const g of grates)
    assert.ok(Math.hypot(m.x - g.x, m.z - g.z) > 2);
  for (const m of manholes) for (const b of planSpeedBumps())
    assert.ok(m.axis !== b.axis || Math.abs(m.along - b.along) > 2);
  // bl: كل محطة شبكة لها توأم متماثل في الجهة المقابلة بنفس
  // along و|off| والأبعاد، على المحورين.
  for (const g of grates) assert.ok(grates.some(h =>
    h.axis === g.axis && h.along === g.along && h.off === -g.off &&
    h.len === g.len && h.width === g.width), 'شبكة بلا توأم متماثل');
  assert.deepEqual(planDrainage(), { manholes, grates }); // حتمي بلا rnd
});

test('لافتات أسماء شوارع (bm+bn+bo+br): 4 أركان × 25 تقاطعًا بعيد عن الشجر والواجهات والمداخل', () => {
  const signs = planStreetNameSigns();
  assert.equal(signs.length, 100); // br: 4 أعمدة/تقاطع
  assert.equal(new Set(signs.map(s => s.cx + ',' + s.cz)).size, 25);
  for (const key of new Set(signs.map(s => s.cx + ',' + s.cz))) {
    const pair = signs.filter(s => s.cx + ',' + s.cz === key);
    assert.equal(pair.length, 4);
    assert.deepEqual(pair.map(s => s.corner).sort(), ['NE', 'NW', 'SE', 'SW']);
    // br: كل ركن في ربعه: إشارة إزاحة x/z تطابق اسم الركن
    for (const sg of pair) {
      assert.equal(Math.sign(sg.x - sg.cx), sg.corner[1] === 'E' ? 1 : -1);
      assert.equal(Math.sign(sg.z - sg.cz), sg.corner[0] === 'N' ? 1 : -1);
    }
  }
  const names = [...Object.values(STREET_NAMES.v), ...Object.values(STREET_NAMES.h)];
  assert.equal(names.length, 10);
  assert.equal(new Set(names).size, 10);
  for (const sg of signs) {
    // bn+bo: عمود ماشي على رصيف أحد الشارعين بالتناوب
    // (±11.2,±8.5)/(±8.5,±11.2) بركنين متقابلين: 1.5م بره
    // الأسفلت (7) وبعيد عن منحدر الركن (7..7.3) والزبرا
    // (<=6.3)، و2.9م+ من جذع شجرة ركنه (±8.25,±8.25).
    // استثناء bo الوحيد: جنوبي (60,60) الغربي قطعة بنزينة
    // (30..52) فالعمود (-7.6,-11.2) في شريط الرصيف بين
    // حد القطعة والبردورة، 0.6م بره الأسفلت وبره المنحدر.
    const ox = sg.x - sg.cx, oz = sg.z - sg.cz;
    const gasCorner = sg.cx === 60 && sg.cz === 60 && sg.corner === 'SW';
    // bx: ركن NE عند (-120,0) مزاح شرقًا على الرصيف (12.1,8.5)
    // حتى بصمة قاعدته .52 لا تدخل درجة مدخل العمارة الشمالية
    // (كانت داخلة .12م عند 11.2)؛ cornerOff ثابت 8.5.
    // by: 4 أركان مزاحة على رصيفها بعيدًا عن مصدّمات بناء
    // (قائم/صندوق/نخلة/قصيص) وcornerOff ثابت؛ انظر city.mjs.
    // bz: 14 ركنًا مزاحًا على رصيفه لهامش خلوص حقيقي
    // (انظر city.mjs)؛ المرآة هنا بنفس الأزواج.
    const clearOff = { '-120,-120,NE': [14.75, 8.5],
      '-120,0,NE': [13.15, 8.5], '-120,60,SE': [8.5, -12.95],
      '-60,-120,SE': [8.5, -12.95], '-60,60,NW': [-13.4, 8.5],
      '-60,60,SE': [11.4, -8.5], '-60,120,NE': [9.15, 11.2],
      '0,-120,SE': [13.8, -8.5], '0,-60,NE': [8.5, 12.95],
      '0,0,NW': [-13.4, 8.5], '0,60,SE': [8.5, -12.95],
      '60,-120,SE': [8.5, -12.95], '60,120,NE': [8.5, 12.95],
      '120,-60,NE': [8.5, 12.95] }
      [sg.cx + ',' + sg.cz + ',' + sg.corner];
    assert.ok(clearOff ? (Math.abs(ox - clearOff[0]) < 1e-9 && Math.abs(oz - clearOff[1]) < 1e-9)
      : gasCorner ? (Math.abs(ox + 7.65) < 1e-9 && Math.abs(oz + 11.2) < 1e-9)
      : ((Math.abs(Math.abs(ox) - 11.2) < 1e-9 && Math.abs(Math.abs(oz) - 8.5) < 1e-9) ||
      (Math.abs(Math.abs(ox) - 8.5) < 1e-9 && Math.abs(Math.abs(oz) - 11.2) < 1e-9)),
      'موضع عمود غير مقاس');
    assert.ok(sg.cornerOff - 7.3 >= (gasCorner ? .35 : 1.2), 'عمود على منحدر/بردورة');
    assert.ok(Math.min(Math.abs(ox), Math.abs(oz)) > 6.3, 'عمود على زبرا');
    const sx = sg.corner[1] === 'E' ? 1 : -1, sz = sg.corner[0] === 'N' ? 1 : -1;
    assert.ok(Math.hypot(ox - sx * 8.25, oz - sz * 8.25) >= 2.9, 'عمود لازق في شجرة الركن');
    // bo: صفر عمود في مدخل أو مصدّم (collider)
    for (const e of plan.entrances)
      assert.ok(Math.hypot(sg.x - e.x, sg.z - e.z) >= 1.0, 'عمود في مدخل');
    for (const c of plan.colliders)
      assert.ok(!(sg.x > c.minX && sg.x < c.maxX && sg.z > c.minZ && sg.z < c.maxZ),
        'عمود داخل مصدّم');
    // bx: بصمة القاعدة كلها (.52×.52، baseHalf=.26) لا نقطة
    // العمود بس: صفر تداخل AABB مع أي مصدّم، ولا مع درجة أي
    // مدخل (2.0م عرض × .72م بروز من الواجهة)، ولا مع أي واجهة
    // مبنى. تدقيق bw لقى قاعدة (-108.8,8.5) داخلة .12م في
    // درجة مدخل والفحص النقطي فوق عدّاها؛ ده بيقفل الثغرة
    // للـ100 يافطة كلها.
    assert.equal(sg.baseHalfX, gasCorner ? .09 : .26); // ca: قاعدة نحيفة .18م عند البنزينة
    assert.equal(sg.baseHalfZ, .26);
    const foot = { minX: sg.x - sg.baseHalfX, maxX: sg.x + sg.baseHalfX,
      minZ: sg.z - sg.baseHalfZ, maxZ: sg.z + sg.baseHalfZ };
    const hits = r => Math.min(foot.maxX, r.maxX) - Math.max(foot.minX, r.minX) > 1e-9 &&
      Math.min(foot.maxZ, r.maxZ) - Math.max(foot.minZ, r.minZ) > 1e-9;
    for (const c of plan.colliders)
      assert.ok(!hits(c), `بصمة قاعدة يافطة (${sg.x},${sg.z}) داخلة مصدّم ${c.kind}`);
    for (const e of plan.entrances) {
      const dir = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[e.face];
      const step = { minX: e.x - (dir[1] ? 1 : 0) + Math.min(0, dir[0] * e.stepDepth),
        maxX: e.x + (dir[1] ? 1 : 0) + Math.max(0, dir[0] * e.stepDepth),
        minZ: e.z - (dir[0] ? 1 : 0) + Math.min(0, dir[1] * e.stepDepth),
        maxZ: e.z + (dir[0] ? 1 : 0) + Math.max(0, dir[1] * e.stepDepth) };
      assert.ok(!hits(step), `بصمة قاعدة يافطة (${sg.x},${sg.z}) على عتبة مدخل`);
    }
    for (const b of plan.buildings)
      assert.ok(!hits(b.rect), `بصمة قاعدة يافطة (${sg.x},${sg.z}) داخلة واجهة مبنى`);
    assert.equal(sg.color, 0x1450b4); // bp: مينا أزرق أفتح
    assert.equal(sg.plateW, 2.1); assert.equal(sg.plateH, .5); // bu
    assert.equal(sg.poleH, 2.97); // bw flush مع قمة الإطار 2.70+.27
    assert.equal(sg.plates.length, 2);
    assert.equal(sg.plates[0].axis, 'v'); assert.equal(sg.plates[1].axis, 'h');
    assert.equal(sg.plates[0].name, STREET_NAMES.v[sg.cx]);
    assert.equal(sg.plates[1].name, STREET_NAMES.h[sg.cz]);
    assert.deepEqual(sg.plates[0].faces, ['E', 'W']);
    assert.deepEqual(sg.plates[1].faces, ['S', 'N']);
    // قاع اللوحة فوق راس المشاة؛ اللوحة لا مركزية
    // (dx/dz، و.7 عند بنزينة 60,60) فمداها على محورها
    // 7.10..8.80 أو حول العمود، وأقرب نقطة فيها 3م+ من
    // مركز مظلة شجرة ركنها (±7.45,±7.45، نصف قطرها
    // <=2.66) فبره المظلة، ولا نقطة عيّنة منها داخل أي
    // مبنى/جامع/مستشفى/بنزينة/خدمة (seed 20261230)
    assert.ok(sg.plateY - sg.plateH / 2 >= 2.3, 'لوحة واطية');
    const solids = [...plan.buildings.map(b => b.rect), MOSQUE.rect,
      HOSPITAL.rect, plan.gas.rect, ...plan.services.map(s => s.rect)];
    for (const pl of sg.plates) {
      assert.ok(Math.abs(pl.dx) <= .7 && Math.abs(pl.dz) <= .7);
      for (let t = -1.05; t <= 1.051; t += .05) {
        const px = sg.x + pl.dx + (pl.axis === 'h' ? t : 0);
        const pz = sg.z + pl.dz + (pl.axis === 'v' ? t : 0);
        // ركن البنزينة بلا شجرة ركن أصلًا (أقرب مظلة 15م+)
        assert.ok(gasCorner ||
          Math.hypot(px - sg.cx - sx * 7.45, pz - sg.cz - sz * 7.45) >= 2.85,
          'لوحة داخل مظلة شجرة الركن');
        for (const r of solids)
          assert.ok(!(px > r.minX && px < r.maxX && pz > r.minZ && pz < r.maxZ),
            'لوحة داخل واجهة/قطعة');
      }
    }
  }
  assert.deepEqual(planStreetNameSigns(), signs); // حتمي بلا rnd
});

test('بايات ركن ch: 477 بايًا رأسيًا وعرضيًا وقصّ مدخل البنزينة', () => {
  const bays = planParkingBays();
  assert.equal(bays.length, 477);
  const crossAxes = [-120, -60, 0, 60, 120];
  for (const b of bays) {
    assert.equal(b.len, 5.5); assert.equal(b.width, 2.2);
    assert.ok(Math.abs(b.off) + b.width / 2 <= 7, 'داخل الأسفلت لحد البردورة');
    assert.ok(Math.abs(b.off) - b.width / 2 >= 4.8 - 1e-9, 'صافي سير 9.6م بين خطي البايات');
    // خلوص >=13.5م من أي محور متقاطع: بره الزبرا (<=10.7)
    // وخط الوقوف (12.425) وصندوق التقاطع في المحورين معًا
    for (const c of crossAxes)
      assert.ok(b.along + b.len / 2 <= c - 13.5 + 1e-9 ||
        b.along - b.len / 2 >= c + 13.5 - 1e-9,
        `باي ${b.axis} عند ${b.along} قريب من تقاطع ${c}`);
    if (b.axis === 'v') {
      assert.ok([-120, -60, 60, 120].includes(b.road), 'لا بايات على الرئيسي x=0');
      assert.equal(b.x, b.road + b.off); assert.equal(b.z, b.along);
    } else {
      assert.ok([-120, -60, 0, 120].includes(b.road), 'لا بايات على العرضي الرئيسي z=60');
      assert.equal(b.z, b.road + b.off); assert.equal(b.x, b.along);
    }
  }
  assert.equal(bays.filter(b => b.axis === 'v').length, 237);
  assert.equal(bays.filter(b => b.axis === 'h').length, 240); // ch: +60 على z=120
  // كل المقاطع الرأسية الجانبية مغطاة: 4 شوارع x 5 بلوكات
  for (const r of [-120, -60, 60, 120])
    for (const f of [-106.5, -46.5, 13.5, 73.5, 133.5])
      assert.ok(bays.some(b => b.axis === 'v' && b.road === r &&
        b.along - b.len / 2 >= f - 1e-9 &&
        b.along + b.len / 2 <= f + 33 + 1e-9), `مقطع رأسي ناقص x=${r} من ${f}`);
  // cg+ch: الشوارع العرضية z=-120/-60/0/120 كاملة 5 بلوكات/شارع
  for (const r of [-120, -60, 0, 120])
    for (const f of [-106.5, -46.5, 13.5, 73.5, 133.5])
      assert.equal(bays.filter(b => b.axis === 'h' && b.road === r &&
        b.along - b.len / 2 >= f - 1e-9 &&
        b.along + b.len / 2 <= f + 33 + 1e-9).length, 12,
        `مقطع عرضي ناقص z=${r} من ${f}`);
  // قصّ البنزينة: لا باي غربي على x=60 قدام واجهتها z30..52
  assert.ok(!bays.some(b => b.axis === 'v' && b.road === 60 && b.side < 0 &&
    b.z + b.len / 2 > 30 && b.z - b.len / 2 < 52), 'باي يسد مدخل البنزينة');
});
