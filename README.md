# 时光胶囊 · ST Time Capsule

SillyTavern 1.19.1 手机端预览版。配套前端扩展与 Node.js 服务端插件，使用独立私有 Git 工作区。参见 [产品设计](docs/PRD.md)。未在真实 Termux 设备上联调，请先用测试角色和测试私库验证。

## 0.6.5 · 已安装用户更新

停止酒馆，在 Termux 运行以下命令，然后使用原启动脚本重启酒馆并刷新页面。

~~~bash
cd ~/ST-Time-Capsule
git pull --ff-only
bash install.sh ~/SillyTavern
~~~

打开魔杖菜单或顶部扩展设置中的「时光胶囊」。没有本地仓库时，点击「初始化本地仓库」。默认使用 ~/.st-capsule-trial，已有正式仓库优先。仅允许在未配置远端且目录为空时初始化。已配置远端的用户按下方私库安装流程克隆。手机本地试用历史与 GitHub 私库互相独立。

## 0.2.6 更新与回退

增加无需 gh 网页登录的接入方式。测试覆盖私库权限拒绝、凭据隔离、原有历史接入及手机模拟。未实测真实手机授权。旧版无法使用新凭据，回退后若没有 gh 登录，备份仅保存在本地。

在 [GitHub 细粒度令牌页面](https://github.com/settings/personal-access-tokens/new) 选择有限期限、Only select repositories、仅数据私库，Repository permissions 下 Contents 选 Read and write。停止酒馆，完成上方安装后执行以下命令，替换仓库名。

~~~bash
bash connect-token.sh owner/private-repo
~~~

按提示粘贴，输入不可见。仅在个人可信 Termux 环境使用。令牌以明文保存在 ~/.st-time-capsule/.git/tc-access，权限 600，不在 Git 版本内。不要分享该目录或截图，清除剪贴板。过期后用同一命令更换。可在 GitHub 撤销，切回已登录的 gh 时重跑 node connect.mjs owner/private-repo。连接成功后使用原启动脚本，先核对历史再同步。克隆成功只验证读权限，首次推送仍可能因令牌权限或分支规则被拒绝。

回退到 0.2.5 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive 0aee1106e83be68c738e2d5fa62cb41843c28534 | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.2.7 更新与回退

历史中优先列出相对父提交新增或修改的资源，支持按名称、路径和变化筛选。组合明确列出未选项，校验覆盖本次新增的独立卡片。旧快照未记录未选项。自动扫描每轮最多处理 20 张就绪卡，损坏卡隔离并延迟重试。相同草稿不会延后计时，关闭自动归档前确认保存队列。验证覆盖临时 Git 历史、损坏卡和手机模拟。

回退到 0.2.6 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive 2de45376dc70ec520e8793482320bc345e39c026 | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.2.8 更新与回退

单项恢复按资源类型记录撤销范围。预设撤销不再加载整套模型、人设和界面。恢复前核验卡片与头像附件，拦截重复卡、同名书和不兼容渠道。切换聊天后拒绝自动撤销，旧版撤销记录请从历史手动选择。全局书撤销会恢复当时整个全局挂载列表。角色和窗口绑定仍需真机核对，保护版本无法自动清除新建的资源文件。已测试范围过滤、冲突拦截与模拟恢复。

回退到 0.2.7 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive adaaf8c8f8958cfc7d47ac0ef2207c7f080856f8 | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.2.9 更新与回退

合并页可直接选择当前本地归档中的预设、世界书、角色和上次合并稿。作者改写或删除开场白可以逐项拒绝，双方同时重排有标识的模块时可选顺序。可在推进基准前单独下载 JSON 草稿。确认后另存共同原版、个人旧版、合并稿和新版基准。合并稿是 JSON，原始 PNG 可从对应历史附件下载。测试覆盖作者排序、个人正文并存及开场白接受和拒绝。

回退到 0.2.8 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive 700f23304eacaad2f32bdcad54fd9dd03709eda5 | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.2.10 更新与回退

合并冲突、差异、历史与仓库文件按正文显示实际换行和引号。字符串可直接手动编辑，选择版本即时切换，支持三版对照。结构化合并仍使用 JSON。保留字面反斜杠、正则和提示词标签，不执行正文代码。验证覆盖手机模拟、手动编辑和草稿导出。

回退到 0.2.9 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive b40337a6c27a74138d90a251379fbe70e331d2fa | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.2.11 更新与回退

合并核对页按正文、功能配置、版本与附加信息分组。正文优先显示，长文本可展开，顶部统计当前选择。默认保留我的冲突项，其他无冲突改动仍按三方合并规则处理。核验覆盖分组、手动编辑及手机布局。

回退到 0.2.10 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive 4f519eaf25aba5df82f90d58280d1f7606cb8ebd | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.2.12 更新与回退

冲突处理改为横排按钮，点击即可切换保留我的、采用作者或手动编辑。拆分条目需手动合并。完整条目默认显示正文，参数、原始 JSON 仍可展开。某一版缺少条目时明确提示选择后果。已验证窄屏切换、长文折叠、参数保留及草稿导出。

回退到 0.2.11 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive cabca3d5f52912bad2ddf1c922d862a04e9794aa | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.2.13 更新与回退

世界书整条冲突支持直接编辑正文。默认使用个人版，个人版缺失时使用作者新版，再回退到共同原版。编辑区提示底稿来源，保留该底稿的参数。结构化数据格式错误时定位到对应项目。测试覆盖缺失条目、参数保留和草稿导出。

停酒馆后在插件源码目录执行以下命令回退到 0.2.12，数据仓库保持原样。

~~~bash
rollback=$(mktemp -d) && git archive 828685812fe0f7c97bb3f56adf05783a0d062bf0 | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.3.0 更新与回退

核对冲突时点「暂存进度」，在合并页的「本机合并草稿」继续。每次手动保存一份，含三方原文件、映射、选择和手改文本，保存在当前库 .git/tc-reviews，按需删除。不会自动保存或同步到 GitHub。基准更新后可下载草稿，重新比较再归档。服务端也有更新，需重启。

回退到 0.2.13 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive ed5cc07cf24523e84d956648f7878f9f90a98ef7 | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.4.0 更新与回退

设置中可单独启用推送失败自动重试，默认关闭。已开启自动归档且依赖后台重试的用户请显式勾选新选项。推送失败原因与重试计划保存在本机，重新打开酒馆后接续，最多约每半小时一次，可随时手动重试。只重试有失败记录的推送，不会因首次接入而定时上传。已在临时仓库验证限频、开关、目标不一致拦截及重试记录，未实测手机断网恢复。

回退到 0.3.0 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive 4b3a1b62c62d43cb16dd278c9b12d04c29f6d69d | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.5.0 更新与回退

恢复和撤销前检查酒馆的生成标记、可见消息编辑器和输入框是否有内容。发现忙碌时中止，切换角色或人设前再次检查。确认框列出窗口影响，预设恢复不再例行提示刷新。此保护只覆盖插件发起的恢复，不备份聊天，也无法阻止浏览器手动刷新或系统回收。已用模拟页面验证未发草稿不被清空、生成中拦截和空闲后恢复。

回退到 0.4.0 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive bdbb0a93fad0f8d36feb21e4c2274cc9934aca44 | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.6.0 更新与回退

设置 → 版本与更新，可手动检查公开 main 的最新提交、预览文件变化、安装或回退一次。首次请用终端安装 0.6.0。插件内更新只替换固定插件文件，不修改源码克隆、数据仓库或聊天。更新前检查文件和 JS 语法，保留上次安装时的代码。不会自动刷新。服务端变化需在空闲时手动重启。依赖 GitHub API 与 raw.githubusercontent.com 可访问，固定清单改变时请改用终端。信任来源后才确认安装。模拟安装和回退已验证，未在 Termux 实测。

回退到 0.5.0 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive 4f1bb1bb58ec5ba03211a981aea1e3aa389bf8c3 | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.6.1 更新与回退

修复检查更新出现 HTTP 400 更新清单不完整的问题。按提交指向的文件树编号查询清单，按提交编号读取变更文件，校验相同的本地文件直接复用。0.6.0 用户需从终端更新一次并重启酒馆。

回退到 0.6.0 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive 354bb0e36b76369b391812c8afacd5f1c5223bf6 | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.6.2 更新与回退

检查更新优先在临时目录读取公开插件仓库的最新提交，不依赖 GitHub REST API 或私库令牌。失败后使用原有 API 方式，提示失败域名和限额状态。更新检查与备份队列分离。旧版无法检查时用终端更新并重启。临时 Git 仓库已验证八个文件及 403 回退，未实测手机网络。

回退到 0.6.1 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive c262ddd35a12bffe9dd770baff62d1d2c44ba628 | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.6.3 更新与回退

默认不再包装 window.fetch。配置自动采集在检测到生成期间延迟，防止并发重复读取。自动归档仍按分钟扫描。原先的导入、覆盖和删除前请求保护改为独立选项，默认关闭，重要操作前请手动备份。测试覆盖默认入口不变和模拟请求传递，暂未确认手机端生成超时的根因。由 0.6.2 更新只需在空闲时刷新前端。

回退到 0.6.2 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive a814317604956f9a75b74efc5e253bcf71115f1f | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.6.4 更新与回退

后台扫描在上次检查结束前跳过重复排队，未变化时不重写扫描记录。打开备份页不再逐张读取角色卡大小。到期草稿在非 main 分支上保留待处理。自动归档和恢复使用酒馆的生成状态，避免执行斜杠命令后长期误判。关闭额外保护立即对后续请求生效。

回退到 0.6.3 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive 138d5d346617d5b55f4055dde0d86e1a7e392ddb | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 0.6.5 更新与回退

手机界面分组显示预设、世界书作用范围、角色与人设、美化与脚本。历史支持按短提交号搜索，合并页分开标注作者旧版、个人版与新版。批量筛选时显示隐藏的已选角色数，重复查看差异不再堆叠。已用真实 SillyTavern 1.19.1 和本地模拟接口检查备份、快照校验、流式正文与推理、断线及重试。未使用真实中转或百宝库。

回退到 0.6.4 时先停酒馆，在插件源码目录运行以下命令。只替换插件，保留数据仓库。

~~~bash
rollback=$(mktemp -d) && git archive 09a270bc387245326d69ba068ed694f1d1a9b170 | tar -x -C "$rollback" && bash "$rollback/install.sh" ~/SillyTavern
~~~

## 手机离线试用

停止酒馆，先确认 plugins 目录中只有信任的服务端插件。试用脚本会运行测试、复制插件，并在需要时备份 config.yaml 后打开 enableServerPlugins。该选项对整个酒馆生效。试用仍使用本机酒馆配置，只有 Git 历史独立。第一次只做只读查看和备份，不在常用卡上尝试恢复。

~~~bash
cd ~
git clone https://github.com/notyourlittlecheese/ST-Time-Capsule.git
cd ST-Time-Capsule
bash trial.sh
~~~

已克隆时在代码目录运行 git pull --ff-only 再执行 bash trial.sh。安装完成后可用自己的脚本启动同一份酒馆。未设置 CAPSULE_DIR 和 CAPSULE_REPO、也没有正式工作区时，会自动使用已有的试用仓库。历史在 ~/.st-capsule-trial，脚本不设置 GitHub 远端。若使用多账号，运行前设置 CAPSULE_USER 为正确的酒馆用户 handle。首次打开顶部扩展设置或输入框左侧魔杖菜单 → 时光胶囊，查看预设、世界书、自检、助手和主题是否列出，点一键备份并在历史中检查。出现「仅保存在本地」符合预期。重复备份应提示没有变化。随后用测试卡试恢复和撤销。

## 接入已有 GitHub 私库

停止酒馆并按上方步骤更新。首次安装需先克隆本插件并安装前后端，确认 config.yaml 中 enableServerPlugins 已开启。将 owner/private-repo 替换为你的私库，要求已有 main 默认分支和推送权限。

~~~bash
cd ~/ST-Time-Capsule
pkg install git gh
gh auth login --hostname github.com --git-protocol https --web
node connect.mjs owner/private-repo
~~~

连接脚本用 gh 确认仓库权限，克隆到临时目录，合并 ~/.st-capsule-trial 中已提交的快照并校验，最后启用 ~/.st-time-capsule。原试用库留在原处。未保存的编辑和自动归档队列不迁移，请先完成备份。若两边已有独立的 capsule 历史则停止，保留现场供核对。连接过程不会推送。请预留足够空间容纳克隆和临时历史包。

成功后用自己的脚本重启，避免用 trial.sh 或旧的 CAPSULE_DIR、CAPSULE_REPO 覆盖新设置。默认仅允许 default-user，其他账号用 CAPSULE_USER 指定单一用户。先到历史核对旧快照和「仓库文件」，再到设置点击「同步重试」。后续新备份会尝试推送，失败时可重试。远端新增提交需手动核对并更新本地克隆，插件不会强推。

「仓库文件」读取本地 main 已提交的 presets、worldbooks、characters、styles、regex 内的 JSON 和角色 PNG。可浏览、下载，也能在合并页分别选作 A、B、C。分类文件不会直接载入酒馆。JSON 下载会重新排版，PNG 保留原文件。

## 操作说明

- 备份页读取已保存配置。保存编辑器草稿后再操作。选择角色可联选人设与外置书。输入多个目录名用逗号分隔，默认另存。已有目录可整组改名。目录是索引中的逻辑分组，文件以稳定路径存放在 capsule/ 下。旧仓库文件仍保留，历史页仅显示本插件创建的记录。
- 历史页可搜索、收藏、按日期定位、选择对照版本。打开版本后可下载原始附件，按条目取回世界书、正则或预设模块。恢复组合只处理当次选中项目，留存项单独恢复。先同步保护版本，离线须明确确认。恢复角色卡和头像按原文件摘要复用，否则创建新文件。恢复后刷新加载扩展和美化。切换卡可能进入其最近聊天，备份不包含聊天记录。历史页的撤销使用上次操作前的配置。
- 设置页支持批量归档和美化包。勾选自动归档后，前端将捕获到的配置变动发送到私有本地队列，酒馆服务端按分钟检查。首次连接后开始处理，重启须打开前端一次。静置约 15 分钟或连续约 60 分钟后提交，默认扫描归档。仅在额外开启覆盖前保护时，批量导入短暂合并。自动保护覆盖 ST 1.19.1 部分原生 fetch 路由，不能覆盖外部文件管理器、直接磁盘操作、其他请求库或浏览器关闭前尚未提交的输入。不要依赖它代替重要修改前的手动备份。
- 合并页可归档多个作者原版，按系列名找回上次基准，比较 A 作者旧版、B 个人版和 C 作者新版。支持带 chara/ccv3 文本块的 PNG 和 JSON。按标识匹配模块，拆分目标需核对，可手动调整。确认后保存个人旧版、合并稿、作者新版和映射，导出 JSON。不会直接覆盖当前卡或改写 PNG。导入合并稿前检查脚本和绑定。
- 全局脚本按助手 4.12.3 的配置字段读取。自检还原会影响共享预设库，模型凭证留在当前设备。主题与脚本可能需要刷新才生效。敏感字段过滤无法识别任意脚本中自行硬编码的秘密。只备份允许私人保存且已检查的文件。

## 已知边界

手机实机待验证。未实现跨设备自动解决 Git 分支冲突、全局资源跨窗口原子回滚、逐字编辑器、所有第三方扩展的注入发现。冲突或失败时核对保护记录。异名角色卡、主绑定世界书、角色自检和助手授权可能需要手工重绑。独立恢复某些外置书会新建并挂为附加书，原始卡内绑定仍保留。配套美化应用会更新全局配置，试用时先用测试环境。自动重试不会强推。

停用时关闭自动归档，停止酒馆，将两个 time-capsule 安装目录移出插件目录，并按需恢复原配置。保留独立 Git 数据目录。

## 开发回归测试

在插件仓库根目录执行 `node --test test/capsule.test.mjs`。用临时 Git 仓库验证备份、恢复范围、合并、更新和离线队列。

### 在隔离酒馆里测试

以下命令只供开发使用。准备一份干净的 SillyTavern 1.19.1 源码（测试提交 `82b64a45c34facbc98ff4b9f33c067d3ccab6a17`），在酒馆源码目录执行 `npm ci --ignore-scripts --no-audit --no-fund`。在测试环境安装 Node.js 24、Git、Chrome 和 Playwright 1.62.1。回到插件仓库执行以下命令。

~~~bash
node test/live.cjs /path/to/clean/SillyTavern
~~~

脚本将干净源码和依赖复制到临时目录，跳过原数据、配置和第三方扩展。请预留临时磁盘空间。可用 TC_TEST_ROOT 指定已存在的临时父目录，用 TC_CHROME 指定 Chromium 可执行文件。每次创建新的 tc-live- 目录，保留测试日志、临时 Git 和四页截图供检查。脚本结束时关闭浏览器、酒馆和模拟服务。

测试使用浏览器打开真实酒馆、初始化本地仓库、备份、校验和筛选。流式测试调用酒馆的 sendOpenAIRequest，经酒馆后端访问回环地址上的模拟模型，覆盖延迟首包、推理与正文、连接重置和下一次发送。断线用例预期出现一次 HTTP 502。生成事件单独模拟，用于检查自动归档的暂停与恢复。测试不覆盖第三方后台生成、真实中转、Android 温度或真实私库推送。

### Docker 测试入口

构建需要联网。运行期间只使用容器内回环地址，不挂载手机数据，不传入令牌，不映射端口。容器退出时移除临时测试数据。此入口尚未在 Docker 引擎上验证。

~~~bash
docker build -f test/Dockerfile -t tc-st-test .
docker run --rm --network none --shm-size=1g tc-st-test
~~~
