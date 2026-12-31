// ملكية تبويب اللعب — منطق نقي قابل للاختبار، بلا DOM.
// المشكلة الحية r154/r155: أي كتابة غريبة في localStorage كانت تلاتش
// التبويب الحالي «قديم» للأبد، حتى لو الكاتب مات/اتقفل أو ده نفس
// التبويب بعد reload، فالإلغاء والموبايل والإعدادات يتحبسوا بلا مخرج.
// القاعدة هنا: المالك الحي بس (نبضة قلب حديثة) يمنع غيره؛ نبضة منتهية
// أو غائبة = التبويب الحالي يستعيد الملكية؛ ودوسة بدء صريحة في تبويب
// تاني تنقل الملكية له (آخر تبويب اللاعب اختاره فعلًا هو الحي).
export const TAB_OWNER_KEY = 'bahr-el-noor-tab-owner-v1';
export const TAB_OWNER_TTL_MS = 6000;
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
    && now - at < ttl && at - now < ttl;
  if (fresh && !explicit)
    return { state: 'blocked', claim: false, blocked: true, ownerId };
  return { state: fresh ? 'transfer' : 'claim', claim: true, blocked: false, ownerId };
}

// الحفظ المخزن اختلف عما حمّله التبويب ده؟ لو أيوه، استعادة الملكية
// لازم تعدي بـreload يقرأ الأحدث، لا كتابة حالة قديمة فوق تقدم حي.
export function saveDivergedFromLoaded(loaded, stored, selfId) {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return false;
  if (selfId && stored.tabId === selfId) return false;
  try { return JSON.stringify(stored) !== JSON.stringify(loaded ?? {}); }
  catch { return true; }
}
