// Regression: مراجعة أمان/عيوب r151 (c9eb761) — تحميل/بدء/سواقة/حفظ.
// 1) fail() بعد الجاهزية بلا force كانت no-op فزر البدء يعلق بلا رسالة.
// 2) TypeError من undefined أثناء الإقلاع كان «غير قاتل» فيعلّق اللودر
//    45ث ثم رسالة شبكة مضللة بدل سبب الكود الصريح.
// 3) data/vehicles.json كان يُتبنى خامًا بعكس economy/shops؛ نسخة
//    مختلطة/فاسدة تزرع NaN في نموذج السواقة فتتجمد العربية.
// 4) جودة فاسدة من حفظ الهاتف كانت تعدي كـhigh على الديسكتوب.
// 5) shops.json فاسد (types غير مصفوفة/سلعة null) كان يرمي في then
//    أو كل فريم في interactContext فيقف الرسم قرب المحل.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// 1) بدء فاشل بعد جاهزية: force=true حتى تظهر الرسالة وزر الإعادة.
assert.match(html, /fail\('الوردية ما بدأتش[^']*', true\)/,
  'start failure after ready must force fail (was a no-op)');
assert.doesNotMatch(html, /fail\('الوردية ما بدأتش[^']*'\);/,
  'unforced start-failure fail() must not return');

// 2) fatalCodeError: استخرج الريجكس نفسه واختبره وظيفيًا.
const fatalSrc = html.match(/function fatalCodeError\(msg\) \{[\s\S]*?return \/(.+)\/\.test/);
assert.ok(fatalSrc, 'fatalCodeError regex present');
const fatal = new RegExp(fatalSrc[1]);
for (const msg of [
  'best is not defined',
  "Cannot read properties of undefined (reading 'x')",
  "Cannot read properties of null (reading 'x')",
  "Cannot set properties of undefined (setting 'x')",
  'foo.bar is not a function',
  'SyntaxError: Unexpected token',
]) assert.ok(fatal.test(msg), `fatal: ${msg}`);
for (const msg of ['Failed to fetch', 'The user aborted a request', ''])
  assert.ok(!fatal.test(msg), `non-fatal: ${msg}`);

// 3) vehicles.json: تنقية بنطاقات قبل التبني، ولا تبنٍّ خام للمواصفة.
assert.match(html, /const sane = \(v, lo, hi\) => \{ const n = finiteNum\(v\);/,
  'vehicles.json values sanitized via finiteNum');
assert.match(html, /\[top, brake, grip, power, mass, tank, wheelbase\]\.some\(v => v === null\)\) return;/,
  'any insane vehicle field keeps the mirror spec');
assert.doesNotMatch(html, /vehicle\.spec = taxi;/,
  'raw file spec must never be adopted');
assert.doesNotMatch(html, /taxi\.physics\.top_speed_kmh \/ 3\.6/,
  'raw top speed must not reach vehicleParams');

// 4) جودة محفوظة بقائمة بيضاء قبل initialQuality.
assert.match(html,
  /\['low', 'medium', 'high'\]\.includes\(savedQuality\)\) savedQuality = null;/,
  'saved quality whitelisted');

// 5) shops.json: types مصفوفة وعناصر سليمة فقط، وسلعة فاسدة = null.
assert.match(html, /Array\.isArray\(d\.types\) \? d\.types : \[\]/,
  'shops types must be an array');
assert.doesNotMatch(html, /for \(const t of d\.types \|\| \[\]\) DATA\.shopTypes\[t\.id\] = t;/,
  'raw shops types loop must not return');
assert.match(html, /!Array\.isArray\(t\?\.inventory\)/,
  'inventory must be an array');
assert.match(html, /!item \|\| typeof item !== 'object'/,
  'null inventory item returns null offer instead of throwing');

console.log('review-r151 PASS');
