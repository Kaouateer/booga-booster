import * as THREE from 'three';

import { bindRig, disposeObject, loadRig } from './ride-rig';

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
