import * as THREE from 'three';
import {
  CELL, COLS, CONSOLE_POS, DOOR_SIGNS, EXIT_DOOR, GAGS, PROP_LIST, ROWS, SHUTTERS, WALL_HEIGHT, cellCenter, roomAt,
  tileAt, type Prop,
} from '../../../../shared/src/map';
import type { RoomId } from '../../../../shared/src/types';
import { createCages } from './horror';
import * as tex from './textures';

export interface Fixture {
  light: THREE.PointLight;
  bulb: THREE.MeshBasicMaterial;
  emergency: boolean;
  base: number;
  seed: number;
}

export interface WorldView {
  group: THREE.Group;
  fixtures: Fixture[];
  exitDoor: THREE.Mesh;
  exitLamp: THREE.MeshBasicMaterial;
  consoleScreen: THREE.MeshBasicMaterial;
  breakerLamp: THREE.MeshBasicMaterial;
  fuseLamp: THREE.MeshBasicMaterial;
  fuse: THREE.Object3D;
  vending: THREE.Object3D;
  cageDoors: THREE.Group[];
}

/** Subtle floor tint per room, so players learn where they are. */
const FLOOR_TINT: Record<RoomId, number> = {
  entry: 0x8d9a9c, corridorN: 0x7f8584, corridorS: 0x7f8584, hall: 0x8c8a80, storage: 0x94805f,
  lab: 0x8fb0ad, power: 0xa58a4e, break: 0x9a6a58, signal: 0x6b86a8, airlock: 0x79a183,
};

const lambert = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, ...extra });

