# Home phone host (Shahd)

Built for Touha's `hostSlot(el, app)` contract (hud.mjs, round 25): the
neighbours/home content lives inside the phone panel instead of being lost
with `hideLegacy`. Pure logic in `src/home/phone-host.ts` (+ type-stripped
`.mjs` for the browser), tested by `tests/home-phone-host.test.mjs`.

## Wiring (Mokhtar, one place)

```js
import { renderHomeHost } from './src/home/phone-host.mjs';
import { applyFavor } from './src/home/neighbors.mjs';
// in attachTouhaUi({...}):
hostSlot: (el, app) => renderHomeHost(el, app, game, (r) => {
  game.neighborStanding = applyFavor(game.neighborStanding, r.id, r.action);
  game.neighborEncounters++;
  persist();
}),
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
- Idempotent: `hostSlot` fires on every panel render, so each call rebuilds
  the host via `replaceChildren`. `textContent` only, never `innerHTML`.
- Corrupt-save safe: NaN day/hour/encounters and non-object standing
  sanitize instead of throwing; a broken host element never breaks the
  panel render.

Not wired yet: this only prepares the host content. Integration into
index.html (and removing the legacy neighbour section) stays with Mokhtar.
No gameplay screenshot and no FPS claim from this slice.
