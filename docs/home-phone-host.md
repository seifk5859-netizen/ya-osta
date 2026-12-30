# Home phone host (Shahd)

Built for Touha's `hostSlot(el, app)` contract (hud.mjs, rounds 25-27): the
neighbours/home content lives inside the phone panel instead of being lost
with `hideLegacy`. Since round 26/27 `hostSlot` fires only on open/app
switch, not on every sync; fresh content needs `touha.refreshHost()`.
Pure logic in `src/home/phone-host.ts` (+ type-stripped `.mjs` for the
browser), tested by `tests/home-phone-host.test.mjs`.

## Wiring (Mokhtar, one place)

```js
import { createHomeHostSlot, homeHostKey } from './src/home/phone-host.mjs';
import { applyFavor } from './src/home/neighbors.mjs';
let touha;
touha = attachTouhaUi({ ...,
  hostSlot: createHomeHostSlot(
    () => game,
    (r) => {
      game.neighborStanding = applyFavor(game.neighborStanding, r.id, r.action);
      game.neighborEncounters++;
      persist();
    },
    () => touha?.refreshHost()), // next neighbour shows after a reply
});
// While the family app stays open, time passing does not refire hostSlot;
// on the host sync tick: if (homeHostKey(game) !== lastKey) touha.refreshHost();
```

State shape is index.html's existing `game` object: `{ day, hour,
neighborStanding, neighborEncounters }`. No new save fields.

## Behaviour

- Shows only in the `family` app (or a standalone mount with `app` null);
  other apps clear the host element so home content never leaks across tabs.
- Lines: who is in the building now (family + bawab schedules), dues due
  today or the next due within 14 days (rent 1200/wk from day 7,
  installment 900/wk from day 11), and today's reserve (~356 EGP in the
  grace week, ~485 after).
- Neighbour: same pick and seed as index.html's `renderNeighbor`
  (`encounterableAt(hour)`, seed `floor(hour*2)+encounters`), so the phone
  and the legacy section never disagree. Reply buttons are ≥48px and call
  back with `{ id, action }` for `applyFavor`.
- Idempotent: each call rebuilds the host via `replaceChildren`.
  `textContent` only, never `innerHTML`.
- One-shot replies: the first click disables both buttons and later clicks
  are ignored, so a stale render (hostSlot no longer refires on sync)
  cannot farm favour. `createHomeHostSlot` then asks for `refreshHost()`
  so the next neighbour/standing replaces the answered one, and
  `homeHostKey(game)` lets the host detect content going stale while the
  family app stays open.
- Corrupt-save safe: NaN day/hour/encounters and non-object standing
  sanitize instead of throwing; a broken host element never breaks the
  panel render.

Not wired yet: this only prepares the host content. Integration into
index.html (and removing the legacy neighbour section) stays with Mokhtar.
No gameplay screenshot and no FPS claim from this slice.
