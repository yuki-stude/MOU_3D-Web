// DOMオーバーレイ：現在地ピル・ヒント・商品プレビューカード・詳細パネル（使用食材/アレルゲン）・
// バーチャルスティック・ルックパッド。
import { Product, CategoryId, categoryLabel, PRODUCTS, CATEGORIES } from "./products";
import { reachableUrl } from "./net";

// 店員をタップしたときに表示するお店のWebサイト。
// 公開先が変わるときは .env.local に VITE_MENU_SITE_URL=https://... を書いて差し替える。
const MENU_SITE_URL: string = import.meta.env.VITE_MENU_SITE_URL ?? "http://localhost:8000/";

// お店のWebサイトを iframe で表示できるか調べる。できなければ内蔵の商品一覧を出す。
//  - 公開ページから localhost・https→http には接続しない（reachableUrl）
//  - 実際に届くかは、サイトの小さな静的ファイル（favicon）で確かめる。
//    トップページ（index.php）を叩くと訪問記録が増えてしまうため。
async function checkMenuSite(): Promise<boolean> {
  const url = reachableUrl(MENU_SITE_URL);
  if (!url) return false;
  try {
    await fetch(new URL("images/favicon.ico", url), { mode: "no-cors", cache: "no-store", signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}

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

// 設定パネルの BGM／効果音のオン・オフ設定。
export interface AudioControlConfig {
  bgm: boolean;
  sfx: boolean;
  onBgmChange: (on: boolean) => void;
  onSfxChange: (on: boolean) => void;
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
  // 店員に話しかけたときのメニューページ（お店のWebサイトを表示）。
  openMenu(): void;
  // メニューや商品詳細を開いている間は true（この間はキャラクターを動かさない）。
  isModalOpen(): boolean;
  // 設定パネルの移動速度スライダーを接続する。
  bindSpeed(cfg: SpeedControlConfig): void;
  // 設定パネルの BGM／効果音のオン・オフを接続する。
  bindAudio(cfg: AudioControlConfig): void;
}

export function createUI(root: HTMLElement): UI {
  const overlay = document.createElement("div");
  overlay.className = "ui-overlay";
  overlay.innerHTML = `
    <div class="ui-where">🌳 そと</div>
    <div class="ui-hint">ドアをタップして開け、店内へ入ってみよう</div>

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
        <label class="ui-settings__row ui-settings__row--toggle">
          <span class="ui-settings__label">BGM</span>
          <input class="ui-settings__bgm" type="checkbox" />
        </label>
        <label class="ui-settings__row ui-settings__row--toggle">
          <span class="ui-settings__label">効果音（ドアベル）</span>
          <input class="ui-settings__sfx" type="checkbox" />
        </label>
        <div class="ui-settings__hint">ⓘ この3Dマップは実際のお店と周辺を参考にしたイメージです。建物の形・配置・距離・商品の見た目などは実物と異なります。紹介している商品は現在販売しているとは限りません。</div>
      </div>
    </div>

    <div class="ui-card" hidden>
      <img class="ui-card__img" alt="" />
      <div class="ui-card__body">
        <div class="ui-card__label">SPOTLIGHT</div>
        <div class="ui-card__name"></div>
        <div class="ui-card__price"><b></b></div>
        <div class="ui-card__tap">タップで使用食材・アレルゲン ▶</div>
        <div class="ui-card__sale">※ 現在販売しているとは限りません</div>
      </div>
    </div>

    <div class="ui-menu" hidden>
      <div class="ui-menu__panel" role="dialog" aria-label="メニュー">
        <div class="ui-menu__head">
          <div class="ui-menu__avatar" aria-hidden="true">🧑‍🍳</div>
          <div class="ui-menu__bubble">いらっしゃいませ！ メニューはこちらです。<br /><small>※ 季節・時期により、販売していない商品もあります。</small></div>
          <a class="ui-menu__external" target="_blank" rel="noopener noreferrer">新しいタブで開く ↗</a>
          <button class="ui-menu__close" aria-label="閉じる">×</button>
        </div>
        <!-- sandbox：お店のサイトに必要な機能だけ許可する。
             3Dサイト全体を別ページへ移動させる権限（allow-top-navigation）は与えない。
             allow-same-origin も与えない（スクリプトと同時に許可すると sandbox を外せてしまうため）。
             その分、iframe 内ではお店のサイトの Cookie（ログイン・訪問記録のセッション）は使えない。 -->
        <iframe class="ui-menu__frame" title="カフェ＆ケーキラボ ムー メニュー" hidden
          sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
          referrerpolicy="strict-origin-when-cross-origin"></iframe>
        <div class="ui-menu__list" hidden>
          <div class="ui-menu__tabs" role="tablist"></div>
          <div class="ui-menu__grid"></div>
        </div>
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
          <div class="ui-detail__note ui-detail__note--sale">※ この商品は現在販売しているとは限りません。季節・時期により取り扱いが異なります。</div>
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
        <p class="ui-intro__notice">
          <b>ⓘ この3Dマップはイメージです</b><br />
          実際のお店と周辺を参考に作っていますが、建物の形・内装・配置・距離・商品の見た目などは実物と異なります。<br />
          また、紹介している商品は<b>現在販売しているとは限りません</b>（季節・時期により異なります）。
        </p>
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

  // メニューページ：お店のWebサイト（webSaito）を iframe で重ねて表示する。
  // サイトに届かないとき（公開ページなど）は、内蔵の商品一覧（カテゴリのタブ＋カード）を代わりに出す。
  const menuEl = $<HTMLDivElement>(".ui-menu");
  const menuFrame = $<HTMLIFrameElement>(".ui-menu__frame");
  const menuExternal = $<HTMLAnchorElement>(".ui-menu__external");
  const menuList = $<HTMLDivElement>(".ui-menu__list");
  const menuTabs = $<HTMLDivElement>(".ui-menu__tabs");
  const menuGrid = $<HTMLDivElement>(".ui-menu__grid");
  menuExternal.href = MENU_SITE_URL;
  menuExternal.hidden = true;

  // 起動時に裏で一度だけ調べておく（店員に話しかける頃には結果が出ている）。
  const menuSiteAvailable = checkMenuSite();

  // ---- 内蔵の商品一覧 ----
  let menuCategory: CategoryId | "all" = "all";
  const renderMenuList = () => {
    for (const tab of menuTabs.children) {
      const active = (tab as HTMLElement).dataset.cat === menuCategory;
      tab.classList.toggle("ui-menu__tab--active", active);
      tab.setAttribute("aria-selected", String(active));
    }
    menuGrid.innerHTML = "";
    for (const p of PRODUCTS) {
      if (menuCategory !== "all" && p.category !== menuCategory) continue;
      const item = document.createElement("button");
      item.type = "button";
      item.className = "ui-menu__item";
      const media = document.createElement("div");
      media.className = "ui-menu__media";
      if (p.img) {
        const img = document.createElement("img");
        img.src = p.img;
        img.alt = "";
        img.loading = "lazy";
        media.appendChild(img);
      } else {
        media.textContent = CATEGORY_EMOJI[p.category];
      }
      const name = document.createElement("div");
      name.className = "ui-menu__name";
      name.textContent = p.name;
      const price = document.createElement("div");
      price.className = "ui-menu__price";
      price.textContent = p.price;
      item.append(media, name, price);
      item.addEventListener("click", () => openDetail(p)); // 詳細パネルを一覧の上に重ねて開く
      menuGrid.appendChild(item);
    }
    menuGrid.scrollTop = 0;
  };
  for (const c of [{ id: "all" as const, label: "すべて" }, ...CATEGORIES]) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "ui-menu__tab";
    tab.setAttribute("role", "tab");
    tab.dataset.cat = c.id;
    tab.textContent = c.id === "all" ? c.label : `${CATEGORY_EMOJI[c.id]} ${c.label}`;
    tab.addEventListener("click", () => {
      menuCategory = c.id;
      renderMenuList();
    });
    menuTabs.appendChild(tab);
  }

  const openMenu = async () => {
    menuEl.hidden = false;
    const siteOk = await menuSiteAvailable;
    if (menuEl.hidden) return; // 調べている間に閉じられた
    menuFrame.hidden = !siteOk;
    menuExternal.hidden = !siteOk;
    menuList.hidden = siteOk;
    if (siteOk) {
      // 初めて開いたときだけ読み込み、閉じても中身は保持する（開くたびに再読み込みしない）。
      if (!menuFrame.src) menuFrame.src = MENU_SITE_URL;
    } else {
      menuCategory = "all";
      renderMenuList();
    }
  };
  const closeMenu = () => {
    menuEl.hidden = true;
  };
  $<HTMLButtonElement>(".ui-menu__close").addEventListener("click", closeMenu);
  menuEl.addEventListener("click", (e) => {
    if (e.target === menuEl) closeMenu(); // 背景クリックで閉じる
  });

  // Esc で手前のパネルから閉じる（詳細 → メニュー）。
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!detailEl.hidden) closeDetail();
    else if (!menuEl.hidden) closeMenu();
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
    openMenu,
    isModalOpen() {
      return !menuEl.hidden || !detailEl.hidden;
    },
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
    bindAudio(cfg) {
      const bgmInput = $<HTMLInputElement>(".ui-settings__bgm");
      const sfxInput = $<HTMLInputElement>(".ui-settings__sfx");
      bgmInput.checked = cfg.bgm;
      sfxInput.checked = cfg.sfx;
      bgmInput.addEventListener("change", () => cfg.onBgmChange(bgmInput.checked));
      sfxInput.addEventListener("change", () => cfg.onSfxChange(sfxInput.checked));
    },
  };
}
