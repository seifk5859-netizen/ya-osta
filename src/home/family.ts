// Family + bawab (بواب) daily schedules and home events (Shahd).
// Pure logic, no renderer dependency. Money constants come from economy.ts,
// which mirrors data/economy.json (Samah) — the single source of truth.
// Family requests here are the *events* behind ECONOMY.familyRequestChancePerDay;
// dailyObligations() already accrues their expected value, so a fired request
// is charged once against cash and never again on top of the sim net.
import { ECONOMY, dailyObligations } from "./economy.ts";

export type MemberId = "mother" | "father" | "sister" | "brother" | "bawab";
export type Place =
  | "home" | "kitchen" | "living" | "bedroom" | "balcony"
  | "school" | "work" | "market" | "street" | "entrance" | "elevator" | "asleep";

export interface ScheduleBlock { from: number; to: number; place: Place; activity: string }
/** Hour-of-day blocks [from,to) covering 0..24 with no gaps (tested). */
export const SCHEDULES: Record<MemberId, ScheduleBlock[]> = {
  mother: [
    { from: 0, to: 5.5, place: "asleep", activity: "نوم" },
    { from: 5.5, to: 7, place: "kitchen", activity: "فطار وتحضير سندويتشات" },
    { from: 7, to: 10, place: "home", activity: "تنضيف وغسيل" },
    { from: 10, to: 12, place: "market", activity: "سوق وخضار" },
    { from: 12, to: 15, place: "kitchen", activity: "طبيخ الغدا" },
    { from: 15, to: 17, place: "balcony", activity: "شاي وبلكونة" },
    { from: 17, to: 21, place: "living", activity: "تلفزيون ولمّة" },
    { from: 21, to: 22.5, place: "kitchen", activity: "عشا خفيف" },
    { from: 22.5, to: 24, place: "asleep", activity: "نوم" },
  ],
  father: [
    { from: 0, to: 6, place: "asleep", activity: "نوم" },
    { from: 6, to: 7, place: "home", activity: "فطار ولبس" },
    { from: 7, to: 15, place: "work", activity: "شغل" },
    { from: 15, to: 16, place: "street", activity: "راجع في المواصلات" },
    { from: 16, to: 18, place: "bedroom", activity: "قيلولة" },
    { from: 18, to: 22, place: "living", activity: "أخبار ودومينو" },
    { from: 22, to: 24, place: "asleep", activity: "نوم" },
  ],
  sister: [
    { from: 0, to: 6.5, place: "asleep", activity: "نوم" },
    { from: 6.5, to: 7.5, place: "home", activity: "تجهيز للمدرسة" },
    { from: 7.5, to: 14, place: "school", activity: "مدرسة" },
    { from: 14, to: 15, place: "street", activity: "راجعة مع صحابها" },
    { from: 15, to: 19, place: "bedroom", activity: "مذاكرة" },
    { from: 19, to: 22, place: "living", activity: "موبايل ومسلسل" },
    { from: 22, to: 24, place: "asleep", activity: "نوم" },
  ],
  brother: [
    { from: 0, to: 7, place: "asleep", activity: "نوم" },
    { from: 7, to: 8, place: "home", activity: "فطار على السريع" },
    { from: 8, to: 14.5, place: "school", activity: "مدرسة" },
    { from: 14.5, to: 17, place: "street", activity: "كورة في الشارع" },
    { from: 17, to: 20, place: "bedroom", activity: "واجب ولعب" },
    { from: 20, to: 23, place: "living", activity: "ماتش وتلفزيون" },
    { from: 23, to: 24, place: "asleep", activity: "نوم" },
  ],
  bawab: [
    { from: 0, to: 6, place: "entrance", activity: "نوم خفيف عند المدخل" },
    { from: 6, to: 9, place: "entrance", activity: "كنس المدخل واستقبال" },
    { from: 9, to: 12, place: "elevator", activity: "طلبات سكان وأسانسير" },
    { from: 12, to: 14, place: "entrance", activity: "غدا وشاي" },
    { from: 14, to: 18, place: "street", activity: "مشاوير للعمارة" },
    { from: 18, to: 23, place: "entrance", activity: "استقبال وحراسة" },
    { from: 23, to: 24, place: "entrance", activity: "قفل الباب" },
  ],
};

