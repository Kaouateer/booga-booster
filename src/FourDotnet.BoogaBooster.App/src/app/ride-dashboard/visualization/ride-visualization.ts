import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  viewChild,
} from '@angular/core';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { MotorDirection } from '../models/ride.models';
import { buildPrimitiveRig } from './ride-primitive-rig';
import { RideRig, disposeObject, loadRig } from './ride-rig';

/** Location of the octopus model, relative to the app's base href. */
const RIDE_MODEL_URL = '3dmodels/octopus-ride.glb';

/** Largest simulation step applied per frame, in seconds (guards tab-switch jumps). */
const MAX_STEP_S = 0.05;

/** Converts revolutions per minute to radians per second. */
export function rpmToRadPerSec(rpm: number): number {
  return (rpm / 60) * Math.PI * 2;
}

/**
 * Coerces a non-finite number (`NaN`/`±Infinity`) to `0`; otherwise returns it
 * unchanged. A missing or corrupt telemetry frame must never inject a
 * non-finite value into the scene graph — that silently blanks the whole
 * rendered rig, since Three.js matrices built from `NaN` propagate to every
 * descendant transform.
 */
function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/**
 * Signed angular velocity (rad/s) from a motor's sensed speed. The telemetry
 * `rpm` is already signed — negative while the body physically turns in reverse
 * — so the rotation direction is carried by the sign of `rpm` alone and the
 * commanded direction must NOT be applied again (doing so would cancel out a
 * reversal). A non-finite `rpm` (e.g. an absent/malformed telemetry frame) is
 * treated as stopped rather than corrupting the loop's accumulated rotation.
 */
export function angularVelocity(rpm: number): number {
  return rpmToRadPerSec(finiteOrZero(rpm));
}

/**
 * Free-running pod angle (radians) for the accumulated combined rotation and a
 * pod's phase offset: a counter-rotation against the combined spin plus a
 * phase-shifted swing. This is the trajectory a pod follows while its brake is
 * released. The render loop applies only this angle's per-frame change, and
 * skips it while the brake is engaged, so a braked pod holds its current
 * rotation instead of snapping back to the hub-arm alignment.
 */
export function podFreeAngle(comboA: number, phase: number): number {
  return -comboA + Math.sin(comboA + phase);
}

/**
 * Central visualization: a live 3D render of the ride — one central mill turning
 * four arms, each carrying a hub that spins four gondolas. The mill and hubs turn
 * at the sensed speed and direction from the operation controls (both can run
 * either way), and the gondola brake holds or frees the pods.
 *
 * Everything shown is duplicated in the text panels, so the canvas is decorative
 * (`aria-hidden`). WebGL setup is guarded so the component degrades to an empty,
 * harmless element where WebGL is unavailable (e.g. jsdom under test).
 */
@Component({
  selector: 'bb-ride-visualization',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `<div #host class="viz"></div>`,
  styles: `
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }
    .viz {
      width: 100%;
      height: 100%;
    }
    .viz canvas {
      display: block;
      width: 100%;
      height: 100%;
      border-radius: 0.5rem;
    }
  `,
})
export class RideVisualization {
  readonly millSpeedRpm = input.required<number>();
  readonly millDirection = input.required<MotorDirection>();
  readonly hubSpeedRpm = input.required<number>();
  readonly hubDirection = input.required<MotorDirection>();
  readonly gondolaBrakeEngaged = input.required<boolean>();

  private readonly hostRef = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private readonly destroyRef = inject(DestroyRef);

  private renderer?: THREE.WebGLRenderer;

  constructor() {
    afterNextRender(() => this.initScene());
  }

  private initScene(): void {
    const host = this.hostRef().nativeElement;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      // No WebGL (e.g. jsdom during tests). Leave the element empty and harmless.
      return;
    }
    this.renderer = renderer;

