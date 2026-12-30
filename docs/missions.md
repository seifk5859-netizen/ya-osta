# يا أسطى — Mission Generator Spec: Taxi / Delivery + Economy (Samah Slice)

**Status:** STARTED — scope locked, drafting in progress
**Started:** 2026-12-30 18:58 EET (Africa/Cairo)
**Deadline:** 2026-12-30 19:08 EET
**Target when approved:** `docs/` in the new browser Egyptian life game repo (not pushed in this run)
**Owner slice:** Samah — taxi/delivery missions + economy
**Job unlock order (global, fixed):** taxi > delivery > bus > trucks

## Scope

In scope:
- Seeded mission generator for taxi fares and delivery orders.
- Economy: taxi fare `25 + 12/km`, tip `0–30%`; delivery pay `35–90` EGP; `fikka` exact-change minigame with `<6s` window; surge `x1.5` for wedding / match / rain events.
- Passenger traits and haggle dialogue state machine.
- Family mid-shift requests and phone job offers as mission sources.
- Deadlines, pay formula, failure/cancel rules.
- Integration interfaces: phone, traffic, city/districts.
- 10 example missions + test cases.

Out of scope:
- Bus and truck mission generators (later unlock tiers; only the unlock gate is defined here).
- Vehicle physics, rendering, city geometry, traffic simulation internals.
- Posting to Pachat or pushing to GitHub in this run.

## Canonical constants (single source of truth)

| Constant | Value | Notes |
|---|---|---|
| `TAXI_BASE_EGP` | 25 | Flag fall, includes first 0 km |
| `TAXI_PER_KM_EGP` | 12 | Per route km, fractional, rounded at end |
| `TIP_MIN_PCT / TIP_MAX_PCT` | 0 / 30 | % of subtotal before surge rounding |
| `DELIVERY_MIN_EGP / DELIVERY_MAX_EGP` | 35 / 90 | Clamp after all modifiers except surge (see pay formula) |
| `FIKKA_WINDOW_MS` | 6000 | Exact change must complete in `<6000 ms` |
| `SURGE_MULTIPLIER` | 1.5 | Wedding, match, rain; never stacks with itself |
| Currency | EGP (جنيه), integer payout | All payouts integer EGP, round half up |

---

## 1. JSON Schema

