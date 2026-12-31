// Run: node tests/reverse-beeper.test.mjs  (from repo root)
// بيب الرجوع تجهيزة نقل/ميكروباص/أتوبيس بس: التاكسي السيدان
// والموتوسيكل كانا يبيّبان طول الرجوع كأنهما عربية نقل.
import { readFileSync } from "node:fs";
import { reverseBeeperFor } from "../src/ui/touha/mount.mjs";
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "ok" : "FAIL"} ${name}`); };

check("heavy vehicles beep in reverse",
  reverseBeeperFor("truck") && reverseBeeperFor("microbus") && reverseBeeperFor("bus"));
check("taxi sedan and motorcycle never beep",
  !reverseBeeperFor("car") && !reverseBeeperFor("motorcycle"));
check("corrupt/absent type is silent, never throws",
  !reverseBeeperFor(undefined) && !reverseBeeperFor(null) &&
  !reverseBeeperFor("") && !reverseBeeperFor(42) &&
  !reverseBeeperFor("__proto__") && !reverseBeeperFor("Truck"));

// الحارس النصي: نداء الصوت في mount مربوط بالبوابة فعلًا،
// فلا يرجع بيب التاكسي بتعديل لاحق بلا ما الاختبار يقع.
const mount = readFileSync(new URL("../src/ui/touha/mount.mjs", import.meta.url), "utf8");
check("mount gates the reverseBeep call on vehicle type",
  /reverseBeeperFor\(fr\.vehicleType\)[^\n]*reverseBeep/.test(mount));
check("exactly one reverseBeep call site in mount",
  (mount.match(/sfx\('reverseBeep'\)/g) || []).length === 1);

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
