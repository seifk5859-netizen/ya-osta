// واجهة موبايل البطل الفعلية — DOM/CSS فقط: صفر draw call وصفر مثلث.
// المضيف (تكامل مختار) يستدعي update() بحد أقصى 6 مرات/ثانية؛ لا rAF خاص هنا.
import { PHONE_APPS, openApp, closePhone, sendFamilyNeeds, familyBasket, respondOffer, batteryDead } from './phone-state.mjs';

export const APP_LABELS = {
  job: '🚖 الشغلانة', family: '👨‍👩‍👧 البيت', wallet: '💰 المحفظة',
  map: '🗺️ الخريطة', messages: '💬 الرسائل', delivery: '🛵 دليفري', settings: '⚙️ إعدادات',
};

export function formatMoney(v) {
  const num = v===Infinity||(typeof v==='string'&&+v===Infinity) ? 1e9 : Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : NaN); const n = Number.isFinite(num) ? Math.min(1e9, Math.max(0, Math.floor(num))) : 0; // Infinity سقف مليار زي money لا صفر كاذب
  return `\u2066${n.toLocaleString('en-US')} ج\u2069`; /* r356 عزل bidi للأجرة داخل جملة عربية */
}
export function batteryPercent(b) {
  const n = b===Infinity||(typeof b==='string'&&+b===Infinity) ? 1 : Number.isFinite(b) ? b : (typeof b === 'string' && b.trim() !== '' && Number.isFinite(+b) ? +b : 0); /* Infinity ممتلئة لا 0% */ return Math.round(Math.min(1, Math.max(0, n)) * 100); // بطارية محفوظة نصيًا لا تتعرض 0%
}
const hnum = v => Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : NaN); // أرقام نصية من مضيف/حفظ تُفسَّر زي البطارية والفلوس
const unreadNum = v => { if (v === Infinity || (typeof v === 'string' && +v === Infinity)) return 999; const n = Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : 0); return Math.min(999, Math.max(0, Math.floor(n))); }; // r69 Infinity شارة 999 لا مخفية // حفظ نصي '7' شارة حقيقية لا مخفية
export function unreadTotal(phone) {
  if (batteryDead(phone)) return 0; // شارة على زر «اشحن الموبايل» بلا محتوى يُقرأ تضليل
  return ['messages','delivery','family'].reduce((s, a) => s + unreadNum(phone?.unread?.[a]), 0) // r69 قنوات wallet/settings الغريبة لا تصنع شارة // مفاتيح غريبة لا تصنع شارة شبح
    + (phone?.offer ? 1 : 0) + (phone?.nextOffer ? 1 : 0); // r250 المنتظر كان بلا شارة فالمجموع 1 لا 2 // العرض شارة مستقلة عن inbox
}
export function appBadge(phone, app) {
  if (batteryDead(phone)) return ''; // اتساق مع unreadTotal: ميت بلا شارات
  const base = ['messages','delivery','family'].includes(app) ? unreadNum(phone?.unread?.[app]) : 0; // r69
  const offer = ((phone?.offer && ((phone.offer.kind === 'delivery') === (app === 'delivery'))) ? 1 : 0) + ((phone?.nextOffer && ((phone.nextOffer.kind === 'delivery') === (app === 'delivery'))) ? 1 : 0); /* r250 شارة تطبيق المنتظر كانت فاضية */ if (!(app === 'job' || app === 'delivery')) return base > 0 ? String(Math.min(99, base)) : '';
  return base + offer > 0 ? String(Math.min(99, base + offer)) : '';
}

