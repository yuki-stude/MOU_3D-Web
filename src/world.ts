import * as THREE from "three";
import { PRODUCTS, CATEGORIES, Product } from "./products";
import { applyTexture, makeWallCanvas, makeWoodFloorCanvas, TEXTURE_SOURCES } from "./textures";
import { toonMat, noOutline } from "./toon";
import { makeStaff } from "./staff";

// 足元のAABB当たり判定（建物・什器・木など）。
export interface Collider {
  minx: number;
  maxx: number;
  minz: number;
  maxz: number;
}

// シーン上に配置された商品（座標とメッシュ参照つき）。
export interface ShowcaseItem {
  product: Product;
  x: number;
  z: number;
  mesh: THREE.Object3D; // pick対象（userData.product を持つ）
}

export interface World {
  // プレイヤーの移動制限に使う矩形コライダー。
  colliders: Collider[];
  // カメラのレイキャスト（壁でカメラを寄せる）に使う実体メッシュ。
  solids: THREE.Object3D[];
  // ショーケースの商品。
  items: ShowcaseItem[];
  // 店内判定に使う内側の矩形。
  bounds: Collider;
  // 商品ギャラリー判定に使う矩形。
  galleryBounds: Collider;
  // 手作りの建物（カフェのシェル）一式。
  placeholderBuilding: THREE.Group;
  // 手作りの屋外背景。
  exteriorFallback: THREE.Group;
  entranceDoor: EntranceDoor;
  // カウンターの中の店員（タップでメニューを開く）。
  staff: THREE.Object3D;
  // スタート地点（x, z）と、最初に向く地点（lookAtX, lookAtZ）。
  spawn: { x: number; z: number; lookAtX: number; lookAtZ: number };
}

export interface EntranceDoor {
  targets: THREE.Object3D[];
  panel: THREE.Object3D;
  // 0=閉 〜 1=全開。ドアの回転と当たり判定をまとめて更新する。
  setOpenAmount(t: number): void;
}

// アニメ調（セルシェーディング）マテリアル。rough/metal は互換のため受け取るが無視する。
const M = toonMat;

// 商品の簡易3Dモデル。カテゴリごとに形を変える。
function makeProductMesh(p: Product): THREE.Group {
  const g = new THREE.Group();
  const baseMat = M(p.base, 0.72);
  const topMat = M(p.top, 0.55);
  const add = (m: THREE.Mesh, y: number) => {
    m.position.y = y;
    m.castShadow = true;
    g.add(m);
  };

  switch (p.category) {
    case "cake":
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.42, 28), baseMat), 0.21);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), topMat), 0.53);
      break;
    case "tart":
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.4, 0.2, 28), baseMat), 0.1);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 20), topMat), 0.24);
      break;
    case "parfait":
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.12, 0.5, 20), M(0xdfeaf0, 0.2, 0.1)), 0.25);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), topMat), 0.62);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), baseMat), 0.82);
      break;
    case "kakigori":
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 0.18, 24), M(0xeaf3f6, 0.3)), 0.09);
      add(new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.6, 24), topMat), 0.47);
      break;
    case "yakigashi":
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.26, 24), baseMat), 0.13);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), topMat), 0.28);
      break;
    case "drink":
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.5, 24), baseMat), 0.25);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.04, 24), topMat), 0.5);
      break;
  }

  // 当たり判定用の透明ボックス（小さな商品でもタップしやすくする）。
  // visible:true のまま opacity:0 にして、レイキャスト対象に残す。
  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.05, 0.95),
    noOutline(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
  );
  hit.position.y = 0.45;
  g.add(hit);

  return g;
}

// カテゴリ名のサイン（Canvasテクスチャの小看板）。
function makeCategorySign(label: string): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 80;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 256, 80);
  grad.addColorStop(0, "#8b6dff");
  grad.addColorStop(0.5, "#ff6fb6");
  grad.addColorStop(1, "#7ce3ff");
  g.fillStyle = "#28183d";
  g.fillRect(0, 0, 256, 80);
  g.fillStyle = grad;
  g.fillRect(4, 4, 248, 72);
  g.fillStyle = "rgba(255,255,255,0.78)";
  g.fillRect(12, 10, 232, 4);
  g.fillStyle = "#fff7ff";
  g.font = "bold 40px 'Hiragino Maru Gothic ProN', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label, 128, 43);
  g.strokeStyle = "rgba(255,255,255,0.72)";
  g.lineWidth = 4;
  g.strokeRect(6, 6, 244, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 1.2 * (80 / 256)),
    noOutline(new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })),
  );
}

// 仮の街・店・什器を構築する。
function makeTextSign(text: string, _subtext: string): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 220;
  const g = c.getContext("2d")!;

  g.fillStyle = "#f8fbfb";
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "#9fa6a7";
  g.lineWidth = 6;
  g.strokeRect(22, 18, c.width - 44, c.height - 36);

  g.fillStyle = "#75716e";
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.font = "bold 42px 'Hiragino Maru Gothic ProN', sans-serif";
  g.fillText("Cafe", 105, 78);
  g.fillText("&", 158, 115);
  g.fillText("CakeLabo", 70, 154);

  g.textAlign = "center";
  g.font = "bold 108px 'Trebuchet MS', sans-serif";
  g.fillText(text, 500, 112);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(3.9, 1.12),
    noOutline(new THREE.MeshBasicMaterial({ map: tex })),
  );
}

function makeGoldBandSign(): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 170;
  const g = c.getContext("2d")!;
  g.fillStyle = "#071e45";
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "#0e4b94";
  g.lineWidth = 16;
  g.strokeRect(12, 18, c.width - 24, c.height - 36);
  g.fillStyle = "#d4b56d";
  g.font = "64px Georgia, serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("CAFE&CAKELABO Mou", 512, 88);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 0.8),
    noOutline(new THREE.MeshBasicMaterial({ map: tex, transparent: true })),
  );
}

function makeSlopedRoof(width: number, depth: number, thickness: number, material: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-depth / 2, -thickness * 2.9);
  shape.lineTo(depth / 2, thickness * 2.7);
  shape.lineTo(depth / 2, thickness * 3.7);
  shape.lineTo(-depth / 2, -thickness * 1.9);
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
  });
  geometry.center();
  const roof = new THREE.Mesh(geometry, material);
  roof.rotation.y = Math.PI / 2;
  roof.castShadow = true;
  roof.receiveShadow = true;
  return roof;
}

