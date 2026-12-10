// DebugPanel.js — モーションデバッグの操作パネル（DOM。SettingsPanel と同じ作り）
// キャラ／モーション選択・再生制御・表示切替だけを受け持ち、再生そのものは DebugScene が行う。
import { CHARACTERS } from '../scenes/DebugMotions.js';

const BTN = 'background:rgba(24,32,52,.9);color:#eef1f8;border:1.5px solid rgba(255,255,255,.35);border-radius:8px;padding:6px 10px;font-size:13px;cursor:pointer;';
const BTN_ON = 'background:#ffd166;color:#1a1f2e;border:1.5px solid #ffd166;border-radius:8px;padding:6px 10px;font-size:13px;font-weight:700;cursor:pointer;';
const HEAD = 'font-size:12px;color:#aeb8cf;letter-spacing:.08em;margin:12px 0 5px;';

export class DebugPanel {
  // cb: { onCharacter(key), onMotion(id), onPlayPause(), onStep(dir), onRestart(),
  //       onSpeed(v), onFlip(), onHitbox(), onFx(), onClose() }
  constructor(scene, cb) {
    this.cb = cb;
    this.charKey = 'player';
    this.motionId = null;
    this.playing = true;
    this.speed = 1;
    this.flipped = false;
    this.showHitbox = true;
    this.showFx = true;
    this._buildDom(scene);
  }

