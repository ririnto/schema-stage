import { defineSchemaStage } from "@schema-stage/web";

import compact from "../examples/compact.json" with { type: "json" };

import "@schema-stage/web/style.css";

const element =
  document.querySelector<HTMLElementTagNameMap["schema-stage"]>("#timeline");
const widget =
  document.querySelector<HTMLElementTagNameMap["schema-stage"]>("#widget");
const selected = document.querySelector<HTMLOutputElement>(
  '[aria-label="Selection"]'
);
const lifecycle = document.querySelector<HTMLOutputElement>(
  '[aria-label="Widget lifecycle"]'
);
if (!element || !widget || !selected || !lifecycle) {
  throw new Error("Missing composition mount points.");
}

defineSchemaStage();
const [node] = compact.layout;
element.options = {
  document: compact,
  timeline: { documentId: compact.id, cursors: new Map([[node.id, null]]) }
};
element.addEventListener("stage-timeline-change", (event) => {
  const { timelineId, cursor } = event.detail;
  element.options = {
    ...element.options,
    timeline: {
      documentId: compact.id,
      cursors: new Map([[timelineId, cursor]])
    }
  };
});
element.addEventListener("stage-event", (event) => {
  selected.value = JSON.stringify(event.detail);
});

const slot = {
  type: "slot",
  id: "inspector",
  fallback: "No inspector available"
};
const widgetDocument = { ...compact, id: "widget", events: [], layout: [slot] };
let mounted = 0;
let released = 0;
const show = () => {
  lifecycle.value = `${mounted} mounted, ${released} released`;
};
widget.options = {
  document: widgetDocument,
  slots: {
    documentId: widgetDocument.id,
    content: new Map([
      [
        "inspector",
        (container) => {
          const button = document.createElement("button");
          button.type = "button";
          let count = 0;
          button.textContent = "Inspect record";
          button.addEventListener("click", () => {
            count += 1;
            button.textContent = `Inspected ${count}`;
          });
          container.append(button);
          mounted += 1;
          show();
          return () => {
            button.remove();
            released += 1;
            show();
          };
        }
      ]
    ])
  }
};

document.querySelector("#replace")?.addEventListener("click", () => {
  widget.document = {
    ...widgetDocument,
    layout: [{ ...slot, fallback: "Unavailable" }]
  };
});
document.querySelector("#switch")?.addEventListener("click", () => {
  widget.document = { ...widgetDocument, id: "next-widget" };
});
document.querySelector("#remove")?.addEventListener("click", () => {
  widget.remove();
});
document.querySelector("#restore")?.addEventListener("click", () => {
  document.body.append(widget);
});