function addEntranceModel(scene: THREE.Scene, colliders: Collider[]): EntranceDoor {
  const group = new THREE.Group();
  group.name = "mou-entrance-details";
  scene.add(group);
  const doorTargets: THREE.Object3D[] = [];

  const add = (mesh: THREE.Mesh, x: number, y: number, z: number) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const blue = M(0x0457b8, 0.6);
  const darkBlue = M(0x061f4a, 0.72);
  const gold = M(0xf4c45f, 0.65);
  const brick = M(0x5b342d, 0.88);
  const mat = M(0x394b63, 0.9);

  // 青い外壁。ドアの位置（x ±HOLE_HALF、高さ HOLE_TOP まで）を開口にして、左・右・上の3枚で組む。
  const WALL_HALF = 2.95, WALL_BOTTOM = 0.25, WALL_TOP = 2.83, WALL_Z = -8.54, WALL_T = 0.12;
  const HOLE_HALF = 0.8, HOLE_TOP = 2.45;
  const sideW = WALL_HALF - HOLE_HALF;
  for (const sx of [-1, 1]) {
    const cx = sx * (HOLE_HALF + sideW / 2);
    add(new THREE.Mesh(new THREE.BoxGeometry(sideW, WALL_TOP - WALL_BOTTOM, WALL_T), blue), cx, (WALL_TOP + WALL_BOTTOM) / 2, WALL_Z);
    colliders.push({ minx: cx - sideW / 2, maxx: cx + sideW / 2, minz: WALL_Z - WALL_T / 2, maxz: WALL_Z + WALL_T / 2 });
  }
  add(new THREE.Mesh(new THREE.BoxGeometry(HOLE_HALF * 2, WALL_TOP - HOLE_TOP, WALL_T), blue), 0, (WALL_TOP + HOLE_TOP) / 2, WALL_Z);

  // 開口の内張り（青い外壁〜店の壁の裏面まで）。通り抜けるときに壁の隙間が見えないようにする。
  const REVEAL_FRONT = WALL_Z + WALL_T / 2, REVEAL_BACK = -9.15;
  const revealD = REVEAL_FRONT - REVEAL_BACK;
  const revealZ = (REVEAL_FRONT + REVEAL_BACK) / 2;
  for (const sx of [-1, 1]) {
    add(new THREE.Mesh(new THREE.BoxGeometry(0.06, HOLE_TOP, revealD), darkBlue), sx * (HOLE_HALF + 0.03), HOLE_TOP / 2, revealZ);
  }
  add(new THREE.Mesh(new THREE.BoxGeometry(HOLE_HALF * 2 + 0.12, 0.06, revealD), darkBlue), 0, HOLE_TOP + 0.03, revealZ);

  add(new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.72, 0.16), darkBlue), 0, 2.88, -8.48);
  const frontRoof = makeSlopedRoof(9.2, 1.05, 0.3, brick);
  frontRoof.position.set(0, 4.08, -8.35);
  group.add(frontRoof);

  const topSign = makeTextSign("Mou", "Cafe & CakeLabo");
  topSign.position.set(0, 4.03, -7.9);
  topSign.rotation.x = -0.56;
  group.add(topSign);
  const bandSign = makeGoldBandSign();
  bandSign.position.set(0, 2.95, -7.95);
  group.add(bandSign);

  add(new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.25, 0.08), M(0xc6dfe7, 0.25)), -2.15, 1.52, -8.18);
  add(new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.45, 0.1), darkBlue), -2.15, 1.52, -8.25);
  add(new THREE.Mesh(new THREE.BoxGeometry(1.84, 1.14, 0.08), M(0xdbeff2, 0.22)), -2.15, 1.58, -8.14);
  add(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.08), blue), -2.15, 0.88, -8.08);

  add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 0.18), darkBlue), -1.08, 1.35, -8.26);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 0.18), darkBlue), 1.08, 1.35, -8.26);
  add(new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.2, 0.2), darkBlue), 0, 2.55, -8.26);
  // ドアは左端（HINGE_X）を軸に、店内側（-z）へ最大90°開く。
  const DOOR_W = 1.56, HINGE_X = -0.78, HINGE_Z = -8.3;
  const DOOR_MAX_ANGLE = Math.PI / 2;
  const doorPanel = new THREE.Group();
  doorPanel.position.set(HINGE_X, 1.3, HINGE_Z);
  group.add(doorPanel);

  const panel = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W, 2.12, 0.06), M(0x244f7d, 0.85));
  panel.position.x = DOOR_W / 2;
  panel.castShadow = true;
  panel.receiveShadow = true;
  panel.userData.entranceDoor = true;
  doorPanel.add(panel);
  doorTargets.push(panel);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.5, 0.04), M(0xd7eef7, 0.3));
  glass.position.set(0.78, 0.16, 0.035);
  glass.castShadow = true;
  glass.receiveShadow = true;
  glass.userData.entranceDoor = true;
  doorPanel.add(glass);
  doorTargets.push(glass);

  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), gold);
  handle.position.set(1.36, -0.08, 0.08);
  handle.castShadow = true;
  handle.userData.entranceDoor = true;
  doorPanel.add(handle);
  doorTargets.push(handle);

  const logoTexture = new THREE.TextureLoader().load("/images/logo-mark.png");
  logoTexture.colorSpace = THREE.SRGBColorSpace;
  const facadeLogo = add(new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.55), noOutline(new THREE.MeshBasicMaterial({ map: logoTexture, transparent: true }))), 2.25, 1.62, -8.15);
  facadeLogo.userData.outlineParameters = { visible: false };
  const rightName = makeTextSign("Mou", "Cafe & CakeLabo");
  rightName.scale.setScalar(0.34);
  rightName.position.set(2.25, 1.05, -8.12);
  group.add(rightName);

  for (const sx of [-1, 1]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.34, 12), gold), sx * 1.42, 2.0, -8.03);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), M(0xffe4a3, 0.4)), sx * 1.42, 1.78, -8.03);
    const brickBase = add(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.28, 0.52), darkBlue), sx * 1.28, 0.14, -7.92);
    brickBase.rotation.y = sx * 0.08;
  }

  const matMesh = add(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.045, 1.08), mat), 0, 0.05, -7.18);
  matMesh.rotation.y = 0.02;

  // ドアの当たり判定。今の角度でのドア板（軸〜先端）を囲むAABBを毎フレーム更新する。
  const DOOR_PAD = 0.05;
  const doorCollider: Collider = { minx: 0, maxx: 0, minz: 0, maxz: 0 };
  colliders.push(doorCollider);
  const setOpenAmount = (t: number) => {
    const angle = t * DOOR_MAX_ANGLE;
    doorPanel.rotation.y = angle;
    const tipX = HINGE_X + DOOR_W * Math.cos(angle);
    const tipZ = HINGE_Z - DOOR_W * Math.sin(angle);
    doorCollider.minx = Math.min(HINGE_X, tipX) - DOOR_PAD;
    doorCollider.maxx = Math.max(HINGE_X, tipX) + DOOR_PAD;
    doorCollider.minz = Math.min(HINGE_Z, tipZ) - DOOR_PAD;
    doorCollider.maxz = Math.max(HINGE_Z, tipZ) + DOOR_PAD;
  };
  setOpenAmount(0);

  return { targets: doorTargets, panel: doorPanel, setOpenAmount };
}

