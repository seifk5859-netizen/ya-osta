# ya-osta / وردية بحر النور — Shop Taxonomy & Economy (Samah slice)

Status: STARTED 2026-12-30 18:58 EET, target finish 19:08 EET.
Scope: functional shops for new browser Egyptian life game. Owner seq23-24 context.
Hard budgets (Low): ≤80 draw calls TOTAL scene, ≤200k triangles, first load target 12 MB / cap 15 MB, no external models, procedural only.
No Pachat post, no GitHub push in this run. Ready to copy to repo `docs/` later.

Prices below are TEST numbers in EGP for balancing, not real-world claims. Tune in one data file, never hard-code in scenes.

---

## 1) Global rules (apply to every shop)

**Districts & price/assortment variance** — multiplier on base price, rounded to nearest 0.5 EGP (small) / 5 EGP (large):
| District | Price × | Assortment | Look/queue |
|---|---|---|---|
| شعبي قديم (old popular) | 0.85 | staples, loose/bulk, آجل (credit) common | dense signs, crates on sidewalk, longer queues |
| سكني متوسط (residential) | 1.00 | balanced, family packs | awnings, moderate queue |
| سوق / محطة (market/station) | 1.10 | fast items, travel sizes, late hours | loud signs, standing counters, fast turnover |
| كورنيش / ساحلي (coastal) | 1.20 | drinks, snacks, seafood, seasonal | brighter emissive, outdoor seating |
| راقي / تجاري (upscale) | 1.35 | brands, imported, card payment | clean glass, short queue, no credit |

**Reputation (per shop, -100..+100)** — tiers unlock, never gate basic buying:
| Tier | Rep | Effect |
|---|---|---|
| 0 غريب | <10 | list price, cash only |
| 1 زبون معروف | 10–39 | −3%, shopkeeper greets by name, phone order accepted |
| 2 ابن الحتة | 40–74 | −7%, دفتر آجل up to 300 EGP, queue priority, holds scarce item 1 day |
| 3 صاحب مكان | 75+ | −12%, آجل up to 1,000 EGP, special/wholesale stock, shop missions & job shifts offered |
Rep gains: buy regularly +1/visit (cap/day), complete shop mission +8, repay آجل on time +5. Losses: unpaid آجل −15/week, haggle-fail spam −2, theft −50 + ban 3 days.

**Clock:** shops open/close on game clock; closed = shutter down (1 merged mesh), sign emissive off, "مغلق" decal. 24h exceptions noted per type. Prayer/Friday dip: Fri 12:00–13:30 many small shops closed (district flag, default ON شعبي/سكني, OFF راقي/كورنيش).

**Economy loops:** needs (جوع/صحة/طاقة/مظهر/رصيد موبايل/حالة عربية) → shopping list (player + family) → buy/آجل → rep → unlocks. Dynamic events: shortage (+30% one category, mission to fetch), موسم/عيد demand spike, spoilage for fresh goods (family fridge), price-check by phone before travelling.

## 2) Shop taxonomy — gameplay & economy

