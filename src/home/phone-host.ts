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
//                applyFavor(game.neighborStanding, r.id, r.action);
//              game.neighborEncounters++; persist(); },
//     () => touha?.refreshHost()) });
// State shape matches index.html's game object: { day, hour,
// neighborStanding, neighborEncounters }. Corrupt-save values sanitize
// instead of throwing, same as the rest of the slice. Rendering uses
// textContent only (never innerHTML) and is idempotent: each call
// rebuilds the host element. Reply buttons are one-shot per render, so
// a stale panel can never farm favour by repeated clicks.

import { homeAt, duesOn, reserveToday } from "./family.ts";
import type { MemberId } from "./family.ts";
import { encounterableAt } from "./neighbors.ts";
import type { NeighborId, NeighborPlace, Standing, FavorAction } from "./neighbors.ts";
import { neighborDialogue } from "./dialogue.ts";
import type { Dialogue } from "./dialogue.ts";

export interface HomePhoneState {
  day?: number;
  hour?: number;
  neighborStanding?: Standing;
  neighborEncounters?: number;
}

export interface HomePhoneView {
  day: number;
  hour: number;
  /** Arabic summary lines: who is home, next due, today's reserve. */
  lines: string[];
  /** The neighbour encounterable right now, or null when nobody is. */
  neighbor: Dialogue | null;
  neighborPlaceAr: string | null;
  neighborStanding: number;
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
    const pick = here[encounters % here.length];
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
        ? Math.max(-100, Math.min(100, Math.round(rawStanding))) : 0,
  };
}

export interface HomeHostReply {
  id: NeighborId;
  action: FavorAction;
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
      const buttons: any[] = [];
      let answered = false; // one reply per render: hostSlot no longer
      // refires on sync (round 26/27), so live buttons would farm favour
      for (const reply of view.neighbor.replies) {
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
          try { onReply?.({ id: view.neighbor!.id, action: reply.action }); }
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
  return JSON.stringify([view.lines, view.neighbor, view.neighborPlaceAr,
    view.neighborStanding]);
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
): (el: unknown, app: string | null | undefined) => HomePhoneView {
  return (el, app) => {
    let state: HomePhoneState | null | undefined;
    try {
      state = typeof getState === "function" ? getState() : getState;
    } catch { state = null; }
    return renderHomeHost(el, app, state, (reply) => {
      try { onReply?.(reply); } catch { /* host handler must not break us */ }
      try { refresh?.(); } catch { /* refresh is best-effort */ }
    });
  };
}