function addMapSurroundings(scene: THREE.Scene) {
  const group = new THREE.Group();
  group.name = "mou-map-surroundings";
  scene.add(group);

  const add = <T extends THREE.Object3D>(obj: T, x = 0, y = 0, z = 0): T => {
    obj.position.set(x, y, z);
    group.add(obj);
    return obj;
  };

  const plane = (w: number, d: number, color: number, x: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M(color, 1));
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    return add(mesh, x, 0.035, z);
  };

  const box = (sx: number, sy: number, sz: number, color: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), M(color, 0.9));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return add(mesh, x, y, z);
  };

  const concretePad = (w: number, d: number, x: number, z: number, tint = 0xbec2ba) => {
    plane(w, d, tint, x, z);
    const slabMat = M(0xd8d8d1, 0.9);
    for (let ix = -1; ix <= 1; ix++) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.018, d * 0.86), slabMat);
      seam.position.set(x + (ix * w) / 3, 0.075, z);
      seam.rotation.y = ix * 0.035;
      group.add(seam);
    }
    for (let iz = -1; iz <= 1; iz++) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.018, 0.035), slabMat);
      seam.position.set(x, 0.078, z + (iz * d) / 3);
      seam.rotation.y = iz * -0.025;
      group.add(seam);
    }
    for (let i = 0; i < 8; i++) {
      const crack = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.022, 1.0 + (i % 3) * 0.35), M(0x636761, 0.95));
      crack.position.set(x - w * 0.38 + i * (w / 8.5), 0.09, z - d * 0.18 + (i % 4) * (d / 9));
      crack.rotation.y = -0.8 + i * 0.23;
      group.add(crack);
    }
  };

  const canvasBoard = (w: number, h: number, x: number, y: number, z: number, rotY: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 768;
    const g = c.getContext("2d")!;
    draw(g);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      noOutline(new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })),
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    group.add(mesh);
    return mesh;
  };

  const car = (x: number, z: number, color: number, rot = 0) => {
    const carGroup = new THREE.Group();
    carGroup.rotation.y = rot;
    add(carGroup, x, 0, z);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.34, 0.68), M(color, 0.85));
    body.position.y = 0.28;
    body.castShadow = true;
    body.receiveShadow = true;
    carGroup.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.5), M(0xd8eef7, 0.35));
    roof.position.y = 0.58;
    roof.castShadow = true;
    carGroup.add(roof);

    for (const wx of [-0.43, 0.43]) {
      for (const wz of [-0.31, 0.31]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), M(0x29313a, 0.9));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.13, wz);
        wheel.castShadow = true;
        carGroup.add(wheel);
      }
    }
  };

  const mapTree = (x: number, z: number, s = 1) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.16 * s, 0.8 * s, 8), M(0x8b6b4c, 0.9));
    trunk.position.set(x, 0.4 * s, z);
    trunk.castShadow = true;
    group.add(trunk);

    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.58 * s, 14, 10), M(0x4f8d59, 0.95));
    crown.position.set(x, 1.02 * s, z);
    crown.castShadow = true;
    group.add(crown);
  };

  const planter = (x: number, z: number, rot = 0) => {
    const planterGroup = new THREE.Group();
    planterGroup.rotation.y = rot;
    add(planterGroup, x, 0, z);

    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 0.42), M(0xf1d8dd, 0.9));
    tub.position.y = 0.16;
    tub.castShadow = true;
    tub.receiveShadow = true;
    planterGroup.add(tub);

    for (const px of [-0.34, 0, 0.34]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), M(0x65a34f, 0.9));
      leaf.position.set(px, 0.45, 0);
      leaf.scale.set(0.9, 1.25, 0.75);
      leaf.castShadow = true;
      planterGroup.add(leaf);
    }
  };

  // Rough map-based context: road on the west, greenery to the east, stores and yards nearby.
  plane(3.8, 54, 0x485059, -14.7, -7.5);
  plane(1.0, 54, 0xb7bbaa, -12.25, -7.5);
  plane(0.72, 54, 0x7fa36c, -16.95, -7.5);
  for (let z = -31; z <= 16; z += 4.2) {
    box(0.08, 0.025, 1.45, 0xf7f0cf, -14.7, 0.07, z);
  }

  concretePad(8.4, 7.6, 0.1, -4.5, 0xb7bbb2);
  box(0.22, 0.42, 4.4, 0x9c9787, 4.55, 0.22, -4.2);
  box(0.22, 0.42, 3.8, 0x9c9787, -4.75, 0.22, -4.1);
  planter(3.8, -5.3, 0.12);
  planter(4.15, -3.7, 0.08);

  concretePad(14, 15, 13.5, -10.8, 0xc9c7bd);
  box(7.8, 0.72, 3.1, 0xe7e0d2, 15.8, 0.36, -16.5);
  box(2.6, 0.9, 2.5, 0xc9d7e2, 9.5, 0.45, -15.2);
  box(6.8, 0.08, 0.14, 0xf3f0e8, 15.8, 0.78, -14.9);
  box(6.0, 1.7, 0.18, 0xd7cfbd, 15.8, 1.6, -14.92);
  box(1.2, 1.0, 0.12, 0x8fb2c7, 13.7, 1.52, -14.8);
  box(1.2, 1.0, 0.12, 0x8fb2c7, 15.8, 1.52, -14.8);
  box(1.2, 1.0, 0.12, 0x8fb2c7, 17.9, 1.52, -14.8);
  box(6.35, 0.36, 0.42, 0x8f6f5a, 15.8, 2.62, -15.02);
  box(2.4, 0.22, 0.1, 0xf6f0de, 15.8, 2.0, -14.7);
  car(10.9, -9.1, 0xf2d568, Math.PI / 2);
  car(13.2, -8.7, 0x8fb9d9, Math.PI / 2);
  car(16.0, -9.4, 0xe88c7d, Math.PI / 2);

  plane(8.6, 31, 0x648f58, 20.0, -8.1);
  for (let i = 0; i < 18; i++) {
    const x = 16.7 + (i % 4) * 1.95 + (i % 2) * 0.35;
    const z = -22.2 + Math.floor(i / 4) * 5.2 + (i % 3) * 0.45;
    mapTree(x, z, 0.82 + (i % 3) * 0.11);
  }

  concretePad(12.5, 9.5, 8.2, 6.9, 0xcfc5ab);
  box(5.2, 0.45, 1.1, 0xb99a6c, 7.3, 0.24, 4.2);
  box(4.4, 0.36, 1.0, 0xa88960, 9.5, 0.66, 4.3);
  for (const x of [4.3, 5.0, 5.7]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.6, 12), M(0x87909a, 0.75));
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(x, 0.18, 8.1);
    pipe.castShadow = true;
    pipe.receiveShadow = true;
    group.add(pipe);
  }
  box(2.2, 1.0, 2.0, 0xc1b08d, 12.6, 0.5, 8.1);
  canvasBoard(1.15, 1.65, 3.15, 0.95, -5.95, -0.18, (g) => {
    g.fillStyle = "#f2f0e8";
    g.fillRect(0, 0, 512, 768);
    g.fillStyle = "#22262b";
    g.fillRect(44, 64, 424, 600);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 10;
    g.strokeRect(44, 64, 424, 600);
    g.fillStyle = "#ffffff";
    g.font = "bold 78px 'Hiragino Maru Gothic ProN', sans-serif";
    g.textAlign = "center";
    g.fillText("かき氷", 256, 150);
    g.fillStyle = "#ff9fc6";
    g.beginPath();
    g.arc(256, 305, 92, Math.PI, Math.PI * 2);
    g.lineTo(328, 370);
    g.lineTo(184, 370);
    g.closePath();
    g.fill();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 7;
    g.strokeRect(188, 380, 136, 86);
    g.font = "bold 36px 'Hiragino Maru Gothic ProN', sans-serif";
    g.fillText("店内で", 256, 540);
    g.fillText("どうぞ", 256, 590);
  });
  box(1.35, 0.18, 0.38, 0xa0a0a0, 3.15, 0.09, -5.78);

  concretePad(7.8, 6.6, -4.8, 2.8, 0xc3c7bc);
  car(-4.2, 1.2, 0xf7f6ef, 0.08);
  car(-6.1, 4.0, 0x6f9ec4, -0.05);
  mapTree(-8.9, 1.7, 0.88);
  mapTree(-7.9, 5.0, 0.78);

}

