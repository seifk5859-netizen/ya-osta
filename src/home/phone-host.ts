// Phone host content for the home slice (Shahd), built for Touha's
// hostSlot(el, app) contract (hud.mjs rounds 25-27): the neighbours/home
// content lives inside the phone panel instead of being lost with
// hideLegacy. Since round 26/27 hostSlot fires only on open/app switch,
// NOT on every sync; fresh content needs an explicit touha.refreshHost().
// Mokhtar wires it in one place, e.g.
//   let touha;
//   touha = attachTouhaUi({ ..., hostSlot: createHomeHostSlot(
//     () => game,
//     (r) => { game.neighborStanding =
//                applyFavorOnce(...).standing; // 24h favour cap, see neighbors.ts
//              game.neighborRepliedAt =
//                markNeighborReply(game.neighborRepliedAt, r);
//              game.neighborEncounters++; persist(); },
//     () => touha?.refreshHost()) });
// State shape matches index.html's game object: { day, hour,
// neighborStanding, neighborEncounters, neighborRepliedAt }.
// neighborRepliedAt maps neighbour id -> absolute game hour of the last
// reply; a neighbour answered within REPLY_COOLDOWN_HOURS shows no reply
// buttons, so refreshHost after each answer cannot farm favour by
// rotating through the encounterable neighbours in the same hour.
// Corrupt-save values sanitize
// instead of throwing, same as the rest of the slice. Rendering uses
// textContent only (never innerHTML) and is idempotent: each call
// rebuilds the host element. Reply buttons are one-shot per render, so
// a stale panel can never farm favour by repeated clicks.

import { homeAt, duesOn, reserveToday } from "./family.ts";
import type { MemberId } from "./family.ts";
import { encounterableAt, NEIGHBORS } from "./neighbors.ts";
import type { NeighborId, NeighborPlace, Standing, FavorAction } from "./neighbors.ts";
import { neighborDialogue } from "./dialogue.ts";
import type { Dialogue } from "./dialogue.ts";

export interface HomePhoneState {
  day?: number;
  hour?: number;
  neighborStanding?: Standing;
  neighborEncounters?: number;
  /** Neighbour id -> absolute game hour ((day-1)*24+hour) of last reply. */
  neighborRepliedAt?: Partial<Record<NeighborId, number>>;
}

/** Game hours before the same neighbour can be answered again. */
export const REPLY_COOLDOWN_HOURS = 6;

export interface HomePhoneView {
  day: number;
  hour: number;
  /** Arabic summary lines: who is home, next due, today's reserve. */
  lines: string[];
  /** The neighbour encounterable right now, or null when nobody is. */
  neighbor: Dialogue | null;
  neighborPlaceAr: string | null;
  neighborStanding: number;
  /** False while the shown neighbour is inside the reply cooldown. */
  canReply: boolean;
  /** Whole game hours until replying again (0 when canReply). */
  replyCooldownHours: number;
}

const MEMBER_AR: Record<MemberId, string> = {
  mother: "الأم", father: "الأب", sister: "الأخت", brother: "الأخ", bawab: "البواب",
};
const PLACE_AR: Record<NeighborPlace, string> = {
  entrance: "المدخل", elevator: "الأسانسير", stairs: "السلم",
  rooftop: "السطح", balcony: "البلكونة", flat: "شقته", street: "الشارع",
  work: "الشغل", mosque: "الجامع", asleep: "نايم",
};
const DUE_AR = { rent: "إيجار", installment: "قسط العربية" } as const;

function safeDay(day: unknown): number {
  return typeof day === "number" && Number.isFinite(day) && day >= 1
    ? Math.floor(day) : 1;
}
function safeHour(hour: unknown): number {
  const h = typeof hour === "number" && Number.isFinite(hour) ? hour : 12;
  return ((h % 24) + 24) % 24;
}
function safeCount(n: unknown): number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function absoluteHour(day: number, hour: number): number {
  return (day - 1) * 24 + hour;
}

