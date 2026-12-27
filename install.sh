#!/usr/bin/env bash
set -euo pipefail
src="$(cd "$(dirname "$0")" && pwd)"
st="${1:?请提供 SillyTavern 根目录}"
[[ -f "$st/public/script.js" && -f "$st/config.yaml" ]] || { echo '请先运行一次酒馆并确认路径'; exit 1; }
front="$st/public/scripts/extensions/third-party/time-capsule"
back="$st/plugins/time-capsule"
mkdir -p "$front" "$back"
cp "$src"/extension/{core.mjs,plan.mjs,index.js,manifest.json,style.css} "$front/"
cp "$src/server/index.mjs" "$back/"
echo '已复制前端和服务端。请检查 config.yaml 中 enableServerPlugins: true 并重启。'
