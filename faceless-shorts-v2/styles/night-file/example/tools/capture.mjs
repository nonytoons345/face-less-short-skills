// Frame-exact capture via Remotion + PC GPU (with automatic Version 1 CPU/CDP fallback when no GPU is present).
//   node tools/capture.mjs check                         boot, check GPU renderer, list shots + captions, report errors
//   node tools/capture.mjs cues                          write data/cues.json (the sound cues, for tools/mix.py)
//   node tools/capture.mjs sheet review/all.jpg [step=0.5] [cols=9]   contact sheet, a frame every `step` s, time-stamped
//   node tools/capture.mjs frames review/full "1.2,8.4"  full-size JPEGs of those times
//   node tools/capture.mjs video renders/out.mp4 [start end] [--draft|--fast|--balanced|--cinema] [--legacy] [--concurrency=N] [--gl=angle|swangle] [--reprobe]
//   node tools/capture.mjs preview [--studio]            serve the project (or launch Remotion Studio with --studio)
// CHROME=/path/to/chrome overrides the browser.
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FPS = +(process.env.FPS || 30);
const CHROME = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe') : null,
].find((p) => p && fs.existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rawArgs = process.argv.slice(2);
const flags = new Set(rawArgs.filter((a) => a.startsWith('--')));
const [mode, ...rest] = rawArgs.filter((a) => !a.startsWith('--'));

function getOpt(name) {
  const eq = rawArgs.find((a) => a.startsWith(`--${name}=`));
  return eq ? eq.split('=').slice(1).join('=') : null;
}

function readSkillRoot() {
  const f = path.join(ROOT, 'data', '.skill-root');
  if (!fs.existsSync(f)) return null;
  const p = fs.readFileSync(f, 'utf8').trim();
  return p && fs.existsSync(p) ? p : null;
}

function findSkillScript(relPath) {
  const home = os.homedir();
  const fh = process.env.FACELESS_HOME || path.join(home, '.faceless-shorts');
  const sr = readSkillRoot();
  const candidates = [
    process.env.FACELESS_RUNTIME ? path.join(process.env.FACELESS_RUNTIME, relPath) : null,
    process.env.FACELESS_SKILL ? path.join(process.env.FACELESS_SKILL, 'runtime', relPath) : null,
    sr ? path.join(sr, 'runtime', relPath) : null,
    path.join(fh, 'remotion-runner', relPath),
    path.join(home, '.claude', 'skills', 'faceless-shorts', 'runtime', relPath),
    path.join(home, '.agents', 'skills', 'faceless-shorts', 'runtime', relPath),
    path.resolve(ROOT, '../../../runtime', relPath),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function findRunnerNodeModules() {
  const home = os.homedir();
  const fh = process.env.FACELESS_HOME || path.join(home, '.faceless-shorts');
  const sr = readSkillRoot();
  const dirs = [
    process.env.FACELESS_RUNTIME,
    process.env.FACELESS_SKILL ? path.join(process.env.FACELESS_SKILL, 'runtime') : null,
    sr ? path.join(sr, 'runtime') : null,
    path.join(fh, 'remotion-runner'),
    path.resolve(ROOT, '../../../runtime'),
  ].filter(Boolean);
  return dirs.find((d) => fs.existsSync(path.join(d, 'node_modules', '@remotion', 'renderer', 'package.json'))) || null;
}

function findFfmpeg() {
  if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0) return 'ffmpeg';
  const runner = findRunnerNodeModules();
  if (runner) {
    const scope = path.join(runner, 'node_modules', '@remotion');
    if (fs.existsSync(scope)) {
      for (const entry of fs.readdirSync(scope)) {
        if (!entry.startsWith('compositor-')) continue;
        const bin = path.join(scope, entry, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
        if (fs.existsSync(bin)) return bin;
      }
    }
  }
  return null;
}

function gpuFlags(forceSoftware = false) {
  if (forceSoftware || process.env.SOFTWARE_GL || process.env.FACELESS_FORCE_NO_GPU === '1') {
    return ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  }
  if (process.platform === 'win32') return ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'];
  if (process.platform === 'darwin') return ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'];
  return ['--ignore-gpu-blocklist'];
}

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

function serve(port = 0) {
  return new Promise((res) => {
    const srv = http.createServer((req, r) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const f = path.join(ROOT, u === '/' ? 'index.html' : u);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.writeHead(404);
        r.end();
        return;
      }
      r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(r);
    });
    srv.listen(port, '127.0.0.1', () => res(srv));
  });
}

async function openPage(port, extraQs = '', forceSoftware = false) {
  if (!CHROME) throw new Error('Chrome not found: install Google Chrome or set CHROME=/path/to/chrome');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-chrome-'));
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${prof}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--window-size=1080,1920',
      ...gpuFlags(forceSoftware),
      ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );
  let dbg;
  for (let i = 0; i < 200 && !dbg; i++) {
    try {
      dbg = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim();
    } catch {
      await sleep(100);
    }
  }
  if (!dbg) throw new Error('Chrome did not start');
  const qs = `${extraQs}${process.env.QS || ''}`;
  const r = await fetch(`http://127.0.0.1:${dbg}/json/new?${encodeURIComponent(`http://127.0.0.1:${port}/index.html?capture=1${qs}`)}`, {
    method: 'PUT',
  });
  const target = await r.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  let id = 0;
  const pend = new Map();
  const logs = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id);
      pend.delete(m.id);
      m.error ? p.rej(new Error(m.error.message)) : p.res(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      logs.push('EXCEPTION ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      logs.push('ERROR ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const i = ++id;
      pend.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const ev = async (expr) => {
    const x = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception?.description || x.exceptionDetails.text);
    return x.result.value;
  };
  await send('Runtime.enable');
  for (let i = 0; ; i++) {
    const st = await ev('window.OP ? (OP.bootError ? "ERR:" + OP.bootError : OP.ready) : false').catch(() => false);
    if (st === true) break;
    if (typeof st === 'string') throw new Error('boot failed: ' + st + '\n' + logs.join('\n'));
    if (i > 1200) throw new Error('boot timeout\n' + logs.join('\n'));
    await sleep(100);
  }
  const close = () => {
    try { ws.close(); } catch {}
    chrome.kill('SIGKILL');
    setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} }, 300);
  };
  return { ev, logs, close };
}

