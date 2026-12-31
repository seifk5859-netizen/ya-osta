// Run: node tests/modes-story.test.mjs  (from repo root)
// Modes honesty (bus/truck driving = prep; surveying a chosen line/load in
// the taxi is playable now, stops/points on the real road network, choice +
// progress + completion saved) + progressive story tied to shift mechanics.
import { readFileSync } from "node:fs";
import { MODES, BUS_LINES, TRUCK_LOADS, TRUCK_CAPACITY, ROAD_CENTERS,
  onRoadNetwork, busRouteMeters, truckRouteMeters, truckSurveyReward,
  validateModesData, prepProgress, sanitizePrep, chooseBusLine,
  chooseTruckLoad, prepTarget, prepGoalText, prepDoneCounts,
  checkPrepArrival, STORY_CHAPTERS, storyState, storyJournal, startTraining,
  cancelTraining, stepTraining, trainingUnlocked, busStopExchange,
  truckDwellSec, chooseGoal, prepStatusText, sanitizeGoalLatch, updateGoalLatch }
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
check("prep counts done tasks incl. surveyed lines, training still owed",
  halfway.doneCount === 3 && halfway.total === 5 && !halfway.ready);
const ready = prepProgress("truck", { trips: 99, money: 9999, familyDays: 9, truckLoadsDone: 2, truckTrainDone: 1 });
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
  /1 معاينة خط\/حمولة\/مسار موتوسيكل/.test(storyState({ trips: 40, day: 9, prepDone: 0 }).goal) &&
  storyState({ trips: 40, day: 9, prepDone: 1 }).index === 5);
check("chapter never regresses below saved chapter",
  storyState({ trips: 0, day: 1 }, 3).index === 3);
check("debts lead the day line", storyState({ trips: 10, day: 3, debts: 700 }).dayLine.includes("متأخرات 700ج"));
check("both gates required: trips alone do not skip days",
  storyState({ trips: 100, day: 1 }).index === 1 &&
  storyState({ trips: 0, day: 30 }).index === 0);
const end = storyState({ trips: 500, day: 60, prepDone: 8, trainDone: 8,
  busLinesDone: 3, truckLoadsDone: 5, busTrainDone: 3, truckTrainDone: 5 });
check("final chapter has no fake next goal",
  end.index === STORY_CHAPTERS.length - 1 && end.next === null && /آخر فصل/.test(end.goal));
check("chapters 9-11 gated per type, progress reported",
  STORY_CHAPTERS.length === 11 &&
  storyState({ trips: 500, day: 60, prepDone: 3, trainDone: 1 }).index === 7 &&
  storyState({ trips: 90, day: 21, prepDone: 4, trainDone: 2,
    busLinesDone: 2, truckLoadsDone: 2, busTrainDone: 1, truckTrainDone: 1 }).index === 8 &&
  storyState({ trips: 90, day: 21, prepDone: 4, trainDone: 2,
    busLinesDone: 2, truckLoadsDone: 2, busTrainDone: 1 }).index === 7);
{
  const mid = storyState({ trips: 70, day: 16, prepDone: 2, trainDone: 1 });
  check("next chapter requirements + progressPct",
    mid.requirements.length > 0 && mid.progressPct > 0 && mid.progressPct < 100 &&
    mid.goal.includes(mid.progressPct + "%"));
}
check("prepProgress nextText names one next step",
  /الخطوة الجاية/.test(prepProgress("bus", {}).nextText) &&
  prepProgress("truck", { trips: 99, money: 9999, familyDays: 9,
    truckLoadsDone: 2, truckTrainDone: 1 }).nextText.includes("اكتمل"));
check("finale also gated on surveys and a finished training shift",
  storyState({ trips: 500, day: 60, prepDone: 1 }).index === 5 &&
  storyState({ trips: 500, day: 60, prepDone: 3, trainDone: 0 }).index === 6 &&
  /تدريب وردية/.test(storyState({ trips: 500, day: 60, prepDone: 3 }).goal));
check("garbage stats fall back to chapter 1",
  storyState({ trips: "x", day: NaN, familyNeed: "y" }).index === 0);

