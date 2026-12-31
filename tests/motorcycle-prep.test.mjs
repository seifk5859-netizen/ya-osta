// Run: node tests/motorcycle-prep.test.mjs  (from repo root)
// Motorcycle honesty: driving is prep only; surveying a chosen courier
// route in the taxi is the playable preparation, points on the real road
// network, choice + progress + completion saved, reward first time only.
import { onRoadNetwork } from "../src/modes/modes-story.mjs";
import { MOTORCYCLE_MODE, MOTORCYCLE_ROUTES, motorcycleRouteMeters,
  motorcycleSurveyReward, validateMotorcycleData, sanitizeMotorcyclePrep,
  chooseMotorcycleRoute, motorcycleTarget, motorcycleGoalText,
  motorcycleDoneCount, checkMotorcycleArrival, motorcyclePrepProgress }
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
  { trips: 99, rating: 5, familyDays: 9, routesDone: 2 });
check("prep can complete without claiming driving playable",
  ready.ready && ready.pct === 100 && /السواقة نفسها لسه/.test(ready.nextText));
check("prep survives garbage stats",
  motorcyclePrepProgress({ trips: "x", rating: NaN }).pct === 0);
check("nextText names one next step",
  /الخطوة الجاية/.test(motorcyclePrepProgress({}).nextText));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
