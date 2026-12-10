#!/usr/bin/env python3
"""Verify halberd boss1: phase1/2 attacks, throw projectile, aerial plunge,
guard-break punish, victory, death retry. Captures screenshots for inspection."""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "verify-boss1-halberd")
os.makedirs(OUT, exist_ok=True)
PORT = 8933

server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=ROOT,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
results = {"console": [], "checks": {}}

def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name + ".png"))

def ev(page, js):
    return page.evaluate(js)

def wait(page, js, timeout=30000):
    page.wait_for_function(js, timeout=timeout)

SETUP = """() => {
  const s = __game.scene.getScene('Boss1Scene');
  s.startBoss1();
  s.boss.brain.enabled = false;
  return {bx: s.boss.x, px: s.player.x, bhp: s.boss.hp, php: s.player.hp};
}"""

def place(page, dist):
    ev(page, f"""() => {{
      const s = __game.scene.getScene('Boss1Scene');
      s.player.sprite.x = s.boss.x - {dist}; s.player.physics.x = s.boss.x - {dist};
      s.player.physics.vx = 0; s.player.physics.facing = 1; s.player.sprite.setFlipX(false);
      s.boss.facing = -1;
    }}""")

def atk(page, aid):
    ev(page, f"() => {{ const s = __game.scene.getScene('Boss1Scene'); s.boss.beginAttack('{aid}'); }}")

def state(page):
    return ev(page, """() => {
      const s = __game.scene.getScene('Boss1Scene');
      return {php: s.player.hp, bhp: s.boss.hp, dur: Math.round(s.player.guardDurability),
              bossState: s.boss.stateName, pState: s.player.stateName, phase2: s.boss.phase2,
              bx: Math.round(s.boss.x), px: Math.round(s.player.x), projs: s.boss.projectiles.length,
              mode: s.mode, airY: Math.round(s.boss.airY)};
    }""")

def wait_idle(page):
    wait(page, "() => { const s = __game.scene.getScene('Boss1Scene'); return s.boss.stateName === 'idle'; }", timeout=20000)
    page.wait_for_timeout(150)

def reset_player(page):
    ev(page, """() => {
      const s = __game.scene.getScene('Boss1Scene');
      s.player.health.hp = 5; s.player.health.iframes = 0;
      s.player.guard.durability = 100;
      s.player.physics.vx = 0; s.player.physics.vy = 0;
      s.boss.setX(640); s.boss.setAirY(0); s.boss.facing = -1; s.boss.vx = 0;
      for (const p of s.boss.projectiles) if (p.spr) p.spr.destroy();
      s.boss.projectiles = [];
      if (s.player.stateName !== 'idle') s.player.state.change('idle');
    }""")
    page.wait_for_timeout(120)

