// Regression (review over r154): SW network-first without timeout on the
// no-cache fallback / CDN / asset-miss / install paths, cache-first assets
// stale forever when BUILD is not bumped (and caches.match searching every
// cache on the origin), repeated non-fatal loader errors postponing the
// stall-failure declaration, double-tap install calling prompt() twice on
// one beforeinstallprompt event, and resize with zero height poisoning
// camera.aspect / canvas size.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const swSrc = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://seifk5859-netizen.github.io';
const SCOPE = ORIGIN + '/ya-osta/';

// ---------- SW harness: fake timers so timeouts are flushed by hand ----------
function makeResponse(body, { ok = true, status = 200, date = null } = {}) {
  return {
    body, ok, status,
    headers: { get: (n) => (n.toLowerCase() === 'date' ? date : null) },
    clone() { return makeResponse(body, { ok, status, date }); },
  };
}
function keyOf(k) {
  const s = typeof k === 'string' ? k : k.url;
  return new URL(s, SCOPE).href;
}
function loadSW(fetchImpl) {
  const listeners = {};
  const timers = []; const createdMs = [];
  const fetchCalls = [];
  const stores = new Map(); // cache name -> Map(key -> response)
  const cacheObj = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      match: async (k) => store.get(keyOf(k)),
      put: async (k, r) => { store.set(keyOf(k), r); },
      addAll: async () => { throw new Error('addAll must not be used (no timeout)'); },
    };
  };
  const caches = {
    open: async (name) => cacheObj(name),
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async () => { throw new Error('global caches.match must not be used'); },
  };
  let skipWaitingCalls = 0;
  const sandbox = {
    console, URL, AbortController, Promise, Date, Error, Number, Math,
    setTimeout: (cb, ms) => { const t = { cb, ms, cleared: false }; timers.push(t); createdMs.push(ms); return t; },
    clearTimeout: (t) => { if (t) t.cleared = true; },
    caches,
    fetch: (req, opts) => { fetchCalls.push({ req, opts }); return fetchImpl(req, opts, fetchCalls.length); },
    self: null,
  };
  sandbox.self = {
    location: { origin: ORIGIN },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    skipWaiting: async () => { skipWaitingCalls++; },
    clients: { claim: async () => {} },
  };
  vm.createContext(sandbox);
  vm.runInContext(swSrc, sandbox);
  const flushTimers = () => { for (const t of timers.splice(0)) if (!t.cleared) t.cb(); };
  const timerMs = () => timers.filter((t) => !t.cleared).map((t) => t.ms);
  function dispatchFetch(request) {
    const waits = [];
    let responded;
    const event = {
      request,
      respondWith: (p) => { responded = Promise.resolve(p); },
      waitUntil: (p) => { waits.push(Promise.resolve(p)); },
    };
    listeners.fetch(event);
    return { responded, waits, settleWaits: () => Promise.all(waits) };
  }
  const req = (path, extra = {}) => ({
    method: 'GET', mode: 'cors',
    url: path.startsWith('http') ? path : SCOPE + path,
    headers: { has: () => false },
    ...extra,
  });
  const seed = (cacheName, key, response) => cacheObj(cacheName).put(key, response);
  const currentCacheName = () => [...stores.keys()].find((k) => k.startsWith('ya-osta-r169'));
  return { listeners, timers, createdMs, timerMs, flushTimers, fetchCalls, stores, dispatchFetch, req, seed, currentCacheName, skipWaiting: () => skipWaitingCalls };
}
// A fetch that only settles when its abort signal fires (hung network).
const hungFetch = (req, opts) => new Promise((_, reject) => {
  opts.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
});
const tick = () => new Promise((r) => setImmediate(r));

