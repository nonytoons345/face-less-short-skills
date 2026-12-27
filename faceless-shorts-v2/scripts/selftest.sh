#!/bin/bash
# Proves the pipeline across all 5 styles.
#   bash selftest.sh              all styles
#   bash selftest.sh --no-voice   skip Kokoro/Whisper (estimated timing)
#   bash selftest.sh --legacy     force Version 1 direct Chrome CDP capture
set -eu
SKILL="$(cd "$(dirname "$0")/.." && pwd)"
exec node "$SKILL/scripts/selftest.mjs" "$@"
