# The Campfire Screening — video pipeline

Fangz Shui, our origami fox, curled up by a campfire, watching the Vybable
Mystery Tour page (`../index.html`) scroll on a tablet. The tablet always shows
the **real page**, captured frame by frame — never AI-imagined UI.

There are two ways to make the shot, kept identical in framing, timing (5 s at
30 fps, 1920×1080) and sound so they can be judged side by side:

| Track | Scene | Motion | Cost |
|---|---|---|---|
| A — `track-a/` | One generated still (`scene.png`) | Animated in code from the still: flames, firelight, embers, breathing, ear flick, push-in | The still only |
| B — `track-b/` | Built entirely in code (three.js) | Fangz is a real 3D origami model: head tilt, ear flicks, tail, breathing | Free |

Fangz's character sheets are in `reference/`.

## Requirements

- Node 18+ with Playwright and its Chromium (`require('playwright')` must work)
- Python 3.9+ with `numpy`, `opencv-python-headless` and `scipy`
- `ffmpeg`

## 1. Capture the page (both tracks)

```sh
node capture.js            # writes cap/f_0000.jpg … f_0149.jpg at 1024×716
```

The page runs on a virtual clock (Playwright's fake timers, with CSS animations
pinned to the same clock through the Web Animations API) and is screenshotted
every 1/30 s, so the capture is perfectly smooth however slowly the machine
renders. The scroll is a gentle eased drive of 0.78 screen heights, which ends
with the camper still in view. Optional arguments:
`[outDir] [width] [height] [seconds] [page]`.

## 2a. Track A — the generated still, animated in code

```sh
python3 track-a/render.py out-track-a.mp4            # full clip with sound
python3 track-a/render.py frame.jpg --still 75       # one frame, for checking
```

Inputs beside the script:

- `scene.png` — the still, generated with Higgsfield (Nano Banana 2, 1K, 16:9)
  from a written description of Fangz; the tablet screen is a plain black
  rectangle so the real page can replace it.
- `fox_mask.png` — Fangz cut out with GrabCut, with his cream bib added by hand.
  Used for his breathing and to keep embers behind him.
- `quad.json` — the tablet's frame (`outer`) and display (`inner`) corners in
  still pixels, fitted line by line to the frame edges.

If you regenerate `scene.png`, re-measure `fox_mask.png` and `quad.json` too.

## 2b. Track B — everything in code

```sh
(cd track-b && npm install)                          # three.js, pinned in the lockfile
node track-b/render3d.js frames                      # 150 frames, ~3 min on software WebGL
python3 track-b/finish3d.py frames out-track-b.mp4   # sound, fades, vignette, grain
```

`scene.html` builds the whole diorama, including Fangz's faceted mesh, from the
character sheet proportions. `render3d.js` serves this folder, opens the scene in
headless Chromium (SwiftShader WebGL) and calls `window.renderFrame(i)` per frame.
Ember and spark timings come from one seeded simulation, which `finish3d.py`
reuses so the crackle lands on the sparks.

## 3. The full film (38 s, all code)

```sh
(cd track-b && npm install)                                  # once; the film reuses Track B's three.js
node film/capture-film.js                                    # film/cap: 1,140 frames + events.json
node film/render-film.js                                     # film/frames: ~20 min on software WebGL
python3 film/finish-film.py film/frames the-campfire-screening.mp4   # sound, fades, grain; ~17 MB
```

`film/timeline.json` holds the scroll keyframes and the five shots. The capture
loads a temporary copy of the page that logs each `backfire()` and `horn()`
call, with the page's randomness seeded so every run is identical; those cue
times drive Fangz's ear twitches and the parking horn in the soundtrack.
`finish-film.py` takes `--crf` and `--grain` if you want a heavier master.

## Sound

Both tracks synthesize their soundtrack: a low fire rumble that follows the
firelight flicker, crackles timed to the sparks, and two crickets. The mix is
normalized to −23 LUFS.
