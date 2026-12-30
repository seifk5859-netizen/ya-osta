// Elevator state machine + movement — 12 states, from docs/home-elevator.md.
// Invariants: no motion before both doors closed; doors open only when
// aligned within +-2cm; rider moves by platformDelta, never parenting.
// Overload (> capacityKg) holds the doors open and prevents departure:
// the car neither closes its doors nor moves until the load is back within
// capacity. Drive it with requestFloor(floor) + tick(dtSeconds) each frame;
// render the cabin at positionM and move any rider by platformDelta.

export type ElevatorState =
  | "idle_closed"
  | "doors_opening"
  | "doors_open"
  | "doors_closing"
  | "doors_blocked"
  | "accelerating"
  | "cruising"
  | "decelerating"
  | "leveling"
  | "arrived"
  | "overload"
  | "out_of_service";

/** Events tick() can report; each is emitted once, when it actually happens. */
export type ElevatorEvent =
  | "doors_open"
  | "doors_closed"
  | "departed"
  | "arrived"
  | "overload"
  | "overload_cleared";

export const ELEVATOR = {
  speedMps: 0.8,
  floorHeightM: 3.0,
  floors: 6,
  alignToleranceM: 0.02,
  doorCycleS: 3.5, // open or close, each way
  dwellS: 4.0,
  capacityKg: 320, // typical small Egyptian residential elevator, ~4 persons
  accelMps2: 0.8,
  levelingSpeedMps: 0.15, // final-approach creep speed
  levelingZoneM: 0.12, // distance from target where leveling begins
} as const;

const MOTION_STATES: readonly ElevatorState[] = [
  "accelerating",
  "cruising",
  "decelerating",
  "leveling",
];

const MAX_TICK_DT_S = 0.25; // huge/NaN frame times never teleport the car
const PHYSICS_SUBSTEP_S = 0.005;
const BLOCKED_RETRY_S = 2.0; // doors_blocked re-tries closing after this

/** Full trip time ground<->top including both door cycles (seconds). */
export function tripSeconds(fromFloor: number, toFloor: number): number {
  // Same clamping as requestFloor: tripSeconds(0, 99) claimed 382s for a
  // 6-floor building, and NaN/null propagated or read as ground (proved).
  if (typeof fromFloor !== "number" || typeof toFloor !== "number" ||
      !Number.isFinite(fromFloor) || !Number.isFinite(toFloor)) return Infinity;
  const distanceM =
    Math.abs(clampFloor(toFloor) - clampFloor(fromFloor)) * ELEVATOR.floorHeightM;
  const rideS = distanceM / ELEVATOR.speedMps;
  return rideS + 2 * ELEVATOR.doorCycleS + ELEVATOR.dwellS;
}

const TRANSITIONS: Record<ElevatorState, readonly ElevatorState[]> = {
  idle_closed: ["doors_opening", "accelerating", "out_of_service"],
  doors_opening: ["doors_open", "doors_blocked"],
  doors_open: ["doors_closing", "overload"],
  doors_closing: ["idle_closed", "doors_blocked", "doors_opening"],
  doors_blocked: ["doors_opening", "doors_closing"],
  accelerating: ["cruising", "decelerating"],
  cruising: ["decelerating"],
  decelerating: ["leveling"],
  leveling: ["arrived"],
  arrived: ["doors_opening"],
  // Overload can only clear back to doors_open: while overloaded the doors
  // must not close and the car must not move.
  overload: ["doors_open"],
  out_of_service: ["idle_closed"],
};

function clampFloor(floor: number): number {
  return Math.min(ELEVATOR.floors - 1, Math.max(0, Math.round(floor)));
}

export class Elevator {
  state: ElevatorState = "idle_closed";
  floor = 0;
  positionM = 0;
  doorsClosed = true;
  /** Current load in kg; prefer setLoad() so overload reacts immediately. */
  loadKg = 0;
  /** Destination floor of the current/pending trip. */
  targetFloor = 0;
  /** Signed velocity: positive up, negative down, m/s. */
  velocityMps = 0;
  /** While true, doors_open dwell is paused (doors held open). */
  holdDoors = false;