  _buildDom(scene) {
    const parent = scene.game.canvas.parentElement || document.body;
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;top:0;right:0;bottom:0;width:min(360px,46%);z-index:40;background:rgba(10,14,24,.94);border-left:1.5px solid rgba(255,255,255,.3);border-radius:0 10px 10px 0;padding:14px 16px;overflow-y:auto;font-family:"Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif;color:#eef1f8;';
    wrap.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <h2 style="font-size:17px;letter-spacing:.08em;">モーションデバッグ</h2>
        <button data-close style="${BTN_ON}">閉じる (F2)</button>
      </div>
      <div style="${HEAD}">キャラ</div>
      <div data-chars style="display:flex;gap:6px;flex-wrap:wrap;"></div>
      <div style="${HEAD}">モーション</div>
      <div data-motions style="max-height:168px;overflow-y:auto;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:4px;"></div>
      <div style="${HEAD}">再生</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button data-play style="${BTN_ON}">一時停止</button>
        <button data-prev style="${BTN}">◀ 前コマ</button>
        <button data-next style="${BTN}">次コマ ▶</button>
        <button data-restart style="${BTN}">最初から</button>
      </div>
      <div style="${HEAD}">速度</div>
      <div data-speeds style="display:flex;gap:6px;"></div>
      <div style="${HEAD}">表示</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button data-flip style="${BTN}">向き反転</button>
        <button data-hitbox style="${BTN_ON}">判定表示</button>
        <button data-fx style="${BTN_ON}">エフェクト</button>
      </div>
      <div style="${HEAD}">情報</div>
      <div data-info style="font-size:13px;line-height:1.65;background:rgba(24,32,52,.7);border-radius:8px;padding:8px 10px;min-height:96px;"></div>
      <div style="font-size:11.5px;color:#8b96b0;margin-top:10px;line-height:1.6;">
        Space: 再生/停止　←→: コマ送り　F2/Esc: 閉じる<br>
        赤: 攻撃判定　黄: 中心線　水色: スプライト範囲
      </div>`;
    parent.appendChild(wrap);
    this.dom = wrap;

    const charsEl = wrap.querySelector('[data-chars]');
    this.charBtns = {};
    for (const c of CHARACTERS) {
      const b = document.createElement('button');
      b.textContent = c.name;
      b.style.cssText = BTN;
      b.addEventListener('click', () => this.cb.onCharacter(c.key));
      charsEl.appendChild(b);
      this.charBtns[c.key] = b;
    }

    this.motionsEl = wrap.querySelector('[data-motions]');
    this.infoEl = wrap.querySelector('[data-info]');
    this.playBtn = wrap.querySelector('[data-play]');
    this.playBtn.addEventListener('click', () => this.cb.onPlayPause());
    wrap.querySelector('[data-prev]').addEventListener('click', () => this.cb.onStep(-1));
    wrap.querySelector('[data-next]').addEventListener('click', () => this.cb.onStep(1));
    wrap.querySelector('[data-restart]').addEventListener('click', () => this.cb.onRestart());

    const speedsEl = wrap.querySelector('[data-speeds]');
    this.speedBtns = {};
    for (const v of [0.25, 0.5, 1, 2]) {
      const b = document.createElement('button');
      b.textContent = `${v}x`;
      b.style.cssText = BTN;
      b.addEventListener('click', () => this.cb.onSpeed(v));
      speedsEl.appendChild(b);
      this.speedBtns[v] = b;
    }

    this.flipBtn = wrap.querySelector('[data-flip]');
    this.hitboxBtn = wrap.querySelector('[data-hitbox]');
    this.fxBtn = wrap.querySelector('[data-fx]');
    this.flipBtn.addEventListener('click', () => this.cb.onFlip());
    this.hitboxBtn.addEventListener('click', () => this.cb.onHitbox());
    this.fxBtn.addEventListener('click', () => this.cb.onFx());
    wrap.querySelector('[data-close]').addEventListener('click', () => this.cb.onClose());
  }

  setCharacter(key) {
    this.charKey = key;
    for (const [k, b] of Object.entries(this.charBtns)) b.style.cssText = k === key ? BTN_ON : BTN;
  }

  // motions: { sequences, anims }
  setMotions(motions) {
    this.motionsEl.innerHTML = '';
    this.motionBtns = {};
    const addGroup = (title, list) => {
      if (!list.length) return;
      const h = document.createElement('div');
      h.textContent = title;
      h.style.cssText = 'font-size:11.5px;color:#aeb8cf;padding:5px 6px 2px;';
      this.motionsEl.appendChild(h);
      for (const m of list) {
        const b = document.createElement('button');
        b.textContent = m.label;
        b.style.cssText = 'display:block;width:100%;text-align:left;background:transparent;color:#eef1f8;border:none;border-radius:6px;padding:5px 8px;font-size:13px;cursor:pointer;';
        b.addEventListener('click', () => this.cb.onMotion(m.id));
        this.motionsEl.appendChild(b);
        this.motionBtns[m.id] = b;
      }
    };
    addGroup('攻撃・行動（判定・エフェクト付き）', motions.sequences);
    addGroup('アニメーション単体', motions.anims);
    this._highlightMotion();
  }

  setMotion(id) {
    this.motionId = id;
    this._highlightMotion();
  }

  _highlightMotion() {
    if (!this.motionBtns) return;
    for (const [id, b] of Object.entries(this.motionBtns)) {
      const on = id === this.motionId;
      b.style.background = on ? '#ffd166' : 'transparent';
      b.style.color = on ? '#1a1f2e' : '#eef1f8';
      b.style.fontWeight = on ? '700' : '400';
    }
  }

  setPlaying(playing) {
    this.playing = playing;
    this.playBtn.textContent = playing ? '一時停止' : '再生';
    this.playBtn.style.cssText = playing ? BTN_ON : BTN;
  }

  setSpeed(v) {
    this.speed = v;
    for (const [k, b] of Object.entries(this.speedBtns)) b.style.cssText = Number(k) === v ? BTN_ON : BTN;
  }

  setToggles(flipped, showHitbox, showFx) {
    this.flipped = flipped;
    this.showHitbox = showHitbox;
    this.showFx = showFx;
    this.flipBtn.style.cssText = flipped ? BTN_ON : BTN;
    this.hitboxBtn.style.cssText = showHitbox ? BTN_ON : BTN;
    this.fxBtn.style.cssText = showFx ? BTN_ON : BTN;
  }

  setInfo(html) {
    this.infoEl.innerHTML = html;
  }

  destroy() {
    this.dom.remove();
  }
}
export default DebugPanel;
