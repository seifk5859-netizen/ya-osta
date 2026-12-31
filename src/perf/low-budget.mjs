// Low performance budget counter (perf slice).
//
// Pure code counter + frustum simulation: no THREE import, works on
// the real scene graph in the browser and on stub graphs in tests.
// It counts what the renderer would submit in the main pass:
// visible meshes whose bounding sphere intersects the camera
// frustum (frustumCulled=false always counts), one draw per mesh
// (per material group when geometry.groups + material array), and
// triangles from the index/position count, drawRange and instance
// count. Shadow pass is excluded: Low disables shadows entirely.
// This is a code counter, not a device/FPS measurement.

export const LOW_BUDGET = Object.freeze({
  drawCalls: 80,
  triangles: 200_000,
});

// Distance LOD radii the host applies on Low (index.html cull loop
// + traffic far proxy), kept here so tests pin the same numbers.
export const LOW_LOD = Object.freeze({
  // r205: live desktop r198/r199 was FPS1-2 at 76 draws/159,576
  // tris, so Low distance tiers close in. Far vehicle proxy is
  // the same low silhouette merged into 1 draw (wheels static,
  // no blinking indicator), so 30m costs detail, not shape.
  trafficHideM: 72,
  walkerHideM: 42,
  trafficFarOnM: 30,
  trafficFarOffM: 24,
  castHideM: 80, // unchanged: cast-scene not in this slice
  cityChunkHideM: 190,
  cityOpeningHideM: 170,
  personFarOnM: 20,
  personFarOffM: 15,
});

// r205 render caps applied from the FIRST frame (host boot +
// applyQuality share this table, so a quality drop and a cold
// start land on identical pixelRatio/shadow/fog/far/hide radii).
// Low pixelRatio 0.9 = 19% fewer shaded pixels than 1.0; HUD is
// DOM and stays sharp. High is capped at 1.25 (was 1.6).
export const QUALITY_CAPS = Object.freeze({
  low: Object.freeze({ pixelRatio: 0.9, shadow: false, shadowMap: 512,
    shadowHalfM: 55, fogNearM: 80, fogFarM: 260, cameraFarM: 340,
    trafficHideM: LOW_LOD.trafficHideM, walkerHideM: LOW_LOD.walkerHideM,
    trafficCount: 10, walkerCount: 14 }),
  medium: Object.freeze({ pixelRatio: 1, shadow: true, shadowMap: 512,
    shadowHalfM: 55, fogNearM: 110, fogFarM: 360, cameraFarM: 520,
    trafficHideM: 105, walkerHideM: 62, trafficCount: 13, walkerCount: 20 }),
  high: Object.freeze({ pixelRatio: 1.25, shadow: true, shadowMap: 1024,
    shadowHalfM: 75, fogNearM: 150, fogFarM: 520, cameraFarM: 900,
    trafficHideM: 150, walkerHideM: 85, trafficCount: 16, walkerCount: 26 }),
});

// r205 start quality: never boot into high (its first frames are
// the most expensive and auto-drop needs frames to react), coarse
// pointers boot low whatever was saved, a saved low is respected.
// Raising quality stays an explicit in-session choice.
export function initialQualityFor({ coarse = false, saved = null } = {}) {
  if (coarse || saved === 'low') return 'low';
  return 'medium';
}

// r205 emergency caps: live seq1036 still showed 123 draws /
// 207,178 tris at FPS3 (frame 283.9ms) over the Low budget, so
// Low alone is not the floor. If severe frames continue IN low,
// the host latches these tighter caps for the session (explicit
// quality choice clears them): fewer pixels, shorter fog/far,
// traffic/walkers hidden sooner. Quality name stays 'low'; the
// log names emergency + reason so the next live log is readable.
export const EMERGENCY_CAPS = Object.freeze({
  pixelRatio: 0.75, shadow: false, fogNearM: 65, fogFarM: 200,
  cameraFarM: 260, trafficHideM: 55, walkerHideM: 32,
  // r222: actor counts were boot-only, so a medium boot (13 traffic /
  // 20 walkers) kept simulating and submitting all of them after an
  // auto-drop to low/emergency; only hide radii shrank. Emergency now
  // caps ACTIVE actors too (host freezes+hides the farthest, nearest
  // and anything inside the keep radius always stay live).
  trafficCount: 7, walkerCount: 10,
});

