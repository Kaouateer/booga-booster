## Context

- **Today's visualization** (`ride-visualization.ts`) builds the rig in code from
  `BoxGeometry` and `CylinderGeometry`, using a parameter object `P`: 6 m tower, 6 m
  mill arms, 2 m hub arms, 2.0 × 1.15 × 0.85 m gondola pods hanging 0.55 m below each
  hub-arm tip. The hierarchy is `mainPivot` → 4 × `armHinge` → `hubPivot` →
  4 × `hubArmHinge` → `gondolaPivot`. Each frame the loop sets `mainPivot.rotation.y`,
  every `hubPivot.rotation.y` and each `gondolaPivot.rotation.y` (a free-pod delta,
  held while the brake is engaged). The canvas is `aria-hidden`, and WebGL failure
  (jsdom) leaves an empty element.
- **Assets.** `designs/3d/ride-design.blend` was deleted as obsolete (commit `f875629`).
  `public/3dmodels/boogabooster.fbx` is still in the app, but nothing loads it.
  `designs/3d/textures/` keeps the backdrop JPEG.
- **Tooling.** The `blender` MCP server (`uvx mcp-for-blender`, declared in `.mcp.json`)
  drives a running Blender instance through its addon. It is the requested authoring
  route. It is not connected in every session, so the apply step must check that first.
- **Constraints.** The Angular rules apply (zoneless, signals, `OnPush`, `inject()`, host
  bindings), and so do the a11y rules (AXE / WCAG AA; the canvas stays decorative). The
  ride counts are fixed: 4 mill arms, 4 hubs, 16 hub arms, 16 gondolas, as in `docs/`
  and `openspec/specs/`.

The user asked for "a realistic octopus without changing the current number of arms",
"coral around it as decoration" and "a christmas hat", made with Blender.

## Goals / Non-Goals

**Goals:**

- The ride reads at a glance as a realistic octopus: organic shapes, skin texture,
  suckers and eyes, not a cartoon.
- The rig's kinematics are unchanged: the same counts, pivot positions, rotation axes
  and render-loop maths.
- A static coral reef as decoration that never intersects anything that moves.
- A Santa hat on the octopus.
- A repeatable Blender → GLB → Three.js pipeline with a checked node contract.

**Non-Goals:**

- Changing the arm count, arm lengths or any physics. There are no backend, DTO or
  `docs/` changes.
- Tentacle animation beyond what the rig already does (no bones, no wiggle, no
  procedural curl). The tentacles are rigid meshes on the existing pivots.
- An underwater scene: no water volume, caustics, bubbles, fish or post-processing. A
  sandy seabed ground and a colour tweak to the fog are the only environment changes.
- A seasonal toggle for the hat. The hat ships always visible, and its separate node
  keeps a toggle cheap later (see Open Questions).
- Reusing the old `ride-design.blend` or the backdrop JPEG.

## Decisions

### 1. Octopus anatomy mapped onto the existing rig, with 4 + 16 arms

A real octopus has eight arms. The user explicitly asked to keep the ride's arm count,
so the mapping is:

| Ride part | Octopus part | Moves with |
| --- | --- | --- |
| Base plate, central column | Lower body/web flaring onto the reef, "neck" | static |
| Mill motor + cap (`mainPivot`) | Mantle (head sac), eyes, siphon | `MillPivot` |
| 4 Great Mill arms (6 m) | 4 thick primary tentacles, tapering from the web to each hub | `MillPivot` |
| 4 hubs | Curled tentacle "knuckle" where each primary tentacle ends | `HubPivot_k` |
| 16 hub arms (2 m) | 16 thin tentacle tips branching from each knuckle | `HubPivot_k` |
| 16 gondolas | Seats, kept as gondolas (rounded shells in theme colours) | `GondolaPivot_k_j` |

The mantle sits on the rotating mill, because an octopus's arms join at its body and a
static head with arms turning beneath it would look broken. The tentacles curve
gently downwards and upwards between pivots, but each one starts and ends exactly at the
current pivot positions, so the motion still looks mechanically believable.

*Alternative considered:* 8 decorative arms on a static body with the ride arms
hidden inside. Rejected: it changes the visible arm count, which the user ruled out,
and it hides the moving parts the operator watches.

### 2. "Realistic" means PBR materials and anatomical detail, within a web budget

- **Skin:** a `Principled BSDF` that exports as glTF metallic-roughness: a mottled
  red-brown base colour (darker on top, paler underneath), a normal map for papillae
  and wrinkles, and roughness around 0.45 for a wet sheen. Subsurface scattering does
  not survive a glTF export. It is approximated in the base colour and, if it is
  cheap, with `KHR_materials_sheen`.
- **Suckers:** two staggered rows along the underside of every tentacle, shrinking
  towards the tip. They are modelled once and arrayed (Array + Curve modifiers),
  then applied before export.
- **Eyes:** raised eye bulbs with a horizontal rectangular pupil, golden iris and a
  glossy cornea.
- **Budget:** the GLB is at most **8 MB** and **≤ 250k triangles** in total, with
  textures at most 2048², embedded as JPEG or WebP. This keeps the dashboard's first
  render fast without needing Draco or KTX2 decoders (which would mean extra static
  files and loader setup).

### 3. The GLB node-name contract

The loader binds the rig by **name**, not by its position in the hierarchy:

| Node | Count | Origin (rest pose, metres) | Rotates |
| --- | --- | --- | --- |
| `MillPivot` | 1 | (0, 6, 0) | about local Y: mill angle |
| `HubPivot_{k}` | 4, k = 0..3 | 6 m from the mill axis, at k·90° | about local Y: hub angle |
| `GondolaPivot_{k}_{j}` | 16, j = 0..3 | 2 m from hub k, at j·90° | about local Y: free-pod angle |
| `ChristmasHat` | 1 | on the mantle, child of `MillPivot` | with the mill |
| `CoralReef` | 1 | (0, 0, 0), static | never |

