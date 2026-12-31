// seq874: واجهة رئيسية حقيقية بعد التحميل + أزرار إبهام + أصوات محرك/كلاكس/إشارة
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { TOUCH_CONTROLS_CSS } from '../src/ui/touha/touch-controls.mjs';
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const aud = readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// قائمة: لودر ينسحب عند الجاهزية والقائمة تظهر بزرها الأصلي
ok(idx.includes("loader.classList.add('ya-ready')") && idx.includes('menu874.inert = false'), 'menu revealed on ready');
ok(idx.includes("loader.classList.remove('ya-ready')"), 'fail after ready restores loader');
ok(idx.includes('#yaLoader.ya-ready{opacity:0;pointer-events:none;visibility:hidden}'), 'loader hidden css');
ok(idx.includes('id="yaStoryDetails"') && idx.includes('id="yaControlsDetails"'), 'story/controls folded');
ok(idx.includes('@media (max-width:640px)') && idx.includes('@media (min-width:900px)'), 'mobile/desktop menu separate');
ok(idx.includes('#startBtn{order:5') && idx.includes('min-height:68px'), 'big play button mobile');
// أزرار: أساسية 68 ثانوية 56 شفافة ملونة كابشن مقروء
ok(TOUCH_CONTROLS_CSS.includes('width:calc(68px*var(--td-scale,1))'), 'primary 68px');
ok(TOUCH_CONTROLS_CSS.includes('button.td-small{width:calc(56px*var(--td-scale,1))'), 'secondary 56px');
ok(TOUCH_CONTROLS_CSS.includes('rgba(27,94,32,.55)') && TOUCH_CONTROLS_CSS.includes('rgba(127,29,29,.55)'), 'gas/brake translucent colors');
ok(TOUCH_CONTROLS_CSS.includes('font-size:calc(11.5px*var(--tp-text,1))'), 'caption 11.5px');
ok(TOUCH_CONTROLS_CSS.includes('transform:scale(.94)'), 'pressed shrink');
// أصوات: إشعال حقيقي، موجة دورية، كلاكس 400/500، تيك-تاك
ok(aud.includes('27 + rpm * 173'), 'firing freq idle 27Hz');
ok(aud.includes('createPeriodicWave'), 'engine periodic wave');
ok(aud.includes('freq: 400') && aud.includes('freq: 500'), 'dual horn 400/500');
ok(aud.includes('indicatorOn') && aud.includes('indicatorOff') && idx.includes("blink ? 'indicatorOn' : 'indicatorOff'"), 'r181 indicator tick on rise tack on fall');
ok(idx.includes('#speed #gearGate b{font-size:9px}'), 'r181 gear gate numbers 9px');
const hud184 = readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
const mov184 = readFileSync(new URL('../src/ui/touha/movement.mjs', import.meta.url), 'utf8');
ok(!hud184.includes('button[aria-pressed="true"]{background:inherit'), 'r184 open app keeps its color');
ok(TOUCH_CONTROLS_CSS.includes('overflow:visible; /* r184'), 'r184 touch hit area not clipped');
ok(aud.includes('subGain.gain.value = 0.5'), 'r184 sub gain half, no clipping into saturator');
ok(mov184.includes('Math.max(dispPhase184, turnPhase184)'), 'r184 turning steps at low speed');
ok(idx.includes('#speed{top:calc(186px') && idx.includes('build r184'), 'r184 speedometer above touch cluster');
console.log(`seq874 tests: ${n}/${n} passed`);
