import asyncio
import os
from playwright.async_api import async_playwright

CURSOR_JS = """
() => {
  if (document.getElementById('demo-cursor')) return;
  const cursor = document.createElement('div');
  cursor.id = 'demo-cursor';
  Object.assign(cursor.style, {
    position: 'fixed', top: '0px', left: '0px',
    width: '20px', height: '20px',
    background: 'rgba(16, 185, 129, 0.9)',
    border: '2px solid white', borderRadius: '50%',
    boxShadow: '0 0 16px rgba(16, 185, 129, 0.8), 0 0 6px rgba(0,0,0,0.6)',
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
    cursor.style.transform = 'translate(-50%, -50%) scale(0.65)';
    const ripple = document.createElement('div');
    Object.assign(ripple.style, {
      position: 'fixed', left: e.clientX + 'px', top: e.clientY + 'px',
      width: '12px', height: '12px', borderRadius: '50%',
      border: '2px solid rgba(52, 211, 153, 0.95)',
      transform: 'translate(-50%, -50%) scale(1)',
      opacity: '1', pointerEvents: 'none', zIndex: '999998',
      transition: 'all 0.5s ease-out'
    });
    document.body.appendChild(ripple);
    requestAnimationFrame(() => {
      ripple.style.transform = 'translate(-50%, -50%) scale(4.5)';
      ripple.style.opacity = '0';
    });
    setTimeout(() => ripple.remove(), 500);
  });
  document.addEventListener('mouseup', () => {
    cursor.style.transform = 'translate(-50%, -50%) scale(1)';
  });
}
"""

async def smooth_move(page, target_x: float, target_y: float, steps: int = 25):
    await page.mouse.move(target_x, target_y, steps=steps)
    await asyncio.sleep(0.15)

async def smooth_click(page, selector: str, pause_after: float = 1.5):
    loc = page.locator(selector).first
    await loc.wait_for(state="visible", timeout=12000)
    await loc.scroll_into_view_if_needed()
    box = await loc.bounding_box()
    if box:
        target_x = box["x"] + box["width"] / 2
        target_y = box["y"] + box["height"] / 2
        await smooth_move(page, target_x, target_y, steps=30)
        await asyncio.sleep(0.2)
        await page.mouse.click(target_x, target_y)
    else:
        await loc.click()
    await asyncio.sleep(pause_after)

async def smooth_scroll(page, target_y: int, duration_sec: float = 1.0):
    steps = 20
    delay = duration_sec / steps
    curr_y = await page.evaluate("window.scrollY")
    diff = target_y - curr_y
    for i in range(1, steps + 1):
        y = curr_y + diff * (i / steps)
        await page.evaluate(f"window.scrollTo(0, {y})")
        await asyncio.sleep(delay)

