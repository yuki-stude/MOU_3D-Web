// ショーケースに並ぶ商品データ。
// 商品名・画像・価格・カテゴリは products テーブル、使用食材は materials テーブル(material1+material2)由来。
// 画像は public/images/ のローカル写真を使う（DBの image_path と同名）。
// アレルゲンはDBに列が無いため、使用食材から自動判定した【目安】。正確な情報は店舗で要確認。

import { reachableUrl } from "./net";

export type CategoryId = "cake" | "tart" | "parfait" | "kakigori" | "yakigashi" | "drink";

export interface Category {
  id: CategoryId;
  label: string;
}

// ショーケースを左から並べる順（DBの category: 1000→6000）。
export const CATEGORIES: Category[] = [
  { id: "cake", label: "ケーキ" },
  { id: "tart", label: "タルト" },
  { id: "parfait", label: "パフェ" },
  { id: "kakigori", label: "かき氷" },
  { id: "yakigashi", label: "焼き菓子" },
  { id: "drink", label: "ドリンク" },
];

export function categoryLabel(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export interface Product {
  id: string; // personal_code
  name: string;
  category: CategoryId;
  price: string; // 表示用に整形済み
  img: string; // 空文字なら画像なし（プレースホルダ表示）
  base: number; // 簡易3Dモデルの土台色
  top: number; // 簡易3Dモデルのトッピング色
  ingredients: string[]; // 使用食材（materials テーブル）
  allergens: string[]; // 特定原材料等のうち該当（使用食材から自動判定した目安）
}

// 使用食材の文字列から該当アレルゲンを推定するルール（目安）。
// 特定原材料8品目＋準ずる主要品目をキーワードでマッチ。
const ALLERGEN_RULES: { re: RegExp; tags: string[] }[] = [
  { re: /小麦|スポンジ|パイ|クッキー|チュイール/, tags: ["小麦"] },
  { re: /卵|カスタード|バニラアイス|プリン|メレンゲ|スポンジ|クッキー|チュイール/, tags: ["卵"] },
  { re: /牛乳|クリーム|バター|チーズ|アイス|カスタード|プリン|カフェラテ|チョコ|クッキー|チュイール|パイ/, tags: ["乳"] },
  { re: /チョコ/, tags: ["大豆"] },
  { re: /アーモンド/, tags: ["アーモンド"] },
  { re: /カシューナッツ/, tags: ["カシューナッツ"] },
  { re: /オレンジ/, tags: ["オレンジ"] },
  { re: /キウイ/, tags: ["キウイフルーツ"] },
  { re: /バナナ/, tags: ["バナナ"] },
  { re: /りんご|リンゴ/, tags: ["りんご"] },
  { re: /もも|桃/, tags: ["もも"] },
  { re: /鶏肉/, tags: ["鶏肉"] },
];

// 表示の並び順（特定原材料8品目を先頭に）。
const ALLERGEN_ORDER = [
  "卵", "乳", "小麦", "そば", "落花生", "えび", "かに", "くるみ",
  "大豆", "アーモンド", "カシューナッツ", "オレンジ", "キウイフルーツ", "バナナ", "りんご", "もも", "鶏肉",
];

function deriveAllergens(ingredients: string[]): string[] {
  const found = new Set<string>();
  for (const ing of ingredients) {
    for (const rule of ALLERGEN_RULES) {
      if (rule.re.test(ing)) rule.tags.forEach((t) => found.add(t));
    }
  }
  return ALLERGEN_ORDER.filter((a) => found.has(a));
}

// materials テーブルの material1 / material2 を食材配列へ。
function ingredientsOf(...parts: (string | null)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    for (const tok of part.split(/[、,]/)) {
      const v = tok.trim();
      if (v && !seen.has(v)) {
        seen.add(v);
        out.push(v);
      }
    }
  }
  return out;
}

const IMG = "/images/";
const yen = (n: number) => "¥" + n.toLocaleString("ja-JP");

// DB由来の生データ（products + materials を結合したもの）。
interface Raw {
  code: string;
  name: string;
  category: CategoryId;
  price: number;
  img: string; // image_path のファイル名
  base: number;
  top: number;
  m1: string;
  m2?: string;
}

