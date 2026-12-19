import type { StageEvent } from "@schema-stage/core";
import { SchemaStage } from "@schema-stage/react";
import { useState } from "react";

import "@schema-stage/react/style.css";

const schema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  additionalProperties: false,
  properties: {}
};

export const Pressed = () => {
  const [muted, setMuted] = useState(false);
  const [following, setFollowing] = useState(true);
  const [events, setEvents] = useState<StageEvent[]>([]);

  return (
    <>
      <SchemaStage
        document={{
          version: 1,
          id: "pressed-actions",
          events: ["mute", "follow", "hold", "locked"],
          schema,
          data: {},
          layout: [
            {
              type: "button",
              id: "mute",
              label: "Mute",
              event: "mute",
              pressed: muted
            },
            {
              type: "table",
              id: "accounts",
              title: "Accounts",
              columns: [{ id: "name", label: "Name" }],
              actionsLabel: "Actions",
              rows: [
                {
                  id: "main",
                  cells: [{ value: "Main" }],
                  actions: [
                    {
                      label: "Follow",
                      event: "follow",
                      pressed: following
                    }
                  ]
                }
              ]
            },
            {
              type: "button",
              id: "hold",
              label: "Hold",
              event: "hold",
              pressed: true
            },
            {
              type: "button",
              id: "locked",
              label: "Locked",
              event: "locked",
              pressed: true,
              disabled: true
            }
          ]
        }}
        onEvent={(event) => {
          setEvents((previous) => [...previous, event]);
          if (event.type === "action" && event.event === "mute") {
            setMuted(!muted);
          }
          if (event.type === "row" && event.event === "follow") {
            setFollowing(!following);
          }
        }}
      />
      <button
        type="button"
        onClick={() => {
          setMuted(!muted);
          setFollowing(!following);
        }}
      >
        Update host state
      </button>
      <output data-testid="pressed-events">{JSON.stringify(events)}</output>
    </>
  );
};
