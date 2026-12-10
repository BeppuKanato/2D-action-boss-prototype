// PlayerStates.js — プレイヤーの状態定義（状態ごとに部品を配線する）
// 状態: idle / walk / jump / step / slash / stance / counter-slash / guard /
//       guard-hit / break-recoil / kneel / hurt / down
// 遷移の判断はここ、数値は tuning.js、実際の動作は各 Component が担う。
import { TUNING } from '../data/tuning.js';

export function createPlayerStates() {
  return {
    idle: {
      update(p, dt) {
        p.tryCommonActions(dt, { allowWalk: true });
        if (p.state.is('idle') && p.moveDir() !== 0) p.state.change('walk');
      },
    },

    walk: {
      update(p, dt) {
        p.tryCommonActions(dt, { allowWalk: true });
        if (!p.state.is('walk')) return;
        if (!p.physics.grounded) { p.state.change('jump'); return; }
        if (p.moveDir() === 0) p.state.change('idle');
      },
    },

    // ジャンプ予備動作: しゃがみコマを0.05秒見せてから跳ぶ
    'jump-crouch': {
      update(p, dt) {
        if (p.state.timeInState >= 0.05) {
          if (p.jump.tryJump()) p.state.change('jump');
          else p.state.change('idle');
        }
      },
    },

    jump: {
      enter(p) { /* ジャンプ開始は JumpComponent 側で済んでいる */ },
      update(p, dt) {
        p.jump.update(p.input.isDown('jump'));
        p.walk.update(dt, p.moveDir()); // 空中でも横移動できる
        // 空中でも斬りとステップは出せる（カウンター構えは地上のみ）
        if (p.inputEnabled && p.input.buffered('slash')) {
          p.input.consume('slash');
          if (p.slash.tryStart()) { p.sound.slash(); p.state.change('slash'); return; }
        }
        if (p.inputEnabled && p.input.buffered('step')) {
          p.input.consume('step');
          const mv = p.moveDir();
          if (p.step.tryStart(mv !== 0 ? mv : -p.facing)) { p.state.change('step'); return; }
        }
        if (p.physics.grounded) p.state.change('land');
      },
    },

    // 着地: 着地コマを0.1秒保持してからアイドルへ（Kanato承認済みの繋ぎ）
    land: {
      update(p, dt) {
        if (p.state.timeInState >= 0.1) p.state.change(p.moveDir() !== 0 ? 'walk' : 'idle');
      },
    },

    step: {
      update(p, dt) {
        if (p.step.update(dt)) p.state.change(p.physics.grounded ? 'idle' : 'jump');
      },
    },

    slash: {
      update(p, dt) {
        const r = p.slash.update(dt);
        if (r === 'hit-moment') p.resolveSlashHit();
        if (r === 'done') p.state.change(p.physics.grounded ? 'idle' : 'jump');
      },
    },

    // カウンター構え（発生＋有効窓＋空振り硬直）。移動不可
    stance: {
      enter(p) { p.anim.playOnce('player-stance-enter', () => p.anim.play('player-stance-hold')); },
      update(p, dt) {
        const r = p.counter.update(dt);
        if (r === 'done') p.state.change('idle');
        // 接触は takeHit 側で counter-slash へ遷移させる
      },
    },

    // カウンター成功: 弾いてそのまま斬り抜く
    'counter-slash': {
      enter(p) { p.anim.play('player-iaido'); },
      update(p, dt) {
        const r = p.counter.update(dt);
        if (r === 'contact') p.onCounterContact();
        if (r === 'damage') p.onCounterDamage();
        if (r === 'done') p.state.change('idle');
      },
    },

    guard: {
      enter(p) { p.anim.playOnce('player-guard-enter', () => p.anim.play('player-guard-hold')); },
      update(p, dt) {
        if (!p.input.isDown('guard')) { p.state.change('idle'); return; }
        p.tryCommonActions(dt, { allowWalk: false, fromGuard: true });
      },
    },

    // ガードで受け止めた直後の短い反応
    'guard-hit': {
      enter(p) { p.anim.play('player-guard-hit'); },
      update(p, dt) {
        p.physics.x += p.physics.vx * dt;
        p.physics.vx *= Math.pow(0.001, dt);
        if (p.state.timeInState > 0.18) p.state.change(p.input.isDown('guard') ? 'guard' : 'idle');
      },
    },

    // ガードブレイク: 仰け反る（寄り＋スローは Player.startBreak が行う）
    'break-recoil': {
      enter(p) { p.anim.play('player-gbreak-recoil'); },
      update(p, dt) {
        p.physics.x += p.physics.vx * dt;
        p.physics.vx *= Math.pow(0.001, dt);
        if (p.state.timeInState >= TUNING.BREAK_RECOIL_TIME) p.state.change('kneel');
      },
    },

    // 片膝立ち。大技が当たるまで続く（Scene が applyBreakPunish で解除する）
    kneel: {
      update() { /* Scene の大技待ち */ },
    },

    hurt: {
      enter(p) { p.anim.play('player-hurt'); },
      update(p, dt) {
        p.physics.x += p.physics.vx * dt;
        p.physics.vx *= Math.pow(0.001, dt);
        if (p.state.timeInState > TUNING.HURT_TIME && p.physics.grounded) p.state.change('idle');
      },
    },

    down: {
      enter(p) { p.anim.play('player-down'); },
      update() {},
    },
  };
}
export default createPlayerStates;