function makeInteriorBoard(title: string, lines: string[], bg = "#f4efe3"): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 384;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "#5a4939";
  g.lineWidth = 14;
  g.strokeRect(16, 16, c.width - 32, c.height - 32);
  g.fillStyle = "#3a3028";
  g.font = "bold 54px 'Hiragino Maru Gothic ProN', sans-serif";
  g.textAlign = "center";
  g.fillText(title, c.width / 2, 88);
  g.font = "32px 'Hiragino Maru Gothic ProN', sans-serif";
  lines.forEach((line, i) => g.fillText(line, c.width / 2, 160 + i * 48));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 1.5),
    noOutline(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })),
  );
}

function makeLogoPanel(): THREE.Group {
  const group = new THREE.Group();

  const logoTexture = new THREE.TextureLoader().load("/images/logo-mark.png");
  logoTexture.colorSpace = THREE.SRGBColorSpace;
  const logoMark = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.6),
    noOutline(new THREE.MeshBasicMaterial({ map: logoTexture, transparent: true, side: THREE.DoubleSide })),
  );
  logoMark.position.set(-0.64, 0.02, 0.002);
  group.add(logoMark);

  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 300;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = "#ffffff";
  g.textAlign = "left";
  g.textBaseline = "middle";

  // Counter text paired with the real logo-mark PNG.
  g.font = "bold 148px 'Trebuchet MS', sans-serif";
  g.letterSpacing = "14px";
  g.fillText("MOU", 30, 125);
  g.letterSpacing = "9px";
  g.font = "bold 38px 'Trebuchet MS', sans-serif";
  g.fillText("Cafe&CakeLabo", 36, 218);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const text = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 0.6),
    noOutline(new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })),
  );
  text.position.set(0.32, -0.02, 0);
  group.add(text);
  return group;
}

