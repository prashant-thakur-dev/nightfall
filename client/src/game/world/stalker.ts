import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { badgeTexture, skinTexture } from './textures';
import { createPlunger, type MonsterModel } from './models';

/** Smooth limb hanging down from its origin: `radii` run from top to bottom. */
function limb(length: number, radii: number[], sides = 12): THREE.BufferGeometry {
  const pts = radii.map((r, i) => new THREE.Vector2(r, (-length * i) / (radii.length - 1)));
  // A closed, rounded cap at both ends hides the joints.
  const top = radii[0];
  const end = radii[radii.length - 1];
  const outline = [new THREE.Vector2(0.0001, top * 0.8), new THREE.Vector2(top * 0.75, top * 0.5), ...pts,
    new THREE.Vector2(end * 0.7, -length - end * 0.5), new THREE.Vector2(0.0001, -length - end * 0.8)];
  const curve = new THREE.SplineCurve(outline);
  const smooth = curve.getPoints(outline.length * 3).map((p) => new THREE.Vector2(Math.max(0.0001, p.x), p.y));
  // Lathe profiles must run upwards for outward normals.
  return new THREE.LatheGeometry(smooth.reverse(), sides);
}

function hand(side: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const palm = new THREE.SphereGeometry(0.055, 10, 8);
  palm.scale(0.8, 1.3, 0.45).translate(0, -0.05, 0);
  parts.push(palm);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.024;
    const long = [0.24, 0.29, 0.28, 0.22][i];
    const bend = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, -0.09, 0), new THREE.Vector3(x * 1.7, -0.09 - long * 0.42, 0.02),
      new THREE.Vector3(x * 2.1, -0.09 - long * 0.78, -0.012), new THREE.Vector3(x * 2.1, -0.09 - long, -0.055),
    ]);
    const finger = new THREE.TubeGeometry(bend, 9, 0.0105, 6);
    taper(finger, 9, 6);
    parts.push(finger);
  }
  const thumb = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-side * 0.035, -0.03, 0), new THREE.Vector3(-side * 0.085, -0.1, -0.03), new THREE.Vector3(-side * 0.085, -0.19, -0.065),
  ]), 9, 0.012, 6);
  taper(thumb, 9, 6);
  parts.push(thumb);
  return mergeGeometries(parts)!;
}
/** Knuckles, then a point. */
function taper(g: THREE.TubeGeometry, segments: number, sides: number): void {
  const p = g.attributes.position;
  const path = g.parameters.path as THREE.Curve<THREE.Vector3>;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const c = path.getPointAt(t);
    const k = (1.1 - t * 0.9) * (1 + 0.28 * Math.max(0, Math.cos((t - 0.42) * 14)));
    for (let j = 0; j <= sides; j++) {
      const n = i * (sides + 1) + j;
      p.setXYZ(n, c.x + (p.getX(n) - c.x) * k, c.y + (p.getY(n) - c.y) * k, c.z + (p.getZ(n) - c.z) * k);
    }
  }
}

