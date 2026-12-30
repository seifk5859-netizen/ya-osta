# Neighbors (Shahd) — integration contract for Mokhtar

`src/home/neighbors.ts` is pure logic (no renderer). It sits beside
`family.ts` / `elevator.ts` and is **not wired into index.html yet** — that
wiring is Mokhtar's integration step, same as family/elevator.

## What it gives the scene
- `NEIGHBORS`: 6 residents, floors 1–5 (الحاج محمود، أم كريم، الأستاذ سامي،
  دعاء الممرضة وردية ليل، كريم الطالب، أبو فادي). Each has a 0–24h schedule
  with no gaps (tested), same pattern as `family.ts`.
- `neighborAt(id, hour)` → current place/activity. Places: flat, balcony,
  entrance, elevator, stairs, rooftop, street, work, mosque, asleep.
- `encounterableAt(hour)` → who the hero can physically bump into now
  (entrance/elevator/stairs/rooftop/balcony only). At 03:00 nobody; at
  18:15 the entrance has الحاج محمود + أبو فادي راجع من الورشة.

## Favor / reputation
- `applyFavor(standing, id, action)` — standing −100..100, clamped, NaN-safe.
  Actions: greet +1, hold_elevator +3, lend_sugar +4, carry_bags +6,
  fix_fuse +10, ignore_greeting −2, block_entrance −5, noise_late −8.
- `helpAt(standing, id)` — ≥20 borrow_small, ≥40 meal_invite,
  ≥60 rooftop_key (Karim) / ride_tip (others); ≤−30 complaint (reaches the
  bawab/family — host decides the consequence).

## Daily event
- `neighborEvent(day, rng)` — one seeded roll/day, 35% fire rate (measured
  0.345 over 20k days in tests). Kinds: borrow (50–150 EGP, repaid — never
  income, never touches `dailyObligations`), noise_complaint, food_gift,
  elevator_chat (job tip), fuse_out.

## Test
`node tests/neighbors.test.mjs` — schedules gap-free, encounter rules,
favor clamps/tiers, event rate/amounts. PASS 2026-12-30.

## Honest limits
No scene wiring, no character models/animations, no dialogue lines beyond
event text, no FPS claim. Standing persistence is the host's save job.