export function whereAt(member: MemberId, hour: number): ScheduleBlock {
  const safeHour = Number.isFinite(hour) ? hour : 12; // ساعة فاسدة من حفظ ما توقعش الجدول
  const h = ((safeHour % 24) + 24) % 24;
  if (!Object.hasOwn(SCHEDULES, member)) return { from: 0, to: 24, place: "street", activity: "" }; // unknown member from an old save: never throws
  const block = SCHEDULES[member].find((b) => h >= b.from && h < b.to);
  if (!block) throw new Error(`schedule gap: ${member} @ ${h}`);
  return { ...block }; // copy: caller mutation must not corrupt the schedule
}
/** Who is home (for greetings / family scenes) at an hour. */
export function homeAt(hour: number): MemberId[] {
  return (Object.keys(SCHEDULES) as MemberId[]).filter((m) => {
    const p = whereAt(m, hour).place;
    return p !== "school" && p !== "work" && p !== "market" && p !== "street";
  });
}

// Deterministic seeded RNG (mulberry32) so a save replays identically.
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface FamilyRequest { day: number; from: MemberId; amount: number; reason: string }
const REASONS: [MemberId, string][] = [
  ["mother", "خضار ولحمة للبيت"], ["mother", "دواء"], ["father", "فاتورة كهربا"],
  ["sister", "كتب ومصاريف مدرسة"], ["brother", "جزمة كورة"], ["mother", "أنبوبة غاز"],
];
/** One roll per day: fires with ECONOMY.familyRequestChancePerDay (20%),
 *  amount uniform in ECONOMY.familyRequestRange (100–400). */
// A rand() outside [0,1) — or NaN from a corrupt save — must never crash
// the roll or push the amount out of range. NaN on the fire roll = no fire.
function safeRoll(rand: () => number, nanValue: number): number {
  if (typeof rand !== "function") return nanValue; // missing rand must not throw
  const v = rand();
  if (!Number.isFinite(v)) return nanValue;
  return Math.min(1 - Number.EPSILON, Math.max(0, v));
}
export function familyRequest(day: number, rand: () => number): FamilyRequest | null {
  if (safeRoll(rand, 1) >= ECONOMY.familyRequestChancePerDay) return null;
  const [lo, hi] = ECONOMY.familyRequestRange;
  const amount = Math.round(lo + safeRoll(rand, 0) * (hi - lo));
  const [from, reason] = REASONS[Math.floor(safeRoll(rand, 0) * REASONS.length)];
  // Same day normalization as duesOn/phone: a NaN/fractional day fired a
  // money request stamped day:NaN, which no === dedupe can ever match.
  const d = typeof day === "number" && Number.isFinite(day) && day >= 1
    ? Math.floor(day) : 1;
  return { day: d, from, amount, reason };
}

export interface DueEvent { day: number; kind: "rent" | "installment"; amount: number }
/** Weekly dues: rent every 7 days from day 7; installment from day 11, weekly. */
export function duesOn(day: number): DueEvent[] {
  // يوم كسري من حفظ (elapsed-days float) لازم يطابق عرض التليفون اللي بيعمل floor:
  // من غير التطبيع ده الإيجار/القسط بيقعوا بصمت. فاسد/أقل من 1 = يوم 1 (لا مستحقات).
  const d = typeof day === "number" && Number.isFinite(day) && day >= 1 ? Math.floor(day) : 1;
  const out: DueEvent[] = [];
  if (d >= 7 && d % 7 === 0) out.push({ day: d, kind: "rent", amount: ECONOMY.rentWeekly });
  if (d >= ECONOMY.installmentFirstDueDay && (d - ECONOMY.installmentFirstDueDay) % 7 === 0)
    out.push({ day: d, kind: "installment", amount: ECONOMY.installmentWeekly });
  return out;
}
/** Cash the player should keep aside today so dues never bounce. */
export function reserveToday(day: number): number {
  const d = typeof day === "number" && Number.isFinite(day) && day >= 1 ? Math.floor(day) : 1; // same day normalization as duesOn/phone view
  return Math.round(dailyObligations(d).total);
}

// Frozen schedules: whereAt returns copies, and the table itself cannot
// be rewritten by a stray write.
for (const blocks of Object.values(SCHEDULES)) {
  for (const b of blocks) Object.freeze(b);
  Object.freeze(blocks);
}
Object.freeze(SCHEDULES);
