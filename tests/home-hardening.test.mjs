// Corrupt-save hardening for the home slice (Shahd). A NaN hour, an empty
// standing, or a rand() outside [0,1) must never crash the slice or yield
// undefined fields / out-of-range money. Run: node tests/home-hardening.test.mjs
import assert from "node:assert";
import * as familyTs from "../src/home/family.ts";
import * as familyMjs from "../src/home/family.mjs";
import * as neighborsTs from "../src/home/neighbors.ts";
import * as neighborsMjs from "../src/home/neighbors.mjs";
import * as dialogueTs from "../src/home/dialogue.ts";
import * as dialogueMjs from "../src/home/dialogue.mjs";

const seq = (vals) => { const r = [...vals]; return () => r.shift(); };

for (const [family, neighbors, dialogue, tag] of [
  [familyTs, neighborsTs, dialogueTs, "ts"],
  [familyMjs, neighborsMjs, dialogueMjs, "mjs"],
]) {
  // NaN / Infinity hour falls back to noon instead of throwing a schedule gap.
  assert.equal(family.whereAt("mother", NaN).place, family.whereAt("mother", 12).place, tag);
  assert.ok(Array.isArray(family.homeAt(Infinity)), tag);
  assert.equal(neighbors.neighborAt("hagg_mahmoud", NaN).place,
    neighbors.neighborAt("hagg_mahmoud", 12).place, tag);
  assert.ok(Array.isArray(neighbors.encounterableAt(NaN)), tag);
  assert.ok(Array.isArray(neighbors.encounterableAt(Infinity)), tag);

  // Empty / null standing = 0, no throw.
  assert.deepEqual(neighbors.helpAt(null, "hagg_mahmoud"), [], tag);
  assert.deepEqual(neighbors.helpAt(undefined, "hagg_mahmoud"), [], tag);

  // Unknown neighbor id from an old save = no dialogue, no throw.
  assert.equal(dialogue.neighborDialogue("nope", 8, {}), null, tag);

  // rand() at/past the edge: no crash, amount stays in 100..400, fields set.
  const req = family.familyRequest(3, seq([0, 1, 1]));
  assert.ok(req && req.amount >= 100 && req.amount <= 400 && req.from && req.reason, tag);
  assert.equal(family.familyRequest(3, () => NaN), null, tag); // NaN fire roll = no fire
  const reqNeg = family.familyRequest(3, seq([0, -5, -5]));
  assert.ok(reqNeg && reqNeg.amount >= 100 && reqNeg.from, tag);

  // Neighbor event: edge rolls never produce undefined from/kind/text,
  // and a borrow stays within 50..150 even if rand() overshoots.
  const ev = neighbors.neighborEvent(3, seq([0, 1, 1, 5]));
  assert.ok(ev && ev.from && ev.kind && ev.text, tag);
  assert.ok(ev.amount === 0 || (ev.amount >= 50 && ev.amount <= 150), tag);
  assert.equal(neighbors.neighborEvent(3, () => NaN), null, tag);
  const borrow = neighbors.neighborEvent(3, seq([0, 0, 0, 5]));
  assert.equal(borrow.kind, "borrow", tag);
  assert.ok(borrow.amount >= 50 && borrow.amount <= 150, tag);

  // Fractional day from a save must match the phone view (which floors):
  // duesOn(7.5) used to drop the rent silently. Corrupt day = no dues.
  assert.deepEqual(family.duesOn(7.5), [{ day: 7, kind: "rent", amount: 1200 }], tag);
  assert.deepEqual(family.duesOn(11.2), [{ day: 11, kind: "installment", amount: 900 }], tag);
  assert.deepEqual(family.duesOn(NaN), [], tag);
  assert.deepEqual(family.duesOn(Infinity), [], tag);
  assert.deepEqual(family.duesOn(0.5), [], tag);

  // Favor farming guard: one positive favor per neighbor per 24 game-hours.
  // (Wired index pattern capped Hagg Mahmoud in 14 clicks before this.)
  let r = neighbors.applyFavorOnce({}, {}, "hagg_mahmoud", "carry_bags", 8);
  assert.equal(r.applied, true, tag); assert.equal(r.delta, 6, tag);
  assert.equal(r.standing.hagg_mahmoud, 6, tag); assert.equal(r.nextAt, 32, tag);
  const r2 = neighbors.applyFavorOnce(r.standing, r.stamps, "hagg_mahmoud", "fix_fuse", 8);
  assert.equal(r2.applied, false, tag); assert.equal(r2.reason, "cooldown", tag);
  assert.equal(r2.standing, r.standing, tag); // same ref: host can skip persist churn
  assert.equal(neighbors.favorCooldownLeft(r.stamps, "hagg_mahmoud", 8), 24, tag);
  // Another neighbor is unaffected; exactly +24h is ready again.
  assert.equal(neighbors.applyFavorOnce(r.standing, r.stamps, "umm_karim", "greet", 8).applied, true, tag);
  assert.equal(neighbors.applyFavorOnce(r.standing, r.stamps, "hagg_mahmoud", "greet", 32).applied, true, tag);
  // Negative actions always land and never burn/refresh the stamp.
  const rn = neighbors.applyFavorOnce(r.standing, r.stamps, "hagg_mahmoud", "noise_late", 9);
  assert.equal(rn.applied, true, tag); assert.equal(rn.delta, -8, tag); assert.equal(rn.stamps, r.stamps, tag);
  // At the 100 cap a positive action does not burn the stamp.
  const rc = neighbors.applyFavorOnce({ hagg_mahmoud: 100 }, {}, "hagg_mahmoud", "fix_fuse", 8);
  assert.equal(rc.applied, false, tag); assert.equal(rc.reason, "limit", tag);
  assert.deepEqual(rc.stamps, {}, tag);
  // Partial clamp reports the real delta.
  assert.equal(neighbors.applyFavorOnce({ hagg_mahmoud: 97 }, {}, "hagg_mahmoud", "fix_fuse", 8).delta, 3, tag);
  // Corrupt stamps never lock forever; a slightly-future stamp still blocks
  // (clock stepped back must not reopen farming); invalid inputs are no-ops.
  assert.equal(neighbors.applyFavorOnce({}, { hagg_mahmoud: NaN }, "hagg_mahmoud", "greet", 8).applied, true, tag);
  assert.equal(neighbors.applyFavorOnce({}, { hagg_mahmoud: Infinity }, "hagg_mahmoud", "greet", 8).applied, true, tag);
  assert.equal(neighbors.applyFavorOnce({}, { hagg_mahmoud: 1e12 }, "hagg_mahmoud", "greet", 8).applied, true, tag);
  assert.equal(neighbors.applyFavorOnce({}, { hagg_mahmoud: 10 }, "hagg_mahmoud", "greet", 8).reason, "cooldown", tag);
  assert.equal(neighbors.applyFavorOnce({}, {}, "bogus_id", "fix_fuse", 8).reason, "invalid", tag);
  assert.equal(neighbors.applyFavorOnce({}, {}, "hagg_mahmoud", "bogus", 8).reason, "invalid", tag);
  assert.equal(neighbors.applyFavorOnce({}, {}, "hagg_mahmoud", "greet", NaN).reason, "invalid", tag);
  // 14 instant clicks through the guard gain only the first favor.
  let st = {}, sp = {};
  for (let i = 0; i < 14; i++) { const q = neighbors.applyFavorOnce(st, sp, "hagg_mahmoud", "fix_fuse", 8); st = q.standing; sp = q.stamps; }
  assert.equal(st.hagg_mahmoud, 10, tag);
}

