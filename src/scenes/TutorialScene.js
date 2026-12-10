// TutorialScene.js — チュートリアル場面（個別場面1〜5 → 混合フェーズ → 本気モード → 最初の敗北）
// 個別場面の流れ: 予備動作が見える → 凍結点でカメラが寄りボタン名が出て止まる
// → 正しい入力で動き出す（間違った入力では何も起きない・被弾もしない）。
// 混合フェーズでは覚えた操作を自分で選んで戦い、9ダメージで本気モードに入る。
import { TUNING } from '../data/tuning.js';
import { STAGE, TUTORIAL_SCENES, TUTORIAL_FLOW, BOSS_PROGRESS } from '../data/attacks.js';
import { EventBus, Events } from '../core/EventBus.js';
import { CameraFx } from '../core/CameraFx.js';
import { Player } from '../entities/Player.js';
import { Boss } from '../entities/Boss.js';
import { Hud } from '../ui/Hud.js';
import { SettingsPanel } from '../ui/SettingsPanel.js';
import { createStageBackground } from './StageBackground.js';
import { playSfx } from '../state/BossStates.js';

const GROUND = TUNING.GROUND_Y;

export class TutorialScene extends Phaser.Scene {
  constructor() {
    super('TutorialScene');
  }

  create(data = {}) {
    this.stageBg = createStageBackground(this);
    this.cameraFx = new CameraFx(this);

    this.player = new Player(this, 380);
    this.boss = new Boss(this, 820);
    this.player.setBossRef(this.boss);
    this.boss.setTarget(this.player);
    this.boss.setSound(this.player.sound);
    this.player.setInputEnabled(false);

    this.hud = new Hud(this, this.player.input);
    this.hud.setBossMode('tutorial');
    this.settings = new SettingsPanel(this, this.player.input, () => this.applyInputGate());
    this.hud.onSettingsClick(() => { this.player.sound.ensure(); this.settings.show(); });
    this.hud.onSoundClick(() => this.player.sound.toggle());
    this._debugOpen = false;
    this.hud.onDebugClick(() => this.openDebug());

    this.mode = 'title'; // title | tut | trans | mixed | defeat
    this.sceneIdx = 0;
    this.phase = 'enter';
    this.phaseT = 0;
    this.wrongT = 0;
    this.transT = 0;
    this.counterDone = false;
    this._tutPress = null;
    this._padPrev = {};

    this._onBossDamaged = ({ damage, isCounter }) => {
      if (this.mode !== 'tut') return;
      if ((this.phase === 'approach' || this.phase === 'opening') && damage >= 1 && !isCounter) {
        this.tutSuccess();
      }
    };
    this._onCounterSuccess = () => {
      if (this.mode === 'tut' && this.sceneIdx === 4 && this.phase === 'swing') {
        this.counterDone = true;
      }
    };
    this._onPlayerDown = () => {
      if (this.mode !== 'mixed') return;
      this.mode = 'defeat';
      this.player.setInputEnabled(false);
      this.hud.hidePrompt();
      this.hud.showOverlay('倒れた', [
        { label: '進む', onClick: () => this.scene.start('Boss1Scene') },
        { label: '再挑戦', sub: true, onClick: () => this.startMixed() },
        { label: '最初から', sub: true, onClick: () => this.startTutorial() },
      ]);
    };
    this._onSerious = () => this.stageBg.setSerious(true);
    EventBus.on(Events.BOSS_DAMAGED, this._onBossDamaged);
    EventBus.on(Events.COUNTER_SUCCESS, this._onCounterSuccess);
    EventBus.on(Events.PLAYER_DOWN, this._onPlayerDown);
    EventBus.on(Events.SERIOUS_MODE, this._onSerious);

    // 凍結場面の入力は Scene が先に受け取る（プレイヤー入力は止めてある）
    this._onKeyDown = (e) => {
      if (this._debugOpen) return;
      if (e.code === 'F2') { e.preventDefault(); this.openDebug(); return; }
      this.player.sound.ensure();
      const action = this.player.input.config.kbActionFor(e.code);
      if (!action) return;
      if (action === 'restart') { this.onRestart(); return; }
      if (this.mode === 'tut' && this.phase === 'wait') this._tutPress = action;
    };
    window.addEventListener('keydown', this._onKeyDown);
    this.input.on('pointerdown', () => this.player.sound.ensure());
    this.events.once('shutdown', () => this.cleanup());

    if (data.skipTitle) this.startTutorial();
    else this.hud.showTitle(() => { this.player.sound.ensure(); this.startTutorial(); });
  }

