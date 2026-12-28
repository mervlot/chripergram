#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

tmux has-session -t dev 2>/dev/null && {
    echo "Session 'dev' already exists. Attaching..."
    tmux attach -t dev
    exit
}

# Local HTTPS certificate + proxy let phones on the same Wi-Fi access the dev
# app over a secure context (required for microphone/camera permissions).
"$ROOT/scripts/gen-dev-cert.sh" || echo "Warning: HTTPS cert generation failed; phone calls need HTTPS." >&2

tmux new-session -d -s dev -c "$ROOT/server" "pnpm run dev"
tmux split-window -h -t dev -c "$ROOT/client" "pnpm run dev"
tmux split-window -h -t dev -c "$ROOT" "node scripts/https-proxy.mjs"
tmux select-layout -t dev even-horizontal
tmux attach-session -t dev