// 1) Code network-first: hung network + cache -> cached after the 4s timer,
//    and the fetch carried an abort signal.
{
  const sw = loadSW(hungFetch);
  // Learn the current cache name by seeding through a first successful fetch.
  const probe = loadSW(async () => makeResponse('x'));
  await probe.dispatchFetch(probe.req('assets/textures/a.webp')).responded;
  const cacheName = probe.currentCacheName();
  assert.ok(cacheName, 'current build cache created');
  await sw.seed(cacheName, 'src/city/city.mjs', makeResponse('cached-code'));
  const { responded } = sw.dispatchFetch(sw.req('src/city/city.mjs'));
  await tick();
  assert.deepEqual(sw.timerMs(), [4000], 'code fetch bounded by 4s timer');
  assert.ok(sw.fetchCalls[0].opts.signal, 'code fetch has abort signal');
  sw.flushTimers();
  assert.equal((await responded).body, 'cached-code', 'hung code fetch falls back to cache');
}

// 2) Code network-first with NO cache: first attempt times out, the retry is
//    also bounded (15s) instead of hanging forever, then succeeds.
{
  let n = 0;
  const sw = loadSW((req, opts) => (++n === 1 ? hungFetch(req, opts) : Promise.resolve(makeResponse('fresh-code'))));
  const { responded, settleWaits } = sw.dispatchFetch(sw.req('src/city/city.mjs'));
  await tick();
  sw.flushTimers(); // abort attempt 1
  await tick(); await tick();
  assert.equal(sw.fetchCalls.length, 2, 'fallback retry issued');
  assert.ok(sw.fetchCalls[1].opts.signal, 'fallback retry has abort signal (was unbounded)');
  assert.deepEqual(sw.createdMs, [4000, 15000], 'fallback retry bounded by 15s timer');
  assert.equal((await responded).body, 'fresh-code');
  await settleWaits();
}

