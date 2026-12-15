import { SchemaStage } from "@schema-stage/react";
import { useState } from "react";

import steps from "../examples/steps.json" with { type: "json" };

const resources = {
  ...steps,
  events: [],
  layout: [
    {
      id: "resources",
      type: "group",
      children: [
        {
          type: "link",
          id: "guide",
          destination: "help",
          label: "Read the guide",
        },
        {
          type: "link",
          id: "more",
          destination: "unknown",
          label: "More",
        },
      ],
    },
  ],
};

export const Links = ({
  initialHref = "https://example.test/guide",
}: {
  initialHref?: string;
}) => {
  const [newTab, setNewTab] = useState(false);
  const [href, setHref] = useState(initialHref);
  return (
    <>
      <SchemaStage
        document={resources}
        links={href ? new Map([["help", { href, newTab }]]) : undefined}
        onEvent={() => {
          throw new Error("Links must not emit events.");
        }}
      />
      <label>
        <input
          type="checkbox"
          checked={newTab}
          onChange={(event) => setNewTab(event.target.checked)}
        />
        New tab
      </label>
      <input
        aria-label="Host destination"
        value={href}
        onChange={(event) => setHref(event.target.value)}
      />
    </>
  );
};
