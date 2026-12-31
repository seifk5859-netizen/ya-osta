// src/roads/signals.mjs — إشارات تقاطعات مرئية + طاعة ترافيك (r187 تامر وصّل signalGapFor في stepTraffic)
// Visible Egyptian junction traffic lights, instanced, driven by ONE pure
// phase clock shared by the visual heads and (when wired) stepTraffic.
//
// IMPORTANT naming correction, verified on main 2648c90:
//   traffic.mjs signalFor(graph, v) is the per-vehicle TURN INDICATOR
//   (غماز: -1 left / 0 off / +1 right, blinked by signalBlink at 1.5 Hz,
//   consumed in index.html ~line 4218 via setIndicator). It is NOT a
//   junction signal phase and must not drive signal heads: it differs per
//   vehicle and says nothing about right of way. There is currently NO
//   junction phase anywhere in traffic.mjs/index.html; junction priority
//   is yieldGap() inside stepTraffic. So this module introduces the phase
//   clock (signalPhaseAt) as the single sync source: heads render it and
//   signalGapFor() lets traffic obey the same state. Shipping heads
//   without signalGapFor wired would show reds that AI cars drive through.
//
// Geometry grounded in main: roadCenters -180..180 step 60 (city.mjs
// CITY_SIZE 360 / BLOCK 60), ROAD_W 14 (half 7), zebra band 7.3..10.7 m
// from junction centre spanning +/-6.3 m (markings.mjs ZEBRA), stop line
// 12.2 m from centre on the approach lane only (right-hand traffic,
// LANE_OFFSET 3.4). Pole on the far-side corner sidewalk but pushed
// 11.2 m along the travel axis (8.2 m across it): the old (+/-8.2,+/-8.2)
// spot sits ON the diagonal curb ramp (markings.mjs planCurbRamps:
// centre 8.6/8.6, footprint reaches the corner diagonal), blocking the
// wheelchair/pedestrian path (seq961). At 11.2/8.2 the pole is clear of
// the ramp footprint (lateral 2.12 m off its centreline, past its top
// edge), outside both zebra spans (cross offset 8.2 > 6.3, far offset
// 11.2 > 10.7 band end) and off the asphalt, ~23.4 m ahead of the stop
// line and still 4.8 m to the driver's side of the lane centre
// (~11.6 deg off-axis from the stop line, head facing the approach). One head per pole, facing
// its approach. Egyptian street furniture: dark pole with yellow/black
// warning bands at the base, black 3-section head (400 mm lenses, r199) with
// visor hoods, yellow backplate + white border, head centre ~3.3 m.

export const SIGNAL = Object.freeze({
  poleOffset: 8.2,      // cross-axis corner offset from junction centre
  poleFarOffset: 11.2,  // travel-axis offset: clears the diagonal ramp
  poleHeight: 5.75, // raised for mast arm over lane (packet at); r199 +0.15 for bigger head
  poleRadius: 0.09,
  headCentreY: 3.3,
  // r199: 400 mm lenses + bigger housing — 300 mm heads read as tiny
  // dots from the stop line (~23 m) against buildings/sky (Seif:
  // «لا إشارات مقنعة»). Egyptian main-road signals use 400 mm.
  headW: 0.42, headH: 1.08, headD: 0.30,
  lensRadius: 0.17,     // ~340-400 mm lens class
  lensPitch: 0.36,      // red/amber/green centres at +pitch/0/-pitch
  borderPlate: 0.11,    // r199 white reflective border half-extra around yellow backplate
  stopOffset: 12.2,     // = markings.mjs ZEBRA.stopOffset
  // phase timing (s): NS green, NS amber, all-red, EW green, EW amber, all-red
  green: 16, amber: 3, allRed: 2, // r187 تامر: إخلاء 5ث (أصفر+أحمر كلي) بدل 4 — ذيل آخر عربية أصفر كان يفضل في الصندوق 0.5-1.1ث على أخضر العرضي
});
// Mast arm (packet at): from the corner pole over the approach lane
// (lateral 8.2 -> lane centre 3.4 = 4.8 m reach), second head hanging
// over the lane centre, bottom at 4.36 m — clears trucks/microbuses.
export const MAST = Object.freeze({
  armReach: 4.8, armY: 5.5, hangHeadCentreY: 4.9,
  hangClearance: 4.9 - 1.08 / 2, // 4.36 m under hanging head (r199 bigger head, raised arm)
});
export const SIGNAL_CYCLE = 2 * (SIGNAL.green + SIGNAL.amber + SIGNAL.allRed); // 42

