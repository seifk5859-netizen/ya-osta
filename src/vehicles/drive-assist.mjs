// Drive-assist — pure helpers for slice B (car won't move / cockpit /
// truck-blocked camera). No THREE, no DOM: every rule here is unit-tested
// in Node (tests/drive-assist.test.mjs) and the host (index.html) only
// wires inputs/state to them.
//
// Why this exists (live session, seq548 + audit 2026-12-31):
//  - Manual stayed in N: clutch is a HOLD button and gear +/- are EDGE
//    buttons, so one pointer cannot hold clutch and tap gear at once
//    unless it slides perfectly. Sequential shifting fixes that: a gear
//    tap engages a brief automatic clutch pulse, then drive re-engages.
//  - Auto D with speed 0 and no explanation: handbrake latch / empty tank
//    / stalled engine / N all silently zero the throttle in the host.
//    driveBlockReason names the exact blocker for a persistent banner.
//  - Restored taxi half over the median: the save position was trusted
//    blindly. findSafeSpot relocates an overlapping restore to the
//    nearest free spot before traffic/hero spawn around it.
//  - Cockpit camera sat at car centre (0,1.25,-0.4) — inside the rear
//    mirror (0,1.32,-0.42) with the seated hero in frame. cockpitEye is
//    the driver's eye; the host hides hero + phone mount in that mode.
//  - Chase camera shortened its ray to the truck's face (or looked
//    through low bodies). requiredCameraY lifts the camera so the line
//    of sight to the taxi clears the blocker's roof, or asks for a side
//    offset when the blocker is too close to the camera to lift over.

/** Default spawn: right-hand lane west of the x=0 median (median spans
 *  x[-1.2,1.2], taxi half-width 0.95, so the flank clears the median
 *  face by 1.35 m), heading south. Single source: host default,
 *  findSafeSpot fallback and persist defaults must never drift apart —
 *  r128/r134 live play started half over the median beside a bus. */
export const SPAWN = Object.freeze({ x: -3.45, z: 20, heading: Math.PI }); // منتصف حارة السير الغربية بالضبط (LANE_OFFSET) وبعيد عن مطب منتصف البلوك z=30: لعب حي r149-r153 بدأ ملاصق حافة جزيرة

const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);

/** Simulation clock plan for one rendered frame (live r170/r171, FPS 3):
 *  the host used to clamp dt to 0.05 s, so at 3 FPS the world ran at
 *  15% of real time — 10.3 s of gas was 1.55 s of simulation (3.3 m,
 *  passenger distance unchanged) and 4.1 s of walking was 0.6 s
 *  (0.59 m, taxi distance stuck at 2 m). The pedals were reaching the
 *  model; time itself was being thrown away. Plan instead: simulate
 *  real elapsed time up to a 0.25 s cap (a 3 s hitch must not teleport
 *  the car), split into <=1/30 s chunks so collisions/traffic keep the
 *  step size they were tuned at. At 60 FPS this is exactly one chunk. */
export function planSimSteps(rawDt, maxFrame = 0.25, chunk = 1 / 30) {
  const cap = Number.isFinite(maxFrame) && maxFrame > 0 ? maxFrame : 0.25;
  const maxChunk = Number.isFinite(chunk) && chunk > 0 ? chunk : 1 / 30;
  const total = rawDt === Infinity ? cap
    : Number.isFinite(rawDt) ? Math.min(cap, Math.max(0, rawDt)) : 0;
  const steps = total > 0 ? Math.max(1, Math.ceil(total / maxChunk)) : 0;
  return { total, steps, stepDt: steps ? total / steps : 0 };
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, finite(v, lo)));

/** Sequential manual shift usable with ONE pointer.
 *  gear: -1 R, 0 N, 1..5. dir: +1 / -1. speed m/s signed.
 *  Returns { gear, clutchPulseS, rejected } — clutchPulseS > 0 means the
 *  host must treat the clutch as pressed for that long (drive disengaged)
 *  even though no finger is holding it, then re-engage automatically.
 *  Holding the real clutch still works and needs no pulse. */
export function sequentialShift(gear, dir, speed = 0, clutchHeld = false) {
  const g = clamp(Math.round(finite(gear, 0)), -1, 5);
  const d = dir < 0 ? -1 : 1;
  const next = clamp(g + d, -1, 5);
  if (next === g) return { gear: g, clutchPulseS: 0, rejected: 'limit' };
  if (next === -1 && Math.abs(finite(speed)) > 0.5)
    return { gear: g, clutchPulseS: 0, rejected: 'reverse-moving' };
  return { gear: next, clutchPulseS: clutchHeld ? 0 : 0.35, rejected: null };
}

/** Gearbox switch as one atomic transition (live r154/r155: manual
 *  stalled in gear 1, choosing automatic left the cluster on «1 ·
 *  محرك مطفي» and the car dead — the switch was swallowed whenever
 *  the settings layer thought auto was already selected, and a latched
 *  stall survived into auto). Selecting a mode ALWAYS re-applies:
 *  auto clears stall/clutch and displays D (R only while reversing),
 *  manual at standstill starts in N with the engine idling and the
 *  steps named, manual rolling keeps a forward gear. Engine-on is
 *  derived from fuel only; an empty tank is named, never a silent D. */
export function gearboxTransition({ to, speed = 0, vehicleGear = 1, fuelLiters = 1 } = {}) {
  const mode = to === 'manual' ? 'manual' : 'auto';
  const spd = finite(speed);
  const fuel = finite(fuelLiters, 1);
  if (mode === 'auto') return {
    gearbox: 'auto', manualGear: 1, displayGear: spd < -0.1 ? 'R' : 'D',
    engineStalled: false, clutchPulseS: 0, stallTimerS: 0,
    engineOn: fuel > 0,
    toast: fuel > 0 ? '⚙️ فتيس أوتوماتيك D — المحرك داير، دوس بنزين وهتمشي'
      : '⚙️ فتيس أوتوماتيك D — بس البنزين خلص ⛽ انزل هات جركن من البنزينة',
  };
  const gear = Math.abs(spd) > 0.5 ? Math.max(1, Math.min(5, Math.round(finite(vehicleGear, 1)) || 1)) : 0;
  return {
    gearbox: 'manual', manualGear: gear,
    displayGear: gear === -1 ? 'R' : gear === 0 ? 'N' : String(gear),
    engineStalled: false, clutchPulseS: 0, stallTimerS: 0,
    engineOn: fuel > 0,
    toast: gear === 0
      ? '🕹️ فتيس مانويل على المور N — دوس + أو E عشان تجيب الأول، وبعدين بنزين على طول (الدبرياش لحظي تلقائي)'
      : `🕹️ فتيس مانويل على الغيار ${gear} — Q/E أو −/+ للغيار، ولو بطّلت دوس بنزين وهتدور`,
  };
}

/** Why is the throttle dead right now? Returns null when nothing blocks,
 *  else { blocked, text } for a persistent on-screen reason (not a toast
 *  that vanishes). Energy 0 never blocks driving — it only warns, so a
 *  restored save at 0% energy cannot trap the car silently. */
