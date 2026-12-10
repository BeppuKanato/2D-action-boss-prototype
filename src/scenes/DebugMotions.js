// DebugMotions.js — モーションデバッグの目録
// アニメーション登録表（src/assets/animations.js）と攻撃データ表（src/data/attacks.js）から
// 自動生成する。新しいモーション／攻撃を足せば、デバッグ画面にも自動で並ぶ。
//
// モーションの形:
//   id, label, frames: [{atlas, frame, dur, t0, phase, phaseLabel, seg, segT0, hitActive, hit, note}]
//   totalDur, fxEvents: [{kind, start, dur, seg, ...}], posAt(t) -> {airY, advanceX}
// 判定の表示は frames[].seg（攻撃データの区切り）と hitActive で決まる。
import { ANIMATIONS } from '../assets/animations.js';
import { TUNING } from '../data/tuning.js';
import {
  TUTORIAL_ATTACKS, BOSS1_ATTACKS, TUTORIAL_PUNISH, BOSS1_PUNISH,
  BOSS_SPRITE, BOSS1_SPRITE, BOSS_CONFIGS,
} from '../data/attacks.js';

export const CHARACTERS = [
  {
    key: 'player', name: 'プレイヤー', atlas: 'player', prefix: 'player-',
    originX: 96 / 192, originY: 168 / 192, baseScale: 0.6271, standing: 74, defaultFacing: 1,
  },
  {
    key: 'boss', name: 'チュートリアルボス', atlas: BOSS_SPRITE.texture, prefix: 'boss-',
    originX: BOSS_SPRITE.originX, originY: BOSS_SPRITE.originY, baseScale: BOSS_SPRITE.scale,
    standing: 104, defaultFacing: -1,
  },
  {
    key: 'boss1', name: '冒険ボス1', atlas: BOSS1_SPRITE.texture, prefix: 'boss1-',
    originX: BOSS1_SPRITE.originX, originY: BOSS1_SPRITE.originY, baseScale: BOSS1_SPRITE.scale,
    standing: 104, defaultFacing: -1,
  },
];

const ANIM_BY_KEY = new Map(ANIMATIONS.map((a) => [a.key, a]));

