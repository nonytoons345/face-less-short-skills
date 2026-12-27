#!/usr/bin/env node
// Cross-platform one-time setup (Windows PowerShell, macOS, Linux). Safe to re-run.
// Checks Node 22+, Chrome, installs shared Remotion GPU runner in ~/.faceless-shorts/remotion-runner,
// verifies FFmpeg (system or Remotion bundled), builds Python venv, downloads Kokoro + Whisper,
// and runs the GPU probe.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findChrome, findFfmpeg, facelessHome } from '../runtime/env.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FH = facelessHome();
const RUNNER = path.join(FH, 'remotion-runner');
const VENV = path.join(FH, 'venv');
const say = (k, v) => console.log(`${k.padEnd(14)} ${v}`);
let ok = true;

// 1. Node
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor >= 22) say('node', `ok (v${process.versions.node})`);
else { say('node', `MISSING or too old: need Node.js 22+ (found v${process.versions.node})`); ok = false; }

// 2. Chrome
const chrome = findChrome();
if (chrome) say('chrome', `ok (${chrome})`);
else { say('chrome', 'MISSING (install Google Chrome or set CHROME=/path/to/chrome)'); ok = false; }

// 3. Remotion GPU runner (use SKILL/runtime if node_modules present, else ~/.faceless-shorts/remotion-runner)
const localRuntime = path.join(SKILL, 'runtime');
const hasLocalRemotion = fs.existsSync(path.join(localRuntime, 'node_modules', '@remotion', 'renderer', 'package.json'));
const activeRunner = hasLocalRemotion ? localRuntime : RUNNER;
if (!hasLocalRemotion) {
  fs.mkdirSync(RUNNER, { recursive: true });
  for (const f of ['package.json', 'remotion.config.mjs', 'env.mjs', 'render.mjs', 'probe-gpu.mjs', 'studio.mjs']) {
    fs.copyFileSync(path.join(localRuntime, f), path.join(RUNNER, f));
  }
  fs.cpSync(path.join(localRuntime, 'src'), path.join(RUNNER, 'src'), { recursive: true });
  if (!fs.existsSync(path.join(RUNNER, 'node_modules', '@remotion', 'renderer', 'package.json'))) {
    console.log(`installing Remotion GPU runner into ${RUNNER}...`);
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const r = spawnSync(npmBin, ['install', '--no-audit', '--no-fund'], {
      cwd: RUNNER,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    if (r.status !== 0) ok = false;
  }
}
if (fs.existsSync(path.join(activeRunner, 'node_modules', '@remotion', 'renderer', 'package.json'))) {
  say('remotion', `ok (${activeRunner})`);
} else {
  say('remotion', `MISSING (run npm install in ${activeRunner})`);
  ok = false;
}

// 4. FFmpeg (system PATH or Remotion bundled compositor)
const ffmpegBin = findFfmpeg(activeRunner);
if (ffmpegBin) say('ffmpeg', `ok (${ffmpegBin})`);
else { say('ffmpeg', 'MISSING (install ffmpeg via winget/brew/apt)'); ok = false; }

// 5. Python env (~/.faceless-shorts/venv)
const hasUv = spawnSync('uv', ['--version'], { stdio: 'ignore' }).status === 0;
const pyVenv = process.platform === 'win32' ? path.join(VENV, 'Scripts', 'python.exe') : path.join(VENV, 'bin', 'python');
if (!fs.existsSync(pyVenv)) {
  console.log(`building the Python env in ${VENV}...`);
  if (hasUv) {
    let r = spawnSync('uv', ['venv', '--python', '3.11', VENV], { stdio: 'inherit' });
    if (r.status !== 0) r = spawnSync('uv', ['venv', VENV], { stdio: 'inherit' });
  } else {
    for (const cmd of ['python3.12', 'python3.11', 'python3.10', 'python3', 'python']) {
      const chk = spawnSync(cmd, ['-c', 'import sys; assert sys.version_info >= (3,10)'], { stdio: 'ignore' });
      if (chk.status === 0) { spawnSync(cmd, ['-m', 'venv', VENV], { stdio: 'inherit' }); break; }
    }
  }
}

const checkPkgs = 'import numpy, scipy, kokoro_onnx, faster_whisper';
if (fs.existsSync(pyVenv)) {
  if (spawnSync(pyVenv, ['-c', checkPkgs], { stdio: 'ignore' }).status !== 0) {
    if (hasUv) spawnSync('uv', ['pip', 'install', '--python', pyVenv, '-q', 'numpy', 'scipy', 'kokoro-onnx', 'faster-whisper'], { stdio: 'inherit' });
    else {
      spawnSync(pyVenv, ['-m', 'pip', 'install', '-q', '--upgrade', 'pip'], { stdio: 'inherit' });
      spawnSync(pyVenv, ['-m', 'pip', 'install', '-q', 'numpy', 'scipy', 'kokoro-onnx', 'faster-whisper'], { stdio: 'inherit' });
    }
  }
  if (spawnSync(pyVenv, ['-c', checkPkgs], { stdio: 'ignore' }).status === 0) say('python-env', `ok (${VENV})`);
  else { say('python-env', `BROKEN (try uv venv --python 3.11 ${VENV})`); ok = false; }

  if (spawnSync(pyVenv, [path.join(SKILL, 'scripts', 'voice.py'), '--download'], { stdio: 'inherit' }).status === 0) {
    say('voice', `ok (Kokoro, ${path.join(FH, 'kokoro')})`);
  } else { say('voice', 'model download FAILED'); ok = false; }

  // Never block setup on HuggingFace network calls: check local model folders and the offline hub cache only.
  const whisperCheck = [
    'from pathlib import Path',
    'import os',
    'from faster_whisper import WhisperModel',
    "fh = Path(os.environ.get('FACELESS_HOME', Path.home() / '.faceless-shorts'))",
    "for name in ('small.en', 'base.en', 'tiny.en'):",
    "    d = fh / f'whisper-{name}'",
    "    if all((d / f).exists() for f in ('config.json', 'tokenizer.json', 'vocabulary.txt', 'model.bin')):",
    "        WhisperModel(str(d), device='cpu', compute_type='int8', local_files_only=True)",
    '        print(name)',
    '        raise SystemExit(0)',
    'try:',
    "    WhisperModel('small.en', device='cpu', compute_type='int8', local_files_only=True)",
    "    print('small.en')",
    'except Exception:',
    '    raise SystemExit(1)',
  ].join('\n');
  const wr = spawnSync(pyVenv, ['-c', whisperCheck], { encoding: 'utf8', timeout: 120000 });
  if (wr.status === 0) {
    say('whisper', `ok (${(wr.stdout || 'cached').trim()})`);
  } else {
    say('whisper', 'not cached — words.py will use safe timing fallback (no network hang)');
  }
} else {
  say('python-env', 'MISSING (install Python 3.10+ or uv)');
  ok = false;
}

// 6. GPU probe (refreshes cache)
if (fs.existsSync(path.join(activeRunner, 'node_modules', '@remotion', 'renderer', 'package.json')) && chrome) {
  console.log('\n--- GPU Probe ---');
  spawnSync(process.execPath, [path.join(localRuntime, 'probe-gpu.mjs'), '--reprobe'], {
    stdio: 'inherit',
    env: { ...process.env, FACELESS_RUNTIME: activeRunner },
  });
}

if (ok) console.log('\nAll set');
else { console.log('\nFix the MISSING items above, then run setup.mjs again.'); process.exit(1); }
