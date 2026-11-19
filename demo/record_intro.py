import asyncio
import os
from playwright.async_api import async_playwright

async def record_intro():
    os.makedirs("demo/raw_video", exist_ok=True)
    intro_html_path = os.path.abspath("demo/intro.html").replace("\\", "/")
    
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={"width": 1920, "height": 1080},
            record_video_dir="demo/raw_video",
            record_video_size={"width": 1920, "height": 1080}
        )
        page = await context.new_page()
        
        await page.goto(f"file:///{intro_html_path}")
        await asyncio.sleep(8.5)
        
        await page.evaluate("window.setSlide(2)")
        await asyncio.sleep(9.5)
        
        await page.evaluate("window.setSlide(3)")
        await asyncio.sleep(9.5)
        
        await context.close()
        video_path = await page.video.path()
        print(f"Recorded intro video: {video_path}")
        await browser.close()
        return video_path

if __name__ == "__main__":
    asyncio.run(record_intro())
