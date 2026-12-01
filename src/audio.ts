// 効果音（ドアベル）と BGM。
// 音声ファイルは使わず、Web Audio API でその場で合成する（著作権の心配が無く、読み込みも不要）。
// ブラウザは操作前の自動再生を禁止しているので、最初のクリック／キー入力で音を有効にする。

const STORAGE_BGM = "mou3d.bgm";
const STORAGE_SFX = "mou3d.sfx";

const BGM_VOLUME = 0.16;   // 店内での BGM の大きさ
const BGM_OUTSIDE = 0.35;  // 店外では店内の何倍にするか（店から漏れ聞こえる程度）
const SFX_VOLUME = 0.5;

export interface GameAudio {
  readonly bgmEnabled: boolean;
  readonly sfxEnabled: boolean;
  setBgmEnabled(on: boolean): void;
  setSfxEnabled(on: boolean): void;
  // 店内にいるか（BGM の音量を切り替える）。
  setInside(inside: boolean): void;
  // ドアの「カラン、コロン」。strength は 0〜1（閉めるときは小さめに）。
  playDoorBell(strength?: number): void;
}

const mtof = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

const readFlag = (key: string, fallback: boolean) => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === "1";
  } catch {
    return fallback;
  }
};
const writeFlag = (key: string, on: boolean) => {
  try {
    localStorage.setItem(key, on ? "1" : "0");
  } catch {
    /* 保存できない環境（プライベートモード等）では毎回既定値に戻るだけ */
  }
};

// ---- BGM の譜面：テンポ76、8分音符単位、4小節のコード進行（F: Fmaj7 → Dm7 → Gm7 → C9）----
const STEP_SEC = 60 / 76 / 2;
const CHORDS = [
  { bass: 41, tones: [53, 57, 60, 64] }, // Fmaj7
  { bass: 38, tones: [50, 53, 57, 60] }, // Dm7
  { bass: 43, tones: [55, 58, 62, 65] }, // Gm7
  { bass: 36, tones: [52, 55, 58, 62] }, // C9（ルート省略）
];
// 1小節8ステップのメロディ。数字はそのコードの何番目の音か（-1 は休み）。
// 4小節ごとにずらして組み合わせるので、16小節で一巡する。
const MELODY = [
  [3, -1, 2, -1, 1, 2, -1, -1],
  [-1, 2, -1, 3, -1, 1, 0, -1],
  [2, -1, 3, 2, -1, -1, 1, -1],
  [-1, -1, 3, -1, 2, 1, -1, 0],
];

