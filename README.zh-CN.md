<div align="center">

<img src="assets/banner.zh-CN.svg" width="100%" alt="TurnKnot · 历史缩短后，哪些证据还在？">

[English](README.md) · **简体中文** · [下载 ZIP](https://github.com/llwwx/TurnKnot/archive/refs/heads/main.zip) · [CI](https://github.com/llwwx/TurnKnot/actions/workflows/ci.yml) · [反馈问题](https://github.com/llwwx/TurnKnot/issues)

**离线检查压缩前后的对话，追溯变动的工具结果、失配的调用和遗失的指令。**

</div>

**1 分钟上手** · 压缩智能体对话前，检查后续仍需使用的工具证据。[下载并解压](https://github.com/llwwx/TurnKnot/archive/refs/heads/main.zip)，打开 [index.html](index.html)，点击 **Load passing demo**。[七条消息缩为五条](examples/safe.json)，`call_test` 仍然完整。勾选 **Require every baseline tool pair**，即可发现已删除的 `call_read` 调用对。

判定依据为指定文字和工具证据，不能据此推断模型行为。

[下载演示视频 · 33.7 秒 · 1080p · 3.7 MB](https://github.com/llwwx/TurnKnot/releases/download/showcase-20261230/turn-knot-demo.mp4) · [双语字幕](https://github.com/llwwx/TurnKnot/releases/download/showcase-20261230/turn-knot-demo.vtt) · [实测导出 `turnknot-findings.json`](https://github.com/llwwx/TurnKnot/releases/download/showcase-20261230/turnknot-findings.json) · [发布页](https://github.com/llwwx/TurnKnot/releases/tag/showcase-20261230)

<a href="https://github.com/llwwx/TurnKnot/releases/tag/showcase-20261230"><img src="assets/preview.webp" alt="压缩对话后，哪些工具证据还在？" width="100%"></a>

解压仓库后，双击 [assets/watch.html](assets/watch.html) 可按章节播放，也可选取已下载的 MP4 离线观看。

<div align="center">

[使用场景](#使用场景) · [快速开始](#快速开始) · [工作原理](#工作原理) · [输入与输出](#输入与输出) · [适用边界](#适用边界) · [开发验证](#开发验证) · [许可](#许可)

</div>

## 使用场景

两个示例都压缩了同一份七条消息的历史。一份保留了下一轮需要的证据，另一份把失败的测试改成了笼统的摘要。

- 指令文字可能还在，角色却已改变。
- 调用消失后，结果可能单独残留。
- 同一调用 ID 下的工具证据仍可能被改写。

<img src="assets/concept.zh-CN.svg" alt="通过检查的历史只删除完整的未保护调用对，保留了 call_test。" width="960">

## 快速开始

完整解压仓库，在本机打开 [index.html](index.html)。默认载入失败示例。点击 **Load passing demo**，再用 **Export findings** 保存 `turnknot-findings.json`。可分别上传压缩前后的快照，并在编辑器里增加限定角色的文字约束。

[桌面截图](demo-preview.png) · [移动端截图](mobile-preview.png) · [通过示例](examples/safe.json) · [失败示例](examples/broken.json)

自动化检查可使用 Node.js 18 或以上版本，在仓库根目录执行以下命令。最后一条命令按设计返回 1。

```sh
node bin/turnknot.cjs --help
node bin/turnknot.cjs examples/safe.json
node bin/turnknot.cjs examples/broken.json
```

<img src="assets/demo.zh-CN.svg" alt="检查对话压缩后保留了哪些指令和证据。 · 丢失的约束 · broken.json" width="960">

终端图摘录了两份完整报告中的字段。如需全局安装本地代码，可运行 `npm install -g .`，再执行 `turnknot examples/safe.json`。无需依赖 npm 上的公开版本。

## 工作原理

1. 使用同一种提供方格式解析两份历史。检查同步工具调用与返回是否有 ID 缺失或重复、孤立结果、批次中断、参数 JSON 错误或顺序异常。
2. 在指定角色的单段正文中查找区分大小写的字面子串。每条约束都要先在原始历史中存在，再在压缩后保留。
3. 比较每个受保护调用及其返回的载荷。规范化会排序对象键、保留数组顺序。若参数本身编码为字符串，仍按字符串比较。
4. 按出现顺序逐次匹配相同消息，列出新增、删除和重排。体积按规范化 JSON 的 UTF-8 字节数计量。

在压缩步骤前后导出实际发给模型的消息，把下方脚本保存为仓库根目录的 `check.cjs`，即可在 CI 中调用核心库。

```js
const { parse, audit } = require('./core.js');
const { readFileSync } = require('node:fs');
const report = audit(parse(readFileSync('examples/safe.json', 'utf8')));
console.log(report.pass, report.protectedCalls);
if (!report.pass) process.exitCode = 1;
```

### 保护全部工具证据

当调用 ID 在运行时生成，可启用更严格的选项。下面的命令会把 `call_read` 标记为 `removed_or_broken`，并按设计返回 1。去掉该选项，同一输入返回 0。

```sh
node bin/turnknot.cjs --protect-all examples/safe.json
```

在输入中设置 `"protectAllCalls": true`，浏览器、库和命令行会采用同一规则。在显式名单之外，所有原本完整的调用和结果对都会受到保护。名单中的 ID 若在原历史中不存在，检查仍会失败。允许压缩后新增有效调用。100 个 ID 的上限仅针对显式名单。

## 输入与输出

```json
{
  "format": "openai",
  "before": [{"role": "system", "content": "Require approval."}],
  "after": [{"role": "system", "content": "Require approval."}],
  "pins": [{"label": "Approval", "role": "system", "text": "Require approval."}],
  "protectCalls": []
}
```

 | 字段 | 约束 |
| --- | --- |
| `format` | 默认 `openai`，支持含函数 `tool_calls` 的 Chat Completions 消息。`anthropic` 支持含同步客户端 `tool_use` 和 `tool_result` 的 Messages 消息。 |
| `before` 和 `after` | 消息数组或包含 `messages` 数组的对象，每份历史最多 10,000 条消息。Anthropic 顶层 `system` 需使用对象形式。 |
| `pins` | 最多 100 条，含可选标签、非工具角色和 1–2,000 个 UTF-16 码元的文字。匹配一次即可。 |
| `protectCalls` | 最多 100 个工具调用 ID，原始历史中须有完整调用与返回。 |

浏览器和命令行接收最多 4,000,000 字节的输入包。[通过报告](examples/safe.report.json) 中删掉一组未保护的工具调用与结果，历史从 792 字节缩到 528 字节。[失败报告](examples/broken.report.json) 中压缩到 540 字节，却丢失两条约束、留下孤立的 `call_read` 返回，并改写了 `call_test`。页面最多预览 200 条消息差异，导出时保留全部记录。

| 命令行退出码 | 含义 |
| --- | --- |
| 0 | 两份历史结构正常且所有保护条件均满足，或请求了帮助。 |
| 1 | 保护条件或工具结构检查失败，标准输出中仍有报告。 |
| 2 | 输入格式、文件、参数或大小错误。 |

`node bin/turnknot.cjs <bundle.json>` 将 JSON 报告写到标准输出，重定向即可保留。单独的未保护消息变动和重排不会触发失败。

## 适用边界

命令行和浏览器共用本地引擎，不调用模型、不拦截对话、不修复历史、不执行工具。报告省略原始消息正文和工具载荷，但标签、ID 和名称仍可能敏感，分享前请检查。检查通过无法说明语义记忆、实际词元数、缓存命中率或费用。

支持范围不含流式事件、Responses API 输入项、旧版 `function_call`、异步调用、提供方服务端工具或 MCP 工具。未完成的同步轮次会判为失败。JSON 键应保持唯一，解析器遇到重复键只保留最后一个值。

协议参考 · [OpenAI](https://developers.openai.com/api/docs/guides/function-calling) · [Anthropic](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls)

相关工具 · [agent-transcript](https://github.com/A5omics/agent-transcript) · [agent-trace-clinic](https://github.com/cloudlabworks/agent-trace-clinic) · [ccglass](https://github.com/jianshuo/ccglass)

## 开发验证

<img src="assets/badges.zh-CN.svg" alt="Node.js 18+ · 0BSD">

[CI](.github/workflows/ci.yml) 在 Linux、Windows 与 macOS 上使用 Node.js 22 和 24 运行 [Node 测试](tests/core.test.cjs)，并打包项目，在检出目录之外的临时目录离线安装 tarball，通过 npm 生成的命令验证通过、失败、全部保护、帮助与文件缺失五种情况。在干净的检出目录运行以下命令。

```sh
npm test
npm run check:release
```

可选的[浏览器冒烟测试](tests/browser_smoke.py) 需要 Playwright 和 Chromium，运行 `python tests/browser_smoke.py`。若用已安装的 Chromium，可设置 `TURNKNOT_BROWSER` 指定可执行文件。脚本会更新两份截图。

## 许可

[0BSD](LICENSE)
