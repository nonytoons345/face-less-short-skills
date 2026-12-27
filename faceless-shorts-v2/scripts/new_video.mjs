#!/usr/bin/env node
// Cross-platform project creator (Windows PowerShell, macOS, Linux).
// Usage:
//   node scripts/new_video.mjs <style> <short-name> [--dir <parent>]
//   node scripts/new_video.mjs --list
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stylesDir = path.join(SKILL, 'styles');
const styles = fs
  .readdirSync(stylesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const args = process.argv.slice(2);
if (args[0] === '--list') {
  for (const s of styles) console.log(s);
  process.exit(0);
}

const usage = `usage: node scripts/new_video.mjs <style> <short-name> [--dir <parent>] (styles: ${styles.join(' ')})`;
const positional = [];
let parent = path.join(os.homedir(), 'faceless-shorts');

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir') {
    parent = args[++i];
    if (!parent) {
      console.error(usage);
      process.exit(2);
    }
  } else if (args[i].startsWith('-')) {
    console.error(`unknown option ${args[i]}\n${usage}`);
    process.exit(2);
  } else {
    positional.push(args[i]);
  }
}

const [style, name] = positional;
if (!style || !name) {
  console.error(usage);
  process.exit(2);
}

const src = path.join(stylesDir, style, 'example');
if (!fs.existsSync(src)) {
  console.error(`no style '${style}' (${usage})`);
  process.exit(2);
}

const dst = path.resolve(parent, name);
if (fs.existsSync(dst)) {
  console.error(`${dst} already exists: pick another name`);
  process.exit(2);
}

fs.mkdirSync(parent, { recursive: true });
fs.cpSync(src, dst, { recursive: true });
fs.mkdirSync(path.join(dst, 'renders'), { recursive: true });
fs.mkdirSync(path.join(dst, 'review'), { recursive: true });
fs.mkdirSync(path.join(dst, 'data'), { recursive: true });
fs.writeFileSync(path.join(dst, 'data', '.skill-root'), SKILL, 'utf8');
for (const f of ['data/narration.wav', 'data/mix.wav']) {
  const p = path.join(dst, f);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

console.log(dst);
console.log(`style: ${style}. Read ${path.join(SKILL, 'RULEBOOK.md')} and ${path.join(stylesDir, style, 'STYLE.md')}, then rewrite script.json + src/shots.js`);
