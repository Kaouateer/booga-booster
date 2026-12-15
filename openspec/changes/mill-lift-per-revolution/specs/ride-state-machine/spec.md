## MODIFIED Requirements

### Requirement: Automatic condition-driven transitions

The simulation SHALL perform the following transitions automatically when their physical condition is met, without an operator command, each time the ride advances. A **complete rest** SHALL mean that the mill and every hub have stopped rotating **and** the mill's lift is lowered to its base and still.

- **Safe → Loading** when the ride is no longer safe (e.g. a secured restraint opens or the load becomes unbalanced).
- **Stopping → Offloading** when the ride has come to a complete rest.
- **Emergency Stop → Offloading** when the ride has come to a complete rest; entering `Offloading` releases the safety constraints.
- **Offloading → Idle** when the last rider has left (every seat is empty).

#### Scenario: Safe demotes to Loading when safety is lost

- **WHEN** the ride is `Safe` and a secured restraint subsequently opens
- **THEN** on the next advance the ride's state becomes `Loading`

#### Scenario: Stopping settles into Offloading at rest

- **WHEN** the ride is `Stopping` and its rotation reaches a complete rest
- **THEN** the ride's state becomes `Offloading`

#### Scenario: Offloading waits for the lift

- **WHEN** the ride is `Stopping` or `Emergency Stop`, the mill and every hub have stopped rotating, and the lift is still above its base
- **THEN** the ride's state remains unchanged
- **AND** it becomes `Offloading` on the first advance after the lift is lowered and still

#### Scenario: Offloading returns to Idle when empty

- **WHEN** the ride is `Offloading` and the last occupied seat becomes empty
- **THEN** the ride's state becomes `Idle`

### Requirement: Safety constraints and motion are confined by state

Safety constraints SHALL be locked on entering `Started` and SHALL only be released while the ride is at rest (on entering `Offloading`, whether reached from `Stopping` or `Emergency Stop`). The ride SHALL only be in motion, rotational or vertical, while `Started`, `Stopping`, or `Emergency Stop`; in `Idle`, `Loading`, `Safe`, and `Offloading` the ride SHALL be at rest with the lift lowered.

#### Scenario: Constraints lock when the ride starts

- **WHEN** the ride transitions from `Safe` to `Started`
- **THEN** the safety constraints are locked
- **AND** occupied restraints can no longer be opened

#### Scenario: Constraints are never released while moving

- **WHEN** the ride is `Started`, `Stopping`, or `Emergency Stop` and still rotating or with the lift above its base
- **THEN** the safety constraints remain locked
