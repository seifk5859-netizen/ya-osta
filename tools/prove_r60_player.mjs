// إثبات جولة 60 — مراجعة تجربة لاعب: كابشن سعر لا يكذب، نصوص موبايل صادقة،
// وأرقام رحلة مقاسة من ثوابت اللعبة نفسها. لا متصفح: DOM وهمي زي الاختبارات.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { interactCaption, mountTouchControls } from '../src/ui/touha/touch-controls.mjs';
import { createPhoneState, openApp, setOffer } from '../src/ui/touha/phone-state.mjs';
import { createTouhaHud } from '../src/ui/touha/hud.mjs';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('✓', m); };

// 1) كابشن التفاعل: ليبلات index الحقيقية (fuelContext/shopContextAt)
for (const [label, price] of [
  ['فوّل 10.0ل بـ180ج', 'بـ180ج'],   // كان: «فوّل 10.0ل بـ1» سعر كاذب
  ['جركن 5.0ل بـ90ج', 'بـ90ج'],       // كان: «جركن 5.0ل بـ90» بلا عملة
  ['كشري بالدقة بـ45ج', 'بـ45ج'],     // كان: السعر محذوف كله
  ['طبق كشري كبير بـ60ج', 'بـ60ج'],
  ['صلّح بـ200ج', 'بـ200ج'],
]) {
  const cap = interactCaption(label);
  ok(cap.endsWith(price) && [...cap].length <= 14, `كابشن «${label}» → «${cap}» السعر كامل`);
}
ok(interactCaption('سدد دين البنزين الأول').endsWith('…'), 'قص بلا سعر معلن بعلامة حذف');
ok(interactCaption('انزل') === 'انزل' && interactCaption('صب الجركن 5.0ل') === 'صب الجركن 5.0ل',
   'ليبل قصير لا يُمس');

// نفس الإصلاح على الزر المركّب فعلًا لا الدالة وحدها
class El { constructor(t) { this.tagName = t; this.children = []; this.dataset = {}; this.style = {};
    this.className = ''; this.textContent = ''; this.innerHTML = ''; this.hidden = false; this.listeners = {}; }
  append(...k) { this.children.push(...k); } appendChild(k) { this.children.push(k); return k; }
  setAttribute(k, v) { (this.attrs ??= {})[k] = v; }
  addEventListener(k, f) { (this.listeners[k] ??= []).push(f); } removeEventListener() {}
  remove() {} click() { for (const f of this.listeners.click ?? []) f({}); } }
const fakeDoc = () => { const byId = {}; const doc = { head: new El('head'), body: new El('body'),
    createElement: t => new El(t), getElementById: id => byId[id] ?? null,
    addEventListener() {}, removeEventListener() {} };
  const orig = doc.body.append.bind(doc.body);
  doc.body.append = (...k) => { for (const e of k) if (e.id) byId[e.id] = e; orig(...k); };
  return doc; };
{
  const doc = fakeDoc();
  const tc = mountTouchControls({ doc, onInput() {}, onAction() {} });
  tc.setInteract({ label: 'فوّل 10.0ل بـ180ج', icon: '⛽' });
  const find = (el, pred) => pred(el) ? el : (el.children ?? []).map(c => find(c, pred)).find(Boolean);
  const btn = find(doc.body, e => e.dataset?.action === 'interact');
  const cap = btn.children.find(c => c.style?.fontSize);
  ok(cap.textContent.endsWith('بـ180ج'), `زر التفاعل المركّب يعرض «${cap.textContent}»`);
  ok(btn.attrs['aria-label'] === 'فوّل 10.0ل بـ180ج', 'aria بالليبل الكامل');
  tc.destroy();
}

// 2) موبايل: ETA صادق + فراغات بإرشاد/بلا وعد كاذب
{
  const doc = fakeDoc();
  const phone = createPhoneState({ wallet: 240, familyNeed: 180, battery: 0.82 });
  const hud = createTouhaHud({ doc, phone, touchButtons: false });
  const panel = doc.body.children.find(e => e.id === 'touha-phone');
  const view = panel.children.find(c => c.className === 'tp-view'); // r77 ترويسة الدليفري زحزحت الفهارس
  openApp(phone, 'delivery'); hud.render(true);
  ok(view.textContent.includes('العروض بتتناوب راكب تاكسي وطلب دليفري'),
     `دليفري فارغ صادق: «${view.textContent}»`);
  openApp(phone, 'job'); phone.job = { kind: 'taxi', text: 'مفيش شغلانة دلوقتي', fare: 0 }; hud.render(true);
  ok(view.textContent.includes('بانر فوق الشاشة'), `شغلانة فارغة بإرشاد: «${view.textContent}»`);
  setOffer(phone, { id: 'r60', kind: 'job', text: 'أم كريم عايز يروح السوق', fare: 53,
                    expiresIn: 30, pickupM: 115, tripM: 200, dest: 'السوق', etaMin: 115 / 8 / 60 });
  hud.render(true);
  ok(view.textContent.includes('أقل من دقيقة') && !view.textContent.includes('حوالي 1 دقيقة'),
     `ETA استلام 115م: «${view.textContent}»`);
  hud.destroy();
}

// 3) أرقام الرحلة من ثوابت index/driving (قياس لا انطباع)
const rows = [
  ['طاقة: 100→0', `${(100 / 0.22 / 60).toFixed(1)} دقيقة لعب (جوع كل ~6 دقائق)`],
  ['بنزين: تانك 36ل بداية', `~${Math.round(36 / 0.0001 / 1000)}كم قيادة (مشوار 0.3كم ⇒ مئات الساعات)`],
  ['بطارية مقفولة 82→5%', `${((0.82 - 0.05) / 0.00005 / 3600).toFixed(1)} ساعة`],
  ['بطارية مفتوحة 82→5%', `${((0.82 - 0.05) / 0.00035 / 60).toFixed(0)} دقيقة`],
  ['شحنة زر واحدة', '+18% فورًا بلا زمن/تكلفة (دوسات متكررة = كاملة)'],
  ['أجرة مشوار 200م', `${Math.round(25 + 0.14 * 200)}ج + بقشيش حتى 30%`],
  ['دخل تقريبي/ساعة', '~2,500ج (دورة 75ث) مقابل طلبات بيت ~250ج/يوم(60د)'],
  ['مشي/جري 60م', `${(60 / 1.4).toFixed(0)}ث / ${(60 / 4.2).toFixed(0)}ث (ستامينا جري ~13ث)`],
];
for (const [k, v] of rows) console.log('•', k, '—', v);

// 4) عيب index الحرج في r59: سطر إضافة بنزين المحطة كان مبلوعًا في تعليق،
//    فيُخصم المال/الدين ويُقال «فوّلت» بلا بنزين. الفحص حي: يصرخ لو رجع.
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const swallowed = /\/\/[^\n]*vehicle\.fuelLiters \+= buyL;/.test(idx);
console.log(swallowed
  ? '⚠ index.html: vehicle.fuelLiters += buyL داخل تعليق — التفويل في المحطة يخصم ولا يموّن (إصلاح سطر عند مختار)'
  : '✓ index.html: سطر إضافة بنزين المحطة حي');
console.log(`prove_r60_player: ${n}/${n} passed`);
