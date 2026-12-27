// Shared path & binary discovery for the faceless-shorts Remotion + GPU runtime.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const RUNTIME_DIR = path.dirname(fileURLToPath(import.meta.url));

export function facelessHome() {
  return process.env.FACELESS_HOME || path.join(os.homedir(), '.faceless-shorts');
}

export function findRunnerRoot() {
  const fh = facelessHome();
  // Prefer the runtime that is actually executing this file when it has its own node_modules,
  // so a stale copy in ~/.faceless-shorts/remotion-runner can never shadow the active skill runtime.
  const candidates = [
    RUNTIME_DIR,
    process.env.FACELESS_RUNTIME,
    path.join(fh, 'remotion-runner'),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'node_modules', '@remotion', 'renderer', 'package.json'))) {
      return dir;
    }
  }
  return null;
}

export function findChrome() {
  return [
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
  ].find((p) => p && fs.existsSync(p)) || null;
}

export function findBinariesDir(runnerRoot) {
  if (!runnerRoot) return null;
  const remotionScope = path.join(runnerRoot, 'node_modules', '@remotion');
  if (!fs.existsSync(remotionScope)) return null;
  for (const entry of fs.readdirSync(remotionScope)) {
    if (!entry.startsWith('compositor-')) continue;
    const dir = path.join(remotionScope, entry);
    const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
    if (fs.existsSync(path.join(dir, exe))) return dir;
  }
  return null;
}

export function findFfmpeg(runnerRoot = findRunnerRoot()) {
  const probe = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  if (probe.status === 0) return 'ffmpeg';
  const binDir = findBinariesDir(runnerRoot);
  if (binDir) {
    const exe = path.join(binDir, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}
