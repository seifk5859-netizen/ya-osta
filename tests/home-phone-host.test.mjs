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
assert.deepEqual(replies, [{ id: "hagg_mahmoud", action: "carry_bags" }]);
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

console.log("home-phone-host: PASS");
