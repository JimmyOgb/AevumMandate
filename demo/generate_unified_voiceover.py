import asyncio
import json
import os
import subprocess
import edge_tts

VOICE = "en-US-ChristopherNeural"
OUT_DIR = os.path.join("demo", "audio_v2")
os.makedirs(OUT_DIR, exist_ok=True)

PART1_SEGMENTS = [
    (
        "p1_s1",
        0.0,
        12.0,
        "AI agents can execute payments, but raw keys can drain treasuries. One poisoned five-hundred-tUSD8 invoice can wipe out an unprotected corporate wallet.",
    ),
    (
        "p1_s2",
        12.0,
        26.0,
        "Meet AevumMandate on QDay Aevum, Chain ID 44005: human vault custody, scoped session keys, ERC-8004 payee checks, and HTTP 402 settlement.",
    ),
    (
        "p1_s3",
        26.0,
        44.0,
        "Versus raw wallets: a one-tUSD8 per-tx cap, rolling 24-hour limits, ERC-8004 payee verification, and a one-click kill switch, backed by fourteen Foundry tests and zero-wallet Judge Mode.",
    ),
    (
        "p1_s4",
        44.0,
        60.0,
        "Four steps: fund and mandate, verify payees on-chain, settle valid requests or block attacks, and revoke any session instantly. Let's see it run live on QDay Aevum Testnet.",
    ),
]

PART2_SEGMENTS = [
    (
        "p2_s1",
        "Here is the live deployment on QDay Aevum Testnet. The telemetry card pulls real-time tUSD8 liquidity and remaining 24-hour allowance directly from the vault contract. After reviewing the guardrails and four-step flow, we click Try Live Demo, No Wallet.",
    ),
    (
        "p2_s2",
        "Inside Judge Mode, no browser wallet is needed. First, we trigger Pay Valid B2B Invoice for zero point zero five tUSD8. The agent parses the invoice, verifies the ERC-8004 payee, checks the mandate, and settles on-chain with a clickable QDay explorer receipt.",
    ),
    (
        "p2_s3",
        "Next, we trigger the HTTP 402 API request for zero point one zero tUSD8. It intercepts the 402 Payment Required challenge, settles on-chain, and unlocks the MarketBrief payload.",
    ),
    (
        "p2_s4",
        "Now let's test adversarial defense. We simulate a prompt-injection attack attempting to exfiltrate five hundred tUSD8 to an unverified address. The vault reverts on-chain and displays a clean, human-readable UNVERIFIED_PAYEE error, with zero funds moved.",
    ),
    (
        "p2_s5",
        "Scrolling to Owner Controls, clicking an action without a wallet shows a clean inline banner, alongside the red Emergency Revoke Session kill switch.",
    ),
    (
        "p2_s6",
        "Finally, on the Proof route, judges can independently verify live RPC health, current block height, API readiness, deployed contract links, and recent on-chain PaymentExecuted events. AevumMandate: scoped on-chain mandates for autonomous AI payments on QDay Aevum.",
    ),
]


def get_duration(path: str) -> float:
    res = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            path,
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    return float(res.stdout.strip())


async def synth(name: str, text: str) -> tuple[str, float]:
    mp3_path = os.path.join(OUT_DIR, f"{name}.mp3")
    comm = edge_tts.Communicate(text, VOICE, rate="+4%")
    await comm.save(mp3_path)
    dur = get_duration(mp3_path)
    return mp3_path, dur


async def main():
    meta = {"part1": [], "part2": []}
    print("=== Synthesizing Part 1 ===")
    for name, start, end, text in PART1_SEGMENTS:
        path, dur = await synth(name, text)
        slot = end - start
        print(f"  {name}: {dur:.2f}s (slot {slot:.2f}s)")
        meta["part1"].append({"name": name, "path": path, "start": start, "end": end, "dur": dur})

    print("=== Synthesizing Part 2 ===")
    for name, text in PART2_SEGMENTS:
        path, dur = await synth(name, text)
        print(f"  {name}: {dur:.2f}s")
        meta["part2"].append({"name": name, "path": path, "dur": dur})

    # Build Part 1 unified 60.0s audio track using adelay + amix
    inputs = []
    filters = []
    for i, item in enumerate(meta["part1"]):
        inputs.extend(["-i", item["path"]])
        delay_ms = int(item["start"] * 1000)
        filters.append(f"[{i}:a]adelay={delay_ms}|{delay_ms},apad[a{i}]")

    mix_inputs = "".join(f"[a{i}]" for i in range(len(meta["part1"])))
    filters.append(
        f"{mix_inputs}amix=inputs={len(meta['part1'])}:duration=longest:normalize=0,atrim=0:60.0,loudnorm=I=-16:TP=-1.5:LRA=11[out]"
    )
    p1_audio = os.path.join(OUT_DIR, "part1_voiceover.wav")
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            *inputs,
            "-filter_complex",
            ";".join(filters),
            "-map",
            "[out]",
            "-ar",
            "48000",
            "-ac",
            "2",
            p1_audio,
        ],
        check=True,
    )
    print(f"Part 1 audio written: {p1_audio} ({get_duration(p1_audio):.2f}s)")

    with open(os.path.join(OUT_DIR, "timing.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)


if __name__ == "__main__":
    asyncio.run(main())
