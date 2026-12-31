import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCity, planFacadeDepth, validatePlacement, buildCity, FACE_DIR }
  from '../src/city/city.mjs';

// عمق واجهة r199: كرانيش أدوار أمامية/جانبية + ماسورة صرف + عتبة
// محل بدرجتين + عارضة محل بلا مظلة، ملحومة في Mesh المباني القائم.
test('حتمية وكثافة: كورنيش لكل دور شارعي تقريبًا وماسورة لكل مبنى', () => {
  const plan = planCity(20261230);
  const depth = planFacadeDepth(plan);
  assert.deepEqual(planFacadeDepth(plan).items, depth.items);
  assert.equal(depth.pipes, plan.buildings.length);
  assert.equal(depth.items.filter(it => it.kind === 'threshold').length, 0); // عتبات مدفونة حذفت 16:45
  assert.ok(depth.cornices > 1500, `cornices ${depth.cornices}`);
  assert.ok(depth.headers > 20, `headers ${depth.headers}`);
  assert.ok(depth.variants >= 10, `variants ${depth.variants}`);
  // مثلثات محسوبة بالضبط: كورنيش/عارضة بلا سطح 4، عتبة عليا 8
  // وسفلى بلا جانبين 4، وباقيها (ماسورة/بواكي) 6
  assert.equal(depth.tris, depth.items.reduce((a, it) =>
    a + ((it.kind === 'cornice' || it.kind === 'header') && !it.top ? 4
      : it.kind === 'pipe' ? 2 : 6), 0)); // ماسورة بلا جانبين ملاصقين للحائط
  // بواكي محلات عميقة: أغلب المحلات بعمق حيّها، وقلة بلا بواكي
  assert.ok(depth.portals > plan.signs.length * .8,
    `portals ${depth.portals}/${plan.signs.length}`);
  assert.ok(depth.portals < plan.signs.length, 'كل المحلات قالب واحد');
  const jambs = depth.items.filter(it => it.kind === 'portal-jamb');
  const soffits = depth.items.filter(it => it.kind === 'portal-soffit');
  assert.equal(jambs.length, depth.portals * 2);
  assert.ok(soffits.length >= depth.portals);
  assert.equal(depth.portalTris, (jambs.length + soffits.length) * 6);
  for (const it of [...jambs, ...soffits]) {
    assert.ok(it.depth >= .5 && it.depth <= .85, `عمق بواكي ${it.depth}`);
    assert.ok(it.protrusion <= .85);
  }
  for (const it of jambs) assert.ok(it.y - it.h / 2 <= .18 + 1e-9 &&
    Math.abs(it.y + it.h / 2 - 3.02) < 1e-9, 'جدار بواكي لا يصل الأرض/السقف');
  for (const it of soffits) assert.ok(Math.abs(it.y - it.h / 2 - 2.90) < 1e-9,
    'بطن سقف البواكي ليس 2.90م');
  assert.ok(depth.tris < 15000, `tris ${depth.tris}`);
});

