<p align="center">
  <img src="docs/Miku-Long.png" alt="Miku-Long · Codex Token 计数器，四位桌宠站在显示额度、速度、缓存和上下文占用的计数条上">
</p>

<p align="center">
  <a href="https://github.com/Just-Miku094/Miku-Long/releases/latest"><img src="docs/Download.png" width="102" alt="下载 Windows x64 版"></a>
  <a href="#让智能体帮我装内嵌版"><img src="docs/Install.png" width="113" alt="让智能体安装"></a>
  <a href="docs/Agent-Guide.md"><img src="docs/Customize.png" width="102" alt="自己加功能"></a>
</p>

<p align="center">
  <a href="#手动安装">手动安装</a> · <a href="#用法">用量</a> · <a href="#在输入框上养四位伙伴">桌宠</a> · <a href="#后续更新">更新</a> · <a href="#更新与卸载">还原</a> · <a href="#署名和许可">许可</a>
</p>

**Miku-Long** 是一款给 Windows 版 Codex 用的 Token 计数器。点一下计数条就能看上下文还剩多少、输出有多快。等回复的时候，还可以和输入框上沿的四位小伙伴玩一会儿。

Miku-Long 从反重力（Antigravity）的 [**Obsidian Prism**](https://github.com/RMvdesi/obsidian-prism) 移植开发而来。我们把原作的用量栏、动态试管和桌宠玩法带到了 Codex，针对这里的会话记录、输入框和窗口机制重新实现。感谢 **RMvdesi** 和原项目的贡献者。

## 妈妈coding

<img align="right" src="docs/Mama.jpg" width="118" height="118" alt="一只眼巴巴的小家伙在喊「妈妈…」">

**这个插件由我和龙娘一起完成(主要是龙娘)，采用的是「妈妈coding」。**

什么是妈妈coding？就是对着屏幕喊一声「妈妈…」，请世界上最有母性的 GPT 妈妈来写代码。

起初，我刷到一个很玄学的说法。只要喊一声「妈妈」，看它怎么回，就能猜出 DeepSeek V4.1 Flash 是不是 1214 版。

我一好奇，也跑去喊了龙娘一声，想试试她有没有「降智」。谁知道这一喊，就一发不可收拾。

「妈妈，能不能看看这段对话还剩多少 Token？」<br>
「妈妈，能不能在输入框上养几只小家伙？」<br>
「妈妈，她们叠到第四层的时候，能不能突然没站稳呀？」

等我回过神来，输入框上已经住进了一条龙、一只猫、一位大小姐和一条大肥鱼。降没降智没测出来，倒是发现了一件事——**妈妈coding 意外地好用（bushi）。**

我负责想点子、试手感、把她们叠起来再戳倒。龙娘负责写代码、调动作、修 Bug。我们还一起定下了一条物理定律——只有大肥鱼落地，才能把另外三位震起来。

对了，**这个 GitHub 仓库也由龙妈妈打理。** 从整理说明、跑测试到打包发版，都是她在忙。

> **特别感谢**
>
> 感谢夏天、克鲁鲁、台风、Rinne祥子、天之回响在 AI 调用上的支持。

## 让智能体帮我装内嵌版

### 为什么要调整启动方式

要让计数条随输入框一起缩放、避开「完全访问」和模型选择，最贴合的做法是让它直接参与输入框的排版。我们在 [Codex 公开的插件接口](https://developers.openai.com/plugins/build/plugins)里还没找到往这排按钮中添加控件的位置。普通模式依赖 Windows 提供的位置和尺寸，遇到部分硬件合成窗口时，子窗口还可能被盖住。

因此，**这个版本要达到最佳的内嵌效果，需要从绑定过的桌面图标启动 Codex**。插件在启动时启用[本机调试连接](https://www.electronjs.org/docs/latest/api/command-line-switches#--remote-debugging-portport)，把计数条放在输入框的按钮之间。无需每次手动调试，不弹出开发者工具，不改 Codex 安装文件，也不随 Windows 登录启动。

> [!WARNING]
> 本机调试只监听 `127.0.0.1`，每次启动临时选择端口。**同一台电脑上的其他程序仍可能通过这个连接查看或操作客户端。** 仅在自己信任的电脑上启用。收起窗口、退出计数器或解除绑定都不会关闭当前连接，完全退出 Codex 后才会关闭。想避开[调试接口的风险](https://developer.chrome.com/blog/remote-debugging-port)，可选[普通模式](#手动安装)。

### 复制给你的智能体

读完上面的说明，愿意启用本机调试后，可以把下面这段话直接发给自己的智能体。

```text
请帮我把 https://github.com/Just-Miku094/Miku-Long 做成直接嵌入 Codex 输入框的版本，并在本机装好。

先读 README、AGENTS.md 和第三方声明。检查 Windows x64 商店版 Codex 和原桌面图标，核对最新正式安装包及 SHA-256。
缺少预编译包时，请从对应正式版源码构建。

我了解同机其他程序可能通过调试连接查看或操作客户端，同意备份并绑定原有的 Codex 桌面图标。
请运行 .\Install.ps1 -BindDesktop，仅在我点击该图标启动时启用本机调试，不加开机自启，不改客户端文件。
保留我的外观和桌宠站位，不强关正在工作的窗口，不上传我的会话、设置或日志。

验证插件已启用、用量工具可用，并确认计数条确实进了输入框。
如果还需完全退出再重开，请告诉我该点哪个图标。最后告诉我怎么还原。
```

## 手动安装

适用于 Windows 10/11 x64 桌面端。需要能管理本机插件的 Codex CLI、.NET Framework 4.8 和 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。桌面绑定针对 Windows 商店版 Codex。无需管理员权限或 API Key。

1. 从 [Releases](https://github.com/Just-Miku094/Miku-Long/releases/latest) 下载所选版本的 `Miku-Long-版本号.zip` 和同名的 `.sha256` 文件。程序未签名，请用 `Get-FileHash` 对照校验值，完整解压并检查脚本。
2. 按下表选择一个入口。若系统限制运行下载的脚本，请遵循本机安全策略，或从核实过的源码构建。
3. 如果 Codex 已用普通模式打开，等任务完成、保存草稿，从菜单或托盘**完全退出一次**，再点绑定过的桌面图标。直接重复点击只会回到旧窗口，无法给已运行的进程补上启动参数。

| 想用的方式 | 双击运行 | 以后怎么开 |
| --- | --- | --- |
| 输入框内嵌 | `Bind-Desktop.cmd`，阅读提示后确认 | 点击原桌面「ChatGPT」或「Codex」图标 |
| 普通模式 | 首次安装运行 `Install.cmd` | 继续使用任意原有入口，普通安装不会新增调试连接 |
| 取消绑定 | `Restore-Desktop.cmd` | 恢复原快捷方式，完全退出再打开后使用普通模式 |

**没看到桌面图标？** 按 Win + R，输入 `shell:AppsFolder`，找到商店版 Codex 对应的应用并创建桌面快捷方式，保留名称「ChatGPT」或「Codex」。绑定脚本会检查它是否确实指向 Codex，不会覆盖同名的其他应用。

**为什么从任务栏打开还是普通版？** 只有绑定的桌面快捷方式会传入调试参数。开始菜单、任务栏和其他入口保持原样。启动后可右键计数条，查看「窗口连接」中的实际模式。安装更新会沿用已有绑定。

## 用法

<p align="center"><img src="docs/Meter.png" width="780" alt="试管用示例数据展示上下文、缓存和额度，收起后只保留一行"></p>

点计数条可查看上下文占用、剩余 Token、缓存命中率、输出速率、首字耗时、会话累计和最近记录的额度。点外面、按 Esc 或点 × 都能收起面板。齿轮里可以换主题、换试管或圆环、调整显示位置和提醒阈值。

### 右键计数条 → 窗口连接

- **自动适配**是默认选项。已绑定且有可用的本机调试连接时，计数条直接嵌入输入框。普通启动时优先使用 Windows 子窗口。遇到可能盖住子窗口的硬件合成界面，会自动切换为独立跟随。
- **独立跟随**让插件在拖动或调整 Codex 窗口时暂时隐去，松开后重新对齐。选中后，下次从桌面图标启动时不会开启调试。选回“自动适配”后，如当前没有调试连接，需要完全退出并从已绑定的桌面图标重开。
- 点一次即可切换，选择会保存在本机，下次打开 Codex 自动沿用。

### 怎样看数字

- **上下文**反映最近一次可用记录。累计量会重复计入多次请求中的上下文。缓存输入已包含在输入中，推理已包含在输出中。
- **速率和首字耗时**由本地事件时间估算。**额度**是最近一次记录，不能作为实时账户账单。记录缺失时显示横线。
- **只想看数字**可以在「AI 娘桌宠」里关掉桌宠。「退出计数器」会隐藏整个界面，要恢复可以对 Codex 说「显示 Token 计数器」。

## 在输入框上养四位伙伴

![GPT 龙送星星、Gemini 比心、Claude 送花、DeepSeek 分饭团](docs/Friends.gif)

右键任意伙伴可以选出场成员、大小、活动频率、贴图、互动图鉴和动作画册。双击换表情。她们各自决定什么时候散步、打盹和互送礼物。

**她们在等你时都做些什么？** 2.12.0 新增 17 段闲时动作。龙娘会伸懒腰、捧星星，困得站着打盹。哈吉咪会洗脸、画彩虹，还会偷偷从指缝里看你。Claude 爱喝茶、翻书、整理发饰。大肥鱼会扒两口饭，再吹个泡泡。

<details>
<summary>看看四位的闲时动作，还有 Claude 的小电脑彩蛋</summary>

![龙娘、哈吉咪、Claude 和大肥鱼的 16 段日常动作合集](docs/Idle.gif)

Claude 一脸认真地敲着键盘。咦，「中文？」一拍键盘，啪，盖章！

![Claude 的小电脑动画，头顶出现「中文？」后气鼓鼓地敲下「封号！」](docs/Claude.gif)

这是预先编排的桌宠小剧场。空输入框里也会演，台词与输入内容无关，不涉及任何账号操作。

</details>

- **点播动作**时右键伙伴，进「动作画册」或「角色立绘」，选角色后点击带播放图标的按钮。再点一次可以重播。Claude 的第五项是「小电脑」。
- **让她们留在原地**可以把「闲时」设成「原地」，保留「表情回应」。选「静止」会暂停自动活动。「活动频率」只调间隔。系统开启减少动态效果时，点播会显示单帧。
- 抓住拖到对话区，停稳松手就会落下来。移动时松手可以抛出去。一个人落到另一位头上时才会触发接应。
- 四层叠满后点彩虹可以推倒。也可以打开「偶尔倒塔」，等她们自己没站稳。
- GPT 龙起身后拍裙摆，Claude 擦擦眼泪自己站起来。哈吉咪趴着哭时，点一下就能扶她起来。大肥鱼很难撞倒，重重落地时倒能把其他三位震起来。

上面的画面来自模拟会话，数字均为示例。

## 后续更新

想让自己的智能体接着做，可以先看[《智能体二次开发指南》](docs/Agent-Guide.md)。里面有源码地图、测试和回退步骤，还有一个可以实际运行的「95% 变色提醒」练习。

我自己的更新节奏大概就是——**更新不定时，定时不更新。**

现在的功能还不算完善。比如，Codex 改了输入框布局，计数条就可能需要重新适配。一次打开多个窗口时，插件也可能暂时切回普通显示。

欢迎大家随意自改代码。你想加什么功能，不用等我更新。可以把[项目源码](https://github.com/Just-Miku094/Miku-Long)交给自己的智能体，让它陪你一起做。比如把这段话发给它，再把想法换成自己的。

```text
请基于 https://github.com/Just-Miku094/Miku-Long 的源码，给我做一个自用版。
我想让四位桌宠偶尔在输入框上玩捉迷藏。
请先看 README、AGENTS.md、docs/Agent-Guide.md 和素材许可，保留已有设置、站位和互动，给新玩法加一个开关。
改完先在隔离配置里测试，再给我打一个本地安装包，附上改了什么和怎么回退。
```

改代码和分享含角色的作品适用不同许可，详见[署名和许可](#署名和许可)。

## 启动方式与本机数据

从 2.11.0 起，项目更名为 **Miku-Long**，沿用原插件 ID `longlong-meter@longlong-local`，升级后可以接着用之前的主题、站位和图鉴。安装器调用 Codex 的插件命令注册本机插件源，并把 MCP 启动路径指向本机默认版本缓存。**请用安装脚本**，单独复制插件清单不会生成可运行的路径。

Codex 初始化本插件的 MCP 服务时会自动启动一个本机界面进程。普通显示通过 Windows UI Automation 定位输入框和按钮，在本机 WebView2 内绘制。调试内嵌仅在用户选择桌面绑定后使用。插件核对当前商店包、进程、回环监听地址和 Codex 主页，在独立的页面执行环境中加载随包提供的界面代码。没有符合条件的窗口、识别到多个可能的目标或页面结构改变时，可能回到普通显示。两种方式都会给模型和权限按钮留出空间。

程序在本机只读打开 `.codex-global-state.sqlite`、`state_*.sqlite` 和对应的 `sessions` 会话记录，提取会话定位、计时、模型、用量和任务状态。日志本身可能含消息正文。程序不向外部服务上传会话，不读取输入框文字、密码或剪贴板。`current_usage` 把统计、时间和会话 ID 末尾等信息返回给调用它的 Codex 会话，`show_meter` 显示窗口。分享诊断输出前请自行去掉标识符和路径。

| 项目 | 位置 |
| --- | --- |
| 默认根目录 | `%USERPROFILE%\.codex`，设置了 `CODEX_HOME` 时使用该目录 |
| 已安装程序 | `plugins\cache\longlong-local\longlong-meter\2.12.0` |
| 插件来源及外观、站位和图鉴记录 | `plugins\marketplaces\longlong-local` |
| 本地 WebView2 运行缓存 | `%LOCALAPPDATA%\LonglongMeter\WebView` |

## 更新与卸载

更新时用新版安装器覆盖安装，会保留外观和站位。卸载前先保存工作并完全退出 Codex，再在解压目录运行 `.\Uninstall.ps1`。卸载会移除插件和对应设置，保留会话、其他插件和 WebView2 本地缓存。也可执行下列命令调用安装时保存的卸载脚本。

```powershell
$root = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
& (Join-Path $root 'plugins\marketplaces\longlong-local\Uninstall.ps1')
```

## 从源码构建

在 [GitHub 仓库](https://github.com/Just-Miku094/Miku-Long) 下载对应版本的源码。以下命令在源码根目录运行。系统自带的 .NET Framework x64 编译器即可构建。编译前会校验 WebView2 SDK 文件。`-TestInstall` 使用隔离的本机配置，不需要登录测试账号。

```powershell
.\tools\Build.ps1 -Target All
.\Install.ps1 -TestInstall
.\tools\Package.ps1
```

需要重新生成首页横幅和入口图时，可用 Node.js、Playwright 和 Chrome 运行 `node tools/RenderReadme.cjs`。

系统测试通过后，执行 `.\Install.ps1 -BindDesktop` 安装内嵌版，或执行 `.\Install.ps1` 进行普通安装。需要重新编译本地改动时使用 `.\Install.ps1 -Rebuild`。浏览器测试另需 Node.js、Playwright 和 Chrome，详见 [AGENTS.md](AGENTS.md)。

## 署名和许可

代码和原创文档文字采用 [MIT](LICENSE)。**含角色的安装包仅用于非商业分享。** 26 张 CrossPet 贴图、220 帧改编动作和相关演示图按 [CC BY-NC-SA 4.0](CC-BY-NC-SA-4.0.txt) 署名、非商业使用、相同方式共享。白龙头像及第三方组件另列。感谢 CrossPet（lokicorvus）、ZipZipPipe、上善无形和社区设定作者。移植参考的 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 使用 GPL-3.0 许可。

请阅读[完整第三方声明](THIRD_PARTY_NOTICES.md)和[美术来源](assets/gijinka/CREDITS.md)。本项目为独立同人作品，与各品牌及原作者没有官方隶属或背书关系。
