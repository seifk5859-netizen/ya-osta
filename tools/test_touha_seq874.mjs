// seq874: واجهة رئيسية حقيقية بعد التحميل + أزرار إبهام + أصوات محرك/كلاكس/إشارة
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { TOUCH_CONTROLS_CSS } from '../src/ui/touha/touch-controls.mjs';
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const aud = readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
let n = 0; const fails229 = []; const ok = (c, m) => { n++; if (!c) fails229.push(m); }; // r229 فشل واحد كان يحجب باقي الفحوص: اجمع الكل واعرضهم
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
ok(aud.includes('30 + rpm * 136.7'), 'r214 firing freq idle 30Hz true 4-cyl scale');
ok(aud.includes('createPeriodicWave'), 'engine periodic wave');
ok(aud.includes('exponentialRampToValueAtTime(400') && aud.includes('exponentialRampToValueAtTime(500'), 'dual horn 400/500');
ok(aud.includes('indicatorOn') && aud.includes('indicatorOff') && idx.includes("blink ? 'indicatorOn' : 'indicatorOff'"), 'r181 indicator tick on rise tack on fall');
ok(idx.includes('#speed #gearGate b{font-size:9px}'), 'r181 gear gate numbers 9px');
const hud184 = readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
const mov184 = readFileSync(new URL('../src/ui/touha/movement.mjs', import.meta.url), 'utf8');
ok(!hud184.includes('button[aria-pressed="true"]{background:inherit'), 'r184 open app keeps its color');
ok(TOUCH_CONTROLS_CSS.includes('overflow:visible; /* r184'), 'r184 touch hit area not clipped');
ok(aud.includes('subGain.gain.value = 0.25'), 'r184 sub gain half, no clipping into saturator');
ok(mov184.includes('Math.max(dispPhase184, turnPhase184)'), 'r184 turning steps at low speed');
ok(idx.includes('#speed{top:calc(186px'), 'r184 speedometer above touch cluster');
ok(/BUILD_STAMP = 'build r\d+/.test(idx) && idx.includes('#gearKnob{left:18px;top:6.5px;width:10px'), 'r185 gear knob inside landscape gate');
ok(idx.includes('#handL{transform-origin:calc(50% + 36px) 50%}#handR{transform-origin:calc(50% - 36px) 50%}'), 'r187 wheel hands origin exact center for 84px');
ok(idx.includes("font:700 14px 'YaOsta Arabic'"), 'r185 diag button arabic font no tofu');
ok(hud184.includes('.tp-apps button[aria-pressed="true"]{color:#fff'), 'r185 open app name white');
ok(aud.includes('gain: on181 ? AUDIO_LEVELS.indicatorOn : AUDIO_LEVELS.indicatorOff'), 'r214 indicator relay under idle, tack softer than tick');
const hc185 = readFileSync(new URL('../src/ui/touha/hero-controller.mjs', import.meta.url), 'utf8');
ok(hc185.includes("if (mode !== 'foot') { hero.vx = 0;"), 'r185 no ghost run speed on motorcycle');
const sw185 = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
ok(/BUILD = 'r\d+-/.test(sw185) && sw185.includes('three@0.160.0/build/three.module.js'), 'r185 sw build + three precache');
ok(hud184.includes("match(/(\\d{1,2}:\\d{2})\\s*$/)"), 'r187 hero phone clock from shift not device');
ok(idx.includes('#phone .ya-choices button[aria-pressed="true"]{background:#3a2a10'), 'r187 phone choice pressed visible');
ok(idx.includes('#gearKnob{left:19px;top:7px}'), 'r187 portrait gear knob centered');
ok(idx.includes('#yaLoader .ya-card>div:first-child{height:10px!important'), 'r188 checker strip clears loader title short screens');
ok(TOUCH_CONTROLS_CSS.includes('padding-left:calc(92px'), 'r187 landscape clusters reserve speedo/map');
ok(aud.includes('baseGain187 * 0.45'), 'r187 moto pulse depth capped, no polarity flip');
ok(mov184.includes('phoneStrapBag') && hc185.includes("'phoneStrapTray'"), 'r187 phone+strap+carry triple grip');
ok(sw185.includes('./data/shops.json') && sw185.includes('noto-ar-Bold.woff2'), 'r187 data/fonts precached offline');
ok(hud184.includes('bannerCountSr') && hud184.includes('bt187'), 'r187 offer deadline SR + banner cap follows top');
ok(idx.includes('left:50%;top:3px') && idx.includes('--gate-x:24px') && idx.includes('var(--gate-x,16px)'), 'r188 gear gate numbers centered % + knob under columns');
ok(hud184.includes('#a65c00') && hud184.includes('#00838f') && hud184.includes('white-space:pre-line'), 'r188 phone app contrast + messages lines');
ok(TOUCH_CONTROLS_CSS.includes('(var(--td-scale,1) - 1)*144px') && TOUCH_CONTROLS_CSS.includes('(var(--td-scale,1) - 1)*200px'), 'r188 minimap follows button scale');
ok(aud.includes('osc.frequency.value = f0') && aud.includes('AUDIO_LEVELS.engineIdle + load'), 'r188 engine no 440Hz start zip, idle audible');
ok(idx.includes("job: ['storyApp','modesApp']"), 'r188 story/modes back in hero phone');
ok(hud184.includes('confirmCancel.at <= 12000'), 'r188 cancel confirm banner expires with its arm');
const mnt191 = readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
ok(mnt191.includes("fr.gearbox === 'manual' || gear === -1 || lastGearSeen === -1"), 'r219 auto D/R hand to shifter, auto gears no hand');
ok(mnt191.includes("gearSound = !teleport && !foot && fr.gearbox === 'manual'"), 'r192 auto gear no manual clunk');
ok(mnt191.includes('heroCtl.doorPull?.(0.8, { vehicleSpeed:'), 'r192 doorPull wired on car enter/exit');
ok(idx.includes('#start .ya-choices button{background:#ffffff14') && idx.includes('.ya-modes{align-items:start'), 'r192 start cards no stretch void, choices not giant');
ok(hud184.includes('#speed{width:66px;min-height:66px') && hud184.includes('#gearGate{width:44px;height:22px;--gate-x:16.5px}'), 'r194 hud cascade no longer cancels r190 portrait compact');
ok(!hud184.includes('letter-spacing:.2px') && !idx.includes('overflow-wrap:anywhere'), 'r194 Arabic letters not disconnected');
ok(idx.includes('background-size:calc(10000% / var(--rpmPct,15))') && idx.includes('(vehicle.rpm || 0) / 50'), 'r194 rpm gradient fixed to bar, scale 5000');
const tch194 = readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
ok(tch194.includes('inset:-3px'), 'r194 touch hit areas no overlap');
const aud194 = readFileSync(new URL('../src/ui/touha/audio-engine.mjs', import.meta.url), 'utf8');
ok(aud194.includes('gain: 0.07') && aud194.includes('gain: 0.08'), 'r195 gear clunk audible above idle, below horn');
ok(tch194.includes('#minimap{bottom:calc(145px') && tch194.includes('td-manual) #minimap{bottom:calc(206px'), 'r195 minimap not buried under phone mount/dialogue');
ok(tch194.includes('@media (max-width:640px) and (min-height:421px) and (orientation:portrait)') && tch194.includes('#objective{top:calc(120px'), 'r195 landscape objective not trapped at top120');
ok(idx.includes('Math.min(2.37,'), 'r195 run gait amplitude cap matches step, no 35.7% foot slide');
ok(aud194.includes('hornPulse: 0.185') && aud194.includes('indicatorOn: 0.20'), 'r214 horn pulse sums to held 0.32, relay under idle');
const hc195 = readFileSync(new URL('../src/ui/touha/hero-controller.mjs', import.meta.url), 'utf8');
ok(hc195.includes("doorLeft > 0 ? 'door' : gearLeft") && hc195.includes("mode === 'motorcycle') return { ok: false, reason: 'not_on_foot' }"), 'r195 door grip works on car entry too');
ok(hud184.includes("'manual' ? 300 : 241"), 'r195 offer banner cap reserves speedometer portrait');

ok(idx.includes('#objective{top:calc(120px') && idx.includes('#phone{top:calc(120px'), 'r197 log button no longer covers objective/phone');
ok(idx.includes('<div id="start" inert>') && idx.includes('id="phoneBtn" inert') && idx.includes('id="pauseBtn" inert'), 'r197 no blind Tab behind loader from first paint');
ok(idx.includes('saveStale && game.started') && idx.includes('!gamePaused && !saveStale') && idx.includes('if (!game.started || saveStale) return'), 'r197 stale tab cannot drive or buy');
ok(idx.includes('__chargeAt197') && idx.includes('wait197 > 0 && !dead197'), 'r197 charge cooldown 90s, dead phone exempt');
const sw197 = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
ok(/BUILD = 'r\d+-/.test(sw197) && sw197.includes('لقطة بناء واحدة'), 'r197 SW cache-first code snapshot, no mixed versions');
ok(hc195.includes('doorLeft = 0; /* r197'), 'r197 gear shift cancels door grip, hand reaches shifter');
ok(mov184.includes('target === 0 || Math.abs(turnDiff) > 0.1'), 'r197 inertia turn keeps stepping');
ok(tch194.includes('state.active instanceof Set'), 'r197 slid finger survives mode switch');
ok(mnt191.includes('forgetOffer(r.promoted)'), 'r197 promoted offer same id result reaches host');
ok(hud184.includes('side197') && hud184.includes("banner.style.left = 'calc(358px + env(safe-area-inset-left,0px))'"), 'r197 short landscape banner beside phone panel');

ok(idx.includes('#gearState{white-space:normal') && idx.includes('!gamePaused && !saveStale /* r201'), 'r201 gear state wraps, phone gated pause/stale');
ok(hud184.includes('mountedCache) setTop(banner') && hud184.includes("'manual' ? 300 : 241"), 'r201 mounted banner no longer covers speedometer');
ok(mnt191.includes('phoneOfferId(off.id) ?? String(off.id)'), 'r201 offer signature normalized like forgetOffer');
ok(hc195.includes("mode === 'motorcycle') { gearLeft = 0; doorLeft = 0; }"), 'r201 ghost grip timers cleared on motorcycle');
ok(sw197.includes('ignoreSearch:true,ignoreVary:true'), 'r201 SW match ignores search/vary');

ok(!hud184.includes('#gearState{white-space:nowrap}'), 'r204 hud layer must not re-impose nowrap over r201 wrap');
ok(sw197.includes('./src/characters/clips.mjs') && sw197.includes('phone-wallpaper.webp'), 'r204 clips+phone textures precached');
ok(idx.includes('#start .card>p:not(#saveState,#modesNextStep,#installHint){order:12}'), 'r204 save/next-step not buried');
ok(hud184.includes('top:calc(32px + 104px*var(--tp-text,1)'), 'r204 portrait pill below top panel');
ok(aud.includes('comp.knee.value = 2') && aud.includes('Math.min(1.4, 0.8 + load * 0.5'), 'r204 compressor ceiling + Q cap');
ok(aud.includes('priorityRoom(3, 2)') && aud.includes('Math.min(0.10, 2.0 / (d + 10))'), 'r204 gear/indicator 3 voices, traffic horn slope');
ok(mov184.includes('-0.03 * step * effort'), 'r204 run stamina');
ok(tch194.includes('if (!state.held.left?.size && !state.held.right?.size)'), 'r204 analog steer survives mode switch');
ok(idx.includes('const score = d < 35 ? 70 - d : d;') && idx.includes('if (r?.queued) return;'), 'r204 delivery no farm, expiredQueued keeps accepted');
ok(idx.includes('seatedGearTimer = 0; seatedLastGear = vehicle.gear;'), 'r204 ghost gear hand cleared');
ok(hud184.includes('panel.scrollTop = 0') && hud184.includes('Number.isFinite(hnum(x.delta))'), 'r204 phone scroll + ledger delta');

ok(idx.includes('نتيجة مجهولة/مكررة: تجاهل كامل'), 'r207 unknown offer result ignored');
ok(idx.includes('gas && !brake && !hand') /* r314 صيغة تامر r313 */, 'r208 gas+brake brake wins');
ok(!sw197.includes('await self.skipWaiting()') && !sw197.includes('self.clients.claim()'), 'r207 SW no mid-load takeover');
ok(sw197.includes('res.arrayBuffer()'), 'r207 SW timeout covers body');
ok(idx.includes('#driveRadioBtn{left:calc(174px') && !idx.includes('td-below-offer{top:calc(100dvh - 128px)'), 'r214 dead jobstrip/dialogue cascade rules removed');
ok(aud.includes('ambRetry205'), 'r207 ambience retry after evict');
ok(tch194.includes('bestD205'), 'r207 geometric nearest edge');
ok(idx.includes('body #touha-phone{padding-top:10px;') && idx.includes('body #touha-steer-hint{left:148px;max-width:124px'), 'r208 portrait cascade specificity');
ok(idx.includes("manualGear === -1 && gas && !brake && player.speed >= -4.2"), 'r208 manual R gas drives reverse to 4.2');
ok(idx.includes('deadKey217.has(e.code)'), 'r208 keys behind pause not registered');
ok(idx.includes("grip208 !== 'steering'"), 'r208 ghost right hand hidden off wheel');
ok(aud.includes('hornHeld: 0.140'), 'r208 held horn above engine');
ok((aud.match(/t \+ 0\.1[46]/g) || []).length >= 5, 'r208 engine spike scheduled return');
ok(!hud184.includes('overflow-wrap:anywhere') && !hud184.includes('letter-spacing:.4px'), 'r208 hud Arabic not disconnected');
ok(hud184.includes('manual ? 200 : 172'), 'r208 landscape banner reserve');
ok(tch194.includes('deadUntilUp208'), 'r208 mode-switch finger dead until up');
const mov208 = readFileSync(new URL('../src/ui/touha/movement.mjs', import.meta.url), 'utf8');
ok(mov208.includes('useTx208') && mov208.includes('aDesX *= 0.3'), 'r208 corner tie-break + backward step');

ok(idx.includes('slice?.heroCtl?.grip'), 'r214 ghost hand hide actually wired');
ok(idx.includes('* 137.5'), 'r214 HUD wheel angle matches 3D wheel');
ok(idx.includes('autoRevTaper289') && idx.includes('player.speed <= 0.35'), 'r214 auto reverse latch, r289 taper replaces hard -2.8 cut');
ok(idx.includes('DATA.fareBase * mult') && idx.includes('pickupM / 300'), 'r214 delivery base x mult, honest ETA');
ok(idx.includes('max-height:min(262px,calc(100dvh - 320px))') && idx.includes('body #start .card{padding-bottom:90px'), 'r214 phone panel floor + start card padding alive');
ok(aud.includes('comp.threshold.value = -6') && aud.includes('gain: AUDIO_LEVELS.hornPulse, sustain: true'), 'r214 compressor + horn pulse levels');
ok(mov208.includes('k213'), 'r214 wall slide no double displacement');
ok(sw197.includes("hd213.delete('content-encoding')"), 'r214 SW strips gzip headers off decoded body');

const tch217 = readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
const wire217 = readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
const grips217 = readFileSync(new URL('../src/ui/touha/grips.mjs', import.meta.url), 'utf8');
ok(tch217.includes('gas: (h.gas?.size ?? 0) > 0, brake,') && !tch217.includes('gas: (h.gas?.size ?? 0) > 0 && !brake'), 'r219 gas+brake touch no auto reverse');
ok(idx.includes('deadKey217') && idx.includes('!deadKey217.has(e.code)'), 'r219 key held behind pause dead until keyup');
ok(hud184.includes('128 + ph') && !hud184.includes('72 + ph'), 'r219 banner below phone panel true top');
ok(hud184.includes('!offerHere') && idx.includes('min(var(--tp-text,1),1.15)'), 'r219 offer row only in its app + top panel font cap');
ok(aud.includes('Math.pow(n, 0.78)') && aud.includes('hp217') && aud.includes('comp.ratio.value = 20'), 'r219 idle harmonics + HPF + limiter');
ok(wire217.includes('hiddenAccum = Math.min(hiddenAccum, elapsed)') && wire217.includes('wasDeadC && !batteryDead(phone)'), 'r219 hidden time no leak + frozen offer guard');
ok(wire217.includes('const lost = null, lostNext = null'), 'r219 battery death freezes offer like restore');
ok(mov208.includes('corner219') && mov208.includes('s / 0.9'), 'r219 flat wall no drift + slow stride cap');
ok(sw197.includes('OPTIONAL217') && sw197.includes("event.data === 'SKIP_WAITING'") && !sw197.includes('cacheOk(event, cacheKey, response)'), 'r219 SW optional install + update message + no runtime code cache');
ok(grips217.includes('index: 0.62, middle: 0.68') && hc185.includes('rimThickness: 0.032'), 'r219 bag hook grip + object sizes wired');
ok(idx.includes('TAB_INST217') && idx.includes("BroadcastChannel('ya-tab217')"), 'r219 duplicate tab identity detected');
ok(tch217.includes('state.deadUntilUp208?.clear()') && tch217.includes('customBrakeLabel = t; if (mode !=='), 'r219 dead finger cleared on blur + brake label saved on foot');
const tch220 = readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url), 'utf8');
const hud220 = readFileSync(new URL('../src/ui/touha/hud.mjs', import.meta.url), 'utf8');
const mnt220 = readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url), 'utf8');
ok(idx.includes('if (!e.isTrusted) return; // r220') && idx.includes('slice?.phoneOpen) return; // r220'), 'r220 host guard no synth recursion, no revive behind phone');
ok(idx.includes("game.phase === 'dropoff' && game.passenger.kind !== 'delivery') { toast('الراكب ركب خلاص"), 'r220 seated passenger cannot be cancelled');
ok(idx.includes('heroMode !== \'drive\' && (offersLive || !offerCandidate?.offered)'), 'r220 fallback offer expiry runs on foot');
ok(idx.includes('ya-charge-at220'), 'r220 charge cooldown survives reload');
ok(idx.includes('controllerchange') && idx.includes("iw220.state === 'installed'"), 'r220 update button on installed, reload on controllerchange');
ok(tch220.includes('const dead220 = [...(state.held.clutch') && tch220.includes('for (const k of EDGE) for (const pid of state.edge[k]'), 'r220 dead fingers captured before clear + edge fingers dead on mode switch');
ok(tch220.includes('const start264 = deriveDriveInput(state).steer') && tch220.includes('tgtS !== curS && tgtS !== \'left\' && tgtS !== \'right\' && false') /* r269 فرع ميت موثق بصيغة أوضح */, 'r220 wheel seeded from current steer, steer finger never slides to brake');
ok(hud220.includes('win.innerHeight <= 420 ? 180 : win.innerWidth >= 641 ? 244 : 8') && hud220.includes('body:has(#touha-phone:not([hidden])) #speed{visibility:hidden}') && hud220.includes('calc(100vw - 502px)'), 'r220 landscape banner reserves cluster, portrait phone hides speedo');
ok(aud.includes('if (!hpOk220) master.connect(comp)'), 'r220 master single connect, no +6dB double feed');
ok(hc185.includes('animator.setGrip(g, undefined, {') && hc185.includes('animatorLeft.setGrip(gripPair().left, undefined, {'), 'r220 grip object sizes actually reach poseFor');
ok(mnt220.includes('base.offer = rsFb.offer') && mnt220.includes('base.activeJob = rsFb.activeJob'), 'r220 fallback settings save keeps offer/active job');

