import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Collider } from "./world";
import { InputState } from "./input";
import { toonMat } from "./toon";

const M = toonMat;
const RAD = 0.45;

export const WALK_SPEED = 0.12;
export const RUN_SPEED = 0.22;

export interface PlayerOptions {
  walkSpeed?: number;
  runSpeed?: number;
}

export interface Player {
  group: THREE.Group;
  angle: number;
  started: boolean;
  update(input: InputState): void;
  // 位置と向き（angle: +z を 0 とする Y 軸回転）を指定して置き直す。
  placeAt(x: number, z: number, angle: number): void;
  setWalkSpeed(v: number): void;
  getWalkSpeed(): number;
}

export function createPlayer(
  scene: THREE.Scene,
  colliders: Collider[],
  opts: PlayerOptions = {},
): Player {
  let walkSpeed = opts.walkSpeed ?? WALK_SPEED;
  const runRatio = (opts.runSpeed ?? RUN_SPEED) / (opts.walkSpeed ?? WALK_SPEED);
  let runSpeed = walkSpeed * runRatio;

  const group = new THREE.Group();
  scene.add(group);

  const skin = M(0xf0c29a);
  const hand = M(0xe3a87a);
  const shirt = M(0x5a8ee6);
  const pants = M(0xd6c0ff);
  const hair = M(0x342645);
  const shoe = M(0x5a3a6f);
  const eyeMat = M(0x1f1636);
  const eyeSpark = M(0xfff8ff);
  const mouthMat = M(0xb05278);
  const blushMat = M(0xffa7c8);

  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  const torso = mesh(new RoundedBoxGeometry(0.62, 0.7, 0.38, 6, 0.16), shirt, group);
  torso.position.y = 1.16;

  const neck = mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.12, 16), skin, group);
  neck.position.y = 1.53;

  const head = mesh(new THREE.SphereGeometry(0.33, 24, 20), skin, group);
  head.position.y = 1.82;

  const eyeGeo = new THREE.SphereGeometry(0.052, 14, 12);
  for (const sx of [-1, 1]) {
    const eye = mesh(eyeGeo, eyeMat, group);
    eye.position.set(sx * 0.12, 1.85, 0.29);
    eye.scale.set(1.05, 1.12, 0.58);
    const shine = mesh(new THREE.SphereGeometry(0.018, 10, 8), eyeSpark, group);
    shine.position.set(sx * 0.103, 1.875, 0.318);
  }

  const mouth = mesh(new THREE.TorusGeometry(0.07, 0.016, 8, 18, Math.PI), mouthMat, group);
  mouth.position.set(0, 1.73, 0.29);
  mouth.rotation.z = Math.PI;

  const blushL = mesh(new THREE.SphereGeometry(0.04, 10, 8), blushMat, group);
  blushL.position.set(-0.16, 1.78, 0.25);
  const blushR = mesh(new THREE.SphereGeometry(0.04, 10, 8), blushMat, group);
  blushR.position.set(0.16, 1.78, 0.25);

  const hairCap = mesh(
    new THREE.SphereGeometry(0.335, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hair,
    group,
  );
  hairCap.position.y = 1.83;
  const hairBack = mesh(new THREE.SphereGeometry(0.27, 20, 16), hair, group);
  hairBack.position.set(0, 1.84, -0.1);
  hairBack.scale.set(1.03, 0.94, 0.88);
  const hairBang = mesh(new THREE.ConeGeometry(0.14, 0.28, 7), hair, group);
  hairBang.position.set(0.05, 2.08, 0.08);
  hairBang.rotation.z = -0.12;

  const makeLeg = (sx: number) => {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.16, 0.86, 0);
    const limb = mesh(new THREE.CapsuleGeometry(0.14, 0.5, 6, 14), pants, leg);
    limb.position.y = -0.4;
    const foot = mesh(new RoundedBoxGeometry(0.2, 0.13, 0.36, 5, 0.06), shoe, leg);
    foot.position.set(0, -0.74, 0.06);
    group.add(leg);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  const makeArm = (sx: number) => {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.42, 1.43, 0);
    const upper = mesh(new THREE.CapsuleGeometry(0.115, 0.2, 6, 14), shirt, arm);
    upper.position.y = -0.17;
    const fore = mesh(new THREE.CapsuleGeometry(0.105, 0.2, 6, 14), shirt, arm);
    fore.position.y = -0.44;
    const hnd = mesh(new THREE.SphereGeometry(0.1, 14, 12), hand, arm);
    hnd.position.y = -0.64;
    group.add(arm);
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  group.position.set(0, 0, 6);

  let charAngle = Math.PI;
  let walkPhase = 0;

  const overlaps = (c: Collider, x: number, z: number) =>
    x > c.minx - RAD && x < c.maxx + RAD && z > c.minz - RAD && z < c.maxz + RAD;

  const hitWall = (x: number, z: number) => {
    const { x: px, z: pz } = group.position;
    for (const c of colliders) {
      // 今の位置ですでに重なっているもの（開閉中のドアに挟まれた等）は無視して、抜け出せるようにする。
      if (overlaps(c, x, z) && !overlaps(c, px, pz)) return true;
    }
    return false;
  };

  const player: Player = {
    group,
    angle: charAngle,
    started: false,
    setWalkSpeed(v: number) {
      walkSpeed = v;
      runSpeed = v * runRatio;
    },
    getWalkSpeed() {
      return walkSpeed;
    },
    placeAt(x: number, z: number, angle: number) {
      group.position.set(x, 0, z);
      charAngle = angle;
      group.rotation.y = angle;
      player.angle = angle;
    },
    update(input: InputState) {
      const { keys, yaw, joyX, joyY } = input;

      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const rgtX = Math.cos(yaw);
      const rgtZ = -Math.sin(yaw);
      const mf = (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0) - joyY;
      const ms = (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0) + joyX;
      let mx = fwdX * mf + rgtX * ms;
      let mz = fwdZ * mf + rgtZ * ms;
      const ml = Math.hypot(mx, mz);

      if (ml > 0.001) {
        mx /= ml;
        mz /= ml;
        const speed = keys["shift"] ? runSpeed : walkSpeed;
        const nx = group.position.x + mx * speed;
        const nz = group.position.z + mz * speed;
        if (!hitWall(nx, group.position.z)) group.position.x = nx;
        if (!hitWall(group.position.x, nz)) group.position.z = nz;

        const tg = Math.atan2(mx, mz);
        let dd = tg - charAngle;
        while (dd > Math.PI) dd -= 2 * Math.PI;
        while (dd < -Math.PI) dd += 2 * Math.PI;
        charAngle += dd * 0.2;
        walkPhase += speed * 4.3;
        player.started = true;
      } else {
        walkPhase *= 0.8;
      }

      group.rotation.y = charAngle;
      player.angle = charAngle;

      const sw = Math.sin(walkPhase) * 0.5;
      legL.rotation.x = sw;
      legR.rotation.x = -sw;
      armL.rotation.x = -sw * 0.7;
      armR.rotation.x = sw * 0.7;
      group.position.y = Math.abs(Math.sin(walkPhase)) * 0.04;
    },
  };

  return player;
}
