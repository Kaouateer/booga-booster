## Context

- **Today the ride is planar.** `GreatMill.AdvancePhysics(dt)` integrates the mill's yaw
  (`_angle`, `_omega`) through `RotationalDynamics.Integrate`, then advances each `Hub`
  and its `Gondola`s. Every position comes from `RideKinematics` as a `PlanarVector`.
  `Gondola.UpdateGForces` computes only the horizontal `ForwardG` / `LateralG`, and
  `docs/05` treats the vertical component as a constant 1 g of gravity.
- **Lifecycle.** `Ride.Advance(dt)` runs physics only in `Started`, `Stopping` and
  `EmergencyStop`. It moves `Stopping`/`EmergencyStop → Offloading` when
  `_mill.IsAtRest`. The state entry hooks are `EnterStarted`, `EnterStopping` and
  `EnterEmergencyStop` (`Ride.cs`).
- **Frontend.** `ride-visualization.ts` integrates the streamed RPM into
  `mainPivot.rotation.y` per animation frame. It does not use absolute angles from the
  server. The mill's `mainPivot` sits at a fixed `ARM_HEIGHT`.
- **Constraints.** There are no magic numbers in `DigitalTwin/**/Domain` (the
  `physics-guard` hook): every constant lives in `RideParameters` and is derived in
  `docs/`. The fixed 1/120 s step stays deterministic. Wire changes go through
  `api-contract-guardian`. Endpoints stay free of logic (no new endpoints are needed).

The user asked that the mill "jumps up prior to each and every turn". They clarified:
**every revolution**, and **lift and stay up** for that turn.

## Goals / Non-Goals

**Goals:**

- A deterministic, rate-limited vertical lift on the Great Mill that rises at the start
  of every revolution, holds at height through the turn, and is back at its base at the
  revolution boundary.
- The first revolution of a run only starts once the mill is up.
- The lift is always down whenever passengers can get on or off.
- The vertical acceleration shows up in the felt G, and the lift is visible in
  telemetry, the speed panel and the 3D view.

**Non-Goals:**

- An operator control for the lift (enable/disable, height slider). The cycle is fully
  automatic. See Open Questions.
- Lift dynamics driven by force (hydraulic pressure, load-dependent speed, lift motor
  power). The lift is a kinematic, rate-limited axis.
- Tilting or arm pitch. The lift is a pure vertical translation of the whole rotating
  assembly.
- Changes to the yaw dynamics. Raising the mill does not change its inertia or friction.
- Over-G protection or nausea reactions to vertical G (owned by other changes).

## Decisions

### 1. The lift is a kinematic axis with a trapezoidal, rate-limited profile

`MillLift` (a new domain type owned by `GreatMill`) holds the height `z`, the vertical
velocity `v_z`, the vertical acceleration `a_z` of the last step, and a target
(`Lowered` or `Raised`). Each step it moves toward its target height under two limits,
`LiftMaxSpeed` (`v_max`) and `LiftMaxAcceleration` (`a_max`). It brakes so that it
arrives at the target with `v_z = 0` (the classic bang–coast–bang profile, solved in
closed form each step). It does not overshoot, and when the target flips mid-move it
reverses smoothly.

*Why not a force model?* The request is about choreography, not hydraulics. A
kinematic profile is exactly reproducible, can be computed in closed form for the
lowering-time prediction (decision 3), and keeps the vertical G inside a known band of
`1 ± a_max/g`. *Alternative:* a spring-damper toward the target. It was rejected because
it overshoots, its timing is not exact, and it needs extra tuning.

**Baseline values** (go in `RideParameters`, derived in `docs/07`):

| Constant | Value | Rationale |
| --- | --- | --- |
| `LiftHeight` | 1.0 m | A visible, dramatic jump that stays small next to the 6 m arms |
| `LiftMaxSpeed` | 2.5 m/s | Not reached on a 1 m move at the acceleration below (its peak is ≈ 2.2 m/s). It caps faster tunings. |
| `LiftMaxAcceleration` | 4.905 m/s² (0.5 g) | VerticalG stays in [0.5, 1.5]. The worst case of horizontal plus vertical stays well under `MaxGForce` (4.5 g). |
| `LiftAtRestTolerance` | 1 mm, 1 mm/s | "Lowered and still" for the at-rest guard |

With these values a full 1 m move is acceleration-limited: `t = 2·√(h/a_max) ≈ 0.90 s`.

### 2. A revolution is 2π rad of mill travel, in either direction

The lift keeps a travel accumulator `s` (unsigned arc length, `s += |Δθ|` each step) and
a revolution counter `n`. It is reset to zero on `EnterStarted`. When `s` crosses
`(n+1)·2π`, revolution `n+1` begins. The target flips to `Raised` and `Revolutions` is
incremented.

*Why unsigned travel and not `θ mod 2π`?* `θ` wraps, and an operator reversal would
make the mill rock back and forth across a boundary, firing spurious jumps. Travel only
grows, so revolutions are well defined in both directions and through reversals. The
cost is that a reversal mid-turn counts the backtracking as travel. This is acceptable,
because a "turn" is a felt quantity, not a geometric one.

### 3. Lowering is timed from the current mill speed

During a revolution the lift holds at `Raised` until the remaining travel
`r = (n+1)·2π − s` satisfies `r ≤ |ω|·T_down(z)`. Here `T_down(z)` is the closed-form
time the trapezoidal profile needs to bring the lift from its current height and
velocity down to 0. The target then flips to `Lowered`. At constant `ω` the lift
reaches the base exactly as the revolution ends, and the next step's boundary crossing
makes it jump again.

