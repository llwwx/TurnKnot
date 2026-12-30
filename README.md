<div align="center">

<img src="assets/banner.svg" width="100%" alt="TurnKnot · What survived the shorter history?">

**English** · [简体中文](README.zh-CN.md) · [Download ZIP](https://github.com/llwwx/TurnKnot/archive/refs/heads/main.zip) · [CI](https://github.com/llwwx/TurnKnot/actions/workflows/ci.yml) · [Issues](https://github.com/llwwx/TurnKnot/issues)

**Audit a compacted chat transcript offline. Trace changed tool results, orphaned calls and missing instructions back to the original turns.**

</div>

**One-minute demo** · Before compacting an agent conversation, check whether the evidence you need survives. [Extract the ZIP](https://github.com/llwwx/TurnKnot/archive/refs/heads/main.zip), open [index.html](index.html) and click **Load passing demo**. [Seven messages become five](examples/safe.json) and `call_test` stays intact. Tick **Require every baseline tool pair** to expose the missing `call_read` pair.

The verdict checks declared text and tool evidence. It cannot predict model behavior.

**Earlier interface** · [Download demo · 33.7 s · 1080p · 3.6 MB](https://github.com/llwwx/TurnKnot/releases/download/demo-20261230/turn-knot-demo.mp4) · [Bilingual captions](https://github.com/llwwx/TurnKnot/releases/download/demo-20261230/turn-knot-demo.vtt) · [Actual export `turnknot-findings.json`](https://github.com/llwwx/TurnKnot/releases/download/demo-20261230/turnknot-findings.json) · [Release](https://github.com/llwwx/TurnKnot/releases/tag/demo-20261230)

<a href="https://github.com/llwwx/TurnKnot/releases/tag/demo-20261230"><img src="assets/preview.webp" alt="Which tool results survived compaction?" width="880"></a>

Open [assets/watch.html](assets/watch.html) in your local copy to play by chapter or watch a downloaded MP4 offline.

<div align="center">

[Why it helps](#why-it-helps) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Input and output](#input-and-output) · [Limits](#limits) · [Development](#development) · [License](#license)

</div>

## Why it helps

Both examples shrink a seven-message history. One keeps the evidence needed for the next turn. The other turns a failing test into a vague summary.

- An instruction can survive as text under the wrong role.
- A result may remain after its call disappears.
- Keeping an invocation ID can conceal edited tool evidence.

<img src="assets/concept.svg" alt="The passing history removes a complete unprotected pair and retains call_test." width="960">

## Quick start

Extract the whole repository and open [index.html](index.html) locally. The broken demo loads first. Click **Load passing demo**, then **Export findings** to save `turnknot-findings.json`. Use separate before and after uploads to compare your own snapshots. You can add a role-specific pin in the editor.

[Desktop screenshot](demo-preview.png) · [Mobile screenshot](mobile-preview.png) · [Passing example](examples/safe.json) · [Failing example](examples/broken.json)

For automation, run from the checkout with Node.js 18 or newer. The last command intentionally returns 1.

```sh
node bin/turnknot.cjs --help
node bin/turnknot.cjs examples/safe.json
node bin/turnknot.cjs examples/broken.json
```

<img src="assets/demo.svg" alt="Check what survived conversation compaction. · Lost pins · broken.json" width="960">

The terminal graphic shows selected fields from both full reports. To install the local checkout globally, run `npm install -g .` and then `turnknot examples/safe.json`. No registry release is required.

## How it works

1. Normalize both histories using the same provider format. Check synchronous tool calls and results for missing or repeated IDs, orphan results, interrupted batches, invalid argument JSON and ordering violations.
2. Find each pin as a case-sensitive substring in one text part under the required role. A pin must exist in the baseline and survive in the compacted history.
3. Compare both payloads in each protected call/result pair. Canonicalization sorts object keys and preserves array order. An argument encoded as a string still compares as a string.
4. Match identical messages in occurrence order and record additions, removals and reordering. Canonical JSON size is measured in UTF-8 bytes.

Export the messages sent to the model immediately before and after your compaction step. Save the following as `check.cjs` at the repository root to use the library in CI.

```js
const { parse, audit } = require('./core.js');
const { readFileSync } = require('node:fs');
const report = audit(parse(readFileSync('examples/safe.json', 'utf8')));
console.log(report.pass, report.protectedCalls);
if (!report.pass) process.exitCode = 1;
```

### Preserve all tool evidence

Use the stricter option when call IDs are generated at run time. This command reports `call_read` as `removed_or_broken` and intentionally exits 1. Without the flag the same input exits 0.

```sh
node bin/turnknot.cjs --protect-all examples/safe.json
```

Set `"protectAllCalls": true` in the bundle for the same policy in the browser, library and CLI. This adds every complete baseline pair to the explicit list. IDs missing from the baseline still fail. New valid calls in the compacted history are allowed. The 100-ID limit applies to the explicit list only.

## Input and output

```json
{
  "format": "openai",
  "before": [{"role": "system", "content": "Require approval."}],
  "after": [{"role": "system", "content": "Require approval."}],
  "pins": [{"label": "Approval", "role": "system", "text": "Require approval."}],
  "protectCalls": []
}
```

| Field | Contract |
| --- | --- |
| `format` | `openai` by default for Chat Completions messages with function `tool_calls`. Choose `anthropic` for Messages with synchronous client `tool_use` and `tool_result` blocks. |
| `before` and `after` | Arrays or objects containing a `messages` array, up to 10,000 messages per history. Use objects for Anthropic top-level `system`. |
| `pins` | Up to 100 items with an optional label, a non-tool role and 1–2,000 UTF-16 units of text. One match is enough. |
| `protectCalls` | Up to 100 invocation IDs with complete baseline call/result pairs. |

Browser and CLI accept bundles up to 4,000,000 bytes. The [passing report](examples/safe.report.json) drops an unprotected pair and shrinks from 792 to 528 bytes. The [failing report](examples/broken.report.json) shrinks to 540 bytes but loses both pins, leaves `call_read` orphaned and changes `call_test`. The UI previews up to 200 message-diff entries. Export retains all findings.

| CLI exit | Meaning |
| --- | --- |
| 0 | Both histories satisfy structure checks and all preservation contracts, or help was requested. |
| 1 | A contract or tool structure failed. A report is written to standard output. |
| 2 | Input format, file, argument or size error. |

`node bin/turnknot.cjs <bundle.json>` prints the report as JSON. Redirect standard output to retain it. Unprotected message changes and reordering alone do not fail the gate.

## Limits

The CLI and browser share a local engine. Neither calls a model, intercepts conversations, repairs transcripts or runs tools. Reports omit original message bodies and tool payloads, but pin labels, IDs and names can disclose information. Review before sharing. A passing check says nothing about semantic recall, tokenizer counts, cache hits or billing.

The supported subset excludes streamed events, Responses API input items, legacy `function_call`, asynchronous calls and provider-specific server or MCP tools. Incomplete synchronous turns fail. Use distinct JSON keys because the parser retains the last duplicate.

Protocol references · [OpenAI](https://developers.openai.com/api/docs/guides/function-calling) · [Anthropic](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls)

Related tools · [agent-transcript](https://github.com/A5omics/agent-transcript) · [agent-trace-clinic](https://github.com/cloudlabworks/agent-trace-clinic) · [ccglass](https://github.com/jianshuo/ccglass)

## Development

<img src="assets/badges.svg" alt="Node.js 18+ · 0BSD">

[CI](.github/workflows/ci.yml) runs [Node tests](tests/core.test.cjs) on Linux, Windows and macOS with Node.js 22 and 24. It packs the project, installs the tarball offline in a temporary directory outside the checkout, and checks the npm-generated CLI against the passing, failing, all-pairs, help and missing-file cases. Run these commands in a fresh checkout.

```sh
npm test
npm run check:release
```

For an optional [browser smoke test](tests/browser_smoke.py), run `python tests/browser_smoke.py` with Playwright and Chromium. Set `TURNKNOT_BROWSER` to use an installed Chromium executable. The script refreshes both screenshot files.

## License

[0BSD](LICENSE)