All missions share one envelope; `type` discriminates the payload. IDs are deterministic from the seed (see §2), so a save/replay regenerates identical offers.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "yaosta/mission.schema.json",
  "type": "object",
  "required": ["id","seed","type","source","status","district","pickup","dropoff",
               "routeKm","deadlineSec","pay","createdAtGameMin","expiresAtGameMin"],
  "properties": {
    "id":        { "type": "string", "pattern": "^m_[0-9a-f]{12}$" },
    "seed":      { "type": "integer", "minimum": 0 },
    "type":      { "enum": ["taxi","delivery","family","phone_offer"] },
    "source":    { "enum": ["street_hail","phone","family","app"] },
    "status":    { "enum": ["offered","accepted","en_route_pickup","picked_up",
                             "en_route_dropoff","completed","failed","cancelled","expired"] },
    "district":  { "type": "string" },
    "pickup":    { "$ref": "#/$defs/place" },
    "dropoff":   { "$ref": "#/$defs/place" },
    "routeKm":   { "type": "number", "exclusiveMinimum": 0 },
    "deadlineSec": { "type": "integer", "minimum": 30 },
    "createdAtGameMin": { "type": "integer" },
    "expiresAtGameMin": { "type": "integer" },
    "event":     { "enum": [null,"wedding","match","rain"] },
    "surge":     { "type": "number", "enum": [1.0, 1.5] },
    "pay": {
      "type": "object",
      "required": ["base","perKm","distanceCharge","subtotal","surgeMultiplier",
                   "tipPct","tip","fikkaBonus","total"],
      "properties": {
        "base":           { "type": "number" },
        "perKm":          { "type": "number" },
        "distanceCharge": { "type": "number" },
        "subtotal":       { "type": "number" },
        "surgeMultiplier":{ "type": "number" },
        "tipPct":         { "type": "number", "minimum": 0, "maximum": 30 },
        "tip":            { "type": "integer", "minimum": 0 },
        "fikkaBonus":     { "type": "integer", "minimum": 0 },
        "total":          { "type": "integer", "minimum": 0 }
      }
    },
    "passenger": { "$ref": "#/$defs/passenger" },
    "cargo":     { "$ref": "#/$defs/cargo" },
    "family":    { "$ref": "#/$defs/family" },
    "offer":     { "$ref": "#/$defs/offer" }
  },
  "$defs": {
    "place": {
      "type": "object",
      "required": ["nodeId","labelAr","district","x","y"],
      "properties": {
        "nodeId": { "type": "string" }, "labelAr": { "type": "string" },
        "district": { "type": "string" },
        "x": { "type": "number" }, "y": { "type": "number" }
      }
    },
    "passenger": {
      "type": "object",
      "required": ["nameAr","trait","patience","haggle","partySize","luggage"],
      "properties": {
        "nameAr": { "type": "string" },
        "trait": { "enum": ["generous","normal","stingy","hurried","chatty",
                            "elderly","student","tourist","grumpy"] },
        "patience": { "type": "integer", "minimum": 0, "maximum": 100 },
        "haggle": { "type": "object",
          "required": ["willingness","floorPct","state"],
          "properties": {
            "willingness": { "type": "number", "minimum": 0, "maximum": 1 },
            "floorPct":    { "type": "number", "minimum": 50, "maximum": 100 },
            "state": { "enum": ["none","offered_low","countered","accepted",
                                "rejected","walked_away"] }
          } },
        "partySize": { "type": "integer", "minimum": 1, "maximum": 4 },
        "luggage": { "enum": ["none","bag","heavy","fragile"] }
      }
    },
    "cargo": {
      "type": "object",
      "required": ["itemAr","weightKg","fragile","keepUpright","temp"],
      "properties": {
        "itemAr": { "type": "string" }, "weightKg": { "type": "number" },
        "fragile": { "type": "boolean" }, "keepUpright": { "type": "boolean" },
        "temp": { "enum": ["ambient","hot","cold"] }
      }
    },
    "family": {
      "type": "object",
      "required": ["memberAr","needAr","urgency","reward"],
      "properties": {
        "memberAr": { "type": "string" }, "needAr": { "type": "string" },
        "urgency": { "enum": ["low","normal","urgent"] },
        "reward": { "enum": ["cash","meal","reputation","none"] }
      }
    },
    "offer": {
      "type": "object",
      "required": ["job","employerAr","unlockRequires","acceptWindowSec"],
      "properties": {
        "job": { "enum": ["taxi","delivery","bus","trucks"] },
        "employerAr": { "type": "string" },
        "unlockRequires": { "type": "object",
          "properties": {
            "reputation": { "type": "integer" },
            "completedOfPrevJob": { "type": "integer" }
          } },
        "acceptWindowSec": { "type": "integer", "minimum": 10 }
      }
    }
  }
}
```

Field rules:
- `routeKm` is road distance from the city router at generation time, snapshotted; traffic changes time, never the fare distance.
- `pay.total` is provisional at offer time (`tip`/`fikkaBonus` = 0); it is finalised only at completion. UI must show a range: `total … total×1.30` for taxi.
- `passenger` present iff `type=taxi`; `cargo` iff `type=delivery`; `family` iff `type=family`; `offer` iff `type=phone_offer`.
- `expiresAtGameMin > createdAtGameMin`; expired offers are removed, no penalty.

## 2. Generation Algorithm (seeded)

### 2.1 RNG
- One master seed per save: `saveSeed` (uint32). Per-mission seed = `hash(saveSeed, gameDay, slotIndex, districtId)` (FNV-1a or mulberry32 stream split by slot). Same seed ⇒ identical mission, on any device, for replays/tests.
- Never use `Math.random()` in generation; all draws come from the mission's seeded stream in fixed order: type → pickup → dropoff → trait/cargo → haggle → deadline jitter → tip roll (tip rolled at completion from the same stream's next draw, so driving quality can still modify it — see §5).

### 2.2 Candidate scoring / weighting
Generate `K=8` candidates per spawn tick, pick weighted-random without replacement for the offer board (max 3 taxi + 2 delivery + 1 family + 1 phone offer visible).

```
weight = districtDemand[district]        // 0.5–2.0, city-provided, per district
       * timeFactor(hour, type)          // table below
       * reputationFactor(reputation)    // 0.8 at rep 0 → 1.6 at rep 100; better jobs, not just more
       * eventFactor(event, type)        // wedding/match/rain: taxi ×2.2, delivery ×1.4
       * freshnessPenalty(sameDistrictRecent)  // ×0.5 if last 2 missions same district+type
