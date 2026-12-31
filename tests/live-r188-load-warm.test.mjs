// r186/r187 live: 95% at 6.83s, first frame 30.44s (23.6s freeze in
// one render uploading every geometry/texture), and load % regressed
// 28 -> 22/16/27 (SW update reloading mid-load). Warm upload is now
// sliced behind the loader 92->95%, and SW updates defer past 18%.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
// Sliced GPU warm-up between the 92% phase and start wiring.
const warmAt = idx.indexOf('warmMeshes188');
assert.ok(warmAt > idx.indexOf('٩٢٪'), 'warm slices after 92% phase');
assert.ok(warmAt < idx.indexOf("$('startBtn').onclick"), 'warm slices before start');
assert.match(idx, /scene\.traverseVisible\(o => \{ if \(o\.isMesh/);
assert.match(idx, /renderer\.setViewport\(0, 0, 64, 64\)/);
assert.match(idx, /renderer\.setViewport\(view188\.x, view188\.y, view188\.z, view188\.w\)/);
assert.match(idx, /for \(const \[o, v, f\] of saved188\) \{ o\.visible = v; o\.frustumCulled = f; \}/);
assert.match(idx, /camera\.far = camFar188; camera\.updateProjectionMatrix\(\)/);
assert.match(idx, /'warm slice ' \+ \(i \+ 1\)/);
assert.match(idx, /const pct188 = 92 \+ Math\.round\(\(i \+ 1\) \/ slices188\.length \* 3\)/);
// No new scene objects/materials in the warm block: upload only.
const warmBlock = idx.slice(warmAt, idx.indexOf("$('startBtn').onclick"));
assert.doesNotMatch(warmBlock, /new THREE\.(Mesh|InstancedMesh|MeshStandardMaterial|MeshBasicMaterial)/);
assert.doesNotMatch(warmBlock, /scene\.add/);
// SW update: no mid-load reload past 18%, one early reload per 10min.
assert.match(idx, /ya-sw-reload188/);
assert.match(idx, /if \(pct188 > 18 \|\| Date\.now\(\) - lastReload188 < 600000\)/);
assert.match(idx, /update deferred pct=/);
console.log('live-r188-load-warm: OK');
