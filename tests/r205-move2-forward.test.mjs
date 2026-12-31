// r205 forward-move slice over r204. Live evidence r198/r199 + seq1036:
// gas held 8-26 s (14.16/18.65 s in seq1036), manual gear 1 and D1,
// handbrake off, speed 0, distance fixed at 103-105 m then 94->93 m;
// reverse moved the car once, forward stayed dead; FPS 1-2; seq1036 log
// shows pointerdown on #touha-look intercepting the gas press.
// This harness replays the host chunk order from the game's own code
// (planSimSteps -> stepVehicle -> collideOBB push/speed rule -> escape
// -> ped block/aside -> traffic SAT push, walker position reset from
// lane/s/sideOff every chunk exactly like the walker update) once with
// r204 logic (before) and once with r205 logic (after: nextEscape +
// creep cap + persistent ped aside). Code simulation, not a play session.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createVehicle, stepVehicle } from '../src/vehicles/driving.mjs';
import { planSimSteps, pedBlocksDrive, pedClearanceBlock,
  collideEscapeSteer, driveBlockReason, nextEscape, pedAsideDelta,
  buttonAtPoint, ESCAPE_CREEP_MS } from '../src/vehicles/drive-assist.mjs';
import { mountTouchControls } from '../src/ui/touha/touch-controls.mjs';

const DATA = JSON.parse(fs.readFileSync(
  new URL('../data/vehicles.json', import.meta.url), 'utf8'));
const SPEC = DATA.classes.taxi_sedan;

// collideOBB replica: SAT push along min axis + push-out normal.
function collide(pos, heading, colliders) {
  const fx = -Math.sin(heading), fz = -Math.cos(heading), sx = -fz, sz = fx;
  const axes = [[1, 0], [0, 1], [fx, fz], [sx, sz]];
  let hit = false, nx = 0, nz = 0;
  for (let iter = 0; iter < 3; iter++) {
    let pushed = false;
    for (const c of colliders) {
      if (pos.x < c.minX - 2.6 || pos.x > c.maxX + 2.6 ||
          pos.z < c.minZ - 2.6 || pos.z > c.maxZ + 2.6) continue;
      const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
      const hx = (c.maxX - c.minX) / 2, hz = (c.maxZ - c.minZ) / 2;
      const dx = pos.x - cx, dz = pos.z - cz;
      let minOv = Infinity, px = 0, pz = 0, sep = false;
      for (const [ax, az] of axes) {
        const dist = dx * ax + dz * az;
        const ov = hx * Math.abs(ax) + hz * Math.abs(az) +
          2.35 * Math.abs(fx * ax + fz * az) +
          0.95 * Math.abs(sx * ax + sz * az) - Math.abs(dist);
        if (ov <= 0) { sep = true; break; }
        if (ov < minOv) { minOv = ov; const sg = dist < 0 ? -1 : 1; px = ax * sg; pz = az * sg; }
      }
      if (sep) continue;
      pos.x += px * (minOv + .001); pos.z += pz * (minOv + .001);
      nx = px; nz = pz; hit = true; pushed = true;
    }
    if (!pushed) break;
  }
  return { hit, nx, nz };
}

