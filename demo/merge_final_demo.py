import json
import os
import subprocess

AUDIO_DIR = os.path.join("demo", "audio_v2")
RAW_PROOF_DIR = os.path.join("demo", "raw_video_proof")
PART1_VIDEO = os.path.join("demo", "part1_pitch_video.mp4")
PART1_AUDIO = os.path.join(AUDIO_DIR, "part1_voiceover.wav")
PART1_MP4 = os.path.join("demo", "part1_pitch.mp4")

PART2_RAW_MP4 = os.path.join("demo", "part2_raw.mp4")
PART2_PROOF_MP4 = os.path.join("demo", "part2_proof.mp4")
PART2_VIDEO_MERGED = os.path.join("demo", "part2_video_merged.mp4")
PART2_AUDIO = os.path.join(AUDIO_DIR, "part2_voiceover.wav")
PART2_MP4 = os.path.join("demo", "part2_walkthrough.mp4")
FINAL_MP4 = os.path.join("demo", "aevummandate_demo_final.mp4")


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


def main():
    # 1. Mux Part 1 video + Part 1 normalized voiceover -> demo/part1_pitch.mp4
    print("=== 1. Building demo/part1_pitch.mp4 ===", flush=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            PART1_VIDEO,
            "-i",
            PART1_AUDIO,
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "18",
            "-pix_fmt",
            "yuv420p",
            "-r",
            "60",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-shortest",
            PART1_MP4,
        ],
        check=True,
    )
    p1_dur = get_duration(PART1_MP4)
    print(f"Part 1 ready: {PART1_MP4} ({p1_dur:.2f}s)", flush=True)

    # 2. Transcode Part 2 proof webm -> demo/part2_proof.mp4
    proof_webms = [os.path.join(RAW_PROOF_DIR, f) for f in os.listdir(RAW_PROOF_DIR) if f.endswith(".webm")]
    if not proof_webms:
        raise RuntimeError(f"No .webm file found in {RAW_PROOF_DIR}")
    proof_webm = max(proof_webms, key=os.path.getmtime)
    print(f"=== 2. Transcoding {proof_webm} -> {PART2_PROOF_MP4} ===", flush=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            proof_webm,
            "-vf",
            "scale=1920:1080:flags=lanczos,fps=60,format=yuv420p",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "20",
            PART2_PROOF_MP4,
        ],
        check=True,
    )
    proof_dur = get_duration(PART2_PROOF_MP4)
    print(f"Part 2 proof ready: {PART2_PROOF_MP4} ({proof_dur:.2f}s)", flush=True)

    # 3. Merge part2_raw.mp4 (trimmed) + part2_proof.mp4 -> part2_video_merged.mp4
    with open(os.path.join(AUDIO_DIR, "part2_markers.json"), "r", encoding="utf-8") as f:
        markers = json.load(f)

    trim_start = max(0.0, markers["p2_s1"] - 0.5)
    raw_mp4_dur = get_duration(PART2_RAW_MP4)
    trimmed_raw_dur = raw_mp4_dur - trim_start
    p2_xfade = 0.3
    p2_offset = round(trimmed_raw_dur - p2_xfade, 3)

    print(
        f"=== 3. Merging Part 2 video (trim_start={trim_start:.2f}s, offset={p2_offset:.2f}s) ===",
        flush=True,
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-ss",
            f"{trim_start:.3f}",
            "-i",
            PART2_RAW_MP4,
            "-i",
            PART2_PROOF_MP4,
            "-filter_complex",
            (
                f"[0:v]settb=AVTB,fps=60,format=yuv420p[v0];"
                f"[1:v]settb=AVTB,fps=60,format=yuv420p[v1];"
                f"[v0][v1]xfade=transition=fade:duration={p2_xfade}:offset={p2_offset}[v]"
            ),
            "-map",
            "[v]",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "20",
            "-pix_fmt",
            "yuv420p",
            "-r",
            "60",
            PART2_VIDEO_MERGED,
        ],
        check=True,
    )
    p2_video_dur = get_duration(PART2_VIDEO_MERGED)
    print(f"Part 2 merged video ready: {PART2_VIDEO_MERGED} ({p2_video_dur:.2f}s)", flush=True)

    # 4. Build synced Part 2 voiceover aligned to exact visual timestamps
    clip_starts = {
        "p2_s1": max(0.0, markers["p2_s1"] - trim_start),
        "p2_s2": max(0.0, markers["p2_s2"] - trim_start),
        "p2_s3": max(0.0, markers["p2_s3"] - trim_start),
        "p2_s4": max(0.0, markers["p2_s4"] - trim_start),
        "p2_s5": max(0.0, markers["p2_s5"] - trim_start),
        "p2_s6": p2_offset,
    }
    print("Part 2 voiceover clip start timestamps:", clip_starts, flush=True)

    clip_names = ["p2_s1", "p2_s2", "p2_s3", "p2_s4", "p2_s5", "p2_s6"]
    inputs = []
    filters = []
    for i, name in enumerate(clip_names):
        mp3_path = os.path.join(AUDIO_DIR, f"{name}.mp3")
        inputs.extend(["-i", mp3_path])
        delay_ms = int(clip_starts[name] * 1000)
        filters.append(f"[{i}:a]adelay={delay_ms}|{delay_ms},apad[a{i}]")

    mix_inputs = "".join(f"[a{i}]" for i in range(len(clip_names)))
    filters.append(
        f"{mix_inputs}amix=inputs={len(clip_names)}:duration=longest:normalize=0,atrim=0:{p2_video_dur:.3f},loudnorm=I=-16:TP=-1.5:LRA=11[out]"
    )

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
            PART2_AUDIO,
        ],
        check=True,
    )

    # Mux Part 2 merged video + Part 2 normalized voiceover -> demo/part2_walkthrough.mp4
    print("=== 4. Building demo/part2_walkthrough.mp4 ===", flush=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            PART2_VIDEO_MERGED,
            "-i",
            PART2_AUDIO,
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-shortest",
            PART2_MP4,
        ],
        check=True,
    )
    p2_dur = get_duration(PART2_MP4)
    print(f"Part 2 ready: {PART2_MP4} ({p2_dur:.2f}s)", flush=True)

    # 5. Stitch Part 1 + Part 2 with 0.4s crossfade -> demo/aevummandate_demo_final.mp4
    xfade_dur = 0.4
    offset = round(p1_dur - xfade_dur, 3)
    print(f"=== 5. Stitching final video with 0.4s crossfade at {offset}s ===", flush=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            PART1_MP4,
            "-i",
            PART2_MP4,
            "-filter_complex",
            (
                f"[0:v]settb=AVTB,fps=60,format=yuv420p[v0];"
                f"[1:v]settb=AVTB,fps=60,format=yuv420p[v1];"
                f"[v0][v1]xfade=transition=fade:duration={xfade_dur}:offset={offset}[v];"
                f"[0:a][1:a]acrossfade=d={xfade_dur}[a]"
            ),
            "-map",
            "[v]",
            "-map",
            "[a]",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "20",
            "-pix_fmt",
            "yuv420p",
            "-r",
            "60",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-movflags",
            "+faststart",
            FINAL_MP4,
        ],
        check=True,
    )

    final_dur = get_duration(FINAL_MP4)
    size_mb = os.path.getsize(FINAL_MP4) / (1024 * 1024)
    print(f"[SUCCESS] {FINAL_MP4} | duration={final_dur:.2f}s | size={size_mb:.2f} MB", flush=True)


if __name__ == "__main__":
    main()