// アニメーション名の日本語ラベル（無いものはキーそのまま）
const ANIM_LABELS = {
  'player-idle': '待機', 'player-walk': '歩き', 'player-jump': 'ジャンプ（全体）',
  'player-jump-crouch': 'ジャンプ・しゃがみ', 'player-jump-rise': 'ジャンプ・上昇',
  'player-jump-peak': 'ジャンプ・頂点', 'player-jump-fall': 'ジャンプ・落下',
  'player-jump-land': 'ジャンプ・着地', 'player-step': 'ステップ',
  'player-guard-enter': 'ガード構え', 'player-guard-hold': 'ガード保持',
  'player-guard-hit': 'ガード被弾', 'player-guard-recover': 'ガード戻り',
  'player-stance-enter': '構え入り', 'player-stance-hold': '構え保持',
  'player-stance-recover': '構え戻り', 'player-iaido': '居合（カウンター斬り）',
  'player-slash': '通常斬り', 'player-hurt': '被弾', 'player-down': 'ダウン',
  'player-gbreak': 'ガードブレイク', 'player-gbreak-kneel': '膝立ち',
  'player-gbreak-recoil': '仰け反り',
  'boss-idle': '待機', 'boss-walk': '歩き', 'boss-overhead-raise': '振りかぶり',
  'boss-overhead-mid': '振り下ろし途中', 'boss-overhead-stuck': '刺さり',
  'boss-overhead-pull': '引き抜き', 'boss-overhead-swing': '振り下ろし',
  'boss-sweep-windup': '前蹴り・予備', 'boss-sweep-active': '前蹴り',
  'boss-sweep': '前蹴り（全体）', 'boss-sweep-follow': '前蹴り・戻り',
  'boss-big-crouch': '大技・しゃがみ', 'boss-big-windup': '大技・引き',
  'boss-big': '大技・突き込み', 'boss-big-leap': '大技・踏み込み',
  'boss-big-descend': '大技・突き', 'boss-big-land': '大技・着地',
  'boss-stagger': 'よろけ',
  'boss1-idle': '待機', 'boss1-walk': '歩き', 'boss1-thrust1': '突き',
  'boss1-thrust1-windup': '突き・引き', 'boss1-thrust1-recovery': '突き・戻り',
  'boss1-combo': '連続・振り下ろし', 'boss1-combo-windup': '連続・引き',
  'boss1-combo-thrust': '連続・突き', 'boss1-combo-raise': '連続・振りかぶり',
  'boss1-combo-recovery': '連続・戻り', 'boss1-charged': '溜め振り下ろし',
  'boss1-charged-windup': '溜め', 'boss1-charged-recovery': '溜め・戻り',
  'boss1-overhead': '振り下ろし', 'boss1-overhead-windup': '振りかぶり',
  'boss1-overhead-recovery': '振り下ろし・戻り', 'boss1-combo-overhead': '連携・薙ぎ',
  'boss1-combo-overhead-windup': '連携・浅い振りかぶり',
  'boss1-combo-overhead-mid': '連携・中段停止',
  'boss1-combo-overhead-recovery': '連携・戻り', 'boss1-sweep': '横薙ぎ',
  'boss1-sweep-windup': '横薙ぎ・予備', 'boss1-sweep-recovery': '横薙ぎ・戻り',
  'boss1-throw': '槍投げ', 'boss1-throw-windup': '槍投げ・予備',
  'boss1-throw-recovery': '槍投げ・戻り', 'boss1-aerial-rise': '強襲・跳躍',
  'boss1-aerial-fall': '強襲・落下', 'boss1-aerial-land': '強襲・着地',
  'boss1-aerial-windup': '強襲・予備', 'boss1-gearup': 'ギア上げ',
  'boss1-stagger': 'よろけ', 'boss1-down': 'ダウン',
};

const ATTACK_LABELS = {
  overhead: '振り下ろし', sweep: '前蹴り', bigPunish: 'ガードブレイク大技',
  dash: '突進（本気）', leapFall: '跳躍落下（本気）', spin: '回転薙ぎ（本気）',
  thrust1: '突き1', chargedOverhead: '溜め1・振り下ろし', combo1: '連続1（突き→振り下ろし）',
  overheadCombo: '振り下ろし連携', spearThrow: '槍投げ', aerialPlunge: '上から強襲',
};

// 1フェーズ分のアニメーションを、フェーズの長さに合わせてコマへ割る。
// コマの自然な長さ（frameRate）で進み、余りは最後のコマで保持する（ゲーム内の見え方と同じ）。
function phaseFrames(animKey, phaseDur, meta = {}) {
  const anim = ANIM_BY_KEY.get(animKey);
  if (!anim || !anim.frames.length) return [];
  const n = anim.frames.length;
  const natural = anim.frameRate > 0 ? 1 / anim.frameRate : phaseDur;
  let durs;
  if (natural * n <= phaseDur) {
    durs = anim.frames.map((_, i) => (i === n - 1 ? phaseDur - natural * (n - 1) : natural));
  } else {
    durs = anim.frames.map(() => phaseDur / n);
  }
  return anim.frames.map((frame, i) => ({
    atlas: anim.atlas, frame, dur: durs[i], animKey, animFrameIndex: i, ...meta,
  }));
}

// コマ列に開始時刻 t0 を付けてモーションにする
function finishMotion(id, label, frames, fxEvents = [], posAt = null) {
  let t = 0;
  for (const f of frames) { f.t0 = t; t += f.dur; }
  return { id, label, frames, totalDur: t, fxEvents, posAt: posAt || (() => ({ airY: 0, advanceX: 0 })) };
}