// Unknown / inherited ids from an old save: no throw, no favour, no help.
for (const [family, neighbors, dialogue, tag] of [
  [familyTs, neighborsTs, dialogueTs, "ts"],
  [familyMjs, neighborsMjs, dialogueMjs, "mjs"],
]) {
  assert.equal(family.whereAt("old_member", 8).place, "street", tag);
  assert.equal(neighbors.neighborAt("old_neighbor", 8).place, "flat", tag);
  assert.equal(dialogue.neighborDialogue("constructor", 8, {}), null, tag);
  assert.equal(dialogue.neighborDialogue("toString", 8, {}), null, tag);
  const fav = neighbors.applyFavorOnce({}, {}, "constructor", "fix_fuse", 8);
  assert.equal(fav.applied, false, tag);
  assert.deepEqual(neighbors.helpAt({ old_neighbor: 65 }, "old_neighbor"), [], tag);
  assert.deepEqual(neighbors.applyFavor({}, "constructor", "fix_fuse"), {}, tag);
  // Corrupt out-of-range standing normalizes before delta/stamp.
  const cap = neighbors.applyFavorOnce({ hagg_mahmoud: 9999 }, {}, "hagg_mahmoud", "greet", 8);
  assert.equal(cap.applied, false, tag);
  assert.equal(cap.reason, "limit", tag);
  assert.deepEqual(cap.stamps, {}, tag);
  const neg = neighbors.applyFavorOnce({ hagg_mahmoud: -9999 }, {}, "hagg_mahmoud", "noise_late", 8);
  assert.equal(neg.delta, 0, tag);
  // reserveToday normalizes the day like duesOn / the phone view.
  assert.equal(family.reserveToday(Infinity), family.reserveToday(1), tag);
  assert.equal(family.reserveToday("11"), family.reserveToday(1), tag);
  assert.equal(family.reserveToday(11.9), family.reserveToday(11), tag);
}

console.log("home-hardening.test.mjs PASS");
