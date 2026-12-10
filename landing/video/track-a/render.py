"""The Campfire Screening — 5 s test render.

Animates the still scene in code (firelight, flames, embers, Fangz breathing
and an ear flick, slow push-in) and composites the REAL frame-by-frame capture
of the tour page onto the tablet's display. Audio (fire crackle + crickets)
is synthesized and synced to the spark events.

    python3 render.py <out.mp4|out.jpg> [--cap DIR] [--frames N] [--still i]

Inputs live beside this script: scene.png (the generated still), fox_mask.png
(Fangz cut-out) and quad.json (the measured display corners, in still pixels).
"""
import json, os, subprocess, sys, tempfile, wave
import cv2
import numpy as np
from scipy.signal import butter, lfilter

HERE = os.path.dirname(os.path.abspath(__file__))
W, H, FPS, SECS = 1920, 1080, 30, 5.0
NF = int(FPS * SECS)
args = sys.argv[1:]
OUT = args[0] if args and not args[0].startswith('--') else os.path.join(HERE, 'fangz-track-a.mp4')
CAP = args[args.index('--cap') + 1] if '--cap' in args else os.path.join(HERE, '..', 'cap')
ONLY = int(args[args.index('--still') + 1]) if '--still' in args else None
rng = np.random.default_rng(7)

# ------------------------------------------------------------ geometry
X0, X1 = 5, 1370                       # crop the 1376x768 still to 16:9
SX, SY = W / (X1 - X0), H / 768.0
def P(x, y): return ((x - X0) * SX, y * SY)

scene = cv2.imread(os.path.join(HERE, 'scene.png'))
# second clean-up pass on the static painted embers (the code makes live ones)
hsv = cv2.cvtColor(scene, cv2.COLOR_BGR2HSV)
reg = np.zeros(scene.shape[:2], np.uint8); reg[0:286, 280:480] = 1
warm = ((hsv[..., 0] < 30) & (hsv[..., 1] > 80) & (hsv[..., 2] > 100) & (reg > 0)).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(warm)
dots = np.zeros_like(warm)
for i in range(1, n):
    x, y, w, h, a = st[i]
    if a < 260 and max(w, h) < 28: dots[lab == i] = 255
dots = cv2.dilate(dots, np.ones((7, 7), np.uint8))
cv2.circle(dots, (393, 288), 11, 255, -1)                 # the one stuck just above the flame tips
scene = cv2.inpaint(scene, dots, 6, cv2.INPAINT_TELEA)

base = cv2.resize(scene[:, X0:X1], (W, H), interpolation=cv2.INTER_LANCZOS4).astype(np.float32) / 255
fox = cv2.resize(cv2.imread(os.path.join(HERE, 'fox_mask.png'), 0)[:, X0:X1], (W, H)).astype(np.float32) / 255
fox_soft = cv2.GaussianBlur(fox, (0, 0), 2.2)
fox_wide = cv2.GaussianBlur(fox, (0, 0), 14)

q = json.load(open(os.path.join(HERE, 'quad.json')))
inner = np.array([P(*p) for p in q['inner']], np.float32)        # TL TR BR BL
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

# ------------------------------------------------------------ time noise
def vnoise(seed, hz):
    """Smooth value noise in [-1, 1], cosine-interpolated keys at `hz`."""
    k = np.random.default_rng(seed).uniform(-1, 1, int((SECS + 10) * hz) + 4)
    def f(t):
        u = (t + 5) * hz; i = int(np.floor(u)); fr = u - i
        s = (1 - np.cos(np.pi * fr)) / 2
        return k[i] * (1 - s) + k[i + 1] * s
    return f
n1, n2, n3, nfl = vnoise(1, 1.6), vnoise(2, 4.5), vnoise(3, 11), vnoise(4, 7)
def flicker(t): return 0.5 * n1(t) + 0.32 * n2(t) + 0.18 * n3(t)

