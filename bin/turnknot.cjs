#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const { audit, parse, LIMIT } = require("../core.js");
const args = process.argv.slice(2);
const strict = args[0] === "--protect-all";
if (strict) args.shift();
if (args.length !== 1 || args.includes("--help") || args[0] === "--protect-all") {
  console.log(
    "Usage: turnknot [--protect-all] <bundle.json>\nExit 0 = pass; 1 = failed contract or tool structure; 2 = invalid input",
  );
  process.exitCode = process.argv.includes("--help") ? 0 : 2;
} else {
  try {
    const file = args[0];
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > LIMIT) throw Error("Input must be a file of at most 4 MB");
    const raw = fs.readFileSync(file);
    if (raw.length > LIMIT) throw Error("Input exceeds 4 MB");
    const bundle = parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
    if (
      strict &&
      bundle?.protectAllCalls !== undefined &&
      typeof bundle.protectAllCalls !== "boolean"
    )
      throw Error("protectAllCalls must be a boolean");
    const result = audit(strict ? { ...bundle, protectAllCalls: true } : bundle);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.pass ? 0 : 1;
  } catch (e) {
    console.error("TurnKnot: " + e.message);
    process.exitCode = 2;
  }
}
