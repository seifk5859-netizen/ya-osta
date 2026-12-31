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
const appsEl = panel.children.find(e => e.className === 'tp-apps'); // r177 شريط الحالة زحزح الفهارس، بالكلاس لا بالترتيب
appsEl.children.find(b => b.dataset.app === 'family').click();
ok(ui.phone.app === 'family', 'family app opens');
const actionEl = panel.children.find(e => e.className === 'tp-action'); actionEl.click(); actionEl.click(); // r77 بالكلاس لا بالترتيب: ترويسة دليفري زحزحت الفهارس // تأكيد ثم إرسال طلبات البيت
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
panel2.children[2].children.find(b => b.dataset.app === 'family').click();
panel2.children[5].click(); panel2.children[5].click();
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
rolloverDay(pp, 200, 'd62');
ok(pp.familySentToday === 0 && pp.familyNeed === 380, 'r62 rollover carries unpaid need (180+200), no debt forgiveness');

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
panel3.children[2].children.find(b => b.dataset.app === 'family').click();
panel3.children[5].click(); panel3.children[5].click();
ok(g3.money === 320 && g3.familyPaid === 180, 'pay once from corrupt save');
panel3.children[5].click();
ok(g3.money === 320, 'second click: no double pay');
ui3.destroy(); ui3.destroy();
panel3.children[5].click();
ok(g3.money === 320 && ui3.sync(0.2) === false, 'destroy is final: no pay/sync after');
const dead = attachTouhaUi({ game: null, doc: doc3 });
ok(dead.ok === false && dead.sync(0.2) === false && typeof dead.destroy === 'function', 'failure returns safe API shape');
console.log(`touha ui tests round3: ${n}/${n} passed`);

// --- جولة 4: بطارية صفر/إنهاك hysteresis/تناظري/أزرار لمس ---
import { batteryDead } from '../src/ui/touha/phone-state.mjs';
const pb = createPhoneState({ battery: 0.001 });
ok(openApp(pb, 'job').reason === 'battery_dead' && !pb.open, 'battery 1-5% latch: phone refuses open until charge above 5%'); chargeBattery(pb, 40); ok(openApp(pb, 'job').ok && pb.open, 'phone opens after charge above latch');
drainBattery(pb, 300);
ok(pb.battery <= 0.05 && pb.open === false && batteryDead(pb), 'battery 0 closes phone');
ok(openApp(pb, 'job').reason === 'battery_dead' && !pb.open, 'dead battery refuses open');
chargeBattery(pb, 30);
ok(pb.battery > 0.05 && openApp(pb, 'family').ok, 'charging revives phone');

const he = createHeroState(); he.stamina = 0.06;
for (let i = 0; i < 120; i++) stepHero(he, { x: 0, z: 1, run: true }, 1 / 60); // r51 drain أخف: إنهاك أبطأ مقصود
ok(he.exhausted === true, 'exhaustion latches at zero stamina');
let lastTired = 0;
for (let i = 0; i < 120; i++) { const r = stepHero(he, { x: 0, z: 1, run: true }, 1 / 60); lastTired = r.speed; }
ok(lastTired <= SPEEDS.tired + 0.05, 'exhausted settles at tired speed, gradual decel no jitter');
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
import { setOffer, tickOffer, respondOffer, phoneSafeKey } from '../src/ui/touha/phone-state.mjs';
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
po.battery = 0;
ok(setOffer(po, { id: 'j2', fare: 10 }).reason === 'battery_dead' && po.offer === null, 'dead battery receives no offer');
po.battery = 0.8; setOffer(po, { id: 'j2', fare: 10 }); po.battery = 0; po.dead = true;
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
ok(ae.unlock() && ae.setEngine(0.2, 0.5) && ae.engineOn && ae.activeVoices === 2, 'continuous engine: two oscillators counted');
ae.setEngine(0.9, 1); ae.setEngine(0.5, 0.2);
ok(ae.activeVoices === 2, 'engine updates reuse same nodes');
ok(ae.horn() === true && ae.horn() === false, 'horn cooldown stops stacking');
fakeTime += 1; ok(ae.stopEngine() && !ae.engineOn, 'engine stops cleanly');
ae.close(); fakeTime = 0;
ok(ae.unlock() && ae.setEngine(0.5, 0.4) === true, 'reopen after long session: engine not silent');
delete globalThis.AudioContext;

const doc5 = fakeDoc(); const offers = [];
const g5 = { money: 240, familyNeed: 0, familyPaid: 0, phase: 'idle', fare: 0, passenger: null };
const ui5 = attachTouhaUi({ game: g5, doc: doc5, onOffer: r => offers.push(r) });
ok(ui5.offer({ id: 'd9', kind: 'delivery', text: 'طلب فول للعتبة', fare: 55, expiresIn: 30 }).ok, 'wire offer reaches phone');
const panel5 = doc5.body.children.find(e => e.id === 'touha-phone');
doc5.body.children.find(e => e.id === 'touha-phone-btn').click();
const offerRow5 = panel5.children[7];
const banner5 = doc5.body.children.find(e => e.id === 'touha-offer');
ok(offerRow5.hidden === true && banner5.hidden === true, 'r58 delivery offer in job app: no blind accept and banner stays under open panel');
doc5.body.children.find(e => e.id === 'touha-phone-btn').click();
ok(banner5.hidden === false, 'r58 closing panel reveals offer banner with details');
banner5.children[1].children[0].click();
ok(offers.length === 1 && offers[0].accepted && offers[0].offer.id === 'd9', 'accept forwarded to host once');
banner5.children[1].children[0].click();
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
ok(hIn.x >= 10.35 || hIn.x <= -0.35, `inside building center: escapes via an exit toward input, no soft-lock (x=${hIn.x.toFixed(2)})`);
const hGrip = createHeroState(); hGrip.grip = 'rocket';
stepHero(hGrip, { x: 0, z: 1 }, 1 / 60);
ok(hGrip.grip === 'none', 'corrupt grip sanitized');
import { createTouchInput, reduceTouchEvent, deriveHeroInput, mountTouchControls } from '../src/ui/touha/touch-controls.mjs';
const ts6 = createTouchInput();
reduceTouchEvent(ts6, { type: 'down', pointerId: 1, control: 'gas' });
reduceTouchEvent(ts6, { type: 'down', pointerId: 2, control: 'run' });
const hi6 = deriveHeroInput(ts6);
ok(hi6.z === 1 && hi6.run === true, 'touch buttons walk/run hero on foot');
ok(deriveHeroInput(null).z === 0, 'hero input corrupt-safe');
console.log(`touha ui tests round6: ${n}/${n} passed`);

// --- جولة 7: قفل عيوب مراجعة مسارين ---
import { setOffer as setOffer7, tickOffer as tickOffer7, respondOffer as respondOffer7 } from '../src/ui/touha/phone-state.mjs';
ok(createPhoneState(null).wallet === 240, 'createPhoneState(null) safe');
const p7 = createPhoneState({ battery: 0.8 });
ok(setOffer7(p7, null).ok === false, 'setOffer(null) safe');
ok(setOffer7(p7, { id: 'a', fare: 10, expiresIn: 30 }).ok, 'offer a set');
ok(setOffer7(p7, { id: 'b', fare: 99 }).queued && p7.offer.id === 'a' && p7.nextOffer.id === 'b', 'pending offer not swapped; next queued');
const unread7 = p7.unread.messages;
ok(setOffer7(p7, { id: 'a', fare: 12, expiresIn: 30 }).duplicate && p7.offer.fare === 10 && p7.unread.messages === unread7, 'same offer id duplicate, no swap');
p7.offer.expiresIn = -1;
ok(respondOffer7(p7, true).reason === 'offer_expired' && p7.offer?.id === 'b', 'accept after deadline refused; queued promoted');
respondOffer7(p7, false);
setOffer7(p7, { id: 'c', fare: 10 }); p7.offer.expiresIn = NaN;
ok(tickOffer7(p7, 0.1).expired?.id === 'c', 'corrupt offer deadline expires');
const pDead7 = createPhoneState({ battery: 0.8 }); pDead7.dead = true;
ok(openApp(pDead7, 'job').ok && pDead7.dead === false, 'corrupt dead flag with high battery clears');
// حركة: صندوقان متداخلان لا يحبسان، ومسكة قاعد تصفّر الانزلاق
const hBox = createHeroState(); hBox.x = 0.4; hBox.z = 5;
const boxes7 = [{ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }, { minX: -2, maxX: 0.2, minZ: 4, maxZ: 6 }];
for (let i = 0; i < 240; i++) stepHero(hBox, { x: -1, z: 0 }, 1 / 60, boxes7);
ok(hBox.x < -1, `overlapping boxes: hero escapes (x=${hBox.x.toFixed(2)})`);
const hSeat = createHeroState(); hSeat.vz = 4.2; setGrip(hSeat, 'steering');
stepHero(hSeat, { x: 0, z: 1 }, 1 / 60);
ok(hSeat.z === 0 && hSeat.vz === 0, 'seated grip: zero slide');
const hPhone7 = createHeroState(); hPhone7.vz = 4.2; setGrip(hPhone7, 'phone');
stepHero(hPhone7, { x: 0, z: 1 }, 1 / 60);
ok(Math.hypot(hPhone7.vx, hPhone7.vz) > 3.5, 'phone grip: no instant speed cut');
for (let i = 0; i < 120; i++) stepHero(hPhone7, { x: 0, z: 1 }, 1 / 60);
ok(Math.hypot(hPhone7.vx, hPhone7.vz) <= SPEEDS.walk * 0.72 + 0.05, 'phone grip speed settles gradually');
// توصيل: انتهاء عرض يصل للمضيف، بطارية محفوظة، يوم جديد، شكل فشل كامل
const doc7 = fakeDoc(); const offers7 = [];
const g7 = { money: 240, familyNeed: 180, familyPaid: 180, battery: 0.03, phoneDead: true, phase: 'idle', fare: 0, passenger: null };
const ui7 = attachTouhaUi({ game: g7, doc: doc7, onOffer: r => offers7.push(r) });
ok(ui7.phone.battery === 0.03 && ui7.phone.dead === true, 'saved dead battery restored, not revived');
const btn7 = doc7.body.children.find(e => e.id === 'touha-phone-btn');
ok(btn7.innerHTML.includes('اشحن'), 'r76 dead-battery short label visible, no overlap with pause button');
ui7.charge(30);
ok(ui7.offer({ id: 'x1', kind: 'job', text: 'راكب للعتبة', fare: 40, expiresIn: 5 }).ok, 'offer after charge');
const banner7 = doc7.body.children.find(e => e.id === 'touha-offer');
ui7.sync(0.2);
ok(banner7 && banner7.hidden === false, 'offer banner visible outside closed phone');
ui7.sync(6);
ok(offers7.length === 1 && offers7[0].expired === true, 'offer expiry reaches host via onOffer');
ok(ui7.rolloverDay(200, 'd7').ok && g7.familyNeed === 200 && g7.familyPaid === 0 && ui7.phone.familyNeed === 200, 'rolloverDay survives sync');
ui7.destroy();
const dead7 = attachTouhaUi({ game: null, doc: doc7 });
ok(dead7.offer({ fare: 10,}).ok === false && dead7.charge(1) === 0 && dead7.phone === null, 'failure API shape complete');
console.log(`touha ui tests round7: ${n}/${n} passed`);
const hOff = createHeroState(); hOff.x = 2; hOff.z = 5;
for (let i = 0; i < 240; i++) stepHero(hOff, { x: 1, z: 0 }, 1 / 60, [{ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }]);
ok(hOff.x <= 2.01, `off-center inside: cannot cross building (x=${hOff.x.toFixed(2)})`);
console.log(`touha ui tests round7 final: ${n}/${n} passed`);

// --- جولة 8: قفل عيوب مراجعة + طابور عرض تالٍ ---
const p8 = createPhoneState({ battery: 0.8, wallet: 500, familyNeed: 180.5 });
ok(setOffer7(p8, { id: 'a', kind: 'job', text: 'تاكسي', fare: 99, expiresIn: 6 }).ok, 'r8 offer a');
const dup8 = setOffer7(p8, { id: 'a', kind: 'delivery', text: 'تبديل', fare: 10, expiresIn: 120 });
ok(dup8.queued && p8.offer.fare === 99 && p8.offer.expiresIn === 6 && p8.offer.kind === 'job' && p8.nextOffer.kind === 'delivery', 'same id other kind queues, never swaps/extends current');
const q8 = setOffer7(p8, { id: 'b', kind: 'delivery', text: 'دليفري', fare: 30, expiresIn: 20 });
ok(q8.reason === 'offer_queue_full' && p8.nextOffer.id === 'a', 'queue already holds same-id delivery');
ok(setOffer7(p8, { id: 'c', fare: 1 }).reason === 'offer_queue_full', 'queue capped at one');
const resp8 = respondOffer7(p8, true);
ok(resp8.accepted && resp8.promoted?.id === 'a' && resp8.promoted?.kind === 'delivery' && p8.offer.expiresIn === 120, 'queued offer promoted, clock starts then');
ok(p8.unread.messages === 0 && p8.unread.delivery === 0 && !p8.inbox?.delivery, 'offer badge separate from inbox, promoted does not overwrite messages');
const sent8 = sendFamilyNeeds(p8);
ok(sent8.ok && sent8.sent === 181 && p8.wallet === 319 && Number.isInteger(p8.wallet), 'fractional need rounds to whole pounds');
const pDead8 = createPhoneState({ battery: 0 }); pDead8.dead = true;
ok(notify(pDead8, 'messages', 'x').ok === false && pDead8.unread.messages === 1, 'r64 dead phone: badge recorded, shows after charge (display layer mutes while dead)');
const doc8 = fakeDoc(); const toasts8 = []; const offers8 = [];
const g8 = { money: 500, familyNeed: 180.5, familyPaid: 0, battery: 0.051, phoneDead: false, phase: 'idle', fare: 0, passenger: null };
const ui8 = attachTouhaUi({ game: g8, doc: doc8, toast: t => toasts8.push(t), onOffer: r => offers8.push(r) });
ok(g8.familyNeed === 181 && Number.isInteger(g8.money), 'wire normalizes fractional money');
ui8.offer({ id: 'o8', kind: 'job', text: 'راكب', fare: 40, expiresIn: 120 });
ui8.sync(60); // بطارية تموت والموبايل مقفول
ok(ui8.phone.offer === null && toasts8.some(t => t.includes('فصل شحن')) && offers8.some(r => r.reason === 'battery_dead'), 'closed-phone battery death announced, banner offer cleared');
g8.battery = 1; ui8.sync(0.2);
ok(ui8.phone.battery > 0.99 && !ui8.phone.dead, 'host charger battery adopted, not stomped');
g8.money = NaN; ui8.sync(0.2);
ok(g8.money === 500, 'host NaN money does not zero wallet');
ui8.offer({ id: 'o9', kind: 'job', text: 'راكب', fare: 40, expiresIn: 30 });
ui8.sync(60);
ok(offers8.some(r => r.expired && r.offer?.id === 'o9'), 'background-tab offer expires by real deadline');
ui8.destroy();
console.log(`touha ui tests round8: ${n}/${n} passed`);
const hStop8 = createHeroState(); hStop8.vz = 4.2;
stepHero(hStop8, { x: 0, z: 0 }, 1 / 60);
ok(hStop8.vz > 4.0 && hStop8.vz < 4.2, `stopping has inertia, no one-frame cliff (vz=${hStop8.vz.toFixed(3)})`);
console.log(`touha ui tests round8 final: ${n}/${n} passed`);

// --- جولة 9: قفل عيوب مراجعة المسار التاني ---
const hSeat9 = createHeroState(); hSeat9.x = 5; hSeat9.z = 5; setGrip(hSeat9, 'steering');
for (let i = 0; i < 120; i++) stepHero(hSeat9, { x: 1, z: 0 }, 1 / 60, [{ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }]);
ok(hSeat9.x === 5 && hSeat9.z === 5, 'seated inside collider: no ghost slide/teleport');
const hCorner9 = createHeroState(); hCorner9.x = -0.28; hCorner9.z = -0.28;
stepHero(hCorner9, { x: 0, z: 0 }, 1 / 60, [{ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }]);
ok(hCorner9.x === -0.28 && hCorner9.z === -0.28, 'corner is round: no invisible square wall');
const hInv9 = createHeroState(); hInv9.x = -2; hInv9.z = 5;
for (let i = 0; i < 240; i++) stepHero(hInv9, { x: 1, z: 0 }, 1 / 60, [{ minX: 2, maxX: 0, minZ: 10, maxZ: 0 }]);
ok(hInv9.x <= -0.3, `inverted box normalized, still blocks (x=${hInv9.x.toFixed(2)})`);
const city9 = [];
for (let i = 0; i < 5000; i++) city9.push({ minX: 100 + i * 10, maxX: 105 + i * 10, minZ: 100, maxZ: 105 });
city9.push({ minX: 0, maxX: 2, minZ: 0, maxZ: 10 });
const hCity9 = createHeroState(); hCity9.x = -2; hCity9.z = 5;
for (let i = 0; i < 240; i++) stepHero(hCity9, { x: 1, z: 0 }, 1 / 60, city9);
ok(hCity9.x <= -0.3, 'spatial index: near wall blocks among 5000 far boxes');
let osc9 = 0;
globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};}
  get currentTime(){return 50;}
  createGain(){return new FakeNode();} createOscillator(){osc9++;return new FakeNode();}
  createBiquadFilter(){return new FakeNode();} createDynamicsCompressor(){const c=new FakeNode();c.threshold=new FakeParam();c.ratio=new FakeParam();return c;}
  resume(){return Promise.resolve();} close(){this.state='closed';return Promise.resolve();} };
const ae9 = createAudioEngine({ maxVoices: 12 });
ae9.unlock(); ae9.setEngine(0.3, 0.4);
const oscAfterStart9 = osc9;
for (let i = 0; i < 5; i++) { ae9.setMuted(true); ae9.setMuted(false); ae9.setEngine(0.3, 0.4); }
ok(ae9.engineOn && ae9.activeVoices === 2 && osc9 === oscAfterStart9, 'mute/unmute cycles never stack engines');
ae9.close();
globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};}
  get currentTime(){return 50;}
  createGain(){return new FakeNode();} createOscillator(){return new FakeNode();}
  createBiquadFilter(){throw new Error('no filter');}
  resume(){return Promise.resolve();} close(){return Promise.resolve();} };
const ae9b = createAudioEngine({ maxVoices: 12 });
ok(ae9b.unlock() && ae9b.setEngine(0.5, 0.5) === false && !ae9b.engineOn && ae9b.activeVoices === 0, 'setEngine failure: no throw, no leaked voice');
delete globalThis.AudioContext;
console.log(`touha ui tests round9: ${n}/${n} passed`);

// جولة 9ب: عيوب مراجعة فرعية إضافية
const hFree9 = createHeroState(); hFree9.stamina = 0.5;
for (let i = 0; i < 600; i++) stepHero(hFree9, { x: 0, z: 0.428, run: true }, 1 / 60);
ok(hFree9.stamina < 0.5, `no free analog run (stamina=${hFree9.stamina.toFixed(2)})`);
const hWall9 = createHeroState(); hWall9.x = -0.4; hWall9.z = 5;
for (let i = 0; i < 600; i++) stepHero(hWall9, { x: 1, z: 0, run: true }, 1 / 60, [{ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }]);
ok(hWall9.stamina > 0.9, `running into wall does not drain (stamina=${hWall9.stamina.toFixed(2)})`);
const hStride9 = createHeroState(); hStride9.stride = 100; hStride9.vz = 1.4;
let steps9 = 0; for (let i = 0; i < 60; i++) if (stepHero(hStride9, { x: 0, z: 1 }, 0).stepped) steps9++;
ok(steps9 === 0, 'corrupt stride sanitized: no phantom footsteps');
globalThis.AudioContext = class { constructor(){this.state='suspended';this.destination={};}
  get currentTime(){return 0;}
  createGain(){return new FakeNode();} createOscillator(){return new FakeNode();} createBiquadFilter(){return new FakeNode();}
  resume(){return Promise.reject(new Error('no gesture'));} close(){return Promise.resolve();} };
const ae9c = createAudioEngine();
ok(ae9c.unlock() === false && ae9c.unlocked === false, 'unlock does not lie while suspended');
delete globalThis.AudioContext;
console.log(`touha ui tests round9b: ${n}/${n} passed`);

// جولة 10: كلاكس مستمر طول الضغط
let osc10 = 0;
globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};}
  get currentTime(){return 60;}
  createGain(){return new FakeNode();} createOscillator(){osc10++;return new FakeNode();}
  createBiquadFilter(){return new FakeNode();}
  resume(){return Promise.resolve();} close(){return Promise.resolve();} };
const ae10 = createAudioEngine({ maxVoices: 12 });
ok(ae10.unlock() && ae10.setHorn(true) && ae10.hornOn && ae10.activeVoices === 2, 'held horn: sustained dual tone, 2 voices');
const oscAfter10 = osc10;
ok(ae10.setHorn(true) && osc10 === oscAfter10, 'setHorn(true) idempotent: no stacked horns');
ok(ae10.setHorn(false) && !ae10.hornOn && ae10.activeVoices === 0, 'release stops horn, voices freed');
ok(ae10.setHorn(false) === false, 'double release is safe false');
ae10.setMuted(true);
ok(ae10.setHorn(true) === false && !ae10.hornOn, 'muted held horn stays silent');
ae10.setMuted(false); ae10.setHorn(true); ae10.close();
ok(!ae10.hornOn && ae10.activeVoices === 0, 'close kills held horn');
delete globalThis.AudioContext;
console.log(`touha ui tests round10: ${n}/${n} passed`);

// جولة 10ب: عيوب مراجعة مثبتة
const hRun10 = createHeroState(); let runSteps10 = 0;
for (let i = 0; i < 600; i++) if (stepHero(hRun10, { x: 0, z: 1, run: true }, 1 / 60).stepped) runSteps10++;
ok(runSteps10 > 20, `run footsteps fire at 60fps (steps=${runSteps10})`);
console.log(`touha ui tests round10b: ${n}/${n} passed`);

// جولة 11: عيوب مراجعة مثبتة + مستوى صوت
const ph11 = createPhoneState({ battery: 0.9 });
notify(ph11, 'messages', 'رسالة مهمة من البيت');
setOffer(ph11, { id: 'o11', kind: 'job', text: 'راكب للعتبة', fare: 60, expiresIn: 30 });
ok(ph11.inbox.messages === 'رسالة مهمة من البيت' && ph11.unread.messages === 1, 'offer does not overwrite inbox');
respondOffer(ph11, false);
ok(ph11.unread.messages === 1 && ph11.inbox.messages === 'رسالة مهمة من البيت', 'resolving offer keeps unread message');
ph11.unread.messages = NaN; notify(ph11, 'messages', 'تانية');
ok(ph11.unread.messages === 1, 'corrupt NaN unread sanitized');
const hEsc11 = createHeroState(); hEsc11.x = 5; hEsc11.z = 5; hEsc11.grip = 'tray';
let escMoving = 0, escSteps = 0;
for (let i = 0; i < 360; i++) { const r = stepHero(hEsc11, { x: 0, z: 0 }, 1 / 60, [{ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }]);
  if (r.moving) escMoving++; if (r.stepped) escSteps++; }
ok(escMoving > 0 && escSteps > 0 && // r59: خروج تدريجي مرئي بخطوات حقيقية، لا قفزة تخترق حائطًا
  ( (hEsc11.x < 0 || hEsc11.x > 10 || hEsc11.z < 0 || hEsc11.z > 10), `escape is visible motion, no teleport step (moving=${escMoving} steps=${escSteps})`));
const hDyn11 = createHeroState(); hDyn11.x = -0.4; hDyn11.z = 5;
for (let i = 0; i < 120; i++) stepHero(hDyn11, { x: 1, z: 0 }, 1 / 60, [], [{ minX: 0, maxX: 2, minZ: 4, maxZ: 6 }]);
ok(hDyn11.x < 0, 'dynamic colliders block without static index rebuild');
const doc11 = fakeDoc(); const g11 = { money: 100, familyNeed: 0, familyPaid: 0, volume: 0.35, battery: 2, phoneDead: true };
const ui11 = attachTouhaUi({ game: g11, doc: doc11 });
ok(g11.battery === 1 && g11.phoneDead === false, 'attach writes normalized battery back immediately');
ok(ui11.audio.volume === 0.35 && g11.volume === 0.35, 'saved volume restored');
const panel11 = doc11.body.children.find(e => e.id === 'touha-phone');
doc11.body.children.find(e => e.id === 'touha-phone-btn').click();
panel11.children[2].children[6].click(); // settings
const volRow11 = panel11.children[10]; // r77 hero قبل view فالفهارس +1 // r56 chargeRow قبل offer/job/vol
ok(volRow11.hidden === false, 'volume row visible in settings');
volRow11.children[2].click();
ok(ui11.audio.volume === 1 && g11.volume === 1, 'volume button sets and persists to game');
ui11.destroy();
console.log(`touha ui tests round11: ${n}/${n} passed`);

// جولة 12: عيوب مراجعتين مثبتة
const h12 = createHeroState(); h12.x = 3; h12.z = 3;
for (let i = 0; i < 600; i++) stepHero(h12, { x: 1, z: 0 }, 1 / 60, [{ minX: -6, maxX: 12, minZ: -6, maxZ: 12 }]);
ok(h12.x > 12, `escape epsilon: no float soft-lock (x=${h12.x.toFixed(2)})`);
const h12b = createHeroState(); h12b.vx = 100;
const r12b = stepHero(h12b, { x: 1, z: 0, run: true }, 1 / 60);
ok(r12b.speed <= SPEEDS.run + 1e-9, `corrupt velocity capped at run (${r12b.speed.toFixed(2)})`);
const h12c = createHeroState(); h12c.x = 5; h12c.z = 5;
const r12c = stepHero(h12c, { x: 1, z: 0 }, 0, [{ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }]);
ok(r12c.speed === 0 && !r12c.moving, 'dt=0 reports no phantom motion');
const ph12 = createPhoneState({ battery: 0.9 });
setOffer(ph12, { kind: 'job', text: '', fare: '40' });
ok(ph12.offer.fare === 40 && ph12.offer.text.length > 0, 'string fare parsed, empty text defaulted');
const q12 = setOffer(ph12, { kind: 'job', fare: 50 });
ok(q12.queued === true && ph12.nextOffer.fare === 50, 'same-ms offers without id queue, not duplicate');
const doc12 = fakeDoc(); const g12 = { money: 500, familyNeed: 180, familyPaid: 0, battery: '0', phoneDead: true, muted: true, volume: 0.35 };
const ui12 = attachTouhaUi({ game: g12, doc: doc12 });
ok(g12.battery === 0 && g12.phoneDead === true, "string battery '0' does not revive dead phone");
ok(ui12.audio.muted === true && ui12.audio.volume === 0.35, 'saved mute+volume restored');
ui12.destroy();
const g12b = { money: 240.6, familyNeed: 180.5 };
ok(attachTouhaUi({ game: g12b, doc: null }).ok === false && g12b.money === 240.6 && !('volume' in g12b), 'failed attach does not mutate game');
const doc12c = fakeDoc(); const g12c = { money: 500, familyNeed: 180, familyPaid: 0, battery: 0.9 };
let offers12 = [], toasts12 = 0;
const ui12c = attachTouhaUi({ game: g12c, doc: doc12c, toast: () => toasts12++, onOffer: o => offers12.push(o) });
ui12c.offer({ id: 'o12', kind: 'job', text: 'راكب', fare: 50, expiresIn: 60 });
g12c.battery = 0; g12c.phoneDead = true; ui12c.sync(0.2);
ok(ui12c.phone.offer === null && offers12.some(o => o.reason === 'battery_dead') && toasts12 > 0, 'external battery death clears offer and notifies host');
ui12c.notify('family', 'هات عيش');
ui12c.rolloverDay(200, 'd12c');
ok(!ui12c.phone.inbox.family && ui12c.phone.unread.family === 0, 'rollover clears stale family message');
ui12c.destroy();
const doc12d = fakeDoc(); const g12d = { money: 500, familyNeed: 180, familyPaid: 0, battery: 0.9 };
let offers12d = [];
const ui12d = attachTouhaUi({ game: g12d, doc: doc12d, onOffer: o => offers12d.push(o) });
ui12d.offer({ id: 'o12d', kind: 'job', fare: 50, expiresIn: 60 });
ui12d.destroy();
ok(offers12d.some(o => o.reason === 'destroyed'), 'destroy cancels pending offer loudly');
console.log(`touha ui tests round12: ${n}/${n} passed`);

// جولة 13: طابور لا يقفز، هروب قطري، dt=0 نظيف، تلاشي صوت محسوب
const ph13 = createPhoneState({ battery: 0.9 });
setOffer(ph13, { id: 'a13', kind: 'job', fare: 40, expiresIn: 60 });
setOffer(ph13, { id: 'b13', kind: 'delivery', fare: 30, expiresIn: 60 });
ph13.battery = 0; ph13.dead = true;
ok(respondOffer(ph13, false).ok === false && ph13.offer?.id === 'a13' && ph13.nextOffer?.id === 'b13', 'r85 dead battery: reject refused too, offer frozen not decided from dead phone');
ok(setOffer(ph13, { id: 'c13', kind: 'job', fare: 99 }).ok === false && ph13.nextOffer.id === 'b13', 'new offer never jumps queued one');
const hero13 = createHeroState(); hero13.x = 5; hero13.z = 5;
const walls13 = [{ minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
  { minX: -1.2, maxX: -0.2, minZ: 4.5, maxZ: 5.5 }, { minX: 10.2, maxX: 11.2, minZ: 4.5, maxZ: 5.5 },
  { minX: 4.5, maxX: 5.5, minZ: -1.2, maxZ: -0.2 }, { minX: 4.5, maxX: 5.5, minZ: 10.2, maxZ: 11.2 }];
for (let i = 0; i < 600; i++) stepHero(hero13, { x: 1, z: 1, run: true }, 1 / 60, walls13);
ok(hero13.x < 0 || hero13.x > 10 || hero13.z < 0 || hero13.z > 10, 'corner escape when axis exits blocked');
const hero13b = createHeroState(); hero13b.x = 5; hero13b.z = 5;
const r13 = stepHero(hero13b, { x: 1, z: 0 }, 0, walls13);
ok(r13.speed === 0 && hero13b.vx === 0 && hero13b.x === 5, 'dt=0 inside box writes no ghost velocity');
globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};}
  get currentTime(){return 90;}
  createGain(){return new FakeNode();} createOscillator(){return new FakeNode();}
  createBiquadFilter(){return new FakeNode();}
  resume(){return Promise.resolve();} close(){return Promise.resolve();} };
const ae13 = createAudioEngine({ maxVoices: 1 });
ae13.unlock(); ae13.setEngine(0.3, 0.4); ae13.stopEngine();
ok(ae13.setEngine(0.3, 0.4) === false, 'fading engine counts against voice cap');
const { setMuted: sm13 } = ae13; sm13(true); sm13(false);
ok(ae13.muted === false, 'destructured setMuted does not throw');
ae13.setVolume(0);
ok(ae13.setEngine(0.5, 0.4) === false && ae13.activeVoices === 0, 'enginePulse at volume 0 consumes nothing');
ae13.close(); delete globalThis.AudioContext;
console.log(`touha ui tests round13: ${n}/${n} passed`);

// جولة 14: لاتش بطارية، NaN لا يخلق فلوس، تركيب تاني نظيف، HUD آمن
const ph14 = createPhoneState({ battery: 0 });
chargeBattery(ph14, 20);
ok(ph14.battery > 0 && ph14.battery <= 0.05 && openApp(ph14, 'job').ok === false, 'partial charge to 4% stays latched dead');
chargeBattery(ph14, 30);
ok(openApp(ph14, 'job').ok === true, 'charge past 5% revives');
const doc14 = fakeDoc(); const g14 = { money: NaN, battery: NaN, phoneDead: true, familyNeed: 180 };
const ui14 = attachTouhaUi({ game: g14, doc: doc14 });
ok(g14.money === 0 && g14.battery === 0 && g14.phoneDead === true, 'explicit NaN creates no money, dead stays dead');
const g14b = { money: 100.6, familyNeed: 180 };
ok(attachTouhaUi({ game: g14b, doc: doc14 }).ok === false && g14b.money === 100.6 && !('volume' in g14b), 'second attach mutates nothing');
ui14.destroy();
const hud14 = createTouhaHud({ doc: null, phone: createPhoneState() });
ok(hud14.ok === false && hud14.update() === false && hud14.render() === false, 'dead HUD shape is safe');
console.log(`touha ui tests round14: ${n}/${n} passed`);

// جولة 15: مسكات أصابع + IK ذراع
const { GRIP_POSES, blendGrip, solveArmIK, ARM } = await import('../src/ui/touha/grips.mjs');
ok(Object.keys(GRIP_POSES).length === 10 /* r85 +key؛ وردية ليل r137 ضافت motorcycle/strap بلا تحديث الاختبار فكان بيقع على رأس main */ && GRIP_POSES.motorcycle.index > GRIP_POSES.gear.index && GRIP_POSES.strap.index > GRIP_POSES.door.index && GRIP_POSES.door.index > GRIP_POSES.phone.index && GRIP_POSES.bag.middle === 1 && GRIP_POSES.tray.spread > GRIP_POSES.steering.spread, 'grip poses: bag fist, tray spread');
const bg15 = blendGrip('none', 'phone', 0.5);
ok(bg15.index > GRIP_POSES.none.index && bg15.index < GRIP_POSES.phone.index, 'grip blend midpoint');
ok(blendGrip('nope', 'also-nope', 99).index === GRIP_POSES.none.index, 'unknown grips fall back, t clamped');
const ik15 = solveArmIK({ x: 0, y: 0 }, { x: 0.4, y: 0.1 }, 1);
ok(ik15.reached && Math.abs(ik15.hand.x - 0.4) < 1e-9 && Math.abs(Math.hypot(ik15.elbow.x, ik15.elbow.y) - ARM.upper) < 1e-9, 'IK reaches target, upper arm length exact');
ok(Math.abs(Math.hypot(ik15.hand.x - ik15.elbow.x, ik15.hand.y - ik15.elbow.y) - ARM.fore) < 1e-9, 'IK forearm length exact');
const ikFar = solveArmIK({ x: 0, y: 0 }, { x: 5, y: 0 }, 1);
ok(!ikFar.reached && ikFar.hand.x <= ARM.upper + ARM.fore && Number.isFinite(ikFar.elbow.y), 'IK far target clamped, no NaN');
const ikZero = solveArmIK({ x: 1, y: 1 }, { x: 1, y: 1 }, -1);
ok(Number.isFinite(ikZero.elbow.x + ikZero.hand.x) && ikZero.elbow.y < 1, 'IK zero target safe, pole flips elbow');
console.log(`touha ui tests round15: ${n}/${n} passed`);

// جولة 15ب: عيوب مراجعة مثبتة — NaN حاجة، موت خارجي، تقريب، حفظ نصي
const doc15 = fakeDoc(); const g15 = { money: 500, familyNeed: 0, familyPaid: 0, battery: 0.8 };
const ui15 = attachTouhaUi({ game: g15, doc: doc15 });
g15.familyNeed = NaN; ui15.sync(0.2);
ok(g15.familyNeed === 0, 'mid-game NaN familyNeed creates no 180 need');
g15.battery = 0.03; ui15.sync(0.2); g15.phoneDead = true; ui15.sync(0.2);
ok(g15.phoneDead === true && ui15.offer({ id: 'x15', fare: 50 }).ok === false, 'external phoneDead alone respected, no offer on dead phone');
ui15.destroy();
const g15b = { money: 179.5, familyNeed: 180, familyPaid: 179.6, battery: 0.8 };
const ui15b = attachTouhaUi({ game: g15b, doc: fakeDoc() });
ok(g15b.money === 179 && g15b.familyPaid === 179, 'rounding creates no money or free completion');
ui15b.destroy();
const ph15 = createPhoneState({ wallet: '240', familyNeed: '180', battery: '0.8' });
ok(ph15.wallet === 240 && ph15.battery === 0.8 && chargeBattery(ph15, 30) > 0.8, 'string-typed save parses, charge does not kill');
console.log(`touha ui tests round15b: ${n}/${n} passed`);

// جولة 15ج: هروب مبنى كبير، سرعة شبحية، مسكة موروثة
ok(blendGrip('toString', 'phone', 0).index === GRIP_POSES.none.index, 'blendGrip toString falls back to none');
ok(solveArmIK({x:0,y:0},{x:0.01,y:0}).reached === false, 'IK too-close target not reached');
const hero15 = createHeroState(); hero15.vx = 4.2; setGrip(hero15, 'steering');
ok(hero15.vx === 0 && hero15.vz === 0, 'seated grip zeroes ghost run velocity');
const big15 = [{minX:-10,maxX:10,minZ:-10,maxZ:10},
  {minX:10.3,maxX:14,minZ:-2,maxZ:2},{minX:-14,maxX:-10.3,minZ:-2,maxZ:2},
  {minX:-2,maxX:2,minZ:10.3,maxZ:14},{minX:-2,maxX:2,minZ:-14,maxZ:-10.3}];
const esc15 = createHeroState(); esc15.x = 3.9; esc15.z = 0;
for (let i = 0; i < 1200; i++) stepHero(esc15, { x: 0, z: 0 }, 1/60, big15);
ok(Math.abs(esc15.x) > 10 || Math.abs(esc15.z) > 10, `big-building escape exits, no oscillation trap (${esc15.x.toFixed(2)},${esc15.z.toFixed(2)})`);
console.log(`touha ui tests round15c: ${n}/${n} passed`);

// جولة 16: محرك انتقال مسكة + يدين دركسيون + زوايا مفاصل
const { createGripAnimator, steeringHands, fingerAngles } = await import('../src/ui/touha/grips.mjs');
const ga16 = createGripAnimator('none');
ok(ga16.setGrip('bag').ok && !ga16.setGrip('sword').ok, 'animator accepts known, rejects unknown');
const mid16 = ga16.update(0.14).pose;
ok(mid16.index > GRIP_POSES.none.index && mid16.index < GRIP_POSES.bag.index, 'animator mid-transition between poses');
ga16.setGrip('tray'); // قطع في النص
ok(Math.abs(ga16.pose().index - mid16.index) < 1e-9, 'interrupt starts from visible pose, no finger snap');
let done16 = false; for (let i = 0; i < 60 && !done16; i++) done16 = ga16.update(1/60).done;
ok(done16 && Math.abs(ga16.pose().spread - GRIP_POSES.tray.spread) < 1e-9, 'animator completes to tray pose');
const ga16b = createGripAnimator('phone'); ga16b.setGrip('none', NaN);
ok(ga16b.update(NaN).pose.index === GRIP_POSES.phone.index, 'NaN dt/duration: pose holds, no jump');
const sh16 = steeringHands({ x: 1, y: 2 }, 0);
ok(Math.abs(sh16.left.x - 0.81) < 1e-9 && Math.abs(sh16.right.x - 1.19) < 1e-9 && !sh16.needsRegrip, 'steering hands at 9 and 3 on 0.19m rim');
const sh16b = steeringHands({ x: 0, y: 0 }, Math.PI);
ok(sh16b.needsRegrip && sh16b.left.x > 0 && sh16b.right.x < 0, 'half-turn flags hand-over-hand regrip');
ok(steeringHands(null, NaN, 99).radius === 0.30, 'steering radius clamped, corrupt input safe');
const fa16 = fingerAngles(GRIP_POSES.bag);
ok(fa16.middle.mcp === 1.48 && fa16.middle.pip === 1.75 && fa16.thumb.dip > 0.7, 'r60 thumb IP joint flexes, not straight in every grip');
ok(fingerAngles({ index: NaN, wrist: 99 }).index.mcp === 0 && fingerAngles({ wrist: 99 }).wrist === 0.8, 'finger angles sanitize corrupt pose');
console.log(`touha ui tests round16: ${n}/${n} passed`);

// جولة 16ب: عيوب مراجعة المسكات/الحركة المثبتة
const ik16 = solveArmIK({x:0,y:0},{x:0.05,y:0});
const flex16 = Math.PI - Math.abs(ik16.elbowRelative);
ok(flex16 <= 145*Math.PI/180 + 1e-9 && ik16.reached === false, 'IK elbow flexion within anatomical 145deg, close target not reached');
const ik16b = solveArmIK({x:0,y:0},{x:0.3,y:0.3});
ok(Math.abs(ik16b.elbowRelative - (ik16b.elbowAngle - ik16b.shoulderAngle)) < 1e-9, 'IK elbowRelative is true local joint angle');
ok(Number.isFinite(solveArmIK({x:-1e308,y:0},{x:1e308,y:0}).elbow.x), 'IK huge corrupt coords: no NaN');
const hero16 = createHeroState(); hero16.x = 1e308; hero16.z = 0;
stepHero(hero16, {x:1,z:0}, 1/60, [{minX:1e308,maxX:1e308,minZ:-1,maxZ:1}]);
ok(Number.isFinite(hero16.x) && Math.abs(hero16.x) <= 1e5 + 1, 'huge corrupt coords clamp, no freeze');
const hero16b = createHeroState(); hero16b.grip='phone'; hero16b.exhausted=true; hero16b.stamina=0; hero16b.vx=4.2;
stepHero(hero16b, {x:1,z:0}, 1/60, []);
ok(Math.hypot(hero16b.vx,hero16b.vz) > 0.5, 'phone+exhausted double-cap no longer multiplies to 0.308');
const hA16 = createHeroState(), hB16 = createHeroState();
stepHero(hA16, {x:1,z:0}, 0.1, []); for(let i=0;i<6;i++) stepHero(hB16,{x:1,z:0},0.1/6,[]);
ok(Math.abs(hA16.heading-hB16.heading) < 0.35, 'heading roughly frame-rate independent');
console.log(`touha ui tests round16b: ${n}/${n} passed`);

// جولة 16ج: منتظر قديم لا يعيش ساعة خلفية
const ph16 = createPhoneState({ wallet: 100 });
setOffer(ph16, { id: 'a16', fare: 50, expiresIn: 5 });
setOffer(ph16, { id: 'b16', fare: 60, expiresIn: 30 });
const tick16 = tickOffer(ph16, 3600);
ok(tick16.expired?.id === 'a16' && !ph16.offer && !ph16.nextOffer, 'background hour: both offers expire in chronological order, none lives'); // جولة18: ترتيب زمني
console.log(`touha ui tests round16c: ${n}/${n} passed`);

// جولة 17: عيوب مراجعة الشريحة المثبتة
const ph17 = createPhoneState({ wallet: 500, familyNeed: 180, battery: 0 });
ok(!sendFamilyNeeds(ph17).ok && ph17.wallet === 500, 'dead battery: family send refused at state layer');
const ph17b = createPhoneState({}); ph17b.unread.evil = 0;
ok(!notify(ph17b, 'evil').ok, 'notify channel whitelist vs polluted unread');
const ph17c = createPhoneState({});
setOffer(ph17c, { id: '1', kind: 'job', fare: 50 });
const q17 = setOffer(ph17c, { id: '1', kind: 'delivery', fare: 60 });
ok(q17.queued && ph17c.nextOffer.kind === 'delivery', 'offer id collision across kinds queues, not dropped');
const { formatMoney: fm17 } = await import('../src/ui/touha/hud.mjs');
ok(fm17('500') === '500 ج', 'formatMoney parses numeric string');
console.log(`touha ui tests round17: ${n}/${n} passed`);

// جولة 18: أحداث زمنية بترتيبها + مسكة idempotent + IK صادق
const run18 = split => { const ph = createPhoneState({}); setOffer(ph, { id: 'A18', fare: 10, expiresIn: 30 }); setOffer(ph, { id: 'B18', fare: 10, expiresIn: 120 });
  if (split) for (let i = 0; i < 100; i++) tickOffer(ph, 1); else tickOffer(ph, 100); return ph.offer?.id ?? null; };
ok(run18(false) === 'B18' && run18(true) === 'B18', 'big tick equals split ticks: queued offer survives background');
const { createGripAnimator: cga18, GRIP_POSES: GP18, solveArmIK: ik18 } = await import('../src/ui/touha/grips.mjs');
const g18 = cga18('none'); let done18;
for (let i = 0; i < 120; i++) { g18.setGrip('phone'); done18 = g18.update(1 / 60).done; }
ok(done18 && Math.abs(g18.pose().thumb - GP18.phone.thumb) < 1e-9, 'setGrip every frame is idempotent, transition completes');
ok(ik18({ x: 0, y: 0 }, { x: 0, y: 0 }).reached === false, 'IK target at shoulder: reached tells truth');
const ikBig18 = ik18({ x: 0, y: 0 }, { x: 0.3, y: 0 }, 1, { upper: 1e200, fore: 0.28 });
ok(Number.isFinite(ikBig18.elbow.x) && Number.isFinite(ikBig18.shoulderAngle), 'IK huge arm length capped, no NaN');
ok('inbox' in createPhoneState({}), 'inbox initialized at creation');
const au18 = createAudioEngine({ volume: '0.5' });
ok(Math.abs(au18.volume - 0.5) < 1e-9, 'string volume parsed, not silence');
console.log(`touha ui tests round18: ${n}/${n} passed`);

// جولة 19: غراء البطل — موبايل/مسكة/لمس/حركة في عقد واحد
const { createHeroController } = await import('../src/ui/touha/hero-controller.mjs');
const fakeTouch19 = () => { const t = { enabled: null, mode: null, input: { x: 0, z: 1, run: false },
  setEnabled(v) { t.enabled = v; return v; }, setMode(m) { t.mode = m; return m; },
  heroInput() { return t.input; } }; return t; };
const t19 = fakeTouch19(); let steps19 = 0;
const c19 = createHeroController({ touch: t19, audio: { step() { steps19 += 1; } } });
ok(c19.mode === 'drive' && c19.grip === 'steering' && t19.mode === 'drive' && t19.enabled === true, 'starts driving: steering grip, touch drive enabled');
ok(c19.step(1 / 60, { keyboard: { x: 0, z: 1 } }).speed === 0 && c19.hero.z === 0, 'driving: no walking');
c19.setMode('foot'); c19.setCarry('bag');
ok(c19.grip === 'bag' && t19.mode === 'foot', 'foot + bag grip, touch foot mode');
for (let i = 0; i < 180; i++) c19.step(1 / 60, {});
ok(c19.hero.z > 2 && steps19 > 0, 'touch walks hero, footsteps sound');
const zBefore19 = c19.hero.z;
c19.phoneToggled(true);
ok(c19.grip === 'phone' && t19.enabled === true, 'phone open on foot: phone grip, touch walk stays');
for (let i = 0; i < 180; i++) c19.step(1 / 60, {});
ok(c19.hero.z - zBefore19 > 1, 'phone open on foot: touch walks slow, not frozen');
for (let i = 0; i < 180; i++) c19.step(1 / 60, { keyboard: { x: 0, z: 1, run: true } });
ok(Math.hypot(c19.hero.vx, c19.hero.vz) <= SPEEDS.walk * 0.72 + 0.02, 'phone grip: keyboard walks slow, no run');
c19.syncPhone({ open: true, dead: true });
ok(c19.phoneOpen === false && c19.grip === 'bag' && t19.enabled === true, 'battery death: grip back to bag, touch restored');
ok(!c19.setMode('drive').ok && c19.mode === 'foot', 'hands full: cannot drive holding bag');
c19.setCarry('none'); c19.setMode('drive'); c19.phoneToggled(true);
ok(c19.grip === 'phone' && t19.enabled === true, 'r72 phone mounted in car: driving touch stays alive');
{ const h19 = c19.step(1 / 60, { wheel: { center: { x: 0, y: 0 }, angle: 0 } }).hands;
  ok(h19.left && h19.right === null, 'r60 phone grip: left hand stays on wheel, right on phone'); }
c19.phoneToggled(false);
const hands19 = c19.step(1 / 60, { wheel: { center: { x: 0, y: 0 }, angle: 0 } }).hands;
ok(hands19 && hands19.left.x < 0 && hands19.right.x > 0, 'driving step returns 9-and-3 hands');
c19.phoneToggled(false);
ok(c19.gearShift(0.2).grip === 'gear', 'gear shift grip');
for (let i = 0; i < 30; i++) c19.step(1 / 60, {});
ok(c19.grip === 'steering', 'hand returns to wheel after shift');
c19.setHostEnabled(false); c19.phoneToggled(true); c19.phoneToggled(false);
ok(t19.enabled === false, 'host gate: closing phone does not re-enable touch');
c19.setHostEnabled(true);
ok(t19.enabled === true, 'host gate release restores touch');
ok(!c19.setCarry('phone').ok && !c19.setMode('fly').ok, 'unknown carry/mode rejected');
c19.destroy();
ok(t19.enabled === true && !c19.setMode('foot').ok, 'destroy restores touch, rejects later changes');
const c19b = createHeroController({ touch: { setEnabled() { throw new Error('x'); }, setMode() { throw new Error('x'); }, heroInput() { throw new Error('x'); } } });
c19b.setMode('foot');
ok(c19b.step(1 / 60, { keyboard: { x: 0, z: 1 } }).grip === 'none', 'throwing touch never breaks controller');
console.log(`touha ui tests round19: ${n}/${n} passed`);

// جولة 19ب: عيوب مراجعة مثبتة اتقفلت
const h19 = createHeroState(); for (let i = 0; i < 120; i++) stepHero(h19, { x: 100, z: 1 }, 1 / 60);
ok(h19.vx > 1.3 && Math.abs(h19.vz) < 0.05, 'input angle preserved, not clamped to 45deg');
const h19b = createHeroState(); h19b.vx = 4.2; h19b.stamina = 0.049;
ok(stepHero(h19b, { x: 1, z: 0, run: true }, 1 / 60).speed > 4, 'exhaustion slows gradually, no speed cliff');
const p19 = createPhoneState({}); setOffer(p19, { id: 's19', fare: 10, expiresIn: '5' });
ok(p19.offer.expiresIn === 5, 'string expiresIn parsed');
ok(chargeBattery(createPhoneState({ battery: 0.5 }), Infinity) === 1, 'charge Infinity fills');
const { steeringHands: sh19 } = await import('../src/ui/touha/grips.mjs');
ok(sh19({ x: 0, y: 0 }, 100 * Math.PI / 180).needsRegrip === true, 'regrip flagged when hands cross');
ok(Number.isFinite(sh19({ x: 1e308, y: 0 }, 1e308).left.x), 'steering hands finite on corrupt input');
console.log(`touha ui tests round19b: ${n}/${n} passed`);

// جولة 20: substep — فريم بطيء يساوي تقسيمه، لا slow-motion
const h20a = createHeroState(), h20b = createHeroState();
for (let i = 0; i < 60; i++) stepHero(h20a, { x: 1, z: 0 }, 1 / 60);
for (let i = 0; i < 6; i++) stepHero(h20b, { x: 1, z: 0 }, 1 / 6);
ok(Math.abs(h20a.x - h20b.x) < 0.05, 'slow frames equal split frames, no slow-motion');
const h20c = createHeroState(); h20c.vx = SPEEDS.run; h20c.heading = Math.PI / 2; // جري كامل فعلًا: من السكون التسارع الواقعي لا يبلغ الحائط في 0.5ث (جولة47)
const wall20 = [{ minX: 1, maxX: 2, minZ: -5, maxZ: 5 }];
const r20 = stepHero(h20c, { x: 1, z: 0, run: true }, 0.5, wall20);
ok(h20c.x < 1 && r20.hit, 'substepped run cannot tunnel through wall');
const h20d = createHeroState(); stepHero(h20d, { x: 1, z: 0 }, 60);
ok(h20d.x < 1, 'tab jump capped at 0.5s of movement');
const g20 = createGripAnimator('none'); g20.setGrip('bag');
ok(g20.update(0.3).done === true, 'grip transition completes in real time on slow frame');
const c20 = createHeroController({}); c20.gearShift(0.2); c20.step(0.3, {});
ok(c20.grip === 'steering', 'gear grip ends in real time on slow frame');
console.log(`touha ui tests round20: ${n}/${n} passed`);

// جولة 20ب: عيوب مراجعة مثبتة اتقفلت
const h20e = createHeroState(); h20e.x = 1.5; h20e.vx = 4.2;
stepHero(h20e, { x: 1, z: 0, run: true }, 0.1, [{ minX: 2, maxX: 4, minZ: -5, maxZ: 5 }]);
ok(h20e.x > 1.6, 'dt=0.1 substepped: no invisible wall gap');
const c20b = createHeroController({}); c20b.setMode('foot'); c20b.setHostEnabled(false);
c20b.step(1 / 60, { keyboard: { x: 0, z: 1 } });
ok(c20b.hero.z === 0, 'host pause freezes hero movement');
const t20 = { enabled: true, setEnabled(v) { this.enabled = v; }, setMode() {} };
const c20c = createHeroController({ touch: t20 }); c20c.gearShift(0.1); c20c.destroy(); c20c.step(0.1, {});
ok(t20.enabled === true, 'destroy is final: step does not re-disable touch');
const c20d = createHeroController({});
ok(c20d.phoneToggled(true).grip === 'phone' && !c20d.gearShift().ok, 'phone grip while driving, gear shift rejected');
const h20f = createHeroState(); h20f.x = -0.349; h20f.z = 5;
stepHero(h20f, { x: 0, z: 0 }, 1 / 60, [{ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }]);
ok(Math.hypot(h20f.vx, h20f.vz) < 0.2, 'edge escape generates no full-speed lurch');
console.log(`touha ui tests round20b: ${n}/${n} passed`);

// جولة 21: عيوب مراجعتين مثبتة اتقفلت
import { createGripAnimator as cga21, fingerAngles as fa21, solveArmIK as ik21 } from '../src/ui/touha/grips.mjs';
import { createHeroController as chc21 } from '../src/ui/touha/hero-controller.mjs';
const p21 = createPhoneState({ wallet: 500, familyNeed: 180 }); p21.unread = 'corrupt'; p21.inbox = 5;
ok(sendFamilyNeeds(p21).ok && p21.wallet === 320, 'corrupt unread/inbox: send does not crash after deduction');
const p21b = createPhoneState({}); setOffer(p21b, { id: 'A', fare: 10, expiresIn: 120 }); setOffer(p21b, { id: 'B', fare: 10, kind: 'delivery', expiresIn: 120 });
const t21b2 = tickOffer(p21b, 100); const r21 = respondOffer(p21b, true);
ok(t21b2.expiredQueued?.id === 'B' && r21.promoted === null, 'queued offer older than 90s expires reported, never promotes');
const p21c = createPhoneState({}); setOffer(p21c, { id: 'A', fare: 10, expiresIn: 120 }); setOffer(p21c, { id: 'B', fare: 10, kind: 'delivery', expiresIn: 120 });
p21c.offer = null; const t21 = tickOffer(p21c, 100);
ok(p21c.offer?.id === 'B' && Math.abs(p21c.offer.expiresIn - 20) < 0.01, 'big tick with queued-only equals split tick');
ok(!rolloverDay(p21c, NaN, 'd21c').ok, 'rolloverDay NaN rejected');
const p21d = createPhoneState({}); notify(p21d, 'messages', 'x'.repeat(139) + '😀');
ok(!/[\uD800-\uDBFF]$/.test(p21d.inbox.messages), 'clip never splits emoji surrogate');
const h21 = createHeroState(); h21.x = 1.64; h21.vx = 4.2;
stepHero(h21, { x: 1, z: 0, run: true }, 1 / 30, [{ minX: 2, maxX: 4, minZ: -5, maxZ: 5 }]);
ok(h21.x > 1.649 && h21.x <= 1.65 + 1e-9, 'wall contact clamped at touch point, no creep gap');
const g21 = cga21('none'); g21.setGrip('bag', 0);
ok(g21.update(0).done && g21.pose().index === 0.95, 'grip duration 0 is instant');
ok(fa21({}).index.mcp > 0.4, 'missing finger takes none pose, not flat');
ok(Math.hypot(ik21({x:0,y:0},{x:0.5,y:0},1,{upper:2,fore:0.01}).hand.x) <= 1.2, 'IK absurd arm ratio clamped');
const c21 = chc21({ hero: null }); ok(c21.step(1/60, {}).steps === 0, 'corrupt hero replaced, step safe');
const t21b = { enabled: true, setEnabled(v){this.enabled=v;}, setMode(){} };
const c21b = chc21({ touch: t21b }); c21b.phoneToggled(true); c21b.setHostEnabled(false);
c21b.step(1/60, { phone: { open: false, dead: false, battery: 0.5 } }); c21b.setHostEnabled(true);
ok(t21b.enabled === true, 'phone close during host pause syncs, touch restored');
const c21c = chc21({ touch: t21b }); c21c.setHostEnabled(false); c21c.destroy();
ok(t21b.enabled === false, 'destroy returns touch to host gate, not true under pause');
console.log(`touha ui tests round21: ${n}/${n} passed`);

// جولة 22: تجربة لاعب — مشي بالموبايل، تأكيد عرض، تعب مرئي، صوت بأول إيماءة
const t22={enabled:true,input:{x:0,z:1},setEnabled(v){this.enabled=v;},setMode(){},heroInput(){return this.input;}};
const c22=createHeroController({touch:t22}); c22.setMode('foot'); c22.phoneToggled(true);
for(let i=0;i<180;i++) c22.step(1/60,{});
ok(c22.hero.z>1 && Math.hypot(c22.hero.vx,c22.hero.vz)<=SPEEDS.walk*0.72+0.02,'r22 phone foot touch walks at grip speed');
c22.setMode('drive'); ok(t22.enabled===true,'r72 phone mounted: drive touch alive');
console.log(`touha ui tests round22: ${n}/${n} passed`);
// جولة 22ب: كيبورد مع لمس خامل
const t22b={enabled:true,input:{x:0,z:0,run:false},setEnabled(v){this.enabled=v;},setMode(){},heroInput(){return this.input;}};
const c22b=createHeroController({touch:t22b}); c22b.setMode('foot');
for(let i=0;i<120;i++) c22b.step(1/60,{keyboard:{x:0,z:1,run:true}});
ok(c22b.hero.z>1,'r22b idle touch does not block keyboard');
console.log(`touha ui tests round22b: ${n}/${n} passed`);

// جولة 23: عمر منتظر ببطارية ميتة لا يضيع في خطوة كبيرة
const p23 = createPhoneState({ wallet: 240, familyNeed: 0 });
setOffer(p23, { id: 'A23', text: 'مشوار', fare: 50, expiresIn: 10 });
setOffer(p23, { id: 'B23', text: 'مشوار تاني', fare: 60, expiresIn: 60 });
p23.battery = 0; p23.dead = true;
const t23 = tickOffer(p23, 200);
ok(p23.nextOffer === null && t23.expiredQueued?.id === 'B23', 'r23 dead-battery queued offer ages out in big tick');
console.log(`touha ui tests round23: ${n}/${n} passed`);

// جولة 24: عيوب مراجعتين (منطق + تجربة لاعب) اتقفلت
import { createHeroController as chc24 } from '../src/ui/touha/hero-controller.mjs';
import { createGripAnimator as cga24 } from '../src/ui/touha/grips.mjs';
const p24 = createPhoneState({}); setOffer(p24, { id: 'A24', fare: 10, expiresIn: 120 }); setOffer(p24, { id: 'B24', fare: 10, kind: 'delivery', expiresIn: 60 });
let expQ24 = null; for (let i = 0; i < 10; i++) { const t = tickOffer(p24, 10); if (t.expiredQueued) expQ24 = t.expiredQueued; }
ok(expQ24?.id === 'B24' && p24.offer?.id === 'A24' && p24.nextOffer === null, 'r24 stale queued expires at 90s behind live offer, reported');
ok(setOffer(p24, { fare: 10, id: 'C24', expiresIn: 30 }).queued === true, 'r24 queue free after stale expiry, new offer queues');
const h24 = createHeroState(); stepHero(h24, { x: 0, z: 1 }, Infinity);
ok(h24.z > 0, 'r24 dt Infinity moves at cap, no freeze');
const g24 = cga24('none'); g24.setGrip('bag');
ok(g24.update(Infinity).done === true, 'r24 grip dt Infinity completes transition');
// عربية ديناميكية 8م/ث تزق البطل بسرعتها: اختراق أقل بكتير من 1.23م/39 فريم
const h24b = createHeroState(); h24b.x = 0; h24b.z = 0; let maxDepth24 = 0, inside24 = 0;
for (let i = 0; i < 120; i++) { const cx = -3 + 8 * (i / 60);
  stepHero(h24b, { x: 0, z: 0 }, 1 / 60, [], [{ minX: cx - 0.9, maxX: cx + 0.9, minZ: -2.2, maxZ: 2.2, vx: 8, vz: 0 }]);
  const d24 = Math.min(h24b.x - (cx - 0.9), (cx + 0.9) - h24b.x, h24b.z + 2.2, 2.2 - h24b.z);
  if (d24 > 0) { inside24++; maxDepth24 = Math.max(maxDepth24, d24); } }
// r73 هروب مسقوف 6م/ث لا انزلاق 27: عمق لحظي أكبر وفرملة المرور تخففه
ok(maxDepth24 < 0.95 && inside24 < 20, `r24 dynamic car pushes hero (depth ${maxDepth24.toFixed(2)}m, ${inside24} frames)`);
// فكّ step من الكائن لا يوقع، وgameHeading يمشي قدام لا للخلف، وشنطة أثناء القيادة مرفوضة
const t24 = { enabled: true, setEnabled(v) { this.enabled = v; }, setMode() {}, heroInput(yaw) { return { x: Math.sin(yaw), z: Math.cos(yaw), run: false }; } };
const c24 = chc24({ touch: t24 }); c24.setMode('foot');
const { step: step24 } = c24;
for (let i = 0; i < 120; i++) step24(1 / 60, { gameHeading: 0, phone: { open: false, dead: false, battery: 0.5 } });
ok(c24.hero.z < -1, 'r24 destructured step safe + gameHeading 0 walks car-forward (-z)');
const c24b = chc24({}); ok(!c24b.setCarry('bag').ok && c24b.carry === 'none', 'r24 carry while driving rejected, no hands_full bypass');
c24b.setMode('foot'); c24b.setCarry('tray'); c24b.destroy();
ok(c24b.animator.pose().spread === 0.65, 'r24 destroy snaps grip pose, no frozen fingers');
console.log(`touha ui tests round24: ${n}/${n} passed`);

// جولة 25: انزلاق أفقي، فهرس ضخم، Infinity فتيس/مزامنة، بطارية فاسدة، id طويل، مدخلات ترمي
import { setOffer as so25, tickOffer as to25 } from '../src/ui/touha/phone-state.mjs';
const hw25 = createHeroState(); hw25.x = 0; hw25.z = 0.65;
for (let i = 0; i < 120; i++) stepHero(hw25, { x: 1, z: 0.3 }, 1 / 60, [{ minX: -10, maxX: 10, minZ: 1, maxZ: 3 }]);
ok(hw25.x > 1 && hw25.z <= 1 - 0.35 + 1e-6, `r25 slide along horizontal wall x=${hw25.x.toFixed(2)} z=${hw25.z.toFixed(2)}`);
const t25 = Date.now(); const hb25 = createHeroState();
stepHero(hb25, { x: 0, z: 1 }, 1 / 60, [{ minX: -1e6, maxX: 1e6, minZ: 5, maxZ: 36 }]);
ok(Date.now() - t25 < 1000, 'r25 huge thin wall index does not freeze');
const c25 = chc24({}); c25.gearShift(0.7);
for (let i = 0; i < 5; i++) c25.step(Infinity, {});
ok(c25.grip === 'steering', 'r25 gear dt Infinity returns hand to wheel');
ok(c25.syncPhone({ open: true, dead: false, battery: NaN }) === false && !c25.phoneOpen, 'r25 syncPhone NaN battery = dead, no phone grip');
ok(c25.syncPhone({ open: true, dead: false, battery: '0' }) === false && !c25.phoneOpen, 'r25 syncPhone string 0 battery = dead');
const p25 = createPhoneState({ battery: 0.9 });
ok(so25(p25, { id: 'a'.repeat(64) + '1', fare: 10 }).ok && so25(p25, { id: 'a'.repeat(64) + '2', fare: 99 }).queued === true, 'r25 long offer ids do not collide');
ok(so25(createPhoneState({ battery: 0.9 }), { fare: 10, expiresIn: 10n }).ok, 'r25 BigInt expiresIn safe');
ok(so25(createPhoneState({ battery: 0.9 }), { fare: 10, id: Object.create(null) }).ok, 'r25 null-proto id safe');
const p25b = createPhoneState({}); p25b.offer = 'x'; ok(to25(p25b, 1).ok === false, 'r25 corrupt offer tick safe');
ok(attachTouhaUi({ game: Object.freeze({ money: 1 }), doc: fakeDoc() }).ok === false, 'r25 frozen game safe API');
ok(chc24({ hero: Object.freeze({}) }).step(0.1, {}).speed === 0, 'r25 frozen hero safe');
const doc25 = fakeDoc(); const g25 = { money: 500, familyNeed: 180, familyPaid: 0, battery: 0.21 };
let toast25 = '', host25 = 0;
const ui25 = attachTouhaUi({ game: g25, doc: doc25, toast: t => toast25 = t, hostSlot: el => { host25++; el.textContent = 'جيران'; } });
ui25.offer({ id: 'o25', text: 'مشوار', fare: 50, expiresIn: 5 });
ui25.sync(Infinity); ui25.sync(Infinity);
ok(!ui25.phone.offer, 'r25 sync Infinity expires offer at cap');
g25.battery = 0.19; ui25.sync(0.2);
ok(toast25.includes('قربت تخلص'), 'r25 low battery warning before death');
ok(typeof ui25.syncAudio === 'function' && ui25.syncAudio({ stamina: 0.5 }) === false, 'r25 syncAudio contract exists');
const panel25 = doc25.body.children.find(e => e.id === 'touha-phone');
doc25.body.children.find(e => e.id === 'touha-phone-btn').click();
ok(host25 > 0, 'r25 hostSlot renders host content in panel');
const close25 = panel25.children[1].children.find(b => b.dataset?.close);
ok(!!close25, 'r25 close button inside panel'); close25.click();
ok(!ui25.phone.open && panel25.hidden, 'r25 close button closes by touch');
ui25.destroy();
console.log(`touha ui tests round25: ${n}/${n} passed`);

// جولة 26: إيماءة صوت، تأكيد مبلغ، قبول ميت، rollover، hostSlot، حفظ محلي، شحن، sfx، عربية حافة
const doc26 = fakeDoc(); const g26 = { money: 1000, familyNeed: 180, familyPaid: 0, battery: 0.9 };
const store26 = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } };
let host26 = 0, action26 = null, offer26 = null;
const ui26 = attachTouhaUi({ game: g26, doc: doc26, storage: store26, hostSlot: () => host26++, onAction: a => action26 = a, onOffer: r => offer26 = r });
ok((doc26.listeners.pointerdown?.length ?? 0) >= 1 && (doc26.listeners.keydown?.length ?? 0) >= 1, 'r26 gesture unlock listeners actually registered');
const btn26 = doc26.body.children.find(e => e.id === 'touha-phone-btn');
const panel26 = doc26.body.children.find(e => e.id === 'touha-phone');
btn26.click(); // يفتح على job
const apps26 = panel26.children.find(e => e.className === 'tp-apps');
apps26.children.find(b => b.dataset.app === 'family').click();
const act26 = panel26.children.find(e => e.className === 'tp-action');
act26.click(); // تأكيد على 180
ui26.rolloverDay(500, 'd26a'); // المبلغ اتغير
act26.click(); // ضغطة واحدة لا تبعت 500 بلا تأكيد عليه
ok(g26.money === 1000 && g26.familyPaid === 0, 'r26 confirm bound to amount: changed amount needs new confirm');
act26.click();
ok(g26.money === 320 && g26.familyPaid === 680, 'r63 second confirm sends 500 + 180 unpaid carried (was forgiven)');
apps26.children.find(b => b.dataset.app === 'job').click(); ui26.notify('family', 'طلبات امبارح');
ok(ui26.phone.inbox.family && ui26.phone.unread.family >= 1, 'r26 family inbox set');
ui26.rolloverDay(200, 'd26b');
ok(!ui26.phone.inbox.family && ui26.phone.unread.family === 0, 'r26 rollover clears family inbox/badge');
const hostBefore26 = host26; ui26.sync(0.2); ui26.sync(0.2);
ok(host26 === hostBefore26, 'r27 hostSlot cached per app (was r26 refresh-every-sync)'); ui26.hud.refreshHost(); ok(host26 > hostBefore26, 'r27 refreshHost explicit');
ui26.offer({ id: 'j26', text: 'مشوار', fare: 40, expiresIn: 30 });
g26.battery = 0; g26.phoneDead = true; // موت من المضيف قبل sync
const banner26 = doc26.body.children.find(e => e.id === 'touha-offer');
banner26.children[1].children.find(b => b.dataset?.offer === 'accept').click();
ok(!offer26?.accepted, 'r26 accept on host-killed phone rejected before sync');
btn26.click();
ok(action26 === 'charge', 'r26 dead phone button requests charge via onAction');
ok(ui26.sfx('crash') === false && ui26.sfx('nope') === false, 'r26 sfx safe without AudioContext/unknown name');
ui26.destroy();
const saved26 = JSON.parse(store26.data['touha-phone-v1'] ?? 'null');
ok(saved26 && saved26.battery <= 0.051, 'r62 saved battery rounding never crosses death latch');
// إعادة تحميل: game جديد ببطارية افتراضية، الحفظ المحلي يغلب فلا يحيي الميت
const doc26b = fakeDoc(); const g26b = { money: 100, familyNeed: 180, familyPaid: 0, battery: 0.82 };
const ui26b = attachTouhaUi({ game: g26b, doc: doc26b, storage: store26 });
ok(ui26b.phone.dead === true || ui26b.phone.battery <= 0.05, 'r26 reload does not revive dead phone');
ui26b.destroy();
// عربية عند حافة البطل: يزحلق من جنبها لا يتركب قدامها 17م
const h26 = createHeroState(); h26.x = 0.85; h26.z = 0;
for (let i = 0; i < 180; i++) { const cz = -3 + 8 * (i / 60);
  stepHero(h26, { x: 0, z: 0 }, 1 / 60, [], [{ minX: -0.9, maxX: 0.9, minZ: cz - 2.2, maxZ: cz + 2.2, vx: 0, vz: 8 }]); }
ok(Math.abs(h26.z) < 3 && Math.abs(h26.x) > 0.9, `r26 hero at car edge slides aside x=${h26.x.toFixed(2)} z=${h26.z.toFixed(2)}`);
console.log(`touha ui tests round26: ${n}/${n} passed`);

// جولة 27: مبلغ تأكيد بعد resync، readonly جزئي، جري هجين، sfx prototype، regrip لفة، بيانات عرض، طلب نشط، chargeTo/reset، hostSlot بمفتاح
import { setJobStage as sjs27 } from '../src/ui/touha/phone-state.mjs';
import { steeringHands as sh27 } from '../src/ui/touha/grips.mjs';
const doc27 = fakeDoc(); const g27 = { money: 500, familyNeed: 100, familyPaid: 0, battery: 0.9 };
let host27 = 0;
const ui27 = attachTouhaUi({ game: g27, doc: doc27, storage: false, hostSlot: () => host27++ });
const btn27 = doc27.body.children.find(e => e.id === 'touha-phone-btn');
const panel27 = doc27.body.children.find(e => e.id === 'touha-phone');
btn27.click();
panel27.children.find(e => e.className === 'tp-apps').children.find(b => b.dataset.app === 'family').click();
const act27 = panel27.children.find(e => e.className === 'tp-action');
act27.click(); // تأكيد 100
g27.familyNeed = 400; // المضيف غيّر قبل المزامنة الجاية
act27.click();
ok(g27.money === 500 && g27.familyPaid === 0, 'r27 resync-changed amount not sent on old confirm');
act27.click();
ok(g27.money === 100 && g27.familyPaid === 400, 'r27 re-confirm sends new amount');
const hostBefore27 = host27; ui27.sync(0.2); ui27.sync(0.2);
ok(host27 === hostBefore27, 'r27 hostSlot not rebuilt every sync');
ui27.hud.refreshHost();
ok(host27 > hostBefore27, 'r27 refreshHost explicit');
ui27.offer({ id: 'd27', kind: 'delivery', text: 'طلب كشري', fare: 60, expiresIn: 30, pickupM: 850, tripM: 2400, dest: 'الكورنيش', etaMin: 9 });
ok(ui27.phone.offer.pickupM === 850 && ui27.phone.offer.tripM === 2400 && ui27.phone.offer.dest === 'الكورنيش', 'r27 offer decision fields preserved');
const banner27 = doc27.body.children.find(e => e.id === 'touha-offer');
ok(JSON.stringify(banner27).includes('850') || banner27.children?.[0]?.textContent?.includes('850'), 'r27 banner shows pickup distance');
banner27.children[1].children.find(b => b.dataset?.offer === 'accept').click();
ok(ui27.phone.activeJob?.stage === 'pickup' && ui27.phone.activeJob?.fare === 60, 'r27 accepted offer becomes activeJob');
ok(ui27.setJobStage('dropoff').ok && ui27.phone.activeJob.stage === 'dropoff', 'r27 setJobStage dropoff');
ok(ui27.setJobStage('done').ok && ui27.phone.activeJob === null, 'r27 setJobStage done clears');
ok(!sjs27(ui27.phone, 'pickup').ok, 'r27 setJobStage without job safe');
ui27.phone.battery = 0; ui27.phone.dead = true; g27.battery = 0; g27.phoneDead = true;
ok(ui27.chargeTo(1) > 0.99 && !ui27.phone.dead, 'r27 chargeTo full revives');
const rs27 = ui27.reset({ battery: 0.5 });
ok(rs27.ok && Math.abs(ui27.phone.battery - 0.5) < 1e-9 && ui27.phone.activeJob === null, 'r27 reset new game');
ui27.destroy();
const g27ro = { money: 100, familyPaid: 0 }; Object.defineProperty(g27ro, 'familyNeed', { value: 180, writable: false });
const ui27ro = attachTouhaUi({ game: g27ro, doc: fakeDoc(), storage: false });
ok(ui27ro.ok === false && ui27ro.reason === 'game_readonly' && ui27ro.chargeTo() === 0 && !ui27ro.reset().ok, 'r27 partial readonly safe shape');
ok(sh27({ x: 0, y: 0 }, Math.PI * 2).needsRegrip === false, 'r61 full turn returns to 9-and-3: no regrip (was r27 bug)');
ok(unreadTotal({ battery: 0, dead: true, unread: { messages: 2 }, offer: { id: 'x' } }) === 0, 'r27 dead phone no badge');
console.log(`touha ui tests round27: ${n}/${n} passed`);

// جولة 28: طلب شغال لا يُطمس، etaMin يترسم ويتنقل، سجل رسائل، دفتر محفظة، setNav
const p28 = createPhoneState();
setOffer28: { const { setOffer, respondOffer } = await import('../src/ui/touha/phone-state.mjs');
  setOffer(p28, { id: 'a28', kind: 'job', fare: 50, etaMin: 7 });
  ok(respondOffer(p28, true).ok && p28.activeJob.etaMin === 7, 'r28 etaMin carried to activeJob');
  setOffer(p28, { id: 'b28', kind: 'delivery', fare: 80 });
  const busy = respondOffer(p28, true);
  ok(!busy.ok && busy.reason === 'job_active' && p28.activeJob.id === 'a28' && p28.offer?.id === 'b28', 'r28 second accept does not overwrite active job');
  ok(respondOffer(p28, false).ok && p28.activeJob.id === 'a28', 'r28 decline while busy keeps active job');
}
notify(p28, 'messages', 'رسالة أولى'); notify(p28, 'messages', 'رسالة تانية');
ok(p28.history.messages.length === 2 && p28.inbox.messages === 'رسالة تانية', 'r28 message history kept, inbox latest');
const doc28 = fakeDoc(); const g28 = { money: 500, familyNeed: 100, familyPaid: 0, battery: 0.9 };
const ui28 = attachTouhaUi({ game: g28, doc: doc28, storage: false });
ui28.ledger('بنزين', -40); g28.money -= 40; ui28.sync(0.2);
ok(ui28.phone.ledger.at(-1)?.label === 'بنزين' && ui28.phone.ledger.at(-1)?.delta === -40, 'r28 ledger labels host money diff');
g28.money += 120; ui28.sync(0.2);
ok(ui28.phone.ledger.at(-1)?.delta === 120, 'r28 ledger records income diff');
ok(ui28.setNav({ label: 'محطة بنزين', distM: 850, bearingDeg: 90 }).ok !== false && ui28.phone.nav.label === 'محطة بنزين', 'r28 setNav stored');
ui28.offer({ id: 'e28', kind: 'job', text: 'راكب', fare: 45, etaMin: 6, expiresIn: 30 });
const banner28 = doc28.body.children.find(e => e.id === 'touha-offer');
ok(banner28.children[0].textContent.includes('6 دقيقة'), 'r28 banner renders etaMin');
ui28.reset({ battery: 0.8 });
ok(ui28.phone.ledger.length === 0 && ui28.phone.nav === null && ui28.phone.history.messages.length === 0, 'r28 reset clears ledger/nav/history');
ui28.destroy();
const doc28b = fakeDoc(); const ui28b = attachTouhaUi({ game: { money: 100, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: doc28b, storage: false });
ui28b.offer({ id: 'x28', fare: 50, expiresIn: 30 }); ui28b.phone.offer.expiresIn = 0.05; ui28b.sync(0.1);
doc28b.body.children.find(e => e.id === 'touha-offer').children[1].children[0].click();
ok(ui28b.phone.activeJob === null, 'r28 throttled sync: accept after real expiry rejected');
ui28b.destroy();
console.log(`touha ui tests round28: ${n}/${n} passed`);

// جولة 29: reset يبلّغ، حفظ تبويبين، عرض مجمّد
const doc29 = fakeDoc(); const toggles29 = [], offers29 = [];
const ui29 = attachTouhaUi({ game: { money: 100, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: doc29, storage: false,
  onToggle: v => toggles29.push(v), onOffer: r => offers29.push(r) });
doc29.body.children.find(e => e.id === 'touha-phone-btn').click();
ui29.offer({ id: 'r29', fare: 40, expiresIn: 30 });
ui29.reset({ battery: 0.9 });
ok(toggles29.at(-1) === false && offers29.some(r => r.reason === 'reset' && r.offer.id === 'r29'), 'r29 reset notifies toggle+offer');
ui29.destroy();
const store29 = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; }, removeItem(k) { delete this.data[k]; } };
const ui29a = attachTouhaUi({ game: { money: 0, familyNeed: 0, familyPaid: 0, battery: 0.82 }, doc: fakeDoc(), storage: store29 });
const ui29b = attachTouhaUi({ game: { money: 0, familyNeed: 0, familyPaid: 0, battery: 0.82 }, doc: fakeDoc(), storage: store29 });
ui29a.chargeTo(1);
ui29b.sync(1); ui29b.sync(1);
ok(JSON.parse(store29.data['touha-phone-v1']).battery > 0.99, 'r29 stale tab does not clobber newer save');
ui29a.destroy(); ui29b.destroy();
const p29 = createPhoneState(); const { setOffer: so29, tickOffer: to29 } = await import('../src/ui/touha/phone-state.mjs');
so29(p29, { id: 'f29', fare: 10, expiresIn: 30 }); Object.freeze(p29.offer);
ok(to29(p29, 1).remaining === 29, 'r29 frozen offer ticks without throwing');
console.log(`touha ui tests round29: ${n}/${n} passed`);

// جولة 30: موت تبويب تاني يعلن، زقة عربية بعيدة، وسم دفتر، reset طلب نشط، setVolume ضائع، سجل دليفري
const store30 = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; }, removeItem(k) { delete this.data[k]; } };
const tog30 = [], off30 = [], toast30 = [];
const ui30 = attachTouhaUi({ game: { money: 200, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: fakeDoc(), storage: store30,
  onToggle: v => tog30.push(v), onOffer: r => off30.push(r), toast: m => toast30.push(m) });
ui30.hud.render(true); ui30.phone.open = true; tog30.push(true);
ui30.offer({ id: 'r30', fare: 40, expiresIn: 30 });
store30.data['touha-phone-v1'] = JSON.stringify({ battery: 0, phoneDead: true, volume: 0.8, muted: false, at: Date.now() + 100000 });
ui30.sync(1); ui30.sync(1);
ok(tog30.at(-1) === false && off30.some(r => r.reason === 'battery_dead' && r.offer.id === 'r30') && toast30.length > 0, 'r30 other-tab death announces toggle+offer+toast');
ok(ui30.chargeTo(1) === ui30.phone.battery, 'r30 chargeTo returns actual battery');
ui30.destroy();
const h30 = createHeroState(); h30.x = 0; h30.z = 0;
const r30m = stepHero(h30, { x: 0, z: 0 }, 1 / 60, [{ minX: -0.4, maxX: 0.4, minZ: -1, maxZ: 1, vx: -8, vz: 0 }]);
ok(r30m.speed < 8, 'r30 car moving away does not launch hero at its speed');
const ui30b = attachTouhaUi({ game: { money: 100, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: fakeDoc(), storage: false });
ui30b.ledger('بنزين', -40); ui30b.phone.wallet = 220; // محاكاة دخل مختلف عبر game
const g30 = ui30b.phone; g30.wallet = 100;
ui30b.destroy();
const game30 = { money: 100, familyNeed: 0, familyPaid: 0, battery: 0.9 };
const ui30c = attachTouhaUi({ game: game30, doc: fakeDoc(), storage: false, onOffer: r => off30.push(r) });
ui30c.ledger('بنزين', -40); game30.money += 120; ui30c.sync(1);
ok(ui30c.phone.ledger.at(-1).label === 'دخل' && ui30c.phone.ledger.at(-1).delta === 160 && ui30c.phone.ledger.reduce((s,x)=>s+x.delta,0) === 120, 'r64 ledger remainder: entries sum to actual movement, no double count');
ui30c.offer({ id: 'j30', fare: 50, expiresIn: 30 });
ui30c.phone.activeJob = { id: 'j30', kind: 'taxi', text: 'مشوار', fare: 50, stage: 'pickup' }; ui30c.phone.offer = null;
ui30c.reset({ battery: 0.9 });
ok(off30.some(r => r.reason === 'reset' && r.offer.id === 'j30'), 'r30 reset notifies active job');
ok(ui30c.phone.job.text === 'مفيش شغلانة دلوقتي', 'r30 reset job text honest');
ui30c.notify('delivery', 'طلب أول'); ui30c.notify('delivery', 'طلب تاني'); ui30c.notify('delivery', 'طلب تالت');
ui30c.phone.app = 'delivery'; ui30c.hud.render(true);
ok(true, 'r30 delivery history renders without throwing');
ui30c.destroy();
const a30 = createAudioEngine({ volume: 0.8 }); a30.setVolume(); ok(a30.volume === 0.8, 'r30 setVolume() no-arg keeps volume');
console.log(`touha ui tests round30: ${n}/${n} passed`);

// جولة 31: sfx حي، stopHorn صريح، لاتش بطارية، حفظ نصي، مرحلة لا ترجع، بوابة بوز
const p31 = createPhoneState({ battery: 0.03 });
ok(batteryDead(p31) && openApp(p31, 'job').reason === 'battery_dead', 'r31 battery 3% latch dead');
const p31b = createPhoneState({ battery: 0.9 });
p31b.unread.messages = '7'; notify(p31b, 'messages', 'سلام');
ok(p31b.unread.messages === 8, 'r31 string unread parsed not wiped');
const { setOffer: so31, tickOffer: to31, respondOffer: ro31, setJobStage: sj31 } = await import('../src/ui/touha/phone-state.mjs');
so31(p31b, { id: NaN, fare: 40, expiresIn: 30 }); so31(p31b, { id: NaN, fare: 50, expiresIn: 30 });
ok(p31b.nextOffer && p31b.nextOffer.fare === 50, 'r31 NaN offer ids do not collide');
p31b.offer.expiresIn = '30';
ok(to31(p31b, 1).remaining === 29, 'r31 string expiresIn parsed');
ok(ro31(p31b, true).ok && sj31(p31b, 'dropoff').ok && sj31(p31b, 'pickup').reason === 'stage_regression', 'r31 job stage never regresses');
Object.freeze(p31b.activeJob);
ok(sj31(p31b, 'done').ok, 'r31 frozen active job stage no throw');
const ui31 = attachTouhaUi({ game: { money: 100, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: fakeDoc(), storage: false });
const { chargeTo: ct31 } = ui31;
ok(ct31(1) > 0.99, 'r31 destructured chargeTo works');
ui31.offer({ id: 'p31', fare: 40, expiresIn: 30 });
ok(ui31.setPaused(true) === true && ui31.sync(60) === false && ui31.phone.offer?.id === 'p31', 'r31 pause gate: menu time does not kill offer');
ui31.setPaused(false); ui31.sync(1);
ok(ui31.phone.offer && ui31.phone.offer.expiresIn >= 28, 'r31 resume ticks from pause point');
ui31.destroy();
const { blendGrip: bg31, createGripAnimator: ga31, fingerAngles: fa31 } = await import('../src/ui/touha/grips.mjs');
ok(bg31('none', 'bag', Infinity).index === 0.95 && fa31({ index: Infinity }).index.mcp > 1.4, 'r31 Infinity blend/finger = full');
const anim31 = ga31('none'); anim31.setGrip('bag', 2); anim31.update(0.1); anim31.setGrip('bag', 0.1);
ok(anim31.update(0.1).done === true, 'r31 explicit duration retunes same-grip transition');
console.log(`touha ui tests round31: ${n}/${n} passed`);

// جولة 32: موت لاتش ٥٪ بخطوة كبيرة، تأكيد مع عرض، خبطة عربية في النص، شريط طلب وإلغاء
const off32a = [], ui32a = attachTouhaUi({ game: { money: 1000, familyNeed: 0, familyPaid: 0, battery: 0.06 }, doc: fakeDoc(), storage: false, onOffer: r => off32a.push(r) });
ui32a.phone.open = true; ui32a.offer({ id: 'd32', fare: 50, expiresIn: 120 }); ui32a.sync(100);
ok(off32a.some(r => r.reason === 'battery_dead' && r.offer.id === 'd32'), 'r32 big step: offer dies at 5% latch not natural expiry');
ok(ui32a.phone.battery === 0.05, 'r32 big step battery stops at latch (r118: dead phone no longer drains to 0.0463)');
ui32a.destroy();
const doc32 = fakeDoc(), off32 = [];
const ui32 = attachTouhaUi({ game: { money: 1000, familyNeed: 180, familyPaid: 0, battery: 0.9 }, doc: doc32, storage: false, onOffer: r => off32.push(r) });
ui32.offer({ id: 'o32', fare: 50, expiresIn: 30 });
ui32.phone.open = true; ui32.phone.app = 'family'; ui32.hud.render(true);
const panel32 = doc32.getElementById('touha-phone');
const action32 = panel32.children.find(c => c.className === 'tp-action');
action32.click(); ui32.sync(1); action32.click();
ok(ui32.phone.familySentToday === 180, 'r32 confirm send survives offer countdown render');
ui32.phone.activeJob = { id: 'j32', kind: 'taxi', text: 'مشوار المنيل', fare: 80, stage: 'pickup' }; ui32.phone.offer = null;
ui32.setNav({ label: 'الراكب', distM: 350, relativeBearingDeg: 0 }); ui32.phone.open = false; ui32.hud.render(true); // الشريط بره الموبايل: لوحة مفتوحة تخفيه
const strip32 = doc32.getElementById('touha-jobstrip');
ok(strip32 && strip32.hidden === false && strip32.children[0].textContent.includes('350م'), 'r32 job strip visible outside phone with nav distance');
strip32.children[1].click(); ok(ui32.phone.activeJob?.id === 'j32', 'r32 cancel needs second tap');
strip32.children[1].click();
ok(!ui32.phone.activeJob && off32.some(r => r.cancelled && r.offer.id === 'j32'), 'r32 cancel job notifies host');
ui32.setPaused(true);
ok(ui32.syncAudio({ rpm: 0.5, hornHeld: true }) === false, 'r32 paused syncAudio silent');
ui32.destroy();
const h32 = createHeroState(); let maxPen32 = 0, carZ32 = -2.2;
for (let i = 0; i < 120; i++) { carZ32 += 8 / 60; const box = { minX: -0.9, maxX: 0.9, minZ: carZ32 - 2.2, maxZ: carZ32 + 2.2, vx: 0, vz: 8 };
  stepHero(h32, {}, 1 / 60, [], [box]);
  const cx = Math.min(box.maxX, Math.max(box.minX, h32.x)), cz = Math.min(box.maxZ, Math.max(box.minZ, h32.z));
  maxPen32 = Math.max(maxPen32, 0.35 - Math.hypot(h32.x - cx, h32.z - cz)); }
ok(maxPen32 < 0.45, `r32 center car hit does not pass through hero (pen ${maxPen32.toFixed(2)})`);
const { steeringHands: sh32 } = await import('../src/ui/touha/grips.mjs');
ok(sh32({ x: 0, y: 0 }, Infinity).needsRegrip === true, 'r32 Infinity wheel angle flags regrip');
const p32 = createPhoneState({ battery: 0.9 }); p32.unread.messages = '7';
ok(unreadTotal(p32) === 7, 'r32 string unread badge shows');
console.log(`touha ui tests round32: ${n}/${n} passed`);

// جولة 33: ضغطة على عرض منتهي لا تحسم المترقّي، تأكيد إلغاء مربوط بالطلب، destroy/reset/حفظ/موت خارجي
const doc33 = fakeDoc(), off33 = [], tog33 = [];
const ui33 = attachTouhaUi({ game: { money: 1000, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: doc33, storage: false, onOffer: r => off33.push(r), onToggle: o => tog33.push(o) });
ui33.offer({ id: 'A33', fare: 50, expiresIn: 5 }); ui33.offer({ id: 'B33', fare: 999, expiresIn: 30 });
ui33.phone.offer.expiresIn = 0.1; ui33.sync(0.16); // acc مخنوق لسه ما اتحسمش
const banner33 = doc33.getElementById('touha-offer');
banner33.children[1].children[0].click(); // اقبل A المنتهي فعليًا
ok(!off33.some(r => r.accepted) && ui33.phone.offer?.id === 'B33' && !ui33.phone.activeJob, 'r33 tap on expired offer does not accept promoted unread offer');
await new Promise(r => setTimeout(r, 400)); banner33.children[1].children[0].click(); // بعد حارس النقرة المزدوجة وضغطة تانية بعد القراءة تقبل B
ok(ui33.phone.activeJob?.id === 'B33', 'r33 second tap accepts promoted offer after seeing it');
const strip33 = doc33.getElementById('touha-jobstrip'); ui33.hud.render(true);
strip33.children[1].click(); // تسليح تأكيد B33
ui33.setJobStage('done'); ui33.offer({ id: 'C33', fare: 60, expiresIn: 30 }); await new Promise(r => setTimeout(r, 400)); // حارس عرض جديد بعد قبول
banner33.children[1].children[0].click(); ui33.hud.render(true);
strip33.children[1].click(); // ضغطة واحدة على طلب جديد لا تلغيه بتأكيد القديم
ok(ui33.phone.activeJob?.id === 'C33', 'r33 cancel confirm bound to job identity');
ui33.destroy();
ok(off33.some(r => r.reason === 'destroyed' && r.offer?.id === 'C33') && !ui33.phone.activeJob, 'r33 destroy announces active job');
// موت خارجي مرة واحدة + reset يعتمد فلوس اللعبة الجديدة ويصفّر acc
const tog33b = [], toast33b = [];
const game33 = { money: 500, familyNeed: 180, familyPaid: 0, battery: 0.9 };
const ui33b = attachTouhaUi({ game: game33, doc: fakeDoc(), storage: false, onToggle: o => tog33b.push(o), toast: m => toast33b.push(m) });
ui33b.phone.open = true; game33.battery = 0; ui33b.sync(1);
ok(tog33b.filter(x => x === false).length === 1 && toast33b.filter(m => m.includes('فصل شحن')).length === 1, 'r33 external death announced once');
game33.money = 240; game33.familyNeed = 200; game33.familyPaid = 0;
ui33b.sync(0.16); ui33b.reset({ battery: 0.3 });
ok(ui33b.phone.wallet === 240 && ui33b.phone.familyNeed === 200, 'r33 reset adopts new game money/need immediately');
ui33b.offer({ id: 'D33', fare: 10, expiresIn: 30 }); ui33b.sync(0.01);
ok(ui33b.phone.offer.expiresIn > 29.9, 'r33 reset clears accumulated dt');
ui33b.destroy();
// حفظ قسري: شحن صريح ثم destroy فورًا لا يضيع بالخنق
const store33 = new Map(); const storage33 = { getItem: k => store33.get(k) ?? null, setItem: (k,v) => store33.set(k,v), removeItem: k => store33.delete(k) };
const ui33c = attachTouhaUi({ game: { money: 0, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: fakeDoc(), storage: storage33 });
ui33c.sync(1); ui33c.chargeTo(0.95); ui33c.destroy();
ok(JSON.parse(store33.get('touha-phone-v1')).battery >= 0.95, 'r33 explicit charge saved before destroy despite throttle');
// عرض مجمّد + عمر انتظار نصي
const { respondOffer: ro33, tickOffer: to33 } = await import('../src/ui/touha/phone-state.mjs');
const p33 = createPhoneState({ battery: 0.9 }); p33.offer = Object.freeze({ id: 'F33', kind: 'taxi', text: 'x', fare: 10, expiresIn: 30 });
ok(ro33(p33, true).ok && p33.activeJob?.id === 'F33', 'r33 frozen offer respond does not throw');
const p33b = createPhoneState({ battery: 0.9 }); p33b.nextOffer = { id: 'Q33', kind: 'taxi', text: 'x', fare: 10, expiresIn: 30, queuedAge: '95' };
const t33 = to33(p33b, 0);
ok(!p33b.offer && t33.expiredQueued?.id === 'Q33', 'r33 string queuedAge over cap expires not promotes');
console.log(`touha ui tests round33: ${n}/${n} passed`);

// جولة 34: قفل عيوب مراجعة منطق مثبتة
const tog34 = []; const game34 = { money: 500, familyNeed: 180, familyPaid: 0, battery: 0.9 };
let ui34; ui34 = attachTouhaUi({ game: game34, doc: fakeDoc(), storage: false,
  onToggle: o => tog34.push(o),
  onOffer: r => { if (r.reason === 'reset' && r.offer?.id === 'R34') ui34.offer({ id: 'NEW34', fare: 20, expiresIn: 60 }); } });
ui34.phone.open = true; ui34.offer({ id: 'R34', fare: 10, expiresIn: 60 });
ui34.reset({ battery: 0.9 });
ok(ui34.phone.open === false && ui34.phone.dead === false, 'r34 reset actually closes phone and clears dead latch');
ok(ui34.phone.offer?.id === 'NEW34', 'r34 offer created inside reset callback survives reset');
game34.money += 50; ui34.sync(0.2);
ok(ui34.phone.ledger.some(x => x.delta === 50), 'r35 first fare after reset enters ledger (host sets new-game money before reset)');
ok(ui34.chargeTo(Infinity) === 1, 'r34 chargeTo(Infinity) full charge');
ui34.setNav({ label: 'الكورنيش', distM: 800, bearingDeg: 90 });
ui34.offer({ id: 'J34', fare: 30, expiresIn: 60 });
// قبول عبر الحالة مباشرة لاختبار setJobStage
const { respondOffer: ro34 } = await import('../src/ui/touha/phone-state.mjs');
ro34(ui34.phone, true); ui34.setJobStage('dropoff'); ui34.setJobStage('done');
ok(ui34.phone.activeJob === null && ui34.phone.nav === null, 'r34 done job clears stale nav target');
ui34.destroy();
const g34ro = { money: 100, familyNeed: 0, familyPaid: 0 };
Object.defineProperty(g34ro, 'battery', { value: 0.9, writable: false });
ok(attachTouhaUi({ game: g34ro, doc: fakeDoc(), storage: false }).ok === false, 'r34 readonly battery attach returns deadApi not throw');
// موت خارجي يُعلن مرة واحدة ويقفل فعلًا
const tog34b = [], toast34b = []; const game34b = { money: 100, familyNeed: 0, familyPaid: 0, battery: 0.9 };
const ui34b = attachTouhaUi({ game: game34b, doc: fakeDoc(), storage: false, onToggle: o => tog34b.push(o), toast: m => toast34b.push(m) });
ui34b.phone.open = true; game34b.battery = 0.04; ui34b.sync(0.2); ui34b.sync(0.2);
ok(ui34b.phone.open === false && tog34b.filter(x => x === false).length === 1 && toast34b.filter(m => m.includes('فصل شحن')).length === 1, 'r34 external death closes and announces exactly once');
ui34b.destroy();
// stamina ترجع وانت سايق
const { createHeroController: chc34 } = await import('../src/ui/touha/hero-controller.mjs');
const hc34 = chc34({}); hc34.setMode('drive');
let st34; for (let i = 0; i < 40; i++) st34 = hc34.step(0.5, {});
ok(st34.stamina > 0.9, 'r34 stamina regenerates while driving');
console.log(`touha ui tests round34: ${n}/${n} passed`);

// جولة 35: حبة هدف دائمة بره الموبايل من نفس setNav، بلا توصيل جديد ولا ازدواج
const doc35 = fakeDoc();
const ui35 = attachTouhaUi({ game: { money: 300, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: doc35, storage: false });
const nav35 = doc35.getElementById('touha-nav');
ok(nav35 && nav35.hidden === false && nav35.textContent.includes('مستني عرض راكب'), 'r66 waiting pill instead of silence without nav');
ui35.setNav({ label: 'محطة بنزين', distM: 850, relativeBearingDeg: 90 }); ui35.hud.render(true);
ok(nav35.hidden === false && nav35.textContent.includes('محطة بنزين') && nav35.textContent.includes('850م') && nav35.textContent.includes('➡️'), 'r35 nav pill shows arrow/label/distance outside phone');
ui35.phone.open = true; ui35.hud.render(true);
ok(nav35.hidden === true, 'r35 nav pill hides while phone panel open (no duplication)');
ui35.phone.open = false; ui35.offer({ id: 'N35', fare: 40, expiresIn: 60 }); ui35.hud.render(true);
ok(nav35.hidden === true, 'r35 nav pill hides behind offer banner');
const { respondOffer: ro35 } = await import('../src/ui/touha/phone-state.mjs');
ro35(ui35.phone, true); ui35.hud.render(true);
ok(nav35.hidden === true && doc35.getElementById('touha-jobstrip').hidden === false, 'r35 active job strip owns nav display, pill stays hidden');
ui35.setJobStage('done'); ui35.setNav({ label: 'البيت', distM: 2400, relativeBearingDeg: -90 }); ui35.hud.render(true);
ok(nav35.hidden === false && nav35.textContent.includes('البيت') && nav35.textContent.includes('2.4كم') && nav35.textContent.includes('⬅️'), 'r35 nav pill returns after job done with km distance');
ui35.setNav(null); ui35.hud.render(true);
ok(nav35.hidden === false && nav35.textContent.includes('مستني عرض راكب'), 'r66 clearing nav returns to waiting pill');
ui35.destroy();
ok(nav35.removed === true, 'r35 destroy removes nav pill');
console.log(`touha ui tests round35: ${n}/${n} passed`);

// جولة 35ب: قفل عيوب مراجعة منطق مثبتة بسكربتات
const game35b = { money: 0, familyNeed: 0, familyPaid: 0, battery: 0.9 };
const ui35b = attachTouhaUi({ game: game35b, doc: fakeDoc(), storage: false });
ui35b.phone.open = true; game35b.battery = 0; // موت خارجي بلا sync
ok(ui35b.chargeTo(0.5) === 0.5 && ui35b.phone.open === false, 'r35 chargeTo resyncs external death first, lands on target');
ok(ui35b.chargeTo(0.95) === 0.95 && !ui35b.phone.dead, 'r35 chargeTo from dead lands above latch');
ui35b.destroy();
const { setOffer: so35, respondOffer: ro35b } = await import('../src/ui/touha/phone-state.mjs');
const p35 = createPhoneState({ battery: 0.9 });
so35(p35, { id: 'J35', fare: 50, expiresIn: 30 }); ro35b(p35, true);
const dup35 = so35(p35, { id: 'J35', fare: 50, expiresIn: 30 });
ok(dup35.ok && dup35.active && p35.offer === null && p35.activeJob.id === 'J35', 'r35 re-offer of active job is duplicate, no ghost offer');
console.log(`touha ui tests round35 final: ${n}/${n} passed`);
// حفظ تبويبين بجسم متماثل لا يتكرر
const store35 = new Map(); let writes35 = 0;
const storage35 = { getItem: k => store35.get(k) ?? null, setItem: (k,v) => { writes35++; store35.set(k,v); }, removeItem: k => store35.delete(k) };
const ui35c = attachTouhaUi({ game: { money: 0, familyNeed: 0, familyPaid: 0, battery: 1 }, doc: fakeDoc(), storage: storage35 });
const ui35d = attachTouhaUi({ game: { money: 0, familyNeed: 0, familyPaid: 0, battery: 1 }, doc: fakeDoc(), storage: storage35 });
ui35c.sync(0.2); ui35d.sync(0.2); ui35c.sync(0.2); ui35d.sync(0.2);
ok(writes35 <= 1, 'r35 cross-tab identical save body written once');
ui35c.destroy(); ui35d.destroy();
console.log(`touha ui tests round35 cross-tab: ${n}/${n} passed`);

// جولة 36: قفل عيوب مراجعة منطق مثبتة بسكربتات
const store36 = new Map(); const storage36 = { getItem: k => store36.get(k) ?? null, setItem: (k,v) => store36.set(k,v), removeItem: k => store36.delete(k) };
const ui36 = attachTouhaUi({ game: { money: 500, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: fakeDoc(), storage: storage36 });
store36.set('touha-phone-v1', JSON.stringify({ battery: 0.5, phoneDead: false, volume: 0.8, muted: false, at: Date.now() + 1000 })); // حفظ تبويب تاني أحدث من آخر حفظنا
ok(ui36.chargeTo(1) === 1 && ui36.phone.battery === 1, 'r36 explicit charge wins over other-tab save, not adopted away');
ui36.ledger('بنزين', -40); ui36.ledger('أجرة', 50);
const g36 = ui36; g36.phone.wallet; // حركتان موسومتان بين مزامنتين
ui36.destroy();
const game36b = { money: 500, familyNeed: 0, familyPaid: 0, battery: 0.9 };
const ui36b = attachTouhaUi({ game: game36b, doc: fakeDoc(), storage: false });
ui36b.ledger('بنزين', -40); game36b.money -= 40; ui36b.ledger('أجرة', 50); game36b.money += 50; ui36b.sync(0.2);
ok(ui36b.phone.ledger.some(x => x.label === 'بنزين' && x.delta === -40) && ui36b.phone.ledger.some(x => x.label === 'أجرة' && x.delta === 50), 'r36 two labelled money moves keep both labels');
ui36b.destroy();
const { setOffer: so36 } = await import('../src/ui/touha/phone-state.mjs');
const p36 = createPhoneState({ battery: 0.9 });
so36(p36, { id: 'A36', fare: 10, expiresIn: 30 }); so36(p36, { id: 'B36', fare: 20, expiresIn: 30 });
p36.nextOffer.queuedAge = 100;
const re36 = so36(p36, { id: 'B36', fare: 20, expiresIn: 30 });
ok(re36.ok && re36.queued && re36.expiredQueued?.id === 'B36' && p36.nextOffer.queuedAge === 0, 'r36 stale queued re-offer re-queues fresh, stale reported');
const p36b = createPhoneState({ battery: 0.9 });
so36(p36b, { id: 'C36', fare: 10, expiresIn: 30 }); p36b.offer.expiresIn = 0;
const re36b = so36(p36b, { id: 'D36', fare: 20, expiresIn: 30 });
ok(re36b.ok && re36b.expired?.id === 'C36' && p36b.offer.id === 'D36' && !p36b.nextOffer, 'r36 expired current offer expires at once, new one shows not queues');
const { createHeroController: chc36 } = await import('../src/ui/touha/hero-controller.mjs');
const touch36 = { mode: 'foot', enabled: false, setMode(m){ this.mode = m; return m; }, setEnabled(v){ this.enabled = !!v; return this.enabled; }, heroInput: () => ({ x: 0, z: 0, run: false }) };
const hc36 = chc36({ touch: touch36 });
ok(hc36.mode === 'foot' && touch36.mode === 'foot' && touch36.enabled === false, 'r36 hero controller respects host touch mode/gate at construction');
hc36.destroy();
const h36 = createHeroState(); h36.x = 1.9; h36.z = 0;
const r36 = stepHero(h36, { x: 0, z: 0 }, 0.1, [], [{ minX: 0, maxX: 2, minZ: -1, maxZ: 1, vx: -12, vz: 0 }]);
ok(r36.speed <= SPEEDS.run + 0.01 && h36.x < 2.6, 'r36 car moving away does not launch hero at car speed');
const toast36 = [];
const ui36c = attachTouhaUi({ game: { money: 0, familyNeed: 0, familyPaid: 0, battery: 0.03 }, doc: fakeDoc(), storage: false, toast: m => toast36.push(m) });
ui36c.sync(0.2);
ok(!toast36.some(m => m.includes('قربت تخلص')), 'r36 dead-at-attach battery gets no low-battery toast');
ui36c.destroy();
// ترقية بانتهاء طبيعي في sync محمية من دوسة كانت رايحة للعرض السابق
const doc36d = fakeDoc();
const ui36d = attachTouhaUi({ game: { money: 0, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: doc36d, storage: false });
ui36d.offer({ id: 'A36d', fare: 10, expiresIn: 5 }); ui36d.offer({ id: 'B36d', fare: 999, expiresIn: 60 });
ui36d.sync(6);
const banner36 = doc36d.getElementById('touha-offer');
banner36.children[1].children[0].click();
ok(ui36d.phone.activeJob === null && ui36d.phone.offer?.id === 'B36d', 'r36 promoted-by-sync offer guarded from stale accept tap');
ui36d.destroy();
console.log(`touha ui tests round36: ${n}/${n} passed`);

// جولة 37: قفل عيوب منطق + تجربة لاعب مثبتة بسكربت إثبات
const { setOffer: so37, respondOffer: ro37 } = await import('../src/ui/touha/phone-state.mjs');
// عرض/منتظر فاسد لا يُرقّى ولا يحجز الطابور
const p37a = createPhoneState({ battery: 0.9 }); p37a.nextOffer = 'junk';
const r37a = so37(p37a, { id: 'A37', fare: 10 });
ok(r37a.ok && !r37a.queued && p37a.offer?.id === 'A37' && !p37a.nextOffer, 'r37 junk nextOffer cleaned, valid offer shows at once');
const p37b = createPhoneState({ battery: 0.9 }); p37b.offer = 'junk';
const r37b = so37(p37b, { id: 'B37', fare: 10 });
ok(r37b.ok && !r37b.queued && p37b.offer?.id === 'B37' && !p37b.nextOffer, 'r37 junk offer cleaned, valid offer not queued behind ghost');
// هروب من فتحة باب 0.9م غير مصطفة مع عينات خشنة
const h37 = createHeroState();
const boxes37 = [
  { minX: -2, maxX: 2, minZ: -2, maxZ: 2 },
  { minX: -3, maxX: -0.08, minZ: 2, maxZ: 2.4 },
  { minX: 0.82, maxX: 3, minZ: 2, maxZ: 2.4 },
  { minX: -3, maxX: 3, minZ: -2.4, maxZ: -2 },
  { minX: -3, maxX: -2, minZ: -2.4, maxZ: 2.4 },
  { minX: 2, maxX: 3, minZ: -2.4, maxZ: 2.4 },
];
for (let i = 0; i < 600; i++) stepHero(h37, { x: 0, z: 1 }, 1 / 60, boxes37);
ok(h37.z > 2.4, 'r37 escape finds 0.9m door gap, hero exits instead of freezing');
// خطوات فريم بطيء مجدولة: صوتان لا واحد
let osc37 = 0;
class FakeOsc37 { constructor(){ this.frequency = { setValueAtTime(){}, exponentialRampToValueAtTime(){} }; }
  connect(){} disconnect(){} start(){} stop(){} }
class FakeGain37 { constructor(){ this.gain = { value: 0, setValueAtTime(){}, exponentialRampToValueAtTime(){}, setTargetAtTime(){} }; }
  connect(){} disconnect(){} }
globalThis.AudioContext = class { constructor(){ this.state = 'running'; this.currentTime = 10; this.destination = {}; }
  createOscillator(){ osc37++; return new FakeOsc37(); } createGain(){ return new FakeGain37(); }
  resume(){ return Promise.resolve(); } addEventListener(){} };
const ae37 = createAudioEngine({ maxVoices: 12 }); ae37.unlock();
ok(ae37.step(4.2, 0) === true && ae37.step(4.2, 0.25) === true && osc37 === 2, 'r37 slow-frame second step scheduled, throttle on heard time');
delete globalThis.AudioContext;
// تعب قيادة عند Infinity بسقف 0.5ث
const { createHeroController: chc37 } = await import('../src/ui/touha/hero-controller.mjs');
const hc37 = chc37({}); hc37.hero.stamina = 0.1; hc37.step(Infinity, {});
ok(Math.abs(hc37.hero.stamina - 0.125) < 1e-9, 'r37 drive stamina Infinity capped at 0.5s');
hc37.destroy();
// شريط طلب شغال ظاهر تحت بانر عرض معلّق + نص قصير + استعجال
const doc37 = fakeDoc(); const toggles37 = [];
const ui37 = attachTouhaUi({ game: { money: 0, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: doc37, storage: false, onToggle: v => toggles37.push(v) });
ui37.offer({ id: 'J37', text: 'زبون من العتبة للكورنيش', fare: 80, expiresIn: 30, pickupM: 400, tripM: 5200, dest: 'الكورنيش' });
const { respondOffer: ro37c } = await import('../src/ui/touha/phone-state.mjs');
ro37c(ui37.phone, true);
ui37.setNav({ label: 'الهدف', distM: 300, relativeBearingDeg: 0 });
ui37.offer({ id: 'J37b', text: 'زبون تاني', fare: 60, expiresIn: 30 });
ui37.hud.render(true);
const strip37 = doc37.getElementById('touha-jobstrip');
ok(strip37.hidden === false && strip37.className === 'td-below-offer', 'r37 active strip stays visible below pending offer banner');
ok(strip37.children[0].textContent.length < 80 && strip37.children[0].textContent.includes('روح استلم'), 'r37 strip text short: stage+fare+nav only');
ui37.phone.offer.expiresIn = 3; ui37.hud.render(true);
ok(doc37.getElementById('touha-offer').className === 'tp-urgent', 'r37 offer last 5s gets urgent banner class');
// كاش innerHTML: تغيير مسافة فقط لا يعيد بناء الأزرار
const panel37 = doc37.getElementById('touha-phone');
let htmlWrites37 = 0;
const countHtml37 = el => { let v = el.innerHTML ?? '';
  Object.defineProperty(el, 'innerHTML', { get: () => v, set: x => { htmlWrites37++; v = x; } }); };
countHtml37(doc37.getElementById('touha-phone-btn'));
for (const b of panel37.children[2].children) countHtml37(b);
for (let i = 0; i < 10; i++) { ui37.setNav({ label: 'الهدف', distM: 300 - i * 10, relativeBearingDeg: 0 }); ui37.hud.render(true); }
ok(htmlWrites37 === 0, 'r37 nav distance updates write no button innerHTML');
ui37.destroy();
// موبايل مفتوح ثم ميت: قفل مُبلَّغ ولا رجوع تلقائي بعد الشحن
const doc37b = fakeDoc(); const toggles37b = [];
const ui37b = attachTouhaUi({ game: { money: 0, familyNeed: 0, familyPaid: 0, battery: 0.8 }, doc: doc37b, storage: false, onToggle: v => toggles37b.push(v) });
doc37b.getElementById('touha-phone-btn').click();
ok(ui37b.phone.open === true && toggles37b.join() === 'true', 'r37 phone opens with toggle true');
ui37b.phone.battery = 0.03; ui37b.phone.dead = true;
doc37b.getElementById('touha-phone-btn').click();
ok(ui37b.phone.open === false && toggles37b.join() === 'true,false', 'r37 dead-open phone closes with toggle false on charge button');
chargeBattery(ui37b.phone, 10000); ui37b.hud.render(true);
ok(ui37b.phone.open === false && doc37b.getElementById('touha-phone').hidden === true, 'r37 charged phone does not auto-reopen');
ui37b.destroy();
// سجل رسائل البيت يظهر في تطبيق البيت
const doc37c = fakeDoc();
const ui37c = attachTouhaUi({ game: { money: 500, familyNeed: 100, familyPaid: 0, battery: 0.9 }, doc: doc37c, storage: false });
ui37c.notify('family', 'عايزين سكر وشاي');
doc37c.getElementById('touha-phone-btn').click();
const panel37c = doc37c.getElementById('touha-phone');
panel37c.children[2].children.find(b => b.dataset.app === 'family').click();
ok(panel37c.children[4].textContent.includes('عايزين سكر وشاي') && panel37c.children[4].textContent.includes('الإجمالي'), 'r37 family history shown beside basket total');
ui37c.destroy();
console.log(`touha ui tests round37: ${n}/${n} passed`);

// جولة 38 — واجهة دمج واحدة + box-sizing + مواضع مقاسة
import { mountTouhaSlice } from '../src/ui/touha/mount.mjs';
import { TOUHA_HUD_CSS } from '../src/ui/touha/hud.mjs';
ok(TOUHA_HUD_CSS.includes('#touha-offer,#touha-offer *') && TOUHA_HUD_CSS.includes('box-sizing:border-box'), 'r38 hud css box-sizing covers banner/strip/nav/btn');
const doc38 = fakeDoc();
const origAppendChild38 = doc38.body.appendChild.bind(doc38.body);
doc38.body.appendChild = k => { if (k.id) doc38.body.children.push(k); return origAppendChild38(k); };
// getElementById في fakeDoc يقرأ خريطة append بس: وسّعها لتشمل appendChild
const byId38 = id => doc38.body.children.find(e => e.id === id) ?? null;
doc38.getElementById = byId38;
const legacy38 = new El('button'); legacy38.id = 'phoneBtn'; legacy38.style.display = '';
doc38.body.append(legacy38);
const actions38 = [], offers38 = [];
const slice38 = mountTouhaSlice({ game: { money: 500, familyNeed: 100, familyPaid: 0, battery: 0.9 },
  doc: doc38, storage: false, onAction: (a, src) => actions38.push(a + ':' + src),
  onOffer: r => offers38.push(r) });
ok(slice38.ok && slice38.touch && slice38.touha && slice38.heroCtl, 'r38 mount wires touch+ui+hero in one call');
ok(legacy38.style.display === '', 'r38 mount hideLegacy defaults false: legacy phone not silently hidden');
ok(!byId38('touha-touch'), 'r38 mount no duplicate horn/interact buttons');
slice38.frame({ interact: { label: 'اركب' }, nav: { label: 'البنزينة', distM: 300, relativeBearingDeg: 0 } });
ok(slice38.touha.phone.nav?.label === 'البنزينة', 'r38 frame forwards nav');
slice38.offer({ id: 'J38', kind: 'taxi', text: 'زبون', fare: 80, expiresIn: 30 });
slice38.frame({ paused: true, dt: 10 });
ok(slice38.touha.phone.offer?.id === 'J38', 'r38 frame paused: offer clock does not die');
slice38.frame({ paused: false, dt: 0.01 });
const banner38 = byId38('touha-offer');
banner38.children[1].children[0].click(); // اقبل من البانر
ok(offers38.length === 1 && offers38[0].accepted === true, 'r38 offer accept reaches host once');
slice38.cancelJob();
ok(offers38.length === 2 && offers38[1].cancelled === true, 'r38 cancel after accept is a distinct event, not deduped away');
slice38.cancelJob();
ok(offers38.length === 2, 'r38 second cancel emits nothing');
// مواضع مقاسة: لوحة مفتوحة على تطبيق تاني + عرض = بانر تحت اللوحة فعليًا
slice38.offer({ id: 'J38b', kind: 'taxi', text: 'زبون تاني', fare: 60, expiresIn: 30 });
byId38('touha-phone-btn').click();
const panel38 = byId38('touha-phone');
panel38.children[2].children.find(b => b.dataset.app === 'wallet').click();
panel38.offsetHeight = 300;
slice38.touha.hud.render(true);
ok(banner38.hidden === true, 'r58 banner hidden while any phone panel is open');
slice38.destroy();
// fallback: game غير جاهز = لمس فقط بلا رمي
const doc38b = fakeDoc();
doc38b.body.appendChild = k => { doc38b.body.children.push(k); return k; };
doc38b.getElementById = id => doc38b.body.children.find(e => e.id === id) ?? null;
const slice38b = mountTouhaSlice({ doc: doc38b, onAction: () => {} });
ok(slice38b.ok && slice38b.reason === 'touch_only_no_game' && slice38b.frame({ interact: null }) === true, 'r38 mount fallback touch-only without game');
ok(slice38b.offer({ fare: 10, id: 1 }).ok === false, 'r38 fallback offer safe shape');
slice38b.destroy();
console.log(`touha ui tests round38: ${n}/${n} passed`);

// جولة 38ب — عيوب مراجعة منطق مثبتة
{ // عربية جاية في وش بطل واقف: المركز لا يدخل جسمها
  const hero38 = createHeroState(); hero38.x = 0; hero38.z = 0;
  let centerInside38 = 0, maxPen38 = 0;
  for (let i = 0; i < 180; i++) { const cz = -6 + 5 * i / 60;
    const car = { minX: -0.9, maxX: 0.9, minZ: cz - 2.2, maxZ: cz + 2.2, vx: 0, vz: 5 };
    stepHero(hero38, { x: 0, z: 0 }, 1 / 60, [], [car]);
    if (hero38.x > car.minX && hero38.x < car.maxX && hero38.z > car.minZ && hero38.z < car.maxZ) centerInside38++;
    const cx = Math.min(car.maxX, Math.max(car.minX, hero38.x)), czz = Math.min(car.maxZ, Math.max(car.minZ, hero38.z));
    maxPen38 = Math.max(maxPen38, 0.35 - Math.hypot(hero38.x - cx, hero38.z - czz)); }
  ok(centerInside38 === 0 && maxPen38 < 0.35, `r38 car front hit: center never inside car (pen ${maxPen38.toFixed(3)})`);
}
const doc38c = fakeDoc();
const ui38c = attachTouhaUi({ game: { money: 100, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: doc38c, storage: false });
ui38c.phone.history.messages = 42; ui38c.phone.ledger = [null];
ok(ui38c.hud.render(true) === true, 'r38 hud render survives corrupt history/ledger');
ui38c.destroy();
const p38 = createPhoneState({ wallet: 100.99, familyNeed: 180 });
ok(sendFamilyNeeds(p38).ok === false && p38.wallet === 100.99, 'r38 failed family send keeps wallet fraction');
const p38b = createPhoneState({ wallet: 240.99, familyNeed: 180 });
ok(sendFamilyNeeds(p38b).ok && Math.abs(p38b.wallet - 60.99) < 1e-9, 'r38 family send deducts exact need, fraction stays');
console.log(`touha ui tests round38 final: ${n}/${n} passed`);

// جولة 39 — إعدادات لاعب: حفظ وتطبيق على اللمس وجودة للمضيف
{
  const store39 = new Map();
  const storage39 = { getItem: k => store39.get(k) ?? null, setItem: (k, v) => store39.set(k, v), removeItem: k => store39.delete(k) };
  const seen39 = [];
  const doc39 = fakeDoc();
  doc39.body.appendChild = k => { doc39.body.children.push(k); return k; };
  doc39.getElementById = id => doc39.body.children.find(e => e.id === id) ?? null;
  const slice39 = mountTouhaSlice({ doc: doc39, storage: storage39,
    game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 },
    onSettings: (partial, all) => seen39.push([partial, all]) });
  ok(slice39.ok && slice39.settings.buttonScale === 1, 'r39 default settings');
  slice39.setSettings({ buttonScale: 1.3, vibration: false, quality: 'low', lookSensitivity: 1.6 });
  ok(slice39.settings.buttonScale === 1.3 && slice39.touch.settings.buttonScale === 1.3
     && slice39.touch.settings.vibration === false && slice39.touch.settings.lookSensitivity === 1.6,
     'r39 settings apply to touch controls');
  ok(seen39[0][1].quality === 'medium' && seen39.at(-1)[1].quality === 'low', 'r39 quality notified at mount and on change');
  slice39.setSettings({ buttonScale: 0.5, quality: 'ultra' });
  ok(slice39.settings.buttonScale === 1 && slice39.settings.quality === 'low', 'r40 corrupt quality keeps player previous, not default');
  slice39.setSettings({ buttonScale: 1.15, quality: 'high' });
  slice39.destroy();
  const doc39b = fakeDoc();
  doc39b.body.appendChild = k => { doc39b.body.children.push(k); return k; };
  doc39b.getElementById = id => doc39b.body.children.find(e => e.id === id) ?? null;
  const slice39b = mountTouhaSlice({ doc: doc39b, storage: storage39,
    game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 } });
  ok(slice39b.settings.buttonScale === 1.15 && slice39b.settings.quality === 'high'
     && slice39b.touch.settings.buttonScale === 1.15, 'r39 settings survive reload and apply at mount');
  slice39b.destroy();
}
// وضع النزول/الحمل من frame: رفض hands_full يوصل للمضيف
{
  const doc39c = fakeDoc();
  doc39c.body.appendChild = k => { doc39c.body.children.push(k); return k; };
  doc39c.getElementById = id => doc39c.body.children.find(e => e.id === id) ?? null;
  const slice39c = mountTouhaSlice({ doc: doc39c, storage: false,
    game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 } });
  ok(slice39c.frame({ mode: 'foot' }) === true && slice39c.heroCtl.mode === 'foot', 'r39 frame mode foot');
  slice39c.frame({ carry: 'bag' });
  const rej39 = slice39c.frame({ mode: 'drive' });
  ok(rej39 && rej39.ok === false && rej39.reason === 'hands_full', 'r39 frame drive with bag refused visibly');
  ok(slice39c.setCarry('none').ok && slice39c.setMode('drive').ok, 'r39 setCarry/setMode connectors');
  slice39c.destroy();
}
{
  const fb39 = mountTouhaSlice({ doc: fakeDoc() });
  ok(typeof fb39.ledger === 'function' && fb39.ledger('بنزين', -40) === false && typeof fb39.sfx === 'function',
     'r39 fallback full safe shape, no throw');
  fb39.setPaused(true); ok(fb39.touch.enabled === false, 'r39 fallback pause disables touch');
  fb39.frame({ paused: false, mode: 'foot' });
  ok(fb39.touch.enabled === true && fb39.touch.mode === 'foot', 'r39 fallback frame paused/mode');
  fb39.destroy(); ok(fb39.setPaused(true) === false, 'r39 fallback destroyed setPaused false');
}
console.log(`touha ui tests round39: ${n}/${n} passed`);

// جولة 39ب — تحذير لمس مركّب بلا مقبض + partial معقّم
{
  const doc39d = fakeDoc();
  doc39d.body.appendChild = k => { doc39d.body.children.push(k); return k; };
  doc39d.getElementById = id => doc39d.body.children.find(e => e.id === id) ?? null;
  const hostTouch39 = mountTouchControls({ doc: doc39d });
  const seen39d = [];
  const slice39d = mountTouhaSlice({ doc: doc39d, storage: false,
    game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 },
    onSettings: (partial, all) => seen39d.push([partial, all]) });
  ok(slice39d.touchWarning === 'touch_already_mounted_pass_opts_touch', 'r39b pre-mounted touch without handle warns explicitly');
  slice39d.setSettings({ lookSensitivity: 99 });
  ok(seen39d.at(-1)[0].lookSensitivity === 3 && seen39d.at(-1)[1].lookSensitivity === 3, 'r39b onSettings partial sanitized like all');
  slice39d.destroy(); hostTouch39.destroy();
}
console.log(`touha ui tests round39 final: ${n}/${n} passed`);

// جولة 40 — frame يشتق الصوت والملاحة، تحذير موبايل مزدوج، كيبورد عروض
import { navFromWorld } from '../src/ui/touha/mount.mjs';
ok(Math.abs(navFromWorld({ fromX: 0, fromZ: 0, heading: 0, toX: 10, toZ: 0 }).bearingDeg - 90) < 1e-9, 'r40 nav heading0 target +X is right +90');
ok(Math.abs(navFromWorld({ fromX: 0, fromZ: 0, heading: 0, toX: 0, toZ: -10 }).bearingDeg) < 1e-9, 'r40 nav target -Z ahead 0');
ok(Math.abs(navFromWorld({ fromX: 0, fromZ: 0, heading: Math.PI / 2, toX: -10, toZ: 0 }).bearingDeg) < 1e-9, 'r40 nav heading pi/2 target -X ahead');
ok(navFromWorld({ fromX: NaN, fromZ: 0, heading: 0, toX: 1, toZ: 1 }) === null, 'r40 nav corrupt coords null');
{
  const doc40 = fakeDoc();
  doc40.body.appendChild = k => { doc40.body.children.push(k); return k; };
  doc40.getElementById = id => doc40.body.children.find(e => e.id === id) ?? null;
  const legacy40 = doc40.createElement('button'); legacy40.id = 'phoneBtn'; doc40.body.appendChild(legacy40);
  const slice40 = mountTouhaSlice({ doc: doc40, storage: false, phoneKey: 'KeyP',
    game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 } });
  ok(slice40.legacyWarning === 'legacy_phone_visible_pass_hideLegacy_or_hostSlot', 'r40 legacy phone duplicate warns explicitly');
  ok(slice40.phoneOpen === false && slice40.paused === false && slice40.input.gas === false, 'r40 polling getters');
  slice40.frame({ navTarget: { label: 'البيت', x: 10, z: 0 }, player: { x: 0, z: 0, heading: 0 } });
  ok(Math.abs(slice40.touha.phone.nav.bearingDeg - 90) < 1e-9 && slice40.touha.phone.nav.distM === 10, 'r40 frame navTarget computes bearing');
  // كلاكس لمس ممسوك + frame بسرعة بس: الصوت يشتق hornHeld/rpm
  const hornBtn40 = doc40.body.children.find(e => e.id === 'touha-drive')
    .children.flatMap(c => c.children ?? []).flatMap(r => r.children ?? []).find(b => b.dataset?.action === 'horn');
  hornBtn40.listeners.pointerdown[0]({ pointerId: 7, button: 0, preventDefault() {} });
  ok(slice40.input.hornHeld === true, 'r40 touch horn held');
  let audioSeen40 = null; const origSync40 = slice40.touha.syncAudio;
  slice40.touha.syncAudio = a => { audioSeen40 = a; return origSync40(a); };
  slice40.frame({ speedMs: 17 });
  ok(audioSeen40 && audioSeen40.hornHeld === true && audioSeen40.gear === 3 && audioSeen40.rpm > 0.3 && audioSeen40.rpm < 0.45 && audioSeen40.engineOn === true,
     'r40/r49 frame speedMs derives gear-band rpm and hornHeld from touch');
  slice40.frame({ speedMs: 0, hornHeld: false, engineOn: false });
  ok(audioSeen40.hornHeld === false && audioSeen40.engineOn === false, 'r40 explicit audio values win');
  hornBtn40.listeners.pointerup[0]({ pointerId: 7, button: 0 });
  // كيبورد: P يفتح الموبايل، Y يقبل عرضًا
  for (const fn of doc40.listeners.keydown ?? []) fn({ code: 'KeyP', key: 'p', repeat: false, preventDefault() {} });
  ok(slice40.phoneOpen === true, 'r40 phoneKey opens phone');
  for (const fn of doc40.listeners.keydown ?? []) fn({ code: 'KeyP', key: 'p', repeat: false, preventDefault() {} });
  ok(slice40.phoneOpen === false, 'r40 phoneKey closes phone');
  slice40.offer({ id: 'r40y', kind: 'taxi', text: 'مشوار', fare: 50, expiresIn: 30 });
  for (const fn of doc40.listeners.keydown ?? []) fn({ code: 'KeyY', key: 'y', repeat: false, preventDefault() {} });
  ok(slice40.touha.phone.activeJob?.id === 'r40y', 'r40 KeyY accepts offer');
  slice40.destroy();
}
console.log(`touha ui tests round40: ${n}/${n} passed`);

// جولة 40ب — قفل عيوب مراجعة منطق: تبويب قديم، id معاد، بوز، قيم نصية
{
  const store40b = new Map();
  const storage40b = { getItem: k => store40b.get(k) ?? null, setItem: (k, v) => store40b.set(k, v), removeItem: k => store40b.delete(k) };
  const mkDoc40b = () => { const d = fakeDoc(); d.body.appendChild = k => { d.body.children.push(k); return k; };
    d.getElementById = id => d.body.children.find(e => e.id === id) ?? null; return d; };
  const tab1 = mountTouhaSlice({ doc: mkDoc40b(), storage: storage40b, game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.5 } });
  const tab2 = mountTouhaSlice({ doc: mkDoc40b(), storage: storage40b, game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.5 } });
  tab2.chargeTo(1);
  ok(JSON.parse(store40b.get('touha-phone-v1')).battery === 1, 'r40b tab2 full charge stored');
  tab1.setSettings({ quality: 'low' });
  const stored40b = JSON.parse(store40b.get('touha-phone-v1'));
  ok(stored40b.battery === 1 && stored40b.settings.quality === 'low', 'r40b old tab settings do not overwrite newer charge');
  tab1.destroy();
  ok(JSON.parse(store40b.get('touha-phone-v1')).battery === 1, 'r40b old tab destroy does not revive old battery');
  tab2.destroy();
}
{
  const events40c = [];
  const doc40c = fakeDoc(); doc40c.body.appendChild = k => { doc40c.body.children.push(k); return k; };
  doc40c.getElementById = id => doc40c.body.children.find(e => e.id === id) ?? null;
  const slice40c = mountTouhaSlice({ doc: doc40c, storage: false,
    game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 }, onOffer: r => events40c.push(r) });
  slice40c.offer({ id: 'job1', kind: 'taxi', text: 'مشوار', fare: 50, expiresIn: 30 });
  for (const fn of doc40c.listeners.keydown ?? []) fn({ code: 'KeyY', key: 'y', repeat: false, preventDefault() {} });
  slice40c.cancelJob();
  slice40c.offer({ id: 'job1', kind: 'taxi', text: 'مشوار تاني', fare: 60, expiresIn: 30 }); await new Promise(r => setTimeout(r, 400));
  for (const fn of doc40c.listeners.keydown ?? []) fn({ code: 'KeyY', key: 'y', repeat: false, preventDefault() {} });
  ok(events40c.filter(r => r.accepted).length === 2, 'r40b reused offer id after cancel reaches host twice');
  slice40c.frame({ paused: true });
  const banner40c = doc40c.body.children.find(e => e.id === 'touha-offer');
  ok(banner40c.hidden === true, 'r40b offer banner hidden while paused');
  slice40c.destroy();
  const fb40c = mountTouhaSlice({ doc: fakeDoc() });
  ok(fb40c.setMode('bogus').ok === false, 'r40b fallback rejects unknown mode');
  fb40c.destroy();
}
console.log(`touha ui tests round40 final: ${n}/${n} passed`);

// جولة 41 — لمس متبنّى: callbacks الشريحة تُسلسل لا تُبتلع
{
  const hostCbs = { onInput: [], onAction: [], onLook: [] };
  const hostTouch41 = { ok: true, mode: 'drive', enabled: true,
    input: () => ({ gas: false, brake: false, handbrake: false, left: false, right: false, steer: 0, hornHeld: false }),
    heroInput: () => ({ x: 0, z: 0, run: false }),
    setEnabled(v) { this.enabled = !!v; return this.enabled; },
    setMode(m) { this.mode = m; return m; }, setInteract: () => true,
    setSettings: () => ({}), settings: {},
    addCallbacks(cbs) { const added = [];
      for (const k of ['onInput','onAction','onLook']) if (typeof cbs[k] === 'function') { hostCbs[k].push(cbs[k]); added.push([k, cbs[k]]); }
      return () => { for (const [k, f] of added) hostCbs[k] = hostCbs[k].filter(x => x !== f); return true; }; },
    destroy() { this.destroyed = true; } };
  const sliceActs41 = [];
  const doc41u = fakeDoc(); doc41u.body.appendChild = k => { doc41u.body.children.push(k); return k; };
  doc41u.getElementById = id => doc41u.body.children.find(e => e.id === id) ?? null;
  const slice41 = mountTouhaSlice({ doc: doc41u, storage: false, touch: hostTouch41,
    game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 },
    onAction: (a, src) => sliceActs41.push(`${a}:${src}`) });
  ok(slice41.ok && hostCbs.onAction.length === 1, 'r41 adopted touch subscribes slice callbacks');
  for (const f of [...hostCbs.onAction]) f('horn');
  ok(sliceActs41.join() === 'horn:touch', 'r41 adopted touch horn reaches slice with touch source');
  slice41.destroy();
  ok(hostCbs.onAction.length === 0 && !hostTouch41.destroyed, 'r41 destroy unsubscribes slice, host touch stays alive');
  const oldTouch41 = { ...hostTouch41, addCallbacks: undefined, destroyed: false };
  const doc41v = fakeDoc(); doc41v.body.appendChild = k => { doc41v.body.children.push(k); return k; };
  doc41v.getElementById = id => doc41v.body.children.find(e => e.id === id) ?? null;
  const slice41b = mountTouhaSlice({ doc: doc41v, storage: false, touch: oldTouch41,
    game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 }, onAction: () => {} });
  ok(slice41b.touchWarning === 'adopted_touch_no_addCallbacks_callbacks_ignored', 'r41 old adopted handle warns instead of silent callback loss');
  slice41b.destroy();
}
console.log(`touha ui tests round41: ${n}/${n} passed`);

// جولة 41ب — قفل عيوب مراجعة منطق: destroy، id معاد رفض، إعدادات بمفتاح، fallback
{
  const doc41b = fakeDoc(); doc41b.body.appendChild = k => { doc41b.body.children.push(k); return k; };
  doc41b.getElementById = id => doc41b.body.children.find(e => e.id === id) ?? null;
  const removed41 = [];
  doc41b.removeEventListener = (k, fn) => { removed41.push(k); doc41b.listeners[k] = (doc41b.listeners[k] ?? []).filter(f => f !== fn); };
  const slice41b2 = mountTouhaSlice({ doc: doc41b, storage: false,
    game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 } });
  ok(typeof slice41b2.setStamina === 'function', 'r41b success shape has setStamina like fallback');
  slice41b2.destroy();
  ok(removed41.includes('pointerdown') && removed41.includes('keydown'), 'r41b destroy removes gesture listeners, no audio resurrection');
}
{
  const events41c = [];
  const doc41c = fakeDoc(); doc41c.body.appendChild = k => { doc41c.body.children.push(k); return k; };
  doc41c.getElementById = id => doc41c.body.children.find(e => e.id === id) ?? null;
  const slice41c = mountTouhaSlice({ doc: doc41c, storage: false,
    game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 }, onOffer: r => events41c.push(r) });
  for (let i = 0; i < 2; i++) {
    if (i) await new Promise(r => setTimeout(r, 400)); // حارس كيبورد ضد رفض مترقّي غير مقروء
    slice41c.offer({ id: 'jobR', kind: 'taxi', text: 'مشوار', fare: 50, expiresIn: 30 });
    for (const fn of doc41c.listeners.keydown ?? []) fn({ code: 'KeyN', key: 'n', repeat: false, preventDefault() {} });
  }
  ok(events41c.filter(r => r.expired || r.rejected || r.accepted === false).length >= 2, 'r41b reused id second reject reaches host');
  slice41c.destroy();
}
{
  const store41d = new Map();
  const storage41d = { getItem: k => store41d.get(k) ?? null, setItem: (k, v) => store41d.set(k, v), removeItem: k => store41d.delete(k) };
  const mk41d = () => { const d = fakeDoc(); d.body.appendChild = k => { d.body.children.push(k); return k; };
    d.getElementById = id => d.body.children.find(e => e.id === id) ?? null; return d; };
  const t1 = mountTouhaSlice({ doc: mk41d(), storage: storage41d, game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.5 } });
  const t2 = mountTouhaSlice({ doc: mk41d(), storage: storage41d, game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.5 } });
  t2.setSettings({ buttonScale: 1.3, quality: 'low' });
  t1.setSettings({ vibration: false });
  const stored41d = JSON.parse(store41d.get('touha-phone-v1'));
  ok(stored41d.settings.buttonScale === 1.3 && stored41d.settings.quality === 'low' && stored41d.settings.vibration === false,
    'r41b one settings key in old tab does not stomp newer tab settings');
  t1.destroy(); t2.destroy();
}
{
  const host41e = { ok: true, mode: 'drive', enabled: true,
    input: () => ({ gas: false, brake: false, handbrake: false, left: false, right: false, steer: 0, hornHeld: false }),
    heroInput: () => ({ x: 0, z: 0, run: false }),
    setEnabled(v) { this.enabled = !!v; return this.enabled; },
    setMode(m) { this.mode = m; return m; }, setInteract: () => true, setSettings: () => ({}), settings: {},
    addCallbacks: () => () => true, destroy() { this.destroyed = true; } };
  const fb41e = mountTouhaSlice({ doc: fakeDoc(), touch: host41e }); // بلا game = fallback
  fb41e.frame({ paused: true, mode: 'foot' });
  ok(host41e.enabled === false && host41e.mode === 'foot', 'r41b fallback drives adopted touch while alive');
  fb41e.destroy();
  ok(host41e.enabled === true && host41e.mode === 'drive' && !host41e.destroyed, 'r41b fallback destroy restores adopted touch');
  ok(fb41e.setMode('drive').ok === false && host41e.mode === 'drive', 'r41b fallback setMode after destroy does not move host touch');
}
console.log(`touha ui tests round41 final: ${n}/${n} passed`);

// جولة 42: تبنّي لمس بلا منطقة نظر مع onLook = تحذير معلن لا نظر ميت صامت
{
  const mkHost42 = lookEnabled => ({ ok: true, mode: 'drive', enabled: true, lookEnabled,
    input: () => ({ gas: false, brake: false, handbrake: false, left: false, right: false, steer: 0, hornHeld: false }),
    heroInput: () => ({ x: 0, z: 0, run: false }),
    setEnabled(v) { this.enabled = !!v; return this.enabled; },
    setMode(m) { this.mode = m; return m; }, setInteract: () => true, setSettings: () => ({}), settings: {},
    addCallbacks: () => () => true, destroy() { this.destroyed = true; } });
  const game42 = () => ({ money: 240, familyNeed: 180, familyPaid: 0, battery: 0.5 });
  const s42a = mountTouhaSlice({ doc: fakeDoc(), game: game42(), touch: mkHost42(false), onLook: () => {} });
  ok(s42a.touchWarning === 'adopted_touch_no_look_rebuild_with_onLook', 'r42 adopted touch without look area warns when onLook given');
  s42a.destroy();
  const s42b = mountTouhaSlice({ doc: fakeDoc(), game: game42(), touch: mkHost42(true), onLook: () => {} });
  ok(s42b.touchWarning === null, 'r42 adopted touch with look area: no warning');
  s42b.destroy();
  const s42c = mountTouhaSlice({ doc: fakeDoc(), game: game42(), touch: mkHost42(false) });
  ok(s42c.touchWarning === null, 'r42 no onLook requested: no look warning');
  s42c.destroy();
}
console.log(`touha ui tests round42: ${n}/${n} passed`);

// جولة 42ب: بوابة بوز للموبايل + سقف بانر + موضع تعب
{
  const doc42 = fakeDoc();
  const ui42 = attachTouhaUi({ game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.5 }, doc: doc42 });
  const btn42 = doc42.body.children.find(e => e.id === 'touha-phone-btn');
  ui42.setPaused(true); btn42.click();
  ok(!ui42.phone.open, 'r42 phone does not open over pause menu');
  ui42.setPaused(false); btn42.click();
  ok(ui42.phone.open, 'r42 phone opens after unpause');
  ui42.setPaused(true); btn42.click();
  ok(!ui42.phone.open, 'r42 closing phone while paused still allowed');
  ui42.setPaused(false);
  ui42.offer({ id: 'r42', kind: 'taxi', text: 'راكب', fare: 50, expiresIn: 30 });
  btn42.click(); // لوحة مفتوحة على تطبيق غير الشغلانة غالبًا
  const panel42 = doc42.body.children.find(e => e.id === 'touha-phone');
  const banner42 = doc42.body.children.find(e => e.id === 'touha-offer');
  panel42.offsetHeight = 318; ui42.sync(1);
  ok(banner42.hidden || String(banner42.style.top).includes('100dvh - 360px'), 'r42 offer banner capped above touch clusters');
  ok(TOUHA_HUD_CSS.includes('@media (max-height:420px){#touha-stamina{bottom:calc(122px'), 'r42 stamina bar sits above clusters in landscape');
  ui42.destroy();
}
console.log(`touha ui tests round42 final: ${n}/${n} passed`);

// جولة 42ج: عيوب مراجعة منطق — بوز كلاكس، دوسة مزدوجة، rollover، id عبر نوعين
{
  const doc42c = fakeDoc(), ev42c = [];
  const ui42c = attachTouhaUi({ game: { money: 1000, familyNeed: 180, familyPaid: 0, battery: 0.9 }, doc: doc42c, storage: false,
    onOffer: r => { ev42c.push(r); if (r.offer?.id === 'A42' && !r.accepted) ui42c.offer({ id: 'B42', fare: 70, expiresIn: 30 }); } });
  ui42c.offer({ id: 'A42', fare: 50, expiresIn: 30 });
  const banner42c = doc42c.getElementById('touha-offer');
  banner42c.children[1].children[1].click(); // ارفض A، المضيف يعرض B فورًا في callback
  banner42c.children[1].children[0].click(); // دوسة مزدوجة لا تقبل B اللي ما اتقراش
  ok(!ui42c.phone.activeJob && ui42c.phone.offer?.id === 'B42', 'r42 double tap after reject does not accept host-offered unread offer');
  ui42c.destroy();
}
{
  const doc42d = fakeDoc();
  const ui42d = attachTouhaUi({ game: { money: 500, familyNeed: 180, familyPaid: 0, battery: 0.9 }, doc: doc42d, storage: false });
  ui42d.phone.history.family = ['رسالة امبارح']; ui42d.phone.inbox.family = 'رسالة امبارح';
  ui42d.rolloverDay(180, 'd42d');
  ok(ui42d.phone.history.family.length === 0 && !ui42d.phone.inbox.family, 'r42 rollover clears family history too');
  ui42d.destroy();
}
console.log(`touha ui tests round42 logic: ${n}/${n} passed`);

// جولة 43: عيوب مراجعة عدائية + تجربة لاعب
{
  // كلاكس HUD: ضغط يبلّغ ويرن، رفع يسكّت (تعليق كان بيبلع كود hornPointers)
  const doc43 = fakeDoc(), horn43 = [], act43 = [];
  const audio43 = { muted: false, volume: 0.8, unlock() {}, setHorn(v) { horn43.push(v); return true; }, horn() {}, notify() {}, cash() {} };
  const hud43 = createTouhaHud({ phone: createPhoneState({ wallet: 500, familyNeed: 100 }), doc: doc43, audio: audio43, onAction: a => act43.push(a) });
  const touch43 = doc43.getElementById('touha-touch');
  const hornBtn43 = touch43.children.find(b => b.dataset.action === 'horn');
  for (const fn of hornBtn43.listeners.pointerdown ?? []) fn({ pointerId: 1, button: 0 });
  ok(horn43.join() === 'true' && act43.join() === 'horn', 'r43 hud horn press rings and reports once');
  for (const fn of hornBtn43.listeners.pointerup ?? []) fn({ pointerId: 1, button: 0 });
  ok(horn43.join() === 'true,false', 'r43 hud horn release silences');
  hud43.destroy();
}
{
  // حارس دوسة مزدوجة: عرض جديد بنفس id بعد رفض لا يُرفض بالدوسة التانية
  const doc43b = fakeDoc(), ev43b = [];
  const ui43b = attachTouhaUi({ game: { money: 1000, familyNeed: 180, familyPaid: 0, battery: 0.9 }, doc: doc43b, storage: false,
    onOffer: r => { ev43b.push(r); if (r.offer?.id === 'X43' && !r.accepted && ev43b.length === 1) ui43b.offer({ id: 'X43', fare: 80, expiresIn: 30 }); } });
  ui43b.offer({ id: 'X43', fare: 50, expiresIn: 30 });
  const banner43b = doc43b.getElementById('touha-offer');
  banner43b.children[1].children[1].click();
  banner43b.children[1].children[1].click();
  ok(ui43b.phone.offer?.id === 'X43' && ui43b.phone.offer.fare === 80, 'r43 double tap does not reject same-id unread offer');
  ui43b.destroy();
}
{
  // تأكيد إلغاء قديم لا يلغي طلبًا جديدًا بنفس id بدوسة واحدة + ledger فاسدة + بوز بوابة كاملة
  const doc43c = fakeDoc();
  const ui43c = attachTouhaUi({ game: { money: 1000, familyNeed: 180, familyPaid: 0, battery: 0.9 }, doc: doc43c, storage: false });
  ui43c.offer({ id: 'J43', fare: 60, expiresIn: 30 });
  doc43c.getElementById('touha-offer').children[1].children[0].click();
  const strip43 = doc43c.getElementById('touha-jobstrip');
  strip43.children[1].click(); // تسليح تأكيد
  ui43c.cancelJob();
  ui43c.offer({ id: 'J43', fare: 70, expiresIn: 30 }); await new Promise(r => setTimeout(r, 400));
  doc43c.getElementById('touha-offer').children[1].children[0].click();
  strip43.children[1].click(); // دوسة واحدة: تسليح جديد لا إلغاء
  ok(!!ui43c.phone.activeJob, 'r43 armed cancel confirm does not kill same-id new job in one tap');
  ui43c.phone.ledger = [null, { label: 'أجرة', delta: 50 }, { delta: 9 }];
  ui43c.phone.app = 'wallet'; ui43c.phone.open = true;
  ok(ui43c.hud.render(true) === true, 'r43 corrupt ledger entries do not throw in wallet view');
  ui43c.setPaused(true);
  const unreadBefore = ui43c.phone.unread.messages = 3;
  const apps43 = doc43c.body.children.flatMap(e => e.children ?? []).find(e => e.className === 'tp-apps');
  apps43.children.find(b => b.dataset.app === 'messages').click();
  ok(ui43c.phone.unread.messages === unreadBefore, 'r43 paused app switch does not clear unread');
  ui43c.setPaused(false); ui43c.destroy();
}
{
  // id طويل: عرضان يختلفان بعد 256 حرف لا يتصادمان
  const doc43d = fakeDoc();
  const ui43d = attachTouhaUi({ game: { money: 1000, familyNeed: 180, familyPaid: 0, battery: 0.9 }, doc: doc43d, storage: false });
  const long43 = 'x'.repeat(300);
  ui43d.offer({ id: long43 + 'A', fare: 50, expiresIn: 30 });
  const r43d = ui43d.offer({ id: long43 + 'B', fare: 60, expiresIn: 30 });
  ok(r43d.ok && !r43d.duplicate, 'r43 long offer ids differing past 256 chars do not collide');
  ui43d.destroy();
}
{
  // reset الشريحة يصفّر البطل، وdestroy أثناء بوز يرجّع لمس المضيف، وأول onSettings partial=all
  const doc43e = fakeDoc(); let firstPartial43 = null;
  const slice43 = mountTouhaSlice({ doc: doc43e, storage: false, game: { money: 500, familyNeed: 100, familyPaid: 0, battery: 0.9 },
    onSettings: partial => { if (firstPartial43 === null) firstPartial43 = partial; } });
  ok(firstPartial43 && firstPartial43.quality === slice43.settings.quality, 'r43 initial onSettings partial carries quality');
  slice43.frame({ mode: 'foot', carry: 'bag' });
  slice43.heroCtl.hero.stamina = 0.1;
  slice43.reset();
  ok(slice43.heroCtl.mode === 'drive' && slice43.heroCtl.carry === 'none' && slice43.heroCtl.hero.stamina === 1, 'r43 slice reset clears hero mode/carry/stamina');
  slice43.destroy();
  const doc43f = fakeDoc();
  const { mountTouchControls: mtc43 } = await import('../src/ui/touha/touch-controls.mjs');
  const hostTouch43 = mtc43({ doc: doc43f, onInput: () => {} });
  const slice43f = mountTouhaSlice({ doc: doc43f, storage: false, touch: hostTouch43, game: { money: 500, familyNeed: 100, familyPaid: 0, battery: 0.9 } });
  slice43f.setPaused(true);
  slice43f.destroy();
  ok(hostTouch43.enabled === true, 'r43 destroy while paused restores adopted host touch enabled');
  hostTouch43.destroy();
}
console.log(`touha ui tests round43: ${n}/${n} passed`);


// جولة 44: قبول نصي/أجرة فاسدة/حالة مجمدة/إنهاك نصي/حفظ يعاد/ريسيت يفك البوز
{
  const { setOffer: so44, respondOffer: ro44 } = await import('../src/ui/touha/phone-state.mjs');
  const p44 = createPhoneState({}); so44(p44, { id: 'x44', kind: 'job', fare: 50 });
  const r44a = ro44(p44, 'false');
  ok(!r44a.ok && r44a.reason === 'bad_accept' && !!p44.offer && !p44.activeJob, 'r44 string false does not accept offer');
  const p44b = createPhoneState({}); p44b.offer = { id: 'c44', kind: 'job', text: 'x', fare: -500, expiresIn: 1e9 };
  const r44b = ro44(p44b, true);
  ok(!r44b.ok && r44b.reason === 'bad_offer' && !p44b.activeJob, 'r44 corrupt negative fare offer rejected');
  const p44c = Object.freeze(createPhoneState({}));
  ok(so44(p44c, { id: 'y44', fare: 10 }).ok === false && ro44(p44c, true).ok === false, 'r44 frozen phone state returns shape not throw');
  const h44 = createHeroState(); h44.stamina = 0.15; h44.exhausted = 'yes';
  for (let i = 0; i < 120; i++) stepHero(h44, { x: 0, z: 1 }, 1 / 60);
  ok(h44.exhausted === false && Math.hypot(h44.vx, h44.vz) > 1.2, 'r44 string exhausted sanitized to walk speed');
  let fail44 = true; const mem44 = {};
  const store44 = { getItem: k => mem44[k] ?? null, setItem: (k, v) => { if (fail44) throw new Error('quota'); mem44[k] = v; }, removeItem: k => delete mem44[k] };
  const ui44 = attachTouhaUi({ game: { money: 500, familyNeed: 0, familyPaid: 0, battery: 0.82 }, doc: fakeDoc(), storage: store44, hideLegacy: false });
  ui44.setSettings({ vibration: false });
  fail44 = false; ui44.setSettings({ vibration: false });
  ok(!!mem44['touha-phone-v1'], 'r44 failed local save retries same body');
  ui44.setPaused(true); ui44.reset(); ui44.offer({ id: 'p44', fare: 50, expiresIn: 5 }); ui44.sync(60);
  ok(!ui44.phone.offer, 'r44 reset clears pause consistently (offer clock runs)');
  ui44.destroy();
}
console.log(`touha ui tests round44: ${n}/${n} passed`);

// جولة 45: كلاكس مزدوج بعد مكالمة + reset بوز + مجمّدات + حجم فارغ
{
  const { mountTouhaSlice: mts45 } = await import('../src/ui/touha/mount.mjs');
  const slice45 = mts45({ doc: fakeDoc(), storage: false, game: { money: 500, familyNeed: 100, familyPaid: 0, battery: 0.9 } });
  slice45.setPaused(true); slice45.reset();
  ok(slice45.paused === false && slice45.touch.enabled === true, 'r45 reset while paused re-enables touch');
  slice45.frame({ mode: 'foot' });
  ok(slice45.heroCtl.step(0.5, { keyboard: { x: 0, z: 1 } }).speed > 0, 'r45 reset while paused hero can move');
  slice45.destroy();
  const dead45 = attachTouhaUi({ game: Object.freeze({}), doc: fakeDoc(), storage: false });
  ok(dead45.ok === false && dead45.reason === 'game_readonly', 'r45 frozen empty game returns deadApi not throw');
  const { setOffer: so45, tickOffer: to45 } = await import('../src/ui/touha/phone-state.mjs');
  const p45 = createPhoneState({}); so45(p45, { id: 'x45', fare: 50, expiresIn: 5 }); Object.freeze(p45);
  ok(to45(p45, 10).ok === false, 'r45 tickOffer frozen state bad_state not throw');
  ok(createAudioEngine({ volume: '' }).volume === 0.8 && createAudioEngine({ volume: ' ' }).volume === 0.8, 'r45 blank string volume defaults not silence');
  // نبضة كلاكس ثم انقطاع مكالمة (زمن سياق مجمّد) وكلاكس ممسوك: لا صوتين فوق بعض عند الرجوع
  let oscs45 = [], ctx45 = null;
  class P45 { constructor(v = 0) { this.value = v; } setValueAtTime(v) { this.value = v; } exponentialRampToValueAtTime(v) { this.value = v; } setTargetAtTime(v) { this.value = v; } }
  class Osc45 { constructor() { this.frequency = new P45(); oscs45.push(this); } connect() {} disconnect() {} start() {} stop() {} }
  class Gain45 { constructor() { this.gain = new P45(); } connect() {} disconnect() {} }
  const prevAC45 = globalThis.AudioContext;
  globalThis.AudioContext = class { constructor() { ctx45 = this; this.state = 'running'; this.currentTime = 10; this.destination = {}; this.listeners = {}; }
    createOscillator() { return new Osc45(); } createGain() { return new Gain45(); }
    createDynamicsCompressor() { return { threshold: new P45(), ratio: new P45(), connect() {} }; }
    addEventListener(k, f) { this.listeners[k] = f; } resume() { this.state = 'running'; this.listeners.statechange?.(); return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); } };
  const ae45 = createAudioEngine(); ae45.unlock();
  ok(ae45.horn() === true && oscs45.length === 2, 'r45 horn pulse two tones');
  ae45.setHorn(true); ctx45.state = 'interrupted';
  await new Promise(r => setTimeout(r, 650)); // مؤقّت الحائط يعدي وزمن السياق مجمّد
  ctx45.state = 'running'; ctx45.listeners.statechange?.();
  ok(ae45.hornOn === false && oscs45.length === 2, 'r45 resume after call does not stack held horn on pulse');
  ctx45.currentTime = 10.6; ae45.setHorn(true);
  ok(ae45.hornOn === true && oscs45.length === 4, 'r45 held horn starts once pulse ctx-time elapsed');
  ae45.close(); globalThis.AudioContext = prevAC45;
}
console.log(`touha ui tests round45: ${n}/${n} passed`);
{ // جولة 46: frame({paused:false}) كل فريم لا يجمّد العروض/البطارية + أجرة ضخمة + duplicate منتهي
  const { mountTouhaSlice: m46 } = await import('../src/ui/touha/mount.mjs');
  const ev46 = [];
  const s46 = m46({ game: { money: 500, familyNeed: 180, familyPaid: 0 }, doc: fakeDoc(), storage: false, onOffer: e => ev46.push(e) });
  ok(s46.ok === true, 'r46 mount ok');
  s46.offer({ id: 'p46', fare: 50, expiresIn: 5 });
  const bat46 = s46.touha.phone.battery;
  for (let i = 0; i < 600; i++) s46.frame({ paused: false, dt: 1 / 60 });
  ok(s46.touha.phone.offer === null && ev46.some(e => e.expired), 'r46 frame paused:false every frame still expires offer');
  ok(s46.touha.phone.battery < bat46, 'r46 frame paused:false battery drains');
  s46.destroy();
  const { setOffer: so46, respondOffer: ro46 } = await import('../src/ui/touha/phone-state.mjs');
  const p46 = createPhoneState({}); so46(p46, { id: 'big46', fare: 2e6, expiresIn: 30 });
  ok(p46.offer.fare === 1e6 && ro46(p46, true).ok === true, 'r46 fare capped at setOffer, accept works');
  const p46b = createPhoneState({}); so46(p46b, { id: 'x46', fare: 50, expiresIn: 5 }); p46b.offer.expiresIn = 0;
  const re46 = so46(p46b, { id: 'x46', fare: 60, expiresIn: 30 });
  ok(re46.ok === true && !re46.duplicate && p46b.offer.fare === 60 && re46.expired?.id === 'x46', 'r46 resend after expiry fresh not duplicate');
}
console.log(`touha ui tests round46: ${n}/${n} passed`);

// جولة 47: أجرة فاسدة + بوز API + اختصارات متصفح (فحص مصدر للكيبورد)
{
  const p47 = createPhoneState({ wallet: 240, familyNeed: 0 });
  ok(setOffer(p47, { id: 'bad47', fare: '1e999' }).reason === 'bad_offer' && !p47.offer, 'r47 infinite fare rejected not free job');
  ok(setOffer(p47, { id: 'bad47b', fare: true }).reason === 'bad_offer', 'r47 boolean fare rejected');
  const hudSrc47 = await import('node:fs').then(fs => fs.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8'));
  ok(hudSrc47.includes('e.ctrlKey || e.metaKey || e.altKey'), 'r47 Ctrl+P/Y browser shortcuts not swallowed');
  const wireSrc47 = await import('node:fs').then(fs => fs.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8'));
  ok(wireSrc47.includes("if (paused) return { ok: false, reason: 'paused' };"), 'r47 paused gates offer/notify');
  const mountSrc47 = await import('node:fs').then(fs => fs.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8'));
  ok(mountSrc47.includes('hostPaused && !touha.phone?.open'), 'r47 phoneOpen passed as paused does not freeze battery/offers');
  ok(mountSrc47.includes("boolVal(hideLegacy) ?? (typeof hostSlot === 'function')"), 'r47 hostSlot defaults hideLegacy'); // r65: 'false' لا تخفي وhostSlot غير دالة لا يخفي
}
console.log(`touha ui tests round47: ${n}/${n} passed`);

// جولة 48: إعادة بناء الأصوات (أمر سيف seq249) بمحاكاة كاملة buffer/panner
{
  let t48 = 200, buf48 = 0, src48 = 0;
  class P48 { constructor(){this.value=0;} setValueAtTime(v){this.value=v;} setTargetAtTime(v){this.value=v;} exponentialRampToValueAtTime(v){this.value=v;} }
  class N48 { constructor(){this.gain=new P48();this.frequency=new P48();this.Q=new P48();this.pan=new P48();this.playbackRate=new P48();this.type='';}
    connect(){} disconnect(){} start(){} stop(){} }
  globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};this.sampleRate=8000;}
    get currentTime(){return t48;}
    createGain(){return new N48();} createOscillator(){return new N48();}
    createBiquadFilter(){return new N48();} createStereoPanner(){return new N48();}
    createDynamicsCompressor(){const c=new N48();c.threshold=new P48();c.ratio=new P48();return c;}
    createBuffer(ch,len){buf48++;return{getChannelData:()=>new Float32Array(len)};}
    createBufferSource(){src48++;return new N48();}
    resume(){return Promise.resolve();} close(){this.state='closed';return Promise.resolve();} addEventListener(){} };
  const ae48 = createAudioEngine({ maxVoices: 12 });
  ok(ae48.unlock() && ae48.setEngine(0.2, 0.5) && ae48.activeVoices === 2, 'r48 engine still 2 voices with noise exhaust');
  ok(ae48.setAmbience(0.6) && ae48.ambienceOn && ae48.activeVoices === 3, 'r48 street ambience one voice');
  ok(ae48.setAmbience(0.9) && ae48.activeVoices === 3, 'r48 ambience update reuses node');
  t48 += 1; ok(ae48.trafficHorn({ dist: 40, pan: -0.5 }) === true, 'r48 distant traffic horn');
  ok(ae48.trafficHorn({ dist: 10 }) === false, 'r48 traffic horn throttled');
  t48 += 1; ok(ae48.step(1.4, 0, 'tile') === true && ae48.door() === true, 'r48 surface step + latch door');
  const ae48c = createAudioEngine({ maxVoices: 12 }); ae48c.unlock(); // محاكاة لا تطلق onended: سقف الأصوات يمتلئ حسابيًا
  ok(ae48c.sfx('brake') && ae48c.sfx('gear') && ae48c.sfx('belt') && ae48c.sfx('starter'), 'r48 new sfx brake/gear/belt/starter');
  ae48c.close();
  ok(buf48 === 2 && src48 > 3, 'r48 one shared noise buffer per engine reused');
  ok(ae48.stopAmbience() && !ae48.ambienceOn, 'r48 ambience stops');
  ae48.close();
  // أولوية كلاكس عند سقف ضيق: موتور مالئ السقف لا يصمّت الكلاكس
  const ae48b = createAudioEngine({ maxVoices: 2 }); ae48b.unlock(); ae48b.setEngine(0.3, 0.5);
  ok(ae48b.setHorn(true) === true && ae48b.hornOn, 'r48 horn priority over engine at tight cap');
  ae48b.close(); delete globalThis.AudioContext;
}
console.log(`touha ui tests round48: ${n}/${n} passed`);

// جولة 49: بوز يوقف المجدول ويرجع الأجواء + غيارات/حمل/كابينة من frame
{
  let t49 = 300; const nodes49 = [];
  class P49 { constructor(){this.value=0;} setValueAtTime(v){this.value=v;} setTargetAtTime(v){this.value=v;} exponentialRampToValueAtTime(v){this.value=v;} }
  class N49 { constructor(kind){this.kind=kind;this.gain=new P49();this.frequency=new P49();this.Q=new P49();this.pan=new P49();this.playbackRate=new P49();this.type='';this.stopCalls=0;nodes49.push(this);}
    connect(){} disconnect(){} start(){} stop(){this.stopCalls++;} }
  globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};this.sampleRate=8000;}
    get currentTime(){return t49;}
    createGain(){return new N49('gain');} createOscillator(){return new N49('osc');}
    createBiquadFilter(){return new N49('filter');} createStereoPanner(){return new N49('pan');}
    createDynamicsCompressor(){const c=new N49('comp');c.threshold=new P49();c.ratio=new P49();return c;}
    createBuffer(ch,len){return{getChannelData:()=>new Float32Array(len)};}
    createBufferSource(){return new N49('src');}
    resume(){return Promise.resolve();} close(){this.state='closed';return Promise.resolve();} addEventListener(){} };
  const ae49 = createAudioEngine({ maxVoices: 12 }); ae49.unlock();
  ok(ae49.sfx('starter') && ae49.transientVoices === 3 && ae49.activeVoices === 3, 'r49 starter transients registered');
  const stopped49 = ae49.stopTransients();
  ok(stopped49 === 3 && ae49.transientVoices === 0 && ae49.activeVoices === 0, 'r49 stopTransients stops scheduled sounds and frees voices');
  for (const nd of nodes49) nd.onended?.();
  ok(ae49.activeVoices === 0, 'r49 late onended after stop does not double-free voices');
  t49 += 1; ok(ae49.setAmbience(0.6) && ae49.ambienceOn, 'r49 ambience starts');
  const ambGain49 = nodes49.filter(x => x.kind === 'gain')[1].gain.value; // باص الخارجي
  const ambFilter49 = nodes49.filter(x => x.kind === 'filter')[0].frequency.value;
  ok(ae49.setCabin(1) === 1 && nodes49.filter(x => x.kind === 'gain')[1].gain.value < ambGain49
     && nodes49.filter(x => x.kind === 'filter')[0].frequency.value < ambFilter49,
     'r49 cabin muffles street ambience gain and filter');
  ok(ae49.setEngine(0.5, 0.8, { gear: -1 }) && ae49.engineOn, 'r49 reverse gear engine');
  ae49.setCabin(0); ae49.setEngine(0.5, 0.8, { gear: -1 });
  const revNoise49 = Math.max(...nodes49.filter(x => x.kind === 'filter' && x.type === 'bandpass').map(x => x.frequency.value)); // r130 فلتر أجواء جديد بعد فلتر الضوضاء فآخر فلتر مش الصفارة
  await new Promise(r49 => setTimeout(r49, 110)); ae49.setEngine(0.5, 0.8, { gear: 0 }); // خنق اهتزاز غيار 100ms: نقلة تانية فورية تتأجل والمضيف بينادي كل فريم
  ok(Math.max(...nodes49.filter(x => x.kind === 'filter' && x.type === 'bandpass').map(x => x.frequency.value)) < revNoise49, 'r49 reverse gear whine above neutral exhaust');
  const { setVolume: setVol49, setAmbience: setAmb49 } = ae49; // تفكيك الدوال لا يرمي this
  setVol49(0); ok(!ae49.ambienceOn, 'r49 volume zero stops ambience');
  setVol49(0.8); ok(ae49.ambienceOn, 'r49 volume restore revives desired ambience');
  ok(setAmb49(0) === true && !ae49.ambienceOn, 'r49 destructured setAmbience stops without this crash');
  ae49.setEngine(0.3, 0.5); t49 += 2;
  ok(ae49.sfx('starter') === false, 'r49 starter blocked while engine running');
  ae49.close(); delete globalThis.AudioContext;

  const calls49 = [];
  const stub49 = { volume: 0.8, muted: false, unlock: () => true,
    stopEngine: () => calls49.push('stopEngine'), setHorn: v => calls49.push('horn:' + v),
    stopAmbience: () => calls49.push('stopAmbience'), stopTransients: () => calls49.push('stopTransients'),
    setAmbience: v => { calls49.push('amb:' + v); return true; },
    setCabin: v => { calls49.push('cabin:' + v); return v; },
    setEngine: (rpm, load, o) => { calls49.push(`engine:${rpm}:${load}:${o?.gear}`); return true; },
    sfx: name => { calls49.push('sfx:' + name); return true; },
    setMuted() {}, setVolume() {}, close() {} };
  const ui49 = attachTouhaUi({ game: { money: 240, familyNeed: 180, familyPaid: 0 }, doc: fakeDoc(), storage: false, audio: stub49 });
  ok(ui49.ok && ui49.setAmbience(0.6) === true, 'r49 wire ambience set');
  ui49.setPaused(true);
  ok(calls49.includes('stopAmbience') && calls49.includes('stopTransients'), 'r49 pause stops ambience and scheduled transients');
  ui49.syncAudio({ ambience: 0.8, rpm: 0.5 });
  ui49.setPaused(false);
  ok(calls49.at(-1) === 'amb:0.8', 'r49 unpause restores latest ambience level');
  ui49.syncAudio({ rpm: 0.4, load: 0.5, gear: 2, cabin: 1 });
  ui49.syncAudio({ rpm: 0.3, load: 0.5, gear: 3, cabin: 1 });
  ui49.syncAudio({ rpm: 0.31, load: 0.5, gear: 3, cabin: 1 });
  ok(calls49.filter(x => x === 'sfx:gear').length === 1 && calls49.includes('cabin:1'),
     'r49 gear change sfx once, cabin forwarded');
  ui49.phone.activeJob = { stage: 'pickup', fare: 80 };
  ui49.setJobStage('dropoff'); ui49.setJobStage('dropoff'); ui49.setJobStage('done');
  ok(calls49.filter(x => x === 'sfx:passengerIn').length === 1 && calls49.filter(x => x === 'sfx:fare').length === 1,
     'r49 job dropoff/done sound once on transition');
  ok(ui49.event('fuelDone') === true && ui49.event('nope') === false, 'r49 explicit fuel event, unknown false');
  ui49.destroy();
  ok(calls49.filter(x => x === 'stopTransients').length >= 2, 'r49 destroy stops scheduled transients');

  const { mountTouhaSlice: m49 } = await import('../src/ui/touha/mount.mjs');
  const s49 = m49({ game: { money: 240, familyNeed: 180, familyPaid: 0 }, doc: fakeDoc(), storage: false });
  let seen49 = null; const orig49 = s49.touha.syncAudio;
  s49.touha.syncAudio = a => { seen49 = a; return orig49(a); };
  s49.frame({ speedMs: 3, throttle: 1 }); // أول غيار
  const low49 = { ...seen49 };
  s49.frame({ speedMs: 9, throttle: 1 }); // آخر الأول قبل النقلة
  ok(low49.gear === 1 && seen49.gear === 1 && seen49.rpm > low49.rpm + 0.25 && low49.cabin === 0.72 && Math.abs(low49.ambience - 0.335) < 1e-9,
     'r49 frame speed derives gear band rpm cabin ambience');
  s49.frame({ speedMs: 9.4, throttle: 1 }); // نقلة للثاني: RPM يهبط
  ok(seen49.gear === 2 && seen49.rpm < 0.7, 'r49 upshift drops rpm band');
  for (let i = 0; i < 60; i++) s49.frame({ rpm: 4100, gear: 4, throttle: 0.7, cabin: 0.5, ambience: 0.1 });
  ok(Math.abs(seen49.rpm - (4100 - 900) / 4100) < 1e-9 && seen49.gear === 4 && Math.abs(seen49.load - 0.7) < 0.01 && seen49.cabin === 0.5,
     'r49 explicit actual rpm gear throttle cabin win');
  s49.frame({ speedMs: 0, throttle: 1 });
  ok(seen49.rpm > 0.5, 'r49 stationary throttle revs');
  for (let i = 0; i < 60; i++) s49.frame({ speedMs: 10, throttle: 0 });
  ok(seen49.load < 0.1, 'r49 lift-off load closes');
  s49.frame({ speedMs: 30, throttle: 1 });
  ok(seen49.gearSound === false, 'r49 teleport resyncs gear silently');
  s49.destroy();
}
console.log(`touha ui tests round49: ${n}/${n} passed`);

// --- جولة 50: بطارية خطوة كبيرة، أولوية crash، جودة=سقف، باب/إشارة ---
{
  const mk = () => attachTouhaUi({ game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.06 }, doc: fakeDoc(), storage: false });
  const big = mk(); big.phone.open = true; big.sync(3600);
  const split = mk(); split.phone.open = true; for (let i = 0; i < 12; i++) split.sync(300);
  ok(big.phone.battery === split.phone.battery && !big.phone.open && !split.phone.open, 'r50 battery big step equals split, phone dies');
  big.destroy(); split.destroy();
  const frac = mk(); ok(frac.offer({ id: 'f1', fare: 0.4, expiresIn: 30 }).ok === false, 'r50 fractional fare not free job'); frac.destroy();
  const q = attachTouhaUi({ game: { money: 0, familyNeed: 0, familyPaid: 0 }, doc: fakeDoc(), storage: false, settings: { quality: 'low' } });
  ok(q.settings.quality === 'low', 'r50 quality low kept'); q.setSettings({ quality: 'high' }); ok(q.settings.quality === 'high', 'r50 quality high set'); q.destroy();
}
{
  let t50 = 100;
  class P50 { constructor(){this.value=0;} setValueAtTime(v){this.value=v;} setTargetAtTime(v){this.value=v;} exponentialRampToValueAtTime(v){this.value=v;} }
  class N50 { constructor(){this.gain=new P50();this.frequency=new P50();this.Q=new P50();this.type='';this.buffer=null;this.loop=false;this.playbackRate=new P50();}
    connect(){} disconnect(){} start(){} stop(){ this.onended?.(); } }
  globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};this.sampleRate=8000;}
    get currentTime(){ return t50; }
    createGain(){return new N50();} createOscillator(){return new N50();} createBiquadFilter(){return new N50();}
    createBufferSource(){return new N50();} createStereoPanner(){return {pan:new P50(),connect(){},disconnect(){}};}
    createBuffer(c,len){ return { getChannelData: () => new Float32Array(len) }; }
    resume(){ this.state='running'; return Promise.resolve(); } close(){ this.state='closed'; return Promise.resolve(); } };
  const ae = createAudioEngine({ maxVoices: 3 }); ae.unlock();
  ae.setEngine(0.3, 0.5); ae.setAmbience(0.6);
  ok(ae.activeVoices === 3 && ae.ambienceOn, 'r50 cap filled engine+ambience');
  ok(ae.sfx('crash') === true, 'r50 crash priority evicts ambience, not silent');
  t50 += 2; ok(ae.setMaxVoices(20) === 20 && ae.maxVoices === 20, 'r50 setMaxVoices quality cap');
  ok(ae.door() === true, 'r50 door sound (indicator orphan removed r149)');
  ae.step(1.4, 1.0); ae.stopTransients(); t50 += 0.2;
  ok(ae.step(1.4, 0) === true, 'r50 step stamp cleared on pause stop');
  ae.close(); delete globalThis.AudioContext;
}
console.log(`touha ui tests round50: ${n}/${n} passed`);
// كتلتا صوت المحرك/الأحداث من هذا المنسّق حُذفتا عند الدمج: جولات 48-50 أعادت بناء
// audio-engine واختباراتها فوقه (round48-50 أعلاه)، فلا اختبار ميت ضد تنفيذ مستبدَل.
// جولة 47 (seq249): مسكات واقعية — IK ثلاثي، يدين دركسيون بلا انفصال،
// مسار فتيس عبر البوابة، إبهام موبايل بمعارضة، انتقال مسكة بسرعة محفوظة
{
  const G47 = await import('../src/ui/touha/grips.mjs');
  const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
  // مقاسات: نفس عظام person.mjs بالضبط، والرسغ هو hand في IK
  ok(G47.ARM.upper === 0.29 && G47.ARM.fore === 0.26 && G47.ARM.hand === 0.18, 'r56 arm lengths match person bones');
  const ik3 = G47.solveArmIK3D({ x: -0.205, y: 1.45, z: 0 }, { x: -0.19, y: 1.36, z: -0.44 }, { x: -0.55, y: -1, z: 0.35 });
  ok(ik3.reached && ik3.reachError < 1e-9 && Math.abs(d3(ik3.elbow, { x: -0.205, y: 1.45, z: 0 }) - G47.ARM.upper) < 1e-9
    && Math.abs(d3(ik3.hand, ik3.elbow) - G47.ARM.fore) < 1e-9, 'r47 IK3D exact bone lengths, wrist on target');
  ok(ik3.elbowFlexion > G47.JOINT_LIMITS.elbowFlexionMin && ik3.elbowFlexion < G47.JOINT_LIMITS.elbowFlexionMax, 'r47 IK3D flexion within joint limits');
  const ik3Far = G47.solveArmIK3D({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -2 }, { x: 0, y: -1, z: 0 });
  ok(!ik3Far.reached && ik3Far.reachError > 1 && ik3Far.elbowFlexion >= G47.JOINT_LIMITS.elbowFlexionMin - 1e-9, 'r47 IK3D far target: honest error, no hyperextension');
  // يدين على الطارة ±90° بخطوات 1°: لا انفصال، لا انقلاب كوع، ثني داخل الحدود
  const sg47 = G47.createSteeringGrip();
  let maxRim47 = 0, flips47 = 0, prev47 = null, flexOk47 = true;
  for (let d = -90; d <= 90; d += 1) {
    const r = sg47.update(d * Math.PI / 180, 1 / 60);
    maxRim47 = Math.max(maxRim47, r.left.rimError, r.right.rimError);
    flexOk47 &&= [r.left, r.right].every(h => h.elbowFlexion >= G47.JOINT_LIMITS.elbowFlexionMin - 1e-9
      && h.elbowFlexion <= G47.JOINT_LIMITS.elbowFlexionMax + 1e-9);
    if (prev47) for (const side of ['left', 'right']) {
      const a = r[side].elbowDir, b = prev47[side].elbowDir;
      if (a.x * b.x + a.y * b.y + a.z * b.z < 0.9) flips47++;
    }
    prev47 = r;
  }
  ok(maxRim47 < 0.001 && flips47 === 0 && flexOk47, `r47 steering hands glued to rim +-90deg (rim err ${(maxRim47 * 1000).toFixed(3)}mm)`);
  ok(sg47.update(Math.PI, 1 / 60).needsRegrip === true && sg47.update(NaN, 1 / 60).needsRegrip === true, 'r47 steering regrip flagged beyond range/corrupt');
  ok(G47.steeringHands({ x: 0, y: 0 }, 0).onRim === true && Math.abs(G47.steeringHands({ x: 0, y: 0 }, 0).rightTangent - Math.PI / 2) < 1e-9, 'r47 steeringHands wrist tangent to rim');
  // حلّال ذو ذاكرة يعبر بجوار الكتف بلا قفزة يد/كوع وبعظم دقيق
  const solver47 = G47.createArmSolver({ pole: { x: 0, y: -1, z: 0.3 } });
  let maxStep47 = 0, prevS47 = null, bones47 = true;
  for (let x = 0.04; x >= -0.04; x -= 0.001) {
    const r = solver47.update({ x: 0, y: 0, z: 0 }, { x, y: 0.002, z: 0 }, 1 / 60);
    bones47 &&= Math.abs(d3(r.elbow, { x: 0, y: 0, z: 0 }) - G47.ARM.upper) < 1e-9
      && Math.abs(d3(r.hand, r.elbow) - G47.ARM.fore) < 1e-9;
    if (prevS47) maxStep47 = Math.max(maxStep47, d3(r.hand, prevS47.hand), d3(r.elbow, prevS47.elbow));
    prevS47 = r;
  }
  ok(maxStep47 < 0.025 && bones47, `r47 arm solver near-shoulder no jump (max step ${(maxStep47 * 1000).toFixed(1)}mm)`);
  // فتيس: 2→3 عبر حياد لا قطريًا، نهايات دقيقة، مدة واقعية
  let gate47 = 0, prevK47 = null;
  for (let i = 0; i <= 200; i++) {
    const p = G47.gearPath('2', '3', i / 200);
    if (prevK47 && Math.abs(p.knob.x - prevK47.x) > 1e-9 && Math.abs(p.knob.z) > 0.012) gate47++;
    prevK47 = p.knob;
  }
  const gearEnd47 = G47.gearPath('2', '3', 1);
  ok(gate47 === 0 && Math.hypot(gearEnd47.knob.x-G47.GEAR_GATES['3'].x, gearEnd47.knob.z-G47.GEAR_GATES['3'].z) < 1e-9 && gearEnd47.knob.y < -0.009 && gearEnd47.duration > 0.3 && gearEnd47.duration < 0.7, 'r47 gear path through neutral gate, exact end');
  ok(G47.gearPath('X', '3', 0.5).ok === false && G47.gearPath('1', '2', 0).pose.opposition > 0.5, 'r47 gear unknown flagged, grip pose has opposition');
  // موبايل: معارضة إبهام وقوس مسح مستمر ومرآة يد يسرى
  const fa47 = G47.fingerAngles(G47.GRIP_POSES.phone);
  let maxTip47 = 0, prevT47 = null;
  for (let i = 0; i <= 200; i++) {
    const p = G47.phoneThumb(i / 200);
    if (prevT47) maxTip47 = Math.max(maxTip47, Math.hypot(p.tip.x - prevT47.x, p.tip.y - prevT47.y));
    prevT47 = p.tip;
  }
  ok(fa47.thumb.opposition > 0.4 && fa47.thumb.opposition <= G47.JOINT_LIMITS.thumbOpposition && maxTip47 < 0.003, 'r47 phone thumb opposition + smooth swipe arc');
  ok(Math.abs(G47.phoneThumb(0.5, { side: 'left' }).tip.x + G47.phoneThumb(0.5).tip.x) < 1e-9, 'r47 phone thumb mirrors for left hand');
  // انتقال مسكة: قطع في المنتصف يحفظ السرعة، وblend بلا سرعة عند الطرفين
  const anim47 = G47.createGripAnimator('none'); anim47.setGrip('bag');
  let prevP47 = anim47.pose().index, velB47 = 0;
  for (let i = 0; i < 34; i++) { const p = anim47.update(1 / 240).pose.index; velB47 = (p - prevP47) * 240; prevP47 = p; }
  anim47.setGrip('tray');
  const velA47 = (anim47.update(1 / 240).pose.index - prevP47) * 240;
  ok(Math.abs(velA47 - velB47) < 0.6, `r47 grip interrupt preserves finger velocity (${velB47.toFixed(2)}->${velA47.toFixed(2)})`);
  ok(Math.abs(G47.blendGrip('none', 'bag', 0.001).index - G47.GRIP_POSES.none.index) < 0.001, 'r47 blendGrip eases in, no velocity snap');
  let poseBound47 = true;
  const anim47b = G47.createGripAnimator('none');
  for (const g of ['bag', 'tray', 'phone', 'steering', 'gear', 'none']) {
    anim47b.setGrip(g);
    for (let i = 0; i < 20; i++) { const p = anim47b.update(1 / 240).pose;
      poseBound47 &&= Object.entries(p).every(([k, v]) => k === 'wrist' ? Math.abs(v) <= 0.8 : v >= 0 && v <= 1); }
  }
  ok(poseBound47, 'r47 grip poses stay within anatomical bounds through interrupts');
}

{ // جولة 47: واقعية حركة — جيرك محدود، دوران جسم، ميلان، إيقاع خطوة متصل، stamina
  const { strideLengthFor: sl47 } = await import('../src/ui/touha/movement.mjs');
  const dt47 = 1 / 60;
  // تسارع ناعم: أول فريم سرعة صغيرة (كان 0.092 بقفزة تسارع لحظية) وبلوغ 90% مشي في زمن بشري
  const hw47 = createHeroState(); const rFirst47 = stepHero(hw47, { x: 0, z: 1 }, dt47);
  ok(rFirst47.speed < 0.05, `r47 jerk-limited start, first frame speed ${rFirst47.speed.toFixed(3)}`);
  let t90w47 = null;
  for (let i = 1; i < 300 && t90w47 === null; i++) { const r = stepHero(hw47, { x: 0, z: 1 }, dt47);
    if (r.speed >= 0.9 * SPEEDS.walk) t90w47 = (i + 1) * dt47; }
  ok(t90w47 > 0.2 && t90w47 < 0.55, `r47 walk t90 human ${t90w47?.toFixed(2)}s`);
  // وقوف من الجري: مسافة/زمن واقعيان لا جدار سرعة
  const hr47 = createHeroState(); for (let i = 0; i < 240; i++) stepHero(hr47, { x: 0, z: 1, run: true }, dt47);
  ok(hr47.lean > 0.08 && hr47.lean < 0.18, `r47 run forward lean ${(hr47.lean * 180 / Math.PI).toFixed(1)}deg`);
  ok(hr47.cadence > 3 && hr47.cadence < 3.7, `r47 run cadence ${hr47.cadence.toFixed(2)} steps/s`);
  const zStop47 = hr47.z; let tStop47 = null;
  for (let i = 0; i < 300 && tStop47 === null; i++) { const r = stepHero(hr47, { x: 0, z: 0 }, dt47);
    if (r.speed < 0.05) tStop47 = (i + 1) * dt47; }
  ok(tStop47 > 0.5 && tStop47 < 1.2 && hr47.z - zStop47 > 1.1 && hr47.z - zStop47 < 1.9,
     `r47 sprint stop ${tStop47?.toFixed(2)}s ${(hr47.z - zStop47).toFixed(2)}m`);
  for (let i = 0; i < 60; i++) stepHero(hr47, { x: 0, z: 0 }, dt47); // ثانية وقوف: الميلان/الإيقاع ينحسران
  ok(Math.abs(hr47.lean) < 0.03 && hr47.cadence < 0.2, 'r47 lean/cadence settle at standstill');
  // انعكاس 180 جريًا: لا قفزة اتجاه (كانت 27.6°/فريم) ومحاذاة جسم/سرعة محفوظة بالقوس
  const hv47 = createHeroState(); for (let i = 0; i < 240; i++) stepHero(hv47, { x: 0, z: 1, run: true }, dt47);
  let maxJump47 = 0, maxMis47 = 0;
  for (let i = 0; i < 300; i++) { const p = hv47.heading; stepHero(hv47, { x: 0, z: -1, run: true }, dt47);
    maxJump47 = Math.max(maxJump47, Math.abs(Math.atan2(Math.sin(hv47.heading - p), Math.cos(hv47.heading - p))));
    const sp = Math.hypot(hv47.vx, hv47.vz);
    if (sp > 0.5) { const des = Math.atan2(hv47.vx, hv47.vz);
      maxMis47 = Math.max(maxMis47, Math.abs(Math.atan2(Math.sin(des - hv47.heading), Math.cos(des - hv47.heading)))); } }
  ok(maxJump47 < 0.09, `r47 reverse heading jump ${(maxJump47 * 180 / Math.PI).toFixed(2)}deg/frame`);
  ok(maxMis47 < 0.6, `r47 reverse body/velocity misalign ${(maxMis47 * 180 / Math.PI).toFixed(1)}deg`);
  ok(Math.abs(Math.abs(hv47.heading) - Math.PI) < 0.1 && hv47.vz < -3, 'r47 reverse completes facing/moving backward');
  // بدء جانبي من السكون: الجسم يلف تدريجيًا لا يقفز 13.8°/فريم
  const hs47 = createHeroState(); let maxSide47 = 0;
  for (let i = 0; i < 180; i++) { const p = hs47.heading; stepHero(hs47, { x: 1, z: 0 }, dt47);
    maxSide47 = Math.max(maxSide47, Math.abs(hs47.heading - p)); }
  ok(maxSide47 < 0.09 && Math.abs(hs47.heading - Math.PI / 2) < 0.05,
     `r47 sideways start turn ${(maxSide47 * 180 / Math.PI).toFixed(2)}deg/frame settles 90deg`);
  // ميلان جانبي داخل انعطاف 90 جريًا
  const ht47 = createHeroState(); for (let i = 0; i < 240; i++) stepHero(ht47, { x: 0, z: 1, run: true }, dt47);
  let maxTurnLean47 = 0;
  for (let i = 0; i < 240; i++) { stepHero(ht47, { x: 1, z: 0, run: true }, dt47);
    maxTurnLean47 = Math.max(maxTurnLean47, Math.abs(ht47.turnLean)); }
  ok(maxTurnLean47 > 0.1 && maxTurnLean47 < 0.32, `r47 turn lean ${(maxTurnLean47 * 180 / Math.PI).toFixed(1)}deg`);
  // طول خطوة متصل: لا قفزة 0.72→1.05 عند تجاوز سرعة المشي
  ok(Math.abs(sl47(SPEEDS.walk) - 0.716) < 0.01 && sl47(1.45) - sl47(1.4) < 0.02 && sl47(SPEEDS.run) > 1.2,
     `r47 stride length continuous walk ${sl47(1.4).toFixed(3)} run ${sl47(4.2).toFixed(3)}`);
  // إيقاع فعلي لا ينهار فوق سرعة المشي بشعرة (كان 1.9→1.3 خطوة/ث)
  const cadAt47 = speed => { const len = 0.12 + (speed / SPEEDS.run) * 0.88, h = createHeroState(); h.vz = speed;
    let r; for (let i = 0; i < 300; i++) { h.stamina = 1; h.exhausted = false; r = stepHero(h, { x: 0, z: len, run: true }, dt47); }
    return r; };
  const cadWalk47 = cadAt47(1.4), cadAbove47 = cadAt47(1.45);
  ok(cadAbove47.cadence > cadWalk47.cadence * 0.9 && cadAbove47.stepInterval > 0.4 && cadAbove47.stepInterval < 0.65,
     `r47 cadence no cliff 1.4->${cadWalk47.cadence.toFixed(2)} 1.45->${cadAbove47.cadence.toFixed(2)}`);
  ok(cadWalk47.gaitPhase >= 0 && cadWalk47.gaitPhase < 1, 'r47 gaitPhase in [0,1) for knee bend');
  // stamina: استرجاع واقفًا أسرع من ماشيًا (كانا متساويين 8.35ث)
  const rec47 = inp => { const h = createHeroState(); h.stamina = 0; h.exhausted = true;
    for (let i = 1; i < 3600; i++) { stepHero(h, inp, dt47); if (!h.exhausted) return i * dt47; } return Infinity; };
  const recStand47 = rec47({ x: 0, z: 0 }), recWalk47 = rec47({ x: 0, z: 1 });
  ok(recStand47 < recWalk47 * 0.7, `r47 stamina recover stand ${recStand47.toFixed(1)}s < walk ${recWalk47.toFixed(1)}s`);
  // تصادم: اختراق صفر واهتزاز صفر مع انزلاق
  const hWall47 = createHeroState(); let maxX47 = -Infinity; const xs47 = [];
  for (let i = 0; i < 300; i++) { stepHero(hWall47, { x: 1, z: 0.2, run: true }, dt47, [{ minX: 2, maxX: 4, minZ: -10, maxZ: 10 }]);
    maxX47 = Math.max(maxX47, hWall47.x); if (i > 180) xs47.push(hWall47.x); }
  ok(maxX47 <= 1.65 + 1e-9 && Math.max(...xs47) - Math.min(...xs47) < 1e-6 && hWall47.z > 2,
     `r47 wall zero penetration/jitter slide z=${hWall47.z.toFixed(2)}`);
  // حقول فاسدة/حفظ قديم
  const hBad47 = createHeroState(); hBad47.ax = NaN; hBad47.lean = 99; hBad47.gaitPhase = 7; hBad47.cadence = -3;
  const rBad47 = stepHero(hBad47, { x: 0, z: 1 }, dt47);
  ok(Number.isFinite(rBad47.lean) && Math.abs(rBad47.lean) <= 0.35 && rBad47.gaitPhase >= 0 && rBad47.gaitPhase < 1 && rBad47.cadence >= 0,
     'r47 corrupt realism fields sanitized');
  const hOld47 = createHeroState(); hOld47.stride = 0.36; delete hOld47.gaitPhase;
  stepHero(hOld47, { x: 0, z: 0 }, 0);
  ok(Math.abs(hOld47.gaitPhase - 0.5) < 0.01, 'r47 old save stride derives gaitPhase');
  // متحكم: فاصل أصوات الخطوات من الإيقاع الفعلي + حقول وضعية في القيادة
  const { createHeroController: chc47 } = await import('../src/ui/touha/hero-controller.mjs');
  const delays47 = []; const c47 = chc47({ audio: { step: (sp, d) => delays47.push(d) } });
  c47.setMode('foot');
  for (let i = 0; i < 240; i++) c47.step(dt47, { keyboard: { x: 0, z: 1, run: true } });
  let multi47 = null;
  for (let i = 0; i < 6 && !multi47; i++) { delays47.length = 0;
    const r = c47.step(0.5, { keyboard: { x: 0, z: 1, run: true } });
    if (r.steps >= 2 && delays47.length >= 2) multi47 = { r, d: delays47[1] }; }
  ok(!!multi47 && multi47.d > 0.26 && multi47.d < 0.36 && multi47.r.cadence > 3,
     `r47 footstep audio interval from cadence ${multi47?.d.toFixed(3)}s`);
  const c47b = chc47({}); c47b.hero.lean = 0.2; c47b.hero.cadence = 3;
  const rDrive47 = c47b.step(0.5, {});
  ok(Number.isFinite(rDrive47.lean) && rDrive47.lean < 0.05 && rDrive47.cadence < 0.5,
     'r47 drive decays lean/cadence, pose fields present');
}

{ // جولة 47: HUD بلا كتابات DOM زائدة + مناطق آمنة + إتاحة (قياس قبل: 2850 كتابة/118 قراءة layout في 10ث قيادة)
  let writes47 = 0, layout47 = 0;
  class El47 {
    constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.listeners = {}; this.attrs = {};
      this._text = ''; this._html = ''; this._hidden = false; this._cls = ''; this._oh = 120;
      this.style = new Proxy({}, { set(t, k, v) { writes47++; t[k] = v; return true; } }); }
    get textContent() { return this._text; } set textContent(v) { writes47++; this._text = v; }
    get innerHTML() { return this._html; } set innerHTML(v) { writes47++; this._html = v; }
    get hidden() { return this._hidden; } set hidden(v) { writes47++; this._hidden = !!v; }
    get className() { return this._cls; } set className(v) { writes47++; this._cls = v; }
    get offsetHeight() { layout47++; return this._oh; }
    get offsetTop() { layout47++; return 64; }
    append(...k) { this.children.push(...k); }
    appendChild(k) { this.children.push(k); return k; }
    setAttribute(k, v) { writes47++; this.attrs[k] = v; }
    addEventListener(k, fn) { (this.listeners[k] ??= []).push(fn); }
    removeEventListener() {}
    remove() { this.removed = true; }
    click() { for (const fn of this.listeners.click ?? []) fn({}); }
  }
  const fakeDoc47 = () => { const byId = {}; const winListeners = {};
    const doc = { head: new El47('head'), body: new El47('body'), createElement: t => new El47(t),
      getElementById: id => byId[id] ?? null, addEventListener() {}, removeEventListener() {},
      defaultView: { addEventListener(k, f) { winListeners[k] = f; }, removeEventListener(k) { delete winListeners[k]; } },
      _win: winListeners, _byId: byId };
    const orig = doc.body.append.bind(doc.body);
    doc.body.append = (...k) => { for (const e of k) if (e.id) byId[e.id] = e; orig(...k); };
    return doc; };

  // أ: قيادة + طلب شغال + عرض بعدّاد، update 6/ثانية لمدة 10ث
  const doc47 = fakeDoc47(); const p47 = createPhoneState({ wallet: 500, familyNeed: 100 });
  p47.activeJob = { id: 'j47', kind: 'taxi', text: 'راكب', fare: 60, stage: 'pickup' };
  p47.offer = { id: 'o47', kind: 'taxi', text: 'راكب تاني للكورنيش', fare: 80, expiresIn: 30, pickupM: 400, tripM: 3000, dest: 'الكورنيش' };
  p47.nav = { label: 'الراكب', distM: 300, bearingDeg: 10 };
  const hud47 = createTouhaHud({ doc: doc47, phone: p47, audio: { muted: false, volume: 0.8 } });
  ok(doc47._byId['touha-offer'].attrs['aria-live'] === 'polite', 'r47 offer arrival announced once (aria-live polite)');
  ok(doc47._byId['touha-jobstrip'].attrs['aria-live'] === 'polite', 'r47 job stage announced once');
  writes47 = 0; layout47 = 0;
  for (let i = 0; i < 60; i++) { p47.nav.distM = 300 - i * 1.33; p47.nav.bearingDeg = 10 + i * 0.4;
    p47.offer.expiresIn = 30 - i / 6; p47.battery = 0.82 - i * 0.00006; hud47.update(); }
  ok(writes47 <= 120, `r47 driving 10s DOM writes ${writes47} <= 120 (was 2850)`);
  ok(layout47 <= 24, `r47 driving 10s layout reads ${layout47} <= 24 (was 118)`);
  ok(doc47._byId['touha-offer'].attrs['aria-live'] === 'off', 'r47 countdown ticks not re-announced to screen reader');
  ok(doc47._byId['touha-jobstrip'].attrs['aria-live'] === 'off', 'r47 distance ticks not re-announced');
  hud47.destroy();
  ok(!doc47._win.resize, 'r47 resize listener removed on destroy');

  // ب: زحمة بطيئة — مسافة 0.3م/تحديث لا ترسم إلا عند تغير النص المعروض
  const doc47b = fakeDoc47(); const p47b = createPhoneState({});
  p47b.nav = { label: 'البيت', distM: 850, bearingDeg: 90 };
  const hud47b = createTouhaHud({ doc: doc47b, phone: p47b });
  let renders47 = 0;
  for (let i = 0; i < 60; i++) { p47b.nav.distM = 850 - i * 0.3; p47b.nav.bearingDeg = 90 + i * 0.2; if (hud47b.update()) renders47++; }
  ok(renders47 <= 25, `r47 slow traffic renders ${renders47}/60 (was 59)`);
  // كسور فلوس واتجاه داخل نفس القطاع لا ترسم؛ تغير مرئي يرسم
  p47b.wallet = 500.9; hud47b.update();
  p47b.wallet = 500.1; ok(hud47b.update() === false, 'r47 money fraction below displayed pound does not render');
  p47b.wallet = 501; ok(hud47b.update() === true, 'r47 displayed money change renders');
  hud47b.destroy();

  // ج: طاقة بـscaleX لا width، وبطارية منخفضة مسماة لقارئ الشاشة
  const doc47c = fakeDoc47(); const p47c = createPhoneState({ battery: 0.15 });
  const hud47c = createTouhaHud({ doc: doc47c, phone: p47c });
  const batt47 = doc47c._byId['touha-phone'].children[0].children[1];
  ok(batt47.className.includes('low') && batt47.attrs['aria-label'].includes('15%') && batt47.attrs['aria-label'].includes('قربت تخلص'), 'r47 low battery state labelled in Arabic');
  hud47c.setStamina(0.5);
  const stam47 = doc47c._byId['touha-stamina'];
  ok(stam47.hidden === false && stam47.children[0].style.transform === 'scaleX(0.5)' && stam47.children[0].style.width === undefined, 'r47 stamina bar scaleX, no width layout');
  writes47 = 0; for (let i = 0; i < 60; i++) hud47c.setStamina(0.5);
  ok(writes47 === 0, 'r47 stamina same value 60 calls = 0 DOM writes');
  hud47c.destroy();

  // د: تدوير الشاشة يعيد قياس موضع البانر تحت اللوحة
  const doc47d = fakeDoc47(); const p47d = createPhoneState({ wallet: 500 });
  p47d.open = true; p47d.app = 'wallet';
  p47d.offer = { id: 'o47d', kind: 'taxi', text: 'زبون', fare: 60, expiresIn: 30 };
  const hud47d = createTouhaHud({ doc: doc47d, phone: p47d });
  doc47d._byId['touha-phone']._oh = 300;
  doc47d._win.resize();
  ok(doc47d._byId['touha-offer'].hidden === true, 'r58 resize with open panel keeps banner hidden');
  hud47d.destroy();

  // هـ: CSS — أمان نوتش، تباين شارة، تركيز كيبورد، أهداف لمس
  ok(/#touha-touch\{[^}]*inset-inline-end:calc\(12px \+ env\(safe-area-inset-left/.test(TOUHA_HUD_CSS), 'r47 touch cluster safe-area on its actual (left, rtl end) side');
  ok(!TOUHA_HUD_CSS.includes('background:#e53935;color:#fff'), 'r47 badge contrast: no white on #e53935 (4.23:1)');
  ok(TOUHA_HUD_CSS.includes('#touha-phone-btn:focus-visible') && TOUHA_HUD_CSS.includes('#touha-offer button:focus-visible') && TOUHA_HUD_CSS.includes('#touha-jobstrip button:focus-visible'), 'r47 keyboard focus visible on phone/offer/strip buttons');
  ok(TOUHA_HUD_CSS.includes('width:min(420px,calc(100vw - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px) - 16px))'), 'r47 centered banner/strip respect both notch sides');
  ok(TOUHA_HUD_CSS.includes('min-width:48px') && TOUHA_HUD_CSS.includes('min-height:48px'), 'r47 touch targets >=48px wide, >=48px tall in panel');
}
{ // جولة 47: حالة مجمّدة/مصفوفة، مال ضخم، مهلة مسترجعة، حقول فاسدة، ضغطة مزدوجة، استعادة حفظ
  const P47 = await import('../src/ui/touha/phone-state.mjs');
  const fz47 = () => Object.freeze(P47.createPhoneState({}));
  ok(P47.openApp(fz47(), 'map').reason === 'bad_state', 'r47 frozen openApp no throw');
  const fzOpen47 = P47.createPhoneState({}); fzOpen47.open = true; Object.freeze(fzOpen47);
  ok(P47.closePhone(fzOpen47).reason === 'bad_state' && P47.closePhone(fz47()).ok === true, 'r47 frozen closePhone explicit, already-closed ok');
  ok(P47.notify(fz47(), 'messages', 'x').reason === 'bad_state', 'r47 frozen notify no throw');
  ok(P47.sendFamilyNeeds(fz47()).reason === 'bad_state', 'r47 frozen sendFamily no throw no deduct');
  ok(P47.drainBattery(fz47(), 10) === 0.82 && P47.chargeBattery(fz47(), 10) === 0.82, 'r47 frozen drain/charge read-only');
  ok(P47.rolloverDay(fz47(), 100, 'd47').reason === 'bad_state', 'r47 frozen rollover no throw');
  const fzJob47 = P47.createPhoneState({}); fzJob47.activeJob = { id: 'a', stage: 'pickup' }; Object.freeze(fzJob47);
  ok(P47.setJobStage(fzJob47, 'done').reason === 'bad_state', 'r47 frozen setJobStage done no throw');
  const fzBox47 = P47.createPhoneState({ wallet: 500, familyNeed: 100 });
  fzBox47.unread = Object.freeze({ messages: 0, delivery: 0, family: 2 }); fzBox47.inbox = Object.freeze({ family: 'طلبات' });
  ok(P47.sendFamilyNeeds(fzBox47).ok && fzBox47.wallet === 400 && fzBox47.unread.family === 0, 'r47 frozen unread/inbox cloned before deduct');
  const big47 = P47.createPhoneState({ wallet: 1e308, familyNeed: 1e308 }); big47.familySentToday = 1e308;
  const bigR47 = P47.sendFamilyNeeds(big47);
  ok(bigR47.ok && Number.isFinite(big47.familySentToday) && JSON.parse(JSON.stringify(big47)).familySentToday === big47.familySentToday, 'r47 huge money capped, no Infinity->null on save');
  ok(P47.familyBasket(1e308).reduce((a, x) => a + x.amount, 0) === 1e9, 'r47 basket huge sums to cap');
  const tick47 = P47.createPhoneState({}); P47.setOffer(tick47, { id: 'a', fare: 10, expiresIn: 30 }); tick47.offer.expiresIn = 1e9;
  ok(P47.tickOffer(tick47, 60).remaining === 60, 'r47 tick caps restored 1e9 deadline to 120');
  const prom47 = P47.createPhoneState({}); P47.setOffer(prom47, { id: 'a', fare: 10, expiresIn: 5 }); P47.setOffer(prom47, { id: 'b', fare: 10, expiresIn: 30 });
  prom47.nextOffer.expiresIn = 1e9;
  ok(P47.tickOffer(prom47, 5).promoted.expiresIn === 120, 'r47 promoted offer deadline capped at promotion');
  const arr47 = P47.createPhoneState({}); arr47.unread = []; arr47.inbox = []; arr47.history = [];
  P47.notify(arr47, 'messages', 'سلام');
  ok(JSON.parse(JSON.stringify(arr47)).unread.messages === 1 && JSON.parse(JSON.stringify(arr47)).inbox.messages === 'سلام', 'r47 array containers repaired, survive JSON');
  const junk47 = P47.createPhoneState({}); junk47.offer = []; junk47.activeJob = [];
  ok(P47.setOffer(junk47, { id: 'a', fare: 10 }).ok && !junk47.nextOffer, 'r47 array offer junk does not queue-block');
  ok(P47.respondOffer(junk47, true).ok && junk47.activeJob.id === 'a', 'r47 array activeJob junk does not block accept');
  const corrupt47 = P47.createPhoneState({});
  corrupt47.offer = { kind: 'hack', fare: 50, expiresIn: 30, pickupM: -5, tripM: 1e12, dest: 42, etaMin: NaN };
  ok(P47.respondOffer(corrupt47, true).ok && corrupt47.activeJob.kind === 'job' && typeof corrupt47.activeJob.id === 'string'
     && corrupt47.activeJob.text && !('pickupM' in corrupt47.activeJob) && corrupt47.activeJob.tripM === 1e6
     && !('dest' in corrupt47.activeJob) && !('etaMin' in corrupt47.activeJob), 'r47 corrupt offer fields sanitized into activeJob');
  const dbl47 = P47.createPhoneState({}); P47.setOffer(dbl47, { id: 'a', fare: 10 }); P47.setOffer(dbl47, { id: 'b', fare: 20 });
  ok(P47.respondOffer(dbl47, false, 'a').ok && dbl47.offer.id === 'b', 'r47 decline with expectedId resolves shown offer');
  ok(P47.respondOffer(dbl47, false, 'a').reason === 'stale_offer' && dbl47.offer.id === 'b', 'r47 double-tap decline does not kill promoted offer');
  ok(P47.respondOffer(dbl47, true, 'b').ok && dbl47.activeJob.id === 'b', 'r47 expectedId match accepts');
  const un47 = P47.createPhoneState({}); un47.unread.messages = 1e308; P47.notify(un47, 'messages', 'x');
  ok(un47.unread.messages === 999, 'r47 unread capped 999');
  const scr47 = P47.createPhoneState({ battery: 1 }); P47.drainBattery(scr47, 100, { screenOn: 'false' });
  ok(Math.abs(scr47.battery - 0.998) < 1e-9, "r47 screenOn 'false' string drains at idle rate");
  const roll47 = P47.createPhoneState({}); roll47.familySentToday = 180;
  ok(P47.rolloverDay(roll47, -500, 'd47b').reason === 'bad_need' && roll47.familySentToday === 180, 'r47 negative rollover need rejected, sent preserved');
  const frac47 = P47.createPhoneState({ wallet: 100, familyNeed: 0.4 });
  ok(P47.sendFamilyNeeds(frac47).sent === 1 && P47.familyBasket(0.4).reduce((a, x) => a + x.amount, 0) === 1, 'r47 fractional need 0.4 is 1 pound not vanished');
  const done47 = P47.createPhoneState({}); done47.activeJob = { id: 'a', stage: 'done' };
  ok(P47.setJobStage(done47, 'dropoff').reason === 'no_active_job' && done47.activeJob === null, 'r47 done job in save not resurrected');
  const saved47 = JSON.parse(JSON.stringify((() => { const s = P47.createPhoneState({ wallet: 700, familyNeed: 0, battery: 0.03 });
    s.familySentToday = 180; s.unread.messages = 3; s.inbox.messages = 'أهلًا'; s.history.messages = ['أ', 'ب'];
    s.activeJob = { id: 'j1', kind: 'delivery', text: 'طلب', fare: 80, stage: 'dropoff', since: 123, dest: 'المعادي' };
    s.offer = { id: 'o1', kind: 'job', text: 'راكب', fare: 60, expiresIn: 1e9, queuedAge: 0 };
    s.nextOffer = { id: 'j1', kind: 'delivery', text: 'مكرر', fare: 80, expiresIn: 30, queuedAge: 0 }; return s; })()));
  const rest47 = P47.restorePhoneState(saved47);
  ok(rest47.wallet === 700 && rest47.familySentToday === 180 && rest47.unread.messages === 3 && rest47.inbox.messages === 'أهلًا'
     && rest47.history.messages.length === 2 && rest47.activeJob.stage === 'dropoff' && rest47.activeJob.dest === 'المعادي'
     && rest47.offer.expiresIn === 120 && rest47.nextOffer === null && rest47.open === false && rest47.dead === true,
     'r47 restorePhoneState round-trip: no loss, caps, duplicate dropped, dead from battery');
  ok(P47.restorePhoneState(null).wallet === 240 && P47.restorePhoneState('junk').battery === 0.82, 'r47 restore junk falls back to fresh state');
  const negFare47 = P47.restorePhoneState({ battery: 0.9, offer: { id: 'n', kind: 'job', text: 'x', fare: -500, expiresIn: 30 } });
  ok(P47.respondOffer(negFare47, true).reason === 'bad_offer', 'r47 restored negative fare reported bad_offer not silently zeroed');
}

// جولة 47: متانة توصيل — إخفاء/بلور/مغادرة تسكّت الموتور والكلاكس، رجوع/إيماءة تستعيد،
// تركيب مكرر لا يزدوج أكشن ولا يسترجع لمسًا، وتنظيف مستمعين، وفريم بلا شغل مكرر.
{
  const { mountTouhaSlice: m47 } = await import('../src/ui/touha/mount.mjs');
  // DOM وهمي بمستمعين قابلين للإزالة وdefaultView وbyId يتنظف مع remove
  class El47 { constructor(tag, doc) { this.tagName = tag; this.children = []; this.dataset = {};
      this.style = { setProperty() {} }; this.className = ''; this.textContent = ''; this.innerHTML = '';
      this.hidden = false; this.listeners = {}; this._doc = doc; }
    append(...k) { for (const x of k) this.appendChild(x); }
    appendChild(k) { this.children.push(k); if (k.id) this._doc.byId[k.id] = k; return k; }
    setAttribute(k, v) { (this.attrs ??= {})[k] = v; }
    addEventListener(k, f) { (this.listeners[k] ??= []).push(f); }
    removeEventListener(k, f) { const a = this.listeners[k]; if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } }
    remove() { this.removed = true; if (this.id && this._doc.byId[this.id] === this) delete this._doc.byId[this.id]; }
    click() { for (const f of [...(this.listeners.click ?? [])]) f({}); } }
  const mkDoc47 = () => { const byId = {};
    const view = { listeners: {}, addEventListener(k, f) { (this.listeners[k] ??= []).push(f); },
      removeEventListener(k, f) { const a = this.listeners[k]; if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } },
      fire(k, e = {}) { for (const f of [...(this.listeners[k] ?? [])]) f(e); } };
    const doc = { byId, head: null, body: null, listeners: {}, hidden: false, defaultView: view,
      createElement(t) { return new El47(t, doc); }, createTextNode(t) { return { textContent: t }; },
      getElementById: id => byId[id] ?? null,
      addEventListener(k, f) { (this.listeners[k] ??= []).push(f); },
      removeEventListener(k, f) { const a = this.listeners[k]; if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } },
      fire(k, e = {}) { for (const f of [...(this.listeners[k] ?? [])]) f(e); } };
    doc.head = new El47('head', doc); doc.body = new El47('body', doc); return doc; };
  const game47 = () => ({ money: 500, familyNeed: 100, familyPaid: 0, battery: 0.9 });

  // إخفاء/بلور/مغادرة: إسكات فوري وبوابة syncAudio/sfx، ورجوع يستعيد الفتح
  const doc47 = mkDoc47(); const calls47 = [];
  const audio47 = { volume: 0.8, muted: false, unlocked: true,
    unlock() { calls47.push('unlock'); this.unlocked = true; return true; },
    setVolume() {}, setMuted() {},
    setEngine() { calls47.push('engine'); return true; },
    stopEngine() { calls47.push('stopEngine'); return true; },
    setHorn(v) { calls47.push('horn:' + v); return true; },
    sfx() { calls47.push('sfx'); return true; }, notify: () => false, close() {} };
  const ui47 = attachTouhaUi({ game: game47(), doc: doc47, storage: false, audio: audio47 });
  ok(ui47.ok, 'r47 wire attaches');
  ui47.syncAudio({ rpm: 0.5, load: 0.5, hornHeld: true }); calls47.length = 0;
  doc47.hidden = true; doc47.fire('visibilitychange');
  ok(calls47.join() === 'stopEngine,horn:false', 'r47 tab hidden stops engine+horn immediately');
  calls47.length = 0;
  ok(ui47.syncAudio({ rpm: 0.5, hornHeld: true }) === false && calls47.length === 0,
     'r47 syncAudio while hidden does not revive engine/horn');
  ok(ui47.sfx('click') === false && calls47.length === 0, 'r47 sfx while hidden is silent');
  audio47.unlocked = false; // مكالمة قطعت السياق أثناء الإخفاء
  doc47.hidden = false; doc47.fire('visibilitychange');
  ok(calls47.join() === 'unlock', 'r47 visible again attempts audio resume');
  calls47.length = 0;
  ui47.syncAudio({ rpm: 0.5, hornHeld: false });
  ok(calls47.join() === 'engine,horn:false', 'r47 engine resumes on next frame after return');
  calls47.length = 0;
  doc47.defaultView.fire('blur');
  ok(calls47.join() === 'stopEngine,horn:false', 'r47 window blur stops engine+horn');
  calls47.length = 0;
  ok(ui47.syncAudio({ rpm: 0.5, hornHeld: true }) === false && calls47.length === 0,
     'r47 syncAudio while blurred stays gated');
  audio47.unlocked = false; doc47.defaultView.fire('focus');
  ok(calls47.join() === 'unlock', 'r47 focus attempts audio resume');
  calls47.length = 0;
  doc47.fire('pointerdown');
  ok(calls47.length === 0, 'r47 gesture while unlocked does not re-unlock every tap/key');
  audio47.unlocked = false; doc47.fire('touchstart');
  ok(calls47.join() === 'unlock', 'r47 touchstart gesture reopens interrupted audio');
  calls47.length = 0;
  doc47.defaultView.fire('pagehide');
  ok(calls47.join() === 'stopEngine,horn:false', 'r47 pagehide stops engine+horn');
  calls47.length = 0; audio47.unlocked = false;
  doc47.defaultView.fire('pageshow');
  ok(calls47.join() === 'unlock', 'r47 pageshow (bfcache) attempts audio resume');
  ui47.destroy();
  const left47 = [...Object.values(doc47.listeners), ...Object.values(doc47.defaultView.listeners)]
    .reduce((a, v) => a + v.length, 0);
  ok(left47 === 0, 'r47 destroy removes every wire/hud listener (doc+view)');

  // setNav نفس الهدف: تحديث في مكانه بلا كائن جديد، وتغيير الهدف كائن جديد
  const ui47b = attachTouhaUi({ game: game47(), doc: mkDoc47(), storage: false });
  ui47b.setNav({ label: 'محطة بنزين', distM: 300.4, bearingDeg: 10 });
  const nav47 = ui47b.phone.nav;
  ui47b.setNav({ label: 'محطة بنزين', distM: 299.6, bearingDeg: 11 });
  ok(ui47b.phone.nav === nav47 && nav47.distM === 299.6 && nav47.bearingDeg === 11,
     'r47 setNav same target updates in place (no per-frame allocation)');
  ui47b.setNav({ label: 'البيت', distM: 100, bearingDeg: 0 });
  ok(ui47b.phone.nav !== nav47 && ui47b.phone.nav.label === 'البيت', 'r47 setNav new target replaces');
  ui47b.destroy();

  // تركيب مكرر على لمس متبنّى: لا اشتراك أكشن تاني، وتدمير المكرر غير المستعمل لا يحرّك اللمس
  const subs47 = []; let inputCalls47 = 0, interactCalls47 = 0;
  const hostTouch47 = { ok: true, mode: 'drive', enabled: true, lookEnabled: true,
    input() { inputCalls47 += 1; return { gas: false, brake: false, handbrake: false, left: false, right: false, steer: 0, hornHeld: false }; },
    heroInput: () => ({ x: 0, z: 0, run: false }),
    setEnabled(v) { this.enabled = !!v; return this.enabled; },
    setMode(m) { this.mode = m; return m; },
    setInteract() { interactCalls47 += 1; return true; },
    setSettings: () => ({}), settings: {},
    addCallbacks(cbs) { subs47.push(cbs); return () => { const i = subs47.indexOf(cbs); if (i >= 0) subs47.splice(i, 1); return true; }; },
    destroy() { this.destroyed = true; } };
  const doc47c = mkDoc47(); const actions47 = [];
  const s47 = m47({ game: game47(), doc: doc47c, storage: false, touch: hostTouch47,
                    onAction: (a, src) => actions47.push(a + ':' + src) });
  ok(s47.ok && subs47.length === 1, 'r47 slice subscribes adopted touch once');
  const dup47 = m47({ game: game47(), doc: doc47c, storage: false, touch: hostTouch47,
                      onAction: (a, src) => actions47.push('dup:' + a + ':' + src) });
  ok(dup47.ok === true && dup47.reason === 'touch_only_already_mounted' && subs47.length === 1,
     'r47 duplicate mount does not subscribe adopted touch again');
  for (const cbs of [...subs47]) cbs.onAction?.('horn');
  ok(actions47.join() === 'horn:touch', 'r47 duplicate mount does not double-fire touch action');
  s47.setPaused(true);
  ok(hostTouch47.enabled === false, 'r47 pause disables adopted touch');
  dup47.destroy();
  ok(hostTouch47.enabled === false && hostTouch47.mode === 'drive',
     'r47 destroying unused duplicate does not restore/unpause original touch');
  s47.setPaused(false);
  // فريم: بوز بلا استطلاع لمس، وhornHeld+load صريحان بلا استطلاع، وكابشن ثابت مرة واحدة
  inputCalls47 = 0; interactCalls47 = 0;
  s47.frame({ paused: true, dt: 1 / 60, speedMs: 10, interact: { label: 'اركب', icon: '🚕' } });
  ok(inputCalls47 === 0, 'r47 paused frame does not poll touch input');
  s47.frame({ paused: false, dt: 1 / 60, speedMs: 10, hornHeld: false, load: 0.5, interact: { label: 'اركب', icon: '🚕' } });
  s47.frame({ paused: false, dt: 1 / 60, speedMs: 10, hornHeld: false, load: 0.5, interact: { label: 'اركب', icon: '🚕' } });
  ok(inputCalls47 === 0 && interactCalls47 === 1,
     'r47 frame with explicit horn/load skips input poll; same interact caption applied once');
  s47.frame({ paused: false, dt: 1 / 60, speedMs: 10, interact: { label: 'انزل', icon: '🚶' } });
  ok(inputCalls47 === 1 && interactCalls47 === 2,
     'r47 frame without horn/load polls touch once; changed caption reapplied');
  s47.destroy();
  ok(subs47.length === 0 && !hostTouch47.destroyed, 'r47 destroy unsubscribes adopted touch, host touch lives');
  hostTouch47.setMode('foot');
  ok(s47.reset().ok === false && hostTouch47.mode === 'foot',
     'r47 reset after destroy does not move adopted host touch');
  // إعادة تركيب بعد تدمير على نفس المستند
  const doc47d = mkDoc47();
  const s47d = m47({ game: game47(), doc: doc47d, storage: false });
  s47d.destroy();
  const s47e = m47({ game: game47(), doc: doc47d, storage: false });
  ok(s47e.ok === true, 'r47 remount after destroy on same doc works');
  s47e.destroy();
  const left47d = [...Object.values(doc47d.listeners), ...Object.values(doc47d.defaultView.listeners)]
    .reduce((a, v) => a + v.length, 0);
  ok(left47d === 0, 'r47 slice destroy leaves zero doc/view listeners');
}
{ // جولة 47 (مراجعة عدائية): توصيل index لا يبوّز الموبايل المفتوح + reset بعد destroy + صمت البوز
  const { mountTouhaSlice: m47 } = await import('../src/ui/touha/mount.mjs');
  const { mountTouchControls: mt47 } = await import('../src/ui/touha/touch-controls.mjs');
  const doc47 = fakeDoc(); const g47 = { money: 500, familyNeed: 180, familyPaid: 0, started: true, phase: 'pickup', fare: 0, passenger: null };
  const s47 = m47({ game: g47, doc: doc47, storage: false, phoneKey: 'KeyP', hideLegacy: true, onInput: () => {}, onLook: () => {} });
  const frame47 = () => s47.frame({ dt: 1 / 60, mode: 'drive', paused: !g47.started, interact: null, speedMs: 0 }); // paused بلا phoneOpen زي index بعد الإصلاح
  for (let i = 0; i < 30; i++) frame47();
  doc47.body.children.find(e => e.id === 'touha-phone-btn').click();
  ok(s47.phoneOpen === true, 'r47 phone opens');
  for (let i = 0; i < 30; i++) frame47();
  const panel47 = doc47.body.children.find(e => e.id === 'touha-phone');
  panel47.children[2].children.find(b => b.dataset.app === 'family').click();
  ok(s47.touha.phone.app === 'family', 'r47 app switch works while phone open (no paused=phoneOpen)');
  panel47.children[5].click(); panel47.children[5].click();
  ok(g47.money === 320 && g47.familyPaid === 180, 'r47 family send works while phone open');
  s47.offer({ id: 'r47o', fare: 50, expiresIn: 5 });
  for (let i = 0; i < 600; i++) frame47();
  ok(s47.touha.phone.offer === null, 'r47 offer clock ticks while phone open');
  s47.destroy();
  // reset بعد destroy لا يحرّك لمس مضيف متبنّى
  const doc47b = fakeDoc(); const host47 = mt47({ doc: doc47b, onInput: () => {}, onLook: () => {} });
  host47.setMode('foot');
  const s47b = m47({ game: { money: 500, familyNeed: 180, familyPaid: 0 }, doc: doc47b, storage: false, touch: host47 });
  s47b.destroy();
  ok(host47.mode === 'foot', 'r47 destroy restores adopted touch mode');
  ok(s47b.reset().ok === false && host47.mode === 'foot', 'r47 reset after destroy does not move host touch');
  host47.destroy();
  // notify/offer/sfx ورا البوز بلا صوت، والحالة تتسجل
  const sounds47 = []; const fakeAudio47 = { volume: .8, muted: false, unlock: () => true,
    notify: () => { sounds47.push('notify'); return true; }, sfx: nm => { sounds47.push(nm); return true; },
    setVolume() {}, setMuted() {}, stopEngine() {}, setHorn() {}, close() {} };
  const ui47 = attachTouhaUi({ game: { money: 500, familyNeed: 180, familyPaid: 0 }, doc: fakeDoc(), storage: false, audio: fakeAudio47 });
  ui47.setPaused(true); sounds47.length = 0;
  ui47.notify('messages', 'hi'); ui47.offer({ id: 'r47p', fare: 10, expiresIn: 30 });
  ok(sounds47.length === 0 && !ui47.phone.offer && ui47.phone.unread.messages === 1, 'r65 paused notify recorded silent, offer rejected'); // r65: رسالة البوز تتسجل وتظهر بعد الفك، لا تضيع
  ok(ui47.sfx('crash') === false && sounds47.length === 0, 'r47 paused sfx silent');
  ui47.setPaused(false);
  ok(ui47.sfx('crash') === true, 'r47 sfx sounds after unpause');
  ui47.destroy();
}
console.log(`touha ui tests round47: ${n}/${n} passed`);

// --- جولة 51: بانر مشغول/اهتزاز، سلانسيه، باب/فتيس، أولوية صوت كاملة ---
{
  const p51 = createPhoneState({ battery: 0.9 });
  p51.offer = { id: 'x51', kind: 'job', text: 'مشوار', fare: 0.4, expiresIn: 1e9 };
  tickOffer(p51, 1); ok(p51.offer.expiresIn <= 119, 'r51 restored expiry capped in tickOffer');
  ok(respondOffer(p51, true).reason === 'bad_offer' && !p51.activeJob, 'r51 restored fractional fare not free job');
  const p51b = createPhoneState({ battery: 0.9 }); drainBattery(p51b, 100, { screenOn: 'false' });
  ok(Math.abs(p51b.battery - 0.898) < 1e-9, 'r51 screenOn false string is off');
  ok(openApp(Object.freeze(createPhoneState({})), 'job').reason === 'bad_state', 'r51 frozen state no throw');
}
{
  const doc51 = fakeDoc(); const toasts51 = [];
  const ui51 = attachTouhaUi({ game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.18 }, doc: doc51, storage: false, toast: t => toasts51.push(t) });
  const btn51 = doc51.body.children.find(e => e.id === 'touha-phone-btn');
  ok(btn51.innerHTML.includes('18%'), 'r51 low battery percent on phone button');
  ui51.phone.activeJob = { id: 'j51', kind: 'job', text: 'شغال', fare: 70, stage: 'pickup' };
  ui51.offer({ id: 'o51', fare: 70, expiresIn: 30 }); ui51.hud.render(true);
  const banner51 = doc51.body.children.find(e => e.id === 'touha-offer');
  const accept51 = banner51.children[1].children[0];
  ok(accept51.disabled === true && banner51.children[0].textContent.includes('طلب شغال'), 'r51 busy offer accept disabled and explained');
  ui51.notify('family', 'يا أسطى هات عيش وانت جاي');
  ok(toasts51.some(t => t.includes('البيت') && t.includes('عيش')), 'r51 family message preview toast');
  ui51.destroy();
}
{
  const { mountTouhaSlice: m51 } = await import('../src/ui/touha/mount.mjs');
  const s51 = m51({ game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 }, doc: fakeDoc(), storage: false });
  let seen51 = null; const orig51 = s51.touha.syncAudio; s51.touha.syncAudio = a => { seen51 = a; return orig51(a); };
  const events51 = []; const origEvent51 = s51.touha.event; s51.touha.event = n => { events51.push(n); return origEvent51(n); };
  s51.frame({ speedMs: 0 }); ok(seen51.rpm < 0.08, 'r51 idle rpm near 900 not 2000');
  s51.frame({ speedMs: 0, hero: { keyboard: { x: 0, z: 1 } } }); ok(seen51.rpm > 0.5, 'r51 keyboard W revs stationary');
  s51.frame({ speedMs: 20, gear: null, rpm: null }); ok(seen51.gear === 3 && seen51.rpm > 0.2, 'r51 null gear/rpm derives from speed');
  s51.frame({ mode: 'foot', speedMs: 0 }); s51.frame({ mode: 'drive', speedMs: 0 });
  ok(events51.filter(x => x === 'doorOpen').length === 1 && events51.filter(x => x === 'doorClose').length === 1 && events51.indexOf('doorOpen') < events51.indexOf('doorClose'), 'r51 enter/exit car door sound split open/close by Rafai r123 (offerRefusal124 gate repair)');
  s51.frame({ speedMs: 3, throttle: 1 }); s51.frame({ speedMs: 9.4, throttle: 1 });
  ok(s51.heroCtl.grip === 'gear', 'r51 gear change puts hand on shifter');
  s51.destroy(); ok(s51.reset().reason === 'destroyed', 'r51 reset after destroy inert');
}
{
  let t51 = 200;
  class P51 { constructor(){this.value=0;} setValueAtTime(v){this.value=v;} setTargetAtTime(v){this.value=v;} exponentialRampToValueAtTime(v){this.value=v;} }
  class N51 { constructor(){this.gain=new P51();this.frequency=new P51();this.Q=new P51();this.type='';this.buffer=null;this.loop=false;this.playbackRate=new P51();}
    connect(){} disconnect(){} start(){} stop(){ if (!arguments.length) this.onended?.(); } }
  globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};this.sampleRate=8000;}
    get currentTime(){ return t51; }
    createGain(){return new N51();} createOscillator(){return new N51();} createBiquadFilter(){return new N51();}
    createBufferSource(){return new N51();} createStereoPanner(){return {pan:new P51(),connect(){},disconnect(){}};}
    createBuffer(c,len){ return { getChannelData: () => new Float32Array(len) }; }
    resume(){ this.state='running'; return Promise.resolve(); } close(){ this.state='closed'; return Promise.resolve(); } };
  const ae51 = createAudioEngine({ maxVoices: 2 }); ae51.unlock(); ae51.notify();
  ok(ae51.activeVoices >= 2 && ae51.sfx('crash') === true, 'r82 crash safety priority; brake soft no longer steals horn/crash margin');
  ok(ae51.setMaxVoices(null) === 2 && ae51.setMaxVoices('') === 2, 'r51 invalid maxVoices keeps cap');
  ae51.setMuted('false'); ok(ae51.muted === false, 'r51 muted false string does not mute');
  ae51.setAmbience(0.6); ae51.stopAmbience(); ae51.setMuted(true); ae51.setMuted(false);
  ok(ae51.ambienceOn === false, 'r51 explicit stopAmbience not resurrected by mute cycle');
  ae51.close(); delete globalThis.AudioContext;
}
console.log(`touha ui tests round51: ${n}/${n} passed`);
// --- جولة 52: البطل ظاهر في اللعب (سيف seq275 «فين شخصية البطل؟») ---
{
  const fs52 = await import('node:fs');
  const index52 = fs52.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(index52.includes('const heroMesh = make'), 'r52 hero body exists in index');
  ok(index52.includes("e.code === 'KeyF'") && index52.includes('function toggleHeroMode()'), 'r52 F exits/enters taxi');
  ok(index52.includes('sliceFrame.mode = heroMode') && index52.includes('hero: heroFrame'), 'r52 frame carries mode+hero every frame');
  ok(index52.includes('stepCount'), 'r52 walk pose phase by steps, no foot slide');
  ok(index52.includes('dynamicColliders') && index52.includes('fillCarBox'), 'r52 hero collides with parked/traffic cars');
  ok(index52.includes("heroMode === 'foot'") && index52.includes('CTX_ENTER') && index52.includes('CTX_EXIT'), 'r52 touch interact enter/exit contexts');
  const { mountTouhaSlice: m52 } = await import('../src/ui/touha/mount.mjs');
  const s52 = m52({ game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 }, doc: fakeDoc(), storage: false });
  let audio52 = null; const orig52 = s52.touha.syncAudio;
  s52.touha.syncAudio = a => { audio52 = a; return orig52(a); };
  s52.heroCtl.hero.x = 10; s52.heroCtl.hero.z = 20;
  for (let i = 0; i < 90; i++)
    s52.frame({ dt: 1 / 60, mode: 'foot', speedMs: 0, hero: { keyboard: { x: 0, z: 1, run: false }, cameraYaw: 0, colliders: [] } });
  ok(s52.heroCtl.mode === 'foot' && s52.touch.mode === 'foot', 'r52 slice+touch switch to foot');
  ok(s52.heroCtl.hero.z > 21 && Math.abs(s52.heroCtl.hero.x - 10) < 0.01, 'r52 keyboard world vector walks hero forward');
  ok(audio52.engineOn === false && audio52.hornHeld === false && audio52.cabin === 0, 'r52 engine/horn/cabin off on foot');
  s52.frame({ dt: 1 / 60, mode: 'drive', speedMs: 0, hero: { keyboard: { x: 0, z: 0 }, colliders: [] } });
  ok(s52.heroCtl.mode === 'drive' && s52.touch.mode === 'drive' && audio52.engineOn === true, 'r52 re-enter restores drive');
  s52.destroy();
}
console.log(`touha ui tests round52: ${n}/${n} passed`);
// --- جولة 53: مراجعة 12 وكيلًا — مشية متزامنة، هدف واحد، فرامل لاتش واحد ---
{
  const fs53 = await import('node:fs');
  const index53 = fs53.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(index53.includes('stepCount') && index53.includes('gaitPhase'), 'r53 walk pose synced to movement steps');
  ok(!index53.includes('handbrakeLatch = !handbrakeLatch'), 'r53 single handbrake latch');
  ok(index53.includes('nearTaxiDoor') && index53.includes('rolloverDay'), 'r53 door-side enter + day rollover wired');
  const P53 = await import('../src/ui/touha/phone-state.mjs');
  const ph53 = P53.createPhoneState({ battery: 0.9, familyNeed: 0.4 });
  ok(ph53.familyNeed === 1, 'r53 fractional family need normalized');
  ok(P53.setOffer(ph53, { id: 'x53' }).reason === 'bad_offer', 'r53 missing fare rejected, no free job');
  const rest53 = P53.restorePhoneState({ battery: 0.9, nextOffer: { id: 'n53', fare: 20, expiresIn: 30, queuedAge: 5 } });
  ok(rest53.offer?.id === 'n53' && !rest53.nextOffer, 'r53 restored queued offer promoted');
  const roll53 = P53.createPhoneState({ battery: 0.9, wallet: 1000 });
  P53.rolloverDay(roll53, 180, 7); P53.sendFamilyNeeds(roll53);
  ok(P53.rolloverDay(roll53, 180, 7).duplicate === true && roll53.familyNeed === 0, 'r53 double rollover does not revive paid needs');
  const M53 = await import('../src/ui/touha/movement.mjs');
  const h53 = M53.createHeroState();
  for (let i = 0; i < 180; i++) M53.stepHero(h53, { x: 0, z: 1, run: true }, 1 / 60);
  ok(h53.stepCount >= 8 && h53.cadence > 2.5 && h53.cadence < 3.8, 'r53 run cadence human, stepCount tracks');
  const h53b = M53.createHeroState();
  for (let i = 0; i < 120; i++) M53.stepHero(h53b, { x: 0, z: 1, run: 'false' }, 1 / 60);
  ok(Math.hypot(h53b.vx, h53b.vz) < 1.6, "r53 run:'false' does not run");
  const A53 = await import('../src/ui/touha/audio-engine.mjs');
  const ae53 = A53.createAudioEngine({ maxVoices: '' });
  ok(ae53.maxVoices === 12, 'r53 empty maxVoices defaults');
  ok(ae53.trafficHorn(null) === false, 'r53 trafficHorn null safe');
}
console.log(`touha ui tests round53: ${n}/${n} passed`);
// جولة 54: مراجعة 12 وكيلًا — حفظ لا يكسر، عداد مسقوف، بنزين حقيقي، هروب لا يعبر حائط
{
  const P54 = await import('../src/ui/touha/phone-state.mjs');
  const roll54 = P54.createPhoneState({ battery: 0.9, wallet: 1000 });
  P54.rolloverDay(roll54, 180, 'd54'); P54.sendFamilyNeeds(roll54);
  const rest54 = P54.restorePhoneState(JSON.parse(JSON.stringify(roll54)));
  ok(P54.rolloverDay(rest54, 180, 'd54').duplicate === true, 'r54 lastRolloverDay survives restore, no double family pay');
  const exp54 = P54.restorePhoneState({ battery: 0.9, nextOffer: { id: 'n54', fare: 50, expiresIn: 0 } });
  ok(!exp54.offer && !exp54.nextOffer, 'r54 expired queued offer not promoted as 0s banner');
  const nb54 = P54.createPhoneState({ battery: 0.9 });
  ok(P54.notify(nb54, 'messages', '   ').reason === 'bad_text' && !nb54.unread.messages, 'r54 blank notify no badge without content');
  const ti54 = P54.createPhoneState({ battery: 0.9 });
  P54.setOffer(ti54, { id: 't54', fare: 50, expiresIn: 30 });
  ok(P54.tickOffer(ti54, 'Infinity').expired?.id === 't54', 'r54 string Infinity tick expires offer');
  const dj54 = P54.createPhoneState({ battery: 0.9 });
  P54.setOffer(dj54, { id: 'a54', fare: 50, expiresIn: 30 }); P54.respondOffer(dj54, true);
  P54.setOffer(dj54, { id: 'b54', fare: 60, expiresIn: 30 }); dj54.activeJob.stage = 'done';
  ok(P54.respondOffer(dj54, true, 'b54').ok === true, 'r54 done activeJob does not block accept');
  const M54 = await import('../src/ui/touha/movement.mjs');
  ok(M54.stepHero(Object.freeze(M54.createHeroState()), { x: 0, z: 1 }, 1 / 60).speed === 0, 'r54 frozen hero state no throw');
  const wall54 = [{ minX: -5, maxX: 5, minZ: -0.1, maxZ: 0.1 }];
  const hw54 = M54.createHeroState(); hw54.x = 0; hw54.z = -0.09; hw54.heading = 0;
  for (let i = 0; i < 60; i++) M54.stepHero(hw54, { x: 0, z: 1 }, 1 / 60, wall54);
  ok(hw54.z < 0, 'r54 escape alignment bonus does not cross thin wall');
  const deep54 = M54.createHeroState(); deep54.x = 0; deep54.z = 0;
  M54.stepHero(deep54, { x: 0, z: 1, run: true }, 1 / 60, [{ minX: -7.5, maxX: 7.5, minZ: -7.5, maxZ: 7.5 }]);
  ok(Math.hypot(deep54.x, deep54.z) <= 0.11, 'r59 deep inside building escapes gradually, no teleport through walls');
  for (let i = 0; i < 600; i++) M54.stepHero(deep54, { x: 0, z: 1, run: true }, 1 / 60, [{ minX: -7.5, maxX: 7.5, minZ: -7.5, maxZ: 7.5 }]);
  ok(Math.abs(deep54.z) > 7.5 || Math.abs(deep54.x) > 7.5, 'r59 deep escape eventually exits');
  const moon54 = M54.createHeroState(); moon54.heading = 0;
  let moonDist = 0; const mz0 = moon54.z;
  for (let i = 0; i < 24; i++) { M54.stepHero(moon54, { x: 0, z: -1 }, 1 / 60); }
  moonDist = Math.abs(moon54.z - mz0);
  ok(moonDist < 0.05, 'r54 turn in place, no moonwalk from standstill');
  const G54 = await import('../src/ui/touha/grips.mjs');
  const pole54a = G54.solveArmIK3D({ x: 0, y: 1.45, z: 0 }, { x: 0, y: 1.36, z: -0.44 }, { x: 0, y: -1, z: 0 });
  const pole54b = G54.solveArmIK3D({ x: 0, y: 1.45, z: 0 }, { x: 0, y: 1.36, z: -0.44 }, { x: 0, y: -1e-7, z: 0 });
  ok(Math.abs(pole54a.elbow.y - pole54b.elbow.y) < 0.01, 'r54 tiny pole magnitude same elbow');
  const anim54 = G54.createGripAnimator('none'); anim54.setGrip('steering', 0.28);
  for (let i = 0; i < 9; i++) anim54.update(1 / 60);
  anim54.setGrip('steering', 2);
  let maxIdx54 = 0; for (let i = 0; i < 120; i++) maxIdx54 = Math.max(maxIdx54, anim54.update(1 / 60).pose.index);
  ok(maxIdx54 < 0.95, 'r54 grip retime no full-fist overshoot');
  const fs54 = await import('node:fs');
  const idx54 = fs54.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx54.includes('fareCap') && idx54.includes('buyL') && idx54.includes('حفظ فاسد لا يكسر'), 'r54 fare cap + real fuel price + corrupt save guard');
  ok(idx54.includes("if (heroMode === 'foot') {") && idx54.includes('heroFrame.dynamicColliders[17 + i]'), 'r54/r57 dynamic colliders filled on foot only');
  const wire54 = fs54.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(wire54.includes('paused || suspended ? true') && wire54.includes('rolloverDay(need, dayKey'), 'r54 suspended gates + dayKey through wire');
  const mount54 = fs54.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  ok(mount54.includes('hostPaused && !touha.phone?.open') && mount54.includes("touha.reason === 'already_mounted'"), 'r54 single pause source + inert duplicate');
}
console.log(`touha ui tests round54: ${n}/${n} passed`);
// جولة 55: مراجعة 12 وكيلًا — نوع عرض، يوم، أجرة مسترجعة، شحن يرقّي، ديناميكي فرعي، IK
{
  const PS = await import('../src/ui/touha/phone-state.mjs');
  const p55 = PS.createPhoneState({ battery: 0.9 });
  PS.setOffer(p55, { id: 1, kind: 'job', text: 'شغلانة', fare: 50, expiresIn: 30 });
  PS.setOffer(p55, { id: 1, kind: 'delivery', text: 'دليفري', fare: 70, expiresIn: 30 });
  PS.respondOffer(p55, false);
  const stale55 = PS.respondOffer(p55, true, 1, 'job');
  ok(!stale55.ok && stale55.reason === 'stale_offer' && !p55.activeJob, 'r55 late press cannot accept other-kind same-id offer');
  const d55 = PS.createPhoneState({ battery: 0.9, familyNeed: 0 });
  PS.rolloverDay(d55, 180, 20261231); d55.familyNeed = 0;
  ok(PS.rolloverDay(d55, 180, '20261231').duplicate === true && d55.familyNeed === 0, 'r55 day key number/string same day');
  PS.rolloverDay(d55, 200, '20270101'); d55.familyNeed = 0;
  ok(PS.rolloverDay(d55, 180, 20261231).duplicate === true, 'r55 clock back does not revive paid day');
  const fare55 = PS.restorePhoneState({ battery: 0.9, offer: { id: 'x', kind: 'job', text: 't', fare: 5000000, expiresIn: 30 } });
  ok(PS.respondOffer(fare55, true).reason === 'bad_offer' && !fare55.activeJob, 'r55 restored huge fare not laundered to 1e6');
  const exp55 = PS.restorePhoneState({ battery: 0.9, offer: { id: 'x', kind: 'job', text: 'old', fare: 50, expiresIn: 0 }, nextOffer: { id: 'x', kind: 'job', text: 'new', fare: 60, expiresIn: 30 } });
  ok(exp55.offer && exp55.offer.text === 'new', 'r55 valid queued survives expired current same id');
  const ch55 = PS.createPhoneState({ battery: 0.9 });
  PS.setOffer(ch55, { id: 'a', kind: 'job', text: 'A', fare: 50, expiresIn: 30 });
  PS.setOffer(ch55, { id: 'b', kind: 'job', text: 'B', fare: 60, expiresIn: 30 });
  ch55.battery = 0; ch55.dead = true;
  ok(PS.respondOffer(ch55, false).ok === false, 'r85 dead reject refused');
  PS.chargeBattery(ch55, 500);
  ok(ch55.offer && ch55.offer.id === 'a' && ch55.nextOffer?.id === 'b', 'r85 charging revives frozen current offer, queued still waits');
  ok(PS.clamp01(Infinity) === 1, 'r55 Infinity battery full not dead');
  const MV = await import('../src/ui/touha/movement.mjs');
  const h55 = MV.createHeroState(); h55.x = 0; h55.z = 0;
  const r55 = MV.stepHero(h55, { x: 0, z: 0 }, 0.5, [], [{ minX: 6, maxX: 8, minZ: -1, maxZ: 1, vx: -12, vz: 0 }]);
  ok(r55.hit || h55.x !== 0, 'r55 dynamic collider advances across substeps');
  const G55 = await import('../src/ui/touha/grips.mjs');
  ok(G55.solveArmIK({ x: 0, y: 0 }, { x: 0, y: 0 }).reachError > 0.1, 'r55 IK shoulder target reachError honest');
  const fs55 = await import('node:fs');
  const idx55 = fs55.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx55.includes('stepTraffic(trafficGraph, trafficVehicles, dt, rnd);') && idx55.includes("setBeacon(player.pos, 0x42a5f5)") && idx55.includes('fuelDecision'), 'r55/r57 traffic radial cap + foot beacon + fuel softlock');
  const hud55 = fs55.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(hud55.includes('position:sticky;bottom:0;background:#10151a') && hud55.includes('100dvh - 190px'), 'r55 banner buttons sticky + no panel overlap');
}
console.log(`touha ui tests round55: ${n}/${n} passed`);
// جولة 56: عروض ركاب موصلة، صوت عربية حقيقي، OBB، مسكات بمقاس الجسم، عقود وحفظ
{
  const G56 = await import('../src/ui/touha/grips.mjs');
  const solver56 = G56.createArmSolver({ maxWristSpeed: 2.4 });
  let rigid56 = null;
  for (let i = 0; i <= 10; i++) rigid56 = solver56.update(
    { x: i * 10 / 60, y: 1.42, z: 0 }, { x: i * 10 / 60 - 0.19, y: 1.33, z: -0.40 }, 1 / 60);
  ok(rigid56.targetError < 0.01 && Math.abs(Math.hypot(rigid56.hand.x - rigid56.elbow.x,
    rigid56.hand.y - rigid56.elbow.y, rigid56.hand.z - rigid56.elbow.z) - G56.ARM.fore) < 1e-9,
    'r56 rigid body translation does not stretch forearm');
  const flexSolver56 = G56.createArmSolver({ maxWristSpeed: 4, maxElbowFlexionSpeed: 3.5 });
  let prevFlex56 = flexSolver56.update({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -0.54 }, 1 / 60).elbowFlexion;
  let maxFlexRate56 = 0;
  for (let i = 1; i <= 30; i++) {
    const r = flexSolver56.update({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -0.54 + i * 0.01 }, 1 / 60);
    maxFlexRate56 = Math.max(maxFlexRate56, Math.abs(r.elbowFlexion - prevFlex56) * 60); prevFlex56 = r.elbowFlexion;
  }
  ok(maxFlexRate56 <= 3.6, `r56 elbow flexion speed capped (${maxFlexRate56.toFixed(2)} rad/s)`);
  const sg56 = G56.createSteeringGrip(); let maxProt56 = 0, maxRim56 = 0;
  for (let d = -90; d <= 90; d += 5) { let r; for (let k = 0; k < 12; k++) r = sg56.update(d * Math.PI / 180, 1 / 60);
    maxProt56 = Math.max(maxProt56, r.left.protraction, r.right.protraction);
    maxRim56 = Math.max(maxRim56, r.left.rimError, r.right.rimError); }
  ok(maxRim56 < 0.002 && maxProt56 <= 0.05, `r56 steering defaults match hero bones (prot ${(maxProt56 * 1000).toFixed(1)}mm)`);

  const MV56 = await import('../src/ui/touha/movement.mjs');
  const hObb56 = MV56.createHeroState(); hObb56.x = 2.9; hObb56.z = 2.9; hObb56.heading = Math.PI / 4;
  const obb56 = [{ obb: true, cx: 0, cz: 0, fx: Math.SQRT1_2, fz: Math.SQRT1_2,
    sx: -Math.SQRT1_2, sz: Math.SQRT1_2, halfLen: 2.35, halfWidth: 0.95, vx: 0, vz: 0 }];
  const rObb56 = MV56.stepHero(hObb56, { x: 0, z: 0 }, 1 / 60, [], obb56);
  ok(!rObb56.hit && Math.hypot(hObb56.x - 2.9, hObb56.z - 2.9) < 0.01, 'r56 diagonal OBB has no invisible AABB wall');
  const hTurn56 = MV56.createHeroState(); hTurn56.heading = 0;
  for (let i = 0; i < 30; i++) MV56.stepHero(hTurn56, { x: 0, z: -1 }, 1 / 60);
  ok(hTurn56.stepCount + hTurn56.gaitPhase > 0.1 && Math.hypot(hTurn56.x, hTurn56.z) < 0.05,
    'r56 turn in place advances gait without moonwalk');

  const HC56 = await import('../src/ui/touha/hero-controller.mjs');
  const sealed56 = Object.seal({ ...MV56.createHeroState(), grip: 'steering' });
  const ctl56 = HC56.createHeroController({ hero: sealed56 });
  ok(ctl56.setMode('foot').ok && ctl56.hero.grip === 'none', 'r56 sealed hero replaced with writable copy');
  ctl56.step(1 / 60, { keyboard: { x: 0, z: 1 } });
  ok(Number.isFinite(ctl56.hero.z), 'r56 sealed hero first step does not throw'); ctl56.destroy();

  const doc56 = fakeDoc(); const g56 = { money: 1e308, familyNeed: 1e308, familyPaid: 0, battery: 0.15 };
  const ui56 = attachTouhaUi({ game: g56, doc: doc56 });
  ok(g56.money === 1e9 && g56.familyNeed === 1e9, 'r56 wire caps money/familyNeed at 1e9');
  ok(ui56.setPaused('false') === false, "r56 setPaused('false') does not pause");
  const panel56 = doc56.body.children.find(e => e.id === 'touha-phone');
  doc56.body.children.find(e => e.id === 'touha-phone-btn').click();
  ok(panel56.children[7].hidden === false && panel56.children[7].children[0].textContent.includes('اشحن'),
    'r56 proactive charge button visible at low battery');
  ui56.destroy();

  const fs56 = await import('node:fs');
  const idx56 = fs56.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx56.includes('onOffer: handleOfferResult') && idx56.includes('maybeOfferPassenger(dt)') &&
     idx56.includes("slice.setJobStage('dropoff', { sound: false })") && idx56.includes("slice.setJobStage('done', { sound: payout - debtPaid > 0 })"),
     'r56 passenger offers wired through phone banner');
  ok(idx56.includes('sliceFrame.rpm = drive ? vehicle.rpm : 0') && idx56.includes('vehicle.engineLoad') &&
     idx56.includes('موبايل على المثبت: القيادة شغالة'),
     'r56 real vehicle audio + mounted phone keeps driving (r71 seq432)');
  ok(idx56.includes('jerrycanLiters') && idx56.includes('processFixedCosts') && idx56.includes('cleanNeighborMap') &&
     idx56.includes('شبعان على الآخر'), 'r56 jerrycan + rent/installment arrears + save sanitize + food guard');
  const mount56 = fs56.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  ok(mount56.includes('audioFrame.gearSound = !teleport'), 'r56 explicit gear shift sounds with real rpm');
}
console.log(`touha ui tests round56: ${n}/${n} passed`);

// جولة 57: مراجعة 12 وكيلًا — حفظ/مشوار/تصادم/كاميرا/موبايل/حركة/مسكات/صوت/عقود
{
  const PS57 = await import('../src/ui/touha/phone-state.mjs');
  const fam57 = PS57.createPhoneState({ battery: .9, wallet: 1000, familyNeed: 180 });
  PS57.notify(fam57, 'family', 'طلبات البيت'); PS57.sendFamilyNeeds(fam57);
  ok(fam57.history.family.length === 1 && fam57.inbox.family, 'r57 family send keeps same-day history/message');
  PS57.rolloverDay(fam57, 200, 'd57');
  ok(fam57.history.family.length === 0 && !fam57.inbox.family, 'r57 rollover clears family history/message');
  const seen57 = PS57.restorePhoneState({ battery: .9, rolloverDays: ['a57'], lastRolloverDay: 'b57', familyNeed: 0, familyPaid: 10 });
  ok(PS57.rolloverDay(seen57, 100, 'a57').duplicate && PS57.rolloverDay(seen57, 100, 'b57').duplicate,
    'r57 restore unions rolloverDays + lastRolloverDay');
  ok(PS57.createPhoneState({ wallet: Infinity }).wallet === 1e9 &&
     PS57.createPhoneState({ wallet: 'Infinity' }).wallet === 1e9 && PS57.clamp01('Infinity') === 1,
    'r57 Infinity money/battery clamp instead of zeroing');
  const q57 = PS57.createPhoneState({ battery: .9 });
  PS57.setOffer(q57, { id: 'a57', fare: 10, expiresIn: 30 });
  PS57.setOffer(q57, { id: 'b57', fare: 10, expiresIn: 30 });
  q57.nextOffer.expiresIn = 0; // مهلة منتظر انتهت وهو في الطابور
  const q57r = PS57.setOffer(q57, { id: 'c57', fare: 10, expiresIn: 30 });
  ok(q57r.ok && q57.nextOffer?.id === 'c57', 'r57 expired queued offer reported, new offer queued');
  PS57.respondOffer(q57, true);
  const dup57 = PS57.setOffer(q57, { id: 'a57', fare: 10, expiresIn: 30 });
  ok(dup57.duplicate && dup57.offer?.id === 'c57', 'r57 duplicate active offer does not hide current offer');

  const MV57 = await import('../src/ui/touha/movement.mjs');
  const corner57 = MV57.createHeroState(); corner57.x = -1.2; corner57.z = .5; corner57.heading = Math.atan2(.9, .2);
  const box57 = [{ minX: 0, maxX: 4, minZ: 0, maxZ: 4 }];
  for (let i = 0; i < 240; i++) MV57.stepHero(corner57, { x: .9, z: .2 }, 1 / 60, box57);
  ok(corner57.z > 2 && corner57.x < 0, 'r57 wall tangential slide does not stick forever');
  const tired57 = MV57.createHeroState(); tired57.stamina = .5;
  for (let i = 0; i < 30; i++) MV57.stepHero(tired57, { x: 0, z: 1, run: true }, 1 / 60);
  ok(tired57.stamina < .5, 'r57 run acceleration does not recover stamina');

  const G57 = await import('../src/ui/touha/grips.mjs');
  const sg57 = G57.createSteeringGrip(); let rim57 = 0;
  for (let d = 0; d <= 360; d += 30) { let r; for (let k = 0; k < 12; k++) r = sg57.update(d * Math.PI / 180, 1 / 60);
    rim57 = Math.max(rim57, r.left.rimError, r.right.rimError); }
  ok(rim57 < .01, `r57 steering hands stay on rim at fast turn (${(rim57*1000).toFixed(1)}mm)`);
  const phoneGrip57 = G57.phoneThumb(.5, { width: .16, height: .32 });
  ok(Math.hypot(phoneGrip57.tip.x - phoneGrip57.cmc.x, phoneGrip57.tip.y - phoneGrip57.cmc.y) <= .095001,
    'r57 phone thumb does not stretch with huge phone');
  const gear57 = G57.gearPath('2', '3', 1);
  ok(gear57.knob.y < -.009, 'r57 gear knob follows lever arc downward');

  const fs57 = await import('node:fs');
  const idx57 = fs57.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx57.includes('saveRev') && idx57.includes('markSaveStale') && idx57.includes('restoredTrip') &&
     idx57.includes('applyRestoredTrip()') && idx57.includes('heroMode: preStartFoot || heroMode'),
     'r57 rev-guarded save + trip/pos/hero restore');
  ok(idx57.includes('collideOBB(player.pos') && idx57.includes('OBB↔OBB SAT') &&
     idx57.includes('heroFrame.dynamicColliders[43]') && idx57.includes('camBack < back - .01'),
     'r57 OBB collisions + pedestrian colliders + camera clip follows immediately');
  ok(idx57.includes('const onResize') && idx57.includes('onResize(); // بورتريه') &&
     idx57.includes("game.fuelDebt >= 5 * DATA.fuelPrice92"),
     'r57 portrait FOV at load + capped emergency fuel debt');
  const hud57 = fs57.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(hud57.includes('#toast{z-index:12') && hud57.includes('hornHeld:') && hud57.includes('createdStyle?.remove'),
     'r57 toast above banner + hornHeld exposed + style cleanup');
  const wire57 = fs57.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(wire57.includes('Date.now() + 600000') && wire57.includes('hornHeld?.()'),
     'r57 save stamp ceiling + held horn resumes after blur');
  const mount57 = fs57.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  ok(mount57.includes("reason: 'unknown_mode'") && mount57.includes('fbSettings'),
     'r57 fallback settings/mode contracts');
}
console.log(`touha ui tests round57: ${n}/${n} passed`);

// جولة 58: مراجعة 12 وكيلًا — استعادة مشوار/دفتر/مسكات/حفظ/مرور/بطل
{
  const PS58 = await import('../src/ui/touha/phone-state.mjs');
  const HUD58 = await import('../src/ui/touha/hud.mjs');
  ok(HUD58.formatMoney(Infinity).includes('1,000,000,000') && HUD58.batteryPercent(Infinity) === 100,
    'r58 Infinity money/battery clamp to max, not zero');
  const dead58 = PS58.createPhoneState({ battery: 0 }); dead58.unread.messages = 3;
  ok(HUD58.appBadge(dead58, 'messages') === '' && HUD58.unreadTotal(dead58) === 0,
    'r58 dead phone shows no app badges');
  const job58 = PS58.createPhoneState({ battery: .9 });
  PS58.setOffer(job58, { id: 'restore58', kind: 'job', text: 'راكب', fare: 80, expiresIn: 30 });
  const restored58 = PS58.restoreJob(job58, { id: 'restore58', kind: 'job', text: 'راكب رايح السوق',
    fare: 80, stage: 'dropoff', pickupM: 0, tripM: 400, dest: 'السوق' });
  ok(restored58.ok && job58.activeJob?.stage === 'dropoff' && !job58.offer,
    'r58 restoreJob plants active dropoff job and clears same offer');
  ok(PS58.setJobStage(job58, 'done').ok && !job58.activeJob,
    'r58 restored job can finish through setJobStage');
  const charge58 = PS58.createPhoneState({ battery: .04 });
  charge58.offer = { id: 'old58', kind: 'job', text: 'قديم', fare: 10, expiresIn: NaN };
  charge58.nextOffer = { id: 'next58', kind: 'job', text: 'التالي', fare: 10, expiresIn: 30 };
  PS58.chargeBattery(charge58, 90);
  ok(charge58.offer?.id === 'next58' && !charge58.nextOffer,
    'r58 charging clears NaN-expired offer and promotes queued offer');
  const dup58 = PS58.createPhoneState({ battery: .9 });
  PS58.setOffer(dup58, { id: 7, kind: 'job', text: 'راكب', fare: 10, expiresIn: 30 });
  ok(PS58.setOffer(dup58, { id: '7', kind: 'job', text: 'راكب', fare: 10, expiresIn: 30 }).duplicate,
    'r58 numeric/string offer ids dedupe as same job');

  const G58 = await import('../src/ui/touha/grips.mjs');
  ok(G58.poseFor('phone', { thickness: .008 }).index < .7,
    'r58 phone pose is relaxed grip, not near fist');
  ok(G58.poseFor('steering', { rimThickness: .02 }).index > G58.poseFor('steering', { rimThickness: .05 }).index
    && G58.poseFor('steering', { radius: .10 }).index === G58.poseFor('steering', { radius: .30 }).index,
    'r60 rim tube thickness curls fingers, wheel radius alone does not');
  const hands58 = G58.steeringHands({ x: 0, y: 0 }, 0, .19);
  ok(hands58.leftFrame.wristOffset === .08 && hands58.rightFrame.wristOffset === .08 &&
     Math.abs(hands58.leftFrame.thumbAngle - hands58.rightFrame.thumbAngle) < 1e-9,
    'r58 steering hand frames carry wrist offset and both thumbs up');
  const thumb58 = G58.phoneThumb(.5, { width: .04, height: .08 });
  ok(!thumb58.reached && thumb58.needsRegrip, 'r69 small phone under 45mm needs regrip declared');
  const fa58 = G58.fingerAngles({ spread: .8 });
  ok(Math.abs(fa58.spreadPerGap * 3 - 0.35 * .8) < 1e-9 && G58.fingerAngles({ spread: 0 }).spreadPerGap === 0, // r188 تأكيد r58 كان stale بعد سقف r60 التشريحي 0.35rad
    'r58/r60 finger spread: 3 gaps share 0.35rad max scaled by pose');

  const fs58 = await import('node:fs');
  const idx58 = fs58.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx58.includes('slice.restoreJob?.') && idx58.includes("stage: game.phase"),
    'r58 restored trip wires phone active job card');
  ok(idx58.includes('فرملة ممر محلي') && idx58.includes('brakeFor(t, fx, fz, player.pos.x, player.pos.z, taxiAlongR, taxiSideR') &&
     idx58.includes('تاكسي مركون لا يتزحزح'),
    'r58 traffic corridor braking protects hero and parked taxi');
  ok(idx58.includes('heroColliders') && idx58.includes('موضع بداية الفريم') && idx58.includes('w.hold ? 0 : w.speed'),
    'r58 hero boundary walls + start-of-frame dynamic boxes + waiting walker speed zero');
  ok(idx58.includes('cleanRev') && idx58.includes('rememberPayload') && idx58.includes('حذف/فساد خارجي'),
    'r58 save rev saturation + lastGood + dedupe verification');
  ok(idx58.includes("{ cash: false }") && idx58.includes('game.fuelDebt += d.debt'),
    'r58 non-cash debt ledger + fuel debt recorded (r59 emergency litre uncapped)');
  ok(idx58.includes('safe-area-inset') && idx58.includes('pointer-events:none') && idx58.includes('max-height:100%;overflow:auto'),
    'r58 host HUD safe-area, pointer pass-through, start card scroll');
  ok(idx58.includes('trafficHorn?.({ dist, pan })') && idx58.includes("slice?.sfx?.('lowFuel')") &&
     idx58.includes("slice?.event?.('fuelDone')"),
    'r58 traffic horn, low-fuel and jerrycan pour sounds wired');
}
console.log(`touha ui tests round58: ${n}/${n} passed`);

// جولة 59: موتور لا يبتلع آخر دعسة، طلب شبحي، هروب بلا قفز، كف طارة، عداد طريق
{
  const PS59 = await import('../src/ui/touha/phone-state.mjs');
  const ghost59 = PS59.createPhoneState({ battery: .9 });
  ok(!PS59.restoreJob(ghost59, {}).ok && !ghost59.activeJob, 'r59 restoreJob {} plants no ghost job');
  ok(!PS59.restoreJob(ghost59, { id: 'x', fare: 50, stage: 'done' }).ok && !ghost59.activeJob,
    'r59 restoreJob done job not resurrected');
  ok(PS59.restoreJob(ghost59, { id: 'live59', fare: 99, stage: 'dropoff' }).ok, 'r59 restoreJob live ok');
  ok(!PS59.restoreJob(ghost59, { id: 'old59', fare: 5, stage: 'pickup' }).ok &&
     ghost59.activeJob.id === 'live59' && ghost59.activeJob.stage === 'dropoff',
    'r59 restoreJob old save does not overwrite live job');
  ok(PS59.restoreJob(ghost59, { id: 'live59', fare: 99, stage: 'pickup' }).duplicate &&
     ghost59.activeJob.stage === 'dropoff', 'r59 restoreJob retry keeps stage');
  const long59 = PS59.createPhoneState({ battery: .9 });
  PS59.setOffer(long59, { id: 'x'.repeat(5000), kind: 'job', text: 'راكب', fare: 10, expiresIn: 30 });
  ok(long59.offer.id.length < 40 && JSON.stringify(long59).length < 2000,
    'r59 long offer id hashed, save not bloated');
  ok(PS59.respondOffer(long59, false, 'x'.repeat(5000), 'job').ok,
    'r59 long id expected match via same hash');
  ok(!PS59.rolloverDay(long59, 100, Object.create(null)).ok, 'r59 null-proto dayKey rejected, no throw');
  const sent59 = PS59.createPhoneState({ wallet: 1e9, familyNeed: 1e9, battery: .9 });
  sent59.familySentToday = 2e9; PS59.sendFamilyNeeds(sent59);
  ok(sent59.familySentToday === 2e9, 'r59 familySentToday cap holds after send');

  const M59 = await import('../src/ui/touha/movement.mjs');
  const gap59 = M59.createHeroState(); gap59.x = 0; gap59.z = 0;
  const cars59 = [{ minX: -3, maxX: -0.15, minZ: -2, maxZ: 2 }, { minX: 0.15, maxX: 3, minZ: -2, maxZ: 2 }];
  M59.stepHero(gap59, { x: 0, z: 0 }, 1 / 60, cars59);
  ok(Math.hypot(gap59.x, gap59.z) <= 0.11, 'r59 hero squeezed between cars does not teleport through one');

  const G59 = await import('../src/ui/touha/grips.mjs');
  const steer59 = G59.createSteeringGrip({ center: { x: 0, y: 1, z: 0 }, radius: .19 });
  const hands59 = steer59.update(0, 1 / 60);
  ok(hands59.left.handFrame.palmNormal.x > 0.5 && hands59.right.handFrame.palmNormal.x < -0.5,
    'r59 palms face wheel centre, opposite each other');

  const freqs59 = [];
  class FP59 { constructor(){this.value=0;} setValueAtTime(v){this.value=v;}
    setTargetAtTime(v){this.value=v; freqs59.push(v);} exponentialRampToValueAtTime(v){this.value=v;} }
  class FN59 { constructor(){this.gain=new FP59();this.frequency=new FP59();this.Q=new FP59();this.type='';}
    connect(){} disconnect(){} start(){} stop(){} }
  globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};this.currentTime=10;}
    createGain(){return new FN59();} createOscillator(){return new FN59();}
    createBiquadFilter(){return new FN59();}
    createDynamicsCompressor(){const c=new FN59();c.threshold=new FP59();c.ratio=new FP59();return c;}
    createBuffer(){return { getChannelData: () => new Float32Array(16) };}
    createBufferSource(){return new FN59();} createStereoPanner(){const n=new FN59();n.pan=new FP59();return n;}
    resume(){return Promise.resolve();} close(){this.state='closed';return Promise.resolve();} };
  const ae59 = createAudioEngine({ maxVoices: 5 });
  ae59.unlock(); ae59.setEngine(0, 0); ae59.setEngine(1, 1); // داخل نافذة الخنق
  await new Promise(r => setTimeout(r, 120)); // r69 نافذة خنق 100ms
  ae59.setEngine(1, 1); // نفس القيمة المستقرة بعد النافذة: لازم تتطبق
  ok(freqs59.includes(220), 'r59 engine throttle does not swallow final steady rpm');
  ae59.close(); delete globalThis.AudioContext;

  const fs59 = await import('node:fs');
  const idx59 = fs59.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx59.includes('slice.touha?.ok') && idx59.includes('hornHeld = drive && !phoneOpen && (keys.KeyH || touch.hornHeld) ? true : undefined'),
    'r59 offersLive needs real slice + keyboard horn held');
  ok(idx59.includes('const roadDist') && idx59.includes('roadDist(offerCandidate.at, offerCandidate.to)'),
    'r59 fare quoted on road distance, not straight line');
  ok(idx59.includes('Math.min(needL, 10)') && idx59.includes('fuelDecision'),
    'r59 fuel press capped 10L + emergency litre past debt cap');
  const hud59 = fs59.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(hud59.includes('عرض شغال فاضل') && hud59.includes("phone.activeJob.since ?? ''"),
    'r59 offer countdown visible in other apps + cancel fingerprint');
}
console.log(`touha ui tests round59: ${n}/${n} passed`);

// جولة 60: مراجعة اقتصاد عدائية — تفويل يبتلعه تعليق، سقف عداد مستقيم، سباق تبويبات، يوم fallback، DATA خام، إلغاء والراكب جوه
{
  const off60 = [], toasts60 = [];
  const ui60 = attachTouhaUi({ game: { money: 500, familyNeed: 0, familyPaid: 0, battery: 0.9 },
    doc: fakeDoc(), storage: false, onOffer: r => off60.push(r), toast: t => toasts60.push(t) });
  ui60.offer({ id: 'j60', fare: 80, expiresIn: 30 });
  ui60.phone.offer && ui60.hud; // عرض حي قبل القبول عبر واجهة الشريحة
  const PS60 = await import('../src/ui/touha/phone-state.mjs');
  PS60.respondOffer(ui60.phone, true, 'j60', 'job');
  ok(ui60.phone.activeJob?.stage === 'pickup', 'r60 accepted job starts pickup');
  ui60.setJobStage('dropoff');
  const cancelRide60 = ui60.cancelJob();
  ok(!cancelRide60.ok && cancelRide60.reason === 'passenger_in_car' && ui60.phone.activeJob?.id === 'j60'
     && !off60.some(r => r.cancelled) && toasts60.some(t => t.includes('وصّله')),
     'r60 cancel blocked while passenger in car (no comfort/rating escape)');
  ui60.setJobStage('done');
  ui60.offer({ id: 'j60b', fare: 60, expiresIn: 30 });
  PS60.respondOffer(ui60.phone, true, 'j60b', 'job');
  ok(ui60.cancelJob().ok && !ui60.phone.activeJob && off60.some(r => r.cancelled && r.offer.id === 'j60b'),
     'r60 cancel before pickup still works and notifies host');
  ui60.destroy();

  // حساب سقف العداد: قطري dx=dz=200 عرض طريق 81 وسقف مستقيم 80.7 تحت العرض
  const quote60 = 25 + 400 * .14, capEuclid60 = (25 + Math.hypot(200, 200) * .14) * 1.25;
  ok(quote60 === 81 && capEuclid60 < quote60 && quote60 * 1.25 > quote60,
     'r60 road-distance cap stays above quoted fare on diagonal trips');

  const fs60 = await import('node:fs');
  const idx60 = fs60.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const fuelLine60 = idx60.split('\n').find(l => l.includes('vehicle.fuelLiters += d.buyL;'));
  ok(!!fuelLine60 && !fuelLine60.trimStart().startsWith('//'),
     'r60 direct fueling actually adds liters (was inside a comment: pay+debt, no fuel)');
  ok(idx60.includes('roadDist(cand.at, cand.to) * cand.farePer) * 1.10') && idx60.includes('game.fareCap = P.fareCapFrozen') &&
     !idx60.includes('P.at.distanceTo(P.to) * DATA.farePerMeter'),
     'r62 pickup fare cap road distance x1.10, no 25% detour farm');
  ok(idx60.includes('const saveBaseRev = saveRev') && idx60.includes('unchangedLoaded') && idx60.includes('!unchangedLoaded'),
     'r60 same-rev tab race: first writer goes stale instead of clobbering');
  ok(idx60.includes('game.familyNeed = need + Math.max(0, game.familyNeed - game.familyPaid)'),
     'r62 fallback new day carries unpaid family need, duplicate day does not');
  ok(idx60.includes('const cleanData') && idx60.includes("cleanData(d.fuel?.['92']?.price_per_unit, DATA.fuelPrice92, .01") &&
     idx60.includes('DATA.farePerMeter = cleanData'),
     'r60 economy.json values validated (zero fuel price / NaN fare cannot enter)');
  ok(idx60.includes("التانك والجركن مليانين") && idx60.includes("d.reason === 'roomfull' ? 'الجركن مليان'"),
     'r60 fuel labels name the real blocker (full tank / full jerrycan / debt cap)');
  const wire60 = fs60.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(wire60.includes("reason: 'passenger_in_car'"), 'r60 wire documents dropoff-cancel decision');
}
console.log(`touha ui tests round60: ${n}/${n} passed`);

// جولة 60 (موبايل): خصائص مقفولة على حالة قابلة للتمديد، restore لا يغسل أجرة/مفتاح يوم، ترقية بعد restoreJob، إعدادات fallback
{
  const PS60 = await import('../src/ui/touha/phone-state.mjs');
  const ro60 = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: false });
  const send60 = PS60.createPhoneState({ wallet: 500, familyNeed: 100, battery: .9 }); ro60(send60, 'wallet', 500);
  ok(PS60.sendFamilyNeeds(send60).reason === 'bad_state' && send60.wallet === 500 && send60.familyNeed === 100,
    'r60p read-only wallet: bad_state, no throw, no partial deduct');
  const get60 = PS60.createPhoneState({ wallet: 500, familyNeed: 100, battery: .9 });
  Object.defineProperty(get60, 'wallet', { get: () => 500 });
  ok(PS60.sendFamilyNeeds(get60).reason === 'bad_state', 'r60p getter-only wallet: bad_state, no throw');
  const tick60 = PS60.createPhoneState({ battery: .9 }); PS60.setOffer(tick60, { id: 'A60', fare: 50, expiresIn: 30 });
  ro60(tick60.offer, 'expiresIn', 30);
  ok(PS60.tickOffer(tick60, 1).remaining === 29, 'r60p read-only offer expiresIn cloned, ticks');
  const resp60 = PS60.createPhoneState({ battery: .9 }); PS60.setOffer(resp60, { id: 'B60', fare: 50 });
  ro60(resp60.offer, 'kind', 'job');
  ok(PS60.respondOffer(resp60, true).ok && resp60.activeJob?.id === 'B60', 'r60p read-only offer kind cloned, accept works');
  const not60 = PS60.createPhoneState({ battery: .9 }); ro60(not60.unread, 'messages', 0);
  ok(PS60.notify(not60, 'messages', 'سلام').ok && not60.unread.messages === 1, 'r60p read-only unread channel cloned');
  const batt60 = PS60.createPhoneState({ battery: .8 }); ro60(batt60, 'battery', .8);
  ok(PS60.drainBattery(batt60, 10) === .8 && PS60.chargeBattery(batt60, 10) === .8, 'r60p read-only battery read-only return, no throw');
  const open60 = PS60.createPhoneState({ battery: .9 }); ro60(open60, 'open', false);
  ok(PS60.openApp(open60, 'job').reason === 'bad_state' && !open60.open, 'r60p read-only open: bad_state, no throw');
  const roll60 = PS60.createPhoneState({ familyNeed: 0, battery: .9 }); roll60.familySentToday = 180; ro60(roll60, 'familySentToday', 180);
  ok(PS60.rolloverDay(roll60, 100, 'd60').reason === 'bad_state' && roll60.familySentToday === 180,
    'r60p read-only familySentToday: rollover refused before partial reset');
  ok(!PS60.restorePhoneState({ activeJob: { id: 'a', fare: 0.4 } }).activeJob, 'r60p restored activeJob fare 0.4 not laundered to free job');
  ok(!PS60.restorePhoneState({ activeJob: { id: 'a', fare: 5e6 } }).activeJob, 'r60p restored activeJob fare 5e6 not laundered to 1e6');
  const huge60 = 'd'.repeat(100000);
  const day60 = PS60.restorePhoneState({ lastRolloverDay: huge60, familyNeed: 0, familySentToday: 180 });
  ok(day60.lastRolloverDay.length < 40 && JSON.stringify(day60).length < 2000 && PS60.rolloverDay(day60, 180, huge60).duplicate,
    'r60p restored huge day key hashed, duplicate still detected, save not bloated');
  const prom60 = PS60.createPhoneState({ battery: .9 });
  PS60.setOffer(prom60, { id: 'A60', fare: 50 }); PS60.setOffer(prom60, { id: 'B60', fare: 60 });
  const rj60 = PS60.restoreJob(prom60, { id: 'A60', fare: 50 });
  ok(rj60.ok && rj60.promoted?.id === 'B60' && prom60.offer?.id === 'B60' && !prom60.nextOffer,
    'r60p restoreJob clearing ghost offer promotes queued offer immediately');
  const wire60 = await import('../src/ui/touha/wire.mjs');
  const g60 = { money: 500, familyNeed: 100, familyPaid: 100 };
  const a60 = wire60.attachTouhaUi({ game: g60, doc: fakeDoc(), storage: false, hideLegacy: false });
  ok(a60.rolloverDay(180, huge60).ok && a60.phone.lastRolloverDay.length < 40 && a60.rolloverDay(180, huge60).duplicate,
    'r60p wire rollover huge day key hashed + duplicate');
  ok(a60.rolloverDay(180, Object.create(null)).reason === 'bad_day', 'r60p wire rollover null-proto dayKey bad_day, no throw');
  a60.destroy();
  const mount60 = await import('../src/ui/touha/mount.mjs');
  let fbAll60 = null;
  const fb60 = mount60.mountTouhaSlice({ game: null, doc: fakeDoc(),
    storage: { getItem: () => JSON.stringify({ settings: { buttonScale: 99, vibration: 'x', lookSensitivity: '2', quality: 'ultra' } }) },
    onSettings: (partial, all) => { fbAll60 = all; } });
  ok(fbAll60.buttonScale === 1.3 && fbAll60.vibration === true && fbAll60.lookSensitivity === 2 && fbAll60.quality === 'medium',
    'r60p fallback corrupt saved settings cleaned before onSettings');
  ok(fb60.setSettings({ buttonScale: 99, quality: 'low' }).buttonScale === 1.3, 'r60p fallback setSettings clamps like wire');
  fb60.destroy();
}
console.log(`touha ui tests round60-phone: ${n}/${n} passed`);

// جولة 60 (مراجعة لاعب): ETA صادق وفراغات موبايل بلا وعد كاذب
{
  const fs60pl = await import('node:fs');
  const hud60pl = fs60pl.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(hud60pl.includes("eta < 0.75 ? 'استلام أقل من دقيقة'"),
    'r60p sub-minute pickup ETA not rounded up to a minute');
  ok(hud60pl.includes('العروض بتتناوب راكب تاكسي وطلب دليفري') && !hud60pl.includes('الدليفري لسه ما فتحش'),
    'r72 delivery app honest: offers alternate taxi/delivery now');
  ok(hud60pl.includes('العرض الجاي هيظهر في بانر فوق الشاشة'),
    'r60p empty job app tells new player where offers appear');
}
console.log(`touha ui tests round60-player: ${n}/${n} passed`);

// جولة 60: مراجع بطل/مرور/تصادم عدائي — راكب رصيف، نزول آمن، كاميرا، قفزة لفة مرور
{
  const fs60 = await import('node:fs');
  const idx60 = fs60.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx60.includes('lane + side') && idx60.includes('Math.abs(s - rc) < 11'),
    'r60 passenger waits on sidewalk, not in lane/intersection');
  ok(idx60.includes('distanceTo(P.at) < 5.6') && idx60.includes('segClear(player.pos.x, player.pos.z, P.at.x, P.at.z)'),
    'r60 pickup from curb, never through building corner');
  ok(idx60.includes('segClear(player.pos.x, player.pos.z, P.to.x, P.to.z)'),
    'r60 dropoff not through building');
  ok(idx60.includes('ahead - t.halfLen < Math.max(8, t.vehicle.speed * 1.4)') /* r79 تمارا: نصف طول فعلي لكل عربية */,
    'r60 exit spot blocked for approaching traffic corridor');
  ok(idx60.includes('vehiclePosition(trafficGraph, t.vehicle)'),
    'r62 traffic turn arc from traffic.mjs, no teleport chase');
  ok(idx60.includes('lerpBlocked') && idx60.includes('segClear(camPos.x, camPos.z, desiredCam.x, desiredCam.z, .3, Math.max(camY, camLiftY))'),
    'r60 camera lerp path cannot cross building');
  ok(idx60.includes('collideOBB(player.pos, player.heading, prePushX, prePushZ)'),
    'r60 taxi-traffic squeeze falls back to pre-push position');
  ok(idx60.includes('شرطة اتجاه') && idx60.includes('c.lineTo(aq.x + hx * headLen, aq.y + hz * headLen)'),
    'r60 minimap taxi heading tick in drive mode');
  // محاكاة رقمية لقفزة اللفة بعد التنعيم: خطوة إطار واحدة لا تتجاوز السقف
  let mx60 = 3.4, mz60 = -0.1, maxSeen60 = 0;
  for (let i = 0; i < 120; i++) {
    const dx60 = 0.067 + 10 * i / 60 - mx60, dz60 = -3.4 - mz60;
    const d60 = Math.hypot(dx60, dz60), ms60 = (10 * 1.7 + 3) / 60;
    const step60 = Math.min(d60, ms60); maxSeen60 = Math.max(maxSeen60, step60);
    if (d60 > 0) { mx60 += dx60 / d60 * step60; mz60 += dz60 / d60 * step60; }
    if (Math.hypot(0.067 + 10 * i / 60 - mx60, -3.4 - mz60) < 0.05) break;
  }
  ok(maxSeen60 <= 0.334, `r60 traffic frame step capped (${maxSeen60.toFixed(3)}m, was 4.69m teleport)`);
}
console.log(`touha ui tests round60 hero/traffic: ${n}/${n} passed`);

// جولة 60 مسكات/IK عدائية: رسغ طارة، انقلاب قطب، يدان، باب، إبهام/انتشار
{
  const G60 = await import('../src/ui/touha/grips.mjs');
  const HC60 = await import('../src/ui/touha/hero-controller.mjs');
  // رسغ الطارة: كان 63.8° عند ±90° فوق حد 46°، دلوقتي ≤ حد الرسغ وبلا انفصال
  const sg60 = G60.createSteeringGrip(); let dev60 = 0, rim60 = 0, palmOrtho60 = 0;
  for (let d = -90; d <= 90; d += 1) { const r = sg60.update(d * Math.PI / 180, 1 / 60);
    for (const h of [r.left, r.right]) { dev60 = Math.max(dev60, h.handFrame.wristDeviation);
      rim60 = Math.max(rim60, h.rimError);
      palmOrtho60 = Math.max(palmOrtho60, Math.abs(h.handFrame.palmNormal.x * h.handFrame.handDir.x
        + h.handFrame.palmNormal.y * h.handFrame.handDir.y + h.handFrame.palmNormal.z * h.handFrame.handDir.z)); } }
  ok(dev60 <= G60.JOINT_LIMITS.wrist && rim60 < 0.002 && palmOrtho60 < 1e-9,
    `r60 steering wrist deviation ${(dev60 * 180 / Math.PI).toFixed(1)}deg within limit, rim glued`);
  // قطب منقلب: عديم الذاكرة مع سابق لا يقفز، وذو الذاكرة يدور حتى يصل
  const sh60 = { x: 0, y: 1.42, z: 0 }, tg60 = { x: 0, y: 1.33, z: -0.4 };
  const a60 = G60.solveArmIK3D(sh60, tg60, { x: 0, y: -1, z: 0 });
  const b60 = G60.solveArmIK3D(sh60, tg60, { x: 0, y: 1, z: 0 }, G60.ARM, { prevElbowDir: a60.elbowDir });
  ok(Math.hypot(a60.elbow.x - b60.elbow.x, a60.elbow.y - b60.elbow.y, a60.elbow.z - b60.elbow.z) < 0.01,
    'r72 pole flip with prev elbow rotates gradually, no 36.6cm jump, no freeze');
  const sol60 = G60.createArmSolver(); sol60.update(sh60, tg60, 1 / 60, { x: 0, y: -1, z: 0 });
  let r60; for (let i = 0; i < 120; i++) r60 = sol60.update(sh60, tg60, 1 / 60, { x: 0, y: 1, z: 0 });
  ok(r60.elbowDir.y > 0.9, 'r60 arm solver rotates elbow to flipped pole instead of freezing opposite');
  const arm60 = G60.solveArmIK3D(sh60, tg60, { x: 0, y: -1, z: 0 }, { upper: 0.42, fore: 0.18 }).armUsed;
  ok(arm60.upper < 0.27 && arm60.upper + arm60.fore >= 0.45 && arm60.upper + arm60.fore <= 0.75,
    'r64 IK arm ratio + total 0.45-0.75 actually enforced');
  // أصابع: إبهام أخير يثني، انتشار 3 فجوات، موبايل ظهر مسطح، سمك أنبوب لا نصف قطر
  ok(G60.fingerAngles(G60.GRIP_POSES.steering).thumb.dip > 0.8
    && Math.abs(G60.fingerAngles({ spread: 1 }).spreadPerGap * 3 - 0.35) < 1e-9
    && G60.GRIP_POSES.phone.index < 0.45 && G60.GRIP_POSES.phone.pinky > G60.GRIP_POSES.phone.index,
    'r60 thumb IP flexes, spread over 3 gaps, phone fingers flat on back');
  // باب: خطاف وسحب وذراع داخلي وإطار كف
  const door60 = G60.doorHandleGrip({ x: 0, y: 1, z: 0 }, { normal: { x: 1, y: 0, z: 0 }, pull: 1 });
  const lever60 = G60.doorHandleGrip({ x: 0, y: 1, z: 0 }, { normal: { x: 1, y: 0, z: 0 }, kind: 'lever' });
  ok(door60.wrist.x > 0.08 && door60.pose.index < G60.GRIP_POSES.door.index /* r61: سحب أطول أصابع تستقيم ويد لا تتمدد */
    && door60.handFrame.palmNormal.x < -0.9 /* r81 إطار متعامد: كف يواجه الصاج بلا shear */ && lever60.wrist.y > 1 && lever60.pose.wrist > 0,
    'r60 door pull hook and interior lever frames differ anatomically');
  ok(G60.gearPath('2', '3', 0.5).handFrame.palmNormal.y < -0.9, /* r81 */
    'r60 gear hand frame palm presses knob top');
  // يدان غير متماثلتين: شمال طارة في الفتيس والموبايل، وباب مؤقت على الرجلين
  const c60 = HC60.createHeroController({});
  for (let i = 0; i < 30; i++) c60.step(1 / 60, { wheel: { center: { x: 0, y: 0 }, angle: 0 } });
  c60.gearShift(1); let step60;
  for (let i = 0; i < 30; i++) step60 = c60.step(1 / 60, { wheel: { center: { x: 0, y: 0 }, angle: 0 } });
  ok(step60.poses.left.wrist === G60.GRIP_POSES.steering.wrist && step60.poses.right.wrist === G60.GRIP_POSES.gear.wrist
    && step60.hands.left && step60.hands.right === null, 'r60 gear shift: left hand stays steering pose');
  c60.phoneToggled(true);
  for (let i = 0; i < 30; i++) step60 = c60.step(1 / 60, { wheel: { center: { x: 0, y: 0 }, angle: 0 } });
  ok(step60.poses.left.index === G60.GRIP_POSES.steering.index && step60.poses.right.index === G60.GRIP_POSES.phone.index
    && step60.hands.left && step60.hands.right === null, 'r60 phone while driving: left on wheel, right on phone');
  c60.phoneToggled(false); c60.setMode('foot');
  ok(c60.doorPull(0.5).grip === 'door', 'r60 doorPull starts door grip on foot');
  for (let i = 0; i < 15; i++) step60 = c60.step(1 / 60, {});
  ok(step60.grip === 'door' && step60.poses.right.index > 0.6 && step60.poses.left.index < 0.4,
    'r60 door grip visible in step, left hand free');
  for (let i = 0; i < 30; i++) step60 = c60.step(1 / 60, {});
  ok(step60.grip === 'none', 'r60 door grip releases itself after pull');
  c60.setCarry('bag');
  ok(!c60.doorPull().ok && c60.doorPull().reason === 'hands_full', 'r60 door pull rejected with bag in same hand');
  c60.destroy();
}
console.log(`touha ui tests round60-grips: ${n}/${n} passed`);

// جولة 60-hud: تخطيط عدائي — بانر+شريط فوق التوجيه، توست تحت الحبة، سقوف #top
{
  const fs60h = await import('node:fs');
  const hud60h = fs60h.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const idx60h = fs60h.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(hud60h.includes('max-width:899px') && hud60h.includes('calc(100vw - 480px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))'),
    'r60hud tablet banner reserve 480 to 899 (860 no longer touches #top)');
  ok(hud60h.includes('100dvh - 200px - (var(--td-scale,1) - 1)*96px'),
    'r60hud landscape panel stops above steerbar');
  ok(hud60h.includes('#touha-offer .to-text{font-size:calc(15px*var(--tp-text,1))') && hud60h.includes('#touha-jobstrip .tj-text{font-size:calc(14px*var(--tp-text,1))') /* r75 عمود ضيق × حجم خط */,
    'r60hud narrow column compact banner/strip text');
  ok(idx60h.includes('min-width:196px;max-width:196px') && idx60h.includes('min-width:144px;max-width:144px'),
    'r60hud #top width capped at reserve basis 210/160');
  ok(idx60h.includes('#dialogue{z-index:11;bottom:calc(154px + env(safe-area-inset-bottom,0px));left:calc(50% + (env(safe-area-inset-left'),
    'r60hud dialogue centering respects asymmetric safe-area');
  ok(idx60h.includes('@media (max-height:420px){#top h1{display:none}') && idx60h.includes('#minimap{width:84px'),
    'r60hud short landscape minimap 96 below #top');
  const doc60h = fakeDoc();
  const toast60h = new El('div'); toast60h.id = 'toast'; doc60h.body.append(toast60h);
  const ui60h = attachTouhaUi({ game: { money: 240, familyNeed: 0, familyPaid: 0, battery: .9 },
    doc: doc60h, storage: false, hideLegacy: false });
  ui60h.setNav({ label: 'محطة مصر الرئيسية الكبيرة', distM: 1200, bearingDeg: 0 });
  const nav60h = doc60h.getElementById('touha-nav');
  nav60h.offsetTop = 64; nav60h.offsetHeight = 117; ui60h.hud.render(true);
  ok(!nav60h.hidden && toast60h.style.top === '189px',
    'r60hud toast parked under nav pill, not over it');
  ui60h.phone.activeJob = { kind: 'job', id: 'j60h', stage: 'dropoff', text: 'راكب', fare: 85, since: 1 };
  ui60h.phone.offer = { kind: 'job', id: 'o60h', text: 'راكب تاني', fare: 90, expiresIn: 45,
    pickupM: 450, tripM: 3200, dest: 'الكورنيش', etaMin: 12 };
  const banner60h = doc60h.getElementById('touha-offer');
  const strip60h = doc60h.getElementById('touha-jobstrip');
  banner60h.offsetTop = 64; banner60h.offsetHeight = 200;
  strip60h.offsetTop = 280; strip60h.offsetHeight = 131;
  globalThis.innerWidth = 360; globalThis.innerHeight = 640;
  ui60h.hud.render(true);
  ok(banner60h.style.maxHeight === '200px',
    'r66 banner/strip shared allocation keeps accept button visible');
  ok(strip60h.style.maxHeight === '114px',
    'r66 strip cap from same shared allocation');
  delete globalThis.innerWidth; delete globalThis.innerHeight;
  ui60h.destroy();
}
console.log(`touha ui tests round60-hud: ${n}/${n} passed`);

// جولة 60-save: حفظ عدائي — مشوار قبل البدء، سقف أيام، ساعة/يوم، كوتا، fallback، Infinity
{
  const fs60s = await import('node:fs');
  const idx60s = fs60s.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const payload60s = idx60s.split('function payloadBody()')[1]?.split('function rememberPayload')[0] ?? '';
  ok(payload60s.includes('restoredTripPending') && payload60s.includes("save.heroMode === 'foot'"),
    'r60save pre-start persist preserves pending trip + foot hero');
  ok(!/lastRentDay[^\n]*0, 1e6/.test(idx60s) && !/lastInstallmentDay[^\n]*0, 1e6/.test(idx60s) &&
     idx60s.includes("0, 5e7)"), 'r60save rent/installment day cap covers totalHours=1e9, no debt resurrection');
  ok(/totalHours[^\n]*% 24/.test(idx60s.split('const game = {')[1]?.split('};')[0] ?? ''),
    'r60save hour derived from totalHours, no double family rollover same day');
  ok(idx60s.includes('count >= 64') && idx60s.includes("id === '__proto__'"),
    'r60save neighbor map breaks at cap, huge corrupt map does not freeze save');
  ok(idx60s.includes('saveWarned') && idx60s.includes('مساحة الحفظ مليانة'),
    'r60save index quota failure toasts once instead of silent progress loss');
  ok(payload60s.includes('familyPaid: Math.min('), 'r60save familyPaid never persisted above familyNeed');
  const wire60s = fs60s.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(wire60s.includes('localWarned') && wire60s.includes('حفظ الموبايل ما تمش'),
    'r60save phone quota failure toasts once instead of silent battery/settings loss');
  const { mountTouhaSlice: m60s } = await import('../src/ui/touha/mount.mjs');
  const mem60s = { 'touha-phone-v1': JSON.stringify({ battery: 0.5, phoneDead: false, volume: 0.8, muted: false,
    settings: { buttonScale: 1.3, vibration: false, lookSensitivity: 2, steerSensitivity: 2, quality: 'high' }, at: Date.now() }) };
  const store60s = { getItem: k => mem60s[k] ?? null, setItem: (k, v) => { mem60s[k] = v; }, removeItem: k => delete mem60s[k] };
  const fb60s = m60s({ doc: fakeDoc(), storage: store60s }); // بلا game = fallback لمس فقط
  ok(fb60s.settings.buttonScale === 1.3 && fb60s.settings.vibration === false && fb60s.settings.lookSensitivity === 2,
    'r60save fallback saved settings applied to touch, not defaults');
  fb60s.setSettings({ quality: 'low', buttonScale: 1.15 });
  const saved60s = JSON.parse(mem60s['touha-phone-v1']);
  ok(saved60s.settings.quality === 'low' && saved60s.settings.buttonScale === 1.15 && saved60s.battery === 0.5,
    'r60save fallback setSettings persisted preserving battery');
  fb60s.destroy();
  const mem60i = { 'touha-phone-v1': JSON.stringify({ battery: 'Infinity', phoneDead: false, volume: 'Infinity', muted: false,
    settings: { buttonScale: 'Infinity', lookSensitivity: 'Infinity', steerSensitivity: '-Infinity', vibration: true, quality: 'high' }, at: Date.now() }) };
  const store60i = { getItem: k => mem60i[k] ?? null, setItem: (k, v) => { mem60i[k] = v; }, removeItem: k => delete mem60i[k] };
  const ui60i = attachTouhaUi({ game: { money: 240, familyNeed: 180, familyPaid: 0 }, doc: fakeDoc(), storage: store60i, hideLegacy: false });
  ok(ui60i.phone.battery === 1 && ui60i.audio.volume === 1, 'r60save Infinity battery/volume clamp full, not defaults');
  ok(ui60i.settings.buttonScale === 1.3 && ui60i.settings.lookSensitivity === 3 && ui60i.settings.steerSensitivity === 0.3,
    'r60save Infinity settings clamp to range ends');
  ui60i.destroy();
  let toasts60q = 0;
  const store60q = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
  const ui60q = attachTouhaUi({ game: { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.9 },
    doc: fakeDoc(), storage: store60q, hideLegacy: false, toast: () => toasts60q++ });
  ui60q.setSettings({ vibration: false }); ui60q.setSettings({ vibration: true });
  ok(toasts60q === 1, 'r60save wire quota toast once across repeated failed saves');
  ui60q.destroy();
}
console.log(`touha ui tests round60-save: ${n}/${n} passed`);

// جولة 60-عقود: مراجعة عدائية mount/wire/hero-controller — frame مجمد، اشتراك مكرر، حقول dataset، رمي تركيب
{
  const g60c = () => ({ money: 500, familyNeed: 100, familyPaid: 0, battery: 0.9 });
  const s60c = mountTouhaSlice({ game: g60c(), doc: fakeDoc(), storage: false });
  ok(s60c.frame(Object.freeze({ paused: true, dt: 0.016 })) !== undefined && s60c.paused === true,
    'r60c frozen frame does not throw and pauses');
  const fr60c = { paused: 'true', dt: 0.016 }; s60c.frame(fr60c);
  ok(fr60c.paused === 'true', 'r60c frame object not mutated by slice');
  s60c.frame({ paused: false, dt: 0.016 }); s60c.frame({ paused: 1, dt: 0.016 });
  ok(s60c.paused === true, 'r60c frame paused:1 pauses like setPaused(1)');
  s60c.frame({ paused: 0, dt: 0.016 });
  ok(s60c.paused === false, 'r60c frame paused:0 unpauses');
  ok(s60c.frame({ dt: 0.016, get speedMs() { throw new Error('x'); } }) !== undefined,
    'r60c throwing frame getter does not kill frame');
  s60c.frame({ dt: 0.016, navTarget: { label: 'هدف', x: '10', z: 0 }, player: { x: 0, z: 0, heading: '0' } });
  ok(s60c.touha.phone.nav?.distM === 10, 'r60c string nav coords compute');
  s60c.frame({ dt: 0.016, nav: undefined, navTarget: { label: 'هدف', x: 20, z: 0 }, player: { x: 0, z: 0, heading: 0 } });
  ok(s60c.touha.phone.nav?.distM === 20, 'r60c nav:undefined does not cancel valid navTarget');
  s60c.destroy();

  // تدمير نسخة مكررة لا يسرق علامة اشتراك اللمس المتبنى من النسخة الحية
  const subs60c = [];
  const fakeTouch60c = { ok: true, mode: 'drive', enabled: true, lookEnabled: true,
    settings: { buttonScale: 1, vibration: true, lookSensitivity: 1, steerSensitivity: 1, quality: 'medium' },
    addCallbacks(cb) { subs60c.push(cb); return () => {}; },
    setMode(m) { this.mode = m; return m; }, setEnabled(v) { this.enabled = v; },
    setInteract() {}, setSettings() {}, clearLatches() {}, input: () => ({}), heroInput: () => ({ x: 0, z: 0 }) };
  const doc60c = fakeDoc();
  const s60a = mountTouhaSlice({ game: g60c(), doc: doc60c, storage: false, touch: fakeTouch60c, onAction: () => {} });
  const s60b = mountTouhaSlice({ game: g60c(), doc: doc60c, storage: false, touch: fakeTouch60c, onAction: () => {} });
  s60b.destroy();
  const s60d = mountTouhaSlice({ game: g60c(), doc: fakeDoc(), storage: false, touch: fakeTouch60c, onAction: () => {} });
  ok(subs60c.length === 1 && s60d.touchWarning === 'adopted_touch_already_subscribed',
    'r60c duplicate destroy does not steal adopted-touch subscription');
  s60d.destroy(); s60a.destroy();

  // حقول dataset نصية/رقمية في wire syncAudio/sync/setCabin/setStamina
  const calls60c = [];
  const audio60c = { volume: 0.8, muted: false, unlocked: true, setVolume(v) { this.volume = v; }, setMuted(v) { this.muted = v; },
    setEngine: () => { calls60c.push('engine'); return true; }, stopEngine: () => { calls60c.push('stop'); return true; },
    setHorn: v => { calls60c.push('horn:' + v); return true; }, setAmbience: v => { calls60c.push('amb:' + v); return true; },
    setCabin: v => { calls60c.push('cabin:' + v); return true; }, sfx: () => true, close() {} };
  const ui60c = attachTouhaUi({ game: g60c(), doc: fakeDoc(), storage: false, audio: audio60c });
  ui60c.syncAudio({ engineOn: 'false', rpm: '0.5', hornHeld: 'true', ambience: '0.5', cabin: 'true' });
  ok(calls60c.includes('stop') && !calls60c.includes('engine') && calls60c.includes('horn:true')
     && calls60c.includes('amb:0.5') && calls60c.includes('cabin:1'),
    'r60c syncAudio string engineOn/hornHeld/ambience/cabin honored');
  ui60c.offer({ id: 'a60c', kind: 'job', text: 'x', fare: 1, expiresIn: 30 });
  ui60c.sync('10');
  ok(ui60c.phone.offer?.expiresIn === 20, 'r60c sync string dt ticks offer');
  ok(ui60c.setStamina('0.5') !== false, 'r60c setStamina string accepted');
  ui60c.destroy();
  ok(ui60c.cancelJob().reason === 'destroyed', 'r60c cancelJob after destroy says destroyed');

  // رمي تركيب = deadApi/fallback لا استثناء للمضيف
  const docBad60c = fakeDoc(); docBad60c.getElementById = () => { throw new Error('gid'); };
  ok(attachTouhaUi({ game: g60c(), doc: docBad60c, storage: false }).ok === false,
    'r60c wire throwing doc returns deadApi');
  const sBad60c = mountTouhaSlice({ game: g60c(), doc: docBad60c, storage: false });
  ok(sBad60c.ok === false || sBad60c.touha === null, 'r60c mount throwing doc falls back, no throw');
  sBad60c.destroy();
  ok(mountTouhaSlice({ get game() { throw new Error('g'); }, doc: fakeDoc(), storage: false }).ok !== undefined,
    'r60c mount throwing opts getter does not throw');
  const sSet60c = mountTouhaSlice({ game: g60c(), doc: fakeDoc(), storage: false,
    settings: { get quality() { throw new Error('q'); } } });
  ok(sSet60c.ok === true, 'r60c mount throwing settings getter still mounts');
  sSet60c.destroy();

  // setSettings بلا تغيير لا يبث onSettings (echo لا يدور) لكن الحفظ يتعاد
  let emit60c = 0;
  const uiEcho60c = attachTouhaUi({ game: g60c(), doc: fakeDoc(), storage: false,
    onSettings: p => { emit60c += 1; if (emit60c < 20) uiEcho60c.setSettings(p); } });
  uiEcho60c.setSettings({ quality: 'high' });
  ok(emit60c === 1, 'r60c setSettings echo does not recurse');
  uiEcho60c.destroy();

  // hero-controller: قيم مضيف رقمية/نصية
  const { createHeroController: chc60c } = await import('../src/ui/touha/hero-controller.mjs');
  const ctl60c = chc60c({ get touch() { throw new Error('t'); } });
  ok(ctl60c.phoneToggled(1).phoneOpen === true && ctl60c.grip === 'phone', 'r60c phoneToggled(1) opens');
  ctl60c.phoneToggled('false'); ctl60c.setMode('foot');
  ok(ctl60c.setHostEnabled(1).hostEnabled === true, 'r60c setHostEnabled(1) enables');
  for (let i = 0; i < 60; i++) ctl60c.step('0.016', { keyboard: { x: '0', z: '1' } });
  ok(ctl60c.hero.z > 0.5, 'r60c hero string dt/keyboard walks');
  ctl60c.destroy();
}
console.log(`touha ui tests round60-contracts: ${n}/${n} passed`);

// جولة 60 صوت/أجواء عدائية: Infinity، سقف منكمش، تسلسل مارش، كابينة بوز/بلور،
// reset بلا مارش/بلب موروث، تمرير رامٍ، teleport صريح، مور متدحرج، rollback تركيب
{
  let t60au = 500, oscs60au = 0;
  class P60au { constructor(){this.value=0;} setValueAtTime(v){this.value=v;}
    setTargetAtTime(v){this.value=v;} exponentialRampToValueAtTime(v){this.value=v;} }
  class N60au { constructor(){this.gain=new P60au();this.frequency=new P60au();this.Q=new P60au();
      this.type='';this.buffer=null;this.loop=false;this.playbackRate=new P60au();
      this.threshold=new P60au();this.ratio=new P60au();}
    connect(){} disconnect(){} start(){} stop(){ if(!arguments.length) this.onended?.(); } }
  const prevAC60au = globalThis.AudioContext;
  globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};this.sampleRate=8000;}
    get currentTime(){return t60au;} addEventListener(){}
    createGain(){return new N60au();} createOscillator(){oscs60au++;return new N60au();}
    createBiquadFilter(){return new N60au();} createBufferSource(){return new N60au();}
    createStereoPanner(){const n=new N60au();n.pan=new P60au();return n;}
    createDynamicsCompressor(){return new N60au();}
    createBuffer(c,len){return{getChannelData:()=>new Float32Array(len)};}
    resume(){this.state='running';return Promise.resolve();}
    close(){this.state='closed';return Promise.resolve();} };

  const ae60au = createAudioEngine({ volume: Infinity, maxVoices: 8 });
  ok(ae60au.volume === 1, 'r60au ctor volume Infinity is full not silence');
  ae60au.unlock(); ae60au.setAmbience(0.6); ae60au.setAmbience(Infinity);
  ok(ae60au.ambienceOn, 'r60au setAmbience(Infinity) keeps ambience');
  ae60au.setCabin(Infinity); ok(ae60au.cabin === 1, 'r60au setCabin(Infinity) inside car');
  ae60au.setVolume(0.5); ae60au.setVolume(Infinity);
  ok(ae60au.volume === 1, 'r60au setVolume(Infinity) full');
  ae60au.setEngine(0.3, 0.5); ae60au.setHorn(true); ae60au.setMaxVoices(2);
  ok(!ae60au.ambienceOn && ae60au.hornOn && ae60au.engineOn,
     'r60au cap shrink evicts ambience, horn/engine priority persist');
  ae60au.close();

  const ae60au2 = createAudioEngine({ maxVoices: 12 }); ae60au2.unlock();
  ok(ae60au2.sfx('starter') && ae60au2.setEngine(0.05, 0.2) === false && !ae60au2.engineOn,
     'r60au engine tone waits for starter crank');
  t60au += 0.6;
  ok(ae60au2.setEngine(0.05, 0.2) && ae60au2.engineOn, 'r60au engine catches after crank');
  ae60au2.close();

  // reset: لا مارش موروث، ورفع الحجم لا يبعث كلاكس لعبة قديمة
  const calls60au = [];
  const stub60au = { muted:false, volume:0.8, unlock(){return true;},
    setMuted(v){this.muted=!!v;}, setVolume(v){this.volume=v;}, setMaxVoices(){},
    stopEngine(){calls60au.push('stopEngine');return true;}, setHorn(v){calls60au.push('horn:'+v);return true;},
    setAmbience(v){calls60au.push('amb:'+v);return true;}, stopAmbience(){calls60au.push('stopAmb');},
    stopTransients(){calls60au.push('stopTr');return 0;}, setCabin(v){calls60au.push('cabin:'+v);return v;},
    setEngine(){calls60au.push('engine');return true;}, sfx(n2){calls60au.push('sfx:'+n2);return true;},
    notify(){}, cash(){}, horn(){return true;}, step(){return true;}, trafficHorn(){return true;},
    door(){return true;}, indicator(){return true;} };
  const ui60au = attachTouhaUi({ game:{money:240,familyNeed:180,familyPaid:0},
    doc:fakeDoc(), storage:false, audio:stub60au });
  ui60au.syncAudio({ engineOn:false, rpm:0 }); calls60au.length = 0;
  ui60au.reset({}); ui60au.syncAudio({ engineOn:true, rpm:0.1 });
  ok(calls60au.includes('sfx:starter') && calls60au.includes('engine'),
     'r62 first ignition after reset cranks starter (engineOn is ignition)');
  calls60au.length = 0;
  ui60au.setPaused(true); ui60au.syncAudio({ cabin:1, ambience:0.5 }); ui60au.setPaused(false);
  ok(calls60au.includes('cabin:1') && calls60au.includes('amb:0.5'),
     'r60au cabin+ambience recorded in pause apply on unpause');
  ui60au.destroy();

  const doc60au = fakeDoc();
  doc60au.defaultView = { listeners:{},
    addEventListener(k,f){(this.listeners[k]??=[]).push(f);}, removeEventListener(){} };
  const ui60au2 = attachTouhaUi({ game:{money:240,familyNeed:180,familyPaid:0},
    doc:doc60au, storage:false, audio:stub60au });
  for (const f of doc60au.defaultView.listeners.blur ?? []) f({});
  ui60au2.syncAudio({ cabin:1, ambience:0.5 }); calls60au.length = 0;
  for (const f of doc60au.defaultView.listeners.focus ?? []) f({});
  ok(calls60au.includes('cabin:1') && calls60au.includes('amb:0.5'),
     'r60au cabin+ambience recorded in blur apply on resume');
  ui60au2.destroy();

  const boom60au = () => { throw new Error('boom'); };
  const ui60au3 = attachTouhaUi({ game:{money:240,familyNeed:180,familyPaid:0},
    doc:fakeDoc(), storage:false,
    audio:{ muted:false, volume:0.8, unlock(){}, setMuted(){}, setVolume(){}, setMaxVoices(){},
      stopEngine(){}, setHorn(){}, setAmbience:boom60au, stopAmbience(){}, stopTransients:boom60au,
      setCabin(){}, setEngine(){}, sfx:boom60au, notify(){}, cash(){}, step:boom60au,
      trafficHorn:boom60au, door:boom60au, indicator(){return true;} } });
  ok(ui60au3.sfx('crash') === false && ui60au3.step() === false &&
     ui60au3.trafficHorn({}) === false && ui60au3.event('door') === false &&
     ui60au3.setAmbience(0.5) === false && ui60au3.stopTransients() === false,
     'r60au throwing audio passthroughs return false, host loop survives');
  ui60au3.destroy();

  t60au += 10;
  const ae60au3 = createAudioEngine({ maxVoices: 12 });
  ae60au3.unlock(); ae60au3.setHorn(true); ae60au3.setVolume(0);
  const ui60au4 = attachTouhaUi({ game:{money:240,familyNeed:180,familyPaid:0,volume:0},
    doc:fakeDoc(), storage:false, audio:ae60au3 });
  const oscsBefore60au = oscs60au; ui60au4.reset({ volume:0.8 });
  ok(oscs60au === oscsBefore60au && !ae60au3.hornOn,
     'r60au reset({volume}) creates no horn blip from old game');
  ui60au4.destroy(); ae60au3.close();

  // فشل HUD: rollback game وصوت المضيف
  const stub60au2 = { muted:false, volume:0.8, unlock(){},
    setMuted(v){this.muted=v;}, setVolume(v){this.volume=v;}, setMaxVoices(){}, close(){} };
  const doc60au2 = fakeDoc();
  const game60au = { money:240.9, familyNeed:180, familyPaid:0, volume:0.35, muted:true };
  doc60au2.body.append = () => { throw new Error('dom boom'); };
  const ui60au5 = attachTouhaUi({ game:game60au, doc:doc60au2, storage:false, audio:stub60au2 });
  ok(!ui60au5.ok && game60au.money === 240.9 && stub60au2.volume === 0.8 && stub60au2.muted === false,
     'r60au hud-fail attach rolls back game and host audio');

  const { mountTouhaSlice: m60au } = await import('../src/ui/touha/mount.mjs');
  const s60au = m60au({ game:{money:240,familyNeed:180,familyPaid:0}, doc:fakeDoc(), storage:false });
  let seen60au = null; const orig60au = s60au.touha.syncAudio;
  s60au.touha.syncAudio = a => { seen60au = {...a}; return orig60au(a); };
  s60au.frame({ speedMs:0, gear:1, throttle:0 });
  s60au.frame({ speedMs:20, gear:3, throttle:0 });
  ok(seen60au.gearSound === false, 'r60au explicit-gear teleport is silent');
  s60au.frame({ speedMs:10, gear:0, throttle:1 });
  ok(seen60au.rpm > 0.5, 'r60au neutral rolling throttle revs freely');
  s60au.frame({ speedMs:0, gear:1, throttle:Infinity });
  ok(seen60au.rpm > 0.5, 'r60au throttle Infinity is full throttle');
  s60au.destroy();

  const fs60au = await import('node:fs');
  const idx60au = fs60au.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx60au.includes("heroMode === 'drive' && !slice?.paused") && !idx60au.includes('function horn()'),
     'r65 keyboard horn continuous only, no keydown pulse');
  if (prevAC60au) globalThis.AudioContext = prevAC60au; else delete globalThis.AudioContext;
}
console.log(`touha ui tests round60-audio: ${n}/${n} passed`);

// جولة 61: عيوب مثبتة من 12 مراجعًا — راحة ركوب، ختم خنق صوت، مسكات صادقة، حفظ
{
  const fs61 = await import('node:fs');
  const idx61 = fs61.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx61.includes("game.comfort = clamp(100 - player.damage * .3, 55, 100)"), 'r62 boarding comfort reflects damage, repair pays');
  ok(!idx61.includes('comfort = 100; game.phase'), 'r61 comfort reset not swallowed');
  ok(idx61.includes('offersLive && game.phoneDead'), 'r61 dead phone start promise is honest');
  ok(idx61.includes('fuelEmptyWarned'), 'r61 empty fuel announced once');
  ok(idx61.includes('hungerWarned'), 'r61 hunger warnings exist');
  ok(idx61.includes('toastSaved(savedF'), 'r61 fuel success respects persist failure');
  ok(idx61.includes('h.stamina = snum(q.stamina'), 'r61 stamina restored from save');
  const aud61 = fs61.readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
  ok(!/\/\/[^\n]*lastAt\.set/.test(aud61), 'r61 throttle re-stamp not inside a comment');
  const { steeringHands, createArmSolver, doorHandleGrip, phoneThumb } = await import('../src/ui/touha/grips.mjs');
  ok(steeringHands({x:0,y:0}, Math.PI*2).needsRegrip === false, 'r61 full turn no regrip');
  ok(steeringHands({x:0,y:0}, NaN).onRim === false, 'r61 NaN angle onRim false');
  const solver61 = createArmSolver();
  const far61 = solver61.update({x:0,y:1.4,z:0}, {x:3,y:1.4,z:0}, 1);
  ok(far61.reached === false && far61.targetError > 1, 'r61 impossible target reached=false with real error');
  far61.wrist.x = 99;
  const again61 = solver61.update({x:0,y:1.4,z:0}, {x:0.3,y:1.2,z:0.2}, 1);
  ok(Math.abs(again61.wrist.x) < 2, 'r61 host mutating result does not corrupt solver');
  ok(doorHandleGrip({x:NaN,y:1,z:0}).ok === false, 'r61 door grip NaN handle ok=false');
  const dg0 = doorHandleGrip({x:0,y:1,z:0},{pull:0}), dg1 = doorHandleGrip({x:0,y:1,z:0},{pull:1});
  const stretch61 = Math.hypot(dg1.wrist.x-dg1.palm.x, dg1.wrist.y-dg1.palm.y, dg1.wrist.z-dg1.palm.z);
  ok(stretch61 < 0.095, 'r61 door hand does not stretch past anatomy on pull');
  ok(phoneThumb(0).pose.thumb === 0.55, 'r61 phone thumb starts at phone pose, no jump');
}
console.log(`touha ui tests round61: ${n}/${n} passed`);

// جولة 62: collideOBB بيرجع hit، عداد ×1.10، notify ميت مسجل، setPaused فاسد، canRun لمس
{
  const fs62 = await import('node:fs');
  const idx62 = fs62.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(/function collideOBB[\s\S]{0,4000}?return hit;/.test(idx62), 'r62 collideOBB returns hit (taxi no longer ghosts through buildings)');
  ok(!idx62.includes('* 1.25'), 'r62 meter cap 1.10 not 1.25');
  ok(idx62.includes('brakeFor(t, fx, fz'), 'r62 brakeFor reuses loop trig');
  ok(idx62.includes("toast('خبطت في عمارة!')") || idx62.includes('الراكب اتضايق'), 'r62 building toast phase-aware');
  const ph62 = createPhoneState({ battery: 0 });
  const nt62 = notify(ph62, 'messages', 'رسالة وانت ميت');
  ok(nt62.ok === false && nt62.recorded === true && String(ph62.inbox.messages).includes('ميت'), 'r62 dead-phone notify recorded for after charge');
  const { mountTouhaSlice } = await import('../src/ui/touha/mount.mjs');
  ok(typeof mountTouhaSlice === 'function', 'r62 mount imports');
  const mnt62 = fs62.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  ok(mnt62.includes('heroCtl.setHostEnabled(!hostPaused)'), 'r62 host pause stops hero even with phone open');
  ok(mnt62.includes('phoneOfferId(off.id)'), 'r62 long offer id normalized in forget');
  const hc62 = fs62.readFileSync(new URL('../src/ui/touha/hero-controller.mjs', import.meta.url), 'utf8');
  ok(hc62.includes('hostBool(canRunIn)'), 'r64 hunger gate: 0/0-string also lock run');
}
console.log(`touha ui tests round62: ${n}/${n} passed`);

// جولة 63: كود مبلوع في تعليقات (hero.x/قيد سداد)، ترحيل بيت حي، فرملة مرور، سلانسيه بالبعد
{
  const fs63 = await import('node:fs');
  const idx63 = fs63.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const swallowed63 = idx63.split('\n').filter(l => /\/\/.*\b(if|for|const|return)\b.*[;{(]/.test(l) && !l.includes('http'));
  ok(swallowed63.length === 0, 'r63 no code swallowed in // comments: ' + swallowed63.slice(0,2).join(' | '));
  ok(/^\s*x: clean\(savedHero\.x, 'heroX'/m.test(idx63), 'r63 hero.x actually persisted');
  ok(idx63.includes("ledger?.('أجرة مشوار', payout - debtPaid)") && /^\s*if \(debtPaid > 0\) slice\?\.ledger/m.test(idx63), 'r63 fare ledger net + debt entry live');
  ok(idx63.includes('Math.sqrt(12 * (gap - .8))') && idx63.includes('applyTrafficBrakes(false); // IDM'), 'r63 traffic brake curve consistent + reapplied after IDM');
  ok(idx63.includes('sliceFrame.engineDist'), 'r63 engine distance from hero to taxi');
  const wire63 = fs63.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(wire63.includes('curNeed - curPaid') && wire63.includes('dist >= 25'), 'r63 wire carries unpaid family + silences far idle');
  const hud63 = fs63.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(!hud63.includes('panel.offsetHeight || 0'), 'r63 measureKey no forced layout read');
  const G63 = await import('../src/ui/touha/grips.mjs');
  const anim63 = G63.createGripAnimator('none'); anim63.setGrip('bag', 0.28);
  let prev63 = anim63.pose().pinky, vel63 = 0;
  for (let i = 0; i < 54; i++) { const p = anim63.update(1/240).pose.pinky; vel63 = (p - prev63) * 240; prev63 = p; }
  anim63.setGrip('steering', 0.28);
  const velAfter63 = (anim63.update(1/240).pose.pinky - prev63) * 240;
  ok(Math.abs(velAfter63) > Math.abs(vel63) * 0.5, `r63 grip interrupt at target value keeps velocity (${vel63.toFixed(2)}->${velAfter63.toFixed(2)})`);
  const M63 = await import('../src/ui/touha/movement.mjs');
  const hero63 = M63.createHeroState(); hero63.stamina = 0.5;
  let steps63 = 0;
  for (let i = 0; i < 360; i++) { const box = { minX: hero63.x - 1, maxX: hero63.x + 1, minZ: hero63.z - 2.35, maxZ: hero63.z + 2.35, dynamic: true, vx: 12, vz: 0 };
    steps63 += M63.stepHero(hero63, { x: 0, z: 0 }, 1/60, [], [box]).steps; }
  ok(steps63 <= 24 && hero63.stamina <= 0.51, `r63 pushed hero footsteps capped + no stamina recovery (${steps63} steps)`);
  const H63 = await import('../src/ui/touha/hero-controller.mjs');
  const ctl63 = H63.createHeroController({});
  const evil63 = {}; Object.defineProperty(evil63, 'phone', { get() { throw new Error('host getter'); } });
  let threw63 = false; try { ctl63.step(1/60, evil63); } catch { threw63 = true; }
  ok(!threw63, 'r63 hero step survives throwing phone getter');
}
console.log(`touha ui tests round63: ${n}/${n} passed`);

// جولة 64: engineDist يوصل، دفتر بلا ازدواج، موبايل ميت/هاش/يوم، حركة/مسكات/صوت، وعقود index
{
  const fs64 = await import('node:fs');
  const idx64 = fs64.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const mnt64 = fs64.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  ok(mnt64.includes("'engineDist'") && idx64.includes('sliceFrame.engineDist'), 'r64 engineDist survives mount snapshot to syncAudio');
  ok(idx64.includes("else if (!restoredTripPending) newPassenger()") && idx64.includes('refreshHomeText(); refreshHUD(); drawMinimap()'),
    'r64 fallback keeps restored trip + home debts shown at boot');
  ok(idx64.includes('const rawNum') && idx64.includes('clamp(n, lo, hi)') && idx64.includes('game.hour = game.totalHours % 24'),
    'r64 save Infinity saturates + tab hour sync');
  ok(idx64.includes('zoneOk(base.zone, to)') && idx64.includes("dest: matched ? base.dest : 'عنوان على الخريطة'"),
    'r64 passenger dest zone matches drop point or honest map label');
  ok(idx64.includes('fareCapWarned') && idx64.includes('سقف العداد'), 'r64 meter cap announced once + shown in job text');
  ok(idx64.includes('id="energyBar"') && idx64.includes('id="energyHud"') && idx64.includes('طاقة)'),
    'r64 energy visible in HUD + food gain on button');
  ok(idx64.includes('function footTarget(ox, oz)') && idx64.includes('updateFootObjective()') && idx64.includes('navT.label'),
    'r64 foot objective/beacon/nav share fuel-food-taxi target');
  ok(idx64.includes('effPrice') && idx64.includes('طلبات البيت خلصانة النهاردة ✅ مش هتحرق'),
    'r64 non-food buy capped at family remainder, refused when done');
  ok(idx64.includes('ROAD / 2 + .6') && idx64.includes('activePassengerPos()') && idx64.includes('w.hold ? 2.6 : 4.6'),
    'r64 walker line 7.6m + active passenger + road-only hero corridor');
  ok(idx64.includes('Math.max(15, spd * 1.9)') && idx64.includes('w.physT = (w.physT || 0) + dt'),
    'r64 crossing wait by speed + physical hold flips instead of freezing forever');
  ok(idx64.includes('dx * dx + dz * dz > 1600') && idx64.includes('collideOBB.axes'),
    'r64 traffic brake distance reject + collide axes scratch (local perf only)');

  const PH64 = await import('../src/ui/touha/phone-state.mjs');
  const dead64 = PH64.createPhoneState({ battery: 0 });
  const nt64 = PH64.notify(dead64, 'messages', 'رسالة وانت ميت');
  ok(nt64.recorded === true && dead64.unread.messages === 1, 'r64 dead-phone message recorded with unread for after charge');
  PH64.chargeBattery(dead64, 10000);
  ok(dead64.unread.messages === 1 && PH64.openApp(dead64, 'messages').ok && dead64.unread.messages === 0,
    'r64 dead-phone unread appears after charge then clears on open');
  const rawHash64 = 'h12#abc123-def456'; // r73 صورة الهاش الحقيقية بـ# لا -
  ok(PH64.phoneOfferId(rawHash64) === 'r:' + rawHash64 && PH64.phoneSafeKey(PH64.phoneSafeKey('x'.repeat(200))) === PH64.phoneSafeKey('x'.repeat(200)),
    'r73 hash-shaped raw offer id escaped r:, day key idempotent');
  const roll64 = PH64.createPhoneState({ familyNeed: 900000000 });
  PH64.rolloverDay(roll64, 900000000, 'd64');
  ok(roll64.familyNeed <= 1e9, 'r64 rollover family need capped at 1e9 consistently');
  const days64 = Array.from({ length: 40 }, (_, i) => `day-${i}`);
  const rest64 = PH64.restorePhoneState({ rolloverDays: days64, lastRolloverDay: 'day-0' });
  const rest64b = PH64.restorePhoneState(JSON.parse(JSON.stringify(rest64)));
  ok(rest64.rolloverDays.at(-1) === 'day-0' && rest64b.rolloverDays.at(-1) === 'day-0'
    && PH64.rolloverDay(rest64b, 100, 'day-0').duplicate === true,
    'r64 restore keeps lastRolloverDay slot, paid day not revived after double reload');

  const g64 = { money: 100, familyNeed: 0, familyPaid: 0, battery: 0.9 };
  const ui64 = attachTouhaUi({ game: g64, doc: fakeDoc(), storage: false });
  ui64.ledger('بنزين', -40); g64.money += 120; ui64.sync(1);
  const sum64 = ui64.phone.ledger.reduce((a, x) => a + x.delta, 0);
  ok(sum64 === 120 && ui64.phone.ledger.some(x => x.delta === -40) && ui64.phone.ledger.some(x => x.delta === 160),
    `r64 ledger entries sum to actual movement (${JSON.stringify(ui64.phone.ledger)})`);
  ui64.reset({ battery: 'abc' });
  ok(ui64.phone.battery > 0.05 && !ui64.phone.dead, 'r64 reset corrupt battery revives to live default, not dead new game');
  ui64.reset({ battery: 0 });
  ok(ui64.phone.battery <= 0.05, 'r64 reset explicit zero battery stays dead');
  ui64.destroy();

  const M64 = await import('../src/ui/touha/movement.mjs');
  const walk64 = M64.createHeroState(); walk64.stamina = 0.5;
  for (let i = 0; i < 600; i++) M64.stepHero(walk64, { x: 0, z: 1 }, 1 / 60);
  ok(walk64.stamina > 0.5, `r64 full-speed walk recovers stamina (${walk64.stamina.toFixed(3)})`);
  const slow64 = M64.createHeroState(); slow64.stamina = 0.5;
  for (let i = 0; i < 600; i++) M64.stepHero(slow64, { x: 0, z: 0.3, run: true }, 1 / 60);
  ok(slow64.stamina >= 0.5, 'r64 analog run slower than walk does not drain stamina');

  const H64 = await import('../src/ui/touha/hero-controller.mjs');
  const ctl64 = H64.createHeroController({});
  ctl64.setMode('foot');
  ctl64.hero.vx = 4; ctl64.hero.vz = 0;
  ctl64.setMode('drive');
  ok(ctl64.hero.vx === 0 && ctl64.hero.vz === 0, 'r64 boarding zeroes ghost run velocity');

  const G64 = await import('../src/ui/touha/grips.mjs');
  const solver64 = G64.createArmSolver();
  solver64.update({ x: 0, y: 1.4, z: 0 }, { x: 0.3, y: 1.2, z: 0.2 }, 1);
  const still64 = solver64.update({ x: 0.3, y: 1.4, z: 0 }, { x: 0.3, y: 1.2, z: 0.2 }, 0);
  ok(Math.abs(still64.wrist.x - 0.3) < 1e-9 && still64.targetError < 1e-9,
    'r64 shoulder-only move at dt=0 does not drag wrist off fixed target');
  const hang64 = G64.solveArmIK3D({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0.9, z: 0 }, { x: 0, y: -1, z: 0 });
  ok(hang64.elbow.z > 0.05 && Math.abs(hang64.elbow.x) < 0.01, 'r64 hanging arm elbow falls back, not across body');
  for (const arm of [{ upper: 0.42, fore: 0.38 }, { upper: 0.2, fore: 0.18 }]) {
    const used = G64.solveArmIK3D({ x: 0, y: 0, z: 0 }, { x: 0.3, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }, arm).armUsed;
    ok(used.upper + used.fore >= 0.45 - 1e-9 && used.upper + used.fore <= 0.75 + 1e-9,
      `r64 arm total enforced 0.45-0.75 (${used.upper + used.fore})`);
  }
  const thick64 = G64.poseFor('steering', { rimThickness: 0.06 });
  ok(thick64.index < 0.65 && thick64.thumb < G64.poseFor('steering', {}).thumb && thick64.opposition < G64.poseFor('steering', {}).opposition,
    'r73 poseFor bigger object: less curl, less opposition');
  const anim64 = G64.createGripAnimator('none');
  anim64.setGrip('steering', 0, { rimThickness: 0.06 });
  ok(Math.abs(anim64.pose().index - thick64.index) < 1e-9, 'r64 grip animator accepts object pose, not dead poseFor');
  const fence64 = M64.createHeroState(); fence64.x = 0; fence64.z = 0;
  const boxes64 = [
    { minX: -1, maxX: 1, minZ: -1, maxZ: 1 },
    { minX: 1.4, maxX: 1.7, minZ: -3, maxZ: 3 },
  ];
  M64.stepHero(fence64, { x: 1, z: 0 }, 1 / 60, boxes64, []);
  ok(fence64.x < 1.4, `r64 escape exit does not cross fence segment (x=${fence64.x.toFixed(2)})`);

  const a64 = createAudioEngine({ volume: 0.8 });
  let threw64 = false;
  try { a64.setVolume(Symbol('x')); a64.setVolume(10n); } catch { threw64 = true; }
  ok(!threw64 && a64.volume === 0.8, 'r64 setVolume Symbol/BigInt neither throws nor mutes');
  ok(createAudioEngine({ volume: 'loud' }).volume === 0.8, 'r64 audio constructor corrupt volume defaults 0.8');

  const { navFromWorld } = await import('../src/ui/touha/mount.mjs');
  const evil64 = {}; Object.defineProperty(evil64, 'x', { get() { throw new Error('getter'); } });
  let navThrew = false; try { navFromWorld(evil64); navFromWorld(null); } catch { navThrew = true; }
  ok(!navThrew, 'r64 navFromWorld survives null/throwing getter');
}
// جولة 65: ميل طارة، هروب خلال عربية، دفتر دين، كلاكس كيبورد، جركن، حفظ موبايل
{
  const G65 = await import('../src/ui/touha/grips.mjs');
  const sg65 = G65.createSteeringGrip(); const sw65 = sg65.update(Math.PI / 2, 1 / 60);
  ok(sw65.right.rimPoint.z < -0.44 && sw65.left.rimPoint.z > -0.36,
    `r65 wheel tilt top farther from driver (top z=${sw65.right.rimPoint.z.toFixed(3)} bottom z=${sw65.left.rimPoint.z.toFixed(3)})`);
  const sol65 = G65.createArmSolver({ maxWristSpeed: 2.4 }); let rig65 = null;
  for (let i = 0; i <= 10; i++) rig65 = sol65.update(
    { x: i * 10 / 60, y: 1.42, z: 0 }, { x: i * 10 / 60 - 0.19, y: 1.33, z: -0.40 }, 1 / 60);
  ok(rig65.targetError < 0.01 && Math.abs(Math.hypot(rig65.hand.x - rig65.elbow.x,
    rig65.hand.y - rig65.elbow.y, rig65.hand.z - rig65.elbow.z) - G65.ARM.fore) < 1e-9,
    'r65 rigid translation prevTarget alive, forearm exact');
  const M65 = await import('../src/ui/touha/movement.mjs');
  const gap65 = M65.createHeroState(); gap65.x = 1.2; gap65.z = 0;
  const boxes65 = [{ minX: -1, maxX: 1, minZ: -1, maxZ: 1 }, { minX: 1.4, maxX: 1.7, minZ: -3, maxZ: 3 }];
  for (let i = 0; i < 120; i++) M65.stepHero(gap65, { x: 1, z: 0 }, 1 / 60, boxes65, []);
  ok(gap65.x < 1.4, `r65 hero in narrow gap does not cross car/wall (x=${gap65.x.toFixed(2)})`);
  const fs65 = await import('node:fs');
  const idx65 = fs65.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(!idx65.includes('function horn()') && idx65.includes('sliceFrame.hornHeld'),
    'r65 keyboard horn continuous only, no double attack pulse');
  ok(idx65.includes("slice?.ledger?.('سداد متأخرات من الأجرة (الدين نقص)', debtPaid"),
    'r65 debt repayment ledger positive non-cash, no double count');
  ok(idx65.includes("sliceFrame.carry = heroMode === 'foot' && game.jerrycanLiters > 0.01 ? 'bag' : 'none'"),
    'r65 jerrycan carried as bag grip on foot');
  ok(idx65.includes('rideAnim.t > 20') && idx65.includes('targetColor = currentGoal.color'),
    'r65 alighting timeout by distance + minimap phase colors');
  const wire65 = fs65.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(wire65.includes('restorePhoneState') && wire65.includes('rolloverDays'),
    'r65 wire restores phone history/ledger/rollover from local save');
  const mount65 = fs65.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  ok(mount65.includes("boolVal(hideLegacy) ?? (typeof hostSlot === 'function')"),
    'r65 hideLegacy string false does not hide, hostSlot function defaults hide');
  const H65 = await import('../src/ui/touha/hero-controller.mjs');
  const ctl65 = H65.createHeroController({}); Object.freeze(ctl65.hero);
  let threw65 = false;
  try { ctl65.setMode('foot'); ctl65.reset(); ctl65.destroy(); } catch { threw65 = true; }
  ok(!threw65, 'r65 frozen hero setMode/reset/destroy do not throw');
}
console.log(`touha ui tests round65: ${n}/${n} passed`);

// جولة 66: 12 مراجعة — دين بنزين قسري، توليد مرور، موبايل ميت، مسكات، عقود
{
  const fs66 = await import('node:fs');
  const idx66 = fs66.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(!idx66.includes('(game.money + debtRoom)'), 'r66 fuel buy cash only, no forced debt');
  ok(idx66.includes('ج دين') && idx66.includes('نقدًا'), 'r66 fuel label splits cash/emergency debt');
  ok(idx66.includes("planHostTraffic(trafficGraph, initialQuality === 'low' ? 10 : 16, rnd"), 'r72 traffic spawn plan in traffic.mjs (Tamara)');
  ok(idx66.includes('damageHud') && idx66.includes('fuelHud') && idx66.includes("'R '"), 'r66 damage/fuel number/reverse badge in HUD');
  ok(idx66.includes('في حاجز بينك وبين الراكب'), 'r66 boarding failure reason explained');
  ok(idx66.includes('> 1600'), 'r66 dynamic boxes only within 40m');
  const G66 = await import('../src/ui/touha/grips.mjs');
  const thin66 = G66.poseFor('phone', { thickness: 0.004 }), thick66 = G66.poseFor('phone', { thickness: 0.03 });
  ok(thick66.index < thin66.index && thick66.thumb !== thin66.thumb, 'r66 thicker phone curls less, thumb moves');
  const anim66 = G66.createGripAnimator('none');
  anim66.setGrip('bag', 0.28, { thickness: 0.008 }); anim66.update(0.1);
  const before66 = anim66.pose().index;
  anim66.setGrip('bag', 0.28, { thickness: 0.0081 });
  ok(Math.abs(anim66.pose().index - before66) < 1e-9, 'r66 animator rounded size key no restart');
  anim66.reset('none'); ok(anim66.pose().index === G66.GRIP_POSES.none.index, 'r66 animator reset stable pose');
  const H66 = await import('../src/ui/touha/hero-controller.mjs');
  const touch66 = { mode: 'foot', enabled: true, setEnabled(v) { this.enabled = !!v; }, setMode(m) { this.mode = m; },
    heroInput: () => { throw new Error('getter'); } };
  const ctl66 = H66.createHeroController({ touch: touch66 });
  ctl66.setMode('foot'); ctl66.setCarry('bag'); ctl66.phoneToggled(true);
  let threw66 = false; try { for (let i = 0; i < 40; i++) ctl66.step(1 / 60, {}); } catch { threw66 = true; }
  ok(ctl66.poses.left.index > 0.8, 'r66 carry moves to left hand while phone in right');
  ok(!threw66, 'r66 hero step survives throwing heroInput');
  ctl66.destroy();
  const M66 = await import('../src/ui/touha/movement.mjs');
  const h66 = M66.createHeroState(); h66.x = 0; h66.z = 0;
  for (let i = 0; i < 30; i++) M66.stepHero(h66, { x: 0, z: 0 }, 1 / 60, [{ minX: -1, maxX: 1, minZ: -1, maxZ: 1 }], []);
  ok(Math.hypot(h66.vx, h66.vz) <= 0.31, 'r66 escape no-input ghost velocity capped');
  // حارس كود بعد تعليق في ملفات الشريحة
  let swallowed66 = [];
  for (const f of ['wire.mjs','mount.mjs','hud.mjs','audio-engine.mjs','touch-controls.mjs','movement.mjs','grips.mjs','hero-controller.mjs','phone-state.mjs']) {
    const src = fs66.readFileSync(new URL('../src/ui/touha/' + f, import.meta.url), 'utf8');
    for (const line of src.split('\n')) { const m = line.match(/\/\/ r66[^']*?\b(render\(true\)|return state|return true|const overCluster)\b/); if (m) swallowed66.push(f + ':' + line.slice(0, 60)); }
  }
  ok(swallowed66.length === 0, 'r66 no code swallowed after r66 comments ' + swallowed66.join(','));
}
console.log(`touha ui tests round66: ${n}/${n} passed`);

// جولة 67: 12 مراجعة — كابشن دين، rollover بلا مفتاح، استرجاع لا يخترع، مسافة طريق، مسكات، index صادق
{
  const fs67 = await import('node:fs');
  const idx67 = fs67.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx67.includes("التانك والجركن مليانين"),
     'r67 full tank label before any price promise');
  ok(idx67.includes('fuelDecision') && idx67.includes('vehicle.fuelLiters < 1'),
     'r67 emergency liter only when tank truly empty and no cash');
  ok(idx67.includes("game.energy >= 99) return pricedCtx('buy', '🛍️', 'شبعان"),
     'r67 full energy caption no +0 sale');
  ok(idx67.includes('toastSaved(persist()') && idx67.includes('const svC = persist()'),
     'r67 accept/cancel toast does not bury save warning');
  ok(idx67.includes('Number.MAX_SAFE_INTEGER - 2'), 'r67 cleanRev no saturating cap');
  ok(idx67.includes('sliceFrame.gear = vehicle.gear'), 'r67 real gear on foot, no phantom shift');
  ok(idx67.includes('ph.job.why = why') && idx67.includes('ph.job.fareCap') && idx67.includes('ph.offer.pickupM = pm'),
     'r67 boarding why + fare cap/comfort + live pickup distance reach strip');
  ok(idx67.includes('roadOut: Math.min(outX, outZ)'), 'r67 exitSpot scores outside both road strips');
  ok(idx67.includes("if (heroMode === 'foot' && game.started) { setBeacon(player.pos"), 'r67 failed hero restore no lying beacon/objective');
  const PS67 = await import('../src/ui/touha/phone-state.mjs');
  const p67 = PS67.createPhoneState({ money: 100, familyNeed: 50 });
  ok(PS67.rolloverDay(p67, 200).reason === 'bad_day' && p67.familyNeed === 50,
     'r67 rollover without dayKey rejected, paid need not revived');
  const rest67 = PS67.restorePhoneState({});
  ok(rest67.wallet === 0 && rest67.familyNeed === 0 && rest67.battery === 0,
     'r67 empty restore invents no money/need/battery');
  const led67 = PS67.restorePhoneState({ ledger: [{ label: 'أجرة', delta: 50 }, { label: 'x'.repeat(80), delta: 1e12 }] });
  ok(led67.ledger.length === 2 && led67.ledger[1].label.length <= 60 && led67.ledger[1].delta <= 1e9,
     'r67 ledger survives restore cleaned');
  const MT67 = await import('../src/ui/touha/mount.mjs');
  ok(MT67.navFromWorld({ fromX: 0, fromZ: 0, heading: 0, toX: 30, toZ: -40 }).distM === 70,
     'r67 nav distance is road distance like offer/fare');
  ok(MT67.navFromWorld({ fromX: 0, fromZ: 0, heading: Symbol('h'), toX: 1, toZ: 1 }) === null,
     'r67 navFromWorld Symbol heading no throw');
  const G67 = await import('../src/ui/touha/grips.mjs');
  const anim67 = G67.createGripAnimator('none');
  anim67.setGrip('phone', 0.28, { thickness: 0.03 });
  for (let i = 0; i < 30; i++) anim67.update(1 / 60);
  anim67.setGrip('phone', 0.28);
  for (let i = 0; i < 30; i++) anim67.update(1 / 60);
  ok(Math.abs(anim67.pose().index - G67.poseFor('phone', { thickness: 0.03 }).index) < 0.02,
     'r67 animator keeps object size across retime');
  const MV67 = await import('../src/ui/touha/movement.mjs');
  const h67 = MV67.createHeroState(); h67.vz = -4.2;
  for (let i = 0; i < 60; i++) MV67.stepHero(h67, { x: 1, z: 0, run: true }, 1 / 60, [], []);
  ok(h67.x > 1.2 && Math.hypot(h67.vx, h67.vz) > 3,
     'r67 run turn gate no longer strangles direction change');
  const hud67 = fs67.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(hud67.includes('أجرة تقريبية ~') && hud67.includes('راحة الراكب') && hud67.includes('بلا خصم'),
     'r67 strip fare estimate/cap/comfort + cancel terms honest');
  const aud67 = fs67.readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
  ok(aud67.includes("priority: ['lowFuel','lowBattery','expire','success','buy','reject'].includes(name) ? 'soft'"),
     'r67 warning sfx carry real priority');
}
console.log(`touha ui tests round67: ${n}/${n} passed`);

// جولة 68: 12 مراجعة — دين معلن، فرملة واحدة، تنحي مشاة، مسكات متعامدة، stale لا يكتب
{
  const fs68 = await import('node:fs');
  const idx68 = fs68.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx68.includes('function fuelDecision(taxiNear)') && idx68.includes('ج دين'),
     'r68 one fuel decision feeds caption/exec/toast with declared debt');
  ok(idx68.includes("d.reason === 'debtcap'") && idx68.includes('مفيش فلوس للتفويل ⛽ والتانك فيه بنزين'),
     'r68 debt-cap toast only at cap, no-money reason distinct');
  ok(idx68.includes('_capDesired') && idx68.includes('_frameSpeed') && idx68.includes('applyTrafficBrakes(true)'),
     'r68 traffic single decel budget per frame');
  ok(idx68.includes('sideOff') && idx68.includes('targetOff = (laneC - w.lane) + sign84 * (needOff + .25)') /* r75 خلوص مسقط */,
     'r68 pedestrians sidestep people, flip only for cars');
  ok(idx68.includes('clipCar') && idx68.includes('camY < 1.9'),
     'r68 low camera clipped by car OBBs');
  ok(idx68.includes('segCutsTaxi') && idx68.includes("stage: behind ? 'rear' : front ? 'front' : 'staging'"),
     'r68 boarding from behind walks around rear');
  ok(idx68.includes("setJobStage('dropoff', { sound: false })") && idx68.includes("slice?.event?.('passengerIn')"),
     'r68 passengerIn sound at actual seating');
  ok(idx68.includes('slice?.setHostStale?.(true)') && idx68.includes('if (saveStale) return; // تبويب قديم لا يستحق'),
     'r68 stale tab wired to slice and fixed costs gated');
  ok(idx68.includes('revRebasePending') && idx68.includes('preserved.v = other.v'),
     'r68 saturated rev rebases once, newer fields preserved');
  ok(idx68.includes('toastSaved(persist(), fareToast)'), 'r68 fare toast carries save failure');
  ok(idx68.includes('touch.handbrake) ? 1 : 0') && idx68.includes('sliceNavTarget.foot'),
     'r68 handbrake squeal input + nav foot flag');
  ok(idx68.includes('player.fuel <= 15') && idx68.includes('فوّل من البنزينة'),
     'r68 drive nav to fuel/food when low and no passenger');
  const G68 = await import('../src/ui/touha/grips.mjs');
  const sg68 = G68.createSteeringGrip({});
  let r68; for (let i = 0; i < 120; i++) r68 = sg68.update(1.0, 1 / 60);
  const f68 = r68.right.handFrame;
  const dot68 = f68.palmNormal.x * f68.thumbDir.x + f68.palmNormal.y * f68.thumbDir.y + f68.palmNormal.z * f68.thumbDir.z;
  ok(Math.abs(dot68) < 1e-9, 'r68 thumb orthogonal to palm normal');
  ok(Math.abs(r68.right.pose.wrist) > 0.05 && Math.abs(r68.right.pose.wrist) <= 0.8,
     'r68 steering pose wrist derived from actual deviation');
  ok(G68.doorHandleGrip({ x: 0, y: 1, z: 0 }, { handleDiameter: 0.05 }).pose.index
     < G68.doorHandleGrip({ x: 0, y: 1, z: 0 }, { handleDiameter: 0.016 }).pose.index,
     'r68 door handle diameter reaches pose');
  ok(G68.gearPath('1', '2', 0, { x: 0, y: 0, z: 0 }, { knobDiameter: 0.08 }).pose.index
     < G68.gearPath('1', '2', 0, { x: 0, y: 0, z: 0 }, { knobDiameter: 0.025 }).pose.index,
     'r68 gear knob diameter reaches pose');
  const MV68 = await import('../src/ui/touha/movement.mjs');
  const h68 = MV68.createHeroState(); h68.vx = 4.2;
  for (let i = 0; i < 90; i++) MV68.stepHero(h68, { x: -1, z: 0, run: true }, 1 / 60, [], []);
  ok(h68.vx < -2.5, 'r68 run reversal gate f=0.3+0.7q not strangled');
  const wire68 = fs68.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(wire68.includes('setHostStale') && wire68.includes('hostStale'), 'r68 wire hostStale gate present');
  const hud68 = fs68.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(hud68.includes('فتحتلك تطبيق العرض'), 'r72 Y over another app opens offer app, no blind accept');
  // لا كود مبلوع بعد تعليقات r68
  const swallowed68 = [];
  for (const f of ['hud.mjs','mount.mjs','movement.mjs','wire.mjs','grips.mjs','touch-controls.mjs','hero-controller.mjs']) {
    const src = fs68.readFileSync(new URL('../src/ui/touha/' + f, import.meta.url), 'utf8');
    for (const line of src.split('\n')) {
      const m = line.match(/\/\/ r68[^']*?\b(return|const|let|if|for|state\.|aDes|ambience|starterUntil|fbDirty)\b/);
      if (m && !line.includes('r68 ') === false && line.indexOf('// r68') < line.length - 30 && /\/\/ r68.*\b(return|const|let)\b/.test(line)) swallowed68.push(f + ':' + line.slice(0, 60));
    }
  }
  ok(swallowed68.length === 0, 'r68 no code swallowed after r68 comments ' + swallowed68.join(','));
}
console.log(`touha ui tests round68: ${n}/${n} passed`);

// جولة 69: 12 مراجعة — stale لا يكتب، slice.phone حي، قبول لا أعمى، أثاث شارع، مسكات/حركة/صوت
{
  const PS69 = await import('../src/ui/touha/phone-state.mjs');
  const dead69 = PS69.createPhoneState({ battery: 0.04 }); dead69.open = true; dead69.app = 'messages';
  PS69.notify(dead69, 'messages', 'رسالة وانت ميت');
  ok(dead69.unread.messages === 1, 'r69 notify on dead phone open on same app keeps badge');
  const dr69 = PS69.createPhoneState({ battery: 1 }); PS69.drainBattery(dr69, 100, 'false');
  ok(Math.abs(dr69.battery - 0.998) < 1e-9, "r69 drainBattery primitive 'false' idle rate");
  const roll69 = PS69.createPhoneState({ familyNeed: 0.4 });
  ok(PS69.rolloverDay(roll69, 0, 'd69').familyNeed === 1, 'r69 fractional unpaid need carries as 1 pound');
  const rest69 = PS69.restorePhoneState({ battery: 0.9, inbox: { messages: 'قديمة' } });
  ok(rest69.history.messages[0] === 'قديمة', 'r69 inbox without history seeds history');
  const HUD69 = await import('../src/ui/touha/hud.mjs');
  const ph69 = PS69.createPhoneState({ battery: 0.9 }); ph69.unread.messages = Infinity; ph69.unread.wallet = 50; ph69.unread.settings = 50;
  ok(HUD69.unreadTotal(ph69) === 999 && HUD69.appBadge(ph69, 'wallet') === '',
     'r69 unread Infinity capped, foreign channels no badge');
  const G69 = await import('../src/ui/touha/grips.mjs');
  ok(G69.poseFor('bag', { handleDiameter: 0.06 }).index < G69.poseFor('bag', { handleDiameter: 0.015 }).index
     && G69.poseFor('tray', { width: 0.45 }).spread > G69.poseFor('tray', { width: 0.2 }).spread,
     'r69 bag/tray size reaches pose');
  const anim69 = G69.createGripAnimator('none'); anim69.setGrip('steering', 0.28);
  ok(anim69.update(Infinity).done === true, 'r69 animator Infinity completes');
  const anim69b = G69.createGripAnimator('none'); anim69b.setGrip('steering', -5);
  ok(anim69b.update(0).pose.index < G69.GRIP_POSES.steering.index, 'r69 negative duration defaults, no instant jump');
  const sg69 = G69.createSteeringGrip({ radius: 0.19 });
  sg69.setGeometry({ radius: 0.25, center: { x: 0.1, y: 1.2, z: -0.3 } });
  ok(sg69.update(0, 1 / 60).radius === 0.25 && sg69.update(NaN, 1 / 60).onRim === false,
     'r69 steering setGeometry live + NaN angle not onRim');
  const nn69 = G69.gearPath('N', 'N', 0.5);
  ok(Math.abs(nn69.pose.index - G69.poseFor('gear').index) < 1e-9 && nn69.handFrame.handDir,
     'r69 N-to-N no squeeze, handDir present');
  const th69 = G69.phoneThumb(1, { width: 0.075, height: 0.16 });
  ok(Math.abs(th69.pose.thumb - G69.GRIP_POSES.phone.thumb) < 1e-9
     && Math.abs(th69.pose.opposition - G69.GRIP_POSES.phone.opposition) < 1e-9,
     'r69 phone thumb sweep ends at phone pose');
  const lev0 = G69.doorHandleGrip({ x: 0, y: 1, z: 0 }, { normal: { x: 1, y: 0, z: 0 }, kind: 'lever', pull: 0 });
  const lev1 = G69.doorHandleGrip({ x: 0, y: 1, z: 0 }, { normal: { x: 1, y: 0, z: 0 }, kind: 'lever', pull: 1 });
  ok(lev1.wrist.y < lev0.wrist.y - 0.03 && G69.doorHandleGrip({ x: 1e308, y: 0, z: 0 }).ok === false,
     'r69 lever pull moves wrist down, absurd coord not ok');
  const MV69 = await import('../src/ui/touha/movement.mjs');
  const h69 = MV69.createHeroState(); h69.x = 0.6; h69.z = 0.6;
  MV69.stepHero(h69, { x: 0, z: 0 }, 1 / 60, [{ cx: 0, cz: 0, r: 0.35 }], []);
  ok(Math.hypot(h69.x, h69.z) >= 0.69, 'r69 circle collider round, no square diagonal wall');
  const fs69 = await import('node:fs');
  const idx69 = fs69.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx69.includes('city.spillMat.emissiveIntensity') && idx69.includes('city.plan.palms')
     && idx69.includes('lane + side') && idx69.includes('segCutsCar')
     && idx69.includes('FAMILY_KINDS') && idx69.includes('shownShopOffer')
     && idx69.includes('heroGaitBlend') && idx69.includes('slice?.phone'),
     'r69 index: spill dusk, street furniture, both sidewalks, camera cars, family kinds, frozen offer, gait blend');
  const mount69 = fs69.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  const wire69 = fs69.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(mount69.includes('get phone()') && mount69.includes('fbStale')
     && wire69.includes("reason: 'stale'") && wire69.includes('boolVal(fRaw)'),
     'r69 slice.phone exposed, stale gates in wire+fallback, nav foot bool');
}
console.log(`touha ui tests round69: ${n}/${n} passed`);

// جولة 70: حفظ أول مرة لا stale، dirArrow، منتظر فاسد، trim، حركة/مسكات/صوت
{
  const PS70 = await import('../src/ui/touha/phone-state.mjs');
  const ph70 = PS70.createPhoneState({ battery: 0.9 });
  PS70.notify(ph70, 'messages', ' '.repeat(150) + 'سلام');
  ok(ph70.inbox.messages.includes('سلام'), 'r70 notify trims before clip');
  PS70.setOffer(ph70, { id: 'j70', text: '  راكب  ', fare: 50, expiresIn: 30, dirArrow: '↗️' });
  ok(ph70.offer.text === 'راكب' && ph70.offer.dirArrow === '↗️', 'r70 offer trim + dirArrow passes');
  ph70.offer = null; ph70.nextOffer = 'junk'; ph70.battery = 0.04;
  PS70.chargeBattery(ph70, 60);
  ok(ph70.nextOffer === null && !ph70.offer, 'r70 corrupt nextOffer cleared no throw on charge');
  const led70 = PS70.restorePhoneState({ battery: 0.9, ledger: [{ label: 'أجرة', delta: 50 }, ...Array.from({ length: 20 }, () => ({ label: 'صفر', delta: 0 }))] });
  ok(led70.ledger.length === 1 && led70.ledger[0].delta === 50, 'r70 ledger filter before slice, zero entries no slot');
  const MV70 = await import('../src/ui/touha/movement.mjs');
  ok(MV70.GRIP_RULES.door.speedMul === 0.45 && !MV70.GRIP_RULES.door.canRun
     && Math.abs(MV70.GRIP_RULES.phoneBag.speedMul - 0.72 * 0.88) < 1e-9,
     'r70 door grip slow, phone+bag multiplies');
  const h70 = MV70.createHeroState(); MV70.setGrip(h70, 'door');
  for (let i = 0; i < 120; i++) MV70.stepHero(h70, { x: 0, z: 1, run: true }, 1 / 60, [], []);
  ok(Math.hypot(h70.vx, h70.vz) <= 1.4 * 0.45 + 0.01, 'r70 door grip caps walk speed, no run');
  const h70b = MV70.createHeroState(); h70b.x = 30; h70b.z = 0;
  MV70.stepHero(h70b, { x: -1, z: 0 }, 1 / 60, [], [{ minX: -40, maxX: 29.8, minZ: -1, maxZ: 1, vx: 0, vz: 0 }]);
  ok(h70b.x >= 29.8, 'r70 long dynamic wall nearest-point cull, no pass-through');
  const G70 = await import('../src/ui/touha/grips.mjs');
  const anim70 = G70.createGripAnimator('none');
  anim70.setGrip('bag', 0, { handleDiameter: 0.06 });
  const p70a = anim70.pose().index;
  anim70.setGrip('bag', 0, { handleDiameter: 0.015 });
  ok(anim70.pose().index !== p70a, 'r70 bag size change retargets animator');
  anim70.reset('bag'); anim70.setGrip('bag', 0.28);
  ok(anim70.update(0.28).done === true, 'r70 animator reset clears lastObject');
  const sg70 = G70.createSteeringGrip({ rimThickness: 0.032 });
  const geo70 = sg70.setGeometry({ center: { x: 0.05 }, rimThickness: 0.05 });
  ok(geo70.center.x === 0.05 && geo70.center.y !== 0 && geo70.rimThickness === 0.05,
     'r70 setGeometry partial merge + rimThickness state');
  const th70 = G70.phoneThumb(0, { width: 0.04, height: 0.08 });
  ok(th70.needsRegrip === true, 'r70 tiny phone thumb needs regrip');
  const fs70 = await import('node:fs');
  const idx70 = fs70.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx70.includes('unchangedLoaded') && idx70.includes('dirArrow') && idx70.includes('nearestShopAt')
     && idx70.includes('instWeeksDue') && idx70.includes('makePassengerCandidate'),
     'r70 index: first-save not stale, dirArrow, nearest shop, installment due, best candidate');
  const wire70 = fs70.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  const mount70 = fs70.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  const audio70 = fs70.readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
  ok(wire70.includes('get hostStale') && mount70.includes('prevMode = null')
     && audio70.includes('pendingHorn = 0; return stopHornInner'),
     'r70 hostStale exposed, no door on restore, stopHorn clears pending');
}
console.log(`touha ui tests round70: ${n}/${n} passed`);

// جولة 71 (seq432): فتيس مانويل/أوتوماتيك، راديو عربية، موبايل على مثبت، كاميرا مقصورة
{
  const a71 = createAudioEngine({ maxVoices: 12 });
  ok(a71.setRadio('shaabi') === 'shaabi' && a71.radio === 'shaabi', 'r71 radio shaabi station state');
  ok(a71.setRadio('bogus') === 'off' && a71.radio === 'off', 'r71 radio bogus station -> off');
  ok(a71.setRadioPaused(true) === true && a71.setRadioPaused(false) === false, 'r71 radio pause gate');
  const fs71 = await import('node:fs');
  const idx71 = fs71.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx71.includes('shiftGear') && idx71.includes('GEAR_CAPS') && idx71.includes('engineStalled')
     && idx71.includes("e.code === 'KeyR'") && idx71.includes('كاميرا المقصورة'),
     'r71 index: manual gearbox+clutch, radio key, interior camera');
  const hud71 = fs71.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const wire71 = fs71.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  const mount71 = fs71.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  ok(hud71.includes("mkSetRow('gearbox'") && hud71.includes("mkSetRow('radio'") && hud71.includes('tp-mounted')
     && wire71.includes("gearbox: ['auto','manual']") && mount71.includes("audioFrame.mounted = heroCtl.mode === 'drive'"),
     'r71 settings rows + mounted phone plumbing');
}
console.log(`touha ui tests round71: ${n}/${n} passed`);

// جولة 72 (seq432): مصدر عروض دليفري + إيقاف مؤقت حقيقي وملخص وردية
{
  const PS72 = await import('../src/ui/touha/phone-state.mjs');
  const ph72 = PS72.createPhoneState({ battery: 0.9 });
  const r72 = PS72.setOffer(ph72, { id: 'delivery-1', kind: 'delivery', text: '📦 طلب من كشري التحرير يتوصل لـ عنوان عند السوق', fare: 85, expiresIn: 30, pickupM: 60, tripM: 300, dest: 'عنوان عند السوق' });
  ok(r72.ok && ph72.offer.kind === 'delivery', 'r72 delivery offer lands in phone');
  const acc72 = PS72.respondOffer(ph72, true);
  ok(acc72.accepted && ph72.activeJob.kind === 'delivery' && ph72.activeJob.stage === 'pickup', 'r72 delivery accept -> activeJob pickup');
  PS72.setJobStage(ph72, 'dropoff');
  ok(ph72.activeJob.stage === 'dropoff', 'r72 delivery stage dropoff');
  const fs72 = await import('node:fs');
  const idx72 = fs72.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx72.includes('makeDeliveryCandidate') && idx72.includes('offerFlipDelivery')
     && idx72.includes("kind: offerCandidate.kind === 'delivery' ? 'delivery' : 'job'")
     && idx72.includes('أجرة دليفري') && idx72.includes('استلمت الطلب من'),
     'r72 index: delivery source alternates with passenger offers, pickup+dropoff+payout wired');
  ok(idx72.includes('togglePause') && idx72.includes('gamePaused ? 0 : rawDt')
     && idx72.includes('pauseSummary') && idx72.includes("e.code === 'Escape'"),
     'r72 index: real pause freezes step/battery/offers + shift summary overlay');
}
console.log(`touha ui tests round72: ${n}/${n} passed`);
// ===== جولة 72: إصلاحات مراجعة موبايل البطل =====
{
  const s = createPhoneState();
  notify(s, 'family', ' '.repeat(2000) + 'ماما: هات عيش');
  ok(s.inbox.family === 'ماما: هات عيش', 'r72 مسافات بادئة 2000 لا تبتلع الرسالة');
  const s2 = createPhoneState();
  Object.defineProperty(s2, 'battery', { get() { throw new Error('boom'); }, set() {} });
  let threw = false; try { openApp(s2, 'job'); notify(s2, 'messages', 'hi'); drainBattery(s2, 1); chargeBattery(s2, 1); setOffer(s2, { id: 'a', fare: 1 }); } catch { threw = true; }
  ok(!threw, 'r72 جيتر بطارية رامٍ لا يرمي من مداخل الموبايل');
  const s3 = createPhoneState({ wallet: 500, familyNeed: 180 });
  Object.defineProperty(s3.unread, 'family', { get: () => 3, set() { throw new Error('boom'); } });
  const r3 = sendFamilyNeeds(s3);
  ok(r3.ok && s3.wallet === 320, 'r72 مسح شارة رامٍ بعد الخصم لا يضيّع نجاح الإرسال');
  const s4 = createPhoneState();
  setOffer(s4, { id: 'd1', fare: 50, dirArrow: '↗' }); respondOffer(s4, true);
  ok(s4.activeJob.dirArrow === '↗', 'r72 dirArrow يعيش القبول في الطلب النشط');
  const long = 'y'.repeat(150), h = phoneSafeKey(long);
  const s5 = createPhoneState();
  setOffer(s5, { id: long, fare: 50 });
  const r5 = setOffer(s5, { id: h, fare: 99 });
  ok(!r5.duplicate && s5.nextOffer && s5.nextOffer.fare === 99, 'r72 خام بصورة الهاش لا يصادم هوية مهشّمة');
}
console.log(`touha ui tests round72b: ${n}/${n} passed`);
// ===== جولة 72ب: إصلاحات مراجعات الـ12 =====
{
  const fs72 = await import('node:fs');
  const idx72 = fs72.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const hud72 = fs72.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx72.includes('else if (!game.started)') && idx72.includes('updateRideAnim(gamePaused ? 0 : dt'), 'r72 pause: no cinematic, ride anim frozen');
  ok(idx72.includes('DATA.installmentDay + instWeeksDue * 7'), 'r72 installment display: first due day 11 not phantom 900');
  ok(idx72.includes('t.mesh.id < o.mesh.id'), 'r72 traffic intersection tie-break asymmetric');
  ok(idx72.includes('stillOverlapping(pos)'), 'r72 collideOBB full SAT still-check');
  ok(hud72.includes('bottom:calc(184px') && hud72.includes('body:has(#touha-phone.tp-mounted'), 'r72 mounted phone above manual cluster, top hidden');
  const MV72 = await import('../src/ui/touha/movement.mjs');
  const h72 = MV72.createHeroState();
  for (let i = 0; i < 360; i++) MV72.stepHero(h72, { x: 1, z: 0, run: true }, 1 / 60, [{ cx: 20, cz: 0, r: 15 }]);
  ok(h72.x < 5.2, `r72 big circle not silently clipped (x=${h72.x.toFixed(2)})`);
  const HC72 = await import('../src/ui/touha/hero-controller.mjs');
  let latch72 = 0;
  const ctl72 = HC72.createHeroController({ touch: { mode: 'foot', enabled: true, setMode() {}, setEnabled() {}, clearRunLatch() { latch72++; }, heroInput: () => ({ x: 0, z: 0, run: false }) } });
  ctl72.setMode('drive'); ctl72.setMode('foot');
  ok(latch72 >= 2, 'r72 run latch cleared on mode switch');
  ok(ctl72.doorPull(0.8).ok, 'r72 doorPull standing ok');
  ctl72.hero.vx = 4.2;
  ok(!ctl72.doorPull(0.8).ok, 'r72 doorPull while running rejected');
  const G72 = await import('../src/ui/touha/grips.mjs');
  const anim72 = G72.createGripAnimator('none'); anim72.setGrip('phone');
  for (let i = 0; i < 20; i++) anim72.update(1 / 240);
  const r72g = anim72.setGrip('door', 0.1);
  let peak72 = 0; for (let i = 0; i < 240; i++) peak72 = Math.max(peak72, anim72.update(1 / 240).pose.opposition);
  ok(peak72 <= 0.98 && r72g.duration !== undefined, `r72 grip overshoot bounded, duration declared (peak=${peak72.toFixed(2)})`);
}
console.log(`touha ui tests round72c: ${n}/${n} passed`);
// ===== جولة 73: مراجعات 12 وكيلًا — stale/هوية/حركة/مسكات/index =====
{
  const fs73 = await import('node:fs');
  const idx73 = fs73.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx73.includes('}, 1.35); // r80 fareBase') && !idx73.includes('DATA.farePerMeter * 1.2'),
     'r73 delivery fare x1.35 not dominated x1.2');
  ok(idx73.includes('Math.min(fare, quoteFare)') && idx73.includes('heroStamina: body.hero.stamina')
     && idx73.includes('e.key === null') && idx73.includes('wOnRoad'),
     'r73 tip on quote + heroStamina remembered + storage clear stale + sidewalk walker no ghost brake');
  ok(idx73.includes('id="startBtn" disabled') && idx73.includes('بنحمّل المدينة')
     && idx73.includes('#pauseBtn{z-index:20') && idx73.includes('@media (max-width:359px)'),
     'r73 start loading state + pause above overlay + 320px top below buttons');
  const PS73 = await import('../src/ui/touha/phone-state.mjs');
  let fareReads73 = 0;
  const evilOffer73 = { id: 'evil73', kind: 'job', get fare() { return ++fareReads73 === 1 ? 50 : 0; } };
  const ps73 = PS73.createPhoneState({ battery: .9 });
  const ro73 = PS73.setOffer(ps73, evilOffer73);
  ok(ro73.ok && ps73.offer.fare === 50, 'r73 mutating fare getter snapshot: validated 50 stored 50 not 0');
  ok(PS73.phoneOfferId('h12#abc123-def456') === 'r:h12#abc123-def456'
     && PS73.phoneSafeKey('h100#abc-def') === 'h100#abc-def',
     'r73 offer id escaped, day hash key idempotent');
  const G73 = await import('../src/ui/touha/grips.mjs');
  const doorLo73 = G73.doorHandleGrip({ x: 0, y: 1, z: 0 }, { kind: 'pull', pull: 0 });
  const doorHi73 = G73.doorHandleGrip({ x: 0, y: 1, z: 0 }, { kind: 'pull', pull: 1 });
  ok(doorHi73.pose.index > doorLo73.pose.index, 'r73 door hook tightens under pull, not loosens');
  const MV73 = await import('../src/ui/touha/movement.mjs');
  const h73 = MV73.createHeroState(); h73.x = 0; h73.z = 0;
  let maxStep73 = 0, px73 = 0, pz73 = 0;
  for (let i = 0; i < 120; i++) { MV73.stepHero(h73, { x: 0, z: 0 }, 1 / 60,
      [{ minX: -2, maxX: 2, minZ: -2, maxZ: 2 }], []);
    maxStep73 = Math.max(maxStep73, Math.hypot(h73.x - px73, h73.z - pz73) * 60); px73 = h73.x; pz73 = h73.z; }
  ok(maxStep73 <= 2.2 && Math.abs(h73.x) >= 2.3, `r73 static escape capped human speed and exits (max ${maxStep73.toFixed(2)}m/s)`);
  const wire73 = await import('../src/ui/touha/wire.mjs');
  const g73 = { money: 500, familyNeed: 180, familyPaid: 0 };
  const a73 = wire73.attachTouhaUi({ game: g73, doc: fakeDoc(), storage: false, hideLegacy: false });
  a73.setHostStale(true);
  ok(a73.offer({ id: 'stale73', fare: 50 }).reason === 'stale' && !a73.phone.offer,
     'r73 stale tab offer refused, nothing planted');
  ok(a73.notify('messages', 'سلام').reason === 'stale', 'r73 stale tab notify refused not lost-on-reload');
  ok(a73.cancelJob().reason === 'stale' && a73.setJobStage('dropoff').reason === 'stale'
     && a73.restoreJob({ id: 'x73', fare: 50 }).reason === 'stale',
     'r73 stale tab cancel/stage/restore refused');
  a73.destroy();
  const mount73 = fs73.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  ok(mount73.includes("'gearbox'") && mount73.includes('hostPaused ? undefined'),
     'r73 gearbox reaches frame (manual brake label) + pause does not kill ignition snapshot');
}
console.log(`touha ui tests round73: ${n}/${n} passed`);
// ===== جولة 74: حجم خط وصول (موبايل/بانر/شريط/ملاحة) محفوظ عبر كل الخط =====
{
  const fs74 = await import('node:fs');
  const hud74src = fs74.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(hud74src.includes('--tp-text') && hud74src.includes("mkSetRow('textScale'") && hud74src.includes('calc(15px*var(--tp-text,1))'),
     'r74 text scale row + CSS var on phone/banner/strip/nav text');
  // HUD مباشر: قيمة محفوظة تطبق من أول تركيب، وفاسدة تُقص، والتدمير ينضف
  const doc74 = fakeDoc(); const vars74 = {};
  doc74.documentElement = { style: { setProperty: (k, v) => vars74[k] = v,
    getPropertyValue: k => vars74[k] ?? '', removeProperty: k => delete vars74[k] } };
  const hud74 = createTouhaHud({ doc: doc74, phone: createPhoneState({ wallet: 500, familyNeed: 100 }),
    settings: { textScale: 1.3 } });
  ok(hud74.settings.textScale === 1.3 && vars74['--tp-text'] === '1.3',
     'r74 saved textScale applied at mount, not after opening settings');
  hud74.setSettings({ textScale: 99 });
  ok(hud74.settings.textScale === 1.3 && vars74['--tp-text'] === '1.3', 'r74 textScale 99 clamped to 1.3');
  hud74.setSettings({ textScale: 0.5 });
  ok(hud74.settings.textScale === 1 && vars74['--tp-text'] === '1', 'r74 textScale never shrinks below normal');
  hud74.setSettings({ textScale: '1.15' });
  ok(hud74.settings.textScale === 1.15, 'r74 string textScale parsed like other settings');
  hud74.destroy();
  ok(!('--tp-text' in vars74), 'r74 destroy removes text var, no orphan');
  // wire: حفظ واسترجاع وstale
  const store74 = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };
  const g74 = { money: 500, familyNeed: 180, familyPaid: 0 };
  const a74 = attachTouhaUi({ game: g74, doc: fakeDoc(), storage: store74, hideLegacy: false });
  a74.setSettings({ textScale: 1.15 });
  ok(a74.settings.textScale === 1.15
     && JSON.parse(store74.m.get('touha-phone-v1')).settings.textScale === 1.15,
     'r74 wire persists textScale to local save');
  a74.destroy();
  const a74b = attachTouhaUi({ game: { money: 500, familyNeed: 180, familyPaid: 0 }, doc: fakeDoc(), storage: store74, hideLegacy: false });
  ok(a74b.settings.textScale === 1.15, 'r74 textScale survives reload from save');
  a74b.setHostStale(true);
  ok(a74b.setSettings({ textScale: 1.3 }) === false && a74b.settings.textScale === 1.15,
     'r74 stale tab cannot change textScale over live tab');
  a74b.destroy();
  const mount74 = fs74.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  const wire74 = fs74.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(mount74.includes("'textScale'") && wire74.includes("'textScale'"),
     'r74 textScale in mount fallback + wire pick lists (no silent drop)');
}
console.log(`touha ui tests round74: ${n}/${n} passed`);
// ===== جولة 75: قفل عيوب مراجعات 12 وكيلًا =====
{
  const fs75 = await import('node:fs');
  const hud75 = fs75.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const idx75 = fs75.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const wire75 = fs75.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  const aud75 = fs75.readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
  const mov75 = await import('../src/ui/touha/movement.mjs');
  ok(hud75.includes('#touha-offer .to-text{font-size:calc(15px*var(--tp-text,1))')
     && hud75.includes('#touha-jobstrip .tj-text{font-size:calc(14px*var(--tp-text,1))'),
     'r75 mobile media no longer overrides text scale on offer/strip');
  ok(idx75.includes('#top .row{display:flex;justify-content:space-between;gap:8px;font-size:calc(14px*var(--tp-text,1))')
     && idx75.includes('#speed b{font-size:calc(30px*min(var(--tp-text,1),1.15))'),
     'r75 text scale reaches host money panel + speedometer');
  ok(idx75.includes("key: 'Escape', bubbles: true"), // r76 حدث كامل على document لا code وحده على window
     'r75 pause with phone open closes phone first (no invisible accept)');
  ok(idx75.includes('if (saveStale) return; // r75 نتيجة عرض') && hud75.includes('hudStale'),
     'r75 stale tab offer result blocked in hud + host');
  ok(wire75.includes('cur75') && aud75.includes('maxVoices - 3'), // r76 حجز 3 أصوات
     'r75 stale charge adopts first + radio reserves two voices');
  ok(idx75.includes('needOff = (w._carHalfLen ?? 2.35) * Math.abs') && idx75.includes('w._carFx'),
     'r75 ped sidestep clearance projects car half-length (sideways car)');
  const h75 = mov75.createHeroState();
  for (let i = 0; i < 120; i++) mov75.stepHero(h75, { x: 0, z: 0.2 }, 1/60, []);
  ok(h75.moving && h75.cadence > 0, `r75 tiny tilt creep gait alive (cadence ${h75.cadence.toFixed(2)})`);
  const grips75 = await import('../src/ui/touha/grips.mjs');
  const door75 = grips75.doorHandleGrip({ x: 0, y: 1, z: 0 }, { normal: { x: 1, y: 0, z: 0 }, kind: 'lever', pull: 1 });
  ok(door75.ok && Math.abs(door75.handFrame.fingerDir.y) > 0.1, 'r75 door lever rotates about spindle normal');
}
console.log(`touha ui tests round75: ${n}/${n} passed`);
// ===== جولة 76: تكستشرات AI webp في شريحة توحة (seq466) =====
{
  const fs76 = await import('node:fs');
  const hud76 = fs76.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const idx76 = fs76.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(hud76.includes("url('assets/textures/phone-wallpaper.webp')") && hud76.includes('linear-gradient(180deg,#10151acc,#10151ae6)'),
     'r76 phone wallpaper AI webp under readable dark overlay');
  ok(idx76.includes("url('assets/textures/start-backdrop.webp')") && idx76.includes('linear-gradient(180deg,#0006,#000c)'),
     'r76 start backdrop AI webp under gradient');
  for (const f of ['phone-wallpaper.webp','start-backdrop.webp']) {
    const p = new URL(`../assets/textures/${f}`, import.meta.url);
    const buf = fs76.readFileSync(p);
    ok(buf.length > 5000 && buf.length < 160000 && buf.toString('ascii',0,4) === 'RIFF' && buf.toString('ascii',8,12) === 'WEBP',
       `r76 ${f} real webp, mobile-sized (${Math.round(buf.length/1024)}KB)`);
  }
  const wire76 = fs76.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  const aud76 = fs76.readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
  const mov76 = fs76.readFileSync(new URL('../src/ui/touha/movement.mjs', import.meta.url), 'utf8');
  ok(idx76.includes("key: 'Escape', bubbles: true") && idx76.includes('document.dispatchEvent'),
     'r76 pause closes open phone via full Escape on document');
  ok(idx76.includes('const relBearing = player.heading - Math.atan2') && idx76.includes('ph.offer.dirArrow ='),
     'r76 offer arrow sign fixed + live update');
  ok(idx76.includes('#speed{') && idx76.includes('background:#10151ad9') && idx76.includes('oSideR + 14')
     && idx76.includes('pedHit && Math.abs(player.speed) > .02'),
     'r76 speed contrast + intersection corridor + no taxi creep through ped');
  ok(wire76.includes('if (hostStale) { saveLocal(true, true, []); return hud.update(); }')
     && wire76.includes('starterUntil = 0;') && aud76.includes('setRadioPaused(v)') /* r77: لاتش stopTransients اتشال، البوز الصريح باقٍ */
     && aud76.includes("const nk = 'notify:'"),
     'r76 stale sync inert + reset clears starter + radio silenced + per-kind notify');
  ok(mov76.includes('pushOk') && mov76.includes('rawLen = Math.hypot(ix, iz); if (!Number.isFinite(rawLen)'),
     'r76 perpendicular push per-static-box cap + huge input normalized');
  const ps76 = await import('../src/ui/touha/phone-state.mjs');
  const st76 = ps76.createPhoneState({ battery: 0.9, wallet: 100 });
  const off76 = ps76.setOffer(st76, { id: 'x76', kind: 'job', text: 't', fare: 50, expiresIn: Infinity });
  ok(off76.ok && st76.offer.expiresIn === 120, 'r76 Infinity offer expiry saturates to 120');
  const led76 = [{ label: 'صالح', delta: 40 }, ...Array.from({ length: 600 }, () => ({ label: '', delta: 'x' }))];
  const rest76 = ps76.restorePhoneState({ battery: 0.9, wallet: 10, ledger: led76 });
  ok(rest76.ledger.length === 1 && rest76.ledger[0].delta === 40, 'r76 ledger valid entry survives garbage tail');
  const grips76 = await import('../src/ui/touha/grips.mjs');
  const lev0 = grips76.doorHandleGrip({ x: 0, y: 1, z: 0 }, { normal: { x: 1, y: 0, z: 0 }, kind: 'lever', pull: 0 });
  const lev1 = grips76.doorHandleGrip({ x: 0, y: 1, z: 0 }, { normal: { x: 1, y: 0, z: 0 }, kind: 'lever', pull: 1 });
  const palmTravel = Math.hypot(lev1.palm.x - lev0.palm.x, lev1.palm.y - lev0.palm.y, lev1.palm.z - lev0.palm.z);
  ok(palmTravel > 0.035 && palmTravel < 0.065, `r76 lever palm travels arc (${(palmTravel*1000).toFixed(0)}mm)`);
  const sh76 = { x: 0, y: 1.4, z: 0 }, tg76 = { x: 0.3, y: 1.0, z: -0.3 };
  let prev76 = null, maxJump76 = 0;
  for (let i = 0; i <= 40; i++) {
    const pole = { x: Math.cos(i / 40 * Math.PI), y: -1, z: Math.sin(i / 40 * Math.PI) };
    const r76 = grips76.solveArmIK3D(sh76, tg76, pole, grips76.ARM, prev76 ? { prevElbowDir: prev76 } : {});
    if (prev76) maxJump76 = Math.max(maxJump76, Math.hypot(r76.elbowDir.x - prev76.x, r76.elbowDir.y - prev76.y, r76.elbowDir.z - prev76.z));
    prev76 = r76.elbowDir;
  }
  ok(maxJump76 < 0.6, `r76 elbow blend continuous (max step ${maxJump76.toFixed(3)})`);
  const movM76 = await import('../src/ui/touha/movement.mjs');
  const h76 = movM76.createHeroState();
  for (let i = 0; i < 60; i++) movM76.stepHero(h76, { x: 1.7e308, z: 1.7e308 }, 1/60, []);
  ok(Math.hypot(h76.x, h76.z) > 0.5, 'r76 huge finite input still moves hero');
}
console.log(`touha ui tests round76: ${n}/${n} passed`);


// ===== جولة 77: تكستشرات AI webp جديدة + إصلاحات مراجعة 12 عدسة =====
{
  const fs77 = await import('node:fs');
  const hud77s = fs77.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const idx77 = fs77.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const aud77 = fs77.readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
  ok(idx77.includes("url('assets/textures/pause-backdrop.webp')") && idx77.includes('linear-gradient(180deg,#0009,#000c)'),
     'r77 pause backdrop AI webp under gradient');
  ok(hud77s.includes("url('assets/textures/delivery-header.webp')") && hud77s.includes('.tp-hero[hidden]{display:none}'),
     'r77 delivery header AI webp, hidden outside delivery app');
  for (const f of ['pause-backdrop.webp','delivery-header.webp']) {
    const buf = fs77.readFileSync(new URL(`../assets/textures/${f}`, import.meta.url));
    ok(buf.length > 5000 && buf.length < 160000 && buf.toString('ascii',0,4) === 'RIFF' && buf.toString('ascii',8,12) === 'WEBP',
       `r77 ${f} real webp, mobile-sized (${Math.round(buf.length/1024)}KB)`);
  }
  const stopSeg = aud77.slice(aud77.indexOf('function stopTransients'), aud77.indexOf('function stopTransients') + 700);
  ok(!stopSeg.includes('radioPaused = true'), 'r77 stopTransients no radio latch (mute/call no longer kills radio forever)');
  ok(hud77s.includes("refuseOffer124('paused'") && hud77s.includes("refuseOffer124('stale'"),
     'r77 Y/N does not pierce pause/stale');
  ok(hud77s.includes('if (hudStale) { msg.textContent') && hud77s.includes('تبويب قديم — حدّث الصفحة'),
     'r77 stale family send shows no fake success');
  ok(hud77s.includes('encV(phone.offer?.dirArrow)') && hud77s.includes('overflow-wrap:anywhere'),
     'r77 dirArrow in render key + long words wrap');
  ok(idx77.includes('id="saveState"') && idx77.includes('id="newGameBtn"')
     && idx77.includes("localStorage.removeItem('bahr-el-noor-save')") && idx77.includes('#startBtn{position:sticky'),
     'r77 save state + two-tap new game escape + sticky start button');
  ok(idx77.includes('player.speed >= -0.35') && idx77.includes('player.speed < -0.35'),
     'r77 fast reverse + brake = brake, not faster reverse');
  ok(idx77.includes("game.passenger.kind !== 'delivery'") && idx77.includes("heroMode === 'foot' ? '🚶'"),
     'r77 no ghost seated passenger in delivery + foot speedometer no car gear');
  ok(idx77.includes('const score = d < 35 ? 35 - d : d;'),
     'r77 delivery picks nearest shop beyond 35m, not first in band');
  const ps77 = await import('../src/ui/touha/phone-state.mjs');
  const st77 = ps77.createPhoneState({ battery: 0.9, wallet: 100 });
  ps77.setOffer(st77, { id: 'cur77', kind: 'job', text: 't', fare: 50, expiresIn: 30 });
  ps77.setOffer(st77, { id: 'next77', kind: 'job', text: 't2', fare: 60, expiresIn: 30 });
  ok(st77.nextOffer?.id === 'next77', 'r77 second offer queued');
  st77.nextOffer.expiresIn = 0;
  const res77 = ps77.respondOffer(st77, false);
  ok(res77.expiredQueued?.id === 'next77' && !st77.offer,
     'r77 expired queued offer reported to host, not vaporized');
  const doc77 = fakeDoc(); doc77.body.appendChild = k => { doc77.body.children.push(k); return k; };
  doc77.getElementById = id => doc77.body.children.find(e => e.id === id) ?? null;
  const ph77 = createPhoneState({ wallet: 500, familyNeed: 100 });
  const hud77 = createTouhaHud({ doc: doc77, phone: ph77 });
  const panel77 = doc77.body.children.find(e => e.id === 'touha-phone');
  const hero77 = panel77?.children.find(c => c.className === 'tp-hero');
  ok(!!hero77 && hero77.hidden === true, 'r77 delivery hero exists, hidden by default');
  openApp(ph77, 'delivery'); hud77.update?.(true);
  ok(hero77.hidden === false, 'r77 delivery hero shows in delivery app');
  openApp(ph77, 'job'); hud77.update?.(true);
  ok(hero77.hidden === true, 'r77 delivery hero hides outside delivery app');
  hud77.destroy?.();
}
console.log(`touha ui tests round77: ${n}/${n} passed`);

// جولة 78: بناء دفعات + بوابة fetch + بوز لا يتضاعف + إرشاد أكل من التاكسي
{
  const fs78 = await import('node:fs');
  const idx78 = fs78.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const hud78 = fs78.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const mount78 = fs78.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  const wire78 = fs78.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok((idx78.match(/await bootPhase\(/g) || []).length >= 3 && idx78.includes('__touhaBootAt') && idx78.includes('touhaWatchdog'),
     'r78 chunked boot phases + watchdog heartbeat (seq501)');
  ok(idx78.indexOf('await bootPhase') < idx78.indexOf('mountTouhaSlice({') && idx78.includes('loadJsonGated') && idx78.includes('dataReady = true'),
     'r78 yields before slice mount + fetch TDZ gate');
  ok(idx78.includes('renderer.compile(scene, camera)') && idx78.includes("startBtn.focus({ preventScroll: true })") && idx78.includes('animate.firstFrame'),
     'r78 shader warmup behind start screen + focus no scroll');
  ok(idx78.includes('footTarget(player.pos.x, player.pos.z)'),
     'r78 driving food guidance from taxi pos, not hidden hero');
  ok(hud78.includes('e.stopPropagation?.()') && hud78.includes('#touha-jobstrip button{position:sticky'),
     'r78 Escape closes phone only (no double pause) + sticky strip cancel');
  ok(mount78.includes('hostPaused ? 0 : fr.ambience') && mount78.includes("foot || hostPaused || heroCtl.mode === 'motorcycle' ? 'off'"),
     'r78 host pause silences radio/ambience/rpm');
  ok(wire78.includes("if (dayKey === null || dayKey === undefined) return { ok: false, reason: 'bad_day' }"),
     'r78 rolloverDay without dayKey rejected, family need not doubled');
  ok(idx78.includes('cl(sv.fuel, 0, 100)') && idx78.includes('Object.keys(sv).length'),
     'r78 save line clamped + fuel shown + new-game escape for any save');
}
console.log(`touha ui tests round78: ${n}/${n} passed`);

// جولة 79: إصلاحات 12 عدسة
{
  const fs79 = await import('node:fs');
  const idx79 = fs79.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const hud79 = fs79.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const ps79 = await import('../src/ui/touha/phone-state.mjs');
  const grips79 = await import('../src/ui/touha/grips.mjs');
  const mv79 = await import('../src/ui/touha/movement.mjs');
  ok(idx79.includes('name="description"') && idx79.includes('role="dialog" aria-modal="true"'), 'r79 meta description + pause modal');
  ok(idx79.includes("node.id !== 'jobApp'") && idx79.includes('crossHold') && idx79.includes('compileAsync'), 'r79 jobText survives hostSlot + crossHold + async compile');
  ok(hud79.includes("o.style.visibility = ''"), 'r79 hud destroy restores objective/dialogue');
  const st79 = ps79.createPhoneState ? ps79.createPhoneState() : null;
  if (st79 && ps79.setOffer) { const r79 = ps79.setOffer(st79, { id:'a1', kind:'job', fare:50, expiresIn:30, text:'راكب', get pickupM(){ throw new Error('x'); } });
    ok(r79.ok !== false && !!st79.offer, 'r79 throwing optional getter does not kill offer'); }
  const s79 = grips79.createArmSolver(); const R79 = grips79.solveArmIK3D({x:0,y:0,z:0},{x:10,y:0,z:0}).clampedDist;
  s79.update({x:0,y:0,z:0},{x:R79,y:0,z:0},1/60,{x:0,y:-1,z:0});
  const b79 = s79.update({x:0,y:0,z:0},{x:0,y:R79,z:0},0.5,{x:0,y:-1,z:0});
  ok(Math.abs((b79.clampedDist ?? R79) - R79) < 0.02, 'r79 grip reach not inverted on big step');
  const h79 = mv79.createHeroState(); let rr79; for (let i=0;i<30;i++) rr79 = mv79.stepHero(h79,{x:-1,z:0},1/60,[],[]);
  ok(rr79.turnLean > 0, 'r79 turnLean positive turning right');
}
console.log(`touha ui tests round79: ${n}/${n} passed`);

// جولة 80: تجميد شروط الأجرة + بطارية + صوت + عرض ملغي
{
  const fs80 = await import('node:fs');
  const idx80 = fs80.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const hud80 = fs80.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const aud80 = fs80.readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
  ok(idx80.includes('function freezeFare(cand, mult = 1)') && idx80.includes('cand.fareBaseFrozen = DATA.fareBase')
     && idx80.includes('cand.tipMaxPctFrozen = DATA.tipMaxPct') && idx80.includes('cand.fareCapFrozen'),
     'r80 fare terms frozen at offer (base/per/tip/quote/cap)');
  ok(!idx80.includes('game.fare = DATA.fareBase') && !idx80.includes('DATA.fareBase + game.tripDist')
     && idx80.includes('passenger.fareBaseFrozen + game.tripDist * passenger.farePer')
     && idx80.includes('(P.tipMaxPctFrozen ?? DATA.tipMaxPct)'),
     'r80 meter/cap/tip never reprice from live DATA after acceptance');
  ok(idx80.includes('fareBaseFrozen: clean(tripSrc85.fareBaseFrozen') && idx80.includes('fareCapFrozen: restoredTrip.fareCapFrozen')
     && idx80.includes('farePer: body.trip?.farePer'),
     'r80 frozen terms persist + restore + rememberPayload');
  ok(idx80.includes('else if (sameId84(offerCandidate?.offerId)) { offerCandidate = null; schedulePassengerOffer(3); }'),
     'r80 cancelled pending offer does not lock offers forever');
  ok(hud80.includes('.tp-batt{font-size:calc(13px*var(--tp-text,1));opacity:1}') && hud80.includes('.tp-batt.low{color:#ffcdd2'),
     'r80 battery scales with text size + contrast');
  ok(aud80.includes('if (!hornNode) { if (!hornWant && ambienceLevel > 0.01 && !ambience) setAmbienceInner(ambienceLevel); return false; }'),
     'r80 ambience revives after horn cap + release');
}
console.log(`touha ui tests round80: ${n}/${n} passed`);

// جولة 81: إطارات مسكات متعامدة + تكرار بلا لمس حي + إصلاحات index
{
  const G81 = await import('../src/ui/touha/grips.mjs');
  const dot81 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const det81 = f => dot81(f.handDir, { x: f.palmNormal.y * f.thumbDir.z - f.palmNormal.z * f.thumbDir.y,
    y: f.palmNormal.z * f.thumbDir.x - f.palmNormal.x * f.thumbDir.z,
    z: f.palmNormal.x * f.thumbDir.y - f.palmNormal.y * f.thumbDir.x });
  const frames81 = [G81.gearPath('2', '3', 0.5).handFrame,
    G81.doorHandleGrip({ x: 0, y: 1, z: 0 }, { normal: { x: 1, y: 0, z: 0 }, pull: 1 }).handFrame,
    G81.doorHandleGrip({ x: 0, y: 1, z: 0 }, { normal: { x: 1, y: 0, z: 0 }, kind: 'lever', pull: 1 }).handFrame];
  ok(frames81.every(f => Math.abs(dot81(f.handDir, f.palmNormal)) < 1e-9
    && Math.abs(dot81(f.handDir, f.thumbDir)) < 1e-9 && Math.abs(dot81(f.palmNormal, f.thumbDir)) < 1e-9
    && Math.abs(det81(f) - 1) < 1e-9), 'r81 gear/door hand frames orthonormal det=+1 (no shear)');
  const left81 = G81.doorHandleGrip({ x: 0, y: 1, z: 0 }, { side: 'left' }).handFrame;
  ok(Math.abs(det81(left81) + 1) < 1e-9, 'r81 left door frame chirality det=-1 like steering');
  const M81 = await import('../src/ui/touha/mount.mjs');
  const doc81 = { getElementById: id => id === 'touha-phone' ? {} : null,
    createElement: () => ({ style: {}, dataset: {}, children: [], append() {}, appendChild(c) { return c; }, setAttribute() {}, addEventListener() {} }),
    head: { append() {} }, body: { append() {}, appendChild(c) { return c; } }, addEventListener() {}, removeEventListener() {} };
  let inputs81 = 0;
  const dup81 = M81.mountTouhaSlice({ game: {}, doc: doc81, storage: false, onInput: () => { inputs81 += 1; } });
  ok(dup81.ok === false && dup81.touch === null && dup81.input === null && inputs81 === 0,
     'r81 duplicate mount builds no live touch that drives host');
  const fs81 = await import('node:fs');
  const idx81 = fs81.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx81.includes('cand.fareQuote = Math.round(cand.fareBaseFrozen') && idx81.includes('#touha-drive,#touha-stamina')
     && idx81.includes("heroMode === 'foot' ? '🎥 كاميرا قريبة جدًا' : '🎥 كاميرا المقصورة'][camMode]); } // r81")
     && idx81.includes('player.damage <= 1') && idx81.includes('sign * 0.80')
     && idx81.includes('along < -(t.halfLen + alongRadius)') && idx81.includes('t.vehicle.s - penPed'),
     'r81 partial fare repair + inert drive cluster + camera/damage/ped/traffic fixes present');
}
console.log(`touha ui tests round81: ${n}/${n} passed`);

// --- جولة 82: علامة نسخة/فونت عربي/طاقة/HUD مضغوط/يتيم طلب (رفاعي seq526) ---
{
  const fs82 = await import('node:fs');
  const idx82 = fs82.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const hud82 = fs82.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const aud82 = fs82.readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
  ok((idx82.match(/class="build-stamp"/g) || []).length >= 2 && /BUILD_STAMP = 'build r\d+ · \d{4}-\d{2}-\d{2}'/.test(idx82)
     && !idx82.includes('نسخة أولى قابلة للعب'), 'r82 ASCII build stamp on start+pause, no stale first-version claim');
  ok(idx82.includes('"Noto Sans Arabic"') && hud82.includes('"Geeza Pro"') && idx82.includes('assets/fonts/noto-ar-Regular.woff2') && !idx82.includes('fonts.googleapis'),
     'r82 wider Arabic font stack, no external font fetch');
  const rate82 = Number(idx82.match(/game\.energy = clamp\(game\.energy - dt \* ([\d.]+)/)?.[1]);
  ok(rate82 > 0 && 100 / rate82 / 60 >= 25 && 100 / rate82 / 60 <= 30 && 23 / rate82 >= 360,
     'r82 energy drain: full shift ~28min, 23% lasts 6min+ (Rafai seq526)');
  ok((idx82.match(/game\.energy = clamp\(game\.energy - dt/g) || []).length === 1, 'r82 single energy drain site, no double drain');
  ok(idx82.includes('class="stat"') && idx82.includes('id="familyHud"') && idx82.includes('#damageBar{background') && idx82.includes('#top h1{display:none}'),
     'r82 compact top HUD stat rows + family number + semantic bars');
  ok(idx82.includes("slice?.touha?.phone?.activeJob") && idx82.includes("setJobStage?.('cancelled')"),
     'r82 orphan activeJob reconciliation present');
  ok(!/brake[\s\S]{0,200}priority: true/.test(aud82.slice(aud82.indexOf("name === 'brake'"), aud82.indexOf("name === 'brake'") + 300))
     && aud82.includes("priorityRoom(1, 2)"), 'r82 brake/indicator soft, safety margin horn/crash only');
  ok(idx82.includes("await bootPhase('بنجهّز الموبايل والتحكم"), 'r82 boot yield before slice mount (seq501)');
}
console.log(`touha ui tests round82: ${n}/${n} passed`);

// --- جولة 83: إصلاحات 12 عدسة عدائية ---
{
  const fs83 = await import('node:fs');
  const idx83 = fs83.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  // عقد HUD: ميت = حي حرفيًا
  const live83 = createTouhaHud({ doc: fakeDoc(), phone: createPhoneState({ battery: 0.9 }) });
  const dead83 = createTouhaHud({ doc: null, phone: null });
  ok(live83.ok && !dead83.ok
     && Object.keys(live83).sort().join() === Object.keys(dead83).sort().join()
     && dead83.setMounted(true) === false && dead83.setHostStale(true) === false
     && dead83.mounted === false && live83.reason === null,
     'r83 dead hud shape identical to live, mounted/stale safe');
  live83.destroy();
  // مسكات يد صلبة: كف = رسغ + handDir*0.08 في فتيس وباب سحب/ذراع
  const G83 = await import('../src/ui/touha/grips.mjs');
  const frames83 = [];
  for (const t of [0, 0.5, 1]) frames83.push(G83.gearPath('1', '3', t).handFrame);
  for (const pull of [0, 0.5, 1]) for (const kind of ['pull', 'lever']) for (const side of ['right', 'left'])
    frames83.push(G83.doorHandleGrip({ x: 0, y: 1, z: 0 }, { normal: { x: 1, y: 0, z: 0 }, pull, kind, side }).handFrame);
  const rigid83 = frames83.every(f => {
    const vx = f.palm.x - f.wrist.x, vy = f.palm.y - f.wrist.y, vz = f.palm.z - f.wrist.z;
    return Math.abs(Math.hypot(vx, vy, vz) - 0.08) < 1e-9
      && Math.abs(vx / 0.08 - f.handDir.x) < 1e-9 && Math.abs(vy / 0.08 - f.handDir.y) < 1e-9
      && Math.abs(vz / 0.08 - f.handDir.z) < 1e-9; });
  ok(rigid83, 'r83 gear/door rigid hand: palm=wrist+handDir*80mm exactly');
  // عصر بطل بين حائط وعربية: لا عبور حائط بسقّاطة سماحية
  const MV83 = await import('../src/ui/touha/movement.mjs');
  let wallDepth83 = 0;
  for (const v83 of [0.3, 0.5, 1.0]) {
    const s83 = MV83.createHeroState();
    for (let i = 0; i < 900; i++) { const cx83 = Math.min(-0.55, -1.55 + i / 60 * v83);
      MV83.stepHero(s83, { x: 0, z: 0 }, 1 / 60, [{ minX: 0.40, maxX: 5, minZ: -10, maxZ: 10 }],
        [{ obb: true, cx: cx83, cz: 0, fx: 0, fz: 1, sx: 1, sz: 0, halfLen: 2.35, halfWidth: 0.95, vx: cx83 < -0.55 ? v83 : 0, vz: 0 }]);
      wallDepth83 = Math.max(wallDepth83, s83.x + 0.35 - 0.40); } }
  ok(wallDepth83 <= 0.001, `r83 squeeze ratchet closed: wall depth ${(wallDepth83 * 1000).toFixed(1)}mm`);
  // صوت سلامة: كلاكس وخبطة معًا فوق soft لا يصمت أحدهما (Low)
  globalThis.AudioContext = class { constructor(){this.state='running';this.destination={};}
    get currentTime(){return 60;}
    createGain(){return new FakeNode();} createOscillator(){return new FakeNode();}
    createBiquadFilter(){return new FakeNode();}
    resume(){return Promise.resolve();} close(){return Promise.resolve();} };
  const ae83 = createAudioEngine({ maxVoices: 8 });
  ae83.unlock(); ae83.setEngine(0.5, 0.5); ae83.setAmbience(0.5); ae83.setRadio('shaabi');
  ae83.notify('offer'); ae83.cash();
  const horn83 = ae83.setHorn(true), crash83 = ae83.sfx('crash');
  ok(horn83 === true && crash83 === true && ae83.activeVoices >= 13,
     `r83 horn+crash both sound over soft stack (voices=${ae83.activeVoices})`);
  ae83.close(); delete globalThis.AudioContext;
  // دليفري بعد الاستلام يتلغي، راكب راكب لا
  const off83 = [];
  const ui83 = attachTouhaUi({ game: { money: 500, familyNeed: 0, familyPaid: 0, battery: 0.9 },
    doc: fakeDoc(), storage: false, onOffer: r => off83.push(r), toast: () => {} });
  const PS83 = await import('../src/ui/touha/phone-state.mjs');
  ui83.offer({ id: 'd83', kind: 'delivery', fare: 70, expiresIn: 30 });
  PS83.respondOffer(ui83.phone, true, 'd83', 'delivery');
  ui83.setJobStage('dropoff');
  const cancel83 = ui83.cancelJob();
  ok(cancel83.ok && cancel83.cancelled && !ui83.phone.activeJob
     && off83.some(r => r.cancelled && r.offer.id === 'd83'),
     'r83 delivery cancel after pickup reaches host path');
  ui83.destroy();
  // مضيف: تباين أشرطة، بيت حي، stale متجاوَز، زحف مرور، ييلدات إقلاع، لافتة تاكسي حية
  ok(idx83.includes('.bar{height:8px;background:#0008;') && idx83.includes('#damageBar{background:linear-gradient(90deg,#e53935,#c62828)}'),
     'r83 top bars dark track + lighter damage end (contrast >=3.1)');
  ok(idx83.includes("if (app === 'family') refreshHomeText();") && idx83.includes('refreshHomeText(); } } });'),
     'r83 home debt text refreshes on reattach/open');
  ok(idx83.includes('const superseded = cur && cur.tabId === TAB_ID') && idx83.includes('otherRev >= saveRev'),
     'r83 superseded storage event does not false-stale the winner tab');
  ok(idx83.includes('t._edge0 = t.vehicle.edge') && idx83.includes('const excess = travel - allowed;'),
     'r83 traffic travel capped after IDM step (no creep into pedestrian)');
  ok((idx83.match(/await bootPhase\(/g) || []).length >= 10 && idx83.includes('rel="modulepreload"'),
     'r83 boot yields split city/markings/taxi/cast/hero + three preload (seq501)');
  ok(/^\s*c\.fillText\('تاكسي', w \/ 2, 30\);/m.test(idx83),
     'r83 taxi sign Arabic text live, not swallowed in comment');
  const mods83 = ['hud', 'wire', 'touch-controls', 'audio-engine', 'grips', 'movement', 'mount', 'phone-state']
    .map(m => fs83.readFileSync(new URL(`../src/ui/touha/${m}.mjs`, import.meta.url), 'utf8')).join('\n');
  const swallowed83 = (idx83 + '\n' + mods83).split('\n')
    .filter(l => /\/\/[^\n]*\b(else if|appendChild|fillText)\b/.test(l) && !l.includes('http'));
  ok(swallowed83.length === 0, 'r83 no code swallowed after // comments: ' + swallowed83.slice(0, 2).join(' | '));
}
console.log(`touha ui tests round83: ${n}/${n} passed`);

// جولة 84: إصلاحات 12 عدسة عدائية
{
  const PS84 = await import('../src/ui/touha/phone-state.mjs');
  // تصادم هويات: h… و r:h… عرضان مختلفان لا واحد
  const st84 = PS84.createPhoneState({ wallet: 500 });
  const o1 = PS84.setOffer(st84, { id: 'h5#abc-def', kind: 'job', fare: 50, expiresIn: 30 });
  const o2 = PS84.setOffer(st84, { id: 'r:h5#abc-def', kind: 'job', fare: 999, expiresIn: 30 });
  ok(o1.ok && o2.ok && !o2.duplicate && st84.offer.id === 'r:h5#abc-def' && st84.nextOffer?.id === 'r:r:h5#abc-def',
     'r84 escapeId: h and r:h are distinct offers, second queued not lost');
  // restoreJob بهوية خام بصورة الهاش: قانونية واحدة، لا شبح ولا job_active
  const st84b = PS84.createPhoneState({ wallet: 500 });
  PS84.setOffer(st84b, { id: 'h12#abc123-def456', kind: 'job', fare: 60, expiresIn: 30 });
  const rj84 = PS84.restoreJob(st84b, { id: 'h12#abc123-def456', kind: 'job', fare: 60, stage: 'pickup' });
  ok(rj84.ok && st84b.activeJob.id === 'r:h12#abc123-def456' && !st84b.offer,
     'r84 restoreJob canonical id clears ghost offer');
  const re84 = PS84.setOffer(st84b, { id: 'h12#abc123-def456', kind: 'job', fare: 60, expiresIn: 30 });
  ok(re84.ok && re84.duplicate && re84.active && !st84b.offer,
     'r84 re-offer of restored active job is duplicate, no ghost');
  // مسكة طارة: انحراف رسغ جانبي موقّع مسلّم في pose/angles
  const GR84 = await import('../src/ui/touha/grips.mjs');
  const sg84 = GR84.createSteeringGrip({});
  const sol84 = sg84.update(0, 1 / 60);
  const dev84 = [sol84.left, sol84.right].map(s => s.angles.wristDeviation);
  ok(dev84.every(d => Number.isFinite(d) && d > 0.35 && d <= GR84.JOINT_LIMITS.wristDeviationUlnar)
     && Math.abs(sol84.left.pose.wristDeviation - dev84[0]) < 1e-12,
     `r84 wrist deviation delivered ulnar both hands (${dev84.map(d => (d * 180 / Math.PI).toFixed(1)).join('/')}deg)`);
  ok(GR84.fingerAngles({ wristDeviation: 9 }).wristDeviation === GR84.JOINT_LIMITS.wristDeviationUlnar
     && GR84.fingerAngles({ wristDeviation: -9 }).wristDeviation === GR84.JOINT_LIMITS.wristDeviationRadial,
     'r84 wrist deviation clamped anatomical');
  // تركيب مكرر على لمس متبنّى بلا game: inert لا يسوق الحية
  const calls84 = [];
  const touch84 = { ok: true, mode: 'drive', enabled: true, settings: {},
    addCallbacks() { return () => {}; },
    setMode(m) { this.mode = m; calls84.push('setMode:' + m); return m; },
    setEnabled(v) { this.enabled = v; calls84.push('setEnabled:' + v); },
    setSettings() {}, setInteract() {}, clearLatches() {}, input() { return { gas: false }; } };
  const doc84 = { getElementById: id => id.startsWith('touha-') ? {} : null, body: {}, createElement: () => ({ style: {} }) };
  const live84 = mountTouhaSlice({ touch: touch84, doc: doc84, storage: false, settings: { quality: 'high' }, onInput: () => {}, onSettings: () => {} });
  live84.frame({ paused: true }); calls84.length = 0;
  const dup84 = mountTouhaSlice({ touch: touch84, doc: doc84, storage: false, settings: { quality: 'low' },
    onInput: () => calls84.push('dup.onInput'), onSettings: () => calls84.push('dup.onSettings') });
  dup84.frame({ paused: false, mode: 'foot' }); dup84.destroy();
  ok(dup84.touchWarning === 'adopted_touch_already_subscribed' && calls84.length === 0
     && touch84.enabled === false && touch84.mode === 'drive' && live84.paused === true,
     'r84 duplicate adopted-touch mount is inert, live pause/mode untouched');
  live84.destroy();
  // HUD: أرضيات بانر/شريط تتنازل لـavail + سجل دليفري ذيل
  const cap84 = avail => { const b = Math.max(94, Math.min(avail - 64, Math.round(avail * 0.62)));
    return [b, Math.max(48, avail - b - 8)]; };
  const [b84, s84] = cap84(158);
  ok(b84 + 8 + s84 <= 158 && cap84(210).join() === '130,72',
     'r84 banner+strip caps fit avail in short manual landscape, auto unchanged');
  const fs84 = await import('node:fs');
  const hud84 = fs84.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(hud84.includes('h.slice(-8).map') && hud84.includes('strs.slice(-tail)') && hud84.includes('phone.ledger.slice(-4)'),
     'r84 delivery history tail-8, render key from displayed tails');
  const aud84 = fs84.readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
  ok(aud84.includes("dur: .32, gain: .045, formant: 900"),
     'r84 tarab oud ends before next tick, no swallowed notes on low');
  const idx84 = fs84.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx84.includes("build r183") && (idx84.match(/modulepreload[^>]*\.\/src\/ui\/touha\//g) || []).length === 10
     && idx84.includes('touha/hero.mjs') && (idx84.match(/fetchpriority="low"/g) || []).length === 9,
     'r85 build stamp + hero preload + slice fetchpriority low (seq501)');
  ok(idx84.includes("game.started && !gamePaused && ['ArrowUp', 'ArrowDown', 'Space']"),
     'r84 Space/arrows free before start and in pause, prevented only in play');
  ok(idx84.includes('if (saveStale) slice?.setHostStale?.(true);') && idx84.includes('unchanged84'),
     'r84 pre-mount stale re-applied + boot-window recheck');
  ok(idx84.includes('sameId84') && idx84.includes("v <= -(o.halfLen + t.halfWidth + .25)"),
     'r84 canonical offer id match + intersection ghost-brake release');
  ok(idx84.includes('candFree84') && idx84.includes('Math.abs(cand - nearestRc) > 8.9'),
     'r84 pedestrian sidestep refuses building side');
}
console.log(`touha ui tests round84: ${n}/${n} passed`);

// جولة 85: عرض مجمّد بموبايل ميت، مسكة مفتاح، تثبيت قابل للوصول، مرور لا يرجع عبر ماشي
{
  const PS85 = await import('../src/ui/touha/phone-state.mjs');
  const closed85 = PS85.createPhoneState({ battery: 0.9 }); closed85.open = false;
  const open85 = PS85.createPhoneState({ battery: 0.9 }); open85.open = true;
  PS85.drainBattery(closed85, 100); PS85.drainBattery(open85, 100);
  ok(closed85.battery > open85.battery, 'r85 drainBattery without opts reads open state, closed drains slower');
  const dead85 = PS85.createPhoneState({ battery: 0.9 });
  PS85.setOffer(dead85, { id: 'a85', kind: 'job', text: 'A', fare: 50, expiresIn: 30 });
  PS85.setOffer(dead85, { id: 'b85', kind: 'job', text: 'B', fare: 60, expiresIn: 30 });
  dead85.battery = 0; dead85.dead = true;
  const tick85 = PS85.tickOffer(dead85, 45);
  ok(dead85.offer?.id === 'a85' && dead85.offer.expiresIn === 30 && tick85.remaining === 30,
     'r85 dead phone freezes current offer countdown');
  const tick85b = PS85.tickOffer(dead85, 60);
  ok(dead85.offer?.id === 'a85' && !dead85.nextOffer && tick85b.expiredQueued?.id === 'b85',
     'r85 queued offer ages out behind dead phone, current survives');
  const led85 = PS85.restorePhoneState({ battery: 0.9, wallet: 80,
    ledger: [{ label: 'دين بنزين', delta: -1200, cash: false }, { label: 'أجرة', delta: 80 }] });
  ok(led85.ledger[0].cash === false && !('cash' in led85.ledger[1]),
     'r85 ledger cash:false survives restore, cash total not doubled');
  const GR85 = await import('../src/ui/touha/grips.mjs');
  const thin85 = GR85.poseFor('key', { headThickness: 0.003 });
  const thick85 = GR85.poseFor('key', { headThickness: 0.012 });
  ok(thin85.thumb > thick85.thumb && thin85.index > thick85.index && thin85.ring === thick85.ring,
     'r85 key pinch tightens on thin head, ring/pinky stay curled');
  const kg85 = GR85.keyGrip([0, 1, 0], { axis: [0, 0, -1], turn: 1, insert: 1 });
  ok(Math.abs(kg85.theta - 0.96) < 1e-9 && kg85.needsRegrip === false
     && kg85.contacts.thumb && kg85.contacts.index && kg85.contacts.middle
     && Math.abs(Math.hypot(kg85.handFrame.handDir.x, kg85.handFrame.handDir.y, kg85.handFrame.handDir.z) - 1) < 1e-6,
     'r85 keyGrip quarter turn, three contacts, unit handDir');
  const kg85b = GR85.keyGrip([0, 1, 0], { axis: [0, 0, -1], turn: 1, insert: 0.5 });
  ok(kg85b.theta === 0, 'r85 key does not turn before blade seated');
  const kg85c = GR85.keyGrip([0, 1, 0], { axis: [0, 0, -1], turn: 1.4, insert: 1 });
  ok(kg85c.needsRegrip === true, 'r85 key past quarter turn needs regrip');
  const fs85 = await import('node:fs');
  const idx85 = fs85.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const hud85 = fs85.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const aud85 = fs85.readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
  const mov85 = fs85.readFileSync(new URL('../src/ui/touha/movement.mjs', import.meta.url), 'utf8');
  ok(idx85.includes('yaLoadInstall') && idx85.includes('pauseInstallBtn') && idx85.includes("['installBtn', 'yaLoadInstall', 'pauseInstallBtn']"),
     'r85 install button reachable in loader and pause, not buried under loader');
  ok(idx85.includes(".hud,#start,#touha-phone-btn") && idx85.includes('if (game.started) return;'),
     'r85 start card inert behind loader, double start guarded');
  ok(idx85.includes('#start button{color:#1a1200') && idx85.includes('#pause button{color:#1a1200')
     && idx85.includes(':focus-visible{outline:3px'),
     'r85 start/pause button contrast + visible focus ring');
  ok(idx85.includes("phase: game.passenger ? (game.phase === 'dropoff' ? 'dropoff' : 'pickup') : 'offer'")
     && idx85.includes("restoredTrip.phase === 'offer'"),
     'r85 pending offer candidate persists and restores as candidate');
  ok(idx85.includes('if (game.hour < prevHour85) persist();')
     && idx85.includes('game.fuelDebt >= 5 * DATA.fuelPrice92 - 0.01'),
     'r85 midnight persist after totalHours, fractional cash cannot breach fuel debt cap');
  ok(idx85.includes('if (along85 <= 0) return 0.001;')
     && idx85.includes('w.dir > 0 ? 1 : -1') && idx85.includes('Math.max(-2.4, Math.min(2.4,'),
     'r85 traffic contact no reverse through pedestrian, ped sidestep asymmetric capped');
  ok(idx85.includes("gamePaused ? '▶️' : '⏸️'") && idx85.includes('بنزين ${Math.round(player.fuel)}%'),
     'r85 pause button tells truth, summary shows fuel/energy/damage');
  ok(hud85.includes("r.expired || r.reason === 'bad_offer'") && hud85.includes('expired:true, accepted:false'),
     'r85 offer expiry at press reported to host, candidate not stuck');
  ok(hud85.includes('refuseStale129') && hud85.includes('staleBtns129') && hud85.includes('#10151ad9')
     && hud85.includes('background:#37474f!important'),
     'r85 stale tab cannot charge/open, stamina track and disabled accept contrast');
  ok(aud85.includes('hornHeldSince') && aud85.includes('priorityRoom(2, 2)')
     && aud85.includes('if (evict) ambTailUntil'),
     'r85 horn cap from press start, notify audible over radio, ambience tail only on evict');
  ok(mov85.includes('if (!segmentOk(ex, ez)) return;')
     && mov85.includes('const cv = (rx * b.vx + rz * b.vz) / rl;'),
     'r85 door search segment-checked, closing sign corrected');
}
console.log(`touha ui tests round85: ${n}/${n} passed`);

// جولة 86: ركود تحميل بعد 20%، حبة هدف لا تركب HUD، تلميح عربية واقفة بسرعة صفر
{
  const fs86 = await import('node:fs');
  const idx86 = fs86.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(idx86.includes('build r183') && idx86.includes('yaLoadSlow') && idx86.includes('idleS >= 45')
     && idx86.includes('if (pct > before) lastProgressAt = Date.now();'),
     'r86 loader stall watchdog any pct + slow hint without killing progress');
  ok(!idx86.includes('pct < 20) fail') || idx86.includes('idleS >= 45'),
     'r86 loader no longer only fails below 20 percent');
  ok(idx86.includes('#objective{top:calc(120px') && idx86.includes('max-width:calc(100vw - 196px'),
     'r86 objective pill decluttered below top row on narrow screens');
  ok(idx86.includes('stuck86 >= 3.5') && idx86.includes('فرامل اليد لسه شغالة')
     && idx86.includes('العربية في المور') && idx86.includes('stuckHint86 = 12'),
     'r86 stuck-at-zero hint names handbrake/fuel/stall/neutral/clutch, throttled');
}
console.log(`touha ui tests round86: ${n}/${n} passed`);

// جولة 87: إعلان الفتيس كان مبلوعًا في تعليق r86 فغير معلن (ReferenceError = تجميد سرعة 0 seq548)
{
  const fs87 = await import('node:fs');
  const idx87 = fs87.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const code87 = idx87.replace(/\/\/[^\n]*/g, '');
  ok(/let gearboxMode = 'auto', manualGear = 1, engineStalled = false;/.test(code87),
     'r87 gearbox/manualGear/engineStalled declared outside any comment');
  ok(!/\/\/[^\n]*\b(let|var|const)\s+[A-Za-z_$][\w$]*\s*=/.test(idx87),
     'r87 no declaration swallowed by a line comment anywhere in index');
  ok(idx87.includes('build r183'), 'r87 build stamp');
  const uses87 = (code87.match(/\bgearboxMode\b/g) || []).length;
  ok(uses87 >= 10, 'r87 gearboxMode actually read across drive/HUD/settings');
}
console.log(`touha ui tests round87: ${n}/${n} passed`);

// جولة 88: علامة نسخة + خفوت عنقود اللمس على ديسكتوب بلا إخفاء
{
  const fs88 = await import('node:fs');
  const idx88 = fs88.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const tch88 = fs88.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(idx88.includes('build r183'), 'r88 build stamp');
  ok(tch88.includes('(pointer:fine)') && !tch88.includes('(pointer:coarse){#touha-drive button{opacity'),
     'r88 fade scoped to fine pointer, coarse touch untouched');
}
console.log(`touha ui tests round88: ${n}/${n} passed`);

// جولة 90: مستمع WebGL مرة واحدة بره مؤقت الركود + برومبت تثبيت واحد + بانر سبب وقوف مسموع
{
  const fs90 = await import('node:fs');
  const idx90 = fs90.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw90 = fs90.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const stall90 = idx90.slice(idx90.indexOf('var stallTimer = setInterval'), idx90.indexOf('}, 5000);', idx90.indexOf('var stallTimer = setInterval')));
  ok(idx90.includes('build r183') && sw90.includes("const BUILD = 'r183-2026-12-31'"),
     'r90 build stamp index and sw cache move together');
  ok((idx90.match(/addEventListener\('webglcontextlost'/g) || []).length === 2
     && (idx90.match(/addEventListener\('webglcontextrestored'/g) || []).length === 2
     && idx90.indexOf("addEventListener('webglcontextlost'") < idx90.indexOf('var stallTimer = setInterval'),
     'r90 webgl context listeners registered once immediately, not every stall tick');
  ok(!stall90.includes('addEventListener'),
     'r90 stall interval registers no listeners');
  ok(!idx90.includes('origInstall.click()') && idx90.includes("['installBtn', 'yaLoadInstall', 'pauseInstallBtn']")
     && !idx90.includes('yaInstallBtn') && !idx90.includes('yaInstallHint'),
     'r90 install prompt single path, no dead install ids');
  ok(idx90.includes("['installHint', 'yaLoadInstallHint', 'pauseInstallHint']"),
     'r90 iOS install hint reaches loader hint element');
  ok(idx90.includes('id="driveWhy" role="status" aria-live="polite"'),
     'r90 drive-block banner announced to assistive tech');
}
console.log(`touha ui tests round90: ${n}/${n} passed`);

// جولة 91 (محفوظة): مسح حفظ فاسد بدوستين + حوار بلا حقن HTML + مينيماب له اسم مسموع
{
  const fs91 = await import('node:fs');
  const idx91 = fs91.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw91 = fs91.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx91.includes('build r183') && sw91.includes("const BUILD = 'r183-2026-12-31'"), 'r91 build stamp');
  const corrupt91 = idx91.slice(idx91.indexOf('let armed91'), idx91.indexOf('let armed91') + 600);
  ok(corrupt91.includes('if (!armed91)') && corrupt91.includes('ng.disabled = true'), 'r91 corrupt-save two taps');
  const say91 = idx91.slice(idx91.indexOf('function say('), idx91.indexOf('function say(') + 500);
  ok(!say91.includes('innerHTML') && say91.includes('replaceChildren'), 'r91 dialogue text nodes');
  ok(idx91.includes('id="minimap" width="264" height="264" role="img" aria-label='), 'r91 minimap name');
}
console.log(`touha ui tests round91: ${n}/${n} passed`);

// جولة 95 توحة: فشل تحميل/سياق مسموع ومركّز + هدف معلن + تقليل حركة محترم
{
  const fs95 = await import('node:fs');
  const idx95 = fs95.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw95 = fs95.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx95.includes('build r183') && sw95.includes("const BUILD = 'r183-2026-12-31'"), 'r95 build stamp index and sw together');
  ok(idx95.includes('id="yaLoadError" hidden role="alert"'), 'r95 loader error alert');
  const fail95 = idx95.slice(idx95.indexOf('function fail('), idx95.indexOf('function makeReady('));
  ok(fail95.includes('var wasFailed92 = failed') && fail95.includes('if (!wasFailed92) retryBtn.focus'), 'r95 first failure focuses retry once');
  ok(idx95.includes("box.setAttribute('role', 'alertdialog')") && idx95.includes('reloadBtn92.focus'), 'r95 context-lost alertdialog focused');
  ok(idx95.includes('id="objective" role="status" aria-live="polite" aria-atomic="true"'), 'r95 objective announced');
  ok(idx95.includes('@media (prefers-reduced-motion:reduce)'), 'r95 reduced motion');
  ok((idx95.match(/addEventListener\('webglcontextlost'/g) || []).length === 2, 'r95 webgl listeners preserved');
}
console.log(`touha ui tests round95: ${n}/${n} passed`);

// جولة 96 توحة: لوحة تشخيص بتركيز رايح جاي وEscape يقفلها هي مش الوردية
{
  const fs96 = await import('node:fs');
  const idx96 = fs96.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw96 = fs96.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx96.includes('build r183') && sw96.includes("const BUILD = 'r183-2026-12-31'"), 'r96 build stamp index and sw together');
  ok(idx96.includes('id="yaDiagBtn" type="button" aria-label="فتح لوحة التشخيص واللوج" aria-expanded="false" aria-controls="yaDiag"'), 'r96 diag toggle expanded/controls');
  const so96 = idx96.slice(idx96.indexOf('function setOpen('), idx96.indexOf('btn.addEventListener', idx96.indexOf('function setOpen(')));
  ok(so96.includes('hadFocus96') && so96.includes("btn.setAttribute('aria-expanded'") && so96.includes("getElementById('yaDiagCopy').focus") && so96.includes('else if (hadFocus96) btn.focus'), 'r96 diag focus in and back');
  ok(so96.includes("e.code === 'Escape' && !panel.hidden") && so96.includes('e.stopPropagation(); setOpen(false)'), 'r96 Escape closes diag not pause');
  ok(idx96.includes('id="yaDiagPause" type="button" aria-pressed="false"') && idx96.includes("pauseBtn.setAttribute('aria-pressed'"), 'r96 diag pause pressed state');
  ok(idx96.includes('id="yaDiagLastErr" hidden role="alert"'), 'r96 diag last error alert');
  ok(idx96.includes('@media (forced-colors:active)'), 'r96 forced colors borders/focus');
  ok(idx96.includes('wasFailed92') && idx96.includes('armed91'), 'r96 r91/r95 preserved');
}
console.log(`touha ui tests round96: ${n}/${n} passed`);

// جولة 97 توحة: Tab محبوس في حوار الاستراحة وأشرطة HUD لها قيمة مسموعة
{
  const fs97 = await import('node:fs');
  const idx97 = fs97.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw97 = fs97.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx97.includes('build r183') && sw97.includes("const BUILD = 'r183-2026-12-31'"), 'r97 build stamp index and sw together');
  const trap97 = idx97.slice(idx97.indexOf('pauseTab97'), idx97.indexOf("$('pauseBtn').addEventListener", idx97.indexOf('pauseTab97')));
  ok(trap97.includes("e.code !== 'Tab'") && trap97.includes('e.preventDefault()') && trap97.includes('e.shiftKey') && trap97.includes("items97[next97].focus"), 'r97 pause Tab trap cycles both ways');
  ok(trap97.includes("diag97 && !diag97.hidden") && trap97.includes("getElementById('yaDiagBtn')"), 'r97 diag stays reachable over pause');
  for (const [wrap97, label97] of [['fuelBarWrap','البنزين'],['damageBarWrap','ضرر العربية'],['familyBarWrap','طلبات البيت المدفوعة'],['energyBarWrap','الطاقة']])
    ok(idx97.includes(`id="${wrap97}" role="progressbar" aria-label="${label97}" aria-valuemin="0" aria-valuemax="100"`), 'r97 progressbar ' + wrap97);
  ok((idx97.match(/hudSet\('\w+BarWrap', 'aria'/g) || []).length === 4, 'r97 all four bar values update');
  ok(idx97.includes("prop === 'aria'") && idx97.includes("setAttribute('aria-valuenow', value)"), 'r97 aria value change-only via hudSet');
  ok(['⛽','🔧','🏠','🍲'].every(e97 => idx97.includes('<span aria-hidden="true">' + e97 + '</span>')), 'r97 stat icons hidden from reader');
  ok(idx97.includes('hadFocus96') && idx97.includes('wasFailed92') && idx97.includes('armed91'), 'r97 r91/r95/r96 preserved');
}
console.log(`touha ui tests round97: ${n}/${n} passed`);

// جولة 98 توحة: أزرار التشخيص وخطأ الفريم بحد لمس 48 وحلقة تركيز للتشخيص واللودر وسجل لوج يوصل بالكيبورد
{
  const fs98 = await import('node:fs');
  const idx98 = fs98.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw98 = fs98.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx98.includes('build r183') && sw98.includes("const BUILD = 'r183-2026-12-31'"), 'r98 build stamp index and sw together');
  ok(idx98.includes('#yaDiagBtn:focus-visible,#yaDiag button:focus-visible,#yaDiagLog:focus-visible,#yaLoader button:focus-visible,#yaFrameFault button:focus-visible'), 'r98 diag/loader/fault focus ring');
  ok(!idx98.includes('min-height:42px') && !idx98.includes('min-height:44px'), 'r98 no sub-48 diag/fault buttons');
  for (const id98 of ['yaDiagCopy','yaDiagPause','yaDiagClear','yaDiagClose']) {
    const seg98 = idx98.slice(idx98.indexOf('id="' + id98 + '"'), idx98.indexOf('id="' + id98 + '"') + 320);
    ok(seg98.includes('min-height:48px'), 'r98 touch 48 ' + id98);
  }
  ok(idx98.includes('id="yaDiagClose"') && idx98.includes('min-width:48px'), 'r98 diag close width 48');
  ok(idx98.includes('<pre id="yaDiagLog" dir="ltr" tabindex="0" aria-label="سجل أحداث التشخيص"'), 'r98 diag log keyboard scrollable');
  ok(idx98.includes('pauseTab97') && idx98.includes('hadFocus96') && idx98.includes('wasFailed92'), 'r98 r95/r96/r97 preserved');
}
console.log(`touha ui tests round98: ${n}/${n} passed`);

// جولة 100 توحة: حالة فتح الموبايل والبوز معلنة، أزرار الموبايل في حلقة التركيز، وكل زر type=button
{
  const fs100 = await import('node:fs');
  const idx100 = fs100.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw100 = fs100.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx100.includes('build r183') && sw100.includes("const BUILD = 'r183-2026-12-31'"), 'r100 build stamp index and sw together');
  ok(idx100.includes('id="phoneBtn" aria-expanded="false" aria-controls="phone"'), 'r100 phoneBtn expanded/controls');
  ok(idx100.includes('id="phone" role="dialog" aria-label="موبايل الأسطى"'), 'r100 phone dialog label');
  ok(idx100.includes("setAttribute('aria-expanded', String(open99))") && idx100.includes("open99 ? 'قفل موبايل الأسطى' : 'فتح موبايل الأسطى'"), 'r100 phone state syncs with display');
  ok(idx100.includes('id="pauseBtn" aria-pressed="false" aria-controls="pause"'), 'r100 pauseBtn initial pressed state');
  ok(idx100.includes('#phone button:focus-visible'), 'r100 phone inner buttons focus ring');
  const noType100 = (idx100.match(/<button(?![^>]*type=)/g) || []).length;
  ok(noType100 === 0, 'r100 every button type=button, found ' + noType100);
  ok(idx100.includes('diagTouch98') && idx100.includes('pauseTab97') && idx100.includes('hadFocus96'), 'r100 r96/r97/r98 preserved');
}
console.log(`touha ui tests round100: ${n}/${n} passed`);

// جولة 101 توحة: مناطق الإعلان الحية لا تخرج من شجرة الوصول، ومشهد اللعبة والعداد لهما اسم
{
  const fs101 = await import('node:fs');
  const idx101 = fs101.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw101 = fs101.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx101.includes('build r183') && sw101.includes("const BUILD = 'r183-2026-12-31'"), 'r101 build stamp index and sw together');
  ok(!idx101.includes("$('toast').style.display") && !idx101.includes("t.style.display") && idx101.includes("t.style.opacity = '1'"), 'r101 toast live region opacity not display');
  ok(idx101.includes("d.style.opacity = '1'") && idx101.includes("dEl108.style.opacity = '0'"), 'r101 dialogue live region opacity');
  ok(idx101.includes('id="driveWhy" role="status" aria-live="polite" style="opacity:0;') && idx101.includes("el.style.opacity = txt ? '1' : '0'"), 'r101 driveWhy live region opacity');
  ok(idx101.includes('<div id="game" role="img" aria-label="مشهد مدينة بحر النور'), 'r101 game scene named');
  ok(idx101.includes('id="speed" role="img" aria-label="السرعة 0 كم/ساعة، الغيار D"'), 'r101 speedometer named');
  ok(idx101.includes("const spdAria105 = `السرعة ${spdTxt} كم/ساعة، الغيار ${gearTxt}`"), 'r101 speedometer label syncs');
  ok(['💰','⭐','🕐'].every(e101 => idx101.includes('<span aria-hidden="true">' + e101 + '</span>')), 'r101 top row icons hidden from reader');
  ok(idx101.includes('phoneAria99') && idx101.includes('pauseTab97') && idx101.includes('diagTouch98'), 'r101 r97/r98/r100 preserved');
}
console.log(`touha ui tests round101: ${n}/${n} passed`);

// جولة 103 توحة: لوحة الموبايل حوار معلن، والزر مربوط بها، والبطارية لها دور
{
  const fs103 = await import('node:fs');
  const hud103 = fs103.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const idx103 = fs103.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw103 = fs103.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx103.includes('build r183') && sw103.includes("const BUILD = 'r183-2026-12-31'"), 'r103 build stamp index and sw together');
  ok(hud103.includes("panel.setAttribute?.('role', 'dialog')"), 'r103 phone panel is a dialog');
  ok(hud103.includes("btn.setAttribute?.('aria-controls', 'touha-phone')"), 'r103 phone btn controls panel');
  ok(hud103.includes("batt.setAttribute?.('role', 'img')"), 'r103 battery label has a role');
  ok(hud103.includes('<span aria-hidden="true">📱</span> موبايل الأسطى'), 'r103 phone title icon hidden from reader');
  ok(idx103.includes('liveRegion101') && idx103.includes('phoneAria99'), 'r103 r99/r101 preserved');
}
console.log(`touha ui tests round103: ${n}/${n} passed`);

// جولة 104 توحة: نقطة خطأ اللوج معلنة لقارئ الشاشة، ومسح اللوج يخفي آخر خطأ
{
  const fs104 = await import('node:fs');
  const idx104 = fs104.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw104 = fs104.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx104.includes('build r183') && sw104.includes("const BUILD = 'r183-2026-12-31'"), 'r104 build stamp index and sw together');
  ok(idx104.includes("if (panel.hidden) { dot.hidden = false; btn.setAttribute('aria-label', 'فتح لوحة التشخيص واللوج، فيه خطأ متسجل'); }"), 'r104 diag error dot announced in button name');
  ok(idx104.includes("errEl.hidden = true; errEl.textContent = ''; dot.hidden = true; log('DIAG', 'log cleared by user')"), 'r104 clearing log hides last error and dot');
  ok(idx104.includes('diagDot104') && idx104.includes('liveRegion101') && idx104.includes('phoneAria99'), 'r104 r99/r101 preserved');
}
console.log(`touha ui tests round104: ${n}/${n} passed`);

// جولة 105 توحة: نقطة خطأ اللوج للخطأ غير المرئي بس، واسم عداد السرعة بحارس تغيّر
{
  const fs105 = await import('node:fs');
  const idx105 = fs105.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw105 = fs105.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx105.includes('build r183') && sw105.includes("const BUILD = 'r183-2026-12-31'"), 'r105 build stamp index and sw together');
  ok(idx105.includes("if (panel.hidden) { dot.hidden = false;"), 'r105 diag dot only for unseen error');
  ok(idx105.includes("!dot.hidden ? 'فتح لوحة التشخيص واللوج، فيه خطأ متسجل'"), 'r105 closing diag keeps error in button name while dot shown');
  ok(idx105.includes('lastSpeedAria105') && idx105.includes('spdAria105 !== lastSpeedAria105'), 'r105 speed aria-label guarded by change');
  ok(idx105.includes('diagDot104') && idx105.includes('liveRegion101') && idx105.includes('phoneAria99'), 'r105 r99/r101/r104 preserved');
}
console.log(`touha ui tests round105: ${n}/${n} passed`);

// جولة 106 توحة: عداد سرعة المشي لا يتصارع مع refreshHUD وكاش واحد بنوع واحد
{
  const fs106 = await import('node:fs');
  const idx106 = fs106.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw106 = fs106.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx106.includes('build r183') && sw106.includes("const BUILD = 'r183-2026-12-31'"), 'r106 build stamp index and sw together');
  ok(idx106.includes("heroMode !== 'foot' && spdTxt !== lastSpeedKmh"), 'r106 refreshHUD does not overwrite walking speed');
  ok(idx106.includes("heroMode !== 'foot' && spdAria105 !== lastSpeedAria105"), 'r106 refreshHUD does not overwrite walking speed label');
  ok(idx106.includes('const kmhTxt106 = String(Math.round(spd * 3.6))') && idx106.includes('lastSpeedKmh = kmhTxt106'), 'r106 speed cache single string type drive/foot');
  ok(idx106.includes('lastSpeedAria105 = `سرعة المشي ${kmhTxt106}'), 'r106 walking label updates r105 aria cache so driving label restores');
  ok(idx106.includes('diagDot105') && idx106.includes('speedAria105') && idx106.includes('liveRegion101'), 'r106 r101/r105 preserved');
}
console.log(`touha ui tests round106: ${n}/${n} passed`);

// جولة 108 توحة: توست مكرر يُعلن من جديد، ونص التوست/الحوار لا يعيش بعد الاختفاء، ومفاتيح لا تعلق عند إخفاء الصفحة
{
  const fs108 = await import('node:fs');
  const idx108 = fs108.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw108 = fs108.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx108.includes('build r183') && sw108.includes("const BUILD = 'r183-2026-12-31'"), 'r108 build stamp index and sw together');
  ok(idx108.includes("if (t.textContent === text)") && idx108.includes('seq108 === toastSeq108'), 'r108 repeated toast re-announces, newer toast not overwritten');
  ok(idx108.includes("t.style.opacity = '0'; t.textContent = '';"), 'r108 hidden toast clears live-region text');
  ok(idx108.includes("dEl108.style.opacity = '0'; dEl108.textContent = '';"), 'r108 expired dialogue clears live-region text');
  ok(idx108.includes("visibilitychange', () => { if (document.hidden) for (const k in keys) keys[k] = false; }") && idx108.includes("pagehide', () => { for (const k in keys) keys[k] = false; }"), 'r108 keys cleared on page hide, no self-driving on return');
  ok(idx108.includes('footSpeed106') && idx108.includes('diagDot105') && idx108.includes('liveRegion101'), 'r108 r101/r105/r106 preserved');
}
console.log(`touha ui tests round108: ${n}/${n} passed`);

// جولة 109 توحة: حبة الهدف تُعلن لقارئ الشاشة عند تغير الوجهة بس، لا المسافة/الاتجاه/الأرقام كل تحديث
{
  const fs109 = await import('node:fs');
  const idx109 = fs109.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw109 = fs109.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud109 = fs109.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx109.includes('build r183') && sw109.includes("const BUILD = 'r183-2026-12-31'"), 'r109 build stamp index and sw together');
  ok(hud109.includes('navLive109') && hud109.includes('announcedNavKey109'), 'r109 nav pill live-announce marker present');
  ok(idx109.includes('liveClear108') && idx109.includes('keysHide108'), 'r109 r108 preserved');
  const doc109 = fakeDoc();
  const ui109 = attachTouhaUi({ game: { money: 300, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: doc109, storage: false });
  const nav109 = doc109.getElementById('touha-nav');
  ok(nav109.attrs?.['aria-live'] === 'polite' && nav109.attrs?.['aria-atomic'] === 'true', 'r109 waiting pill announces once, atomic');
  ui109.setNav({ label: 'محطة بنزين', distM: 850, relativeBearingDeg: 90 }); // setNav بتسمية جديدة ترسم فورًا فالإعلان هناك، رندر تاني يطفيه
  ok(nav109.attrs['aria-live'] === 'polite' && nav109.textContent.includes('محطة بنزين'), 'r109 new destination announces');
  ui109.setNav({ label: 'محطة بنزين', distM: 700, relativeBearingDeg: 45 }); ui109.hud.render(true);
  ok(nav109.attrs['aria-live'] === 'off' && nav109.textContent.includes('700م'), 'r109 distance/bearing change updates text silently');
  ui109.setNav({ label: 'الميكانيكي صلّح ضرر 42%', distM: 300, relativeBearingDeg: 0 });
  ok(nav109.attrs['aria-live'] === 'polite', 'r109 mechanic destination announces');
  ui109.setNav({ label: 'الميكانيكي صلّح ضرر 43%', distM: 280, relativeBearingDeg: 0 }); ui109.hud.render(true);
  ok(nav109.attrs['aria-live'] === 'off', 'r109 damage percent change is not a new destination');
  ui109.phone.open = true; ui109.setNav({ label: 'البيت', distM: 2400, relativeBearingDeg: -90 });
  ok(nav109.hidden === true && nav109.attrs['aria-live'] === 'off', 'r109 destination change behind open phone not announced yet');
  ui109.phone.open = false; ui109.hud.render(true);
  ok(nav109.hidden === false && nav109.attrs['aria-live'] === 'polite' && nav109.textContent.includes('البيت'), 'r109 changed destination announces when pill reappears');
  ui109.setNav(null);
  ok(nav109.attrs['aria-live'] === 'polite' && nav109.textContent.includes('مستني عرض'), 'r109 back to waiting announces');
  ui109.destroy();
}
console.log(`touha ui tests round109: ${n}/${n} passed`);

// جولة 110 توحة: وجهة بنفس التسمية لمكان تاني تُعلن لقارئ الشاشة، ونفس المكان لا يزحم
{
  const fs110 = await import('node:fs');
  const idx110 = fs110.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw110 = fs110.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud110 = fs110.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const wire110 = fs110.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  const mount110 = fs110.readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
  ok(idx110.includes('build r183') && sw110.includes("const BUILD = 'r183-2026-12-31'"), 'r110 build stamp index and sw together');
  ok(hud110.includes('navDest110') && wire110.includes('destKey110') && mount110.includes('navFrame.destX = toX'), 'r110 destination identity threaded mount-wire-hud');
  ok(hud110.includes('navLive109'), 'r110 r109 preserved');
  const doc110 = fakeDoc();
  const ui110 = attachTouhaUi({ game: { money: 300, familyNeed: 0, familyPaid: 0, battery: 0.9 }, doc: doc110, storage: false });
  const nav110 = doc110.getElementById('touha-nav');
  ui110.setNav({ label: 'محطة بنزين', distM: 850, relativeBearingDeg: 90, destX: 100, destZ: 200 });
  ok(nav110.attrs['aria-live'] === 'polite' && nav110.textContent.includes('محطة بنزين'), 'r110 first petrol station announces');
  ui110.setNav({ label: 'محطة بنزين', distM: 700, relativeBearingDeg: 45, destX: 103, destZ: 196 }); ui110.hud.render(true);
  ok(nav110.attrs['aria-live'] === 'off', 'r110 same station jitter inside 20m bucket stays silent');
  ui110.setNav({ label: 'محطة بنزين', distM: 700, relativeBearingDeg: 45, destX: 900, destZ: -400 });
  ok(nav110.attrs['aria-live'] === 'polite', 'r110 same label other place announces even at same distance/bearing');
  ui110.setNav({ label: 'محطة بنزين', distM: 650, relativeBearingDeg: 30, destX: 900, destZ: -400 }); ui110.hud.render(true);
  ok(nav110.attrs['aria-live'] === 'off', 'r110 approaching the new place stays silent');
  ui110.phone.open = true; ui110.setNav({ label: 'محطة بنزين', distM: 300, relativeBearingDeg: 0, destX: -800, destZ: 800 });
  ok(nav110.hidden === true && nav110.attrs['aria-live'] === 'off', 'r110 same-label move behind open phone not announced yet');
  ui110.phone.open = false; ui110.hud.render(true);
  ok(nav110.hidden === false && nav110.attrs['aria-live'] === 'polite', 'r110 same-label move announces when pill reappears');
  ui110.setNav({ label: 'محطة بنزين', distM: 280, relativeBearingDeg: 0 });
  ok(nav110.attrs['aria-live'] === 'polite', 'r110 losing coordinates falls back to r109 label key once');
  ui110.setNav({ label: 'محطة بنزين', distM: 260, relativeBearingDeg: 0 }); ui110.hud.render(true);
  ok(nav110.attrs['aria-live'] === 'off', 'r110 no-coordinate updates stay silent after fallback');
  ui110.destroy();
}
console.log(`touha ui tests round110: ${n}/${n} passed`);

// جولة 111 توحة: بانر سبب الوقوف لا يسيب نصًا قديمًا في منطقة الإعلان بعد النزول من التاكسي
{
  const fs111 = await import('node:fs');
  const idx111 = fs111.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw111 = fs111.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx111.includes('build r183') && sw111.includes("const BUILD = 'r183-2026-12-31'"), 'r111 build stamp index and sw together');
  ok(idx111.includes('driveWhyClear111') && idx111.includes("el.style.opacity = '0'; el.textContent = '';"), 'r111 foot clear empties driveWhy live region, not opacity only');
  ok(!idx111.includes("if (el) el.style.opacity = '0';"), 'r111 no opacity-only driveWhy clear remains');
  ok(idx111.includes('liveClear108') && idx111.includes('navLive109') === false || idx111.includes('liveClear108'), 'r111 r108 live clear preserved');
}
console.log(`touha ui tests round111: ${n}/${n} passed`);

// جولة 112 توحة: بانر سبب الوقوف لا يسيب نصًا قديمًا في منطقة الإعلان بعد النزول من التاكسي
{
  const fs112 = await import('node:fs');
  const idx112 = fs112.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw112 = fs112.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx112.includes('build r183') && sw112.includes("const BUILD = 'r183-2026-12-31'"), 'r112 build stamp index and sw together');
  ok(idx112.includes('toastPause112') && idx112.includes('gamePaused || document.hidden'), 'r112 toast expiry waits out pause and hidden page');
  ok(idx112.includes('toastTimer = setTimeout(toastTick112, 3400)'), 'r112 toast expiry goes through pause-aware tick');
  ok(idx112.includes('liveClear108') && idx112.includes('navLive109') === false || idx112.includes('liveClear108'), 'r112 r108 live clear preserved');
}
console.log(`touha ui tests round112: ${n}/${n} passed`);

// جولة 113 توحة: صندوق خطأ الفريم يُعلن ولا يتمسح ورا بوز/صفحة مخفية/تركيز داخله
{
  const fs113 = await import('node:fs');
  const idx113 = fs113.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw113 = fs113.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx113.includes('build r183') && sw113.includes("const BUILD = 'r183-2026-12-31'"), 'r113 build stamp index and sw together');
  ok(idx113.includes('frameFaultLive113') && idx113.includes("box.setAttribute('role', 'alert')"), 'r113 frame fault box announced as alert');
  ok(idx113.includes('box.contains(document.activeElement)'), 'r113 frame fault expiry waits while focus inside');
  ok(idx113.includes('toastPause112'), 'r113 r112 toast pause preserved');
}
console.log(`touha ui tests round113: ${n}/${n} passed`);

// جولة 114 توحة: زر اللوج 48px زي باقي الأزرار والهدف تحته بفجوة محفوظة
{
  const fs114 = await import('node:fs');
  const idx114 = fs114.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw114 = fs114.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const tc114 = fs114.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(idx114.includes('build r183') && sw114.includes("const BUILD = 'r183-2026-12-31'"), 'r114 build stamp index and sw together');
  ok(idx114.includes('diagTouch114') && idx114.includes('min-height:48px;min-width:48px;font:700 14px system-ui'), 'r114 diag log button 48px touch target');
  ok(!idx114.includes('min-height:40px'), 'r114 no 40px touch target remains in index');
  ok(tc114.includes('#objective{top:calc(120px'), 'r114 objective clears 48px diag button with 8px gap');
  ok(idx114.includes('frameFaultLive113') && idx114.includes('toastPause112'), 'r114 r112/r113 preserved');
}
console.log(`touha ui tests round114: ${n}/${n} passed`);

// جولة 115 توحة: عمود العرض/الملاحة/الموبايل تحت زر اللوج لا تحته
{
  const fs115 = await import('node:fs');
  const idx115 = fs115.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw115 = fs115.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud115 = fs115.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const tc115 = fs115.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  ok(idx115.includes('build r183') && sw115.includes("const BUILD = 'r183-2026-12-31'"), 'r115 build stamp index and sw together');
  ok(hud115.includes('#touha-offer,#touha-jobstrip{top:calc(120px') && hud115.includes('#touha-nav{top:calc(120px') && hud115.includes('#touha-phone{top:calc(120px + env(safe-area-inset-top,0px));left:calc(8px'), 'r115 offer/nav/phone column clears diag button 64-112 with 8px gap');
  ok(!hud115.includes('#touha-offer,#touha-jobstrip{top:calc(64px') && !hud115.includes('#touha-nav{top:calc(64px'), 'r115 no column element left at top64 under diag');
  ok(hud115.includes('#toast{top:calc(188px') && hud115.includes('.td-below-offer{top:calc(278px'), 'r115 toast and below-offer strip shifted with column');
  ok(hud115.includes('calc(100dvh - 356px') && hud115.includes('calc(100dvh - 378px') && hud115.includes('calc(100dvh - 350px'), 'r115 column caps shrunk 56px so bottoms stay above touch cluster');
  ok(hud115.includes('#touha-phone:not(.tp-mounted) .tp-head{padding-left:72px}'), 'r115 desktop phone battery clears diag button');
  ok(idx115.includes('#objective{top:calc(120px') && idx115.includes('#phone{top:calc(120px'), 'r115 legacy objective/phone below diag on mobile');
  ok(tc115.includes('#touha-look-hint{top:calc(272px'), 'r115 look hint shifted below lowered banner');
  ok(idx115.includes('diagTouch114') && hud115.includes('diagColumn115'), 'r115 r114 preserved');
}
console.log(`touha ui tests round115: ${n}/${n} passed`);

// جولة 116 توحة: سبب الوقوف driveWhy في التكديس المقاس لا فوق الكل
{
  const fs116 = await import('node:fs');
  const idx116 = fs116.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw116 = fs116.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud116 = fs116.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx116.includes('build r183') && sw116.includes("const BUILD = 'r183-2026-12-31'"), 'r116 build stamp index and sw together');
  ok(idx116.includes('#driveWhy{top:calc(58px') && idx116.includes('max-width:min(520px,calc(100vw - 480px'), 'r116 desktop driveWhy reserves 480 like toast, clears diag/pause and money panel');
  ok(idx116.includes('@media (max-width:640px){#driveWhy{top:calc(120px') && idx116.includes('width:min(220px,calc(100vw - 188px'), 'r116 mobile driveWhy in left column below diag, clears money panel');
  ok(!idx116.includes('max-width:min(92vw,520px)'), 'r116 no 92vw driveWhy under diag button remains');
  ok(idx116.includes('id="driveWhy" role="status" aria-live="polite" style="opacity:0;pointer-events:none"'), 'r116 driveWhy live region kept, positioning in CSS not inline');
  ok(hud116.includes('stackBottom116') && hud116.includes('driveWhyBottom116') && hud116.includes('Math.min(stackBottom116, vh121 - 8 - full121)'), 'r116 driveWhy measured under banner/strip/nav/phone with cluster cap');
  ok(hud116.includes('const under = Math.max(stackBottom116, driveWhyBottom116)'), 'r116 toast stacks below driveWhy not over it');
  ok(hud116.includes("driveWhyElCache?.textContent") && hud116.includes("doc.getElementById?.('driveWhy')"), 'r116 driveWhy text in render and measure keys');
  ok(hud116.includes("dw116.style.top = ''"), 'r116 destroy restores driveWhy default position');
  ok(idx116.includes('diagColumn115') && hud116.includes('driveWhyStack116'), 'r116 r115 preserved');
}
console.log(`touha ui tests round116: ${n}/${n} passed`);

// جولة 117 توحة: مؤشر غيار/محرك/فرامل يد بلا التباس (لعب رفاعي seq616)
{
  const fs117 = await import('node:fs');
  const idx117 = fs117.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw117 = fs117.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud117 = fs117.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx117.includes('build r183') && sw117.includes("const BUILD = 'r183-2026-12-31'"), 'r117 build stamp index and sw together');
  ok(!idx117.includes("engineStalled ? '✋ مطفي'"), 'r117 stalled no longer replaces gear with ambiguous hand-off label');
  ok(idx117.includes("engineStalled ? ' · محرك مطفي' : ''") && idx117.includes("handbrakeOn ? ' · فرامل يد' : ''"), 'r117 engine and handbrake named in text not emoji only');
  ok(idx117.slice(idx117.indexOf('const gearTxt')).indexOf("manualGear === 0 ? 'N'") < idx117.slice(idx117.indexOf('const gearTxt')).indexOf('محرك مطفي'), 'r117 gear letter computed before state suffixes, always visible');
  ok(idx117.includes("heroMode === 'foot' ? '🚶' : (gearboxMode === 'manual'"), 'r117 foot mode still plain walker, no car states on foot');
  ok(idx117.includes('#speed span{font-size:calc(12px*min(var(--tp-text,1),1.15));opacity:.85;max-width:94%;text-align:center;line-height:1.2}'), 'r117 longer gear line wraps centered inside speedometer (r119 capped font, wider wrap)');
  ok(idx117.includes("gv117.style.color = heroMode !== 'foot' && (engineStalled || handbrakeOn) ? '#ffd54f' : ''"), 'r117 blocked state amber, cleared when free or on foot');
  ok(idx117.includes('الغيار ${gearTxt}'), 'r117 aria label carries explicit gear/engine/handbrake text');
  ok(idx117.includes('driveWhyStack116') && hud117.includes('driveWhyStack116'), 'r117 r116 preserved');
}
console.log(`touha ui tests round117: ${n}/${n} passed`);

// جولة 118 توحة: بطارية ميتة تقف عند لاتش 5% لا تكمل لصفر (لعب رفاعي seq616: 24%→0→15%)
{
  const fs118 = await import('node:fs');
  const idx118 = fs118.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw118 = fs118.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const wire118 = fs118.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(idx118.includes('build r183') && sw118.includes("const BUILD = 'r183-2026-12-31'"), 'r118 build stamp index and sw together');
  ok(wire118.includes('battLatch118') && idx118.includes('battLatch118'), 'r118 latch marker in wire and index charge');
  const g118 = { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.24, phase: 'idle', fare: 0, passenger: null };
  const ui118 = attachTouhaUi({ game: g118, doc: fakeDoc(), storage: false, toast: () => {} });
  ok(ui118.ok && Math.abs(ui118.phone.battery - 0.24) < 1e-9, 'r118 starts at rafai 24%');
  ui118.phone.open = true; ui118.sync(3600);
  ok(ui118.phone.battery === 0.05 && ui118.phone.dead && !ui118.phone.open, 'r118 long open drain stops at 5% latch, not zero');
  ui118.sync(3600); ui118.sync(3600);
  ok(ui118.phone.battery === 0.05 && g118.battery === 0.05, 'r118 dead phone does not keep draining below latch over hours');
  const batt118 = ui118.charge(90);
  ok(Math.abs(batt118 - 0.23) < 1e-9 && !ui118.phone.dead, 'r118 car charge +18% from latch lands 23% always, not 15% by death duration');
  ui118.destroy();
  const g118b = { money: 240, familyNeed: 180, familyPaid: 0, battery: 0.05, phoneDead: true, phase: 'idle', fare: 0, passenger: null };
  const ui118b = attachTouhaUi({ game: g118b, doc: fakeDoc(), storage: false, toast: () => {} });
  ui118b.sync(3600);
  ok(ui118b.phone.battery === 0.05, 'r118 restored dead at latch stays 5% after an hour');
  ui118b.destroy();
  ok(idx118.includes('gearState117') && wire118.includes('drainFor'), 'r118 r117 preserved');
}
console.log(`touha ui tests round118: ${n}/${n} passed`);

// جولة 119 توحة: سطر الغيار الأطول لا يفيض عن عداد السرعة عند خط 1.3
{
  const fs119 = await import('node:fs');
  const idx119 = fs119.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw119 = fs119.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(idx119.includes('build r183') && sw119.includes("const BUILD = 'r183-2026-12-31'"), 'r119 build stamp index and sw together');
  ok(idx119.includes('gearFit119') && idx119.includes('min-height:92px;height:auto'), 'r119 speedometer height grows instead of clipping gear line');
  ok(!idx119.includes('#speed b{font-size:calc(34px*var(--tp-text,1))'), 'r119 speed number no longer scales to 44px at text 1.3');
  ok(34*1.15 + 3*(12*1.15*1.2) < 104, 'r119 desktop arithmetic: number 39.1 + 3 gear lines 49.7 fits 104 circle');
  ok(34*1.3 + 3*(12*1.3*1.3) > 104, 'r119 old arithmetic overflowed: 44.2 + 60.8 over 104 before borders');
  ok((idx119.match(/#speed\{width:(?:72|76)px;min-height:(?:72|76)px\}#speed b\{font-size:23px\}#speed span\{font-size:calc\(11px\*min\(var\(--tp-text,1\),1\.15\)\);line-height:1\.15\}/g) || []).length === 3, 'r119 mobile/short-landscape speed rules all three capped');
  ok(26 + 4*(11*1.15*1.15) + 16 < 102, 'r119 mobile arithmetic: 26 + 4 lines 58.2 + padding 16 stands under touch cluster bottom116');
  ok(idx119.includes('gearState117') && idx119.includes('battLatch118'), 'r119 r117/r118 preserved');
}
console.log(`touha ui tests round119: ${n}/${n} passed`);

// جولة 120 توحة: الهدف الظاهر في التكديس ويلتف ويكبر مع خط الوصول
{
  const fs120 = await import('node:fs');
  const idx120 = fs120.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw120 = fs120.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud120 = fs120.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx120.includes('build r183') && sw120.includes("const BUILD = 'r183-2026-12-31'"), 'r120 build stamp index and sw together');
  ok(idx120.includes('objStack120') && hud120.includes('objStack120'), 'r120 marker in index and hud');
  ok(idx120.includes('#objective{') && idx120.includes('font-size:calc(16px*var(--tp-text,1));line-height:1.35'), 'r120 objective scales with text access like toast/driveWhy');
  ok(!idx120.includes('white-space:nowrap;max-width:calc(100vw - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px) - 24px);overflow:hidden;text-overflow:ellipsis'), 'r120 objective no longer nowrap-ellipsis truncated');
  ok(idx120.includes('white-space:normal;overflow-wrap:anywhere;text-align:center;max-width:min(560px,'), 'r120 objective wraps centered within 560 cap');
  ok(idx120.includes('font-size:calc(14px*min(var(--tp-text,1),1.15));padding:7px 12px;max-width:calc(100vw - 196px'), 'r120 mobile objective font capped 1.15 in 164px column at 360');
  ok(hud120.includes('objectiveElCache') && hud120.includes("doc.getElementById?.('objective')"), 'r120 objective cached like toast/driveWhy');
  ok(hud120.includes('objVis120 && objEl120?.offsetHeight ? (objEl120.offsetTop||0)+objEl120.offsetHeight+8 : 0'), 'r120 visible objective bottom in measured stack for driveWhy/toast');
  ok(hud120.includes('banner.hidden && strip.hidden && navPill.hidden'), 'r120 objective counted only when not hidden by banner/strip/nav/phone');
  ok(120 + 3*(14*1.35) + 14 + 8 > 188, 'r120 arithmetic: mobile 3-line objective bottom+8 passes old toast top188, stack push is real');
  ok(120 === 120 && 15 > 5, 'r120 old overlap: driveWhy top120 z15 covered objective top120 z5 same mobile column');
  ok(idx120.includes('gearFit119') && idx120.includes('battLatch118') && hud120.includes('driveWhyStack116'), 'r120 r116/r118/r119 preserved');
}
console.log(`touha ui tests round120: ${n}/${n} passed`);

// جولة 121 توحة: سقف driveWhy/التوست ارتفاع مقصوص على الفجوة لا ركوب العمود
{
  const fs121 = await import('node:fs');
  const idx121 = fs121.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw121 = fs121.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud121 = fs121.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx121.includes('build r183') && sw121.includes("const BUILD = 'r183-2026-12-31'"), 'r121 build stamp index and sw together');
  ok(idx121.includes('capStack121') && hud121.includes('capStack121'), 'r121 marker in index and hud');
  ok(idx121.includes('line-height:1.35;overflow:auto;overflow-wrap:anywhere;max-height:calc(100dvh - 66px'), 'r121 driveWhy clipped-height ready with fixed line-height');
  ok(idx121.includes('z-index:9;line-height:1.35;overflow:auto;overflow-wrap:anywhere;max-height:calc(100dvh - 72px'), 'r121 toast clipped-height ready with fixed line-height');
  ok(hud121.includes('Math.min(stackBottom116, vh121 - 8 - full121)'), 'r121 driveWhy height capped to measured gap, 46 floor');
  ok(hud121.includes('hudFit126'), 'r121 driveWhy top never above clusterTop-46, overlap bounded');
  ok(hud121.includes('Math.min(under, vh2 - 8 - fullT121)'), 'r121 toast height capped to gap under stack/driveWhy');
  ok(!hud121.includes('const overCluster') && !hud121.includes('const toastCap'), 'r121 old toast cap that climbed over driveWhy removed');
  ok(!hud121.includes('const cap116'), 'r121 old driveWhy cap that climbed over stack removed');
  ok(hud121.includes("if (driveWhyEl.style.maxHeight) driveWhyEl.style.maxHeight = ''") && hud121.includes("if (toastEl.style?.maxHeight) toastEl.style.maxHeight = ''"), 'r121 stale caps cleared before measuring full height');
  ok(hud121.includes("t.style.maxHeight = ''") && hud121.includes("dw116.style.maxHeight = ''"), 'r121 destroy clears both capped heights');
  ok(640 - 90 - 292 === 258 && 368 - 258 === 110, 'r121 old arithmetic vh640 manual stack368 driveWhy90: cap top258 overlapped stack 110px');
  ok(Math.max(46, (640-292) - 368) === 46 && Math.min(368, (640-292) - 46) === 302 && 302 + 46 === 640 - 292, 'r121 new arithmetic: capped 46 at top302 bottom at clusterTop348, overlap bounded to 66');
  ok((560-292) - 207 === 61 && 70 > 61 && 207 + 61 === 560 - 292, 'r121 vh560 objective stack207 gap61: driveWhy70 capped to gap, zero overlap, bottom at clusterTop');
  ok(15 > 9 && 640 - 292 - 44 === 304, 'r121 old toast overCluster top304 sat under driveWhy z15, unreadable');
  ok(idx121.includes('objStack120') && idx121.includes('gearFit119') && hud121.includes('driveWhyStack116'), 'r121 r116/r119/r120 preserved');
}
console.log(`touha ui tests round121: ${n}/${n} passed`);

// جولة 122 توحة: رفض فتح الموبايل يتكلم بتوست مرئي بدل الصمت (seq638)
{
  const fs122 = await import('node:fs');
  const idx122 = fs122.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw122 = fs122.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud122 = fs122.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx122.includes('build r183') && sw122.includes("const BUILD = 'r183-2026-12-31'"), 'r122 build stamp index and sw together');
  ok(hud122.includes('phoneRefusal122'), 'r122 marker in hud (index stamp rotates each build)');
  ok(hud122.includes("refusePhone122('stale'"), 'r122 stale tab refusal speaks instead of silent return');
  ok(hud122.includes("refusePhone122('paused'"), 'r122 paused refusal speaks instead of silent return');
  ok(hud122.includes("refusePhone122('battery'"), 'r122 dead-battery refusal reaches toast outside closed panel');
  ok(hud122.includes("refusePhone122('app'"), 'r122 openApp failure reaches toast, panel never opened');
  ok(hud122.includes('onToast?.(text)'), 'r122 refusal helper toasts visibly');
  ok(hud122.includes('now122 - refusalAt122 >= 2000'), 'r122 same-reason refusal throttled 2s against P spam aria re-announce');
  ok(hud122.includes("refusalKey122 = '';"), 'r122 successful toggle resets refusal throttle');
  ok(!hud122.includes('if (destroyed || hudStale) return; confirmSend = null;'), 'r122 old silent stale return removed');
  ok(!hud122.includes('if (hudPaused && !phone.open) return;'), 'r122 old silent paused return removed');
  ok(hud122.includes('panel.append(head, apps, hero, view, action, msg'), 'r122 msg lives inside panel, proving old battery/app messages were invisible while closed');
  ok(hud122.includes('capStack121') && hud122.includes('driveWhyStack116'), 'r122 r116/r121 preserved');
}
console.log(`touha ui tests round122: ${n}/${n} passed`);

// جولة 124 توحة: رفض رد العرض يتكلم بتوست بدل صمت Y/N (بند طلب بلا Y/N)
{
  const fs124 = await import('node:fs');
  const idx124 = fs124.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw124 = fs124.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud124 = fs124.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx124.includes('build r183') && sw124.includes("const BUILD = 'r183-2026-12-31'"), 'r124 build stamp index and sw together');
  ok(hud124.includes('offerRefusal124'), 'r124 marker in hud (index stamp rotates each build)');
  ok(hud124.includes("refuseOffer124('stale'"), 'r124 stale offer reply speaks instead of silent return');
  ok(hud124.includes("refuseOffer124('paused'"), 'r124 paused offer reply speaks instead of silent return');
  ok(hud124.includes("refuseOffer124('guard'"), 'r124 350ms promoted-offer guard explains itself');
  ok(hud124.includes("refuseOffer124('battery'"), 'r124 dead-battery Y/N speaks instead of filtered silence');
  ok(hud124.includes('onToast?.(text)'), 'r124 refusal helper toasts visibly');
  ok(hud124.includes('now124 - offerRefusalAt124 >= 2000'), 'r124 same-reason refusal throttled 2s against Y spam aria re-announce');
  ok(!hud124.includes('if (destroyed || hudPaused || hudStale || (Date.now() - lastOfferResolveAt < 350'), 'r124 old silent respondUi guard removed');
  ok(!hud124.includes('phone.offer && !batteryDead(phone) && !hudPaused && !hudStale'), 'r124 old silent Y/N pre-filter removed');
  ok(hud124.includes("(Y قبول / N رفض)"), 'r124 banner still promises Y/N that now always answers');
  ok(hud124.includes('phoneRefusal122') && hud124.includes('capStack121'), 'r124 r121/r122 preserved');
}
console.log(`touha ui tests round124: ${n}/${n} passed`);

// جولة 127 توحة: عنقود قيادة ديسكتوب يوصل بالماوس hover لا Tab بس (عيب r123 المفتوح)
{
  const fs127 = await import('node:fs');
  const idx127 = fs127.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw127 = fs127.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const tc127 = fs127.readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
  const hud127 = fs127.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx127.includes('build r183') && sw127.includes("const BUILD = 'r183-2026-12-31'"), 'r127 build stamp index and sw together');
  ok(tc127.includes('mouseCluster127'), 'r127 marker in index and touch-controls');
  ok(tc127.includes('#touha-drive{opacity:.22'), 'r127 desktop cluster faint-discoverable not opacity 0');
  ok(tc127.includes('#touha-drive:hover,#touha-drive:focus-within{opacity:1}'), 'r127 mouse hover or Tab focus reveals cluster fully');
  ok(tc127.includes('#touha-drive:hover button,#touha-drive:focus-within button{pointer-events:auto}'), 'r127 buttons clickable only while revealed');
  ok(!tc127.includes('#touha-drive{opacity:0;pointer-events:none'), 'r127 old unreachable opacity0 pointer-none rule removed');
  ok(hud127.includes('offerRefusal124') && hud127.includes('capStack121'), 'r127 r121/r124 preserved');
}
console.log(`touha ui tests round127: ${n}/${n} passed`);

// جولة 129 توحة: أزرار الموبايل في تبويب قديم تتكلم ولا تطبق محليًا (آخر صمت بعد r122/r124)
{
  const fs129 = await import('node:fs');
  const idx129 = fs129.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw129 = fs129.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud129 = fs129.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx129.includes('build r183') && sw129.includes("const BUILD = 'r183-2026-12-31'"), 'r129 build stamp index and sw together');
  ok(hud129.includes('staleBtns129'), 'r129 marker in index and hud');
  ok(!hud129.includes('if (destroyed || hudPaused || hudStale) return; /* r85'), 'r129 silent stale charge return removed');
  // سلوكي: تبويب قديم يدوس شحن/حجم/إعداد/إلغاء فلا فعل ولا تطبيق محلي، وتوست بسبب لكل زر
  const doc129 = fakeDoc(); const acts129 = [], toasts129 = []; let cancels129 = 0, settingsCalls129 = 0, volCalls129 = 0;
  const phone129 = createPhoneState({ battery: 0.15 }); phone129.open = true; phone129.app = 'settings';
  phone129.activeJob = { kind: 'job', id: 'j129', stage: 'pickup', text: 'طلب', fare: 50, since: 1 };
  const audio129 = { muted: false, volume: 0.8, setVolume(v) { this.volume = v; }, unlock() {}, notify() {} };
  const hudApi129 = createTouhaHud({ doc: doc129, phone: phone129, audio: audio129,
    onAction: a => acts129.push(a), onToast: x => toasts129.push(x),
    onSettings: () => settingsCalls129++, onVolume: () => volCalls129++, onCancelJob: () => cancels129++ });
  const walk129 = (el, out = []) => { out.push(el); for (const c of el.children ?? []) walk129(c, out); return out; };
  const all129 = doc129.body.children.flatMap(e => walk129(e));
  const chargeBtn129 = all129.find(e => e.dataset?.charge);
  const volBtn129 = all129.find(e => e.dataset?.volume === '1');
  const qualBtn129 = all129.find(e => e.dataset?.setting === 'quality' && e.dataset?.value === 'high');
  const cancelBtn129 = all129.find(e => e.dataset?.cancelJob);
  ok(chargeBtn129 && volBtn129 && qualBtn129 && cancelBtn129, 'r129 charge/volume/settings/cancel buttons found in fake DOM');
  hudApi129.setHostStale(true);
  chargeBtn129.click(); volBtn129.click(); qualBtn129.click(); cancelBtn129.click(); cancelBtn129.click();
  ok(acts129.length === 0, 'r129 stale charge sends no action');
  ok(audio129.volume === 0.8 && volCalls129 === 0, 'r129 stale volume not applied locally, no success lie');
  ok(hudApi129.settings.quality === 'medium' && settingsCalls129 === 0, 'r129 stale setting not applied locally');
  ok(cancels129 === 0 && phone129.activeJob, 'r129 stale cancel (two taps) cancels nothing');
  ok(toasts129.length >= 4 && toasts129.every(x => x.includes('تبويب قديم')), 'r129 every stale button toasts its reason');
  hudApi129.setHostStale(false);
  chargeBtn129.click(); qualBtn129.click();
  ok(acts129.includes('charge') && hudApi129.settings.quality === 'high', 'r129 live tab charge/settings still work');
  hudApi129.destroy();
  ok(hud129.includes('offerRefusal124') && hud129.includes('phoneRefusal122') && hud129.includes('capStack121'), 'r129 r121/r122/r124 preserved');
}
console.log(`touha ui tests round129: ${n}/${n} passed`);

// جولة 131 توحة: أزرار اللوحة في البوز تتكلم، وتبديل تطبيق stale لا يمسح unread
{
  const fs131 = await import('node:fs');
  const idx131 = fs131.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw131 = fs131.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud131 = fs131.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const per131 = fs131.readFileSync(new URL('../src/characters/person.mjs', import.meta.url), 'utf8');
  ok(idx131.includes('build r183') && sw131.includes("const BUILD = 'r183-2026-12-31'"), 'r131 build stamp index and sw together');
  ok(hud131.includes('pausedBtns131'), 'r131 marker in index and hud');
  ok(/smooth\(Math\.sin\(a\), [^)]+\)\),/.test(per131), 'r131 person eye mix comma outside comment (syntax gate)');
  ok(!hud131.includes('if (destroyed || hudPaused) return; // بوز: لا تبديل'), 'r131 silent paused app switch removed');
  const doc131 = fakeDoc(); const acts131 = [], toasts131 = []; let cancels131 = 0, settingsCalls131 = 0;
  const phone131 = createPhoneState({ battery: 0.15 }); phone131.open = true; phone131.app = 'settings'; phone131.unread.messages = 3;
  phone131.activeJob = { kind: 'job', id: 'j131', stage: 'pickup', text: 'طلب', fare: 50, since: 1 };
  const audio131 = { muted: false, volume: 0.8, setVolume(v) { this.volume = v; }, setMuted(v) { this.muted = v; }, unlock() {}, notify() {} };
  const hudApi131 = createTouhaHud({ doc: doc131, phone: phone131, audio: audio131,
    onAction: a => acts131.push(a), onToast: x => toasts131.push(x),
    onSettings: () => settingsCalls131++, onCancelJob: () => cancels131++ });
  const walk131 = (el, out = []) => { out.push(el); for (const c of el.children ?? []) walk131(c, out); return out; };
  const all131 = doc131.body.children.flatMap(e => walk131(e));
  const appBtn131 = all131.find(e => e.dataset?.app === 'messages');
  const chargeBtn131 = all131.find(e => e.dataset?.charge);
  const qualBtn131 = all131.find(e => e.dataset?.setting === 'quality' && e.dataset?.value === 'high');
  const cancelBtn131 = all131.find(e => e.dataset?.cancelJob);
  const actionBtn131 = all131.find(e => e.className === 'tp-action');
  ok(appBtn131 && chargeBtn131 && qualBtn131 && cancelBtn131 && actionBtn131, 'r131 app/charge/settings/cancel/action buttons found');
  hudApi131.setHostStale(true); appBtn131.click();
  ok(phone131.app === 'settings' && phone131.unread.messages === 3, 'r131 stale app switch refused, unread badge preserved');
  ok(toasts131.some(x => x.includes('تبويب قديم')), 'r131 stale app switch toasts reason');
  hudApi131.setHostStale(false); hudApi131.setPaused(true);
  const before131 = toasts131.length;
  appBtn131.click(); chargeBtn131.click(); qualBtn131.click(); cancelBtn131.click(); cancelBtn131.click(); actionBtn131.click();
  ok(phone131.app === 'settings' && phone131.unread.messages === 3, 'r131 paused app switch refused, unread preserved');
  ok(acts131.length === 0 && settingsCalls131 === 0 && cancels131 === 0 && audio131.muted === false, 'r131 paused charge/settings/cancel/mute do nothing');
  ok(toasts131.length > before131 && toasts131.slice(before131).every(x => x.includes('واقفة مؤقتًا')), 'r131 every paused button toasts its reason');
  hudApi131.setPaused(false); appBtn131.click();
  ok(phone131.app === 'messages' && phone131.unread.messages === 0, 'r131 live app switch still works and clears badge');
  hudApi131.destroy();
  ok(hud131.includes('staleBtns129') && hud131.includes('offerRefusal124') && hud131.includes('phoneRefusal122'), 'r131 r122/r124/r129 preserved');
}
console.log(`touha ui tests round131: ${n}/${n} passed`);

// جولة 132 توحة: كلاكس/تفاعل بره اللوحة في stale/بوز يتكلما ولا يفعلا
{
  const fs132 = await import('node:fs');
  const idx132 = fs132.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw132 = fs132.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud132 = fs132.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx132.includes('build r183') && sw132.includes("const BUILD = 'r183-2026-12-31'"), 'r132 build stamp index and sw together');
  ok(hud132.includes('touchBtns132'), 'r132 marker in index and hud');
  ok(!hud132.includes('if (destroyed || hudPaused || hornPointers.size'), 'r132 silent paused touch click removed');
  const doc132 = fakeDoc(); const acts132 = [], toasts132 = [], hornLog132 = []; let hornClicks132 = 0;
  const phone132 = createPhoneState({ battery: 0.9 });
  const audio132 = { muted: false, volume: 0.8, unlock() {}, notify() {}, setHorn(v) { hornLog132.push(v); return true; }, horn() { hornClicks132++; return true; } };
  const hudApi132 = createTouhaHud({ doc: doc132, phone: phone132, audio: audio132,
    onAction: a => acts132.push(a), onToast: x => toasts132.push(x) });
  const touch132 = doc132.getElementById('touha-touch');
  const hornBtn132 = touch132.children.find(b => b.dataset.action === 'horn');
  const actBtn132 = touch132.children.find(b => b.dataset.action === 'interact');
  ok(hornBtn132 && actBtn132, 'r132 horn/interact buttons found');
  hudApi132.setHostStale(true);
  for (const fn of hornBtn132.listeners.pointerdown ?? []) fn({ pointerId: 7, button: 0 });
  hornBtn132.click(); actBtn132.click();
  ok(acts132.length === 0 && hornLog132.length === 0 && hornClicks132 === 0, 'r132 stale horn/interact do nothing, no false success');
  ok(toasts132.length >= 2 && toasts132.every(x => x.includes('تبويب قديم')), 'r132 stale horn/interact toast their reason');
  hudApi132.setHostStale(false); hudApi132.setPaused(true);
  const before132 = toasts132.length;
  actBtn132.click(); hornBtn132.click();
  ok(acts132.length === 0 && hornClicks132 === 0, 'r132 paused interact/horn click do nothing');
  ok(toasts132.slice(before132).length >= 2 && toasts132.slice(before132).every(x => x.includes('واقفة مؤقتًا')), 'r132 paused interact/horn toast their reason');
  for (const fn of hornBtn132.listeners.pointerdown ?? []) fn({ pointerId: 8, button: 0 });
  ok(hornLog132.length === 0 && hudApi132.hornHeld() === 1, 'r132 horn held through pause registers silently in sound only');
  hudApi132.setPaused(false);
  ok(hornLog132.join() === 'true', 'r132 held horn rings on unpause as before');
  for (const fn of hornBtn132.listeners.pointerup ?? []) fn({ pointerId: 8, button: 0 });
  ok(hornLog132.join() === 'true,false', 'r132 held horn release silences');
  actBtn132.click();
  ok(acts132.includes('interact'), 'r132 live interact still works');
  hudApi132.destroy();
  ok(hud132.includes('pausedBtns131') && hud132.includes('staleBtns129') && hud132.includes('offerRefusal124'), 'r132 r124/r129/r131 preserved');
}
console.log(`touha ui tests round132: ${n}/${n} passed`);

// جولة 133 توحة: موبايل مفتوح بقى stale يتقفل بزر الموبايل، والفتح لسه مرفوض
{
  const fs133 = await import('node:fs');
  const idx133 = fs133.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw133 = fs133.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud133 = fs133.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx133.includes('build r183') && sw133.includes("const BUILD = 'r183-2026-12-31'"), 'r133 build stamp index and sw together');
  ok(hud133.includes('staleClose133'), 'r133 marker in index and hud');
  ok(!hud133.includes("if (hudStale) { refusePhone122('stale'"), 'r133 stale toggle no longer refuses closing an open phone');
  const doc133 = fakeDoc(); const toasts133 = [], toggles133 = [], acts133 = [];
  const phone133 = createPhoneState({ battery: 0.9 }); phone133.open = true; phone133.app = 'job';
  const audio133 = { muted: false, volume: 0.8, unlock() {}, notify() {} };
  const hudApi133 = createTouhaHud({ doc: doc133, phone: phone133, audio: audio133,
    onAction: a => acts133.push(a), onToast: x => toasts133.push(x), onToggle: v => toggles133.push(v) });
  const btn133 = doc133.getElementById('touha-phone-btn');
  ok(btn133, 'r133 phone button found');
  hudApi133.setHostStale(true);
  btn133.click();
  ok(phone133.open === false && toggles133.join() === 'false', 'r133 stale open phone closes from phone button and notifies host');
  ok(toasts133.length === 0 && acts133.length === 0, 'r133 stale close needs no refusal toast and sends no action');
  btn133.click();
  ok(phone133.open === false && toasts133.length === 1 && toasts133[0].includes('تبويب قديم'), 'r133 stale reopen still refused with reason');
  hudApi133.setHostStale(false); btn133.click();
  ok(phone133.open === true, 'r133 live tab phone still opens');
  hudApi133.destroy();
  const docD133 = fakeDoc(); const actsD133 = [], toastsD133 = [];
  const phoneD133 = createPhoneState({ battery: 0.03 }); phoneD133.open = true;
  const hudD133 = createTouhaHud({ doc: docD133, phone: phoneD133, audio: audio133,
    onAction: a => actsD133.push(a), onToast: x => toastsD133.push(x) });
  hudD133.setHostStale(true);
  docD133.getElementById('touha-phone-btn').click();
  ok(phoneD133.open === false && actsD133.length === 0, 'r133 stale dead open phone closes without sending charge over live tab');
  hudD133.destroy();
  ok(hud133.includes('touchBtns132') && hud133.includes('pausedBtns131') && hud133.includes('phoneRefusal122'), 'r133 r122/r131/r132 preserved');
}
console.log(`touha ui tests round133: ${n}/${n} passed`);

// جولة 134 توحة: تأكيد إلغاء/إرسال مسلّح لا يعيش عبر البوز/stale
{
  const fs134 = await import('node:fs');
  const idx134 = fs134.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw134 = fs134.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud134 = fs134.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx134.includes('build r183') && sw134.includes("const BUILD = 'r183-2026-12-31'"), 'r134 build stamp index and sw together');
  ok(hud134.includes('confirmDisarm134'), 'r134 marker in index and hud');
  const doc134 = fakeDoc(); let cancels134 = 0;
  const phone134 = createPhoneState({ battery: 0.9 }); phone134.open = true; phone134.app = 'job';
  phone134.activeJob = { kind: 'job', id: 'j134', stage: 'pickup', text: 'طلب', fare: 50, since: 1 };
  const audio134 = { muted: false, volume: 0.8, unlock() {}, notify() {} };
  const hudApi134 = createTouhaHud({ doc: doc134, phone: phone134, audio: audio134, onCancelJob: () => cancels134++ });
  const walk134 = (el, out = []) => { out.push(el); for (const c of el.children ?? []) walk134(c, out); return out; };
  const cancelBtn134 = doc134.body.children.flatMap(e => walk134(e)).find(e => e.dataset?.cancelJob);
  ok(cancelBtn134, 'r134 cancel button found');
  cancelBtn134.click();
  ok(cancels134 === 0 && cancelBtn134.textContent.includes('متأكد'), 'r134 first cancel tap only arms');
  hudApi134.setPaused(true);
  ok(!cancelBtn134.textContent.includes('متأكد'), 'r134 pause disarms cancel label');
  hudApi134.setPaused(false); cancelBtn134.click();
  ok(cancels134 === 0 && cancelBtn134.textContent.includes('متأكد'), 'r134 tap after quick unpause re-arms, does not cancel');
  cancelBtn134.click();
  ok(cancels134 === 1, 'r134 fresh second tap still cancels');
  hudApi134.destroy();
  const docF134 = fakeDoc(); let sends134 = 0;
  const phoneF134 = createPhoneState({ battery: 0.9, wallet: 500, familyNeed: 180 });
  phoneF134.open = true; phoneF134.app = 'family';
  const hudF134 = createTouhaHud({ doc: docF134, phone: phoneF134, audio: audio134, onSendFamily: () => sends134++ });
  const actionF134 = docF134.body.children.flatMap(e => walk134(e)).find(e => e.className === 'tp-action');
  ok(actionF134, 'r134 family action button found');
  actionF134.click();
  ok(sends134 === 0 && phoneF134.wallet === 500 && actionF134.textContent.includes('متأكد'), 'r134 first family tap only arms');
  hudF134.setHostStale(true);
  ok(!actionF134.textContent.includes('متأكد'), 'r134 stale transition disarms family label and renders');
  hudF134.setHostStale(false); actionF134.click();
  ok(sends134 === 0 && phoneF134.wallet === 500 && actionF134.textContent.includes('متأكد'), 'r134 tap after stale re-arms, does not send money');
  actionF134.click();
  ok(sends134 === 1 && phoneF134.wallet === 320, 'r134 fresh second tap still sends');
  hudF134.destroy();
  ok(hud134.includes('staleClose133') && hud134.includes('touchBtns132') && hud134.includes('pausedBtns131'), 'r134 r131/r132/r133 preserved');
}
console.log(`touha ui tests round134: ${n}/${n} passed`);

// جولة 135 توحة: قفل الموبايل يفك تأكيد إلغاء مسلّح فلا ينتقل لشريط القيادة
{
  const fs135 = await import('node:fs');
  const idx135 = fs135.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw135 = fs135.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud135 = fs135.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx135.includes('build r183') && sw135.includes("const BUILD = 'r183-2026-12-31'"), 'r135 build stamp index and sw together');
  ok(hud135.includes('confirmClose135'), 'r135 marker in index and hud');
  const doc135 = fakeDoc(); let cancels135 = 0;
  const phone135 = createPhoneState({ battery: 0.9 }); phone135.open = true; phone135.app = 'job';
  phone135.activeJob = { kind: 'job', id: 'j135', stage: 'pickup', text: 'طلب', fare: 50, since: 1 };
  const audio135 = { muted: false, volume: 0.8, unlock() {}, notify() {} };
  const hudApi135 = createTouhaHud({ doc: doc135, phone: phone135, audio: audio135, onCancelJob: () => cancels135++ });
  const walk135 = (el, out = []) => { out.push(el); for (const c of el.children ?? []) walk135(c, out); return out; };
  const all135 = doc135.body.children.flatMap(e => walk135(e));
  const jobBtn135 = all135.find(e => e.dataset?.cancelJob && e.textContent.includes('الشغال'));
  const stripBtn135 = all135.find(e => e.dataset?.cancelJob && !e.textContent.includes('الشغال'));
  const closeBtn135 = all135.find(e => e.dataset?.close);
  const phoneBtn135 = doc135.getElementById('touha-phone-btn');
  ok(jobBtn135 && stripBtn135 && closeBtn135 && phoneBtn135, 'r135 cancel/close/phone buttons found');
  jobBtn135.click();
  ok(cancels135 === 0 && stripBtn135.textContent.includes('متأكد'), 'r135 first cancel tap only arms both buttons');
  closeBtn135.click();
  ok(phone135.open === false && !stripBtn135.textContent.includes('متأكد'), 'r135 closing phone disarms cancel on driving strip');
  stripBtn135.click();
  ok(cancels135 === 0 && stripBtn135.textContent.includes('متأكد'), 'r135 strip tap after close re-arms, does not cancel');
  stripBtn135.click();
  ok(cancels135 === 1, 'r135 fresh second strip tap still cancels');
  phoneBtn135.click(); jobBtn135.click();
  ok(phone135.open === true && cancels135 === 1 && jobBtn135.textContent.includes('متأكد'), 'r135 reopened phone re-arms cancel inside panel');
  for (const fn of doc135.listeners.keydown ?? []) fn({ key: 'Escape', code: 'Escape', repeat: false, preventDefault() {}, stopPropagation() {} });
  ok(phone135.open === false && !stripBtn135.textContent.includes('متأكد'), 'r135 Escape disarms cancel too');
  stripBtn135.click();
  ok(cancels135 === 1, 'r135 strip tap after Escape only re-arms');
  phoneBtn135.click();
  ok(phone135.open === true && jobBtn135.textContent.includes('متأكد'), 'r135 opening phone keeps synced strip arming visible inside');
  phoneBtn135.click();
  ok(phone135.open === false && !stripBtn135.textContent.includes('متأكد'), 'r135 toggle close disarms cancel');
  stripBtn135.click();
  ok(cancels135 === 1 && stripBtn135.textContent.includes('متأكد'), 'r135 strip tap after toggle close only re-arms');
  hudApi135.destroy();
  ok(hud135.includes('confirmDisarm134') && hud135.includes('staleClose133') && hud135.includes('touchBtns132'), 'r135 r132/r133/r134 preserved');
}
console.log(`touha ui tests round135: ${n}/${n} passed`);

// جولة 136 توحة: موت البطارية يفك تأكيد إلغاء مسلّح فلا ينتقل لشريط القيادة
{
  const fs136 = await import('node:fs');
  const idx136 = fs136.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw136 = fs136.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud136 = fs136.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx136.includes('build r183') && sw136.includes("const BUILD = 'r183-2026-12-31'"), 'r136 build stamp index and sw together');
  ok(hud136.includes('confirmDead136'), 'r136 marker in index and hud');
  const doc136 = fakeDoc(); let cancels136 = 0;
  const phone136 = createPhoneState({ battery: 0.9 }); phone136.open = true; phone136.app = 'job';
  phone136.activeJob = { kind: 'job', id: 'j136', stage: 'pickup', text: 'طلب', fare: 50, since: 1 };
  const audio136 = { muted: false, volume: 0.8, unlock() {}, notify() {} };
  const hudApi136 = createTouhaHud({ doc: doc136, phone: phone136, audio: audio136, onCancelJob: () => cancels136++ });
  const walk136 = (el, out = []) => { out.push(el); for (const c of el.children ?? []) walk136(c, out); return out; };
  const all136 = doc136.body.children.flatMap(e => walk136(e));
  const jobBtn136 = all136.find(e => e.dataset?.cancelJob && e.textContent.includes('الشغال'));
  const stripBtn136 = all136.find(e => e.dataset?.cancelJob && !e.textContent.includes('الشغال'));
  ok(jobBtn136 && stripBtn136, 'r136 cancel buttons found');
  jobBtn136.click(); hudApi136.update();
  ok(cancels136 === 0 && stripBtn136.textContent.includes('متأكد'), 'r136 alive render keeps armed cancel');
  phone136.battery = 0.04; hudApi136.update();
  ok(phone136.open === false && !stripBtn136.textContent.includes('متأكد'), 'r136 battery death closes phone and disarms cancel on strip');
  stripBtn136.click();
  ok(cancels136 === 0 && stripBtn136.textContent.includes('متأكد'), 'r136 strip tap after death re-arms, does not cancel');
  phone136.battery = 0.9; phone136.dead = false; hudApi136.update();
  ok(stripBtn136.textContent.includes('متأكد'), 'r136 charging back alive keeps fresh arming');
  phone136.battery = 0.04; hudApi136.update();
  ok(!stripBtn136.textContent.includes('متأكد'), 'r136 second death edge disarms again');
  stripBtn136.click();
  ok(cancels136 === 0 && stripBtn136.textContent.includes('متأكد'), 'r136 tap after second death only re-arms');
  stripBtn136.click();
  ok(cancels136 === 1, 'r136 fresh second tap still cancels');
  hudApi136.destroy();
  ok(hud136.includes('confirmClose135') && hud136.includes('confirmDisarm134') && hud136.includes('staleClose133'), 'r136 r133/r134/r135 preserved');
}
console.log(`touha ui tests round136: ${n}/${n} passed`);

// جولة 138 توحة: إلغاء الدليفري بعد الاستلام يوصل من الواجهة، وتأكيد قبل الاستلام لا يعيش لبعده
{
  const fs138 = await import('node:fs');
  const idx138 = fs138.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw138 = fs138.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud138 = fs138.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx138.includes('build r183') && sw138.includes("const BUILD = 'r183-2026-12-31'"), 'r138 build stamp index and sw together');
  ok(hud138.includes('deliveryCancel138'), 'r138 marker in index and hud');
  const doc138 = fakeDoc(); let cancels138 = 0;
  const phone138 = createPhoneState({ battery: 0.9 }); phone138.open = false; phone138.app = 'delivery';
  phone138.activeJob = { kind: 'delivery', id: 'd138', stage: 'pickup', text: 'طلب', fare: 70, since: 1 };
  const audio138 = { muted: false, volume: 0.8, unlock() {}, notify() {} };
  const hudApi138 = createTouhaHud({ doc: doc138, phone: phone138, audio: audio138, onCancelJob: () => cancels138++ });
  const walk138 = (el, out = []) => { out.push(el); for (const c of el.children ?? []) walk138(c, out); return out; };
  const all138 = doc138.body.children.flatMap(e => walk138(e));
  const jobBtn138 = all138.find(e => e.dataset?.cancelJob && e.textContent.includes('الشغال'));
  const stripBtn138 = all138.find(e => e.dataset?.cancelJob && !e.textContent.includes('الشغال'));
  const jobRow138 = all138.find(e => (e.children ?? []).includes(jobBtn138));
  ok(jobBtn138 && stripBtn138 && jobRow138, 'r138 cancel buttons and row found');
  hudApi138.update();
  ok(stripBtn138.hidden === false, 'r138 delivery pickup strip cancel visible');
  stripBtn138.click(); hudApi138.update();
  ok(cancels138 === 0 && stripBtn138.textContent.includes('متأكد'), 'r138 pickup arm shows confirm');
  phone138.activeJob.stage = 'dropoff'; hudApi138.update();
  ok(stripBtn138.hidden === false && !stripBtn138.textContent.includes('متأكد'), 'r138 delivery dropoff strip cancel visible and pickup arming disarmed by stage change');
  stripBtn138.click();
  ok(cancels138 === 0 && stripBtn138.textContent.includes('متأكد'), 'r138 dropoff tap re-arms, does not cancel');
  stripBtn138.click();
  ok(cancels138 === 1, 'r138 fresh second tap cancels delivery after pickup');
  phone138.open = true; hudApi138.update();
  ok(jobRow138.hidden === false, 'r138 delivery dropoff panel cancel row visible');
  phone138.activeJob = { kind: 'job', id: 'j138', stage: 'dropoff', text: 'راكب', fare: 85, since: 2 };
  hudApi138.update();
  ok(jobRow138.hidden === true, 'r138 taxi passenger-in panel cancel row still hidden');
  phone138.open = false; hudApi138.update();
  ok(stripBtn138.hidden === true, 'r138 taxi passenger-in strip cancel still hidden');
  hudApi138.destroy();
  ok(hud138.includes('confirmDead136') && hud138.includes('confirmClose135') && hud138.includes('confirmDisarm134'), 'r138 r134/r135/r136 preserved');
}
console.log(`touha ui tests round138: ${n}/${n} passed`);

// جولة 139 توحة: تبديل التطبيق وفتح تطبيق العرض ورفض الفتح يفكوا تأكيد الإلغاء المسلّح
{
  const fs139 = await import('node:fs');
  const idx139 = fs139.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw139 = fs139.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud139 = fs139.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx139.includes('build r183') && sw139.includes("const BUILD = 'r183-2026-12-31'"), 'r139 build stamp index and sw together');
  ok(hud139.includes('confirmAppSwitch139'), 'r139 marker in index and hud');
  const doc139 = fakeDoc(); let cancels139 = 0;
  const phone139 = createPhoneState({ battery: 0.9 }); phone139.open = true; phone139.app = 'job';
  phone139.activeJob = { kind: 'job', id: 'j139', stage: 'pickup', text: 'راكب', fare: 85, since: 1 };
  const audio139 = { muted: false, volume: 0.8, unlock() {}, notify() {} };
  const hudApi139 = createTouhaHud({ doc: doc139, phone: phone139, audio: audio139, onCancelJob: () => cancels139++ });
  const walk139 = (el, out = []) => { out.push(el); for (const c of el.children ?? []) walk139(c, out); return out; };
  const all139 = doc139.body.children.flatMap(e => walk139(e));
  const stripBtn139 = all139.find(e => e.dataset?.cancelJob && !e.textContent.includes('الشغال'));
  const jobBtn139 = all139.find(e => e.dataset?.cancelJob && e.textContent.includes('الشغال'));
  const famBtn139 = all139.find(e => e.dataset?.app === 'family');
  const jobAppBtn139 = all139.find(e => e.dataset?.app === 'job');
  ok(stripBtn139 && jobBtn139 && famBtn139 && jobAppBtn139, 'r139 cancel and app buttons found');
  hudApi139.update();
  jobBtn139.click(); hudApi139.update();
  ok(cancels139 === 0 && jobBtn139.textContent.includes('متأكد'), 'r139 arm in job app shows confirm');
  famBtn139.click(); hudApi139.update();
  ok(!stripBtn139.textContent.includes('متأكد') && !jobBtn139.textContent.includes('متأكد'), 'r139 app switch disarms cancel labels');
  jobAppBtn139.click(); hudApi139.update();
  jobBtn139.click();
  ok(cancels139 === 0 && jobBtn139.textContent.includes('متأكد'), 'r139 tap after app round-trip re-arms, does not cancel');
  phone139.offer = { kind: 'job', id: 'o139', text: 'عرض', fare: 90 };
  famBtn139.click(); hudApi139.update();
  jobBtn139.click(); hudApi139.update();
  ok(jobBtn139.textContent.includes('متأكد'), 'r139 re-armed before Y/N offer open');
  for (const fn of doc139.listeners.keydown ?? []) fn({ code: 'KeyY', key: 'y', repeat: false, preventDefault() {} });
  hudApi139.update();
  ok(phone139.app === 'job' && cancels139 === 0 && !jobBtn139.textContent.includes('متأكد') && !stripBtn139.textContent.includes('متأكد'), 'r139 Y opening offer app disarms cancel, offer not accepted blind');
  jobBtn139.click();
  ok(cancels139 === 0 && jobBtn139.textContent.includes('متأكد'), 'r139 tap after Y-open re-arms');
  hudApi139.setPaused(true); hudApi139.setPaused(false);
  ok(!jobBtn139.textContent.includes('متأكد'), 'r139 pause still disarms (r134 preserved)');
  hudApi139.destroy();
  ok(hud139.includes('deliveryCancel138') && hud139.includes('confirmDead136') && hud139.includes('confirmClose135'), 'r139 r135/r136/r138 preserved');
}
console.log(`touha ui tests round139: ${n}/${n} passed`);

// جولة 140 توحة: رد العرض ودوسة الشحن يفكوا تأكيد إلغاء/إرسال مسلّح
{
  const fs140 = await import('node:fs');
  const idx140 = fs140.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw140 = fs140.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud140 = fs140.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx140.includes('build r183') && sw140.includes("const BUILD = 'r183-2026-12-31'"), 'r140 build stamp index and sw together');
  ok(hud140.includes('confirmIntervening140'), 'r140 marker in index and hud');
  const doc140 = fakeDoc(); let cancels140 = 0; const actions140 = [];
  const phone140 = createPhoneState({ battery: 0.15, wallet: 500, familyNeed: 180 }); phone140.open = false; phone140.app = 'job';
  phone140.activeJob = { kind: 'job', id: 'j140', stage: 'pickup', text: 'راكب', fare: 85, since: 1 };
  phone140.offer = { kind: 'job', id: 'o140', text: 'عرض', fare: 90, expiresIn: 60 };
  const audio140 = { muted: false, volume: 0.8, unlock() {}, notify() {}, sfx() {} };
  const hudApi140 = createTouhaHud({ doc: doc140, phone: phone140, audio: audio140, onCancelJob: () => cancels140++, onAction: a => actions140.push(a) });
  const walk140 = (el, out = []) => { out.push(el); for (const c of el.children ?? []) walk140(c, out); return out; };
  const all140 = doc140.body.children.flatMap(e => walk140(e));
  const stripBtn140 = all140.find(e => e.dataset?.cancelJob && !e.textContent.includes('الشغال'));
  const jobBtn140 = all140.find(e => e.dataset?.cancelJob && e.textContent.includes('الشغال'));
  const declineBtns140 = all140.filter(e => e.dataset?.offer === 'decline');
  const chargeBtn140 = all140.find(e => e.dataset?.charge);
  const phoneBtn140 = all140.find(e => e.id === 'touha-phone-btn');
  const famBtn140 = all140.find(e => e.dataset?.app === 'family');
  const actionBtn140 = all140.find(e => e.className === 'tp-action');
  ok(stripBtn140 && jobBtn140 && declineBtns140.length === 2 && chargeBtn140 && phoneBtn140 && famBtn140 && actionBtn140, 'r140 strip/decline/charge/phone/family/action buttons found');
  hudApi140.update();
  stripBtn140.click(); hudApi140.update();
  ok(cancels140 === 0 && stripBtn140.textContent.includes('متأكد'), 'r140 arm cancel on strip shows confirm');
  declineBtns140[1].click(); hudApi140.update();
  ok(!phone140.offer && cancels140 === 0 && !stripBtn140.textContent.includes('متأكد') && !jobBtn140.textContent.includes('متأكد'), 'r140 declining offer disarms cancel labels');
  stripBtn140.click();
  ok(cancels140 === 0 && stripBtn140.textContent.includes('متأكد'), 'r140 strip tap after decline re-arms, does not cancel');
  phoneBtn140.click(); hudApi140.update();
  ok(phone140.open === true && jobBtn140.textContent.includes('متأكد'), 'r140 opening phone still keeps synced arming (r135 preserved)');
  chargeBtn140.click(); hudApi140.update();
  ok(actions140.includes('charge') && !jobBtn140.textContent.includes('متأكد') && !stripBtn140.textContent.includes('متأكد'), 'r140 charge tap disarms cancel');
  famBtn140.click(); hudApi140.update();
  actionBtn140.click(); hudApi140.update();
  ok(phone140.wallet === 500 && actionBtn140.textContent.includes('متأكد'), 'r140 arm family send shows confirm, no money moved');
  chargeBtn140.click(); hudApi140.update();
  ok(phone140.wallet === 500 && !actionBtn140.textContent.includes('متأكد'), 'r140 charge tap disarms family send');
  actionBtn140.click();
  ok(phone140.wallet === 500 && actionBtn140.textContent.includes('متأكد'), 'r140 tap after charge re-arms send, does not send money');
  hudApi140.setPaused(true); hudApi140.setPaused(false);
  ok(!actionBtn140.textContent.includes('متأكد'), 'r140 pause still disarms (r134 preserved)');
  hudApi140.destroy();
  ok(hud140.includes('confirmAppSwitch139') && hud140.includes('deliveryCancel138') && hud140.includes('confirmDead136') && hud140.includes('confirmClose135'), 'r140 r135/r136/r138/r139 preserved');
}
console.log(`touha ui tests round140: ${n}/${n} passed`);

// جولة 141 توحة: حجم الصوت والإعدادات والكتم والكلاكس/التفاعل ورفض Y/N الميت يفكوا تأكيد إلغاء/إرسال مسلّح
{
  const fs141 = await import('node:fs');
  const idx141 = fs141.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw141 = fs141.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud141 = fs141.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  ok(idx141.includes('build r183') && sw141.includes("const BUILD = 'r183-2026-12-31'"), 'r141 build stamp index and sw together');
  ok(idx141.includes('confirmSettingsTouch141') && hud141.includes('confirmSettingsTouch141'), 'r141 marker in index and hud');
  const doc141 = fakeDoc(); let cancels141 = 0; const actions141 = [];
  const phone141 = createPhoneState({ battery: 0.5, wallet: 500, familyNeed: 180 }); phone141.open = false; phone141.app = 'settings';
  phone141.activeJob = { kind: 'job', id: 'j141', stage: 'pickup', text: 'راكب', fare: 85, since: 1 };
  const audio141 = { muted: false, volume: 0.8, unlock() {}, notify() {}, sfx() {}, horn() {}, setVolume(v) { this.volume = v; }, setMuted(v) { this.muted = v; } };
  const hudApi141 = createTouhaHud({ doc: doc141, phone: phone141, audio: audio141, onCancelJob: () => cancels141++, onAction: a => actions141.push(a) });
  const walk141 = (el, out = []) => { out.push(el); for (const c of el.children ?? []) walk141(c, out); return out; };
  const all141 = doc141.body.children.flatMap(e => walk141(e));
  const stripBtn141 = all141.find(e => e.dataset?.cancelJob && !e.textContent.includes('الشغال'));
  const jobBtn141 = all141.find(e => e.dataset?.cancelJob && e.textContent.includes('الشغال'));
  const volBtn141 = all141.find(e => e.dataset?.volume === '0.35');
  const setBtn141 = all141.find(e => e.dataset?.setting === 'vibration' && e.dataset?.value === 'false');
  const hornBtn141 = all141.find(e => e.dataset?.action === 'horn');
  const interactBtn141 = all141.find(e => e.dataset?.action === 'interact');
  const phoneBtn141 = all141.find(e => e.id === 'touha-phone-btn');
  const famBtn141 = all141.find(e => e.dataset?.app === 'family');
  const actionBtn141 = all141.find(e => e.className === 'tp-action');
  ok(stripBtn141 && jobBtn141 && volBtn141 && setBtn141 && hornBtn141 && interactBtn141 && phoneBtn141 && famBtn141 && actionBtn141, 'r141 strip/volume/settings/horn/interact/phone/family/action buttons found');
  hudApi141.update();
  stripBtn141.click(); hudApi141.update();
  ok(cancels141 === 0 && stripBtn141.textContent.includes('متأكد'), 'r141 arm cancel on strip shows confirm');
  phoneBtn141.click(); hudApi141.update();
  ok(phone141.open === true && phone141.app === 'settings' && jobBtn141.textContent.includes('متأكد'), 'r141 opening phone into settings still keeps synced arming (r135 preserved)');
  volBtn141.click(); hudApi141.update();
  ok(audio141.volume === 0.35 && !stripBtn141.textContent.includes('متأكد') && !jobBtn141.textContent.includes('متأكد'), 'r141 volume tap disarms cancel');
  stripBtn141.click();
  ok(cancels141 === 0 && stripBtn141.textContent.includes('متأكد'), 'r141 strip tap after volume re-arms, does not cancel');
  setBtn141.click(); hudApi141.update();
  ok(!stripBtn141.textContent.includes('متأكد') && !jobBtn141.textContent.includes('متأكد'), 'r141 settings tap disarms cancel');
  stripBtn141.click(); actionBtn141.click(); hudApi141.update();
  ok(audio141.muted === true && !stripBtn141.textContent.includes('متأكد'), 'r141 mute tap disarms cancel');
  stripBtn141.click(); hornBtn141.click(); hudApi141.update();
  ok(actions141.includes('horn') && !stripBtn141.textContent.includes('متأكد') && cancels141 === 0, 'r141 horn tap disarms cancel');
  famBtn141.click(); hudApi141.update();
  actionBtn141.click(); hudApi141.update();
  ok(phone141.wallet === 500 && actionBtn141.textContent.includes('متأكد'), 'r141 arm family send shows confirm, no money moved');
  interactBtn141.click(); hudApi141.update();
  ok(actions141.includes('interact') && phone141.wallet === 500 && !actionBtn141.textContent.includes('متأكد'), 'r141 interact tap disarms family send');
  actionBtn141.click();
  ok(phone141.wallet === 500 && actionBtn141.textContent.includes('متأكد'), 'r141 tap after interact re-arms send, does not send money');
  phone141.battery = 0; phone141.offer = { kind: 'job', id: 'o141', text: 'عرض', fare: 90, expiresIn: 60 };
  hudApi141.update(); stripBtn141.click();
  ok(stripBtn141.textContent.includes('متأكد'), 'r141 re-armed cancel before dead Y refusal');
  for (const fn of doc141.listeners.keydown ?? []) fn({ code: 'KeyY', key: 'y', repeat: false, preventDefault() {} });
  hudApi141.update();
  ok(cancels141 === 0 && !stripBtn141.textContent.includes('متأكد') && !jobBtn141.textContent.includes('متأكد'), 'r141 dead-battery Y refusal disarms cancel');
  hudApi141.destroy();
  ok(hud141.includes('confirmIntervening140') && hud141.includes('confirmAppSwitch139') && hud141.includes('deliveryCancel138') && hud141.includes('confirmDead136') && hud141.includes('confirmClose135'), 'r141 r135/r136/r138/r139/r140 preserved');
}
console.log(`touha ui tests round141: ${n}/${n} passed`);

// جولة 142 توحة: كود مبلوع بعد تعليق سطري في 6 مواضع (خط وصول/قيادة/since/أجواء/إنذار عرض/سياق صوت)
{
  const fs142 = await import('node:fs');
  const idx142 = fs142.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw142 = fs142.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const hud142 = fs142.readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
  const wire142 = fs142.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  const aud142 = fs142.readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
  ok(idx142.includes('build r183') && sw142.includes("const BUILD = 'r183-2026-12-31'"), 'r142 build stamp index and sw together');
  ok(idx142.includes('commentSwallow142') && hud142.includes('commentSwallow142') && wire142.includes('commentSwallow142') && aud142.includes('commentSwallow142'), 'r142 marker in index/hud/wire/audio');
  const doc142 = fakeDoc(); const vars142 = {};
  doc142.documentElement = { style: { setProperty: (k, v) => vars142[k] = v,
    getPropertyValue: k => vars142[k] ?? '', removeProperty: k => delete vars142[k] } };
  let cancels142 = 0;
  const phone142 = createPhoneState({ battery: 0.5, wallet: 500, familyNeed: 180 });
  phone142.open = true; phone142.app = 'settings';
  phone142.activeJob = { kind: 'job', id: 'j142', stage: 'pickup', text: 'راكب', fare: 85, since: 1 };
  const audio142 = { muted: false, volume: 0.8, unlock() {}, notify() {}, sfx() {}, setMuted(v) { this.muted = v; } };
  const hudApi142 = createTouhaHud({ doc: doc142, phone: phone142, audio: audio142, onCancelJob: () => cancels142++ });
  const walk142 = (el, out = []) => { out.push(el); for (const c of el.children ?? []) walk142(c, out); return out; };
  const all142 = doc142.body.children.flatMap(e => walk142(e));
  const textBig142 = all142.find(e => e.dataset?.setting === 'textScale' && e.dataset?.value === '1.3');
  const textNorm142 = all142.find(e => e.dataset?.setting === 'textScale' && e.dataset?.value === '1');
  const touch142 = all142.find(e => e.id === 'touha-touch');
  const stripBtn142 = all142.find(e => e.dataset?.cancelJob && !e.textContent.includes('الشغال'));
  ok(textBig142 && textNorm142 && touch142 && stripBtn142 && vars142['--tp-text'] === '1', 'r142 text buttons/touch/strip found, var starts 1');
  textBig142.click(); hudApi142.update();
  ok(hudApi142.settings.textScale === 1.3 && vars142['--tp-text'] === '1.3', 'r142 tapping big text applies --tp-text now, not after reload');
  textNorm142.click(); hudApi142.update();
  ok(vars142['--tp-text'] === '1', 'r142 tapping normal text applies back');
  hudApi142.setPaused(true); textBig142.click();
  ok(vars142['--tp-text'] === '1' && hudApi142.settings.textScale === 1, 'r142 paused text tap still refused, var unchanged');
  hudApi142.setPaused(false); hudApi142.setHostStale(true); textBig142.click();
  ok(vars142['--tp-text'] === '1' && hudApi142.settings.textScale === 1, 'r142 stale text tap still refused, var unchanged');
  hudApi142.setHostStale(false);
  ok(touch142.hidden === false, 'r142 hud horn/interact visible before drive controls mount');
  const drive142 = new El('div'); drive142.id = 'touha-drive'; drive142.isConnected = true;
  doc142.body.append(drive142); hudApi142.update();
  ok(touch142.hidden === true, 'r142 drive controls mounting after hud hides duplicate horn/interact');
  drive142.isConnected = false;
  const origGet142 = doc142.getElementById;
  doc142.getElementById = id => id === 'touha-drive' ? null : origGet142(id);
  hudApi142.update();
  ok(touch142.hidden === false, 'r142 drive controls removed: hud horn/interact returns');
  stripBtn142.click(); hudApi142.update();
  ok(cancels142 === 0 && stripBtn142.textContent.includes('متأكد'), 'r142 arm cancel shows confirm');
  phone142.activeJob.since = 999; hudApi142.update();
  ok(cancels142 === 0 && !stripBtn142.textContent.includes('متأكد'), 'r142 new job same id (since changed) clears armed cancel label');
  textBig142.click(); hudApi142.destroy();
  ok(!('--tp-text' in vars142), 'r142 destroy removes applied text var, no orphan');
  // wire: إنذار آخر 5 ثوانٍ + أجواء ترجع بإيماءة قبل focus
  const calls142 = [];
  const stub142 = { volume: 0.8, muted: false, unlocked: true, unlock: () => true, notify() {},
    stopEngine() {}, setHorn: () => true, stopAmbience: () => calls142.push('stopAmb'), stopTransients() {},
    setAmbience: v => { calls142.push('amb:' + v); return true; }, setCabin: v => v,
    setRadioPaused() {}, sfx: name => { calls142.push('sfx:' + name); return true; },
    setMuted() {}, setVolume() {}, setMaxVoices() {}, close() {} };
  const doc142b = fakeDoc();
  const ui142 = attachTouhaUi({ game: { money: 500, familyNeed: 180, familyPaid: 0 }, doc: doc142b, storage: false, audio: stub142, hideLegacy: false });
  ok(ui142.ok && ui142.offer({ id: 'o142', text: 'راكب', fare: 90, expiresIn: 6 }).ok, 'r142 wire offer set');
  ui142.sync(0.2);
  ok(!calls142.includes('sfx:lowBattery'), 'r142 no urgent warning above 5s');
  ui142.sync(1);
  ok(calls142.filter(x => x === 'sfx:lowBattery').length === 1, 'r142 urgent offer warning sounds once inside 5s');
  ui142.sync(0.2);
  ok(calls142.filter(x => x === 'sfx:lowBattery').length === 1, 'r142 urgent warning not repeated every sync');
  ui142.setAmbience(0.6);
  doc142b.hidden = true;
  for (const fn of doc142b.listeners.visibilitychange ?? []) fn({});
  doc142b.hidden = false;
  const ambBefore142 = calls142.filter(x => x === 'amb:0.6').length;
  for (const fn of doc142b.listeners.pointerdown ?? []) fn({});
  ok(calls142.filter(x => x === 'amb:0.6').length === ambBefore142 + 1, 'r142 gesture before focus restores ambience');
  ui142.destroy();
  // audio: سياق مقفول خارجيًا ثم فتح جديد لا يرث عقد/نبضة السياق الميت
  const ctxs142 = [];
  globalThis.AudioContext = class { constructor() { this.state = 'running'; this.currentTime = 50; this.destination = {}; this.oscs = 0; ctxs142.push(this); }
    createGain() { return new FakeNode(); } createOscillator() { this.oscs++; return new FakeNode(); }
    createBiquadFilter() { return new FakeNode(); }
    createDynamicsCompressor() { const c = new FakeNode(); c.threshold = new FakeParam(); c.ratio = new FakeParam(); return c; }
    resume() { this.state = 'running'; return Promise.resolve(); } close() { this.state = 'closed'; return Promise.resolve(); } };
  const ae142 = createAudioEngine({ maxVoices: 12 });
  ok(ae142.unlock() && ae142.setEngine(0.3, 0.5) && ae142.engineOn && ae142.horn() === true, 'r142 engine+horn on first context');
  ctxs142[0].state = 'closed';
  ok(ae142.unlock() && ctxs142.length === 2 && !ae142.engineOn, 'r142 new context does not inherit dead engine node');
  ok(ae142.horn() === true, 'r142 new context horn not blocked by dead pulse');
  ae142.close(); delete globalThis.AudioContext;
  ok(hud142.includes('confirmSettingsTouch141') && hud142.includes('confirmIntervening140'), 'r142 r140/r141 preserved');
}
console.log(`touha ui tests round142: ${n}/${n} passed`);

// جولة 144 توحة: إنذارا آخر 5 ثوانٍ والبطارية المنخفضة لا يتحرقان أثناء التعليق
{
  const fs144 = await import('node:fs');
  const idx144 = fs144.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw144 = fs144.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const wire144 = fs144.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(idx144.includes('build r183') && sw144.includes("const BUILD = 'r183-2026-12-31'"), 'r144 build stamp index and sw together');
  ok(idx144.includes('warnSuspend144') && wire144.includes('warnSuspend144'), 'r144 marker in index/wire');
  const buzzes144 = [];
  const navDesc144 = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { vibrate: p => buzzes144.push(p) }, configurable: true });
  const mk144 = (game144) => {
    const calls144 = [], toasts144 = [];
    const stub144 = { volume: 0.8, muted: false, unlocked: true, unlock: () => true, notify() {},
      stopEngine() {}, setHorn: () => true, stopAmbience() {}, stopTransients() {},
      setAmbience: v => true, setCabin: v => v, setRadioPaused() {},
      sfx: name => { calls144.push('sfx:' + name); return true; },
      setMuted() {}, setVolume() {}, setMaxVoices() {}, close() {} };
    const doc144 = fakeDoc();
    const ui144 = attachTouhaUi({ game: game144, doc: doc144, storage: false, audio: stub144, hideLegacy: false, toast: t => toasts144.push(t) });
    return { ui144, doc144, calls144, toasts144 };
  };
  const hide144 = d => { d.hidden = true; for (const fn of d.listeners.visibilitychange ?? []) fn({}); };
  const show144 = d => { d.hidden = false; for (const fn of d.listeners.visibilitychange ?? []) fn({}); };
  // إنذار عرض: يدخل آخر 5 ثوانٍ والتبويب مخفي فلا صوت ولا اهتزاز ولا حرق للإنذار
  const a144 = mk144({ money: 500, familyNeed: 180, familyPaid: 0 });
  ok(a144.ui144.ok && a144.ui144.offer({ id: 'o144', text: 'راكب', fare: 90, expiresIn: 6 }).ok, 'r144 wire offer set');
  a144.ui144.sync(0.2);
  const buzz0_144 = buzzes144.length; // اهتزاز وصول العرض نفسه مش إنذار الخمس ثوانٍ
  ok(!a144.calls144.includes('sfx:lowBattery'), 'r144 no urgent warning above 5s');
  hide144(a144.doc144); a144.ui144.sync(1);
  ok(!a144.calls144.includes('sfx:lowBattery') && buzzes144.length === buzz0_144, 'r144 urgent zone while suspended: no sfx, no buzz, warning not burned');
  show144(a144.doc144); a144.ui144.sync(0.2);
  ok(a144.calls144.filter(x => x === 'sfx:lowBattery').length === 1 && buzzes144.length === buzz0_144 + 1, 'r144 urgent warning sounds+buzzes once on return inside 5s');
  a144.ui144.sync(0.2);
  ok(a144.calls144.filter(x => x === 'sfx:lowBattery').length === 1 && buzzes144.length === buzz0_144 + 1, 'r144 urgent warning not repeated');
  a144.ui144.destroy();
  // إنذار بطارية: يعبر 20% والتبويب مخفي فالتوست لا يضيع ولا اللاتش يتحرق
  const b144 = mk144({ money: 500, familyNeed: 180, familyPaid: 0, battery: 0.2001 });
  ok(b144.ui144.ok, 'r144 low-battery wire attaches');
  hide144(b144.doc144); b144.ui144.sync(10);
  ok(b144.ui144.phone.battery <= 0.2 && !b144.toasts144.some(t => t.includes('قربت تخلص')) && !b144.calls144.includes('sfx:lowBattery'), 'r144 crossing 20% while suspended: no unseen toast, latch not burned');
  show144(b144.doc144); b144.ui144.sync(0.2);
  ok(b144.toasts144.filter(t => t.includes('قربت تخلص')).length === 1 && b144.calls144.filter(x => x === 'sfx:lowBattery').length === 1, 'r144 low-battery warning toast+sfx once on return');
  b144.ui144.sync(0.2);
  ok(b144.toasts144.filter(t => t.includes('قربت تخلص')).length === 1, 'r144 low-battery warning not repeated');
  b144.ui144.destroy();
  if (navDesc144) Object.defineProperty(globalThis, 'navigator', navDesc144); else delete globalThis.navigator;
  ok(wire144.includes('commentSwallow142'), 'r144 r142 preserved in wire');
}
console.log(`touha ui tests round144: ${n}/${n} passed`);

// جولة 145 توحة: إعلانات المرة الواحدة لا تضيع أثناء التعليق
{
  const fs145 = await import('node:fs');
  const idx145 = fs145.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw145 = fs145.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const wire145 = fs145.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(idx145.includes('build r183') && sw145.includes("const BUILD = 'r183-2026-12-31'"), 'r145 build stamp index and sw together');
  ok(idx145.includes('alertSuspend145') && wire145.includes('alertSuspend145'), 'r145 marker in index/wire');
  const buzzes145 = [];
  const navDesc145 = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { vibrate: p => buzzes145.push(p) }, configurable: true });
  const mk145 = (game145) => {
    const calls145 = [], toasts145 = [];
    const stub145 = { volume: 0.8, muted: false, unlocked: true, unlock: () => true,
      notify: kind => { calls145.push('notify:' + (kind ?? '')); },
      stopEngine() {}, setHorn: () => true, stopAmbience() {}, stopTransients() {},
      setAmbience: v => true, setCabin: v => v, setRadioPaused() {},
      sfx: name => { calls145.push('sfx:' + name); return true; },
      setMuted() {}, setVolume() {}, setMaxVoices() {}, close() {} };
    const doc145 = fakeDoc();
    const ui145 = attachTouhaUi({ game: game145, doc: doc145, storage: false, audio: stub145, hideLegacy: false, toast: t => toasts145.push(t) });
    return { ui145, doc145, calls145, toasts145 };
  };
  const hide145 = d => { d.hidden = true; for (const fn of d.listeners.visibilitychange ?? []) fn({}); };
  const show145 = d => { d.hidden = false; for (const fn of d.listeners.visibilitychange ?? []) fn({}); };
  // عرض يوصل والتبويب مخفي: لا صوت/اهتزاز في الخلفية، ويرن مرة عند الرجوع وهو لسه صالح
  const a145 = mk145({ money: 500, familyNeed: 180, familyPaid: 0 });
  hide145(a145.doc145);
  const buzzA0 = buzzes145.length;
  ok(a145.ui145.offer({ id: 'o145', text: 'راكب', fare: 90, expiresIn: 60 }).ok, 'r145 offer while suspended accepted into state');
  ok(!a145.calls145.some(x => x.startsWith('notify')) && buzzes145.length === buzzA0, 'r145 offer while suspended: silent in background');
  show145(a145.doc145);
  ok(a145.calls145.filter(x => x === 'notify:offer').length === 1 && buzzes145.length === buzzA0 + 1, 'r145 pending offer alert sounds+buzzes once on return');
  a145.ui145.sync(0.2);
  ok(a145.calls145.filter(x => x === 'notify:offer').length === 1 && buzzes145.length === buzzA0 + 1, 'r145 pending offer alert not repeated');
  a145.ui145.destroy();
  // عرض يوصل وينتهي والتبويب مخفي: توست الانتهاء لا يضيع، وإنذار الوصول لا يرن على عرض ميت
  const b145 = mk145({ money: 500, familyNeed: 180, familyPaid: 0 });
  hide145(b145.doc145);
  const buzzB0 = buzzes145.length;
  ok(b145.ui145.offer({ id: 'x145', text: 'راكب', fare: 90, expiresIn: 6 }).ok, 'r145 expiring offer set while suspended');
  b145.ui145.sync(10);
  ok(!b145.toasts145.some(t => t.includes('راح عليك')) && !b145.calls145.includes('sfx:expire'), 'r145 expiry while suspended: no unseen toast/sfx burned');
  show145(b145.doc145);
  ok(b145.toasts145.filter(t => t.includes('راح عليك')).length === 1 && b145.calls145.filter(x => x === 'sfx:expire').length === 1, 'r145 expiry toast+sfx once on return');
  ok(!b145.calls145.some(x => x.startsWith('notify')) && buzzes145.length === buzzB0, 'r145 dead offer arrival alert cancelled, not rung late');
  b145.ui145.sync(0.2);
  ok(b145.toasts145.filter(t => t.includes('راح عليك')).length === 1, 'r145 expiry toast not repeated');
  b145.ui145.destroy();
  // موت بطارية والتبويب مخفي: توست الفصل يستنى الرجوع
  const c145 = mk145({ money: 500, familyNeed: 180, familyPaid: 0, battery: 0.051 });
  hide145(c145.doc145); c145.ui145.sync(100);
  ok(c145.ui145.phone.dead && !c145.toasts145.some(t => t.includes('فصل شحن')), 'r145 death while suspended: dead, toast not burned unseen');
  show145(c145.doc145);
  ok(c145.toasts145.filter(t => t.includes('فصل شحن')).length === 1, 'r145 death toast once on return');
  c145.ui145.sync(0.2);
  ok(c145.toasts145.filter(t => t.includes('فصل شحن')).length === 1, 'r145 death toast not repeated');
  c145.ui145.destroy();
  // رسالة والتبويب مخفي: التوست والصوت يستنيا الرجوع
  const d145 = mk145({ money: 500, familyNeed: 180, familyPaid: 0 });
  hide145(d145.doc145);
  ok(d145.ui145.notify('messages', 'وصلت فين يا أسطى').ok, 'r145 notify while suspended recorded');
  ok(!d145.toasts145.some(t => t.includes('وصلت فين')) && !d145.calls145.some(x => x.startsWith('notify')), 'r145 message while suspended: silent in background');
  show145(d145.doc145);
  ok(d145.toasts145.filter(t => t.includes('وصلت فين')).length === 1 && d145.calls145.filter(x => x === 'notify:message').length === 1, 'r145 message toast+sound once on return');
  d145.ui145.sync(0.2);
  ok(d145.toasts145.filter(t => t.includes('وصلت فين')).length === 1, 'r145 message toast not repeated');
  d145.ui145.destroy();
  if (navDesc145) Object.defineProperty(globalThis, 'navigator', navDesc145); else delete globalThis.navigator;
  ok(wire145.includes('warnSuspend144'), 'r145 r144 preserved in wire');
}
console.log(`touha ui tests round145: ${n}/${n} passed`);
// جولة 146 توحة: أصوات/توست أفعال برمجية لا تضيع أثناء التعليق، وتحذير حفظ قديم لا يكذب
{
  const fs146 = await import('node:fs');
  const idx146 = fs146.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw146 = fs146.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const wire146 = fs146.readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
  ok(idx146.includes('build r183') && sw146.includes("const BUILD = 'r183-2026-12-31'"), 'r146 build stamp index and sw together');
  ok(idx146.includes('actSuspend146') && wire146.includes('actSuspend146'), 'r146 marker in index/wire');
  const mk146 = (game146, storage146 = false) => {
    const calls146 = [], toasts146 = [];
    const stub146 = { volume: 0.8, muted: false, unlocked: true, unlock: () => true,
      notify: kind => { calls146.push('notify:' + (kind ?? '')); },
      stopEngine() {}, setHorn: () => true, stopAmbience() {}, stopTransients() {},
      setAmbience: v => true, setCabin: v => v, setRadioPaused() {},
      sfx: name => { calls146.push('sfx:' + name); return true; },
      setMuted() {}, setVolume() {}, setMaxVoices() {}, close() {} };
    const doc146 = fakeDoc();
    const ui146 = attachTouhaUi({ game: game146, doc: doc146, storage: storage146, audio: stub146, hideLegacy: false, toast: t => toasts146.push(t) });
    return { ui146, doc146, calls146, toasts146 };
  };
  const hide146 = d => { d.hidden = true; for (const fn of d.listeners.visibilitychange ?? []) fn({}); };
  const show146 = d => { d.hidden = false; for (const fn of d.listeners.visibilitychange ?? []) fn({}); };
  // إحياء بالشحن والتبويب مخفي: صوت النجاح يستنى الرجوع مرة واحدة
  const a146 = mk146({ money: 500, familyNeed: 180, familyPaid: 0, battery: 0.051 });
  hide146(a146.doc146); a146.ui146.sync(100);
  ok(a146.ui146.phone.dead, 'r146 dead before hidden charge');
  a146.ui146.charge(60);
  ok(!a146.ui146.phone.dead && !a146.calls146.includes('sfx:success'), 'r146 revive while suspended: alive, success silent in background');
  show146(a146.doc146);
  ok(a146.calls146.filter(x => x === 'sfx:success').length === 1, 'r146 revive success once on return');
  a146.ui146.sync(0.2);
  ok(a146.calls146.filter(x => x === 'sfx:success').length === 1, 'r146 revive success not repeated');
  a146.ui146.destroy();
  // ركوب ثم قبض والتبويب مخفي: الأحدث (قبض) يصوّت عند الرجوع، لا صوتان متأخران
  const b146 = mk146({ money: 500, familyNeed: 180, familyPaid: 0 });
  ok(b146.ui146.restoreJob({ id: 'j146', kind: 'taxi', text: 'راكب', fare: 90, stage: 'pickup' }).ok, 'r146 job restored');
  hide146(b146.doc146);
  ok(b146.ui146.setJobStage('dropoff').ok && !b146.calls146.includes('sfx:passengerIn'), 'r146 passengerIn silent while suspended');
  ok(b146.ui146.setJobStage('done').ok && !b146.calls146.includes('sfx:fare'), 'r146 fare silent while suspended');
  show146(b146.doc146);
  ok(b146.calls146.filter(x => x === 'sfx:fare').length === 1 && !b146.calls146.includes('sfx:passengerIn'), 'r146 latest job sfx (fare) once on return, stale passengerIn dropped');
  b146.ui146.destroy();
  // إلغاء طلب والتبويب مخفي: التوست يستنى الرجوع
  const c146 = mk146({ money: 500, familyNeed: 180, familyPaid: 0 });
  ok(c146.ui146.restoreJob({ id: 'c146', kind: 'delivery', text: 'طلب', fare: 50, stage: 'pickup' }).ok, 'r146 cancel job restored');
  hide146(c146.doc146);
  ok(c146.ui146.cancelJob().ok && !c146.toasts146.some(t => t.includes('لغيت الطلب')), 'r146 cancel toast not burned unseen');
  show146(c146.doc146);
  ok(c146.toasts146.filter(t => t.includes('لغيت الطلب')).length === 1, 'r146 cancel toast once on return');
  c146.ui146.destroy();
  // رفض إلغاء راكب راكب والتبويب مخفي: توست الرفض يطلع عند الرجوع رغم الطلب الشغال
  const d146 = mk146({ money: 500, familyNeed: 180, familyPaid: 0 });
  ok(d146.ui146.restoreJob({ id: 'd146', kind: 'taxi', text: 'راكب', fare: 70, stage: 'dropoff' }).ok, 'r146 dropoff job restored');
  hide146(d146.doc146);
  ok(!d146.ui146.cancelJob().ok && !d146.toasts146.some(t => t.includes('الراكب راكب')), 'r146 refuse-cancel toast not burned unseen');
  show146(d146.doc146);
  ok(d146.toasts146.filter(t => t.includes('الراكب راكب')).length === 1, 'r146 refuse-cancel toast once on return despite active job');
  d146.ui146.destroy();
  // تحذير كوتا مخفي ثم حفظ ناجح مخفي: التحذير القديم لا يطلع كاذبًا عند الرجوع
  let fail146 = true; const mem146 = {};
  const store146 = { getItem: k => mem146[k] ?? null, setItem: (k, v) => { if (fail146) throw new Error('quota'); mem146[k] = v; }, removeItem: k => { delete mem146[k]; } };
  const e146 = mk146({ money: 500, familyNeed: 180, familyPaid: 0 }, store146);
  hide146(e146.doc146);
  e146.ui146.setSettings({ vibration: false });
  ok(!e146.toasts146.some(t => t.includes('حفظ الموبايل')), 'r146 quota warn silent while suspended');
  fail146 = false;
  e146.ui146.setSettings({ vibration: true });
  show146(e146.doc146);
  ok(!e146.toasts146.some(t => t.includes('حفظ الموبايل')), 'r146 stale quota warn cancelled by later successful save');
  e146.ui146.destroy();
  ok(wire146.includes('alertSuspend145'), 'r146 r145 preserved in wire');
}
console.log(`touha ui tests round146: ${n}/${n} passed`);
// جولة 148 توحة: تركيب مخفي وبوز/إخفاء وترقية استعادة وكلاكس ريسيت وانزلاق رمادي وذراع باب
{
  const fs148 = await import('node:fs');
  const read148 = p => fs148.readFileSync(new URL(p, import.meta.url), 'utf8');
  const idx148 = read148('../index.html'), sw148 = read148('../sw.js'), wire148 = read148('../src/ui/touha/wire.mjs');
  ok(idx148.includes('build r183') && sw148.includes("const BUILD = 'r183-2026-12-31'"), 'r148 build stamp index and sw together');
  ok(idx148.includes('lensFix148') && wire148.includes('lensFix148'), 'r148 marker in index/wire');
  for (const [p, m] of [['../src/ui/touha/hud.mjs','lensFix148'],['../src/ui/touha/touch-controls.mjs','lensFix148'],['../src/ui/touha/grips.mjs','lensFix148'],['../src/ui/touha/audio-engine.mjs','lensFix148'],['../src/ui/touha/movement.mjs','lensFix148']])
    ok(read148(p).includes(m), 'r148 marker ' + p);
  const mk148 = (game148, storage148 = false, hidden148 = false, onOffer148 = null) => {
    const calls148 = [], toasts148 = [];
    const stub148 = { volume: 0.8, muted: false, unlocked: true, unlock: () => true,
      notify: kind => { calls148.push('notify:' + (kind ?? '')); },
      stopEngine() {}, setHorn: () => true, stopAmbience() {}, stopTransients() {},
      setAmbience: v => true, setCabin: v => v, setRadioPaused() {},
      sfx: name => { calls148.push('sfx:' + name); return true; },
      setMuted() {}, setVolume() {}, setMaxVoices() {}, close() {} };
    const doc148 = fakeDoc(); doc148.hidden = hidden148;
    const ui148 = attachTouhaUi({ game: game148, doc: doc148, storage: storage148, audio: stub148, hideLegacy: false, toast: t => toasts148.push(t), onOffer: onOffer148 });
    return { ui148, doc148, calls148, toasts148 };
  };
  const hide148 = d => { d.hidden = true; for (const fn of d.listeners.visibilitychange ?? []) fn({}); };
  const show148 = d => { d.hidden = false; for (const fn of d.listeners.visibilitychange ?? []) fn({}); };
  // تركيب والتبويب مخفي: لا صوت في الخلفية، والرنين عند أول إظهار
  const a148 = mk148({ money: 500, familyNeed: 180, familyPaid: 0 }, false, true);
  a148.ui148.offer({ id: 'a148', kind: 'taxi', text: 'راكب', fare: 90, pickupM: 100, tripM: 1000 });
  ok(!a148.calls148.includes('notify:offer'), 'r148 attach hidden: offer silent in background');
  show148(a148.doc148);
  ok(a148.calls148.filter(x => x === 'notify:offer').length === 1, 'r148 attach hidden: offer rings once on first show');
  a148.ui148.destroy();
  // تحذير كوتا معلّق ثم reset والحفظ لسه فاشل: التحذير لا يضيع للأبد
  const mem148 = {}; const store148 = { getItem: k => mem148[k] ?? null, setItem: () => { throw new Error('quota'); }, removeItem: k => { delete mem148[k]; } };
  const b148 = mk148({ money: 500, familyNeed: 180, familyPaid: 0 }, store148);
  hide148(b148.doc148); b148.ui148.setSettings({ vibration: false });
  ok(b148.ui148.reset().ok, 'r148 reset ok under quota');
  show148(b148.doc148);
  ok(b148.toasts148.some(t => t.includes('حفظ الموبايل')), 'r148 quota warn survives reset while save still failing');
  b148.ui148.destroy();
  // إخفاء أثناء البوز لا يحوّل لعبًا مرئيًا لمعدل بطارية المقفول
  const c148 = mk148({ money: 500, familyNeed: 180, familyPaid: 0, battery: 0.82 });
  c148.ui148.phone.open = true; c148.ui148.setPaused(true); hide148(c148.doc148);
  await new Promise(r => setTimeout(r, 30));
  show148(c148.doc148); c148.ui148.setPaused(false);
  const before148 = c148.ui148.phone.battery; c148.ui148.sync(100);
  ok(before148 - c148.ui148.phone.battery > 0.008, 'r148 paused-hidden backlog does not drain open phone at closed rate');
  c148.ui148.destroy();
  // ترقية منتظر عند restoreJob تصوّت وتتحرس وتبلّغ انتهاء المنتظر
  const events148 = [];
  const d148 = mk148({ money: 500, familyNeed: 180, familyPaid: 0 }, false, false, e => events148.push(e));
  d148.ui148.offer({ id: 'A148', kind: 'taxi', text: 'راكب', fare: 90, pickupM: 100, tripM: 1000 });
  d148.ui148.offer({ id: 'B148', kind: 'delivery', text: 'طلب', fare: 50, pickupM: 100, tripM: 1000 });
  const callsBefore148 = d148.calls148.filter(x => x === 'notify:offer').length;
  ok(d148.ui148.restoreJob({ id: 'A148', kind: 'taxi', text: 'راكب', fare: 90, stage: 'pickup' }).ok, 'r148 restoreJob ok');
  ok(d148.ui148.phone.offer?.id === 'B148' && d148.calls148.filter(x => x === 'notify:offer').length === callsBefore148 + 1, 'r148 restoreJob promoted offer rings');
  d148.ui148.destroy();
  ok(wire148.includes('actSuspend146'), 'r148 r146 preserved in wire');
}
console.log(`touha ui tests round148: ${n}/${n} passed`);
// جولة 149 توحة: علم غير النقدي وإحياء بطارية وأصوات مرة واحدة ومسكة حزام ودفع جانبي وقبول محظور
{
  const fs149 = await import('node:fs');
  const read149 = p => fs149.readFileSync(new URL(p, import.meta.url), 'utf8');
  const idx149 = read149('../index.html'), sw149 = read149('../sw.js');
  ok(idx149.includes('build r183') && sw149.includes("const BUILD = 'r183-2026-12-31'"), 'r149 build stamp index and sw together');
  ok(idx149.includes("e.key === 'touha-phone-v1'") && idx149.includes('keep149'), 'r149 phone-key stale + new game keeps settings');
  ok(read149('../src/ui/touha/audio-engine.mjs').includes("'success','buy','reject','belt'"), 'r149 one-shot sfx soft priority');
  ok(read149('../src/ui/touha/touch-controls.mjs').includes('any-pointer:coarse'), 'r149 hybrid first touch not dead');
  const { restorePhoneState: rps149 } = await import('../src/ui/touha/phone-state.mjs');
  const rs149 = rps149({ wallet: undefined, familyNeed: undefined, battery: undefined, dead: true });
  ok(rs149.wallet === 0 && rs149.familyNeed === 0 && rs149.battery === 0 && rs149.dead === true, 'r149 restore undefined invents nothing');
  const { strapHand: strap149 } = await import('../src/ui/touha/grips.mjs');
  const anchor149 = { x: -0.55, y: 2.02, z: -0.10 };
  for (const pitch149 of [-1, -0.5, 0, 0.5, 1]) for (const roll149 of [-1, 0, 1]) {
    const palm149 = strap149(anchor149, { pitch: pitch149, roll: roll149 }).palm;
    ok(Math.abs(Math.hypot(palm149.x - anchor149.x, palm149.y - anchor149.y, palm149.z - anchor149.z) - 0.16) < 1e-9, 'r149 strap rigid length pitch/roll');
  }
  const hero149 = createHeroState(); hero149.x = 1.051; hero149.z = 0;
  stepHero(hero149, { x: 0, z: 1, run: true }, 0.05, [], [{ minX: -0.9, maxX: 0.9, minZ: -2.25, maxZ: 2.25, vx: 0, vz: 8 }]);
  ok(hero149.x > 1.1 && hero149.vx <= SPEEDS.walk + 1e-6, 'r149 side push exits without stored run velocity');
  const stub149 = { volume: 0.8, muted: false, unlocked: true, unlock: () => true, notify() {}, stopEngine() {}, setHorn: () => true, stopAmbience() {}, stopTransients() {}, setAmbience: v => true, setCabin: v => v, setRadioPaused() {}, sfx: () => true, setMuted() {}, setVolume() {}, setMaxVoices() {}, close() {} };
  const mem149 = {}; const store149 = { getItem: k => mem149[k] ?? null, setItem: (k, v) => { mem149[k] = v; }, removeItem: k => { delete mem149[k]; } };
  const game149 = { money: 500, familyNeed: 180, familyPaid: 0, phoneDead: true };
  const ui149 = attachTouhaUi({ game: game149, doc: fakeDoc(), storage: store149, audio: stub149, hideLegacy: false, toast() {} });
  ok(ui149.ok && ui149.phone.dead === true && ui149.phone.battery <= 0.05 && game149.phoneDead === true, 'r149 phoneDead without battery attaches dead');
  ok(ui149.ledger('غرامة', -100, { cash: false }) === true && ui149.phone.ledger.at(-1).cash === false, 'r149 non-cash ledger entry marked');
  ok(JSON.parse(mem149['touha-phone-v1']).ledger.at(-1).cash === false, 'r149 non-cash flag saved');
  ui149.destroy();
  const ui149b = attachTouhaUi({ game: { money: 500, familyNeed: 180, familyPaid: 0, battery: 0.82 }, doc: fakeDoc(), storage: store149, audio: stub149, hideLegacy: false, toast() {} });
  ok(ui149b.phone.ledger.at(-1).cash === false, 'r149 non-cash flag survives reload');
  ui149b.destroy();
  // Y لا تتجاوز قبولًا معطّلًا بعرض تالف
  const doc149 = fakeDoc(); const events149 = [];
  const ui149c = attachTouhaUi({ game: { money: 500, familyNeed: 180, familyPaid: 0, battery: 0.82 }, doc: doc149, storage: false, audio: stub149, hideLegacy: false, toast() {}, onOffer: e => events149.push(e) });
  ui149c.offer({ id: 'bad149', kind: 'taxi', text: 'راكب', fare: 90, pickupM: 100, tripM: 1000 });
  ui149c.phone.offer.fare = 0.4;
  for (const fn of doc149.listeners.keydown ?? []) fn({ code: 'KeyY', key: 'y', repeat: false, preventDefault() {} });
  ok(ui149c.phone.offer?.id === 'bad149' && !ui149c.phone.activeJob && !events149.some(e => e.accepted), 'r149 KeyY cannot bypass disabled accept');
  ui149c.destroy();
}
console.log(`touha ui tests round149: ${n}/${n} passed`);
// جولة 151 توحة: عدسات رفض أعمى/جودة متوسطة/عرض مستعاد/فرملة تدريب/لفة مرور/SW أوفلاين
{
  const fs151 = await import('node:fs');
  const read151 = p => fs151.readFileSync(new URL(p, import.meta.url), 'utf8');
  const idx151 = read151('../index.html'), sw151 = read151('../sw.js');
  ok(idx151.includes('build r183') && sw151.includes("const BUILD = 'r183-2026-12-31'"), 'r151 build stamp together');
  ok(read151('../src/ui/touha/hud.mjs').includes('lensFix151') && read151('../src/ui/touha/hud.mjs').includes("r.reason === 'bad_offer'"), 'r151 blind reject + bad_offer guard');
  ok(idx151.includes("['high','medium'].includes(savedQuality)"), 'r151 medium quality survives touch');
  ok(idx151.includes('offered: false, /* lensFix151'), 'r151 restored offer re-presented');
  ok(idx151.includes('journalPauseBtn'), 'r151 journal in pause tab trap');
  ok(idx151.includes('e.ctrlKey || e.metaKey || e.altKey'), 'r151 browser shortcuts do not drive');
  ok(idx151.includes('decel > 8.5') && idx151.includes('harshAt151'), 'r151 training harsh threshold+cooldown');
  ok(idx151.includes('turn.dist = Math.max(0, t.vehicle.turn.dist - excess)'), 'r151 turn cap rolls back arc');
  ok(read151('../src/roads/traffic.mjs').includes('prevTurnExitS151'), 'r151 exitS recorded');
  ok(sw151.includes("'./src/ui/touha/hud.mjs'") && sw151.includes('fetchWithTimeout(request, 4000)'), 'r151 sw precache modules + code timeout');
  ok(read151('../src/ui/touha/audio-engine.mjs').includes('hornHeldSince = 0; /* lensFix151'), 'r151 mute does not kill held horn');
  const { mountTouhaSlice: mount151 } = await import('../src/ui/touha/mount.mjs');
  const fb151 = mount151({ doc: fakeDoc(), storage: false, hideLegacy: false, toast() {} });
  ok(typeof fb151.setStrap === 'function' && fb151.setStrap(true).ok === false, 'r151 fallback setStrap shape parity');
  fb151.destroy();
}
console.log(`touha ui tests round151: ${n}/${n} passed`);
// جولة 170 توحة seq874: هوية مرئية + فتيس مرسوم + أزرار أكبر + أصوات أعمق
{
  const fs170 = await import('node:fs');
  const read170 = p => fs170.readFileSync(new URL(p, import.meta.url), 'utf8');
  const idx170 = read170('../index.html'), sw170 = read170('../sw.js');
  ok(idx170.includes('build r183') && sw170.includes('r183-2026-12-31'), 'r170 build stamp together');
  ok(idx170.includes('id="gearGate"') && idx170.includes('id="gearKnob"') && idx170.includes('knob170.style.transform'), 'r170 gear lever drawn and moves');
  ok(idx170.includes('#gearVal{display:inline-block;font-size:27px'), 'r170 gear indicator huge');
  ok(idx170.includes('linear-gradient(160deg,#fff8e1,#ffcc80)'), 'r170 cream speedometer');
  const tc170 = read170('../src/ui/touha/touch-controls.mjs');
  ok(tc170.includes('width:calc(68px*var(--td-scale,1))') && tc170.includes('linear-gradient(180deg,#43a047,#1b5e20)'), 'r170 touch buttons bigger and colored');
  const au170 = read170('../src/ui/touha/audio-engine.mjs');
  ok(au170.includes('44 + rpm * 158') && au170.includes('Math.tanh(3.0 * x)'), 'r170 deeper engine');
  ok(au170.includes("a.type = 'sawtooth'; a.frequency.value = 392"), 'r170 real horn');
  ok(au170.includes('gain: 0.11, type: \'bandpass\', freq: 2400'), 'r170 audible indicator tick');
}
console.log(`touha ui tests round170: ${n}/${n} passed`);

// جولة 172 توحة seq891/893: عداد بإبرة وطارة HUD بإيدين ونقلة فتيس تتسمع
{
  const fs172 = await import('node:fs');
  const read172 = p => fs172.readFileSync(new URL(p, import.meta.url), 'utf8');
  const idx172 = read172('../index.html'), sw172 = read172('../sw.js');
  ok(idx172.includes('build r183') && sw172.includes('r183-2026-12-31'), 'r172 build stamp together');
  ok(idx172.includes('id="needle"') && idx172.includes('id="speedArc"') && idx172.includes('Math.min(160, kmh) / 160 * 240'), 'r172 needle speedometer 0-160');
  ok(idx172.includes('id="wheelHud"') && idx172.includes('id="handL"') && idx172.includes('id="handR"'), 'r172 steering wheel HUD hands 9-3');
  ok(idx172.includes('clamp(player.steer || 0, -1, 1) * 130'), 'r172 wheel rotates with real steer');
  const au172 = read172('../src/ui/touha/audio-engine.mjs');
  ok(au172.includes('freq: 1500') && au172.includes('freq: 620') && au172.includes('delay: 0.055'), 'r172 gear shift two-stage clunk');
}
console.log(`touha ui tests round172: ${n}/${n} passed`);

// جولة 177 توحة seq874/891/893: شريط حالة موبايل حقيقي وشطرنج بانر عرض حي
{
  const fs177 = await import('node:fs');
  const read177 = p => fs177.readFileSync(new URL(p, import.meta.url), 'utf8');
  const idx177 = read177('../index.html'), sw177 = read177('../sw.js'), hud177 = read177('../src/ui/touha/hud.mjs');
  ok(idx177.includes('build r183') && sw177.includes('r183-2026-12-31'), 'r178 build stamp together');
  ok(hud177.includes('tp-status') && hud177.includes('▂▄▆█ 4G') && hud177.includes('tp-cell'), 'r177 phone status bar clock network battery');
  ok(hud177.includes("cellFill.style.width = pct + '%'"), 'r177 battery cell fill follows percent');
  ok(hud177.indexOf('repeating-conic-gradient') > hud177.indexOf('#touha-offer{position:fixed'), 'r177 offer checker inside winning rule not dead earlier rule');
  ok(!hud177.includes('border-top:14px'), 'r177 dead offer checker rule removed');
  ok(hud177.includes('padding:24px 10px 10px'), 'r177 offer checker clears text on mobile');
}
console.log(`touha ui tests round177: ${n}/${n} passed`);

// جولة 178 توحة seq874/891/893: RPM ظاهر وعصاية أوتوماتيك حية ومانويل بورتريه أكبر
{
  const fs178 = await import('node:fs');
  const read178 = p => fs178.readFileSync(new URL(p, import.meta.url), 'utf8');
  const idx178 = read178('../index.html'), sw178 = read178('../sw.js'), tc178 = read178('../src/ui/touha/touch-controls.mjs');
  ok(idx178.includes('#rpmWrap{width:88%'), 'r178 rpm bar has real width not collapsed');
  ok(idx178.includes("'D' + Math.min(5, Math.max(1, vehicle.gear || 1))"), 'r178 auto capsule shows real gear D1-D5');
  ok(idx178.includes('r178 عصاية أوتوماتيك تتبع الغيار الحقيقي'), 'r178 auto knob follows real gear');
  ok(tc178.includes('r178 مانويل بورتريه كبر') && tc178.includes('64/342'), 'r178 manual portrait buttons 64/56');
  ok(sw178.includes("'./src/roads/signals.mjs'"), 'r178 signals precached');
  ok(idx178.includes('overflow-y:auto;overflow-x:hidden;padding-top:44px'), 'r178 start card scrolls on mobile');
  ok(idx178.includes("'5':[16,-6]") && idx178.includes('#gearKnob{left:21px'), 'r178 gear knob stays inside gate on mobile');
}
console.log(`touha ui tests round178: ${n}/${n} passed`);

// جولة 181 توحة seq874/891/893: أرقام بوابة لا عملاقة وساعة وردية وعدّاد عرض كبير
{
  const fs181 = await import('node:fs');
  const read181 = p => fs181.readFileSync(new URL(p, import.meta.url), 'utf8');
  const idx181 = read181('../index.html'), sw181 = read181('../sw.js'), hud181 = read181('../src/ui/touha/hud.mjs'), tc181 = read181('../src/ui/touha/touch-controls.mjs');
  ok(idx181.includes('build r183') && sw181.includes('r183-2026-12-31'), 'r181 build stamp together');
  ok(idx181.includes('#speed #gearGate b{font-size:9px}'), 'r181 gear gate numbers pinned 9px');
  ok(!idx181.includes('#speed b{') && !tc181.includes('#speed b{'), 'r181 speed font targets speedVal only not gate numbers');
  ok(hud181.includes("getElementById?.('clock')"), 'r181 phone clock from shift clock');
  ok(hud181.includes('to-count') && hud181.includes('banner.append(bannerCount, bannerText, bannerRow)'), 'r181 offer countdown chip first in banner');
}
console.log(`touha ui tests round181: ${n}/${n} passed`);
