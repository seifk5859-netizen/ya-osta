// r94 regression: Seif phone build r89 loader failed at 18% then recovered,
// and touch buttons stayed frozen/transparent after opening.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
// No false fail from non-fatal error/rejection at resource cap.
assert.match(html, /noteNonFatal\('error'/);
assert.match(html, /noteNonFatal\('rejection'/);
assert.doesNotMatch(html, /addEventListener\('unhandledrejection', function \(\) \{\s*if \(!ready && !started\) fail/);
// Honest asymptotic resource progress, never pinned at 18.
assert.match(html, /Math\.min\(17, 2 \+ 15 \* \(1 - Math\.exp\(-resources \/ 16\)\)\)/);
// Loader removes only after verified start.
assert.match(html, /document\.body\.dataset\.gameStarted !== '1'/);
assert.match(html, /document\.body\.dataset\.gameStarted = '1'/);
// Touch enabled immediately on start, restored trip cannot freeze start.
assert.match(html, /slice\?\.setPaused\?\.\(false\)/);
assert.match(html, /try \{ restored = applyRestoredTrip\(\); \} catch/);
// Frame faults visible, step/slice/render guarded.
assert.match(html, /function frameFault/);
assert.match(html, /try \{ step\(dt\); \} catch \(e\) \{ frameFault\('step', e\); \}/);
assert.match(html, /frameFault\('slice', e\)/);
assert.match(html, /frameFault\('render', e, true\)/);
// Build stamps match.
assert.match(html, /build r94/);
assert.match(sw, /r94-2026-12-31/);
console.log('loader-freeze PASS');
