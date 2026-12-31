// Run: node tests/modes-story.test.mjs  (from repo root)
// Modes honesty (bus/truck driving = prep; surveying a chosen line/load in
// the taxi is playable now, stops/points on the real road network, choice +
// progress + completion saved) + progressive story tied to shift mechanics.
import { readFileSync } from "node:fs";
import { MODES, BUS_LINES, TRUCK_LOADS, TRUCK_CAPACITY, ROAD_CENTERS,
  onRoadNetwork, busRouteMeters, truckRouteMeters, truckSurveyReward,
  validateModesData, prepProgress, sanitizePrep, chooseBusLine,
  chooseTruckLoad, prepTarget, prepGoalText, prepDoneCounts,
  checkPrepArrival, STORY_CHAPTERS, storyState }
  from "../src/modes/modes-story.mjs";
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

// --- data honesty ---
check("taxi+delivery playable, bus+truck prep only",
  MODES.filter(m => m.status === "playable").map(m => m.id).join() === "taxi,delivery" &&
  MODES.filter(m => m.status === "prep").map(m => m.id).join() === "bus,truck");
check("prep blurbs say driving not playable, surveying playable",
  MODES.filter(m => m.status === "prep").every(m =>
    /مش قابلة للعب/.test(m.blurb) && /معاينة/.test(m.blurb) && /قابلة للعب دلوقتي/.test(m.blurb)));
check("modes data validates clean", validateModesData().length === 0);
check("validator catches overweight load and short line",
  validateModesData({ loads: [{ id: "x", kg: TRUCK_CAPACITY.maxKg + 1, m3: 1, payEgp: 1, from: "a", to: "b" }] }).length > 0 &&
  validateModesData({ lines: [{ id: "y", fareEgp: 1, capacity: 1, headwayMin: 1, stops: [{ id: "s", x: 0, z: 0 }] }] }).length > 0);
check("validator catches off-network stop and load point",
  validateModesData({ lines: [{ id: "y", fareEgp: 1, capacity: 1, headwayMin: 1, stops: [
    { id: "s1", x: -140, z: -128 }, { id: "s2", x: -39, z: -112.2 }, { id: "s3", x: 21, z: -112.2 }] }] })
    .some(e => /بره شبكة الطرق/.test(e)) &&
  validateModesData({ loads: [{ id: "x", kg: 1, m3: 1, payEgp: 1, from: "a", to: "b",
    fromPoint: { x: 10, z: 10 }, toPoint: { x: 39, z: 67.8 } }] })
    .some(e => /بره شبكة الطرق/.test(e)));

// --- stations/points on the actual network (city plan: 360m, block 60m) ---
check("road centers match city plan grid",
  ROAD_CENTERS.join() === "-180,-120,-60,0,60,120,180");
check("every bus stop on a real sidewalk, clear of intersections",
  BUS_LINES.length >= 3 && BUS_LINES.every(l => l.stops.length >= 4 &&
    l.stops.every(s => onRoadNetwork(s))));
check("corniche line runs east on the z=-120 road south sidewalk",
  BUS_LINES[0].stops.every(s => s.z === -112.2) &&
  BUS_LINES[0].stops.every((s, i, a) => !i || s.x > a[i - 1].x));
check("bus routes are real street distances",
  BUS_LINES.every(l => busRouteMeters(l) >= 200));
check("truck loads fit capacity with on-network points and route+pay",
  TRUCK_LOADS.length >= 4 && TRUCK_LOADS.every(l =>
    l.kg <= TRUCK_CAPACITY.maxKg && l.m3 <= TRUCK_CAPACITY.maxM3 && l.from && l.to && l.payEgp > 0 &&
    onRoadNetwork(l.fromPoint) && onRoadNetwork(l.toPoint) && truckRouteMeters(l) >= 120));
check("onRoadNetwork rejects intersection hearts and building interiors",
  !onRoadNetwork({ x: 7.8, z: 7.8 }) && !onRoadNetwork({ x: 30, z: 30 }) &&
  !onRoadNetwork({ x: 999, z: 0 }) && onRoadNetwork({ x: 21, z: -112.2 }));

