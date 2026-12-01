# スキャン(.glb)を Claude Code プロジェクトで使う手順

Scaniverse の `Scaniverse_2026-06-19_180759.glb`（店舗外観・周辺スキャン）を、
three.js のシーンに読み込めるようにする手順。

スキャンの実測: 約 14m × 12m、高さ 4.7m / 頂点 67,402 / 三角形 122,805 /
テクスチャ 8192×8192（約15MB）。**そのままではWebに重いので最適化が必須。**

---

## 1. ファイルを配置

```
your-project/
├─ assets/
│  └─ mou-scan-raw.glb        ← Scaniverseの元ファイルをここに置く
├─ public/
│  └─ models/
│     └─ mou-scan.glb         ← 最適化後（下のコマンドで生成）
└─ src/
   └─ world/
      └─ loadScan.ts          ← 読み込みモジュール
```

Vite は `public/` 配下をルート直下で配信するので、コードからは `/models/mou-scan.glb` で参照できる。

---

## 2. 最適化（Claude Code のターミナルで実行）

glTF-Transform を使う。テクスチャを 2K に縮小 ＋ WebP 化 ＋ ジオメトリを Draco 圧縮：

```bash
# 1コマンド版（推奨）。8K→2Kに縮小し、WebP＋Dracoで圧縮
npx @gltf-transform/cli optimize assets/mou-scan-raw.glb public/models/mou-scan.glb \
  --texture-size 2048 \
  --texture-compress webp \
  --compress draco
```

うまくいかない場合は段階実行：

```bash
npx @gltf-transform/cli resize assets/mou-scan-raw.glb tmp1.glb --width 2048 --height 2048
npx @gltf-transform/cli webp   tmp1.glb tmp2.glb
npx @gltf-transform/cli draco  tmp2.glb public/models/mou-scan.glb
```

> 目安: 18MB → 数MB（テクスチャがファイルの大半なので、2K化だけでも激減）。
> 近くで見て粗ければ `--texture-size 4096` に上げる。

最適化後の中身を確認：

```bash
npx @gltf-transform/cli inspect public/models/mou-scan.glb
```

---

## 3. 読み込み（loadScan.ts）

`src/world/loadScan.ts` を配置し、シーン構築コードから呼ぶ：

```ts
import { loadScan, getScanSize } from "./world/loadScan";

const scan = await loadScan({ url: "/models/mou-scan.glb" });
scene.add(scan);

console.log("scan size(m):", getScanSize(scan)); // 配置やカメラ距離の調整に
```

- Draco / Meshopt 圧縮済みでもそのまま読める（モジュール側で対応済み）。
- WebP テクスチャはブラウザがネイティブ対応なので追加設定不要。
- 追加インストールは不要（three の examples/jsm を使用）。

---

## 4. シーンへの組み込み方針

- スキャンは**屋外（外観・周辺）担当**。プロトの「仮の建物・地面・木」を、このスキャンに置き換える。
- **店内は引き続き手作りのルーム**（元サイトの内装写真をテクスチャ）＋ショーケースに商品画像。
  → 屋内は写真測量に向かないため、スキャンには含めない。
- **当たり判定はスキャンのメッシュに直接当てない**。メッシュはノイズが多いので、
  壁・通れない範囲は今まで通り「見えない箱(AABB)」をスキャンに合わせて置く。
  地面の高さが必要なら、キャラ足元から下方向に ray を飛ばしてスキャンに当てる方法もある。
- スキャンの「店の入口」の位置に、手作りの店内ルームの入口を合わせる。

---

## 5. CLAUDE.md に追記する用のスニペット

```md
## スキャン資産
- `public/models/mou-scan.glb` … 店舗外観・周辺のScaniverseスキャン（実測 約14×12m, 高さ4.7m）。
- 読み込みは `src/world/loadScan.ts` の `loadScan()`。接地・中心化・影付与・Draco/Meshopt対応済み。
- 用途は屋外のみ。店内は手作りルーム＋元サイト写真。
- 当たり判定は見えないAABBで近似（生メッシュには当てない）。
- 元ファイルは `assets/mou-scan-raw.glb`、最適化は gltf-transform（texture 2K + webp + draco）。
```

---

## 6. メモ

- 今回のスキャンはやや粗め・部分的だった。より良いスキャンに差し替える場合も、
  `public/models/mou-scan.glb` を置き換えるだけでコードは変更不要。
- 撮り直しのコツ: 店の正面を回り込む / ゆっくり動く / 低・中・高の複数の高さ /
  空・窓ガラス・反射面を避ける（青い破綻の原因）。
