// Home economy constants — aligned 2026-12-30 with Samah's tuned package
// (docs/economy-balance.md, Monte Carlo seed 1900, re-run after tuning).
// Single source of truth is data/economy.json (Samah); values here mirror it
// until Vite JSON imports land - economy.json wins on any conflict.
// NOTE: the simulation's net/day already subtracts rent, installment, food
// and family requests. Never subtract them again on top of net.

export const ECONOMY = {
  currency: "EGP",
  startCash: 150,
  startFloat: 240,
  rentWeekly: 1200, // tuned package (was 1000/wk in base run)
  installmentWeekly: 900, // tuned package (was 700/wk)
  installmentFirstDueDay: 11, // grace week — the big bankruptcy fix
  deliveryPayRange: [45, 100] as const, // tuned (was 35-90)
  foodDailyRange: [90, 180] as const,
  familyRequestChancePerDay: 0.2, // tuned (was 0.25)
  familyRequestRange: [100, 400] as const, // tuned (was 100-500)
  wearReservePerKm: 1.0,
  repairChancePerDay: 0.025, // tuned (was 0.04)
  repairCostRange: [600, 1800] as const, // tuned cap (was 600-2500)
} as const;

/** Expected daily accrual of fixed home obligations (EGP/day). */
export function dailyObligations(day: number): {
  rent: number;
  installment: number;
  foodMid: number;
  familyExpected: number;
  total: number;
} {
  const rent = ECONOMY.rentWeekly / 7;
  // Corrupt day (NaN/string/null from a save) must not silently drop the
  // installment: unknown day accrues it, like reserveToday's fail-safe.
  const d = typeof day === "number" && Number.isFinite(day)
    ? day : ECONOMY.installmentFirstDueDay;
  const installment =
    d >= ECONOMY.installmentFirstDueDay ? ECONOMY.installmentWeekly / 7 : 0;
  const foodMid = (ECONOMY.foodDailyRange[0] + ECONOMY.foodDailyRange[1]) / 2;
  const familyExpected =
    ECONOMY.familyRequestChancePerDay *
    ((ECONOMY.familyRequestRange[0] + ECONOMY.familyRequestRange[1]) / 2);
  return {
    rent,
    installment,
    foodMid,
    familyExpected,
    total: rent + installment + foodMid + familyExpected,
  };
}

/** Tuned simulation reference (regular, 8 jobs/day, fuel 92). Net already
 *  includes the obligations above — use for pacing, not double-charging. */
export const SIM_REFERENCE = {
  scenario: "regular_8_jobs_fuel92_tuned",
  netPerDay: { p10: 225, p50: 292, p90: 340 },
  bankruptcyPct: 3.1,
  casualNetP50: 8, // still break-even: casual needs its own lever
  source: "docs/economy-balance.md (Samah, seed 1900)",
} as const;

// Exported constants are frozen at runtime too, not just \`as const\`:
// a stray write (ECONOMY.rentWeekly = 0) must not rewrite the economy
// for every consumer.
for (const v of Object.values(ECONOMY)) if (Array.isArray(v)) Object.freeze(v);
Object.freeze(ECONOMY);
Object.freeze(SIM_REFERENCE.netPerDay);
Object.freeze(SIM_REFERENCE);