    const width = host.clientWidth || 640;
    const height = host.clientHeight || 480;
    const pixelRatio = typeof devicePixelRatio === 'number' ? Math.min(devicePixelRatio, 2) : 1;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    // The canvas is created by three.js, not by the Angular template, so the
    // component's emulated-encapsulation styles (`.viz canvas { … }`) never match
    // it. Size it explicitly so it always fills the host and displays correctly on
    // HiDPI screens regardless of the (device-pixel-scaled) drawing-buffer size.
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0b3a46, 40, 95);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 1000);
    camera.position.set(18, 13, 18);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 5.5, 0);

    this.addLighting(scene);
    this.addGround(scene);
    let rig: RideRig = buildPrimitiveRig();
    scene.add(rig.root);
    let destroyed = false;

    const reducedMotion =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    const clock = new THREE.Clock();
    let mainA = 0;
    let hubA = 0;
    let comboA = 0;

    renderer.setAnimationLoop(() => {
      const dt = finiteOrZero(Math.min(clock.getDelta(), MAX_STEP_S));
      if (!reducedMotion) {
        const wm = angularVelocity(this.millSpeedRpm());
        const wh = angularVelocity(this.hubSpeedRpm());
        // `angularVelocity` already guards `rpm`, but the accumulators are
        // re-guarded here too so a bad frame can never leave `rotation.y`
        // non-finite, however it might arise.
        mainA = finiteOrZero(mainA + wm * dt);
        hubA = finiteOrZero(hubA + wh * dt);
        comboA = finiteOrZero(comboA + (wm + wh) * dt);
      }

      const braked = this.gondolaBrakeEngaged();
      rig.millPivot.rotation.y = mainA;
      for (const hub of rig.hubPivots) {
        hub.rotation.y = hubA;
      }
      for (const gondola of rig.gondolas) {
        // The pods' free trajectory keeps advancing with the combined rotation.
        // Apply only its change since the previous frame, and only while the
        // brake is released — so an engaged brake holds each pod exactly where
        // it is rather than snapping it back to the hub-arm alignment.
        const freeAngle = podFreeAngle(comboA, gondola.phase);
        const delta = freeAngle - gondola.prevFree;
        gondola.prevFree = freeAngle;
        if (!braked) {
          gondola.obj.rotation.y = finiteOrZero(gondola.obj.rotation.y + delta);
        }
      }

      controls.update();
      renderer.render(scene, camera);
    });

    // Upgrade to the GLB model once it loads; until then (or if it fails) the
    // primitive rig keeps running.
    void loadRig(
      () => new GLTFLoader().loadAsync(RIDE_MODEL_URL),
      () => destroyed,
    ).then((loaded) => {
      if (!loaded) {
        return;
      }
      loaded.root.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });
      // Carry each pod's current angle and trajectory sample over so nothing jumps.
      loaded.gondolas.forEach((gondola, i) => {
        gondola.obj.rotation.y = rig.gondolas[i].obj.rotation.y;
        gondola.prevFree = rig.gondolas[i].prevFree;
      });
      scene.remove(rig.root);
      disposeObject(rig.root);
      scene.add(loaded.root);
      rig = loaded;
    });

    // Resizing is deferred to the next animation frame and skipped when the size
    // hasn't changed. Doing this work synchronously inside the observer callback is
    // what provokes the browser's "ResizeObserver loop completed with undelivered
    // notifications" error — which, under the high-rate telemetry re-renders, floods
    // the global error handler and can destabilize the canvas.
    let lastWidth = width;
    let lastHeight = height;
    let resizeHandle = 0;
    const applyResize = (): void => {
      resizeHandle = 0;
      const w = host.clientWidth || width;
      const h = host.clientHeight || height;
      if (w === lastWidth && h === lastHeight) {
        return;
      }
      lastWidth = w;
      lastHeight = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const resize = new ResizeObserver(() => {
      if (resizeHandle === 0) {
        resizeHandle = requestAnimationFrame(applyResize);
      }
    });
    resize.observe(host);

    this.destroyRef.onDestroy(() => {
      destroyed = true;
      if (resizeHandle !== 0) {
        cancelAnimationFrame(resizeHandle);
      }
      resize.disconnect();
      renderer.setAnimationLoop(null);
      controls.dispose();
      disposeObject(scene);
      renderer.dispose();
      renderer.domElement.remove();
      this.renderer = undefined;
    });
  }

  private addLighting(scene: THREE.Scene): void {
    scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x2a2620, 1.0));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(14, 24, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -20,
      right: 20,
      top: 20,
      bottom: -20,
      near: 1,
      far: 70,
    });
    scene.add(sun);
  }

  private addGround(scene: THREE.Scene): void {
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(50, 72),
      new THREE.MeshStandardMaterial({ color: 0xd9c9a3, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
  }
}
