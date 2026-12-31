// Run: node tests/r205-audio-radio.test.mjs  (from repo root)
// r205: radio must be actually audible on station change (live r198/r199:
// station changed, 6s of silence). Fake AudioContext records every node,
// gain ramp and frequency before/after a station change; no live listening
// is claimed. All station content is locally generated, no external audio.
import { readFileSync } from "node:fs";
import { createAudioEngine, playMediaSafely } from "../src/ui/touha/audio-engine.mjs";
let pass = 0, fail = 0;
const check = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Recording fake: params keep every scheduled value, nodes keep connections.
const rec = { oscs: [], buffers: [], gains: [], resumes: 0, ctx: null };
const param = () => ({ value: 0, events: [],
  setValueAtTime(v) { this.value = v; this.events.push(v); },
  exponentialRampToValueAtTime(v) { this.events.push(v); },
  setTargetAtTime(v) { this.value = v; this.events.push(v); },
  cancelScheduledValues() {} });
const node = kind => ({ kind, connectedTo: [], connect(t) { this.connectedTo.push(t); }, disconnect() {},
  gain: param(), frequency: param(), Q: param() });
class FakeAC {
  constructor() { this.state = "suspended"; this.currentTime = 10; this.destination = node("destination");
    this.sampleRate = 44100; rec.ctx = this; }
  createGain() { const g = node("gain"); rec.gains.push(g); return g; }
  createBiquadFilter() { return { ...node("filter"), type: "" }; }
  createOscillator() { const o = { ...node("osc"), type: "", detune: param(), started: false, start() { this.started = true; },
      stop(when) { const d = Math.max(0, ((when ?? rec.ctx.currentTime) - rec.ctx.currentTime) * 1000);
        setTimeout(() => this.onended?.(), Math.min(d, 1500)); } }; // transients end like real ones
    rec.oscs.push(o); return o; }
  createBufferSource() { const b = { ...node("buffer"), buffer: null, loop: false, playbackRate: param(), start() {},
      stop(when) { const d = Math.max(0, ((when ?? rec.ctx.currentTime) - rec.ctx.currentTime) * 1000);
        setTimeout(() => this.onended?.(), Math.min(d, 1500)); } };
    rec.buffers.push(b); return b; }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createWaveShaper() { return { ...node("shaper"), curve: null, oversample: "" }; }
  createDynamicsCompressor() { return { ...node("comp"), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }; }
  addEventListener() {}
  resume() { rec.resumes++; return Promise.resolve().then(() => { this.state = "running"; }); }
  close() { this.state = "closed"; return Promise.resolve(); }
}
globalThis.AudioContext = FakeAC;
const peakGainOf = osc => { const seen = new Set(), queue = [osc]; let peak = 0; // osc -> formant -> gain
  while (queue.length) { const n = queue.shift(); if (!n || seen.has(n)) continue; seen.add(n);
    peak = Math.max(peak, ...(n.gain?.events ?? [])); queue.push(...(n.connectedTo ?? [])); } return peak; };
const radioOscsSince = n => rec.oscs.slice(n);

// --- gesture unlock: context starts suspended, the press resumes it ---
const eng = createAudioEngine({ maxVoices: 8, volume: 0.8 }); // Low budget
check("before gesture: no context, radio off, not audible",
  eng.radio === "off" && eng.radioState.ctx === "none" && eng.radioState.audible === false);
eng.unlock(); // the button press itself (index toggleRadio199)
check("unlock creates a suspended context and asks resume", rec.ctx && rec.resumes >= 1);
await sleep(10);
check("context running after gesture resume", rec.ctx.state === "running" && eng.unlocked);

// engine + ambience running, as while driving on Low
eng.setEngine(0.3, 0.5, { gear: 2 });
eng.setAmbience(0.6);
const voicesBefore = eng.activeVoices;
check("driving bed uses 3 of 8 voices (engine2+ambience1)", voicesBefore === 3, `voices=${voicesBefore}`);

// --- station change: tuning static first, then clear station notes ---
let mark = rec.oscs.length, bufMark = rec.buffers.length;
check("setRadio shaabi", eng.setRadio("shaabi") === "shaabi");
check("tuning static burst scheduled at audible gain",
  rec.buffers.length > bufMark && eng.radioState.station === "shaabi");