  private timerS = 0; // time left in the current timed state
  private pendingRequest = false; // targetFloor still needs serving
  private requests = new Set<number>(); // every accepted call, served in turn
  private overloadSignalled = false; // overload event already emitted
  private pendingEvents: ElevatorEvent[] = []; // delivered by next tick()

  canGo(to: ElevatorState): boolean {
    return TRANSITIONS[this.state]?.includes(to) ?? false; // corrupt restored state must not throw
  }

  go(to: ElevatorState): boolean {
    if (!this.canGo(to)) return false;
    // Hard invariant: overload prevents door closing and any motion.
    if (this.isOverloaded() && (to === "doors_closing" || MOTION_STATES.includes(to))) {
      return false;
    }
    if (to === "doors_open" && this.state === "overload" && this.isOverloaded()) {
      return false;
    }
    // Hard invariant: motion states require closed doors.
    if (MOTION_STATES.includes(to) && !this.doorsClosed) return false;
    // Hard invariant: doors open only when aligned to a floor.
    if ((to === "doors_opening" || to === "doors_open") && !this.isAligned()) {
      return false;
    }
    // "arrived" unaligned is a deadlock: tick() only leaves it when
    // aligned and doors_opening is refused unaligned. Leveling zone is
    // 12cm, alignment 2cm, so most of leveling must refuse "arrived".
    if (to === "arrived" && !this.isAligned()) return false;
    this.setState(to);
    return true;
  }

  isAligned(): boolean {
    const floorM = this.floor * ELEVATOR.floorHeightM;
    return Math.abs(this.positionM - floorM) <= ELEVATOR.alignToleranceM;
  }

  /** Rider displacement for one frame: platform delta, no parenting. */
  platformDelta(previousM: number): number {
    // A NaN previous/position must not NaN-poison the rider for good.
    if (!Number.isFinite(previousM) || !Number.isFinite(this.positionM)) return 0;
    return this.positionM - previousM;
  }

  isOverloaded(): boolean {
    return this.loadKg > ELEVATOR.capacityKg;
  }

  /**
   * Set the cabin load. A non-numeric, NaN, negative or infinite value is
   * ignored and the previous load kept: setLoad("400") during a real
   * overload used to zero the load, close the doors and travel (proved).
   * Becoming overloaded with the doors open enters the overload state at
   * once (and reopens closing doors); clearing it returns to doors_open.
   * The overload / overload_cleared event is delivered by the next tick().
   */
  setLoad(kg: number): void {
    if (typeof kg === "number" && Number.isFinite(kg) && kg >= 0) this.loadKg = kg;
    this.syncOverload(this.pendingEvents);
  }

  /** Floors with an accepted call not yet served, ascending (button lights). */
  requestedFloors(): number[] {
    return [...this.requests].sort((x, y) => x - y);
  }

  /** Point targetFloor at the nearest unserved call to fromFloor. */
  private pickTarget(fromFloor: number): void {
    let best: number | null = null;
    for (const f of this.requests) {
      if (best === null || Math.abs(f - fromFloor) < Math.abs(best - fromFloor)) best = f;
    }
    this.targetFloor = best ?? fromFloor;
    this.pendingRequest = best !== null;
  }

