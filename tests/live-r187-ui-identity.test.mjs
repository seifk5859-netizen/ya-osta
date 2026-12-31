// Run: node tests/live-r187-ui-identity.test.mjs  (from repo root)
// r187 (Seif: no nice main UI, mobile buttons wrong size/shape, separate
// mobile/desktop UIs, visible gear): sea-night identity, mobile bottom
// sheet vs desktop wide card, function-shaped thumb buttons, bigger gear
// plate/gate labels — with every touch geometry cap untouched.
import { TOUCH_CONTROLS_CSS } from "../src/ui/touha/touch-controls.mjs";
import { TOUHA_HUD_CSS } from "../src/ui/touha/hud.mjs";
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

// main identity: wave signature + per-mode accent colours
check("r187 sea-wave strip signs the card",
  TOUHA_HUD_CSS.includes("#start .card::after{content:'';order:99")
  && TOUHA_HUD_CSS.includes("repeating-radial-gradient(circle at 14px -6px"));
check("r187 five mode cards each own accent",
  [1,2,3,4,5].every(n => TOUHA_HUD_CSS.includes(`#start .ya-mode:nth-child(${n}){border-top-color:`)));
check("r187 play button thumb-size 84px/29px",
  TOUHA_HUD_CSS.includes("#startBtn{min-height:84px;font-size:29px"));

// separate mobile / desktop interfaces
check("r187 mobile portrait is a full-width bottom sheet",
  TOUHA_HUD_CSS.includes("@media (max-width:640px) and (min-height:421px){\n #start{align-items:flex-end;padding:0}")
  && TOUHA_HUD_CSS.includes("border-radius:32px 32px 0 0"));
check("r187 desktop is a wide 920 card, 3 columns, hover lift",
  TOUHA_HUD_CSS.includes("@media (min-width:900px) and (hover:hover) and (pointer:fine)")
  && TOUHA_HUD_CSS.includes("width:min(920px,100%)")
  && TOUHA_HUD_CSS.includes("#start .ya-mode:hover{transform:translateY(-4px)"));
check("r187 short landscape drops the wave, keeps compact menu",
  TOUHA_HUD_CSS.includes("#start .card::after{display:none}"));
check("r187 reduced motion kills mode hover lift",
  TOUHA_HUD_CSS.includes("@media (prefers-reduced-motion:reduce){#start .ya-mode{transition:none}"));

// visible gear: plate + gate labels + knob ring, knob stays inside gate
check("r187 gear plate 30px with 3D lip",
  TOUHA_HUD_CSS.includes("#gearVal{font-size:30px!important;min-width:56px")
  && TOUHA_HUD_CSS.includes("box-shadow:0 4px 0 #7f0000"));
check("r187 gate labels 11px, knob white-ringed",
  TOUHA_HUD_CSS.includes("#speed #gearGate b{font-size:11px")
  && TOUHA_HUD_CSS.includes("#gearKnob{width:14px;height:14px;left:25px;top:10px;border:3px solid #fff3e0"));
const knobIn = (gateW, gateH, left, top, size) =>
  left - 16 >= 0 && left + 16 + size <= gateW && top - 6 >= 0 && top + 6 + size <= gateH;
check("r187 knob inside full 64x34 gate at extreme gears", knobIn(64, 34, 25, 10, 14));
check("r187 knob inside landscape 46x23 gate at extreme gears",
  TOUHA_HUD_CSS.includes("#gearKnob{width:10px;height:10px;left:18px;top:6.5px")
  && knobIn(46, 23, 18, 6.5, 10));
check("r187 portrait speed widened so gate is full-size, not squeezed",
  TOUHA_HUD_CSS.includes("#speed{width:104px;min-height:104px")
  && TOUHA_HUD_CSS.includes("#gearGate{width:64px;height:34px}"));

// thumb buttons shaped by function, geometry caps byte-identical
check("r187 pedals rounded-bottom, steering paddles mirrored",
  TOUCH_CONTROLS_CSS.includes("button[data-action=gas]{border-radius:20px 20px 32px 32px")
  && TOUCH_CONTROLS_CSS.includes("button[data-action=left]{border-radius:38px 16px 16px 38px")
  && TOUCH_CONTROLS_CSS.includes("button[data-action=right]{border-radius:16px 38px 38px 16px"));
check("r187 gear +/- are amber plates with amber captions",
  TOUCH_CONTROLS_CSS.includes("button[data-action=gearUp],#touha-drive button[data-action=gearDown]{")
  && TOUCH_CONTROLS_CSS.includes("button[data-action=gearUp] small,#touha-drive button[data-action=gearDown] small{\n background:#ffb300"));
check("r187 caption strip bigger at 13px",
  TOUCH_CONTROLS_CSS.includes("#touha-drive button small{font-size:calc(13px*var(--tp-text,1))"));
check("r187 cluster panel portrait-touch only, margin-compensated",
  TOUCH_CONTROLS_CSS.includes("@media (pointer:coarse) and (min-height:421px){#touha-drive .td-cluster{")
  && TOUCH_CONTROLS_CSS.includes("padding:9px;margin:-9px"));
check("r187 touch geometry caps untouched (68 portrait / 64 landscape / 48 floor)",
  TOUCH_CONTROLS_CSS.includes("width:min(calc(68px*var(--td-scale,1))")
  && TOUCH_CONTROLS_CSS.includes("width:min(calc(64px*var(--td-scale,1))")
  && TOUCH_CONTROLS_CSS.includes("calc(48px*var(--td-scale,1))"));
check("r187 pressed button sinks with white ring",
  TOUCH_CONTROLS_CSS.includes("button.td-on{transform:translateY(5px) scale(.95)"));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