// --- prep survey state machine (choice/goal/progress) ---
let prep = sanitizePrep(null);
check("fresh prep has no target and an honest choose-first goal",
  prepTarget(prep) === null && /اختار خط أتوبيس أو حمولة/.test(prepGoalText(prep)));
check("garbage saved prep sanitizes to empty, unknown ids dropped",
  sanitizePrep({ busLineId: "nope", truckLoadId: 7, busDone: { corniche: 2, ghost: 9 },
    prepEarned: "x" }).busLineId === null &&
  sanitizePrep({ busDone: { corniche: 2, ghost: 9 } }).busDone.corniche === 2 &&
  !("ghost" in sanitizePrep({ busDone: { ghost: 9 } }).busDone));
prep = chooseBusLine(prep, "corniche");
check("choosing a line targets its first stop",
  prepTarget(prep).kind === "bus" && prepTarget(prep).index === 0 &&
  prepTarget(prep).x === BUS_LINES[0].stops[0].x);
check("unknown choice rejected", chooseBusLine(prep, "nope") === null &&
  chooseTruckLoad(prep, "nope") === null);
const stop0 = BUS_LINES[0].stops[0];
check("drive-by without stopping does not register",
  !checkPrepArrival(prep, stop0, 3).advanced);
check("stopping far away does not register",
  !checkPrepArrival(prep, { x: stop0.x + 40, z: stop0.z }, 0).advanced);
check("stopping behind a blocker does not register",
  !checkPrepArrival(prep, stop0, 0, { clear: false }).advanced);
let r = checkPrepArrival(prep, stop0, 0);
check("stopping at the stop advances to the next",
  r.advanced && !r.completed && r.state.busStopIdx === 1 && r.target.index === 1);
prep = r.state;
check("re-choosing the running line keeps progress",
  chooseBusLine(prep, "corniche").busStopIdx === 1);
prep = chooseTruckLoad(prep, "vegetables");
check("choosing a load switches active target, bus progress kept",
  prepTarget(prep).kind === "truck" && prep.busStopIdx === 1 &&
  prepTarget(prep).x === TRUCK_LOADS[0].fromPoint.x);
r = checkPrepArrival(prep, TRUCK_LOADS[0].fromPoint, 0);
check("load pickup point advances to dropoff point",
  r.advanced && r.state.truckStage === "dropoff" &&
  r.target.x === TRUCK_LOADS[0].toPoint.x);
prep = r.state;
r = checkPrepArrival(prep, TRUCK_LOADS[0].toPoint, 0);
check("load survey completes with first-time quarter-pay reward",
  r.completed && r.rewardEgp === truckSurveyReward(TRUCK_LOADS[0]) &&
  r.state.truckDone.vegetables === 1 && r.state.prepEarned === r.rewardEgp);
prep = r.state;
check("after load completes, running bus line is target again",
  prepTarget(prep).kind === "bus" && prepTarget(prep).index === 1);
for (let i = 1; i < BUS_LINES[0].stops.length; i++) {
  r = checkPrepArrival(prep, BUS_LINES[0].stops[i], 0); prep = r.state;
}
check("line survey completes stop by stop with first-time reward",
  r.completed && r.rewardEgp === 120 && prep.busDone.corniche === 1 &&
  prepTarget(prep) === null && prepDoneCounts(prep).total === 2);
prep = chooseBusLine(prep, "corniche");
for (const stop of BUS_LINES[0].stops) { r = checkPrepArrival(prep, stop, 0); prep = r.state; }
check("repeat survey progresses but pays nothing (no farming)",
  r.completed && r.rewardEgp === 0 && prep.busDone.corniche === 2);
check("saved prep round-trips through sanitize (choice+progress+done)",
  (() => { const s = sanitizePrep(JSON.parse(JSON.stringify(
      chooseBusLine(prep, "market-shaabi"))));
    return s.busLineId === "market-shaabi" && s.busDone.corniche === 2 &&
      s.truckDone.vegetables === 1 && s.prepEarned > 0; })());

// --- prep progress from real play incl. surveys, never unlocks driving ---
const fresh = prepProgress("bus", {});
check("fresh prep is 0% and not ready", fresh.pct === 0 && !fresh.ready);
const halfway = prepProgress("bus", { trips: 25, rating: 4.6, familyDays: 0, busLinesDone: 2 });
check("prep counts done tasks incl. surveyed lines",
  halfway.doneCount === 3 && halfway.total === 4 && !halfway.ready);
