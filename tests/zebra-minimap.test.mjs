// حزمة (q) تمارا: مقاس زيبرا واقعي + مينيماب شوارع/معالم (seq492 بند 8)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ZEBRA, zebraSpan, planCrosswalkMarkings, planMinimapStatic, planMainStreetMarkings, planCornerBollards } from '../src/roads/markings.mjs';
import { planCity } from '../src/city/city.mjs';

const CENTERS = [-180, -120, -60, 0, 60, 120, 180];

test('zebra stripes are real-world scale, not slabs', () => {
  assert.ok(ZEBRA.stripeWidth <= 0.6, 'stripe width ' + ZEBRA.stripeWidth);
  assert.ok(ZEBRA.count >= 9, 'count ' + ZEBRA.count);
  assert.ok(ZEBRA.bandDepth >= 3.0, 'band depth ' + ZEBRA.bandDepth);
  assert.ok(zebraSpan() <= 12.8 && zebraSpan() >= 11, 'span ' + zebraSpan());
  // فجوة خط التوقف بعد الزيبرا ~1.22م على الأقل (MUTCD)
  const gap = ZEBRA.stopOffset - ZEBRA.stopWidth / 2 - (ZEBRA.bandInner + ZEBRA.bandDepth);
  assert.ok(gap >= 1.2, 'stop gap ' + gap);
});

test('crosswalk markings: 168 crossings, walker lane inside band, none beyond road end', () => {
  const m = planCrosswalkMarkings(CENTERS);
  const zebra = m.filter(q => q.kind === 'zebra'), stop = m.filter(q => q.kind === 'stop');
  assert.equal(zebra.length, 168 * ZEBRA.count); // 21 عبورًا خارجيًا محذوفًا (حزمة r)
  assert.equal(stop.length, 168);
  // ممر المشاة عند 7.6م من مركز الطريق العمودي يفضل داخل نطاق الزيبرا
  assert.ok(ZEBRA.bandInner < 7.6 && 7.6 < ZEBRA.bandInner + ZEBRA.bandDepth);
  // لا خط زيبرا بره نهاية الأسفلت ±187 في أي جهة (كورنيش/أرض فاضية)
  assert.ok(!zebra.some(q => Math.abs(q.x) + q.sx / 2 > 187.001 || Math.abs(q.z) + q.sz / 2 > 187.001),
    'no zebra beyond road end');
  assert.ok(zebra.every(q => Math.abs(q.sx) <= ZEBRA.bandDepth && Math.abs(q.sz) <= ZEBRA.bandDepth));
});

test('minimap static layer draws streets, buildings and landmarks', () => {
  const plan = planCity(20261230);
  const ops = planMinimapStatic(plan, CENTERS, [{ minX: -1.2, maxX: 1.2, z0: 6, z1: 54 }]);
  const by = k => ops.filter(o => o.kind === k).length;
  assert.equal(by('road'), 14);
  assert.equal(by('slab'), 36);
  assert.equal(by('building'), plan.buildings.length);
  assert.ok(by('building') > 100);
  assert.ok(by('shop') > 40, 'shop frontages ' + by('shop'));
  for (const k of ['sea', 'corniche', 'garden', 'square', 'fountain', 'monument', 'gas-plot', 'bridge', 'pier', 'median'])
    assert.ok(by(k) >= 1, 'missing landmark ' + k);
  // كل العمليات داخل الكانفس 264
  for (const o of ops) {
    assert.ok(o.x >= -1 && o.y >= -1 && o.x <= 265 && o.y <= 265, o.kind + ' off-canvas');
  }
  // حتمية: نفس المدخلات = نفس العمليات (لا rnd)
  assert.deepEqual(planMinimapStatic(plan, CENTERS, []), planMinimapStatic(plan, CENTERS, []));
});

test('index.html wires markings module (no dead extraction)', () => {
  const src = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(src.includes("from './src/roads/markings.mjs'"));
  assert.ok(src.includes('planMainStreetMarkings(roadCenters'));
  assert.ok(src.includes('planMinimapStatic(city.plan'));
});

