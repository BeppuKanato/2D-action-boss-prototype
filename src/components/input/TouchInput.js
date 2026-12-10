// TouchInput.js — 画面上のタッチボタン（タッチ端末でのみ表示）
// ボタンは Phaser オブジェクトで作り、押下状態を action ごとに持つ。
import { codeLabel } from './KeyConfig.js';

const BUTTONS = [
  // [action, x, y]（左下: 移動系 / 右下: 攻撃系）
  ['left', 44, 486], ['right', 106, 486], ['step', 168, 486],
  ['counter', 730, 486], ['guard', 792, 486], ['slash', 854, 486], ['jump', 916, 486],
];

export class TouchInput {
  constructor(scene, keyConfig, onUse) {
    this.config = keyConfig;
    this.onUse = onUse;
    this.state = {};
    this.objects = [];
    const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    if (!isTouch) return;
    for (const [action, x, y] of BUTTONS) {
      const bg = scene.add.circle(x, y, 27, 0x182034, 0.8)
        .setStrokeStyle(2, 0xffffff, 0.45).setScrollFactor(0).setDepth(900)
        .setInteractive({ useHandCursor: false });
      const label = scene.add.text(x, y, this.labelFor(action), {
        fontSize: '13px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(901);
      const on = () => { this.state[action] = true; bg.setFillStyle(0xffd166, 0.95); if (this.onUse) this.onUse(); };
      const off = () => { this.state[action] = false; bg.setFillStyle(0x182034, 0.8); };
      bg.on('pointerdown', on);
      bg.on('pointerup', off);
      bg.on('pointerout', off);
      this.objects.push({ action, bg, label });
    }
  }

  labelFor(action) {
    if (action === 'left') return '←';
    if (action === 'right') return '→';
    return codeLabel(this.config.kb[action]);
  }

  refreshLabels() {
    for (const o of this.objects) o.label.setText(this.labelFor(o.action));
  }

  isDown(action) { return !!this.state[action]; }
  clear() { this.state = {}; }
}
export default TouchInput;