const RAW: Raw[] = [
  // --- ケーキ (1000) ---
  { code: "1001", name: "古都華のショートケーキ", category: "cake", price: 600, img: "ktSCake.jpg", base: 0xfff3df, top: 0xd83a32, m1: "小麦粉、粗糖、卵、バター、生クリーム", m2: "古都華（苺）" },
  { code: "1002", name: "古都華のチョコショートケーキ", category: "cake", price: 650, img: "ktTSCake.jpg", base: 0x6b4a36, top: 0xd83a32, m1: "小麦粉、粗糖、卵、バター、生クリーム", m2: "古都華（苺）、チョコ" },
  { code: "1003", name: "カシスとブルーベリーのバタークリームケーキ", category: "cake", price: 650, img: "kbBkCake.jpg", base: 0xf3ead0, top: 0x7a3b8c, m1: "小麦粉、粗糖、卵、バター", m2: "アーモンドパウダー、カシス、ブルーベリー、レモン汁" },
  { code: "1004", name: "古都華ロールケーキ", category: "cake", price: 650, img: "ktRor.jpg", base: 0xfff0e0, top: 0xd83a32, m1: "小麦粉、米油、粗糖、卵、生クリーム", m2: "古都華（苺）" },
  { code: "1005", name: "木苺とチョコレートのムースケーキ", category: "cake", price: 590, img: "KTMus.jpg", base: 0x7b4a3a, top: 0xc0334a, m1: "小麦粉、粗糖、卵、生クリーム", m2: "チョコレート、フランボワーズピューレ" },
  { code: "1006", name: "ニューヨークチーズケーキ", category: "cake", price: 550, img: "nyucheCake.jpg", base: 0xf2dca0, top: 0xe8c66a, m1: "きび糖、小麦粉、粗糖、卵、バター、生クリーム", m2: "クリームチーズ、コンスターチ、サワークリーム、レモン汁" },
  { code: "1007", name: "古都華のデコレーションケーキ", category: "cake", price: 4800, img: "ktDecoCake.jpg", base: 0xfff3df, top: 0xd83a32, m1: "小麦粉、粗糖、卵、バター、生クリーム", m2: "古都華（苺）" },
  { code: "1008", name: "古都華のチョコデコレーションケーキ（クリスマス）", category: "cake", price: 5300, img: "ktDecoCake(krs).jpg", base: 0x5b3a2a, top: 0xd83a32, m1: "小麦粉、粗糖、卵、バター、生クリーム", m2: "古都華（苺）、チョコ" },
  { code: "1009", name: "ガトーショコラ（ホール）", category: "cake", price: 4000, img: "gatosyoko.jpg", base: 0x4a2f24, top: 0x6b4636, m1: "小麦粉、粗糖、卵、バター", m2: "ココア、チョコレート" },

  // --- タルト (2000) ---
  { code: "2001", name: "生チョコタルト", category: "tart", price: 600, img: "namaTTaruto.jpg", base: 0x8a5a3a, top: 0x3f2618, m1: "きび糖、小麦粉、卵、バター、生クリーム", m2: "カカオニブ、チョコレート" },
  { code: "2002", name: "抹茶生チョコとホワイトチョコタルト", category: "tart", price: 600, img: "MnamaTHTaruto.jpg", base: 0x9bbf6a, top: 0xf3ead0, m1: "きび糖、小麦粉、卵、バター、生クリーム", m2: "抹茶、ストロベリーパウダー、ホワイトチョコレート" },
  { code: "2003", name: "ラムレーズンタルト", category: "tart", price: 600, img: "ramuTaruto.jpg", base: 0xc79a5e, top: 0x6a3d2a, m1: "きび糖、小麦粉、卵、バター", m2: "アーモンドパウダー、ラムレーズン" },

  // --- パフェ (3000) ---
  { code: "3001", name: "古都華パフェ", category: "parfait", price: 1700, img: "ktPafe.jpg", base: 0xfff0f3, top: 0xd83a32, m1: "生クリーム", m2: "古都華、苺ムース、カスタード、スポンジ、パイ、バニラアイス" },
  { code: "3002", name: "さくらんぼのパフェ", category: "parfait", price: 1700, img: "skuPafe.jpg", base: 0xfff0f3, top: 0xb01f3a, m1: "生クリーム", m2: "古都華、苺ムース、カスタード、スポンジ、パイ、バニラアイス、さくらんぼ、キウイ、チュイール、マンゴー" },
  { code: "3003", name: "プリンパフェ", category: "parfait", price: 1600, img: "purinPafe.jpg", base: 0xfff3e0, top: 0xc8843a, m1: "生クリーム", m2: "カスタード、スポンジ、パイ、バニラアイス、カラメル、メレンゲ、プリン、苺、オレンジ、メロン" },

  // --- かき氷 (4000) ---
  { code: "4001", name: "古都華ショートケーキ氷", category: "kakigori", price: 1500, img: "ktSCakeG.jpg", base: 0xffe3ea, top: 0xd83a32, m1: "牛乳、粗糖、卵、バター、生クリーム", m2: "氷、古都華、古都華ソース、スポンジ" },
  { code: "4002", name: "チョコレート氷", category: "kakigori", price: 1600, img: "tyokoG.jpg", base: 0xeae0d6, top: 0x5b3a2a, m1: "牛乳、粗糖、生クリーム", m2: "氷、ココア、チョコレート" },
  { code: "4003", name: "さつま芋のモンブラン氷", category: "kakigori", price: 1800, img: "imoMonbranG.jpg", base: 0xf0e6d2, top: 0xb06a3a, m1: "牛乳、粗糖、バター、生クリーム", m2: "氷、米油、小豆、サツマイモ、バター" },
  { code: "4004", name: "マンゴーココナツ氷 パッションフルーツ添え", category: "kakigori", price: 1800, img: "mangokokoG.jpg", base: 0xfff4d6, top: 0xf0a93a, m1: "粗糖", m2: "氷、ココナツミルク、チョコレート、マンゴー、パッションフルーツ" },
  { code: "4005", name: "シャインマスカットとミルクティー氷 カシスソース掛け", category: "kakigori", price: 1900, img: "syainMirukKsiG.jpg", base: 0xeaf3d6, top: 0x9ec45a, m1: "牛乳、粗糖、生クリーム", m2: "氷、紅茶、シャインマスカット、カシスピューレ" },
  { code: "4006", name: "プリンアラモード氷", category: "kakigori", price: 1900, img: "purinG.jpg", base: 0xfff0d6, top: 0xc8843a, m1: "牛乳、粗糖、生クリーム", m2: "氷、カラメル、クッキー、キウイ、サクランボ、メロン、バナナ、パイナップル" },

  // --- 焼き菓子 (5000) ---
  { code: "5001", name: "和栗のモンブラン", category: "yakigashi", price: 700, img: "waguriMonbran.jpg", base: 0xe7c98f, top: 0x8a5a2a, m1: "小麦粉、粗糖、卵、バター、生クリーム", m2: "和栗" },
  { code: "5002", name: "チョコレートシフォンのフルーツサンド", category: "yakigashi", price: 650, img: "tkSfonSand.jpg", base: 0x6b4a36, top: 0xfff3df, m1: "小麦粉、米油、粗糖、卵、生クリーム", m2: "ココア、チョコレート、オレンジ、古都華、キウイ、洋ナシ" },
  { code: "5003", name: "バナナシフォン", category: "yakigashi", price: 440, img: "bananaSfon.jpg", base: 0xf5e6a0, top: 0xe7c96a, m1: "小麦粉、米油、粗糖、卵", m2: "バナナ" },
  { code: "5004", name: "ラムレーズンのパリブレスト", category: "yakigashi", price: 450, img: "ramuParib.jpg", base: 0xd8b87a, top: 0x6a3d2a, m1: "小麦粉、粗糖、卵、バター", m2: "ラムレーズン" },
  { code: "5005", name: "カヌレ", category: "yakigashi", price: 450, img: "kanure.jpg", base: 0x5b3320, top: 0x3a2014, m1: "小麦粉、粗糖、卵、バター、牛乳", m2: "バニラビーンズ、ラム酒" },
  { code: "5006", name: "フロランタン", category: "yakigashi", price: 250, img: "furorantan.jpg", base: 0xd9a55a, top: 0xc88a3a, m1: "きび糖、小麦粉、卵、バター、生クリーム", m2: "アーモンドスライス" },

  // --- ドリンク (6000) ---
  { code: "6001", name: "古都華の苺ジュース", category: "drink", price: 700, img: "ktJyusu.jpg", base: 0xd83a5a, top: 0xe85a72, m1: "古都華（苺）" },
  { code: "6002", name: "オレンジジュース１００％", category: "drink", price: 500, img: "orenji100.jpg", base: 0xf0a93a, top: 0xf6c46a, m1: "オレンジ" },
  { code: "6003", name: "紅茶アールグレイティー", category: "drink", price: 600, img: "koutya.jpg", base: 0x9a5a2a, top: 0xb87a3a, m1: "紅茶アールグレイティー" },
  { code: "6004", name: "サイフォンブレンドコーヒー", category: "drink", price: 550, img: "saifonCofe.jpg", base: 0x4a2f1e, top: 0x6b4636, m1: "サイフォンブレンドコーヒー" },
  { code: "6005", name: "カフェラテ", category: "drink", price: 600, img: "kaferate.jpg", base: 0xc9a06a, top: 0xf3e7d6, m1: "カフェラテ" },
];

