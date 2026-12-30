// غراء البطل: يجمع movement + grips + touch + حالة الموبايل في عقد واحد عند مختار.
//   import { createHeroController } from './src/ui/touha/hero-controller.mjs';
//   const heroCtl = createHeroController({ touch, audio: touha.audio });
//   touha = attachTouhaUi({ game, onToggle: open => heroCtl.phoneToggled(open), ... });
//   // كل فريم: heroCtl.syncPhone(touha.phone); const r = heroCtl.step(dt, { keyboard, cameraYaw, colliders });
// فتح الموبايل يضبط مسكة phone ويعطل اللمس بنفسه، وغلقه/موته يرجع مسكة الحمل
// (شنطة/صينية/فاضي) أو الدركسيون، واللمس يرجع بوضعه. لا يلمس index.html ولا game.
import { createHeroState, setGrip, stepHero } from './movement.mjs';
import { createGripAnimator, steeringHands } from './grips.mjs';

const CARRY = ['none', 'bag', 'tray']; // اللي يتشال على الرجلين؛ phone/steering/gear حالات لا حمل
const safe = fn => { try { return fn?.(); } catch { return undefined; } };

export function createHeroController(opts = {}) {
  const { touch = null, audio = null } = (opts && typeof opts === 'object') ? opts : {};
  const hero = (opts?.hero && typeof opts.hero === 'object') ? opts.hero : createHeroState(); // بطل فاسد لا يوقع step/destroy
  const animator = createGripAnimator('none');
  let mode = 'drive';       // الافتراضي قيادة: اللعبة تبدأ في العربية
  let carry = 'none';
  let phoneOpen = false;
  let hostEnabled = true;   // بوابة قائمة/إيقاف من المضيف: AND مع بوابة الموبايل
  let gearLeft = 0;         // مسكة فتيس مؤقتة أثناء النقلة ثم دركسيون
  let destroyed = false;

  const gripNow = () => mode === 'drive' ? (phoneOpen ? 'phone' : gearLeft > 0 ? 'gear' : 'steering') // موبايل مفتوح في العربية: مسكته موبايل لا دركسيون
    : (phoneOpen ? 'phone' : carry);
  const apply = () => { // نقطة واحدة للحقيقة: حركة وأصابع ولمس يتفقوا دايمًا
    const g = gripNow();
    setGrip(hero, g);
    animator.setGrip(g);
    if (touch) { safe(() => touch.setMode?.(mode)); safe(() => touch.setEnabled?.(hostEnabled && !destroyed && (mode === 'foot' || !phoneOpen))); }
    return g;
  };
  apply();

  return {
    hero, animator,
    get mode() { return mode; },
    get carry() { return carry; },
    get phoneOpen() { return phoneOpen; },
    get grip() { return gripNow(); },

    setMode(next) { // 'drive' | 'foot' — النزول من العربية والركوب
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (next !== 'drive' && next !== 'foot') return { ok: false, reason: 'unknown_mode' };
      if (next === 'drive' && mode === 'foot' && carry !== 'none')
        return { ok: false, reason: 'hands_full' }; // شنطة/صينية في الإيد: المضيف يخزنها، لا إخفاء صامت
      mode = next;
      if (mode === 'foot') gearLeft = 0;
      return { ok: true, mode, grip: apply() };
    },
    setHostEnabled(v) { // قائمة/إيقاف عند المضيف: قفل الموبايل لا يفتح لمسًا مقفولًا من المضيف
      if (destroyed) return { ok: false, reason: 'destroyed' };
      hostEnabled = !!v;
      apply();
      return { ok: true, hostEnabled };
    },
    gearShift(seconds = 0.7) { // إيد على الفتيس أثناء النقلة ثم ترجع للدركسيون وحدها
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (mode !== 'drive') return { ok: false, reason: 'not_driving' };
      if (phoneOpen) return { ok: false, reason: 'phone_open' }; // إيد على الموبايل: لا نقلة تظهر متأخرة بعد قفله
      gearLeft = Number.isFinite(seconds) ? Math.min(2, Math.max(0.1, seconds)) : 0.7;
      return { ok: true, grip: apply() };
    },
    setCarry(next) { // شنطة/صينية/فاضي — والموبايل المفتوح يغطيها مؤقتًا لا يلغيها
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (!CARRY.includes(next)) return { ok: false, reason: 'unknown_carry' };
      carry = next;
      return { ok: true, carry, grip: apply() };
    },
    phoneToggled(open) { // من onToggle في wire: فتح يعطل اللمس ويبدل المسكة فورًا
      if (destroyed) return { ok: false, reason: 'destroyed' };
      phoneOpen = !!open;
      return { ok: true, phoneOpen, grip: apply() };
    },
    syncPhone(phone) { // كل فريم من touha.phone: موت بطارية/غلق خارجي يُلقط بلا انتظار callback
      if (destroyed || !phone || typeof phone !== 'object') return false;
      const open = !!phone.open && !phone.dead && !(Number.isFinite(phone.battery) && phone.battery <= 0); // بطارية صفر بلا dead لا تمسك موبايل
      if (open === phoneOpen) return false;
      phoneOpen = open;
      apply();
      return true;
    },
    step(dt, frame = {}) {
      const f = (frame && typeof frame === 'object') ? frame : {};
      if (destroyed) return { speed: 0, moving: false, stamina: hero.stamina, hit: false, stepped: false, steps: 0,
        grip: gripNow(), mode, pose: animator.pose(), hands: null }; // تدمير نهائي: لا apply يعيد تعطيل اللمس
      if (f.phone) this.syncPhone(f.phone); // مزامنة موبايل حتى أثناء إيقاف المضيف: قفله لا يسيب لمسًا معطّلًا بعد الرجوع
      if (!hostEnabled) return { speed: 0, moving: false, stamina: hero.stamina, hit: false, stepped: false, steps: 0,
        grip: gripNow(), mode, pose: animator.pose(), hands: null }; // قائمة/إيقاف المضيف تجمّد الحركة والمسكة، لا اللمس بس
      if (gearLeft > 0) { gearLeft -= Math.min(0.5, Math.max(0, Number.isFinite(dt) ? dt : 0)); // زمن حقيقي كالحركة: فريم بطيء لا يطوّل مسكة الفتيس
        if (gearLeft <= 0) { gearLeft = 0; apply(); } } // رجوع اليد للدركسيون بعد النقلة
      const pose = animator.update(dt);
      if (mode === 'drive') { // قاعد: لا مشي، بس المسكة بتتحرك لشكلها
        const g = gripNow(), wh = f.wheel ? steeringHands(f.wheel.center, f.wheel.angle, f.wheel.radius) : null;
        return { speed: 0, moving: false, stamina: hero.stamina, hit: false, stepped: false, steps: 0,
                 grip: g, mode, pose: pose.pose,
                 hands: !wh || g === 'phone' ? null : g === 'gear' ? { ...wh, right: null } : wh }; } // موبايل/فتيس: لا إيدين على الطارة معًا
      // على الرجلين: لمس مفعّل يغذي، والموبايل المفتوح يعطله فالكيبورد بس يمشي ببطء المسكة
      const ti = touch?.heroInput ? safe(() => touch.heroInput(f.cameraYaw ?? 0)) : null;
      const kb = f.keyboard;
      const input = ti && Math.hypot(ti.x ?? 0, ti.z ?? 0) > 0.12 ? { ...ti, run: !!(ti.run || kb?.run) }
        : kb && Math.hypot(kb.x ?? 0, kb.z ?? 0) > 0.05 ? kb : (ti ?? kb); // لمس خامل لا يحجب كيبورد جهاز هجين
      const r = stepHero(hero, input ?? { x: 0, z: 0 }, dt, f.colliders ?? [], f.dynamicColliders ?? []);
      for (let i = 0; i < Math.min(3, r.steps ?? (r.stepped ? 1 : 0)); i++)
        safe(() => audio?.step?.(r.speed)); // خطوات الفريم البطيء مسموعة بسقف 3: لا صمت ولا انفجار أصوات
      return { ...r, mode, pose: pose.pose, hands: null };
    },
    destroy() { // اللمس يرجع لمضيفه مفعّلًا: لا تحكم ميت بعد التدمير
      if (destroyed) return;
      destroyed = true;
      phoneOpen = false;
      gearLeft = 0;
      hero.vx = 0; hero.vz = 0; hero.moving = false; // لا سرعة شبحية في حالة البطل بعد التدمير
      setGrip(hero, mode === 'drive' ? 'steering' : carry);
      animator.setGrip(hero.grip);
      if (touch) safe(() => touch.setEnabled?.(hostEnabled)); // يرجع لبوابة المضيف لا true تحت قائمة/إيقاف
    },
  };
}
