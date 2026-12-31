// Run: node tests/motorcycle-prep.test.mjs  (from repo root)
// Motorcycle honesty: driving is prep only; surveying a chosen courier
// route in the taxi is the playable preparation, points on the real road
// network, choice + progress + completion saved, reward first time only.
import { readFileSync } from "node:fs";
import { onRoadNetwork, chooseGoal, sanitizePrep, chooseBusLine,
  startTraining, BUS_LINES, TRUCK_LOADS, prepGoalText }
  from "../src/modes/modes-story.mjs";
import { MOTORCYCLE_MODE, MOTORCYCLE_ROUTES, motorcycleRouteMeters,
  motorcycleSurveyReward, validateMotorcycleData, sanitizeMotorcyclePrep,
  chooseMotorcycleRoute, motorcycleTarget, motorcycleGoalText,
  motorcycleDoneCount, checkMotorcycleArrival, motorcyclePrepProgress,
  motorcycleTrainingUnlocked, startMotorcycleTraining, cancelMotorcycleTraining,
  stepMotorcycleTraining, motorcycleDwellSec, motorcycleTrainBudgetSec,
  motorcycleTrainDoneCount, motorcycleStatusText, modesNextStepText }
  from "../src/modes/motorcycle-prep.mjs";
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

// --- data honesty ---
check("motorcycle is prep, blurb says driving not playable, survey playable",
  MOTORCYCLE_MODE.status === "prep" &&
  /مش قابلة للعب/.test(MOTORCYCLE_MODE.blurb) &&
  /معاينة/.test(MOTORCYCLE_MODE.blurb) &&
  /قابلة للعب دلوقتي/.test(MOTORCYCLE_MODE.blurb));
check("motorcycle data validates clean", validateMotorcycleData().length === 0);
check("validator catches overweight parcel and off-network point",
  validateMotorcycleData([{ id: "x", kg: 99, payEgp: 1, windowMin: 1, from: "a", to: "b",
    fromPoint: { x: -99, z: -112.2 }, toPoint: { x: 81, z: -112.2 } }]).length > 0 &&
  validateMotorcycleData([{ id: "y", kg: 1, payEgp: 1, windowMin: 1, from: "a", to: "b",
    fromPoint: { x: 10, z: 10 }, toPoint: { x: 81, z: -112.2 } }])
    .some(e => /بره شبكة الطرق/.test(e)));
check("every route point on a real sidewalk, route is a real street distance",
  MOTORCYCLE_ROUTES.length >= 4 && MOTORCYCLE_ROUTES.every(r =>
    onRoadNetwork(r.fromPoint) && onRoadNetwork(r.toPoint) &&
    motorcycleRouteMeters(r) >= 150 && r.kg <= 15 && r.payEgp > 0));

// --- survey state machine (choice/goal/progress) ---
let prep = sanitizeMotorcyclePrep(null);
check("fresh prep has no target and an honest choose-first goal",
  motorcycleTarget(prep) === null && /اختار مسار توصيل سريع/.test(motorcycleGoalText(prep)));
check("garbage saved prep sanitizes, unknown ids dropped",
  sanitizeMotorcyclePrep({ routeId: "nope", done: { "docs-corniche": 2, ghost: 9 },
    earned: "x" }).routeId === null &&
  sanitizeMotorcyclePrep({ done: { "docs-corniche": 2, ghost: 9 } }).done["docs-corniche"] === 2 &&
  !("ghost" in sanitizeMotorcyclePrep({ done: { ghost: 9 } }).done));
check("unknown choice rejected", chooseMotorcycleRoute(prep, "nope") === null);
prep = chooseMotorcycleRoute(prep, "medicine-market");
const med = MOTORCYCLE_ROUTES.find(r => r.id === "medicine-market");
check("choosing a route targets pickup, labelled not-motorcycle-driving",
  motorcycleTarget(prep).index === 0 &&
  motorcycleTarget(prep).x === med.fromPoint.x &&
  /مش سواقة موتوسيكل/.test(motorcycleTarget(prep).objective));
