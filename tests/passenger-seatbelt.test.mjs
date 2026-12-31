// حزام راكب الكنبة بجهة القعدة: القاعد يمين لابس حزام كتفه
// الخارجي، وجسم الانتظار/المشي بلا حزام، وفك الحزام عند باب
// النزول بتبديل الجسم لا بمشي الحزام على الرصيف. والربط/الفك
// انتقال تدريجي بقطاعات الحزام السبعة داخل نفس الشبكة (حوض
// أولًا، قطري من الكتف، قفل أخيرًا؛ الفك يعكس) صفر مثلثات/رسم.
// Run: node tests/passenger-seatbelt.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BACK_SEAT, SEATBELT_BUCKLE_AT, SEATBELT_TIMING,
  seatbeltBuckleClickDue, seatbeltProgressStep,
  seatbeltSideForSeatX } from '../src/characters/passenger-ride.mjs';
import { PASSENGER_LOOKS, passengerLook }
  from '../src/characters/passenger-looks.mjs';
import { applySeatbeltProgress, buildPersonGeometry, makePerson }
  from '../src/characters/person.mjs';

/* جهة الكتف من موضع القعدة: الكنبة يمين -1 محليًا (اللفة π
 * تعكس x)، والسواق شمال +1 زي حزام r163، والفاسد بلا حزام. */
assert.equal(seatbeltSideForSeatX(BACK_SEAT.x), -1, 'كنبة يمين: كتف خارجي يمين');
assert.equal(seatbeltSideForSeatX(-0.38), 1, 'سواق شمال: نفس جهة r163');
assert.equal(seatbeltSideForSeatX(0), 0);
assert.equal(seatbeltSideForSeatX(NaN), 0);
assert.equal(seatbeltSideForSeatX('right'), 0);

/* كل مظهر: القاعد low +84 مثلثًا بالضبط (7 صناديق في نفس
 * الشبكة، صفر رسم جديد) وتحت سقف low المعلن 4400. */
