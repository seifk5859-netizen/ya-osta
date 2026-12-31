// Traffic vehicle bodies by type — Tamer slice (Seif seq432/466/469,
// Rafai seq467/492 item 6, Tamara seq484: fleet.type was ready but every
// traffic vehicle still rendered as the same sedan).
//
// car/taxi delegate to the detailed sedan in car_model.mjs. microbus,
// truck and motorcycle are procedural bodies at real dimensions
// (forward = -Z, ground = y0), merged by material group so each vehicle
// stays a handful of draw calls on a weak phone. Parts were specified by
// 12 parallel review agents (camera, microbus, motorcycle, truck, atlas,
// performance, collision, screenshot QA, interior, tests, colours, merge).
//
// Textures: one AI-generated WebP atlas (assets/textures/vehicle-atlas.webp,
// 1024x512, 4x2 tiles: dirty paint / dashboard plastic / seat fabric /
// stitched leather / tyre tread / scratched chrome / headlight lens /
// taillight lens), loaded lazily after boot — materials start on flat
// vertex colours (the fallback if the file never arrives) and swap the
// map in when it loads, so first paint never waits on it (Rafai seq501).
import { buildCar } from "./car_model.mjs";
import { disposeObject3D } from "../dispose.mjs";
import { buildDamageOverlay, makeDamageMaterial } from "./damage-overlay.mjs";

// Shared geometry/material cache (audit D), keyed by THREE instance.
// Geometry bakes paint/accent vertex colours, so those are in the key only
// for the groups that use them. Head/tail materials stay per-vehicle: the
// host mutates their emissiveIntensity per car at dusk.
const bodyCaches = new WeakMap(); // THREE -> { geo: Map, mat: Map }
function bodyCache(THREE) {
  let c = bodyCaches.get(THREE);
  if (!c) { c = { geo: new Map(), mat: new Map() }; bodyCaches.set(THREE, c); }
  return c;
}
function cachedGeo(THREE, key, make) {
  const { geo } = bodyCache(THREE);
  let g = geo.get(key);
  if (!g) {
    g = make();
    geo.set(key, g);
    if (geo.size > 128) { // bounded; evicted geometry re-uploads if rendered
      const [oldKey, oldGeo] = geo.entries().next().value;
      geo.delete(oldKey);
      oldGeo.dispose?.();
    }
  }
  return g;
}

export const TRAFFIC_BODY_SPECS = Object.freeze({
  // halfLen/halfWidth are collision half-extents. car/taxi keep the
  // legacy sedan values (2.35/.95) the host physics was tuned on.
  car:        Object.freeze({ length: 4.6, width: 1.8,  height: 1.45, halfLen: 2.35, halfWidth: 0.95, wheelRadius: 0.33 }),
  taxi:       Object.freeze({ length: 4.6, width: 1.8,  height: 1.45, halfLen: 2.35, halfWidth: 0.95, wheelRadius: 0.33 }),
  microbus:   Object.freeze({ length: 5.4, width: 2.02, height: 2.60, halfLen: 2.70, halfWidth: 1.01, wheelRadius: 0.35 }),
  truck:      Object.freeze({ length: 6.5, width: 2.40, height: 3.00, halfLen: 3.25, halfWidth: 1.20, wheelRadius: 0.42 }),
  motorcycle: Object.freeze({ length: 2.1, width: 0.80, height: 1.66, halfLen: 1.05, halfWidth: 0.40, wheelRadius: 0.33 }),
});
export const trafficBodySpec = type =>
  (typeof type === "string" && Object.hasOwn(TRAFFIC_BODY_SPECS, type))
    ? TRAFFIC_BODY_SPECS[type] : TRAFFIC_BODY_SPECS.car;
export const normalizeTrafficType = type =>
  (typeof type === "string" && Object.hasOwn(TRAFFIC_BODY_SPECS, type)) ? type : "car";

