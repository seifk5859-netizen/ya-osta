// تحكم لمس كامل للموبايل — نواة نقية قابلة لاختبار Node + تركيب DOM رقيق.
// التكامل عند مختار: يستبدل #touch في index.html ويغذي deriveDriveInput في الحلقة.
export const TOUCH_CONTROLS_CSS = `
#touha-drive,#touha-drive *,#touha-steerbar,#touha-steer-hint,#touha-look-hint{box-sizing:border-box}
#touha-drive{position:fixed;z-index:8;left:0;right:0;bottom:calc(12px + env(safe-area-inset-bottom,0px));
 display:flex;justify-content:space-between;align-items:flex-end;direction:ltr;pointer-events:none;
 padding-left:calc(12px + env(safe-area-inset-left,0px));padding-right:calc(12px + env(safe-area-inset-right,0px))}
#touha-drive .td-cluster{display:flex;flex-direction:column;justify-content:flex-end;gap:10px;pointer-events:none}
#touha-drive button{pointer-events:auto}
#touha-drive .td-row{display:flex;gap:10px;flex-wrap:nowrap}
#touha-drive .td-right{align-items:flex-end}
#touha-drive button[hidden]{display:none}
#touha-drive button.td-idle{opacity:1} /* موبايل: أزرار معتمة مقروءة لا شفافة */
#touha-drive.td-disabled button{opacity:.32;filter:grayscale(.75);pointer-events:none} /* معطّل لا يبلع دوسات واجهة المضيف تحته */
#touha-drive button.td-flash{box-shadow:0 0 0 6px #ffd54fcc,0 0 26px #ffb300}
#touha-drive button.td-reject{box-shadow:0 0 0 6px #c62828cc,0 0 22px #e53935}
#touha-drive button.td-pulse{box-shadow:0 0 0 6px #7cb342cc,0 0 26px #7cb342}
@media (prefers-reduced-motion:reduce){#touha-drive button{transition:none!important;animation:none!important}}
#touha-drive button{width:calc(64px*var(--td-scale,1));height:calc(64px*var(--td-scale,1));padding:0;border-radius:50%;border:0;background:#10151a;color:#fff;border:2px solid #ffffff55;
 font-size:24px;cursor:pointer;font-family:inherit;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;position:relative}
#touha-drive button::after{content:'';position:absolute;inset:-3px; /* r194 فجوة 7px وامتداد -5 كان يتداخل 3px فيسرق اللاحق شريط جاره */border-radius:50%} /* منطقة لمس أوسع 10px تملأ فجوة الدواسات: دوسة في الفجوة لا تتحول نظرًا */
@media (max-width:400px){#touha-drive button::after{inset:-4px}}
@media (max-height:420px) and (orientation:portrait){/* r302 عنقود بورتريه قصير كان بمقاس لاندسكيب 64/56 فيدفن العداد والخريطة وقبول العرض ويفيض أفقيًا 363>360 */
 #touha-drive{bottom:calc(8px + env(safe-area-inset-bottom,0px));padding-left:calc(8px + env(safe-area-inset-left,0px));padding-right:calc(8px + env(safe-area-inset-right,0px))}
 #touha-drive button{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px)*48/272));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px)*48/272))}
 #touha-drive button.td-small{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px)*48/272));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px)*48/272))}
 #touha-drive button[data-action=gas]{height:min(calc(56px*var(--td-scale,1)),calc((100vw - 24px)*56/272))}
 #touha-drive button[data-action=brake]{height:min(calc(52px*var(--td-scale,1)),calc((100vw - 24px)*52/272))}
 #touha-drive button[data-action=interact]{width:min(calc(64px*var(--td-scale,1)),calc((100vw - 24px)*64/272))}}
@media (max-width:640px) and (orientation:landscape) and (min-height:421px) and (max-height:560px){/* r302 فجوة 568x425: عنقود مرفوع 116 بأزرار أساس يدفن العداد والخريطة */
 #touha-drive{bottom:calc(8px + env(safe-area-inset-bottom,0px));padding-left:calc(84px + env(safe-area-inset-left,0px));padding-right:calc(80px + env(safe-area-inset-right,0px))}
 #touha-drive button{width:calc(56px*var(--td-scale,1));height:calc(56px*var(--td-scale,1))}
 #touha-drive button.td-small{width:calc(48px*var(--td-scale,1));height:calc(48px*var(--td-scale,1))}
 #touha-drive button[data-action=gas]{height:calc(72px*var(--td-scale,1))}
 #touha-drive button[data-action=brake]{height:calc(64px*var(--td-scale,1))}} /* فجوة 8px هنا: لا تراكب بين جارين */
#touha-drive button.td-small{width:calc(56px*var(--td-scale,1));height:calc(56px*var(--td-scale,1));font-size:20px}
#touha-drive button.td-on{background:#ffb300;color:#1a1200;box-shadow:0 0 0 5px #ffd54f88,0 0 22px #ffb300cc}
#touha-drive button[data-action=gas]{background:#1b5e20}#touha-drive button[data-action=brake]{background:#7f1d1d}
#touha-drive button[data-action=gas].td-on{background:#2e7d32;color:#fff}#touha-drive button[data-action=brake].td-on{background:#c62828;color:#fff} /* مضغوطة: نص أبيض على لون أفتح، لا غامق على غامق */
#touha-drive button small{display:inline-block;margin-top:2px;padding:2px 7px;border-radius:99px;background:#000c;color:#ffe082;font-weight:800;font-size:calc(11px*var(--tp-text,1));line-height:1.25;white-space:nowrap;max-width:118%;overflow:hidden;text-overflow:ellipsis} /* r173 كابشن كبسولة داكنة بكلمة مقروءة تحت كل زر لمس */
#touha-drive button:focus-visible{outline:3px solid #ffd54f;outline-offset:2px;box-shadow:0 0 0 5px #000} /* r224 حلقة تركيز صفراء على سما فاتحة تباينها 1.04:1 */
#touha-drive button.td-on:focus-visible{box-shadow:0 0 0 5px #000}
@media (max-width:640px){#touha-drive{bottom:calc(116px + env(safe-area-inset-bottom,0px))}
 #touha-drive button{width:calc(56px*var(--td-scale,1));height:calc(56px*var(--td-scale,1))}#touha-drive button.td-small{width:calc(48px*var(--td-scale,1));height:calc(48px*var(--td-scale,1))}}
@media (max-height:420px){#touha-drive{bottom:calc(12px + env(safe-area-inset-bottom,0px));padding-left:calc(110px + env(safe-area-inset-left,0px));padding-right:calc(110px + env(safe-area-inset-right,0px))}
 #touha-drive .td-cluster{gap:10px}#touha-drive .td-row{gap:10px} /* فجوة 6 بين دواسات 48 كانت ضيقة على صوبع، والوسط واسع */
 #touha-drive button{width:calc(48px*var(--td-scale,1));height:calc(48px*var(--td-scale,1))}#touha-drive button.td-small{width:calc(48px*var(--td-scale,1));height:calc(48px*var(--td-scale,1))}}
@media (max-width:400px){#touha-drive{padding-left:calc(8px + env(safe-area-inset-left,0px));padding-right:calc(8px + env(safe-area-inset-right,0px))}
 #touha-drive .td-cluster{gap:8px}#touha-drive .td-row{gap:8px}
 #touha-drive button{width:calc(52px*var(--td-scale,1));height:calc(52px*var(--td-scale,1))}#touha-drive button.td-small{width:calc(48px*var(--td-scale,1));height:calc(48px*var(--td-scale,1))}}
#touha-steerbar{position:absolute;left:calc(12px + env(safe-area-inset-left,0px));bottom:calc(100% + 8px);width:calc(128px*var(--td-scale,1) + 10px);height:10px;border-radius:99px;background:#000a;pointer-events:none;visibility:hidden}
#touha-steerbar::after{content:'';position:absolute;left:50%;top:-3px;width:2px;height:16px;background:#fff9;transform:translateX(-50%)}
#touha-steerbar i{position:absolute;top:50%;left:50%;width:18px;height:18px;border-radius:50%;background:#ffb300;transform:translate(-50%,-50%);box-shadow:0 0 0 3px #0008}
#touha-steerbar i.td-center{background:#7cb342}
@media (max-width:640px){#touha-steerbar{left:calc(12px + env(safe-area-inset-left,0px));width:calc(112px*var(--td-scale,1) + 10px)}}
@media (max-height:420px){#touha-steerbar{left:calc(110px + env(safe-area-inset-left,0px));width:calc(96px*var(--td-scale,1) + 10px)}}
@media (max-width:400px){#touha-steerbar{left:calc(8px + env(safe-area-inset-left,0px));width:calc(104px*var(--td-scale,1) + 8px)}}
#touha-steer-hint{position:absolute;left:calc(8px + env(safe-area-inset-left,0px));bottom:calc(100% + 26px);max-width:min(250px,72vw);pointer-events:none;direction:rtl;text-align:center;background:#10151a;color:#fff;border:2px solid #ffffff55;border-radius:99px;padding:7px 13px;font-size:14px;font-weight:700;font-family:system-ui,-apple-system,"Segoe UI","Noto Sans Arabic","Noto Naskh Arabic","Geeza Pro",Tahoma,"Traditional Arabic","Simplified Arabic",Arial,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif;white-space:normal;line-height:1.35;border-radius:18px}
#touha-steer-hint[hidden]{display:none}
#touha-look{position:fixed;inset:0;z-index:7;touch-action:pinch-zoom} /* r214 زوم القرص كان محجوبًا على كامل الشاشة فلا تكبير فوق خط وصول 1.3 */
#phoneBtn,#phone{z-index:9}
#phone{max-height:calc(100dvh - 76px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));overflow:auto;overscroll-behavior:contain} /* لوحة index بلا max-height/overflow وbody مقفول: محتوى الجيران/السكن مقصوص ≥91px في landscape وغير قابل للوصول */
@media (max-width:640px){#dialogue{bottom:calc(256px + (var(--td-scale,1) - 1)*112px + env(safe-area-inset-bottom,0px))}} /* حوار الراكب كان تحت عنقودي اللمس 14-20px فسطره الأخير محجوب */ /* موبايل index القديم .hud z5 كان تحت طبقة النظر z7 فزرّه ولوحته ميتان على اللمس؛ يتحذف لما مختار يرفع .hud أو يركّب الشريحة hideLegacy */
#touha-look-hint{position:fixed;z-index:7;top:calc(176px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);pointer-events:none;direction:rtl;background:#10151a;color:#fff;border:2px solid #ffffff55;border-radius:99px;padding:8px 16px;font-size:15px;font-weight:700;font-family:system-ui,-apple-system,"Segoe UI","Noto Sans Arabic","Noto Naskh Arabic","Geeza Pro",Tahoma,"Traditional Arabic","Simplified Arabic",Arial,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif;white-space:normal;max-width:min(320px,86vw);text-align:center;line-height:1.35;border-radius:18px}
#touha-look-hint[hidden]{display:none}
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{#touha-look-hint{top:calc(196px + env(safe-area-inset-top,0px));left:calc(166px + env(safe-area-inset-left,0px));transform:none;max-width:min(186px,calc(100vw - 174px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)))} /* r252 تلميح نظر كان يخرج 32px بره الشاشة عند320 */body:has(#touha-offer:not([hidden])) #touha-look-hint{display:none}} /* r247 التلميح كان يغطي رقم السرعة 115x58 عند360 */ /* diagColumn115 تلميح النظر نزل 56px مع عمود العرض فلا يحجبه البانر بعد نزوله */
@media (max-height:420px){#touha-drive{padding-right:calc(118px + env(safe-area-inset-right,0px))}} /* خريطة 96 تنتهي قبل 118: حافة العنقود لا تلامسها بفجوة صفر عند 640x360 */
@media (min-width:641px){#touha-drive{padding-left:calc(126px + env(safe-area-inset-left,0px));padding-right:calc(154px + env(safe-area-inset-right,0px))}
 #touha-steerbar{left:calc(126px + env(safe-area-inset-left,0px))}#touha-steer-hint{left:calc(126px + env(safe-area-inset-left,0px))}} /* فوق 640 العداد 104 والخريطة 132 كبار: حشو 110 كان يغطيهما في landscape والتابلت (844x390 بنزين فوق خريطة 36px) */
@media (min-width:401px) and (max-height:420px){#touha-steer-hint{left:calc(110px + env(safe-area-inset-left,0px))}#touha-look-hint{top:calc(64px + env(safe-area-inset-top,0px))}} /* تلميحا landscape لا يتراكبان ولا يزاحان عن العنقود */
@media (max-height:420px){#dialogue{bottom:calc(140px + (var(--td-scale,1) - 1)*96px + env(safe-area-inset-bottom,0px))!important}#touha-look-hint{top:calc(120px + env(safe-area-inset-top,0px))}} /* حوار landscape فوق العنقود لا فوق لوحة العدادات */
@media (min-width:641px) and (max-width:859px){#objective{max-width:calc(100vw - 460px)}}
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{#objective{top:calc(120px + env(safe-area-inset-top,0px));left:calc(10px + env(safe-area-inset-left,0px));transform:none;max-width:min(168px,46vw);white-space:normal;text-align:center}} /* diagTouch114 الهدف نزل 8px: زر اللوج بقى 48px من top64 فينتهي 112، فالفجوة 8px محفوظة لا لمس */
@media (max-width:400px) and (max-height:420px){#touha-drive{padding-left:calc(8px + env(safe-area-inset-left,0px));padding-right:calc(8px + env(safe-area-inset-right,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px))}#touha-drive button{width:calc(48px*var(--td-scale,1));height:calc(48px*var(--td-scale,1))}#touha-steerbar{width:calc(96px*var(--td-scale,1) + 8px)}}
#touha-drive button{flex:none;min-width:0} /* جولة 60: فيض العنقودين كان يضغط الدوائر بيضاويًا تحت 48 (360 مكبّر فيض 2.4، 320 فيض 39.2، 641 بورتريه مكبّر فيض 53.8): سقف على العرض الحقيقي = عنقودان (زرّان كبيران لكلٍّ، الصغير التالت مخفي دائمًا) + حشو + وسط 8، لا قسمة على 4، وبفجوة وسط 8px محفوظة فمنطقتا لمس ::after لا تتداخلان */
@media (max-width:400px){#touha-drive button{width:min(calc(52px*var(--td-scale,1)),calc((100vw - 24px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*52/224));height:min(calc(52px*var(--td-scale,1)),calc((100vw - 24px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*52/224))}#touha-drive button.td-small{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/224));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/224))}#touha-steerbar{width:calc(min(calc(52px*var(--td-scale,1)),calc((100vw - 24px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*52/224))*2 + 8px)}}
@media (max-width:400px) and (max-height:420px){#touha-drive button,#touha-drive button.td-small{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/208));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/208))}#touha-steerbar{width:calc(min(calc(48px*var(--td-scale,1)),calc((100vw - 24px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/208))*2 + 8px)}}
@media (min-width:401px) and (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{#touha-drive button{width:min(calc(56px*var(--td-scale,1)),calc((100vw - 32px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/244));height:min(calc(56px*var(--td-scale,1)),calc((100vw - 32px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/244))}#touha-drive button.td-small{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 32px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/244));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 32px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/244))}#touha-steerbar{width:calc(min(calc(56px*var(--td-scale,1)),calc((100vw - 32px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/244))*2 + 10px)}}
@media (min-width:401px) and (max-width:640px) and (max-height:420px){#touha-drive button,#touha-drive button.td-small{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 236px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/212));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 236px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/212))}#touha-steerbar{width:calc(min(calc(48px*var(--td-scale,1)),calc((100vw - 236px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/212))*2 + 10px)}} /* 480 landscape يركب 48 كاملة بوسط 8: سقف الزر التالت الوهمي كان يصغّر بلا لزوم */
@media (min-width:372px) and (max-width:447px) and (max-height:420px){#touha-drive{padding-left:calc(72px + env(safe-area-inset-left,0px));padding-right:calc(80px + env(safe-area-inset-right,0px))}#touha-drive button,#touha-drive button.td-small{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 160px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/212));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 160px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/212))}#touha-steerbar{left:calc(72px + env(safe-area-inset-left,0px));width:calc(min(calc(48px*var(--td-scale,1)),calc((100vw - 160px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/212))*2 + 10px)}#touha-steer-hint{left:calc(72px + env(safe-area-inset-left,0px))}#speed{width:56px!important;height:56px!important}#speedVal{font-size:18px!important}#minimap{width:64px!important;height:64px!important}} /* تقسيم شاشة 422x390: زر 42 وفجوة 5.5 كانا يكسرا حد 48 ووسط 8؛ عداد/خريطة أصغر والزر كامل */
@media (min-width:641px) and (min-height:421px){#touha-drive button{width:min(calc(64px*var(--td-scale,1)),calc((100vw - 288px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*64/276));height:min(calc(64px*var(--td-scale,1)),calc((100vw - 288px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*64/276))}#touha-drive button.td-small{width:min(calc(56px*var(--td-scale,1)),calc((100vw - 288px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/276));height:min(calc(56px*var(--td-scale,1)),calc((100vw - 288px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/276))}#touha-steerbar{width:calc(min(calc(64px*var(--td-scale,1)),calc((100vw - 288px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*64/276))*2 + 10px)}}
@media (min-width:641px) and (max-height:420px){#touha-drive button,#touha-drive button.td-small{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 288px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/212));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 288px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/212))}#touha-steerbar{width:calc(min(calc(48px*var(--td-scale,1)),calc((100vw - 288px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/212))*2 + 10px)}} /* نوتش landscape safe 47+47 كان يفيض 75px عند 641 مكبّرًا */ /* هدف المهمة كان مدفونًا بين زر الموبايل ولوحة #top عند 360؛ جسر مؤقت يتحذف لما مختار يصلح HUD أو يركّب الشريحة */@media (max-width:371px) and (max-height:420px){#speed{width:56px!important;height:56px!important;bottom:calc(120px + (var(--td-scale,1) - 1)*96px + env(safe-area-inset-bottom,0px))!important}#speedVal{font-size:18px!important}#minimap{width:64px!important;height:64px!important;bottom:calc(120px + (var(--td-scale,1) - 1)*96px + env(safe-area-inset-bottom,0px))!important}} /* عنقودان كانا يدفنان العداد والخريطة بالكامل عند 400 فأقل */
@media (min-width:401px) and (max-width:469px) and (max-height:420px){#touha-drive button::after{inset:-4px}} /* r70 تقسيم 401-447 نوتش/تكبير لا ينزل هدف اللمس تحت 48 */
@media (min-width:372px) and (max-width:400px) and (max-height:420px){#touha-steerbar{width:calc(min(calc(48px*var(--td-scale,1)),calc((100vw - 160px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/212))*2 + 18px)}} /* شريط توجيه لا يقص المؤشر عند الطرف */
#touha-drive:not(.td-manual) .td-manual-row{display:none} /* r72 صف مانويل فارغ في أوتوماتيك/رجلين كان يزحزح شريط التوجيه 8px فجوة زائدة */
#touha-drive.td-manual #touha-steerbar{bottom:calc(100% - 58px*var(--td-scale,1))} /* r72 الشريط فوق عنقود التوجيه (صفان) لا فوق جذر صار 3 صفوف بالمانويل: كان يطفو 66px */
#touha-drive.td-manual #touha-steer-hint{bottom:calc(100% - 40px*var(--td-scale,1))}
@media (max-width:640px){body:has(#touha-drive.td-manual) #dialogue{bottom:calc(314px + (var(--td-scale,1) - 1)*170px + env(safe-area-inset-bottom,0px))}} /* r72 حوار لا يبتلع صف الغيار في المانويل بورتريه */
@media (max-height:420px){body:has(#touha-drive.td-manual) #dialogue{bottom:calc(198px + (var(--td-scale,1) - 1)*154px + env(safe-area-inset-bottom,0px))!important}} /* r72 ولا في landscape: كان يغطي 36 من 48px */
@media (max-height:420px) and (max-width:640px) and (orientation:landscape){#touha-drive.td-manual{padding-left:calc(72px + env(safe-area-inset-left,0px));padding-right:calc(80px + env(safe-area-inset-right,0px))}body:has(#touha-drive.td-manual) #speed{width:56px!important;height:56px!important}body:has(#touha-drive.td-manual) #speedVal{font-size:18px!important}body:has(#touha-drive.td-manual) #minimap{width:64px!important;height:64px!important}#touha-drive.td-manual button,#touha-drive.td-manual button.td-small{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 160px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/278));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 160px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*48/278))}#touha-drive.td-manual #touha-steerbar{left:calc(72px + env(safe-area-inset-left,0px))}} /* r72 مانويل landscape ضيق: عنقود أيمن 3 أزرار (164) + أيسر 106 + وسط 8 = 278، حشو العداد/الخريطة الكامل كان يراكب الفرامل فوق يمين 18-22px؛ تحت 430 الزر ينزل عن 48 قسرًا بدل التراكب (معلن) */
@media (max-height:420px) and (max-width:447px) and (orientation:landscape){#touha-drive.td-manual{padding-left:calc(64px + env(safe-area-inset-left,0px));padding-right:calc(8px + env(safe-area-inset-right,0px))}#touha-drive.td-manual .td-cluster,#touha-drive.td-manual .td-row{gap:8px}body:has(#touha-drive.td-manual) #speed{width:48px!important;height:48px!important}body:has(#touha-drive.td-manual) #minimap{display:none!important}#touha-drive.td-manual button,#touha-drive.td-manual button.td-small{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 104px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))/5));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 104px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))/5))}#touha-drive.td-manual #touha-steerbar{left:calc(64px + env(safe-area-inset-left,0px));width:calc(min(calc(48px*var(--td-scale,1)),calc((100vw - 104px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))/5))*2 + 8px);bottom:calc(min(calc(48px*var(--td-scale,1)),calc((100vw - 104px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))/5))*2 + 8px)}#touha-drive.td-manual #touha-steer-hint{left:calc(64px + env(safe-area-inset-left,0px))}} /* r83 مانويل landscape ضيق: مينيماب تتنازل والعداد يصغر فالزر 48 كاملة من عرض344 (كان 34.5 عند360 ولمسه تحت48 لحد392)؛ تحت344 الشكل أصغر ولمسه فوق48 لحد304 معلن */
@media (min-width:641px) and (min-height:421px){#touha-drive.td-manual button{width:min(calc(64px*var(--td-scale,1)),calc((100vw - 318px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*64/296));height:min(calc(64px*var(--td-scale,1)),calc((100vw - 318px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*64/296))}#touha-drive.td-manual button.td-small{width:min(calc(56px*var(--td-scale,1)),calc((100vw - 318px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/296));height:min(calc(56px*var(--td-scale,1)),calc((100vw - 318px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/296))}body:has(#touha-drive.td-manual) #dialogue{bottom:calc(214px + (var(--td-scale,1) - 1)*170px + env(safe-area-inset-bottom,0px))}} /* r84 مانويل بورتريه >640 مكبّر: سقف أوتوماتيك كان يفيض 47px ويغطي الحوار صف الغيار */
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{#touha-drive.td-manual button{width:min(calc(64px*var(--td-scale,1)),calc((100vw - 32px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*64/342));height:min(calc(64px*var(--td-scale,1)),calc((100vw - 32px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*64/342))}#touha-drive.td-manual button.td-small{width:min(calc(56px*var(--td-scale,1)),calc((100vw - 32px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/342));height:min(calc(56px*var(--td-scale,1)),calc((100vw - 32px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/342))}} /* r178 مانويل بورتريه كبر مع r175 أخيرًا: 64/56 بسقف عرض يمنع الفيض، كان 56/48 */
@media (hover:hover) and (pointer:fine){#touha-drive{opacity:.8;transition:opacity .25s} /* r252 خفتان .6 كان تباين كابشن 3.17:1 تحت 4.5 */#touha-drive:hover,#touha-drive:focus-within{opacity:1}#touha-drive .td-cluster{pointer-events:none}#touha-drive button{pointer-events:auto}#touha-drive.td-disabled button{pointer-events:none} /* r162 أول دوسة ماوس على البنزين كانت تقع على العنقود/طبقة النظر لأن الزر نفسه pointer-events:none لحد hover */} /* mouseCluster127 رفاعي r123 خفى العنقود opacity:0+pointer-events:none فلا hover يوصله أصلًا ولاعب ماوس فقط ديسكتوب ما يدوسش؛ دلوقتي خفتان .22 مكتشف، hover على العنقود الجانبي أو Tab يرجّعه كاملًا والأزرار لا تبلع دوسات إلا وهي ظاهرة، والمعطّل لا يبلع نظرًا */@media (hover:hover) and (pointer:fine) and (any-pointer:coarse){#touha-drive .td-cluster{pointer-events:none}#touha-drive button{pointer-events:auto}#touha-drive.td-disabled button{pointer-events:none}} /* r149 جهاز هجين: أول دوسة لمس لا تموت */@media (hover:hover) and (pointer:fine) and (prefers-reduced-motion:reduce){#touha-drive{transition:none}} /* mouseCluster127 ظهور العنقود بلا تلاشي لمن طلب تقليل حركة */ /* ديسكتوب كيبورد/ماوس: بلا عنقود لمس، يظهر عند تركيز Tab فقط */ /* r88 ديسكتوب ماوس (ازدحام HUD seq548): عنقود اللمس يخفت ولا يختفي — دوسة ماوس وTab يرجعاه كاملًا، واللمس الخشن بلا تغيير، والمعطّل يفضل باهتًا */
#touha-drive:not(.td-signal) .td-signal-row{display:none} /* صف غماز في السواقة بس: على الرجلين يختفي بفجوته فلا إزاحة مشي */
#touha-drive button[data-action=signalLeft].td-on,#touha-drive button[data-action=signalRight].td-on{animation:td-signal-blink .667s steps(1,end) infinite} /* زر الغماز يومض 1.5Hz زي اللمبة بره، CSS بس بلا JS كل فريم؛ تقليل الحركة فوق يوقفه */
@keyframes td-signal-blink{50%{background:#10151a;color:#ffb300;box-shadow:0 0 0 5px #ffb30055}}
#touha-drive.td-signal #touha-steerbar{bottom:calc(100% + 8px)} /* صف الغماز شغل فراغ المانويل اللي كان الشريط فيه: الشريط فوق العنقود كله */
#touha-drive.td-signal #touha-steer-hint{bottom:calc(100% + 26px)}
@media (max-width:640px){body:has(#touha-drive.td-signal) #dialogue{bottom:calc(314px + (var(--td-scale,1) - 1)*170px + env(safe-area-inset-bottom,0px))}} /* عنقود أيسر 3 صفوف في السواقة: حوار فوقه زي المانويل بالظبط */
@media (max-height:420px){body:has(#touha-drive.td-signal) #dialogue{bottom:calc(198px + (var(--td-scale,1) - 1)*154px + env(safe-area-inset-bottom,0px))!important}}
@media (min-width:641px){body:has(#touha-drive.td-signal) #dialogue{bottom:calc(234px + (var(--td-scale,1) - 1)*170px + env(safe-area-inset-bottom,0px))}} /* +20 عن المانويل: شريط التوجيه صار فوق العنقود لا في فراغه */
/* r170 seq874: أزرار موبايل أكبر وأوضح — دواسات ملونة بإطار أبيض وكابشن مقروء */
#touha-drive button{border:3px solid #ffffffcc;box-shadow:0 8px 20px #000a,inset 0 2px 0 #fff6;font-weight:800}
#touha-drive button[data-action=gas]{background:linear-gradient(180deg,#43a047,#1b5e20)}
#touha-drive button[data-action=brake]{background:linear-gradient(180deg,#e53935,#7f1d1d)}
#touha-drive button small{font-size:calc(12px*var(--tp-text,1));font-weight:800}
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{#touha-drive button{width:min(calc(68px*var(--td-scale,1)),calc((100vw - 32px)*68/292));height:min(calc(68px*var(--td-scale,1)),calc((100vw - 32px)*68/292))}#touha-drive button.td-small{width:min(calc(56px*var(--td-scale,1)),calc((100vw - 32px)*56/292));height:min(calc(56px*var(--td-scale,1)),calc((100vw - 32px)*56/292))}} /* r175 سقف عرض: مقاس r170 الثابت كان يفيض أفقيًا في الشاشات الضيقة والمكبّرة */
@media (min-width:641px) and (min-height:421px){#touha-drive button{width:min(calc(76px*var(--td-scale,1)),calc((100vw - 288px)*76/328));height:min(calc(76px*var(--td-scale,1)),calc((100vw - 288px)*76/328))}#touha-drive button.td-small{width:min(calc(64px*var(--td-scale,1)),calc((100vw - 288px)*64/328));height:min(calc(64px*var(--td-scale,1)),calc((100vw - 288px)*64/328))}} /* r175 */
/* seq874 أزرار إبهام: أساسية 68 وثانوية 56، زجاجي شفاف ملوّن بالوظيفة لا دوائر معتمة
   واحدة الشكل، كابشن عربي مقروء 11.5px، ومضغوط مصمت منكمش بحلقة. تجاوزات لاحقة
   فوق سقوف الأمان القديمة مع بقائها في الملف لاختباراتها. */
#touha-drive button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;
 background:rgba(8,15,22,.52);border:2px solid rgba(255,255,255,.55);color:#fff;
 box-shadow:0 4px 14px rgba(0,0,0,.4);text-shadow:0 1px 2px #000;font-size:24px;line-height:1;overflow:visible; /* r184 overflow:hidden كان يقص منطقة اللمس الموسعة ::after كلها */
 transition:transform .08s ease,background .08s ease}
#touha-drive button small{font-size:calc(11.5px*var(--tp-text,1));font-weight:700;line-height:1.15;white-space:normal;text-align:center;flex:none;margin-top:2px}
#touha-drive button[data-action=gas]{background:rgba(27,94,32,.55);border-color:#43a047;border-radius:20px}
#touha-drive button[data-action=brake]{background:rgba(127,29,29,.55);border-color:#ef5350;border-radius:20px}
#touha-drive button[data-action=left],#touha-drive button[data-action=right]{background:rgba(21,101,192,.45);border-color:#64b5f6}
#touha-drive button[data-action=horn]{background:rgba(255,179,0,.38);border-color:#ffd54f;color:#ffe082}
#touha-drive button[data-action=signalLeft],#touha-drive button[data-action=signalRight]{background:rgba(255,179,0,.30);border-color:#ffb300;color:#ffe082}
#touha-drive button[data-action=handbrake]{background:rgba(106,27,154,.45);border-color:#ba68c8}
#touha-drive button[data-action=interact]{background:rgba(0,131,143,.5);border-color:#4dd0e1;border-radius:28px}
#touha-drive button[data-action=run]{background:rgba(0,105,92,.5);border-color:#4db6ac}
#touha-drive button.td-idle{opacity:.45;border-style:dashed}
@media (max-width:640px) and (orientation:landscape) and (min-height:421px) and (max-height:560px){/* r332 قاعدة 568 كانت ميتة بالكاسكيد: قاعدة max-width640 اللاحقة ترفع العنقود bottom116 وقاعدة الأساس تعيد الأزرار 68/88 فالعنقودان يركبان اللوحة والبانر والمثبت والعداد */
 #touha-drive{bottom:calc(8px + env(safe-area-inset-bottom,0px));padding-left:calc(84px + env(safe-area-inset-left,0px));padding-right:calc(80px + env(safe-area-inset-right,0px))}
 #touha-drive button{width:calc(56px*var(--td-scale,1));height:calc(56px*var(--td-scale,1))}
 #touha-drive button.td-small{width:calc(48px*var(--td-scale,1));height:calc(48px*var(--td-scale,1))}
 #touha-drive button[data-action=gas]{height:calc(72px*var(--td-scale,1))}
 #touha-drive button[data-action=brake]{height:calc(64px*var(--td-scale,1))}}
@media (min-width:641px) and (max-width:899px){#touha-drive{padding-left:calc(146px + env(safe-area-inset-left,0px))}} /* r332 عداد تابلت 124px ينتهي 138 وحشو العنقود 126 كان يركبه 12px */
#touha-drive button.td-on{transform:scale(.94);background:#ffb300;color:#1a1200;text-shadow:none;box-shadow:0 0 0 3px #ffd54f,0 0 18px rgba(255,179,0,.8)}
#touha-drive button[data-action=gas].td-on{background:#2e7d32;color:#fff;box-shadow:0 0 0 3px #a5d6a7,0 0 18px rgba(46,125,50,.9)}
#touha-drive button[data-action=brake].td-on{background:#c62828;color:#fff;box-shadow:0 0 0 3px #ffcdd2,0 0 18px rgba(198,40,40,.9)}
#touha-drive button[data-action=left].td-on,#touha-drive button[data-action=right].td-on{background:#1565c0;color:#fff;box-shadow:0 0 0 3px #ffd54f,0 0 18px rgba(21,101,192,.9)}
@keyframes td-signal-blink{50%{background:rgba(255,179,0,.25);color:#ffd54f;box-shadow:0 0 0 5px rgba(255,179,0,.35)}}
/* أحجام: أساسية 68×68 (دواسات أطول)، ثانوية 56×56، تفاعل حبة 84×56 */
#touha-drive button{width:calc(68px*var(--td-scale,1));height:calc(68px*var(--td-scale,1))}
#touha-drive button.td-small{width:calc(56px*var(--td-scale,1));height:calc(56px*var(--td-scale,1));font-size:22px}
#touha-drive button[data-action=gas]{height:calc(88px*var(--td-scale,1))}
#touha-drive button[data-action=brake]{height:calc(76px*var(--td-scale,1))}
#touha-drive button[data-action=interact]{width:calc(84px*var(--td-scale,1))}
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{
 #touha-drive{bottom:calc(104px + env(safe-area-inset-bottom,0px));padding-left:calc(10px + env(safe-area-inset-left,0px));padding-right:calc(10px + env(safe-area-inset-right,0px))}
 #touha-drive .td-cluster{gap:8px}#touha-drive .td-row{gap:8px}
 #touha-drive button{width:min(calc(68px*var(--td-scale,1)),calc((100vw - 40px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*68/288));height:min(calc(68px*var(--td-scale,1)),calc((100vw - 40px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*68/288))}
 #touha-drive button.td-small{width:min(calc(56px*var(--td-scale,1)),calc((100vw - 40px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/288));height:min(calc(56px*var(--td-scale,1)),calc((100vw - 40px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/288))}
 #touha-drive button[data-action=gas]{height:min(calc(88px*var(--td-scale,1)),calc((100vw - 40px)*88/288))}
 #touha-drive button[data-action=brake]{height:min(calc(76px*var(--td-scale,1)),calc((100vw - 40px)*76/288))}
 #touha-drive button[data-action=interact]{width:min(calc(84px*var(--td-scale,1)),calc((100vw - 40px)*84/288))}
 #minimap{bottom:calc(145px + (var(--td-scale,1) - 1)*144px + env(safe-area-inset-bottom,0px))} /* r188 تكبير الأزرار كان يدفن 45% من الخريطة تحت العنقود عند مقياس 1.3؛ الخريطة تتحرك مع المقياس */
 body:has(#touha-drive.td-manual) #minimap{bottom:calc(206px + (var(--td-scale,1) - 1)*200px + env(safe-area-inset-bottom,0px))} /* r188 مانويل: معامل 33 كان ناقصًا فيدفن 31px */
 body:has(#touha-drive) #dialogue{bottom:calc(330px + (var(--td-scale,1) - 1)*140px + env(safe-area-inset-bottom,0px))}
}
@media (max-height:420px){
 #touha-drive{bottom:calc(10px + env(safe-area-inset-bottom,0px));padding-left:calc(76px + env(safe-area-inset-left,0px));padding-right:calc(76px + env(safe-area-inset-right,0px))}
 #touha-drive .td-cluster{gap:8px}#touha-drive .td-row{gap:8px}
 #touha-drive button{width:min(calc(64px*var(--td-scale,1)),calc((100vw - 24px)*64/272));height:min(calc(64px*var(--td-scale,1)),calc((100vw - 24px)*64/272))}
 #touha-drive button.td-small{width:min(calc(56px*var(--td-scale,1)),calc((100vw - 24px)*56/272));height:min(calc(56px*var(--td-scale,1)),calc((100vw - 24px)*56/272))}
 #touha-drive button[data-action=gas]{height:min(calc(80px*var(--td-scale,1)),calc((100vw - 24px)*80/272))}
 #touha-drive button[data-action=brake]{height:min(calc(70px*var(--td-scale,1)),calc((100vw - 24px)*70/272))}
 #touha-drive button[data-action=interact]{width:min(calc(84px*var(--td-scale,1)),calc((100vw - 24px)*84/272))}
}
@media (max-height:420px) and (max-width:560px){
 #touha-drive{padding-left:calc(8px + env(safe-area-inset-left,0px));padding-right:calc(8px + env(safe-area-inset-right,0px))}
}
@media (max-height:420px) and (orientation:landscape){
 /* r187 عنقودا اللاندسكيب كانا يدفنان العداد والخريطة (حجز 76/8 قدام HUD ينتهي 84/80)؛ حجز 92/88 بفجوة 8 وسقف زر من الباقي */
 #touha-drive{padding-left:calc(92px + env(safe-area-inset-left,0px));padding-right:calc(88px + env(safe-area-inset-right,0px));--td-avail:max(0px,calc(100vw - 204px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)))}
 #touha-steerbar,#touha-drive:not(.td-manual) #touha-steer-hint{left:calc(92px + env(safe-area-inset-left,0px))}
 #speed{width:76px!important;bottom:calc(8px + env(safe-area-inset-bottom,0px))!important}
 #minimap{width:72px!important;height:72px!important;bottom:calc(8px + env(safe-area-inset-bottom,0px))!important}
 #touha-drive button{width:min(calc(64px*var(--td-scale,1)),calc(var(--td-avail)*64/268));height:min(calc(64px*var(--td-scale,1)),calc(var(--td-avail)*64/268))}
 #touha-drive button.td-small{width:min(calc(56px*var(--td-scale,1)),calc(var(--td-avail)*56/268));height:min(calc(56px*var(--td-scale,1)),calc(var(--td-avail)*56/268))}
 #touha-drive button[data-action=gas]{height:min(calc(80px*var(--td-scale,1)),calc(var(--td-avail)*80/268))}
 #touha-drive button[data-action=brake]{height:min(calc(70px*var(--td-scale,1)),calc(var(--td-avail)*70/268))}
 #touha-drive button[data-action=interact]{width:min(calc(84px*var(--td-scale,1)),calc(var(--td-avail)*84/268))}
}
@media (max-height:420px) and (orientation:landscape) and (max-width:447px){
 #touha-drive{padding-left:calc(76px + env(safe-area-inset-left,0px));padding-right:calc(80px + env(safe-area-inset-right,0px));--td-avail:max(0px,calc(100vw - 180px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)))}
 #touha-steerbar,#touha-drive:not(.td-manual) #touha-steer-hint{left:calc(76px + env(safe-area-inset-left,0px))}
 #speed{width:60px!important}
 #minimap{width:64px!important;height:64px!important}
}

/* r181: أزرار إبهام مصمتة تُقرأ في الشمس — لا زجاج شفاف باهت (حكم سيف: الحجم/الشكل
   غلط). نفس الهندسة والسقوف القديمة حرفيًا (لا تداخل جديد بورتريه/لاندسكيب)،
   لكن جسم مصمت بحد 3px وشفّة سفلية 6px تنضغط عند الدوس، وشكل بالوظيفة:
   دواسات مضلّعة، مجاديف توجيه عريضة، وكلاكس/غماز كهرماني مصمت. الكابشن شريط
   أسود بعرض الزر بخط أكبر بدل كبسولة صغيرة عائمة. */
#touha-drive button{border:3px solid rgba(255,255,255,.85);border-radius:18px;opacity:1;
 background:linear-gradient(180deg,#37474f,#10151a);color:#fff;font-size:27px;
 box-shadow:0 6px 0 rgba(0,0,0,.8),0 12px 22px rgba(0,0,0,.55),inset 0 2px 0 rgba(255,255,255,.45)}
#touha-drive button.td-small{font-size:23px;border-radius:16px}
#touha-drive button small{width:calc(100% - 4px);max-width:calc(100% - 4px);margin-top:3px;padding:2px 1px;
 background:rgba(0,0,0,.85);color:#fff;border-radius:8px;font-size:calc(12.5px*var(--tp-text,1));
 font-weight:800;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#touha-drive button.td-small small{font-size:calc(11px*var(--tp-text,1))}
#touha-drive button[data-action=interact] small,#touha-drive button[data-action=brake] small{white-space:normal} /* فرامل/رجوع سطرين كاملين على الدواسة الطويلة لا ellipsis */
#touha-drive button[data-action=gas]{border-color:#a5d6a7;border-radius:16px 16px 24px 24px;
 background:repeating-linear-gradient(0deg,transparent 0 10px,rgba(0,0,0,.28) 10px 13px),linear-gradient(180deg,#43a047,#1b5e20)}
#touha-drive button[data-action=brake]{border-color:#ffcdd2;border-radius:16px 16px 24px 24px;
 background:repeating-linear-gradient(0deg,transparent 0 10px,rgba(0,0,0,.28) 10px 13px),linear-gradient(180deg,#e53935,#7f1d1d)}
#touha-drive button[data-action=left],#touha-drive button[data-action=right]{border-color:#bbdefb;border-radius:24px;
 background:linear-gradient(180deg,#1e88e5,#0d47a1);font-size:30px}
#touha-drive button[data-action=horn]{border-color:#fff8e1;background:linear-gradient(180deg,#ffd54f,#ff8f00);color:#26160a}
#touha-drive button[data-action=signalLeft],#touha-drive button[data-action=signalRight]{border-color:#ffd54f;
 background:linear-gradient(180deg,#8d6e00,#4e3800);color:#ffe082;font-size:26px}
#touha-drive button[data-action=handbrake]{border-color:#e1bee7;background:linear-gradient(180deg,#8e24aa,#4a148c)}
#touha-drive button[data-action=interact]{border-color:#b2ebf2;border-radius:28px;background:linear-gradient(180deg,#00838f,#006064)}
#touha-drive button[data-action=run]{border-color:#b2dfdb;background:linear-gradient(180deg,#00897b,#004d40)}
#touha-drive button[data-action=camera],#touha-drive button[data-action=gearUp],
#touha-drive button[data-action=gearDown],#touha-drive button[data-action=clutch]{border-color:#cfd8dc}
#touha-drive button.td-idle{opacity:.92;border-style:solid;filter:saturate(.5)}
#touha-drive button.td-on{transform:translateY(4px) scale(.96);
 box-shadow:0 2px 0 rgba(0,0,0,.8),0 0 0 3px #ffd54f,0 0 20px rgba(255,179,0,.85)}
#touha-drive button[data-action=gas].td-on{background:linear-gradient(180deg,#43a047,#2e7d32);color:#fff}
#touha-drive button[data-action=brake].td-on{background:linear-gradient(180deg,#ef5350,#c62828);color:#fff}
#touha-drive button[data-action=left].td-on,#touha-drive button[data-action=right].td-on{background:linear-gradient(180deg,#1e88e5,#1565c0);color:#fff}
@keyframes td-signal-blink{50%{background:linear-gradient(180deg,#ffd54f,#ff8f00);color:#26160a;box-shadow:0 2px 0 rgba(0,0,0,.8),0 0 0 4px rgba(255,213,79,.7)}}
#touha-steerbar{height:12px;border:2px solid rgba(255,255,255,.55)}
#touha-steerbar i{width:22px;height:22px;border:3px solid #10151a}

/* r187: أزرار إبهام بشكل الوظيفة لا مربعات متشابهة (حكم سيف: الحجم/الشكل غلط).
   صفر تغيير في أي عرض/ارتفاع/سقف أمان فوق — الشكل واللون والكابشن بس، فمناطق
   اللمس والتداخلات المحسوبة قبل كده ثابتة حرفيًا. العنقودان لوحتان زجاجيتان
   بهامش سالب يعوّض الحشو فمواضع الأزرار نفسها لا تتحرك مللي. */
@media (pointer:coarse) and (min-height:421px) and (orientation:portrait) /* r337 لوح زجاجي كان يطبق لاندسكيب رغم تعليقه بورتريه */{#touha-drive .td-cluster{background:rgba(6,20,32,.55);
 border:2px solid rgba(255,213,79,.45);border-radius:28px;padding:9px;margin:-9px;
 box-shadow:0 14px 34px rgba(0,0,0,.5)}} /* بورتريه لمس بس: لاندسكيب/ديسكتوب اللوحة كانت هتغطي حافة العداد وبوابة الفتيس */
#touha-drive button{border-width:3px}
#touha-drive button small{font-size:calc(13px*var(--tp-text,1));border-radius:9px;padding:3px 1px}
#touha-drive button.td-small small{font-size:calc(11.5px*var(--tp-text,1))}
#touha-drive button[data-action=gas]{border-radius:20px 20px 32px 32px;font-size:31px;
 box-shadow:0 7px 0 rgba(0,0,0,.8),0 14px 26px rgba(0,0,0,.55),inset 0 0 0 3px rgba(255,255,255,.28)}
#touha-drive button[data-action=brake]{border-radius:20px 20px 32px 32px;font-size:29px;
 box-shadow:0 7px 0 rgba(0,0,0,.8),0 14px 26px rgba(0,0,0,.55),inset 0 0 0 3px rgba(255,255,255,.28)}
#touha-drive button[data-action=left]{border-radius:38px 16px 16px 38px;font-size:32px}
#touha-drive button[data-action=right]{border-radius:16px 38px 38px 16px;font-size:32px}
#touha-drive button[data-action=horn]{border-radius:50%;font-size:25px}
#touha-drive button[data-action=signalLeft]{border-radius:26px 12px 12px 26px}
#touha-drive button[data-action=signalRight]{border-radius:12px 26px 26px 12px}
#touha-drive button[data-action=gearUp],#touha-drive button[data-action=gearDown]{
 border-color:#ffd54f;border-radius:16px;font-size:31px;color:#ffe082;
 background:linear-gradient(180deg,#4e3800,#26160a)}
#touha-drive button[data-action=gearUp] small,#touha-drive button[data-action=gearDown] small{
 background:#ffb300;color:#26160a}
#touha-drive button[data-action=handbrake]{border-radius:24px 24px 14px 14px}
#touha-drive button[data-action=interact]{border-radius:34px;font-size:27px}
#touha-drive button.td-on{transform:translateY(5px) scale(.95);
 box-shadow:0 2px 0 rgba(0,0,0,.8),0 0 0 4px #fff,0 0 24px rgba(255,179,0,.95)}

/* r190 seq938: أزرار لمس مضغوطة — قبل بورتريه: أساسي68/صغير56/بنزين88/تفاعل84
   وعنقود يمين212 + شمال144 + حشو20 = 376 > عرض360 (تداخل حرفي) والعنقودان
   مرفوعان104 من تحت فالطارة والعداد والخريطة فوقهم. بعد: أساسي56/صغير48
   (حد لمس48 محفوظ عند360/390)/بنزين70/فرامل62/تفاعل64، شمال119+يمين174+
   حشو16=309 ووسط51 فاضي عند360، والعنقودان لاصقان تحت (10) فالوسط يفضى.
   لاندسكيب: أساسي50/صغير48/بنزين62 بدل64/56/80. تكبير اللاعب --td-scale
   يفضل بسقف عرض يمنع الفيض. ديسكتوب بلا تغيير. */
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{
 #touha-drive{bottom:calc(10px + env(safe-area-inset-bottom,0px));padding-left:calc(8px + env(safe-area-inset-left,0px));padding-right:calc(8px + env(safe-area-inset-right,0px));--td-main:min(calc(56px*var(--td-scale,1)),calc((100vw - 16px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/320))}
 #touha-drive .td-cluster{gap:7px}#touha-drive .td-row{gap:7px}
 #touha-drive button{width:var(--td-main);height:var(--td-main);font-size:22px;border-radius:16px}
 #touha-drive button.td-small{width:calc(var(--td-main)*48/56);height:calc(var(--td-main)*48/56);font-size:19px;border-radius:14px}
 #touha-drive button[data-action=gas]{height:calc(var(--td-main)*70/56);font-size:25px}
 #touha-drive button[data-action=brake]{height:calc(var(--td-main)*62/56);font-size:23px}
 #touha-drive button[data-action=interact]{width:calc(var(--td-main)*64/56);font-size:22px}
 #touha-drive button[data-action=left],#touha-drive button[data-action=right]{font-size:24px}
 #touha-drive button small{font-size:calc(10.5px*var(--tp-text,1));padding:1px 1px;margin-top:1px}
 #touha-drive button.td-small small{font-size:calc(10px*var(--tp-text,1))}
 #touha-drive .td-cluster{padding:0;margin:0;background:none;border:0;box-shadow:none}
 #touha-steerbar{left:calc(8px + env(safe-area-inset-left,0px));width:calc(var(--td-main)*2 + 7px)}
 #touha-steer-hint{left:calc(8px + env(safe-area-inset-left,0px));bottom:calc(100% + 22px);font-size:13px;padding:5px 10px}
 body:has(#touha-drive) #dialogue{bottom:calc(262px + env(safe-area-inset-bottom,0px))}
}
@media (max-height:420px) and (orientation:landscape){
 #touha-drive{bottom:calc(8px + env(safe-area-inset-bottom,0px));padding-left:calc(84px + env(safe-area-inset-left,0px));padding-right:calc(80px + env(safe-area-inset-right,0px));--td-main:min(calc(50px*var(--td-scale,1)),calc((100vw - 180px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*50/320))}
 #touha-drive .td-cluster{gap:7px}#touha-drive .td-row{gap:7px}
 #touha-drive button{width:var(--td-main);height:var(--td-main);font-size:21px;border-radius:15px}
 #touha-drive button.td-small{width:calc(var(--td-main)*48/50);height:calc(var(--td-main)*48/50);font-size:19px;border-radius:14px}
 #touha-drive button[data-action=gas]{height:calc(var(--td-main)*62/50);font-size:24px}
 #touha-drive button[data-action=brake]{height:calc(var(--td-main)*56/50);font-size:22px}
 #touha-drive button[data-action=interact]{width:calc(var(--td-main)*64/50);font-size:21px}
 #touha-drive button[data-action=left],#touha-drive button[data-action=right]{font-size:23px}
 #touha-drive button small{font-size:calc(10.5px*var(--tp-text,1));padding:1px 1px;margin-top:1px}
 #touha-drive button.td-small small{font-size:calc(10px*var(--tp-text,1))}
 #touha-steerbar{left:calc(84px + env(safe-area-inset-left,0px));width:calc(var(--td-main)*2 + 7px)}
 #touha-steer-hint{left:calc(84px + env(safe-area-inset-left,0px));font-size:13px;padding:5px 10px}
 body:has(#touha-drive) #dialogue{bottom:calc(128px + env(safe-area-inset-bottom,0px))!important}
}

/* r194 أزرار موبايل بحجم وشكل الوظيفة — حكم سيف: الحجم/الشكل غير مناسب
   والكابشنات مقصوصة («غماز شمال» تظهر «…از شمال»). بورتريه: أساسي60/صغير52/
   بنزين78/فرامل68/تفاعل68 — شمال127+يمين186+حشو16=329 ووسط31 فاضي عند360
   (61 عند390)، وكل زر فوق حد لمس48. لاندسكيب: أساسي54/صغير48/بنزين68 —
   حشو84+شمال115+يمين178+حشو80=457 من640. الكابشن أعرض من الزر بـ4px
   (داخل فجوة7) فلا قص ولا تراكب. لوحة زجاجية خلف عنقودي البورتريه بهامش
   سالب يعوّض الحشو فمواضع الأزرار ثابتة، والعداد/الخريطة مرفوعان فوقها. */
#touha-drive button small{width:calc(100% + 4px);max-width:none;margin-inline:-2px}
#touha-drive button[data-action=signalLeft] small,#touha-drive button[data-action=signalRight] small{white-space:normal;line-height:1.1}
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{
 #touha-drive{bottom:calc(10px + env(safe-area-inset-bottom,0px));padding-left:calc(8px + env(safe-area-inset-left,0px));padding-right:calc(8px + env(safe-area-inset-right,0px));--td-main:min(calc(60px*var(--td-scale,1)),calc((100vw - 16px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*60/344))}
 #touha-drive .td-cluster{gap:7px;padding:5px;margin:-7px; /* r342 لوح زجاجي كان يفيض بره الشاشة ويركب العداد/المينيماب */background:rgba(6,20,32,.52);border:2px solid rgba(255,213,79,.40);border-radius:28px;box-shadow:0 14px 34px rgba(0,0,0,.5)}
 #touha-drive .td-row{gap:7px}
 #touha-drive button{width:var(--td-main);height:var(--td-main);font-size:26px;border-radius:18px}
 #touha-drive button.td-small{width:calc(var(--td-main)*52/60);height:calc(var(--td-main)*52/60);font-size:22px;border-radius:16px}
 #touha-drive button[data-action=gas]{height:calc(var(--td-main)*78/60);font-size:29px;border-radius:20px 20px 30px 30px}
 #touha-drive button[data-action=brake]{height:calc(var(--td-main)*68/60);font-size:26px;border-radius:20px 20px 30px 30px}
 #touha-drive button[data-action=interact]{width:calc(var(--td-main)*68/60);font-size:25px}
 #touha-drive button[data-action=left]{border-radius:34px 16px 16px 34px;font-size:28px}
 #touha-drive button[data-action=right]{border-radius:16px 34px 34px 16px;font-size:28px}
 #touha-drive button[data-action=gearUp],#touha-drive button[data-action=gearDown]{font-size:30px}
 #touha-drive button small{font-size:calc(11px*var(--tp-text,1));padding:2px 1px}
 #touha-drive button.td-small small{font-size:calc(10.5px*var(--tp-text,1))}
 #touha-steerbar{left:calc(8px + env(safe-area-inset-left,0px));width:calc(var(--td-main)*2 + 7px)}
 body:has(#touha-drive) #dialogue{left:calc(148px + env(safe-area-inset-left,0px));right:calc(8px + env(safe-area-inset-right,0px));transform:none;max-width:none;bottom:calc(270px + env(safe-area-inset-bottom,0px))}
 body:has(#touha-drive) #minimap{bottom:calc(161px + (var(--td-scale,1) - 1)*170px + env(safe-area-inset-bottom,0px))} /* r291 تكبير أزرار 1.3 كان يدفن المينيماب تحت العنقود عند 401-430 */
 body:has(#touha-drive.td-manual) #minimap{bottom:calc(220px + (var(--td-scale,1) - 1)*200px + env(safe-area-inset-bottom,0px))}
}
@media (max-height:420px) and (orientation:landscape){
 #touha-drive{bottom:calc(8px + env(safe-area-inset-bottom,0px));padding-left:calc(84px + env(safe-area-inset-left,0px));padding-right:calc(80px + env(safe-area-inset-right,0px));--td-main:min(calc(54px*var(--td-scale,1)),calc((100vw - 180px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*54/293))}
 #touha-drive .td-cluster{gap:7px}
 #touha-drive .td-row{gap:7px}
 #touha-drive button{width:var(--td-main);height:var(--td-main);font-size:24px;border-radius:17px}
 #touha-drive button.td-small{width:calc(var(--td-main)*48/54);height:calc(var(--td-main)*48/54);font-size:21px;border-radius:15px}
 #touha-drive button[data-action=gas]{height:calc(var(--td-main)*68/54);font-size:27px;border-radius:19px 19px 28px 28px}
 #touha-drive button[data-action=brake]{height:calc(var(--td-main)*60/54);font-size:24px;border-radius:19px 19px 28px 28px}
 #touha-drive button[data-action=interact]{width:calc(var(--td-main)*68/54);font-size:23px}
 #touha-drive button[data-action=left]{border-radius:30px 15px 15px 30px;font-size:26px}
 #touha-drive button[data-action=right]{border-radius:15px 30px 30px 15px;font-size:26px}
 #touha-drive button[data-action=gearUp],#touha-drive button[data-action=gearDown]{font-size:28px}
 #touha-drive button small{font-size:calc(10.5px*var(--tp-text,1));padding:1px 1px}
 #touha-drive button.td-small small{font-size:calc(10px*var(--tp-text,1))}
 #touha-steerbar{left:calc(84px + env(safe-area-inset-left,0px));width:calc(var(--td-main)*2 + 7px)}
}

/* r205 سحب الطارة: كانت pointer-events:none في index ومخفية بورتريه،
   فالسحب عليها ميت حرفيًا والسحب على زر شمال مشبّع عند -1 لا يغيّر شيئًا.
   دلوقتي سطح سحب حقيقي، وبورتريه ترجع 76px بين عنقودي التوجيه والدواسات
   (شمال ينتهي 135 ودواسات اليمين تبدأ 225 عند 360، فلا زر تحتها). */
#wheelHud{pointer-events:auto;touch-action:none;cursor:grab;-webkit-touch-callout:none; /* r231 ضغطة طويلة على الطارة كانت تفتح قائمة متصفح وتقطع السحب */-webkit-user-select:none;user-select:none}
#wheelHud:active{cursor:grabbing}
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{#wheelHud{display:block;width:76px;height:76px;bottom:calc(8px + env(safe-area-inset-bottom,0px))}#handL{transform-origin:calc(50% + 29px) 50%}#handR{transform-origin:calc(50% - 29px) 50%}}
/* r222 أزرار إبهام أكبر بحساب تداخل معلن (حكم سيف: حجم/شكل خطأ):
   بورتريه أساسي60->64 وبنزين78->84 وفرامل68->74 وصغير52 ثابت.
   عند360: شمال135 ويمين صف صغير170 وحشو16 =321 ووسط39 فاضي،
   وارتفاع يمين153 فالمينيماب161 بفجوة8 والعداد202 فوق شمال192
   بفجوة10، وطارة68 بين العنقودين بفجوة3/11. لاندسكيب أساسي
   54->56 وبنزين68->72. سقف العرض نفسه يمنع الفيض عند التكبير. */
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{
 #touha-drive{--td-main:min(calc(64px*var(--td-scale,1)),calc((100vw - 16px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*64/344))}
 #touha-drive button[data-action=gas]{height:calc(var(--td-main)*84/64)}
 #touha-drive button[data-action=brake]{height:calc(var(--td-main)*74/64)}
 #touha-drive button.td-small{width:calc(var(--td-main)*52/64);height:calc(var(--td-main)*52/64)}
 #wheelHud{width:68px;height:68px}#handL{transform-origin:calc(50% + 25px) 50%}#handR{transform-origin:calc(50% - 25px) 50%}
}
@media (max-width:640px) and (min-height:421px) and (max-height:560px) and (orientation:landscape){#wheelHud{width:84px;height:84px;bottom:calc(10px + env(safe-area-inset-bottom,0px))}#touha-steer-hint{display:none}} /* r330 لاندسكيب 568x425: طارة 104 كانت تغطي قبول/رفض/إلغاء وفرامل اليد */
@media (max-height:420px) and (orientation:landscape){
 #touha-drive{--td-main:min(calc(56px*var(--td-scale,1)),calc((100vw - 180px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))*56/304))}
 #touha-drive button[data-action=gas]{height:calc(var(--td-main)*72/56)}
 #touha-drive button[data-action=brake]{height:calc(var(--td-main)*64/56)}
 #touha-drive button.td-small{width:calc(var(--td-main)*48/56);height:calc(var(--td-main)*48/56)}
}
/* r217 أزرار لمس حاضرة لا شبه معطّلة: الخامل كان saturate(.5) فيبدو مطفيًا
   في الشمس، والكابشن 10.5-11px. ألوان مشبعة وحدود أفتح وكابشن أكبر بنفس
   المقاسات والمواضع حرفيًا، فمناطق اللمس والتداخل ثابتان. */
#touha-drive button.td-idle{opacity:1;filter:saturate(.85)}
#touha-drive button{border-color:rgba(255,255,255,.95)}
#touha-drive button small{font-size:calc(13.5px*var(--tp-text,1))}
#touha-drive button.td-small small{font-size:calc(12px*var(--tp-text,1))}
@media (max-width:640px) and (min-height:421px) and (orientation:portrait) /* r291 قواعد بورتريه كانت تطبق على لاندسكيب 568x425 */{
 #touha-drive .td-cluster{background:rgba(6,20,32,.68);border-color:rgba(255,213,79,.65)}
 #touha-drive button small{font-size:calc(12px*var(--tp-text,1))}
 #touha-drive button.td-small small{font-size:calc(11.5px*var(--tp-text,1))}}

/* r342 عدسات 360x400/568x425/320: قواعد أخيرة تكسب الكاسكيد فعلًا */
@media (max-width:640px) and (max-height:420px) and (orientation:portrait){
 #touha-drive{bottom:calc(8px + env(safe-area-inset-bottom,0px));padding-left:calc(8px + env(safe-area-inset-left,0px));padding-right:calc(8px + env(safe-area-inset-right,0px))}
 #touha-drive .td-cluster{gap:7px}#touha-drive .td-row{gap:7px}
 #touha-drive button{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px)*48/272));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px)*48/272))}
 #touha-drive button.td-small{width:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px)*48/272));height:min(calc(48px*var(--td-scale,1)),calc((100vw - 24px)*48/272))}
 #touha-drive button[data-action=gas]{height:min(calc(52px*var(--td-scale,1)),calc((100vw - 24px)*52/272))}
 #touha-drive button[data-action=brake]{height:min(calc(52px*var(--td-scale,1)),calc((100vw - 24px)*52/272))}
 #touha-drive button[data-action=interact]{width:min(calc(64px*var(--td-scale,1)),calc((100vw - 24px)*64/272))}}
@media (max-width:359px) and (min-height:421px) and (orientation:portrait){#wheelHud{width:60px;height:60px}#handL{transform-origin:calc(50% + 21px) 50%}#handR{transform-origin:calc(50% - 21px) 50%}}
@media (max-width:640px) and (orientation:portrait){
 body:has(#touha-drive.td-manual) #minimap{visibility:hidden}
 body:has(#touha-phone:not([hidden])) #touha-jobstrip{visibility:hidden!important}
 body:has(#touha-phone:not([hidden])) #minimap{visibility:hidden}}
@media (max-width:359px) and (orientation:portrait){body:has(#touha-phone:not([hidden])) #touha-phone{max-height:190px}}
@media (max-width:640px) and (orientation:landscape) and (min-height:421px) and (max-height:560px){
 #speed{width:72px!important;min-height:72px!important;left:calc(8px + env(safe-area-inset-left,0px))!important;bottom:calc(8px + env(safe-area-inset-bottom,0px))!important}
 body:has(#touha-phone.tp-mounted:not([hidden])) #minimap{visibility:hidden}}
`;

