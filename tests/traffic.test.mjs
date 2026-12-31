// tests/traffic.test.mjs — اختبارات وحدة مرور تمارا: node tests/traffic.test.mjs
import assert from 'node:assert/strict';
import {
  buildLaneGraph, positionOnEdge, chooseNextEdge,
  idmAcceleration, makeVehicle, stepTraffic, vehiclePosition, VEHICLE_LENGTH,
  spawnVehicles, SPAWN_MIN_GAP, SPAWN_BUMPER_GAP, spawnMinGap,
  planHostTraffic, VEHICLE_TYPES, typeFromDraw,
  pairLength, vehicleLength, turningZebraYieldGap, turnInfo, bumpCruiseCap, brakeLightStep, BRAKE_LIGHT, parkBrakeLight, resumeBrakeLight, brakeTailEmissive, brakeHoldState,
} from '../src/roads/traffic.mjs';
import { planTrafficSignals, signalGapFor, signalPhaseAt, SIGNAL_CYCLE, pedestrianState } from '../src/roads/signals.mjs'; // r187 طاعة الإشارة

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };
const mulberry32 = seed => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

const centers = [-180, -120, -60, 0, 60, 120, 180]; // CITY=360, BLOCK=60 زي index
const graph = buildLaneGraph(centers, 60);

check('الرسم: 49 عقدة و168 حافة موجهة', () => {
  assert.equal(graph.nodes.length, 49);
  assert.equal(graph.edges.length, 168);
  for (const e of graph.edges) assert.equal(e.length, 60);
});

check('إزاحات الحارات سير يمين زي مصر (رأسي -3.4، أفقي +3.4 لاتجاه +1)', () => {
  const v = graph.edges.find(e => e.vertical && e.dir === 1 && e.lane === 0);
  const h = graph.edges.find(e => !e.vertical && e.dir === 1 && e.lane === 0);
  assert.equal(positionOnEdge(graph, v, 0).x, -3.4);
  assert.equal(positionOnEdge(graph, h, 0).z, 3.4);
  assert.equal(positionOnEdge(graph, v, 60).z - positionOnEdge(graph, v, 0).z, 60);
});

check('لا يوتيرن في تقاطع داخلي، والمستقيم ممكن', () => {
  const rng = mulberry32(7);
  const intoCenter = graph.edges.find(e => e.to === 24 && e.vertical && e.dir === 1); // عقدة المركز (0,0)
  let straight = 0;
  for (let i = 0; i < 300; i++) {
    const next = chooseNextEdge(graph, intoCenter, rng);
    assert.ok(!(next.from === intoCenter.to && next.to === intoCenter.from), 'يوتيرن ممنوع');
    if (next.vertical && next.dir === 1) straight++;
  }
  assert.ok(straight > 100, 'المستقيم مرجّح فعلًا: ' + straight);
});

check('IDM: طريق فاضي يسرّع، وقائد قريب يفرمل، ووقوف خلف واقف', () => {
  assert.ok(idmAcceleration({ speed: 2, cruise: 10 }) > 1.5);
  assert.ok(Math.abs(idmAcceleration({ speed: 10, cruise: 10 })) < 0.01);
  assert.ok(idmAcceleration({ speed: 10, cruise: 10, gap: 6, leaderSpeed: 0 }) < -2);
  assert.ok(idmAcceleration({ speed: 0, cruise: 10, gap: 2, leaderSpeed: 0 }) <= 0.01);
});

check('مدخلات فاسدة لا تولّد NaN', () => {
  const v = makeVehicle(graph.edges[0], { s: NaN, speed: NaN, cruise: NaN });
  stepTraffic(graph, [v], NaN, mulberry32(1));
  assert.ok(Number.isFinite(v.s) && Number.isFinite(v.speed));
  assert.equal(buildLaneGraph(null, NaN).edges.length, 0);
});

check('محاكاة 120 ثانية: 16 عربية تلف وتكمل بلا اختراق ولا NaN ولا خروج من الشبكة', () => {
  const rng = mulberry32(42);
  const vehicles = [];
  for (let i = 0; i < 16; i++) {
    const edge = graph.edges[Math.floor(rng() * graph.edges.length)];
    vehicles.push(makeVehicle(edge, { s: rng() * 50, speed: 5 + rng() * 5, cruise: 7 + rng() * 6 }));
  }
  const startEdges = new Set(vehicles.map(v => v.edge.id));
  let turns = 0, minCenterGap = Infinity;
  const prevEdge = vehicles.map(v => v.edge.id);
  for (let t = 0; t < 120; t += 1 / 30) {
    stepTraffic(graph, vehicles, 1 / 30, rng);
    vehicles.forEach((v, i) => {
      assert.ok(Number.isFinite(v.s) && Number.isFinite(v.speed));
      assert.ok(v.s >= 0 && v.s <= v.edge.length);
      assert.ok(v.speed >= 0 && v.speed <= 17);
      if (v.edge.id !== prevEdge[i]) { turns++; prevEdge[i] = v.edge.id; }
      const p = positionOnEdge(graph, v.edge, v.s);
      assert.ok(Math.abs(p.x) <= 184 && Math.abs(p.z) <= 184, 'بره المدينة');
    });
    for (const a of vehicles) for (const b of vehicles)
      if (a !== b && a.edge.id === b.edge.id && b.s > a.s)
        minCenterGap = Math.min(minCenterGap, b.s - a.s);
  }
  assert.ok(turns > 100, 'لفات كفاية: ' + turns);
  assert.ok(minCenterGap > VEHICLE_LENGTH * 0.75, 'أقل فجوة مركزية: ' + minCenterGap.toFixed(2));
  console.log('   لفات/عبور تقاطعات:', turns, '| أقل فجوة مركزية (م):', minCenterGap.toFixed(2),
    '| حواف بداية مختلفة:', startEdges.size);
});

check('حتمية: نفس البذرة = نفس النتيجة', () => {
  const run = () => {
    const rng = mulberry32(99);
    const vs = [makeVehicle(graph.edges[10], { s: 5, speed: 8, cruise: 11 })];
    for (let t = 0; t < 30; t += 1 / 30) stepTraffic(graph, vs, 1 / 30, rng);
    return [vs[0].edge.id, +vs[0].s.toFixed(6), +vs[0].speed.toFixed(6)];
  };
  assert.deepEqual(run(), run());
});

check('طابور على حافة واحدة: السريع ورا البطيء يهدي ولا يخترقه', () => {
  const edge = graph.edges.find(e => e.vertical && e.dir === 1 && e.lane === 0 && graph.nodes[e.from].z === -180);
  const slow = makeVehicle(edge, { s: 45, speed: 4, cruise: 4 });
  const fast = makeVehicle(edge, { s: 20, speed: 13, cruise: 13 });
  let minGap = Infinity;
  for (let t = 0; t < 20; t += 1 / 30) {
    stepTraffic(graph, [slow, fast], 1 / 30, () => 0); // rng=0 يختار المستقيم المرجّح أولًا
    if (slow.edge.id === fast.edge.id && slow.s > fast.s)
      minGap = Math.min(minGap, slow.s - fast.s - VEHICLE_LENGTH);
    assert.ok(fast.speed >= 0);
  }
  assert.ok(minGap > 0.5, 'فجوة صافية دنيا: ' + minGap.toFixed(2));
  console.log('   فجوة صافية دنيا في الطابور (م):', minGap.toFixed(2));
});

check('لا فرملة وهمية: عربية في الحارة المعاكسة أو خروج لفة تانية ما تفرملكش', () => {
  const edge = graph.edges.find(e => e.vertical && e.dir === 1 && e.lane === 0 && graph.nodes[e.to].z === 0);
  const reverse = graph.edges.find(e => e.from === edge.to && e.to === edge.from);
  const turnExit = graph.edges.find(e => e.from === edge.to && !e.vertical && e.dir === 1);
  const straight0 = graph.edges.find(e => e.from === edge.to && e.vertical && e.dir === 1 && e.lane === 0);
  for (const otherEdge of [reverse, turnExit]) {
    const v = makeVehicle(edge, { s: 55, speed: 9, cruise: 9 });
    v.nextEdge = straight0;
    const other = makeVehicle(otherEdge, { s: 2, speed: 9, cruise: 9 });
    for (let t = 0; t < 1; t += 1 / 30) stepTraffic(graph, [v, other], 1 / 30, () => 0);
    // r246: مطب الرئيسي z=30 على بعد ~33م يهدئها شرعيًا ل~8.5،
    // فالعتبة 8.2 تفرّق فرملة المطب عن فرملة وهمية للعربية التانية.
    assert.ok(v.speed > 8.2, 'سرعة بعد ثانية: ' + v.speed.toFixed(2));
  }
  // والقائد على الخروج المختار نفسه لسه بيفرملك قبل اللفة
  const v = makeVehicle(edge, { s: 55, speed: 9, cruise: 9 });
  const straight = graph.edges.find(e => e.from === edge.to && e.vertical && e.dir === 1 && e.lane === 0);
  v.nextEdge = straight; // المسار المختار مسبقًا هو المستقيم
  const leader = makeVehicle(straight, { s: 1, speed: 0, cruise: 4 });
  for (let t = 0; t < 1; t += 1 / 30) stepTraffic(graph, [v, leader], 1 / 30, () => 0);
  assert.ok(v.speed < 6, 'فرملة خلف قائد واقف بعد التقاطع: ' + v.speed.toFixed(2));
});

check('شبكة غير منتظمة: طول الحافة من التباعد الفعلي، والمراكز المكررة تتلغي', () => {
  const g2 = buildLaneGraph([-180, -60, 0, 180], 60);
  assert.deepEqual([...new Set(g2.edges.map(e => e.length))].sort((a, b) => a - b), [60, 120, 180]);
  assert.equal(buildLaneGraph([0, 0, 60], 60).nodes.length, 4);
});

check('معاملات IDM فاسدة ترجع تسارعًا منتهيًا لا NaN', () => {
  for (const bad of [{ aMax: NaN }, { brake: NaN }, { s0: Infinity }, { headway: NaN }])
    assert.ok(Number.isFinite(idmAcceleration({ speed: 5, cruise: 10, gap: 8, leaderSpeed: 3, ...bad })));
});

check('عوائق المضيف: فرملة خلف تاكسي واقف وماشي، ولا فرملة لمعاكس/رصيف/ورا', () => {
  const edge = graph.edges.find(e => e.vertical && e.dir === 1 && e.lane === 0 && graph.nodes[e.from].z === -60);
  const run = (obs, secs = 8, move = null) => {
    const v = makeVehicle(edge, { s: 20, speed: 9, cruise: 9 });
    // خروج مستقيم مثبّت: تهدئة اللفة عند التقاطع ما تلوثش قياس الفرملة للعائق
    v.nextEdge = graph.outgoing.get(edge.to).find(e => e.vertical && e.dir === 1 && e.lane === 0);
    for (let t = 0; t < secs; t += 1 / 30) { if (move) move(obs, 1 / 30); stepTraffic(graph, [v], 1 / 30, () => 0, [obs]); }
    return v;
  };
  // تاكسي واقف في الحارة عند s=50: وقفة صدام-لصدام بلا اختراق
  const taxi = run({ x: -3.4, z: -10, halfLength: 2.3, corridor: 2.15 });
  assert.ok(taxi.speed < 0.5 && taxi.s > 40 && taxi.s < 44.5, `تاكسي: s=${taxi.s.toFixed(2)} v=${taxi.speed.toFixed(2)}`);
  // ماشي داخل الطريق عند نفس النقطة: وقفة أقرب بجسمه الصغير
  const ped = run({ x: -3.4, z: -10, halfLength: 0.35, corridor: 1.55 });
  assert.ok(ped.speed < 0.5 && ped.s > 42 && ped.s < 46.5, `ماشي: s=${ped.s.toFixed(2)} v=${ped.speed.toFixed(2)}`);
  // حارة معاكسة ورصيف وورا العربية: لا فرملة وهمية
  for (const obs of [{ x: 3.4, z: -10, halfLength: 2.3, corridor: 2.15 },
                     { x: -9.4, z: -10, halfLength: 0.35, corridor: 1.55 },
                     { x: -3.4, z: -50, halfLength: 2.3, corridor: 2.15 }]) {
    const v = run(obs, 2);
    assert.ok(v.speed > 8.5, 'فرملة وهمية: ' + v.speed.toFixed(2));
  }
  // تاكسي متحرك بسرعة قريبة: متابعة لا وقفة حائط
  const moving = { x: -3.4, z: -10, halfLength: 2.3, corridor: 2.15, vz: 8 };
  const follow = run(moving, 4, (o, dt) => { o.z += 8 * dt; });
  assert.ok(follow.speed > 6, 'متابعة تاكسي متحرك: ' + follow.speed.toFixed(2));
  // سقف الفرملة
  assert.ok(idmAcceleration({ speed: 13, cruise: 13, gap: 0.5, leaderSpeed: 0 }) >= -14);
});

check('أولوية تقاطع: متعامدتان بكل فروق التوقيت لا تتطابقان وكلتاهما تعدي', () => {
  const center = graph.nodes.find(n => n.x === 0 && n.z === 0).id;
  const straight = e => graph.edges.find(x => x.from === e.to && x.vertical === e.vertical && x.dir === e.dir && x.lane === e.lane);
  const Ae = graph.edges.find(e => e.vertical && e.dir === 1 && e.lane === 0 && e.to === center);
  const Be = graph.edges.find(e => !e.vertical && e.dir === 1 && e.lane === 0 && e.to === center);
  const run = (vehicles, secs = 25) => {
    let md = Infinity;
    const start = vehicles.map(v => v.edge.id);
    for (let t = 0; t < secs; t += 1 / 30) {
      stepTraffic(graph, vehicles, 1 / 30, () => 0);
      for (const a of vehicles) for (const b of vehicles) if (a !== b) {
        const pa = vehiclePosition(graph, a), pb = vehiclePosition(graph, b);
        md = Math.min(md, Math.hypot(pa.x - pb.x, pa.z - pb.z));
      }
    }
    return { md, passed: vehicles.every((v, i) => v.edge.id !== start[i]) };
  };
  // قبل الأولوية: offset=-6.8 كان يعطي مسافة مركزية صفر (تطابق كامل)
  for (const off of [-13.6, -6.8, -3.4, 0, 3.4, 6.8]) {
    const A = makeVehicle(Ae, { s: 35, speed: 9, cruise: 9 });
    const B = makeVehicle(Be, { s: 35 + off, speed: 9, cruise: 9 });
    A.nextEdge = straight(Ae); B.nextEdge = straight(Be);
    const r = run([A, B]);
    assert.ok(r.md > VEHICLE_LENGTH, `offset ${off}: أقل مسافة ${r.md.toFixed(2)}`);
    assert.ok(r.passed, `offset ${off}: جمود، حد ما عدّاش`);
  }
  // أربع عربيات من الأربع جهات في نفس اللحظة: الكل يعدي بلا جمود
  const approaches = [
    Ae,
    graph.edges.find(e => e.vertical && e.dir === -1 && e.lane === 0 && e.to === center),
    Be,
    graph.edges.find(e => !e.vertical && e.dir === -1 && e.lane === 0 && e.to === center),
  ];
  const four = approaches.map(e => {
    const v = makeVehicle(e, { s: 40, speed: 9, cruise: 9 });
    v.nextEdge = straight(e);
    return v;
  });
  const r4 = run(four, 30);
  assert.ok(r4.md > VEHICLE_LENGTH && r4.passed, `أربع جهات: مسافة ${r4.md.toFixed(2)}`);
  // لفة شمال قدام مستقيم معاكس: الشمال يستنى
  const A = makeVehicle(Ae, { s: 38, speed: 9, cruise: 9 });
  const C = makeVehicle(approaches[1], { s: 35, speed: 9, cruise: 9 });
  A.nextEdge = graph.edges.find(e => e.from === Ae.to && !e.vertical && e.dir === 1);
  C.nextEdge = straight(approaches[1]);
  const rl = run([A, C]);
  assert.ok(rl.md > VEHICLE_LENGTH && rl.passed, `لفة شمال: مسافة ${rl.md.toFixed(2)}`);
});