  cleanup() {
    EventBus.off(Events.BOSS_DAMAGED, this._onBossDamaged);
    EventBus.off(Events.COUNTER_SUCCESS, this._onCounterSuccess);
    EventBus.off(Events.PLAYER_DOWN, this._onPlayerDown);
    EventBus.off(Events.SERIOUS_MODE, this._onSerious);
    window.removeEventListener('keydown', this._onKeyDown);
    if (this.settings) this.settings.destroy();
    if (this.hud) this.hud.destroy();
    if (this.player) this.player.destroy();
    if (this.boss) this.boss.destroy();
    if (this.stageBg) this.stageBg.destroy();
  }

  // モーションデバッグを開く（この場面を止めて上に重ねる。閉じるとそのまま再開）
  openDebug() {
    if (this._debugOpen || this.settings.open) return;
    this._debugOpen = true;
    this.player.setInputEnabled(false);
    this.scene.launch('DebugScene', {
      returnScene: this.scene.key,
      charKey: 'boss',
      onClose: () => { this._debugOpen = false; this.applyInputGate(); },
    });
    this.scene.pause();
  }

  // 設定画面を閉じた後に、今の場面の入力可否を戻す
  applyInputGate() {
    if (this.mode === 'mixed') this.player.setInputEnabled(true);
    else if (this.mode === 'tut' && ['swing', 'approach', 'opening'].includes(this.phase)) {
      this.player.setInputEnabled(true);
    } else {
      this.player.setInputEnabled(false);
    }
  }

  onRestart() {
    if (this.mode === 'tut') this.setupScene(this.sceneIdx);
    else if (this.mode === 'mixed') this.startMixed();
  }

  startTutorial() {
    this.hud.hideOverlay();
    this.stageBg.setSerious(false);
    this.setupScene(0);
  }

  setupScene(i) {
    const st = TUTORIAL_SCENES[i];
    this.mode = 'tut';
    this.sceneIdx = i;
    this.phase = 'enter';
    this.phaseT = 0;
    this.wrongT = 0;
    this.counterDone = false;
    this._tutPress = null;

    this.player.reset(st.playerX);
    this.player.guard.allowTimeRecovery = false; // 場面の段取りのため回復を止める
    if (st.guardStart != null) this.player.guard.durability = st.guardStart;
    this.player.setInputEnabled(false);

    this.boss.reset(st.bossX);
    this.boss.setMode('tutorial');

    const midX = (st.playerX + st.bossX) / 2;
    if (st.camZoomEnter) this.cameraFx.freezeZoom(midX, 300, st.camZoomEnter, 350);
    else this.cameraFx.pullBack(350);
    this.hud.hidePrompt();
    this.hud.hideOverlay();
  }

  staging() { return TUTORIAL_SCENES[this.sceneIdx]; }

  tutSuccess() {
    if (this.phase === 'done') return;
    this.phase = 'done';
    this.phaseT = 0;
    this.hud.hidePrompt();
    this.boss.releaseHold();
    this.player.setInputEnabled(false);
    if (this.staging().successSfx) playSfx(this.boss, 'success');
  }

  nextScene() {
    if (this.sceneIdx < TUTORIAL_SCENES.length - 1) this.setupScene(this.sceneIdx + 1);
    else this.startTransition();
  }

  // 混合フェーズへ: カメラが引き、ボスがギアを上げる（構え・発光・音）
  startTransition() {
    this.mode = 'trans';
    this.transT = 0;
    this.player.setInputEnabled(false);
    this.boss.cancelToIdle();
    this.boss.startGearup({
      dur: BOSS_PROGRESS.gearUpDuration,
      raiseAt: BOSS_PROGRESS.gearUpRaiseAt,
      glow: this.boss.config.glowGearup,
    });
    this.cameraFx.pullBack(600);
  }

  startMixed() {
    this.mode = 'mixed';
    this.hud.hideOverlay();
    this.hud.hidePrompt();
    this.stageBg.setSerious(false);
    this.player.reset(BOSS_PROGRESS.mixedPlayerX);
    this.player.guard.allowTimeRecovery = true;
    this.player.setInputEnabled(true);
    this.boss.reset(BOSS_PROGRESS.mixedBossX);
    this.boss.setMode('mixed');
    this.cameraFx.pullBack(400);
  }

  // 凍結場面で正しいボタンが押された: 入力を開いてその行動を起こさせる
  pressAction(action) {
    this.player.input.keyboard.state[action] = true;
    this.player.input.touch.state[action] = true;
    this.player.setInputEnabled(true);
  }

  // コントローラー／タッチの押下を凍結場面の入力として拾う
  pollAltInput() {
    if (this.mode !== 'tut' || this.phase !== 'wait') return;
    for (const action of TUTORIAL_FLOW.actionButtons) {
      const down = this.player.input.gamepad.isDown(action) || this.player.input.touch.isDown(action);
      if (down && !this._padPrev[action]) this._tutPress = action;
      this._padPrev[action] = down;
    }
  }