check("drive-by / far / blocked stops do not register",
  !checkMotorcycleArrival(prep, med.fromPoint, 3).advanced &&
  !checkMotorcycleArrival(prep, { x: med.fromPoint.x + 40, z: med.fromPoint.z }, 0).advanced &&
  !checkMotorcycleArrival(prep, med.fromPoint, 0, { clear: false }).advanced);
let r = checkMotorcycleArrival(prep, med.fromPoint, 0, { dt: 0.5 });
check("survey dwell accumulates, no instant register",
  !r.advanced && r.dwellPct > 0 && r.state.dwell === 0.5);
r = checkMotorcycleArrival(r.state, med.fromPoint, 3, { dt: 0.5 });
check("moving resets survey dwell", !r.advanced && r.state.dwell === 0);
r = checkMotorcycleArrival(r.state, med.fromPoint, 0, { dt: 0.6 });
r = checkMotorcycleArrival(r.state, med.fromPoint, 0, { dt: 0.6 });
check("fixed stop 1.2s registers pickup, target becomes dropoff",
  r.advanced && r.state.stage === "dropoff" &&
  motorcycleTarget(r.state).x === med.toPoint.x);
prep = r.state;
const paused = chooseMotorcycleRoute(prep, "medicine-market");
check("re-pressing running route pauses, progress kept, no target",
  paused.active === "none" && motorcycleTarget(paused) === null &&
  paused.stage === "dropoff" && /واقفة مؤقتًا/.test(motorcycleGoalText(paused)));
check("arrival does not register while paused",
  !checkMotorcycleArrival(paused, med.toPoint, 0).advanced);
prep = chooseMotorcycleRoute(paused, "medicine-market");
check("re-press resumes at dropoff stage",
  prep.active === "motorcycle" && prep.stage === "dropoff");
r = checkMotorcycleArrival(prep, med.toPoint, 0);
check("route survey completes with first-time quarter-pay reward",
  r.completed && r.rewardEgp === motorcycleSurveyReward(med) &&
  r.state.done["medicine-market"] === 1 && r.state.earned === r.rewardEgp &&
  motorcycleDoneCount(r.state) === 1 &&
  /سواقة الموتوسيكل نفسها لسه/.test(r.message));
prep = chooseMotorcycleRoute(r.state, "medicine-market");
r = checkMotorcycleArrival(prep, med.fromPoint, 0);
r = checkMotorcycleArrival(r.state, med.toPoint, 0);
check("repeat survey progresses but pays nothing (no farming)",
  r.completed && r.rewardEgp === 0 && r.state.done["medicine-market"] === 2);
check("saved prep round-trips through sanitize",
  (() => { const s = sanitizeMotorcyclePrep(JSON.parse(JSON.stringify(
      chooseMotorcycleRoute(r.state, "spare-parts"))));
    return s.routeId === "spare-parts" && s.done["medicine-market"] === 2 &&
      s.earned > 0; })());

// --- prep progress from real play, never unlocks driving ---
const fresh = motorcyclePrepProgress({});
check("fresh motorcycle prep is 0% and not ready", fresh.pct === 0 && !fresh.ready);
const ready = motorcyclePrepProgress(
  { trips: 99, rating: 5, familyDays: 9, routesDone: 2, trainDone: 1 });
check("prep can complete without claiming driving playable",
  ready.ready && ready.pct === 100 && /السواقة نفسها لسه/.test(ready.nextText));
check("prep survives garbage stats",
  motorcyclePrepProgress({ trips: "x", rating: NaN }).pct === 0);
check("nextText names one next step",
  /الخطوة الجاية/.test(motorcyclePrepProgress({}).nextText));
check("prep not ready until a training shift is done too",
  !motorcyclePrepProgress({ trips: 99, rating: 5, familyDays: 9, routesDone: 2 }).ready &&
  ready.total === 5);

// --- training shift: stage 2 after survey, in the taxi, honest ---
let tr = sanitizeMotorcyclePrep({ done: { "medicine-market": 1 } });
check("training locked before survey, unlocked after",
  !motorcycleTrainingUnlocked(sanitizeMotorcyclePrep(null), "medicine-market") &&
  startMotorcycleTraining(sanitizeMotorcyclePrep(null), "medicine-market") === null &&
  motorcycleTrainingUnlocked(tr, "medicine-market"));
