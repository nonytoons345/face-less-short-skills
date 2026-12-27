# Faceless Shorts — Master Rule Book (Mandatory Read & Self-Updating)

> **ANY AI MODEL USING THIS SKILL MUST READ THIS RULE BOOK BEFORE PLANNING OR BUILDING.**
> Every rule here exists to guarantee cinema-grade shorts on the first pass and prevent repeating solved mistakes.
> When you encounter a **new** error, visual glitch, timing mismatch, or driver problem and solve it, you **MUST** append a new rule entry under [Learned Rules (Self-Updated)](#learned-rules-self-updated) using the Self-Update Protocol at the bottom.

---

## 1. Story, Voice & Timing Laws (Non-Negotiable)

1. **Talk like a friend, not a bullet list.** Write flowing conversational sentences with connectors (`"Well,"`, `"where"`, `"but"`, `"so"`, `"which means"`). Spell numbers as spoken (`"seven"`, not `"7"` in `text`—digits are fine in `caps`).
2. **A line in `script.json` is a CUT, not a sentence.** Split long sentences at natural pauses (commas, `"and"`, `"where"`) so the picture cuts every `1.5–3.5 s` while Kokoro speaks each whole sentence smoothly in one pass.
3. **Classic Retention Arc:**
   - **0–3 s Hook:** Visual shock or irresistible `"What if...?"` question.
   - **Escalation:** Show the mechanism step-by-step (`cut(i)`).
   - **Myth / Surprise:** Break an assumption (red X, reveal, x-ray cutaway).
   - **Twist (`"but if you…"`):** Raise the stakes cleanly without gore.
   - **Loop Ending:** Punchy final line that loops visually or verbally back to the hook.
4. **Word-Sync Discipline (`Wd`):** Never guess timestamps in seconds when a visual beat belongs to a spoken word. Always anchor reveals/impacts with `Wd('word', lineIndex)` and verify the word prefix exists in `script.json`.
5. **Caption Purity:**
   - `1–3` words per chunk (`2–5` in `night-file` typewriter), `|` separates chunks, `*` marks **at most ONE highlighted word** per chunk.
   - Each chunk's first word must match the spoken word at that cut (or `captions.js` will mis-time it).
   - Keep all hero faces, labels, and key action **above `y = 1250`** so captions (`y 1250–1550` depending on style) never overlap content.
6. **Accurate Facts, Zero Gore:** Health, science, history, and true-crime claims must be checked against primary/reliable sources and listed in `script.json` `"sources"`. Never show wounds, blood splatter on faces, or violence—represent danger through x-ray, glow, red alarm colour, or warning icons.

---

## 2. Visual & Rendering Laws (Pure Function of `t`)

1. **`OP.draw(t)` MUST be a pure function of time `t`.** Remotion renders frames in parallel across multiple browser tabs in arbitrary order (`frame 45`, `frame 12`, `frame 0` simultaneously). Never store mutable frame-to-frame state (`prevX`, `counter++`) outside `t`.
2. **One Visual Mode Per Shot:** If a character is in `xray` mode, the entire body (arms, neck, torso, legs) must be x-ray—never leave normal shirt sleeves on an x-ray skeleton.
3. **No Floating Props / No Premature Reveals:** If a hand picks up an object, attach it via `holding(...)` or bone/joint transform so it moves with the hand until released. Nothing appears before its cause.
4. **3D Camera Safety (`deep-dive`, `night-file`):**
   - Never place the camera inside a volumetric light glow cone (washes the whole frame flat).
   - Never leave seat backs, walls, or foreground props between the camera and the hero.
   - Camera must always move subtly (push-in, orbit, or drift via `lerp` + `eio`).
5. **Style Palette Lock:** Respect each style's `STYLE.md` palette strictly (e.g., `inside-out` = flat shapes with zero gradients/blur; `night-file` = 1 light source + red only for subject/evidence; `paper-atlas` = cut paper with edge + drop shadow).

---

## 3. Execution, GPU + Remotion & v1 Fallback Rules

1. **Automatic Dual-Mode Pipeline (Zero Manual Guessing):**
   - **GPU Available (Default):** `node tools/capture.mjs video ...` runs `runtime/render.mjs` using **Remotion + ANGLE hardware GPU** (`gl=angle` on Windows/macOS, `gl=angle-egl` on Linux) with JPEG frames (`quality 86–94`).
   - **No GPU Available (Automatic v1 Fallback):** If `probe-gpu.mjs` detects SwiftShader/no hardware WebGL, or `SOFTWARE_GL=1` / `FACELESS_FORCE_NO_GPU=1` / `--legacy` is set, `capture.mjs` **automatically falls back to Version 1 direct Chrome CDP + SwiftShader + `libx264` CPU capture** without failing.
2. **VRAM-Safe Concurrency Cap:**
   - Integrated / low-VRAM GPUs (`<= 2048 MB`, e.g., Intel HD/UHD Graphics): **always cap 3D concurrency to `1`** (`--concurrency=1`, auto-selected by `probe-gpu.mjs`) to prevent D3D11 context resets and VRAM exhaustion.
   - Discrete GPUs (`> 2048 MB`): `3D` uses `2–3` workers; `2D` uses up to `4` workers.
3. **Quality Presets (3D Styles):**
   - Default `--fast`: `res=0.75, aa=0, shadow=1024` (fast GPU render, crisp 1080×1920 2D captions/labels on top).
   - `--balanced`: `res=0.85, aa=2, shadow=1024`.
   - `--cinema`: `res=1, aa=4, shadow=2048` (exact v1 maximum fidelity).
   - `--draft`: `res=0.6, aa=0, shadow=1024` (quick review renders).
4. **Windows PowerShell Safety:** PowerShell execution policy often blocks `npm.ps1` / `npx.ps1`. Scripts must invoke `npm.cmd` (or `node` directly) on `win32`.
5. **FFmpeg Discovery Rule:** Never assume `ffmpeg` is on system `PATH`. Always resolve `ffmpeg` through `runtime/env.mjs` (`findFfmpeg()`) or `mix.py` (`find_ffmpeg()`), which checks `PATH` first and then Remotion's bundled `@remotion/compositor-*/ffmpeg(.exe)` binary.

---

## 4. Mandatory QA Gate (Never Skip)

Run in exact order before delivering any MP4:
1. `node tools/capture.mjs check` → must report `CHECK OK` and print the active `gpu ...` renderer.
2. `node tools/capture.mjs cues` → generates `data/cues.json`.
3. `SKILL/scripts/py tools/mix.py .` → generates `data/mix.wav` (verify voice + music + cues).
4. `node tools/capture.mjs sheet review/all.jpg 0.5 10` (or step `1` on slow CPU fallback) → **visually inspect the contact sheet image** and key full-size frames (`capture.mjs frames`) for:
   - caption collisions (`y 1250–1550`),
   - x-ray/real-world consistency,
   - camera framing & lighting,
   - word-sync timing.
5. `node tools/capture.mjs video renders/<name>.mp4` → verify final MP4 has audio (`mean_volume > -50 dB`) and plays cleanly.

---

## 5. Known Failure Modes & Instant Fixes

| Symptom | Root Cause | Verified Fix |
|---|---|---|
| `npm.ps1 cannot be loaded` on Windows | PowerShell script execution policy | Use `npm.cmd` / `node` directly (handled in `setup.mjs`). |
| `ffmpeg: command not found` in `capture.mjs` or `mix.py` | `ffmpeg` not on system `PATH` | Auto-resolved from `@remotion/compositor-*/ffmpeg.exe`; `mix.py` also reads `.wav` via `scipy`. |
| `h264_nvenc` listed in encoders but crashes on Intel/AMD | FFmpeg compiled with NVENC support even without NVIDIA card | `probe-gpu.mjs` runs a 2-frame test encode and falls back to `libx264` when NVENC/QSV/AMF fails. |
| 3D render stalls or D3D11 device lost on 1 GB iGPU | `concurrency >= 2` allocates multiple HalfFloat `EffectComposer` targets | `probe-gpu.mjs` caps `recommendedConcurrency.threeD = 1` when VRAM <= 2048 MB. |
| Half-rendered or stale WebGL frame in Remotion | Screenshot taken before WebGL/fonts flush | `render.mjs` bridge waits for `document.fonts.ready` + double `requestAnimationFrame`. |
| `Wd('word', i)` throws missing word | Word spelled differently in `script.json` or Whisper transcribed contraction | Match exact stem/prefix in `script.json` or run `words.py` and check `data/words.json`. |
| Captions appear a word early | `caps` chunk starts with a different word than spoken text | Start each `|` chunk with the same word spoken at that beat. |

---

## 6. Self-Update Protocol (How This Skill Gets Stronger)

Whenever you (any AI model running this skill) encounter a **new** problem not already listed in Section 5—such as a rendering artifact, Remotion timeout, Three.js shader bug, audio desync, Whisper word-match edge case, or OS/GPU driver quirk:
1. **Diagnose** the exact root cause (do not guess).
2. **Fix** it cleanly in the runtime/script/style code (or workflow).
3. **Verify** the fix with a concrete command (`check`, `selftest.mjs`, or frame inspection).
4. **Append** a concise, permanent rule under **Learned Rules (Self-Updated)** below using this exact format:
   `- **[YYYY-MM-DD] [Scope]** <What failed> → <Root cause> → <Permanent rule / fix>.`

---

## Learned Rules (Self-Updated)

- **[2026-12-19] [Windows / Runtime]** `ffmpeg` missing from `PATH` caused `mix.py` and v1 `capture.mjs` to fail on clean Windows installs even with Remotion installed → `mix.py` and `capture.mjs` only checked `'ffmpeg'` on `PATH` → Both `capture.mjs` and `mix.py` now resolve `@remotion/compositor-*/ffmpeg(.exe)` automatically (with `scipy.io.wavfile` `.wav` fallback in `mix.py`).
- **[2026-12-19] [Remotion / Bridge]** `FacelessBridge.tsx` threw `new Error` inside async `setTimeout`/`message` listeners and used single `requestAnimationFrame` → Async throws bypass React error boundaries and cause slow timeouts instead of immediate failure, while single rAF can race WebGL flush on iGPUs → Use `cancelRender(new Error(...))` and `document.fonts.ready` + double `requestAnimationFrame` in `render.mjs` bridge.
- **[2026-12-19] [GPU / Fallback]** Unconditional `gl: 'angle'` crashed or hung on GPU-less environments, while 3D `concurrency=2` overloaded 1 GB VRAM Intel iGPUs → No live hardware WebGL/VRAM check existed → `probe-gpu.mjs` now probes Chrome WebGL + VRAM + 2-frame FFmpeg encoder test, caps 3D concurrency to `1` on ≤2 GB VRAM, and automatically delegates to Version 1 CPU mode (`EXIT_NO_GPU=4`) when no hardware GPU exists.
- **[2026-12-19] [Scripts / Windows]** `words.py` crashed with `FileNotFoundError` when `ffprobe` was missing from `PATH` → `words.py` called `subprocess.run(['ffprobe', ...])` directly to measure `data/narration.wav` → Measure WAV duration with Python's built-in `wave` module (`wav_duration`) and resolve `ffmpeg`/`ffprobe` via Remotion's bundled `@remotion/compositor-*` directory when absent from `PATH`.
- **[2026-12-19] [Audio / Bundled FFmpeg]** `mix.py` failed with FFmpeg exit `-22` (`EINVAL`) when decoding audio with Remotion's bundled `ffmpeg.exe` → Remotion's stripped FFmpeg build omits the raw `f32le` muxer (`wav` muxer is supported) → Read `.wav` files directly with `scipy.io.wavfile` + `resample_poly`, and decode non-WAV audio via `-f wav` into `io.BytesIO`.
- **[2026-12-20] [Fallback / Bundled FFmpeg]** v1 legacy `image2pipe` in `capture.mjs` failed on Remotion's bundled `ffmpeg.exe` with `no decoder found for: none` → Stripped FFmpeg build cannot auto-probe `image2pipe` stream format without an explicit input codec → Always pass `-c:v mjpeg` before `-i -` on `image2pipe` and check `ff.on('close')` exit status.
- **[2026-12-24] [Whisper / Offline Cache]** `words.py` stalled for minutes contacting HuggingFace Hub even when `small.en` was already cached locally → `WhisperModel('small.en')` queries HF Hub metadata online by default → Always try `WhisperModel(..., local_files_only=True)` first and only fall back to online download if the local cache misses.
- **[2026-12-24] [Setup / Whisper]** `setup.mjs` hung for minutes on a clean machine when HuggingFace answered `429` → the setup check instantiated `WhisperModel('small.en')` with no timeout, which tries a network download even when an incomplete snapshot sits in `~/.cache/huggingface` → Check complete local model folders (`$FACELESS_HOME/whisper-{small.en,base.en,tiny.en}`) and the offline hub cache with a spawn timeout only, and report a non-blocking warning so `words.py` can use its safe inline timing fallback.
- **[2026-12-24] [Whisper / Local Model]** After `429 Too Many Requests` from HuggingFace, `local_files_only=True` still failed with `IncompleteSnapshotError` because the cached snapshot was missing `model.bin` → Download the missing model files from the same `resolve/main` URLs with ranged, parallel chunks and save them as a complete folder in `$FACELESS_HOME/whisper-tiny.en`; `words.py` now checks `FACELESS_WHISPER_MODEL` and `whisper-{small.en,base.en,tiny.en}` folders before the hub cache, so transcription works fully offline.
- **[2026-12-24] [Runtime / Remotion]** A stale runner in `~/.faceless-shorts/remotion-runner` could shadow the active skill's `runtime/node_modules` → `findRunnerRoot()` put the home runner ahead of `RUNTIME_DIR` → Prefer `RUNTIME_DIR` first, then `FACELESS_RUNTIME`, then the home runner, so the runtime executing the script always uses its own installed packages when present.
- **[2026-12-24] [QA / Timing]** Payoff labels keyed to the last word of a line flashed for under 0.2 s when the next shot cut at `L(i) - 0.08` and the Whisper word ended early → `tiny.en` word ends are coarse and a cut at the next line start leaves no dwell time → Hold payoff visuals at least ~0.5 s by starting the next shot slightly later (e.g. `cut(i) + 0.22`) or revealing the pill one word early, and keep side callouts inside `x = 1080` after camera punch-in (move joint left / shrink the red X) before rendering.
- **[2026-12-25] [Engine / Easing]** `if (eob(seg(lt, a, b)) > 0) drawCallout()` drew arrows/callouts at full opacity from the very first frame of a shot, long before their cue → `eob(0)` evaluates to `+2.22e-16` in IEEE doubles (`1 - 2.70158 + 1.70158`), so `> 0` is true while the scaled slip stays invisible → Make `eob` return exactly `0` for `t <= 0` in `src/core/lib.js` (or guard with `> 0.001`), and never gate an unscaled draw on `eob(seg(...)) > 0`.
- **[2026-12-25] [QA / Timing]** A shot's first 1–1.5 s was an empty background because the hero visual was keyed to a late keyword (`Wd('original', i)` sat 1.45 s after the cut) → keyword offsets from `cut_(i)` can be much larger than the line's first word → Pop the hero at `lt ≈ 0.15–0.3` on the cut and reserve `Wd(...)` for the second beat; check the first frame after every cut on the contact sheet.
- **[2026-12-25] [Render / Workflow]** The first full render of a 141 s (4,242-frame) short was killed at 10 min (exit 143) with no output file → `capture.mjs video` runs at ~3.7 fps on the Intel HD 520 iGPU (software libx264, concurrency 4) and needs ~19 min (1,143 s), and Remotion only writes the mp4 after all frames finish; the shell command had an explicit 10-minute timeout, so the process was terminated mid-render (~15 min wasted incl. restart) → For videos of 60 s or more, run the render in the background with NO timeout (or at least 40 min) and redirect output to a log file, estimate first with `frames / 4 ≈ minutes` (e.g. 4,242 frames ≈ 18–20 min on this PC), and never treat a timeout kill as a code bug or pass a short explicit timeout to the render command.
