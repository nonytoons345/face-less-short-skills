// Probes PC CPU, GPU VRAM, Chrome ANGLE GPU acceleration, and FFmpeg hardware video encoders.
// Exports getGpuCapabilities() with ~/.faceless-shorts/gpu-cache.json caching; also runnable as a CLI.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { facelessHome, findChrome, findFfmpeg, findRunnerRoot } from './env.mjs';

function detectGpuAdapters() {
  if (process.platform === 'win32') {
    const res = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-Command', 'Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM | ConvertTo-Json -Compress'],
      { encoding: 'utf8', timeout: 5000 }
    );
    if (res.status === 0 && res.stdout.trim()) {
      try {
        const raw = JSON.parse(res.stdout.trim());
        const arr = Array.isArray(raw) ? raw : [raw];
        return arr.map((a) => ({
          name: String(a.Name || 'Unknown GPU'),
          vramMB: a.AdapterRAM ? Math.round(Number(a.AdapterRAM) / (1024 * 1024)) : 0,
        }));
      } catch {}
    }
  }
  return [];
}

export function probeHardwareEncoder(ffmpegPath) {
  if (!ffmpegPath) return null;
  const enc = spawnSync(ffmpegPath, ['-hide_banner', '-encoders'], { encoding: 'utf8', timeout: 5000 });
  if (enc.status !== 0) return null;
  const out = enc.stdout || '';
  const candidates =
    process.platform === 'darwin'
      ? ['h264_videotoolbox']
      : ['h264_nvenc', 'h264_qsv', 'h264_amf'];
  for (const codec of candidates) {
    if (!out.includes(codec)) continue;
    const test = spawnSync(
      ffmpegPath,
      ['-v', 'error', '-f', 'lavfi', '-i', 'color=black:s=256x256:d=0.1', '-frames:v', '2', '-c:v', codec, '-f', 'null', '-'],
      { stdio: 'ignore', timeout: 8000 }
    );
    if (test.status === 0) return codec;
  }
  return null;
}

export async function getGpuCapabilities({
  runnerRoot = findRunnerRoot(),
  chrome = findChrome(),
  ffmpeg = findFfmpeg(runnerRoot),
  forceReprobe = false,
} = {}) {
  const fh = facelessHome();
  const cachePath = path.join(fh, 'gpu-cache.json');
  const maxAgeMs = 24 * 60 * 60 * 1000;

  if (!forceReprobe && fs.existsSync(cachePath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      if (
        cached &&
        Date.now() - cached.timestamp < maxAgeMs &&
        cached.platform === process.platform &&
        cached.chrome === chrome &&
        cached.ffmpeg === ffmpeg
      ) {
        return cached;
      }
    } catch {}
  }

  const cpus = os.cpus().length;
  const ramGb = +(os.totalmem() / 1024 ** 3).toFixed(1);
  const adapters = detectGpuAdapters();
  const maxVramMB = adapters.reduce((m, a) => Math.max(m, a.vramMB || 0), 0);
  const hasIntegratedOnly =
    adapters.length > 0 &&
    adapters.every((a) => /intel|uhd|hd graphics|microsoft basic|llvmpipe|swiftshader/i.test(a.name));

  let chromeGpu = {};
  let hasHardwareGpu = false;
  const preferredGl = process.platform === 'win32' || process.platform === 'darwin' ? 'angle' : 'angle-egl';

  if (runnerRoot && chrome) {
    try {
      const req = createRequire(path.join(runnerRoot, 'package.json'));
      const { getChromiumGpuInformation } = await import(
        pathToFileURL(req.resolve('@remotion/renderer').replace(/index\.js$/, 'test-gpu.js')).href
      );
      const info = await getChromiumGpuInformation({
        browserExecutable: chrome,
        chromiumOptions: { gl: preferredGl },
        indent: false,
        logLevel: 'error',
        timeoutInMilliseconds: 30000,
        onBrowserDownload: () => ({ version: null, onProgress: () => {} }),
        chromeMode: 'chrome-for-testing',
        onLog: () => {},
      });
      for (const item of info) {
        if (['Canvas', 'Compositing', 'WebGL', 'Rasterization', 'OpenGL'].includes(item.feature)) {
          chromeGpu[item.feature] = item.status;
        }
      }
      const webgl = chromeGpu.WebGL || '';
      const comp = chromeGpu.Compositing || '';
      hasHardwareGpu =
        /hardware|enabled/i.test(webgl) &&
        !/software|unavailable|disabled/i.test(webgl) &&
        !/software|unavailable|disabled/i.test(comp);
    } catch {
      hasHardwareGpu = false;
    }
  }

  const hwEncoder = hasHardwareGpu ? probeHardwareEncoder(ffmpeg) : null;
  const lowVram = maxVramMB > 0 ? maxVramMB <= 2048 : hasIntegratedOnly;
  const recommendedConcurrency = {
    threeD: hasHardwareGpu ? (lowVram ? 1 : Math.max(1, Math.min(Math.floor(cpus / 2), 3))) : 1,
    twoD: Math.max(1, Math.min(cpus, 4)),
  };

  const result = {
    timestamp: Date.now(),
    platform: process.platform,
    cpus,
    ramGb,
    chrome,
    ffmpeg,
    runnerRoot,
    adapters,
    maxVramMB,
    hasHardwareGpu,
    gl: hasHardwareGpu ? preferredGl : 'swangle',
    chromeGpu,
    hwEncoder,
    recommendedConcurrency,
  };

  try {
    fs.mkdirSync(fh, { recursive: true });
    fs.writeFileSync(cachePath, JSON.stringify(result, null, 2));
  } catch {}

  return result;
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const forceReprobe = process.argv.includes('--reprobe');
  const caps = await getGpuCapabilities({ forceReprobe });
  console.log(`CPU cores: ${caps.cpus} · RAM: ${caps.ramGb} GB · OS: ${caps.platform}`);
  if (caps.adapters.length) {
    console.log(`GPU adapters: ${caps.adapters.map((a) => `${a.name} (${a.vramMB} MB)`).join(', ')}`);
  }
  console.log(`Chrome: ${caps.chrome || 'NOT FOUND'}`);
  console.log(`FFmpeg: ${caps.ffmpeg || 'NOT FOUND'}`);
  console.log(`Remotion runner: ${caps.runnerRoot || 'NOT INSTALLED'}`);
  console.log(`Hardware GPU mode: ${caps.hasHardwareGpu ? `YES (gl=${caps.gl})` : 'NO (will auto-fallback to v1 CPU mode)'}`);
  console.log(`FFmpeg HW encoder: ${caps.hwEncoder || 'libx264 (CPU)'}`);
  console.log(`Recommended concurrency: 3D=${caps.recommendedConcurrency.threeD}, 2D=${caps.recommendedConcurrency.twoD}`);
  if (Object.keys(caps.chromeGpu).length) {
    console.log('Chrome GPU status:');
    for (const [k, v] of Object.entries(caps.chromeGpu)) console.log(`  ${k}: ${v}`);
  }
}
