// Phone host (Touha's hostSlot contract): pure view + idempotent render.
// Run: node tests/home-phone-host.test.mjs
import assert from "node:assert";
import * as ts from "../src/home/phone-host.ts";
import * as mjs from "../src/home/phone-host.mjs";

assert.deepEqual(Object.keys(mjs).sort(), Object.keys(ts).sort(), "exports");

// ts/mjs equivalence across a spread of states, corrupt ones included.
const states = [
  { day: 1, hour: 7, neighborStanding: {}, neighborEncounters: 0 },
  { day: 7, hour: 18, neighborStanding: { hagg_mahmoud: 40 }, neighborEncounters: 3 },
  { day: 11, hour: 23.5, neighborStanding: { doaa_nurse: -80 }, neighborEncounters: 9 },
  { day: 14, hour: 3, neighborStanding: null, neighborEncounters: -2 },
  { day: NaN, hour: Infinity, neighborStanding: "x", neighborEncounters: NaN },
  null, undefined, {},
];
for (const s of states)
  assert.deepEqual(mjs.homePhoneView(s), ts.homePhoneView(s), JSON.stringify(s));

// Dues surface correctly: rent on day 7, installment from day 11.
assert.match(mjs.homePhoneView({ day: 7, hour: 12 }).lines.join(" "), /مستحق النهاردة: إيجار 1200/);
assert.match(mjs.homePhoneView({ day: 11, hour: 12 }).lines.join(" "), /قسط العربية 900/);
assert.match(mjs.homePhoneView({ day: 1, hour: 12 }).lines.join(" "), /أقرب مستحق: إيجار 1200 جنيه \(يوم 7\)/);
// Reserve matches the family module (grace 356, from day 11: 485).
assert.match(mjs.homePhoneView({ day: 1, hour: 12 }).lines.join(" "), /356 جنيه/);
assert.match(mjs.homePhoneView({ day: 11, hour: 12 }).lines.join(" "), /485 جنيه/);

// Fake DOM: just enough of createElement/appendChild/replaceChildren.
function fakeEl() {
  const el = {
    children: [],
    style: {},
    ownerDocument: {
      createElement: (tag) => ({
        tag, children: [], style: {}, textContent: "",
        appendChild(c) { this.children.push(c); },
      }),
    },
    appendChild(c) { this.children.push(c); },
    replaceChildren() { this.children = []; },
  };
  return el;
}
const texts = (el) => el.children.map((c) => c.textContent);

// Family app renders lines + neighbour + reply buttons; re-render replaces.
const el = fakeEl();
const replies = [];
const state = { day: 7, hour: 18, neighborStanding: {}, neighborEncounters: 0 };
mjs.renderHomeHost(el, "family", state, (r) => replies.push(r));
const firstCount = el.children.length;
assert.ok(firstCount >= 5, "host content rendered");
assert.match(texts(el).join(" "), /الحاج محمود في المدخل/);
const buttons = el.children.filter((c) => c.tag === "button");
assert.equal(buttons.length, 2);
assert.equal(buttons[0].style.minHeight, "48px");
buttons[1].onclick();
assert.deepEqual(replies, [{ id: "hagg_mahmoud", action: "carry_bags", at: 162 }]); // day7 18:00 = abs hour 162
mjs.renderHomeHost(el, "family", state, (r) => replies.push(r));
assert.equal(el.children.length, firstCount, "idempotent re-render, no dupes");

// Other apps clear the host; a null app mounts standalone.
mjs.renderHomeHost(el, "wallet", state);
assert.equal(el.children.length, 0, "no leak into other apps");
mjs.renderHomeHost(el, null, state);
assert.ok(el.children.length >= 5, "standalone mount renders");

// Broken inputs never throw (hostSlot runs inside Touha's panel render).
for (const bad of [null, undefined, 42, "x", {}])
  mjs.renderHomeHost(bad, "family", state);
mjs.renderHomeHost(fakeEl(), "family", { day: "x", hour: {}, neighborStanding: [] });

// One-shot replies (round 26/27 contract: hostSlot fires only on
// open/app switch, so a stale render must not farm favour).
const el2 = fakeEl();
const replies2 = [];
mjs.renderHomeHost(el2, "family", state, (r) => replies2.push(r));
const btns2 = el2.children.filter((c) => c.tag === "button");
btns2[1].onclick(); btns2[1].onclick(); btns2[0].onclick();
assert.equal(replies2.length, 1, "one reply per render, no farming");
assert.ok(btns2.every((b) => b.disabled === true), "buttons disabled after reply");

// createHomeHostSlot: live state + refresh after reply (refreshHost).
for (const mod of [ts, mjs]) {
  const el3 = fakeEl();
  let refreshes = 0; const got = [];
  const slot = mod.createHomeHostSlot(() => state, (r) => got.push(r),
    () => { refreshes++; });
  slot(el3, "family");
  const b3 = el3.children.filter((c) => c.tag === "button");
  assert.equal(b3.length, 2);
  b3[0].onclick(); b3[0].onclick();
  assert.equal(got.length, 1);
  assert.equal(refreshes, 1, "refresh asked once, after the reply");
  slot(el3, "wallet");
  assert.equal(el3.children.length, 0, "slot clears other apps");
  // Broken getters/handlers never throw into the panel render.
  const badSlot = mod.createHomeHostSlot(
    () => { throw new Error("x"); },
    () => { throw new Error("y"); },
    () => { throw new Error("z"); });
  badSlot(fakeEl(), "family");
}

