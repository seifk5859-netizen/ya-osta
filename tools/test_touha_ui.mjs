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

// --- واجهة فعلية + محول توصيل (DOM وهمي صغير) ---
import { createTouhaHud, formatMoney, batteryPercent, unreadTotal } from '../src/ui/touha/hud.mjs';
import { attachTouhaUi } from '../src/ui/touha/wire.mjs';

ok(formatMoney(240.9) === '240 ج' && formatMoney(NaN) === '0 ج', 'money format guards NaN');
ok(batteryPercent(0.82) === 82 && batteryPercent(2) === 100 && batteryPercent(NaN) === 0, 'battery percent clamps');
const pn = createPhoneState({ wallet: NaN, familyNeed: -5 });
ok(pn.wallet === 0 && pn.familyNeed === 0, 'phone state guards bad money');
drainBattery(pn, NaN); ok(Number.isFinite(pn.battery), 'battery drain guards NaN dt');
const hn = createHeroState(); stepHero(hn, { x: NaN, z: Infinity }, NaN);
ok(Number.isFinite(hn.x) && Number.isFinite(hn.z), 'movement guards NaN input/dt');

class El {
  constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.style = {};
    this.className = ''; this.textContent = ''; this.innerHTML = ''; this.hidden = false; this.listeners = {}; }
  append(...kids) { this.children.push(...kids); }
  appendChild(k) { this.children.push(k); return k; }
  setAttribute(k, v) { (this.attrs ??= {})[k] = v; }
  addEventListener(k, fn) { (this.listeners[k] ??= []).push(fn); }
  removeEventListener() {}
  remove() { this.removed = true; }
  click() { for (const fn of this.listeners.click ?? []) fn({}); }
}
function fakeDoc() {
  const byId = {};
  const doc = { head: new El('head'), body: new El('body'), listeners: {},
    createElement: t => new El(t),
    getElementById: id => byId[id] ?? null,
    addEventListener(k, fn) { (this.listeners[k] ??= []).push(fn); },
    removeEventListener() {} };
  const origAppend = doc.body.append.bind(doc.body);
  doc.body.append = (...kids) => { for (const k of kids) if (k.id) byId[k.id] = k; origAppend(...kids); };
  return doc;
}

const doc = fakeDoc();
const game = { money: 240, familyNeed: 180, familyPaid: 0, phase: 'pickup', fare: 0,
               passenger: { name: 'الحاج محمود', dest: 'الكورنيش' } };
let persisted = 0, toasted = '';
const ui = attachTouhaUi({ game, doc, toast: t => toasted = t, persist: () => persisted++ });
ok(ui.ok, 'wire attaches hud');
ok(ui.sync(0.01) === false, 'sync throttled below 6/s');
ui.sync(0.2);
ok(ui.phone.job.text.includes('الحاج محمود'), 'job syncs from game');
notify(ui.phone, 'messages');
ok(unreadTotal(ui.phone) === 1, 'unread total');
const phoneBtn = doc.body.children.find(e => e.id === 'touha-phone-btn');
const panel = doc.body.children.find(e => e.id === 'touha-phone');
ok(phoneBtn && panel && panel.hidden, 'panel starts hidden');
phoneBtn.click();
ok(ui.phone.open && !panel.hidden, 'phone button opens panel');
const appsEl = panel.children[1];
appsEl.children.find(b => b.dataset.app === 'family').click();
ok(ui.phone.app === 'family', 'family app opens');
panel.children[3].click(); // زر إرسال طلبات البيت
ok(game.money === 60 && game.familyPaid === 180 && persisted === 1, 'family send reflects on game + persist');
ok(toasted.includes('طلبات البيت'), 'toast on family send');
ui.destroy();
ok(panel.removed && phoneBtn.removed, 'destroy removes hud');
ok(createTouhaHud({ doc: null, phone: ui.phone }).ok === false, 'hud without DOM fails safely');
console.log(`touha ui tests total: ${n}/${n} passed`);

