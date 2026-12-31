// r168 — Seif's real phone log on r166-stamped code (incl. Tamer diag
// commits): loading stuck 95% first frame, animate threw
// "prepGoalHoldUntil162 is not defined" x862, draw/triangles 0.
// Root cause: the diag commit appended lastDriveDiag1149 with a line
// comment that swallowed the following declarations
// (prepGoalHoldUntil162, turnSignal163...) on the same line.
// Also quality=high coarse=true savedQuality=high traffic16 walkers26
// on his phone: saved high was honoured at boot.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
assert.match(idx, /build r186 ·/);
assert.match(sw, /const BUILD = 'r186-/);

// Declarations must exist as code (not inside a // comment) and before
// animate() first runs, so no TDZ/ReferenceError on first frame.
function codeLineDecl(name) {
  const lines = idx.split('\n');
  const hits = [];
  lines.forEach((line, i) => {
    const code = line.split('//')[0];
    if (new RegExp(`\\blet\\s+[^;]*\\b${name}\\b`).test(code) ||
        new RegExp(`\\blet\\s+${name}\\b`).test(code)) hits.push(i);
  });
  return hits;
}
const animateAt = idx.split('\n').findIndex((l) => /^function animate\(/.test(l) || /animate = /.test(l));
for (const name of ['prepGoalHoldUntil162', 'turnSignal163', 'turnSignalUntil163', 'turnSignalSteered163', 'lastTrafficBlock1149', 'lastDriveDiag1149']) {
  const hits = codeLineDecl(name);
  assert.ok(hits.length >= 1, `${name} has no code declaration (comment-swallowed?)`);
  if (animateAt > 0) assert.ok(hits[0] < animateAt + 4000, `${name} declared suspiciously late`);
}
// No declaration may hide after a line comment on a code line in index.
for (const [i, line] of idx.split('\n').entries()) {
  const m = /;\s*\/\/.*\blet\s+[A-Za-z_$][\w$]*\s*=/.exec(line);
  assert.ok(!m, `index.html:${i + 1} declaration swallowed by comment: ${line.trim().slice(0, 160)}`);
}

// Mobile (coarse pointer) boots Low regardless of saved quality, with
// the override reason logged; desktop keeps saved/medium.
assert.match(idx, /const initialQuality = coarsePointer \? 'low' : \(savedQuality \|\| 'medium'\);/);
assert.match(idx, /qualityReason=coarse-boot-low-saved-/);
assert.match(idx, /planHostTraffic\(trafficGraph, initialQuality === 'low' \? 10 : 16/);
console.log('live-r168-phone-boot: OK');
