#!/usr/bin/env python3
"""
Yaosta economy Monte Carlo — seeded, reproducible.
Given (brief): start float 240, cash 150; taxi 25 + 12/km, tip 0-30%;
delivery 35-90/job. Everything else below is an EXPLICIT ASSUMPTION
(brief gave categories, not amounts) — change constants and re-run.
"""
import random, statistics, json

SEED = 1900
RUNS = 1000          # 30-day runs per scenario x fuel combo
DAYS = 30

GIVEN = dict(start_float=240, start_cash=150, taxi_base=25, taxi_per_km=12,
             tip_max=0.30, delivery_lo=35, delivery_hi=90)

ASSUMPTIONS = dict(
    jobs_per_day={"casual": 5, "regular": 8, "grinder": 12},
    taxi_share=0.60,                 # rest are delivery jobs
    taxi_km=(2, 18, 6),              # triangular lo, hi, mode
    deadhead=1.40,                   # empty km multiplier on taxi trips
    delivery_km=5.0,                 # km driven per delivery job
    # fuel: price EGP/unit, km per unit (80/92 = litre, gas = m3)
    fuel={"80": (16.0, 9.0), "92": (18.0, 11.0), "gas": (8.0, 10.0)},
    food_per_day=(90, 180),          # uniform
    weekly_rent=1000,                # due days 7,14,21,28
    weekly_installment=700,          # due days 4,11,18,25 (staggered)
    repair_p_per_day=0.04, repair_cost=(600, 2500),
    family_p_per_day=0.25, family_cost=(100, 500),
    wear_per_km=0.0, installment_first_day=4,
)

def pct(sorted_vals, q):
    i = min(len(sorted_vals) - 1, max(0, int(q * len(sorted_vals))))
    return sorted_vals[i]

def simulate(scenario, fuel_name, overrides=None, runs=RUNS, seed=SEED):
    a = dict(ASSUMPTIONS); g = dict(GIVEN)
    if overrides:
        for k, v in overrides.items():
            (g if k in g else a)[k] = v
    rng = random.Random(seed)  # same seed per combo => common random numbers
    fuel_price, km_per_unit = a["fuel"][fuel_name]
    if overrides and "fuel_price_mult" in overrides:
        fuel_price *= overrides["fuel_price_mult"]
    jobs = a["jobs_per_day"][scenario]
    net_per_day, bankrupt, days_to_rent, days_to_inst = [], 0, [], []
    final_balance = []
    for _ in range(runs):
        bal = g["start_float"] + g["start_cash"]
        cum_net, went_negative = 0.0, False
        hit_rent = hit_inst = None
        for day in range(1, DAYS + 1):
            income = km = 0.0
            for _job in range(jobs):
                if rng.random() < a["taxi_share"]:
                    d = rng.triangular(*a["taxi_km"])
                    fare = g["taxi_base"] + g["taxi_per_km"] * d
                    income += fare * (1 + rng.uniform(0, g["tip_max"]))
                    km += d * a["deadhead"]
                else:
                    income += rng.uniform(g["delivery_lo"], g["delivery_hi"])
                    km += a["delivery_km"]
            costs = km / km_per_unit * fuel_price + km * a["wear_per_km"]
            costs += rng.uniform(*a["food_per_day"])
            if rng.random() < a["repair_p_per_day"]:
                costs += rng.uniform(*a["repair_cost"])
            if rng.random() < a["family_p_per_day"]:
                costs += rng.uniform(*a["family_cost"])
            if day % 7 == 0:
                costs += a["weekly_rent"]
            if day >= a["installment_first_day"] and (day - a["installment_first_day"]) % 7 == 0:
                costs += a["weekly_installment"]
            net = income - costs
            bal += net; cum_net += net
            if bal < 0:
                went_negative = True
            if hit_rent is None and cum_net >= a["weekly_rent"]:
                hit_rent = day
            if hit_inst is None and cum_net >= a["weekly_installment"]:
                hit_inst = day
        net_per_day.append(cum_net / DAYS)
        final_balance.append(bal)
        bankrupt += went_negative
        if hit_rent: days_to_rent.append(hit_rent)
        if hit_inst: days_to_inst.append(hit_inst)
    nd = sorted(net_per_day); fb = sorted(final_balance)
    return dict(
        scenario=scenario, fuel=fuel_name,
        net_day_p10=round(pct(nd, .10)), net_day_p50=round(pct(nd, .50)),
        net_day_p90=round(pct(nd, .90)), net_day_mean=round(statistics.mean(nd)),
        bankruptcy_rate_pct=round(100 * bankrupt / runs, 1),
        final_balance_p50=round(pct(fb, .50)),
        days_to_rent_median=(statistics.median(days_to_rent) if days_to_rent else None),
        pct_cover_rent_30d=round(100 * len(days_to_rent) / runs, 1),
        days_to_installment_median=(statistics.median(days_to_inst) if days_to_inst else None),
        pct_cover_installment_30d=round(100 * len(days_to_inst) / runs, 1),
    )

def main():
    print(f"seed={SEED} runs/combo={RUNS} days={DAYS} given={GIVEN}")
    print(f"assumptions={json.dumps(ASSUMPTIONS)}")
    print("\n== SCENARIOS x FUEL ==")
    for sc in ("casual", "regular", "grinder"):
        for fu in ("80", "92", "gas"):
            print(json.dumps(simulate(sc, fu)))
    print("\n== SENSITIVITY (regular, fuel 92, one-at-a-time vs base) ==")
    base = simulate("regular", "92")
    print("base", json.dumps(base))
    variants = {
        "fare_per_km -20% (9.6)":  {"taxi_per_km": 9.6},
        "fare_per_km +20% (14.4)": {"taxi_per_km": 14.4},
        "fuel_price +30%":         {"fuel_price_mult": 1.30},
        "weekly_rent +30% (1300)": {"weekly_rent": 1300},
        "weekly_rent -30% (700)":  {"weekly_rent": 700},
        "repair_freq x2 (8%/day)": {"repair_p_per_day": 0.08},
        "family_freq x2 (50%/day)":{"family_p_per_day": 0.50},
        "delivery 50-110":         {"delivery_lo": 50, "delivery_hi": 110},
    }
    print("\n== TUNED PACKAGE (all scenarios, fuel 92 + gas) ==")
    for sc in ("casual","regular","grinder"):
        for fu in ("92","gas"):
            print(json.dumps(simulate(sc, fu, TUNED)))
    for name, ov in variants.items():
        r = simulate("regular", "92", ov)
        print(f"{name}: net_p50={r['net_day_p50']} (delta {r['net_day_p50']-base['net_day_p50']:+d}) "
              f"bankruptcy={r['bankruptcy_rate_pct']}% (delta {r['bankruptcy_rate_pct']-base['bankruptcy_rate_pct']:+.1f}pp)")

TUNED = {"delivery_lo":45,"delivery_hi":100,"weekly_rent":1200,"weekly_installment":900,
         "installment_first_day":11,"wear_per_km":1.0,"repair_p_per_day":0.025,
         "repair_cost":(600,1800),"family_p_per_day":0.20,"family_cost":(100,400)}

if __name__ == "__main__":
    main()
