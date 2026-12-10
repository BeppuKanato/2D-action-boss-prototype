// KeyboardInput.js — キーボードの読み取り（e.code で判定、割り当ては KeyConfig）
// 設定画面が開いている間は enabled=false にして割り当て取得に譲る。
export class KeyboardInput {
  constructor(keyConfig, onUse) {
    this.config = keyConfig;
    this.onUse = onUse;          // 入力があった時に呼ばれる（最後に使った機器の記録用）
    this.state = {};             // action -> 押されているか
    this.pending = {};           // フレーム間に起きた押下（短いタップを取りこぼさないため）
    this.enabled = true;
    this._down = (e) => {
      if (!this.enabled) return;
      const action = this.config.kbActionFor(e.code);
      if (!action) return;
      this.state[action] = true;
      if (!e.repeat) this.pending[action] = true;
      if (this.onUse) this.onUse();
      if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab') e.preventDefault();
    };
    this._up = (e) => {
      const action = this.config.kbActionFor(e.code);
      if (action) this.state[action] = false;
    };
    this._blur = () => { this.state = {}; };
    window.addEventListener('keydown', this._down);
    window.addEventListener('keyup', this._up);
    window.addEventListener('blur', this._blur);
  }

  isDown(action) { return !!this.state[action]; }
  consumePending(action) { const v = !!this.pending[action]; this.pending[action] = false; return v; }
  clear() { this.state = {}; this.pending = {}; }

  destroy() {
    window.removeEventListener('keydown', this._down);
    window.removeEventListener('keyup', this._up);
    window.removeEventListener('blur', this._blur);
  }
}
export default KeyboardInput;