let poolDelta = 0;
for (let i = 0; i < PASSENGER_LOOKS.length; i++) {
  const plain = buildPersonGeometry(passengerLook(i, { detail: 'low' }));
  const belted = buildPersonGeometry(passengerLook(i,
    { detail: 'low', seatbelt: seatbeltSideForSeatX(BACK_SEAT.x) }));
  assert.equal(belted.triangles - plain.triangles, 84,
    `${PASSENGER_LOOKS[i].name}: حزام 7 صناديق في نفس الشبكة`);
  assert.ok(belted.triangles <= 4400,
    `${PASSENGER_LOOKS[i].name}/low محزّم ${belted.triangles} فوق سقف 4400`);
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

/* قطاعات الانتقال: 7 قطاعات (5 قطري كتف→حوض + حوض + قفل)
 * بفهارس نهائية ومراكز ونوافذ متتابعة، وبلا حزام = لا قطاعات. */
{
  const belted = buildPersonGeometry({ detail: 'low', seatbelt: -1 });
  const plain = buildPersonGeometry({ detail: 'low' });
  assert.equal(belted.seatbelt.side, -1);
  assert.deepEqual(belted.seatbelt.segments.map(x => x.kind),
    ['diagonal', 'diagonal', 'diagonal', 'diagonal', 'diagonal', 'lap', 'buckle'],
    '7 قطاعات: 5 قطري + حوض + قفل');
  assert.deepEqual(plain.seatbelt, { side: 0, segments: [] },
    'بلا حزام: جهة صفر ولا قطاعات');
  const seg = belted.seatbelt.segments;
  assert.ok(seg[5].window[0] === 0 && seg[5].window[1] < seg[6].window[0],
    'نافذة الحوض أولًا والقفل أخيرًا');
  for (let i = 1; i < 5; i++)
    assert.ok(seg[i].window[0] > seg[i - 1].window[0]
      && seg[i].center[1] < seg[i - 1].center[1],
      'القطري يمتد من الكتف للحوض بنوافذ متأخرة نزولًا');
  for (const x of seg) {
    assert.ok(x.vertices.length >= 24 && x.base.length === x.vertices.length * 3,
      `${x.kind}: رؤوس نهائية ولقطة استعادة لكل رأس`);
    assert.ok(x.vertices.every(vi => vi >= 0 && vi < belted.vertices));
  }

  /* انكماش عند 0: كل رأس حزام على مركز قطاعه، وباقي الجسم
   * حرفيًا كما هو، والمثلثات لا تتغير (نفس الشبكة). */
  const orig = Float32Array.from(belted.positions);
  const beltVerts = new Set(seg.flatMap(x => x.vertices));
  assert.equal(applySeatbeltProgress(belted.positions, belted.seatbelt, 0), 0);
  for (const x of seg) for (const vi of x.vertices)
    assert.ok(Math.hypot(belted.positions[vi * 3] - x.center[0],
      belted.positions[vi * 3 + 1] - x.center[1],
      belted.positions[vi * 3 + 2] - x.center[2]) < 1e-6,
      `${x.kind} منكمش لمركزه عند 0`);
  for (let vi = 0; vi < belted.vertices; vi++) {
    if (beltVerts.has(vi)) continue;
    assert.equal(belted.positions[vi * 3], orig[vi * 3]);
    assert.equal(belted.positions[vi * 3 + 1], orig[vi * 3 + 1]);
    assert.equal(belted.positions[vi * 3 + 2], orig[vi * 3 + 2]);
  }

  /* تدرج عند 0.5: الحوض كامل، القطري يتناقص من الكتف للحوض،
   * والقفل لسه صفر — وتكرار التطبيق لا يراكم انكماشًا. */
  const scaleOf = x => {
    let r = 0, rb = 0;
    x.vertices.forEach((vi, i) => {
      r = Math.max(r, Math.hypot(belted.positions[vi * 3] - x.center[0],
        belted.positions[vi * 3 + 1] - x.center[1],
        belted.positions[vi * 3 + 2] - x.center[2]));
      rb = Math.max(rb, Math.hypot(x.base[i * 3] - x.center[0],
        x.base[i * 3 + 1] - x.center[1], x.base[i * 3 + 2] - x.center[2]));
    });
    return r / rb;
  };
  applySeatbeltProgress(belted.positions, belted.seatbelt, 0.5);
  const half = Float32Array.from(belted.positions);
  applySeatbeltProgress(belted.positions, belted.seatbelt, 0.5);
  assert.deepEqual(belted.positions, half, 'تطبيق متكرر بلا تراكم');
  const scales = seg.map(scaleOf);
  assert.ok(Math.abs(scales[5] - 1) < 1e-6, 'حوض كامل عند 0.5');
  assert.ok(scales[0] > scales[1] && scales[1] > scales[2]
    && scales[2] > scales[3] && scales[3] < 1e-4 && scales[4] < 1e-4,
    `قطري متدرج كتف→حوض عند 0.5 (${scales.map(v => v.toFixed(2)).join('/')})`);
  assert.ok(scales[6] < 1e-4, 'قفل لسه مختفي عند 0.5');

  /* استعادة عند 1 حرفيًا بعد 0 و0.5، وقيم بره النطاق تُقص. */
  assert.equal(applySeatbeltProgress(belted.positions, belted.seatbelt, 1), 1);
  assert.deepEqual(belted.positions, orig, 'استعادة كاملة عند 1');
  assert.equal(applySeatbeltProgress(belted.positions, belted.seatbelt, 2), 1);
  assert.deepEqual(belted.positions, orig);
  assert.equal(applySeatbeltProgress(belted.positions, belted.seatbelt, -1), 0);
  applySeatbeltProgress(belted.positions, belted.seatbelt, 1);
}

/* توقيت الربط/الفك وخطوته النقية: 0.55ث ربطًا و0.40ث فكًا،
 * بلا تجاوز، والإيقاف (dt=0) والفاسد بلا حركة. */
assert.deepEqual(SEATBELT_TIMING, { buckle: 0.55, unbuckle: 0.40 });
assert.equal(seatbeltProgressStep(0, 1, SEATBELT_TIMING.buckle), 1);
assert.ok(Math.abs(seatbeltProgressStep(0, 1, 0.275) - 0.5) < 1e-9);
assert.equal(seatbeltProgressStep(1, 0, SEATBELT_TIMING.unbuckle), 0);
assert.ok(Math.abs(seatbeltProgressStep(1, 0, 0.2) - 0.5) < 1e-9);
assert.equal(seatbeltProgressStep(0.9, 1, 10), 1, 'لا تجاوز الهدف');
assert.equal(seatbeltProgressStep(0.1, 0, 10), 0, 'لا تجاوز الصفر');
assert.equal(seatbeltProgressStep(0.5, 1, 0), 0.5, 'إيقاف: لا حركة');
assert.equal(seatbeltProgressStep(0.5, 0, -1), 0.5);
assert.equal(seatbeltProgressStep(0.5, 1, NaN), 0.5);
assert.equal(seatbeltProgressStep(0.5, NaN, 1), 0.5, 'هدف فاسد: ثبات');

/* طقة القفل عند عبور نافذته المرئية [0.82,1] لا عند بدء
 * السحب: محاكاة 60fps من 0 ل1 تعطي طقة واحدة عند ~0.45ث،
 * وفك/عكس قبل العتبة/ثبات/فساد بلا طقة، وقفزة طويلة طقة. */
assert.equal(SEATBELT_BUCKLE_AT, 0.82);
{
  let p = 0, clicks = 0, clickAt = -1;
  for (let f = 1; f <= 60; f++) {
    const next = seatbeltProgressStep(p, 1, 1 / 60);
    if (seatbeltBuckleClickDue(p, next, 1)) { clicks++; clickAt = f / 60; }
    p = next;
  }
  assert.equal(p, 1);
  assert.equal(clicks, 1, 'طقة قفل واحدة في الربط الكامل');
  assert.ok(clickAt >= 0.45 && clickAt <= 0.467,
    `طقة عند ظهور القفل ~0.45ث لا عند 0 (${clickAt.toFixed(3)}ث)`);
}
assert.equal(seatbeltBuckleClickDue(0, 0.4, 1), false, 'قبل القفل: لا طقة');
assert.equal(seatbeltBuckleClickDue(0.81, 0.82, 1), true, 'عبور العتبة: طقة');
assert.equal(seatbeltBuckleClickDue(0.82, 1, 1), false, 'بعد العتبة: لا تكرار');
assert.equal(seatbeltBuckleClickDue(0, 1, 1), true, 'قفزة فريم طويلة: طقة واحدة');
assert.equal(seatbeltBuckleClickDue(1, 0.5, 0), false, 'فك: لا طقة ربط');
assert.equal(seatbeltBuckleClickDue(0.5, 0.4, 0), false, 'عكس قبل العتبة: لا طقة');
assert.equal(seatbeltBuckleClickDue(0.5, 0.5, 1), false, 'إيقاف/ثبات: لا طقة');
assert.equal(seatbeltBuckleClickDue(NaN, 1, 1), false);
assert.equal(seatbeltBuckleClickDue(0, Infinity, 1), false);
assert.equal(seatbeltBuckleClickDue(0, 1, NaN), false);

/* makePerson: افتراضي مربوط كامل، والضبط يغطي هندسة far فلا
 * حزام كامل يرجع فجأة عند تبديل LOD أثناء الانتقال. */
{
  class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; } }
  class Obj { constructor() { this.children = []; this.userData = {};
      this.position = new V3(); this.rotation = { x: 0, y: 0, z: 0 };
      this.scale = { set() {}, setScalar() {} }; }
    add(...cs) { this.children.push(...cs); } bind() {} }
  class Geo { constructor() { this.attributes = {}; }
    setAttribute(n, a) { this.attributes[n] = a; }
    setIndex(i) { this.index = i; } }
  const THREE = { Group: Obj, SkinnedMesh: class extends Obj {
      constructor(g, m) { super(); this.geometry = g; this.material = m; } },
    Bone: class extends Obj {},
    Skeleton: class { constructor(b) { this.bones = b; } },
    Sphere: class { constructor(c, r) { this.center = c; this.radius = r; } },
    Vector3: V3, BufferGeometry: Geo,
    BufferAttribute: class { constructor(a, n) { this.array = a; this.itemSize = n; } },
    MeshStandardMaterial: class { constructor(o) { Object.assign(this, o); } },
    DoubleSide: 2 };
  const person = makePerson(THREE, { detail: 'low', farLod: true,
    seatbelt: -1, phone: false, texture: false });
  assert.equal(person.userData.seatbeltProgress, 1, 'افتراضي مربوط كامل');
  const lowPos = () => person.userData.mesh.geometry.attributes.position.array;
  const freshLow = buildPersonGeometry({ detail: 'low', seatbelt: -1 }).positions;
  const freshFar = buildPersonGeometry({ detail: 'far', seatbelt: -1 }).positions;
  assert.deepEqual(lowPos(), freshLow);
  assert.equal(person.userData.setSeatbeltProgress(0), 0);
  assert.equal(person.userData.seatbeltProgress, 0);
  assert.notDeepEqual(lowPos(), freshLow, 'low منكمش عند 0');
  person.userData.setDetailDistance(30);
  assert.equal(person.userData.farDetailOn, true);
  assert.notDeepEqual(lowPos(), freshFar, 'far منكمش كمان: لا رجوع فجائي');
  assert.equal(person.userData.setSeatbeltProgress(1), 1);
  assert.deepEqual(lowPos(), freshFar, 'far مستعاد عند 1');
  person.userData.setDetailDistance(10);
  assert.deepEqual(lowPos(), freshLow, 'low مستعاد عند 1');
  assert.equal(person.userData.setSeatbeltProgress(NaN), 1, 'فاسد لا يحرك');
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