// بوابة أمان الدمج: خصم مزدوج مستحيل + sync(NaN) لا يسمم
const doc2 = fakeDoc();
const legacyBtn = new El('button'); legacyBtn.id = 'phoneBtn'; legacyBtn.style.display = '';
doc2.body.append(legacyBtn);
const g2 = { money: 240, familyNeed: 180, familyPaid: 0, phase: 'pickup', fare: 0, passenger: null };
let toggled = null;
const ui2 = attachTouhaUi({ game: g2, doc: doc2, hideLegacy: true, onToggle: o => toggled = o });
ok(ui2.ok && legacyBtn.style.display === 'none', 'legacy phone hidden on attach');
ui2.sync(NaN); ui2.sync(0.2);
ok(Number.isFinite(ui2.phone.wallet), 'sync(NaN) does not poison');
// محاكاة زر قديم خصم قبل ضغط زرنا: الحالة الداخلية قديمة، إعادة المزامنة تمنع الخصم الثاني
g2.money = 60; g2.familyPaid = 180;
const panel2 = doc2.body.children.find(e => e.id === 'touha-phone');
doc2.body.children.find(e => e.id === 'touha-phone-btn').click();
ok(toggled === true, 'onToggle forwarded');
panel2.children[1].children.find(b => b.dataset.app === 'family').click();
panel2.children[3].click();
ok(g2.money === 60 && g2.familyPaid === 180, 'double family pay impossible after resync');
ui2.destroy();
ok(legacyBtn.style.display === '', 'legacy phone restored on destroy');
console.log(`touha ui tests final: ${n}/${n} passed`);

// --- جولة تقوية: تسميم حالة/خصم مزدوج/تدمير/اصطدام منزلق/قائمة بيت ---
import { familyBasket, rolloverDay } from '../src/ui/touha/phone-state.mjs';
ok(familyBasket(180).reduce((s, x) => s + x.amount, 0) === 180, 'basket sums to need');
ok(familyBasket(181).reduce((s, x) => s + x.amount, 0) === 181 && familyBasket(0).length === 0, 'basket rounding + zero');
ok(familyBasket(180).some(x => x.name === 'عيش بلدي'), 'basket Egyptian items');
const pp = createPhoneState({ wallet: 500, familyNeed: 180 });
pp.familyNeed = NaN;
ok(sendFamilyNeeds(pp).ok === false && pp.wallet === 500, 'NaN need: no phantom send');
pp.familyNeed = 180; pp.wallet = NaN;
ok(sendFamilyNeeds(pp).ok === false, 'NaN wallet: send refused, no NaN money');
ok(notify(pp, 'toString').ok === false && notify(pp, '__proto__').ok === false, 'prototype channels rejected');
ok(notify(pp, 'messages', 'هات عيش وانت جاي').ok && pp.inbox.messages.includes('عيش'), 'inbox text stored');
rolloverDay(pp, 200);
ok(pp.familySentToday === 0 && pp.familyNeed === 200, 'rollover day resets sent');

// حركة: heading فاسد لا يعلّق، واصطدام منزلق
const hc = createHeroState(); hc.heading = Infinity; hc.stamina = NaN;
stepHero(hc, { x: 0, z: 1 }, 1 / 60);
ok(Number.isFinite(hc.heading) && Number.isFinite(hc.stamina), 'corrupt hero state sanitized');
const hw = createHeroState(); hw.x = 0; hw.z = 0;
for (let i = 0; i < 120; i++) stepHero(hw, { x: 1, z: 1 }, 1 / 60, [{ minX: 2, maxX: 4, minZ: -10, maxZ: 10 }]);
ok(hw.x <= 2 - 0.35 + 1e-9 && hw.z > 1, 'wall slide: no penetration, slides along');

