// InputComponent.js — 入力の窓口（キーボード／コントローラー／タッチを統合）
// 使い方: update(dt) を毎フレーム呼ぶ。isDown / justPressed / buffered で読む。
// labelFor(action) は最後に使った機器に合わせたボタン名を返す（プロンプト表示用）。
import { KeyConfig, ACTION_KEYS, codeLabel } from './KeyConfig.js';
import { KeyboardInput } from './KeyboardInput.js';
import { GamepadInput } from './GamepadInput.js';
import { TouchInput } from './TouchInput.js';
import { TUNING } from '../../data/tuning.js';

export class InputComponent {
  constructor(scene) {
    this.config = new KeyConfig();
    this.lastDevice = 'keyboard'; // 'keyboard' | 'gamepad' | 'touch'
    this.keyboard = new KeyboardInput(this.config, () => { this.lastDevice = 'keyboard'; });
    this.gamepad = new GamepadInput(this.config, () => { this.lastDevice = 'gamepad'; });
    this.touch = new TouchInput(scene, this.config, () => { this.lastDevice = 'touch'; });
    this.down = {};    // 現在の押下状態
    this.prev = {};    // 前フレームの押下状態
    this.buffer = {};  // 先行入力の残り時間
    this._just = {};   // このフレームで押されたか（短いタップ含む）
    this.enabled = true;
  }

  update(dt) {
    this.gamepad.poll();
    this._just = {};
    for (const k of ACTION_KEYS) {
      const merged = this.enabled && (this.keyboard.isDown(k) || this.gamepad.isDown(k) || this.touch.isDown(k));
      this.prev[k] = !!this.down[k];
      this.down[k] = merged;
      const pending = this.enabled && this.keyboard.consumePending(k);
      if ((merged && !this.prev[k]) || pending) { this.buffer[k] = TUNING.INPUT_BUFFER_TIME; this._just[k] = true; }
      else if (this.buffer[k] > 0) this.buffer[k] = Math.max(0, this.buffer[k] - dt);
    }
  }

  isDown(action) { return !!this.down[action]; }
  justPressed(action) { return !!this._just[action]; }
  // 押した瞬間、または先行入力が残っているか
  buffered(action) { return this.justPressed(action) || (this.buffer[action] || 0) > 0; }
  consume(action) { this.buffer[action] = 0; }
  clear() {
    this.keyboard.clear(); this.gamepad.clear(); this.touch.clear();
    this.down = {}; this.prev = {}; this.buffer = {};
  }

  // プロンプトに出すボタン名（最後に使った機器に追従）
  labelFor(action) {
    if (this.lastDevice === 'gamepad') return this.gamepad.labelFor(action, true);
    return codeLabel(this.config.kb[action]);
  }

  setEnabled(on) {
    this.enabled = on;
    this.keyboard.enabled = on;
    if (!on) this.clear();
  }

  destroy() { this.keyboard.destroy(); }
}
export default InputComponent;
