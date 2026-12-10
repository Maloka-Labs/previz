"""Finish the full film: synthesize the soundtrack, then encode.

Fire rumble that follows the firelight flicker, crackles timed to the scene's
sparks, two crickets, and, at the moment GaiA parks on screen, her backfire and
two-tone horn as if from the tablet's small speaker. The mix is normalized to
-23 LUFS; the picture gets fades, a vignette and grain.

    python3 finish-film.py <framesDir> <out.mp4> [--crf 21] [--grain 2]
"""
import json, os, re, subprocess, sys, tempfile, wave
import numpy as np
from scipy.signal import butter, lfilter

HERE = os.path.dirname(os.path.abspath(__file__))
FR, OUT = sys.argv[1], sys.argv[2]
opt = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
CRF, GRAIN = opt('--crf', '21'), opt('--grain', '2')
SECS = json.load(open(os.path.join(HERE, 'timeline.json')))['SECS']
sr = 48000; N = int(SECS * sr); tt = np.arange(N) / sr; ar = np.random.default_rng(21)
sparks = json.load(open(os.path.join(FR, 'sparks.json')))
events = json.load(open(os.path.join(HERE, 'cap', 'events.json')))
horns = [t for n, t in events if n == 'horn']
PARK = horns[-1] if horns else SECS - 6
FADE_IN, FADE_OUT = 0.6, 0.8

def band(x, lo, hi, order=2):
    b, a = butter(order, [lo / (sr / 2), hi / (sr / 2)], 'band'); return lfilter(b, a, x)

def vnoise(seed, hz):
    k = np.random.default_rng(seed).uniform(-1, 1, int((SECS + 12) * hz) + 4)
    def f(t):
        u = (t + 6) * hz; i = np.floor(u).astype(int); fr = u - i; s = (1 - np.cos(np.pi * fr)) / 2
        return k[i] * (1 - s) + k[i + 1] * s
    return f
flick = 0.5 * vnoise(1, 1.6)(tt) + 0.32 * vnoise(2, 4.5)(tt) + 0.18 * vnoise(3, 11)(tt)

rumble = band(ar.normal(0, 1, N), 60, 380); rumble *= 0.09 / rumble.std() * (1 + 0.5 * flick)
crack = np.zeros(N)
def burst(at, dur, gain, decay=5):
    i, n = int(at * sr), int(dur * sr)
    if 0 <= i and i + n < N: crack[i:i + n] += ar.normal(0, 1, n) * np.exp(-np.arange(n) / (n / decay)) * gain
for h in ar.uniform(0, SECS, int(7 * SECS)): burst(h, ar.uniform(.004, .03), ar.uniform(.25, 1.0))
for h in sparks: burst(h, .012, 1.6, 4)
crack = band(crack, 900, 7000) * 0.55

def cricket(f0, per, ph):
    env = np.zeros(N)
    for c0 in np.arange(ph, SECS, per):
        for p in range(3):
            i = int((c0 + p * 0.038) * sr); n = int(0.022 * sr)
            if i + n < N: env[i:i + n] += np.sin(np.linspace(0, np.pi, n)) ** 2
    return np.sin(2 * np.pi * f0 * tt) * env * 0.022
c1, c2 = cricket(4300, 0.62, 0.15), cricket(4720, 0.71, 0.4)

# GaiA parks: a backfire, then the two-tone horn (G4 + B4 squares over a G5 saw),
# small and a little tinny, as from the tablet's speaker
tab = np.zeros(N)
i0, n = int(PARK * sr), int(.09 * sr)
if i0 + n < N:
    k = np.arange(n)
    tab[i0:i0 + n] += ar.normal(0, 1, n) * np.exp(-k / (n / 6)) * .9 + np.sin(2 * np.pi * 120 * k / sr) * np.exp(-k / (n / 3)) * .8
def toot(at, dur):
    i, m = int(at * sr), int(dur * sr)
    if i + m >= N: return
    k = np.arange(m) / sr
    env = np.minimum(1, k / .012) * np.minimum(1, (dur - k) / .06)
    sq = lambda f: np.sign(np.sin(2 * np.pi * f * k))
    tab[i:i + m] += (0.5 * sq(392) + 0.5 * sq(494) + 0.25 * (2 * ((784 * k) % 1) - 1)) * env * .32
toot(PARK + .14, .17); toot(PARK + .38, .34)
tab = band(tab, 380, 3200)
tab = tab + 0.28 * np.roll(tab, int(.11 * sr)) + 0.12 * np.roll(tab, int(.23 * sr))

st = np.stack([rumble + crack + c1 + .35 * c2 + tab * .9, .95 * rumble + .8 * crack + .35 * c1 + c2 + tab], 1)
st *= np.minimum(1, np.minimum(tt / FADE_IN, (SECS - tt) / FADE_OUT))[:, None]
st *= 0.5 / np.abs(st).max()
tmp = tempfile.mkdtemp(); wav = os.path.join(tmp, 'film.wav')
with wave.open(wav, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((st * 32767).astype(np.int16).tobytes())
meas = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', wav, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
lufs = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', meas)[-1])
gain = -23.0 - lufs

vf = (f'vignette=angle=PI/6:mode=forward,noise=alls={GRAIN}:allf=t,'
      f'fade=t=in:st=0:d={FADE_IN},fade=t=out:st={SECS - FADE_OUT}:d={FADE_OUT},format=yuv420p')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', '30', '-i', os.path.join(FR, 'g_%04d.jpg'), '-i', wav,
                '-vf', vf, '-af', f'volume={gain:.2f}dB', '-c:v', 'libx264', '-preset', 'slow', '-tune', 'film', '-crf', CRF,
                '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', OUT], check=True)
print(f'wrote {OUT}: {SECS}s, parks at {PARK:.2f}s, {len(sparks)} sparks, gain {gain:+.1f} dB')
