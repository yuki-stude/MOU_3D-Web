import * as THREE from "three";

// 内装テクスチャ。実写真が用意できるまでは Canvas で手続き的に生成し、
// public/textures/ に実写真を置いて TEXTURE_SOURCES にパスを設定すれば差し替わる。

// 実写真のパス。空文字なら手続き的テクスチャを使う（コンソールエラーを出さないため）。
// 例: floor: "/textures/cafe-floor.jpg"
export const TEXTURE_SOURCES = {
  floor: "",
  wall: "",
};

const ANISOTROPY = 8;

export interface SurfaceTextureOptions {
  // 実写真のURL（同一オリジン推奨）。空なら fallback を使う。
  url?: string;
  // 手続き的テクスチャを生成する関数。
  fallback: () => HTMLCanvasElement;
  // タイルの繰り返し回数 [x, y]。
  repeat?: [number, number];
}

function configure(tex: THREE.Texture, repeat: [number, number]) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = ANISOTROPY;
  tex.needsUpdate = true;
}

// マテリアルにテクスチャを適用する。
// まず手続き的テクスチャを即時に貼り、URLがあれば読み込み成功時に差し替える。
export function applyTexture(
  material: THREE.MeshStandardMaterial | THREE.MeshToonMaterial,
  opts: SurfaceTextureOptions,
) {
  const repeat = opts.repeat ?? [1, 1];

  const fallbackTex = new THREE.CanvasTexture(opts.fallback());
  configure(fallbackTex, repeat);
  material.map = fallbackTex;
  material.color.setHex(0xffffff); // テクスチャの色をそのまま出す
  material.needsUpdate = true;

  if (opts.url) {
    new THREE.TextureLoader().load(
      opts.url,
      (tex) => {
        configure(tex, repeat);
        material.map = tex;
        material.needsUpdate = true;
        fallbackTex.dispose();
      },
      undefined,
      () => {
        // 読み込み失敗時は手続き的テクスチャのまま
      },
    );
  }
}

// 実写写真をテクスチャとして読み込む（ファサード・地面・看板など、タイル化しない一枚絵）。
// repeat を指定するとリピート（地面のタイル化）、未指定ならクランプ（一枚絵）。
export function loadPhoto(url: string, repeat?: [number, number]): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = ANISOTROPY;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  return tex;
}

// 店内写真に合わせた明るいタイル床。
export function makeWoodFloorCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d")!;

  g.fillStyle = "#e8e5d7";
  g.fillRect(0, 0, c.width, c.height);

  const tile = 128;
  for (let y = 0; y < c.height; y += tile) {
    for (let x = 0; x < c.width; x += tile) {
      const warm = (x / tile + y / tile) % 2 === 0;
      g.fillStyle = warm ? "#ece8db" : "#d9ded4";
      g.fillRect(x, y, tile, tile);
      g.fillStyle = "rgba(255,255,255,0.22)";
      g.fillRect(x + 4, y + 4, tile - 8, 2);
      g.fillRect(x + 4, y + 4, 2, tile - 8);
    }
  }

  g.strokeStyle = "rgba(126,126,112,0.42)";
  g.lineWidth = 4;
  for (let p = 0; p <= c.width; p += tile) {
    g.beginPath();
    g.moveTo(p, 0);
    g.lineTo(p, c.height);
    g.stroke();
    g.beginPath();
    g.moveTo(0, p);
    g.lineTo(c.width, p);
    g.stroke();
  }

  return c;
}

// 塗り壁（上80%）＋腰板（下20%）。縦リピートは1回前提。
export function makeWallCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d")!;

  const wainscotY = Math.round(c.height * 0.78);

  // 塗り壁
  g.fillStyle = "#f2edb2";
  g.fillRect(0, 0, c.width, c.height);
  // 漆喰のムラ
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * c.width;
    const y = Math.random() * wainscotY;
    const d = Math.random() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${d},${d},${d},0.025)`;
    g.fillRect(x, y, 2, 2);
  }

  // 腰板（店内写真のネイビーソファ/カウンター色に寄せる）
  g.fillStyle = "#082f68";
  g.fillRect(0, wainscotY, c.width, c.height - wainscotY);
  for (let x = 0; x < c.width; x += 64) {
    g.fillStyle = "rgba(4,24,56,0.45)";
    g.fillRect(x, wainscotY, 2, c.height - wainscotY);
    g.fillStyle = "rgba(255,255,255,0.12)";
    g.fillRect(x + 2, wainscotY, 1, c.height - wainscotY);
  }

  // モールディング（腰板上端のライン）
  g.fillStyle = "#062652";
  g.fillRect(0, wainscotY - 5, c.width, 5);
  g.fillStyle = "rgba(255,255,255,0.25)";
  g.fillRect(0, wainscotY - 7, c.width, 2);

  return c;
}
