// BossStates.js — ボスの状態定義（待機→攻撃選択→予備動作→攻撃→隙）
// 状態の切り替えだけを決め、数値は src/data/attacks.js の攻撃データが持つ。
// 攻撃は区切り（segments）ごとに「予備動作→判定」を進める。連続攻撃も同じ仕組み。
// チュートリアルの凍結（振りかぶり完了／振り下ろし途中で止める）もここで扱う。
import { STAGE, BOSS_PROGRESS } from '../data/attacks.js';
import { TUNING } from '../data/tuning.js';

const GROUND = TUNING.GROUND_Y;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

// ---- 表示・音の補助 ----

// アニメーション再生（素材が無い名前は代替へ落とす）。stretchTo 秒に合わせて伸縮する
export function playBossAnim(boss, key, opts = {}) {
  const scene = boss.scene;
  const candidates = [key, opts.fallback, boss.config.anims.idle];
  let resolved = null;
  for (const k of candidates) {
    if (k && scene.anims.exists(k)) { resolved = k; break; }
  }
  if (!resolved) return null;
  const sprite = boss.sprite;
  const anim = scene.anims.get(resolved);
  const dur = anim ? anim.duration / 1000 : 0;
  boss.animStretch = opts.stretchTo && dur > 0 ? dur / opts.stretchTo : 1;
  sprite.anims.timeScale = (boss.timeScale || 1) * boss.animStretch;
  sprite.anims.play(resolved, !opts.restart);
  return resolved;
}

export function playSfx(boss, name) {
  const s = boss.sound;
  if (!s) return;
  if (s.ensure) s.ensure();
  switch (name) {
    case 'stick': s.tone(220, 70, 0.18, 'square', 0.12); s.noise(0.14, 0.2, 500); break;
    case 'pull': s.noise(0.25, 0.12, 700); s.tone(160, 300, 0.2, 'sawtooth', 0.05); break;
    case 'success': s.tone(660, 990, 0.16, 'sine', 0.12); s.tone(990, 1320, 0.2, 'sine', 0.1, 0.08); break;
    case 'gear': if (s.gearUp) s.gearUp(); break;
    default: if (s[name]) s[name]();
  }
}

// ボスの斬撃の弧（素材があれば素材、なければ図形で代用）
function bossArcFx(boss, seg) {
  const scene = boss.scene;
  const kindKey = seg.kind === 'oh' ? 'overhead' : seg.kind === 'sw' ? 'sweep'
    : seg.kind === 'th' ? 'thrust' : 'big';
  const key = boss.config.fx[kindKey];
  const x = boss.x + boss.facing * 26;
  const y = GROUND - (seg.bladeHeight || 52);
  const tex = scene.textures.exists(boss.config.fxTexture) ? boss.config.fxTexture
    : scene.textures.exists('effects') ? 'effects' : null;
  if (key && tex && scene.anims.exists(key)) {
    const s = scene.add.sprite(x, y, tex).setDepth(55).setFlipX(boss.facing < 0).setScale(0.65);
    s.play(key);
    s.once('animationcomplete', () => s.destroy());
    return;
  }
  const g = scene.add.graphics().setDepth(55);
  if (seg.kind === 'th') {
    g.lineStyle(5, 0xffb37a, 0.9);
    g.beginPath();
    g.moveTo(boss.x + boss.facing * 18, y);
    g.lineTo(boss.x + boss.facing * (seg.reach || 70), y);
    g.strokePath();
  } else {
    const r = Math.max(34, (seg.reach || 60) * 0.85);
    g.lineStyle(6, 0xff9d7a, 0.9);
    g.beginPath();
    const a0 = boss.facing > 0 ? -2.25 : Math.PI + 2.25;
    const a1 = boss.facing > 0 ? 0.95 : Math.PI - 0.95;
    g.arc(boss.x + boss.facing * 10, y, r, a0, a1, boss.facing < 0);
    g.strokePath();
  }
  scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
}

function impactFx(boss, x, withCrack = true) {
  boss.fx.dust(x, 8);
  if (withCrack && boss.scene.stageBg) boss.scene.stageBg.addCrack(x);
  const camFx = boss.scene.cameraFx;
  if (camFx) {
    camFx.shake(TUNING.SHAKE_MEDIUM, 140);
    camFx.hitStop(STAGE.HITSTOP_IMPACT);
  }
}

