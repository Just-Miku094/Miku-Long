# 给协助安装和开发的智能体

用户要安装时，先核对操作系统、来源和使用范围。支持有桌面访问权限的 Windows x64。本项目包含仅限非商业使用的角色图，见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

接到二次开发任务时先看[智能体二次开发指南](docs/Agent-Guide.md)，按功能选择测试。里面的 95% 练习只用于演示，不要在普通安装时应用。

## 安装并确认

1. 在当前用户下操作，遵守已有 `CODEX_HOME`。先看 `Install.ps1`、`tools/Get-CodexExecutable.ps1` 和 `tools/DesktopShortcut.ps1`。从[项目正式发布页](https://github.com/Just-Miku094/Miku-Long/releases/latest)取得安装包和校验文件。用 `Get-FileHash` 校验 SHA-256，检查来源并完整解压。不要运行来历不明的副本。
2. **用户明确选择输入框内嵌并已知晓风险时，直接运行 `.\Install.ps1 -BindDesktop`。** 该方式在可信个人电脑上使用。它备份并绑定当前用户已有的商店版 Codex 桌面快捷方式。以后从此图标启动时会在本机启用调试连接，其他本机程序可能通过连接查看或操作客户端。仅点击启动，不加 Windows 登录自启。普通安装运行 `.\Install.ps1`，更新会保留已有选择。源码树缺少程序时会编译。使用 `-Rebuild` 重新编译本地改动。预编译包不含编译脚本。
3. 安装器用 Codex 自带的 CLI 注册 `longlong-local` 和 `longlong-meter@longlong-local`，生成当前用户的绝对 MCP 路径，并核对实际缓存。不要把一台机器生成的 `.mcp.json` 复制给另一位用户。不要更改官方应用文件、任务栏、系统执行策略或取用用户凭证。
4. 检查返回的 `Enabled`、`Bridge`、`Running` 和 `DesktopEntry`。在可见的本地会话中复查 `DisplayMode` 与 `Position`。若当前 Codex 已普通启动，请用户保存工作、从菜单或托盘完全退出，再点绑定的桌面图标。不要强关正在工作的客户端。若只能确认绑定成功，应说明仍需重开后验证，不要把已启用写成已嵌入。
5. `composer` 表示已接入输入框，`native` 表示 Windows 子窗口，`follow` 表示独立跟随。普通启动时如检测到可能遮住控件的硬件合成窗口，会使用独立跟随。确认计数条可见且未遮挡按钮。若启用了桌宠，核对 `loaded` 和 `count`。窗口不在前台或还没有输入框时可能显示 waiting。若用户手动退出过本次计数器，请用插件的 `show_meter` 恢复。
6. 只报告必要状态。不要公开会话内容、完整诊断结果、路径、设置、截图或日志。解除绑定运行 `.\Restore-Desktop.ps1`，完全退出 Codex 才能结束已打开的调试连接。卸载由用户提出后，保存工作、关闭客户端，再运行 `.\Uninstall.ps1`。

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
$state.layer | Select-Object ready,loaded,count,inline,mode,attached,fallback
```

## 每日手记

用户明确要给 Miku-Long 伙伴添语录时，优先用本机工具 `add_journal_line`，每次加一句。接口和离线命令见[开发指南](docs/Agent-Guide.md#给手记添语录)。只写可复用的短句，保留数字占位符，别把对话或项目带进文库。只问方案或想预览时无需保存。普通安装、开发和自动测试均不调用真实模型。手记面板的 MAGPIE 需要用户主动点「写一句」，每次可能占用额度。

## 工作台与隐私

先核对[移植范围和操作入口](docs/Prism-Parity.md)。开发时保持单层控制中心。右键计数条和右键伙伴分别进入同一面板的设置和桌宠页。检视文件后回到此前的阅读位置。

工作区、草稿、翻译和模型测试都使用虚构页面、文件和模拟应答。不要从真实会话提取提示词、读取本机草稿或向真实模型发送测试请求。支持的本机服务和可选开关见上面的对照文档。用户决定是否使用服务及发送哪些文字。

## 仅源码仓库

`.\tools\Build.ps1 -Target All` 编译应用，并在屏幕外检查 WPF 和 WebView2。`.\Install.ps1 -TestInstall` 只写入 `artifacts\install-test` 下的隔离配置。运行以下脚本前先做上述两步。需要 PowerShell 7、Node.js、Playwright 和 Chrome。可用 `PLAYWRIGHT_MODULE` 指定本地 Playwright 模块目录，`CHROME_PATH` 指定浏览器。

```powershell
. .\tools\Get-CodexExecutable.ps1
& .\tests\DesktopEntry.ps1
node .\tests\CheckServer.cjs (Get-CodexExecutable)
if ($LASTEXITCODE) { throw 'MCP verification failed' }
foreach ($case in 'Motion','Workspace','Party','Activity','Idle','Bumps','Flight','Drops','Team','Prism','Center','Vial','Overview','Journal','JournalTools','Glass','Studio','Appearance','Dragon','Installed') {
    node ".\tests\$case.cjs"
    if ($LASTEXITCODE) { throw "Test failed ($case)" }
}
```

`.\tools\Package.ps1` 只接收公开素材构建。打包前核对插件版本、代码许可、第三方声明、头像、图集、校验文件和安装包内容。不要提交本机缓存、原始参考图、生成器临时文件、运行日志、安装目录或凭据。
