## MODIFIED Requirements

### Requirement: Rotation speed telemetry panel

The telemetry rail SHALL include a speed panel showing the main mill rotation speed, the individual rotation speed of each hub, and the mill's lift height (in metres) and lift phase. The lift phase SHALL be shown as text, not by colour alone.

#### Scenario: Hubs at differing speeds

- **WHEN** hubs report different rotation speeds due to differing loads
- **THEN** the panel shows the main mill speed and each hub's own speed with its unit

#### Scenario: Live speed updates

- **WHEN** a hub's reported rotation speed changes
- **THEN** the panel updates that hub's displayed speed without a full page reload

#### Scenario: Lift shown while jumping

- **WHEN** telemetry reports the lift `Rising` at 0.4 m
- **THEN** the panel shows the lift height with its unit and the phase text "Rising"