const finite = (v, f) => (Number.isFinite(v) ? v : f);

/**
 * Phase at absolute time t (seconds, same clock the host passes to
 * stepTraffic). Deterministic, no state, no rnd: visual and traffic can
 * never disagree. offset shifts a junction (green-wave / stagger); keep
 * offsets identical in both consumers — planTrafficSignals stamps each
 * junction's offset and signalGapFor reads it back from the plan map.
 * Returns { ns: 'green'|'amber'|'red', ew: ..., tInCycle }.
 * Invariant: ns and ew are never non-red together; amber always precedes
 * red; 1 s all-red clearance between axes.
 */
export function signalPhaseAt(t, offset = 0) {
  const c = SIGNAL_CYCLE;
  const x = (((finite(t, 0) + finite(offset, 0)) % c) + c) % c;
  const G = SIGNAL.green, A = SIGNAL.amber, R = SIGNAL.allRed;
  let ns = 'red', ew = 'red';
  if (x < G) ns = 'green';
  else if (x < G + A) ns = 'amber';
  else if (x < G + A + R) { /* all-red */ }
  else if (x < 2 * G + A + R) ew = 'green';
  else if (x < 2 * G + 2 * A + R) ew = 'amber';
  return { ns, ew, tInCycle: x };
}

/** Seconds until the given axis next turns green (for a future countdown
 *  display, common on Cairo signals; not rendered in this prototype). */
export function secondsToGreen(t, axis, offset = 0) {
  const c = SIGNAL_CYCLE;
  const x = (((finite(t, 0) + finite(offset, 0)) % c) + c) % c;
  const start = axis === 'ns' ? 0 : SIGNAL.green + SIGNAL.amber + SIGNAL.allRed;
  return (start - x + c) % c;
}

/** Countdown seconds shown beside each head (packet av): whole seconds
 *  left in the axis's CURRENT state — green counts to amber, amber to
 *  red, red to green — the Cairo-style timer drivers actually read.
 *  Same phase clock as heads + traffic obedience, so the number can
 *  never disagree with the lens beside it. Range 1..23 (red = cycle -
 *  green - amber), always two digits. */
export function countdownSeconds(t, axis, offset = 0) {
  const c = SIGNAL_CYCLE, G = SIGNAL.green, A = SIGNAL.amber, R = SIGNAL.allRed;
  const x = (((finite(t, 0) + finite(offset, 0)) % c) + c) % c;
  const start = axis === 'ns' ? 0 : G + A + R;
  const y = (((x - start) % c) + c) % c; // seconds since this axis turned green
  const rem = y < G ? G - y : y < G + A ? G + A - y : c - y;
  return Math.max(1, Math.ceil(rem - 1e-9));
}
// Seven-segment digit patterns [a,b,c,d,e,f,g], top/right-upper/right-
// lower/bottom/left-lower/left-upper/middle — rendered as instanced
// boxes in the existing boxes bucket (+0 draw calls).
export const SEGMENTS = Object.freeze([
  [1,1,1,1,1,1,0],[0,1,1,0,0,0,0],[1,1,0,1,1,0,1],[1,1,1,1,0,0,1],
  [0,1,1,0,0,1,1],[1,0,1,1,0,1,1],[1,0,1,1,1,1,1],[1,1,1,0,0,0,0],
  [1,1,1,1,1,1,1],[1,1,1,1,0,1,1],
].map(r => Object.freeze(r)));
export const COUNTDOWN = Object.freeze({
  // packet aw (Touha seq1011): smaller panel beside the HANGING head
  // over the lane where the driver looks (local x from pole)
  panelX: -4.8 + 0.47, panelW: 0.44, panelH: 0.34,
  digitDx: 0.11, segLen: 0.125, segThick: 0.028, segHalfH: 0.12,
});
// Pedestrian signal (packet aw): box under the side head on the same
// pole, red standing / green walking figure from small boxes in the
// existing boxes bucket (+0 draw calls). Faces back across its own
// approach, serving pedestrians crossing THAT approach: green only
// while the cross axis is green with >4 s left (this approach held
// red), flashing red in the last 4 s (packet ax), never into amber/all-red.
export const PED = Object.freeze({
  // packet ax (Touha seq1024): taller box + smaller figures fully inside
  // it, unlit figure near-black so only the lit symbol reads from afar
  centreY: 2.26, boxW: 0.38, boxH: 0.76, boxD: 0.16, clearSeconds: 4,
  figCy: 0.185, unlitRed: 0x180605, unlitGreen: 0x05120a, flashHz: 2,
});
export function pedestrianState(t, axis, offset = 0) {
  const cross = axis === 'ns' ? 'ew' : 'ns';
  if (signalPhaseAt(t, offset)[cross] !== 'green') return 'red';
  // last clearSeconds of cross green: flashing red standing figure
  // (clearance — finish crossing, do not start), then solid red
  return countdownSeconds(t, cross, offset) > PED.clearSeconds ? 'green' : 'flash';
}
/** Flash on/off half-cycle for the clearance figure (packet ax). */
/** Packet ay: may a walker START crossing the approach of `axis` now?
 * Only on solid ped green. Red and flashing clearance both mean wait
 * at the curb; a walker already in the roadway is never held by this
 * (host checks it only at the curb threshold, so mid-road = finish). */
