// Player.js — プレイヤー本体（部品を束ねる入れ物。場面の進行は Scene が持つ）
// 公開API:
//   update(time, deltaMs)        毎フレーム呼ぶ
//   takeHit(attackData)          ボスの攻撃を受ける。戻り値: 'counter'|'guard'|'break'|'hurt'|'miss'
//   startBreak()                 ガードブレイク開始（仰け反り→膝立ち）
//   applyBreakPunish()           大技が当たった（2ダメージ・耐久35へ）
//   setInputEnabled(bool)        凍結場面などで入力を止める
//   x / y / facing / hp / guardDurability / stateName / alive
//   setBossRef(boss)             斬りの当たり判定用にボス参照を渡す（{x} を持つもの）
// attackData の形: { damage, guardCost, canCounter, kind, reach, heightBand,
//                    impactX, impactRadius, attackerX, attackerDir }
import { TUNING } from '../data/tuning.js';
import { EventBus, Events } from '../core/EventBus.js';
import { StateMachine } from '../state/StateMachine.js';
import { createPlayerStates } from '../state/PlayerStates.js';
import { InputComponent } from '../components/input/InputComponent.js';
import { PhysicsComponent } from '../components/movement/PhysicsComponent.js';
import { WalkComponent } from '../components/movement/WalkComponent.js';
import { JumpComponent } from '../components/movement/JumpComponent.js';
import { StepComponent } from '../components/movement/StepComponent.js';
import { SlashComponent } from '../components/combat/SlashComponent.js';
import { GuardComponent } from '../components/combat/GuardComponent.js';
import { CounterComponent } from '../components/combat/CounterComponent.js';
import { HitboxComponent } from '../components/combat/HitboxComponent.js';
import { HealthComponent } from '../components/combat/HealthComponent.js';
import { AnimationComponent } from '../components/render/AnimationComponent.js';
import { EffectsComponent } from '../components/render/EffectsComponent.js';
import { SoundComponent } from '../components/render/SoundComponent.js';
import { CameraFx } from '../core/CameraFx.js';

export class Player {
  constructor(scene, x = TUNING.PLAYER_START_X) {
    this.scene = scene;
    this.sprite = scene.add.sprite(x, TUNING.GROUND_Y, 'player')
      .setOrigin(96 / 192, 168 / 192).setScale(0.6271).setDepth(30); // 素材アトラスのアンカー(96,168)と表示倍率（立ち74px）

    this.input = new InputComponent(scene);
    this.physics = new PhysicsComponent(this.sprite);
    this.walk = new WalkComponent(this.physics);
    this.jump = new JumpComponent(this.physics);
    this.step = new StepComponent(this.physics);
    this.slash = new SlashComponent();
    this.guard = new GuardComponent(scene, this.physics);
    this.counter = new CounterComponent();
    this.health = new HealthComponent(TUNING.PLAYER_HP, true);
    this.anim = new AnimationComponent(scene, this.sprite);
    this.fx = new EffectsComponent(scene);
    this.sound = new SoundComponent();
    this.cameraFx = new CameraFx(scene);

    this.state = new StateMachine(this, createPlayerStates(), 'idle');
    this.inputEnabled = true;
    this.bossRef = null;

    // 着地・ジャンプ・ステップの演出（砂埃は蹴り足／足元に小さく）
    this._onLand = ({ hard, x: lx }) => {
      this.fx.dustSmall(lx);
      if (hard) this.sound.land();
    };
    this._onJump = ({ x: jx }) => { this.fx.dustSmall(jx - this.facing * 10); this.sound.jump(); };
    this._onStep = ({ x: sx }) => { this.fx.dustSmall(sx - this.facing * 12); this.sound.step(); };
    EventBus.on(Events.LAND, this._onLand);
    EventBus.on(Events.JUMP, this._onJump);
    EventBus.on(Events.STEP, this._onStep);
  }

  // --- 参照用ゲッター ---
  get x() { return this.physics.x; }
  get y() { return this.physics.y; }
  get facing() { return this.physics.facing; }
  get hp() { return this.health.hp; }
  get guardDurability() { return this.guard.durability; }
  get stateName() { return this.state.currentName; }
  get alive() { return this.health.alive; }
  get grounded() { return this.physics.grounded; }
  get heightAboveGround() { return this.physics.heightAboveGround; }

  setBossRef(boss) { this.bossRef = boss; }
  setInputEnabled(on) {
    this.inputEnabled = on;
    this.input.setEnabled(on);
  }

  reset(x = TUNING.PLAYER_START_X) {
    this.sprite.x = x;
    this.sprite.y = TUNING.GROUND_Y;
    this.physics.vx = 0; this.physics.vy = 0;
    this.physics.facing = 1; this.physics.grounded = true;
    this.health.reset();
    this.guard.reset();
    this.counter.cancel();
    this.state.change('idle');
  }

