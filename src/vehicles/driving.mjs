// Vehicle driving model — Tamer slice. Pure, deterministic, no rendering.
// Specs come from data/vehicles.json (single source); this module only steps
// state. Substeps are capped at 60Hz internally; a frame remainder steps
// as-is, so high-refresh hosts stay smooth without interpolation. Physics
// is near-identical across frame rates, not bit-identical.
// Rapier will own collisions later; this is the drivetrain/steering feel layer
// that feeds it (and the fallback if WASM physics is unavailable on Low).

const G = 9.81;
const HP_W = 745.7;
const STEP = 1 / 60;

const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
// Infinity clamps to the bound like any huge finite value (throttle 1e9
// is full throttle, so throttle Infinity must not suddenly be zero);
// only NaN falls back to the low bound.
const clamp = (v, lo, hi) => (v === Infinity ? hi : v === -Infinity ? lo :
  Math.min(hi, Math.max(lo, finite(v, lo))));
const clamp01 = (v) => clamp(v, 0, 1);
// clamp with a non-bound default for missing/NaN, while Infinity still
// clamps to the bound (finite() first would turn Infinity into default).
const clampOr = (v, lo, hi, fallback) =>
  clamp(Number.isFinite(v) || v === Infinity || v === -Infinity ? v : fallback, lo, hi);
// Heading stays in [-PI, PI] forever: circling a block for an hour must not
// grow it to thousands of radians in state, saves, or the render transform.
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Automatic-gear rpm from road speed: rpm is proportional to speed
// within a gear and each gear tops out at the same 4100, so an
// upshift lands at 4100*k/(k+1) (2050/2733/3075/3280), not at idle.
// The old band sawtooth (900 + band*3200) collapsed 4097 -> 997 at
// every 32 km/h boundary on the taxi and cruised 97 km/h at 993 rpm.
// One helper for step and restore so the two cannot drift apart.
const autoSpeedRpm = (frac, gear) => gear > 0 ? 4100 * frac / (gear / 5) : 0;
// Economy shift map with hysteresis (r298). Upshift out of gear k at
// frac (k/5) scaled by a per-gear base that throttle stretches to 1:
// light throttle upshifts early (taxi, no throttle: 24/40/56/70 km/h,
// landing rpm 1538/1695/1784/1804 — bases chosen per gear so the
// 1->2 landing is not lugging at ~1128), full throttle holds every
// gear to its 4100 top (32/64/96/128). Downshift out of gear k at
// 0.82x the upshift point into k at the same throttle, so hovering
// on a boundary cannot hunt (18% speed gap) and flooring it is a
// kickdown (90 km/h full: 5->4; 50 km/h full: down to 2). Gear is
// stateful now: prevGear is sanitized to an integer 1..5 (manual
// 0/-1 or corrupt values restart from 1 and the while loops settle
// on the map in one step — spawn/mode-switch correctness over shift
// animation). This helper only names the target gear; r301 below
// walks toward it one shift at a time with a dwell, because the
// target used to be reached in a single 1/60 step (lift-off at
// 90 km/h: 3rd/4200 rpm -> 5th/2308 in one step, kickdown at
// 50 km/h: 5th -> 2nd instantly).
const AUTO_BASE = [0, 0.75, 0.62, 0.58, 0.55];
const autoUpshiftFrac = (gear, throttle) =>
  (gear / 5) * (AUTO_BASE[gear] + (1 - AUTO_BASE[gear]) * throttle);
function autoGear(frac, throttle, prevGear) {
  let gear = Number.isInteger(prevGear) && prevGear >= 1 && prevGear <= 5
    ? prevGear : 1;
  while (gear < 5 && frac >= autoUpshiftFrac(gear, throttle)) gear++;
  while (gear > 1 && frac < autoUpshiftFrac(gear - 1, throttle) * 0.82) gear--;
  return gear;
}

export function tankLiters(v) {
  return Math.max(1, finite(v.spec.physics.tank_liters, 45));
}

export function createVehicle(classSpec, fuelSpec, opts = {}) {
  if (!classSpec?.physics || !classSpec?.body) throw new Error("classSpec from data/vehicles.json required");
  opts = opts ?? {};
  const v = {
    spec: classSpec,
    // A partial fuelSpec (economy passes only the fields it knows) must
    // default each missing factor to 1, not to the clamp floor: missing
    // price_factor used to price fuel at 0.1x and power at 0.5x.
    fuelSpec: {
      power_factor: clampOr(fuelSpec?.power_factor, 0.5, 1.2, 1),
      engine_wear: clampOr(fuelSpec?.engine_wear, 0.5, 2, 1),
      price_factor: clampOr(fuelSpec?.price_factor, 0.1, 3, 1),
    },
    x: finite(opts.x), z: finite(opts.z),
    heading: finite(opts.heading), // radians, 0 = +Z, grows toward +X
    speed: 0, // m/s, signed
    steer: 0, // -1..1 smoothed
    gear: 1, rpm: 900, engineLoad: 0,
    shiftWaitS: 0, // r301 dwell before the next automatic shift
    shiftTarget: 0, // r301 latched multi-shift target, 0 = none
    creepRamp: 0, // r312 idle-creep engagement ramp 0..1
    creepShow: 0, // smoothed creep slip for rpm/load display 0..1
    droopS: 0, // engagement-droop timer, seconds left (display only)
    revDroopS: 0, // reverse-engagement droop timer (display only)
    clutchSlip: 0, // manual clutch slip share 0..1 (cost + dashboard)
    reverseEngaged: false, // powered reverse latch for rpm/load floor
    fuelLiters: 0,
    odometerM: Math.max(0, finite(opts.odometerM, 0)),
    engineTempC: clampOr(opts.engineTempC, 40, 130, 70),
    wear: clamp01(opts.wear ?? 0),
    // Passengers / cargo / delivery box. A loaded microbus or truck is a
    // different vehicle: slower off the line, longer to stop, thirstier.
    loadKg: clamp(opts.loadKg, 0, classSpec.physics.mass_kg),
    skidding: false,
    overheated: false,
    // Measured motion for body roll/pitch, passenger sway, grip load
    // and tyre-scrub audio: signed, refreshed every substep below.
    accel: 0, yawRate: 0, lateralAccel: 0,
  };
  v.fuelLiters = clampOr(opts.fuelLiters, 0, tankLiters(v), 20);
  v.overheated = v.engineTempC > 115;
  v.heading = wrapAngle(v.heading);
  if (v.fuelLiters <= 0) v.rpm = 0;
  return v;
}

export function setLoad(v, kg) {
  // A missing/corrupt load (undefined/NaN from the economy slice) keeps
  // the current load instead of silently unloading every passenger;
  // Infinity still means max load, a finite value still sets it.
  v.loadKg = clampOr(kg, 0, v.spec.physics.mass_kg, v.loadKg);
  return v;
}

// Refuel at a station. Cost uses the fuel's price_factor against the base
// price the economy passes in, so gas stays cheaper per fill than petrol92.
export function refuel(v, liters, basePricePerLiter = 0) {
  const room = Math.max(0, tankLiters(v) - v.fuelLiters);
  const addedLiters = clamp(liters, 0, room); // "fill it up" may pass Infinity
  v.fuelLiters += addedLiters;
  // Refuelling a dead car restarts the dashboard/audio contract at once:
  // rpm must not stay 0 with fuel in the tank until the next step.
  if (v.fuelLiters > 0 && v.rpm === 0) {
    v.rpm = 900;
    // A restart inherits no stale creep display: refuelling a
    // car that ran dry holding a grade on creep otherwise
    // read ~1097 rpm / 0.28 on the brake until it decayed.
    v.creepShow = 0; v.engineLoad = 0; v.droopS = 0; v.revDroopS = 0;
    v.clutchSlip = 0;
  }
  const cost = addedLiters * Math.max(0, finite(basePricePerLiter, 0)) *
    clamp(v.fuelSpec.price_factor, 0.1, 3);
  return { addedLiters, cost };
}

// Save/restore for persistence. A corrupted save must never spawn a NaN car:
// every field is sanitized and clamped on the way back in.
export function serializeVehicle(v) {
  return {
    x: v.x, z: v.z, heading: v.heading, speed: v.speed, steer: v.steer,
    fuelLiters: v.fuelLiters, odometerM: v.odometerM,
    engineTempC: v.engineTempC, wear: v.wear, loadKg: v.loadKg,
  };
}

export function restoreVehicle(classSpec, fuelSpec, save = {}) {
  const v = createVehicle(classSpec, fuelSpec, save ?? {});
  // Same fuel-scaled top speed the step enforces: clamping a gas restore
  // to the petrol top speed let it spawn at 160 km/h and drop to 144 in
  // the first step.
  const topMs = (classSpec.physics.top_speed_kmh / 3.6) *
    clamp(v.fuelSpec.power_factor, 0.5, 1.05);
  v.speed = clampOr(save?.speed, -4.2, topMs, 0);
  v.steer = clampOr(save?.steer, -1, 1, 0);
  v.heading = wrapAngle(v.heading);
  // Dashboard/audio must agree with the restored state before the first
  // step: reversing shows gear -1, a hot engine shows overheated.
  v.overheated = v.engineTempC > 115;
  const frac = clamp01(Math.max(v.speed, 0) / topMs);
  // Restore assumes cruise (zero throttle map from gear 1): the taxi
  // reads gear 2/2050 at 32 km/h, gear 4/2050 at 64, gear 5/2460 at
  // 96, 3280 at 128 and the 4100 top at 160 — not idle, not a
  // wrapped band, and not the old equal-fifths gear.
  v.gear = v.speed < -0.1 ? -1 : autoGear(frac, 0, 1);
  // A restored reversing car is in gear too: rpm follows reverse speed
  // (same floor the step applies), not idle at -15 km/h.
  const revBand = clamp01(-v.speed / 4.2);
  // A restored car already rolling backwards is assumed to be in
  // powered reverse (same assumption as gear -1 above), so the
  // rpm/load floor below applies until it stops.
  v.reverseEngaged = v.speed < -0.1;
  v.rpm = v.fuelLiters > 0
    ? Math.round(Math.max(900,
        v.speed > 0 ? autoSpeedRpm(frac, v.gear) : 0,
        900 + revBand * 1400)) : 0;
  return v;
}

