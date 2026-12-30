"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const npm = process.env.npm_execpath;
assert.ok(npm, "Run this check with npm run check:release");

function runNpm(args, cwd, expected = 0) {
  const result = spawnSync(process.execPath, [npm, ...args], {
    cwd,
    encoding: "utf8",
    timeout: 120_000,
    env: { ...process.env, NODE_PATH: "", npm_config_cache: path.join(scratch, "npm-cache") },
  });
  if (result.error) throw result.error;
  assert.equal(result.status, expected,
    `npm ${args.join(" ")}: ${result.stderr}\n${result.stdout}`);
  return result;
}

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "turnknot-release-"));
try {
  const packed = runNpm(["pack", "--json", "--pack-destination", scratch], root);
  const [archive] = JSON.parse(packed.stdout);
  assert.ok(archive.filename, "npm pack returned no tarball");
  const consumer = path.join(scratch, "consumer");
  fs.mkdirSync(consumer);
  // npm scripts add local node_modules/.bin to PATH, exercising the installed
  // npm shim on Windows as well as POSIX instead of calling its JS file.
  fs.writeFileSync(path.join(consumer, "package.json"), JSON.stringify({
    name: "release-smoke", version: "1.0.0", private: true,
    scripts: { smoke: "turnknot" },
  }));
  runNpm(["install", path.join(scratch, archive.filename),
    "--ignore-scripts", "--no-audit", "--no-fund", "--offline"], consumer);
  const shim = path.join(consumer, "node_modules", ".bin",
    process.platform === "win32" ? "turnknot.cmd" : "turnknot");
  assert.ok(fs.existsSync(shim), "npm did not create the local CLI shim");

  for (const [name, exit, pass] of [["safe", 0, true], ["broken", 1, false]]) {
    const file = name + ".json";
    fs.copyFileSync(path.join(root, "examples", file), path.join(consumer, file));
    const result = runNpm(["run", "--silent", "smoke", "--", file], consumer, exit);
    const report = JSON.parse(result.stdout);
    const expected = JSON.parse(fs.readFileSync(path.join(root, "examples",
      name + ".report.json"), "utf8"));
    assert.equal(report.pass, pass);
    assert.deepEqual(report, expected);
  }
  const guarded = runNpm(["run", "--silent", "smoke", "--", "--protect-all", "safe.json"], consumer, 1);
  assert.deepEqual(JSON.parse(guarded.stdout).protectedCalls, [
    { id: "call_test", status: "retained" },
    { id: "call_read", status: "removed_or_broken" },
  ]);
  const help = runNpm(["run", "--silent", "smoke", "--", "--help"], consumer);
  assert.match(help.stdout, /Usage: turnknot/);
  const missing = runNpm(["run", "--silent", "smoke", "--", "missing.json"],
    consumer, 2);
  assert.match(missing.stderr, /TurnKnot:/);
  console.log("Installed CLI: passing, failing, help and missing-file checks passed.");
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
