// Neighbor dialogue (Shahd): short Egyptian lines tied to standing + time +
// place, so bumping into a neighbor in the entrance/elevator/rooftop feels
// like a person, not a menu. Pure logic; the scene renders `line` in a speech
// bubble and `replies` as buttons, then applies the chosen reply's favor
// action through neighbors.applyFavor. No renderer dependency.
//
// Standing tiers reuse neighbors.helpAt thresholds exactly:
//   hostile <= -30 (complaint), cold < 0, neutral < 20,
//   warm >= 20 (borrow), close >= 40 (meal), family-like >= 60 (key/tip).
import { NEIGHBORS, neighborAt, type FavorAction, type NeighborId, type NeighborPlace, type Standing } from "./neighbors.ts";

export type StandingTier = "hostile" | "cold" | "neutral" | "warm" | "close" | "family_like";
export type DayPart = "fajr" | "morning" | "noon" | "afternoon" | "evening" | "night";

export function standingTier(standing: Standing, id: NeighborId): StandingTier {
  const s = Number.isFinite(standing?.[id]) ? standing[id] : 0;
  if (s <= -30) return "hostile";
  if (s < 0) return "cold";
  if (s < 20) return "neutral";
  if (s < 40) return "warm";
  if (s < 60) return "close";
  return "family_like";
}

export function dayPart(hour: number): DayPart {
  const h = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 12;
  if (h < 4.5) return "night";
  if (h < 7) return "fajr";
  if (h < 12) return "morning";
  if (h < 15) return "noon";
  if (h < 18) return "afternoon";
  if (h < 22) return "evening";
  return "night";
}

const GREETING: Record<DayPart, string> = {
  fajr: "صباح الفجر", morning: "صباح الخير", noon: "نهارك سعيد",
  afternoon: "مساء الخير", evening: "مساء النور", night: "ليلة سعيدة",
};