```

| Game hour | Taxi | Delivery | Note |
|---|---|---|---|
| 06–09 | 1.4 | 0.8 | Morning commute |
| 09–13 | 1.0 | 1.2 | Errands, lunch orders start |
| 13–16 | 0.8 | 1.5 | Lunch peak delivery |
| 16–20 | 1.5 | 1.1 | Evening rush |
| 20–24 | 1.2 | 1.3 | Outings, dinner delivery |
| 00–06 | 0.6 | 0.5 | Night: fewer, longer, +tip tendency |

Reputation also shifts quality: at rep ≥ 60, `generous`/`tourist` traits and longer routes get +50% weight; at rep < 20, `stingy`/`grumpy` get +50%.

### 2.3 Route & deadline
- Pickup: node within player's current district or adjacent; dropoff: weighted by district demand, min `routeKm ≥ 0.8` taxi / `≥ 0.5` delivery, max 18 km (city bound).
- `deadlineSec = clamp( routeKm / expectedSpeedKmh(trafficLevel) * 3600 * slack , 90, 1800 )`
  - `slack`: taxi 1.6, delivery 1.45, `hurried` passenger 1.25, family urgent 1.3.
  - `expectedSpeedKmh` from traffic interface (§7): free 38, moderate 26, heavy 16, gridlock 9.
- Offer expiry: street hail 45 s real-time to accept; phone/family 120 s; app delivery 60 s.

### 2.4 Spawn cadence
- Tick every 20 s game-time while on shift; board refills to caps above. No spawns while `status` of an active mission is `picked_up` except family requests (they interrupt — §6) and phone offers (queued, §6).
- Surge events are city-scheduled (wedding hall / stadium / weather), announced by phone banner 5 game-min ahead; missions generated during the event window carry `event` + `surge=1.5`. Missions accepted before the event do **not** retroactively surge.


## 3. Passenger Traits

| Trait | Tip tendency | Patience | Haggle willingness | Behaviour hook |
|---|---|---|---|---|
| generous | 20–30% | 80 | 0.1 | Rounds up; fikka optional |
| normal | 8–18% | 60 | 0.35 | Baseline |
| stingy | 0–5% | 45 | 0.8 | Opens haggle low; counts fikka |
| hurried | 10–25% if fast, 0% if late | 30 | 0.2 | Deadline slack 1.25; impatience lines |
| chatty | 10–20% | 90 | 0.3 | Dialogue choices can +5% tip |
| elderly | 5–15% | 85 | 0.25 | Slow boarding; never rush penalty |
| student | 0–8% | 55 | 0.6 | Short routes; asks discount |
| tourist | 15–30% | 65 | 0.45 | Longer routes; landmark dropoffs |
| grumpy | 0–6% | 25 | 0.5 | Complains at bumps/late; rep risk |

Driving quality modifies tip within the trait band: smooth + no hard braking ⇒ upper half; collisions/hard bumps ⇒ lower half, `fragile` luggage doubles the penalty. Late arrival caps tip at 5% regardless of trait.

## 4. Haggle Dialogue State Machine

States: `none → offered_low → countered → accepted | rejected → walked_away`

```
[none] --passenger opens (willingness roll, before boarding)--> [offered_low]
[offered_low] --player accepts low price--> [accepted] (fare = floorPct% of meter estimate)
[offered_low] --player counters (meter / -10% / split)--> [countered]
[offered_low] --player refuses flat--> [rejected] --patience roll--> board at meter | [walked_away]
[countered] --passenger accepts--> [accepted] (agreed flat fare, no meter)
[countered] --passenger counters once--> [offered_low] (max 2 rounds total)
[countered] --player refuses--> [rejected] as above
```

Rules:
- Haggle happens **before boarding** only; once `picked_up`, fare is locked (meter or agreed flat).
- `floorPct` (50–100) is the passenger's secret floor as % of estimated meter fare; offers below it are auto-rejected, at/above it accepted with probability scaled by patience.
- Agreed flat fare replaces `base + perKm×routeKm` as `subtotal`; tip still applies, surge still applies (surge is on the agreed fare — shown in UI before accepting).
- `walked_away`: mission `cancelled`, no pay, no rep loss (first 3/day), small rep loss after; passenger despawns.
- Dialogue lines are data-driven per trait × state (Arabic, Egyptian dialect), e.g. stingy/offered_low: «يا أسطى المشوار ده آخره كده…» — line tables live with localisation, not in this spec.
- Player choices always: accept / counter −10% / counter split / refuse. No free-text input.

## 5. Pay Formula

### Taxi
```
distanceCharge = 12 * routeKm
subtotal       = agreedFlatFare ?? (25 + distanceCharge)
surged         = subtotal * surge            // 1.0 or 1.5
tipPct         = clamp(traitBandRoll + qualityMod + chattyMod, 0, 30)   // late ⇒ ≤5
tip            = round(surged * tipPct / 100)
fikkaBonus     = fikkaSuccess ? max(2, round(0.05 * surged)) : 0
total          = round(surged) + tip + fikkaBonus
```
Worked example: 6.5 km, no surge, 15% tip, fikka success → subtotal 25+78=103, tip 15, fikka 5 → **123 EGP**. Same trip in rain surge → 154.5→155 + tip 23 + fikka 8 = **186 EGP**.

### Delivery
```
raw      = 35 + 4.5 * routeKm + weightBonus + fragileBonus(8) + hotColdBonus(5)
           // weightBonus: 0 (≤2kg), 6 (≤8kg), 12 (>8kg)
