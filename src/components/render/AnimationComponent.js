// AnimationComponent.js — 状態に応じたアニメーション再生と左右反転
// アニメーション定義は src/assets/animations.js（素材側）。ここでは名前で呼ぶだけ。
// 素材側のコマは右向き前提。左向きの時は flipX で反転する。

// 状態 → アニメーション名
const STATE_ANIM = {
  idle: 'player-idle',
  walk: 'player-walk',
  jump: 'player-jump-rise',
  'jump-crouch': 'player-jump-crouch',
  land: 'player-jump-land',
  step: 'player-step',
  slash: 'player-slash',
  stance: 'player-stance-hold',
  'counter-slash': 'player-iaido',
  guard: 'player-guard-hold',
  'guard-hit': 'player-guard-hit',
  'break-recoil': 'player-gbreak-recoil',
  kneel: 'player-gbreak-kneel',
  hurt: 'player-hurt',
  down: 'player-down',
};

export class AnimationComponent {
  constructor(scene, sprite) {
    this.scene = scene;
    this.sprite = sprite;
    this.current = null;
  }

  play(key, ignoreIfPlaying = true) {
    if (!key || key === this.current) return;
    if (!this.scene.anims.exists(key)) return; // 素材未登録でも落とさない
    this.sprite.play(key, ignoreIfPlaying);
    this.current = key;
  }

  playOnce(key, onComplete) {
    if (!this.scene.anims.exists(key)) { if (onComplete) onComplete(); return; }
    this.current = key;
    this.sprite.play(key);
    if (onComplete) this.sprite.once('animationcomplete-' + key, onComplete);
  }

  // 状態名から再生する。構え入り等の一回ものは呼び出し側で playOnce を使う
  update(stateName, facing, vy = 0) {
    this.sprite.setFlipX(facing < 0);
    if (stateName === 'jump') {
      // 縦速度でコマを選ぶ: 上昇→頂点→落下
      const key = vy < -140 ? 'player-jump-rise' : (vy > 140 ? 'player-jump-fall' : 'player-jump-peak');
      this.play(key);
      return;
    }
    this.play(STATE_ANIM[stateName]);
  }

  stop() { this.sprite.stop(); this.current = null; }
}
export default AnimationComponent;