// What the dashboard / HUD reads, in one place. rpm and
// engineLoad ride here too (this slice): creep slip already
// floored both for audio (grade hold ~1100/0.28, settled flat
// creep ~909/0.01, firm brake hold a declared 900/0), but
// dashboard() carried neither, so a HUD load gauge had no
// contract to read and would have had to reach into raw state
// — where a dead engine can still hold a stale load and a
// corrupt value reads NaN. Same sanitizing as engineAudio:
// empty tank reads 0/0 whatever state says, load clamps to
// 0..1, and a corrupt rpm falls back to idle with fuel aboard
// (the step rewrites it next substep) instead of NaN. Display
// only: physics, fuel, heat and wear read none of this back.
// Still open on the host side: no HUD gauge paints it yet,
// and the HUD still paints R from the speed sign, not gear.
export function dashboard(v) {
  const alive = v.fuelLiters > 0;
  return {
    speedKmh: Math.round(v.speed * 3.6),
    gear: v.gear,
    rpm: alive ? Math.round(clampOr(v.rpm, 0, 8000, 900)) : 0,
    engineLoad: alive ? clamp01(v.engineLoad) : 0,
    clutchSlip: alive ? clamp01(v.clutchSlip) : 0,
    fuelFraction: clamp01(v.fuelLiters / tankLiters(v)),
    engineTempC: Math.round(v.engineTempC),
    overheated: v.overheated,
    skidding: v.skidding,
    odometerKm: v.odometerM / 1000,
  };
}

// Contract for Touha's continuous engine audio: audio.setEngine(rpm, load).
export function engineAudio(v) {
  return v.fuelLiters > 0
    ? { rpm: v.rpm, load: clamp01(v.engineLoad) }
    : { rpm: 0, load: 0 }; // dead engine: no rpm, no load
}

// r313: auto-hold for the automatic. The host's brake key is also
// reverse intent at a standstill (S at speed <= 0.35 m/s drives
// backwards), so before this there was no way to hold D stopped at
// a light or a passenger except the handbrake — holding S to stop
// backed the car up the moment it crossed 0.35, and releasing it
// let r308 idle creep pull away. This pure latch reads the pedals
// the host already has. A brake press while rolling either way
// (|speed| > 0.05) arms it — a slow queue inch or an arrested
// rollback brakes and holds instead of reversing at an invisible
// 0.35 threshold — and while armed the host brakes, never
// reverses, until |speed| <= 0.35 engages the hold, which then
// persists after the pedal is released. Gas alone pulls away,
// but only with fuel to drive on (canDrive): an empty tank keeps
// the hold instead of rolling back unbrakeable. One fresh S
// press after a release is reverse intent, exactly as S from
// rest has always read in this host — a double-press rule would
// be undiscoverable, and the stopping press itself can never
// convert because it is not a fresh press. Gas+brake keeps the
// hold (brake wins, r256).
// Handbrake/manual/corrupt speed cancel, but a cancel while S
// stays held sets inhibit until the pedal is released, so the
// same stopping press can never convert into reverse on the
// level-based host gate. Speed alone never cancels an engaged
// hold (pushed/shunted: the host brakes at 1.0 and keeps
// braking). A brake press from true rest never arms, so
// reversing from a standstill is exactly as before.
export function nextAutoHold(state = {}, input = {}) {
  input = input ?? {};
  const brake = !!input.brake, gas = !!input.gas;
  const canDrive = input.canDrive !== false;
  const speed = input.speed;
  let hold = state?.hold === true, armed = state?.armed === true;
  let reverseArm = state?.reverseArm === true;
  let inhibit = state?.inhibit === true;
  const brakeWas = state?.brakeWas === true;
  if (!brake) inhibit = false;
  if (input.manual || input.handbrake || !Number.isFinite(speed)) {
    // Any S press that starts (or continues) under manual/handbrake
    // is a brake press: inhibit reverse until it is released, so
    // switching back to auto with S still held cannot convert the
    // same press into reverse.
    if (brake) inhibit = true;
    hold = false; armed = false; reverseArm = false;
  } else if (gas && !brake && canDrive) {
    hold = false; armed = false; reverseArm = false;
  } else if (brake && !brakeWas) {
    if (hold && !gas && canDrive && Math.abs(speed) <= 0.35) {
      hold = false; reverseArm = false; // fresh S at rest = reverse
      // While rolling (shunted/pushed) a fresh S is a brake press:
      // the hold stays and the host keeps braking, so the press
      // can never convert into reverse as speed crosses 0.35.
    } else if (!hold) {
      armed = Math.abs(speed) > 0.05;
      if (armed) inhibit = false;
    }
  } else if (!brake) {
    armed = false; // hold itself persists across the release
  }
  if (brake && armed && Math.abs(speed) <= 0.35) {
    hold = true; armed = false;
  }
  return { hold, armed, reverseArm, inhibit, brakeWas: brake };
}

