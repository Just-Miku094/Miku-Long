# 给协助安装和开发的智能体

用户要安装时，先核对操作系统、来源和使用范围。支持有桌面访问权限的 Windows x64。本项目包含仅限非商业使用的角色图，见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 安装并确认

1. 在当前用户下操作，遵守已有 `CODEX_HOME`。先看 `Install.ps1` 和 `tools/Get-CodexExecutable.ps1`。检查正式包的 SHA-256 和来源，不执行来历不明的副本。
2. [最新正式版](https://github.com/Just-Miku094/codex-token-meter/releases/latest) 解压后在项目根目录运行 `.\Install.ps1`。如果是源码仓库，同一脚本在缺少程序时会编译。使用 `-Rebuild` 重新编译本地改动。预编译包不含编译脚本。
3. 安装器会用 Codex 自带的 CLI 注册 `longlong-local` 和 `longlong-meter@longlong-local`，生成当前用户的绝对 MCP 路径，并核对实际缓存。不要把一台机器生成的 `.mcp.json` 复制给另一位用户。不要改动官方入口、开启调试端口、更改系统执行策略或取用用户凭证。
4. 检查结果中的 Enabled、Bridge 和 Running。当前没有本地会话或窗口不在前台时，界面可以处于 waiting。进入本地会话后，程序应在工具栏空隙、独立行或顶栏显示。attached 为真表示通过系统子窗口连接。两种显示方式都可以右键计数条，在“窗口连接”中切换。若用户手动退出过本次计数器，请用插件的 `show_meter` 恢复。不要强关正在处理任务的客户端。
5. 只报告必要状态。不要公开会话内容、完整诊断结果、路径、设置、截图或日志。卸载由用户提出后，保存工作、关闭客户端，再运行 `.\Uninstall.ps1`。

## 可选的本地检查

```powershell
. .\tools\Get-CodexExecutable.ps1
$cli = Get-CodexExecutable
& $cli plugin list --marketplace longlong-local --json
$root = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$version = (Get-Content .\marketplace\plugins\longlong-meter\.codex-plugin\plugin.json -Raw -Encoding UTF8 | ConvertFrom-Json).version
$app = Join-Path $root "plugins\cache\longlong-local\longlong-meter\$version\LonglongMeter.exe"
$state = & $app --diagnose | Out-String | ConvertFrom-Json
$state | Select-Object running,found,foreground,locator
$state.layer | Select-Object ready,loaded,count,inline,attached
```

## 仅源码仓库

`.\tools\Build.ps1 -Target All` 编译应用，并在屏幕外检查 WPF 和 WebView2。`.\Install.ps1 -TestInstall` 只写入 `artifacts\install-test` 下的隔离配置。运行以下脚本前先做上述两步。需要 PowerShell 7、Node.js、Playwright 和 Chrome。可用 `PLAYWRIGHT_MODULE` 指定本地 Playwright 模块目录，`CHROME_PATH` 指定浏览器。

```powershell
. .\tools\Get-CodexExecutable.ps1
node .\tests\CheckServer.cjs (Get-CodexExecutable)
if ($LASTEXITCODE) { throw 'MCP verification failed' }
foreach ($case in 'Motion','Workspace','Party','Activity','Bumps','Flight','Drops','Team','Prism','Dragon','Installed') {
    node ".\tests\$case.cjs"
    if ($LASTEXITCODE) { throw "Test failed ($case)" }
}
```

`.\tools\Package.ps1` 只接收公开素材构建。发布前核对插件版本、代码许可、第三方声明、头像、图集、校验文件和安装包内容。不要提交本机缓存、原始参考图、生成器临时文件、运行日志、安装目录或凭据。
