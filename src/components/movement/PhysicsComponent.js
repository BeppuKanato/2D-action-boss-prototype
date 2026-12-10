// PhysicsComponent.js — 速度・重力・地面判定の土台（歩行／ジャンプ／ステップが共有）
// 位置は sprite.x / sprite.y（足元基準）。向き facing は 1=右, -1=左。
import { TUNING } from '../../data/tuning.js';
import { EventBus, Events } from '../../core/EventBus.js';

export class PhysicsComponent {
  constructor(sprite) {
    this.sprite = sprite;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = true;
    this.landTimer = 0; // 着地直後の沈み込み演出用
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }
  set x(v) { this.sprite.x = v; }
  set y(v) { this.sprite.y = v; }

  // 地面からの高さ（判定の高さ帯チェック用）
  get heightAboveGround() { return TUNING.GROUND_Y - this.sprite.y; }

  update(dt) {
    const s = this.sprite;
    if (!this.grounded || this.vy < 0) {
      this.vy += TUNING.GRAVITY * dt;
      s.y += this.vy * dt;
      if (s.y >= TUNING.GROUND_Y) {
        const hard = this.vy > 500;
        s.y = TUNING.GROUND_Y;
        this.vy = 0;
        this.grounded = true;
        this.landTimer = 0.16;
        EventBus.emit(Events.LAND, { hard, x: s.x });
      }
    }
    if (this.landTimer > 0) this.landTimer -= dt;
    s.x = Math.max(TUNING.ARENA_LEFT, Math.min(TUNING.ARENA_RIGHT, s.x));
  }

  faceToward(targetX) {
    if (targetX > this.sprite.x) this.facing = 1;
    else if (targetX < this.sprite.x) this.facing = -1;
  }
}
export default PhysicsComponent;
