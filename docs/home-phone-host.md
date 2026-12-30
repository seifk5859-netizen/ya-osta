# Home phone host (Shahd)

Built for Touha's `hostSlot(el, app)` contract (hud.mjs, rounds 25-27): the
neighbours/home content lives inside the phone panel instead of being lost
with `hideLegacy`. Since round 26/27 `hostSlot` fires only on open/app
switch, not on every sync; fresh content needs `touha.refreshHost()`.
Pure logic in `src/home/phone-host.ts` (+ type-stripped `.mjs` for the
browser), tested by `tests/home-phone-host.test.mjs`.

## Wiring (Mokhtar, one place)

```js
import { createHomeHostSlot, homeHostKey, markNeighborReply }
  from './src/home/phone-host.mjs';
import { applyFavor } from './src/home/neighbors.mjs';
let touha;
touha = attachTouhaUi({ ...,
  hostSlot: createHomeHostSlot(
    () => game,
    (r) => {
      game.neighborStanding = applyFavor(game.neighborStanding, r.id, r.action);
      game.neighborRepliedAt = markNeighborReply(game.neighborRepliedAt, r);
      game.neighborEncounters++;
      persist();
    },
    () => touha?.refreshHost()), // next neighbour shows after a reply
});
// While the family app stays open, time passing does not refire hostSlot;
// on the host sync tick: if (homeHostKey(game) !== lastKey) touha.refreshHost();
```

State shape is index.html's existing `game` object plus one new save
field: `{ day, hour, neighborStanding, neighborEncounters,
neighborRepliedAt }`, where `neighborRepliedAt` maps neighbour id to the
absolute game hour of the last reply (persist it via
`markNeighborReply`, above).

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
  back with `{ id, action, at }` for `applyFavor` + `markNeighborReply`.
- Idempotent: each call rebuilds the host via `replaceChildren`.
  `textContent` only, never `innerHTML`.
- One-shot replies: the first click disables both buttons and later clicks
  are ignored, so a stale render (hostSlot no longer refires on sync)
  cannot farm favour. `createHomeHostSlot` then asks for `refreshHost()`
  so the next neighbour/standing replaces the answered one, and
  `homeHostKey(game)` lets the host detect content going stale while the
  family app stays open.
- Reply cooldown (anti-farm): after the refresh that follows a reply,
  the next neighbour shows fresh buttons, and rotating through the
  encounterable neighbours farmed favour in one hour (proved: 20
  replies, same hour). Each neighbour now cools down for
  `REPLY_COOLDOWN_HOURS` (6) game hours after being answered: no buttons,
  a «سيبه في حاله» line instead. The slot also remembers replies for the
  session, so farming stops even before the host persists
  `neighborRepliedAt`; persisting it makes the cooldown survive reload.
  `homeHostKey` carries the cooldown, so `refreshHost` fires on expiry.
  A corrupt persisted stamp (far-future/NaN/Infinity) cannot defeat the
  session guard: the stamp that actually cools down wins.
- Elevator multi-call: every accepted `requestFloor` is remembered until
  its doors open (`requestedFloors()` for button lights), served nearest
  first; a stoppable floor on the way is inserted without dropping the
  original destination, and reversal calls queue behind the trip.
- Corrupt-save safe: NaN day/hour/encounters and non-object standing
  sanitize instead of throwing; a broken host element never breaks the
  panel render.

Not wired yet: this only prepares the host content. Integration into
index.html (and removing the legacy neighbour section) stays with Mokhtar.
No gameplay screenshot and no FPS claim from this slice.