function run(opts = {}, after = true) {
  const fps = opts.fps || 1, seconds = opts.seconds || 26;
  const v = createVehicle(SPEC, DATA.fuel.petrol92,
    { x: 0, z: 0, heading: 0, fuelLiters: 20 });
  if (opts.temp) v.engineTempC = opts.temp;
  if (opts.wear != null) v.wear = opts.wear;
  let pos = { x: 0, z: 0 }, heading = -Math.PI; // forward +z
  let stuck = 0, pedAside = 0, lastTraffic = -1e9, nowMs = 0, why = '';
  let escape = { stuckS: 0, sign: 0, flipT: 0, anchorX: 0, anchorZ: 0 };
  let trafficNormal = { x: 0, z: 0 }, maxSpeed = 0, minPedGap = Infinity;
  const ped = opts.ped ? { ...opts.ped, sideOff: 0 } : null;
  const walls = opts.walls || [];
  const traffic = opts.traffic ? { ...opts.traffic } : null;
  const frames = Math.round(seconds * fps);
  for (let f = 0; f < frames; f++) {
    const plan = planSimSteps(1 / fps); // FPS1: 0.25 s sim per real second
    for (let s = 0; s < plan.steps; s++) {
      const dt = plan.stepDt;
      nowMs += (1000 / fps) / plan.steps;
      const rev = opts.reverseFirst && (f / fps) < opts.reverseFirst;
      const gas = !rev, brake = !!rev;
      const prevX = pos.x, prevZ = pos.z;
      const grade = opts.grade ? opts.grade * Math.cos(v.heading) : 0;
      stepVehicle(v, { throttle: gas ? 1 : 0, reverse: brake ? 1 : 0,
        brake: 0, handbrake: false, steer: 0, grade }, dt);
      pos = { x: v.x, z: v.z }; heading = v.heading - Math.PI;
      maxSpeed = Math.max(maxSpeed, Math.abs(v.speed));
      const fx = -Math.sin(heading), fz = -Math.cos(heading);
      const col = collide(pos, heading, walls);
      if (col.hit) {
        v.x = pos.x; v.z = pos.z;
        const into = fx * v.speed * col.nx + fz * v.speed * col.nz;
        if (after) {
          if (into < -0.01 && (gas || brake)) {
            if (Math.abs(v.speed) > ESCAPE_CREEP_MS + .15) v.speed *= .25;
            else v.speed = Math.sign(v.speed) *
              Math.min(Math.abs(v.speed), ESCAPE_CREEP_MS);
          }
        } else if (into < -0.01 && stuck <= 1.5) v.speed *= .25;
      }
      const blocker = col.hit || nowMs - lastTraffic < 250 ||
        (grade > 0.08 && Math.abs(v.speed) < 0.05);
      if (after) {
        const n = col.hit ? { x: col.nx, z: col.nz } : trafficNormal;
        const esc = nextEscape(escape, { gas, blocker, speed: v.speed, dt,
          fx, fz, nx: n.x, nz: n.z, x: pos.x, z: pos.z });
        escape = esc.state; stuck = escape.stuckS;
        if (esc.rotateRate) { v.heading += esc.rotateRate * dt; heading = v.heading - Math.PI; }
      } else {
        const pressed = gas && (Math.abs(v.speed) < 0.35 || stuck > 1.5) && blocker;
        stuck = pressed ? stuck + dt : 0;
        if (stuck > 1.5) {
          const n = col.hit ? { x: col.nx, z: col.nz } : trafficNormal;
          const esc = oldEscapeSteer(fx, fz, n.x, n.z);
          if (esc) { v.heading += esc * dt * 0.9; heading = v.heading - Math.PI; }
        }
      }
      if (ped) {
        // Walker mesh position is rewritten from lane/s/sideOff every
        // chunk by the walker update: a mesh-only aside is erased.
        const px = ped.x0 + ped.sideOff, pz = ped.z0;
        const dx = px - pos.x, dz = pz - pos.z;
        const along = dx * fx + dz * fz, side = dx * fz - dz * fx;
        minPedGap = Math.min(minPedGap, Math.hypot(dx, dz));
        const intended = gas ? 1 : -1;
        const hit = pedBlocksDrive(along, side, intended, v.speed) ||
          pedClearanceBlock(along, side, intended, v.speed);
        if (hit && (gas || brake) && Math.abs(v.speed) < 0.35) {
          pedAside += dt;
          if (after && pedAside > 0.35) {
            const d = pedAsideDelta(fx, fz, side, 1.6, dt);
            ped.sideOff += d.dx; // persistent path state, survives reset
          } // before: aside moved only the mesh, reset above erases it
        } else pedAside = 0;
        if (hit && Math.abs(v.speed) > 0.02) {
          v.speed = Math.abs(v.speed) <= 0.35 ? 0 : v.speed;
          v.x = prevX; v.z = prevZ; pos = { x: prevX, z: prevZ };
        }
        ped._hit = hit;
      }
      if (traffic) {
        const dx = pos.x - traffic.x, dz = pos.z - traffic.z;
        const psx = -fz, psz = fx;
        let minOv = Infinity, pushX = 0, pushZ = 0, sep = false;
        for (const [ax, az] of [[fx, fz], [psx, psz], [0, 1], [-1, 0]]) {
          const dist = dx * ax + dz * az;
          const rp = 2.35 * Math.abs(fx * ax + fz * az) +
            .95 * Math.abs(psx * ax + psz * az);
          const rt = traffic.halfLen * Math.abs(az) +
            traffic.halfWidth * Math.abs(ax);
          const ov = rp + rt - Math.abs(dist);
          if (ov <= 0) { sep = true; break; }
          if (ov < minOv) { minOv = ov; const sg = dist < 0 ? -1 : 1; pushX = ax * sg; pushZ = az * sg; }
        }
        if (!sep) {
          lastTraffic = nowMs; trafficNormal = { x: pushX, z: pushZ };
          const pre = Math.abs(v.speed);
          pos.x += pushX * (minOv + .001); pos.z += pushZ * (minOv + .001);
          collide(pos, heading, walls); v.x = pos.x; v.z = pos.z;
          if (after) {
            if (pre > ESCAPE_CREEP_MS + .15) v.speed *= .4;
            else if (Math.abs(v.speed) > ESCAPE_CREEP_MS)
              v.speed = Math.sign(v.speed) * ESCAPE_CREEP_MS;
          } else if (pre > 0.35) v.speed *= .4;
        }
      }
      why = driveBlockReason({ gas, brake: false, handbrake: false,
        fuelLiters: v.fuelLiters, gearbox: opts.gearbox || 'manual', gear: 1,
        speed: v.speed, pedBlocked: !!ped?._hit, collided: col.hit,
        trafficBlocked: nowMs - lastTraffic < 2500,
        gradeBlocked: gas && Math.abs(v.speed) < 0.05 && grade > 0.08 && stuck > 0.6,
        energy: 100 })?.text || '';
    }
  }
  return { dist: Math.hypot(pos.x, pos.z), x: pos.x, z: pos.z,
    speed: v.speed, why, maxSpeed, minPedGap };
}