check('سير يمين على كل الحواف: الإزاحة دايمًا على يمين اتجاه السير', () => {
  for (const e of graph.edges) {
    const f = e.vertical ? { x: 0, z: e.dir } : { x: e.dir, z: 0 };
    const right = { x: -f.z, z: f.x };
    const p = positionOnEdge(graph, e, 30);
    const node = graph.nodes[e.from];
    const lateral = e.vertical ? p.x - e.lane : p.z - e.lane;
    const rightLat = e.vertical ? right.x : right.z;
    assert.ok(Math.abs(lateral * rightLat - 3.4) < 1e-9, `حافة ${e.id}`);
    assert.ok(node);
  }
});

const edgeAt = (vertical, dir, lane, fromCoord) => graph.edges.find(e =>
  e.vertical === vertical && e.dir === dir && e.lane === lane
  && (vertical ? graph.nodes[e.from].z : graph.nodes[e.from].x) === fromCoord);
const exitTo = (edge, vertical, dir) =>
  graph.edges.find(e => e.from === edge.to && e.vertical === vertical && e.dir === dir);

check('اللفة قوس متصل: لا قفزة 4.81م ولا قفزة اتجاه في أي لفة', () => {
  for (const [vertical, dir, label] of [[true, 1, 'مستقيم'], [false, 1, 'شمال'], [false, -1, 'يمين']]) {
    const edge = edgeAt(true, 1, 0, -60);
    const v = makeVehicle(edge, { s: 40, speed: 9, cruise: 9 });
    v.nextEdge = exitTo(edge, vertical, dir);
    let prev = vehiclePosition(graph, v), maxStep = 0, maxHeading = 0;
    for (let t = 0; t < 4; t += 1 / 30) {
      stepTraffic(graph, [v], 1 / 30, () => 0);
      const p = vehiclePosition(graph, v);
      maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.z - prev.z));
      maxHeading = Math.max(maxHeading,
        Math.abs(Math.atan2(Math.sin(p.headingY - prev.headingY),
          Math.cos(p.headingY - prev.headingY))));
      prev = p;
    }
    assert.ok(maxStep <= 9 / 30 + 0.02, `${label}: أكبر خطوة ${maxStep.toFixed(3)}م`);
    assert.ok(maxHeading < 0.12, `${label}: أكبر قفزة اتجاه ${maxHeading.toFixed(3)}`);
  }
});

check('أولوية تقاطع: المتقاطعان لا يخترقان، والمعاكس المستقيم لا يقف', () => {
  const runPair = (aEdge, aNext, bEdge, bNext, secs = 7) => {
    const a = makeVehicle(aEdge, { s: 40, speed: 9, cruise: 9 }); a.nextEdge = aNext;
    const b = makeVehicle(bEdge, { s: 33.2, speed: 9, cruise: 9 }); b.nextEdge = bNext;
    let min = Infinity;
    for (let t = 0; t < secs; t += 1 / 60) {
      stepTraffic(graph, [a, b], 1 / 60, () => 0);
      const pa = vehiclePosition(graph, a), pb = vehiclePosition(graph, b);
      min = Math.min(min, Math.hypot(pa.x - pb.x, pa.z - pb.z));
    }
    return { min, a, b };
  };
  const south = edgeAt(true, 1, 0, -60), east = edgeAt(false, 1, 0, -60);
  const cross = runPair(south, exitTo(south, true, 1), east, exitTo(east, false, 1));
  // حد 5م: أكبر من طول العربية 4.2 بهامش، فلا تداخل بأي اتجاه
  assert.ok(cross.min > 5, 'تقاطع عمودي: أقل مسافة مركزية ' + cross.min.toFixed(2));
  const north = edgeAt(true, -1, 0, 60);
  const left = runPair(south, exitTo(south, false, 1), north, exitTo(north, true, -1));
  assert.ok(left.min > 5, 'لفة شمال ضد معاكس: ' + left.min.toFixed(2));
  const oppA = makeVehicle(south, { s: 40, speed: 9, cruise: 9 });
  oppA.nextEdge = exitTo(south, true, 1);
  const oppB = makeVehicle(north, { s: 40, speed: 9, cruise: 9 });
  oppB.nextEdge = exitTo(north, true, -1);
  let minOpp = Infinity;
  for (let t = 0; t < 5; t += 1 / 60) {
    stepTraffic(graph, [oppA, oppB], 1 / 60, () => 0);
    const pa = vehiclePosition(graph, oppA), pb = vehiclePosition(graph, oppB);
    minOpp = Math.min(minOpp, Math.hypot(pa.x - pb.x, pa.z - pb.z));
    // r246: بعد ~2.4ث oppA تهدئ لمطب الرئيسي z=30 شرعيًا،
    // ففحص الفرملة الوهمية على نافذة التجاوز نفسها بس.
    if (t < 2) assert.ok(oppA.speed > 8.5 && oppB.speed > 8.5, 'فرملة وهمية للمعاكس');
  }
  assert.ok(Math.abs(minOpp - 6.8) < 0.05, 'المعاكسان يمران على 6.8م: ' + minOpp.toFixed(2));
});

check('اندماج التقاطعات: 16 عربية بذرة 7 لا تقترب مراكزها تحت طول العربية', () => {
  // قبل مسار القوس في nearPath كانت أقل مسافة 2.76م و22 إطارًا تحت 4.2م:
  // الاندماج في نفس المخرج كان أعمى لأن segCross يرجع null للمتوازي.
  const rnd = mulberry32(7);
  const vs = [];
  for (let i = 0; i < 16; i++) {
    const e = graph.edges[Math.floor(rnd() * graph.edges.length)];
    vs.push(makeVehicle(e, { s: 10 + rnd() * 40, speed: 5 + rnd() * 5, cruise: 7 + rnd() * 6 }));
  }
  let min = Infinity, speedSum = 0, samples = 0;
  for (let f = 0; f < 270 * 30; f++) {
    stepTraffic(graph, vs, 1 / 30, rnd);
    if (f < 30 * 30) continue;
    const pos = vs.map(v => vehiclePosition(graph, v));
    for (let i = 0; i < 16; i++) for (let j = i + 1; j < 16; j++)
      min = Math.min(min, Math.hypot(pos[i].x - pos[j].x, pos[i].z - pos[j].z));
    for (const v of vs) { speedSum += v.speed; samples++; }
  }
  assert.ok(min > VEHICLE_LENGTH, 'أقل مسافة مركزية ' + min.toFixed(2));
  assert.ok(speedSum / samples > 6, 'متوسط السرعة ' + (speedSum / samples).toFixed(2));
});

check('كسر جمود: 16 عربية بذرة 1 عند dt=1/30 لا تعدي من خلال واقفة في نقطة القطع', () => {
  // بوابة تمارا seq376: قبل حارس الاحتلال كانت أقل مسافة 0.4م و92 إطارًا
  // تحت 4.2م عند t≈264ث، عربية في الصندوق كسرت جمودها وعدّت من خلال
  // عربية واقفة عند مدخل قوسها سادّة حارة الخروج.
  const rnd = mulberry32(1);
  const vs = [];
  for (let i = 0; i < 16; i++) {
    const e = graph.edges[Math.floor(rnd() * graph.edges.length)];
    vs.push(makeVehicle(e, { s: 10 + rnd() * 40, speed: 5 + rnd() * 5, cruise: 7 + rnd() * 6 }));
  }
  let min = Infinity, speedSum = 0, samples = 0;
  for (let f = 0; f < 270 * 30; f++) {
    stepTraffic(graph, vs, 1 / 30, rnd);
    if (f < 30 * 30) continue;
    const pos = vs.map(v => vehiclePosition(graph, v));
    for (let i = 0; i < 16; i++) for (let j = i + 1; j < 16; j++)
      min = Math.min(min, Math.hypot(pos[i].x - pos[j].x, pos[i].z - pos[j].z));
    for (const v of vs) { speedSum += v.speed; samples++; }
  }
  assert.ok(min > VEHICLE_LENGTH, 'أقل مسافة مركزية ' + min.toFixed(2));
  assert.ok(speedSum / samples > 6, 'متوسط السرعة ' + (speedSum / samples).toFixed(2));
});

check('اندماج وصندوق: لفتا شمال متقابلتان واندماج يمين بلا تداخل، وسرعة لفة مهداة', () => {
  const pairMin = (a, b, secs = 10) => {
    let min = Infinity;
    for (let t = 0; t < secs; t += 1 / 60) {
      stepTraffic(graph, [a, b], 1 / 60, () => 0);
      const pa = vehiclePosition(graph, a), pb = vehiclePosition(graph, b);
      min = Math.min(min, Math.hypot(pa.x - pb.x, pa.z - pb.z));
    }
    return min;
  };
  const south = edgeAt(true, 1, 0, -60), north = edgeAt(true, -1, 0, 60);
  for (const off of [-8, 0, 8]) {
    const a = makeVehicle(south, { s: 40, speed: 9, cruise: 9 });
    a.nextEdge = exitTo(south, false, 1);
    const b = makeVehicle(north, { s: 40 + off, speed: 9, cruise: 9 });
    b.nextEdge = exitTo(north, false, -1);
    const min = pairMin(a, b);
    assert.ok(min > 3.4, `لفتا شمال offset ${off}: أقل مسافة ${min.toFixed(2)}`);
  }
  // اندماج يمين على حارة خروج جاي عليها مستقيم سريع من قبل العقدة
  const west = edgeAt(false, -1, 0, 60);
  for (const off of [-5, 0, 5]) {
    const a = makeVehicle(south, { s: 40, speed: 9, cruise: 9 });
    a.nextEdge = exitTo(south, false, -1);
    const b = makeVehicle(west, { s: 35 + off, speed: 11, cruise: 11 });
    b.nextEdge = exitTo(west, false, -1);
    const min = pairMin(a, b);
    assert.ok(min > VEHICLE_LENGTH, `اندماج يمين offset ${off}: أقل مسافة ${min.toFixed(2)}`);
  }
  // تهدئة لفة: يمين ضيق أبطأ من شمال واسع، والاتنين تحت سرعة الطريق
  for (const [label, dir, cap] of [['يمين', -1, 5.2], ['شمال', 1, 6.8]]) {
    const a = makeVehicle(south, { s: 20, speed: 13, cruise: 13 });
    a.nextEdge = exitTo(south, false, dir);
    let maxTurn = 0;
    for (let t = 0; t < 8; t += 1 / 60) {
      stepTraffic(graph, [a], 1 / 60, () => 0);
      if (a.turn) maxTurn = Math.max(maxTurn, a.speed);
    }
    assert.ok(maxTurn > 0 && maxTurn < cap, `سرعة لفة ${label}: ${maxTurn.toFixed(2)}`);
  }
});


check('إنشاء بلا تداخل: مراكز t=0 على 6.8م على الأقل، بذور 1-50 عند 16 و40 عربية', () => {
  // قبل spawnVehicles كان min<4.2 في 13.6% من بذور 16 و65% عند 40 (أسوأ 0.52م)
  assert.equal(SPAWN_MIN_GAP, 6.8);
  for (const count of [16, 40]) for (let seed = 1; seed <= 50; seed++) {
    const vs = spawnVehicles(graph, count, mulberry32(seed));
    assert.equal(vs.length, count);
    const pos = vs.map(v => positionOnEdge(graph, v.edge, v.s));
    for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
      const d = Math.hypot(pos[i].x - pos[j].x, pos[i].z - pos[j].z);
      assert.ok(d >= SPAWN_MIN_GAP - 1e-9,
        `${count} عربية بذرة ${seed}: مركزان على ${d.toFixed(3)}م`);
    }
  }
});

check('إنشاء حتمي: نفس البذرة نفس الأسطول، وبذرة تانية أسطول تاني', () => {
  const fleet = seed => spawnVehicles(graph, 16, mulberry32(seed))
    .map(v => [v.edge.id, v.s, v.speed, v.cruise]);
  assert.deepEqual(fleet(7), fleet(7));
  assert.notDeepEqual(fleet(7), fleet(8));
});

