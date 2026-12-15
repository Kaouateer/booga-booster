import * as THREE from 'three';

import { buildPrimitiveRig } from './ride-primitive-rig';
import { bindRig, disposeObject, gondolaPhase, loadRig, swapRig } from './ride-rig';

function named(name: string): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  return g;
}

/** Builds a valid hierarchy; `skip` omits a node, `flat` un-nests the gondolas. */
function model(opts: { skip?: string; flat?: boolean } = {}): THREE.Group {
  const root = new THREE.Group();
  const mill = named('MillPivot');
  root.add(mill, named('CoralReef'));
  mill.add(named('ChristmasHat'));
  for (let k = 0; k < 4; k++) {
    const hub = named(`HubPivot_${k}`);
    mill.add(hub);
    for (let j = 0; j < 4; j++) {
      (opts.flat ? root : hub).add(named(`GondolaPivot_${k}_${j}`));
    }
  }
  if (opts.skip) {
    root.getObjectByName(opts.skip)?.removeFromParent();
  }
  return root;
}

describe('bindRig', () => {
  it('binds a complete hierarchy', () => {
    const root = model();
    root.getObjectByName('MillPivot')!.position.y = 6;
    const rig = bindRig(root)!;

    expect(rig.root).toBe(root);
    expect(rig.millRestY).toBe(6);
    expect(rig.hubPivots.map((h) => h.name)).toEqual([0, 1, 2, 3].map((k) => `HubPivot_${k}`));
    expect(rig.gondolas).toHaveLength(16);
    expect(rig.gondolas[0].obj.name).toBe('GondolaPivot_0_0');
    expect(rig.gondolas[6].phase).toBeCloseTo(6 * 0.7, 10);
    expect(rig.gondolas[15].obj.name).toBe('GondolaPivot_3_3');
  });

  it.each(['MillPivot', 'HubPivot_2', 'GondolaPivot_1_3', 'ChristmasHat', 'CoralReef'])(
    'returns null when %s is missing',
    (name) => {
      expect(bindRig(model({ skip: name }))).toBeNull();
    },
  );

  it('returns null when gondolas are not nested under their hub', () => {
    expect(bindRig(model({ flat: true }))).toBeNull();
  });

  it('returns null when a gondola sits under the wrong hub', () => {
    const root = model();
    root.getObjectByName('HubPivot_2')!.add(root.getObjectByName('GondolaPivot_1_0')!);
    expect(bindRig(root)).toBeNull();
  });

  it('returns null when ChristmasHat is not under MillPivot', () => {
    const root = model();
    root.add(root.getObjectByName('ChristmasHat')!);
    expect(bindRig(root)).toBeNull();
  });

  it.each(['MillPivot', 'HubPivot_3', 'GondolaPivot_2_1'])(
    'returns null when %s has a rest rotation',
    (name) => {
      const root = model();
      root.getObjectByName(name)!.rotation.y = 0.5;
      expect(bindRig(root)).toBeNull();
    },
  );

  it('accepts yaw on an intermediate hinge', () => {
    const root = model();
    const hub = root.getObjectByName('HubPivot_1')!;
    const hinge = new THREE.Group();
    hinge.rotation.y = 1;
    hub.parent!.add(hinge);
    hinge.add(hub);
    expect(bindRig(root)).not.toBeNull();
  });

  it('returns null when a hub is not under the mill', () => {
    const root = model();
    root.add(root.getObjectByName('HubPivot_1')!);
    expect(bindRig(root)).toBeNull();
  });
});

describe('loadRig', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it('resolves the rig on success', async () => {
    const scene = model();
    expect(
      (
        await loadRig(
          async () => ({ scene }),
          () => false,
        )
      )?.root,
    ).toBe(scene);
  });

  it('warns and resolves null when the loader rejects', async () => {
    const rig = await loadRig(
      () => Promise.reject(new Error('404')),
      () => false,
    );
    expect(rig).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });

  it('warns and resolves null when binding fails', async () => {
    const rig = await loadRig(
      async () => ({ scene: model({ skip: 'CoralReef' }) }),
      () => false,
    );
    expect(rig).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });

  it('names the rejected node and disposes the rejected scene', async () => {
    const scene = model();
    scene.getObjectByName('HubPivot_0')!.rotation.y = 1;
    const geometry = new THREE.BoxGeometry();
    const dispose = vi.spyOn(geometry, 'dispose');
    scene.add(new THREE.Mesh(geometry));

    expect(
      await loadRig(
        async () => ({ scene }),
        () => false,
      ),
    ).toBeNull();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('HubPivot_0'));
    expect(dispose).toHaveBeenCalled();
  });

  it('disposes the model and returns null when cancelled before it settles', async () => {
    const scene = model();
    const geometry = new THREE.BoxGeometry();
    const dispose = vi.spyOn(geometry, 'dispose');
    scene.add(new THREE.Mesh(geometry));

    expect(
      await loadRig(
        async () => ({ scene }),
        () => true,
      ),
    ).toBeNull();
    expect(dispose).toHaveBeenCalled();
  });
});

