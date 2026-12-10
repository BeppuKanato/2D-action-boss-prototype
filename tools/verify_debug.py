#!/usr/bin/env python3
"""Motion debug mode verification: open/close, character/motion switching,
frame stepping, hitbox/flip toggles, gameplay resume. Captures screenshots."""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "verify-debug")
os.makedirs(OUT, exist_ok=True)
PORT = 8932

server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=ROOT,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
results = {"console": [], "checks": {}}
fails = []

def check(name, cond, detail=""):
    results["checks"][name] = {"pass": bool(cond), "detail": str(detail)}
    print(f"{'PASS' if cond else 'FAIL'}: {name} {detail}")
    if not cond:
        fails.append(name)

def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name + ".png"))

def ev(page, js):
    return page.evaluate(js)

def wait(page, js, timeout=30000):
    page.wait_for_function(js, timeout=timeout)

def state(page):
    return ev(page, "() => window.__motionDebug ? __motionDebug.state() : null")

def click_game(page, gx, gy):
    rect = ev(page, "() => { const r = document.querySelector('canvas').getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height}; }")
    page.mouse.click(rect["x"] + gx / 960 * rect["w"], rect["y"] + gy / 540 * rect["h"])

try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.path.expanduser("~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome"), args=["--no-sandbox"])
        page = b.new_page(viewport={"width": 1100, "height": 700})
        page.on("console", lambda m: results["console"].append(f"{m.type}: {m.text}"))
        page.on("pageerror", lambda e: results["console"].append(f"pageerror: {e}"))
        page.goto(f"http://localhost:{PORT}/index.html")
        wait(page, "() => window.__game && __game.scene.isActive('TutorialScene')")
        page.wait_for_timeout(800)

        # 1) デバッグボタンで開く
        click_game(page, 960 - 184, 20)
        wait(page, "() => window.__motionDebug && __motionDebug.state().open")
        st = state(page)
        check("open-by-button", st and st["open"], st)
        check("tutorial-paused", ev(page, "() => __game.scene.isPaused('TutorialScene')"))
        check("default-char-boss", st["charKey"] == "boss", st["charKey"])
        check("boss-motions-enumerated", len(st["motionIds"]) >= 20, len(st["motionIds"]))
        page.wait_for_timeout(400)
        shot(page, "d1-boss-overhead")

        # 2) ボスの振り下ろし: 判定コマまで送る
        ev(page, "() => __motionDebug.selectMotion('seq:boss:overhead')")
        ev(page, "() => { for (let i = 0; i < 40 && !__motionDebug.state().hitActive; i++) __motionDebug.step(1); }")
        st = state(page)
        check("boss-overhead-hit-frame", st["hitActive"] and st["phase"] == "active", st)
        page.wait_for_timeout(200)
        shot(page, "d2-boss-overhead-hit")

        # 3) プレイヤー: カウンター接触コマ（火花）
        ev(page, "() => __motionDebug.selectCharacter('player')")
        ev(page, "() => __motionDebug.selectMotion('seq:player-counter')")
        ev(page, "() => { for (let i = 0; i < 10; i++) __motionDebug.step(1); }")
        st = state(page)
        check("player-counter-contact", st["animKey"] == "player-iaido" and st["frameIndex"] >= 3, st)
        page.wait_for_timeout(200)
        shot(page, "d3-player-counter")

        # 4) プレイヤー通常斬り＋判定トグル＋反転
        ev(page, "() => __motionDebug.selectMotion('seq:player-slash')")
        ev(page, "() => { __motionDebug.step(1); __motionDebug.step(1); __motionDebug.step(1); }")
        st = state(page)
        check("player-slash-hit-frame", st["frameIndex"] == 3, st)
        shot(page, "d4-player-slash")
        ev(page, "() => __motionDebug.setHitbox(false)")
        check("hitbox-off", state(page)["showHitbox"] is False)
        shot(page, "d5-player-slash-nohitbox")
        ev(page, "() => { __motionDebug.setHitbox(true); __motionDebug.setFlip(true); }")
        st = state(page)
        check("flip-on", st["flipped"] and st["facing"] == -1, st)
        shot(page, "d6-player-slash-flipped")
        ev(page, "() => __motionDebug.setFlip(false)")

        # 5) 冒険ボス1: 突きの判定帯と連続1
        ev(page, "() => __motionDebug.selectCharacter('boss1')")
        ev(page, "() => __motionDebug.selectMotion('seq:boss1:thrust1')")
        ev(page, "() => { for (let i = 0; i < 40 && !__motionDebug.state().hitActive; i++) __motionDebug.step(1); }")
        st = state(page)
        check("boss1-thrust-hit-frame", st["hitActive"], st)
        page.wait_for_timeout(200)
        shot(page, "d7-boss1-thrust")
        ev(page, "() => __motionDebug.selectMotion('seq:boss1:combo1')")
        st = state(page)
        check("boss1-combo-frames", st["totalFrames"] >= 8, st["totalFrames"])
        ev(page, "() => { for (let i = 0; i < 40 && !__motionDebug.state().hitActive; i++) __motionDebug.step(1); }")
        shot(page, "d8-boss1-combo")

        # 6) 再生・速度・コマ送り（キーボード）
        ev(page, "() => { __motionDebug.selectMotion('anim:boss1-walk'); __motionDebug.setSpeed(0.25); __motionDebug.setPlaying(true); }")
        t0 = state(page)["t"]
        page.wait_for_timeout(700)
        t1 = state(page)["t"]
        check("playback-advances", t1 != t0, (t0, t1))
        page.keyboard.press("Space")
        check("space-pauses", state(page)["playing"] is False)
        idx0 = state(page)["frameIndex"]
        page.keyboard.press("ArrowRight")
        idx1 = state(page)["frameIndex"]
        check("arrow-step", idx1 == (idx0 + 1) % state(page)["totalFrames"], (idx0, idx1))
        page.keyboard.press("ArrowLeft")
        check("arrow-step-back", state(page)["frameIndex"] == idx0)

        # 7) F2で閉じてゲーム再開
        page.keyboard.press("F2")
        wait(page, "() => !window.__motionDebug")
        check("closed-by-f2", True)
        check("tutorial-resumed", ev(page, "() => __game.scene.isActive('TutorialScene') && !__game.scene.isPaused('TutorialScene')"))
        ev(page, "() => __game.scene.getScene('TutorialScene').startTutorial()")
        wait(page, "() => { const s = __game.scene.getScene('TutorialScene'); return s.mode === 'tut' && s.phase === 'wait'; }")
        ev(page, "() => { const s = __game.scene.getScene('TutorialScene'); s._tutPress = s.staging().expected; }")
        wait(page, "() => __game.scene.getScene('TutorialScene').phase !== 'wait'")
        check("gameplay-resumes", True)
        shot(page, "d9-gameplay-resumed")

        # 8) 冒険ボス1場面からも開ける
        ev(page, "() => __game.scene.getScene('TutorialScene').scene.start('Boss1Scene')")
        wait(page, "() => __game.scene.isActive('Boss1Scene')")
        page.wait_for_timeout(500)
        page.keyboard.press("F2")
        wait(page, "() => window.__motionDebug && __motionDebug.state().open")
        st = state(page)
        check("boss1-scene-default-char", st["charKey"] == "boss1", st["charKey"])
        ev(page, "() => __motionDebug.selectMotion('seq:boss1:aerialPlunge')")
        ev(page, "() => { for (let i = 0; i < 40 && !__motionDebug.state().hitActive; i++) __motionDebug.step(1); }")
        st = state(page)
        check("boss1-aerial-land-frame", st["hitActive"], st)
        ev(page, "() => { const s = __motionDebug.scene; s.t = 0.9; s._render(0.9, true); }")  # 着地直前
        page.wait_for_timeout(200)
        shot(page, "d10-boss1-aerial")
        page.keyboard.press("Escape")
        wait(page, "() => !window.__motionDebug")
        check("boss1-scene-resumed", ev(page, "() => __game.scene.isActive('Boss1Scene') && !__game.scene.isPaused('Boss1Scene')"))
        wait(page, "() => __game.scene.getScene('Boss1Scene').mode === 'fight'", timeout=30000)
        check("boss1-fight-resumes", True)

        errors = [c for c in results["console"] if c.startswith("error") or c.startswith("pageerror")]
        check("no-console-errors", len(errors) == 0, errors[:5])

        b.close()
finally:
    server.terminate()

results["fails"] = fails
with open(os.path.join(OUT, "results.json"), "w") as f:
    json.dump(results, f, ensure_ascii=False, indent=1)
print("FAILS:", fails)
sys.exit(1 if fails else 0)
