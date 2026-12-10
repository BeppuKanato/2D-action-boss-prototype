// SlashComponent.js — 通常斬り（居合: 握り直し → 抜刀の一閃 → 収め）
// コマ対応: f2 握り → f2-f5 居合（f5の頂点で判定）→ f6/f7 収め。
// 判定時刻は現行試作の stateT>0.28 に合わせる。当たり判定そのものは Player が行う。
import { TUNING } from '../../data/tuning.js';
import { EventBus, Events } from '../../core/EventBus.js';

export class SlashComponent {
  constructor() {
    this.cooldown = 0;
    this.active = false;
    this.t = 0;
    this.hitChecked = false; // 判定を一度だけ出す
  }

  tryStart() {
    if (this.cooldown > 0 || this.active) return false;
    this.active = true;
    this.t = 0;
    this.hitChecked = false;
    this.cooldown = TUNING.SLASH_COOLDOWN;
    EventBus.emit(Events.SLASH, {});
    return true;
  }

  // 戻り値: 'hit-moment'（判定の瞬間）/ 'done'（終了）/ null
  // 状態の外でもクールダウンだけ進める（Player.update から毎フレーム呼ぶ）
  tickCooldown(dt) { if (!this.active && this.cooldown > 0) this.cooldown -= dt; }

  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;
    if (!this.active) return null;
    this.t += dt;
    if (!this.hitChecked && this.t >= TUNING.SLASH_HIT_TIME) {
      this.hitChecked = true;
      return 'hit-moment';
    }
    if (this.t >= TUNING.SLASH_TOTAL_TIME) { this.active = false; return 'done'; }
    return null;
  }
}
export default SlashComponent;
