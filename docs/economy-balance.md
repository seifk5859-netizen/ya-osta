# Yaosta — Economy Balance Simulation (1900 run)

**Status:** DONE — started 2026-12-30 18:58 EET, simulation run and report completed 19:01 EET (Africa/Cairo), before the 19:08 deadline
**Scope:** Monte Carlo balance check for the new Egyptian-life browser game economy. No Pachat post, no GitHub push.

## Given numbers (from task brief)
- Start: float 240, cash 150 (EGP, assumed)
- Taxi fare: 25 base + 12/km, tip 0–30%
- Delivery jobs: 35–90 per job
- Fuel (types 80 / 92 / gas), food, weekly rent, installments, repairs, family requests — amounts not specified in brief; modelled with explicit assumptions below, flagged as assumptions, not as given facts.

## Plan
- Seeded Python Monte Carlo, 1000 simulated 30-day runs per scenario.
- Scenarios: casual / regular / grinder (jobs per day, hours).
- Fuel variants: 80 / 92 / gas (price + consumption assumptions).
- Outputs: net/day percentiles (p10/p50/p90), bankruptcy rate (cash+float < 0 or cannot cover rent), days to cover weekly rent and installment from net, sensitivity (fare/km, fuel price, rent, repair frequency).
- Recommendations only if numbers are broken, based solely on run output.

## Assumptions encoded (brief gave categories, not amounts — these are mine, change & re-run)
- Jobs/day: casual 5, regular 8, grinder 12; 60% taxi / 40% delivery.
- Taxi distance triangular 2–18 km, mode 6 (mean ≈8.7 km); deadhead ×1.4 km; delivery 5 km/job.
- Fuel price EGP/unit & km/unit: 80 = 16.0, 9 km/L · 92 = 18.0, 11 km/L · gas = 8.0, 10 km/m³.
- Food 90–180/day uniform. Weekly rent 1000 (days 7/14/21/28). Weekly installment 700 (days 4/11/18/25).
- Repairs: 4%/day chance, 600–2500. Family requests: 25%/day, 100–500.
- Bankruptcy = balance (start 240+150=390 + cumulative net) ever < 0 during the 30 days. Simulation continues after going negative, so net/day percentiles are over the full 30 days.
- Seed 1900, 1000 runs × 30 days per scenario×fuel combo, same seed per combo (common random numbers).
- Script: `yaosta-economy-sim-1900.py` · raw output: `yaosta-economy-sim-1900-output.txt` (same folder).

## Results — real run output (EGP/day net unless stated)

| Scenario | Fuel | net p10 | net p50 | net p90 | mean | bankruptcy % | final bal. p50 | days→rent (med, % cover in 30d) | days→installment (med, % cover) |
|---|---|---:|---:|---:|---:|---:|---:|---|---|
| casual | 80 | -104 | -1 | 69 | -10 | 65.1 | 345 | 6, 71.6% | 3, 85.9% |
| casual | 92 | -97 | 5 | 75 | -4 | 61.8 | 537 | 6, 75.3% | 3, 87.3% |
| casual | gas | -58 | 43 | 114 | 35 | 47.1 | 1689 | 5, 87.0% | 3, 93.1% |
| regular | 80 | 188 | 292 | 364 | 283 | 10.7 | 9159 | 2, 100% | 2, 100% |
| regular | 92 | 198 | 303 | 375 | 293 | 10.4 | 9482 | 2, 100% | 2, 100% |
| regular | gas | 260 | 365 | 438 | 355 | 8.0 | 11333 | 2, 100% | 2, 100% |
| grinder | 80 | 578 | 680 | 754 | 671 | 3.2 | 20785 | 2, 100% | 1, 100% |
| grinder | 92 | 594 | 696 | 770 | 687 | 3.1 | 21261 | 2, 100% | 1, 100% |
| grinder | gas | 686 | 789 | 865 | 780 | 2.5 | 24055 | 1, 100% | 1, 100% |

### Sensitivity (regular, fuel 92, one-at-a-time vs base p50=303, bankruptcy 10.4%)
- Fare/km −20% (9.6): p50 188 (−115), bankruptcy 17.0% (+6.6pp)
- Fare/km +20% (14.4): p50 417 (+114), bankruptcy 6.5% (−3.9pp)
- Fuel price +30%: p50 266 (−37), bankruptcy 11.7% (+1.3pp)
- Weekly rent +30% (1300): p50 263 (−40), bankruptcy 11.7% (+1.3pp)
- Weekly rent −30% (700): p50 343 (+40), bankruptcy 9.9% (−0.5pp)
- Repair frequency ×2 (8%/day): p50 238 (−65), bankruptcy 23.1% (+12.7pp) ← biggest bankruptcy lever
- Family requests ×2 (50%/day): p50 223 (−80), bankruptcy 14.0% (+3.6pp)
- Delivery 50–110 (vs 35–90): p50 359 (+56), bankruptcy 8.0% (−2.4pp)

