## Why

The 3D view in the centre of the dashboard draws the ride with grey boxes and cylinders
in primary colours. It shows the motion well, but nothing about it says "carnival
attraction". The ride has a centre body and arms that reach out and swing people
around, so it can be themed as an **octopus**. A realistic octopus, sitting on a coral
reef and wearing a **Christmas hat** for the season, gives the twin a recognisable
identity. It also gives the demo a real Blender-to-browser asset pipeline. Today there
is none: the old `designs/3d/ride-design.blend` was removed as obsolete, and the app
builds the rig from primitives in code.

## What Changes

- **The ride is modelled as a realistic octopus in Blender.** The new source file is
  `designs/3d/octopus-ride.blend`. The central column and mill motor become the
  octopus's **mantle and head**: a soft, bulbous mantle with eyes and a siphon. Each
  arm of the ride becomes a **tentacle**: tapered, gently curved, with rows of suckers
  on the underside and mottled, papillated skin.
- **The number of arms does not change.** There are still **4 Great Mill arms** (6 m),
  **4 hubs**, **16 hub arms** (2 m, 4 per hub) and **16 gondolas**. Every pivot sits
  exactly where the current rig has it. The octopus is a skin over the existing
  kinematic layout, not a new layout. In particular, it does **not** get 8 arms.
- **The gondolas stay recognisable as seats.** They keep their size envelope, count
  and pivot position, and become rounded shells in colours that fit the theme. The dashboard spec requires the
  visualization to show 16 gondolas and their occupancy, so they must not be hidden
  inside the theme.
- **A coral reef surrounds the ride as decoration.** It has a mix of branching,
  brain/boulder, fan and tube corals, plus some anemones, on a sandy seabed. All of it
  is static and kept clear of the volume the arms and gondolas sweep through. The
  in-flight `mill-lift-per-revolution` change only raises that volume, so the
  clearance still holds with it.
- **The octopus wears a Christmas hat.** It is a red Santa hat with a white fur trim and
  pom-pom, tilted on the mantle. It rides on the rotating mill, so it turns (and lifts)
  with the octopus. It is a separate, named node so a later change can make it
  seasonal.
- **The app loads the model instead of building primitives.** The Blender scene is
  exported to `public/3dmodels/octopus-ride.glb` and loaded with Three.js `GLTFLoader`.
  The render loop drives the GLB's **named pivot nodes** (`MillPivot`, `HubPivot_k`,
  `GondolaPivot_k_j`) with exactly the rotation logic it uses today. If the model fails
  to load, or is missing a required node, the current primitive rig is used as a
  fallback, so the dashboard never shows an empty canvas.
- **The unused FBX is removed.** `public/3dmodels/boogabooster.fbx` (the first 3D
  model, never loaded by the app) goes.

## Capabilities

### New Capabilities

- `ride-octopus-model`: the themed 3D model of the ride. Covers the octopus
  appearance, preserving the arm, hub and gondola counts and pivot positions, the coral
  decoration and its clearance, the Christmas hat, the Blender source and GLB asset
  contract (node names, budgets), and loading with a fallback in the dashboard.

### Modified Capabilities

None. The `ride-dashboard-layout` requirement *Central ride visualization* ("the
central mill and its 16 gondolas … live rotation and per-gondola occupancy") still
holds as written, and the visualization stays decorative (`aria-hidden`).

## Impact

- **Design assets:** a new `designs/3d/octopus-ride.blend`, authored through the
  `blender` MCP server (needs `uv` and the Blender addon running). It may add textures
  under `designs/3d/textures/`.
- **Angular:** `src/app/ride-dashboard/visualization/ride-visualization.ts`. It gets an
  async GLB load, binding of the named nodes, the primitive fallback, and disposal of
  textures as well as geometries and materials. There is a new
  `public/3dmodels/octopus-ride.glb`, and `public/3dmodels/boogabooster.fbx` is removed.
  New Vitest specs cover the rig binding and the fallback, and a spec checks the GLB's
  node contract. It respects `prefers-reduced-motion` exactly as today.
- **Bundle and runtime:** `GLTFLoader` comes from `three/examples/jsm` (already a
  dependency, so no new npm package). The GLB is a static asset with a size and
  triangle budget (see design).
- **Interaction with in-flight changes:** `mill-lift-per-revolution` sets
  `mainPivot.position.y` from the lift height. After this change that is the GLB's
  `MillPivot` node (or the fallback's equivalent). Whichever change lands second must
  apply the lift height to the bound pivot. The lift only moves the rig upwards, so the
  coral clearance is unaffected.
- **No backend changes:** no C#, no DTOs, no endpoints, no physics or `docs/` changes.
  The visualization is decorative and the ride's dynamics are untouched.
