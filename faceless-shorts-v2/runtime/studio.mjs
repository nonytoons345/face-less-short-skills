// Launches Remotion Studio pointing at a faceless-shorts project.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { RUNTIME_DIR, findRunnerRoot } from './env.mjs';

const projectDir = path.resolve(process.argv[2] || process.cwd());
const runnerRoot = findRunnerRoot();
if (!runnerRoot) {
  console.error('Remotion runner not installed yet. Run scripts/setup.mjs (or setup.sh).');
  process.exit(3);
}

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};
const resolvedRoot = path.resolve(projectDir);
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.resolve(resolvedRoot, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
  if (!f.startsWith(resolvedRoot) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(f)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
const lines = JSON.parse(fs.readFileSync(path.join(projectDir, 'data', 'lines.json'), 'utf8'));
const hasMix = fs.existsSync(path.join(projectDir, 'data', 'mix.wav'));
const props = JSON.stringify({
  projectUrl: `http://127.0.0.1:${port}/index.html`,
  audioUrl: hasMix ? `http://127.0.0.1:${port}/data/mix.wav` : '',
  qs: '&preset=fast',
  startSec: 0,
  durationSec: Number(lines.duration) || 30,
  fps: 30,
});
const cliBin = path.join(runnerRoot, 'node_modules', '.bin', process.platform === 'win32' ? 'remotion.cmd' : 'remotion');
const child = spawn(cliBin, ['studio', path.join(RUNTIME_DIR, 'src', 'index.ts'), '--props', props], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
child.on('exit', (code) => {
  srv.close();
  process.exit(code ?? 0);
});
