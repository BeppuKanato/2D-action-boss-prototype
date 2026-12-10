// CameraFx.js — カメラ演出（凍結場面の寄り／成功瞬間の寄り＋スロー／混合フェーズの引き）
// スローとヒットストップは scene の timeScale で行う。復帰は実時間の setTimeout で行い、
// スロー中でも UI（DOM設定画面やプロンプト更新）が止まらないようにする。
import { TUNING } from '../data/tuning.js';

export class CameraFx {
  constructor(scene) {
    this.scene = scene;
    this.cam = scene.cameras.main;
    this._timeScaleTimer = null;
    this.baseZoom = TUNING.CAMERA_DEFAULT_ZOOM;
    this.cam.setBounds(0, 0, TUNING.WIDTH, TUNING.HEIGHT);
    this.cam.centerOn(TUNING.WIDTH / 2, 300);
  }

  // 個別フェーズの凍結場面: 対象へ寄る（約1.5倍）
  freezeZoom(x, y = 300, zoom = TUNING.CAMERA_FREEZE_ZOOM, duration = 350) {
    this.baseZoom = zoom;
    this.cam.pan(x, y, duration, 'Sine.easeOut');
    this.cam.zoomTo(zoom, duration, 'Sine.easeOut');
  }

  // 混合フェーズへ: 引いて全体を見せる
  pullBack(duration = 600) {
    this.baseZoom = TUNING.CAMERA_DEFAULT_ZOOM;
    this.cam.pan(TUNING.WIDTH / 2, 300, duration, 'Sine.easeInOut');
    this.cam.zoomTo(TUNING.CAMERA_DEFAULT_ZOOM, duration, 'Sine.easeInOut');
  }

  // ガードブレイクの仰け反り／カウンター接触: 寄り＋0.5秒スロー（0.2倍）
  focusSlowMo(x, y) {
    const cx = Math.max(300, Math.min(660, x));
    const cy = Math.max(240, Math.min(360, y));
    const zoom = this.baseZoom * (1 + TUNING.CINE_ZOOM_BOOST);
    this.cam.pan(cx, cy, 160, 'Sine.easeOut');
    this.cam.zoomTo(zoom, 160, 'Sine.easeOut');
    this.setTimeScale(TUNING.SLOWMO_SCALE, TUNING.SLOWMO_DURATION);
    // 寄りは演出の長さだけ維持して元の倍率へ戻す（実時間）
    setTimeout(() => {
      if (!this.scene.sys || !this.scene.sys.isActive()) return;
      this.cam.zoomTo(this.baseZoom, 300, 'Sine.easeInOut');
      this.cam.pan(TUNING.WIDTH / 2, 300, 300, 'Sine.easeInOut');
    }, TUNING.CINE_DURATION * 1000);
  }

  // ヒットストップ: 一瞬だけ時間を止める（実時間で復帰）
  hitStop(duration = TUNING.HITSTOP_SLASH) {
    this.setTimeScale(TUNING.HITSTOP_SCALE, duration);
  }

  setTimeScale(scale, realSeconds) {
    this.scene.time.timeScale = scale;
    if (this.scene.tweens) this.scene.tweens.timeScale = scale;
    if (this._timeScaleTimer) clearTimeout(this._timeScaleTimer);
    this._timeScaleTimer = setTimeout(() => this.restoreTimeScale(), realSeconds * 1000);
  }

  restoreTimeScale() {
    if (!this.scene.sys || !this.scene.sys.isActive()) return;
    this.scene.time.timeScale = 1;
    if (this.scene.tweens) this.scene.tweens.timeScale = 1;
  }

  shake(intensity = TUNING.SHAKE_SMALL, duration = 120) {
    this.cam.shake(duration, intensity);
  }

  flash(alpha = 0.3, duration = 140) {
    this.cam.flash(duration, 255, 255, 255, false, null, null, alpha);
  }
}
export default CameraFx;