// نظر بالسحب: نواة نقية. سحب يمين dyaw موجب (بص يمين)، سحب لفوق dpitch موجب (بص لفوق).
// المضيف يجمع ويقص pitch بنفسه؛ هنا دلتا بس، فلا كاميرا معلّقة عندنا.
export function createLookState() { return { pointer: null, pointerType: null, lastX: 0, lastY: 0, accX: 0, accY: 0, live: false, dist: 0, spare: null, spares: [] }; } // r65: طابور احتياطيين، ثالث لا يطمس الثاني // إصبع احتياطي يتسلّم عند رفع الأول
export function reduceLookEvent(state, ev = {}, sens = 1) {
  if (!state || typeof state !== 'object' || !ev || typeof ev !== 'object') return null;
  const s = Number.isFinite(sens) ? Math.min(3, Math.max(0.3, sens)) : 1;
  const pid = ev.pointerId ?? 0;
  if (ev.type === 'blur' || ev.type === 'hidden' || ev.type === 'reset') {
    if (state.pointer === null) return null;
    state.pointer = null; state.pointerType = null; state.spare = null; state.spares = []; state.live = false; state.accX = state.accY = 0;
    return { dyaw: 0, dpitch: 0, phase: 'end' }; // لا كاميرا معلّقة بعد blur/إخفاء
  }
  if (ev.type === 'down') {
    if (state.pointer !== null && pid === state.pointer) { // r68 إعادة استعمال pointerId بعد إفلات ضائع: إعادة بدء لا احتياطي بنفس الرقم يميت النظر للأبد
      if (!Number.isFinite(ev.x) || !Number.isFinite(ev.y)) return null;
      state.pointerType = ev.pointerType ?? state.pointerType; state.lastX = ev.x; state.lastY = ev.y; state.accX = state.accY = 0; state.live = false; state.dist = 0;
      if (Array.isArray(state.spares)) state.spares = state.spares.filter(s2 => s2.pid !== pid);
      state.spare = Array.isArray(state.spares) ? (state.spares[0] ?? null) : (state.spare?.pid === pid ? null : state.spare);
      return { dyaw: 0, dpitch: 0, phase: 'start' }; }
    if (state.pointer !== null) { if (Number.isFinite(ev.x) && Number.isFinite(ev.y)) { if (!Array.isArray(state.spares)) state.spares = state.spare ? [state.spare] : []; const ex = state.spares.find(s2 => s2.pid === pid); if (ex) { ex.x = ev.x; ex.y = ev.y; } else state.spares.push({ pid, x: ev.x, y: ev.y, pointerType: ev.pointerType ?? null }); state.spare = state.spares[0]; } return null; } // تاني احتياطي لا ميت
    if (!Number.isFinite(ev.x) || !Number.isFinite(ev.y)) return null;
    state.pointer = pid; state.pointerType = ev.pointerType ?? null; state.lastX = ev.x; state.lastY = ev.y; state.accX = state.accY = 0; state.live = false; state.dist = 0;
    return { dyaw: 0, dpitch: 0, phase: 'start' };
  }
  { const sp = Array.isArray(state.spares) ? state.spares.find(s2 => s2.pid === pid) : (state.spare?.pid === pid ? state.spare : null);
    if (sp && (ev.type === 'move' || ev.type === 'up' || ev.type === 'cancel' || ev.type === 'lostcapture')) {
      if (ev.type === 'move' && Number.isFinite(ev.x) && Number.isFinite(ev.y)) { sp.x = ev.x; sp.y = ev.y; }
      else if (Array.isArray(state.spares)) state.spares = state.spares.filter(s2 => s2.pid !== pid);
      state.spare = Array.isArray(state.spares) ? (state.spares[0] ?? null) : (sp === state.spare && ev.type !== 'move' ? null : state.spare);
      if (state.pointer !== null) return null; } }
  if (state.pointer === null || pid !== state.pointer) return null;
  if (ev.type === 'up' || ev.type === 'cancel' || ev.type === 'lostcapture') {
    if (state.spare) { state.pointer = state.spare.pid; state.pointerType = state.spare.pointerType ?? null; state.lastX = state.spare.x; state.lastY = state.spare.y; if (Array.isArray(state.spares)) state.spares = state.spares.filter(s2 => s2.pid !== state.pointer); state.spare = Array.isArray(state.spares) ? (state.spares[0] ?? null) : null; state.live = false; state.accX = state.accY = 0; state.dist = 0;
      return { dyaw: 0, dpitch: 0, phase: 'start' }; } // تسليم للاحتياطي النازل فعلًا
    state.pointer = null; state.pointerType = null; state.live = false; state.accX = state.accY = 0;
    return { dyaw: 0, dpitch: 0, phase: 'end' };
  }
  if (ev.type !== 'move' || !Number.isFinite(ev.x) || !Number.isFinite(ev.y)) return null;
  const dx = Math.min(160, Math.max(-160, ev.x - state.lastX)); // قفزة إحداثيات لا تلف الكاميرا لفة
  const dy = Math.min(160, Math.max(-160, ev.y - state.lastY));
  state.lastX = ev.x; state.lastY = ev.y; state.dist += Math.hypot(dx, dy);
  if (!state.live) { // deadzone متراكمة 4px: لمسة عابرة لا تهز الكاميرا
    state.accX += dx; state.accY += dy;
    if (Math.hypot(state.accX, state.accY) < 4) return { dyaw: 0, dpitch: 0, phase: 'move' };
    state.live = true;
    const out = { dyaw: state.accX * 0.0032 * s, dpitch: -state.accY * 0.0026 * s, phase: 'move' };
    state.accX = state.accY = 0; return out; // السحبة الأولى كاملة بلا قفزة ولا ضياع
  }
  return { dyaw: dx * 0.0032 * s, dpitch: -dy * 0.0026 * s, phase: 'move' }; // 200px ≈ 37°
}