export function createAudio(): GameAudio {
  let ctx: AudioContext | null = null;
  let bgmBus!: GainNode;
  let sfxBus!: GainNode;
  let melodyBus!: GainNode;

  let bgmEnabled = readFlag(STORAGE_BGM, true);
  let sfxEnabled = readFlag(STORAGE_SFX, true);
  let inside = false;

  let timer: number | undefined;
  let nextTime = 0;
  let step = 0;

  // 音の出口を組み立てる（最初に音を出すときに1回だけ）。
  const ensure = (): AudioContext | null => {
    if (ctx) return ctx;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();

    const master = ctx.createDynamicsCompressor(); // 音が重なっても割れないように
    master.connect(ctx.destination);

    bgmBus = ctx.createGain();
    bgmBus.gain.value = 0;
    const soft = ctx.createBiquadFilter(); // 高音を少し丸めて、やわらかい音に
    soft.type = "lowpass";
    soft.frequency.value = 2600;
    bgmBus.connect(soft);
    soft.connect(master);

    // メロディには軽いエコーをかける
    melodyBus = ctx.createGain();
    melodyBus.connect(bgmBus);
    const delay = ctx.createDelay(1);
    delay.delayTime.value = STEP_SEC * 1.5;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.28;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    melodyBus.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(bgmBus);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_VOLUME;
    sfxBus.connect(master);
    return ctx;
  };

  // 1音鳴らす（立ち上がり attack 秒 → dur 秒かけて消える）。
  const tone = (dest: AudioNode, freq: number, t: number, dur: number, peak: number, type: OscillatorType, attack = 0.01) => {
    const c = ctx!;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  };

  // ---- BGM ----
  const playStep = (s: number, t: number) => {
    const bar = Math.floor(s / 8);
    const pos = s % 8;
    const cycle = Math.floor(bar / 4);
    const chord = CHORDS[bar % 4];

    if (pos === 0) {
      // エレピ風の和音＋ベース
      for (const m of chord.tones) {
        tone(bgmBus, mtof(m), t, 2.8, 0.045, "triangle", 0.02);
        tone(bgmBus, mtof(m + 12), t, 1.6, 0.01, "sine", 0.02);
      }
      tone(bgmBus, mtof(chord.bass), t, 1.2, 0.2, "sine", 0.015);
    }
    if (pos === 4) tone(bgmBus, mtof(chord.bass + 7), t, 0.9, 0.14, "sine", 0.015);
    if (pos === 5) for (const m of chord.tones) tone(bgmBus, mtof(m), t, 1.2, 0.025, "triangle", 0.02);

    const idx = MELODY[(bar + cycle) % 4][pos];
    if (idx >= 0) {
      const f = mtof(chord.tones[idx] + 12);
      tone(melodyBus, f, t, 1.1, 0.06, "sine", 0.005);
      tone(melodyBus, f * 3, t, 0.4, 0.008, "sine", 0.005); // 鉄琴っぽいきらめき
    }
  };

  // 少し先までの音を予約しておく（タイマーの遅れで音がずれないように）。
  const schedule = () => {
    if (!ctx) return;
    if (nextTime < ctx.currentTime - 0.1) nextTime = ctx.currentTime + 0.05; // 大きく遅れたら追いかけずに仕切り直す
    while (nextTime < ctx.currentTime + 0.25) {
      playStep(step, nextTime);
      step++;
      nextTime += STEP_SEC;
    }
  };

  const bgmTarget = () => (bgmEnabled ? BGM_VOLUME * (inside ? 1 : BGM_OUTSIDE) : 0);

  const updateBgm = () => {
    if (!ctx) return;
    bgmBus.gain.setTargetAtTime(bgmTarget(), ctx.currentTime, 0.6); // なめらかに音量を変える
    if (bgmEnabled && timer === undefined) {
      step = 0;
      nextTime = ctx.currentTime + 0.1;
      timer = window.setInterval(schedule, 50);
    } else if (!bgmEnabled && timer !== undefined) {
      // フェードアウトし終わってから止める
      const t = timer;
      window.setTimeout(() => {
        if (!bgmEnabled && timer === t) {
          window.clearInterval(t);
          timer = undefined;
        }
      }, 2500);
    }
  };

  // ---- 効果音：ドアベル ----
  // 金属のベルらしく、整数倍でない倍音を重ねて余韻を残す。
  const bell = (t: number, f: number, amp: number) => {
    const partials: [ratio: number, gain: number, decay: number][] = [
      [1, 1, 1.4],
      [2.76, 0.45, 0.9],
      [5.4, 0.22, 0.5],
      [8.93, 0.08, 0.25],
    ];
    for (const [ratio, gain, decay] of partials) tone(sfxBus, f * ratio, t, decay, 0.18 * amp * gain, "sine", 0.002);
  };

  const playDoorBell = (strength = 1) => {
    if (!sfxEnabled) return;
    const c = ensure();
    if (!c) return;
    if (c.state === "suspended") void c.resume();
    const t0 = c.currentTime + 0.01;
    // 小さなベルがいくつかぶつかり合う「カラン、コロン」
    const hits: [dt: number, freq: number, amp: number][] = [
      [0, 1568, 1],
      [0.11, 1319, 0.8],
      [0.27, 1760, 0.55],
      [0.43, 1397, 0.35],
    ];
    for (const [dt, f, a] of hits) bell(t0 + dt, f * (1 + (Math.random() - 0.5) * 0.01), a * strength);
  };

  // ---- 自動再生の解除・タブ切り替え ----
  const unlock = () => {
    const c = ensure();
    if (!c) return;
    if (c.state === "suspended" && document.visibilityState === "visible") void c.resume();
    updateBgm();
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);

  // 別タブに切り替えたら止め、戻ったら再開する。
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.visibilityState === "hidden") void ctx.suspend();
    else void ctx.resume();
  });

  return {
    get bgmEnabled() {
      return bgmEnabled;
    },
    get sfxEnabled() {
      return sfxEnabled;
    },
    setBgmEnabled(on) {
      bgmEnabled = on;
      writeFlag(STORAGE_BGM, on);
      updateBgm();
    },
    setSfxEnabled(on) {
      sfxEnabled = on;
      writeFlag(STORAGE_SFX, on);
    },
    setInside(v) {
      if (v === inside) return;
      inside = v;
      updateBgm();
    },
    playDoorBell,
  };
}
