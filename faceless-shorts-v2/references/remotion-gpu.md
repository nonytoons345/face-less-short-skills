# Remotion + PC GPU Rendering Architecture (`faceless-shorts` v2)

`faceless-shorts` v2 preserves 100% of the v1 script format, Kokoro voice, Whisper word timing, `mix.py` sound, 5 visual styles, and `window.OP.draw(t)` shot API, while upgrading capture & encoding to **Remotion + PC GPU acceleration** with **automatic Version 1 CPU fallback** on machines without a hardware GPU.

## Dual-Mode Execution
1. **Hardware GPU Detected (Default):**
   - **Remotion Parallel Workers (`concurrency`):** Distributes frames across parallel Chromium tabs instead of a serial 1-frame-at-a-time CDP loop.
   - **Zero `canvas.toDataURL()` Base64 Bottleneck:** Remotion captures composited frames directly without main-thread base64 JPEG serialization over WebSocket JSON.
   - **ANGLE PC GPU Acceleration:** Uses `gl: 'angle'` (Direct3D 11 on Windows, Metal on macOS) or `gl: 'angle-egl'` (Linux) so WebGL and 2D Canvas run on the system GPU.
   - **VRAM-Aware Concurrency:** `probe-gpu.mjs` inspects adapter VRAM and caps 3D concurrency to `1` on ≤2 GB VRAM iGPUs (such as Intel HD/UHD) and `2–3` on discrete GPUs; 2D styles default to `min(cpus, 4)`.
   - **Hardware Video Encoding:** Runs a 2-frame probe on `h264_nvenc`, `h264_qsv`, `h264_amf`, or `h264_videotoolbox` and falls back to multi-threaded `libx264` if unsupported by the GPU driver.
2. **No Hardware GPU Detected (Automatic v1 Fallback):**
   - When `probe-gpu.mjs` sees SwiftShader / disabled WebGL, or `--legacy` / `SOFTWARE_GL=1` / `FACELESS_FORCE_NO_GPU=1` is set, `capture.mjs` automatically switches to the **Version 1 direct Chrome CDP** pipeline so nothing crashes.

## 3D Quality Presets (`engine.js`)
- `--fast` (default): `res=0.75, aa=0, shadow=1024` (810×1440 3D buffer upscaled onto crisp 1080×1920 2D overlays/captions; skips disabled `UnrealBloomPass`/`BokehPass`).
- `--balanced`: `res=0.85, aa=2, shadow=1024`.
- `--cinema`: `res=1, aa=4, shadow=2048` (exact v1 maximum fidelity).
- `--draft`: `res=0.6, aa=0, shadow=1024` (fast review render).

## Shared Runtime Location
Remotion packages (`remotion@4.0.548`, `@remotion/renderer`, `@remotion/bundler`, `@remotion/cli`) live **once** in `~/.faceless-shorts/remotion-runner` (or `FACELESS_RUNTIME` / `SKILL/runtime`), keeping every project in `~/faceless-shorts/<name>/` clean of `node_modules`.

## CLI Flags (`node tools/capture.mjs video`)
- `node tools/capture.mjs video renders/out.mp4` — auto GPU + Remotion (`--fast`) or auto v1 CPU fallback
- `node tools/capture.mjs video renders/out.mp4 --balanced` / `--cinema` / `--draft`
- `node tools/capture.mjs video renders/out.mp4 --concurrency=2` — override worker count
- `node tools/capture.mjs video renders/out.mp4 --gl=swangle` — force software GL inside Remotion
- `node tools/capture.mjs video renders/out.mp4 --legacy` — force Version 1 direct Chrome CDP pipeline
- `node tools/capture.mjs video renders/out.mp4 --reprobe` — refresh `~/.faceless-shorts/gpu-cache.json`