check('بذرة نظيفة أصلًا: المواضع وتيار rng مطابقان للحلقة القديمة بتًا ببت (cruise للنوع)', () => {
  // إعادة سحب (الحافة،s) فقط والسرعة بعد القبول: النظيف لا يُمس
  const legacy = (count, rng) => {
    const vs = [];
    for (let i = 0; i < count; i++) {
      const edge = graph.edges[Math.floor(rng() * graph.edges.length)];
      vs.push(makeVehicle(edge,
        { s: 10 + rng() * 40, speed: 5 + rng() * 5, cruise: 7 + rng() * 6 }));
    }
    return vs;
  };
  // حزمة v: النظيف = سليم زوجيًا أيضًا. نوع كل عربية قديمة من
  // سحبة cruise نفسها (u=(cruise-7)/6) كما يشتقها الإنشاء الجديد.
  const pairClean = vs => {
    const pos = vs.map(v => positionOnEdge(graph, v.edge, v.s));
    const bodies = vs.map(v => {
      const { type } = typeFromDraw(Math.min((v.cruise - 7) / 6, 0.999999));
      return { type, length: VEHICLE_TYPES[type].length };
    });
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
      const reverse = vs[i].edge.from === vs[j].edge.to
        && vs[i].edge.to === vs[j].edge.from;
      const req = reverse ? SPAWN_MIN_GAP : spawnMinGap(bodies[i], bodies[j]);
      if (Math.hypot(pos[i].x - pos[j].x, pos[i].z - pos[j].z) < req - 1e-9)
        return false;
    }
    return true;
  };
  let clean = 0;
  for (let seed = 1; seed <= 50; seed++) {
    const rngOld = mulberry32(seed), oldFleet = legacy(16, rngOld);
    if (!pairClean(oldFleet)) continue;
    clean++;
    const rngNew = mulberry32(seed), newFleet = spawnVehicles(graph, 16, rngNew);
    // cruise أعيدت خريطتها داخل نطاق النوع (حزمة o) فتخرج من الهوية؛
    // الموضع/السرعة/تيار rng ما زالت مطابقة بتًا ببت
    assert.deepEqual(
      newFleet.map(v => [v.edge.id, v.s, v.speed]),
      oldFleet.map(v => [v.edge.id, v.s, v.speed]),
      `بذرة نظيفة ${seed} تغيرت`);
    assert.equal(rngNew(), rngOld(), `تيار rng بعد بذرة نظيفة ${seed} تغير`);
  }
  assert.ok(clean > 20, 'بذور نظيفة كفاية للفحص: ' + clean);
});

check('نقاط avoid محترمة: لا عربية داخل فجوة بدء اللاعب', () => {
  const avoid = [{ x: 0, z: 0, gap: 15 }, { x: -100, z: 60, gap: 20 }];
  for (let seed = 1; seed <= 20; seed++) {
    const vs = spawnVehicles(graph, 16, mulberry32(seed), { avoid });
    assert.equal(vs.length, 16);
    for (const v of vs) {
      const p = positionOnEdge(graph, v.edge, v.s);
      for (const a of avoid)
        assert.ok(Math.hypot(p.x - a.x, p.z - a.z) >= a.gap - 1e-9,
          `بذرة ${seed}: عربية على ${Math.hypot(p.x - a.x, p.z - a.z).toFixed(2)}م من نقطة avoid`);
    }
  }
  // مدخلات حدية: لا رسم/لا عدد = أسطول فاضي، وrng فاسد لا يولد NaN
  assert.deepEqual(spawnVehicles(null, 16, mulberry32(1)), []);
  assert.deepEqual(spawnVehicles(graph, 0, mulberry32(1)), []);
  for (const v of spawnVehicles(graph, 4, () => NaN))
    assert.ok(Number.isFinite(v.s) && Number.isFinite(v.speed) && Number.isFinite(v.cruise));
});

// LCG المضيف في index.html حرفيًا (rnd) لاختبار مسار إنشائه الفعلي
const hostRnd = seed => {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};
const HOST_PLAYER = { x: -3.5, z: 26 }; // بدء اللاعب الافتراضي في index
const HOST_COLORS = [0, 1, 2, 3, 4, 5, 6, 7]; // 8 ألوان زي TRAFFIC_COLORS

check('مسار إنشاء المضيف نفسه: 6.8م زوجي و12م نفس حافة و20م لاعب ولا ملاصق موازٍ، بذور 1-50 عند 16 و40', () => {
  // planHostTraffic هي ما يستدعيه index.html فعلًا (لا محاكاة منسوخة)
  for (const count of [16, 40]) for (let seed = 1; seed <= 50; seed++) {
    let draws = 0;
    const base = hostRnd(seed);
    const fleet = planHostTraffic(graph, count, () => { draws++; return base(); },
      { playerPos: HOST_PLAYER, colors: HOST_COLORS });
    assert.equal(fleet.length, count);
    assert.equal(draws, 7 * count, `سحوبات rnd عند ${count} بذرة ${seed}: ${draws}`);
    const pos = fleet.map(f => positionOnEdge(graph, f.vehicle.edge, f.vehicle.s));
    for (let i = 0; i < count; i++) {
      const dp = Math.hypot(pos[i].x - HOST_PLAYER.x, pos[i].z - HOST_PLAYER.z);
      const clear = (fleet[i].type === 'microbus' || fleet[i].type === 'truck') ? 28 : 20;
      assert.ok(dp >= clear - 1e-9, `${count} بذرة ${seed}: ${fleet[i].type} على ${dp.toFixed(3)}م من اللاعب (لازم ${clear})`);
      { // لا أتوبيس/شاحنة ملاصق في حارة مجاورة عند البدء
        const e = fleet[i].vehicle.edge;
        const dx = Math.abs(pos[i].x - HOST_PLAYER.x), dz = Math.abs(pos[i].z - HOST_PLAYER.z);
        const lateral = e.vertical ? dx : dz, longitudinal = e.vertical ? dz : dx;
        const needLong = fleet[i].vehicle.length / 2 + 4;
        assert.ok(!(lateral >= 4 && lateral <= 9.5 && longitudinal < needLong - 1e-9),
          `${count} بذرة ${seed}: مركبة ملاصقة جانبي ${lateral.toFixed(2)} طولي ${longitudinal.toFixed(2)}`);
      }
      for (let j = i + 1; j < count; j++) {
        const d = Math.hypot(pos[i].x - pos[j].x, pos[i].z - pos[j].z);
        assert.ok(d >= SPAWN_MIN_GAP - 1e-9,
          `${count} بذرة ${seed}: مركزان على ${d.toFixed(3)}م`);
        if (fleet[i].vehicle.edge.id === fleet[j].vehicle.edge.id)
          assert.ok(Math.abs(fleet[i].vehicle.s - fleet[j].vehicle.s) >= 12 - 1e-9,
            `${count} بذرة ${seed}: نفس حافة Δs=${Math.abs(fleet[i].vehicle.s - fleet[j].vehicle.s).toFixed(3)}م`);
      }
    }
  }
});

check('إنشاء زوجي: فجوة صدام >= 2.2م لأي زوج أنواع، مسارا spawn والمضيف، بذور 1-50 عند 16 و40', () => {
  // حزمة v: 6.8 المسطحة تركت شاحنة-شاحنة على ~0.5م صدام (قياس
  // 500 بذرة: أسوأ 0.49م مضيف/0.96م spawn، 22/500 بذرة عند 16 تحت
  // 2.2م). المطلوب max(6.8، نصفا الطولين + 2.2) و2.2 هي حالة
  // سيارة-سيارة القائمة فلا يتحرك إلا زوج فيه جسم أطول.
  assert.equal(SPAWN_BUMPER_GAP, 2.2);
  const truck = { type: 'truck', length: VEHICLE_TYPES.truck.length };
  const car = { type: 'car', length: VEHICLE_TYPES.car.length };
  assert.ok(Math.abs(spawnMinGap(truck, truck) - 8.7) < 1e-9);
  assert.equal(spawnMinGap(car, car), SPAWN_MIN_GAP);
  const fleets = [];
  for (const count of [16, 40]) for (let seed = 1; seed <= 50; seed++) {
    fleets.push(spawnVehicles(graph, count, mulberry32(seed)));
    fleets.push(planHostTraffic(graph, count, hostRnd(seed),
      { playerPos: HOST_PLAYER, colors: HOST_COLORS }).map(f => f.vehicle));
  }
  for (const vs of fleets) {
    const pos = vs.map(v => positionOnEdge(graph, v.edge, v.s));
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
      const d = Math.hypot(pos[i].x - pos[j].x, pos[i].z - pos[j].z);
      // حارتان متعاكستان لنفس المقطع: جنبًا لجنب بفصل 6.8م جانبيًا
      // مشروع، وEuclidean-pairLength ليس فجوة صدام هناك (قياس حزمة
      // v: كل مخالفات المضيف من هذا النوع) فالمطلوب الأرضية فقط
      const reverse = vs[i].edge.from === vs[j].edge.to
        && vs[i].edge.to === vs[j].edge.from;
      if (reverse) {
        assert.ok(d >= SPAWN_MIN_GAP - 1e-9,
          `${vs[i].type}-${vs[j].type} معاكسان على ${d.toFixed(3)}م`);
        continue;
      }
      assert.ok(d >= spawnMinGap(vs[i], vs[j]) - 1e-9,
        `${vs[i].type}-${vs[j].type} مركزان على ${d.toFixed(3)}م`);
      assert.ok(d - pairLength(vs[i], vs[j]) >= SPAWN_BUMPER_GAP - 1e-9,
        `${vs[i].type}-${vs[j].type} صدام ${(d - pairLength(vs[i], vs[j])).toFixed(3)}م`);
    }
  }
});

check('هوية المضيف: الأسطول السليم مطابق بتًا ببت عدا cruise النوع، والمخالف فقط يُنقذ', () => {
  // نسخة ذهبية من حلقة index قبل الاستخراج (إزاحة +13 ومسح خشن 3.7م)
  const legacy = (seed, count) => {
    const rnd = hostRnd(seed), pick = a => a[Math.floor(rnd() * a.length)], placed = [];
    for (let i = 0; i < count; i++) {
      const edge = pick(graph.edges), scale = rnd() < .15 ? 1.22 : 1;
      const color = pick(HOST_COLORS), taxi = rnd() < .18;
      const vehicle = makeVehicle(edge,
        { s: 10 + rnd() * 40, speed: 5 + rnd() * 5, cruise: 7 + rnd() * 6 });
      const clash = () => {
        const q = positionOnEdge(graph, edge, vehicle.s);
        if (Math.hypot(q.x - HOST_PLAYER.x, q.z - HOST_PLAYER.z) < 15) return true;
        return placed.some(t => (t.vehicle.edge.id === edge.id
            && Math.abs(t.vehicle.s - vehicle.s) < 12)
          || Math.hypot(q.x - vehiclePosition(graph, t.vehicle).x,
            q.z - vehiclePosition(graph, t.vehicle).z) < SPAWN_MIN_GAP);
      };
      for (let k = 0; k < 8; k++) {
        if (!clash()) break;
        vehicle.s = 10 + (vehicle.s - 10 + 13) % 40;
      }
      if (clash()) {
        let bestS = vehicle.s, bestScore = -Infinity;
        for (let cand = 10; cand < 50; cand += 3.7) {
          const q = positionOnEdge(graph, edge, cand);
          let score = Math.hypot(q.x - HOST_PLAYER.x, q.z - HOST_PLAYER.z) - 15;
          for (const t of placed) {
            const p = vehiclePosition(graph, t.vehicle);
            score = Math.min(score, Math.hypot(q.x - p.x, q.z - p.z) - SPAWN_MIN_GAP);
            if (t.vehicle.edge.id === edge.id)
              score = Math.min(score, Math.abs(t.vehicle.s - cand) - 12);
          }
          if (score > bestScore) { bestScore = score; bestS = cand; }
        }
        vehicle.s = bestS;
      }
      placed.push({ vehicle, scale, color, taxi });
    }
    return placed;
  };
  // cruise خارج الهوية عمدًا (خريطة نوع، حزمة o)؛ الباقي مطابق بتًا ببت
  const sig = fleet => fleet.map(f =>
    [f.vehicle.edge.id, f.vehicle.s, f.vehicle.speed, f.scale, f.color, f.taxi]);
  // حزمة v: السلامة زوجية بأطوال الأسطول الجديد الفعلية (نفس
  // تسلسل النوع/المقاس لكل موضع) لا 6.8 مسطحة
  const valid = (fleet, bodies) => {
    const pos = fleet.map(f => positionOnEdge(graph, f.vehicle.edge, f.vehicle.s));
    for (let i = 0; i < fleet.length; i++) {
      const clearI = (bodies[i].type === 'microbus' || bodies[i].type === 'truck') ? 28 : 20; // مسافة بداية جديدة: أسطول قديم أقرب منها لم يعد سليمًا فيتحرك بحق
      if (Math.hypot(pos[i].x - HOST_PLAYER.x, pos[i].z - HOST_PLAYER.z) < clearI - 1e-9) return false;
      { const e = fleet[i].vehicle.edge;
        const dx = Math.abs(pos[i].x - HOST_PLAYER.x), dz = Math.abs(pos[i].z - HOST_PLAYER.z);
        const lateral = e.vertical ? dx : dz, longitudinal = e.vertical ? dz : dx;
        if (lateral >= 4 && lateral <= 9.5
            && longitudinal < bodies[i].length / 2 + 4 - 1e-9) return false; }
      for (let j = i + 1; j < fleet.length; j++) {
        const reverse = fleet[i].vehicle.edge.from === fleet[j].vehicle.edge.to
          && fleet[i].vehicle.edge.to === fleet[j].vehicle.edge.from;
        const req = reverse ? SPAWN_MIN_GAP
          : spawnMinGap(bodies[i], bodies[j]);
        if (Math.hypot(pos[i].x - pos[j].x, pos[i].z - pos[j].z) < req - 1e-9)
          return false;
        if (fleet[i].vehicle.edge.id === fleet[j].vehicle.edge.id
          && Math.abs(fleet[i].vehicle.s - fleet[j].vehicle.s) < 12 - 1e-9) return false;
      }
    }
    return true;
  };
  let rescued = 0;
  for (const [count, seeds] of [[16, 200], [40, 50]])
    for (let seed = 1; seed <= seeds; seed++) {
      const oldFleet = legacy(seed, count);
      const newFleet = planHostTraffic(graph, count, hostRnd(seed),
        { playerPos: HOST_PLAYER, colors: HOST_COLORS });
      const bodies = newFleet.map(f => f.vehicle);
      assert.ok(valid(newFleet, bodies), `${count} بذرة ${seed}: الأسطول الجديد مخالف`);
      if (valid(oldFleet, bodies))
        assert.deepEqual(sig(newFleet), sig(oldFleet),
          `${count} بذرة ${seed}: أسطول سليم قديمًا تغيّر`);
      else rescued++;
    }
  assert.ok(rescued > 0, 'لا بذرة مخالفة في النطاق لفحص الإنقاذ');
  // بذرة اللعبة الفعلية: الأسطول القديم كان فيه مركبة داخل 20م
  // من اللاعب (قاعدة سباون آمن الجديدة) فتتحرك هي وحدها بالإنقاذ؛
  // الجديد سليم بالقاعدة الجديدة ونفس الأنواع/الألوان/السرعات.
  const actualFleet = planHostTraffic(graph, 16, hostRnd(20261230),
    { playerPos: HOST_PLAYER, colors: HOST_COLORS });
  assert.ok(valid(actualFleet, actualFleet.map(f => f.vehicle)),
    'بذرة اللعبة: أسطول مخالف لقاعدة 20م/لا ملاصق');
  assert.deepEqual(actualFleet.map(f => [f.scale, f.color, f.taxi, f.vehicle.speed]),
    legacy(20261230, 16).map(f => [f.scale, f.color, f.taxi, f.vehicle.speed]));
});


