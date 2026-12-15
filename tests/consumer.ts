import {
  deepStrictEqual,
  doesNotMatch,
  match,
  ok,
  strictEqual,
} from "node:assert";
import { readFileSync } from "node:fs";

import {
  createDraft,
  parseStageDocument,
  updateDraft,
} from "@schema-stage/core";
import meta from "@schema-stage/core/meta-schema.json" with { type: "json" };
import schema from "@schema-stage/core/schema.json" with { type: "json" };
import { SchemaStage } from "@schema-stage/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

strictEqual(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
ok(
  readFileSync(new URL(import.meta.resolve("@schema-stage/react/style.css")))
    .length
);
const render = (input: unknown) =>
  renderToStaticMarkup(
    createElement(SchemaStage, {
      document: parseStageDocument(input),
      onEvent: () => {
        throw new Error("Rendering must not emit host events.");
      },
    })
  );
match(render(JSON.parse(readFileSync(0, "utf-8"))), /Signal matrix/u);
const [example, schedule, notes, steps, weather] = schema.examples;
match(
  render(steps),
  /<button[^>]*aria-current="step"[^>]*aria-pressed="false"/u
);
const navigation = renderToStaticMarkup(
  createElement(SchemaStage, {
    document: {
      ...steps,
      layout: [
        { type: "link", id: "local", label: "Start", destination: "start" },
        { type: "link", id: "guide", label: "Help", destination: "help" },
        {
          type: "status",
          id: "state",
          label: "Ready",
          live: { mode: "polite", name: "Progress" },
        },
        {
          type: "status",
          id: "notice",
          label: "Stopped",
          live: { mode: "assertive", name: "Warning" },
        },
      ],
    },
    links: new Map([
      ["start", { href: "/start" }],
      ["help", { href: "https://example.org/guide", newTab: true }],
    ]),
    onEvent: () => {
      throw new Error("Rendering must not emit host events.");
    },
  })
);
doesNotMatch(navigation, /href="\/start"/u);
match(navigation, /<span>Start<\/span>/u);
match(
  navigation,
  /href="https:\/\/example\.org\/guide" target="_blank" rel="noopener noreferrer"/u
);
match(navigation, /role="status" aria-label="Progress">Ready/u);
match(navigation, /role="alert" aria-label="Warning">Stopped/u);
const guide = {
  type: "link",
  id: "guide",
  label: "Guide",
  destination: "help",
};
const renderHeading = (document: unknown) =>
  renderToStaticMarkup(
    createElement(
      "h2",
      null,
      createElement(SchemaStage, {
        inline: true,
        document,
        links: new Map([["help", { href: "https://example.org/guide" }]]),
        onEvent: () => {
          throw new Error("Links must not emit events.");
        },
      })
    )
  );
const single = { ...steps, layout: [guide] };
match(
  renderHeading(single),
  /^<h2><span class="schema-stage"[^>]*><a [^>]*>Guide<\/a><\/span><\/h2>$/u
);
match(render(single), /^<div class="schema-stage"/u);
for (const input of [
  null,
  steps,
  { ...steps, layout: [guide, ...steps.layout] },
  { ...steps, layout: [guide, { ...guide, id: "other" }] },
]) {
  match(
    renderHeading(input),
    /^<h2><span>Unable to display this document\.<\/span><\/h2>$/u
  );
}
const [progress] = steps.layout;
const cells = [
  { id: "a", label: "Open", annotation: "10", labelContext: "A & B" },
];
match(
  render({ ...steps, layout: [{ ...progress, cells }] }),
  /aria-label="Open 10 A &amp; B"/u
);
deepStrictEqual(example.schema, meta.examples[0]);
const html = render(example);
for (const { $ref } of meta.$defs.Property.oneOf) {
  const control = $ref.slice("#/$defs/".length);
  ok(html.includes(control === "select" ? "<select" : `type="${control}"`));
}
match(html, /value="bold" selected=""/u);

deepStrictEqual(schedule.schema, meta.examples[1]);
const form = render(schedule);
match(form, /Start \(local time\)/u);
match(form, /<input[^>]*disabled=""[^>]*type="datetime-local"[^>]*value=""/u);
match(form, /type="reset"/u);
match(form, /Reference \(UTC\)/u);

deepStrictEqual(notes.schema, meta.examples[2]);
match(render(notes), /<textarea[^>]*>First bloom\nTwo new leaves<\/textarea>/u);

const draft = updateDraft(createDraft(parseStageDocument(notes)), {
  field: "notes",
  value: "Water the seedlings",
});
const unexpected = () => {
  throw new Error("Rendering must not call the host.");
};
const controlled = (document: unknown) =>
  renderToStaticMarkup(
    createElement(SchemaStage, {
      document,
      draft,
      onDraftChange: unexpected,
      onEvent: unexpected,
    })
  );
match(controlled(notes), /<textarea[^>]*>Water the seedlings<\/textarea>/u);
match(controlled({ ...notes, id: "other" }), /First bloom/u);
match(controlled({ ...notes, extra: true }), /role="alert"/u);

const [station] = weather.layout;
const summary = render({
  ...weather,
  layout: [{ ...station, compact: { sparklines: ["air"] } }],
});
strictEqual(summary.match(/<path /gu)?.length, 1);
match(summary, /Air temperature .*Wind speed/u);

const comparison = renderToStaticMarkup(
  createElement(SchemaStage, {
    document: {
      ...weather,
      layout: [{ ...station, compact: { sparklines: [], showLatest: true } }],
    },
    timeline: {
      documentId: "weather",
      cursors: new Map([
        ["harbor", { at: "2026-02-12T09:00:00Z", pinned: true }],
      ]),
      onChange: unexpected,
    },
    onEvent: unexpected,
  })
);
match(
  comparison,
  /Pinned .*09:00:00 UTC.*Air temperature 0 °C.*Latest .*18:00:00 UTC/u
);
doesNotMatch(comparison, /<path /u);

const limited = renderToStaticMarkup(
  createElement(SchemaStage, {
    document: weather,
    timeline: {
      documentId: "weather",
      cursors: new Map([
        ["harbor", { at: "2026-02-12T16:00:00Z", pinned: true }],
      ]),
      onChange: unexpected,
    },
    onEvent: unexpected,
  })
);
match(limited, /aria-pressed="true"/u);
doesNotMatch(limited, /Preview/u);
match(limited, /Wind speed ≤ 7\.5 m\/s/u);
match(limited, /<strong>≤ 7\.5 m\/s<\/strong>/u);
