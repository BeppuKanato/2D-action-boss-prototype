#!/usr/bin/env python3
"""Capture the counter contact moment (scene 5) to inspect the new spark."""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "verify-fx")
os.makedirs(OUT, exist_ok=True)
PORT = 8932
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
        # jump straight to scene 5 (counter) via tutorial flow helpers if present
        page.evaluate("""() => {
          const s = __game.scene.getScene('TutorialScene');
          s.startTutorial();
          s.setupScene(4);
        }""")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.mode==='tut' && s.sceneIdx===4 && s.phase==='wait'; }", timeout=30000)
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "c1-freeze.png"))
        # press counter (C key default), then capture tightly around contact
        page.keyboard.press("c")
        page.wait_for_function("() => { const s = __game.scene.getScene('TutorialScene'); return s.player.state.currentName==='counter-slash'; }", timeout=10000)
        for i in range(5):
            state = page.evaluate("""() => {
              const s = __game.scene.getScene('TutorialScene');
              const p = s.player;
              return { phase: s.phase, pstate: p.state.currentName, bossHp: s.boss ? (s.boss.hp ?? s.boss.health?.hp) : null };
            }""")
            name = f"c{i+2}-contact-{state['pstate']}"
            page.screenshot(path=os.path.join(OUT, name + ".png"))
            results["shots"].append({"name": name, "state": state})
            page.wait_for_timeout(45)
        # wait for scene completion
        page.wait_for_timeout(1500)
        page.screenshot(path=os.path.join(OUT, "c9-after.png"))
        final = page.evaluate("""() => {
          const s = __game.scene.getScene('TutorialScene');
          return { mode: s.mode, sceneIdx: s.sceneIdx, bossHp: s.boss ? (s.boss.hp ?? s.boss.health?.hp) : null };
        }""")
        results["final"] = final
        b.close()
finally:
    server.terminate()
json.dump(results, open(os.path.join(OUT, "counter-results.json"), "w"), indent=1)
print(json.dumps(results, indent=1))
