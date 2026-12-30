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

import { homeAt, duesOn, reserveToday } from "./family.mjs";
import { encounterableAt } from "./neighbors.mjs";
import { neighborDialogue } from "./dialogue.mjs";



const MEMBER_AR = {
  mother: "الأم", father: "الأب", sister: "الأخت", brother: "الأخ", bawab: "البواب",
};
const PLACE_AR = {
  entrance: "المدخل", elevator: "الأسانسير", stairs: "السلم",
  rooftop: "السطح", balcony: "البلكونة", flat: "شقته", street: "الشارع",
  work: "الشغل", mosque: "الجامع", asleep: "نايم",
};
const DUE_AR = { rent: "إيجار", installment: "قسط العربية" };

function safeDay(day) {
  return typeof day === "number" && Number.isFinite(day) && day >= 1
    ? Math.floor(day) : 1;
}
function safeHour(hour) {
  const h = typeof hour === "number" && Number.isFinite(hour) ? hour : 12;
  return ((h % 24) + 24) % 24;
}
function safeCount(n) {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Pure view model for the phone's family app. No DOM, no mutation. */
export function homePhoneView(state) {
  const s = state && typeof state === "object" ? state : {};
  const day = safeDay(s.day);
  const hour = safeHour(s.hour);
  const encounters = safeCount(s.neighborEncounters);
  const standing =
    s.neighborStanding && typeof s.neighborStanding === "object"
      ? s.neighborStanding : {};

  const home = homeAt(hour).map((m) => MEMBER_AR[m]);
  const lines = [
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
  let neighbor = null;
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


/**
 * Render into Touha's host element. Shows only in the family app (or when
 * app is null/undefined, for a standalone mount); other apps clear the
 * host so home content never leaks across tabs. Returns the view either
 * way, and never throws on a missing/broken element.
 */
export function renderHomeHost(el, app, state, onReply) {
  const view = homePhoneView(state);
  const host = el;
  if (!host || typeof host !== "object") return view;
  try {
    if (typeof host.replaceChildren === "function") host.replaceChildren();
    else host.textContent = "";
    if (app != null && app !== "family") return view;
    const doc = host.ownerDocument;
    if (!doc || typeof doc.createElement !== "function") return view;

    const add = (tag, text) => {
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
          try { onReply?.({ id: view.neighbor.id, action: reply.action }); }
          catch { /* host content must never break the panel render */ }
        };
      }
    } else {
      add("div", "مفيش جار قابل للمقابلة دلوقتي، كل واحد في حاله.");
    }
  } catch { /* a broken host element leaves the panel usable */ }
  return view;
}
