// r214 move/touch/tab slice over r213 (seq1061: gas 13.5/19.8 s, speed 0,
// touha-look target, touchGas false, repeated tab dialog blocking boarding
// in a single perceived tab, FPS 3 avg4 min1).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planSimSteps } from '../src/vehicles/drive-assist.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const touch = readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');

// Geometric press reaches EDGE (interact=boarding) under a passive layer.
assert.match(touch, /HOLD\.includes\(kind\) \|\| EDGE\.includes\(kind\)/);
// Host synth guard: passive targets beyond touha-look, no double-press
// when touch geometric already handled it, direct re-enable when dead.
assert.match(html, /slice\?\.touch\?\.enabled === true && !driveEl\?\.inert\) return/);
assert.match(html, /slice\.touch\.setEnabled\?\.\(true\)/);
assert.match(html, /#yaStaleTab'\)\) return/);
// Tab dialog: toast once per stale episode; explicit interaction reclaims
// only when the owner heartbeat is silent >6 s (live owner beats every 2 s).
assert.match(html, /if \(!staleToastShown\) \{ staleToastShown = true/);
assert.match(html, /age214 <= 6000\) return; \/\/ مالك حي نابض/);
assert.match(html, /reclaimStaleTab214/);
// Low-FPS forward motion: host cap 0.5 s, chunks still <=1/30 s.
assert.match(html, /planSimSteps\(rawDt, 0\.5, simChunk222\)/); // r222 chunk by quality, cap unchanged
assert.equal(planSimSteps(1, 0.5).total, 0.5, 'FPS1 simulates half real time, not a quarter');
assert.equal(planSimSteps(1 / 3, 0.5).total, 1 / 3, 'FPS3 full real time');
assert.ok(planSimSteps(1, 0.5).stepDt <= 1 / 30 + 1e-9, 'chunk size unchanged');
console.log('r214-move-touch-tab ok');
