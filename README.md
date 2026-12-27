# 时光胶囊 · ST Time Capsule

SillyTavern 1.19.1 手机端预览版。配套前端扩展与 Node.js 服务端插件，使用独立私有 Git 工作区。参见 [产品设计](docs/PRD.md)。未在真实 Termux 设备上联调，请先用测试角色和测试私库验证。

## Termux 安装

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

## 试用流程

1. 在扩展菜单打开时光胶囊，保存编辑器草稿，查看勾选项。默认读取主预设、已挂载全局书、窗口书、主模型、自检、全局正则和部分主题字段。自检包含配置库和角色绑定，不含调用日志。只勾需要保存的项。
2. 勾角色包时联选 User 和附属书。多个逻辑目录用逗号分隔，保存后记住。更换名称会另存，不移动旧目录。设置页可批量选择已有 PNG。自动归档首次需开启，首次扫描以已有文件为基准，以后每分钟查文件变化，新卡下次扫描归档，已改卡静置 15 分钟，持续修改最长约 60 分钟。浏览器暂停时任务会延后。
3. 历史中搜索提交、收藏、打开版本、与最新归档比较或下载附件。索引保留各资源最近状态，组合清单列出本次选中项。恢复仅支持当前 API 主预设和清单内的全局书。先同步保护快照，再匹配本地内容。无匹配时新建带时间标记的版本。全局书替换同名挂载或追加，不移除其他书。恢复失败可能已应用部分项目，可回到保护版本重新选择。
4. 合并页选 A 作者旧版、B 个人版、C 作者新版。可单独归档 A。支持 JSON 和带 chara/ccv3 文本块的 PNG。冲突按字段选择，数组整体比较。输出 JSON 供检查后手动导入，未写回图片，不执行脚本。开场白支持折叠、全屏和隔离 HTML 预览。

## 数据与限制

- 新内容保存在私库 capsule/ 下，index.json 记录资源路径和摘要，objects 保存数据，readable 保存可读条目。原有归档不迁移、不覆盖。旧的非胶囊提交暂不列入界面。阅读视图不是恢复源。
- 不采集聊天正文。内置敏感字段过滤与常见密钥检查不能识别任意脚本、图片或用户自填文本里的秘密。只归档允许私人备份且不含凭证的文件。酒馆助手字段仅作兼容探测，未识别时会提示。主题、模型参数和 User 元数据是部分字段，不能视为全量灾备。
- 自动配置保存仅监听部分世界书、预设和 Persona 事件，保存触发时的当前组合。尚无后台常驻、覆盖前拦截、跨窗口事务、全量依赖恢复、物理目录迁移、逐条恢复、拆分映射或自动维护作者基准。建议覆盖前手动备份。开发进度以此说明为准。
- 更新时在代码目录拉取最新代码并重新运行安装脚本。停用时关闭自动归档，将安装的两个 time-capsule 目录移出酒馆插件路径并重启。保留私有数据目录。

## 0.1.1 预览更新

设置页可将主题 JSON、配套脚本 JSON 和可选的正则数组一起归档。历史中可取出各文件，暂不自动执行或应用。按名称匹配提示可能拆分的世界书条目，命中时仅供核对，尚不记忆映射。正则可读视图包含顺序及开关。保留提示词分组标识，过滤对话运行数据。