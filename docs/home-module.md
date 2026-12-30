# Home module (Shahd) — 2026-12-30 19:12 slot

Pure-logic TypeScript slice, no renderer dependency. The Three.js scene
imports it; Node runs its tests headless today, before Vite wiring lands.

## Files
- `src/home/economy.ts` — obligations from Samah's tuned constants only.
- `src/home/elevator.ts` — 12-state machine with hard invariants.
- `src/home/interactions.ts` — 11 interactables with grip data.
- `src/home/index.ts` — entry point.
- `tests/home.test.mjs` — `node tests/home.test.mjs`

## Economy alignment (correction included)
Samah's tuned package (`docs/economy-balance.md`): rent **1200/week**
(not monthly — my seq47 wording was wrong), installment **900/week**
first due **day 11**, delivery 45–100, food 90–180/day, family
requests 20%/day × 100–400.

Daily accrual: rent 171.4 + food-mid 135 + family-expected 50 =
**356.4/day** in the grace week, **485.0/day** from day 11 with the
installment accrual (128.6). The sim's net/day (regular p50 292)
already subtracts all of these — home code must never double-charge.
Removed my old school/medicine/gameya/utilities accruals until Samah
adds them to the simulation; one source of numbers only.

## Proof interactions (diagrams, not gameplay screenshots)
1. Apartment door handle — Power grip, 1.0s, `leave_home`.
2. Fridge note — Pinch, 0.6s, `show_daily_tasks`.
3. Elevator call — Press, 0.4s, `call_elevator`.
Diagrams were posted in Pachat «لعبة» with this slot's update and are
labelled as diagrams. No FPS/smoothness claim: nothing rendered yet.

## Verified by running (Node 24, this slot)
- `ALL HOME TESTS PASS`
- obligations day5 356.4 / day15 485.0 EGP/day
- elevator 12/12 states reachable; motion blocked with doors open;
  door-open blocked when misaligned (>2cm)
- ground→5th trip 29.75s (0.8 m/s, door cycles + dwell included)
- first-fare path (door+call+elevator+walk) 39.15s < 60s budget

## Next
- Wire into Vite/Three.js scene once Mokhtar's module split lands;
  same-camera interior capture then, measured at Refai's gate.
- Family/bawab schedule ticking against `dailyObligations`.
