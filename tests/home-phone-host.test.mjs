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

console.log("home-phone-host: PASS");