  moveDir() {
    if (!this.inputEnabled) return 0;
    let d = 0;
    if (this.input.isDown('left')) d -= 1;
    if (this.input.isDown('right')) d += 1;
    return d;
  }

  // idle/walk/guard から共通の行動入力を受ける
  tryCommonActions(dt, { allowWalk = true, fromGuard = false } = {}) {
    if (!this.inputEnabled) return;
    const input = this.input;
    const grounded = this.physics.grounded;

    if (grounded && input.buffered('counter')) {
      input.consume('counter');
      if (this.counter.tryStart()) {
        this.physics.vx = 0;
        this.sound.windup();
        this.state.change('stance');
        return;
      }
    }
    if (grounded && input.buffered('slash')) {
      input.consume('slash');
      if (this.slash.tryStart()) {
        this.sound.slash();
        this.state.change('slash');
        return;
      }
    }
    if (input.buffered('step')) {
      input.consume('step');
      const mv = this.moveDir();
      const dir = mv !== 0 ? mv : (this.bossRef ? (this.x < this.bossRef.x ? -1 : 1) : -this.facing);
      if (this.step.tryStart(dir)) { this.state.change('step'); return; }
    }
    if (grounded && input.buffered('jump')) {
      input.consume('jump');
      if (this.jump.tryJump()) { this.state.change('jump'); return; }
    }
    if (!fromGuard && grounded && input.isDown('guard')) {
      this.state.change('guard');
      return;
    }
    if (allowWalk) this.walk.update(dt, this.moveDir());
  }

  update(time, deltaMs) {
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.input.update(dt);
    this.health.update(dt);
    // 行動のクールダウンは状態の外でも進める（斬り直し等が詰まらないように）
    this.slash.tickCooldown(dt);
    this.counter.tickCooldown(dt);
    this.step.tickCooldown(dt);

    // ガード状態の更新（耐久回復・弧の描画）
    const canGuard = this.state.isAny(['idle', 'walk', 'guard', 'guard-hit']);
    this.guard.update(dt, this.inputEnabled && this.input.isDown('guard'), canGuard);

    this.state.update(dt);
    this.physics.update(dt);

    // 空中へ移ったら状態も合わせる
    if (!this.physics.grounded && this.state.isAny(['idle', 'walk', 'guard'])) {
      this.state.change('jump');
    }

    this.anim.update(this.state.currentName, this.facing, this.physics.vy);
    // 被弾直後の点滅（無敵時間の表示）
    this.sprite.setAlpha(this.health.invincible && this.alive ? (Math.floor(time / 80) % 2 ? 0.45 : 1) : 1);
  }

  // --- 攻撃の解決 ---
  resolveSlashHit() {
    if (!this.bossRef) return;
    if (HitboxComponent.slashReachesBoss(this.x, this.facing, this.bossRef.x, TUNING.SLASH_HIT_TOLERANCE)) {
      this.cameraFx.hitStop(TUNING.HITSTOP_SLASH);
      this.sound.hit();
      // Gemini preview: slash arc is baked into the sprite frame, so no separate arc FX.
      // this.fx.slashArc(this.x + this.facing * 40, this.y - 52, this.facing, false);
      EventBus.emit(Events.HIT, { damage: TUNING.SLASH_DAMAGE, source: 'slash', x: this.bossRef.x, y: this.y - 60 });
    }
  }

  onCounterContact() {
    const cp = this.counter.contactPoint;
    this.cameraFx.hitStop(TUNING.HITSTOP_COUNTER_CONTACT);
    this.cameraFx.focusSlowMo(cp.x, cp.y);
    this.cameraFx.shake(TUNING.SHAKE_LARGE, 160);
    this.cameraFx.flash(0.35);
    this.fx.counterSpark(cp.x, cp.y);
    this.sound.counterContact();
    // 踏み込み
    this.physics.x += cp.dir * TUNING.COUNTER_STEP_IN;
    this.sound.counterSlash();
  }

  onCounterDamage() {
    const cp = this.counter.contactPoint;
    this.cameraFx.hitStop(TUNING.HITSTOP_COUNTER_DAMAGE);
    this.cameraFx.shake(TUNING.SHAKE_LARGE, 160);
    // Gemini preview: counter arc is baked into the sprite frame.
    // this.fx.slashArc(this.x + this.facing * 42, this.y - 58, this.facing, true);
    this.sound.counterHit();
    this.guard.addBonus();
    this.fx.guardRecover(this.x, this.y - 20);
    // 飛翔体の弾き落としはボスへ届かない（ダメージなし、耐久回復のみ）
    if (!cp.noDamage) {
      EventBus.emit(Events.HIT, { damage: TUNING.COUNTER_DAMAGE, source: 'counter', x: cp.x, y: cp.y });
    }
  }