function substep(v, input, dt) {
  const p = v.spec.physics;
  // Powered pedals need fuel; the raw pedals still brake against the
  // direction of travel with a dead engine. Before, reverse was not
  // fuel-gated at all: an empty tank reversed to -15 km/h at rpm 0.
  const rawThrottle = clamp01(input.throttle);
  const rawReverse = clamp01(input.reverse);
  const throttle = v.fuelLiters > 0 ? rawThrottle : 0;
  const brake = clamp01(input.brake);
  const reverse = v.fuelLiters > 0 ? rawReverse : 0;
  const handbrake = !!input.handbrake;

  // Steering: less lock at speed, smoothed toward the driver's input.
  const startSpeed = v.speed;
  const speedAbs = Math.abs(v.speed);
  const maxSteerRad = 0.55 / (1 + speedAbs * 0.06); // ~31deg parking, ~7deg highway
  const targetSteer = clampOr(input.steer, -1, 1, 0);
  v.steer += clamp(targetSteer - v.steer, -3.2 * dt, 3.2 * dt);
  const steerRad = v.steer * maxSteerRad;

  // Engine force from power, capped by tyre grip; overheating and wear cut
  // power. Load (passengers/cargo) is real mass in every term below.
  v.overheated = v.engineTempC > 115;
  const effMass = p.mass_kg + v.loadKg;
  // One power factor for every pedal drive path: reverse used to ignore
  // fuel, heat and wear, so an overheated worn engine reversed at full
  // power while forward drive was cut to 45%. Idle creep is the exception
  // below: its governor divides by the fuel factor instead.
  // Heat derate is graduated, not the overheated flag's switch
  // (this slice): pedal power used to halve-plus in one substep
  // at temp > 115, so a full-throttle launch read 9.73 km/h
  // after 1 s starting at 114.5C but 4.24 starting at 115C,
  // 93.7 vs 56.4 after 10 s, and throttle 0.6 on an 8% grade
  // climbed to 28.3 km/h from 114C yet sat pinned at 0 from
  // 114.5C, cooking hotter with no airflow — half a degree
  // decided whether the car could move at all. Creep health
  // below already bites continuously from 110C; pedal power
  // now does the same, linearly to the old 0.45 floor at
  // 130C: the factor itself is 1 at/below 110C and 0.45
  // at/above 130C exactly as before, trajectories that cross
  // the band derate and recover gradually instead of
  // switching, and start-temperature sweeps are monotonic. The
  // overheated flag stays the > 115 dashboard warning; it no
  // longer switches the drivetrain. NaN temp sanitizes to
  // healthy, +Inf to the floor, matching creepHealth.
  const heatFactor = 1 - 0.55 *
    clamp((clampOr(v.engineTempC, 40, 130, 90) - 110) / 20, 0, 1);
  const powerFactors = clamp(v.fuelSpec.power_factor, 0.5, 1.2) *
    heatFactor * (1 - v.wear * 0.25);
  const powerW = p.power_hp * HP_W * powerFactors;
  const gripAccel = p.grip * G;
  const brakeMps2 = p.brake_mps2 * (p.mass_kg / effMass);
  // Brake priority: drive force scales down with the brake pedal, both
  // pedals together cancel drive (they brake to a hold instead), and a
  // handbrake at a standstill holds against the throttle. Before, full
  // brake + full throttle crept 6.8 m in 180 s because drive accel was
  // added after the brake decel every substep. Load/heat/fuel/wear below
  // still count the raw pedals: revving against a held brake is real work.
  const bothPedals = rawThrottle > 0 && rawReverse > 0;
  const driveScale = bothPedals || (handbrake && speedAbs < 0.15) ? 0 : 1 - brake;
  const driveThrottle = throttle * driveScale;
  const driveReverse = reverse * driveScale;
  let accel = 0;
  let pedalAccel = 0; // pedal drive intent, for the creep floor below
  // Launch is torque/gearing limited, not tyre-grip limited: capping at
  // grip alone launched the 110hp taxi 0-60 km/h in 3.0s and the hero
  // microbus in 3.9s. Cap by power-to-weight (loaded mass included),
  // scaled by throttle and the same fuel/heat/wear factors as powerW.
  // Computed outside the drive branch: the held-stall slip below
  // reads the would-be pedal torque when a brake blocks the drive.
  const hpPerTon = p.power_hp / (effMass / 1000);
  // Floor is first-gear torque, not power-to-weight: at 1.2 a loaded
  // bus/truck could not climb even a 10% grade (net accel ~0 after
  // slope + rolling resistance) and sat there revving forever.
  // Documented limit (review seq219): a loaded heavy vehicle holds
  // its place on a 20% grade at full throttle but does not climb it
  // from a standstill — steep ramps need momentum. Raising the floor
  // enough to climb 20% would make loaded buses launch like cars.
  const launchCap = clamp(0.8 + hpPerTon * 0.023, 1.8, 3.2) * powerFactors;
  // Manual clutch slip (this slice): pedal drive used to ignore
  // the engaged gear entirely, so launching in 5th pulled
  // exactly like 1st (taxi 0-60 in 6.25 s in every gear, 8%
  // grade climbed in 5th like 1st) and the gear lever was a
  // speed cap, not a gearbox. Wheel torque scales with the
  // gear ratio, and this model's gear tops are equal fifths
  // of top speed (autoSpeedRpm), so the ratio against 1st is
  // 1/gear at rest. The clutch slips the difference away
  // until road speed implies ~2200 rpm in that gear (lockup),
  // where the factor reaches 1 and a rolling gear pulls at
  // full calibrated power — top speed in 5th does not move.
  // No stall is added: r156 removed the waiting-in-1st trap
  // on purpose, so a 5th-gear launch on the flat still moves,
  // just weakly, and an 8% grade from rest in 5th cannot be
  // climbed until the driver downshifts. 1st is the calibrated
  // launch (factor 1, no slip share); neutral, reverse or a
  // corrupt gear in manual drives nothing forward, however
  // the pedal is pressed (the host already
  // gates this; the model contract now says it too). Reverse
  // keeps its single ratio, unchanged. The slip share feeds
  // the same fuel/heat/wear cost channels as converter stall
  // below and rides the dashboard contract; the host does not
  // paint it yet, and still overrides manual rpm (the flare
  // below is in the model contract; the host needle is not).
  const manualGear = input.manual && Number.isInteger(v.gear) &&
      v.gear >= 1 && v.gear <= 5 ? v.gear : 0;
  const manualTopMs = (p.top_speed_kmh / 3.6) *
    clamp(v.fuelSpec.power_factor, 0.5, 1.05);
  const impliedManualRpm = manualGear &&
      Number.isFinite(manualTopMs) && manualTopMs > 0
    ? autoSpeedRpm(clamp01(Math.max(v.speed, 0) / manualTopMs),
        manualGear)
    : 0;
  const clutchLockup = clamp01(impliedManualRpm / 2200);
  const manualDriveFactor = !input.manual ? 1
    : manualGear
      ? 1 / manualGear + (1 - 1 / manualGear) * clutchLockup
      : 0; // neutral, reverse or corrupt gear: no forward drive
  const clutchSlip = manualGear > 1
    ? (1 - clutchLockup) * (1 - 1 / manualGear) * throttle : 0;
  v.clutchSlip = clutchSlip;
  if (driveThrottle > 0) {
    pedalAccel = Math.min((driveThrottle * powerW) / (effMass * Math.max(v.speed, 4)),
      driveThrottle * launchCap, gripAccel * 0.75) *
      manualDriveFactor;
    // Drive torque acts whatever the sign of speed (this slice):
    // throttle while rolling back used to add no drive accel and
    // instead read as an opposing brake below at full brake-pedal
    // strength (throttle * brakeMps2), so a 0.02 pedal pinned a
    // healthy taxi on a 6% grade and 0.03 pinned a sick one
    // (130C+wear1) on 5%, grades creep alone rolls back on at
    // -9.52/-9.10 km/h — a whisper of gas held the car like a
    // brake pedal. Now the pedal's own torque is the whole
    // arresting force, counted once: light pedals roll back
    // where their torque cannot hold, firm pedals still stop
    // the rollback and pull away. Its size still counts against
    // the creep floor below, so a firm pedal gets no idle-torque
    // top-up. Reverse while rolling forward stays a brake: in
    // the host S is the brake pedal, W never was.
    accel += pedalAccel;
  }
  // Reverse drive only at or below zero: at speed <= 0.5 it
  // stacked on the opposing-pedal
  // braking below, so full reverse while creeping forward at
  // 0.5 m/s decelerated at 9.82 m/s2 — past the 8.34 grip limit and
  // harder than the brake pedal alone (7.62). The unified brake
  // stops the creep at exactly 0 and reverse engages next substep.
  if (driveReverse > 0 && v.speed <= 0) {
    // Reverse gearing tapers into its -4.2 m/s cap over the last
    // 1.0 m/s instead of pulling flat 2.2 m/s2 into the clamp:
    // full reverse hit the cap at accel -2.07 and stopped dead
    // the next substep (measured jerk 90 m/s3, a body-pitch snap).
    // Drive fades (smoothstep, so entering the band has no jerk
    // kink either) to rolling-resistance balance near -4.06 m/s;
    // launch and parking-speed reverse below -3.2 are unchanged.
    // The -4.2 clamp below stays as the hard cap (slope etc.).
    const taperT = clamp((4.2 + v.speed) / 1.0, 0, 1);
    const taper = taperT * taperT * (3 - 2 * taperT);
    accel -= Math.min(driveReverse * 2.2 * taper * (p.mass_kg / effMass) * powerFactors,
      gripAccel * 0.4);
  }
  // r308: idle creep, automatic only. r306 faded engine braking to
  // zero at the 900 idle but left no torque there, so an automatic
  // in D with every pedal released sat at exactly 0 forever (and
  // rolled back on a 2% grade) — a torque converter at idle pulls.
  // Creep targets the 1st-gear idle speed implied by the same
  // autoSpeedRpm the dashboard uses (900 rpm = frac 900/20500 of
  // top speed: taxi ~7.0 km/h, microbus ~5.7) and fades linearly
  // to zero there, capped at 0.38 m/s2 (mass ratio on the
  // proportional term only since r317, see below), so
  // breakaway past static rolling resistance (0.12, r281) is a
  // gentle ~0.26 net and equilibrium against rolling resistance
  // sits just under idle speed. Handbrake cancels it outright;
  // brake/reverse fade it by force (below); throttle keeps it
  // as a drive floor (below).
  // Manual, neutral/corrupt gear and an
  // empty tank never creep (a manual at idle is the clutch's
  // business, declared open with stall). Gear 1, plus the slow
  // rollback band below: lifting off in a higher gear coasts down
  // through the r306 fade and creep takes over only once the box
  // is back in 1st. Rolling backward in D the box stays in 1st
  // (below), so the band is gated on speed itself, not the gear:
  // creep fades out across it instead of cliffing off at
  // -0.1 m/s (see the fade below). From rest it
  // holds a grade up to ~5% together with
  // static rolling capture (0.38+0.12 against slope accel), and
  // a steeper grade still rolls back. The flat settle-to-stop
  // below must not zero creep's first substeps (net ~0.26 m/s2
  // reaches only 0.004 m/s in 1/60 s, under its 0.08 band). A corrupt
  // top speed fails closed to no creep, like r306's fade. Still
  // open: no reverse creep (the host's brake pedal is reverse
  // intent in auto, so R-at-idle has no pedal state to read), no
  // per-class idle/converter factors, no stall/clutch model.
  // input.creepHold is the host's pedestrian hold: the ped
  // throttle cut (r213) reads here as a released pedal, so
  // without the flag creep would push the car at the walker the
  // cut is protecting — the host passes creepHold while its ped
  // scale is under 1, and the ped sims in the tests mirror that.
  const creepTopMs = (p.top_speed_kmh / 3.6) *
    clamp(v.fuelSpec.power_factor, 0.5, 1.05);
  const creepTargetMs = Number.isFinite(creepTopMs) && creepTopMs > 0
    ? creepTopMs * (900 / 20500) : 0;
  // Rollback band: with every pedal released the box is in D
  // 1st, not R (below), so the converter still pulls forward
  // while the car rolls back slowly. Creep stays active down
  // to -1.0 m/s and fades
  // to zero across the band (below); past that a rollback is
  // gravity's and the brake pedal's business, as before.
  // Converter stall outlives the creep drive: creepActive is
  // the pedal-free state (settle gate below), stallActive is
  // the slip cost/display share and the creep-floor gate. Touching the throttle used to kill
  // both, so holding 5% on a light pedal (throttle 0.05-0.2,
  // car still stationary) read load 0.05-0.2 under the creep
  // hold's 0.28 and burned/wore less than creep — the pedal
  // unloaded the engine while the turbine still stalled.
  // Slip now persists under throttle below the creep target
  // and the pedal's own cost adds on top, so stall work is
  // monotonic in throttle while stalled. The drive side of
  // that inversion is fixed at the creep floor below.
  // Epsilon pedals fade stall by force, not by zero/nonzero
  // (this slice): brake 0.001 used to cut creep whole, so a
  // healthy taxi holding 5% on creep rolled back -9.38 km/h
  // in 10 s for touching the brake, flat creep 5.89 -> 0, and
  // reverse 0.001 rolled it -13.34 — pressing a pedal was
  // worse than not pressing it until brake ~0.05. The brake
  // is friction opposing the net applied force (holding
  // block below): creep torque, slip cost and the engagement
  // ramp fade linearly with brake force while brake friction
  // replaces the torque 1:1, reaching
  // zero at brake force = the 0.38 creep cap (brake ~0.05),
  // so a firm brake hold keeps its declared zero slip cost
  // and a light one no longer unloads the converter for
  // free (throttle 0.15 + brake 0.001 on 5% read load 0.15
  // under the creep hold's 0.28). Reverse is opposite drive
  // selection, not friction: engaging reverse displaces the
  // forward converter torque, quadratically in reverse drive
  // force so an epsilon press is a near-no-op (zero slope at
  // zero) yet displacement completes by reverse force
  // 0.055 m/s2 (pedal ~0.025), before reverse drive alone
  // breaks static capture — reverse 0.02/0.04 still hold at
  // exactly 0 on the flat (r281 test), reverse 0.06 still
  // breaks away, and a firm reverse is unchanged.
  // Handbrake/creepHold/manual still cut
  // stall whole — switches, not proportional pedals.
  // No reverse pedal means no reverse force even when corrupt
  // temp/wear make powerFactors NaN (0 * NaN would zero the
  // scale and kill healthy-sanitized creep); a pressed reverse
  // with corrupt power displaces creep fully, fail-closed.
  const reverseForce = driveReverse === 0 ? 0 : Math.min(
    finite(driveReverse * 2.2 * (p.mass_kg / effMass) * powerFactors,
      gripAccel * 0.4),
    gripAccel * 0.4);
  const reverseScale = clamp01(1 - (reverseForce / 0.055) ** 2);
  const brakeScale = clamp01(1 - brake * brakeMps2 / 0.38);
  const stallScale = reverseScale * brakeScale;
  const stallActive = !input.manual && !input.creepHold &&
    (v.gear === 1 || v.gear === -1) && v.speed > -1.0 &&
    v.fuelLiters > 0 &&
    reverseScale > 0 && !handbrake &&
    v.speed < creepTargetMs;
  const creepActive = stallActive && rawThrottle === 0;
  // Slope first (moved up from below): the creep ramp reads it.
  const grade = clampOr(input.grade, -0.35, 0.35, 0);
  const slopeAccel = -(G * grade) / Math.sqrt(1 + grade * grade);
  // r313: creep engagement ramp. Pedestrian detection in the host
  // runs after stepVehicle, so on the first frame at rest with a
  // walker ahead, creepHold is not set yet and full creep torque
  // leaked one frame of motion toward the walker. The drive
  // portion of creep now ramps in over 0.3 s (converter fill):
  // on the flat the first frame's 0.021 m/s2 sits under static
  // rolling capture (0.12), so the car stays at exactly 0 for
  // ~6 frames, long enough for detection to set creepHold. The
  // portion that merely cancels an uphill slope is instant, or
  // a 3-5% grade would roll the car back through the fade band
  // during the ramp and creep might never recover (the r308
  // rollback defect; the band now ends at -1.0 m/s). Ramp resets whenever creep is
  // inactive, so every release from brake/auto-hold/ped-hold
  // re-engages gently; a corrupt ramp sanitizes to 0.
  const rampPrev = Number.isFinite(v.creepRamp)
    ? clamp(v.creepRamp, 0, 1) : 0;
  // Reset, not decay: a one-frame ped-hold flicker must not leave
  // most of the ramp armed for the release frame. Throttle
  // stall keeps the ramp (converter already filled), so
  // releasing a light pedal back to creep re-holds at once
  // instead of dipping through the ramp on the grade. The
  // ramp is also capped at stallScale: a brake/reverse press
  // disengages the converter in proportion to its force, so
  // releasing a light brake re-ramps from that share instead
  // of leaking full creep on the release frame, and a firm
  // brake (stallScale 0) resets it exactly as before.
  v.creepRamp = stallActive
    ? Math.min(stallScale, rampPrev + dt / 0.3) : 0;
  // Engagement droop (this slice): engaging D loads the engine
  // before the idle governor catches up, so a real box dips
  // 50-150 rpm for a few tenths, then idle-up takes over. Here
  // the climb used to be monotonic from exactly 900 (brake or
  // handbrake release on the flat: 900 -> 924 at 0.3 s -> 1036
  // at 3 s, never a dip), so the needle and the audio never
  // said the converter had just taken the load. The droop
  // timer starts only on a fresh engagement — ramp was 0, no
  // pedal pressed, near rest, and stallScale > 0 so easing the
  // throttle off under a firm brake cannot spend it while the
  // declared plain-idle brake hold is still on — and runs
  // 0.45 s. A light-brake release does not retrigger it: the
  // ramp is already part-filled there (brake 0.02 holds ramp
  // ~0.6 and rpm ~968), the converter never disengaged. Any
  // pedal press cancels it whole: the governor is no longer
  // the thing holding rpm. Amplitude and shape at the rpm
  // floor below; display/audio only, no physics reads it.
  const droopPrev = clampOr(v.droopS, 0, 0.45, 0);
  v.droopS = rawThrottle > 0 || rawReverse > 0 ? 0
    : stallActive && rampPrev === 0 && stallScale > 0 &&
        v.speed >= -0.1 && v.speed < 0.5 ? 0.45
    : Math.max(0, droopPrev - dt);
  // Reverse-engagement droop (this slice): selecting R loads
  // the engine exactly as selecting D does, but the S pedal
  // used to jump rpm straight to its floor in one substep
  // (S 0.02 -> 928, S 0.05 -> 970, never a dip), so parking
  // sounded like a rev, not an engagement. The host's S is
  // brake and reverse in one pedal, so the engagement edge
  // is the reverse latch below still being clear when the
  // pedal lands near rest: rolling forward, S is braking
  // and no droop starts; already reversing, the latch is
  // set and re-pressing does not retrigger. Releasing S or
  // touching the throttle cancels it whole (converter
  // unloaded / governor no longer holding rpm), and a firm
  // press fades it out at the rpm calc, where the pedal
  // owns rpm just as a throttle launch owns D's. Manual
  // stays out: its reverse engagement is clutch slip,
  // still declared open. Display/audio only.
  const revDroopPrev = clampOr(v.revDroopS, 0, 0.45, 0);
  v.revDroopS = rawReverse === 0 || rawThrottle > 0 || input.manual ||
      v.fuelLiters <= 0 ? 0
    : v.reverseEngaged !== true && v.speed >= -0.1 && v.speed < 0.5
      ? 0.45
    : Math.max(0, revDroopPrev - dt);
  // Converter slip share for the heat/wear/fuel cost below;
  // 0 whenever stall is inactive or a firm brake/reverse has
  // faded it whole (firm brake hold costs idle only).
  let creepSlip = 0;
  if (stallActive) {
    // r317: the mass ratio sits on the proportional term only, not
    // on the 0.38 cap. Scaled whole, a loaded taxi (+500 kg) rolled
    // back to -9.84 km/h on a 5% grade and a loaded microbus
    // (+1000 kg) to -3.46 km/h on 4%, where both unloaded cars
    // hold to 5% — releasing the brake in D on a bridge ramp with
    // passengers aboard backed the car into whoever was behind. An
    // idle governor raises idle torque to hold its rpm under load,
    // so the cap is the governor's accel limit, not a fixed force
    // divided by mass; load still creeps slower on the flat (the
    // proportional term reaches rolling-resistance balance sooner).
    // Declared, measured in review: within the load clamp (loadKg
    // <= class mass) realistic load no longer moves the rollback
    // limit at all — a taxi at max load still holds 5%, a microbus
    // at max load only sags -0.19 km/h there.
    //
    // Fuel compensation (this slice): the creep target scales
    // with power_factor, so weak fuel shrank the proportional
    // term's error signal and starved creep back into rollback —
    // pf 0.5, taxi +500 kg on 5%: -9.03 km/h; microbus +1000 kg
    // on 5%: -8.97; pf 0.65 microbus loaded: -8.19 — while pf>=0.8
    // held. An idle governor opens the throttle to hold idle rpm
    // on weak fuel too, so the proportional term divides by the
    // clamped power factor (floored at the 0.5 clamp, never a
    // reduction above 1) and reaches the same 0.38 cap; the cap
    // itself does not move, so 6% still rolls back and flat creep
    // on pf 0.5 still settles slower than on pf 1 (lower target).
    // Not a naive cap-times-power-factor, which would roll back
    // even unloaded.
    //
    // Heat/wear, both directions (this slice): creep used to
    // ignore them entirely — a 130C engine and a wear-1 engine
    // crept exactly like a healthy one (flat 5.889 km/h at 10 s, held
    // 5%), and holding 5% on creep for 120 s cost no heat, no
    // wear and no fuel beyond brake-hold idle. Now creep
    // strength scales by creepHealth below: heat bites
    // continuously from 110C (no cliff at the 115C overheated
    // flag) to 0.65 at 130C, wear to 0.75 at wear 1 — the
    // same 0.25 wear cut as pedal power, gentler than the
    // 0.45 overheated pedal factor because the governor is
    // already working to hold idle. So a hot (120C) or worn
    // car holds 4% but rolls back on 5% (-4.87 / -8.33 km/h
    // in 10 s; wear does not cool off), 130C sags -0.14 km/h
    // on 4% then recovers as it cools, and hot+worn sags
    // -0.46 km/h on 4% and rolls on 5%: the brake pedal is
    // how you wait on a grade in a sick car. The other
    // direction is creepSlip:
    // converter torque (creepFull share of the cap) times
    // slip speed (target minus road speed, share of target)
    // — ~1 holding a grade at rest, ~0.04 settled on the
    // flat. Slip heats the engine (target +16C at full
    // slip: a 5% creep hold warms 90->106C where a brake
    // hold stays at 90, but creep alone stays under the
    // 110C health onset, so it never weakens itself),
    // wears it at 0.35 of the full-throttle rate, and the
    // governor burns up to 2.5x idle fuel. Still no separate
    // converter-temp/ATF damage model, and creepHold with a
    // walker behind still
    // cuts rollback resistance — declared open. Also open,
    // measured in review: 130C+wear1 rolls fully even on
    // 4% (-6.24 km/h at 10 s, past the fade band, no
    // recovery); wear is the slow self-weakening heat is
    // not — ~47 min holding 5% on creep wears 0.116 and
    // the car starts rolling back; and brake-hold in D is
    // charged zero slip cost though the converter stalls
    // the same — a gameplay incentive to use the brake,
    // not converter physics.
    //
    // Rollback fade (this slice): creep used to switch off whole
    // at the -0.1 m/s gear flip, an accel cliff of the full
    // creepFull in one substep — visible as the kink in the old
    // loaded-microbus 4% curve, near-flat at ~-0.36 km/h until
    // ~6.8 s, then breaking downward once the crossing killed
    // creep. The fade is 1 at/above -0.1 m/s and 0 at -1.0 m/s,
    // so disengagement is continuous and a steep-grade rollback
    // still escapes, just without the cliff.
    const rollbackFade = v.speed >= -0.1 ? 1
      : clamp((v.speed + 1.0) / 0.9, 0, 1);
    // NaN temp/wear sanitize to healthy; +Inf clamps to sickest.
    const creepHealth = (1 - 0.35 *
        clamp((clampOr(v.engineTempC, 40, 130, 90) - 110) / 20, 0, 1)) *
      (1 - clamp01(v.wear) * 0.25);
    const creepFull = Math.min(0.38,
      0.45 * (creepTargetMs - v.speed) * (p.mass_kg / effMass) /
        clamp(v.fuelSpec.power_factor, 0.5, 1)) * rollbackFade *
      creepHealth;
    creepSlip = clamp01(creepFull / 0.38) *
      clamp01((creepTargetMs - v.speed) / creepTargetMs) *
      stallScale;
    // Total drive (creep + gravity) ramps, capped at full creep:
    // uphill the slope-cancel portion is instant, downhill creep
    // backs off so gravity does not stack past the idle target.
    // Creep floor under a light pedal (this slice): idle
    // converter torque does not vanish when the throttle is
    // touched, but pedal drive alone at throttle 0.03-0.08
    // launched weaker than creep, so on the flat the car went
    // 5.89 km/h pedal-free yet 0 / 0.76 / 3.81 km/h at
    // throttle 0.03 / 0.05 / 0.08 (10 s) — pressing the gas
    // slowed the car until ~0.1. Drive is now at least the
    // creep drive while stalled: only the shortfall under
    // pedalAccel is added, so total drive is
    // max(pedal, creep) at speed >= 0, monotonic in throttle,
    // and a firm pedal is bit-identical to before. Rolling
    // back in the fade band pedalAccel is real drive torque
    // now (above) and still counts against the top-up, so
    // total forward torque stays max(pedal, creep), counted
    // once — the grade pin this comment used to declare open
    // (opposing-brake pin holding a sick car on 5% at
    // throttle 0.03) is the slice that removed that brake.
    // Handbrake/creepHold/manual still cut stall whole above,
    // so the floor never pushes against a pedestrian hold.
    // Brake/reverse cap the whole drive (slope portion
    // included) at stallScale of full creep: a firm brake
    // gets no rollback creep (gate test below), and on a
    // grade the brake friction below replaces the faded
    // creep torque 1:1, so net holding never dips under
    // the pedal-free value as the brake press grows.
    const creepDrive = clamp(v.creepRamp * creepFull - slopeAccel,
      0, creepFull * stallScale);
    accel += Math.max(0, creepDrive - pedalAccel);
  }
  // Held stall (this slice): throttle against held wheels is
  // converter stall too, but handbrake/brake cut creepSlip
  // whole, so revving against the handbrake at throttle 0.15
  // for 120 s read load 0.15, heated 90->95C, wore 0.0022
  // and burned 0.028 L — a third of the wear and none of
  // the heat of the same pedal on a 5% creep hold
  // (0.28 / 111C / 0.0072 / 0.058 L), and full throttle
  // against either brake cost exactly a free rev. The
  // slip share is the would-be pedal torque over the 0.38
  // creep cap, so it is continuous in the pedal (epsilon
  // throttle, epsilon slip), saturates near throttle 0.14
  // on the taxi, and at/above that a held stall costs
  // what creep-plus-pedal costs. It scales by how much
  // brake is holding (handbrake/both-pedals whole, brake
  // pedal by its press) and fades out by the creep target
  // speed, so a dragging launch stops stalling as it
  // rolls. Pedal-free brake/handbrake hold stays the
  // declared zero-slip incentive above; manual stays out
  // (clutch slip is its own declared-open model). One
  // converter, one slip: stallSlip takes the max with
  // creepSlip, never the sum, and feeds the same display,
  // fuel, heat and wear channels below.
  const heldFactor = handbrake || bothPedals ? 1 : brake;
  let heldSlip = 0;
  if (!input.manual && heldFactor > 0 && (throttle > 0 || reverse > 0)) {
    const fwdTorque = throttle > 0 ? Math.min(
      (throttle * powerW) / (effMass * Math.max(v.speed, 4)),
      throttle * launchCap, gripAccel * 0.75) : 0;
    const revTorque = reverse > 0 ? Math.min(
      reverse * 2.2 * (p.mass_kg / effMass) * powerFactors,
      gripAccel * 0.4) : 0;
    heldSlip = clamp01(Math.max(fwdTorque, revTorque) / 0.38) *
      heldFactor *
      clamp01(1 - speedAbs / Math.max(creepTargetMs, 0.15));
  }
  const stallSlip = Math.max(creepSlip, heldSlip);
  // One slip cost, whichever coupling is slipping: converter
  // stall (auto) or clutch slip (manual, above), never both.
  const slipCost = Math.max(stallSlip, clutchSlip);
  // Opposing S/reverse brakes first, then drives: S at speed is how a
  // player stops. Throttle while rolling backwards is drive torque
  // only (above), never a brake. That braking is applied once, below, together
  // with the brake pedal and handbrake — see the unified brake there.
  // Slope (bridge ramps, garage exits): grade is rise/run, + = uphill in the
  // direction of travel. A held brake holds the car on the slope instead of
  // creeping; with no brake and no throttle, idle creep holds up to
  // ~5% from rest and a steeper grade rolls back through the fade.
  // (grade/slopeAccel are computed above the r308 creep block, r312.)
  // Holding force at a standstill is proportional, not a 0.3 threshold:
  // a light brake or the handbrake alone must hold the car on a slope it
  // can overpower, and only creep (reduced) on one it cannot. Before,
  // brake 0.2 rolled away at -1.55 m/s and handbrake crept forever.
  const holdCap = brake * brakeMps2 + (handbrake ? 0.7 * brakeMps2 : 0) +
    (bothPedals ? brakeMps2 : 0);
  const holding = driveThrottle === 0 && driveReverse === 0 && speedAbs < 0.15 && holdCap > 0;
  // holdCap > 0 matters: on the flat slopeAccel is 0, so a zero
  // holdCap "held" and zeroed accel below — which silently killed
  // r308 idle creep at rest (and any other no-pedal force).
  // brakeHolds compares holdCap with the net applied force
  // (creep top-up plus slope), not the slope alone: on the
  // flat any epsilon brake "held" against slope 0 and zeroed
  // creep whole, the flat half of the epsilon defect. With
  // no creep applied is the slope alone, as before.
  const brakeHolds = driveThrottle === 0 && driveReverse === 0 && speedAbs < 0.15 &&
    holdCap > 0 && holdCap >= Math.abs(accel + slopeAccel);
  if (holding) {
    // One holding force, counted once: the brake/handbrake decel below is
    // suppressed this substep so an insufficient brake still creeps.
    // Brake friction opposes the net applied force (creep top-up
    // plus slope, this slice), not the slope alone: creep torque
    // no longer vanishes under an epsilon brake, so on the flat
    // the brake must oppose creep itself, and on a grade creep
    // and brake together hold what neither holds alone, with no
    // force counted twice. With no creep (manual/handbrake/
    // creepHold) applied is the slope alone, exactly as before.
    const applied = accel + slopeAccel;
    accel = applied -
      Math.sign(applied) * Math.min(holdCap, Math.abs(applied));
    if (brakeHolds) v.speed = 0;
  } else {
    accel += slopeAccel;
  }
  // Drag + rolling resistance. Rolling resistance is friction, not a
  // force that vanishes at a standstill: sign(speed)*0.12 was 0 at
  // speed 0, so a tiny throttle (drive accel under 0.12, which the
  // pedestrian throttle scale passes through on its gradual return)
  // launched the car one substep, rolling resistance then pushed it
  // back across zero, and it jittered around 0 for as long as the
  // pedal was held (taxi throttle 0.02: 399 sign changes in 10 s).
  // Static capture: near zero, an applied accel the tyres can hold
  // (<= 0.12) holds the car at exactly 0; stronger applied accel
  // breaks away with the same net it has once rolling, so sustained
  // launches and grade climbs are unchanged. A grade under ~1.2%
  // no longer creeps from rest, matching what rolling resistance
  // already did to a moving car. Friction always opposes the actual
  // motion while moving, and the applied force only at exactly 0.
  const ROLL = 0.12;
  accel -= 0.00035 * v.speed * speedAbs;
  if (brakeHolds) {
    accel = 0;
    v.speed = 0;
  } else if (v.speed === 0) {
    accel = Math.abs(accel) <= ROLL ? 0 : accel - Math.sign(accel) * ROLL;
  } else if (Math.abs(v.speed) <= 0.002 /* ROLL * max substep, fixed so a shrinking frame step cannot strand a crossing outside the band */ && Math.abs(accel) <= ROLL) {
    accel = 0;
    v.speed = 0;
  } else {
    accel -= Math.sign(v.speed) * ROLL;
  }
  v.speed += accel * dt;
  // One braking force, never stacked: brake pedal, opposing pedal,
  // handbrake and engine braking all act through the same tyres, so
  // the strongest system wins. Stacking them stopped the taxi from
  // 72 km/h in 13.0 m (reverse+brake) or 15.3 m (brake+handbrake)
  // instead of 25.8 m — decel past the grip limit. Engine braking
  // used to live in accel above and switch off the moment any brake
  // or opposing pedal was touched, so a light brake (0.05) from
  // 100 km/h stopped in 622 m, longer than lifting off entirely
  // (472 m): pressing the brake made stopping worse. As one of the
  // max() systems it can only help a light pedal and never adds to a
  // full one. It works in reverse too — lifting off reverse used to
  // roll 71.6 m from -15 km/h with no engine braking at all — and
  // load scales it like the brake pedal: same engine, more mass. A
  // drive pedal in the direction of travel fades it out by
  // pedal force/position (throttle forward, reverse backward,
  // below); a dead engine has none and coasts
  // longer. Applied after integrating accel, so a brake stronger
  // than the drive force holds the car at exactly 0 instead of
  // creeping one substep of drive accel per frame, and it brakes
  // all the way to a stop, never pushing the car backwards.
  // r303: engine braking reads the gear actually engaged (the one
  // from the end of last substep; the map below may shift later in
  // this one, a 1/60 s lag no driver can feel). It used to be one
  // speed-only rate, so lifting off at 60 km/h in manual 2nd and
  // 5th both reached 35.1 km/h after 10 s — downshifting for a
  // descent did nothing. Lower gear = more engine rpm per road
  // speed = stronger braking; neutral (manual 0) disconnects the
  // engine and coasts on drag/rolling alone, reverse sits near
  // 1st but gentler for its low speeds. A corrupt gear (2.5/NaN)
  // brakes as neutral rather than guessing a gear, and reverse
  // while rolling forward contributes nothing. Rolling backward
  // in D 1st keeps the same 1.2 rate, now read as converter
  // drag against the backward turbine, not reverse gear: the
  // box never selected R on a gravity rollback (below), and
  // dropping the rate would have sent a 6% rollback from
  // -9.52 km/h toward the -15.12 cap like a manual in 1st.
  // Manual 1st rolling backward still contributes nothing
  // (clutch/host territory, declared open). The 1.4 cap binds
  // only above
  // ~97 km/h in 1st (base there is 0.79), so 1st/2nd stay
  // distinct at town speeds: at 60 the rates are 1.05/0.88/0.67/
  // 0.50/0.35 before the mass ratio and the r306 idle fade below.
  // Still open: no per-class (diesel/motorcycle) factors, no
  // clutch input, and the economy auto still upshifts on lift-off
  // so the strong end shows mainly in manual/downshift use.
  const ENGINE_BRAKE_GEAR = [0, 1.8, 1.5, 1.15, 0.85, 0.6];
  const gearFactor = startSpeed > 0 &&
      Number.isInteger(v.gear) && v.gear >= 1 && v.gear <= 5
    ? ENGINE_BRAKE_GEAR[v.gear]
    : startSpeed < 0 && (v.gear === -1 ||
        (!input.manual && v.gear === 1)) ? 1.2 : 0;
  // r306: engine braking fades out near idle. r303's gear factors
  // never faded, so manual 1st lifted off at 30 km/h still reached
  // 3.5 km/h after 10 s — the engine dragged the car far below its
  // own idle speed (7 km/h in 1st on the taxi) with no clutch to
  // disconnect it. Implied rpm comes from road speed and the
  // engaged gear, the same autoSpeedRpm the dashboard uses, before
  // its 900 floor: full braking at 1600+, smoothstep to zero at
  // the 900 idle, where the idle governor holds net torque ~0.
  // No floor under the fade: any positive floor drags the car
  // below idle again, which is the defect. Rolling resistance
  // (0.12) and drag still stop a manual car; idle creep for the
  // automatic landed in r308 (above), stall is still open.
  // Reverse has no gear top in
  // the table, so its implied rpm uses 1st's rpm-per-speed scaled
  // by its 1.2 factor (taxi: 2306 at the -15 km/h cap, fade from
  // ~10.4 down to ~5.9 km/h). A corrupt top speed fails closed to
  // no engine braking rather than NaN physics. The fade multiplies
  // inside the 1.4 cap, so a loaded car leaves saturation first
  // and the load penalty returns gradually instead of both cars
  // sitting at 1.4*fade. Still open: one 900/1600 band and gear
  // factors for every class (diesel idle/redline and motorcycle
  // differ), no clutch input, no lockup factor for the auto.
  const brakeTopMs = (p.top_speed_kmh / 3.6) *
    clamp(v.fuelSpec.power_factor, 0.5, 1.05);
  const impliedRpm = gearFactor === 0 ||
      !(Number.isFinite(brakeTopMs) && brakeTopMs > 0) ? 0
    : startSpeed > 0
      ? autoSpeedRpm(clamp01(speedAbs / brakeTopMs), v.gear)
      : speedAbs * 3.6 * (4100 / (p.top_speed_kmh / 5)) * 1.2;
  const fadeT = clamp01((impliedRpm - 900) / 700);
  const idleFade = fadeT * fadeT * (3 - 2 * fadeT);
  // Reverse fades engine braking by reverseScale instead of
  // switching it off whole: reverse 0.001 on a 6% grade rolled
  // back -12.14 km/h against -9.52 pedal-free, almost all of
  // it lost engine braking, not reverse torque. A firm reverse
  // (reverseScale 0) is unchanged.
  // Throttle now fades forward engine braking the same way
  // (this slice): it used to switch off whole at any nonzero
  // pedal, so manual 2nd lifted off at 60 km/h reached 27.5
  // after 10 s but throttle 0.001 reached 52.7 — a whisper of
  // gas cancelled ~0.88 m/s2 of engine braking for ~0.003 of
  // drive, and on a 6% descent in 2nd at 30 the car held to
  // 27.0 pedal-free yet ran to 37.9 in 5 s on throttle 0.001.
  // Pumping loss dies as the throttle plate opens, so the
  // fade is linear in pedal position and completes at
  // throttle 0.1: epsilon keeps 99% of the braking, 0.01
  // keeps 90%, half at 0.05, and throttle >= 0.1 is
  // bit-identical to before, so cruise/full-throttle
  // calibration does not move. Net engine torque (pedalAccel
  // minus faded braking) is continuous at zero pedal and
  // monotonic in throttle. Still open: one 0.1 completion
  // point for every gear/class, no rpm-dependent torque
  // curve, and the flat brake hold-threshold cliff.
  const throttleScale = clamp01(1 - rawThrottle / 0.1);
  const engineBrake = v.fuelLiters > 0 && speedAbs > 0.5 &&
    (startSpeed > 0 || startSpeed < 0)
    ? Math.min(1.4, Math.min(0.9, 0.25 + speedAbs * 0.02) *
        gearFactor * idleFade * (p.mass_kg / effMass)) *
      (startSpeed < 0 ? reverseScale : throttleScale) : 0;
  // No throttle-alone term here: W while rolling back is drive
  // torque only (above), never a brake pedal — see the grade-pin
  // fix there. Both pedals together still brake to a hold in
  // either direction (review catch: without this, W+S rolling
  // back ran away to the -4.2 cap, drive cancelled and nothing
  // braking); that is the S pedal braking, not W.
  const brakePedal = Math.max(brake,
    rawReverse > 0 && startSpeed > 0 ? rawReverse : 0,
    bothPedals ? 1 : 0,
    handbrake ? 0.7 : 0);
  const brakeRate = Math.max(brakePedal * brakeMps2, engineBrake);
  if (brakeRate > 0 && v.speed !== 0 && !holding) {
    const decel = brakeRate * dt;
    v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), decel);
  }
  const topMs = (p.top_speed_kmh / 3.6) * clamp(v.fuelSpec.power_factor, 0.5, 1.05);
  v.speed = clamp(v.speed, -4.2, topMs); // reverse capped ~15 km/h
  // Settle to a stop on the flat (or under a held brake) — never on a slope,
  // where settling would cancel the rollback the player should feel.
  if (driveThrottle === 0 && driveReverse === 0 && !creepActive &&
      Math.abs(v.speed) < 0.08 &&
      (Math.abs(grade) < 0.01 || brakeHolds)) v.speed = 0;

  // Bicycle model yaw, with lateral grip limit -> skid + speed scrub.
  // Handbrake breaks the rear loose: same steering, much more rotation.
  const yawBoost = handbrake && speedAbs > 3 ? 1.7 : 1;
  const yawRate = ((v.speed / v.spec.body.wheelbase_m) * Math.tan(steerRad)) * yawBoost;
  const lateral = Math.abs(yawRate * v.speed);
  v.skidding = lateral > gripAccel || (handbrake && speedAbs > 3);
  // A handbrake drift is rotation past the grip limit, so its yaw cap is
  // higher; capping it at grip would make the handbrake do nothing at speed.
  const yawCap = gripAccel * (handbrake && speedAbs > 3 ? 1.8 : 1);
  const yawApplied = lateral > yawCap ? Math.sign(yawRate) * (yawCap / Math.max(speedAbs, 0.1)) : yawRate;
  v.heading = wrapAngle(v.heading + yawApplied * dt);
  if (v.skidding && !handbrake) v.speed *= 1 - 0.35 * dt;
  // Actual signed accel (drive + brake + drag + skid scrub), not the
  // pedal state: body pitch, passenger sway and grip load read this.
  v.accel = clamp((v.speed - startSpeed) / dt, -12, 8);
  v.yawRate = yawApplied;
  v.lateralAccel = yawApplied * v.speed;

  v.x += Math.sin(v.heading) * v.speed * dt;
  v.z += Math.cos(v.heading) * v.speed * dt;
  const dist = Math.abs(v.speed) * dt;
  v.odometerM += dist;

  // Fuel: ~8 L/100km for the taxi at cruise, scaled by mass and load.
  // Reverse burns fuel too (load counts at half throttle).
  const load = Math.max(throttle, reverse * 0.5);
  // Audio/dashboard load is not the pedal alone in reverse: the host
  // tapers automatic-reverse input to hold -2.67 m/s, so pedal load
  // collapsed 0.47 -> 0.03 and rpm 2206 -> 978 at settle — idle sound
  // while reversing 9.6 km/h. Floor both by reverse speed (gear -1
  // below -0.1 m/s in this model; manual host overrides rpm anyway):
  // settle reads load ~0.32, rpm ~1790, decaying smoothly on release
  // instead of cliffing when the taper reaches exactly 0. Fuel, heat
  // and wear below keep the pedal load — no invented consumption.
  // The reverse-speed floor is for powered reverse, not for any
  // backward motion: it read rpm 2300 / load 0.5 pedal-free when
  // gravity rolled the car back down a 10% grade in D (1781/0.32
  // at 6%, 2216/0.47 at 8%) — full reverse revs with no reverse
  // selected, and the same in manual 1st. Latch engagement on the
  // reverse pedal itself and clear it once the car stops rolling
  // back, so a powered reverse still decays smoothly through the
  // host taper and on release (r292), while a gravity rollback
  // reads idle plus whatever creep slip is really there. Display
  // The same latch now names the gear below: -1 only while
  // powered reverse is engaged, 1st in D on a gravity rollback.
  // Manual clutch slip is modelled at the drive term above
  // and flares rpm at the rpm calc below; the host still
  // overrides manual rpm, so its needle does not show it.
  if (reverse > 0) v.reverseEngaged = true;
  else if (v.speed >= -0.1) v.reverseEngaged = false;
  const revBand = v.reverseEngaged === true
    ? clamp01(-v.speed / 4.2) : 0;
  // Creep slip shows in rpm/engineLoad (audio, and now the
  // dashboard() contract a HUD load gauge can read):
  // holding 5% on creep for 120 s heated 90->106C, wore 0.005
  // and burned 2.5x idle fuel, yet rpm sat at exactly 900 and
  // engineLoad at 0 — idle sound while the turbine stalled
  // at idle pump speed. The governor opens the throttle
  // under that load and raises its idle-up target, so load
  // adds creepShow*0.28 and rpm (below) floors at
  // 900+creepShow*200 (upper-end idle-up, for legibility):
  // a grade hold reads ~1100 rpm / 0.28, settled flat creep
  // (slip ~0.04) reads ~909 / 0.01, barely off idle. Slip
  // saturates, so 3%, 4% and 5% holds all read the same
  // 1100/0.28 — the gauge cannot tell grades apart. Scaled by creepRamp and
  // smoothed with a ~1.2 s lag (v.creepShow): instantaneous
  // slip is ~1 both holding a grade and in the first second
  // of a flat brake release, so unsmoothed the needle would
  // jump to the grade-hold reading on every release and
  // cliff back to idle the substep the brake is pressed.
  // The lag reads sustained slip: a flat release peaks
  // part-way and settles near idle, a grade hold climbs to
  // the full reading over seconds, and pressing the brake
  // decays back instead of cliffing. Display/audio only:
  // fuel, heat and wear below
  // keep the pedal load plus their own slip terms — feeding
  // this floor back into them would double-count the slip.
  // Still open: a pedal-free brake hold in D reads plain
  // 900/0 though its converter stalls the same — the same
  // declared incentive-not-physics as its zero slip cost
  // above; the decay into it (and into manual) is an
  // audible unloading transition, not converter physics.
  // Throttle against a held brake is not pedal-free: the
  // held stall above feeds this same smoothed floor (no
  // creepRamp factor — the lag alone keeps it from
  // jumping), so a light pedal against the handbrake
  // climbs to the same 1100/0.28 a grade hold reads.
  // Engagement droop (this slice, timer above) subtracts
  // from that floor at the rpm calc below.
  const creepShowPrev = clampOr(v.creepShow, 0, 1, 0);
  v.creepShow = creepShowPrev +
    (Math.max(creepSlip * v.creepRamp, heldSlip) - creepShowPrev) *
    (dt / (dt + 1.2));
  const creepShow = v.creepShow;
  // A dead engine has no load either: an empty tank rolling
  // back read load 0.13 at rpm 0 through the revBand floor.
  v.engineLoad = v.fuelLiters > 0
    ? Math.max(load, revBand * 0.5, creepShow * 0.28) : 0;
  const litersPerMeter = (0.000035 + load * 0.00011) * (effMass / 1250);
  // Idling burns fuel too (~0.6 L/h for the taxi): sitting in a jam with the
  // engine on is not free, and an empty tank stops the clock entirely.
  // Governor fuel: holding a grade on creep is idle work, up to
  // 2.5x idle burn at full converter slip (pedal-free brake
  // hold: plain idle; throttle against a held brake stalls
  // the same, heldSlip above).
  const idleLitersPerSec = v.fuelLiters > 0
    ? 0.00017 * (effMass / 1250) * (1 + 1.5 * slipCost) : 0;
  v.fuelLiters = Math.max(0, v.fuelLiters - litersPerMeter * dist -
    load * 0.0004 * dt - idleLitersPerSec * dt);
  // The substep the tank empties, the display dies with the
  // engine: load above was gated on pre-burn fuel, so a
  // full-throttle crossing returned load 1.0 at rpm 0, and a
  // stale creepShow resurrected on refuel. Zero both here;
  // refuel() zeroes them again on restart.
  if (v.fuelLiters <= 0) {
    v.engineLoad = 0; v.creepShow = 0; v.droopS = 0; v.revDroopS = 0;
    v.clutchSlip = 0;
  }

  // Engine heat: traffic (slow + throttle) cooks it past the 115C cut,
  // airflow cools it. Throttle-in-jam must be able to overheat; cruise
  // must not. Converter slip adds up to +16C of target holding a
  // grade on creep; settled flat creep adds under +1C.
  // Engine off (empty tank) only cools toward ambient — it never warms up.
  const heatTarget = v.fuelLiters > 0
    ? 90 + load * 34 + slipCost * 16 - Math.min(speedAbs, 25) * 1.1
    : 40;
  v.engineTempC += clamp(heatTarget - v.engineTempC, -1.2 * dt, 0.35 * dt);
  v.engineTempC = clamp(v.engineTempC, 40, 130);

  // Wear grows with engine work and the fuel's wear factor (80/gas wear
  // faster); reversing is engine work too, at half rate like its fuel
  // load. Both pedals together are one engine working, not 1.5 engines:
  // wear (and rpm below) take the max pedal, never the sum.
  // Converter slip is engine work too, at 0.35 of the
  // full-throttle rate: two minutes holding 5% on creep
  // wears ~0.005, a pedal-free brake hold wears nothing,
  // and throttle against a held brake wears like the
  // creep-plus-pedal stall it is. Stall slip persists under a light
  // pedal (stallActive above), so pedal and slip do stack
  // while stalled below the creep target — that is the point:
  // stall work must not get cheaper when the pedal is touched.
  v.wear = clamp01(v.wear + (Math.max(throttle, reverse * 0.5) +
    slipCost * 0.35) *
    clamp(v.fuelSpec.engine_wear, 0.5, 2) * 0.000002 * dt * 60);

  // Automatic gears from speed fraction; rpm is proportional to road
  // speed within the gear (autoSpeedRpm), so upshifts land at
  // 2050/2733/3075/3280 instead of collapsing to idle, and cruise
  // rpm follows the gear the car is actually in. Throttle adds
  // torque-converter slip that is large at launch (full throttle
  // from rest reads the 2200 stall floor, ~2230 at 10 km/h) and
  // fades to 350 at speed, so tip-in is audible in a jam without
  // cruise sounding strained. The reverse floor is unchanged for
  // speed <= 0 (manual full reverse 2300, auto settle ~1790); the
  // speed term is gated on forward motion so it can never stack
  // onto reverse. Gear target comes from the economy map above
  // (r298): 90 km/h light cruise is 5th at ~2411, not 3rd at
  // ~3950, and boundary hover cannot hunt. r301: the box walks
  // to that target one shift at a time instead of teleporting
  // (lift-off at 90 was 3rd/4200 -> 5th/2308 in one 1/60 step;
  // kickdown at 50 was 5th -> 2nd instantly). First shift is
  // immediate, then a dwell before the next: 0.4 s up (lift-off
  // 3->4 now, 4->5 after 0.4 s) and 0.2 s down (kickdown 5->4
  // now, 2nd by ~0.4 s; a crash-slowed 5->1 settles in ~0.6 s).
  // The map target is recomputed every substep, but a multi-shift
  // demand latches its target while the demand persists (down:
  // throttle >= 0.5, up: throttle < 0.5): without the latch the
  // kickdown at 50 accelerates through the 52.5 km/h hysteresis
  // edge during the dwell and 2nd is never reached. Lifting off
  // mid-kickdown drops the demand and cancels the rest.
  // Manual (host flag) skips the map entirely and zeroes the
  // dwell, so returning to auto shifts at once from the gear the
  // driver left; reverse engages at once. Rolling backward the
  // gear follows the reverse latch above, not the speed sign:
  // it used to flip to -1 on any rollback, so a pedal-free
  // gravity rollback down 6-10% showed R in D (and read as
  // reverse to every gear consumer) while rpm/load already
  // said idle. Now powered reverse (pedal latched, release
  // included) reads -1 and a gravity rollback reads D 1st;
  // physics is untouched, the converter drag above keeps its
  // rate. Still open on the host side: the HUD still paints R
  // from the speed sign, not the gear. A corrupt/manual
  // prevGear (0/-1/2.5) still settles on the map in one step
  // (spawn correctness), and a corrupt dwell sanitizes to 0
  // instead of NaN-locking the box forever. Still declared
  // open: no rpm slew (each shift still steps the needle), no
  // longer anti-reversal lock beyond the dwell, one map and
  // 4100 ceiling for every class (diesel truck/microbus maps
  // differ), and fuel burn does not read gear/rpm yet.
  // Engine braking by gear landed in r303 (above).
  const frac = clamp01(Math.max(v.speed, 0) / topMs);
  if (input.manual || v.speed < -0.1) {
    if (v.speed < -0.1 && !input.manual)
      v.gear = v.reverseEngaged === true ? -1 : 1;
    v.shiftWaitS = 0;
    v.shiftTarget = 0;
  } else {
    const prevGear = v.gear;
    let targetGear = autoGear(frac, throttle, prevGear);
    if (!(Number.isInteger(prevGear) && prevGear >= 1 && prevGear <= 5)) {
      v.gear = targetGear;
      v.shiftWaitS = 0;
      v.shiftTarget = 0;
    } else {
      const latched = Number.isInteger(v.shiftTarget) &&
        v.shiftTarget >= 1 && v.shiftTarget <= 5 ? v.shiftTarget : 0;
      const latchLive = latched !== 0 && latched !== prevGear &&
        (latched < prevGear ? throttle >= 0.5 : throttle < 0.5);
      if (latchLive) {
        targetGear = latched < prevGear
          ? Math.min(targetGear, latched) : Math.max(targetGear, latched);
      } else {
        v.shiftTarget = 0;
      }
      v.shiftWaitS = clampOr(v.shiftWaitS, 0, 0.4, 0);
      if (targetGear !== prevGear && v.shiftWaitS <= 1e-9) {
        v.gear = prevGear + Math.sign(targetGear - prevGear);
        v.shiftWaitS = targetGear > prevGear ? 0.4 : 0.2;
        v.shiftTarget = v.gear === targetGear ? 0 : targetGear;
      }
      v.shiftWaitS = Math.max(0, v.shiftWaitS - dt);
    }
  }
  const speedRpm = v.speed > 0 ? autoSpeedRpm(frac, v.gear) : 0;
  const slip = throttle * Math.max(350, 1400 - 45 * Math.max(v.speed, 0) * 3.6);
  // Engagement droop shape: a half-sine over the 0.45 s timer,
  // 110 rpm at full engagement (mid-band of the real 50-150),
  // scaled by stallScale so easing off a firm brake dips in
  // proportion to how much converter is actually engaged, and
  // gated on stallActive so a handbrake/creepHold/manual
  // press mid-dip unloads at once instead of dipping under a
  // hold that declares plain idle. The 700 floor is a stall
  // guard no healthy path reaches (base >= 900, droop <= 150).
  // Droop depth (this slice): one amplitude for every state
  // dipped exactly 805 on the flat, on a 5% grade, loaded,
  // worn, hot and on weak fuel alike — the needle could not
  // tell a healthy flat engagement from a sick car taking
  // the load on a ramp. The governor's reserve is what the
  // droop spends, so depth grows with what eats that
  // reserve: uphill grade (downhill shallows it, the
  // converter takes less load), load carried up that grade
  // (flat load is inertia, not stall torque, and does not
  // deepen it), the same heat/wear health factor creep
  // strength uses, and weak fuel. Healthy flat is unchanged
  // at 110; the 150 cap is the top of the real band, so a
  // sick loaded car on a ramp dips deepest without reading
  // as a stall.
  // Per-class base (this slice): the 110 was every class's
  // base, so a 15 hp delivery bike and a 300 hp truck both
  // dipped exactly 805 engaging D — the needle could not
  // tell a small petrol taxi from a big diesel taking the
  // converter load. The base now lives in the spec
  // (data/vehicles.json physics.idle_droop_rpm, the single
  // source): taxi 110 unchanged, microbus 85, bus 65,
  // truck 60 — bigger idle torque reserve, shallower dip —
  // and the delivery bike declares 0, no converter to load
  // the engine (its engagement is clutch slip, still open
  // with manual). A spec without the field (the host's
  // fallback taxi mirror) keeps the old 110; corrupt values
  // sanitize into 0..150, so no spec can dip past the cap
  // or invent rpm. Grade/load/health/fuel scaling and the
  // 150 cap ride on top unchanged, for D and R alike.
  // Reverse droop (this slice, timer above) reads the same
  // amplitude with the grade sign flipped — reversing up a
  // grade is nose-downhill here, and that is the direction
  // the converter takes load in — faded by pedal force:
  // a light parking press dips under idle, by S 0.25 the
  // pedal owns rpm and no droop remains, matching the
  // throttle-launch rule for D. The two droops cannot
  // overlap (each pedal cancels the other's timer); the
  // max is belt-and-braces for corrupt state.
  const droopHealth = (1 - 0.35 *
      clamp((clampOr(v.engineTempC, 40, 130, 90) - 110) / 20, 0, 1)) *
    (1 - clamp01(v.wear) * 0.25);
  const droopBase = clampOr(p.idle_droop_rpm, 0, 150, 110);
  const droopAmpFor = (g) => Math.min(150, droopBase * (1 +
    0.15 * clamp(g / 0.05, -1, 1) +
    0.15 * clamp(g / 0.05, 0, 1) *
      clamp01(v.loadKg / p.mass_kg) +
    0.5 * (1 - droopHealth) +
    0.25 * clamp01((1 - clamp(v.fuelSpec.power_factor, 0.5, 1)) / 0.5)));
  const droop = stallActive && v.droopS > 0
    ? droopAmpFor(grade) * stallScale *
      Math.sin(Math.PI * clamp01(1 - v.droopS / 0.45)) : 0;
  const revDroop = v.revDroopS > 0
    ? droopAmpFor(-grade) * clamp01(1 - rawReverse / 0.25) *
      Math.sin(Math.PI * clamp01(1 - v.revDroopS / 0.45)) : 0;
  // Clutch-slip flare (this slice): the pedal floor read the
  // same 2200 at rest in every manual gear while the slip
  // share above ran 0 in 1st to 0.8 in 5th, and a 5th-gear
  // launch sat flat at 2200 for 15 s while slip decayed
  // 0.80 -> 0.32 — the needle could not tell a clean 1st
  // launch from a clutch being cooked in 5th, though fuel,
  // heat and wear already charged for it. A slipping clutch
  // lets the engine rev above what the wheels imply, so the
  // pedal floor gains clutchSlip * 1100: rest full-throttle
  // 2200 in 1st (unchanged), 2750 in 2nd, 3080 in 5th, and
  // the flare decays with the slip share to nothing at
  // lockup, where speedRpm owns the needle again. Light
  // pedals flare less because the share already carries
  // throttle. Display/audio only: drive, fuel, heat and
  // wear keep the terms above, no double count. Auto,
  // neutral and reverse have no slip share and do not move.
  // Still open: the host overrides manual rpm and does not
  // paint clutchSlip, so this reaches dashboard()/audio
  // consumers, not the live needle yet.
  v.rpm = v.fuelLiters > 0
    ? Math.round(Math.max(700, Math.max(
        900 + throttle * 1300 + clutchSlip * 1100,
        speedRpm + slip,
        900 + Math.max(reverse, revBand) * 1400,
        900 + creepShow * 200) - Math.max(droop, revDroop)))
    : 0; // empty tank: engine off, audio and dashboard must say so
  return v;
}

