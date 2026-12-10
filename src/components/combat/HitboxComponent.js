// HitboxComponent.js — 攻撃判定（距離と高さの条件で「当たるか」を決める）
// 攻撃データ（src/data/attacks.js）の形: { reach, heightBand, damage, guardCost, ... }
// heightBand は地面からの高さの帯 [下限, 上限]（例: 中段の横薙ぎは [0, 58] 程度）。
// プレイヤーの足元が帯より上にいれば（跳んで越えていれば）当たらない。
import { TUNING } from '../../data/tuning.js';

export class HitboxComponent {
  // ボスの攻撃がプレイヤーに届くか
  // attacker: {x, dir}, player: {x, heightAboveGround}, attack: 攻撃データ
  static attackReachesPlayer(attacker, player, attack) {
    if (!attack) return false;
    const front = (player.x - attacker.x) * attacker.dir; // 前方への距離
    // 着弾点型（振り下ろし等）: impactX があればその周辺で判定
    if (typeof attack.impactX === 'number') {
      const r = (attack.impactRadius ?? TUNING.IMPACT_RADIUS) + 10;
      if (Math.abs(player.x - attack.impactX) > r) return false;
    } else {
      const reach = attack.reach ?? 0;
      const minFront = attack.minReach ?? 0; // 懐（近すぎると外れる）
      if (front <= minFront || front >= reach) return false;
    }
    const band = attack.heightBand;
    if (band) {
      const h = player.heightAboveGround;
      if (h < band[0] || h > band[1]) return false;
    }
    return true;
  }

  // プレイヤーの斬りがボスに届くか（中心間距離＋向き）
  static slashReachesBoss(playerX, playerDir, bossX, tolerance = 0) {
    const d = Math.abs(bossX - playerX);
    return d <= TUNING.SLASH_REACH + tolerance && Math.sign(bossX - playerX) === playerDir;
  }

  // プロンプト表示用: 斬れる距離に入っているか
  static inSlashRange(playerX, bossX) {
    return Math.abs(bossX - playerX) <= TUNING.SLASH_REACH;
  }
}
export default HitboxComponent;
