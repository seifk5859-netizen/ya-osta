// Run: node tests/live-r181-ui-audio-bump.test.mjs  (from repo root)
// r181 (Seif: no visible difference — main UI not nice, mobile buttons wrong
// size/shape, engine/horn/indicator unrealistic, car does not climb bumps):
// solid thumb buttons with caption strips, bold main menu, layered
// engine/horn/relay audio, and a damper-fed bump body that visibly climbs.
import { readFileSync } from "node:fs";
import { TOUCH_CONTROLS_CSS } from "../src/ui/touha/touch-controls.mjs";
import { TOUHA_HUD_CSS } from "../src/ui/touha/hud.mjs";
import { createAudioEngine } from "../src/ui/touha/audio-engine.mjs";
import { bumpPoseAt, createBumpState, stepBumpPose, bumpWheelTravel }
  from "../src/vehicles/speed-bump.mjs";
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

// --- thumb buttons: solid, shaped by function, caption strip, same geometry
check("r181 buttons solid with 3px border and press lip",
  TOUCH_CONTROLS_CSS.includes("border:3px solid rgba(255,255,255,.85)")
  && TOUCH_CONTROLS_CSS.includes("box-shadow:0 6px 0 rgba(0,0,0,.8)"));
check("r181 idle button readable, not .45 dashed glass",
  TOUCH_CONTROLS_CSS.includes("#touha-drive button.td-idle{opacity:.92;border-style:solid"));
check("r181 caption is a full-width strip at 12.5px",
  TOUCH_CONTROLS_CSS.includes("width:calc(100% - 4px)")
  && TOUCH_CONTROLS_CSS.includes("font-size:calc(12.5px*var(--tp-text,1))"));
check("r181 pedals ribbed, steering paddles, horn solid amber",
  TOUCH_CONTROLS_CSS.includes("repeating-linear-gradient(0deg,transparent 0 10px")
  && TOUCH_CONTROLS_CSS.includes("button[data-action=left],#touha-drive button[data-action=right]{border-color:#bbdefb;border-radius:24px")
  && TOUCH_CONTROLS_CSS.includes("button[data-action=horn]{border-color:#fff8e1;background:linear-gradient(180deg,#ffd54f,#ff8f00)"));
check("r181 pressed button physically sinks",
  TOUCH_CONTROLS_CSS.includes("button.td-on{transform:translateY(4px) scale(.96)"));
check("r181 geometry caps untouched (portrait 68 / landscape 64)",
  TOUCH_CONTROLS_CSS.includes("width:min(calc(68px*var(--td-scale,1))")
  && TOUCH_CONTROLS_CSS.includes("width:min(calc(64px*var(--td-scale,1))"));

// --- main menu: bold card, big play button, distinct secondary buttons
check("r181 menu card thick amber border + taller checker strip",
  TOUHA_HUD_CSS.includes("#start .card{background:linear-gradient(170deg,rgba(13,43,63,.96)")
  && TOUHA_HUD_CSS.includes("#start .card::before{height:26px"));
check("r181 play button 76px/26px with 3D lip, secondary blue",
  TOUHA_HUD_CSS.includes("#startBtn{min-height:76px;font-size:26px")
  && TOUHA_HUD_CSS.includes("border-bottom:7px solid #b25f00")
  && TOUHA_HUD_CSS.includes("#newGameBtn,#installBtn{min-height:56px"));
check("r181 landscape-short menu stays compact",
  TOUHA_HUD_CSS.includes("@media (max-height:420px) and (orientation:landscape){\n #start .card{padding-top:36px}#start h1{font-size:27px}"));

// --- audio layers with a fake context (counted voices must not grow)
const made = { filters: [], oscs: [], buffers: 0, waves: [] };
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {},
  setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), Q: param() });
class FakeAC {
  constructor() { this.state = "running"; this.currentTime = 10; this.destination = {}; this.sampleRate = 44100; }
  createGain() { return node(); }
  createBiquadFilter() { const f = { ...node(), type: "" }; made.filters.push(f); return f; }
  createOscillator() { const o = { ...node(), type: "", detune: param(), start() {}, stop() {},
    setPeriodicWave(w) { made.waves.push(w); } }; made.oscs.push(o); return o; }
  createBufferSource() { made.buffers++; return { ...node(), buffer: null, loop: false, playbackRate: param(), start() {}, stop() {} }; }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createPeriodicWave(real, imag) { return { real, imag }; }
  createWaveShaper() { return { ...node(), curve: null, oversample: "" }; }
  createDynamicsCompressor() { return { ...node(), threshold: param(), ratio: param() }; }
  addEventListener() {} resume() { return Promise.resolve(); } close() { return Promise.resolve(); }
}
globalThis.AudioContext = FakeAC;
const eng = createAudioEngine({ maxVoices: 12 });
check("unlock", eng.unlock() === true);
check("engine starts, still 2 counted voices",
  eng.setEngine(0.15, 0.3, { gear: 1 }) === true && eng.activeVoices === 2);
