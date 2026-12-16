<p align="center"><img src="marketplace/plugins/longlong-meter/assets/dragon.png" width="116" height="116" alt="流口水的 GPT 白龙"></p>

# 龙龙 · Codex Token 计数器

**这是一个用「妈妈coding」做出来的 Codex 插件。** 我和妈妈（Codex）一起做了它。我给妈妈看参考图、提想法，在聊天时试手感，妈妈写代码、调动画、跑测试。我们最早只想知道上下文还剩多少，后来在输入框上养了四位小伙伴。

[下载 Windows x64 安装包](https://github.com/Just-Miku094/codex-token-meter/releases/latest) · [给智能体的安装说明](AGENTS.md) · [角色署名与许可](THIRD_PARTY_NOTICES.md)

![试管用示例数据展示上下文、缓存和额度，收起后只保留一行](docs/Meter.png)

## 装好后，照常打开 Codex

适用于 **Windows 10/11 x64** 的 Codex 桌面端。需要能管理本机插件的 Codex CLI、.NET Framework 4.8 和 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。未提供 macOS、Linux 或网页版支持。无需管理员权限，无需填写 API Key。

1. 从 [Releases](https://github.com/Just-Miku094/codex-token-meter/releases/latest) 下载 `Longlong-Codex-Meter-2.10.0.zip`。这是带程序的安装包。可用 `Get-FileHash` 与发布页的 SHA-256 对照。程序未签名，请先核对来源。
2. **完整解压**到普通文件夹，检查安装脚本后双击 `Install.cmd`。也可以在解压目录用 PowerShell 运行 `.\Install.ps1`。如系统限制运行下载的脚本，请遵循本机安全策略，或让智能体从已核实的源码构建。
3. 正常打开 Codex 的本地会话。首次安装如还未加载插件，完整退出一次 Codex 再用原图标打开。后续不用额外启动器。无需调试端口，也无需修改官方程序。

### 也可以把这段话发给自己的智能体

> 请帮我安装 https://github.com/Just-Miku094/codex-token-meter 的最新正式版。先读 README、AGENTS.md 和第三方声明，核对系统和下载校验值，按项目说明安装到当前用户的 Codex 插件目录。不要改动官方启动入口或开启调试。检查插件已启用、两个工具已注册，再告诉我怎么打开。不要上传我的会话或日志。

## 用法

点计数条可查看上下文占用、剩余 Token、缓存命中率、输出速率、首字耗时、会话累计和最近记录的额度。点外面、按 Esc 或点 × 都能收起面板。齿轮里可以换主题、换试管或圆环、调整显示位置和提醒阈值。

### 右键计数条 → 窗口连接

- **窗口内嵌**是默认选项。插件把自己的透明显示区域作为子窗口放进 Codex。移动主窗口时，系统带着计数条和桌宠一起移动。桌宠从“处理中”标签后面经过，不会为了标签换站位。
- **独立跟随**适用于内嵌显示不兼容的电脑。插件会在拖动或调整 Codex 窗口时暂时隐去，松开后重新对齐。
- 点一次即可切换，选择会保存在本机，下次打开 Codex 自动沿用。两种方式都不需要额外启动图标。

- **上下文**反映最近一次可用记录。累计量会重复计入多次请求中的上下文。缓存输入已包含在输入中，推理已包含在输出中。
- **速率和首字耗时**由本地事件时间估算。**额度**是最近一次记录，不能作为实时账户账单。记录缺失时显示横线。
- **只想看数字**可以在「AI 娘桌宠」里关掉桌宠。「退出计数器」会隐藏整个界面，要恢复可以对 Codex 说「显示 Token 计数器」。

## 在输入框上养四位伙伴

![GPT 龙送星星、Gemini 比心、Claude 送花、DeepSeek 分饭团](docs/Friends.gif)

右键任意伙伴可以选出场成员、大小、活动频率、贴图、互动图鉴和动作画册。双击换表情。她们各自决定什么时候散步、打盹和互送礼物。

- 抓住拖到对话区，停稳松手就会落下来。移动时松手可以抛出去。一个人落到另一位头上时才会触发接应。
- 四层叠满后点彩虹可以推倒。也可以打开「偶尔倒塔」，等她们自己没站稳。
- GPT 龙起身后拍裙摆，Claude 擦擦眼泪自己站起来。哈吉咪趴着哭时，点一下就能扶她起来。大肥鱼很难撞倒，重重落地时倒能把其他三位震起来。

上面的画面来自模拟会话，数字均为示例。

## 启动方式与本机数据

插件 ID 为 `longlong-meter@longlong-local`。安装器调用 Codex 的插件命令注册本机插件源，并把 MCP 启动路径指向本机默认版本缓存。**请用安装脚本**，单独复制插件清单不会生成可运行的路径。

Codex 初始化本插件的 MCP 服务时会自动启动一个本机界面进程。它用 Windows UI Automation 获取输入框和按钮的几何位置，在自带的本机 WebView2 界面内绘制内容。内嵌指 Windows 子窗口，与 Codex 内部网页的输入组件相互独立。它不向客户端网页写入脚本，切到其他程序时会隐藏。系统不允许内嵌或缩放模式不一致时会退回独立跟随。窄窗口优先留出模型和权限按钮。客户端布局更新、弹窗、缩放或 WebView2 不可用时，界面可能临时隐藏或只显示基础计数条。没有修改 Codex 文件或添加系统开机启动任务。

程序在本机只读打开 `.codex-global-state.sqlite`、`state_*.sqlite` 和对应的 `sessions` 会话记录，提取会话定位、计时、模型、用量和任务状态。日志本身可能含消息正文。程序不向外部服务上传会话，不读取输入框文字、密码或剪贴板。`current_usage` 把统计、时间和会话 ID 末尾等信息返回给调用它的 Codex 会话，`show_meter` 显示窗口。分享诊断输出前请自行去掉标识符和路径。

| 项目 | 位置 |
| --- | --- |
| 默认根目录 | `%USERPROFILE%\.codex`，设置了 `CODEX_HOME` 时使用该目录 |
| 已安装程序 | `plugins\cache\longlong-local\longlong-meter\2.10.0` |
| 插件来源及外观、站位和图鉴记录 | `plugins\marketplaces\longlong-local` |
| 本地 WebView2 运行缓存 | `%LOCALAPPDATA%\LonglongMeter\WebView` |

## 更新与卸载

更新时用新版安装器覆盖安装，会保留外观和站位。卸载前先保存工作并完全退出 Codex，再在解压目录运行 `.\Uninstall.ps1`。卸载会移除插件和对应设置，保留会话、其他插件和 WebView2 本地缓存。也可执行下列命令调用安装时保存的卸载脚本。

```powershell
$root = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
& (Join-Path $root 'plugins\marketplaces\longlong-local\Uninstall.ps1')
```

## 从源码构建

完整源码见 [GitHub 仓库](https://github.com/Just-Miku094/codex-token-meter)。以下命令在源码根目录运行。系统自带的 .NET Framework x64 编译器即可构建。编译前会校验 WebView2 SDK 文件。`-TestInstall` 使用隔离的本机配置，不需要登录测试账号。

```powershell
.\tools\Build.ps1 -Target All
.\Install.ps1 -TestInstall
.\tools\Package.ps1
```

系统测试通过后，执行 `.\Install.ps1` 可安装到当前用户。需要重新编译本地改动时使用 `.\Install.ps1 -Rebuild`。浏览器测试另需 Node.js、Playwright 和 Chrome，详见 [AGENTS.md](AGENTS.md)。

## 署名和许可

代码和原创文档文字采用 [MIT](LICENSE)。**含角色的安装包仅用于非商业分享。** 26 张 CrossPet 贴图、148 帧改编动作和相关演示图按 [CC BY-NC-SA 4.0](CC-BY-NC-SA-4.0.txt) 署名、非商业使用、相同方式共享。白龙头像及第三方组件另列。感谢 CrossPet（lokicorvus）、ZipZipPipe、上善无形和社区设定作者。灵感来自 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism)。

请阅读[完整第三方声明](THIRD_PARTY_NOTICES.md)和[美术来源](assets/gijinka/CREDITS.md)。本项目为独立同人作品，与各品牌及原作者没有官方隶属或背书关系。