// 3) Navigation + CDN + asset-miss fetches are all signal-bounded too.
{
  const sw = loadSW(async () => makeResponse('ok'));
  await sw.dispatchFetch(sw.req('', { mode: 'navigate' })).responded;
  await sw.dispatchFetch(sw.req('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js')).responded;
  await sw.dispatchFetch(sw.req('assets/textures/b.webp')).responded;
  assert.equal(sw.fetchCalls.length, 3);
  for (const c of sw.fetchCalls) assert.ok(c.opts.signal, 'every SW fetch carries an abort signal');
  assert.ok(!/fetch\(request\)/.test(swSrc) && !/fetch\(request, \{ cache:/.test(swSrc),
    'no bare unbounded fetch(request) left in sw.js');
}

// 4) Install: hung precache file -> install fails on its timer, nothing is
//    put in the new cache, skipWaiting never runs (old SW stays in charge).
{
  const sw = loadSW((req, opts) => (String(req).includes('city.mjs') ? hungFetch(req, opts) : Promise.resolve(makeResponse('f'))));
  const waits = [];
  sw.listeners.install({ waitUntil: (p) => waits.push(Promise.resolve(p)) });
  await tick();
  assert.ok(sw.timerMs().includes(30000), 'install fetches bounded by 30s timers');
  assert.ok(sw.fetchCalls.every((c) => c.opts.signal && c.opts.cache === 'no-cache'),
    'precache bypasses HTTP cache with abort signals');
  sw.flushTimers();
  await assert.rejects(waits[0], /aborted/, 'hung precache rejects install instead of hanging');
  const name = sw.currentCacheName();
  assert.ok(!name || sw.stores.get(name).size === 0, 'failed install leaves no partial cache');
  assert.equal(sw.skipWaiting(), 0, 'skipWaiting not called on failed install');
}
// 4b) Install success: every CORE file put, then skipWaiting once.
{
  const sw = loadSW(async () => makeResponse('f'));
  const waits = [];
  sw.listeners.install({ waitUntil: (p) => waits.push(Promise.resolve(p)) });
  await waits[0];
  const name = sw.currentCacheName();
  assert.ok(sw.stores.get(name).size >= 40, 'all CORE files precached');
  assert.equal(sw.skipWaiting(), 1);
}

// 5) Cache-first asset stale without a BUILD bump: old copy served instantly,
//    background revalidation stores the new copy for the next load.
{
  const sw = loadSW(async () => makeResponse('new-texture', { date: new Date().toUTCString() }));
  const probe = loadSW(async () => makeResponse('x'));
  await probe.dispatchFetch(probe.req('assets/textures/a.webp')).responded;
  const cacheName = probe.currentCacheName();
  const oldDate = new Date(Date.now() - 2 * 60 * 60 * 1000).toUTCString();
  await sw.seed(cacheName, 'assets/textures/a.webp', makeResponse('old-texture', { date: oldDate }));
  const { responded, settleWaits } = sw.dispatchFetch(sw.req('assets/textures/a.webp'));
  assert.equal((await responded).body, 'old-texture', 'stale asset served immediately (no wait)');
  await settleWaits();
  assert.equal(sw.stores.get(cacheName).get(keyOf('assets/textures/a.webp')).body, 'new-texture',
    'background revalidation refreshed the asset despite same BUILD');
}
// 5b) Fresh asset: served from cache, zero network.
{
  const sw = loadSW(async () => { throw new Error('network must not be touched'); });
  const probe = loadSW(async () => makeResponse('x'));
  await probe.dispatchFetch(probe.req('assets/textures/a.webp')).responded;
  await sw.seed(probe.currentCacheName(), 'assets/textures/a.webp',
    makeResponse('fresh', { date: new Date().toUTCString() }));
  const { responded } = sw.dispatchFetch(sw.req('assets/textures/a.webp'));
  assert.equal((await responded).body, 'fresh');
  assert.equal(sw.fetchCalls.length, 0, 'fresh cached asset does not revalidate');
}
// 5c) Asset only in an OLD build cache is never served (match is scoped to
//     the current cache, not every cache on the origin).
{
  const sw = loadSW(async () => makeResponse('from-network'));
  await sw.seed('ya-osta-r152-old', 'assets/textures/a.webp', makeResponse('ancient'));
  const { responded, settleWaits } = sw.dispatchFetch(sw.req('assets/textures/a.webp'));
  assert.equal((await responded).body, 'from-network', 'old-build cache asset not served');
  await settleWaits();
}

// 6) Repeated non-fatal errors must not postpone the stall-failure: the
//    handler body never touches lastProgressAt, and failed resources do not
//    count as progress either.
{
  const start = html.indexOf('function noteNonFatal');
  const body = html.slice(start, html.indexOf('\n  }', start)).replace(/\/\/.*$/gm, '');
  assert.ok(start >= 0 && !body.includes('lastProgressAt'),
    'noteNonFatal must not reset the stall timer');
  assert.match(html, /e\.responseStatus && e\.responseStatus >= 400\) return;/,
    'failed resources are not progress');
  assert.match(html, /idleS >= 45/, 'stall failure still declared at 45s of no real progress');
}

// 7) Install double-tap: prompt() exactly once per beforeinstallprompt event,
//    across buttons and repeat taps, until a new event arrives.
{
  const script = html.slice(html.lastIndexOf('<script>') + '<script>'.length, html.lastIndexOf('</script>'));
  const mkBtn = () => ({
    hidden: true, disabled: false, _click: null,
    addEventListener(type, fn) { if (type === 'click') this._click = fn; },
  });
  const els = { installBtn: mkBtn(), yaLoadInstall: mkBtn(), pauseInstallBtn: mkBtn(),
    installHint: { hidden: true, textContent: '' }, yaLoadInstallHint: { hidden: true, textContent: '' },
    pauseInstallHint: { hidden: true, textContent: '' } };
  const handlers = {};
  const sandbox = {
    console, Promise,
    document: { getElementById: (id) => els[id] || null, documentElement: { dataset: {} } },
    navigator: { userAgent: 'Android Chrome' },
    matchMedia: () => ({ matches: false }),
    location: { reload() {} },
    addEventListener: (type, fn) => { handlers[type] = fn; },
  };
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox);
  let promptCalls = 0;
  let resolveChoice;
  const ev1 = {
    preventDefault() {},
    prompt() { promptCalls++; return Promise.resolve(); },
    userChoice: new Promise((r) => { resolveChoice = r; }),
  };
  handlers.beforeinstallprompt(ev1);
  assert.equal(els.installBtn.hidden, false, 'install buttons shown');
  const p1 = els.installBtn._click();
  const p2 = els.yaLoadInstall._click(); // second button, same tick
  const p3 = els.installBtn._click();    // double-tap, same tick
  assert.equal(promptCalls, 1, 'prompt() called exactly once despite triple tap');
  assert.equal(els.installBtn.hidden, true, 'buttons hidden once prompt is claimed');
  resolveChoice({ outcome: 'dismissed' });
  await Promise.all([p1, p2, p3]);
  await els.pauseInstallBtn._click();
  assert.equal(promptCalls, 1, 'consumed event never re-prompted after dismissal');
  let prompt2 = 0;
  handlers.beforeinstallprompt({
    preventDefault() {},
    prompt() { prompt2++; return Promise.resolve(); },
    userChoice: Promise.resolve({ outcome: 'accepted' }),
  });
  assert.equal(els.installBtn.hidden, false, 'new event re-shows buttons');
  assert.equal(els.installBtn.disabled, false, 'new event re-enables buttons');
  await els.installBtn._click();
  assert.equal(prompt2, 1, 'new event can prompt once');
}