export function driveBlockReason(s = {}) {
  // r199 seq994: every gate that can hold speed at 0 must name itself.
  // Stale/paused zero the pedals in the host before this is even asked,
  // so they speak first — a stale tab used to fall through to the
  // cheerful «دوس بنزين» guide while gas was being thrown away.
  if (s.stale)
    return { blocked: true, text: '⚠️ في تبويب تاني شغال وهو اللي سايق — اقفله أو انقل التحكم هنا، البنزين مش هيحرّك العربية من التبويب ده' };
  if (s.paused)
    return { blocked: true, text: '⏸️ اللعبة في استراحة — كمّل الوردية الأول وبعدين دوس بنزين' };
  // An automatic cannot stall: a stall latched in manual must never
  // speak (or block) once auto is selected (live r154/r155).
  if (s.gearbox !== 'manual') s = { ...s, stalled: false, clutch: false, clutchPulse: false };
  // Stalled is a dead state, not a pedal state: Rafa'i's r120 live play
  // (seq686) sat in gear 1 with «محرك مطفي» in the cluster and no start
  // instruction anywhere, because this banner only spoke while gas was
  // already held — the one moment the crank is already turning. Name
  // the crank before the press, persistently, until it fires.
  if (s.stalled && !s.gas) {
    if (finite(s.fuelLiters, 1) <= 0)
      return { blocked: true, text: '⛽ البنزين خلص والمحرك مطفي — انزل هات جركن من البنزينة (النقطة الحمرا على الخريطة)' };
    if (s.handbrake)
      return { blocked: true, text: '✋ العربية مبطّلة وفرامل اليد شغالة — دوس بنزين (▲ أو W أو زر البنزين) وهتدور بالمارش، وبعدين فك فرامل اليد عشان تتحرك' };
    return { blocked: true, text: '✋ العربية مبطّلة والمحرك مطفي — دوس بنزين (▲ أو W أو زر البنزين) وهتدور بالمارش، مفيش زر تشغيل لوحده' };
  }
  // Dead states speak before any pedal (r128/r134: auto D, handbrake
  // released, long gas, speed 0, no reason on screen). Empty tank in
  // an automatic never stalls, so the stalled branch above never
  // fired; a latched handbrake at standstill is the same silent trap.
  if (!s.gas && finite(s.fuelLiters, 1) <= 0)
    return { blocked: true, text: '⛽ البنزين خلص والمحرك مطفي — انزل هات جركن من البنزينة (النقطة الحمرا على الخريطة)' };
  if (!s.gas && s.handbrake && Math.abs(finite(s.speed)) < 0.35)
    return { blocked: true, text: '🅿️ فرامل اليد شغالة — دوس زرها تاني عشان تفصلها والعربية تتحرك' };
  if (s.atEdge && s.gas && Math.abs(finite(s.speed)) < 0.35)
    return { blocked: true, text: '🧱 وصلت آخر الخريطة والعربية لازقة في الحد — سيّب البنزين ودوس فرامل/رجوع (▼ أو S أو زر الفرامل) عشان ترجع، أو لف الدركسيون واطلع على طول الطريق' };
  if (s.atEdge && s.brake && !s.gas && s.gearbox === 'manual' && s.gear !== -1 && Math.abs(finite(s.speed)) < 0.35)
    return { blocked: true, text: '🧱 آخر الخريطة، والفرامل لوحدها مش هترجعك والفتيس مش على R — دوس Q أو زر − لحد ما يظهر R وبعدين دوس فرامل/رجوع' };
  // Manual standstill steps, before any pedal (r156 live: gear 1, fuel
  // 12.1, 11.4 s of gas, speed 0, clutch suspected — the player could
  // not tell whether the engine was on, whether a hidden clutch was
  // held, or what the next step was). The engine idles in gear: waiting
  // in 1st never stalls it, Shift is run-only (never a hidden clutch),
  // and the only clutch is the explicit 🦶 button / the brief shift
  // pulse. Say all of that where the player is looking.
  if (!s.gas && s.gearbox === 'manual' && Math.abs(finite(s.speed)) < 0.35) {
    if (s.clutch)
      return { blocked: true, text: '🦶 المحرك داير بس الدبرياش مدوس من زر 🦶 — سيّب زر الدبرياش وبعدين دوس بنزين (Shift للجري بس، مش دبرياش)' };
    if (s.brake && s.gear >= 0)
      return { blocked: true, text: s.gear === 0
        ? '🕹️ الفرامل ماسكة العربية على المور N ومش هترجعك — دوس Q أو زر − عشان تجيب R وبعدين خليك على فرامل/رجوع'
        : `🕹️ الفرامل ماسكة العربية على الغيار ${s.gear} ومش هترجعك — دوس Q أو زر − لحد ما يظهر R وبعدين خليك على فرامل/رجوع` };
    if (s.gear === 0)
      return { blocked: false, text: '🕹️ المحرك داير والفتيس على المور N — دوس + أو E عشان تجيب الأول، وبعدين دوس بنزين (مفيش دبرياش لازم)' };
    // High-gear launch warning before the pedal (Touha seq1804 #1):
    // measured full-throttle launches keep clutchSlip > 0.25 for
    // ~3.0 s in 2nd but 6.8/11.2/16.1 s in 3rd/4th/5th, charged to
    // fuel/heat/wear while the car barely creeps. The cheerful
    // «دوس بنزين» below must not bless a 5th-gear launch.
    if (s.gear >= 3)
      return { blocked: true, text: `⚠️ الغيار ${s.gear} عالي على الانطلاق من الوقوف — نزّل للأول بـQ أو زر − قبل ما تدوس بنزين، وإلا الكلتش هيزحف ويتحرق والعربية هتتحرك بالعافية` };
    if (s.gear >= 1)
      return { blocked: false, text: `🚖 المحرك داير على الغيار ${s.gear} — دوس بنزين (▲ أو W أو زر البنزين) عشان تتحرك، مفيش دبرياش لازم وShift مش دبرياش` };
    if (s.gear === -1)
      return { blocked: false, text: '🚖 المحرك داير على الريفرس R — دوس فرامل/رجوع (▼ أو S) عشان ترجع، مفيش دبرياش لازم' };
  }
  if (!s.gas && !s.handbrake) return null;
  if (s.handbrake && s.gas)
    return { blocked: true, text: '🅿️ فرامل اليد شغالة — دوس زرها تاني عشان تفصلها والعربية تتحرك' };
  if (!s.gas) return null;
  if (finite(s.fuelLiters, 1) <= 0)
    return { blocked: true, text: '⛽ البنزين خلص — انزل هات جركن من البنزينة (النقطة الحمرا على الخريطة)' };
  if (s.stalled)
    return { blocked: true, text: '✋ العربية مبطّلة — دوس بنزين وهتدور بالمارش' };
  if (s.gearbox === 'manual' && s.gear === 0)
    return { blocked: true, text: '🕹️ الفتيس على المور N — دوس + عشان تجيب الأول' };
  if (s.gearbox === 'manual' && s.gear === -1)
    return { blocked: true, text: '↩️ الفتيس على الريفرس R فالبنزين مش هيمشيك قدام — دوس فرامل/رجوع (▼ أو S) عشان ترجع، أو دوس + مرتين عشان تجيب الأول' };
  if (s.brake)
    return { blocked: true, text: '🛑 الفرامل مدوسة مع البنزين فالعربية واقفة — سيّب الفرامل (▼ أو S أو زر الفرامل) وخليك على البنزين بس' };
  if (s.gearbox === 'manual' && s.clutch)
    return { blocked: true, text: '🦶 الدبرياش مدوس من زر 🦶 — سيّب زر الدبرياش عشان العربية تمشي (Shift للجري بس، مش دبرياش)' };
  if (s.gearbox === 'manual' && s.clutchPulse)
    return { blocked: true, text: '🦶 الدبرياش اللحظي بتاع النقلة لسه ماسك لحظة — خليك على البنزين وهيعشّق لوحده' };
  if (s.pedBlocked)
    return { blocked: true, text: '🚶 في حد قريب من العربية (قدامها أو جنبها بخلوص ضيّق) فهي واقفة عشانه — خليك دايس وهيوسّع، أو كلّكس H' };
  // ahead pushed the taxi back to the separation surface every chunk —
  // speed equilibrated ~0.34 m/s, distance fixed, and driveWhy was
  // silent because trafficBlock never reached this function.
  if (s.trafficBlocked)
    return { blocked: true, text: '🚗 عربية مرور واقفة/لازقة قدامك فالعربية مش هتعدي من خلالها — ارجع سنة أو لف الدركسيون واطلع من جنبها، ولو فضلت دايس هنلفها سنة لوحدها' };
  if (s.collided) return { blocked: true, text: '🧱 العربية لازقة في حاجة — ارجع سنة أو لف الدركسيون واطلع منها، ولو فضلت دايس بنزين هنلفها سنة لوحدها' };
  if (s.gradeBlocked)
    return { blocked: true, text: '⛰️ العربية واقفة على مطب/طلعة والمحرك تعبان (سخونية/استهلاك) فمش قادر يطلعها من الوقوف — خليك دايس وهنلفها سنة لوحدها لحد ما تنزل من المطب، أو ارجع سنة وخد عزم' };
  // Same warning while already launching on a high gear: slip is
  // the signal, not speed alone (rolling 3rd at 30 km/h still slips
  // 0.28, 5th at 50 km/h 0.33; at lockup slip is 0 and this stays
  // silent). Real blockers above speak first.
  if (s.gearbox === 'manual' && s.gear >= 3 && finite(s.clutchSlip) > 0.25)
    // Rolling is not launching (Touha seq1816 #3): 3rd at 30 km/h and
    // 5th at 50 km/h still slip, and «drop to 1st» at that speed is
    // wrong guidance. Near rest the answer is 1st; rolling, it is
    // one gear down or ease off until the clutch locks.
    return { blocked: true, text: Math.abs(finite(s.speed)) < 2
      ? `⚠️ انطلاق على الغيار ${s.gear} والكلتش بينزلق وبيتحرق — نزّل للأول بـQ أو زر − وبعدين اطلع غيار غيار`
      : `⚠️ الكلتش بينزلق على الغيار ${s.gear} وانت ماشي — نزّل غيار واحد بـQ أو زر − أو خفف بنزين لحد ما يقفل، ما تنزّلش للأول وانت ماشي` };
  // 2nd is the milder case (Touha seq1816 #2): slip > 0.25 for ~3 s
  // full-throttle, integral 1.41 — worth naming while it slips,
  // as a guide, not the high-gear alarm.
  if (s.gearbox === 'manual' && s.gear === 2 && finite(s.clutchSlip) > 0.25
      && Math.abs(finite(s.speed)) < 2)
    return { blocked: false, text: '🕹️ انطلاق بالتاني والكلتش بينزلق شوية — الأول أرحم للكلتش من الوقوف' };
  if (finite(s.energy, 100) <= 0)
    return { blocked: false, text: '🍲 طاقتك صفر بس العربية هتمشي عادي — كل عند أقرب محل أكل' };
  return null;
}

/** Painted manual rpm + the over-rev mark (Touha seq1804 #2).
 *  The host cap formula owns mid/top gear, the model rpm owns the
 *  launch flare, and the painted needle pins at the 4800 redline —
 *  but pinning alone hid HOW far past redline a downshift threw
 *  the engine: measured model rpm is 5117 dropping to 1st at
 *  40 km/h (+317), 7678 at 60 (+2878), 5120 to 2nd at 80 (+320),
 *  5377 to 3rd at 126 (+577), and every one of those painted the
 *  same flat 4800. `over` carries the overshoot magnitude (rpm
 *  past 4800, rounded to 10 so the cluster text does not jitter
 *  every frame) for the host to name in the gear line and fill
 *  the rpm bar solid red. Disengaged (clutch/neutral/reverse)
 *  the host formula paints alone and over is 0: the model's
 *  throttle is zero there, so its rpm is not the engine's. */
