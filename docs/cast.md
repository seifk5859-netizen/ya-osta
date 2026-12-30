# طاقم العمارة (cast.mjs)

مظاهر ثابتة للشخصيات المعروفة في اللعبة، مبنية على الجسم الواحد
في `src/characters/person.mjs` (SkinnedMesh واحد ورسم واحد لكل شخصية).

- الـids مطابقة لمفاتيح `SCHEDULES` في `src/home/family.mjs`
  (mother/father/sister/brother/bawab) و`NEIGHBORS` في
  `src/home/neighbors.mjs` (hagg_mahmoud/umm_karim/ostaz_samy/
  doaa_nurse/karim_student/abu_fady).
- الاستخدام: `makeCastMember(THREE, 'bawab')` أو
  `makeCastMember(THREE, id, { detail: 'low' })` للبعيدين.
  id غير معروف يرجع `null` ولا يوقع المشهد.
- إضافات person.mjs الجديدة (كلها في نفس الشبكة): `robe`
  جلابية/عباية، `beard`، `moustache`، `cap` طاقية، `glasses`،
  `backpack`، `apron` مريلة، `shorts` شورت كورة بشراب أبيض.
- المثلثات (v2 بعد حكم سيف seq275 إن الشخصيات وحشة): أكتاف أضيق
  منحدرة (عرض 0.49م)، وجه بحواجب وعينين ببياض وقزحية وفم وفك،
  ملابس بياقة وأزرار وجيب وخط كي، جلابية أضيق بطيات ومرد، حجاب
  بفتحة بيضاوية، مريلة وشنطة بأحزمة. 5,552–6,500 مثلثًا بالتفاصيل
  الكاملة، 3,452–4,081 بالمنخفضة، مجموع الطاقم 65,868.
- الاختبار: `node tests/cast.test.mjs`.

حدود معروفة: ذيل الجلابية مربوط بالحوض فالرجل قد تخترقه لحظيًا
في أقصى خطوة مشي، والمظاهر لم تُركَّب بعد في مشهد العمارة نفسه
(تُركَّب مع جداول family/neighbors عند توصيل المشهد الداخلي).
