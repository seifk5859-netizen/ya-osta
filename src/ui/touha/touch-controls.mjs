// تحكم لمس كامل للموبايل — نواة نقية قابلة لاختبار Node + تركيب DOM رقيق.
// التكامل عند مختار: يستبدل #touch في index.html ويغذي deriveDriveInput في الحلقة.
export const TOUCH_CONTROLS_CSS = `
#touha-drive{position:fixed;z-index:8;left:0;right:0;bottom:calc(12px + env(safe-area-inset-bottom,0px));
 display:flex;justify-content:space-between;direction:ltr;pointer-events:none;
 padding-left:calc(12px + env(safe-area-inset-left,0px));padding-right:calc(12px + env(safe-area-inset-right,0px))}
#touha-drive .td-cluster{display:flex;gap:10px;align-items:flex-end;pointer-events:auto}
#touha-drive button{width:64px;height:64px;border-radius:50%;border:0;background:#000a;color:#fff;
 font-size:24px;cursor:pointer;font-family:inherit;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#touha-drive button.td-small{width:56px;height:56px;font-size:20px}
#touha-drive button.td-on{background:#ffb300;color:#1a1200}
#touha-drive button:focus-visible{outline:3px solid #ffd54f;outline-offset:2px}
@media (max-width:640px){#touha-drive button{width:56px;height:56px}#touha-drive button.td-small{width:48px;height:48px}#touha-drive .td-cluster{flex-wrap:wrap;max-width:46vw}}`;

const HOLD = ['gas', 'brake', 'left', 'right', 'handbrake', 'run'];
const EDGE = ['horn', 'interact', 'camera'];
export function createTouchInput() {
  return { held: Object.fromEntries(HOLD.map(k => [k, new Set()])),
           edge: Object.fromEntries(EDGE.map(k => [k, new Set()])), lastSteer: 0, fired: [] };
}
// أحداث: down/up/cancel/lostcapture/leave على زر، أو blur/hidden/reset عامة.
export function reduceTouchEvent(state, ev = {}) {
  if (!state?.held || !state?.edge) return state;
  const { type, pointerId = 0, control } = ev;
  if (['blur', 'hidden', 'reset'].includes(type)) {
    for (const s of Object.values(state.held)) s.clear();
    for (const s of Object.values(state.edge)) s.clear();
    state.lastSteer = 0; state.fired = []; return state;
  }
  if (type === 'leave') return state; // الالتقاط يمسك الإصبع: الانزلاق لا يقطع القيادة
  const bucket = state.held[control] ?? state.edge[control];
  if (!bucket) return state;
  if (type === 'down') {
    if (state.edge[control] && bucket.size === 0 && state.fired.length < 8) state.fired.push(control); // حافة: مرة واحدة
    bucket.add(pointerId);
    if (control === 'left') state.lastSteer = -1;
    if (control === 'right') state.lastSteer = 1;
  } else if (['up', 'cancel', 'lostcapture'].includes(type)) {
    bucket.delete(pointerId);
    if ((control === 'left' || control === 'right') && state.held.left.size === 0 && state.held.right.size === 0)
      state.lastSteer = 0;
    else if (control === 'left' && state.held.left.size === 0 && state.held.right.size > 0) state.lastSteer = 1;
    else if (control === 'right' && state.held.right.size === 0 && state.held.left.size > 0) state.lastSteer = -1;
  }
  return state;
}
export function deriveDriveInput(state) {
  if (!state?.held) return { gas: false, brake: false, handbrake: false, left: false, right: false, steer: 0 };
  const on = k => (state.held[k]?.size ?? 0) > 0;
  const brake = on('brake');
  return { gas: on('gas') && !brake, brake, handbrake: on('handbrake'),
           left: state.lastSteer < 0, right: state.lastSteer > 0, steer: state.lastSteer };
}
export function drainActions(state) { const a = state.fired; state.fired = []; return a; }
// نفس الأزرار تمشي البطل على رجليه: بنزين=قدام، فرامل=ورا، توجيه=جنب، وجري بزر 🏃
export function deriveHeroInput(state) {
  if (!state?.held) return { x: 0, z: 0, run: false };
  const on = k => (state.held[k]?.size ?? 0) > 0;
  return { x: (on('right') ? 1 : 0) - (on('left') ? 1 : 0),
           z: (on('gas') ? 1 : 0) - (on('brake') ? 1 : 0), run: on('run') };
}

