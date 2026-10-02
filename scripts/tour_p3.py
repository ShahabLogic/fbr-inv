#!/usr/bin/env python3
"""P3 sweep visual verification: 19-24 in docs/shots."""
import os, sys, time
os.environ.setdefault("DISPLAY", ":99")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3000"
OUT = "/home/user/fbr-suite/docs/shots"
os.makedirs(OUT, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    pg = b.new_page(viewport={"width": 1500, "height": 950})
    errors = []
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append(str(e)))

    # login
    pg.goto(f"{BASE}/login", wait_until="networkidle")
    pg.locator('input[type="text"],input:not([type])').first.fill("admin")
    pg.locator('input[type="password"]').first.fill("admin")
    pg.locator('button[type="submit"]').first.click()
    pg.wait_for_url("**/dashboard", timeout=15000)
    pg.wait_for_load_state("networkidle")
    time.sleep(0.6)

    # 19: CmdK palette
    pg.keyboard.press("Control+k")
    time.sleep(0.5)
    pg.keyboard.type("inv")
    time.sleep(0.4)
    pg.screenshot(path=f"{OUT}/19-cmdk-palette.png")
    print("shot 19: palette open =", pg.locator('text=Jump to').count() + pg.locator('text=Type to').count() > 0)
    pg.keyboard.press("Escape"); time.sleep(0.3)

    # 20: invoices bulk selection
    pg.goto(f"{BASE}/invoices", wait_until="networkidle")
    time.sleep(0.8)
    boxes = pg.locator('tbody input[type="checkbox"]')
    n = boxes.count()
    print("row checkboxes:", n)
    if n >= 2:
        boxes.nth(0).click(); time.sleep(0.2)
        boxes.nth(1).click(); time.sleep(0.4)
    pg.screenshot(path=f"{OUT}/20-invoices-bulk-bar.png")

    # 21: public bare fbr_no status (no auth needed)
    pg.goto(f"{BASE}/p/invoice?fbr_no=0000000000", wait_until="networkidle")
    time.sleep(1.2)
    pg.screenshot(path=f"{OUT}/21-public-fbr-status.png")

    # 22: settings role templates
    pg.goto(f"{BASE}/settings", wait_until="networkidle")
    time.sleep(0.8)
    rt = pg.locator('button:has-text("Cashier")').first
    print("role template btn:", rt.count())
    if rt.count():
        rt.click(); time.sleep(0.3)
    pg.screenshot(path=f"{OUT}/22-settings-role-templates.png")

    # 23: FBR import POS defaults
    pg.goto(f"{BASE}/fbr", wait_until="networkidle")
    time.sleep(0.8)
    imp = pg.locator('button:has-text("Import POS defaults")').first
    print("import pos defaults btn:", imp.count())
    if imp.count():
        imp.click(); time.sleep(0.5)
    pg.screenshot(path=f"{OUT}/23-fbr-import-pos-defaults.png", full_page=True)

    # 24: invoice detail tax label
    pg.goto(f"{BASE}/invoices", wait_until="networkidle")
    time.sleep(0.8)
    link = pg.locator('table a[href*="/invoices/"]').first
    if link.count():
        link.click(); pg.wait_for_load_state("networkidle"); time.sleep(0.8)
        lab = pg.locator('text=/·.*GST/').first
        print("tax label found:", lab.count())
    pg.screenshot(path=f"{OUT}/24-invoice-item-tax-label.png", full_page=False)

    print("console errors:", len(errors))
    for e in errors[:6]:
        print("  !", e[:160])
    b.close()
print("TOUR DONE")
