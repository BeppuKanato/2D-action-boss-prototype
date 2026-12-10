// BootScene.js — 起動と素材の読み込み
// 素材は assets-data のモジュール（{name, dataURI, frameWidth, frameHeight}）を優先し、
// 無ければ assets/ のPNGスプライトシートを読む。アニメーション定義は
// src/assets/animations.js を使い、足りないものは現行試作のコマ割りで補う。
import { TUNING } from '../data/tuning.js';

// 現行試作のコマ割り（animations.js が無い時の補完用）
// player: 8列（idle/walk/jump/step/guard/stance/iaido/hurt/down/gbreak）
// boss: 6列（idle/walk/overhead/sweep/big/extra）
// boss1: 5列（idle/walk/thrust1/thrust2/combo/charged/ohsweep/overhead/sweep）
function rowFrames(cols, row, from, to) {
  const frames = [];
  for (let c = from; c <= to; c++) frames.push(row * cols + c);
  return frames;
}

const FALLBACK_ANIMS = [
  // プレイヤー
  { key: 'player-idle', texture: 'player', frames: rowFrames(8, 0, 0, 5), frameRate: 5, repeat: -1 },
  { key: 'player-walk', texture: 'player', frames: rowFrames(8, 1, 0, 7), frameRate: 10, repeat: -1 },
  { key: 'player-jump', texture: 'player', frames: rowFrames(8, 2, 0, 5), frameRate: 10, repeat: 0 },
  { key: 'player-step', texture: 'player', frames: rowFrames(8, 3, 0, 5), frameRate: 16, repeat: 0 },
  { key: 'player-guard-enter', texture: 'player', frames: rowFrames(8, 4, 0, 0), frameRate: 12, repeat: 0 },
  { key: 'player-guard-hold', texture: 'player', frames: rowFrames(8, 4, 1, 3), frameRate: 6, repeat: -1 },
  { key: 'player-guard-hit', texture: 'player', frames: rowFrames(8, 4, 2, 2), frameRate: 12, repeat: 0 },
  { key: 'player-stance-enter', texture: 'player', frames: rowFrames(8, 5, 0, 2), frameRate: 20, repeat: 0 },
  { key: 'player-stance-hold', texture: 'player', frames: rowFrames(8, 5, 3, 3), frameRate: 5, repeat: -1 },
  { key: 'player-iaido', texture: 'player', frames: rowFrames(8, 6, 0, 6), frameRate: 14, repeat: 0 },
  { key: 'player-hurt', texture: 'player', frames: rowFrames(8, 7, 0, 3), frameRate: 12, repeat: 0 },
  { key: 'player-down', texture: 'player', frames: rowFrames(8, 8, 0, 5), frameRate: 8, repeat: 0 },
  { key: 'player-gbreak', texture: 'player', frames: rowFrames(8, 9, 0, 7), frameRate: 12, repeat: 0 },
  // チュートリアルボス
  { key: 'boss-idle', texture: 'boss', frames: rowFrames(6, 0, 0, 4), frameRate: 5, repeat: -1 },
  { key: 'boss-walk', texture: 'boss', frames: rowFrames(6, 1, 0, 4), frameRate: 9, repeat: -1 },
  { key: 'boss-overhead-raise', texture: 'boss', frames: rowFrames(6, 2, 0, 2), frameRate: 8, repeat: 0 },
  { key: 'boss-overhead-mid', texture: 'boss', frames: rowFrames(6, 2, 3, 3), frameRate: 8, repeat: 0 },
  { key: 'boss-overhead-swing', texture: 'boss', frames: rowFrames(6, 2, 3, 4), frameRate: 14, repeat: 0 },
  { key: 'boss-overhead-stuck', texture: 'boss', frames: rowFrames(6, 2, 4, 4), frameRate: 5, repeat: -1 },
  { key: 'boss-overhead-pull', texture: 'boss', frames: rowFrames(6, 2, 5, 5), frameRate: 5, repeat: -1 },
  { key: 'boss-sweep-windup', texture: 'boss', frames: rowFrames(6, 3, 0, 1), frameRate: 8, repeat: 0 },
  { key: 'boss-sweep', texture: 'boss', frames: [3 * 6 + 2, 3 * 6 + 3, 3 * 6 + 5], frameRate: 14, repeat: 0 },
  { key: 'boss-big-windup', texture: 'boss', frames: rowFrames(6, 4, 0, 0), frameRate: 8, repeat: 0 },
  { key: 'boss-big', texture: 'boss', frames: rowFrames(6, 4, 1, 4), frameRate: 10, repeat: 0 },
  { key: 'boss-stagger', texture: 'boss', frames: rowFrames(6, 4, 4, 4), frameRate: 5, repeat: -1 },
  // 冒険ボス1（斧槍、9列）
  { key: 'boss1-idle', texture: 'boss1', frames: rowFrames(9, 0, 0, 3), frameRate: 5, repeat: -1 },
  { key: 'boss1-walk', texture: 'boss1', frames: rowFrames(9, 1, 0, 3), frameRate: 8, repeat: -1 },
  { key: 'boss1-thrust1-windup', texture: 'boss1', frames: rowFrames(9, 2, 0, 2), frameRate: 9, repeat: 0 },
  { key: 'boss1-thrust1', texture: 'boss1', frames: rowFrames(9, 2, 3, 3), frameRate: 12, repeat: 0 },
  { key: 'boss1-thrust1-recovery', texture: 'boss1', frames: rowFrames(9, 2, 4, 5), frameRate: 8, repeat: 0 },
  { key: 'boss1-combo-windup', texture: 'boss1', frames: rowFrames(9, 5, 0, 2), frameRate: 9, repeat: 0 },
  { key: 'boss1-combo-thrust', texture: 'boss1', frames: rowFrames(9, 5, 3, 3), frameRate: 12, repeat: 0 },
  { key: 'boss1-combo-raise', texture: 'boss1', frames: rowFrames(9, 5, 4, 5), frameRate: 9, repeat: 0 },
  { key: 'boss1-combo', texture: 'boss1', frames: rowFrames(9, 5, 6, 7), frameRate: 12, repeat: 0 },
  { key: 'boss1-combo-recovery', texture: 'boss1', frames: rowFrames(9, 5, 8, 8), frameRate: 5, repeat: -1 },
  { key: 'boss1-charged-windup', texture: 'boss1', frames: [3 * 9 + 1, 8 * 9 + 4], frameRate: 5, repeat: 0 },
  { key: 'boss1-charged', texture: 'boss1', frames: rowFrames(9, 3, 3, 4), frameRate: 12, repeat: 0 },
  { key: 'boss1-charged-recovery', texture: 'boss1', frames: rowFrames(9, 3, 5, 5), frameRate: 5, repeat: -1 },
  { key: 'boss1-combo-overhead-windup', texture: 'boss1', frames: rowFrames(9, 3, 0, 1), frameRate: 9, repeat: 0 },
  { key: 'boss1-combo-overhead-mid', texture: 'boss1', frames: rowFrames(9, 3, 3, 3), frameRate: 8, repeat: 0 },
  { key: 'boss1-combo-overhead', texture: 'boss1', frames: rowFrames(9, 4, 2, 2), frameRate: 12, repeat: 0 },
  { key: 'boss1-combo-overhead-recovery', texture: 'boss1', frames: [4 * 9 + 3, 4 * 9 + 5], frameRate: 9, repeat: 0 },
  { key: 'boss1-overhead-windup', texture: 'boss1', frames: rowFrames(9, 3, 0, 2), frameRate: 9, repeat: 0 },
  { key: 'boss1-overhead', texture: 'boss1', frames: rowFrames(9, 3, 3, 4), frameRate: 12, repeat: 0 },
  { key: 'boss1-overhead-recovery', texture: 'boss1', frames: rowFrames(9, 3, 5, 5), frameRate: 5, repeat: -1 },
  { key: 'boss1-sweep-windup', texture: 'boss1', frames: rowFrames(9, 4, 0, 1), frameRate: 9, repeat: 0 },
  { key: 'boss1-sweep', texture: 'boss1', frames: rowFrames(9, 4, 2, 2), frameRate: 12, repeat: 0 },
  { key: 'boss1-sweep-recovery', texture: 'boss1', frames: [4 * 9 + 3, 4 * 9 + 5], frameRate: 9, repeat: 0 },
  { key: 'boss1-throw-windup', texture: 'boss1', frames: rowFrames(9, 6, 0, 2), frameRate: 9, repeat: 0 },
  { key: 'boss1-throw', texture: 'boss1', frames: rowFrames(9, 6, 3, 3), frameRate: 12, repeat: 0 },
  { key: 'boss1-throw-recovery', texture: 'boss1', frames: rowFrames(9, 6, 4, 5), frameRate: 7, repeat: 0 },
  { key: 'boss1-aerial-windup', texture: 'boss1', frames: rowFrames(9, 7, 0, 0), frameRate: 5, repeat: -1 },
  { key: 'boss1-aerial-rise', texture: 'boss1', frames: rowFrames(9, 7, 1, 1), frameRate: 10, repeat: 0 },
  { key: 'boss1-aerial-fall', texture: 'boss1', frames: rowFrames(9, 7, 2, 2), frameRate: 10, repeat: 0 },
  { key: 'boss1-aerial-land', texture: 'boss1', frames: rowFrames(9, 7, 3, 4), frameRate: 8, repeat: 0 },
  { key: 'boss1-gearup', texture: 'boss1', frames: rowFrames(9, 8, 2, 2), frameRate: 5, repeat: -1 },
  { key: 'boss1-stagger', texture: 'boss1', frames: rowFrames(9, 8, 0, 0), frameRate: 5, repeat: -1 },
  { key: 'boss1-down', texture: 'boss1', frames: rowFrames(9, 8, 1, 1), frameRate: 5, repeat: -1 },
];

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    this.loadingText = this.add.text(TUNING.WIDTH / 2, TUNING.HEIGHT / 2, '読み込み中', {
      fontSize: '20px', color: '#eef1f8',
    }).setOrigin(0.5);
    this.load.on('progress', (v) => {
      this.loadingText.setText(`読み込み中 ${Math.round(v * 100)}%`);
    });
    // 素材は assets-data の dataURI から読む（バイナリ不要）
  }

  async create() {
    await this.loadAssetsDataModules();
    this.ensurePlaceholderTextures();
    await this.createAnimations();
    this.scene.start('TutorialScene');
  }

  // assets-data のモジュール（ATLASES）があれば dataURI から読み込む
  async loadAssetsDataModules() {
    const paths = ['../../assets-data/index.js'];
    for (const path of paths) {
      let mod = null;
      try {
        mod = await import(path);
      } catch (e) {
        continue;
      }
      const atlases = mod.ATLASES || mod.default;
      if (!Array.isArray(atlases)) continue;
      for (const atlas of atlases) {
        await this.loadAtlasDataUri(atlas);
      }
      return;
    }
  }

  loadAtlasDataUri(atlas) {
    const name = atlas.name;
    const dataURI = atlas.dataURI || atlas.data || atlas.src;
    if (!name || !dataURI) return Promise.resolve();
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (this.textures.exists(name)) this.textures.remove(name);
        this.textures.addSpriteSheet(name, img, {
          frameWidth: atlas.frameWidth,
          frameHeight: atlas.frameHeight,
        });
        resolve();
      };
      img.onerror = () => resolve();
      img.src = dataURI;
    });
  }

  // 素材が欠けても落とさないための仮テクスチャ
  ensurePlaceholderTextures() {
    const defs = [
      { key: 'player', w: 192, h: 192, color: '#7ee2a8' },
      { key: 'boss', w: 256, h: 192, color: '#ff9d7a' },
      { key: 'boss1', w: 256, h: 192, color: '#5eead4' },
    ];
    for (const d of defs) {
      if (this.textures.exists(d.key)) continue;
      const canvas = document.createElement('canvas');
      canvas.width = d.w;
      canvas.height = d.h;
      const ctx = canvas.getContext('2d');
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(d.w / 2, 52, 16, 0, Math.PI * 2);       // 頭
      ctx.moveTo(d.w / 2, 68); ctx.lineTo(d.w / 2, 128); // 体
      ctx.moveTo(d.w / 2, 128); ctx.lineTo(d.w / 2 - 22, 170);
      ctx.moveTo(d.w / 2, 128); ctx.lineTo(d.w / 2 + 22, 170);
      ctx.moveTo(d.w / 2, 88); ctx.lineTo(d.w / 2 + 44, 74); // 剣
      ctx.stroke();
      this.textures.addSpriteSheet(d.key, canvas, { frameWidth: d.w, frameHeight: d.h });
    }
  }

  async createAnimations() {
    // 素材側の定義があれば使う
    try {
      const mod = await import('../assets/animations.js');
      if (typeof mod.createAnimations === 'function') {
        mod.createAnimations(this);
      } else if (Array.isArray(mod.ANIMATIONS)) {
        for (const a of mod.ANIMATIONS) this.createAnim(a);
      }
    } catch (e) {
      // 無ければ補完表だけで進める
    }
    for (const a of FALLBACK_ANIMS) this.createAnim(a);
    // エフェクト素材がある時だけ汎用エフェクトを用意する
    // effects: 4列（spark/guard/dust/attack/counter）、boss-fx: boh/bsw/bbig、boss1-fx: b1th/b1oh/b1sw
    if (this.textures.exists('effects')) {
      this.createAnim({ key: 'fx-spark', texture: 'effects', frames: rowFrames(4, 0, 0, 3), frameRate: 16, repeat: 0 });
      this.createAnim({ key: 'fx-dust', texture: 'effects', frames: rowFrames(4, 2, 0, 3), frameRate: 14, repeat: 0 });
      this.createAnim({ key: 'fx-slash', texture: 'effects', frames: rowFrames(4, 3, 0, 3), frameRate: 16, repeat: 0 });
    }
    if (this.textures.exists('boss-fx')) {
      this.createAnim({ key: 'fx-boss-overhead', texture: 'boss-fx', frames: rowFrames(4, 0, 0, 3), frameRate: 16, repeat: 0 });
      this.createAnim({ key: 'fx-boss-sweep', texture: 'boss-fx', frames: rowFrames(4, 1, 0, 3), frameRate: 16, repeat: 0 });
      this.createAnim({ key: 'fx-boss-big', texture: 'boss-fx', frames: rowFrames(4, 2, 0, 3), frameRate: 16, repeat: 0 });
    }
    if (this.textures.exists('boss1-fx')) {
      this.createAnim({ key: 'fx-boss1-thrust', texture: 'boss1-fx', frames: rowFrames(4, 0, 0, 3), frameRate: 16, repeat: 0 });
      this.createAnim({ key: 'fx-boss1-overhead', texture: 'boss1-fx', frames: rowFrames(4, 1, 0, 3), frameRate: 16, repeat: 0 });
      this.createAnim({ key: 'fx-boss1-sweep', texture: 'boss1-fx', frames: rowFrames(4, 2, 0, 3), frameRate: 16, repeat: 0 });
    }
  }

  createAnim(a) {
    if (!a || !a.key || this.anims.exists(a.key)) return;
    if (!this.textures.exists(a.texture)) return;
    const texture = this.textures.get(a.texture);
    const frameCount = texture.frameTotal;
    let frames;
    if (Array.isArray(a.frames)) {
      frames = a.frames
        .filter((f) => texture.has(f))
        .map((f) => ({ key: a.texture, frame: f }));
    } else if (a.frames && typeof a.frames === 'object') {
      frames = this.anims.generateFrameNumbers(a.texture, a.frames);
    } else {
      frames = this.anims.generateFrameNumbers(a.texture, { start: 0, end: frameCount - 1 });
    }
    if (!frames.length) return;
    this.anims.create({
      key: a.key,
      frames,
      frameRate: a.frameRate || 10,
      repeat: a.repeat ?? 0,
    });
  }
}
export default BootScene;