clamped  = clamp(raw, 35, 90)                // clamp BEFORE surge
surged   = clamped * surge                   // surge may exceed 90 — intended
tip      = onTime ? round(surged * tipPct/100) : 0    // tipPct 0–15 delivery
total    = round(surged) + tip + fikkaBonus  // fikka only for cash-on-delivery
```
Worked example: 5 km, 3 kg, hot food, on time, 10% tip → 35+22.5+6+5=68.5 → round 69 + tip 7 = **76 EGP**.

### Fikka (exact change) minigame
- Trigger: cash payment where tendered amount > total (passenger pays with a large note). Player must assemble exact change from coin/note denominations (1, 5, 10, 20, 50) in **< 6000 ms**.
- Success: `fikkaBonus` above + small rep +. Failure/timeout: passenger says «خلي الباقي عشانك» only if trait=generous (bonus = change owed, capped 20), else player returns rounded change and loses the difference (deducted, floor 0) — stingy passengers always notice.
- Card/app payments skip fikka entirely (no bonus, no risk).

## 6. Family Requests & Phone Job Offers

### Family mid-shift requests
- Source `family`, type `family`; spawn 0–2 per shift, weighted to evening; can interrupt an active mission (banner + phone call UI), never while haggling.
- Examples: «هات عيش وانت جاي», pick up sibling, pharmacy run. Pay: usually `reward=meal|reputation|none`, occasionally cash 20–60. They cost time (detour) — the trade-off is the point.
- Accept: becomes a secondary objective with its own dropoff; main mission deadline unchanged (risk is player's). Decline: no cash penalty; declining 3 urgent in a row ⇒ family rep −, next request pays cash to tempt.
- Fail (deadline): no fine; family rep −, dialogue consequence only.

### Phone job offers & unlock order
- Fixed progression: **taxi → delivery → bus → trucks**. A job's offers appear only when the previous job's gate is met:
  - Delivery: rep ≥ 25 and 15 completed taxi fares.
  - Bus: rep ≥ 55 and 20 completed deliveries. *(Generator out of scope here.)*
  - Trucks: rep ≥ 80 and 15 completed bus shifts. *(Out of scope.)*
- Offers arrive by phone (call/message UI), `acceptWindowSec` 120; accepting unlocks the job permanently and may add a vehicle/licence cost prompt (economy sink, priced elsewhere). Declining re-offers after 2 game-days with slightly better terms (max 3 re-offers).
- Phone also carries: surge event banners, family calls, employer warnings (rep thresholds), and passenger app requests (`source=app`).

## 7. Failure / Cancel Rules

| Situation | Status | Pay | Reputation |
|---|---|---|---|
| Offer expires unaccepted | expired | 0 | none |
| Player cancels before pickup | cancelled | 0 | −1 (free if >2 min after accept? no: −1 always; 3/day grace) |
| Player cancels after pickup (taxi) | cancelled | pro-rata km driven, no tip | −4 |
| Passenger walks away (haggle) | cancelled | 0 | 0 (see §4) |
| Deadline missed, still completes ≤ +50% time | completed (late) | fare, tip ≤5% (taxi) / no tip (delivery) | −2 |
| Deadline missed by > +50% | failed at dropoff attempt | 50% fare taxi / 0 delivery | −5 |
| Cargo damaged (fragile + hard impact) | completed (damaged) | 50% | −3 |
| Vehicle breakdown / fuel empty mid-mission | failed | pro-rata taxi / 0 delivery | −2, tow cost separate |
| Family request missed | failed | 0 | family rep − only |

- No negative wallet from mission failure alone; fines (traffic etc.) are a separate system.
- Anti-farm: cancelling to re-roll surge is blocked — a cancelled mission's slot regenerates with the same seed family (same district/type), and surge applies only to missions generated inside the event window.

## 8. Integration Interfaces

```ts
// City (provided by city slice)
interface CityAPI {
  districts(): District[];                       // id, nameAr, demand 0.5–2.0, nodes
  route(fromNode: string, toNode: string): { km: number; path: string[] };
  activeEvent(nowGameMin: number): null | { kind: "wedding"|"match"|"rain"; endsAtGameMin: number };
  placeLabel(nodeId: string): string;            // Arabic label for UI/dialogue
}
// Traffic (provided by traffic slice)
interface TrafficAPI {
  levelAt(district: string, nowGameMin: number): "free"|"moderate"|"heavy"|"gridlock";
  expectedSpeedKmh(district: string, nowGameMin: number): number; // 38/26/16/9 baseline
  onIncident(cb: (e: {district: string; addedMin: number}) => void): void;
}
// Phone (provided by phone/UI slice)
interface PhoneAPI {
  banner(msgAr: string, kind: "surge"|"family"|"offer"|"warning"): void;
  call(fromAr: string, scriptId: string): Promise<"accept"|"decline"|"timeout">;
  pushOffer(missionId: string, expiresInSec: number): void;
}
// Missions (this slice, consumed by HUD/save/economy)
interface MissionAPI {
  board(): Mission[];                            // offered, capped per §2.2
  accept(id: string): Result; cancel(id: string): Result;
  active(): Mission | null; secondary(): Mission | null;   // family detour
  onStatus(cb: (m: Mission, prev: Status) => void): void;
  payout(m: Mission): PayBreakdown;              // finalises tip/fikka at completion
}
```

Contract notes:
- Missions never read traffic/city internals beyond these interfaces; `routeKm` snapshot at generation, deadline uses `expectedSpeedKmh` at generation + incident grace (+50% deadline once per incident on route).
- Save format stores `saveSeed`, board mission seeds + statuses, reputation, unlocks — missions regenerate deterministically; only status/pay finalisation is persisted.
- All player-visible strings Arabic (Egyptian dialect) via localisation keys `mission.*`, `haggle.<trait>.<state>`, `family.*`, `phone.offer.*`.


## 9. Example Missions (10)

Pay computed with §5 formulas; `total` assumes on-time completion and stated tip/fikka outcome.

| # | Type / source | Route | District / event | Detail | Pay breakdown (EGP) | Total |
|---|---|---|---|---|---|---|
| 1 | taxi / street_hail | 3.2 km | شبرا, none | normal, tip 10%, fikka fail | 25+38.4=63.4→63, tip 6, fikka 0 | **69** |
| 2 | taxi / app | 6.5 km | مدينة نصر, rain ×1.5 | generous, tip 25%, fikka ✓ | (25+78)×1.5=154.5→155, tip 39, fikka 8 | **202** |
| 3 | taxi / street_hail | 4.0 km | الجيزة, none | student, haggled flat 60 (meter 73), tip 0% | agreed 60, tip 0, fikka 0 | **60** |
| 4 | taxi / phone | 9.0 km | الاستاد, match ×1.5 | hurried, on time, tip 20%, fikka ✓ | (25+108)×1.5=199.5→200, tip 40, fikka 10 | **250** |
| 5 | delivery / app | 5.0 km | المعادي, none | hot food 3 kg, tip 10% | 35+22.5+6+5=68.5→69, tip 7 | **76** |
| 6 | delivery / app | 2.0 km | وسط البلد, none | documents 0.5 kg, tip 0% | 35+9=44, tip 0 | **44** |
| 7 | delivery / phone | 10.0 km | التجمع, rain ×1.5 | cold, fragile, 12 kg, tip 10% | raw 105→clamp 90, ×1.5=135, tip 14 | **149** |
| 8 | delivery / app | 1.2 km | الزمالك, none | hot coffee 1 kg, tip 5% | 35+5.4+5=45.4→45, tip 2 | **47** |
| 9 | family / family | 1.8 km detour | الحي, none | «هات دوا من الصيدلية» urgent, reward meal | cash 0, family rep + on success | **0** |
| 10 | phone_offer / phone | — | — | Delivery job offer; gate rep ≥25 + 15 taxi fares | unlock only, accept window 120 s | **—** |

## 10. Test Cases

| ID | Case | Expected |
|---|---|---|
| T1 | Same `saveSeed`+day+slot+district generated twice (fresh process) | Byte-identical mission JSON, same `id` |
| T2 | 10,000 generated taxi missions | All `routeKm ≥0.8`, `tipPct ∈ [0,30]`, `surge ∈ {1,1.5}`, schema-valid |
| T3 | Taxi pay: 6.5 km, surge 1.5, tip 25%, fikka ✓ | Total 202 (example #2) |
| T4 | Delivery raw > 90 with surge | Clamp to 90 first, then ×1.5 = 135 before tip (example #7) |
| T5 | Delivery raw < 35 (0.5 km, light) | Clamped up to 35 |
| T6 | Fikka completed at 5,999 ms / 6,000 ms | Success + bonus / timeout path (strict `<6000`) |
| T7 | Haggle: counter below `floorPct`, then above | Rejected, then accepted; max 2 rounds enforced |
| T8 | Haggle `walked_away` | Status cancelled, pay 0, rep unchanged within daily grace |
| T9 | Late by 30% / by 80% of deadline | Late-complete tip ≤5% / failed at 50% fare (taxi) |
| T10 | Cancel before pickup ×4 in a day | Rep −1 only on the 4th (3/day grace) |
| T11 | Surge event starts after acceptance | No retroactive surge; missions generated inside window surge |
| T12 | Wedding + rain overlap | Surge stays ×1.5 (no stacking to ×2.25) |
| T13 | Family request during `picked_up` | Offered as secondary; main deadline unchanged; decline = no cash penalty |
| T14 | Phone offer before gate (rep 24 or 14 taxi fares) | No delivery offer; at rep 25 + 15 fares offer appears; bus/trucks never offered early |
| T15 | Unlock order fuzz: random rep/completions | Offers only ever for the next job in taxi>delivery>bus>trucks |
| T16 | Traffic incident on active route | Deadline +50% once per incident; fare `routeKm` unchanged |
| T17 | Save mid-mission, reload | Mission regenerated from seed, status/pay state identical |
| T18 | Distribution check, 5,000 spawns at 17:00 vs 03:00 | Taxi share higher at 17:00; night missions longer on average |
| T19 | Card payment completion | No fikka prompt, `fikkaBonus=0` |
| T20 | Fragile cargo + hard impact | Pay 50%, rep −3, status completed (damaged) |

## 11. Open Questions (for owner / other slices)

1. District list + demand values and node labels — owned by city slice; generator consumes `CityAPI` only.
2. Vehicle/licence prices for delivery/bus/trucks unlocks — economy sink, price separately.
3. Haggle/family dialogue line tables (Egyptian dialect) — localisation pass; state machine here is final.
4. Whether fikka denominations include 0.5 EGP coins — assumed no (min 1 EGP) for readability.

---
**Status:** COMPLETE — ready to move to `docs/` on approval. Not posted to Pachat, not pushed to GitHub in this run.
**Finished:** 2026-12-30 before 19:08 EET.
