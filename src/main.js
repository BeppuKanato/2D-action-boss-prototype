// main.js — Phaser の設定と Scene の登録（入口）
// Scene 本体（Boot/Tutorial/Boss1）は scenes/ 配下。素材の読み込みは BootScene が行う。
import { BootScene } from './scenes/BootScene.js';
import { TutorialScene } from './scenes/TutorialScene.js';
import { Boss1Scene } from './scenes/Boss1Scene.js';
import { DebugScene } from './scenes/DebugScene.js';
import { TUNING } from './data/tuning.js';

const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: TUNING.WIDTH,
  height: TUNING.HEIGHT,
  backgroundColor: '#07090f',
  pixelArt: true, // ドット絵をにじませない
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, TutorialScene, Boss1Scene, DebugScene],
};

window.__game = new Phaser.Game(config); // 検証用フック（場面状態の読み取り）
