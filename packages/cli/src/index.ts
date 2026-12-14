#!/usr/bin/env node
import { readFileSync } from "node:fs";

import { parseStageDocument } from "@schema-stage/core";

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === "--help") {
  console.log(
    "Usage: schema-stage check [file...]\nRead stdin when no file or - is supplied."
  );
} else if (args[0] === "check") {
  const files = args.slice(1);
  if (files.length === 0) {
    files.push("-");
  }
  for (const [index, file] of files.entries()) {
    let content: string;
    try {
      content = readFileSync(file === "-" ? 0 : file, "utf-8");
    } catch {
      console.error(`Input ${index + 1}: unreadable`);
      process.exitCode = 1;
      continue;
    }
    let document: unknown;
    try {
      document = JSON.parse(content);
    } catch {
      console.error(`Input ${index + 1}: invalid JSON`);
      process.exitCode = 1;
      continue;
    }
    try {
      parseStageDocument(document);
    } catch {
      console.error(`Input ${index + 1}: schema mismatch`);
      process.exitCode = 1;
    }
  }
} else {
  console.error("Usage: schema-stage check [file...]");
  process.exitCode = 1;
}
