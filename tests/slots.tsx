import { SchemaStage } from "@schema-stage/react";
import { useState } from "react";

const score = {
  type: "slot",
  id: "score",
  fallback: "<Score unavailable>",
  when: { ref: "#/properties/showScore", const: true }
};
const view = {
  version: 1,
  id: "practice",
  events: [],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: { showScore: { type: "boolean", title: "Show score" } }
  },
  data: { showScore: true },
  layout: [
    {
      type: "group",
      id: "workspace",
      title: "Practice workspace",
      children: [
        score,
        { type: "slot", id: "media", fallback: "Media unavailable" }
      ]
    }
  ]
};

const Player = () => {
  const [position, setPosition] = useState(0);
  return (
    <button
      type="button"
      onClick={() => {
        setPosition((current) => current + 1);
      }}
    >
      {position === 0 ? "Seek score" : `Score position ${position}`}
    </button>
  );
};

export const Slots = () => {
  const [document, setDocument] = useState(view);
  return (
    <>
      <SchemaStage
        document={document}
        slots={{
          documentId: view.id,
          content: new Map([[score.id, <Player key="player" />]])
        }}
        onEvent={() => null}
      />
      <button
        type="button"
        onClick={() => {
          setDocument({
            ...view,
            layout: [{ ...view.layout[0], title: "Updated workspace" }]
          });
        }}
      >
        Refresh workspace
      </button>
      <button
        type="button"
        onClick={() => {
          setDocument((current) => ({
            ...current,
            data: { showScore: !current.data.showScore }
          }));
        }}
      >
        Toggle score visibility
      </button>
      <button
        type="button"
        onClick={() => {
          setDocument({ ...view, id: "another-practice" });
        }}
      >
        Switch workspace
      </button>
    </>
  );
};
