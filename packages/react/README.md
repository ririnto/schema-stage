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

Pass a `ReadonlyMap<string, { href: string; newTab?: boolean }>` as `links`. Each key matches a destination ID.

```tsx
const links = new Map([
  ["start", { href: "/guide?q=one#details" }],
  ["help", { href: "https://example.org/guide", newTab: true }],
]);

<SchemaStage document={document} links={links} onEvent={handleEvent} />;
```

Keep the map under host control and limit it to destinations allowed for the current view. Links open in the current tab by default. Set `newTab: true` only for HTTPS destinations. The renderer sets `target="_blank"` and [`rel="noopener noreferrer"`](https://html.spec.whatwg.org/multipage/links.html#link-type-noreferrer).

Use an absolute HTTPS URL or a root path starting with a single slash. HTTP works only on the same HTTP origin, including the port. Root paths resolve against the page origin even when a `<base>` points elsewhere. During server rendering and [initial hydration](https://react.dev/reference/react/useSyncExternalStore#adding-support-for-server-rendering), only absolute HTTPS links are active. Local links become active once the browser supplies its origin.

Exclude credentials, whitespace, control characters and backslashes. The renderer looks up each visible link on every render. Missing or invalid entries leave only the label. [Render again](https://react.dev/reference/react-dom/client/createRoot#updating-a-root-component) with the updated map to change or revoke access. The destination server still needs to authorize requests.

### Put a link in a heading

When the document has exactly one top-level `link`, pass `inline` to render a `span` that inherits the heading's typography. The document supplies the label and destination ID. Choose the heading level in the surrounding page.

```tsx
<h2>
  <SchemaStage inline document={document} links={links} onEvent={handleEvent} />
</h2>
```

[Native headings](https://html.spec.whatwg.org/multipage/sections.html#the-h1,-h2,-h3,-h4,-h5,-and-h6-elements) require phrasing content. Inline mode rejects groups, mixed layouts and invalid documents with a plain error message. An unapproved destination still renders as plain text. Omit `inline` for the default grid layout.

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