// ---- 判定 ----

// プレイヤーの HitboxComponent と同じ幾何で「届いているか」を先に見る
// （届いた瞬間に1回だけ takeHit へ渡すため。解決自体はプレイヤー側が行う）
function geometryMatches(boss, seg, player) {
  if (!player) return false;
  const h = player.heightAboveGround;
  const band = seg.heightBand;
  if (band && (h < band[0] || h > band[1])) return false;
  if (seg.bodyRadius != null) {
    return Math.abs(player.x - boss.x) < seg.bodyRadius;
  }
  if (seg.impactRadius != null && seg.reach != null && seg.kind !== 'th' && seg.kind !== 'sw') {
    const ix = boss.x + boss.facing * seg.reach;
    return Math.abs(player.x - ix) <= seg.impactRadius + 10;
  }
  const front = (player.x - boss.x) * boss.facing;
  return front > (seg.minReach ?? 0) && front < (seg.reach ?? 0);
}

function buildPayload(boss, seg) {
  const attack = boss.attack;
  const payload = {
    damage: seg.damage,
    guardCost: seg.guardCost,
    canCounter: attack.counterable,
    kind: seg.kind,
    reach: seg.reach,
    minReach: seg.minReach,
    heightBand: seg.heightBand,
    impactRadius: seg.impactRadius,
    attackerX: boss.x,
    attackerDir: boss.facing,
    attackId: attack.id,
  };
  if (seg.bodyRadius != null) {
    payload.impactX = boss.x;
    payload.impactRadius = seg.bodyRadius - 10;
  } else if (seg.impactRadius != null && seg.kind !== 'th' && seg.kind !== 'sw') {
    payload.impactX = boss.x + boss.facing * seg.reach;
  }
  return payload;
}

function tryHit(boss, seg) {
  const player = boss.target;
  if (!player || boss.hitDone) return;
  if (!geometryMatches(boss, seg, player)) return;
  boss.hitDone = true;
  const result = player.takeHit(buildPayload(boss, seg));
  if (result === 'counter') {
    const vx = (boss.x >= player.x ? 1 : -1) * 280;
    enterStagger(boss, STAGE.COUNTER_STAGGER, vx);
  }
  // 'break' は GUARD_BREAK の連絡で大技へ移る（Boss 側が受け取る）
}

// ---- 攻撃の開始・再開・解除 ----

export function beginAttack(boss, id, opts = {}) {
  const attack = boss.config.attacks[id];
  if (!attack) return;
  boss.attack = attack;
  boss.attackOpts = opts;
  boss.segIndex = 0;
  boss.released = false;
  boss.holding = false;
  if (opts.fromBrain) boss.brain.onAttackStarted(id);
  setupSegment(boss);
  boss.state.change('windup');
}

function setupSegment(boss) {
  const attack = boss.attack;
  const seg = (attack.segments && attack.segments[boss.segIndex]) || {
    name: attack.id, windup: attack.windup, activeStart: attack.activeStart,
    activeEnd: attack.activeEnd, segEnd: attack.activeEnd, reach: attack.reach,
    minReach: attack.minReach, impactRadius: attack.impactRadius,
    heightBand: attack.heightBand, damage: attack.damage, guardCost: attack.guardCost,
    kind: attack.kind, animWindup: attack.animWindup, animActive: attack.animActive,
  };
  boss.seg = seg;
  // 予備動作の速さ: 場面指定 ＞ 本気モード ＞ 通常
  let scale = 1;
  if (boss.attackOpts.windupOverride && seg.windup > 0) {
    scale = boss.attackOpts.windupOverride / seg.windup;
  } else if (boss.serious && seg.windup > 0) {
    const base = attack.windupSerious ?? seg.windup;
    scale = (base / seg.windup) * boss.brain.seriousWindupScale();
  }
  const effWindup = seg.windup * scale;
  const shift = effWindup - seg.windup;
  boss.eff = {
    windup: effWindup,
    activeStart: seg.activeStart + shift,
    activeEnd: seg.activeEnd + shift,
    segEnd: seg.segEnd + shift,
  };
  boss.segT = 0;
  boss.hitDone = false;
  boss.impactDone = false;
  boss.swingFxDone = false;
  boss.projSpawned = false;
  boss.fallAnimDone = false;
  boss.frozen = false;
  boss.resumeMid = false;
  boss.midUntil = -1;
  boss.leapVy = 0;
  boss.leapFxDone = false;
  boss.jitter = false;
  // 凍結点（チュートリアルの最初の区切りだけ）
  const freeze = boss.segIndex === 0 ? boss.attackOpts.freeze : null;
  boss.freezeKind = freeze;
  boss.freezePending = !!freeze;
  boss.freezeAt = freeze === 'midSwing'
    ? effWindup + STAGE.MID_SWING_FREEZE_OFFSET
    : effWindup;
  if (effWindup > 0) {
    playBossAnim(boss, seg.animWindup, { restart: true, stretchTo: effWindup, fallback: attack.animWindup });
    playSfx(boss, 'windup');
  }
}

