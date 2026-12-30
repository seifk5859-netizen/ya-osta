// Vehicle driving model — Tamer slice. Pure, deterministic, no rendering.
// Specs come from data/vehicles.json (single source); this module only steps
// state. Fixed 60Hz substeps internally, so frame rate never changes physics.
// Rapier will own collisions later; this is the drivetrain/steering feel layer
// that feeds it (and the fallback if WASM physics is unavailable on Low).

const G = 9.81;
const HP_W = 745.7;
const STEP = 1 / 60;

const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, finite(v, lo)));
const clamp01 = (v) => clamp(v, 0, 1);

export function createVehicle(classSpec, fuelSpec, opts = {}) {
  if (!classSpec?.physics || !classSpec?.body) throw new Error("classSpec from data/vehicles.json required");
  return {
    spec: classSpec,
    fuelSpec: fuelSpec ?? { power_factor: 1, engine_wear: 1, price_factor: 1 },
    x: finite(opts.x), z: finite(opts.z),
    heading: finite(opts.heading), // radians, 0 = +Z, grows toward +X
    speed: 0, // m/s, signed
    steer: 0, // -1..1 smoothed
    gear: 1, rpm: 900,
    fuelLiters: Math.max(0, finite(opts.fuelLiters, 20)),
    odometerM: 0,
    engineTempC: 70,
    wear: clamp01(opts.wear ?? 0),
    skidding: false,
    overheated: false,
  };
}

function substep(v, input, dt) {
  const p = v.spec.physics;
  const throttle = v.fuelLiters > 0 ? clamp01(input.throttle) : 0;
  const brake = clamp01(input.brake);
  const reverse = clamp01(input.reverse);
  const handbrake = !!input.handbrake;

  // Steering: less lock at speed, smoothed toward the driver's input.
  const speedAbs = Math.abs(v.speed);
  const maxSteerRad = 0.55 / (1 + speedAbs * 0.06); // ~31deg parking, ~7deg highway
  const targetSteer = clamp(finite(input.steer, 0), -1, 1);
  v.steer += clamp(targetSteer - v.steer, -3.2 * dt, 3.2 * dt);
  const steerRad = v.steer * maxSteerRad;

  // Engine force from power, capped by tyre grip; overheating cuts power.
  v.overheated = v.engineTempC > 115;
  const powerW = p.power_hp * HP_W * clamp(v.fuelSpec.power_factor, 0.5, 1.2) * (v.overheated ? 0.45 : 1);
  const gripAccel = p.grip * G;
  let accel = 0;
  if (throttle > 0 && v.speed >= 0) {
    accel += Math.min((throttle * powerW) / (p.mass_kg * Math.max(v.speed, 4)), gripAccel * 0.75);
  }
  if (reverse > 0 && v.speed <= 0.5) {
    accel -= Math.min(reverse * 2.2, gripAccel * 0.4);
  }
  // Drag + rolling resistance.
  accel -= 0.00035 * v.speed * speedAbs + Math.sign(v.speed) * 0.12;
  // Brakes never push the car backwards; handbrake locks the rear axle.
  if (brake > 0 && v.speed !== 0) {
    const decel = brake * p.brake_mps2 * dt;
    v.speed -= Math.sign(v.speed) * Math.min(speedAbs, decel);
  }
  if (handbrake && v.speed !== 0) {
    const decel = p.brake_mps2 * 0.7 * dt;
    v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), decel);
  }
  v.speed += accel * dt;
  const topMs = (p.top_speed_kmh / 3.6) * clamp(v.fuelSpec.power_factor, 0.5, 1.05);
  v.speed = clamp(v.speed, -4.2, topMs); // reverse capped ~15 km/h
  if (throttle === 0 && reverse === 0 && Math.abs(v.speed) < 0.08) v.speed = 0;

  // Bicycle model yaw, with lateral grip limit -> skid + speed scrub.
  const yawRate = (v.speed / v.spec.body.wheelbase_m) * Math.tan(steerRad);
  const lateral = Math.abs(yawRate * v.speed);
  v.skidding = lateral > gripAccel || (handbrake && speedAbs > 3);
  const yawApplied = lateral > gripAccel ? Math.sign(yawRate) * (gripAccel / Math.max(speedAbs, 0.1)) : yawRate;
  v.heading += yawApplied * dt;
  if (v.skidding && !handbrake) v.speed *= 1 - 0.35 * dt;

  v.x += Math.sin(v.heading) * v.speed * dt;
  v.z += Math.cos(v.heading) * v.speed * dt;
  const dist = Math.abs(v.speed) * dt;
  v.odometerM += dist;

  // Fuel: ~8 L/100km for the taxi at cruise, scaled by mass and load.
  // Reverse burns fuel too (load counts at half throttle).
  const load = Math.max(throttle, reverse * 0.5);
  const litersPerMeter = (0.000035 + load * 0.00011) * (p.mass_kg / 1250);
  v.fuelLiters = Math.max(0, v.fuelLiters - litersPerMeter * dist - load * 0.0004 * dt);

  // Engine heat: traffic (slow + throttle) cooks it past the 115C cut,
  // airflow cools it. Jam creeping must be able to overheat; cruise must not.
  const heatTarget = 90 + load * 34 - Math.min(speedAbs, 25) * 1.1;
  v.engineTempC += clamp(heatTarget - v.engineTempC, -1.2 * dt, 0.35 * dt);
  v.engineTempC = clamp(v.engineTempC, 40, 130);

  // Wear grows with throttle and the fuel's wear factor (80/gas wear faster).
  v.wear = clamp01(v.wear + throttle * clamp(v.fuelSpec.engine_wear, 0.5, 2) * 0.000002 * dt * 60);

  // Automatic gears from speed fraction; rpm follows within the gear band.
  const frac = clamp01(Math.max(v.speed, 0) / topMs);
  v.gear = v.speed < -0.1 ? -1 : 1 + Math.min(4, Math.floor(frac * 5));
  const band = (frac * 5) % 1;
  v.rpm = Math.round(900 + throttle * 900 + band * 3200);
  return v;
}

export function stepVehicle(v, input = {}, dt = STEP) {
  let remaining = clamp(dt, 0, 0.25); // tab-switch hitch never teleports the car
  while (remaining > 1e-9) {
    const h = Math.min(STEP, remaining);
    substep(v, input, h);
    remaining -= h;
  }
  return v;
}

export const kmh = (v) => Math.round(v.speed * 3.6);
