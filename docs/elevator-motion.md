# Elevator movement + overload — integrator notes (Mokhtar)

`src/home/elevator.ts` now drives itself. Per frame:

```ts
elevator.setLoad(totalKgInCabin);        // whenever load changes
elevator.requestFloor(floor);            // on a call / button press
const events = elevator.tick(dtSeconds); // every frame
```

## API

- `requestFloor(floor)` — clamps to `0..ELEVATOR.floors - 1`, ignores `NaN`,
  returns the accepted target. From `idle_closed` at that floor it opens the
  doors; from `idle_closed` elsewhere it departs immediately; with doors open
  it remembers the target and closes after the dwell (`ELEVATOR.dwellS`).
  A call that would need reversing mid-trip is queued and served after the
  current trip's doors open. Calls while `out_of_service` are ignored.
- `tick(dtSeconds)` — advances door timers and physics. `dt` is sanitized:
  `NaN`/negative count as 0, anything over 0.25s is clamped to 0.25s, so a
  hitching frame never teleports the car. Returns the events that occurred
  since the previous tick (including ones raised by `requestFloor` /
  `setLoad` / `go` in between), each exactly once:
  `"doors_open"`, `"doors_closed"`, `"departed"`, `"arrived"`, `"overload"`,
  `"overload_cleared"`.
- `setLoad(kg)` — cabin load; `NaN`/negative/infinite sanitize to 0.
  `ELEVATOR.capacityKg` is 320 (~4 persons). `isOverloaded()` is
  `loadKg > capacityKg`. While overloaded the doors cannot close and the car
  cannot depart: with doors open it enters `overload` (closing doors reopen),
  and only returns to `doors_open` once the load is back within capacity —
  then the pending trip proceeds on its own. (A load that somehow exceeds
  capacity mid-trip does not strand passengers between floors: the car
  finishes the trip, opens, then holds in `overload`.)
- `holdDoors = true` pauses the `doors_open` dwell (doors held open).
- Read-only state for rendering: `state`, `floor` (nearest floor),
  `targetFloor`, `positionM`, `velocityMps` (signed, +up), `doorsClosed`,
  `loadKg`. Existing `canGo` / `go` / `isAligned` / `platformDelta` /
  `tripSeconds` / `allStatesReachable` are unchanged in behavior, except
  `overload` now only transitions to `doors_open` and `go` refuses
  `doors_closing` and motion states while overloaded.

## Rendering

- Move the cabin mesh to `positionM` (meters above floor 0) every frame.
- Move any rider by `platformDelta(previousPositionM)` — the platform delta,
  never parenting. Keep the previous frame's `positionM` yourself.
- Door animation can key off `state` (`doors_opening` / `doors_open` /
  `doors_closing`, each cycle `ELEVATOR.doorCycleS`); `overload` keeps the
  doors open — good moment for the buzzer/warning light on `"overload"`.

## Motion profile

Accelerates at `ELEVATOR.accelMps2` (0.8 m/s²) up to `ELEVATOR.speedMps`
(0.8 m/s), cruises, decelerates along the braking curve
`v = sqrt(2a · distance)`, creeps the last `levelingZoneM` (0.12m) at
`levelingSpeedMps` (0.15 m/s) in `leveling`, then snaps exactly onto the
floor height: `arrived` → `doors_opening` → `doors_open`. `positionM` never
overshoots the target or leaves the shaft. Simulated 0→5 with doors open at
the start takes 31.08s vs `tripSeconds(0, 5)` = 29.75s (the estimate ignores
accel/leveling); see `tests/elevator.test.mjs`.
