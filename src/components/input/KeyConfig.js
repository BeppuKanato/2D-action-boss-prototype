// KeyConfig.js — 入力割り当て表（キーボード／コントローラー）と保存・表示ラベル
// 保存先は localStorage 'bossProtoKeymap'（現行試作と同じキー・形式）。
export const ACTIONS = [
  { key: 'left',    name: '左移動' },
  { key: 'right',   name: '右移動' },
  { key: 'jump',    name: 'ジャンプ' },
  { key: 'slash',   name: '斬る' },
  { key: 'guard',   name: 'ガード' },
  { key: 'counter', name: 'カウンター' },
  { key: 'step',    name: 'ステップ' },
  { key: 'restart', name: 'リスタート' },
];
export const ACTION_KEYS = ACTIONS.map(a => a.key);

// 初期割り当て: 矢印＋ZXC方式（上=ジャンプ、X=ガード押しっぱなし）
export const KB_DEFAULTS = {
  left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp',
  slash: 'KeyZ', guard: 'KeyX', counter: 'KeyC', step: 'ShiftLeft', restart: 'KeyR',
};
// 標準マッピング: A=ジャンプ, X=斬る, B=ステップ, Y=カウンター, L1=ガード, Start=リスタート
export const GP_DEFAULTS = {
  left: 14, right: 15, jump: 0, slash: 2, guard: 4, counter: 3, step: 1, restart: 9,
};

const STORAGE_KEY = 'bossProtoKeymap';

export function normCode(c) {
  if (c === 'ShiftRight') return 'ShiftLeft';
  if (c === 'ControlRight') return 'ControlLeft';
  if (c === 'AltRight') return 'AltLeft';
  return c;
}

// KeyboardEvent.code → 画面表示ラベル
export function codeLabel(c) {
  if (!c) return '-';
  const m = {
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl',
    AltLeft: 'Alt', AltRight: 'Alt', Space: 'Space', Enter: 'Enter',
    Escape: 'Esc', Tab: 'Tab', Backspace: 'BS', MetaLeft: 'Meta', MetaRight: 'Meta',
  };
  if (m[c]) return m[c];
  if (c.startsWith('Key')) return c.slice(3);
  if (c.startsWith('Digit')) return c.slice(5);
  if (c.startsWith('Numpad')) return 'Num' + c.slice(6);
  return c;
}

const GP_STANDARD_LABELS = {
  0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2',
  8: 'Select', 9: 'Start', 10: 'L3', 11: 'R3', 12: '↑', 13: '↓', 14: '←', 15: '→', 16: 'Home',
};

// ボタン番号 → ラベル。非標準（DirectInput）は「ボタン{n+1}」、プロンプト用は "{n+1}"
export function gpLabel(index, actionKey, forPrompt, isStandard) {
  if (isStandard) return GP_STANDARD_LABELS[index] ?? ('B' + index);
  if ((actionKey === 'left' && index === 14) || (actionKey === 'right' && index === 15)) {
    return GP_STANDARD_LABELS[index];
  }
  return forPrompt ? String(index + 1) : ('ボタン' + (index + 1));
}

export class KeyConfig {
  constructor() {
    this.kb = { ...KB_DEFAULTS };
    this.gp = { ...GP_DEFAULTS };
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d && d.kb) for (const k of ACTION_KEYS) {
        if (typeof d.kb[k] === 'string' && d.kb[k]) this.kb[k] = normCode(d.kb[k]);
      }
      if (d && d.gp) for (const k of ACTION_KEYS) {
        const v = d.gp[k];
        if (typeof v === 'number' && v >= 0 && v <= 32) this.gp[k] = v;
      }
    } catch (e) { /* 保存が壊れていても初期値で続行 */ }
  }

  save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ kb: this.kb, gp: this.gp })); } catch (e) {}
  }

  reset() {
    this.kb = { ...KB_DEFAULTS };
    this.gp = { ...GP_DEFAULTS };
    this.save();
  }

  // 重複したら相手と入れ替える（swap）
  assignKb(actionKey, code) {
    code = normCode(code);
    const other = ACTION_KEYS.find(k => k !== actionKey && this.kb[k] === code);
    if (other) { const t = this.kb[other]; this.kb[other] = this.kb[actionKey]; this.kb[actionKey] = t; }
    else this.kb[actionKey] = code;
    this.save();
  }

  assignGp(actionKey, index) {
    const other = ACTION_KEYS.find(k => k !== actionKey && this.gp[k] === index);
    if (other) { const t = this.gp[other]; this.gp[other] = this.gp[actionKey]; this.gp[actionKey] = t; }
    else this.gp[actionKey] = index;
    this.save();
  }

  kbActionFor(code) {
    code = normCode(code);
    return ACTION_KEYS.find(k => this.kb[k] === code) || null;
  }
}
export default KeyConfig;