# ------------------------------------------------------------ fire
FC = np.array(P(360, 392))              # fire centre
FB, FT = P(0, 432)[1], P(0, 285)[1]     # flame base / tip rows
fx0, fx1 = int(P(268, 0)[0]), int(P(455, 0)[0])
fy0, fy1 = int(FT - 40), int(P(0, 470)[1])
L = np.exp(-(((xx - FC[0]) / 560) ** 2 + ((yy - FC[1]) / 400) ** 2))
tint = np.array([0.50, 0.80, 1.0], np.float32)                     # BGR warm
ramp = np.clip((FB - yy) / (FB - FT), 0, 1) ** 1.6
box = np.zeros((H, W), np.float32); box[fy0:fy1, fx0:fx1] = 1
box = cv2.GaussianBlur(box, (0, 0), 14)
fire_w = ramp * box * (1 - fox_wide)
flame_px = ((cv2.cvtColor((base * 255).astype(np.uint8), cv2.COLOR_BGR2HSV)[..., 2] > 150) & (box > .5)).astype(np.float32)
flame_px = cv2.GaussianBlur(flame_px, (0, 0), 6)
turb = [cv2.resize(np.random.default_rng(s).uniform(-1, 1, (90, 14)).astype(np.float32),
                   (fx1 - fx0, 6 * (fy1 - fy0)), interpolation=cv2.INTER_CUBIC) for s in (11, 12)]

# ------------------------------------------------------------ Fangz
GROUND, BACK = P(0, 700)[1], P(0, 505)[1]
breath_w = fox_wide * np.clip((GROUND - yy) / (GROUND - BACK), 0, 1)
pivot = np.array(P(574, 398))
ear = np.zeros((H, W), np.float32)
cv2.fillPoly(ear, [np.array([P(546, 398), P(560, 330), P(588, 279), P(606, 290), P(602, 350), P(607, 405)], np.int32)], 1)
ear = cv2.dilate(ear, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41)))   # room for the swing
ear = cv2.GaussianBlur(ear, (0, 0), 5) * np.clip((np.hypot(xx - pivot[0], yy - pivot[1]) - 8) / 18, 0, 1)
ear = np.clip(ear * 1.6, 0, 1)                                                     # rigid above the hinge
def ear_angle(t):
    def flick(t0, amp):
        u = t - t0
        if u < 0 or u > .6: return 0.0
        return amp * (u / .07 if u < .07 else np.exp(-(u - .07) / .11) * np.cos((u - .07) * 14))
    return flick(2.30, 5.0) + flick(2.78, 3.0)

# ------------------------------------------------------------ embers + sparks
class Ember:
    __slots__ = ('t0', 'life', 'x', 'y', 'vy', 'sway', 'fq', 'ph', 'r', 'tw', 'spark')
embers, sparks_at = [], []
t = -5.0
while t < SECS:
    for spark in (False, True):
        rate = 30 if not spark else 1.8
        if rng.random() < rate / FPS:
            e = Ember(); e.spark = spark; e.t0 = t
            e.x = FC[0] + rng.normal(0, 38); e.y = rng.uniform(FT + 30, FB - 50)
            e.life = rng.uniform(2.2, 4.4) if not spark else rng.uniform(.35, .7)
            e.vy = -rng.uniform(70, 150) if not spark else -rng.uniform(260, 420)
            e.sway = rng.uniform(5, 20) if not spark else rng.uniform(20, 60)
            e.fq, e.ph = rng.uniform(.5, 1.5), rng.uniform(0, 6.3)
            e.r = rng.uniform(1.5, 3.3) if not spark else rng.uniform(2.0, 3.0)
            e.tw = rng.uniform(4, 9)
            embers.append(e)
            if spark and t >= 0: sparks_at.append(t)
    t += 1 / FPS