const HOLD = ['gas', 'brake', 'left', 'right', 'handbrake', 'run', 'clutch']; // r71 دبرياش مانويل seq432
const EDGE = ['horn', 'interact', 'camera', 'gearUp', 'gearDown', 'signalLeft', 'signalRight']; // غماز لمس: دوسة تبدّل عند المضيف زي Z/X، لا إمساك
export function createTouchInput() {
  return { active: new Set(), held: Object.fromEntries(HOLD.map(k => [k, new Set()])),
           edge: Object.fromEntries(EDGE.map(k => [k, new Set()])), edgeOrigin: new Map(), /* pid→زر البداية: رجوع الانزلاق لنفس الزر يعيد العضوية بلا إطلاق جديد */ slideHeld: { handbrake: new Set(), run: new Set() }, slideSuppressed: { handbrake: new Set(), run: new Set() }, slideEdge: { horn: new Set(), interact: new Set(), camera: new Set(), gearUp: new Set(), gearDown: new Set(), signalLeft: new Set(), signalRight: new Set() }, gearFired252: new Set(), /* r252 نقلة واحدة لكل لمسة متصلة */ lastSteer: 0, fired: [], steerDrag: {}, steerPointer: null, steerSeq: 0, runLatch: false, handbrakeLatch: false, signal: 0, wheel: { value: 0, pointer: null, startX: 0, startValue: 0 } }; // r205 سحب طارة تناظري: -1 شمال..1 يمين زي steer، إصبع مستقل عن الدواسات // signal مرآة عرض من المضيف (-1/0/1): اللمس يطلق الفعل والمضيف يملك الحالة والفصل الذاتي // جري وفرامل يد toggle (فرامل اليد حسمها سيف بنفسه seq227: دوسة تشغّل ودوسة تفصل): إبهام واحد لا يمسك جري وبنزين معًا // توجيه تناظري بالسحب على نفس الزرارين
}
// مساعدات بلا تخصيص مصفوفات: reduce/derive على مسار pointermove والفريم.
const samePid = (a, b) => a === b || (a != null && b != null && String(a) === String(b)); // steerPointer قد يرجع مفتاحًا نصيًا
const clearPointer = (state, pid, except = null) => { for (const k of HOLD) if (state.held[k] !== except) state.held[k].delete(pid);
  for (const k of EDGE) if (state.edge[k] !== except) state.edge[k].delete(pid); };