// 登録表のアニメーション単体
function animMotion(anim) {
  const frames = anim.frames.map((frame, i) => ({
    atlas: anim.atlas, frame,
    dur: anim.frameRate > 0 ? 1 / anim.frameRate : 1,
    animKey: anim.key, animFrameIndex: i,
    phase: 'anim', phaseLabel: anim.frames.length === 1 ? '保持' : '再生',
  }));
  const fxEvents = [];
  if (anim.key === 'player-iaido') {
    const contact = anim.contactFrameIndex ?? 1;
    fxEvents.push({ kind: 'counterSpark', start: frames[contact].dur * contact, dur: 0.25 });
    frames.forEach((f, i) => { f.hit = { type: 'counter', contact: i >= contact, damage: i >= (anim.damageFrameIndex ?? 2) }; });
  }
  if (anim.key === 'player-slash') {
    frames.forEach((f, i) => { f.hit = { type: 'slash', active: i === 3 }; });
  }
  return finishMotion(`anim:${anim.key}`, ANIM_LABELS[anim.key] || anim.key, frames, fxEvents);
}

// ---- プレイヤーの行動シーケンス（ゲーム内の状態遷移と同じ流れ） ----
function playerSequences() {
  const seqs = [];

  // 通常斬り
  {
    const frames = phaseFrames('player-slash', TUNING.SLASH_TOTAL_TIME, { phase: 'active', phaseLabel: '斬り' });
    frames.forEach((f, i) => { f.hit = { type: 'slash', active: i === 3 }; f.note = i === 3 ? '判定の瞬間' : ''; });
    seqs.push(finishMotion('seq:player-slash', '通常斬り（行動）', frames));
  }

  // カウンター成功: 構え（発生0.05＋有効窓0.20）→ 居合（接触→ダメージ）
  {
    const frames = [
      ...phaseFrames('player-stance-enter', TUNING.COUNTER_STARTUP, { phase: 'windup', phaseLabel: '構え・発生', hit: { type: 'counter', window: false } }),
      ...phaseFrames('player-stance-hold', TUNING.COUNTER_WINDOW, { phase: 'windup', phaseLabel: '構え・有効窓', hit: { type: 'counter', window: true } }),
      ...phaseFrames('player-iaido', 0.5, { phase: 'active', phaseLabel: '居合' }),
    ];
    const iaido = frames.filter((f) => f.animKey === 'player-iaido');
    iaido.forEach((f, i) => {
      f.hit = { type: 'counter', contact: i >= 1, damage: i >= 2 };
      f.note = i === 1 ? '接触（火花）' : i === 2 ? 'ダメージ' : '';
    });
    const contactStart = TUNING.COUNTER_STARTUP + TUNING.COUNTER_WINDOW + iaido[0].dur;
    seqs.push(finishMotion('seq:player-counter', 'カウンター成功（行動）', frames, [
      { kind: 'counterSpark', start: contactStart, dur: 0.25 },
    ]));
  }

  // カウンター空振り
  {
    const frames = [
      ...phaseFrames('player-stance-enter', TUNING.COUNTER_STARTUP, { phase: 'windup', phaseLabel: '構え・発生', hit: { type: 'counter', window: false } }),
      ...phaseFrames('player-stance-hold', TUNING.COUNTER_WINDOW, { phase: 'windup', phaseLabel: '構え・有効窓', hit: { type: 'counter', window: true } }),
      ...phaseFrames('player-stance-recover', TUNING.COUNTER_RECOVERY, { phase: 'recovery', phaseLabel: '空振り硬直' }),
    ];
    seqs.push(finishMotion('seq:player-counter-whiff', 'カウンター空振り（行動）', frames));
  }

  // ガード: 構え→保持→被弾→保持→戻り（弧は保持中ずっと出る）
  {
    const frames = [
      ...phaseFrames('player-guard-enter', 0.15, { phase: 'windup', phaseLabel: 'ガード構え', hit: { type: 'guard', arc: false } }),
      ...phaseFrames('player-guard-hold', 0.6, { phase: 'active', phaseLabel: 'ガード保持', hit: { type: 'guard', arc: true } }),
      ...phaseFrames('player-guard-hit', 0.17, { phase: 'active', phaseLabel: 'ガード被弾', hit: { type: 'guard', arc: true } }),
      ...phaseFrames('player-guard-hold', 0.4, { phase: 'active', phaseLabel: 'ガード保持', hit: { type: 'guard', arc: true } }),
      ...phaseFrames('player-guard-recover', 0.15, { phase: 'recovery', phaseLabel: 'ガード戻り', hit: { type: 'guard', arc: false } }),
    ];
    seqs.push(finishMotion('seq:player-guard', 'ガード（行動）', frames, [
      { kind: 'spark', start: 0.75, dur: 0.25 },
    ]));
  }

  // ジャンプ: しゃがみ→上昇→頂点→落下→着地（縦速度でコマが変わるゲーム内の選び方）
  {
    const vy0 = Math.abs(TUNING.JUMP_VELOCITY);
    const g = TUNING.GRAVITY;
    const airtime = (2 * vy0) / g;
    const riseEnd = (vy0 - 140) / g;
    const peakEnd = (vy0 + 140) / g;
    const crouch = 0.1;
    const frames = [
      ...phaseFrames('player-jump-crouch', crouch, { phase: 'windup', phaseLabel: 'しゃがみ' }),
      ...phaseFrames('player-jump-rise', riseEnd, { phase: 'active', phaseLabel: '上昇' }),
      ...phaseFrames('player-jump-peak', peakEnd - riseEnd, { phase: 'active', phaseLabel: '頂点' }),
      ...phaseFrames('player-jump-fall', airtime - peakEnd, { phase: 'active', phaseLabel: '落下' }),
      ...phaseFrames('player-jump-land', 0.15, { phase: 'recovery', phaseLabel: '着地' }),
    ];
    const posAt = (t) => {
      const at = t - crouch;
      if (at < 0 || at > airtime) return { airY: 0, advanceX: 0 };
      return { airY: Math.max(0, vy0 * at - 0.5 * g * at * at), advanceX: 0 };
    };
    seqs.push(finishMotion('seq:player-jump', 'ジャンプ（行動）', frames, [
      { kind: 'dustSmall', start: crouch, dur: 0.31 },
      { kind: 'dustSmall', start: crouch + airtime, dur: 0.31 },
    ], posAt));
  }

  // ステップ: 64pxを0.13秒で進む
  {
    const frames = phaseFrames('player-step', TUNING.STEP_TOTAL_TIME, { phase: 'active', phaseLabel: 'ステップ' });
    const posAt = (t) => ({ airY: 0, advanceX: TUNING.STEP_DIST * Math.min(1, t / TUNING.STEP_MOVE_TIME) });
    seqs.push(finishMotion('seq:player-step', 'ステップ（行動）', frames, [
      { kind: 'dustSmall', start: 0, dur: 0.31 },
    ], posAt));
  }

  // ガードブレイク: 仰け反り→膝立ち保持
  {
    const frames = [
      ...phaseFrames('player-gbreak-recoil', TUNING.BREAK_RECOIL_TIME, { phase: 'active', phaseLabel: '仰け反り' }),
      ...phaseFrames('player-gbreak-kneel', 1.2, { phase: 'hold', phaseLabel: '膝立ち（大技を受けるまで）' }),
    ];
    seqs.push(finishMotion('seq:player-gbreak', 'ガードブレイク（行動）', frames));
  }

  return seqs;
}