COOL = [(90, 200, 255), (40, 125, 255), (20, 60, 200)]           # BGR: hot -> cool
def ember_layer(t):
    lay = np.zeros((H, W, 3), np.float32)
    for e in embers:
        a = t - e.t0
        if a < 0 or a > e.life: continue
        k = a / e.life
        x = e.x + 9 * a + e.sway * np.sin(e.fq * 6.283 * a + e.ph) * (0.3 + k)
        y = e.y + e.vy * a + 14 * a * a
        c = COOL[0] if k < .35 else COOL[1] if k < .75 else COOL[2]
        fade = min(1, a / .12) * (1 - k) ** 1.3 * (0.65 + 0.35 * np.sin(e.tw * a * 6.283 + e.ph))
        if e.spark:
            x2, y2 = x - 0.02 * e.sway, y - e.vy * 0.025
            cv2.line(lay, (int(x * 16), int(y * 16)), (int(x2 * 16), int(y2 * 16)),
                     [ch / 255 * fade * 1.4 for ch in c], 2, cv2.LINE_AA, shift=4)
        else:
            cv2.circle(lay, (int(x * 16), int(y * 16)), int(e.r * 16),
                       [ch / 255 * fade for ch in c], -1, cv2.LINE_AA, shift=4)
    return lay + cv2.GaussianBlur(lay, (0, 0), 6) * 2.4 + cv2.GaussianBlur(lay, (0, 0), 16) * 1.2

# ------------------------------------------------------------ screen
CW, CH = 700, 489                                    # pre-shrunk capture size
src = np.array([[0, 0], [CW, 0], [CW, CH], [0, CH]], np.float32)
rr = np.zeros((CH, CW), np.uint8)
R = 13
cv2.rectangle(rr, (R, 0), (CW - R, CH), 255, -1); cv2.rectangle(rr, (0, R), (CW, CH - R), 255, -1)
for cx, cy in ((R, R), (CW - R, R), (R, CH - R), (CW - R, CH - R)): cv2.circle(rr, (cx, cy), R, 255, -1, cv2.LINE_AA)
TC = inner.mean(0)

def zoom_mat(t):
    s = t / SECS; z = 1 + 0.035 * (0.5 - 0.5 * np.cos(np.pi * s))
    c = np.array([1080.0, 560.0])
    return np.array([[z, 0, c[0] * (1 - z)], [0, z, c[1] * (1 - z)], [0, 0, 1]], np.float32)

vig = 1 - 0.20 * np.clip((np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)) - 0.45) / 0.85, 0, 1) ** 1.5
spill = np.exp(-(((xx - TC[0]) / 430) ** 2 + ((yy - (TC[1] + 60)) / 330) ** 2))

