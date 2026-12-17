# QuickTranslate — Claude 项目交接

交接快照：2026-12-16。面向接手本仓库的 Claude 或其他开发者。版本、行为和安全边界以当前源码、测试和可核实的产物为准；旧版 README 小节、QA 文档和发布说明保留作历史证据，不代表现行界面。开始任务时先读本文件，再按模块查源码，不必一次加载全部历史文档。

## 1. 从哪里接手

- **产品**：面向 Windows 11 x64 的轻量翻译工具（以中英文为主，源码已支持日、韩、法、德、西、俄），系统托盘常驻。默认 `Alt+Q` 划词翻译，`Alt+W` 框选 OCR；可自定义两组快捷键。应用本地管理设置、历史和 OCR 插件，翻译仍取决于配置的模型服务；“本地应用”不意味着默认所有推理都离线。
- **技术栈**：Tauri 2 + Rust/Tokio、Vanilla TypeScript + Vite + 原生 CSS、SQLite（rusqlite bundled）、Windows WebView2、Windows Credential Manager。保持小、快、事件驱动；不要为小修复引入前端框架、长期轮询、全局键盘钩子或常驻服务。
- **版本锚点**：`main` 上最新的发布是 `v1.8.0`，标签打在 `release/v1.8.0`（PR #14）的合并提交上；`v1.7.2` 的标签在 PR #11 的合并提交上，`v1.7.1` 在 PR #6 的合并提交上，`v1.7.0` 在 `c7c8851`。PR #1–#15 都已合并，对应的远端分支未删除，可以清理。远端是 [MYPoems/QuickTranslate](https://github.com/MYPoems/QuickTranslate)。接手时重新运行 `git status --short --branch`、`git log -5 --oneline`、`git tag --points-at HEAD`；不要假设本地 `main` 同步，也不要覆盖工作区已有改动。
- **正式版**：[v1.8.0 Release](https://github.com/MYPoems/QuickTranslate/releases/tag/v1.8.0)（2026-12-16 发布）：按用户要求删除朗读和生词本，修复框选截图时把选区的像素尺寸一起识别并翻译，见 [v1.8.0 发布说明](docs/releases/v1.8.0.md) 和 [v1.8.0 本机安装验收](docs/V1.8.0-LOCAL-INSTALL.md)；同样是先在本机用真实服务验收、通过后才发布。上一版 [v1.7.2](https://github.com/MYPoems/QuickTranslate/releases/tag/v1.7.2)（2026-11-16 发布）：云端 OCR 的像素参数、从悬浮窗打开的窗口是空白、403 被说成 Key 无效、Claude 不可用这四处修复，对阿里云百炼关闭默认的“深度思考”，新图标，见 [v1.7.2 发布说明](docs/releases/v1.7.2.md)。这一版是**先装到本机用真实服务验收、通过后才发布**的，见 [v1.7.2 本机安装验收](docs/V1.7.2-LOCAL-INSTALL.md)；以后发版也按这个顺序。此前：[v1.7.1](https://github.com/MYPoems/QuickTranslate/releases/tag/v1.7.1)（2026-11-13）修了启动后首次打开截图遮罩一闪就关；[v1.7.0](https://github.com/MYPoems/QuickTranslate/releases/tag/v1.7.0)（同日）一次性发布了迭代计划里原定分四版的内容。这两版都是发布后才在本机验收的，各有验收记录，发布说明、Release 页面和 `latest.json` 里的说明在验收后更新过。写本文时本机安装的是 1.8.0。
- **未发布的改动**：没有，`main` 与 v1.8.0 的源码一致（之后如有新提交，见 `CHANGELOG.md` 的 Unreleased）。
- **优先待办**：没有已知的未修复问题。还没有验收过的部分：Claude（没有 Key，规则只有测试覆盖）、悬浮窗的拖动缩放和点击外部收起、应用内更新路径、遮罩在 Win 键 / Alt+Tab / 锁屏下的表现。2026-12-16 用户已把翻译和云端 OCR 都换成 DeepSeek 的 `deepseek-flash`，v1.8.0 的验收就是在这个配置上做的（真实 `Alt+W` 框选识别也通过）；百炼免费额度的到期时间（`qwen3.8-flash` 约 2026-11-24，`qwen4-max` 约 2027-02-14）仍记在 README 的“选哪个模型”一节，换模型前重新查服务商的现行列表。
- **历史问题**：Word/Excel 划词“未检测到选中文字”的根因与修复见第 6 节，已随 1.7.0 发布，并在安装后的 1.7.0 上用真实 `Alt+Q` 在记事本、Word、Excel 里验证通过。
- **操作授权**：分析请求先诊断；明确要求修复才改源码。改源码、构建、替换本机安装、推送、公开 Release 是不同操作，按当前用户授权执行。不要把过去授权当成持续授权。现有用户数据、凭据和未提交改动都要保留。

## 2. 目录和调用边界

| 任务 | 首先看 |
| --- | --- |
| 运行入口、托盘、快捷键、窗口事件 | `src-tauri/src/main.rs`、`lib.rs`、`tray.rs`；`main.rs` 只调用 `lib.rs` 的 `run` |
| 前端窗口路由、类型和样式 | `src/main.ts` 按 Tauri 窗口标签加载 `popup` / `settings` / `history` / `ocr`；`src/types.ts`、`src/appearance.ts`、`src/styles/global.css` |
| 应用图标 | 源文件 `src-tauri/icons/icon.svg`，同目录其余文件都由 `npx tauri icon src-tauri/icons/icon.svg` 生成；该命令还会生成 `android/`、`ios/` 和 `64x64.png`，没有被引用，不提交。托盘、窗口和安装包用的都是这一套 |
| IPC / 安全 | `src-tauri/src/commands/`、`lib.rs` 的 invoke 注册、`src-tauri/build.rs` 的 `COMMANDS` 清单、`src-tauri/capabilities/<窗口>-commands.json`（每个窗口只授权它实际调用的命令）、`tests/ipc.test.ts`、`src-tauri/tauri.conf.json` 的窗口配置、CSP、资源范围 |
| 划词、翻译与错误 | `src-tauri/src/app.rs`、`platform/mod.rs`、`platform/windows/{selection,clipboard}.rs`、`translation/`、`providers/openai_compatible.rs`、`providers/compat.rs`（各服务对请求字段的不同要求）、`errors.rs` |
| 悬浮窗行为与定位 | `src/popup/`、`src-tauri/src/window/mod.rs`、`window_state.rs`、`popup_focus.rs`、`platform/{placement.rs,windows/cursor.rs}` |
| OCR | `src/ocr/`、`src-tauri/src/commands/ocr.rs`、`platform/windows/ocr.rs`、`ocr/{cloud,plugin}.rs` |
| 历史 | `src/history/`、`src-tauri/src/storage/cache.rs`、`commands/translation.rs` 里的历史命令 |
| 设置、凭据、升级 | `src/settings/`、`src-tauri/src/config/`、`security/secret_store.rs`、`commands/{settings,update}.rs`、`update.rs`、`upgrade.rs` |
| 测试与发布 | `tests/`、各 Rust 模块的测试、`core-tests/`、`tools/selection-harness/`（取词原生回归，手动运行）、`scripts/`、`.github/workflows/`、`docs/` |

路径表中省略的后端路径均相对于 `src-tauri/src/`。**会新建窗口的命令必须是异步命令**（`pub async fn`）：同步命令在调用它的 WebView 的回调里执行，在那里新建的窗口在 Windows 上得不到自己的 WebView，表现为一个空白窗口。`open_settings`、`start_ocr_selection` 和当时的 `open_vocabulary` 在 v1.7.2 之前都是同步的；`tests/ipc.test.ts` 现在会检查 `commands/` 下每个文件里调用了建窗函数的命令是否为异步。托盘菜单和全局快捷键的处理函数不在 WebView 回调里，不受影响。增改 IPC 时同时检查 Rust 序列化、TS 类型、调用方和窗口权限：新命令要同时加进 `lib.rs` 的 handler、`build.rs` 的 `COMMANDS` 和调用它的窗口的 capability 文件，否则 `tests/ipc.test.ts` 失败，运行时该窗口的调用也会被拒绝。敏感操作、持久状态和校验留在 Rust，不信任前端提供的状态或时间。

## 3. 当前功能与不得破坏的约束

### 划词、翻译与历史

- 全局快捷键 → `app::trigger_selected_translation` → 阻塞线程取词 → 清洗（最多 5000 字符）、本地判定语言并按设置选目标语言 → SQLite 缓存 → OpenAI-compatible Provider → 结果写入缓存和历史并以 `translation-state` 事件送到悬浮窗。悬浮窗的手动输入（`translate_input`）走同一条路径，只是不取词。
- 句子和段落以流式请求（`stream: true`）翻译，增量经 `translation-delta` 事件（最多每 50 ms 一次，带 `requestId`）送到悬浮窗；超时是“30 秒内开始响应 + 段间 30 秒空闲 + 总上限 600 秒”。服务不支持流式或流在出字前失败时退回一次性请求；单词的结构化释义始终一次性返回。增量只用于显示，写入缓存和历史的是完整结果。
- 语言：`translation/language.rs` 按文字系统和常用词判断中、英、日、韩、法、德、西、俄，短文本可能判错；`TranslationPreferences`（设置里的可选块，Schema 仍为 5）保存“我阅读的语言”、另一种语言、术语表（最多 200 条）和附加要求（最多 600 字）。只把出现在原文里的术语发给模型。悬浮窗菜单可为当前文本临时指定目标语言。API、取词、翻译空结果应分别诊断。新请求取消旧请求，`request_id` 防止旧结果覆盖新界面；取消异步等待不等于中止已开始的阻塞系统调用。
- 缓存失败不应阻断翻译展示，翻译缓存最多 1000 条；支持重译绕过缓存。历史是独立的表 `translation_history`（最近 5000 条，收藏不计入也不被清理），可搜索、收藏、复制、删除和清空（破坏性操作需确认，清空默认保留收藏）；清理缓存不动历史。从历史打开旧译文只读本地结果，不重新调用模型。旧库首次打开时自动拆分。
- 默认翻译配置是 `https://api.openai.com/v1` + `gpt-4.1-mini`，不是已配置凭据。设置提供 OpenAI、阿里云百炼、DeepSeek、自定义及 Ollama / LM Studio 预设。Base URL 填 API 根路径，不追加完整 `/chat/completions`；实际模型权限和额度由服务商决定。设置里的预设只是填表的便利：阿里云百炼填 `qwen3.8-flash`，Anthropic Claude 填 `https://api.anthropic.com/v1` + `claude-haiku-5-5`；模型会过时，换预设时查服务商的现行列表，README 的“选哪个模型”一节记着查阅日期和来源。远程使用 HTTPS，普通 HTTP 仅允许本机回环。回环模型可以无 Key；不要把某个用户私有配置写成项目默认。
- Provider 对 429、5xx、连接/超时错误有限重试，401 不应当作网络重试。403 不等于 Key 无效：百炼在免费额度用完且开启“用完即停”时返回 403（`AllocationQuota.FreeTierOnly`），`compat::forbidden_message` 把这种情况直接说明，其他 403 显示服务端的原话并去掉 Key。遇到 429 先区分调用频率、账户额度和计费限制，不要一味增加重试。单个英文词会走结构化词义提示。翻译缓存键含文本、语言方向、Provider 名、Model、服务地址以及术语表和附加要求的摘要；改其中任何一项都不会命中旧译文。
- 同是 OpenAI 兼容接口，各家对请求字段的要求不同，规则集中在 `providers/compat.rs`，翻译和云端 OCR 两条请求路径都从这里取（v1.7.2 时还有生词本的词卡生成），不要在各处另写判断：Claude（地址是 `api.anthropic.com` 或模型名含 `claude`）不发 `temperature`，因为 4.7 起的模型对低于 1 的值返回 400；阿里云百炼（`dashscope*.aliyuncs.com`、`*.maas.aliyuncs.com`）发 `enable_thinking: false`，因为它的新模型默认先思考。模型用 400 拒绝这个开关时去掉它重试一次，成功就在进程内记住。云端 OCR 的 `min_pixels` / `max_pixels` 只发给百炼的专用文字提取模型（名字以 `qwen` 开头且含 `ocr`），这些模型不发 `enable_thinking`，请求与 v1.7.1 发的完全一样；因为通用视觉模型的下限不同：v1.7.1 对所有模型都发 3072，`qwen4-max` 以“min_pixels must be greater than or equal to 4096”拒绝，这是用户在安装版上实际遇到的。云端 OCR 带了任何附加项的请求被 400 拒绝时，去掉全部附加项只带图片重试一次。在真实的百炼服务上验证过的（2026-11-16，v1.7.2）：带 `enable_thinking: false` 的翻译请求被 `qwen3.8-flash` 接受；不带像素参数、带 `enable_thinking: false` 的 OCR 请求被 `qwen3.8-flash` 和 `qwen4-max` 接受。没有在真实服务上验证过的：Claude 的规则、被拒绝后去掉附加项重试的路径。给某个服务加字段之前先查它的文档，推荐模型之前先实测——推荐 `qwen4-max` 做 OCR 时没有实测，用户照做后才发现它不接受写死的 `min_pixels`。

### OCR：云端优先，离线为显式替代

- `Alt+W` 打开鼠标所在显示器的选区。坐标需要考虑显示器原点、DPI 和逻辑/物理像素转换；截图前隐藏遮罩。截屏用 GDI 的 `CAPTUREBLT`，会把屏幕上还没消失的遮罩一起截进去：v1.7.2 及之前选框里的像素尺寸会被识别成文字再翻译。现在松开鼠标后前端先清空遮罩画的一切（选框、尺寸、提示、暗色底）并等两帧再请求识别，后端隐藏后等窗口报告已隐藏再截；不要在识别期间往遮罩上画任何东西，`tests/ui.test.ts` 有对应的用例。必须保留 Esc、失焦处理及初始化失败时的退出路径，尤其不能因 OCR 初始化或 WebView 问题把屏幕遮罩留在最上层。遮罩失焦时只有别的窗口到了前台才收起（判断不出前台窗口时也收起）；不要改回“一失焦就隐藏”，那会让启动后第一次打开的遮罩一闪就关。
- **云端视觉 OCR** 是新安装默认选择。内置预设为阿里云百炼 `https://dashscope.aliyuncs.com/compatible-mode/v1` + `qwen3.5-ocr`；不与翻译共用 Key，未配置时不上传截图。只有选定该模式并主动框选才上传区域图像。云端 PNG 上限是 7,000,000 字节：超过时自动缩小后再传，需要缩到一半以下则报错并提示改选更小的区域。云端请求超时 90 秒，连接失败重试一次，识别中可取消。设置里的“测试连接”只上传内置的小图片。旧设置的既有引擎选择应保留。
- **Windows OCR** 是内置离线方案，依赖 Windows 语言包，有自动 / 简中 / 英文模式，对小字使用增强与候选比较。**PP-OCRv6 Small** 是约 29.8 MiB 的可选本地插件，用户一键安装；下载核对固定来源、大小和 SHA-256，由前端 WASM 推理。禁止自动下载、静默更换引擎或为离线模式上传截图。离线 OCR 只保证识别图像不上传，后续翻译仍使用配置的 Provider。
- OCR 悬浮窗同时显示识别原文和译文；原文可编辑并重译，菜单里可“重新框选”。识别、重译、取消及迟到结果要保持请求一致性。

### 朗读与生词本：已删除（v1.8.0）

- 2026-12-16 按用户要求删除，随 v1.8.0 发布：悬浮窗和历史的朗读按钮、设置里的“朗读”“学习”分类、云端流式朗读、离线音色与 Kokoro 插件、语音工作进程，以及生词本窗口、收藏单词、词卡生成和复习。对应的命令、权限、依赖和测试一起删了。v1.7.2 及更早的安装包仍有这两个功能，历史文档（QA、发布说明、验收记录）按当时的状态保留。
- 旧数据不删除也不再读取：`vocabulary.sqlite3`、凭据管理器里的 `cloud-speech-api-key*` 条目、`speech-plugins/` 目录。`settings.json` 里旧的 `speech` 块读取时忽略（设置没有 `deny_unknown_fields`），保存时不再写出，`config/settings.rs` 有对应测试。要恢复这两个功能，从 `v1.7.2` 标签取回代码，不要只还原其中一部分。
### 悬浮窗体验

- 悬浮窗默认 `520 × 380` 逻辑像素，最小 `360 × 180`、最大 `960 × 720`；用户拉伸尺寸持久化。显示位置跟随鼠标所在显示器并避让工作区边缘。无外框、透明圆角；顶部**仅中间空白区**原生拖动，普通箭头、无 tooltip；标题、按钮、缩放边缘/角落不能被拖动区覆盖。
- 悬浮窗的模式和语言方向并在标题行；长原文默认折叠，窗口矮时原文缩为一行，保证最小尺寸也能看到译文；错误状态带下一步按钮；固定状态与窗口尺寸一起持久化。改布局后在 360 × 180 下复查。
- 未固定窗真正离开时收起，固定时保留。原生拖动/缩放的 WebView 临时失焦不是离开；v1.6.2 使用 Windows 前台顶层窗口判定，勿改回一失焦就隐藏。
- Memo 浅色/深蓝色主题可跟随系统；悬浮窗只调背景不透明度（70–100%，默认 96%），文字、操作控件及菜单仍可读。底栏保留复制译文和“更多”，避免新增功能挤满底栏。设置按功能分类，含可选登录后自动启动，所有分类共用一个保存；快捷键用录制控件录入。校验错误用 `AppError::InvalidSetting { field, message }` 带字段名返回，设置页显示原因并定位到字段。保存设置失败需回滚配置、快捷键、自启和凭据变更。首次启动且未配置翻译服务时显示引导，完成或跳过后在设置文件旁写 `onboarding-complete` 标记。

## 4. 数据、隐私与迁移

- **应用 ID**：`com.quicktranslate.desktop`。当前每用户安装路径通常为 `%LOCALAPPDATA%\QuickTranslate\quicktranslate.exe`，标准数据/配置目录为 `%APPDATA%\com.quicktranslate.desktop\`（以 Tauri path resolver 与实际脚本为准）。不要在源码、README 或交接文档写死个人盘符或用户名。
- **配置**：`settings.json`（Schema 5）、旧版迁移快照 `settings.pre-v*.json`、`popup-window.json`（窗口尺寸和固定状态）、`onboarding-complete`（引导已完成的标记）。`settings.json` 里的 `translation` 块（语言、术语表、附加要求）是可选字段，旧程序读不到它时按默认值工作，但由旧程序保存会丢掉这个块。1.7.2 及更早写入的 `speech` 块现在读取时忽略、保存时不再写出；由 1.7.2 再保存时它按默认的朗读设置补回。未来 Schema 不能被旧程序无声覆盖；升级保留快捷键、OCR 选择、已有音色和尺寸。注册的自启状态由 Windows 管理。
- **数据库**：`translations.sqlite3` 包含翻译缓存（`translations`）和历史（`translation_history`）两张表，旧库首次打开时把原表里的记录拆入历史并保留编号、时间和收藏；1.7.2 及更早版本的生词本 `vocabulary.sqlite3` 留在原处，当前源码不读、不写、不删，也不再放进更新备份。备份运行中的 SQLite 用 Online Backup，不能只复制主文件；离线手工备份须退出应用并保留同组 WAL/SHM。恢复前先保护当前数据，禁止随意删除侧车文件。
- **资源**：`ocr-plugins/ppocrv6-small/` 位于用户数据目录（旧版本安装的 `speech-plugins/kokoro-v1.1/` 不再使用，也不删除），不随主安装包打入，不应在升级中清除。与数据库快照区分：本地安装脚本不会把大型插件目录复制进备份。
- **凭据**：Windows Credential Manager 的 `QuickTranslate` 服务分别保存翻译和 OCR 的 Key（旧版本的朗读 Key 留在原处，不再读取），并且每个 Key 绑定到服务地址的来源（`<旧账户名>@<协议>://<主机>:<端口>`）：换服务商不会把原来的 Key 发到新地址，换回去不用重填。升级后首次启动把旧的单一 Key 认领到当时配置的地址（只做一次，用 `<旧账户名>#moved` 标记），旧条目保留。代码经 `SecretStore` 抽象访问凭据，测试和隔离 QA 用内存实现，不碰真实凭据管理器。不能读取或导出用户实际 Key 交接，不能把 Key/Authorization、翻译原文、截图、词库、完整用户路径或备份放进 Git、日志、公开 Release 或测试夹具。设置视图和诊断只报告配置状态。词库 JSON 与数据库备份虽无 Key，仍可能包含私人文本。
- **更新备份**：应用内安装前在 `upgrade-backups/` 保存设置、尺寸和翻译数据库（1.7.2 及更早还有生词本数据库），校验完成后写 `COMPLETE`。本机覆盖脚本另在 `%LOCALAPPDATA%\QuickTranslateLocalBackups\` 写应用/配置/数据库快照和 `COMPLETE.txt`。两条路径均不迁移凭据，备份失败不应继续安装。详见 [更新说明](docs/UPDATES.md) 和实际 `upgrade.rs`。

## 5. 开发、测试与运行

用 PowerShell 在仓库根目录执行。CI 使用 Node.js 22 和 Windows stable Rust MSVC；建议本地用同等环境及 C++ Build Tools / Windows SDK。克隆、Git/Node/Rust/VS Build Tools 的通用安装命令见 [README](README.md)。已安装用户只需官方 NSIS 包和 WebView2 Runtime，不需要开发工具。

```powershell
git status --short --branch
node --version
npm --version
rustup show active-toolchain
Get-Command link.exe -ErrorAction SilentlyContinue
npm ci
npm run check
npm test
npm run build
cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

- `npm run tauri dev` 启动 Vite（1420）和原生应用；`npm run dev` 单独启动 Vite，不等于能运行托盘、截图、IPC 或真实划词。普通原生 Debug 可能使用真实配置/全局热键；优先使用隔离 QA。避免让正式版和非隔离 Debug 同时竞争热键、打开同一数据库。
- MSVC 工具链存在不代表已安装或能找到 `link.exe`；先检查 VS Developer PowerShell 和 SDK。当前机器普通 PowerShell 未找到 `link.exe`，有 GNU Rust 与 `windres.exe`，不要假定 MSVC 已能本机编译。若明确用 GNU，设置会话级 `RUSTUP_TOOLCHAIN=stable-x86_64-pc-windows-gnu`，对资源编译路径问题使用无空格且可写的 `CARGO_TARGET_DIR`。项目随包分发 x64 `WebView2Loader.dll`，Loader 与系统 WebView2 Runtime 是不同组件。
- 受限环境可以运行 `cargo test --locked --manifest-path core-tests/Cargo.toml` 验证复用的语言/缓存/定位等核心代码；它不覆盖完整 Tauri、Windows 键盘、OCR 或真实 WebView 行为。
- 浏览器布局：`npm run qa:ui` 使用真实前端代码和 fixture，需已备 Playwright/Chromium（或指定 `QUICKTRANSLATE_PLAYWRIGHT_PATH`）；输出 `artifacts/ui-qa/`。检查深浅主题、窗口最小尺寸、溢出、圆角透明像素、拖动区与边缘互斥。浏览器通过不等于 Windows 窗口原生交互通过。

隔离原生 QA（仅 Debug，不读真实凭据、不注册实际快捷键；故**不能**用于验证全局划词热键）：

```powershell
$env:QUICKTRANSLATE_QA_DIR = Join-Path $env:TEMP ("QuickTranslate-QA-" + [guid]::NewGuid())
try {
    npm run tauri dev
} finally {
    Remove-Item Env:\QUICKTRANSLATE_QA_DIR -ErrorAction SilentlyContinue
}
```

前端有 TS/Node 测试（流式、主题、交互、OCR 遮罩、IPC 授权）；Rust 覆盖清洗、缓存、配置迁移、窗口放置、升级备份、更新验证等。v1.6.2 发布记录为前端 38 通过、Rust 96 通过 / 5 环境测试忽略，CI 和 Windows 打包均通过；这是发布时结果，不是本次交接重跑。`iteration/plan-2026-11` 在本机 GNU 工具链上的最近一次结果见 [迭代计划](docs/ITERATION-PLAN.md) 第 12 节，未经 CI。`tests/ipc.test.ts` 静态核对命令清单与各窗口授权；流式翻译用本机回环的模拟服务测试（`providers/stream_tests.rs`）。验签测试使用指定产物，见第 7 节；不要无差别运行所有 ignored 测试。

## 6. Word / Excel 取不到选区：源码已修复，待随新版本验收

**已确认**：用户按划词键后会看到“未检测到选中文字”；同一选区手按 `Ctrl+C` 可粘贴到记事本。热键至少已触发应用，Office 可以提供文本，此次失败发生在模型翻译之前。2026-11-11 已在空白 Word/Excel/记事本上用合成文本复现并定位，与 API Key、模型额度、权限级别、等待时长都无关。

**根因**：旧链路在 `Ctrl+C` 之前用 `SendInput` 注入“Alt 松开”。热键的字母键被系统吞掉，目标程序只看到“Alt 按下、Alt 松开”，当成单击 Alt：Word/Excel 把焦点从正文切到功能区（`NetUIHWND`），Windows 11 记事本切到菜单层，`Ctrl+C` 到不了文档，剪贴板始终不变。已安装的 1.6.2 在 Word 中按 `Alt+Q` 实测如此。只把 Ctrl 提前按下能救 Office 但救不了记事本；只等用户松手，在用户先松 Alt 时同样失败。旧的 OLE 剪贴板恢复因未调用 `OleInitialize` 从未生效（`0x800401F0`）。

**现行链路（源码）**：`lib.rs` 在 `Pressed` 事件触发 → `platform::get_selected_text` 在 blocking worker 调用 `selection::capture_selected_text`（全局互斥，串行）→ Alt/Win 仍按着时先注入无功能屏蔽键 `0xE8` → 等所有修饰键实际松开（上限 1 s，超时返回 `CLIPBOARD_ERROR`，不发送任何按键）→ 记录原剪贴板文本与序号 → 只发送 `Ctrl+C` → 至多 25 次、间隔 10 ms，序号改变且 `IsClipboardFormatAvailable` 报告有文本后才打开读取 → 复制确实发生、且剪贴板的写入者属于前台窗口的进程时恢复原文本（原为空则清空；原为图片/文件等非文本则不动；写入者是别的程序时不恢复，但取到的文本照常使用）。每次取词的各阶段结果以匿名元数据保存在内存里（`last_capture_report`），显示在设置的诊断信息中，不含窗口标题和文本。不要改回注入修饰键松开：除了触发菜单，仍按着的字母键还会在 Alt 被判为松开后向选区输入字符。没有 UI Automation 或 Office COM 专用读取；UI Automation 兜底已评估过，结论是暂不实现（Word 的焦点元素没有文本接口，Excel 多格选区拿不全，见迭代计划 §7.4）。

**已验证**：把真实的 `selection.rs` / `clipboard.rs` 编进测试驱动（现已收进仓库：`tools/selection-harness/`，用 `run.ps1 -Stage notepad|word|excel -Build` 手动运行，只用合成文档），用 `Alt+J` 模拟按键：Word 正文与表格单元格、Excel 单格/多格/编辑态、记事本，两种松键顺序、按住 40/150 ms，共 48 次取词全部成功，焦点不变，原剪贴板文本恢复；另测连按两次、原剪贴板为空、无选区（`NO_SELECTED_TEXT`）、按住 1.5 s（`CLIPBOARD_ERROR`）。`cargo test` 98 通过 / 5 忽略。**未验证**：完整应用构建后的真实 `Alt+Q`、浏览器及其他程序、非 Alt 的自定义热键、原剪贴板为图片/富文本、长文本、UIPI 场景。正常复制 30–60 ms 完成，取词总耗时约等于用户按键时长加 50–70 ms；不要用增加固定 sleep 来“优化”。

**原建议顺序**（第 1–3 步已完成；第 4 步目前不需要；第 5 步见上面的未验证项）：

1. 用空白 Word/Excel 样例和记事本对照。Word 测正文及表格；Excel 分别测单格、多格、编辑态选中单元格内子串。使用同等普通权限，临时换未占用热键对照，确认前台焦点是否变化。不要降低系统安全配置或改真实文档。
2. 增加仅诊断阶段的匿名元数据：触发时目标是否仍是同一顶层窗、修饰键是否已释放、`SendInput` 发送数量、序号是否变化、是否有文本格式、读失败分类、耗时。不要记录窗口标题、文档路径、剪贴板内容或选区全文。
3. 在确认目标仍有效时等待实际按键释放，再发送复制；设置有界剪贴板就绪等待，避免把旧剪贴板误当成新选区。取词串行化或隔离事务，防止快速多次触发时多个 blocking 任务互相覆盖；所有退出路径正确清理 COM/OLE 资源。仅在确定仍持有本次复制的结果时恢复原剪贴板，避免覆盖用户随后复制的内容。
4. 通用链路仍不稳定时，再评估按前台目标启用的 UI Automation / Office COM 只读取词。分别定义 Word 选区、Excel Range 显示值和 Excel 编辑态文本的处理；不能为了取词启动 Office、保存工作簿、读取整份文档或绕过禁止复制的策略。
5. 原生回归：记事本/浏览器仍可用；Word/Excel 各选择模式、空选区、长文本、快速连按、切换焦点、剪贴板原有图片/富文本或外部新复制都安全。用合成文本、隔离数据和测试端点，不把真实文档内容发给服务商。

参考：[SendInput](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput)、[剪贴板序号与延迟渲染](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclipboardsequencenumber)。

## 7. 本机替换、回滚、正式发布

**v1.8.0 的发布物**：`QuickTranslate_1.8.0_x64-setup.exe`，19,122,637 字节，SHA-256 `0AB79D7049F35FEBD62C6E3324223A2837127430E389D5E8C3184D3509E28BF3`。Release 同时含 `.exe.sig`、`SHA256SUMS.txt`、`latest.json`。这些是该版固定值，不得用于核对未来新构建。这个包发布前已在本机从 1.7.2 覆盖安装，并用真实服务（DeepSeek）验收：历史、设置、尺寸和旧生词本数据库安装前后一致，真实 `Alt+Q`、真实 `Alt+W` 框选识别通过且没有像素尺寸。GNU 链接器在构建时提示“.rsrc merge failure: multiple non-default manifests”，不影响结果。发布后已匿名重下四项并核对：哈希与 `SHA256SUMS.txt` 一致，并且就是本机验收过的那个包；`latest.json` 的版本、下载地址和签名与该包一致，说明文字与发布说明一致（链接为绝对地址），`/releases/latest/download/latest.json` 指向 1.8.0；Release 页面是 Latest、非草稿、非预发行，正文与发布说明一致；对下载回来的包跑 `verify_release_artifact` 通过。main CI [49967545794](https://github.com/MYPoems/QuickTranslate/actions/runs/49967545794)、标签构建 [49967570062](https://github.com/MYPoems/QuickTranslate/actions/runs/49967570062) 通过。

**v1.7.2 的发布物**：`QuickTranslate_1.7.2_x64-setup.exe`，19,679,070 字节，SHA-256 `1B430850A551DD4CE3597EDAD5F3A3C39CCC6C7E46C53B44C545CBDB13E75739`。Release 同时含 `.exe.sig`、`SHA256SUMS.txt`、`latest.json`。这些是该版固定值，不得用于核对未来新构建。这个包发布前已在本机安装并用真实服务验收。发布后已匿名重下四项并核对：哈希与 `SHA256SUMS.txt` 一致，并且就是本机验收过的那个包；`latest.json` 的版本、下载地址和签名与该包一致，`/releases/latest/download/latest.json` 指向 1.7.2；对下载回来的包跑 `verify_release_artifact` 通过；`main` 上的发布说明、Release 页面和 `latest.json` 里的说明三处文字一致。main CI [43985681343](https://github.com/MYPoems/QuickTranslate/actions/runs/43985681343)、标签构建 [43985696086](https://github.com/MYPoems/QuickTranslate/actions/runs/43985696086) 通过。

**v1.7.1 的发布物**：`QuickTranslate_1.7.1_x64-setup.exe`，19,653,440 字节，SHA-256 `4349F065596580676F24612B6CC843D7A4E2FB37C6A7DE6DB377298BA8BBC86D`。Release 同时含 `.exe.sig`、`SHA256SUMS.txt`、`latest.json`。这些是该版固定值，不得用于核对未来新构建。发布后已匿名重下四项并核对：哈希与 `SHA256SUMS.txt` 一致，`latest.json` 的版本、下载地址和签名与该包一致，`/releases/latest/download/latest.json` 指向 1.7.1，对下载回来的包跑 `verify_release_artifact` 通过。main CI [43486378860](https://github.com/MYPoems/QuickTranslate/actions/runs/43486378860)、标签构建 [43486437607](https://github.com/MYPoems/QuickTranslate/actions/runs/43486437607) 通过。

**v1.7.0 已核实的发布物**：`QuickTranslate_1.7.0_x64-setup.exe`，19,652,373 字节，SHA-256 `A5D8109543DB43DE82994539017618E37FF1D90717B8155473FBC88F517D0D26`。Release 同时含 `.exe.sig`、`SHA256SUMS.txt`、`latest.json`。这些是该版固定值，不得用于核对未来新构建。发布后已匿名重下四项并核对：哈希与 `SHA256SUMS.txt` 一致，`latest.json` 的版本、下载地址和签名与该包一致，`/releases/latest/download/latest.json` 指向 1.7.0，对下载回来的包跑 `verify_release_artifact` 通过。main CI [43434819116](https://github.com/MYPoems/QuickTranslate/actions/runs/43434819116)、标签构建 [43434859540](https://github.com/MYPoems/QuickTranslate/actions/runs/43434859540) 通过。发布后在本机覆盖安装了这个包，见 [本机安装验收](docs/V1.7.0-LOCAL-INSTALL.md)。

- **构建**：同步 `package.json`、`package-lock.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/tauri.conf.json` 的应用版本；维护 `CHANGELOG.md`、`docs/releases/vX.Y.Z.md` 和 README 安装指引。受控环境使用 `./scripts/build-release.ps1`，脚本要求配置 `TAURI_SIGNING_PRIVATE_KEY`（私钥或文件路径，密码由 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` 提供），执行检查、NSIS 打包和验签，产物落在 `artifacts/vX.Y.Z/`。注意 `build-release.ps1` 和 `install-local.ps1` 都需要 PowerShell 7（无 BOM 的中文字符串、`utf8NoBOM`），在 Windows PowerShell 5.1 下会解析失败；5.1 环境里按构建脚本的步骤逐项执行，安装脚本用加了 BOM 的副本运行，不要为此改脚本逻辑。签名私钥不在仓库里，位置问用户，不要写进仓库。不要复制、打印、提交或上传私钥；不要为发布擅自配置 CI secrets、重置公钥或关闭 `requireSignedVersion`。
- **验签**：`verify_release_artifact` 是 ignored Rust 测试；给当前会话设置 `QUICKTRANSLATE_VERIFY_ARTIFACT` / `QUICKTRANSLATE_VERIFY_SIGNATURE` 指向对应 EXE / SIG，然后运行 `cargo test --locked --manifest-path src-tauri/Cargo.toml verify_release_artifact -- --ignored`，结束后清环境变量。它核验配置公钥、签名绑定版本及篡改包拒绝；Tauri 更新签名**不是** Windows 商业 Authenticode 签名，SmartScreen 仍可能提示未知发布者。
- **本机替换**：只在用户明确要求时运行 `./scripts/install-local.ps1 -Installer <已验证的安装包路径> -ExpectedSha256 <已验证的64位哈希>`（尖括号为占位符，实际路径需引号）。只停止准确的已安装进程路径，备份后才安装。验收重启后的实际路径和版本，并核对设置、窗口尺寸、历史、插件保留。可用 `scripts/audit-history.py` 作只读比较，不输出内容（v1.7.2 及之前的验收还用过已随生词本删除的 `audit-vocabulary.py`）。NSIS 可能把二进制内部 Tauri bundle marker 从 `UNK` 改为 `NSS`，安装后 EXE 的哈希不等于原始构建 EXE；先核实差异，不修改二进制来凑哈希。
- **源码回滚**：`./scripts/rollback-to-stable.ps1 -StableVersion v1.7.2` 会拒绝脏工作区并 detached checkout 指定标签；脚本默认参数仍为 `v1.0.0`，必须明确选择。不会还原安装或数据。应用回滚需另外保留当前数据、确认旧 Schema 兼容、验证历史安装包和还原计划；不能靠 git checkout 恢复用户数据库。
- **发布前先验收**：签名构建完成后，先用 `install-local.ps1` 把这个安装包装到本机，用真实服务跑一遍这次改动涉及的路径，通过了再合并、打标签、发布；验收里发现问题就修掉、重新构建、重新验收。v1.7.0 和 v1.7.1 是发布后才验收的，v1.7.2 的第一个候选包在验收里暴露了两个问题，都没有流到用户手里。验收可以用界面自动化驱动应用自己的窗口：悬浮窗和设置页的控件能通过 UI Automation 按名称找到并操作；设置页只能从托盘菜单打开（右键托盘图标后用方向键选，合成的鼠标点击菜单项不生效）；连接测试用表单里的值，不必保存用户的设置。
- **发布**：只在当前用户授权后，确认远端和凭据状态、核对范围与版本、避免强推/移动旧标签。推送目标提交及匹配的 tag，等待 main CI 和 tag Windows 构建都成功，再发布四件套。无 CI 签名配置时，`release.yml` 只做无签名打包验证，不分发无签名产物；可以使用另行验签的受控本机包。工作流不会自动公开 Release。
- **发布后补做了验收或发现了问题时**：把同一处事实出现的地方一起改到位——`docs/releases/vX.Y.Z.md`、公开的 Release 页面（那里要用绝对链接，相对链接打不开）、该版 `latest.json` 附件的 `notes` 字段（只换说明文字，版本、地址、签名、发布时间不动）、验收记录和本文件；在“验证情况”里注明哪些是发布后补的，不要抹掉发布时的状态。
- **发布后**：确认 Latest、非草稿、非预发行；匿名从公开 URL 重下四项，核验 EXE 大小/哈希/签名，`latest.json` 的版本、Windows 下载 URL 和签名与该包一致，`/releases/latest/download/latest.json` 指向新版本。无法验证的项目明确列出，不能把 GitHub 的构建成功当成安装成功。
- **应用内更新**：设置中检查 → 下载并校验 → 用户确认安装；固定 GitHub HTTPS 入口，仅接受对应版本 NSIS、带版本绑定签名、不允许降级。下载可取消，内存有大小限制（150 MiB），包退出后不保留；安装前备份失败则禁止安装。首个 v1.0.0 老版需手工覆盖升级。参见 [发布检查清单](docs/RELEASE_CHECKLIST.md)。

## 8. 剩余验收、路线与资料

- **发布记录未覆盖**：v1.7.0 的本机验收覆盖了升级的数据保留和真实 `Alt+Q` 取词，v1.7.1 的覆盖了遮罩修复，v1.7.2 的覆盖了真实服务上的翻译与云端 OCR 连接、从悬浮窗打开窗口和图标，v1.8.0 的覆盖了数据保留、真实 `Alt+Q` 和真实 `Alt+W` 框选识别、删除后的托盘菜单和设置分类；没有覆盖的部分列在四份验收记录（[v1.7.0](docs/V1.7.0-LOCAL-INSTALL.md)、[v1.7.1](docs/V1.7.1-LOCAL-INSTALL.md)、[v1.7.2](docs/V1.7.2-LOCAL-INSTALL.md)、[v1.8.0](docs/V1.8.0-LOCAL-INSTALL.md)）末尾。拖动位移和边角缩放、干净 Windows 用户安装、不同缩放比例/多屏、云端 OCR 的生产延迟，从 1.6.2 起就没有测量过。
- **后续优先顺序建议**：路线、每项的状态和未验证的部分都在 [迭代计划](docs/ITERATION-PLAN.md)（第 12 节是进度）。计划里的源码条目已随 v1.7.0 发布，接下来先补第 1 节列出的未覆盖验收，再考虑新功能。未做的工程项：`settings.ts` 拆分、界面截图基线进 CI、原生回归扩展、性能度量。保持两种离线 OCR 为用户显式选项，不承诺商业签名或服务商 SLA。
- **阅读索引**：[README（安装与用户入口）](README.md) · [版本演进](CHANGELOG.md) · [迭代计划与进度](docs/ITERATION-PLAN.md) · [v1.8.0 发布说明](docs/releases/v1.8.0.md) · [v1.8.0 本机安装验收](docs/V1.8.0-LOCAL-INSTALL.md) · [v1.7.2 发布说明](docs/releases/v1.7.2.md) · [v1.7.1 发布说明](docs/releases/v1.7.1.md) · [v1.7.0 发布说明](docs/releases/v1.7.0.md) · [v1.7.2 本机安装验收](docs/V1.7.2-LOCAL-INSTALL.md) · [v1.7.1 本机安装验收](docs/V1.7.1-LOCAL-INSTALL.md) · [v1.7.0 本机安装验收](docs/V1.7.0-LOCAL-INSTALL.md) · [v1.6.2 发布说明](docs/releases/v1.6.2.md) · [v1.6.2 本机安装记录](docs/V1.6.2-LOCAL-INSTALL.md) · [未固定拖动 QA](docs/POPUP-UNPINNED-DRAG-QA.md) · [更新迁移](docs/UPDATES.md)。
- **交付口径**：清楚区分改了什么、运行了哪些测试、用的是哪个构建/窗口、哪些需要用户或目标环境复核。源代码检查、单元测试、浏览器 fixture、原生 UI、覆盖安装、公开下载与真实云端运行是不同证据。