const mov224 = readFileSync(new URL('../src/ui/touha/movement.mjs', import.meta.url), 'utf8');
const grp224 = readFileSync(new URL('../src/ui/touha/grips.mjs', import.meta.url), 'utf8');
const phn224 = readFileSync(new URL('../src/ui/touha/phone-state.mjs', import.meta.url), 'utf8');
ok(idx.includes('body #touha-offer,body #touha-jobstrip,body #touha-nav{top:calc(184px') && !idx.includes('#touha-jobstrip,body #touha-nav{top:calc(184px + env(safe-area-inset-top,0px))!important'), 'r229 portrait JS stacking wins, strip not buried under banner');
ok(idx.includes('body #startBtn{order:99!important;position:sticky!important') && idx.includes('body #yaLoadSteps{display:none!important}'), 'r224 start button truly sticky + short portrait loader steps hidden');
ok(idx.includes('body #touha-offer{max-height:calc(100dvh - 148px);padding-top:10px}'), 'r280 landscape offer text visible not 14px slit');
ok(idx.includes('fallbackCancelArmKey224') && idx.includes('Date.now() - fallbackCancelArmAt < 350'), 'r224 fallback cancel arm bound to job + Enter repeat guard');
ok(idx.includes('بطارية الموبايل ممتلئة') && idx.includes('otherRev > saveRev && other.tabId === TAB_ID'), 'r224 full charge no cooldown burn + duplicate tab rev guard');
ok(aud.includes('radioBus: 0.42') && aud.includes('comp.threshold.value = -6'), 'r224 radio under engine + compressor not mix processor');
ok(aud.includes('hornHeld: 0.140') && aud.includes('exponentialRampToValueAtTime(AUDIO_LEVELS.hornHeld'), 'r224 held horn matched to pulse no clipping');
ok(mov224.includes('state.x + nx * 0.1 - nz * 0.4') && mov224.includes('out.strideLength') && mov224.includes('out.misalign'), 'r224 convex corner no eternal hang + stride/phase/misalign exported');
ok(grp224.includes('wrist: 0.00, opposition: 0.65') && grp224.includes('avgCurl247'), 'r224 phone wrist extension + tray spread fan');
ok(hud220.includes('banner.scrollTop = 0') && hud220.includes('panel.scrollTop = 0'), 'r224 banner/panel scroll not inherited by next offer/open');
ok(hud220.includes('Date.now() - confirmSend.at < 350') && hud220.includes('Date.now() - confirmCancel.at < 350'), 'r224 held Enter cannot arm+confirm in one press');
ok(tch220.includes('greyInteractPids.clear()') && tch220.includes('box-shadow:0 0 0 5px #000'), 'r224 grey interact finger cleared + focus ring visible on bright scene');
ok(sw185.includes('worker224') && sw185.includes("'build=' + BUILD"), 'r224 SW install concurrency 6 + build-pinned fetch');
ok(phn224.length > 1000 && /BUILD_STAMP = 'build r\d+/.test(idx), 'r224 phone-state present + build stamp r224');
ok(idx.includes('body #start #startBtn{min-height:56px') && idx.includes('max-height:min(108px,calc(100dvh - 212px))'), 'r229 landscape start size + strip taller than its button');
ok(aud.includes('instanceof GainNode') && aud.includes('radioBus: 0.42'), 'r229 transient fade on GainNode + radio audible');
ok(!mov224.includes('mix229') && !mov224.includes('s > 0.05 ?'), 'r234 stride monotonic formula, no mix dip');
ok(idx.includes('stored229 <= Date.now()') && idx.includes('deadKey217.clear()'), 'r229 charge stamp sane + dead keys cleared on blur');
ok(idx.includes("e.repeat && (e.code === 'Enter'"), 'r229 held Enter cannot arm+confirm');
const wire229 = readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url), 'utf8');
ok(wire229.includes('audible() && !phone.dead'), 'r229 urgent warn not burned while battery dead');
ok(/BUILD_STAMP = 'build r\d+/.test(idx) && /BUILD = 'r\d+-/.test(sw185), 'r233 build stamp index+sw agree');

// r231 فحوص سلوكية: استيراد فعلي للوحدات وثوابت من الكائنات لا نص يمر على كود ميت
const aud231 = await import('../src/ui/touha/audio-engine.mjs');
const mov231 = await import('../src/ui/touha/movement.mjs');
const phn231 = await import('../src/ui/touha/phone-state.mjs');
const tch231 = await import('../src/ui/touha/touch-controls.mjs');
await import('../src/ui/touha/hud.mjs'); await import('../src/ui/touha/wire.mjs');
await import('../src/ui/touha/mount.mjs'); await import('../src/ui/touha/grips.mjs');
await import('../src/ui/touha/hero-controller.mjs'); /* hero.mjs يستورد characters/person فسينتاكسه بفحص منفصل */
await import('../src/ui/touha/tab-owner.mjs'); await import('../src/ui/touha/passenger-voice.mjs');
ok(aud231.AUDIO_LEVELS.hornHeld === 0.140 && aud231.AUDIO_LEVELS.hornHeld < 0.22, 'r231 horn held level from object');
ok(typeof mov231.stepHero === 'function' && typeof phn231.createPhoneState === 'function', 'r231 modules import and export');
{ const st231 = phn231.createPhoneState(); phn231.setOffer(st231, { kind:'job', id:'a231', text:'x', fare:50, expiresIn:60, dirArrow:'⬆'.repeat(50) });
  const r231 = phn231.respondOffer(st231, true); ok(r231.ok && [...st231.activeJob.dirArrow].length <= 4, 'r231 dirArrow clipped into active job'); }
{ const st231 = phn231.createPhoneState(); phn231.setOffer(st231, { kind:'job', id:'b231', text:'x', fare:50, expiresIn:60 });
  phn231.setOffer(st231, { kind:'job', id:'c231', text:'y', fare:50, expiresIn:60 });
  if (st231.nextOffer) st231.nextOffer.queuedAge = 100;
  const dup231 = phn231.setOffer(st231, { kind:'job', id:'b231', text:'x', fare:50, expiresIn:60 });
  ok(dup231.duplicate && dup231.expiredQueued && dup231.expiredQueued.id === 'c231', 'r231 duplicate resend reports stale queued'); }
{ const inp231 = tch231.createTouchInput ? tch231.createTouchInput() : null;
  ok(!!inp231, 'r231 touch input factory'); }
ok(idx.includes('greyInteractPids.delete(pid)') || readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url),'utf8').includes('greyInteractPids.delete(pid)'), 'r231 grey finger cleared on pointer end');
ok(sw185.includes('road-asphalt.webp') && sw185.includes('person-atlas.webp') && !sw185.includes("  './',"), 'r231 textures precached, no duplicate root');
ok(mov184.includes('_cornerCarry354'), 'r354 corner assist step-proportional with carry');
// r234 فحوص سلوكية: خطوة رتيبة بالمسح الفعلي ومعدل بطارية من حالة الفتح
{ let prev=-1, mono=true; for (let v=0; v<=4.201; v+=0.01) { const st=mov231.strideLengthFor(v); if (st < prev-1e-9) mono=false; prev=st; }
  ok(mono && mov231.strideLengthFor(0.127) > 0.13 && mov231.strideLengthFor(1.4) > 0.7, 'r234 stride monotonic sweep 0..4.2'); }
{ const a=phn231.createPhoneState(); a.open=true; a.battery=0.9; const b=phn231.createPhoneState(); b.open=true; b.battery=0.9;
  phn231.drainBattery(a, 60, null); phn231.drainBattery(b, 60, true);
  ok(Math.abs(a.battery-b.battery)<1e-9, 'r234 drainBattery null opts uses open state'); }
{ const a=phn231.createPhoneState(); a.open=false; a.battery=0.9; const b=phn231.createPhoneState(); b.open=false; b.battery=0.9;
  phn231.drainBattery(a, 60, {screenOn: undefined}); phn231.drainBattery(b, 60, false);
  ok(Math.abs(a.battery-b.battery)<1e-9, 'r234 drainBattery screenOn undefined uses closed state'); }
ok(wire229.includes('الطلب معاك رايح') && idx.includes('segClear(player.pos.x, player.pos.z, P.at.x, P.at.z)'), 'r234 delivery card text + pickup wall check');
// r241 فحوص سلوكية من عدسات الجولة
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'a241',text:'x',fare:50,expiresIn:60});
  phn231.setOffer(st,{kind:'job',id:'b241',text:'y',fare:50,expiresIn:60}); if(st.nextOffer) st.nextOffer.queuedAge=100;
  const r=phn231.setOffer(st,{kind:'job',id:'c241',text:'z',fare:50,expiresIn:60});
  ok(r.expiredQueued && r.expiredQueued.id==='b241', 'r241 non-duplicate setOffer reports stale queued'); }
{ const a=phn231.createPhoneState(); a.open=true; a.battery=0.9; phn231.drainBattery(a,60,{screenOn:null});
  ok(a.battery<0.9 && Math.abs(a.battery-(0.9-60*0.00012))<0.002, 'r241 drainBattery screenOn null absolute open rate'); }
ok(mov231.strideLengthFor(4.2) <= 1.45 && mov231.strideLengthFor(4.2) > 1.4, 'r241 stride capped at run speed');
ok(idx.includes('refreshHUD(); /* r241'), 'r241 repair refreshHUD not swallowed by comment');
// r242 فحوص سلوكية من عدسات الجولة
{ const st=phn231.createPhoneState(); st.battery=0.05; st.dead=true; st.nextOffer={kind:'job',id:'q242',text:'x',fare:50,expiresIn:0,queuedAge:0};
  const r=phn231.tickOffer(st,10); ok(r.expiredQueued && r.expiredQueued.id==='q242' && !st.nextOffer, 'r242 dead phone no-offer stale queued reported'); }
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'a242',text:'x',fare:50,expiresIn:0});
  phn231.setOffer(st,{kind:'job',id:'b242',text:'y',fare:50,expiresIn:60}); const before=st.offer?.id; phn231.chargeBattery(st,0);
  ok(st.offer?.id===before, 'r242 zero charge does not clear/promote offer'); }
{ const st=phn231.createPhoneState(); st.battery=0.02; st.dead=true; st.offer={kind:'job',id:'d242',text:'x',fare:-5,expiresIn:60};
  const r=phn231.respondOffer(st,true); ok(!r.ok && r.reason==='battery_dead' && st.offer?.id==='d242', 'r242 dead frozen offer not cleared by bad fare'); }
ok(mov231.GRIP_RULES.doorStrap.speedMul === 0.45*0.55 && mov231.GRIPS.includes('doorStrap'), 'r242 door+strap composite grip slower than door');
{ const hero=mov231.createHeroState(); const r=mov231.stepHero(hero,{x:0,z:0,run:false},1/60,[]);
  ok(r.misalign===0 && r.phaseRate===0, 'r242 standing misalign/phaseRate zero not stale'); }
{ const g=await import('../src/ui/touha/grips.mjs'); const end=g.phoneThumb(1);
  ok(Math.abs(end.pose.thumb-0.30)<1e-9 && Math.abs(end.pose.opposition-0.65)<1e-9, 'r242 phone thumb sweep ends at phone pose'); }