- If `ω` is constant, the timing is exact up to one step (1/120 s).
- If the mill speeds up during the lowering, the lift is still descending at the
  boundary. It reverses from wherever it is (decision 4).
- If the mill slows down, the lift waits briefly at the base. This is harmless, and it
  still looks like "down, then jump".
- At `ω ≈ 0` (e.g. power at 0 while `Started`), `r ≤ 0` is never satisfied, so the
  lift stays raised. The mill is mid-turn, so that is correct.

*Alternative:* lower within a fixed angular window (e.g. the last 90°). It was rejected
because a fixed angle is far too early at low speed and too late at high speed.

### 4. At high speed the jump becomes shallower, never harsher

At `MillMaxAngularVelocity = 2.5 rad/s` a revolution takes about 2.51 s, which is
enough for 0.90 s down, 0.90 s up and about 0.7 s held. If a tuning ever makes a
revolution shorter than `2·T_full`, the boundary arrives while the lift is still
descending. It then reverses toward `Raised` within its limits, and the jump has a
smaller amplitude. The limits `v_max` / `a_max` are invariants of `MillLift` and are
never exceeded. Tests assert this at the maximum speed.

### 5. First turn: the mill drive waits for the lift

On `EnterStarted` the lift target is set to `Raised` (this is revolution 0's jump), and
`GreatMill` holds the **mill** drive torque at zero until the lift first reports
`Raised`. Coulomb friction still applies, so the mill stays put. Power commands are
stored as usual (motor-direction-control and engine power are unchanged) and take
effect on the first step after the lift is up. **Hubs are not held**: only the main
element's turn is gated, as the request asks. The hold lasts about 0.90 s.

Travel accumulated during the hold is zero (the mill does not move), so revolution 1's
boundary is 2π after the mill actually starts turning.

### 6. Stopping and emergency stop lower the lift

`EnterStopping` and `EnterEmergencyStop` set the lift target to `Lowered` permanently
for the rest of the run (the per-revolution cycle stops). The lowering uses the same
rate limits, so even an emergency stop does not drop riders at more than `a_max`.
`GreatMill.IsAtRest` becomes "mill and hubs at rest **and** lift lowered and still".
That one change makes the existing automatic `→ Offloading` transitions wait for the
lift. The state machine table itself does not change.

*Why rate-limited on an emergency stop?* A free fall would be the opposite of safe. A
1 m controlled descent takes under a second, much less than the brake's stop time of a
couple of seconds, so it does not delay `Offloading`.

### 7. Vertical G joins the felt load

The specific force gains a vertical component `f_z = a_z + g`. Each gondola exposes
`VerticalG = 1 + a_z / g`, where `a_z` is the lift's acceleration in the current step
(the same for every seat, because the lift is a rigid translation). At rest, and while
holding or coasting at constant speed, `VerticalG = 1` exactly, so the `docs/05` sanity
check (`G = 1.000` at rest) still holds. `docs/05` is amended so that the felt load is
`√(ForwardG² + LateralG² + VerticalG²)`.

`a_z` is the acceleration applied in that step (piecewise constant: `+a_max`, `0` or
`−a_max`, or a partial value on the final braking step). It is not differentiated from
positions, which keeps it free of noise and deterministic.

### 8. Telemetry and frontend

- `MillTelemetry` gains `double LiftHeightMeters`, `LiftPhase LiftPhase`, and
  `int Revolutions`. `LiftPhase` is a new enum in `DigitalTwin.Abstractions`: `Lowered`,
  `Rising`, `Raised`, `Lowering`, derived from the target and `v_z`.
- `GondolaTelemetry` gains `double VerticalG`.
- All changes are additive, and they go through `api-contract-guardian` (C# records, TS
  interfaces, mappers and specs on both sides).
- The rotation speed panel shows "Lift" with the height in metres (1 decimal) and the
  phase as text, so it is not conveyed by colour alone and is announced politely with
  the panel's existing live-region throttling.
- `ride-visualization.ts` sets `mainPivot.position.y = ARM_HEIGHT + liftHeight`. It
  eases toward the latest streamed value per animation frame (30 Hz telemetry against
  60+ fps rendering), and when the user has `prefers-reduced-motion`, the latest value
  is applied without easing (static per frame, the same as the current rotation handling).

## Risks / Trade-offs

- **The prediction is off by one step at constant speed** → The lift reaches the base
  up to 1/120 s late or early. That is invisible, and the boundary reversal absorbs it.
- **Speed changes during the lowering make the jump shallower** → Acceptable and
  realistic. The behaviour is specified (decision 4), and the rate limits hold anyway.
- **The first-turn hold delays the run by about 0.9 s** → It is what the request asks
  for ("prior to" the turn). The hold shows in telemetry as `LiftPhase = Rising` with
  `Rpm = 0`.
- **Spec collision with `gt-passenger-happiness`** → Both modify *Full telemetry
  payload*, and that change uses `√(F² + L² + 1)`. Whichever change is archived second
  merges the payload text and switches the formula to VerticalG. This is called out in
  tasks.
- **Vertical G added to the beat** → Worst case at full baseline drive: horizontal about
  2.6 g combined with 1.5 g vertical gives about 3.0 g. That is below `MaxGForce` (4.5 g).
  `docs/07` includes the worked number.

## Migration Plan

This is purely additive. Old frontends ignore the new telemetry fields. No persisted
state and no integration events. Rollback is a revert of the PR.

## Open Questions

- Should the operator be able to switch the jump cycle off, or set the height? This
  is left out for now. It would be a small follow-up (command plus endpoint plus
  toggle).
- Should the hubs also be held during the first jump? The current answer is no (only
  the main element).
- Are the 1.0 m height and 0.5 g acceleration right? They are tunable constants. Confirm
  them during review of `docs/07`.
