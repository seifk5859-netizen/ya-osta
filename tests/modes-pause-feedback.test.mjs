// Run: node tests/modes-pause-feedback.test.mjs (from repo root)
// r160 defect: choosing a mode from pause fired a toast at z9/z12 under the
// pause layer (z19) — and under the start card (z20) — so the choice looked
// unanswered. Feedback must be visible in pause, persist in its card, stay
// announced, expire while visible, and be keyboard-reachable. Honesty kept:
// survey/training in the taxi, bus/truck/motorcycle driving still building.
import { readFileSync } from "node:fs";
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const hud = readFileSync(new URL("../src/ui/touha/hud.mjs", import.meta.url), "utf8");
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };
const zOf = (src, re) => Number(src.match(re)?.[1]);

const toastZ = zOf(index, /#toast\{[^}]*z-index:(\d+)/);
const pauseZ = zOf(index, /#pause\{position:fixed;inset:0;z-index:(\d+)/);
const startZ = zOf(index, /#start\{position:fixed;inset:0;z-index:(\d+)/);
check("toast layer above pause and start, below loader/diag",
  toastZ > pauseZ && toastZ > startZ && toastZ < 60);
check("hud toast override agrees (no z12 burial)",
  zOf(hud, /#toast\{z-index:(\d+)/) === toastZ && !hud.includes("#toast{z-index:12"));
check("toast not inert under pause (live region still announces)",
  index.includes(".hud:not(#pauseBtn):not(#toast)"));
check("toast expires while visible in pause, defers only for hidden page",
  index.includes("if (document.hidden) { toastTimer = setTimeout(toastTick112, 500); return; }") &&
  !index.includes("if (gamePaused || document.hidden) { toastTimer"));
check("persistent feedback inside pause card, after choices (no button shift)",
  index.includes('id="pauseModesFeedback" hidden') && !index.includes('id="pauseModesFeedback" role="status"') &&
  index.indexOf('id="motoChoicesPause"') < index.indexOf('id="pauseModesFeedback"') &&
  index.indexOf('id="pauseModesFeedback"') < index.indexOf('id="resumeBtn"') &&
  index.includes('aria-describedby="pauseSummary pauseModesFeedback"'));
check("all four mode handlers route through modeFeedback",
  (index.match(/modeFeedback\(saved,/g) || []).length === 5 && // 4 handlers + definition
  index.includes("function modeFeedback(saved, text)") &&
  index.includes("if (gamePaused) { const fb = $('pauseModesFeedback');"));
check("save failure still announced in pause feedback, not swallowed",
  /function modeFeedback[\s\S]{0,300}الحفظ فشل/.test(index));
check("stale feedback cleared when pause opens",
  index.includes("fb.hidden = true; fb.textContent = '';"));
check("pause Tab trap reaches summary + open enabled mode choices",
  index.includes("modes97?.querySelector('summary')") &&
  index.includes("modes97?.open ? [...modes97.querySelectorAll('button:not(:disabled)')] : []") &&
  index.includes("...choiceBtns97, $('resumeBtn')"));
check("honesty unchanged: driving bus/truck/motorcycle still building",
  index.includes("سواقة الأتوبيس والنقل والموتوسيكل نفسها لسه بتتبني</summary>") &&
  !/اختار الأتوبيس|العب بالأتو|سواقة أتوبيس دلوقتي|سواقة موتوسيكل دلوقتي/.test(index));
check("build stamp untouched by this slice",
  index.includes("const BUILD_STAMP = 'build r162 · 2026-12-31'"));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