// r204 escape steer, frozen for the before replica (side press -> 0).
function oldEscapeSteer(fx, fz, nx, nz) {
  const fl = Math.hypot(fx, fz), nl = Math.hypot(nx, nz);
  if (fl < 1e-6 || nl < 1e-6) return 0;
  const ux = fx / fl, uz = fz / fl, vx = nx / nl, vz = nz / nl;
  if (ux * vx + uz * vz > -0.25) return 0;
  const t1 = [-vz, vx], t2 = [vz, -vx];
  const tt = (ux * t1[0] + uz * t1[1]) >= (ux * t2[0] + uz * t2[1]) ? t1 : t2;
  const cross = ux * tt[1] - uz * tt[0];
  return cross === 0 ? 1 : -Math.sign(cross);
}
const WALL = [{ minX: -5, maxX: 5, minZ: 2.35, maxZ: 12 }];
const CORNER = [...WALL, { minX: 0.95, maxX: 8, minZ: -6, maxZ: 12 }];
const TRAFFIC = { x: 0, z: 4.7, halfLen: 2.35, halfWidth: .95 };

test('r205 clean: gas + gear1/D + handbrake off moves, FPS1 and FPS2', () => {
  for (const fps of [1, 2]) for (const gearbox of ['manual', 'auto']) {
    const r = run({ fps, gearbox }, true);
    assert.ok(r.dist > 40, `fps${fps} ${gearbox} dist ${r.dist.toFixed(1)}m/26s`);
  }
});

test('r205 ped beside in clearance band: before permanent, after asides', () => {
  // side 1.42 m: past walker-AI car-hold box (1.40), inside safe side
  // (1.45); mesh-only aside erased by walker reset = both directions dead.
  const b = run({ ped: { x0: 1.42, z0: 0 } }, false);
  const a = run({ ped: { x0: 1.42, z0: 0 } }, true);
  assert.ok(b.dist < 0.05 && Math.abs(b.speed) < 0.05, `before dist ${b.dist}`);
  assert.match(b.why, /حد قريب/);
  assert.ok(a.dist > 30, `after dist ${a.dist.toFixed(1)}m`);
  assert.ok(a.minPedGap > 1.0, `never drives through person, gap ${a.minPedGap.toFixed(2)}`);
});

test('r205 ped ahead: after steps aside, car passes without contact', () => {
  const a = run({ ped: { x0: 0, z0: 1.8 } }, true);
  assert.ok(a.dist > 20, `after dist ${a.dist.toFixed(1)}m`);
  assert.ok(a.minPedGap > 0.9, `gap ${a.minPedGap.toFixed(2)}`);
});

test('r205 wall head-on FPS1: before crawls, after escapes measured', () => {
  const b = run({ walls: WALL }, false), a = run({ walls: WALL }, true);
  assert.ok(b.dist < 3, `before dist ${b.dist.toFixed(2)}m in 26s real`);
  assert.ok(a.dist > 6, `after dist ${a.dist.toFixed(2)}m`);
  assert.match(a.why + b.why, /لازقة/);
});

test('r205 corner: before phantom speed trapped, after leaves', () => {
  const b = run({ walls: CORNER }, false), a = run({ walls: CORNER }, true);
  assert.ok(b.dist < 0.5 && b.maxSpeed > 8,
    `before dist ${b.dist.toFixed(2)} maxSpeed ${b.maxSpeed.toFixed(1)}`);
  assert.ok(a.maxSpeed <= ESCAPE_CREEP_MS + 0.9,
    `after speed capped, max ${a.maxSpeed.toFixed(2)}`);
  assert.ok(a.dist > 3, `after dist ${a.dist.toFixed(2)}m (flipped out of corner)`);
});

