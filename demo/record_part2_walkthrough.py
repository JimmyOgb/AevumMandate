import argparse
import asyncio
import json
import os
import time
from playwright.async_api import async_playwright

APP_URL = "https://aevummandate.vercel.app"
RAW_DIR = os.path.join("demo", "raw_video_v2")
MARKERS_PATH = os.path.join("demo", "audio_v2", "part2_markers.json")

CURSOR_JS = """
() => {
  if (document.getElementById('demo-cursor')) return;
  const cursor = document.createElement('div');
  cursor.id = 'demo-cursor';
  Object.assign(cursor.style, {
    position: 'fixed', top: '40px', left: '40px',
    width: '20px', height: '20px',
    background: 'rgba(16, 185, 129, 0.9)',
    border: '2px solid #ffffff', borderRadius: '50%',
    boxShadow: '0 0 14px rgba(16, 185, 129, 0.7)',
    pointerEvents: 'none', zIndex: '999999',
    transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
    transform: 'translate(-50%, -50%)'
  });
  document.body.appendChild(cursor);

  document.addEventListener('mousemove', e => {
    cursor.style.left = e.clientX + 'px';
    cursor.style.top = e.clientY + 'px';
  });
  document.addEventListener('mousedown', e => {
    cursor.style.transform = 'translate(-50%, -50%) scale(0.7)';
    const ripple = document.createElement('div');
    Object.assign(ripple.style, {
      position: 'fixed', left: e.clientX + 'px', top: e.clientY + 'px',
      width: '10px', height: '10px', borderRadius: '50%',
      border: '2px solid rgba(16, 185, 129, 0.95)',
      transform: 'translate(-50%, -50%) scale(1)',
      opacity: '1', pointerEvents: 'none', zIndex: '999998',
      transition: 'all 0.45s ease-out'
    });
    document.body.appendChild(ripple);
    requestAnimationFrame(() => {
      ripple.style.transform = 'translate(-50%, -50%) scale(4.2)';
      ripple.style.opacity = '0';
    });
    setTimeout(() => ripple.remove(), 450);
  });
  document.addEventListener('mouseup', () => {
    cursor.style.transform = 'translate(-50%, -50%) scale(1)';
  });
}
"""

CLOSING_CARD_JS = """
() => {
  const overlay = document.createElement('div');
  overlay.id = 'demo-closing-card';
  Object.assign(overlay.style, {
    position: 'fixed', inset: '0',
    background: 'radial-gradient(circle at 50% 40%, rgba(16, 185, 129, 0.14), #080c14 70%)',
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center',
    zIndex: '999990', opacity: '0',
    transition: 'opacity 0.6s ease',
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
    color: '#f8fafc', textAlign: 'center', padding: '40px'
  });
  overlay.innerHTML = `
    <div style="font-family: monospace; font-size: 16px; color: #34d399; letter-spacing: 3px; margin-bottom: 14px;">
      QDAY AEVUM TESTNET · CHAIN ID 44005
    </div>
    <div style="font-size: 56px; font-weight: 800; letter-spacing: -1.5px; margin-bottom: 14px;">
      AevumMandate
    </div>
    <div style="font-size: 20px; color: #94a3b8; margin-bottom: 32px;">
      Scoped On-Chain Payment Mandates for Autonomous AI Agents
    </div>
    <div style="display: flex; gap: 18px; font-family: monospace; font-size: 16px;">
      <span style="padding: 10px 20px; border-radius: 10px; background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.4); color: #34d399;">
        aevummandate.vercel.app
      </span>
      <span style="padding: 10px 20px; border-radius: 10px; background: rgba(15,23,42,0.9); border: 1px solid #334155; color: #cbd5e1;">
        github.com/JimmyOgb/AevumMandate
      </span>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => { overlay.style.opacity = '1'; });
}
"""


async def smooth_scroll(page, total_px: int, steps: int = 24, delay: float = 0.04):
    step_px = total_px / steps
    for _ in range(steps):
        await page.evaluate(f"window.scrollBy(0, {step_px})")
        await asyncio.sleep(delay)


async def smooth_hover(page, selector: str, pause_after: float = 0.8):
    loc = page.locator(selector).first
    await loc.wait_for(state="visible", timeout=15000)
    await loc.scroll_into_view_if_needed()
    box = await loc.bounding_box()
    if box:
        tx = box["x"] + box["width"] / 2
        ty = box["y"] + box["height"] / 2
        await page.mouse.move(tx, ty, steps=25)
    await asyncio.sleep(pause_after)


async def smooth_click(page, selector: str, pause_after: float = 1.5):
    loc = page.locator(selector).first
    await loc.wait_for(state="visible", timeout=15000)
    await loc.scroll_into_view_if_needed()
    box = await loc.bounding_box()
    if box:
        tx = box["x"] + box["width"] / 2
        ty = box["y"] + box["height"] / 2
        await page.mouse.move(tx, ty, steps=25)
        await asyncio.sleep(0.25)
        await page.mouse.click(tx, ty)
    else:
        await loc.click()
    await asyncio.sleep(pause_after)


