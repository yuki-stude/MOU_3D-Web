// DOMオーバーレイ：現在地ピル・ヒント・商品プレビューカード・詳細パネル（使用食材/アレルゲン）・
// バーチャルスティック・ルックパッド。
import { Product, CategoryId, categoryLabel } from "./products";

const CATEGORY_EMOJI: Record<CategoryId, string> = {
  cake: "🍰",
  tart: "🥧",
  parfait: "🍨",
  kakigori: "🍧",
  yakigashi: "🍪",
  drink: "☕",
};

// 設定パネルの「移動速度」スライダー設定。
export interface SpeedControlConfig {
  min: number;
  max: number;
  step: number;
  value: number;
  format?: (v: number) => string; // 表示用の整形（例: ×1.5）
  onChange: (v: number) => void;
}

export interface UI {
  // input.ts に渡す操作用エレメント。
  stick: HTMLElement;
  knob: HTMLElement;
  // 右側の移動スティック（iPad等の大画面でのみ表示）。
  stickR: HTMLElement;
  knobR: HTMLElement;
  lookpad: HTMLElement;
  setWhere(text: string): void;
  setHint(text: string, show: boolean): void;
  // 近接プレビュー（下部カード）。
  setProduct(p: Product | null): void;
  // 商品クリック時の詳細パネル（使用食材・アレルゲン）。
  openDetail(p: Product): void;
  // 設定パネルの移動速度スライダーを接続する。
  bindSpeed(cfg: SpeedControlConfig): void;
}

