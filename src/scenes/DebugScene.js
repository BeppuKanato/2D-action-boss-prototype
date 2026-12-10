// DebugScene.js — モーションデバッグ（キャラごとのモーションをコマ送りで確認する画面）
// ゲーム場面を一時停止して上に重ねる。閉じると元の場面がそのまま再開する。
// モーション目録は DebugMotions（登録表＋攻撃データから自動生成）。操作は DebugPanel（DOM）。
import { TUNING } from '../data/tuning.js';
import { BOSS_CONFIGS } from '../data/attacks.js';
import { ANIMATIONS } from '../assets/animations.js';
import { createStageBackground } from './StageBackground.js';
import { CHARACTERS, buildMotions } from './DebugMotions.js';
import { DebugPanel } from '../ui/DebugPanel.js';

const S = 2.4;                 // 表示倍率（ゲーム内px × S で描く。判定も同じ倍率で合わせる）
const CX = 330;                // 移動範囲の中心X（前進するモーションはこの中心に収まるよう配置する）
const GROUND = TUNING.GROUND_Y;
const ANIM_BY_KEY = new Map(ANIMATIONS.map((a) => [a.key, a]));
const MAX_ADVANCE = 120;       // 前進の表示上限（game px）。超える分は縮小して表示し、実距離を注記する

export class DebugScene extends Phaser.Scene {
  constructor() {
    super('DebugScene');
  }