export function stepVehicle(v, input = {}, dt = STEP) {
  input = input ?? {}; // a null input frame (no driver yet) must not crash
  // Tab-switch hitch never teleports the car; an infinite dt is the
  // biggest hitch of all, so it caps at 0.25 instead of stepping zero.
  let remaining = dt === Infinity ? 0.25 : clamp(dt, 0, 0.25);
  while (remaining > 1e-9) {
    const h = Math.min(STEP, remaining);
    substep(v, input, h);
    remaining -= h;
  }
  return v;
}

export const kmh = (v) => Math.round(v.speed * 3.6);

// ---- Body motion: sprung pitch/roll/heave, zero allocation ----
// The host used to snap the taxi to a binary brake/gas pitch and an
// instant steer*speed roll in the same frame the pedal moved: no
// dive build-up, no settle overshoot, and a parked car with the
// brake held sat nose-down forever. This is one underdamped spring
// per axis (~1.4 Hz, zeta 0.35 — a soft Egyptian sedan on worn
// dampers) driven by measured accel/lateralAccel, plus load sag.
// State is mutated in place and returned: one object per vehicle,
// no per-frame allocation, no new meshes/draws/triangles.
// Sign contract matches the host mesh (rotation.set(pitch, heading,
// roll), front = -Z): braking (accel<0) dives nose-down pitch>0,
// accelerating squats pitch<0; turning with lateralAccel>0 rolls
// the body outward roll<0. leanInto flips roll for motorcycles,
// which lean into the turn instead of rolling out of it.
export function createBodyMotion() {
  return { pitch: 0, roll: 0, heave: 0,
    pitchVel: 0, rollVel: 0, heaveVel: 0, accel: 0, lateralAccel: 0 };
}
const saneNum = (v, lo, hi) => clamp(
  Number.isFinite(v) || v === Infinity || v === -Infinity ? v : 0, lo, hi);
