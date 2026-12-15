import * as THREE from 'three';

/** A gondola pod pivot plus the state the render loop keeps for it. */
export interface GondolaNode {
  readonly obj: THREE.Object3D;
  readonly phase: number;
  /**
   * The pod's free-trajectory angle sampled on the previous frame. Drives the
   * per-frame delta applied while the brake is released, and is refreshed every
   * frame (braked or not) so releasing the brake resumes from the held position
   * without a jump.
   */
  prevFree: number;
}

/** Everything the render loop needs to animate the ride, however it was built. */
export interface RideRig {
  /** Root object added to the scene; removing it removes the whole rig. */
  readonly root: THREE.Object3D;
  readonly millPivot: THREE.Object3D;
  /** The mill pivot's rest height, so a lift can be applied relative to it. */
  readonly millRestY: number;
  readonly hubPivots: readonly THREE.Object3D[];
  readonly gondolas: readonly GondolaNode[];
}

const COUNT = 4;
const GONDOLA_PHASE_STEP = 0.7;

/** True when `node` is a strict descendant of `ancestor`. */
function isDescendant(node: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  for (let p = node.parent; p; p = p.parent) {
    if (p === ancestor) {
      return true;
    }
  }
  return false;
}

/**
 * Binds the ride rig from a loaded model by node name (the GLB contract):
 * `MillPivot`, `HubPivot_k` and `GondolaPivot_k_j` (k, j in 0..3), nested
 * `MillPivot` → `HubPivot_k` → `GondolaPivot_k_j`, plus the `ChristmasHat` and
 * `CoralReef` decorations. Returns `null` when anything is missing or misnested.
 */
export function bindRig(root: THREE.Object3D): RideRig | null {
  const find = (name: string) => root.getObjectByName(name);

  const millPivot = find('MillPivot');
  if (!millPivot || !find('ChristmasHat') || !find('CoralReef')) {
    return null;
  }

  const hubPivots: THREE.Object3D[] = [];
  const gondolas: GondolaNode[] = [];
  for (let k = 0; k < COUNT; k++) {
    const hub = find(`HubPivot_${k}`);
    if (!hub || !isDescendant(hub, millPivot)) {
      return null;
    }
    hubPivots.push(hub);
    for (let j = 0; j < COUNT; j++) {
      const gondola = find(`GondolaPivot_${k}_${j}`);
      if (!gondola || !isDescendant(gondola, hub)) {
        return null;
      }
      gondolas.push({ obj: gondola, phase: (k * COUNT + j) * GONDOLA_PHASE_STEP, prevFree: 0 });
    }
  }

  return { root, millPivot, millRestY: millPivot.position.y, hubPivots, gondolas };
}

/** Disposes geometries, materials and every texture held by a material. */
export function disposeObject(object: THREE.Object3D): void {
  object.traverse((node) => {
    const mesh = node as Partial<THREE.Mesh>;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material) {
        continue;
      }
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) {
          value.dispose();
        }
      }
      material.dispose();
    }
  });
}

/**
 * Loads a model and binds it as a rig. Resolves `null` (after a `console.warn`)
 * when loading fails or the model does not satisfy the node-name contract. If
 * `isCancelled()` is true once the load settles, the model is disposed and
 * `null` is returned so the caller never adds it to a scene.
 */
export async function loadRig(
  load: () => Promise<{ readonly scene: THREE.Object3D }>,
  isCancelled: () => boolean,
): Promise<RideRig | null> {
  let scene: THREE.Object3D;
  try {
    ({ scene } = await load());
  } catch (error) {
    console.warn('Ride model failed to load; keeping the primitive rig.', error);
    return null;
  }
  if (isCancelled()) {
    disposeObject(scene);
    return null;
  }
  const rig = bindRig(scene);
  if (!rig) {
    console.warn('Ride model does not match the node-name contract; keeping the primitive rig.');
    disposeObject(scene);
  }
  return rig;
}
