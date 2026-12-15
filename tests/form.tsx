import type { StageEvent } from "@schema-stage/core";
import { SchemaStage } from "@schema-stage/react";
import { useState } from "react";
import { createRoot } from "react-dom/client";

import "@schema-stage/react/style.css";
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

const main = document.querySelector("main");
if (main) {
  createRoot(main).render(<Schedule />);
}