check("saved training without prior survey is rejected as corrupt",
  sanitizeMotorcyclePrep({ train: { id: "medicine-market", idx: 1 } }).train === null);
tr = startMotorcycleTraining(tr, "medicine-market");
check("training target is pickup, labelled not-motorcycle-driving, budget shown",
  motorcycleTarget(tr).training && motorcycleTarget(tr).index === 0 &&
  /مش سواقة موتوسيكل/.test(motorcycleTarget(tr).objective) &&
  motorcycleTarget(tr).objective.includes(motorcycleTrainBudgetSec(med) + "ث"));
check("survey arrival does not double-register during training",
  !checkMotorcycleArrival(tr, med.fromPoint, 0).advanced);
let step = stepMotorcycleTraining(tr, med.fromPoint, 0, 0.5);
check("handling dwell accumulates only while stopped at pickup",
  !step.event && step.dwellPct > 0 && step.state.train.dwell === 0.5);
step = stepMotorcycleTraining(step.state, med.fromPoint, 3, 0.5);
check("moving mid-dwell resets the handling clock", step.state.train.dwell === 0);
tr = step.state;
let r3; do { r3 = stepMotorcycleTraining(tr, med.fromPoint, 0, 0.5); tr = r3.state; } while (!r3.event);
check("pickup handling loads the parcel, target becomes dropoff",
  r3.event === "loaded" && motorcycleTarget(tr).index === 1 &&
  motorcycleDwellSec(med, "pickup") > motorcycleDwellSec(med, "dropoff"));
r3 = stepMotorcycleTraining(tr, { x: 0, z: 0 }, 10, 0.1, { harsh: true }); tr = r3.state;
check("harsh braking damages fragile parcel condition",
  r3.event === "harsh" && tr.train.condition === 90);
check("harsh braking counted once per 1.5s, not per frame",
  stepMotorcycleTraining(tr, { x: 0, z: 0 }, 10, 0.016, { harsh: true }).event === "" &&
  stepMotorcycleTraining(tr, { x: 0, z: 0 }, 10, 0.016, { harsh: true }).state.train.condition === 90);
do { r3 = stepMotorcycleTraining(tr, med.toPoint, 0, 0.5); tr = r3.state; } while (!r3.event);
check("training pays half planned fare x condition on time, first time only",
  r3.completed && r3.rewardEgp === Math.round(med.payEgp * 0.5 * 0.9) &&
  tr.trainDone["medicine-market"] === 1 && tr.train === null &&
  motorcycleTrainDoneCount(tr) === 1 && /سواقة الموتوسيكل نفسها لسه/.test(r3.message));
// repeat late: elapsed beyond budget cuts reward, repeat pays nothing anyway
tr = startMotorcycleTraining(tr, "medicine-market");
tr = { ...tr, train: { ...tr.train, elapsed: motorcycleTrainBudgetSec(med) + 30 } };
do { r3 = stepMotorcycleTraining(tr, med.fromPoint, 0, 0.5); tr = r3.state; } while (!r3.event);
do { r3 = stepMotorcycleTraining(tr, med.toPoint, 0, 0.5); tr = r3.state; } while (!r3.event);
check("repeat late training progresses, pays nothing, says late",
  r3.completed && r3.rewardEgp === 0 && /متأخر/.test(r3.message) &&
  tr.trainDone["medicine-market"] === 2);
check("cancel training keeps survey progress; status shows both allowances",
  cancelMotorcycleTraining(startMotorcycleTraining(tr, "medicine-market"))
    .done["medicine-market"] === 1 &&
  /بدلات تدريب موتوسيكل/.test(motorcycleStatusText(tr)));
check("training round-trips through sanitize (save/load)",
  (() => { const live = startMotorcycleTraining(tr, "medicine-market");
    const back = sanitizeMotorcyclePrep(JSON.parse(JSON.stringify(live)));
    return back.train.id === "medicine-market" && back.trainDone["medicine-market"] === 2; })());
check("goal arbiter: moto training goal orange with reason",
  (() => { const g = chooseGoal({ started: true, fuel: 80, energy: 100, damage: 0,
      prepTarget: motorcycleTarget(startMotorcycleTraining(tr, "medicine-market")) });
    return g.key === "training" && g.color === "#ff7043" && g.reason.length > 5; })());