/** Painted-in shadow: no extra lights, no extra draw calls. `tone` is 0 (black) to 1. */
function shade(g: THREE.BufferGeometry, tone: (x: number, y: number, z: number, i: number) => number): THREE.BufferGeometry {
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, tone(p.getX(i), p.getY(i), p.getZ(i), i)));
    // Shadows on dead skin go to bruise, not to grey.
    c.set([t, t ** 1.2, t ** 1.12], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

function torso(): THREE.BufferGeometry {
  // Pelvis, a waist that is far too narrow, ribcage, shoulders.
  const profile = [[0.0001, -0.16], [0.1, -0.13], [0.14, -0.04], [0.105, 0.1], [0.088, 0.2], [0.12, 0.31], [0.165, 0.43], [0.185, 0.56], [0.17, 0.66], [0.1, 0.73], [0.05, 0.77], [0.0001, 0.78]];
  const curve = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.LatheGeometry(curve.getPoints(60).map((p) => new THREE.Vector2(Math.max(0.0001, p.x), p.y)), 40);
  const p = g.attributes.position;
  const dark: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(x, -z);
    const front = Math.cos(a);
    let k = 1;
    if (y > 0.27 && y < 0.62) {
      // Ribs: ridges that slope down from the spine and fade at the breastbone.
      const fade = Math.sin(((y - 0.27) / 0.35) * Math.PI) * Math.min(1, Math.abs(Math.sin(a)) * 1.6);
      const ridge = Math.sin((y - Math.abs(a) * 0.035) * 82);
      k += 0.085 * fade * ridge;
      dark[i] = fade * (0.5 - 0.5 * ridge) * 0.75;
    } else dark[i] = 0;
    // Sunken belly, and the hollow over the breastbone
    if (front > 0) dark[i] += 0.5 * front * Math.exp(-(((y - 0.2) / 0.09) ** 2)) + 0.45 * front ** 6 * Math.exp(-(((y - 0.68) / 0.05) ** 2));
    // Spine, and a stomach pulled in under the ribs
    if (front < -0.9) k += 0.07 * (0.5 + 0.5 * Math.sin(y * 75));
    if (y > 0.05 && y < 0.3 && front > 0) k -= 0.2 * front * Math.sin(((y - 0.05) / 0.25) * Math.PI);
    p.setXYZ(i, x * k * 1.12, y, z * k * 0.72);
  }
  g.computeVertexNormals();
  return shade(g, (_x, _y, _z, i) => 1 - dark[i]);
}

/** An egg with the memory of a face: brow, hollows, a jaw, and nothing else. */
function head(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.15, 48, 40);
  const p = g.attributes.position;
  const dark: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i).divideScalar(0.15);
    const down = Math.max(0, -v.y);
    // Skull, cheekbones, then a long jaw
    const x = v.x * (0.88 - 0.3 * down ** 2.2 + 0.07 * Math.exp(-(((v.y + 0.2) / 0.16) ** 2)));
    let z = v.z * (1.02 - 0.22 * down) - 0.1 * down;
    const y = v.y * 1.36;
    if (v.z < 0) {
      const hollow = (cx: number, cy: number, rx: number, ry: number) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
      const eyes = hollow(0.32, 0.12, 0.2, 0.17) + hollow(-0.32, 0.12, 0.2, 0.17);
      const cheeks = hollow(0.42, -0.5, 0.14, 0.26) + hollow(-0.42, -0.5, 0.14, 0.26);
      const mouth = hollow(0, -0.66, 0.24, 0.075);
      z += 0.2 * eyes + 0.09 * cheeks;
      dark[i] = eyes * 0.88 + cheeks * 0.5 + mouth * 0.3;
      z -= 0.1 * hollow(0, -0.14, 0.1, 0.24);
      z += 0.06 * mouth;
      z -= 0.08 * hollow(0, 0.4, 0.5, 0.12);
    } else dark[i] = 0;
    p.setXYZ(i, x * 0.15, y * 0.15, z * 0.15);
  }
  g.computeVertexNormals();
  return shade(g, (_x, _y, _z, i) => 1 - dark[i]);
}

/**
 * The Faceless Stalker, after the owner's concept sheet: about 2.7 m, long arms, no face.
 * HR still issued it a badge. Faces -z.
 */