export function buildWorld(scene: THREE.Scene): World {
  const colliders: Collider[] = [];
  const solids: THREE.Object3D[] = [];
  const exteriorFallback = new THREE.Group();
  exteriorFallback.name = "mou-exterior-fallback";
  scene.add(exteriorFallback);

  const addExterior = <T extends THREE.Object3D>(obj: T): T => {
    exteriorFallback.add(obj);
    return obj;
  };

  const addBox = (cx: number, cz: number, sx: number, sz: number) =>
    colliders.push({ minx: cx - sx / 2, maxx: cx + sx / 2, minz: cz - sz / 2, maxz: cz + sz / 2 });

  const block = (
    cx: number, cy: number, cz: number,
    sx: number, sy: number, sz: number,
    mat: THREE.Material, collide = true,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(cx, cy, cz);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    solids.push(m);
    if (collide) addBox(cx, cz, sx, sz);
    return m;
  };

  // 地面
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), M(0xb7dca5, 1));
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);
  addExterior(grass);

  // 店の前の広場：写真ではなく、手作りの淡いコンクリート面にする。
  const plazaMat = M(0xc8cbc2, 1);
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), plazaMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.01, -6);
  plaza.receiveShadow = true;
  scene.add(plaza);
  addExterior(plaza);

  const path = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 16), M(0xf2e2ff, 1));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.02, -1);
  path.receiveShadow = true;
  scene.add(path);
  addExterior(path);

  // カフェの建物。外観・店内とも、このWebサイト用に手作りモデルで構成する。
  // 当たり判定(colliders)・カメラ用(solids)は、見た目とは別に扱いやすいAABBで近似する。
  const placeholderBuilding = new THREE.Group();
  scene.add(placeholderBuilding);

  // カフェ（内側 x[-6,6] z[-19,-9]）
  // 壁・床は内装テクスチャを貼る。public/textures/ に実写真を置き
  // TEXTURE_SOURCES にパスを設定すれば差し替わる（無ければ手続き的テクスチャ）。
  const wallMat = M(0xf2edb2, 0.95);
  applyTexture(wallMat, { url: TEXTURE_SOURCES.wall, fallback: makeWallCanvas, repeat: [4, 1] });
  const wallPlainMat = M(0xa8d8cf, 0.95); // 垂れ壁など、腰板を出したくない部分用
  const counterSideWallMat = M(0xe6f1f0, 0.92);
  const backWallMat = M(0xb9ddea, 0.9);
  const floorMat = M(0xffffff, 0.9);
  applyTexture(floorMat, { url: TEXTURE_SOURCES.floor, fallback: makeWoodFloorCanvas, repeat: [6, 5] });

  // 店内（内側 x[-4.5,4.5] z[-27,-9]）。ドアから見て奥へ長い実店舗寄りの形。
  const ROOM_W = 9;
  const ROOM_D = 18;
  const ROOM_Z = -18;
  const cafeFloor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), floorMat);
  cafeFloor.rotation.x = -Math.PI / 2;
  cafeFloor.position.set(0, 0.03, ROOM_Z);
  cafeFloor.receiveShadow = true;
  placeholderBuilding.add(cafeFloor);

  const WH = 3.6, T = 0.3;
  placeholderBuilding.add(block(-2.65, WH / 2, -27, 3.7, WH, T, backWallMat)); // 奥の壁（トイレ入口左）
  placeholderBuilding.add(block(2.65, WH / 2, -27, 3.7, WH, T, backWallMat));  // 奥の壁（トイレ入口右）
  placeholderBuilding.add(block(0, 3.0, -27, 1.6, 1.2, T, backWallMat));       // 奥の壁（トイレ入口上）
  placeholderBuilding.add(block(-4.5, WH / 2, ROOM_Z, T, WH, ROOM_D, wallMat)); // 左の壁
  placeholderBuilding.add(block(4.5, WH / 2, ROOM_Z, T, WH, ROOM_D, counterSideWallMat)); // 右の壁
  placeholderBuilding.add(block(-2.9, WH / 2, -9, 3.2, WH, T, wallMat));        // 手前左（ドア横）
  placeholderBuilding.add(block(1.58, WH / 2, -9, 0.56, WH, T, wallMat));       // 手前右（ドア横・凹み左）
  placeholderBuilding.add(block(4.1, WH / 2, -9, 0.8, WH, T, wallMat));         // 手前右（ドア横・凹み右）
  placeholderBuilding.add(block(2.85, 0.36, -9, 1.64, 0.72, T, wallMat));       // 手前右（凹み下）
  placeholderBuilding.add(block(2.85, 3.24, -9, 1.64, 0.72, T, wallMat));       // 手前右（凹み上）
  placeholderBuilding.add(block(0, WH - 0.45, -9, 2.6, 0.9, T, wallPlainMat, false)); // ドア上の垂れ壁
  block(2.85, 0.46, -9.16, 2.2, 0.92, 0.08, M(0x071b48, 0.5), false); // 入口右の紺の腰板
  block(2.85, 1.78, -8.55, 1.38, 1.9, 0.08, M(0xe8dc9e, 0.88), false); // 入口右壁の物置棚用凹み背面
  block(2.12, 1.78, -8.8, 0.1, 2.02, 0.5, M(0xf4f0d0, 0.86), false);
  block(3.58, 1.78, -8.8, 0.1, 2.02, 0.5, M(0xf4f0d0, 0.86), false);
  block(2.85, 2.82, -8.8, 1.56, 0.1, 0.5, M(0xf4f0d0, 0.86), false);
  block(2.85, 0.76, -8.8, 1.56, 0.1, 0.5, M(0xf4f0d0, 0.86), false);
  block(1.48, WH / 2, -23.5, 0.22, WH, 7.0, M(0xbfc1bd, 0.82), true); // 厨房を外から見えにくくする目隠し壁
  block(1.62, WH / 2, -23.5, 0.04, WH - 0.18, 6.75, M(0xd6d7d2, 0.78), false);
  block(4.32, WH / 2, -14.4, 0.08, WH - 0.35, 5.6, M(0xdceceb, 0.88), false); // カウンター側の淡い青緑壁
  block(-2.65, WH / 2, -26.82, 3.55, WH - 0.35, 0.08, M(0xb9ddea, 0.88), false); // 奥の水色壁（左）
  block(2.65, WH / 2, -26.82, 3.55, WH - 0.35, 0.08, M(0xb9ddea, 0.88), false); // 奥の水色壁（右）
  block(0, 3.0, -26.82, 1.55, 1.05, 0.08, M(0xb9ddea, 0.88), false); // 奥の水色壁（入口上）
  block(-0.88, 1.25, -27.1, 0.1, 2.5, 0.22, M(0xf4f0d0, 0.82), false);
  block(0.88, 1.25, -27.1, 0.1, 2.5, 0.22, M(0xf4f0d0, 0.82), false);
  // Toilet space turns 90 degrees to the left after the back-wall opening.
  block(-0.05, 0.06, -27.45, 1.85, 0.12, 0.9, floorMat, false);
  block(-2.35, 0.06, -28.55, 3.7, 0.12, 2.9, floorMat, false);
  block(-4.2, WH / 2, -28.55, T, WH, 2.9, M(0xe9f4f5, 0.88));
  block(-2.35, WH / 2, -30.0, 3.7, WH, T, M(0xe1eef1, 0.88));
  block(-0.5, WH / 2, -29.0, T, WH, 1.7, M(0xe9f4f5, 0.88));
  block(-2.35, WH, -28.55, 3.7, 0.12, 2.9, M(0xf2f0e8, 1), false);
  block(-0.95, WH / 2, -27.84, 0.18, WH, 1.32, M(0xdfeeed, 0.88), true); // toilet privacy screen
  block(0, WH / 2, -27.88, 1.72, WH, 0.12, M(0xe1eef1, 0.88), false); // recessed toilet entry back wall
  block(-0.86, WH / 2, -27.6, 0.12, WH, 0.72, M(0xe1eef1, 0.88), false);
  block(0.86, WH / 2, -27.6, 0.12, WH, 0.72, M(0xe1eef1, 0.88), false);
  block(0, WH, -27.6, 1.72, 0.1, 0.72, M(0xf2f0e8, 1), false);
  block(-2.58, WH / 2, -27.28, 3.0, WH, 0.16, backWallMat, false); // hides the outside behind the toilet opening
  block(-2.58, 1.8, -27.12, 2.86, WH - 0.28, 0.06, M(0xb9ddea, 0.88), false);
  block(-0.72, WH / 2, -28.08, 0.16, WH, 1.96, backWallMat, true);
  block(-3.22, 0.48, -29.2, 0.62, 0.34, 0.54, M(0xf8f8f5, 0.36), true);
  const toiletBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.2, 24), M(0xf8f8f5, 0.32));
  toiletBowl.position.set(-3.22, 0.68, -29.2);
  toiletBowl.scale.x = 1.25;
  toiletBowl.castShadow = true;
  toiletBowl.receiveShadow = true;
  scene.add(toiletBowl);
  solids.push(toiletBowl);
  block(-3.6, 1.04, -29.2, 0.18, 0.64, 0.74, M(0xf8f8f5, 0.36), false);
  block(-1.22, 0.78, -27.86, 0.42, 0.18, 0.36, M(0xf8f8f5, 0.36), false);
  block(-1.22, 0.46, -27.86, 0.18, 0.56, 0.16, M(0xd6d8d4, 0.36), false);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), M(0xf2f0e8, 1));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, WH, ROOM_Z);
  placeholderBuilding.add(ceil);
  solids.push(ceil);

  placeholderBuilding.add(block(0, WH + 0.5, ROOM_Z, ROOM_W + 1.0, 1, ROOM_D + 1.0, M(0x5b3329, 0.9), false)); // 屋根

  const facadeGroup = new THREE.Group();
  facadeGroup.name = "mou-handmade-facade";
  scene.add(facadeGroup);
  const facadeBox = (sx: number, sy: number, sz: number, color: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), M(color, 0.85));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    facadeGroup.add(mesh);
    return mesh;
  };

  facadeBox(7.8, 0.28, 0.28, 0x6b3c31, 0, 3.92, -8.86);
  facadeBox(8.4, 0.42, 1.0, 0x4d2c25, 0, 4.15, -8.96);
  for (const x of [-3.2, -1.6, 0, 1.6, 3.2]) {
    facadeBox(1.35, 0.04, 0.82, 0x6a4035, x, 4.38, -8.46);
  }
  facadeBox(7.5, 0.46, 0.22, 0x2f5f88, 0, 2.92, -8.72);
  facadeBox(7.25, 0.1, 0.14, 0x213f5a, 0, 2.64, -8.55);
  facadeBox(2.9, 0.92, 0.1, 0xf5f2ea, 0, 3.55, -8.48);
  facadeBox(2.75, 0.08, 0.12, 0x8f9aa1, 0, 3.55, -8.4);
  facadeBox(2.55, 1.35, 0.08, 0x9fc5d4, -2.55, 1.66, -8.46);
  facadeBox(2.55, 0.22, 0.12, 0x1f4f76, -2.55, 0.86, -8.42);
  facadeBox(2.15, 1.74, 0.1, 0x255880, 2.55, 1.48, -8.46);
  facadeBox(1.28, 0.82, 0.08, 0x9fc5d4, 2.55, 1.66, -8.36);
  facadeBox(0.16, 2.35, 0.16, 0xf0e6cf, -4.08, 1.55, -8.58);
  facadeBox(0.16, 2.35, 0.16, 0xf0e6cf, 4.08, 1.55, -8.58);
  facadeBox(1.2, 0.16, 0.16, 0xb7b0a1, -1.95, 0.08, -7.88);
  facadeBox(1.2, 0.16, 0.16, 0xb7b0a1, 1.95, 0.08, -7.88);
  const entranceDoor = addEntranceModel(scene, colliders);
  addMapSurroundings(scene);

  const addInteriorMesh = <T extends THREE.Object3D>(obj: T, x: number, y: number, z: number): T => {
    obj.position.set(x, y, z);
    scene.add(obj);
    return obj;
  };

  const chair = (x: number, z: number, rot = 0, color = 0xd9e8ea) => {
    const seat = block(x, 0.43, z, 0.58, 0.12, 0.58, M(color, 0.48), false);
    seat.rotation.y = rot;
    const back = block(x + Math.sin(rot) * 0.28, 0.78, z + Math.cos(rot) * 0.28, 0.58, 0.58, 0.08, M(color, 0.48), false);
    back.rotation.y = rot;
  };

  const pendant = (x: number, z: number) => {
    const cord = addInteriorMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.65, 8), M(0x0b55a0, 0.48)), x, 3.18, z);
    const shade = addInteriorMesh(new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.32, 28, 1, true), M(0x0b64b5, 0.45)), x, 2.82, z);
    const bulb = addInteriorMesh(new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 12), M(0xfff0c8, 0.25)), x, 2.68, z);
    cord.castShadow = true;
    shade.castShadow = true;
    bulb.castShadow = true;
    const light = new THREE.PointLight(0xffdfb0, 0.42, 5.4);
    light.position.set(x, 2.55, z);
    scene.add(light);
  };

  const wallFrame = (x: number, y: number, z: number, w: number, h: number, color: number, rotY = 0) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), M(0xd9b77a, 0.58));
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    frame.castShadow = true;
    frame.receiveShadow = true;
    scene.add(frame);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.18, h - 0.18), noOutline(new THREE.MeshBasicMaterial({ color })));
    panel.position.set(x, y, z + (rotY === 0 ? 0.055 : 0));
    panel.rotation.y = rotY;
    if (rotY !== 0) panel.position.x += Math.sign(Math.sin(rotY)) * 0.055;
    scene.add(panel);
  };

  const frontShelf = (z: number, y: number, w: number) => {
    block(4.04, y, z, 0.16, 0.08, w, M(0xf7f4ed, 0.42), false);
    for (let i = 0; i < Math.floor(w / 0.55); i++) {
      const pz = z - w / 2 + 0.3 + i * 0.55;
      const cupColors = [0xd7e7eb, 0xf0d5df, 0xf1c451, 0xc6534f, 0x312d34, 0xf6f2ea, 0x8fb9d9];
      const cup = addInteriorMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.15, 16), M(cupColors[i % cupColors.length], 0.36)), 3.86, y + 0.15, pz);
      cup.rotation.z = Math.PI / 2;
      cup.castShadow = true;
    }
  };

  const squareTable = (x: number, z: number) => {
    const top = block(x, 0.74, z, 1.18, 0.08, 1.02, M(0xe1bd72, 0.55), false);
    top.rotation.y = 0.02;
    const leg = addInteriorMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.68, 16), M(0xf4f1ea, 0.45)), x, 0.36, z);
    leg.castShadow = true;
    leg.receiveShadow = true;
    addBox(x, z, 1.3, 1.1);
  };

  const waterTower = (x: number, z: number, y = 0) => {
    const stand = new THREE.Group();
    stand.name = "mou-cold-brew-tower";
    scene.add(stand);
    stand.position.set(x, y, z);
    for (const sx of [-0.18, 0.18]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.8, 10), M(0x654b36, 0.52));
      pole.position.set(sx, 0.95, 0);
      pole.castShadow = true;
      stand.add(pole);
    }
    for (const y of [0.55, 1.12, 1.68]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.32), M(0x7c5a3f, 0.52));
      shelf.position.y = y;
      shelf.castShadow = true;
      stand.add(shelf);
    }
    for (const y of [0.78, 1.36]) {
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.32, 20), noOutline(new THREE.MeshStandardMaterial({ color: 0xdceff2, transparent: true, opacity: 0.35, roughness: 0.05 })));
      glass.position.y = y;
      glass.castShadow = true;
      stand.add(glass);
    }
    addBox(x, z, 0.8, 0.6);
  };

  // GLB/Drive captures are used as reference only: the actual interior is modeled here.
  block(-4.18, 0.82, -18.0, 0.24, 1.34, 17.4, M(0x082f68, 0.42), true); // blue bench backrest
  block(-3.75, 0.42, -18.0, 0.78, 0.36, 17.4, M(0x0b3a7d, 0.38), true); // blue bench seat
  for (const [i, z] of [-11.6, -14.8, -18.0, -21.2, -24.4].entries()) {
    squareTable(-2.55, z);
    chair(-1.45, z, Math.PI / 2, [0xd8e6e8, 0xf4f0ea, 0xf0d5df, 0xd7e7eb, 0xf5f1eb][i]);
  }

  block(2.35, 0.55, -15.1, 0.9, 1.1, 7.7, M(0x082f68, 0.42), true); // longer L counter vertical leg
  block(3.35, 0.55, -11.25, 2.25, 1.1, 0.9, M(0x082f68, 0.42), true); // L counter bends toward the entrance
  block(2.68, 1.14, -15.1, 0.28, 0.12, 7.85, M(0x3b271d, 0.52), false); // dark wood top
  block(3.35, 1.14, -10.92, 2.3, 0.12, 0.28, M(0x3b271d, 0.52), false);
  block(2.95, 0.92, -11.85, 0.9, 0.1, 1.55, M(0x4b3529, 0.48), false); // lower corner work surface between the two counter runs
  block(2.95, 0.52, -11.85, 0.72, 0.72, 1.35, M(0x0a2f67, 0.38), false);
  block(2.47, 0.52, -11.85, 0.08, 0.72, 1.18, M(0xf0e3c8, 0.48), false); // storage shelf in the counter corner
  for (const z of [-12.18, -11.85, -11.52]) {
    block(2.42, 0.42, z, 0.12, 0.08, 0.24, M(0x8b6847, 0.55), false);
    block(2.42, 0.64, z, 0.12, 0.08, 0.24, M(0x8b6847, 0.55), false);
    block(2.36, 0.52, z, 0.18, 0.18, 0.18, M(0xd8c7ab, 0.5), false);
  }
  block(2.47, 0.9, -11.85, 0.1, 0.08, 1.2, M(0x4b3529, 0.48), false);
  addBox(2.55, -11.85, 0.42, 1.25);
  const logo = makeLogoPanel();
  logo.position.set(1.88, 0.72, -11.85);
  logo.rotation.y = -Math.PI / 2;
  logo.scale.setScalar(0.78);
  scene.add(logo);

  block(2.03, 0.92, -13.15, 0.42, 0.38, 0.72, M(0x151719, 0.35), false); // espresso machine
  block(1.88, 1.22, -13.15, 0.16, 0.12, 0.48, M(0x3c4144, 0.5), false);
  block(3.45, 1.26, -10.88, 0.66, 0.12, 0.32, M(0x25292c, 0.45), false); // POS/register
  block(3.8, 0.98, -11.02, 0.22, 0.32, 0.18, M(0x2d3033, 0.45), false);
  block(3.5, 0.86, -11.22, 1.15, 0.64, 0.42, noOutline(new THREE.MeshStandardMaterial({ color: 0xdceff2, transparent: true, opacity: 0.28, roughness: 0.05 })), false); // glass cake case
  // カウンターの中の店員（男性）。厨房側の一段高い床（y=0.4）に立ち、客席側（-x）を向く。
  const staff = makeStaff();
  staff.position.set(3.45, 0.4, -13.9);
  staff.rotation.y = -Math.PI / 2;
  scene.add(staff);
  addBox(3.45, -13.9, 0.6, 0.6);

  const waterServer = addInteriorMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.72, 24), noOutline(new THREE.MeshStandardMaterial({ color: 0xdceff2, transparent: true, opacity: 0.38, roughness: 0.05 }))), 4.05, 1.05, -11.2);
  waterServer.castShadow = true;
  block(4.05, 0.62, -11.2, 0.62, 0.08, 0.8, M(0xf7f4ed, 0.42), false);

  block(-2.55, 1.48, -9.22, 1.3, 2.56, 0.06, M(0xd7edf2, 0.9), false); // cold-brew wall niche back
  block(-3.24, 1.48, -9.48, 0.08, 2.56, 0.54, M(0xf4f7f5, 0.82), false);
  block(-1.86, 1.48, -9.48, 0.08, 2.56, 0.54, M(0xf4f7f5, 0.82), false);
  block(-2.55, 2.78, -9.48, 1.46, 0.1, 0.54, M(0xf4f7f5, 0.82), false);
  block(-2.55, 0.98, -9.55, 1.08, 0.08, 0.48, M(0x7c5a3f, 0.52), false);
  block(-2.55, 0.43, -9.72, 0.56, 0.86, 0.42, M(0xf4f1ea, 0.55), true); // air purifier below the cold-brew tower
  block(-2.55, 0.8, -9.62, 0.42, 0.08, 0.28, M(0xc9d0d0, 0.45), false);
  waterTower(-2.55, -9.72, 0.95);

  // Raised kitchen area behind the right-side counter.
  block(3.05, 0.2, -23.5, 2.95, 0.4, 7.0, M(0xc8c9c3, 0.74), false);
  block(3.55, 0.2, -15.35, 1.75, 0.4, 7.3, M(0xc8c9c3, 0.74), false);
  block(3.3, 0.2, -19.5, 2.45, 0.4, 1.0, M(0xc8c9c3, 0.74), false);
  addBox(2.68, -15.35, 0.18, 7.3);
  addBox(1.58, -23.5, 0.18, 7.0);
  addBox(2.12, -20.0, 1.1, 0.18);
  block(2.12, 1.8, -20.0, 1.1, 3.6, 0.22, M(0xbfc1bd, 0.82), true);
  block(2.12, 1.8, -19.86, 0.9, 3.42, 0.04, M(0xd6d7d2, 0.78), false);
  block(3.55, 0.44, -11.75, 1.75, 0.08, 0.46, M(0x9fa39f, 0.7), false);
  block(3.05, 0.44, -26.85, 2.95, 0.08, 0.28, M(0x9fa39f, 0.7), false);
  block(4.0, 1.12, -22.0, 0.42, 1.28, 5.6, M(0xbfc4c3, 0.38, 0.2), true);
  block(3.68, 1.84, -23.5, 0.36, 0.08, 3.6, M(0xd6d8d4, 0.36, 0.15), false);
  block(3.68, 2.34, -23.5, 0.36, 0.08, 3.6, M(0xd6d8d4, 0.36, 0.15), false);
  for (const z of [-21.8, -23.0, -24.2]) {
    block(3.48, 2.04, z, 0.24, 0.22, 0.44, M(0xf4f1ea, 0.45), false);
  }
  // Storage shelf set into the yellow wall on the right side of the entrance door.
  block(2.85, 1.78, -8.68, 1.18, 1.72, 0.08, M(0x6f5238, 0.56), false);
  for (const y of [1.08, 1.5, 1.92, 2.34]) {
    block(2.85, y, -8.92, 1.08, 0.08, 0.52, M(0x8b6847, 0.55), false);
  }
  for (const x of [2.42, 2.85, 3.28]) {
    block(x, 1.24, -8.98, 0.26, 0.28, 0.18, M(0xd8c7ab, 0.5), false);
    block(x + 0.06, 1.72, -8.96, 0.16, 0.26, 0.14, M(0xdceff2, 0.25), false);
    block(x - 0.05, 2.2, -8.96, 0.24, 0.22, 0.16, M(0xf2f0e8, 0.45), false);
  }
  addBox(2.85, -9.0, 1.35, 0.5);

  frontShelf(-15.8, 1.9, 4.6);
  frontShelf(-15.8, 2.35, 4.6);
  frontShelf(-15.8, 2.8, 4.6);
  wallFrame(-4.28, 2.25, -11.4, 0.9, 0.72, 0x91cbd6, Math.PI / 2);
  wallFrame(-4.28, 2.25, -14.0, 0.72, 1.0, 0xe8b9b2, Math.PI / 2);
  wallFrame(-4.28, 2.25, -16.6, 0.9, 0.72, 0xf5f1e8, Math.PI / 2);
  wallFrame(-4.28, 2.25, -19.2, 0.72, 1.0, 0xbdd8c6, Math.PI / 2);
  block(0, 3.42, -18, 0.08, 0.08, 15.8, M(0x0b55a0, 0.52), false);
  for (const z of [-12.2, -15.2, -18.2, -21.2, -24.2]) {
    block(0, 3.25, z, 7.6, 0.08, 0.08, M(0x0b55a0, 0.52), false);
  }

  pendant(2.4, -12.4);
  pendant(2.4, -15.2);
  pendant(2.4, -18.0);

  // 店内の灯り（広い室内を均一に）
  for (const lx of [-2.6, 0, 2.6]) {
    const lamp = new THREE.PointLight(0xffcae8, 0.72, 22);
    lamp.position.set(lx, 3.1, -18);
    scene.add(lamp);
  }
  for (const z of [-11.3, -14.3, -17.3, -20.3, -23.3]) {
    const downlight = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.035, 24), M(0xf8f7ef, 0.3));
    downlight.position.set(0, 3.54, z);
    scene.add(downlight);
    const light = new THREE.PointLight(0xfff6e8, 0.22, 4.5);
    light.position.set(0, 3.25, z);
    scene.add(light);
  }
  const lamp2 = new THREE.PointLight(0x7fe8ff, 0.42, 22);
  lamp2.position.set(0, 2.4, -10.8);
  scene.add(lamp2);

  // --- 商品ギャラリー ---
  // 店内ではなく、店の外側に新設した展示スペースへショーケースを移動する。
  const galleryFloorMat = M(0xd5d0c4, 0.88);
  const galleryFloor = new THREE.Mesh(new THREE.PlaneGeometry(22, 12), galleryFloorMat);
  galleryFloor.rotation.x = -Math.PI / 2;
  galleryFloor.position.set(0, 0.045, 11.5);
  galleryFloor.receiveShadow = true;
  scene.add(galleryFloor);

  block(0, 1.65, 17.25, 22, 3.3, 0.28, M(0xe5ded0, 0.86), true);
  block(-10.85, 1.65, 11.5, 0.28, 3.3, 11.5, M(0xe1d9cb, 0.86), true);
  block(10.85, 1.65, 11.5, 0.28, 3.3, 11.5, M(0xe1d9cb, 0.86), true);
  block(-6.8, 1.2, 5.75, 8.1, 2.4, 0.25, M(0xd6cdc0, 0.86), true);
  block(6.8, 1.2, 5.75, 8.1, 2.4, 0.25, M(0xd6cdc0, 0.86), true);
  block(0, 3.28, 11.5, 22.2, 0.24, 12.2, M(0xf0ebe3, 0.9), false);
  block(0, 0.08, 5.25, 3.5, 0.12, 1.0, M(0xb8afa0, 0.8), false);
  const gallerySign = makeInteriorBoard("Product Gallery", ["cakes / drinks", "tap a dessert"], "#ebe3d4");
  gallerySign.position.set(0, 2.1, 5.9);
  gallerySign.rotation.y = Math.PI; // 外（店側＝-z）から入ってくるときに正しく読める向き
  scene.add(gallerySign);

  const items: ShowcaseItem[] = [];
  const counterMat = M(0xb89267, 0.72);
  const glassMat = noOutline(new THREE.MeshStandardMaterial({
    color: 0xbfe3ec, transparent: true, opacity: 0.16, roughness: 0.05,
  }));

  const SHOWZ = 15.5;   // ショーケースのz（商品ギャラリー奥）
  const SLOT = 0.62;    // 商品の横間隔
  const ROWSP = 0.52;   // 棚（行）の高さ間隔
  const GAP = 0.4;      // ショーケース間の隙間
  const MAXCOL = 4;     // 1段あたりの最大列数（超えたら上の棚へ）
  const PSCALE = 0.6;   // 棚に並べる商品の縮小率

  // 商品点数から列数・行数を決める。
  const colsOf = (n: number) => Math.min(Math.max(n, 1), MAXCOL);
  const rowsOf = (n: number) => Math.ceil(Math.max(n, 1) / colsOf(n));
  const widthOf = (n: number) => colsOf(n) * SLOT + 0.5;

  const buildShowcase = (cx: number, width: number, label: string, list: Product[]) => {
    const cols = colsOf(list.length);
    const rows = rowsOf(list.length);
    const glassH = 0.4 + rows * ROWSP;
    const glassY = 1.0 + glassH / 2;

    // カウンター
    block(cx, 0.5, SHOWZ, width, 1.0, 1.4, counterMat);
    // ガラス
    const glass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, glassH, 1.3), glassMat);
    glass.position.set(cx, glassY, SHOWZ);
    scene.add(glass);
    solids.push(glass);
    const gedges = new THREE.LineSegments(
      new THREE.EdgesGeometry(glass.geometry),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 }),
    );
    gedges.position.copy(glass.position);
    scene.add(gedges);
    // 2段目以降のガラス棚板
    for (let r = 1; r < rows; r++) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.3, 0.03, 1.1), glassMat);
      shelf.position.set(cx, 1.0 + r * ROWSP, SHOWZ);
      scene.add(shelf);
    }
    // カテゴリサイン（入口側＝-z から見て正しく読めるよう、180°回して手前に置く）
    const sign2 = makeCategorySign(label);
    sign2.position.set(cx, glassY + glassH / 2 + 0.35, SHOWZ - 0.1);
    sign2.rotation.y = Math.PI;
    scene.add(sign2);
    // 商品（cols × rows のグリッドで奥壁沿いに並べる）。入口側から見て左から順に並ぶよう、x は -方向へ進める。
    list.forEach((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = cx - (col - (cols - 1) / 2) * SLOT;
      const y = 1.05 + row * ROWSP;
      const mesh = makeProductMesh(p);
      mesh.scale.setScalar(PSCALE);
      mesh.position.set(x, y, SHOWZ);
      mesh.userData.product = p;
      scene.add(mesh);
      items.push({ product: p, x, z: SHOWZ, mesh });
    });
  };

  // 各ショーケースの幅と、全体を中央寄せにする配置を計算。
  // 入口側（-z）から奥を向いたとき左が +x になるので、+x 側から順に並べて「ケーキ → … → ドリンク」が左から読めるようにする。
  const groups = CATEGORIES.map((c) => ({
    label: c.label,
    list: PRODUCTS.filter((p) => p.category === c.id),
  }));
  const totalW = groups.reduce((sum, gr) => sum + widthOf(gr.list.length), 0) + GAP * (groups.length - 1);
  let cursor = totalW / 2;
  for (const gr of groups) {
    const w = widthOf(gr.list.length);
    buildShowcase(cursor - w / 2, w, gr.label, gr.list);
    cursor -= w + GAP;
  }

  // 外の建物・木
  const house = (cx: number, cz: number, col: number) => {
    addExterior(block(cx, 1.4, cz, 6, 2.8, 5, M(col, 0.95)));
    addExterior(block(cx, 3.1, cz, 6.6, 0.8, 5.6, M(0x9d7cd8, 0.9), false));
  };
  house(-19, -7, 0xcdb89a);
  house(19, -5, 0xb8c0a4);
  house(-17, -23, 0xc9a99a);

  const tree = (cx: number, cz: number) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.4, 8), M(0x9b7350));
    t.position.set(cx, 0.7, cz);
    t.castShadow = true;
    scene.add(t);
    addExterior(t);
    const c = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 14), M(0xff92c5));
    c.position.set(cx, 2.1, cz);
    c.castShadow = true;
    scene.add(c);
    addExterior(c);
    addBox(cx, cz, 0.6, 0.6);
  };
  tree(-9, -3);
  tree(9, -2);
  tree(-12.5, -14);
  tree(12.5, -15);
  tree(7, -25);

  // 「かき氷」の立て看板（A型看板）。入口の右脇、通路をふさがない位置に置く。
  {
    const bw = 0.95;
    const bh = bw * (553 / 738);
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 768;
    const g = c.getContext("2d")!;
    g.fillStyle = "#f4f0e8";
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#1f242b";
    g.fillRect(46, 58, 420, 622);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 10;
    g.strokeRect(46, 58, 420, 622);
    g.fillStyle = "#ffffff";
    g.font = "bold 80px 'Hiragino Maru Gothic ProN', sans-serif";
    g.textAlign = "center";
    g.fillText("かき氷", 256, 150);
    g.fillStyle = "#ff9fc4";
    g.beginPath();
    g.arc(256, 315, 88, Math.PI, Math.PI * 2);
    g.lineTo(330, 380);
    g.lineTo(182, 380);
    g.closePath();
    g.fill();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 7;
    g.strokeRect(190, 394, 132, 82);
    g.font = "bold 36px 'Hiragino Maru Gothic ProN', sans-serif";
    g.fillText("店内で", 256, 550);
    g.fillText("どうぞ", 256, 600);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(bw, bh),
      noOutline(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })),
    );
    board.position.set(2.6, 0.55, -7);
    board.rotation.set(-0.12, 0, 0); // 少し後ろに倒して立て看板らしく
    scene.add(board);
    // 細い脚（イーゼル風）
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8), M(0x3b2d22));
    leg.position.set(2.6, 0.27, -6.95);
    scene.add(leg);
    addBox(2.6, -7, 0.9, 0.4);
  }

  // マップ外周の見えない壁
  ([[0, -32, 64, 1], [0, 20, 64, 1], [-32, -6, 1, 52], [32, -6, 1, 52]] as const).forEach((b) =>
    addBox(b[0], b[1], b[2], b[3]),
  );

  return {
    colliders,
    solids,
    items,
    bounds: { minx: -4.35, maxx: 4.5, minz: -31.9, maxz: -9 },
    galleryBounds: { minx: -10.8, maxx: 10.8, minz: 5.75, maxz: 17.25 },
    placeholderBuilding,
    exteriorFallback,
    entranceDoor,
    staff,
    // お店のドアの正面、少し離れた位置（ドアから約6m）からスタートし、ドアの方を向く。
    spawn: { x: 0, z: -2.2, lookAtX: 0, lookAtZ: -8.3 },
  };
}