// homeHostKey: stable for same view, changes when content would change.
assert.equal(mjs.homeHostKey(state), ts.homeHostKey(state));
assert.equal(mjs.homeHostKey(state), mjs.homeHostKey({ ...state }));
assert.notEqual(mjs.homeHostKey(state),
  mjs.homeHostKey({ ...state, neighborEncounters: 1 }));
assert.notEqual(mjs.homeHostKey({ day: 1, hour: 12 }),
  mjs.homeHostKey({ day: 7, hour: 12 }));
// Place-only change (same neighbour, same line, entrance 18h -> balcony
// 21h) must change the key, or refreshHost never fires and the panel keeps
// showing the old place. Corrupt standing clamps to the documented range.
for (const mod of [ts, mjs]) {
  assert.notEqual(mod.homeHostKey({ day: 1, hour: 18, neighborEncounters: 0 }),
    mod.homeHostKey({ day: 1, hour: 21, neighborEncounters: 0 }),
    "place-only change changes key");
  assert.equal(mod.homePhoneView({ day: 1, hour: 18, neighborEncounters: 0,
    neighborStanding: { hagg_mahmoud: 9999 } }).neighborStanding, 100);
  assert.equal(mod.homePhoneView({ day: 1, hour: 18, neighborEncounters: 0,
    neighborStanding: { hagg_mahmoud: -9999 } }).neighborStanding, -100);
}

// Reply cooldown: refreshHost rotation must not farm favour. Proved
// before the fix: 20 replies in the same game hour, standing farmed
// across the rotating neighbours. Now each neighbour cools down for
// REPLY_COOLDOWN_HOURS game hours after being answered.
for (const mod of [ts, mjs]) {
  assert.equal(mod.REPLY_COOLDOWN_HOURS, 6);
  const at = (day, hour, extra = {}) =>
    ({ day, hour, neighborEncounters: 0, ...extra });
  // Day 3, 18:00 -> absolute hour 66. Answered then: blocked, 6 left.
  const stamped = at(3, 18, { neighborRepliedAt: { hagg_mahmoud: 66 } });
  assert.equal(mod.neighborReplyCooldownLeft(stamped, "hagg_mahmoud"), 6);
  // The cooled pick no longer blocks free neighbours (was a 6h dead-end:
  // encounters only advances on a reply). Someone else shows, replyable.
  assert.equal(mod.homePhoneView(stamped).canReply, true);
  assert.notEqual(mod.homePhoneView(stamped).neighbor.id, "hagg_mahmoud");
  // Only when everyone encounterable is cooled does the wait show.
  const allCooled = at(3, 18, { neighborRepliedAt: {
    hagg_mahmoud: 66, doaa_nurse: 66, abu_fady: 66, karim_student: 66,
    umm_karim: 66, ostaz_samy: 66 } });
  assert.equal(mod.homePhoneView(allCooled).canReply, false);
  assert.equal(mod.homePhoneView(allCooled).replyCooldownHours, 6);
  // Other neighbours are unaffected; expiry is exact at +6h.
  assert.equal(mod.neighborReplyCooldownLeft(stamped, "doaa_nurse"), 0);
  assert.equal(mod.neighborReplyCooldownLeft(
    at(4, 0, { neighborRepliedAt: { hagg_mahmoud: 66 } }), "hagg_mahmoud"), 0);
  assert.equal(mod.neighborReplyCooldownLeft(
    at(3, 23.5, { neighborRepliedAt: { hagg_mahmoud: 66 } }), "hagg_mahmoud"), 1);
  // Corrupt stamps never lock anyone out: NaN/text ignored, a stamp far
  // in the future (clock backwards) ignored, a near-future stamp still
  // cools down but for at most the cooldown + the skew.
  for (const bad of [NaN, Infinity, "66", null, {}, 66 + 1000])
    assert.equal(mod.neighborReplyCooldownLeft(
      at(3, 18, { neighborRepliedAt: { hagg_mahmoud: bad } }),
      "hagg_mahmoud"), 0, `corrupt stamp ${String(bad)}`);
  assert.equal(mod.neighborReplyCooldownLeft(
    at(3, 18, { neighborRepliedAt: { hagg_mahmoud: 68 } }),
    "hagg_mahmoud"), 8);
  assert.equal(mod.neighborReplyCooldownLeft(null, "hagg_mahmoud"), 0);
  assert.equal(mod.neighborReplyCooldownLeft(
    at(3, 18, { neighborRepliedAt: "x" }), "hagg_mahmoud"), 0);
  // markNeighborReply: pure, drops corrupt entries, stamps the reply.
  const before = { doaa_nurse: 10, abu_fady: NaN };
  const after = mod.markNeighborReply(before,
    { id: "hagg_mahmoud", action: "help", at: 66 });
  assert.deepEqual(after, { doaa_nurse: 10, hagg_mahmoud: 66 });
  assert.deepEqual(before, { doaa_nurse: 10, abu_fady: NaN }, "no mutation");
  assert.deepEqual(mod.markNeighborReply(null,
    { id: "hagg_mahmoud", action: "help", at: 66 }), { hagg_mahmoud: 66 });
  // Key changes while cooling down so refreshHost fires on expiry.
  assert.notEqual(mod.homeHostKey(stamped), mod.homeHostKey(at(3, 18)));
  // Render: when everyone is cooling, the wait line shows, NO buttons.
  const el = fakeEl();
  mod.renderHomeHost(el, "family", allCooled, () => {});
  assert.equal(el.children.filter((c) => c.tag === "button").length, 0);
  assert.match(el.children.map((c) => c.textContent).join(" "),
    /سيبه في حاله/);
}
// Session guard: even when the host never persists neighborRepliedAt,
// rotating through refreshHost stops after one reply per neighbour.
{
  const game = { day: 3, hour: 18, neighborStanding: {},
    neighborEncounters: 0 };
  let replies = 0;
  const host = fakeEl();
  let slot;
  slot = mjs.createHomeHostSlot(() => game,
    () => { replies++; game.neighborEncounters++; },
    () => slot(host, "family"));
  slot(host, "family");
  for (let i = 0; i < 20; i++) {
    const btns = host.children.filter(
      (c) => c.tag === "button" && !c.disabled);
    if (!btns.length) break;
    btns[0].onclick();
  }
  assert.equal(replies, 3, "one reply per encounterable neighbour, then stop");
  // Six game hours later the same neighbours can be answered again.
  game.hour = 0; game.day = 4; game.neighborEncounters = 0;
  slot(host, "family");
  const btns = host.children.filter((c) => c.tag === "button");
  assert.ok(btns.length > 0 || mjs.homePhoneView(game).neighbor === null,
    "cooldown expired next day");
}

