import type { StageEvent } from "@schema-stage/core";
import { SchemaStage } from "@schema-stage/react";
import { useState } from "react";
import { createRoot } from "react-dom/client";

import "@schema-stage/react/style.css";
import notes from "../examples/notes.json" with { type: "json" };
import schedule from "../examples/schedule.json" with { type: "json" };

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
          layout: [{ ...schedule.layout[0], disabled, submitDisabled }],
        }}
        onEvent={async (event) => {
          setEvents((previous) => [...previous, event]);
          await fetch("/examples/schedule.json?refresh");
        }}
      />

      <button type="button" onClick={() => setDisabled(!disabled)}>
        Toggle form
      </button>
      <button type="button" onClick={() => setSubmitDisabled(!submitDisabled)}>
        Toggle submission
      </button>
      <button type="button" onClick={() => setUpdated(true)}>
        Refresh schedule
      </button>
      <output style={{ overflowWrap: "anywhere" }}>
        {JSON.stringify(events)}
      </output>
    </>
  );
};

const Notes = () => {
  const [required, setRequired] = useState(notes.schema.required);
  const [fields, setFields] = useState(notes.layout[0].fields);
  const [events, setEvents] = useState<StageEvent[]>([]);
  return (
    <>
      <SchemaStage
        document={{
          ...notes,
          schema: { ...notes.schema, required },
          layout: [{ ...notes.layout[0], fields }],
        }}
        onEvent={(event) => setEvents((previous) => [...previous, event])}
      />
      <button
        type="button"
        onClick={() => setFields(fields.map(({ ref }) => ({ ref })))}
      >
        Use default editors
      </button>
      <button
        type="button"
        onClick={() =>
          setRequired(
            required.includes("reviewed")
              ? required.filter((name) => name !== "reviewed")
              : notes.schema.required
          )
        }
      >
        Toggle confirmation requirement
      </button>
      <output style={{ overflowWrap: "anywhere" }}>
        {JSON.stringify(events)}
      </output>
    </>
  );
};

const main = document.querySelector("main");
if (main) {
  createRoot(main).render(
    location.search === "?notes" ? <Notes /> : <Schedule />
  );
}
