// キーボード・ポインタ（カメラのドラッグ回転）・バーチャルスティックの入力をまとめる。
// yaw/pitch はカメラ軌道の角度。keys/joy は移動入力。

export interface InputState {
  keys: Record<string, boolean>;
  joyX: number;
  joyY: number;
  yaw: number;
  pitch: number;
}

export interface InputElements {
  // ドラッグでカメラを回す対象（描画キャンバスとルックパッド）。
  dom: HTMLElement;
  lookpad: HTMLElement;
  // バーチャルスティック（複数可。左右に置ける）。どれを操作しても同じ移動入力になる。
  sticks: { stick: HTMLElement; knob: HTMLElement }[];
}

export interface Input extends InputState {
  // false の間は移動入力（キー・スティック）を受け付けない。メニュー等を開いている間に使う。
  setEnabled(enabled: boolean): void;
  dispose(): void;
}

export function createInput(el: InputElements): Input {
  const state: InputState = {
    keys: {},
    joyX: 0,
    joyY: 0,
    yaw: 0,
    pitch: 0.32,
  };

  let enabled = true;

  // 押しっぱなし扱いのキーとスティック入力をすべて離した状態に戻す。
  const releaseAll = () => {
    for (const k of Object.keys(state.keys)) state.keys[k] = false;
    state.joyX = 0;
    state.joyY = 0;
  };

  // --- キーボード ---
  const onKeyDown = (e: KeyboardEvent) => {
    if (!enabled) return;
    state.keys[e.key.toLowerCase()] = true;
    if (["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(e.key.toLowerCase())) {
      e.preventDefault();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    state.keys[e.key.toLowerCase()] = false;
  };
  // iframe（メニューのサイト）や別タブにフォーカスが移ると keyup が届かず、
  // キーが押しっぱなし扱いになるので、フォーカスが外れたら全部離す。
  const onBlur = () => releaseAll();
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  // --- バーチャルスティック（左右どちらでも移動できるよう複数対応） ---
  const stickDisposers: (() => void)[] = [];
  const setupStick = (stickEl: HTMLElement, knobEl: HTMLElement) => {
    let id: number | null = null;
    const move = (e: PointerEvent) => {
      if (!enabled) return;
      const r = stickEl.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      // ノブの可動範囲はスティックの実サイズに比例（CSSで大きくすると自動で広がる）。
      const max = r.width * 0.38;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > max) {
        dx = (dx / len) * max;
        dy = (dy / len) * max;
      }
      knobEl.style.transform = `translate(${dx}px,${dy}px)`;
      state.joyX = dx / max;
      state.joyY = dy / max;
    };
    const end = () => {
      knobEl.style.transform = "translate(0,0)";
      state.joyX = 0;
      state.joyY = 0;
      id = null;
      stickEl.classList.remove("active"); // 離したらスティックを隠す
    };
    const down = (e: PointerEvent) => {
      id = e.pointerId;
      stickEl.classList.add("active"); // 操作中だけ表示
      move(e);
      e.stopPropagation(); // カメラのドラッグ回転に伝播させない
    };
    const winMove = (e: PointerEvent) => {
      if (e.pointerId === id) move(e);
    };
    const winUp = (e: PointerEvent) => {
      if (e.pointerId === id) end();
    };
    stickEl.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", winMove);
    window.addEventListener("pointerup", winUp);
    window.addEventListener("pointercancel", winUp);
    stickDisposers.push(() => {
      stickEl.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", winMove);
      window.removeEventListener("pointerup", winUp);
      window.removeEventListener("pointercancel", winUp);
    });
  };
  for (const s of el.sticks) setupStick(s.stick, s.knob);

  // --- カメラのドラッグ回転 ---
  // スティックの pointerdown は stopPropagation しているのでここには来ない。
  let lookId: number | null = null;
  let lastLX = 0, lastLY = 0;
  const onPointerDown = (e: PointerEvent) => {
    if (e.target === el.dom || e.target === el.lookpad) {
      lookId = e.pointerId;
      lastLX = e.clientX;
      lastLY = e.clientY;
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerId === lookId) {
      state.yaw -= (e.clientX - lastLX) * 0.005;
      state.pitch += (e.clientY - lastLY) * 0.004;
      state.pitch = Math.max(-0.05, Math.min(0.95, state.pitch));
      lastLX = e.clientX;
      lastLY = e.clientY;
    }
  };
  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === lookId) lookId = null;
  };
  window.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);

  const setEnabled = (on: boolean) => {
    if (on === enabled) return;
    enabled = on;
    if (!on) releaseAll();
  };

  const dispose = () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    for (const d of stickDisposers) d();
    window.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
  };

  return Object.assign(state, { setEnabled, dispose });
}