| # | Type | Gameplay function | Inventory / services (EGP test ranges) | Hours | District variance / rep special |
|---|---|---|---|---|---|
| 1 | سوبر ماركت Supermarket | main food/household restock, family list hub | عيش/رز/مكرونة 15–60, زيت/سكر 40–120, لبن/جبن/بيض 25–150, لحوم مجمدة 120–350/kg, منظفات 30–180, سناكس 10–50 | 07–02 (24h تجاري) | شعبي: loose staples + آجل; راقي: imported ×1.35. Rep2: توصيل للبيت |
| 2 | صيدلية Pharmacy | health, medicine for family/missions, first aid | مسكن 30–90, مضاد/دواء مزمن 60–400, فيتامين 80–350, مستلزمات أطفال 50–300, قياس ضغط/سكر 20–50 | 08–24, one 24h per district (rotating, phone shows which) | Rep1: يطلب دواء ناقص (يوصل تاني يوم); urgent night mission |
| 3 | كشري Koshary | cheap filling meal, worker lunch, social spot | طبق صغير 25–40, كبير 45–70, كمالة 10–20, رز بلبن 20–35, مشروب 15–30 | 10–01 | شعبي famous-name queue; كورنيش: takeaway boxes. Rep2: طبق "على حساب المحل" weekly |
| 4 | ميكانيكي Mechanic | car repair/upgrade, microbus job gate, parts missions | كشف 100–200, زيت وفلاتر 600–1,500, فرامل 800–2,500, كاوتش 1,500–4,500, سمكرة/دهان 2,000–12,000, بطارية 1,800–3,500 | 09–22, Fri off | شعبي: used parts −40% (risk), راقي: warranty. Rep3: شغل ورديات + قطع بالجملة |
| 5 | كشك Kiosk | impulse: drinks, snacks, cigarettes*, recharge, newspapers | مشروب غازي 12–25, مياه 5–10, بسكويت/شيبسي 8–30, شحن رصيد 10–200 (+رسوم 2–5), جرائد 5–15 | 06–03 (24h محطة) | every corner; price ×1.1 at station/night. Rep1: يحجز جريدة/طلب |
| 6 | مخبز Bakery (فرن بلدي/فينو) | daily bread ritual, morning queue, family staple | عيش بلدي 1.5–3/رغيف, فينو 2–5, كحك/بسكويت 80–250/kg, فطير 40–120, تورتة بالطلب 250–700 | 05–23 (peak 06–09) | شعبي: بلدي + طابور; راقي: patisserie. Rep2: يحجز عيش الصبح |
| 7 | جزار Butcher | fresh meat, عيد/عزومة missions, quality risk | لحم بقري 320–480/kg, ضاني 450–650, كبدة 300–450, مفروم 300–420, سجق بلدي 250–380 | 08–22 | quality tier by district; spoilage timer. Rep2: قطعية خاصة + آجل للعيد |
| 8 | ملابس Clothes | appearance stat, seasonal/عيد outfits, gifts | تيشيرت 150–450, بنطلون 350–900, جلابية 400–1,200, حذاء 500–2,000, ملابس أطفال 120–500 | 10–23 | شعبي: سوق/فصال (haggle −10–25%); راقي: fixed brand. Rep1: تقسيط قطعة كبيرة |
| 9 | موبايلات Mobile shop | phone buy/repair, balance, accessories, phone-UI unlocks | شاشة 800–3,500, بطارية 400–1,200, جراب/اسكرينة 80–350, موبايل جديد 4,500–35,000, مستعمل 1,500–8,000, صيانة سوفت 150–500 | 10–24 | Rep2: مستعمل مضمون + نقل بيانات; trade-in. Scam risk شعبي unknown shops |
| 10 | قهوة Café (قهوة بلدي) | social hub, energy, NPC info/rumours, شيشة*, games (طاولة/دومينو) | شاي 10–20, قهوة 20–45, عصير 30–70, شيشة 40–90, سندويتشات 25–80 | 06–02 (24h كورنيش) | Rep tiers = regular's table, rumour quality ↑, mission leads. No purchase needed to sit (rep decays if never order) |
| 11 | عصير Juice shop | fresh drinks, summer/heat mechanic, quick energy | قصب 15–30, مانجو/فراولة 40–90, سوبيا/تمر هندي 20–40, كوكتيل 60–120, آيس كريم 25–70 | 09–01 | كورنيش premium; موسمي prices ±25%. Rep1: "زيادة" free size-up sometimes |
| 12 | حلاق Barber | appearance/hygiene, confidence, gossip intel | حلاقة 60–150, دقن 40–80, صبغة 150–400, تنظيف بشرة 100–300 | 10–24, Mon off (some) | راقي = salon ×2. Rep2: حجز بدون انتظار + أخبار الحتة |
| 13 | خضري Greengrocer | fresh produce, daily market prices, cooking ingredients | طماطم/بطاطس 15–40/kg, خضار موسمي 10–60, فاكهة 30–150/kg, أعشاب/ليمون 10–40 | 06–23 | prices swing daily ±30% (market event). Rep1: ينقي لك الأحسن (quality+) |
| 14 | مكوجي / مغسلة Ironing & laundry | clean clothes for job/interview, time-saver | كي قطعة 10–25, غسيل+كي 25–60, بدلة 80–180, بطانية 100–250, توصيل 20–40 | 08–23 | drop-off/pick-up next day = return-trip loop. Rep2: مستعجل same-day |
| 15 | سباكة وكهربا Hardware | home repair missions, tools, upgrades for family house | أدوات 50–800, لمبات/كابلات 20–300, خلاطات/محابس 150–1,500, دهانات 200–900, تأجير عدة 50–200/يوم | 08–22 | Rep3: حساب صنايعي (trade price −15%) + missions |
| 16 | مكتبة Stationery/bookshop | school supplies (family kids), books, printing, gifts | كراسات/أقلام 10–80, كتب خارجية 80–350, طباعة ورقة 2–5, هدايا/كروت 30–250, ألعاب أطفال 60–500 | 08–22 | موسم مدارس spike. Rep1: حجز كتاب ناقص |

\* Cigarettes/shisha: keep as ambient NPC props; player purchase optional flag (age/market settings) — economy works without them.

**Identity without repetition (perf-safe):** each shop = seeded combo of {name from Egyptian trade name lists, sign colour/font from atlas, awning stripe shader params, facade tint, prop layout from 3–4 grid templates per type, shopkeeper seed}. Same archetypes, never same visible combo in one district. Name examples pattern: «سوبر ماركت النور», «صيدلية الشفاء», «كشري أبو طارق»-style generic (invented, no real brands).

