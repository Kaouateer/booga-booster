import * as THREE from 'three';

import { GondolaNode, RIG_COUNT, RideRig, gondolaPhase } from './ride-rig';

/** Ride geometry (metres) — mirrors the reference model's parameter set. */
const P = {
  towerRadius: 0.6,
  towerHeight: 6.0,
  baseSize: 3.4,
  baseHeight: 0.35,
  mainMotorR: 1.05,
  mainMotorH: 1.3,
  mainArmLen: 6.0,
  mainArmW: 0.42,
  mainArmH: 0.42,
  hubR: 0.62,
  hubH: 1.0,
  hubArmLen: 2.0,
  hubArmW: 0.26,
  hubArmH: 0.26,
  gondolaLen: 2.0,
  gondolaW: 0.85,
  gondolaH: 1.15,
  gondolaDrop: 0.55,
};

/** Height of the arm plane above the ground. */
const ARM_HEIGHT = P.towerHeight;

function materials() {
  const make = (color: number) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.12 });
  return {
    base: make(0x47474d),
    tower: make(0x8d9096),
    motor: make(0xcc2e2e),
    arm: make(0xe6b826),
    hub: make(0x347ad9),
    hubArm: make(0xf2d959),
    gondola: make(0x27b374),
  };
}

function box(l: number, h: number, w: number, mat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(l, h, w), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cyl(r: number, h: number, mat: THREE.Material, segments = 32): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, segments), mat);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Builds the fallback ride out of box and cylinder primitives: the static base,
 * tower and motor plus the animated mill, hubs and gondolas, all under one root
 * (not yet added to a scene) so the whole thing can be swapped out at once.
 */
export function buildPrimitiveRig(): RideRig {
  const mats = materials();
  const root = new THREE.Group();

  const base = box(P.baseSize, P.baseHeight, P.baseSize, mats.base);
  base.position.y = P.baseHeight / 2;
  root.add(base);

  const tower = cyl(P.towerRadius, P.towerHeight, mats.tower);
  tower.position.y = P.towerHeight / 2;
  root.add(tower);

  const motor = cyl(P.mainMotorR, P.mainMotorH, mats.motor);
  motor.position.y = ARM_HEIGHT;
  root.add(motor);

  const millPivot = new THREE.Group();
  millPivot.position.y = ARM_HEIGHT;
  root.add(millPivot);

  const cap = cyl(P.mainMotorR * 0.6, 0.35, mats.tower);
  cap.position.y = P.mainMotorH / 2 + 0.1;
  millPivot.add(cap);

  const hubPivots: THREE.Group[] = [];
  const gondolas: GondolaNode[] = [];

  for (let k = 0; k < RIG_COUNT; k++) {
    const armHinge = new THREE.Group();
    armHinge.rotation.y = (k * Math.PI) / 2;
    millPivot.add(armHinge);

    const arm = box(P.mainArmLen, P.mainArmH, P.mainArmW, mats.arm);
    arm.position.x = P.mainArmLen / 2;
    armHinge.add(arm);

    const hubPivot = new THREE.Group();
    hubPivot.position.x = P.mainArmLen;
    armHinge.add(hubPivot);
    hubPivots.push(hubPivot);

    hubPivot.add(cyl(P.hubR, P.hubH, mats.hub));
    const hubCap = cyl(P.hubR * 0.6, 0.3, mats.tower);
    hubCap.position.y = P.hubH / 2 + 0.08;
    hubPivot.add(hubCap);

    for (let j = 0; j < RIG_COUNT; j++) {
      const hubArmHinge = new THREE.Group();
      hubArmHinge.rotation.y = (j * Math.PI) / 2;
      hubPivot.add(hubArmHinge);

      const hubArm = box(P.hubArmLen, P.hubArmH, P.hubArmW, mats.hubArm);
      hubArm.position.x = P.hubArmLen / 2;
      hubArmHinge.add(hubArm);

      const gondolaPivot = new THREE.Group();
      gondolaPivot.position.x = P.hubArmLen;
      hubArmHinge.add(gondolaPivot);

      const pod = box(P.gondolaLen, P.gondolaH, P.gondolaW, mats.gondola);
      pod.position.y = -P.gondolaDrop;
      gondolaPivot.add(pod);

      gondolas.push({ obj: gondolaPivot, phase: gondolaPhase(k, j), prevFree: 0 });
    }
  }

  return { root, millPivot, millRestY: millPivot.position.y, hubPivots, gondolas };
}
