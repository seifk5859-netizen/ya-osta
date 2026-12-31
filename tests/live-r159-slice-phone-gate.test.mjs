// Regression: live browser play r158 stopped loading at 75% three times
// with "ReferenceError: slice is not defined" (phone/controls stage), the
// start button stayed disabled, and P opened the hero phone behind the
// stuck loader. Root cause: `slice` was used and assigned in index.html
// but never declared anywhere in the module.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const hud = readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
const wire = readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
const mount = readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

// Exactly one declaration, initialized null, before the boot phases and
// before every runtime use/assignment of the slice handle.
const declarations = [...idx.matchAll(/\b(?:let|var|const)\s+slice\b/g)];
assert.equal(declarations.length, 1, 'slice must be declared exactly once');
const declAt = idx.indexOf('let slice = null;');
assert.ok(declAt > 0, 'slice starts null before mount');
assert.ok(declAt < idx.indexOf("await bootPhase('بنبني المدينة"), 'slice declared before boot phases');
assert.ok(declAt < idx.indexOf('slice = mountTouhaSlice'), 'slice declared before assignment at 75%');
assert.ok(declAt < idx.indexOf('slice?.'), 'slice declared before first optional use');
assert.ok(idx.includes("await bootPhase('بنجهّز الموبايل والتحكم… 📱 ٧٥٪')"), '75% stage still present');
assert.ok(idx.includes('slice = mountTouhaSlice({'), 'slice mount assignment still present');

// Phone cannot open before the shift starts (loader up / not ready), but
// closing an already-open phone stays allowed.
assert.ok(idx.includes('canOpenPhone: () => game.started'), 'host gates phone opening on shift start');
assert.ok(mount.includes("canOpenPhone = get('canOpenPhone')"), 'mount reads phone gate');
assert.ok(mount.includes('storage, phoneKey, canOpenPhone,'), 'mount forwards phone gate');
assert.ok(wire.includes('phoneKey = null, canOpenPhone = null'), 'wire accepts phone gate');
assert.ok(wire.includes('phoneKey, canOpenPhone, touchButtons'), 'wire forwards phone gate to HUD');
assert.ok(hud.includes('phoneKey = null, canOpenPhone = null'), 'HUD accepts phone gate');
const toggleAt = hud.indexOf('const togglePhone = () => {');
const gateAt = hud.indexOf("refusePhone122('loading'", toggleAt);
const openAt = hud.indexOf('openApp(phone,', toggleAt);
assert.ok(toggleAt >= 0 && gateAt > toggleAt && openAt > gateAt, 'phone gate runs before opening');
assert.ok(hud.includes('if (!phone.open && typeof canOpenPhone === \'function\')'),
  'gate blocks opening only, never closing');
assert.ok(hud.includes('الموبايل يفتح بعد بدء الوردية'), 'refusal reason is explicit, not silent');

assert.match(idx, /build r166 ·/);
assert.match(sw, /const BUILD = 'r166-/);
console.log('live-r159-slice-phone-gate: OK');
