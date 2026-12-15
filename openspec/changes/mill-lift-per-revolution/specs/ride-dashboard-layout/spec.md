## MODIFIED Requirements

### Requirement: Central ride visualization

The dashboard SHALL render a visual representation of the ride showing the central mill and its 16 gondolas arranged around it, reflecting live rotation, the mill's live lift height, and per-gondola occupancy.

#### Scenario: Ride rotating

- **WHEN** the central mill has a non-zero rotation speed
- **THEN** the visualization animates the gondolas' rotation in the mill's current direction at a rate reflecting the mill speed

#### Scenario: Ride stopped

- **WHEN** the central mill rotation speed is zero and the lift is lowered
- **THEN** the visualization is static

#### Scenario: Mill lift shown

- **WHEN** telemetry reports a lift height above 0
- **THEN** the visualization raises the mill, its hubs and gondolas by that height above their lowered position
- **AND** when the user prefers reduced motion, the height is applied without animated easing

#### Scenario: Occupancy shown per gondola

- **WHEN** a gondola has one or more occupied seats
- **THEN** the visualization visually indicates that gondola as occupied, distinct from empty gondolas
