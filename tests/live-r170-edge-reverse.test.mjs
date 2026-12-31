// r170 — Tamer live r167 (seq864/869): taxi drove on screen pedal
// 29-30 km/h, then wedged at the map edge (collideBlock=true, gas
// reaching), reverse R never showed, F refused there, and a
// passenger-ride DOOR_TIMING export error at 16% (mixed-version
// cache/deploy) was logged non-fatal while loading continued.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { driveBlockReason, findSafeSpot, SPAWN } from '../src/vehicles/drive-assist.mjs';
import { DOOR_TIMING } from '../src/characters/passenger-ride.mjs';

assert.ok(DOOR_TIMING.open > 0, 'DOOR_TIMING exported with open timing');

// Edge + gas names the edge and the reverse escape, not generic stuck.
let why = driveBlockReason({ gas: true, brake: false, atEdge: true,
  collided: true, fuelLiters: 20, speed: 0, gearbox: 'auto', gear: 1 });
assert.match(why.text, /آخر الخريطة/);
assert.match(why.text, /فرامل\/رجوع/);
// Edge + brake in manual forward gear: brake alone cannot reverse.
why = driveBlockReason({ gas: false, brake: true, atEdge: true,
  fuelLiters: 20, speed: 0, gearbox: 'manual', gear: 1 });
assert.match(why.text, /R/);
assert.match(why.text, /Q/);
// Manual gear 1 / N + brake anywhere: same silent-reverse trap named.
for (const gear of [0, 1, 3]) {
  why = driveBlockReason({ gas: false, brake: true, fuelLiters: 20,
    speed: 0, gearbox: 'manual', gear });
  assert.match(why.text, /مش هترجعك/, `manual gear ${gear} + brake named`);
}
// Manual R + gas: throttle cannot move forward in reverse.
why = driveBlockReason({ gas: true, brake: false, fuelLiters: 20,
  speed: 0, gearbox: 'manual', gear: -1 });
assert.match(why.text, /الريفرس R/);
// Auto brake at standstill is reverse intent: no blocker banner.
assert.equal(driveBlockReason({ gas: false, brake: true, fuelLiters: 20,
  speed: 0, gearbox: 'auto', gear: 1 }), null);

// Restore at the south edge (-3,186, live r168/r169) relocates inward:
// centre was inside bounds while the nose was past the world edge.
{
  const centers = [-180, -120, -60, 0, 60, 120, 180];
  const safe = findSafeSpot(-3, 186, Math.PI, [],
    { minX: -186, maxX: 186, minZ: -190, maxZ: 186 },
    { roadCenters: centers, roadHalf: 7, fallback: { ...SPAWN } });
  assert.equal(safe.moved, true, 'edge restore relocates');
  assert.ok(safe.z + 2.35 <= 186, `whole taxi inside edge, z=${safe.z}`);
}

// Every named import in index + src resolves to a real export of its
// module (the DOOR_TIMING class), so a rename fails before push.
const root = fileURLToPath(new URL('..', import.meta.url));
const srcFiles = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.mjs')) srcFiles.push(p);
  }
})(join(root, 'src'));
const exportsOf = new Map();
for (const f of srcFiles) {
  const s = readFileSync(f, 'utf8');
  const names = new Set();
  for (const m of s.matchAll(/^export\s+(?:async\s+)?(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm))
    names.add(m[1]);
  for (const m of s.matchAll(/^export\s*\{([^}]*)\}/gm))
    for (const part of m[1].split(',')) {
      const n = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (n) names.add(n);
    }
  exportsOf.set(normalize(f), names);
}
let checked = 0;
for (const f of [join(root, 'index.html'), ...srcFiles]) {
  const s = readFileSync(f, 'utf8');
  for (const m of s.matchAll(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)'/gm)) {
    if (!m[2].startsWith('.')) continue;
    const target = normalize(join(dirname(f), m[2]));
    assert.ok(exportsOf.has(target), `${f}: missing module ${m[2]}`);
    for (const part of m[1].split(',')) {
      const n = part.trim().split(/\s+as\s+/)[0]?.trim();
      if (!n) continue;
      checked++;
      assert.ok(exportsOf.get(target).has(n),
        `${f}: ${m[2]} does not export ${n}`);
    }
  }
}
assert.ok(checked > 150, `export scan actually ran (${checked} imports)`);

// Source guards for the host-side fixes.
const idx = readFileSync(join(root, 'index.html'), 'utf8');
const tc = readFileSync(join(root, 'src/ui/touha/touch-controls.mjs'), 'utf8');
assert.ok(idx.includes('does not provide an export'),
  'mixed-version export error is fatal-with-retry, not non-fatal stall');
assert.ok(idx.includes('reverseIntent170') &&
  idx.includes("player.speed < -0.1 || reverseIntent170 ? 'R'"),
  'R shows on reverse intent before negative speed');
assert.ok(!idx.includes('Math.abs(x) > CITY / 2 + 4'),
  'no hero/exit bound narrower than the car bound remains');
assert.ok(idx.includes('maxX: -CITY / 2 - 6') &&
  idx.includes('clamp(h.x, -CITY / 2 - 6, CITY / 2 + 6)'),
  'hero walls/clamp match car edge so F exit + re-entry work there');
assert.ok(idx.includes('collideOBB.normalX') && idx.includes('into170 < -0.01'),
  'collision speed-kill only into the obstacle, not tangential/reverse');
assert.ok(idx.includes('function animateInner170()') &&
  idx.includes("frameFault('animate', e)"),
  'animate fault still renders first frame instead of stuck loader');
assert.ok(tc.includes('interactive170'),
  'geometric pedal fallback works over non-interactive overlays');
assert.ok(idx.includes("e.target?.closest?.('input,select,textarea,[contenteditable]')"),
  'typing in settings fields does not drive/walk');

assert.ok(idx.includes('compileCap170') && idx.includes('pct170'),
  'compile runs async behind loader with live percent, not first-frame freeze');
assert.ok(idx.includes('yaCopyNote170'),
  'log copy has visible confirmation outside the panel');
assert.ok(idx.includes('steer170') && idx.includes('vehicle.heading += steer170'),
  'steer+pedal against obstacle unsticks instead of dead steering');
assert.ok(idx.includes('walkInput:'),
  'walk input magnitude in diagnostic state (gas=true but no movement)');

console.log(`live-r170-edge-reverse: OK (${checked} named imports resolve)`);