const anyPointer = (state, pid) => { if (state.active?.has(pid)) return true; for (const k of HOLD) if (state.held[k].has(pid)) return true;
  for (const k of EDGE) if (state.edge[k].has(pid)) return true;
  for (const k in state.slideEdge ?? {}) if (state.slideEdge[k].has(pid)) return true;
  for (const k in state.slideHeld ?? {}) if (state.slideHeld[k].has(pid)) return true; return false; }; // r73 شبكة pointerup كانت عمياء عن slideEdge/active: زر منوّر للأبد وpid محجوز
const latestSteerPointer = state => { let best = null, bestSeq = -Infinity;
  for (const k in state.steerDrag) { const seq = state.steerDrag[k]?.seq ?? 0; if (seq >= bestSeq) { bestSeq = seq; best = k; } }
  return best; };
const dragOf = state => { const sd = state.steerDrag; if (!sd || typeof sd !== 'object') return null;
  const cur = sd[state.steerPointer]; if (cur && Number.isFinite(cur.value)) return cur;
  let best = null; for (const k in sd) { const v = sd[k];
    if (v && Number.isFinite(v.value) && (!best || (v.seq ?? 0) >= (best.seq ?? 0))) best = v; } return best; }; // بلا Object.values/sort كل فريم
// أحداث: down/up/cancel/lostcapture/leave على زر، أو blur/hidden/reset عامة.
export function reduceTouchEvent(state, ev = {}) {
  if (!state?.held || !state?.edge || !ev || typeof ev !== 'object') return state;
  const { type, control } = ev; let pointerId = ev.pointerId ?? 0; if (typeof pointerId === 'string' && /^-?\d+$/.test(pointerId)) pointerId = Number(pointerId);
  for (const k of HOLD) if (!(state.held[k] instanceof Set)) state.held[k] = new Set(); // حالة JSON مسترجعة: Sets ميتة تُبنى
  for (const k of EDGE) if (!(state.edge[k] instanceof Set)) state.edge[k] = new Set();
  if (!(state.edgeOrigin instanceof Map)) state.edgeOrigin = new Map();
  if (!state.slideHeld || typeof state.slideHeld !== 'object') state.slideHeld = {};
  if (!(state.slideHeld.handbrake instanceof Set)) state.slideHeld.handbrake = new Set();
  if (!(state.slideHeld.run instanceof Set)) state.slideHeld.run = new Set(); // عضوية انزلاق لحظية لا تحجب دوسة latch مباشرة
  if (!state.slideSuppressed || typeof state.slideSuppressed !== 'object') state.slideSuppressed = {};
  if (!(state.slideSuppressed.handbrake instanceof Set)) state.slideSuppressed.handbrake = new Set();
  if (!(state.slideSuppressed.run instanceof Set)) state.slideSuppressed.run = new Set(); // r73 منزلق مكبوت بعد فصل لاتش: لا يحجب الدوسة الجاية ولا ينوّر الزر وهو مطفي
  if (!state.slideEdge || typeof state.slideEdge !== 'object') state.slideEdge = {};
  for (const k of EDGE) if (!(state.slideEdge[k] instanceof Set)) state.slideEdge[k] = new Set();
  if (!Array.isArray(state.fired)) state.fired = [];
  if (!state.wheel || typeof state.wheel !== 'object' || !Number.isFinite(state.wheel.value)) state.wheel = { value: 0, pointer: null, startX: 0, startValue: 0 }; // r205 حالة مسترجعة بلا طارة تُبنى
  if (!state.steerDrag || typeof state.steerDrag !== 'object' || Array.isArray(state.steerDrag)) state.steerDrag = {}; // حالة مسترجعة بلا الحقل تُبنى
  for (const k in state.steerDrag) { const v = state.steerDrag[k]; if (!v || typeof v !== 'object' || !Number.isFinite(v.value)) delete state.steerDrag[k]; }
  if (!(state.active instanceof Set)) { state.active = new Set();
    for (const k of HOLD) for (const p of state.held[k]) state.active.add(p);
    for (const k of EDGE) for (const p of state.edge[k]) state.active.add(p); }
  if (type === 'blur' || type === 'hidden' || type === 'reset') {
    for (const k of HOLD) state.held[k].clear();
    for (const k of EDGE) state.edge[k].clear();
    state.lastSteer = 0; state.fired = []; state.firedDropped = 0; state.steerStash = {}; state.active.clear(); state.edgeOrigin.clear(); state.steerDrag = {}; state.steerPointer = null; state.wheel = { value: 0, pointer: null, startX: 0, startValue: 0 }; state.runLatch = false; state.slideHeld.handbrake.clear(); state.slideHeld.run.clear(); state.slideSuppressed.handbrake.clear(); state.slideSuppressed.run.clear(); for (const k of EDGE) state.slideEdge[k].clear(); state.deadUntilUp208?.clear(); state.gearFired252?.clear(); return state; /* r219 deadUntilUp ناجي من blur كان يسمم إعادة استعمال نفس pointerId */ // ذاكرة تناظري شبحية لا تنجو من reset // فرامل اليد toggle حالة ركن لا إدخال ممسوك: فتح موبايل/بوز/نزول من العربية/blur لا يفصلها فالعربية لا تتحرك وانت مش سايق؛ destroy وحده يصفّرها // تبديل وضع/تعطيل/blur يطفي الجري فلا رجوع جري مفاجئ
  }
  if (type === 'steerDrag') { const e = state.steerDrag[pointerId]; const dx = ev.dx;
    if (!e || !(state.held.left.has(pointerId) || state.held.right.has(pointerId)) || !Number.isFinite(dx)) return state; // صباع مش دايس توجيه أو dx فاسد: لا شيء
    const sens = Number.isFinite(ev.sens) ? Math.min(3, Math.max(0.3, ev.sens)) : 1; const effDx = dx + (Number.isFinite(e.off) ? e.off : 0); e.dxLast = effDx; const raw = Math.min(1, Math.max(-1, e.base + effDx * sens / 64)); const q = Math.round(raw / 0.02) * 0.02;
    e.value = Math.abs(q) < 0.08 ? 0 : Math.round(q * 100) / 100;
    // رعشة الإبهام القديم لا تسرق التوجيه من الأحدث: السرقة بحركة مقصودة ≥12px من مرساة آخر سيطرة،
    // وقيمته تتحدث صامتًا فالرجوع إليه عند رفع الأحدث جاهز. التراكم البطيء يعبر المرساة فيسرق.
    const anchor = Number.isFinite(e.anchorDx) ? e.anchorDx : dx;
    if (state.steerPointer == null || !state.steerDrag[state.steerPointer] || samePid(state.steerPointer, pointerId) || Math.abs(dx - anchor) >= 12) {
      if (!samePid(state.steerPointer, pointerId)) e.seq = ++state.steerSeq; // r73 سرقة سيطرة تحدّث الترتيب فالرجوع لآخر مسيطر فعلًا
      state.steerPointer = pointerId; e.anchorDx = dx;
      state.lastSteer = Math.sign(e.value) || state.lastSteer;
    } else e.anchorDx = anchor;
    return state; } // دوسة عادية كاملة، سحب 64px للنص صفر و128 للعكس
  if (type === 'wheelDown') { const w = state.wheel; /* r332 رفع طارة ضائع كان يعلّق التوجيه لفة كاملة للأبد وإصبع جديد مرفوض وأزرار التوجيه ميتة: تسليم الطارة لإصبع جديد */
    clearPointer(state, pointerId); state.active.delete(pointerId); for (const k of EDGE) state.slideEdge[k]?.delete(pointerId); delete state.steerDrag[pointerId]; state.slideHeld.handbrake.delete(pointerId); state.slideHeld.run.delete(pointerId); state.slideSuppressed.handbrake.delete(pointerId); state.slideSuppressed.run.delete(pointerId); if (state.steerStash) delete state.steerStash[pointerId]; state.edgeOrigin.delete(pointerId); /* r354 wheelDown كان يسيب جري انزلاق حيًا */ if (samePid(state.steerPointer, pointerId)) state.steerPointer = latestSteerPointer(state); /* r330 إعادة استعمال pointerId بعد رفع ضائع كانت تخلط الطارة بالدواسة */ // إصبع طارة واحد، والدواسات بإصبع تاني شغالة
    const start264 = deriveDriveInput(state).steer; w.pointer = pointerId; w.startX = Number.isFinite(ev.x) ? ev.x : 0; w.value = start264; w.startValue = start264; return state; } /* r264 إسناد w.pointer قبل الاشتقاق كان يصفّر توجيه زر ممسوك لحظيًا ثم يقفز عند رفع الطارة */ // r220 سحب طارة كان يبدأ من قيمة قديمة فيقفز التوجيه من -1 إلى +0.09 بسحب 8px
  if (type === 'wheelDrag') { const w = state.wheel;
    if (w.pointer === null || !samePid(w.pointer, pointerId) || !Number.isFinite(ev.dx)) return state;
    const sens = Number.isFinite(ev.sens) ? Math.min(3, Math.max(0.3, ev.sens)) : 1;
    const raw = Math.min(1, Math.max(-1, w.startValue + ev.dx * sens / 90)); // 90px للفة كاملة، شمال سالب=شمال
    const q = Math.round(raw * 100) / 100; w.value = Math.abs(q) < 0.04 ? 0 : q;
    state.lastSteer = Math.sign(w.value) || state.lastSteer; return state; }
  if (type === 'wheelUp') { const w = state.wheel;
    if (w.pointer !== null && samePid(w.pointer, pointerId)) { w.pointer = null; w.returning310 = true; } return state; } /* r310 رجوع طارة نحو زر توجيه ممسوك لا قفزة عكسية */
  if (type === 'leave') return state; // الالتقاط يمسك الإصبع: الانزلاق لا يقطع القيادة
  if (type === 'slide') { state.slideHeld.handbrake.delete(pointerId); state.slideHeld.run.delete(pointerId); /* r310 مسح كبت الجري عند الانزلاق كان يحييه بهزّة لفراغ والعودة والزر مطفي */ // خروج بالانزلاق يطفي اللحظي: فرامل يد شغالة وزرها مطفي كانت تكبّل العربية بصمت // إصبع منزلق: نقل بين HOLD بس، فجوة تحرر العضوية لا الإصبع
    if (!state.active.has(pointerId)) return state;
    if (state.deadUntilUp208?.has(pointerId)) /* r270 إصبع وضع قديم كان ينزلق للبنزين/الفرامل فيسوق بلا دوسة جديدة */ { clearPointer(state, pointerId); return state; } /* r208 إصبع وضع قديم لا يفعّل زر الوضع الجديد بالانزلاق */
    if ((control === 'gearUp' || control === 'gearDown') && state.held.clutch?.size > 0 && !state.held.clutch.has(pointerId)) { clearPointer(state, pointerId); delete state.steerDrag[pointerId]; if (samePid(state.steerPointer, pointerId)) state.steerPointer = latestSteerPointer(state); return state; } /* r256 انزلاق أي إصبع (بنزين/كلاكس) لزر الغيار كان ينقّل ويحرر دواسته: النقلة بالانزلاق من إصبع الدبرياش بس، والدوسة المباشرة زي ما هي */
    if ((control === 'gearUp' || control === 'gearDown') && state.held.clutch?.size > 0) {
      if (!state.held.clutch.has(pointerId)) { clearPointer(state, pointerId); /* r252 مسح عضوية المقابل كان يعيد إطلاق الغيار ذهابًا وإيابًا بلمسة واحدة (متحقق Node) */ delete state.steerDrag[pointerId]; if (samePid(state.steerPointer, pointerId)) state.steerPointer = latestSteerPointer(state); } // إصبع النقلة يحرر دواسته، ودبرياش الإصبع التاني يفضل // r73 دبرياش بإصبع ونقلة بانزلاق إصبع تاني كانت ميتة // r72 نقلة بإصبع واحد: انزلاق دبرياش→غيار يطلق مرة والدبرياش يفضل ممسوكًا لحد الرفع، وإلا emit يوصل المضيف بدبرياش محرَّر فيُرفض
      /* r250 ذهاب وإياب انزلاق كان يطلق نقلتين بلمسة واحدة متصلة: عضوية المقابل تبقى فالرجوع لا يعيد الإطلاق */
      if (!state.slideEdge[control].has(pointerId)) { state.slideEdge[control].add(pointerId); const opp256 = control === 'gearUp' ? 'gearDown' : 'gearUp'; // r75 صباع منزلق فوق زر غيار مضغوط مباشرة لا ينقّل مرة تانية
        if (!(state.gearFired252 ??= new Set()).has(pointerId) && ![...state.edge[control]].some(p => p !== pointerId && !state.slideEdge[control].has(p)) && ![...state.edge[opp256]].some(p => p !== pointerId) && ![...(state.slideEdge[opp256] ?? [])].some(p => p !== pointerId)) /* r256 إصبعان على غيارين متعاكسين كانا نقلتين متعاكستين فورًا */ { state.gearFired252.add(pointerId); if (state.fired.length < 32) { state.fired.push(control); state.firedSeq = (state.firedSeq || 0) + 1; } else state.firedDropped = (state.firedDropped||0)+1; } } /* r252 اهتزاز إصبع على حدّي غيار كان ينقّل مرتين/ثلاثًا بلا رفع */
      return state; }
    if (state.edgeOrigin.has(pointerId) && !['gas','brake','left','right','handbrake','run','clutch'].includes(control)) { // r72 دبرياش HOLD زي الدواسات: انزلاق غيار→دبرياش كان ميتًا // r65: انزلاق من كلاكس/كاميرا لفرامل كان ميتًا؛ دواسة/توجيه يشتغلان، لاتش لا يتبدل بالانزلاق
      clearPointer(state, pointerId); for (const k of EDGE) state.slideEdge[k].delete(pointerId);
      if (Object.hasOwn(state.edge, control) && control !== state.edgeOrigin.get(pointerId)) { state.slideEdge[control].add(pointerId); // r68 زر تحت الإصبع منوّر بلا إطلاق، زي انزلاق الدواسة
        if (control === 'horn') state.edge.horn.add(pointerId); } // وانزلاق للكلاكس يرن من أي مصدر بلا fired جديد
      if (control === state.edgeOrigin.get(pointerId)) state.edge[control].add(pointerId); // رجع لنفس الكلاكس: يرن تاني بلا fired جديد
      delete state.steerDrag[pointerId]; if (samePid(state.steerPointer, pointerId)) state.steerPointer = latestSteerPointer(state);
      state.lastSteer = state.held.right.size ? 1 : state.held.left.size ? -1 : 0; return state; }
    if (!Object.hasOwn(state.held, control)) { // فراغ أو زر edge: لا إطلاق بالانزلاق
      if (Object.hasOwn(state.edge, control)) { clearPointer(state, pointerId); for (const k of EDGE) state.slideEdge[k].delete(pointerId); // r67 عضوية edge واحدة: زر قديم لا يفضل منوّرًا
        state.slideEdge[control].add(pointerId);
        if (control === 'horn') { if (state.steerDrag[pointerId]) (state.steerStash ??= {})[pointerId] = state.steerDrag[pointerId]; delete state.steerDrag[pointerId]; if (samePid(state.steerPointer, pointerId)) state.steerPointer = latestSteerPointer(state); state.lastSteer = state.held.right.size ? 1 : state.held.left.size ? -1 : 0; state.edge.horn.add(pointerId); state.edgeOrigin.set(pointerId, 'horn'); return state; } // r67 انزلاق للكلاكس لا يسيب توجيهًا يتيمًا يغلب الصباع الباقي
        if (state.steerDrag[pointerId]) (state.steerStash ??= {})[pointerId] = state.steerDrag[pointerId]; // فوق كلاكس زي الفراغ: رجوع يستعيد التناظري لا قفزة لفة كاملة
        delete state.steerDrag[pointerId]; state.lastSteer = state.held.right.size ? 1 : state.held.left.size ? -1 : 0; return state; } // انزلاق من كلاكس لزر edge جار يحرر الكلاكس بلا إطلاق الجديد
      clearPointer(state, pointerId); for (const k of EDGE) state.slideEdge[k].delete(pointerId); // انزلاق لفراغ يحرر الكلاكس زي البنزين، لا زنّة بره الزر
      if (state.steerDrag[pointerId]) (state.steerStash ??= {})[pointerId] = state.steerDrag[pointerId]; // رجوع لنفس الزر يستعيد التناظري لا لفة كاملة
      delete state.steerDrag[pointerId]; if (state.steerPointer === pointerId) state.steerPointer = latestSteerPointer(state); // أحدث صباع توجيه باقي بـseq
      state.lastSteer = state.held.right.size ? 1 : state.held.left.size ? -1 : 0;
      return state;
    }
    const prevDrag = state.steerDrag[pointerId] ?? state.steerStash?.[pointerId];
    clearPointer(state, pointerId); for (const k of EDGE) state.slideEdge[k].delete(pointerId); if (control === 'clutch') state.gearFired252?.delete(pointerId); /* r256 رجوع كامل للدبرياش يسلّح نقلة تانية بنفس اللمسة، واهتزاز حدّي الغيار بلا رجوع يفضل محروسًا */ // r78 رجوع صباع الغيار للدبرياش يحرر عضوية الغيار: النقلة التانية بنفس الصباع ما تموتش بصمت
    state.edgeOrigin.delete(pointerId); /* lensFix148 انزلاق لأي HOLD يبطل أصل edge/رمادي */
    // انزلاق داخلًا لا يبدّل latch: زحلقة إبهام من فرامل لفرامل يد جارتها كانت تركن العربية بالغلط؛ التبديل لدوسة مباشرة بس، والعضوية لحظية طول الصباع فوقه
    state.held[control].add(pointerId); if ((control === 'left' || control === 'right') && state.wheel) state.wheel.returning310 = false; /* r314 ضغط/انزلاق توجيه أثناء رجوع طارة كان يعلّق steer عند صفر */
    if (state.slideHeld[control] && !state.slideSuppressed[control]?.has(pointerId)) state.slideHeld[control].add(pointerId); /* r310 منزلق مكبوت لا يرجع لحظيًا بالانزلاق */
    if (control === 'left' || control === 'right') { const base = control === 'left' ? -1 : 1;
      if (prevDrag && prevDrag.base === base) { prevDrag.seq = ++state.steerSeq; prevDrag.off = Number.isFinite(prevDrag.dxLast) ? Math.max(-128, Math.min(128, prevDrag.dxLast)) : (prevDrag.value - base) * 64; prevDrag.anchorDx = 0; state.steerDrag[pointerId] = prevDrag; } // r76 سفر ميت مقصوص: غير المقصوص كان يجمّد اللفة كاملة // رجوع بعد انزلاق: أصل DOM جديد + off يحفظ القيمة بلا قفزة
      else state.steerDrag[pointerId] = { base, value: base, seq: ++state.steerSeq, anchorDx: 0 }; if (state.wheel.pointer === null) { state.wheel.value = 0; state.wheel.returning310 = false; } /* r319 ضغط توجيه مباشر أثناء رجوع الطارة كان مكتومًا ويتدرج 0.45ث بدل لفة فورية (الانزلاق وحده كان يلغي الرجوع) */ /* r231 انزلاق لتوجيه يلغي رجوع الطارة */
      state.steerPointer = pointerId; } // انزلاق داخلًا لتوجيه = كامل بلا أصل سحب
    else { if (prevDrag) (state.steerStash ??= {})[pointerId] = prevDrag; delete state.steerDrag[pointerId]; if (samePid(state.steerPointer, pointerId)) state.steerPointer = latestSteerPointer(state); } // انزلاق لدواسة يحفظ التناظري للرجوع
    state.lastSteer = state.held.left.size && state.held.right.size ? (control === 'left' ? -1 : control === 'right' ? 1 : state.lastSteer)
      : state.held.right.size ? 1 : state.held.left.size ? -1 : 0;
    return state;
  }
  const bucket = Object.hasOwn(state.held, control) ? state.held[control]
    : Object.hasOwn(state.edge, control) ? state.edge[control] : null; // 'toString' لا يرمي
  if (!bucket) { if (type === 'up' || type === 'cancel' || type === 'lostcapture') { clearPointer(state, pointerId); state.active.delete(pointerId); state.deadUntilUp208?.delete(pointerId); state.gearFired252?.delete(pointerId); state.edgeOrigin.delete(pointerId); state.slideHeld.handbrake.delete(pointerId); state.slideHeld.run.delete(pointerId); state.slideSuppressed.handbrake.delete(pointerId); state.slideSuppressed.run.delete(pointerId); for (const k of EDGE) state.slideEdge[k].delete(pointerId); delete state.steerDrag[pointerId]; if (samePid(state.steerPointer, pointerId)) state.steerPointer = latestSteerPointer(state); if (state.steerStash) delete state.steerStash[pointerId]; state.lastSteer = state.held.right.size ? 1 : state.held.left.size ? -1 : 0; } return state; } /* r342 رفع بلا control كان يسيب بنزينًا عالقًا في النواة */
  if (type === 'down') {
    if (state.wheel?.pointer != null && samePid(state.wheel.pointer, pointerId)) { state.wheel.pointer = null; state.wheel.returning310 = true; } /* r330 دوسة زر بنفس pid الطارة القديمة لا تبقي توجيهًا شبحيًا */
    state.deadUntilUp208?.delete(pointerId); state.gearFired252?.delete(pointerId); /* r264 دوسة صريحة جديدة بعد رفع ضائع كانت تورث موت/قفل غيار الإصبع القديم فتموت أو لا تنقّل */
    state.slideHeld.handbrake.delete(pointerId); state.slideHeld.run.delete(pointerId); state.slideSuppressed.handbrake.delete(pointerId); state.slideSuppressed.run.delete(pointerId); /* r342 إعادة استعمال pointerId بعد رفع ضائع كانت تورث كبت الجري/فرامل اليد */
    clearPointer(state, pointerId, bucket); // إصبع واحد في مكان واحد: down تاني بلا up لا يمسك دواستين
    if (control !== 'left' && control !== 'right') { delete state.steerDrag[pointerId];
      if (samePid(state.steerPointer, pointerId)) state.steerPointer = latestSteerPointer(state); }
    for (const k of EDGE) state.slideEdge[k].delete(pointerId); if (state.steerStash) delete state.steerStash[pointerId]; const latchFree = (control !== 'run' && control !== 'handbrake') || Date.now() - (state.latchAt280?.[control] ?? -1e9) > 300 || ![...bucket].some(p => p !== pointerId && !state.slideHeld[control]?.has(p)); /* r324 نقرة لاتش مزدوجة كاملة برفع الإصبع كانت تُبتلع 300ms */ /* r280 إصبع مستريح على فرامل يد/جري كان يمنع أي تبديل لاحق حتى يرفع: ختم زمني بدل خلو الزر */ // r70 إعادة دوسة بنفس pid بعد إفلات ضائع تبدّل لا تُبتلع // r65: صباع مباشر تاني لا يبدّل (r38)، ودوسة مباشرة فوق عضوية انزلاق بس تبدّل لا تُبتلع
    if (control === 'run' && latchFree) { (state.latchAt280 ??= {}).run = Date.now(); state.runLatch = !state.runLatch; if (!state.runLatch) { for (const p of state.slideHeld.run) state.slideSuppressed.run.add(p); state.slideHeld.run.clear(); } } // r72 دوسة فصل تفصل فورًا ولو صباع منزلق فوق الزر
    if (control === 'handbrake' && latchFree) { (state.latchAt280 ??= {}).handbrake = Date.now(); state.handbrakeLatch = !state.handbrakeLatch; if (!state.handbrakeLatch) { for (const p of state.slideHeld.handbrake) state.slideSuppressed.handbrake.add(p); state.slideHeld.handbrake.clear(); } } // toggle بأمر سيف seq227: التبديل بحالة الزر لا الصباع // التبديل بحالة الزر لا الصباع: صباع تاني على جري مضغوط لا يطفيه
    if (state.edge[control] && ![...bucket].some(p => p !== pointerId && !state.slideEdge[control]?.has(p)) && !((control === 'gearUp' || control === 'gearDown') && [...(state.slideEdge[control] ?? [])].some(p => p !== pointerId)) /* r342 انزلاق دبرياش→غيار ثم دوسة مباشرة وإصبع الانزلاق فوق الزر كانت نقلتين */ && !((control === 'gearUp' || control === 'gearDown') && ([...state.edge[control === 'gearUp' ? 'gearDown' : 'gearUp']].some(p => p !== pointerId) || [...(state.slideEdge[control === 'gearUp' ? 'gearDown' : 'gearUp'] ?? [])].some(p => p !== pointerId)))) { if (control === 'gearUp' || control === 'gearDown') (state.gearFired252 ??= new Set()).add(pointerId); /* r256 قفل غيارين متعاكسين للدوسة المباشرة كمان */ if (state.fired.length < 32) { state.fired.push(control); state.firedSeq = (state.firedSeq || 0) + 1; } else state.firedDropped = (state.firedDropped||0)+1; } // غيار بلا دبرياش يصل المضيف فيعلن «دوس دبرياش الأول» — بوابة هنا كانت تقتل الإعلان // دوسة مباشرة فوق عضوية انزلاق لا تُبتلع
    bucket.add(pointerId); state.active.add(pointerId); state.slideHeld[control]?.delete(pointerId); state.slideEdge[control]?.delete(pointerId);
    if (Object.hasOwn(state.edge, control)) state.edgeOrigin.set(pointerId, control); else state.edgeOrigin.delete(pointerId);
    if (control === 'left' || control === 'right') { const base = control === 'left' ? -1 : 1;
      state.steerDrag[pointerId] = { base, value: base, seq: ++state.steerSeq, anchorDx: 0 }; state.steerPointer = pointerId; state.lastSteer = base; if (state.wheel.pointer === null) { state.wheel.value = 0; state.wheel.returning310 = false; } /* r319 ضغط مباشر أثناء رجوع الطارة */ /* r231 طارة راجعة كانت تنقض عكسية بعد رفع زر التوجيه */ }
  } else if (type === 'up' || type === 'cancel' || type === 'lostcapture') {
    const wasGear324 = control === 'gearUp' || control === 'gearDown' ? control : null; const oppGear324 = wasGear324 === 'gearUp' ? 'gearDown' : wasGear324 === 'gearDown' ? 'gearUp' : null; const oppPids324 = oppGear324 ? [...state.edge[oppGear324]].filter(p => p !== pointerId && !state.gearFired252?.has(p)) : [];
    clearPointer(state, pointerId); state.active.delete(pointerId); state.deadUntilUp208?.delete(pointerId); state.gearFired252?.delete(pointerId); state.edgeOrigin.delete(pointerId); state.slideHeld.handbrake.delete(pointerId); state.slideHeld.run.delete(pointerId); state.slideSuppressed.handbrake.delete(pointerId); state.slideSuppressed.run.delete(pointerId); for (const k of EDGE) state.slideEdge[k].delete(pointerId); // نفس الإصبع لا يعلّق زرار تاني في النواة النقية
    delete state.steerDrag[pointerId]; if (samePid(state.steerPointer, pointerId)) state.steerPointer = latestSteerPointer(state); // أحدث صباع توجيه باقي بـseq // رفع الأخير يرجع لقيمة صباع التوجيه الباقي
    if (state.steerStash) delete state.steerStash[pointerId]; // رفع الصباع ينهي ذاكرة الانزلاق
    if (oppGear324 && oppPids324.length && state.held.clutch?.size > 0) { const pid324 = oppPids324[0]; (state.gearFired252 ??= new Set()).add(pid324); if (state.fired.length < 32) { state.fired.push(oppGear324); state.firedSeq = (state.firedSeq || 0) + 1; } else state.firedDropped = (state.firedDropped || 0) + 1; } /* r324 غيار معاكس ممسوك ومنوّر كان ميتًا بعد رفع الغيار الأول والدبرياش لسه مدوس */
    if (state.wheel?.pointer === null && state.wheel.value !== 0 && !state.held.left.size && !state.held.right.size) state.wheel.returning310 = true; /* r324 توجيه شبحي بعد رفع زر التوجيه وطارة راجعة وقفت عنده */
    state.lastSteer = state.held.left.size && state.held.right.size ? state.lastSteer
      : state.held.right.size ? 1 : state.held.left.size ? -1 : 0; // أي إفلات يعيد الحساب: انزلاق لزر تاني لا يعلّق توجيه
  }
  return state;
}
// Mode switch (drive <-> foot) must not kill a finger that is still
// physically down on a shared pedal/direction button (r156 live: walk
// speed 0, taxi distance stuck at 2 m after exiting — a full reset on
// setMode erased the held forward/gas pointer and no new pointerdown
// ever arrives for a finger that never lifted, so walking/driving
// stayed dead until lift + re-press). The same four buttons mean
// gas/brake/steer driving and forward/back/strafe on foot, so their
// held pointers carry over. Mode-only state does not: clutch (hidden
// on foot), run latch, edge buttons and steer drag are cleared, and
// the handbrake latch (parking state) is preserved as before.
export function reduceModeSwitch(state, toDrive332 = false) { /* r332 اتجاه التبديل: ركوب غير نزول */
  if (!state?.held || !state?.edge) return state;
  /* r208 إصبع على جري يركب فيصير فوق خانة فرامل يد: حركة صغيرة كانت تشدها بلا دوسة؛ ميت حتى الرفع */
  if (!(state.deadUntilUp208 instanceof Set)) state.deadUntilUp208 = new Set();
  for (const k of ['clutch', 'run', 'handbrake']) for (const pid of state.held[k] ?? []) state.deadUntilUp208.add(pid);
  for (const k of EDGE) for (const pid of state.edge[k] ?? []) state.deadUntilUp208.add(pid); // r220 إصبع غيار/كلاكس نازل كان يتحول لجري بعد النزول من العربية بالانزلاق
  for (const k of EDGE) for (const pid of state.slideEdge?.[k] ?? []) state.deadUntilUp208.add(pid); /* r300 إصبع slideEdge كان يسوق بلا دوسة جديدة بعد تبديل الوضع */
  for (const pid of state.greyInteractPids300 ?? []) state.deadUntilUp208.add(pid);
  { const shared310 = new Set(); for (const k of ['gas','brake','left','right']) for (const pid of state.held[k] ?? []) shared310.add(pid); for (const pid of state.active ?? []) if (!shared310.has(pid)) state.deadUntilUp208.add(pid); if (toDrive332) { for (const pid of shared310) state.deadUntilUp208.add(pid); for (const k of ['gas','brake','left','right']) state.held[k]?.clear(); } } /* r332 ركوب وإصبع مشي نازل كان ينطلق بنزين/ريفرس/لفة فورًا بلا دوسة جديدة: الحفظ للاتجاهين كان لاتجاه النزول بس */ /* r310 إصبع active-only كان ينجو من تبديل الوضع ويفعّل زر الوضع الجديد بالانزلاق */
  for (const k of ['clutch', 'run', 'handbrake']) state.held[k]?.clear();
  for (const k of EDGE) state.edge[k]?.clear();
  for (const k of EDGE) state.slideEdge?.[k]?.clear();
  state.slideHeld?.handbrake?.clear(); state.slideHeld?.run?.clear();
  state.slideSuppressed?.handbrake?.clear(); state.slideSuppressed?.run?.clear();
  state.runLatch = false; state.fired = [];
  /* r202 سحب توجيه تناظري كان يموت عند تبديل drive/foot فيقفز -0.5 ل-1 وإصبع نازل لا يسحب بعدها */ if (!state.held.left?.size && !state.held.right?.size) { state.steerDrag = {}; state.steerStash = {}; state.steerPointer = null; } state.wheel = { value: 0, pointer: null, startX: 0, startValue: 0 }; // r205 طارة السواقة لا تسرب للمشي
  state.edgeOrigin?.clear();
  // r197 إصبع نازل فعليًا على زر خاص بالوضع القديم يفضل حيًا للانزلاق:
  // إعادة بناء active من المشتركة بس كانت تموّته حتى الرفع وإعادة الدوس
  if (!(state.active instanceof Set)) state.active = new Set();
  for (const k of ['gas', 'brake', 'left', 'right'])
    for (const pid of state.held[k] ?? []) state.active.add(pid);
  state.lastSteer = state.held.left?.size && state.held.right?.size ? state.lastSteer
    : state.held.right?.size ? 1 : state.held.left?.size ? -1 : 0;
  return state;
}
export function stepWheelReturn(state, dt) { const w = state?.wheel; if (!w || w.pointer !== null || !Number.isFinite(w.value)) return w?.value ?? 0;
  const drag314 = typeof dragOf === 'function' ? dragOf(state) : null; const target310 = drag314 && Number.isFinite(drag314.value) ? Math.max(-1, Math.min(1, drag314.value)) : state.held?.left?.size && state.held?.right?.size ? (Number.isFinite(state.lastSteer) ? Math.sign(state.lastSteer) : 0) : state.held?.left?.size ? -1 : state.held?.right?.size ? 1 : 0; /* r314 رجوع كان يتجاوز هدف سحب تناظري 0.2 إلى +1 ثم يقفز، وزرين معًا لصفر ثم قفزة */
  if (w.value === target310) { w.returning310 = false; return w.value; }
  const step = 2.2 * (Number.isFinite(dt) ? Math.min(0.1, Math.max(0, dt)) : 0);
  const d310 = target310 - w.value; w.value = Math.abs(d310) <= step ? target310 : Math.round((w.value + Math.sign(d310) * step) * 1000) / 1000;
  if (w.value === target310) w.returning310 = false;
  return w.value; }