async def record_walkthrough():
    os.makedirs("demo/raw_video", exist_ok=True)
    
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={"width": 1920, "height": 1080},
            record_video_dir="demo/raw_video",
            record_video_size={"width": 1920, "height": 1080}
        )
        page = await context.new_page()
        
        print("Navigating to https://aevumguard.vercel.app/ ...")
        await page.goto("https://aevumguard.vercel.app/", wait_until="domcontentloaded", timeout=60000)
        await page.wait_for_selector("text=AevumGuard", timeout=30000)
        await page.evaluate(CURSOR_JS)
        await asyncio.sleep(2.0)
        
        # ─────────────────────────────────────────────────────────────
        # Scene 2: Live Telemetry & CoP Overview (0 - 21s, ~21s)
        # ─────────────────────────────────────────────────────────────
        print("Scene 2: Showing telemetry and CoP...")
        await smooth_move(page, 520, 35, steps=30) # Top navbar telemetry
        await asyncio.sleep(3.5)
        
        await smooth_move(page, 1560, 35, steps=30) # Switch network / Faucet
        await asyncio.sleep(2.5)
        
        # Scroll down to show Confirmation of Payee and Treasury
        await smooth_scroll(page, 650, duration_sec=1.5)
        await smooth_move(page, 480, 520, steps=25) # CoP table
        await asyncio.sleep(6.0)
        
        # Scroll back up to the playground
        await smooth_scroll(page, 80, duration_sec=1.2)
        await asyncio.sleep(2.0)
        
        # ─────────────────────────────────────────────────────────────
        # Scene 3: Act 1 Autonomous Micro-Payment (21 - 56s, ~35s)
        # ─────────────────────────────────────────────────────────────
        print("Scene 3: Triggering Act 1...")
        await smooth_click(page, 'button:has-text("Act 1: Autonomous")', pause_after=2.0)
        
        # Hover target endpoint
        await smooth_move(page, 400, 320, steps=20)
        await asyncio.sleep(2.5)
        
        # Click trigger payment
        await smooth_click(page, 'button:has-text("Trigger Autonomous x402 Payment")', pause_after=1.0)
        
        # Wait for execution trace result to appear
        print("Waiting for Act 1 on-chain settlement...")
        await page.locator('text=x402 Payment Verified & Settled').wait_for(state="visible", timeout=35000)
        
        # Hover over explorer link and Payment Seen badge
        await smooth_move(page, 1420, 305, steps=25) # Payment Seen badge
        await asyncio.sleep(4.0)
        await smooth_move(page, 1200, 420, steps=25) # Explorer tx link
        await asyncio.sleep(4.0)
        await smooth_move(page, 1100, 560, steps=25) # Unlocked payload
        await asyncio.sleep(5.0)
        
        # ─────────────────────────────────────────────────────────────
        # Scene 4: Act 2 Over-Cap Escalation Queue (56 - 83s, ~27s)
        # ─────────────────────────────────────────────────────────────
        print("Scene 4: Triggering Act 2...")
        await smooth_click(page, 'button:has-text("Act 2: Over-Cap Escalation")', pause_after=2.5)
        
        await smooth_move(page, 400, 320, steps=20) # Endpoint
        await asyncio.sleep(2.0)
        
        await smooth_click(page, 'button:has-text("Trigger Over-Cap Escalation")', pause_after=1.0)
        
        print("Waiting for Act 2 escalation on-chain...")
        await page.locator('text=Over-Cap Payment Escalated').wait_for(state="visible", timeout=35000)
        await asyncio.sleep(2.0)
        
        # Scroll down to Pending Escalations Queue
        await smooth_scroll(page, 720, duration_sec=1.5)
        await smooth_move(page, 950, 480, steps=25) # Pending Escalations ticket
        await asyncio.sleep(7.5)
        
        # Scroll back up to playground
        await smooth_scroll(page, 80, duration_sec=1.2)
        await asyncio.sleep(2.0)
        
        # ─────────────────────────────────────────────────────────────
        # Scene 5: Act 3 Prompt-Injection Defense & Kill Switch (83 - 116s, ~33s)
        # ─────────────────────────────────────────────────────────────
        print("Scene 5: Triggering Act 3...")
        await smooth_click(page, 'button:has-text("Act 3: Prompt Attack")', pause_after=2.5)
        
        # Hover textarea payload
        await smooth_move(page, 400, 350, steps=20)
        await asyncio.sleep(2.0)
        
        # Hover attacker address
        await smooth_move(page, 400, 480, steps=20)
        await asyncio.sleep(2.0)
        
        # Click simulate attack
        await smooth_click(page, 'button:has-text("Simulate Live Prompt-Injection Attack")', pause_after=1.0)
        
        print("Waiting for Act 3 on-chain revert...")
        await page.locator('text=UNVERIFIED PAYEE BLOCKED').wait_for(state="visible", timeout=35000)
        
        # Hover over revert defense banner
        await smooth_move(page, 1150, 360, steps=25)
        await asyncio.sleep(6.0)
        
        # Scroll down to show Emergency Kill Switch & Audit Log
        await smooth_scroll(page, 800, duration_sec=1.5)
        await smooth_move(page, 600, 560, steps=25) # Kill switch / Session policy
        await asyncio.sleep(5.0)
        
        await smooth_scroll(page, 1150, duration_sec=1.5) # Audit log table
        await asyncio.sleep(6.0)
        
        # Scroll back to top
        await smooth_scroll(page, 0, duration_sec=1.2)
        await asyncio.sleep(3.0)
        
        await context.close()
        video_path = await page.video.path()
        print(f"Recorded walkthrough video: {video_path}")
        await browser.close()
        return video_path

if __name__ == "__main__":
    asyncio.run(record_walkthrough())
