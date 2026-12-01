import * as THREE from "three";
import { Product } from "./products";

export interface PickingOptions {
  // クリック対象を拾う面（描画キャンバスとルックパッド）。
  dom: HTMLElement;
  lookpad: HTMLElement;
  camera: THREE.Camera;
  // pick対象の商品オブジェクト（userData.product を持つGroupまたはMesh）。
  targets: THREE.Object3D[];
  onPick: (product: Product) => void;
}

// 商品をタップ／クリックしたら詳細を開くためのレイキャスト。
// ドラッグ（カメラ回転）と区別するため、押下→離すの移動量が小さいときだけpickする。
export function createPicking(opts: PickingOptions) {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downX = 0, downY = 0, downId = -1;

  const isPickSurface = (t: EventTarget | null) => t === opts.dom || t === opts.lookpad;

  const onDown = (e: PointerEvent) => {
    if (!isPickSurface(e.target)) return;
    downX = e.clientX;
    downY = e.clientY;
    downId = e.pointerId;
  };

  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== downId) return;
    downId = -1;
    if (!isPickSurface(e.target)) return;
    // ドラッグ（しきい値超え）はタップとみなさない。
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) return;

    const rect = opts.dom.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(ndc, opts.camera as THREE.PerspectiveCamera);

    const hits = ray.intersectObjects(opts.targets, true);
    if (!hits.length) return;

    // hitした子メッシュから userData.product を持つ親まで遡る。
    let o: THREE.Object3D | null = hits[0].object;
    while (o && !o.userData.product) o = o.parent;
    if (o && o.userData.product) opts.onPick(o.userData.product as Product);
  };

  // pointerdown は window で受ける。lookpad（画面右側のカメラ操作面）は
  // キャンバスと別オーバーレイなので、dom だけに登録すると右半分でpickできない。
  window.addEventListener("pointerdown", onDown);
  window.addEventListener("pointerup", onUp);

  return {
    dispose() {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    },
  };
}
