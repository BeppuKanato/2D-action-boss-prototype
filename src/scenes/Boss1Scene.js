// Boss1Scene.js — 冒険ボス1戦（突き・連続・溜め・振り下ろし連携）
// ボスが歩いてきて戦闘開始。HP7以下で後半へ移行する。
// 敗れたらボス1戦の最初から再挑戦。倒したら勝利表示。
import { STAGE, BOSS_PROGRESS } from '../data/attacks.js';
import { EventBus, Events } from '../core/EventBus.js';
import { CameraFx } from '../core/CameraFx.js';
import { Player } from '../entities/Player.js';
import { Boss1 } from '../entities/Boss1.js';
import { Hud } from '../ui/Hud.js';
import { SettingsPanel } from '../ui/SettingsPanel.js';
import { createStageBackground } from './StageBackground.js';

export class Boss1Scene extends Phaser.Scene {
  constructor() {
    super('Boss1Scene');
  }

  create() {
    this.stageBg = createStageBackground(this);
    this.cameraFx = new CameraFx(this);

    this.player = new Player(this, BOSS_PROGRESS.boss1PlayerX);
    this.boss = new Boss1(this, BOSS_PROGRESS.boss1EnterX);
    this.player.setBossRef(this.boss);
    this.boss.setTarget(this.player);
    this.boss.setSound(this.player.sound);
    this.player.setInputEnabled(true);

    this.hud = new Hud(this, this.player.input);
    this.hud.setBossMode('boss1');
    this.settings = new SettingsPanel(this, this.player.input, () => this.applyInputGate());
    this.hud.onSettingsClick(() => { this.player.sound.ensure(); this.settings.show(); });
    this.hud.onSoundClick(() => this.player.sound.toggle());
    this._debugOpen = false;
    this.hud.onDebugClick(() => this.openDebug());

    this.mode = 'enter'; // enter | fight | win | defeat
    this.winT = 0;
    this.winShown = false;
    this.boss.invulnerable = true; // 登場中は当たらない
    this.boss.brain.enabled = false;
    this.cameraFx.pullBack(400);

    this._onPlayerDown = () => {
      if (this.mode !== 'fight' && this.mode !== 'enter') return;
      this.mode = 'defeat';
      this.player.setInputEnabled(false);
      this.hud.showOverlay('倒れた', [
        { label: '再挑戦', onClick: () => this.startBoss1() },
        { label: '最初から', sub: true, onClick: () => this.scene.start('TutorialScene', { skipTitle: true }) },
      ]);
    };
    this._onBossDown = () => {
      if (this.mode !== 'fight') return;
      this.mode = 'win';
      this.winT = 0;
      this.winShown = false;
    };
    EventBus.on(Events.PLAYER_DOWN, this._onPlayerDown);
    EventBus.on(Events.BOSS_DOWN, this._onBossDown);

    this._onKeyDown = (e) => {
      if (this._debugOpen) return;
      if (e.code === 'F2') { e.preventDefault(); this.openDebug(); return; }
      this.player.sound.ensure();
      const action = this.player.input.config.kbActionFor(e.code);
      if (action === 'restart' && (this.mode === 'fight' || this.mode === 'enter')) {
        this.startBoss1();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
    this.input.on('pointerdown', () => this.player.sound.ensure());
    this.events.once('shutdown', () => this.cleanup());
  }

  // 設定画面／デバッグを閉じた後に、今の場面の入力可否を戻す
  applyInputGate() {
    if (this.mode === 'fight' || this.mode === 'enter') this.player.setInputEnabled(true);
    else this.player.setInputEnabled(false);
  }

  // モーションデバッグを開く（この場面を止めて上に重ねる。閉じるとそのまま再開）
  openDebug() {
    if (this._debugOpen || this.settings.open) return;
    this._debugOpen = true;
    this.player.setInputEnabled(false);
    this.scene.launch('DebugScene', {
      returnScene: this.scene.key,
      charKey: 'boss1',
      onClose: () => { this._debugOpen = false; this.applyInputGate(); },
    });
    this.scene.pause();
  }

  cleanup() {
    EventBus.off(Events.PLAYER_DOWN, this._onPlayerDown);
    EventBus.off(Events.BOSS_DOWN, this._onBossDown);
    window.removeEventListener('keydown', this._onKeyDown);
    if (this.settings) this.settings.destroy();
    if (this.hud) this.hud.destroy();
    if (this.player) this.player.destroy();
    if (this.boss) this.boss.destroy();
    if (this.stageBg) this.stageBg.destroy();
  }

  // 再挑戦: 登場を省いて戦闘開始位置から
  startBoss1() {
    this.hud.hideOverlay();
    this.mode = 'fight';
    this.winShown = false;
    this.player.reset(BOSS_PROGRESS.boss1PlayerX);
    this.player.guard.allowTimeRecovery = true;
    this.player.setInputEnabled(true);
    this.boss.reset(BOSS_PROGRESS.boss1FightX);
    this.boss.brain.enabled = true;
    this.boss.brain.idleT = this.boss.config.ai.initialIdle;
    this.cameraFx.pullBack(400);
  }

  update(time, delta) {
    const scale = this.time.timeScale || 1;
    const dt = (delta * scale) / 1000;
    const dtMs = delta * scale;

    const padRestart = this.player.input.gamepad.isDown('restart');
    if (padRestart && !this._padRestartPrev && (this.mode === 'fight' || this.mode === 'enter')) {
      this.startBoss1();
    }
    this._padRestartPrev = padRestart;

    if (this.mode === 'enter') {
      if (this.boss.walkToTarget(BOSS_PROGRESS.boss1FightX, dt)) {
        this.mode = 'fight';
        this.boss.invulnerable = false;
        this.boss.brain.enabled = true;
        this.boss.brain.idleT = this.boss.config.ai.initialIdle;
      }
    } else if (this.mode === 'win') {
      this.winT += dt;
      if (this.winT > BOSS_PROGRESS.winOverlayDelay && !this.winShown) {
        this.winShown = true;
        this.hud.showOverlay('勝利', [
          { label: 'もう一度', onClick: () => this.startBoss1() },
          { label: '最初から', sub: true, onClick: () => this.scene.start('TutorialScene', { skipTitle: true }) },
        ]);
      }
    }

    this.player.sprite.anims.timeScale = scale;
    this.boss.setAnimTimeScale(scale);
    this.player.update(time, dtMs);
    this.boss.update(time, dtMs);

    this.hud.setPlayerHp(this.player.hp);
    this.hud.setGuardDurability(this.player.guardDurability);
    this.hud.setBossValue(this.boss.hp);
    this.hud.update();
  }
}
export default Boss1Scene;