/* توصيل الانتقال في المضيف: راكب يبدأ مفكوكًا عند passengerIn
 * ويفك عند startAlighting بطقة قبل الباب، سواق يربط تدريجيًا
 * عند ظهوره قاعدًا وطقة فك عند نزوله، خطوة كل فريم تقف مع
 * الإيقاف، ومشوار مستعاد dropoff مربوط من الأول. */
assert.ok(idx.includes('seatbeltProgressStep'),
  'المضيف يستورد خطوة تقدم الحزام');
assert.ok(idx.includes('startSeatbelt(seatedPassenger, 1, 0)')
  && idx.indexOf('startSeatbelt(seatedPassenger, 1, 0)')
    < idx.indexOf("slice?.event?.('passengerIn')"),
  'ربط الراكب يبدأ مفكوكًا عند passengerIn قبل صوت القفل');
assert.ok(idx.includes('startSeatbelt(seatedPassenger, 0)'),
  'فك الراكب يبدأ عند startAlighting');
{
  const alight = idx.slice(idx.indexOf('function startAlighting'),
    idx.indexOf('function walkRideMesh'));
  assert.ok(alight.indexOf("slice?.sfx?.('belt')") >= 0
    && alight.indexOf("slice?.sfx?.('belt')")
      < alight.indexOf("slice?.event?.('doorOpen')"),
    'طقة فك الراكب قبل صوت الباب');
  const toggle = idx.slice(idx.indexOf('function toggleHeroMode'),
    idx.indexOf("$('phoneBtn').onclick"));
  assert.ok(toggle.includes("startSeatbelt(seatedHero, 0); slice?.sfx?.('belt')"),
    'طقة فك السواق عند نزوله في toggleHeroMode');
  assert.ok(toggle.includes('startSeatbelt(seatedHero, 1, 0)'),
    'حزام السواق يربط تدريجيًا عند ركوبه');
}
assert.ok(idx.includes("startSeatbelt(seatedHero, 1, 0); slice?.sfx?.('key'); }"),
  'بدء الوردية: مفتاح فوري وطقة الحزام مؤجلة لقفلها المرئي');
