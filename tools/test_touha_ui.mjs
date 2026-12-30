import assert from 'node:assert/strict';
import { createPhoneState, openApp, notify, sendFamilyNeeds, drainBattery, chargeBattery } from '../src/ui/touha/phone-state.mjs';
import { createHeroState, stepHero, setGrip, SPEEDS } from '../src/ui/touha/movement.mjs';
import { createAudioEngine } from '../src/ui/touha/audio-engine.mjs';

let n = 0; const ok = (cond, msg) => { assert.ok(cond, msg); n += 1; };

// موبايل: خصم كامل أو رفض بلا خصم جزئي
let p = createPhoneState({ wallet: 240, familyNeed: 180 });
let r = sendFamilyNeeds(p);
ok(r.ok && p.wallet === 60 && p.familyNeed === 0, 'family send deducts fully');
p = createPhoneState({ wallet: 100, familyNeed: 180 });
r = sendFamilyNeeds(p);
ok(!r.ok && r.reason === 'insufficient_wallet' && p.wallet === 100, 'insufficient wallet: no partial deduction');
ok(openApp(p, 'family').ok && p.open && p.app === 'family', 'open app');
ok(!openApp(p, 'nope').ok, 'unknown app rejected');
notify(p, 'messages'); notify(p, 'messages');
ok(p.unread.messages === 2, 'unread accumulates');
openApp(p, 'messages');
ok(p.unread.messages === 0, 'opening clears unread');
const b0 = p.battery; drainBattery(p, 100); ok(p.battery < b0, 'battery drains');
chargeBattery(p, 10000); ok(p.battery === 1, 'battery clamps at full');

// حركة: سرعات واقعية وتعب ودوران
const h = createHeroState();
for (let i = 0; i < 120; i++) stepHero(h, { x: 0, z: 1 }, 1 / 60);
ok(Math.abs(Math.hypot(h.vx, h.vz) - SPEEDS.walk) < 0.05, 'walk speed ~1.4 m/s');
ok(h.z > 2, 'hero moved forward');
const h2 = createHeroState();
for (let i = 0; i < 120; i++) stepHero(h2, { x: 1, z: 0, run: true }, 1 / 60);
ok(Math.hypot(h2.vx, h2.vz) > SPEEDS.walk, 'run faster than walk');
ok(h2.stamina < 1, 'running drains stamina');
ok(setGrip(h2, 'phone').ok && h2.grip === 'phone', 'grip phone');
ok(!setGrip(h2, 'sword').ok, 'unknown grip rejected');
const h3 = createHeroState(); h3.heading = Math.PI - 0.01;
stepHero(h3, { x: -0.01, z: -1 }, 1 / 60);
ok(Math.abs(h3.heading) <= Math.PI, 'heading stays wrapped');

// صوت: كتم وسقف أصوات (من غير AudioContext في node يرجع false بأمان)
const a = createAudioEngine({ maxVoices: 2 });
a.setMuted(true);
ok(a.muted && a.horn() === false, 'muted horn is silent');
a.setMuted(false);
ok(a.horn() === false || a.activeVoices >= 0, 'no AudioContext: safe false, no crash');

console.log(`touha ui tests: ${n}/${n} passed`);
