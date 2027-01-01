#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PYTHON="${PYTHON:-python3}"
"$PYTHON" scripts/prepare.py
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export SOMA_CT="$work/ct" SOMA_MR="$work/mr"
"$PYTHON" docs/interop/generate.py "$SOMA_CT"
"$PYTHON" docs/interop/generate_mr.py "$SOMA_MR"
node --test docs/*/*.test.mjs
