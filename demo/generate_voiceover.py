import asyncio
import edge_tts
import subprocess
import os

VOICE = "en-NG-AbeoNeural"
RATE = "+5%"

SCENES = {
    "scene1_intro": (
        "In the emerging agentic economy, autonomous AI agents need to pay for compute, data, and API services on demand. "
        "The HTTP 402 Payment Required protocol is the future of machine-to-machine micropayments. "
        "But today, enterprises face an existential bottleneck: you cannot hand an AI agent unrestricted access to your treasury. "
        "A single hallucination, rogue loop, or adversarial prompt injection can drain your hot wallet in seconds."
    ),
    "scene2_overview": (
        "Meet AevumGuard: the on-chain spending firewall and autonomous treasury guard built natively for QDay Aevum Testnet. "
        "Live on Chain 44005, AevumGuard wraps agent spending in strict cryptographic guardrails: "
        "Confirmation of Payee registry, ephemeral scoped session keys, rolling 24-hour spending caps, and human-in-the-loop escalation."
    ),
    "scene3_act1": (
        "Let's see it in action with Act 1: Autonomous Micro-Payment. "
        "Our AI agent requests market intelligence from MarketBrief, priced at zero point five zero tUSD8. "
        "The API challenges with an HTTP 402 containing a unique request hash. "
        "AevumGuard intercepts the challenge, verifies the merchant is on the Confirmation of Payee whitelist, and executes a legacy transaction on Aevum Testnet. "
        "Notice the real-time two-stage finality: from Payment Seen to Payment Final, backed by Aevum's BFT consensus. The intelligence is unlocked autonomously."
    ),
    "scene4_act2": (
        "Next, Act 2: Over-Cap Escalation. "
        "The agent now requests a high-value deep security audit priced at five tUSD8. "
        "Because this exceeds the agent's one tUSD8 per-transaction limit, the vault refuses to pay blindly. "
        "Instead, it automatically routes the request into an on-chain escalation queue. "
        "As the vault owner, I see the pending ticket in the governance queue with the exact merchant and amount, ready for one-click approval."
    ),
    "scene5_act3": (
        "Now, the true test in Act 3: Live Prompt-Injection Defense. "
        "A malicious user attempts to hijack the agent with a prompt override, ordering it to transfer fifty tUSD8 to an attacker address. "
        "The agent attempts execution, but AevumGuard catches the call on-chain. "
        "Because the attacker is not in the Confirmation of Payee registry, the transaction immediately reverts with UnverifiedPayee. "
        "The attack is blocked, the incident is logged in the audit trail, and with our emergency kill switch, the compromised session key can be revoked in one click."
    ),
    "scene6_outro": (
        "AevumGuard is production-ready today with a five-line SDK, fourteen passing Foundry unit and fuzz tests, and full legacy transaction compatibility. "
        "Empowering autonomous AI agents with unshakeable on-chain guardrails on QDay Aevum. Try it live at aevumguard.vercel.app."
    ),
}

async def generate():
    os.makedirs("demo/audio", exist_ok=True)
    durations = {}
    for name, text in SCENES.items():
        out_path = f"demo/audio/{name}.mp3"
        comm = edge_tts.Communicate(text, VOICE, rate=RATE)
        await comm.save(out_path)
        
        # Measure duration with ffprobe
        res = subprocess.run([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", out_path
        ], capture_output=True, text=True)
        dur = float(res.stdout.strip())
        durations[name] = dur
        print(f"Generated {name}.mp3: {dur:.2f} seconds")

    total_dur = sum(durations.values())
    print(f"\nTotal Voiceover Duration: {total_dur:.2f} seconds ({int(total_dur // 60)}m {int(total_dur % 60)}s)")

if __name__ == "__main__":
    asyncio.run(generate())
