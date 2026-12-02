import { defineConfig, loadEnv, type Plugin } from "vite";

const originOf = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
};

// 公開用ビルド（npm run build / preview）にだけ Content-Security-Policy を <meta> で入れる。
// ページが読み込んでよい場所を「このサイト自身」と「お店のサイト・商品API」に限定し、
// 万一スクリプトを埋め込まれても外部へ送信・読み込みされにくくする。
// （開発サーバーは Vite がインラインのスクリプトを使うので対象外にしている）
function contentSecurityPolicy(menuSiteUrl: string, productsApiUrl: string): Plugin {
  const menu = originOf(menuSiteUrl);
  const api = originOf(productsApiUrl);
  const sources = (...xs: string[]) => [...new Set(xs.filter(Boolean))].join(" ");
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    `img-src ${sources("'self'", "data:", "blob:", api)}`,  // 商品写真は商品APIと同じ場所から
    `connect-src ${sources("'self'", api, menu)}`,          // 商品API・メニューサイトの接続確認
    `frame-src ${menu || "'none'"}`,                        // 店員のメニュー（お店のサイト）
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");

  return {
    name: "mou-content-security-policy",
    apply: "build",
    transformIndexHtml: () => [
      { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" },
    ],
  };
}

export default defineConfig(({ mode }) => {
  // .env / .env.local などの VITE_ 変数（src 側と同じ既定値）
  const env = loadEnv(mode, ".", "VITE_");
  const menuSiteUrl = env.VITE_MENU_SITE_URL || "http://localhost:8000/";
  const productsApiUrl = env.VITE_PRODUCTS_API_URL || "http://localhost:8000/api/products.php";

  return {
    plugins: [contentSecurityPolicy(menuSiteUrl, productsApiUrl)],
    server: {
      open: true,
    },
  };
});
