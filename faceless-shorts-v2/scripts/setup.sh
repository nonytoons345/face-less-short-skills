#!/bin/bash
# One-time setup wrapper (delegates to Node setup.mjs so Remotion + GPU probe + Python venv run identically).
set -eu
SKILL="$(cd "$(dirname "$0")/.." && pwd)"
exec node "$SKILL/scripts/setup.mjs" "$@"
