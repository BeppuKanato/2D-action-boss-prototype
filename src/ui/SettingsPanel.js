// SettingsPanel.js — キー設定画面（DOMで作る。開いている間ゲームは一時停止）
// 行をクリック → 「キーを押してください」→ 次の入力で割り当て（重複は入れ替え、Escで取消）。
// コントローラーの割り当ても同じ流れ。接続状態（標準/DirectInput）を表示する。
import { ACTIONS, codeLabel, gpLabel } from '../components/input/KeyConfig.js';

export class SettingsPanel {
  // input: InputComponent / onClose: 閉じた時のコールバック
  constructor(scene, input, onClose) {
    this.scene = scene;
    this.input = input;
    this.onClose = onClose;
    this.open = false;
    this.waiting = null; // {action, device: 'kb'|'gp'}
    this._raf = null;
    this._buildDom();
    this._onKeyDown = (e) => this._handleKey(e);
  }

  _buildDom() {
    const parent = this.scene.game.canvas.parentElement || document.body;
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(6,8,14,.78);z-index:30;border-radius:10px;font-family:"Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif;color:#eef1f8;';
    wrap.innerHTML = `
      <div style="background:rgba(14,19,32,.97);border:1.5px solid rgba(255,255,255,.35);border-radius:12px;padding:18px 22px;width:min(480px,92%);max-height:92%;overflow-y:auto;">
        <h2 style="font-size:19px;letter-spacing:.1em;margin-bottom:6px;">キー設定</h2>
        <div data-gpstatus style="font-size:12.5px;color:#aeb8cf;margin-bottom:12px;">コントローラー: 未接続</div>
        <div style="display:flex;gap:10px;padding:2px 0 6px;font-size:12px;color:#aeb8cf;">
          <div style="width:104px;">アクション</div><span style="flex:1;text-align:center;">キーボード</span><span style="flex:1;text-align:center;">コントローラー</span>
        </div>
        <div data-rows></div>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;">
          <button data-reset style="background:transparent;color:#eef1f8;border:1.5px solid rgba(255,255,255,.5);border-radius:999px;padding:9px 22px;font-size:14px;cursor:pointer;">初期設定に戻す</button>
          <button data-close style="background:#ffd166;color:#1a1f2e;border:none;border-radius:999px;padding:9px 22px;font-size:14px;font-weight:700;cursor:pointer;">閉じる</button>
        </div>
      </div>`;
    parent.appendChild(wrap);
    this.dom = wrap;
    this.rowsEl = wrap.querySelector('[data-rows]');
    this.statusEl = wrap.querySelector('[data-gpstatus]');
    wrap.querySelector('[data-close]').addEventListener('click', () => this.close());
    wrap.querySelector('[data-reset]').addEventListener('click', () => {
      this.input.config.reset();
      this.waiting = null;
      this._renderRows();
      this.input.touch.refreshLabels();
    });
  }

  show() {
    if (this.open) return;
    this.open = true;
    this.waiting = null;
    this.input.clear();
    this.input.setEnabled(false);
    this.scene.scene.pause(); // ゲームを止める（DOM側は動き続ける）
    this.dom.style.display = 'flex';
    this._renderRows();
    window.addEventListener('keydown', this._onKeyDown, true);
    const loop = () => {
      if (!this.open) return;
      this.statusEl.textContent = this.input.gamepad.statusText();
      if (this.waiting && this.waiting.device === 'gp') {
        const idx = this.input.gamepad.captureNewButton();
        if (idx >= 0) {
          this.input.config.assignGp(this.waiting.action, idx);
          this.waiting = null;
          this._renderRows();
        }
      } else {
        this.input.gamepad.captureNewButton(); // 押下状態だけ更新
      }
      this._raf = requestAnimationFrame(loop);
    };
    loop();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.waiting = null;
    this.dom.style.display = 'none';
    window.removeEventListener('keydown', this._onKeyDown, true);
    if (this._raf) cancelAnimationFrame(this._raf);
    this.input.clear();
    this.input.setEnabled(true);
    this.scene.scene.resume();
    if (this.onClose) this.onClose();
  }

  _handleKey(e) {
    if (this.waiting && this.waiting.device === 'kb') {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') this.input.config.assignKb(this.waiting.action, e.code);
      this.waiting = null;
      this._renderRows();
      this.input.touch.refreshLabels();
    } else if (e.code === 'Escape') {
      if (this.waiting) { this.waiting = null; this._renderRows(); }
      else this.close();
    }
  }

  _renderRows() {
    const cfg = this.input.config;
    const std = this.input.gamepad.isStandard();
    this.rowsEl.innerHTML = '';
    for (const a of ACTIONS) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.12);';
      const name = document.createElement('div');
      name.style.cssText = 'width:104px;font-size:14px;';
      name.textContent = a.name;
      row.appendChild(name);
      row.appendChild(this._cell(a.key, 'kb',
        (this.waiting?.action === a.key && this.waiting?.device === 'kb')
          ? 'キーを押してください' : codeLabel(cfg.kb[a.key])));
      row.appendChild(this._cell(a.key, 'gp',
        (this.waiting?.action === a.key && this.waiting?.device === 'gp')
          ? 'ボタンを押してください' : gpLabel(cfg.gp[a.key], a.key, false, std)));
      this.rowsEl.appendChild(row);
    }
  }

  _cell(action, device, label) {
    const btn = document.createElement('button');
    const waiting = this.waiting?.action === action && this.waiting?.device === device;
    btn.style.cssText = `flex:1;background:${waiting ? 'rgba(80,64,20,.9)' : 'rgba(24,32,52,.9)'};color:${waiting ? '#ffd166' : '#eef1f8'};border:1.5px solid ${waiting ? '#ffd166' : 'rgba(255,255,255,.35)'};border-radius:8px;padding:7px 6px;font-size:13.5px;cursor:pointer;text-align:center;`;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      this.waiting = waiting ? null : { action, device };
      this._renderRows();
    });
    return btn;
  }

  destroy() {
    if (this.open) this.close();
    this.dom.remove();
  }
}
export default SettingsPanel;
