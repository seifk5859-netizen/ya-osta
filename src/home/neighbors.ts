// Neighbors of the hero's building (Shahd): who lives on which floor, when
// you bump into them (entrance / elevator / stairs / rooftop), and the small
// favor-and-reputation loop that makes the building feel alive.
// Pure logic, no renderer dependency. Schedules reuse the family.ts pattern:
// hour blocks [from,to) covering 0..24 with no gaps (tested).
import { rng } from "./family.ts";

export type NeighborId =
  | "hagg_mahmoud"   // floor 1, retired, mosque + balcony
  | "umm_karim"      // floor 2, widow, balcony watch + cooking smells
  | "ostaz_samy"     // floor 3, teacher, early riser
  | "doaa_nurse"     // floor 4, night-shift nurse
  | "karim_student"  // floor 5, university student, late nights
  | "abu_fady";      // floor 5, workshop owner, loud mornings

export type NeighborPlace =
  | "flat" | "balcony" | "entrance" | "elevator" | "stairs"
  | "rooftop" | "street" | "work" | "mosque" | "asleep";

export interface NeighborBlock { from: number; to: number; place: NeighborPlace; activity: string }
export interface Neighbor {
  id: NeighborId; name: string; floor: number; trait: string;
  schedule: NeighborBlock[];
}

const B = (from: number, to: number, place: NeighborPlace, activity: string): NeighborBlock =>
  ({ from, to, place, activity });

export const NEIGHBORS: Record<NeighborId, Neighbor> = {
  hagg_mahmoud: {
    id: "hagg_mahmoud", name: "الحاج محمود", floor: 1, trait: "بيصحى للفجر وبيقعد في المدخل",
    schedule: [
      B(0, 4.5, "asleep", "نوم"), B(4.5, 5.5, "mosque", "صلاة الفجر"),
      B(5.5, 8, "balcony", "شاي وجرنال"), B(8, 11, "entrance", "قعدة المدخل مع البواب"),
      B(11, 13, "flat", "راحة"), B(13, 14, "mosque", "الضهر"),
      B(14, 17, "flat", "قيلولة"), B(17, 19, "entrance", "قعدة العصاري"),
      B(19, 20.5, "mosque", "المغرب والعشا"), B(20.5, 22, "balcony", "سهرة بلكونة"),
      B(22, 24, "asleep", "نوم"),
    ],
  },
  umm_karim: {
    id: "umm_karim", name: "أم كريم", floor: 2, trait: "عينها على العمارة كلها من البلكونة",
    schedule: [
      B(0, 6, "asleep", "نوم"), B(6, 8, "balcony", "غسيل وبلكونة"),
      B(8, 11, "flat", "طبيخ وتنضيف"), B(11, 12.5, "street", "سوق"),
      B(12.5, 15, "flat", "غدا وراحة"), B(15, 18, "balcony", "شاي ومراقبة الشارع"),
      B(18, 21, "flat", "تلفزيون"), B(21, 22, "balcony", "هوا الليل"),
      B(22, 24, "asleep", "نوم"),
    ],
  },
  ostaz_samy: {
    id: "ostaz_samy", name: "الأستاذ سامي", floor: 3, trait: "مدرس، بيخرج بدري ويرجع بدري",
    schedule: [
      B(0, 5.5, "asleep", "نوم"), B(5.5, 6.5, "flat", "تجهيز"),
      B(6.5, 7, "stairs", "نازل على رجليه"), B(7, 14.5, "work", "مدرسة"),
      B(14.5, 15, "elevator", "طالع بالأسانسير"), B(15, 17, "flat", "غدا وتصحيح"),
      B(17, 19, "street", "دروس خصوصية"), B(19, 22, "flat", "عشا وتلفزيون"),
      B(22, 24, "asleep", "نوم"),
    ],
  },
  doaa_nurse: {
    id: "doaa_nurse", name: "دعاء", floor: 4, trait: "ممرضة ورديات ليل، نومها بالنهار",
    schedule: [
      B(0, 7, "work", "وردية ليل في المستشفى"), B(7, 7.5, "elevator", "راجعة تعبانة"),
      B(7.5, 15, "asleep", "نوم النهار"), B(15, 17, "flat", "صحيان وغدا"),
      B(17, 19, "balcony", "قهوة وبلكونة"), B(19, 21, "flat", "تجهيز للوردية"),
      B(21, 21.5, "stairs", "نازلة"), B(21.5, 24, "work", "وردية ليل"),
    ],
  },
  karim_student: {
    id: "karim_student", name: "كريم", floor: 5, trait: "طالب جامعة، سهر ومذاكرة على السطح",
    schedule: [
      B(0, 2, "rooftop", "مذاكرة على السطح"), B(2, 9, "asleep", "نوم"),
      B(9, 10, "flat", "صحيان وفطار"), B(10, 16, "work", "جامعة"),
      B(16, 17, "street", "كافيه مع صحابه"), B(17, 20, "flat", "مذاكرة"),
      B(20, 22, "rooftop", "هوا السطح"), B(22, 24, "flat", "مذاكرة ليل"),
    ],
  },
  abu_fady: {
    id: "abu_fady", name: "أبو فادي", floor: 5, trait: "صاحب ورشة، صوته عالي وقلبه أبيض",
    schedule: [
      B(0, 6, "asleep", "نوم"), B(6, 7, "flat", "فطار وصوت عالي"),
      B(7, 7.5, "entrance", "بيسخّن العربية"), B(7.5, 18, "work", "ورشة"),
      B(18, 18.5, "entrance", "راجع وبيسلّم على الكل"), B(18.5, 21, "flat", "عشا وعيلة"),
      B(21, 22, "balcony", "شيشة البلكونة"), B(22, 24, "asleep", "نوم"),
    ],
  },
};

