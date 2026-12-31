// Regression: Seif phone r184 stopped loading at 28% with
// ReferenceError: stopLines is not defined. Tamara's markings rewrite
// removed the old crosswalk loop that declared/counted stopLines, but
// the road-stats object still read the bare name. Counts now come from
// planMainStreetMarkings paint kinds and live outside the draw block.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planMainStreetMarkings } from '../src/roads/markings.mjs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(!/(?<![\w$.])stopLines(?![\w$])/.test(html.replace(/stopLines\s*:/g, '')), 'bare stopLines read returned');
const decl = html.indexOf('let markingCounts185');
const assign = html.indexOf('markingCounts185 = { zebra:');
const stats = html.indexOf('crosswalkStripes: markingCounts185.zebra');
assert.ok(decl >= 0 && assign > decl && stats > assign, 'marking counts declared, assigned, then read in stats');
const centers = [-180,-120,-60,0,60,120,180];
const plan = planMainStreetMarkings(centers, 14, 60, []);
const zebra = plan.paint.filter(m => m.kind === 'zebra').length;
const stop = plan.paint.filter(m => m.kind === 'stop').length;
assert.ok(zebra > 0 && stop > 0 && zebra > stop, `zebra/stop counts ${zebra}/${stop}`);
console.log(`live-r186-stop-lines: OK zebra=${zebra} stop=${stop}`);