// --- UI wiring mobile + desktop ---
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
check("moto training buttons both surfaces, locked reason announced",
  index.includes("trainMoto(route.id)") && index.includes("motoTrainId") &&
  index.includes("buildMotoChoices('motoChoices')") &&
  index.includes("buildMotoChoices('motoChoicesPhone')") &&
  index.includes("تدريب وردية الموتوسيكل يفتح بعد ما تعاين المسار الأول") &&
  index.includes("مش سواقة موتوسيكل"));
check("moto training loop wired with harsh braking + reward ledger",
  index.includes("stepMotorcycleTraining(game.motoPrep") &&
  index.includes("بدل تدريب وردية موتوسيكل") &&
  index.includes("motorcycleStatusText(game.motoPrep)"));
check("one training at a time across bus/truck/moto",
  index.includes("const swapped = !active && !!game.prep.train;") &&
  index.includes("const swapped = !active && !!game.motoPrep.train;") &&
  index.includes("تدريب واحد بس في المرة") &&
  index.includes("if (game.prep.train && game.motoPrep.train) game.motoPrep = cancelMotorcycleTraining(game.motoPrep);"));

// --- regression: survey buttons threw ReferenceError (bare `active`) ---
check("choosePrep/chooseMoto have no undeclared bare `active` guard",
  !index.includes("if (!active && game.motoPrep.train)") &&
  !index.includes("if (!active && game.prep.train)") &&
  index.includes("ألغيت تدريب وردية الموتوسيكل الجاري") &&
  index.includes("وقّفت معاينة الخط/الحمولة مؤقتًا وتقدمها محفوظ") &&
  index.includes("وقّفت معاينة الموتوسيكل مؤقتًا وتقدمها محفوظ"));
check("survey button of the trained item is disabled with reason, swaps announced",
  index.includes("المعاينة واقفة لحد ما يخلص أو تلغيه من زر التدريب تحت") &&
  index.includes("هيبدّل تدريب الوردية الجاري (هيتلغي)") &&
  index.includes("دوسه يلغي التدريب الجاري"));

