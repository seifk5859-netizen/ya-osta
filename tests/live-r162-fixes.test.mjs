// Regression: live browser play r160/r161 (parent report).
// Car did not move with gas/W/arrow and driving buttons were covered;
// loader regressed 22->15%; clutch surfaces disagreed; cancel jumped to
// a bus-station prep goal; cabin white board/dark mirror; raw float
// distance; F found no exit spot; save energy/gear contradicted HUD.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { chooseGoal, busRouteMeters, truckRouteMeters, BUS_LINES, TRUCK_LOADS } from '../src/modes/modes-story.mjs';
import { cabinBlockerRows, _PARTS_FOR_TEST } from '../src/vehicles/car_model.mjs';

const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const touch = readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
const hud = readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');

// Driving buttons themselves receive the first mouse press on desktop.
assert.ok(touch.includes('#touha-drive .td-cluster{pointer-events:none}#touha-drive button{pointer-events:auto}'),
  'gas button is hit-testable before hover, cluster/look layer does not cover it');
assert.ok(touch.includes('#touha-drive.td-disabled button{pointer-events:none}'),
  'disabled cluster still does not swallow look drags');
// A pedestrian behind the taxi cannot trap it forever; ahead still blocks.
assert.ok(idx.includes('along162 * intended162 > -0.4'), 'pedestrian block is direction-aware with an escape side');

// r163 supersedes r162 peak: live r162 proved a restored 99% peak
// masquerades as a hang for the whole reload. Monotonic in-load only.
assert.ok(idx.includes("sessionStorage.removeItem('ya-load-peak162')"));
assert.ok(!idx.includes("sessionStorage.setItem('ya-load-peak162'"));
assert.ok(idx.includes('var pct = 2,'), 'reload starts from actual progress, not a fake peak');

// Clutch: held and pulse are separate, named fields everywhere.
assert.ok(idx.includes('clutchHeld: gearboxMode'));
assert.ok(idx.includes('clutchPulse: gearboxMode'));
assert.ok(idx.includes('gas: !!(keys.ArrowUp || keys.KeyW || touch.gas)'),
  'copied log proves whether gas input reached the host');

// Cancel waits for the next offer before any prep objective returns.
const prep = { label: 'محطة أتوبيس', objective: 'روح المحطة', x: 10, z: 20, kind: 'bus' };
const waiting = chooseGoal({ started: true, fuel: 80, energy: 80, damage: 0, prepTarget: prep, suppressPrep: true });
assert.equal(waiting.key, 'waiting', 'cancel does not jump straight to bus prep');
const resumed = chooseGoal({ started: true, fuel: 80, energy: 80, damage: 0, prepTarget: prep, suppressPrep: false }, 'waiting');
assert.equal(resumed.key, 'prep', 'prep objective returns after the hold');
assert.ok(idx.includes('prepGoalHoldUntil162 = Date.now() + 20000'));

// Cabin: visor underside + blank meter assembly hidden only in cabin view.
const rows = _PARTS_FOR_TEST.PARTS;
const hidden = new Set(cabinBlockerRows(rows));
assert.ok(rows.some((r, i) => hidden.has(r) && r[4] === 1.346 && r[5] === -0.7),
  'white visor underside hidden in cabin');
assert.ok(rows.some((r, i) => hidden.has(r) && r[2] === 2 && r[3] === 0.18 && r[4] === 1.18),
  'blank taxi-meter board hidden in cabin');
assert.ok(idx.includes("phoneMount.visible = heroMode === 'drive' && camMode !== 3"),
  'phone mount does not block the driver eye');

// Distances are whole metres, shown once in the nav pill.
for (const line of BUS_LINES) assert.ok(Number.isInteger(busRouteMeters(line)), 'bus metres integer');
for (const load of TRUCK_LOADS) assert.ok(Number.isInteger(truckRouteMeters(load)), 'truck metres integer');
assert.ok(hud.includes("navLabelCapped.replace"), 'nav label distance stripped, pill distance kept once');

// Exit search tries fore/aft doorstep candidates, same safety checks.
assert.ok(idx.includes('for (const fore of [.25, 1.15, -.85, 1.95, -1.65])'));
assert.ok(idx.includes('d: d + Math.abs(fore) * .35'), 'nearest doorstep still preferred');

// Save: gearbox + manual gear in main payload, restored before mount,
// explicit choice persisted; HUD energy mirrors the save summary.
assert.ok(idx.includes("gearbox: gearboxMode === 'manual' ? 'manual' : 'auto', manualGear:"));
assert.ok(idx.includes("let gearboxMode = save.gearbox === 'manual' ? 'manual' : 'auto'"));
assert.ok(idx.includes("...(save.gearbox === 'manual' || save.gearbox === 'auto' ? { gearbox: save.gearbox } : {})"));
assert.ok(idx.includes('refreshHUD(); persist(); // العداد يبقى'));
assert.ok(idx.includes('energyMatch162'), 'loading HUD energy mirrors saved energy, not default 100');

console.log('live-r163-fixes: OK');
