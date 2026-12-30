/* TurnKnot: deterministic pre/post context comparison. 0BSD */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TurnKnot = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";
  const VERSION = 1;
  const LIMIT = 4_000_000;
  const ROLES = new Set(["system", "developer", "user", "assistant", "tool"]);
  const obj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
  const nonempty = (x) => typeof x === "string" && x.length > 0;
  const canonical = (x, depth = 0) => {
    if (depth > 64) throw new Error("JSON nesting exceeds 64 levels");
    if (Array.isArray(x)) return "[" + x.map((y) => canonical(y, depth + 1)).join(",") + "]";
    if (obj(x))
      return (
        "{" +
        Object.keys(x)
          .sort()
          .map((k) => JSON.stringify(k) + ":" + canonical(x[k], depth + 1))
          .join(",") +
        "}"
      );
    return JSON.stringify(x);
  };
  const bytes = (s) => new TextEncoder().encode(s).length;
  function parse(text) {
    if (typeof text !== "string" || bytes(text) > LIMIT) throw new Error("Input exceeds 4 MB");
    try {
      return JSON.parse(text);
    } catch {
      throw new Error("Invalid JSON input");
    }
  }
  function textParts(content) {
    if (typeof content === "string") return [content];
    if (!Array.isArray(content)) return [];
    return content
      .filter(
        (b) =>
          obj(b) &&
          ["text", "input_text", "output_text"].includes(b.type) &&
          typeof b.text === "string",
      )
      .map((b) => b.text);
  }
  function normalize(raw, format) {
    const messages = Array.isArray(raw) ? raw : obj(raw) ? raw.messages : null;
    if (!Array.isArray(messages) || messages.length > 10000)
      throw new Error("Expected messages array (maximum 10,000)");
    if (format !== "openai" && format !== "anthropic")
      throw new Error("Choose openai or anthropic");
    const normalized = [],
      calls = [],
      results = [],
      issues = [];
    const issue = (code, location, id = null) =>
      issues.push({ code, location, id: nonempty(id) ? id : null });
    if (format === "anthropic" && obj(raw) && raw.system !== undefined) {
      if (typeof raw.system !== "string" && !Array.isArray(raw.system))
        throw new Error("Invalid Anthropic system");
      normalized.push({
        location: "system",
        role: "system",
        raw: raw.system,
        text: textParts(raw.system),
      });
    }
    let pending = new Set();
    function addCall(id, name, value, location, order) {
      if (!nonempty(id)) {
        issue("missing_call_id", location);
        return;
      }
      if (!nonempty(name)) issue("missing_tool_name", location, id);
      calls.push({
        id,
        name: nonempty(name) ? name : null,
        fingerprint: canonical(value),
        location,
        order,
      });
      pending.add(id);
    }
    function addResult(id, value, location, order) {
      if (!nonempty(id)) {
        issue("missing_result_id", location);
        return;
      }
      results.push({ id, fingerprint: canonical(value), location, order });
      pending.delete(id);
    }
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i],
        loc = "messages[" + i + "]";
      if (!obj(m) || !ROLES.has(m.role)) throw new Error("Unsupported message role at " + loc);
      normalized.push({ location: loc, role: m.role, raw: m, text: textParts(m.content) });
      const blocks = Array.isArray(m.content) ? m.content : [];
      if (format === "openai") {
        if (blocks.some((b) => obj(b) && ["tool_use", "tool_result"].includes(b.type)))
          throw new Error("Anthropic tool blocks in OpenAI format at " + loc);
        if (m.function_call !== undefined || m.role === "function")
          throw new Error("Legacy function_call unsupported at " + loc);
        if (m.role !== "tool" && pending.size) {
          issue("interrupted_tool_batch", loc);
          pending = new Set();
        }
        if (m.role === "tool") addResult(m.tool_call_id, m, loc, i * 10001);
        if (m.tool_calls !== undefined) {
          if (m.role !== "assistant" || !Array.isArray(m.tool_calls))
            throw new Error("Invalid tool_calls at " + loc);
          if (m.tool_calls.length > 10000) throw new Error("Too many tool calls at " + loc);
          m.tool_calls.forEach((c, j) => {
            const p = loc + ".tool_calls[" + j + "]";
            if (!obj(c) || c.type !== "function" || !obj(c.function))
              throw new Error("Only function tool calls supported at " + p);
            if (typeof c.function.arguments !== "string")
              issue("invalid_arguments_json", p, c.id ?? null);
            else {
              try {
                if (!obj(JSON.parse(c.function.arguments)))
                  issue("invalid_arguments_json", p, c.id ?? null);
              } catch (_) {
                issue("invalid_arguments_json", p, c.id ?? null);
              }
            }
            addCall(c.id, c.function.name, c, p, i * 10001 + j);
          });
        }
      } else {
        if (m.role !== "assistant" && m.role !== "user")
          throw new Error("Anthropic messages require user or assistant role at " + loc);
        if (m.tool_calls !== undefined || m.tool_call_id !== undefined)
          throw new Error("OpenAI tool fields in Anthropic format at " + loc);
        if (blocks.length > 10000) throw new Error("Too many content blocks at " + loc);
        // Synchronous, client-side tool subset only; no implicit claim about server/async tools.
        if (
          blocks.some(
            (b) =>
              obj(b) &&
              ["server_tool_use", "tool_reference", "mcp_tool_use", "mcp_tool_result"].includes(
                b.type,
              ),
          )
        )
          throw new Error("Server/MCP tools unsupported at " + loc);
        const previous = new Set(pending);
        pending = new Set();
        let seenOther = false;
        blocks.forEach((b, j) => {
          const p = loc + ".content[" + j + "]";
          if (!obj(b)) throw new Error("Malformed content block at " + p);
          if (b.type === "tool_use") {
            if (m.role !== "assistant") issue("invalid_tool_role", p, b.id ?? null);
            if (!obj(b.input)) issue("invalid_arguments_json", p, b.id ?? null);
            addCall(b.id, b.name, b, p, i * 10001 + j);
          } else if (b.type === "tool_result") {
            if (m.role !== "user") issue("invalid_tool_role", p, b.tool_use_id ?? null);
            if (seenOther) issue("result_after_other_content", p, b.tool_use_id ?? null);
            if (!previous.has(b.tool_use_id))
              issue("result_not_adjacent_to_call", p, b.tool_use_id ?? null);
            previous.delete(b.tool_use_id);
            addResult(b.tool_use_id, b, p, i * 10001 + j);
          } else {
            if (!["text", "image", "document", "thinking", "redacted_thinking"].includes(b.type))
              throw new Error("Unsupported Anthropic content block at " + p);
            seenOther = true;
          }
        });
        if (previous.size) issue("interrupted_tool_batch", loc);
      }
    }
    const byId = (rows) => {
      const map = new Map();
      for (const row of rows) {
        if (!map.has(row.id)) map.set(row.id, []);
        map.get(row.id).push(row);
      }
      return map;
    };
    const cm = byId(calls),
      rm = byId(results),
      pairs = new Map();
    for (const [id, a] of cm) {
      const b = rm.get(id) || [];
      if (a.length !== 1) issue("duplicate_call_id", a[1].location, id);
      if (b.length > 1) issue("duplicate_result", b[1].location, id);
      if (!b.length) issue("missing_result", a[0].location, id);
      if (a.length === 1 && b.length === 1) {
        if (a[0].order >= b[0].order) issue("result_before_call", b[0].location, id);
        else pairs.set(id, { call: a[0], result: b[0] });
      }
    }
    for (const [id, b] of rm) if (!cm.has(id)) issue("orphan_result", b[0].location, id);
    return { normalized, calls, results, issues, pairs };
  }
  function matchMessages(before, after) {
    // occurrence-aware matching against the same canonical message, irrespective of object key order
    const index = new Map();
    after.forEach((m, i) => {
      const key = canonical([m.role, m.raw]);
      if (!index.has(key)) index.set(key, { positions: [], next: 0 });
      index.get(key).positions.push(i);
    });
    const entries = [],
      matched = new Set(),
      order = [];
    before.forEach((m) => {
      const entry = index.get(canonical([m.role, m.raw]));
      if (entry && entry.next < entry.positions.length) {
        const position = entry.positions[entry.next++];
        matched.add(position);
        order.push(position);
        entries.push({
          before: m.location,
          after: after[position].location,
          role: m.role,
          status: "retained",
        });
      } else
        entries.push({
          before: m.location,
          after: null,
          role: m.role,
          status: "removed_or_modified",
        });
    });
    after.forEach((m, i) => {
      if (!matched.has(i))
        entries.push({
          before: null,
          after: m.location,
          role: m.role,
          status: "added_or_modified",
        });
    });
    return {
      retained: matched.size,
      removed: before.length - matched.size,
      added: after.length - matched.size,
      orderChanged: order.some((x, i) => i > 0 && x < order[i - 1]),
      entries,
    };
  }
  function pairStatus(b, a) {
    if (!a) return "removed_or_broken";
    if (!b) return "new";
    return b.call.fingerprint === a.call.fingerprint &&
      b.result.fingerprint === a.result.fingerprint
      ? "retained"
      : "changed";
  }
  function audit(bundle) {
    if (!obj(bundle) || !("before" in bundle) || !("after" in bundle))
      throw new Error("Bundle needs before and after");
    const format = bundle.format || "openai";
    const b = normalize(bundle.before, format),
      a = normalize(bundle.after, format);
    const pins = bundle.pins ?? [],
      protectedIds = bundle.protectCalls ?? [];
    if (
      !Array.isArray(pins) ||
      pins.length > 100 ||
      !Array.isArray(protectedIds) ||
      protectedIds.length > 100
    )
      throw new Error("Up to 100 pins and 100 protected calls");
    const pinRows = Array.from(pins, (pin, i) => {
      if (
        !obj(pin) ||
        !nonempty(pin.text) ||
        !ROLES.has(pin.role) ||
        pin.role === "tool" ||
        pin.text.length > 2000
      )
        throw new Error("Pin " + i + " requires text (1–2000 chars) and a non-tool role");
      const label = nonempty(pin.label) ? pin.label : "Pin " + (i + 1);
      const locations = (n) =>
        n
          .filter((m) => m.role === pin.role && m.text.some((t) => t.includes(pin.text)))
          .map((m) => m.location);
      const before = locations(b.normalized),
        after = locations(a.normalized);
      return {
        label,
        role: pin.role,
        before,
        after,
        status: !before.length ? "not_in_baseline" : after.length ? "retained" : "lost",
      };
    });
    const ids = new Set([...b.pairs.keys(), ...a.pairs.keys()]);
    const pairRows = [...ids].map((id) => {
      const x = b.pairs.get(id),
        y = a.pairs.get(id);
      return {
        id,
        name: x?.call.name || y?.call.name || null,
        status: pairStatus(x, y),
        before: x ? [x.call.location, x.result.location] : null,
        after: y ? [y.call.location, y.result.location] : null,
      };
    });
    // Full coverage is opt-in. Explicit IDs are still checked, even if
    // the baseline lacks a valid pair for them. Never mutate the caller's list.
    const protectAll = bundle.protectAllCalls;
    if (protectAll !== undefined && typeof protectAll !== "boolean")
      throw new Error("protectAllCalls must be a boolean");
    const required = protectAll ? [...new Set([...protectedIds, ...b.pairs.keys()])] : protectedIds;
    const protectedRows = Array.from(required, (id, i) => {
      if (!nonempty(id)) throw new Error("Invalid protected call " + i);
      const x = b.pairs.get(id),
        y = a.pairs.get(id);
      return { id, status: !x ? "not_in_baseline" : pairStatus(x, y) };
    });
    const diff = matchMessages(b.normalized, a.normalized);
    const pass =
      pinRows.every((p) => p.status === "retained") &&
      protectedRows.every((p) => p.status === "retained") &&
      a.issues.length === 0 &&
      b.issues.length === 0;
    return {
      schemaVersion: VERSION,
      format,
      pass,
      before: {
        messageCount: b.normalized.length,
        bytes: bytes(canonical(bundle.before)),
        calls: b.calls.length,
        results: b.results.length,
        issues: b.issues,
      },
      after: {
        messageCount: a.normalized.length,
        bytes: bytes(canonical(bundle.after)),
        calls: a.calls.length,
        results: a.results.length,
        issues: a.issues,
      },
      diff,
      pins: pinRows,
      pairs: pairRows,
      protectedCalls: protectedRows,
    };
  }
  return { audit, parse, LIMIT, VERSION };
});