describe('disposeObject', () => {
  it('disposes geometry, material and material textures', () => {
    const map = new THREE.Texture();
    const normalMap = new THREE.Texture();
    const material = new THREE.MeshStandardMaterial({ map, normalMap });
    const spies = [map, normalMap, material].map((o) => vi.spyOn(o, 'dispose'));
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);

    disposeObject(mesh);

    spies.forEach((s) => expect(s).toHaveBeenCalled());
  });
});

describe('disposeObject edge cases', () => {
  it('handles array materials, shared materials and plain groups', () => {
    const a = new THREE.MeshBasicMaterial();
    const b = new THREE.MeshBasicMaterial();
    const shared = new THREE.MeshBasicMaterial();
    const spies = [a, b, shared].map((m) => vi.spyOn(m, 'dispose'));
    const group = new THREE.Group();
    group.add(
      new THREE.Mesh(new THREE.BoxGeometry(), [a, b]),
      new THREE.Mesh(new THREE.BoxGeometry(), shared),
      new THREE.Mesh(new THREE.BoxGeometry(), shared),
    );

    expect(() => disposeObject(group)).not.toThrow();
    spies.forEach((s) => expect(s).toHaveBeenCalled());
  });

  it('disposes lights', () => {
    const light = new THREE.DirectionalLight();
    const dispose = vi.spyOn(light, 'dispose');
    disposeObject(light);
    expect(dispose).toHaveBeenCalled();
  });
});

describe('swapRig', () => {
  it('carries state over, disposes the old rig and adds the new one with shadows', () => {
    const scene = new THREE.Scene();
    const from = buildPrimitiveRig();
    scene.add(from.root);
    from.gondolas.forEach((g, i) => {
      g.obj.rotation.y = i * 0.1;
      g.prevFree = i * 0.2;
    });
    const fromMesh = from.root.getObjectByProperty('isMesh', true) as THREE.Mesh;
    const geoSpy = vi.spyOn(fromMesh.geometry, 'dispose');
    const matSpy = vi.spyOn(fromMesh.material as THREE.Material, 'dispose');

    const to = bindRig(model())!;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    to.root.add(mesh);

    expect(swapRig(scene, from, to)).toBe(to);

    to.gondolas.forEach((g, i) => {
      expect(g.obj.rotation.y).toBeCloseTo(i * 0.1, 10);
      expect(g.prevFree).toBeCloseTo(i * 0.2, 10);
    });
    expect(scene.children).not.toContain(from.root);
    expect(geoSpy).toHaveBeenCalled();
    expect(matSpy).toHaveBeenCalled();
    expect(scene.children).toContain(to.root);
    expect(mesh.castShadow).toBe(true);
    expect(mesh.receiveShadow).toBe(true);
  });
});

describe('buildPrimitiveRig', () => {
  it('lays out 4 hubs at 6 m and 16 gondolas 2 m from their hub', () => {
    const rig = buildPrimitiveRig();
    rig.root.updateMatrixWorld(true);
    const pos = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

    expect(rig.millRestY).toBe(6);
    expect(rig.hubPivots).toHaveLength(4);
    expect(rig.gondolas).toHaveLength(16);

    const mill = pos(rig.millPivot);
    rig.hubPivots.forEach((hub, k) => {
      const p = pos(hub);
      expect(p.y).toBeCloseTo(6, 6);
      expect(Math.hypot(p.x - mill.x, p.z - mill.z)).toBeCloseTo(6, 6);
      const angle = Math.atan2(-(p.z - mill.z), p.x - mill.x);
      expect(Math.cos(angle)).toBeCloseTo(Math.cos((k * Math.PI) / 2), 6);
      expect(Math.sin(angle)).toBeCloseTo(Math.sin((k * Math.PI) / 2), 6);

      for (let j = 0; j < 4; j++) {
        const g = rig.gondolas[k * 4 + j];
        const gp = pos(g.obj);
        expect(Math.hypot(gp.x - p.x, gp.z - p.z)).toBeCloseTo(2, 6);
        expect(g.phase).toBeCloseTo(gondolaPhase(k, j), 10);
        expect(g.phase).toBeCloseTo((k * 4 + j) * 0.7, 10);
      }
    });
  });
});
