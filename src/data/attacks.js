// attacks.js — 攻撃のデータ表（ボスの攻撃調整はこのファイルだけ書き換える）
// 時間とAIの数値は現行試作 index.html から抽出（秒）。
// 距離の数値は新アトラスの実測（src/assets/frames-meta.json の geometry）に合わせた
// （旧シートで測った index.html の定数とは数px〜16px違う。刃の見た目と判定を一致させるため）。
// 攻撃1つ＝データ1件。
// 階段設計（stairs-table-2026-12-10.md）の段をそのまま数値にしたもの。
//
// 攻撃データの形:
//   id           攻撃ID
//   kind         判定の種類（'oh'振り下ろし / 'sw'薙ぎ / 'th'突き / 'dash' / 'leap' / 'spin' / 'big'大技）
//   windup       予備動作の長さ（見切るための材料）
//   activeStart  判定が出る時刻（攻撃開始からの秒）
//   activeEnd    判定が終わる時刻
//   recovery     判定後の隙の長さ
//   reach        届く距離（ボス中心から前方px）。着弾型は着弾点までの距離
//   minReach     懐（これより近いと外れる）。突きのみ
//   impactRadius 着弾型の当たり半径（HitboxComponent が +10 の許容を足す）
//   heightBand   判定の高さ帯 [下限, 上限]（地面からの高さpx）。足元が帯より上なら当たらない
//   bladeHeight  刃の高さ（表示・設計の参考値）
//   damage       ダメージ
//   guardCost    ガードで受けた時の耐久消費
//   counterable  カウンター可能か（全攻撃 true が設計前提。例外はガードブレイクの大技のみ: 膝立ちで入力できないため受け切る。2026-12-10 Kanato決定）
//   guardable    ガード可能か
//   cooldown     同じ攻撃の再使用待ち
//   animWindup / animActive / animRecovery  状態ごとのアニメーション名
//   freezePoint  チュートリアルの凍結点（'windupEnd' 振りかぶり完了 / 'midSwing' 振り下ろし途中）
//   segments     連続攻撃の区切り（区切りごとに予備動作→判定を持つ）
//   select       距離で重み付けする選択帯 [{min, max, w}]
import { TUNING } from './tuning.js';

// ---- 場面・間合いの共通値（現行試作の実測） ----
export const STAGE = {
  W: TUNING.WIDTH,
  H: TUNING.HEIGHT,
  GROUND: TUNING.GROUND_Y,
  BOSS_MIN_X: 60,
  BOSS_MAX_X: 900,
  IMPACT_RADIUS: TUNING.IMPACT_RADIUS, // 30（判定では +10 の許容が付く）
  SLASH_REACH: TUNING.SLASH_REACH,     // 82（斬りプロンプト表示も同じ）
  GUARD_DIST: 70,                      // ガード場面の間合い。刃先が約28px手前で止まる（2026-12-10 Kanato承認）
  BIG_TIP: 74,                         // 大技（突き込み）の刃先距離（Gemini素材実測74.0）
  COUNTER_DAMAGE: TUNING.COUNTER_DAMAGE,
  COUNTER_STAGGER: 0.55,               // カウンター成功時のボス硬直
  SLASH_STAGGER: 0.25,                 // 通常斬りが当たった時のボス硬直（チュートリアルボスのみ）
  STAGGER_RECOVERY: 0.38,              // 硬直後の隙
  WALK_IN_SPEED: 170,                  // 場面開始時にボスが歩いてくる速度
  MID_SWING_FREEZE_OFFSET: 0.09,       // ガード場面: 振り下ろし開始から凍結までの時間
  MID_SWING_ANIM_TIME: 0.05,           // ガード場面: 再開後に途中コマを見せる時間
  HITSTOP_IMPACT: 0.04,                // 着弾時のヒットストップ
};

// ボスの表示（素材アトラスのアンカーと倍率。tools/meta-part1.json の実測）
export const BOSS_SPRITE = {
  texture: 'boss',
  frameWidth: 256,
  frameHeight: 192,
  originX: 112 / 256,
  originY: 171 / 192,
  scale: 0.7704,
  shadowRx: 26,
};

export const BOSS1_SPRITE = {
  texture: 'boss1',
  frameWidth: 320,
  frameHeight: 192,
  originX: 140 / 320,
  originY: 171 / 192,
  scale: 0.7704,
  shadowRx: 26,
};