// Atlas tiles (4 cols x 2 rows, row 0 = top of image).
const TILE = { paint: 0, plastic: 1, fabric: 2, leather: 3, tread: 4, chrome: 5, head: 6, tail: 7 };
// Material groups: tile (or -1), vertex colour source, roughness/metalness.
// `tint` multiplies the atlas tile once loaded; before that the flat
// vertex colour is what shows, so groups whose tile is near-black carry
// white vertex colours and a dark material colour that lifts to white
// when the map arrives.
const GROUPS = {
  paint:  { tile: TILE.paint,   rough: 0.38, metal: 0.08 },
  accent: { tile: TILE.paint,   rough: 0.42, metal: 0.05 },
  glass:  { tile: -1, color: 0x16242c, rough: 0.12, metal: 0.10 },
  dark:   { tile: TILE.plastic, color: 0xffffff, flat: 0x2b2d2f, rough: 0.85 },
  leather:{ tile: TILE.leather, color: 0xffffff, flat: 0x1c1c1e, rough: 0.65 },
  fabric: { tile: TILE.fabric,  rough: 0.95 },
  metal:  { tile: TILE.chrome,  color: 0xd7dde2, rough: 0.32, metal: 0.70 },
  tyre:   { tile: TILE.tread,   color: 0xffffff, flat: 0x1e2022, rough: 0.95 },
  head:   { tile: TILE.head,    color: 0xffffff, flat: 0xfff2cc, rough: 0.30, emissive: 0xffecb3 },
  tail:   { tile: TILE.tail,    color: 0xffffff, flat: 0xc01818, rough: 0.30, emissive: 0xd32f2f },
  lens:   { tile: -1, rough: 0.40 }, // amber / white plate via vertex colour
};

// Part rows: [group, shape, x,y,z, ...] shape 0 box (sx,sy,sz,rx,ry,rz),
// shape 1 cylinder (rTop,rBot,h,segments,rx,ry,rz) axis Y.
// Optional 13th element: vertex colour override (hex).
const B = (g, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, col) =>
  [g, 0, x, y, z, sx, sy, sz, rx, ry, rz, col];
const C = (g, x, y, z, r, h, seg = 14, rx = 0, ry = 0, rz = 0, col) =>
  [g, 1, x, y, z, r, r, h, seg, rx, ry, rz, col];
const pair = fn => [fn(-1), fn(1)]; // mirrored ±x parts

function microbusParts() {
  const p = [
    // body shell (white paint; colour comes from opts, default off-white)
    B("paint", 0, 1.06, 0, 1.98, 0.68, 5.24),
    B("paint", 0, 0.51, -2.45, 1.98, 0.46, 0.34),
    B("paint", 0, 0.51, -0.05, 1.98, 0.46, 2.68),
    B("paint", 0, 0.51, 2.40, 1.98, 0.46, 0.44),
    // Upper shell is panels around the window band, NOT a solid box:
    // near detail shows a real interior through the glass, so the
    // cabin must be hollow. Far away the opaque glass reads the same.
    ...pair(s => B("paint", s * 0.93, 1.535, 0.225, 0.06, 0.27, 4.79)), // below windows
    ...pair(s => B("paint", s * 0.93, 2.35, 0.225, 0.06, 0.12, 4.79)),  // above windows
    B("paint", 0, 2.44, 0.15, 1.96, 0.12, 4.95),
    B("paint", 0, 2.34, -2.26, 1.92, 0.22, 0.06, 0.47), // windscreen header
    ...pair(s => B("paint", s * 0.90, 1.95, -2.42, 0.12, 1.05, 0.06, 0.47)), // A-pillars
    B("paint", 0, 1.535, 2.60, 1.92, 0.27, 0.06),       // rear panel below glass
    B("paint", 0, 2.35, 2.60, 1.92, 0.12, 0.06),        // rear panel above glass
    ...pair(s => B("paint", s * 0.86, 1.98, 2.60, 0.20, 0.62, 0.06)),
    B("paint", 0, 1.18, -2.635, 1.90, 0.38, 0.05),
    B("paint", 1.01, 0.90, -0.35, 0.03, 0.88, 1.28),    // sliding door (right)
    ...pair(s => B("paint", s * 1.005, 0.91, -1.72, 0.025, 0.88, 1.12)),
    // accent stripe wrapping the body (Egyptian microbus line colour)
    ...pair(s => B("accent", s * 1.015, 1.00, 0, 0.03, 0.22, 5.18)),
    B("accent", 0, 1.00, -2.645, 1.90, 0.22, 0.03),
    B("accent", 0, 1.00, 2.645, 1.90, 0.22, 0.03),
    // glass band, opaque for traffic
    B("glass", 0, 1.905, -2.435, 1.70, 1.04, 0.035, 0.47),
    ...pair(s => B("glass", s * 0.97, 1.98, -1.68, 0.03, 0.62, 1.02)),
    ...pair(s => B("glass", s * 0.97, 1.98, 0.72, 0.03, 0.62, 3.55)),
    B("glass", 0, 1.98, 2.635, 1.52, 0.62, 0.03),
    // pillars over the glass band
    ...[-1.11, 0.34, 1.38, 2.34].flatMap(z =>
      pair(s => B("paint", s * 0.98, 1.96, z, 0.04, 0.68, 0.09))),
    // dark trim: chassis, bumpers, grille, mirrors, steps, rails
    B("dark", 0, 0.34, 0, 1.70, 0.22, 4.90),
    B("dark", 0, 0.47, -2.63, 1.86, 0.30, 0.14),
    B("dark", 0, 0.47, 2.63, 1.86, 0.30, 0.14),
    B("dark", 0, 0.92, -2.655, 1.05, 0.24, 0.04),
    B("dark", 0, 0.70, -2.64, 1.30, 0.14, 0.04),
    B("dark", 0.995, 0.90, -0.35, 0.02, 0.96, 1.36), // door seam shadow
    B("dark", 1.0, 1.50, 1.225, 0.025, 0.045, 1.85), // sliding rail
    ...pair(s => B("dark", s * 1.02, 1.88, -2.26, 0.18, 0.04, 0.04)),
    ...pair(s => B("dark", s * 1.13, 1.74, -2.26, 0.07, 0.30, 0.18)),
    ...pair(s => B("dark", s * 1.0, 0.30, -1.72, 0.22, 0.06, 0.95)),
    B("dark", 1.02, 0.30, -0.35, 0.28, 0.07, 1.15),
    ...pair(s => B("dark", s * 0.84, 0.24, 2.24, 0.26, 0.34, 0.03)), // mudflaps
    ...pair(s => B("dark", s * 0.78, 2.535, 0.35, 0.04, 0.05, 3.60)), // roof rails
    // lights and plates
    ...pair(s => B("head", s * 0.70, 0.98, -2.66, 0.42, 0.20, 0.04)),
    ...pair(s => B("lens", s * 0.70, 0.83, -2.645, 0.42, 0.07, 0.04, 0, 0, 0, 0xe08a00)),
    ...pair(s => B("tail", s * 0.84, 1.05, 2.66, 0.16, 0.52, 0.04)),
    B("lens", 0, 0.47, -2.69, 0.44, 0.13, 0.02, 0, 0, 0, 0xf2f2f2),
    B("lens", 0, 0.74, 2.635, 0.44, 0.13, 0.02, 0, 0, 0, 0xf2f2f2),
    B("lens", 0.45, 2.215, -2.31, 0.55, 0.18, 0.02, 0.47, 0, 0, 0xf2f2f2), // route sign
    B("lens", 0, 2.55, 0.55, 1.08, 0.10, 1.85, 0, 0, 0, 0xe3e5df),        // roof A/C
    // curtains over the rear windows
    ...pair(s => B("fabric", s * 0.99, 2.22, 0.72, 0.015, 0.14, 3.50, 0, 0, 0, 0xcfc3a5)),
    // chrome strip above the accent line
    ...pair(s => B("metal", s * 1.015, 1.16, 0, 0.02, 0.03, 5.18)),
  ];
  return p;
}

