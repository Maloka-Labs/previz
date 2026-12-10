"""Finish the code-only render: synthesize the soundtrack (fire crackle synced
to the scene's spark events, plus crickets), then encode with fades,
vignette and grain.   python3 finish3d.py <framesDir> <out.mp4>"""
import json, subprocess, sys, wave
import numpy as np
from scipy.signal import butter, lfilter

FR, OUT = sys.argv[1], sys.argv[2]
SECS, sr = 5.0, 48000
N = int(SECS * sr); tt = np.arange(N) / sr; ar = np.random.default_rng(21)
sparks = json.load(open(f'{FR}/sparks.json'))

def vnoise(seed, hz):
    k = np.random.default_rng(seed).uniform(-1, 1, int((SECS + 12) * hz) + 4)
    def f(t):
        u = (t + 6) * hz; i = np.floor(u).astype(int); fr = u - i; s = (1 - np.cos(np.pi * fr)) / 2
        return k[i] * (1 - s) + k[i + 1] * s
    return f
n1, n2, n3 = vnoise(1, 1.6), vnoise(2, 4.5), vnoise(3, 11)
flick = 0.5 * n1(tt) + 0.32 * n2(tt) + 0.18 * n3(tt)        # same flicker as the firelight

b, a = butter(2, [60 / (sr / 2), 380 / (sr / 2)], 'band')
rumble = lfilter(b, a, ar.normal(0, 1, N)); rumble *= 0.09 / rumble.std() * (1 + 0.5 * flick)
crack = np.zeros(N)
for h in list(sparks) + list(ar.uniform(0, SECS, int(7 * SECS))):
    i = int(h * sr); n = int(sr * ar.uniform(.004, .03))
    if i + n < N: crack[i:i + n] += ar.normal(0, 1, n) * np.exp(-np.arange(n) / (n / 5)) * ar.uniform(.25, 1.0)
for h in sparks:                                              # sparks get a louder pop
    i = int(h * sr); n = int(sr * .012)
    if i + n < N: crack[i:i + n] += ar.normal(0, 1, n) * np.exp(-np.arange(n) / (n / 4)) * 1.6
b, a = butter(2, [900 / (sr / 2), 7000 / (sr / 2)], 'band'); crack = lfilter(b, a, crack) * 0.55

def cricket(f0, per, ph):
    env = np.zeros(N)
    for c0 in np.arange(ph, SECS, per):
        for p in range(3):
            i = int((c0 + p * 0.038) * sr); n = int(0.022 * sr)
            if i + n < N: env[i:i + n] += np.sin(np.linspace(0, np.pi, n)) ** 2
    return np.sin(2 * np.pi * f0 * tt) * env * 0.022
c1, c2 = cricket(4300, 0.62, 0.15), cricket(4720, 0.71, 0.4)
st = np.stack([rumble + crack + c1 + .35 * c2, .95 * rumble + .8 * crack + .35 * c1 + c2], 1)
st *= np.minimum(1, np.minimum(tt / 0.35, (SECS - tt) / 0.45))[:, None]
st *= 0.44 / np.abs(st).max()
with wave.open(f'{FR}/amb.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((st * 32767).astype(np.int16).tobytes())

vf = ('vignette=angle=PI/6:mode=forward,noise=alls=5:allf=t,'
      'fade=t=in:st=0:d=0.35,fade=t=out:st=4.55:d=0.45,format=yuv420p')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', '30', '-i', f'{FR}/g_%04d.jpg', '-i', f'{FR}/amb.wav',
                '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-af', 'volume=5dB', '-c:a', 'aac', '-b:a', '192k',
                '-shortest', '-movflags', '+faststart', OUT], check=True)
print('wrote', OUT, 'sparks', len(sparks))
