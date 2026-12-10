// Boss1.js — 冒険ボス1（斧槍。突き・連続・溜め・振り下ろし連携・槍投げ・上から強襲）
// HP14。HP7以下で後半へ移行し（構え＋紫の発光＋音）、攻撃が増える。
// ガードブレイクの大技は溜め振り下ろし。倒れたら倒れる演出の後、勝利表示へ。
import { BOSS_CONFIGS, BOSS_PROGRESS } from '../data/attacks.js';
import { TUNING } from '../data/tuning.js';
import { EventBus, Events } from '../core/EventBus.js';
import { Boss } from './Boss.js';
import { enterDown, playSfx } from '../state/BossStates.js';
import { HealthComponent } from '../components/combat/HealthComponent.js';

export class Boss1 extends Boss {
  constructor(scene, x) {
    super(scene, x, BOSS_CONFIGS.boss1);
    this.health = new HealthComponent(BOSS_PROGRESS.boss1Hp, false);
    this.pendingGear = false;
    this.mode = 'boss1';
  }

  get hp() { return this.health.hp; }

  setMode() {
    this.mode = 'boss1';
  }

  reset(x) {
    super.reset(x);
    this.health.reset();
    this.pendingGear = false;
    this.mode = 'boss1';
  }

  takeDamage(n, isCounter = false) {
    if (this.frozenAll || this.invulnerable || this.state.is('down')) return;
    this.fx.damageNumber(this.x, this.y - 130, `-${n}`, isCounter ? '#ffd166' : '#ffffff', isCounter);
    this.fx.spark(this.x, this.y - 62, isCounter);
    if (isCounter) this.squash = 1;
    // HealthComponent が BOSS_DAMAGED / BOSS_DOWN を流す
    this.health.damage(n);
    if (this.health.hp <= 0) {
      this.pendingGear = false;
      this.brain.enabled = false;
      playSfx(this, 'success');
      if (this.scene.cameraFx) this.scene.cameraFx.shake(TUNING.SHAKE_MEDIUM, 160);
      this.fx.dust(this.x, 10);
      enterDown(this);
      return;
    }
    if (this.health.hp <= BOSS_PROGRESS.boss1Phase2Hp && !this.phase2) {
      this.pendingGear = true; // 攻撃の合間に後半へ移行する
    }
  }

  // 後半移行: 構え＋青緑の発光＋音（セリフなし）
  enterPhase2() {
    this.phase2 = true;
    this.pendingGear = false;
    EventBus.emit(Events.BOSS_PHASE2, {});
    this.startGearup({
      dur: BOSS_PROGRESS.boss1GearDuration,
      anim: this.config.anims.gearup,
      glow: this.config.glowPhase2,
      keepGlow: true,
      shake: true,
    });
    this.fx.spark(this.x, this.y - 60, true);
  }

  update(time, deltaMs) {
    if (this.pendingGear && !this.phase2 && (this.stateName === 'idle' || this.stateName === 'choose')) {
      this.enterPhase2();
    }
    super.update(time, deltaMs);
  }
}
export default Boss1;