const BUTTONS = [
  ['left', '◀', 'يسار', 0], ['right', '▶', 'يمين', 0], ['camera', '🎥', 'كاميرا', 1],
  ['handbrake', '🅿️', 'فرامل يد', 1], ['horn', '📯', 'كلاكس', 1], ['interact', '✋', 'تفاعل', 1],
  ['brake', '🛑', 'فرامل ورجوع', 0], ['run', '🏃', 'جري', 1], ['gas', '⛽', 'بنزين', 0],
];
export function mountTouchControls({ doc = globalThis.document, onInput = null, onAction = null } = {}) {
  if (!doc?.createElement || !doc.body) return { ok: false, reason: 'no_dom' };
  if (doc.getElementById?.('touha-drive')) return { ok: false, reason: 'already_mounted' };
  if (!doc.getElementById?.('touha-drive-style')) {
    const style = doc.createElement('style');
    style.id = 'touha-drive-style'; style.textContent = TOUCH_CONTROLS_CSS;
    (doc.head ?? doc.body).appendChild(style);
  }
  const state = createTouchInput();
  const root = doc.createElement('div'); root.id = 'touha-drive';
  const clusters = [doc.createElement('div'), doc.createElement('div')];
  clusters.forEach(c => { c.className = 'td-cluster'; root.appendChild(c); });
  const btns = {};
  const emit = () => {
    const input = deriveDriveInput(state);
    for (const [kind, b] of Object.entries(btns)) {
      const active = HOLD.includes(kind) ? state.held[kind].size > 0 : state.edge[kind].size > 0;
      b.className = `${b.dataset.small ? 'td-small' : ''}${active ? ' td-on' : ''}`.trim();
      b.setAttribute?.('aria-pressed', String(active));
    }
    try { onInput?.(input); } catch {}
    for (const a of drainActions(state)) { try { onAction?.(a); } catch {} }
  };
  BUTTONS.forEach(([kind, label, aria, small], i) => {
    const b = doc.createElement('button');
    b.type = 'button'; b.textContent = label; b.dataset.action = kind;
    if (small) { b.dataset.small = '1'; b.className = 'td-small'; }
    b.setAttribute?.('aria-label', aria); b.setAttribute?.('aria-pressed', 'false');
    const handler = type => e => {
      if (destroyed) return;
      if (type === 'down') { try { b.setPointerCapture?.(e.pointerId); } catch {} e.preventDefault?.(); }
      reduceTouchEvent(state, { type, pointerId: e.pointerId ?? 0, control: kind });
      emit();
    };
    b.addEventListener('pointerdown', handler('down'));
    b.addEventListener('pointerup', handler('up'));
    b.addEventListener('pointercancel', handler('cancel'));
    b.addEventListener('lostpointercapture', handler('lostcapture'));
    b.addEventListener('contextmenu', e => e.preventDefault?.());
    b.addEventListener('keydown', e => { if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
      e.preventDefault?.(); reduceTouchEvent(state, { type: 'down', pointerId: 'kbd', control: kind }); emit(); });
    b.addEventListener('keyup', e => { if (e.key !== ' ' && e.key !== 'Enter') return;
      reduceTouchEvent(state, { type: 'up', pointerId: 'kbd', control: kind }); emit(); });
    btns[kind] = b;
    clusters[i < 3 ? 0 : 1].appendChild(b); // توجيه يسار، دواسات يمين (direction:ltr)
  });
  let destroyed = false;
  const onBlur = () => { reduceTouchEvent(state, { type: 'blur' }); emit(); };
  const onVis = () => { if (doc.hidden) { reduceTouchEvent(state, { type: 'hidden' }); emit(); } };
  doc.addEventListener?.('visibilitychange', onVis);
  globalThis.addEventListener?.('blur', onBlur);
  doc.body.appendChild(root);
  return { ok: true, state, input: () => deriveDriveInput(state),
    destroy() { if (destroyed) return; destroyed = true; reduceTouchEvent(state, { type: 'reset' }); try { onInput?.(deriveDriveInput(state)); } catch {}
      doc.removeEventListener?.('visibilitychange', onVis);
      globalThis.removeEventListener?.('blur', onBlur);
      root.remove?.(); } };
}