## 3) Rendering budget — instancing, draw calls, triangles

**Principle:** shops share ONE material set + ONE sign atlas + ONE goods atlas. Props are `InstancedMesh` per archetype across ALL shops in the loaded chunk; per-instance colour for variety. Only ONE interior is detailed at a time (the one player is in/near); other shops = exterior shell + emissive window card. Interior loads by swapping instance ranges, not new meshes.

**Draw-call share (Low, peak, shops total ≈ 30 of 80):**
| Bucket | DC | Notes |
|---|---|---|
| Exterior shells (merged per chunk, vertex-coloured) | 4 | all visible shops |
| Signs (1 atlas, emissive) + awnings (1 instanced) | 2 | sign text baked into canvas atlas at load |
| Shutters/windows/emissive cards (merged) | 2 | closed/open state via instance colour/UV |
| Interior props instanced (≈14 archetypes: shelf, fridge, counter, crate, chair, table, rack, display case, oven, freezer, hook rail, sink, till, plant) | 14 | only active interior + near exteriors populate instances |
| Goods instanced (box/can/bottle/bag archetypes, atlas+instance colour) | 4 | density scaled by quality |
| Shopkeeper + customers (shared skinned/low-poly, instanced parts) | 4 | cap 6 NPCs in shop Low |
| **Shops peak total** | **30** | leaves 50 DC for world/vehicles/player/UI; far shops collapse to shell+sign only |

**Triangle share:** exterior LOD0 ≤1,200 tris/shop, LOD1 (far) ≤300; active interior cap by type: supermarket 22k, clothes/mobile/hardware 14k, pharmacy/butcher/bakery 12k, koshary/café/juice 10k, kiosk/barber/laundry/stationery/greengrocer 7k, mechanic (open bay + car lift) 18k. Worst case visible: exteriors (~25 shops LOD-mix ≈ 18k) + 1 interior 22k + NPCs 6k ≈ **46k of 200k** — headroom for city/vehicles. Goods are boxes (12 tris) with atlas faces; bottles 8-sided cylinders ≤48 tris, instanced.

**Sign & lighting (Low):** NO per-shop point lights. Sign = emissive atlas quad + emissive tube strips (merged boxes) with shared emissive material; fake spill = additive gradient plane on sidewalk/wall (merged, 1 DC in emissive bucket) + vertex-colour tint. Interior: emissive ceiling panels + ambient/hemisphere boost inside shop volume (shader uniform, free). Streetlights pooled globally, not per shop. Medium/High (optional): 1 pooled point light follows nearest open shop; never N lights.

**First-load share:** procedural geometry (code), sign atlas 1024² canvas-generated, goods atlas 512², shop data JSON (16 types × inventory) ≈ 60–120 KB gz. Shops total **<1.5 MB** of 12 MB target; no external models/textures to download.

## 4) Integration interfaces

Data-driven, one file `shops.json` (types, inventory, base prices, hours, prop template id) + per-instance seed in world gen. Interfaces (events, no hard coupling):
- **Mission:** `shop:mission_offer(type, repTier)`, fetch/deliver/repair/debt-collection hooks; mission items flagged `questItem` (not sellable). Mechanic/pharmacy/hardware = main mission givers; café/barber = intel.
- **Family:** family needs emit shopping list → any matching shop fulfils; آجل دفتر shared per shop, family member can be sent (time cost) if rep≥2 (delivery) or player goes. Spoilage/fridge, school season, عيد list events.
- **Phone:** price check (known shops), call to order/hold item, 24h pharmacy locator, delivery ETA, آجل balance reminder, mobile-shop balance/recharge writes to phone credit. Phone ordering requires rep≥1 or kiosk recharge.
- **Player stats:** purchase → needs (hunger/health/energy/appearance), clothes/barber → appearance for job checks, mechanic → vehicle condition, café → social/rumour flags.
- **Save:** per shop {rep, آجل balance, lastVisit, heldItem, stockSeed}; prices recomputed from base × district × event, never saved per item.

**Balancing test targets:** day-1 player can afford koshary + kiosk drink + bus; supermarket family shop ≈ 400–900 EGP; mechanic major repair = 2–4 days of microbus income (painful, آجل/loan decision); rep2 reachable in ~1 in-game week of regular shopping.

## 5) Build order (suggested)
1. Data + generic shop shell/sign/awning instancing + buy UI (supermarket, kiosk, koshary first — core loop).
2. Pharmacy, bakery, café, mechanic (missions/health/car).
3. Remaining types as prop-template + inventory variants (cheap once archetypes exist).
4. Rep/آجل/phone ordering, dynamic price events, district variance pass.

