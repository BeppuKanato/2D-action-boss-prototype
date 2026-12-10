// BossMovementComponent.js — ボスの間合い調整（近づく・離れる・向き）
// 待機中は好みの距離を保つ。攻撃中は動かない（攻撃の踏み込みは攻撃データ側）。
// Scene の場面開始時は walkTo で所定の位置まで歩かせる。
// 数値は src/data/attacks.js の BOSS_AI.movement が持つ。
import { STAGE } from '../../data/attacks.js';

export class BossMovementComponent {
  constructor(boss, movementConfig) {
    this.boss = boss;
    this.config = movementConfig;
  }

  facePlayer() {
    const p = this.boss.target;
    if (!p) return;
    this.boss.facing = p.x >= this.boss.x ? 1 : -1;
  }

  // 指定位置まで歩く。到着したら true
  walkTo(targetX, dt, speed) {
    const boss = this.boss;
    const d = targetX - boss.x;
    if (Math.abs(d) < 4) {
      boss.setX(targetX);
      boss.moving = false;
      return true;
    }
    boss.facing = d > 0 ? 1 : -1;
    // 1フレームの移動量が残り距離を超えたら行き過ぎずに到着する（低FPSでも往復しない）
    const step = Math.min(Math.abs(d), (speed || 150) * dt);
    boss.setX(boss.x + Math.sign(d) * step);
    boss.moving = true;
    return false;
  }

  // 好みの距離（状況で変わる）
  preferredDistance() {
    const boss = this.boss;
    const c = this.config;
    if (boss.serious) return c.seriousPreferred ?? c.preferred;
    if (c.altPreferred !== undefined && c.altWhenAllOnCooldown) {
      const allCooling = c.altWhenAllOnCooldown.every((id) => boss.brain.cooldownOf(id) > 0);
      if (allCooling) return c.altPreferred;
    }
    if (c.sweepReadyPreferred !== undefined) {
      const sweepReady = boss.brain.cooldownOf('sweep') <= 0;
      if (sweepReady && boss.brain.idleT < (c.sweepReadyIdleBelow ?? 0.35)) {
        return c.sweepReadyPreferred;
      }
    }
    return c.preferred;
  }

  approachSpeed() {
    const c = this.config;
    if (this.boss.serious) return c.seriousApproachSpeed ?? c.approachSpeed;
    if (this.boss.phase2 && c.phase2ApproachSpeed) return c.phase2ApproachSpeed;
    return c.approachSpeed;
  }

  // 待機・選択中だけ間合いを調整する（戦闘中のみ。場面の配置は Scene が walkTo で行う）
  update(dt) {
    const boss = this.boss;
    if (!boss.brain.enabled) { boss.moving = false; return; }
    if (boss.stateName !== 'idle' && boss.stateName !== 'choose') {
      boss.moving = false;
      return;
    }
    if (!boss.facingLocked) this.facePlayer();
    const p = boss.target;
    if (!p) { boss.moving = false; return; }
    const dist = Math.abs(p.x - boss.x);
    const want = this.preferredDistance();
    const side = boss.x > p.x ? 1 : -1;
    const targetX = p.x + side * want;
    if (dist > want + 4) {
      this.walkTo(targetX, dt, this.approachSpeed());
    } else if (dist < this.config.retreatBelow && want > this.config.retreatBelow) {
      this.walkTo(targetX, dt, this.config.retreatSpeed);
    } else {
      boss.moving = false;
    }
    boss.setX(Math.max(STAGE.BOSS_MIN_X, Math.min(STAGE.BOSS_MAX_X, boss.x)));
  }
}
export default BossMovementComponent;
