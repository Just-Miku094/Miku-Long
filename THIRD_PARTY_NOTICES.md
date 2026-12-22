# 许可范围和第三方声明

龙龙 · Token 计数器是非官方、非商业的社区项目。源码可以独立复用。安装包、可执行文件、角色预览和动图都包含单独授权的美术资源。**请勿将含角色的整包、截图、动图或拆出的素材用于商业用途。**

| 内容 | 作者或提供方 | 授权及边界 |
| --- | --- | --- |
| 项目自行编写的 C#、JavaScript、样式、安装与构建脚本、测试和原创文档文字 | Longlong Meter contributors | [MIT](LICENSE) 允许修改、再发布及商业使用这些代码。分发副本或实质性部分须保留版权和许可声明。 |
| 26 张静态贴图，含程序内嵌副本 | [CrossPet](https://github.com/lokicorvus/crosspet)（lokicorvus）及下列设定作者 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)，保留署名、仅限非商业使用、发布改编须注明修改并沿用相同许可。 |
| 29 张动作图集中的 220 帧及含角色的演示图、动图 | 本项目基于上列贴图和角色设定制作，使用了 AI 辅助绘制 | 在本项目有权许可的范围内遵循同一 [CC BY-NC-SA 4.0](CC-BY-NC-SA-4.0.txt)。新增姿势、序列编排、画面裁切、帧对齐、压缩和动画合成见下文。 |
| 插件头像 dragon.png、程序图标及 README 中的同一张白龙头像 | **ZipZipPipe** 的 GPT 白龙设定。项目成员提供流口水的 Q 版三视图作为参考，由本项目使用 ImageGen 辅助重绘头像 | 仅作非商业同人展示和项目分享，保留原作者署名。图标不在 MIT 授权范围内，不对原参考图授予任何许可。 |
| README 配图 [妈妈…](docs/Mama.jpg) | 项目维护者提供的聊天表情包，原作者待考 | 仅用作项目介绍，权利归原作者所有。该图片不在代码或角色素材的许可范围内。 |
| Microsoft.Web.WebView2.Core.dll、Microsoft.Web.WebView2.Wpf.dll、WebView2Loader.dll | Microsoft Corporation 及随附清单中的贡献者 | [WebView2 SDK 1.0.3650.58](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3650.58)，保留原始 [LICENSE](vendor/webview2/LICENSE.txt) 和 [NOTICE](vendor/webview2/NOTICE.txt)。安装后这两份文件在插件 assets 下，以 WebView2- 开头。运行时由系统提供。 |

## 角色署名和修改

- **GPT 白龙**的角色设定来自 **ZipZipPipe**。CrossPet 重新绘制了 Q 版贴图。
- **Gemini 猫娘**和 **Claude 大小姐**采用社区流行设定。Q 版贴图由 **CrossPet（lokicorvus）**制作。服装参考了 **ZipZipPipe** 的角色图。
- **DeepSeek 鲸鱼娘**的原型「溟月」来自 **上善无形**。**ZipZipPipe** 创作了深蓝女仆鲸鱼娘的形象。Q 版贴图由 **CrossPet（lokicorvus）**制作。

[CrossPet 美术许可和设定来源](https://github.com/lokicorvus/crosspet/blob/6e98970f6ff9b44e8ac85215241cabcd78f67d92/characters/LICENSE.md)与其软件许可分开。贴图来自 [Gender Swap AI 角色图鉴](https://genderswapai.com/zh-TW/ai-gijinka) 收录的 CrossPet 作品。网站和[原画作者的帖子](https://www.bilibili.com/opus/1233069202138464289)提供了造型参考。公开版没有附带网站的四张原始立绘、四张三视图或头像参考原图。白龙头像采用正脸特写，重绘了角、发饰和表情，适配透明背景以及多种图标尺寸。有关这些外部作品的使用须另行遵守各自的原始条款。

原贴图保留下载文件的像素和编码。项目在此基础上用 ImageGen 辅助绘制提起、行走、睡眠、下落、着地、碰撞、起身、互赠礼物、闲时小动作和小电脑短剧等姿势，再按脚底和身体位置配准、打包为透明 WebP 图集。程序控制运动、表情、礼物和特效。预览动图、玻璃面板和每日手记示例使用模拟数据。手记和分享卡对角色贴图做了缩放和排版，图片底部保留署名、来源和许可。分享时请保留这些信息，含角色的分享卡遵循相应的非商业、相同方式共享条款。详见[逐角色署名](assets/gijinka/CREDITS.md)和[文件来源与校验值](assets/gijinka/sources.json)。安装后也可在插件 assets 目录找到 CREDITS.md 和 sources.json。

分享角色素材或其改编时请随附上述原作者、来源链接、许可链接、相关权利声明和改动说明，保留此前的署名及修改记录。不得添加妨碍接收者按许可使用素材的限制。计划商用时，请移除并替换全部受限美术、含角色预览及对应内嵌资源，或另行取得相关权利人的授权。角色姓名、标识、商标及其他未明确授予的权利归各自权利人所有。

## 独立项目

本项目从反重力（Antigravity）插件 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 移植开发而来。功能参考包括用量栏、上下文试管、控制中心、主页概览、模型趋势、桌宠交互、会话主题、壁纸、检视与批注、工作区和输入辅助。对照版本及差异见[功能清单](docs/Prism-Parity.md)。面板材质参考了原作的[主题设计](https://github.com/RMvdesi/obsidian-prism/blob/main/src/theme/prism-theme-tokens.css)。Miku-Long 针对 Codex 的界面、数据来源和交互独立实现工作台。安装包没有捆绑原插件、原作图集或其可选扩展。感谢 RMvdesi 及原项目贡献者。Obsidian Prism 原项目采用 GPL-3.0 许可，其权利与许可由原作者和原项目规定。

[首页横幅](docs/Miku-Long.png) 使用上列 GPT 白龙头像和 CrossPet 贴图，以 HTML 排版并配上示例数据。图中角色沿用各自的美术许可。桌面绑定功能在用户电脑上读取已安装应用的图标，仅用于保持原快捷方式的外观。安装包不附带该应用图标。

此项目由社区独立维护，与 OpenAI、Google、Anthropic、DeepSeek、Microsoft、Prism、CrossPet 和原作者均无官方隶属或背书关系。Codex、ChatGPT、GPT、Gemini、Claude、DeepSeek、Windows 和 WebView2 等名称仅用于说明兼容性、角色原型或软件依赖。

如署名、素材来源或使用方式有误，欢迎在项目 Issues 中提供作品链接和需更正的位置。维护者会核对并按需更正或移除。