// 距離帯から選択の重みを引く
export function weightForDistance(attack, dist, serious = false) {
  const bands = (serious && attack.selectSerious) || (attack.select && attack.select.bands) || [];
  for (const b of bands) {
    if (dist >= b.min && dist <= b.max) return b.w;
  }
  return 0;
}

// ============================================================
// チュートリアルボスの攻撃
// ============================================================
export const TUTORIAL_ATTACKS = {
  // 振り下ろし（段1・3・5）: 大きく振りかぶって真下に来る
  overhead: {
    id: 'overhead',
    kind: 'oh',
    windup: 0.66,            // 混合フェーズの振りかぶり（本気モードは windupSerious）
    windupSerious: 0.58,
    activeStart: 0.79,       // windup + 振り下ろし0.13 で着弾
    activeEnd: 0.79,
    recovery: 0.38,          // 剣を抜いた後の隙（刺さっている間は stuck が持つ）
    reach: 47,               // 着弾点（Gemini素材実測: 振り下ろし刃先46〜48px）
    impactRadius: 30,
    heightBand: [0, 40],     // 足元が40pxより上（跳んでいる）なら当たらない
    bladeHeight: 0,
    damage: 1,
    guardCost: 36,
    counterable: true,
    guardable: true,
    cooldown: 2.2,
    animWindup: 'boss-overhead-raise',
    animActive: 'boss-overhead-swing',
    animRecovery: 'boss-overhead-pull',
    animMid: 'boss-overhead-mid',
    animStuck: 'boss-overhead-stuck',
    freezePoint: 'windupEnd',
    freezePointMid: 'midSwing',
    // 着弾後、剣が地面に刺さる（チュートリアル専用の反撃の合図）
    stuck: { pullAt: 0.55, end: 1.05, struggleCycle: 1.25, strugglePullAt: 0.6 },
    segments: [
      {
        name: 'slam', windup: 0.66, activeStart: 0.79, activeEnd: 0.79, segEnd: 0.79,
        reach: 47, impactRadius: 30, heightBand: [0, 40], damage: 1, guardCost: 36, kind: 'oh',
        animWindup: 'boss-overhead-raise', animActive: 'boss-overhead-swing',
      },
    ],
    select: { bands: [{ min: 0, max: 87, w: 3 }] },        // reach+impactRadius+10=87 以内
    selectSerious: [{ min: 0, max: 87, w: 1.4 }],
  },

  // 前蹴り（段2・横薙ぎの代わり、2026-12-10 Kanato決定）: 腰の高さの蹴り。跳んで足の上を越える
  sweep: {
    id: 'sweep',
    kind: 'sw',
    windup: 0.6,
    windupSerious: 0.52,
    activeStart: 0.69,       // 振り始めから0.09で判定開始
    activeEnd: 0.76,
    recovery: 0.38,
    reach: 62,               // 蹴り足の先60.9px（Gemini素材実測）＋余裕
    heightBand: [0, 40],     // 足元が40pxより上なら蹴り足を越えている（足の下端50px・ジャンプ頂点約54px）
    bladeHeight: 50,        // 蹴り足の高さ（下端）
    damage: 1,
    guardCost: 30,
    counterable: true,
    guardable: true,
    cooldown: 2.2,
    animWindup: 'boss-sweep-windup',
    animActive: 'boss-sweep',
    animRecovery: 'boss-idle',
    freezePoint: 'windupEnd',
    segments: [
      {
        name: 'sweep', windup: 0.6, activeStart: 0.69, activeEnd: 0.76, segEnd: 0.84,
        reach: 62, heightBand: [0, 40], damage: 1, guardCost: 30, kind: 'sw',
        animWindup: 'boss-sweep-windup', animActive: 'boss-sweep',
      },
    ],
    select: { bands: [{ min: 0, max: 61, w: 2.6 }] },      // 距離62未満
  },

  // ガードブレイクの大技（段4）: 突き込む（2026-12-10 Kanato決定）。膝立ちのプレイヤーは避けられない
  // 実際の進行は TUTORIAL_PUNISH の時間表で駆動する（この件は数値の置き場）
  bigPunish: {
    id: 'bigPunish',
    kind: 'big',
    windup: 0.85,            // 待ち0.6 + 引き0.25
    activeStart: 1.15,       // 突きが当たる時刻
    activeEnd: 1.15,
    recovery: 0.75,          // 突き後の保持 + 隙0.38
    reach: 74,               // 刃先距離（Gemini素材実測74.0。踏み込み位置はプレイヤーの66px手前）
    impactRadius: 30,
    heightBand: [0, 999],
    bladeHeight: 0,
    damage: 2,
    guardCost: 0,
    counterable: false,      // ガードブレイク中は膝立ちで入力不可＝カウンター不可（「全攻撃にカウンター可能」の境界、2026-12-10 Kanato決定）
    guardable: false,
    cooldown: 0,
    animWindup: 'boss-big-windup',
    animActive: 'boss-big',
    animRecovery: 'boss-idle',
    freezePoint: null,
  },

  // ---- 本気モードの攻撃（仮置き。攻撃そのものを変えて仮説を壊す） ----
  dash: {
    id: 'dash',
    kind: 'dash',
    provisional: true,
    windup: 0.36,
    activeStart: 0.36,
    activeEnd: 0.7,
    recovery: 0.38,
    reach: 34,               // 体当たりの半径（impactX=ボス位置で判定）
    impactRadius: 24,        // +10 の許容で34
    heightBand: [0, 50],
    bladeHeight: 60,
    damage: 1,
    guardCost: 36,
    counterable: true,
    guardable: true,
    cooldown: 2.6,
    animWindup: 'boss-big-windup',
    animActive: 'boss-big',
    animRecovery: 'boss-idle',
    freezePoint: null,
    segments: [
      {
        name: 'dash', windup: 0.36, activeStart: 0.36, activeEnd: 0.7, segEnd: 0.7,
        bodyRadius: 34, heightBand: [0, 50], damage: 1, guardCost: 36, kind: 'dash',
        advance: { speed: 1320 },
        animWindup: 'boss-big-windup', animActive: 'boss-big',
      },
    ],
    selectSerious: [{ min: 151, max: 279, w: 3 }, { min: 0, max: 150, w: 1.2 }],
  },

  leapFall: {
    id: 'leapFall',
    kind: 'leap',
    provisional: true,
    windup: 0.35,
    activeStart: 0.35,       // 着地の瞬間に判定（滞空時間は物理で決まる）
    activeEnd: 1.2,
    recovery: 0.38,
    reach: 46,
    impactRadius: 36,        // +10 の許容で46
    heightBand: [0, 30],
    bladeHeight: 0,
    damage: 1,
    guardCost: 48,
    counterable: true,
    guardable: true,
    cooldown: 3.0,
    animWindup: 'boss-overhead-raise',
    animActive: 'boss-overhead-swing',
    animRecovery: 'boss-idle',
    freezePoint: null,
    segments: [
      {
        name: 'leap', windup: 0.35, activeStart: 0.35, activeEnd: 99, segEnd: 99,
        bodyRadius: 46, heightBand: [0, 30], damage: 1, guardCost: 48, kind: 'leap',
        leap: { vy: -900, vx: 260, gravity: 4800 },
        shockwave: { speed: 390, life: 0.8, radius: 20, heightBand: [0, 26], damage: 1, guardCost: 30 },
        animWindup: 'boss-overhead-raise', animActive: 'boss-overhead-swing',
      },
    ],
    selectSerious: [{ min: 121, max: 249, w: 2.2 }, { min: 0, max: 120, w: 1 }],
  },

  spin: {
    id: 'spin',
    kind: 'spin',
    provisional: true,
    windup: 0.42,
    activeStart: 0.42,
    activeEnd: 0.92,
    recovery: 0.38,
    reach: 52,
    impactRadius: 42,        // +10 の許容で52
    heightBand: [0, 60],
    bladeHeight: 60,
    damage: 1,
    guardCost: 36,
    counterable: true,
    guardable: true,
    cooldown: 2.8,
    animWindup: 'boss-sweep-windup',
    animActive: 'boss-sweep',
    animRecovery: 'boss-idle',
    freezePoint: null,
    segments: [
      {
        name: 'spin', windup: 0.42, activeStart: 0.42, activeEnd: 0.92, segEnd: 0.92,
        bodyRadius: 52, heightBand: [0, 60], damage: 1, guardCost: 36, kind: 'spin',
        advance: { speed: 300 },
        animWindup: 'boss-sweep-windup', animActive: 'boss-sweep',
      },
    ],
    selectSerious: [{ min: 0, max: 94, w: 2.4 }],
  },
};