export function pedestrianMayStartCrossing(t, axis, offset = 0) {
  // fail closed: a corrupt clock/axis must hold walkers at the curb,
  // never wave them into traffic (pedestrianState(NaN) reads green
  // via its finite() fallback, which is fine for a lamp, not here)
  if (!Number.isFinite(t) || !Number.isFinite(offset)) return false;
  if (axis !== 'ns' && axis !== 'ew') return false;
  return pedestrianState(t, axis, offset) === 'green';
}
export function pedestrianFlashOn(t) {
  return Math.floor(finite(t, 0) * PED.flashHz) % 2 === 0;
}

// Approach table. dir = travel direction of the approach traffic.
// Pole corner = far-side right corner for right-hand traffic:
//   SB (+z, lane x=cx-3.4) -> SW pole; EB (+x, lane z=cz+3.4) -> SE;
//   NB (-z, lane x=cx+3.4) -> NE;     WB (-x, lane z=cz-3.4) -> NW.
// face = unit vector from head toward the approaching driver (head front).
// headingY follows the host convention (positionOnEdge headingY): a box
// whose front is local +z needs rotation.y = atan2(face.x, face.z).
export const APPROACHES = Object.freeze([
  Object.freeze({ id: 'SB', axis: 'ns', travel: { x: 0, z: 1 },  corner: { x: -1, z: 1 },  face: { x: 0, z: -1 } }),
  Object.freeze({ id: 'EB', axis: 'ew', travel: { x: 1, z: 0 },  corner: { x: 1, z: 1 },   face: { x: -1, z: 0 } }),
  Object.freeze({ id: 'NB', axis: 'ns', travel: { x: 0, z: -1 }, corner: { x: 1, z: -1 },  face: { x: 0, z: 1 } }),
  Object.freeze({ id: 'WB', axis: 'ew', travel: { x: -1, z: 0 }, corner: { x: -1, z: -1 }, face: { x: 1, z: 0 } }),
]);

/**
 * Which junctions get signals. Default 'main-avenues': the x=0 median
 * avenue and the z=0 avenue only (9 junctions on the 7x7 grid) — side
 * streets stay unsignalised priority junctions as today (yieldGap), which
 * is both realistic for Egypt and keeps the visible-red-but-AI-ignores-it
 * surface minimal until signalGapFor is wired. 'interior' = every
 * non-edge junction (25). Edge junctions (|c|=180, incl. the corniche
 * north row) never get signals: no approach exists from outside the city,
 * matching the zebra/stop-line exclusion in markings.mjs.
 * Offset: stagger by grid position so the whole city does not flip in
 * lockstep; 7 s per block along the avenue approximates a green wave at
 * ~8.6 m/s cruise on 60 m blocks. Deterministic from coordinates only.
 */