// 8) Resize with zero/invalid dimensions keeps the last good size; a valid
//    resize afterwards applies normally. Boot guards prevent Infinity aspect.
{
  const start = html.indexOf('const onResize');
  const end = html.indexOf("addEventListener('resize', onResize);", start);
  assert.ok(start >= 0 && end > start, 'onResize block found');
  const sizes = [];
  const sandbox = {
    innerWidth: 800, innerHeight: 400, Number, Math,
    camera: { aspect: 2, fov: 62, updateProjectionMatrix() {} },
    renderer: { setSize: (w, h) => sizes.push([w, h]) },
  };
  vm.createContext(sandbox);
  vm.runInContext(html.slice(start, end) + '\nthis.__onResize = onResize;', sandbox);
  sandbox.innerHeight = 0; sandbox.__onResize();
  assert.equal(sandbox.camera.aspect, 2, 'zero height keeps last good aspect (not Infinity)');
  assert.equal(sizes.length, 0, 'zero height does not resize canvas to 0');
  sandbox.innerWidth = 0; sandbox.innerHeight = 600; sandbox.__onResize();
  assert.equal(sandbox.camera.aspect, 2, 'zero width keeps last good aspect');
  sandbox.innerWidth = NaN; sandbox.__onResize();
  assert.equal(sandbox.camera.aspect, 2, 'NaN width ignored');
  sandbox.innerWidth = 400; sandbox.innerHeight = 800; sandbox.__onResize();
  assert.equal(sandbox.camera.aspect, 0.5, 'valid portrait resize applies');
  assert.ok(sandbox.camera.fov > 62 && sandbox.camera.fov <= 80, 'portrait fov widened and capped');
  assert.deepEqual(sizes, [[400, 800]]);
  assert.match(html, /renderer\.setSize\(Math\.max\(1, innerWidth \|\| 1\), Math\.max\(1, innerHeight \|\| 1\)\)/,
    'boot renderer size guarded against zero');
  assert.match(html, /PerspectiveCamera\(62, Math\.max\(1, innerWidth \|\| 1\) \/ Math\.max\(1, innerHeight \|\| 1\)/,
    'boot camera aspect guarded against zero height');
  assert.match(html, /addEventListener\('orientationchange', onResize\)/);
  assert.match(html, /visualViewport\?\.addEventListener\('resize', onResize\)/);
}

// Build stamp untouched (parent bumps on merge).
assert.match(html, /build r169 ·/);
assert.match(swSrc, /const BUILD = 'r169-/);

console.log('sw-cache-install-resize PASS');
