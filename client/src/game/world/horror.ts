import * as THREE from 'three';
import { CAGES } from '../../../../shared/src/map';
import type { BoxPuzzle } from '../../../../shared/src/puzzles';
import type { Vec2 } from '../../../../shared/src/types';
import { boxFaceTexture, phantomTexture, signTexture } from './textures';

const lambert = (color: number, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });

export interface Phantom {
  root: THREE.Group;
  /** Put the face at `y`, turned to `yaw`. `light` 0..1 brightness, `reach` 0..1 arms forward. */
  pose(at: Vec2, y: number, yaw: number, light: number, reach: number): void;
}

/** Not the creature. Pale, silent, and gone when you look twice. Faces -z. */
export function createPhantom(): Phantom {
  const root = new THREE.Group();
  const geo = new THREE.PlaneGeometry(0.5, 0.66, 10, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / 0.25;
    const y = pos.getY(i) / 0.33;
    pos.setZ(i, 0.13 * Math.sqrt(Math.max(0, 1 - 0.8 * x * x - 0.5 * y * y)));
  }
  const skin = new THREE.MeshBasicMaterial({ map: phantomTexture(), transparent: true, alphaTest: 0.35 });
  const face = new THREE.Mesh(geo, skin);
  face.rotation.y = Math.PI;
  const black = new THREE.MeshBasicMaterial({ color: 0x030304 });
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), black);
  skull.scale.set(0.98, 1.3, 0.8);
  skull.position.z = 0.16;
  root.add(face, skull);
  // Hair and a ragged gown
  for (let i = 0; i < 16; i++) {
    const a = (i / 15) * Math.PI;
    const strand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.75 + (i % 3) * 0.16, 0.03), black);
    strand.position.set(Math.cos(a) * 0.26, -0.24, 0.03 + Math.sin(a) * 0.24);
    strand.rotation.z = Math.cos(a) * 0.1;
    root.add(strand);
  }
  const gown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.42, 1.5, 9), new THREE.MeshBasicMaterial({ color: 0x0b0b0d }));
  gown.position.set(0, -1.12, 0.14);
  root.add(gown);
  const bone = new THREE.MeshBasicMaterial({ color: 0x8d877c });
  const arms = [-1, 1].map((s) => {
    const arm = new THREE.Group();
    arm.position.set(s * 0.24, -0.5, 0.1);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.6, 6), bone);
    limb.position.y = -0.3;
    arm.add(limb);
    for (let i = -2; i <= 2; i++) {
      const finger = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.2, 5), bone);
      finger.position.set(i * 0.024, -0.68, 0);
      finger.rotation.set(Math.PI, 0, i * 0.12);
      arm.add(finger);
    }
    root.add(arm);
    return arm;
  });
  root.visible = false;
  return {
    root,
    pose(at, y, yaw, light, reach) {
      root.position.set(at.x, y, at.z);
      root.rotation.y = yaw;
      skin.color.setScalar(light);
      bone.color.setHex(0x8d877c).multiplyScalar(light);
      for (const [i, a] of arms.entries()) a.rotation.set(reach * 2.5, 0, (i ? 1 : -1) * 0.25 * reach);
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