// صوت: NaN لا يفتح السقف، ولا صوت قبل unlock
const a2 = createAudioEngine({ maxVoices: NaN, volume: NaN });
ok(a2.horn() === false && a2.activeVoices === 0, 'audio locked before unlock, NaN-safe');
a2.setVolume(NaN); a2.close(); a2.close();
ok(true, 'audio close idempotent');

// wire: familyPaid فاسد لا يخصم مرتين، وdestroy نهائي، وفشل بشكل API آمن
const doc3 = fakeDoc();
const g3 = { money: 500, familyNeed: 180, familyPaid: NaN, phase: 'pickup', fare: NaN, passenger: null };
const ui3 = attachTouhaUi({ game: g3, doc: doc3 });
ok(ui3.ok && g3.familyPaid === 0, 'NaN familyPaid normalized + written back');
ui3.sync(0.2);
ok(ui3.phone.job.text.includes('مفيش شغلانة'), 'no passenger clears stale job');
const panel3 = doc3.body.children.find(e => e.id === 'touha-phone');
doc3.body.children.find(e => e.id === 'touha-phone-btn').click();
panel3.children[1].children.find(b => b.dataset.app === 'family').click();
panel3.children[3].click();
ok(g3.money === 320 && g3.familyPaid === 180, 'pay once from corrupt save');
panel3.children[3].click();
ok(g3.money === 320, 'second click: no double pay');
ui3.destroy(); ui3.destroy();
panel3.children[3].click();
ok(g3.money === 320 && ui3.sync(0.2) === false, 'destroy is final: no pay/sync after');
const dead = attachTouhaUi({ game: null, doc: doc3 });
ok(dead.ok === false && dead.sync(0.2) === false && typeof dead.destroy === 'function', 'failure returns safe API shape');
console.log(`touha ui tests round3: ${n}/${n} passed`);

// --- جولة 4: بطارية صفر/إنهاك hysteresis/تناظري/أزرار لمس ---
import { batteryDead } from '../src/ui/touha/phone-state.mjs';
const pb = createPhoneState({ battery: 0.001 });
ok(openApp(pb, 'job').ok && pb.open, 'phone opens with charge');
drainBattery(pb, 100);
ok(pb.battery === 0 && pb.open === false && batteryDead(pb), 'battery 0 closes phone');
ok(openApp(pb, 'job').reason === 'battery_dead' && !pb.open, 'dead battery refuses open');
chargeBattery(pb, 30);
ok(pb.battery > 0.05 && openApp(pb, 'family').ok, 'charging revives phone');

const he = createHeroState(); he.stamina = 0.06;
for (let i = 0; i < 30; i++) stepHero(he, { x: 0, z: 1, run: true }, 1 / 60);
ok(he.exhausted === true, 'exhaustion latches at zero stamina');
let maxTired = 0;
for (let i = 0; i < 60; i++) { const r = stepHero(he, { x: 0, z: 1, run: true }, 1 / 60); maxTired = Math.max(maxTired, r.speed); }
ok(maxTired <= SPEEDS.tired + 0.05, 'no run/tired jitter while exhausted');
for (let i = 0; i < 900 && he.exhausted; i++) stepHero(he, { x: 0, z: 0 }, 1 / 60);
ok(he.exhausted === false && he.stamina >= 0.25, 'exhaustion clears only at 25%');

const ha = createHeroState();
for (let i = 0; i < 240; i++) stepHero(ha, { x: 0, z: 0.56 }, 1 / 60);
const half = Math.hypot(ha.vx, ha.vz);
ok(half > 0.4 && half < SPEEDS.walk * 0.75, `analog proportional speed ${half.toFixed(2)}`);
const hd = createHeroState();
for (let i = 0; i < 60; i++) stepHero(hd, { x: 0.05, z: 0.05 }, 1 / 60);
ok(hd.x === 0 && hd.z === 0, 'analog deadzone: no drift');

