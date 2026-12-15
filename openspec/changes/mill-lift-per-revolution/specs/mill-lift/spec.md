## ADDED Requirements

### Requirement: The Great Mill has a rate-limited vertical lift

The Great Mill SHALL carry a vertical lift axis that raises and lowers the whole rotating assembly (mill, hubs and gondolas) between **lowered** (height 0) and **raised** (`LiftHeight`). The lift SHALL never exceed its maximum vertical speed (`LiftMaxSpeed`) or its maximum vertical acceleration (`LiftMaxAcceleration`), SHALL never move outside `[0, LiftHeight]`, and SHALL arrive at its target height with zero vertical velocity. A freshly created ride SHALL have the lift lowered and still. The lift's motion SHALL be a deterministic function of the ride state at the fixed physics step.

#### Scenario: New ride is lowered

- **WHEN** a ride is created
- **THEN** the lift height is 0 and its phase is `Lowered`

#### Scenario: Limits are never exceeded

- **WHEN** the ride runs for any sequence of power, direction and state commands, including at maximum mill speed
- **THEN** at every physics step the lift height is within `[0, LiftHeight]`
- **AND** the vertical speed never exceeds `LiftMaxSpeed`
- **AND** the vertical acceleration never exceeds `LiftMaxAcceleration` in magnitude

#### Scenario: Deterministic motion

- **WHEN** two rides receive identical commands and advance by identical steps
- **THEN** their lift heights, phases and revolution counts are identical at every step

### Requirement: The mill jumps up before every revolution and stays up during it

While the ride is `Started`, every revolution of the Great Mill SHALL begin with the lift rising to `LiftHeight`, and the lift SHALL hold at `LiftHeight` for the rest of that revolution. It SHALL then lower so that it reaches its base when the revolution ends, as timed from the mill's current angular speed. A revolution SHALL be 2π rad of accumulated mill travel in either direction, counted from zero when the ride enters `Started`. Each completed revolution SHALL increase the run's revolution count by one.

#### Scenario: Jump at the revolution boundary

- **WHEN** the ride is `Started` and the mill's accumulated travel crosses a multiple of 2π
- **THEN** the revolution count increases by one
- **AND** the lift phase becomes `Rising`

#### Scenario: Held up through the turn

- **WHEN** the ride is `Started` with the mill turning at constant speed and the lift has reached `LiftHeight` for the current revolution
- **THEN** the lift phase is `Raised` and its height stays at `LiftHeight` until lowering begins

#### Scenario: Down at the end of each revolution at constant speed

- **WHEN** the mill turns at a constant speed at which a revolution lasts longer than one full lower-and-raise cycle
- **THEN** the lift reaches height 0 within one physics step of each revolution boundary
- **AND** it rises again immediately after the boundary

#### Scenario: Revolutions counted in reverse

- **WHEN** the mill is commanded in `Reverse` and turns through 2π rad
- **THEN** the revolution count increases by one and the lift jumps, exactly as when turning forward

#### Scenario: Shallower jump when a revolution is too short

- **WHEN** a revolution ends before the lift has fully lowered
- **THEN** the lift reverses towards `LiftHeight` from its current height without exceeding its speed or acceleration limits

### Requirement: The first turn waits for the lift

On entering `Started`, the lift SHALL start rising, and the mill drive SHALL produce no torque until the lift first reaches `LiftHeight`, so the mill does not begin its first turn before it is up. Commanded mill power and direction SHALL be stored during this hold and take effect once the lift is raised. The hubs SHALL NOT be held.

#### Scenario: Mill does not turn before it is up

- **WHEN** the ride enters `Started` with mill power commanded at 100 %
- **THEN** the mill's angular speed stays 0 while the lift phase is `Rising`
- **AND** the mill begins to accelerate on the step after the lift phase becomes `Raised`

#### Scenario: Power set during the hold is kept

- **WHEN** the operator changes mill power while the first jump is rising
- **THEN** the commanded power is updated immediately
- **AND** it drives the mill once the lift is raised

### Requirement: The lift is lowered whenever the ride is not running

On entering `Stopping` or `Emergency Stop`, the lift SHALL lower to height 0 within its rate limits and stay lowered for the rest of the run; the per-revolution cycle stops. The lift SHALL be lowered and still in `Idle`, `Loading`, `Safe` and `Offloading`.

#### Scenario: Stopping lowers the lift

- **WHEN** the ride is `Started` with the lift raised and a transition to `Stopping` is accepted
- **THEN** the lift phase becomes `Lowering`
- **AND** the lift does not rise again before the ride reaches `Offloading`

#### Scenario: Emergency stop lowers the lift without a drop

- **WHEN** an Emergency Stop is requested while the lift is raised
- **THEN** the lift lowers to 0 without exceeding `LiftMaxAcceleration`

#### Scenario: Passengers board and leave at the base

- **WHEN** the ride is `Loading`, `Safe` or `Offloading`
- **THEN** the lift height is 0 and its phase is `Lowered`

### Requirement: Lift acceleration is felt as vertical G

Every gondola SHALL report a vertical G equal to `1 + a_z / g`, where `a_z` is the lift's vertical acceleration in the current physics step. A gondola's felt load SHALL be `√(ForwardG² + LateralG² + VerticalG²)`. When the lift is not accelerating, the vertical G SHALL be exactly 1.

#### Scenario: One g vertical at rest

- **WHEN** the ride is at rest with the lift lowered
- **THEN** every gondola reports a vertical G of exactly 1

#### Scenario: Heavier as the jump starts

- **WHEN** the lift accelerates upward at `LiftMaxAcceleration`
- **THEN** every gondola reports a vertical G of `1 + LiftMaxAcceleration / g`

#### Scenario: Lighter as the lift begins to drop

- **WHEN** the lift accelerates downward at `LiftMaxAcceleration`
- **THEN** every gondola reports a vertical G of `1 − LiftMaxAcceleration / g`