// ガードブレイク大技の時間表（チュートリアルボス: 突き込み）
export const TUTORIAL_PUNISH = {
  wait: 0.6,          // 仰け反り→膝立ちの間、ボスは待つ
  windupAt: 0.6,      // 引き開始
  leapAt: 0.85,       // 踏み込み開始
  leapDur: 0.3,       // 踏み込みの長さ
  leapHeight: -6,     // 踏み込み中の沈み（突きの高さを膝立ちの頭に合わせる）
  slashFxAt: 0.8,     // 踏み込みの進行率がここを過ぎたら斬撃の弧
  landAt: 1.15,       // 突き＝ダメージの時刻
  endAt: 1.9,         // 大技の終わり（この後 recovery）
  landOffset: 66,     // 踏み込み位置: プレイヤーの66px手前（刃先74pxが届く）
  damage: 2,
  recovery: 0.38,
  animWindup: 'boss-big-windup',
  animLeap: 'boss-big',
  animLand: 'boss-big',
};

// ============================================================
// 冒険ボス1の攻撃（突き1〜2・連続1・溜め1・振り下ろし連携）
// ============================================================
export const BOSS1_ATTACKS = {
  // 突き1: 距離で選ぶ。斧槍の懐（62px未満）は柄だけで外れる
  thrust1: {
    id: 'thrust1',
    kind: 'th',
    windup: 0.55,            // 引き（3コマ目）
    activeStart: 0.63,
    activeEnd: 0.71,
    recovery: 0.55,
    reach: 94,               // 判定帯 62〜94（斧槍実測: 槍先90.9、斧頭後端67.7）
    minReach: 61,
    heightBand: [0, 70],
    bladeHeight: 61,
    damage: 1,
    guardCost: 30,
    counterable: true,
    guardable: true,
    cooldown: 2.4,
    animWindup: 'boss1-thrust1-windup',
    animActive: 'boss1-thrust1',
    animRecovery: 'boss1-thrust1-recovery',
    freezePoint: null,
    segments: [
      {
        name: 'thrust', windup: 0.55, activeStart: 0.63, activeEnd: 0.71, segEnd: 0.83,
        reach: 94, minReach: 61, heightBand: [0, 70], damage: 1, guardCost: 30, kind: 'th', bladeHeight: 61,
        animWindup: 'boss1-thrust1-windup', animActive: 'boss1-thrust1',
      },
    ],
    select: { bands: [{ min: 50, max: 120, w: 3 }, { min: 121, max: 170, w: 1.2 }] },
  },

  // 振り下ろし（復習）: 深く振りかぶって斧の刃で落とす
  overhead: {
    id: 'overhead',
    kind: 'oh',
    windup: 0.7,
    activeStart: 0.83,
    activeEnd: 0.83,
    recovery: 0.7,           // 斧槍を戻す間が隙
    reach: 79,               // 着弾点（実測: 振り終わり刃先78.6）
    impactRadius: 30,
    heightBand: [0, 40],
    bladeHeight: 52,
    damage: 1,
    guardCost: 36,
    counterable: true,
    guardable: true,
    cooldown: 2.2,
    animWindup: 'boss1-overhead-windup',
    animActive: 'boss1-overhead',
    animRecovery: 'boss1-overhead-recovery',
    freezePoint: null,
    segments: [
      {
        name: 'slam', windup: 0.7, activeStart: 0.83, activeEnd: 0.83, segEnd: 0.9,
        reach: 79, impactRadius: 30, heightBand: [0, 40], damage: 1, guardCost: 36, kind: 'oh', bladeHeight: 52,
        animWindup: 'boss1-overhead-windup', animActive: 'boss1-overhead',
      },
    ],
    select: { bands: [{ min: 0, max: 105, w: 3 }] },
  },

  // 横薙ぎ（復習）: 中段・水平。跳んで刃の上を越える
  sweep: {
    id: 'sweep',
    kind: 'sw',
    windup: 0.55,
    activeStart: 0.63,
    activeEnd: 0.73,
    recovery: 0.6,
    reach: 76,               // 刃先73.2＋余裕（実測）
    heightBand: [0, 36],     // 刃の下端35.5px。足元が36より上なら越えている
    bladeHeight: 51,
    damage: 1,
    guardCost: 32,
    counterable: true,
    guardable: true,
    cooldown: 2.2,
    animWindup: 'boss1-sweep-windup',
    animActive: 'boss1-sweep',
    animRecovery: 'boss1-sweep-recovery',
    freezePoint: null,
    segments: [
      {
        name: 'sweep', windup: 0.55, activeStart: 0.63, activeEnd: 0.73, segEnd: 0.79,
        reach: 76, heightBand: [0, 36], damage: 1, guardCost: 32, kind: 'sw', bladeHeight: 51,
        animWindup: 'boss1-sweep-windup', animActive: 'boss1-sweep',
      },
    ],
    select: { bands: [{ min: 0, max: 95, w: 2.6 }] },
  },

  // 溜め1（後半）: 長く溜める振り下ろし。当たる瞬間が遅い
  chargedOverhead: {
    id: 'chargedOverhead',
    kind: 'oh',
    windup: 1.55,            // 溜めの合計（0.8秒以降は震える）
    jitterAt: 0.8,
    activeStart: 1.66,
    activeEnd: 1.66,
    recovery: 0.8,
    reach: 79,
    impactRadius: 30,
    heightBand: [0, 40],
    bladeHeight: 52,
    damage: 1,
    guardCost: 44,
    counterable: true,
    guardable: true,
    cooldown: 3.6,
    animWindup: 'boss1-charged-windup',
    animActive: 'boss1-charged',
    animRecovery: 'boss1-charged-recovery',
    freezePoint: null,
    segments: [
      {
        name: 'slam', windup: 1.55, activeStart: 1.66, activeEnd: 1.66, segEnd: 1.73,
        reach: 79, impactRadius: 30, heightBand: [0, 40], damage: 1, guardCost: 44, kind: 'oh', bladeHeight: 52,
        jitterAt: 0.8,
        animWindup: 'boss1-charged-windup', animActive: 'boss1-charged',
      },
    ],
    select: { bands: [{ min: 0, max: 110, w: 2.2 }] },
  },

  // 連続1（後半）: 大技9コマそのもの。突き→振り下ろしの2連、どちらもカウンター可能
  combo1: {
    id: 'combo1',
    kind: 'cb',
    windup: 0.5,
    activeStart: 0.58,
    activeEnd: 0.68,
    recovery: 0.7,
    reach: 76,               // 突き判定帯 48〜76（実測: 槍先73.2、斧頭後端50.1）
    minReach: 47,
    heightBand: [0, 70],
    bladeHeight: 47,
    damage: 1,
    guardCost: 30,
    counterable: true,
    guardable: true,
    cooldown: 3.4,
    animWindup: 'boss1-combo-windup',
    animActive: 'boss1-combo',
    animRecovery: 'boss1-combo-recovery',
    freezePoint: null,
    segments: [
      {
        name: 'thrust', windup: 0.5, activeStart: 0.58, activeEnd: 0.68, segEnd: 0.74,
        reach: 76, minReach: 47, heightBand: [0, 70], damage: 1, guardCost: 30, kind: 'th', bladeHeight: 47,
        animWindup: 'boss1-combo-windup', animActive: 'boss1-combo-thrust',
      },
      {
        name: 'slam', windup: 0.34, activeStart: 0.44, activeEnd: 0.44, segEnd: 0.52,
        reach: 81, impactRadius: 30, heightBand: [0, 40], damage: 1, guardCost: 36, kind: 'oh', bladeHeight: 52,
        animWindup: 'boss1-combo-raise', animActive: 'boss1-combo',
      },
    ],
    select: { bands: [{ min: 45, max: 110, w: 2.4 }] },
  },

  // 振り下ろし連携（後半の目玉）: 浅い振りかぶり→振り下ろしが中段で止まる→薙ぎに繋がる
  // 読みの合図は通常版より浅い振りかぶり（2コマ目から直接振る）
  overheadCombo: {
    id: 'overheadCombo',
    kind: 'ohs',
    windup: 0.5,             // 浅い振りかぶり
    activeStart: 0.7,        // 薙ぎの判定開始（中段停止0.16の後）
    activeEnd: 0.82,
    recovery: 0.75,
    reach: 76,
    heightBand: [0, 36],
    bladeHeight: 51,
    damage: 1,
    guardCost: 32,
    counterable: true,
    guardable: true,
    cooldown: 3.4,
    animWindup: 'boss1-combo-overhead-windup',
    animActive: 'boss1-combo-overhead',
    animRecovery: 'boss1-combo-overhead-recovery',
    freezePoint: null,
    segments: [
      {
        // 振り下ろしは中段で止まる（判定なし）。止まる瞬間が読みの材料
        name: 'down', windup: 0.5, activeStart: 0.5, activeEnd: 0.66, segEnd: 0.66,
        noHit: true, damage: 0, guardCost: 0, kind: 'oh', bladeHeight: 52,
        animWindup: 'boss1-combo-overhead-windup', animActive: 'boss1-combo-overhead-mid',
      },
      {
        name: 'sweep', windup: 0, activeStart: 0.04, activeEnd: 0.16, segEnd: 0.2,
        reach: 76, heightBand: [0, 36], damage: 1, guardCost: 32, kind: 'sw', bladeHeight: 51,
        animWindup: 'boss1-combo-overhead-mid', animActive: 'boss1-combo-overhead',
      },
    ],
    select: { bands: [{ min: 0, max: 100, w: 2.6 }] },
  },

  // 槍投げ（後半）: 離れすぎた時だけ。斧槍を水平に投げる。到達時刻が問い
  spearThrow: {
    id: 'spearThrow',
    kind: 'proj',
    windup: 0.6,
    activeStart: 0.68,       // 投げる時刻
    activeEnd: 0.68,
    recovery: 0.85,          // 手ぶらの間（武器が戻るまで）
    reach: 999,
    heightBand: [0, 40],     // 投げの高さ46px。跳べば越えられる
    bladeHeight: 46,
    damage: 1,
    guardCost: 30,
    counterable: true,       // カウンターで弾き落とす（ボスへのダメージは入らない）
    guardable: true,
    cooldown: 4.2,
    animWindup: 'boss1-throw-windup',
    animActive: 'boss1-throw',
    animRecovery: 'boss1-throw-recovery',
    freezePoint: null,
    segments: [
      {
        name: 'throw', windup: 0.6, activeStart: 0.68, activeEnd: 0.68, segEnd: 0.78,
        noHit: true, damage: 0, guardCost: 0, kind: 'proj', bladeHeight: 46,
        projectile: { speed: 540, height: 46, radius: 18, damage: 1, guardCost: 30, heightBand: [0, 40] },
        animWindup: 'boss1-throw-windup', animActive: 'boss1-throw',
      },
    ],
    select: { bands: [{ min: 150, max: 420, w: 3 }] }, // 離れすぎた時だけ出す
  },

  // 上から強襲（後半）: プレイヤーの位置へ跳んで真下に突き立てる。着地地点が問い
  aerialPlunge: {
    id: 'aerialPlunge',
    kind: 'leap',
    windup: 0.45,
    activeStart: 0.45,       // 着地の瞬間に判定（滞空は物理で決まる）
    activeEnd: 1.2,
    recovery: 0.95,          // 着地して武器を立てた硬直が隙
    reach: 44,
    impactRadius: 34,        // +10 の許容で44
    heightBand: [0, 30],
    bladeHeight: 0,
    damage: 1,
    guardCost: 40,
    counterable: true,
    guardable: true,
    cooldown: 3.8,
    animWindup: 'boss1-aerial-windup',
    animActive: 'boss1-aerial-rise',
    animRecovery: 'boss1-aerial-land',
    freezePoint: null,
    segments: [
      {
        name: 'plunge', windup: 0.45, activeStart: 0.45, activeEnd: 99, segEnd: 99,
        bodyRadius: 44, heightBand: [0, 30], damage: 1, guardCost: 40, kind: 'leap', bladeHeight: 0,
        leap: { vy: -980, gravity: 4300, targetPlayer: true, maxTravel: 340 },
        animWindup: 'boss1-aerial-windup', animActive: 'boss1-aerial-rise', animFall: 'boss1-aerial-fall',
      },
    ],
    select: { bands: [{ min: 90, max: 300, w: 2.4 }, { min: 40, max: 89, w: 1 }] },
  },
};

