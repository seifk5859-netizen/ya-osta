// Home interactions registry. Every prop has a function or it is not built.
// Grip data drives the hand pose; duration drives the animation lock.
// The first three are this slot's proof interactions (door, fridge note,
// elevator call) — diagrams in docs/home-module.md, not gameplay shots.

export type Grip = "Power" | "Pinch" | "Push" | "Hook" | "Press";

export interface Interactable {
  id: string;
  room: string;
  hand: "right" | "left" | "both";
  grip: Grip;
  durationS: number;
  effect: string;
  proof?: boolean;
}

export const INTERACTABLES: readonly Interactable[] = [
  { id: "apt_door_handle", room: "hall", hand: "right", grip: "Power", durationS: 1.0, effect: "leave_home", proof: true },
  { id: "fridge_note", room: "kitchen", hand: "right", grip: "Pinch", durationS: 0.6, effect: "show_daily_tasks", proof: true },
  { id: "elevator_call", room: "landing", hand: "right", grip: "Press", durationS: 0.4, effect: "call_elevator", proof: true },
  { id: "bed", room: "bedroom_main", hand: "both", grip: "Push", durationS: 2.0, effect: "sleep_energy" },
  { id: "tablia", room: "living", hand: "both", grip: "Hook", durationS: 20.0, effect: "family_meal_hunger_stress" },
  { id: "balcony_tea", room: "balcony", hand: "right", grip: "Pinch", durationS: 15.0, effect: "stress_down" },
  { id: "stove", room: "kitchen", hand: "right", grip: "Press", durationS: 1.2, effect: "cook" },
  { id: "tap", room: "bathroom", hand: "right", grip: "Power", durationS: 0.8, effect: "wash_energy" },
  { id: "light_switch", room: "hall", hand: "right", grip: "Press", durationS: 0.3, effect: "toggle_light" },
  { id: "keys_hook", room: "hall", hand: "right", grip: "Pinch", durationS: 0.5, effect: "take_car_keys" },
  { id: "phone_charger", room: "living", hand: "right", grip: "Pinch", durationS: 0.5, effect: "charge_phone" },
] as const;

export function proofInteractions(): Interactable[] {
  return INTERACTABLES.filter((i) => i.proof);
}

/** First-fare budget check: door -> elevator -> street must stay < 60s. */
export function firstFareSeconds(elevatorTripS: number): number {
  const door = 1.0;
  const call = 0.4;
  const walkToStreetS = 8;
  // Unknown/negative/non-numeric trip must not pass the budget: Math.max(0, x)
  // turned -100/null/false/"" into a 9.4s pass (proved by script).
  const trip = typeof elevatorTripS === "number" &&
      Number.isFinite(elevatorTripS) && elevatorTripS >= 0
    ? elevatorTripS : Infinity;
  return door + call + trip + walkToStreetS;
}

// Frozen registry: mutating a proofInteractions() entry must not corrupt
// INTERACTABLES for every other consumer.
for (const i of INTERACTABLES) Object.freeze(i);
Object.freeze(INTERACTABLES);