function truckParts() {
  return [
    // cargo box (accent = box colour) with ribs and rear doors
    B("accent", 0, 1.98, 0.90, 2.36, 2.04, 4.60),
    ...[-1.9, -0.9, 0.1, 1.1, 2.1].flatMap(dz =>
      pair(s => B("accent", s * 1.19, 1.98, 0.90 + dz, 0.03, 1.96, 0.07))),
    ...pair(s => B("dark", s * 0.59, 1.98, 3.215, 0.05, 1.96, 0.03)), // rear door seam
    B("dark", 0, 0.82, 3.22, 2.20, 0.18, 0.06),                      // rear bumper
    // cab (paint)
    B("paint", 0, 1.45, -2.40, 2.18, 1.80, 1.70),
    B("paint", 0, 0.62, -2.55, 2.18, 0.55, 1.40),
    B("glass", 0, 1.92, -3.105, 1.92, 0.78, 0.04, 0.32),             // windscreen
    ...pair(s => B("glass", s * 1.10, 1.92, -2.55, 0.03, 0.62, 1.05)),
    // dark trim: grille, bumper, mirrors, steps, chassis, tank
    B("dark", 0, 1.02, -3.225, 1.30, 0.34, 0.05),
    B("dark", 0, 0.55, -3.20, 2.24, 0.34, 0.10),
    ...pair(s => B("dark", s * 1.20, 2.02, -2.92, 0.22, 0.04, 0.04)),
    ...pair(s => B("dark", s * 1.30, 1.92, -2.92, 0.06, 0.42, 0.20)),
    ...pair(s => B("dark", s * 1.05, 0.42, -2.45, 0.30, 0.07, 0.80)),
    ...pair(s => B("dark", s * 0.42, 0.78, 0.10, 0.14, 0.24, 5.60)),
    C("metal", 0.85, 0.62, -0.90, 0.30, 1.10, 14, Math.PI / 2),      // fuel tank
    // lights and plates
    ...pair(s => B("head", s * 0.82, 1.08, -3.225, 0.42, 0.22, 0.05)),
    ...pair(s => B("lens", s * 0.82, 0.90, -3.23, 0.42, 0.08, 0.04, 0, 0, 0, 0xe08a00)),
    ...pair(s => B("tail", s * 1.02, 0.82, 3.225, 0.34, 0.18, 0.05)),
    B("lens", 0, 0.55, -3.24, 0.50, 0.14, 0.02, 0, 0, 0, 0xf2f2f2),
    B("lens", 0, 0.82, 3.24, 0.50, 0.14, 0.02, 0, 0, 0, 0xf2f2f2),
  ];
}

