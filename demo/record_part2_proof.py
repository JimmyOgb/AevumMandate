import asyncio
import os
import time
from playwright.async_api import async_playwright

APP_URL = "https://aevummandate.vercel.app"
RAW_DIR = os.path.join("demo", "raw_video_proof")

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


async def smooth_scroll(page, total_px: int, steps: int = 20, delay: float = 0.05):
    step_px = total_px / steps
    for _ in range(steps):
        await page.evaluate(f"window.scrollBy(0, {step_px})")
        await asyncio.sleep(delay)


async def main():
    os.makedirs(RAW_DIR, exist_ok=True)
    for f in os.listdir(RAW_DIR):
        if f.endswith(".webm"):
            os.remove(os.path.join(RAW_DIR, f))

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={"width": 1280, "height": 720},
            record_video_dir=RAW_DIR,
            record_video_size={"width": 1280, "height": 720},
        )
        page = await context.new_page()
        await page.goto(f"{APP_URL}/proof", wait_until="domcontentloaded")
        await page.locator('text=Wallet-Free On-Chain Verifier').wait_for(state="visible", timeout=20000)
        await page.evaluate(CURSOR_JS)
        t0 = time.monotonic()

        # Hold on RPC health & block height
        await asyncio.sleep(4.5)
        await page.mouse.move(320, 320, steps=20)
        await asyncio.sleep(2.5)
        # Scroll to deployed contracts & recent PaymentExecuted events
        await smooth_scroll(page, 460, steps=22, delay=0.05)
        await asyncio.sleep(6.5)

        # Show 3.5s closing card
        await page.evaluate(CLOSING_CARD_JS)
        await asyncio.sleep(4.5)

        print(f"[PROOF DONE] elapsed={time.monotonic() - t0:.2f}s", flush=True)
        video_path = await page.video.path()
        await context.close()
        await browser.close()
        print(f"[VIDEO] {video_path}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
