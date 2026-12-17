# Translate Lite

[English](./README.md) | 简体中文

一个轻量的 [Raycast](https://www.raycast.com/) 扩展：翻译选中的文字、翻译直接输入的内容，以及翻译截图识别出的文字。并行请求三个免费的公开翻译接口，不需要任何 API key。

## 来源声明

本项目是基于 [tisfeng](https://github.com/tisfeng) 的 [**Raycast-Easydict**](https://github.com/tisfeng/Raycast-Easydict)（MIT 协议）裁剪而来的精简版。

原项目是一个功能完整的词典与翻译扩展，内置多种翻译引擎、语言选项和查词能力；本仓库保留了核心的翻译与 OCR 流程，将其精简为 Google、Bing、有道三个免费免密钥接口和极简界面。原有设计与实现归 Raycast-Easydict 的作者和贡献者所有，详见[许可证](#许可证)。

## 功能

- **选中即译**：运行命令后自动读取前台 App 中选中的文字。
- **输入翻译**：在搜索框直接输入或粘贴文字，停顿片刻后自动翻译。
- **三个接口同时翻译**：Google、Bing、有道并行请求，哪个先返回就先展示哪个的结果。
- **优先接口**：可指定某个接口的结果排在最上面，其余接口的结果作为备选列在下方。
- **自动判断方向**：中文占多数的文本译为英文，其余译为中文，不额外调用语言识别接口。
- **长文分段**：按行切块，单行超长时在标点或空格处切分，再把各段带分隔符拼回。
- **截图 OCR 翻译**：框选屏幕区域，用内置的 macOS Vision 工具识别文字后直接进入翻译。
- **复制 / 粘贴译文**：一键复制译文，或直接粘贴到前台 App。
- **失败可见**：每个接口的失败原因单独展示，三个接口全失败时给出汇总提示。

## 命令

### Translate（`view`）

翻译参数传入的文字、前台 App 中选中的文字，或在搜索框中输入的文字。

结果按「优先接口在前，其余按耗时排序」展示；每行显示接口名、状态、耗时，以及「优先」或「最快」标记。

| 操作 | 说明 |
| --- | --- |
| 复制译文 | 把译文复制到剪贴板 |
| 粘贴译文到前台 App | 直接把译文粘贴到当前应用 |
| 重新翻译 | 重新发起请求（`⌘ R`） |
| 设置 | 打开扩展偏好设置 |

### OCR Translate（`no-view`）

关闭主窗口，调用内置的 `assets/recognizeText` 工具框选屏幕区域并识别文字，然后带着识别结果打开 Translate 命令；没有识别到文字时用 HUD 提示失败。

> OCR 工具是 macOS 专用的 universal binary，封装了 Apple Vision 框架。

## 偏好设置

| 偏好项 | 默认值 | 说明 |
| --- | --- | --- |
| 优先接口 | 自动 | 决定哪个接口的结果排在最上面；「自动」按最快成功的结果排序。可选：自动、Google、Bing、有道 |

无论如何设置，三个接口都会同时翻译，该偏好只影响展示顺序。

## 实现说明

- **语向判断**：CJK 字符占字母比例超过 30% 时译为英文，否则译为简体中文。
- **接口**：

  | 接口 | 端点 | 单次字符上限 |
  | --- | --- | --- |
  | Google | `translate.googleapis.com` | 1200 |
  | Bing | `edge.microsoft.com/translate/translatetext` | 8000 |
  | 有道 | `aidemo.youdao.com/trans` | 800 |

- **分段**：按行切分；单行超长时在窗口后半段最近的标点或空格处切，拼回时恢复原分隔符。
- **网络**：单次请求 15 秒超时、不重试。macOS 上通过 `scutil --proxy` 读取系统代理并用 undici `ProxyAgent` 走代理；Google 系域名优先代理、其他域名优先直连，仅在连接类错误时回退另一条路径，HTTP 错误不重试。
- **取消**：再次输入会中止上一次尚未完成的请求。

## 开发

需要安装 Raycast 与 Node.js。

```bash
npm install
npm run dev        # 在 Raycast 开发模式下运行（ray develop）
npm run build      # 构建扩展
npm run lint       # 使用 Raycast ESLint 配置检查
npm run fix-lint   # 自动修复 lint 问题
```

## 项目结构

```
package.json              扩展清单：命令、参数、偏好项
assets/
  icon.png                扩展图标
  recognizeText           macOS Vision OCR 工具（universal binary）
src/
  translate.tsx           翻译命令界面与操作
  ocr.tsx                 OCR 命令：截图识别后启动翻译
  lib/
    engine.ts             语向判断、接口请求、分段、并行翻译
    http.ts               支持 macOS 系统代理与回退的 HTTP 客户端
    ocr.ts                调用内置 recognizeText 工具
```

## 说明

- 三个接口均为非官方的公开网页接口，可能随时变更、限流或不可用。
- 不涉及任何 API key、账号或遥测。
- 仅支持简体中文与英文之间的翻译。

## 许可证

[MIT](./LICENSE)

本项目基于 [Raycast-Easydict](https://github.com/tisfeng/Raycast-Easydict)，其版权归 Copyright (c) 2022 Tisfeng 所有，同样采用 MIT 协议；原许可证声明已保留在 [LICENSE](./LICENSE) 中。