/**
 * Whole game hours left in this neighbour's reply cooldown (0 = free).
 * A last-reply stamp more than the cooldown in the future is corrupt
 * (clock moved backwards / hand-edited save) and is ignored, so a bad
 * stamp can never lock a neighbour out for longer than the cooldown.
 */
export function neighborReplyCooldownLeft(
  state: HomePhoneState | null | undefined,
  id: NeighborId,
): number {
  const s: HomePhoneState = state && typeof state === "object" ? state : {};
  const stamps = s.neighborRepliedAt;
  const last = stamps && typeof stamps === "object" ? stamps[id] : undefined;
  if (typeof last !== "number" || !Number.isFinite(last)) return 0;
  const elapsed = absoluteHour(safeDay(s.day), safeHour(s.hour)) - last;
  if (elapsed < -REPLY_COOLDOWN_HOURS) return 0; // corrupt future stamp
  const left = REPLY_COOLDOWN_HOURS - elapsed;
  return left > 0 ? Math.ceil(left) : 0;
}

/**
 * Pure: returns the neighborRepliedAt map with this reply stamped, for
 * the host to persist (game.neighborRepliedAt = markNeighborReply(...)).
 * Never mutates the input; corrupt entries are dropped.
 */
export function markNeighborReply(
  repliedAt: Partial<Record<NeighborId, number>> | null | undefined,
  reply: HomeHostReply,
): Partial<Record<NeighborId, number>> {
  const out: Partial<Record<NeighborId, number>> = {};
  if (repliedAt && typeof repliedAt === "object") {
    for (const [k, v] of Object.entries(repliedAt)) {
      // Known neighbours only: corrupt/unknown ids (and a reply with a
      // missing id) used to be kept and persisted forever (proved).
      if (Object.hasOwn(NEIGHBORS, k) &&
          typeof v === "number" && Number.isFinite(v)) {
        out[k as NeighborId] = v;
      }
    }
  }
  if (reply && Object.hasOwn(NEIGHBORS, reply.id) &&
      typeof reply.at === "number" && Number.isFinite(reply.at)) {
    out[reply.id] = reply.at;
  }
  return out;
}

/** Pure view model for the phone's family app. No DOM, no mutation. */
export function homePhoneView(state: HomePhoneState | null | undefined): HomePhoneView {
  const s: HomePhoneState = state && typeof state === "object" ? state : {};
  const day = safeDay(s.day);
  const hour = safeHour(s.hour);
  const encounters = safeCount(s.neighborEncounters);
  const standing: Standing =
    s.neighborStanding && typeof s.neighborStanding === "object"
      ? s.neighborStanding : {};

  const home = homeAt(hour).map((m) => MEMBER_AR[m]);
  const lines: string[] = [
    home.length ? `موجودين في العمارة دلوقتي: ${home.join("، ")}` : "العمارة فاضية دلوقتي",
  ];

  const today = duesOn(day);
  if (today.length) {
    lines.push(
      "مستحق النهاردة: " +
        today.map((d) => `${DUE_AR[d.kind]} ${d.amount} جنيه`).join(" + "),
    );
  } else {
    for (let ahead = 1; ahead <= 14; ahead++) {
      const next = duesOn(day + ahead);
      if (next.length) {
        lines.push(
          "أقرب مستحق: " +
            next.map((d) => `${DUE_AR[d.kind]} ${d.amount} جنيه`).join(" + ") +
            ` (يوم ${day + ahead})`,
        );
        break;
      }
    }
  }
  lines.push(`احتياطي البيت النهاردة: حوالي ${reserveToday(day)} جنيه`);

  // Same pick as index.html's renderNeighbor, so both surfaces agree.
  const here = encounterableAt(hour);
  let neighbor: Dialogue | null = null;
  if (here.length) {
    // Rotate from the encounter pick, but skip neighbours inside their
    // reply cooldown: showing a cooled neighbour with no buttons while
    // others are free dead-ends the phone for the whole cooldown
    // (encounters only advances on a reply). All cooled = show the pick.
    const start = encounters % here.length;
    let pick = here[start];
    for (let i = 0; i < here.length; i++) {
      const cand = here[(start + i) % here.length];
      if (neighborReplyCooldownLeft(s, cand.id) === 0) { pick = cand; break; }
    }
    neighbor = neighborDialogue(
      pick.id, hour, standing, Math.floor(hour * 2) + encounters,
    );
  }
  const rawStanding = neighbor ? standing[neighbor.id] : 0;
  return {
    day,
    hour,
    lines,
    neighbor,
    neighborPlaceAr: neighbor ? PLACE_AR[neighbor.place] : null,
    neighborStanding:
      typeof rawStanding === "number" && Number.isFinite(rawStanding)
        ? Math.max(-100, Math.min(100, Math.trunc(rawStanding))) : 0,
    replyCooldownHours: neighbor
      ? neighborReplyCooldownLeft(s, neighbor.id) : 0,
    canReply: !!neighbor && neighborReplyCooldownLeft(s, neighbor.id) === 0,
  };
}