export function rpmPaint({ hostRpm = 0, modelRpm = 0, engaged = false,
                           prevRpm, dt } = {}) {
  const host = Math.max(0, finite(hostRpm));
  const model = Math.max(0, finite(modelRpm));
  const target = engaged ? Math.max(host, Math.min(model, 4800)) : host;
  const over = engaged && model > 4800
    ? Math.round((model - 4800) / 10) * 10 : 0;
  // Needle inertia (tamer 09:19, Touha seq1804 #3): the max()
  // crossover itself is continuous — measured 2nd-gear launch
  // crosses host/model near t=3.1 s with no step, only a slope
  // kink. The real one-frame jumps were elsewhere: the sequential
  // shift pulse painted 4698 -> 900 in one frame (clutch in, no
  // gas, host formula = idle) then +2346 on re-engage, clutch-in
  // with gas held stepped -581, and lift-off stepped -503 when
  // the host +500 gas bonus vanished. An engine cannot shed
  // 3800 rpm in 1/60 s, so with prevRpm+dt the needle slews:
  // disengaged it falls toward idle and rises at 6000 (a
  // neutral blip stays a blip);
  // engaged it rises at 6000 too (clutch re-engage stepped
  // +364 in a frame, launch flare 900 -> 2750 instantly),
  // and falls at 3500 rpm/s, so lift-off and the
  // upshift landing settle over ~0.15-0.25 s instead of
  // stepping. No prev/dt (old callers, first frame) paints the
  // target exactly as before.
  const prev = finite(prevRpm, NaN);
  const step = finite(dt, NaN);
  if (!Number.isFinite(prev) || !Number.isFinite(step) || step <= 0)
    return { rpm: target, over };
  const capped = Math.min(step, 0.25);
  const from = Math.max(0, prev);
  // Touha seq1849: a flat 2200 rpm/s disengaged fall left the
  // needle above 3900 for the whole 0.3 s shift pulse, so it
  // never showed the disengagement. A free engine decays
  // roughly exponentially (fast at high rpm, easing near
  // idle): tau 0.38 s takes 4698 -> ~2625 over the pulse,
  // below the 3246 re-engage landing, so the clutch visibly
  // pulls it back up. The old 2200 rpm/s stays as a floor so
  // small gaps (clutch-in, gas held, gap ~581) still settle
  // instead of hanging asymptotically above the target.
  if (!engaged && target < from) {
    const gap = from - target;
    const drop = Math.min(gap, Math.max(2200 * capped,
      gap * (1 - Math.exp(-capped / 0.38))));
    return { rpm: Math.round(from - drop), over };
  }
  // Over-rev (tamer 09:49, Touha seq1859): the pin used to be
  // instant, so a bad downshift teleported the needle
  // 2000 -> 4800 (+2800) in one frame, the same jump class
  // inertia removed elsewhere. The wheels do drive the
  // engine past redline, but through a slipping clutch over
  // ~0.1-0.3 s, not in 1/60 s: the needle now climbs at
  // 12000 rpm/s (200/frame, twice the blip rate) while the
  // `over` mark and red bar stay instant, so the warning is
  // never delayed, only the needle's travel is physical.
  const rate = target >= from ? (over > 0 ? 12000 : 6000) : 3500;
  const moved = from +
    Math.max(-rate * capped, Math.min(rate * capped, target - from));
  return { rpm: Math.round(moved), over };
}

/** Hunger drain per game second, by actual activity (r156 live:
 *  energy fell 97% -> 68% while standing/waiting). The old flat
 *  0.06%/s drained ~3.6%/min even parked with no passenger, so a
 *  quarter-hour of checks/waiting ate a third of the bar for no
 *  reason the player could see or avoid. Waiting is free now:
 *  parked, standing on foot, or sitting for an offer drains 0.
 *  Work drains: driving 0.015%/s (0.9%/min), walking 0.02%/s
 *  (1.2%/min), running 0.06%/s (3.6%/min). A meal (+25..100)
 *  still matters over a shift, but idling never starves you. */
export function energyDrainPerSecond(s = {}) {
  const speed = Math.abs(finite(s.speed));
  if (s.mode === 'foot') {
    if (speed <= 0.12) return 0; // standing / waiting on foot
    return speed > 2 || s.running ? 0.06 : 0.02;
  }
  if (speed <= 0.35) return 0; // parked / waiting for a passenger
  return 0.015;
}

/** SAT overlap of the taxi OBB (halfLen x halfWidth) against AABB
 *  colliders — same axes as the host collideOBB, as a pure predicate. */
export function obbOverlaps(x, z, heading, colliders, halfLen = 2.35, halfWidth = 0.95) {
  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  const sx = -fz, sz = fx;
  const axes = [[1, 0], [0, 1], [fx, fz], [sx, sz]];
  for (const c of colliders ?? []) {
    if (x < c.minX - 2.6 || x > c.maxX + 2.6 || z < c.minZ - 2.6 || z > c.maxZ + 2.6) continue;
    const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
    const hx = (c.maxX - c.minX) / 2, hz = (c.maxZ - c.minZ) / 2;
    const dx = x - cx, dz = z - cz;
    let separated = false;
    for (const [ax, az] of axes) {
      const rBox = hx * Math.abs(ax) + hz * Math.abs(az);
      const rCar = halfLen * Math.abs(fx * ax + fz * az) +
        halfWidth * Math.abs(sx * ax + sz * az);
      if (rBox + rCar - Math.abs(dx * ax + dz * az) <= 0.001) { separated = true; break; }
    }
    if (!separated) return true;
  }
  return false;
}

/** Is a point on a road strip? roadCenters are the street axes; a point
 *  is asphalt when it lies within roadHalf of any axis (either
 *  orientation — the union of vertical and horizontal strips).
 *  roadExtent bounds each strip along its length: the drawn road
 *  planes end at cityHalf+roadHalf (187 m), so without it a restore
 *  at (-3,186) counted as "on asphalt" on an infinite strip and the
 *  shift opened facing empty ground outside the city (live r168/r169:
 *  no buildings in view, minimap full of city behind the camera). */
export function onAsphalt(x, z, roadCenters, roadHalf = 7,
                          roadExtent = Infinity) {
  return (roadCenters ?? []).some(c =>
    (Math.abs(x - c) <= roadHalf && Math.abs(z) <= roadExtent) ||
    (Math.abs(z - c) <= roadHalf && Math.abs(x) <= roadExtent));
}

/** Whole taxi OBB on asphalt: all four corners on a road strip, so a
 *  restore half on the sidewalk (centre on asphalt, flank over the
 *  kerb) does not count as a safe start. */
export function obbOnAsphalt(x, z, heading, roadCenters, roadHalf = 7,
                             halfLen = 2.35, halfWidth = 0.95,
                             roadExtent = Infinity) {
  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  const sx = -fz, sz = fx;
  for (const a of [-halfLen, halfLen]) for (const b of [-halfWidth, halfWidth])
    if (!onAsphalt(x + fx * a + sx * b, z + fz * a + sz * b,
                   roadCenters, roadHalf, roadExtent))
      return false;
  return true;
}

/** Nearest spot where the taxi OBB overlaps nothing, searching rings
 *  outward (lateral first at each radius: escaping a median sideways
 *  into a lane beats teleporting along it). Returns {x,z,moved} — the
 *  original spot with moved:false when it was already safe.
 *
 *  opts.roadCenters (+ roadHalf): the start must also be ON asphalt —
 *  a free sidewalk/alley/forecourt restore relocates to the nearest
 *  free asphalt instead of starting the shift off-road. Without it the
 *  old free-spot-only behaviour is kept.
 *  opts.fallback {x,z,heading}: last resort when every ring candidate
 *  is blocked/off-asphalt (deep inside a building block, the old
 *  13 m/8-direction search returned the overlapping spot itself with
 *  moved:false and no announcement — 25 of 18910 swept restores in the
 *  real city). The fallback is used only when it is itself free (and
 *  on asphalt when roadCenters are given); its heading is returned so
 *  the caller can adopt it. Only when even the fallback is blocked
 *  does this return the original spot unmoved. */
export function findSafeSpot(x, z, heading, colliders, bounds = null, opts = {}) {
  const centers = Array.isArray(opts.roadCenters) && opts.roadCenters.length
    ? opts.roadCenters : null;
  const roadHalf = finite(opts.roadHalf, 7);
  const roadExtent = Number.isFinite(opts.roadExtent) && opts.roadExtent > 0
    ? opts.roadExtent : Infinity;
  // Restore at the city edge facing OUT (live r168/r169 spawn
  // -3,186 heading south): the world ahead is empty ground and the
  // whole city is behind the chase camera, so the shift opens on a
  // void that reads as a broken world. Turn the taxi 180° to face
  // the city — same OBB footprint, so a safe spot stays safe — and
  // report moved/turned so the host adopts and announces it.
  const finish = (r, h = heading) => {
    if (!bounds) return r;
    const fx = -Math.sin(h), fz = -Math.cos(h);
    const outward = (r.z > bounds.maxZ - 6 && fz > .7) ||
      (r.z < bounds.minZ + 6 && fz < -.7) ||
      (r.x > bounds.maxX - 6 && fx > .7) ||
      (r.x < bounds.minX + 6 && fx < -.7);
    if (!outward) return r;
    return { ...r, heading: Math.atan2(Math.sin(h + Math.PI),
      Math.cos(h + Math.PI)), moved: true, turned: true };
  };
  // خلوص جانبي 0.55م فوق نصف عرض التاكسي: استعادة ملاصقة لحافة
  // جزيرة/رصيف بلا تداخل كانت تُقبل فتبدأ الوردية محشورة بصريًا
  // (لعب حي r149-r153)؛ المقبول لازم يسيب مسافة باب حقيقية.
  const acceptable = (cx, cz, h = heading) => {
    // Whole OBB inside bounds: centre-inside/nose-outside edge restore
    // (-3,186) trapped the taxi facing void (live r168/r169).
    if (bounds) {
      const fx2 = -Math.sin(h), fz2 = -Math.cos(h), sx2 = -fz2, sz2 = fx2;
      for (const a of [-2.35, 2.35]) for (const b of [-0.95, 0.95]) {
        const px = cx + fx2 * a + sx2 * b, pz = cz + fz2 * a + sz2 * b;
        if (px < bounds.minX || px > bounds.maxX ||
            pz < bounds.minZ || pz > bounds.maxZ) return false;
      }
    }
    return !obbOverlaps(cx, cz, h, colliders, 2.35, 1.5) &&
      (!centers || obbOnAsphalt(cx, cz, h, centers, roadHalf, 2.35, .95,
                                roadExtent));
  };
  if (acceptable(x, z)) return finish({ x, z, moved: false });
  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  const sx = -fz, sz = fx; // car-local side axis
  const dirs = [[sx, sz], [-sx, -sz], [fx, fz], [-fx, -fz],
    [sx + fx, sz + fz], [-sx + fx, -sz + fz], [sx - fx, sz - fz], [-sx - fx, -sz - fz]];
  const search = (radii, dirList) => {
    for (const r of radii) for (const [dx, dz] of dirList) {
      const len = Math.hypot(dx, dz) || 1;
      const cx = x + (dx / len) * r, cz = z + (dz / len) * r;
      if (acceptable(cx, cz)) return { x: cx, z: cz, moved: true };
    }
    return null;
  };
  const near = search([0.8, 1.6, 2.4, 3.4, 4.6, 6, 8, 10.5, 13], dirs);
  if (near) return finish(near);
  // Wider, finer sweep: a block interior is ~23 m from the nearest
  // asphalt edge, past the old 13 m cap.
  const dirs16 = [];
  for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8, ca = Math.cos(a), sa = Math.sin(a);
    dirs16.push([sx * ca + fx * sa, sz * ca + fz * sa]);
  }
  const far = search([16, 20, 25, 30, 38, 46, 55, 65], dirs16);
  if (far) return finish(far);
  const fb = opts.fallback;
  if (fb && Number.isFinite(fb.x) && Number.isFinite(fb.z)) {
    const fh = Number.isFinite(fb.heading) ? fb.heading : heading;
    if (acceptable(fb.x, fb.z, fh))
      return finish({ x: fb.x, z: fb.z, heading: fh, moved: true,
                      fallback: true }, fh);
  }
  return finish({ x, z, moved: false });
}