// ガードブレイク大技の時間表（冒険ボス1: 溜め振り下ろしで代用）
export const BOSS1_PUNISH = {
  wait: 0.6,
  moveAt: 0.6,        // 着弾点がプレイヤーに合う位置へ寄る
  moveDur: 0.25,
  swingAt: 1.05,
  landAt: 1.16,
  endAt: 1.9,
  landOffset: 79,     // 溜め振り下ろしの着弾点（斧槍実測78.6）
  damage: 2,
  recovery: 0.5,
  animWindup: 'boss1-charged-windup',
  animSwing: 'boss1-charged',
  animLand: 'boss1-charged',
};

// ============================================================
// ボスの思考（攻撃選択）と間合い調整の調整値
// ============================================================
export const BOSS_AI = {
  tutorial: {
    attacks: ['overhead', 'sweep'],
    seriousAttacks: ['dash', 'leapFall', 'spin', 'overhead'],
    idle: [0.75, 1.25],            // 混合フェーズの攻撃間隔
    seriousIdle: [0.55, 0.95],
    antiRepeat: 0.35,              // 直前の攻撃の重みを下げる
    // 本気モードの脚本: 攻撃そのものを変えて押し切る。周回ごとに速くなる
    seriousScript: ['dash', 'leapFall', 'spin', 'dash', 'spin', 'leapFall'],
    seriousWindupScales: [1, 0.85, 0.7, 0.55, 0.45],
    seriousIdleScales: [1, 0.85, 0.7, 0.55, 0.45],
    seriousFirstIdle: 0.4,
    movement: {
      preferred: 70,               // 振り下ろしの着弾点+20
      sweepReadyPreferred: 46,     // 薙ぎが使えて攻撃が近い時は寄る
      sweepReadyIdleBelow: 0.35,
      retreatBelow: 55,            // これより近いと離れる
      approachSpeed: 150,
      retreatSpeed: 120,
      seriousPreferred: 80,
      seriousApproachSpeed: 200,
    },
  },
  boss1: {
    attacksPhase1: ['thrust1', 'overhead', 'sweep'],
    attacksPhase2: ['thrust1', 'overhead', 'sweep', 'combo1', 'chargedOverhead', 'overheadCombo', 'spearThrow', 'aerialPlunge'],
    idle: [0.7, 1.2],
    phase2Idle: [0.55, 0.95],
    initialIdle: 0.8,
    antiRepeat: 0.35,
    movement: {
      preferred: 68,               // 突きの判定帯（62〜94）と薙ぎ（76未満）の両方が届く距離
      altPreferred: 88,            // 近距離の攻撃が全て待ちの時は少し離れる
      altWhenAllOnCooldown: ['overhead', 'sweep', 'overheadCombo', 'chargedOverhead'],
      retreatBelow: 44,
      approachSpeed: 155,
      phase2ApproachSpeed: 175,
      retreatSpeed: 120,
    },
  },
};