check('minGap غير صالح يرجع للافتراضي 6.8 لا صفر، والصفر الصريح يبقى صفرًا', () => {
  const sig = vs => vs.map(v => [v.edge.id, v.s, v.speed, v.cruise]);
  const def = sig(spawnVehicles(graph, 16, mulberry32(7)));
  for (const bad of [NaN, null, Infinity, -Infinity, '10', true, {}])
    assert.deepEqual(sig(spawnVehicles(graph, 16, mulberry32(7), { minGap: bad })), def,
      `minGap=${String(bad)} لا يطابق الافتراضي`);
  assert.notDeepEqual(sig(spawnVehicles(graph, 16, mulberry32(7), { minGap: 0 })), def);
});

check('ذيل سحبة rng: s بلا قصّ عند 0.999999 فيبقى مطابقًا للحلقة القديمة', () => {
  const tail = (2 ** 32 - 1) / 2 ** 32; // أكبر سحبة k/2^32
  const seq = [0.5, tail, 0.5, 0.5];
  let i = 0;
  const [v] = spawnVehicles(graph, 1, () => seq[i++]);
  assert.equal(v.s, 10 + tail * 40);
});

check('أنواع المركبات: حصص تجمع 1 وcruise/تسارع مرتبة واقعيًا (حزمة o)', () => {
  const names = Object.keys(VEHICLE_TYPES);
  assert.deepEqual(names.sort(), ['car', 'microbus', 'motorcycle', 'taxi', 'truck']);
  const shareSum = names.reduce((a, n) => a + VEHICLE_TYPES[n].share, 0);
  assert.ok(Math.abs(shareSum - 1) < 1e-9, 'مجموع الحصص ' + shareSum);
  for (const n of names) {
    const t = VEHICLE_TYPES[n];
    assert.ok(t.cruiseLo >= 6 && t.cruiseHi <= 13 && t.cruiseLo < t.cruiseHi, n + ' cruise');
    assert.ok(Number.isFinite(t.aMax + t.brake + t.s0 + t.headway + t.length), n + ' معاملات');
  }
  // شاحنة أبطأ وأثقل تسارعًا من ميكروباص من سيارة من موتوسيكل؛ تاكسي أسرع cruise
  assert.ok(VEHICLE_TYPES.truck.cruiseHi < VEHICLE_TYPES.microbus.cruiseHi);
  assert.ok(VEHICLE_TYPES.truck.aMax < VEHICLE_TYPES.microbus.aMax);
  assert.ok(VEHICLE_TYPES.microbus.aMax < VEHICLE_TYPES.car.aMax);
  assert.ok(VEHICLE_TYPES.car.aMax < VEHICLE_TYPES.motorcycle.aMax);
  assert.ok(VEHICLE_TYPES.taxi.cruiseLo > VEHICLE_TYPES.car.cruiseLo);
  assert.ok(VEHICLE_TYPES.truck.length > VEHICLE_TYPES.microbus.length);
  assert.ok(VEHICLE_TYPES.motorcycle.length < VEHICLE_TYPES.car.length);
  // car بمعاملات ما قبل الأنواع حرفيًا فلا تتزحزح البوابات القديمة
  const car = VEHICLE_TYPES.car;
  assert.deepEqual([car.aMax, car.brake, car.s0, car.headway], [2.2, 3.0, 2.0, 1.1]);
});

check('makeVehicle بالنوع: افتراضي/فاسد=سيارة، cruise صريحة موثوقة، وغيابها منتصف النطاق', () => {
  const e = graph.edges[0];
  assert.equal(makeVehicle(e).type, 'car');
  assert.equal(makeVehicle(e).cruise, 9);
  for (const bad of ['hovercraft', null, 42, NaN, undefined])
    assert.equal(makeVehicle(e, { type: bad }).type, 'car', 'نوع فاسد ' + String(bad));
  const truck = makeVehicle(e, { type: 'truck' });
  assert.ok(truck.cruise >= VEHICLE_TYPES.truck.cruiseLo
    && truck.cruise <= VEHICLE_TYPES.truck.cruiseHi, 'cruise شاحنة ' + truck.cruise);
  assert.equal(truck.length, VEHICLE_TYPES.truck.length);
  assert.equal(makeVehicle(e, { type: 'truck', cruise: 11 }).cruise, 11);
  // النوع يعيش عبر خطوة محاكاة ولا يولّد NaN
  const vs = [makeVehicle(e, { type: 'motorcycle', s: 5, speed: 3 })];
  stepTraffic(graph, vs, 1 / 30, mulberry32(3));
  assert.equal(vs[0].type, 'motorcycle');
  assert.ok(Number.isFinite(vs[0].speed) && Number.isFinite(vs[0].accel));
});

check('سحبة النوع: فواصل الحصص والتاكسي [.0,.18) كما كان، وNaN=سيارة', () => {
  assert.equal(typeFromDraw(0).type, 'taxi');
  assert.equal(typeFromDraw(.179).type, 'taxi');
  assert.equal(typeFromDraw(.18).type, 'microbus');
  assert.equal(typeFromDraw(.38).type, 'truck');
  assert.equal(typeFromDraw(.44).type, 'motorcycle');
  assert.equal(typeFromDraw(.56).type, 'car');
  assert.equal(typeFromDraw(.999).type, 'car');
  assert.equal(typeFromDraw(NaN).type, 'car');
  const { frac } = typeFromDraw(.09); // منتصف فاصل التاكسي
  assert.ok(Math.abs(frac - .5) < 1e-9, 'كسر داخل الفاصل ' + frac);
});

check('أسطول منوّع: cruise داخل نطاق نوعها وحصص قريبة من الهدف، بذور 1-50', () => {
  const counts = {};
  for (let seed = 1; seed <= 50; seed++)
    for (const v of spawnVehicles(graph, 40, mulberry32(seed))) {
      counts[v.type] = (counts[v.type] || 0) + 1;
      const t = VEHICLE_TYPES[v.type];
      assert.ok(v.cruise >= t.cruiseLo - 1e-9 && v.cruise <= t.cruiseHi + 1e-9,
        `${v.type} cruise ${v.cruise} خارج [${t.cruiseLo},${t.cruiseHi}]`);
    }
  const total = 50 * 40;
  for (const [name, t] of Object.entries(VEHICLE_TYPES)) {
    const got = (counts[name] || 0) / total;
    assert.ok(Math.abs(got - t.share) < .04,
      `${name} حصة فعلية ${got.toFixed(3)} مقابل هدف ${t.share}`);
  }
});

check('أسطول المضيف منوّع: taxi مطابق للنوع وcruise داخل النطاق، بذور 1-50 عند 16', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 50; seed++)
    for (const f of planHostTraffic(graph, 16, hostRnd(seed),
      { playerPos: HOST_PLAYER, colors: HOST_COLORS })) {
      seen.add(f.type);
      assert.equal(f.type, f.vehicle.type);
      assert.equal(f.taxi, f.type === 'taxi');
      const t = VEHICLE_TYPES[f.type];
      assert.ok(f.vehicle.cruise >= t.cruiseLo - 1e-9
        && f.vehicle.cruise <= t.cruiseHi + 1e-9,
        `${f.type} cruise مضيف ${f.vehicle.cruise}`);
    }
  assert.equal(seen.size, 5, 'الأنواع الخمسة تظهر عند المضيف: ' + [...seen].join(','));
});

check('تسارع حر مرتب بالنوع: موتوسيكل>تاكسي>سيارة>ميكروباص>شاحنة عند cruise واحدة', () => {
  const e = graph.edges.find(x => x.vertical && x.dir === 1 && x.lane === 0);
  const accelOf = type => {
    const v = makeVehicle(e, { type, s: 5, speed: 2, cruise: 11 });
    stepTraffic(graph, [v], 1 / 30, mulberry32(5));
    return v.accel;
  };
  const order = ['motorcycle', 'taxi', 'car', 'microbus', 'truck'].map(accelOf);
  for (let i = 0; i + 1 < order.length; i++)
    assert.ok(order[i] > order[i + 1], `ترتيب تسارع ${order.map(a => a.toFixed(2)).join('>')}`);
});



check('فجوات زوجية بأطوال حقيقية: شاحنة خلف موتوسيكل تفرمل أبكر من سيدان خلفه (تدقيق C)', () => {
  assert.equal(pairLength({ type: 'truck' }, { type: 'motorcycle' }), (6.5 + 2.1) / 2);
  assert.equal(pairLength({ type: 'microbus' }, { type: 'car' }), (5.4 + 4.6) / 2);
  assert.equal(vehicleLength({ type: 'truck', length: NaN }), 6.5);
  assert.equal(vehicleLength({ type: 'car', length: 4.6 * 1.22 }), 4.6 * 1.22);
  const e = graph.edges.find(x => x.vertical && x.dir === 1 && x.lane === 0);
  // Same centre distance (12m) behind a stopped motorcycle: the
  // truck-length bumper gap is 12-4.3=7.7m, the sedan's 8.65m.
  // With the old uniform 4.2 both read 2.8m and the truck body
  // overlapped. Truck must brake harder (its own IDM params
  // differ too, so compare each against its free-road accel).
  // Same IDM params, only body length differs (6.5 truck-length
  // vs 4.6 sedan): the longer body must brake earlier/harder.
  const brakeOf = length => {
    const leader = makeVehicle(e, { type: 'motorcycle', s: 32, speed: 0, cruise: 9 });
    const v = makeVehicle(e, { type: 'car', s: 20, speed: 3, cruise: 11 });
    v.length = length;
    stepTraffic(graph, [v, leader], 1 / 30, mulberry32(5));
    const free = makeVehicle(e, { type: 'car', s: 20, speed: 3, cruise: 11 });
    stepTraffic(graph, [free], 1 / 30, mulberry32(5));
    return free.accel - v.accel;
  };
  assert.ok(brakeOf(6.5) > brakeOf(4.6) && brakeOf(4.6) > brakeOf(2.1),
    'الفرملة الزوجية تكبر مع طول الجسم عند نفس مسافة المركز');
  // No visual overlap in a mixed platoon after settling: centre
  // distance never below the pairwise bumper-touch distance.
  const vs = [
    makeVehicle(e, { type: 'motorcycle', s: 45, speed: 0, cruise: 9 }),
    makeVehicle(e, { type: 'truck', s: 34, speed: 8, cruise: 9 }),
    makeVehicle(e, { type: 'microbus', s: 24, speed: 8, cruise: 10 }),
    makeVehicle(e, { type: 'car', s: 15, speed: 8, cruise: 11 }),
  ];
  let minClear = Infinity;
  for (let i = 0; i < 30 * 20; i++) {
    stepTraffic(graph, vs, 1 / 30, mulberry32(i + 1));
    for (let a = 0; a < vs.length; a++) for (let b = a + 1; b < vs.length; b++)
      if (vs[a].edge.id === vs[b].edge.id)
        minClear = Math.min(minClear,
          Math.abs(vs[a].s - vs[b].s) - pairLength(vs[a], vs[b]));
  }
  assert.ok(minClear > -0.05, 'لا تداخل بصري في طابور مختلط: ' + minClear.toFixed(2));
});

check('طول المضيف الفعلي يشمل مقاس الجسم، وإنشاء بلا تداخل زوجي', () => {
  for (let seed = 1; seed <= 20; seed++)
    for (const f of planHostTraffic(graph, 16, hostRnd(seed),
      { playerPos: HOST_PLAYER, colors: HOST_COLORS })) {
      const bodyScale = (f.type === 'truck' || f.type === 'microbus') ? 1 : f.scale;
      assert.ok(Math.abs(f.vehicle.length - VEHICLE_TYPES[f.type].length * bodyScale) < 1e-9,
        `${f.type} طول فعلي ${f.vehicle.length}`);
    }
  for (let seed = 1; seed <= 30; seed++) {
    const vs = spawnVehicles(graph, 16, mulberry32(seed));
    const pos = vs.map(v => vehiclePosition(graph, v));
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++)
      assert.ok(Math.hypot(pos[i].x - pos[j].x, pos[i].z - pos[j].z)
        >= pairLength(vs[i], vs[j]) - 1e-9, 'إنشاء متداخل زوجيًا بذرة ' + seed);
  }
});


check('حزمة u: لا جمود seed6 ولا كسر بوابة 16 (خط وقوف أولوية أبكر)', () => {
  // seed6 legacy 40c dt1/60 كان جمودًا دائريًا 102.6ث+ عند عقدة (-60,60)؛
  // وبعد الفجوات الزوجية انكسرت بوابة 16 عند seed4 dt1/60 (مركزان 0.043م).
  const run = (vs, rng, dt) => {
    let min = Infinity, maxRun = 0; const runs = vs.map(() => 0);
    for (let f = 0; f < Math.round(300 / dt); f++) {
      stepTraffic(graph, vs, dt, rng);
      if (f < Math.round(30 / dt)) continue;
      const pos = vs.map(v => vehiclePosition(graph, v));
      vs.forEach((v, i) => {
        if (v.speed < 0.3) { runs[i] += dt; maxRun = Math.max(maxRun, runs[i]); }
        else runs[i] = 0;
        for (let j = i + 1; j < vs.length; j++)
          min = Math.min(min, Math.hypot(pos[i].x - pos[j].x, pos[i].z - pos[j].z));
      });
    }
    return { min, maxRun };
  };
  const rng6 = mulberry32(6), legacy = [];
  for (let i = 0; i < 40; i++) {
    const e = graph.edges[Math.floor(rng6() * graph.edges.length)];
    legacy.push(makeVehicle(e, { s: 10 + rng6() * 40, speed: 5 + rng6() * 5, cruise: 7 + rng6() * 6 }));
  }
  const s6 = run(legacy, rng6, 1 / 60);
  assert.ok(s6.maxRun <= 20, 'أطول وقوف seed6: ' + s6.maxRun.toFixed(1) + 'ث');
  assert.ok(s6.min > VEHICLE_LENGTH, 'أقل مسافة seed6: ' + s6.min.toFixed(3));
  const rng4 = mulberry32(4);
  const c16 = run(spawnVehicles(graph, 16, rng4), rng4, 1 / 60);
  assert.ok(c16.min > VEHICLE_LENGTH, 'بوابة 16 seed4 أقل مسافة: ' + c16.min.toFixed(3));
  console.log('   seed6 أطول وقوف', s6.maxRun.toFixed(1), 'ث، أقل مسافة', s6.min.toFixed(3),
    '| 16c seed4 أقل مسافة', c16.min.toFixed(3));
});


