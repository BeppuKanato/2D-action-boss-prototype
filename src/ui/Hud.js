// Hud.js — 画面表示だけを担当（HP・ガード耐久・ボスの点・ボタン表示・オーバーレイ）
// ゲームの判定はしない。カメラのズームに影響されないよう、毎フレーム逆倍率で補正する。
import { TUNING } from '../data/tuning.js';

export class Hud {
  // input: InputComponent（プロンプトのボタン名に使う）
  constructor(scene, input) {
    this.scene = scene;
    this.input = input;
    this.root = scene.add.container(TUNING.WIDTH / 2, TUNING.HEIGHT / 2)
      .setScrollFactor(0).setDepth(1000);
    const ox = -TUNING.WIDTH / 2; // 左上原点で配置するためのオフセット
    const oy = -TUNING.HEIGHT / 2;

    // プレイヤーHP（5つの点）
    this.hpPips = [];
    for (let i = 0; i < TUNING.PLAYER_HP; i++) {
      const c = scene.add.circle(ox + 20 + i * 20, oy + 20, 7.5, 0xffd166)
        .setStrokeStyle(2, 0xffffff, 0.75);
      this.root.add(c);
      this.hpPips.push(c);
    }

    // ガード耐久バー
    this.guardBg = scene.add.rectangle(ox + 12 + 63, oy + 38, 126, 9, 0x000000, 0.35)
      .setStrokeStyle(1.5, 0xffffff, 0.65);
    this.guardFill = scene.add.rectangle(ox + 12, oy + 38, 126, 7, 0x7ee2a8).setOrigin(0, 0.5);
    this.root.add([this.guardBg, this.guardFill]);

    // ボスの点（中央上）
    this.bossPips = [];
    this.bossMode = 'tutorial'; // 'tutorial'（9到達で本気）| 'boss1'（HP14）
    this._buildBossPips();

    // ボタン表示（プロンプト）: ボタン名だけを出す
    this.promptBg = scene.add.rectangle(0, 0, 44, 34, 0x101626, 0.92)
      .setStrokeStyle(2, 0xffffff, 0.8).setVisible(false);
    this.promptText = scene.add.text(0, 0, '', {
      fontSize: '19px', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5).setVisible(false);
    this.root.add([this.promptBg, this.promptText]);
    this.promptWrong = false;

    // オーバーレイ（タイトル／進む／再挑戦／勝利）
    this.overlay = scene.add.container(0, 0).setVisible(false);
    this.overlayBg = scene.add.rectangle(0, 0, TUNING.WIDTH, TUNING.HEIGHT, 0x06080e, 0.72);
    this.overlayTitle = scene.add.text(0, -60, '', {
      fontSize: '34px', color: '#eef1f8', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.overlay.add([this.overlayBg, this.overlayTitle]);
    this.root.add(this.overlay);

    // 右上のボタン（デバッグ・設定・音）
    this.debugBtn = this._makePillButton(ox + TUNING.WIDTH - 184, oy + 20, 'デバッグ');
    this.settingsBtn = this._makePillButton(ox + TUNING.WIDTH - 118, oy + 20, '設定');
    this.soundBtn = this._makePillButton(ox + TUNING.WIDTH - 52, oy + 20, '音 ON');
    this.root.add([
      this.debugBtn.bg, this.debugBtn.text,
      this.settingsBtn.bg, this.settingsBtn.text, this.soundBtn.bg, this.soundBtn.text,
    ]);
  }

  _makePillButton(x, y, label) {
    const bg = this.scene.add.rectangle(x, y, 62, 26, 0x141a2a, 0.85)
      .setStrokeStyle(1.5, 0xffffff, 0.4).setInteractive({ useHandCursor: true });
    const text = this.scene.add.text(x, y, label, { fontSize: '13px', color: '#eef1f8' }).setOrigin(0.5);
    return { bg, text };
  }

  onDebugClick(fn) { this.debugBtn.bg.on('pointerdown', fn); }
  onSettingsClick(fn) { this.settingsBtn.bg.on('pointerdown', fn); }
  onSoundClick(fn) { this.soundBtn.bg.on('pointerdown', () => { const on = fn(); this.soundBtn.text.setText(on ? '音 ON' : '音 OFF'); }); }

  _buildBossPips() {
    for (const c of this.bossPips) c.destroy();
    this.bossPips = [];
    const count = this.bossMode === 'boss1' ? TUNING.BOSS1_HP : TUNING.TUTORIAL_SERIOUS_DAMAGE;
    const spacing = 16;
    const startX = -((count - 1) * spacing) / 2;
    for (let i = 0; i < count; i++) {
      const c = this.scene.add.circle(startX + i * spacing, -TUNING.HEIGHT / 2 + 20, 5.5, 0x000000, 0)
        .setStrokeStyle(2, 0xffffff, 0.6);
      this.root.add(c);
      this.bossPips.push(c);
    }
  }

  setBossMode(mode) {
    if (this.bossMode === mode) return;
    this.bossMode = mode;
    this._buildBossPips();
  }

  // tutorial: 累計ダメージ（9で本気）/ boss1: 残りHP
  setBossValue(value) {
    const count = this.bossPips.length;
    const lit = this.bossMode === 'boss1' ? value : value;
    for (let i = 0; i < count; i++) {
      if (i < lit) this.bossPips[i].setFillStyle(0xff6b6b, 1).setStrokeStyle(2, 0xffb3b3, 1);
      else this.bossPips[i].setFillStyle(0x000000, 0).setStrokeStyle(2, 0xffffff, 0.6);
    }
  }

  setPlayerHp(hp) {
    for (let i = 0; i < this.hpPips.length; i++) {
      if (i < hp) this.hpPips[i].setFillStyle(0xffd166, 1).setStrokeStyle(2, 0xffffff, 0.75);
      else this.hpPips[i].setFillStyle(0x000000, 0).setStrokeStyle(2, 0xffffff, 0.3);
    }
  }

  setGuardDurability(value) {
    const ratio = Math.max(0, Math.min(1, value / TUNING.GUARD_MAX));
    this.guardFill.width = 126 * ratio;
    this.guardFill.setFillStyle(ratio < 0.3 ? 0xff9f43 : 0x7ee2a8, 1);
  }

  // ボタン表示。worldX/worldY はワールド座標（プレイヤー近く／敵近くは呼び出し側が決める）
  showPrompt(action, worldX, worldY, wrong = false) {
    this.promptAction = action;
    this.promptWorld = { x: worldX, y: worldY };
    this.promptWrong = wrong;
    this.promptBg.setVisible(true);
    this.promptText.setVisible(true);
    this._refreshPrompt();
  }

  hidePrompt() {
    this.promptBg.setVisible(false);
    this.promptText.setVisible(false);
    this.promptAction = null;
  }

  _refreshPrompt() {
    if (!this.promptAction) return;
    const label = this.input.labelFor(this.promptAction);
    this.promptText.setText(label);
    const cam = this.scene.cameras.main;
    // ワールド座標 → 画面座標 → root（中心原点・ズーム逆補正）内の座標
    const sx = (this.promptWorld.x - cam.worldView.x) / cam.worldView.width * TUNING.WIDTH;
    const sy = (this.promptWorld.y - cam.worldView.y) / cam.worldView.height * TUNING.HEIGHT;
    const lx = (sx - TUNING.WIDTH / 2) * cam.zoom;
    const ly = (sy - TUNING.HEIGHT / 2) * cam.zoom;
    this.promptBg.setPosition(lx, ly);
    this.promptText.setPosition(lx, ly);
    const w = Math.max(40, this.promptText.width + 18);
    this.promptBg.setSize(w, 34);
    this.promptBg.setFillStyle(this.promptWrong ? 0x5a1e1e : 0x101626, 0.92);
  }

  // オーバーレイ: buttons = [{label, onClick, sub}]
  showOverlay(title, buttons = []) {
    this.overlayTitle.setText(title);
    // 前回のボタンを消す
    for (const obj of [...this.overlay.list]) {
      if (obj !== this.overlayBg && obj !== this.overlayTitle) obj.destroy();
    }
    const totalW = buttons.length * 150 + (buttons.length - 1) * 12;
    buttons.forEach((b, i) => {
      const x = -totalW / 2 + 75 + i * 162;
      const bg = this.scene.add.rectangle(x, 20, 150, 44, b.sub ? 0x000000 : 0xffd166, b.sub ? 0 : 1)
        .setStrokeStyle(1.5, 0xffffff, b.sub ? 0.5 : 0)
        .setInteractive({ useHandCursor: true });
      const text = this.scene.add.text(x, 20, b.label, {
        fontSize: '17px', color: b.sub ? '#eef1f8' : '#1a1f2e', fontStyle: 'bold',
      }).setOrigin(0.5);
      bg.on('pointerdown', () => { this.hideOverlay(); if (b.onClick) b.onClick(); });
      this.overlay.add([bg, text]);
    });
    this.overlay.setVisible(true);
  }

  hideOverlay() { this.overlay.setVisible(false); }

  // よく使うオーバーレイ
  showProceed(onClick) { this.showOverlay('', [{ label: '進む', onClick }]); }
  showRetry(onClick) { this.showOverlay('敗北', [{ label: '再挑戦', onClick }]); }
  showVictory(onClick) { this.showOverlay('勝利', [{ label: '進む', onClick }]); }
  showTitle(onStart) { this.showOverlay('ボス戦試作', [{ label: '始める', onClick: onStart }]); }

  update() {
    // カメラズームの影響を打ち消して HUD を画面固定にする
    const zoom = this.scene.cameras.main.zoom || 1;
    this.root.setScale(1 / zoom);
    this._refreshPrompt();
  }

  destroy() { this.root.destroy(); }
}
export default Hud;
