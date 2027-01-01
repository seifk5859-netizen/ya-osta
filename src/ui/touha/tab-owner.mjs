// ملكية تبويب اللعب — منطق نقي قابل للاختبار، بلا DOM.
// المشكلة الحية r154/r155: أي كتابة غريبة في localStorage كانت تلاتش
// التبويب الحالي «قديم» للأبد، حتى لو الكاتب مات/اتقفل أو ده نفس
// التبويب بعد reload، فالإلغاء والموبايل والإعدادات يتحبسوا بلا مخرج.
// القاعدة هنا: المالك الحي بس (نبضة قلب حديثة) يمنع غيره؛ نبضة منتهية
// أو غائبة = التبويب الحالي يستعيد الملكية؛ ودوسة بدء صريحة في تبويب
// تاني تنقل الملكية له (آخر تبويب اللاعب اختاره فعلًا هو الحي).
export const TAB_OWNER_KEY = 'bahr-el-noor-tab-owner-v1';
// TTL must outlive background-tab timer throttling: a hidden owner's
// 2 s heartbeat is clamped to ~1/min by the browser, so the old 6 s
// TTL declared a merely-backgrounded owner dead, the foreground tab
// auto-claimed, hit a diverged save and reloaded — then the roles
// swapped on the next switch (live r170/r171: repeated other-tab
// overlay, reloads, lost offers, day going 2 -> 1). 90 s covers the
// throttled heartbeat; a truly closed owner is still escapable at
// once via the explicit take-over button, which transfers instantly.
export const TAB_OWNER_TTL_MS = 90000;
export const TAB_OWNER_HEARTBEAT_MS = 2000;

const ownerAt = owner => {
  const at = owner && typeof owner === 'object' ? Number(owner.at) : NaN;
  return Number.isFinite(at) && at >= 0 ? at : NaN;
};

export function tabOwnership({ selfId, owner, now = Date.now(), explicit = false,
                               ttlMs = TAB_OWNER_TTL_MS } = {}) {
  const ttl = Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : TAB_OWNER_TTL_MS;
  const at = ownerAt(owner);
  const ownerId = owner && typeof owner === 'object' && typeof owner.tabId === 'string'
    ? owner.tabId : null;
  if (ownerId && selfId && ownerId === selfId)
    return { state: 'own', claim: false, blocked: false, ownerId };
  // نبضة مستقبلية بعيدة = ساعة منحرفة/حفظ فاسد، لا مالك حي للأبد.
  const fresh = !!ownerId && Number.isFinite(at) && Number.isFinite(now)
    && now - at < ttl && at - now <= 2000; /* r250 نبضة مستقبلية 90ث كانت تحبس التبويب التاني ~180ث */
  if (fresh && !explicit)
    return { state: 'blocked', claim: false, blocked: true, ownerId };
  return { state: fresh ? 'transfer' : 'claim', claim: true, blocked: false, ownerId };
}

/** Game clock is monotonic: totalHours only ever moves forward, so
 *  merging two tabs' clocks takes the max. A stale tab writing its
 *  older totalHours over a newer save sent the HUD day 2 -> 1 after
 *  a tab-switch reload (live r170/r171). New-game reset deletes the
 *  save first, so max-merge cannot resurrect a reset clock. */
export function monotonicTotalHours(current, stored) {
  const a = Number.isFinite(current) ? current : 0;
  const b = Number.isFinite(stored) ? stored : 0;
  return Math.max(a, b);
}

// الحفظ المخزن اختلف عما حمّله التبويب ده؟ لو أيوه، استعادة الملكية
// لازم تعدي بـreload يقرأ الأحدث، لا كتابة حالة قديمة فوق تقدم حي.
export function saveDivergedFromLoaded(loaded, stored, selfId) {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return !!(loaded && typeof loaded === 'object' && !Array.isArray(loaded) && Object.keys(loaded).length); /* r269 حذف/فساد الحفظ تباعد: تبويب قديم لا يبعث تقدمه فوق فراغ */
  /* r256 نسخة مكررة بنفس الهوية تقدّمت بالحفظ: اختصار نفس tabId كان يفك stale ويكتب الحالة القديمة فوق تقدمها؛ التباعد بالجسم نفسه */
  try { const canon343 = v => Array.isArray(v) ? '[' + v.map(x => x === undefined || typeof x === 'function' || typeof x === 'symbol' ? 'null' : canon343(x)).join(',') + ']' : (v && typeof v === 'object') ? '{' + Object.keys(v).sort().filter(k => v[k] !== undefined && typeof v[k] !== 'function' && typeof v[k] !== 'symbol').map(k => JSON.stringify(k) + ':' + canon343(v[k])).join(',') + '}' : JSON.stringify(typeof v === 'number' && !Number.isFinite(v) ? null : v); /* r353 تباعد وهمي من حقول undefined/دوال كان يحبس stale/reload بلا داعٍ */ return canon343(stored) !== canon343(loaded ?? {}); } /* r343 ترتيب مفاتيح كان يفرض reload بلا داعٍ */
  catch { return true; }
}