function toProduct(r: Raw, img: string): Product {
  const ingredients = ingredientsOf(r.m1, r.m2 ?? null);
  return {
    id: r.code,
    name: r.name,
    category: r.category,
    price: yen(r.price),
    img,
    base: r.base,
    top: r.top,
    ingredients,
    allergens: deriveAllergens(ingredients),
  };
}

// 表示する商品一覧。最初は上の内蔵データ（RAW）で、loadProducts() が成功すると
// お店のDB（webSaito の api/products.php）の内容に置き換わる。
// ※ export let なので、置き換え後に読んだモジュールには新しい一覧が見える。
export let PRODUCTS: Product[] = RAW.map((r) => toProduct(r, IMG + r.img));

// ---- お店のDBから商品を読み込む ----

// 商品一覧API。公開先が変わるときは .env.local に VITE_PRODUCTS_API_URL=https://... を書いて差し替える。
const PRODUCTS_API_URL: string = import.meta.env.VITE_PRODUCTS_API_URL ?? "http://localhost:8000/api/products.php";
const API_TIMEOUT_MS = 3000;

// DBの category（1000〜6000）→ 3Dマップのカテゴリ。
const CATEGORY_BY_DB: Record<number, CategoryId> = {
  1000: "cake",
  2000: "tart",
  3000: "parfait",
  4000: "kakigori",
  5000: "yakigashi",
  6000: "drink",
};