// Session guard vs corrupt persisted stamps: comparing stamps
// numerically let a far-future/NaN persisted stamp beat the session
// stamp, then the cooldown check ignored it and farming resumed
// (proved: 30 replies in one game hour). The stamp that actually
// cools down must win.
for (const bad of [1066, NaN, Infinity]) {
  const game = { day: 3, hour: 18, neighborStanding: {},
    neighborEncounters: 0,
    neighborRepliedAt: { hagg_mahmoud: bad, doaa_nurse: bad, abu_fady: bad } };
  let replies = 0;
  const host = fakeEl();
  let slot;
  slot = mjs.createHomeHostSlot(() => game,
    () => { replies++; game.neighborEncounters++; },
    () => slot(host, "family"));
  slot(host, "family");
  for (let i = 0; i < 30; i++) {
    const btns = host.children.filter(
      (c) => c.tag === "button" && !c.disabled);
    if (!btns.length) break;
    btns[btns.length - 1].onclick();
  }
  assert.equal(replies, 3, `corrupt stamp ${String(bad)}: guard holds`);
}


// homeHostKey must change across days at the same hour, or a stale panel
// stamps replies with yesterday's absolute hour and zeroes the cooldown.
for (const mod of [ts, mjs]) {
  assert.notEqual(mod.homeHostKey({ day: 1, hour: 18 }),
    mod.homeHostKey({ day: 2, hour: 18 }));
  assert.notEqual(mod.homeHostKey({ day: 3, hour: 8 }),
    mod.homeHostKey({ day: 3, hour: 9 }));
  // A cooled pick must not block free neighbours: day3 18:00, Hagg
  // Mahmoud stamped at abs hour 66 (now), others free -> someone replyable.
  const view = mod.homePhoneView({ day: 3, hour: 18, neighborEncounters: 0,
    neighborRepliedAt: { hagg_mahmoud: 66 } });
  assert.ok(view.neighbor, "a neighbour is shown");
  assert.equal(view.canReply, true, "cooled pick skipped for a free neighbour");
  assert.notEqual(view.neighbor.id, "hagg_mahmoud");
}


// 2026-12-30 23:12 round.
for (const mod of [ts, mjs]) {
  // Fractional hour ticks must not churn the host key.
  const keys = new Set();
  for (let m = 0; m < 30; m++) keys.add(mod.homeHostKey({ day: 3, hour: 18 + m / 60 }));
  assert.equal(keys.size, 1, "one key per rendered half hour (dialogue seed)");
  // markNeighborReply keeps known neighbours only.
  assert.deepEqual(
    mod.markNeighborReply({ evil: 5, doaa_nurse: 10 }, { id: undefined, at: 66 }),
    { doaa_nurse: 10 });
  assert.deepEqual(mod.markNeighborReply({}, { id: "__proto__", at: 66 }), {});
  // Fractional standing display never crosses a tier threshold.
  const v = mod.homePhoneView({ day: 3, hour: 18,
    neighborStanding: { hagg_mahmoud: 19.6 } });
  if (v.neighbor?.id === "hagg_mahmoud") assert.equal(v.neighborStanding, 19);
}

console.log("home-phone-host: PASS");