const jpg = (d) => Buffer.from(d.slice(d.indexOf(',') + 1), 'base64');
const FRAME = (t, q, label) =>
  `(() => { const d = OP.frame(${t}, ${q}); ${
    label
      ? `const cv = document.getElementById('cv'), c = cv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.fillStyle = '#000'; c.fillRect(0, 0, 250, 86); c.fillStyle = '#fff'; c.font = '700 60px sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('${(+t).toFixed(2)}', 14, 64); return cv.toDataURL('image/jpeg', ${q});`
      : 'return d;'
  } })()`;

const presetFlag = flags.has('--draft')
  ? 'draft'
  : flags.has('--cinema')
    ? 'cinema'
    : flags.has('--balanced')
      ? 'balanced'
      : 'fast';

let forceSoftwareFallback = Boolean(process.env.SOFTWARE_GL || process.env.FACELESS_FORCE_NO_GPU === '1');

if (mode === 'video' && !flags.has('--legacy')) {
  const renderScript = findSkillScript('render.mjs');
  const runnerRoot = findRunnerNodeModules();
  if (renderScript && runnerRoot) {
    const out = path.resolve(ROOT, rest[0] || 'renders/video.mp4');
    const rArgs = [renderScript, '--project', ROOT, '--out', out, '--fps', String(FPS), `--${presetFlag}`];
    if (rest[1]) rArgs.push('--start', rest[1]);
    if (rest[2]) rArgs.push('--end', rest[2]);
    const conc = getOpt('concurrency');
    const gl = getOpt('gl');
    if (conc) rArgs.push('--concurrency', conc);
    if (gl) rArgs.push('--gl', gl);
    if (flags.has('--reprobe')) rArgs.push('--reprobe');
    const res = spawnSync(process.execPath, rArgs, { stdio: 'inherit' });
    if (res.status === 0) process.exit(0);
    if (res.status === 4 || res.status === 3) {
      forceSoftwareFallback = res.status === 4;
      console.log('[capture] Switching automatically to Version 1 CPU pipeline.');
    } else {
      process.exit(res.status ?? 1);
    }
  } else {
    console.log('[capture] Remotion runner not set up yet; using Version 1 direct Chrome CDP capture.');
  }
}

if (mode === 'preview' && flags.has('--studio')) {
  const studioScript = findSkillScript('studio.mjs');
  if (!studioScript || !findRunnerNodeModules()) {
    console.error('Remotion Studio requires setup.mjs (Remotion runner not found).');
    process.exit(3);
  }
  const res = spawnSync(process.execPath, [studioScript, ROOT], { stdio: 'inherit' });
  process.exit(res.status ?? 1);
}

const srv = await serve(mode === 'preview' ? 8765 : 0);
const port = srv.address().port;
if (mode === 'preview') {
  console.log(`open http://127.0.0.1:${port}/  (Ctrl+C to stop)`);
} else {
  const P = await openPage(port, `&preset=${presetFlag}`, forceSoftwareFallback);
  try {
    const dur = await P.ev('OP.duration()');
    if (mode === 'check') {
      const gpu = await P.ev(`(() => {
        const c = document.createElement('canvas');
        const g = c.getContext('webgl2') || c.getContext('webgl');
        if (!g) return 'no-webgl';
        const ext = g.getExtension('WEBGL_debug_renderer_info');
        return ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER);
      })()`);
      console.log(`gpu ${gpu}`);
      console.log(`duration ${dur.toFixed(2)} s`);
      for (const s of await P.ev('OP.shots()')) {
        console.log(`${s.id.padEnd(5)} ${s.at.toFixed(2).padStart(6)} → ${s.end.toFixed(2).padStart(6)}  (${(s.end - s.at).toFixed(2)} s)  ${s.note}`);
      }
      console.log('captions:');
      for (const c of await P.ev('OP.captions()')) {
        console.log(`  ${c.s.toFixed(2).padStart(6)}–${c.e.toFixed(2).padEnd(6)} ${c.text}`);
      }
      let bad = 0;
      for (let t = 0; t < dur; t += 0.25) {
        try { await P.ev(`OP.draw(${t})`); } catch (e) { bad++; console.log(`ERROR at ${t.toFixed(2)}: ${e.message.split('\n')[0]}`); }
      }
      if (P.logs.length) console.log(P.logs.join('\n'));
      console.log(bad || P.logs.length ? 'CHECK FAILED' : 'CHECK OK');
    } else if (mode === 'cues') {
      const cues = await P.ev('OP.cues()');
      fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
      fs.writeFileSync(path.join(ROOT, 'data/cues.json'), JSON.stringify({ duration: dur, cues }, null, 1));
      console.log(`data/cues.json: ${cues.length} cues, ${dur.toFixed(2)} s`);
    } else if (mode === 'frames') {
      const dir = path.resolve(ROOT, rest[0] || 'review/frames');
      fs.mkdirSync(dir, { recursive: true });
      for (const t of (rest[1] || '0').split(',').map(Number)) {
        fs.writeFileSync(path.join(dir, `t${t.toFixed(2)}.jpg`), jpg(await P.ev(FRAME(t, 0.92))));
      }
      console.log(dir);
    } else if (mode === 'sheet') {
      const out = path.resolve(ROOT, rest[0] || 'review/all.jpg');
      const step = +(rest[1] || 0.5);
      const cols = +(rest[2] || 9);
      const times = [];
      for (let t = step / 2; t < dur; t += step) times.push(+t.toFixed(3));
      const rows = Math.ceil(times.length / cols);
      const tw = 216, th = 384, pad = 4;
      const sw = cols * tw + Math.max(0, cols - 1) * pad;
      const sh = rows * th + Math.max(0, rows - 1) * pad;
      await P.ev(`(() => {
        const s = document.createElement('canvas'); s.id = '__fs_sheet'; s.width = ${sw}; s.height = ${sh};
        const sc = s.getContext('2d'); sc.fillStyle = '#000'; sc.fillRect(0, 0, ${sw}, ${sh});
        window.__fsSheet = { s, sc };
      })()`);
      for (let idx = 0; idx < times.length; idx++) {
        const t = times[idx];
        const col = idx % cols, row = Math.floor(idx / cols);
        const x = col * (tw + pad), y = row * (th + pad);
        await P.ev(`(() => {
          OP.draw(${t});
          const cv = document.getElementById('cv'), c = cv.getContext('2d');
          c.setTransform(1,0,0,1,0,0); c.fillStyle = '#000'; c.fillRect(0, 0, 250, 86);
          c.fillStyle = '#fff'; c.font = '700 60px sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
          c.fillText('${t.toFixed(2)}', 14, 64);
          window.__fsSheet.sc.drawImage(cv, ${x}, ${y}, ${tw}, ${th});
        })()`);
      }
      const dataUrl = await P.ev(`window.__fsSheet.s.toDataURL('image/jpeg', 0.88)`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, jpg(dataUrl));
      console.log(`${out} (${times.length} frames, every ${step} s)`);
    } else if (mode === 'video') {
      const ffmpeg = findFfmpeg();
      if (!ffmpeg) throw new Error('ffmpeg not found (install ffmpeg or run setup.mjs for bundled Remotion ffmpeg)');
      const out = path.resolve(ROOT, rest[0] || 'renders/video.mp4');
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const mix = path.join(ROOT, 'data/mix.wav');
      const hasMix = fs.existsSync(mix);
      const a0 = rest[1] ? +rest[1] : 0;
      const a1 = rest[2] ? Math.min(+rest[2], dur) : dur;
      const n = Math.round((a1 - a0) * FPS);
      const ff = spawn(
        ffmpeg,
        [
          '-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
          ...(hasMix ? ['-ss', String(a0), '-t', String(a1 - a0), '-i', mix] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']),
          '-map', '0:v', '-map', '1:a',
          '-c:v', 'libx264', '-preset', flags.has('--draft') ? 'ultrafast' : 'veryfast',
          '-crf', flags.has('--draft') ? '28' : '18', '-pix_fmt', 'yuv420p',
          '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out,
        ],
        { stdio: ['pipe', 'inherit', 'inherit'] }
      );
      let ffErr = null;
      ff.on('error', (e) => { ffErr = e; });
      ff.stdin.on('error', (e) => { ffErr = ffErr || e; });
      const ffDone = new Promise((res) => ff.on('close', (code) => res(code)));
      const t0 = Date.now();
      for (let i = 0; i < n && !ffErr; i++) {
        const b = jpg(await P.ev(FRAME(a0 + i / FPS, flags.has('--draft') ? 0.8 : 0.93)));
        if (!ff.stdin.write(b)) await new Promise((r) => ff.stdin.once('drain', r));
        if (i % 150 === 0) process.stdout.write(`\r${i}/${n} frames`);
      }
      ff.stdin.end();
      const ffCode = await ffDone;
      if (ffCode !== 0 || ffErr) throw new Error(`ffmpeg failed (code ${ffCode}): ${ffErr?.message || ''}`);
      console.log(`\r${out} (${n} frames, ${hasMix ? 'with data/mix.wav' : 'SILENT: no data/mix.wav'}, ${((Date.now() - t0) / 1000).toFixed(0)} s, v1-legacy)`);
    } else {
      console.log('modes: check · cues · sheet · frames · video · preview');
    }
  } finally {
    P.close();
    srv.close();
  }
}