function motorcycleParts() {
  return [
    // frame / engine / tank / seat
    B("dark", 0, 0.42, 0.05, 0.34, 0.32, 0.62),
    B("paint", 0, 0.62, 0.18, 0.30, 0.22, 0.55, -0.07),
    B("paint", 0, 0.84, -0.18, 0.36, 0.30, 0.72, 0.10),              // tank
    B("leather", 0, 0.87, 0.38, 0.30, 0.11, 0.72, -0.05),            // seat
    B("dark", 0, 0.92, -0.57, 0.22, 0.24, 0.12),                     // headlamp shell
    C("head", 0, 0.92, -0.64, 0.095, 0.03, 14, Math.PI / 2),
    B("tail", 0, 0.86, 0.94, 0.14, 0.07, 0.04),
    // forks, handlebar, mirrors, exhaust (metal)
    ...pair(s => C("metal", s * 0.07, 0.68, -0.59, 0.028, 0.78, 8, 0.31)),
    ...pair(s => C("metal", s * 0.09, 0.56, 0.59, 0.03, 0.52, 8, -0.42)),
    C("metal", 0, 1.04, -0.42, 0.02, 0.72, 8, 0, 0, Math.PI / 2),    // handlebar
    ...pair(s => B("dark", s * 0.35, 1.17, -0.40, 0.14, 0.09, 0.02, 0, -s * 0.26)),
    ...pair(s => C("dark", s * 0.30, 1.04, -0.42, 0.032, 0.15, 8, 0, 0, Math.PI / 2)),
    C("metal", 0.20, 0.28, 0.46, 0.055, 0.72, 12, Math.PI / 2 - 0.03), // exhaust
    ...pair(s => B("dark", s * 0.24, 0.34, 0.05, 0.16, 0.03, 0.09)), // pegs
    // mudguards
    B("paint", 0, 0.68, -0.72, 0.16, 0.04, 0.52, 0.35),
    B("paint", 0, 0.70, 0.78, 0.16, 0.04, 0.48, -0.30),
    // delivery box (accent) — Egyptian street read
    B("accent", 0, 1.12, 0.74, 0.42, 0.38, 0.42),
    // Rider lives in riderParts(): near-detail only, one extra draw
    // when close, zero when far (see setNearDetail).
  ];
}


