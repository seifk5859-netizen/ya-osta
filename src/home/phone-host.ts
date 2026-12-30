// Phone host content for the home slice (Shahd), built for Touha's
// hostSlot(el, app) contract (hud.mjs round 25): the neighbours/home
// content lives inside the phone panel instead of being lost with
// hideLegacy. Mokhtar wires it in one line, e.g.
//   hostSlot: (el, app) => renderHomeHost(el, app, game, (r) => {
//     game.neighborStanding = applyFavor(game.neighborStanding, r.id, r.action);
//     game.neighborEncounters++; persist();
//   })
// State shape matches index.html's game object: { day, hour,
// neighborStanding, neighborEncounters }. Corrupt-save values sanitize
// instead of throwing, same as the rest of the slice. Rendering uses
// textContent only (never innerHTML) and is idempotent: hostSlot is
// called on every panel render, so each call rebuilds the host element.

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
        ? Math.round(rawStanding) : 0,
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
      for (const reply of view.neighbor.replies) {
        const btn = add("button", reply.text);
        btn.type = "button";
        if (btn.style) {
          btn.style.minHeight = "48px";
          btn.style.width = "100%";
          btn.style.marginTop = "6px";
        }
        btn.onclick = () => {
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