export function neighborAt(id: NeighborId, hour: number): NeighborBlock {
  const safeHour = Number.isFinite(hour) ? hour : 12; // ساعة فاسدة من حفظ ما توقعش الجدول
  const h = ((safeHour % 24) + 24) % 24;
  if (!Object.hasOwn(NEIGHBORS, id)) return { from: 0, to: 24, place: "flat", activity: "" }; // unknown id from an old save: never throws, never encounterable
  const block = NEIGHBORS[id].schedule.find((b) => h >= b.from && h < b.to);
  if (!block) throw new Error(`neighbor schedule gap: ${id} @ ${h}`);
  return { ...block }; // copy: caller mutation must not corrupt the schedule
}

/** Places where the hero can actually run into a neighbor face to face. */
export const ENCOUNTER_PLACES: NeighborPlace[] = ["entrance", "elevator", "stairs", "rooftop", "balcony"];

/** Neighbors physically encounterable at an hour (not asleep / out). */
export function encounterableAt(hour: number): { id: NeighborId; place: NeighborPlace; activity: string }[] {
  return (Object.keys(NEIGHBORS) as NeighborId[])
    .map((id) => ({ id, ...neighborAt(id, hour) }))
    .filter((n) => ENCOUNTER_PLACES.includes(n.place))
    .map(({ id, place, activity }) => ({ id, place, activity }));
}

// --- Favor / reputation loop -------------------------------------------------
// Each neighbor has a standing with the hero (-100..100). Small daily-life
// actions move it; standing unlocks help (borrow, rooftop key, a ride tip)
// and, when negative, complaints that reach the bawab and the family.
export type FavorAction =
  | "greet" | "carry_bags" | "hold_elevator" | "lend_sugar" | "fix_fuse"
  | "noise_late" | "block_entrance" | "ignore_greeting";

export const FAVOR_DELTAS: Record<FavorAction, number> = {
  greet: 1, carry_bags: 6, hold_elevator: 3, lend_sugar: 4, fix_fuse: 10,
  noise_late: -8, block_entrance: -5, ignore_greeting: -2,
};