export function planTrafficSignals(roadCenters, { mode = 'main-avenues' } = {}) {
  const centers = [...new Set((Array.isArray(roadCenters) ? roadCenters : [])
    .filter(Number.isFinite))].sort((a, b) => a - b);
  const edge = Math.max(...centers.map(Math.abs), 0);
  const junctions = [], heads = [];
  for (const cx of centers) for (const cz of centers) {
    if (Math.abs(cx) === edge || Math.abs(cz) === edge) continue;
    if (mode === 'main-avenues' && cx !== 0 && cz !== 0) continue;
    const offset = ((cx + cz) / 60) * 7;
    const junction = { cx, cz, offset, key: `${cx},${cz}` };
    junctions.push(junction);
    for (const a of APPROACHES) {
      heads.push({
        junction: junction.key, cx, cz, offset,
        approach: a.id, axis: a.axis,
        // far offset on the travel axis, cross offset on the other:
        // NS approaches push z out, EW approaches push x out
        poleX: cx + a.corner.x * (a.axis === 'ew' ? SIGNAL.poleFarOffset : SIGNAL.poleOffset),
        poleZ: cz + a.corner.z * (a.axis === 'ns' ? SIGNAL.poleFarOffset : SIGNAL.poleOffset),
        faceX: a.face.x, faceZ: a.face.z,
        headingY: Math.atan2(a.face.x, a.face.z),
        // stop-line centre for this approach (matches markings.mjs:
        // approach lane only, 12.2 m before centre, lane offset 3.4 —
        // markings uses 3.1 for the painted bar centre; lane centre 3.4)
        stopX: cx - a.travel.x * SIGNAL.stopOffset + (a.axis === 'ns' ? -a.travel.z * 3.4 : 0),
        stopZ: cz - a.travel.z * SIGNAL.stopOffset + (a.axis === 'ew' ? a.travel.x * 3.4 : 0),
      });
    }
  }
  return { junctions, heads, byKey: new Map(junctions.map(j => [j.key, j])) };
}

/**
 * Gap (m, bumper to stop line) at which IDM should brake for the signal
 * ahead of vehicle v, or Infinity. Plug into stepTraffic exactly like
 * yieldGap: gap = min(gap, signalGapFor(...)) with leaderSpeed 0.
 * Needs the plan's byKey map + the same t the heads render with.
 * Rules: only before the stop line (past it = committed, never brake
 * inside the box); red always stops; amber stops only if a comfortable
 * stop is possible (braking distance at 2.5 m/s^2 + 1 m margin), else
 * proceed — no dilemma-zone slam. Axis from edge.vertical.
 */
export function signalGapFor(graph, v, t, byKey) {
  if (!graph || !v || !v.edge || v.turn || !byKey) return Infinity;
  const node = graph.nodes[v.edge.to];
  if (!node) return Infinity;
  const junction = byKey.get(`${node.x},${node.z}`);
  if (!junction) return Infinity;
  const axis = v.edge.vertical ? 'ns' : 'ew';
  const state = signalPhaseAt(t, junction.offset)[axis];
  if (state === 'green') return Infinity;
  const stopS = v.edge.length - SIGNAL.stopOffset;
  const halfLen = (Number.isFinite(v.length) && v.length > 0.5 && v.length < 12 ? v.length : 4.6) / 2; // r187 طول فاسد (100م) لا يمرّ
  const gap = stopS - (v.s + halfLen);
  if (gap <= 0) return Infinity; // already past the line: clear the box
  if (state === 'amber') {
    const speed = Math.max(0, finite(v.speed, 0));
    if (gap < speed * speed / (2 * 2.5) + 1) return Infinity;
  }
  return gap;
}
// signals-host.mjs — PROTOTYPE host wiring (packet ao facet04, local only).
// Builds ALL signal furniture in 3 InstancedMesh buckets (3 draw calls
// total, same pattern as the median-lamp/road-box buckets in index.html):
//   1. poles   CylinderGeometry(1,1,1,8,1,true) unit, per-instance scale:
//              pole + 2 yellow warning bands per pole (instanceColor).
//   2. boxes   BoxGeometry(1,1,1) unit: yellow backplate + black housing
//              + 3 visor hoods per head (instanceColor, rotated by headingY).
//   3. lenses  CircleGeometry(1,12) unit disc: 3 per head, MeshBasicMaterial
//              toneMapped:false, instanceColor = lit bright / unlit dark.
// Lens colours are rewritten ONLY when a junction's phase bucket changes
// (checked per frame as one integer compare per junction; at most a few
// junctions flip in the same frame), never per frame. No per-head meshes,
// no lights, no sprites/glow bucket. Deterministic: consumes no rnd, so
// city generation order is untouched. Pushes one AABB collider per pole
// (kind 'signal', same shape as lamp colliders) if a colliders array is
// passed. Returns { group, plan, update(t), stats } — host calls
// update(nowSeconds) once per frame with the SAME clock it passes to
// stepTraffic/signalGapFor, so heads and AI obedience cannot drift apart.
// NOTE: signalFor/signalBlink (turn indicators) are untouched by this.