def frame(fi):
    t = fi / FPS
    # --- displacement (inverse map) in base space
    mx, my = xx.copy(), yy.copy()
    sub = (slice(fy0, fy1), slice(fx0, fx1))
    off = int((t * 160) % (5 * (fy1 - fy0)))
    tx = turb[0][off:off + fy1 - fy0]; ty = turb[1][off:off + fy1 - fy0]
    sY = 1 + 0.07 * nfl(t)
    mx[sub] += 7.5 * tx * fire_w[sub]
    my[sub] += (5.0 * ty + (yy[sub] - FB) * (1 / sY - 1)) * fire_w[sub]
    my += 1.7 * np.sin(6.283 * t / 3.3) * breath_w
    th = np.radians(ear_angle(t)) * ear
    if np.any(th):
        dx, dy = xx - pivot[0], yy - pivot[1]
        c, s = np.cos(-th), np.sin(-th)
        mx += (pivot[0] + c * dx - s * dy - xx) * (ear > 0)
        my += (pivot[1] + s * dx + c * dy - yy) * (ear > 0)
    img = cv2.remap(base, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    # --- firelight
    f = flicker(t)
    img *= 1 + f * (0.03 + 0.13 * L)[..., None] * tint
    img += flame_px[..., None] * (0.10 + 0.10 * f) * np.array([0.25, 0.65, 1.0], np.float32) * img
    # --- embers (Fangz sits in front of them)
    emb = ember_layer(t) * (1 - fox_soft)[..., None]
    img = 1 - (1 - img) * (1 - np.clip(emb, 0, 1))
    # --- screen glow in base space (from a cheap warp)
    cap = cv2.imread(os.path.join(CAP, f'f_{fi:04d}.jpg'))
    capS = cv2.resize(cap, (CW, CH), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    Hb = cv2.getPerspectiveTransform(src, inner)
    lo = cv2.warpPerspective(cv2.resize(capS, (CW // 4, CH // 4)), Hb @ np.diag([4, 4, 1]).astype(np.float32), (W, H))
    img += cv2.GaussianBlur(lo, (0, 0), 22) * 0.20
    col = capS.reshape(-1, 3).mean(0)
    img += base * spill[..., None] * col * 0.55
    # --- push-in, then the crisp screen straight into output space
    Z = zoom_mat(t)
    img = cv2.warpPerspective(img, Z, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    Hs = Z @ cv2.getPerspectiveTransform(src, inner)
    scr = cv2.warpPerspective(capS, Hs, (W, H), flags=cv2.INTER_CUBIC)
    m = cv2.warpPerspective(rr, Hs, (W, H), flags=cv2.INTER_LINEAR).astype(np.float32)[..., None] / 255
    img = img * (1 - m) + (scr * 0.94 + img * 0.85) * m          # emissive + glass reflection
    # --- finish
    img *= vig[..., None]
    img += np.random.default_rng(1000 + fi).normal(0, 0.008, (H, W, 1)).astype(np.float32)
    fade = min(1, t / 0.35, (SECS - t) / 0.45)
    return np.clip(img * fade * 255, 0, 255).astype(np.uint8)

# ------------------------------------------------------------ audio
def audio(path):
    sr = 48000; N = int(SECS * sr); tt = np.arange(N) / sr; ar = np.random.default_rng(21)
    b, a = butter(2, [60 / (sr / 2), 380 / (sr / 2)], 'band')
    rumble = lfilter(b, a, ar.normal(0, 1, N))
    rumble *= 0.09 / rumble.std() * (1 + 0.5 * np.array([flicker(x) for x in tt[::480]]).repeat(480)[:N])
    crack = np.zeros(N)
    hits = list(sparks_at) + list(ar.uniform(0, SECS, int(7 * SECS)))
    for h in hits:
        i = int(h * sr); n = int(sr * ar.uniform(.004, .03))
        if i + n >= N: continue
        crack[i:i + n] += ar.normal(0, 1, n) * np.exp(-np.arange(n) / (n / 5)) * ar.uniform(.25, 1.0)
    b, a = butter(2, [900 / (sr / 2), 7000 / (sr / 2)], 'band'); crack = lfilter(b, a, crack) * 0.55
    def cricket(f0, per, ph):
        env = np.zeros(N)
        for c0 in np.arange(ph, SECS, per):
            for p in range(3):
                i = int((c0 + p * 0.038) * sr); n = int(0.022 * sr)
                if i + n < N: env[i:i + n] += np.sin(np.linspace(0, np.pi, n)) ** 2
        return np.sin(2 * np.pi * f0 * tt) * env * 0.022
    L_ = rumble + crack + cricket(4300, 0.62, 0.15) * 1.0 + cricket(4720, 0.71, 0.4) * 0.35
    R_ = rumble * 0.95 + crack * 0.8 + cricket(4300, 0.62, 0.15) * 0.35 + cricket(4720, 0.71, 0.4) * 1.0
    st_ = np.stack([L_, R_], 1)
    fade = np.minimum(1, np.minimum(tt / 0.35, (SECS - tt) / 0.45))[:, None]
    st_ = st_ * fade; st_ *= 0.44 / np.abs(st_).max()
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((st_ * 32767).astype(np.int16).tobytes())

if ONLY is not None:
    cv2.imwrite(OUT, frame(ONLY)); print('still', ONLY, '->', OUT); sys.exit()
WAV = os.path.join(tempfile.mkdtemp(), 'amb.wav')
audio(WAV)
nf = int(args[args.index('--frames') + 1]) if '--frames' in args else NF
ff = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24',
    '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', WAV, '-c:v', 'libx264',
    '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
    '-shortest', '-movflags', '+faststart', OUT], stdin=subprocess.PIPE)
for fi in range(nf):
    ff.stdin.write(frame(fi).tobytes())
    if fi % 30 == 0: print('frame', fi, flush=True)
ff.stdin.close(); ff.wait()
print('wrote', OUT, 'sparks', len(sparks_at))
