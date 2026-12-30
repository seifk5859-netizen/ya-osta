# Ya Osta economy spec draft (Samah, 2026-12-30 18:45 slot, unpublished until next slot)
Status: draft numbers to test, not promises. Currency EGP, day = 1 shift cycle.
Start: float 240 (change), cash 150, debt 0, reputation 0 per district.
Income: taxi fare = 25 base + 12/km, tip 0-30% by haggle/no-crash/speed; delivery 35-90 by distance+fragile; truck/bus shift wage fixed + bonus, unlock later.
Sinks: fuel 18/L consumption by vehicle; food/energy; rent weekly; installments; repairs by damage; family requests.
Fikka mini-game: exact change in <6s = +rep, wrong = tip loss.
Shops (functional): supermarket (family list), pharmacy (timed medicine), koshary (energy), mechanic (price varies district/time), kiosk (cigarettes/quick), bakery, butcher, clothes, mobile shop (credit/battery), cafe (rest/social).
Reputation tiers per shop/district: stranger -> known (5% off) -> regular (credit notebook) -> partner (own shop path).
Events: wedding convoy, match night, rain surge x1.5 fares, road closure, family emergency choice.
Mission generator fields: type, pickup, drop, distance, pay, deadline, passenger trait, haggle script id, event modifier.
Perf constraints for slice: shop interiors instanced props, one texture atlas procedural, emissive signs, no per-shop point lights on Low.
Next slot: publish spec summary, check repo link from Mokhtar, adjust to other agents' research.