export interface HomeHostReply {
  id: NeighborId;
  action: FavorAction;
  /** Absolute game hour of the reply; persist via markNeighborReply. */
  at: number;
}

/**
 * Render into Touha's host element. Shows only in the family app (or when
 * app is null/undefined, for a standalone mount); other apps clear the
 * host so home content never leaks across tabs. Returns the view either
 * way, and never throws on a missing/broken element.
 */
export function renderHomeHost(
  el: unknown,
  app: string | null | undefined,
  state: HomePhoneState | null | undefined,
  onReply?: (reply: HomeHostReply) => void,
): HomePhoneView {
  const view = homePhoneView(state);
  const host = el as {
    ownerDocument?: { createElement(tag: string): any };
    replaceChildren?: (...nodes: any[]) => void;
    appendChild?: (node: any) => void;
    textContent?: string;
  } | null;
  if (!host || typeof host !== "object") return view;
  try {
    if (typeof host.replaceChildren === "function") host.replaceChildren();
    else host.textContent = "";
    if (app != null && app !== "family") return view;
    const doc = host.ownerDocument;
    if (!doc || typeof doc.createElement !== "function") return view;

    const add = (tag: string, text: string): any => {
      const node = doc.createElement(tag);
      node.textContent = text;
      host.appendChild?.(node);
      return node;
    };
    add("div", "البيت والجيران 🏠");
    for (const line of view.lines) add("div", line);
    if (view.neighbor) {
      add(
        "div",
        `${view.neighbor.name} في ${view.neighborPlaceAr} — سمعتك عنده ${view.neighborStanding}`,
      );
      add("div", `«${view.neighbor.line}»`);
      if (!view.canReply) {
        add("div",
          `لسه مكلم ${view.neighbor.name} من شوية، سيبه في حاله ` +
          `وارجعله بعد حوالي ${view.replyCooldownHours} ساعة لعب.`);
      }
      const buttons: any[] = [];
      let answered = false; // one reply per render: hostSlot no longer
      // refires on sync (round 26/27), so live buttons would farm favour
      for (const reply of view.canReply ? view.neighbor.replies : []) {
        const btn = add("button", reply.text);
        buttons.push(btn);
        btn.type = "button";
        if (btn.style) {
          btn.style.minHeight = "48px";
          btn.style.width = "100%";
          btn.style.marginTop = "6px";
        }
        btn.onclick = () => {
          if (answered) return;
          answered = true;
          for (const b of buttons) { try { b.disabled = true; } catch {} }
          try { onReply?.({ id: view.neighbor!.id, action: reply.action,
            at: absoluteHour(view.day, view.hour) }); }
          catch { /* host content must never break the panel render */ }
        };
      }
    } else {
      add("div", "مفيش جار قابل للمقابلة دلوقتي، كل واحد في حاله.");
    }
  } catch { /* a broken host element leaves the panel usable */ }
  return view;
}

