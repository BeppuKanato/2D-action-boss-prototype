// StepComponent.js — ステップ（64pxの短い移動。無敵時間なし）
import { TUNING } from '../../data/tuning.js';
import { EventBus, Events } from '../../core/EventBus.js';

export class StepComponent {
  constructor(physics) {
    this.physics = physics;
    this.cooldown = 0;
    this.active = false;
    this.t = 0;
    this.dir = 1;
  }

  tryStart(dir) {
    if (this.cooldown > 0 || this.active) return false;
    this.active = true;
    this.t = 0;
    this.dir = dir;
    this.cooldown = TUNING.STEP_COOLDOWN;
    this.physics.facing = dir;
    EventBus.emit(Events.STEP, { x: this.physics.x, dir });
    return true;
  }

  // 戻り値: ステップ状態が終わったら true
  // 状態の外でもクールダウンだけ進める（Player.update から毎フレーム呼ぶ）
  tickCooldown(dt) { if (!this.active && this.cooldown > 0) this.cooldown -= dt; }

  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;
    if (!this.active) return false;
    this.t += dt;
    if (this.t <= TUNING.STEP_MOVE_TIME) {
      this.physics.x += this.dir * (TUNING.STEP_DIST / TUNING.STEP_MOVE_TIME) * dt;
    }
    if (this.t > TUNING.STEP_TOTAL_TIME) { this.active = false; return true; }
    return false;
  }
}
export default StepComponent;