export function createStalker(): MonsterModel {
  const root = new THREE.Group();
  const skin = new THREE.MeshLambertMaterial({ map: skinTexture(), vertexColors: true });
  const mesh = (geo: THREE.BufferGeometry, to: THREE.Object3D, x = 0, y = 0, z = 0) => {
    if (!geo.attributes.color) shade(geo, () => 1);
    const m = new THREE.Mesh(geo, skin);
    m.position.set(x, y, z);
    m.castShadow = true;
    to.add(m);
    return m;
  };
  const joint = (to: THREE.Object3D, x: number, y: number, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    to.add(g);
    return g;
  };

  const THIGH = 0.68;
  const SHIN = 0.68;
  const hips = joint(root, 0, 1.38);
  const chest = joint(hips, 0, 0);
  mesh(torso(), chest);
  for (const s of [-1, 1]) {
    // Collarbones and shoulder blades, sharp enough to throw shadows
    const collar = mesh(limb(0.2, [0.018, 0.022, 0.03], 8), chest, s * 0.03, 0.7, -0.075);
    collar.rotation.z = s * 1.42;
    const blade = mesh(new THREE.SphereGeometry(0.075, 10, 8), chest, s * 0.1, 0.56, 0.095);
    blade.scale.set(0.8, 1.3, 0.45);
  }
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.094), new THREE.MeshLambertMaterial({ map: badgeTexture(), color: 0x9a9a9a }));
  badge.position.set(-0.085, 0.53, -0.152);
  badge.rotation.set(-0.08, Math.PI + 0.3, 0.14);
  chest.add(badge);

  const neck = joint(chest, 0, 0.74, 0.01);
  mesh(shade(limb(0.22, [0.058, 0.05, 0.085], 14), (_x, y) => 0.45 + 2.6 * Math.max(0, -y)), neck, 0, 0.19, 0.012);
  for (const s of [-1, 1]) mesh(limb(0.23, [0.014, 0.018, 0.012], 7), neck, s * 0.05, 0.2, -0.012).rotation.set(0.16, 0, -s * 0.14);
  const skull = joint(neck, 0, 0.31, -0.035);
  mesh(head(), skull);

  const legs = [-1, 1].map((s) => {
    const upper = joint(hips, s * 0.095, -0.05);
    mesh(limb(THIGH, [0.075, 0.082, 0.07, 0.055, 0.045, 0.05]), upper);
    const lower = joint(upper, 0, -THIGH);
    mesh(limb(SHIN, [0.05, 0.047, 0.058, 0.045, 0.031, 0.034]), lower);
    const foot = joint(lower, 0, -SHIN);
    const sole = mesh(limb(0.24, [0.036, 0.042, 0.046, 0.03], 10), foot, 0, 0.002, 0.03);
    sole.rotation.x = Math.PI / 2 - 0.12;
    sole.scale.set(1, 1, 0.62);
    for (let i = -2; i <= 2; i++) {
      const toe = mesh(limb(0.055, [0.012, 0.012, 0.007], 6), foot, i * 0.019, -0.022, -0.2 + Math.abs(i) * 0.012);
      toe.rotation.x = Math.PI / 2 - 0.2;
    }
    return { upper, lower, foot };
  });
  const arms = [-1, 1].map((s) => {
    const upper = joint(chest, s * 0.225, 0.66);
    mesh(limb(0.58, [0.052, 0.048, 0.04, 0.034, 0.036]), upper);
    const lower = joint(upper, 0, -0.58);
    mesh(limb(0.6, [0.037, 0.043, 0.036, 0.024, 0.021]), lower);
    const wrist = joint(lower, 0, -0.6);
    // Fingers go black towards the tips.
    mesh(shade(hand(s), (_x, y) => 1 + (y + 0.06) * 3.6), wrist);
    return { upper, lower, wrist };
  });

  const plunger = createPlunger();
  plunger.position.set(0, -0.01, -0.14);
  plunger.rotation.x = -Math.PI / 2;
  plunger.scale.setScalar(1.25);
  plunger.visible = false;
  skull.add(plunger);
  const stars = new THREE.Group();
  stars.position.y = 0.34;
  const gold = new THREE.MeshBasicMaterial({ color: 0xffd94a });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), gold);
    star.position.set(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28);
    stars.add(star);
  }
  skull.add(stars);

  const ease = (from: number, to: number, dt: number, rate: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
  let time = 0;
  let phase = 0;
  let run = 0;
  let move = 0;
  let strike = 0;
  let grab = 0;
  let daze = 0;
  let tilt = 0;
  let twitch = 0;
  let twitchIn = 2;

  return {
    root,
    head: (out) => skull.getWorldPosition(out),
    animate(dt, s) {
      time += dt;
      move = ease(move, Math.min(1, s.speed / 1.6), dt, 7);
      run = ease(run, s.chasing ? 1 : 0, dt, 5);
      strike = ease(strike, s.windup ? 1 : 0, dt, s.windup ? 13 : 5);
      grab = ease(grab, s.grabbing ? 1 : 0, dt, 14);
      daze = ease(daze, s.stunned ? 1 : 0, dt, s.stunned ? 16 : 4);
      tilt = ease(tilt, s.confused ? 0.8 : 0, dt, 3);
      // Long legs, slow cadence: stride length follows speed so the feet do not skate.
      phase += (s.speed * dt * Math.PI) / (1.05 + run * 0.85);
      twitchIn -= dt;
      if (twitchIn <= 0) {
        twitchIn = 1.5 + Math.random() * 4;
        twitch = (Math.random() - 0.5) * 1.1;
      }
      twitch *= Math.exp(-9 * dt);

      const swing = move * (0.42 + run * 0.42);
      // With you in its hands it folds down until the blank face is level with yours.
      const crouch = (0.12 + run * 0.3 + strike * 0.18) * (1 - grab) + grab * 1.02;
      let lift = 0;
      legs.forEach((l, i) => {
        const a = phase + i * Math.PI;
        const thigh = Math.sin(a) * swing + crouch;
        // The knee folds while the leg travels forward, and stays nearly straight under load.
        const knee = -(crouch * 1.7 + Math.max(0, Math.cos(a)) * move * (0.75 + run * 0.6));
        l.upper.rotation.x = thigh;
        l.lower.rotation.x = knee;
        l.foot.rotation.x = -(thigh + knee) * 0.85;
        lift = Math.max(lift, Math.cos(thigh) * THIGH + Math.cos(thigh + knee) * SHIN);
      });
      // Hips ride on whichever leg reaches lowest, so a foot is always on the floor.
      hips.position.y = lift + 0.09;
      hips.rotation.y = Math.sin(phase) * 0.12 * move;
      const breathe = Math.sin(time * 1.3);
      chest.rotation.set(-(0.26 + run * 0.42 + strike * 0.12) * (1 - daze) + daze * 0.2, -Math.sin(phase) * 0.2 * move, Math.sin(time * 3.1) * 0.13 * daze);
      chest.scale.set(1 + breathe * 0.012, 1, 1 + breathe * 0.025);
      neck.rotation.x = (0.2 + run * 0.34 + strike * 0.1) * (1 - daze) - daze * 0.3;
      neck.rotation.z = Math.sin(time * 4.3) * 0.3 * daze;
      skull.rotation.set(0, twitch * 0.5, tilt + twitch);

      arms.forEach((a, i) => {
        const side = i ? 1 : -1;
        const pump = Math.sin(phase + (i + 1) * Math.PI) * swing * 0.7;
        const reaching = strike * (i ? 1.75 : 1.35) + run * 0.55 * (1 - strike);
        a.upper.rotation.x = (0.24 + pump + reaching) * (1 - daze) + daze * (s.plungered ? 1.75 : 0.1);
        a.upper.rotation.z = side * (0.1 + 0.05 * Math.sin(time * 0.9 + i) + strike * 0.22);
        a.lower.rotation.x = 0.28 + run * 0.4 - strike * 0.12 + daze * (s.plungered ? 1.7 : 0);
        a.wrist.rotation.x = -0.1 + strike * 0.7 + Math.sin(time * 2.1 + i * 2) * 0.09;
      });

      stars.visible = s.stunned;
      stars.rotation.y = time * 5;
      plunger.visible = s.plungered;
      plunger.rotation.z = Math.sin(time * 9) * 0.1 * daze;
      // The only sign of temper it has: the skin darkens and flushes.
      skin.color.setRGB(0.25, 0.25 - run * 0.045, 0.27 - run * 0.05);
    },
  };
}