// ============================================================
// ボスの進行（本気モード・後半移行・登場）
// ============================================================
export const BOSS_PROGRESS = {
  seriousThreshold: TUNING.TUTORIAL_SERIOUS_DAMAGE, // 9ダメージで本気モード
  seriousPresentation: 0.8,                          // 本気モード入りの構え
  gearUpDuration: 1.6,                               // 混合フェーズ前のギア上げ全体
  gearUpRaiseAt: 0.7,                                // 構えが上がる時刻
  boss1Hp: TUNING.BOSS1_HP,                          // 14
  boss1Phase2Hp: TUNING.BOSS1_PHASE2_HP,             // 7以下で後半
  boss1GearDuration: 0.9,                            // 後半移行の構え
  boss1EnterX: TUNING.WIDTH + 40,                    // 画面右から歩いてくる
  boss1FightX: 640,
  boss1PlayerX: 340,
  mixedPlayerX: 340,
  mixedBossX: 640,
  winOverlayDelay: 1.4,                              // 倒れてから勝利表示まで
  downFallDuration: 0.7,                             // 倒れる回転の長さ
};

// ============================================================
// チュートリアルの個別場面（場面1〜5の配置と流れ）
// ============================================================
export const TUTORIAL_SCENES = [
  {
    id: 1, // 振り下ろし → ステップ → 近づいて斬る
    playerX: 330, bossX: 720,
    walkTargetOffset: 47,      // 着弾点にプレイヤーが立つ位置まで歩く（振り下ろし着弾点47px）
    camZoom: 1.45,
    camZoomApproach: TUNING.CAMERA_APPROACH_ZOOM, // 1.25
    attackId: 'overhead', windupOverride: 0.8, freeze: 'windupEnd',
    expected: 'step', afterSwing: 'approach', successSfx: false,
  },
  {
    id: 2, // 前蹴り → ジャンプ → 近づいて斬る
    playerX: 350, bossX: 720,
    walkTargetOffset: 46,      // 体が離れて見える位置で止まる（蹴り足はプレイヤーを越える）
    camZoom: 1.45,
    attackId: 'sweep', windupOverride: 0.78, freeze: 'windupEnd',
    expected: 'jump', afterSwing: 'opening', successSfx: true,
  },
  {
    id: 3, // 振り下ろし途中 → ガード成功 → 近づいて斬る
    playerX: 430, bossX: 430 + STAGE.GUARD_DIST,
    standoff: 0.3,
    camZoomEnter: TUNING.CAMERA_GUARD_ZOOM, // 1.35
    camZoom: 1.5,
    attackId: 'overhead', windupOverride: 0.55, freeze: 'midSwing',
    expected: 'guard', afterSwing: 'opening', successSfx: true,
  },
  {
    id: 4, // もう一度ガード → ブレイク → 大技を受ける
    playerX: 430, bossX: 430 + STAGE.GUARD_DIST,
    standoff: 0.3, guardStart: 30, // 耐久30で受けるとブレイクする
    camZoomEnter: TUNING.CAMERA_GUARD_ZOOM,
    camZoom: 1.5,
    attackId: 'overhead', windupOverride: 0.55, freeze: 'midSwing',
    expected: 'guard', afterSwing: 'punish', successSfx: true,
  },
  {
    id: 5, // 振り下ろし → カウンター
    playerX: 430, bossX: 760,
    walkTargetOffset: 62,      // 構えの姿が読み取れるよう少し広く取る（着弾半径内）
    camZoom: 1.5,
    attackId: 'overhead', windupOverride: 0.76, freeze: 'windupEnd',
    expected: 'counter', afterSwing: 'counter', successSfx: false,
  },
];

