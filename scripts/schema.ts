import { deepStrictEqual } from "node:assert";
import { readFile, writeFile } from "node:fs/promises";

import choices from "../examples/choices.json" with { type: "json" };
import controls from "../examples/controls.json" with { type: "json" };
import notes from "../examples/notes.json" with { type: "json" };
import schedule from "../examples/schedule.json" with { type: "json" };
import steps from "../examples/steps.json" with { type: "json" };
import timeline from "../examples/timeline.json" with { type: "json" };
import { stageDocument, stageSchema } from "../packages/core/src/contract.ts";

await Promise.all(
  [
    {
      file: "schema.json",
      id: "document",
      source: stageDocument,
      examples: [controls, schedule, notes, steps, timeline, choices]
    },
    {
      file: "meta-schema.json",
      id: "meta-schema",
      source: stageSchema,
      examples: [controls.schema, schedule.schema, notes.schema, choices.schema]
    }
  ].map(async ({ file, id, source, examples }) => {
    const path = new URL(`../packages/core/${file}`, import.meta.url);
    const schema = {
      $id: `urn:schema-stage:v${stageDocument.shape.version.value}:${id}`,
      ...source.toJSONSchema({ target: "draft-2020-12" }),
      examples
    };
    if (process.argv.includes("--check")) {
      deepStrictEqual(
        JSON.parse(await readFile(path, "utf-8")),
        schema,
        `Run pnpm schema to update ${file}.`
      );
    } else {
      await writeFile(path, `${JSON.stringify(schema, null, 2)}\n`);
    }
  })
);
