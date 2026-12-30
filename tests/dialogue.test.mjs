// Headless checks for neighbor dialogue. Run: node tests/dialogue.test.mjs
import assert from "node:assert";
import { NEIGHBORS, encounterableAt, applyFavor, helpAt } from "../src/home/neighbors.ts";
import { neighborDialogue, standingTier, dayPart, DIALOGUE_TIERS } from "../src/home/dialogue.ts";

// Tier thresholds match helpAt exactly (complaint <=-30, borrow >=20,
// meal >=40, key/tip >=60): dialogue warmth never promises help the
// favor loop would not actually give.
assert.equal(standingTier({ karim_student: -30 }, "karim_student"), "hostile");
assert.equal(standingTier({ karim_student: -29 }, "karim_student"), "cold");
assert.equal(standingTier({ karim_student: 0 }, "karim_student"), "neutral");
assert.equal(standingTier({ karim_student: 19 }, "karim_student"), "neutral");
assert.equal(standingTier({ karim_student: 20 }, "karim_student"), "warm");
assert.equal(standingTier({ karim_student: 40 }, "karim_student"), "close");
assert.equal(standingTier({ karim_student: 60 }, "karim_student"), "family_like");
assert.equal(standingTier({}, "karim_student"), "neutral"); // missing = 0
assert.equal(standingTier({ karim_student: NaN }, "karim_student"), "neutral");
for (const s of [-50, -10, 0, 25, 45, 70]) {
  const help = helpAt({ umm_karim: s }, "umm_karim");
  const tier = standingTier({ umm_karim: s }, "umm_karim");
  assert.equal(help.includes("complaint"), tier === "hostile", `s=${s}`);
  assert.equal(help.includes("borrow_small"), ["warm", "close", "family_like"].includes(tier), `s=${s}`);
}

// Day parts cover the clock, wrap, and sanitize NaN.
assert.equal(dayPart(5), "fajr"); assert.equal(dayPart(9), "morning");
assert.equal(dayPart(13), "noon"); assert.equal(dayPart(16), "afternoon");
assert.equal(dayPart(20), "evening"); assert.equal(dayPart(23), "night");
assert.equal(dayPart(26), "night"); assert.equal(dayPart(NaN), "noon");

// Dialogue only when actually encounterable; null asleep/out/at work,
// for every neighbor at every half hour, and consistent with encounterableAt.
for (const id of Object.keys(NEIGHBORS)) {
  for (let h = 0; h < 24; h += 0.5) {
    const d = neighborDialogue(id, h, {}, 1);
    const there = encounterableAt(h).some((n) => n.id === id);
    assert.equal(d !== null, there, `${id} @${h}`);
    if (d) {
      assert.ok(d.line.length > 5 && d.line.length < 220, `${id} line len`);
      assert.equal(d.replies.length, 2);
      assert.ok(d.replies.every((r) => r.text && r.action));
    }
  }
}
assert.equal(neighborDialogue("doaa_nurse", 10, {}, 0), null); // asleep by day
assert.equal(neighborDialogue("ostaz_samy", 10, {}, 0), null); // at school

// Every tier has a voice for every neighbor: sweep standing values at an
// encounter hour and collect distinct lines; hostile never greets warmly.
const seen = new Set();
for (const id of Object.keys(NEIGHBORS)) {
  const hour = encounterableAt(18.25).some((n) => n.id === id) ? 18.25
    : [...Array(48).keys()].map((i) => i / 2).find((h) => encounterableAt(h).some((n) => n.id === id));
  for (const s of [-50, -10, 0, 25, 45, 70]) {
    for (let seed = 0; seed < 6; seed++) {
      const d = neighborDialogue(id, hour, { [id]: s }, seed);
      assert.ok(d, `${id} s=${s}`);
      seen.add(id + ":" + d.tier + ":" + d.line);
      if (d.tier === "hostile") assert.ok(!d.line.includes("يا جارنا"), d.line);
    }
  }
}
assert.ok(seen.size >= 6 * DIALOGUE_TIERS.length * 2, `distinct lines ${seen.size}`);

// Deterministic per seed (save/reload stable), rotates across seeds,
// and reply actions feed applyFavor without leaving -100..100.
const a = neighborDialogue("hagg_mahmoud", 18.25, {}, 7);
const b = neighborDialogue("hagg_mahmoud", 18.25, {}, 7);
assert.deepEqual(a, b);
const lines = new Set([0, 1, 2, 3, 4, 5].map((s) => neighborDialogue("hagg_mahmoud", 18.25, {}, s).line));
assert.ok(lines.size >= 2, "rotation");
let standing = { hagg_mahmoud: 99 };
standing = applyFavor(standing, "hagg_mahmoud", a.replies[1].action);
assert.ok(standing.hagg_mahmoud <= 100);
assert.ok(neighborDialogue("abu_fady", 18.25, {}, NaN)); // NaN seed sanitized

console.log(`dialogue.test PASS distinct=${seen.size}`);