  /**
   * Ask for a floor (clamped to 0..floors-1; NaN is ignored, infinities
   * clamp). Returns the accepted target floor. From idle_closed at that
   * floor the doors open; from idle_closed elsewhere the car departs at
   * once (unless overloaded, in which case the call waits); with the doors
   * open the target is remembered and the doors close after the dwell.
   * Every accepted call is remembered until its doors actually open:
   * pressing 5 then 3 serves both (nearest first), a stoppable floor on
   * the way is inserted, and a call needing a reversal is served after
   * the current trip. Repeated presses dedupe. Calls while
   * out_of_service are ignored.
   */
  requestFloor(floor: number): number {
    if (typeof floor !== "number" || Number.isNaN(floor)) return this.targetFloor; // non-numeric (missing button value) must not NaN-poison the car
    if (this.state === "out_of_service") return this.targetFloor;
    const target = clampFloor(floor);
    const targetM = target * ELEVATOR.floorHeightM;

    this.requests.add(target);

    if (MOTION_STATES.includes(this.state)) {
      const direction = Math.sign(this.velocityMps) || Math.sign(this.targetFloor * ELEVATOR.floorHeightM - this.positionM);
      const ahead = (targetM - this.positionM) * direction;
      const targetAheadM = (this.targetFloor * ELEVATOR.floorHeightM - this.positionM) * direction;
      const brakingM = (this.velocityMps * this.velocityMps) / (2 * ELEVATOR.accelMps2);
      // Insert a stoppable call only when it lies before the current
      // target; a farther call must not skip the current stop, and a
      // call behind is served after this trip. Either way it stays in
      // requests until its doors open, so no accepted call is lost.
      if (target !== this.targetFloor &&
          ahead > brakingM + ELEVATOR.levelingZoneM && ahead < targetAheadM) {
        this.targetFloor = target;
      }
      this.pendingRequest = true;
      return target;
    }

    switch (this.state) {
      case "idle_closed": {
        this.pickTarget(clampFloor(this.positionM / ELEVATOR.floorHeightM));
        const destM = this.targetFloor * ELEVATOR.floorHeightM;
        if (Math.abs(this.positionM - destM) <= ELEVATOR.alignToleranceM) {
          this.floor = this.targetFloor;
          this.setState("doors_opening");
        } else if (!this.isOverloaded() && this.doorsClosed) {
          this.setState("accelerating"); // departed; tick() drives physics
        }
        // Overloaded: stay put; tick() departs once the load clears.
        break;
      }
      case "doors_open":
      case "overload":
        this.requests.delete(this.floor); // open doors serve this floor
        if (target === this.floor) this.timerS = ELEVATOR.dwellS; // hold a bit
        this.pickTarget(this.floor);
        break;
      case "doors_opening":
      case "arrived":
        this.pendingRequest = [...this.requests].some((f) => f !== this.floor);
        break;
      case "doors_closing":
        if (target === this.floor && this.isAligned()) {
          // Keep the call until doors_open actually serves it: deleting
          // here lost it when the reopen was obstructed (proved: press
          // during closing + obstruction = car left, call gone).
          this.pendingRequest = [...this.requests].some((f) => f !== this.floor);
          this.setState("doors_opening"); // reopen for this floor
        } else {
          this.pickTarget(this.floor);
        }
        break;
      case "doors_blocked":
        if (target === this.floor && this.isAligned()) {
          // Keep the call until doors_open actually serves it: deleting
          // here lost it when the reopen was obstructed (proved: press
          // during closing + obstruction = car left, call gone).
          this.pendingRequest = [...this.requests].some((f) => f !== this.floor);
          this.setState("doors_opening");
        } else {
          this.pickTarget(this.floor); // departs once doors manage to close
        }
        break;
      default:
        break;
    }
    return target;
  }

  /**
   * Fields are public and a host may restore them from a save: a corrupt
   * state ("bogus") made canGo throw and tick() strand an accepted call
   * forever, and positionM=NaN poisoned position/velocity permanently
   * (both proved by script). Recover to a sane car instead of stranding.
   */
  private sanitizeRestored(): void {
    if (!Object.hasOwn(TRANSITIONS, this.state)) {
      this.state = "idle_closed";
      this.doorsClosed = true;
      this.velocityMps = 0;
      this.pickTarget(clampFloor(
        Number.isFinite(this.positionM) ? this.positionM / ELEVATOR.floorHeightM : 0));
    }
    if (typeof this.positionM !== "number" || !Number.isFinite(this.positionM)) {
      const f = clampFloor(Number.isFinite(this.floor) ? this.floor : 0);
      this.floor = f;
      this.positionM = f * ELEVATOR.floorHeightM;
      this.velocityMps = 0;
    }
    if (typeof this.velocityMps !== "number" || !Number.isFinite(this.velocityMps))
      this.velocityMps = 0;
    if (typeof this.loadKg !== "number" || !Number.isFinite(this.loadKg) || this.loadKg < 0)
      this.loadKg = this.state === "overload" ? ELEVATOR.capacityKg + 1 : 0;
    if (typeof this.floor !== "number" || !Number.isFinite(this.floor))
      this.floor = clampFloor(this.positionM / ELEVATOR.floorHeightM);
    if (typeof this.targetFloor !== "number" || !Number.isFinite(this.targetFloor))
      this.targetFloor = this.floor;
    else this.targetFloor = clampFloor(this.targetFloor);
  }

