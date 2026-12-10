#!/usr/bin/env python3
"""Targeted checks: scene4 punish damage/moment, kick hit vs jump-clear, scene1 stuck."""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "verify")
PORT = 8932
server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=ROOT,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = {}
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.path.expanduser("~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome"), args=["--no-sandbox"])
        page = b.new_page(viewport={"width": 1100, "height": 700})
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(f"http://localhost:{PORT}/index.html")
        page.wait_for_function("() => window.__game && __game.scene.isActive('TutorialScene')")
        page.wait_for_timeout(600)
        ev = lambda js: page.evaluate(js)
        # jump straight to scene 4 via tutorial flow: start, then force sceneIdx
        ev("() => { const s = __game.scene.getScene('TutorialScene'); s.startTutorial(); }")
        page.wait_for_timeout(820)
        ev("() => { const s = __game.scene.getScene('TutorialScene'); s.setupScene(3); }")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.sceneIdx===3 && s.phase==='wait'; }", timeout=30000)
        res['s4freeze'] = ev("() => { const s = __game.scene.getScene('TutorialScene'); return {hp: s.player.hp, dur: s.player.guardDurability}; }")
        page.screenshot(path=os.path.join(OUT, "x4-freeze.png"))
        ev("() => { const s = __game.scene.getScene('TutorialScene'); s._tutPress = 'guard'; }")
        # wait for punish landed: hp drops to 3
        page.wait_for_function("() => __game.scene.getScene('TutorialScene').player.hp === 3", timeout=30000)
        page.screenshot(path=os.path.join(OUT, "x4-punish.png"))
        res['s4punish'] = ev("() => { const s = __game.scene.getScene('TutorialScene'); return {hp: s.player.hp, dur: s.player.guardDurability, bossState: s.boss.stateName, bx: s.boss.x, px: s.player.x}; }")
        # mixed-phase kick checks: start mixed directly
        ev("() => { const s = __game.scene.getScene('TutorialScene'); s.startMixed(); }")
        page.wait_for_timeout(1500)
        # standing player in kick range -> expect hit
        ev("() => { const s = __game.scene.getScene('TutorialScene'); s.player.health.hp = 5; s.boss.brain.enabled = false; s.player.sprite.x = s.boss.x - 50; s.player.physics.x = s.boss.x - 50; s.boss.beginAttack('sweep', {}); }")
        page.wait_for_timeout(1400)
        page.screenshot(path=os.path.join(OUT, "x-kick-hit.png"))
        res['kickStand'] = ev("() => { const s = __game.scene.getScene('TutorialScene'); return {hp: s.player.hp}; }")
        # jumping player -> expect no hit (jump timed at kick active)
        ev("() => { const s = __game.scene.getScene('TutorialScene'); s.player.health.hp = 5; s.boss.cancelToIdle(); s.boss.brain.enabled = false; s.player.sprite.x = s.boss.x - 50; s.player.physics.x = s.boss.x - 50; }")
        page.wait_for_timeout(400)
        ev("() => { const s = __game.scene.getScene('TutorialScene'); s._y0 = s.player.sprite.y; s.boss.beginAttack('sweep', {}); }")
        res['samples'] = []
        for _ in range(14):
            res['samples'].append(ev("() => { const s = __game.scene.getScene('TutorialScene'); s.player.sprite.y = s._y0 - 50; s.player.physics.grounded = false; s.player.physics.vy = -1; return {h: Math.round(s.player.heightAboveGround), bs: s.boss.stateName, hp: s.player.hp}; }"))
            page.wait_for_timeout(60)
        page.screenshot(path=os.path.join(OUT, "x-kick-jump.png"))
        page.wait_for_timeout(450)
        res['kickJump'] = ev("() => { const s = __game.scene.getScene('TutorialScene'); return {hp: s.player.hp}; }")
        # serious placeholders visual
        ev("() => { const s = __game.scene.getScene('TutorialScene'); s.boss.takeDamage(9, false); }")
        page.wait_for_timeout(2500)
        page.screenshot(path=os.path.join(OUT, "x-serious.png"))
        res['serious'] = ev("() => { const s = __game.scene.getScene('TutorialScene'); return {serious: s.boss.serious, state: s.boss.stateName, attack: s.boss.attack?.id}; }")
        res['errors'] = errs
        b.close()
finally:
    server.terminate()
print(json.dumps(res, ensure_ascii=False, indent=1))
