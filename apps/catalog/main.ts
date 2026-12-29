import { defineSchemaStage } from "@schema-stage/web";
import type { SchemaStageOptions } from "@schema-stage/web";

import { locale, messages } from "./locale.ts";
import { spatial, specimens } from "./specimens.ts";

import "@schema-stage/web/style.css";
import "@schema-stage/spatial/style.css";
import "./style.css";

const navigation = document.querySelector("nav");
const title = document.querySelector("h1");
const variants = document.querySelector("select");
const stage = document.querySelector("schema-stage");
const output = document.querySelector("output");
const variantLabel = document.querySelector("label");
const catalogTitle = document.querySelector("header span");
if (
  !navigation ||
  !title ||
  !variants ||
  !stage ||
  !output ||
  !variantLabel ||
  !catalogTitle
) {
  throw new Error("The catalog needs its host controls.");
}

document.documentElement.lang = locale;
document.title = `Schema Stage · ${messages.catalog}`;
catalogTitle.textContent = messages.catalog;
variantLabel.textContent = messages.variant;
navigation.setAttribute("aria-label", messages.components);
output.setAttribute("aria-label", messages.event);
defineSchemaStage();
let [selected] = specimens;
let generation = 0;

const show = async () => {
  generation += 1;
  const request = generation;
  const [, document] =
    selected.variants[variants.selectedIndex] ?? selected.variants[0];
  const options: SchemaStageOptions = { document, locale };
  if (document.id === "navigation") {
    options.links = new Map([
      [
        "guide",
        {
          href: "https://github.com/ririnto/schema-stage/blob/main/docs/contract.md"
        }
      ]
    ]);
  }
  output.value = "";
  stage.options = options;
  if (selected.id === "spatial") {
    const { spatialPlot } = await import("@schema-stage/spatial");
    if (request === generation) {
      stage.options = {
        document: spatial,
        locale,
        slots: {
          documentId: spatial.id,
          content: new Map([
            [
              "terrain-plot",
              spatialPlot({
                source: "terrain-plot",
                event: "inspect",
                title: messages.terrain,
                locale,
                axes: [messages.east, messages.north, messages.up],
                points: [
                  { id: "bench", label: messages.bench, x: 0, y: 0, z: 0 },
                  { id: "crest", label: messages.crest, x: 6, y: 5, z: 4 },
                  { id: "bank", label: messages.bank, x: -6, y: -5, z: -4 },
                  { id: "slope", label: messages.slope, x: -2, y: 3, z: -2 }
                ],
                onPoint: (event) => {
                  output.value = JSON.stringify(event);
                }
              })
            ]
          ])
        }
      };
    }
  }
};

const navigate = () => {
  selected =
    specimens.find(({ id }) => `#${id}` === location.hash) ?? specimens[0];
  title.textContent = selected.label;
  for (const link of navigation.querySelectorAll("a")) {
    if (link.hash === `#${selected.id}`) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  }
  variants.replaceChildren(
    ...selected.variants.map(([label]) => new Option(label))
  );
  show().catch(reportError);
};

for (const { id, label } of specimens) {
  const link = document.createElement("a");
  link.href = `#${id}`;
  link.textContent = label;
  navigation.append(link);
}

variants.addEventListener("change", () => {
  show().catch(reportError);
});
window.addEventListener("hashchange", navigate);
stage.addEventListener("stage-event", (event) => {
  output.value = JSON.stringify(event.detail);
});
navigate();