/** Driver-eye offset from the taxi centre for the cockpit camera.
 *  Local eye (-0.38, 1.24, 0.16): left seat, 0.64 m behind the steering
 *  wheel centre (-0.38, 0.92, -0.48) — a real sedan chest-to-wheel
 *  distance — so the 0.37 m wheel subtends ~29° instead of the ~40°
 *  it filled at the old 0.50 m eye (live r162/r165: huge wheel, narrow
 *  view). Rim top sits ~13° below the eye line: road and dash top
 *  clear it, gauges show through the wheel, mirror (0, 1.32, -0.42)
 *  stays ~33° off-axis instead of dead centre. Zero tri/draw change. */
export function cockpitEye(heading) {
  const c = Math.cos(heading), s = Math.sin(heading);
  // local +x (right) -> (c, -s); local +z (rear) -> (s, c)
  return { dx: -0.38 * c + 0.16 * s, dz: 0.38 * s + 0.16 * c, y: 1.24 }; // r170 عين أبعد 14سم وأعلى 7سم: طارة بمقاسها الطبيعي في أسفل الكادر والطريق مفتوح فوقها
}

/** Camera height so the sight line camera->taxi clears a blocker.
 *  hitT: distance from taxi centre to the blocker along the camera ray;
 *  back: full camera distance; top: blocker roof height; targetY: height
 *  looked at on the taxi. Returns { y, side } — side:true when lifting
 *  alone would need an absurd height (blocker right at the camera), so
 *  the host should offset sideways instead of shortening into its face. */
export function requiredCameraY({ camY, targetY = 1.0, hitT, back, top,
                                  clearance = 0.25, maxY = 8 } = {}) {
  const y0 = finite(camY, 3), t = finite(hitT, NaN), b = finite(back, NaN);
  const roof = finite(top, NaN);
  if (!Number.isFinite(t) || !Number.isFinite(b) || b <= 0 ||
      !Number.isFinite(roof) || t <= 0 || t >= b) return { y: y0, side: false };
  const f = t / b; // fraction taxi -> camera where the blocker sits
  const sightY = targetY + (y0 - targetY) * f;
  if (sightY >= roof + clearance) return { y: y0, side: false };
  // Solve targetY + (y - targetY) * f = roof + clearance for y.
  const needed = targetY + (roof + clearance - targetY) / Math.max(f, 0.05);
  if (needed > maxY) return { y: Math.min(maxY, Math.max(y0, roof + 0.9)), side: true };
  return { y: Math.max(y0, needed), side: false };
}

/** Stable idle objective (r128/r134: the target flipped between fuel /
 *  food / mechanic / prep with no explanation as values crossed one
 *  threshold back and forth). Hysteresis: a need switches ON at the
 *  urgent line and stays the objective until clearly resolved, and
 *  fuel (the only one that strands the car) always pre-empts.
 *  needs: { fuelPct, energy, damage }; prev: previous key or null.
 *  Returns 'fuel' | 'food' | 'mechanic' | 'prep'. */
export function pickNavNeed(prev, needs = {}) {
  const fuel = finite(needs.fuelPct, 100), energy = finite(needs.energy, 100),
    damage = finite(needs.damage, 0);
  if (fuel <= 15 || (prev === 'fuel' && fuel <= 22)) return 'fuel';
  if (prev === 'food' && energy <= 40) return 'food';
  if (prev === 'mechanic' && damage > 1 && energy > 25) return 'mechanic';
  if (energy <= 25) return 'food';
  if (damage > 1) return 'mechanic';
  return 'prep';
}

/** Exit-spot choice (live r134: exiting teleported across the
 *  street). Candidates: { side:+1 driver|-1 passenger, d, blocked,
 *  roadOut } where roadOut>0 means off the asphalt strip. The
 *  driver door wins whenever it is merely safe — even standing in
 *  the lane beside his own door beats materialising on the far
 *  sidewalk; the passenger side is only for a blocked driver side
 *  (wall, traffic body, oncoming car that cannot stop). Within a
 *  side, the nearer doorstep wins unless it is deep in the road
 *  and the farther step reaches the sidewalk. */
export function chooseExitSpot(candidates) {
  const list = (Array.isArray(candidates) ? candidates : [])
    .filter(c => c && !c.blocked && Number.isFinite(c.x) && Number.isFinite(c.z));
  if (!list.length) return null;
  const bySide = side => list.filter(c => c.side === side)
    .sort((a, b) => {
      const aSide = (a.roadOut ?? -9) >= 0, bSide = (b.roadOut ?? -9) >= 0;
      if (aSide !== bSide) return aSide ? -1 : 1;
      return (a.d ?? 9) - (b.d ?? 9);
    })[0] ?? null;
  return bySide(1) ?? bySide(-1) ?? list[0];
}

/** Keep the camera point itself out of facades (live r134: camera
 *  inside a shop front after exiting). The host ray clip can still
 *  land inside a box via side offsets/lifts, or hug a wall closer
 *  than its minimum back-off. Pull the point toward the actor
 *  until it is outside every collider (height-aware: a point above
 *  a finite top is fine); if the actor himself hugs the wall,
 *  rise above the blocker instead of entering it. */
export function resolveCameraPoint(actor, desired, colliders, pad = 0.3) {
  const ax = finite(actor?.x), az = finite(actor?.z);
  let x = finite(desired?.x, ax), y = finite(desired?.y, 2), z = finite(desired?.z, az);
  const list = Array.isArray(colliders) ? colliders : [];
  const inside = (px, py, pz) => list.find(c => c
    && px > c.minX - pad && px < c.maxX + pad
    && pz > c.minZ - pad && pz < c.maxZ + pad
    && !(Number.isFinite(c.top) && py > c.top + pad)) ?? null;
  let hit = inside(x, y, z);
  if (!hit) return { x, y, z, adjusted: false };
  for (let t = 0.9; t >= 0.05; t -= 0.05) {
    const px = ax + (x - ax) * t, pz = az + (z - az) * t;
    if (!inside(px, y, pz)) return { x: px, y, z: pz, adjusted: true };
  }
  // Actor against the facade: go up, not in.
  const top = Number.isFinite(hit.top) ? hit.top + 0.65 : y + 1.6;
  y = Math.max(y, Math.min(top, 6.5));
  if (!inside(x, y, z)) return { x, y, z, adjusted: true };
  return { x: ax, y: Math.max(y, 2.3), z: az, adjusted: true };
}

/** Cockpit hands clip plane (live r134: empty cockpit, no hands).
 *  The seated hero stays visible in cockpit view but everything
 *  behind the wheel plane (head/torso at the eye) is clipped, so
 *  only forearms/hands on the rim and gear lever show. Returns a
 *  world-space plane { nx, nz, constant } keeping the half-space
 *  nx*x + nz*z + constant >= 0 (THREE.Plane convention), cut at
 *  local z = cutZ (default -0.30, just behind the rim). */
export function cockpitClipPlane(heading, pos, cutZ = -0.30) {
  const h = finite(heading);
  const fx = -Math.sin(h), fz = -Math.cos(h); // car forward
  const px = finite(pos?.x) - fx * cutZ, pz = finite(pos?.z) - fz * cutZ;
  return { nx: fx, nz: fz, constant: -(fx * px + fz * pz), cutZ };
}

/** Pedestrian drive-block predicate (live r193/r194, seq978: gear 1,
 *  gas held 15 s, speed 0, handbrake off — cause not in the log excerpt).
 *  The old host box blocked when |along| < 2.7, |side| < 1.3 and
 *  along*intended > -0.4, so a walker standing BESIDE the taxi
 *  (along ~ 0, e.g. at the door or on the kerb edge) blocked BOTH
 *  gas and reverse forever: speed was zeroed every step and neither
 *  direction could escape. A person only blocks the direction they
 *  are actually in front of: ahead of the car's centre by > 0.9 m
 *  (front half / bumper zone) and within 2.7 m, inside the 1.3 m
 *  lateral corridor. Beside or behind the centre never blocks that
 *  direction, so the escape direction always exists. */
export const PED_BRAKE_DECEL = 8; // m/s^2 ceiling, near stop (seq983/999)
export const PED_STOP_MARGIN = 1.0; // m of bumper gap left at rest (seq999: > 0.7)
/** Gentle-early brake profile (seq999): decel starts at 8-0.35|v|
 *  (5.08 m/s^2 at 30 km/h, not a constant 8 that throws the passenger
 *  forward), strengthens as speed falls, ceiling 8 near stop, floor
 *  4.5 so high speed never gets a comfort decel it cannot stop with. */