test('citywide markings: worn paint, arrows, yellow curb, curb ramps on every street', () => {
  const p = planMainStreetMarkings(CENTERS, 14, 60, []);
  const by = k => p.paint.filter(q => q.kind === k).length;
  assert.equal(by('zebra'), 1848); assert.equal(by('stop'), 168);
  assert.equal(by('arrow-shaft'), 168); assert.equal(by('arrow-head'), 336);
  assert.equal(by('curb-yellow'), 659); // r202: 216 curb + 275 junction-box hatch + 168 bump warnings, same paint bucket
  // حزمة ar: منحدر قطري واحد لكل ركن داخلي بدل وتدين متقاطعين
  assert.equal(by('ramp-tactile'), 576); assert.equal(p.wedges.length, 192);
  assert.equal(p.wedges.filter(w => w.kind === 'curb-ramp-diagonal').length, 144);
  assert.equal(p.bollards.length, 336);
  assert.equal(planCornerBollards(CENTERS).length, 336);
  assert.ok(by('dash-eaten') > 20, 'eaten dashes ' + by('dash-eaten'));
  assert.ok(new Set(p.paint.map(q => q.shade.toFixed(3))).size > 50, 'worn shades vary');
  assert.ok(p.paint.every(q => q.shade > 0.4 && q.shade <= 1));
});

// حزمة ar: لا منحدر يلمس منحدرًا تاني (كان 144 زوجًا متقاطعًا عند
// الأركان)، والبولاردز بره بصمات المنحدرات وبره نطاق الزيبرا.
test('corner ramps never intersect; bollards clear ramps and zebra band', () => {
  const p = planMainStreetMarkings(CENTERS, 14, 60, []);
  const corners = w => {
    const c = Math.cos(w.ry), s = Math.sin(w.ry), pts = [];
    for (const [lx, lz] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]) {
      const X = lx * w.sx, Z = lz * w.sz;
      pts.push([w.x + X * c + Z * s, w.z - X * s + Z * c]);
    }
    return pts;
  };
  const overlap = (a, b) => {
    const A = corners(a), B = corners(b), axes = [];
    for (const P of [A, B]) for (let i = 0; i < 2; i++) {
      const dx = P[i+1][0] - P[i][0], dz = P[i+1][1] - P[i][1], L = Math.hypot(dx, dz);
      axes.push([-dz / L, dx / L]);
    }
    return axes.every(([ax, az]) => {
      const pa = A.map(q => q[0] * ax + q[1] * az), pb = B.map(q => q[0] * ax + q[1] * az);
      return Math.max(...pa) > Math.min(...pb) + 1e-9 && Math.max(...pb) > Math.min(...pa) + 1e-9;
    });
  };
  let pairs = 0;
  for (let i = 0; i < p.wedges.length; i++) for (let j = i + 1; j < p.wedges.length; j++)
    if (Math.abs(p.wedges[i].x - p.wedges[j].x) < 6 && Math.abs(p.wedges[i].z - p.wedges[j].z) < 6
      && overlap(p.wedges[i], p.wedges[j])) pairs++;
  assert.equal(pairs, 0, 'intersecting corner ramps');
  const inWedge = (b, w) => {
    const dx = b.x - w.x, dz = b.z - w.z, c = Math.cos(-w.ry), s = Math.sin(-w.ry);
    return Math.abs(dx * c + dz * s) < w.sx / 2 && Math.abs(-dx * s + dz * c) < w.sz / 2;
  };
  assert.ok(!p.bollards.some(b => p.wedges.some(w => inWedge(b, w))), 'bollard on a ramp');
  // كل بولارد على رصيف (بره الأسفلتين) وورا نطاق الزيبرا 7.3..10.7
  for (const b of p.bollards) {
    const dx = Math.min(...CENTERS.map(c => Math.abs(b.x - c)));
    const dz = Math.min(...CENTERS.map(c => Math.abs(b.z - c)));
    assert.ok(dx > 7 && dz > 7, 'bollard on roadway ' + JSON.stringify(b));
    assert.ok(Math.max(dx, dz) > ZEBRA.bandInner + ZEBRA.bandDepth, 'bollard in zebra band');
  }
});
