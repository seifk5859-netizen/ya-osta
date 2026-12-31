// Run: node tests/modes-story.test.mjs  (from repo root)
// Modes honesty (bus/truck = prep data only) + progressive story tied to
// shift mechanics (trips/days/family/debts), returning player not reset.
import { readFileSync } from "node:fs";
import { MODES, BUS_LINES, TRUCK_LOADS, TRUCK_CAPACITY,
  validateModesData, prepProgress, STORY_CHAPTERS, storyState }
  from "../src/modes/modes-story.mjs";
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

// --- data honesty ---
check("taxi+delivery playable, bus+truck prep only",
  MODES.filter(m => m.status === "playable").map(m => m.id).join() === "taxi,delivery" &&
  MODES.filter(m => m.status === "prep").map(m => m.id).join() === "bus,truck");
check("prep blurbs say not playable explicitly",
  MODES.filter(m => m.status === "prep").every(m => /مش قابل للعب/.test(m.blurb)));
check("modes data validates clean", validateModesData().length === 0);
check("validator catches overweight load and short line",
  validateModesData({ loads: [{ id: "x", kg: TRUCK_CAPACITY.maxKg + 1, m3: 1, payEgp: 1, from: "a", to: "b" }] }).length > 0 &&
  validateModesData({ lines: [{ id: "y", fareEgp: 1, capacity: 1, headwayMin: 1, stops: [{ id: "s", x: 0, z: 0 }] }] }).length > 0);
check("bus lines have ordered stops inside city bounds",
  BUS_LINES.length >= 3 && BUS_LINES.every(l => l.stops.length >= 4 &&
    l.stops.every(s => Math.abs(s.x) <= 180 && Math.abs(s.z) <= 180)));
check("truck loads fit capacity with route+pay",
  TRUCK_LOADS.length >= 4 && TRUCK_LOADS.every(l =>
    l.kg <= TRUCK_CAPACITY.maxKg && l.m3 <= TRUCK_CAPACITY.maxM3 && l.from && l.to && l.payEgp > 0));

// --- prep progress from real play, never unlocks ---
const fresh = prepProgress("bus", {});
check("fresh prep is 0% and not ready", fresh.pct === 0 && !fresh.ready);
const halfway = prepProgress("bus", { trips: 25, rating: 4.6, familyDays: 0 });
check("prep counts done tasks", halfway.doneCount === 2 && halfway.total === 3 && !halfway.ready);
const ready = prepProgress("truck", { trips: 99, money: 9999, familyDays: 9 });
check("prep can complete without claiming playable", ready.ready && ready.pct === 100);
check("playable/unknown modes have no fake prep bar",
  prepProgress("taxi", {}) === null && prepProgress("nope", {}) === null);
check("prep survives garbage stats", prepProgress("bus", { trips: "x", rating: NaN }).pct === 0);

// --- story progression ---
const day1 = storyState({ trips: 0, day: 1, familyNeed: 180, familyPaid: 0 });
check("day1 fresh = chapter 1 with corniche intro",
  day1.index === 0 && !day1.returning && day1.chapter.body.includes("أول راكب هيشاور لك من على الكورنيش"));
check("day1 goal names remaining trips", /لسه 1 مشوار/.test(day1.goal));
const afterFare = storyState({ trips: 1, day: 1, familyNeed: 180, familyPaid: 50 });
check("first trip advances chapter and day line tracks family remainder",
  afterFare.index === 1 && afterFare.dayLine.includes("130ج"));
const veteran = storyState({ trips: 40, day: 9, familyNeed: 200, familyPaid: 200 });
check("veteran returning sees late chapter, not day-1 intro",
  veteran.index === 4 && veteran.returning && !veteran.headline.includes("🌅") &&
  veteran.dayLine.includes("طلبات البيت خلصانة"));
check("chapter never regresses below saved chapter",
  storyState({ trips: 0, day: 1 }, 3).index === 3);
check("debts lead the day line", storyState({ trips: 10, day: 3, debts: 700 }).dayLine.includes("متأخرات 700ج"));
check("both gates required: trips alone do not skip days",
  storyState({ trips: 100, day: 1 }).index === 1 &&
  storyState({ trips: 0, day: 30 }).index === 0);
const end = storyState({ trips: 500, day: 60 });
check("final chapter has no fake next goal",
  end.index === STORY_CHAPTERS.length - 1 && end.next === null && /آخر فصل/.test(end.goal));
check("garbage stats fall back to chapter 1",
  storyState({ trips: "x", day: NaN, familyNeed: "y" }).index === 0);

// --- UI wiring / honesty / responsive hooks in index.html ---
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
check("start card has 4 mode cards, bus/truck disabled+labelled prep",
  (index.match(/class="ya-mode"/g) || []).length === 4 &&
  (index.match(/تحضير — مش قابل للعب لسه/g) || []).length === 2 &&
  (index.match(/disabled aria-disabled="true"/g) || []).length >= 2);
check("no claim bus/truck selectable anywhere in start card",
  index.includes("مفيش اختيار ولا سواقة أتوبيس دلوقتي") &&
  index.includes("مفيش اختيار ولا سواقة نقل دلوقتي") &&
  !/اختار الأتوبيس|العب بالأتو/.test(index));
check("story is dynamic (title/body/goal spans + module import)",
  index.includes('id="storyTitle"') && index.includes('id="storyGoal"') &&
  index.includes("src/modes/modes-story.mjs") && index.includes("refreshStoryModes()"));
check("phone + pause carry story/modes in normal flow",
  index.includes('id="storyApp"') && index.includes('id="modesApp"') &&
  index.includes('id="pauseStory"') && index.includes('id="modesPhoneLines"'));
check("story progress persisted (chapter + family days)",
  index.includes("storyChapter: Math.floor(clean(game.storyChapter") &&
  index.includes("storyFamilyDays: Math.floor(clean(game.storyFamilyDays"));
check("modes grid responsive: auto-fit desktop, 1 column mobile, wrap anywhere",
  index.includes("grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr))") &&
  index.includes("@media (max-width:640px){.ya-modes{grid-template-columns:1fr}") &&
  index.includes(".ya-mode{background:#ffffff10") && index.includes("overflow-wrap:anywhere"));
check("prep bars are labelled progressbars",
  index.includes('aria-label="تقدم تحضير الأتوبيس"') && index.includes('aria-label="تقدم تحضير النقل"'));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
