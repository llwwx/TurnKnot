#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const { audit, parse, LIMIT } = require("../core.js");
if (process.argv.length !== 3 || process.argv.includes("--help")) {
  console.log(
    "Usage: turnknot <bundle.json>\nExit 0 = pass; 1 = failed contract or tool structure; 2 = invalid input",
  );
  process.exitCode = process.argv.includes("--help") ? 0 : 2;
} else {
  try {
    const file = process.argv[2];
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > LIMIT) throw Error("Input must be a file of at most 4 MB");
    const result = audit(parse(fs.readFileSync(file, "utf8")));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.pass ? 0 : 1;
  } catch (e) {
    console.error("TurnKnot: " + e.message);
    process.exitCode = 2;
  }
}
