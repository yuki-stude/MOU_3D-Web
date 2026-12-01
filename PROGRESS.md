# カフェ ムー 3Dウォークスルー — 進捗まとめ

最終更新: 2026-06-18

元サイト: <https://cafe-cakelabo-mou.com/>
関連ドキュメント: [CLAUDE.md](CLAUDE.md)（プロジェクト規約）／[cafe-mou-3d-plan.md](cafe-mou-3d-plan.md)（企画・技術メモ）

---

## 1. 概要

カフェ「ムー」を、**3Dマップ上の店に入って店内を歩き、ショーケースの商品を見られる三人称ウォークスルー**にするプロジェクト。
React + three.js のプロトタイプ（`CafeMou3D.jsx`）を土台に、**Vite + TypeScript + three.js** の正式プロジェクトへ移植し、機能を追加してきた。

### 現在の到達点

- ✅ Vite + TS + three.js の雛形（`npm run dev` で動作）
- ✅ プロト内容をモジュール構成（scene / world / player / camera / ui / products …）へ移植
- ✅ 三人称キャラの移動・歩行モーション・AABB当たり判定・追従カメラ（壁で自動的に寄る）
- ✅ 店内の壁・床に**内装テクスチャ**（手続き的フォールバック＋実写真差し替え口）
- ✅ ショーケースの**カテゴリ別化**（6カテゴリ）と**商品クリックで使用食材・アレルゲン表示**
- ✅ 仮の建物を**スキャンした .glb と差し替えられる構造**（ローダー＋フォールバック）

---

## 2. 起動方法

```bash
npm install      # 初回のみ
npm run dev      # 開発サーバ（http://localhost:5173/、自動でブラウザを開く）
npm run build    # 型チェック(tsc) + 本番ビルド → dist/
npm run preview  # ビルド結果のプレビュー
```

> 検証状況: `tsc --noEmit` / `npm run build` / `npm run dev`（各モジュール配信）はすべて通過。
> 実画面（3D描画・タップ挙動）はブラウザでの目視確認を推奨。

---

## 3. プロジェクト構成

```
3D_Web/
├── index.html                … #app にマウントし /src/main.ts を読み込む
├── package.json / tsconfig.json / vite.config.ts
├── CLAUDE.md / cafe-mou-3d-plan.md / PROGRESS.md(本書)
├── public/
│   ├── images/               … 商品写真・内装写真・ロゴ（元サイト由来のローカル画像）
│   ├── textures/README.md    … 内装テクスチャ差し替え手順
│   └── models/README.md      … 建物 .glb 差し替え手順
└── src/
    ├── main.ts               … 全体の結線とアニメーションループ
    ├── scene.ts              … renderer / scene / camera / ライト / resize
    ├── world.ts              … 街・店・什器・ショーケース構築（仮の建物 + 商品配置）
    ├── building.ts           … スキャン .glb のローダー＋仮の建物へのフォールバック
    ├── textures.ts           … 内装テクスチャ（手続き的生成＋実写真差し替え）
    ├── products.ts           … 商品データ（DB由来）＋カテゴリ＋アレルゲン判定
    ├── player.ts             … 三人称キャラ・移動・歩行モーション・当たり判定
    ├── camera.ts             … 追従カメラ（壁でレイキャストして寄せる）
    ├── input.ts              … キーボード / ドラッグ回転 / バーチャルスティック
    ├── picking.ts            … 商品タップ判定（Raycaster、ドラッグと区別）
    ├── ui.ts                 … DOMオーバーレイ（現在地 / ヒント / カード / 詳細パネル / 操作系）
    └── style.css             … UIスタイル
```

---

## 4. モジュール構成と役割

| モジュール | 役割 | 他モジュールへの提供 |
|---|---|---|
| `scene.ts` | レンダラ・シーン・カメラ・ライト・リサイズ | `{ scene, camera, renderer }` |
| `world.ts` | ワールド構築。`colliders`(移動判定)・`solids`(カメラ用)・`items`(商品)・`bounds`(店内判定)・`placeholderBuilding`(仮建物) を返す | `World` |
| `building.ts` | `.glb` を非同期ロードし、成功時に仮の建物を非表示にして差し替え | `loadBuildingModel`, `BUILDING_SOURCE` |
| `textures.ts` | 木目床・塗り壁＋腰板を Canvas で生成。実写真URLがあれば差し替え | `applyTexture`, `TEXTURE_SOURCES` |
| `products.ts` | 商品データ（products + materials 由来）・カテゴリ・アレルゲン自動判定 | `PRODUCTS`, `CATEGORIES`, `categoryLabel` |
| `player.ts` | キャラ生成・移動・歩行モーション・AABB判定。`angle`/`started` を公開 | `Player` |
| `camera.ts` | 三人称追従カメラ。壁にレイを飛ばして手前に寄せる | `CameraRig` |
| `input.ts` | yaw/pitch（カメラ）・keys・joystick の入力状態 | `Input` |
| `picking.ts` | Raycaster で商品 pick。移動量8px超はドラッグ扱いで除外 | `createPicking` |
| `ui.ts` | 現在地ピル・ヒント・近接プレビューカード・詳細パネル（食材/アレルゲン）・スティック/ルックパッド | `UI` |
| `main.ts` | 上記を結線し、毎フレーム更新（UIは変化時のみDOM書き換え） | — |

---

## 5. 商品データ

