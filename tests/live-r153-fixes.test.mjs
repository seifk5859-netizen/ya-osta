// Regression: live browser play r149-r153 (parent report).
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { SPAWN, findSafeSpot } from '../src/vehicles/drive-assist.mjs';
import { cabinBlockerRows, _PARTS_FOR_TEST } from '../src/vehicles/car_model.mjs';

const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const hud = readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

// Spawn: exact west lane centre, clear of the mid-block bump z=30.
assert.ok(Math.abs(SPAWN.x + 3.4) <= 0.06, 'spawn at lane centre');
assert.ok(Math.abs(SPAWN.z - 30) > 6, 'spawn clear of speed bump');
// Restore hugging the median face (x=-1.2) without overlap relocates.
const median = [{ minX: -1.2, maxX: 1.2, minZ: -60, maxZ: 60 }];
const hug = findSafeSpot(-2.3, 20, Math.PI, median, null, { roadCenters: [0], fallback: SPAWN });
assert.ok(hug.moved && hug.x <= -2.75, `median-hugging restore relocates, got ${hug.x}`);
const lane = findSafeSpot(SPAWN.x, SPAWN.z, SPAWN.heading, median, null, { roadCenters: [0], fallback: SPAWN });
assert.equal(lane.moved, false, 'lane-centre spawn stays');

// Cabin: wide upper dashboard slabs are blockers, gauges are not.
const rows = _PARTS_FOR_TEST.PARTS;
const blockers = new Set(cabinBlockerRows(rows));
const dashSlabs = rows.filter(r => r[2] === 1 && r[3] === 0 && r[4] >= 0.82 && r[4] <= 1.05 && r[5] > -0.9 && r[5] < -0.65 && r[6] > 1.4);
assert.ok(dashSlabs.length >= 2 && dashSlabs.every(r => blockers.has(r)), 'dashboard slabs hidden in cabin');
const dials = rows.filter(r => r[2] === 1 && Math.abs(r[4] - 0.905) < 0.01 && r[5] < -0.5 && r[6] < 0.2);
assert.ok(dials.length && dials.every(r => !blockers.has(r)), 'gauge dials stay visible');

// Cancel: 12s confirm window + spoken first press (slow-device live play).
assert.ok((hud.match(/confirmCancel\.at > 12000/g) || []).length === 2);
assert.ok(hud.includes('دوس «متأكد؟» تاني عشان تلغي الطلب'));

// Speed bumps striped and ending clear of median (1.2) and kerb (7).
assert.ok(idx.includes('bumpSegs(side * 3.55, 1.95)'));
assert.ok(idx.includes('bumpSegs(roadCenters[i], 5.2)'));
assert.ok(!idx.includes('dummy.scale.set(ROAD - 2, 0.12, 0.9)'));

// SW precache covers every src module; install/resize guards present.
import { readdirSync } from 'node:fs';
const walk = d => readdirSync(new URL(d, import.meta.url), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(d + e.name + '/') : e.name.endsWith('.mjs') ? [d + e.name] : []);
for (const m of walk('../src/')) assert.ok(sw.includes(`'./${m.replace('../', '')}'`), `precache ${m}`);
assert.ok(idx.includes('installPromptInFlight'));
assert.ok(idx.includes('!(w > 0) || !(h > 0)'));
console.log('live-r153-fixes: OK');
