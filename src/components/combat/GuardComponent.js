// GuardComponent.js — ガード（鞘で受ける。押しっぱなし、耐久が尽きるとブレイク）
// 表示: 体の前（敵の側）に細い弧「）」を出す。色と太さは一定で、
// 弧の高さはガード保持姿勢（f4）の鞘の縦幅（表示56px）に合わせる。
// 弧は「今ガードしている」ことだけを伝える（受け止めた瞬間の明滅・閃光は無い）。
// 耐久は時間回復＋カウンター成功で追加回復。ブレイク後は大技を受けてから35に戻る。
import { TUNING } from '../../data/tuning.js';
import { EventBus, Events } from '../../core/EventBus.js';

export class GuardComponent {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.durability = TUNING.GUARD_MAX;
    this.active = false;   // 今ガードしているか
    this.arc = scene.add.graphics().setDepth(50);
    this.allowTimeRecovery = true; // チュートリアル場面では Scene が止める
  }

  reset() { this.durability = TUNING.GUARD_MAX; this.active = false; }

  // holding: ガードボタンが押されているか / canGuard: 状態的にガードできるか
  update(dt, holding, canGuard) {
    this.active = holding && canGuard && this.physics.grounded;
    if (this.allowTimeRecovery) {
      this.durability = Math.min(TUNING.GUARD_MAX, this.durability + TUNING.GUARD_RECOVER_PER_SEC * dt);
    }
    this.drawArc();
  }

  // 攻撃を受け止める。戻り値: 'guard'（受け止めた）/ 'break'（ブレイク）
  absorb(cost = TUNING.GUARD_COST_DEFAULT) {
    this.durability -= cost;
    if (this.durability <= 0) {
      this.durability = 0;
      this.active = false;
      EventBus.emit(Events.GUARD_BREAK, {});
      return 'break';
    }
    EventBus.emit(Events.GUARD_HIT, { cost, durability: this.durability });
    return 'guard';
  }

  addBonus(amount = TUNING.GUARD_COUNTER_BONUS) {
    this.durability = Math.min(TUNING.GUARD_MAX, this.durability + amount);
    EventBus.emit(Events.GUARD_RECOVERED, { durability: this.durability });
  }

  restoreAfterPunish() { this.durability = TUNING.GUARD_AFTER_PUNISH; }

  // 弧「）」の描画。向きで反転する（敵の側に膨らむ）
  // 高さはガード保持（f4）の鞘の縦幅に一致させる:
  // 鞘はセル内で y70〜160（表示56px、中心は足元から33px上）。
  // ±1.1rad の弧の縦幅は 2*r*sin(1.1) なので r=32 で約57pxになる。
  drawArc() {
    const g = this.arc;
    g.clear();
    if (!this.active) return;
    const p = this.physics;
    const cx = p.x + p.facing * 2;
    const cy = p.y - 33;
    const r = 32;
    g.lineStyle(3, 0xbfe3ff, 0.85);
    g.beginPath();
    // facing=1（右向き）: -1.1〜1.1 rad の弧で「）」になる
    const a0 = p.facing > 0 ? -1.1 : Math.PI - 1.1;
    const a1 = p.facing > 0 ? 1.1 : Math.PI + 1.1;
    g.arc(cx, cy, r, a0, a1, false);
    g.strokePath();
  }

  destroy() { this.arc.destroy(); }
}
export default GuardComponent;
