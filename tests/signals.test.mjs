// حزمة (as) تمارا: أعمدة الإشارات بره المنحدر القطري (seq961) +
// تدقيق البولاردز على الأسفلت بالمتر (seq963)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planTrafficSignals, signalGapFor, SIGNAL, MAST, countdownSeconds, SEGMENTS, signalPhaseAt } from '../src/roads/signals.mjs';
import { planCornerBollards, planCurbRamps, ZEBRA } from '../src/roads/markings.mjs';

const CENTERS = [-180, -120, -60, 0, 60, 120, 180];
const HALF_ROAD = 7;

// نقطة داخل بصمة وتد منحدر (مستطيل مدوّر بـ ry، نفس اتفاقية الرسم)
const inWedge = (p, w, margin = 0) => {
  const dx = p.x - w.x, dz = p.z - w.z;
  const c = Math.cos(w.ry), s = Math.sin(w.ry);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) <= w.sx / 2 + margin && Math.abs(lz) <= w.sz / 2 + margin;
};

test('signal poles clear the diagonal curb ramps and zebras', () => {
  const { junctions, heads } = planTrafficSignals(CENTERS);
  assert.equal(junctions.length, 9);
  assert.equal(heads.length, 36);
  const diag = planCurbRamps(CENTERS).wedges.filter(w => w.kind === 'curb-ramp-diagonal');
  assert.ok(diag.length > 0);
  for (const h of heads) {
    const p = { x: h.poleX, z: h.poleZ };
    // لا عمود على بصمة منحدر قطري (كان 36/36 عند 8.2/8.2)
    assert.ok(!diag.some(w => inWedge(p, w, 0.16)),
      `pole ${h.junction} ${h.approach} on ramp at ${p.x},${p.z}`);
    // بره الأسفلت في المحورين وبره نطاق الزيبرا
    const dx = Math.abs(p.x - h.cx), dz = Math.abs(p.z - h.cz);
    assert.ok(dx > HALF_ROAD && dz > HALF_ROAD, `pole on asphalt ${p.x},${p.z}`);
    const inZebra = (dx <= 6.3 && dz >= ZEBRA.bandInner && dz <= ZEBRA.bandInner + ZEBRA.bandDepth)
      || (dz <= 6.3 && dx >= ZEBRA.bandInner && dx <= ZEBRA.bandInner + ZEBRA.bandDepth);
    assert.ok(!inZebra, `pole in zebra ${p.x},${p.z}`);
    // إزاحة بعيدة على محور السير، عرضية على الآخر
    const far = h.axis === 'ns' ? dz : dx, cross = h.axis === 'ns' ? dx : dz;
    assert.ok(Math.abs(far - SIGNAL.poleFarOffset) < 1e-9, 'far ' + far);
    assert.ok(Math.abs(cross - SIGNAL.poleOffset) < 1e-9, 'cross ' + cross);
  }
});

test('corner bollards: 336, none on asphalt, >=0.32m edge clearance', () => {
  const bollards = planCornerBollards(CENTERS);
  assert.equal(bollards.length, 336);
  const diag = planCurbRamps(CENTERS).wedges.filter(w => w.kind === 'curb-ramp-diagonal');
  for (const b of bollards) {
    // الأسفلت = شريط رأسي |x-c|<7 أو أفقي |z-c|<7 لأي مركز طريق
    const clearX = Math.min(...CENTERS.map(c => Math.abs(b.x - c))) - HALF_ROAD;
    const clearZ = Math.min(...CENTERS.map(c => Math.abs(b.z - c))) - HALF_ROAD;
    assert.ok(clearX > 0 && clearZ > 0, `bollard on asphalt ${b.x},${b.z}`);
    // نصف قطر العمود 0.13م: حافته تفضل بره الأسفلت بـ 0.32م على الأقل
    assert.ok(Math.min(clearX, clearZ) - 0.13 >= 0.32 - 1e-9,
      `bollard edge clearance ${b.x},${b.z}`);
    assert.ok(!diag.some(w => inWedge(b, w)), `bollard on ramp ${b.x},${b.z}`);
  }
});

test('mast arm: hanging head over approach-lane centre, truck clearance', () => {
  assert.ok(Math.abs(MAST.armReach - (SIGNAL.poleOffset - 3.4)) < 1e-9);
  assert.ok(MAST.hangClearance >= 4.3, 'clearance ' + MAST.hangClearance);
  assert.ok(SIGNAL.poleHeight > MAST.armY, 'pole must top the arm');
  const { heads } = planTrafficSignals(CENTERS);
  for (const h of heads) {
    // local -x in world = (-cos heading, sin heading); hanging head there
    const hx = h.poleX - Math.cos(h.headingY) * MAST.armReach;
    const hz = h.poleZ + Math.sin(h.headingY) * MAST.armReach;
    const lat = h.axis === 'ns' ? Math.abs(hx - h.cx) : Math.abs(hz - h.cz);
    assert.ok(Math.abs(lat - 3.4) < 1e-9, `hanging head lateral ${lat} ${h.junction} ${h.approach}`);
  }
});

