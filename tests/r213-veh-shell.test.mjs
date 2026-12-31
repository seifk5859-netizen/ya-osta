// Run: node tests/r213-veh-shell.test.mjs  (from repo root)
// r213 one-piece flank + fitted glasshouse (Seif seq938: overlapping
// cubes, glass wrong, seats invisible): one curved prism panel per
// flank segment instead of 3 bands over an inner slab, trapezoid
// side panes fitted to the A/B/C pillar lines, pale seats behind a
// darker glass tint. No new draw calls; Low triangles drop.
import { BODY_SHELL_R213, _PARTS_FOR_TEST, partsForDetail,
  lowQualityRows, rearDoorRows, rowTriangles } from "../src/vehicles/car_model.mjs";
const { PARTS, MATERIALS } = _PARTS_FOR_TEST;
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };
const mat = r => MATERIALS[r[0]];
const tris = rows => rows.reduce((n, r) => n + rowTriangles(r), 0);

// --- flank: 8 one-piece panels, no bands, no inner slabs ---
const flanks = PARTS.filter(r => r.panel?.kind === "flank");
check("flank panels: 8 segments (4 per side), paint, exact tris",
  flanks.length === 8 && flanks.every(r => mat(r) === "paint" && r[2] === 0
    && rowTriangles(r) === 44)
  && [-1, 1].every(s => flanks.filter(r => Math.sign(r[3]) === s).length === 4));
check("flank profile curves: bulge proud, shoulder/rocker tucked",
  Math.max(...BODY_SHELL_R213.flankProfile.map(([, x]) => x)) >= 0.905
  && BODY_SHELL_R213.flankProfile[0][1] < 0.89
  && BODY_SHELL_R213.flankProfile.at(-1)[1] < 0.87);
check("no inner flank slabs left (sz>=0.5 paint at |x|~0.86, y~0.6)",
  !PARTS.some(r => mat(r) === "paint" && r[2] === 0 && !r.sculpt && !r.panel
    && r[8] >= 0.5 && Math.abs(Math.abs(r[3]) - 0.8625) < 0.01
    && r[4] > 0.5 && r[4] < 0.7 && Math.abs(r[7] - 0.6) < 0.1));
check("rear-door flank panel rides the hinge pivot",
  [-1, 1].every(s => rearDoorRows(partsForDetail("high", true), s)
    .some(r => r.panel?.kind === "flank")));

// --- glasshouse: fitted trapezoid panes, no rectangles ---
const panes = PARTS.filter(r => r.panel?.kind === "glass");
check("glass panes: front/rear/quarter per side, exact tris",
  panes.length === 6 && panes.every(r => mat(r) === "glass"
    && rowTriangles(r) === 12)
  && ["front", "rear", "quarter"].every(o =>
    panes.filter(r => r.panel.outline === o).length === 2));
const outline = o => BODY_SHELL_R213.glassOutlines[o];
check("front pane follows A-pillar rake (top-front behind bottom-front)",
  outline("front")[3][0] > outline("front")[0][0] + 0.25);
check("B-pillar slot closed: front rear edge to rear front edge <=0.15m",
  outline("rear")[0][0] - outline("front")[1][0] <= 0.15);
check("rear pane follows C edge, quarter fills to rear glass",
  outline("rear")[2][0] < outline("rear")[1][0]
  && outline("quarter")[1][0] > 1.3);
check("rear-door glass panel rides the hinge pivot",
  [-1, 1].every(s => rearDoorRows(partsForDetail("high", true), s)
    .some(r => r.panel?.kind === "glass" && r.panel.outline === "rear")));

// --- budgets: panels kept in Low, triangles drop, draws unchanged ---
console.log("low taxi tris", tris(partsForDetail("low", true)),
  "low sedan tris", tris(partsForDetail("low", false)),
  "player low tris", tris(lowQualityRows(partsForDetail("high", true))));
check("panels kept in traffic Low and player Low",
  partsForDetail("low", true).filter(r => r.panel).length === 14
  && lowQualityRows(partsForDetail("high", true))
    .filter(r => r.panel).length === 14);
check("Low tris within caps and below pre-r213 (7860/7184/17488)",
  tris(partsForDetail("low", true)) < 7860
  && tris(partsForDetail("low", false)) < 7184
  && tris(lowQualityRows(partsForDetail("high", true))) < 17488);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
