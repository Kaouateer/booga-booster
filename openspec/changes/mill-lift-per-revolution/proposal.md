## Why

At the moment the Great Mill only turns. The ride has no vertical motion, so every
revolution feels the same. A **lift** makes it feel more like a show: before each
revolution the main element jumps up, rides that revolution in the air, and drops
back to its base just in time to jump again for the next one. Riders feel a vertical
kick in their stomach on every turn, and on the 3D dashboard the mill visibly bounces.

## What Changes

- **New vertical lift axis on the Great Mill.** The mill (with all four hubs and 16
  gondolas) can move up and down on its central column between **lowered** (height 0,
  the boarding height) and **raised** (`LiftHeight`). This is a sixth driven axis. It is
  kinematic and rate-limited: it has a maximum vertical speed and a maximum vertical
  acceleration, so its motion is smooth and deterministic.
- **A jump before every revolution.** While the ride is `Started`, each revolution of
  the mill begins with a jump: the lift rises to `LiftHeight` and **stays up** for that
  revolution. Shortly before the revolution ends, the lift lowers back to its base, timed
  from the current mill speed, so it reaches the base when the revolution ends. Then it
  jumps again for the next revolution. A revolution is 2π rad of mill travel in either
  direction, counted from the moment the ride starts.
- **The first turn waits for the first jump.** When the ride enters `Started`, the mill
  drive is held until the lift reaches `LiftHeight`, so the mill really is up before it
  begins its first turn. Operator power commands are accepted and stored during the hold
  and take effect once the lift is up.
- **Best effort at high speed.** If a revolution is too short for a full lower-and-raise
  cycle, the lift never breaks its speed and acceleration limits. It reverses at the
  revolution boundary from whatever height it has reached, so the jump gets shallower
  instead of harsher.
- **The lift comes down when the ride stops.** On `Stopping` and on `Emergency Stop` the
  lift lowers to its base and stays there. The automatic transitions *Stopping →
  Offloading* and *Emergency Stop → Offloading* now also require the lift to be fully
  lowered and still. The lift is always lowered in `Idle`, `Loading`, `Safe` and
  `Offloading`.
- **Vertical G is felt.** The lift's vertical acceleration adds to every seat's specific
  force. Each gondola gets a **vertical G** (`1 + a_z / g`). The gondola's felt load
  becomes `√(ForwardG² + LateralG² + VerticalG²)`. When the lift is still, VerticalG is
  exactly 1.
- **Telemetry and UI.** `MillTelemetry` gains `LiftHeightMeters`, `LiftPhase` (`Lowered`,
  `Rising`, `Raised`, `Lowering`) and `Revolutions` (completed revolutions this run).
  `GondolaTelemetry` gains `VerticalG`. The rotation speed panel shows the lift height and
  phase. The 3D visualization raises and lowers the mill by the reported height.

## Capabilities

### New Capabilities

- `mill-lift`: the Great Mill's vertical lift axis. Covers its limits and motion
  profile, the per-revolution jump-and-hold cycle, the first-turn hold, the lowering on
  stop, and the vertical G it adds to the seats.

### Modified Capabilities

- `ride-state-machine`: the at-rest condition for the automatic transitions into
  `Offloading` now includes "lift lowered and still". Motion confinement now covers
  vertical motion.
- `ride-telemetry-streaming`: the full telemetry payload adds the mill's lift height,
  lift phase and completed revolutions, and each gondola's vertical G.
- `ride-telemetry-panels`: the rotation speed panel also shows the lift height and phase.
- `ride-dashboard-layout`: the central visualization shows the mill's live height.

## Impact

- **Spec docs:** a new `docs/07-great-mill-lift.md` (lift kinematics, the lowering-time
  prediction, vertical specific force and worked examples). `docs/05` is amended for
  vertical G, and `docs/appendix-parameters.md` gets the baseline values. Number 06 is
  left for the in-flight `gt-passenger-happiness` change.
- **DigitalTwin domain:** a new `MillLift` (or similar) type driven from
  `GreatMill.AdvancePhysics`, the new constants in `RideParameters`, `Gondola` vertical G,
  the `Ride` state hooks (`EnterStarted` / `EnterStopping` / `EnterEmergencyStop`) and the
  at-rest guard.
- **Contracts (via `api-contract-guardian`):** `MillTelemetry`, `GondolaTelemetry` and a
  new `LiftPhase` enum in `DigitalTwin.Abstractions`. The TypeScript DTOs, mappers and
  store in the Angular app. All changes are additive.
- **Angular:** the rotation speed panel and `ride-visualization.ts` (`mainPivot.position.y`),
  which respects `prefers-reduced-motion`.
- **Interaction with in-flight changes:** `gt-passenger-happiness` also modifies the
  *Full telemetry payload* requirement and defines the felt load as `√(F² + L² + 1)`.
  Whichever change is archived second must merge both payload lists, and the felt-load
  formula must use VerticalG. `passenger-safety` is unaffected.
- **No new dependencies, no new endpoints, no integration events.**