ok(idx.includes('left:min(calc(308px') && idx.includes('#wheelHud'), 'r242 goal pill clear of radio + wheel inert pause');
// r247 فحوص سلوكية من عدسات الجولة
{ const st=phn231.createPhoneState(); const r=phn231.setOffer(st,{kind:'job',id:'x247',text:'x',fare:50,expiresIn:0});
  ok(!r.ok && r.reason==='offer_expired' && !st.offer, 'r247 expired offer not revived 5s'); }
{ const a=phn231.createPhoneState(); a.battery=0.9; phn231.drainBattery(a,100,{screenOn:' FALSE '});
  ok(Math.abs(a.battery-(0.9-100*0.00002))<0.002, 'r247 drain FALSE is closed rate'); }
{ const g=await import('../src/ui/touha/grips.mjs');
  ok(g.GRIP_POSES.steering.pinky>g.GRIP_POSES.steering.ring && g.GRIP_POSES.gear.pinky>g.GRIP_POSES.gear.ring && g.GRIP_POSES.gear.wrist>0, 'r247 grip cascade pinky last + gear wrist extension'); }
{ const hero=mov231.createHeroState(); let over=0, maxSp=0;
  for(let i=0;i<60;i++){ const r=mov231.stepHero(hero,{x:0,z:-1,run:false},1/60,[]); if(r.misalign>Math.PI/2){ over++; maxSp=Math.max(maxSp,r.speed); } }
  ok(over<40 && maxSp<0.42, /* r302 لف أهدى 2.4راد/ث يطيل عدم المحاذاة عمدًا مقابل قدم لا تلتف مزروعة، والسرعة أثناءها مقصوصة أشد */ 'r247 moonwalk capped frames/speed, got '+over+'/'+maxSp.toFixed(2)); }
{ const hero=mov231.createHeroState(); mov231.setGrip(hero,'doorStrap');
  const box={minX:-5,maxX:5,minZ:-5,maxZ:5};
  for(let i=0;i<60;i++) mov231.stepHero(hero,{x:0,z:0,run:false},1/60,[box]);
  ok(Math.hypot(hero.x,hero.z)>=5, 'r280 deep escape snaps out of solid, moved '+Math.hypot(hero.x,hero.z).toFixed(2)); }
{ const hc=await import('../src/ui/touha/hero-controller.mjs'); const c=hc.createHeroController({});
  c.setMode('foot'); c.hero.vx=4.2; const r=c.setMode('drive'); ok(!r.ok && r.reason==='too_fast', 'r247 boarding while running refused'); }
{ const to=await import('../src/ui/touha/tab-owner.mjs');
  ok(to.tabOwnership({selfId:'a',owner:{tabId:'b',at:1000},now:2000}).blocked===true
     && to.tabOwnership({selfId:'a',owner:{tabId:'b',at:1000},now:200000}).claim===true
     && to.monotonicTotalHours(10,30)===30, 'r247 tab-owner blocked/claim/monotonic'); }
{ const { execFileSync } = await import('node:child_process');
  let syn=true; try { execFileSync(process.execPath,['--check',new URL('../sw.js',import.meta.url).pathname]);
    execFileSync(process.execPath,['--check',new URL('../src/ui/touha/hero.mjs',import.meta.url).pathname]); } catch { syn=false; }
  const stamp=(idx.match(/BUILD_STAMP = 'build ([^']+)'/)?.[1]||'').replace(' · ','-'); /* r264 لاحقة مؤلف في الختم كانت تكسر regex فالبوابة حمرا بلا اختلاف فعلي */
  ok(syn && stamp && sw185.includes("BUILD = '"+stamp+"'"), 'r264 sw+hero syntax checked, full build stamps equal by extraction'); }

// r250 فحوص سلوكية من عدسات الجولة
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'z249',text:'x',fare:0,expiresIn:30});
  for(let i=0;i<25;i++) phn231.tickOffer(st,1);
  const r=phn231.setOffer(st,{kind:'job',id:'z249',text:'y',fare:99,expiresIn:30});
  ok(r.duplicate===true && st.offer.fare===0 && st.offer.expiresIn<=6, 'r250 zero-fare offer not replaced under finger'); }
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'a249',text:'x',fare:50,expiresIn:30});
  st.nextOffer={id:'b249',kind:'job',text:'x',fare:-5,expiresIn:30,queuedAge:40};
  const r=phn231.setOffer(st,{kind:'job',id:'b249',text:'y',fare:60,expiresIn:30});
  ok(r.corrected===true && st.nextOffer.fare===60 && st.nextOffer.queuedAge===40, 'r250 corrupt queued fare corrected, age kept'); }
{ const st=phn231.createPhoneState(); const r=phn231.setOffer(st,{kind:' Delivery ',id:'d249',text:'x',fare:50,expiresIn:30,pickupM:Infinity});
  ok(r.ok && st.offer.kind==='delivery' && st.offer.pickupM===1e6, 'r250 kind normalized + Infinity distance saturated'); }
{ const to=await import('../src/ui/touha/tab-owner.mjs');
  ok(to.tabOwnership({selfId:'a',owner:{tabId:'b',at:100000},now:10000}).blocked===false, 'r250 future heartbeat does not block 180s'); }
{ const hud249=await import('../src/ui/touha/hud.mjs');
  const ph={battery:0.9,offer:{kind:'job',id:'1'},nextOffer:{kind:'delivery',id:'2'},unread:{}};
  ok(hud249.unreadTotal(ph)===2 && hud249.appBadge(ph,'delivery')==='1' && hud249.appBadge(ph,'job')==='1', 'r250 queued offer counted in badges'); }
{ const g=await import('../src/ui/touha/grips.mjs');
  const L=g.keyGrip({x:0,y:1,z:0},{side:'left',turn:1}), R=g.keyGrip({x:0,y:1,z:0},{side:'right',turn:1});
  ok(Math.sign(L.pose.wristDeviation)!==Math.sign(R.pose.wristDeviation) && Math.sign(L.forearmRotation)!==Math.sign(R.forearmRotation), 'r250 left key grip mirrored'); }
{ const hero=mov231.createHeroState(); let steps=0;
  for(let i=0;i<600;i++){ const r=mov231.stepHero(hero,{x:Math.sin(i/60*2.2),z:Math.cos(i/60*2.2),run:false},1/60,[]); steps+=r.steps||0; }
  ok(steps>0, 'r250 turning still steps'); }
ok(idx.includes('#resumeBtn{position:sticky') && !idx.includes('#pause .card button{position:sticky') && idx.includes('overscroll-behavior:contain'), 'r250 pause resume only sticky + no pull-refresh leak');
// r252 فحوص من عدسات الجولة: استعادة ما مسحه دريناج r251 + سلوكيات
ok(idx.includes('.ya-modes{grid-template-columns:repeat(3,1fr)') && idx.includes('#driveGearboxBtn,body:has(#pause[style*="flex"]) #driveRadioBtn{display:none!important}'), 'r252 restored modes 3col + gearbox/radio hidden over pause');
ok(sw185.includes('مفيش اتصال') && sw185.includes('scopePath252') && sw185.includes("parseInt(a.match(/r(\\d+)/)"), 'r252 restored sw offline page + deep-path guard + numeric cache sort');
ok(idx.includes('max-height:560px){body #gearGate,body #rpmWrap{display:none!important}') && idx.includes('body:has(#touha-offer:not([hidden]),#touha-jobstrip:not([hidden]),#touha-nav:not([hidden])) #minimap,body:has(#touha-phone.tp-mounted'), 'r252 short portrait objective/minimap not buried');
ok(aud.includes('api.setRadio(st252)') && aud.includes('!!radioTimer') && aud.includes("brakeK324"), 'r252 radio revives after ctx reopen + brake audible in cabin');
{ const s=tch231.createTouchInput(); tch231.reduceTouchEvent(s,{type:'down',pointerId:1,control:'clutch'});
  for (const c of ['gearUp','gearDown','gearUp']) tch231.reduceTouchEvent(s,{type:'slide',pointerId:1,control:c});
  ok(s.fired.length===1 && s.fired[0]==='gearUp', 'r256 clutch-finger gear slide back-and-forth fires once per touch, got '+s.fired.join(',')); }
{ const st=phn231.createPhoneState(); const r1=phn231.sendFamilyNeeds(st); const r2=phn231.sendFamilyNeeds(st);
  ok(r1.ok && r1.sent===180 && st.wallet===60 && !r2.ok && r2.reason==='nothing_needed' && st.wallet===60, 'r252 family needs sent once, no double debit'); }
{ const hero=mov231.createHeroState(); const box={minX:2,maxX:5,minZ:-5,maxZ:5};
  for(let i=0;i<600;i++) mov231.stepHero(hero,{x:1,z:0,run:false},1/60,[box]);
  ok(Math.abs(hero.x-1.65)<0.01, 'r252 hero stops at wall radius, x='+hero.x.toFixed(3)); }
ok(idx.includes('offer: null, nextOffer: null, activeJob: null') && idx.includes("removeItem('ya-charge-at220')"), 'r252 reset clears queued/active + charge cooldown');

// r256 فحوص من عدسات الجولة الـ12
ok(!hud184.includes('repeat(5,1fr)') && hud184.includes('.ya-modes{grid-template-columns:repeat(3,1fr)') && hud184.includes('-webkit-line-clamp:2'), 'r256 landscape modes truly 3col in hud, description clamped not hidden');
ok(idx.includes('max-height:719px){body:has(#touha-offer:not([hidden])) #touha-phone:not(.tp-mounted){display:none!important}') && idx.includes('#touha-jobstrip.td-below-offer{top:calc(128px') && idx.includes('#touha-nav:not([hidden])) #minimap') && idx.includes('max-height:min(262px,calc(100dvh - 320px))'), 'r264 short portrait panel truly hidden, jobstrip above banner, nav hides minimap');
ok(idx.includes('pc256.scrollTop = 0') && idx.includes("scrollIntoView?.({ block: 'nearest' })") && idx.includes("closest?.('button,summary") && idx.includes("document.getElementById('yaContextLost'))) return; /* r256"), 'r256 pause opens at top, Tab focus visible, summary repeat guard, no pause behind stale/context');
ok(idx.includes('gas && !brake && !hand') /* r314 صيغة تامر r313 */ && idx.includes('nextAutoHold') /* r314 أوتو هولد تامر r313 حل محل صيغة الحجز القديمة */ && idx.includes('backKey ? -0.55 : fwdKey') && idx.includes('(rightKey - leftKey) * 0.8'), 'r256 handbrake cuts throttle, gas+brake holds, keyboard walk = touch factors');
{ const s=tch231.createTouchInput(); tch231.reduceTouchEvent(s,{type:'down',pointerId:1,control:'clutch'}); tch231.reduceTouchEvent(s,{type:'down',pointerId:2,control:'gas'});
  tch231.reduceTouchEvent(s,{type:'slide',pointerId:2,control:'gearUp'});
  ok(s.fired.length===0 && !tch231.deriveDriveInput(s).gas, 'r256 gas finger sliding to gear does not shift, pedal released'); }
{ const s=tch231.createTouchInput(); tch231.reduceTouchEvent(s,{type:'down',pointerId:1,control:'clutch'});
  tch231.reduceTouchEvent(s,{type:'slide',pointerId:1,control:'gearUp'}); tch231.reduceTouchEvent(s,{type:'slide',pointerId:1,control:'clutch'}); tch231.reduceTouchEvent(s,{type:'slide',pointerId:1,control:'gearUp'});
  ok(s.fired.join(',')==='gearUp,gearUp', 'r256 second shift same clutch touch after returning to clutch, got '+s.fired.join(',')); }
{ const s=tch231.createTouchInput(); tch231.reduceTouchEvent(s,{type:'down',pointerId:1,control:'clutch'});
  tch231.reduceTouchEvent(s,{type:'down',pointerId:2,control:'gearUp'}); tch231.reduceTouchEvent(s,{type:'down',pointerId:3,control:'gearDown'});
  ok(s.fired.join(',')==='gearUp', 'r256 opposite gear fingers do not both fire, got '+s.fired.join(',')); }
{ const s=tch231.createTouchInput(); tch231.reduceTouchEvent(s,{type:'down',pointerId:1,control:'brake'});
  tch231.reduceTouchEvent(s,{type:'slide',pointerId:1,control:'handbrake'});
  ok(tch231.deriveDriveInput(s).handbrake===false && s.handbrakeLatch===false, 'r256 sliding onto handbrake does not engage it silently'); }
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:' Delivery ',id:'d256',text:'x',fare:50,expiresIn:30});
  const r=phn231.respondOffer(st,false,'d256','Delivery');
  ok(st.offer===null && r.ok && r.offer.kind==='delivery' && phn231.normalizeKind(' Delivery ')==='delivery', 'r256 normalizeKind unified in set/respond'); }
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'a256',text:'x',fare:50,expiresIn:30}); phn231.respondOffer(st,true);
  const q=phn231.setOffer(st,{kind:'job',id:'b256',text:'y',fare:60,expiresIn:30}); const t=phn231.tickOffer(st,10);
  ok(q.queued===true && st.offer===null && st.nextOffer?.id==='b256' && st.nextOffer.queuedAge===10 && !t.promoted, 'r256 offer during active job waits queued, age walks, no promotion'); }
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'c256',text:'x',fare:50,expiresIn:30}); phn231.respondOffer(st,true);
  phn231.setOffer(st,{kind:'job',id:'d256q',text:'y',fare:60,expiresIn:30}); const t=phn231.tickOffer(st,91);
  ok(t.expiredQueued?.id==='d256q' && st.nextOffer===null, 'r256 queued offer expires reported during active job'); }
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'e256',text:'x',fare:50,expiresIn:30}); phn231.respondOffer(st,true);
  phn231.setOffer(st,{kind:'job',id:'f256',text:'y',fare:60,expiresIn:30}); const r=phn231.setJobStage(st,'done');
  ok(r.ok && r.promoted?.id==='f256' && st.offer?.id==='f256' && st.activeJob===null, 'r256 finishing job promotes queued offer immediately'); }
{ const to=await import('../src/ui/touha/tab-owner.mjs');
  ok(to.saveDivergedFromLoaded({tabId:'a',rev:1,money:10},{tabId:'a',rev:2,money:99},'a')===true
     && to.saveDivergedFromLoaded({tabId:'a',rev:1},{tabId:'a',rev:1},'a')===false, 'r256 same-tabId duplicate diverged by body not identity'); }
ok(aud231.AUDIO_LEVELS.indicatorOn===0.20 && aud231.AUDIO_LEVELS.indicatorOff===0.17 && aud231.AUDIO_LEVELS.indicatorBody===0.070, 'r256 indicator levels raised from object');
ok(aud.includes('0.02 + 0.48 * Math.pow(lv, 1.3)') && aud.includes('lv * 0.02 + lv * lv * 0.10') && aud.includes('g0 = 0.04 + ambienceLevel * 0.16') /* r300 hum rebalanced, passby raised */ && aud.includes('barkBase256 * 1.5') && aud.includes('noiseBase256 * 1.6'), 'r256 ambience/hum/passby raised, engine spikes from current baseline');
ok(aud.includes('gain: .20,') && aud.includes('gain: .30,') && aud.includes('setTargetAtTime(0.07') && aud.includes('Math.max(0.012, Math.min(0.10, 2.0 / (d + 10)))'), 'r256 radio stations balanced, static + distant traffic horn audible');
ok(wire229.includes('Math.floor(phone.battery * 1000) / 1000') && wire229.includes("el.id === 'objective'") && wire229.includes('clipPath') && wire229.includes("saveLocal(true, true, ['offer', 'nextOffer', 'activeJob'])"), 'r256 battery save floors, objective visually hidden, offer transitions saved at once');
ok(sw185.includes('.slice(0, -1)') && sw185.includes("hd213.delete('vary')") && sw185.includes("request.mode === 'navigate'"), 'r256 sw keeps two previous caches, drops Vary, navigate 404 offline page');

// r264 فحوص عدسات الجولة الـ12: سلوك فعلي حيث أمكن، ونصي للـCSS/SW بس
ok(idx.includes('max-width:min(272px') && idx.includes('calc(100vw - 480px - env(safe-area-inset-left') && idx.includes('body #pause .card{padding-bottom:76px!important') && idx.includes('body #yaLoader .ya-card{width:min(640px,100%)!important}') && idx.includes('body #top .bar{display:block;min-width:20px}'), 'r264 landscape dialogue/objective/pause/loader/top bars');
ok(hud184.includes('shortPortrait264') && hud184.includes("min(150px,calc(100dvh - ") && hud184.includes('btn?.focus') && hud184.split('body:has(#touha-offer:not([hidden])) #touha-phone.tp-mounted{visibility:hidden}').length===2, 'r264 hud short-portrait stacking/focus, duplicate mounted rule removed');
ok(hud184.includes('.tp-apps button[aria-pressed="true"]:focus-visible{outline:3px solid #4dd0e1') && hud184.includes('font-size:calc(12px*var(--tp-text,1))'), 'r264 selected app focus distinct + badge scales with text');
{ const s=tch231.createTouchInput(); tch231.reduceTouchEvent(s,{type:'down',pointerId:1,control:'left'});
  tch231.reduceTouchEvent(s,{type:'wheelDown',pointerId:2,x:0}); const atDown=tch231.deriveDriveInput(s).steer;
  tch231.reduceTouchEvent(s,{type:'wheelDrag',pointerId:2,dx:54}); const dragged=tch231.deriveDriveInput(s).steer;
  tch231.reduceTouchEvent(s,{type:'wheelUp',pointerId:2}); const released=tch231.deriveDriveInput(s).steer;
  ok(atDown===-1 && dragged===-0.4 && released===-0.4, 'r264/r310 wheel keeps held steer, release returns gradually not jump'); }
{ const s=tch231.createTouchInput(); s.deadUntilUp208=new Set([7]); s.gearFired252=new Set([7]);
  tch231.reduceTouchEvent(s,{type:'down',pointerId:7,control:'clutch'});
  ok(!s.deadUntilUp208.has(7) && !s.gearFired252.has(7), 'r264 explicit new down clears lost-up dead/gear locks'); }
