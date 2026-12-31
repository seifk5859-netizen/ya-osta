// Visible dirt / dents / scratches driven by damage %, one merged
// transparent mesh per vehicle (shared material, small per-vehicle
// geometry so each vehicle can reveal a different number of patches
// via drawRange without touching its neighbours).
//
// Low quality stays light: at most 8 quads = 16 triangles and the
// single extra draw call disappears entirely on an undamaged car
// (mesh.visible=false). Medium shows 12 quads, high all of them.
// Patches are flat decals offset 6-14mm off the panel: they read as
// grime, scuffs and dent shading at street distance, they are NOT
// deformed bodywork — that ceiling is stated, not hidden.

const DIRT = 0x5a4632, MUD = 0x3d2f24, DENT = 0x2b2f33,
  SCRATCH = 0xc9ced4, RUST = 0x7a4a2b;

// Patch row: [colour, face, x, y, z, w, h, rot]
// face -1/+1 = side panels (plane in YZ at ±x), 0 = front/rear
// (plane in XY). Rows ordered dirt-first, then dents/scratches, so
// rising damage reveals grime before body damage.
function sedanPatches() {
  const p = [];
  for (const s of [-1, 1]) {
    const x = s * 0.912;
    p.push([MUD, s, x, 0.34, -1.35, 0.85, 0.30, 0.06]);
    p.push([DIRT, s, x, 0.40, 0.15, 1.30, 0.34, -0.04]);
    p.push([MUD, s, x, 0.34, 1.38, 0.80, 0.30, -0.05]);
  }
  p.push([DIRT, 0, -0.45, 0.42, -2.315, 0.70, 0.34, 0.05]);
  p.push([DIRT, 0, 0.48, 0.45, 2.315, 0.66, 0.32, -0.04]);
  for (const s of [-1, 1]) {
    const x = s * 0.918;
    p.push([DENT, s, x, 0.68, -0.55, 0.52, 0.34, 0.42]);
    p.push([SCRATCH, s, x, 0.74, 0.55, 0.85, 0.045, -0.18]);
    p.push([DENT, s, x, 0.62, 1.55, 0.44, 0.30, -0.35]);
    p.push([RUST, s, x, 0.30, 0.95, 0.36, 0.16, 0.10]);
  }
  p.push([DENT, 0, 0.55, 0.62, -2.32, 0.50, 0.30, 0.30]);
  p.push([SCRATCH, 0, -0.30, 0.70, 2.32, 0.80, 0.05, 0.12]);
  p.push([DENT, 0, -0.62, 0.55, 2.32, 0.42, 0.28, -0.28]);
  return p; // 18 quads = 36 tris at full damage/high
}
function microbusPatches() {
  const p = [];
  for (const s of [-1, 1]) {
    const x = s * 1.038;
    p.push([MUD, s, x, 0.42, -1.85, 0.95, 0.42, 0.05]);
    p.push([DIRT, s, x, 0.48, 0.35, 1.90, 0.46, -0.03]);
    p.push([MUD, s, x, 0.42, 1.95, 0.90, 0.42, -0.05]);
  }
  p.push([DIRT, 0, -0.50, 0.50, -2.715, 0.80, 0.40, 0.04]);
  p.push([DIRT, 0, 0.52, 0.52, 2.715, 0.76, 0.38, -0.04]);
  for (const s of [-1, 1]) {
    const x = s * 1.044;
    p.push([DENT, s, x, 0.82, -1.15, 0.62, 0.40, 0.38]);
    p.push([SCRATCH, s, x, 0.90, 0.85, 1.25, 0.055, -0.14]);
    p.push([DENT, s, x, 0.76, 2.05, 0.52, 0.36, -0.32]);
    p.push([RUST, s, x, 0.30, -0.15, 0.55, 0.18, 0.08]);
  }
  p.push([DENT, 0, 0.62, 0.78, -2.72, 0.55, 0.34, 0.28]);
  p.push([SCRATCH, 0, -0.35, 0.88, 2.72, 0.90, 0.06, 0.10]);
  p.push([DENT, 0, -0.68, 0.66, 2.72, 0.46, 0.32, -0.26]);
  return p;
}
function truckPatches() {
  const p = [];
  for (const s of [-1, 1]) {
    p.push([MUD, s, s * 1.125, 0.45, -2.45, 0.95, 0.45, 0.05]);
    p.push([DIRT, s, s * 1.215, 1.15, 0.40, 2.40, 0.70, -0.02]);
    p.push([MUD, s, s * 1.215, 0.55, 2.10, 1.10, 0.50, -0.05]);
  }
  p.push([DIRT, 0, -0.55, 0.55, -3.265, 0.85, 0.42, 0.04]);
  p.push([DIRT, 0, 0.55, 1.05, 3.265, 0.90, 0.55, -0.03]);
  for (const s of [-1, 1]) {
    p.push([DENT, s, s * 1.13, 0.95, -2.75, 0.55, 0.42, 0.36]);
    p.push([SCRATCH, s, s * 1.22, 1.85, 0.90, 1.60, 0.06, -0.12]);
    p.push([DENT, s, s * 1.22, 1.45, 2.45, 0.65, 0.55, -0.30]);
    p.push([RUST, s, s * 1.22, 0.95, -0.85, 0.60, 0.24, 0.08]);
  }
  p.push([DENT, 0, 0.68, 0.85, -3.27, 0.55, 0.38, 0.28]);
  p.push([SCRATCH, 0, -0.40, 1.70, 3.27, 1.00, 0.06, 0.10]);
  p.push([DENT, 0, -0.72, 1.30, 3.27, 0.55, 0.50, -0.24]);
  return p;
}
function motorcyclePatches() {
  const p = [];
  for (const s of [-1, 1]) {
    p.push([MUD, s, s * 0.185, 0.48, 0.18, 0.55, 0.26, 0.06]);
    p.push([DIRT, s, s * 0.195, 0.80, -0.18, 0.50, 0.20, -0.05]);
  }
  p.push([DIRT, 0, 0, 0.62, -0.72, 0.24, 0.26, 0.05]);
  p.push([DIRT, 0, 0, 0.95, 0.965, 0.30, 0.24, -0.04]);
  for (const s of [-1, 1]) {
    p.push([SCRATCH, s, s * 0.20, 0.86, -0.20, 0.42, 0.04, -0.22]);
    p.push([DENT, s, s * 0.19, 0.60, 0.30, 0.34, 0.22, 0.34]);
    p.push([RUST, s, s * 0.185, 0.38, -0.05, 0.30, 0.14, 0.08]);
  }
  p.push([SCRATCH, 0, 0.08, 1.05, 0.97, 0.26, 0.04, 0.14]);
  p.push([DENT, 0, -0.10, 0.72, -0.73, 0.20, 0.20, -0.26]);
  return p; // 14 quads
}
const PATCHES = { car: sedanPatches, taxi: sedanPatches,
  microbus: microbusPatches, truck: truckPatches, motorcycle: motorcyclePatches };