// Near-detail rows, merged into ONE vertex-coloured mesh each and
// hidden until the camera/hero is close (setNearDetail). Explicit
// colours on every row; groups only pick the atlas tile if the
// shared material ever gains a map (today it is flat on purpose).
const SEAT = 0x51606e, SEAT_WORN = 0x6b7a86, TRIM = 0x2e2c2a;
function microbusInteriorParts() {
  const p = [
    B("dark", 0, 1.42, 0.25, 1.78, 0.05, 4.65, 0, 0, 0, 0x3a3733), // cabin floor
    B("dark", 0, 1.50, -2.28, 1.72, 0.26, 0.42, 0, 0, 0, TRIM),    // dashboard
    B("dark", 0, 1.65, -2.24, 1.72, 0.05, 0.36, 0, 0, 0, 0x45413c),// dash top pad
    B("dark", 0, 2.30, -2.05, 0.34, 0.11, 0.03, 0, 0, 0, 0x1c1e20),// rear-view mirror
    B("fabric", 0, 2.36, 0.45, 0.30, 0.03, 2.60, 0, 0, 0, 0xd8d2c2),// ceiling light strip
    ...pair(s => C("metal", s * 0.72, 2.28, 0.55, 0.022, 3.30, 8, Math.PI / 2, 0, 0, 0x9aa0a6)), // grab rails
    C("dark", -0.48, 1.56, -2.08, 0.03, 0.34, 8, 1.05, 0, 0, TRIM), // steering column
    C("dark", -0.48, 1.64, -1.94, 0.055, 0.05, 10, Math.PI / 2 - 0.35, 0, 0, TRIM), // hub
    ...[0, 1, 2, 3, 4, 5].map(i => {
      const a = i / 6 * Math.PI * 2;
      return B("dark", -0.48 + Math.cos(a) * 0.19, 1.64 + Math.sin(a) * 0.185,
        -1.94 - Math.sin(a) * 0.065, 0.13, 0.035, 0.035, 0.35, 0, a, TRIM);
    }),
    C("dark", -0.10, 1.52, -1.78, 0.018, 0.34, 8, 0.25, 0, 0, TRIM), // gear lever
    B("dark", -0.10, 1.70, -1.82, 0.055, 0.055, 0.055, 0, 0, 0, 0x17181a),
  ];
  for (const x of [-0.48, 0.48]) { // driver + front passenger
    p.push(B("fabric", x, 1.40, -1.62, 0.56, 0.13, 0.52, 0, 0, 0, SEAT));
    p.push(B("fabric", x, 1.76, -1.34, 0.56, 0.66, 0.13, -0.10, 0, 0, SEAT));
    p.push(B("fabric", x, 2.16, -1.30, 0.30, 0.16, 0.09, -0.10, 0, 0, SEAT_WORN));
  }
  for (const z of [-0.55, 0.45, 1.45, 2.22]) { // passenger benches
    p.push(B("fabric", -0.06, 1.40, z, 1.62, 0.13, 0.50, 0, 0, 0, SEAT));
    p.push(B("fabric", -0.06, 1.76, z + 0.28, 1.62, 0.66, 0.13, -0.08, 0, 0, SEAT));
    p.push(B("fabric", -0.06, 1.82, z + 0.205, 0.34, 0.52, 0.02, -0.08, 0, 0, SEAT_WORN));
    for (const x of [-0.55, 0.43])
      p.push(B("fabric", x, 2.16, z + 0.32, 0.30, 0.15, 0.09, -0.08, 0, 0, SEAT_WORN));
  }
  return p;
}
function riderParts(accent = 0xe86a17) {
  const jacket = 0x3e5c50, pants = 0x2c3138, skin = 0xa9714b;
  return [
    B("fabric", 0, 1.24, 0.24, 0.37, 0.57, 0.25, -0.31, 0, 0, jacket),
    B("fabric", 0, 1.30, 0.115, 0.38, 0.10, 0.03, -0.31, 0, 0, 0xd8d2c2),
    C("fabric", 0, 1.50, 0.10, 0.055, 0.12, 8, 0.25, 0, 0, skin),
    C("accent", 0, 1.62, 0.05, 0.15, 0.25, 14, 0.20, 0, 0, accent),     // helmet
    B("dark", 0, 1.63, -0.085, 0.24, 0.09, 0.05, 0.20, 0, 0, 0x14181c), // visor
    ...pair(s => C("fabric", s * 0.25, 1.30, -0.01, 0.058, 0.34, 8, 0.74, 0, s * 0.18, jacket)),
    ...pair(s => C("fabric", s * 0.30, 1.11, -0.27, 0.05, 0.34, 8, 1.14, 0, 0, jacket)),
    ...pair(s => B("dark", s * 0.30, 1.04, -0.42, 0.09, 0.07, 0.13, 0, 0, 0, 0x1c1c1e)), // gloves on grips
    ...pair(s => C("dark", s * 0.19, 0.77, 0.16, 0.072, 0.50, 8, 0.88, 0, s * 0.14, pants)),
    ...pair(s => C("dark", s * 0.24, 0.49, 0.015, 0.058, 0.30, 8, -0.26, 0, 0, pants)),
    ...pair(s => B("dark", s * 0.24, 0.36, -0.01, 0.09, 0.07, 0.24, 0, 0, 0, 0x22201e)), // boots
  ];
}

const PART_BUILDERS = { microbus: microbusParts, truck: truckParts, motorcycle: motorcycleParts };
// Wheel layout per type: [x, z, front] with the spec wheel radius.
const WHEELS = {
  microbus: [[-0.84, -1.85, 1], [0.84, -1.85, 1], [-0.84, 1.75, 0], [0.84, 1.75, 0]],
  truck: [[-0.96, -2.35, 1], [0.96, -2.35, 1], [-0.93, 1.90, 0], [0.93, 1.90, 0]],
  motorcycle: [[0, -0.70, 1], [0, 0.70, 0]],
};
const DEFAULT_PAINT = { microbus: 0xeef0ec, truck: 0x2563a8, motorcycle: 0xb4232a };
const DEFAULT_ACCENT = { microbus: 0x1763a6, truck: 0xe8e6df, motorcycle: 0xe86a17 };

