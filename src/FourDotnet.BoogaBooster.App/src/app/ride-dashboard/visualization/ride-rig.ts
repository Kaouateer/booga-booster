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

/** Number of mill arms, hubs per mill, and gondolas per hub. */
export const RIG_COUNT = 4;
const GONDOLA_PHASE_STEP = 0.7;
const REST_EPSILON = 1e-4;

/** Phase offset of gondola `j` on hub `k`; index into the rig as `k * RIG_COUNT + j`. */
export function gondolaPhase(k: number, j: number): number {
  return (k * RIG_COUNT + j) * GONDOLA_PHASE_STEP;
}

/** True when `node` is a strict descendant of `ancestor`. */
function isDescendant(node: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  for (let p = node.parent; p; p = p.parent) {
    if (p === ancestor) {
      return true;
    }
  }
  return false;
}

/** The render loop sets pivot yaw absolutely, so a pivot must rest at identity rotation. */
function hasRestRotation(node: THREE.Object3D): boolean {
  const q = node.quaternion;
  return (
    Math.abs(q.x) > REST_EPSILON ||
    Math.abs(q.y) > REST_EPSILON ||
    Math.abs(q.z) > REST_EPSILON ||
    Math.abs(Math.abs(q.w) - 1) > REST_EPSILON
  );
}

/** Why a model cannot be bound, or `null` when it can. */
function findBindProblem(root: THREE.Object3D): string | null {
  const millPivot = root.getObjectByName('MillPivot');
  if (!millPivot) {
    return 'MillPivot is missing';
  }
  const hat = root.getObjectByName('ChristmasHat');
  if (!hat || !isDescendant(hat, millPivot)) {
    return 'ChristmasHat is missing or not under MillPivot';
  }
  if (!root.getObjectByName('CoralReef')) {
    return 'CoralReef is missing';
  }
  const pivots: [string, THREE.Object3D][] = [['MillPivot', millPivot]];
  for (let k = 0; k < RIG_COUNT; k++) {
    const hub = root.getObjectByName(`HubPivot_${k}`);
    if (!hub || !isDescendant(hub, millPivot)) {
      return `HubPivot_${k} is missing or not under MillPivot`;
    }
    pivots.push([hub.name, hub]);
    for (let j = 0; j < RIG_COUNT; j++) {
      const name = `GondolaPivot_${k}_${j}`;
      const gondola = root.getObjectByName(name);
      if (!gondola || !isDescendant(gondola, hub)) {
        return `${name} is missing or not under HubPivot_${k}`;
      }
      pivots.push([name, gondola]);
    }
  }
  const rotated = pivots.find(([, node]) => hasRestRotation(node));
  return rotated
    ? `${rotated[0]} has a non-identity rest rotation (put yaw on a parent hinge)`
    : null;
}

/** Why `bindRig` would reject `root`, or `null` when it binds. */
export function explainBindFailure(root: THREE.Object3D): string | null {
  return findBindProblem(root);
}

/**
 * Binds the ride rig from a loaded model by node name (the GLB contract):
 * `MillPivot`, `HubPivot_k` and `GondolaPivot_k_j` (k, j in 0..3), nested
 * `MillPivot` → `HubPivot_k` → `GondolaPivot_k_j`, `ChristmasHat` under the mill,
 * plus `CoralReef`. Pivots must have an identity rest rotation. Returns `null`
 * when anything is missing, misnested or rotated.
 */
export function bindRig(root: THREE.Object3D): RideRig | null {
  if (findBindProblem(root)) {
    return null;
  }
  const millPivot = root.getObjectByName('MillPivot')!;
  const hubPivots: THREE.Object3D[] = [];
  const gondolas: GondolaNode[] = [];
  for (let k = 0; k < RIG_COUNT; k++) {
    hubPivots.push(root.getObjectByName(`HubPivot_${k}`)!);
    for (let j = 0; j < RIG_COUNT; j++) {
      const obj = root.getObjectByName(`GondolaPivot_${k}_${j}`)!;
      gondolas.push({ obj, phase: gondolaPhase(k, j), prevFree: 0 });
    }
  }
  return { root, millPivot, millRestY: millPivot.position.y, hubPivots, gondolas };
}

/** Disposes geometries, materials and every texture held by a material. */
export function disposeObject(object: THREE.Object3D): void {
  object.traverse((node) => {
    if (node instanceof THREE.Light && 'dispose' in node && typeof node.dispose === 'function') {
      node.dispose();
    }
    const mesh = node as Partial<THREE.Mesh>;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material) {
        continue;
      }
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) {
          const data: unknown = value.source?.data;
          if (typeof ImageBitmap !== 'undefined' && data instanceof ImageBitmap) {
            data.close();
          }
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
    console.warn(`Ride model rejected (${explainBindFailure(scene)}); keeping the primitive rig.`);
    disposeObject(scene);
  }
  return rig;
}

/**
 * Replaces the rig `from` in `scene` with `to`: enables shadows on `to`'s meshes,
 * carries over each gondola's angle and trajectory sample (by index) so nothing
 * jumps, removes and disposes `from.root`, and adds `to.root`.
 */
export function swapRig(scene: THREE.Scene, from: RideRig, to: RideRig): RideRig {
  to.root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  to.gondolas.forEach((gondola, i) => {
    gondola.obj.rotation.y = from.gondolas[i].obj.rotation.y;
    gondola.prevFree = from.gondolas[i].prevFree;
  });
  scene.remove(from.root);
  disposeObject(from.root);
  scene.add(to.root);
  return to;
}