  // ボスの攻撃を受ける。幾何（距離・高さ）→ カウンター窓 → ガード → 被弾 の順で解決
  takeHit(attack) {
    if (!this.alive || this.state.is('down')) return 'miss';
    if (this.health.invincible) return 'miss';

    // 幾何判定: 届いていなければ当たらない（ステップ／ジャンプで避けた場合もここ）
    if (attack && (attack.reach !== undefined || attack.impactX !== undefined)) {
      const attacker = { x: attack.attackerX ?? (this.bossRef ? this.bossRef.x : this.x), dir: attack.attackerDir ?? -this.facing };
      if (!HitboxComponent.attackReachesPlayer(attacker, this, attack)) return 'miss';
    }

    const attackerX = attack?.attackerX ?? (this.bossRef ? this.bossRef.x : this.x + this.facing * 50);
    const dirFromAttacker = this.x < attackerX ? -1 : 1;

    // カウンター窓
    if (attack?.canCounter !== false && this.counter.windowOpen) {
      const cx = this.x + this.facing * 34;
      const cy = this.y - 52;
      if (this.counter.onContact(cx, cy, this.facing, { noDamage: !!attack?.counterNoDamage })) {
        this.state.change('counter-slash');
        return 'counter';
      }
    }

    // ガード（敵の方を向いている時のみ受け止める）
    const facingAttacker = Math.sign(attackerX - this.x) === this.facing || attackerX === this.x;
    if (this.guard.active && facingAttacker) {
      const result = this.guard.absorb(attack?.guardCost ?? TUNING.GUARD_COST_DEFAULT);
      this.physics.vx = dirFromAttacker * TUNING.GUARD_KNOCKBACK;
      this.cameraFx.hitStop(TUNING.HITSTOP_GUARD);
      this.fx.spark(this.x + this.facing * 26, this.y - 44, false);
      if (result === 'break') {
        this.startBreak();
        return 'break';
      }
      this.sound.guardHit();
      this.state.change('guard-hit');
      return 'guard';
    }

    // 被弾
    const dmg = attack?.damage ?? 1;
    this.health.damage(dmg, TUNING.IFRAME_TIME);
    this.physics.vx = dirFromAttacker * TUNING.HURT_KNOCKBACK;
    this.cameraFx.hitStop(TUNING.HITSTOP_HURT);
    this.cameraFx.shake(TUNING.SHAKE_MEDIUM, 140);
    this.fx.spark(this.x, this.y - 45, false);
    this.fx.damageNumber(this.x, this.y - 92, dmg, '#ff8a8a');
    this.sound.hurt();
    this.counter.cancel();
    if (!this.alive) {
      this.state.change('down');
    } else {
      this.state.change('hurt');
    }
    return 'hurt';
  }

  // ガードブレイク開始: 仰け反り（寄り＋スロー）→ 膝立ち。Scene が大技を出す
  startBreak() {
    const attackerX = this.bossRef ? this.bossRef.x : this.x + this.facing * 50;
    this.physics.vx = (this.x < attackerX ? -1 : 1) * 140;
    this.cameraFx.focusSlowMo(this.x, this.y - 52);
    this.sound.breakGuard();
    this.counter.cancel();
    this.state.change('break-recoil');
  }

  // 大技が当たった: 2ダメージ、耐久は35に戻る
  applyBreakPunish() {
    this.health.damage(TUNING.BREAK_PUNISH_DAMAGE, 1.0);
    this.guard.restoreAfterPunish();
    const attackerX = this.bossRef ? this.bossRef.x : this.x + this.facing * 50;
    this.physics.vx = (this.x < attackerX ? -1 : 1) * 260;
    this.cameraFx.hitStop(TUNING.HITSTOP_PUNISH);
    this.cameraFx.shake(TUNING.SHAKE_LARGE, 180);
    this.fx.dust(this.x, 10);
    this.fx.damageNumber(this.x, this.y - 92, TUNING.BREAK_PUNISH_DAMAGE, '#ff8a8a', true);
    this.sound.impact();
    this.state.change(this.alive ? 'hurt' : 'down');
  }

  destroy() {
    EventBus.off(Events.LAND, this._onLand);
    EventBus.off(Events.JUMP, this._onJump);
    EventBus.off(Events.STEP, this._onStep);
    this.input.destroy();
    this.guard.destroy();
    this.sprite.destroy();
  }
}
export default Player;
