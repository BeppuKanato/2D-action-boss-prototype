import { player } from './player.js';
import { effects } from './effects.js';
import { boss } from './boss.js';
import { bossFx } from './boss-fx.js';
import { boss1 } from './boss1.js';
import { boss1Fx } from './boss1-fx.js';

export const ATLASES = [player, effects, boss, bossFx, boss1, boss1Fx];

// Load all atlases as Phaser spritesheets from data URIs (no binary files needed).
export function loadAtlases(scene) {
  for (const a of ATLASES) {
    scene.load.spritesheet(a.name, a.dataURI, { frameWidth: a.frameWidth, frameHeight: a.frameHeight });
  }
}