test('interior mode: signals at all 25 interior junctions, traffic obeys side streets too', () => {
  const { junctions, heads, byKey } = planTrafficSignals(CENTERS, { mode: 'interior' });
  assert.equal(junctions.length, 25);
  assert.equal(heads.length, 100);
  const diag = planCurbRamps(CENTERS).wedges.filter(w => w.kind === 'curb-ramp-diagonal');
  for (const h of heads) {
    assert.ok(!diag.some(w => inWedge({ x: h.poleX, z: h.poleZ }, w, 0.16)),
      `pole ${h.junction} ${h.approach} on ramp`);
  }
  // عربية على شارع جانبي (تقاطع 60,60) تقف على الأحمر وتمشي على الأخضر
  const graph = { nodes: [{ x: 60, z: 60 }] };
  const v = { edge: { to: 0, vertical: true, length: 60 }, s: 40, speed: 5, length: 4.6, turn: null };
  const off = byKey.get('60,60').offset;
  assert.ok(Number.isFinite(signalGapFor(graph, v, 25 - off, byKey)), 'red on side street must stop');
  assert.equal(signalGapFor(graph, v, 5 - off, byKey), Infinity, 'green must pass');
});

// حزمة (av) تمارا: عدّاد ثواني جنب كل رأس إشارة بنفس ساعة الطور
test('countdown counts current state and never disagrees with phase', () => {
  // NS green at t=0 -> 16 left; amber at 16 -> 3; red at 19 -> 23 to green
  assert.equal(countdownSeconds(0, 'ns'), 16);
  assert.equal(countdownSeconds(15.2, 'ns'), 1);
  assert.equal(countdownSeconds(16, 'ns'), 3);
  assert.equal(countdownSeconds(19, 'ns'), 23);
  assert.equal(countdownSeconds(41.5, 'ns'), 1);
  // EW green starts at 21
  assert.equal(countdownSeconds(0, 'ew'), 21);
  assert.equal(countdownSeconds(21, 'ew'), 16);
  assert.equal(countdownSeconds(40, 'ew'), 23);
  for (let t = 0; t < 200; t += 0.37) for (const axis of ['ns', 'ew']) {
    const v = countdownSeconds(t, axis, 7);
    assert.ok(v >= 1 && v <= 23, `countdown ${v} at ${t} ${axis}`);
    assert.ok(['green','amber','red'].includes(signalPhaseAt(t, 7)[axis]));
  }
  // كل رقم له نمط قطاعات مختلف وعدد قطاعات منطقي
  assert.equal(new Set(SEGMENTS.map(r => r.join(''))).size, 10);
  assert.equal(SEGMENTS[8].reduce((a,b)=>a+b,0), 7);
  assert.equal(SEGMENTS[1].reduce((a,b)=>a+b,0), 2);
});

// حزمة (aw): إشارة مشاة + عدّاد أصغر جنب الرأس المعلقة (seq1011)
import { pedestrianState, pedestrianFlashOn, pedestrianMayStartCrossing, COUNTDOWN, PED } from '../src/roads/signals.mjs';
test('pedestrian signal: green only while cross axis green with clearance left', () => {
  // box serves crossing its own approach: NS approach held red while EW green
  assert.equal(pedestrianState(0, 'ns'), 'red');        // NS traffic green
  assert.equal(pedestrianState(21, 'ns'), 'green');     // EW green starts
  assert.equal(pedestrianState(32.5, 'ns'), 'green');   // EW 5 left
  assert.equal(pedestrianState(33.5, 'ns'), 'flash');   // EW 4 left: flashing clearance (ax)
  assert.equal(pedestrianState(37, 'ns'), 'red');       // EW amber
  assert.equal(pedestrianState(0, 'ew'), 'green');      // NS green, EW held
  assert.equal(pedestrianState(21, 'ew'), 'red');
  for (let t = 0; t < 200; t += 0.31) for (const axis of ['ns', 'ew']) {
    if (pedestrianState(t, axis, 7) === 'green') {
      const cross = axis === 'ns' ? 'ew' : 'ns';
      assert.equal(signalPhaseAt(t, 7)[cross], 'green');
      assert.equal(signalPhaseAt(t, 7)[axis], 'red');
      assert.ok(countdownSeconds(t, cross, 7) > PED.clearSeconds);
    }
  }
  // العدّاد أصغر من رأس الإشارة وجنب المعلقة فوق الحارة
  assert.ok(COUNTDOWN.panelW > SIGNAL.headW && COUNTDOWN.panelW < 0.5);
  assert.ok(COUNTDOWN.panelH < SIGNAL.headH / 2);
  assert.ok(Math.abs(COUNTDOWN.panelX - (-MAST.armReach + 0.47)) < 1e-9);
  assert.ok(PED.centreY + PED.boxH / 2 < SIGNAL.headCentreY - SIGNAL.headH / 2);
});

