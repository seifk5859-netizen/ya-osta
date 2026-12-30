/* اختبار البطل الظاهر (توحة seq275): وضعيات نقية بلا THREE */
import assert from 'node:assert/strict';
import { HERO, driveAngles, gaitAngles, gaitPhase } from '../src/ui/touha/hero.mjs';
import { buildPersonGeometry, BONES } from '../src/characters/person.mjs';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* جسم واحد بمقاسات بشرية وملابس البطل موجودة في الشبكة */
const g = buildPersonGeometry({ ...HERO });
ok(g.triangles > 800 && g.triangles < 6500, `hero triangles ${g.triangles}`);
let maxY = 0, minY = 1e9;
for (let i = 1; i < g.positions.length; i += 3) {
  maxY = Math.max(maxY, g.positions[i]); minY = Math.min(minY, g.positions[i]);
}
ok(maxY > 1.70 && maxY < 1.74, `hero height ${maxY}`);
ok(minY >= -0.001 && minY < 0.01, `feet on ground ${minY}`);
const hasColor = hex => {
  const c = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  for (let i = 0; i < g.colors.length; i += 3)
    if (Math.abs(g.colors[i] - c[0]) < .01 && Math.abs(g.colors[i + 1] - c[1]) < .01 &&
        Math.abs(g.colors[i + 2] - c[2]) < .01) return true;
  return false;
};
ok(hasColor(HERO.shirt) && hasColor(HERO.pants) && hasColor(HERO.skin), 'hero clothes+skin colors');
ok(BONES.length === 17, 'one skeleton');

/* المقعد والطارة والفتيس في متناول الدراع (عضد .29 + ساعد .26) */
const shoulder = { x: HERO.seat.x + 0.20, y: 1.42 + HERO.seat.y, z: HERO.seat.z }; // كتف داخلي ناحية الفتيس
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
ok(dist(shoulder, HERO.gearKnob) < 0.55, `gear knob reach ${dist(shoulder, HERO.gearKnob)}`);
ok(HERO.seat.y + HERO.height < 1.45, 'head under car roof 1.45');
ok(Math.abs(HERO.wheel.x - HERO.seat.x) < 0.01, 'wheel centered on driver');

/* سواقة: رجلين قعدة، إيدين قدام، طارة بتلف، فتيس بينزّل الإيد */
for (const steer of [-1, -0.5, 0, 0.5, 1]) {
  const a = driveAngles(steer, 0);
  ok(a.thighX < -1.2 && a.shinX > 1.1, 'seated legs');
  ok(a.upperArmLX < -0.5 && a.upperArmRX < -0.5, 'hands forward to wheel');
  ok(Math.abs(a.wheel - steer * 2.2) < 1e-9, 'wheel angle follows steer');
}
const onWheel = driveAngles(0, 0), onGear = driveAngles(0, 1);
ok(onGear.upperArmLX > onWheel.upperArmLX, 'gear hand lowers from wheel');
ok(onGear.upperArmLZ > onWheel.upperArmLZ, 'gear hand moves to center console');
ok(driveAngles(9, 9).wheel === 2.2, 'steer clamped');
ok(Number.isFinite(driveAngles(NaN, NaN).upperArmLX), 'NaN safe');

/* مشي/جري: دراعات عكس رجلين، ركبة اتجاه واحد، جري أوسع */
for (let p = 0; p < Math.PI * 2; p += 0.15) {
  const w = gaitAngles(p, 0), r = gaitAngles(p, 1);
  ok(Math.sign(w.upperArmLX) === -Math.sign(w.thighLX) || w.thighLX === 0, 'arm opposite leg');
  ok(w.shinLX >= 0 && w.shinRX >= 0 && r.shinLX >= 0, 'knee one way');
  ok(Math.abs(r.thighLX) >= Math.abs(w.thighLX), 'run stride wider');
  ok(w.hipsY > 0.90 && w.hipsY < 0.97, 'walk hip height');
  ok(r.chestX > w.chestX, 'run leans more');
}
ok(gaitPhase(0.72, 0) === Math.PI, 'walk stride phase');
ok(gaitPhase(1.15, 1) === Math.PI, 'run stride phase');
ok(Number.isFinite(gaitAngles(NaN, NaN).thighLX), 'gait NaN safe');

console.log(`hero PASS ${n}/${n} triangles=${g.triangles} height=${maxY.toFixed(3)}`);