export function pedBrakeDecel(speed) {
  return clamp(PED_BRAKE_DECEL - 0.35 * Math.abs(finite(speed)), 4.5, PED_BRAKE_DECEL);
}
/** Exact stopping distance of the profile above: integral of
 *  v/pedBrakeDecel(v). Below 10 m/s decel is 8-0.35v (closed form);
 *  above it the 4.5 floor applies. 30 km/h -> 5.81 m (constant 8: 4.34). */
export function pedStopDistance(speed) {
  const v = Math.abs(finite(speed));
  const ramp = (x) => -x / 0.35 - (8 / 0.1225) * Math.log((8 - 0.35 * x) / 8);
  return v <= 10 ? ramp(v) : ramp(10) + (v * v - 100) / (2 * 4.5);
}
/** Detection reach from car centre: bumper 2.35 + stop margin 1.0 +
 *  one late step at low FPS (v/30, the sim chunk cap; the 0.15 slack
 *  also covers a whole 0.05 s unbraked frame at 30 km/h) + the
 *  profile's own stopping distance. At 30 km/h: 9.59 m (r200: 7.66).
 *  At standstill the old 2.7 m box is kept exactly, so pull-away and
 *  the walker-steps-aside escape behave as before. But a car still
 *  ROLLING at <=0.35 m/s keeps the formula reach (~3.5 m): dropping
 *  to the 2.7 m box the moment braking crosses 0.35 let it creep
 *  ~0.2 m past the stop point toward the ped (r206 sim). */
export function pedDetectionReach(speed, chunkDt = 1 / 30) {
  const v = Math.abs(finite(speed));
  if (v <= 0.02) return 2.7;
  // r222: one late step is v*chunkDt, not always v/30 — low/emergency
  // sim chunks are 1/15-1/10 (simChunkFor), and detection must start
  // that much earlier or the bigger chunk eats the 1 m stop margin.
  const late = v * clamp(finite(chunkDt, 1 / 30), 0, 0.1);
  return 2.35 + PED_STOP_MARGIN + late + 0.15 + pedStopDistance(v);
}
/** Exact stopping TIME of the brake profile above: integral of
 *  dv/pedBrakeDecel(v). At 30 km/h ~1.30 s. A walker approaching
 *  along the car's axis keeps closing during that whole time, so
 *  predictive detection (below) extends its reach by the walker's
 *  approach speed times this, not by a closing-speed stop distance
 *  that would overstate the car's own travel. */
export function pedStopTime(speed) {
  const v = Math.abs(finite(speed));
  if (v <= 10) return Math.max(0, -Math.log((8 - 0.35 * v) / 8) / 0.35);
  return (v - 10) / 4.5 + pedStopTime(10);
}
export function pedBlocksDrive(along, side, intended, speed = 0, chunkDt = 1 / 30, alongVel = 0) {
  const a = finite(along, NaN), s = finite(side, NaN);
  const dir = intended > 0 ? 1 : intended < 0 ? -1 : 0;
  if (!dir || !Number.isFinite(a) || !Number.isFinite(s)) return false;
  const ahead = a * dir;
  if (ahead <= 0.9 || Math.abs(s) >= PED_CORRIDOR_HALF_M) return false;
  // r236: a walker INSIDE the corridor walking toward the car along
  // its axis kept closing through the whole braking time, eating the
  // 1 m margin the reach was sized for — host-order sim at 30 km/h,
  // approach 1.4 m/s, gas held: stop ended at the 0.45 m box-hold
  // gap with 2 emergency-clamp chunks and a near-miss penalty, vs
  // the clean 1.16 m margin for a static walker. The predictive
  // channel got this extension in r224; the drive channel did not.
  // Reach grows by approach x pedStopTime (the walker's own travel
  // while the profile stops), approach capped at the measured-
  // velocity cap so junk cannot brake from across the map; junk
  // alongVel falls back to the base reach, never to no detection.
  // Walking away never shrinks the reach (the car may still be
  // catching up), and at standstill pedStopTime is 0, so the 2.7 m
  // pull-away box is unchanged. alongVel is signed on the car's
  // forward axis, as in pedEnteringCorridor.
  // A 0.1 m/s deadband keeps measured-velocity noise at the extended
  // edge from flickering the hit (each flicker resets the throttle
  // scale, whose return is gradual); below it the extension would
  // be ~13 cm at 30 km/h anyway.
  const rawApproach = clamp(-dir * finite(alongVel), 0, WALKER_VEL_CAP_MS);
  const approach = rawApproach > 0.1 ? rawApproach : 0;
  const reach = pedDetectionReach(speed, chunkDt)
    + (approach > 0 ? approach * pedStopTime(speed) : 0);
  return ahead < reach;
}

/** Early detection of a walker ABOUT to enter the corridor (r218,
 *  seq1066). The fixed |side|<1.3 edge meant a crossing walker was
 *  invisible until the frame they stepped in — by then the bumper
 *  gap could already be inside the 1 m margin, so the emergency
 *  position freeze fired: speed decaying while travel stayed flat,
 *  the same speed/travel contradiction r213 fixed for the gas-held
 *  case, just deliberate. Touha's fix direction: detect early enough
 *  that entering inside the margin does not happen in normal play.
 *  A walker outside the corridor but moving toward it blocks when
 *  their corridor-occupancy window [tEnter, tExit] overlaps the
 *  car's own occupancy of the walker's plane: bumper arrival
 *  (ahead-2.35)/|v| through rear clearing (+4.7 m car length),
 *  with 0.25 s slack before arrival. Braking then starts at full
 *  detection reach, so the profile stops short of the margin and
 *  no freeze is needed. Guards: lateral speed toward the centre at
 *  least 0.35 m/s (a parallel sidewalk walker or kerb stander never
 *  predicts), entry within 2 s, car actually rolling (>0.35 m/s;
 *  at standstill the 2.7 m box and clearance rules already govern).
 *  Linear prediction only: a walker who stops at the kerb releases
 *  the block next frame (host passes zero velocity while they hold
 *  for crossing), and one who starts from rest inside the margin
 *  is still the emergency freeze — declared, not hidden.
 *  r224: the walker's velocity ALONG the car axis (options.alongVel,
 *  signed on the car's forward axis) was ignored, so their plane was
 *  treated as fixed. A walker coming toward the car closes faster
 *  than the car's own speed (arrival earlier, and they keep closing
 *  through the whole braking time, eating the 1 m margin), while
 *  one walking away at or above car speed never gets arrived at —
 *  braking for them was a ghost. Closing speed is v - dir*alongVel;
 *  at or below zero there is no arrival to predict. The detection
 *  reach grows by approach speed x pedStopTime so the profile can
 *  still stop short of the margin. alongVel defaults to 0, which
 *  reproduces r218 exactly. r228: the host passes the walker's
 *  MEASURED velocity (nextWalkerVelocity), so sideOff/horn
 *  aside-stepping counts too — a walker on hold (lane velocity 0)
 *  stepping sideways into the corridor at 0.8 m/s was invisible to
 *  this prediction until they were already inside it. */
export const PED_CORRIDOR_HALF_M = 1.3;
export function pedEnteringCorridor(along, side, sideVel, intended, speed = 0, options) {
  const chunkDt = typeof options === 'number' ? options : options?.chunkDt;
  const a = finite(along, NaN), s = finite(side, NaN), sv = finite(sideVel, NaN);
  const av = finite(options?.alongVel ?? 0, NaN);
  const dir = intended > 0 ? 1 : intended < 0 ? -1 : 0;
  const v = Math.abs(finite(speed));
  if (!dir || v <= 0.35 || ![a, s, sv, av].every(Number.isFinite)) return false;
  const closing = v - dir * av;
  if (closing <= 0) return false; // walking away at/above car speed: no arrival
  const ahead = a * dir;
  const reach = pedDetectionReach(speed, chunkDt)
    + Math.max(0, -dir * av) * pedStopTime(speed);
  if (ahead <= 0.9 || ahead >= reach) return false;
  if (Math.abs(s) < PED_CORRIDOR_HALF_M) return false; // already in: pedBlocksDrive
  if (s * sv >= 0 || Math.abs(sv) < 0.35) return false; // not heading in
  const tEnter = (Math.abs(s) - PED_CORRIDOR_HALF_M) / Math.abs(sv);
  const tExit = (Math.abs(s) + PED_CORRIDOR_HALF_M) / Math.abs(sv);
  if (tEnter > 2) return false;
  const tArrive = Math.max(0, (ahead - 2.35) / closing);
  const tClear = tArrive + 4.7 / closing;
  return tEnter <= tClear && tExit >= tArrive - 0.25;
}

/** Measured walker velocity (r228): one EMA step (tau 0.08 s) of the
 *  walker's actual displacement/dt, as a signed vector — magnitude
 *  alone cannot tell stepping INTO the corridor from stepping away,
 *  and lane velocity alone misses aside-stepping entirely (hold =
 *  0 while sideOff moves them 0.8 m/s sideways). The host measures
 *  the logic root position (lane/s/sideOff/hornOff), which carries
 *  no pose sway, and passes the result to pedEnteringCorridor the
 *  NEXT step (drive test runs before the walker update), so the
 *  value is one step old — declared, ~1-4 cm at aside speed.
 *  Guards: junk/dt<=0 -> zero; a displacement jump beyond
 *  2.5*dt+0.3 m is a respawn/teleport, not walking -> zero rather
 *  than a capped ghost velocity; magnitude capped at 2.5 m/s
 *  (fastest tempo walk ~1.9 + aside 0.8 combined diagonally);
 *  below 0.03 m/s reads as standstill. The 0.3 m/s sideOff decay
 *  stays under pedEnteringCorridor's 0.35 lateral floor, so a
 *  fading aside offset never predicts entry by itself. */
