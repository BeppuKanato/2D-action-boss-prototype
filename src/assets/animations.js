// Animation definitions for the Phaser rebuild.
// Atlases are uniform-cell spritesheets; frames are numeric indices.
// Player atlas: 8 cols x 10 rows, cell 192x192. Row order:
//   0 idle(6) 1 walk(8) 2 jump(6) 3 step(6) 4 guard(4)
//   5 stance(4, iai-ready) 6 iaido(7, iai-draw) 7 hurt(4) 8 down(6) 9 gbreak(8)
// Boss atlas: 6 cols x 6 rows, cell 256x192. Row order:
//   0 idle 1 walk 2 overhead 3 sweep 4 big 5 extra[oh-mid, stagger1, stagger2]
// Boss1 atlas: 5 cols x 9 rows, cell 256x192. Row order:
//   idle walk thrust1 thrust2 combo charged ohsweep overhead sweep
// FX atlases: 4 cols, cell 256x256.
//
// NOTE: player sword art is PROVISIONAL (curved katana). Kanato will regenerate
// iai-ready/iai-draw as straight-sword versions (sprite spec: goals/2d/files/sprite-spec-2026-12-10.md).
// Swap path: replace the PNGs and re-run tools/build_assets.py; keys/frames stay the same.
// Counter flow (new art): press -> player-stance-enter (iai-ready f2->f3)
// -> player-stance-hold (iai-ready f4) during the 0.2s window
// -> success: player-iaido (iai-draw f2..f7): contact at f4 (frames[2]),
//    damage / swing-through at f5 (frames[3], see damageFrameIndex),
//    then f6->f7 -> idle. Whiff: player-stance-recover (f2->f1).
// Normal slash: quick grip (iai-ready f2) -> player-iaido f2..f5
// (damage at f5) -> f6->f7.

const P = (row, c) => row * 8 + c; // player frame index
const B = (row, c) => row * 6 + c; // boss frame index
const B1 = (row, c) => row * 9 + c; // boss1 frame index
const F = (row, c) => row * 4 + c; // fx frame index