check('حزمة w: كسر جمود الأولوية حيّ في فرع التوقيت (yieldWait>4 يحرّر، وبدونه يقف)', () => {
  // قياس حزمة w: deadlockBreak (traffic.mjs:613/668) ميّت في فرع إشغال
  // الصندوق/العبور المشغول فقط، لكنه حيّ في فرع التوقيت: حذفه طوّل أطول
  // وقوف seed6 40c من 3.73ث إلى 6.00ث. هنا متعامدتان مستقيمتان عند المركز:
  // A واقفة عند s=52 منتظرة B القادمة (s=40، 5م/ث)؛ بعد 3ث بلا رصيد
  // انتظار تفضل A على حافتها بطيئة، وبرصيد 5ث تكسر الجمود وتعدي بمسافة آمنة.
  const center = graph.nodes.find(n => n.x === 0 && n.z === 0).id;
  const straight = e => graph.edges.find(x => x.from === e.to && x.vertical === e.vertical && x.dir === e.dir && x.lane === e.lane);
  const Ae = graph.edges.find(e => e.vertical && e.dir === 1 && e.lane === 0 && e.to === center);
  const Be = graph.edges.find(e => !e.vertical && e.dir === 1 && e.lane === 0 && e.to === center);
  const run = yieldWait => {
    const A = makeVehicle(Ae, { s: 52, speed: 0, cruise: 9 });
    const B = makeVehicle(Be, { s: 40, speed: 5, cruise: 5 });
    A.nextEdge = straight(Ae); B.nextEdge = straight(Be);
    A.yieldWait = yieldWait;
    let md = Infinity;
    for (let t = 0; t < 3; t += 1 / 60) {
      stepTraffic(graph, [A, B], 1 / 60, () => 0);
      const pa = vehiclePosition(graph, A), pb = vehiclePosition(graph, B);
      md = Math.min(md, Math.hypot(pa.x - pb.x, pa.z - pb.z));
    }
    return { A, md };
  };
  const held = run(0);
  assert.equal(held.A.edge.id, Ae.id, 'بلا رصيد انتظار لازم A تفضل منتظرة');
  assert.ok(held.A.speed < 1.5, 'A بطيئة وهي منتظرة: ' + held.A.speed.toFixed(2));
  const freed = run(5);
  assert.notEqual(freed.A.edge.id, Ae.id, 'برصيد 5ث لازم كسر الجمود يحرّر A وتعدي');
  assert.ok(freed.md > VEHICLE_LENGTH, 'أقل مسافة أثناء التحرير: ' + freed.md.toFixed(3));
  console.log('   كسر جمود: منتظرة s=' + held.A.s.toFixed(2) + ' v=' + held.A.speed.toFixed(2),
    '| محرّرة عدّت، أقل مسافة', freed.md.toFixed(3));
});


check('حزمة x: منتظر الشمال لا يقف داخل بوابة 4.2 (seed1/16/29)', () => {
  // قياس حزمة w/x: الحالات الثلاث منتظر شمال واقف تمامًا قبل الدخول،
  // مركزه 3.426/4.068/4.093م من حارة العبور المستقيم. تقديم خط وقوف
  // الأولوية 1.2م إضافية (صندوق 1.8->3.0، توقيت 3.0->4.2 فوق نصف
  // الطول) نظّفها إلى 6.674/6.035/6.668م، والبوابة الأوسع بذور0-47
  // dt1/60+1/30 من 2/96 تحت 4.2 إلى 0/96 (الأسوأ 4.273).
  const run = (seed, dt) => {
    const rng = mulberry32(seed), vs = spawnVehicles(graph, 16, rng);
    let min = Infinity, maxRun = 0; const runs = vs.map(() => 0);
    for (let f = 0; f < Math.round(300 / dt); f++) {
      stepTraffic(graph, vs, dt, rng);
      if (f < Math.round(30 / dt)) continue;
      const pos = vs.map(v => vehiclePosition(graph, v));
      vs.forEach((v, i) => {
        if (v.speed < 0.3) { runs[i] += dt; maxRun = Math.max(maxRun, runs[i]); }
        else runs[i] = 0;
        for (let j = i + 1; j < vs.length; j++)
          min = Math.min(min, Math.hypot(pos[i].x - pos[j].x, pos[i].z - pos[j].z));
      });
    }
    return { min, maxRun };
  };
  for (const [seed, dt] of [[1, 1 / 120], [16, 1 / 60], [29, 1 / 30]]) {
    const r = run(seed, dt);
    assert.ok(r.min > 4.2, 'seed' + seed + ' أقل مسافة: ' + r.min.toFixed(3));
    assert.ok(r.maxRun <= 20, 'seed' + seed + ' أطول وقوف: ' + r.maxRun.toFixed(1) + 'ث');
    console.log('   seed' + seed, 'أقل مسافة', r.min.toFixed(3), 'أطول وقوف', r.maxRun.toFixed(1) + 'ث');
  }
});


check('حزمة y: واقف قرب خط الوقوف لا يُعفى من إشغال الصندوق (seed2)', () => {
  // هندسة زوج seed2 dt1/30: تاكسي مستقيم واقف s=50.92 على حافة 9
  // وميكروباص بيلف شمال من حافة 4 لمخرج 50 قاطعًا حارته. قبل الإصلاح
  // قرب التاكسي من خط الوقوف (stopDist=2.28) عفاه من إشغال الصندوق
  // فعدّى أثناء اللفة وانتهى التداخل OBB -0.834 في الأسطول الكامل.
  const taxi = makeVehicle(graph.edges[9], { s: 50.92, speed: 0, cruise: 10.4, type: 'taxi' });
  taxi.nextEdge = graph.edges[5];
  const micro = makeVehicle(graph.edges[4], { s: 56.4, speed: 1.8, cruise: 7.3, type: 'microbus' });
  micro.nextEdge = graph.edges[50];
  let min = Infinity, maxTaxiS = 0;
  for (let f = 0; f < 30 * 8; f++) {
    stepTraffic(graph, [taxi, micro], 1 / 30, () => 0);
    const pa = vehiclePosition(graph, taxi), pb = vehiclePosition(graph, micro);
    min = Math.min(min, Math.hypot(pa.x - pb.x, pa.z - pb.z));
    if (micro.edge.id === 4)
      maxTaxiS = Math.max(maxTaxiS, taxi.edge.id === 9 ? taxi.s : 60);
  }
  assert.ok(maxTaxiS <= 51.2, 'التاكسي اتحرك أثناء اللفة لحد s=' + maxTaxiS.toFixed(2));
  assert.ok(min > 4.2, 'أقل مسافة مراكز: ' + min.toFixed(3));
  assert.equal(taxi.edge.id, 5, 'التاكسي لازم يعدي بعد خروج الميكروباص، لا جمود');
  console.log('   واقف عند s=' + maxTaxiS.toFixed(2) + ' أثناء اللفة، أقل مسافة', min.toFixed(3));
});

// ===== r187 تامر: الترافيك يطيع إشارات التقاطعات =====
const sigPlan = planTrafficSignals(centers);
const edgeInto = (vertical, lane, fromCoord) => graph.edges.find(e =>
  e.vertical === vertical && e.dir === 1 && e.lane === lane
  && (vertical ? graph.nodes[e.from].z : graph.nodes[e.from].x) === fromCoord);
const straightOf = e => graph.edges.find(x => x.from === e.to
  && x.vertical === e.vertical && x.dir === e.dir && x.lane === e.lane);
const runSignal = (edge, t0, seconds, s0 = 30) => {
  const v = makeVehicle(edge, { s: s0, speed: 9, cruise: 9.5, type: 'car' });
  v.nextEdge = straightOf(edge);
  let maxS = 0, minSpeed = Infinity, crossedAt = null;
  for (let f = 0; f < seconds * 30; f++) {
    stepTraffic(graph, [v], 1 / 30, () => 0, null,
      { t: t0 + f / 30, byKey: sigPlan.byKey });
    if (v.edge.id === edge.id) { maxS = Math.max(maxS, v.s); minSpeed = Math.min(minSpeed, v.speed); }
    else if (crossedAt === null) crossedAt = t0 + f / 30;
  }
  return { v, maxS, minSpeed, crossedAt };
};

check('إشارة: 9 تقاطعات محاور رئيسية ودورة 42ث بلا تعارض محاور', () => {
  assert.equal(sigPlan.junctions.length, 9);
  assert.ok(sigPlan.byKey.has('0,0') && !sigPlan.byKey.has('60,60'));
  assert.equal(SIGNAL_CYCLE, 42);
  for (let t = 0; t < 42; t += 0.25) {
    const ph = signalPhaseAt(t, 0);
    assert.ok(!(ph.ns !== 'red' && ph.ew !== 'red'), 'تعارض عند t=' + t);
  }
  assert.equal(signalPhaseAt(2, 0).ns, 'green');
  assert.equal(signalPhaseAt(24, 0).ns, 'red');
  assert.equal(signalPhaseAt(24, 0).ew, 'green');
});

check('إشارة حمراء: وقوف قبل خط الوقوف بلا عبور (NS وEW)', () => {
  for (const [edge, t0] of [[edgeInto(true, 0, -60), 24], [edgeInto(false, 0, -60), 2]]) {
    const r = runSignal(edge, t0, 10);
    assert.equal(r.crossedAt, null, 'عبرت الأحمر');
    assert.ok(r.maxS <= 45.5, 'الصدام عدى خط الوقوف 47.8: s=' + r.maxS.toFixed(2));
    assert.ok(r.v.speed < 0.5 && r.v.s > 42, 'ما وقفتش عند الخط: s=' + r.v.s.toFixed(2));
    console.log('   أحمر وقف s=' + r.v.s.toFixed(2) + ' صدام قبل الخط بـ'
      + (47.8 - r.v.s - 2.3).toFixed(2) + 'م');
  }
});

check('إشارة خضراء: عبور بلا تهدئة (NS وEW)', () => {
  for (const [edge, t0] of [[edgeInto(true, 0, -60), 2], [edgeInto(false, 0, -60), 24]]) {
    const r = runSignal(edge, t0, 6);
    assert.ok(r.crossedAt !== null, 'ما عبرتش على الأخضر');
    assert.ok(r.minSpeed > 8, 'هدّت على الأخضر: ' + r.minSpeed.toFixed(2));
  }
});

check('تقاطع بلا إشارة: لا وقوف وهمي في أي طور', () => {
  const edge = edgeInto(true, 60, 0); // داخل على (60,60) غير المُشار
  for (const t0 of [2, 24]) {
    const r = runSignal(edge, t0, 6);
    assert.ok(r.crossedAt !== null && r.minSpeed > 8,
      'وقفت عند تقاطع بلا إشارة t0=' + t0);
  }
});

check('أحمر ثم أخضر: انطلاق بعد الوقوف لا جمود', () => {
  const edge = edgeInto(true, 0, -60);
  const v = makeVehicle(edge, { s: 45, speed: 0, cruise: 9.5, type: 'car' });
  v.nextEdge = straightOf(edge);
  let crossedAt = null;
  for (let f = 0; f < 14 * 30; f++) {
    const t = 36 + f / 30; // NS أحمر لحد 42، أخضر بعدها
    stepTraffic(graph, [v], 1 / 30, () => 0, null, { t, byKey: sigPlan.byKey });
    if (t < 42) assert.ok(v.edge.id === edge.id && v.s <= 45.5, 'اتحركت على الأحمر');
    else if (v.edge.id !== edge.id && crossedAt === null) crossedAt = t;
  }
  assert.ok(crossedAt !== null && crossedAt < 50, 'ما انطلقتش بعد الأخضر');
  console.log('   انطلقت وعبرت عند t=' + crossedAt.toFixed(1));
});

check('أصفر: يقف لو يقدر ويكمل لو قريب بسرعة', () => {
  const edge = edgeInto(true, 0, -60);
  const far = makeVehicle(edge, { s: 20, speed: 5, cruise: 9.5, type: 'car' });
  assert.ok(Number.isFinite(signalGapFor(graph, far, 17, sigPlan.byKey)),
    'أصفر بعيد بسرعة قليلة لازم يقف');
  const near = makeVehicle(edge, { s: 40, speed: 11, cruise: 11.5, type: 'car' });
  assert.equal(signalGapFor(graph, near, 17, sigPlan.byKey), Infinity,
    'أصفر قريب بسرعة عالية يكمل بلا فرملة مذعورة');
});

check('أحمر لا يورّث كسر جمود للأخضر (yieldWait يتصفّر)', () => {
  const edge = edgeInto(true, 0, -60);
  const v = makeVehicle(edge, { s: 45, speed: 0, cruise: 9.5, type: 'car' });
  v.nextEdge = straightOf(edge); v.yieldWait = 10;
  stepTraffic(graph, [v], 1 / 30, () => 0, null, { t: 24, byKey: sigPlan.byKey });
  assert.equal(v.yieldWait, 0);
});

check('أخضر مستقيم لا يقف خلف لافّ يمين محتجَز عند أحمره', () => {
  const greenEdge = edgeInto(false, 0, -60); // EW أخضر عند t=24
  const green = makeVehicle(greenEdge, { s: 30, speed: 9, cruise: 9.5, type: 'car' });
  green.nextEdge = straightOf(greenEdge);
  const redEdge = edgeInto(true, 0, -60); // NS أحمر عند t=24
  const red = makeVehicle(redEdge, { s: 45, speed: 0, cruise: 9.5, type: 'car' });
  red.nextEdge = green.nextEdge; // هيلف يمين لنفس مخرج الأخضر
  let crossed = false, minSpeed = Infinity;
  for (let f = 0; f < 6 * 30; f++) {
    stepTraffic(graph, [green, red], 1 / 30, () => 0, null,
      { t: 24 + f / 30, byKey: sigPlan.byKey });
    if (green.edge.id === greenEdge.id) minSpeed = Math.min(minSpeed, green.speed);
    else crossed = true;
    assert.equal(red.edge.id, redEdge.id, 'الحمراء اتحركت على الأحمر');
  }
  assert.ok(crossed && minSpeed > 5,
    'الأخضر وقف خلف محتجَز أحمر: minSpeed=' + minSpeed.toFixed(2));
  console.log('   أخضر عبر وأدنى سرعة ' + minSpeed.toFixed(2));
});