export function stepBodyMotion(m, input = {}, dt = STEP) {
  const o = (input && typeof input === "object") ? input : {};
  const accel = saneNum(o.accel, -12, 8);
  const lateral = saneNum(o.lateralAccel, -14, 14);
  const loadKg = saneNum(o.loadKg, 0, 1500);
  m.accel = accel; m.lateralAccel = lateral;
  // Asymmetric: braking dives harder than acceleration squats.
  const pitchT = clamp(-accel * (accel < 0 ? 0.0075 : 0.0060), -0.028, 0.058);
  const rollT = o.leanInto
    ? clamp(lateral * 0.045, -0.42, 0.42)
    : clamp(-lateral * 0.0095, -0.075, 0.075); // soft Egyptian sedan roll
  // Sag: a seated passenger (~75 kg) drops the body ~3 mm, a full
  // load ~16 mm; dive/squat and cornering compress it a little more.
  const heaveT = clamp(-loadKg * 0.00009
    - Math.abs(accel) * 0.0012 - Math.abs(lateral) * 0.0006, -0.055, 0);
  let remaining = dt === Infinity ? 0.25 : clamp(dt, 0, 0.25);
  // Semi-implicit Euler at <=16 ms slices: stable and identical
  // enough across 30/60/120 Hz hosts, hitch-proof at 0.25 s.
  while (remaining > 1e-9) {
    const h = Math.min(0.016, remaining); remaining -= h;
    m.pitchVel += ((pitchT - m.pitch) * 77 - m.pitchVel * 6.2) * h;
    m.pitch += m.pitchVel * h;
    m.rollVel += ((rollT - m.roll) * 77 - m.rollVel * 6.2) * h;
    m.roll += m.rollVel * h;
    m.heaveVel += ((heaveT - m.heave) * 121 - m.heaveVel * 11) * h;
    m.heave += m.heaveVel * h;
  }
  // Hard caps: a corrupt state can never flip the body on screen.
  m.pitch = saneNum(m.pitch, -0.06, 0.07);
  m.roll = saneNum(m.roll, o.leanInto ? -0.5 : -0.09, o.leanInto ? 0.5 : 0.09);
  m.heave = saneNum(m.heave, -0.065, 0.01);
  return m;
}

