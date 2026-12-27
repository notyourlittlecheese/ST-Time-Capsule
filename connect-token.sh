#!/usr/bin/env bash
set -euo pipefail
set +x
cd "$(dirname "$0")"
[[ $# == 1 ]] || { echo '用法 bash connect-token.sh 用户名/私库名'; exit 1; }
echo '仅粘贴指定私库的细粒度令牌。成功后明文存于本机正式库 .git/tc-access，权限 600。'
IFS= read -r -s -p '令牌（输入不可见，粘贴后回车） ' secret
printf '\n'
printf '%s' "$secret" | node connect.mjs "$1" --stdin
unset secret
