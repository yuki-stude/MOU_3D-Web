// 入口。お店のDBから商品データを読み込んでから（読めなければ内蔵データで）3Dマップ本体を起動する。
// ショーケースは起動時に商品一覧から組み立てるので、先に商品を確定させておく必要がある。
import "./style.css";
import { loadProducts } from "./products";

loadProducts().finally(() => import("./app"));