  /**
   * Advance timers and physics by dtSeconds (sanitized: NaN/negative count
   * as 0, anything larger is clamped to 0.25s per tick). Returns the events
   * that occurred since the previous tick, including any raised by
   * requestFloor()/setLoad()/go() in between.
   */
  tick(dtSeconds: number): ElevatorEvent[] {
    const events = this.pendingEvents;
    this.pendingEvents = [];
    this.sanitizeRestored();
    this.syncOverload(events); // catches direct loadKg assignment too

    let remaining =
      !Number.isNaN(dtSeconds) && dtSeconds > 0
        ? Math.min(dtSeconds, MAX_TICK_DT_S)
        : 0;
    if (remaining <= 0) return events;

    // "arrived" rests for the remainder of the tick it was reached in, then
    // the doors start opening on the next tick.
    if (this.state === "arrived" && !this.isAligned()) {
      this.setState("leveling", events); // never rest unaligned: resume
    }
    if (this.state === "arrived" && this.isAligned()) {
      this.setState("doors_opening", events);
    }

    for (let guard = 0; remaining > 1e-12 && guard < 1000; guard++) {
      switch (this.state) {
        case "doors_opening": {
          if (!this.isAligned()) {
            this.setState("doors_blocked", events); // never open unaligned
            break;
          }
          const step = Math.min(remaining, this.timerS);
          this.timerS -= step;
          remaining -= step;
          if (this.timerS <= 1e-12) {
            if (this.isAligned()) {
              this.setState("doors_open", events);
              this.syncOverload(events);
            } else {
              this.setState("doors_blocked", events); // never open unaligned
            }
          }
          break;
        }
        case "doors_open": {
          if (!this.isAligned()) {
            this.setState("doors_blocked", events);
            remaining = 0;
          } else if (this.isOverloaded()) {
            this.syncOverload(events);
            remaining = 0;
          } else if (this.holdDoors) {
            remaining = 0; // dwell paused while doors are held
          } else {
            const step = Math.min(remaining, this.timerS);
            this.timerS -= step;
            remaining -= step;
            if (this.timerS <= 1e-12) this.setState("doors_closing", events);
          }
          break;
        }
        case "doors_closing": {
          if (this.isOverloaded()) {
            this.syncOverload(events); // reopens the doors
            break;
          }
          const step = Math.min(remaining, this.timerS);
          this.timerS -= step;
          remaining -= step;
          if (this.timerS <= 1e-12) this.setState("idle_closed", events);
          break;
        }
        case "idle_closed": {
          if (!this.pendingRequest || this.isOverloaded() || !this.doorsClosed) {
            remaining = 0;
            break;
          }
          const targetM = this.targetFloor * ELEVATOR.floorHeightM;
          if (Math.abs(this.positionM - targetM) <= ELEVATOR.alignToleranceM) {
            this.floor = this.targetFloor;
            this.pendingRequest = [...this.requests].some((f) => f !== this.targetFloor);
            this.setState("doors_opening", events);
          } else {
            this.setState("accelerating", events);
          }
          break;
        }
        case "accelerating":
        case "cruising":
        case "decelerating":
        case "leveling": {
          if (!this.doorsClosed) {
            this.velocityMps = 0; // no motion ever with doors not closed
            remaining = 0;
            break;
          }
          const step = Math.min(remaining, PHYSICS_SUBSTEP_S);
          remaining -= step;
          if (this.stepMotion(step, events)) remaining = 0; // arrived: rest
          break;
        }
        case "doors_blocked": {
          // Obstruction / unaligned abort must not strand the car: after a
          // short retry pause, reopen if this floor is wanted and aligned,
          // otherwise close and let idle_closed serve the pending call.
          // Proved before the fix: requestFloor(3) + 180s of ticks left the
          // car doors_blocked forever (only a same-floor press escaped).
          const step = Math.min(remaining, this.timerS);
          this.timerS -= step;
          remaining -= step;
          if (this.timerS <= 1e-12) {
            if (this.isOverloaded() && !this.isAligned()) {
              this.timerS = BLOCKED_RETRY_S; // never close on overload
            } else if (this.isAligned() &&
                (this.isOverloaded() || this.requests.has(this.floor))) {
              this.setState("doors_opening", events);
            } else {
              this.pickTarget(this.floor);
              this.setState("doors_closing", events);
            }
          }
          break;
        }
        default:
          // overload, out_of_service, unaligned arrived:
          // time passes, nothing moves.
          remaining = 0;
          break;
      }
    }

    const topM = (ELEVATOR.floors - 1) * ELEVATOR.floorHeightM;
    this.positionM = Math.min(topM, Math.max(0, this.positionM));
    this.floor = clampFloor(this.positionM / ELEVATOR.floorHeightM);
    return events;
  }