// ---- ボス攻撃シーケンス（攻撃データの区切り＝予備動作→判定→隙） ----
function bossAttackMotion(charKey, attack) {
  const frames = [];
  const fxEvents = [];
  const posSegs = []; // {t0, t1, fn(tInSeg) -> {airY, advanceX}}
  let t = 0;
  const cfg = BOSS_CONFIGS[charKey === 'boss' ? 'tutorial' : 'boss1'];

  for (const seg of attack.segments || []) {
    const segT0 = t;
    // 予備動作
    frames.push(...phaseFrames(seg.animWindup, seg.windup, {
      phase: 'windup', phaseLabel: '予備動作', seg, segT0,
    }));
    t += seg.windup;
    const activeT0 = t;

    // 判定フェーズの長さ
    let activeDur;
    if (seg.leap) activeDur = (2 * Math.abs(seg.leap.vy)) / seg.leap.gravity;
    else activeDur = Math.max(0.05, seg.segEnd - seg.windup);

    if (seg.leap && seg.animFall) {
      const leapTravel = seg.leap.targetPlayer ? 80 : (seg.leap.vx || 0) * activeDur;
      frames.push(...phaseFrames(seg.animActive, activeDur / 2, { phase: 'active', phaseLabel: '跳躍', seg, segT0, leapTravel }));
      frames.push(...phaseFrames(seg.animFall, activeDur / 2, { phase: 'active', phaseLabel: '落下', seg, segT0, leapTravel }));
    } else {
      const leapTravel = seg.leap ? (seg.leap.targetPlayer ? 80 : (seg.leap.vx || 0) * activeDur) : undefined;
      frames.push(...phaseFrames(seg.animActive, activeDur, {
        phase: 'active', phaseLabel: seg.noHit ? '動作（判定なし）' : '判定', seg, segT0, leapTravel,
      }));
    }

    // 判定が出ているコマに印を付ける（瞬間型は activeStart を含むコマ）
    const hitT0 = segT0 + seg.activeStart;
    const hitT1 = segT0 + seg.activeEnd;
    let ft = activeT0;
    for (const f of frames) {
      if (f.seg !== seg || f.phase !== 'active') continue;
      const fT1 = ft + f.dur;
      f.hitActive = !seg.noHit && ft <= hitT1 && fT1 >= hitT0;
      if (seg.leap) f.hitActive = fT1 >= activeT0 + activeDur - 1e-6; // 着地の瞬間
      ft = fT1;
    }

    // エフェクト: 斬撃の弧は判定フェーズ入り（ゲーム内 bossArcFx と同じ時刻・位置）
    const kindKey = seg.kind === 'oh' ? 'overhead' : seg.kind === 'sw' ? 'sweep' : seg.kind === 'th' ? 'thrust' : 'big';
    if (seg.leap) {
      if (!seg.leap.targetPlayer) fxEvents.push({ kind: 'bossArc', start: activeT0 + activeDur * 0.62, dur: 0.25, seg, fxKey: cfg.fx[kindKey] });
      fxEvents.push({ kind: 'dust', start: activeT0 + activeDur, dur: 0.31 });
    } else if (seg.kind === 'proj') {
      fxEvents.push({ kind: 'projectile', start: segT0 + seg.activeStart, dur: 1.2, seg });
    } else {
      fxEvents.push({ kind: 'bossArc', start: activeT0, dur: 0.25, seg, fxKey: cfg.fx[kindKey] });
      if (seg.kind === 'oh') fxEvents.push({ kind: 'dust', start: hitT0, dur: 0.31, seg });
    }

    // 移動（跳躍・突進）
    if (seg.leap) {
      const vy0 = Math.abs(seg.leap.vy);
      const g = seg.leap.gravity;
      const travel = seg.leap.targetPlayer ? 80 : (seg.leap.vx || 0) * activeDur; // targetPlayer は表示用のサンプル距離
      posSegs.push({
        t0: activeT0, t1: activeT0 + activeDur,
        fn: (dt) => ({ airY: Math.max(0, vy0 * dt - 0.5 * g * dt * dt), advanceX: travel * (dt / activeDur) }),
        endAdvance: travel,
      });
    } else if (seg.advance) {
      const dist = seg.advance.speed * activeDur;
      posSegs.push({
        t0: activeT0, t1: activeT0 + activeDur,
        fn: (dt) => ({ airY: 0, advanceX: seg.advance.speed * dt }),
        endAdvance: dist,
      });
    }
    t += activeDur;
  }

  // 隙
  frames.push(...phaseFrames(attack.animRecovery, attack.recovery, { phase: 'recovery', phaseLabel: '隙' }));

  const posAt = (tt) => {
    let advanceX = 0;
    for (const ps of posSegs) {
      if (tt < ps.t0) break;
      if (tt <= ps.t1) { const p = ps.fn(tt - ps.t0); return { airY: p.airY, advanceX: advanceX + p.advanceX }; }
      advanceX += ps.endAdvance;
    }
    return { airY: 0, advanceX };
  };

  return finishMotion(`seq:${charKey}:${attack.id}`, ATTACK_LABELS[attack.id] || attack.id, frames, fxEvents, posAt);
}

