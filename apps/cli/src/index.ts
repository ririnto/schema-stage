#!/usr/bin/env node
import { readFileSync } from "node:fs";

import { parseStageDocument } from "@schema-stage/core";

const usage = `Usage: schema-stage check [file...]
       schema-stage schema document
       schema-stage schema meta`;

const [command, ...args] = process.argv.slice(2);
const checkInput = (index: number, file: string): void => {
  let content: string;
  try {
    content = readFileSync(file === "-" ? 0 : file, "utf-8");
  } catch {
    console.error(`Input ${index + 1}: unreadable`);
    process.exitCode = 1;
    return;
  }
  let document: unknown;
  try {
    document = JSON.parse(content);
  } catch {
    console.error(`Input ${index + 1}: invalid JSON`);
    process.exitCode = 1;
    return;
  }
  try {
    parseStageDocument(document);
  } catch {
    console.error(`Input ${index + 1}: schema mismatch`);
    process.exitCode = 1;
  }
};

if (command === "--help" && args.length === 0) {
  console.log(`${usage}

check validates a view. Read stdin when no file or - is supplied.
schema document prints the full view schema.
schema meta prints the meta-schema for document.schema.`);
} else if (
  command === "schema" &&
  args.length === 1 &&
  (args[0] === "document" || args[0] === "meta")
) {
  process.stdout.write(
    readFileSync(
      new URL(
        import.meta.resolve(
          args[0] === "meta"
            ? "@schema-stage/core/meta-schema.json"
            : "@schema-stage/core/schema.json"
        )
      )
    )
  );
} else if (command === "check") {
  if (args.length === 0) {
    args.push("-");
  }
  for (const [index, file] of args.entries()) {
    checkInput(index, file);
  }
} else {
  console.error(usage);
  process.exitCode = 1;
}
