import * as THREE from 'three';
import { CAGES } from '../../../../shared/src/map';
import type { BoxPuzzle } from '../../../../shared/src/puzzles';
import type { Vec2 } from '../../../../shared/src/types';
import bodyUrl from './art/doll-body.webp?url';
import faceUrl from './art/doll-face.webp?url';
import screamUrl from './art/doll-scream.webp?url';
import { boxFaceTexture, signTexture } from './textures';

const lambert = (color: number, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });

export interface Doll {
  root: THREE.Group;
  /** Standing or running at `at`, always turned to the viewer. `sway` rolls her like a loose puppet. */
  stand(at: Vec2, viewer: Vec2, light: number, sway: number, hop: number): void;
  /** Her face, pinned in front of the camera. */
  loom(at: Vec2, y: number, yaw: number, roll: number, screaming: boolean): void;
}

/** Cut from the owner's concept sheet by scripts/doll-art.mjs. Loaded once, kept for the session. */
const art: Partial<Record<'body' | 'face' | 'scream', THREE.Texture>> = {};
const load = (key: 'body' | 'face' | 'scream', url: string) => {
  const t = (art[key] ??= new THREE.TextureLoader().load(url));
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** The Cursed Doll. 1.5 m, harmless, and always looking at you. */
export function createDoll(): Doll {
  const root = new THREE.Group();
  const plane = (w: number, h: number, map: THREE.Texture) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.25, toneMapped: false }));
    root.add(m);
    return m;
  };
  const body = plane(1.55 * (230 / 494), 1.55, load('body', bodyUrl));
  const face = plane(1.02 * (236 / 208), 1.02, load('face', faceUrl));
  const scream = plane(1.02 * (236 / 208), 1.02, load('scream', screamUrl));
  // Drawn over held items and through nearby furniture: there is no hiding from it.
  for (const m of [face, scream]) {
    m.material.depthTest = false;
    m.material.fog = false;
    m.renderOrder = 50;
  }
  root.visible = false;
  const show = (which: THREE.Mesh) => {
    for (const m of [body, face, scream]) m.visible = m === which;
  };
  return {
    root,
    stand(at, viewer, light, sway, hop) {
      show(body);
      root.position.set(at.x, 0.76 + hop, at.z);
      root.rotation.set(0, Math.atan2(viewer.x - at.x, viewer.z - at.z), sway, 'YXZ');
      body.material.color.setScalar(light);
    },
    loom(at, y, yaw, roll, screaming) {
      show(screaming ? scream : face);
      root.position.set(at.x, y, at.z);
      root.rotation.set(0, yaw, roll, 'YXZ');
    },
  };
}

export interface BoxModel {
  root: THREE.Group;
  /** 0 shut, 1 open. */
  set(open: number, blink: boolean): void;
}
const ACCENT: Record<BoxPuzzle, [string, string]> = {
  circuit: ['⚡', '#ffd35a'], pipes: ['🔧', '#6fd3ff'], keypad: ['123', '#ff8f6b'], memory: ['♪', '#d79bff'], captcha: ['🤖', '#8cf79a'],
};

/** Steel strongbox with a lit panel on the +z side. */
export function createLockbox(kind: BoxPuzzle): BoxModel {
  const root = new THREE.Group();
  const steel = lambert(0x3d474d, 0x05070a);
  const trim = lambert(0xb08a2c, 0x181204);
  const add = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = root) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    to.add(o);
    return o;
  };
  add(0.62, 0.38, 0.44, steel, 0, 0.19, 0);
  for (const x of [-0.27, 0.27]) add(0.06, 0.39, 0.46, trim, x, 0.195, 0);
  const lid = new THREE.Group();
  lid.position.set(0, 0.38, -0.22);
  add(0.64, 0.07, 0.46, steel, 0, 0.035, 0.23, lid);
  root.add(lid);
  const [icon, color] = ACCENT[kind];
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.26), new THREE.MeshBasicMaterial({ map: boxFaceTexture(icon, color) }));
  panel.position.set(0, 0.19, 0.228);
  root.add(panel);
  const lamp = new THREE.MeshBasicMaterial({ color: 0xff3a20 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), lamp);
  bulb.position.set(0.27, 0.34, 0.235);
  root.add(bulb);
  return {
    root,
    set(open, blink) {
      lid.rotation.x = -open * 1.9;
      lamp.color.setHex(open > 0 ? 0x3dff6a : blink ? 0xff3a20 : 0x401008);
    },
  };
}

/** Bars around each holding cell, plus one hinged door per cage. */
export function createCages(): { group: THREE.Group; doors: THREE.Group[] } {
  const group = new THREE.Group();
  const iron = lambert(0x4a4440, 0x060505);
  const bar = new THREE.CylinderGeometry(0.022, 0.022, 2.3, 6);
  const H = 0.85;
  const doors = CAGES.map((c) => {
    const g = new THREE.Group();
    g.position.set(c.x, 0, c.z);
    g.rotation.y = Math.atan2(c.out.x - c.x, c.out.z - c.z);
    const side = (to: THREE.Object3D, ax: number, az: number, bx: number, bz: number) => {
      const bars = new THREE.InstancedMesh(bar, iron, 10);
      const m = new THREE.Matrix4();
      for (let i = 0; i < 10; i++) bars.setMatrixAt(i, m.makeTranslation(ax + ((bx - ax) * i) / 9, 1.15, az + ((bz - az) * i) / 9));
      bars.castShadow = true;
      to.add(bars);
      for (const y of [0.05, 1.2, 2.3]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(bx - ax) + 0.05, 0.05, Math.abs(bz - az) + 0.05), iron);
        rail.position.set((ax + bx) / 2, y, (az + bz) / 2);
        to.add(rail);
      }
    };
    side(g, -H, -H, H, -H);
    side(g, -H, -H, -H, H);
    side(g, H, -H, H, H);
    const door = new THREE.Group();
    door.position.set(-H, 0, H);
    side(door, 0, 0, H * 2, 0);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: signTexture("KEVIN'S SNACKS", '#241008', '#ffb07a'), color: 0x9a9a9a }));
    sign.position.set(0, 2.48, H + 0.01);
    g.add(door, sign);
    group.add(g);
    return door;
  });
  return { group, doors };
}