// 凍結から再開する（振り下ろしの途中から。ガード場面は途中コマを少し見せる）
export function resumeAttack(boss) {
  if (!boss.frozen) return;
  boss.frozen = false;
  boss.segT = boss.eff.windup;
  boss.resumeMid = boss.freezeKind === 'midSwing';
  if (boss.resumeMid) boss.swingFxDone = false; // 再開時に斬撃の弧を出す
  boss.state.change('active');
}

// 刺さり・隙の保持を解く（チュートリアルで斬りが入った時）
export function releaseHold(boss) {
  boss.released = true;
  boss.holding = false;
}

export function cancelToIdle(boss) {
  boss.frozen = false;
  boss.attack = null;
  boss.setAirY(0);
  boss.state.change('idle');
}

export function enterStagger(boss, dur, vx) {
  if (boss.state.isAny(['down', 'punish'])) return;
  boss.staggerDur = dur;
  boss.vx = vx;
  boss.frozen = false;
  boss.state.change('stagger');
}

export function enterPunish(boss) {
  if (boss.state.is('down')) return;
  boss.frozen = false;
  boss.state.change('punish');
}

export function startGearup(boss, opts = {}) {
  boss.gearOpts = opts;
  boss.state.change('gearup');
}

export function enterSerious(boss) {
  boss.state.change('serious');
}

export function enterDown(boss) {
  boss.state.change('down');
}

function enterRecovery(boss, dur) {
  boss.recoveryDur = dur;
  boss.state.change('recovery');
}

function finishSegment(boss) {
  const attack = boss.attack;
  if (attack.segments && boss.segIndex < attack.segments.length - 1) {
    boss.segIndex += 1;
    setupSegment(boss);
    boss.state.change(boss.eff.windup > 0 ? 'windup' : 'active');
    return;
  }
  if (attack.stuck) {
    boss.state.change('stuck');
  } else {
    enterRecovery(boss, attack.recovery);
  }
}

// 衝撃波（跳躍落下の着地で左右へ走る）
export function updateShockwaves(boss, dt) {
  const player = boss.target;
  for (let i = boss.shockwaves.length - 1; i >= 0; i--) {
    const s = boss.shockwaves[i];
    s.t += dt;
    s.x += s.dir * s.def.speed * dt;
    if (s.gfx) s.gfx.setPosition(s.x, GROUND);
    if (player && !s.hitDone
      && Math.abs(player.x - s.x) < s.def.radius
      && player.heightAboveGround <= s.def.heightBand[1]) {
      s.hitDone = true;
      player.takeHit({
        damage: s.def.damage, guardCost: s.def.guardCost, canCounter: true, kind: 'wave',
        impactX: s.x, impactRadius: s.def.radius - 10, heightBand: s.def.heightBand,
        attackerX: boss.x, attackerDir: s.dir, attackId: 'shockwave',
      });
    }
    if (s.t > s.def.life || s.x < 0 || s.x > STAGE.W) {
      if (s.gfx) s.gfx.destroy();
      boss.shockwaves.splice(i, 1);
    }
  }
}

