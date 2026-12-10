#!/usr/bin/env python3
"""Capture guard arc (scene 3 hold + impact, scene 4 break) and dust moments."""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "verify-fx")
os.makedirs(OUT, exist_ok=True)
PORT = 8940
server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=ROOT,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
results = {"console": [], "shots": []}
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.path.expanduser("~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome"), args=["--no-sandbox"])
        page = b.new_page(viewport={"width": 1100, "height": 700})
        page.on("console", lambda m: results["console"].append(f"{m.type}: {m.text}"))
        page.on("pageerror", lambda e: results["console"].append(f"pageerror: {e}"))
        page.goto(f"http://localhost:{PORT}/index.html")
        page.wait_for_function("() => window.__game && __game.scene.isActive('TutorialScene')")
        page.wait_for_timeout(600)

        def shot(name):
            st = page.evaluate("""() => {
              const s = __game.scene.getScene('TutorialScene');
              return { phase: s.phase, pstate: s.player.state.currentName, guard: s.player.guard.active, dur: s.player.guardDurability, hp: s.player.hp };
            }""")
            page.screenshot(path=os.path.join(OUT, name + ".png"))
            results["shots"].append({"name": name, "state": st})

        # scene 3: guard success
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s.startTutorial(); s.setupScene(2); }")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.mode==='tut' && s.sceneIdx===2 && s.phase==='wait'; }", timeout=30000)
        page.wait_for_timeout(250)
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s._tutPress = 'guard'; }")
        page.wait_for_timeout(150)
        shot("g1-guard-hold")
        page.wait_for_timeout(250)
        shot("g2-guard-impact")
        page.wait_for_timeout(400)
        shot("g3-guard-after")

        # scene 4: guard break (guard again)
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s.setupScene(3); }")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.mode==='tut' && s.sceneIdx===3 && s.phase==='wait'; }", timeout=30000)
        page.wait_for_timeout(250)
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s._tutPress = 'guard'; }")
        page.wait_for_timeout(200)
        shot("g4-break-guard")
        page.wait_for_timeout(500)
        shot("g5-break-recoil")
        page.wait_for_timeout(900)
        shot("g6-break-punish")

        # dust: step + jump with tight capture right after press
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s.setupScene(0); }")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.mode==='tut' && s.sceneIdx===0 && s.phase==='wait'; }", timeout=30000)
        page.wait_for_timeout(200)
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s._tutPress = 'step'; }")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.player.state.currentName==='step'; }", timeout=10000)
        shot("d3-step-dust")
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s.setupScene(1); }")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.mode==='tut' && s.sceneIdx===1 && s.phase==='wait'; }", timeout=30000)
        page.wait_for_timeout(200)
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s._tutPress = 'jump'; }")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.player.state.currentName==='jump'; }", timeout=10000)
        shot("d4-jump-dust")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.player.grounded && s.player.state.currentName==='idle'; }", timeout=10000)
        shot("d5-land-dust")
        b.close()
finally:
    server.terminate()
json.dump(results, open(os.path.join(OUT, "guard-dust-results.json"), "w"), indent=1)
errs = [c for c in results["console"] if "pageerror" in c or c.startswith("error")]
print("errors:", errs)
for s in results["shots"]:
    print(s)
