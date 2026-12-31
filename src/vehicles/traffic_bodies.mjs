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
import { buildCar, buildFarCarMesh } from "./car_model.mjs";
import { disposeObject3D } from "../dispose.mjs";
import { buildDamageOverlay, makeDamageMaterial } from "./damage-overlay.mjs";
import { makeIndicatorMaterial, setIndicator, indicatorColorForX } from "./indicator.mjs";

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
  ind:    { tile: -1, rough: 0.35 }, // turn indicators, per-vehicle blink (indicator.mjs)
  // Low bucket merge (perf slice): paint+accent+lens in one mesh.
  // Paint/accent already share the paint atlas tile and bake their
  // colour into vertices; lens rows sample the tile corner (UV 0,0)
  // under their amber/white vertex colour. Glass/dark/fabric/
  // leather/metal keep their own materials (flat-colour atlas
  // contract), head/tail stay per-vehicle emissive.
  body:   { tile: TILE.paint, rough: 0.42, metal: 0.05 },
};
const BODY_GROUPS = new Set(["paint", "accent", "lens"]);

// Part rows: [group, shape, x,y,z, ...] shape 0 box (sx,sy,sz,rx,ry,rz),
// shape 1 cylinder (rTop,rBot,h,segments,rx,ry,rz) axis Y.
// Optional 13th element: vertex colour override (hex).
const B = (g, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, col) =>
  [g, 0, x, y, z, sx, sy, sz, rx, ry, rz, col];
const C = (g, x, y, z, r, h, seg = 14, rx = 0, ry = 0, rz = 0, col) =>
  [g, 1, x, y, z, r, r, h, seg, rx, ry, rz, col];
const pair = fn => [fn(-1), fn(1)]; // mirrored ±x parts
// r217 shape 2 = annular arch/mudguard prism (z-y arc extruded in x):
// [group,2,x,y,z,innerR,outerR,width,segments,0,0,0,color,startRad,endRad]
// shape 3 = side-profile prism (tank/seat): [group,3,x,y,z,width,
// profileName,0,0,0,0,0,color]. Both merge into existing buckets.
const A = (g, x, y, z, innerR, outerR, width, seg = 8, a0 = 0, a1 = Math.PI, col) =>
  [g, 2, x, y, z, innerR, outerR, width, seg, 0, 0, 0, col, a0, a1];
const P = (g, x, y, z, width, profile, col) =>
  [g, 3, x, y, z, width, profile, 0, 0, 0, 0, 0, col];
const CT = (g, x, y, z, rTop, rBot, h, seg = 12, rx = 0, ry = 0, rz = 0, col) =>
  [g, 1, x, y, z, rTop, rBot, h, seg, rx, ry, rz, col]; // tapered cylinder
export const TRAFFIC_R217 = Object.freeze({
  // r222: body-colour arch ring, 70 mm wide (was a 115 mm black
  // band); 5 segments pay for the restored chrome waist strip.
  microbusArchSegments: 5, microbusArchInnerM: 0.375, microbusArchOuterM: 0.445,
  motorcycleMudguardSegments: 10,
});
const PROFILES = {
  // [z,y] relative to row centre, ordered around the outline.
  motoTank: [[-0.38, -0.02], [-0.31, 0.13], [-0.08, 0.20], [0.24, 0.15],
    [0.38, 0.01], [0.27, -0.14], [-0.18, -0.17]],
  motoSeat: [[-0.36, 0.015], [-0.22, 0.075], [0.24, 0.065], [0.37, 0.01],
    [0.30, -0.055], [-0.28, -0.055]],
};

function microbusParts() {
  // Shell panels around a REAL doorway (right side, z -0.99..0.29)
  // and a hollow cabin: r147's solid lower body + full-length
  // glass/stripe meant the sliding panel opened onto a dark plane
  // and any boarding passenger would clip through body, glass and
  // accent stripe. Every right-side band is now segmented around
  // the doorway; the closed door panel (microbusDoorParts) fills
  // the opening, so the far silhouette is unchanged. Window band
  // lowered to 1.30..2.12 so seated passengers (heads ~1.75 m on
  // the 0.60 m floor) read through the glass and a standing
  // passenger fits under the 2.38 m roof lining.
  const segR = (g, y, sy, col) => [ // right-side band, doorway cut out
    B(g, 0.96, y, -1.805, 0.06, sy, 1.63, 0, 0, 0, col),
    B(g, 0.96, y, 1.455, 0.06, sy, 2.33, 0, 0, 0, col),
  ];
  const p = [
    // lower side panels (hollow cabin behind them), front/rear faces
    B("paint", -0.96, 0.79, 0, 0.06, 1.02, 5.24),          // left wall
    ...segR("paint", 0.79, 1.02),                          // right, door cut
    B("paint", 0.96, 0.42, -0.35, 0.06, 0.28, 1.28),       // doorway sill
    B("paint", 0, 0.79, -2.60, 1.92, 1.02, 0.06),
    B("paint", 0, 0.79, 2.60, 1.92, 1.02, 0.06),
    // above-window bands + roof
    ...pair(s => B("paint", s * 0.96, 2.24, 0.225, 0.06, 0.24, 4.79)),
    // r199 crowned roof: narrower slab + angled edge strips down to
    // the walls, so the bus roof is not a flat lid on a box.
    B("paint", 0, 2.46, 0.15, 1.80, 0.10, 4.95),
    ...pair(s => B("paint", s * 0.93, 2.40, 0.15, 0.16, 0.05, 4.95, 0, 0, -s * 0.5)),
    B("paint", 0, 2.34, -2.26, 1.92, 0.22, 0.06, 0.47), // windscreen header
    ...pair(s => B("paint", s * 0.90, 1.71, -2.42, 0.12, 1.05, 0.06, 0.47)), // A-pillars
    B("paint", 0, 2.24, 2.60, 1.92, 0.24, 0.06),       // rear panel above glass
    ...pair(s => B("paint", s * 0.86, 1.71, 2.60, 0.20, 0.82, 0.06)),
    B("paint", 0, 1.12, -2.635, 1.90, 0.36, 0.05),     // nose panel
    // front cab doors (both sides, ahead of the sliding door)
    ...pair(s => B("paint", s * 1.005, 0.82, -1.72, 0.025, 1.06, 1.12)),
    // accent stripe wrapping the body (Egyptian microbus line colour),
    // segmented on the right so it never crosses the open doorway
    B("accent", -1.015, 0.92, 0, 0.03, 0.22, 5.18),
    B("accent", 1.015, 0.92, -1.805, 0.03, 0.22, 1.63),
    B("accent", 1.015, 0.92, 1.455, 0.03, 0.22, 2.33),
    B("accent", 0, 0.92, -2.645, 1.90, 0.22, 0.03),
    B("accent", 0, 0.92, 2.645, 1.90, 0.22, 0.03),
    // glass band, opaque for traffic; right rear glass starts
    // behind the doorway (the door carries its own window)
    B("glass", 0, 1.71, -2.435, 1.70, 1.04, 0.035, 0.47),
    ...pair(s => B("glass", s * 0.97, 1.71, -1.68, 0.03, 0.82, 1.02)),
    B("glass", -0.97, 1.71, 0.72, 0.03, 0.82, 3.55),
    B("glass", 0.97, 1.71, 1.395, 0.03, 0.82, 2.21),
    B("glass", 0, 1.71, 2.635, 1.52, 0.82, 0.03),
    // pillars over the glass band (0.34/-1.11 frame the doorway)
    ...[-1.11, 0.34, 1.38, 2.34].flatMap(z =>
      pair(s => B("paint", s * 0.98, 1.71, z, 0.04, 0.86, 0.09))),
    // dark trim: chassis, bumpers, grille, mirrors, steps, rails
    B("dark", 0, 0.34, 0, 1.70, 0.22, 4.90),
    B("dark", 0, 0.47, -2.63, 1.86, 0.30, 0.14),
    B("dark", 0, 0.47, 2.63, 1.86, 0.30, 0.14),
    B("dark", 0, 0.92, -2.655, 1.05, 0.24, 0.04),
    B("dark", 0, 0.70, -2.64, 1.30, 0.14, 0.04),
    B("dark", 1.0, 1.18, 1.225, 0.025, 0.045, 1.85), // sliding rail
    ...pair(s => B("dark", s * 1.02, 1.72, -2.26, 0.18, 0.04, 0.04)),
    ...pair(s => B("dark", s * 1.13, 1.58, -2.26, 0.07, 0.30, 0.18)),
    ...pair(s => B("dark", s * 1.0, 0.30, -1.72, 0.22, 0.06, 0.95)),
    B("dark", 1.02, 0.30, -0.35, 0.26, 0.07, 1.15),  // boarding step
    B("dark", 0.86, 0.45, -0.35, 0.20, 0.06, 1.10),  // inner threshold step
    C("metal", -0.62, 0.22, 2.45, 0.035, 0.46, 6, Math.PI / 2), // exhaust tailpipe
    // lights and plates
    ...pair(s => B("head", s * 0.70, 0.98, -2.66, 0.42, 0.20, 0.04)),
    ...pair(s => B("ind", s * 0.70, 0.83, -2.645, 0.42, 0.07, 0.04, 0, 0, 0, 0xe08a00)),
    ...pair(s => B("ind", s * 1.02, 0.98, -1.22, 0.03, 0.07, 0.16, 0, 0, 0, 0xe08a00)), // side repeaters
    ...pair(s => B("tail", s * 0.84, 1.05, 2.66, 0.16, 0.52, 0.04)),
    ...pair(s => B("ind", s * 0.84, 0.72, 2.66, 0.16, 0.10, 0.04, 0, 0, 0, 0xe08a00)), // rear indicators: اللي وراه يشوف الغماز
    B("lens", 0, 0.47, -2.69, 0.44, 0.13, 0.02, 0, 0, 0, 0xf2f2f2),
    B("lens", 0, 0.74, 2.635, 0.44, 0.13, 0.02, 0, 0, 0, 0xf2f2f2),
    B("lens", 0.45, 2.02, -2.36, 0.55, 0.18, 0.02, 0.47, 0, 0, 0xf2f2f2), // route sign
    B("lens", 0, 2.55, 0.55, 1.08, 0.10, 1.85, 0, 0, 0, 0xe3e5df),        // roof A/C
    // curtains over the rear windows (right one behind the doorway)
    B("fabric", -0.99, 1.98, 0.72, 0.015, 0.20, 3.50, 0, 0, 0, 0xcfc3a5),
    B("fabric", 0.99, 1.98, 1.395, 0.015, 0.20, 2.21, 0, 0, 0, 0xcfc3a5),
    // r222: chrome waist strip under the glass restored (r217 cut
    // it to pay for arches; the bus read as a plain white slab).
    // Segmented on the right so it never crosses the doorway; the
    // sliding panel carries the accent stripe through the gap.
    B("metal", -1.0, 1.26, 0, 0.025, 0.035, 5.18),
    B("metal", 1.0, 1.26, -1.805, 0.025, 0.035, 1.63),
    B("metal", 1.0, 1.26, 1.455, 0.025, 0.035, 2.33),
    // r222 wheel arches: ONE accent-colour ring per wheel (accent
    // bucket, merges into body on Low) over the dark chassis, so
    // the tyre sits in a wheel well instead of meeting a flat
    // white wall or a black half-disc. Arch segment + exhaust
    // trims pay for the waist strip: body tris stay under r221.
    ...[-1, 1].flatMap(s => [-1.85, 1.75].map(z =>
      A("accent", s * 0.99, 0.35, z, TRAFFIC_R217.microbusArchInnerM,
        TRAFFIC_R217.microbusArchOuterM, 0.050, TRAFFIC_R217.microbusArchSegments))),
    // Windscreen wiper blades parked on the glass.
    ...pair(s => B("dark", s * 0.42, 1.34, -2.565, 0.035, 0.52, 0.018, 0.47, 0, s * 0.42)),
  ];
  return p;
}


