import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
assert.match(idx, /build r188 ·/);
assert.match(sw, /const BUILD = 'r188-/);
// Tab identity survives reload of the same tab (build update reload
// made the only tab block itself as "another tab", live r180/r186).
assert.match(idx, /sessionStorage\.getItem\('ya-tab-id187'\)/);
assert.match(idx, /sessionStorage\.setItem\('ya-tab-id187'/);
// Game clock calmer: dt/450 both places, no dt/150 left.
assert.equal((idx.match(/dt \/ 450/g) || []).length, 2);
assert.ok(!idx.includes('dt / 150'));
// Driver speed vibration actually wired from host.
assert.match(idx, /speed01: Math\.min\(1, Math\.abs\(player\.speed\) \/ 22\)/);
console.log('live-r187-tab-time: OK');
