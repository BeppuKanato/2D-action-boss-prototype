// Boss.js — チュートリアルボス（部品を束ねる入れ物）
// 思考（BossBrainComponent）・間合い（BossMovementComponent）・状態（BossStates）を束ねる。
// 9ダメージで本気モードに入り、攻撃そのものが変わる（仮説が通用しなくなる）。
// 個別場面では Scene が beginAttack / resumeAttack で場面を進める。
import { BOSS_CONFIGS, STAGE, BOSS_PROGRESS } from '../data/attacks.js';
import { TUNING } from '../data/tuning.js';
import { EventBus, Events } from '../core/EventBus.js';
import { StateMachine } from '../state/StateMachine.js';
import {
  createBossStates, beginAttack, resumeAttack, releaseHold, cancelToIdle,
  enterStagger, enterPunish, startGearup, enterSerious, updateShockwaves, updateProjectiles, playSfx,
} from '../state/BossStates.js';
import { BossBrainComponent } from '../components/boss/BossBrainComponent.js';
import { BossMovementComponent } from '../components/boss/BossMovementComponent.js';
import { EffectsComponent } from '../components/render/EffectsComponent.js';

export class Boss {
  constructor(scene, x, config = BOSS_CONFIGS.tutorial) {
    this.scene = scene;
    this.config = config;
    this.target = null;      // プレイヤー（Scene が setTarget で渡す）
    this.sound = null;       // Scene が setSound で渡す（プレイヤーと共有）

    const sp = config.sprite;
    this.shadow = scene.add.ellipse(x, TUNING.GROUND_Y + 8, sp.shadowRx * 2, 14, 0x000000, 0.35).setDepth(10);
    this.glow = scene.add.circle(x, TUNING.GROUND_Y - 52, 74, 0xffffff, 0)
      .setDepth(15).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.sprite = scene.add.sprite(x, TUNING.GROUND_Y, sp.texture)
      .setOrigin(sp.originX, sp.originY).setScale(sp.scale).setDepth(20);
    this.baseScale = sp.scale;
    this.originX = sp.originX;
    this.originY = sp.originY;
    this.frameWidth = sp.frameWidth;

    this.fx = new EffectsComponent(scene);
    this.brain = new BossBrainComponent(this, config.ai);
    this.movement = new BossMovementComponent(this, config.ai.movement);
    this.state = new StateMachine(this, createBossStates(), 'idle');

    this.facing = -1;
    this.airY = 0;
    this.vx = 0;
    this.moving = false;
    this.facingLocked = false;
    this.jitter = false;
    this.timeScale = 1;
    this.animStretch = 1;
    this.squash = 0;
    this.shockwaves = [];
    this.projectiles = [];
    this.attack = null;
    this.attackOpts = {};
    this.frozen = false;
    this.holding = false;
    this.released = false;
    this.punishLanded = false;
    this.invulnerable = false;  // 登場中など
    this.frozenAll = false;     // プレイヤーが倒れた後
    this.pendingPunish = false;
    this.mode = 'tutorial';     // 'tutorial' | 'mixed'
    this.serious = false;
    this.phase2 = false;
    this.damageTaken = 0;

    this._onHit = ({ damage, source }) => {
      this.takeDamage(damage, source === 'counter');
    };
    this._onGuardBreak = () => { this.pendingPunish = true; };
    this._onPlayerDown = () => {
      this.frozenAll = true;
      this.brain.enabled = false;
      this.sprite.anims.pause();
    };
    EventBus.on(Events.HIT, this._onHit);
    EventBus.on(Events.GUARD_BREAK, this._onGuardBreak);
    EventBus.on(Events.PLAYER_DOWN, this._onPlayerDown);
  }