export const WALKER_VEL_CAP_MS = 2.5;
export function nextWalkerVelocity(prevX, prevZ, dispX, dispZ, dt) {
  const px = finite(prevX, NaN), pz = finite(prevZ, NaN);
  const dx = finite(dispX, NaN), dz = finite(dispZ, NaN);
  const h = finite(dt, NaN);
  if (![px, pz, dx, dz, h].every(Number.isFinite) || h <= 0) return { x: 0, z: 0 };
  if (Math.hypot(dx, dz) > WALKER_VEL_CAP_MS * h + 0.3) return { x: 0, z: 0 };
  const alpha = 1 - Math.exp(-h / 0.08);
  let x = px + alpha * (dx / h - px);
  let z = pz + alpha * (dz / h - pz);
  const mag = Math.hypot(x, z);
  if (mag < 0.03) return { x: 0, z: 0 };
  if (mag > WALKER_VEL_CAP_MS) { x *= WALKER_VEL_CAP_MS / mag; z *= WALKER_VEL_CAP_MS / mag; }
  return { x, z };
}

/** Safe pull-away clearance (seq981/983): a walker beside the body at
 *  side=1.1 m leaves only 0.15 m to the flank (half width 0.95), less
 *  than a body radius, so pulling away would visually clip them. Safe
 *  side is 0.95 + 0.25 body radius + 0.25 clearance = 1.45 m. Only a
 *  pull-away from (near) standstill is held — the host steps the
 *  walker aside after 1 s of pedal, so this never deadlocks — while
 *  passing a walker already at speed is a near miss, not a wall. */
export const PED_SAFE_SIDE = 1.45;
export function pedClearanceBlock(along, side, intended, speed = 0) {
  const a = finite(along, NaN), s = finite(side, NaN);
  if (!intended || !Number.isFinite(a) || !Number.isFinite(s)) return false;
  if (Math.abs(finite(speed)) >= 0.35) return false;
  return Math.abs(a) <= 2.35 && Math.abs(s) < PED_SAFE_SIDE;
}

/** Graded emergency braking toward a pedestrian: apply the
 *  gentle-early profile, never flipping sign and never an instant
 *  zero from speed (seq983 invisible-wall stop). A large dt (low
 *  FPS, seq999) is substepped at <=1/60 s so the profile strengthens
 *  gradually inside the step instead of one huge decel jump; dt is
 *  capped at the host's 0.25 s frame cap, so at most 15 substeps.
 *  The host still hard-holds at standstill so a held car cannot creep. */
export function pedBrakeSpeed(speed, dt) {
  const v = finite(speed);
  let left = Math.min(0.25, Math.max(0, finite(dt)));
  let mag = Math.abs(v);
  while (left > 0 && mag > 0) {
    const h = Math.min(left, 1 / 60);
    mag = Math.max(0, mag - pedBrakeDecel(mag) * h);
    left -= h;
  }
  return Math.sign(v) * mag;
}

/** Whether the host must freeze the car's POSITION while ped-braking.
 *  r199 froze it every step (reset to the pre-step position), which
 *  silently cancelled the r202 profile: speed decayed on the HUD but
 *  the car never travelled, an invisible wall at detection reach
 *  (~9.6 m at 30 km/h). Travel is the point of graded braking, so
 *  freeze only when the remaining travel no longer matters or safety
 *  does: near standstill (<=0.35 m/s, where r199's anti-creep hold
 *  belongs), or bumper gap already at the 1 m stop margin (a ped who
 *  stepped in late / walks toward the car: emergency hold, speed
 *  still decays in place). Unknown ahead fails safe to the old hold.
 *  ahead = blocker distance from car centre along travel direction. */
export function pedBrakeHoldPosition(speed, ahead) {
  if (!Number.isFinite(ahead)) return true;
  if (Math.abs(finite(speed)) <= 0.35) return true;
  return ahead - 2.35 <= PED_STOP_MARGIN;
}

/** Emergency partial-travel clamp (r230): a walker who starts from
 *  rest / steps in late already inside the 1 m stop margin used to
 *  hit pedBrakeHoldPosition's position freeze — speed decayed on
 *  the HUD while travel stayed flat for ~39 frames at 30 km/h, the
 *  invisible-wall contradiction. The stopping budget is already
 *  spent in that case, so no gradual profile can both travel
 *  consistently and keep the margin; what can be kept is an
 *  emergency floor and speed/travel agreement. Floor is 0.50 m of
 *  bumper-to-centre gap: walker body radius 0.35 m (corridor 1.3 =
 *  0.95 flank + 0.35) plus 0.15 m skin, the same centre-to-surface
 *  distance PED_SAFE_SIDE keeps laterally (1.45 - 0.95). The host
 *  detects after stepVehicle, so this chunk's proposed closing
 *  travel is clamped to what fits above the floor (partial travel
 *  along prev->pos, never backward past prev, never pushing a
 *  walker who is already inside the floor back out), and the
 *  closing speed is capped to allowedTravel/dt so the HUD speed
 *  is the speed the car actually travelled at. That speed cut is
 *  an emergency clamp, declared, not achievable braking: at
 *  30 km/h stepping in at 0.60 m gap it reads 8.3 -> 3.0 m/s in
 *  one 1/30 chunk, then 0 at the floor next chunk, instead of
 *  39 flat-travel frames. Only an actual drive hit feeds this
 *  (host tracks it separately; r234 predictive hits clamp to the
 *  full-margin PED_PREDICT_FLOOR_M instead, clearance-only blocks
 *  keep the old hold), near-standstill keeps the anti-creep
 *  freeze, and escaping motion (closing <= 0) is never capped.
 *  Inputs are closing magnitudes in the intended direction:
 *  closingSpeed = intended*speed after pedBrakeSpeed, aheadBefore
 *  = blocker centre distance before this chunk's travel (host
 *  reconstructs it as post-step ahead + proposed closing travel;
 *  a walker moving toward the car makes that an underestimate,
 *  i.e. the clamp errs toward less travel), closingTravel = the
 *  chunk's proposed closing displacement. Junk fails safe to a
 *  full stop, like pedBrakeHoldPosition. */
export const PED_EMERGENCY_FLOOR_M = 0.5; // bumper-to-centre, see above
/** Predictive floor (r234): a walker still OUTSIDE the corridor has
 *  not spent the stop margin yet, so a late predictive hit keeps
 *  the full 1 m margin instead of consuming it down to the 0.50 m
 *  emergency floor toward someone who may never enter (false
 *  positive at the kerb). Already inside the margin, allowed
 *  travel is zero and the speed cap reads 0 in one chunk — an
 *  emergency stop with honest speed, replacing the position
 *  freeze whose HUD decayed over flat travel (18 flat frames in
 *  the slow step-in sim). The 0.65 m skin over body radius also
 *  absorbs a walker closing along the axis during one late chunk
 *  (1.9 m/s x 0.1 s = 0.19 m) that the 0.15 m skin could not.
 *  Once they actually enter, the 0.50 m floor governs as before. */
export const PED_PREDICT_FLOOR_M = PED_STOP_MARGIN; // 1.0 m, see above
export function pedEmergencyStep(closingSpeed, aheadBefore, closingTravel, dt,
  floorM = PED_EMERGENCY_FLOOR_M) {
  const v = finite(closingSpeed, NaN), a = finite(aheadBefore, NaN);
  const travel = finite(closingTravel, NaN), h = finite(dt, NaN);
  const floor = finite(floorM, NaN);
  if (![v, a, travel, h, floor].every(Number.isFinite) || h <= 0 || floor < 0) {
    return { travel: 0, speed: 0, capped: true };
  }
  if (v <= 0 || travel <= 0) return { travel, speed: v, capped: false };
  const allowed = Math.min(travel, Math.max(0, a - 2.35 - floor));
  if (allowed >= travel) return { travel, speed: v, capped: false };
  return { travel: allowed, speed: Math.min(v, allowed / h), capped: true };
}

/** Genuine near miss, for the comfort/crash/toast penalty only (r209).
 *  The host used to fire that penalty from the moment of DETECTION:
 *  at 30 km/h detection is a ~7.2 m bumper gap, so a clean graded
 *  stop that ends 1.17 m short still ate comfort -18 + crash sfx
 *  twice (gap 6.95 m and again 1.25 m), three times from 60 km/h.
 *  Braking itself is unchanged; the scare is only charged when the
 *  car is actually close AND still closing fast: bumper gap within
 *  the 1 m stop margin and SIGNED closing speed (intended * speed,
 *  so braking forward with a walker behind never counts, and creep
 *  at <=1 m/s toward a held ped is not a near miss). Unknown ahead
 *  (clearance-only block beside the body) fails silent here, unlike
 *  the braking hold above which fails safe. The host latches this
 *  once per encounter. ahead = centre distance along travel. */
export function pedNearMiss(ahead, closingSpeed) {
  if (!Number.isFinite(ahead) || !Number.isFinite(closingSpeed)) return false;
  return ahead - 2.35 <= PED_STOP_MARGIN && closingSpeed > 1;
}

/** Throttle cut while ped-braking (r213, seq1045/1054). With the gas
 *  held, stepVehicle kept accelerating against the brake profile:
 *  the car reached the 1 m margin at ~19 km/h, position froze there
 *  and speed decayed in place (travel flat from ~0.9 s, r206 picture
 *  contradiction confirmed by host-order sim). Cutting drive input
 *  for the whole braking encounter lets the profile travel its own
 *  stopping distance and stop short of the margin. The host detects
 *  after stepVehicle, so the scale latches for the NEXT frame; one
 *  detection frame of throttle is inside the reach slack. Return is
 *  gradual (2.5/s, full in 0.4 s) so a walker stepping aside never
 *  launches the car. Hold also while the nearest blocker in the
 *  intended direction is within 4 m of centre: near standstill the
 *  detection reach shrinks below the stopped gap and the raw hit
 *  flickers, which would blip throttle back on at the ped's feet. */
