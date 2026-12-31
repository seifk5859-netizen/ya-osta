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
  trafficHideM: 92,
  walkerHideM: 52,
  trafficFarOnM: 46,
  trafficFarOffM: 39,
  castHideM: 80,
  cityChunkHideM: 210,
  cityOpeningHideM: 185,
});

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
