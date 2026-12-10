// EffectsComponent.js — 斬撃の弧・火花・砂煙・ダメージ数字の表示
// エフェクト素材（texture 'effects'）があれば使う。なければ図形描画で代用する。
// 成功表示は場面の動きと手応えで伝えるため、数字以外の記号（✓/✕）は出さない。
import { TUNING } from '../../data/tuning.js';

export class EffectsComponent {
  constructor(scene) {
    this.scene = scene;
    this.hasFxTexture = scene.textures.exists('effects');
  }

  // 斬撃の弧（通常斬り／カウンター反撃）
  slashArc(x, y, dir, big = false) {
    if (this.hasFxTexture) {
      const s = this.scene.add.sprite(x, y, 'effects')
        .setDepth(60).setFlipX(dir < 0).setScale(big ? 0.75 : 0.55);
      const key = big && this.scene.anims.exists('fx-counter-arc') ? 'fx-counter-arc' : 'fx-slash';
      if (this.scene.anims.exists(key)) s.play(key);
      this.scene.tweens.add({ targets: s, alpha: 0, duration: 260, onComplete: () => s.destroy() });
      return;
    }
    const g = this.scene.add.graphics().setDepth(60);
    const r = big ? 64 : 46;
    g.lineStyle(big ? 7 : 5, 0xbfe3ff, 0.9);
    g.beginPath();
    const a0 = dir > 0 ? -2.25 : Math.PI + 2.25;
    const a1 = dir > 0 ? 0.95 : Math.PI - 0.95;
    g.arc(x, y, r, a0, a1, dir < 0);
    g.strokePath();
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 240, onComplete: () => g.destroy() });
  }

  // 弾き・被弾の火花
  spark(x, y, big = false) {
    if (this.hasFxTexture && this.scene.anims.exists('fx-spark')) {
      const s = this.scene.add.sprite(x, y, 'effects').setDepth(61).setScale(big ? 0.55 : 0.35) // 256pxセル素材なので小さめに（画面を覆わない）;
      s.play('fx-spark');
      this.scene.tweens.add({ targets: s, alpha: 0, duration: 220, onComplete: () => s.destroy() });
      return;
    }
    const n = big ? 26 : 14;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (big ? 320 : 200) + Math.random() * 320;
      const p = this.scene.add.circle(x, y, big ? 2.4 : 1.8, 0xffe9a3).setDepth(61);
      this.scene.tweens.add({
        targets: p,
        x: x + Math.cos(a) * sp * 0.3,
        y: y + Math.sin(a) * sp * 0.3 + 30,
        alpha: 0, duration: 200 + Math.random() * 160,
        onComplete: () => p.destroy(),
      });
    }
    if (big) {
      const flash = this.scene.add.circle(x, y, 26, 0xffffff, 0.85).setDepth(62);
      this.scene.tweens.add({ targets: flash, scale: 2.2, alpha: 0, duration: 180, onComplete: () => flash.destroy() });
    }
  }

  // カウンター成功の接触火花（新素材 spark2: 細く鋭い閃光。加算合成）
  counterSpark(x, y) {
    if (this.hasFxTexture && this.scene.anims.exists('fx-counter-spark')) {
      const s = this.scene.add.sprite(x, y, 'effects').setDepth(61)
        .setScale(0.62) // 256pxセル素材。鋭さが読める大きさに抑える
        .setBlendMode(Phaser.BlendModes.ADD);
      s.play('fx-counter-spark');
      this.scene.tweens.add({ targets: s, alpha: 0, duration: 240, onComplete: () => s.destroy() });
      return;
    }
    this.spark(x, y, true);
  }

  // 小さな砂埃（dust3: 蹴り足・着地の控えめな煙。表示幅約46px）
  dustSmall(x) {
    if (this.hasFxTexture && this.scene.anims.exists('fx-dust-small')) {
      const s = this.scene.add.sprite(x, TUNING.GROUND_Y + 2, 'effects')
        .setOrigin(0.5, 228 / 256).setDepth(40).setScale(0.28); // 煙そのものが約48px幅になる倍率
      s.play('fx-dust-small');
      this.scene.tweens.add({ targets: s, alpha: 0, duration: 340, onComplete: () => s.destroy() });
      return;
    }
    this.dust(x, 3);
  }

  // 着地・ステップの砂煙
  dust(x, n = 6) {
    if (this.hasFxTexture && this.scene.anims.exists('fx-dust')) {
      const s = this.scene.add.sprite(x, TUNING.GROUND_Y - 4, 'effects').setDepth(40);
      s.play('fx-dust');
      this.scene.tweens.add({ targets: s, alpha: 0, duration: 380, onComplete: () => s.destroy() });
      return;
    }
    for (let i = 0; i < n; i++) {
      const p = this.scene.add.circle(
        x + (Math.random() - 0.5) * 34, TUNING.GROUND_Y - 3,
        3 + Math.random() * 4, 0xc3af91, 0.45,
      ).setDepth(40);
      this.scene.tweens.add({
        targets: p, x: p.x + (Math.random() - 0.5) * 50, y: p.y - 14 - Math.random() * 18,
        alpha: 0, duration: 420 + Math.random() * 200, onComplete: () => p.destroy(),
      });
    }
  }

  // ダメージ数字（数字のみ）
  damageNumber(x, y, amount, color = '#ffffff', big = false) {
    const t = this.scene.add.text(x, y, String(amount), {
      fontSize: big ? '30px' : '20px', color, fontStyle: 'bold',
      stroke: '#10141f', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(80);
    this.scene.tweens.add({
      targets: t, y: y - 44, alpha: 0, duration: big ? 1100 : 850,
      onComplete: () => t.destroy(),
    });
  }

  // カウンター成功でガード耐久が回復した時の光
  guardRecover(x, y) {
    for (let i = 0; i < 14; i++) {
      const p = this.scene.add.circle(
        x + (Math.random() - 0.5) * 36, y - Math.random() * 50,
        2 + Math.random() * 1.6, i % 2 ? 0x9ff5c8 : 0xffd166, 0.9,
      ).setDepth(65);
      this.scene.tweens.add({
        targets: p, y: p.y - 50 - Math.random() * 30, alpha: 0,
        duration: 450 + Math.random() * 200, onComplete: () => p.destroy(),
      });
    }
  }
}
export default EffectsComponent;
