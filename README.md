# TurnKnot

**What did your agent forget?** A local, deterministic regression gate for conversation compaction.

AI agents summarize and trim old context to save tokens. A shorter transcript can look fine while silently dropping an instruction, keeping an orphaned tool result, or changing a piece of evidence. TurnKnot turns those failures into inspectable, repeatable tests.

No model API, key, account, backend, telemetry, or runtime dependencies. Browser UI and CLI use the same audit engine.

![TurnKnot showing a broken context audit](demo-preview.png)

## Try it in 30 seconds

Open `index.html` in a modern browser (unzip the whole folder first). Load a bundle, or use the editor’s separate before/after upload controls and add a role-bound pin. The included broken example shows two lost constraints, an orphan result, and a changed protected tool pair. Switch to the passing example: a complete unprotected read-file call/result is removed, retained instructions and the protected test evidence stay intact.

For automation:

```sh
node bin/turnknot.cjs examples/broken.json
node bin/turnknot.cjs examples/safe.json
npm test
```

The first exits 1 intentionally; the second exits 0. Node.js 18 or newer required for CLI. Install from a **local checkout**, if desired: `npm install -g .`, then `turnknot examples/safe.json`. No public npm release is assumed.

## What it checks

- **Role-bound literal contracts:** text pins must already exist in the specified role before compaction and still occur in that role after compaction; text inside a tool result cannot impersonate a system instruction.
- **Tool continuity:** missing/duplicate IDs, orphan results, pending calls, result order, interrupted batches and invalid function-argument JSON in the documented synchronous subset.
- **Protected tool evidence:** selected complete call/result pairs must retain the exact payloads, with object-key order normalized. ID-preserving edits are not silently accepted.
- **Message inventory:** occurrence-aware exact matching; retained, added/modified, removed/modified and relative reordering. Identical repeated messages are matched in occurrence order, not inferred identities.
- **Size comparison:** change in canonical JSON UTF-8 bytes, **not** tokenizer-specific counts.
- **Report:** deterministic JSON with source locations, role, call IDs, tool names, pin labels and findings. It omits full original texts and payloads, but identifiers and labels may still be sensitive; review before sharing.

## Bundle format

A bundle contains two actual message histories using the same format, plus optional assertions. For example:

```json
{
  "format": "openai",
  "before": {"messages": [
    {"role": "system", "content": "Never publish without approval."},
    {"role": "user", "content": "Fix CSV export."}
  ]},
  "after": {"messages": [
    {"role": "system", "content": "Never publish without approval."},
    {"role": "user", "content": "CSV export remains open."}
  ]},
  "pins": [{"label": "Approval boundary", "role": "system", "text": "Never publish without approval."}],
  "protectCalls": []
}
```

- `format`: `openai` (Chat Completions messages with function `tool_calls`) or `anthropic` (Messages user/assistant with synchronous client `tool_use` and `tool_result`; top-level `system` is supported).
- `before`, `after`: arrays of messages or objects with a messages array. For Anthropic, use the object form to preserve top-level system text.
- `pins`: array of {label, role, text}. Exact case-sensitive substring within a single text part; presence, not multiplicity or semantic equivalence. The role must not be tool. A pin absent from the baseline is a contract error.
- `protectCalls`: array of IDs of complete baseline call/result pairs; exact canonical payloads of both events must survive. IDs refer to tool invocation IDs, not arbitrary message IDs.
- CLI and UI accept bundles up to 4 MB, 10,000 messages per history, 100 pins and 100 protected calls.

Exit codes: **0** all declared checks and supported tool structure pass on both histories; **1** failed contract or detected structural error; **2** malformed/unsupported input or I/O error. Message removals and unprotected pair modifications are informational, not automatic failures.

### Library API

```js
const { audit } = require('./core.js');
const report = audit(bundle);
if (!report.pass) throw new Error('Context regression');
```

Integrate by exporting the model-facing message collection immediately before and after your own context-management routine. The tool does not intercept or modify conversations.

## 中文快速使用

TurnKnot（上下文压缩回归检测器）专门验证智能体压缩长对话后的可靠性。把压缩前、后的模型输入放入同一 JSON 文件，指定必须保留的关键指令和工具调用 ID。程序自动检查是否丢失约束、破坏工具调用与返回的配对、改变受保护的工具证据，并列出消息位置。

直接双击 index.html 即可试用，无需服务或模型 API。也可运行 `node bin/turnknot.cjs examples/safe.json` 接入 CI。界面默认加载合成反例，点击 passing demo 切换到正例。所有输入只在浏览器或本地 CLI 内处理。

## Release checks

- Linux, Node 24: 15 core and CLI tests; the release package was installed from a local tarball and both CLI exit paths tested.
- Chromium desktop and 390 px mobile viewport: default demo, passing demo, export, invalid JSON, file upload, separate snapshot upload, add pin, literal HTML rendering and no horizontal overflow. No page errors or external requests observed. Optional browser test: install Python Playwright with Chromium, run `python tests/browser_smoke.py` from the repo root (or set `TURNKNOT_BROWSER` to an installed Chromium binary).
- GitHub Actions workflow covers Linux/Windows/macOS and Node 22/24 after push; it has not yet run on GitHub.

## Scope and adjacent tools

- [agent-transcript](https://github.com/A5omics/agent-transcript) provides broader transcript audit/repair. TurnKnot deliberately does not repair or invent missing results; it compares two real snapshots and enforces explicitly declared preservation contracts.
- [agent-trace-clinic](https://github.com/cloudlabworks/agent-trace-clinic) and [ccglass](https://github.com/jianshuo/ccglass) offer trace triage and inspection; TurnKnot is a small, model-independent pre/post regression gate rather than an observability collector.
- Protocol references: [OpenAI function calling](https://developers.openai.com/api/docs/guides/function-calling), [Anthropic tool result formatting](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls).

Not a full API validator. Responses API input items, streamed deltas, legacy function_call, provider-specific server/MCP tools and asynchronous tool calls are outside the supported subset. Unrecognized message envelopes can be rejected; synchronous incomplete turns intentionally fail. A valid report does not prove semantic memory retention, model output equivalence, cache behavior or cost savings. It does not auto-repair or run a tool. No prompts are sent to a third party by the supplied application.

## Development

```sh
npm test
npm pack --dry-run
```

Tests cover passing/failing examples, role confusion, missing baseline assertions, parallel calls, duplicate and missing results, malformed JSON, exact occurrence matching, changed evidence, Anthropic ordering, report privacy, and CLI exit codes.

License: 0BSD.