export function createUI(root: HTMLElement): UI {
  const overlay = document.createElement("div");
  overlay.className = "ui-overlay";
  overlay.innerHTML = `
    <div class="ui-where">🌳 そと</div>
    <div class="ui-hint">ドアから店内へ入ってみよう</div>

    <button class="ui-settings-btn" aria-label="設定">⚙</button>
    <div class="ui-settings" hidden>
      <div class="ui-settings__panel">
        <div class="ui-settings__head">
          <span>設定</span>
          <button class="ui-settings__close" aria-label="閉じる">×</button>
        </div>
        <label class="ui-settings__row">
          <span class="ui-settings__label">移動速度</span>
          <input class="ui-settings__speed" type="range" />
          <span class="ui-settings__value"></span>
        </label>
        <div class="ui-settings__hint">Shift を押しながらでダッシュ</div>
      </div>
    </div>

    <div class="ui-card" hidden>
      <img class="ui-card__img" alt="" />
      <div class="ui-card__body">
        <div class="ui-card__label">SPOTLIGHT</div>
        <div class="ui-card__name"></div>
        <div class="ui-card__price"><b></b></div>
        <div class="ui-card__tap">タップで使用食材・アレルゲン ▶</div>
      </div>
    </div>

    <div class="ui-detail" hidden>
      <div class="ui-detail__panel">
        <button class="ui-detail__close" aria-label="閉じる">×</button>
        <div class="ui-detail__media">
          <img class="ui-detail__img" alt="" hidden />
          <div class="ui-detail__placeholder"></div>
        </div>
        <div class="ui-detail__content">
          <div class="ui-detail__cat"></div>
          <div class="ui-detail__name"></div>
          <div class="ui-detail__price"><b></b></div>
          <div class="ui-detail__h">使用食材</div>
          <div class="ui-detail__chips ui-detail__ingredients"></div>
          <div class="ui-detail__h">アレルゲン（特定原材料等・目安）</div>
          <div class="ui-detail__chips ui-detail__allergens"></div>
          <div class="ui-detail__note">※ アレルゲンは使用食材からの自動判定（目安）です。正確な情報は店舗へお問い合わせください。</div>
        </div>
      </div>
    </div>

    <div class="ui-lookpad"></div>
    <div class="ui-stick"><div class="ui-knob"></div></div>
    <div class="ui-stick ui-stick--right"><div class="ui-knob"></div></div>

    <div class="ui-intro">
      <div class="ui-intro__map"></div>
      <div class="ui-intro__card">
        <div class="ui-intro__logo">3D CAFE WALK</div>
        <div class="ui-intro__title">ムー <span>Mou</span></div>
        <div class="ui-intro__addr">📍 奈良・国道25号沿い（畠田藤井線）</div>
        <p class="ui-intro__lead">3Dマップでお店に入って、<br />ショーケースの商品を見てみよう。</p>
        <button class="ui-intro__start">店に入る ▶</button>
        <div class="ui-intro__controls">移動：WASD / 矢印・スティック　／　カメラ：ドラッグ</div>
      </div>
    </div>
  `;
  root.appendChild(overlay);

  const $ = <T extends Element>(sel: string) => overlay.querySelector<T>(sel)!;

  const whereEl = $<HTMLDivElement>(".ui-where");
  const hintEl = $<HTMLDivElement>(".ui-hint");

  // プレビューカード
  const cardEl = $<HTMLDivElement>(".ui-card");
  const cardImg = $<HTMLImageElement>(".ui-card__img");
  const cardName = $<HTMLDivElement>(".ui-card__name");
  const cardPrice = $<HTMLElement>(".ui-card__price b");

  // 詳細パネル
  const detailEl = $<HTMLDivElement>(".ui-detail");
  const detailImg = $<HTMLImageElement>(".ui-detail__img");
  const detailPlaceholder = $<HTMLDivElement>(".ui-detail__placeholder");
  const detailCat = $<HTMLDivElement>(".ui-detail__cat");
  const detailName = $<HTMLDivElement>(".ui-detail__name");
  const detailPrice = $<HTMLElement>(".ui-detail__price b");
  const ingredientsEl = $<HTMLDivElement>(".ui-detail__ingredients");
  const allergensEl = $<HTMLDivElement>(".ui-detail__allergens");

  const renderChips = (container: HTMLElement, list: string[], emptyText: string) => {
    container.innerHTML = "";
    container.classList.toggle("ui-detail__chips--empty", list.length === 0);
    const values = list.length ? list : [emptyText];
    for (const v of values) {
      const span = document.createElement("span");
      span.textContent = v;
      container.appendChild(span);
    }
  };

  const openDetail = (p: Product) => {
    detailCat.textContent = categoryLabel(p.category);
    detailName.textContent = p.name;
    detailPrice.textContent = p.price;
    if (p.img) {
      detailImg.src = p.img;
      detailImg.hidden = false;
      detailPlaceholder.hidden = true;
    } else {
      detailImg.hidden = true;
      detailPlaceholder.hidden = false;
      detailPlaceholder.textContent = CATEGORY_EMOJI[p.category];
    }
    renderChips(ingredientsEl, p.ingredients, "—");
    renderChips(allergensEl, p.allergens, "該当なし（目安）");
    detailEl.hidden = false;
  };

  const closeDetail = () => {
    detailEl.hidden = true;
  };

  $<HTMLButtonElement>(".ui-detail__close").addEventListener("click", closeDetail);
  detailEl.addEventListener("click", (e) => {
    if (e.target === detailEl) closeDetail(); // 背景クリックで閉じる
  });

  // 近接プレビュー中の商品。カードをタップでも詳細を開く。
  let previewProduct: Product | null = null;
  cardEl.addEventListener("click", () => {
    if (previewProduct) openDetail(previewProduct);
  });

  // 設定パネルの開閉と移動速度スライダー。
  const settingsBtn = $<HTMLButtonElement>(".ui-settings-btn");
  const settingsEl = $<HTMLDivElement>(".ui-settings");
  const speedInput = $<HTMLInputElement>(".ui-settings__speed");
  const speedValue = $<HTMLSpanElement>(".ui-settings__value");
  settingsBtn.addEventListener("click", () => {
    settingsEl.hidden = !settingsEl.hidden;
  });
  $<HTMLButtonElement>(".ui-settings__close").addEventListener("click", () => {
    settingsEl.hidden = true;
  });

  // 起動時の案内オーバーレイ（地図つき）。「店に入る」でフェードアウトして閉じる。
  const introEl = $<HTMLDivElement>(".ui-intro");
  $<HTMLButtonElement>(".ui-intro__start").addEventListener("click", () => {
    introEl.classList.add("ui-intro--hide");
    setTimeout(() => {
      introEl.style.display = "none";
    }, 600);
  });

  return {
    stick: $<HTMLDivElement>(".ui-stick"),
    knob: $<HTMLDivElement>(".ui-knob"),
    stickR: $<HTMLDivElement>(".ui-stick--right"),
    knobR: $<HTMLDivElement>(".ui-stick--right .ui-knob"),
    lookpad: $<HTMLDivElement>(".ui-lookpad"),
    setWhere(text) {
      whereEl.textContent = text;
    },
    setHint(text, show) {
      if (text) hintEl.textContent = text;
      hintEl.style.opacity = show ? "0.85" : "0";
    },
    setProduct(p) {
      previewProduct = p;
      if (p) {
        if (p.img) {
          cardImg.src = p.img;
          cardImg.style.display = "block";
        } else {
          cardImg.removeAttribute("src");
          cardImg.style.display = "none";
        }
        cardName.textContent = p.name;
        cardPrice.textContent = p.price;
        cardEl.hidden = false;
      } else {
        cardEl.hidden = true;
      }
    },
    openDetail,
    bindSpeed(cfg) {
      speedInput.min = String(cfg.min);
      speedInput.max = String(cfg.max);
      speedInput.step = String(cfg.step);
      speedInput.value = String(cfg.value);
      const fmt = cfg.format ?? ((v: number) => String(v));
      speedValue.textContent = fmt(cfg.value);
      speedInput.addEventListener("input", () => {
        const v = parseFloat(speedInput.value);
        speedValue.textContent = fmt(v);
        cfg.onChange(v);
      });
    },
  };
}