// --- training shift: stage 2 after survey, in the taxi, honest ---
let tr = sanitizePrep({ busDone: { corniche: 1 }, truckDone: { drinks: 1 } });
check("training locked before survey, unlocked after",
  !trainingUnlocked(sanitizePrep(null), "bus", "corniche") &&
  startTraining(sanitizePrep(null), "bus", "corniche") === null &&
  trainingUnlocked(tr, "bus", "corniche") && trainingUnlocked(tr, "truck", "drinks"));
check("saved training without prior survey is rejected as corrupt",
  sanitizePrep({ train: { kind: "bus", id: "corniche", idx: 2 } }).train === null);
tr = startTraining(tr, "bus", "corniche");
check("training target is the line first stop, labelled not-bus-driving",
  prepTarget(tr).training && prepTarget(tr).index === 0 &&
  /مش سواقة أتوبيس/.test(prepTarget(tr).objective));
check("survey arrival does not double-register during training",
  !checkPrepArrival(tr, BUS_LINES[0].stops[0], 0).advanced);
let step = stepTraining(tr, BUS_LINES[0].stops[0], 0, 0.5);
check("dwell accumulates only while stopped at the stop",
  !step.event && step.dwellPct > 0 && step.state.train.dwell === 0.5);
step = stepTraining(step.state, BUS_LINES[0].stops[0], 3, 0.5);
check("moving mid-dwell resets the dwell clock", step.state.train.dwell === 0);
tr = step.state;
for (const stop of BUS_LINES[0].stops) {
  let r; do { r = stepTraining(tr, stop, 0, 0.5); tr = r.state; } while (!r.event);
  step = r;
}
check("bus training completes stop by stop with fares + first-time reward",
  step.completed && step.rewardEgp > 0 && tr.busTrainDone.corniche === 1 &&
  tr.train === null && /سواقة الأتوبيس نفسها لسه/.test(step.message));
check("capacity is a hard cap in stop exchange",
  busStopExchange(BUS_LINES[0], 1, BUS_LINES[0].capacity).board <=
  busStopExchange(BUS_LINES[0], 1, BUS_LINES[0].capacity).alight);
tr = startTraining(tr, "truck", "drinks");
const drinks = TRUCK_LOADS.find(l => l.id === "drinks");
let r2; do { r2 = stepTraining(tr, drinks.fromPoint, 0, 0.5); tr = r2.state; } while (!r2.event);
check("truck training loads after dwell proportional to weight",
  r2.event === "loaded" && truckDwellSec(drinks, "pickup") > truckDwellSec(drinks, "dropoff"));
r2 = stepTraining(tr, { x: 0, z: 0 }, 10, 0.1, { harsh: true }); tr = r2.state;
check("harsh braking damages fragile cargo condition",
  r2.event === "harsh" && tr.train.condition === 92);
do { r2 = stepTraining(tr, drinks.toPoint, 0, 0.5); tr = r2.state; } while (!r2.event);
check("truck training pays half planned fare x condition, first time only",
  r2.completed && r2.rewardEgp === Math.round(drinks.payEgp * 0.5 * 0.92) &&
  tr.truckTrainDone.drinks === 1 && prepDoneCounts(tr).trainTotal === 2);
check("cancel training keeps survey progress",
  cancelTraining(startTraining(tr, "bus", "corniche")).busDone.corniche === 1);

// --- one stable announced goal (live r128/r134) ---
const goalBase = { started: true, fuel: 80, energy: 100, damage: 0,
  gasPoint: { x: 1, z: 1 }, mechanic: { name: "ورشة", x: 2, z: 2 },
  foodGoal: { kind: "food", label: "كشري", x: 3, z: 3 } };
check("minor damage/energy no longer steal the goal",
  chooseGoal({ ...goalBase, damage: 30, energy: 25 }).key === "waiting");
check("fuel goal enters at 15 and holds until above 25 (hysteresis)",
  chooseGoal({ ...goalBase, fuel: 15 }).key === "fuel" &&
  chooseGoal({ ...goalBase, fuel: 20 }, "fuel").key === "fuel" &&
  chooseGoal({ ...goalBase, fuel: 26 }, "fuel").key === "waiting" &&
  chooseGoal({ ...goalBase, fuel: 20 }).key === "waiting");