## Diagnosis — what's broken
1. **Casual is structurally break-even-to-negative** (p50 −1…+5 on petrol, +43 on gas) with 62–65% ever-negative on petrol. 5 jobs/day simply don't cover the assumed fixed costs; no fare tweak fixes casual without making regular/grinder richer (fare/km is the strongest net lever, ±~115/day per ±20% at regular).
2. **Early-liquidity cliff, not long-run losses, drives regular bankruptcy:** regular p50 is +303/day yet 10.4% go negative — the day-4 installment (700) lands on a 390 start buffer, and a single early repair (600–2500) sinks the run. Repair frequency is the top bankruptcy sensitivity (+12.7pp when doubled).
3. **Regular/grinder sinks are far too small:** rent+installment (1700/week) are covered in ~2 days at regular, 1–2 days at grinder; median final balance after 30 days is 9,482 (regular/92) and 21,261 (grinder/92). Progression money has nowhere to go.
4. **Gas strictly dominates** (+62/day vs 92 at regular, +93 at grinder, lowest bankruptcy) because the model gives it no downside. 92 slightly beats 80 (+11/day regular) under the assumed consumption gap.

## Tuned package — actually re-run, not just proposed
Changes: delivery 45–100; rent 1200/wk; installment 900/wk **first due day 11** (grace week); wear/maintenance reserve 1.0 EGP/km; repairs 2.5%/day capped 600–1800; family 20%/day, 100–400. (Note: only 3 installments fall inside the 30-day window, flattering net/day by ~30 vs a steady state.)

| Scenario | Fuel | net p10 | net p50 | net p90 | bankruptcy % | final bal. p50 | days→rent | days→installment |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| casual | 92 | -58 | 8 | 54 | 50.5 | 621 | 5 | 4 |
| casual | gas | -19 | 46 | 93 | 24.7 | 1772 | 4 | 3 |
| regular | 92 | 225 | 292 | 340 | 3.1 | 9143 | 3 | 2 |
| regular | gas | 287 | 354 | 404 | 2.8 | 11009 | 2 | 2 |
| grinder | 92 | 594 | 663 | 717 | 1.2 | 20283 | 2 | 1 |
| grinder | gas | 685 | 756 | 813 | 1.0 | 23056 | 2 | 1 |

The grace week + repair cap cut regular bankruptcy 10.4% → 3.1% at nearly unchanged median net, and casual 61.8% → 50.5% (92) / 24.7% (gas). But casual is still ~break-even and grinder still ends ~20k up in a month.

## Recommendations
1. **Adopt the liquidity fixes regardless of other tuning:** first installment no earlier than day 11, repair cost cap (or a repair-loan/installment option), and consider soft bankruptcy (overdraft limit / missed-rent strikes) instead of instant death at <0 — ever-negative is a harsh fail state when median outcomes are positive.
2. **Decide what casual is for.** If 5 jobs/day is meant to be viable, it needs structural help fixed costs can't give: e.g. cheaper starting housing tier (rent ~500–700), family requests capped as % of balance/income, or casual defined at 6–7 jobs. If casual is meant to push players to regular, current numbers already do that — but 62% ruin will read as unfair unless the game telegraphs it.
3. **Add scaling sinks for regular/grinder instead of raising flat rent** (flat hikes kill casual first): housing tiers, car-upgrade installments, family expectations that grow with income, fatigue/health costs past ~8 jobs/day, per-km wear (already in tuned package). Target: rent+installment should take ~4–5 days of regular net, not 2.
4. **Give gas a downside** (conversion cost amortised, fewer stations/queue time = fewer jobs, power penalty on long trips) or raise its price toward ~11–12/unit; otherwise fuel choice is solved on day one. Keep 80 vs 92 close as now — that gap (+11/day) is a fine small optimisation.
5. **Keep taxi 25 + 12/km and delivery floor ≥45:** fare/km is the most sensitive lever, so tune sinks around it rather than cutting the fare; raising the delivery floor (35→45–50) is the cheapest casual-friendly income lever (+56/day at regular for 50–110, proportionally similar at casual).

## Caveats
- All amounts beyond the brief's given numbers are assumptions (listed above); conclusions about casual viability and sink size move with rent/installment/food/repair assumptions — sensitivity table shows by how much.
- No player choices modelled (job refusal, food quality, overtime fatigue, loans, savings goals); a choice-rich game will have wider outcome spread than this.
