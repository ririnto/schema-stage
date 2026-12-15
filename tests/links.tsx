import { SchemaStage } from "@schema-stage/react";
import { useState } from "react";

import steps from "../examples/steps.json" with { type: "json" };

const guide = {
  type: "link",
  id: "guide",
  destination: "help",
  label: "Read the guide"
};
const heading = { ...steps, events: [], layout: [guide] };
const resources = {
  ...steps,
  events: [],
  layout: [
    {
      id: "resources",
      type: "group",
      children: [
        guide,
        {
          type: "link",
          id: "more",
          destination: "unknown",
          label: "More"
        }
      ]
    }
  ]
};

export const Links = ({
  inline = false,
  initialHref = "https://example.test/guide"
}: {
  initialHref?: string;
  inline?: boolean;
}) => {
  const [newTab, setNewTab] = useState(false);
  const [href, setHref] = useState(initialHref);
  const stage = (
    <SchemaStage
      inline={inline}
      document={inline ? heading : resources}
      links={href ? new Map([["help", { href, newTab }]]) : undefined}
      onEvent={() => {
        throw new Error("Links must not emit events.");
      }}
    />
  );
  return (
    <>
      {inline ? <h2>{stage}</h2> : stage}
      <label>
        <input
          type="checkbox"
          checked={newTab}
          onChange={(event) => {
            setNewTab(event.target.checked);
          }}
        />
        New tab
      </label>
      <input
        aria-label="Host destination"
        value={href}
        onChange={(event) => {
          setHref(event.target.value);
        }}
      />
    </>
  );
};
