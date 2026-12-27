# 时光胶囊 · ST Time Capsule

SillyTavern 1.19.1 手机端预览版。配套前端扩展与 Node.js 服务端插件，使用独立私有 Git 工作区。参见 [产品设计](docs/PRD.md)。未在真实 Termux 设备上联调，请先用测试角色和测试私库验证。

## 0.2.2 · 已安装用户更新

停止酒馆，在 Termux 运行以下命令，然后使用原启动脚本重启酒馆并刷新页面。

~~~bash
cd ~/ST-Time-Capsule
git pull --ff-only
bash install.sh ~/SillyTavern
~~~

打开魔杖菜单或顶部扩展设置中的「时光胶囊」。没有本地仓库时，点击「初始化本地仓库」。默认使用 ~/.st-capsule-trial，已有正式仓库优先。仅允许在未配置远端且目录为空时初始化。已配置远端的用户按下方私库安装流程克隆。手机本地试用历史与 GitHub 私库互相独立。

## 手机离线试用

停止酒馆，先确认 plugins 目录中只有信任的服务端插件。试用脚本会运行测试、复制插件，并在需要时备份 config.yaml 后打开 enableServerPlugins。该选项对整个酒馆生效。试用仍使用本机酒馆配置，只有 Git 历史独立。第一次只做只读查看和备份，不在常用卡上尝试恢复。

~~~bash
cd ~
git clone https://github.com/notyourlittlecheese/ST-Time-Capsule.git
cd ST-Time-Capsule
bash trial.sh
~~~

已克隆时在代码目录运行 git pull --ff-only 再执行 bash trial.sh。安装完成后可用自己的脚本启动同一份酒馆。未设置 CAPSULE_DIR 和 CAPSULE_REPO、也没有正式工作区时，会自动使用已有的试用仓库。历史在 ~/.st-capsule-trial，脚本不设置 GitHub 远端。若使用多账号，运行前设置 CAPSULE_USER 为正确的酒馆用户 handle。首次打开顶部扩展设置或输入框左侧魔杖菜单 → 时光胶囊，查看预设、世界书、自检、助手和主题是否列出，点一键备份并在历史中检查。出现「仅保存在本地」符合预期。重复备份应提示没有变化。随后用测试卡试恢复和撤销。

## 正式私库安装

先停掉酒馆。以下命令假设酒馆位于 ~/SillyTavern，按实际位置修改。使用已有的私有数据仓库，代码仓库和数据目录必须分开。GitHub CLI 登录由手机本地完成。

~~~bash
pkg install git gh
gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git
cd ~
git clone https://github.com/notyourlittlecheese/ST-Time-Capsule.git
cd ST-Time-Capsule
node --test test/capsule.test.mjs
bash install.sh "$HOME/SillyTavern"
~~~

在酒馆 config.yaml 开启 enableServerPlugins: true。首次运行前，将下面的 owner/private-repo 替换为自己的私有仓库，需已有 main 分支。只在第一次执行 clone。备份文件保留在 Termux 私有目录。

~~~bash
export CAPSULE_REPO='owner/private-repo'
gh repo view "$CAPSULE_REPO" --json isPrivate
~~~

确认 isPrivate 为 true 后执行。

~~~bash
git clone "https://github.com/$CAPSULE_REPO.git" "$HOME/.st-time-capsule"
cd "$HOME/SillyTavern"
bash start.sh
~~~

每次启动需在同一终端先设置 CAPSULE_REPO，可放进自己的启动脚本。默认仅允许 default-user。其他账号用 CAPSULE_USER 指定单一用户。CAPSULE_DIR 可指定专用克隆目录。未配置远端时只做本地提交，推送失败可在设置重试。不会强推。远端有新提交时先在专用目录手动核对并合并。不要在该目录放其他工作或配置公开镜像。

## 操作说明

- 备份页读取已保存配置。保存编辑器草稿后再操作。选择角色可联选人设与外置书。输入多个目录名用逗号分隔，默认另存。已有目录可整组改名。目录是索引中的逻辑分组，文件以稳定路径存放在 capsule/ 下。旧仓库文件仍保留，历史页仅显示本插件创建的记录。
- 历史页可搜索、收藏、按日期定位、选择对照版本。打开版本后可下载原始附件，按条目取回世界书、正则或预设模块。恢复组合只处理当次选中项目，留存项单独恢复。先同步保护版本，离线须明确确认。恢复角色卡和头像按原文件摘要复用，否则创建新文件。恢复后刷新加载扩展和美化。切换卡可能进入其最近聊天，备份不包含聊天记录。历史页的撤销使用上次操作前的配置。
- 设置页支持批量归档和美化包。勾选自动归档后，前端将捕获到的配置变动发送到私有本地队列，酒馆服务端按分钟检查。首次连接后开始处理，重启须打开前端一次。静置约 15 分钟或连续约 60 分钟后提交，批量导入短暂合并。自动保护覆盖 ST 1.19.1 部分原生 fetch 路由，不能覆盖外部文件管理器、直接磁盘操作、其他请求库或浏览器关闭前尚未提交的输入。不要依赖它代替重要修改前的手动备份。
- 合并页可归档多个作者原版，按系列名找回上次基准，比较 A 作者旧版、B 个人版和 C 作者新版。支持带 chara/ccv3 文本块的 PNG 和 JSON。按标识匹配模块，拆分目标需核对，可手动调整。确认后保存个人旧版、合并稿、作者新版和映射，导出 JSON。不会直接覆盖当前卡或改写 PNG。导入合并稿前检查脚本和绑定。
- 全局脚本按助手 4.12.3 的配置字段读取。自检还原会影响共享预设库，模型凭证留在当前设备。主题与脚本可能需要刷新才生效。敏感字段过滤无法识别任意脚本中自行硬编码的秘密。只备份允许私人保存且已检查的文件。

## 已知边界

手机实机待验证。未实现跨设备自动解决 Git 分支冲突、全局资源跨窗口原子回滚、逐字编辑器、所有第三方扩展的注入发现。冲突或失败时核对保护记录。异名角色卡、主绑定世界书、角色自检和助手授权可能需要手工重绑。独立恢复某些外置书会新建并挂为附加书，原始卡内绑定仍保留。配套美化应用会更新全局配置，试用时先用测试环境。自动重试不会强推。

停用时关闭自动归档，停止酒馆，将两个 time-capsule 安装目录移出插件目录，并按需恢复原配置。保留独立 Git 数据目录。
