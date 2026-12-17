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
foreach ($case in 'Prism','Installed') {
    node ".\tests\$case.cjs"
    if ($LASTEXITCODE) { throw "检查失败 ($case)" }
}
```

预期能看到 `Enabled` 为真、`Bridge` 为 `longlong_meter`，空配置下用量为空是正常现象。v2.11.0 练习版会验证 46 张 WebP 和 148 帧动作。v2.12.0 公开素材构建会验证 55 张 WebP 和 220 帧动作。源码修改后如果只运行旧的程序，效果不会更新，先重新编译。

## 从哪里开始改

| 想改什么 | 先看这里 | 容易漏掉的地方 |
| --- | --- | --- |
| 计数条、面板、主题和试管 | `src/Prism.js`、`src/Prism.css`、`src/Instrument.css` | 改窄屏布局后还要能点模型和权限按钮，面板可以点外面或按 Esc 收起 |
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
| 抛出、反弹、下落和着地 | `Motion.cjs`、`Flight.cjs`、`Drops.cjs` |
| 撞倒、起身、打招呼、叠罗汉 | `Bumps.cjs`、`Party.cjs`、`Team.cjs` |
| 闲时活动、表情和角色切换 | `Activity.cjs`、`Idle.cjs`、`Dragon.cjs`、`Team.cjs` |
| 打包素材和缺图回退 | 构建后运行 `Installed.cjs`。显式加 `--installed` 会读取当前 CODEX_HOME 下的已安装版本 |
| 启动、绑定、还原和用量工具 | 隔离安装后运行 `DesktopEntry.ps1`、`CheckServer.cjs`。前者模拟快捷方式和启动参数，不会关闭真实 Codex |

桌宠测试建议额外观察三个场景。一个伙伴散步时在模拟输入框打字，正在走路的伙伴不应回到原位。低空抛出时应沿抛物线飞过下方同伴。叠满后点彩虹，四位伙伴应各自落下并恢复。模拟测试里的会话和用量都由 `tests/Fixture.cjs` 提供，避免用私人聊天记录当样例。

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