// حزمة az: لافّ يقف قبل زبرا المخرج أثناء أخضر/وامض مشاة المخرج
const interiorPlan = planTrafficSignals(centers, { mode: 'interior' });
const turnerSim = side => {
  const edge = graph.edges.find(e => e.vertical && e.lane === 60 && e.dir === 1
    && graph.nodes[e.from].z === -60); // جنوبًا داخل (60,0)، أخضر NS عند t=2
  const exit = graph.outgoing.get(edge.to)
    .find(e => !e.vertical && (side > 0 ? e.dir === -1 : e.dir === 1));
  const v = makeVehicle(edge, { s: 38, speed: 6, cruise: 9, type: 'car' });
  v.nextEdge = exit;
  const offset = interiorPlan.byKey.get('60,0').offset;
  let entered = null, stopped = null, crossedAt = null;
  for (let f = 0; f < 40 * 30; f++) {
    const t = 2 + f / 30;
    stepTraffic(graph, [v], 1 / 30, () => 0, null, { t, byKey: interiorPlan.byKey });
    const p = vehiclePosition(graph, v);
    const dx = (p.x - 60) * (side > 0 ? -1 : 1); // مسافة المركز على محور المخرج
    const ped = pedestrianState(t, 'ew', offset);
    if (ped !== 'red' && dx >= 7.3 && dx <= 10.7 && Math.abs(p.z) <= 6.3 && entered === null) entered = t;
    if (ped !== 'red' && v.speed < 0.3 && dx > 0 && dx < 7.3) stopped = { t, dx };
    if (dx > 12 && crossedAt === null) { crossedAt = t; break; }
  }
  return { entered, stopped, crossedAt };
};
check('az: لافّ يمين يقف قبل زبرا المخرج أثناء أخضر المشاة ثم يخلّي', () => {
  const r = turnerSim(1);
  assert.equal(r.entered, null, 'دخل الزبرا أثناء أخضر/وامض المشاة');
  assert.ok(r.stopped && r.stopped.dx + 2.3 < 7.3, 'ما وقفش بأنفه قبل الزبرا: ' + JSON.stringify(r.stopped));
  assert.ok(r.crossedAt !== null && r.crossedAt < 14, 'ما خلّاش الصندوق قبل أخضر العرضي: ' + r.crossedAt);
  console.log('   يمين وقف مركز dx=' + r.stopped.dx.toFixed(2) + ' وخلّى t=' + r.crossedAt.toFixed(2));
});
check('az: لافّ شمال يقف قبل زبرا المخرج أثناء أخضر المشاة ثم يخلّي', () => {
  const r = turnerSim(-1);
  assert.equal(r.entered, null, 'دخل الزبرا أثناء أخضر/وامض المشاة');
  assert.ok(r.stopped && r.stopped.dx + 2.3 < 7.3, 'ما وقفش بأنفه قبل الزبرا: ' + JSON.stringify(r.stopped));
  assert.ok(r.crossedAt !== null && r.crossedAt < 14, 'ما خلّاش الصندوق قبل أخضر العرضي: ' + r.crossedAt);
  console.log('   شمال وقف مركز dx=' + r.stopped.dx.toFixed(2) + ' وخلّى t=' + r.crossedAt.toFixed(2));
});
check('az: فجوة الزبرا Infinity لمستقيم/بلا إشارة/أحمر مشاة/ملتزم عدّى الوقوف', () => {
  const edge = graph.edges.find(e => e.vertical && e.lane === 60 && e.dir === 1
    && graph.nodes[e.from].z === -60);
  const exit = graph.outgoing.get(edge.to).find(e => !e.vertical && e.dir === -1);
  const v = makeVehicle(edge, { s: 38, speed: 6, cruise: 9, type: 'car' });
  v.nextEdge = exit;
  const info = turnInfo(graph, edge, exit);
  assert.ok(Number.isFinite(turningZebraYieldGap(graph, v, info,
    { t: 2, byKey: interiorPlan.byKey })), 'لافّ على أخضر مشاة بلا فجوة');
  assert.equal(turningZebraYieldGap(graph, v, info, null), Infinity);
  assert.equal(turningZebraYieldGap(graph, v, info,
    { t: 20, byKey: interiorPlan.byKey }), Infinity, 'أحمر مشاة ولسه واقف');
  const straight = graph.outgoing.get(edge.to).find(e => e.vertical && e.dir === 1);
  v.nextEdge = straight;
  assert.equal(turningZebraYieldGap(graph, v, turnInfo(graph, edge, straight),
    { t: 2, byKey: interiorPlan.byKey }), Infinity, 'مستقيم اتفرمل للزبرا');
});

// r246 تهدئة المطبات: اقتراب مستقيم على الرئيسي x=0 (مطب مدينة
// z=30 ارتفاع .14 ومطب قديم منتصف بلوك) من بلوكين قبلها.
const bumpApproach = (type, cruise) => {
  const edge = graph.edges.find(e => e.vertical && e.lane === 0 && e.dir === 1
    && graph.nodes[e.from].z === -60);
  const v = makeVehicle(edge, { s: 0, speed: cruise, cruise, type });
  v.nextEdge = graph.outgoing.get(edge.to)
    .find(e => e.vertical && e.dir === 1 && e.lane === 0);
  let atBump = null, minAccel = 0, stopped = false;
  for (let i = 0; i < 60 * 40 && atBump === null; i++) {
    stepTraffic(graph, [v], 1 / 60, () => 0);
    minAccel = Math.min(minAccel, v.accel);
    if (v.speed < 0.3) stopped = true;
    const pos = positionOnEdge(graph, v.edge, v.s);
    if (v.edge.lane === 0 && pos.z >= 30 - 0.35 * v.length) atBump = v.speed;
  }
  return { atBump, minAccel, stopped, v };
};
check('r246 مرور يهدئ قبل مطب الرئيسي بلا وقوف ولا فرملة ذعر', () => {
  for (const [type, cruise, hi] of [['car', 11.5, 3.4], ['taxi', 12.5, 3.6],
      ['microbus', 10.5, 2.9], ['truck', 9, 2.6], ['motorcycle', 12.5, 3.7]]) {
    const r = bumpApproach(type, cruise);
    assert.ok(r.atBump !== null && r.atBump <= hi,
      `${type} عبر المطب بـ${r.atBump}م/ث`);
    assert.ok(r.minAccel >= -2.7, `${type} فرملة ${r.minAccel}`);
    assert.ok(!r.stopped, `${type} وقف قبل المطب`);
    console.log(`   ${type} عند المطب ${r.atBump.toFixed(2)}م/ث أقصى فرملة ${r.minAccel.toFixed(2)}`);
  }
});
check('r246 لا سقف مطب على حافة أفقية ولا أثناء لفة ولا بعد التحرير', () => {
  const hEdge = graph.edges.find(e => !e.vertical && e.lane === 0 && e.dir === 1
    && graph.nodes[e.from].x === -60);
  const hv = makeVehicle(hEdge, { s: 30, speed: 9, cruise: 9, type: 'car' });
  assert.equal(bumpCruiseCap(graph, hv), Infinity);
  const edge = graph.edges.find(e => e.vertical && e.lane === 0 && e.dir === 1
    && graph.nodes[e.from].z === 0);
  const v = makeVehicle(edge, { s: 20, speed: 9, cruise: 9, type: 'car' });
  assert.ok(bumpCruiseCap(graph, v) < 9, 'مفيش سقف قبل مطب z=30');
  v.turn = { fromEdge: edge, toEdge: null };
  assert.equal(bumpCruiseCap(graph, v), Infinity);
  v.turn = null; v.s = 45; // مركز z=45: خلفي خرج من مطب 30 من زمان
  assert.ok(bumpCruiseCap(graph, v) > 9, 'السقف ما اتحررش بعد المطب');
});
check('r246 تابع خلف قائد مهدئ لا يصدمه عند المطب', () => {
  const edge = graph.edges.find(e => e.vertical && e.lane === 0 && e.dir === 1
    && graph.nodes[e.from].z === -60);
  const lead = makeVehicle(edge, { s: 20, speed: 10, cruise: 10.5, type: 'microbus' });
  const fol = makeVehicle(edge, { s: 8, speed: 11.5, cruise: 11.5, type: 'car' });
  let minGap = Infinity;
  for (let i = 0; i < 60 * 30; i++) {
    stepTraffic(graph, [lead, fol], 1 / 60, () => 0);
    if (lead.edge === fol.edge) minGap = Math.min(minGap, lead.s - fol.s);
  }
  assert.ok(minGap > 3, `فجوة مركز لمركز ${minGap}`);
  console.log(`   أصغر فجوة متابعة ${minGap.toFixed(2)}م`);
});


