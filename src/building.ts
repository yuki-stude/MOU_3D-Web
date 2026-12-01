import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

// スキャンした建物（.glb メッシュ）の差し替え設定。
//
// public/models/ に .glb を置き、url にパスを設定すると、仮の建物（placeholderBuilding）
// に代わって読み込まれる。url が空なら仮の建物のまま（フォールバック）。
//
// 位置・向き・スケールはスキャン結果に合わせて調整する。
//   position : モデルの設置位置（既定はカフェ室内の中心あたり）
//   rotationY: Y軸まわりの回転（ラジアン）。正面をドア側(+z)に向ける調整など
//   scale    : 実寸合わせ（1mが1ユニット）。スキャンの単位に合わせる
export const BUILDING_SOURCE = {
  url: "", // 例: "/models/cafe.glb"
  position: [0, 0, -14] as [number, number, number],
  rotationY: 0,
  scale: 1,
};

export interface LoadBuildingOptions {
  url: string;
  // 読み込み成功時に非表示にする仮の建物グループ。
  placeholder: THREE.Object3D;
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  // 読み込み完了後に呼ばれる（位置合わせの微調整や当たり判定の再設定に使う）。
  onLoaded?: (model: THREE.Group) => void;
}

// 建物の .glb を非同期で読み込む。
// - url が空 → 何もしない（仮の建物のまま）。
// - 成功    → モデルを配置して追加し、仮の建物を非表示にする。
// - 失敗    → 警告を出して仮の建物のまま続行する。
export function loadBuildingModel(scene: THREE.Scene, opts: LoadBuildingOptions): void {
  if (!opts.url) return;

  const loader = new GLTFLoader();
  loader.load(
    opts.url,
    (gltf) => {
      const model = gltf.scene;

      const [px, py, pz] = opts.position ?? [0, 0, 0];
      model.position.set(px, py, pz);
      model.rotation.y = opts.rotationY ?? 0;
      const s = opts.scale ?? 1;
      model.scale.set(s, s, s);

      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });

      scene.add(model);
      opts.placeholder.visible = false; // 仮の建物を隠す
      opts.onLoaded?.(model);
      console.info("[building] .glb を読み込みました:", opts.url);
    },
    undefined,
    (err: unknown) => {
      console.warn("[building] .glb の読み込みに失敗。仮の建物を使用します:", opts.url, err);
    },
  );
}