export function deriveDriveInput(state) {
  if (!state?.held) return { gas: false, brake: false, handbrake: false, left: false, right: false, steer: 0, hornHeld: false, clutch: false };
  const h = state.held;
  const brake = (h.brake?.size ?? 0) > 0, leftOn = (h.left?.size ?? 0) > 0, rightOn = (h.right?.size ?? 0) > 0;
  const ls = Number.isFinite(state.lastSteer) ? Math.sign(state.lastSteer) : 0;
  const drag = dragOf(state); // الأحدث بـseq، بلا تخصيص كل فريم
  const wheelV = state.wheel && Number.isFinite(state.wheel.value) ? Math.min(1, Math.max(-1, state.wheel.value)) : 0;
  const steer = ((state.wheel?.pointer !== null && state.wheel?.pointer !== undefined) || state.wheel?.returning310) ? wheelV /* r324 قيمة طارة غير ممسوكة وغير راجعة لا تسوق أبدًا */ /* r310 أثناء رجوع الطارة تغلب زر التوجيه فلا قفزة */ /* r242 طارة ممسوكة في المنتصف كانت تسلّم لزر توجيه بقفزة كاملة */ /* r219 طارة في المنتصف/راجعة كانت تلغي أزرار التوجيه ثم قفزة */ // r205 طارة مسحوبة/راجعة تغلب أزرار التوجيه، والبنزين/الفرامل مستقلان
    : drag && Number.isFinite(drag.value) && (leftOn || rightOn) ? Math.min(1, Math.max(-1, drag.value))
    : (ls && (ls > 0 ? rightOn : leftOn) ? ls : 0) || ((rightOn ? 1 : 0) - (leftOn ? 1 : 0)); // تناظري كسر، وleft/right من إشارته توافقًا خلفيًا
  return { gas: (h.gas?.size ?? 0) > 0, brake, /* r219 كبت البنزين عند الفرامل كان يحوّل بنزين+فرامل لمس لريفرس أوتوماتيك: المضيف يبوّب throttle/reverse بنفسه */ handbrake: !!state.handbrakeLatch, /* r256 انزلاق إبهام الفرامل فوق فرامل اليد كان يشدها لحظيًا بصمت بلا لاتش ولا تحذير: دوسة مباشرة toggle بس (seq227) */ // دوسة فصل تفصل فورًا لا عند رفع الصباع // toggle: يفضل شغال بعد رفع الصباع لحد دوسة الفصل
           left: steer < 0, right: steer > 0, steer,
           hornHeld: (state.edge?.horn?.size ?? 0) > 0, clutch: (h.clutch?.size ?? 0) > 0 }; // كلاكس مستمر طول الضغط، لا نفخة واحدة
}
export function drainActions(state) { if (!state || !Array.isArray(state.fired)) return []; const a = state.fired; state.fired = []; state.firedDropped = 0; return a; } // firedDropped لكل drain لا تراكمي: قراءته مرتين لا تعدّ نفس الضياع
// اصطلاح الزاوية: cameraYaw صفر = قدام +Z (heading البطل atan2(vx,vz))، عكس قدام عربية
// index.html ‏(-sin heading,-cos heading). تمرير heading العربية كما هو يمشي البطل للخلف:
// استعمل heroYawFromHeading(heading) أو مرّر gameHeading في hero-controller.step.
export function heroYawFromHeading(heading) { return Number.isFinite(heading) ? heading + Math.PI : 0; }
// نفس الأزرار تمشي البطل على رجليه: بنزين=قدام، فرامل=ورا، توجيه=جنب، وجري بزر 🏃
export function deriveHeroInput(state, cameraYaw = 0, out = null) { // out اختياري لخدش hero-controller: الافتراضي كائن جديد كما كان
  if (!state?.held) { if (out) { out.x = 0; out.z = 0; out.run = false; return out; } return { x: 0, z: 0, run: false }; }
  const h = state.held;
  const leftOn = (h.left?.size ?? 0) > 0, rightOn = (h.right?.size ?? 0) > 0;
  const ls = Number.isFinite(state.lastSteer) ? Math.sign(state.lastSteer) : 0;
  const drag = dragOf(state); // الأحدث بـseq، بلا تخصيص كل فريم
  const lx = drag && Number.isFinite(drag.value) && (leftOn || rightOn) ? Math.min(1, Math.max(-1, drag.value))
    : (ls && (ls > 0 ? rightOn : leftOn) ? ls : 0) || ((rightOn ? 1 : 0) - (leftOn ? 1 : 0)); // مشي جانبي هادي تناظري
  const lz0 = (h.brake?.size ?? 0) > 0 ? -1 : ((h.gas?.size ?? 0) > 0 ? 1 : 0); // فرامل تغلب بنزين زي القيادة
  let lxS = lx * 0.8, lz = lz0 < 0 ? lz0 * 0.55 : lz0; // رجوع وجنب أبطأ من القدام زي جسم حقيقي
  const yaw = Number.isFinite(cameraYaw) ? cameraYaw : 0;
  const c = Math.cos(yaw), s = Math.sin(yaw); // قدام = اتجاه الكاميرا، لا محور عالم ثابت
  // r68 قطري-للخلف كان يجري 4.06م/ث (مقدار 0.971) رغم إن الرجوع الصرف 0.55: قياس المتجه لأكبر مكوّن، فالقطري لا يتجاوز أسرع محوريه
  const capMag = Math.max(Math.abs(lxS), Math.abs(lz)), rawMag = Math.hypot(lxS, lz);
  if (rawMag > capMag && rawMag > 0) { const k = capMag / rawMag; lxS *= k; lz *= k; }
  const mag = Math.max(1, Math.hypot(lxS, lz)); // قطري قدام مطبّع بلا تضخيم جزئي: lx=0.3 سرعته جزئية
  const run = (state.slideHeld?.run?.size ?? 0) > 0 || !!state.runLatch;
  if (out) { out.x = (lz * s - lxS * c) / mag; out.z = (lz * c + lxS * s) / mag; out.run = run; return out; }
  return { x: (lz * s - lxS * c) / mag, z: (lz * c + lxS * s) / mag, run }; // يمين الشاشة (-cos,sin): الصيغة القديمة كانت معكوسة ضد الكيبورد (جولة 52)
}

// كابشن زر التفاعل (جولة 60، مراجعة لاعب): القص الأعمى عند 14 حرفًا كان
// يحوّل «فوّل 10.0ل بـ180ج» إلى «فوّل 10.0ل بـ1» — سعر كاذب على الزر نفسه،
// ويحذف سعر الشراء كله. السعر (ذيل «بـ…ج») يُحفظ كاملًا ويُختصر الرأس
// بعلامة حذف معلنة، وبلا سعر تُعلن العلامة أن النص مقصوص لا مكتمل.
export function interactCaption(fullLabel) {
  const raw = String(fullLabel ?? '').trim();
  const cashDebt = raw.match(/^(?:فوّل|جركن|تفويل)\s*(\d+(?:\.\d+)?)ل\s*:\s*(\d+(?:\.\d+)?)ج نقدًا\s*\+\s*(\d+(?:\.\d+)?)ج دين/);
  if (cashDebt) return `${cashDebt[1]}ل ${cashDebt[2]}+${cashDebt[3]}جد${/طوارئ/.test(raw) ? '⚠' : ''}`.slice(0, 14); // r70 نقدي ودين ولترات وطوارئ على الزر لا إخفاء
  const fuelDebt = raw.match(/^(?:فوّل|جركن|تفويل)\s*(\d+(?:\.\d+)?)ل\s*(?:بـ|بالدين\s*)(\d+(?:\.\d+)?)ج(?:\s*\+\s*(\d+(?:\.\d+)?)ج دين| دين)?/);
  if (fuelDebt && (fuelDebt[3] || /دين/.test(raw))) return fuelDebt[3] ? `${fuelDebt[1]}ل: ${fuelDebt[2]}+${fuelDebt[3]}دين` : `${fuelDebt[1]}ل: ${fuelDebt[2]}ج دين`; // r69 لترات ونقدي ودين كاملون على الزر لا «فوّ…+180ج دين»
  const chars = [...raw];
  if (chars.length <= 14) return chars.join('');
  const text = chars.join('');
  const split79 = text.match(/بـ(\d+(?:\.\d+)?)ج\s*\+\s*(\d+(?:\.\d+)?)ج دين/);
  if (split79) { const tail79 = text.slice(split79.index + split79[0].length); const keep79 = tail79.match(/\(\+(\d+) طاقة\)/) ? `+${tail79.match(/\(\+(\d+) طاقة\)/)[1]}⚡` : /🏠/.test(tail79) ? '🏠' : '';
    const suffix79 = `${split79[1]}+${split79[2]}دين${keep79 ? ' ' + keep79 : ''}`; const head79 = [...text.slice(0, split79.index).trimEnd()];
    if (!head79.length || [...suffix79].length >= 13) return suffix79; // r79 كاش+دين كاملان: 800 ما تبقاش 8
    return head79.slice(0, 13 - [...suffix79].length).join('') + '…' + suffix79; }
  const price = text.match(/\+\s*\d+(?:\.\d+)?ج دين/) || text.match(/(?:بـ|بالدين\s*)\d+(?:\.\d+)?ج/); // r67 «لتر طوارئ بالدين 18ج» سعرها كان يختفي كله
  if (price && price.index > 0) {
    const tail = text.slice(price.index + price[0].length).trim();
    const keepM = tail.match(/\(\+(\d+) طاقة\)/);
    const keep = keepM ? `+${keepM[1]}⚡` : /🏠/.test(tail) ? '🏠' : ''; // r70 ذيل طلبات البيت لا يضيع في القص // r68 ذيل أقصر بالعرض لا الحروف: «(طاقة +100)» و«طلبات البيت» كانا يدفعان السعر تحت ellipsis عند 48px // r67 ذيل مضغوط: السعر كامل لا «…5ج»
    const suffix = [...(price[0] + (keep ? ' ' + keep : ''))];
    const head = [...text.slice(0, price.index).trimEnd()];
    if (suffix.length >= 13) return suffix.join(''); // سعر+ذيل أهم من اسم مقصوص
    return head.slice(0, Math.max(1, 13 - suffix.length)).join('') + '…' + suffix.join('');
  }
  return chars.slice(0, 13).join('') + '…';
}

const BUTTONS = [ // [نوع، أيقونة، اسم، صغير، عنقود، صف] — دواسات في الركن دايمًا، بلا لفّ صفوف
  ['camera', '🎥', 'كاميرا', 1, 0, 0], ['horn', '📯', 'كلاكس', 1, 0, 0],
  ['signalLeft', '⇦', 'غماز شمال', 1, 0, 1], ['signalRight', '⇨', 'غماز يمين', 1, 0, 1], // صف صغير بعرض صف الكاميرا نفسه: عرض العنقود لا يزيد
  ['left', '◀', 'يسار', 0, 0, 2], ['right', '▶', 'يمين', 0, 0, 2],
  ['gearDown', '−', 'غيار أقل', 1, 1, 0], ['clutch', '🦶', 'دبرياش', 1, 1, 0], ['gearUp', '+', 'غيار أعلى', 1, 1, 0], /* r280 دبرياش في النص: انزلاقه لتنزيل الغيار كان يمر فوق gearUp فينقّل عكس المقصود ويقفل الثانية */ // r71 مانويل: صف مستقل فوق، لا فيض عرض (مراجعة HUD)
  ['handbrake', '🅿️', 'فرامل يد', 1, 1, 1], ['run', '🏃', 'جري', 1, 1, 1], ['interact', '✋', 'تفاعل', 1, 1, 1],
  ['brake', '▼', 'فرامل ورجوع', 0, 1, 2], ['gas', '▲', 'بنزين', 0, 1, 2],
];
const rescue326 = new WeakSet(); export const markRescueEvent326 = e => { if (e && typeof e === 'object') rescue326.add(e); return e; }; /* r326 إنقاذ هندسي بعلامة WeakSet داخلية لا علم قابل للتقليد */
const deadTouch = reason => ({ ok: false, reason, state: null, enabled: false, mode: 'drive',
  input: () => deriveDriveInput(null), heroInput: () => deriveHeroInput(null),
  get hornHeld() { return false; }, setEnabled: () => false, setMode: () => 'drive', clearLatches: () => false, setHandbrakeLatch: () => false, handbrakeLatch: false, setSignal: () => false, signal: 0, clearRunLatch: () => false, buzz: () => false, setBrakeLabel: () => false, lookEnabled: false, steerBarEnabled: false, setInteract: () => false, setLookSensitivity: () => false, setSettings: () => false, settings: null, addCallbacks: () => () => false, markRescueEvent: markRescueEvent326, destroy() {} }); /* r343 مقبض فاشل كان ناقص markRescueEvent */ // شكل آمن كامل: مضيف بلا فحص ok لا يقع