export const PED_THROTTLE_RETURN_PER_S = 2.5;
export const PED_THROTTLE_HOLD_AHEAD_M = 4;
export const PED_THROTTLE_RELEASE_AHEAD_M = 4.5; // hysteresis: no blip at the 4 m edge
export function pedThrottleHeld(pedHit, nearestAhead, wasHeld = false) {
  const limit = wasHeld ? PED_THROTTLE_RELEASE_AHEAD_M : PED_THROTTLE_HOLD_AHEAD_M;
  return !!pedHit || (Number.isFinite(nearestAhead)
    && nearestAhead > 0.9 && nearestAhead <= limit);
}
/** Escaping away from the blocker is never throttled: a scale cut for
 *  a ped ahead must not delay reversing away from them (or vice versa).
 *  heldDir/intended are signs; unknown or same direction keeps scale. */
export function pedThrottleScaleFor(scale, heldDir, intended) {
  const dir = intended > 0 ? 1 : intended < 0 ? -1 : 0;
  if (dir && (heldDir === 1 || heldDir === -1) && dir !== heldDir) return 1;
  return clamp(finite(scale, 1), 0, 1);
}
export function nextPedThrottleScale(prevScale, held, dt) {
  if (held) return 0;
  const scale = clamp(finite(prevScale, 1), 0, 1);
  const step = Math.min(0.25, Math.max(0, finite(dt)));
  return Math.min(1, scale + PED_THROTTLE_RETURN_PER_S * step);
}

/** Which way to rotate the nose to escape a wall/traffic car the taxi
 *  is pressed against (r199 seq994: straight gas into an overlapping
 *  collider/traffic car held speed ~0 for 17.6 s; the old escape needed
 *  the player to also steer >0.3, so a straight hold never escaped).
 *  fx,fz = taxi forward, nx,nz = push-out normal (away from blocker).
 *  Returns the sign to ADD to heading (host convention: heading +=
 *  sign * dt * rate turns the nose toward the nearer tangent), or 0
 *  when already tangent / inputs are junk. Head-on ties break to +1
 *  deterministically so the car always picks a side and leaves. */
export function collideEscapeSteer(fx, fz, nx, nz) {
  const f = [finite(fx, NaN), finite(fz, NaN)], n = [finite(nx, NaN), finite(nz, NaN)];
  if (![...f, ...n].every(Number.isFinite)) return 0;
  const fl = Math.hypot(f[0], f[1]), nl = Math.hypot(n[0], n[1]);
  if (fl < 1e-6 || nl < 1e-6) return 0;
  const ux = f[0] / fl, uz = f[1] / fl, vx = n[0] / nl, vz = n[1] / nl;
  const dot = ux * vx + uz * vz;
  if (dot > 0.7) return 0; // already facing away from the blocker
  if (dot > -0.25) {
    // Side press (r205 corner: wall ahead + wall beside, last push
    // normal sideways): turn the nose toward the push-out normal,
    // i.e. away from the walled side. Returning 0 here latched the
    // deterministic +1 and rotated the nose INTO the side wall.
    const crossN = ux * vz - uz * vx;
    return crossN === 0 ? 0 : -Math.sign(crossN);
  }
  // Tangents to the blocker face; pick the one nearer the nose.
  const t1 = [-vz, vx], t2 = [vz, -vx];
  const t = (ux * t1[0] + uz * t1[1]) >= (ux * t2[0] + uz * t2[1]) ? t1 : t2;
  const cross = ux * t[1] - uz * t[0];
  return cross === 0 ? 1 : -Math.sign(cross);
}

/** Stuck-escape state machine (r205, live r198/r199: gas held 8-26 s
 *  in manual 1 and D1, speed 0, distance fixed, handbrake off, FPS
 *  1-2; reverse had moved the car once, forward stayed dead).
 *  Three r203 defects, proven by simulation from the game code:
 *  1. The stuck timer required |speed| < 0.35, but pressing into a
 *     traffic car equilibrates speed at ~0.34 and crosses 0.35 every
 *     few chunks (accel +0.09/chunk at dt 1/32, push-back x0.4 only
 *     above 0.35) — each crossing reset the timer, so the 1.5 s
 *     escape never started against traffic at low FPS.
 *  2. Speed was killed x0.25 every chunk until 1.5 s of stuck, and
 *     at FPS 1 the sim runs at 0.25x real time, so rotation began
 *     ~6 s in and the car then rotated at 0.9 rad/s sim with almost
 *     no translation — a wall escape took most of the 26 s hold.
 *  3. In a corner (wall ahead + wall beside) the push normal flips
 *     between faces, the recomputed escape sign flips with it, and
 *     after 1.5 s speed stopped being killed at all: the trapped
 *     car built 13-29 m/s of phantom speed at a fixed position.
 *  Fix: pressed = gas + blocker + creep speed (<= 1.35, the cap
 *  plus one chunk of accel), stuck threshold 0.6 s sim, rotation
 *  1.5 rad/s with the sign LATCHED, speed capped at creep instead
 *  of killed so the tangent component actually translates the car,
 *  and if rotation makes no positional progress for 1.4 s sim
 *  (corner: latched side is the walled side) the sign flips once
 *  per no-progress window. A zero/perpendicular normal (grade-only
 *  press, side press) turns deterministically instead of never.
 *  State { stuckS, sign, flipT, anchorX, anchorZ } is mutated and
 *  returned with { rotateRate, creepCap } for the host chunk. */
export const ESCAPE_CREEP_MS = 1.2;
export const ESCAPE_STUCK_S = 0.6;
export const ESCAPE_ROTATE_RATE = 1.5;
export function nextEscape(state, input = {}) {
  const st = state && typeof state === 'object' ? state
    : { stuckS: 0, sign: 0, flipT: 0, anchorX: 0, anchorZ: 0 };
  const dt = clamp(finite(input.dt), 0, 0.25);
  const speed = finite(input.speed);
  const pressed = !!input.gas && !!input.blocker &&
    (Math.abs(speed) <= ESCAPE_CREEP_MS + 0.15 || st.stuckS > ESCAPE_STUCK_S);
  if (!pressed) {
    // Brief blocker gap while gas stays held (tangent chunk in a
    // corner) must not reset the latch and re-pick the opposite
    // sign: decay instead, reset only on release or full decay.
    if (input.gas && st.stuckS > 0) {
      st.stuckS = Math.max(0, st.stuckS - dt * 2);
      if (st.stuckS > 0)
        return { state: st, rotateRate: 0, creepCap: 0, pressed: false };
    }
    st.stuckS = 0; st.sign = 0; st.flipT = 0; st.flips = 0;
    return { state: st, rotateRate: 0, creepCap: 0, pressed: false };
  }
  st.stuckS += dt;
  if (st.stuckS <= ESCAPE_STUCK_S)
    return { state: st, rotateRate: 0, creepCap: ESCAPE_CREEP_MS, pressed: true };
  if (!st.sign) {
    st.sign = collideEscapeSteer(input.fx, input.fz, input.nx, input.nz) || 1;
    st.flipT = 0; st.anchorX = finite(input.x); st.anchorZ = finite(input.z);
  }
  st.flipT += dt;
  const moved = Math.hypot(finite(input.x) - st.anchorX,
    finite(input.z) - st.anchorZ);
  // One flip per press episode: in a corner the centre stays pinned
  // while the nose sweeps, so displacement alone would flip back and
  // forth forever; the first flip picks the open side and keeps it.
  if (st.flipT > 1.4 && moved < 0.35 && !(st.flips > 0)) {
    st.sign = -st.sign; st.flipT = 0; st.flips = (st.flips || 0) + 1;
    st.anchorX = finite(input.x); st.anchorZ = finite(input.z);
  } else if (moved >= 0.35) {
    // Real progress: re-anchor so a later corner gets its own window.
    st.flipT = 0; st.anchorX = finite(input.x); st.anchorZ = finite(input.z);
  }
  return { state: st, rotateRate: st.sign * ESCAPE_ROTATE_RATE,
    creepCap: ESCAPE_CREEP_MS, pressed: true };
}

/** Pedestrian aside step (r205): lateral delta away from the taxi
 *  centre for one chunk. fx,fz = taxi forward; side = the walker's
 *  signed lateral offset (host convention side = dx*fz - dz*fx, so
 *  the +side unit vector is (fz, -fx)). Dead-ahead (side ~ 0) steps
 *  to the +side deterministically. The host must apply this to the
 *  walker's persistent path state (sideOff/s), NOT only to the
 *  mesh: the walker update rewrites mesh.position from lane/s/
 *  sideOff every chunk, which erased the r199 mesh-only aside and
 *  left a walker standing in the 1.40-1.45 m clearance band (past
 *  the walker AI's 1.4 m car-hold box, inside PED_SAFE_SIDE)
 *  blocking both directions forever. */
export function pedAsideDelta(fx, fz, side, rate, dt) {
  const sgn = finite(side) >= 0 ? 1 : -1;
  const step = clamp(finite(rate), 0, 3) * clamp(finite(dt), 0, 0.25);
  return { dx: finite(fz) * sgn * step, dz: -finite(fx) * sgn * step, sign: sgn };
}

/** Which drive button is geometrically under a pointer (r205,
 *  seq1036: pointerdown landed on #touha-look over the gas button,
 *  gas dead in gear 1/D1 with handbrake off). The host capture guard
 *  forwards such a press to the button it visually hit. buttons:
 *  [{ action, rect:{left,right,top,bottom}, hidden, disabled }].
 *  Pad matches the buttons' expanded touch area; on overlap the
 *  smallest button wins so a pedal never steals a neighbour. */
export function buttonAtPoint(buttons, x, y, pad = 5) {
  const px = finite(x, NaN), py = finite(y, NaN);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
  let best = null, bestArea = Infinity;
  for (const b of buttons ?? []) {
    if (!b || b.hidden || b.disabled || !b.rect) continue;
    const r = b.rect;
    if (!(r.width >= 8) && !(r.right - r.left >= 8)) continue;
    if (px < r.left - pad || px > r.right + pad ||
        py < r.top - pad || py > r.bottom + pad) continue;
    const area = (r.right - r.left) * (r.bottom - r.top);
    if (area < bestArea) { bestArea = area; best = b.action ?? null; }
  }
  return best;
}

