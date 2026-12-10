// CounterComponent.js — カウンター（瞬間型の居合）
// 押す → 短い構え（発生0.05、構え f3 を保持）→ 有効窓0.20 の間に攻撃が来たら
// 抜刀で弾いて（f2-f4 接触: 閃光・ズーム・スローの合図）そのまま斬り抜く（f5、3ダメージ＋耐久回復）。
// 空振りは硬直0.35（移動不可）。連打防止にクールダウンを付ける。
import { TUNING } from '../../data/tuning.js';
import { EventBus, Events } from '../../core/EventBus.js';

export class CounterComponent {
  constructor() {
    this.phase = 'idle'; // idle | stance | iaido | recovery
    this.t = 0;
    this.cooldown = 0;
    this.contactFired = false;
    this.damageFired = false;
    this.contactPoint = { x: 0, y: 0, dir: 1 };
  }

  get active() { return this.phase !== 'idle'; }

  // 有効窓が開いているか（発生が終わって窓の内側）
  get windowOpen() {
    return this.phase === 'stance'
      && this.t >= TUNING.COUNTER_STARTUP
      && this.t < TUNING.COUNTER_STARTUP + TUNING.COUNTER_WINDOW;
  }

  tryStart() {
    if (this.active || this.cooldown > 0) return false;
    this.phase = 'stance';
    this.t = 0;
    this.contactFired = false;
    this.damageFired = false;
    this.cooldown = TUNING.COUNTER_STARTUP + TUNING.COUNTER_WINDOW
      + TUNING.COUNTER_RECOVERY + TUNING.COUNTER_COOLDOWN_EXTRA;
    return true;
  }

  // 有効窓の間に攻撃が来た。弾きへ移行する（ダメージはまだ入らない）
  // opts.noDamage: 飛翔体の弾き落とし等、ボスへダメージが入らない弾き
  onContact(x, y, dir, opts = {}) {
    if (!this.windowOpen) return false;
    this.phase = 'iaido';
    this.t = 0;
    this.contactPoint = { x, y, dir, noDamage: !!opts.noDamage };
    return true;
  }

  // 戻り値: 'contact'（弾いた瞬間）/ 'damage'（斬りが入る瞬間）/ 'done' / null
  // 状態の外でもクールダウンだけ進める（Player.update から毎フレーム呼ぶ）
  tickCooldown(dt) { if (!this.active && this.cooldown > 0) this.cooldown -= dt; }

  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;
    if (!this.active) return null;
    this.t += dt;
    if (this.phase === 'stance') {
      if (this.t >= TUNING.COUNTER_STARTUP + TUNING.COUNTER_WINDOW) {
        this.phase = 'recovery';
        this.t = 0;
      }
      return null;
    }
    if (this.phase === 'recovery') {
      if (this.t >= TUNING.COUNTER_RECOVERY) { this.phase = 'idle'; return 'done'; }
      return null;
    }
    // iaido: 接触した瞬間から数える（現行: 閃光0.10 → 斬り0.18 → ダメージ0.24 → 終了0.52）
    if (!this.contactFired && this.t >= TUNING.COUNTER_CONTACT_TIME) {
      this.contactFired = true;
      EventBus.emit(Events.COUNTER_CONTACT, { ...this.contactPoint });
      return 'contact';
    }
    if (!this.damageFired && this.t >= TUNING.COUNTER_DAMAGE_TIME) {
      this.damageFired = true;
      EventBus.emit(Events.COUNTER_SUCCESS, {
        damage: TUNING.COUNTER_DAMAGE, ...this.contactPoint,
      });
      return 'damage';
    }
    if (this.t >= TUNING.COUNTER_TOTAL_TIME) {
      this.phase = 'idle';
      return 'done';
    }
    return null;
  }

  cancel() { this.phase = 'idle'; }
}
export default CounterComponent;
