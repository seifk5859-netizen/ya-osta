// Elevator state machine — 12 states, from docs/home-elevator.md.
// Invariants: no motion before both doors closed; doors open only when
// aligned within +-2cm; rider moves by platformDelta, never parenting.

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

export const ELEVATOR = {
  speedMps: 0.8,
  floorHeightM: 3.0,
  floors: 6,
  alignToleranceM: 0.02,
  doorCycleS: 3.5, // open or close, each way
  dwellS: 4.0,
} as const;

/** Full trip time ground<->top including both door cycles (seconds). */
export function tripSeconds(fromFloor: number, toFloor: number): number {
  const distanceM = Math.abs(toFloor - fromFloor) * ELEVATOR.floorHeightM;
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
  overload: ["doors_open", "doors_closing"],
  out_of_service: ["idle_closed"],
};

export class Elevator {
  state: ElevatorState = "idle_closed";
  floor = 0;
  positionM = 0;
  doorsClosed = true;

  canGo(to: ElevatorState): boolean {
    return TRANSITIONS[this.state].includes(to);
  }

  go(to: ElevatorState): boolean {
    if (!this.canGo(to)) return false;
    // Hard invariant: motion states require closed doors.
    if (
      (to === "accelerating" || to === "cruising") &&
      !this.doorsClosed
    ) {
      return false;
    }
    // Hard invariant: doors open only when aligned to a floor.
    if (to === "doors_opening" && !this.isAligned()) return false;
    this.state = to;
    if (to === "doors_open") this.doorsClosed = false;
    if (to === "idle_closed") this.doorsClosed = true;
    return true;
  }

  isAligned(): boolean {
    const floorM = this.floor * ELEVATOR.floorHeightM;
    return Math.abs(this.positionM - floorM) <= ELEVATOR.alignToleranceM;
  }

  /** Rider displacement for one frame: platform delta, no parenting. */
  platformDelta(previousM: number): number {
    return this.positionM - previousM;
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