const LIT = { red: 0xff2a1a, amber: 0xffb300, green: 0x22e06c };
const UNLIT = { red: 0x3a0f0c, amber: 0x3a2a08, green: 0x0c2e1a };
const POLE = 0x2e3438, BAND = 0xf2c230, HOUSING = 0x14181a, BACKPLATE = 0xf2c230;
const BORDER = 0xf0f0eb; // r199 white reflective border plate behind yellow backplate

export function buildTrafficSignals(THREE, roadCenters, { mode = 'main-avenues', colliders = null } = {}) {
  const plan = planTrafficSignals(roadCenters, { mode });
  const heads = plan.heads;
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // --- bucket 1: poles + warning bands (3 instances per head) ---
  const poleGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
  const poles = new THREE.InstancedMesh(poleGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8, metalness: .25 }),
    heads.length * 3);
  heads.forEach((h, i) => {
    dummy.quaternion.identity();
    dummy.position.set(h.poleX, SIGNAL.poleHeight / 2, h.poleZ);
    dummy.scale.set(SIGNAL.poleRadius, SIGNAL.poleHeight, SIGNAL.poleRadius);
    dummy.updateMatrix();
    poles.setMatrixAt(i * 3, dummy.matrix);
    poles.setColorAt(i * 3, color.setHex(POLE));
    // yellow bands at 0.55 m and 1.05 m (Egyptian pole warning stripes)
    [0.55, 1.05].forEach((y, k) => {
      dummy.position.set(h.poleX, y, h.poleZ);
      dummy.scale.set(SIGNAL.poleRadius + .012, .28, SIGNAL.poleRadius + .012);
      dummy.updateMatrix();
      poles.setMatrixAt(i * 3 + 1 + k, dummy.matrix);
      poles.setColorAt(i * 3 + 1 + k, color.setHex(BAND));
    });
    if (colliders) colliders.push({
      minX: h.poleX - .16, maxX: h.poleX + .16,
      minZ: h.poleZ - .16, maxZ: h.poleZ + .16, kind: 'signal', top: SIGNAL.poleHeight,
    });
  });
  poles.instanceMatrix.needsUpdate = true;
  if (poles.instanceColor) poles.instanceColor.needsUpdate = true;
  poles.castShadow = true;
  poles.computeBoundingSphere?.();
  group.add(poles);

  // --- bucket 2: border+backplate+housing+visors, mast arm+hanger,
  // hanging head + countdown + ped box + bracket/divider (44/head, +0 draws) ---
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }),
    heads.length * 44);
  heads.forEach((h, i) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, h.headingY, 0));
    const put = (slot, lx, ly, lz, sx, sy, sz, hex, tiltX = 0) => {
      // local frame: +z = head front (toward approaching driver)
      const off = new THREE.Vector3(lx, ly, lz).applyQuaternion(q);
      dummy.position.set(h.poleX + off.x, ly === null ? 0 : SIGNAL.headCentreY + off.y, h.poleZ + off.z);
      dummy.quaternion.copy(q).multiply(
        new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, 0, 0)));
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      boxes.setMatrixAt(i * 44 + slot, dummy.matrix);
      boxes.setColorAt(i * 44 + slot, color.setHex(hex));
    };
    // r199 white border plate (contrast vs sky/buildings) + yellow
    // backplate + housing, side head then hanging head
    put(0, 0, 0, -SIGNAL.headD / 2 - .045, SIGNAL.headW + 2 * SIGNAL.borderPlate, SIGNAL.headH + 2 * SIGNAL.borderPlate, .03, BORDER);
    put(1, 0, 0, -SIGNAL.headD / 2 - .02, SIGNAL.headW + .08, SIGNAL.headH + .08, .04, BACKPLATE);
    put(2, 0, 0, 0, SIGNAL.headW, SIGNAL.headH, SIGNAL.headD, HOUSING);
    // visor hoods: thin slabs over each lens, tilted down toward driver
    [SIGNAL.lensPitch, 0, -SIGNAL.lensPitch].forEach((dy, k) =>
      put(3 + k, 0, dy + SIGNAL.lensRadius + .02, SIGNAL.headD / 2 + .09,
        SIGNAL.lensRadius * 2 + .06, .03, .26, HOUSING, -.5));
    // mast arm: local -x points from pole toward the approach-lane
    // centre for every approach (verified SB/EB/NB/WB); arm at 5.5 m
    const armDy = MAST.armY - SIGNAL.headCentreY;
    const hangDy = MAST.hangHeadCentreY - SIGNAL.headCentreY;
    put(6, -MAST.armReach / 2, armDy, 0, MAST.armReach + .1, .14, .14, POLE);
    put(7, -MAST.armReach, (armDy + hangDy) / 2 + .24, 0, .06, .5, .06, POLE); // hanger
    put(8, -MAST.armReach, hangDy, -SIGNAL.headD / 2 - .045, SIGNAL.headW + 2 * SIGNAL.borderPlate, SIGNAL.headH + 2 * SIGNAL.borderPlate, .03, BORDER);
    put(9, -MAST.armReach, hangDy, -SIGNAL.headD / 2 - .02, SIGNAL.headW + .08, SIGNAL.headH + .08, .04, BACKPLATE);
    put(10, -MAST.armReach, hangDy, 0, SIGNAL.headW, SIGNAL.headH, SIGNAL.headD, HOUSING);
    [SIGNAL.lensPitch, 0, -SIGNAL.lensPitch].forEach((dy, k) =>
      put(11 + k, -MAST.armReach, hangDy + dy + SIGNAL.lensRadius + .02, SIGNAL.headD / 2 + .09,
        SIGNAL.lensRadius * 2 + .06, .03, .26, HOUSING, -.5));
    // countdown panel (packet av): housing + 14 seven-seg boxes, colours
    // repainted by update() when the displayed second changes; slots
    // remapped after the r199 shell (14 shell slots/head) to 14..28
    put(14, COUNTDOWN.panelX, hangDy + .1, -.02, COUNTDOWN.panelW, COUNTDOWN.panelH, .1, HOUSING);
    const segPos = [[0,.12,1],[.066,.06,0],[.066,-.06,0],[0,-.12,1],[-.066,-.06,0],[-.066,.06,0],[0,0,1]];
    for (let dgt = 0; dgt < 2; dgt++) segPos.forEach(([sx, sy, horiz], k) =>
      put(15 + dgt * 7 + k, COUNTDOWN.panelX + (dgt ? COUNTDOWN.digitDx : -COUNTDOWN.digitDx) + sx,
        hangDy + .1 + sy, .045,
        horiz ? COUNTDOWN.segLen : COUNTDOWN.segThick,
        horiz ? COUNTDOWN.segThick : COUNTDOWN.segHalfH * .875, .02, 0x1a0d08));
    // pedestrian signal slots 29 housing, 30-34 standing, 35-41 walking
    const pedDy = PED.centreY - SIGNAL.headCentreY;
    put(29, 0, pedDy, 0, PED.boxW, PED.boxH, PED.boxD, HOUSING);
    const fig = (slot, cy, parts) => parts.forEach(([dx, dy, w, h, tilt], k) => {
      const off = new THREE.Vector3(dx, pedDy + cy + dy, PED.boxD / 2 + .012).applyQuaternion(q);
      dummy.position.set(h.poleX + off.x, SIGNAL.headCentreY + off.y, h.poleZ + off.z);
      dummy.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, tilt || 0)));
      dummy.scale.set(w, h, .02); dummy.updateMatrix();
      boxes.setMatrixAt(i * 44 + slot + k, dummy.matrix);
      boxes.setColorAt(i * 44 + slot + k, color.setHex(0x1a0d08));
    });
    // packet ax: countdown bracket — horizontal bar from the hanging
    // head shell to the panel top so the timer is visibly mounted, and
    // a divider bar between the two ped figures
    put(42, COUNTDOWN.panelX - .15,
      hangDy + .1 + COUNTDOWN.panelH / 2 + .025, -.02, .62, .05, .05, POLE);
    put(43, 0, pedDy, PED.boxD / 2 + .006, PED.boxW - .04, .025, .012, 0x3a3f45);
    fig(30, PED.figCy, [[0,.095,.05,.05,0],[0,.015,.04,.115,0],[-.03,-.075,.035,.095,.12],[.03,-.075,.035,.095,-.12],[0,-.005,.095,.03,0]]);
    fig(35, -PED.figCy, [[.018,.095,.05,.05,0],[0,.015,.04,.115,-.25],[-.048,-.072,.035,.1,.6],[.052,-.068,.035,.1,-.5],[-.052,0,.03,.095,-.55],[.048,.008,.03,.095,.5],[0,-.025,.045,.045,0]]);
  });
  boxes.instanceMatrix.needsUpdate = true;
  if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
  boxes.castShadow = true;
  boxes.computeBoundingSphere?.();
  group.add(boxes);

  // --- bucket 3: lenses (6 per head: side + hanging, phase-updated) ---
  const lenses = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    heads.length * 6);
  const lensKind = ['red', 'amber', 'green']; // top to bottom, as in Egypt
  heads.forEach((h, i) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, h.headingY, 0));
    lensKind.forEach((kind, k) => {
      const dy = SIGNAL.lensPitch * (1 - k);
      // side head lens, then hanging head lens over the lane centre
      [[0, SIGNAL.headCentreY, 0], [-MAST.armReach, MAST.hangHeadCentreY, 3]]
        .forEach(([lx, cy, slot]) => {
          const off = new THREE.Vector3(lx, dy, SIGNAL.headD / 2 + .005).applyQuaternion(q);
          dummy.position.set(h.poleX + off.x, cy + off.y, h.poleZ + off.z);
          dummy.quaternion.copy(q);
          dummy.scale.set(SIGNAL.lensRadius, SIGNAL.lensRadius, 1);
          dummy.updateMatrix();
          lenses.setMatrixAt(i * 6 + slot + k, dummy.matrix);
          lenses.setColorAt(i * 6 + slot + k, color.setHex(UNLIT[kind]));
        });
    });
  });
  lenses.instanceMatrix.needsUpdate = true;
  lenses.computeBoundingSphere?.();
  group.add(lenses);

  // phase-bucket cache: junction key -> "ns/ew" string last painted
  const painted = new Map();
  function update(t) {
    let dirty = false;
    for (const j of plan.junctions) {
      const phase = signalPhaseAt(t, j.offset);
      const cd = { ns: countdownSeconds(t, 'ns', j.offset), ew: countdownSeconds(t, 'ew', j.offset) };
      const bucket = `${phase.ns}/${phase.ew}:${cd.ns}/${cd.ew}:${pedestrianFlashOn(t) ? 1 : 0}`;
      if (painted.get(j.key) === bucket) continue;
      painted.set(j.key, bucket);
      heads.forEach((h, i) => {
        if (h.junction !== j.key) return;
        const state = phase[h.axis];
        lensKind.forEach((kind, k) => {
          lenses.setColorAt(i * 6 + k,
            color.setHex(kind === state ? LIT[kind] : UNLIT[kind]));
          lenses.setColorAt(i * 6 + 3 + k,
            color.setHex(kind === state ? LIT[kind] : UNLIT[kind]));
        });
        const ped = pedestrianState(t, h.axis, j.offset);
        const redLit = ped === 'red' || (ped === 'flash' && pedestrianFlashOn(t));
        for (let k = 0; k < 5; k++) boxes.setColorAt(i * 44 + 30 + k,
          color.setHex(redLit ? LIT.red : PED.unlitRed));
        for (let k = 0; k < 7; k++) boxes.setColorAt(i * 44 + 35 + k,
          color.setHex(ped === 'green' ? LIT.green : PED.unlitGreen));
        const val = cd[h.axis];
        [Math.floor(val / 10), val % 10].forEach((digit, dgt) =>
          SEGMENTS[digit].forEach((on, k) =>
            boxes.setColorAt(i * 44 + 15 + dgt * 7 + k,
              color.setHex(on ? LIT[state] : 0x1a0d08))));
      });
      dirty = true;
    }
    if (dirty) { if (lenses.instanceColor) lenses.instanceColor.needsUpdate = true; if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true; }
    return dirty;
  }
  update(0);

  const stats = {
    mode, junctions: plan.junctions.length, heads: heads.length,
    drawCalls: 3,
    instances: { poles: heads.length * 3, boxes: heads.length * 44, lenses: heads.length * 6 },
    countdownPanels: heads.length, pedestrianSignals: heads.length,
    // approx tris: pole cyl 8seg open = 16, box = 12, lens disc 12seg = 12
    tris: heads.length * (3 * 16 + 44 * 12 + 6 * 12),
  };
  return { group, plan, update, stats };
}
