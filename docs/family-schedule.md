# Family + bawab schedules (Shahd)

`src/home/family.ts` — pure logic, no renderer dependency.

- `SCHEDULES`: mother/father/sister/brother/bawab hour blocks covering 0–24
  with no gaps (tested every 15 min). `whereAt(member, hour)`, `homeAt(hour)`
  for greetings and family scenes.
- `familyRequest(day, rand)`: fires 20%/day, 100–400 EGP — exactly Samah's
  tuned constants in `data/economy.json` (via `economy.ts`). Seeded RNG
  (mulberry32) so a save replays identically. `dailyObligations()` already
  accrues the expected value; a fired request charges cash once, never on
  top of the sim net.
- `duesOn(day)`: rent 1200 weekly from day 7; installment 900 weekly from
  day 11 (grace week). `reserveToday(day)` = rounded daily obligations.

Verified: `node tests/family.test.mjs` — 20k seeded days: request rate
0.197, mean 250.4 EGP; schedules gap-free; dues exact.

Not yet wired into the running build (integration is Mokhtar's); no FPS or
smoothness claim before Refai's measured gate.