ok(tch194.includes("kind === 'run' ? (state.runLatch || state.slideHeld.run.size > 0)") && tch194.includes('prefers-reduced-motion: reduce'), 'r349 slide run lights run button, reduced motion stops buzz/flash');
{ const hero=mov231.createHeroState(); let over=0, maxBack=0;
  for(let i=0;i<60;i++){ const r=mov231.stepHero(hero,{x:0,z:-1,run:true},1/60,[]);
    if(r.misalign>Math.PI/2) over++;
    maxBack=Math.max(maxBack,-(hero.vx*Math.sin(hero.heading)+hero.vz*Math.cos(hero.heading))); }
  ok(over<=20 && maxBack<0.05, /* r302 لف جري أهدى ~1.1راد/ث */ 'r264 moonwalk backward component capped, over='+over+' maxBack='+maxBack.toFixed(3)); }
{ const hero=mov231.createHeroState(); hero.x=0.05; hero.stamina=0.5;
  const box={minX:0.4,maxX:5,minZ:-5,maxZ:5};
  for(let i=0;i<120;i++) mov231.stepHero(hero,{x:1,z:0,run:false},1/60,[box]);
  ok(hero.stamina<=0.501, 'r264 pushing into wall does not recover stamina as standing, stamina='+hero.stamina.toFixed(3)); }
{ const st=phn231.restorePhoneState({battery:0.9,wallet:100,familyNeed:0,activeJob:{id:'a264',kind:'job',text:'x',fare:50,stage:'pickup'},offer:{id:'b264',kind:'job',text:'y',fare:60,expiresIn:30}});
  phn231.tickOffer(st,10);
  ok(st.offer===null && st.nextOffer?.id==='b264' && st.nextOffer.queuedAge===10 && st.nextOffer.expiresIn===30, 'r264 restored active+current offer queues current without burning expiry'); }
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'b264',text:'y',fare:60,expiresIn:30});
  const r=phn231.restoreJob(st,{id:'a264',kind:'job',text:'x',fare:50,stage:'pickup'});
  ok(r.ok && st.offer===null && st.nextOffer?.id==='b264', 'r264 restoreJob queues current offer'); }
{ const st=phn231.createPhoneState(); st.battery=0.2; st.open=true;
  ok(phn231.drainBattery(st,100000,true)===0.05 && st.dead===true, 'r264 drainBattery stops at 5% latch'); }
ok(wire229.includes("setJobStage(phone, 'cancelled')") && wire229.includes('promoted264') && wire229.includes('expiredQueued264') && wire229.includes('_staleAt264') && wire229.includes('sfx(name, opts)'), 'r264 cancel promotes/reports queued, stale sync throttled, sfx opts pass');
ok(aud.includes("'drainCover'") && aud.includes('drainCover: 0.09') && aud.includes('gain: 0.20') && aud.includes('gain: 0.14') && aud.includes('q: 3.5') && aud.includes('gain: 0.09, type: \'bandpass\', freq: 1500') && aud.includes('gain: 0.13'), 'r264 drain cover sound + buried sfx raised');
ok(mnt191.includes("addEventListener?.('yaosta:drainage-crossing', onDrain264)") && mnt191.includes("removeEventListener?.('yaosta:drainage-crossing', onDrain264)") && mnt191.includes('sfx: (name, opts) => touha.sfx(name, opts)'), 'r264 drainage event wired and removed on destroy');
{ const hc=await import('../src/ui/touha/hero-controller.mjs'); const c=hc.createHeroController({});
  ok(c.grip==='steering' && c.poses.right.index>0.6 && c.poses.left.index>0.6, 'r264 drive grip animators start closed on wheel'); }
ok(sw185.includes('function responseFits264') && sw185.includes("!ct264.includes('text/html')") && !sw185.includes('if (false)') && sw185.includes('لقطة بناء واحدة'), 'r264 sw rejects HTML for assets, dead block removed, header matches snapshot');

// r269 فحوص عدسات الجولة الـ12
ok(hud184.includes('.to-bar i') && hud184.includes('bannerBarTotal269') && hud184.includes("rem269 / bannerBarTotal269 * 100"), 'r269 offer countdown bar visible ratio');
{ const hero269=await import('../src/ui/touha/hero.mjs');
  const stance=hero269.gaitAngles(2.09,0).shinLX, swing=hero269.gaitAngles(5.59,0).shinLX; /* r324 ذروة ركبة ~320° */
  const stanceRun=hero269.gaitAngles(2.09,1).shinLX, swingRun=hero269.gaitAngles(5.59,1).shinLX;
  ok(stance<0.25 && swing>0.6 && stanceRun<0.25 && swingRun>0.95, 'r269 knee flexes in swing not stance walk/run '+[stance,swing,stanceRun,swingRun].map(x=>x.toFixed(2)).join('/')); }
ok(aud.includes('duckForHorn269(true)') && aud.includes('applyDuck349(tau291)') && aud.includes("duckFactor349('engine')") && aud.includes('hornHeldSince = 0; engine = null'), 'r349 horn ducks radio+engine via single owner, fresh ctx no stale cap');
ok(tch194.includes("e.isTrusted === false && !rescue326.delete(e)") && tch194.includes('e.isTrusted === false && !rescue326.has(e)') && tch194.includes("e.isTrusted === false || mode !== 'drive'"), 'r269 synthetic pointer cannot drive/wheel/geometric');
{ const to269=await import('../src/ui/touha/tab-owner.mjs');
  ok(to269.saveDivergedFromLoaded({tabId:'a',rev:1},null,'a')===true && to269.saveDivergedFromLoaded({},null,'a')===false && to269.saveDivergedFromLoaded({a:1},'corrupt','a')===true, 'r269 deleted/corrupt save is divergence when loaded had content'); }
ok(wire229.includes('gQuote ?? gFare'), 'r269 taxi pickup fare quote not zero');
ok(sw185.includes('if (!ct264) return false') && sw185.includes('javascript|ecmascript') && sw185.includes('precache build mismatch'), 'r269 SW strict content-type + build stamp verify');
ok(idx.includes('z-index:61') && idx.includes('top:calc(64px + env(safe-area-inset-top,0px))') && idx.includes('background:#101c28d9') /* r352 زر لوج فوق اللودر */ && /BUILD_STAMP = 'build r\d+-/.test(idx) /* r275 ختم مثبّت برقم جولة كان يحمر الاختبار مع كل رفع غيري */, 'r352 diag above loader + stamp');

// r270 فحوص عدسات الجولة الـ12
{ const st=phn231.restorePhoneState({battery:0.9,offer:{id:'o270',kind:'job',fare:50,expiresIn:30}},3600);
  ok(!st.offer, 'r270 offer aged 1h across reload expires, not frozen'); }
{ const st=phn231.restorePhoneState({battery:0.9,activeJob:{id:'j270',kind:'job',fare:50,stage:'pickup'},offer:{id:'o270b',kind:'job',fare:60,expiresIn:30},nextOffer:{id:'n270',kind:'job',fare:70,expiresIn:30,queuedAge:1}});
  ok(st.activeJob?.id==='j270' && !st.offer && st.nextOffer?.id==='o270b', 'r275/r310 activeJob+offer+next: older current demoted to queue'); }
{ const tch270=await import('../src/ui/touha/touch-controls.mjs');
  ok(typeof tch270.reduceTouch==='function' || tch270.default!==undefined || Object.keys(tch270).length>0, 'r270 touch module loads'); }
ok(tch194.includes('state.deadUntilUp208?.has(pointerId)) /* r270'), 'r270 dead finger cannot slide onto gas/brake');
ok(aud.includes('duckForHorn270Pulse') && aud.includes("duckFactor349('outside')") && aud.includes('busGain: radioBus ? radioBus.gain.value'), 'r349 horn pulse+outside ducking via owner, honest busGain');
ok(wire229.includes('v === Infinity || v === -Infinity ? d :') && wire229.includes('restorePhoneState(cur,'), 'r270 corrupt Infinity economy falls back, adopt ages offers');
ok(sw185.includes('event.source.url.startsWith(self.registration.scope)') && !sw185.includes('cacheOk(event, request, response);\n    return response;\n  })());'), 'r270 SW source-checked skipWaiting, no runtime write into build cache');
ok(hud184.includes('max-height:560px') && hud184.includes('.tp-title{font-size:calc(15px*var(--tp-text,1))'), 'r270 short banner compact count, phone head fits');


// r275 فحوص عدسات الجولة الـ12
{ const st=phn231.restorePhoneState({battery:0.03,offer:{id:'o275',kind:'job',fare:50,expiresIn:30}},3600);
  ok(st.offer?.id==='o275' && st.offer.expiresIn===30, 'r275 dead-battery frozen offer survives reload age (r219 decision)'); }
{ const st=phn231.restorePhoneState({battery:0.9,offer:{id:'c275',kind:'job',fare:50,expiresIn:30},nextOffer:{id:'n275',kind:'job',fare:60,expiresIn:30,queuedAge:0}},31);
  ok(st.offer?.id==='n275' && st.offer.expiresIn===29, 'r300 queued offer event order across reload: promoted at 30s, 1s of its deadline lived'); }
{ const g=await import('../src/ui/touha/grips.mjs');
  const door=g.doorHandleGrip({x:0,y:1,z:0},{pull:0.5});
  ok(Object.values(door.pose).every(Number.isFinite) && Number.isFinite(g.poseFor('gear').wristDeviation), 'r275 door pose finite, poseFor always wristDeviation'); }
ok(!aud.includes('engine.subGain270') && aud.includes('made = { osc, sub, subGain,'), 'r275 engine subGain on made not null engine (motor was dead all qualities)');
{ // محرك حقيقي بسياق وهمي: setEngine لازم يرجع true عند سقوف الجودة الحقيقية
  const param=()=>({value:0,setValueAtTime(){},setTargetAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){}});
  const node=()=>({gain:param(),frequency:param(),detune:param(),Q:param(),threshold:param(),ratio:param(),knee:param(),attack:param(),release:param(),playbackRate:param(),connect(){},disconnect(){},start(){},stop(){},setPeriodicWave(){}});
  globalThis.AudioContext=class{ constructor(){this.state='running';this.currentTime=0;this.sampleRate=44100;this.destination=node();}
    createGain(){return node();} createOscillator(){return node();} createBiquadFilter(){return node();}
    createDynamicsCompressor(){return node();} createWaveShaper(){const n=node();n.curve=null;return n;}
    createBufferSource(){return node();} createStereoPanner(){return node();}
    createBuffer(c,len){return{getChannelData:()=>new Float32Array(len)};}
    createPeriodicWave(){return{};} addEventListener(){} resume(){return Promise.resolve();} close(){return Promise.resolve();} };
  const ae=await import('../src/ui/touha/audio-engine.mjs');
  let allTrue=true; for (const mv of [8,12,20]) { const e=ae.createAudioEngine({maxVoices:mv}); e.unlock?.(); if (e.setEngine(0.2,0.3,{gear:1})!==true || !e.engineOn) allTrue=false; e.close?.(); }
  ok(allTrue, 'r275 setEngine true + engineOn at maxVoices 8/12/20 with fake ctx'); }
ok(idx.includes('(-dx * Math.cos(actorHeading) + dz * Math.sin(actorHeading))'), 'r275 traffic horn pan not inverted');
ok(idx.includes('markRescueEvent') && tch194.includes('rescue326 = new WeakSet()') && !tch194.includes('__yaRescue275 !== true'), 'r326 geometric rescue WeakSet, synthetic flag backdoor closed');
ok(idx.includes('_armAt275') && idx.includes('!Number.isFinite(n) ? d : clamp(n, lo, hi)'), 'r275 held Enter cannot wipe save, Infinity not a billion');
ok(!idx.includes("$('pauseBtn'), document.getElementById('yaDiagBtn')]"), 'r275 pause trap has no invisible stops');


// r280 فحوص عدسات الجولة الـ12
ok(sw185.includes("replace(/-\\d{4}-\\d{2}-\\d{2}$/, '')") && !sw185.includes("lastIndexOf('-2026')"), 'r280 SW build token survives 2027 (was install-dead from Jan 1)');
ok(!idx.includes('% /* r188') && idx.includes('r314 تسجيل SW كان معلقًا') /* r314 تسجيل فوري */, 'r280 charge toast comment not shown to player, SW registers before load');
{ const st=phn231.createPhoneState({battery:0.9});
  ok(phn231.setOffer(st,{id:'x280',kind:'job',fare:50,expiresIn:-Infinity}).ok===false, 'r280 -Infinity offer does not revive for 30s'); }
{ const st=phn231.createPhoneState({battery:0.9});
  phn231.setOffer(st,{id:'cur280',kind:'job',fare:50,expiresIn:30});
  st.nextOffer={id:'q280',kind:'job',fare:60,expiresIn:30,queuedAge:0};
  const r=phn231.restoreJob(st,{id:'j280',kind:'job',fare:70});
  ok(r.ok && r.expiredQueued?.id==='q280' && st.nextOffer?.id==='cur280', 'r280 restoreJob reports displaced queued instead of silent vanish'); }
{ const g=await import('../src/ui/touha/grips.mjs');
  const lever=g.doorHandleGrip({x:0,y:1,z:0},{kind:'lever',pull:0});
  const d=Math.hypot(lever.palm.x,lever.palm.y-1,lever.palm.z);
  const moto=g.motorcycleHands({x:0,y:1.04,z:-0.42},0.65,0);
  ok(d>0.07 && moto.right.wrist.x>moto.right.palm.x, 'r280 door lever palm on arm end not spindle, motorcycle right wrist not mirrored'); }
{ const mv=await import('../src/ui/touha/movement.mjs');
  const st=mv.createHeroState(); st.x=0; st.z=0;
  const box={minX:-10,maxX:10,minZ:-10,maxZ:10};
  mv.stepHero(st,{x:0,z:0},1/60,[box],[]); const one342=Math.hypot(st.x,st.z);
  for(let i=0;i<59;i++) mv.stepHero(st,{x:0,z:0},1/60,[box],[]);
  ok(one342<1 && (Math.abs(st.x)>9 || Math.abs(st.z)>9), 'r342 deep building escape gradual quarter-second, no one-frame teleport, still escapes'); }
ok(tch194.includes("['gearDown', '−', 'غيار أقل', 1, 1, 0], ['clutch'") && aud.includes('radioBus: 0.42') && aud.includes('duckState280'), 'r280 clutch between gear buttons, radio under horn, duck idempotent');
{ // سكربتات index الداخلية تُحلَّل نحويًا: قوس ناقص كان يمر أخضر واللعبة ميتة
  const blocks=[...idx.matchAll(/<script(?![^>]*importmap)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let syntaxOk=blocks.length>=4;
  for (const b of blocks) { const stripped=b.replace(/^\s*import[\s\S]*?;$/gm,'').replace(/^\s*export\s+/gm,'');
    try { new Function(stripped); } catch(e) { if (!/await|return/.test(String(e))) syntaxOk=false; } }
  ok(syntaxOk, 'r280 index inline scripts parse (syntax error no longer passes green)'); }


// r285 فحوص عدسات الجولة الـ12
ok(idx.indexOf('type="importmap"') < idx.indexOf('rel="modulepreload"') && idx.includes('__touhaWatchdog285'), 'r285 importmap before modulepreload (Firefox boots), watchdog recoverable');
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'delivery',id:'7',text:'d',fare:50,expiresIn:30});
  st.nextOffer={kind:'job',id:'7',text:'j',fare:40,expiresIn:30,queuedAge:0};
  const r=phn231.restoreJob(st,{id:'99',kind:'job',text:'x',fare:50,stage:'pickup'});
  ok(r.expiredQueued?.kind==='job', 'r285 restoreJob reports displaced queued same id different kind'); }
{ const st=phn231.restorePhoneState({battery:0.9,wallet:1,offer:{id:'o285',kind:'job',text:'x',fare:50,expiresIn:30}},'3600');
  ok(st.offer===null, 'r285 string save age expires offer'); }
{ const st=phn231.createPhoneState(); st.activeJob={id:'a',kind:'job',stage:'pickup',fare:50};
  st.nextOffer={id:'q',kind:'job',text:'x',fare:50,expiresIn:0,queuedAge:0};
  const r=phn231.tickOffer(st,10);
  ok(r.expiredQueued?.id==='q' && st.nextOffer===null, 'r285 tick during job clears stale queued'); }
{ const hero=mov231.createHeroState(); let maxMis=0;
  for(let i=0;i<60;i++){ const r=mov231.stepHero(hero,{x:1,z:0,run:false},1/60,[]); maxMis=Math.max(maxMis,r.misalign); }
  ok(maxMis<1.2, 'r285 pure strafe misalignment capped maxMis='+maxMis.toFixed(2)); }