// One voice per neighbor: a signature line per tier. Time/place flavor is
// layered on top so the same neighbor does not repeat himself all day.
const VOICE: Record<NeighborId, Record<StandingTier, string[]>> = {
  hagg_mahmoud: {
    hostile: ["الدوشة بتاعتك وصلت للبواب يا ابني، خفّ شوية.", "إحنا ناس كبار وبننام بدري، راعي الجيرة."],
    cold: ["ربنا يهديك يا ابني.", "السلام لله... خد بالك من صوتك بالليل."],
    neutral: ["أهلًا يا ابني، عامل إيه في الشغل؟", "اقعد اشرب شاي، الدنيا مش مستاهلة جري."],
    warm: ["تعالى اقعد جنبي، هحكيلك عن الشارع ده زمان.", "لو احتجت حاجة أنا قاعد في المدخل على طول."],
    close: ["أمك دعتلي امبارح، ربنا يخليها لك. اتغديت؟", "انت بقيت زي ولادي خلاص."],
    family_like: ["بابي مفتوح لك وقت ما تحب، ولو احتجت توصيلة أنا موجود.", "لو ضاقت بيك الدنيا بابي مفتوح، فاهم؟"],
  },
  umm_karim: {
    hostile: ["أنا شايفة كل حاجة من البلكونة، والدوشة مش هتعدي.", "هكلم أمك لو الصوت علي تاني بالليل."],
    cold: ["صباح... خد بالك وانت طالع، السلم زلق.", "سمعت صوت امبارح، كان إيه ده؟"],
    neutral: ["ريحة الأكل وصلالك؟ عاملة محشي النهاردة.", "شفتك راجع متأخر امبارح، الشغل عامل إيه؟"],
    warm: ["خد الطبق ده لأمك، وقولها تسلم إيدك مقدمًا.", "لو احتجت سكر ولا ملح اخبط عليا."],
    close: ["تعالى اتعشى معانا، كريم بيحب قعدتك.", "انت الوحيد في العمارة اللي بيرد السلام بصوت عالي."],
    family_like: ["لو عايز تستلف لآخر الأسبوع قولي من غير كسوف.", "انت من أهل البيت خلاص يا حبيبي."],
  },
  ostaz_samy: {
    hostile: ["الهدوء حق للجيران، وده آخر تنبيه ودي.", "هضطر أكلم البواب رسميًا لو اتكررت الدوشة."],
    cold: ["صباح الخير. النوم بدري بيفرق في الشغل.", "خد بالك من صوت الباب وانت داخل بالليل."],
    neutral: ["عامل إيه؟ الشغل ماشي ولا الدنيا ضيقة؟", "القراءة ربع ساعة قبل النوم بتغير اليوم كله."],
    warm: ["لو ابنك أو أخوك محتاج درس، أنا موجود.", "شفتك بتساعد أم كريم في الشنط، دي أخلاق ولاد الأصول."],
    close: ["تعالى اشرب قهوة، هعرفك على ناس تنفعك في شغل.", "أنا واثق فيك، ودي مش كلمة بقولها لأي حد."],
    family_like: ["لو احتجت توصية في شغلانة، اسمي معاك.", "بابي مفتوح لك زي أخويا الصغير بالظبط."],
  },
  doaa_nurse: {
    hostile: ["أنا بنام بالنهار عشان وردية الليل، والدوشة دي بتقتلني.", "آخر مرة هطلب بهدوء: وطّي صوتك."],
    cold: ["معلش، راجعة من وردية ومش قادرة أتكلم.", "خد بالك، نومي بالنهار خفيف."],
    neutral: ["أهلًا، راجعة من المستشفى على طول.", "عامل إيه؟ وشك تعبان، بتنام كويس؟"],
    warm: ["لو حد في البيت تعب بالليل، اخبط عليا قبل ما تنزل.", "شكرًا إنك وطيت صوتك وانت طالع الصبح."],
    close: ["تعالى افطر معايا قبل الوردية، عاملة فول بالطحينة.", "انت جار يُعتمد عليه فعلًا."],
    family_like: ["لو احتجت حد يطمن على أهلك وانت في الشغل، أنا هنا.", "انت أخويا اللي ما خلفتوش أمي."],
  },
  karim_student: {
    hostile: ["يا عم أنا بذاكر فوق والدوشة واصلة للسطح!", "لو الصوت علي تاني هنزل للبواب بنفسي."],
    cold: ["أهلًا... معلش مركز في المذاكرة.", "السطح هادي النهاردة، خليه كده."],
    neutral: ["عامل إيه يا أسطى؟ الشغلانة ماشية؟", "طالع السطح أذاكر، الهوا فوق حلو."],
    warm: ["تعالى اقعد معايا فوق، هعملك شاي.", "لو موبايلك فصل، الشاحن عندي."],
    close: ["لو احتجت حاجة في العمارة كلمني على طول.", "انت صاحبي في العمارة دي خلاص."],
    family_like: ["السطح بتاعنا إحنا الاتنين، وقت ما تحب اطلع.", "لو احتجت فلوس لآخر الأسبوع، اللي معايا معاك."],
  },
  abu_fady: {
    hostile: ["صوتك بالليل أعلى من صوت الورشة يا جدع!", "هنتكلم عند البواب لو الدوشة ما وقفتش."],
    cold: ["أهلًا. خد بالك العربية واقفة قدام المدخل.", "صوتك واصلنا امبارح، خفّ حبة."],
    neutral: ["عامل إيه يا بطل؟ العربية محتاجة حاجة؟", "الورشة مفتوحة لحد المغرب، عدي عليا."],
    warm: ["لو عربيتك عطلت في أي حتة كلمني، أنا أجيلك.", "انت جدع، وده باين من تعاملك مع العمارة."],
    close: ["تعالى اتعشى معانا، فادي بيحبك.", "خصم الورشة ليك انت بس، ما تقولش لزبون."],
    family_like: ["لو الشغل وقف، الورشة محتاجة إيد أمينة زيك.", "انت من العيلة خلاص يا ابني."],
  },
};