- **出典**: 元サイトの `products`＋`materials`（material1/material2）テーブル相当。画像は `public/images/` のローカル写真（DBの image_path と同名）。
- **カテゴリ（6種・表示順）**: ケーキ / タルト / パフェ / かき氷 / 焼き菓子 / ドリンク
- **点数**: 計 **32点**（ケーキ9・タルト3・パフェ3・かき氷6・焼き菓子6・ドリンク5）
- **価格**: DB由来の値を `¥` 整形で表示。
- **使用食材**: materials の文字列を分割して配列化。
- **アレルゲン**: DBに列が無いため、**使用食材から自動判定した「目安」**（`products.ts` の `ALLERGEN_RULES`）。
  詳細パネルにも「目安。正確な情報は店舗へ」と明記。
- **3Dモデル**: カテゴリ別の簡易形状（ケーキ＝円柱＋球、タルト＝浅皿、パフェ＝グラス、かき氷＝氷の山、焼き菓子＝ドーム、ドリンク＝カップ）。各商品にタップしやすい透明の当たり判定ボックスを内包。

### ショーケースの並び

- 店内（幅 `ROOM_W = 20`、内側 x[-10,10] z[-19,-9]）の奥壁沿いに、カテゴリごとのカウンター＋ガラス＋カテゴリサインを横一列に配置。
- 商品が多いカテゴリは **最大4列×複数段**のグリッドでガラス棚に陳列。

---

## 6. 操作方法

- 移動: **WASD / 矢印キー**（モバイルは左下のバーチャルスティック）
- カメラ: **画面ドラッグ**（右側のルックパッド領域 or キャンバス）
- 商品: ショーケースに近づくと下部にプレビューカード → **商品 or カードをタップ**で詳細（使用食材・アレルゲン）

---

## 7. アセット差し替えの口

実データができたら、コードを大きく触らず差し替えられる構造にしてある。

### 7-1. 内装テクスチャ（壁・床）

- 既定は Canvas 生成の手続き的テクスチャ（木目床・塗り壁＋腰板）。
- `public/textures/` に実写真を置き、[src/textures.ts](src/textures.ts) の `TEXTURE_SOURCES` にパスを設定すると差し替わる。
- 詳しくは [public/textures/README.md](public/textures/README.md)。
- ※ `public/images/` に **interior1〜5.jpg / exterior.jpg** が既にあるので、これを壁テクスチャに使う選択肢もある（要タイル化検討）。

### 7-2. 建物モデル（.glb）

- 既定はコードで組んだ**仮の建物**（`world.ts` の `placeholderBuilding` グループ）。
- スキャンした `.glb` を `public/models/` に置き、[src/building.ts](src/building.ts) の `BUILDING_SOURCE.url` を設定すると、仮の建物を非表示にして差し替える。
- 読み込み失敗時・未設定時は仮の建物のまま続行（フォールバック）。
- 位置・向き・スケールは `BUILDING_SOURCE` の `position` / `rotationY` / `scale` で調整（1ユニット=1m）。
- **当たり判定とカメラ用判定は仮の建物のものを流用**。スキャン形状が大きく違う場合は `world.ts` の `block(...)` / `addBox(...)` を実形状に合わせて調整。
- 詳しくは [public/models/README.md](public/models/README.md)。

---

## 8. CLAUDE.md ステップ進捗

| # | 内容 | 状態 |
|---|---|---|
| 1 | Vite + TS + three.js の雛形作成 | ✅ 完了 |
| 2 | プロトの内容をTSのモジュール構成へ移植 | ✅ 完了 |
| 3 | 仮の建物を `.glb` と差し替えられる構造にする | ✅ 構造完了（実 .glb は未投入） |
| 4 | 店内に内装写真テクスチャを貼る | ✅ 仕組み完了（手続き的＋差し替え口。実写真の適用は任意） |
| 5 | ショーケースをカテゴリ別に＋使用食材・アレルゲン表示 | ✅ 完了 |
| 6 | Laravel連携（進行状況・在庫など） | ⬜ 未着手（任意） |

---

## 9. 残タスク・メモ（TODO）

- [ ] **建物 .glb の投入**: 実際にスキャン → `public/models/cafe.glb` → `BUILDING_SOURCE` 設定 → 位置合わせ・スケール調整。Web配信用に軽量化（ポリゴン削減・Draco/meshopt圧縮）。圧縮版を使う場合は `building.ts` に GLTFLoader のデコーダ設定を追加。
- [ ] **内装写真テクスチャの適用**: `interior*.jpg` を壁・床テクスチャに使うなら、タイル化（継ぎ目処理）と `TEXTURE_SOURCES` 設定。
- [ ] **アレルゲンの正確化**: 現在は使用食材からの自動判定（目安）。店舗の正確な情報に差し替え。
- [ ] **当たり判定の調整**: 実 .glb 投入後、形状に合わせて `colliders` を再設定。
- [ ] **Laravel連携（任意）**: ログインユーザーごとの進行状況・在庫・お気に入りなど。
- [ ] パフォーマンス: ビルドが three.js 同梱で約500KB。必要なら動的 import / コード分割。

---

## 10. 技術メモ（ハマりどころ）

- three.js は **npm 依存として import**（CDN読み込みは `Uncaught Error: Script error.` の原因になった）。
- 外部URLの画像を **WebGLテクスチャ**に使うと CORS で失敗しうる → 内装テクスチャはローカル（同一オリジン）配置が確実。商品カードの `<img>` 表示は CORS 不要。
- 商品タップとカメラドラッグの区別: pointerdown→up の移動量が **8px以下**のときだけタップ扱い。