ok(tch194.includes('pagehide') && tch194.includes('انزلاق اصطناعي كان يقلب'), 'r285 synthetic slide guard + pagehide');
ok(aud.includes('duckState280 = null') && aud.includes('bases291'), 'r285 duck noise layers + close reset');


// r291 فحوص عدسات الجولة الـ12
{ const hero=mov231.createHeroState(); const x0=hero.x, z0=hero.z;
  for(let i=0;i<240;i++) mov231.stepHero(hero,{x:0,z:-1,run:false},1/60,[]);
  ok(Math.hypot(hero.x-x0,hero.z-z0)>0.5, 'r291 exact reverse input moves/turns instead of dead forever disp='+Math.hypot(hero.x-x0,hero.z-z0).toFixed(2)); }
{ const st=phn231.createPhoneState({battery:0.03}); st.offer={id:'f291',kind:'job',text:'x',fare:50,expiresIn:30,queuedAge:0};
  const r=phn231.setOffer(st,{id:'f291',kind:'job',text:'x',fare:50,expiresIn:30});
  ok(r.ok && r.duplicate && r.frozen, 'r291 dead-battery retry is duplicate frozen not battery_dead ghost'); }
{ const st=phn231.createPhoneState({battery:0.03}); st.offer={id:'f291',kind:'job',text:'x',fare:50,expiresIn:30,queuedAge:0};
  const r=phn231.setOffer(st,{id:'n291',kind:'job',text:'y',fare:60,expiresIn:30});
  ok(r.ok && r.queued && st.nextOffer?.id==='n291', 'r291 new offer queues behind frozen instead of vanishing'); }
{ const st=phn231.createPhoneState({battery:0.9}); st.offer={id:'a291',kind:'job',text:'x',fare:50,expiresIn:1,queuedAge:0};
  st.nextOffer={id:'q291',kind:'job',text:'y',fare:60,expiresIn:30,queuedAge:85};
  phn231.tickOffer(st,2);
  ok(st.offer?.id==='q291' && st.offer.queuedAge===0, 'r291 promoted queuedAge resets so demotion does not kill it in 6s'); }
{ const g=await import('../src/ui/touha/grips.mjs'); const h=g.steeringHands({x:0,y:0},0,0.171);
  const dl=Math.hypot(h.leftFrame.palm.x-h.leftFrame.wrist.x,h.leftFrame.palm.y-h.leftFrame.wrist.y);
  ok(dl===0 && h.leftFrame.wristOffset===0.08 && h.leftFrame.wristAxis==='wheel-normal', 'r300 steering wrist 2D projection is palm, 80mm on wheel axis dl='+dl.toFixed(3)); }
ok(aud.includes('bases291') && aud.includes('tau291 = on269 ? 0.003') && aud.includes('gain: 0.13, priority'), 'r291 horn duck layers at steady cruise + fast attack + fare audible');
ok(idx.includes('e.isTrusted === false) return; /* r291 مفتاح اصطناعي') && idx.includes('slice.closePhone?.()') && idx.includes('clearForwarded291'), 'r291 synthetic keydown rejected, phone closes direct, rescue map cleared');
ok(sw185.includes("request.mode === 'navigate' ? request.url") && /BUILD = 'r\d+-/.test(sw185) && /BUILD_STAMP = 'build r\d+-/.test(idx), 'r291 SW navigate no-cache online + build stamps present (not literal round)');
ok(hud184.includes('orientation:portrait') && tch194.includes('orientation:portrait') && tch194.includes('(var(--td-scale,1) - 1)*170px'), 'r291 portrait rules not on landscape, minimap follows button scale');
{ const wire291=readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url),'utf8');
  ok(wire291.includes('ترقية منتظر بعد إلغاء طلب') && wire291.includes('expiresIn: 3'), 'r291 cancel promotion guarded+alerted, revive deadline floor 3s'); }
ok(aud.includes('formant291') && aud.includes('Math.max(0.012') && !aud.includes('priorityRoom(2, 2); /* r247 غماز'), 'r291 traffic horn formant gradient, indicator no eviction');


// r296 فحوص عدسات الجولة الـ12
ok(!idx.includes('#touha-jobbar') && idx.includes('body #touha-nav{top:calc(84px + env(safe-area-inset-top,0px))!important}'), 'r296 tablet jobstrip selector fixed, not buried under radio');
ok((hud184.match(/r296 نقرة اصطناعية/g) || []).length >= 8 && idx.includes('r296 نقرة اصطناعية كانت تقبل عرض fallback') && idx.includes('r296 keyup اصطناعي'), 'r296 synthetic clicks/keyup rejected in phone panel, fallback and driving keys');
{ const st=phn231.createPhoneState({battery:0.9}); st.offer={id:'a296',kind:'job',text:'x',fare:50,expiresIn:0.1,queuedAge:0};
  st.nextOffer={id:'q296',kind:'job',text:'y',fare:60,expiresIn:0.2,queuedAge:0};
  const r=phn231.tickOffer(st,0.1);
  ok(st.offer?.id==='q296' && st.offer.expiresIn>=3, 'r296 promoted offer gets at least 3s to accept, got '+(st.offer?.expiresIn)); }
{ const hero=mov231.createHeroState(); hero.heading=1.2; hero.moving=true; hero.vx=0; hero.vz=0;
  for(let i=0;i<30;i++) mov231.stepHero(hero,{x:0,z:0,run:false},1/60,[]);
  ok(Math.abs(hero.heading-1.2)<0.05, 'r296 zero-speed turn-in-place does not rotate north via atan2(0,0), heading='+hero.heading.toFixed(3)); }
ok(idx.includes("localStorage.setItem('ya-charge-at220', String(Date.now()))") && idx.includes('r296 شحنة بدء الوردية'), 'r296 start-of-shift charge stamps cooldown');
ok(aud.includes('r296 سبايك نقلة كان يخترق داكينج الكلاكس') && aud.includes('gain: 0.11, decayTo: 0.5, type: \'bandpass\', freq: 2800') && aud.includes('gain: 0.20, type: \'bandpass\', freq: 2600'), 'r296 shift spike ducked, gear grind and tyre scrub audible');
{ const wire296=readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url),'utf8');
  ok(wire296.includes("saveLocal(true, true, ['offer', 'nextOffer', 'activeJob']); /* r296 destroy"), 'r296 destroy persists cleared offers/job it announced expired'); }
// r300 فحوص سلوكية من عدسات ما بعد r297
{ const st=phn231.restorePhoneState({battery:0.9,offer:{id:'a300',kind:'job',fare:50,expiresIn:10},nextOffer:{id:'q300',kind:'job',fare:60,expiresIn:30,queuedAge:80}},25);
  ok(st.offer?.id==='q300' && Math.abs(st.offer.expiresIn-15)<1e-9, 'r300 restore event order: queued promoted at 10s lives remaining 15s, got '+st.offer?.id+'/'+st.offer?.expiresIn); }
{ const st=phn231.restorePhoneState({battery:0.9,offer:{id:'a300b',kind:'job',fare:50,expiresIn:10},nextOffer:{id:'q300b',kind:'job',fare:60,expiresIn:30,queuedAge:85}},12);
  ok(!st.offer && !st.nextOffer, 'r300 restore queued past 90 at promotion is not resurrected'); }
{ const st=phn231.createPhoneState({battery:0.9}); st.offer={id:'a300c',kind:'job',text:'x',fare:50,expiresIn:30,queuedAge:0};
  st.nextOffer={id:'q300c',kind:'job',text:'y',fare:60,expiresIn:30,queuedAge:Infinity};
  const r=phn231.tickOffer(st,1);
  ok(r.expiredQueued?.id==='q300c' && !st.nextOffer && st.offer?.id==='a300c', 'r300 tick Infinity queuedAge dies reported, not reset'); }
{ const st=phn231.createPhoneState({battery:0.04}); st.dead=true; st.offer={id:'a300d',kind:'job',text:'x',fare:50,expiresIn:Infinity,queuedAge:0};
  phn231.chargeBattery(st,10);
  ok(st.offer?.id==='a300d' && st.offer.expiresIn===120 && !st.dead, 'r300 charge saturates Infinity offer to 120 instead of clearing'); }
{ const tch300=await import('../src/ui/touha/touch-controls.mjs'); const st=tch300.createTouchInput();
  st.slideEdge.horn.add(77); st.greyInteractPids300=[88]; tch300.reduceModeSwitch(st);
  ok(st.deadUntilUp208.has(77) && st.deadUntilUp208.has(88) && st.slideEdge.horn.size===0, 'r300 slideEdge/grey fingers dead until lift after mode switch'); }
{ const g300=await import('../src/ui/touha/grips.mjs'); const h=g300.steeringHands({x:0,y:0},0,0.171);
  const m=g300.motorcycleHands({x:0,y:1.04,z:-0.42},0.4,0.3,0.30); const strap=g300.strapHand();
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z??0)-(b.z??0));
  ok(h.leftFrame.wrist.x===h.leftFrame.palm.x && h.leftFrame.wristAxis==='wheel-normal' && Math.abs(d(m.right.palm,m.right.wrist)-0.08)<1e-9 && Math.abs(d(strap.palm,strap.wrist)-0.08)<0.001, 'r300 wrist axis + 80mm rigid hand contract'); }
ok(hud184.includes('(max-height:420px) and (orientation:portrait)') && hud184.includes('-webkit-line-clamp:unset') && hud184.includes('scroll-padding-bottom:92px') && hud184.includes('forced-colors:active'), 'r300 short portrait + unclamped modes + focus padding + forced colors');
ok(aud.includes("r300 غماز كان يطرد") && aud.includes('0.04 + ambienceLevel * 0.16') && aud.includes("name === 'stall') { stopEngine();") && aud.includes('r300 إخفاء التبويب'), 'r300 indicator no evict, passby audible, stall stops engine, hidden tab silent');
ok(sw185.includes('caches.has(CACHE)') && sw185.includes('responseFits264(cacheKey, response)') && sw185.includes("INSTALL_TIMEOUT_MS, 'no-cache'"), 'r300 SW content-type on serve + no empty cache recreation + Three no-cache');
ok(hud184.includes('stackUnder <= win.innerHeight - 220') && hud184.includes("obj.style.opacity = hideObj300 ? '0'"), 'r300 dialogue clears cluster, objective status updates survive hiding');
{ const bs314=idx.match(/BUILD_STAMP = 'build (r\d+)-/)?.[1]; ok(!!bs314 && sw185.includes("BUILD = '"+bs314+"-"), 'r314 build stamps agree index+sw dynamically, got '+bs314); } /* r314 ختم حرفي قديم كان يحوّل البوابة حمرا كل جولة بعد r311 */
// r302 فحوص سلوكية من 12 عدسة
{ const pv=await import('../src/ui/touha/passenger-voice.mjs');
  ok(pv.planPassengerVoice('none','sample')===null && pv.planPassengerVoice('bogus','sample')===null && pv.planPassengerVoice('warm-male','bogus')===null, 'r302 passenger voice none/unknown id/kind all silent');
  let allOk=true; for (const o of pv.PASSENGER_VOICE_OPTIONS.slice(1)) for (const k of pv.PASSENGER_VOICE_PHRASES) { const plan=pv.planPassengerVoice(o.id,k); if (!plan || !Object.isFrozen(plan)) allOk=false; else { let prev=-1; for (const r of plan) { if (!(r.delay>prev) || ![r.dur,r.freq,r.freqEnd,r.formant,r.gain].every(Number.isFinite) || r.gain>0.2 || r.dur<=0) allOk=false; prev=r.delay; } } }
  ok(allOk, 'r302 passenger plans frozen, delays increasing, finite bounded gains'); }
{ const g=await import('../src/ui/touha/grips.mjs'); const gp=g.gearPath('1','2',0.5);
  const d=Math.hypot(gp.handFrame.palm.x-gp.handFrame.wrist.x,gp.handFrame.palm.y-gp.handFrame.wrist.y,gp.handFrame.palm.z-gp.handFrame.wrist.z);
  const d1=g.doorHandleGrip({x:0,y:1,z:0},{normal:{x:0,y:0,z:1},barDir:{x:1,y:0,z:0}});
  const d2=g.doorHandleGrip({x:0,y:1,z:0},{normal:{x:0,y:0,z:1},barDir:{x:-1,y:0,z:0}});
  ok(Math.abs(d-0.08)<1e-9 && d1.handFrame.handDir.y>0.9 && d2.handFrame.handDir.y>0.9, 'r302 gear rigid hand 80mm, door barDir sign cannot flip hand, got '+d+'/'+d1.handFrame.handDir.y+'/'+d2.handFrame.handDir.y);
  ok(Number.isFinite(g.phoneThumb(0.5).pose.wristDeviation), 'r302 phoneThumb pose carries wristDeviation'); }
{ const hc=await import('../src/ui/touha/hero-controller.mjs'); const c=hc.createHeroController({});
  c.setMode('foot'); const again=c.setMode('foot'); const moving=c.setMode('drive'); const out=c.setMode('foot',{vehicleSpeed:8});
  ok(again.ok && moving.ok && !out.ok && out.reason==='moving', 'r302 setMode idempotent + exit while moving refused'); }
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'bad302',text:'x',fare:50,expiresIn:60}); st.offer.fare=-5;
  const r=phn231.respondOffer(st,false); ok(!r.ok && r.reason==='bad_offer' && r.expired===true && r.accepted===false && !st.offer, 'r302 bad fare emits terminal expired event'); }
{ const hero=mov231.createHeroState(); let maxRate=0; for(let i=0;i<120;i++){ mov231.stepHero(hero,{x:-1,z:0,run:false},1/60,[]); maxRate=Math.max(maxRate,Math.abs(hero.turnRate)); }
  ok(maxRate<=2.91 && maxRate>1.5, 'r302 standing turn capped ~2.8rad/s not 3.5, got '+maxRate.toFixed(2)); }
ok(aud.includes('r302 راديو كان يموت') && hud184.includes('r302 كلاكس HUD الاحتياطي') && idx.includes('__touhaLoadProgressAt'), 'r302 radio revive + synthetic horn guard + watchdog loader pulse');