export const ANIMATIONS = [
  // ---- player ----
  { key: 'player-idle', atlas: 'player', frames: [0, 1, 2, 3, 4, 5].map(c => P(0, c)), frameRate: 6, repeat: -1 },
  { key: 'player-walk', atlas: 'player', frames: [0, 1, 2, 3, 4, 5].map(c => P(1, c)), frameRate: 9, repeat: -1 },
  { key: 'player-jump', atlas: 'player', frames: [0, 1, 2, 3, 4, 5].map(c => P(2, c)), frameRate: 10, repeat: 0 },
  // jump phases by vertical velocity: crouch/takeoff, rise, peak, fall, land
  { key: 'player-jump-crouch', atlas: 'player', frames: [P(2, 0)], frameRate: 1, repeat: 0 },
  { key: 'player-jump-rise', atlas: 'player', frames: [P(2, 1)], frameRate: 8, repeat: 0 },
  { key: 'player-jump-peak', atlas: 'player', frames: [P(2, 2)], frameRate: 1, repeat: 0 },
  { key: 'player-jump-fall', atlas: 'player', frames: [P(2, 3)], frameRate: 1, repeat: 0 },
  { key: 'player-jump-land', atlas: 'player', frames: [P(2, 4)], frameRate: 1, repeat: 0 },
  { key: 'player-step', atlas: 'player', frames: [0, 1, 2, 3, 4, 5].map(c => P(3, c)), frameRate: 16, repeat: 0 },
  { key: 'player-guard-enter', atlas: 'player', frames: [P(4, 1), P(4, 3)], frameRate: 14, repeat: 0 },
  { key: 'player-guard-hold', atlas: 'player', frames: [P(4, 3)], frameRate: 1, repeat: 0 },
  { key: 'player-guard-hit', atlas: 'player', frames: [P(4, 2), P(4, 3)], frameRate: 12, repeat: 0 },
  { key: 'player-guard-recover', atlas: 'player', frames: [P(4, 1), P(4, 0)], frameRate: 14, repeat: 0 },
  // counter stance (iai-ready): f2 grip -> f3 stance = startup (0.05s at 40fps)
  { key: 'player-stance-enter', atlas: 'player', frames: [P(5, 0)], frameRate: 40, repeat: 0 },
  { key: 'player-stance-hold', atlas: 'player', frames: [P(5, 0)], frameRate: 1, repeat: 0 },
  { key: 'player-stance-recover', atlas: 'player', frames: [P(5, 0)], frameRate: 20, repeat: 0 },
  // iaido draw (counter2 f2..f5): f2 draw, f3 contact = frames[1], f4 peak/damage = frames[2], f5 sheathe
  { key: 'player-iaido', atlas: 'player', frames: [0, 1, 2, 3].map(c => P(6, c)), frameRate: 8, repeat: 0, damageFrameIndex: 2, contactFrameIndex: 1 },
  { key: 'player-slash', atlas: 'player', frames: [0, 1, 2, 3, 4, 5].map(c => P(10, c)), frameRate: 12, repeat: 0 },
  { key: 'player-hurt', atlas: 'player', frames: [0, 1, 2, 3].map(c => P(7, c)), frameRate: 10, repeat: 0 },
  { key: 'player-down', atlas: 'player', frames: [0, 1, 2, 3, 4, 5].map(c => P(8, c)), frameRate: 8, repeat: 0 },
  { key: 'player-gbreak', atlas: 'player', frames: [0, 1, 2, 3, 4, 5].map(c => P(9, c)), frameRate: 10, repeat: 0 },
  { key: 'player-gbreak-kneel', atlas: 'player', frames: [P(9, 5)], frameRate: 1, repeat: 0 },
  { key: 'player-gbreak-recoil', atlas: 'player', frames: [P(9, 0), P(9, 1), P(9, 2), P(9, 3)], frameRate: 12, repeat: 0 },

  // ---- tutorial boss (Gemini art: horned helmet + shield, tools/build_boss_gemini.py) ----
  // rows: 0 idle 1 walk 2 overhead(ready,raise,strike,strike,recover,idle)
  //       3 kick(ready,knee,knee,kick,retract,idle) 4 big(crouch,pullback,recover,thrust,recover,idle)
  //       5 extra[oh-mid, stagger1, stagger2, stuck, -, -]
  { key: 'boss-idle', atlas: 'boss', frames: [0, 1, 2, 3, 4, 5].map(c => B(0, c)), frameRate: 5, repeat: -1 },
  { key: 'boss-walk', atlas: 'boss', frames: [0, 1, 2, 3, 4, 5].map(c => B(1, c)), frameRate: 9, repeat: -1 },
  { key: 'boss-overhead-raise', atlas: 'boss', frames: [B(2, 0), B(2, 1)], frameRate: 9, repeat: 0 },
  { key: 'boss-overhead-mid', atlas: 'boss', frames: [B(5, 0)], frameRate: 1, repeat: 0 }, // mid-descent freeze frame (blade rotated up)
  { key: 'boss-overhead-stuck', atlas: 'boss', frames: [B(5, 3)], frameRate: 1, repeat: 0 }, // blade tip rotated to ground
  { key: 'boss-overhead-pull', atlas: 'boss', frames: [B(2, 4)], frameRate: 1, repeat: 0 },
  { key: 'boss-sweep-windup', atlas: 'boss', frames: [B(3, 0), B(3, 1), B(3, 2)], frameRate: 9, repeat: 0 }, // front-kick knee raise
  { key: 'boss-sweep-active', atlas: 'boss', frames: [B(3, 3)], frameRate: 12, repeat: 0 }, // kick extended (waist height)
  { key: 'boss-sweep-follow', atlas: 'boss', frames: [B(3, 4)], frameRate: 1, repeat: 0 },
  { key: 'boss-big-crouch', atlas: 'boss', frames: [B(4, 0)], frameRate: 1, repeat: 0 },
  { key: 'boss-big-leap', atlas: 'boss', frames: [B(4, 3)], frameRate: 9, repeat: 0 }, // lunge thrust
  { key: 'boss-big-descend', atlas: 'boss', frames: [B(4, 3)], frameRate: 1, repeat: 0 },
  { key: 'boss-big-land', atlas: 'boss', frames: [B(4, 4)], frameRate: 1, repeat: 0 },
  { key: 'boss-stagger', atlas: 'boss', frames: [B(5, 1), B(5, 2)], frameRate: 8, repeat: 0 },

  // ---- boss1 (Gemini halberd sheets, tools/build_boss1_gemini.py) ----
  // rows(9 cols): 0 idle 1 walk(bob) 2 thrust 3 overhead 4 sweep 5 combo(big 9f)
  //               6 throw 7 aerial 8 extra[stagger, down, gearup, projectile, charged-hold]
  { key: 'boss1-idle', atlas: 'boss1', frames: [0, 1, 2, 3].map(c => B1(0, c)), frameRate: 5, repeat: -1 },
  { key: 'boss1-walk', atlas: 'boss1', frames: [0, 1, 2, 3].map(c => B1(1, c)), frameRate: 8, repeat: -1 },
  { key: 'boss1-thrust1', atlas: 'boss1', frames: [B1(2, 3)], frameRate: 12, repeat: 0 },
  { key: 'boss1-combo', atlas: 'boss1', frames: [B1(5, 6), B1(5, 7)], frameRate: 12, repeat: 0 },
  { key: 'boss1-charged', atlas: 'boss1', frames: [B1(3, 3), B1(3, 4)], frameRate: 12, repeat: 0 },
  { key: 'boss1-overhead', atlas: 'boss1', frames: [B1(3, 3), B1(3, 4)], frameRate: 12, repeat: 0 },
  { key: 'boss1-sweep', atlas: 'boss1', frames: [B1(4, 2)], frameRate: 12, repeat: 0 },
  { key: 'boss1-throw', atlas: 'boss1', frames: [B1(6, 3)], frameRate: 12, repeat: 0 },
  { key: 'boss1-aerial-rise', atlas: 'boss1', frames: [B1(7, 1)], frameRate: 10, repeat: 0 },
  { key: 'boss1-aerial-fall', atlas: 'boss1', frames: [B1(7, 2)], frameRate: 10, repeat: 0 },
  { key: 'boss1-aerial-land', atlas: 'boss1', frames: [B1(7, 3), B1(7, 4)], frameRate: 8, repeat: 0 },
  { key: 'boss1-gearup', atlas: 'boss1', frames: [B1(8, 2)], frameRate: 1, repeat: 0 },

  // ---- effects ----
  { key: 'fx-spark', atlas: 'effects', frames: [0, 1, 2, 3].map(c => F(0, c)), frameRate: 16, repeat: 0 },
  { key: 'fx-guard-impact', atlas: 'effects', frames: [0, 1, 2, 3].map(c => F(1, c)), frameRate: 16, repeat: 0 },
  { key: 'fx-dust', atlas: 'effects', frames: [0, 1, 2, 3].map(c => F(2, c)), frameRate: 13, repeat: 0 },
  { key: 'fx-dust-small', atlas: 'effects', frames: [0, 1, 2, 3].map(c => F(3, c)), frameRate: 13, repeat: 0 },
  { key: 'fx-counter-spark', atlas: 'effects', frames: [0, 1, 2, 3].map(c => F(4, c)), frameRate: 16, repeat: 0 },
  { key: 'fx-boss-overhead', atlas: 'boss-fx', frames: [0, 1, 2, 3].map(c => F(0, c)), frameRate: 16, repeat: 0 },
  { key: 'fx-boss-sweep', atlas: 'boss-fx', frames: [0, 1, 2, 3].map(c => F(1, c)), frameRate: 16, repeat: 0 },
  { key: 'fx-boss-big', atlas: 'boss-fx', frames: [0, 1, 2, 3].map(c => F(2, c)), frameRate: 14, repeat: 0 },
  { key: 'fx-boss1-thrust', atlas: 'boss1-fx', frames: [0, 1, 2, 3].map(c => F(0, c)), frameRate: 16, repeat: 0 },
  { key: 'fx-boss1-overhead', atlas: 'boss1-fx', frames: [0, 1, 2, 3].map(c => F(1, c)), frameRate: 16, repeat: 0 },
  { key: 'fx-boss1-sweep', atlas: 'boss1-fx', frames: [0, 1, 2, 3].map(c => F(2, c)), frameRate: 16, repeat: 0 },
  // ---- 攻撃フェーズ別（BossStates が使う名前） ----
  { key: 'boss-overhead-swing', atlas: 'boss', frames: [B(2, 2)], frameRate: 1, repeat: 0 },
  { key: 'boss-sweep', atlas: 'boss', frames: [B(3, 3), B(3, 4)], frameRate: 12, repeat: 0 },
  { key: 'boss-big-windup', atlas: 'boss', frames: [B(4, 0), B(4, 1)], frameRate: 9, repeat: 0 },
  { key: 'boss-big', atlas: 'boss', frames: [B(4, 3), B(4, 4)], frameRate: 10, repeat: 0 },
  { key: 'boss1-thrust1-windup', atlas: 'boss1', frames: [B1(2, 0), B1(2, 1), B1(2, 2)], frameRate: 9, repeat: 0 },
  { key: 'boss1-thrust1-recovery', atlas: 'boss1', frames: [B1(2, 4), B1(2, 5)], frameRate: 8, repeat: 0 },
  { key: 'boss1-combo-windup', atlas: 'boss1', frames: [B1(5, 0), B1(5, 1), B1(5, 2)], frameRate: 9, repeat: 0 },
  { key: 'boss1-combo-thrust', atlas: 'boss1', frames: [B1(5, 3)], frameRate: 1, repeat: 0 },
  { key: 'boss1-combo-raise', atlas: 'boss1', frames: [B1(5, 4), B1(5, 5)], frameRate: 9, repeat: 0 },
  { key: 'boss1-combo-recovery', atlas: 'boss1', frames: [B1(5, 8)], frameRate: 1, repeat: 0 },
  { key: 'boss1-charged-windup', atlas: 'boss1', frames: [B1(3, 1), B1(8, 4)], frameRate: 5, repeat: 0 },
  { key: 'boss1-charged-recovery', atlas: 'boss1', frames: [B1(3, 5)], frameRate: 1, repeat: 0 },
  { key: 'boss1-combo-overhead-windup', atlas: 'boss1', frames: [B1(3, 0), B1(3, 1)], frameRate: 9, repeat: 0 },
  { key: 'boss1-combo-overhead-mid', atlas: 'boss1', frames: [B1(3, 3)], frameRate: 1, repeat: 0 },
  { key: 'boss1-combo-overhead', atlas: 'boss1', frames: [B1(4, 2)], frameRate: 12, repeat: 0 },
  { key: 'boss1-combo-overhead-recovery', atlas: 'boss1', frames: [B1(4, 3), B1(4, 5)], frameRate: 9, repeat: 0 },
  { key: 'boss1-overhead-windup', atlas: 'boss1', frames: [B1(3, 0), B1(3, 1), B1(3, 2)], frameRate: 9, repeat: 0 },
  { key: 'boss1-overhead-recovery', atlas: 'boss1', frames: [B1(3, 5)], frameRate: 1, repeat: 0 },
  { key: 'boss1-sweep-windup', atlas: 'boss1', frames: [B1(4, 0), B1(4, 1)], frameRate: 9, repeat: 0 },
  // sweep recovery skips f5 (index4): its return crosses the front and reads as a second sweep
  { key: 'boss1-sweep-recovery', atlas: 'boss1', frames: [B1(4, 3), B1(4, 5)], frameRate: 9, repeat: 0 },
  { key: 'boss1-throw-windup', atlas: 'boss1', frames: [B1(6, 0), B1(6, 1), B1(6, 2)], frameRate: 9, repeat: 0 },
  { key: 'boss1-throw-recovery', atlas: 'boss1', frames: [B1(6, 4), B1(6, 5)], frameRate: 7, repeat: 0 },
  { key: 'boss1-aerial-windup', atlas: 'boss1', frames: [B1(7, 0)], frameRate: 1, repeat: 0 },
  { key: 'boss1-stagger', atlas: 'boss1', frames: [B1(8, 0)], frameRate: 1, repeat: 0 },
  { key: 'boss1-down', atlas: 'boss1', frames: [B1(8, 1)], frameRate: 1, repeat: 0 },
  { key: 'fx-slash', atlas: 'effects', frames: [0, 1, 2, 3].map(c => F(3, c)), frameRate: 16, repeat: 0 },
  { key: 'fx-counter', atlas: 'effects', frames: [0, 1, 2, 3].map(c => F(4, c)), frameRate: 16, repeat: 0 },
];

// Create all animations on a Phaser scene's AnimationManager.
export function createAnimations(scene) {
  for (const a of ANIMATIONS) {
    if (scene.anims.exists(a.key)) continue;
    scene.anims.create({
      key: a.key,
      frames: a.frames.map(frame => ({ key: a.atlas, frame })),
      frameRate: a.frameRate,
      repeat: a.repeat,
    });
  }
}