export function mountTouchControls(opts = {}) { const { doc = globalThis.document, onInput = null, onAction = null, onLook = null, lookSensitivity = 1, steerBar = true, settings = null } = (opts && typeof opts==='object') ? opts : {};
  if (!doc?.createElement || !doc.body) return deadTouch('no_dom');
  if (doc.getElementById?.('touha-drive')) return deadTouch('already_mounted');
  let createdStyle = null;
  if (!doc.getElementById?.('touha-drive-style')) {
    createdStyle = doc.createElement('style');
    createdStyle.id = 'touha-drive-style'; createdStyle.textContent = TOUCH_CONTROLS_CSS;
    (doc.head ?? doc.body).appendChild(createdStyle);
  }
  const state = createTouchInput();
  const root = doc.createElement('div'); root.id = 'touha-drive';
  const clusters = [doc.createElement('div'), doc.createElement('div')];
  const rows = clusters.map((c, ci) => { c.className = `td-cluster${ci ? ' td-right' : ''}`;
    const r = Array.from({length: 3}, () => doc.createElement('div')); // يمين مانويل/صغار/دواسات، شمال كاميرا/غماز/توجيه
    r.forEach((x, ri) => { x.className = ci && ri === 0 ? 'td-row td-manual-row' : !ci && ri === 1 ? 'td-row td-signal-row' : 'td-row'; c.appendChild(x); }); root.appendChild(c); return r; }); // r72 صف مانويل معروف للتخطيط لا صف فارغ يزحزح الشريط
  let enabled = true, mode = 'drive', customBrakeLabel = null;
  // إعدادات لاعب: حجم أزرار/اهتزاز/حساسية توجيه ونظر — تُضبط من موبايل البطل عبر mount
  const clampSens = v => Number.isFinite(v) ? Math.min(3, Math.max(0.3, v)) : null;
  const touchSettings = { buttonScale: 1, vibration: true, steerSensitivity: 1, lookSensitivity: clampSens(lookSensitivity) ?? 1, gearbox: 'auto' };
  let appliedScale = null; // مزامنة إعدادات كل فريم لا تبطل ستايل الشجرة بلا تغيير
  const applySettings = (partial = {}) => { if (!partial || typeof partial !== 'object') return { ...touchSettings };
    if (Number.isFinite(partial.buttonScale)) touchSettings.buttonScale = Math.min(1.3, Math.max(1, partial.buttonScale)) // تكبير بس: تصغير يكسر حد لمس 48px;
    if (typeof partial.vibration === 'boolean') touchSettings.vibration = partial.vibration;
    const ss = clampSens(partial.steerSensitivity); if (ss !== null) touchSettings.steerSensitivity = ss;
    const ls = clampSens(partial.lookSensitivity); if (ls !== null) { touchSettings.lookSensitivity = ls; lookSens = ls; }
    if (['auto','manual'].includes(partial.gearbox) && partial.gearbox !== touchSettings.gearbox) { touchSettings.gearbox = partial.gearbox;
      const dead220 = [...(state.held.clutch ?? []), ...(state.edge.gearUp ?? []), ...(state.edge.gearDown ?? []), ...(state.slideEdge.gearUp ?? []), ...(state.slideEdge.gearDown ?? [])]; /* r352 إصبع slideEdge غيار كان يسوق بالانزلاق بعد تبديل الفتيس */ // r220 المسح كان قبل الجمع فالحلقة تجمع من Sets فارغة وإصبع الدبرياش ينزلق لفرامل اليد بعد تبديل الفتيس
      state.held.clutch.clear(); state.edge.gearUp.clear(); state.edge.gearDown.clear(); state.slideEdge.gearUp.clear(); state.slideEdge.gearDown.clear(); // r85 دبرياش مخفي ممسوك وانزلاق إزاحة تخطيط يطلق غيارًا بلا دوسة
      if (!(state.deadUntilUp208 instanceof Set)) state.deadUntilUp208 = new Set(); for (const pid of dead220) state.deadUntilUp208.add(pid); applyMode(); emit(); } /* r219 تبديل فتيس بلا emit كان يعلق دبرياش المضيف، وإصبع غيار قديم يفعل الجديد بالانزلاق */ // أزرار مانويل تظهر/تختفي فورًا // r85 نفس القيمة لا applyMode: مزامنة كل فريم كانت تمسح كابشن «رجوع»
    if (touchSettings.buttonScale !== appliedScale) { try { root.style?.setProperty?.('--td-scale', String(touchSettings.buttonScale)); doc.documentElement?.style?.setProperty?.('--td-scale', String(touchSettings.buttonScale)); appliedScale = touchSettings.buttonScale; } catch {} } // مقياس على الجذر: حوار/تعب/لوحة موبايل تتحرك مع العنقود المكبر
    return { ...touchSettings }; };
  const reducedMotion264 = () => { try { return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches; } catch { return false; } }; const buzz = ms => { if (touchSettings.vibration && !reducedMotion264()) { try { globalThis.navigator?.vibrate?.(ms); } catch {} } }; /* r264 تقليل حركة النظام كان يوقف الأنيميشن ويترك اهتزازًا ووميضًا */
  // مستمعون إضافيون: لمس مضيف متبنّى في mount لا يبتلع callbacks الشريحة بصمت،
  // والأصليون يبقون. نفس مرجع الدالة لا يُسجَّل مرتين فلا ازدواج أكشن.
  const extra = { onInput: new Set(), onAction: new Set(), onLook: new Set() };
  const dispatchLook = r => { try { onLook?.(r); } catch {} if (extra.onLook.size) for (const f of [...extra.onLook]) { try { f(r); } catch {} } };
  const flashTimers = {}; const flashState = {}; // وميض حي 240ms: emit التالي لا يمسحه قبل ما العين تشوفه
  const flash = (kind, cls = 'td-flash', tag = null) => { const b = btns[kind]; if (!b || destroyed || reducedMotion264()) return; /* r264 وميض تأكيد يقف مع تقليل الحركة */
    flashState[kind] = { cls, tag };
    for (const c of ['td-flash','td-reject','td-pulse']) b.className = b.className.replace(new RegExp('\\b'+c+'\\b','g'),'').trim();
    b.className = `${b.className} ${cls}`.trim(); if (btnView[kind]) { btnView[kind].cls = b.className; btnView[kind].flashCls = cls; }
    clearTimeout(flashTimers[kind]);
    flashTimers[kind] = setTimeout(() => { delete flashState[kind];
      b.className = b.className.replace(new RegExp('\\b'+cls+'\\b','g'),'').trim();
      if (btnView[kind]) { btnView[kind].cls = b.className; btnView[kind].flashCls = null; } }, 240); flashTimers[kind]?.unref?.(); }; // تأكيد مرئي بعد الرفع: td-on تحت الإبهام لا يكفي واهتزاز قد لا يوجد
  // مؤشر توجيه تناظري مرئي: الإيماءة كانت مخفية ورد الفعل ثنائيًا، فاللاعب يبالغ في اللف.
  // مطلق فوق عنقود التوجيه وارتفاعه محجوز بالرؤية لا التخطيط: لا قفزة ولا إزاحة دواسات،
  // ويصل للنسخة الحية بتحديث هذا الملف وحده (index يستورده أصلًا) بلا توصيل عند مختار.
  let steerBarEl = null, steerThumb = null, steerHintEl = null, steerHintTimer = null;
  let steerHintDone = false, steerHintExpired = false, steerHintTotalMs = 0, steerHintShows = 0, steerHintShownAt = 0; // r69 تراكم إظهار لا مؤقت يتصفر كل دوسة
  if (steerBar !== false) { steerBarEl = doc.createElement('div'); steerBarEl.id = 'touha-steerbar';
    steerBarEl.setAttribute?.('aria-hidden', 'true'); steerThumb = doc.createElement('i');
    steerThumb.style.left = '50%'; steerBarEl.appendChild(steerThumb); root.appendChild(steerBarEl);
    let steerHintSeen = false; try { steerHintSeen = !!globalThis.localStorage?.getItem('touha-steer-hint-v1'); } catch {}
    steerHintDone = steerHintSeen;
    if (!steerHintSeen) { steerHintEl = doc.createElement('div'); steerHintEl.id = 'touha-steer-hint';
      steerHintEl.textContent = 'دوس ◀▶ للفة كاملة، واسحب عكسها عشان تخففها'; steerHintEl.hidden = true;
      steerHintEl.setAttribute?.('aria-hidden', 'true'); root.appendChild(steerHintEl); } }
  const hideSteerHint = () => { if (steerHintEl && !steerHintEl.hidden && steerHintShownAt) { steerHintTotalMs += Date.now() - steerHintShownAt; steerHintShownAt = 0;
      if (steerHintTotalMs >= 6000 || steerHintShows >= 3) steerHintExpired = true; }
    if (steerHintEl) steerHintEl.hidden = true;
    if (steerHintTimer) { clearTimeout(steerHintTimer); steerHintTimer = null; } };
  const completeSteerHint = () => { if (steerHintDone) return; steerHintDone = true; hideSteerHint();
    try { globalThis.localStorage?.setItem('touha-steer-hint-v1', '1'); } catch {} };
  const btns = {}; const btnHandlers = {}; const btnList = []; const caps = {}; const icons = {}; const startX = new Map(); const lastHit = new Map();
  const geometricAction163 = (x, y) => { // r163 طبقة HUD فوق الزر تخطف elementFromPoint فيتحرر بنزين ممسوك رغم الصباع فوقه هندسيًا
    let best205 = null, bestD205 = Infinity; // r207 أقرب حافة لا أول تطابق: فجوة 7px بتوسيع 5 كانت ترجع فرامل بدل بنزين ويسار بدل يمين
    for (const [kind, b] of Object.entries(btns)) {
      if (b.hidden) continue;
      const r = b.getBoundingClientRect?.();
      if (r && x >= r.left - 5 && x <= r.right + 5 && y >= r.top - 5 && y <= r.bottom + 5) {
        const dx205 = Math.max(r.left - x, 0, x - r.right), dy205 = Math.max(r.top - y, 0, y - r.bottom);
        const d205 = dx205 * dx205 + dy205 * dy205;
        if (d205 < bestD205) { bestD205 = d205; best205 = kind; }
      }
    }
    return best205;
  };
  const evScratch = { type: '', pointerId: 0, control: null, dx: 0, sens: 1 }; // حدث خدش: reduce يقرأه متزامنًا ولا يحتفظ به، فلا كائن لكل pointermove
  const reduce = (type, pointerId, control, dx = 0, sens = 1) => {
    evScratch.type = type; evScratch.pointerId = pointerId; evScratch.control = control;
    evScratch.dx = dx; evScratch.sens = sens; reduceTouchEvent(state, evScratch); };
  const setHit = (pid, x, y) => { const p = lastHit.get(pid);
    if (p) { p.x = x; p.y = y; } else lastHit.set(pid, { x, y }); };
  const btnView = {}; let steerBarView = '', steerThumbLeft = '', steerThumbCls = null; // class الإبهام لا يُعاد كتابته مع كل خطوة left
  let interactCtx; const greyInteractPids = new Map(); /* r252 pid→وقت: دوسة رمادية قديمة كانت تطلق شراء/تفويل بعد 20ث */ // r85 إصبع نازل على رمادي يطلق مرة عند ظهور السياق
  // undefined=legacy يطلق دايمًا، null=مفيش سياق باهت، {label,icon}=فعل مفسّر
  let handbrakeWarned = false; // تحذير مرة واحدة لكل تشغيلة فرامل يد عند أول بنزين
  let lastFrozenCtx = null; // سياق مجمد بنفس المرجع كل فريم: فحص هوية بدل معالجة نص كل فريم
  let startWheelReturnRef330 = null; /* r330 مؤقت رجوع الطارة يبدأ من emit نفسه لا من مسار رفع واحد */
  const lastEmit = { init: false, bits: 0, steer: 0, buckets: '', fired: '', latches: 0 }; // r80 توقيع نصي: رقم مضغوط كان يعدي 2^53 فتضيع بتات غيار مع بنزين ممسوك ويفضل الزر منورًا مرفوعًا
  const emit = () => {
    if (state.wheel?.pointer == null && state.wheel?.returning310) startWheelReturnRef330?.(); /* r330 رفع زر التوجيه كان يعيد تسليح returning310 بلا مؤقت فيفضل steer لفة كاملة للأبد */
    const input = deriveDriveInput(state);
    let buckets = ''; for (const k of HOLD) buckets += Math.min(15, state.held[k].size) + ',';
    for (const k of EDGE) buckets += Math.min(15, state.edge[k].size) + '.' + Math.min(15, state.slideEdge[k]?.size || 0) + ',';
    buckets += (state.slideHeld.handbrake.size ? 1 : 0) + (state.slideHeld.run.size ? 2 : 0); // r80 حقني فعلًا كنص: الترميز الرقمي r76 تجاوز 2^53 فابتلع تغيير غيار صغير
    const bits = (input.gas?1:0) | (input.brake?2:0) | (input.handbrake?4:0) | (input.left?8:0) | (input.right?16:0) | (input.hornHeld?32:0) | (input.clutch?64:0);
    const fired = (state.firedSeq || 0) + ':' + (state.fired.length ? state.fired.join(',') : ''); // r76 إعادة دوسة بنفس pointerId بعد إفلات ضائع لا تُبتلع بتطابق النص
    const latches = (state.wheel?.pointer != null ? 16 : 0) | (state.runLatch?1:0) /* r242 إمساك طارة في المنتصف كان لا يظهر شريط التوجيه */ | (state.handbrakeLatch?2:0) | ((state.signal===-1?1:state.signal===1?2:0)<<2); // مرآة غماز تغيّر التوقيع فلا تُبتلع إعادة الرسم // run/شكل الزر تغيير حقيقي ولو مدخل القيادة ثابت
    if (lastEmit.init && lastEmit.bits === bits && lastEmit.steer === input.steer && lastEmit.buckets === buckets
        && lastEmit.fired === fired && lastEmit.latches === latches) return; // pointerup ثم lostcapture: إبلاغ واحد
    lastEmit.init = true; lastEmit.bits = bits; lastEmit.steer = input.steer;
    lastEmit.buckets = buckets; lastEmit.fired = fired; lastEmit.latches = latches;
    if (flashState.handbrake?.tag === 'warn' && !input.gas) { delete flashState.handbrake; clearTimeout(flashTimers.handbrake); } // تحذير فرامل اليد ينتهي برفع البنزين، لا يبدو مكررًا
    const steering = state.held.left.size > 0 || state.held.right.size > 0 || state.wheel?.pointer != null || (state.wheel?.value ?? 0) !== 0;
    if (steerBarEl) { const vis = steering ? 'visible' : 'hidden';
      if (vis !== steerBarView) { steerBarView = vis; steerBarEl.style.visibility = vis; }
      if (steering && steerThumb) { const qSteer = Math.round(input.steer * 200) / 200; const barW = steerBarEl.clientWidth || 138; const left = `translate(calc(-50% + ${(qSteer * (barW / 2 - 9)).toFixed(1)}px),-50%)`; // r76 transform بالبكسل لا left: لا layout مع كل pointermove، ونسبة transform لعرض الإبهام لا الشريط
        if (left !== steerThumbLeft) { steerThumbLeft = left; steerThumb.style.transform = left; }
        const cls = Math.abs(input.steer) < 0.08 ? 'td-center' : '';
        if (cls !== steerThumbCls) { steerThumbCls = cls; steerThumb.className = cls; } } } // أخضر في deadzone: العجل مستقيم
    if (steerHintEl && !steerHintDone && !steerHintExpired) {
      // فحص الحوار كسول: كان getElementById+trim كل emit والتلميح معلّق، وهو لا يلزم إلا لحظة الإظهار
      let dlg45 = false;
      if (steering && steerHintEl.hidden) { try { const d = doc.getElementById?.('dialogue');
        dlg45 = !!(d && d.style?.display !== 'none' && (d.textContent || '').trim()); } catch {} } // تلميح فوق حوار جيران يغطي نصه أول 6ث: يتأجل ولا يحترق مؤقته
      if (steering && steerHintEl.hidden && !dlg45) { steerHintEl.hidden = false; steerHintShows++; steerHintShownAt = Date.now();
        if (!steerHintTimer) { steerHintTimer = setTimeout(() => { steerHintExpired = true; hideSteerHint(); }, Math.max(250, 6000 - steerHintTotalMs)); // r69 مجموع 6ث أو 3 إظهارات وينتهي
          steerHintTimer?.unref?.(); } } // المؤقت يخفيه هذه الجلسة فقط ولا يحرق علم أول سحبة ناجحة
      else if (!steering && !steerHintEl.hidden) hideSteerHint(); // مؤقت لا يحترق والتلميح مخفي
    }
    for (let bi = 0; bi < btnList.length; bi++) { const entry = btnList[bi], kind = entry[0], b = entry[1], isHold = entry[2];
      let active = kind === 'handbrake' ? state.handbrakeLatch : kind === 'run' ? (state.runLatch || state.slideHeld.run.size > 0) /* r349 جري بالانزلاق شغال وزرّه كان مطفيًا وaria-pressed كاذبة */ : (isHold ? [...state.held[kind]].some(p => !state.slideSuppressed[kind]?.has(p)) : state.edge[kind].size > 0 || state.slideEdge[kind]?.size > 0); /* r264 انزلاق فوق فرامل يد/جري كان ينوّرهما وaria-pressed=true وهما غير مشدودين؛ التنوير من اللاتش بس */ // فرامل يد toggle منوّرة طول ما هي شغالة
      if (kind === 'gas' && input.brake) active = false;
      if (kind === 'interact' && interactCtx === null) active = false; // r69 انزلاق لزر بلا سياق لا ينوّره كأنه شغال // فرامل تغلب بنزين: لا زر منوّر وهو مغلوب
      if (kind === 'left' || kind === 'right') active = (kind === 'left' ? input.steer < 0 : input.steer > 0);
      if (kind === 'signalLeft' || kind === 'signalRight') active = active || state.signal === (kind === 'signalLeft' ? -1 : 1); // منوّر طول ما الغماز شغال عند المضيف، لا لحظة الدوسة بس // التنوير يتبع إشارة steer لا صباع البداية، والحياد بلا تنوير
      // سلسلة الكلاس تُبنى فقط حين تتغير مدخلاتها (active/idle/flash): سحب توجيه كان يعيد بناء 9 سلاسل+trim كل pointermove
      const idle = kind === 'interact' && interactCtx === null;
      const flashCls = flashState[kind] ? flashState[kind].cls : null;
      let view = btnView[kind];
      if (!view) view = btnView[kind] = { cls: null, pressed: null, active: null, idle: null, flashCls: undefined };
      if (view.active !== active || view.idle !== idle || view.flashCls !== flashCls) {
        const cls = `${b.dataset.small ? 'td-small' : ''}${active ? ' td-on' : ''}${idle ? ' td-idle' : ''}${flashCls ? ' ' + flashCls : ''}`.trim();
        if (view.cls !== cls) { view.cls = cls; b.className = cls; }
        view.active = active; view.idle = idle; view.flashCls = flashCls;
      }
      if (view.pressed !== active) { view.pressed = active; if (['handbrake','run','signalLeft','signalRight'].includes(kind)) b.setAttribute?.('aria-pressed', String(active)); } /* r214 aria-pressed على 11 زرًا لحظيًا: قارئ الشاشة يسمع مضغوط مع كل دوسة بنزين */
    }
    if (!state.handbrakeLatch) handbrakeWarned = false;
    else if (mode === 'drive' && input.gas && !handbrakeWarned) /* تحذير لا يتحرق على الرجلين */ { handbrakeWarned = true; flash('handbrake', 'td-reject', 'warn'); buzz(25); } // toggle منسية: العربية تزحف واللاعب لا يعرف ليه؛ وميض+اهتزاز مرة لكل تشغيلة بلا تغيير قيادة
    const actions = drainActions(state); // قبل onInput: تعطيل المضيف جواه لا يمسح أكشن الكلاكس
    try { onInput?.(input); } catch {}
    if (extra.onInput.size) for (const f of [...extra.onInput]) { try { f(deriveDriveInput(state)); } catch {} } // مستمع عطّل داخل emit: الباقي ياخد صفر لحظي لا بنزين شبحي
    for (const a of actions) { if (destroyed) break; /* r337 أكشن مصرّف كان يبتلع لو onInput عطّل اللمس */ /* r247 أكشن كان يسلَّم بعد بوز/تعطيل داخل onInput */ try { onAction?.(a); } catch {}
      if (extra.onAction.size) for (const f of [...extra.onAction]) { if (destroyed) break; try { f(a); } catch {} } }
  };
  BUTTONS.forEach(([kind, label, aria, small, cluster, row]) => {
    const isEdge = EDGE.includes(kind), isDriveKind = kind === 'gas' || kind === 'brake' || kind === 'left' || kind === 'right';
    const b = doc.createElement('button');
    b.type = 'button'; b.dataset.action = kind;
    const iconNode = doc.createTextNode ? doc.createTextNode(label) : { textContent: label };
    b.appendChild?.(iconNode); icons[kind] = iconNode;
    const cap = doc.createElement('small'); cap.textContent = kind === 'brake' ? 'فرامل/رجوع' : kind === 'signalLeft' ? 'شمال' : kind === 'signalRight' ? 'يمين' : aria;
    if (kind === 'brake') cap.style.fontSize = 'calc(11px*var(--tp-text,1))'; /* seq874 كابشن فرامل مقروء على دواسة 68px */ b.appendChild?.(cap); caps[kind] = cap; // مرجع caption/أيقونة: setInteract يبدل بلا مسح الزر، و«فرامل ورجوع» كاملة في aria-label
    if (small) { b.dataset.small = '1'; b.className = 'td-small'; }
    b.setAttribute?.('aria-label', aria); if (['handbrake','run','signalLeft','signalRight'].includes(kind)) b.setAttribute?.('aria-pressed', 'false');
    const handler = type => e => {
      if (destroyed) return;
      if (e.isTrusted === false && !rescue326.delete(e)) return; /* r332 علامة إنقاذ كانت قابلة لإعادة الإرسال فتدوس الزر تاني بلا إصبع: تستهلك مرة واحدة */ /* r326 علم __yaRescue275 كان بابا خلفيا لأي حدث مصنع يسوق بلا إصبع */ /* r280 اصطناعي كان محجوبًا عند down بس: رفع/حركة اصطناعية تحرر بنزينًا حقيقيًا ومسافة اصطناعية تشغله */ /* r275 إنقاذ هندسي من دوسة حقيقية كان ميتًا برفض الاصطناعي نفسه */ /* r269 دوسة اصطناعية كانت تسوق وتعلق بنزين بلا رفع */
      if (type === 'down' && (b.hidden || root.inert || root.closest?.('[inert]'))) { e.preventDefault?.(); return; } /* r343 دوسة إنقاذ على زر مخفي/جذر inert كانت تبدّل لاتش */
      if (!enabled) { if (type === 'down') e.preventDefault?.(); return; } // بلا فوكس/ماوس شبحي على زر معطّل
      if (type==='down' && e.button !== undefined && e.button !== 0) return; // كليك يمين لا يسوق
      if (type === 'down' && e.pointerType === 'touch' && ((e.width ?? 0) > 60 || (e.height ?? 0) > 60)) { const pid354 = e.pointerId ?? 0; reduce('up', pid354, kind); emit(); e.preventDefault?.(); return; } /* r354 راحة يد بنفس pid بعد رفع ضائع كانت تسيب بنزينًا عالقًا */ // r85 راحة يد 90×90 كانت تبدّل فرامل اليد: هندسة تلامس كبيرة لا لاتش/edge
      if (type === 'down' && kind === 'interact' && interactCtx === null) { const pid349 = e.pointerId ?? 0; for (const k343 of HOLD) state.held[k343].delete(pid349); for (const k349 of EDGE) { state.edge[k349]?.delete(pid349); state.slideEdge[k349]?.delete(pid349); } state.slideHeld.handbrake.delete(pid349); state.slideHeld.run.delete(pid349); state.slideSuppressed.handbrake.delete(pid349); state.slideSuppressed.run.delete(pid349); delete state.steerDrag[pid349]; if (state.steerStash) delete state.steerStash[pid349]; if (samePid(state.steerPointer, pid349)) state.steerPointer = latestSteerPointer(state); if (state.wheel?.pointer != null && String(state.wheel.pointer) === String(pid349)) { state.wheel.pointer = null; state.wheel.returning310 = true; } state.deadUntilUp208?.delete(pid349); state.gearFired252?.delete(pid349); startX.delete(pid349); lastHit.delete(pid349); state.lastSteer = state.held.right.size ? 1 : state.held.left.size ? -1 : 0; emit(); /* r349 دوسة رمادية بإعادة استعمال pointerId كانت تسيب توجيهًا مجمّدًا/كلاكسًا شبحيًا/انزلاقًا ميتًا */ /* r343 دوسة رمادية بنفس pointerId البنزين كانت تسيب دواسة عالقة */ e.preventDefault?.(); buzz(15); flash(kind, 'td-reject'); try { b.setPointerCapture?.(e.pointerId); } catch {} state.active.add(e.pointerId ?? 0); state.edgeOrigin.set(e.pointerId ?? 0, 'interact'); greyInteractPids.set(e.pointerId ?? 0, Date.now()); return; } // r85 أصل رمادي لم يطلق قط يُتتبع // r76 إصبع على تفاعل رمادي ينزلق لبنزين زي باقي الأزرار، بلا إطلاق // مفيش سياق: وميض رفض مرئي + اهتزاز، بلا إطلاق ولا فوكس
      if (type === 'down') lastHit.delete(e.pointerId ?? 0); // أول حركة تُفحص مرة، والثبات بعدها بلا hit-test
      if (type === 'down' && (kind === 'left' || kind === 'right')) startX.set(e.pointerId ?? 0, e.clientX ?? 0);
      if (type==='up' && e.button !== undefined && e.button !== 0) return; // إفلات يمين لا يقتل بنزين شمال ممسوك (نفس pointerId)
      if (type === 'lostcapture' && (e.buttons ?? 0) > 0 && state.active.has(e.pointerId ?? 0)) return; // r167 فقدان التقاط والماوس/الصابع لسه دايس لا يحرر بنزين/قدام؛ التحرير الحقيقي pointerup/cancel العام وblur/بوز
      if (type === 'down') { try { b.setPointerCapture?.(e.pointerId); } catch {} e.preventDefault?.(); }
      const edgeWas = isEdge && state.edge[kind].size > 0;
      reduce(type, e.pointerId ?? 0, kind);
      emit(); // الإدخال يوصل المضيف أولًا: اهتزاز/تلميح بعده لا قبله
      if (type === 'down' && enabled && !destroyed) { buzz(8); if (isDriveKind) scheduleHint(); } // أول إدخال قيادة = بداية لعب: تلميح النظر يظهر دلوقتي لا في القائمة
      if (type === 'up') { try { if (![...state.active].some(p => String(p).startsWith('kbd:'))) b.blur?.(); } catch {} } /* r337 رفع ماوس كان يقتل مسافة كيبورد ممسوكة */ // r69 مسافة بعد نقر زر لا تكرره بدل فرامل اليد
      if (edgeWas && type === 'up') flash(kind); // دوسة خاطفة تترك أثرًا بعد الرفع، بلا إعادة إطلاق
    };
    b.addEventListener('pointermove', e => { // الالتقاط يوجّه الحركة لزر البداية: اختبر اللي تحت الإصبع فعليًا
      if (destroyed || !enabled) return; if (root.inert || root.closest?.('[inert]')) { const pid351 = e.pointerId ?? 0; if (e.isTrusted !== false && state.active.has(pid351)) { reduce('up', pid351, kind); emit(); } return; } /* r352 inert كان يجمّد الانزلاق والدواسة تسوق عبر input() */ /* r349 */
      if (e.isTrusted === false && !rescue326.delete(e)) return; /* r332 علامة إنقاذ كانت قابلة لإعادة الإرسال فتدوس الزر تاني بلا إصبع: تستهلك مرة واحدة */ /* r326 علم __yaRescue275 كان بابا خلفيا لأي حدث مصنع يسوق بلا إصبع */ /* r285 انزلاق اصطناعي كان يقلب بنزين لفرامل */
      if ((e.pointerType === 'mouse' || e.pointerType === 'pen') && e.buttons === 0) { if (e.isTrusted && state.active.has(e.pointerId ?? 0)) { reduce('up', e.pointerId ?? 0, kind); emit(); } return; } /* r241 رفع ماوس ضائع بره النافذة كان يعلّق البنزين؛ حدث حقيقي بلا ضغط = تحرير، والاصطناعي متجاهَل */ /* r234 قلم hover بلا ضغط كان ينزلق بدواسة ممسوكة */ // r163 حركة اصطناعية بلا زر ماوس لا تنزلق ببنزين ممسوك؛ التحرير pointerup/cancel/blur
      // r158 لا تحرير عند pointermove بلا buttons: إمساك ماوس/لمس حي (seq789) كان يموت مع أول حركة اصطناعية buttons=0 فيفضل بنزين/قدام سرعة0؛ التحرير الحقيقي pointerup/cancel العام وblur
      const pid = e.pointerId ?? 0;
      if (!state.active.has(pid)) return; // انزلاق لفراغ ورجوع فوق الدواسة والصوبع نازل يرجّعها، لا رفع وضغط جديد
      const lastP = lastHit.get(pid);
      const farHit = !lastP || Math.hypot((e.clientX ?? 0) - lastP.x, (e.clientY ?? 0) - lastP.y) >= 8;
      if (state.steerDrag[pid] && startX.has(pid)) {
        let tgtS = null;
        if (farHit) { // لا تقدّم المرساة قبل قبول النقل: انزلاق بطيء مرفوض عند الحافة كان يجمّد الدواسة الغلط
          let elS = null; try { elS = doc.elementFromPoint?.(e.clientX, e.clientY); } catch {}
          { const ob343 = elS?.closest?.('button[data-action]'); tgtS = (ob343 && Object.values(btns).includes(ob343)) ? ob343.dataset.action : geometricAction163(e.clientX, e.clientY); } /* r343 عنصر مضيف بـdata-action معروف كان يشغّل فرامل */ if (tgtS && !HOLD.includes(tgtS) && !EDGE.includes(tgtS)) tgtS = geometricAction163(e.clientX, e.clientY); // r167 طبقة HUD بـdata-action غريب فوق الزر كانت تحرر توجيه/بنزين ممسوكًا رغم الصباع فوقه هندسيًا // r81 عنصر مضيف غريب بـdata-action لا يحرر البنزين
          if (tgtS && tgtS !== 'left' && tgtS !== 'right') { const rS = btns[tgtS]?.getBoundingClientRect?.();
            if (rS && (e.clientX < rS.left + 4 || e.clientX > rS.right - 4 || e.clientY < rS.top + 4 || e.clientY > rS.bottom - 4)) tgtS = null; } } // اختراق 4px قبل قطع التوجيه لزر حدث
        const curS = state.held.left.has(pid) ? 'left' : state.held.right.has(pid) ? 'right' : null;
        if (tgtS && tgtS !== curS && tgtS !== 'left' && tgtS !== 'right' && false) { /* r269 فرع ميت موثق: سحب توجيه لا ينزلق لدواسة */ /* r220 سحب توجيه يمينًا كان ينزلق للفرامل قبل اللفة الكاملة فيفرمل/يرجع وانت قصدك تلف: إصبع التوجيه يفضل توجيهًا لحد الرفع */ // شقيق التوجيه لا انزلاق: السحب التناظري يوصل للعكس عند 128px بلا قفزة لفة كاملة // إبهام وصل زرارًا تاني فعلًا: انزلاق لا سحب محبوس يكذب موضعه
          setHit(pid, e.clientX ?? 0, e.clientY ?? 0);
          reduce('slide', pid, tgtS);
          if (tgtS === 'left' || tgtS === 'right') startX.set(pid, e.clientX ?? 0); else startX.delete(pid);
          emit(); buzz(10); return; }
        if (farHit && tgtS !== null) setHit(pid, e.clientX ?? 0, e.clientY ?? 0); // بقاء على التوجيه: المرساة تتقدم فلا elementFromPoint كل حركة
        const dx = (e.clientX ?? 0) - startX.get(pid);
        if (Math.abs(dx) > 24) completeSteerHint();
        const prevSteer = state.steerDrag[pid].value;
        reduce('steerDrag', pid, null, dx, touchSettings.steerSensitivity);
        const nowSteer = state.steerDrag[pid]?.value ?? prevSteer;
        emit();
        if (prevSteer !== 0 && nowSteer === 0) buzz(6); // إحساس مركز: صفّرت العجل بلا ما تبص للشريط
        else if (Math.abs(prevSteer) < 1 && Math.abs(nowSteer) >= 1) buzz(12); // لفة كاملة
        return; } // سحب توجيه لا يعدي على slide
      if (!farHit) return; // إصبع ثابت/رعشة حدود: لا elementFromPoint ولا قلب دواسات؛ المرساة لا تتقدم عند رفض الاختراق فالحركة التالية ولو 1px تعيد الفحص
      let el = null; try { el = doc.elementFromPoint?.(e.clientX, e.clientY); } catch {}
      const ob343 = el?.closest?.('button[data-action]'); let target = (ob343 && Object.values(btns).includes(ob343)) ? ob343.dataset.action : geometricAction163(e.clientX, e.clientY); /* r343 */
      if (target && !HOLD.includes(target) && !EDGE.includes(target)) target = geometricAction163(e.clientX, e.clientY); // r167 زي فرع التوجيه: overlay غريب لا يحرر دواسة ممسوكة هندسيًا
      if (greyInteractPids.has(pid) && target !== 'interact') { greyInteractPids.delete(pid); if (state.edgeOrigin.get(pid) === 'interact') state.edgeOrigin.delete(pid); } /* lensFix148 إصبع رمادي انزلق بعيدًا لا يطلق تفاعلًا ولا يمسح دبرياش/فرامل يد */ let current = null; for (const k of EDGE) if (state.slideEdge[k]?.has(pid)) { current = k; break; } // r78 عضوية انزلاق الغيار أولًا: صباع الدبرياش فوق الغيار ورجوعه للدبرياش لازم يعدي على slide فيحرر الغيار، وإلا النقلة التانية ميتة
      if (!current) for (const k of HOLD) if (state.held[k].has(pid)) { current = k; break; }
      if (!current) for (const k of EDGE) if (state.edge[k].has(pid)) { current = k; break; } // r70 انزلاق من زر edge لفراغ يحرره لا تنوير أبدي
      if (target === current) { setHit(pid, e.clientX ?? 0, e.clientY ?? 0); return; }
      if (current && target && current !== target) { // اختراق 4px داخل الجار قبل النقل: فجوة ::after لا تقلب بنزين/فرامل مع كل رعشة
        const r = btns[target]?.getBoundingClientRect?.();
        if (r && (e.clientX < r.left + 4 || e.clientX > r.right - 4 || e.clientY < r.top + 4 || e.clientY > r.bottom - 4)) return; }
      if (!target && current) { // hysteresis: فجوة 8px بين الدواستين لا تقطع
        const r = btns[current]?.getBoundingClientRect?.();
        if (r && e.clientX >= r.left - 14 && e.clientX <= r.right + 14 && e.clientY >= r.top - 14 && e.clientY <= r.bottom + 14) return;
      }
      setHit(pid, e.clientX ?? 0, e.clientY ?? 0);
      reduce('slide', pid, target);
      if (target === 'left' || target === 'right') startX.set(pid, e.clientX ?? 0); // انزلاق لتوجيه: أصل سحب جديد فالتناظري يشتغل
      emit();
      if (target && HOLD.includes(target)) buzz(10);
    });
    b.addEventListener('pointerdown', handler('down'));
    b.addEventListener('pointerup', handler('up'));
    b.addEventListener('pointercancel', handler('cancel'));
    b.addEventListener('lostpointercapture', handler('lostcapture'));
    b.addEventListener('contextmenu', e => e.preventDefault?.());
    b.addEventListener('keydown', e => { if (e.isTrusted === false || b.hidden || root.inert || root.closest?.('[inert]')) return; /* r353 كيبورد زر مخفي كان يفعل كلاكس/جري/غيار بلا زر ظاهر */ /* r349 كيبورد زر ورا inert */ /* r291 Enter اصطناعي على زر بنزين مركّز كان يعلّقه للأبد */ if (e.key === ' ' || e.key === 'Enter') { e.preventDefault?.(); e.stopPropagation?.(); } if (destroyed || !enabled || e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return; // معطّل: مسافة لا تتسرب لفرامل يد المضيف
      e.preventDefault?.(); e.stopPropagation?.(); /* مسافة على زر مركّز لا تفعل فعلين: زر + فرامل يد مضيف */ if (kind === 'interact' && interactCtx === null) { buzz(15); flash(kind, 'td-reject'); return; } // بوابة التفاعل للكيبورد زي اللمس: Enter لا يتجاوز setInteract(null)
      reduce('down', 'kbd:' + e.key, kind); emit(); });
    b.addEventListener('keyup', e => { if (e.isTrusted === false) return; if (e.key === ' ' || e.key === 'Enter') e.stopPropagation?.(); if (destroyed || !enabled || e.key !== ' ' && e.key !== 'Enter') return;
      reduce('up', 'kbd:' + e.key, kind); emit(); });
    // نقل التركيز أثناء ضغط مسافة/Enter: keyup بيروح لعنصر تاني فالبنزين يعلق.
    // فقدان تركيز الزر يحرر ضغطة الكيبورد بتاعته فورًا.
    b.addEventListener('blur', e => { if (destroyed || e?.isTrusted === false) return; /* r352 */
      const bk = state.held[kind] ?? state.edge[kind]; const had = bk?.has('kbd: ') || bk?.has('kbd:Enter');
      reduce('up', 'kbd: ', kind); reduce('up', 'kbd:Enter', kind); if (had) emit(); }); // بلا تغيير = بلا emit
    btns[kind] = b; btnHandlers[kind] = handler; btnList.push([kind, b, HOLD.includes(kind)]);
    rows[cluster][row].appendChild(b); // توجيه يسار، دواسات يمين تحت في الركن (direction:ltr)
  });
  let destroyed = false;
  const onBlur = e => { if (e && e.isTrusted === false) return; /* r352 blur مصنّع كان يقتل دواسة حقيقية */ startX.clear(); lastHit.clear(); greyInteractPids.clear(); /* r224 إصبع تفاعل رمادي قديم كان يطلق تفاعلًا ثانيًا */ endLook('blur'); reduce('blur', 0, null); emit(); };
  const onVis = () => { if (doc.hidden) { startX.clear(); lastHit.clear(); greyInteractPids.clear(); /* r231 إصبع رمادي نجا من إخفاء/بوز فأطلق تفاعلًا ثانيًا بلا دوسة */ endLook('hidden'); reduce('hidden', 0, null); emit(); } };
  const onKeyUp = e => { if (e.isTrusted === false) return; if (destroyed || (e.key !== ' ' && e.key !== 'Enter')) return;
    const had = anyPointer(state, 'kbd:' + e.key);
    if (had) { reduce('up', 'kbd:' + e.key, 'gas'); emit(); } }; // up واحد يحرر كل الحاويات: شبكة أمان أي keyup في المستند
  const onPointerEnd = e => { if (e.isTrusted === false) return; /* r285 رفع اصطناعي كان يحرر بنزينًا حقيقيًا */ if (destroyed || (e.type === 'lostpointercapture' && (e.buttons ?? 0) > 0)) return; // r167 التقاط ضاع والضغط حي: لا تحرير
    if (e.type !== 'pointercancel' && e.type !== 'lostpointercapture' && e.button !== undefined && e.button !== 0) return; // pointercancel زرّه -1: تجاهله يعلّق دواسة لو فشل الالتقاط ورفع الإصبع بره الزر
    const pid = e.pointerId ?? 0; startX.delete(pid); lastHit.delete(pid); greyInteractPids.delete(pid); /* r231 رفع إصبع رمادي (ماوس pid=1 دائمًا) كان يسيبه مسجلًا للأبد فيطلق تفاعلًا مكررًا عند تغير السياق */
    try { lookEv.type = 'up'; lookEv.pointerId = pid; lookEv.x = e.clientX; lookEv.y = e.clientY; lookEv.pointerType = e.pointerType ?? null;
      const lr = reduceLookEvent(lookState, lookEv, lookSens); if (lr) dispatchLook(lr); } catch {} // r69 pointerup بره عنصر النظر ينهي السحبة لا يميتها للأبد
    if (state.wheel?.pointer != null && String(state.wheel.pointer) === String(pid)) { reduce('wheelUp', pid, null); startWheelReturn(); emit(); }
    { const edgeKind340 = EDGE.find(k => state.edge[k].has(pid) && state.edgeOrigin.get(pid) === k); if (anyPointer(state, pid)) { reduce('up', pid, 'gas'); emit(); if (edgeKind340 && e.type === 'pointerup') flash(edgeKind340); } } }; /* r342 شبكة الرفع capture كانت تحرر العضوية قبل معالج الزر فوميض التأكيد ميت */
  const onPointerMove247 = e => { if (destroyed || !e.isTrusted || (e.pointerType !== 'mouse' && e.pointerType !== 'pen') || e.buttons !== 0) return; const pid = e.pointerId ?? 0; if (anyPointer(state, pid) || (state.wheel?.pointer != null && String(state.wheel.pointer) === String(pid))) onPointerEnd({ type: 'pointerup', button: 0, pointerId: pid, clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType }); }; /* r247 رفع ماوس ضائع بعد فقدان الالتقاط كان يعلق البنزين/الطارة بره الزر نفسه */
  globalThis.addEventListener?.('pointermove', onPointerMove247);
  globalThis.addEventListener?.('pointerup', onPointerEnd, true); /* r337 شبكة رفع bubble كانت تموت ورا stopPropagation طبقة مضيف فبنزين عالق للأبد */
  globalThis.addEventListener?.('pointercancel', onPointerEnd, true); /* r337 */
  globalThis.addEventListener?.('lostpointercapture', onPointerEnd); // r167 up ضائع بره الزر لا يعلّق دواسة
  doc.addEventListener?.('visibilitychange', onVis);
  doc.addEventListener?.('keyup', onKeyUp);
  globalThis.addEventListener?.('blur', onBlur); globalThis.addEventListener?.('pagehide', onBlur); /* r285 bfcache بلا visibilitychange كان يرجع بحالة ممسوكة */
  let lastVW = globalThis.innerWidth ?? 0, lastVH = globalThis.innerHeight ?? 0;
  const onResize85 = () => { const w = globalThis.innerWidth ?? 0, h = globalThis.innerHeight ?? 0;
    const swapped330 = lastVW && lastVH && Math.abs(w - lastVH) <= Math.max(80, lastVH * 0.25) && Math.abs(h - lastVW) <= Math.max(80, lastVW * 0.25); const flipped = (lastVW > lastVH) !== (w > h) && swapped330; lastVW = w; lastVH = h; /* r330 تقسيم شاشة يعبر القطر بلا تدوير كان يقتل دواسات ممسوكة */
    if (flipped) onBlur(); /* r231 resize بلا قلب اتجاه كان يمسح مرساة الانزلاق فحركة 1px بعد انهيار شريط العنوان تنقل دواسة ثابتة لفرامل اليد */ }; // r85 انهيار شريط متصفح كان يقتل بنزين+نظر والإصبع نازل يموت حتى الرفع؛ التدوير بس يصفّر
  globalThis.addEventListener?.('resize', onResize85); // r81 تدوير/تقسيم شاشة: إحداثيات ما قبل التدوير كانت تقلب التوجيه لفة كاملة وإصبعك ثابت
  doc.body.appendChild(root);
  const legacyTouch = doc.getElementById?.('touha-touch'); const legacyHidden = legacyTouch?.hidden; if (legacyTouch) legacyTouch.hidden = true; // لا زرّي كلاكس مهما ترتيب التركيب
  const applyMode = () => { // جري على الرجلين بس، فرامل يد في العربية بس، وتسميات على قد الوضع
    if (btns.run) btns.run.hidden = mode !== 'foot';
    if (btns.handbrake) btns.handbrake.hidden = mode !== 'drive';
    if (btns.horn) btns.horn.hidden = mode !== 'drive'; // كلاكس على الرجلين = تكلّكس العربية عن بُعد
    for (const k of ['signalLeft','signalRight']) if (btns[k]) btns[k].hidden = mode !== 'drive'; // غماز على الرجلين بلا معنى، وصفه يختفي بفجوته
    for (const k of ['clutch','gearUp','gearDown']) if (btns[k]) btns[k].hidden = mode !== 'drive' || touchSettings.gearbox !== 'manual'; // r71
    root.className = [mode === 'drive' && touchSettings.gearbox === 'manual' ? 'td-manual' : '', mode === 'drive' ? 'td-signal' : '', enabled ? '' : 'td-disabled'].filter(Boolean).join(' '); // r73 applyMode كان يمسح td-disabled واللمس معطّل فيبتلع لمس المضيف // r72 تخطيط المانويل بسقوفه وحوارُه لا سقوف الأوتوماتيك
    const foot = mode === 'foot';
    if (caps.gas) caps.gas.textContent = foot ? 'قدام' : 'بنزين';
    if (caps.brake) { caps.brake.textContent = foot ? 'ورا' : (customBrakeLabel ?? 'فرامل/رجوع'); /* r85 كابشن مضيف لا يتمسح */ caps.brake.style.fontSize = 'calc(11px*var(--tp-text,1))'; /* seq874 */ } // r83 كابشن فرامل يكبر مع خط الوصول؛ الرجوع معلن بصريًا لا في aria بس
    btns.gas?.setAttribute?.('aria-label', foot ? 'قدام' : 'بنزين');
    btns.brake?.setAttribute?.('aria-label', foot ? 'ورا' : 'فرامل ورجوع');
  };
  applyMode();
  // منطقة نظر اختيارية: بلا onLook لا تُبنى أصلًا فالنسخة الشغالة لا تتغير.
  // z-index 7 تحت الأزرار (8) والموبايل (8) والبانر (11): السحب من فراغ الشاشة بس.
  // أي زر مضيف على الشاشة لازم z-index>=8 وإلا منطقة النظر تبلع دوسه.
  let lookSens = touchSettings.lookSensitivity; if (settings) applySettings(settings); else applySettings({});
  const lookState = createLookState(); let lookEl = null, hintEl = null, hintTimer = null, hintShowTimer = null, hintDone = false, hintExpired = false;
  const hideHint = () => { if (hintEl) hintEl.hidden = true; if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
    if (hintShowTimer) { clearTimeout(hintShowTimer); hintShowTimer = null; } };
  const scheduleHint = () => { if (!hintEl || hintDone || hintExpired || !enabled || hintShowTimer || (hintEl && !hintEl.hidden)) return;
    hintShowTimer = setTimeout(() => { hintShowTimer = null; if (!enabled || hintDone || destroyed) return;
      hintEl.hidden = false; hintTimer = setTimeout(() => { hintExpired = true; hideHint(); }, 6000); /* انتهاء مرة واحدة للجلسة لا تنغيص كل دوسة */ hintTimer?.unref?.(); }, 800); // تلميح نظر لا يظهر فوق قائمة معطّلة، ويتجدول عند التفعيل
    hintShowTimer?.unref?.(); };
  const lookEv = { type: '', pointerId: 0, x: 0, y: 0, pointerType: null }; // خدش نظر: reduceLookEvent يقرأ متزامنًا
  const endLook = type => { lookEv.type = type; lookEv.pointerId = 0; lookEv.x = undefined; lookEv.y = undefined;
    const r = reduceLookEvent(lookState, lookEv, lookSens); if (r) dispatchLook(r); };
  if (typeof onLook === 'function') {
    lookEl = doc.createElement('div'); lookEl.id = 'touha-look';
    lookEl.setAttribute?.('aria-hidden', 'true');
    const lookHandler = type => e => {
      if (e.isTrusted === false) return; /* r353 حدث نظر مصنّع كان يسمم مرساة السحب الحقيقي فتقفز الكاميرا */ if (destroyed || !enabled || root.inert || root.closest?.('[inert]')) { if (type === 'move' && lookState.pointer !== null && (e.pointerId ?? 0) === lookState.pointer) { lookState.lastX = e.clientX; lookState.lastY = e.clientY; } /* r354 أي مؤشر أثناء inert كان يلوث مرساة النظر فتقفز الكاميرا 29° */ return; } /* r349 إصبع نظر نازل قبل البوز كان يكمل تدوير الكاميرا وراها؛ المرساة تتحدث بلا قفزة عند الرجوع */ /* r285 نظر اصطناعي كان يدير الكاميرا ويقتل سحبًا حقيقيًا */
      if (type === 'move' && e.isTrusted !== false && e.pointerType && e.pointerType !== 'touch' && e.buttons === 0) /* r242 حركة نظر اصطناعية كانت تقتل سحبًا حقيقيًا */ { if (lookState.pointer !== null && lookState.pointerType !== 'touch' && (e.pointerId ?? 0) === lookState.pointer) endLook('reset'); return; } /* r353 مرور ماوس بلا ضغط كان يقتل سحب نظر بقلم آخر */ // r68 مرور ماوس على جهاز هجين لا يقتل سحب نظر بالإصبع // r67 إفلات ضائع بره النافذة: up بـpid صفر كان يُرفض فيموت النظر // ماوس/قلم بلا ضغط لا يدير الكاميرا
      if (type === 'down' && e.pointerType === 'touch' && ((e.width ?? 0) > 60 || (e.height ?? 0) > 60)) return; /* r252 راحة يد كانت تصبح مؤشر النظر وتدير الكاميرا */
      if (type === 'down' && (e.button ?? 0) !== 0) return; if (type === 'down') { const pid351 = e.pointerId ?? 0; if (state.active.has(pid351)) { reduce('up', pid351, 'gas'); startX.delete(pid351); lastHit.delete(pid351); greyInteractPids.delete(pid351); emit(); } if (state.wheel?.pointer != null && String(state.wheel.pointer) === String(pid351)) { state.wheel.pointer = null; state.wheel.returning310 = true; } } /* r352 دوسة نظر بنفس pid بعد رفع ضائع: بنزين عالق ونظر ميت وطارة مجمّدة */ // إصبع زر لا يتحول نظر
      if (type === 'down') { try { lookEl.setPointerCapture?.(e.pointerId); } catch {} e.preventDefault?.(); } // لا أحداث ماوس توافقية شبحية بعد لمسة النظر
      const coalesced = type === 'move' && e.getCoalescedEvents ? (() => { try { const c = e.getCoalescedEvents(); return c && c.length > 1 ? c : null; } catch { return null; } })() : null; // r69 سحبة سريعة لا تفقد دورانها لقص 160px
      if (coalesced) { for (const ce of coalesced) { lookEv.type = type; lookEv.pointerId = e.pointerId ?? 0; lookEv.x = ce.clientX; lookEv.y = ce.clientY; lookEv.pointerType = e.pointerType ?? null;
          const rc = reduceLookEvent(lookState, lookEv, lookSens); if (rc) dispatchLook(rc); }
        if (lookState.dist > 24 && !hintDone) { hintDone = true; hideHint(); try { globalThis.localStorage?.setItem('touha-look-hint-v1', '1'); } catch {} }
        return; }
      lookEv.type = type; lookEv.pointerId = e.pointerId ?? 0; lookEv.x = e.clientX; lookEv.y = e.clientY; lookEv.pointerType = e.pointerType ?? null;
      const r = reduceLookEvent(lookState, lookEv, lookSens);
      if (!r) return;
      if (lookState.dist > 24 && !hintDone) { hintDone = true; hideHint(); try { globalThis.localStorage?.setItem('touha-look-hint-v1', '1'); } catch {} } // أول سحبة ناجحة مرة واحدة: لا كتابة localStorage مع كل pointermove
      dispatchLook(r);
    };
    lookEl.addEventListener('pointerdown', lookHandler('down'));
    lookEl.addEventListener('pointermove', lookHandler('move'));
    lookEl.addEventListener('pointerup', e => { if (e.button !== undefined && e.button !== 0) return; lookHandler('up')(e); }); /* r247 إفلات يمين كان يقتل سحب نظر بالشمال */
    lookEl.addEventListener('pointercancel', lookHandler('cancel'));
    lookEl.addEventListener('lostpointercapture', e => { if ((e.buttons ?? 0) > 0) return; lookHandler('lostcapture')(e); }); /* r342 فقدان التقاط النظر والإصبع نازل كان يموّت السحب للأبد */
    lookEl.addEventListener('contextmenu', e => e.preventDefault?.()); // كليك يمين على فراغ لا يفتح قائمة متصفح فوق اللعبة
    doc.body.appendChild(lookEl);
    let seen = false; try { seen = !!globalThis.localStorage?.getItem('touha-look-hint-v1'); } catch {}
    if (!seen) { // إيماءة مخفية بلا تلميح = محدش هيكتشفها، زي التوجيه التناظري
      hintEl = doc.createElement('div'); hintEl.id = 'touha-look-hint'; hintEl.hidden = true;
      hintEl.textContent = 'اسحب على الشاشة عشان تبص حواليك 👀';
      doc.body.appendChild(hintEl); // لا جدولة عند التركيب: قعدة قائمة 7ث كانت تقتله قبل اللعب؛ أول دوسة قيادة تجدوله
    }
  }
  // r167 لعب حي r166: إمساك بنزين بالماوس 8ث وtouchGas=false طول الوقت.
  // الزر نفسه pointerdown أصلًا (لا touchstart وحده) والعنقود
  // pointer-events:none والزر auto، فالضربة كانت تموت قبل الزر: طبقة
  // سلبية (نظر/كانفس/خريطة) تخطف hit-test أو inert/overlay فوقه.
  // بديل هندسي: ضربة على هدف سلبي وإحداثياتها جوه زر HOLD مرئي
  // تُعامل كدوسة الزر نفسه بنفس المعالج والالتقاط، وهدف تفاعلي
  // حقيقي (موبايل/حوار) يحتفظ بدوستة، وinert (بوز/قبل البدء) يُحترم.
  const onDocPointerDown167 = e => {
    if (destroyed || !enabled || (e.isTrusted === false && !rescue326.has(e)) || (e.button ?? 0) !== 0) return; /* r343 إنقاذ هندسي معلّم كان ميتًا رغم المباشر شغال */ /* r269 هندسي اصطناعي لا يسوق */
    if (root.inert || root.closest?.('[inert]')) return;
    const t = e.target;
    if (t && root.contains?.(t)) return; // مسار الزر الطبيعي
    // r170 أي طبقة غير تفاعلية فوق الزر (HUD/حوار/شريط) لا تخطف الدوسة؛
    // الحوارات والموبايل والأزرار الحقيقية تحتفظ بدوستها.
    const interactive170 = t?.closest?.('button,input,select,textarea,a,[role="button"],[role="dialog"],[role="alertdialog"],#touha-phone,#yaLoader,#pause,#start,#yaDiag,#fallbackOffer,#touha-offer,#wheelHud');
    const passiveTarget = !interactive170;
    if (!passiveTarget) return;
    const kind = geometricAction163(e.clientX ?? -9999, e.clientY ?? -9999);
    // r214: EDGE كمان (interact=ركوب/غيار/غماز): دوسة هندسية على زر ظاهر
    // تحت طبقة سلبية (حوار/HUD) كانت تموت لأن الهندسي HOLD بس، فالركوب
    // يتعطل رغم الزر باين. حارس راحة اليد والرمادي جوه handler نفسه.
    if (!kind || !(HOLD.includes(kind) || EDGE.includes(kind)) || btns[kind]?.hidden) return;
    e.preventDefault?.(); e.stopPropagation?.();
    btnHandlers[kind]?.('down')(e);
  };
  // r205 سحب الطارة نفسها (#wheelHud في index): إصبع مستقل بالتقاط،
  // لا يمس held البنزين/الفرامل، والإفلات يرجّع القيمة تدريجيًا بمؤقت.
  let wheelTimer = null;
  const startWheelReturn = () => { if (wheelTimer || destroyed) return;
    wheelTimer = setInterval(() => { if (destroyed || state.wheel.pointer !== null || !state.wheel.returning310) { clearInterval(wheelTimer); wheelTimer = null; return; } /* r314 مؤقت رجوع كان يموت عند صفر فيعلّق التوجيه صفرًا وزر ممسوك */
      stepWheelReturn(state, 0.016); emit(); }, 16); wheelTimer?.unref?.(); }; startWheelReturnRef330 = startWheelReturn; if (state.wheel?.pointer == null && state.wheel?.returning310) startWheelReturn(); /* r330 */
  const wheelEl = doc.getElementById?.('wheelHud');
  const wheelHandlers = [];
  if (wheelEl?.addEventListener) {
    const wDown = e => { if (destroyed || !enabled || e.isTrusted === false || mode !== 'drive' || root.inert || root.closest?.('[inert]')) return; /* r349 */ /* r269 طارة اصطناعية لا تسرق توجيهًا */
      if (e.pointerType === 'touch' && ((e.width ?? 0) > 60 || (e.height ?? 0) > 60)) return; /* r252 راحة يد على الطارة كانت تسرق التوجيه */
      if (e.button !== undefined && e.button !== 0) return;
      try { wheelEl.setPointerCapture?.(e.pointerId); } catch {} e.preventDefault?.();
      evScratch.type = 'wheelDown'; evScratch.pointerId = e.pointerId ?? 0; evScratch.control = null; evScratch.dx = 0; evScratch.sens = 1;
      evScratch.x = e.clientX ?? 0; reduceTouchEvent(state, evScratch); emit(); };
    const wMove = e => { if (destroyed || !enabled || e.isTrusted === false || root.inert || root.closest?.('[inert]')) return; /* r349 حركة طارة ورا inert */ /* r285 حركة طارة اصطناعية كانت توجه */
      if (state.wheel.pointer === null || String(state.wheel.pointer) !== String(e.pointerId ?? 0)) return;
      if ((e.pointerType === 'mouse' || e.pointerType === 'pen') && e.buttons === 0) { if (e.isTrusted) { reduce('wheelUp', e.pointerId ?? 0, null); startWheelReturn(); emit(); } return; } /* r241 سحب طارة ماوس بلا ضغط كان يفضل عالقًا في hover */
      e.preventDefault?.();
      reduce('wheelDrag', e.pointerId ?? 0, null, (e.clientX ?? 0) - state.wheel.startX, touchSettings.steerSensitivity); emit(); };
    const wUp = e => { if (e.isTrusted === false) return; if (e.type === 'lostpointercapture' && (e.buttons ?? 0) > 0) return; /* r330 فقدان التقاط الطارة والإصبع نازل كان يقتل التوجيه عكس الأزرار */ if (e.type === 'pointerup' && e.button !== undefined && e.button !== 0) return; /* r247 إفلات يمين كان يقتل سحب طارة بالشمال */ if (state.wheel.pointer === null || String(state.wheel.pointer) !== String(e.pointerId ?? 0)) return;
      reduce('wheelUp', e.pointerId ?? 0, null); startWheelReturn(); emit(); };
    for (const [t, f] of [['pointerdown', wDown], ['pointermove', wMove], ['pointerup', wUp], ['pointercancel', wUp], ['lostpointercapture', wUp], ['contextmenu', e => e.preventDefault?.()]]) { /* r231 قائمة سياق الطارة */
      wheelEl.addEventListener(t, f); wheelHandlers.push([t, f]); }
    wheelEl.removeAttribute?.('role'); wheelEl.setAttribute?.('aria-hidden', 'true'); /* r219 طارة slider وهمية بلا قيمة ولا كيبورد: أزرار التوجيه والأسهم هي الوصول */
    /* r224 طارة بلا اسم/دور كانت مكشوفة لقارئ الشاشة: أزرار التوجيه هي الوصول */ }
  doc.addEventListener?.('pointerdown', onDocPointerDown167, true);
  return { ok: true, state, markRescueEvent: markRescueEvent326, get hornHeld() { return state.edge.horn.size > 0; }, input: () => (root.inert || root.closest?.('[inert]')) ? { gas: false, brake: false, handbrake: !!state.handbrakeLatch, left: false, right: false, steer: 0, hornHeld: false, clutch: false } : deriveDriveInput(state), /* r354 inert وإصبع ثابت كان يسوق للأبد */
    heroInput: (yaw, out) => (root.inert || root.closest?.('[inert]')) ? (out ? (out.x = 0, out.z = 0, out.run = false, out) : { x: 0, z: 0, run: false }) : deriveHeroInput(state, yaw, out),
    // idempotent: تعطيل داخل onInput لا يعيد الدخول ولا يفيض الستاك
    setEnabled(v) { if (destroyed || enabled === !!v) return enabled; enabled = !!v;
      // صدق بصري: زر معطّل باهت وaria-disabled، لا شكل حي وهو ميت (الدوسات تُبتلع أصلًا)
      root.className = enabled ? root.className.replace(/\btd-disabled\b/g,'').trim() : `${root.className} td-disabled`.trim();
      for (const [k2, b2] of Object.entries(btns))
        b2.setAttribute?.('aria-disabled', String(!enabled || (k2 === 'interact' && interactCtx === null)));
      try { if (!enabled) { if (!root.inert) root.dataset.touhaInert349 = '1'; root.inert = true; } else if (root.dataset.touhaInert349) { root.inert = false; delete root.dataset.touhaInert349; } } catch {} /* r349 setEnabled كان يطمس inert المضيف بلا تتبع ملكية */ /* r326 عنقود معطل كان في Tab ويبلع Space/Enter */ if (lookEl) lookEl.style.pointerEvents = enabled ? '' : 'none'; // طبقة نظر معطّلة لا تبلع لمس المضيف
      if (!enabled) { for (const b3 of Object.values(btns)) try { b3.blur?.(); } catch {} /* r285 تركيز عالق عبر البوز: مسافة الاستئناف كانت تدوس البنزين */ greyInteractPids.clear(); startX.clear(); lastHit.clear(); hideHint(); hideSteerHint(); endLook('reset'); reduce('reset', 0, null); emit(); } // موبايل مفتوح/بوز: لا نظر ولا تلميح معلّق
      else scheduleHint();
      return enabled; },
    addCallbacks(cbs = {}) { if (destroyed || !cbs || typeof cbs !== 'object') return () => false;
      const added = [];
      const origCbs = { onInput, onAction, onLook }; for (const k2 of ['onInput','onAction','onLook']) if (typeof cbs[k2] === 'function' && cbs[k2] !== origCbs[k2] && !extra[k2].has(cbs[k2])) { extra[k2].add(cbs[k2]); added.push([k2, cbs[k2]]); }
      return () => { let any = false; for (const [k2, f] of added) any = extra[k2].delete(f) || any; return any; }; },
    setLookSensitivity(v) { if (destroyed || !Number.isFinite(v)) return false; lookSens = Math.min(3, Math.max(0.3, v)); touchSettings.lookSensitivity = lookSens; return true; },
    setSettings(partial) { if (destroyed) return false; return applySettings(partial); },
    get settings() { return { ...touchSettings }; },
    get enabled() { return enabled; },
    get lookEnabled() { return !!lookEl; }, // لمس مركّب بلا onLook: addCallbacks(onLook) لا يبني منطقة نظر، فالمضيف يعرف بدل صمت
    get steerBarEnabled() { return !!steerBarEl; },
    setHandbrakeLatch(v) { if (destroyed) return false; const next = v === true || v === 'true'; if (state.handbrakeLatch === next && next) return next; state.handbrakeLatch = next; if (!next) { handbrakeWarned = false; for (const p of state.slideHeld.handbrake) state.slideSuppressed.handbrake.add(p); state.slideHeld.handbrake.clear(); } emit(); return next; }, // r73 فصل مضيف يكبت المنزلق فلا إدخال شبحي // لاتش واحد للمضيف واللمس: مسافة تفصل ما شغّله اللمس
    get handbrakeLatch() { return !!state.handbrakeLatch; },
    setSignal(v) { if (destroyed || (v !== -1 && v !== 0 && v !== 1)) return false; if (state.signal === v) return v; state.signal = v; emit(); return v; }, // مضيف يزامن التبديل والفصل الذاتي؛ فاسد لا يطمس المرآة
    get signal() { return state.signal === -1 || state.signal === 1 ? state.signal : 0; },
    clearRunLatch() { if (destroyed || (!state.runLatch && !state.slideHeld.run.size)) return false; const had = state.runLatch; state.runLatch = false; for (const p of state.slideHeld.run) state.slideSuppressed.run.add(p); state.slideHeld.run.clear(); emit(); return had; }, // إنهاك: لا رجوع جري لوحده بعد تعافٍ جزئي
    buzz(ms) { if (!destroyed) buzz(ms); return !destroyed; },
    setBrakeLabel(label) { if (destroyed) return false; const t = label === 'رجوع' ? 'رجوع' : 'فرامل'; customBrakeLabel = t; if (mode !== 'drive' || !caps.brake) return false; if (caps.brake.textContent === t) return false; caps.brake.textContent = t; caps.brake.style.fontSize = 'calc(10px*var(--tp-text,1))'; return true; } /* r219 كابشن فرامل يتبدل على رجليه كان يضيع، و10px ثابت ضد خط الوصول */, // دوسة جاية فرملة ولا رجوع، بخط مقروء
    clearLatches() { if (destroyed) return false; const had = state.handbrakeLatch || state.runLatch || !!state.signal; state.handbrakeLatch = false; state.runLatch = false; state.signal = 0; reduce('reset', 0, null); emit(); return had; }, // لعبة جديدة: فرامل يد/جري اللعبة القديمة لا يورثوا (reset العادي يحفظ الركن عمدًا)
    setMode(m) { if (m !== 'foot' && m !== 'drive') return mode; // وضع فاسد لا يقلب قيادة صامتًا ولا يصفّر إدخالًا
      const next = m;
      if (destroyed || next === mode) return mode; // مزامنة دورية لا تقطع قيادة شغالة
      mode = next; state.greyInteractPids300 = [...greyInteractPids.keys()]; greyInteractPids.clear(); /* r300 إصبع رمادي كان يسوق بعد تبديل الوضع بلا دوسة جديدة */ reduceModeSwitch(state, next === 'drive'); delete state.greyInteractPids300; /* r332 */ applyMode(); emit(); return mode; }, // إصبع لسه نازل على بنزين/قدام لا يموت بتبديل الوضع (r156 مشي سرعة0)
    get mode() { return mode; },
    setInteract(ctx) { if (destroyed) return false; // نداء كل فريم آمن مخنوق: لا كتابة DOM بلا تغيير
      if (ctx !== null && ctx === lastFrozenCtx) return false; // نفس المرجع المجمد = نفس السياق حتمًا
      lastFrozenCtx = (ctx && typeof ctx === 'object' && Object.isFrozen(ctx)) ? ctx : null; // القابل للتعديل لا يُخزن بالهوية
      if (ctx === null) { if (interactCtx === null) return false; interactCtx = null;
        if (caps.interact) { caps.interact.textContent = 'تفاعل'; caps.interact.style.fontSize = 'calc(10px*var(--tp-text,1))'; } if (icons.interact) icons.interact.textContent = '✋';
        btns.interact?.setAttribute?.('aria-label', 'تفاعل'); btns.interact?.setAttribute?.('aria-disabled', 'true');
        if (btns.interact) { const cls = `${btns.interact.dataset.small ? 'td-small' : ''}${state.edge.interact.size ? ' td-on' : ''} td-idle${flashState.interact ? ' ' + flashState.interact.cls : ''}`.trim();
          btns.interact.className = cls; if (btnView.interact) btnView.interact.cls = cls; } return true; }
      if (!ctx || typeof ctx !== 'object' || typeof ctx.label !== 'string' || !ctx.label.trim()) return false; // ctx فاسد لا يموّت الزر
      const fullLabel = ctx.label.trim(); const label = interactCaption(fullLabel); // سعر كامل على الزر، وaria بالاسم الكامل دايمًا
      const icon = typeof ctx.icon === 'string' && ctx.icon.trim() ? [...ctx.icon.trim()].slice(0, 2).join('') : '✋';
      if (interactCtx && interactCtx.fullLabel === fullLabel && interactCtx.icon === icon) return false; // dedupe بالاسم الكامل: تغيير بعد حرف 14 كان يُبتلع وaria يفضل قديمًا
      interactCtx = { label, fullLabel, icon };
      if (caps.interact) { caps.interact.textContent = label;
        const n = [...label].length; caps.interact.style.fontSize = `calc(${n <= 6 ? 12 : n <= 9 ? 11 : n <= 12 ? 10 : 9.5}px*var(--tp-text,1))`; /* seq874 حبة تفاعل أعرض فكابشن أكبر */ } // r83 أخطر كابشن بسعر كان 7px ولا يكبر مع خط كبير قوي
      if (icons.interact) icons.interact.textContent = icon;
      btns.interact?.setAttribute?.('aria-label', fullLabel); btns.interact?.setAttribute?.('aria-disabled', String(!enabled));
      if (btns.interact) { const cls = `${btns.interact.className.replace(/\btd-idle\b/g, '').trim()}${flashState.interact && !btns.interact.className.includes(flashState.interact.cls) ? ' ' + flashState.interact.cls : ''}`.trim();
        btns.interact.className = cls; if (btnView.interact) btnView.interact.cls = cls; }
      if (enabled) flash('interact', 'td-pulse'); // سياق جديد يلفت العين مرة واحدة: dedupe فوق يمنع نبض كل فريم
      for (const [pid, at252] of [...greyInteractPids]) { greyInteractPids.delete(pid); if (Date.now() - at252 <= 800 && enabled && state.active.has(pid) && state.edgeOrigin.get(pid) === 'interact') { reduce('down', pid, 'interact'); emit(); } } /* r252 انتهاء 800ms للإصبع الرمادي */ // r85 دوس قبل السياق بلحظة وإصبعه نازل: يركب مرة واحدة لا يموت
      return true; },
    destroy() { if (destroyed) return; destroyed = true; if (wheelTimer) { clearInterval(wheelTimer); wheelTimer = null; } for (const [t, f] of wheelHandlers) wheelEl?.removeEventListener?.(t, f); for (const t of Object.values(flashTimers)) clearTimeout(t); endLook('reset'); hideHint(); hideSteerHint(); lookEl?.remove?.(); hintEl?.remove?.(); steerHintEl?.remove?.(); state.handbrakeLatch = false; reduce('reset', 0, null); // destroy وحده يفصل فرامل اليد
      const zeroInput = deriveDriveInput(state); try { onInput?.(zeroInput); } catch {} for (const f of [...extra.onInput]) { try { f(zeroInput); } catch {} } for (const set of Object.values(extra)) set.clear(); // مشترك addCallbacks لا يفضل شايف بنزين ممسوك بعد التدمير
      globalThis.removeEventListener?.('pointermove', onPointerMove247); /* r252 مستمع عام كان يتسرب كل تركيب */
      globalThis.removeEventListener?.('pointerup', onPointerEnd, true); /* r342 إزالة بلا capture كانت تسيب مستمعين ميتين */
      globalThis.removeEventListener?.('pointercancel', onPointerEnd, true);
      globalThis.removeEventListener?.('lostpointercapture', onPointerEnd);
      doc.removeEventListener?.('pointerdown', onDocPointerDown167, true);
      doc.removeEventListener?.('visibilitychange', onVis);
      doc.removeEventListener?.('keyup', onKeyUp);
      globalThis.removeEventListener?.('blur', onBlur); globalThis.removeEventListener?.('pagehide', onBlur); /* r291 pagehide كان يتسرب بعد destroy فينادي onInput القديم فوق الحي */
      globalThis.removeEventListener?.('resize', onResize85); // r81
      if (legacyTouch && legacyTouch.hidden) legacyTouch.hidden = !!legacyHidden; // رجّع ما أخفيناه
      createdStyle?.remove?.();
      if (appliedScale !== null) { try { root.style?.removeProperty?.('--td-scale'); doc.documentElement?.style?.removeProperty?.('--td-scale'); } catch {} }
      root.remove?.(); } };
}