test('r205 traffic ahead FPS1: before timer resets forever, after escapes', () => {
  const b = run({ traffic: TRAFFIC }, false), a = run({ traffic: TRAFFIC }, true);
  assert.ok(b.dist < 0.05, `before dist ${b.dist.toFixed(3)} speed ${b.speed.toFixed(2)}`);
  assert.match(b.why, /مرور/);
  assert.ok(a.dist > 20, `after dist ${a.dist.toFixed(1)}m`);
});

test('r205 reverse-then-forward: reverse works, forward no longer dead', () => {
  for (const [name, opts] of [
    ['wall', { walls: WALL, reverseFirst: 3 }],
    ['traffic', { traffic: TRAFFIC, reverseFirst: 3 }],
    ['ped beside', { ped: { x0: 1.42, z0: 0 }, reverseFirst: 3 }],
  ]) {
    const b = run(opts, false), a = run(opts, true);
    assert.ok(a.dist > (name === 'wall' ? 2.5 : 8),
      `${name} after dist ${a.dist.toFixed(1)}m`);
    console.log(`R205 rev->fwd ${name} before=${b.dist.toFixed(2)}m after=${a.dist.toFixed(2)}m`);
  }
});

test('r205 grade bump hot/worn: named, turns off the bump, moves', () => {
  const b = run({ grade: .15, temp: 120, wear: 1 }, false);
  const a = run({ grade: .15, temp: 120, wear: 1 }, true);
  assert.ok(b.dist < 0.2, `before dist ${b.dist.toFixed(2)}`);
  assert.match(b.why + a.why, /مطب/);
  assert.ok(a.dist > 0.8 && a.speed > 0.2, `after dist ${a.dist.toFixed(2)}m v ${a.speed.toFixed(2)}`);
});

test('r205 nextEscape unit: latch, flip on no progress, reset on release', () => {
  let st = { stuckS: 0, sign: 0, flipT: 0, anchorX: 0, anchorZ: 0 };
  const inp = { gas: true, blocker: true, speed: 1.2, dt: 1 / 32,
    fx: 0, fz: 1, nx: 0, nz: -1, x: 0, z: 0 };
  let out;
  for (let i = 0; i < 40; i++) out = nextEscape(st, inp);
  assert.ok(out.rotateRate > 0, 'rotates after 0.6s stuck at creep speed');
  const sign1 = st.sign;
  for (let i = 0; i < 60; i++) out = nextEscape(st, inp); // no progress
  assert.equal(st.sign, -sign1, 'sign flips when rotation makes no progress');
  for (let i = 0; i < 80; i++) out = nextEscape(st, inp);
  assert.equal(st.sign, -sign1, 'only one flip per press episode');
  out = nextEscape(st, { ...inp, gas: false });
  assert.equal(out.rotateRate, 0); assert.equal(st.stuckS, 0);
  // high speed into a wall is a crash, not an escape press
  st = { stuckS: 0, sign: 0, flipT: 0, anchorX: 0, anchorZ: 0 };
  out = nextEscape(st, { ...inp, speed: 9 });
  assert.equal(out.pressed, false);
});

