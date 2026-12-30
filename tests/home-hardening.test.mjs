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
}
console.log("home-hardening.test.mjs PASS");
