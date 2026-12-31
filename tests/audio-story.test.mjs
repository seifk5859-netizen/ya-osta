// Run: node tests/audio-story.test.mjs  (from repo root)
// r127: engine saturation, street murmur layer, radio patterns/static,
// in-game logo + short story intro + honest temporary-name badge.
import { readFileSync } from "node:fs";
import { createAudioEngine } from "../src/ui/touha/audio-engine.mjs";
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

const made = { shapers: [], filters: [], buffers: 0, oscs: 0 };
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {},
  setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), Q: param() });
class FakeAC {
  constructor() { this.state = "running"; this.currentTime = 10; this.destination = {}; this.sampleRate = 44100; }
  createGain() { return node(); }
  createBiquadFilter() { const f = { ...node(), type: "" }; made.filters.push(f); return f; }
  createOscillator() { made.oscs++; return { ...node(), type: "", detune: param(), start() {}, stop() {} }; }
  createBufferSource() { made.buffers++; return { ...node(), buffer: null, loop: false, playbackRate: param(), start() {}, stop() {} }; }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createWaveShaper() { const w = { ...node(), curve: null, oversample: "" }; made.shapers.push(w); return w; }
  createDynamicsCompressor() { return { ...node(), threshold: param(), ratio: param() }; }
  addEventListener() {} resume() { return Promise.resolve(); } close() { return Promise.resolve(); }
}
globalThis.AudioContext = FakeAC;
const eng = createAudioEngine({ maxVoices: 8 });
check("unlock with fake context", eng.unlock() === true);

// engine: saturation shaper built once, still exactly 2 counted voices
check("engine starts", eng.setEngine(0.2, 0.4, { gear: 1 }) === true && eng.engineOn);
check("engine is 2 voices (shaper/exhaust are auxiliary)", eng.activeVoices === 2);
check("one saturation shaper with a 256-point tanh curve",
  made.shapers.length === 1 && made.shapers[0].curve.length === 256 &&
  made.shapers[0].curve[0] < -0.99 && made.shapers[0].curve[255] > 0.99 &&
  made.shapers[0].curve[128] > 0 && made.shapers[0].curve[128] < 0.05);
eng.setEngine(0.8, 0.9, { gear: 3 });
check("rpm/load update reuses the same engine node", made.shapers.length === 1 && eng.activeVoices === 2);

// street ambience: murmur bandpass layer, still 1 counted voice
const filtersBefore = made.filters.length;
check("ambience starts", eng.setAmbience(0.7) === true && eng.ambienceOn);
check("ambience adds exactly 1 counted voice", eng.activeVoices === 3);
check("murmur layer is a bandpass beside the lowpass wash",
  made.filters.slice(filtersBefore).some(f => f.type === "bandpass") &&
  made.filters.slice(filtersBefore).some(f => f.type === "lowpass"));

// radio: station-change static + each station ticks without breaking the cap
const buffersBefore = made.buffers;
check("shaabi starts", eng.setRadio("shaabi") === "shaabi" && eng.radio === "shaabi");
check("station change plays static (a noise burst)", made.buffers > buffersBefore);
check("radio stays inside the voice cap", eng.activeVoices <= 8);
check("tarab starts", eng.setRadio("tarab") === "tarab");
check("news starts", eng.setRadio("news") === "news");
check("radio off", eng.setRadio("off") === "off" && eng.radio === "off");
check("unknown station falls back to off", eng.setRadio("nope") === "off");

// teardown returns every counted voice
eng.stopAmbience(); eng.stopEngine(); eng.stopTransients();
check("all counted voices released", eng.activeVoices === 0);
eng.close();
delete globalThis.AudioContext;

// logo + story + temporary name, build stamps in sync
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
check("logo drawn in loader, HUD and start card",
  (index.match(/class="ya-logo/g) || []).length >= 3 && index.includes('viewBox="0 0 96 96"'));
check("short story intro on the start card",
  index.includes("حكاية الوردية") && index.includes("أول راكب هيشاور لك من على الكورنيش"));
check("temporary name labelled honestly, not buried",
  (index.match(/اسم مؤقت — لسه بنفحص الأسماء/g) || []).length >= 2);
const stamp = index.match(/build (r\d+) ·/)?.[1];
check("index/sw build stamps match", !!stamp && sw.includes(`const BUILD = '${stamp}-`));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