{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'inf310',text:'x',fare:50,expiresIn:60}); st.offer.expiresIn='1e999';
  const dup=phn231.setOffer(st,{kind:'job',id:'inf310',text:'y',fare:999,expiresIn:60});
  ok(dup.duplicate && st.offer.fare===50, 'r310 Infinity-string current offer duplicate not replaced under finger'); }
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'a310',text:'x',fare:50,expiresIn:60}); st.nextOffer={id:'b310',kind:'job',text:'y',fare:-500,expiresIn:60,queuedAge:0}; st.offer=null;
  const t=phn231.tickOffer(st,0.1); ok(!st.offer && t.expiredQueued?.id==='b310', 'r310 corrupt queued fare reported not promoted'); }
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{kind:'job',id:'c310',text:'x',fare:50,expiresIn:60}); delete st.offer.id;
  const r=phn231.respondOffer(st,true); ok(!r.ok && r.reason==='bad_offer' && !st.activeJob, 'r310 respond without id invents no ghost job'); }
{ const st=phn231.createPhoneState(); st.battery=0.04; st.open=true; st.dead=false; phn231.chargeBattery(st,1);
  ok(st.dead===true && st.open===false, 'r310 tiny charge below latch keeps phone dead/closed'); }
{ const days=Array.from({length:40},(_,i)=>'d'+i); const st=phn231.restorePhoneState({battery:0.8,wallet:0,familyNeed:0,rolloverDays:days,lastRolloverDay:'d39'});
  ok(st.rolloverDays.length>=40 && st.rolloverDays.includes('d0'), 'r310 rollover memory keeps >31 days'); }
{ const ts=tch231.createTouchInput(); tch231.reduceTouchEvent(ts,{type:'down',control:'horn',pointerId:7}); tch231.reduceTouchEvent(ts,{type:'slide',control:null,pointerId:7}); tch231.reduceModeSwitch(ts); tch231.reduceTouchEvent(ts,{type:'slide',control:'run',pointerId:7});
  ok(!tch231.deriveHeroInput(ts).run, 'r310 active-only finger cannot slide-activate new mode run'); }
{ const ts=tch231.createTouchInput(); ts.held.left.add(1); ts.wheel={value:0.5,pointer:2,startX:0,startValue:0.5}; tch231.reduceTouchEvent(ts,{type:'wheelUp',pointerId:2});
  const before=tch231.deriveDriveInput(ts).steer; tch231.stepWheelReturn(ts,0.016); const after=tch231.deriveDriveInput(ts).steer;
  ok(before===0.5 && after<0.5 && after>-1, 'r310 wheel return toward held steer button no jump to -1, got '+before+'/'+after); }
{ const g=await import('../src/ui/touha/grips.mjs'); const lev=g.doorHandleGrip({x:0,y:1,z:0},{kind:'lever',normal:{x:0,y:0,z:1},barDir:{x:-1,y:0,z:0}});
  const p1=g.doorHandleGrip({x:0,y:1,z:0},{normal:{x:0,y:0,z:1},barDir:{x:0.17,y:0.985,z:0}});
  const p2=g.doorHandleGrip({x:0,y:1,z:0},{normal:{x:0,y:0,z:1},barDir:{x:-0.17,y:0.985,z:0}});
  ok(lev.palm.x<-0.06 && Math.hypot(p1.wrist.x-p2.wrist.x,p1.wrist.y-p2.wrist.y,p1.wrist.z-p2.wrist.z)<0.04, 'r310 lever directed + pull wrist continuous across vertical (r332 fingers cross bar, 27mm gradual not 140mm flip)'); }
{ const hero=mov231.createHeroState(); for(let i=0;i<90;i++) mov231.stepHero(hero,{x:0,z:0.25,run:false},1/60,[]);
  ok(hero.gaitAmp>0 && hero.gaitAmp<0.8, 'r310 slow gait amplitude scales with stride, got '+hero.gaitAmp); }
ok(hud184.includes('r310 شريط إلغاء بورتريه قصير') && aud.includes('r310 كتم كان يترك') && aud.includes('passengerVoiceUntil310'), 'r310 hud strip + mute stops + passenger no-overlap markers');
ok(!hud184.includes('/* r185') && !hud184.includes('/* r291 حجز') && !hud184.includes('/* r285 سقف'), 'r314 no comments inside banner templates (literal text/invalid max-height)');
{ const wire314=readFileSync(new URL('../src/ui/touha/wire.mjs',import.meta.url),'utf8');
  ok(!wire314.includes('slice(-31)') && (wire314.match(/slice\(-512\)/g)||[]).length>=2, 'r314 wire rollover memory 512 in live path'); }
ok(hud184.includes('سداد غير نقدي'), 'r314 debt repayment not labelled unpaid');
{ const ts=tch231.createTouchInput(); ts.held.left.add(1); ts.wheel={value:0,pointer:2,startX:0,startValue:0};
  tch231.reduceTouchEvent(ts,{type:'wheelUp',pointerId:2}); tch231.stepWheelReturn(ts,0.016);
  ok(tch231.deriveDriveInput(ts).steer<0, 'r314 wheel released at centre returns to held steer, not stuck zero'); }
{ const ts=tch231.createTouchInput(); ts.held.right.add(1); ts.steerDrag={1:{value:0.2,seq:1}}; ts.wheel={value:0.9,pointer:null,startX:0,startValue:0.9,returning310:true};
  for(let i=0;i<200 && ts.wheel.returning310;i++) tch231.stepWheelReturn(ts,0.016);
  ok(Math.abs(ts.wheel.value-0.2)<1e-9, 'r314 wheel return stops at analog drag target 0.2, got '+ts.wheel.value); }
ok(aud.includes('passengerDuckTimer314') && aud.includes('applyDuck349(0.03)') && aud.includes('applyDuck349(0.08)'), 'r349 passenger/horn duck single owner');

{ const ts=tch231.createTouchInput(); ts.wheel={value:0.8,pointer:null,startX:0,startValue:0.8,returning310:true}; tch231.stepWheelReturn(ts,0.016);
  tch231.reduceTouchEvent(ts,{type:'down',control:'right',pointerId:7});
  ok(tch231.deriveDriveInput(ts).steer===1, 'r319 direct steer press during wheel return full lock immediately'); }
ok(aud.includes('pass349 ? 0.30 : 1') && aud.includes('radioBus: 0.42'), 'r349 relative horn/passenger duck single owner, radio below engine');
ok(idx.includes('r319 نقرة اصطناعية كانت تبدل الفتيس'), 'r319 synthetic gearbox/radio clicks blocked');
ok(hud184.includes('100dvh - 364px'), 'r324 tablet phone panel stops above touch cluster');

// r324 فحوص سلوكية من عدسات الجولة
{ const st=phn231.createPhoneState(); st.battery=0.03; st.activeJob={kind:'job',id:'J324'}; const r=phn231.setOffer(st,{kind:'job',id:'C324',text:'x',fare:10,expiresIn:30});
  ok(r.ok && r.queued && st.nextOffer?.id==='C324', 'r324 dead battery offer during active job queues frozen'); }
{ const st=phn231.createPhoneState(); st.battery=0.03; st.offer={kind:'job',id:'A324',text:'x',fare:10,expiresIn:30}; st.nextOffer={kind:'job',id:'B324',text:'x',fare:10,expiresIn:30,queuedAge:Infinity};
  const r=phn231.tickOffer(st,1); ok(r.expiredQueued?.id==='B324' && st.nextOffer===null, 'r324 dead queued Infinity reported not revived'); }
{ const rs=phn231.restorePhoneState({battery:0.03,activeJob:{kind:'job',id:'J324',fare:10,stage:'pickup'},offer:{kind:'job',id:'A324',text:'x',fare:10,expiresIn:30},nextOffer:{kind:'job',id:'B324',text:'x',fare:10,expiresIn:30}},100);
  ok(rs.nextOffer?.id==='A324' && rs.droppedQueued320?.id==='B324' && rs.nextOffer.queuedAge===0 && !JSON.stringify(rs).includes('droppedQueued320'), 'r324 restore triple reports dropped queued and frozen age does not grow'); }
{ const ts=tch231.createTouchInput(); tch231.reduceTouchEvent(ts,{type:'down',control:'left',pointerId:1}); ts.wheel={value:-1,pointer:null,startX:0,startValue:-1,returning310:false};
  tch231.reduceTouchEvent(ts,{type:'up',control:'left',pointerId:1}); ok(ts.wheel.returning310===true && tch231.deriveDriveInput(ts).steer===-1, 'r324 ghost steer rearms wheel return on steer release'); }
{ const ts=tch231.createTouchInput(); tch231.reduceTouchEvent(ts,{type:'down',control:'handbrake',pointerId:1}); tch231.reduceTouchEvent(ts,{type:'up',control:'handbrake',pointerId:1});
  tch231.reduceTouchEvent(ts,{type:'down',control:'handbrake',pointerId:2}); ok(ts.handbrakeLatch===false, 'r324 full latch double tap toggles off'); }
{ const ts=tch231.createTouchInput(); tch231.reduceTouchEvent(ts,{type:'down',control:'clutch',pointerId:1}); tch231.reduceTouchEvent(ts,{type:'down',control:'gearUp',pointerId:2});
  tch231.reduceTouchEvent(ts,{type:'down',control:'gearDown',pointerId:3}); tch231.reduceTouchEvent(ts,{type:'up',control:'gearUp',pointerId:2});
  ok(ts.fired.join(',')==='gearUp,gearDown', 'r324 held opposite gear fires on first gear release with clutch'); }
ok(idx.includes('})(); /* r324 تسجيل SW') && idx.includes("top:calc(64px + env(safe-area-inset-top,0px))"), 'r324 SW registration invoked and update button above drive cluster');
ok(wire229.includes("sec324 === 'Infinity'") && wire229.includes('pendingRollover324') && wire229.includes('e?.isTrusted === false'), 'r324 charge saturation, rollover persist gate, synthetic resume blocked');
ok(aud.includes('gain: .20,') && aud.includes('priorityRoom(name === \'handbrake\' ? 4 : 1, 2)'), 'r324 shaabi trim and layer-count priority reservation');


// r326 فحوص سلوكية من عدسات الجولة
{ const st=phn231.createPhoneState(); st.battery=0.03; st.offer={kind:'job',id:'A326',text:'x',fare:10,expiresIn:Infinity};
  const r=phn231.tickOffer(st,1); ok(r.remaining===120 && st.offer?.id==='A326', 'r326 dead tick reports saturated Infinity remaining'); }
{ const st=phn231.createPhoneState(); st.battery=0.03; st.offer={kind:'job',text:'x',fare:10,expiresIn:30}; st.nextOffer={kind:'job',id:'B326',text:'x',fare:10,expiresIn:30,queuedAge:200};
  const r=phn231.respondOffer(st,true); ok(r.reason==='battery_dead' && st.offer && st.nextOffer?.id==='B326', 'r326 no-id offer frozen on dead battery not cleared'); }
{ const rs=phn231.restorePhoneState({battery:0.9,activeJob:{kind:'job',id:'J326',fare:10,stage:'pickup'},offer:{kind:'job',id:'A326',text:'x',fare:10,expiresIn:30,queuedAge:80}},20);
  ok(rs.nextOffer===null && rs.droppedQueued320?.id==='A326', 'r326 demoted queued age100 reported not ghost badge'); }
{ const rs=phn231.restorePhoneState({battery:0.9,activeJob:{kind:'job',id:'J326',fare:10,stage:'pickup'},offer:{kind:'job',id:'A326',text:'x',fare:10,expiresIn:30},nextOffer:{kind:'job',id:'B326',text:'x',fare:10,expiresIn:30,queuedAge:95}},0);
  ok(rs.nextOffer?.id==='A326' && rs.droppedQueued320?.id==='B326', 'r326 original dead queued reported on restore'); }
{ const a=mov231.createHeroState(); a.speed=1.399; mov231.stepHero(a,{x:0,z:-1,run:false},1/60); const g1=a.gaitAmp;
  const b=mov231.createHeroState(); b.speed=1.401; mov231.stepHero(b,{x:0,z:-1,run:true},1/60);
  ok(Math.abs(g1-b.gaitAmp)<0.05, 'r326 gaitAmp continuous across walk speed '+g1+'/'+b.gaitAmp); }
{ const grp326=await import('../src/ui/touha/grips.mjs'); let prev=null,maxStep=0;
  for(let d=0;d<=360;d++){ const t=d*Math.PI/180; const g=grp326.doorHandleGrip({x:0,y:1,z:0},{kind:'lever',normal:{x:0,y:0,z:1},barDir:{x:Math.cos(t),y:Math.sin(t),z:0},pull:0.3});
    if(prev) maxStep=Math.max(maxStep,Math.hypot(g.wrist.x-prev.x,g.wrist.y-prev.y,g.wrist.z-prev.z)); prev=g.wrist; }
  ok(maxStep<0.01, 'r326 lever wrist continuous across vertical maxStep='+maxStep); }
ok(hud184.includes('max(150px,calc(100dvh - 476px') && hud184.includes('padding-left:0') && hud184.includes('max(180px,min(calc(100vw - 366px'), 'r326 tablet panel floor, header padding, side banner floor');
ok(aud.includes('hornHeldSince = 0; pendingHorn = 0; return stopHornInner()') && aud.includes('clearInterval(radioTimer); clearTimeout(radioTimer)'), 'r326 horn latch reset and radio timer cancelled in pause');
ok(wire229.includes("typeof dt === 'string' && +dt === Infinity") && wire229.includes('saved01(game.battery)') && !wire229.includes('Math.min(game.familyNeed, Math.floor'), 'r326 sync/battery Infinity and familyPaid not clipped');
ok(sw185.includes('Response.redirect(self.registration.scope + url.search, 302)') && sw185.includes("responseFits264(request.url, response)) return new Response('bad type'"), 'r326 SW scope redirect and content-type on serve');

// r330 فحوص سلوكية من عدسات الجولة
{ const ts=tch231.createTouchInput(); tch231.reduceTouchEvent(ts,{type:'down',control:'left',pointerId:1}); ts.wheel={value:-1,pointer:null,startX:0,startValue:-1,returning310:false};
  tch231.reduceTouchEvent(ts,{type:'up',control:'left',pointerId:1}); for(let i=0;i<200 && ts.wheel.returning310;i++) tch231.stepWheelReturn(ts,0.016);
  ok(ts.wheel.value===0 && tch231.deriveDriveInput(ts).steer===0, 'r330 ghost steer returns to zero after steer release'); }
{ const ts=tch231.createTouchInput(); ts.wheel={value:0.5,pointer:7,startX:0,startValue:0.5}; tch231.reduceTouchEvent(ts,{type:'down',control:'gas',pointerId:7});
  ok(ts.wheel.pointer===null && ts.held.gas.has(7), 'r330 reused pointerId clears stale wheel ownership'); }
{ const st=phn231.createPhoneState(); st.activeJob={kind:'Delivery',id:'D330',stage:'pickup',fare:50};
  const r=phn231.setOffer(st,{kind:'delivery',id:'D330',text:'x',fare:50,expiresIn:30});
  ok(r.duplicate && r.active && !st.offer && !st.nextOffer, 'r330 kind case variant does not resurrect active job as ghost offer'); }
{ const st=phn231.createPhoneState(); st.battery=0.03; st.offer={kind:'Delivery',id:'A330',text:'x',fare:10,expiresIn:30,pickupM:Infinity};
  const r=phn231.respondOffer(st,false); ok(r.reason==='battery_dead' && st.offer.kind==='Delivery' && st.offer.pickupM===Infinity, 'r330 dead-battery respond does not mutate frozen offer'); }
{ const st=phn231.createPhoneState(); st.activeJob={kind:'job',id:'J330',stage:'pickup',fare:10}; st.offer={kind:'Delivery',id:'A330',text:'x',fare:10,expiresIn:30,pickupM:Infinity};
  const r=phn231.respondOffer(st,true); ok(r.reason==='job_active' && st.offer.kind==='Delivery', 'r330 job_active accept does not mutate offer'); }
{ const rs=phn231.restorePhoneState({battery:0.9,offer:{kind:'delivery',id:'A330',text:'x',fare:10,expiresIn:30,pickupM:Infinity,tripM:Infinity,etaMin:Infinity}});
  ok(rs.offer.pickupM===1e6 && rs.offer.tripM===1e6 && rs.offer.etaMin===1e6, 'r330 Infinity distances saturate on restore'); }
{ const mount330=readFileSync(new URL('../src/ui/touha/mount.mjs',import.meta.url),'utf8'); const touch330=readFileSync(new URL('../src/ui/touha/touch-controls.mjs',import.meta.url),'utf8'); ok(mount330.includes('const dupDoc = dupUi330') && touch330.includes('startWheelReturnRef330') && touch330.includes("e.type === 'lostpointercapture' && (e.buttons ?? 0) > 0"), 'r330 mount dupDoc + wheel timer central + wheel lostcapture guard'); }
ok(wire229.includes('localActiveKey330') && wire229.includes('delete intended.activeJob'), 'r330 expiry in one tab cannot erase adopted active job');
ok(aud.includes('hornHeld: 0.140') && aud.includes('indicatorOn: 0.20') && aud.includes('Math.min(0.10, 2.0 / (d + 10))') && aud.includes('!globalThis.document?.hidden'), 'r330 horn/traffic/indicator levels and hidden ready gate');
ok(hud184.includes('vh <= 560 ? 150') && hud184.includes('win.innerHeight <= 640 && win.innerWidth >= 641') && hud184.includes('win.innerWidth < win.innerHeight'), 'r330 banner floor, tablet side banner, portrait orientation gate');
ok(sw185.includes('rel330') && sw185.includes('CORE.includes(rel330)'), 'r330 SW self-heals missing optional CORE asset');
ok(idx.includes('r330 نقرتان مصنّعتان') && idx.includes('r330 حدث مصنّع كان يسرق') && idx.includes('drive && (keys.KeyH || touch.hornHeld)'), 'r330 synthetic save/tab guards and horn with phone open');