// --- one next step across all modes, counts from saved state ---
{
  const freshNext = modesNextStepText(null, null);
  check("next step fresh: choose any survey, counts 0 with totals, honesty kept",
    /اختار أي زر معاينة/.test(freshNext) && freshNext.includes("🚌 0/3") &&
    freshNext.includes("🚚 0/5") && freshNext.includes("🏍️ 0/4") &&
    /سواقة الأتوبيس والنقل والموتوسيكل نفسها لسه بتتبني/.test(freshNext));
  const surveying = modesNextStepText(chooseBusLine(sanitizePrep(null), "corniche"), null);
  check("next step surveying: names the running stop objective",
    /خط الكورنيش/.test(surveying) && /الكورنيش الغربي/.test(surveying));
  const pausedNext = modesNextStepText(
    chooseBusLine(chooseBusLine(sanitizePrep(null), "corniche"), "corniche"), null);
  check("next step paused: resume same button, progress kept",
    /واقفة مؤقتًا/.test(pausedNext) && /للاستئناف/.test(pausedNext));
  const trainable = modesNextStepText(sanitizePrep({ busDone: { corniche: 1 } }), null);
  check("next step after survey: train that line in the taxi",
    /درّب وردية «خط الكورنيش» بالتاكسي/.test(trainable) &&
    trainable.includes("🚌 1/3"));
  const training = modesNextStepText(
    startTraining(sanitizePrep({ busDone: { corniche: 1 } }), "bus", "corniche"), null);
  check("next step training: finish or cancel it, counts show trainings",
    /كمّل تدريب وردية خط الكورنيش الجاري بالتاكسي/.test(training));
  check("next step survives garbage state",
    /اختار أي زر معاينة/.test(modesNextStepText({ busDone: { ghost: 9 } }, "x")));
  check("next step wired start + phone + pause",
    index.includes('id="modesNextStep"') &&
    index.includes('id="modesNextStepPhone"') &&
    index.includes('id="modesNextStepPause"') &&
    index.includes("modesNextStepText(game.prep, game.motoPrep)"));
  // شاشة صغيرة: فعل/عدّ/صدق في 3 سطور أقصر من فقرة r155 (~290 حرفًا)،
  // وكلاس pre-line موصول بالثلاثة، ولا هدف معاينة مكرر تحتها في الموبايل.
  check("next step small-screen: 3 short lines, action first, honesty last",
    freshNext.split("\n").length === 3 && freshNext.length < 260 &&
    freshNext.split("\n")[0].startsWith("👉 خطوتك الجاية:") &&
    /لسه بتتبني/.test(freshNext.split("\n")[2]) &&
    surveying.split("\n").length === 3 && training.split("\n").length === 3);
  check("next step small-screen wired: pre-line class, no duplicated phone goal",
    index.includes(".ya-nextstep{white-space:pre-line") &&
    index.includes('class="ya-nextstep" id="modesNextStep"') &&
    index.includes('class="ya-nextstep" id="modesNextStepPhone"') &&
    index.includes('class="ya-nextstep" id="modesNextStepPause"') &&
    !index.includes('id="prepPhoneGoal"') &&
    index.includes("#start .card{padding:16px 14px}"));
  // اكتمال صادق: الكل اتعاين واتدرّب فلا «اختار اللي ما عاينتوش» الكاذب،
  // وعدّ التدريبات بمقامات زي المعاينات، والسواقة لسه بتتبني.
  const allIds = items => Object.fromEntries(items.map(x => [x.id, 1]));
  const donePrep = sanitizePrep({ busDone: allIds(BUS_LINES),
    truckDone: allIds(TRUCK_LOADS), busTrainDone: allIds(BUS_LINES),
    truckTrainDone: allIds(TRUCK_LOADS) });
  const doneMoto = sanitizeMotorcyclePrep({ done: allIds(MOTORCYCLE_ROUTES),
    trainDone: allIds(MOTORCYCLE_ROUTES) });
  const allDoneNext = modesNextStepText(donePrep, doneMoto);
  check("next step all done: completion declared, no fake un-surveyed choice",
    /خلصت كل معاينات وتدريبات المودات الثلاثة بالتاكسي/.test(allDoneNext) &&
    !/لسه ما عاينتوش/.test(allDoneNext) &&
    allDoneNext.includes("تدريبات 🚌 3/3") &&
    allDoneNext.includes("🚚 5/5") && allDoneNext.includes("🏍️ 4/4") &&
    /سواقة الأتوبيس والنقل والموتوسيكل نفسها لسه بتتبني/.test(allDoneNext) &&
    allDoneNext.split("\n").length === 3);
  check("goal texts all done: completion + honesty, no choose-another loop",
    /خلصت كل معاينات وتدريبات الأتوبيس والنقل بالتاكسي \(8\/8 معاينة و8\/8 تدريب\)/
      .test(prepGoalText(donePrep)) &&
    /سواقتهما نفسها لسه بتتبني/.test(prepGoalText(donePrep)) &&
    /خلصت كل معاينات وتدريبات الموتوسيكل بالتاكسي \(4\/4 معاينة و4\/4 تدريب\)/
      .test(motorcycleGoalText(doneMoto)) &&
    /سواقته نفسها لسه بتتبني/.test(motorcycleGoalText(doneMoto)));
  // عاينت الكل ولسه تدريبات: الهدف يسمي اللي فاضل بالعدد لا اختيار جديد.
  const surveyedPrep = sanitizePrep({ busDone: allIds(BUS_LINES),
    truckDone: allIds(TRUCK_LOADS),
    busTrainDone: { [BUS_LINES[0].id]: 1 } });
  const surveyedMoto = sanitizeMotorcyclePrep({ done: allIds(MOTORCYCLE_ROUTES) });
  check("goal texts surveyed-all: remaining trainings counted, not new survey",
    /عاينت كل الخطوط والحمولات \(8\/8\)/.test(prepGoalText(surveyedPrep)) &&
    /فاضل 7 تدريب وردية بالتاكسي/.test(prepGoalText(surveyedPrep)) &&
    /عاينت كل مسارات الموتوسيكل \(4\/4\)/.test(motorcycleGoalText(surveyedMoto)) &&
    /فاضل 4 تدريب وردية بالتاكسي/.test(motorcycleGoalText(surveyedMoto)));
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