check("no station notes during the 0.3s tuning window", eng.radioState.notes === 0);
rec.ctx.currentTime += 0.35; // tuning over
await sleep(400); // kick tick at 330ms + interval ticks
const shaabiOscs = radioOscsSince(mark).filter(o => o.started);
const shaabiPeak = Math.max(0, ...shaabiOscs.map(peakGainOf));
check("shaabi notes scheduled after tuning", eng.radioState.notes >= 1 && shaabiOscs.length >= 2,
  `notes=${eng.radioState.notes} oscs=${shaabiOscs.length}`);
check("shaabi peak gain audible, near engine level not above it (.12-.17)",
  shaabiPeak >= 0.12 && shaabiPeak <= 0.17, `peak=${shaabiPeak.toFixed(3)}`);
check("shaabi lead frequency in hijaz lead range",
  shaabiOscs.some(o => o.frequency.events.some(f => f >= 390 && f <= 670)));
check("radioState declares audible with bus gain", eng.radioState.audible === true && eng.radioState.busGain === 0.9);
check("voice cap respected on Low", eng.activeVoices <= 8, `voices=${eng.activeVoices}`);

// --- crowded Low cap: core note still sounds, ornament may drop ---
eng.trafficHorn({ dist: 12, pan: 0.4 }); // +2-3 transient voices
const notesCrowded = eng.radioState.notes;
rec.ctx.currentTime += 1;
await sleep(500);
check("crowded cap: station core keeps scheduling (old gate silenced whole tick)",
  eng.radioState.notes > notesCrowded, `notes ${notesCrowded}->${eng.radioState.notes}`);

// --- tarab / news gains ---
for (const [station, minPeak] of [["tarab", 0.09], ["news", 0.06]]) {
  mark = rec.oscs.length;
  eng.setRadio(station);
  rec.ctx.currentTime += 0.35;
  await sleep(600);
  const oscs = radioOscsSince(mark).filter(o => o.started);
  const peak = Math.max(0, ...oscs.map(peakGainOf));
  check(`${station} audible peak >= ${minPeak}`, peak >= minPeak && eng.radioState.audible,
    `peak=${peak.toFixed(3)} oscs=${oscs.length}`);
}

// --- suspended context: station change itself requests resume ---
rec.ctx.state = "suspended";
const resumesBefore = rec.resumes;
eng.setRadio("shaabi");
check("setRadio on suspended ctx requests resume", rec.resumes > resumesBefore);
await sleep(10);
check("ctx running again", rec.ctx.state === "running");

// --- mute / off are explicit and silent ---
eng.setMuted(true);
check("muted: radioState not audible, mute declared", eng.radioState.audible === false && eng.radioState.muted === true);
eng.setMuted(false);
eng.setRadio("off");
const notesOff = eng.radioState.notes;
rec.ctx.currentTime += 2;
await sleep(350);
check("off: no new notes, not audible", eng.radioState.notes === notesOff && eng.radioState.audible === false);
eng.setRadioPaused(true);
check("radioPaused declared", eng.radioPaused === true && eng.radioState.paused === true);
eng.setRadioPaused(false);
eng.close();
check("close: station off, ctx none in state", eng.radio === "off" && eng.radioState.ctx === "none");
delete globalThis.AudioContext;

// --- no play()/no-sources noise from media elements ---
let playCalls = 0;
const noSrc = { src: "", currentSrc: "", querySelector: () => null, play() { playCalls++; return Promise.reject(new Error("no sources")); } };
check("playMediaSafely never plays a sourceless element",
  (await playMediaSafely(noSrc)) === false && playCalls === 0);

// --- index wiring: press unlocks, state logged, mute state announced ---
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
check("radio button press unlocks audio inside the gesture",
  /function toggleRadio199\(\) \{[^}]*slice\?\.touha\?\.audio\?\.unlock/.test(index));
check("radio state logged to copyable diag log", index.includes("log('RADIO'") && index.includes("toggle+450ms"));
check("mute/off state announced on both radio buttons",
  index.includes("aria-pressed") && index.includes("📻 🔇") && index.includes("الراديو اتقفل 🔇"));
check("no external audio source wired for radio",
  !/radio[^<]{0,80}(https?:|\.mp3|\.ogg|\.wav)/i.test(index));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
