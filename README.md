# Faceless Shorts Skills

Two free, local-first skills for making narrated vertical videos for YouTube Shorts, TikTok, and Reels. Both versions include five visual styles, example projects, voice generation, word-timed captions, and video rendering. They do not require paid AI APIs or credits.

## Choose a version

| Version | Rendering | Setup |
| --- | --- | --- |
| [v1](./faceless-shorts-v1/) | Chrome capture and FFmpeg | Git Bash; Node.js 22+, Python 3.10+, Chrome, and FFmpeg |
| [v2](./faceless-shorts-v2/) | Remotion with GPU acceleration when available; automatic v1 CPU fallback | Node.js 22+, Python 3.10+, and Chrome; setup can use Remotion's bundled FFmpeg |

Both versions provide **Deep Dive 3D**, **Night File 3D**, **Inside Out**, **Stick Story**, and **Paper Atlas**. Choose one version to install: both use the skill name `faceless-shorts`, so installing both into the same skills folder would overwrite one with the other.

## Install

Clone this repository, then copy the version you want into a skill directory recognized by your AI tool. For example, Claude Code uses `~/.claude/skills/`; tools supporting Agent Skills may use a project-level `.agents/skills/` directory.

### Windows PowerShell — v2

```powershell
git clone https://github.com/nonytoons345/faceless-shorts-skills.git
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
Copy-Item -Recurse .\faceless-shorts-skills\faceless-shorts-v2 "$HOME\.claude\skills\faceless-shorts"
node "$HOME\.claude\skills\faceless-shorts\scripts\setup.mjs"
node "$HOME\.claude\skills\faceless-shorts\scripts\selftest.mjs"
```

### macOS / Linux — v2

```bash
git clone https://github.com/nonytoons345/faceless-shorts-skills.git
mkdir -p ~/.claude/skills
cp -R faceless-shorts-skills/faceless-shorts-v2 ~/.claude/skills/faceless-shorts
node ~/.claude/skills/faceless-shorts/scripts/setup.mjs
node ~/.claude/skills/faceless-shorts/scripts/selftest.mjs
```

For v1, copy `faceless-shorts-v1` instead of `faceless-shorts-v2`, then run its setup and self-test scripts in Git Bash:

```bash
bash ~/.claude/skills/faceless-shorts/scripts/setup.sh
bash ~/.claude/skills/faceless-shorts/scripts/selftest.sh
```

For a project-level skill installation, copy the chosen version to `.agents/skills/faceless-shorts/` instead. If your AI tool uses a different skill-discovery directory, use that directory and keep the final folder name `faceless-shorts`.

After setup, start a new AI session and ask for a short, for example: “Make a Deep Dive 3D short about what happens if you crack your knuckles.”

## First-run downloads and requirements

Setup installs the local runtime dependencies and downloads the Kokoro voice and Whisper transcription models (about 0.9 GB combined). No paid service or API key is needed. See the selected version's README and `SKILL.md` for full workflow details, style descriptions, quality checks, and troubleshooting:

- [v1 README](./faceless-shorts-v1/README.md) · [v1 skill instructions](./faceless-shorts-v1/SKILL.md)
- [v2 README](./faceless-shorts-v2/README.md) · [v2 skill instructions](./faceless-shorts-v2/SKILL.md) · [v2 rulebook](./faceless-shorts-v2/RULEBOOK.md)

## License and third-party components

This repository is public and free to download and install. There is currently no top-level license granting broader redistribution or reuse rights for the repository contents. Third-party assets, libraries, fonts, and downloaded models remain subject to their own licenses and terms; consult the notices included with each component.
