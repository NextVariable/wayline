#!/bin/bash
set -eu
cd "$(dirname "$0")"
if [ ! -f scripts/mac-local.mjs ]; then cd ..; fi
export PATH="/opt/homebrew/bin:/opt/homebrew/opt/node@24/bin:/opt/homebrew/opt/node@22/bin:/usr/local/bin:$PATH"
for n in node /opt/homebrew/opt/node@24/bin/node /opt/homebrew/opt/node@22/bin/node "$HOME"/.nvm/versions/node/*/bin/node "$HOME"/.volta/bin/node; do
  if "$n" -e 'const [m,v]=process.versions.node.split(".").map(Number);process.exit(m>22||m===22&&v>=13?0:1)' 2>/dev/null; then
    exec "$n" scripts/mac-local.mjs "$@"
  fi
done
echo "需要 Node.js 22.13 或更高版本。请在 Mac 上的 Codex 本地任务中检查 Node 环境。"
exit 1