export const TUTORIAL_FLOW = {
  sceneDoneDelay: 1.0,   // 成功してから次の場面まで
  wrongFlash: 0.35,      // 間違ったボタンの表示が赤くなる長さ
  promptPlayerY: 105,    // プレイヤーのボタン表示の高さ（足元から）
  promptBossY: 140,      // 敵の近くの斬り表示の高さ
  actionButtons: ['step', 'jump', 'slash', 'guard', 'counter'],
};

// ボスごとの設定（Entity が束ねる）
export const BOSS_CONFIGS = {
  tutorial: {
    kind: 'tutorial',
    sprite: BOSS_SPRITE,
    attacks: TUTORIAL_ATTACKS,
    ai: BOSS_AI.tutorial,
    punish: TUTORIAL_PUNISH,
    staggerOnSlash: false, // 現行試作と同等（通常斬りでは怯まない。要判断）
    anims: {
      idle: 'boss-idle', walk: 'boss-walk', stagger: 'boss-stagger',
      gearup: 'boss-overhead-raise', down: 'boss-stagger',
    },
    fx: { overhead: 'fx-boss-overhead', sweep: 'fx-boss-sweep', big: 'fx-boss-big', thrust: 'fx-boss-sweep' },
    fxTexture: 'boss-fx',
    glowSerious: 0xff463c,
    glowGearup: 0xff463c,
    tintSerious: 0xff8a7a,
  },
  boss1: {
    kind: 'boss1',
    sprite: BOSS1_SPRITE,
    attacks: BOSS1_ATTACKS,
    ai: BOSS_AI.boss1,
    punish: BOSS1_PUNISH,
    staggerOnSlash: false,
    anims: {
      idle: 'boss1-idle', walk: 'boss1-walk', stagger: 'boss1-stagger',
      gearup: 'boss1-gearup', down: 'boss1-down',
    },
    fx: { overhead: 'fx-boss1-overhead', sweep: 'fx-boss1-sweep', big: 'fx-boss1-overhead', thrust: 'fx-boss1-thrust' },
    fxTexture: 'boss1-fx',
    projectileFrame: 75, // extra行3: 投げられた斧槍（8行目×9列+3）
    glowPhase2: 0xa855f7,
    glowGearup: 0xa855f7,
  },
};

export function getAttack(config, id) {
  return config.attacks[id] || null;
}

export default TUTORIAL_ATTACKS;