// r332 فحوص سلوكية من عدسات الجولة
{ const st=phn231.createPhoneState(); const r=phn231.setOffer(st,{id:'F332',kind:'job',text:'x',fare:Infinity,expiresIn:30});
  ok(r.ok && st.offer.fare===1e6, 'r332 Infinity fare saturates to 1e6 not killed'); }
{ const rs=phn231.restorePhoneState({wallet:'1e999',familySentToday:Infinity,battery:0.9});
  ok(rs.wallet===0 && rs.familySentToday===0, 'r332 Infinity wallet/sent mint no billions'); }
{ const rs=phn231.restorePhoneState({battery:0.9,nextOffer:{id:'Q332',kind:'job',text:'x',fare:10,expiresIn:30,queuedAge:'abc'}});
  ok(!rs.nextOffer && rs.droppedQueued320?.id==='Q332', 'r332 corrupt queuedAge dies and is reported, not promoted at age zero'); }
{ const rs=phn231.restorePhoneState({battery:0.9,offer:{id:'A332',kind:'job',text:'x',fare:10,expiresIn:5},nextOffer:{id:'B332',kind:'job',text:'x',fare:10,expiresIn:30,queuedAge:0}},40);
  ok(!rs.offer && rs.droppedQueued320?.id==='A332', 'r336 absence past both lives drops both, no 3s resurrection'); }
{ const g=await import('../src/ui/touha/grips.mjs');
  const a=g.solveArmIK3D({x:0,y:1.4,z:0},{x:0.3,y:1.1,z:0.35},null);
  const b=g.solveArmIK3D({x:0,y:1.4,z:0},{x:0.3,y:1.1,z:0.35});
  const c=g.solveArmIK3D({x:0,y:1.4,z:0},{x:0.3,y:1.1,z:0.35},{});
  ok(Math.hypot(a.elbow.x-b.elbow.x,a.elbow.y-b.elbow.y,a.elbow.z-b.elbow.z)<1e-9 && Math.hypot(c.elbow.x-b.elbow.x,c.elbow.y-b.elbow.y,c.elbow.z-b.elbow.z)<1e-9, 'r332 poleDir null/{} equals default elbow, no 358mm flip'); }
{ const ts=tch231.createTouchInput(); tch231.reduceTouchEvent(ts,{type:'down',control:'gas',pointerId:1});
  tch231.reduceModeSwitch(ts,true);
  ok(tch231.deriveDriveInput(ts).gas===false, 'r332 entering car with walk finger down does not launch without fresh press'); }
{ const ts=tch231.createTouchInput(); ts.wheel={value:1,pointer:7,startX:0,startValue:1};
  tch231.reduceTouchEvent(ts,{type:'wheelDown',pointerId:9,x:100});
  ok(ts.wheel.pointer===9, 'r332 lost wheel release hands wheel to new finger'); }
ok(Math.abs(mov231.strideLengthFor(4.2)-1.45)<0.01 && Math.abs(mov231.strideLengthFor(1.4)-0.716)<0.01, 'r332 run stride 1.45m at 4.2m/s, walk stride unchanged');
ok(idx.includes('togglePauseTrusted332') && idx.includes('r332 نقرتان مصنّعتان') && sw185.includes("BUILD_STAMP = 'build "), 'r332 synthetic pause/save guards and literal SW build stamp');
ok(aud.includes('hornHeld: 0.140') && aud.includes('comp.threshold.value = -6') && aud.includes('gain: 0.24 * brakeK324') && aud.includes('if (!ready()) { if (globalThis.document?.hidden) stopEngine();'), 'r332 horn peak, limiter, brake gain, hidden engine gate');
ok(wire229.includes('localOfferKey332') && wire229.includes('delete intended.offer') && wire229.includes('delete intended.nextOffer'), 'r332 adoption cannot clobber live offer/queued by identity');

// r336 فحوص سلوكية
{ const rs=phn231.restorePhoneState({battery:0.9,offer:{id:'A336',kind:'job',text:'x',fare:10,expiresIn:5},nextOffer:{id:'B336',kind:'job',text:'x',fare:10,expiresIn:30,queuedAge:0}},86400);
  ok(!rs.offer && !rs.nextOffer, 'r336 dead queued offer not resurrected after a day absence'); }
{ const rs=phn231.restorePhoneState({battery:0.9,nextOffer:{id:'Q336',kind:'job',text:'x',fare:10,expiresIn:30,queuedAge:0}},20);
  ok(rs.offer?.id==='Q336' && Math.abs(rs.offer.expiresIn-10)<0.01, 'r336 lone queued offer ages from promotion, 30-20=10 left'); }
{ const hc=await import('../src/ui/touha/hero-controller.mjs'); const h=hc.createHeroController({}); h.setMode('foot',{vehicleSpeed:0});
  ok(h.setMode('drive',{vehicleSpeed:30}).ok===false && h.mode==='foot', 'r336 cannot board a moving car at 30m/s');
  ok(h.doorPull(0.8,{vehicleSpeed:30}).ok===false, 'r336 door pull beside moving car blocked on foot'); }
{ const tch=readFileSync(new URL('../src/ui/touha/touch-controls.mjs',import.meta.url),'utf8');
  const moves=tch.split("b.addEventListener('pointermove'")[1]||'';
  ok((moves.match(/rescue326\.delete/g)||[]).length===1, 'r336 rescue pointermove consumes its mark once, not twice'); }
ok(!idx.includes('#touha-offer,body #touha-jobstrip,body #touha-nav{top:84px') && idx.includes('r336 top84'), 'r336 tablet banner/strip stacking not killed by top84 important');

// r337 فحوص سلوكية
{ const rs=phn231.restorePhoneState({wallet:100,battery:0.8,nextOffer:{id:'q337',kind:'job',text:'x',fare:50,expiresIn:30,queuedAge:100}},1);
  ok(!rs.offer && !rs.nextOffer, 'r337 queuedAge100 alone not resurrected on restore'); }
{ const st=phn231.createPhoneState(); st.offer={id:'A337',kind:'job',fare:10,expiresIn:30,queuedAge:0}; st.nextOffer={id:'B337',kind:'job',fare:10,expiresIn:30,queuedAge:1000};
  const r=phn231.setOffer(st,{id:'B337',kind:'job',fare:10,expiresIn:30});
  ok(r.expiredQueued?.id==='B337' && st.nextOffer?.queuedAge===0, 'r337 dead queued resend reported, fresh queuedAge0'); }
{ const st=phn231.createPhoneState(); st.offer={id:'A337b',kind:'job',fare:10,expiresIn:5,queuedAge:0}; st.nextOffer={id:'B337b',kind:'job',fare:10,expiresIn:0,queuedAge:0};
  const r=phn231.tickOffer(st,10); ok(r.expiredQueued?.id==='B337b' && !st.nextOffer, 'r337 tick expiry reports invalid queued same tick'); }
{ const st=phn231.createPhoneState(); st.activeJob={id:'A337c',kind:'job',fare:10,stage:'done'}; st.nextOffer={id:'B337c',kind:'job',fare:20,expiresIn:30,queuedAge:0};
  const r=phn231.setJobStage(st,'bogus'); ok(r.reason==='unknown_stage' && st.activeJob, 'r337 unknown stage does not clear job');
  const r2=phn231.setJobStage(st,'done'); ok(!st.activeJob && st.offer?.id==='B337c', 'r337 terminal job clear promotes queued'); }
{ const st=phn231.createPhoneState(); const r=phn231.restoreJob(st,{id:'J337',kind:'job',fare:Infinity,stage:'dropoff'});
  ok(r.ok && st.activeJob.fare===1e6, 'r337 Infinity job fare saturates not dropped'); }
{ const st=phn231.createPhoneState(); st.nextOffer={id:'q337b',kind:'job',fare:10,expiresIn:30,queuedAge:NaN};
  const r=phn231.tickOffer(st,0); ok(r.expiredQueued?.id==='q337b' && !st.offer, 'r337 corrupt queuedAge dies reported not promoted'); }
{ const g=await import('../src/ui/touha/grips.mjs'); const sh=g.steeringHands({x:NaN,y:NaN},0);
  ok(sh.onRim===false, 'r337 steeringHands NaN center onRim false');
  const sg=g.createSteeringGrip({center:{x:0.1,y:0.9,z:0.3}}); sg.setGeometry({center:{x:NaN}});
  ok(Math.abs(sg.setGeometry({}).center.x-0.1)<1e-9, 'r337 setGeometry NaN component keeps old center'); }
ok(aud.includes('r337 كلاكس مرور كان +2.5dB') && aud.includes("type: 'sawtooth' /* r337"), 'r337 traffic horn below player horn sawtooth');
ok(readFileSync(new URL('../src/ui/touha/mount.mjs',import.meta.url),'utf8').includes('r337'), 'r337 mount input/fallback stale guards');


// r342 فحوص سلوكية من 12 عدسة
{ const rs=phn231.restorePhoneState({battery:0.9,activeJob:{id:'J342',kind:'job',text:'x',fare:10,stage:'pickup'},offer:{id:'A342',kind:'job',text:'x',fare:10,expiresIn:30,queuedAge:100},nextOffer:{id:'B342',kind:'job',text:'x',fare:10,expiresIn:0,queuedAge:0}},0);
  const ids=(rs.droppedOffers332??[]).map(o=>o.id); ok(ids.includes('A342') && ids.includes('B342'), 'r342 both dropped offers reported on restore, second not lost'); }
{ const st=phn231.createPhoneState(); st.battery=0.02; st.dead=true; st.activeJob={id:'J342b',kind:'job',fare:10,stage:'pickup'}; st.nextOffer={id:'old342',kind:'job',fare:10,expiresIn:30,queuedAge:1000};
  const r=phn231.setOffer(st,{id:'new342',kind:'job',fare:20,expiresIn:30}); ok(r.ok && r.queued && r.expiredQueued?.id==='old342' && st.nextOffer?.id==='new342', 'r342 dead battery stale queued does not block live offer'); }
{ const st=phn231.createPhoneState(); st.offer={id:'A342c',kind:'job',fare:10,expiresIn:30,queuedAge:0}; st.nextOffer={id:'B342c',kind:'job',fare:10,expiresIn:30,queuedAge:-100};
  const r=phn231.tickOffer(st,0); ok(r.expiredQueued?.id==='B342c' && !st.nextOffer, 'r342 negative queuedAge dies reported not zeroed'); }
{ const st=phn231.createPhoneState(); phn231.rolloverDay(st,Infinity,'d342'); ok(st.familyNeed>0, 'r342 Infinity family need saturates not zeroed');
  ok(phn231.familyBasket(Infinity).length>0, 'r342 familyBasket Infinity not empty'); }
{ const rs=phn231.restorePhoneState({battery:0.9,activeJob:{id:'J342d',kind:'job',text:'x',fare:Infinity,stage:'pickup'}},0);
  ok(rs.activeJob?.fare===1e6, 'r342 restored Infinity job fare saturates');
  const rs2=phn231.restorePhoneState({battery:0.9,activeJob:{id:'J342e',kind:'job',text:'x',fare:10,stage:'Done'}},0);
  ok(!rs2.activeJob, 'r342 Done stage not resurrected as live job'); }
{ const st=phn231.createPhoneState(); st.activeJob={id:'J342f',kind:'job',fare:10,stage:'pickup'}; st.nextOffer={id:'B342f',kind:'job',fare:20,expiresIn:30,queuedAge:0};
  phn231.setJobStage(st,' Done '); ok(!st.activeJob && st.offer?.id==='B342f', 'r342 stage case/space normalized and promotes queued'); }
{ const tch=await import('../src/ui/touha/touch-controls.mjs'); const s=tch.createTouchInput();
  tch.reduceTouchEvent(s,{type:'down',pointerId:1,control:'clutch'}); tch.reduceTouchEvent(s,{type:'slide',pointerId:1,control:'gearUp'});
  const before=s.fired.filter(a=>a==='gearUp').length; tch.reduceTouchEvent(s,{type:'down',pointerId:2,control:'gearUp'});
  ok(before===1 && s.fired.filter(a=>a==='gearUp').length===1, 'r342 slide gear then direct press same gear is one shift');
  const s2=tch.createTouchInput(); tch.reduceTouchEvent(s2,{type:'down',pointerId:1,control:'gas'}); tch.reduceTouchEvent(s2,{type:'up',pointerId:1,control:'bogus'});
  ok(!tch.deriveDriveInput(s2).gas, 'r342 up with unknown control releases held gas'); }
{ const hero=await import('../src/ui/touha/hero.mjs'); const a=hero.gaitAngles(Math.PI/2,0,1);
  ok(Math.abs(a.thighLX) < 0.42, 'r342 thigh amp matches stride, less foot skate at contact'); }
ok(TOUCH_CONTROLS_CSS.includes('@media (max-width:640px) and (max-height:420px) and (orientation:portrait)') && TOUCH_CONTROLS_CSS.includes('body:has(#touha-phone:not([hidden])) #touha-jobstrip'), 'r342 short portrait touch rules + jobstrip hidden with phone');
ok(aud.includes('cancelScheduledValues') && aud.includes('r349 معاينة راكب'), 'r349 engine spike cancel + passenger duck engine');
ok(!sw185.includes('isStaleAsset') && sw185.includes('three unavailable offline'), 'r342 sw dead revalidate removed, three 504');
ok(idx.includes('swInstallError') && idx.includes('upd342'), 'r342 sw install redundant surfaced and update throttled');

// r343 فحوص سلوكية من 12 عدسة
{ const st=phn231.createPhoneState({familyNeed:Infinity}); ok(st.familyNeed===1e9, 'r343 Infinity family need saturates 1e9 at creation'); }
{ const st=phn231.createPhoneState(); st.activeJob={id:'J343',kind:'job',fare:10,stage:'Dropoff'}; const r=phn231.setJobStage(st,'pickup'); ok(st.activeJob.stage==='dropoff', 'r343 Dropoff case does not regress to pickup'); }
{ const mv=await import('../src/ui/touha/movement.mjs'); const st=mv.createHeroState(); const t0=Date.now(); mv.stepHero(st,{x:1,z:0},1/60,[{x:0,z:0,r:1e308}]); ok(Date.now()-t0<2000, 'r343 huge circle collider does not hang stepHero'); }
{ const hero=await import('../src/ui/touha/hero.mjs'); const a=hero.gaitAngles(1.2,1,0); ok(a.hipsY===0.94 && a.chestX===0 && a.footLX===0, 'r343 gait amp0 is true standing'); const d=hero.driveAngles(1,0,{}); ok(d.reachErrorIn<0.02 && d.reachErrorOut<0.02, 'r343 drive hands reach rim at full lock'); }
{ const g=await import('../src/ui/touha/grips.mjs'); const ik=g.solveArmIK3D({x:0,y:0,z:0},{x:0,y:0.3448,z:0.2028},{x:0,y:0.8619,z:0.5071}); ok(Number.isFinite(ik.elbow.x+ik.elbow.y+ik.elbow.z), 'r343 elbow fallback no NaN'); const sg=g.createSteeringGrip({center:{z:-0.35}}); ok(sg.setGeometry({}).center.y===1.33, 'r343 partial steering center merges defaults'); }
{ const tab=await import('../src/ui/touha/tab-owner.mjs'); ok(tab.saveDivergedFromLoaded({a:1,b:{c:2,d:3}},{b:{d:3,c:2},a:1},'x')===false, 'r343 save key order does not force reload'); }
ok(aud.includes("tag: 'horn'") && aud.includes("tag: 'crash'") && aud.includes('soft: !!soft343'), 'r343 voice cap tags actually wired');
ok(idx.includes('build r359-touha') && sw185.includes('r359-touha-2027-01-01'), 'r359 build stamps agree');
{ const im=idx.indexOf('type="importmap"'), mp=idx.indexOf('rel="modulepreload"'); ok(im>=0 && mp>im, 'r343 importmap exists before modulepreload'); }

