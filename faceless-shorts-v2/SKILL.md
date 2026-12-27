---
name: faceless-shorts
description: Make narrated faceless YouTube Shorts / TikToks / Reels fully in code on the user's computer, with a free local AI voice and word-synced captions, $0. Five styles - Deep Dive 3D (Zack D. Films-like 3D "what happens if" body/science explainers), Night File 3D (unsolved mysteries, true crime), Inside Out (flat 2D x-ray explainers), Stick Story (stick-figure "what would you do if" survival steps), Paper Atlas (history in cut paper with maps). Powered in v2 by Remotion + automatic PC GPU rendering (with automatic v1 CPU fallback when no GPU is present) and a self-updating RULEBOOK.md. Use whenever someone wants a faceless short, a what-if or what-happens-if explainer, a Zack D. Films style video, a mystery or true-crime short, a stick-figure story, a history short, or a video in one of these styles, even from just a topic.
---

# Faceless Shorts (v2 — Remotion + PC GPU + Rule Book)

You make a finished vertical short from a topic: script, voice, word-synced captions, animated shots, sound and
music, rendered to MP4. **Everything is code**: canvas / WebGL drawing, **Remotion + PC GPU parallel frame building**
(with **automatic Version 1 Chrome CDP CPU fallback** if no working GPU exists), ffmpeg, a local Kokoro voice,
local Whisper word timing, numpy sound. No AI images or video, no API keys, no credits.
`SKILL` = the folder this file is in. Projects live in `~/faceless-shorts/<short-name>/`.

> **MANDATORY PRE-READ:** Before planning or building any video, read **[RULEBOOK.md](./RULEBOOK.md)** in full,
> then read the chosen style's **`styles/<style>/STYLE.md`**. Whenever you solve a new bug or problem, append the fix to
> `RULEBOOK.md` under `Learned Rules (Self-Updated)` so the skill continuously improves.
> See [references/remotion-gpu.md](./references/remotion-gpu.md) for GPU flags, presets, and concurrency tuning.

| style | what it makes | length · aspect |
|---|---|---|
| **Deep Dive 3D** `deep-dive` | the flagship, Zack D. Films-like: sculpted 3D people in sunlit sets, glowing x-ray bodies, camera journeys through blood vessels, shallow focus. "What happens if…?" body and science | 30-45 s · 9:16 |
| **Night File 3D** `night-file` | unsolved mysteries / true crime: dark 3D places with one light, faceless people (the subject glows red), typewriter dates, case-file inserts | 30-45 s · 9:16 |
| **Inside Out** `inside-out` | flat 2D "What happens if…?" explainer: a simple hero, x-ray cutaways, bold 1-3 word captions, punchy cuts | 25-40 s · 9:16 |
| **Stick Story** `stick-story` | "What would you do if…?" survival steps: stick people with acting eyes, flat rooms day/night, gold step cards | 30-45 s · 9:16 |
| **Paper Atlas** `paper-atlas` | history in cut paper: parchment maps, crimson routes, gold date ribbons, period figures | 30-45 s · 9:16 |

Which style: body / health / science "what happens if" → **Deep Dive 3D** (or **Inside Out** for a lighter, faster 2D
look) · creepy, unexplained, true crime, "this happened in 1971" → **Night File 3D** · survival, life hacks, "here's what
you do" → **Stick Story** · a historical event, "how X happened" → **Paper Atlas**. If it isn't obvious, ask once.

