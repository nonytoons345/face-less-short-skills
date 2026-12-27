// Shared Remotion + PC GPU renderer for faceless-shorts v2.
// Automatically detects GPU availability; exits with code 4 (NO_HARDWARE_GPU) so capture.mjs
// cleanly falls back to Version 1 CPU rendering when no working GPU exists.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RUNTIME_DIR, findBinariesDir, findChrome, findFfmpeg, findRunnerRoot } from './env.mjs';
import { getGpuCapabilities } from './probe-gpu.mjs';

export const EXIT_NO_RUNNER = 3;
export const EXIT_NO_GPU = 4;

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

const BRIDGE_SNIPPET = `<script>(function(){
  if (window.__fsRemotionBridge) return; window.__fsRemotionBridge = true;
  var notified = false;
  function checkReady() {
    if (notified) return;
    if (!window.OP) { setTimeout(checkReady, 25); return; }
    if (OP.bootError) { notified = true; window.parent.postMessage({ type: 'fs-error', error: String(OP.bootError) }, '*'); return; }
    if (OP.ready === true) {
      notified = true;
      Promise.resolve(document.fonts && document.fonts.ready).then(function() {
        window.parent.postMessage({ type: 'fs-ready' }, '*');
      });
      return;
    }
    setTimeout(checkReady, 25);
  }
  window.addEventListener('message', function(ev) {
    if (!ev.data || ev.data.type !== 'fs-draw' || !window.OP || !OP.ready) return;
    try {
      OP.draw(ev.data.t);
      requestAnimationFrame(function() {
        requestAnimationFrame(function() {
          ev.source && ev.source.postMessage({ type: 'fs-drawn', id: ev.data.id }, '*');
        });
      });
    } catch (e) {
      ev.source && ev.source.postMessage({ type: 'fs-error', error: String(e && e.stack || e) }, '*');
    }
  });
  checkReady();
})();</script>`;

