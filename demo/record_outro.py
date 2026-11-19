import asyncio
import os
from playwright.async_api import async_playwright

async def record_outro():
    os.makedirs("demo/raw_video", exist_ok=True)
    outro_html_path = os.path.abspath("demo/outro.html").replace("\\", "/")
    
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={"width": 1920, "height": 1080},
            record_video_dir="demo/raw_video",
            record_video_size={"width": 1920, "height": 1080}
        )
        page = await context.new_page()
        
        await page.goto(f"file:///{outro_html_path}")
        await asyncio.sleep(18.0)
        
        await context.close()
        video_path = await page.video.path()
        print(f"Recorded outro video: {video_path}")
        await browser.close()
        return video_path

if __name__ == "__main__":
    asyncio.run(record_outro())
