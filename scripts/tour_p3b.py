#!/usr/bin/env python3
"""Re-shoot 22/23/24: correct tabs + row click."""
import os, time
os.environ.setdefault("DISPLAY", ":99")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3000"
OUT = "/home/user/fbr-suite/docs/shots"

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    pg = b.new_page(viewport={"width": 1500, "height": 950})
    pg.goto(f"{BASE}/login", wait_until="networkidle")
    pg.locator('input:not([type])').first.fill("admin")
    pg.locator('input[type="password"]').first.fill("admin")
    pg.locator('button[type="submit"]').first.click()
    pg.wait_for_url("**/dashboard", timeout=15000)
    pg.wait_for_load_state("networkidle"); time.sleep(0.5)

    # 22b: settings -> Team & Roles
    pg.goto(f"{BASE}/settings", wait_until="networkidle"); time.sleep(0.6)
    pg.locator('button:has-text("Team & Roles")').first.click(); time.sleep(0.5)
    n = pg.locator('button:has-text("Cashier")').count()
    print("template btns:", n)
    if n:
        pg.locator('button:has-text("Cashier")').first.click(); time.sleep(0.3)
    pg.screenshot(path=f"{OUT}/22-settings-role-templates.png")

    # 23b: fbr -> Settings sub-tab -> Import POS defaults
    pg.goto(f"{BASE}/fbr", wait_until="networkidle"); time.sleep(0.6)
    pg.locator('button:has-text("Settings")').first.click(); time.sleep(0.5)
    imp = pg.locator('button:has-text("Import POS defaults")')
    print("import btn:", imp.count())
    if imp.count():
        imp.click(); time.sleep(0.6)
    pg.screenshot(path=f"{OUT}/23-fbr-import-pos-defaults.png", full_page=True)

    # 24b: invoice detail print doc tax label
    pg.goto(f"{BASE}/invoices", wait_until="networkidle"); time.sleep(0.8)
    pg.locator('td:has-text("SINV-2026-00013")').first.click()
    pg.wait_for_url("**/invoices/**", timeout=10000)
    pg.wait_for_load_state("networkidle"); time.sleep(1.0)
    print("url:", pg.url)
    time.sleep(0.5)
    html = pg.content()
    import re
    pats = re.findall(r'(17th Schedule|Retail sale|3rd Schedule|Re-Reg|Exempt)[^<]{0,30}·[^<]{0,40}', html)
    print("tax label hits:", len(pats), pats[:3])
    pg.screenshot(path=f"{OUT}/24-invoice-item-tax-label.png", full_page=True)
    b.close()
print("DONE")