// Sliding-door panel (right side, closed pose baked at x~1.01,
// z=-0.35). One merged mesh per microbus; the host slides it +Z
// along the rail when the bus dwells at a stop. Accent stripe and
// window ride with the panel, like the real Hiace-style door.
function microbusDoorParts(accent) {
  return [
    B("paint", 1.01, 0.81, -0.35, 0.035, 0.98, 1.28, 0, 0, 0, 0xeef0ec),
    B("accent", 1.032, 0.92, -0.35, 0.02, 0.22, 1.28, 0, 0, 0, accent),
    B("glass", 1.015, 1.71, -0.35, 0.03, 0.82, 1.10, 0, 0, 0, 0x16242c),
    B("paint", 1.01, 1.30, -0.35, 0.035, 0.10, 1.28, 0, 0, 0, 0xeef0ec),
    B("fabric", 0.985, 0.85, -0.35, 0.015, 0.80, 1.10, 0, 0, 0, 0x8a8378), // inner card
    B("dark", 1.035, 1.18, -0.92, 0.03, 0.05, 0.22, 0, 0, 0, 0x2b2d2f), // handle
    B("dark", 1.02, 0.36, -0.35, 0.04, 0.05, 1.28, 0, 0, 0, 0x2b2d2f),  // lower edge
    // r217 window seal frame riding with the sliding panel
    B("dark", 1.035, 2.13, -0.35, 0.02, 0.045, 1.16, 0, 0, 0, 0x2b2d2f),
    B("dark", 1.035, 1.29, -0.35, 0.02, 0.045, 1.16, 0, 0, 0, 0x2b2d2f),
    B("dark", 1.035, 1.71, -0.92, 0.02, 0.86, 0.045, 0, 0, 0, 0x2b2d2f),
    B("dark", 1.035, 1.71, 0.22, 0.02, 0.86, 0.045, 0, 0, 0, 0x2b2d2f),
  ];
}


function truckParts() {
  return [
    // cargo box (accent = box colour) with ribs and rear doors
    B("accent", 0, 1.98, 0.90, 2.36, 2.04, 4.60),
    ...[-1.9, -0.9, 0.1, 1.1, 2.1].flatMap(dz =>
      pair(s => B("accent", s * 1.19, 1.98, 0.90 + dz, 0.03, 1.96, 0.07))),
    ...pair(s => B("dark", s * 0.59, 1.98, 3.215, 0.05, 1.96, 0.03)), // rear door seam
    B("dark", 0, 0.82, 3.22, 2.20, 0.18, 0.06),                      // rear bumper
    // cab (paint) r199: not one box — wide lower cab, narrower
    // upper cab under a roof cap, air deflector up to the cargo box.
    B("paint", 0, 1.02, -2.42, 2.18, 0.95, 1.66),
    B("paint", 0, 0.62, -2.55, 2.18, 0.55, 1.40),
    B("paint", 0, 1.92, -2.38, 2.02, 0.86, 1.58),
    B("paint", 0, 2.38, -2.38, 1.92, 0.08, 1.50),
    B("paint", 0, 2.52, -2.05, 1.90, 0.05, 0.85, -0.42),             // air deflector
    B("glass", 0, 1.92, -3.105, 1.92, 0.78, 0.04, 0.32),             // windscreen
    ...pair(s => B("glass", s * 1.02, 1.92, -2.55, 0.03, 0.62, 1.05)),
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
    ...pair(s => B("ind", s * 0.82, 0.90, -3.23, 0.42, 0.08, 0.04, 0, 0, 0, 0xe08a00)),
    ...pair(s => B("tail", s * 1.02, 0.82, 3.225, 0.34, 0.18, 0.05)),
    ...pair(s => B("ind", s * 0.78, 0.82, 3.225, 0.14, 0.18, 0.05, 0, 0, 0, 0xe08a00)), // rear indicators جنب الذيل
    B("lens", 0, 0.55, -3.24, 0.50, 0.14, 0.02, 0, 0, 0, 0xf2f2f2),
    B("lens", 0, 0.82, 3.24, 0.50, 0.14, 0.02, 0, 0, 0, 0xf2f2f2),
  ];
}