/** Frame-measured auto quality degradation (r199 seq994: quality=high
 *  at fps 4, frame 247.6 ms — nothing ever stepped it down). Pure state
 *  machine the host feeds one rendered frame at a time:
 *  state { quality, explicit, slowMs, cooldownMs } + frameMs ->
 *  { quality, explicit, slowMs, cooldownMs, changed, reason }.
 *  A frame slower than 50 ms (<20 fps) accumulates its real duration;
 *  3 s of sustained slow frames steps high->medium, another 4 s steps
 *  medium->low, with a 4 s cooldown after each step to measure the
 *  effect before stepping again. Fast frames decay the accumulator so
 *  a single hitch never degrades. An explicit in-session user choice
 *  (explicit:true) and already-low (mobile boot) never degrade. */
export function nextAutoQuality(state = {}, frameMs = 0) {
  const quality = ['low', 'medium', 'high'].includes(state.quality) ? state.quality : 'medium';
  const explicit = !!state.explicit;
  let slowMs = Math.max(0, finite(state.slowMs));
  let cooldownMs = Math.max(0, finite(state.cooldownMs));
  const ms = Number.isFinite(frameMs) ? Math.min(1000, Math.max(0, frameMs)) : 0;
  const out = (q, changed, reason) => ({ quality: q, explicit, slowMs, cooldownMs, changed, reason });
  if (explicit || quality === 'low' || ms <= 0) return out(quality, false, explicit ? 'explicit' : quality === 'low' ? 'already-low' : 'no-frame');
  if (cooldownMs > 0) { cooldownMs = Math.max(0, cooldownMs - ms); slowMs = 0; return out(quality, false, 'cooldown'); }
  if (ms > 50) slowMs += ms; else slowMs = Math.max(0, slowMs - ms * 2);
  const need = quality === 'high' ? 3000 : 4000;
  if (slowMs >= need) {
    const next = quality === 'high' ? 'medium' : 'low';
    slowMs = 0; cooldownMs = 4000;
    return out(next, true, `sustained-slow-frames>${need}ms`);
  }
  return out(quality, false, slowMs > 0 ? 'accumulating' : 'fast');
}

/** Impact damage from the velocity component that actually closes
 *  the gap, not total speed (ghost hit 3%, Touha seq1869: damage with
 *  no clear obstacle). The host used to charge |speed| * 0.7 for any
 *  wall/bollard/median contact whose into-component exceeded
 *  0.01 m/s, so a near-parallel graze at 4.3 m/s dealt exactly 3.0%
 *  plus a crash toast for an obstacle barely touched; and traffic
 *  hits charged clamp(2 + |player| + 0.5 * traffic, 3, 12) gated on
 *  either absolute speed > 3, so same-direction side overlap from
 *  OBB padding (~5-6 cm/side) at road speed was a full crash, while
 *  that formula can never deal exactly 3 from 0 (minimum ~3.5).
 *  Head-on numbers are preserved: wall into = speed, traffic closing
 *  = sum of approach speeds. A graze (into/closing <= 1.2-1.5 m/s)
 *  separates with no damage and no crash event. */
export function wallImpactDamage(intoMs) {
  const into = finite(intoMs);
  // Continuous ramp above the graze threshold (Touha seq1897: a hard
  // gate jumped 0 -> 0.84% at 1.2 m/s). Full rate from into >= 4.
  return clamp(into * 0.7 * clamp((into - 1.2) / 2.8, 0, 1), 0, 100);
}
export function trafficImpactDamage(closingMs) {
  const closing = finite(closingMs);
  const ramp = clamp((closing - 1.5) / 2.5, 0, 1); // full rate from closing >= 4
  return {
    player: clamp(closing * 0.9 * ramp, 0, 12),
    traffic: clamp((2 + closing * 1.2) * ramp, 0, 18),
  };
}
/** Is this impact a crash EVENT (toast + crash sfx + comfort hit), or
 *  just a scrape that quietly adds its tiny damage? The ramp above
 *  made damage continuous, but the host still fired the full crash
 *  toast for any damage > 0, so an into-component of 1.3 m/s dealt
 *  0.03% damage with a "you crashed" toast and a comfort hit — the
 *  ghost's last piece (Touha seq1899 asked exactly this). The event
 *  now needs damage >= 0.5%, which both formulas reach at an
 *  into/closing component of ~2.1 m/s; below that the host keeps the
 *  0.8 s damage cooldown and the __tamerImpact log, nothing else. */
export function impactEvent(damage) {
  return finite(damage) >= 0.5;
}
/** Speed after wall contact (tamer-1104, Touha seq1872 speedo 5-6
 *  trapped creep). The host cap was gated on (gas || brake), so idle
 *  creep — no pedals by definition — drove into a wall and kept its
 *  creep speed: collideOBB pinned the position while the speedo sat
 *  at ~6 km/h, the model read cruising creep (rpm ~909, load ~0.01,
 *  no converter stall), and wallImpactDamage(~1.68) charged ~0.20%
 *  every 0.8 s cooldown with no toast. A pedal-free coast head-on
 *  into a wall likewise never decayed. Pressed (gas/brake) keeps the
 *  r205 behaviour exactly: fast hit scrubs x0.25, creep band caps at
 *  ESCAPE_CREEP_MS so the tangent component can slide the car out.
 *  Unpressed: a graze (into under 35% of speed) slides untouched, a
 *  creep-band head-on stops dead so the converter stalls against
 *  the wall (slip heat/wear/load, speedo 0, no repeated damage),
 *  and a fast head-on scrubs x0.25 like a pressed hit. intoMs is
 *  the into-wall component, positive into the wall. */
export function blockedContactSpeed(speed, intoMs, pressed) {
  const v = finite(speed);
  const into = finite(intoMs);
  if (into <= 0.01) return v;
  if (pressed) {
    return Math.abs(v) > ESCAPE_CREEP_MS + 0.15 ? v * 0.25
      : Math.sign(v) * Math.min(Math.abs(v), ESCAPE_CREEP_MS);
  }
  if (into < 0.35 * Math.abs(v)) return v; // graze: slide along it
  // Creep settles ~1.68 m/s (taxi target ~1.95), above the pressed
  // escape cap, so the unpressed stop band runs to 2.0 m/s.
  return Math.abs(v) <= 2.0 ? 0 : v * 0.25;
}

/** Speeds after traffic contact (tamer-1134, declared open in
 *  seq1934/1936: trapped creep vs a traffic car capped at
 *  ESCAPE_CREEP_MS). The wall fix left this twin: pedal-free idle
 *  creep (~1.68 m/s) into a stopped traffic car was cut x0.4 once,
 *  then capped at 1.2 m/s while separation pinned the position —
 *  speedo 4.32 km/h standing still, rpm ~968, load ~0.10, the model
 *  reading a slow roll instead of a converter stall. Following a
 *  car moving at 0.5 m/s was worse: preTraffic > 0.35 cut BOTH cars
 *  x0.4 even though closing was only ~1.18 m/s. Pressed (gas/brake)
 *  and fast unpressed hits keep the old host rule exactly (x0.4
 *  both above the band, escape cap inside it). Unpressed in the
 *  creep band removes only the closing component: into a stopped
 *  car that is the whole speed (stop, converter stalls), behind a
 *  car moving away it leaves exactly that car's speed (queue
 *  creep), and a side graze keeps most of its speed and slides.
 *  When closing exceeds the player's own speed the traffic car is
 *  the one closing (rear-end / oncoming), so it scrubs x0.4 as
 *  before; a separating creep contact is left alone. closingMs is
 *  the approach speed along the contact normal, positive closing. */
export function trafficContactSpeed(speed, closingMs, pressed, trafficSpeed) {
  const v = finite(speed);
  const closing = finite(closingMs);
  const t = finite(trafficSpeed);
  // Separating / zero-closing contact is untouched in every branch
  // (tamer-1149): the pressed/fast branch used to scrub x0.4 per host
  // frame even when the cars were moving apart, so cruising alongside
  // at 8 vs 6 m/s with closing 0 (OBB padding overlap, zero damage)
  // collapsed both to ~0.2 m/s in 4 frames, and a car passing a
  // stopped, brake-pressed taxi at 6 m/s was cut to 0.15 m/s. The
  // wall twin blockedContactSpeed already returned early on
  // into <= 0.01; this is the same guard. Real hits (closing > 0.01)
  // keep every rule below exactly.
  if (closing <= 0.01) return { player: v, traffic: t };
  if (pressed || Math.abs(v) > 2.0) {
    // Side graze slides untouched (tamer-1204): pressed is the normal
    // driving state, so a near-parallel scrape alongside traffic —
    // 8 vs 6 m/s, closing 0.42 m/s from ~3 deg of steering into the
    // side, trafficImpactDamage exactly 0 — scrubbed BOTH cars x0.4
    // per host frame and collapsed them to 0.20/0.15 m/s in 4 frames,
    // a full crash stop for a touch the damage model calls nothing.
    // Same graze test as the wall twin (closing under 35% of speed),
    // capped at the zero-damage band (closing <= 1.5): above it the
    // hit is real and scrubs exactly as before, and head-on/creep
    // contacts (closing ~ speed) never pass the ratio. Unpressed
    // creep keeps removing only the closing component below.
    if (closing <= 1.5 && closing < 0.35 * Math.abs(v))
      return { player: v, traffic: t };
    return Math.abs(v) > ESCAPE_CREEP_MS + 0.15 || t > 0.35
      ? { player: v * 0.4, traffic: t * 0.4 }
      : { player: Math.sign(v) * Math.min(Math.abs(v), ESCAPE_CREEP_MS), traffic: t };
  }
  return {
    player: Math.sign(v) * Math.max(0, Math.abs(v) - closing) || 0, // || 0 kills -0
    traffic: closing > Math.abs(v) ? t * 0.4 : t,
  };
}
