import { defineSchemaStage } from "@schema-stage/web";

import matrix from "../examples/matrix.json" with { type: "json" };

import "@schema-stage/react/style.css";

const first =
  document.querySelector<HTMLElementTagNameMap["schema-stage"]>("#first");
const second =
  document.querySelector<HTMLElementTagNameMap["schema-stage"]>("#second");
const inline =
  document.querySelector<HTMLElementTagNameMap["schema-stage"]>("#inline");
const output = document.querySelector("output");
if (!first || !second || !inline || !output) {
  throw new Error("Missing mount points.");
}

first.document = matrix;
let interactions = 0;
document.addEventListener("stage-event", (event) => {
  interactions += 1;
  output.value = JSON.stringify(event.detail);
  output.dataset.interactions = String(interactions);
  if (event.detail.type === "select") {
    first.document = {
      ...matrix,
      data: { ...matrix.data, selection: event.detail.cell }
    };
  }
});
defineSchemaStage();
defineSchemaStage();

inline.options = {
  document: {
    ...matrix,
    layout: [{ type: "link", id: "docs", destination: "guide", label: "Guide" }]
  },
  links: new Map([["guide", { href: "/guide" }]])
};