function motorcycleParts() {
  return [
    // frame / engine / tank / seat
    B("dark", 0, 0.42, 0.05, 0.34, 0.32, 0.62),
    B("paint", 0, 0.62, 0.18, 0.30, 0.22, 0.55, -0.07),
    P("paint", 0, 0.84, -0.18, 0.34, "motoTank"),                    // r217 teardrop tank profile
    P("leather", 0, 0.87, 0.38, 0.30, "motoSeat"),                   // r217 stepped seat profile
    B("dark", 0, 0.92, -0.57, 0.22, 0.24, 0.12),                     // headlamp shell
    C("head", 0, 0.92, -0.64, 0.095, 0.03, 14, Math.PI / 2),
    B("tail", 0, 0.86, 0.94, 0.14, 0.07, 0.04),
    // غمازات على سيقان: الموتوسيكل كان بلا إشارة خالص (+4 صناديق/48 مثلث)
    ...pair(s => B("ind", s * 0.22, 0.92, -0.60, 0.07, 0.05, 0.04, 0, 0, 0, 0xe08a00)),
    ...pair(s => B("ind", s * 0.20, 0.86, 0.94, 0.07, 0.05, 0.04, 0, 0, 0, 0xe08a00)),
    // forks, handlebar, mirrors, exhaust (metal)
    ...pair(s => C("metal", s * 0.07, 0.68, -0.59, 0.028, 0.78, 8, 0.31)),
    ...pair(s => C("metal", s * 0.09, 0.56, 0.59, 0.03, 0.52, 8, -0.42)),
    C("metal", 0, 1.04, -0.42, 0.02, 0.72, 8, 0, 0, Math.PI / 2),    // handlebar
    ...pair(s => B("dark", s * 0.35, 1.17, -0.40, 0.14, 0.09, 0.02, 0, -s * 0.26)),
    ...pair(s => C("dark", s * 0.30, 1.04, -0.42, 0.032, 0.15, 8, 0, 0, Math.PI / 2)),
    CT("metal", 0.20, 0.28, 0.46, 0.068, 0.042, 0.72, 12, Math.PI / 2 - 0.03), // r217 tapered muffler
    ...pair(s => B("dark", s * 0.24, 0.34, 0.05, 0.16, 0.03, 0.09)), // pegs
    // r217 mudguards: continuous arcs over the tyres, not flat boxes
    A("paint", 0, 0.33, -0.70, 0.36, 0.40, 0.19,
      TRAFFIC_R217.motorcycleMudguardSegments, Math.PI * 0.18, Math.PI * 0.88),
    A("paint", 0, 0.33, 0.70, 0.36, 0.40, 0.19,
      TRAFFIC_R217.motorcycleMudguardSegments, Math.PI * 0.12, Math.PI * 0.82),
    // frame down-tubes, swingarm and engine cooling fins
    ...pair(s => C("dark", s * 0.10, 0.62, -0.28, 0.024, 0.62, 6, 0.62)),
    ...pair(s => B("dark", s * 0.11, 0.36, 0.42, 0.035, 0.07, 0.58, 0.05)),
    ...[0, 1, 2, 3].map(i => B("dark", 0, 0.34 + i * 0.075, -0.02, 0.40, 0.018, 0.42)),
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
const SEAT = 0x31556b, SEAT_WORN = 0x9a6a3f, TRIM = 0x2e2c2a; // r217 blue benches, tan inserts
function microbusInteriorParts() {
  // Real floor height (0.60 m): r147 sat everyone on a 1.44 m
  // platform with no legs, which read as a high-floor bus and made
  // standing/boarding impossible. Now: step 0.30 -> threshold
  // 0.45 -> floor 0.60, cushions at 0.945, seated heads ~1.75 m
  // in the lowered window band, standing head 2.30 m under the
  // roof. First bench is a narrow left pair so the doorway aisle
  // (x ~0.55) stays clear for boarding passengers.
  const p = [
    B("dark", 0, 0.575, 0.25, 1.82, 0.05, 4.65, 0, 0, 0, 0x3a3733), // cabin floor
    B("dark", 0, 1.02, -2.28, 1.72, 0.30, 0.42, 0, 0, 0, TRIM),    // dashboard
    B("dark", 0, 1.19, -2.24, 1.72, 0.05, 0.36, 0, 0, 0, 0x45413c),// dash top pad
    B("dark", 0, 1.98, -2.12, 0.34, 0.11, 0.03, 0, 0, 0, 0x1c1e20),// rear-view mirror
    B("fabric", 0, 2.36, 0.45, 0.30, 0.03, 2.60, 0, 0, 0, 0xd8d2c2),// ceiling light strip
    ...pair(s => C("metal", s * 0.72, 2.06, 0.55, 0.022, 3.30, 8, Math.PI / 2, 0, 0, 0x9aa0a6)), // grab rails
    C("dark", -0.48, 1.06, -2.08, 0.03, 0.34, 8, 1.05, 0, 0, TRIM), // steering column
    C("dark", -0.48, 1.14, -1.94, 0.055, 0.05, 10, Math.PI / 2 - 0.35, 0, 0, TRIM), // hub
    ...[0, 1, 2, 3, 4, 5].map(i => {
      const a = i / 6 * Math.PI * 2;
      return B("dark", -0.48 + Math.cos(a) * 0.19, 1.14 + Math.sin(a) * 0.185,
        -1.94 - Math.sin(a) * 0.065, 0.13, 0.035, 0.035, 0.35, 0, a, TRIM);
    }),
    C("dark", -0.10, 1.00, -1.78, 0.018, 0.34, 8, 0.25, 0, 0, TRIM), // gear lever
    B("dark", -0.10, 1.18, -1.82, 0.055, 0.055, 0.055, 0, 0, 0, 0x17181a),
    // wall liners + doorway grab pole (boarding handhold)
    B("fabric", -0.915, 0.95, 0.25, 0.02, 0.70, 4.60, 0, 0, 0, 0x9a917f),
    B("fabric", 0.915, 0.95, 1.455, 0.02, 0.70, 2.30, 0, 0, 0, 0x9a917f),
    C("metal", 0.86, 1.35, -0.90, 0.02, 1.45, 8, 0, 0, 0, 0xc0c6cc),
    B("lens", 0.90, 1.24, -0.20, 0.02, 0.05, 0.30, 0, 0, 0, 0xfff2cc), // step light
  ];
  for (const x of [-0.48, 0.48]) { // driver + front passenger
    p.push(B("fabric", x, 0.88, -1.62, 0.56, 0.13, 0.52, 0, 0, 0, SEAT));
    p.push(B("fabric", x, 1.24, -1.34, 0.56, 0.66, 0.13, -0.10, 0, 0, SEAT));
    p.push(B("fabric", x, 1.64, -1.30, 0.30, 0.16, 0.09, -0.10, 0, 0, SEAT_WORN));
  }
  // benches: narrow left pair by the door, then full benches.
  // Right seats at z 1.45/2.22 stay empty for boarding passengers.
  const benches = [
    { z: -0.55, x: -0.45, w: 0.92 }, { z: 0.45, x: -0.06, w: 1.62 },
    { z: 1.45, x: -0.06, w: 1.62 }, { z: 2.22, x: -0.06, w: 1.62 },
  ];
  for (const b of benches) {
    p.push(B("fabric", b.x, 0.88, b.z, b.w, 0.13, 0.50, 0, 0, 0, SEAT));
    p.push(B("fabric", b.x, 1.24, b.z + 0.28, b.w, 0.66, 0.13, -0.08, 0, 0, SEAT));
    p.push(B("fabric", b.x, 1.30, b.z + 0.205, Math.min(0.34, b.w), 0.52, 0.02, -0.08, 0, 0, SEAT_WORN));
    p.push(B("dark", b.x, 0.68, b.z, b.w - 0.15, 0.28, 0.40, 0, 0, 0, 0x2e2c2a)); // bench base
    for (const x of [b.x - b.w / 4, b.x + b.w / 4])
      p.push(B("fabric", x, 1.64, b.z + 0.32, 0.30, 0.15, 0.09, -0.08, 0, 0, SEAT_WORN));
  }
  // r131 near dressing at the new heights: visors, pedals,
  // handbrake, dome light — same single near mesh, +0 draws.
  p.push(...pair(s => B("dark", s * 0.48, 1.96, -2.18, 0.52, 0.16, 0.02, 0.5, 0, 0, 0x8a8378))); // شماسات
  p.push(...[-0.62, -0.48, -0.34].map(x =>
    B("dark", x, 0.72, -2.02, 0.09, 0.14, 0.02, -0.5, 0, 0, 0x22201e))); // دواسات
  p.push(C("dark", 0.02, 0.98, -1.55, 0.02, 0.30, 6, 0.9, 0, 0, TRIM)); // فرامل يد
  p.push(B("lens", 0, 2.385, 0.45, 0.22, 0.02, 0.30, 0, 0, 0, 0xfff2cc)); // نور سقف
  p.push(...microbusPeopleParts()); // driver + passengers + cabin dressing
  return p;
}
function riderParts(accent = 0xe86a17) {
  const jacket = 0x3e5c50, pants = 0x2c3138, skin = 0xa9714b;
  return [
    B("fabric", 0, 1.24, 0.24, 0.37, 0.57, 0.25, -0.31, 0, 0, jacket),
    B("fabric", 0, 1.30, 0.115, 0.38, 0.10, 0.03, -0.31, 0, 0, 0xd8d2c2),
    C("fabric", 0, 1.50, 0.10, 0.055, 0.12, 6, 0.25, 0, 0, skin),
    C("accent", 0, 1.62, 0.05, 0.15, 0.25, 12, 0.20, 0, 0, accent),     // helmet
    B("dark", 0, 1.63, -0.085, 0.24, 0.09, 0.05, 0.20, 0, 0, 0x14181c), // visor
    ...pair(s => C("fabric", s * 0.25, 1.30, -0.01, 0.058, 0.34, 6, 0.74, 0, s * 0.18, jacket)),
    ...pair(s => C("fabric", s * 0.30, 1.11, -0.27, 0.05, 0.34, 6, 1.14, 0, 0, jacket)),
    ...pair(s => B("dark", s * 0.30, 1.04, -0.42, 0.09, 0.07, 0.13, 0, 0, 0, 0x1c1c1e)), // gloves on grips
    ...pair(s => C("dark", s * 0.19, 0.77, 0.16, 0.072, 0.50, 6, 0.88, 0, s * 0.14, pants)),
    ...pair(s => C("dark", s * 0.24, 0.49, 0.015, 0.058, 0.30, 6, -0.26, 0, 0, pants)),
    ...pair(s => B("dark", s * 0.24, 0.36, -0.01, 0.09, 0.07, 0.24, 0, 0, 0, 0x22201e)), // boots
    // r131: reflective jacket stripe (night read), helmet strap — merged with the rider, +0 draws
    B("fabric", 0, 1.16, 0.345, 0.38, 0.055, 0.02, -0.31, 0, 0, 0xd8e4ea),
    B("dark", 0, 1.47, 0.02, 0.05, 0.10, 0.02, 0.2, 0, 0, 0x14181c),
  ];
}


// ---- seated people + Egyptian cabin detail (near only) --------------
// One low-poly seated figure from merged rows: torso/head/arms/legs,
// headwear variant (hair/scarf/cap/bald), optional phone/bag. Facing
// -Z, hips at (x, z), cushion top at seatY, feet toward floorY.
// ~124-160 tris per person, always inside the single near-detail
// mesh, so people cost zero extra draw calls and vanish past the
// near radius. No brands, no external models.
const SKIN = [0xa9714b, 0x8d5a3b, 0xc08a5e, 0x7a4a2e];
function seatedPerson(o) {
  const { x, z, seatY, floorY = seatY - 0.42, shirt, pants = 0x2c3138,
    skin = SKIN[0], head = "hair", headColor = 0x241a12,
    driver = false, phone = false, bag = null, shins = true } = o;
  const p = [
    B("fabric", x, seatY + 0.30, z + 0.03, 0.38, 0.46, 0.24, 0.08, 0, 0, shirt), // torso
    C("fabric", x, seatY + 0.62, z - 0.01, 0.105, 0.25, 7, 0, 0, 0, skin),       // head
  ];
  if (head === "hair")
    p.push(B("fabric", x, seatY + 0.72, z + 0.03, 0.22, 0.11, 0.22, 0, 0, 0, headColor));
  else if (head === "scarf") {
    p.push(C("fabric", x, seatY + 0.63, z, 0.128, 0.30, 7, 0, 0, 0, headColor));
    p.push(B("fabric", x, seatY + 0.38, z - 0.13, 0.27, 0.34, 0.05, 0.08, 0, 0, headColor)); // drape
  } else if (head === "cap") {
    p.push(C("fabric", x, seatY + 0.74, z, 0.118, 0.09, 7, 0, 0, 0, headColor));
    p.push(B("fabric", x, seatY + 0.70, z - 0.17, 0.20, 0.025, 0.15, 0, 0, 0, headColor)); // brim
  }
  for (const s of [-1, 1]) {
    if (o.strapArm && s > 0) { // يمين مرفوعة ماسكة الحزام المعلّق: نفس الصفين، صفر مثلثات زيادة
      p.push(B("fabric", x + 0.27, seatY + 0.48, z + 0.02, 0.11, 0.55, 0.11, 0, 0, -0.35, shirt));
      p.push(B("fabric", x + 0.24, seatY + 0.68, z + 0.05, 0.09, 0.14, 0.09, 0, 0, 0, skin)); // قبضة على الحلقة
    } else {
      p.push(B("fabric", x + s * 0.24, seatY + 0.34, z - 0.07, 0.11, 0.34, 0.11, 0.45, 0, s * 0.08, shirt)); // upper arm
      if (driver) // forearms forward onto the wheel
        p.push(B("fabric", x + s * 0.185, seatY + 0.24, z - 0.33, 0.09, 0.09, 0.38, 0, 0, 0, skin)); // r170 ساعدان على إطار 0.167 لا برّاه
      else // forearms resting on the lap
        p.push(B("fabric", x + s * 0.17, seatY + 0.13, z - 0.24, 0.09, 0.08, 0.30, 0.12, 0, 0, skin));
    }
    p.push(B("fabric", x + s * 0.11, seatY + 0.01, z - 0.25, 0.15, 0.13, 0.44, -0.05, 0, 0, pants)); // thigh
    if (shins) {
      const drop = Math.max(0.18, seatY - floorY);
      p.push(B("fabric", x + s * 0.11, seatY - drop / 2, z - 0.46, 0.12, drop, 0.12, 0.08, 0, 0, pants));
      p.push(B("dark", x + s * 0.11, floorY + 0.035, z - 0.52, 0.12, 0.07, 0.26, 0, 0, 0, 0x22201e)); // shoe
    }
  }
  if (driver || o.belt) // حزام أمان قطري على الصدر (قريب فقط، داخل نفس الرسم)
    p.push(B("dark", x + 0.02, seatY + 0.34, z - 0.145, 0.055, 0.52, 0.02, 0.08, 0, 0.62, 0x1c1c1e));
  if (phone) {
    p.push(B("dark", x, seatY + 0.26, z - 0.36, 0.09, 0.16, 0.02, -0.45, 0, 0, 0x14181c));
    p.push(B("lens", x, seatY + 0.265, z - 0.372, 0.07, 0.13, 0.006, -0.45, 0, 0, 0x9fd4e8)); // lit screen
  }
  if (bag != null)
    p.push(B("fabric", x + 0.05, seatY + 0.16, z - 0.30, 0.30, 0.24, 0.13, 0.1, 0.2, 0, bag)); // bag on lap
  return p;
}

// Microbus people + cabin dressing, appended to the interior rows:
// driver at the wheel, front passenger, three bench passengers
// (scarf/cap/phone/bag variants), fare tray with coins on the dash,
// cassette, little dash fan, prayer beads on the mirror, hanging
// grab straps, windscreen stickers. All near-only, one draw.
function microbusPeopleParts() {
  const p = [
    ...seatedPerson({ x: -0.48, z: -1.55, seatY: 0.92, floorY: 0.60, shirt: 0x33526b,
      skin: SKIN[1], head: "cap", headColor: 0x1f3a5f, driver: true }),
    ...seatedPerson({ x: 0.48, z: -1.55, seatY: 0.92, floorY: 0.60, shirt: 0x7a4a63,
      skin: SKIN[2], head: "scarf", headColor: 0xd8cfc0, bag: 0x4a3520 }),
    ...seatedPerson({ x: -0.52, z: -0.50, seatY: 0.92, floorY: 0.60, shirt: 0x4a6741,
      skin: SKIN[0], head: "hair", phone: true }),
    ...seatedPerson({ x: 0.48, z: 0.50, seatY: 0.92, floorY: 0.60, shirt: 0xb8b0a0,
      skin: SKIN[3], head: "bald", strapArm: true }), // ماسك حزام السكة اللي فوقه (x .72, z .55)
    ...seatedPerson({ x: -0.18, z: 1.50, seatY: 0.92, floorY: 0.60, shirt: 0x8c3b2e,
      skin: SKIN[1], head: "scarf", headColor: 0x33526b, bag: 0x22201e }),
    // fare tray + coins beside the driver (الأجرة على التابلوه)
    B("dark", -0.05, 1.235, -2.18, 0.34, 0.035, 0.24, 0, 0, 0, 0x5a4632),
    C("metal", -0.13, 1.26, -2.20, 0.035, 0.012, 7, 0, 0, 0, 0xd8c98a),
    C("metal", -0.02, 1.26, -2.13, 0.030, 0.012, 7, 0, 0, 0, 0xc0c6cc),
    C("metal", 0.07, 1.26, -2.22, 0.032, 0.012, 7, 0, 0, 0, 0xd8c98a),
    // cassette deck + knobs in the dash face
    B("dark", 0.28, 1.04, -2.06, 0.30, 0.11, 0.03, 0, 0, 0, 0x17181a),
    B("lens", 0.28, 1.06, -2.045, 0.16, 0.045, 0.01, 0, 0, 0, 0xe8a33d),
    ...pair(s => C("dark", 0.28 + s * 0.11, 1.00, -2.045, 0.022, 0.025, 7, Math.PI / 2, 0, 0, 0x3a3d40)),
    // little dash fan (مروحة التابلوه)
    C("dark", 0.68, 1.34, -2.16, 0.085, 0.04, 9, Math.PI / 2 - 0.3, 0, 0, 0x2b2d2f),
    B("dark", 0.68, 1.22, -2.20, 0.04, 0.10, 0.04, 0, 0, 0, 0x2b2d2f),
    // prayer beads hanging from the mirror (سبحة)
    ...[0, 1, 2, 3, 4].map(i =>
      B("lens", -0.06 + i * 0.03, 1.86 - Math.sin(i / 4 * Math.PI) * 0.07, -2.08,
        0.024, 0.024, 0.024, 0, 0, 0, 0x8c5a2e)),
    // hanging grab straps from the ceiling rails
    ...[-0.35, 0.55, 1.45].flatMap(z => pair(s =>
      B("dark", s * 0.72, 1.92, z, 0.03, 0.26, 0.015, 0, 0, 0, 0x3a3733))),
    // windscreen corner stickers + aisle mat
    B("lens", -0.72, 1.86, -2.34, 0.14, 0.10, 0.01, 0.47, 0, 0, 0x2e7d32),
    B("lens", -0.72, 1.72, -2.40, 0.14, 0.08, 0.01, 0.47, 0, 0, 0xe8a33d),
    B("dark", 0.42, 0.61, 0.55, 0.55, 0.015, 3.30, 0, 0, 0, 0x2e2c2a),
  ];
  return p;
}

// Motorcycle near detail beyond the rider: twin gauge pods with
// needles, phone on a bar mount, levers/switchgear/cables, tank
// cap, side panels, chain, rear shocks, front disc, kick lever,
// delivery-box lid/reflector/label stripes (no brand). Near only.
function motorcycleDetailParts() {
  return [
    // gauge cluster: two pods, faces, needles, bracket
    ...pair(s => C("dark", s * 0.075, 1.06, -0.50, 0.052, 0.045, 9, Math.PI / 2 - 0.55, 0, 0, 0x17181a)),
    ...pair(s => C("lens", s * 0.075, 1.075, -0.485, 0.044, 0.01, 9, Math.PI / 2 - 0.55, 0, 0, 0xf2ead2)),
    B("lens", -0.075, 1.082, -0.478, 0.008, 0.036, 0.006, -0.55, 0, 0.7, 0xc01818), // speedo needle
    B("lens", 0.075, 1.082, -0.478, 0.008, 0.036, 0.006, -0.55, 0, -0.4, 0xc01818),
    B("dark", 0, 1.00, -0.50, 0.20, 0.03, 0.05, 0, 0, 0, 0x2b2d2f),
    // phone on a handlebar mount (الخرايط قدام السواق)
    B("dark", 0.16, 1.13, -0.44, 0.085, 0.15, 0.018, -0.5, 0, 0, 0x14181c),
    B("lens", 0.16, 1.138, -0.432, 0.068, 0.13, 0.006, -0.5, 0, 0, 0x9fd4e8),
    B("dark", 0.16, 1.05, -0.42, 0.03, 0.06, 0.03, 0, 0, 0, 0x2b2d2f),
    // levers, switchgear, cables
    ...pair(s => B("metal", s * 0.27, 1.02, -0.50, 0.16, 0.015, 0.03, 0, s * 0.35, 0, 0xc0c6cc)),
    ...pair(s => B("dark", s * 0.20, 1.05, -0.42, 0.07, 0.05, 0.06, 0, 0, 0, 0x1c1c1e)),
    ...pair(s => C("dark", s * 0.05, 0.82, -0.52, 0.011, 0.42, 5, 0.25, 0, s * 0.1, 0x17181a)),
    // tank cap, side panels, seat strap
    C("metal", 0, 1.005, -0.22, 0.045, 0.025, 9, 0.1, 0, 0, 0xc0c6cc),
    ...pair(s => B("paint", s * 0.17, 0.58, 0.28, 0.03, 0.24, 0.44, -0.05, 0, 0, 0x8c1d24)),
    B("dark", 0, 0.945, 0.42, 0.32, 0.02, 0.06, -0.05, 0, 0, 0x2b2d2f),
    // chain, rear shocks, front disc + caliper, kick lever, stands
    B("dark", -0.10, 0.36, 0.42, 0.03, 0.07, 0.62, 0.06, 0, 0, 0x2e2c2a),
    ...pair(s => C("metal", s * 0.13, 0.62, 0.62, 0.032, 0.44, 7, -0.42, 0, 0, 0x9aa0a6)),
    C("metal", 0.065, 0.33, -0.70, 0.115, 0.018, 12, 0, 0, Math.PI / 2, 0xc0c6cc),
    B("lens", 0.075, 0.42, -0.60, 0.04, 0.09, 0.07, 0.4, 0, 0, 0xc01818),
    B("metal", 0.22, 0.34, 0.12, 0.16, 0.025, 0.04, 0, -0.5, 0.3, 0x9aa0a6),
    ...pair(s => C("dark", s * 0.14, 0.16, 0.30, 0.016, 0.34, 5, 0.5, 0, s * 0.25, 0x2b2d2f)),
    // delivery box: lid seam, reflector, label stripes, rack
    B("dark", 0, 1.285, 0.74, 0.44, 0.035, 0.44, 0, 0, 0, 0x2b2d2f),
    B("lens", 0, 1.02, 0.955, 0.20, 0.05, 0.015, 0, 0, 0, 0xc01818),
    B("lens", 0, 1.16, 0.955, 0.30, 0.09, 0.015, 0, 0, 0, 0xf2f2f2),
    B("lens", 0, 1.16, 0.963, 0.22, 0.03, 0.008, 0, 0, 0, 0x1763a6),
    ...pair(s => B("metal", s * 0.14, 0.90, 0.74, 0.03, 0.03, 0.40, 0, 0, 0, 0x9aa0a6)),
    // r131: front plate, delivery-box top handle
    B("lens", 0, 0.78, -0.66, 0.24, 0.13, 0.015, 0.31, 0, 0, 0xf2f2f2),
    B("dark", 0, 1.33, 0.74, 0.20, 0.03, 0.05, 0, 0, 0, 0x2b2d2f),
    ...pair(s => B("dark", s * 0.09, 1.315, 0.74, 0.03, 0.04, 0.05, 0, 0, 0, 0x2b2d2f)),
    // exhaust heat shield slots
    ...[0.28, 0.46, 0.64].map(z =>
      B("dark", 0.255, 0.30, z, 0.015, 0.03, 0.09, 0, 0, 0, 0x2e2c2a)),
  ];
}

// Sedan/taxi traffic near detail (detail:'low' only; the player's
// high car already has a full interior): simplified cabin — seats
// with coloured covers, dash, wheel, console — plus driver and a
// seed-varied passenger, and for taxis the meter with lit screen,
// phone mount, beads and tissue box on the rear shelf. One merged
// mesh, hidden past ~16 m; glass opens only on this car.
const SEDAN_SHIRTS = [0x33526b, 0x6b4a2e, 0x4a6741, 0x7a4a63, 0xb8b0a0, 0x8c3b2e];
function sedanNearParts(taxi = false, seed = 0) {
  const s = Math.abs(Math.floor(seed)) % 997;
  const cover = [0x31556b, 0x7a3040, 0x3f6b4f][s % 3]; // r217 saturated seat covers
  const p = [
    B("dark", 0, 0.40, 0.15, 1.50, 0.05, 2.10, 0, 0, 0, 0x33302c),      // cabin floor
    B("dark", 0, 0.92, -0.72, 1.52, 0.24, 0.34, 0, 0, 0, 0x35322e),     // dashboard
    B("dark", 0, 1.05, -0.70, 1.52, 0.04, 0.32, 0, 0, 0, 0x45413c),     // dash pad
    B("dark", -0.38, 0.98, -0.56, 0.34, 0.16, 0.04, -0.35, 0, 0, 0x17181a), // cluster
    B("lens", -0.38, 0.99, -0.535, 0.26, 0.10, 0.012, -0.35, 0, 0, 0xd8e4ea),
    B("dark", 0.05, 0.94, -0.56, 0.24, 0.15, 0.03, -0.3, 0, 0, 0x17181a),   // centre screen
    B("lens", 0.05, 0.945, -0.54, 0.20, 0.11, 0.01, -0.3, 0, 0, 0x7fb6c9),
    B("dark", 0, 0.62, -0.18, 0.26, 0.22, 0.85, 0, 0, 0, 0x35322e),     // console
    C("dark", 0, 0.80, -0.34, 0.016, 0.20, 6, 0.2, 0, 0, 0x17181a),     // gear lever
    B("dark", 0, 1.28, -0.58, 0.30, 0.10, 0.03, 0, 0, 0, 0x1c1e20),     // mirror
    // steering wheel: rim segments + hub + column
    C("dark", -0.38, 0.86, -0.52, 0.028, 0.24, 6, 1.05, 0, 0, 0x2e2c2a),
    ...[0, 1, 2, 3, 4, 5].map(i => {
      const a = i / 6 * Math.PI * 2;
      return B("dark", -0.38 + Math.cos(a) * 0.167, 0.92 + Math.sin(a) * 0.162,
        -0.44 - Math.sin(a) * 0.054, 0.115, 0.032, 0.032, 0.35, 0, a, 0x2e2c2a); // r170 قطر ~0.37م زي طارة اللاعب، نفس الصفوف
    }),
    C("dark", -0.38, 0.92, -0.44, 0.055, 0.05, 8, Math.PI / 2 - 0.35, 0, 0, 0x35322e),
  ];
  for (const x of [-0.38, 0.38]) { // front seats with covers
    p.push(B("fabric", x, 0.52, 0.02, 0.54, 0.13, 0.52, 0, 0, 0, cover));
    p.push(B("fabric", x, 0.86, 0.30, 0.54, 0.62, 0.13, 0.10, 0, 0, cover));
    p.push(B("fabric", x, 0.86, 0.225, 0.30, 0.50, 0.02, 0.10, 0, 0, 0xe8a33d)); // r217 amber cover stripe
    p.push(B("fabric", x, 1.24, 0.34, 0.28, 0.15, 0.09, 0.10, 0, 0, cover));
  }
  // rear bench + shelf tissue box (علبة المناديل ورا)
  p.push(B("fabric", 0, 0.50, 0.78, 1.42, 0.13, 0.50, 0, 0, 0, cover));
  p.push(B("fabric", 0, 0.84, 1.04, 1.42, 0.60, 0.13, 0.10, 0, 0, cover));
  p.push(B("lens", -0.35, 1.02, 1.22, 0.24, 0.09, 0.12, 0, 0.15, 0, 0xe8e2d2));
  // driver always; passenger on most seeds, rear passenger sometimes
  p.push(...seatedPerson({ x: -0.38, z: 0.02, seatY: 0.56, floorY: 0.30,
    shirt: SEDAN_SHIRTS[s % 6], skin: SKIN[s % 4],
    head: s % 3 === 0 ? "cap" : "hair", headColor: 0x1f3a5f, driver: true }));
  if (s % 4 !== 3)
    p.push(...seatedPerson({ x: 0.38, z: 0.02, seatY: 0.56, floorY: 0.30,
      shirt: SEDAN_SHIRTS[(s + 2) % 6], skin: SKIN[(s + 1) % 4],
      head: s % 2 ? "scarf" : "hair", headColor: s % 2 ? 0xd8cfc0 : 0x241a12,
      phone: s % 3 === 1, bag: s % 2 ? 0x4a3520 : null, belt: true }));
  if (s % 5 === 2 && s % 4 === 3) // rear passenger only when front is empty (tris cap)
    p.push(...seatedPerson({ x: -0.36, z: 0.80, seatY: 0.54, floorY: 0.38,
      shirt: SEDAN_SHIRTS[(s + 4) % 6], skin: SKIN[(s + 2) % 4], head: "hair" }));
  // r131 near dressing: visors, grab handles, door pockets,
  // handbrake, pedals — same single near mesh, +0 draws.
  p.push(...pair(s => B("dark", s * 0.38, 1.24, -0.52, 0.44, 0.13, 0.02, 0.45, 0, 0, 0x8a8378)));
  p.push(...pair(s => C("dark", s * 0.68, 1.22, 0.10, 0.016, 0.26, 6, Math.PI / 2, 0, 0, 0x45413c)));
  p.push(...pair(s => B("dark", s * 0.70, 0.58, -0.05, 0.03, 0.16, 0.62, 0, 0, 0, 0x2e2c2a)));
  p.push(C("dark", 0.10, 0.68, 0.02, 0.018, 0.26, 6, 1.0, 0, 0, 0x17181a)); // فرامل يد
  p.push(...[-0.48, -0.36].map(x =>
    B("dark", x, 0.46, -0.52, 0.09, 0.13, 0.02, -0.5, 0, 0, 0x22201e))); // دواسات
  if (taxi) {
    // meter with lit fare screen on the dash (العداد شغال)
    p.push(B("dark", -0.05, 1.14, -0.66, 0.20, 0.11, 0.05, -0.25, 0, 0, 0x17181a));
    p.push(B("lens", -0.05, 1.15, -0.632, 0.16, 0.07, 0.012, -0.25, 0, 0, 0xffc94d));
    p.push(B("dark", -0.05, 1.06, -0.68, 0.04, 0.06, 0.04, 0, 0, 0, 0x2b2d2f));
    // phone mount + beads on the mirror
    p.push(B("dark", 0.34, 1.08, -0.62, 0.085, 0.15, 0.018, -0.4, 0, 0, 0x14181c));
    p.push(B("lens", 0.34, 1.088, -0.61, 0.068, 0.13, 0.006, -0.4, 0, 0, 0x9fd4e8));
    for (let i = 0; i < 5; i++)
      p.push(B("lens", -0.06 + i * 0.03, 1.17 - Math.sin(i / 4 * Math.PI) * 0.055, -0.56,
        0.022, 0.022, 0.022, 0, 0, 0, 0x8c5a2e));
  }
  return p;
}

// Truck cab near detail: driver, dash, big wheel, bench, bunk
// curtain and a hanging ornament. Near only, glass opens per-truck.
function truckNearParts() {
  return [
    B("dark", 0, 0.92, -2.45, 2.00, 0.06, 1.50, 0, 0, 0, 0x33302c),     // cab floor
    B("dark", 0, 1.52, -3.02, 1.96, 0.34, 0.36, 0, 0, 0, 0x35322e),     // dashboard
    B("dark", -0.52, 1.62, -2.86, 0.42, 0.20, 0.04, -0.3, 0, 0, 0x17181a), // cluster
    B("lens", -0.52, 1.63, -2.835, 0.34, 0.13, 0.012, -0.3, 0, 0, 0xd8e4ea),
    C("dark", -0.52, 1.42, -2.82, 0.03, 0.30, 6, 1.0, 0, 0, 0x2e2c2a),  // column
    ...[0, 1, 2, 3, 4, 5].map(i => {
      const a = i / 6 * Math.PI * 2;
      return B("dark", -0.52 + Math.cos(a) * 0.23, 1.52 + Math.sin(a) * 0.225,
        -2.72 - Math.sin(a) * 0.075, 0.155, 0.04, 0.04, 0.35, 0, a, 0x2e2c2a);
    }),
    B("fabric", -0.52, 1.12, -2.28, 0.62, 0.16, 0.56, 0, 0, 0, 0x51606e), // driver seat
    B("fabric", -0.52, 1.52, -1.98, 0.62, 0.72, 0.14, 0.08, 0, 0, 0x51606e),
    B("fabric", 0.48, 1.12, -2.28, 0.95, 0.16, 0.56, 0, 0, 0, 0x51606e),  // bench
    B("fabric", 0.48, 1.52, -1.98, 0.95, 0.72, 0.14, 0.08, 0, 0, 0x51606e),
    B("fabric", 0, 2.18, -1.82, 1.90, 0.30, 0.04, 0, 0, 0, 0x8c3b2e),     // bunk curtain
    ...[0, 1, 2, 3].map(i =>
      B("lens", -0.045 + i * 0.03, 2.02 - Math.sin(i / 3 * Math.PI) * 0.05, -2.98,
        0.024, 0.024, 0.024, 0, 0, 0, 0x8c5a2e)),                        // beads
    // r131: visors, pedals, handbrake, bunk pillow
    ...pair(s => B("dark", s * 0.52, 2.24, -2.92, 0.62, 0.17, 0.02, 0.4, 0, 0, 0x8a8378)),
    ...[-0.66, -0.52, -0.38].map(x =>
      B("dark", x, 1.02, -2.78, 0.10, 0.15, 0.02, -0.5, 0, 0, 0x22201e)),
    C("dark", -0.12, 1.16, -2.30, 0.022, 0.34, 6, 0.9, 0, 0, 0x17181a),
    B("fabric", 0.62, 1.30, -1.90, 0.52, 0.14, 0.30, 0, 0.1, 0, 0xd8d2c2), // مخدة النوم
    ...seatedPerson({ x: -0.52, z: -2.30, seatY: 1.18, floorY: 0.95,
      shirt: 0x6b4a2e, skin: SKIN[1], head: "cap", headColor: 0x33526b, driver: true }),
    // bench passenger (تبّاع) with a bag — cab was driver-only
    ...seatedPerson({ x: 0.55, z: -2.30, seatY: 1.18, floorY: 0.95,
      shirt: 0x4a6741, skin: SKIN[2], head: "hair", bag: 0x22201e }),
    B("lens", 0.10, 1.72, -3.02, 0.24, 0.09, 0.12, 0, 0.12, 0, 0xe8e2d2), // tissue box on dash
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
// r217 prism geometry for shape 2 (arch arc) and shape 3 (profile):
// polygon in the z-y plane extruded across x, smooth wall normals.
// Ear-clipping triangulation for a simple CCW polygon (caps of the
// panel/prism extrusions). Returns index triples, n-2 of them.
function earClip(poly) {
  const idx = poly.map((_, i) => i), out = [];
  const cross = (a, b, c) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (p, a, b, c) =>
    cross(a, b, p) > 1e-12 && cross(b, c, p) > 1e-12 && cross(c, a, p) > 1e-12;
  let guard = 0;
  while (idx.length > 3 && guard++ < 4096) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i],
        c = idx[(i + 1) % idx.length];
      if (cross(poly[a], poly[b], poly[c]) <= 1e-12) continue;
      if (idx.some(j => j !== a && j !== b && j !== c &&
          inTri(poly[j], poly[a], poly[b], poly[c]))) continue;
      out.push([a, b, c]); idx.splice(i, 1); clipped = true; break;
    }
    if (!clipped) break;
  }
  if (idx.length === 3) out.push([...idx]);
  else for (let i = 1; i + 1 < poly.length; i++) out.push([0, i, i + 1]);
  return out;
}
function prismGeometry(THREE, poly, width) {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    area += x1 * y2 - x2 * y1;
  }
  const pts = area < 0 ? [...poly].reverse() : poly;
  const n = pts.length, pos = [], uv = [], idx = [];
  for (const w of [-width / 2, width / 2])
    for (const [z, y] of pts) { pos.push(w, y, z); uv.push((z + 0.5) % 1, (y + 0.5) % 1); }
  const capBase = [pos.length / 3, 0];
  for (const [z, y] of pts) { pos.push(width / 2, y, z); uv.push(0, 0); }
  capBase[1] = pos.length / 3;
  for (const [z, y] of pts) { pos.push(-width / 2, y, z); uv.push(0, 0); }
  const tri = (a, b, c) => idx.push(a, c, b); // z-y-x mapping flips winding
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tri(i, j, n + j); tri(i, n + j, n + i);
  }
  // r222: ear-clip, never fan — the arch/mudguard outline is a
  // concave annulus and the fan filled it into a solid disc over
  // the wheel (microbus black half-disc, moto red disc). Same
  // n-2 cap triangles, ring left open.
  for (const [a, b, c] of earClip(pts)) {
    tri(capBase[0] + a, capBase[0] + b, capBase[0] + c);
    tri(capBase[1] + a, capBase[1] + c, capBase[1] + b);
  }
  const nor = new Array(pos.length).fill(0);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
    const p = pos.slice(a * 3, a * 3 + 3), q = pos.slice(b * 3, b * 3 + 3),
      t = pos.slice(c * 3, c * 3 + 3);
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const v = [t[0] - p[0], t[1] - p[1], t[2] - p[2]];
    const fn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0]];
    for (const vtx of [a, b, c]) for (let k = 0; k < 3; k++) nor[vtx * 3 + k] += fn[k];
  }
  for (let i = 0; i < nor.length; i += 3) {
    const len = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1;
    nor[i] /= len; nor[i + 1] /= len; nor[i + 2] /= len;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}