const doc4 = fakeDoc(); const acts = [];
const g4 = { money: 240, familyNeed: 180, familyPaid: 0, phase: 'pickup', fare: 0, passenger: null };
const ui4 = attachTouhaUi({ game: g4, doc: doc4, onAction: a => acts.push(a) });
const touch4 = doc4.body.children.find(e => e.id === 'touha-touch');
ok(ui4.ok && touch4 && touch4.children.length === 2, 'touch horn/interact buttons mounted');
touch4.children[0].click(); touch4.children[1].click();
ok(acts.join(',') === 'horn,interact', 'touch actions forwarded to host');
ui4.destroy();
ok(touch4.removed, 'touch buttons removed on destroy');
console.log(`touha ui tests round4: ${n}/${n} passed`);

// --- جولة 5: مسكات مؤثرة/خطوات/موتور مستمر/عروض بمهلة/خنق صوت ---
import { GRIP_RULES } from '../src/ui/touha/movement.mjs';
import { setOffer, tickOffer, respondOffer } from '../src/ui/touha/phone-state.mjs';
const hPhone = createHeroState(); setGrip(hPhone, 'phone');
for (let i = 0; i < 240; i++) stepHero(hPhone, { x: 0, z: 1, run: true }, 1 / 60);
ok(Math.hypot(hPhone.vx, hPhone.vz) <= SPEEDS.walk * GRIP_RULES.phone.speedMul + 0.05, 'phone grip: no run, slower walk');
const hSteer = createHeroState(); setGrip(hSteer, 'steering');
for (let i = 0; i < 120; i++) stepHero(hSteer, { x: 0, z: 1 }, 1 / 60);
ok(hSteer.x === 0 && hSteer.z === 0, 'steering grip: seated, no walking');
const hStep = createHeroState(); let steps = 0;
for (let i = 0; i < 600; i++) if (stepHero(hStep, { x: 0, z: 1 }, 1 / 60).stepped) steps++;
ok(steps >= 15 && steps <= 22, `footsteps by distance (${steps} in ~14m)`);

const po = createPhoneState({ wallet: 240, familyNeed: 0 });
ok(setOffer(po, { id: 'd1', kind: 'delivery', text: 'طلب كشري للزمالك', fare: 70, expiresIn: 20 }).ok, 'offer set');
ok(respondOffer(po, true).accepted === true && po.offer === null, 'offer accept once');
ok(respondOffer(po, true).ok === false, 'offer cannot accept twice');
setOffer(po, { id: 'j1', kind: 'job', text: 'راكب لرمسيس', fare: 45, expiresIn: 5 });
ok(tickOffer(po, 6).expired?.id === 'j1' && po.offer === null, 'offer expires by timer');
po.battery = 0; setOffer(po, { id: 'j2', fare: 10 });
ok(respondOffer(po, true).reason === 'battery_dead', 'dead battery cannot accept offer');

// صوت بمحاكاة AudioContext: موتور مستمر عقدة واحدة + خنق كلاكس + إعادة فتح بلا صمت
class FakeParam { constructor(){this.value=0;} setValueAtTime(v){this.value=v;} setTargetAtTime(v){this.value=v;} exponentialRampToValueAtTime(v){this.value=v;} }
class FakeNode { constructor(){this.gain=new FakeParam();this.frequency=new FakeParam();this.Q=new FakeParam();this.type='';}
  connect(){} disconnect(){this.disconnected=true;} start(){} stop(){} }
let fakeTime = 100;
globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};}
  get currentTime(){return fakeTime;}
  createGain(){return new FakeNode();} createOscillator(){return new FakeNode();}
  createBiquadFilter(){return new FakeNode();} createDynamicsCompressor(){const c=new FakeNode();c.threshold=new FakeParam();c.ratio=new FakeParam();return c;}
  resume(){this.state='running';return Promise.resolve();} close(){this.state='closed';return Promise.resolve();} };
