#!/usr/bin/env bash
set -euo pipefail
src="$(cd "$(dirname "$0")" && pwd)"
st="${1:?请提供 SillyTavern 根目录}"
[[ -f "$st/public/script.js" && -f "$st/config.yaml" ]] || { echo '请先运行一次酒馆并确认路径'; exit 1; }
front="$st/public/scripts/extensions/third-party/time-capsule"
back="$st/plugins/time-capsule"
mkdir -p "$front" "$back"
cp "$src"/extension/{core.mjs,plan.mjs,index.js,manifest.json,style.css} "$front/"
cp "$src"/server/{index,remote,update}.mjs "$back/"
node --check "$back/index.mjs"
node --input-type=module - "$st/config.yaml" <<'NODE'
import fs from 'node:fs';
const enabled=/^enableServerPlugins:[ \t]*true\b/m.test(fs.readFileSync(process.argv[2],'utf8'));
console.log('时光胶囊 0.6.1 · 前端与服务端已复制');
console.log(enabled?'服务端插件开关已开启。请完全停止并重新启动酒馆，刷新浏览器。':'当前配置未检测到 enableServerPlugins: true。请检查酒馆实际使用的 config.yaml。');
NODE
