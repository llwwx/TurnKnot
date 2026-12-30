"use strict";
const $ = (id) => document.getElementById(id);
let latest = null;
const pending = new Map();
function invalidate() {
  pending.clear();
  latest = null;
  $("download").disabled = true;
  $("result").hidden = true;
  $("error").hidden = true;
}
function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = String(text);
  if (cls) e.className = cls;
  return e;
}
function clear(id) {
  const e = $(id);
  e.replaceChildren();
  return e;
}
function row(parent, title, detail, status, tone) {
  const r = el("div", undefined, "row"),
    left = el("div");
  left.append(el("strong", title));
  if (detail) left.append(el("small", detail));
  r.append(left, el("span", status, "chip " + (tone || "")));
  parent.append(r);
}
function empty(parent, text) {
  if (!parent.children.length) parent.append(el("p", text, "empty"));
}
function render(r) {
  latest = r;
  $("format").value = r.format;
  $("error").hidden = true;
  $("result").hidden = false;
  $("download").disabled = false;
  const st = clear("status");
  st.className = "status" + (r.pass ? "" : " fail");
  st.append(
    el("span", r.pass ? "PASS · Declared checks satisfied" : "FAIL · Context regression detected"),
    el("small", "Structural audit · " + r.format),
  );
  const stats = clear("stats");
  const lost =
    r.pins.filter((p) => p.status !== "retained").length +
    r.protectedCalls.filter((p) => p.status !== "retained").length;
  const saved = r.before.bytes - r.after.bytes;
  for (const [n, label] of [
    [r.before.messageCount + " → " + r.after.messageCount, "Messages before / after"],
    [
      (saved >= 0 ? "−" : "+") + Math.abs(saved).toLocaleString() + " B",
      "Canonical JSON size change",
    ],
    [lost, "Failed declared contracts"],
    [r.after.issues.length, "Post-compaction tool issues"],
  ]) {
    const m = el("div", undefined, "metric");
    m.append(el("b", n), el("small", label));
    stats.append(m);
  }
  const pins = clear("pins");
  $("pinCount").textContent = r.pins.length + " pins";
  r.pins.forEach((p) =>
    row(
      pins,
      p.label,
      p.role +
        " · before: " +
        (p.before.join(", ") || "none") +
        " · after: " +
        (p.after.join(", ") || "none"),
      p.status,
      p.status === "retained" ? "ok" : "bad",
    ),
  );
  empty(pins, "No text pins declared. Add exact role-bound text in the bundle.");
  const issues = clear("issues");
  $("issueCount").textContent = r.after.issues.length + " after";
  r.after.issues.forEach((x) =>
    row(issues, x.code, x.location + (x.id ? " · " + x.id : ""), "after", "bad"),
  );
  r.before.issues.forEach((x) =>
    row(issues, x.code, x.location + (x.id ? " · " + x.id : ""), "baseline", ""),
  );
  empty(issues, "No tool-pair violations detected in the supported synchronous subset.");
  const pairs = clear("pairs");
  const pairIds = new Set(r.pairs.map((p) => p.id));
  const protectedMap = new Map(r.protectedCalls.map((x) => [x.id, x.status]));
  r.pairs.forEach((p) =>
    row(
      pairs,
      (p.name || "Tool") + " · " + p.id,
      (p.before?.join(" ↔ ") || "—") +
        "  →  " +
        (p.after?.join(" ↔ ") || "—") +
        (protectedMap.has(p.id) ? " · protected" : ""),
      p.status,
      p.status === "retained" ? "ok" : protectedMap.has(p.id) ? "bad" : "",
    ),
  );
  for (const p of r.protectedCalls)
    if (!pairIds.has(p.id))
      row(pairs, p.id, "Protected call without baseline pair", p.status, "bad");
  empty(pairs, "No complete tool-call pairs to compare.");
  const diff = clear("diff");
  diff.append(
    el(
      "p",
      r.diff.retained +
        " exact matches · " +
        r.diff.removed +
        " removed/modified · " +
        r.diff.added +
        " added/modified" +
        (r.diff.orderChanged ? " · order changed" : ""),
      "fine",
    ),
  );
  // Limit UI rendering only. CLI / exported findings retain every row.
  r.diff.entries
    .slice(0, 200)
    .forEach((m) =>
      row(
        diff,
        m.role,
        (m.before || "—") + " → " + (m.after || "—"),
        m.status,
        m.status === "retained" ? "ok" : "",
      ),
    );
  if (r.diff.entries.length > 200)
    diff.append(el("p", "Showing first 200 rows. Export for all findings.", "fine"));
}
function fail(e) {
  latest = null;
  $("error").hidden = false;
  $("error").textContent = e.message || String(e);
  $("result").hidden = true;
  $("download").disabled = true;
}
function run() {
  invalidate();
  try {
    const data = TurnKnot.parse($("bundle").value);
    const report = TurnKnot.audit(data);
    $("protectAll").checked = data.protectAllCalls === true;
    $("protectAll").disabled = false;
    render(report);
  } catch (e) {
    $("protectAll").disabled = true;
    fail(e);
  }
}
function load(name) {
  $("bundle").value = JSON.stringify(TurnKnotDemo[name], null, 2);
  run();
}
$("run").addEventListener("click", run);
$("broken").addEventListener("click", () => load("broken"));
$("safe").addEventListener("click", () => load("safe"));
async function openFile(event, side) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = "";
  // Two separate snapshot uploads may overlap. Apply the pair together, even
  // when the second read finishes first. A new bundle or manual edit wins.
  const key = side || "bundle";
  if (!side || !pending.size || pending.has("bundle")) invalidate();
  $("protectAll").disabled = true;
  const entry = { ready: false };
  pending.set(key, entry);
  try {
    if (file.size > TurnKnot.LIMIT) throw Error("Input exceeds 4 MB");
    const bytes = await file.arrayBuffer();
    if (pending.get(key) !== entry) return;
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (side) {
      entry.value = TurnKnot.parse(text);
      entry.ready = true;
      if ([...pending.values()].some((item) => !item.ready)) return;
      changeBundle((bundle) => {
        for (const [snapshot, data] of pending) bundle[snapshot] = data.value;
      });
    } else {
      $("bundle").value = text;
      run();
    }
  } catch (err) {
    if (pending.get(key) !== entry) return;
    invalidate();
    fail(err);
  }
}
$("file").addEventListener("change", (e) => openFile(e));
$("bundle").addEventListener("input", () => {
  invalidate();
  $("protectAll").disabled = true;
});
$("protectAll").addEventListener("change", () => {
  try {
    changeBundle((b) => {
      b.protectAllCalls = $("protectAll").checked;
    });
  } catch (e) {
    fail(e);
  }
});
$("download").addEventListener("click", () => {
  if (!latest) return;
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(latest, null, 2) + "\n"], { type: "application/json" }),
  );
  const a = el("a");
  a.href = url;
  a.download = "turnknot-findings.json";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
function changeBundle(mutator) {
  const b = TurnKnot.parse($("bundle").value);
  mutator(b);
  $("bundle").value = JSON.stringify(b, null, 2);
  run();
}
for (const [id, side] of [
  ["beforeFile", "before"],
  ["afterFile", "after"],
]) {
  $(id).addEventListener("change", (e) => openFile(e, side));
}
$("format").addEventListener("change", () => {
  try {
    changeBundle((b) => {
      b.format = $("format").value;
    });
  } catch (e) {
    fail(e);
  }
});
$("addPin").addEventListener("click", () => {
  try {
    const text = $("pinText").value;
    if (!text.trim()) throw Error("Enter an exact text phrase to protect");
    changeBundle((b) => {
      if (!b.pins) b.pins = [];
      b.pins.push({ label: "Custom pin " + (b.pins.length + 1), role: $("pinRole").value, text });
    });
    $("pinText").value = "";
  } catch (e) {
    fail(e);
  }
});
load("broken");