test('r205 look intercept: press at gas coords reaches touch.gas, not look', () => {
  class El {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase(); this.children = [];
      this.dataset = {}; this.style = { setProperty() {}, removeProperty() {} };
      this.className = ''; this.id = ''; this.hidden = false;
      this.textContent = ''; this.listeners = {}; this.rect = null; this.captured = [];
    }
    appendChild(c) { this.children.push(c); c.parent = this; return c; }
    addEventListener(t, f) { (this.listeners[t] ??= []).push(f); }
    removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter(x => x !== f); }
    setAttribute(k, v) { this['attr_' + k] = v; }
    getBoundingClientRect() { return this.rect; }
    setPointerCapture(pid) { this.captured.push(pid); }
    blur() {} remove() {} closest() { return null; }
    contains(o) { return o === this || this.children.some(c => c.contains?.(o)); }
    fire(type, ev) { for (const f of this.listeners[type] || []) f(ev); }
  }
  const doc = { body: new El('body'), head: new El('head'),
    documentElement: new El('html'), hidden: false, listeners: {},
    createElement: t => new El(t), createTextNode: t => ({ textContent: t }),
    getElementById: () => null, elementFromPoint: () => null,
    addEventListener(t, f) { (this.listeners[t] ??= []).push(f); },
    removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter(x => x !== f); } };
  const inputs = []; let lookCalls = 0;
  const touch = mountTouchControls({ doc,
    onInput: i => inputs.push({ ...i }), onLook: () => lookCalls++ });
  assert.equal(touch.ok, true);
  const root = doc.body.children.find(c => c.id === 'touha-drive');
  const lookEl = doc.body.children.find(c => c.id === 'touha-look');
  assert.ok(root && lookEl, 'drive cluster + look layer mounted');
  const findBtn = kind => { let f = null;
    const walk = el => { for (const c of el.children || []) {
      if (c.dataset?.action === kind) f = c; walk(c); } };
    walk(root); return f; };
  const gas = findBtn('gas'), brake = findBtn('brake');
  gas.rect = { left: 300, right: 368, top: 500, bottom: 568, width: 68, height: 68 };
  brake.rect = { left: 220, right: 288, top: 500, bottom: 568, width: 68, height: 68 };
  const btns = [gas, brake].map(b => ({ action: b.dataset.action,
    rect: b.rect, hidden: b.hidden, disabled: false }));
  // Geometric choice at the gas button centre is gas, never look.
  assert.equal(buttonAtPoint(btns, 334, 534), 'gas');
  assert.equal(buttonAtPoint(btns, 254, 534), 'brake');
  assert.equal(buttonAtPoint(btns, 180, 300), null, 'empty space stays look');
  // Before (seq1036): cluster inert while playing -> geometric fallback
  // in touch-controls refuses, press lands on look, gas stays false.
  root.inert = true;
  const ev = { button: 0, buttons: 1, pointerId: 11, pointerType: 'touch',
    clientX: 334, clientY: 534, target: lookEl,
    preventDefault() {}, stopPropagation() {} };
  for (const f of doc.listeners.pointerdown || []) f(ev);
  assert.equal(touch.input().gas, false, 'before: inert cluster, gas dead');
  // After (host guard): inert cleared while playing, press forwarded to
  // the gas button itself -> touch.gas true, look never sees it.
  root.inert = false;
  gas.fire('pointerdown', ev);
  assert.equal(touch.input().gas, true, 'after: forwarded press holds gas');
  assert.equal(inputs.at(-1).gas, true, 'host onInput sees touch.gas=true');
  assert.equal(lookCalls, 0, 'look layer never received the press');
  gas.fire('pointerup', { ...ev, buttons: 0 });
  assert.equal(touch.input().gas, false, 'forwarded release frees gas');
  touch.destroy();
});

test('r205 index wiring: escape, persistent aside, look guard, log fields', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /nextEscape\(escape205/);
  assert.match(html, /pedAsideDelta\(fx, fz, side205, 1\.6, dt\)/);
  assert.match(html, /b205\.sideOff = \(b205\.sideOff \|\| 0\) \+ d205\.dx/);
  assert.match(html, /userData\.aside205/);
  assert.match(html, /#touha-look\{z-index:6!important\}/);
  assert.match(html, /#touha-drive\{z-index:30!important\}/);
  assert.match(html, /look-intercept-forward/);
  assert.match(html, /buttonAtPoint\(btns205\.map/);
  assert.match(html, /#touha-drive,#touha-look,/);
  assert.match(html, /escape205=' \+ m\.escape205/);
  assert.match(html, /stuck205: Math\.round\(escape205\.stuckS/);
  assert.doesNotMatch(html, /collideStuck199/);
});

test('r205 numbers (printed for the before/after sheet, FPS1, 26s real)', () => {
  const rows = [
    ['clean', {}],
    ['ped-beside-1.42', { ped: { x0: 1.42, z0: 0 } }],
    ['ped-ahead', { ped: { x0: 0, z0: 1.8 } }],
    ['wall', { walls: WALL }],
    ['corner', { walls: CORNER }],
    ['traffic', { traffic: TRAFFIC }],
    ['grade-hot-worn', { grade: .15, temp: 120, wear: 1 }],
    ['rev3s->gas wall', { walls: WALL, reverseFirst: 3 }],
    ['rev3s->gas traffic', { traffic: TRAFFIC, reverseFirst: 3 }],
  ];
  for (const [name, opts] of rows) {
    const b = run(opts, false), a = run(opts, true);
    console.log(`R205 ${name} before dist=${b.dist.toFixed(2)}m v=${b.speed.toFixed(2)} maxV=${b.maxSpeed.toFixed(2)} why=${b.why ? 'named' : 'SILENT'} | after dist=${a.dist.toFixed(2)}m v=${a.speed.toFixed(2)} maxV=${a.maxSpeed.toFixed(2)}`);
  }
});
