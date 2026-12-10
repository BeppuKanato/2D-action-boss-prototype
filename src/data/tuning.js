// tuning.js — ゲーム全体の調整値を集めた唯一の場所（数値の変更はここだけ）
// 値は現行試作 index.html から抽出。★印は仮置き（プレイ確認で調整する前提）。
export const TUNING = {
  // 画面・地形
  WIDTH: 960,
  HEIGHT: 540,
  GROUND_Y: 452,          // 地面のY座標（足元）
  ARENA_LEFT: 40,         // 移動可能範囲の左端
  ARENA_RIGHT: 920,       // 移動可能範囲の右端（960-40）

  // プレイヤー基本
  PLAYER_HP: 5,           // プレイヤーHP
  PLAYER_START_X: 380,
  WALK_SPEED: 400,        // 歩行速度 px/s
  GRAVITY: 3000,          // 重力 px/s^2
  JUMP_VELOCITY: -960,    // ジャンプ初速
  JUMP_CUT_VELOCITY: -360,// ボタンを離した時の上昇カット（可変ジャンプ）
  HURT_KNOCKBACK: 220,    // 被弾時の吹き飛び速度
  HURT_TIME: 0.30,        // 被弾硬直（現行: stateT>0.3で復帰）
  IFRAME_TIME: 0.9,       // 被弾後の無敵時間

  // ステップ（無敵なし・短い移動）
  STEP_DIST: 64,          // ステップ距離 px
  STEP_MOVE_TIME: 0.13,   // 移動にかかる時間
  STEP_TOTAL_TIME: 0.22,  // 状態全体の長さ
  STEP_COOLDOWN: 0.34,

  // 通常斬り（居合・逆袈裟）
  SLASH_DAMAGE: 1,
  SLASH_REACH: 62,        // エフェクト無し新シート(slash2)の実測: 刃先47.7px+許容14=61.7（2026-12-10）        // 中心間距離がこれ以下で届く（表示プロンプトも同じ）
  SLASH_HIT_TOLERANCE: 14,// 判定時の許容（現行: REACH+14）
  SLASH_HIT_TIME: 0.28,   // 判定が出る時刻（居合 f5 の頂点）
  SLASH_TOTAL_TIME: 0.48,
  SLASH_COOLDOWN: 0.52,

  // カウンター（瞬間型: 発生0.05 → 有効0.20 → 空振り硬直0.35）
  COUNTER_STARTUP: 0.05,
  COUNTER_WINDOW: 0.20,
  COUNTER_RECOVERY: 0.35, // 空振り時の硬直（移動不可）
  COUNTER_DAMAGE: 3,
  COUNTER_COOLDOWN_EXTRA: 0.02, // 連打防止の追加クールダウン
  COUNTER_CONTACT_TIME: 0.13,   // 弾いた瞬間（閃光・ズームの時刻。居合f3=接触コマの表示開始）
  COUNTER_STRIKE_TIME: 0.18,    // 斬りへ移る時刻
  COUNTER_DAMAGE_TIME: 0.26,    // ダメージが入る時刻（居合f4=振り抜きピークの表示開始）
  COUNTER_TOTAL_TIME: 0.52,     // 成功時の一連の長さ
  COUNTER_STEP_IN: 26,          // 成功時の踏み込み距離 ★仮置き（プレイで調整、2026-12-10 Kanato確認）

  // ガード
  GUARD_MAX: 100,               // 耐久の最大値
  GUARD_COST_DEFAULT: 36,       // 攻撃1回を受ける耐久消費（攻撃データ側で上書き可）
  GUARD_RECOVER_PER_SEC: 7,     // 時間回復
  GUARD_COUNTER_BONUS: 45,      // カウンター成功時の追加回復
  GUARD_AFTER_PUNISH: 35,       // ブレイク大技を受けた後の耐久 ★仮置き（プレイで調整、2026-12-10 Kanato確認）
  GUARD_KNOCKBACK: 160,
  BREAK_PUNISH_DAMAGE: 2,       // ガードブレイク大技のダメージ
  BREAK_RECOIL_TIME: 0.35,      // 仰け反りの長さ ★仮置き（プレイで調整、2026-12-10 Kanato確認）

  // ボス進行
  TUTORIAL_SERIOUS_DAMAGE: 9,   // チュートリアルボスが本気モードに入る累計ダメージ
  BOSS1_HP: 14,
  BOSS1_PHASE2_HP: 7,           // HPがこれ以下で後半へ

  // 間合い（現行試作の実測値。ボス側の攻撃データと対になる参考値）
  OVERHEAD_REACH: 50,     // 振り下ろしの着弾点（ボス中心から）
  IMPACT_RADIUS: 30,      // 着弾の当たり半径
  SWEEP_REACH: 72,        // 横薙ぎの届く距離
  SWEEP_BLADE_HEIGHT: 60, // 横薙ぎの刃の高さ（地面から・中段）

  // カメラ・時間演出
  CAMERA_DEFAULT_ZOOM: 1,
  CAMERA_FREEZE_ZOOM: 1.5,   // 個別フェーズの凍結場面（現行 1.35〜1.5）
  CAMERA_GUARD_ZOOM: 1.35,   // ガード場面
  CAMERA_APPROACH_ZOOM: 1.25,
  CINE_ZOOM_BOOST: 0.5,      // 寄り演出で追加される倍率（最大 +50%）
  CINE_DURATION: 0.65,       // 寄り演出の長さ
  SLOWMO_SCALE: 0.2,         // スローモーションの倍率
  SLOWMO_DURATION: 0.5,      // 実時間での長さ
  HITSTOP_SCALE: 0.05,       // ヒットストップ中の倍率
  HITSTOP_SLASH: 0.045,
  HITSTOP_GUARD: 0.03,
  HITSTOP_HURT: 0.05,
  HITSTOP_COUNTER_CONTACT: 0.13,
  HITSTOP_COUNTER_DAMAGE: 0.15,
  HITSTOP_PUNISH: 0.07,
  SHAKE_SMALL: 0.004,        // Phaser shake 強度（現行の shake 5 前後に対応）★
  SHAKE_MEDIUM: 0.007,
  SHAKE_LARGE: 0.011,

  // 入力
  INPUT_BUFFER_TIME: 0.12,   // 入力先行受付
  GAMEPAD_DEADZONE: 0.35,
};

export default TUNING;
