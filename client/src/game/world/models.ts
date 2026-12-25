import * as THREE from 'three';
import type { PickupId } from '../../../../shared/src/types';
import { mapTexture } from './textures';

const mat = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

function mesh(geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** Faces -z. Its expression is the curse. */
export function createDuck(): THREE.Group {
  const g = new THREE.Group();
  const yellow = mat(0xffc81e, { emissive: 0x4a3200 });
  const orange = mat(0xff6a13, { emissive: 0x3a1200 });
  const body = mesh(new THREE.SphereGeometry(0.15, 10, 8), yellow, 0, 0.02, 0.02);
  body.scale.set(1, 0.78, 1.25);
  const tail = mesh(new THREE.ConeGeometry(0.06, 0.13, 6), yellow, 0, 0.09, 0.19);
  tail.rotation.x = 0.7;
  const head = mesh(new THREE.SphereGeometry(0.095, 10, 8), yellow, 0, 0.18, -0.1);
  const beak = mesh(new THREE.BoxGeometry(0.09, 0.03, 0.085), orange, 0, 0.165, -0.21);
  g.add(body, tail, head, beak);
  const eye = new THREE.MeshBasicMaterial({ color: 0xff1a0a });
  const dark = mat(0x1a0f05);
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.SphereGeometry(0.018, 6, 5), eye, s * 0.045, 0.205, -0.178));
    const brow = mesh(new THREE.BoxGeometry(0.055, 0.014, 0.02), dark, s * 0.046, 0.236, -0.176);
    brow.rotation.z = s * 0.5;
    g.add(brow);
  }
  return g;
}

export function createNoodles(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.115, 0.08, 0.2, 12), mat(0xe9e2d0, { emissive: 0x2a2318 }), 0, 0.1, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.108, 0.096, 0.07, 12), mat(0xc4291c, { emissive: 0x3a0804 }), 0, 0.105, 0));
  const noodle = mat(0xf2c84b, { emissive: 0x4a3205 });
  for (let i = 0; i < 4; i++) {
    const loop = mesh(new THREE.TorusGeometry(0.035 + i * 0.013, 0.012, 5, 10), noodle, Math.sin(i * 2) * 0.03, 0.205, Math.cos(i * 2) * 0.03);
    loop.rotation.set(1.2 + i * 0.25, i, 0);
    g.add(loop);
  }
  const fork = mesh(new THREE.BoxGeometry(0.014, 0.24, 0.014), mat(0xf4f4f4, { emissive: 0x333333 }), 0.05, 0.27, 0);
  fork.rotation.z = -0.35;
  g.add(fork);
  return g;
}

/** Stick up, cup down: origin at the grip. */
export function createPlunger(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.5, 8), mat(0xc08a4a, { emissive: 0x2a1a08 }), 0, 0.3, 0));
  const rubber = mat(0xc8341f, { emissive: 0x3a0a04, side: THREE.DoubleSide });
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.1, 0.1, 12, 1, true), rubber, 0, 0.05, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.04, 12), rubber, 0, 0.11, 0));
  return g;
}

function createBat(): THREE.Group {
  const g = new THREE.Group();
  const metal = mat(0xb9c4cc, { emissive: 0x20262a });
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.022, 0.5, 10), metal, 0, 0.42, 0));
  g.add(mesh(new THREE.SphereGeometry(0.045, 10, 6), metal, 0, 0.67, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 8), mat(0x22262a, { emissive: 0x0a0a0a }), 0, 0.1, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 8), mat(0x22262a), 0, 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.0445, 0.038, 0.1, 10), mat(0xe2a21e, { emissive: 0x3a2404 }), 0, 0.5, 0));
  return g;
}

/** Barrel points down -z. */
function createStapler(): THREE.Group {
  const g = new THREE.Group();
  const orange = mat(0xe0761a, { emissive: 0x3a1a02 });
  const dark = mat(0x2a2e32, { emissive: 0x08090a });
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.09, 0.26), orange, 0, 0.16, -0.02));
  const grip = mesh(new THREE.BoxGeometry(0.055, 0.17, 0.07), dark, 0, 0.05, 0.05);
  grip.rotation.x = 0.25;
  g.add(grip, mesh(new THREE.BoxGeometry(0.05, 0.05, 0.08), mat(0x99a3a8), 0, 0.17, -0.18));
  const magazine = mesh(new THREE.BoxGeometry(0.035, 0.14, 0.05), mat(0x99a3a8), 0, 0.08, -0.1);
  magazine.rotation.x = -0.3;
  g.add(magazine);
  return g;
}

function createFuse(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10), new THREE.MeshBasicMaterial({ color: 0xffd98a }), 0, 0.16, 0));
  for (const y of [0.05, 0.27]) g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10), mat(0xb87a3a, { emissive: 0x2a1604 }), 0, y, 0));
  return g;
}

function createMap(): THREE.Group {
  const g = new THREE.Group();
  const paper = mesh(new THREE.BoxGeometry(0.42, 0.015, 0.3), new THREE.MeshLambertMaterial({ map: mapTexture(), emissive: 0x3a3626 }), 0, 0.16, 0);
  paper.rotation.x = 0.7;
  g.add(paper);
  return g;
}

export function createItem(item: PickupId): THREE.Group {
  switch (item) {
    case 'duck': return createDuck();
    case 'noodles': return createNoodles();
    case 'plunger': return createPlunger();
    case 'bat': return createBat();
    case 'stapler': return createStapler();
    case 'fuse': return createFuse();
    case 'map': return createMap();
  }
}

export function createPowerCell(): THREE.Group {
  const g = new THREE.Group();
  const steel = mat(0x59646a);
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 10), new THREE.MeshBasicMaterial({ color: 0x55f3ff })));
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 10), steel, 0, 0.18, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 10), steel, 0, -0.18, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    g.add(mesh(new THREE.BoxGeometry(0.025, 0.34, 0.025), steel, Math.cos(a) * 0.135, 0, Math.sin(a) * 0.135));
  }
  return g;
}

export function createFlashlight(): THREE.Group {
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.2, 10), mat(0x23282b));
  const head = mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.06, 10), mat(0x3b4347), 0, 0.12, 0);
  const lens = mesh(new THREE.CircleGeometry(0.031, 12), new THREE.MeshBasicMaterial({ color: 0xfff3cf }), 0, 0.152, 0);
  lens.rotation.x = -Math.PI / 2;
  lens.name = 'lens';
  const hand = mesh(new THREE.BoxGeometry(0.06, 0.1, 0.07), mat(0x2f3d2f), 0, -0.02, 0.01);
  g.add(body, head, lens, hand);
  g.rotation.x = -Math.PI / 2;
  const root = new THREE.Group();
  root.add(g);
  root.traverse((o) => { o.castShadow = false; });
  return root;
}

export interface MonsterModel {
  root: THREE.Group;
  /** World position of the head, for the camera when it has you. */
  head(out: THREE.Vector3): THREE.Vector3;
  animate(dt: number, s: MonsterPose): void;
}
export interface MonsterPose {
  speed: number;
  chasing: boolean;
  confused: boolean;
  windup: boolean;
  awareness: number;
  stunned: boolean;
  plungered: boolean;
  /** Holding the player: face to face. */
  grabbing: boolean;
}