// Place flavor appended when the meeting spot says something (elevator small
// talk is not rooftop talk). Kept short so bubbles stay one-two lines.
const PLACE_FLAVOR: Partial<Record<NeighborPlace, string[]>> = {
  elevator: ["الأسانسير بقى بطيء ولا أنا اللي مستعجل؟", "طالع ولا نازل؟"],
  entrance: ["المدخل ده أحلى قعدة في العمارة.", "شفت البواب؟ بدور عليه من الصبح."],
  stairs: ["السلم رياضة برضه.", "خد بالك، الدرجة التالتة مكسورة."],
  rooftop: ["هوا السطح ما يتعوضش.", "شايف الشارع من فوق عامل إزاي؟"],
  balcony: ["البلكونة دي عيني على الشارع كله.", "الجو حلو النهاردة، مش كده؟"],
};

export interface DialogueReply { text: string; action: FavorAction }
export interface Dialogue {
  id: NeighborId; name: string; tier: StandingTier; part: DayPart;
  place: NeighborPlace; activity: string; line: string; replies: DialogueReply[];
}

const REPLIES: Record<StandingTier, DialogueReply[]> = {
  hostile: [
    { text: "حقك عليا، هخد بالي", action: "greet" },
    { text: "امشي وسيبه", action: "ignore_greeting" },
  ],
  cold: [
    { text: "صباح النور، عامل إيه؟", action: "greet" },
    { text: "أهز راسي وأكمل طريقي", action: "ignore_greeting" },
  ],
  neutral: [
    { text: "الحمد لله، دعواتك", action: "greet" },
    { text: "أشيل معاك الشنط؟", action: "carry_bags" },
  ],
  warm: [
    { text: "ربنا يخليك لينا", action: "greet" },
    { text: "لو احتجت حاجة أنا موجود", action: "lend_sugar" },
  ],
  close: [
    { text: "انت من أهلي خلاص", action: "greet" },
    { text: "أي خدمة في البيت أنا أعملها", action: "fix_fuse" },
  ],
  family_like: [
    { text: "ربنا ما يحرمنا منك", action: "greet" },
    { text: "أنا تحت أمرك في أي وقت", action: "fix_fuse" },
  ],
};

/**
 * Deterministic dialogue for meeting `id` at `hour`. `seed` (day * 100 +
 * encounter count, say) rotates lines so repeats differ across days but a
 * save/reload at the same moment shows the same line. Returns null when the
 * neighbor is not encounterable then (asleep / out / at work): the scene
 * must not spawn a chat with someone who is not there.
 */
export function neighborDialogue(
  id: NeighborId, hour: number, standing: Standing, seed = 0,
): Dialogue | null {
  if (!Object.hasOwn(NEIGHBORS, id)) return null; // id فاسد من حفظ قديم ما يوقعش الحوار
  const block = neighborAt(id, Number.isFinite(hour) ? hour : 12);
  if (!["entrance", "elevator", "stairs", "rooftop", "balcony"].includes(block.place)) return null;
  const tier = standingTier(standing, id);
  const part = dayPart(hour);
  const lines = VOICE[id][tier];
  const s = Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : 0;
  const main = lines[s % lines.length];
  const flavor = PLACE_FLAVOR[block.place];
  const extra = flavor && s % 3 === 2 ? " " + flavor[s % flavor.length] : "";
  const greet = tier === "hostile" || tier === "cold" ? "" : GREETING[part] + " يا جارنا. ";
  return {
    id, name: NEIGHBORS[id].name, tier, part,
    place: block.place, activity: block.activity,
    line: greet + main + extra,
    replies: REPLIES[tier].map((r) => ({ ...r })),
  };
}

export const DIALOGUE_TIERS: StandingTier[] =
  ["hostile", "cold", "neutral", "warm", "close", "family_like"];

Object.freeze(DIALOGUE_TIERS);
