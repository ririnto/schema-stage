# @schema-stage/react

Render a schema-stage document with React 18.2 or 19. Import the stylesheet once in the host.

```sh
pnpm add @schema-stage/core @schema-stage/react
```

```tsx
import { SchemaStage, type SchemaStageProps } from "@schema-stage/react";

import "@schema-stage/react/style.css";

export function View(props: SchemaStageProps) {
  return <SchemaStage {...props} />;
}
```

The renderer validates the document and shows an alert if validation fails. Handle the typed `StageEvent` union from `@schema-stage/core` in the host. The host owns authorization, transport, and state outside the view.

The [schedule form](https://github.com/ririnto/schema-stage/blob/main/examples/schedule.json) uses `timeZone: "local"` on a date-time binding. UTC remains the default. Use `submitDisabled` to block submission while allowing edits, or `disabled` to lock the whole form.

`onEvent` accepts synchronous handlers and handlers that return `Promise<void>`. Only form submissions await the result. Return the save promise to lock the form while saving. If the handler throws or the promise rejects during submission, the form shows an error and allows retry. Handle errors for other events in the host.

## Approve links

Pass a `ReadonlyMap<string, string>` as `links`. For example, this host approves the destination ID `help`.

```tsx
const links = new Map([["help", "https://example.org/guide"]]);

<SchemaStage document={document} links={links} onEvent={handleEvent} />;
```

Keep the map under host control and limit it to destinations allowed for the current view. Use absolute HTTPS URLs without credentials, whitespace, control characters or backslashes. The renderer looks up each visible link on every render. Missing or invalid entries leave only the label. [Render again](https://react.dev/reference/react-dom/client/createRoot#updating-a-root-component) with the updated map to change or revoke access. The destination server still needs to authorize requests.

## Control a draft

By default, the renderer owns form edits. To read edits before submission, pass both `draft` and `onDraftChange`. Store the next draft synchronously. For example, this host can clear the subject of the [notes form](https://github.com/ririnto/schema-stage/blob/main/examples/notes.json) without disturbing the notes.

```tsx
import {
  createDraft,
  parseStageDocument,
  updateDraft,
} from "@schema-stage/core";
import { SchemaStage, type SchemaStageProps } from "@schema-stage/react";
import { useState } from "react";

export function Notes({
  initialDocument,
  onEvent,
}: {
  initialDocument: unknown;
  onEvent: SchemaStageProps["onEvent"];
}) {
  const [draft, setDraft] = useState(() =>
    createDraft(parseStageDocument(initialDocument))
  );

  return (
    <>
      <SchemaStage
        document={draft.document}
        draft={draft}
        onDraftChange={setDraft}
        onEvent={onEvent}
      />
      <button
        type="button"
        onClick={() => {
          setDraft((current) =>
            updateDraft(current, { field: "subject", value: undefined })
          );
        }}
      >
        Clear subject
      </button>
    </>
  );
}
```

When a replacement arrives, parse it first and call `setDraft(current => reconcileDraft(current, replacement))` with `reconcileDraft` from `@schema-stage/core`. Keep any external edit controls in sync with the form's disabled and pending state.

See the [matrix](https://github.com/ririnto/schema-stage/blob/main/examples/matrix.json), [filtered view](https://github.com/ririnto/schema-stage/blob/main/examples/filtered.json), and [contract](https://github.com/ririnto/schema-stage/blob/main/docs/contract.md).