// ガードブレイク大技（時間表で駆動される特別な攻撃）
function punishMotion(charKey) {
  const frames = [];
  const fxEvents = [];
  let posAt = () => ({ airY: 0, advanceX: 0 });
  if (charKey === 'boss') {
    const p = TUTORIAL_PUNISH;
    frames.push(
      ...phaseFrames('boss-idle', p.windupAt, { phase: 'windup', phaseLabel: '待ち', punish: p }),
      ...phaseFrames(p.animWindup, p.leapAt - p.windupAt, { phase: 'windup', phaseLabel: '引き', punish: p }),
      ...phaseFrames(p.animLeap, p.landAt - p.leapAt, { phase: 'active', phaseLabel: '突き込み', punish: p, hitActive: true }),
      ...phaseFrames(p.animLand, p.endAt - p.landAt, { phase: 'active', phaseLabel: '突き保持', punish: p }),
      ...phaseFrames('boss-idle', p.recovery, { phase: 'recovery', phaseLabel: '隙', punish: p }),
    );
    fxEvents.push({ kind: 'bossArc', start: p.leapAt + p.slashFxAt * p.leapDur, dur: 0.25, seg: { kind: 'big', bladeHeight: 58, reach: 74 }, fxKey: BOSS_CONFIGS.tutorial.fx.big });
    posAt = (t) => ({ airY: 0, advanceX: 120 * Math.max(0, Math.min(1, (t - p.leapAt) / p.leapDur)) });
  } else {
    const p = BOSS1_PUNISH;
    frames.push(
      ...phaseFrames('boss1-idle', p.moveAt, { phase: 'windup', phaseLabel: '待ち', punish: p }),
      ...phaseFrames(p.animWindup, p.swingAt - p.moveAt, { phase: 'windup', phaseLabel: '溜め', punish: p }),
      ...phaseFrames(p.animSwing, p.landAt - p.swingAt, { phase: 'active', phaseLabel: '振り下ろし', punish: p, hitActive: true }),
      ...phaseFrames(p.animLand, p.endAt - p.landAt, { phase: 'active', phaseLabel: '振り終わり', punish: p }),
      ...phaseFrames('boss1-idle', p.recovery, { phase: 'recovery', phaseLabel: '隙', punish: p }),
    );
    fxEvents.push({ kind: 'bossArc', start: p.swingAt, dur: 0.25, seg: { kind: 'oh', bladeHeight: 52, reach: 79 }, fxKey: BOSS_CONFIGS.boss1.fx.overhead });
    posAt = (t) => ({ airY: 0, advanceX: 60 * Math.max(0, Math.min(1, (t - p.moveAt) / p.moveDur)) });
  }
  return finishMotion(`seq:${charKey}:punish`, 'ガードブレイク大技', frames, fxEvents, posAt);
}

// キャラごとの目録: 攻撃シーケンス（判定・エフェクト付き）＋登録表のアニメーション単体
export function buildMotions(charKey) {
  const ch = CHARACTERS.find((c) => c.key === charKey);
  let sequences = [];
  if (charKey === 'player') {
    sequences = playerSequences();
  } else {
    const attacks = charKey === 'boss' ? TUTORIAL_ATTACKS : BOSS1_ATTACKS;
    sequences = Object.values(attacks)
      .filter((a) => a.id !== 'bigPunish')
      .map((a) => bossAttackMotion(charKey, a));
    sequences.push(punishMotion(charKey));
  }
  const anims = ANIMATIONS
    .filter((a) => a.key.startsWith(ch.prefix))
    .map((a) => animMotion(a));
  return { sequences, anims };
}

export default buildMotions;
