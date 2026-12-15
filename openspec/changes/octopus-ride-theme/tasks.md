## 1. Blender setup

- [ ] 1.1 Check that the `blender` MCP server is connected and Blender (with the addon) is running. If it is not, stop and ask the user to start it. Do not hand-author the model in code.
- [ ] 1.2 Create `designs/3d/octopus-ride.blend` (metres, Z-up). Block out the pivot empties `MillPivot`, `HubPivot_k` and `GondolaPivot_k_j` at the current rig positions (6 m arm plane, 6 m mill arms, 2 m hub arms, 90° spacing), with the hierarchy from design decision 3.

## 2. Model the octopus

- [ ] 2.1 Model the static lower body and web over the column and base, and the mantle with eyes (horizontal pupils) and siphon under `MillPivot`.
- [ ] 2.2 Model the 4 primary tentacles (web → each hub, under `MillPivot`) and the 16 secondary tentacles (knuckle → each gondola pivot, under `HubPivot_k`). No other limbs. Keep the lowest tentacle point at 4.5 m or higher.
- [ ] 2.3 Add the sucker rows (Array + Curve, applied) and the PBR skin material: mottled base colour, papillae normal map, roughness about 0.45, optional sheen.
- [ ] 2.4 Restyle the 16 gondolas as rounded shells within the current 2.0 × 1.15 × 0.85 m envelope, under `GondolaPivot_k_j`.

## 3. Decoration and hat

- [ ] 3.1 Model the coral reef under `CoralReef`: branching, brain/boulder, fan and tube corals plus anemones; the inner garden at most 3 m tall within 10 m; the outer reef beyond 10 m; a walkway at least 2 m wide kept clear. Add a sandy seabed material.
- [ ] 3.2 Model the Santa hat `ChristmasHat` (red cone with a flopped tip, white fur band, pom-pom), parented to `MillPivot` on the mantle and tilted about 15°.
- [ ] 3.3 Run a clearance check script through the MCP server: coral bounding boxes against both zones and the swept envelope. Render review screenshots (overview, close-up of the head and hat, reef) for the PR.

## 4. Export

- [ ] 4.1 Export `src/FourDotnet.BoogaBooster.App/public/3dmodels/octopus-ride.glb` (+Y up, apply modifiers, embedded JPEG/WebP textures at most 2048², no Draco). Confirm it is at most 8 MB and at most 250k triangles.
- [ ] 4.2 Remove the unused `public/3dmodels/boogabooster.fbx`.
- [ ] 4.3 Commit the `.blend` and the GLB together (`feat(design): …`). Do not commit `.blend1` backups.

## 5. Angular: load and bind (via `angular-architect`)

- [ ] 5.1 Extract a `RideRig` interface (`millPivot`, `hubPivots`, `gondolas`) and move today's `addRig` into `buildPrimitiveRig()`, with no behaviour change.
- [ ] 5.2 Add a pure `bindRig(root)` that resolves the named nodes by name and returns `null` when any is missing.
- [ ] 5.3 In `initScene`, start with the primitive rig, then `GLTFLoader.loadAsync('3dmodels/octopus-ride.glb')`. On success, swap the rig (carrying over the angles and each pod's `prevFree`) and dispose the primitives. On failure, `console.warn` and keep the primitives. If the component was destroyed, dispose the loaded scene.
- [ ] 5.4 Extend `disposeScene` to dispose textures. Update the ground to a sandy seabed and the fog to blue-green (decision 7).
- [ ] 5.5 Coordinate with `mill-lift-per-revolution`: apply any lift height to `rig.millPivot` relative to its rest height.

## 6. Tests and review

- [ ] 6.1 Vitest: `bindRig` binds a synthetic hierarchy with all names and returns `null` when one is missing. Test the fallback path when the loader rejects and the dispose-after-destroy path (mock the loader).
- [ ] 6.2 Vitest: parse the committed GLB's JSON chunk and assert the node names, the nesting and the file size budget.
- [ ] 6.3 Keep the existing `ride-visualization.spec.ts` and axe specs green (the canvas stays `aria-hidden`).
- [ ] 6.4 Run `angular-critic` on the change and resolve its blocking and major findings. Include the review screenshots in the PR description.
