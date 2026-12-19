#!/usr/bin/env bash
# Ship the latest commit to the medKit server: upload, install, build the three websites, restart.
# The server keeps its own .env files (secrets) and they are never overwritten.
#
#   bash deploy/update.sh                 # uses the defaults below
#   SERVER=ubuntu@1.2.3.4 KEY=~/.ssh/medkit-deploy.pem bash deploy/update.sh
set -euo pipefail

SERVER="${SERVER:-ubuntu@3.24.41.234}"
KEY="${KEY:-$HOME/.ssh/medkit-deploy.pem}"
SSH="ssh -i $KEY -o ConnectTimeout=10"
cd "$(dirname "$0")/.."

echo "→ packing the latest commit (uncommitted changes are not shipped)"
git archive --format=tar.gz -o /tmp/medkit-app.tgz HEAD

echo "→ uploading to $SERVER"
scp -q -i "$KEY" /tmp/medkit-app.tgz "$SERVER:/tmp/app.tgz"
rm -f /tmp/medkit-app.tgz

$SSH "$SERVER" 'set -e
cd ~/app
tar -xzf /tmp/app.tgz && rm /tmp/app.tgz   # .env files are not in the archive, so they stay as they are
for d in medkit/server medkit/web medShop/server medShop/web medBook/server medBook/web; do
  (cd $d && npm ci --no-audit --no-fund --loglevel=error >/dev/null) && echo "  installed $d"
done
for a in medkit medShop medBook; do
  (cd $a/web && NEXT_TELEMETRY_DISABLED=1 npx next build >/tmp/build-$a.log 2>&1) && echo "  built $a/web" || { echo "  BUILD FAILED: $a (see /tmp/build-$a.log)"; exit 1; }
done
pm2 reload ecosystem.config.cjs >/dev/null && pm2 save >/dev/null && echo "  restarted all six apps"'

echo "✓ done"