// r222 sim-step budget. Live FPS1-4 with planSimSteps(rawDt, 0.5)
// ran the WHOLE world (traffic brakes O(T*(W+T)), walker holds,
// collisions) 8-15 times per rendered frame: the slower the frame,
// the more sim work it bought — a death spiral that also starved
// input/render. Total simulated time is unchanged (gas distance per
// real second preserved); only the chunk grows on low/emergency.
// The player vehicle substeps at 1/60 inside driving.mjs either way,
// and ped detection reach takes the chunk so braking margin holds.
// stepTraffic clamps dt to 0.1, so 1/10 is its documented ceiling.
export function simChunkFor({ quality = 'medium', emergency = false,
                              frameMs = 0 } = {}) {
  if (emergency) return 1 / 10;
  if (quality === 'low') return 1 / 15;
  if (Number.isFinite(frameMs) && frameMs >= 250) return 1 / 20;
  return 1 / 30;
}

// Which actors stay live under a count cap: the nearest `cap`, plus
// EVERY actor inside keepM (a blocker beside the taxi must never be
// frozen/hidden by a budget, even over cap). Deterministic: distance
// then index. Returns a Set of indices into `distances`.
export function activeActorIndices(distances, cap, keepM = 0) {
  const list = Array.isArray(distances) ? distances : [];
  const limit = Math.max(0, Math.floor(Number.isFinite(cap) ? cap : list.length));
  const keep = Number.isFinite(keepM) ? keepM : 0;
  const order = list.map((d, i) => [Number.isFinite(d) ? d : Infinity, i])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const active = new Set();
  order.forEach(([d, i], rank) => {
    if (rank < limit || d <= keep) active.add(i);
  });
  return active;
}

// r205 fast auto-quality, frame-counted not wall-clock: the r203
// rule needed 3-4s of accumulated slow time plus a 4s cooldown
// between steps, i.e. ~17 frames at the live 675ms. Now two
// severe frames (>=250ms, the seq1036 283.9ms frame included)
// drop straight to low, cooldown or not; two more severe frames
// in low latch EMERGENCY_CAPS. A fast frame (<120ms) decays the
// severe score by half, so one hitch (even 1986ms worst) never
// drops quality, hitch/fast/hitch does not either, but
// alternating severe/fast (avg ~6fps) drops by the 5th frame.
// Mild slow (>50ms, under 20fps) accumulates to 1200ms per step
// with a 1500ms cooldown that severe frames bypass. Explicit
// choice is final and clears emergency (host side).
export function fastAutoQuality(state = {}, frameMs = 0) {
  const quality = ['low', 'medium', 'high'].includes(state.quality)
    ? state.quality : 'medium';
  const explicit = !!state.explicit;
  let emergency = !!state.emergency;
  let slowMs = Math.max(0, Number.isFinite(state.slowMs) ? state.slowMs : 0);
  let cooldownMs = Math.max(0,
    Number.isFinite(state.cooldownMs) ? state.cooldownMs : 0);
  let severeScore = Math.max(0,
    Number.isFinite(state.severeScore) ? state.severeScore : 0);
  const ms = Number.isFinite(frameMs)
    ? Math.min(2000, Math.max(0, frameMs)) : 0;
  const out = (q, changed, reason) => ({ quality: q, explicit, emergency,
    slowMs, cooldownMs, severeScore, changed, reason });
  if (explicit || ms <= 0)
    return out(quality, false, explicit ? 'explicit' : 'no-frame');
  severeScore = ms >= 250 ? severeScore + 1
    : ms < 120 ? Math.max(0, severeScore - 0.5) : severeScore;
  if (severeScore >= 2) {
    slowMs = 0; cooldownMs = 0; severeScore = 0;
    if (quality !== 'low')
      return out('low', true, 'severe-frames>=250ms-x2');
    if (!emergency) {
      emergency = true;
      return out('low', true, 'severe-in-low-emergency-caps');
    }
    return out('low', false, 'already-emergency');
  }
  if (quality === 'low')
    return out('low', false, emergency ? 'already-emergency' : 'already-low');
  if (cooldownMs > 0) {
    cooldownMs = Math.max(0, cooldownMs - ms); slowMs = 0;
    return out(quality, false, 'cooldown');
  }
  // Severe frames score separately and never feed mild slowMs:
  // one 1000ms compile hitch must not sit 200ms from a mild drop.
  if (ms >= 250) slowMs = 0;
  else if (ms > 50) slowMs += ms;
  else slowMs = Math.max(0, slowMs - ms * 2);
  if (slowMs >= 1200) {
    const next = quality === 'high' ? 'medium' : 'low';
    slowMs = 0; cooldownMs = 1500;
    return out(next, true, 'sustained-slow-frames>1200ms');
  }
  return out(quality, false, slowMs > 0 ? 'accumulating' : 'fast');
}