// 槍投げの飛翔体（斧槍そのもの）。ガードで止まり、カウンターで弾き落とせる
// （弾き落としてもボスへのダメージは入らない。counterNoDamage）
export function spawnProjectile(boss, seg) {
  const def = seg.projectile;
  const sp = boss.config.sprite;
  const frame = boss.config.projectileFrame ?? 75;
  const spr = boss.scene.add.sprite(boss.x + boss.facing * 42, GROUND - def.height, sp.texture, frame)
    .setOrigin(140 / 320, 111 / 192).setScale(sp.scale).setDepth(28).setFlipX(boss.facing < 0);
  boss.projectiles.push({
    x: boss.x + boss.facing * 42, dir: boss.facing, def, spr, hitDone: false,
    attackId: boss.attack ? boss.attack.id : 'spearThrow',
  });
}

export function updateProjectiles(boss, dt) {
  const player = boss.target;
  for (let i = boss.projectiles.length - 1; i >= 0; i--) {
    const p = boss.projectiles[i];
    p.x += p.dir * p.def.speed * dt;
    if (p.spr) p.spr.setPosition(p.x, GROUND - p.def.height);
    let dead = p.x < -40 || p.x > STAGE.W + 40;
    if (!dead && player && !p.hitDone && Math.abs(player.x - p.x) <= p.def.radius + 10) {
      p.hitDone = true;
      const result = player.takeHit({
        damage: p.def.damage, guardCost: p.def.guardCost, canCounter: true, kind: 'proj',
        impactX: p.x, impactRadius: p.def.radius, heightBand: p.def.heightBand,
        attackerX: boss.x, attackerDir: p.dir, attackId: p.attackId, counterNoDamage: true,
      });
      if (result !== 'miss') {
        dead = true; // ガードで止まる／弾き落とされる／当たる。いずれも飛翔体は消える
        if (result === 'counter') boss.fx.spark(p.x, GROUND - p.def.height, true);
      } else {
        p.hitDone = false; // 跳んで越えた等。通り過ぎるまで判定を続ける
      }
    }
    if (dead) {
      if (p.spr) p.spr.destroy();
      boss.projectiles.splice(i, 1);
    }
  }
}

function spawnShockwaves(boss, def) {
  for (const dir of [-1, 1]) {
    const gfx = boss.scene.add.triangle(boss.x, GROUND, -10, 0, 0, -26, 10, 0, 0xffbe78, 0.85)
      .setDepth(25).setOrigin(0.5, 1);
    boss.shockwaves.push({ x: boss.x, dir, t: 0, def, gfx, hitDone: false });
  }
}

// ---- 状態定義 ----

