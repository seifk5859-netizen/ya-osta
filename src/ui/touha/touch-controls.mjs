// تحكم لمس كامل للموبايل — نواة نقية قابلة لاختبار Node + تركيب DOM رقيق.
// التكامل عند مختار: يستبدل #touch في index.html ويغذي deriveDriveInput في الحلقة.
export const TOUCH_CONTROLS_CSS = `
#touha-drive{position:fixed;z-index:8;left:0;right:0;bottom:calc(12px + env(safe-area-inset-bottom,0px));
 display:flex;justify-content:space-between;direction:ltr;pointer-events:none;
 padding-left:calc(12px + env(safe-area-inset-left,0px));padding-right:calc(12px + env(safe-area-inset-right,0px))}
#touha-drive .td-cluster{display:flex;flex-direction:column;gap:10px;pointer-events:none}
#touha-drive button{pointer-events:auto}
#touha-drive .td-row{display:flex;gap:10px;flex-wrap:nowrap}
#touha-drive .td-right{align-items:flex-end}
#touha-drive button[hidden]{display:none}
#touha-drive button{width:64px;height:64px;border-radius:50%;border:0;background:#000a;color:#fff;
 font-size:24px;cursor:pointer;font-family:inherit;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#touha-drive button.td-small{width:56px;height:56px;font-size:20px}
#touha-drive button.td-on{background:#ffb300;color:#1a1200}
#touha-drive button:focus-visible{outline:3px solid #ffd54f;outline-offset:2px}
@media (max-width:640px){#touha-drive button{width:56px;height:56px}#touha-drive button.td-small{width:48px;height:48px}}
@media (max-height:420px){#touha-drive .td-cluster{gap:6px}#touha-drive .td-row{gap:6px}
 #touha-drive button{width:48px;height:48px}#touha-drive button.td-small{width:44px;height:44px}}
@media (max-width:400px){#touha-drive{padding-left:8px;padding-right:8px}
 #touha-drive .td-cluster{gap:8px}#touha-drive .td-row{gap:8px}
 #touha-drive button{width:52px;height:52px}#touha-drive button.td-small{width:44px;height:44px}}`;