function composeMatrix(p, e, s) {
  const cx = Math.cos(e.x), sx = Math.sin(e.x);
  const cy = Math.cos(e.y), sy = Math.sin(e.y);
  const cz = Math.cos(e.z), sz = Math.sin(e.z);
  // Euler XYZ intrinsic, matching THREE.Object3D default order.
  const m = [
    cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz, 0,
    -cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz, 0,
    sy, -sx * cy, cx * cy, 0,
    0, 0, 0, 1,
  ];
  // to column-major with scale + translation
  return [
    m[0] * s.x, m[4] * s.x, m[8] * s.x, 0,
    m[1] * s.y, m[5] * s.y, m[9] * s.y, 0,
    m[2] * s.z, m[6] * s.z, m[10] * s.z, 0,
    p.x, p.y, p.z, 1,
  ];
}
function multiplyMatrix(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = sum;
  }
  return o;
}
export function worldMatrixOf(obj) {
  const chain = [];
  for (let p = obj; p; p = p.parent) chain.unshift(p);
  let m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const p of chain) {
    const pos = p.position || { x: 0, y: 0, z: 0 };
    const rot = p.rotation || { x: 0, y: 0, z: 0 };
    const scl = p.scale || { x: 1, y: 1, z: 1 };
    m = multiplyMatrix(m, composeMatrix(pos, rot, scl));
  }
  return m;
}
function applyMatrix(m, v) {
  return {
    x: m[0] * v.x + m[4] * v.y + m[8] * v.z + m[12],
    y: m[1] * v.x + m[5] * v.y + m[9] * v.z + m[13],
    z: m[2] * v.x + m[6] * v.y + m[10] * v.z + m[14],
  };
}
function matrixScale(m) {
  return Math.max(
    Math.hypot(m[0], m[1], m[2]),
    Math.hypot(m[4], m[5], m[6]),
    Math.hypot(m[8], m[9], m[10]));
}

// World bounding sphere of a mesh. InstancedMesh uses its own
// boundingSphere when present (THREE computes it on first frustum
// test); without one, fall back to the geometry sphere.
export function meshWorldSphere(mesh) {
  const wm = worldMatrixOf(mesh);
  if (mesh.isInstancedMesh && mesh.boundingSphere) {
    return {
      center: applyMatrix(wm, mesh.boundingSphere.center),
      radius: mesh.boundingSphere.radius * matrixScale(wm),
    };
  }
  const geo = mesh.geometry;
  if (!geo) return { center: applyMatrix(wm, { x: 0, y: 0, z: 0 }), radius: 0 };
  if (!geo.boundingSphere && geo.computeBoundingSphere) geo.computeBoundingSphere();
  const bs = geo.boundingSphere || { center: { x: 0, y: 0, z: 0 }, radius: 0 };
  return {
    center: applyMatrix(wm, bs.center),
    radius: bs.radius * matrixScale(wm),
  };
}

