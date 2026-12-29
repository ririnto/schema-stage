import "@vitejs/plugin-react/preamble";
import {
  createDraft,
  parseStageDocument,
  updateDraft
} from "@schema-stage/core";
import type { StageEvent } from "@schema-stage/core";
import { SchemaStage } from "@schema-stage/react";
import { useState } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";

import "@schema-stage/react/style.css";
import notes from "../examples/notes.json" with { type: "json" };
import schedule from "../examples/schedule.json" with { type: "json" };
import steps from "../examples/steps.json" with { type: "json" };
import { Links } from "./links.tsx";
import { Pressed } from "./pressed.tsx";
import { Slots } from "./slots.tsx";
import { Weather } from "./weather.tsx";

const Schedule = () => {
  const [disabled, setDisabled] = useState(false);
  const [submitDisabled, setSubmitDisabled] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [events, setEvents] = useState<StageEvent[]>([]);

  return (
    <>
      <SchemaStage
        document={{
          ...schedule,
          data: updated
            ? { ...schedule.data, start: "2026-11-01T01:30:00.987654321-05:00" }
            : schedule.data,
          layout: [{ ...schedule.layout[0], disabled, submitDisabled }]
        }}
        onEvent={async (event) => {
          setEvents((previous) => [...previous, event]);
          await fetch("/examples/schedule.json?refresh");
        }}
      />

      <button
        type="button"
        onClick={() => {
          setDisabled(!disabled);
        }}
      >
        Toggle form
      </button>
      <button
        type="button"
        onClick={() => {
          setSubmitDisabled(!submitDisabled);
        }}
      >
        Toggle submission
      </button>
      <button
        type="button"
        onClick={() => {
          setUpdated(true);
        }}
      >
        Refresh schedule
      </button>
      <output style={{ overflowWrap: "anywhere" }}>
        {JSON.stringify(events)}
      </output>
    </>
  );
};

const Notes = ({ localize = false }: { localize?: boolean }) => {
  const [locale, setLocale] = useState<string>();
  const korean = locale === "ko-KR";
  const [required, setRequired] = useState(notes.schema.required);
  const [fields, setFields] = useState(notes.layout[0].fields);
  const [events, setEvents] = useState<StageEvent[]>([]);
  return (
    <>
      <SchemaStage
        {...(locale === undefined ? {} : { locale })}
        {...(korean ? { messages: { confirm: "검토한 뒤 체크하세요." } } : {})}
        document={{
          ...notes,
          schema: {
            ...notes.schema,
            required,
            properties: {
              ...notes.schema.properties,
              notes: {
                ...notes.schema.properties.notes,
                title: korean
                  ? "관찰 기록"
                  : notes.schema.properties.notes.title
              }
            }
          },
          layout: [{ ...notes.layout[0], fields }]
        }}
        onEvent={(event) => {
          setEvents((previous) => [...previous, event]);
        }}
      />
      <button
        type="button"
        onClick={() => {
          setFields(fields.map(({ ref }) => ({ ref })));
        }}
      >
        Use default editors
      </button>
      <button
        type="button"
        onClick={() => {
          setRequired(
            required.includes("reviewed")
              ? required.filter((name) => name !== "reviewed")
              : notes.schema.required
          );
        }}
      >
        Toggle confirmation requirement
      </button>
      {localize && (
        <label>
          Language
          <select
            value={locale ?? ""}
            onChange={({ currentTarget }) => {
              setLocale(currentTarget.value);
            }}
          >
            <option value="">Default</option>
            <option value="ko-KR">한국어</option>
            <option value="invalid_locale">Unsupported</option>
          </select>
        </label>
      )}
      <output style={{ overflowWrap: "anywhere" }}>
        {JSON.stringify(events)}
      </output>
    </>
  );
};

const blank = parseStageDocument({
  ...notes,
  data: {},
  schema: { ...notes.schema, required: ["subject", "notes", "reviewed"] },
  layout: [
    {
      ...notes.layout[0],
      fields: notes.layout[0].fields.map((field) =>
        field.ref === "#/properties/subject"
          ? { ...field, disabled: true }
          : field
      )
    }
  ]
});

const Blank = () => {
  const [draft, setDraft] = useState(() => createDraft(blank));
  const [count, setCount] = useState(0);
  return (
    <>
      <SchemaStage
        document={blank}
        draft={draft}
        onDraftChange={setDraft}
        onEvent={async () => {
          setCount((previous) => previous + 1);
          await fetch("/examples/notes.json?save");
          setDraft(createDraft(blank));
        }}
      />
      <output>{count}</output>
    </>
  );
};