  /**
   * One physics substep toward targetFloor. Speed follows the braking curve
   * v = sqrt(2a * distance-to-leveling-zone + levelingSpeed^2), capped at
   * speedMps, so the car accelerates, cruises, decelerates and creeps the
   * last levelingZoneM before snapping exactly onto the floor height.
   * Returns true when it arrived this substep. Position never overshoots.
   */
  private stepMotion(h: number, events: ElevatorEvent[]): boolean {
    const targetM = this.targetFloor * ELEVATOR.floorHeightM;
    const distanceM = targetM - this.positionM;
    const absDistanceM = Math.abs(distanceM);

    if (absDistanceM <= ELEVATOR.alignToleranceM) {
      this.positionM = targetM;
      this.velocityMps = 0;
      this.floor = this.targetFloor;
      this.pendingRequest = [...this.requests].some((f) => f !== this.targetFloor);
      this.setState("arrived", events);
      return true;
    }

    const direction = Math.sign(distanceM);
    const speedMps = Math.abs(this.velocityMps);
    const brakingCapMps = Math.sqrt(
      2 * ELEVATOR.accelMps2 * Math.max(absDistanceM - ELEVATOR.levelingZoneM, 0) +
        ELEVATOR.levelingSpeedMps * ELEVATOR.levelingSpeedMps,
    );
    const desiredMps = Math.min(ELEVATOR.speedMps, brakingCapMps);

    let nextSpeedMps: number;
    let phase: ElevatorState;
    if (speedMps < desiredMps - 1e-9) {
      nextSpeedMps = Math.min(desiredMps, speedMps + ELEVATOR.accelMps2 * h);
      phase = absDistanceM <= ELEVATOR.levelingZoneM ? "leveling" : "accelerating";
    } else if (speedMps > desiredMps + 1e-9) {
      nextSpeedMps = Math.max(desiredMps, speedMps - ELEVATOR.accelMps2 * h);
      phase = absDistanceM <= ELEVATOR.levelingZoneM ? "leveling" : "decelerating";
    } else {
      nextSpeedMps = desiredMps;
      phase =
        absDistanceM <= ELEVATOR.levelingZoneM
          ? "leveling"
          : speedMps >= ELEVATOR.speedMps - 1e-9
            ? "cruising"
            : "decelerating"; // riding the braking curve down
    }

    this.velocityMps = direction * nextSpeedMps;
    this.positionM += this.velocityMps * h;
    if ((direction > 0 && this.positionM > targetM) || (direction < 0 && this.positionM < targetM)) {
      this.positionM = targetM; // never overshoot the target floor
    }
    this.state = phase;
    this.floor = clampFloor(this.positionM / ELEVATOR.floorHeightM);

    if (Math.abs(targetM - this.positionM) <= ELEVATOR.alignToleranceM) {
      this.positionM = targetM;
      this.velocityMps = 0;
      this.floor = this.targetFloor;
      this.pendingRequest = [...this.requests].some((f) => f !== this.targetFloor);
      this.setState("arrived", events);
      return true;
    }
    return false;
  }