export const TOUHA_HUD_CSS = `
#touha-phone,#touha-phone *,#touha-phone-btn,#touha-phone-btn *,#touha-touch,#touha-touch *,#touha-offer,#touha-offer *,#touha-jobstrip,#touha-jobstrip *,#touha-nav,#touha-stamina,#touha-stamina *{box-sizing:border-box}
#touha-phone{scroll-padding-top:48px;scroll-padding-bottom:64px;position:fixed;z-index:10; /* r280 تركيز محجوب باللاصقات: لا scroll-padding في اللوحة */top:calc(64px + env(safe-area-inset-top,0px));left:calc(10px + env(safe-area-inset-left,0px));width:min(340px,calc(100vw - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px) - 16px));max-height:min(calc(100dvh - 74px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px)),calc(100dvh - 364px - (var(--td-scale,1) - 1)*212px /* r342 لوحة تابلت كانت تركب عنقود اللمس 12px و34px عند تكبير1.3 */ /* r324 لوحة تابلت/ديسكتوب ممتلئة كانت تركب عنقود اللمس 40-98px رغم سقف r319 */ - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px)));overflow:auto; /* تابلت: اللوحة تقف فوق عنقود اللمس المكبر */direction:rtl; /* عرض/ارتفاع يحترمان النوتش يمين وشمال وفوق وتحت، لا 94vw تعدي تحت النوتش في landscape */
 background:linear-gradient(180deg,#10151acc,#10151ae6),var(--tp-wallpaper,url('assets/textures/phone-wallpaper.webp')) center/cover no-repeat #10151a; /* r76 seq466 خلفية موبايل AI webp تحت تعتيم يخلي النص مقروء، واللون بديل لو الصورة ما حملتش */border:1px solid #fff3;border-radius:24px;padding:14px;color:#fff;
 font-family:"YaOsta Arabic",system-ui,-apple-system,"Segoe UI","Noto Sans Arabic","Noto Naskh Arabic","Geeza Pro",Tahoma,"Traditional Arabic","Simplified Arabic",Arial,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif;box-shadow:0 12px 40px #000a}
#touha-phone[hidden]{display:none}
#touha-phone.tp-mounted{left:auto;right:calc(10px + env(safe-area-inset-right,0px));top:auto;bottom:min(calc(296px + (var(--td-scale,1) - 1)*152px + env(safe-area-inset-bottom,0px)),calc(100dvh - 236px)) /* r342 مثبت كان يدفن صف الغيار/المينيماب */;width:min(280px,max(72vw,250px));max-height:max(150px,calc(100dvh - 420px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))) /* r247 قمة المثبت كانت تحت زر الراديو 48x12 وتركب العداد عند320 */;border:3px solid #263238;box-shadow:0 10px 28px #000a} /* r71 seq432: موبايل على مثبت التابلوه وانت سايق، في اليد على رجليك */
@media (max-height:420px) and (orientation:landscape){#touha-phone.tp-mounted{bottom:calc(196px + (var(--td-scale,1) - 1)*144px + env(safe-area-inset-bottom,0px));max-height:max(114px,calc(100dvh - 248px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px)))}} /* r72 مثبت فوق صف المانويل الثالث لا فوق الدبرياش لا فوقها (مراجعة HUD r71) */
body:has(#touha-phone.tp-mounted:not([hidden])) #top{visibility:hidden}
body:has(#touha-offer:not([hidden])) #touha-phone.tp-mounted{visibility:hidden}
body:has(#touha-phone:not([hidden])) #touha-stamina{visibility:hidden} /* r352 شريط تعب كان يرسم فوق لوحة الموبايل لاندسكيب ضيق */
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */ and (max-height:560px){#touha-phone.tp-mounted{bottom:calc(222px + env(safe-area-inset-bottom,0px));max-height:calc(100dvh - 342px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px)) /* r352 أرضية96 كانت تركب زر الراديو مع safe-area */} /* r310 مثبت بورتريه قصير كان يتجاهل safe-area فيركب صف الغيار */#touha-phone:not(.tp-mounted){max-height:146px}body:has(#touha-drive.td-manual):has(#touha-offer:not([hidden])) #top{visibility:hidden}} /* r280 مثبت/غير مثبت كانا يدفنان صف الغيار عند360x480 مانويل */
@media (max-height:420px) and (orientation:landscape){body:has(#touha-phone:not(.tp-mounted):not([hidden])) #touha-drive,body:has(#touha-phone:not(.tp-mounted):not([hidden])) #wheelHud{visibility:hidden}} /* r280 زر إرسال الموبايل غير المثبت كان مغطى بالتوجيه والطارة والدوسة توجّه بدل الإرسال */ /* r247 بانر العرض كان يدفن المثبت كله 184x160 عند360: قرار العرض أولى واللوحة ترجع بعده؛ r264 نسخة مكررة حرفيًا اتشالت */ /* r72 مثبت مفتوح لا يبتلع لوحة الفلوس/البنزين */
#touha-phone.tp-mounted::before{content:'📱 على المثبت';display:block;font-size:12px;font-weight:800;opacity:.85;margin-bottom:4px}
#touha-phone .tp-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
#touha-phone .tp-status{position:sticky;top:0;z-index:2;display:flex;justify-content:space-between;align-items:center;direction:ltr;background:#0b0f13f2;border:1px solid #ffffff2e;border-radius:99px;padding:5px 12px;margin-bottom:10px;font-size:calc(13px*var(--tp-text,1));font-weight:800} /* r208 letter-spacing كان يفك حروف شريط الحالة العربية */ /* r177 seq874: شريط حالة تليفون حقيقي ساعة وشبكة وبطارية */
#touha-phone .tp-status .tp-clock{font-variant-numeric:tabular-nums}
#touha-phone .tp-status .tp-net{color:#a5d6a7}
#touha-phone .tp-status .tp-cell{display:inline-block;width:34px;height:14px;border:2px solid #fff;border-radius:4px;vertical-align:-2px;margin-inline-start:6px;position:relative;overflow:visible;margin-inline-end:5px}
#touha-phone .tp-status .tp-cell::after{content:'';position:absolute;right:-6px;top:3px;width:3px;height:6px;background:#fff;border-radius:2px} /* r181 نتوء بطارية حقيقي وشريط حالة لاصق لا يهرب مع التمرير */
#touha-phone .tp-status .tp-cell i{border-radius:2px;display:block;height:100%;background:#69f0ae}
#touha-phone .tp-status .tp-cell.low i{background:#ff5252}
#touha-phone .tp-title{font-size:calc(18px*var(--tp-text,1));font-weight:800} /* r74 حجم خط وصول: متغير واحد يكبّر نص الموبايل/البانر/الشريط/الملاحة بلا كسر مواضع */
#touha-phone .tp-batt{font-size:calc(13px*var(--tp-text,1));opacity:1} /* r80 بطارية تكبر مع خط الوصول لا أصغر نص في الترويسة */
#touha-phone .tp-batt.low{color:#ffcdd2;font-weight:700} /* r80 تباين أسوأ حالة 6.97:1 فوق منطقة فاتحة لا 3.79 */
#touha-phone .tp-apps{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}
/* r174 seq874/891/893: أيقونات تطبيقات ملونة كشاشة تليفون حقيقية، كل تطبيق بلونه */
#touha-phone .tp-apps button{min-height:66px;border-radius:18px;font-size:calc(13px*var(--tp-text,1));line-height:1.5;text-shadow:0 1px 3px #0009;box-shadow:inset 0 2px 0 #fff6,0 6px 14px #0007}
#touha-phone .tp-apps button[data-app="job"]{background:linear-gradient(160deg,#a65c00,#7a3c00) /* r188 تباين اسم التطبيق كان 1.79:1 أبيض على كهرماني فاتح؛ قمة أغمق 5.06:1 واللون باقٍ */}
#touha-phone .tp-apps button[data-app="family"]{background:linear-gradient(160deg,#c2185b,#880e4f)}
#touha-phone .tp-apps button[data-app="wallet"]{background:linear-gradient(160deg,#2e7d32,#1b5e20)}
#touha-phone .tp-apps button[data-app="map"]{background:linear-gradient(160deg,#1565c0,#0d47a1)}
#touha-phone .tp-apps button[data-app="messages"]{background:linear-gradient(160deg,#00838f,#006064)}
#touha-phone .tp-apps button[data-app="delivery"]{background:linear-gradient(160deg,#ab47bc,#4a148c)}
#touha-phone .tp-apps button[data-app="settings"]{background:linear-gradient(160deg,#546e7a,#263238)}
#touha-phone .tp-apps button[aria-pressed="true"]{color:#fff;outline:3px solid #fff;outline-offset:-3px;transform:scale(1.04);box-shadow:0 0 0 3px #ffb300,0 8px 18px #0009} /* r184 التطبيق المفتوح كان يفقد لونه بـbackground:inherit فيبقى شفافًا غامقًا؛ لونه يفضل وحلقة بيضا وكهرماني تعلّمه */
#touha-phone button{min-height:48px;min-width:48px;border:0;border-radius:14px;cursor:pointer;font-family:inherit;
 background:#10151ab8;color:#fff;font-size:calc(14px*var(--tp-text,1));font-weight:700;padding:8px 6px;position:relative} /* r76 زر تطبيق داكن فوق خلفية الصورة لا أبيض شفاف يضيع على سما فاتحة */
#touha-phone button[aria-pressed="true"]{background:#ffb300;color:#1a1200}
#touha-phone button:focus-visible{outline:3px solid #ffd54f;outline-offset:2px;box-shadow:0 0 0 5px #000}
#touha-phone .tp-apps button[aria-pressed="true"]:focus-visible{outline:3px solid #4dd0e1;outline-offset:3px;box-shadow:0 0 0 6px #000,0 0 0 9px #ffb300} /* r264 تركيز التطبيق المختار كان نفس علامة اختياره فلا يتشاف كتغيّر */
#touha-phone .tp-badge{position:absolute;top:4px;inset-inline-end:6px;background:#c62828;color:#fff; /* تباين أبيض 5.62:1 لا 4.23 على #e53935 لنص 12px */
 border-radius:99px;min-width:20px;height:20px;line-height:20px;font-size:calc(12px*var(--tp-text,1));padding:0 5px} /* r264 شارة ثابتة ضد خط الوصول */
#touha-phone .tp-hero{height:86px;border-radius:16px;margin-bottom:8px;background:linear-gradient(180deg,#0000,#10151a99),url('assets/textures/delivery-header.webp') center/cover no-repeat #263238} /* r77 seq466 ترويسة دليفري AI webp، لون بديل لو ما حملتش */
#touha-phone .tp-hero[hidden]{display:none}
#touha-phone .tp-view{white-space:pre-line;overflow-wrap:break-word; /* r188 رسائل بسطور حقيقية لا جدار نص، وكسر كلمات لا يقطع حروف عربي */background:#10151ab8; /* r76 محتوى التطبيق داكن فوق الخلفية */border-radius:16px;padding:12px;line-height:1.9;font-size:calc(15px*var(--tp-text,1))}
#touha-phone .tp-action{background:#ffb300;color:#1a1200;width:100%;margin-top:8px;position:sticky;bottom:0} /* زر الإرسال لا يختفي تحت تمرير اللوحة وعدّاد/تأكيد شغال */
#toast{z-index:21;pointer-events:none} /* فوق الاستراحة z19 والبداية z20: اختيار مود منهما كان توسته مدفونًا تحتهما، وتحت اللودر60/التشخيص95 */
#touha-stamina{position:fixed;z-index:11;pointer-events:none;direction:ltr;bottom:calc(286px + (var(--td-scale,1) - 1)*112px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);width:min(110px,30vw);height:10px;border-radius:99px;background:#10151ad9;border:1px solid #fff6;overflow:hidden}#touha-stamina i{display:block;height:100%;background:#7cb342;width:100%;transform-origin:left center} /* scaleX بدل width: لا layout كل 1% طاقة */#touha-stamina[hidden]{display:none}
@media (max-height:420px){#touha-stamina{bottom:calc(122px + (var(--td-scale,1) - 1)*96px + env(safe-area-inset-bottom,0px))}}
@media (min-width:641px) and (min-height:421px){#touha-stamina{bottom:calc(158px + (var(--td-scale,1) - 1)*130px + env(safe-area-inset-bottom,0px))}} /* شريط تعب فوق العنقودين فعلًا لا عائمًا في نص الشاشة */
#touha-phone .tp-msg:empty{display:none}#touha-phone .tp-msg{min-height:24px;font-size:calc(14px*var(--tp-text,1));color:#ffe082;position:sticky;bottom:60px;background:#10151a;z-index:1}
#touha-phone .tp-host .app{background:#ffffff12;border-radius:16px;padding:12px;line-height:1.9;font-size:calc(15px*var(--tp-text,1));margin-top:8px}
#touha-phone .tp-host button{background:#ffb300;color:#1a1200}
#touha-phone .tp-offer{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;background:#10151a;padding:6px 0}
#touha-phone .tp-offer.tp-sticky{position:sticky;bottom:0}
#touha-phone:has(.tp-action:not([hidden])) .tp-offer.tp-sticky{position:static} /* r188 صف قبول/رفض كان يدفن زر إرسال البيت/الكتم اللاصق في نفس الشريط */ /* sticky لصف العرض بس: صفوف إعدادات كانت تركب فوق بعض */
#touha-phone .tp-set-title{flex:1 0 100%;font-size:13px;font-weight:800;opacity:.85}
#touha-phone .tp-offer[hidden]{display:none}
#touha-phone .tp-offer button{flex:1}
#touha-phone .tp-accept{background:#2e7d32;color:#fff}
#touha-phone .tp-decline{background:#c62828;color:#fff}
#touha-phone-btn{position:fixed;z-index:8;top:calc(10px + env(safe-area-inset-top,0px));left:calc(10px + env(safe-area-inset-left,0px));min-height:48px;min-width:48px;border:0;border-radius:14px;
 background:#1565c0;color:#fff;padding:8px 12px;font-size:15px;font-weight:800;cursor:pointer;font-family:inherit} /* hudFit126 زر موبايل أصغر بلا نزول عن هدف لمس48، وموضعه safe-area فوق وشمال */
#touha-phone-btn .tp-badge{position:absolute;top:-6px;inset-inline-end:-6px;background:#c62828;color:#fff;
 border-radius:99px;min-width:22px;height:22px;line-height:22px;font-size:12px;padding:0 5px}
#touha-touch{position:fixed;z-index:8;bottom:calc(14px + env(safe-area-inset-bottom,0px));inset-inline-end:calc(12px + env(safe-area-inset-left,0px));display:flex;gap:10px;direction:rtl} /* rtl: inline-end = شمال، فالأمان من inset-left لا right (نوتش شمال كان يغطي الكلاكس) */
#touha-touch[hidden]{display:none}
#touha-touch button{width:56px;height:56px;border-radius:50%;border:0;background:#10151a;color:#fff;font-size:22px;cursor:pointer;font-family:inherit;touch-action:manipulation} /* hudFit126 كلاكس/تفاعل أصغر ومعتم: 64 وشبه شفاف كانا ياكلا الشاشة ويضعفا فوق مشهد فاتح */
#touha-touch button:focus-visible,#touha-phone-btn:focus-visible,#touha-offer button:focus-visible,#touha-jobstrip button:focus-visible{outline:3px solid #ffd54f;outline-offset:2px;box-shadow:0 0 0 5px #000} /* تركيز كيبورد باين على كل زر HUD لا اللوحة واللمس بس */
#touha-offer{scroll-padding-top:48px;scroll-padding-bottom:64px;position:fixed;z-index:11;top:calc(10px + env(safe-area-inset-top,0px));left:calc(50% + (env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))/2);transform:translateX(-50%);width:min(420px,calc(100vw - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px) - 16px));direction:rtl;
 max-height:calc(100dvh - 140px);overflow:auto;scrollbar-gutter:stable; /* r184 */background:repeating-conic-gradient(#111 0% 25%,#ffd54f 0% 50%) top left/14px 14px repeat-x,linear-gradient(#10151ae8,#10151ae8);border:1px solid #ffb300;border-radius:18px;padding:26px 12px 12px; /* r177 شطرنج بانر العرض كان ميتًا: قاعدة لاحقة background shorthand كانت تمسح background-image، فاتدمج طبقة فوق الخلفية نفسها */color:#fff;font-family:"YaOsta Arabic",system-ui,-apple-system,"Segoe UI","Noto Sans Arabic","Noto Naskh Arabic","Geeza Pro",Tahoma,"Traditional Arabic","Simplified Arabic",Arial,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif;box-shadow:0 12px 40px #000a}
#touha-offer[hidden]{display:none}
#touha-jobstrip{position:fixed;z-index:9;top:calc(10px + env(safe-area-inset-top,0px));left:calc(50% + (env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))/2);transform:translateX(-50%);width:min(420px,calc(100vw - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px) - 16px));direction:rtl;overflow:auto;background:#10151ad9;border:1px solid #4caf50;border-radius:14px;padding:8px 12px;color:#fff;font-family:"YaOsta Arabic",system-ui,-apple-system,"Segoe UI","Noto Sans Arabic","Noto Naskh Arabic","Geeza Pro",Tahoma,"Traditional Arabic","Simplified Arabic",Arial,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif;display:flex;gap:8px;align-items:center}
#touha-jobstrip[hidden]{display:none}
#touha-jobstrip{flex-wrap:wrap;max-height:calc(100dvh - 160px)}#touha-jobstrip .tj-text{flex:1 1 150px;min-width:0;font-size:calc(15px*var(--tp-text,1));font-weight:700;line-height:1.5}
#touha-jobstrip button{position:sticky;bottom:0;min-height:48px; /* r78 زر الإلغاء لاصق تحت الشريط القابل للتمرير: لا مقصوص بره الطية في landscape قصير */border:0;border-radius:12px;cursor:pointer;font-family:inherit;font-size:calc(14px*var(--tp-text,1));font-weight:800;background:#c62828;color:#fff;padding:0 14px}
#touha-nav{position:fixed;z-index:9;top:calc(10px + env(safe-area-inset-top,0px));left:calc(50% + (env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))/2);transform:translateX(-50%);max-width:min(420px,calc(100vw - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px) - 16px));direction:rtl;pointer-events:none;background:#10151ad9;border:1px solid #42a5f5;border-radius:99px;padding:8px 16px;color:#fff;font-family:"YaOsta Arabic",system-ui,-apple-system,"Segoe UI","Noto Sans Arabic","Noto Naskh Arabic","Geeza Pro",Tahoma,"Traditional Arabic","Simplified Arabic",Arial,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif;font-size:calc(15px*var(--tp-text,1));font-weight:800;white-space:normal;text-align:center;line-height:1.35;border-radius:18px;max-height:calc(100dvh - 220px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));overflow:hidden} /* r310 حبة ملاحة بلا سقف كانت تمتد فوق المينيماب والعنقود */
#touha-nav[hidden]{display:none}
#touha-offer .to-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap} /* r187 مهلة العرض لقارئ الشاشة مرة عند الوصول لا محذوفة ولا كل ثانية */
#touha-offer .to-count{position:sticky;top:0;z-index:1;display:inline-block; /* r234 عدّاد المهلة لاصق فوق البانر المتمرر لا يختفي لحظة القرار */background:#ffb300;color:#1a1200;border-radius:99px;padding:2px 14px;font-size:calc(20px*var(--tp-text,1));font-weight:900;line-height:1.3;margin-bottom:6px} /* r181 عدّاد العرض كبسولة كبيرة أول البانر لا مدفون آخر سطر النص تحت الطية */
#touha-offer.tp-urgent .to-count{background:#c62828;color:#fff}
#touha-offer .to-bar{height:6px;background:#ffffff2b;border-radius:99px;overflow:hidden;margin:0 0 8px} /* r269 شريط مهلة مرئي: الرقم وحده ما يبينش النسبة وانت سايق */
#touha-offer .to-bar i{display:block;height:100%;width:100%;background:#ffb300;border-radius:99px;transition:width .25s linear}
#touha-offer.tp-urgent .to-bar i{background:#c62828}
@media (prefers-reduced-motion:reduce){#touha-offer .to-bar i{transition:none}}
@media (max-height:560px){#touha-offer .to-bar{display:none}#touha-offer .to-count{font-size:calc(15px*var(--tp-text,1));padding:2px 10px;margin-bottom:4px} /* r353 عدّاد مهلة قصير كان يلغي تكبير خط الوصول */} /* r270 بانر قصير: عدّاد أصغر وشريط مخفي فالقبول يبان */
@media (max-width:640px){.tp-head{gap:4px!important}.tp-title{font-size:calc(15px*var(--tp-text,1))!important;flex:1 1 auto;min-width:0}.tp-batt{font-size:calc(11px*var(--tp-text,1))!important;flex:none} /* r354 خط كبير كان ملغيًا على عنوان/بطارية الموبايل */} /* r270 ترويسة موبايل 258px في 188 كانت تلتف وتلتهم السقف */ /* r208 تباين عدّاد الاستعجال 4.23 كان أضعف عنصر لحظة القرار، دلوقتي 5.62 */
#touha-offer .to-text{font-size:calc(16px*var(--tp-text,1));font-weight:700;line-height:1.7}
#touha-offer .to-row{display:flex;gap:8px;margin-top:8px;position:sticky;bottom:0;background:#10151a;padding-top:8px} /* قبول/رفض لا تحت طيّة بانر طويل في landscape */
#touha-offer button{flex:1;min-width:0;padding:0 2px;min-height:52px;border:0;border-radius:14px;cursor:pointer;font-family:inherit;font-size:calc(16px*var(--tp-text,1));font-weight:800}
#touha-offer .tp-accept{background:#2e7d32;color:#fff}
#touha-offer .tp-decline{background:#c62828;color:#fff}
#touha-offer button:disabled,#touha-phone .tp-offer button:disabled{background:#37474f!important;color:#fff;cursor:not-allowed} /* r85 سبب التعطيل مكتوب على الزر: opacity .45 كانت تنزّل تباينه لـ2.67:1 */
#touha-jobstrip.td-below-offer{top:calc(168px + env(safe-area-inset-top,0px))} /* عرض معلّق لا يخفي إلغاء الطلب الشغال: الشريط ينزل تحت البانر */
#touha-offer.tp-urgent{border-color:#e53935;animation:touha-urgent 0.7s ease-in-out infinite alternate}
@keyframes touha-urgent{from{box-shadow:0 12px 40px #000a}to{box-shadow:0 0 0 4px #e5393588,0 12px 40px #000a}}
@media (prefers-reduced-motion:reduce){#touha-offer.tp-urgent{animation:none}}
@media (max-width:640px){#touha-offer,#touha-jobstrip{top:calc(120px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));transform:none;width:min(220px,calc(100vw - 188px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)))} /* عمود أيسر زي الحبة: بانر/شريط لا يدفنا لوحة الفلوس والبنزين طول المشوار */#touha-nav{top:calc(120px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));transform:none;width:min(220px,calc(100vw - 188px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)));max-width:none;white-space:normal;border-radius:18px;text-align:center;line-height:1.35}#toast{top:calc(188px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));transform:none;max-width:min(220px,calc(100vw - 188px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)));max-height:calc(100dvh - 196px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));overflow:auto;text-align:center} /* hudFit126 توست موبايل سقفه داخل الشاشة بالsafe-area ويتمرر لو طال، لا يفيض تحت */ /* عمود أيسر تحت زر الموبايل: لا قص مسافة ولا ركوب لوحة #top */#touha-jobstrip.td-below-offer{top:calc(278px + env(safe-area-inset-top,0px))}#touha-offer .to-text{font-size:calc(15px*var(--tp-text,1));line-height:1.55}#touha-jobstrip{padding:5px 8px;max-height:max(120px,calc(100dvh - 356px - (var(--td-scale,1) - 1)*112px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px)));overflow:auto}#touha-jobstrip .tj-text{font-size:calc(14px*var(--tp-text,1));line-height:1.4}#touha-offer{padding:24px 10px 10px;max-height:max(125px,calc(100dvh - 356px - (var(--td-scale,1) - 1)*112px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px)))} /* عمود ضيق: خط أصغر وسقف يقف فوق عنقود التوجيه (top64+سقف ≤ H-236) لا بانر يبتلع الشاشة لحد المينيماب */#touha-phone{top:calc(120px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));width:min(320px,calc(100vw - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px) - 16px));max-height:min(max(190px,calc(100dvh - 378px - (var(--td-scale,1) - 1)*112px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))),calc(100dvh - 351px - (var(--td-scale,1) - 1)*104px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px)))}} /* لوحة بورتريه تقف فوق عنقودي المشي: امشِ والموبايل مفتوح فعلًا */ /* diagColumn115 عمود العرض/الشريط/الملاحة/الموبايل كان عند top64 تحت زر اللوج z95 ‏(64-112) فيغطي أوله وزر قبوله/بطاريته؛ نزل لـ120 بفجوة 8px وسقوفه نقصت 56px فأسفله فوق العنقود ثابت */
@media (min-width:641px) and (min-height:421px){body:has(#touha-offer:not([hidden])) #touha-phone:not(.tp-mounted){max-height:max(150px,calc(100dvh - 476px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))) /* r326 سقف لوحة تابلت قصير كان 4px عند800x480 فتنهار لشريط حشو وزر اقفل مقصوص */}} /* r324 لوحة+عرض فوق عنقود اللمس، ولاندسكيب قصير 641-739 لا سقف 2-102px يقص زر الإغلاق */
@media (max-height:420px) and (orientation:landscape){#touha-phone .tp-apps{grid-template-columns:repeat(4,1fr)}#touha-phone{max-height:calc(100dvh - 200px - (var(--td-scale,1) - 1)*96px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))}} /* لوحة landscape تقف فوق عنقود اللمس وشريط التوجيه فوقه بـ18px لا تغطيهما */
@media (min-width:641px) and (max-width:899px){#touha-offer,#touha-jobstrip{width:min(420px,calc(100vw - 480px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)))}#touha-nav{max-width:min(420px,calc(100vw - 480px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)))}#touha-jobstrip{flex-wrap:wrap}} /* حجز480 لا460 ولحد899: عند860 البانر420 كان يلامس/يركب #top فعليًا */
@media (max-width:400px){#touha-nav{white-space:normal;border-radius:18px;text-align:center}} /* حبة 320: المسافة والتحذير لا يُقصّان */
@media (min-width:641px){#touha-phone:not(.tp-mounted) .tp-head{padding-left:0}} /* r326 حشو72 ميت بعد نقل اللوحة top120 تحت زر اللوج: ترويسة تابلت كانت تلتف سطرين */ @media (max-width:640px) and (max-height:560px) and (orientation:portrait){body:has(#touha-offer:not([hidden])) #dialogue,body:has(#touha-offer:not([hidden])) #minimap{opacity:0!important;pointer-events:none}} /* r326 حوار راكب ومينيماب كانا يدفنان/يُدفنان تحت كومة بانر+شريط بورتريه قصير */ body:has(#touha-offer[data-side197]) #top{visibility:hidden} /* r326 بانر جانبي بأرضية عرض يستعير مكان لوحة الفلوس معلنا لا يركبها */ /* diagColumn115 بطارية الموبايل شمال الترويسة كانت تحت زر اللوج z95 في الشاشات الواسعة */

/* r181: واجهة رئيسية تُتشاف من أول لقطة (حكم سيف: لا واجهة حلوة) — بطاقة غامقة
   بحد كهرماني سميك وشطرنج أطول، عنوان وزر لعب أكبر بكتير، أزرار ثانوية زرقاء
   مميزة عن زر اللعب، وبطاقات مودات بحدود واضحة. تجاوزات CSS فقط فوق #start
   في index (ممنوع تعديله في الشريحة دي) وبنفس التخطيط/التمرير القديم. */
#start{background:radial-gradient(120% 90% at 50% 0%,rgba(255,179,0,.22),rgba(0,0,0,.55) 60%),linear-gradient(180deg,rgba(0,0,0,.25),rgba(0,0,0,.82)),url('assets/textures/start-backdrop.webp') center/cover no-repeat #0b1622}
#start .card{background:linear-gradient(170deg,rgba(13,43,63,.96),rgba(7,17,29,.98));border:3px solid #ffd54f;border-radius:28px;
 box-shadow:0 28px 80px rgba(0,0,0,.85),0 0 0 6px rgba(255,179,0,.18);padding-top:42px}
#start .card::before{height:26px;background:repeating-conic-gradient(#111 0% 25%,#ffd54f 0% 50%) 0 0/26px 26px}
#start .ya-logo{width:72px;height:72px;filter:drop-shadow(0 6px 14px rgba(0,0,0,.7))}
#start h1{font-size:clamp(38px,10vw,58px);line-height:1.15;color:#ffe082;text-shadow:0 3px 0 #7a4a00,0 10px 28px rgba(0,0,0,.9)}
#start .ya-temp{font-size:14px;padding:5px 16px;border-width:2px}
#saveState{border-width:2px;font-weight:700;font-size:15px}
#startBtn{min-height:76px;font-size:26px;font-weight:900;color:#26160a;border:3px solid #fff8e1;border-bottom:7px solid #b25f00;
 border-radius:20px;background:linear-gradient(180deg,#ffe082,#ffb300 55%,#ff8f00);box-shadow:0 14px 34px rgba(255,143,0,.45),inset 0 2px 0 rgba(255,255,255,.8)}
#startBtn:active{transform:translateY(4px);border-bottom-width:3px}
#newGameBtn,#installBtn{min-height:56px;font-size:17px;font-weight:800;color:#e1f5fe;background:rgba(18,58,82,.92);
 border:2px solid #4dd0e1;border-radius:16px}
#start .ya-mode{background:linear-gradient(160deg,rgba(255,255,255,.14),rgba(255,255,255,.04));border:2px solid rgba(255,255,255,.28);border-radius:18px}
#start .ya-mode h2{color:#ffe082;font-size:17px}
#start .ya-mode button{min-height:52px;font-size:16px;border-radius:14px}
#start .ya-badge{padding:3px 8px;font-size:11.5px;white-space:normal;text-align:center;max-width:100%;line-height:1.35} /* شارة التحضير الطويلة تلتف جوه بطاقتها لا تفيض على جارتها */
#start details{border-width:2px;border-radius:16px}
#start details summary{min-height:56px;font-size:16px}
#pause .card{border:3px solid #ffd54f;border-radius:26px;background:linear-gradient(170deg,rgba(13,43,63,.96),rgba(7,17,29,.98))}
@media (max-height:420px) and (orientation:landscape){
 #start .card{padding-top:36px}#start h1{font-size:27px}#startBtn{min-height:58px;font-size:20px}
 #newGameBtn,#installBtn{min-height:48px;font-size:15px}}

/* r187: هوية «بحر النور» واحدة تُقرأ من أول لقطة، وواجهتا موبايل/ديسكتوب
   منفصلتان فعلًا (حكم سيف: لا واجهة رئيسية حلوة). موبايل بورتريه = ورقة سفلية
   بعرض الشاشة وزر لعب إبهام 84px وبطاقات مود ملوّنة من فوق؛ ديسكتوب = بطاقة
   عريضة 920 وثلاثة أعمدة وhover. CSS فقط فوق #start/#speed في index (ممنوع
   تعديله هنا)، بلا تغيير أي هندسة لمس أو موضع عنقود. */
#start .card{background:
 radial-gradient(90% 46% at 50% -6%,rgba(77,208,225,.30),transparent 62%),
 radial-gradient(70% 34% at 50% 108%,rgba(255,143,0,.26),transparent 65%),
 linear-gradient(170deg,rgba(10,47,66,.97),rgba(5,18,30,.99));
 border:3px solid #ffd54f;border-radius:30px}
#start .card::after{content:'';order:99;flex:none;position:sticky;bottom:-4px;z-index:2;height:16px;margin:2px -6px -4px;border-radius:99px;
 background:repeating-radial-gradient(circle at 14px -6px,transparent 0 13px,rgba(77,208,225,.85) 14px 17px,transparent 18px 28px);
 background-size:28px 16px;background-color:rgba(5,18,30,.92)} /* موج بحر أسفل البطاقة: توقيع الاسم لا زخرفة عشوائية */
#start h1{color:#fff3e0;text-shadow:0 3px 0 #b25f00,0 0 26px rgba(255,179,0,.55),0 12px 30px rgba(0,0,0,.9)}
#start .ya-logo{width:84px;height:84px}
#startBtn{min-height:84px;font-size:29px;border-radius:24px} /* r194 letter-spacing على عربي يفك الحروف المتصلة */
#start .ya-mode{border-top:7px solid #ffd54f;padding:14px 14px 12px}
#start .ya-mode:nth-child(1){border-top-color:#ffb300;background:linear-gradient(165deg,rgba(255,179,0,.20),rgba(255,255,255,.04))}
#start .ya-mode:nth-child(2){border-top-color:#ab47bc;background:linear-gradient(165deg,rgba(171,71,188,.20),rgba(255,255,255,.04))}
#start .ya-mode:nth-child(3){border-top-color:#42a5f5;background:linear-gradient(165deg,rgba(66,165,247,.18),rgba(255,255,255,.04))}
#start .ya-mode:nth-child(4){border-top-color:#66bb6a;background:linear-gradient(165deg,rgba(102,187,106,.18),rgba(255,255,255,.04))}
#start .ya-mode:nth-child(5){border-top-color:#ef5350;background:linear-gradient(165deg,rgba(239,83,80,.18),rgba(255,255,255,.04))}
#start .ya-mode h2{font-size:19px;color:#fff}
#start .ya-badge.ok{background:#1b5e20;color:#c8e6c9;border:1.5px solid #66bb6a}
#start .ya-badge.prep{background:#3a2a10;color:#ffe082;border:1.5px solid #ffb300}
#pause .card::after{content:'';display:block;height:14px;margin-top:10px;border-radius:99px;
 background:repeating-radial-gradient(circle at 14px -6px,transparent 0 13px,rgba(77,208,225,.8) 14px 17px,transparent 18px 28px);background-size:28px 16px}
/* فتيس باين: لوحة غيار كبيرة وبوابة بإطار كهرماني وأرقام 11px ومقبض بحلقة
   بيضا. هندسة البوابة/إزاحة المقبض ±16/±6 من index كما هي حرفيًا في كل مقاس،
   فالمقبض لا يخرج من بوابته عند أي غيار. */
#gearVal{font-size:30px!important;min-width:56px;padding:2px 16px;border:3px solid #b71c1c;border-radius:14px;
 background:linear-gradient(180deg,#fff,#ffe0b2);box-shadow:0 4px 0 #7f0000,0 8px 18px rgba(0,0,0,.45)}
#gearGate{border:2px solid #ffd54f;box-shadow:inset 0 2px 8px rgba(0,0,0,.8),0 4px 12px rgba(0,0,0,.5)}
#speed #gearGate b{font-size:11px;color:#fff8e1;text-shadow:0 1px 2px #000}
#gearKnob{width:14px;height:14px;left:25px;top:10px;border:3px solid #fff3e0;box-shadow:0 3px 8px rgba(0,0,0,.75)}
#gearState{font-size:12.5px;background:rgba(255,255,255,.62)}
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{
 #start{align-items:flex-end;padding:0}
 #start .card{width:100%;max-width:100%;max-height:97dvh;border-radius:32px 32px 0 0;border-bottom:0;
  padding:46px 16px calc(16px + env(safe-area-inset-bottom,0px))}
 #start .ya-logo{width:68px;height:68px}
 #start h1{font-size:42px}
 #startBtn{min-height:84px;font-size:28px}
 #start .ya-mode{padding:14px}
 #speed{width:66px;min-height:66px;padding:4px 3px}
 #gearVal{font-size:16px!important;min-width:0;padding:0 7px}
 #gearGate{width:44px;height:22px;--gate-x:16.5px}
 #gearKnob{width:10px;height:10px;left:16px;top:5px;background:transparent;border:3px solid #ff8f00}
 #gearState{font-size:10px}} /* r194 كاسكيد hud كان يلغي ضغط r190 بورتريه: العداد 104 والبوابة 64 فوق الحوار؛ دلوقتي 66/44 زي index والمقبض حلقة لا تدفن الرقم */
@media (max-height:420px) and (orientation:landscape){
 #gearVal{font-size:19px!important;min-width:42px;padding:0 10px}
 #gearGate{width:46px;height:23px}
 #gearKnob{width:10px;height:10px;left:18px;top:6.5px;border-width:2px}
 #start .card::after{display:none}} /* لاندسكيب قصير: لا موج ياكل ارتفاع، والبوابة بمقاس index */
@media (min-width:900px) and (hover:hover) and (pointer:fine){
 #start .card{width:min(920px,100%);max-width:min(920px,100%);padding:48px 36px 26px}
 #start .ya-modes{grid-template-columns:repeat(3,1fr);gap:14px}
 #start .ya-mode{transition:transform .16s ease,border-color .16s ease}
 #start .ya-mode:hover{transform:translateY(-4px);border-color:#ffd54f}
 #startBtn{width:min(560px,100%);align-self:center}
 #startBtn:hover{filter:brightness(1.07)}
 #newGameBtn,#installBtn{width:min(560px,100%);align-self:center}}
@media (prefers-reduced-motion:reduce){#start .ya-mode{transition:none}#start .ya-mode:hover{transform:none}}
/* r190 seq938: موبايل البطل والعروض مضغوطة — زر موبايل أصغر، لوحة300 بدل340،
   عرض/شريط مهمة تحت صف الهدف لا فوقه، وأزرار لمس48 بدل56. ديسكتوب بلا تغيير. */
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{
 #touha-phone-btn{top:calc(8px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));min-height:48px;min-width:48px;padding:8px 10px;font-size:14px;border-radius:12px}
 #touha-phone{top:calc(62px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));width:min(300px,calc(100vw - 16px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)));padding:10px;border-radius:16px}
 #touha-offer,#touha-jobstrip,#touha-nav{top:calc(32px + 104px*var(--tp-text,1) + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));right:calc(8px + env(safe-area-inset-right,0px));width:auto;max-width:none;transform:none;padding:10px;border-radius:14px}
 #touha-offer .to-text{font-size:calc(14.5px*var(--tp-text,1));line-height:1.55}
 #touha-offer button{min-height:48px;font-size:calc(15px*var(--tp-text,1))}
 #touha-jobstrip.td-below-offer{top:calc(118px + env(safe-area-inset-top,0px))}
 #touha-stamina{bottom:calc(190px + env(safe-area-inset-bottom,0px));width:min(100px,28vw);height:8px}
 #touha-touch{gap:8px;bottom:calc(10px + env(safe-area-inset-bottom,0px))}
 #touha-touch button{width:48px;height:48px;font-size:19px}
}
@media (max-height:420px) and (orientation:landscape){
 #touha-phone-btn{top:calc(8px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));min-height:48px;min-width:48px;padding:8px 10px;font-size:14px;border-radius:12px}
 #touha-phone{top:calc(62px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));width:min(320px,calc(100vw - 16px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)));padding:10px;border-radius:16px}
 #touha-offer,#touha-jobstrip,#touha-nav{top:calc(62px + env(safe-area-inset-top,0px));padding:10px;border-radius:14px}
 #touha-offer .to-text{font-size:calc(14.5px*var(--tp-text,1));line-height:1.5}
 #touha-offer button{min-height:48px;font-size:calc(15px*var(--tp-text,1))}
 #touha-stamina{bottom:calc(84px + env(safe-area-inset-bottom,0px));width:min(100px,28vw);height:8px}
 #touha-touch button{width:48px;height:48px;font-size:19px}
}

/* r194 واجهة رئيسية/موبايل/فتيس — حكم سيف: لا واجهة رئيسية، أزرار موبايل
   حجم/شكل غير مناسب، ولا فتيس واضح. طبقة أخيرة في الكاسكيد (نفس القيم في
   index وhud فترتيب الحقن لا يفرق): قائمة لعب حقيقية كل موداتها وزر لعبها
   اللاصق يتشافوا بلا تمرير طويل، فتيس بلوحة وبوابة كبيرة أرقامها مقروءة
   ومقبضها محسوب على أعمدة البوابة، وعداد لا تخفي إبرته رقمه. */
#start h1::after{content:'🚖 وردية تاكسي في مدينة بحر النور';display:block;margin-top:6px;font-size:14px;font-weight:700;color:#b3e5fc;text-shadow:none;letter-spacing:0}
#start .ya-mode p{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#startBtn{position:sticky;bottom:0;z-index:3}
#speedVal{position:relative;z-index:2}
#needle{z-index:1;opacity:.85}
#needle::after{width:11px;height:11px;margin-left:-5.5px;bottom:-5px;border-width:2px}
#gearState{white-space:normal;overflow-wrap:break-word;max-width:94%} /* r202 nowrap هنا كان يلغي إصلاح r201 في index بالكاسكيد فالسطر يفيض بره العداد */
#gearGate{background:#1a0f04 repeating-linear-gradient(90deg,transparent 0 calc(33.333% - 2px),rgba(255,213,79,.55) calc(33.333% - 2px) 33.333%)}
#speed #gearGate b{font-size:12px;color:#fff8e1;text-shadow:0 1px 2px #000}
#gearKnob{left:calc(50% - 8px);top:calc(50% - 8px);width:16px;height:16px;border:3px solid #fff8e1;box-shadow:0 0 0 3px rgba(255,143,0,.55),0 4px 10px rgba(0,0,0,.8)}
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{
 #start{align-items:stretch;padding:calc(10px + env(safe-area-inset-top,0px)) calc(10px + env(safe-area-inset-right,0px)) calc(10px + env(safe-area-inset-bottom,0px)) calc(10px + env(safe-area-inset-left,0px))}
 #start .card{width:100%;max-width:100%;height:100%;max-height:100%;border-radius:28px;border-bottom:3px solid #ffd54f;padding:38px 14px 14px;gap:8px}
 #start .card::before{height:20px;background-size:20px 20px}
 #start .ya-logo{width:52px;height:52px}
 #start h1{font-size:32px;line-height:1.15}
 #start h1::after{font-size:12.5px;margin-top:4px}
 #start .ya-temp{font-size:12px;padding:3px 12px}
 #saveState{font-size:13px;line-height:1.6;padding:8px 12px}
 #startBtn{min-height:68px;font-size:24px;border-radius:20px}
 #newGameBtn,#installBtn{min-height:52px;font-size:15px}
 .ya-modes{grid-template-columns:1fr 1fr;gap:8px}
 #start .ya-mode{padding:10px 10px 8px;border-radius:16px}
 #start .ya-mode:nth-child(5){grid-column:span 2}
 #start .ya-mode:nth-child(5) p{-webkit-line-clamp:1}
 #start .ya-mode h2{font-size:16px;margin:0 0 4px}
 #start .ya-mode p{font-size:12px;line-height:1.55;margin:4px 0 0}
 #start .ya-badge{font-size:11px;padding:2px 8px}
 #start details summary{min-height:48px;font-size:14px}
 #speed{left:calc(8px + env(safe-area-inset-left,0px));bottom:calc(202px + env(safe-area-inset-bottom,0px));top:auto;width:132px;min-height:0;padding:8px 8px 9px;border-radius:24px}
 #speedVal{font-size:30px;line-height:1.05}
 #speedArc{height:30px;left:10px;right:10px;top:5px} /* r359 قاع القوس فوق سطر كم/ساعة */
 #needle{height:19px;top:6px}
 #gearVal{font-size:24px!important;min-width:58px;padding:1px 10px;border-radius:13px}
 #gearState{font-size:11.5px;padding:2px 6px}
 #rpmWrap{height:10px;margin-top:5px}
 #gearGate{width:92px;height:38px;--gate-x:34.5px;margin-top:6px;border-radius:12px}
 #minimap{width:72px;height:72px;bottom:calc(161px + env(safe-area-inset-bottom,0px));right:calc(8px + env(safe-area-inset-right,0px));border-radius:16px}
 body:has(#touha-drive.td-manual) #minimap{bottom:calc(220px + env(safe-area-inset-bottom,0px))}
 #dialogue{left:calc(148px + env(safe-area-inset-left,0px));right:calc(8px + env(safe-area-inset-right,0px));transform:none;max-width:none;bottom:calc(270px + env(safe-area-inset-bottom,0px))}
}
@media (max-height:420px) and (orientation:landscape){
 #start .card{width:min(880px,100%);padding:34px 20px 14px;gap:7px;border-radius:24px}
 #start .card::before{height:16px;background-size:16px 16px}
 #start .ya-logo{display:none}
 #start h1{font-size:26px;line-height:1.15}
 #start h1::after{font-size:12px;margin-top:2px}
 #start .ya-temp{font-size:11.5px;padding:2px 10px}
 #saveState{font-size:12.5px;line-height:1.5;padding:6px 12px}
 #startBtn{min-height:56px;font-size:21px;border-radius:16px}
 #newGameBtn,#installBtn{min-height:48px;font-size:14px}
 .ya-modes{grid-template-columns:repeat(3,1fr);gap:8px} /* r256 ستايل hud المحقون بعد index كان يكسب بـ5 أعمدة فيلتف زر الاختيار 7-12 سطرًا */
 #start .ya-mode{padding:9px 8px 7px;border-radius:14px}
 #start .ya-mode h2{font-size:14.5px;margin:0 0 3px}
 #start .ya-mode p{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:11px;line-height:1.35} /* r256 وصف المودات كان مخفيًا تمامًا لاندسكيب قصير */
 #start .ya-badge{font-size:10.5px;padding:2px 6px}
 #start details summary{min-height:48px;font-size:13.5px}
 #speed{left:calc(8px + env(safe-area-inset-left,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px));top:auto;width:72px;min-height:0;padding:6px 5px 7px;border-radius:20px}
 #speedVal{font-size:25px;line-height:1.05}
 #speedArc{height:28px;left:7px;right:7px;top:4px}
 #needle{height:16px;top:5px}
 #gearVal{font-size:20px!important;min-width:48px;padding:0 8px;border-radius:11px}
 #gearState{font-size:10.5px;padding:1px 4px}
 #rpmWrap{height:8px;margin-top:4px}
 #gearGate{width:56px;height:30px;--gate-x:21px;margin-top:5px;border-radius:10px}
 #speed #gearGate b{font-size:11px}
 #gearKnob{left:calc(50% - 7px);top:calc(50% - 7px);width:14px;height:14px}
 #minimap{width:68px;height:68px;bottom:calc(8px + env(safe-area-inset-bottom,0px));right:calc(8px + env(safe-area-inset-right,0px));border-radius:14px}
}
@media (min-width:901px) and (min-height:421px){
 #start h1{font-size:48px}
 #startBtn{min-height:72px;font-size:26px}
 #speed{width:148px}
 #gearGate{width:104px;height:42px;--gate-x:39px;margin-left:auto;margin-right:auto}
}

/* r205 شريط علوي بلا قص/ازدحام: قبل، عرض/شريط/ملاحة في المنتصف فوق الهدف
   (ديسكتوب top10) وبعرض كامل فوق الهدف بورتريه (top136) ويركب #top
   لاندسكيب، ولوحة الموبايل top62 فوق زر اللوج top64. بعد: كل عنصر في
   عموده — موبايل/بوز/لوج شمال، هدف تحت اللوج، HUD يمين، والعروض في
   عمود الهدف نفسه تحته أو يمينه حسب المقاس، ونص #top يلتف لا ellipsis. */
#top .row{flex-wrap:wrap}
#top .row span{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:break-word}
#top .row b{margin-inline-start:auto}
#objective{overflow-wrap:break-word}
#touha-phone{top:calc(120px + env(safe-area-inset-top,0px))}
@media (min-width:901px){
 #touha-offer,#touha-jobstrip,#touha-nav{top:calc(84px + env(safe-area-inset-top,0px))}
 #objective{max-width:min(520px,calc(100vw - 560px))}
}
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{
 #objective{top:calc(120px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));right:auto;transform:none;width:min(150px,44vw);max-width:min(150px,44vw)}
 #touha-offer,#touha-jobstrip,#touha-nav{top:calc(184px + env(safe-area-inset-top,0px)) /* r234 تحت لوحة الفلوس فعلًا لا 132 راكبة عليها */;left:calc(166px + env(safe-area-inset-left,0px));right:calc(8px + env(safe-area-inset-right,0px));width:auto;max-width:none;transform:none}
 #touha-jobstrip.td-below-offer{top:calc(300px + env(safe-area-inset-top,0px))}
 #touha-phone{top:calc(120px + env(safe-area-inset-top,0px))}
 body:has(#touha-phone:not([hidden])) #speed{visibility:hidden} /* r247 استثناء المثبت كان يركب العداد 38x36 عند320 */ /* r220 لوحة موبايل بورتريه كانت تدفن قمة العداد ورقم السرعة 32×132 */
 #dialogue{right:calc(88px + env(safe-area-inset-right,0px))} /* r220 حوار مكدس كان يركب المينيماب 72×37 */
}
@media (max-height:420px) and (orientation:landscape){
 #objective{max-width:min(280px,calc(100vw - 448px))}
 #touha-offer,#touha-jobstrip,#touha-nav{top:calc(88px + env(safe-area-inset-top,0px));left:50%;right:auto;transform:translateX(-50%);width:min(280px,max(200px,calc(100vw - 502px)));max-width:min(280px,max(200px,calc(100vw - 502px))) /* r252 بانر لاندسكيب 568 كان 66px وزرا قبول 19px */ /* r247 عند740 قبول العرض كان تحت فرامل اليد 20.5x37: البانر ينتهي قبل عنقود اليمين */}
 body:has(#touha-offer:not([hidden])) #dialogue{opacity:0!important} /* r220 حوار لاندسكيب كان مرسومًا كله فوق أسفل البانر ولا شريط حر أصلًا */
 #touha-phone{top:calc(120px + env(safe-area-inset-top,0px));max-height:calc(100dvh - 128px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))}
}

/* r222 واجهة رئيسية مقنعة (حكم سيف: غير مقنعة): هوية تاكسي كحلي/
   كهرماني أجرأ، بطاقات مودات بشريط جانبي، وزر لعب أكبر. هندسة
   HUD اللعب بلا لمس فحساب التداخل ثابت. نفس القيم index وhud. */
#start .card{background:linear-gradient(170deg,rgba(10,38,58,.97),rgba(5,14,24,.98));border:3px solid #ffd54f;box-shadow:0 28px 80px rgba(0,0,0,.75),0 0 0 6px rgba(255,179,0,.16)}
#start h1{color:#ffe082;text-shadow:0 3px 0 #7a4a00,0 10px 28px rgba(0,0,0,.9)}
#start .ya-mode{background:linear-gradient(160deg,rgba(255,255,255,.15),rgba(255,255,255,.04));border:2px solid rgba(255,213,79,.45);border-inline-start:6px solid #ffb300;border-radius:18px}
#start .ya-mode h2{color:#fff8e1}
#startBtn{min-height:72px;font-size:25px;font-weight:900;border:3px solid #fff8e1;border-bottom:7px solid #b25f00;border-radius:20px}
#startBtn:active{transform:translateY(4px);border-bottom-width:3px}
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{
 #start .ya-logo{width:60px;height:60px}
 #start h1{font-size:34px}
 #start .ya-mode h2{font-size:17px}
 #startBtn{min-height:72px;font-size:25px}
}
@media (min-width:901px) and (min-height:421px){#start h1{font-size:52px}}
/* r217 واجهة قيادة تُقرأ في الشمس والليل: لوحة فلوس بشريط شطرنج تاكسي
   وأرقام tabular وشريط مقسّم، هدف كحلي مصمت، وعداد تابلوه غامق برقم أبيض
   متوهج وغيار كهرماني بدل الكريمي الباهت. صفر تغيير في أي عرض/موضع/سقف
   (حشو علوي للشطرنج بس)، فالتداخلات المحسوبة قبل كده ثابتة. نفس القيم
   في index وhud فترتيب الحقن لا يفرق. */
#top{background:repeating-conic-gradient(#111 0 25%,#ffd54f 0 50%) top left/14px 14px repeat-x,linear-gradient(165deg,rgba(13,43,63,.96),rgba(7,18,29,.97));border:2px solid #ffd54f;padding-top:18px}
#top .row b,#top .stat b{font-variant-numeric:tabular-nums}
#money{color:#ffd54f;font-size:1.18em}
.bar{background:repeating-linear-gradient(90deg,rgba(0,0,0,.72) 0 10px,rgba(255,255,255,.28) 10px 11px);box-shadow:inset 0 1px 3px #000}
.bar i{box-shadow:0 0 6px rgba(255,179,0,.75)}
#objective{background:linear-gradient(180deg,#0d2b3f,#07121d);color:#fff;border:2px solid #ffd54f}
#speed{background:radial-gradient(120% 90% at 50% 0%,#1d4258,#07121d 72%);color:#fff;border:3px solid #ffd54f;box-shadow:0 14px 34px rgba(0,0,0,.65),inset 0 2px 0 rgba(255,255,255,.35)}
#speedVal{color:#fff;font-variant-numeric:tabular-nums;text-shadow:0 0 14px rgba(255,179,0,.85),0 2px 3px #000}
#speed span{color:#ffe082;opacity:1}
#speedArc{border-top:5px solid #69f0ae;border-left:5px solid #ffd54f;border-right:5px solid #ff5252;opacity:.55} /* r359 مرآة index: حقن hud اللاحق كان يلغي إصلاح r358 بالكاسكيد */
#gearVal{background:linear-gradient(180deg,#ffe082,#ff8f00);color:#26160a;border-color:#fff8e1;box-shadow:0 4px 0 #7a4a00,0 8px 18px rgba(0,0,0,.5)}
#gearState{background:#0d47a1;color:#e1f5fe}
#rpmWrap{background:#000;border-color:#ffd54f}
#minimap{border:3px solid #ffd54f}
#phoneBtn{border:2px solid #b3e5fc}
#pauseBtn{background:linear-gradient(180deg,#ffe082,#ffb300);color:#26160a;border:2px solid #fff8e1}

/* r300 عدسات ما بعد r297: بورتريه قصير جدًا كان بره كل القواعد،
   ووصف المودات مقصوص، وآخر محتوى التابلت مدفون تحت الزر اللاصق. */
#touha-phone,#touha-offer{scroll-padding-bottom:92px}
#start .ya-mode p{display:block;-webkit-line-clamp:unset;overflow:visible}
body:has(#touha-phone:not([hidden])) #touha-look-hint,body:has(#touha-phone:not([hidden])) #touha-steer-hint,body:has(#toast:not(:empty)) #touha-look-hint,body:has(#toast:not(:empty)) #touha-steer-hint{display:none!important}
@media (min-width:641px) and (min-height:421px){#start .card,#pause .card{padding-bottom:88px;scroll-padding-bottom:88px}#yaLoader .ya-card{padding-bottom:68px;scroll-padding-bottom:68px}}
@media (max-width:640px) and (max-height:560px) and (orientation:portrait){#touha-nav{font-size:calc(13px*min(var(--tp-text,1),1.15))}}
@media (max-height:420px) and (orientation:landscape){#touha-nav{font-size:calc(13px*min(var(--tp-text,1),1.15));max-height:calc(100dvh - 248px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))}} /* r324 حبة ملاحة لاندسكيب قصير كانت تُقص وتمتد فوق حجز العنقود */
@media (max-width:640px) and (max-height:420px) and (orientation:portrait){
 #touha-offer,#touha-jobstrip,#touha-nav{top:calc(58px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));right:auto;width:min(220px,calc(100vw - 188px));max-width:none;transform:none; /* r342 عمود بعرض الشاشة كان يغطي لوحة الفلوس */max-height:calc(100dvh - 196px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))}
 #touha-phone{top:calc(58px + env(safe-area-inset-top,0px));width:min(208px,calc(100vw - 16px));max-height:calc(100dvh - 268px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))} /* r342 لوحة بورتريه قصير جدًا أضيق وأقصر فلا تدفن قبول العرض */
 body:has(#touha-phone:not([hidden])) #top{visibility:hidden}
 #objective{top:calc(58px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px));right:auto;transform:none;max-width:min(150px,44vw)}
 #minimap{width:56px!important;height:56px!important;bottom:calc(176px + env(safe-area-inset-bottom,0px))!important;right:calc(8px + env(safe-area-inset-right,0px))}
 #speed{bottom:calc(176px + env(safe-area-inset-bottom,0px))!important}
 #dialogue{bottom:calc(176px + env(safe-area-inset-bottom,0px))!important;max-height:58px;overflow:auto} /* r302 حوار الراكب كان مخفيًا تمامًا في البورتريه القصير: حبة سطرين فوق العنقود بدل الحذف */
 #touha-offer,#touha-jobstrip{max-height:calc(100dvh - 252px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))}
 #touha-phone{max-height:calc(100dvh - 244px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))}
}
@media (max-width:640px) and (orientation:landscape) and (min-height:421px) and (max-height:560px){
 /* r302 مقاس 568x425 كان بين نظامين: بانر/حبة/شريط فوق عنقود التوجيه ولوحة موبايل 75px والمثبت فوق الدواسات */
 #touha-offer,#touha-jobstrip,#touha-nav{top:calc(62px + env(safe-area-inset-top,0px));left:calc(204px + env(safe-area-inset-left,0px));width:min(210px,calc(100vw - 392px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))) /* r353 عمود 568 كان يركب لوحة الفلوس 10px مع النوتش */;transform:none}
 #touha-jobstrip.td-below-offer{top:calc(212px + env(safe-area-inset-top,0px))}
 #touha-phone{top:calc(62px + env(safe-area-inset-top,0px));max-height:calc(100dvh - 70px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))}
 #touha-phone.tp-mounted{bottom:calc(196px + env(safe-area-inset-bottom,0px));max-height:120px}
 #dialogue{max-width:min(272px,calc(100vw - 24px))!important}
}
@media (max-width:640px) and (orientation:landscape) and (min-height:421px) and (max-height:560px){#touha-phone{top:calc(120px + env(safe-area-inset-top,0px));max-height:calc(100dvh - 128px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))}body:has(#touha-offer:not([hidden])) #touha-phone:not(.tp-mounted){visibility:hidden}} /* r342 زر لوج فوق ترويسة اللوحة وبانر فوقها عند568: العرض أولى معلنًا */
@media (forced-colors:active){.bar i,#touha-offer .to-bar i,#touha-phone .tp-status .tp-cell i{background:CanvasText!important;forced-color-adjust:none}#touha-drive button,#touha-phone button,#touha-offer button{border:2px solid ButtonText}}
@media (max-width:640px) and (orientation:landscape) and (max-height:560px){body:has(#touha-phone:not(.tp-mounted):not([hidden])) #touha-drive,body:has(#touha-phone:not(.tp-mounted):not([hidden])) #wheelHud{visibility:hidden}} /* r337 لوحة 568x425 كانت تدفن العنقودين والقيادة شغالة تحتها */
@media (min-width:641px) and (max-width:900px){#touha-offer,#touha-jobstrip,#touha-nav{top:calc(64px + env(safe-area-inset-top,0px))}#touha-offer,#touha-jobstrip{left:calc(10px + env(safe-area-inset-left,0px));right:auto;transform:none;width:min(340px,max(220px,calc(100vw - 480px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))))}} /* r359 بانر تابلت 641-900 كان لسه وسط الطريق، عمود شمال زي الديسكتوب */ /* r342 safe-area */ /* r337 تابلت 800: عرض/شريط/ملاحة/هدف/راديو كلهم top10 */
@media (min-width:901px){#touha-drive{padding-left:calc(170px + env(safe-area-inset-left,0px))}body:has(#touha-phone:not(.tp-mounted):not([hidden])):has(#touha-offer:not([hidden])) #wheelHud{visibility:hidden}#touha-offer,#touha-jobstrip{top:calc(64px + env(safe-area-inset-top,0px));left:calc(10px + env(safe-area-inset-left,0px));right:auto;transform:none;width:min(340px,calc(100vw - 520px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)))}#touha-nav{top:calc(64px + env(safe-area-inset-top,0px))!important;left:calc(10px + env(safe-area-inset-left,0px));right:auto;transform:none;max-width:min(340px,calc(100vw - 520px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)))}#touha-offer{padding:20px 10px 10px}#touha-offer .to-text{font-size:calc(15px*var(--tp-text,1));line-height:1.55}} /* r356 لعب حي: بانر العرض كان وسط الشاشة فوق الطريق بعرض420 — عمود شمال تحت أزرار الفتيس/الراديو، والطارة لا تدفن قبوله مع اللوحة */
@media (min-width:641px) and (max-width:1024px){#objective{top:calc(64px + env(safe-area-inset-top,0px))!important}}
@media (min-width:641px) and (max-width:900px){#objective{left:calc(50% + 74px)!important;max-width:min(520px,calc(100vw - 520px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)))!important /* r354 حبة هدف تابلت كانت تركب لوحة الفلوس 103px */}} /* r343 هدف تابلت كان يركب زر اللوج ولوحة الفلوس */
@media (max-width:640px) and (orientation:landscape) and (min-height:421px) and (max-height:560px){#touha-stamina{bottom:calc(84px + env(safe-area-inset-bottom,0px))!important;width:min(100px,28vw);height:8px}#wheelHud{width:64px!important;height:64px!important;bottom:calc(8px + env(safe-area-inset-bottom,0px))!important}#handL{transform-origin:calc(50% + 26px) 50%}#handR{transform-origin:calc(50% - 26px) 50%}#touha-offer,#touha-jobstrip,#touha-nav{max-width:calc(100vw - 24px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))}} /* r343 تعب 568 كان يقطع البانر وطارة 104 تدفن الحوار وعرض بلا خصم safe-area */
@media (max-width:400px) and (max-height:480px) and (orientation:portrait){#wheelHud{display:none!important}} /* r343 حوار بورتريه قصير مدفون تحت الطارة */ /* r342 هدف تابلت كان يركب زر الراديو */ /* r337 عداد 148 كان يركب عنقود التوجيه 36px عند1024 */

`;