  create(data = {}) {
    this._data = data;
    this._closed = false;
    this.stageBg = createStageBackground(this);
    this._drawGroundAndRuler();

    this.shadow = this.add.ellipse(CX, GROUND + 8, 26 * 2 * S, 14 * S * 0.6, 0x000000, 0.35).setDepth(10);
    this.sprite = this.add.sprite(CX, GROUND, 'player').setDepth(20);
    this.projectile = this.add.sprite(0, 0, 'boss1').setDepth(30).setVisible(false);
    this.overlay = this.add.graphics().setDepth(70);
    this.fxGfx = this.add.graphics().setDepth(58);
    this.labels = [];
    for (let i = 0; i < 8; i++) {
      this.labels.push(this.add.text(0, 0, '', {
        fontSize: '13px', color: '#ffffff', fontStyle: 'bold',
        stroke: '#10141f', strokeThickness: 3,
      }).setDepth(71).setVisible(false));
    }
    this.fxSprites = {}; // kind -> sprite（使い回す）
    this._boundsCache = new Map();

    this.panel = new DebugPanel(this, {
      onCharacter: (k) => this.selectCharacter(k),
      onMotion: (id) => this.selectMotion(id),
      onPlayPause: () => this.togglePlay(),
      onStep: (d) => this.step(d),
      onRestart: () => this.restart(),
      onSpeed: (v) => this.setSpeed(v),
      onFlip: () => this.setFlip(!this.flipped),
      onHitbox: () => this.setShowHitbox(!this.showHitbox),
      onFx: () => this.setShowFx(!this.showFx),
      onClose: () => this.close(),
    });

    this._onKey = (e) => {
      if (e.code === 'F2' || e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); }
      else if (e.code === 'Space') { e.preventDefault(); e.stopPropagation(); this.togglePlay(); }
      else if (e.code === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); this.step(1); }
      else if (e.code === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); this.step(-1); }
    };
    window.addEventListener('keydown', this._onKey, true);
    this.events.once('shutdown', () => this._cleanup());

    this.playing = true;
    this.speed = 1;
    this.flipped = false;
    this.showHitbox = true;
    this.showFx = true;
    this.t = 0;
    this.frameIndex = -1;

    this.selectCharacter(data.charKey || 'player');

    // 検証用フック
    window.__motionDebug = {
      scene: this,
      state: () => this.debugState(),
      selectCharacter: (k) => this.selectCharacter(k),
      selectMotion: (id) => this.selectMotion(id),
      step: (d) => this.step(d),
      setPlaying: (b) => this.setPlaying(b),
      setSpeed: (v) => this.setSpeed(v),
      setFlip: (b) => this.setFlip(b),
      setHitbox: (b) => this.setShowHitbox(b),
      setFx: (b) => this.setShowFx(b),
      close: () => this.close(),
    };
  }

  _cleanup() {
    window.removeEventListener('keydown', this._onKey, true);
    if (this.panel) this.panel.destroy();
    if (this.stageBg) this.stageBg.destroy();
    if (window.__motionDebug && window.__motionDebug.scene === this) delete window.__motionDebug;
  }

  close() {
    if (this._closed) return;
    this._closed = true;
    const { returnScene, onClose } = this._data;
    if (returnScene) this.scene.resume(returnScene);
    if (onClose) onClose();
    this.scene.stop();
  }

  debugState() {
    const f = this.motion ? this.motion.frames[this.frameIndex] : null;
    return {
      open: !this._closed,
      charKey: this.charKey,
      motionId: this.motion ? this.motion.id : null,
      motionLabel: this.motion ? this.motion.label : null,
      frameIndex: this.frameIndex,
      totalFrames: this.motion ? this.motion.frames.length : 0,
      atlasFrame: f ? f.frame : null,
      animKey: f ? f.animKey : null,
      phase: f ? f.phase : null,
      hitActive: f ? !!f.hitActive : false,
      playing: this.playing,
      speed: this.speed,
      flipped: this.flipped,
      facing: this.facing,
      showHitbox: this.showHitbox,
      showFx: this.showFx,
      t: this.t,
      spriteTexture: this.sprite.texture.key,
      spriteFrame: this.sprite.frame.name,
      motionIds: this.motions ? [...this.motions.sequences, ...this.motions.anims].map((m) => m.id) : [],
    };
  }

  // ---- 選択と再生制御 ----
  selectCharacter(key) {
    this.charKey = key;
    this.ch = CHARACTERS.find((c) => c.key === key);
    this.motions = buildMotions(key);
    this.facing = this.ch.defaultFacing;
    this.flipped = false;
    this.sprite.setTexture(this.ch.atlas)
      .setOrigin(this.ch.originX, this.ch.originY)
      .setScale(this.ch.baseScale * S);
    this.panel.setCharacter(key);
    this.panel.setMotions(this.motions);
    this.panel.setToggles(this.flipped, this.showHitbox, this.showFx);
    const first = this.motions.sequences[0] || this.motions.anims[0];
    if (first) this.selectMotion(first.id);
  }

  selectMotion(id) {
    const all = [...this.motions.sequences, ...this.motions.anims];
    const m = all.find((x) => x.id === id);
    if (!m) return;
    this.motion = m;
    this.t = 0;
    this.frameIndex = -1;
    // 前進量が大きいモーションは表示を縮小し、移動範囲が画面に収まるようにする
    this._totalAdvance = m.posAt(m.totalDur).advanceX || 0;
    this._advScale = this._totalAdvance > MAX_ADVANCE ? MAX_ADVANCE / this._totalAdvance : 1;
    this.panel.setMotion(id);
    this._render(0, true);
  }

  setPlaying(b) {
    this.playing = b;
    this.panel.setPlaying(b);
  }

  togglePlay() { this.setPlaying(!this.playing); }

  step(d) {
    if (!this.motion) return;
    this.setPlaying(false);
    const n = this.motion.frames.length;
    const idx = ((this.frameIndex + d) % n + n) % n;
    this.t = this.motion.frames[idx].t0 + 1e-4;
    this._render(this.t, true);
  }

  restart() {
    this.t = 0;
    this._render(0, true);
  }

  setSpeed(v) {
    this.speed = v;
    this.panel.setSpeed(v);
  }

  setFlip(b) {
    this.flipped = b;
    this.facing = this.ch.defaultFacing * (b ? -1 : 1);
    this.panel.setToggles(this.flipped, this.showHitbox, this.showFx);
    this._render(this.t, true);
  }

  setShowHitbox(b) {
    this.showHitbox = b;
    this.panel.setToggles(this.flipped, this.showHitbox, this.showFx);
    this._render(this.t, true);
  }

  setShowFx(b) {
    this.showFx = b;
    this.panel.setToggles(this.flipped, this.showHitbox, this.showFx);
    this._render(this.t, true);
  }

  update(time, delta) {
    if (!this.motion) return;
    if (this.playing) {
      this.t += (delta / 1000) * this.speed;
      if (this.t >= this.motion.totalDur) this.t %= this.motion.totalDur;
    }
    this._render(this.t, false);
  }

  _frameAt(t) {
    const frames = this.motion.frames;
    for (let i = frames.length - 1; i >= 0; i--) {
      if (t >= frames[i].t0) return i;
    }
    return 0;
  }

  // ---- 描画 ----
  _render(t, force) {
    if (!this.motion) return;
    const idx = this._frameAt(t);
    const frame = this.motion.frames[idx];
    const pos = this.motion.posAt(t);
    const dir = this.facing;
    const dispTotal = this._totalAdvance * this._advScale;
    const cxEff = CX - dir * (dispTotal * S) / 2; // 移動範囲の中心が CX に来る配置
    const sx = cxEff + dir * pos.advanceX * this._advScale * S;
    // 跳躍の高さは画面上端で切れないよう表示を抑える（実測値は情報欄の累計時間で追える）
    this._airYCapped = pos.airY > 80;
    const sy = GROUND - Math.min(pos.airY, 80) * S;
    this._sx = sx; this._sy = sy; this._pos = pos; this._dir = dir;

    this.sprite.setPosition(sx, sy).setFlipX(dir < 0);
    if (idx !== this.frameIndex || force) {
      this.sprite.setFrame(frame.frame);
      this.frameIndex = idx;
      this._updateInfo(frame, idx, t);
    }
    this.shadow.setPosition(sx, GROUND + 8);
    this.shadow.setAlpha(pos.airY > 4 ? 0.18 : 0.35);

    this._renderFx(frame, t);
    this._drawOverlay(frame, t);
  }

  _fxSprite(kind, texture) {
    let s = this.fxSprites[kind];
    if (!s) {
      s = this.add.sprite(0, 0, texture).setDepth(60).setVisible(false);
      this.fxSprites[kind] = s;
    }
    if (s.texture.key !== texture) s.setTexture(texture);
    return s;
  }

  // エフェクト素材のコマを時刻から決める（ゲーム内と同じ frameRate で進む）
  _fxFrameAt(animKey, elapsed) {
    const anim = ANIM_BY_KEY.get(animKey);
    if (!anim) return null;
    const i = Math.floor(elapsed * (anim.frameRate || 16));
    if (i < 0 || i >= anim.frames.length) return null;
    return { atlas: anim.atlas, frame: anim.frames[i] };
  }

  _renderFx(frame, t) {
    const dir = this._dir;
    const sx = this._sx; const sy = this._sy;
    this.fxGfx.clear();
    this.projectile.setVisible(false);
    for (const s of Object.values(this.fxSprites)) s.setVisible(false);
    if (!this.showFx) return;

    // ガードの弧（保持中ずっと出る）
    if (frame.hit && frame.hit.type === 'guard' && frame.hit.arc) {
      const g = this.fxGfx;
      const cx = sx + dir * 2 * S;
      const cy = sy - 33 * S;
      const r = 32 * S;
      g.lineStyle(3 * S, 0xbfe3ff, 0.85);
      g.beginPath();
      const a0 = dir > 0 ? -1.1 : Math.PI - 1.1;
      const a1 = dir > 0 ? 1.1 : Math.PI + 1.1;
      g.arc(cx, cy, r, a0, a1, false);
      g.strokePath();
    }

    for (const ev of this.motion.fxEvents) {
      const elapsed = t - ev.start;
      if (elapsed < 0 || elapsed > ev.dur) continue;
      if (ev.kind === 'bossArc') {
        const cfg = BOSS_CONFIGS[this.charKey === 'boss' ? 'tutorial' : 'boss1'];
        const tex = this.textures.exists(cfg.fxTexture) ? cfg.fxTexture : 'effects';
        const fr = this._fxFrameAt(ev.fxKey, elapsed);
        const x = sx + dir * 26 * S;
        const y = GROUND - ((ev.seg && ev.seg.bladeHeight) || 52) * S;
        if (fr) {
          const s = this._fxSprite('bossArc', tex);
          s.setPosition(x, y).setFlipX(dir < 0).setScale(0.65 * S).setFrame(fr.frame).setVisible(true);
        } else {
          // 素材が無い時の図形代用（ゲーム内 bossArcFx と同じ形）
          const g = this.fxGfx;
          const seg = ev.seg || {};
          if (seg.kind === 'th') {
            g.lineStyle(5 * S, 0xffb37a, 0.9);
            g.beginPath();
            g.moveTo(sx + dir * 18 * S, y);
            g.lineTo(sx + dir * (seg.reach || 70) * S, y);
            g.strokePath();
          } else {
            const r = Math.max(34, (seg.reach || 60) * 0.85) * S;
            g.lineStyle(6 * S, 0xff9d7a, 0.9);
            g.beginPath();
            const a0 = dir > 0 ? -2.25 : Math.PI + 2.25;
            const a1 = dir > 0 ? 0.95 : Math.PI - 0.95;
            g.arc(sx + dir * 10 * S, y, r, a0, a1, dir < 0);
            g.strokePath();
          }
        }
      } else if (ev.kind === 'counterSpark') {
        const fr = this._fxFrameAt('fx-counter-spark', elapsed);
        if (fr) {
          const s = this._fxSprite('counterSpark', 'effects');
          s.setPosition(sx + dir * 34 * S, sy - 52 * S)
            .setScale(0.62 * S).setBlendMode(Phaser.BlendModes.ADD).setFrame(fr.frame).setVisible(true);
        }
      } else if (ev.kind === 'spark') {
        const fr = this._fxFrameAt('fx-spark', elapsed);
        if (fr) {
          const s = this._fxSprite('spark', 'effects');
          s.setPosition(sx + dir * 26 * S, sy - 44 * S).setScale(0.35 * S).setFrame(fr.frame).setVisible(true);
        }
      } else if (ev.kind === 'dustSmall') {
        const fr = this._fxFrameAt('fx-dust-small', elapsed);
        if (fr) {
          const s = this._fxSprite('dustSmall', 'effects');
          s.setPosition(sx - dir * 8 * S, GROUND + 2 * S).setOrigin(0.5, 228 / 256)
            .setScale(0.28 * S).setFrame(fr.frame).setVisible(true);
        }
      } else if (ev.kind === 'dust') {
        const fr = this._fxFrameAt('fx-dust', elapsed);
        if (fr) {
          const seg = ev.seg;
          const x = seg && seg.kind === 'oh' ? sx + dir * seg.reach * S : sx;
          const s = this._fxSprite('dust', 'effects');
          s.setPosition(x, GROUND - 4 * S).setOrigin(0.5, 0.5).setScale(0.5 * S).setFrame(fr.frame).setVisible(true);
        }
      } else if (ev.kind === 'projectile') {
        const p = ev.seg.projectile;
        const x = sx + dir * (30 + p.speed * elapsed) * S;
        if (x > -40 && x < TUNING.WIDTH + 40) {
          this.projectile.setPosition(x, GROUND - p.height * S)
            .setOrigin(this.ch.originX, this.ch.originY)
            .setScale(this.ch.baseScale * S).setFlipX(dir < 0)
            .setFrame(BOSS_CONFIGS.boss1.projectileFrame).setVisible(true);
        }
      }
    }
  }

  // ---- 判定オーバーレイ ----
  _drawGroundAndRuler() {
    const g = this.add.graphics().setDepth(5);
    g.lineStyle(2, 0xffffff, 0.55);
    g.beginPath(); g.moveTo(0, GROUND); g.lineTo(TUNING.WIDTH, GROUND); g.strokePath();
    // 中心線と距離の目盛り（50pxごと）
    g.lineStyle(1, 0xffd166, 0.5);
    g.beginPath(); g.moveTo(CX, GROUND - 150 * S * 0.62); g.lineTo(CX, GROUND); g.strokePath();
    for (let k = -2; k <= 8; k++) {
      if (k === 0) continue;
      const x = CX + k * 50 * S;
      if (x < 0 || x > TUNING.WIDTH) continue;
      g.lineStyle(1, 0xffffff, 0.28);
      g.beginPath(); g.moveTo(x, GROUND - 10); g.lineTo(x, GROUND + 10); g.strokePath();
      this.add.text(x, GROUND + 14, `${Math.abs(k * 50)}`, { fontSize: '11px', color: '#aeb8cf' })
        .setOrigin(0.5, 0).setDepth(5);
    }
    this.add.text(CX, GROUND + 14, '中心', { fontSize: '11px', color: '#ffd166' }).setOrigin(0.5, 0).setDepth(5);
  }

  _label(i, x, y, text, center = false) {
    const t = this.labels[i];
    if (!t) return;
    t.setOrigin(center ? 0.5 : 0, 0);
    t.setPosition(x, y).setText(text).setVisible(true);
  }

  _frameBounds(atlas, frameIdx) {
    const key = `${atlas}:${frameIdx}`;
    if (this._boundsCache.has(key)) return this._boundsCache.get(key);
    let bounds = null;
    try {
      const tex = this.textures.get(atlas);
      const fr = tex.get(frameIdx);
      const src = tex.getSourceImage();
      const canvas = document.createElement('canvas');
      canvas.width = fr.width; canvas.height = fr.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(src, fr.cutX, fr.cutY, fr.width, fr.height, 0, 0, fr.width, fr.height);
      const data = ctx.getImageData(0, 0, fr.width, fr.height).data;
      let x0 = fr.width; let y0 = fr.height; let x1 = -1; let y1 = -1;
      for (let y = 0; y < fr.height; y++) {
        for (let x = 0; x < fr.width; x++) {
          if (data[(y * fr.width + x) * 4 + 3] > 10) {
            if (x < x0) x0 = x; if (x > x1) x1 = x;
            if (y < y0) y0 = y; if (y > y1) y1 = y;
          }
        }
      }
      if (x1 >= 0) bounds = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, fw: fr.width, fh: fr.height };
    } catch (e) { bounds = null; }
    this._boundsCache.set(key, bounds);
    return bounds;
  }

  _drawOverlay(frame, t) {
    const g = this.overlay;
    g.clear();
    for (const l of this.labels) l.setVisible(false);
    if (!this.showHitbox) return;
    const dir = this._dir;
    const sx = this._sx; const sy = this._sy;
    const X = (d) => sx + dir * d * S;       // 前方距離 → 画面X
    const Y = (h) => GROUND - h * S;          // 地面からの高さ → 画面Y

    // 中心線（くらい判定の基準）
    g.lineStyle(1.5, 0xffd166, 0.65);
    g.beginPath(); g.moveTo(sx, Y(0)); g.lineTo(sx, Y(this.ch.standing + 16)); g.strokePath();

    // スプライト範囲
    const b = this._frameBounds(frame.atlas, frame.frame);
    if (b) {
      const k = this.ch.baseScale * S;
      const ox = this.ch.originX * b.fw;
      const oy = this.ch.originY * b.fh;
      const left = dir > 0 ? sx + (b.x - ox) * k : sx - (b.x + b.w - ox) * k;
      const top = sy + (b.y - oy) * k;
      g.lineStyle(1.5, 0x7ee2ff, 0.8);
      g.strokeRect(left, top, b.w * k, b.h * k);
      this._label(0, left, top - 16, 'スプライト範囲');
    }

    // 前進表示を縮小した時の注記
    if (this._advScale < 1) {
      this._label(1, sx, Y(this.ch.standing + 30), `前進 ${Math.round(this._pos.advanceX)}px（表示は縮小）`, true);
    } else if (this._airYCapped) {
      this._label(1, sx, 24, '跳躍の高さは表示を抑えています', true);
    }

    if (frame.seg) this._drawSegHitbox(frame, X, Y);
    else if (frame.punish) this._drawPunishHitbox(frame, X, Y);
    else if (frame.hit) this._drawPlayerHitbox(frame, X, Y, t);
  }

  _bandLine(g, X, Y, fromD, toD, h, labelIdx) {
    g.lineStyle(1.5, 0xff9f43, 0.85);
    g.beginPath(); g.moveTo(X(fromD), Y(h)); g.lineTo(X(toD), Y(h)); g.strokePath();
    if (labelIdx != null) this._label(labelIdx, X((fromD + toD) / 2), Y(h) - 18, '高さ帯上限（跳べば回避）', true);
  }

  _drawSegHitbox(frame, X, Y) {
    const g = this.overlay;
    const seg = frame.seg;
    const active = !!frame.hitActive;
    const phase = frame.phase;
    const alpha = phase === 'active' ? (active ? 0.95 : 0.55) : phase === 'windup' ? 0.4 : 0.16;
    const fill = active ? 0.32 : 0.08;
    const dir = this._dir;
    const rect = (d0, d1, h0, h1) => {
      const x0 = Math.min(X(d0), X(d1)); const x1 = Math.max(X(d0), X(d1));
      g.fillStyle(0xff4646, fill); g.fillRect(x0, Y(h1), x1 - x0, (h1 - h0) * S);
      g.lineStyle(2, 0xff4646, alpha); g.strokeRect(x0, Y(h1), x1 - x0, (h1 - h0) * S);
    };
    const circle = (d, h, r) => {
      g.fillStyle(0xff4646, fill); g.fillCircle(X(d), Y(h), r * S);
      g.lineStyle(2, 0xff4646, alpha); g.strokeCircle(X(d), Y(h), r * S);
    };
    const phaseText = phase === 'windup' ? 'リーチ予告' : active ? '判定' : phase === 'active' ? '判定フェーズ' : '隙（判定なし）';

    if (seg.kind === 'oh') {
      const r = (seg.impactRadius ?? TUNING.IMPACT_RADIUS) + 10;
      circle(seg.reach, 0, r);
      this._bandLine(g, X, Y, -10, seg.reach + r, seg.heightBand[1], 2);
      this._label(3, X(seg.reach), Y(r) - 20, '着弾点', true);
      this._label(4, X(seg.reach), Y(0) + 22, phaseText, true);
    } else if (seg.kind === 'th' || seg.kind === 'sw') {
      const minR = seg.minReach ?? 0;
      rect(minR, seg.reach, seg.heightBand[0], seg.heightBand[1]);
      if (minR > 0) {
        // 懐（近すぎて外れる帯）は判定帯と色を変える
        const x0 = Math.min(X(0), X(minR)); const x1 = Math.max(X(0), X(minR));
        g.fillStyle(0x7ee2ff, 0.10); g.fillRect(x0, Y(seg.heightBand[1]), x1 - x0, seg.heightBand[1] * S);
        g.lineStyle(1.5, 0x7ee2ff, 0.75); g.strokeRect(x0, Y(seg.heightBand[1]), x1 - x0, seg.heightBand[1] * S);
        this._label(2, X(minR / 2), Y(seg.heightBand[1] / 2) - 8, '懐（外れる）', true);
      }
      this._bandLine(g, X, Y, -10, seg.reach, seg.heightBand[1], 3);
      this._label(4, X(seg.reach), Y(0) + 22, phaseText, true);
    } else if (seg.kind === 'dash' || seg.kind === 'spin') {
      const r = (seg.impactRadius ?? 24) + 10;
      circle(0, 25, r);
      this._bandLine(g, X, Y, -r, r, seg.heightBand[1], 2);
      this._label(3, X(0) - 24, Y(0) + 22, phaseText);
    } else if (seg.kind === 'leap') {
      const r = (seg.impactRadius ?? 34) + 10;
      const travel = frame.leapTravel ?? 80;
      // 着地位置（キャラ中心からの前方距離。表示縮小を掛ける）
      const landD = Math.max(0, (travel - this._pos.advanceX)) * this._advScale;
      const nearLand = this._pos.airY < 6; // 判定は着地の瞬間だけ
      g.fillStyle(0xff4646, nearLand ? 0.32 : 0.06); g.fillCircle(X(landD), Y(0), r * S);
      g.lineStyle(2, 0xff4646, nearLand ? 0.95 : 0.5); g.strokeCircle(X(landD), Y(0), r * S);
      g.lineStyle(1, 0xff4646, 0.4);
      g.beginPath(); g.moveTo(X(landD), Y(0)); g.lineTo(X(landD), Y(120)); g.strokePath();
      this._bandLine(g, X, Y, landD - r, landD + r, seg.heightBand[1], 2);
      this._label(3, X(landD), Y(r) - 20, '着地判定', true);
      this._label(4, X(landD), Y(0) + 22, nearLand ? '判定' : '着地の瞬間に判定', true);
    } else if (seg.kind === 'proj') {
      const p = seg.projectile;
      g.lineStyle(1.5, 0xff4646, 0.5);
      g.beginPath(); g.moveTo(X(30), Y(p.height)); g.lineTo(X(430), Y(p.height)); g.strokePath();
      this._bandLine(g, X, Y, -10, 430, p.heightBand[1], 2);
      this._label(3, X(30), Y(p.height) - 18, '投げの軌道');
      this._label(4, X(30), Y(0) + 22, 'カウンターで弾き落とせる');
    }
    void dir;
  }

  _drawPunishHitbox(frame, X, Y) {
    const g = this.overlay;
    const active = frame.phase === 'active';
    const alpha = active ? 0.95 : 0.4;
    if (this.charKey === 'boss') {
      const x0 = Math.min(X(0), X(74)); const x1 = Math.max(X(0), X(74));
      g.fillStyle(0xff4646, active ? 0.32 : 0.08); g.fillRect(x0, Y(70), x1 - x0, 70 * S);
      g.lineStyle(2, 0xff4646, alpha); g.strokeRect(x0, Y(70), x1 - x0, 70 * S);
      this._label(2, X(74) - 30, Y(70) - 18, '突き（膝立ちは回避不可）');
    } else {
      const r = 40;
      g.fillStyle(0xff4646, active ? 0.32 : 0.08); g.fillCircle(X(79), Y(0), r * S);
      g.lineStyle(2, 0xff4646, alpha); g.strokeCircle(X(79), Y(0), r * S);
      this._bandLine(g, X, Y, -10, 79 + r, 40, 3);
      this._label(2, X(79) - 24, Y(r) - 18, '着弾点');
    }
    this._label(4, X(0) - 24, Y(0) + 22, active ? '判定' : frame.phaseLabel);
  }

  _drawPlayerHitbox(frame, X, Y, t) {
    const g = this.overlay;
    const hit = frame.hit;
    if (hit.type === 'slash') {
      const reach = TUNING.SLASH_REACH + TUNING.SLASH_HIT_TOLERANCE;
      const x0 = Math.min(X(0), X(reach)); const x1 = Math.max(X(0), X(reach));
      g.fillStyle(0xff4646, hit.active ? 0.32 : 0.08); g.fillRect(x0, Y(70), x1 - x0, 70 * S);
      g.lineStyle(2, 0xff4646, hit.active ? 0.95 : 0.45); g.strokeRect(x0, Y(70), x1 - x0, 70 * S);
      g.lineStyle(1.5, 0xffffff, 0.8);
      g.beginPath(); g.moveTo(X(47.7), Y(0)); g.lineTo(X(47.7), Y(70)); g.strokePath();
      this._label(2, X(47.7) - 40, Y(70) - 18, '刃先実測47.7px');
      this._label(3, X(reach) - 60, Y(0) + 22, hit.active ? '判定（62+14px）' : '斬りリーチ');
    } else if (hit.type === 'counter') {
      const reach = TUNING.SLASH_REACH + TUNING.SLASH_HIT_TOLERANCE;
      const x0 = Math.min(X(0), X(reach)); const x1 = Math.max(X(0), X(reach));
      if (hit.window) {
        g.lineStyle(2, 0x7ee2a8, 0.9); g.strokeRect(x0, Y(70), x1 - x0, 70 * S);
        this._label(2, X(reach) - 90, Y(70) - 18, '有効窓（攻撃が来たら弾く）');
      }
      if (hit.contact) {
        const cx = X(34); const cy = Y(52);
        g.lineStyle(2, 0xffd166, 0.95);
        g.beginPath();
        g.moveTo(cx - 10, cy); g.lineTo(cx + 10, cy);
        g.moveTo(cx, cy - 10); g.lineTo(cx, cy + 10);
        g.strokePath();
        this._label(2, cx - 20, cy - 26, '接触点');
      }
      if (hit.damage) {
        g.fillStyle(0xff4646, 0.3); g.fillRect(x0, Y(70), x1 - x0, 70 * S);
        g.lineStyle(2, 0xff4646, 0.95); g.strokeRect(x0, Y(70), x1 - x0, 70 * S);
        this._label(3, X(reach) - 70, Y(0) + 22, 'ダメージ3（踏み込み26px）');
      }
      // 踏み込み矢印
      g.lineStyle(2, 0xffd166, 0.7);
      g.beginPath(); g.moveTo(X(0), Y(4)); g.lineTo(X(TUNING.COUNTER_STEP_IN), Y(4)); g.strokePath();
    } else if (hit.type === 'guard') {
      this._label(2, X(30) - 40, Y(70) - 18, hit.arc ? 'ガード（前方のみ）' : 'ガード構え');
    }
    void t;
  }

  // ---- 情報表示 ----
  _updateInfo(frame, idx, t) {
    const m = this.motion;
    const fxNames = { bossArc: '斬撃の弧', counterSpark: 'カウンター火花', spark: '火花', dust: '砂埃', dustSmall: '砂埃（小）', projectile: '投げられた斧槍' };
    const activeFx = m.fxEvents
      .filter((ev) => t >= ev.start && t <= ev.start + ev.dur)
      .map((ev) => fxNames[ev.kind] || ev.kind);
    if (frame.hit && frame.hit.type === 'guard' && frame.hit.arc) activeFx.push('ガードの弧');
    let hitNote = 'なし';
    if (frame.seg) {
      const seg = frame.seg;
      if (seg.noHit) hitNote = '判定なしの動作';
      else if (seg.kind === 'oh') hitNote = `着弾点 ${seg.reach}px・半径 ${(seg.impactRadius ?? 30) + 10}px・高さ帯 0〜${seg.heightBand[1]}px`;
      else if (seg.kind === 'th' || seg.kind === 'sw') hitNote = `判定帯 ${seg.minReach ?? 0}〜${seg.reach}px・高さ帯 0〜${seg.heightBand[1]}px`;
      else if (seg.kind === 'leap') hitNote = `着地半径 ${(seg.impactRadius ?? 34) + 10}px・高さ帯 0〜${seg.heightBand[1]}px`;
      else if (seg.kind === 'proj') hitNote = `飛翔体 高さ${seg.projectile.height}px・速度${seg.projectile.speed}px/s`;
      else hitNote = `体当たり半径 ${(seg.impactRadius ?? 24) + 10}px・高さ帯 0〜${seg.heightBand[1]}px`;
      if (frame.hitActive) hitNote += '（判定が出ている）';
    } else if (frame.punish) {
      hitNote = 'ガードブレイク大技（膝立ち中は回避・カウンター不可）';
    } else if (frame.hit) {
      if (frame.hit.type === 'slash') hitNote = `斬り判定 ${TUNING.SLASH_REACH}+${TUNING.SLASH_HIT_TOLERANCE}px${frame.hit.active ? '（判定の瞬間）' : ''}`;
      else if (frame.hit.type === 'counter') hitNote = frame.hit.damage ? 'ダメージ3' : frame.hit.contact ? '接触（弾き）' : frame.hit.window ? '有効窓' : '構え';
      else if (frame.hit.type === 'guard') hitNote = 'ガード（前方のみ有効）';
    }
    this.panel.setInfo(
      `コマ: <b>${idx + 1} / ${m.frames.length}</b><br>`
      + `アニメーション: ${frame.animKey}（フレーム ${frame.frame}）<br>`
      + `コマ時間: ${Math.round(frame.dur * 1000)}ms　累計: ${frame.t0.toFixed(2)}s / ${m.totalDur.toFixed(2)}s<br>`
      + `区間: ${frame.phaseLabel}${frame.note ? `（${frame.note}）` : ''}<br>`
      + `エフェクト: ${activeFx.length ? activeFx.join('・') : 'なし'}<br>`
      + `判定: ${hitNote}`,
    );
  }
}
export default DebugScene;
