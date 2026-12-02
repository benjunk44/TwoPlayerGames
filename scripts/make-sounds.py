"""Synthesizes the Sea Battle sound effects into public/sounds/ (no external audio used).

    python3 scripts/make-sounds.py

miss.wav  0.5 s  falling whistle
hit.wav   0.5 s  short explosion
sunk.wav  1.5 s  bigger double explosion with a rumbling tail
"""
import math
import os
import random
import struct
import wave

RATE = 22050
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'sounds')
random.seed(7)


def save(name, samples):
    peak = max(1e-9, max(abs(s) for s in samples))
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(32000 * 0.9 * s / peak)) for s in samples))


def lowpass(samples, cutoff):
    """One-pole low-pass filter; cutoff may be a function of time (seconds)."""
    out, y = [], 0.0
    for i, x in enumerate(samples):
        c = cutoff(i / RATE) if callable(cutoff) else cutoff
        a = 1 - math.exp(-2 * math.pi * c / RATE)
        y += a * (x - y)
        out.append(y)
    return out


def whistle(duration=0.5):
    n = int(RATE * duration)
    out, phase = [], 0.0
    for i in range(n):
        t = i / RATE
        f = 2300 - 1500 * (t / duration) ** 1.3 + 25 * math.sin(2 * math.pi * 7 * t)  # falling pitch, slight wobble
        phase += 2 * math.pi * f / RATE
        env = min(1.0, t / 0.03) * min(1.0, (duration - t) / 0.08)
        breath = (random.random() * 2 - 1) * 0.06
        out.append(env * (0.8 * math.sin(phase) + 0.15 * math.sin(2 * phase) + breath))
    return out


def boom(duration, cutoff_start, cutoff_end, thump_hz, decay):
    n = int(RATE * duration)
    noise = [random.random() * 2 - 1 for _ in range(n)]
    noise = lowpass(noise, lambda t: cutoff_end + (cutoff_start - cutoff_end) * math.exp(-t * 6))
    out = []
    for i in range(n):
        t = i / RATE
        env = min(1.0, t / 0.004) * math.exp(-t * decay)
        thump = math.sin(2 * math.pi * thump_hz * t * (1 - 0.4 * t / duration)) * math.exp(-t * 9)
        out.append(env * (noise[i] * 1.6 + thump * 0.9))
    fade = int(RATE * 0.04)
    for k in range(fade):
        out[-1 - k] *= k / fade
    return out


def mix(*tracks):
    n = max(len(start) + len(t) for start, t in [(pad, tr) for pad, tr in tracks])
    out = [0.0] * n
    for pad, tr in tracks:
        for i, s in enumerate(tr):
            out[len(pad) + i] += s
    return out


def sunk():
    first = boom(1.5, 3200, 350, 55, 3.2)
    second = boom(1.12, 1800, 220, 40, 2.6)
    crackle = [((random.random() * 2 - 1) if random.random() < 0.02 else 0.0) * math.exp(-i / RATE * 3) for i in range(int(RATE * 1.0))]
    track = mix(([], first), ([0.0] * int(RATE * 0.36), [s * 0.9 for s in second]), ([0.0] * int(RATE * 0.15), lowpass(crackle, 2500)))
    return track[: int(RATE * 1.5)]


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    save('miss.wav', whistle(0.5))
    save('hit.wav', boom(0.5, 4200, 500, 70, 7.5))
    save('sunk.wav', sunk())
    for f in ('miss.wav', 'hit.wav', 'sunk.wav'):
        with wave.open(os.path.join(OUT, f)) as w:
            print(f, round(w.getnframes() / w.getframerate(), 2), 's', os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')