const HOLD = ['gas', 'brake', 'left', 'right', 'handbrake', 'run'];
const EDGE = ['horn', 'interact', 'camera'];
export function createTouchInput() {
  return { held: Object.fromEntries(HOLD.map(k => [k, new Set()])),
           edge: Object.fromEntries(EDGE.map(k => [k, new Set()])), lastSteer: 0, fired: [] };
}
// أحداث: down/up/cancel/lostcapture/leave على زر، أو blur/hidden/reset عامة.
export function reduceTouchEvent(state, ev = {}) {
  if (!state?.held || !state?.edge || !ev || typeof ev !== 'object') return state;
  const { type, pointerId = 0, control } = ev;
  for (const k of HOLD) if (!(state.held[k] instanceof Set)) state.held[k] = new Set(); // حالة JSON مسترجعة: Sets ميتة تُبنى
  for (const k of EDGE) if (!(state.edge[k] instanceof Set)) state.edge[k] = new Set();
  if (!Array.isArray(state.fired)) state.fired = [];
  if (['blur', 'hidden', 'reset'].includes(type)) {
    for (const s of Object.values(state.held)) s.clear();
    for (const s of Object.values(state.edge)) s.clear();
    state.lastSteer = 0; state.fired = []; return state;
  }
  if (type === 'leave') return state; // الالتقاط يمسك الإصبع: الانزلاق لا يقطع القيادة
  const bucket = Object.hasOwn(state.held, control) ? state.held[control]
    : Object.hasOwn(state.edge, control) ? state.edge[control] : null; // 'toString' لا يرمي
  if (!bucket) return state;
  if (type === 'down') {
    if (state.edge[control] && bucket.size === 0) { if (state.fired.length < 32) state.fired.push(control); else state.firedDropped = (state.firedDropped||0)+1; } // ضياع معلن لا صامت
    bucket.add(pointerId);
    if (control === 'left') state.lastSteer = -1;
    if (control === 'right') state.lastSteer = 1;
  } else if (['up', 'cancel', 'lostcapture'].includes(type)) {
    for (const s of [...Object.values(state.held), ...Object.values(state.edge)]) s.delete(pointerId); // نفس الإصبع لا يعلّق زرار تاني في النواة النقية
    if ((control === 'left' || control === 'right') && state.held.left.size === 0 && state.held.right.size === 0)
      state.lastSteer = 0;
    else if (control === 'left' && state.held.left.size === 0 && state.held.right.size > 0) state.lastSteer = 1;
    else if (control === 'right' && state.held.right.size === 0 && state.held.left.size > 0) state.lastSteer = -1;
  }
  return state;
}
export function deriveDriveInput(state) {
  if (!state?.held) return { gas: false, brake: false, handbrake: false, left: false, right: false, steer: 0, hornHeld: false };
  const on = k => (state.held[k]?.size ?? 0) > 0;
  const brake = on('brake');
  const steer = (Number.isFinite(state.lastSteer) ? Math.min(1, Math.max(-1, state.lastSteer)) : 0) || ((on('right') ? 1 : 0) - (on('left') ? 1 : 0)); // lastSteer فاسد/مصفّر لا يلغي زر ممسوك
  return { gas: on('gas') && !brake, brake, handbrake: on('handbrake'),
           left: steer < 0, right: steer > 0, steer,
           hornHeld: (state.edge?.horn?.size ?? 0) > 0 }; // كلاكس مستمر طول الضغط، لا نفخة واحدة
}
export function drainActions(state) { if (!state || !Array.isArray(state.fired)) return []; const a = state.fired; state.fired = []; return a; }
// نفس الأزرار تمشي البطل على رجليه: بنزين=قدام، فرامل=ورا، توجيه=جنب، وجري بزر 🏃
export function deriveHeroInput(state, cameraYaw = 0) {
  if (!state?.held) return { x: 0, z: 0, run: false };
  const on = k => (state.held[k]?.size ?? 0) > 0;
  const lx = (Number.isFinite(state.lastSteer) ? Math.min(1, Math.max(-1, state.lastSteer)) : 0) || ((on('right') ? 1 : 0) - (on('left') ? 1 : 0));
  const lz = on('brake') ? -1 : (on('gas') ? 1 : 0); // فرامل تغلب بنزين زي القيادة
  const yaw = Number.isFinite(cameraYaw) ? cameraYaw : 0;
  const c = Math.cos(yaw), s = Math.sin(yaw); // قدام = اتجاه الكاميرا، لا محور عالم ثابت
  const mag = Math.hypot(lx, lz) || 1; // قطري مطبّع: لا سرعة +41%
  return { x: (lx * c + lz * s) / mag, z: (-lx * s + lz * c) / mag, run: on('run') };
}

const BUTTONS = [ // [نوع، أيقونة، اسم، صغير، عنقود، صف] — دواسات في الركن دايمًا، بلا لفّ صفوف
  ['camera', '🎥', 'كاميرا', 1, 0, 0],
  ['left', '◀', 'يسار', 0, 0, 1], ['right', '▶', 'يمين', 0, 0, 1],
  ['handbrake', '🅿️', 'فرامل يد', 1, 1, 0], ['horn', '📯', 'كلاكس', 1, 1, 0], ['interact', '✋', 'تفاعل', 1, 1, 0],
  ['brake', '▼', 'فرامل ورجوع', 0, 1, 1], ['run', '🏃', 'جري', 1, 1, 1], ['gas', '▲', 'بنزين', 0, 1, 1],
];
const deadTouch = reason => ({ ok: false, reason, state: null, enabled: false, mode: 'drive',
  input: () => deriveDriveInput(null), heroInput: () => deriveHeroInput(null),
  setEnabled: () => false, setMode: () => 'drive', destroy() {} }); // شكل آمن كامل: مضيف بلا فحص ok لا يقع
