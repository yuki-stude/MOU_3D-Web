# 内装テクスチャ

店内の壁・床に貼る画像をここに置く。

| ファイル | 用途 |
|---|---|
| `cafe-wall.jpg` | 壁（塗り壁＋腰板） |
| `cafe-floor.jpg` | 床（木目） |

ファイルを置いたら [src/textures.ts](../../src/textures.ts) の `TEXTURE_SOURCES` にパスを設定する：

```ts
export const TEXTURE_SOURCES = {
  floor: "/textures/cafe-floor.jpg",
  wall: "/textures/cafe-wall.jpg",
};
```

未設定（空文字）の場合は、Canvas で生成した手続き的テクスチャ（木目床・塗り壁＋腰板）が使われる。

## 元サイトの内装写真を使う場合

元サイト（<https://cafe-cakelabo-mou.com/>）の内装写真をダウンロードしてここに置く。

- 外部URLを直接 WebGL テクスチャにすると **CORS**（`Access-Control-Allow-Origin`）で失敗することがある。
  → ローカル（同一オリジン）に置くのが確実。
- タイル状に繰り返すため、できれば **継ぎ目が目立たない（タイラブルな）画像** が望ましい。
- 壁テクスチャは **縦リピート1回** 前提（下部が腰板）。横方向にだけ繰り返す。