// حزمة (ax): وميض الإخلاء + الرمزان داخل الصندوق (seq1024)
test('pedestrian flashing clearance and figure containment', () => {
  assert.equal(pedestrianFlashOn(0), true);
  assert.equal(pedestrianFlashOn(0.6), false);   // 1 Hz blink, off half
  assert.equal(pedestrianFlashOn(1.1), true);
  // figure half-extent 0.123 m around figCy stays inside box half-height
  assert.ok(PED.figCy + 0.123 < PED.boxH / 2);
  assert.ok(PED.unlitRed < 0x200a0a && PED.unlitGreen < 0x0a200a);
});

// حزمة (ay) تمارا: المشاة تطيع إشارة المشاة — بدء العبور على الأخضر بس
test('pedestrian may start crossing only on solid green, both axes', () => {
  // axis = approach being crossed: 'ns' green while EW traffic green
  assert.equal(pedestrianMayStartCrossing(20.999, 'ns'), false); // all-red
  assert.equal(pedestrianMayStartCrossing(21, 'ns'), true);      // EW green starts
  assert.equal(pedestrianMayStartCrossing(32.999, 'ns'), true);  // >4s clearance left
  assert.equal(pedestrianMayStartCrossing(33, 'ns'), false);     // flash: do not start
  assert.equal(pedestrianMayStartCrossing(36.999, 'ns'), false); // still flash
  assert.equal(pedestrianMayStartCrossing(37, 'ns'), false);     // EW amber -> red
  assert.equal(pedestrianMayStartCrossing(0, 'ns'), false);      // NS traffic green
  // 'ew' green while NS traffic green, flash in its last 4s
  assert.equal(pedestrianMayStartCrossing(0, 'ew'), true);
  assert.equal(pedestrianMayStartCrossing(11.999, 'ew'), true);
  assert.equal(pedestrianMayStartCrossing(12, 'ew'), false);     // flash
  assert.equal(pedestrianMayStartCrossing(15.999, 'ew'), false);
  assert.equal(pedestrianMayStartCrossing(16, 'ew'), false);     // NS amber -> red
  assert.equal(pedestrianMayStartCrossing(41.999, 'ew'), false); // all-red
  assert.equal(pedestrianMayStartCrossing(42, 'ew'), true);      // cycle wraps
  assert.equal(pedestrianMayStartCrossing(-1, 'ew'), false);     // negative t wraps to all-red
  assert.equal(pedestrianMayStartCrossing(-21, 'ns'), true);     // wraps to EW green start
});

test('pedestrian start permission follows junction offset and never conflicts', () => {
  // offset 7 shifts the whole cycle 7s earlier (same convention as heads/traffic)
  assert.equal(pedestrianMayStartCrossing(14, 'ns', 7), true);   // 14+7=21 EW green
  assert.equal(pedestrianMayStartCrossing(25.999, 'ns', 7), true);
  assert.equal(pedestrianMayStartCrossing(26, 'ns', 7), false);  // 26+7=33 flash
  assert.equal(pedestrianMayStartCrossing(35, 'ew', 7), true);   // 35+7=42=0 NS green
  assert.equal(pedestrianMayStartCrossing(5, 'ew', 7), false);   // 5+7=12 flash
  for (let t = 0; t < 200; t += 0.31) for (const offset of [0, 7]) {
    // never both axes at once, and permission == solid green exactly
    assert.ok(!(pedestrianMayStartCrossing(t, 'ns', offset)
      && pedestrianMayStartCrossing(t, 'ew', offset)), `both axes may start at ${t}+${offset}`);
    for (const axis of ['ns', 'ew']) {
      assert.equal(pedestrianMayStartCrossing(t, axis, offset),
        pedestrianState(t, axis, offset) === 'green', `disagrees with lamp at ${t} ${axis} +${offset}`);
      if (pedestrianMayStartCrossing(t, axis, offset)) {
        const cross = axis === 'ns' ? 'ew' : 'ns';
        assert.equal(signalPhaseAt(t, offset)[axis], 'red');
        assert.equal(signalPhaseAt(t, offset)[cross], 'green');
        assert.ok(countdownSeconds(t, cross, offset) > PED.clearSeconds);
      }
    }
  }
});

test('pedestrian start permission fails closed on corrupt clock or axis', () => {
  // pedestrianState(NaN,'ew') is 'green' via finite(t,0); obedience must not inherit that
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, '5']) {
    assert.equal(pedestrianMayStartCrossing(bad, 'ns'), false, `t=${bad} ns`);
    assert.equal(pedestrianMayStartCrossing(bad, 'ew'), false, `t=${bad} ew`);
  }
  for (const badOffset of [NaN, Infinity, -Infinity]) {
    assert.equal(pedestrianMayStartCrossing(21, 'ns', badOffset), false, `offset=${badOffset}`);
    assert.equal(pedestrianMayStartCrossing(0, 'ew', badOffset), false, `offset=${badOffset}`);
  }
  // unknown axis must not silently behave as 'ew'
  assert.equal(pedestrianMayStartCrossing(0, 'NS'), false);
  assert.equal(pedestrianMayStartCrossing(0, undefined), false);
  assert.equal(pedestrianMayStartCrossing(21, 'diagonal'), false);
});
