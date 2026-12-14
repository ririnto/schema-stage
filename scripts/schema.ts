import { deepStrictEqual } from "node:assert";
import { readFile, writeFile } from "node:fs/promises";

import { stageDocument } from "../packages/core/src/contract.ts";

const path = new URL("../packages/core/schema.json", import.meta.url);
const schema = stageDocument.toJSONSchema({ target: "draft-2020-12" });

if (process.argv.includes("--check")) {
  deepStrictEqual(
    JSON.parse(await readFile(path, "utf-8")),
    schema,
    "Run pnpm schema to update the contract."
  );
} else {
  await writeFile(path, `${JSON.stringify(schema, null, 2)}\n`);
}
