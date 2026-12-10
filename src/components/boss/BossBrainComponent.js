// BossBrainComponent.js — ボスの思考（状態機械で攻撃を選ぶ）
// 待機の間隔が来たら、距離で重み付けして攻撃を1つ選ぶ。
// 同じ攻撃にはクールダウンがあり、直前の攻撃は重みを下げて連続を抑える。
// 予備動作が始まったら攻撃は確定（途中で選び直さない）。
// 数値は src/data/attacks.js の BOSS_AI と各攻撃の select / cooldown が持つ。
import { weightForDistance } from '../../data/attacks.js';

export class BossBrainComponent {
  constructor(boss, aiConfig) {
    this.boss = boss;
    this.config = aiConfig;
    this.enabled = false;   // Scene が戦闘中だけ有効にする
    this.idleT = 0;         // 次の攻撃までの残り（待機中だけ減る）
    this.cooldowns = {};    // 攻撃ID -> 残り秒
    this.lastAtk = '';
    this.scriptIndex = 0;   // 本気モードの脚本の位置
    this.scriptLoop = 0;    // 本気モードの脚本の周回数
  }

  reset() {
    this.idleT = 0;
    this.cooldowns = {};
    this.lastAtk = '';
    this.scriptIndex = 0;
    this.scriptLoop = 0;
  }

  cooldownOf(id) {
    return this.cooldowns[id] || 0;
  }

  // 毎フレーム: クールダウンは攻撃中も進む。攻撃間隔は待機中だけ減る
  update(dt) {
    for (const k in this.cooldowns) {
      if (this.cooldowns[k] > 0) this.cooldowns[k] -= dt;
    }
    if (!this.enabled) return;
    if (this.boss.stateName === 'idle') {
      this.idleT -= dt;
    }
  }

  // 今使える攻撃の一覧（段階で変わる）
  availableAttacks() {
    const c = this.config;
    if (this.boss.serious) return c.seriousAttacks || c.attacks || [];
    if (c.attacksPhase1) return this.boss.phase2 ? c.attacksPhase2 : c.attacksPhase1;
    return c.attacks || [];
  }

  // 攻撃を選ぶ（choose 状態から呼ばれる）。選べなければ null
  pickAttack() {
    const boss = this.boss;
    const player = boss.target;
    if (!player) return null;
    const dist = Math.abs(player.x - boss.x);

    // 本気モードは脚本で押し切る（攻撃そのものを変えて仮説を壊す）
    if (boss.serious && this.config.seriousScript) {
      return this.pickScriptedAttack(dist);
    }

    const options = [];
    for (const id of this.availableAttacks()) {
      if (this.cooldownOf(id) > 0) continue;
      const attack = boss.config.attacks[id];
      if (!attack) continue;
      let w = weightForDistance(attack, dist, boss.serious);
      if (w <= 0) continue;
      if (this.lastAtk === id) w *= this.config.antiRepeat ?? 0.35;
      options.push({ id, w });
    }
    if (!options.length) return null;
    let sum = 0;
    for (const o of options) sum += o.w;
    let r = Math.random() * sum;
    for (const o of options) {
      r -= o.w;
      if (r <= 0) return o.id;
    }
    return options[0].id;
  }

  // 本気モードの脚本: 順番に攻撃を出す。周回ごとに予備動作と間隔が速くなる
  pickScriptedAttack(dist) {
    const script = this.config.seriousScript;
    const id = script[this.scriptIndex % script.length];
    const attack = this.boss.config.attacks[id];
    if (!attack) return null;
    // 脚本の攻撃が距離的に出せない時は、近づくまで待つ（間合い調整が寄せる）
    if (weightForDistance(attack, dist, true) <= 0 && this.cooldownOf(id) > 0) return null;
    this.scriptIndex += 1;
    if (this.scriptIndex % script.length === 0) this.scriptLoop += 1;
    return id;
  }

  // 本気モードの速さ倍率（周回で上がる）
  seriousWindupScale() {
    const scales = this.config.seriousWindupScales || [1];
    return scales[Math.min(this.scriptLoop, scales.length - 1)];
  }

  seriousIdleScale() {
    const scales = this.config.seriousIdleScales || [1];
    return scales[Math.min(this.scriptLoop, scales.length - 1)];
  }

  // 攻撃開始時に呼ぶ: クールダウンを張り、次の攻撃間隔を決める
  onAttackStarted(id) {
    const attack = this.boss.config.attacks[id];
    if (attack) this.cooldowns[id] = attack.cooldown || 0;
    this.lastAtk = id;
    this.idleT = this.nextIdleInterval();
  }

  nextIdleInterval() {
    const c = this.config;
    let range = c.idle;
    if (this.boss.serious && c.seriousIdle) range = c.seriousIdle;
    else if (this.boss.phase2 && c.phase2Idle) range = c.phase2Idle;
    const [min, max] = range;
    let t = min + Math.random() * (max - min);
    if (this.boss.serious) t *= this.seriousIdleScale();
    return t;
  }
}
export default BossBrainComponent;