// ---- Ackermann front-wheel angles ----
// Both front pivots used to get the same steer angle, so the inner
// tyre scrubbed sideways through every tight turn. Real geometry:
// the inner wheel turns more. steerRad is the bicycle-model angle
// (positive = wheels point to the car's left, host pivot rotation.y
// sign), wheelbase/track in metres. `out` is reused by the host so
// the per-frame call allocates nothing. At full lock (0.55 rad,
// 2.7 m wheelbase, 1.6 m track) inner/outer split is ~0.72/0.45 rad
// before the 0.65 rad mechanical cap.
export function ackermannAngles(steerRad, wheelbase = 2.7, track = 1.6, out = {}) {
  const s = saneNum(steerRad, -0.7, 0.7);
  const wb = clamp(Number.isFinite(wheelbase) ? wheelbase : 2.7, 0.8, 6);
  const tr = clamp(Number.isFinite(track) ? track : 1.6, 0.2, 2.6);
  if (Math.abs(s) < 1e-6) { out.left = 0; out.right = 0; return out; }
  const radius = wb / Math.tan(Math.abs(s)); // to rear-axle centre
  const inner = Math.min(0.65, Math.atan(wb / Math.max(0.4, radius - tr / 2)));
  const outer = Math.atan(wb / (radius + tr / 2));
  const sign = Math.sign(s);
  // Positive steer points the wheels left: left wheel is inner.
  out.left = sign * (s > 0 ? inner : outer);
  out.right = sign * (s > 0 ? outer : inner);
  return out;
}