assert.ok(idx.includes('seatbeltBuckleClickDue(prev, next, target)')
  && idx.includes("if (seatbeltBuckleClickDue(prev, next, target)) slice?.sfx?.('belt');"),
  'طقة الربط مركزية عند عبور عتبة القفل في stepSeatbelts');
{
  const toggle = idx.slice(idx.indexOf('function toggleHeroMode'),
    idx.indexOf("$('phoneBtn').onclick"));
  const enter = toggle.slice(toggle.indexOf('startSeatbelt(seatedHero, 1, 0)'));
  assert.ok(!enter.includes("slice?.sfx?.('belt')"),
    'ركوب السواق: لا طقة حزام فورية قبل امتداده');
  const audio = readFileSync(new URL('../src/ui/touha/audio-engine.mjs',
    import.meta.url), 'utf8');
  const pin = audio.slice(audio.indexOf("name === 'passengerIn'"),
    audio.indexOf("name === 'fare'"));
  assert.ok(!pin.includes('delay: 0.22'),
    'passengerIn خبطة باب بس: لا طقة حزام مبكرة/مكررة بعد 0.22ث');
  assert.ok(idx.includes("slice.setJobStage('dropoff', { sound: false }); slice?.sfx?.('carrySet');"),
    'استلام دليفري: خبطة صندوق لا صوت باب/حزام راكب شبحي');
}
assert.ok(idx.includes('stepSeatbelts(gamePaused ? 0 : dt)'),
  'خطوة الحزام كل فريم وتقف مع الإيقاف');
assert.ok(idx.includes('setSeatbeltInstant(seatedPassenger, 1)'),
  'مشوار مستعاد dropoff: راكب مربوط من الأول');

console.log('passenger-seatbelt: OK (+84 visible tris, +0 draws, gradual buckle/unbuckle, buckle click at 0.82)');
