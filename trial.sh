#!/usr/bin/env bash
set -euo pipefail
src="$(cd "$(dirname "$0")" && pwd)"
st="${1:-$HOME/SillyTavern}"
cd "$src"
[[ -f "$st/config.yaml" && -f "$st/public/script.js" ]] || { echo '没有找到已运行过的酒馆'; exit 1; }
node --test test/capsule.test.mjs
export CAPSULE_DIR="$HOME/.st-capsule-trial"
unset CAPSULE_REPO CAPSULE_TOKEN
umask 077
if [[ ! -d "$CAPSULE_DIR/.git" ]]; then
 mkdir -p "$CAPSULE_DIR"
 git init -b main "$CAPSULE_DIR"
 git -C "$CAPSULE_DIR" -c user.name=Capsule -c user.email=capsule@localhost commit --allow-empty -m '本地试用'
fi
bash "$src/install.sh" "$st"
cd "$st"
node --input-type=module <<'NODE'
import fs from 'node:fs';
const s=fs.readFileSync('config.yaml','utf8');
if(!/^enableServerPlugins:\s*true\b/m.test(s)){
 if(!/^enableServerPlugins:\s*false\b/m.test(s))throw Error('请手动检查 config.yaml 的 enableServerPlugins');
 const dst='config.yaml.pre-capsule-'+Date.now();
 fs.copyFileSync('config.yaml',dst,fs.constants.COPYFILE_EXCL);
 fs.writeFileSync('config.yaml',s.replace(/^enableServerPlugins:\s*false\b/m,'enableServerPlugins: true'));
 console.log('已备份原配置到 '+dst+' 并开启服务端插件');
}
NODE
echo '本地试用模式 · 不推送 GitHub · 按原地址打开酒馆'
bash start.sh