function mergeRows(THREE, rows, colorFor) {
  const pos = [], nor = [], col = [], uv = [], idx = [];
  let offset = 0;
  const color = new THREE.Color();
  for (const row of rows) {
    const [group, shape, x, y, z, a, b, c, d, e, f, g] = row;
    let geo, rx, ry, rz;
    if (shape === 2 || shape === 3) {
      let poly;
      if (shape === 2) {
        poly = [];
        const seg = Math.max(3, Math.round(d));
        const a0 = row[13] ?? 0, a1 = row[14] ?? Math.PI;
        for (let i = 0; i <= seg; i++) {
          const ang = a0 + (a1 - a0) * i / seg;
          poly.push([Math.cos(ang) * b, Math.sin(ang) * b]);
        }
        for (let i = seg; i >= 0; i--) {
          const ang = a0 + (a1 - a0) * i / seg;
          poly.push([Math.cos(ang) * a, Math.sin(ang) * a]);
        }
        geo = prismGeometry(THREE, poly, c);
      } else {
        geo = prismGeometry(THREE, PROFILES[b] || PROFILES.motoTank, a);
      }
      rx = ry = rz = 0;
    } else if (shape === 0) { geo = new THREE.BoxGeometry(a, b, c); rx = d; ry = e; rz = f; }
    else {
      // Segment cap by radius (perf slice): C() defaults to 14 seg
      // even for 2cm knobs; same rule as car_model Low. Silhouette
      // parts (tyres r>=.33) cap at 16, small trim at 8-12.
      const rad = Math.max(a, b);
      const cap = rad < 0.035 ? 8 : rad < 0.08 ? 10 : rad < 0.16 ? 12 : 16;
      geo = new THREE.CylinderGeometry(a, b, c,
        Math.max(5, Math.min(cap, Math.round(d))));
      rx = e; ry = f; rz = g;
    }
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
  if (group === "ind") { // خامة غماز لكل عربية: وميضها مستقل
    const mat = makeIndicatorMaterial(THREE);
    registry.indMat = mat;
    return mat;
  }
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
    car.userData.type = type;
    car.userData.spec = TRAFFIC_BODY_SPECS[type];
    if (opts.detail !== "low") { // player/high: full interior already
      car.userData.nearDetail = null;
      car.userData.setNearDetail = () => false;
      car.userData.farMesh = null;
      car.userData.setFarDetail = () => false;
      return car;
    }
    // Traffic sedan/taxi: simplified cabin + people in ONE merged
    // mesh, hidden past ~16 m (zero draws far). Glass material is
    // cloned per car so only THIS car's glass opens near; the
    // shared cached glass stays opaque for the rest of the fleet.
    // Seed from colour so the fleet is not clones of one driver.
    const seed = (opts.color ?? 0) ^ ((opts.color ?? 0) >> 8);
    const nearRows = sedanNearParts(type === "taxi", seed);
    const nearMesh = new THREE.Mesh(
      mergeRows(THREE, nearRows, row => (row[1] === 0 ? row[11] : row[12]) ?? 0xffffff),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
    nearMesh.name = type === "taxi" ? "taxiCabin" : "sedanCabin";
    nearMesh.visible = false;
    nearMesh.castShadow = false;
    nearMesh.receiveShadow = true;
    car.add(nearMesh);
    let glassMat = null;
    const findGlass = node => {
      for (const child of node.children || []) {
        if (child.name === "glass" && child.material && !glassMat) {
          glassMat = child.material.clone ? child.material.clone()
            : new THREE.MeshStandardMaterial({ ...child.material });
          child.material = glassMat;
        }
        findGlass(child);
      }
    };
    findGlass(car); // glass bucket nests in the static group (perf slice)
    let nearOn = false;
    car.userData.nearDetail = nearMesh;
    car.userData.glassMat = glassMat;
    Object.defineProperty(car.userData, "nearDetailOn", { get: () => nearOn });
    car.userData.setNearDetail = distOrBool => {
      // r131 far tier rides the same distance call (no host change)
      car.userData.setDetailDistance?.(
        typeof distOrBool === "boolean" ? (distOrBool ? 0 : NaN) : distOrBool);
      const want = typeof distOrBool === "boolean" ? distOrBool
        : Number.isFinite(distOrBool)
          ? (nearOn ? distOrBool < 20 : distOrBool <= 16)
          : nearOn;
      if (want !== nearOn) {
        nearOn = want;
        nearMesh.visible = want;
        if (glassMat) {
          glassMat.transparent = want;
          glassMat.opacity = want ? 0.34 : 1; // r217 cabin/people read through
          glassMat.needsUpdate = true;
        }
      }
      return nearOn;
    };
    // Far LOD (r205): one merged mesh past 30 m, detailed
    // buckets hidden. Near cabin and far proxy are exclusive.
    const farMesh = buildFarCarMesh(THREE,
      { color: opts.color, taxi: type === "taxi" });
    farMesh.visible = false;
    car.add(farMesh);
    let farOn = false, farSnapshot = null;
    car.userData.farMesh = farMesh;
    const trimFarGet = Object.getOwnPropertyDescriptor(car.userData, "farDetailOn")?.get;
    const trimFarOn = () => trimFarGet ? trimFarGet.call(car.userData) : false;
    Object.defineProperty(car.userData, "farDetailOn", { get: () => farOn || trimFarOn() });
    car.userData.setFarDetail = distOrBool => {
      const want = typeof distOrBool === "boolean" ? distOrBool
        : Number.isFinite(distOrBool)
          ? (farOn ? distOrBool > 24 : distOrBool >= 30)
          : farOn;
      if (want !== farOn) {
        farOn = want;
        if (want) {
          car.userData.setNearDetail(false);
          farSnapshot = car.children.map(c => c.visible !== false);
          for (const child of car.children)
            if (child !== farMesh) child.visible = false;
        } else if (farSnapshot) {
          car.children.forEach((child, i) => {
            if (child !== farMesh) child.visible = farSnapshot[i];
          });
          farSnapshot = null;
        }
        farMesh.visible = want;
      }
      return farOn;
    };
    // buildCar's dispose frees non-preserved resources: near mesh
    // geometry/material and the cloned glass are per-car, so they
    // free with it; cached body geometry/materials survive.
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
  const bodyMeshes = [];
  const rows = PART_BUILDERS[type]();
  if (type === "motorcycle") {
    // r131 defect fix: the rider used to live in the near mesh and
    // vanished past 38 m, leaving an empty bike. Rider rows now
    // merge into the body groups (fabric->dark, explicit colours
    // kept; helmet stays accent, whose cache key carries accent),
    // so the rider is always visible at +0 draw calls and casts
    // with the dark silhouette. Near mesh keeps bike detail only.
    for (const row of riderParts(accent))
      rows.push(row[0] === "fabric" ? ["dark", ...row.slice(1)] : row);
  }
  const byGroup = new Map();
  for (const row of rows) {
    const bucket = BODY_GROUPS.has(row[0]) ? "body" : row[0];
    if (!byGroup.has(bucket)) byGroup.set(bucket, []);
    byGroup.get(bucket).push(row);
  }
  const rowColor = row => row[0] === "ind" ? indicatorColorForX(row[2])
    : (row[1] === 0 ? row[11] : row[12]) ?? (row[0] === "paint" ? paint
      : row[0] === "accent" ? accent : GROUPS[row[0]].color ?? 0xffffff);
  for (const [group, groupRows] of byGroup) {
    const geo = cachedGeo(THREE,
      `${type}|${group}|${group === "body" ? `${paint}|${accent}` : ""}`,
      () => mergeRows(THREE, groupRows, rowColor));
    // Microbus glass is per-vehicle: near detail makes THIS bus's
    // glass transparent to show the interior, neighbours stay opaque.
    const mesh = new THREE.Mesh(geo,
      groupMaterial(THREE, group, registry,
        (type === "microbus" || type === "truck") && group === "glass"));
    // Only silhouette groups cast shadows (second draw per caster);
    // glass/lights/lens/metal trim sit inside it. The motorcycle
    // rider (fabric/leather) is silhouette, so those cast too.
    mesh.castShadow = ["body", "dark", "fabric", "leather"].includes(group);
    mesh.receiveShadow = true;
    mesh.name = group;
    bodyMeshes.push(mesh);
    vehicle.add(mesh);
  }
  // Wheels: steer pivot (front) wraps a spin group, like the sedan.
  // Tyre+hub merge into ONE mesh (vertex colours, atlas tread/chrome
  // tiles kept by mergeRows' UV remap): 4 wheel draws per vehicle,
  // not 8. Wheels do not cast shadows — the body silhouette covers
  // them and the shadow pass doubles every caster's draw.
  const wheels = [], frontPivots = [], wheelMeshes = [], wheelPivots = [];
  const wheelWidth = type === "motorcycle" ? 0.09 : type === "truck" ? 0.30 : 0.22;
  const wheelGeo = cachedGeo(THREE, `${type}|wheel`, () => mergeRows(THREE, [
    C("tyre", 0, 0, 0, spec.wheelRadius, wheelWidth, 16, 0, 0, 0, 0x3a3d40),
    C("dark", 0, 0, 0, spec.wheelRadius * 0.58, wheelWidth + 0.005, 10, 0, 0, 0, 0x222528),
    // r217 six-spoke bars over the dark rim well (+12 tris/wheel net
    // after the tyre/hub segment trim), same merged wheel mesh.
    ...[0, 1, 2].map(i => B("metal", 0, 0, 0,
      spec.wheelRadius * 1.08, wheelWidth + 0.015, spec.wheelRadius * 0.17,
      0, i * Math.PI / 3, 0, 0xd7dde2)),
    C("metal", 0, 0, 0, spec.wheelRadius * 0.19, wheelWidth + 0.02, 8, 0, 0, 0, 0xffffff),
  ], row => (row[1] === 0 ? row[11] : row[12])));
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
    wheelMeshes.push(wheel);
    wheel.rotation.z = Math.PI / 2;
    spin.add(wheel);
    pivot.add(spin);
    vehicle.add(pivot);
    wheels.push(spin);
    wheelPivots.push(pivot);
    if (front) frontPivots.push(pivot);
  }
  // Near detail: microbus interior / motorcycle rider, ONE merged
  // mesh, hidden (zero draws) until close. Hysteresis stops flicker
  // at the boundary; a boolean forces the state (close camera).
  let nearMesh = null, nearOn = false;
  const nearRows = type === "microbus" ? microbusInteriorParts()
    : type === "motorcycle" ? motorcycleDetailParts()
    : type === "truck" ? truckNearParts() : null;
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
    nearMesh.name = type === "microbus" ? "microbusInterior"
      : type === "truck" ? "truckCab" : "motorcycleRider";
    nearMesh.visible = false;
    nearMesh.castShadow = false;
    nearMesh.receiveShadow = true;
    vehicle.add(nearMesh);
  }
  const NEAR = type === "motorcycle" ? [32, 38]
    : type === "truck" ? [20, 24]
    : type === "microbus" ? [26, 30] // داخلية الميكروباص تبان من مسافة متابعة عادية لا 18م بس
    : [18, 22]; // [show<=, hide>=]
  // r131 far tier: past ~52 m trim groups hide (lens/metal/fabric
  // curtains/leather seat are sub-pixel; head/tail/paint/glass/
  // accent/dark silhouette stay) and wheels swap 20/12 -> 12/8 seg
  // (128 -> 80 tris/wheel). Microbus draws 13 -> 10, truck 12 -> 10,
  // motorcycle 10 -> 8. Hysteresis 52/44. Same distance call the
  // host already makes; boolean true (close camera) clears far.
  const FAR_TRIM = type === "microbus" ? ["lens", "metal", "fabric", "ind"]
    : type === "truck" ? ["lens", "metal", "ind"] : ["metal", "leather", "ind"];
  let trimFarOn = false;
  const setTrimFar = dist => {
    if (!Number.isFinite(dist)) return trimFarOn;
    const want = trimFarOn ? dist > 35 : dist > 38; // r205 trim tier closes in (proxy at 30m leads in host)
    if (want !== trimFarOn) {
      trimFarOn = want;
      for (const m of bodyMeshes)
        if (FAR_TRIM.includes(m.name)) m.visible = !want;
      const geo = cachedGeo(THREE, `${type}|wheel${want ? "Far" : ""}`, () =>
        mergeRows(THREE, [
          C("tyre", 0, 0, 0, spec.wheelRadius, wheelWidth, want ? 12 : 20, 0, 0, 0, 0x3a3d40),
          C("metal", 0, 0, 0, spec.wheelRadius * 0.55, wheelWidth + 0.01, want ? 8 : 12, 0, 0, 0, 0xffffff),
        ], row => row[12]));
      for (const m of wheelMeshes) m.geometry = geo;
    }
    return trimFarOn;
  };
  const setNearDetail = distOrBool => {
    setTrimFar(typeof distOrBool === "boolean" ? (distOrBool ? 0 : NaN) : distOrBool);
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
  // Sliding door (microbus only): ONE extra draw, cached geometry
  // per accent colour, shared near-detail material. Closed pose is
  // baked into the geometry; setSlidingDoor(0..1) slides it +Z
  // along the rail with a slight outward bow mid-travel.
  let doorMesh = null, doorOpen = 0;
  if (type === "microbus") {
    let doorMat = matCache.get("nearDetail");
    if (!doorMat) {
      doorMat = new THREE.MeshStandardMaterial(
        { vertexColors: true, roughness: 0.55, metalness: 0.05 });
      matCache.set("nearDetail", doorMat);
    }
    doorMesh = new THREE.Mesh(
      cachedGeo(THREE, `microbus|door|${accent}`, () =>
        mergeRows(THREE, microbusDoorParts(accent),
          row => (row[1] === 0 ? row[11] : row[12]) ?? 0xffffff)),
      doorMat);
    doorMesh.name = "microbusSlidingDoor";
    doorMesh.castShadow = false; doorMesh.receiveShadow = true; // ظل الجسم يغطيه
    vehicle.add(doorMesh);
  }
  const setSlidingDoor = open01 => {
    if (!doorMesh) return 0;
    doorOpen = Math.min(1, Math.max(0, Number(open01) || 0));
    doorMesh.position.z = doorOpen * 1.18;
    doorMesh.position.x = Math.sin(doorOpen * Math.PI) * 0.045;
    return doorOpen;
  };
  // Far LOD (perf slice): body + static wheels (+ motorcycle rider,
  // whose silhouette must not vanish) merged into ONE mesh shown
  // past ~52 m; detailed buckets, near detail and damage hide.
  const farRows = [...rows,
    ...(type === "microbus" ? microbusDoorParts(accent) : []),
    // motorcycle rider is already merged into `rows` above; adding
    // riderParts again duplicated the exact geometry (z-fighting).
    ...WHEELS[type].flatMap(([wx, wz]) => [
      C("tyre", wx, spec.wheelRadius, wz, spec.wheelRadius, wheelWidth, 12, 0, 0, Math.PI / 2, 0x3a3d40),
      C("metal", wx, spec.wheelRadius, wz, spec.wheelRadius * 0.55, wheelWidth + 0.01, 8, 0, 0, Math.PI / 2, 0xffffff),
    ])];
  const farMesh = new THREE.Mesh(
    cachedGeo(THREE, `${type}|far|${paint}|${accent}`,
      () => mergeRows(THREE, farRows, row => row[0] === "ind" ? 0xe08a00
        : (row[1] === 0 ? row[11] : row[12]) ?? (row[0] === "paint" ? paint
          : row[0] === "accent" ? accent
          : GROUPS[row[0]].flat ?? GROUPS[row[0]].color ?? 0xffffff))),
    groupMaterial(THREE, "body", {}));
  farMesh.name = `${type}Far`;
  farMesh.visible = false;
  farMesh.castShadow = true; farMesh.receiveShadow = true;
  vehicle.add(farMesh);
  let farOn = false, farSnapshot = null;
  const setFarDetail = distOrBool => {
    const want = typeof distOrBool === "boolean" ? distOrBool
      : Number.isFinite(distOrBool)
        ? (farOn ? distOrBool > 24 : distOrBool >= 30)
        : farOn;
    if (want !== farOn) {
      farOn = want;
      if (want) {
        setNearDetail(false);
        farSnapshot = vehicle.children.map(c => c.visible !== false);
        for (const child of vehicle.children)
          if (child !== farMesh) child.visible = false;
      } else if (farSnapshot) {
        vehicle.children.forEach((child, i) => {
          if (child !== farMesh) child.visible = farSnapshot[i];
        });
        farSnapshot = null;
      }
      farMesh.visible = want;
    }
    return farOn;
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
    // Suspension travel per wheel (speed bumps), same contract as
    // buildCar; motorcycle has 2 wheels: [front, rear] from the host.
    setWheelTravel: (travel) => {
      for (let i = 0; i < wheelPivots.length; i++)
        wheelPivots[i].position.y = spec.wheelRadius + (travel?.[i] ?? 0);
    },
    headMat: registry.headMat ?? null, tailMat: registry.tailMat ?? null,
    indMat: registry.indMat ?? null,
    setIndicator: (side, on) => setIndicator(registry.indMat, side, on),
    glassMat: registry.glassMat ?? null,
    nearDetail: nearMesh, setNearDetail,
    get nearDetailOn() { return nearOn; },
    slidingDoor: doorMesh, setSlidingDoor,
    get slidingDoorOpen() { return doorOpen; },
    farMesh, setFarDetail,
    get farDetailOn() { return farOn || trimFarOn; },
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
  microbusInteriorParts, microbusPeopleParts, microbusDoorParts, riderParts,
  motorcycleDetailParts, sedanNearParts, truckNearParts, seatedPerson,
  atlasRegistrySize: () => atlasMats.size + atlasWaiters.length };
