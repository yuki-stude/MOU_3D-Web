/// <reference types="vite/client" />

interface ImportMetaEnv {
  // 店員をタップしたときに表示するお店のWebサイトのURL（未設定なら http://localhost:8000/）。
  readonly VITE_MENU_SITE_URL?: string;
  // 商品一覧API（お店のDB）のURL（未設定なら http://localhost:8000/api/products.php）。
  readonly VITE_PRODUCTS_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