const imag = made.waves[0]?.imag;
check("r181 harmonic stack: 9th harmonic energy up vs old 1/n^1.35 decay",
  !!imag && imag[9] / imag[3] > 0.35 && imag[1] > 0); // old ratio was ~0.22
const barkFilters = made.filters.filter(f => f.type === "bandpass").length;
eng.setEngine(0.7, 0.95, { gear: 2 });
check("r181 exhaust bark layer exists beside intake/road (aux, uncounted)",
  barkFilters >= 3 && eng.activeVoices === 2);
const buffersBeforeHorn = made.buffers;
check("held horn on: engine2+horn2+1 transient air burst",
  eng.setHorn(true) === true && eng.hornOn && eng.activeVoices === 5
  && made.buffers > buffersBeforeHorn);
eng.setHorn(false);
const oscsBeforeTick = made.oscs.length;
check("r181 indicator relay: click + mechanical thock tone",
  eng.sfx("indicator") === true && made.oscs.length > oscsBeforeTick);
eng.stopEngine(); eng.stopTransients(); eng.close();
delete globalThis.AudioContext;

// --- bump: body visibly climbs at speed, wheels keep contact, settles
const rc = [-90, -60, -30, 0, 30, 60, 90];
function crossing(kmh) {
  const speed = kmh / 3.6, s = createBumpState();
  let peakHeave = 0, pitchUp = 0, pitchDown = 0, peakTravel = 0, worstSink = 0;
  for (let z = -10; z >= -20; z -= speed / 60) {
    const t = bumpPoseAt(30, z, 0, rc, 0);
    stepBumpPose(s, t, 1 / 60);
    const travel = bumpWheelTravel(s, t);
    peakHeave = Math.max(peakHeave, s.heave);
    pitchUp = Math.max(pitchUp, s.pitch); pitchDown = Math.min(pitchDown, s.pitch);
    peakTravel = Math.max(peakTravel, ...travel);
    const corners = [s.heave + Math.sin(s.pitch) * 1.35, s.heave + Math.sin(s.pitch) * 1.35,
      s.heave - Math.sin(s.pitch) * 1.35, s.heave - Math.sin(s.pitch) * 1.35];
    for (let i = 0; i < 4; i++)
      worstSink = Math.max(worstSink, t.contacts[i] - corners[i] - travel[i]);
  }
  for (let i = 0; i < 180; i++) stepBumpPose(s, bumpPoseAt(30, -20, 0, rc, 0), 1 / 60);
  return { peakHeave, pitchUp, pitchDown, peakTravel, worstSink, s };
}
const c30 = crossing(30), c5 = crossing(5);
check(`r181 30km/h body heaves ${(c30.peakHeave * 100).toFixed(1)}cm (was 1.7cm)`,
  c30.peakHeave > 0.028);
check(`r181 30km/h pitch ${(c30.pitchUp * 57.3).toFixed(2)}deg both ways (was 0.65)`,
  c30.pitchUp > 0.018 && c30.pitchDown < -0.018);
check("r181 wheels travel and never sink at 30km/h",
  c30.peakTravel > 0.05 && c30.worstSink <= 0.005);
check("r181 crawl still climbs with body, settles flat",
  c5.peakHeave > 0.05 && Math.abs(c30.s.heave) < 0.002 && Math.abs(c30.s.pitch) < 0.002);
check("r181 corrupt dt/target velocity cannot launch body", (() => {
  const s = createBumpState();
  stepBumpPose(s, bumpPoseAt(30, -13.65, 0, rc, 0), 0);
  stepBumpPose(s, bumpPoseAt(30, -20, 0, rc, 0), 1 / 60);
  return Number.isFinite(s.heave) && Math.abs(s.heave) <= 0.16;
})());

// audio source markers for layers a fake context cannot hear
const audioSrc = readFileSync(new URL("../src/ui/touha/audio-engine.mjs", import.meta.url), "utf8");
check("r181 horn formant wider + gain up, tick sharper",
  audioSrc.includes("bp.frequency.value = 950; bp.Q.value = 0.34")
  && audioSrc.includes("gain: 0.14, sustain: true, formant: 950")
  && audioSrc.includes("freq: 2800"));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