check("damage goal enters at 60 and holds until below 20",
  chooseGoal({ ...goalBase, damage: 60 }).key === "mechanic" &&
  chooseGoal({ ...goalBase, damage: 30 }, "mechanic").key === "mechanic" &&
  chooseGoal({ ...goalBase, damage: 10 }, "mechanic").key === "waiting");
check("passenger outranks needs, every goal carries a reason",
  chooseGoal({ ...goalBase, fuel: 5, phase: "pickup",
    passenger: { name: "سعاد", dest: "السوق", at: { x: 4, z: 4 } } }).key === "pickup" &&
  [chooseGoal(goalBase), chooseGoal({ ...goalBase, fuel: 5 })]
    .every(g => g.reason.length > 5 && g.objective.length > 5));

// --- UI wiring / honesty / responsive hooks in index.html ---
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
check("start card has 5 mode cards, bus/truck/motorcycle labelled prep driving",
  (index.match(/class="ya-mode"/g) || []).length === 5 &&
  (index.match(/تحضير — مش قابل للعب لسه/g) || []).length === 3);
check("survey choice offered on start card and phone, driving never claimed",
  index.includes('id="busChoices"') && index.includes('id="truckChoices"') &&
  index.includes('id="busChoicesPhone"') && index.includes('id="truckChoicesPhone"') && index.includes('id="motoChoices"') && index.includes('id="motoChoicesPhone"') && index.includes('سواقة الموتوسيكل نفسها لسه') &&
  index.includes("سواقة الأتوبيس نفسها لسه") && index.includes("سواقة النقل نفسها لسه") &&
  !/اختار الأتوبيس|العب بالأتو|سواقة أتوبيس دلوقتي/.test(index));
check("story is dynamic (title/body/goal spans + module import)",
  index.includes('id="storyTitle"') && index.includes('id="storyGoal"') &&
  index.includes("src/modes/modes-story.mjs") && index.includes("refreshStoryModes()"));
check("phone + pause carry story/modes/prep goal in normal flow",
  index.includes('id="storyApp"') && index.includes('id="modesApp"') &&
  index.includes('id="pauseStory"') && index.includes('id="modesPhoneLines"') &&
  // هدف المعاينة في الموبايل هو الخطوة الجاية الواحدة، لا فقرة مكررة تحتها
  index.includes('id="modesNextStepPhone"') &&
  !index.includes('id="prepPhoneGoal"'));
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
check("survey markers follow the active survey only, paused progress stays saved",
  index.includes("game.prep.active !== 'bus'") &&
  index.includes("game.prep.active !== 'truck'") &&
  index.includes("game.motoPrep.active !== 'motorcycle'"));
check("modes grid + choices responsive: auto-fit desktop, 1 column mobile, 48px targets",
  index.includes("grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr))") &&
  index.includes("@media (max-width:640px){.ya-modes{grid-template-columns:1fr}") &&
  index.includes(".ya-mode{background:#ffffff10") && index.includes("overflow-wrap:anywhere") &&
  index.includes(".ya-choices button{width:100%;min-height:48px"));
check("training buttons + loop wired, locked reason announced",
  index.includes("trainPrep(kind, item.id)") && index.includes("stepTraining(game.prep") &&
  index.includes("تدريب الوردية يفتح بعد ما تعاين") &&
  index.includes("مش سواقة ${kind === 'bus' ? 'أتوبيس' : 'نقل'}"));
check("one goal arbiter feeds pill, minimap and objective with switch reason",
  index.includes("chooseGoal({ started: game.started") &&
  index.includes("الهدف اتبدل:") && index.includes("currentGoal.color"));