function serveProject(projectDir) {
  return new Promise((resolve) => {
    const resolvedRoot = path.resolve(projectDir);
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (process.env.DEBUG === '2') console.log('[http]', req.url);
      const rel = u === '/' ? 'index.html' : u.replace(/^\/+/, '');
      const f = path.resolve(resolvedRoot, rel);
      if (!f.startsWith(resolvedRoot) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        res.writeHead(404);
        res.end();
        return;
      }
      if (path.basename(f) === 'index.html') {
        let html = fs.readFileSync(f, 'utf8');
        if (!html.includes('__fsRemotionBridge')) {
          html = html.includes('</body>')
            ? html.replace('</body>', `${BRIDGE_SNIPPET}\n</body>`)
            : html + BRIDGE_SNIPPET;
        }
        res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
        res.end(html);
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(f)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function is3dProject(projectDir) {
  if (fs.existsSync(path.join(projectDir, 'src', 'core', 'engine.js'))) return true;
  const idx = path.join(projectDir, 'index.html');
  return fs.existsSync(idx) && fs.readFileSync(idx, 'utf8').includes('id="gl"');
}

function newestMtime(dir) {
  let max = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.name === 'node_modules' || entry.name === 'bundle-cache') continue;
    if (entry.isDirectory()) max = Math.max(max, newestMtime(full));
    else max = Math.max(max, fs.statSync(full).mtimeMs);
  }
  return max;
}

async function ensureBundle(bundleFn, runnerRoot) {
  const bundleDir = path.join(runnerRoot, 'bundle-cache');
  const stampFile = path.join(bundleDir, '.src-mtime');
  const srcMtime = newestMtime(path.join(RUNTIME_DIR, 'src'));
  if (fs.existsSync(path.join(bundleDir, 'index.html')) && fs.existsSync(stampFile)) {
    const cachedMtime = Number(fs.readFileSync(stampFile, 'utf8').trim() || 0);
    if (cachedMtime >= srcMtime) return bundleDir;
  }
  const nm = path.join(runnerRoot, 'node_modules');
  const serveUrl = await bundleFn({
    entryPoint: path.join(RUNTIME_DIR, 'src', 'index.ts'),
    outDir: bundleDir,
    enableCaching: true,
    webpackOverride: (cfg) => ({
      ...cfg,
      resolve: {
        ...(cfg.resolve || {}),
        modules: [nm, ...(cfg.resolve?.modules || ['node_modules'])],
      },
    }),
  });
  fs.writeFileSync(stampFile, String(srcMtime));
  return serveUrl;
}

async function main() {
  const args = process.argv.slice(2);
  const getArg = (name, def = null) => {
    const eq = args.find((a) => a.startsWith(`--${name}=`));
    if (eq) return eq.split('=').slice(1).join('=');
    const idx = args.indexOf(`--${name}`);
    return idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--') ? args[idx + 1] : def;
  };
  const hasFlag = (name) => args.includes(`--${name}`);

  const projectDir = path.resolve(getArg('project', process.cwd()));
  const outPath = path.resolve(projectDir, getArg('out', 'renders/video.mp4'));
  const fps = +(getArg('fps', process.env.FPS || 30));
  const preset = hasFlag('draft')
    ? 'draft'
    : hasFlag('cinema')
      ? 'cinema'
      : hasFlag('balanced')
        ? 'balanced'
        : getArg('preset', 'fast');

  const runnerRoot = findRunnerRoot();
  if (!runnerRoot) {
    console.error('Remotion runner not installed yet; falling back to Version 1 capture.');
    process.exit(EXIT_NO_RUNNER);
  }

  const chrome = findChrome();
  const ffmpeg = findFfmpeg(runnerRoot);
  const explicitGl = getArg('gl', null);
  const forceNoGpu = process.env.FACELESS_FORCE_NO_GPU === '1' || !!process.env.SOFTWARE_GL;

  if (forceNoGpu && !explicitGl) {
    console.log('[remotion] Software GL requested -> falling back to Version 1 CPU mode.');
    process.exit(EXIT_NO_GPU);
  }

  const caps = await getGpuCapabilities({
    runnerRoot,
    chrome,
    ffmpeg,
    forceReprobe: hasFlag('reprobe'),
  });

  if (!caps.hasHardwareGpu && !explicitGl) {
    console.log('[remotion] No hardware GPU detected -> falling back to Version 1 CPU mode.');
    process.exit(EXIT_NO_GPU);
  }

  const req = createRequire(path.join(runnerRoot, 'package.json'));
  const { bundle } = await import(pathToFileURL(req.resolve('@remotion/bundler')).href);
  const { selectComposition, renderMedia } = await import(pathToFileURL(req.resolve('@remotion/renderer')).href);

  const linesPath = path.join(projectDir, 'data', 'lines.json');
  if (!fs.existsSync(linesPath)) {
    throw new Error(`Missing ${linesPath}. Run voice.py + words.py (or estimate.py) first.`);
  }
  const linesData = JSON.parse(fs.readFileSync(linesPath, 'utf8'));
  const totalDur = Number(linesData.duration);
  const startSec = Number(getArg('start', 0));
  const endArg = getArg('end', null);
  const endSec = endArg != null ? Math.min(Number(endArg), totalDur) : totalDur;
  const durationSec = Math.max(0.1, endSec - startSec);

  const is3d = is3dProject(projectDir);
  const defaultConc = is3d ? caps.recommendedConcurrency.threeD : caps.recommendedConcurrency.twoD;
  const concurrency = Number(getArg('concurrency', defaultConc));
  const gl = explicitGl || caps.gl;

  const presetMap = {
    draft: { qs: '&preset=draft', jpegQuality: 78, crf: 26, x264Preset: 'ultrafast' },
    fast: { qs: '&preset=fast', jpegQuality: 86, crf: 20, x264Preset: 'veryfast' },
    balanced: { qs: '&preset=balanced', jpegQuality: 90, crf: 19, x264Preset: 'veryfast' },
    cinema: { qs: '&preset=cinema', jpegQuality: 94, crf: 18, x264Preset: 'medium' },
  };
  const cfg = presetMap[preset] || presetMap.fast;
  const fullQs = `${cfg.qs}${process.env.QS || ''}`;

  const binariesDirectory = findBinariesDir(runnerRoot);
  const hwEncoder = gl === 'swangle' ? null : caps.hwEncoder;

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const srv = await serveProject(projectDir);
  const port = srv.address().port;
  const hasMix = fs.existsSync(path.join(projectDir, 'data', 'mix.wav'));
  const inputProps = {
    projectUrl: `http://127.0.0.1:${port}/index.html`,
    audioUrl: hasMix ? `http://127.0.0.1:${port}/data/mix.wav` : '',
    qs: fullQs,
    startSec,
    durationSec,
    fps,
  };

  const gpuLabel = caps.adapters[0]?.name || gl;
  console.log(
    `[remotion-gpu] mode=${is3d ? '3D' : '2D'} gpu="${gpuLabel}" preset=${preset} gl=${gl} concurrency=${concurrency} fps=${fps} encoder=${hwEncoder || 'libx264'}`
  );

  const t0 = Date.now();
  try {
    const serveUrl = await ensureBundle(bundle, runnerRoot);
    const composition = await selectComposition({
      serveUrl,
      id: 'FacelessShort',
      inputProps,
      browserExecutable: chrome,
      chromiumOptions: { gl },
      binariesDirectory,
    });

    const useNativeHw = hwEncoder === 'h264_nvenc' || hwEncoder === 'h264_videotoolbox';
    const renderOpts = {
      composition,
      serveUrl,
      codec: 'h264',
      outputLocation: outPath,
      inputProps,
      concurrency,
      imageFormat: 'jpeg',
      jpegQuality: cfg.jpegQuality,
      ...(useNativeHw
        ? { hardwareAcceleration: 'if-possible' }
        : { hardwareAcceleration: 'disable', crf: cfg.crf, x264Preset: cfg.x264Preset }),
      overwrite: true,
      browserExecutable: chrome,
      chromiumOptions: { gl },
      binariesDirectory,
      timeoutInMilliseconds: +(process.env.REMOTION_TIMEOUT || 30000),
      ...(process.env.DEBUG ? { onBrowserLog: (l) => console.log(`[browser:${l.type}]`, l.text) } : {}),
      onProgress: ({ renderedFrames, encodedFrames, stitchStage }) => {
        const total = composition.durationInFrames;
        if (renderedFrames % 30 === 0 || renderedFrames === total) {
          process.stdout.write(`\r[remotion-gpu] ${stitchStage}: ${renderedFrames}/${total} rendered, ${encodedFrames}/${total} encoded`);
        }
      },
    };

    if (hwEncoder && (hwEncoder === 'h264_qsv' || hwEncoder === 'h264_amf')) {
      renderOpts.ffmpegOverride = ({ args: ffArgs }) => {
        const next = [];
        for (let i = 0; i < ffArgs.length; i++) {
          if (ffArgs[i] === '-c:v' && ffArgs[i + 1] === 'libx264') {
            next.push('-c:v', hwEncoder);
            i++;
          } else if (ffArgs[i] === '-preset' || ffArgs[i] === '-crf') {
            i++;
          } else {
            next.push(ffArgs[i]);
          }
        }
        return next;
      };
    }

    await renderMedia(renderOpts);
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`\n${outPath} (${composition.durationInFrames} frames, ${hasMix ? 'with data/mix.wav' : 'SILENT'}, ${secs} s via Remotion+GPU)`);
  } finally {
    srv.close();
  }
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