export interface Standing { [id: string]: number }
function plainMap(o: unknown): { [id: string]: number } {
  // A string/array standing spread into index keys ("0":"a"...) that then
  // got persisted; only a plain object carries over.
  return o && typeof o === "object" && !Array.isArray(o) ? { ...o } : {};
}
export function applyFavor(standing: Standing, id: NeighborId, action: FavorAction): Standing {
  const next = plainMap(standing);
  if (!Object.hasOwn(NEIGHBORS, id)) return next; // unknown/inherited id ("constructor") earns nothing
  const cur = Math.max(-100, Math.min(100, Number.isFinite(next[id]) ? next[id] : 0));
  const delta = Number.isFinite(FAVOR_DELTAS[action]) ? FAVOR_DELTAS[action] : 0; // فعل غير معروف ما يسممش السمعة بـNaN
  next[id] = Math.max(-100, Math.min(100, cur + delta));
  return next;
}

// --- One positive favor per neighbor per game day ---------------------------
// index.html wires neighbor replies straight into applyFavor + immediate
// re-render, so at 08:00 (only Hagg Mahmoud encounterable) 14 clicks capped
// his standing at 100 with persist() after each — proven by script. The host
// should route replies through applyFavorOnce with a persisted monotonic
// game-hour counter (totalHours, not hour-of-day) and persisted stamps.
// Negative actions always land (being rude is never on cooldown); a positive
// action at the 100 cap does not burn the stamp. Corrupt stamps never lock a
// neighbor forever: non-finite, or more than one cooldown ahead of now
// (impossible under a monotonic clock), are ignored; a stamp slightly ahead
// (clock stepped back) still blocks, so rewinding time cannot farm.
export interface FavorStamps { [id: string]: number }
export const FAVOR_COOLDOWN_HOURS = 24;
export type FavorOnceReason = "applied" | "cooldown" | "limit" | "invalid";
export interface FavorOnceResult {
  standing: Standing; stamps: FavorStamps; applied: boolean;
  delta: number; nextAt: number | null; reason: FavorOnceReason;
}
function usableStamp(stamps: FavorStamps, id: NeighborId, nowHours: number): number | null {
  const s = stamps?.[id];
  if (typeof s !== "number" || !Number.isFinite(s)) return null;
  if (s > nowHours + FAVOR_COOLDOWN_HOURS) return null; // ختم فاسد ما يقفلش الجار للأبد
  return s;
}
/** Hours until this neighbor can gain standing again; 0 = ready now. */
export function favorCooldownLeft(stamps: FavorStamps, id: NeighborId, nowHours: number): number {
  if (!Object.hasOwn(NEIGHBORS, id)) return 0;
  if (typeof nowHours !== "number" || !Number.isFinite(nowHours)) return FAVOR_COOLDOWN_HOURS;
  const s = usableStamp(stamps, id, nowHours);
  if (s === null) return 0;
  return Math.max(0, s + FAVOR_COOLDOWN_HOURS - nowHours);
}
export function applyFavorOnce(
  standing: Standing, stamps: FavorStamps, id: NeighborId,
  action: FavorAction, nowHours: number,
): FavorOnceResult {
  const noop = (reason: FavorOnceReason, nextAt: number | null = null): FavorOnceResult =>
    ({ standing, stamps, applied: false, delta: 0, nextAt, reason });
  if (!Object.hasOwn(NEIGHBORS, id) || !Object.hasOwn(FAVOR_DELTAS, action) || !Number.isFinite(FAVOR_DELTAS[action]) ||
      typeof nowHours !== "number" || !Number.isFinite(nowHours)) return noop("invalid");
  // Normalize corrupt out-of-range standing first, or delta is absurd
  // (9999 + greet = -9899) and the cooldown stamp burns on a "gain" that
  // lowered standing. At the real cap this is the limit case, no stamp.
  const cur = Math.max(-100, Math.min(100,
    Number.isFinite(standing?.[id]) ? standing[id] : 0));
  const wanted = FAVOR_DELTAS[action];
  const clamped = Math.max(-100, Math.min(100, cur + wanted));
  const delta = clamped - cur;
  if (wanted > 0) {
    const left = favorCooldownLeft(stamps, id, nowHours);
    if (left > 0) return noop("cooldown", nowHours + left);
    if (delta === 0) return noop("limit"); // عند السقف: ما تحرقش الختم على صفر
    return {
      standing: { ...plainMap(standing), [id]: clamped },
      stamps: { ...plainMap(stamps), [id]: nowHours },
      applied: true, delta, nextAt: nowHours + FAVOR_COOLDOWN_HOURS, reason: "applied",
    };
  }
  if (delta === 0) return noop("limit");
  return {
    standing: { ...plainMap(standing), [id]: clamped }, stamps,
    applied: true, delta, nextAt: null, reason: "applied",
  };
}

