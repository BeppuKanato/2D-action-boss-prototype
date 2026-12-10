// EventBus.js — 部品同士の連絡役。出来事を流して受け取る（直接呼び合わない）
// Phaser の EventEmitter を1つだけ共有する。
export const Events = {
  HIT: 'hit',                       // プレイヤーの攻撃がボスに当たった {damage, source}
  PLAYER_HURT: 'player-hurt',       // プレイヤーが被弾した {damage, hp}
  GUARD_HIT: 'guard-hit',           // ガードで受け止めた {cost, durability}
  GUARD_BREAK: 'guard-break',       // ガードがブレイクした
  COUNTER_CONTACT: 'counter-contact', // カウンターが弾いた瞬間 {x, y, dir}
  COUNTER_SUCCESS: 'counter-success', // カウンターの斬りが入った {damage, x, y, dir}
  BOSS_DAMAGED: 'boss-damaged',     // ボスがダメージを受けた {damage, hp}
  BOSS_PHASE2: 'boss-phase2',       // ボスが後半へ移行した
  SERIOUS_MODE: 'serious-mode',     // チュートリアルボスが本気モードに入った
  PLAYER_DOWN: 'player-down',       // プレイヤーが倒れた
  BOSS_DOWN: 'boss-down',           // ボスが倒れた
  LAND: 'land',                     // プレイヤーが着地した {hard}
  JUMP: 'jump',
  STEP: 'step',
  SLASH: 'slash',
  GUARD_RECOVERED: 'guard-recovered', // カウンター成功で耐久が回復した
};

export const EventBus = new Phaser.Events.EventEmitter();
export default EventBus;
