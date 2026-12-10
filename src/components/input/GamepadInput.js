// GamepadInput.js — コントローラーの読み取り（毎フレーム poll で取得）
// 左スティック（デッドゾーン0.35）と十字キーの両方で移動できる。
import { ACTION_KEYS, gpLabel } from './KeyConfig.js';
import { TUNING } from '../../data/tuning.js';

export class GamepadInput {
  constructor(keyConfig, onUse) {
    this.config = keyConfig;
    this.onUse = onUse;
    this.state = {};
    this.prevButtons = [];   // 割り当て取得（押した瞬間）用
    this.pad = null;
  }

  activePad() {
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const p of pads) if (p && p.connected) return p;
    } catch (e) {}
    return null;
  }

  isStandard() {
    const gp = this.activePad();
    return !gp || gp.mapping === 'standard'; // 未接続時は標準表記に寄せる
  }

  labelFor(actionKey, forPrompt) {
    return gpLabel(this.config.gp[actionKey], actionKey, forPrompt, this.isStandard());
  }

  // 設定画面用: 接続状態の説明文
  statusText() {
    const gp = this.activePad();
    if (!gp) return 'コントローラー: 未接続';
    const name = String(gp.id || '').split('(')[0].trim() || gp.id;
    return gp.mapping === 'standard'
      ? `コントローラー: 接続中（${name}）標準マッピング（XInput）`
      : `コントローラー: 接続中（${name}）非標準マッピング（DirectInput）。ボタン番号で表示します。XInputモードに切り替えるとA/B/X/Y表記になります`;
  }

  poll() {
    const gp = this.activePad();
    this.pad = gp;
    const next = {};
    let any = false;
    if (gp) {
      for (const k of ACTION_KEYS) {
        const b = gp.buttons[this.config.gp[k]];
        const down = !!(b && (b.pressed || b.value > 0.5));
        next[k] = down;
        if (down) any = true;
      }
      const ax = (gp.axes && gp.axes.length > 0) ? gp.axes[0] : 0;
      if (ax < -TUNING.GAMEPAD_DEADZONE) { next.left = true; any = true; }
      if (ax > TUNING.GAMEPAD_DEADZONE) { next.right = true; any = true; }
      if (any && this.onUse) this.onUse();
    }
    this.state = next;
    return gp;
  }

  // 設定画面用: 新しく押されたボタン番号（なければ -1）
  captureNewButton() {
    const gp = this.activePad();
    let found = -1;
    if (gp && gp.buttons) {
      for (let i = 0; i < gp.buttons.length; i++) {
        const b = gp.buttons[i];
        const dn = !!(b && (b.pressed || b.value > 0.5));
        if (dn && !this.prevButtons[i] && found < 0) found = i;
      }
    }
    this.prevButtons = gp && gp.buttons
      ? Array.from(gp.buttons, b => !!(b && (b.pressed || b.value > 0.5)))
      : [];
    return found;
  }

  isDown(action) { return !!this.state[action]; }
  clear() { this.state = {}; }
}
export default GamepadInput;