const ticket = {
  version: 1,
  id: "ticket",
  events: ["save", "send"],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: {
      category: {
        type: "string",
        title: "Category",
        oneOf: [
          { const: "question", title: "Question" },
          { const: "request", title: "Request" }
        ]
      },
      notes: { type: "string", title: "Notes" }
    },
    required: ["category"]
  },
  data: { category: "question", notes: "Initial" },
  layout: [
    {
      type: "form",
      id: "ticket-form",
      title: "Ticket",
      fields: [
        { ref: "#/properties/category" },
        { ref: "#/properties/notes", multiline: true }
      ],
      submit: "Send",
      reset: "Restore",
      event: "save"
    }
  ]
};

const Controlled = () => {
  const [disabled, setDisabled] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [id, setId] = useState(ticket.id);
  const [draft, setDraft] = useState(() =>
    createDraft(parseStageDocument(ticket))
  );
  const [ignore, setIgnore] = useState(false);
  const [observed, setObserved] = useState<string[]>([]);
  const [events, setEvents] = useState<StageEvent[]>([]);
  const { category } = ticket.schema.properties;
  return (
    <>
      <SchemaStage
        document={{
          ...ticket,
          id,
          schema: {
            ...ticket.schema,
            properties: {
              ...ticket.schema.properties,
              category: updated
                ? {
                    ...category,
                    oneOf: [
                      category.oneOf[0],
                      { const: "other", title: "Other" }
                    ]
                  }
                : category
            }
          },
          layout: [
            { ...ticket.layout[0], disabled, event: updated ? "send" : "save" }
          ]
        }}
        draft={draft}
        onDraftChange={(next) => {
          setObserved((previous) => [...previous, String(next.values.notes)]);
          if (!ignore) {
            setDraft(next);
          }
        }}
        onEvent={async (event) => {
          setEvents((previous) => [...previous, event]);
          await fetch("/examples/notes.json?controlled");
        }}
      />
      <button
        type="button"
        onClick={() => {
          setDraft(updateDraft(draft, { field: "category", value: "request" }));
        }}
      >
        Replace category
      </button>
      <button
        type="button"
        onClick={() => {
          setDraft(updateDraft(draft, { field: "category", value: undefined }));
        }}
      >
        Clear category
      </button>
      <button
        type="button"
        onClick={() => {
          setIgnore(!ignore);
        }}
      >
        Toggle ignoring edits
      </button>
      <button
        type="button"
        onClick={() => {
          setUpdated(true);
        }}
      >
        Change choices and route
      </button>
      <button
        type="button"
        onClick={() => {
          setId(id === ticket.id ? "another-ticket" : ticket.id);
        }}
      >
        Change document
      </button>
      <button
        type="button"
        onClick={() => {
          setDisabled(!disabled);
        }}
      >
        Toggle controlled form
      </button>
      <output data-testid="edited">
        {["category", "notes"]
          .filter((name) => draft.edited?.has(name) === true)
          .join(",")}
      </output>
      <output data-testid="observed">{JSON.stringify(observed)}</output>
      <output data-testid="events">{JSON.stringify(events)}</output>
    </>
  );
};

const main = document.querySelector("main");
if (main?.hasChildNodes() === true) {
  hydrateRoot(main, <Links inline initialHref="/guide?q=one#details" />, {
    onRecoverableError(error) {
      throw error;
    }
  });
} else if (main) {
  const pages = new Map([
    ["?weather", Weather],
    ["?slots", Slots],
    [
      "?throw",
      () => (
        <SchemaStage
          document={steps}
          onEvent={() => {
            throw new Error("Host failed");
          }}
        />
      )
    ],
    [
      "?reject",
      () => (
        <SchemaStage
          document={steps}
          onEvent={async () => {
            await Promise.reject(new Error("Host failed"));
          }}
        />
      )
    ],
    ["?heading", () => <Links inline />],
    ["?links", () => <Links />],
    ["?notes", () => <Notes />],
    ["?localized", () => <Notes localize />],
    ["?pressed", Pressed],
    ["?blank", Blank],
    ["?controlled", Controlled]
  ]);
  const Page = pages.get(location.search) ?? Schedule;
  createRoot(main).render(<Page />);
}