  // --- 参照用ゲッター ---
  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }
  get stateName() { return this.state.currentName; }
  get hp() { return null; } // チュートリアルボスはHPではなく累計ダメージで進む

  setX(v) { this.sprite.x = Math.max(-80, Math.min(STAGE.W + 80, v)); }
  setAirY(v) {
    this.airY = v;
    this.sprite.y = TUNING.GROUND_Y - v;
  }
  setTarget(player) { this.target = player; }
  setSound(sound) { this.sound = sound; }
  setAnimTimeScale(s) {
    this.timeScale = s;
    this.sprite.anims.timeScale = s * (this.animStretch || 1);
  }

  setGlow(color) {
    if (color == null) {
      this.glow.setVisible(false);
      return;
    }
    this.glow.setFillStyle(color, 1).setAlpha(0.16).setVisible(true);
  }

  // --- 場面制御（Scene から） ---
  setMode(mode) {
    this.mode = mode;
    this.brain.enabled = mode === 'mixed';
  }

  beginAttack(id, opts = {}) { beginAttack(this, id, opts); }
  resumeAttack() { resumeAttack(this); }
  releaseHold() { releaseHold(this); }
  cancelToIdle() { cancelToIdle(this); }
  startGearup(opts = {}) { startGearup(this, opts); }

  walkToTarget(targetX, dt, speed = STAGE.WALK_IN_SPEED) {
    this.movement.facePlayer();
    return this.movement.walkTo(targetX, dt, speed);
  }

  reset(x) {
    this.sprite.setPosition(x, TUNING.GROUND_Y).setAngle(0).setAlpha(1).clearTint();
    this.sprite.anims.resume();
    this.facing = -1;
    this.airY = 0;
    this.vx = 0;
    this.moving = false;
    this.facingLocked = false;
    this.jitter = false;
    this.squash = 0;
    this.damageTaken = 0;
    this.serious = false;
    this.phase2 = false;
    this.frozen = false;
    this.holding = false;
    this.released = false;
    this.punishLanded = false;
    this.invulnerable = false;
    this.frozenAll = false;
    this.pendingPunish = false;
    this.attack = null;
    for (const s of this.shockwaves) if (s.gfx) s.gfx.destroy();
    this.shockwaves = [];
    for (const p of this.projectiles) if (p.spr) p.spr.destroy();
    this.projectiles = [];
    this.setGlow(null);
    this.brain.reset();
    this.brain.enabled = false;
    this.state.change('idle');
  }

  // --- ダメージ ---
  takeDamage(n, isCounter = false) {
    if (this.frozenAll || this.invulnerable || this.state.is('down')) return;
    this.damageTaken += n;
    this.fx.damageNumber(this.x, this.y - 130, `-${n}`, isCounter ? '#ffd166' : '#ffffff', isCounter);
    this.fx.spark(this.x, this.y - 62, isCounter);
    if (isCounter) this.squash = 1;
    EventBus.emit(Events.BOSS_DAMAGED, { damage: n, damageTaken: this.damageTaken, isCounter, source: 'boss' });
    if (this.mode === 'mixed' && this.damageTaken >= BOSS_PROGRESS.seriousThreshold && !this.serious) {
      this.enterSeriousMode();
      return;
    }
    if (!isCounter && this.config.staggerOnSlash) {
      const p = this.target;
      const vx = p ? (this.x >= p.x ? 1 : -1) * 140 : 0;
      enterStagger(this, STAGE.SLASH_STAGGER, vx);
    }
  }

  // 本気モード入り: 構え・発光・音で伝え、攻撃そのものを変える
  enterSeriousMode() {
    this.serious = true;
    this.sprite.setTint(this.config.tintSerious || 0xff8a7a);
    this.setGlow(this.config.glowSerious);
    playSfx(this, 'serious');
    if (this.scene.cameraFx) this.scene.cameraFx.shake(TUNING.SHAKE_LARGE, 200);
    this.fx.spark(this.x, this.y - 60, true);
    EventBus.emit(Events.SERIOUS_MODE, {});
    enterSerious(this);
  }

  update(time, deltaMs) {
    if (this.frozenAll) return;
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.brain.update(dt);
    this.movement.update(dt);
    this.state.update(dt);
    updateShockwaves(this, dt);
    updateProjectiles(this, dt);
    if (this.pendingPunish) {
      this.pendingPunish = false;
      enterPunish(this);
    }
    // 表示の同期（向き・影・発光・溜めの震え・潰れ）
    this.sprite.setFlipX(this.facing < 0);
    const jx = this.jitter ? Math.sin(time * 0.046) * 1.3 : 0;
    this.shadow.setPosition(this.x, TUNING.GROUND_Y + 8);
    this.glow.setPosition(this.x, this.sprite.y - 52);
    if (this.glow.visible) {
      this.glow.setAlpha(0.16 + Math.sin(time * 0.006) * 0.05);
    }
    if (this.squash > 0) this.squash = Math.max(0, this.squash - dt * 7);
    this.sprite.setScale(this.baseScale, this.baseScale * (1 - this.squash * 0.18));
    // 溜めの震えは原点の微小なずれで見せる（位置の判定には影響させない）
    this.sprite.setOrigin(this.originX - jx / (this.frameWidth * this.baseScale), this.originY);
  }

  destroy() {
    EventBus.off(Events.HIT, this._onHit);
    EventBus.off(Events.GUARD_BREAK, this._onGuardBreak);
    EventBus.off(Events.PLAYER_DOWN, this._onPlayerDown);
    for (const s of this.shockwaves) if (s.gfx) s.gfx.destroy();
    for (const p of this.projectiles) if (p.spr) p.spr.destroy();
    this.sprite.destroy();
    this.shadow.destroy();
    this.glow.destroy();
  }
}
export default Boss;