Each style = `styles/<style>/style-sheet.png` (the look in one image, drawn by the style's own code) + `STYLE.md` (the rules + the engine manual) +
`example/` (a complete project that renders as-is). **Read both `RULEBOOK.md` and the style's `STYLE.md` in full before planning.**

## 0. First use on a computer
Run `node SKILL/scripts/setup.mjs` (PowerShell / Git Bash / macOS / Linux) or `bash SKILL/scripts/setup.sh` until it prints **All set**
(checks Node 22+, Chrome, installs the shared Remotion GPU runner in `~/.faceless-shorts/remotion-runner` with bundled ffmpeg,
builds `~/.faceless-shorts/venv`, downloads Kokoro ~340 MB + Whisper small.en ~0.5 GB, and probes PC GPU / VRAM).
Install anything missing the free, official way, and ask before anything that needs a password.
Then `node SKILL/scripts/selftest.mjs` (or `bash SKILL/scripts/selftest.sh`) must print **SELFTEST PASSED**:
open the contact sheet and clip it names and look at them.

## 1. Intake (ONE message, defaults filled in)
Ask only what's unknown, all at once: topic (or "you pick 3 ideas"), a link to a short whose format they like (optional),
length (default ~30 s), voice (`SKILL/scripts/py SKILL/scripts/voice.py --list`; default `am_michael`), voiceover mode:
**AI voice** (default) · **their own recording** (they record after seeing the script; `words.py --audio`) ·
**captions-only** (no voice yet; `estimate.py`), music (built-in bed · none · their own royalty-free file), end line / handle.
"Just go" = the defaults.

## 2. The plan (ONE screen, then wait)
Show: title · the full narration, one line per cut, with its caption chunks (`WHAT IF *YOU | SWALLOW *GUM?`) · the shot list,
one line each (what we see, what moves, which word it lands on) · new components you'll add to the kit, if any · facts and
their sources. Ask **"Build it?"** and wait.

**Script rules.** Write it the way a person actually talks to a friend: full, flowing sentences with connecting words
("Well,", "where", "but", "so", "which means"), not a list of short caption-like statements. ~90-110 words for 35 s.
**A line is a CUT, not a sentence**: split each sentence into 1-3 lines at natural pauses (commas, "and", "where"), so
the picture changes every 1.5-3.5 s while the voice keeps flowing (voice.py speaks each whole sentence in one pass).
Shape: hook question, then escalation, a myth or surprise, a twist ("but if you…"), a punchy last line that loops.
Write numbers as they're said ("seven"). Read it out loud in your head: if it sounds like captions, rewrite it.
Original writing only: take a format you like, never another creator's script or shots. Every fact is checked against a
reliable source (list them in `script.json` "sources"). Health topics: accurate, no gore, no scary misinformation.

## 3. Build
1. `node SKILL/scripts/new_video.mjs <style> <short-name>` (or `bash SKILL/scripts/new_video.sh ...`) copies the example into `~/faceless-shorts/<short-name>/`.
2. Write `script.json` (lines + caps + gaps; see STYLE.md).
3. Timing: `SKILL/scripts/py SKILL/scripts/voice.py <proj>` then `SKILL/scripts/py SKILL/scripts/words.py <proj>`
   (own recording: `words.py <proj> --audio their.m4a`; captions-only: `estimate.py <proj>`).
4. Rewrite `src/shots.js`: one shot per line (or two for long lines), each placed with `cut(i)` and its key moments on
   words with `Wd('word', line)`. Reuse the kit (`src/core/kit.js`); add new components there, in the style's look.
   Keep `draw(t)` strictly a pure function of `t` (Remotion renders frames in parallel).
5. In the project: `node tools/capture.mjs check` (must say CHECK OK and show GPU renderer) → `node tools/capture.mjs cues` →
   `SKILL/scripts/py tools/mix.py .` → QA (section 4) → `node tools/capture.mjs video renders/<name>.mp4`.
   - With a working GPU: uses **Remotion + ANGLE PC GPU** (`--fast` default; `--balanced` or `--cinema` for higher 3D quality).
   - Without a working GPU: automatically falls back to **Version 1 Chrome CDP CPU** mode (or force with `--legacy`).
   Iterating on one shot: `node tools/capture.mjs frames review/f "4.2,4.6"` and look, or `node tools/capture.mjs preview --studio`.

## 4. QA: never show a frame you haven't looked at
`node tools/capture.mjs sheet review/all.jpg 0.5 10` (a frame every 0.5 s, time-stamped) and read the whole sheet, then key
frames full size. For every frame ask:
- **Does it make sense?** One visual mode per shot: if the body is x-ray, ALL of it is x-ray (no shirt sleeves on an x-ray
  body). Props move with whatever holds them (gum stays in the hand until the hand reaches the mouth). Nothing appears before
  its cause.
- **Does it match the narration at that moment?** The picture changes just before its line; reveals land on their word.
- **Is anything colliding?** Moving things never cross labels, pills, the caption zone (y 1250-1550) or each other by accident.
- **Captions:** 1-3 words, exactly one yellow word, spelled right, on the word being said, readable on a phone.
- **Style sheet:** only the palette, flat shapes, x-ray views in cyan, danger in red.
- **Sound:** voice clear over the music; effects soft (no harsh ticks or beeps).
Fix, re-render the sheet, re-check. Tell the user what you caught and fixed.

## 5. Deliver
Open the MP4 for the user. Also give: a share copy if > 35 MB (`ffmpeg -i in.mp4 -c:v libx264 -crf 21 -preset slow -c:a aac
-b:a 160k -movflags +faststart share.mp4`), the best cover frame (`capture.mjs frames`), a title, a caption and 5-8 hashtags.
For own-recording mode, also give them the script with each line's timing to read against. Offer one round of precise changes
and re-render only what changed.

## Adding a new style (when the user asks)
Make `styles/<new-style>/` with `style-sheet.png`, `STYLE.md` (same sections as Inside Out: look rules, palette, format,
engine/kit map, components, shot anatomy, cue types, QA pitfalls) and a complete `example/`. Copy Inside Out's
`tools/`, `index.html`, `src/main.js`, `src/core/{lib,timing,captions}.js`, then build the new look's kit and shots. The
shared scripts (voice, words, estimate, new_video, selftest) work unchanged. Add a row to the table above and run
`selftest.mjs` until every style passes.

## 3D styles (Deep Dive, Night File)
They render real 3D with three.js in Chromium via **Remotion + ANGLE PC GPU** (`--fast` default: 75% internal 3D scale upscaled onto crisp 1080×1920 2D overlays/captions, `aa=0`, `shadow=1024`, concurrency auto-capped by GPU VRAM). Use `--balanced` (`res=0.85, aa=2`) or `--cinema` (`res=1, aa=4, shadow=2048`) for maximum sharpness. If a machine has no working GPU driver, `capture.mjs` automatically falls back to **Version 1 CPU mode** (`SOFTWARE_GL=1`, `libx264`, direct Chrome CDP; QA with `sheet review/all.jpg 1 10` first). Their STYLE.md files list the 3D API.

## Never
Generate images or video with AI; spend the user's money or credits; copy another creator's script, shots or frames;
overwrite a user's project without asking; ship a frame you haven't looked at; ignore `RULEBOOK.md`.
