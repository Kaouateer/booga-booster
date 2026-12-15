## 1. Specification docs

- [ ] 1.1 Write `docs/07-great-mill-lift.md`. Cover the lift axis and its limits; the trapezoidal profile and closed-form `T_down(z, v_z)`; revolutions as unsigned travel; the lowering trigger `r ≤ |ω|·T_down`; best-effort reversal at the boundary; the first-turn hold; lowering on stop; and vertical specific force `VerticalG = 1 + a_z/g`. Include worked examples: the 0.90 s full move, the timeline of a revolution at 2.5 rad/s, and the worst case of about 3.0 g combined.
- [ ] 1.2 Amend `docs/05-forces-and-g-forces.md` so the felt load is `√(ForwardG² + LateralG² + VerticalG²)`, keeping the `G = 1.000` at-rest check.
- [ ] 1.3 Add the baseline values to `docs/appendix-parameters.md` (`LiftHeight` 1.0 m, `LiftMaxSpeed` 2.5 m/s, `LiftMaxAcceleration` 4.905 m/s², and the at-rest tolerances of 1 mm and 1 mm/s). Link `docs/07` from `docs/README.md`.

## 2. DigitalTwin contracts (via `api-contract-guardian`)

- [ ] 2.1 Add the `LiftPhase` enum (`Lowered`, `Rising`, `Raised`, `Lowering`) to `DigitalTwin.Abstractions`, with XML docs.
- [ ] 2.2 Add `double LiftHeightMeters`, `LiftPhase LiftPhase`, `int Revolutions` to `MillTelemetry` and `double VerticalG` to `GondolaTelemetry`, with XML docs. All additive.

## 3. DigitalTwin domain: the lift

- [ ] 3.1 Add the lift constants to `Domain/RideParameters.cs`, with XML docs that point to `docs/07`. Check that the `physics-guard` hook accepts every edit under `Domain/`.
- [ ] 3.2 Add `Domain/MillLift.cs`. It holds height, vertical velocity, the last step's acceleration, the target, travel and revolution count. Its intent-revealing methods are `BeginRun()`, `LowerAndHold()` and `Advance(double millOmega, double dt)`. Implement the rate-limited trapezoidal step (no overshoot, smooth reversal), the closed-form `T_down`, the boundary detection and the lowering trigger. Make `LiftPhase`, `IsRaised` and `IsLoweredAndStill` derived properties. Allocate nothing in the step.
- [ ] 3.3 Wire `MillLift` into `GreatMill`. Advance the lift every physics step with the mill's ω. Hold the mill drive torque at zero until the lift is first raised in a run (hubs unaffected). Extend `IsAtRest` with `IsLoweredAndStill`. Expose the lift's `a_z` to the hubs and gondolas.
- [ ] 3.4 In `Ride`, call `BeginRun()` from `EnterStarted`, and `LowerAndHold()` from `EnterStopping` and `EnterEmergencyStop`.
- [ ] 3.5 In `Gondola`, add `VerticalG = 1 + a_z / Gravity`, set alongside `ForwardG` / `LateralG` each step. Add a `FeltG` helper `√(F² + L² + V²)` if a caller needs it.
- [ ] 3.6 Project the new fields in `GreatMill.ToTelemetry()` and `Gondola.ToTelemetry()`.

## 4. DigitalTwin tests

- [ ] 4.1 `MillLift` unit tests:
  - lowered at creation;
  - a full raise ends at `LiftHeight` with `v = 0` in about 0.90 s;
  - limits hold over randomised Bogus command sequences with a fixed seed;
  - no overshoot;
  - a reversal mid-descent stays smooth;
  - the revolution count increments at each 2π of travel in both directions;
  - the lift is at 0 within one step of the boundary at constant ω;
  - at constant ω the lift stays raised mid-turn;
  - at very high ω the jump gets shallower and the limits still hold.
- [ ] 4.2 `GreatMill` / `Ride` tests:
  - the mill ω stays 0 while the first jump rises with full power commanded, and turns on the step after `Raised`;
  - hubs are not held;
  - power changed during the hold is kept;
  - `Stopping` and `Emergency Stop` lower and hold;
  - `→ Offloading` waits for the lift when rotation has stopped first;
  - the lift is lowered in `Idle`, `Loading`, `Safe` and `Offloading`;
  - two identical rides produce identical lift traces.
- [ ] 4.3 Gondola tests: VerticalG is exactly 1 at rest and while holding, `1 ± a_max/g` while accelerating, and the at-rest felt load is 1.000 for all 32 seats.
- [ ] 4.4 Update the existing telemetry/endpoint tests for the new fields. Run the DigitalTwin tests through `test-runner` and confirm ≥ 80 % line coverage.

## 5. Angular frontend

- [ ] 5.1 Through `api-contract-guardian`: add `liftHeightMeters`, `liftPhase`, `revolutions` to the mill DTO and `verticalG` to the gondola DTO; update the mappers and the shared telemetry store; add mapper specs.
- [ ] 5.2 Rotation speed panel: show the lift height (m, 1 decimal) and the phase as text inside the existing throttled live region. Update its Vitest and axe specs.
- [ ] 5.3 `ride-visualization.ts`: drive `mainPivot.position.y = ARM_HEIGHT + liftHeight`, easing toward the latest streamed value per frame; when `prefers-reduced-motion` is set, apply the latest value directly. Guard against non-finite values as the rotation code already does. Extend `ride-visualization.spec.ts`.
- [ ] 5.4 Gondola panel: show the vertical G alongside forward/lateral G if it fits the panel. Otherwise note it as a follow-up.

## 6. Review and wrap-up

- [ ] 6.1 Run `csharp-critic` on the backend diff and `angular-critic` on the frontend diff, then fix every blocking or major finding.
- [ ] 6.2 Run the full backend and frontend suites through `test-runner`.
- [ ] 6.3 If `gt-passenger-happiness` is archived first, rebase this change's *Full telemetry payload* delta onto its text (keep the rider-experience fields), and make its felt-load formula use VerticalG instead of `1`. If this change is archived first, leave a note on that change.
