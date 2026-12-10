#!/usr/bin/env python3
"""Phaser rebuild verification: drive scenes, capture screenshots + state."""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "verify")
os.makedirs(OUT, exist_ok=True)
PORT = 8931

server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=ROOT,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
results = {"console": [], "checks": {}}

def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name + ".png"))

def ev(page, js):
    return page.evaluate(js)

def wait(page, js, timeout=60000):
    page.wait_for_function(js, timeout=timeout)

try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.path.expanduser("~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome"), args=["--no-sandbox"])
        page = b.new_page(viewport={"width": 1100, "height": 700})
        page.on("console", lambda m: results["console"].append(f"{m.type}: {m.text}"))
        page.on("pageerror", lambda e: results["console"].append(f"pageerror: {e}"))
        page.goto(f"http://localhost:{PORT}/index.html")
        wait(page, "() => window.__game && __game.scene.isActive('TutorialScene')")
        page.wait_for_timeout(800)
        shot(page, "v00-title")
        ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); s.startTutorial(); }")

        for idx in range(5):
            # wait freeze
            wait(page, f"() => {{ const s = __game.scene.getScene('TutorialScene'); return s.mode==='tut' && s.sceneIdx==={idx} && s.phase==='wait'; }}")
            page.wait_for_timeout(350)
            shot(page, f"v{idx+1}-freeze")
            st = ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); return {expected: s.staging().expected, px: s.player.x, bx: s.boss.x, hp: s.player.hp, dur: s.player.guardDurability, bossState: s.boss.stateName}; }")
            results["checks"][f"scene{idx+1}-freeze"] = st
            ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); s._tutPress = s.staging().expected; }")
            page.wait_for_timeout(450)
            shot(page, f"v{idx+1}-action")
            # approach/opening: walk up and slash
            for _ in range(30):
                ph = ev(page, "() => __game.scene.getScene('TutorialScene').phase")
                if ph in ("approach", "opening"):
                    ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); s.player.input.keyboard.clear(); s.player.input.touch.clear(); }")
                    wait(page, "() => __game.scene.getScene('TutorialScene').player.stateName === 'idle'", timeout=30000)
                    ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); s.player.sprite.x = s.boss.x - 60; s.player.physics.x = s.boss.x - 60; s.player.physics.facing = 1; s.player.sprite.setFlipX(false); }")
                    page.wait_for_timeout(150)
                    shot(page, f"v{idx+1}-approach")
                    for _try in range(3):
                        page.keyboard.press("KeyZ")
                        page.wait_for_timeout(600)
                        if ev(page, "() => __game.scene.getScene('TutorialScene').phase") == "done":
                            break
                    shot(page, f"v{idx+1}-slash")
                    break
                if ph == "done":
                    break
                page.wait_for_timeout(200)
            wait(page, f"() => {{ const s = __game.scene.getScene('TutorialScene'); return s.sceneIdx!=={idx} || s.mode!=='tut'; }}", timeout=60000)
            st2 = ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); return {mode: s.mode, sceneIdx: s.sceneIdx, hp: s.player.hp, dur: s.player.guardDurability}; }")
            results["checks"][f"scene{idx+1}-done"] = st2
            shot(page, f"v{idx+1}-done")

        # mixed phase
        wait(page, "() => __game.scene.getScene('TutorialScene').mode === 'mixed'", timeout=20000)
        page.wait_for_timeout(600)
        shot(page, "v6-mixed-start")
        # counter whiff: press counter far from boss, then let boss hit
        ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); s.player.sprite.x = s.boss.x - 65; s.player.physics.x = s.boss.x - 65; }")
        page.wait_for_timeout(2500)
        shot(page, "v6-mixed-fight")
        # drive to serious: apply damage 9
        ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); s.boss.takeDamage(9, false); }")
        page.wait_for_timeout(1200)
        shot(page, "v6-serious")
        results["checks"]["serious"] = ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); return {serious: s.boss.serious, mode: s.mode}; }")
        # force defeat
        ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); s.player.health.hp = 1; s.player.takeHit({damage:1, guardCost:36, canCounter:true, attackerX: s.boss.x, attackerDir: -1}); }")
        page.wait_for_timeout(1500)
        shot(page, "v6-defeat")
        results["checks"]["defeat"] = ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); return {mode: s.mode, hp: s.player.hp}; }")

        # boss1
        ev(page, "() => { __game.scene.start('Boss1Scene'); }")
        wait(page, "() => __game.scene.isActive('Boss1Scene')")
        page.wait_for_timeout(2500)
        shot(page, "v7-boss1-start")
        results["checks"]["boss1"] = ev(page, "() => { const s = __game.scene.getScene('Boss1Scene'); return {bossHp: s.boss.hp ?? s.boss.health?.hp, mode: s.mode}; }")
        ev(page, "() => { const s = __game.scene.getScene('Boss1Scene'); const b = s.boss; if (b.takeDamage) { b.takeDamage(7,false); } }")
        page.wait_for_timeout(1500)
        shot(page, "v7-boss1-phase2")
        results["checks"]["boss1-phase2"] = ev(page, "() => { const s = __game.scene.getScene('Boss1Scene'); return {phase2: s.boss.phase2 ?? s.boss.serious, hp: s.boss.hp ?? s.boss.health?.hp}; }")
        ev(page, "() => { const s = __game.scene.getScene('Boss1Scene'); s.boss.takeDamage(7,false); }")
        page.wait_for_timeout(2500)
        shot(page, "v7-boss1-victory")
        results["checks"]["boss1-victory"] = ev(page, "() => { const s = __game.scene.getScene('Boss1Scene'); return {mode: s.mode, hp: s.boss.hp ?? s.boss.health?.hp}; }")
        b.close()
finally:
    server.terminate()

errs = [c for c in results["console"] if c.startswith("error") or c.startswith("pageerror")]
results["errors"] = errs
with open(os.path.join(OUT, "results.json"), "w") as f:
    json.dump(results, f, ensure_ascii=False, indent=1)
print(json.dumps(results["checks"], ensure_ascii=False, indent=1))
print("ERRORS:", errs[:10])