  updateTut(dt) {
    const st = this.staging();
    const boss = this.boss;
    this.phaseT += dt;
    if (this.wrongT > 0) this.wrongT -= dt;

    if (this.phase === 'done') {
      if (this.phaseT > TUTORIAL_FLOW.sceneDoneDelay) this.nextScene();
      return;
    }

    if (this.phase === 'enter') {
      if (st.standoff != null) {
        if (this.phaseT > st.standoff) this.beginSceneAttack();
      } else {
        const target = this.player.x + st.walkTargetOffset;
        if (boss.walkToTarget(target, dt)) this.beginSceneAttack();
      }
      return;
    }

    if (this.phase === 'windup') {
      if (boss.frozen) {
        this.phase = 'wait';
        this.phaseT = 0;
        const midX = (this.player.x + boss.x) / 2;
        this.cameraFx.freezeZoom(midX, 300, st.camZoom, 250);
      }
      return;
    }

    if (this.phase === 'wait') {
      this.pollAltInput();
      const press = this._tutPress;
      this._tutPress = null;
      if (press) {
        if (press === st.expected) {
          this.pressAction(press);
          boss.resumeAttack();
          this.phase = 'swing';
          this.phaseT = 0;
          this.hud.hidePrompt();
        } else if (TUTORIAL_FLOW.actionButtons.includes(press)) {
          this.wrongT = TUTORIAL_FLOW.wrongFlash; // 間違った入力では何も起きない
        }
      }
      return;
    }

    if (this.phase === 'swing') {
      if (st.afterSwing === 'approach' && boss.stateName === 'stuck') {
        this.phase = 'approach';
        this.phaseT = 0;
        const midX = (this.player.x + boss.x) / 2;
        this.cameraFx.freezeZoom(midX, 300, st.camZoomApproach || TUNING.CAMERA_APPROACH_ZOOM, 350);
      } else if (st.afterSwing === 'opening') {
        const opened = st.id === 2
          ? (boss.stateName === 'recovery' && boss.holding)
          : boss.stateName === 'stuck';
        if (opened) {
          this.phase = 'opening';
          this.phaseT = 0;
        }
      } else if (st.afterSwing === 'punish') {
        if (boss.punishLanded) this.tutSuccess();
      } else if (st.afterSwing === 'counter') {
        if (this.counterDone) this.tutSuccess();
      }
      return;
    }
    // approach / opening は斬りの連絡（BOSS_DAMAGED）で進む
  }

  beginSceneAttack() {
    const st = this.staging();
    this.phase = 'windup';
    this.phaseT = 0;
    this.boss.beginAttack(st.attackId, {
      freeze: st.freeze,
      windupOverride: st.windupOverride,
      tutorialHold: st.afterSwing === 'approach' || (st.afterSwing === 'opening' && st.id === 3),
      holdRecovery: st.afterSwing === 'opening' && st.id === 2,
    });
    const midX = (this.player.x + this.boss.x) / 2;
    this.cameraFx.freezeZoom(midX, 300, st.camZoom, 350);
  }

  updatePrompts() {
    if (this.mode !== 'tut') return;
    const st = this.staging();
    if (this.phase === 'wait') {
      this.hud.showPrompt(
        st.expected,
        this.player.x,
        this.player.y - TUTORIAL_FLOW.promptPlayerY,
        this.wrongT > 0,
      );
    } else if (this.phase === 'approach' || this.phase === 'opening') {
      if (Math.abs(this.boss.x - this.player.x) <= STAGE.SLASH_REACH) {
        this.hud.showPrompt('slash', this.boss.x, this.boss.y - TUTORIAL_FLOW.promptBossY, false);
      } else {
        this.hud.hidePrompt();
      }
    }
  }

  update(time, delta) {
    // スロー・ヒットストップは CameraFx が timeScale で行う。実体へも同じ倍率を渡す
    const scale = this.time.timeScale || 1;
    const dt = (delta * scale) / 1000;
    const dtMs = delta * scale;

    // コントローラーのリスタート（Startボタン）
    const padRestart = this.player.input.gamepad.isDown('restart');
    if (padRestart && !this._padRestartPrev) this.onRestart();
    this._padRestartPrev = padRestart;

    if (this.mode === 'tut') this.updateTut(dt);
    else if (this.mode === 'trans') {
      this.transT += dt;
      if (this.transT >= BOSS_PROGRESS.gearUpDuration) this.startMixed();
    }

    this.player.sprite.anims.timeScale = scale;
    this.boss.setAnimTimeScale(scale);
    this.player.update(time, dtMs);
    this.boss.update(time, dtMs);
    if (this.mode === 'tut') this.updatePrompts();

    this.hud.setPlayerHp(this.player.hp);
    this.hud.setGuardDurability(this.player.guardDurability);
    this.hud.setBossValue(this.boss.damageTaken);
    this.hud.update();
  }
}
export default TutorialScene;
