import math
import struct
import wave

SAMPLE_RATE = 44100
DURATION = 166.0 # 2m 46s

def generate_bgm():
    total_samples = int(SAMPLE_RATE * DURATION)
    
    # Chord progression: Dm -> Bb -> F -> C (each 4 seconds)
    # Frequencies (Hz):
    # Dm: D3 (146.83), F3 (174.61), A3 (220.00), D4 (293.66)
    # Bb: Bb2 (116.54), D3 (146.83), F3 (174.61), Bb3 (233.08)
    # F:  F2 (87.31), C3 (130.81), F3 (174.61), A3 (220.00)
    # C:  C3 (130.81), E3 (164.81), G3 (196.00), C4 (261.63)
    chords = [
        [146.83, 174.61, 220.00, 293.66, 73.42],  # Dm + sub bass D2
        [116.54, 146.83, 174.61, 233.08, 58.27],  # Bb + sub bass Bb1
        [130.81, 174.61, 220.00, 349.23, 87.31],  # F + sub bass F2
        [130.81, 164.81, 196.00, 261.63, 65.41],  # C + sub bass C2
    ]
    chord_len = 4.0 # seconds per chord

    left_channel = []
    right_channel = []

    for i in range(total_samples):
        t = i / SAMPLE_RATE
        
        # Determine active chord
        chord_idx = int(t / chord_len) % len(chords)
        chord_t = t % chord_len
        current_chord = chords[chord_idx]
        
        # Soft envelope for chord transitions
        env = math.sin(math.pi * (chord_t / chord_len)) ** 0.5
        
        # Global fade-in (first 3s) and fade-out (last 5s)
        global_env = 1.0
        if t < 3.0:
            global_env = t / 3.0
        elif t > DURATION - 5.0:
            global_env = max(0.0, (DURATION - t) / 5.0)

        # 1. Warm ambient pad (layered sines with slight chorus detune)
        pad_sample_l = 0.0
        pad_sample_r = 0.0
        for f_idx, freq in enumerate(current_chord[:4]):
            # Add slight stereo chorus detune
            detune = 0.3 * (f_idx + 1)
            sig_l = math.sin(2 * math.pi * (freq - detune) * t) + 0.3 * math.sin(4 * math.pi * freq * t)
            sig_r = math.sin(2 * math.pi * (freq + detune) * t) + 0.3 * math.sin(4 * math.pi * freq * t)
            pad_sample_l += sig_l * 0.12
            pad_sample_r += sig_r * 0.12

        # 2. Deep warm sub-bass drone
        sub_freq = current_chord[4]
        sub = math.sin(2 * math.pi * sub_freq * t) * 0.18

        # 3. Subtle tech arpeggio pulse (120 BPM = 2 Hz quarter notes, 8th note pulses)
        arp_tempo = 4.0 # 8th notes per second
        arp_step = int(t * arp_tempo) % 4
        arp_freq = current_chord[arp_step] * 2.0
        arp_phase = (t * arp_tempo) % 1.0
        arp_env = math.exp(-6.0 * arp_phase) # quick decay plink
        arp = math.sin(2 * math.pi * arp_freq * t) * arp_env * 0.08
        # Pan arpeggio left-right gently
        arp_l = arp * (0.5 + 0.3 * math.sin(2 * math.pi * 0.5 * t))
        arp_r = arp * (0.5 - 0.3 * math.sin(2 * math.pi * 0.5 * t))

        # Mix
        out_l = (pad_sample_l * env + sub * 0.8 + arp_l) * global_env * 0.4
        out_r = (pad_sample_r * env + sub * 0.8 + arp_r) * global_env * 0.4

        # Clamp
        out_l = max(-1.0, min(1.0, out_l))
        out_r = max(-1.0, min(1.0, out_r))

        left_channel.append(int(out_l * 32767))
        right_channel.append(int(out_r * 32767))

    with wave.open("demo/audio/bgm.wav", "w") as wav_file:
        wav_file.setnchannels(2)
        wav_file.setsampwidth(2)
        wav_file.setframerate(SAMPLE_RATE)
        
        frames = bytearray()
        for l, r in zip(left_channel, right_channel):
            frames.extend(struct.pack("<hh", l, r))
        wav_file.writeframes(frames)

    print("Generated demo/audio/bgm.wav (166 seconds, stereo 44.1kHz)")

if __name__ == "__main__":
    generate_bgm()
