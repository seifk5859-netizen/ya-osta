// Regression (review over r155): the loader's visible "new game" button
// deleted touha-phone-v1 outright, wiping player settings (quality,
// gearbox, text/button scale, sensitivities, radio) — while both start-
// screen new-game paths (r149) preserve settings and write a fresh `at`
// stamp (lensFix151) so an old tab cannot resurrect the pre-reset phone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf("newGameBtn.addEventListener('click'");
const end = html.indexOf('setPct(pct,', start); // r162 loader peak restore
assert.ok(start >= 0 && end > start, 'loader new-game handler found');
const handlerSrc = html.slice(start, end);

function run(phoneRaw) {
  const store = new Map([['bahr-el-noor-save', '{"money":999}']]);
  if (phoneRaw !== undefined) store.set('touha-phone-v1', phoneRaw);
  let click = null, reloaded = 0;
  const btn = { disabled: false, textContent: '',
    addEventListener: (type, fn) => { if (type === 'click') click = fn; } };
  const sandbox = {
    newGameArmed: false,
    newGameBtn: btn,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      removeItem: (k) => store.delete(k),
      setItem: (k, v) => store.set(k, String(v)),
    },
    location: { reload: () => { reloaded++; } },
  };
  vm.createContext(sandbox);
  vm.runInContext(handlerSrc, sandbox);
  click(); // first tap only arms
  assert.ok(store.has('bahr-el-noor-save'), 'first tap must not delete the save');
  assert.equal(reloaded, 0, 'first tap must not reload');
  const before = Date.now();
  click(); // second tap resets
  return { store, reloaded, btn, before };
}

// 1) Settings survive; progress/phone state reset; fresh at stamp.
{
  const settings = { quality: 'low', gearbox: 'manual', textScale: 1.3,
    buttonScale: 1.2, vibration: false, lookSensitivity: 0.7,
    steerSensitivity: 1.4, radio: 'quran' };
  const phone = JSON.stringify({ settings, battery: 0.03, phoneDead: true,
    volume: 0.1, muted: true, history: { messages: ['old'] },
    unread: { messages: 5 }, inbox: { a: 1 }, ledger: [{ n: 1 }], at: 123 });
  const { store, reloaded, btn, before } = run(phone);
  assert.equal(store.has('bahr-el-noor-save'), false, 'game save deleted');
  const kept = JSON.parse(store.get('touha-phone-v1'));
  assert.deepEqual(kept.settings, settings, 'player settings preserved');
  assert.equal(kept.battery, 0.82);
  assert.equal(kept.phoneDead, false);
  assert.deepEqual(kept.history, { messages: [], delivery: [], family: [] });
  assert.deepEqual(kept.unread, { messages: 0, delivery: 0, family: 0 });
  assert.deepEqual(kept.inbox, {});
  assert.deepEqual(kept.ledger, []);
  assert.ok(kept.at >= before && kept.at <= Date.now(), 'fresh at stamp written');
  assert.equal(btn.disabled, true);
  assert.equal(reloaded, 1);
}

// 2) Corrupt phone save: both keys removed, no throw, reload once.
{
  const { store, reloaded } = run('{not json');
  assert.equal(store.size, 0, 'corrupt phone save fully removed');
  assert.equal(reloaded, 1);
}

// 3) No settings object (or an array): phone key stays deleted.
for (const raw of ['{"battery":0.5}', '{"settings":[1,2]}', undefined]) {
  const { store, reloaded } = run(raw);
  assert.equal(store.has('bahr-el-noor-save'), false);
  assert.equal(store.has('touha-phone-v1'), false, 'no settings to keep');
  assert.equal(reloaded, 1);
}

console.log('loader-newgame-settings PASS');