  /**
   * Reconcile the overload state/event with the current load. Emits
   * "overload" once per episode and "overload_cleared" when it ends,
   * whatever state the car is in; the state itself only changes where it
   * is safe: doors_open <-> overload, and closing doors reopen. A load
   * that somehow exceeds capacity mid-trip does not strand passengers
   * between floors: the car completes the trip, opens, then holds in
   * overload. Departure and door closing are always prevented.
   */
  private syncOverload(events: ElevatorEvent[]): void {
    if (this.isOverloaded()) {
      if (!this.overloadSignalled) {
        events.push("overload");
        this.overloadSignalled = true;
      }
      if (this.state === "doors_open") {
        this.setState("overload", events);
      } else if (this.state === "doors_closing") {
        this.setState("doors_opening", events);
      }
    } else {
      if (this.overloadSignalled) {
        events.push("overload_cleared");
        this.overloadSignalled = false;
      }
      if (this.state === "overload" && this.isAligned()) {
        this.setState("doors_open", events); // fresh dwell, then it can go
      }
    }
  }

  /** Single place that changes state: timers, door flag, events, queue. */
  private setState(to: ElevatorState, events: ElevatorEvent[] = this.pendingEvents): void {
    const from = this.state;
    this.state = to;

    if (to === "doors_opening" || to === "doors_closing") {
      this.timerS = ELEVATOR.doorCycleS;
      this.doorsClosed = false;
      this.velocityMps = 0;
    } else if (to === "doors_open") {
      this.timerS = ELEVATOR.dwellS;
      this.doorsClosed = false;
      this.velocityMps = 0;
      this.floor = clampFloor(this.positionM / ELEVATOR.floorHeightM);
      this.requests.delete(this.floor); // this call is now served
      this.pickTarget(this.floor); // next unserved call, if any
      if (from !== "overload") events.push("doors_open");
    } else if (to === "idle_closed") {
      this.timerS = 0;
      this.doorsClosed = true;
      this.velocityMps = 0;
      if (from === "doors_closing") events.push("doors_closed");
    } else if (to === "arrived") {
      this.timerS = 0;
      this.doorsClosed = true;
      this.velocityMps = 0;
      events.push("arrived");
    } else if (to === "accelerating") {
      this.timerS = 0;
      this.doorsClosed = true;
      if (from === "idle_closed") events.push("departed");
    } else if (MOTION_STATES.includes(to)) {
      this.timerS = 0;
      this.doorsClosed = true;
    } else if (to === "doors_blocked") {
      this.timerS = BLOCKED_RETRY_S;
      this.velocityMps = 0;
      this.doorsClosed = false;
    } else {
      // overload, out_of_service
      this.timerS = 0;
      this.velocityMps = 0;
      if (to !== "out_of_service") this.doorsClosed = false;
    }
  }
}

export function allStatesReachable(): boolean {
  const seen = new Set<ElevatorState>(["idle_closed"]);
  const queue: ElevatorState[] = ["idle_closed"];
  while (queue.length) {
    const s = queue.shift() as ElevatorState;
    for (const next of TRANSITIONS[s]) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen.size === 12;
}

// Frozen at runtime: ELEVATOR.speedMps = 0 stranded the car in cruising
// at position 0 forever (proved by script).
Object.freeze(ELEVATOR);