// Camera: { x, y, z, heading, fov (deg, vertical), aspect, far }.
// Heading follows the game convention: forward = (-sin h, -cos h).
export function sphereInFrustum(sphere, camera) {
  const dx = sphere.center.x - camera.x;
  const dy = sphere.center.y - camera.y;
  const dz = sphere.center.z - camera.z;
  const fx = -Math.sin(camera.heading), fz = -Math.cos(camera.heading);
  const fwd = dx * fx + dz * fz;
  const right = dx * -fz + dz * fx;
  const dist = Math.hypot(dx, dy, dz);
  if (dist - sphere.radius > camera.far) return false;
  if (fwd + sphere.radius < 0.1) return false;
  const tanV = Math.tan(camera.fov * Math.PI / 360);
  const tanH = tanV * camera.aspect;
  const depth = Math.max(fwd, 0);
  if (Math.abs(right) > depth * tanH + sphere.radius) return false;
  if (Math.abs(dy) > depth * tanV + sphere.radius + 2) return false;
  return true;
}

export function meshTriangles(mesh) {
  const geo = mesh.geometry;
  if (!geo) return 0;
  let count = geo.index ? geo.index.count
    : (geo.attributes?.position?.count || 0);
  const range = geo.drawRange;
  if (range && Number.isFinite(range.count))
    count = Math.max(0, Math.min(count - (range.start || 0), range.count));
  const instances = mesh.isInstancedMesh ? (mesh.count || 0) : 1;
  return count / 3 * instances;
}
export function meshDrawCalls(mesh) {
  const groups = mesh.geometry?.groups;
  if (Array.isArray(mesh.material) && Array.isArray(groups) && groups.length)
    return groups.length;
  return 1;
}

// Count submitted draws/triangles under root. Without a camera,
// counts every visible mesh (no frustum culling).
export function countScene(root, camera = null) {
  let drawCalls = 0, triangles = 0;
  const meshes = [];
  const walk = (obj) => {
    if (!obj || obj.visible === false) return;
    if (obj.isMesh && obj.geometry) {
      if (!camera || obj.frustumCulled === false ||
          sphereInFrustum(meshWorldSphere(obj), camera)) {
        drawCalls += meshDrawCalls(obj);
        triangles += meshTriangles(obj);
        meshes.push(obj);
      }
    }
    for (const child of obj.children || []) walk(child);
  };
  walk(root);
  return { drawCalls, triangles: Math.round(triangles), meshes };
}

// r217 budget guard: frame time alone can look fine on a fast GPU
// while Low still submits over budget (seq1036: 123 draws/207k
// tris). Two consecutive over-budget frames IN low latch the
// emergency caps; one spike (compile hitch, tab return) never
// does, an in-budget frame resets the streak, and non-low quality
// is the player's explicit choice so the guard stays out. Pure:
// the host feeds renderer.info of the previous frame and applies
// EMERGENCY_CAPS itself. Adds no draws/triangles.
export function lowBudgetGuard(state = {}, counts = {}) {
  const latched = !!state.latched;
  let over = Math.max(0, Number.isFinite(state.over) ? state.over : 0);
  const out = (changed, reason) => ({ over, latched, changed, reason });
  if (latched) return out(false, 'already-latched');
  if (counts.quality !== 'low') { over = 0; return out(false, 'not-low'); }
  const draws = Number.isFinite(counts.drawCalls) ? counts.drawCalls : 0;
  const tris = Number.isFinite(counts.triangles) ? counts.triangles : 0;
  if (draws <= LOW_BUDGET.drawCalls && tris <= LOW_BUDGET.triangles) {
    over = 0; return out(false, 'in-budget');
  }
  over += 1;
  if (over >= 2) return { over, latched: true, changed: true,
    reason: draws > LOW_BUDGET.drawCalls && tris > LOW_BUDGET.triangles
      ? 'draws+tris-over-budget-x2'
      : draws > LOW_BUDGET.drawCalls ? 'draws-over-budget-x2'
      : 'tris-over-budget-x2' };
  return out(false, 'over-budget-1');
}