test('مواضع آمنة بعدة بذور: لا سد رصيف/أسفلت/مدخل ولا تغطية نقطة محل', () => {
  for (const seed of [20261230, 7, 1, 42, 2026]) {
    const plan = planCity(seed);
    assert.deepEqual(validatePlacement(plan), [], `seed ${seed}`);
    const depth = planFacadeDepth(plan);
    for (const it of depth.items) {
      const b = plan.buildings[it.building];
      const span = (it.face === 'S' || it.face === 'N') ? b.w : b.d;
      assert.ok(Math.abs(it.u) + it.w / 2 <= span / 2 + 1e-9,
        `seed ${seed} ${it.kind} خارج واجهته`);
      assert.ok(it.protrusion <= .86, `${it.kind} بروز ${it.protrusion}`);
      if (it.kind === 'cornice') {
        // على بلاطة دورها، قاعها فوق الراس، ولا كورنيش أمامي أرضي
        // يخترق يافطة/مظلة المحل
        assert.ok(Math.abs(it.y + .04 - it.floor * 3.1) < 1e-9);
        assert.ok(it.y - it.h / 2 >= 2.9, `كورنيش واطي ${it.y}`);
        assert.ok(!(it.floor === 1 && it.face === b.face));
        assert.ok(it.face === b.face || it.face === (b.ox > 0 ? 'E' : 'W'),
          'كورنيش على وجه جار/ظهر');
      }
      if (it.kind === 'pipe') assert.ok(it.protrusion <= .14);
      if (it.kind === 'threshold') {
        assert.ok(it.y + it.h / 2 <= .18 + 1e-9, 'عتبة عالية تسد المشي');
        const e = plan.entrances[it.building];
        assert.ok(Math.abs(it.u - e.offset) > it.w / 2 + 1.15,
          'عتبة محل فوق باي مدخل العمارة');
        const spot = plan.shopSpots.find(s => s.building === it.building);
        const dir = FACE_DIR[it.face];
        const front = (it.face === 'S' || it.face === 'N') ? b.d / 2 : b.w / 2;
        const fx = b.x + dir[0] * front, fz = b.z + dir[1] * front;
        assert.ok((spot.x - fx) * dir[0] + (spot.z - fz) * dir[1] >
          it.protrusion + .4,
          'عتبة تصل لنقطة تفاعل المحل');
      }
      if (it.kind === 'header') {
        assert.ok(b.shop && (b.shop.awning === 'none' ||
          b.shop.awning === 'roller_shutter_half'),
          'عارضة تحت مظلة قماش تخترق ميلها');
        assert.ok(it.y - it.h / 2 >= 3.2 && it.y + it.h / 2 <= 3.52,
          'عارضة تلمس العتب أو إطار اليافطة');
      }
    }
    // كل مبنى له كورنيش أمامي وجانبي في الأدوار العليا لا وجه واحد
    for (let i = 0; i < plan.buildings.length; i++) {
      const faces = new Set(depth.items.filter(it =>
        it.building === i && it.kind === 'cornice').map(it => it.face));
      assert.equal(faces.size, 2, `seed ${seed} building ${i} faces`);
    }
  }
});

test('بناء: صفر draw calls جديدة وchunkTris كما هو والمثلثات محسوبة', () => {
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
  class Color { constructor(h=0xffffff){if(typeof h==='string')h=parseInt(h.slice(1),16);
      this.r=((h>>16)&255)/255;this.g=((h>>8)&255)/255;this.b=(h&255)/255;}
    multiplyScalar(k){this.r*=k;this.g*=k;this.b*=k;return this;} }
  const THREE = { Group:Obj, Object3D:class extends Obj{constructor(){super();this.matrix={clone:()=>({})};}},
    Mesh, InstancedMesh:Inst, BoxGeometry:Geo, PlaneGeometry:Geo, CylinderGeometry:Geo,
    SphereGeometry:Geo, ConeGeometry:Geo, CircleGeometry:Geo, BufferGeometry:Geo, Float32BufferAttribute:Attr,
    Vector3:V3, Vector2:class{constructor(x,y){this.x=x;this.y=y;}}, Color,
    Matrix4:class{compose(){}}, Quaternion:class{setFromAxisAngle(){return this;}},
    MeshStandardMaterial:class{constructor(o){Object.assign(this,o);}},
    MeshBasicMaterial:class{constructor(o){Object.assign(this,o);}},
    SRGBColorSpace:'srgb', RepeatWrapping:1, DoubleSide:2, AdditiveBlending:2 };
  const plan = planCity(20261230);
  const depth = planFacadeDepth(plan);
  const city = buildCity(THREE, { seed: 20261230 });
  assert.equal(city.stats.facadeDepthTris, depth.tris);
  assert.equal(city.stats.facadeDepthCornices, depth.cornices);
  assert.equal(city.stats.facadeDepthPipes, depth.pipes);
  assert.equal(city.stats.facadeDepthThresholds, 0);
  assert.equal(city.stats.facadeDepthHeaders, depth.headers);
  assert.equal(city.stats.shopPortals, depth.portals);
  assert.equal(city.stats.shopPortalTris, depth.portalTris);
  // مصدّم لكل جدار بواكي بقمته المرئية
  const jambColliders = city.colliders.filter(c => c.kind === 'portal-jamb');
  assert.equal(jambColliders.length, depth.portals * 2);
  for (const c of jambColliders) assert.equal(c.top, 3.02);
  // سقوف r198 كما هي: العمق في Mesh المباني لا bucket جديد
  assert.ok(city.stats.drawCalls <= 61, `drawCalls ${city.stats.drawCalls}`);
  assert.ok(city.stats.chunkTris < 82000, `chunkTris ${city.stats.chunkTris}`); // سقف city.test الحالي؛ 68000 كان r198 وتجاوزه الأساس قبل هذا الباتش
  assert.deepEqual(city.stats.violations, []);
});
