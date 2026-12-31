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
assert.match(html, /try \{ for \(let s175 = 0; s175 < simPlan175\.steps; s175\+\+\) step\(simPlan175\.stepDt\); \} catch \(e\) \{ frameFault\('step', e\); \}/);
assert.match(html, /frameFault\('slice', e\)/);
assert.match(html, /frameFault\('render', e, true\)/);
// Build stamps match.
const build = html.match(/build (r\d+) ·/)?.[1];
assert.ok(build, 'build stamp present');
assert.match(sw, new RegExp(build + '-2026-12-31'));
console.log('loader-freeze PASS');
// r100 regression: Seif r96 log h0 every foot frame + repeated-error flood + mobile perf.
assert.match(html, /const h0 = heroMode === 'foot' \? heroPos\(\) : null/);
assert.doesNotMatch(html, /if \(heroMode === 'foot'\) \{ const h0 = heroPos\(\)/);
assert.match(html, /repeatByKey/);
assert.match(html, /old\.count\+\+/);
assert.match(html, /frameFaultCounts/);
assert.match(html, /initialQuality = coarsePointer \? 'low' : \(savedQuality \|\| 'medium'\)/); // r168 لوج موبايل سيف: coarse يبدأ Low مهما كانت المحفوظة
assert.match(html, /if \(!\['low', 'medium', 'high'\]\.includes\(savedQuality\)\) savedQuality = null/);
assert.match(html, /planHostTraffic\(trafficGraph, initialQuality === 'low' \? 10 : 16/);
assert.match(html, /t\.mesh\.visible = dx\*dx \+ dz\*dz < carR\*carR/);
assert.match(html, /طاقتك صفر/);
assert.match(html, /ضرر \$\{Math\.round\(player\.damage\)\}% من حفظك/);
// Night r122: diag panel hidden by default (inline flex overrode hidden),
// driver grip, distinct door sounds, low interior by camera.
assert.match(html, /id="yaDiag"[^>]*hidden[^>]*display:none/);
assert.match(html, /doorOpen/); assert.match(html, /doorClose/);
assert.match(html, /interiorMeshes/);
const hero = readFileSync(new URL('../src/ui/touha/hero.mjs', import.meta.url), 'utf8');
assert.match(hero, /curlHand\(b, 'R', wheelGrip/);
const touch = readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
assert.match(touch, /td-idle\{opacity:1\}/); // hudFit126 mobile buttons opaque, not .88
assert.match(touch, /pointer:fine\)\{#touha-drive\{opacity:\.22/); // hudFit126 desktop faint clickable, not opacity:0
