#!/usr/bin/env bash
# Local, deterministic UI → actual FastAPI → isolated SQLite integration.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/roundcraft-integration.XXXXXX")
export ROUNDCRAFT_FIXTURE_DIR="$work"
python_bin=${ROUNDCRAFT_PYTHON:-"$root/backend/.venv/bin/python"}
if [[ ! -x "$python_bin" ]]; then echo 'Set ROUNDCRAFT_PYTHON to the interpreter with backend dependencies.' >&2; exit 1; fi
api=''; web=''
cleanup(){ [[ -z "$api" ]] || kill "$api" 2>/dev/null || true; [[ -z "$web" ]] || kill "$web" 2>/dev/null || true; echo "Synthetic test evidence: $work"; }
trap cleanup EXIT
# Build into an isolated directory so concurrent dev or E2E runs cannot replace chunks.
(cd "$root/frontend" && VITE_API_URL=/api VITE_FIREBASE_API_KEY='' npm run build -- --outDir "$work/dist")
(cd "$root/backend" && PYTHONPATH="$root/backend" exec "$python_bin" "$root/tests/integration/fixture_api.py") >"$work/api.log" 2>&1 & api=$!
node "$root/tests/integration/local_web.cjs" >"$work/web.log" 2>&1 & web=$!
node "$root/tests/integration/real_browser.cjs"
