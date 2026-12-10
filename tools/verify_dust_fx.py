#!/usr/bin/env python3
"""Capture small dust placement: scene1 step launch, scene2 jump takeoff/landing."""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "verify-fx")
os.makedirs(OUT, exist_ok=True)
PORT = 8933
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

        def burst(prefix, n=6, gap=50):
            for i in range(n):
                st = page.evaluate("""() => {
                  const s = __game.scene.getScene('TutorialScene');
                  return { phase: s.phase, pstate: s.player.state.currentName, px: Math.round(s.player.x), grounded: s.player.grounded };
                }""")
                name = f"{prefix}{i}-{st['pstate']}"
                page.screenshot(path=os.path.join(OUT, name + ".png"))
                results["shots"].append({"name": name, "state": st})
                page.wait_for_timeout(gap)

        # scene 1: step
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s.startTutorial(); s.setupScene(0); }")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.mode==='tut' && s.sceneIdx===0 && s.phase==='wait'; }", timeout=30000)
        page.wait_for_timeout(250)
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s._tutPress = 'step'; }")
        burst("d1-step-")

        # scene 2: jump
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s.setupScene(1); }")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.mode==='tut' && s.sceneIdx===1 && s.phase==='wait'; }", timeout=30000)
        page.wait_for_timeout(250)
        page.evaluate("() => { const s = __game.scene.getScene('TutorialScene'); s._tutPress = 'jump'; }")
        burst("d2-jump-", n=10, gap=70)
        b.close()
finally:
    server.terminate()
json.dump(results, open(os.path.join(OUT, "dust-results.json"), "w"), indent=1)
errs = [c for c in results["console"] if "pageerror" in c or c.startswith("error")]
print("errors:", errs)
for s in results["shots"]:
    print(s)