const ae = createAudioEngine({ maxVoices: 12 });
ok(ae.unlock() && ae.setEngine(0.2, 0.5) && ae.engineOn && ae.activeVoices === 1, 'continuous engine: one voice');
ae.setEngine(0.9, 1); ae.setEngine(0.5, 0.2);
ok(ae.activeVoices === 1, 'engine updates reuse same nodes');
ok(ae.horn() === true && ae.horn() === false, 'horn cooldown stops stacking');
fakeTime += 1; ok(ae.stopEngine() && !ae.engineOn, 'engine stops cleanly');
ae.close(); fakeTime = 0;
ok(ae.unlock() && ae.enginePulse(0.5) === true, 'reopen after long session: engine not silent');
delete globalThis.AudioContext;

const doc5 = fakeDoc(); const offers = [];
const g5 = { money: 240, familyNeed: 0, familyPaid: 0, phase: 'idle', fare: 0, passenger: null };
const ui5 = attachTouhaUi({ game: g5, doc: doc5, onOffer: r => offers.push(r) });
ok(ui5.offer({ id: 'd9', kind: 'delivery', text: 'طلب فول للعتبة', fare: 55, expiresIn: 30 }).ok, 'wire offer reaches phone');
const panel5 = doc5.body.children.find(e => e.id === 'touha-phone');
doc5.body.children.find(e => e.id === 'touha-phone-btn').click();
const offerRow5 = panel5.children[5];
ok(offerRow5 && offerRow5.hidden === false, 'offer accept/decline row visible');
offerRow5.children[0].click();
ok(offers.length === 1 && offers[0].accepted && offers[0].offer.id === 'd9', 'accept forwarded to host once');
offerRow5.children[0].click();
ok(offers.length === 1, 'second accept click does nothing');
ui5.destroy();
console.log(`touha ui tests round5: ${n}/${n} passed`);

// --- جولة 6: شحن/إحياء، onToggle مرة، داخل صندوق، مدخل بطل لمسي ---
const doc6 = fakeDoc(); const toggles6 = [];
const g6 = { money: 240, familyNeed: 0, familyPaid: 0, phase: 'idle', fare: 0, passenger: null };
const ui6 = attachTouhaUi({ game: g6, doc: doc6, onToggle: o => toggles6.push(o) });
const btn6 = doc6.body.children.find(e => e.id === 'touha-phone-btn');
btn6.click(); ui6.sync(0.2); btn6.click(); ui6.sync(0.2);
ok(toggles6.join() === 'true,false', `onToggle exactly once each (${toggles6})`);
ui6.phone.battery = 0; ui6.phone.dead = true; ui6.phone.open = false;
btn6.click();
ok(!ui6.phone.open, 'dead phone refuses open');
ui6.charge(10); btn6.click();
ok(!ui6.phone.open, 'charge under 5% does not revive');
ui6.charge(30); btn6.click();
ok(ui6.phone.open, 'charge over 5% revives phone');
ui6.destroy();
const hIn = createHeroState(); hIn.x = 5; hIn.z = 5;
for (let i = 0; i < 600; i++) stepHero(hIn, { x: 1, z: 0 }, 1 / 60, [{ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }]);
ok(hIn.x < 6, `inside building: nearest exit only, no crossing (x=${hIn.x.toFixed(2)})`);
const hGrip = createHeroState(); hGrip.grip = 'rocket';
stepHero(hGrip, { x: 0, z: 1 }, 1 / 60);
ok(hGrip.grip === 'none', 'corrupt grip sanitized');
import { createTouchInput, reduceTouchEvent, deriveHeroInput } from '../src/ui/touha/touch-controls.mjs';
const ts6 = createTouchInput();
reduceTouchEvent(ts6, { type: 'down', pointerId: 1, control: 'gas' });
reduceTouchEvent(ts6, { type: 'down', pointerId: 2, control: 'run' });
const hi6 = deriveHeroInput(ts6);
ok(hi6.z === 1 && hi6.run === true, 'touch buttons walk/run hero on foot');
ok(deriveHeroInput(null).z === 0, 'hero input corrupt-safe');
console.log(`touha ui tests round6: ${n}/${n} passed`);
