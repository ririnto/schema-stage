import { match, ok, strictEqual } from "node:assert";
import { readFileSync } from "node:fs";

import { parseStageDocument } from "@schema-stage/core";
import schema from "@schema-stage/core/schema.json" with { type: "json" };
import { SchemaStage } from "@schema-stage/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const document = parseStageDocument(JSON.parse(readFileSync(0, "utf-8")));
strictEqual(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
ok(
  readFileSync(new URL(import.meta.resolve("@schema-stage/react/style.css")))
    .length
);
const html = renderToStaticMarkup(
  createElement(SchemaStage, {
    document,
    onEvent: () => {
      throw new Error("Rendering must not emit host events.");
    },
  })
);
match(html, /Signal matrix/u);