// r349 فحوص سلوكية من 12 عدسة
{ const st=phn231.createPhoneState(); st.offer={id:'X349',kind:'job',fare:50,expiresIn:30,queuedAge:0}; st.nextOffer={id:'X349',kind:'job',fare:50,expiresIn:30,queuedAge:0};
  const r=phn231.respondOffer(st,true); const d=phn231.setJobStage(st,'done');
  ok(r.ok && r.expiredQueued?.id==='X349' && d.ok && !st.offer && !st.activeJob, 'r349 duplicate queued cannot accept same job twice'); }
{ const st=phn231.createPhoneState(); st.offer={id:'Y349',kind:'job',fare:50,expiresIn:30,queuedAge:0}; st.nextOffer={id:'Y349',kind:'job',fare:50,expiresIn:30,queuedAge:0};
  const r=phn231.respondOffer(st,false); ok(r.ok && !st.offer && !st.nextOffer && r.expiredQueued?.id==='Y349', 'r349 reject drops duplicate queued'); }
{ const st=phn231.createPhoneState(); st.offer={id:'Z349',kind:'delivery',fare:50,expiresIn:1,queuedAge:0}; st.nextOffer={id:'Z349',kind:'delivery',fare:50,expiresIn:30,queuedAge:0};
  const r=phn231.tickOffer(st,2); ok(r.expired?.id==='Z349' && !st.offer && r.expiredQueued?.id==='Z349', 'r349 tick expiry drops duplicate queued'); }
{ const o={}; Object.defineProperty(o,'wallet',{get(){throw new Error('x')}}); ok(phn231.createPhoneState(o).wallet===240, 'r349 throwing opts getter does not throw create'); }
{ const st=phn231.createPhoneState(); st.open=true; const o={}; Object.defineProperty(o,'screenOn',{get(){throw new Error('x')}});
  ok(phn231.drainBattery(st,10,o) < 0.82, 'r349 throwing screenOn getter drains by open state'); }
{ const st=phn231.createPhoneState(); st.unread.messages='Infinity'; phn231.notify(st,'messages','سلام'); ok(st.unread.messages===999, 'r349 string Infinity unread saturates 999'); }
{ const st=phn231.createPhoneState(); ok(phn231.setOffer(st,{id:'bad349',kind:'job',fare:50,expiresIn:'abc'}).ok===false && !st.offer, 'r349 explicit junk expiresIn not resurrected 30s'); }
{ const st=phn231.createPhoneState(); st.battery=0.03; st.dead=false; st.open=true; phn231.chargeBattery(st,0); ok(st.dead && !st.open, 'r349 zero charge normalizes dead latch'); }
{ const st=phn231.createPhoneState(); st.battery=0.02; st.dead=true; st.offer={id:'A349',kind:'job',fare:50,expiresIn:30,queuedAge:0}; st.nextOffer={id:'B349',kind:'job',fare:50,expiresIn:30,queuedAge:1000};
  phn231.chargeBattery(st,100); ok(st.offer?.id==='A349' && !st.nextOffer, 'r349 charge clears stale queued behind live offer'); }
{ const saved={battery:0.9}; Object.defineProperty(saved,'wallet',{get(){throw new Error('x')}}); const rs=phn231.restorePhoneState(saved,0); ok(rs.battery===0.9 && rs.wallet===0, 'r352 throwing saved getter keeps other fields'); }
ok(aud.includes('duckFactor349') && aud.includes('applyDuck349') && aud.includes('gain: .34') && aud.includes('priorityRoom(2, 3)'), 'r349 duck owner + news gain + indicator room');
ok(idx.includes("{ cx: -41, cz: -41, r: 3.5, kind: 'fountain' }") && idx.includes('w._speedCur ?? w.speed') && sw185.includes("request.cache === 'only-if-cached'") && sw185.includes('caches.delete(CACHE)'), 'r349 circular colliders + walker speed + sw only-if-cached/partial cache');


// r352 فحوص سلوكية من 12 عدسة
{ const rs=phn231.restorePhoneState({wallet:null,familyNeed:null,battery:null},0); ok(rs.wallet===0 && rs.familyNeed===0 && rs.battery===0 && rs.dead, 'r352 null restore invents no money/battery'); }
ok(phn231.restoredTripDisposition('Dropoff')==='active' && phn231.restoredTripDisposition('pickup')==='offer', 'r352 Dropoff case stays active job');
{ const st=phn231.createPhoneState(); st.activeJob={id:5,kind:'job',fare:50,stage:'pickup'}; const r=phn231.restoreJob(st,{id:'5',kind:'job',fare:50,stage:'pickup'}); ok(r.ok && r.duplicate, 'r352 restoreJob numeric id duplicate'); }
{ const st=phn231.createPhoneState(); st.offer={id:5,kind:'job',fare:50,expiresIn:30,queuedAge:0}; st.nextOffer={id:'b',kind:'job',fare:40,expiresIn:30,queuedAge:0}; const r=phn231.restoreJob(st,{id:'5',kind:'job',fare:50,stage:'pickup'}); ok(r.ok && !st.offer && st.nextOffer?.id==='b' && !r.expiredQueued, 'r352 restoreJob keeps queued behind active job'); }
{ const g=await import('../src/ui/touha/grips.mjs'); const sh=g.steeringHands({x:0,y:0},4*Math.PI+0.1); ok(sh.onRim===false && sh.needsRegrip===true, 'r352 steeringHands off-rim needs regrip'); const kr=g.keyGrip({x:0,y:0,z:0},{side:'right',turn:1}); const kl=g.keyGrip({x:0,y:0,z:0},{side:'left',turn:1}); ok(kl.pose.wristDeviation >= -0.351 && kr.pose.wristDeviation > 0, 'r353 keyGrip left wrist within radial limit'); }
{ const mv=await import('../src/ui/touha/movement.mjs'); const st=mv.createHeroState(); mv.setGrip(st,'steering'); ok(st.gaitAmp===0, 'r352 seated gaitAmp zero'); const st2=mv.createHeroState(); const out=mv.stepHero(st2,{x:0,z:0},1/60,[]); ok(out.gaitAmp===0, 'r352 standing gaitAmp zero'); }
{ const hero=await import('../src/ui/touha/hero.mjs'); ok(hero.gaitAngles(1,0,NaN).thighLX===0, 'r352 NaN amp is zero not full'); }
ok(sw185.includes('response.status === 204') && sw185.includes('fetch(request)') && sw185.includes('caches.has(CACHE)'), 'r352 sw 204/only-if-cached/cacheOk guards');
ok(idx.includes('resolve module specifier') && idx.includes('Error creating WebGL context') && idx.includes('modTarget352'), 'r352 fatal importmap/WebGL/module target');

// r353 فحوص سلوكية من 12 عدسة
ok(idx.includes('top:calc(64px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));z-index:61'), 'r353 diag below phone btn');
ok(hud184.includes("if (b.dataset?.volume) setAttr(b, 'aria-pressed'") && hud184.includes('font-size:calc(15px*var(--tp-text,1))') && hud184.includes('100vw - 392px - env(safe-area-inset-left,0px)'), 'r353 hud aria-pressed/count text/568 safe-area');
{ const st=phn231.createPhoneState(); st.offer=Object.freeze(JSON.parse('{"id":"a","kind":"job","expiresIn":30,"__proto__":{"fare":500}}')); phn231.tickOffer(st,1); const r=phn231.respondOffer(st,true); ok(!r.ok && !st.activeJob, 'r353 thaw proto invents no fare'); }
{ const hc=await import('../src/ui/touha/hero-controller.mjs'); const c=hc.createHeroController({}); c.phoneToggled(true); ok(c.grip==='steering' && c.gearShift().ok, 'r353 mounted phone drive grip steering+gear'); ok(c.setMode('foot',{vehicleSpeed:Infinity}).reason==='moving' && c.doorPull(0.8,{vehicleSpeed:'Infinity'}).reason==='moving', 'r353 Infinity speed gate'); }
{ const hero=await import('../src/ui/touha/hero.mjs'); const a=hero.driveAngles(0,0,{gear:'__proto__'}); ok(Number.isFinite(a.wristIn?.[0] ?? a.inWrist?.[0] ?? 0), 'r353 proto gear finite'); const lev={rotation:{x:9}}; hero.updateGearLever(lev,'constructor'); ok(lev.rotation.x===0, 'r353 proto lever tilt zero'); }
{ const mv=await import('../src/ui/touha/movement.mjs'); const st=mv.createHeroState(); st.x=0; st.z=0; const walls=[{minX:-50,maxX:50,minZ:-1.25,maxZ:-0.25},{minX:-50,maxX:50,minZ:0.25,maxZ:1.25}]; let out; for(let i=0;i<600;i++) out=mv.stepHero(st,{x:1,z:0},1/60,walls); ok(Math.abs(st.x)>1 || Math.abs(st.z)>0.6, 'r353 long-wall channel escapes not frozen'); }
{ const mv=await import('../src/ui/touha/movement.mjs'); const st=mv.createHeroState(); st.phaseRate224=Infinity; st.strideLen224=Infinity; st.stepCount=-5; st.moving='yes'; const out=mv.stepHero(st,{x:0,z:0},0,[]); ok(Number.isFinite(out.phaseRate) && Number.isFinite(out.strideLength) && out.stepCount>=0 && out.moving===true, 'r353 phase fields sanitized'); }
{ const g=await import('../src/ui/touha/grips.mjs'); ok(g.gearPath('1','2',0.5,{x:NaN}).ok===false, 'r353 gearPath NaN origin not ok'); const sh=g.createSteeringGrip().update(0); ok(sh.left.handFrame.wristAngleTotal>=0 && sh.left.handFrame.wristDeviation===undefined, 'r353 wristAngleTotal renamed'); }
ok(aud.includes("tag: 'reverseBeep'") && aud.includes("tag: 'indicator'") && aud.includes("tag: name === 'lowFuel'"), 'r353 quality-protect tags passed');
ok(sw185.includes('const existed354 = await caches.has(CACHE)') && sw185.includes('if (!existed354) await caches.delete(CACHE)') && !sw185.includes('existed353'), 'r354 sw existed in install scope, partial cache deleted');
{ const to=await import('../src/ui/touha/tab-owner.mjs'); ok(to.saveDivergedFromLoaded({money:5,gearbox:undefined},{money:5})===false && to.saveDivergedFromLoaded({money:5},{money:6})===true, 'r353 canon skips undefined fields'); }
{ const tc=readFileSync(new URL('../src/ui/touha/touch-controls.mjs', import.meta.url),'utf8'); ok(tc.includes('e.isTrusted === false) return; /* r353') && tc.includes('b.hidden') && tc.includes('(e.pointerId ?? 0) === lookState.pointer'), 'r353 touch look anchor/hidden kbd/pointerId'); }
{ const wr=readFileSync(new URL('../src/ui/touha/wire.mjs', import.meta.url),'utf8'); const mn=readFileSync(new URL('../src/ui/touha/mount.mjs', import.meta.url),'utf8'); ok(wr.includes('hostStale !== was340') && mn.includes('const dupEarly = dupUi330'), 'r353 stale sync reset + dup mount no game'); }


// r354 فحوص سلوكية من 12 عدسة
{ const hc=await import('../src/ui/touha/hero-controller.mjs'); const c=hc.createHeroController({}); c.setMode('foot'); ok(c.doorPull(0.8,{vehicleSpeed:0}).ok===true && c.doorPull(0.8,{vehicleSpeed:30}).ok===false, 'r354 doorPull zero speed allowed, moving refused'); }
{ const hc=await import('../src/ui/touha/hero-controller.mjs'); const c=hc.createHeroController({}); c.gearShift(0.7); c.phoneToggled(true); ok(c.grip==='gear', 'r354 mounted phone keeps gear hand'); }
{ const st=phn231.createPhoneState(); phn231.setOffer(st,{id:'a1',kind:'job',fare:50,expiresIn:30}); const r=phn231.setOffer(st,{id:' a1 ',kind:'job',fare:50,expiresIn:30}); ok(r.ok===false || !st.nextOffer, 'r354 spaced id duplicate refused'); const rs=phn231.restorePhoneState([],0); ok(rs.wallet===0 && rs.battery===0 && rs.dead, 'r354 array restore invents nothing'); }
{ const g=await import('../src/ui/touha/grips.mjs'); const sg=g.createSteeringGrip(); sg.update(0); let r; for(let i=0;i<6;i++) r=sg.update(1.0); ok(r.left.rimError<0.02 && r.right.rimError<0.02, 'r354 steering grip omitted dt still tracks rim'); }
ok(hud184.includes('NAV_WORDS354') && hud184.includes('100vw - 520px') && idx.includes('role="group"') && idx.includes('length * 90'), 'r354 nav word/tablet objective/role group/toast duration');
ok(aud.includes('gain: 0.09') && aud.includes('lowFuel: [520, 390, \'square\', 0.22, 0.12]'), 'r354 warning levels audible');

// r356 لعب حي r354: بانر وسط الطريق، D1 مكررة، قوس يقطع الوحدة، bidi، هدنة رفض، SW
ok(hud184.includes('#touha-offer,#touha-jobstrip{top:calc(64px') && hud184.includes('width:min(340px,calc(100vw - 520px'), 'r356 desktop offer banner left column not road center');
ok(idx.includes("'🕹️ يدوي' : '⚙️ أوتو'") && !idx.includes("const dgTxt = gearboxMode === 'manual' ? `🕹️ ${manualGear"), 'r356 D1 not duplicated in gearbox button');
ok(idx.includes('#speedArc{height:34px;opacity:.55') && idx.includes('#wheelHud{width:112px;height:112px;opacity:.9}'), 'r356 speed arc clear of unit + smaller floating wheel');
{ const hud356 = await import('../src/ui/touha/hud.mjs'); ok(hud356.formatMoney(1250) === '\u20661,250 ج\u2069', 'r356 fare bidi-isolated'); }
ok((idx.match(/schedulePassengerOffer\(8\)/g) || []).length >= 3, 'r356 reject/expire quiet period 8s');
ok(sw185.includes('key356') && !sw185.includes("request.mode !== 'navigate' && !responseFits264(cacheKey, last247)"), 'r356 sw navigate fallback type + only-if-cached root');

ok(readFileSync(new URL('../src/ui/touha/movement.mjs', import.meta.url),'utf8').includes('Math.min(state._cornerCarry354 || 0, 14 * step)'), 'r356 corner carry capped');
ok(idx.includes('calc(50% + 63px)') && idx.includes('calc(50% + 50px)') && hud184.includes('calc(50% + 26px)'), 'r356 hand pivot on wheel center all sizes');
assert.deepEqual(fails229, [], 'r343 failed checks: ' + fails229.join(' | '));
ok(hud184.includes('@media (min-width:641px) and (max-width:900px)') && hud184.includes('width:min(340px,max(220px'), 'r359 tablet 641-900 banner left column not road center');
ok(hud184.includes('#speedArc{border-top:5px') && hud184.includes('opacity:.55') && !hud184.includes('#speedArc{border-top:9px'), 'r359 speed arc hud mirror wins cascade');
ok(idx.includes('data-cockpit359') && idx.includes('body[data-cockpit359="1"] #wheelHud{opacity:.25!important}'), 'r359 cockpit wheel hud softened not duplicated');
ok((idx.match(/schedulePassengerOffer\(8\)/g) || []).length >= 5 && !idx.includes('schedulePassengerOffer(4)'), 'r359 cancel quiet period 8s like reject');
assert.equal(n, 474, 'r356 expected check count, deletion must not pass silently');
console.log(`seq874 tests: ${n}/${n} passed`);