export const DAMAGE_PATCH_COUNT = Object.freeze(Object.fromEntries(
  Object.entries(PATCHES).map(([k, fn]) => [k, fn().length])));
export const DAMAGE_QUALITY_CAP = Object.freeze({ low: 8, medium: 12, high: 99 });
/** How many patches a damage % shows at a quality. Pure, testable. */
export function damagePatchCount(type, damage, quality = "low") {
  // hasOwn: type/quality='__proto__'/'constructor' كان يرجع موروثًا فيصير العدد NaN
  // (drawRange NaN وoverlay مخفي رغم الضرر). Infinity ضرر كامل لا نظيف.
  const total = Object.hasOwn(DAMAGE_PATCH_COUNT, type)
    ? DAMAGE_PATCH_COUNT[type] : DAMAGE_PATCH_COUNT.car;
  const cap = Math.min(total, Object.hasOwn(DAMAGE_QUALITY_CAP, quality)
    ? DAMAGE_QUALITY_CAP[quality] : DAMAGE_QUALITY_CAP.low);
  const d = damage === Infinity ? 100
    : Number.isFinite(damage) ? Math.min(100, Math.max(0, damage)) : 0;
  if (d <= 1) return 0; // repaired / clean: no draw call at all
  return Math.max(1, Math.min(cap, Math.ceil((d / 100) * cap)));
}
function patchGeometry(THREE, rows) {
  const pos = [], col = [], idx = [];
  const color = new THREE.Color();
  rows.forEach(([hex, face, x, y, z, w, h, rot], i) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    color.setHex(hex);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const a = (u * w / 2) * c - (v * h / 2) * s;
      const b = (u * w / 2) * s + (v * h / 2) * c;
      if (face === 0) pos.push(x + a, y + b, z);
      else pos.push(x, y + b, z + a * face);
      col.push(color.r, color.g, color.b);
    }
    const o = i * 4;
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}
/**
 * buildDamageOverlay(THREE, type, material) -> { mesh, setDamage }
 * Material is supplied (and cached/preserved) by the caller; geometry
 * is per-vehicle and freed by the vehicle's normal dispose().
 */
export function buildDamageOverlay(THREE, type, material) {
  const rows = (Object.hasOwn(PATCHES, type) ? PATCHES[type] : PATCHES.car)();
  const mesh = new THREE.Mesh(patchGeometry(THREE, rows), material);
  mesh.name = "damageOverlay";
  mesh.visible = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 2;
  let shown = 0;
  const setDamage = (damage, quality = "low") => {
    shown = damagePatchCount(type, damage, quality);
    mesh.visible = shown > 0;
    mesh.geometry.setDrawRange?.(0, shown * 6);
    return { patches: shown, triangles: shown * 2, visible: mesh.visible };
  };
  setDamage(0);
  return { mesh, setDamage, get patches() { return shown; },
    totalPatches: rows.length, totalTriangles: rows.length * 2 };
}
/** Shared overlay material recipe (caller caches one per THREE). */
export function makeDamageMaterial(THREE) {
  return new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.62,
    depthWrite: false, side: THREE.DoubleSide ?? 2,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}