export function createBossStates() {
  return {
    idle: {
      enter(boss) {
        boss.attack = null;
        boss.setAirY(0);
      },
      update(boss) {
        playBossAnim(boss, boss.moving ? boss.config.anims.walk : boss.config.anims.idle);
        if (boss.brain.enabled && boss.brain.idleT <= 0) boss.state.change('choose');
      },
    },

    choose: {
      enter(boss) {
        const id = boss.brain.pickAttack();
        if (id) beginAttack(boss, id, { fromBrain: true });
        else boss.state.change('idle');
      },
      update() {},
    },

    windup: {
      update(boss, dt) {
        if (boss.frozen) return;
        boss.segT += dt;
        // 溜めの震え（当たる瞬間が遅いことを体で示す）
        const seg = boss.seg;
        boss.jitter = !!(seg.jitterAt && boss.segT >= boss.eff.windup - (seg.windup - seg.jitterAt));
        // 凍結点: 振りかぶり完了／振り下ろし途中で止めて入力を待つ
        if (boss.freezePending && boss.segT >= boss.freezeAt) {
          boss.freezePending = false;
          boss.frozen = true;
          if (boss.freezeKind === 'midSwing') {
            playBossAnim(boss, boss.attack.animMid, { restart: true });
          }
          boss.sprite.anims.pause();
          return;
        }
        if (boss.segT >= boss.eff.windup) boss.state.change('active');
      },
    },

    active: {
      enter(boss) {
        const seg = boss.seg;
        // ガード場面: 振り下ろしが始まってすぐ凍結する（弧は再開時に出す）
        if (boss.freezePending && boss.freezeKind === 'midSwing') {
          playBossAnim(boss, boss.attack.animMid, { restart: true });
          playSfx(boss, 'swing');
          return;
        }
        if (boss.resumeMid) {
          playBossAnim(boss, boss.attack.animMid, { restart: true });
          boss.midUntil = boss.segT + STAGE.MID_SWING_ANIM_TIME;
        } else {
          playBossAnim(boss, seg.animActive, { restart: true, fallback: boss.attack.animActive });
        }
        playSfx(boss, seg.kind === 'sw' ? 'swingLow' : 'swing');
        if (!boss.swingFxDone) {
          boss.swingFxDone = true;
          bossArcFx(boss, seg);
        }
        if (seg.leap) {
          boss.leapVy = seg.leap.vy;
          // 上から強襲: 跳び上がる瞬間のプレイヤー位置へ着地する（読んで避ける攻撃）
          if (seg.leap.targetPlayer && boss.target) {
            const airtime = (2 * Math.abs(seg.leap.vy)) / seg.leap.gravity;
            const travel = Math.max(-seg.leap.maxTravel, Math.min(seg.leap.maxTravel, boss.target.x - boss.x));
            boss.leapVx = travel / airtime;
          } else {
            boss.leapVx = boss.facing * (seg.leap.vx || 0);
          }
          playSfx(boss, 'jump');
        }
      },
      update(boss, dt) {
        if (boss.frozen) return;
        const seg = boss.seg;
        const eff = boss.eff;
        boss.segT += dt;
        const t = boss.segT;
        // 凍結点（振り下ろし途中）: 当たる直前で止める
        if (boss.freezePending && t >= boss.freezeAt) {
          boss.freezePending = false;
          boss.frozen = true;
          playBossAnim(boss, boss.attack.animMid, { restart: true });
          boss.sprite.anims.pause();
          return;
        }

        if (boss.resumeMid && t >= boss.midUntil) {
          boss.resumeMid = false;
          playBossAnim(boss, seg.animActive, { restart: true, fallback: boss.attack.animActive });
        }
        boss.jitter = false;

        // 踏み込み・突進・回転の前進
        if (seg.advance) {
          if (seg.advance.speed) {
            boss.setX(boss.x + boss.facing * seg.advance.speed * dt);
          } else if (seg.advance.dist && t >= eff.windup && t < eff.windup + seg.advance.dur) {
            boss.setX(boss.x + boss.facing * (seg.advance.dist / seg.advance.dur) * dt);
          }
        }

        // 槍投げ: 投げる時刻に斧槍を放つ（判定は飛翔体側が持つ）
        if (seg.projectile && !boss.projSpawned && t >= eff.activeStart) {
          boss.projSpawned = true;
          spawnProjectile(boss, seg);
          playSfx(boss, 'swing');
        }

        // 跳躍落下
        if (seg.leap) {
          boss.leapVy += seg.leap.gravity * dt;
          boss.setAirY(Math.max(0, boss.airY - boss.leapVy * dt));
          boss.setX(boss.x + (boss.leapVx ?? boss.facing * (seg.leap.vx || 0)) * dt);
          if (boss.leapVy > 0 && seg.animFall && !boss.fallAnimDone) {
            boss.fallAnimDone = true;
            playBossAnim(boss, seg.animFall, { restart: true });
          }
          if (boss.leapVy > 150 && !boss.leapFxDone) {
            boss.leapFxDone = true;
            if (!seg.leap.targetPlayer) bossArcFx(boss, seg);
          }
          if (boss.airY <= 0 && boss.leapVy > 0) {
            boss.setAirY(0);
            impactFx(boss, boss.x);
            playSfx(boss, 'impact');
            if (seg.shockwave) spawnShockwaves(boss, seg.shockwave);
            tryHit(boss, seg);
            if (boss.stateName === 'active') finishSegment(boss);
          }
          return;
        }

        // 着弾の瞬間（振り下ろし系は1回だけ）
        const instant = eff.activeStart >= eff.activeEnd;
        if (instant) {
          if (!boss.impactDone && t >= eff.activeStart) {
            boss.impactDone = true;
            const ix = boss.x + boss.facing * (seg.reach || 0);
            impactFx(boss, ix);
            playSfx(boss, 'impact');
            if (boss.config.kind === 'tutorial') playSfx(boss, 'stick');
            if (!seg.noHit) tryHit(boss, seg);
          }
        } else if (!seg.noHit && t >= eff.activeStart && t <= eff.activeEnd) {
          tryHit(boss, seg);
        }
        if (boss.stateName !== 'active') return; // カウンター等で遷移済み
        if (t >= eff.segEnd) finishSegment(boss);
      },
    },

    stuck: {
      enter(boss) {
        boss.stuckT = 0;
        boss.pulled = false;
        boss.facingLocked = true;
        playBossAnim(boss, boss.attack.animStuck, { restart: true });
      },
      exit(boss) { boss.facingLocked = false; },
      update(boss, dt) {
        const stuck = boss.attack.stuck;
        boss.stuckT += dt;
        const hold = boss.attackOpts.tutorialHold && !boss.released;
        if (hold) {
          // 場面1: 斬りが入るまで剣は刺さったまま（抜こうとして揺れる）
          const pulling = (boss.stuckT % stuck.struggleCycle) > stuck.strugglePullAt;
          const key = pulling ? boss.attack.animRecovery : boss.attack.animStuck;
          if (boss.sprite.anims.currentAnim?.key !== key) {
            playBossAnim(boss, key, { restart: true });
            if (pulling) {
              playSfx(boss, 'pull');
              boss.fx.dust(boss.x + boss.facing * boss.attack.reach, 4);
            }
          }
          return;
        }
        if (boss.stuckT > stuck.pullAt && !boss.pulled) {
          boss.pulled = true;
          playBossAnim(boss, boss.attack.animRecovery, { restart: true });
          playSfx(boss, 'pull');
        }
        if (boss.stuckT >= stuck.end) enterRecovery(boss, boss.attack.recovery);
      },
    },

    recovery: {
      enter(boss) {
        boss.recT = 0;
        boss.holding = !!(boss.attackOpts.holdRecovery && !boss.released);
        const key = boss.attack ? boss.attack.animRecovery : boss.config.anims.idle;
        playBossAnim(boss, key, { restart: true });
      },
      update(boss, dt) {
        if (boss.holding) {
          if (!boss.released) return;
          boss.holding = false;
        }
        boss.recT += dt;
        if (boss.recT >= (boss.recoveryDur ?? 0.38)) boss.state.change('idle');
      },
    },

    stagger: {
      enter(boss) {
        boss.staggerT = 0;
        playBossAnim(boss, boss.config.anims.stagger, { restart: true });
      },
      update(boss, dt) {
        boss.staggerT += dt;
        boss.setX(boss.x + boss.vx * dt);
        boss.vx *= Math.pow(0.001, dt);
        if (boss.staggerT >= boss.staggerDur) {
          boss.vx = 0;
          enterRecovery(boss, STAGE.STAGGER_RECOVERY);
        }
      },
    },

    // ガードブレイクの大技（仰け反り→膝立ちの間に出す）
    punish: {
      enter(boss) {
        boss.punishT = 0;
        boss.punishLanded = false;
        boss.punishFlags = {};
        boss.attack = null;
        playBossAnim(boss, boss.config.anims.idle, { restart: true });
      },
      update(boss, dt) {
        const p = boss.config.punish;
        const f = boss.punishFlags;
        const player = boss.target;
        boss.punishT += dt;
        const t = boss.punishT;
        if (!f.leapStarted && !f.moveStarted) boss.movement.facePlayer();

        if (boss.config.kind === 'tutorial') {
          if (t >= p.windupAt && !f.windupPlayed) {
            f.windupPlayed = true;
            playBossAnim(boss, p.animWindup, { restart: true, stretchTo: p.leapAt - p.windupAt });
            playSfx(boss, 'windup');
          }
          if (t >= p.leapAt && !f.leapStarted) {
            f.leapStarted = true;
            f.startX = boss.x;
            f.landX = clamp(player.x - boss.facing * p.landOffset, STAGE.BOSS_MIN_X, STAGE.BOSS_MAX_X);
            playBossAnim(boss, p.animLeap, { restart: true });
            playSfx(boss, 'jump');
          }
          if (f.leapStarted && t < p.landAt) {
            const pp = clamp((t - p.leapAt) / p.leapDur, 0, 1);
            boss.setX(lerp(f.startX, f.landX, smooth(pp)));
            boss.setAirY(Math.sin(pp * Math.PI) * p.leapHeight);
            if (pp >= p.slashFxAt && !f.slashed) {
              f.slashed = true;
              bossArcFx(boss, { kind: 'big', bladeHeight: 58, reach: 74 });
              playSfx(boss, 'swing');
            }
          }
        } else {
          if (t >= p.moveAt && !f.moveStarted) {
            f.moveStarted = true;
            f.startX = boss.x;
            f.landX = clamp(player.x - boss.facing * p.landOffset, STAGE.BOSS_MIN_X, STAGE.BOSS_MAX_X);
            playBossAnim(boss, p.animWindup, { restart: true, stretchTo: p.swingAt - p.moveAt });
            playSfx(boss, 'windup');
          }
          if (f.moveStarted && t < p.swingAt) {
            boss.setX(lerp(f.startX, f.landX, smooth(clamp((t - p.moveAt) / p.moveDur, 0, 1))));
          }
          if (t >= p.swingAt && !f.slashed) {
            f.slashed = true;
            boss.setX(f.landX);
            playBossAnim(boss, p.animSwing, { restart: true });
            bossArcFx(boss, { kind: 'oh', bladeHeight: 58, reach: 76 });
            playSfx(boss, 'swing');
          }
        }

        if (t >= p.landAt && !boss.punishLanded) {
          boss.punishLanded = true;
          if (f.landX !== undefined) boss.setX(f.landX);
          boss.setAirY(0);
          playBossAnim(boss, p.animLand, { restart: true });
          impactFx(boss, player.x);
          playSfx(boss, 'impact');
          if (player.applyBreakPunish) player.applyBreakPunish();
          boss.scene.events.emit('boss-punish-landed', boss);
        }
        if (t >= p.endAt) enterRecovery(boss, p.recovery);
      },
    },

    // ギア上げ（構え・発光・カメラ・音で伝える。セリフも変身もない）
    gearup: {
      enter(boss) {
        boss.gearT = 0;
        boss.gearRaised = false;
        boss.setGlow(boss.gearOpts.glow ?? boss.config.glowGearup);
        playSfx(boss, 'gear');
        const raiseAt = boss.gearOpts.raiseAt ?? 0;
        if (raiseAt <= 0) {
          boss.gearRaised = true;
          playBossAnim(boss, boss.gearOpts.anim || boss.config.anims.gearup,
            { restart: true, stretchTo: boss.gearOpts.dur });
        } else {
          playBossAnim(boss, boss.config.anims.idle, { restart: true });
        }
        if (boss.gearOpts.shake && boss.scene.cameraFx) {
          boss.scene.cameraFx.shake(TUNING.SHAKE_SMALL, 160);
        }
      },
      update(boss, dt) {
        boss.gearT += dt;
        const raiseAt = boss.gearOpts.raiseAt ?? 0;
        if (!boss.gearRaised && boss.gearT >= raiseAt) {
          boss.gearRaised = true;
          playBossAnim(boss, boss.gearOpts.anim || boss.config.anims.gearup,
            { restart: true, stretchTo: Math.max(0.1, boss.gearOpts.dur - raiseAt) });
        }
        if (boss.gearT >= boss.gearOpts.dur) {
          if (!boss.gearOpts.keepGlow) boss.setGlow(null);
          const cb = boss.gearOpts.onComplete;
          boss.state.change('idle');
          if (cb) cb();
        }
      },
    },

    // 本気モード入り（構えと発光で伝える。攻撃そのものが変わる）
    serious: {
      enter(boss) {
        boss.seriousT = 0;
        playBossAnim(boss, boss.config.anims.idle, { restart: true });
      },
      update(boss, dt) {
        boss.seriousT += dt;
        if (boss.seriousT >= BOSS_PROGRESS.seriousPresentation) {
          boss.brain.idleT = boss.config.ai.seriousFirstIdle ?? 0.4;
          boss.state.change('idle');
        }
      },
    },

    down: {
      enter(boss) {
        playBossAnim(boss, boss.config.anims.down, { restart: true });
        boss.scene.tweens.add({
          targets: boss.sprite,
          angle: -boss.facing * 71.6, // 約1.25rad 倒れる
          alpha: 0.75,
          duration: BOSS_PROGRESS.downFallDuration * 1000,
          ease: 'Sine.easeOut',
        });
      },
      update() {},
    },
  };
}
export default createBossStates;
