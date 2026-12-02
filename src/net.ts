// お店のサイト・商品API など、外部へ接続してよいかの判定（メニュー表示と商品読み込みで共通）。

const isLocalHost = (hostname: string) =>
  hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";

// 接続してよければ URL を、だめなら null を返す。
//  - 公開ページから localhost には接続しない（見ている人自身の PC を指してしまうため）
//  - https のページから http には接続しない（ブラウザにブロックされる）
export function reachableUrl(target: string): URL | null {
  let url: URL;
  try {
    url = new URL(target, location.href);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (isLocalHost(url.hostname) && !isLocalHost(location.hostname)) return null;
  if (location.protocol === "https:" && url.protocol === "http:") return null;
  return url;
}