// ---- lazy atlas -------------------------------------------------------
// Generation token (audit D): cancelling/disposing bumps the generation,
// so a load already in flight is ignored and its texture disposed instead
// of being applied to materials after teardown. Waiters survive a cancel
// so a later load still reaches shared materials created meanwhile.
let atlasTexture = null, atlasLoading = false, atlasGeneration = 0;
const atlasWaiters = []; // { mat, loadedColor, flatColor }
const atlasMats = new Map(); // mat -> { loadedColor, flatColor }
function applyAtlas(mat, loadedColor) {
  mat.map = atlasTexture;
  if (loadedColor != null) mat.color?.setHex?.(loadedColor);
  mat.needsUpdate = true;
}
function registerAtlas(mat, loadedColor, flatColor = null) {
  if (atlasMats.has(mat)) return; // shared material registers once
  atlasMats.set(mat, { loadedColor, flatColor });
  if (atlasTexture) applyAtlas(mat, loadedColor);
  else atlasWaiters.push({ mat, loadedColor, flatColor });
}
// Per-vehicle head/tail materials must leave both registries on
// dispose(), or atlasMats/atlasWaiters retain every disposed material
// for the whole session (traffic spawns/despawns continuously).
function unregisterAtlas(mat) {
  if (!mat) return;
  atlasMats.delete(mat);
  for (let i = atlasWaiters.length - 1; i >= 0; i--)
    if (atlasWaiters[i].mat === mat) atlasWaiters.splice(i, 1);
}
/** Load the AI WebP atlas once, off the boot path. Safe to call repeatedly. */
export function loadVehicleAtlas(THREE) {
  if (atlasTexture || atlasLoading || typeof document === "undefined" ||
      !THREE?.TextureLoader) return false;
  const generation = ++atlasGeneration;
  atlasLoading = true;
  let url;
  try {
    url = new URL("../../assets/textures/vehicle-atlas.webp", import.meta.url).href;
  } catch { atlasLoading = false; return false; }
  try {
  new THREE.TextureLoader().load(url, tex => {
    if (generation !== atlasGeneration) { tex.dispose?.(); return; } // stale
    atlasLoading = false;
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    atlasTexture = tex;
    for (const { mat, loadedColor } of atlasWaiters.splice(0))
      applyAtlas(mat, loadedColor);
  }, undefined, () => { // failure keeps flat colours, game unaffected
    if (generation === atlasGeneration) atlasLoading = false;
  });
  } catch { // a synchronous throw must not wedge atlasLoading forever
    if (generation === atlasGeneration) atlasLoading = false;
    return false;
  }
  return true;
}
/** Ignore any in-flight atlas load; waiters stay queued for a later load. */
export function cancelVehicleAtlasLoad() {
  atlasGeneration++;
  atlasLoading = false;
}
/** Free the atlas texture and restore flat colours on registered materials. */
export function disposeVehicleAtlas() {
  cancelVehicleAtlasLoad();
  if (!atlasTexture) return;
  const tex = atlasTexture;
  atlasTexture = null;
  for (const [mat, { loadedColor, flatColor }] of atlasMats) {
    if (mat.map !== tex) continue;
    mat.map = null;
    if (flatColor != null) mat.color?.setHex?.(flatColor);
    mat.needsUpdate = true;
    if (!atlasWaiters.some(w => w.mat === mat))
      atlasWaiters.push({ mat, loadedColor, flatColor });
  }
  tex.dispose?.();
}

// ---- merged geometry --------------------------------------------------
function tileRect(tile) {
  const col = tile % 4, row = Math.floor(tile / 4), inset = 0.004;
  const u0 = col / 4 + inset, u1 = (col + 1) / 4 - inset;
  // flipY: image top row sits at v in [0.5, 1]
  const v1 = 1 - row / 2 - inset, v0 = v1 - 0.5 + inset * 2;
  return [u0, v0, u1, v1];
}
function mergeRows(THREE, rows, colorFor) {
  const pos = [], nor = [], col = [], uv = [], idx = [];
  let offset = 0;
  const color = new THREE.Color();
  for (const row of rows) {
    const [group, shape, x, y, z, a, b, c, d, e, f, g] = row;
    let geo, rx, ry, rz;
    if (shape === 0) { geo = new THREE.BoxGeometry(a, b, c); rx = d; ry = e; rz = f; }
    else { geo = new THREE.CylinderGeometry(a, b, c, Math.max(5, Math.round(d))); rx = e; ry = f; rz = g; }
    const m = new THREE.Matrix4()
      .makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0))
      .setPosition(x, y, z);
    geo.applyMatrix4(m);
    const p = geo.attributes.position, n = geo.attributes.normal, t = geo.attributes.uv;
    color.setHex(colorFor(row));
    const rect = GROUPS[group].tile >= 0 ? tileRect(GROUPS[group].tile) : null;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(color.r, color.g, color.b);
      if (rect && t) uv.push(rect[0] + t.getX(i) * (rect[2] - rect[0]),
                             rect[1] + t.getY(i) * (rect[3] - rect[1]));
      else uv.push(0, 0);
    }
    const index = geo.index;
    for (let i = 0; i < index.count; i++) idx.push(index.getX(i) + offset);
    offset += p.count;
    geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

