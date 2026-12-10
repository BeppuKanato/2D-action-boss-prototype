// WalkComponent.js — 左右移動（入力方向へ歩く。空中でも横移動できる）
import { TUNING } from '../../data/tuning.js';

export class WalkComponent {
  constructor(physics) {
    this.physics = physics;
    this.walkPhase = 0; // 歩行アニメの位相
  }

  // dir: -1 / 0 / 1。動いたら true
  update(dt, dir) {
    if (dir === 0) return false;
    const p = this.physics;
    p.facing = dir;
    p.x += dir * TUNING.WALK_SPEED * dt;
    if (p.grounded) this.walkPhase += dt * 11;
    return true;
  }
}
export default WalkComponent;
