#!/usr/bin/env bash
# Starts everything needed for local dev, then the Next.js server.
set -euo pipefail
cd "$(dirname "$0")/.."

# Load apps/web/.env.local so we know which receipt provider is in use.
if [ -f apps/web/.env.local ]; then set -a; . apps/web/.env.local; set +a; fi

# 1. MongoDB (waits until healthy)
echo "→ starting MongoDB"
docker compose up -d --wait mongo

# 2. LM Studio server, only if the receipt provider is local
if [ "${RECEIPT_PROVIDER:-claude}" = "lmstudio" ]; then
  base="${LMSTUDIO_URL:-http://127.0.0.1:1234/v1}"
  if curl -fs -m 2 "${base%/}/models" >/dev/null 2>&1 || curl -fs -m 2 "${base%/v1}/v1/models" >/dev/null 2>&1; then
    echo "→ LM Studio server already running"
  elif command -v lms >/dev/null 2>&1 || [ -x "$HOME/.lmstudio/bin/lms" ]; then
    echo "→ starting LM Studio server"
    PATH="$HOME/.lmstudio/bin:$PATH" lms server start >/dev/null
  else
    echo "! LM Studio not reachable and 'lms' CLI not found; start the server from the LM Studio app" >&2
  fi
fi

# 3. Next.js
echo "→ starting web"
exec npm run dev --workspace apps/web