// 3Dモデルの色はDBに無いので、内蔵データに同じ商品があればその色、無ければカテゴリごとの色を使う。
const DEFAULT_COLORS: Record<CategoryId, { base: number; top: number }> = {
  cake: { base: 0xfff3df, top: 0xd83a32 },
  tart: { base: 0xc79a5e, top: 0x6a3d2a },
  parfait: { base: 0xfff0f3, top: 0xd83a32 },
  kakigori: { base: 0xeae0d6, top: 0xf0a93a },
  yakigashi: { base: 0xe7c98f, top: 0x8a5a2a },
  drink: { base: 0xc9a06a, top: 0xf3e7d6 },
};

interface ApiProduct {
  code: string;
  name: string;
  category: number;
  price: number;
  image: string; // API の URL からの相対パス（空なら画像なし）
  material1: string;
  material2: string;
}

function fromApi(a: ApiProduct): Product | null {
  const category = CATEGORY_BY_DB[a.category];
  if (!category) return null; // 知らないカテゴリは並べる場所が無いので飛ばす
  const known = RAW.find((r) => r.code === String(a.code));
  const colors = known ?? DEFAULT_COLORS[category];
  const img = a.image ? new URL(a.image, PRODUCTS_API_URL).href : "";
  return toProduct(
    {
      code: String(a.code),
      name: a.name,
      category,
      price: a.price,
      img: "",
      base: colors.base,
      top: colors.top,
      m1: a.material1,
      m2: a.material2 || undefined,
    },
    img,
  );
}

// DBから商品を読み込んで PRODUCTS を置き換える。
// 読めなかったとき（PHPサーバーが動いていない・公開先に API が無い等）は内蔵データのまま続ける。
export async function loadProducts(): Promise<"db" | "builtin"> {
  // 公開ページから localhost・https→http には接続しない（見ている人の PC を探りに行かない）。
  if (!reachableUrl(PRODUCTS_API_URL)) {
    console.info("[products] 商品APIに接続できない設定のため、内蔵の商品データを使います:", PRODUCTS_API_URL);
    return "builtin";
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), API_TIMEOUT_MS);
  try {
    const res = await fetch(PRODUCTS_API_URL, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { products?: ApiProduct[] };
    const list = (json.products ?? []).map(fromApi).filter((p): p is Product => p !== null);
    if (!list.length) throw new Error("商品が0件");
    PRODUCTS = list;
    console.info(`[products] DBから ${list.length} 件の商品を読み込みました`);
    return "db";
  } catch (err) {
    console.warn("[products] DBから読み込めなかったため、内蔵の商品データを使います:", err);
    return "builtin";
  } finally {
    clearTimeout(timer);
  }
}