// r255 نور فرملة المرور: هيستيريسيس وتنعيم ووقوف
check('r255 نور فرملة: يولع تحت -0.6 ويثبت داخل النطاق وينطفئ فوق -0.25', () => {
  let s = brakeLightStep(null, -1.37, 8, 0.1, 'car'); // تهدئة مطب مقاسة
  assert.equal(s.on, true); assert.ok(Math.abs(s.level - 0.8) < 1e-9);
  s = brakeLightStep(s, -0.4, 6, 0.1, 'car'); // داخل النطاق: يكمل صعود لا يثبت
  assert.equal(s.on, true); assert.equal(s.level, 1);
  for (let i = 0; i < 20; i++) s = brakeLightStep(s, -0.55, 5, 1 / 60, 'car');
  assert.equal(s.on, true, 'وميض حول العتبة');
  s = brakeLightStep(s, -0.1, 5, 0.1, 'car');
  assert.equal(s.on, false); assert.ok(Math.abs(s.level - 0.5) < 1e-9);
  s = brakeLightStep(s, -0.4, 5, 0.1, 'car'); // داخل النطاق من تحت: لا يولع
  assert.equal(s.on, false); assert.equal(s.level, 0);
});
check('r255 نور فرملة: الواقف مولع والموتوسيكل أخف ومدخلات فاسدة آمنة', () => {
  let s = brakeLightStep(null, 0, 0, 0.1, 'car'); // واقف عند إشارة
  assert.equal(s.on, true);
  for (let i = 0; i < 30; i++) s = brakeLightStep(s, 0, 0, 1 / 60, 'car'); // أحمر كامل
  s = brakeLightStep(s, 2.2, 0.5, 0.1, 'car'); // انطلاق أخضر
  assert.equal(s.on, false);
  assert.equal(brakeLightStep(null, -0.5, 9, 0.1, 'motorcycle').on, true);
  assert.equal(brakeLightStep(null, -0.5, 9, 0.1, 'car').on, false);
  const bad = brakeLightStep({ level: NaN, on: 'x' }, NaN, NaN, NaN, 'car');
  assert.ok(Number.isFinite(bad.level) && bad.level >= 0 && bad.level <= 1);
  assert.equal(brakeLightStep({ level: 0.5, on: true }, -1, 8, 0, 'car').level, 0.5);
  assert.equal(brakeLightStep({ level: 0.5, on: true }, -1, 8, -5, 'car').level, 0.5);
  assert.ok(brakeLightStep({ level: 0, on: false }, -1, 8, 99, 'car').level <= 0.8 + 1e-9);
  assert.equal(BRAKE_LIGHT.stopped, 0.3);
});
check('r258 نور فرملة: المركون مطفي ووقوف >30ث يحرر النور والحركة تصفر', () => {
  // مركون صريح: لا يولع أصلًا رغم speed=0، ولو كان مولعًا يطفئ
  let s = brakeLightStep(null, 0, 0, 0.1, 'car', { parked: true });
  assert.equal(s.on, false); assert.equal(s.level, 0);
  s = brakeLightStep({ level: 1, on: true, onFor: 5 }, 0, 0, 0.1, 'car', { parked: true });
  assert.equal(s.on, false); assert.ok(s.level < 1, 'ينزل لا يثبت مولعًا');
  for (let i = 0; i < 30; i++) s = brakeLightStep(s, 0, 0, 1 / 60, 'car', { parked: true });
  assert.equal(s.level, 0);
  // وقوف إشارة عادي (<=30ث) يفضل مولعًا، وفوق 30ث يتحرر
  s = null;
  for (let i = 0; i < 60 * 29; i++) s = brakeLightStep(s, 0, 0, 1 / 60, 'car');
  assert.equal(s.on, true, 'وقوف 29ث مولع');
  for (let i = 0; i < 60 * 3; i++) s = brakeLightStep(s, 0, 0, 1 / 60, 'car');
  assert.equal(s.on, false, 'وقوف فوق 30ث محرر');
  assert.equal(s.level, 0);
  // حركة فوق 0.3 تصفر العدّاد: وقوف جديد يولع تاني
  s = brakeLightStep(s, 1.5, 2, 0.1, 'car');
  assert.equal(s.stoppedFor, 0);
  s = brakeLightStep(s, 0, 0, 0.1, 'car');
  assert.equal(s.on, true);
  assert.equal(BRAKE_LIGHT.parkedAfter, 30);
});
check('r260 نور فرملة: تصفير لحظة الإخفاء وحفظ stoppedFor وقاعدة ذيل واحدة', () => {
  // عربية مولعة تتخفي: تصفير فوري لا تناقص (خطوة parked واحدة تسيب 0.5)
  const lit = { level: 1, on: true, onFor: 0.5, stoppedFor: 0 };
  assert.deepEqual(parkBrakeLight(lit), { level: 0, on: false, onFor: 0, creepOffFor: 0, wasOn: true, stoppedFor: 0 });
  assert.deepEqual(parkBrakeLight(parkBrakeLight(lit)), parkBrakeLight(lit), 'idempotent');
  // وقوف طويل محفوظ: لا يرجع مولعًا بعد الإخفاء، والحركة تصفره
  let s = parkBrakeLight({ level: 0, on: false, onFor: 0, stoppedFor: 40 });
  assert.equal(s.stoppedFor, 40);
  s = brakeLightStep(s, 0, 0, 0.1, 'car');
  assert.equal(s.on, false, 'واقف >30ث يفضل محررًا بعد الرجوع');
  // واقف عند إشارة يولع بصعود طبيعي عند الرجوع لا وميض فوري كامل
  s = brakeLightStep(parkBrakeLight(lit), 0, 0, 1 / 60, 'car');
  assert.equal(s.on, true); assert.ok(s.level > 0 && s.level < 0.2, `صعود ${s.level}`);
  // راجع متسارع: لا نور قديم
  s = brakeLightStep(parkBrakeLight(lit), 1.5, 9, 1 / 60, 'car');
  assert.equal(s.level, 0);
  // قاعدة الذيل: نهار/ليل عند الصفر والذروة 2.4 ثابتة، وNaN آمن
  assert.equal(brakeTailEmissive(0, 0), 0.35);
  assert.ok(Math.abs(brakeTailEmissive(0, 1) - 0.8) < 1e-9);
  assert.ok(Math.abs(brakeTailEmissive(1, 0) - 2.4) < 1e-9);
  assert.ok(Math.abs(brakeTailEmissive(1, 1) - 2.4) < 1e-9);
  assert.equal(brakeTailEmissive(NaN, NaN), 0.35);
  assert.deepEqual(parkBrakeLight(null), { level: 0, on: false, onFor: 0, creepOffFor: 0, wasOn: false, stoppedFor: 0 });
});
check('r271 استئناف cull: واقف إشارة يرجع مولعًا ومتسارع لا نور وهمي', () => {
  const parked = parkBrakeLight({ level: 1, on: true, onFor: 9, stoppedFor: 9 });
  // hold: كامل فورًا لا صعود، onFor=minOn فلا تأخير إطفاء، stoppedFor محفوظ
  assert.deepEqual(resumeBrakeLight(parked, 'hold', -0.1, 0, 'car'),
    { level: 1, on: true, onFor: BRAKE_LIGHT.minOn, creepOffFor: 0, stoppedFor: 9 });
  // creep مريّح يولع، وحدود صارمة: سرعة 0.6/1.5 وaccel=creepOn لا تولع
  assert.equal(resumeBrakeLight(parked, 'creep', -0.1, 1.0, 'car').on, true);
  assert.equal(resumeBrakeLight(parked, 'creep', -0.04, 1.0, 'motorcycle').on, true, 'موتو -0.04');
  assert.equal(resumeBrakeLight(parked, 'creep', -0.04, 1.0, 'car').on, true, 'r276 wasOn داخل شريط creep');
  assert.equal(resumeBrakeLight(parked, 'hold', -0.1, 0.6, 'car').on, false, 'حد hold');
  assert.equal(resumeBrakeLight(parked, 'creep', -0.1, 1.5, 'car').on, false, 'حد creep');
  assert.equal(resumeBrakeLight(parked, 'creep', BRAKE_LIGHT.creepOn, 1.0, 'car').on, true, 'r276 مساواة creepOn تحفظ wasOn');
  // free/متسارع/فاسد: مركون كما هو، بلا استثناء
  for (const [h, a, v] of [['creep', 0.3, 1.0], ['hold', NaN, NaN],
      [null, -1, 0], ['hold', -1, -1], ['creep', -Infinity, 1.0]])
    assert.deepEqual(resumeBrakeLight(parked, h, a, v, 'car'), { ...parked, wasOn: false }, `${h}/${a}/${v}`);
  assert.equal(resumeBrakeLight(null, 'hold', 0, 0, 'car').level, 1);
  // بعد الاستئناف انطلاق creep يطفي فورًا (onFor=minOn لا يحبس)
  const resumed = resumeBrakeLight(parked, 'creep', -0.1, 1.0, 'car');
  assert.equal(brakeLightStep(resumed, 0.6, 1.0, 1 / 60, 'car', { hold: 'creep' }).on, false);
});
check('r274 استئناف cull: فرملة قوية free ترجع مولعة لا صعود من صفر', () => {
  const parked = parkBrakeLight({ level: 1, on: true, onFor: 9, stoppedFor: 9 });
  // free بتفرمل بقوة: كامل فورًا وstoppedFor محفوظ وonFor=minOn
  assert.deepEqual(resumeBrakeLight(parked, 'free', -1.5, 8, 'car'),
    { level: 1, on: true, onFor: BRAKE_LIGHT.minOn, creepOffFor: 0, stoppedFor: 9 });
  assert.equal(resumeBrakeLight(parked, null, -1, 9, 'car').level, 1, 'مضيف قديم');
  assert.equal(resumeBrakeLight(parked, 'free', -0.5, 8, 'motorcycle').on, true, 'موتو بين العتبتين');
  assert.equal(resumeBrakeLight(parked, 'free', -0.5, 8, 'car').on, true, 'r276 عربية داخل شريطها wasOn');
  // حدود صارمة: مساواة العتبة وسرعة تحت stopped لا تولع، و0.3 بالضبط تولع
  assert.equal(resumeBrakeLight(parked, 'free', BRAKE_LIGHT.on, 8, 'car').on, true, 'r276 مساواة on داخل الشريط');
  assert.equal(resumeBrakeLight(parked, 'free', BRAKE_LIGHT.motoOn, 8, 'motorcycle').on, true, 'r276 مساواة motoOn');
  assert.equal(resumeBrakeLight(parked, 'free', -1, 0.29, 'car').on, true, 'r279 wasOn فرملة قوية بطيئة تستعاد');
  assert.equal(resumeBrakeLight(parked, 'free', -1, BRAKE_LIGHT.stopped, 'car').on, true);
  // فاسد/غريب: مركون بلا رمي ولا إكراه أنواع
  for (const [h, a, v] of [['free', NaN, 8], ['free', -Infinity, 8], ['free', -1, Infinity],
      ['free', -1, NaN], ['free', -1, -5], ['free', '-1', '8'], ['free', [-1], [8]],
      ['parked', -1, 8], ['free', Symbol(), 8]])
    assert.deepEqual(resumeBrakeLight(parked, h, a, v, 'car'), { ...parked, wasOn: false }, `${String(h)}/${String(a)}/${String(v)}`);
  // بعد الاستئناف خفوت الفرملة فوق حد الإطفاء يطفي فورًا ثم يهبط 5/ث
  const resumed = resumeBrakeLight(parked, 'free', -1.5, 8, 'car');
  const next = brakeLightStep(resumed, 0, 8, 1 / 60, 'car', { hold: 'free' });
  assert.equal(next.on, false); assert.ok(next.level < 1 && next.level > 0.9, `هبوط ${next.level}`);
  // وشريط الهيستيريسيس يصمد: accel بين on وoff لا يطفي المستأنف
  assert.equal(brakeLightStep(resumed, -0.4, 8, 1 / 60, 'car', { hold: 'free' }).on, true);
});
check('r276 استئناف cull: هيستيريسيس wasOn داخل الشريط فقط وبلا لصق', () => {
  const parked = parkBrakeLight({ level: 1, on: true, onFor: 9, stoppedFor: 0 });
  // creep داخل الشريط شاملًا الحدين: كامل فورًا ويصمد في step
  for (const a of [BRAKE_LIGHT.creepOn, 0, BRAKE_LIGHT.creepOff]) {
    const r = resumeBrakeLight(parked, 'creep', a, 1.0, 'car');
    assert.equal(r.level, 1, `creep ${a}`); assert.equal('wasOn' in r, false, 'مستهلك');
    assert.equal(brakeLightStep(r, a, 1.0, 1 / 60, 'car', { hold: 'creep' }).on, true);
  }
  assert.equal(resumeBrakeLight(parked, 'creep', 0.21, 1.0, 'car').on, false, 'فوق creepOff');
  assert.equal(resumeBrakeLight(parked, 'creep', 0, 1.5, 'car').on, false, 'حد سرعة creep');
  // free/null داخل الشريط شاملًا off النوعي، والموتو بحدّه لا حد العربية
  assert.equal(resumeBrakeLight(parked, 'free', -0.4, 8, 'car').level, 1);
  assert.equal(resumeBrakeLight(parked, null, BRAKE_LIGHT.off, 8, 'car').on, true, 'مساواة off');
  assert.equal(resumeBrakeLight(parked, 'free', -0.24, 8, 'car').on, false, 'فوق off');
  assert.equal(resumeBrakeLight(parked, 'free', -0.2, 5, 'motorcycle').on, true, 'موتو داخل شريطه');
  assert.equal(resumeBrakeLight(parked, null, -0.2, 5, 'motorcycle').on, true, 'موتو null بحدّه');
  assert.equal(resumeBrakeLight(parked, 'free', BRAKE_LIGHT.motoOff, 5, 'motorcycle').on, true);
  assert.equal(resumeBrakeLight(parked, 'free', -0.14, 5, 'motorcycle').on, false, 'فوق motoOff');
  assert.equal(resumeBrakeLight(parked, 'free', -0.4, 0.29, 'car').on, true, 'r279 free بطيء داخل الشريط يستعاد');
  // مطفي قبل الإخفاء لا يُخترع له نور، وwasOn فاسد لا يولع
  const parkedOff = parkBrakeLight({ level: 0, on: false, onFor: 0, stoppedFor: 0 });
  assert.equal(resumeBrakeLight(parkedOff, 'creep', 0, 1.0, 'car').on, false);
  assert.equal(resumeBrakeLight(parkedOff, 'free', -0.4, 8, 'car').on, false);
  for (const w of ['true', 1, null, undefined])
    assert.equal(resumeBrakeLight({ ...parkedOff, wasOn: w }, 'creep', 0, 1.0, 'car').on, false, `wasOn ${String(w)}`);
  // فاسد مع wasOn: مطفي بلا رمي ولا إكراه
  for (const [h, a, v] of [['creep', NaN, 1], ['creep', 0, Infinity], ['free', '-0.4', 8],
      ['free', -0.4, '8'], ['parked', 0, 1], ['creep', Symbol(), 1], ['free', -0.4, Symbol()]])
    assert.equal(resumeBrakeLight(parked, h, a, v, 'car').on, false, `${String(h)}/${String(a)}/${String(v)}`);
  // استهلاك مرة واحدة: رجوع فاشل ثم park ثم رجوع داخل الشريط يبقى مطفيًا
  const failed = resumeBrakeLight(parked, 'free', 0, 8, 'car');
  assert.equal(failed.wasOn, false);
  assert.equal(resumeBrakeLight(parkBrakeLight(failed), 'free', -0.4, 8, 'car').on, false, 'لا قيامة');
  // دورة كاملة: استعادة ثم إطفاء step ثم park/resume لا تحيي القديم
  let s = resumeBrakeLight(parked, 'creep', 0, 1.0, 'car');
  s = brakeLightStep(s, 0.6, 1.0, 1 / 60, 'car', { hold: 'creep' });
  assert.equal(s.on, false, 'انطلاق يطفي المستعاد فورًا');
  assert.equal(resumeBrakeLight(parkBrakeLight(s), 'creep', 0, 1.0, 'car').on, false, 'لا لصق');
  // park متكرر قبل أي resume يحفظ الذاكرة
  assert.equal(resumeBrakeLight(parkBrakeLight(parked), 'creep', 0, 1.0, 'car').on, true, 'double park');
});
check('r279 استئناف cull: free بطيء wasOn حتى off وبلا نور مخترع', () => {
  const parked = parkBrakeLight({ level: 1, on: true, onFor: 9, stoppedFor: 0 });
  // داخل الشريط النوعي شاملًا الحدين وسرعة [0,0.3): كامل ويصمد في step
  for (const [a, v, t] of [[BRAKE_LIGHT.on, 0, 'car'], [-0.4, 0.1, 'car'],
      [BRAKE_LIGHT.off, 0.29, 'car'], [BRAKE_LIGHT.motoOn, 0.1, 'motorcycle'],
      [-0.2, 0.29, 'motorcycle'], [BRAKE_LIGHT.motoOff, 0, 'motorcycle']]) {
    const r = resumeBrakeLight(parked, 'free', a, v, t);
    assert.equal(r.level, 1, `${t}/${a}/${v}`); assert.equal('wasOn' in r, false, 'مستهلك');
    assert.equal(brakeLightStep(r, a, v, 1 / 60, t, { hold: 'free' }).on, true, `يصمد ${t}/${a}`);
  }
  // خارج الشريط: فوق off لا نور، وأقوى من on بحارس المركون ثم step يولّعها
  assert.equal(resumeBrakeLight(parked, 'free', -0.24, 0.1, 'car').on, false, 'فوق off');
  assert.equal(resumeBrakeLight(parked, 'free', 0, 0.1, 'car').on, false, 'مركون accel صفر');
  assert.equal(resumeBrakeLight(parked, 'free', -0.14, 0.1, 'motorcycle').on, false, 'موتو فوق motoOff');
  const parkedOff = parkBrakeLight({ level: 0, on: false, onFor: 0, stoppedFor: 0 });
  const hard = resumeBrakeLight(parked, 'free', -1, 0.1, 'car');
  assert.equal(hard.level, 1, 'wasOn قوية بطيئة كاملة لا صعود');
  assert.equal(resumeBrakeLight(parkedOff, 'free', -1, 0.1, 'car').on, false, 'حارس مركون r274 لـwasOff يبقى');
  // null البطيء لا يستعاد هنا: قاعدة وقوف step تحكمه وlongStopped يحرره
  assert.equal(resumeBrakeLight(parked, null, -0.4, 0.1, 'car').on, false, 'null بطيء مستبعد');
  assert.equal(resumeBrakeLight(parked, undefined, -0.4, 0.1, 'car').on, false, 'undefined بطيء مستبعد');
  // مطفي قبل الإخفاء وفاسد وسالب: لا اختراع ولا رمي
  assert.equal(resumeBrakeLight(parkedOff, 'free', -0.4, 0.1, 'car').on, false, 'wasOff');
  for (const [a, v] of [[NaN, 0.1], [-0.4, NaN], ['-0.4', 0.1], [-0.4, '0.1'],
      [-0.4, -0.1], [-Infinity, 0.1], [-0.4, Infinity], [Symbol(), 0.1]])
    assert.equal(resumeBrakeLight(parked, 'free', a, v, 'car').on, false, `${String(a)}/${String(v)}`);
  // خياطة 0.3 وتحت on مباشرة واستهلاك فاشل وحالة كاملة
  assert.equal(resumeBrakeLight(parked, 'free', -0.4, BRAKE_LIGHT.stopped, 'car').on, true, 'خياطة stopped');
  assert.equal(resumeBrakeLight(parked, 'free', -0.61, 0.1, 'car').on, true, 'تحت on عربية wasOn');
  assert.equal(resumeBrakeLight(parked, 'free', -0.41, 0.1, 'motorcycle').on, true, 'تحت motoOn wasOn');
  assert.deepEqual(resumeBrakeLight(parkBrakeLight({ level: 1, on: true, onFor: 9, stoppedFor: 7 }),
    'free', -0.4, 0.1, 'car'),
    { level: 1, on: true, onFor: BRAKE_LIGHT.minOn, creepOffFor: 0, stoppedFor: 7 });
  const failedSlow = resumeBrakeLight(parked, 'free', -0.24, 0.1, 'car');
  assert.equal(failedSlow.wasOn, false, 'فشل بطيء يستهلك');
  assert.equal(resumeBrakeLight(parkBrakeLight(failedSlow), 'free', -0.4, 0.1, 'car').on, false, 'لا قيامة بطيئة');
  assert.equal(resumeBrakeLight(parked, 'parked', -0.4, 0.1, 'car').on, false, 'hold غريب');
  for (const w of ['true', 1])
    assert.equal(resumeBrakeLight({ ...parkedOff, wasOn: w }, 'free', -0.4, 0.1, 'car').on, false, `wasOn فاسد ${String(w)}`);
  // إطفاء بعد الاستعادة ثم دورة park/resume لا يحيي القديم
  let s = resumeBrakeLight(parked, 'free', -0.4, 0.1, 'car');
  s = brakeLightStep(s, 0, 0.1, 1 / 60, 'car', { hold: 'free' });
  assert.equal(s.on, false, 'فوق off يطفي المستعاد فورًا');
  assert.equal(resumeBrakeLight(parkBrakeLight(s), 'free', -0.4, 0.1, 'car').on, false, 'لا لصق');
});
check('r263 نور فرملة: hold صريح بلا حد 30ث وcreep يفرق عن الدواسة', () => {
  // تصنيف من قيد IDM: توازن وقوف hold، قائد بعيد free، زحف مقيد creep
  assert.equal(brakeHoldState(0, 0, 2.0, 2.0), 'hold');
  assert.equal(brakeHoldState(0, 0, 3.6, 3.0), 'hold', 'نقل s0=3 لا يفلت');
  assert.equal(brakeHoldState(0, 2.2, 40, 2.0), 'free', 'spawn بلا قيد');
  assert.equal(brakeHoldState(0.8, -0.1, 3.5, 2.0), 'creep');
  assert.equal(brakeHoldState(0.8, 0.4, Infinity, 2.0), 'free');
  assert.equal(brakeHoldState(NaN, NaN, NaN, NaN), 'free');
  // لاتش: نبضة زحف لا تطفي، وأمر انطلاق قوي يحرر
  assert.equal(brakeHoldState(0.4, 0.1, 2.8, 2.0, 'hold'), 'hold');
  assert.notEqual(brakeHoldState(0.4, 0.8, 2.8, 2.0, 'hold'), 'hold');
  // دايس فرامل 45ث يفضل مولعًا (كان ينطفئ بعد 30ث)
  let s = null;
  for (let i = 0; i < 60 * 45; i++) s = brakeLightStep(s, 0, 0, 1 / 60, 'car', { hold: 'hold' });
  assert.equal(s.on, true); assert.equal(s.level, 1);
  // زاحف بترييح خفيف يفضل مولعًا، وبانطلاق واضح ينطفئ
  s = brakeLightStep({ level: 1, on: true, onFor: 5 }, -0.1, 0.8, 0.1, 'car', { hold: 'creep' });
  assert.equal(s.on, true, 'ترييح زحف');
  s = brakeLightStep(s, 0.6, 1.0, 0.1, 'car', { hold: 'creep' });
  assert.equal(s.on, false, 'انطلاق من زحف');
  // free واقف لحظيًا بلا قيد: لا دواسة وهمية
  assert.equal(brakeLightStep(null, 2.2, 0, 0.1, 'car', { hold: 'free' }).on, false);
  // parked يغلب hold، وقيمة غريبة/قديمة ترجع للمسار القديم
  assert.equal(brakeLightStep({ level: 1, on: true, onFor: 5 }, 0, 0, 0.1, 'car',
    { parked: true, hold: 'hold' }).on, false);
  assert.equal(brakeLightStep(null, 0, 0, 0.1, 'car', { hold: undefined }).on, true);
  assert.equal(brakeLightStep(null, 0, 9, 0.1, 'car', { hold: 'hold' }).on, false, 'hold قديم بسرعة عالية');
  assert.equal(brakeLightStep(null, -0.2, 9, 0.1, 'car', { hold: 'creep' }).on, false, 'creep قديم بسرعة عالية');
});
check('r266 زحف أسرع 0.55-1.5: إعادة إضاءة بترييح وحدود ونهاية حافة', () => {
  // حدود فك اللاتش والزحف (توحة seq1295)
  assert.equal(brakeHoldState(0.549, 0.1, 4.0, 2.0, 'hold'), 'hold');
  assert.equal(brakeHoldState(0.55, 0.1, 4.0, 2.0, 'hold'), 'creep');
  assert.equal(brakeHoldState(1.499, 0, 5.0, 2.0), 'creep');
  assert.equal(brakeHoldState(1.5, 0, 5.0, 2.0), 'free');
  // انطلاق داخل الزحف يطفي، وترييح -0.1 عند 1.0م/ث يعيد الإضاءة
  // (كان يبقى مطفيًا بعتبة -0.15)، و-0.04 لا يولع فلا ولعة تسارع
  let s = brakeLightStep({ level: 1, on: true, onFor: 5 }, 0.6, 1.0, 0.1, 'car', { hold: 'creep' });
  assert.equal(s.on, false, 'انطلاق زحف');
  s = brakeLightStep(s, -0.1, 1.0, 0.1, 'car', { hold: 'creep' });
  assert.equal(s.on, true, 'إعادة إضاءة بترييح -0.1');
  assert.equal(brakeLightStep({ level: 0, on: false, onFor: 0 }, -0.04, 1.0, 0.1, 'car', { hold: 'creep' }).on, false);
  assert.equal(brakeLightStep({ level: 0, on: false, onFor: 0 }, -0.04, 1.0, 0.1, 'motorcycle', { hold: 'creep' }).on, true, 'موتو -0.04');
  assert.equal(brakeLightStep({ level: 0, on: false, onFor: 0 }, -0.02, 1.0, 0.1, 'motorcycle', { hold: 'creep' }).on, false);
  // رجوع من cull: park تصفّر on، والترييح في creep يعيد الإضاءة
  const parked = parkBrakeLight({ level: 1, on: true, onFor: 9, stoppedFor: 3 });
  assert.equal(brakeLightStep(parked, -0.1, 0.9, 0.1, 'car', { hold: 'creep' }).on, true, 'رجوع cull بترييح');
  // نهاية حافة بلا مخرج: زحف قرب النهاية creep لا free، وبعيد free
  const edge = graph.edges.find(e => e.vertical && e.dir === 1 && e.lane === 0
    && graph.nodes[e.from].z === -180);
  const dead = { ...graph, outgoing: new Map(graph.outgoing) };
  dead.outgoing.set(edge.to, []);
  const near = makeVehicle(edge, { s: 56, speed: 0.8, cruise: 9 });
  stepTraffic(dead, [near], 1 / 60, () => 0);
  assert.equal(near.brakeHold, 'creep', 'اقتراب نهاية حافة');
  const far = makeVehicle(edge, { s: 40, speed: 0.8, cruise: 9 });
  stepTraffic(dead, [far], 1 / 60, () => 0);
  assert.equal(far.brakeHold, 'free', 'بعيد عن النهاية');
});
check('r268 تأخير إطفاء زحف: نبضة قصيرة لا تطفي ومستمر يطفي وانطلاق فوري', () => {
  const lit = () => ({ level: 1, on: true, onFor: 5, stoppedFor: 0 });
  // نبضة 0.15ث عند 0.3 ثم ترييح: كان يطفي من أول فريم
  let s = lit();
  for (let i = 0; i < 9; i++) s = brakeLightStep(s, 0.3, 1.0, 1 / 60, 'car', { hold: 'creep' });
  assert.equal(s.on, true, 'نبضة زحف قصيرة');
  for (let i = 0; i < 21; i++) s = brakeLightStep(s, -0.1, 1.0, 1 / 60, 'car', { hold: 'creep' });
  assert.equal(s.on, true); assert.equal(s.creepOffFor, 0, 'ترييح يصفّر العدّاد');
  // حد 0.25ث: 14 فريم مولع، 15 يطفي
  s = lit();
  for (let i = 0; i < 14; i++) s = brakeLightStep(s, 0.3, 1.0, 1 / 60, 'car', { hold: 'creep' });
  assert.equal(s.on, true, '14 فريم < 0.25ث');
  s = brakeLightStep(s, 0.3, 1.0, 1 / 60, 'car', { hold: 'creep' });
  assert.equal(s.on, false, '15 فريم = 0.25ث');
  // موتو أسرع: 9 فريمات = 0.15ث
  s = lit();
  for (let i = 0; i < 8; i++) s = brakeLightStep(s, 0.3, 1.0, 1 / 60, 'motorcycle', { hold: 'creep' });
  assert.equal(s.on, true, 'موتو 8 فريمات');
  s = brakeLightStep(s, 0.3, 1.0, 1 / 60, 'motorcycle', { hold: 'creep' });
  assert.equal(s.on, false, 'موتو 9 فريمات');
  // انطلاق >=0.5 فوري، ونبضات متقطعة تطفي بالاضمحلال لا تلصق
  assert.equal(brakeLightStep(lit(), 0.5, 1.0, 1 / 60, 'car', { hold: 'creep' }).on, false, 'انطلاق 0.5');
  s = lit(); let offAt = -1;
  for (let c = 0; c < 6 && offAt < 0; c++) {
    for (let i = 0; i < 9; i++) s = brakeLightStep(s, 0.3, 1.0, 1 / 60, 'car', { hold: 'creep' });
    for (let i = 0; i < 3; i++) s = brakeLightStep(s, 0, 1.0, 1 / 60, 'car', { hold: 'creep' });
    if (!s.on) offAt = c;
  }
  assert.ok(offAt >= 0 && offAt < 6, 'نبضات متقطعة تطفي أخيرًا');
  // العدّاد يُلغى عند hold/free/park وNaN لا يسممه
  s = brakeLightStep(lit(), 0.3, 1.0, 0.1, 'car', { hold: 'creep' });
  assert.ok(s.creepOffFor > 0);
  assert.equal(brakeLightStep(s, 0, 0, 0.1, 'car', { hold: 'hold' }).creepOffFor, 0, 'hold يلغي');
  assert.equal(brakeLightStep(s, 0.3, 3, 0.1, 'car', { hold: 'free' }).creepOffFor, 0, 'free يلغي');
  assert.equal(parkBrakeLight(s).creepOffFor, 0, 'park يلغي');
  assert.equal(brakeLightStep({ ...lit(), creepOffFor: NaN }, 0.3, 1.0, 0.1, 'car', { hold: 'creep' }).on, true, 'NaN عدّاد');
});
check('r263 طرف لطرف: واقف خلف عائق 45ث hold مولع بعد 30ث', () => {
  const edge = graph.edges.find(e => e.vertical && e.dir === 1 && e.lane === 0
    && graph.nodes[e.from].z === -180);
  const v = makeVehicle(edge, { s: 20, speed: 0, cruise: 9 });
  const obsPos = positionOnEdge(graph, edge, 26);
  let s = null, stoppedFrames = 0;
  for (let i = 0; i < 60 * 45; i++) {
    stepTraffic(graph, [v], 1 / 60, () => 0, [{ x: obsPos.x, z: obsPos.z }]);
    s = brakeLightStep(s, v.accel, v.speed, 1 / 60, v.type, { hold: v.brakeHold });
    if (v.speed < 0.3) stoppedFrames++;
  }
  assert.equal(v.brakeHold, 'hold');
  assert.ok(stoppedFrames > 60 * 30, `واقف ${stoppedFrames / 60}ث`);
  assert.equal(s.on, true, 'مولع بعد وقوف فوق 30ث');
});
check('r263 أسطول بمسار الإنتاج: hold مولع ووميض قصير صفر', () => {
  const plan = planTrafficSignals(centers);
  for (const seed of [1, 7, 42]) {
    const rng = mulberry32(seed);
    const vs = spawnVehicles(graph, 16, rng);
    const states = new Map(); let shortOn = 0, holdStopped = 0, holdLit = 0;
    for (let i = 0; i < 60 * 300; i++) {
      stepTraffic(graph, vs, 1 / 60, rng, null, { t: i / 60, byKey: plan.byKey });
      for (const v of vs) {
        const prev = states.get(v) || { s: null, since: i };
        const s = brakeLightStep(prev.s, v.accel, v.speed, 1 / 60, v.type, { hold: v.brakeHold });
        if (prev.s && prev.s.on && !s.on && (i - prev.since) / 60 < 0.3) shortOn++;
        states.set(v, { s, since: prev.s && s.on === prev.s.on ? prev.since : i });
        if (v.brakeHold === 'hold' && v.speed < 0.3) { holdStopped++; if (s.level > 0.9) holdLit++; }
      }
    }
    assert.equal(shortOn, 0, `seed${seed} حلقات قصيرة ${shortOn}`);
    assert.ok(holdStopped > 0 && holdLit / holdStopped > 0.95,
      `seed${seed} hold مولع ${holdLit}/${holdStopped}`);
    console.log(`   seed${seed} hold مولع ${(100 * holdLit / holdStopped).toFixed(1)}% قصير ${shortOn}`);
  }
});
check('r255 أسطول: وميض قصير أقل والواقف مولع دائمًا بعد التنعيم', () => {
  const plan = planTrafficSignals(centers);
  for (const seed of [1, 7, 42]) {
    const rng = mulberry32(seed);
    const vs = spawnVehicles(graph, 16, rng);
    const states = new Map(); let shortOn = 0, stopped = 0, stoppedLit = 0;
    for (let i = 0; i < 60 * 120; i++) {
      stepTraffic(graph, vs, 1 / 60, rng, null, { t: i / 60, byKey: plan.byKey });
      for (const v of vs) {
        const prev = states.get(v) || { s: null, since: i };
        const s = brakeLightStep(prev.s, v.accel, v.speed, 1 / 60, v.type);
        if (prev.s && prev.s.on && !s.on && (i - prev.since) / 60 < 0.3) shortOn++;
        states.set(v, { s, since: prev.s && s.on === prev.s.on ? prev.since : i });
        if (v.speed < 0.3) { stopped++; if (s.level > 0.9) stoppedLit++; }
      }
    }
    assert.ok(shortOn <= 2, `seed${seed} حلقات قصيرة ${shortOn}`);
    assert.ok(stopped === 0 || stoppedLit / stopped > 0.95,
      `seed${seed} واقف مولع ${stoppedLit}/${stopped}`);
    console.log(`   seed${seed} قصير ${shortOn} واقف مولع ${(100 * stoppedLit / Math.max(1, stopped)).toFixed(1)}%`);
  }
});

console.log(`\n${passed}/${passed} اختبار مرور ناجح`);
