#!/usr/bin/env python3
"""Targeted checks: scene4 punish, scene5 counter frames, whiff punish, boss1 thrust bands, rebind, gamepad labels."""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "verify")
PORT = 8941
server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=ROOT,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
R = {}
def ev(p, js): return p.evaluate(js)
def shot(p, n): p.screenshot(path=os.path.join(OUT, n + ".png"))

try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.path.expanduser("~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome"), args=["--no-sandbox"])
        p = b.new_page(viewport={"width": 1100, "height": 700})
        errs = []
        p.on("pageerror", lambda e: errs.append(str(e)[:300]))
        p.goto(f"http://localhost:{PORT}/index.html")
        p.wait_for_function("() => window.__game && __game.scene.isActive('TutorialScene')", timeout=60000)
        p.wait_for_timeout(700)
        S = "__game.scene.getScene('TutorialScene')"

        # --- scene4: break -> kneel -> punish -2, durability 35 ---
        ev(p, f"() => {{ const s={S}; s.setupScene(3); }}")
        p.wait_for_function(f"() => {S}.phase==='wait'", timeout=60000)
        ev(p, f"() => {{ const s={S}; s._tutPress='guard'; }}")
        p.wait_for_function(f"() => {S}.player.stateName==='kneel'", timeout=30000)
        shot(p, "w4-kneel")
        R["scene4-kneel"] = ev(p, f"() => {{ const s={S}; return {{hp:s.player.hp, dur:s.player.guardDurability, boss:s.boss.stateName}}; }}")
        p.wait_for_function(f"() => {S}.phase==='done'", timeout=30000)
        R["scene4-after-punish"] = ev(p, f"() => {{ const s={S}; return {{hp:s.player.hp, dur:s.player.guardDurability}}; }}")
        shot(p, "w4-after")

        # --- scene5: stance -> contact -> swing-through -3 ---
        ev(p, f"() => {{ const s={S}; s.setupScene(4); }}")
        p.wait_for_function(f"() => {S}.phase==='wait'", timeout=60000)
        ev(p, f"() => {{ const s={S}; s._tutPress='counter'; }}")
        p.wait_for_function(f"() => {S}.player.stateName==='stance'", timeout=30000)
        shot(p, "w5-stance")
        p.wait_for_function(f"() => {S}.player.stateName==='counter-slash'", timeout=30000)
        shot(p, "w5-contact")
        p.wait_for_function(f"() => {S}.boss.damageTaken>=3", timeout=30000)
        shot(p, "w5-swingthrough")
        R["scene5"] = ev(p, f"() => {{ const s={S}; return {{dmg:s.boss.damageTaken, hp:s.player.hp, dur:s.player.guardDurability}}; }}")

        # --- mixed: counter whiff punished ---
        ev(p, f"() => {{ const s={S}; s.startMixed(); }}")
        p.wait_for_timeout(600)
        ev(p, f"() => {{ const s={S}; s.player.sprite.x=s.boss.x-65; s.player.physics.x=s.boss.x-65; s.player.physics.facing=1; s.boss.beginAttack('overhead'); }}")
        p.wait_for_timeout(120)
        p.keyboard.press("KeyC")  # too early: stance window ends before impact
        p.wait_for_timeout(1600)
        R["whiff"] = ev(p, f"() => {{ const s={S}; return {{hp:s.player.hp, pstate:s.player.stateName}}; }}")
        shot(p, "w6-whiff")

        # --- key rebind ---
        R["rebind"] = ev(p, f"() => {{ const s={S}; const c=s.player.input.config; c.assignKb('slash','KeyJ'); const lab=s.player.input.labelFor('slash'); const saved=localStorage.getItem('bossProtoKeymap'); c.reset(); return {{label:lab, saved:!!saved, afterReset:s.player.input.labelFor('slash')}}; }}")

        # --- fake gamepad labels ---
        R["gamepad"] = ev(p, f"""() => {{
          const s={S};
          const mk=(mapping,pressed)=>({{id:'ELECOM fake', mapping, connected:true, axes:[0,0,0,0], buttons:Array.from({{length:16}},(_,i)=>({{pressed:i===pressed, value:i===pressed?1:0}}))}});
          navigator.getGamepads = () => [mk('standard', 0)];
          s.player.input.gamepad.poll();
          const std = s.player.input.gamepad.labelFor('jump', true);
          navigator.getGamepads = () => [mk('', 0)];
          s.player.input.gamepad.poll();
          const nonstd = s.player.input.gamepad.labelFor('jump', true);
          const status = s.player.input.gamepad.statusText();
          return {{std, nonstd, status}};
        }}""")

        # --- boss1 thrust bands ---
        ev(p, "() => { __game.scene.start('Boss1Scene'); }")
        p.wait_for_function("() => __game.scene.isActive('Boss1Scene')", timeout=30000)
        B = "__game.scene.getScene('Boss1Scene')"
        p.wait_for_function(f"() => {B}.mode==='fight'", timeout=30000)
        ev(p, f"() => {{ const s={B}; s.boss.brain.enabled=false; }}")
        # pocket: player 20px in front -> thrust1 misses
        ev(p, f"() => {{ const s={B}; s.player.sprite.x=s.boss.x-20; s.player.physics.x=s.boss.x-20; s.boss.beginAttack('thrust1'); }}")
        p.wait_for_timeout(3500)
        R["boss1-pocket"] = ev(p, f"() => {{ const s={B}; return {{hp:s.player.hp}}; }}")
        shot(p, "w7-pocket")
        # in band: 60px -> hit
        p.wait_for_function(f"() => {B}.boss.stateName==='idle'", timeout=30000)
        ev(p, f"() => {{ const s={B}; s.player.sprite.x=s.boss.x-60; s.player.physics.x=s.boss.x-60; s.boss.cancelToIdle(); s.boss.beginAttack('thrust1'); }}")
        p.wait_for_timeout(3500)
        R["boss1-band"] = ev(p, f"() => {{ const s={B}; return {{hp:s.player.hp}}; }}")
        # thrust2 reach from 120px
        p.wait_for_function(f"() => {B}.boss.stateName==='idle'", timeout=30000)
        ev(p, f"() => {{ const s={B}; s.player.sprite.x=s.boss.x-120; s.player.physics.x=s.boss.x-120; s.boss.cancelToIdle(); s.boss.beginAttack('thrust2'); }}")
        p.wait_for_timeout(3500)
        R["boss1-thrust2"] = ev(p, f"() => {{ const s={B}; return {{hp:s.player.hp}}; }}")
        shot(p, "w7-thrust2")
        R["pageerrors"] = errs
        b.close()
finally:
    server.terminate()
print(json.dumps(R, ensure_ascii=False, indent=1))
with open(os.path.join(OUT, "results2.json"), "w") as f:
    json.dump(R, f, ensure_ascii=False, indent=1)
