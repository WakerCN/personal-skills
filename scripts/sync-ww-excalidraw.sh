#!/bin/bash
# 把本机 ~/.cc-switch/skills/ww-excalidraw 同步到本仓库 skills/ww-excalidraw 并推送。
# 用法: bash scripts/sync-ww-excalidraw.sh [--dry-run]
# 幂等：没有差异时什么都不做，退出码 0；有差异时 commit + push main。
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SRC="${WW_EXCALIDRAW_SRC:-$HOME/.cc-switch/skills/ww-excalidraw}"
DST="$REPO_DIR/skills/ww-excalidraw"
DRY=0
[ "${1:-}" = "--dry-run" ] && DRY=1

[ -d "$SRC" ] || { echo "NO_SOURCE $SRC"; exit 2; }
[ -d "$DST" ] || { echo "NO_DEST $DST"; exit 2; }

cd "$REPO_DIR"
git fetch -q origin main
git checkout -q main
# 如果本地 main 落后（别人改过），先快进
git merge -q --ff-only origin/main 2>/dev/null || echo "WARN non-ff main"

# 1) scripts / examples / SKILL.md
rsync -a --delete --delete-excluded \
  --exclude '*.bak*' --exclude '__pycache__' --exclude '.DS_Store' --exclude '.cache' --exclude 'icons-fetched/.cache' \
  "$SRC/scripts/" "$DST/scripts/"
rsync -a --delete --delete-excluded \
  --exclude '*.bak*' --exclude '.DS_Store' \
  "$SRC/examples/" "$DST/examples/"
cp "$SRC/SKILL.md" "$DST/SKILL.md"

# 2) render：脚本 + www（保留本地 node_modules 不入库）
for f in check.mjs render.mjs fetch-icon.mjs package.json package-lock.json; do
  cp "$SRC/render/$f" "$DST/render/$f"
done
mkdir -p "$DST/render/www/fonts"
cp "$SRC/render/www/index.html" "$SRC/render/www/app.css" "$SRC/render/www/lib.js" "$DST/render/www/"
rsync -a --delete "$SRC/render/www/fonts/Xiaolai/" "$DST/render/www/fonts/Xiaolai/"
rsync -a --delete "$SRC/render/www/fonts/Virgil/" "$DST/render/www/fonts/Virgil/"

git add -A skills/ww-excalidraw
if git diff --cached --quiet; then
  echo "NO_CHANGE $DST"
  exit 0
fi

echo "CHANGED:"
git diff --cached --stat | tail -20
[ "$DRY" = "1" ] && { echo "DRY_RUN done"; exit 0; }

git -c user.name="StarOne" -c user.email="50485199+WakerCN@users.noreply.github.com" \
  commit -q -m "chore(ww-excalidraw): sync from local skill

Co-Authored-By: Claude Code <noreply@anthropic.com>"
git push -q origin main
echo "PUSHED $(git rev-parse --short HEAD)"