function groupMaterial(THREE, group, registry, perVehicle = false) {
  const style = GROUPS[group];
  const make = () => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: style.rough ?? 0.8, metalness: style.metal ?? 0,
      ...(style.flat != null ? { color: style.flat } : {}),
      ...(style.emissive ? { emissive: style.emissive, emissiveIntensity: 0.35 } : {}),
    });
    if (style.tile >= 0)
      registerAtlas(mat, style.flat != null ? 0xffffff : null, style.flat ?? null);
    return mat;
  };
  const { mat: cache } = bodyCache(THREE);
  let mat = (perVehicle || group === "head" || group === "tail") ? make() : cache.get(group);
  if (!mat) { mat = make(); cache.set(group, mat); }
  if (group === "head") registry.headMat = mat;
  if (group === "tail") registry.tailMat = mat;
  if (group === "glass" && perVehicle) registry.glassMat = mat;
  return mat;
}

/**
 * buildTrafficVehicle(THREE, { type, color, accent, taxi, detail, signTexture })
 * Same userData contract as buildCar: { wheels, frontPivots, headMat,
 * tailMat, steeringWheel, spec } plus { type }.
 */
export function buildTrafficVehicle(THREE, opts = {}) {
  const type = normalizeTrafficType(opts.type ?? (opts.taxi ? "taxi" : "car"));
  if (type === "car" || type === "taxi") {
    const car = buildCar(THREE, { ...opts, taxi: type === "taxi" || !!opts.taxi });
    car.userData.nearDetail = null; // sedan interior is detail-based already
    car.userData.setNearDetail = () => false;
    car.userData.type = type;
    car.userData.spec = TRAFFIC_BODY_SPECS[type];
    return car;
  }
  const spec = TRAFFIC_BODY_SPECS[type];
  // الميكروباص المصري أبيض دائمًا: لون الأسطول يروح لخطه الجانبي لو ملوّن،
  // لا لجسمه كله (لقطة لعب: ميكروباص أخضر كامل ما اتقراش ميكروباص)
  const fleetColor = opts.color ?? DEFAULT_PAINT[type];
  const rgb = [(fleetColor >> 16) & 255, (fleetColor >> 8) & 255, fleetColor & 255];
  const saturated = Math.max(...rgb) - Math.min(...rgb) > 40;
  const paint = type === "microbus" ? DEFAULT_PAINT.microbus : fleetColor;
  const accent = opts.accent ?? (type === "microbus" && saturated
    ? fleetColor : DEFAULT_ACCENT[type]);
  const vehicle = new THREE.Group();
  const registry = {};
  const rows = PART_BUILDERS[type]();
  const byGroup = new Map();
  for (const row of rows) {
    if (!byGroup.has(row[0])) byGroup.set(row[0], []);
    byGroup.get(row[0]).push(row);
  }
  for (const [group, groupRows] of byGroup) {
    const geo = cachedGeo(THREE,
      `${type}|${group}|${group === "paint" ? paint : group === "accent" ? accent : ""}`,
      () => mergeRows(THREE, groupRows, row =>
        (row[1] === 0 ? row[11] : row[12]) ?? (group === "paint" ? paint
          : group === "accent" ? accent : GROUPS[group].color ?? 0xffffff)));
    // Microbus glass is per-vehicle: near detail makes THIS bus's
    // glass transparent to show the interior, neighbours stay opaque.
    const mesh = new THREE.Mesh(geo,
      groupMaterial(THREE, group, registry, type === "microbus" && group === "glass"));
    // Only silhouette groups cast shadows (second draw per caster);
    // glass/lights/lens/metal trim sit inside it. The motorcycle
    // rider (fabric/leather) is silhouette, so those cast too.
    mesh.castShadow = ["paint", "accent", "dark", "fabric", "leather"].includes(group);
    mesh.receiveShadow = true;
    vehicle.add(mesh);
  }
  // Wheels: steer pivot (front) wraps a spin group, like the sedan.
  // Tyre+hub merge into ONE mesh (vertex colours, atlas tread/chrome
  // tiles kept by mergeRows' UV remap): 4 wheel draws per vehicle,
  // not 8. Wheels do not cast shadows — the body silhouette covers
  // them and the shadow pass doubles every caster's draw.
  const wheels = [], frontPivots = [];
  const wheelWidth = type === "motorcycle" ? 0.09 : type === "truck" ? 0.30 : 0.22;
  const wheelGeo = cachedGeo(THREE, `${type}|wheel`, () => mergeRows(THREE, [
    C("tyre", 0, 0, 0, spec.wheelRadius, wheelWidth, 20, 0, 0, 0, 0x3a3d40),
    C("metal", 0, 0, 0, spec.wheelRadius * 0.55, wheelWidth + 0.01, 12, 0, 0, 0, 0xffffff),
  ], row => row[12]));
  const { mat: matCache } = bodyCache(THREE);
  let wheelMat = matCache.get("wheel");
  if (!wheelMat) {
    wheelMat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.8, metalness: 0.3, color: 0x9aa0a6 });
    registerAtlas(wheelMat, 0xffffff, 0x9aa0a6); // flat grey until atlas lands
    matCache.set("wheel", wheelMat);
  }
  for (const [wx, wz, front] of WHEELS[type]) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, spec.wheelRadius, wz);
    const spin = new THREE.Group();
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    spin.add(wheel);
    pivot.add(spin);
    vehicle.add(pivot);
    wheels.push(spin);
    if (front) frontPivots.push(pivot);
  }
  // Near detail: microbus interior / motorcycle rider, ONE merged
  // mesh, hidden (zero draws) until close. Hysteresis stops flicker
  // at the boundary; a boolean forces the state (close camera).
  let nearMesh = null, nearOn = false;
  const nearRows = type === "microbus" ? microbusInteriorParts()
    : type === "motorcycle" ? riderParts(accent) : null;
  if (nearRows) {
    let nearMat = matCache.get("nearDetail");
    if (!nearMat) {
      nearMat = new THREE.MeshStandardMaterial(
        { vertexColors: true, roughness: 0.9, metalness: 0 });
      matCache.set("nearDetail", nearMat);
    }
    nearMesh = new THREE.Mesh(
      mergeRows(THREE, nearRows, row => (row[1] === 0 ? row[11] : row[12]) ?? 0xffffff),
      nearMat);
    nearMesh.name = type === "microbus" ? "microbusInterior" : "motorcycleRider";
    nearMesh.visible = false;
    nearMesh.castShadow = false;
    nearMesh.receiveShadow = true;
    vehicle.add(nearMesh);
  }
  const NEAR = type === "motorcycle" ? [32, 38] : [18, 22]; // [show<=, hide>=]
  const setNearDetail = distOrBool => {
    if (!nearMesh) return false;
    const want = typeof distOrBool === "boolean" ? distOrBool
      : Number.isFinite(distOrBool)
        ? (nearOn ? distOrBool < NEAR[1] : distOrBool <= NEAR[0])
        : nearOn;
    if (want !== nearOn) {
      nearOn = want;
      nearMesh.visible = want;
      const gm = registry.glassMat;
      if (gm) { // this bus only: glass opens onto the interior
        gm.transparent = want;
        gm.opacity = want ? 0.38 : 1;
        gm.needsUpdate = true;
      }
    }
    return nearOn;
  };
  // Dirt/dents/scratches by damage % (shared material, hidden clean).
  let damageMat = matCache.get("damageOverlay");
  if (!damageMat) { damageMat = makeDamageMaterial(THREE); matCache.set("damageOverlay", damageMat); }
  const damageOverlay = buildDamageOverlay(THREE, type, damageMat);
  vehicle.add(damageOverlay.mesh);
  damageOverlay.setDamage(opts.damage ?? 0, opts.quality ?? "low");
  let disposed = false;
  vehicle.userData = {
    wheels, frontPivots, calipers: [], steeringWheel: null,
    headMat: registry.headMat ?? null, tailMat: registry.tailMat ?? null,
    glassMat: registry.glassMat ?? null,
    nearDetail: nearMesh, setNearDetail,
    get nearDetailOn() { return nearOn; },
    damageOverlay: damageOverlay.mesh,
    setDamageVisual: (damage, quality) => damageOverlay.setDamage(damage, quality),
    spec, type,
    // Detach + free per-vehicle head/tail materials only; cached shared
    // geometry/materials and the atlas survive for the rest of the fleet.
    dispose() {
      if (disposed) return { geometries: 0, materials: 0, textures: 0, instanced: 0 };
      disposed = true;
      unregisterAtlas(registry.headMat);
      unregisterAtlas(registry.tailMat);
      const { geo, mat } = bodyCache(THREE);
      return disposeObject3D(vehicle,
        { preserve: new Set([...geo.values(), ...mat.values(),
            ...(atlasTexture ? [atlasTexture] : [])]) });
    },
  };
  return vehicle;
}

export const _PARTS_FOR_TEST = { PART_BUILDERS, WHEELS, GROUPS, TILE,
  microbusInteriorParts, riderParts,
  atlasRegistrySize: () => atlasMats.size + atlasWaiters.length };
