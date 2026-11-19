import os
import subprocess

def run_cmd(cmd, desc):
    print(f"\n--- {desc} ---")
    print(" ".join(cmd))
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"Error ({desc}):")
        print(res.stderr)
        raise RuntimeError(f"{desc} failed with code {res.returncode}")
    print(f"Success: {desc}")
    return res

def main():
    os.makedirs("demo/intermediate", exist_ok=True)

    # 1. Prepare master voiceover track with precise timing
    # Total timeline:
    # 0.0 - 27.5s: Intro
    # 27.5 - 147.5s (120s): Walkthrough
    # 147.5 - 165.0s (17.5s): Outro
    
    # We will build a complex audio filter to place each scene voiceover at its exact timestamp
    # scene1: offset 500ms
    # scene2: offset 28000ms
    # scene3: offset 49000ms
    # scene4: offset 83500ms
    # scene5: offset 110500ms
    # scene6: offset 147500ms
    
    audio_filter = (
        "[0:a]adelay=500|500[v1];"
        "[1:a]adelay=28000|28000[v2];"
        "[2:a]adelay=49000|49000[v3];"
        "[3:a]adelay=83500|83500[v4];"
        "[4:a]adelay=110500|110500[v5];"
        "[5:a]adelay=147500|147500[v6];"
        "[v1][v2][v3][v4][v5][v6]amix=inputs=6:dropout_transition=0:normalize=0[vo];"
        "[6:a]volume=0.22,afade=t=in:ss=0:d=2.5,afade=t=out:st=161.0:d=4.0[music];"
        "[vo][music]amix=inputs=2:duration=first:dropout_transition=0[mixed];"
        "[mixed]loudnorm=I=-14:TP=-1.0:LRA=11[outa]"
    )

    cmd_audio = [
        "ffmpeg", "-y",
        "-i", "demo/audio/scene1_intro.mp3",
        "-i", "demo/audio/scene2_overview.mp3",
        "-i", "demo/audio/scene3_act1.mp3",
        "-i", "demo/audio/scene4_act2.mp3",
        "-i", "demo/audio/scene5_act3.mp3",
        "-i", "demo/audio/scene6_outro.mp3",
        "-i", "demo/audio/bgm.wav",
        "-filter_complex", audio_filter,
        "-map", "[outa]",
        "-t", "165.0",
        "-c:a", "aac", "-b:a", "192k",
        "demo/intermediate/master_audio.m4a"
    ]
    run_cmd(cmd_audio, "Render Master Audio")

    # 2. Process Video Segments
    # Part 1: Intro (27.5s)
    cmd_v1 = [
        "ffmpeg", "-y",
        "-i", "demo/raw_video/page@95f2f0137f96191315aabf83491c5595.webm",
        "-t", "27.5",
        "-vf", "scale=1920:1080,fps=30",
        "-c:v", "libx264", "-preset", "fast", "-crf", "18",
        "demo/intermediate/part1_intro.mp4"
    ]
    run_cmd(cmd_v1, "Process Intro Video")

    # Part 2: Walkthrough (Retimed to exactly 120.0s from 143.24s)
    # Factor = 120.0 / 143.24 = 0.83775
    cmd_v2 = [
        "ffmpeg", "-y",
        "-i", "demo/raw_video/page@f14734e5e1def828f0cf7fdfc3ba3d4c.webm",
        "-t", "143.24",
        "-vf", "setpts=(120.0/143.24)*PTS,scale=1920:1080,fps=30",
        "-c:v", "libx264", "-preset", "fast", "-crf", "18",
        "demo/intermediate/part2_walkthrough.mp4"
    ]
    run_cmd(cmd_v2, "Process Walkthrough Video")

    # Part 3: Outro (17.5s)
    cmd_v3 = [
        "ffmpeg", "-y",
        "-i", "demo/raw_video/page@62873e91f94d7b4aa1c290ee8f828b21.webm",
        "-t", "17.5",
        "-vf", "scale=1920:1080,fps=30",
        "-c:v", "libx264", "-preset", "fast", "-crf", "18",
        "demo/intermediate/part3_outro.mp4"
    ]
    run_cmd(cmd_v3, "Process Outro Video")

    # 3. Concatenate video parts into a seamless 165.0s master video
    concat_list_path = "demo/intermediate/concat_list.txt"
    with open(concat_list_path, "w") as f:
        f.write("file 'part1_intro.mp4'\n")
        f.write("file 'part2_walkthrough.mp4'\n")
        f.write("file 'part3_outro.mp4'\n")

    cmd_concat = [
        "ffmpeg", "-y",
        "-f", "concat", "-safe", "0",
        "-i", concat_list_path,
        "-c", "copy",
        "demo/intermediate/master_video_raw.mp4"
    ]
    run_cmd(cmd_concat, "Concatenate Video Segments")

    # 4. Final Composite: Video + Audio + Burned-in Subtitles
    srt_escaped = "demo/captions.srt".replace("\\", "/").replace(":", "\\:")
    subtitle_filter = (
        f"subtitles='{srt_escaped}':force_style='"
        "FontName=Segoe UI,FontSize=20,Bold=1,PrimaryColour=&H00FFFFFF,"
        "OutlineColour=&H90000000,BackColour=&H80000000,Outline=2,Shadow=1,"
        "MarginV=36,Alignment=2'"
    )

    cmd_final = [
        "ffmpeg", "-y",
        "-i", "demo/intermediate/master_video_raw.mp4",
        "-i", "demo/intermediate/master_audio.m4a",
        "-vf", subtitle_filter,
        "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-c:a", "aac", "-b:a", "192k",
        "-t", "165.0",
        "demo/aevumguard_demo_final.mp4"
    ]
    run_cmd(cmd_final, "Render Final Composed Demo Video")

    # 5. Check Final Duration & Stats
    res_probe = subprocess.run([
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration,size:stream=width,height,r_frame_rate",
        "-of", "default=noprint_wrappers=1",
        "demo/aevumguard_demo_final.mp4"
    ], capture_output=True, text=True)
    print("\n================ FINAL VIDEO VERIFICATION ================")
    print(res_probe.stdout.strip())
    print("==========================================================")

if __name__ == "__main__":
    main()
