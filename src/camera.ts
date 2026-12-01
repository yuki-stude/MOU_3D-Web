import * as THREE from "three";
import { InputState } from "./input";
import { Player } from "./player";

const DIST = 4.4;

export interface CameraRig {
  update(camera: THREE.PerspectiveCamera, player: Player, input: InputState): void;
}

// 三人称の追従カメラ。キャラの背後に回り込み、壁があれば自動的に寄る。
export function createCameraRig(solids: THREE.Object3D[]): CameraRig {
  const target = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  ray.near = 0.1;

  return {
    update(camera, player, input) {
      const { yaw, pitch } = input;
      const pos = player.group.position;

      target.set(pos.x, 1.5, pos.z);
      const cp = Math.cos(pitch);
      desired.set(
        target.x + Math.sin(yaw) * cp * DIST,
        target.y + Math.sin(pitch) * DIST + 0.2,
        target.z + Math.cos(yaw) * cp * DIST,
      );

      dir.subVectors(desired, target);
      const dl = dir.length();
      dir.normalize();

      // 壁にカメラが埋まらないようレイで手前に寄せる。
      ray.set(target, dir);
      const inter = ray.intersectObjects(solids, false);
      let cd = dl;
      if (inter.length && inter[0].distance < dl) {
        cd = Math.max(0.8, inter[0].distance * 0.85);
      }

      camera.position.set(
        target.x + dir.x * cd,
        Math.max(0.5, target.y + dir.y * cd),
        target.z + dir.z * cd,
      );
      camera.lookAt(target.x, 1.25, target.z);
    },
  };
}
