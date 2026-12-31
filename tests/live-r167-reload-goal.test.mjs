// r167: هدف/وقت بعد reload — عرض مستعاد معلق هدف صريح قبل الحاجات
// والمعاينة/التدريب، ويرجعان معلنين بعد رفض/انتهاء، ومهلة إلغاء
// الطلب تسافر مع الحفظ بسقف 20ث ولا تخفي عرضًا، وملخص الحفظ وتوست
// البدء يعلنان الوقت والهدف المحفوظين.
// Run: node tests/live-r167-reload-goal.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUS_LINES, TRUCK_LOADS, sanitizePrep, chooseBusLine, prepTarget,
  startTraining, chooseGoal } from '../src/modes/modes-story.mjs';
import { MOTORCYCLE_ROUTES } from '../src/modes/motorcycle-prep.mjs';
import { restoredTripDisposition } from '../src/ui/touha/phone-state.mjs';

const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
assert.match(idx, /build r188 ·/, 'build stamp untouched in this slice');
assert.match(sw, /const BUILD = 'r188-/, 'sw build untouched in this slice');

// --- محاكاة: pickup مقبول قبل reload + معاينة مختارة، ثم إعادة تحميل ---
const prep = chooseBusLine(sanitizePrep(null), 'corniche');
const survey = prepTarget(prep);
assert.equal(survey.kind, 'bus');
const base = { started: true, fuel: 80, energy: 100, damage: 0,
  gasPoint: { x: 1, z: 1 }, mechanic: { name: 'ورشة', x: 2, z: 2 },
  foodGoal: { kind: 'food', label: 'كشري', x: 3, z: 3 }, prepTarget: survey };
const passenger = { name: 'الحاج محمود', dest: 'عنوان على الكورنيش',
  at: { x: 4, z: 4 }, to: { x: 5, z: 5 } };
assert.equal(chooseGoal({ ...base, passenger, phase: 'pickup' }).key, 'pickup',
  'accepted passenger is the goal before reload');
// الحفظ يسافر phase=pickup، والاستعادة ترجعه عرضًا لا قبولًا تلقائيًا
const savedTrip = JSON.parse(JSON.stringify({ phase: 'pickup', kind: 'job' }));
assert.equal(restoredTripDisposition(savedTrip.phase), 'offer');
const restoredOffer = { kind: 'job', name: passenger.name,
  dest: passenger.dest, restored: true };
// بعد reload: العرض المستعاد + معاينة + حاجات ملحة = هدف offer صريح
const g = chooseGoal({ ...base, fuel: 5, energy: 5, damage: 90,
  offer: restoredOffer });
assert.equal(g.key, 'offer', 'restored offer outranks needs and prep');
assert.equal(g.x, null); assert.equal(g.z, null); // بلا نقطة ملاحة
assert.match(g.objective, /عرضك المحفوظ لسه مستنيك/);
assert.match(g.objective, /المعاينة\/التدريب واقفين لحد ما تقرر/);
assert.match(g.reason, /إعادة التحميل/);
// الراكب المقبول يفضل قبل العرض لو اتمررا معًا (ترتيب صريح)
assert.equal(chooseGoal({ ...base, passenger, phase: 'pickup',
  offer: restoredOffer }).key, 'pickup');
// عرض عادي معروض (مش مستعاد) نفس الأولوية بنصه
const live = chooseGoal({ ...base, offer: { ...restoredOffer, restored: false } });
assert.equal(live.key, 'offer');
assert.match(live.objective, /عندك عرض مستني قرارك/);
assert.match(live.objective, /المعاينة\/التدريب واقفين لحد ما تقرر/);
// دليفري مستعاد يتسمى بطلبه ومحله
const del = chooseGoal({ ...base, offer: { kind: 'delivery',
  shopName: 'مطعم النور', dest: 'عنوان عند السوق', restored: true } });
assert.equal(del.key, 'offer');
assert.match(del.objective, /طلب مطعم النور/);

// --- رفض/انتهاء: المعاينة ترجع، والتدريب كذلك ---
const afterReject = chooseGoal(base);
assert.equal(afterReject.key, 'prep', 'survey goal returns after reject');
assert.equal(afterReject.label, survey.label);
const trainState = startTraining(
  sanitizePrep({ busDone: { corniche: 1 } }), 'bus', 'corniche');
const training = prepTarget(trainState);
assert.equal(training.training, true);
assert.equal(chooseGoal({ ...base, prepTarget: training,
  offer: restoredOffer }).key, 'offer', 'offer pauses training goal too');
assert.equal(chooseGoal({ ...base, prepTarget: training }).key, 'training',
  'training goal returns after reject/expire');

// --- مهلة إلغاء الطلب لا تخفي عرضًا، وتخفي المعاينة وحدها ---
assert.equal(chooseGoal({ ...base, suppressPrep: true,
  offer: restoredOffer }).key, 'offer', 'prep hold never hides an offer');
assert.equal(chooseGoal({ ...base, suppressPrep: true }).key, 'waiting',
  'prep hold still suppresses prep alone (r162)');

// --- توصيل المضيف: المعروض/المستعاد المعلق فقط ---
assert.ok(idx.includes('offer: pendingOffer167()'),
  'host feeds pending offer into chooseGoal');
assert.ok(idx.includes('!(offerCandidate.offered || restoredOfferPending)'),
  'only displayed or restored-pending offer becomes the goal, not a queued candidate');
assert.ok(idx.includes('if (pendingOffer167()) { hideBeacon(); return false; }'),
  'showPrepObjectiveIfIdle cannot stomp the offer objective or leave its beacon');
assert.ok(idx.includes("if (currentGoal.key === 'offer') { hideBeacon();"),
  'goal loop hides prep beacon and rewrites job text behind an offer');
assert.ok((idx.match(/!pendingOffer167\(\)/g) || []).length >= 2,
  'prep/training stepping itself pauses while an offer is pending');
assert.ok((idx.match(/بعد ما تقرر في العرض المعلّق/g) || []).length >= 4,
  'choosing prep/training during an offer no longer claims the goal is on it now');

// --- رفض/انتهاء يرجعان المعاينة بتوست معلن في كل المسارات ---
assert.ok((idx.match(/offerGoneToast167\(/g) || []).length >= 6,
  'fallback decline/expire, phone decline/expire/cancel/stuck all announce prep return');
assert.ok(idx.includes('رجع هدف ${t.training ? \'التدريب\' : \'المعاينة\'}: ${t.label}'),
  'prep-return toast names the returning survey/training');
assert.ok(idx.includes("r?.expired ? 'العرض راح عليك ⏰' : 'رفضت العرض ❌'"),
  'phone expiry is announced as expiry, not as a rejection');

// --- ملخص الحفظ: الوقت والهدف، والأسماء مرآة بيانات المودات ---
assert.ok(idx.includes('— الوقت ${hh167}:${mm167} — الهدف: ${goal167}'),
  'save summary carries HH:MM and the saved goal');
for (const item of [...BUS_LINES, ...TRUCK_LOADS, ...MOTORCYCLE_ROUTES])
  assert.ok(idx.includes(`'${item.name}'`),
    `save-summary name map mirrors modes data: ${item.name}`);
assert.ok(idx.includes("عرضك المحفوظ مستني قبولك أو رفضك"),
  'summary names a restored offer as the goal');
assert.ok(idx.includes('تدريب وردية') && idx.includes('معاينة مسار موتوسيكل'),
  'summary names saved training/survey goals (bus/truck/motorcycle prep by taxi)');

// --- توست البدء: ساعة/يوم الحفظ + اسم الهدف، ولا يدهسه تبديل الهدف ---
assert.ok(idx.includes('الساعة ${hh167}:${mm167} يوم ${day167} من حفظك اللي فات — الوقت ما اتغيرش في إعادة التحميل'),
  'start toast announces saved clock/day unchanged by reload');
assert.ok(idx.includes('هدفك المحفوظ: ${savedTarget167.label}'),
  'start toast names saved prep/training goal when no trip interrupts it');
assert.ok(idx.includes('!restored && !restoredOfferPending'),
  'saved prep name only when no restored trip/offer owns the goal');
assert.ok(idx.includes('startToastHoldUntil167 = performance.now() + 3400'),
  'start toast holds its full lifetime');
assert.ok(idx.includes('performance.now() >= startToastHoldUntil167'),
  'goal-switch toast cannot stomp the start toast on the first frame');

// --- مهلة الإلغاء تسافر مع الحفظ وتستعاد بسقف 20 ثانية ---
assert.ok(idx.includes('prepHoldUntil: prepGoalHoldUntil162 > Date.now() ? Math.min(prepGoalHoldUntil162, Date.now() + 20000) : 0'),
  'payload saves the prep hold capped at 20s');
assert.ok(idx.includes('Math.max(0, Math.min(finiteNum(save.prepHoldUntil) || 0, Date.now() + 20000))'),
  'restore caps the saved hold at 20s from now');
{ // محاكاة صيغة الاستعادة نفسها: مستقبل فاسد يقص، وقريب يفضل، ومنتهي يموت
  const now = 1_700_000_000_000;
  const restore = saved => Math.max(0, Math.min(saved || 0, now + 20000));
  assert.equal(restore(now + 10 * 60_000), now + 20000);
  assert.equal(restore(now + 15_000), now + 15_000);
  assert.ok(restore(now - 5_000) <= now, 'expired hold does not resurrect');
  assert.equal(restore(NaN), 0);
}

console.log('live-r167-reload-goal: OK');
