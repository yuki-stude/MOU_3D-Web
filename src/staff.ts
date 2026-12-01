import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { toonMat } from "./toon";

const M = toonMat;

// カウンターの中に立つ店員（男性）。プレイヤーと同じアニメ調の簡易モデル。
// 足元が原点、+z が正面。白シャツ＋お店の紺色エプロン。
export function makeStaff(): THREE.Group {
  const g = new THREE.Group();
  g.name = "mou-staff";
  g.userData.staff = true; // タップ判定で店員かどうかを見分ける目印

  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const skin = M(0xf0c29a);
  const shirt = M(0xf7f7f2);
  const apron = M(0x0b3a7d);
  const apronTie = M(0x082f68);
  const pants = M(0x3a3f4a);
  const shoe = M(0x3b2a22);
  const hair = M(0x2b2118);
  const eyeMat = M(0x1f1636);
  const mouthMat = M(0x9a4a5a);
  const gold = M(0xf4c45f);

  // 脚・靴
  for (const sx of [-1, 1]) {
    mesh(new THREE.CapsuleGeometry(0.13, 0.5, 6, 14), pants, g, sx * 0.14, 0.46, 0);
    mesh(new RoundedBoxGeometry(0.2, 0.12, 0.34, 5, 0.05), shoe, g, sx * 0.14, 0.06, 0.05);
  }

  // 胴体（白シャツ）
  mesh(new RoundedBoxGeometry(0.6, 0.74, 0.36, 6, 0.14), shirt, g, 0, 1.2, 0);

  // エプロン（胸当て＋首ひも＋腰ひも＋金のロゴバッジ）
  mesh(new RoundedBoxGeometry(0.52, 0.86, 0.04, 4, 0.015), apron, g, 0, 1.0, 0.2);
  for (const sx of [-1, 1]) {
    const strap = mesh(new THREE.BoxGeometry(0.05, 0.2, 0.03), apronTie, g, sx * 0.19, 1.5, 0.17);
    strap.rotation.z = sx * 0.25;
  }
  mesh(new RoundedBoxGeometry(0.63, 0.06, 0.39, 3, 0.02), apronTie, g, 0, 1.0, 0);
  const badge = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20), gold, g, 0.13, 1.3, 0.226);
  badge.rotation.x = Math.PI / 2;

  // 首・頭
  mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.12, 16), skin, g, 0, 1.6, 0);
  mesh(new THREE.SphereGeometry(0.3, 24, 20), skin, g, 0, 1.88, 0);
  for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.06, 12, 10), skin, g, sx * 0.29, 1.87, 0);

  // 短髪
  mesh(new THREE.SphereGeometry(0.315, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.42), hair, g, 0, 1.9, 0);
  const hairBack = mesh(new THREE.SphereGeometry(0.29, 20, 16), hair, g, 0, 1.92, -0.07);
  hairBack.scale.set(1.04, 0.9, 0.86);

  // 顔（目・眉・口）
  for (const sx of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.04, 14, 12), eyeMat, g, sx * 0.11, 1.9, 0.265);
    eye.scale.set(1, 1.1, 0.55);
    const brow = mesh(new THREE.BoxGeometry(0.1, 0.024, 0.02), hair, g, sx * 0.11, 1.985, 0.272);
    brow.rotation.z = sx * -0.1;
  }
  const mouth = mesh(new THREE.TorusGeometry(0.055, 0.013, 8, 16, Math.PI), mouthMat, g, 0, 1.79, 0.27);
  mouth.rotation.z = Math.PI;

  // 腕（袖をまくった白シャツ）。少し前に出して、カウンター越しに接客している姿勢にする。
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.4, 1.5, 0);
    arm.rotation.x = -0.35;
    arm.rotation.z = sx * 0.08;
    g.add(arm);
    mesh(new THREE.CapsuleGeometry(0.105, 0.2, 6, 14), shirt, arm, 0, -0.17, 0);
    mesh(new THREE.CapsuleGeometry(0.09, 0.2, 6, 14), skin, arm, 0, -0.44, 0);
    mesh(new THREE.SphereGeometry(0.09, 14, 12), skin, arm, 0, -0.64, 0);
  }

  return g;
}