const ready = prepProgress("truck", { trips: 99, money: 9999, familyDays: 9, truckLoadsDone: 2 });
check("prep can complete without claiming driving playable", ready.ready && ready.pct === 100);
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
check("survey chapter needs a real surveyed line/load, goal names it",
  storyState({ trips: 40, day: 9, prepDone: 0 }).index === 4 &&
  /عاين 1 خط\/حمولة/.test(storyState({ trips: 40, day: 9, prepDone: 0 }).goal) &&
  storyState({ trips: 40, day: 9, prepDone: 1 }).index === 5);
check("chapter never regresses below saved chapter",
  storyState({ trips: 0, day: 1 }, 3).index === 3);
check("debts lead the day line", storyState({ trips: 10, day: 3, debts: 700 }).dayLine.includes("متأخرات 700ج"));
check("both gates required: trips alone do not skip days",
  storyState({ trips: 100, day: 1 }).index === 1 &&
  storyState({ trips: 0, day: 30 }).index === 0);
const end = storyState({ trips: 500, day: 60, prepDone: 3 });
check("final chapter has no fake next goal",
  end.index === STORY_CHAPTERS.length - 1 && end.next === null && /آخر فصل/.test(end.goal));
check("finale also gated on surveys",
  storyState({ trips: 500, day: 60, prepDone: 1 }).index === 5);
check("garbage stats fall back to chapter 1",
  storyState({ trips: "x", day: NaN, familyNeed: "y" }).index === 0);

// --- UI wiring / honesty / responsive hooks in index.html ---
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
check("start card has 4 mode cards, bus/truck labelled prep driving",
  (index.match(/class="ya-mode"/g) || []).length === 4 &&
  (index.match(/تحضير — مش قابل للعب لسه/g) || []).length === 2);
check("survey choice offered on start card and phone, driving never claimed",
  index.includes('id="busChoices"') && index.includes('id="truckChoices"') &&
  index.includes('id="busChoicesPhone"') && index.includes('id="truckChoicesPhone"') &&
  index.includes("سواقة الأتوبيس نفسها لسه") && index.includes("سواقة النقل نفسها لسه") &&
  !/اختار الأتوبيس|العب بالأتو|سواقة أتوبيس دلوقتي/.test(index));
check("story is dynamic (title/body/goal spans + module import)",
  index.includes('id="storyTitle"') && index.includes('id="storyGoal"') &&
  index.includes("src/modes/modes-story.mjs") && index.includes("refreshStoryModes()"));
check("phone + pause carry story/modes/prep goal in normal flow",
  index.includes('id="storyApp"') && index.includes('id="modesApp"') &&
  index.includes('id="pauseStory"') && index.includes('id="modesPhoneLines"') &&
  index.includes('id="prepPhoneGoal"'));
check("story + prep progress persisted (chapter, family days, prep state)",
  index.includes("storyChapter: Math.floor(clean(game.storyChapter") &&
  index.includes("storyFamilyDays: Math.floor(clean(game.storyFamilyDays") &&
  index.includes("prep: sanitizePrep(game.prep)") &&
  index.includes("prep: sanitizePrep(save.prep)"));
check("prep arrival wired in loop with stop+clear guards, passenger priority",
  index.includes("checkPrepArrival(game.prep, player.pos, player.speed") &&
  index.includes("!game.passenger") && index.includes("showPrepObjectiveIfIdle()"));
check("station markers are 2 instanced meshes, not per-stop draw calls",
  index.includes("prepPoleMesh") && index.includes("prepSignMesh") &&
  index.includes("refreshPrepMarkers()"));
check("modes grid + choices responsive: auto-fit desktop, 1 column mobile, 48px targets",
  index.includes("grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr))") &&
  index.includes("@media (max-width:640px){.ya-modes{grid-template-columns:1fr}") &&
  index.includes(".ya-mode{background:#ffffff10") && index.includes("overflow-wrap:anywhere") &&
  index.includes(".ya-choices button{width:100%;min-height:48px"));
check("prep bars are labelled progressbars",
  index.includes('aria-label="تقدم تحضير الأتوبيس"') && index.includes('aria-label="تقدم تحضير النقل"'));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