The hierarchy must be `MillPivot` → … → `HubPivot_k` → … → `GondolaPivot_k_j`.
Intermediate hinge empties are allowed. They carry the arms' 90° yaw offsets.
**Every pivot has an identity rest rotation.** The render loop writes each pivot's
`rotation.y` absolutely, so any rest rotation would be lost or would wobble, and
`bindRig` rejects a pivot with a non-identity rest quaternion. Each pivot's local Y must
be world-up in the rest pose. Blender is Z-up and glTF is Y-up, so the export uses the default "+Y Up"
conversion and the contract is checked on the GLB, not in Blender.

A pure function `bindRig(root: Object3D): RideRig | null` resolves the nodes. It
returns `null` if any required node is missing. A Vitest spec parses the committed GLB's
JSON chunk (no WebGL needed) and asserts that all 1 + 4 + 16 pivot names,
`ChristmasHat` and `CoralReef` are present, and that the file is under the size budget.

### 4. Loading and fallback

`initScene` builds the scene (renderer, camera, lights, ground) as today and starts
the animation loop straight away with the **primitive rig** (today's `addRig`, kept as
`buildPrimitiveRig`). `GLTFLoader.loadAsync('3dmodels/octopus-ride.glb')` then runs.
When it resolves and `bindRig` succeeds, the primitive rig is removed and disposed, the
GLB scene is added, and the loop's pivot references are swapped. The accumulated
angles (`mainA`, `hubA`, `comboA`, each pod's `prevFree`) are copied onto the new
pivots, so nothing jumps. If the load fails or `bindRig` returns `null`, a
`console.warn` is logged and the primitive rig stays. If the component is destroyed
before the load finishes, the result is disposed and never added to the scene.

The render loop keeps reading from a `RideRig` interface (`millPivot`, `hubPivots`,
`gondolas`), so the rotation maths, `podFreeAngle`, the brake hold and the
reduced-motion handling are unchanged.

*Why start with primitives instead of waiting?* An empty canvas during the load, or a
permanently empty one when the asset is broken, is worse than a plain rig. It also
keeps the jsdom/no-WebGL path exactly as it is now.

### 5. Coral placement and clearance

The swept envelope of the moving parts is:

- **Radius:** 6 + 2 + the pod's half-diagonal (about 1.09 m), so about 9.1 m from the
  axis.
- **Lowest point:** the pod bottom, at 6 − 0.55 − 0.575 ≈ 4.9 m. A downward tentacle
  curve may go no lower than 4.5 m.

The coral obeys two zones:

- **Outer reef** (radius ≥ 10 m, up to about 18 m): any height. It holds the tall
  branching corals, sea fans and tube clusters.
- **Inner garden** (radius < 10 m): at most **3 m** tall. It holds low brain/boulder
  corals and anemones around the octopus's web. A clear **walkway** at least 2 m wide
  leads from the outer edge to the base, so the ride still looks operable and boardable.

The `mill-lift-per-revolution` change only raises the rig, so these clearances hold with
it. A Blender check script (run through the MCP server before export) asserts the
coral's bounding boxes against both zones.

### 6. The Christmas hat

The hat is a classic Santa hat: a red cone with soft cloth folds whose tip flops
sideways, a white faux-fur band (a fur texture on its normal map, no particle hair,
which does not export) and a white pom-pom. It is scaled to the mantle (band
circumference ≈ mantle circumference at about 80 % height) and tilted about 15° for
character. It is a child of `MillPivot`, so it turns and lifts with the octopus. It
does not move on its own.

### 7. Environment touch-ups

The ground disc becomes a sandy seabed (pale sand colour with a subtle normal map). The
fog is shifted towards a deep blue-green, with the same near and far distances. The
lighting is unchanged except for a possible fill tweak so the red skin and hat do not
clip. These are the only scene changes outside the model.

## Risks / Trade-offs

- **[The Blender MCP server is not available in the session that applies this
  change]** → Task 1 checks the connection before any modelling. If it is down, the
  apply stops and asks the user to start Blender with the addon; the model is not
  hand-authored in code.
- **[GLB size and frame rate on modest laptops]** → hard budgets (8 MB, 250k tris,
  2048² textures) plus a spec on the file size. The suckers are baked into the normal
  map near the tips if the triangle count is tight.
- **[An axis or name mismatch makes the octopus spin wrongly]** → the name contract
  is asserted by a spec on the committed GLB, and `bindRig` fails closed to the
  primitive fallback.
- **[A realistic octopus may look unsettling to some visitors]** → warm colouring,
  friendly eye proportions and the hat soften it. This is a taste judgement, reviewed
  with screenshots in the PR.
- **[Conflict with `mill-lift-per-revolution`]** → both touch `ride-visualization.ts`.
  The lift sets `millPivot.position.y` relative to its rest height. The rig interface
  exposes `millPivot` and its rest height so either merge order is a one-line rebase.

## Migration Plan

This is a frontend-only, additive asset change. It ships the GLB and the code
together. Rollback means reverting the PR, and the primitive rig remains as the
fallback inside it anyway.

## Open Questions

- Should the hat be seasonal (shown only in December, or switched by a setting)? For
  now it is always shown. A toggle is a later change.
- Should the gondolas become more thematic (for example seashell pods), within the same
  size envelope? For now they are rounded shells in theme colours, still clearly seats.