/**
 * Staleness key for the rendered content. While the family app stays
 * open, time passing (hour/day/standing changes) does not refire
 * hostSlot; the host compares this key on its own sync tick and calls
 * touha.refreshHost() when it changes.
 */
export function homeHostKey(
  state: HomePhoneState | null | undefined,
): string {
  const view = homePhoneView(state);
  // Whole neighbour object, not id+line: place/tier/replies are rendered
  // too, and a place-only change (entrance 18h -> balcony 21h, same line)
  // must still change the key or refreshHost never fires.
  // Day/hour included: without them the key was identical next day at
  // the same hour, so a stale panel kept yesterday's buttons and stamped
  // replies with yesterday's absolute hour, zeroing the cooldown.
  // Whole hour only: a fractional game hour changed the key every tick
  // (60 distinct keys in one hour, proved) while the rendered content was
  // identical, churning refreshHost and replacing buttons under a finger.
  // Intra-hour changes still show via neighbor/lines/canReply/cooldown.
  return JSON.stringify([view.day, Math.floor(view.hour), view.lines, view.neighbor, view.neighborPlaceAr,
    view.neighborStanding, view.canReply, view.replyCooldownHours]);
}

/**
 * Ready-made hostSlot for attachTouhaUi: renders from live state and,
 * after a reply, asks the host to refresh (touha.refreshHost) so the
 * next neighbour/standing shows instead of the answered one. `refresh`
 * is called lazily, so it may close over the not-yet-assigned touha
 * handle. Nothing here throws into Touha's panel render.
 */
export function createHomeHostSlot(
  getState:
    | HomePhoneState
    | (() => HomePhoneState | null | undefined)
    | null
    | undefined,
  onReply?: (reply: HomeHostReply) => void,
  refresh?: () => void,
): ((el: unknown, app: string | null | undefined) => HomePhoneView) &
    { reset: () => void } {
  // Session guard: even if the host forgets to persist
  // neighborRepliedAt, replies made through this slot still cool down,
  // so refreshHost rotation cannot farm favour within the session.
  const sessionRepliedAt: Partial<Record<NeighborId, number>> = {};
  const slot = (el: unknown, app: string | null | undefined): HomePhoneView => {
    let state: HomePhoneState | null | undefined;
    try {
      state = typeof getState === "function" ? getState() : getState;
    } catch { state = null; }
    const merged: HomePhoneState = {
      ...(state && typeof state === "object" ? state : {}),
      neighborRepliedAt: {
        ...sessionRepliedAt,
        ...(state?.neighborRepliedAt ?? {}),
      },
    };
    // The stamp that actually cools down wins. Comparing stamps
    // numerically let a corrupt persisted stamp (far-future, NaN,
    // Infinity) beat the session stamp, after which the cooldown
    // check ignored the corrupt one and the session guard vanished:
    // favour farming again despite both guards. Compare the
    // cooldown each stamp really produces instead.
    for (const [k, v] of Object.entries(sessionRepliedAt)) {
      const id = k as NeighborId;
      if (typeof v !== "number") continue;
      const persistedLeft = neighborReplyCooldownLeft(merged, id);
      const sessionLeft = neighborReplyCooldownLeft(
        { ...merged, neighborRepliedAt: { [id]: v } }, id);
      if (sessionLeft > persistedLeft) merged.neighborRepliedAt![id] = v;
    }
    return renderHomeHost(el, app, merged, (reply) => {
      if (neighborReplyCooldownLeft(merged, reply.id) > 0) return;
      sessionRepliedAt[reply.id] = reply.at;
      try { onReply?.(reply); } catch { /* host handler must not break us */ }
      try { refresh?.(); } catch { /* refresh is best-effort */ }
    });
  };
  // Host calls reset() on new game / save load: without it the session
  // guard cooled a neighbour in a brand-new game (proved by script).
  slot.reset = () => {
    for (const k of Object.keys(sessionRepliedAt))
      delete sessionRepliedAt[k as NeighborId];
  };
  return slot;
}