async def run_walkthrough(dry_run: bool):
    os.makedirs(RAW_DIR, exist_ok=True)
    for f in os.listdir(RAW_DIR):
        if f.endswith(".webm"):
            os.remove(os.path.join(RAW_DIR, f))
    os.makedirs(os.path.dirname(MARKERS_PATH), exist_ok=True)
    markers = {}

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={"width": 1280, "height": 720},
            record_video_dir=RAW_DIR,
            record_video_size={"width": 1280, "height": 720},
        )
        page = await context.new_page()
        t0 = time.monotonic()

        def mark(name: str):
            elapsed = round(time.monotonic() - t0, 2)
            markers[name] = elapsed
            print(f"[MARK] {name}: {elapsed:.2f}s", flush=True)

        # ── Scene 1: Route / (Overview & Live Telemetry, ~19s) ──
        await page.goto(f"{APP_URL}/", wait_until="domcontentloaded")
        await page.locator('a[href="/app"]').first.wait_for(state="visible", timeout=20000)
        await page.evaluate(CURSOR_JS)
        mark("p2_s1")
        await asyncio.sleep(3.5)
        await smooth_scroll(page, 500, steps=20, delay=0.04)
        await asyncio.sleep(3.0)
        await smooth_scroll(page, 460, steps=20, delay=0.04)
        await asyncio.sleep(2.5)
        await page.evaluate("window.scrollTo({ top: 0, behavior: 'smooth' })")
        await asyncio.sleep(1.2)
        await smooth_click(page, 'a[href="/app"]', pause_after=1.5)
        await page.wait_for_url("**/app", timeout=15000)
        await page.evaluate(CURSOR_JS)

        while time.monotonic() - t0 < markers["p2_s1"] + 18.2:
            await asyncio.sleep(0.2)

        # ── Scene 2: /app Happy Path 1 — Valid B2B Invoice (0.05 tUSD8) ──
        mark("p2_s2")
        await smooth_hover(page, 'text=Judge Mode: No Wallet Required', pause_after=1.2)
        await smooth_hover(page, 'text=Vault tUSD8 Balance', pause_after=1.2)

        if dry_run:
            await smooth_hover(page, 'button:has-text("Pay Valid B2B Invoice")', pause_after=2.5)
        else:
            await smooth_click(page, 'button:has-text("Pay Valid B2B Invoice")', pause_after=0.8)
            await page.locator('text=B2B Invoice Settled').wait_for(state="visible", timeout=60000)
            await asyncio.sleep(4.5)

        while time.monotonic() - t0 < markers["p2_s2"] + 21.5:
            await asyncio.sleep(0.2)

        # ── Scene 3: /app Happy Path 2 — HTTP 402 (x402) API Request (0.10 tUSD8) ──
        mark("p2_s3")
        await smooth_click(page, 'button:has-text("2. HTTP 402 (x402) API")', pause_after=1.0)
        if dry_run:
            await smooth_hover(page, 'button:has-text("Pay HTTP 402")', pause_after=2.5)
        else:
            await smooth_click(page, 'button:has-text("Pay HTTP 402")', pause_after=0.8)
            await page.locator('text=HTTP 402 Verified & Settled').wait_for(state="visible", timeout=60000)
            await asyncio.sleep(4.0)

        while time.monotonic() - t0 < markers["p2_s3"] + 15.8:
            await asyncio.sleep(0.2)

        # ── Scene 4: /app Adversarial Defense — Prompt-Injection Attack (500 tUSD8 -> Reverts) ──
        mark("p2_s4")
        await smooth_click(page, 'button:has-text("3. Prompt-Injection Attack")', pause_after=1.0)
        if dry_run:
            await smooth_hover(page, 'button:has-text("Simulate Prompt-Injection Attack")', pause_after=2.5)
        else:
            await smooth_click(page, 'button:has-text("Simulate Prompt-Injection Attack")', pause_after=0.8)
            await page.locator('text=Blocked On-Chain').wait_for(state="visible", timeout=45000)
            await asyncio.sleep(4.5)

        while time.monotonic() - t0 < markers["p2_s4"] + 18.8:
            await asyncio.sleep(0.2)

        # ── Scene 5: /app Owner Controls & Kill Switch ──
        mark("p2_s5")
        await smooth_hover(page, 'text=Owner Controls', pause_after=0.8)
        await smooth_click(page, 'button:has-text("Emergency Revoke Session")', pause_after=2.0)
        await smooth_hover(page, '[role="status"]', pause_after=2.0)

        while time.monotonic() - t0 < markers["p2_s5"] + 9.8:
            await asyncio.sleep(0.2)

        # ── Scene 6: /proof & Closing Card ──
        mark("p2_s6")
        await page.evaluate("window.scrollTo({ top: 0, behavior: 'smooth' })")
        await asyncio.sleep(0.8)
        await smooth_click(page, 'a[href="/proof"]', pause_after=2.0)
        await page.wait_for_url("**/proof", timeout=15000)
        await page.evaluate(CURSOR_JS)
        await asyncio.sleep(2.0)
        await smooth_scroll(page, 440, steps=18, delay=0.05)
        await asyncio.sleep(4.5)

        # Crisp 3.5s closing card
        await page.evaluate(CLOSING_CARD_JS)
        await asyncio.sleep(3.5)

        while time.monotonic() - t0 < markers["p2_s6"] + 19.2:
            await asyncio.sleep(0.2)

        total_dur = round(time.monotonic() - t0, 2)
        markers["total_duration"] = total_dur
        print(f"[DONE] Total Part 2 duration: {total_dur:.2f}s (dry_run={dry_run})", flush=True)

        with open(MARKERS_PATH, "w", encoding="utf-8") as f:
            json.dump(markers, f, indent=2)

        video_path = await page.video.path()
        await context.close()
        await browser.close()
        print(f"[VIDEO] Saved raw webm: {video_path}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="Read-only dry run without spending tUSD8")
    args = parser.parse_args()
    asyncio.run(run_walkthrough(dry_run=args.dry_run))
