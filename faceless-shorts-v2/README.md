# Faceless Shorts v2 — Remotion + PC GPU + Self-Updating Rule Book

Narrated faceless shorts (YouTube Shorts, TikTok, Reels) made 100% in code on your own computer: script, AI voice,
word-synced captions, animation, sound effects and music, rendered to MP4. No AI video, no API keys, no credits.

> **Version 1 Backup:** The original v1 skill is preserved untouched at `versions/faceless-shorts-v1/`.

**What's New in v2**
- **Remotion + PC GPU Rendering:** Parallel multi-tab Chromium frame building with ANGLE hardware GPU acceleration (`D3D11` / `Metal` / `EGL`) and automatic FFmpeg hardware encoder probing (`NVENC`, `QSV`, `AMF`, `VideoToolbox`, or `libx264`).
- **Automatic v1 CPU Fallback:** Automatically probes WebGL/GPU capabilities (`runtime/probe-gpu.mjs`). If no working hardware GPU exists (or `--legacy` is passed), it falls back cleanly to Version 1 direct Chrome CDP CPU capture.
- **Bundled FFmpeg & Cross-Platform Tools:** Includes `setup.mjs`, `new_video.mjs`, and `selftest.mjs` for Windows PowerShell, Git Bash, macOS, and Linux, and resolves Remotion's bundled `ffmpeg` automatically when system `ffmpeg` is absent from `PATH`.
- **Self-Updating `RULEBOOK.md`:** Mandatory production rule book read by every AI model before planning/building, with a self-update log for newly solved bugs and edge cases.

**Styles** (identical 5 styles, each with a style sheet, style guide, and working example project)
1. **Deep Dive 3D** (`deep-dive`) — Zack D. Films-like 3D "What happens if…?" explainers.
2. **Night File 3D** (`night-file`) — Unsolved mysteries and true crime in dark 3D rooms.
3. **Inside Out** (`inside-out`) — Flat 2D x-ray explainers.
4. **Stick Story** (`stick-story`) — Stick-figure survival steps.
5. **Paper Atlas** (`paper-atlas`) — History in cut paper and maps.

**Install & Verify**
```bash
node .agents/skills/faceless-shorts/scripts/setup.mjs
node .agents/skills/faceless-shorts/scripts/selftest.mjs
```
