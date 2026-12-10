// HealthComponent.js — HPとダメージ処理（被弾・倒れの出来事を流す）
import { EventBus, Events } from '../../core/EventBus.js';

export class HealthComponent {
  constructor(maxHp, isPlayer = false) {
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.isPlayer = isPlayer;
    this.iframes = 0; // 無敵の残り時間
  }

  get alive() { return this.hp > 0; }
  get invincible() { return this.iframes > 0; }

  update(dt) { if (this.iframes > 0) this.iframes -= dt; }

  reset() { this.hp = this.maxHp; this.iframes = 0; }

  // ダメージを受ける。倒れたら true
  damage(amount, iframeTime = 0) {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    if (iframeTime > 0) this.iframes = iframeTime;
    if (this.isPlayer) {
      EventBus.emit(Events.PLAYER_HURT, { damage: amount, hp: this.hp });
      if (!this.alive) EventBus.emit(Events.PLAYER_DOWN, {});
    } else {
      EventBus.emit(Events.BOSS_DAMAGED, { damage: amount, hp: this.hp });
      if (!this.alive) EventBus.emit(Events.BOSS_DOWN, {});
    }
    return !this.alive;
  }
}
export default HealthComponent;
