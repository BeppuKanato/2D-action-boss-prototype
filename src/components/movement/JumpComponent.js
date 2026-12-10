// JumpComponent.js — ジャンプと落下（ボタンを離すと上昇が切れる可変ジャンプ）
// 空中コマの切り替えは速度 vy で決まる（AnimationComponent 側で参照）。
import { TUNING } from '../../data/tuning.js';
import { EventBus, Events } from '../../core/EventBus.js';

export class JumpComponent {
  constructor(physics) {
    this.physics = physics;
  }

  tryJump() {
    const p = this.physics;
    if (!p.grounded) return false;
    p.vy = TUNING.JUMP_VELOCITY;
    p.grounded = false;
    EventBus.emit(Events.JUMP, { x: p.x });
    return true;
  }

  // ジャンプボタンを離していたら上昇をカットする
  update(jumpHeld) {
    const p = this.physics;
    if (!jumpHeld && p.vy < TUNING.JUMP_CUT_VELOCITY) p.vy = TUNING.JUMP_CUT_VELOCITY;
  }

  get isRising() { return this.physics.vy < -60; }
  get isFalling() { return this.physics.vy > 200; }
}
export default JumpComponent;