try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.path.expanduser("~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome"), args=["--no-sandbox"])
        page = b.new_page(viewport={"width": 1100, "height": 700})
        page.on("console", lambda m: results["console"].append(f"{m.type}: {m.text}"))
        page.on("pageerror", lambda e: results["console"].append(f"pageerror: {e}"))
        page.goto(f"http://localhost:{PORT}/index.html")
        wait(page, "() => window.__game && __game.scene.isActive('TutorialScene')")
        ev(page, "() => { __game.scene.start('Boss1Scene'); }")
        wait(page, "() => __game.scene.isActive('Boss1Scene')")
        page.wait_for_timeout(500)
        results["checks"]["setup"] = ev(page, SETUP)
        page.wait_for_timeout(300)
        shot(page, "b00-start")

        # 1. thrust1 pocket (40px: inside dead zone -> miss)
        reset_player(page); place(page, 40); atk(page, 'thrust1')
        page.wait_for_timeout(700); shot(page, "b01-thrust-active")
        wait_idle(page)
        results["checks"]["thrust-pocket"] = state(page)

        # 2. thrust1 in-band (80px -> hit)
        reset_player(page); place(page, 80); atk(page, 'thrust1')
        wait_idle(page)
        results["checks"]["thrust-hit"] = state(page)

        # 3. overhead hit at impact (79px)
        reset_player(page); place(page, 79); atk(page, 'overhead')
        page.wait_for_timeout(800); shot(page, "b02-overhead-active")
        wait_idle(page)
        results["checks"]["overhead-hit"] = state(page)

        # 4. overhead miss far (150px)
        reset_player(page); place(page, 150); atk(page, 'overhead')
        wait_idle(page)
        results["checks"]["overhead-miss"] = state(page)

        # 5. sweep standing hit (60px)
        reset_player(page); place(page, 60); atk(page, 'sweep')
        page.wait_for_timeout(650); shot(page, "b03-sweep-active")
        wait_idle(page)
        results["checks"]["sweep-hit"] = state(page)

        # 6. sweep jump-over (jump timed to active window)
        reset_player(page); place(page, 60); atk(page, 'sweep')
        wait(page, "() => __game.scene.getScene('Boss1Scene').boss.segT >= 0.32")
        page.keyboard.down("ArrowUp")
        page.wait_for_timeout(300); shot(page, "b04-sweep-jump")
        page.keyboard.up("ArrowUp")
        wait_idle(page)
        results["checks"]["sweep-jump"] = state(page)

        # 7. phase2 trigger
        ev(page, "() => { const s = __game.scene.getScene('Boss1Scene'); s.boss.takeDamage(7, false); }")
        page.wait_for_timeout(1600)
        shot(page, "b05-phase2")
        results["checks"]["phase2"] = state(page)

        # 8. combo1: thrust hit then slam (player repositioned into slam zone, iframes cleared)
        reset_player(page); place(page, 70); atk(page, 'combo1')
        wait(page, "() => __game.scene.getScene('Boss1Scene').boss.segIndex === 1")
        shot(page, "b06-combo-thrust")
        ev(page, """() => {
          const s = __game.scene.getScene('Boss1Scene');
          s.player.health.iframes = 0; s.player.physics.vx = 0;
          s.player.sprite.x = s.boss.x - 81; s.player.physics.x = s.boss.x - 81;
        }""")
        page.wait_for_timeout(600); shot(page, "b07-combo-slam")
        wait_idle(page)
        results["checks"]["combo1"] = state(page)

        # 9. combo1 counter on thrust (press C just before active 0.58)
        reset_player(page); place(page, 70)
        bhp0 = state(page)["bhp"]
        atk(page, 'combo1')
        wait(page, "() => __game.scene.getScene('Boss1Scene').boss.segT >= 0.42")
        page.keyboard.press("KeyC")
        page.wait_for_timeout(600); shot(page, "b08-combo-counter")
        wait_idle(page)
        st = state(page); st["bhpBefore"] = bhp0
        results["checks"]["combo-counter"] = st

        # 10. charged overhead: no hit at 1.2s, hit by 1.8s
        reset_player(page); place(page, 79); atk(page, 'chargedOverhead')
        page.wait_for_timeout(1200)
        mid = state(page)
        page.wait_for_timeout(700); shot(page, "b09-charged-active")
        wait_idle(page)
        st = state(page); st["phpAt1.2s"] = mid["php"]
        results["checks"]["charged"] = st

        # 11. overhead combo: down segment no-hit, sweep hits
        reset_player(page); place(page, 60); atk(page, 'overheadCombo')
        page.wait_for_timeout(580)
        mid = state(page); shot(page, "b10-ohcombo-mid")
        wait_idle(page)
        st = state(page); st["phpDuringDown"] = mid["php"]
        results["checks"]["ohcombo"] = st

        # 12. spear throw: standing hit from far
        reset_player(page); place(page, 260); atk(page, 'spearThrow')
        page.wait_for_timeout(950); shot(page, "b11-throw-flight")
        wait_idle(page)
        results["checks"]["throw-hit"] = state(page)

        # 13. spear throw guard
        reset_player(page); place(page, 260); atk(page, 'spearThrow')
        page.keyboard.down("KeyX")
        wait(page, "() => { const s = __game.scene.getScene('Boss1Scene'); return s.boss.projectiles.length === 0 && s.boss.stateName === 'idle'; }", timeout=20000)
        shot(page, "b12-throw-guard")
        page.keyboard.up("KeyX")
        wait_idle(page)
        results["checks"]["throw-guard"] = state(page)

        # 14. spear throw counter (deflect: boss hp unchanged)
        reset_player(page); place(page, 260)
        bhp0 = state(page)["bhp"]
        atk(page, 'spearThrow')
        wait(page, "() => { const s = __game.scene.getScene('Boss1Scene'); return s.boss.projectiles.length > 0 && (s.boss.projectiles[0].x - s.player.x) < 95; }")
        page.keyboard.press("KeyC")
        page.wait_for_timeout(500); shot(page, "b13-throw-counter")
        wait_idle(page)
        st = state(page); st["bhpBefore"] = bhp0
        results["checks"]["throw-counter"] = st

        # 15. spear throw jump-over
        reset_player(page); place(page, 260); atk(page, 'spearThrow')
        wait(page, "() => { const s = __game.scene.getScene('Boss1Scene'); return s.boss.projectiles.length > 0 && (s.boss.projectiles[0].x - s.player.x) < 130; }")
        page.keyboard.down("ArrowUp")
        page.wait_for_timeout(400)
        page.keyboard.up("ArrowUp")
        wait_idle(page)
        results["checks"]["throw-jump"] = state(page)

        # 16. aerial plunge: standing hit, boss lands at player
        reset_player(page); place(page, 180)
        px0 = state(page)["px"]
        atk(page, 'aerialPlunge')
        page.wait_for_timeout(650); shot(page, "b14-aerial-fall")
        page.wait_for_timeout(400); shot(page, "b15-aerial-land")
        wait_idle(page)
        st = state(page); st["pxAtLeap"] = px0
        results["checks"]["aerial-hit"] = st

        # 17. aerial plunge: step away after leap -> miss
        reset_player(page); place(page, 180); atk(page, 'aerialPlunge')
        wait(page, "() => __game.scene.getScene('Boss1Scene').boss.airY > 50")
        page.keyboard.down("ArrowLeft"); page.keyboard.press("ShiftLeft")
        page.wait_for_timeout(300)
        page.keyboard.up("ArrowLeft")
        wait_idle(page)
        results["checks"]["aerial-dodge"] = state(page)

        # 18. aerial plunge counter at landing (boss -3)
        reset_player(page); place(page, 180)
        bhp0 = state(page)["bhp"]
        atk(page, 'aerialPlunge')
        wait(page, "() => { const s = __game.scene.getScene('Boss1Scene'); return s.boss.leapVy > 0 && s.boss.airY < 45; }")
        page.keyboard.press("KeyC")
        page.wait_for_timeout(600); shot(page, "b16-aerial-counter")
        wait_idle(page)
        st = state(page); st["bhpBefore"] = bhp0
        results["checks"]["aerial-counter"] = st

        # 19. guard break -> punish (-2)
        reset_player(page); place(page, 79)
        ev(page, "() => { const s = __game.scene.getScene('Boss1Scene'); s.player.guard.durability = 15; }")
        atk(page, 'overhead')
        page.keyboard.down("KeyX")
        wait(page, "() => __game.scene.getScene('Boss1Scene').player.hp <= 3", timeout=20000)
        shot(page, "b17-punish")
        page.keyboard.up("KeyX")
        wait_idle(page)
        results["checks"]["punish"] = state(page)

        # 20. boss size consistency: standing frame heights across anims
        sizes = ev(page, """() => {
          const s = __game.scene.getScene('Boss1Scene');
          const out = {};
          for (const [name, frame] of [['idle',0],['thrust-f4',2*9+3],['combo-f4',5*9+3],['combo-f9',5*9+8],['overhead-f5',3*9+4]]) {
            s.boss.sprite.setFrame(frame);
            const f = s.boss.sprite.frame;
            out[name] = {w: f.width, h: f.height};
          }
          return out;
        }""")
        results["checks"]["frame-sizes"] = sizes

        # 21. victory
        ev(page, "() => { const s = __game.scene.getScene('Boss1Scene'); s.boss.takeDamage(99, false); }")
        page.wait_for_timeout(2200)
        shot(page, "b18-victory")
        results["checks"]["victory"] = state(page)

        # 22. death -> retry
        ev(page, SETUP)
        page.wait_for_timeout(300)
        ev(page, "() => { const s = __game.scene.getScene('Boss1Scene'); s.player.health.hp = 1; s.player.health.iframes = 0; s.player.physics.vx = 0; s.player.takeHit({damage:1, guardCost:30, canCounter:true, attackerX: s.boss.x, attackerDir: -1}); }")
        page.wait_for_timeout(1200)
        shot(page, "b19-defeat")
        results["checks"]["defeat"] = state(page)
        ev(page, "() => { const s = __game.scene.getScene('Boss1Scene'); s.startBoss1(); }")
        page.wait_for_timeout(600)
        results["checks"]["retry"] = state(page)

        b.close()
finally:
    server.terminate()

errs = [c for c in results["console"] if c.startswith("error") or c.startswith("pageerror")]
results["errors"] = errs
with open(os.path.join(OUT, "results.json"), "w") as f:
    json.dump(results, f, ensure_ascii=False, indent=1)
print(json.dumps(results["checks"], ensure_ascii=False, indent=1))
print("ERRORS:", errs[:10])