export function buildWorld(closedShutter: number): WorldView {
  const group = new THREE.Group();
  const m4 = new THREE.Matrix4();
  const tint = new THREE.Color();

  const walls: [number, number][] = [];
  const floors: [number, number][] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (tileAt(r, c) !== '#') {
        floors.push([r, c]);
        continue;
      }
      let visible = false;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) visible ||= tileAt(r + dr, c + dc) !== '#';
      if (visible) walls.push([r, c]);
    }
  }

  const wallMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(CELL, WALL_HEIGHT, CELL), new THREE.MeshLambertMaterial({ map: tex.wallTexture() }), walls.length,
  );
  walls.forEach(([r, c], i) => {
    const p = cellCenter(r, c);
    wallMesh.setMatrixAt(i, m4.makeTranslation(p.x, WALL_HEIGHT / 2, p.z));
  });
  wallMesh.castShadow = wallMesh.receiveShadow = true;

  const floorGeo = new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2);
  const floorMesh = new THREE.InstancedMesh(floorGeo, new THREE.MeshLambertMaterial({ map: tex.floorTexture() }), floors.length);
  const ceilMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(CELL, CELL).rotateX(Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: tex.ceilingTexture() }), floors.length,
  );
  floors.forEach(([r, c], i) => {
    const p = cellCenter(r, c);
    floorMesh.setMatrixAt(i, m4.makeTranslation(p.x, 0, p.z));
    floorMesh.setColorAt(i, tint.setHex(FLOOR_TINT[roomAt(p)]));
    ceilMesh.setMatrixAt(i, m4.makeTranslation(p.x, WALL_HEIGHT, p.z));
  });
  floorMesh.receiveShadow = true;
  group.add(wallMesh, floorMesh, ceilMesh);

  const box = (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    return o;
  };

  // ---- shared prop materials
  const steel = lambert(0x5d676b);
  const darkSteel = lambert(0x33393d);
  const wood = lambert(0x6d5235);
  const crate = lambert(0x7a6238);
  const white = lambert(0xa9b0ad);
  const lockerMat = lambert(0x3f6266);
  const generator = lambert(0x8a7326);
  const rust = lambert(0x6e3d24);
  const consoleScreen = new THREE.MeshBasicMaterial({ map: tex.screenTexture(3, '#4be3c1'), color: 0x222222 });
  const serverLed = new THREE.MeshBasicMaterial({ color: 0x2bd0a0 });
  const breakerLamp = new THREE.MeshBasicMaterial({ color: 0xff3a20 });
  const fuseLamp = new THREE.MeshBasicMaterial({ color: 0xff3a20 });
  let fuse: THREE.Object3D = group;
  let vending: THREE.Object3D = group;

  const buildProp = (p: Prop) => {
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    const { w, d, h } = p;
    const add = (...o: THREE.Object3D[]) => g.add(...o);
    switch (p.kind) {
      case 'S':
        for (const y of [0.15, 0.8, 1.45, 2.15]) add(box(w, 0.06, d, steel, 0, y, 0));
        for (const s of [-1, 1]) add(box(0.06, h, d, darkSteel, (s * w) / 2, h / 2, 0));
        add(box(0.5, 0.4, 0.5, crate, -0.45, 0.38, 0), box(0.6, 0.45, 0.5, rust, 0.35, 1.06, 0));
        add(box(0.4, 0.4, 0.5, crate, -0.4, 1.68, 0), box(w, h, 0.03, darkSteel, 0, h / 2, -d / 2));
        break;
      case 'c':
        add(box(w, h, d, crate, 0, h / 2, 0));
        for (const y of [0.08, h - 0.08]) add(box(w + 0.05, 0.12, d + 0.05, wood, 0, y, 0));
        break;
      case 't':
      case 'w':
        add(box(w, 0.08, d, p.kind === 't' ? steel : wood, 0, h - 0.04, 0));
        if (p.kind === 'w') add(box(w - 0.1, h - 0.08, d - 0.1, white, 0, h / 2 - 0.04, 0));
        else for (const s of [-1, 1]) add(box(0.08, h, d - 0.1, darkSteel, s * (w / 2 - 0.12), h / 2, 0));
        break;
      case 'k':
        add(box(w, h, d, white, 0, h / 2, 0), box(0.03, h - 0.2, 0.03, darkSteel, 0, h / 2, d / 2));
        break;
      case 'G': {
        add(box(w, 0.25, d, darkSteel, 0, 0.12, 0), box(w - 0.1, 1.1, d - 0.15, generator, 0, 0.8, 0));
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, w - 0.3, 12), steel);
        drum.rotation.z = Math.PI / 2;
        drum.position.y = 1.4;
        drum.castShadow = true;
        add(drum);
        break;
      }
      case 's':
        add(box(w, h, d, darkSteel, 0, h / 2, 0));
        for (let i = 0; i < 5; i++) {
          for (const s of [-1, 1]) {
            const led = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.03), serverLed);
            led.position.set((s * w) / 2 + s * 0.005, 0.5 + i * 0.32, 0.3);
            led.rotation.y = (s * Math.PI) / 2;
            add(led);
          }
        }
        break;
      case 'P':
        add(box(w, h, d, steel, 0, h / 2, 0), box(w + 0.1, 0.35, d + 0.1, generator, 0, 0.18, 0));
        break;
      case 'L':
        add(box(w, h, d, lockerMat, 0, h / 2, 0), box(0.02, h - 0.1, 0.02, darkSteel, 0, h / 2, d / 2));
        for (const y of [1.55, 1.65, 1.75]) for (const s of [-1, 1]) add(box(0.28, 0.025, 0.02, darkSteel, s * 0.23, y, d / 2));
        add(box(0.04, 0.16, 0.04, white, 0.08, 1.1, d / 2 + 0.01));
        break;
      case 'V': {
        add(box(w, h, d, rust, 0, h / 2, 0));
        const front = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshLambertMaterial({ map: tex.vendingTexture(), emissive: 0x332a22 }),
        );
        front.position.set(0, h / 2, d / 2 + 0.006);
        add(front);
        vending = g;
        break;
      }
      case 'f':
        add(box(w, h, d, white, 0, h / 2, 0), box(w, 0.02, 0.02, darkSteel, 0, 1.2, d / 2), box(0.04, 0.3, 0.04, darkSteel, 0.35, 0.95, d / 2 + 0.01));
        break;
      case 'B': {
        add(box(w, h - 0.4, d, darkSteel, 0, h / 2 + 0.1, 0));
        for (let i = 0; i < 3; i++) add(box(0.06, 0.34, 0.16, steel, w / 2, 1.25, -0.4 + i * 0.4));
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), breakerLamp);
        lamp.position.set(w / 2, 1.8, 0);
        add(lamp);
        break;
      }
      case 'U': {
        // Open fuse box: two fuses in place, one gap
        add(box(0.12, 1.1, d, generator, 0.09, 1.4, 0), box(0.02, 0.95, d - 0.14, darkSteel, 0.02, 1.4, 0));
        const glow = new THREE.MeshBasicMaterial({ color: 0xffd98a });
        for (let i = 0; i < 3; i++) {
          const f = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 8), glow);
          f.position.set(-0.02, 1.4, -0.24 + i * 0.24);
          add(f);
          if (i === 1) fuse = f;
        }
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), fuseLamp);
        lamp.position.set(-0.02, 1.8, 0);
        add(lamp);
        const label = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), new THREE.MeshBasicMaterial({ map: tex.signTexture('LIGHTS', '#2a2408', '#ffd35a') }));
        label.rotation.y = -Math.PI / 2;
        label.position.set(0.02, 2.12, 0);
        add(label);
        break;
      }
      case 'C': {
        add(box(w, 0.95, d, darkSteel, 0, 0.475, 0), box(0.2, 1, d, steel, w / 2 - 0.1, 1.35, 0));
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.25, 0.75), consoleScreen);
        screen.rotation.y = -Math.PI / 2;
        screen.position.set(w / 2 - 0.21, 1.4, 0);
        add(screen);
        break;
      }
    }
    group.add(g);
  };
  PROP_LIST.forEach(buildProp);

  // ---- doorways: lintel plus a sign on the readable side
  for (const s of DOOR_SIGNS) {
    const p = cellCenter(s.r, s.c);
    const alongX = s.face === 'N' || s.face === 'S';
    group.add(box(alongX ? CELL : 0.5, 0.55, alongX ? 0.5 : CELL, steel, p.x, WALL_HEIGHT - 0.275, p.z));
    const isExit = s.label === 'EXIT';
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.42),
      new THREE.MeshBasicMaterial({
        map: tex.signTexture(s.label, isExit ? '#0c2a12' : undefined, isExit ? '#8cf79a' : undefined), color: 0xb5b5b5,
      }),
    );
    const n = { N: [0, -1, Math.PI], S: [0, 1, 0], E: [1, 0, Math.PI / 2], W: [-1, 0, -Math.PI / 2] }[s.face];
    sign.position.set(p.x + n[0] * 0.27, WALL_HEIGHT - 0.27, p.z + n[1] * 0.27);
    sign.rotation.y = n[2];
    group.add(sign);
  }

  // ---- shutter, exit door and extraction pad
  const hazard = new THREE.MeshLambertMaterial({ map: tex.hazardTexture() });
  const sh = cellCenter(SHUTTERS[closedShutter].r, SHUTTERS[closedShutter].c);
  group.add(box(0.3, WALL_HEIGHT, CELL, hazard, sh.x, WALL_HEIGHT / 2, sh.z));
  const ex = cellCenter(EXIT_DOOR.r, EXIT_DOOR.c);
  const exitDoor = box(CELL, WALL_HEIGHT, 0.4, hazard, ex.x, WALL_HEIGHT / 2, ex.z);
  group.add(exitDoor);
  const exitLamp = new THREE.MeshBasicMaterial({ color: 0xff3018 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), exitLamp);
  lamp.position.set(ex.x + 0.85, 2.2, ex.z - 0.95);
  group.add(lamp);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.6), new THREE.MeshBasicMaterial({ color: 0x2f9a50, transparent: true, opacity: 0.35 }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(ex.x, 0.02, 34);
  group.add(pad);

  // ---- environmental jokes
  const flat = (map: THREE.Texture, w: number, h: number) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map, emissive: 0x1c1a16 }));
    return o;
  };
  for (const g of GAGS) {
    if (g.id === 'vending') continue;
    if (g.id === 'mug') {
      const mug = new THREE.Group();
      mug.position.set(g.x, 0.94, g.z);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.09, 10), lambert(0xe8e4d8, { emissive: 0x2c2a26 }));
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 5, 8), cup.material);
      handle.position.x = 0.05;
      mug.add(cup, handle);
      group.add(mug);
      continue;
    }
    const o = g.id === 'form'
      ? box(0.24, 0.3, 0.32, new THREE.MeshLambertMaterial({ map: tex.memoTexture() }), 0, 0, 0)
      : flat(g.id === 'poster' ? tex.posterTexture() : g.id === 'memo' ? tex.memoTexture() : tex.incidentsTexture(),
        g.id === 'memo' ? 0.5 : 0.95, g.id === 'memo' ? 0.66 : g.id === 'poster' ? 1.25 : 0.95);
    o.position.set(g.x + (g.id === 'form' ? 0 : -0.035), g.y, g.z);
    if (g.id !== 'form') o.rotation.y = Math.PI / 2;
    else group.add(box(0.4, 0.83, 0.4, wood, g.x, 0.415, g.z));
    group.add(o);
  }

  // ---- ceiling fixtures. The light count stays fixed: only intensity changes.
  const fixtures: Fixture[] = [];
  const addFixture = (r: number, c: number, emergency: boolean, base: number) => {
    const p = cellCenter(r, c);
    const light = new THREE.PointLight(emergency ? 0xff5a2a : 0xbfe4e0, 0, 13, 1.6);
    light.position.set(p.x, WALL_HEIGHT - 0.35, p.z);
    const bulb = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const tube = new THREE.Mesh(new THREE.BoxGeometry(emergency ? 0.3 : 1.2, 0.08, 0.2), bulb);
    tube.position.set(p.x, WALL_HEIGHT - 0.06, p.z);
    group.add(light, tube);
    fixtures.push({ light, bulb, emergency, base, seed: r * 31 + c * 7 });
  };
  addFixture(16, 11, false, 9);
  addFixture(6, 4, true, 7);
  addFixture(6, 20, true, 7);
  addFixture(13, 12, true, 7);
  addFixture(2, 4, false, 8);
  addFixture(2, 11, false, 9);
  addFixture(2, 20, false, 9);
  addFixture(9, 11, false, 10);
  addFixture(9, 4, false, 8);
  addFixture(10, 20, false, 8);

  const cages = createCages();
  group.add(cages.group);

  const consoleGlow = new THREE.PointLight(0x4be3c1, 1.6, 4, 1.8);
  consoleGlow.position.set(CONSOLE_POS.x - 0.3, 1.6, CONSOLE_POS.z);
  group.add(consoleGlow);

  return { group, fixtures, exitDoor, exitLamp, consoleScreen, breakerLamp, fuseLamp, fuse, vending, cageDoors: cages.doors };
}
