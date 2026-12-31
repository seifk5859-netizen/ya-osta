// r197 live r193/r194: load stuck 94-95% ~2min with warning at 66s,
// tab transfer reload loop + stale overlay covering touch while keys
// drove, clock day2 02:xx with daytime scene, passenger goal vanished,
// medium FPS1 worst4819ms draws115 tris104k.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooseGoal } from '../src/modes/modes-story.mjs';
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// Loader: stage change is a heartbeat; slow notice only when idle.
assert.match(idx, /stage !== lastStage197.. lastProgressAt/);
assert.match(idx, /totalS >= 20 && idleS >= 12/);
assert.match(idx, /warmBudget197 = coarsePointer \? 12000 : 8000/);
assert.match(idx, /compileCap170 = coarsePointer \? 7000 : 3500/);
assert.match(idx, /warm slices deferred/);
assert.match(idx, /texture warmup deferred/);
assert.match(idx, /slices188\.length < 24/);
assert.match(idx, /بنجهّز الرسوميات دفعة \$\{i \+ 1\}\/\$\{slices188\.length\}/);

// Tab: one transfer reload per 3min, owner kept across that reload,
// keyboard+touch both blocked while stale, slice frozen behind overlay.
assert.match(idx, /ya-transfer-reload197/);
assert.match(idx, /Date\.now\(\) - lastTransfer197 < 180000/);
assert.match(idx, /ya-keep-owner197/);
assert.match(idx, /if \(saveStale && game\.started && !e\.target\?\.closest\?\.\('#yaStaleTab button/);
assert.match(idx, /const gas = !foot && !saveStale &&/);
assert.match(idx, /sliceFrame\.dt = gamePaused \|\| saveStale \? 0 : dt/);
assert.doesNotMatch(idx, /sliceFrame\.dt = gamePaused \? 0 : rawDt/);
assert.match(idx, /sliceFrame\.paused = !game\.started \|\| gamePaused \|\| saveStale/);

// Time/daylight: one clock source, sky from game hour everywhere.
assert.equal((idx.match(/game\.totalHours \+= dt \/ 450/g) || []).length, 1);
assert.match(idx, /game\.hour = game\.totalHours % 24;\n    if \(Math\.floor\(game\.totalHours \/ 24\) > prevDay197\)/);
assert.match(idx, /function applyDaylight197\(hour, actorX, actorZ\)/);
assert.match(idx, /applyDaylight197\(game\.hour, player\.pos\.x, player\.pos\.z\); \/\/ r197 مشهد قبل البدء/);
assert.doesNotMatch(idx, /scene\.background = DAY_SKY;/);
assert.match(idx, /applyDaylight197\(game\.hour, player\.pos\.x, player\.pos\.z\); refreshHUD\(\);/);

// Perf medium: pixelRatio 1, 512 PCF shadow, shorter fog/far/cull,
// first-frame culling, no full program recompile on quality change.
assert.match(idx, /initialQuality === 'high' \? Math\.min\(devicePixelRatio, 1\.6\) : 1/);
assert.match(idx, /else \{ renderer\.setPixelRatio\(1\); sun\.castShadow = true; city\.setQuality\('medium'\); \}/);
assert.match(idx, /q100 === 'medium' \? 135 : 190/);
assert.match(idx, /animate\.cullN = \(animate\.cullN \|\| 0\) \+ 1\) % 6 === 1/);
assert.match(idx, /if \(shadowWas197 !== renderer\.shadowMap\.enabled\)\n    scene\.traverse/);

// Passenger goal stays announced while on foot.
const footGoal = chooseGoal({
  started: true, foot: true, footGoal: null, taxiPoint: { x: 1, z: 2 },
  passenger: { name: 'حمادة', dest: 'السوق', at: { x: 3, z: 4 }, to: { x: 5, z: 6 } },
  phase: 'pickup', fuel: 80, energy: 80, damage: 0,
});
assert.match(footGoal.objective, /حمادة لسه مستنيك/);
const dropoffFoot = chooseGoal({
  started: true, foot: true, footGoal: null, taxiPoint: { x: 1, z: 2 },
  passenger: { name: 'حمادة', dest: 'السوق', at: { x: 3, z: 4 }, to: { x: 5, z: 6 } },
  phase: 'dropoff', fuel: 80, energy: 80, damage: 0,
});
assert.match(dropoffFoot.objective, /كمّل توصيل حمادة لـ السوق/);
assert.match(idx, /\['pickup','dropoff','offer'\]\.includes\(prevGoalKey197\)/);

console.log('live-r197-live-slice: OK');

// seq978: gas held 15s speed0, manual-only/no D, radio invisible,
// delivery goal swapped by passenger accept, W walk dead, huge HUD.
assert.match(idx, /pedBlocksDrive\(along162/); // r197 الفريق: الحبس للي قدام اتجاه الحركة بس، بديل صندوق 1.05
assert.match(idx, /pedAside197/);
assert.match(idx, /الماشي وسّع لك/);
assert.match(idx, /walkStuck197 > 1\.5/);
assert.match(idx, /id="pauseGearboxBtn"/);
assert.match(idx, /id="pauseRadioBtn"/);
assert.match(idx, /syncPauseDrive197\(\)/);
assert.match(idx, /offer accepted kind=/);
assert.match(idx, /قبلت طلب دليفري من/);
assert.match(idx, /قبلت راكب:/);
assert.match(idx, /min-width:168px;max-width:168px/);
assert.match(idx, /#top h1\{font-size:16px;margin:0 0 3px;white-space:normal/);
console.log('live-r197-seq978: OK');
