#!/usr/bin/env node
// Cross-platform selftest across all 5 styles.
// Usage:
//   node scripts/selftest.mjs              all styles (voice + Remotion GPU or auto v1 fallback)
//   node scripts/selftest.mjs --no-voice   estimated timing (skip Kokoro/Whisper)
//   node scripts/selftest.mjs --legacy     test direct Chrome CDP fallback (v1 mode)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { facelessHome, findFfmpeg } from '../runtime/env.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FH = facelessHome();
const args = new Set(process.argv.slice(2));
const useVoice = !args.has('--no-voice');
const useLegacy = args.has('--legacy');

function findPython() {
  for (const p of [path.join(FH, 'venv', 'bin', 'python'), path.join(FH, 'venv', 'Scripts', 'python.exe')]) {
    if (fs.existsSync(p)) return p;
  }
  for (const cmd of ['python3', 'python']) {
    if (spawnSync(cmd, ['-c', 'import sys'], { stdio: 'ignore' }).status === 0) return cmd;
  }
  throw new Error('Python not found');
}

const py = findPython();
const ffmpeg = findFfmpeg();
const testRoot = path.join(os.homedir(), 'faceless-shorts', '_selftest');
fs.rmSync(testRoot, { recursive: true, force: true });
fs.mkdirSync(testRoot, { recursive: true });
const styles = fs
  .readdirSync(path.join(SKILL, 'styles'), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();
let fail = 0;

for (const style of styles) {
  const proj = path.join(testRoot, style);
  const t0 = Date.now();
  const mk = spawnSync(process.execPath, [path.join(SKILL, 'scripts', 'new_video.mjs'), style, style, '--dir', testRoot], {
    encoding: 'utf8',
  });
  if (mk.status !== 0) {
    console.log(`${style.padEnd(20)} FAILED to create`);
    fail = 1;
    continue;
  }

  const run = (cmd, cmdArgs, cwd = proj) => spawnSync(cmd, cmdArgs, { cwd, encoding: 'utf8' });
  const okStep = (r, label) => {
    if (r.status === 0) return true;
    fs.writeFileSync(path.join(proj, 'review', 'error.log'), `${label}\n${r.stdout || ''}\n${r.stderr || ''}`);
    return false;
  };

  let passed = true;
  if (useVoice) {
    passed =
      okStep(run(py, [path.join(SKILL, 'scripts', 'voice.py'), '.']), 'voice.py') &&
      okStep(run(py, [path.join(SKILL, 'scripts', 'words.py'), '.']), 'words.py');
  } else {
    passed = okStep(run(py, [path.join(SKILL, 'scripts', 'estimate.py'), '.']), 'estimate.py');
  }

  if (passed) {
    const chk = run(process.execPath, ['tools/capture.mjs', 'check']);
    fs.writeFileSync(path.join(proj, 'review', 'check.txt'), (chk.stdout || '') + (chk.stderr || ''));
    passed = chk.status === 0 && (chk.stdout || '').includes('CHECK OK');
  }
  if (passed) passed = okStep(run(process.execPath, ['tools/capture.mjs', 'cues']), 'cues');
  if (passed) passed = okStep(run(py, ['tools/mix.py', '.']), 'mix.py');
  if (passed) passed = okStep(run(process.execPath, ['tools/capture.mjs', 'sheet', 'review/all.jpg', '1', '8']), 'sheet');
  if (passed) {
    const vArgs = ['tools/capture.mjs', 'video', 'renders/selftest.mp4', '2', '6', '--draft'];
    if (useLegacy) vArgs.push('--legacy');
    passed = okStep(run(process.execPath, vArgs), 'video');
  }

  const mp4 = path.join(proj, 'renders', 'selftest.mp4');
  if (passed && fs.existsSync(mp4)) {
    let db = -99;
    if (ffmpeg) {
      const tmpWav = path.join(proj, 'review', 'selftest_audio.wav');
      const ex = spawnSync(ffmpeg, ['-v', 'error', '-y', '-i', mp4, '-vn', '-ac', '1', '-ar', '24000', tmpWav], {
        encoding: 'utf8',
      });
      if (ex.status === 0 && fs.existsSync(tmpWav)) {
        const buf = fs.readFileSync(tmpWav);
        let pos = 12;
        while (pos + 8 <= buf.length) {
          const id = buf.toString('ascii', pos, pos + 4);
          const sz = buf.readUInt32LE(pos + 4);
          if (id === 'data') {
            const end = Math.min(buf.length, pos + 8 + sz);
            let sumSq = 0;
            let cnt = 0;
            for (let i = pos + 8; i + 1 < end; i += 2) {
              const s = buf.readInt16LE(i) / 32768;
              sumSq += s * s;
              cnt++;
            }
            const rms = cnt ? Math.sqrt(sumSq / cnt) : 0;
            db = rms > 0 ? Math.round(20 * Math.log10(rms)) : -99;
            break;
          }
          pos += 8 + sz + (sz % 2);
        }
        try {
          fs.unlinkSync(tmpWav);
        } catch {}
      }
    } else {
      db = 0;
    }

    if (db > -50) {
      const secs = Math.round((Date.now() - t0) / 1000);
      console.log(`${style.padEnd(20)} ok, ${secs} s · sheet: ${path.join(proj, 'review', 'all.jpg')} · clip: ${mp4}`);
    } else {
      console.log(`${style.padEnd(20)} FAILED: clip is silent (${db} dB)`);
      fail = 1;
    }
  } else {
    console.log(`${style.padEnd(20)} FAILED (see ${path.join(proj, 'review', 'error.log')})`);
    fail = 1;
  }
}

console.log(fail === 0 ? 'SELFTEST PASSED' : `SELFTEST FAILED. Check ${testRoot}`);
process.exit(fail);