export function mountTouchControls(opts = {}) { const { doc = globalThis.document, onInput = null, onAction = null } = (opts && typeof opts==='object') ? opts : {};
  if (!doc?.createElement || !doc.body) return deadTouch('no_dom');
  if (doc.getElementById?.('touha-drive')) return deadTouch('already_mounted');
  if (!doc.getElementById?.('touha-drive-style')) {
    const style = doc.createElement('style');
    style.id = 'touha-drive-style'; style.textContent = TOUCH_CONTROLS_CSS;
    (doc.head ?? doc.body).appendChild(style);
  }
  const state = createTouchInput();
  const root = doc.createElement('div'); root.id = 'touha-drive';
  const clusters = [doc.createElement('div'), doc.createElement('div')];
  const rows = clusters.map((c, ci) => { c.className = `td-cluster${ci ? ' td-right' : ''}`;
    const r = [doc.createElement('div'), doc.createElement('div')];
    r.forEach(x => { x.className = 'td-row'; c.appendChild(x); }); root.appendChild(c); return r; });
  let enabled = true, mode = 'drive';
  const btns = {};
  let lastEmit = '';
  const emit = () => {
    const input = deriveDriveInput(state);
    const buckets = [...HOLD, ...EDGE].map(k => (state.held[k] ?? state.edge[k]).size).join('.');
    const key = JSON.stringify(input) + '|' + buckets + '|' + state.fired.join(','); // run/شكل الزر تغيير حقيقي ولو مدخل القيادة ثابت
    if (key === lastEmit) return; lastEmit = key; // pointerup ثم lostcapture: إبلاغ واحد
    for (const [kind, b] of Object.entries(btns)) {
      const active = HOLD.includes(kind) ? state.held[kind].size > 0 : state.edge[kind].size > 0;
      b.className = `${b.dataset.small ? 'td-small' : ''}${active ? ' td-on' : ''}`.trim();
      b.setAttribute?.('aria-pressed', String(active));
    }
    const actions = drainActions(state); // قبل onInput: تعطيل المضيف جواه لا يمسح أكشن الكلاكس
    try { onInput?.(input); } catch {}
    for (const a of actions) { if (destroyed) break; try { onAction?.(a); } catch {} }
  };
  BUTTONS.forEach(([kind, label, aria, small, cluster, row]) => {
    const b = doc.createElement('button');
    b.type = 'button'; b.textContent = label; b.dataset.action = kind;
    if (small) { b.dataset.small = '1'; b.className = 'td-small'; }
    b.setAttribute?.('aria-label', aria); b.setAttribute?.('aria-pressed', 'false');
    const handler = type => e => {
      if (destroyed || !enabled) return; if (type==='down' && e.button !== undefined && e.button !== 0) return; // كليك يمين لا يسوق
      if (type==='up' && e.button !== undefined && e.button !== 0) return; // إفلات يمين لا يقتل بنزين شمال ممسوك (نفس pointerId)
      if (type === 'down') { try { b.setPointerCapture?.(e.pointerId); } catch {} e.preventDefault?.(); }
      reduceTouchEvent(state, { type, pointerId: e.pointerId ?? 0, control: kind });
      emit();
    };
    b.addEventListener('pointerdown', handler('down'));
    b.addEventListener('pointerup', handler('up'));
    b.addEventListener('pointercancel', handler('cancel'));
    b.addEventListener('lostpointercapture', handler('lostcapture'));
    b.addEventListener('contextmenu', e => e.preventDefault?.());
    b.addEventListener('keydown', e => { if (destroyed || !enabled || e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
      e.preventDefault?.(); reduceTouchEvent(state, { type: 'down', pointerId: 'kbd:' + e.key, control: kind }); emit(); });
    b.addEventListener('keyup', e => { if (destroyed || !enabled || e.key !== ' ' && e.key !== 'Enter') return;
      reduceTouchEvent(state, { type: 'up', pointerId: 'kbd:' + e.key, control: kind }); emit(); });
    // نقل التركيز أثناء ضغط مسافة/Enter: keyup بيروح لعنصر تاني فالبنزين يعلق.
    // فقدان تركيز الزر يحرر ضغطة الكيبورد بتاعته فورًا.
    b.addEventListener('blur', () => { if (destroyed) return;
      const bk = state.held[kind] ?? state.edge[kind]; const had = bk?.has('kbd: ') || bk?.has('kbd:Enter');
      reduceTouchEvent(state, { type: 'up', pointerId: 'kbd: ', control: kind }); reduceTouchEvent(state, { type: 'up', pointerId: 'kbd:Enter', control: kind }); if (had) emit(); }); // بلا تغيير = بلا emit
    btns[kind] = b;
    rows[cluster][row].appendChild(b); // توجيه يسار، دواسات يمين تحت في الركن (direction:ltr)
  });
  let destroyed = false;
  const onBlur = () => { reduceTouchEvent(state, { type: 'blur' }); emit(); };
  const onVis = () => { if (doc.hidden) { reduceTouchEvent(state, { type: 'hidden' }); emit(); } };
  const onKeyUp = e => { if (destroyed || (e.key !== ' ' && e.key !== 'Enter')) return;
    const had = [...Object.values(state.held), ...Object.values(state.edge)].some(s => s.has('kbd:' + e.key));
    for (const kind of [...HOLD, ...EDGE]) reduceTouchEvent(state, { type: 'up', pointerId: 'kbd:' + e.key, control: kind });
    if (had) emit(); }; // شبكة أمان: أي keyup في المستند يحرر ضغطات كيبورد الأزرار كلها
  const onPointerEnd = e => { if (destroyed || (e.button !== undefined && e.button !== 0)) return; // شبكة أمان لو فشل setPointerCapture، صامتة بلا تغيير
    const pid = e.pointerId ?? 0;
    const had = [...Object.values(state.held), ...Object.values(state.edge)].some(s => s.has(pid));
    for (const kind of [...HOLD, ...EDGE]) reduceTouchEvent(state, { type: 'up', pointerId: pid, control: kind });
    if (had) emit(); };
  globalThis.addEventListener?.('pointerup', onPointerEnd);
  globalThis.addEventListener?.('pointercancel', onPointerEnd);
  doc.addEventListener?.('visibilitychange', onVis);
  doc.addEventListener?.('keyup', onKeyUp);
  globalThis.addEventListener?.('blur', onBlur);
  doc.body.appendChild(root);
  const legacyTouch = doc.getElementById?.('touha-touch'); const legacyHidden = legacyTouch?.hidden; if (legacyTouch) legacyTouch.hidden = true; // لا زرّي كلاكس مهما ترتيب التركيب
  const applyMode = () => { // جري على الرجلين بس، فرامل يد في العربية بس
    if (btns.run) btns.run.hidden = mode !== 'foot';
    if (btns.handbrake) btns.handbrake.hidden = mode !== 'drive';
  };
  applyMode();
  return { ok: true, state, input: () => deriveDriveInput(state),
    heroInput: yaw => deriveHeroInput(state, yaw),
    // idempotent: تعطيل داخل onInput لا يعيد الدخول ولا يفيض الستاك
    setEnabled(v) { if (destroyed || enabled === !!v) return enabled; enabled = !!v;
      if (!enabled) { reduceTouchEvent(state, { type: 'reset' }); emit(); } return enabled; },
    get enabled() { return enabled; },
    setMode(m) { const next = m === 'foot' ? 'foot' : 'drive';
      if (destroyed || next === mode) return mode; // مزامنة دورية لا تقطع قيادة شغالة
      mode = next; reduceTouchEvent(state, { type: 'reset' }); applyMode(); emit(); return mode; },
    get mode() { return mode; },
    destroy() { if (destroyed) return; destroyed = true; reduceTouchEvent(state, { type: 'reset' }); try { onInput?.(deriveDriveInput(state)); } catch {}
      globalThis.removeEventListener?.('pointerup', onPointerEnd);
      globalThis.removeEventListener?.('pointercancel', onPointerEnd);
      doc.removeEventListener?.('visibilitychange', onVis);
      doc.removeEventListener?.('keyup', onKeyUp);
      globalThis.removeEventListener?.('blur', onBlur);
      if (legacyTouch && legacyTouch.hidden) legacyTouch.hidden = !!legacyHidden; // رجّع ما أخفيناه
      root.remove?.(); } };
}
