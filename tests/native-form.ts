import { createDraft, parseStageDocument } from "@schema-stage/core";
import { defineSchemaStage } from "@schema-stage/web";

import choices from "../examples/choices.json" with { type: "json" };
import notes from "../examples/notes.json" with { type: "json" };
import schedule from "../examples/schedule.json" with { type: "json" };

import "@schema-stage/react/style.css";

const stage = document.querySelector("schema-stage");
const output = document.querySelector("output");
if (!stage || !output) {
  throw new Error("Missing form mount points.");
}

defineSchemaStage();
const example = new URLSearchParams(window.location.search).get("example");
let input: unknown = notes;
if (example === "choices") {
  input = choices;
} else if (example === "schedule") {
  input = schedule;
}
stage.options = {
  document: input,
  draft: createDraft(parseStageDocument(input))
};
stage.addEventListener("stage-draft-change", (event) => {
  stage.options = { ...stage.options, draft: event.detail };
});
stage.addEventListener("stage-event", (event) => {
  output.value = JSON.stringify(event.detail);
  if (
    event.detail.type === "submit" &&
    event.detail.event === "save" &&
    example !== "schedule"
  ) {
    const send = async () => {
      const response = await fetch("/tests/native-save", {
        method: "POST",
        body: output.value
      });
      if (!response.ok) {
        throw new Error("The host rejected the save.");
      }
    };
    event.waitUntil(send());
  }
});
