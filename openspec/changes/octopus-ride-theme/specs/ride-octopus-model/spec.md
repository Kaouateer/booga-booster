## ADDED Requirements

### Requirement: The ride is rendered as a realistic octopus

The dashboard's central 3D visualization SHALL render the ride as a realistic octopus: an organic mantle (head sac) with eyes and a siphon on the rotating mill, and tapered, curved tentacles with rows of suckers on their underside and textured skin, in place of the current box-and-cylinder arms. The materials SHALL be physically based (base colour, normal and roughness), not flat colours.

#### Scenario: Octopus shown once loaded

- **WHEN** the dashboard is open in a WebGL-capable browser and the ride model has loaded
- **THEN** the central visualization shows the octopus mantle on the mill and a tentacle in place of every ride arm

### Requirement: Arm, hub and gondola counts and positions are preserved

The octopus model SHALL keep exactly the ride's current structure: 4 Great Mill arms, 4 hubs, 16 hub arms (4 per hub) and 16 gondolas. It SHALL NOT add or remove any arm. Every pivot SHALL sit at its current position: the mill axis at the arm-plane height, each hub 6 m from the mill axis at 90° spacing, and each gondola pivot 2 m from its hub at 90° spacing. The visualization SHALL keep driving the mill, hub and gondola rotations with the same rules as today: signed sensed RPM, the free-pod trajectory, the brake hold and reduced-motion handling.

#### Scenario: Arm count unchanged

- **WHEN** the octopus model is shown
- **THEN** it has 4 primary tentacles (mill arms) and 16 secondary tentacles (hub arms), and no other arm-like limbs

#### Scenario: Gondolas remain visible seats

- **WHEN** the octopus model is shown
- **THEN** 16 gondolas are visible, one at the tip of each secondary tentacle, within their current size envelope

#### Scenario: Motion unchanged

- **WHEN** the mill and hubs turn at given sensed RPMs, in either direction, with the gondola brake engaged or released
- **THEN** the octopus's mill, hubs and gondolas rotate exactly as the primitive rig would for the same inputs

### Requirement: Coral reef decoration with clearance

The scene SHALL surround the octopus with a static coral reef on a sandy seabed, mixing branching, brain/boulder, fan and tube corals. No coral SHALL intersect the volume swept by the arms, hubs and gondolas: coral within 10 m of the mill axis SHALL be at most 3 m tall, and taller coral SHALL stand at 10 m or more. A walkway at least 2 m wide SHALL stay free of coral from the reef's outer edge to the ride base.

#### Scenario: Coral never touches moving parts

- **WHEN** the rig rotates through any angle of the mill, hubs and gondolas, with the mill at any lift height of 0 m or more
- **THEN** no moving part intersects any coral

#### Scenario: Coral is static

- **WHEN** the ride is running
- **THEN** the coral reef does not move

### Requirement: The octopus wears a Christmas hat

The octopus SHALL wear a red Santa hat with a white fur band and a white pom-pom on its mantle. The hat SHALL be a separately named model node (`ChristmasHat`) attached to the rotating mill, so it turns, and lifts, with the octopus.

#### Scenario: Hat turns with the octopus

- **WHEN** the mill rotates
- **THEN** the Christmas hat stays seated on the mantle and turns with it

### Requirement: Blender-authored model with a checked node contract

The model SHALL be authored in Blender (`designs/3d/octopus-ride.blend`) and exported as a glTF binary to `public/3dmodels/octopus-ride.glb`. The GLB SHALL contain the named nodes `MillPivot`, `HubPivot_0` … `HubPivot_3`, `GondolaPivot_0_0` … `GondolaPivot_3_3`, `ChristmasHat` and `CoralReef`. The hierarchy SHALL nest each `GondolaPivot_k_j` under `HubPivot_k`, and each `HubPivot_k` under `MillPivot`. The GLB SHALL be at most 8 MB and at most 250 000 triangles, with textures at most 2048 × 2048.

#### Scenario: Contract verified on the committed asset

- **WHEN** the frontend test suite runs
- **THEN** a test reads `octopus-ride.glb` and confirms that every required node name is present with the required nesting, and that the file is within the size budget

### Requirement: Model loading never leaves the visualization empty

The visualization SHALL show the primitive rig as soon as WebGL is available. It SHALL swap in the octopus model once the model has loaded and all required nodes have been bound, carrying over the current rotation state without a visible jump. If the model fails to load, or lacks a required node, the visualization SHALL keep the primitive rig and log a warning. Resources of a model that finishes loading after the component is destroyed SHALL be disposed and never added to the scene. On destroy, all geometries, materials and textures SHALL be disposed. The visualization SHALL stay decorative (`aria-hidden`).

#### Scenario: Model loads

- **WHEN** the model loads and binds successfully
- **THEN** the primitive rig is removed and disposed, and the octopus animates from the same angles

#### Scenario: Model unavailable

- **WHEN** the model request fails or a required node is missing
- **THEN** the primitive rig keeps animating and a warning is logged

#### Scenario: No WebGL

- **WHEN** WebGL is unavailable (for example under jsdom)
- **THEN** the component renders an empty, harmless element and does not request the model