// phone: حالة phone-state. callbacks: onSendFamily(result), onToggle(open), onMuted(muted)
export function createTouhaHud({ doc = globalThis.document, phone, audio = null,
                                 onSendFamily = null, onToggle = null, onBeforeSendFamily = null, onBeforeRespond = null, onAction = null,
                                 onOffer = null, onToast = null, onMuted = null, onVolume = null, touchButtons = true, hostSlot = null, onCancelJob = null, settings = null, onSettings = null, phoneKey = null, canOpenPhone = null } = {}) { // hostSlot(el,app): محتوى مضيف (جيران/سكن شهد) يعيش جوه اللوحة بدل ما يضيع مع hideLegacy؛ phoneKey اختياري (مثل 'KeyP') افتراضيًا لا مفتاح؛ canOpenPhone بوابة مضيف اختيارية قبل الجاهزية
  const deadHud = reason => ({ ok: false, reason, render: () => false, update: () => false, notifyChanged: () => false, resetConfirms: () => false, setStamina: () => false, setSettings: () => false, setPaused: () => false, setMounted: () => false, mounted: false, setHostStale: () => false, guardPromoted: () => false, refreshHost: () => false, settings: { buttonScale: 1, textScale: 1, vibration: true, lookSensitivity: 1, steerSensitivity: 1, quality: 'medium', gearbox: 'auto', radio: 'off' }, hornHeld: () => 0, resetHorn: () => false, destroy() {} }); // r83 شكل ميت=حي حرفيًا: نداء mounted/stale عند الفشل كان TypeError
  if (!doc?.createElement || !doc.body || !phone) return deadHud('no_dom_or_phone');
  if (['touha-phone','touha-phone-btn','touha-offer','touha-touch','touha-nav','touha-jobstrip','touha-stamina'].some(id => doc.getElementById?.(id))) return deadHud('already_mounted'); // بقايا أي عنصر تمنع ازدواج ids

  let createdStyle = null;
  if (!doc.getElementById?.('touha-phone-style')) {
    createdStyle = doc.createElement('style');
    createdStyle.id = 'touha-phone-style'; createdStyle.textContent = TOUHA_HUD_CSS;
    (doc.head ?? doc.body).appendChild(createdStyle);
  }

  const btn = doc.createElement('button');
  btn.id = 'touha-phone-btn'; btn.type = 'button';
  btn.setAttribute?.('aria-label', 'افتح موبايل الأسطى'); btn.setAttribute?.('aria-controls', 'touha-phone'); // phoneDialog102 زر بيعلن فتح/قفل من غير ما يقول بيتحكم في إيه
  const panel = doc.createElement('section');
  panel.id = 'touha-phone'; panel.hidden = true;
  panel.setAttribute?.('role', 'dialog'); panel.setAttribute?.('aria-modal', 'false'); /* r242 لوحة موبايل غير modal صراحة مع نقل تركيز عند الفتح */ panel.setAttribute?.('aria-label', 'موبايل الأسطى'); // phoneDialog102 لوحة موبايل بلا role: قارئ الشاشة لا يعرف إن ده حوار اتفتح

  const head = doc.createElement('div'); head.className = 'tp-head';
  const title = doc.createElement('div'); title.className = 'tp-title'; title.innerHTML = '<span aria-hidden="true">📱</span> موبايل الأسطى'; // phoneDialog102 إيموجي العنوان لا يتقري بصوت عالي
  const batt = doc.createElement('div'); batt.className = 'tp-batt'; batt.setAttribute?.('role', 'img'); // phoneDialog102 aria-label على div بلا role تُتجاهل: نسبة البطارية لا تصل قارئ الشاشة
  const closeBtn = doc.createElement('button'); closeBtn.type='button'; closeBtn.textContent='✖ اقفل'; closeBtn.dataset.close='1'; closeBtn.setAttribute?.('aria-label','اقفل الموبايل');
  closeBtn.addEventListener('click', e => { if (e.isTrusted === false) return; /* r296 نقرة اصطناعية كانت تقفل الموبايل */ if (destroyed) return; disarmConfirms134(); closePhone(phone); /* confirmClose135 قفل الموبايل كان يفك تأكيد الإرسال بس ويسيب تأكيد الإلغاء مسلّحًا ينتقل لشريط القيادة فدوسة واحدة وانت سايق تلغي الطلب */ try { onToggle?.(!!phone.open); } catch {} render(true); try { btn.focus?.(); } catch {} }); // r66 مجمّدة مفتوحة: لا إبلاغ قفل كاذب // إغلاق باللمس جوه اللوحة، لا Escape بس
  const status = doc.createElement('div'); status.className = 'tp-status'; status.setAttribute?.('aria-hidden','true'); // r177 ساعة/شبكة/بطارية مرئية، وقارئ الشاشة عنده aria-label البطارية أصلًا
  const clockEl = doc.createElement('span'); clockEl.className = 'tp-clock';
  const netEl = doc.createElement('span'); netEl.className = 'tp-net'; netEl.textContent = '▂▄▆█ 4G';
  const cellEl = doc.createElement('span'); cellEl.className = 'tp-cell'; const cellFill = doc.createElement('i'); cellEl.appendChild(cellFill);
  const battWrap = doc.createElement('span'); battWrap.append(netEl, cellEl);
  status.append(clockEl, battWrap);
  head.append(title, batt, closeBtn);

  const apps = doc.createElement('div'); apps.className = 'tp-apps';
  const appBtns = {};
  for (const app of PHONE_APPS) {
    const b = doc.createElement('button');
    b.type = 'button'; b.dataset.app = app;
    b.addEventListener('click', e => { if (e.isTrusted === false) return; /* r296 نقرة اصطناعية كانت تبدّل تطبيق الموبايل وتمسح unread */ if (destroyed) return; if (hudStale) { refuseStale129('app', 'تبويب قديم — حدّث الصفحة عشان تبدّل تطبيق الموبايل'); return; } if (hudPaused) { refusePaused131('app', 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان تبدّل تطبيق الموبايل'); return; } // pausedBtns131 بوز/stale: لا تبديل ولا مسح unread، وبسبب مكتوب بدل زر ميت (القفل من زر الموبايل/Escape)
      disarmConfirms134(); const was = phone.open; openApp(phone, app); panel.scrollTop = 0; /* r204 تمرير اللوحة لا ينتقل بين التطبيقات */ /* confirmAppSwitch139 تبديل التطبيق كان يفك تأكيد الإرسال بس ويسيب تأكيد إلغاء مسلّحًا: تسليح في تطبيق الشغل ولفة في البيت ورجوع جوه 4ث ودوسة واحدة تلغي بلا تأكيد جديد، ولافتة متأكد عايشة على الشريط وانت في تطبيق تاني */ msg.textContent = '';
      if (!was && phone.open) try { onToggle?.(true); } catch {}
      else if (was && !phone.open) try { onToggle?.(false); } catch {} // بطارية ماتت والموبايل مفتوح: قفل مُبلَّغ للمضيف لا صامت
      render(true); }); // فتح من زر تطبيق يبلّغ المضيف زي زر الموبايل
    appBtns[app] = b; apps.appendChild(b);
  }

  const hero = doc.createElement('div'); hero.className = 'tp-hero'; hero.hidden = true; hero.setAttribute?.('aria-hidden','true'); // ترويسة دليفري بس، لا صورة تزحم كل تطبيق
  const view = doc.createElement('div'); view.className = 'tp-view';
  const msg = doc.createElement('div'); msg.className = 'tp-msg';
  msg.setAttribute?.('role', 'status');
  const action = doc.createElement('button');
  action.type = 'button'; action.className = 'tp-action';
  let destroyed = false, sending = false, hudPaused = false, hudStale = false, mountedCache = false, hornRelease = null, hornHeldCount = null, hornDocRelease = null, hornBlur302 = null, hornVis302 = null, hornGen148 = 0, /* lensFix148 جيل كلاكس: reset يلغي سلسلة إعادة المحاولة */ confirmSend = null; // {amount,at}: تأكيد مربوط بالمبلغ لا نافذة عمياء
  action.addEventListener('click', e => { if (e.isTrusted === false) return; /* r296 نقرة اصطناعية كانت تبعت فلوس البيت بلا إصبع */
    if (destroyed || sending) return; if (hudStale) { msg.textContent = 'تبويب قديم — حدّث الصفحة عشان تكمل من أحدث حفظ'; render(true); return; } if (hudPaused) { refusePaused131('action', phone.app === 'family' ? 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان تبعت طلبات البيت' : 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان تغيّر الصوت'); return; } // r77 stale: لا نجاح كاذب // pausedBtns131 بوز: لا إرسال/كتم ورا القائمة وبسبب مكتوب
    if (phone.app === 'family') {
      try { onBeforeSendFamily?.(); } catch {} // r68 مزامنة قبل قرار التأكيد: رفض مستحيل لا يُسلَّح
      const amount = Math.min(1e9, Math.max(1, Math.round(Number.isFinite(hnum(phone.familyNeed)) ? hnum(phone.familyNeed) : 1e9))); // r69 حاجة نصية لا مليار // r67 تأكيد لا يعرض Infinity
      if (phone.wallet < amount) { confirmSend = null; msg.textContent = `المحفظة ${formatMoney(phone.wallet)} وطلبات البيت ${amount}ج — اشتري جزء من المحلات بيتحسب من الطلبات، أو اشتغل وردية كمان 🏠`; render(true); return; }
      if (confirmSend && confirmSend.amount === amount && Date.now() - confirmSend.at < 350) return; /* r224 إمساك Enter بتكرار تلقائي كان يسلّح ويؤكد بدوسة واحدة */
      if (!confirmSend || confirmSend.amount !== amount || Date.now() - confirmSend.at > 4000) { confirmSend = { amount, at: Date.now() }; msg.textContent = `متأكد؟ دوس تاني عشان تبعت ${amount} جنيه طلبات البيت 🏠`; render(true); return; } // لمسة غلط لا تفضي المحفظة، ومبلغ اتغير يحتاج تأكيد جديد
      confirmSend = null;
      sending = true;
      try {
        try { onBeforeSendFamily?.(); } catch {} if (batteryDead(phone)) { msg.textContent='الموبايل فصل شحن 🔋'; render(true); return; } // لا إرسال فلوس من موبايل ميت
        const nowAmount = Math.min(1e9, Math.max(1, Math.round(Number.isFinite(hnum(phone.familyNeed)) ? hnum(phone.familyNeed) : 1e9))); // r69 حاجة نصية لا مليار // حاجة 0.4 لا حلقة تأكيد أبدية
        if (nowAmount !== amount) { confirmSend = { amount: nowAmount, at: Date.now() }; msg.textContent = `الحاجة اتغيرت: متأكد؟ دوس تاني عشان تبعت ${nowAmount} جنيه طلبات البيت 🏠`; render(true); return; } // resync غيّر المبلغ بعد التأكيد: لا خصم غير المؤكَّد
        const r = sendFamilyNeeds(phone);
        msg.textContent = r.ok ? 'طلبات البيت اتبعتت 🏠 البيت بيدعيلك' : (r.message ?? 'مش مكفي دلوقتي');
        try { onSendFamily?.(r); } catch {} // اللعبة أولًا: صوت يرمي لا يمنع انعكاس الخصم
        try { if (r.ok) audio?.cash?.(); else audio?.notify?.(); } catch {}
      } finally { sending = false; }
    } else if (phone.app === 'settings' && audio) { disarmConfirms134(); /* دوسة الكتم فعل وسيط زي حجم الصوت: تسليح إلغاء لا يعيش وراها */
      try { audio.setMuted(!audio.muted); } catch {}
      msg.textContent = audio.muted ? 'الصوت اتكتم 🔇' : 'الصوت اشتغل 🔊';
      try { onMuted?.(audio.muted); } catch {}
    }
    render(true); // رسالة النجاح/الكتم لا تتمسح برندر الحالة اللي غيّرها الفعل نفسه
  });

  let lastOfferResolveAt = -1e9, guardedOfferKey = null, lastResolvedKey = null; // الحارس لأي عرض جديد بعد حسم: مترقّي أو مضيف عرضه في callback الرفض
  let offerRefusalAt124 = 0, offerRefusalKey124 = ''; // offerRefusal124 رد العرض كان صامتًا في stale/بوز/حارس351 وبطارية ميتة من الكيبورد، والبانر مكتوب عليه Y/N فاللاعب يحسب المفتاح بايظ (بند طلب بلا Y/N المفتوح)
  const refuseOffer124 = (key, text) => { msg.textContent = text; const now124 = Date.now(); if (key !== offerRefusalKey124 || now124 - offerRefusalAt124 >= 2000) { offerRefusalKey124 = key; offerRefusalAt124 = now124; try { onToast?.(text); } catch {} } render(true); }; // offerRefusal124 سبب الرفض بتوست مرئي بلا إيموجي جديد (توفو عربي مفتوح)، وخنق ثانيتين لنفس السبب فدوس Y المتكرر لا يعيد إعلان aria-live
  let staleBtnAt129 = 0, staleBtnKey129 = ''; // staleBtns129 أزرار الموبايل في تبويب قديم كانت آخر صمت/نجاح كاذب: شحن صامت، وإعدادات/حجم صوت يطبقان محليًا ويقولان «اتظبط» ثم wire يرفض، وإلغاء طلب بعد دوستين يختفي بلا سبب (فتح الموبايل r122 ورد العرض r124 وإرسال البيت r77 بيتكلموا أصلًا)
  const refuseStale129 = (key, text) => { msg.textContent = text; const now129 = Date.now(); if (key !== staleBtnKey129 || now129 - staleBtnAt129 >= 2000) { staleBtnKey129 = key; staleBtnAt129 = now129; try { onToast?.(text); } catch {} } render(true); }; // staleBtns129 سبب الرفض بتوست مرئي وخنق ثانيتين لنفس الزر فالدوس المتكرر لا يعيد إعلان aria-live، وبلا إيموجي جديد (توفو عربي مفتوح)
  let pausedBtnAt131 = 0, pausedBtnKey131 = ''; // pausedBtns131 أزرار لوحة الموبايل في البوز كانت آخر صمت (فتح P r122 ورد Y/N r124 وstale r129 بيتكلموا): تبديل تطبيق/إرسال بيت/كتم/شحن/حجم/إعدادات/إلغاء return صامت، وتبديل تطبيق في تبويب قديم بلا حارس stale أصلًا فكان يمسح شارة unread محليًا كأنها اتقرت والحي لسه ما قراهاش
  const refusePaused131 = (key, text) => { msg.textContent = text; const now131 = Date.now(); if (key !== pausedBtnKey131 || now131 - pausedBtnAt131 >= 2000) { pausedBtnKey131 = key; pausedBtnAt131 = now131; try { onToast?.(text); } catch {} } render(true); }; // pausedBtns131 سبب بتوست وخنق ثانيتين لنفس الزر، بلا إيموجي جديد (توفو عربي مفتوح)
  const respondUi = (accept, viaKeyboard = false, viaBanner = false) => { // r67 حارس 350ms يسري على الكيبورد أيضًا: N مزدوجة كانت ترفض عرضًا مترقّيًا لم يُقرأ
    if (destroyed) return; disarmConfirms134(); /* confirmIntervening140 رد العرض فعل وسيط حاسم كان يسيب تأكيد إلغاء/إرسال مسلّحًا: تسليح إلغاء على الشريط ورفض عرض من البانر أو Y/N ودوسة واحدة على الشريط تلغي الطلب بلا تأكيد جديد، ورفض الرد نفسه (بوز/stale/حارس) لا يسيب تسليحًا حيًا ورا سببه */
    if (hudStale) { refuseOffer124('stale', 'تبويب قديم — حدّث الصفحة عشان ترد على العرض'); return; } // offerRefusal124 بانر stale ظاهر ومكتوب عليه Y/N وكان الرد صامتًا
    if (hudPaused) { refuseOffer124('paused', 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان ترد على العرض'); return; } // offerRefusal124 بوز لا يبتلع الرد بصمت
    if (Date.now() - lastOfferResolveAt < 351 && phone.offer && (guardedOfferKey === phone.offer.kind + ':' + phone.offer.id || guardedOfferKey === '__new__')) { refuseOffer124('guard', 'عرض جديد لسه واصل — اقراه الأول وبعدين رد عليه'); return; }
    if (accept && phone.offer && phone.activeJob) { refuseOffer124('busy149', 'عندك طلب شغال — خلّصه الأول أو ارفض العرض الجديد'); return; } // r149 Y لا تتجاوز زر قبول معطّل
    if (accept && phone.offer && !(Number.isFinite(hnum(phone.offer.fare)) && hnum(phone.offer.fare) >= 0 && hnum(phone.offer.fare) <= 1e6 && !(hnum(phone.offer.fare) > 0 && Math.round(hnum(phone.offer.fare)) === 0))) { refuseOffer124('bad149', 'العرض ده تالف — ارفضه بـN'); return; }
    if (!viaBanner && phone.offer && phone.open /* lensFix151 رفض أعمى من تطبيق تاني كان يضيّع شغلانة ما اتقرتش: الرفض يفتح تطبيق العرض الأول زي القبول وN */ && !((phone.offer.kind === 'delivery' && phone.app === 'delivery') || (phone.offer.kind !== 'delivery' && phone.app === 'job'))) { phone.app = phone.offer.kind === 'delivery' ? 'delivery' : 'job'; refuseOffer124('read149', 'اقرا العرض الأول وبعدين رد عليه'); return; } // r149 لا قبول أعمى من تطبيق تاني // offerRefusal124 حارس351 كان صامتًا فيُحسب Y/N بايظًا
    const seenKey = phone.offer ? phone.offer.kind + ':' + phone.offer.id : null; // هوية العرض اللي اللاعب شافه وداس عليه
    const seenTerms = phone.offer ? [phone.offer.fare, phone.offer.text, phone.offer.dest, phone.offer.pickupM, phone.offer.tripM, phone.offer.etaMin].join('|') : null; // r69 شروط مقروءة
    try { onBeforeRespond?.(); } catch {} // موت بطارية من المضيف قبل sync: لا قبول على موبايل ميت
    const nowKey = phone.offer ? phone.offer.kind + ':' + phone.offer.id : null;
    const nowTerms = phone.offer ? [phone.offer.fare, phone.offer.text, phone.offer.dest, phone.offer.pickupM, phone.offer.tripM, phone.offer.etaMin].join('|') : null;
    if ((!seenKey && nowKey) || (seenKey && nowKey === seenKey && nowTerms !== seenTerms)) { lastOfferResolveAt = Date.now(); guardedOfferKey = nowKey; msg.textContent = 'العرض اتغير — اقراه الأول 👀'; try { onToast?.(msg.textContent); } catch {} try { audio?.notify?.('offer'); } catch {} render(true); return; } // r69 عرض ظهر/اتغيرت شروطه داخل المزامنة: نفس الضغطة لا تقبله أعمى
    if (seenKey && nowKey !== seenKey) { lastOfferResolveAt = Date.now(); guardedOfferKey = nowKey; msg.textContent = 'العرض خلص خلاص ⏰'; try { onToast?.(msg.textContent); } catch {} try { if (nowKey) audio?.notify?.('offer'); } catch {} render(true); return; } // tick قبل القبول رقّى عرضًا ما اتقراش: نفس الضغطة لا تحسمه
    if (batteryDead(phone)) { msg.textContent = 'الموبايل فصل شحن 🔋'; try { onToast?.(msg.textContent); } catch {} render(true); return; } // فشل مرئي ولو اللوحة مقفولة
    const r = respondOffer(phone, accept, seenKey ? seenKey.split(':').slice(1).join(':') : null, seenKey ? seenKey.split(':')[0] : null); // نوع+id: ضغطة متأخرة لا تقبل عرض نظام تاني
    if (r.ok || r.expired || r.promoted || r.reason === 'bad_offer') { lastOfferResolveAt = Date.now(); /* lensFix151 bad_offer بلا ترقية: دوسة مزدوجة لا تحسم عرضًا زرعه المضيف في callback */ lastResolvedKey = seenKey; guardedOfferKey = r.promoted ? r.promoted.kind + ':' + r.promoted.id : '__new__'; /* قبول يولّد عرضًا في callback: دوسة تانية لا تقبله بلا قراءة */ } // bad_offer يرقّي أيضًا: بلا حارس الدوسة التانية تقبل عرض ما اتقراش // بعد قبول لا حارس: قبول تالٍ مقصود؛ بعد رفض/انتهاء دوسة مزدوجة لا تقبل الجديد // دوسة تانية سريعة لا تحسم عرضًا ظهر بعد الحسم
    if (r.expiredQueued) { try { onOffer?.({ ok:true, expired:true, accepted:false, queued:true, offer:r.expiredQueued }); } catch {} }
    if (!r.ok) { if (r.expired || r.reason === 'bad_offer') { try { onOffer?.({ ok:true, expired:true, accepted:false, offer:r.expired ?? { id: seenKey ? seenKey.split(':').slice(1).join(':') : null, kind: seenKey ? seenKey.split(':')[0] : 'job' } }); } catch {} } // r85 انتهاء عند الضغطة قبل tick: المضيف لازم يعرف وإلا مرشحه عالق والعروض مقفولة لباقي الجلسة
      msg.textContent = r.message ?? 'العرض خلص خلاص'; try { onToast?.(msg.textContent); } catch {} try { if (r.promoted) audio?.notify?.('offer'); } catch {} render(true); return; } // job_active/انتهاء لا يعدي صامت والبانر بره اللوحة
    msg.textContent = r.accepted ? 'قبلت الشغلانة ✅ يلا بينا' : 'رفضت العرض ❌'; try { onToast?.(msg.textContent); } catch {} // تأكيد مرئي ولو اللوحة مقفولة والبانر اختفى
    try { onOffer?.(r); } catch {}
    try { if (r.promoted) audio?.notify?.('offer'); else if (r.accepted) audio?.notify?.('message'); else audio?.sfx?.('reject'); } catch {} // رفض له طقّة، وقبول/ترقية نغمتان مختلفتان
    render(true);
  };
  const acceptBtns = []; let lastBusy = null;
  const offerRow = doc.createElement('div'); offerRow.className = 'tp-offer tp-sticky'; offerRow.hidden = true;
  for (const [accept, label, cls] of [[true, '✅ اقبل', 'tp-accept'], [false, '❌ ارفض', 'tp-decline']]) {
    const b = doc.createElement('button');
    b.type = 'button'; b.textContent = label; b.className = cls; b.dataset.offer = accept ? 'accept' : 'decline';
    b.addEventListener('click', e => { if (e.isTrusted === false) return; respondUi(accept); }); if (accept) acceptBtns.push(b); /* r291 نقرة اصطناعية كانت تقبل عرضًا */
    offerRow.appendChild(b);
  }
  const jobRow = doc.createElement('div'); jobRow.className = 'tp-offer'; jobRow.hidden = true;
  const jobCancel = doc.createElement('button'); jobCancel.type = 'button'; jobCancel.textContent = 'إلغاء الطلب الشغال'; jobCancel.className = 'tp-decline'; jobCancel.dataset.cancelJob = '1'; jobRow.appendChild(jobCancel);
  const chargeRow = doc.createElement('div'); chargeRow.className = 'tp-offer'; chargeRow.hidden = true;
  const chargeBtn = doc.createElement('button'); chargeBtn.type = 'button'; chargeBtn.textContent = '🔌 اشحن الموبايل في العربية'; chargeBtn.dataset.charge = '1';
  chargeBtn.addEventListener('click', e => { if (e.isTrusted === false) return; /* r296 نقرة اصطناعية كانت تشحن الموبايل */ if (destroyed) return; disarmConfirms134(); /* دوسة الشحن فعل وسيط: تسليح إرسال البيت أو إلغاء الطلب لا يعيش وراها فدوسة واحدة بعدها تنفذ بلا تأكيد جديد */ if (hudStale) { refuseStale129('charge', 'تبويب قديم — حدّث الصفحة عشان تشحن الموبايل'); return; } if (hudPaused) { refusePaused131('charge', 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان تشحن الموبايل'); return; } /* r85 تبويب قديم لا يشحن فوق الحي، وstaleBtns129 يقول ليه بدل زر ميت صامت */ try { onAction?.('charge'); } catch {} render(true); }); // شحن استباقي قبل الموت، لا انتظار فقد العرض
  chargeRow.appendChild(chargeBtn);
  const volRow = doc.createElement('div'); volRow.className = 'tp-offer'; volRow.hidden = true; volRow.setAttribute?.('role', 'group'); volRow.setAttribute?.('aria-label', 'مستوى الصوت'); { const vt351 = doc.createElement('div'); vt351.className = 'tp-set-title'; vt351.textContent = 'مستوى الصوت'; volRow.appendChild(vt351); } /* r352 صف صوت بلا مجموعة ولا عنوان */
  for (const [v, label] of [[0.35, '🔉 واطي'], [0.8, '🔊 وسط'], [1, '📢 عالي']]) { // الافتراضي 0.8 يظهر مضغوطًا أول فتح
    const b = doc.createElement('button');
    b.type = 'button'; b.textContent = label; b.dataset.volume = String(v);
    b.addEventListener('click', e => { if (e.isTrusted === false) return; /* r296 نقرة اصطناعية كانت تغيّر حجم الصوت */ if (destroyed) return; disarmConfirms134(); /* confirmSettingsTouch141 حجم الصوت/الإعدادات/الكتم والكلاكس/التفاعل آخر أفعال وسيطة كانت تسيب تأكيد إلغاء/إرسال مسلّحًا: تسليح على الشريط وفتح موبايل على الإعدادات (الفتح يسيب التسليح r135) ودوسة حجم أو إعداد أو كتم ودوسة واحدة على الشريط تلغي بلا تأكيد جديد، وتسليح إرسال البيت وكلاكس أو تفاعل ودوسة إرسال تخصم */ if (hudStale) { refuseStale129('volume', 'تبويب قديم — حدّث الصفحة عشان تغيّر مستوى الصوت'); return; } if (hudPaused) { refusePaused131('volume', 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان تغيّر مستوى الصوت'); return; } if (!audio) return; // staleBtns129 حجم صوت تبويب قديم كان يطبق محليًا ويقول نجاح وwire يرفض الحفظ // بوز: لا تغيير حجم ورا القائمة
      try { audio.setVolume?.(v); audio.unlock?.(); audio.notify?.(); } catch {}
      msg.textContent = `مستوى الصوت: ${label}`; try { onVolume?.(audio.volume ?? v); } catch {} render(true); });
    volRow.appendChild(b);
  }
  // إعدادات لاعب في الموبايل: حجم أزرار/اهتزاز/حساسية نظر وجودة (الجودة قرار مضيف عبر onSettings)
  const playerSettings = { buttonScale: 1, textScale: 1, vibration: true, lookSensitivity: 1, steerSensitivity: 1, quality: 'medium', gearbox: 'auto', radio: 'off',
    ...(settings && typeof settings === 'object' ? settings : {}) };
  const setRows = [];
  const applyTextScale = () => { const v = Number.isFinite(hnum(playerSettings.textScale)) ? Math.min(1.3, Math.max(1, hnum(playerSettings.textScale))) : 1; playerSettings.textScale = v;
    try { doc.documentElement?.style?.setProperty?.('--tp-text', String(v)); } catch {} return v; }; // على الجذر: بانر/شريط/ملاحة بره اللوحة يكبروا معها
  const mkSetRow = (key, options, title = '') => { const row = doc.createElement('div'); row.className = 'tp-offer'; row.hidden = true; if (title) { row.setAttribute?.('role', 'group'); row.setAttribute?.('aria-label', title); } /* r242 عناوين صفوف إعدادات كانت غير مرتبطة بأزرارها */
    if (title) { const t = doc.createElement('div'); t.className = 'tp-set-title'; t.textContent = title; row.appendChild(t); } // عنوان صف: اللاعب يعرف ده بتاع إيه بلا قراءة كل زر
    for (const [v, label] of options) { const b = doc.createElement('button'); b.type = 'button'; b.textContent = label;
      b.dataset.setting = key; b.dataset.value = String(v);
      b.addEventListener('click', e => { if (e.isTrusted === false) return; /* r296 نقرة اصطناعية كانت تغيّر الإعدادات */ if (destroyed) return; disarmConfirms134(); if (hudStale) { refuseStale129('settings', 'تبويب قديم — حدّث الصفحة عشان تغيّر الإعدادات'); return; } if (hudPaused) { refusePaused131('settings', 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان تغيّر الإعدادات'); return; } playerSettings[key] = v; /* commentSwallow142 staleBtns129 إعداد تبويب قديم كان يطبق محليًا و«الإعداد اتظبط» ثم wire يرجّعه بتوست متناقض، والتعليق السطري كان يبلع تطبيق خط الوصول فدوسة «خط كبير» تحفظ وتقول اتظبط والخط ما يكبرش إلا بعد إعادة تحميل */ if (key === 'textScale') applyTextScale(); // بوز: لا تغيير إعدادات/جودة ورا القائمة
        msg.textContent = `الإعداد اتظبط: ${label}`; try { onSettings?.({ [key]: v }, { ...playerSettings }); } catch {} render(true); });
      row.appendChild(b); }
    setRows.push(row); return row; };
  const sizeRow = mkSetRow('buttonScale', [[1, '🔘 أزرار عادية'], [1.15, '🔘 أكبر'], [1.3, '🔘 أكبر قوي']], 'حجم الأزرار');
  const textRow = mkSetRow('textScale', [[1, '🔤 خط عادي'], [1.15, '🔤 خط كبير'], [1.3, '🔤 خط كبير قوي']], 'حجم الخط (موبايل وعروض وملاحة)'); // r74 وصول: نظر ضعيف/شمس على الشاشة
  const vibRow = mkSetRow('vibration', [[true, '📳 اهتزاز شغال'], [false, '📴 اهتزاز مقفول']], 'الاهتزاز');
  const lookRow = mkSetRow('lookSensitivity', [[0.6, '👀 نظر هادي'], [1, '👀 نظر عادي'], [1.6, '👀 نظر سريع']], 'حساسية النظر');
  const steerRow = mkSetRow('steerSensitivity', [[0.6, '🎯 توجيه هادي'], [1, '🎯 توجيه عادي'], [1.6, '🎯 توجيه سريع']], 'حساسية التوجيه');
  const qualRow = mkSetRow('quality', [['low', '🎨 جودة خفيفة'], ['medium', '🎨 جودة متوسطة'], ['high', '🎨 جودة عالية']], 'الجودة');
  const gearRow = mkSetRow('gearbox', [['auto', '⚙️ فتيس أوتوماتيك'], ['manual', '🕹️ فتيس مانويل + دبرياش']], 'الفتيس (مانويل: Q/E أو أزرار الغيار، والدبرياش زر الدبرياش في اللمس)');
  const radioRow = mkSetRow('radio', [['off', '📻 الراديو مقفول'], ['shaabi', '📻 شعبي'], ['tarab', '📻 طرب'], ['news', '📻 أخبار وطريق']], 'راديو العربية'); // r71 seq432
  const hostEl = doc.createElement('div'); hostEl.className='tp-host'; hostEl.hidden = !hostSlot;
  panel.append(status, head, apps, hero, view, action, msg, chargeRow, offerRow, jobRow, volRow, sizeRow, textRow, vibRow, lookRow, steerRow, qualRow, gearRow, radioRow, hostEl);
  // بانر عرض بره اللوحة: قبول/رفض وانت سايق من غير فتح الموبايل
  const banner = doc.createElement('div'); banner.id = 'touha-offer'; banner.hidden = true; // aria-live في render: إعلان مرة عند وصول العرض، لا العدّاد كل ثانية
  const bannerCount = doc.createElement('div'); bannerCount.className = 'to-count'; bannerCount.setAttribute?.('aria-hidden','true'); // r181 العدّاد مرئي كبير، وقارئ الشاشة يسمع الوصول مرة لا كل ثانية
  const bannerCountSr = doc.createElement('div'); bannerCountSr.className = 'to-sr';
  const bannerBar = doc.createElement('div'); bannerBar.className = 'to-bar'; bannerBar.setAttribute?.('aria-hidden','true'); const bannerBarFill = doc.createElement('i'); bannerBar.appendChild(bannerBarFill); let bannerBarKey269 = null, bannerBarTotal269 = 0; // r269 نسبة المهلة من أول ظهور العرض
  const bannerText = doc.createElement('div'); bannerText.className = 'to-text';
  const bannerRow = doc.createElement('div'); bannerRow.className = 'to-row';
  for (const [accept, label, cls] of [[true, '✅ اقبل', 'tp-accept'], [false, '❌ ارفض', 'tp-decline']]) {
    const b = doc.createElement('button');
    b.type = 'button'; b.textContent = label; b.className = cls; b.dataset.offer = accept ? 'accept' : 'decline';
    b.addEventListener('click', e => { if (e.isTrusted === false) return; respondUi(accept, false, true); }); /* r149 بانر فيه التفاصيل فقبوله مش أعمى */ if (accept) acceptBtns.push(b);
    bannerRow.appendChild(b);
  }
  banner.append(bannerCount, bannerCountSr, bannerBar, bannerText, bannerRow);
  // شريط طلب نشط بره الموبايل: هدف ومسافة ومرحلة وانت سايق، عينك على الطريق لا اللوحة
  const strip = doc.createElement('div'); strip.id = 'touha-jobstrip'; strip.hidden = true; // aria-live في render عند تغير المرحلة بس، لا المسافة كل تحديث
  const stripText = doc.createElement('div'); stripText.className = 'tj-text';
  const stripCancel = doc.createElement('button'); stripCancel.type = 'button'; stripCancel.textContent = 'إلغاء الطلب'; stripCancel.dataset.cancelJob = '1';
  let confirmCancel = null; // {key,at}: تأكيد مربوط بهوية الطلب زي تأكيد إرسال البيت بالمبلغ
  const cancelUi = btn => { if (destroyed) return; if (hudStale) { confirmCancel = null; refuseStale129('cancel', 'تبويب قديم — حدّث الصفحة عشان تلغي الطلب'); return; } if (hudPaused) { confirmCancel = null; refusePaused131('cancel', 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان تلغي الطلب'); return; } if (!phone.activeJob) return; // staleBtns129 إلغاء تبويب قديم بعد دوستي تأكيد كان يرجع stale من wire بصمت والشريط باقي فيُحسب الزر بايظًا
    const key = phone.activeJob.kind + ':' + phone.activeJob.id + ':' + (phone.activeJob.since ?? '') + ':' + (phone.activeJob.stage ?? '') /* تأكيد مسلّح قبل الاستلام لا يعيش لبعده: السياق اتغير والطلب بقى في ايدك */; // بصمة نسخة: طلب جديد بنفس id لا يرث تأكيد مسلّح
    if (confirmCancel && confirmCancel.key === key && Date.now() - confirmCancel.at < 350) return; /* r224 تكرار Enter لا يؤكد الإلغاء */
    if (!confirmCancel || confirmCancel.key !== key || Date.now() - confirmCancel.at > 12000) { confirmCancel = { key, at: Date.now() }; stripCancel.textContent = 'متأكد؟ دوس تاني للإلغاء'; try { onToast?.('دوس «متأكد؟» تاني عشان تلغي الطلب — بلا خصم'); } catch {} jobCancel.textContent = 'متأكد؟ دوس تاني للإلغاء'; return; } // زرا الإلغاء متزامنان: تسليح واحد لا يلغي بضغطة على زر يبدو عاديًا
    confirmCancel = null; stripCancel.textContent = 'إلغاء الطلب'; jobCancel.textContent = 'إلغاء الطلب الشغال'; try { onCancelJob?.(); } catch {} render(true); };
  stripCancel.addEventListener('click', e => { if (e.isTrusted === false) return; cancelUi(stripCancel); }); jobCancel.addEventListener('click', e => { if (e.isTrusted === false) return; cancelUi(jobCancel); }); /* r291 نقرة اصطناعية كانت تلغي طلبًا */
  strip.append(stripText, stripCancel);
  // حبة هدف دائمة بره الموبايل: نفس setNav اللي المضيف بيبعته أصلًا، بلا توصيل جديد.
  // تختفي مع لوحة/بانر عرض/شريط طلب (منع ازدواج) وبلا nav تفضل مخفية فلا كسر للنسخة.
  const navPill = doc.createElement('div'); navPill.id = 'touha-nav'; navPill.hidden = true;
  navPill.setAttribute?.('aria-atomic', 'true'); // navLive109 إعلان الوجهة يقرأ الحبة كلها لا الجزء المتغير بس
  // أزرار لمس كلاكس/تفاعل ≥64px: المضيف يستقبل onAction('horn'|'interact')، والكلاكس يصوّت هنا
  const touch = doc.createElement('div'); touch.id = 'touha-touch'; if (!touchButtons) touch.hidden = true;
  for (const [kind, label, aria] of [['horn', '📯', 'كلاكس'], ['interact', '✋', 'تفاعل']]) {
    const b = doc.createElement('button');
    b.type = 'button'; b.textContent = label; b.dataset.action = kind;
    b.setAttribute?.('aria-label', aria);
    const hornPointers = new Set(); let suppressClickUntil = 0; // صباعين: رفع واحد لا يسكّت التاني
    if (kind === 'horn') { // كلاكس مستمر طول الضغط، لا نفخة click واحدة
      b.addEventListener('pointerdown', e => { if (e.isTrusted === false) return; /* r302 كلاكس HUD الاحتياطي كان المسار الوحيد بلا حارس اصطناعي: pointerdown مصنّع يرن بلا إصبع */ if (destroyed || (e.button ?? 0) !== 0) return; disarmConfirms134(); /* ضغطة كلاكس فعل وسيط وانت سايق: تسليح إلغاء/إرسال لا يعيش وراها فدوسة واحدة بعدها تنفذ بلا تأكيد جديد */ if (hudStale) { refuseStale129('horn', 'تبويب قديم — حدّث الصفحة عشان تكلّكس'); return; } const first = hornPointers.size === 0; hornPointers.add(e.pointerId ?? 0); if (hudPaused) { refusePaused131('horn', 'اللعبة واقفة مؤقتًا — الكلاكس هيرن لما تكمّل الوردية لو فضلت دايس'); return; } // touchBtns132 كلاكس/تفاعل بره اللوحة كانا آخر ثغرة: في تبويب قديم بيشتغلوا فعلًا (تفاعل يشتري/يفوّل/يصلّح ويقول نجاح والحفظ مرفوض فوق الحي) وفي البوز صامتين؛ stale لا يسجل صباعًا فلا يرن عند فك البوز، وبوز يفسّر ويفضل ممسوكًا يرن عند الفك زي ما كان
        try { b.setPointerCapture?.(e.pointerId); } catch {}
        let hornOk = false; try { audio?.unlock?.(); hornOk = !!audio?.setHorn?.(true); } catch {}
        if (!hornOk) { let tries = 0; const gen148 = hornGen148;
          const retry = () => { if (gen148 !== hornGen148 || !hornPointers.size || destroyed || hudPaused || hudStale || ++tries > 20) return; /* r326 إعادة محاولة كلاكس كانت ترن في تبويب stale */ /* lensFix148 */ // لا كلاكس يصحى ورا قائمة الإيقاف عند رجوع السياق
            let ok=false; try { ok = !!audio?.setHorn?.(true); } catch {} if (!ok) setTimeout(retry, 150); }; // رمي مرة لا يصمّت الكلاكس طول الضغط
          setTimeout(retry, 150); } // استئناف بطيء: محاولة دورية طول الضغط، أول ضغطة لا تضيع
        try { if (first) onAction?.(kind); } catch {} }); // أكشن مرة واحدة عند أول صباع
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
        b.addEventListener(t, e => { if (e.isTrusted === false) return; /* r302 رفع اصطناعي بنفس pid كان يقتل إصبعًا حقيقيًا نازلًا */ if (!hornPointers.delete(e.pointerId ?? 0)) return; suppressClickUntil = Date.now() + 700; // رفع غريب لا يكتم نقر الكيبورد
          if (hornPointers.size === 0) try { audio?.setHorn?.(false); } catch {} }); // سكوت لما آخر صباع يترفع بس
      // شبكة أمان: رفع الصباع بره الزر وفشل الالتقاط لا يعلّق الكلاكس لحد السقف
      const releaseAll = () => { if (hornPointers.size) { hornPointers.clear(); suppressClickUntil = Date.now() + 700; try { audio?.setHorn?.(false); } catch {} } };
      const docRelease = e => { if (e?.isTrusted === false) return; if (!hornPointers.delete(e?.pointerId ?? 0)) return; suppressClickUntil = Date.now() + 700; if (hornPointers.size === 0) try { audio?.setHorn?.(false); } catch {} }; if (touchButtons) { doc.addEventListener?.('pointerup', docRelease); doc.addEventListener?.('pointercancel', docRelease); hornDocRelease = docRelease; } // بلا أزرار لمس: لا مستمعين على doc أصلًا
      hornRelease = releaseAll; hornHeldCount = () => hornPointers.size; hornBlur302 = releaseAll; hornVis302 = () => { if (doc.hidden) releaseAll(); }; try { globalThis.addEventListener?.('blur', hornBlur302); doc.addEventListener?.('visibilitychange', hornVis302); globalThis.addEventListener?.('pagehide', hornBlur302); doc.addEventListener?.('freeze', hornBlur302); } catch {} /* r326 كلاكس HUD بلا pagehide/freeze كان يرن بعد رجوع bfcache بلا إصبع */ /* r302 مستمعا blur/visibility كانا مجهولين يتسربان مع كل تركيب/تدمير */ /* r252 كلاكس HUD احتياطي كان يرن بلا إصبع بعد Alt+Tab */
    }
    b.addEventListener('click', e => { if (e.isTrusted === false) return; /* r296 نقرة اصطناعية كانت تكلّكس/تتفاعل وتصرف */
      if (destroyed || hornPointers.size || Date.now() < suppressClickUntil) return; disarmConfirms134(); /* نقر كلاكس/تفاعل بالكيبورد أو اللمس فعل وسيط زي ضغطة الكلاكس */ // touchBtns132 مسار pointer اتعالج في pointerdown فلا توست مزدوج
      if (hudStale) { refuseStale129(kind, kind === 'horn' ? 'تبويب قديم — حدّث الصفحة عشان تكلّكس' : 'تبويب قديم — حدّث الصفحة عشان تتفاعل'); return; } // touchBtns132 تفاعل تبويب قديم كان يوصل interact() في المضيف ويصرف فلوس بنجاح كاذب
      if (hudPaused) { refusePaused131(kind, kind === 'horn' ? 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان تكلّكس' : 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان تتفاعل'); return; } // touchBtns132 نقر كيبورد/لمس في البوز كان صامتًا فيُحسب الزر بايظًا
      try { audio?.unlock?.(); if (kind === 'horn') audio?.horn?.(); } catch {}
      try { onAction?.(kind); } catch {}
    });
    touch.appendChild(b);
  }
  const stam = doc.createElement('div'); stam.id='touha-stamina'; stam.hidden=true; const stamBar=doc.createElement('i'); stam.appendChild(stamBar); stam.setAttribute?.('role','progressbar'); stam.setAttribute?.('aria-label','طاقة الجري'); stam.setAttribute?.('aria-valuemin','0'); stam.setAttribute?.('aria-valuemax','100');
  if (touchButtons) doc.body.append(btn, panel, touch, banner, strip, navPill, stam); else doc.body.append(btn, panel, banner, strip, navPill, stam);

  const offerDetails = o => { if (!o) return ''; const parts = [];
    const pm = hnum(o.pickupM), tm = hnum(o.tripM), eta = hnum(o.etaMin), fare = hnum(o.fare);
    if (Number.isFinite(pm) && pm >= 0) parts.push(`استلام على بعد \u2066${pm >= 999.5 ? (pm/1000).toFixed(1)+' كم' : Math.round(pm)+' م'}\u2069`); /* r356 لعب حي: أرقام ووحدات كانت تختلط الاتجاهات في نص العرض */
    if (Number.isFinite(tm) && tm >= 0) parts.push(`مشوار \u2066${tm >= 999.5 ? (tm/1000).toFixed(1)+' كم' : Math.round(tm)+' م'}\u2069`);
    // r66 لا ج/كم: فتحة العداد تضخم المشوار القصير وتضلل المقارنة
    if (typeof o.dirArrow === 'string' && o.dirArrow) parts.push(`اتجاهه ${o.dirArrow}`); if (o.dest) parts.push(`لـ${o.dest}`);
    if (Number.isFinite(eta) && eta > 0) parts.push(eta < 0.75 ? `استلام حوالي ${Math.max(5, Math.round(eta * 60 / 5) * 5)} ثانية` : `استلام حوالي ${Math.round(eta)} دقيقة`) /* r214 كل استلام كان «أقل من دقيقة» بلا قيمة قرار: ثوانٍ حقيقية تحت الدقيقة */; // r66 مرجع ETA صريح // جولة 60: استلام 115م كان يتعرض «دقيقة» وهو ربعها
    return parts.length ? ' — ' + parts.join(' • ') : ''; }; // بيانات قرار قبل القبول وانت سايق
  const NAV_ARROWS = ['⬆️','↗️','➡️','↘️','⬇️','↙️','⬅️','↖️']; const NAV_WORDS354 = ['قدامك','قدامك يمين','يمينك','وراك يمين','وراك','وراك شمال','شمالك','قدامك شمال']; /* r354 سهم إيموجي وحده لا يُنطق باتجاه واضح */
  let navLabelRaw = null, navLabelCapped = 'الهدف'; // قص التسمية بالحروف لا يتكرر لنفس النص كل رندر
  const navText = () => { const n = phone.nav; if (!n || typeof n !== 'object') return null;
    const bd = hnum(n.bearingDeg), dm = hnum(n.distM);
    const arrow = Number.isFinite(bd) ? NAV_ARROWS[Math.round(((bd % 360) + 360) % 360 / 45) % 8] : '📍';
    const dist = Number.isFinite(dm) && dm >= 0 ? (dm >= 999.5 ? (dm/1000).toFixed(1)+'كم' : Math.round(dm)+'م') : '';
    if (n.label !== navLabelRaw) { navLabelRaw = n.label;
      navLabelCapped = typeof n.label === 'string' && n.label.trim() ? [...n.label.trim()].slice(0, 40).join('') : 'الهدف'; }
    const label = navLabelCapped.replace(/\s*[—-]?\s*\d+(?:\.\d+)?\s*م\s*$/, ''); // r162 المسافة مرة واحدة في الحبة، لا في الاسم وجنبها
    const near = Number.isFinite(dm) && dm >= 0 ? (n.foot ? (dm <= 5.5 ? (/تاكسي|عربيتك/.test(label) ? ' — قرّب لباب السواق ودوس تفاعل ✋' : ' — دوس تفاعل ✋') : '') : (dm <= 5.5 ? ' — اقف خالص جنبه 🛑' : dm <= 7 ? ' — قرّب شوية واقف خالص 🛑' : dm <= 18 ? ' — هدّي… 🐢' : '')) : ''; const fare = !phone.activeJob && phone.job?.fare > 0 ? ` — العداد ${formatMoney(phone.job.fare)}` : ''; return `${arrow} ${Number.isFinite(bd) ? NAV_WORDS354[Math.round(((bd % 360) + 360) % 360 / 45) % 8] + ' ' : ''}${label}${dist ? ' — ' + dist : ''}${near}${fare}`; /* r354 كلمة اتجاه عربية جنب السهم */ }; // الشريط يعرض العداد مع الطلب النشط بلا ازدواج؛ قرب وعداد في الحبة: لا فتح موبايل وانت سايق للخريطة والشريط والحبة: لا اختلاف مسافة/اتجاه بينهم
  const activeText = navT => { const j = phone.activeJob; if (!j) return null;
    const meter = j.stage === 'dropoff' && phone.job?.fare > 0 ? phone.job.fare : j.fare;
    const liveDm = hnum(phone.nav?.distM);
    const navLbl = typeof phone.nav?.label === 'string' ? phone.nav.label : '';
    const pickupLive = j.stage !== 'dropoff' && Number.isFinite(liveDm) && liveDm >= 0 && !/بنزينة|محل|كشري|أكل|صيدلية|سوق/.test(navLbl)
      ? ` — ${/تاكسي|عربيتك/.test(navLbl) ? 'التاكسي على بعد' : 'استلام على بعد'} ${liveDm >= 999.5 ? (liveDm/1000).toFixed(1)+'كم' : Math.round(liveDm)+'م'}${j.dest ? ` — لـ${j.dest}` : ''}` : null; // r68 مسافة حية لا رقم لحظة القبول
    return `${j.kind === 'delivery' ? '🛵' : '🚖'} طلب شغال: ${j.text} — ${j.stage === 'dropoff' ? 'العداد ' : 'أجرة تقريبية ~'}${formatMoney(meter)} — ${j.stage === 'dropoff' ? 'في الطريق للتوصيل 📍' : 'روح استلم الأول 📍'}${j.stage === 'dropoff' ? (j.dest ? ` — لـ${j.dest}` : '') : (pickupLive ?? offerDetails(j))}`; }; // r66 لا تفاصيل استلام مجمدة والراكب راكب
  function viewText(navT) {
    switch (phone.app) {
      case 'job': return activeText(navT) ?? `🚖 ${phone.job?.text ?? 'مفيش شغلانة دلوقتي'}${phone.job?.fare ? ` — الأجرة ${formatMoney(phone.job.fare)}` : ' — العرض الجاي هيظهر في بانر فوق الشاشة، اقبله من هناك'}`; // جولة 60: فراغ بلا إرشاد كان حالة ميتة للاعب جديد
      case 'family': { const basket = (phone.familyNeed ?? 0) > 0
          ? `طلبات البيت: ${familyBasket(phone.familyNeed).map(x => `${x.name} ${formatMoney(x.amount)}`).join('، ')} — الإجمالي ${formatMoney(Math.max(1, Math.round(phone.familyNeed)))}`
          : 'طلبات البيت خلصانة النهاردة ✅'; // الرسالة لا تخفي السلة والإجمالي
        const h = Array.isArray(phone.history?.family) ? phone.history.family.filter(x => typeof x === 'string') : [];
        const said = h.length ? h.slice(-4).map(x => `💬 ${x}`).join('\n') /* r188 سجل بسطور */ // سجل بيت مخزّن يُعرض، لا يموت بعد إرسال الطلبات
          : (phone.inbox?.family ? `💬 ${phone.inbox.family}` : '');
        return `🏠 ${said ? `${said} — ` : ''}${basket} — المحفظة ${formatMoney(phone.wallet)}`; }
      case 'wallet': { const led = Array.isArray(phone.ledger) && phone.ledger.length ? ` — آخر حركات: ${phone.ledger.filter(x => x && typeof x.label === 'string' && Number.isFinite(hnum(x.delta)) /* r202 حركات محفظة بدلتا نصية كانت تختفي */).slice(-4).map(x => `${x.label} ${x.delta > 0 ? '+' : ''}${x.delta}ج${x.cash === false ? (x.delta > 0 ? ' (سداد غير نقدي)' : ' (غير مدفوع)') : ''} /* r314 سداد الدين من الأجرة كان يُسمى غير مدفوع عكس الحاصل */`) /* r149 دين لا يبان حركة محفظة */.join('، ')}` : ''; return `💰 المحفظة ${formatMoney(phone.wallet)} — اتبعت للبيت النهاردة ${formatMoney(phone.familySentToday)}${led}`; }
      case 'map': return navT ? `🗺️ ${navT}` : '🗺️ مفيش هدف محدد دلوقتي'; // setNav من المضيف يحوّلها لهدف ومسافة واتجاه
      case 'messages': { const h = Array.isArray(phone.history?.messages) ? phone.history.messages.filter(x => typeof x === 'string') : []; return h.length ? h.slice(-8).map(x => `💬 ${x}`).join('\n') /* r188 سجل بسطور */ : (phone.inbox?.messages ? `💬 ${phone.inbox.messages}` : '💬 مفيش رسائل جديدة'); }
      case 'delivery': { const h = Array.isArray(phone.history?.delivery) ? phone.history.delivery.filter(x => typeof x === 'string') : []; return (phone.activeJob?.kind === 'delivery' ? activeText(navT) : null) ?? (h.length ? h.slice(-8).map(x => `🛵 ${x}`).join('\n') /* r188 سجل بسطور */ : (phone.inbox?.delivery ? `🛵 ${phone.inbox.delivery}` : '🛵 لسه مفيش طلب دليفري — العروض بتتناوب راكب تاكسي وطلب دليفري على الموبايل')); } // r84 سجل دليفري ذيل 8 زي الرسائل، لا جدار نص كامل
      case 'settings': return audio ? `🔊 الصوت ${audio.muted ? 'مكتوم' : 'شغال'} — المستوى ${Math.round((Number.isFinite(hnum(audio.volume)) ? hnum(audio.volume) : 0.8) * 100)}%` : '⚙️ الإعدادات'; // NaN لا يتعرض حرفيًا
      default: return '';
    }
  }

  let lastKey = '', lastHostKey = null, hostGen = 0, driveEl = null, toastElCache = null, driveWhyElCache = null, objectiveElCache = null, coarseMql = null; try { coarseMql = globalThis.matchMedia?.('(pointer:coarse)') ?? null; } catch {} // كاش: لا MQL جديد كل رندر // hostSlot لا يُنادى 6/ثانية: إعادة بناء أزرار المضيف كل مزامنة تضيّع نقرات
  let lastBtnHtml = null, lastViewText = null, lastBannerText = null, lastStripText = null, lastNavText = null;
  let lastBannerOfferKey = null, lastStripBuiltKey = null; // نص مخفي يُبنى عند وصول عرض/طلب جديد، وعدّاده لا يُعاد بناؤه كل ثانية وهو مخفي
  let lastMeasureKey = null, announcedOfferKey = null, announcedStripKey = null, announcedNavKey109 = null, msgSeenText = '', msgSeenAt = 0;
  // كتابات DOM محروسة: قيمة زي ما هي لا تُكتب تاني (كان ~48 كتابة/رندر حتى لو اتغير متر واحد)
  const setHidden = (el, v) => { v = !!v; if (v && !el.hidden) { try { const ae = doc.activeElement; if (ae && ae !== doc.body && el.contains?.(ae)) (btn && !btn.hidden ? btn : doc.body)?.focus?.({ preventScroll: true }); } catch {} } if (el.hidden !== v) el.hidden = v; }; /* r250 إخفاء العنصر المركّز كان يرمي التركيز لـbody وTab يبدأ من أول الصفحة */
  const setText = (el, v) => { if (el.textContent !== v) el.textContent = v; };
  const setClass = (el, v) => { if (el.className !== v) el.className = v; };
  const setAttr = (el, k, v) => { const c = el._attrCache ?? (el._attrCache = {}); if (c[k] !== v) { c[k] = v; el.setAttribute?.(k, v); } };
  const setTop = (el, v) => { if (el.style.top !== v) el.style.top = v; };
  const encV = v => v === null || v === undefined ? '\x1f' // ترميز مفتاح رندر بلا JSON: نوع+طول يمنعان التصادم
    : typeof v === 'number' ? '#' + v + '\x1f'
    : typeof v === 'boolean' ? (v ? 'T\x1f' : 'F\x1f')
    : '$' + String(v).length + ':' + v + '\x1f';
  const encHistV = (h, tail = 8) => { if (!Array.isArray(h)) return '~\x1f'; // r84 مفتاح رندر من الذيل المعروض+الطول بس، لا تسلسل سجل كامل كل رندر
    const strs = h.filter(x => typeof x === 'string');
    let out = strs.length + '['; for (const x of strs.slice(-tail)) out += x.length + ':' + x + '\x1e';
    return out + ']\x1f'; };
  const distKey = d => !Number.isFinite(d) ? -1 : d >= 999.5 ? (d / 1000).toFixed(1) : Math.round(d); // بدقة العرض حرفيًا: 1م تحت كم، 0.1كم فوقها (حدود toFixed لا تقريب حسابي)
  const etaKey = v => Number.isFinite(v) && v > 0 ? (v < 0.75 ? Math.max(5, Math.round(v * 60 / 5) * 5) : 1000 + Math.round(v)) : -1; /* r324 مفتاح رندر كان يجمع كل ETA تحت 0.75 رغم عرض ثوانٍ مختلفة */ // حد «أقل من دقيقة» في المفتاح: 0.76→0.74 يعيد بناء النص
  const lastAppBadge = {}; // كاش DOM: تحديث مسافة لا يعيد بناء زر الموبايل وأزرار التطبيقات كل رندر
  let deadNotified=false, wasDead136=false; const reconcileDead = () => { const dead136 = batteryDead(phone); if (dead136 && !wasDead136) disarmConfirms134(); wasDead136 = dead136; /* confirmDead136 موت البطارية كان يقفل اللوحة ويسيب تأكيد إلغاء مسلّحًا ينتقل لشريط القيادة فدوسة واحدة وانت سايق تلغي الطلب، وتسليح الشريط نفسه يعيش عبر الموت؛ انتقال الموت يفك التأكيدين زي البوز/stale/القفل */ if (dead136 && phone.open) { closePhone(phone);
    if (!phone.open && !deadNotified) { deadNotified=true; try { onToggle?.(false); } catch {} } return true; } if (!batteryDead(phone)) deadNotified=false; return false; }; // مجمّدة مفتوحة وميتة: إبلاغ مرة لا 6/ث // موت أثناء الفتح: قفل وإبلاغ مرة واحدة، لا لوحة ترجع بعد الشحن لوحدها
  function render(force = false) {
    if (destroyed) return false;
    reconcileDead();
    // مفتاح بدقة النص المعروض فعلًا: مسافة 0.1م/اتجاه 1°/كسور فلوس كانت ترسم 6/ثانية بلا أي تغيير مرئي
    const nowMs = (confirmCancel || confirmSend || msg.textContent) ? Date.now() : 0; // r66 رسالة نجاح تنتهي بعد 4ث فعلًا // ساعة واحدة للرندر، وكسولة بلا تأكيد معلّق
    const dead = batteryDead(phone), pctRaw = batteryPercent(phone.battery), pct = dead ? Math.min(5, pctRaw) : Math.max(6, pctRaw); // r67 ٥٪ حية وميتة بصريًا: لاتش واعٍ في العرض
    // مفتاح سلسلة بترميز نوع/طول: JSON.stringify بمصفوفات وfilter/map كل رندر
    // كان ~250 حرفًا مبنيًا ليُقارن ويُرمى؛ نفس حقول التغيير حرفيًا بلا صناديق.
    let key = '';
    key += encV(mountedCache); key += encV(playerSettings.buttonScale); /* lensFix148 مثبت/حجم أزرار في مفتاح الرندر: توست وبانر يعاد تكديسهما */ key += encV(phone.open); key += encV(phone.app); key += encV(Math.floor(hnum(phone.wallet) || 0)); key += encV(hnum(phone.familyNeed));
    key += encV(Math.floor(hnum(phone.familySentToday) || 0)); key += encV(pct); key += encV(phone.open ? (doc.getElementById?.('clock')?.textContent || Math.floor(Date.now() / 60000)) : 0); /* r181 ساعة الوردية في مفتاح الرندر: دقيقة اللعبة 2.5ث حقيقية فلا تتجمد الساعة في شريط الحالة */
    for (const a of PHONE_APPS) key += encV(Math.min(99, unreadNum(phone.unread?.[a])));
    key += encV(phone.job?.text); key += encV(Math.floor(hnum(phone.job?.fare) || 0));
    key += encV(phone.inbox?.messages); key += encV(phone.inbox?.delivery); key += encV(phone.inbox?.family);
    if (phone.open) { key += encHistV(phone.history?.messages); key += encHistV(phone.history?.delivery); key += encHistV(phone.history?.family, 4); } // r69 سجل مقفول لا يُبنى نصه 6/ث
    key += encV(phone.nav?.label); key += encV(phone.nav?.destKey110); key += encV(!!phone.nav?.foot); /* commentSwallow142 navDest110 تغير المكان بنفس التسمية/المسافة يعيد الرسم فيُعلن، والتعليق السطري كان يبلع since فطلب جديد بنفس id يعدي بمفتاح قديم ولافتة تأكيد الإلغاء تفضل مسلّحة الشكل */ key += encV(phone.activeJob?.since); // r69 قلب foot/طلب جديد يعيد الرسم ويمسح تأكيد إلغاء قديم
    key += encV(phone.nav && distKey(hnum(phone.nav.distM)));
    key += encV(phone.nav && (hnum(phone.nav.distM) <= 7 ? 0 : hnum(phone.nav.distM) <= 18 ? 1 : 2));
    key += encV(confirmCancel && nowMs - confirmCancel.at <= 12000 /* r188 مهلة تأكيد الإلغاء 12ث لا 4: اللافتة كانت تفضل مسلحة بعد انتهائها فالدوسة لا تلغي */ ? confirmCancel.key : null);
    key += encV(confirmSend && nowMs - confirmSend.at <= 4000 ? confirmSend.amount : null);
    key += encV(phone.nav && (Number.isFinite(hnum(phone.nav.bearingDeg)) ? Math.round(((hnum(phone.nav.bearingDeg) % 360) + 360) % 360 / 45) % 8 : -1));
    if (phone.open && Array.isArray(phone.ledger)) { key += phone.ledger.length + '['; // r69 دفتر مقفول لا يُسلسل
      for (const x of phone.ledger.slice(-4)) { key += encV(x?.label ?? ''); key += encV(x?.delta ?? ''); key += encV(x?.cash === false ? 'nc' : ''); } key += ']\x1f'; } /* r149 علم غير النقدي في مفتاح الرندر */ // r84 ذيل الدفتر المعروض بس
    else key += '~\x1f';
    key += encV(audio?.muted); key += encV(audio && Math.round((audio.volume ?? 0.8) * 100));
    { let vi = -1; if (audio) { const av = audio.volume ?? -1;
        if (Math.abs(av - 0.35) < 0.01) vi = 0; else if (Math.abs(av - 0.8) < 0.01) vi = 1;
        else if (Math.abs(av - 1) < 0.01) vi = 2; } key += encV(audio && vi); } // حالة فاسدة مسترجعة لا ترمي في مفتاح الرسم
    key += encV(phone.offer?.id); key += encV(phone.offer?.text); key += encV(Math.floor(hnum(phone.offer?.fare) || 0));
    key += encV(phone.offer?.kind); key += encV(distKey(hnum(phone.offer?.pickupM))); key += encV(distKey(hnum(phone.offer?.tripM)));
    key += encV(phone.offer?.dest); key += encV(phone.offer?.dirArrow); key += encV(etaKey(hnum(phone.offer?.etaMin))); key += encV(etaKey(hnum(phone.activeJob?.etaMin)));
    key += encV(phone.activeJob?.kind); key += encV(phone.activeJob?.id); key += encV(phone.activeJob?.stage);
    key += encV(phone.activeJob?.text); key += encV(Math.floor(hnum(phone.activeJob?.fare) || 0));
    key += encV(phone.activeJob?.dest); key += encV(phone.job?.why); key += encV(Math.round(hnum(phone.job?.fareCap) || 0)); key += encV(Math.round(hnum(phone.job?.comfort) || 0)); key += encV(distKey(hnum(phone.activeJob?.tripM)));
    key += encV(distKey(hnum(phone.activeJob?.pickupM)));
    key += encV(hnum(phone.offer?.tripM) > 0 ? Math.round(hnum(phone.offer.fare)/(hnum(phone.offer.tripM)/1000)) : -1);
    key += encV(hnum(phone.activeJob?.tripM) > 0 ? Math.round(hnum(phone.activeJob.fare)/(hnum(phone.activeJob.tripM)/1000)) : -1);
    key += encV(phone.offer && Math.ceil(Math.min(120, Math.max(0, hnum(phone.offer.expiresIn) || 0))));
    key += encV(phone.nextOffer?.kind); key += encV(phone.nextOffer?.id); key += encV(hnum(phone.nextOffer?.fare)); key += encV(phone.nextOffer?.dest); /* r324 مفتاح رندر كان يرى المنتظر boolean بس فتغيّر نوعه/أجرته/وجهته لا يرسم */ key += encV(dead); if (toastElCache && toastElCache.isConnected === false) toastElCache = null; key += encV((toastElCache ??= doc.getElementById?.('toast'))?.textContent?.length ?? 0); if (driveWhyElCache && driveWhyElCache.isConnected === false) driveWhyElCache = null; key += encV((driveWhyElCache ??= doc.getElementById?.('driveWhy'))?.textContent?.length ?? 0); if (objectiveElCache && objectiveElCache.isConnected === false) objectiveElCache = null; key += encV((objectiveElCache ??= doc.getElementById?.('objective'))?.textContent?.length ?? 0); /* commentSwallow142 objStack120 تغيّر طول الهدف يعيد الرندر والقياس، وdriveWhyStack116 ظهور/تغير سبب الوقوف يعيد الرندر والقياس لا يعدي بمفتاح قديم، والتعليق السطري كان يبلع فحص عنصر القيادة كله فdriveEl يفضل null للأبد وكلاكس/تفاعل HUD ما يتخفيش لما تحكم القيادة يركب بعدنا (ازدواج كلاكس) */ if (driveEl && driveEl.isConnected === false) driveEl = null; key += encV(!!(driveEl ??= doc.getElementById?.('touha-drive'))); // عنصر قيادة اتشال: كلاكس HUD يرجع لا يموت للأبد // قيادة ركبت بعدنا تُخفي كلاكس HUD (مكاشة)
    if (msg.textContent !== msgSeenText) { msgSeenText = msg.textContent; msgSeenAt = nowMs; } // رسالة نجاح تعيش 4ث على الأقل
    if (!force && lastKey && msg.textContent && nowMs - msgSeenAt > 4000 && !(confirmSend && nowMs - confirmSend.at <= 4000)) { msg.textContent = ''; msgSeenText = ''; confirmSend = null; } // r67 انتهاء الرسالة قبل الخروج المبكر: كانت تعيش للأبد واللاعب واقف
    if (!force && key === lastKey) return false;
    lastKey = key;
    const unread = unreadTotal(phone);
    const btnHtml = `${dead ? '🔋 اشحن' : pct <= 20 ? `🔋 ${pct}%` /* r76 نص قصير: الزر الممتد كان يركب زر البوز ويحجب بدايته */ : '📱 موبايلي'}${unread ? `<span class="tp-badge">${Math.min(99, unread)}</span>` : ''}`; // رسالة النفاد على الزر الظاهر، لا جوه لوحة مقفولة
    if (btnHtml !== lastBtnHtml) { lastBtnHtml = btnHtml; btn.innerHTML = btnHtml; }
    setAttr(btn, 'aria-expanded', String(!!phone.open));
    setAttr(btn, 'aria-label', dead ? 'اشحن الموبايل، البطارية فصلت' : phone.open ? 'اقفل موبايل الأسطى' : `افتح موبايل الأسطى${unread ? `، ${Math.min(99, unread)} غير مقروء` : ''}${pct <= 20 ? `، البطارية ${pct}%` : ''}`); // قارئ شاشة لا يسمع «افتح» وزر بيقول اشحن، والشارة توصله
    setHidden(panel, !phone.open || dead); // لوحة على موبايل ميت لا تعرض محفظة
    setText(batt, `${pct <= 20 ? '🔋' : '🔋'} ${pct}%`);
    { const gc181 = (doc.getElementById?.('clock')?.textContent || '').match(/(\d{1,2}:\d{2})\s*$/)?.[1] || ''; const d177 = new Date(); setText(clockEl, gc181 ? gc181 : /* r187 ساعة موبايل البطل من الوردية: نص HUD «يوم 1 · 08:30» كان يفشل اختبار الوقت وحده فيعرض ساعة الجهاز */ `${String(d177.getHours()).padStart(2,'0')}:${String(d177.getMinutes()).padStart(2,'0')}`); cellFill.style.width = pct + '%'; setClass(cellEl, `tp-cell${pct <= 20 ? ' low' : ''}`); } // r181 ساعة موبايل البطل من ساعة الوردية في اللعبة (#clock) لا ساعة جهاز اللاعب، والجهاز بديل لو غابت
    setClass(batt, `tp-batt${pct <= 20 ? ' low' : ''}`);
    setAttr(batt, 'aria-label', `بطارية الموبايل ${pct}%${pct <= 20 ? '، قربت تخلص' : ''}`);
    for (const app of PHONE_APPS) {
      const badge = appBadge(phone, app);
      if (badge !== lastAppBadge[app]) { lastAppBadge[app] = badge;
        appBtns[app].innerHTML = `${APP_LABELS[app]}${badge ? `<span class="tp-badge">${badge}</span>` : ''}`; } // مسافة بتتحرك لا تعيد بناء 7 أزرار
      setAttr(appBtns[app], 'aria-pressed', String(phone.app === app)); setAttr(appBtns[app], 'aria-label', badge ? `${APP_LABELS[app]}، ${badge} غير مقروء` : APP_LABELS[app]); /* r234 شارة الرقم وحدها لا تقول لقارئ الشاشة إنها غير مقروء */
    }
    const offerHere = phone.offer && ((phone.offer.kind === 'delivery' && phone.app === 'delivery') || (phone.offer.kind !== 'delivery' && phone.app === 'job'));
    const navT = navText(); // مرة واحدة للرندر: خريطة/شريط/حبة بنفس النص
    if (phone.open) { // لوحة مقفولة: نص العرض/التطبيق لا يُبنى أصلًا ليُرمى
      const nextView = offerHere // العرض لا يحجب المحفظة/البيت قبل القرار؛ البانر بره اللوحة أصلًا
        ? `${phone.offer.kind === 'delivery' ? '🛵' : '🚖'} ${phone.offer.text} — أجرة تقريبية ~${formatMoney(phone.offer.fare)}${offerDetails(phone.offer)}${phone.activeJob /* r187 عدّاد مرئي واحد كبسولة البانر لا مكرر في اللوحة */ ? ' — عندك طلب شغال، ارفض أو استنى يخلص' : ''}${phone.nextOffer ? ` — وفي عرض تاني مستني ⏳ ${phone.nextOffer.kind === 'delivery' ? '🛵' : '🚖'} ~${formatMoney(phone.nextOffer.fare)}${phone.nextOffer.dest ? ' لـ' + phone.nextOffer.dest : ''}` : ''}` /* r250 قرار الحالي كان أعمى عن نوع/أجرة/وجهة المنتظر */
        : (phone.offer && !dead ? `⏰ عرض شغال — افتح تطبيق ${phone.offer.kind === 'delivery' ? 'الدليفري 🛵' : 'الشغلانة 🚖'}\n` : '') + viewText(navT); // عدّاد العرض باين وانت في تطبيق تاني، لا خسارة صامتة
      if (nextView !== lastViewText) { lastViewText = nextView; view.textContent = nextView; } } // لوحة مخفية لا تُكتب كل ثانية
    setHidden(hero, phone.app !== 'delivery'); // r77 صورة الدليفري في تطبيقها بس
    setHidden(chargeRow, !(dead || pct <= 20 || phone.app === 'settings')); setHidden(offerRow, !phone.offer || dead || !offerHere); /* r219 أزرار قبول اللوحة في تطبيق غلط: أول دوسة تبدل التطبيق بس والمهلة ماشية */ // شحن ظاهر ميتًا + عرض في أي تطبيق
    setHidden(jobRow, !(phone.activeJob && (phone.activeJob.stage !== 'dropoff' || phone.activeJob.kind === 'delivery') && (phone.app === 'job' || phone.app === 'delivery')) || dead); /* deliveryCancel138 wire من r83 يسمح بإلغاء الدليفري بعد الاستلام بس اللوحة والشريط كانا يخفيان زراري الإلغاء في dropoff لكل الأنواع فالإلغاء مستحيل من الواجهة؛ راكب راكب يفضل مخفيًا */ // r66 لا زر إلغاء يعد بما يُرفض والراكب راكب
    { const fareBad = !!phone.offer && !(Number.isFinite(hnum(phone.offer.fare)) && hnum(phone.offer.fare) >= 0 && hnum(phone.offer.fare) <= 1e6 && !(hnum(phone.offer.fare) > 0 && Math.round(hnum(phone.offer.fare)) === 0));
      const busyKey = (!!phone.activeJob ? 'busy' : '') + (fareBad ? 'bad' : '');
      if (lastBusy !== busyKey) { lastBusy = busyKey; for (const b of acceptBtns) { b.disabled = !!busyKey; b.textContent = fareBad ? '⚠️ عرض تالف، ارفضه' : phone.activeJob ? '⏳ عندك طلب شغال' : '✅ اقبل'; } } } // عرض فاسد من حفظ لا يتعرض كحقيقي ثم يتبخر عند القبول
    setHidden(banner, hudPaused || !(phone.offer && !dead)); /* عرض لازم يتشاف بتفاصيله وأزراره حتى والموبايل مفتوح على الإعدادات/تطبيق تاني (لعب حي r154/r155: عرض ما ظهرش)؛ القياس تحت اللوحة موجود أصلًا في كتلة التكديس، والبوز بس يخفيه فلا قبول ورا القائمة */
    setHidden(volRow, !(phone.app === 'settings' && audio));
    for (const row of setRows) setHidden(row, phone.app !== 'settings');
    if (phone.app === 'settings') { // aria الإعدادات لا يُفحص كل رندر بره تطبيقها؛ دخولها يغيّر مفتاح الرندر فيُحدَّث
      for (const row of setRows) for (const b of row.children ?? [])
        if (b.dataset?.setting) setAttr(b, 'aria-pressed', String(String(playerSettings[b.dataset.setting]) === b.dataset.value));
      for (const b of volRow.children ?? []) if (b.dataset?.volume) setAttr(b, 'aria-pressed' /* r353 aria-pressed كانت تتكتب على عنوان div في صف الصوت */, String(Math.abs((audio?.volume ?? -1) - Number(b.dataset.volume)) < 0.01)); }
    if (touchButtons) setHidden(touch, !!driveEl); // تحكم قيادة ركب بعدنا: لا زرّي كلاكس
    if (!phone.activeJob) confirmCancel = null; setText(jobCancel, confirmCancel ? 'متأكد؟ إلغاء بلا خصم — دوس تاني' : 'إلغاء الطلب الشغال'); /* زرا إلغاء متزامنان */
    setHidden(strip, hudPaused || !phone.activeJob || phone.open); setHidden(stripCancel, phone.activeJob?.stage === 'dropoff' && phone.activeJob?.kind !== 'delivery'); // راكب راكب: لا زر إلغاء يعد بما يرفضه wire بعد دوستين أثناء القيادة // عرض معلّق لا يخفي إلغاء الطلب الشغال: الشريط ينزل تحت البانر ويبقى قابلًا للدوس
    setClass(strip, phone.offer && !dead ? 'td-below-offer' : ''); /* بانر ظاهر والموبايل مفتوح كمان: الشريط ينزل تحته لا يركبه */
    const stripKey = phone.activeJob ? phone.activeJob.kind + ':' + phone.activeJob.id + ':' + phone.activeJob.stage : null;
    if (!strip.hidden && stripKey && stripKey !== announcedStripKey) { setAttr(strip, 'aria-live', 'polite'); announcedStripKey = stripKey; }
    else setAttr(strip, 'aria-live', 'off'); // قبل تغيير النص: مسافة كل تحديث لا تُقرأ، المرحلة بس تُعلن مرة
    if (!stripKey) announcedStripKey = null;
    if (phone.activeJob) { const j = phone.activeJob;
      if (!strip.hidden || stripKey !== lastStripBuiltKey) { lastStripBuiltKey = stripKey; const t = navT;
        const meter = j.stage === 'dropoff' && phone.job?.fare > 0 ? phone.job.fare : j.fare;
        const capTxt = j.stage === 'dropoff' && Number.isFinite(phone.job?.fareCap) ? ` / سقف ${formatMoney(Math.round(phone.job.fareCap))}` : ''; const comf = j.stage === 'dropoff' && Number.isFinite(phone.job?.comfort) ? ` — راحة الراكب ${Math.round(phone.job.comfort)}%` : ''; const short = `${j.kind === 'delivery' ? '🛵' : '🚖'} ${j.stage === 'dropoff' ? 'في الطريق للتوصيل — العداد' : 'روح استلم — أجرة تقريبية ~'} ${formatMoney(meter)}${capTxt}${comf}${phone.job?.why ? ` — ${phone.job.why}` : ''}${t ? ` — ${t}` : (j.dest ? ` — لـ${j.dest}` : '')}`; // r67 عداد استلام بلا وسم تقريبي وسقف/راحة مخفيان // عداد جارٍ ظاهر أثناء القيادة، لا أجرة عرض ثابتة
        if (short !== lastStripText) { lastStripText = short; stripText.textContent = short; } } // شريط مخفي: نصه لا يُبنى، وعند ظهوره يُبنى ويُقارن
      const jobKey = phone.activeJob.kind + ':' + phone.activeJob.id + ':' + (phone.activeJob.since ?? '') + ':' + (phone.activeJob.stage ?? '') /* تأكيد مسلّح قبل الاستلام لا يعيش لبعده: السياق اتغير والطلب بقى في ايدك */;
      if (!confirmCancel || confirmCancel.key !== jobKey || nowMs - confirmCancel.at > 12000) { confirmCancel = null; setText(stripCancel, 'إلغاء الطلب'); setText(jobCancel, 'إلغاء الطلب الشغال'); } else setText(stripCancel, 'متأكد؟ بلا خصم — دوس تاني'); } // تأكيد مسلّح لا يعيش لطلب جديد بنفس id بعد إلغاء خارجي // نص تأكيد طلب قديم/منتهي لا يعيش لطلب جديد
    const waitText = !navT && !phone.offer && !phone.activeJob && !phone.open && !hudPaused ? (dead ? '📱 موبايلك ميت — اشحنه في العربية عشان يجيلك ركاب' : '🚖 مستني عرض راكب أو دليفري على الموبايل…') : null; // r66 انتظار/موت معلن لا صمت
    setHidden(navPill, hudPaused || !(navT || waitText) || phone.open || !!phone.offer || !!phone.activeJob); // ملاحة مضيف لا تموت بموت بطارية الموبايل // حبة هدف لا تفضل فوق قائمة الإيقاف زي البانر والشريط // هدف البيت/البنزينة باين وانت سايق بلا فتح موبايل، ولا ازدواج مع بانر/شريط/لوحة
    const pillText = navT ?? waitText;
    const navKey109 = navT ? 'nav:' + (phone.nav?.foot ? 'foot:' : 'drive:') + navLabelCapped.replace(/[0-9\u0660-\u0669%\u066a]/g, '#') + '@' + (phone.nav?.destKey110 ?? '-') : waitText ? 'wait:' + (dead ? 'dead' : 'offer') : null; // navLive109 مفتاح وجهة بلا أرقام: ضرر الميكانيكي 42%->43% مش وجهة جديدة
    if (!navPill.hidden && navKey109 && navKey109 !== announcedNavKey109) { setAttr(navPill, 'aria-live', 'polite'); announcedNavKey109 = navKey109; }
    else setAttr(navPill, 'aria-live', 'off'); // navLive109 قبل كتابة النص: مسافة/اتجاه/عداد/قرب كل تحديث لا تُقرأ، الوجهة بس تُعلن مرة، وتغيرها والحبة مخفية يُعلن عند ظهورها
    if (!navKey109) announcedNavKey109 = null;
    if (pillText && !navPill.hidden && pillText !== lastNavText) { lastNavText = pillText; navPill.textContent = pillText; }
    const offerKey = phone.offer ? phone.offer.kind + ':' + phone.offer.id : null;
    const urgentKey249 = phone.offer && hnum(phone.offer.expiresIn) <= 5 && hnum(phone.offer.expiresIn) > 0 ? offerKey + ':urgent' : null; if (!banner.hidden && urgentKey249 && urgentKey249 !== announcedOfferKey) { setAttr(banner, 'aria-live', 'assertive'); announcedOfferKey = urgentKey249; } /* r250 آخر 5 ثوانٍ كانت استعجالًا بصريًا فقط لقارئ الشاشة */ else if (!banner.hidden && offerKey && offerKey !== announcedOfferKey && !String(announcedOfferKey).startsWith(offerKey + ':')) { setAttr(banner, 'aria-live', 'polite'); announcedOfferKey = offerKey; }
    else setAttr(banner, 'aria-live', 'off'); // وصول العرض يُعلن مرة؛ العدّاد كل ثانية لا يزحم قارئ الشاشة
    if (!offerKey) announcedOfferKey = null;
    if (phone.offer) { if (!banner.hidden || offerKey !== lastBannerOfferKey) { if (offerKey !== lastBannerOfferKey) banner.scrollTop = 0; /* r224 تمرير بانر كان ينتقل لعرض جديد */ lastBannerOfferKey = offerKey; const bt = `${phone.offer.kind === 'delivery' ? '🛵' : '🚖'} ${phone.offer.text} — أجرة تقريبية ~${formatMoney(phone.offer.fare)}${offerDetails(phone.offer)}${phone.activeJob ? ' — عندك طلب شغال، ارفض أو استنى يخلص' : ''}${phone.nextOffer ? ` — وفي عرض تاني مستني ⏳ ${phone.nextOffer.kind === 'delivery' ? '🛵' : '🚖'} ~${formatMoney(phone.nextOffer.fare)}${phone.nextOffer.dest ? ' لـ' + phone.nextOffer.dest : ''}` : ''}${coarseMql?.matches ? '' : ' (Y قبول / N رفض)'}`; /* r314 تعليق r185 كان جوه template فيظهر حرفيًا في نص العرض ويطوّل البانر */ // تعليمة كيبورد لا تظهر للاعب لمس
      if (bt !== lastBannerText) { lastBannerText = bt; bannerText.textContent = bt; } setText(bannerCount, `⏰ فاضل ${Math.ceil(Math.min(120, Math.max(0, hnum(phone.offer.expiresIn) || 0)))} ثانية`); setText(bannerCountSr, `مهلة الرد فاضل ${Math.ceil(Math.min(120, Math.max(0, hnum(phone.offer.expiresIn) || 0)))} ثانية`); const rem269 = Math.min(120, Math.max(0, hnum(phone.offer.expiresIn) || 0)); if (bannerBarKey269 !== offerKey) { bannerBarKey269 = offerKey; bannerBarTotal269 = Math.max(rem269, 1); } try { bannerBarFill.style.width = Math.min(100, Math.max(0, rem269 / bannerBarTotal269 * 100)).toFixed(1) + '%'; } catch {} } /* r269 الشريط ينقص مع المهلة ويحمر في الاستعجال */ // r181 عدّاد كبير أول البانر يتشاف وانت سايق لا آخر النص
      setClass(banner, hnum(phone.offer.expiresIn) <= 5 ? 'tp-urgent' : ''); } // آخر 5 ثوانٍ شكلها مختلف: قرار سريع وانت سايق
    else setClass(banner, '');
    setHidden(action, !((phone.app === 'family' && (phone.familyNeed ?? 0) > 0) || (phone.app === 'settings' && audio))); // لا زر ميت لحاجة كسرية
    setHidden(hostEl, !hostSlot || !['job','family','settings'].includes(phone.app)); /* محتوى مضيف لا يظهر تحت كل تطبيق */ const hostKey = phone.open && !dead && ['job','family','settings'].includes(phone.app) ? phone.app : null; // لا بناء محتوى مضيف لتطبيق مخفي
    if (hostSlot && hostKey !== lastHostKey) { if (hostKey) { try { hostSlot(hostEl, phone.app); lastHostKey = hostKey; hostGen++; } catch { lastHostKey = null; lastKey = ''; } } else lastHostKey = hostKey; } // رمي مرة لا يموت المحتوى: المحاولة الجاية في رندر تالي
    setText(action, phone.app === 'settings'
      ? (audio?.muted ? 'شغّل الصوت 🔊' : 'اكتم الصوت 🔇') : (confirmSend && nowMs - confirmSend.at <= 4000 ? `متأكد؟ ابعت ${confirmSend.amount}ج 🏠` : 'ابعت طلبات البيت 🏠')); // r66 التأكيد بالمبلغ على الزر اللاصق نفسه لا رسالة تحت الطية
    // مواضع مقاسة لا ثابتة، والقياس (offsetHeight = layout قسري) عند تغير ما يغيّر الارتفاع بس لا كل رندر؛ رندر قسري يعيد القياس دايمًا
    if (force) lastMeasureKey = null;
    const measureKey = (win.innerWidth + 'x' + win.innerHeight + '|' + (mountedCache?'1':'0') + '|' + playerSettings.buttonScale + '|' + playerSettings.gearbox + '|' + playerSettings.textScale + '|') /* r337 مفتاح قياس أعمى عن فتيس/خط فتبديل مانويل يركب الكومة 51px */ + (banner.hidden?'1':'0') + (strip.hidden?'1':'0') + (navPill.hidden?'1':'0')
      + (phone.open?'1':'0') + phone.app + (chargeRow.hidden?'1':'0') + (jobRow.hidden?'1':'0')
      + (offerRow.hidden?'1':'0') + (action.hidden?'1':'0') + (msg.textContent?'1':'0') + hostGen
      + '|' + bannerText.textContent.replace(/[0-9]/g, '#') + '|' + stripText.textContent.replace(/[0-9]/g, '#')
      + '|' + navPill.textContent.replace(/[0-9]/g, '#') + '|' + view.textContent.replace(/[0-9]/g, '#') + '|' + msg.textContent.replace(/[0-9]/g, '#')
      + '|' + (toastElCache?.textContent ?? '').replace(/[0-9]/g, '#') + '|' + (driveWhyElCache?.textContent ?? '').replace(/[0-9]/g, '#') + '|' + (objectiveElCache?.textContent ?? '').replace(/[0-9]/g, '#'); // objStack120 نص الهدف في مفتاح القياس زي سبب الوقوف // driveWhyStack116 نص سبب الوقوف في مفتاح القياس: التفافه سطرًا يعيد التكديس // r66 توست جديد يعيد القياس // وكلاء رخيصة بدل panel.offsetHeight: مفتاح القياس نفسه كان يفرض layout كل sync والموبايل مفتوح // طول دقيق لا دلو 16: سطر التفاف داخل الدلو كان يركّب البانر فوق الشريط // دلاء16 حرفًا: التفاف سطر داخل دلو boolean قديم كان يسيب توست/شريط على موضع مقاس قديم
    if (measureKey !== lastMeasureKey) { lastMeasureKey = measureKey;
      const side197 = !banner.hidden && phone.open && !mountedCache && win.innerHeight <= 640 && win.innerWidth >= 641 /* r342 بانر جانبي لحد640 فلا تدفن الطارة قبول/رفض عند600 */; /* r330 بانر تابلت 800x480/1024x768 كان تحت العنقودين ويسرق ارفض */ /* r324 بانر جانبي من 641 لا 740 في لاندسكيب قصير */
      if (side197) { banner.dataset.side197 = '1'; banner.style.left = 'calc(358px + env(safe-area-inset-left,0px))' /* r342 بانر جانبي كان يركب اللوحة14px */ /* r310 بانر جانبي عند560 كان يغطي الدواسات ويركب اللوحة مع نوتش */; banner.style.width = 'max(180px,min(calc(100vw - 366px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px) - 140px),215px))' /* r326 بانر جانبي مع نوتش كان 63px وزرا قبول15px */ /* r324 بانر جانبي مع نوتش كان يركب لوحة الفلوس 45px */ /* r247 بانر جنب اللوحة كان 500px يبتلع لوحة الفلوس وقبولها عند740 */; banner.style.transform = 'none'; setTop(banner, '62px'); if (banner.style.maxHeight !== '165px') banner.style.maxHeight = '165px'; } /* r197 لاندسكيب قصير: بانر تحت اللوحة كان يغطي آخر 52px منها وزرها اللاصق؛ جنبها بفجوة 8 */
      else { if (banner.dataset.side197) { delete banner.dataset.side197; banner.style.left = ''; banner.style.width = ''; banner.style.transform = ''; }
        const shortPortrait264 = win.innerWidth <= 640 && win.innerWidth < win.innerHeight && win.innerHeight <= 719 /* r342 إخفاء اللوحة عند عرض يشمل بورتريه<=420 */ && !mountedCache; /* r330 لاندسكيب 568x425 كان يخفي اللوحة كأنه بورتريه، وبورتريه 668-719 كان البانر فوق الدواسات */ if (!banner.hidden && phone.open && (shortPortrait264 || mountedCache)) { try { const ae264 = doc.activeElement; if (ae264 && panel.contains?.(ae264)) btn?.focus?.({ preventScroll: true }); /* r352 تركيز محبوس في مثبت مخفي عند وصول عرض */ /* r324 وصول عرض كان يسرق التركيز لزر قبول نفسه فEnter التالي يقبل أعمى */ } catch {} } /* r264 لوحة تختفي display:none لحظة عرض: تركيزها يروح لزر قبول مرئي لا body */
        if (!banner.hidden && phone.open && mountedCache) setTop(banner, ''); /* r201 مثبت أسفل اليمين: حساب top من ارتفاعه كان ينزل البانر فوق العداد 122px */ else if (!banner.hidden && phone.open && !shortPortrait264) { const ph = panel.offsetHeight;
          setTop(banner, ph ? `max(calc(128px + env(safe-area-inset-top,0px)),min(calc(${128 + ph}px + env(safe-area-inset-top,0px)),calc(100dvh - 190px - (var(--td-scale,1) - 1)*112px)))` : 'calc(72px + env(safe-area-inset-top,0px) + min(46dvh,340px))'); }
        else if (!banner.hidden) setTop(banner, playerSettings.gearbox === 'manual' && win.innerWidth <= 640 && win.innerHeight > 420 && win.innerHeight <= 560 ? 'calc(120px + env(safe-area-inset-top,0px))' : ''); } /* r280 بانر مانويل بورتريه قصير كان يدفن صف الغيار/الدبرياش 36px عند360x480 مع الشريط */
      if (!strip.hidden && !banner.hidden) { const bt = banner.offsetTop || 64;
        const sh = strip.offsetHeight || 64;
        const vw = win.innerWidth, vh = win.innerHeight; // win معرّف تحت قبل أول render فعلي
        const manual = playerSettings.gearbox === 'manual'; const touchReserve = vh <= 420 ? (manual ? 200 : 172) : /* r208 حجز لاندسكيب كان 132 والعنقود الفعلي 172 فالبانر يركب كاميرا/كلاكس 18px */ (vw <= 640 && vh <= 667 ? (manual ? 220 : 161) : vw <= 640 ? (manual ? 304 : (vw <= 359 ? 137 : 163)) : 244) /* r342 حجز تابلت216/158 أقل من قمة العنقود فالبانر+الشريط ينزلان فوقه */ /* r264 شريط فوق البانر بورتريه قصير: حجز304/163 كان يخنق البانر ويدفن الشريط؛ الحجز الفعلي لعنقود الدواسات بس */ /* r250 حجز246 قديم كان يخنق بانر+شريط عند320 ل94/48 رغم أن العنقود ينتهي عند137/163 */; // r72 حجز صف المانويل الثالث // r65: حجز شريط التوجيه فوق العنقود لا قمته بس // عنقود توجيه بورتريه: bottom116+ارتفاع112؛ landscape: 12+106 — البانر+الشريط يقفان فوقه لا فوق أزرار التوجيه
        const scaleExtra = Math.max(0, (parseFloat(win.getComputedStyle?.(doc.documentElement)?.getPropertyValue?.('--td-scale')) || 1) - 1) * (manual ? (vh <= 420 ? 144 : vw <= 640 ? 152 : 176) : (vh <= 420 ? 96 : 112));
        const avail = Math.max(120, vh - bt - 8 - touchReserve - scaleExtra); // r66 توزيع مشترك: زر قبول لا يُقص لسقف 48 في landscape قصير
        const bannerCap = Math.max(Math.min(vh <= 420 ? 112 : vw <= 640 && vw < vh && vh > 420 && vh <= 560 ? 150 : 94, Math.max(72, avail - 72)) /* r332 أرضية 150 كانت تدفن صف اليمين العلوي في بورتريه قصير فزرا قبول/رفض يركبان الكلاكس وفرامل اليد */ /* r330 سقف 96 أصغر من ثوابت البانر 111.5 فنص العرض مدفون والقرار أعمى */ /* r280 سقف بانر لاندسكيب94: نافذة نص12.5px وسطر21.75 فقرار أعمى عمليًا */ /* r270 أرضية76 أصغر من ثابت البانر136 فالعدّاد يدفن اقبل */, Math.min(avail - 72, Math.round(avail * 0.62)) /* r310 سقف بانر بورتريه قصير كان لا يخصم شريط الإلغاء فيدفنه */); /* r264 شريط فوق البانر لا يخصم 64 من سقفه، وأرضية76 عند480 تبقي قبول فوق عنقود مانويل */ // r84 أرضيتا117+62 كانتا تكسرا حجز العنقود في landscape مانويل قصير (ركوب21px)؛ تتنازلان لـavail والزر اللاصق ظاهر
        const mh = banner.dataset.side197 ? '165px' : bannerCap + 'px'; /* r197 سقف جنب اللوحة لا يبتلع */
        if (banner.style.maxHeight !== mh) banner.style.maxHeight = mh;
        const bh = banner.offsetHeight;
        const stripCap = Math.max(48, avail - (bh || bannerCap) - 8); // r84 // r69 زر إلغاء لا يُقص داخل شريط 52px // r68 سقف الشريط من ارتفاع البانر الفعلي لا سقفه: فراغ لا يضيع وزر الإلغاء لا يدفن
        const smh = stripCap + 'px';
        if (strip.style.maxHeight !== smh) strip.style.maxHeight = smh;
        setTop(strip, bh && Number.isFinite(bt) ? `${bt + bh + 8}px` : ''); /* r310 شريط إلغاء بورتريه قصير كان مدفونًا تحت البانر: مقاس تحته دائمًا */ } /* r264 موضع الشريط القصير من CSS فوق البانر، inline القديم كان يرجعه تحت الدواسات */
      else { if (!banner.hidden && banner.dataset.side197) { if (banner.style.maxHeight !== '165px') banner.style.maxHeight = '165px'; } else if (!banner.hidden) { const bt187 = banner.offsetTop || 0; const cap187 = (win.innerWidth <= 640 && win.innerHeight > 420) ? `max(${win.innerWidth < win.innerHeight && win.innerHeight <= 560 ? 'min(150px,calc(100dvh - ' + (bt187 + (playerSettings.gearbox === 'manual' ? 212 : 153)) + 'px - env(safe-area-inset-bottom,0px)))' : '170px'}, /* r332 أرضية بانر بورتريه قصير لا تتجاوز المتاح فعلًا مع خصم safe-area */ /* r330 أرضية بانر بورتريه قصير */min(calc(100dvh - ${bt187 + 8}px - env(safe-area-inset-bottom,0px)),calc(100dvh - ${bt187}px - ${win.innerHeight <= 667 ? (playerSettings.gearbox === 'manual' ? 272 : 213) : (playerSettings.gearbox === 'manual' ? 300 : 241)}px - env(safe-area-inset-bottom,0px)))` /* r314 تعليقا r291/r285 كانا جوه template فالmax-height invalid والبانر بلا سقف وقبول/رفض مدفونان */ /* r264 سقف منفرد بورتريه قصير بحجز عنقود فعلي وأرضية76 لا170 تدفن القبول */ /* r229 حجز 383 قديم: سقف94 أصغر من ثابت البانر112 */ : `max(94px,calc(100dvh - ${bt187 + (win.innerHeight <= 420 ? 180 : win.innerWidth >= 641 ? 244 : 8) /* r342 حجز بانر منفرد141 كان يلغي سقفCSS ويدفن القبول، وتابلت بلا حجز عنقود */}px - env(safe-area-inset-bottom,0px)))` /* r220 بانر لاندسكيب كان يركب أزرار اليمين وزر القبول 58×36: حجز عنقود 131+8 */; /* r195 بانر طويل/خط وصول 1.3 كان يركب رقم السرعة بورتريه: حجز العداد 186+132+8 */ if (banner.style.maxHeight !== cap187) banner.style.maxHeight = cap187; } else if (banner.style.maxHeight) banner.style.maxHeight = ''; if (strip.style.maxHeight) strip.style.maxHeight = ''; setTop(strip, ''); } /* r187 سقف البانر يتبع قمته الفعلية والموبايل مفتوح فلا تقع أزرار القبول تحت الشاشة */
      const objEl120 = objectiveElCache ??= doc.getElementById?.('objective'); const objVis120 = banner.hidden && strip.hidden && navPill.hidden && !(phone.open && !panel.hidden); const stackBottom116 = Math.max(!banner.hidden ? (banner.offsetTop||0)+(banner.offsetHeight||0)+8 : 0, !strip.hidden ? (strip.offsetTop||0)+(strip.offsetHeight||0)+8 : 0, !navPill.hidden ? (navPill.offsetTop||0)+(navPill.offsetHeight||0)+8 : 0, phone.open && !panel.hidden ? (panel.offsetTop||64)+(panel.offsetHeight||0)+8 : 0, objVis120 && objEl120?.offsetHeight ? (objEl120.offsetTop||0)+objEl120.offsetHeight+8 : 0); // objStack120 الهدف الظاهر في التكديس المقاس: موبايلًا الهدف وسبب الوقوف كانا عند top120 في نفس العمود الشمال وسبب الوقوف z15 يغطي الهدف كله، والتوست عند 188 يركب أسفله؛ دلوقتي الاتنين تحت أسفل الهدف المقاس (والهدف مخفي أصلًا مع بانر/شريط/حبة/موبايل فلا حساب مزدوج) // driveWhyStack116 عمود واحد مقاس: بانر/شريط/حبة/لوحة موبايل
      const driveWhyEl = driveWhyElCache ??= doc.getElementById?.('driveWhy'); const driveWhyOn116 = !!(driveWhyEl?.textContent); let driveWhyBottom116 = 0;
      if (driveWhyEl?.style) { if (driveWhyEl.style.maxHeight) driveWhyEl.style.maxHeight = ''; if (driveWhyOn116 && stackBottom116) { const vw121 = win.innerWidth, vh121 = win.innerHeight; const full121 = driveWhyEl.offsetHeight || 44; setTop(driveWhyEl, Math.max(vw121 <= 640 ? 120 : 58, Math.min(stackBottom116, vh121 - 8 - full121)) + 'px'); } else setTop(driveWhyEl, ''); driveWhyBottom116 = driveWhyOn116 ? (driveWhyEl.offsetTop||0)+(driveWhyEl.offsetHeight||0)+8 : 0; } // hudFit126 سبب الوقوف بارتفاعه الكامل بلا قص: سقف46 كان يقص سطرين (خط15×1.35×2+حشو18=58)؛ دلوقتي قمته تحت العمود وتتزحزح لفوق بس بقدر ما أسفله يقف عند vh-8 جوه الشاشة، ولو أطول من الشاشة سقف CSS بالsafe-area يمرره. capStack121 محفوظ كعلامة، وسقف قديم يتمسح قبل القياس فلا يقيس نفسه مقصوصًا // driveWhyStack116 سبب الوقوف الدائم تحت العمود لا فوق البانر ولا تحت زر اللوج
      const toastEl = toastElCache ??= doc.getElementById?.('toast'); if (toastEl) { if (toastEl.style?.maxHeight) toastEl.style.maxHeight = ''; const under = Math.max(stackBottom116, driveWhyBottom116); const vw2 = win.innerWidth, vh2 = win.innerHeight; const fullT121 = toastEl.offsetHeight || 44; if (under && toastEl.textContent) setTop(toastEl, Math.max(vw2 <= 640 ? 120 : 58, Math.min(under, vh2 - 8 - fullT121)) + 'px'); else setTop(toastEl, under ? under+'px' : ''); toastEl.style.left = ''; toastEl.style.right = ''; } // hudFit126 توست بارتفاعه الكامل تحت سبب الوقوف وأسفله عند vh-8 جوه الشاشة دايمًا: سقف46 كان يقصه ولو مفيش فجوة يفيض فوق العنقود؛ دلوقتي يتزحزح لفوق بقدر اللزوم بس ولا يدفن سبب الوقوف (z9<15) إلا في شاشة أقصر من مجموعهم وسقف CSS بالsafe-area يمرره. capStack121 محفوظ كعلامة // driveWhyStack116 تحت سبب الوقوف لا فوقه
      const dlg = doc.getElementById?.('dialogue'); if (dlg) { const stackUnder = Math.max(!banner.hidden ? (banner.offsetTop||0)+(banner.offsetHeight||0)+8 : 0, !strip.hidden ? (strip.offsetTop||0)+(strip.offsetHeight||0)+8 : 0, !navPill.hidden ? (navPill.offsetTop||0)+(navPill.offsetHeight||0)+8 : 0, /* r291 حبة الملاحة كانت غائبة من تكديس الحوار فيركبها في البورتريه القصير */ phone.open && !panel.hidden ? (panel.offsetTop||0)+(panel.offsetHeight||0)+8 : 0 /* r247 الحوار كان يركب لوحة الموبايل 68x70 عند320 */, driveWhyBottom116, toastEl?.textContent ? (toastEl.offsetTop||0)+(toastEl.offsetHeight||0)+8 : 0); if (stackUnder && stackUnder <= win.innerHeight - 220) /* r300 */ { dlg.style.visibility = ''; dlg.style.top = `${stackUnder}px`; dlg.style.bottom = 'auto'; } else if (stackUnder && (phone.open && !panel.hidden || !navPill.hidden)) { dlg.style.visibility = 'hidden'; dlg.style.top = ''; dlg.style.bottom = ''; } /* r352 حوار كان يركب اللوحة/حبة الملاحة عند امتلاء التكديس */ else { dlg.style.visibility = ''; dlg.style.top = ''; dlg.style.bottom = !strip.hidden && strip.offsetTop ? `${Math.min(Math.max(0, win.innerHeight - strip.offsetTop + 8), Math.max(0, win.innerHeight - 150))}px` : ''; } } // r69 حوار لا يخرج من الشاشة فوق شريط علوي؛ driveWhyStack116 ولا يركب سبب الوقوف/توست ظاهر
      const obj = doc.getElementById?.('objective'); if (obj && obj.style) { const hideObj300 = (!banner.hidden || !strip.hidden || !navPill.hidden || (phone.open && !panel.hidden)); obj.style.opacity = hideObj300 ? '0' : ''; obj.style.pointerEvents = hideObj300 ? 'none' : ''; obj.style.visibility = ''; } } /* r300 visibility كانت تضيّع تحديثات role=status */ // r82 هدف لا يبعث فوق موبايل مفتوح مكررًا الشغلانة // r69 هدف قديم لا يركب فوق الحبة/البانر/الشريط // r68 حوار راكب فوق الشريط لا فوق عداده
    return true;
  }

  let refusalAt122 = 0, refusalKey122 = ''; // phoneRefusal122 رفض فتح الموبايل كان صامتًا: stale/بوز بلا أي إشارة، ورسالة البطارية/فشل التطبيق جوه لوحة مقفولة (msg ابن panel) فلا تُرى — لعب رفاعي seq638: P والنقر والمزدوج وEnter بلا فتح وبلا سبب مكتوب
  const refusePhone122 = (key, text) => { disarmConfirms134(); /* رفض فتح الموبايل (ميت/بوز/stale) كان يفك تأكيد الإرسال بس ويسيب تسليح إلغاء الشريط حيًا ورا سبب الرفض */ msg.textContent = text; const now122 = Date.now(); if (key !== refusalKey122 || now122 - refusalAt122 >= 2000) { refusalKey122 = key; refusalAt122 = now122; try { onToast?.(text); } catch {} } render(true); }; // phoneRefusal122 سبب الرفض بتوست مرئي بره اللوحة، وخنق ثانيتين لنفس السبب فدوس P المتكرر لا يعيد إعلان aria-live كل مرة
  const togglePhone = e => { if (e?.isTrusted === false) return; /* r296 نقرة اصطناعية كانت تفتح/تقفل الموبايل وتشحن */
    if (destroyed) return;
    if (!phone.open && !hudStale && !hudPaused && typeof canOpenPhone === 'function') /* r202 P في بوز/stale كان يقول لسه بيحمل لأن canOpenPhone يشملهما ويفحص أولا */ { let allowed159 = false; try { allowed159 = !!canOpenPhone(); } catch {} if (!allowed159) { refusePhone122('loading', 'اللعبة لسه بتحمّل — الموبايل يفتح بعد بدء الوردية'); return; } } // r159 P/زر الموبايل لا يفتحان خلف لودر قبل الجاهزية، والقفل لو مفتوح يفضل مسموحًا
    if (hudStale && !phone.open) { refusePhone122('stale', 'تبويب قديم — حدّث الصفحة عشان تفتح الموبايل ⚠️'); return; } /* r85 تبويب قديم لا يفتح من زر الموبايل، وphoneRefusal122 يقول ليه بدل الصمت */
    if (hudStale) { disarmConfirms134(); closePhone(phone); try { onToggle?.(!!phone.open); } catch {} render(true); return; } // staleClose133 موبايل مفتوح وبقى stale: زر الموبايل/P كانا يرفضان بـ«حدّث عشان تفتح» وهو مفتوح أصلًا فلا قفل منهما (البوز يسمح بالقفل، والقفل المحلي لا يكتب فوق الحي ولا يبعت شحن)؛ القفل بس مسموح والفتح لسه مرفوض
    if (hudPaused && !phone.open) { refusePhone122('paused', 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان تفتح الموبايل ⏸️'); return; } // بوز: لا فتح موبايل فوق القائمة (قفل مسموح)، وسبب مكتوب بدل زر ميت
    if (batteryDead(phone)) { reconcileDead(); try { onAction?.('charge'); } catch {}
      if (batteryDead(phone)) { refusePhone122('battery', 'الموبايل فصل شحن 🔋 اشحنه في العربية'); return; }
      msg.textContent = 'اتشحن 🔌'; /* شحن من صفر نجح: نفس دوسة P/الزر تفتح الموبايل، لا «ميت» بعد شحن ناجح ولا دوسة تانية مجهولة */ }
    if (phone.open) disarmConfirms134(); else confirmSend = null; refusalKey122 = ''; // confirmClose135 قفل بزر الموبايل/P يفك التأكيدين، والفتح يسيب تسليح الشريط المتزامن زي ما كان
    if (phone.open) { closePhone(phone); try { btn.focus?.(); } catch {} } /* r224 قفل بـP كان يرمي التركيز لـbody */
    else { const r = openApp(phone, PHONE_APPS.includes(phone.app) ? phone.app : 'job'); panel.scrollTop = 0; /* r224 إعادة فتح لوحة ممررة لآخرها */
      if (r.ok) msg.textContent = ''; else { refusePhone122('app', r.message ?? 'الموبايل مش بيفتح دلوقتي'); return; } } // phoneRefusal122 فشل فتح تطبيق كان رسالة جوه لوحة ما فتحتش أصلًا
    try { audio?.unlock?.(); } catch {}
    try { onToggle?.(phone.open); } catch {}
    render(true); if (phone.open) { try { closeBtn.focus?.({ preventScroll: true }); } catch {} } /* r242 فتح موبايل البطل كان لا ينقل التركيز ولا يُعلن لقارئ الشاشة */
  };
  btn.addEventListener('click', togglePhone);
  const onKey = e => {
    if (e.isTrusted === false) return; /* r291 مفتاح اصطناعي كان يقبل/يرفض عرضًا ويفتح الموبايل بلا إصبع */
    if (destroyed || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+P طباعة وCtrl+Y لا يقبل عرضًا: اختصارات المتصفح مش بتاعتنا
    const tag = e.target?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return; // كتابة في حقل لا تقبل عرضًا
    if (e.key === 'Escape' && phone.open) { e.stopPropagation?.(); disarmConfirms134(); closePhone(phone); /* confirmClose135 Escape تراجع، لا تسليح إلغاء يعيش بعده على الشريط */ /* r78 Esc يقفل الموبايل بس لا يبوز معاه */ try { onToggle?.(!!phone.open); } catch {} render(true); try { btn.focus?.(); } catch {} return; } // r66
    if (phoneKey && e.code === phoneKey) { e.preventDefault?.(); togglePhone(); return; } // مفتاح موبايل اختياري يختاره المضيف فاضيًا عنده
    if (phone.offer && (e.code === 'KeyY' || e.code === 'KeyN')) { // r77 Y/N لا يخترق بوز/stale ويفتح تطبيقًا ورا القائمة // r68 لا قبول أعمى واللوحة على تطبيق آخر بلا تفاصيل // offerRefusal124 الشرط القديم كان يستبعد dead/paused/stale قبل الرد فالدوسة تختفي بصمت
      if (hudStale) { refuseOffer124('stale', 'تبويب قديم — حدّث الصفحة عشان ترد على العرض'); return; }
      if (hudPaused) { refuseOffer124('paused', 'اللعبة واقفة مؤقتًا — كمّل الوردية الأول عشان ترد على العرض'); return; }
      if (batteryDead(phone)) { disarmConfirms134(); refuseOffer124('battery', /* رفض Y/N على بطارية ميتة كان يسيب تسليح إلغاء الشريط حيًا ورا سبب الرفض زي رفض فتح الموبايل */ 'الموبايل فصل شحن — اشحنه في العربية عشان ترد على العرض'); return; } // offerRefusal124 بانر مخفي على ميت، ودوسة Y/N تستحق سببًا مكتوبًا لا صمتًا
      const offerApp = phone.offer.kind === 'delivery' ? 'delivery' : 'job';
      if (phone.open && phone.app !== offerApp) { disarmConfirms134(); openApp(phone, offerApp); /* فتح تطبيق العرض بـY/N تغيير سياق زي تبديل التطبيق: تأكيد إلغاء مسلّح لا يعيش وراه */ msg.textContent = 'فتحتلك تطبيق العرض — شوفه ودوس Y قبول أو N رفض 🚖'; try { onToggle?.(true); } catch {} render(true); return; } // r72 Y لا يرفض بصمت: يفتح تطبيق العرض
      respondUi(e.code === 'KeyY', true); } // ديسكتوب: قبول/رفض بلا ماوس وانت سايق WASD
  };
  doc.addEventListener?.('keydown', onKey);
  const win = doc.defaultView ?? globalThis;
  const onResize = () => { if (destroyed) return; lastMeasureKey = null; render(true); }; // تدوير/تغيير مقاس: مواضع مقاسة تتعاد، لا تفضل على ارتفاع الشاشة القديمة
  try { win.addEventListener?.('resize', onResize); } catch {}

  const disarmConfirms134 = () => { if (confirmSend) msg.textContent = ''; confirmSend = null; confirmCancel = null; stripCancel.textContent = 'إلغاء الطلب'; jobCancel.textContent = 'إلغاء الطلب الشغال'; }; // confirmDisarm134 تأكيد إلغاء/إرسال مسلّح كان يعيش عبر البوز/stale: فك بوز سريع جوه 4ث ودوسة واحدة تنفذ إلغاء/خصم بلا تأكيد جديد، واللافتة «متأكد؟» تفضل داعية للدوس أثناء البوز/stale
  applyTextScale(); render(true); // r74 خط محفوظ يطبق من أول فريم لا بعد فتح الإعدادات
  return {
    ok: true, reason: null, render, /* r83 الحي له reason زي الميت */ update: () => render(false), hornHeld: () => hornHeldCount?.() ?? 0, setStamina(v){ if(destroyed) return false; const n=Number.isFinite(v)?Math.min(1,Math.max(0,v)):null; if(n===null){setHidden(stam,true);stam._pct=undefined;return false;} const pct=Math.round(n*100), hide=n>=0.999; if(pct===stam._pct && stam.hidden===hide) return true; if(hide && stam.hidden && stam._pct===undefined){stam._pct=pct;return true;} stam._pct=pct; setHidden(stam,hide); setAttr(stam,'aria-valuenow',String(pct)); const tr=`scaleX(${pct/100})`; if(stamBar.style.transform!==tr) stamBar.style.transform=tr; const bg=n<0.25?'#ff8a80':n<0.5?'#ffb300':'#7cb342'; /* r280 شريط طاقة أحمر تباينه 2.80:1 تحت حد 3:1 لحظة قرار */ if(stamBar.style.background!==bg) stamBar.style.background=bg; return true; }, // تعب مرئي قبل البطء المفاجئ؛ scaleX ولون عند تغير الشريط بس
    setSettings(partial){ if (destroyed || !partial || typeof partial !== 'object') return false; const clean = {}; for (const k of ['buttonScale','lookSensitivity','steerSensitivity']) if (Number.isFinite(hnum(partial[k]))) clean[k] = Math.min(2, Math.max(0.5, hnum(partial[k]))); if (Number.isFinite(hnum(partial.textScale))) clean.textScale = Math.min(1.3, Math.max(1, hnum(partial.textScale))); /* r74 خط لا ينكمش ولا ينفجر */ if (typeof partial.vibration === 'boolean') clean.vibration = partial.vibration; if (['low','medium','high'].includes(partial.quality)) clean.quality = partial.quality; if (['auto','manual'].includes(partial.gearbox)) clean.gearbox = partial.gearbox; if (['off','shaabi','tarab','news'].includes(partial.radio)) clean.radio = partial.radio; Object.assign(playerSettings, clean); applyTextScale(); return render(true); }, get settings(){ return { ...playerSettings }; },
    setMounted(v){ if (destroyed) return false; const on = !!v; if (mountedCache === on) return true; mountedCache = on; try { panel.classList?.toggle?.('tp-mounted', on); } catch {} return render(true); }, /* lensFix148 قفزة المثبت تعيد قياس التوست/البانر */ resetHorn(){ hornGen148++; try { hornRelease?.(); } catch {} return true; }, get mounted(){ return mountedCache; }, // r72 كاش: لا classList.contains كل فريم // r71 seq432 مثبت/يد
    setPaused(v){ if (destroyed) return false; if (!!v === hudPaused) return true; hudPaused = !!v; if (hudPaused) { disarmConfirms134(); try { audio?.setHorn?.(false); } catch {} } /* r302 كلاكس ممسوك كان يفضل يرن فوق قائمة البوز: يسكت مع إبقاء الإصبع فيرجع عند الفك */ if (!hudPaused && hornHeldCount?.() > 0) try { audio?.unlock?.(); audio?.setHorn?.(true); } catch {} return render(true); }, // كلاكس HUD ممسوك عبر البوز يرجع عند الفك والصوبع لسه ضاغط // بلا render قسري كل فريم من frame({paused})
    setHostStale(v){ if (destroyed) return false; const wasStale134 = hudStale; hudStale = v === true || v === 'true'; if (hudStale && !wasStale134) { disarmConfirms134(); try { audio?.setHorn?.(false); } catch {} } /* r302 كلاكس ممسوك عبر انتقال stale كان يرن في تبويب ميت */ if (!hudStale && wasStale134 && !hudPaused && hornHeldCount?.() > 0) try { audio?.unlock?.(); audio?.setHorn?.(true); } catch {} /* r326 فك stale وإصبع كلاكس ضاغط كان صمتا للأبد عكس فك البوز */ if (hudStale !== wasStale134) render(true); return hudStale; }, // r75 قبول/رفض من HUD تبويب قديم لا يكشف راكبًا فوق الحي // confirmDisarm134 انتقال stale يفك التأكيدات ويرسم اللافتات الراجعة، لا setHostStale صامت بلا render
    guardPromoted(key){ if (destroyed) return false; if (key) { lastOfferResolveAt = Date.now(); guardedOfferKey = key; } return true; }, closePhone(){ if (destroyed || !phone.open) return false; disarmConfirms134(); closePhone(phone); try { onToggle?.(!!phone.open); } catch {} render(true); return true; }, /* r291 قفل مباشر للمضيف بدل Escape اصطناعي صار مرفوضًا بحارس isTrusted */ // ترقية من sync/offer: نفس حارس 350ms فدوسة رايحة للسابق لا تقبل المترقّي
    notifyChanged: () => render(true), resetConfirms(){ if (destroyed) return false; confirmSend = null; confirmCancel = null; stripCancel.textContent = 'إلغاء الطلب'; jobCancel.textContent = 'إلغاء الطلب الشغال'; return true; }, refreshHost(){ lastHostKey = null; return render(true); }, // مضيف غيّر محتواه (رد جار) يطلب تحديثًا صريحًا
    destroy() {
      if (destroyed) return; destroyed = true;
      if (phone.open) { closePhone(phone); try { onToggle?.(!!phone.open); } catch {} } // r66 تدمير يبلّغ الحال الفعلي
      try { hornRelease?.(); } catch {} // تدمير يسكّت كلاكسنا بس، لا كلاكس تحكم لمس ممسوك على صوت مشترك
      doc.removeEventListener?.('keydown', onKey);
      try { win.removeEventListener?.('resize', onResize); } catch {}
      if (hornDocRelease) { doc.removeEventListener?.('pointerup', hornDocRelease); doc.removeEventListener?.('pointercancel', hornDocRelease); hornDocRelease = null; } try { if (hornBlur302) { globalThis.removeEventListener?.('blur', hornBlur302); globalThis.removeEventListener?.('pagehide', hornBlur302); doc.removeEventListener?.('freeze', hornBlur302); } if (hornVis302) doc.removeEventListener?.('visibilitychange', hornVis302); } catch {} /* r326 فك مستمعي pagehide/freeze */ hornBlur302 = null; hornVis302 = null; // لا تسريب إغلاق يحتفظ بـaudio/phone
      try { const t = doc.getElementById?.('toast'); if (t) { t.style.top = ''; t.style.left = ''; t.style.right = ''; t.style.maxHeight = ''; } /* capStack121 destroy يمسح سقف ارتفاع التوست المقصوص */ const o = doc.getElementById?.('objective'); if (o) { o.style.visibility = ''; o.style.opacity = ''; o.style.pointerEvents = ''; } const d = doc.getElementById?.('dialogue'); if (d) { d.style.top = ''; d.style.bottom = ''; } const dw116 = doc.getElementById?.('driveWhy'); if (dw116?.style) { dw116.style.top = ''; dw116.style.maxHeight = ''; } /* capStack121 destroy يمسح سقف ارتفاع سبب الوقوف المقصوص */ } catch {} // driveWhyStack116 destroy يستعيد موضع سبب الوقوف الافتراضي لا مقاسًا يتيمًا // r79 destroy يستعيد هدف/حوار المضيف لا توست بس // توست المضيف لا يفضل منزاحًا بموضع مقاس قديم بعدنا
      try { const st74 = doc.documentElement?.style; if (!st74?.getPropertyValue || st74.getPropertyValue('--tp-text') === String(playerSettings.textScale)) st74?.removeProperty?.('--tp-text'); } catch {} // r74 لا متغير يتيم، ولا مسح خط نسخة حية تانية
      btn.remove?.(); panel.remove?.(); touch.remove?.(); banner.remove?.(); strip.remove?.(); navPill.remove?.(); stam.remove?.(); createdStyle?.remove?.();
    },
  };
}
