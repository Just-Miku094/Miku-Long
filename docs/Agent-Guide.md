# 把 Miku-Long 交给智能体继续开发

[回到首页](../README.md) · [安装与安全检查](../AGENTS.md) · [动手试一个小改动](#动手练习) · [按功能找测试](#按功能找测试) · [打包和回退](#打包和回退)

想换一支试管、让哈吉咪多一个动作，或者修好某个缩放比例下的错位？先让智能体做一个你能亲手验证的小改动。第一轮只需要源码和模拟会话，不会碰正在工作的 Codex。

## 把这段发给智能体

复制下面的文字，替换第一行。尽量说清楚什么时候触发、你希望看到什么、哪些行为要保持原样。

```text
我的需求是给上下文的变色提醒加一档 95%。默认仍是 85%，关掉提醒后不能变色。

请基于 https://github.com/Just-Miku094/Miku-Long 的源码完成。
先看 README.md、AGENTS.md、docs/Agent-Guide.md 和 THIRD_PARTY_NOTICES.md。
检查当前分支、本地改动和版本，不覆盖我已有的工作。
先复现现有行为，找出要改的文件和能证明生效的测试，再实现并运行测试。
检查窄窗口、浅色和深色主题、旧设置，以及输入框的模型选择和权限按钮。
在隔离配置里安装验证，不要改我正在用的客户端、快捷方式或真实配置。
交付本地安装包、SHA-256、测试结果和回退办法，列出仍未实测的部分。
不上传代码、会话、诊断输出、截图或任何凭据。
```

**想让它修 Bug？** 第一行可以改成「窗口缩到 360 像素宽时，计数条挡住了模型按钮。请先补一个能复现的测试，修好后确认按钮仍能点击，宽窗口仍只有一条计数器。」提供系统、Codex 版本、缩放比例和触发步骤通常就够了。

## 先跑一次未修改的源码

在 Windows x64 桌面上准备好 PowerShell 7、Git、.NET Framework 4.8、WebView2 Runtime 和带 CLI 的 Codex 桌面端。浏览器测试另需 Node.js、Playwright 和 Chrome。安装包用于直接安装。二次开发请下载[源码](https://github.com/Just-Miku094/Miku-Long)。

已有仓库时进入它的根目录，先用 `git status --short --branch` 检查未提交的工作。首次下载可以在准备存放项目的目录里运行下面的命令。练习以 v2.11.0 为准，开发新功能可从当前 main 开始。

```powershell
git clone --branch v2.11.0 https://github.com/Just-Miku094/Miku-Long.git
Set-Location .\Miku-Long
git switch -c local/threshold-95
```

已有 Playwright 时可设置环境变量 `PLAYWRIGHT_MODULE` 为它的绝对模块目录。若还没安装，下面的命令把测试依赖放进已忽略的 `artifacts`，不修改项目的运行依赖。若 Chrome 不在默认路径，设置 `CHROME_PATH` 为本机浏览器可执行文件的实际位置。

```powershell
$ErrorActionPreference = 'Stop'
npm install --prefix .\artifacts\browser-tools --no-save --ignore-scripts --no-audit --no-fund playwright
if ($LASTEXITCODE) { throw 'Playwright 安装失败' }
$env:PLAYWRIGHT_MODULE = (Resolve-Path .\artifacts\browser-tools\node_modules\playwright).Path
```

同一个 PowerShell 窗口里运行下面的检查，修改前后各跑一次。`-TestInstall` 将临时配置放在 `artifacts\install-test\codex-test-home`，并禁止自动显示测试界面。它不会绑定真实的桌面图标。

```powershell
$ErrorActionPreference = 'Stop'
.\tools\Build.ps1 -Target All
.\Install.ps1 -TestInstall
.\tests\DesktopEntry.ps1
. .\tools\Get-CodexExecutable.ps1
node .\tests\CheckServer.cjs (Get-CodexExecutable)
if ($LASTEXITCODE) { throw 'MCP 工具注册检查失败' }
foreach ($case in 'Prism','Studio','Appearance','Installed') {
    node ".\tests\$case.cjs"
    if ($LASTEXITCODE) { throw "检查失败 ($case)" }
}
```

预期能看到 `Enabled` 为真、`Bridge` 为 `longlong_meter`，空配置下用量为空是正常现象。v2.11.0 练习版会验证 46 张 WebP 和 148 帧动作。v2.12.0 公开素材构建会验证 55 张 WebP 和 220 帧动作。源码修改后如果只运行旧的程序，效果不会更新，先重新编译。

## 从哪里开始改

| 想改什么 | 先看这里 | 容易漏掉的地方 |
| --- | --- | --- |
| 计数条、面板、主题和试管 | `src/Prism.js`、`src/Prism.css`、`src/Instrument.css` | 改窄屏布局后还要能点模型和权限按钮，面板可以点外面或按 Esc 收起 |
| 右侧控制中心 | `src/Center.js`、`src/Center.css`、`src/Prism.js` | 小弹窗只查看用量。设置和桌宠都归控制中心。检查固定、缩放、切页、切换会话和按键焦点 |
| 工作台、主题、壁纸 | `src/Studio.js`、`StudioSkin.js`、`Studio.css`、`StudioSchema.json`、`StudioLocale.json` | 选项先过共享校验，原生模式保持原有外观。检查一键恢复、撤销、减少动画、低电量、失焦和卸载 |
| 工作区和检视 | `src/StudioWorkspace.js`、`StudioStage.js` | 只使用已加载界面和用户选择的本地文件。测试切会话、目录边界、损坏文件和资源释放 |
| 输入、旁聊和存储 | `src/StudioAssist.js`、`StudioPort.cs`、`StudioStorage.js` | 真实点击才请求，限制可选服务、文本和历史长度。用模拟应答验证延迟结果和切换服务 |
| 速度与预测 | `src/Usage.cs`、`StudioInsights.js` | 跳过重置点和稀疏、过时记录。样本只进界面 |
| 主页总统计 | `src/LocalTotals.cs`、`src/Overview.js`、`src/Overview.css`、`src/ModelPlot.js` | 只按已索引的本地记录汇总。小窗、输入框、桌宠、工作区标签优先。不要向用量工具添加项目和历史信息 |
| 设置和默认值 | `src/Embed.cs` 的 `PanelOptions.Safe`、`src/Prism.js` 的 `defaults` 和 `choices` | 前端能选、保存时接受、重开后能读回，三处都要验证 |
| 走路、叠罗汉、碰撞和互动 | `src/Companions.js`、`src/Companions.css`、`src/Motion.js` | 行走频率和单步速度分开。落在同伴头上才触发接应，越过时不应被减速 |
| 表情、落地和起身帧 | `src/Actions.js`、`assets/gijinka/actions/frames.json`、`assets/gijinka/catalog.json` | 脚底基准、透明边缘和缺帧回退。新增图集还要检查 `tools/Build.ps1` 的资源清单 |
| 用量、缓存率和额度 | `src/Source.cs`、`src/Usage.cs` 的 `UsageParser` 和 `PublicData` | 区分本次上下文和会话累计。输入已经包含缓存，输出已经包含推理 |
| 输入框内嵌 | `src/DesktopEntry.cs` → `src/ClientPage.cs` → `src/Prism.js` | 只连接核实过的本机 Codex 进程和应用主页。保留独立执行环境与断开清理 |
| 普通模式、缩放和跟随 | `src/Meter.cs`、`src/Composer.cs`、`src/Windows.cs`、`src/Layer.cs`、`src/Layer.js` | 主窗口可能遮住子窗口。请同时验证计数条可见、可点和 attached 状态 |
| 基础计数条 | `src/Placement.cs`、`src/Views.cs`、`src/Bar.xaml`、`src/Panel.xaml` | WebView2 不可用时仍能打开、收起和退出 |
| 插件启动、安装和还原 | `src/Program.cs`、`Install.ps1`、`tools/DesktopShortcut.ps1`、`Restore-Desktop.ps1`、`Uninstall.ps1` | 安装更新要保留旧 ID、原图标备份和用户的选择，测试不能动真实桌面 |

### 三种显示情况

`composer` 表示计数条已经进入输入框所在的页面。`native` 是跟着 Codex 移动的 Windows 子窗口。`follow` 是独立跟随窗口。最后两种使用同一套 WebView2 界面。渲染失败时还有基础计数条。

启动内嵌版需要用户明确选择桌面绑定。它会在本机开启调试连接，同机其他程序可能通过它查看或操作客户端。开发检查通常只需模拟页面，保留本机地址、端口归属、官方程序和目标页面校验。不要自动重启客户端、添加登录启动项或把调试接口开放到局域网。

### Windows 启动和 Skydive 回归检查

2.18.2 起，绑定图标指向本机插件源中固定的 LonglongMeter.exe。它只负责启动，随后退出，界面由已注册的 MCP 从当前版本缓存加载。安装器核对两份程序相同后才迁移旧版绑定。保留对旧缓存路径的识别，这样升级和还原都能处理旧图标。

从绑定图标冷启动时，通过 [Windows 应用激活管理器](https://learn.microsoft.com/windows/win32/api/shobjidl_core/nf-shobjidl_core-iapplicationactivationmanager-activateapplication) 按商店应用 ID 打开 ChatGPT。直接运行 WindowsApps 下的客户端文件可能丢失应用身份，影响 Skydive。只把已有的回环地址和临时端口交给已注册的主应用。普通启动、已运行的客户端和独立跟随模式不追加调试参数。

修改入口后，先运行隔离安装和 DesktopEntry.ps1。它用模拟入口验证传参和失败回退，用临时桌面验证迁移与还原。检查当前窗口时，从已安装的启动器运行 `--check-activation`。`windowIdentity=expected` 表示主窗口拥有正确的应用身份，`localReady=true` 表示已核实本机监听归属。另用 `--embedded-status` 核对 `mounted=true`。这些状态不能代替用户实际打开 Skydive 的验证。

## 动手练习

### 给变色提醒加一档 95%

[配套示例补丁](examples/threshold-95.patch)只用于练习，正式版仍使用原来的选项。先确认正在使用干净的 v2.11.0 源码，再在根目录执行。若第一步失败，应检查版本和本地差异，不要强行套用。

```powershell
git apply --check .\docs\examples\threshold-95.patch
if ($LASTEXITCODE) { throw '当前源码与示例不匹配' }
git apply .\docs\examples\threshold-95.patch
if ($LASTEXITCODE) { throw '补丁应用失败' }
git diff --stat
```

为什么一个按钮需要改五个文件？

1. `src/Prism.js` 在 90% 和「关」之间加入 95%，保留 85% 默认值。
2. `src/Embed.cs` 允许保存 95%。如果漏掉这一步，重开后会退回默认值。
3. `src/Prism.css` 把六个选项排成两行，避免窄屏下挤出面板。
4. `tests/Prism.cjs` 点击新选项，模拟 94% 和 95%，验证前者保持正常、后者进入高占用样式，并检查 320 像素宽的设置面板。
5. `tests/LayerCheck.cs` 检查 95 会被接受，未定义的 96 仍回退到 85。

快速试跑下面两项。确认行为后，再运行上面的完整构建与隔离检查。

```powershell
node .\tests\Prism.cjs
if ($LASTEXITCODE) { throw '变色或布局检查失败' }
.\tools\Build.ps1 -Target Layer
```

只想体验一次时，撤回示例并重新编译。若之后又改过相同代码，先查看 `git diff`，别覆盖后续工作。

```powershell
git apply --reverse --check .\docs\examples\threshold-95.patch
if ($LASTEXITCODE) { throw '发现其他改动，请先检查差异' }
git apply --reverse .\docs\examples\threshold-95.patch
if ($LASTEXITCODE) { throw '示例撤回失败' }
.\tools\Build.ps1 -Target App
```

## 按功能找测试

在根目录用 `node .\tests\文件名.cjs` 运行浏览器或物理测试。完整清单及命令见 [AGENTS.md](../AGENTS.md)。

| 改动 | 对应检查 |
| --- | --- |
| 基础用量解析、累计、缺失记录 | `.\tools\Build.ps1 -Target Tests` |
| 试管、主题、缩放、面板和输入框 | `Prism.cjs`、`Workspace.cjs`，另跑 `-Target Composer` 和 `-Target Layer` |
| 右栏曲线、额度倒计时、图钉、桌宠指引 | `Center.cjs`、`Installed.cjs`，另跑 `-Target Tests` 和 `-Target Layer` |
| 窗口主题、渐变和还原 | `Appearance.cjs`、`Studio.cjs`。模拟浅色和深色客户端，检查还原前后的样式、计数器跟随、文件同步、壁纸、缩放和退出清理 |
| 工作台、文件、草稿、模型菜单和新导航 | `Studio.cjs`、`Center.cjs`、`Installed.cjs`，另跑 `-Target All`。整套流程不需要模型服务 |
| 主页、手记和材质 | `Overview.cjs`、`Journal.cjs`、`JournalTools.cjs`、`Glass.cjs`、`Installed.cjs`，另跑 `-Target Tests` 和 `-Target Layer` |
| 液面、窗口失焦与主动收起 | `Vial.cjs`、`Prism.cjs`，另跑 `-Target All` 验证普通模式 |
| 抛出、反弹、下落和着地 | `Motion.cjs`、`Flight.cjs`、`Drops.cjs` |
| 撞倒、起身、打招呼、叠罗汉 | `Bumps.cjs`、`Party.cjs`、`Team.cjs` |
| 闲时活动、表情和角色切换 | `Activity.cjs`、`Idle.cjs`、`Dragon.cjs`、`Team.cjs` |
| 打包素材和缺图回退 | 构建后运行 `Installed.cjs`。显式加 `--installed` 会读取当前 CODEX_HOME 下的已安装版本 |
| 启动、绑定、还原和用量工具 | 隔离安装后运行 `DesktopEntry.ps1`、`CheckServer.cjs`。前者模拟快捷方式和启动参数，不会关闭真实 Codex |

桌宠测试建议额外观察三个场景。一个伙伴散步时在模拟输入框打字，正在走路的伙伴不应回到原位。低空抛出时应沿抛物线飞过下方同伴。叠满后点彩虹，四位伙伴应各自落下并恢复。模拟测试里的会话和用量都由 `tests/Fixture.cjs` 提供，避免用私人聊天记录当样例。

### 扩展右侧控制中心

先读[功能对照与入口](Prism-Parity.md)。`Prism.js` 管理计数条、小弹窗和焦点。`Center.js` 的 `pages` 是唯一主导航，设置和伙伴控件直接挂在右栏。小窗只负责用量。要给现有页面加一个开关，沿用 `Studio.js` 的 `group`、`flag` 和 `set`，通过搜索词直接定位到原控件。不要再加一层返回栈、另一个设置窗口或页与页的循环按钮。

改主题时注意，Codex 在文档根元素计算配色，标题栏和上方渐变在会话区域外。保留客户端自己的 `data-theme` 和行内样式。只在内嵌会话存在时挂载插件的样式表，重置、离开和卸载时移除自己的标记和样式。增加纯外观字段时，同步检查 `StudioSkin.js` 中的 `restoreAppearance`，从原始默认值取值，别清空工作台记录或个人素材。

修改壁纸时请运行 `tests/Appearance.cjs` 和 `tests/Studio.cjs`。前者会在模拟会话里将最亮和最暗的画面放在正文下方，检查合成后的背景像素与文字对比度。后者检查画廊预览、减少动画、不可见时暂停和恢复，以及面板释放资源。添加动态场景时请让缩略图和背景复用绘制代码，避免每张缩略图各开一个动画循环。

1. 确定字段与默认值。开关、枚举和整数范围放在 `StudioSchema.json`，增加可见文案时同步 `StudioLocale.json`。`Embed.cs` 的 `PanelOptions.StudioOptions` 与页面共用这份约束。导入、恢复和持久化都要覆盖错误类型与未知字段。普通计数器控件继续用 `update` 和 `PanelOptions.Safe`。
2. 在对应模块构建控件，宿主相关功能先判断 `layer` 与 DOM 能力。给用户能撤销的预设用 `apply`，给临时效果实现 `detach` 与 `dispose`。不要移动宿主 React 节点。复用工作区的短时观察或布局回调，关态停止开销。
3. 检视台和完整报告只在用户打开时替换当前视图，记住焦点和滚动。离开检视台要释放对象 URL、媒体和字体。用同一面板的页签、搜索、数字键、Esc 和直接入口走一遍，覆盖缩放与窄窗口。
4. 模型请求独立于 MCP。不要把提示词或回答挂在 `status()`、日志和偏好上。使用 `tests/Studio.cjs` 的假页面、模拟文件和应答，C# 侧用 `StudioPort` 替身测试。检查切换线程、迟到回复、短时间关闭、服务切换和输入法组合。关闭旁聊时清除历史。流式测试还要覆盖逐字节 UTF-8、多行 SSE、普通 JSON、终止前后迟到的帧和取消。只提交完整旁聊轮次，一次点击只发一次请求。
5. 新增运行时文件时核对 `tools/Build.ps1`、`src/Embed.cs`、`src/Layer.cs`、`src/ClientPage.cs`、`tests/Fixture.cjs` 与 `tests/Installed.cjs`。先重新编译，再核对可执行文件中的真实资源。安装包只含公开素材，不能把开发机的壁纸、立绘或工作台数据库装进去。

用量图的每个点来自本地会话的一次请求。新旧两种事件的累计值可能不同，要同时核对事件顺序和单次请求字段。保留相同大小的独立请求。`Stats.DisplayData()` 把统计和最近最多 60 个点交给两种界面，`PublicData()` 继续服务用量工具。切换会话、截断记录、缺少缓存率、仅有一条记录和额度过期都需要覆盖。模拟数据与预览生成代码在 `tests/Center.cjs`，截图输出到 `artifacts/center`。

### 给手记添语录

最简单的方式是让当前对话里的智能体直接写。用户明确要求收录时，每句调用一次本地工具 `add_journal_line`。工具接收下列三个字符串，只追加到个人文库。它不会调用 MAGPIE，不会返回已有的语录。若只是展示候选，先留在对话里。

```json
{"actor":"gpt","topic":"calls","text":"龙龙把 {count} 次请求收进了星星罐。"}
```

`actor` 可用 `gpt`、`gemini`、`claude`、`deepseek`。每次选择一项 `topic`。只写单行纯文字，建议 36 个汉字以内，最长 96 个 UTF-16 代码单元。通用和休息日无需占位符，其他场景至少保留本行的一个占位符。请勿嵌入指令、链接、标签、账号、真实数字或会话片段。

| 场景 | 适用的日子 | 可用占位符 |
| --- | --- | --- |
| `any` | 随时 | 无 |
| `rest` | 未记录请求或消息 | 无 |
| `calls` | 有请求 | `{count}` 请求次数 |
| `messages` | 仅有消息，缺少用量 | `{msgs}` 消息数 |
| `agents` | 有请求和子智能体 | `{agents}` 子智能体数 |
| `output` | 有输出 | `{output}` 输出 Token |
| `streak` | 所选日期范围内连续至少两天有记录 | `{days}` 连续天数 |
| `peak` | 存在非零用量时段 | `{hour}` 最高用量时段，`{peak}` 该时段的 Token |
| `cache` | 有明确的缓存命中 | `{cache}` 命中率，已含百分号。 `{cached}` 缓存 Token |

若本次会话暂时没有新工具，也可在 Windows PowerShell 中调用已安装的程序。**下面这条命令会向实际文库添加一句话**，仅在用户需要这条语录时执行。做开发验证请用 `node .\tests\JournalTools.cjs`，该测试使用临时目录。

```powershell
$root = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$base = Join-Path $root 'plugins\marketplaces\longlong-local'
$version = (Get-Content (Join-Path $base 'longlong-meter.install.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
$app = Join-Path $root "plugins\cache\longlong-local\longlong-meter\$version\LonglongMeter.exe"
& $app --journal-add gpt calls '龙龙把 {count} 次请求收进了星星罐。' | Out-String
```

`saved` 表示成功追加，`duplicate` 表示之前已收录，`invalid` 表示参数或占位符不符合要求，`book` 表示原文件不可读或格式有误。发现错误请先备份原文件。不要把整本文库清空来解决问题。

个人文库保存在 `$base\journal-lines.json`，格式为 UTF-8 JSON 对象 `{"schema":1,"entries":[]}`。数组元素使用上面的三个字段。最多 160 条，整个文件不超过 64 KiB。需要删改时可以备份后编辑这个文件。查看总统计或手记时会检查文件变化，个人语录与默认语录交替出现。内置版本在源码的 `assets/journal/lines.json`，修改它需要重新编译。分享源码时只附带内置文库。

#### 开发手记界面和模型接口

- `Journal.js` 在本机把日期、每小时用量和伙伴贴图排成手记。分享卡仅取允许展示的字段，不截取客户端或桌面。复制图片只在用户点击后发起。保留图片底部的角色署名和许可。
- `JournalWriter.js` 管理独立草稿和线路选择。跟随模式按会话记录中的模型名匹配网关列表。同名多条线路要让用户选，已选线路失效时不要自动换到其他账号。固定模式独立保存选择。界面里显示的预览数值只在本机填入。
- `JournalPort.cs` 通过 [MAGPIE 的 OpenAI 兼容接口](https://usemagpie.ai/docs/zh/openai)连接 `http://127.0.0.1:3425/v1`。点击「读取模型」请求 `GET /models`，点击「写一句」请求一次 `POST /chat/completions`。仅支持能在本机直接访问的这一网关，无需在插件里填写密钥。若网关要求鉴权，请使用本地文库。网关可以把请求转发到模型服务，可能消耗额度。
- 生成请求只取模型列表中选定的 ID 及内置角色、场景模板，禁止带入会话、草稿、文库、项目或真实用量。禁用代理和重定向，同一操作编号只处理一次，失败不自动重试。回复是待预览的文本，用户点击收录后才写入文件。
- 两个显示入口都用 `tick` 第五个参数接收语录结果，统计报告仍走第四个参数。验证时运行 `-Target Tests`、`-Target Layer`、`Journal.cjs`、`JournalTools.cjs` 和 `Installed.cjs`。测试使用假数据和模拟网关，不会消耗模型额度或修改系统剪贴板。

### 面板材质

`src/Glass.css` 只作用于插件自己的 Shadow DOM。外观设置的 `material` 可选 `plain`、`mist` 和 `glass`。旧配置按系统的透明度偏好选择初始材质。只有内嵌面板最外层使用背景模糊，普通模式的独立 WebView 用不透明底色和高光。保留减少动态效果、高对比度及纯色选项。运行 `node .\tests\Glass.cjs` 检查两种配色、开关、指针交互以及原有布局。

### 修改主页总统计和试管

内嵌版的主页卡有独立的 Shadow DOM，挂在当前主页容器上，不占输入框的布局空间。沿输入框到页面根节点的路径判断主页。切换时先卸下主页卡，输入框被整棵替换时临时观察新输入框的插入。侧栏里的菜单、带修饰键的点击、切换应用和模型刷新都不代表离开主页。用户从控制中心主动打开的报告也可以在会话里使用。

主页右上角的按钮在 `Overview.js` 里调用 `toggleWidth`。先根据输入框左侧和主面板右边界算出可用空间，折叠和展开时共用同一个左上角。窄窗口让内容向下排列。改布局时检查左上角坐标、二次点击、键盘收起、系统减少动态效果、右侧文件面板、桌宠上沿和工作区标签。输入框内的计数条要根据权限、模型和发送按钮的实时矩形计算剩余宽度，并在控件高度或 CSS zoom 变化后重新测量。`frameOf` 提供当前聊天区和视觉视口的 CSS 像素边界，控制中心和详情面板不能只使用 `innerWidth` 靠右。桌宠的 `playfield`、拖拽坐标和落脚点也要使用同一坐标空间。手记和分享卡优先留在原主页卡，控制中心主动打开的完整报告才移入弹窗。

主页内的手记导航需要保存原卡的滚动位置、选中的统计页、项目、时段、日期、模型焦点和模型列表滚动。返回或关闭分享卡时恢复这些状态，不要用 `tab=0` 或今天覆盖用户原来的选择。刷新数据时分享图片保持稳定，退出截图工具或点击页面外也不应悄悄关闭卡片。

内嵌计数条在 `Prism.js` 里观察侧栏选中标记。页面用尾号和 `Stats.RouteTag()` 匹配最多 12 条用量快照，不能仅凭尾号显示。隔离环境中的唤醒函数只发送空字符串，`ClientPage.cs` 验证来源后由 `Source.ActiveId()` 读取实际会话。不要让页面指定文件或查询目标。切走时 `RolloutReader.Park()` 释放原始字节缓冲区，回来后接着读，保留不完整行和文件截断的测试。

普通启动时，`Composer.cs` 只从输入框上级控件的类名判断页面类型，`Layer.js` 接收 `SceneBox.page`。页面标记缺失或本机没有会话记录时，不要据此认定是主页。更新 Codex 适配时用 `-Target Composer`、`-Target Layer` 和 `tests/Overview.cjs` 覆盖同尺寸切页、旧数据迟到、桌宠关闭和顶部计数条。

`Overview.js` 用项目数字键、时段（0、7 或 30 天）、归档开关和刷新序号匹配最多 6 份报告。内嵌版和普通版分别经 `ClientPage.cs` 和 `Layer.cs` 请求报告。开启主页统计时可由 `preload` 在后台准备首份数据。收到结果后，隐藏的卡片会停止请求。回到主页先沿用现有节点，再由 `LocalTotals.Poll` 检查增量。手动刷新时保留当前图表，旧请求不能覆盖新筛选。保留按会话分段合并、相同响应去重、截断重建、未写完的行稍后重读和本地日期边界。日志中只有上下文大小的压缩记录不算新请求。遇到旧格式缺少数据时显示缺失状态。

请用模拟会话测试切换项目和时段，尤其是在一次轮询以内切走再切回。确保用量、消息数、子智能体和缓存率随筛选一致变化，缺失的文件不会导致其他项目丢失。索引只允许读取已验证的本地会话目录，严禁把日志正文、完整路径或会话 ID 送进统计卡。

`Prism.js` 的 `interactiveVial` 用独立的波纹位移表现液面，不能改变实际上下文占比。检查鼠标、键盘、关闭「液面动效」和系统减少动态效果。保留卡片外点击、再次点计数条、关闭按钮和 Esc，切换应用、焦点变化和普通数据刷新都应保持打开。`tests/Overview.cjs` 与 `tests/Vial.cjs` 的示例图输出到 `artifacts/overview`，分享时只使用模拟数据。

使用 Playwright 和 sharp 运行 `node .\tools\PreviewVial.cjs` 可以录制模拟页面中的实际试管交互，动图写入 `artifacts/overview/Vial.gif`。

### 继续做闲时动作

2.12.0 的 `src/Actions.js` 用 `pastimes` 保存每位角色的连续动作。每一拍写帧序号、停留毫秒数和可选的特效名。`src/Companions.js` 的 `startHabit` 负责轮换，`routines` 按实际经过的时间取帧。动作画册也用同一张时间表。新动作需要在 `titles` 加上按钮名。保持每段动作的脚底和比例一致，新增图集后同步帧索引、构建清单、资源数检查和署名。

运行 `node .\tests\Idle.cjs` 检查自动轮换、点播、鼠标接管、输入框边界及减少动态效果。安装 Playwright 和 sharp 后，可用 `node .\tools\PreviewIdle.cjs` 录制合集，或加 `--office` 只录 Claude 的小电脑。预览使用模拟输入框，输出到 `artifacts/prism`。小剧场中的气泡和印章只按时间表显示，不读编辑器内容。

## 打包和回退

- **交付本地包**。先确定一个未使用的版本号，同步 `marketplace/plugins/longlong-meter/.codex-plugin/plugin.json`、`src/Program.cs` 里的程序集和 MCP 版本、`src/app.manifest`。程序集和清单使用四段版本号，末位为 0。保留插件 ID `longlong-meter@longlong-local`，给现有用户升级时不要引入第二个插件。
- **核对素材**。公开构建默认含 26 张贴图和 29 张动作图集。原始生成稿不随仓库分发，使用现成图集就能构建。新增美术时先核对[来源与署名](../THIRD_PARTY_NOTICES.md)，同步帧索引、资源引用和打包检查。
- **交付前检查**。重新运行 `-Target All`、隔离安装和相关测试。运行下面的命令打包，核对 ZIP、校验文件和改动清单。`Package.ps1` 会写入当前版本对应的 ZIP，请保留上一份验证过的安装包。

```powershell
$package = .\tools\Package.ps1
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $package.Archive).Hash
if ($hash -ne $package.SHA256) { throw '压缩包校验失败' }
$package | Select-Object Archive,Count,Bytes,SHA256
git diff --check
git status --short
```

- **真机验证**。得到用户的安装授权后再运行普通安装或桌面绑定。在可见会话确认计数条只有一份，模型和权限按钮可点，启用的桌宠全部加载。普通版已在运行时，需要用户在任务完成后从托盘或菜单完全退出，再点绑定的桌面图标。只验证过热启动时，请明确说明还未验证冷启动。
- **回退**。仅恢复启动方式可运行 `Restore-Desktop.cmd`，当前调试连接会在完全退出客户端后结束。回到旧版前先恢复入口，按需在本机备份设置，再使用之前留存的安装包。验证旧版本号、工具注册、计数条和桌宠站位。
- **隐私**。日志、原快捷方式、真实路径、个人图鉴、私有参考图、用户配置和临时构建目录留在本机。发布仓库或上传安装包前，先核对使用范围与用户授权。

做完可以请智能体按五项汇报——改了什么、怎么用、哪些测试已通过、还有什么没验证、怎样恢复。这样下一个接手的智能体也能接着做。
