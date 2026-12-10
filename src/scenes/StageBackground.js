// StageBackground.js — 戦う場所（門前の広場）の描画。両Sceneで共有する
// 現行試作の背景を Graphics で再現する。門は常に閉じている（最初の敗北では開かない）。
// 本気モードでは色調が赤みを帯びる。
import { TUNING } from '../data/tuning.js';

const W = TUNING.WIDTH;
const H = TUNING.HEIGHT;
const GROUND = TUNING.GROUND_Y;

// 門の配置（現行試作: gx610, gy70, gw250）
const GATE = { x: 610, y: 70, w: 250 };

export function createStageBackground(scene) {
  const g = scene.add.graphics().setDepth(0);
  const motes = [];
  let serious = false;

  function draw() {
    g.clear();
    // 空・空気
    g.fillGradientStyle(
      serious ? 0x201019 : 0x10182c, serious ? 0x201019 : 0x10182c,
      serious ? 0x160b12 : 0x0c101e, serious ? 0x160b12 : 0x0c101e, 1, 1, 1, 1,
    );
    g.fillRect(0, 0, W, H);
    // 広場に落ちる光
    g.fillStyle(serious ? 0xff9682 : 0xffecbe, serious ? 0.1 : 0.11);
    g.fillCircle(560, 60, 300);
    g.fillStyle(serious ? 0xff9682 : 0xffecbe, 0.06);
    g.fillCircle(560, 60, 520);

    // 大門（常に閉じている）
    const { x: gx, y: gy, w: gw } = GATE;
    const gh = GROUND - gy;
    g.fillStyle(serious ? 0x241722 : 0x1c2338, 1);
    g.fillRect(gx - 26, gy - 18, gw + 52, 26);      // まぐさ
    g.fillRect(gx - 26, gy - 18, 26, gh + 18);      // 左柱
    g.fillRect(gx + gw, gy - 18, 26, gh + 18);      // 右柱
    g.fillStyle(serious ? 0x2e1c28 : 0x232c46, 1);
    g.fillRect(gx, gy, gw / 2 - 3, gh);             // 左扉
    g.fillRect(gx + gw / 2 + 3, gy, gw / 2 - 3, gh); // 右扉
    g.lineStyle(2, 0xffffff, 0.1);
    for (let y = gy + 36; y < GROUND - 20; y += 52) {
      g.beginPath(); g.moveTo(gx + 8, y); g.lineTo(gx + gw / 2 - 10, y); g.strokePath();
      g.beginPath(); g.moveTo(gx + gw / 2 + 10, y); g.lineTo(gx + gw - 8, y); g.strokePath();
    }
    // 門の鋲・環
    g.fillStyle(0xffd166, 0.5);
    g.fillCircle(gx + gw / 2 - 16, gy + gh * 0.52, 6);
    g.fillCircle(gx + gw / 2 + 16, gy + gh * 0.52, 6);

    // 広場の柱（手前で場を囲む）
    g.fillStyle(0xffffff, 0.045);
    for (const x of [70, 250]) {
      g.fillRect(x - 15, 84, 30, GROUND - 84);
      g.fillRect(x - 22, 72, 44, 14);
    }
    g.fillStyle(0xffffff, 0.06);
    g.fillRect(0, 66, W, 5);

    // 光の筋
    g.fillStyle(0xffeec2, serious ? 0.05 : 0.08);
    g.beginPath();
    g.moveTo(430, 0); g.lineTo(560, 0); g.lineTo(700, GROUND); g.lineTo(520, GROUND);
    g.closePath(); g.fillPath();
    g.beginPath();
    g.moveTo(180, 0); g.lineTo(260, 0); g.lineTo(360, GROUND); g.lineTo(250, GROUND);
    g.closePath(); g.fillPath();

    // 地面（石畳）
    g.fillGradientStyle(
      serious ? 0x3c2632 : 0x303850, serious ? 0x3c2632 : 0x303850,
      0x12151f, 0x12151f, 1, 1, 1, 1,
    );
    g.fillRect(0, GROUND, W, H - GROUND);
    g.fillStyle(0xffffff, 0.16);
    g.fillRect(0, GROUND, W, 2); // 地面の線
    g.lineStyle(1, 0xffffff, 0.06);
    for (let x = 0; x < W; x += 80) {
      g.beginPath(); g.moveTo(x, GROUND); g.lineTo(x - 14, H); g.strokePath();
    }
    g.beginPath(); g.moveTo(0, GROUND + 26); g.lineTo(W, GROUND + 26); g.strokePath();
  }
  draw();

  // 光の中を漂う塵
  for (let i = 0; i < 40; i++) {
    const m = scene.add.circle(
      Math.random() * W, Math.random() * H, 0.8 + Math.random() * 1.8, 0xebe6d2, 0.4,
    ).setDepth(1);
    motes.push(m);
    scene.tweens.add({
      targets: m,
      y: m.y - 60 - Math.random() * 80,
      x: m.x + (Math.random() - 0.5) * 30,
      duration: 6000 + Math.random() * 6000,
      yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });
  }

  return {
    graphics: g,
    setSerious(on) {
      if (serious === on) return;
      serious = on;
      draw();
    },
    // 剣が刺さった跡のひび
    addCrack(x) {
      const c = scene.add.graphics().setDepth(2);
      c.lineStyle(2, 0x000000, 0.55);
      c.beginPath();
      c.moveTo(x - 22, GROUND + 2); c.lineTo(x, GROUND + 5); c.lineTo(x + 24, GROUND + 2);
      c.strokePath();
      c.beginPath(); c.moveTo(x, GROUND + 4); c.lineTo(x - 8, GROUND + 12); c.strokePath();
      c.beginPath(); c.moveTo(x, GROUND + 4); c.lineTo(x + 10, GROUND + 13); c.strokePath();
      scene.tweens.add({ targets: c, alpha: 0, duration: 2200, onComplete: () => c.destroy() });
    },
    destroy() {
      g.destroy();
      for (const m of motes) m.destroy();
    },
  };
}
export default createStageBackground;