check("minimap never blocks buttons (pointer-events none, below touch cluster)",
  /#minimap\{[^}]*pointer-events:none;z-index:4/.test(index));
check("charge from zero near taxi, P opens after successful charge",
  index.includes("nearTaxi") && index.includes("دوس P يفتح"));
check("prep bars are labelled progressbars",
  index.includes('aria-label="تقدم تحضير الأتوبيس"') && index.includes('aria-label="تقدم تحضير النقل"') && index.includes('aria-label="تقدم تحضير الموتوسيكل"'));


// r146 survey dwell: host dt requires a fixed stop, movement resets
{
  let dp = chooseBusLine(sanitizePrep(null), "corniche");
  const stop = BUS_LINES[0].stops[0];
  let dr = checkPrepArrival(dp, stop, 0, { dt: 0.5 });
  check("survey dwell accumulates, no instant register",
    !dr.advanced && dr.dwellPct > 0 && dr.state.surveyDwell === 0.5);
  dr = checkPrepArrival(dr.state, stop, 3, { dt: 0.5 });
  check("moving resets survey dwell", !dr.advanced && dr.state.surveyDwell === 0);
  dr = checkPrepArrival(dr.state, stop, 0, { dt: 0.6 });
  dr = checkPrepArrival(dr.state, stop, 0, { dt: 0.6 });
  check("fixed stop 1.2s registers the survey stop", dr.advanced);
}

// --- survey pause/resume: idle goal returns to waiting, progress kept ---
{
  let ps = chooseBusLine(sanitizePrep(null), "corniche");
  ps = checkPrepArrival(ps, BUS_LINES[0].stops[0], 0).state;
  const paused = chooseBusLine(ps, "corniche");
  check("re-pressing running line pauses survey, no target, progress kept",
    paused.active === "none" && prepTarget(paused) === null &&
    paused.busStopIdx === 1 && /واقفة مؤقتًا/.test(prepGoalText(paused)) &&
    /بوابة الشاطئ/.test(prepGoalText(paused)));
  check("paused survey goal falls back to waiting, not prep hijack",
    chooseGoal({ started: true, fuel: 80, energy: 100, damage: 0,
      prepTarget: prepTarget(paused) }).key === "waiting");
  check("paused state round-trips sanitize; none without choice dropped",
    sanitizePrep(JSON.parse(JSON.stringify(paused))).active === "none" &&
    sanitizePrep({ active: "none" }).active === null);
  check("arrival does not register while paused",
    !checkPrepArrival(paused, BUS_LINES[0].stops[1], 0).advanced);
  const resumed = chooseBusLine(paused, "corniche");
  check("re-press resumes at the same stop",
    resumed.active === "bus" && prepTarget(resumed).index === 1);
  let ts = chooseTruckLoad(sanitizePrep(null), "drinks");
  ts = checkPrepArrival(ts, TRUCK_LOADS.find(l => l.id === "drinks").fromPoint, 0).state;
  const tPaused = chooseTruckLoad(ts, "drinks");
  check("truck survey pauses at dropoff stage and resumes there",
    tPaused.active === "none" && /التسليم/.test(prepGoalText(tPaused)) &&
    chooseTruckLoad(tPaused, "drinks").truckStage === "dropoff");
  check("choosing another item while paused activates it",
    chooseTruckLoad(paused, "drinks").active === "truck");
}

// --- story journal + live prep status ---
{
  const j = storyJournal({ trips: 40, day: 9, prepDone: 1 });
  check("journal marks done/current/locked for every chapter",
    j.length === STORY_CHAPTERS.length &&
    j.filter(c => c.state === "done").length === 5 &&
    j[5].state === "current" && j[6].state === "locked");
  check("locked journal hides body and names exact remaining gates",
    j[6].body === "" && j[6].remaining.some(g => g.label === "مشوار" && g.current === 40 && g.target === 60) &&
    j[5].body.length > 20 && j[0].body.length > 20);
  check("journal current matches storyState incl. saved chapter floor",
    storyJournal({ trips: 0, day: 1 }, 3).find(c => c.state === "current").index === 3);
  const earned = sanitizePrep({ prepEarned: 225, trainEarned: 90 });
  check("prep status shows earned allowances (were saved but invisible)",
    /بدلات معاينة 225ج/.test(prepStatusText(earned)) &&
    /بدلات تدريب 90ج/.test(prepStatusText(earned)));
  let live = startTraining(sanitizePrep({ busDone: { corniche: 1 } }), "bus", "corniche");
  live = stepTraining(live, BUS_LINES[0].stops[0], 0, 0.5).state;
  check("live bus training status: stop/aboard/fares/budget",
    /محطة 1\/5/.test(prepStatusText(live)) && /تذاكر 0ج/.test(prepStatusText(live)) &&
    /ميزانية جدول/.test(prepStatusText(live)));
  check("journal + status + pause/resume wired mobile and desktop",
    index.includes('id="journalPhone"') && index.includes('id="journalPause"') &&
    index.includes('id="journalPhoneBtn"') && index.includes('id="journalPauseBtn"') &&
    index.includes("buildJournal('journalPhone', stats)") &&
    index.includes('id="storyBarWrap"') && index.includes('id="storyPhoneBarWrap"') &&
    index.includes('id="storyPauseBarWrap"') && index.includes('id="pauseModes"') &&
    index.includes('id="prepStatusPhone"') && index.includes('id="prepNextPhone"') &&
    index.includes("دوس للإيقاف المؤقت") && index.includes("دوس للاستئناف") &&
    index.includes("prepStatusText(game.prep)") && index.includes("bus.nextText"));
}

// --- r157: motorcycle surveys/trainings count in the story general total ---
{
  check("moto route survey alone opens first-survey chapter",
    storyState({ trips: 40, day: 9, motoRoutesDone: 1 }).index === 5);
  check("moto routes+training alone reach training-shift chapter",
    storyState({ trips: 60, day: 14, motoRoutesDone: 2, motoTrainDone: 1 }).index === 7);
  const motoOnly = storyState({ trips: 500, day: 60, motoRoutesDone: 4, motoTrainDone: 4 });
  check("moto alone stops at training-shift: bus/truck type gates unchanged",
    motoOnly.index === 7 && motoOnly.chapter.title === "وردية التدريب" &&
    /2 خط أتوبيس معاين/.test(motoOnly.goal) && /2 حمولة معاينة/.test(motoOnly.goal) &&
    /1 تدريب خط/.test(motoOnly.goal) && /1 تدريب حمولة/.test(motoOnly.goal));
  check("moto counts add to general prep/train, garbage counts ignored",
    storyState({ trips: 500, day: 60, prepDone: 4, trainDone: 4, motoRoutesDone: 4, motoTrainDone: 4,
      busLinesDone: 2, truckLoadsDone: 2, busTrainDone: 2, truckTrainDone: 2 }).index === 9 &&
    storyState({ trips: 40, day: 9, motoRoutesDone: "x", motoTrainDone: NaN }).index === 4);
  check("chapter texts mention moto route and honest not-driven-yet",
    STORY_CHAPTERS[4].body.includes("مسار موتوسيكل") &&
    STORY_CHAPTERS[5].body.includes("مسار موتوسيكل") &&
    STORY_CHAPTERS[5].body.includes("لسه ما سقتش أي مركبة منهم") &&
    STORY_CHAPTERS[7].body.includes("مسار موتوسيكل") &&
    STORY_CHAPTERS[7].body.includes("لسه ما سقتش أي مركبة منهم"));
  check("host passes moto counts from save, moto goal on start+pause story cards",
    index.includes("const motoRoutesDone = motorcycleDoneCount(game.motoPrep)") &&
    index.includes("const motoTrainDone = motorcycleTrainDoneCount(game.motoPrep)") &&
    index.includes("motoRoutesDone, motoTrainDone") &&
    index.includes("motorcycleTarget(game.motoPrep) || game.motoPrep.active === 'none'") &&
    index.includes("prepGoalText(game.prep) + motoGoal") &&
    index.includes("${prepGoalText(game.prep)}${motoGoal}"));
  check("journal signature includes moto counts, save summary shows trainings",
    index.includes("motoRoutesDone, motoTrainDone].join('|')") &&
    index.includes("تدريبات محفوظة") &&
    index.includes("Object.keys(sv.motoPrep?.trainDone || {})") &&
    index.includes("Object.keys(sv.prep?.busTrainDone || {})") &&
    index.includes("Object.keys(sv.prep?.truckTrainDone || {})"));
}

// --- r159: truck harsh cooldown in pure logic + pause choices + moto threshold ---
{
  let ht = startTraining(sanitizePrep({ truckDone: { drinks: 1 } }), "truck", "drinks");
  let hr; do { hr = stepTraining(ht, drinks.fromPoint, 0, 0.5); ht = hr.state; } while (!hr.event);
  hr = stepTraining(ht, { x: 0, z: 0 }, 10, 0.1, { harsh: true }); ht = hr.state;
  check("first harsh braking after loading damages fragile cargo",
    hr.event === "harsh" && ht.train.condition === 92 && ht.train.harsh === 1);
  hr = stepTraining(ht, { x: 0, z: 0 }, 10, 0.1, { harsh: true }); ht = hr.state;
  check("harsh every frame does not re-damage within 1.5s (pure cooldown, like moto)",
    hr.event === "" && ht.train.condition === 92 && ht.train.harsh === 1);
  hr = stepTraining(ht, { x: 0, z: 0 }, 10, 1.5, { harsh: true }); ht = hr.state;
  check("harsh after the cooldown damages again",
    hr.event === "harsh" && ht.train.condition === 84 && ht.train.harsh === 2);
  check("old save without harshAt sanitizes so first harsh counts",
    sanitizePrep({ truckDone: { drinks: 1 },
      train: { kind: "truck", id: "drinks", idx: 1, condition: 100 } }).train.harshAt === -9);
  check("pause carries the same survey/training choices the next-step text points to",
    index.includes('id="pauseModesChoices"') && index.includes('id="busChoicesPause"') &&
    index.includes('id="truckChoicesPause"') && index.includes('id="motoChoicesPause"') &&
    index.includes("buildPrepChoices('busChoicesPause', 'bus')") &&
    index.includes("buildPrepChoices('truckChoicesPause', 'truck')") &&
    index.includes("buildMotoChoices('motoChoicesPause')") &&
    index.includes("سواقة الأتوبيس والنقل والموتوسيكل نفسها لسه بتتبني</summary>"));
  check("pause choice buttons do not inherit the big amber pause button style",
    index.includes("#pause .ya-choices button{background:#ffffff14") &&
    index.includes(".ya-choices button:disabled{opacity:.65"));
  check("moto harsh threshold matches truck (normal 6m/s2 braking is not harsh)",
    index.includes("harsh: decel > 8.5 && Math.abs(player.speed) > 2 });") &&
    !index.includes("harsh: decel > 6"));
}

// --- r164: same goal key, new objective must not stay stale in the UI ---
{
  const waitAlive = chooseGoal(goalBase);
  const waitDead = chooseGoal({ ...goalBase, phoneDead: true });
  check("phone dying while waiting keeps key but changes objective",
    waitAlive.key === "waiting" && waitDead.key === "waiting" &&
    waitAlive.objective !== waitDead.objective && /موبايلك ميت/.test(waitDead.objective));
  const fuel15 = chooseGoal({ ...goalBase, fuel: 15 });
  const fuel5 = chooseGoal({ ...goalBase, fuel: 5 }, "fuel");
  check("fuel goal objective tracks the dropping percentage under one key",
    fuel15.key === fuel5.key && /15%/.test(fuel15.objective) && /5%/.test(fuel5.objective));
  const prepA = chooseGoal({ ...goalBase, prepTarget: prepTarget(chooseBusLine(sanitizePrep(null), "corniche")) });
  const atStop2 = checkPrepArrival(chooseBusLine(sanitizePrep(null), "corniche"), BUS_LINES[0].stops[0], 0).state;
  const prepB = chooseGoal({ ...goalBase, prepTarget: prepTarget(atStop2) });
  check("next survey stop keeps prep key but changes label/objective/coords",
    prepA.key === "prep" && prepB.key === "prep" &&
    prepA.label !== prepB.label && prepA.objective !== prepB.objective && prepA.x !== prepB.x);
  check("r165 prep objective keeps accept-offer suffix, training does not duplicate it",
    /أو اقبل عرض راكب من الموبايل$/.test(prepA.objective) &&
    (prepA.objective.match(/اقبل عرض/g) || []).length === 1);
  check("host refreshes objective/beacon on goal signature, toasts on key change only",
    index.includes("goalSigShown164") &&
    index.includes("[currentGoal.key, currentGoal.label, currentGoal.objective, currentGoal.x, currentGoal.z]") &&
    index.includes("keyChanged164 && (['pickup','dropoff','offer'].includes(currentGoal.key)") && index.includes("performance.now() - goalToastAt > 3000") &&
    !index.includes("if (currentGoal.key !== goalKeyShown) {"));
}

// --- r166: goal hysteresis latch survives reload / passenger masking ---
{
  const band = { fuel: 20, energy: 30, damage: 30 };
  let latch = updateGoalLatch(null, { fuel: 10, energy: 10, damage: 70 });
  check("latch enters all three needs at entry thresholds",
    latch.fuel && latch.food && latch.mechanic);
  latch = updateGoalLatch(latch, band);
  check("latch holds all three inside the exit bands",
    latch.fuel && latch.food && latch.mechanic);
  const restored = sanitizeGoalLatch(JSON.parse(JSON.stringify(latch)), band);
  check("saved latch round-trips sanitize inside the bands (reload)",
    restored.fuel && restored.food && restored.mechanic);
  check("after reload each band value keeps its announced goal",
    chooseGoal({ ...goalBase, fuel: 20, energy: 100, damage: 0 }, restored).key === "fuel" &&
    chooseGoal({ ...goalBase, fuel: 80, energy: 30, damage: 0 }, restored).key === "food" &&
    chooseGoal({ ...goalBase, fuel: 80, energy: 100, damage: 30 }, restored).key === "mechanic");
  check("passenger masks the latched need, goal resumes after dropoff",
    chooseGoal({ ...goalBase, fuel: 20, phase: "dropoff",
      passenger: { name: "سعاد", dest: "السوق", to: { x: 4, z: 4 } } }, restored).key === "dropoff" &&
    chooseGoal({ ...goalBase, fuel: 20 }, restored).key === "fuel");
  const cleared = updateGoalLatch(restored, { fuel: 26, energy: 30, damage: 30 });
  check("needs latch independently: refuelling past 25 clears fuel only",
    !cleared.fuel && cleared.food && cleared.mechanic &&
    chooseGoal({ ...goalBase, fuel: 26, energy: 30, damage: 0 }, cleared).key === "food");
  check("exit thresholds clear every latch, entry values re-latch",
    (() => { const off = updateGoalLatch(restored, { fuel: 26, energy: 41, damage: 19 });
      const on = updateGoalLatch(off, { fuel: 15, energy: 15, damage: 60 });
      return !off.fuel && !off.food && !off.mechanic && on.fuel && on.food && on.mechanic; })());
  check("corrupt/resolved saved latch never resurrects a finished need",
    (() => { const g = sanitizeGoalLatch({ fuel: "true", food: 1, mechanic: true },
        { fuel: 20, energy: 30, damage: 10 });
      const r = sanitizeGoalLatch(restored, { fuel: 90, energy: 90, damage: 0 });
      return !g.fuel && !g.food && !g.mechanic && !r.fuel && !r.food && !r.mechanic &&
        !sanitizeGoalLatch(null, band).fuel; })());
  check("unchanged latch returns same object (host calls it every frame)",
    updateGoalLatch(restored, band) === restored);
  check("old string prevKey still honoured for existing callers",
    chooseGoal({ ...goalBase, fuel: 20 }, "fuel").key === "fuel");
  check("host restores, persists and feeds the latch (not last-frame key)",
    index.includes("let goalLatch166 = sanitizeGoalLatch(save.goalLatch") &&
    index.includes("goalLatch: sanitizeGoalLatch(goalLatch166") &&
    index.includes("goalLatch166 = updateGoalLatch(goalLatch166") &&
    index.includes("goalLatch166); // r166") &&
    !index.includes("currentGoal?.key || ''"));
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