export type NeighborHelp = "borrow_small" | "rooftop_key" | "ride_tip" | "meal_invite" | "complaint";
/** What a neighbor does for/against the hero at their current standing. */
export function helpAt(standing: Standing, id: NeighborId): NeighborHelp[] {
  if (!Object.hasOwn(NEIGHBORS, id)) return []; // unknown id gets no help
  const s = Math.max(-100, Math.min(100,
    Number.isFinite(standing?.[id]) ? standing[id] : 0)); // standing فاضي من حفظ فاسد = صفر
  if (s <= -30) return ["complaint"];
  const out: NeighborHelp[] = [];
  if (s >= 20) out.push("borrow_small");
  if (s >= 40) out.push("meal_invite");
  if (s >= 60) out.push(id === "karim_student" ? "rooftop_key" : "ride_tip");
  return out;
}

// --- Daily neighbor event ----------------------------------------------------
// One seeded roll per day: a small building-life event the player can answer.
// Money amounts stay tiny vs Samah's economy (a borrow is 50–150 EGP and is
// repaid; it is NOT income and never touches dailyObligations).
export interface NeighborEvent {
  day: number; from: NeighborId; kind: "borrow" | "noise_complaint" | "food_gift" | "elevator_chat" | "fuse_out";
  amount: number; text: string;
}
export const NEIGHBOR_EVENT_CHANCE = 0.35;
const EVENT_TEXT: Record<NeighborEvent["kind"], string> = {
  borrow: "محتاج سلفة صغيرة لآخر الأسبوع",
  noise_complaint: "بيشتكي من دوشة امبارح بالليل",
  food_gift: "بعت طبق أكل سخن للبيت",
  elevator_chat: "حكى في الأسانسير عن شغلانة ممكن تنفعك",
  fuse_out: "الكهربا فصلت في الدور وعايز حد يشوف الفيوز",
};
// Same guard as family.ts: a rand() outside [0,1) or NaN must never yield
// an event with undefined from/kind/text or an out-of-range borrow amount.
function safeRoll(rand: () => number, nanValue: number): number {
  if (typeof rand !== "function") return nanValue; // missing rand must not throw
  const v = rand();
  if (!Number.isFinite(v)) return nanValue;
  return Math.min(1 - Number.EPSILON, Math.max(0, v));
}
export function neighborEvent(day: number, rand: () => number): NeighborEvent | null {
  if (safeRoll(rand, 1) >= NEIGHBOR_EVENT_CHANCE) return null;
  const ids = Object.keys(NEIGHBORS) as NeighborId[];
  const from = ids[Math.floor(safeRoll(rand, 0) * ids.length)];
  const kinds = Object.keys(EVENT_TEXT) as NeighborEvent["kind"][];
  const kind = kinds[Math.floor(safeRoll(rand, 0) * kinds.length)];
  const amount = kind === "borrow" ? 50 + Math.round(safeRoll(rand, 0) * 100) : 0;
  const d = typeof day === "number" && Number.isFinite(day) && day >= 1
    ? Math.floor(day) : 1; // same day normalization as duesOn/phone
  return { day: d, from, kind, amount, text: EVENT_TEXT[kind] };
}
export { rng };

// Frozen tables: FAVOR_DELTAS.greet = 100 made one greet worth +100, and
// pushing "flat" into ENCOUNTER_PLACES made encounterableAt return a
// neighbour whose dialogue is null (both proved by script).
Object.freeze(FAVOR_DELTAS);
Object.freeze(ENCOUNTER_PLACES);
for (const n of Object.values(NEIGHBORS)) {
  for (const b of n.schedule) Object.freeze(b);
  Object.freeze(n.schedule);
  Object.freeze(n);
}
Object.freeze(NEIGHBORS);
