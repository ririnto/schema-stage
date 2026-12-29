# @schema-stage/react

Install both packages in a project with [React and React DOM 18.2 or later in the 18.x line, or 19](https://github.com/ririnto/schema-stage/blob/main/packages/react/package.json).

```sh
pnpm add @schema-stage/core @schema-stage/react
```

Import the stylesheet once in the host. Pass a parsed JSON value as `document` and handle each `StageEvent` from `@schema-stage/core` in `onEvent`.

```tsx
import { SchemaStage, type SchemaStageProps } from "@schema-stage/react";

import "@schema-stage/react/style.css";

export function View(props: SchemaStageProps) {
  return <SchemaStage {...props} />;
}
```

The adapter mounts the native `<schema-stage>` element. Select its descendants with existing Stage CSS classes and account for the custom-element boundary when using direct-child selectors.

The renderer validates the document and shows an alert if validation fails. The host owns authorization, transport, and state outside the view.

The [schedule form](https://github.com/ririnto/schema-stage/blob/main/examples/schedule.json) uses `timeZone: "local"` on a date-time binding. UTC remains the default. Use `submitDisabled` to block submission while allowing edits, or `disabled` to lock the whole form.

`onEvent` accepts synchronous handlers and handlers that return `Promise<void>`. Only form submissions await the result. Return the save promise to lock the form while saving. If the handler throws or the promise rejects during submission, the form shows an error and allows retry. Handle errors for other events in the host.

## Select a language

Pass `locale="ko"` (or a regional tag such as `"ko-KR"`) for Korean renderer messages, accessible instructions, and locale-aware numeric and timeline display. English is the default and the fallback for unsupported or malformed tags. The default display keeps its existing number and UTC time formats. Native form inputs retain their platform behavior and submit the same values in either language.

```tsx
<SchemaStage
  document={documents[language]}
  locale={language}
  messages={{ submissionFailed: translations[language].saveFailed }}
  onEvent={handleEvent}
/>
```

Update `locale` when the host changes languages. The optional `Partial<SchemaStageMessages>` overrides individual renderer messages, with the selected language filling the remaining entries. Use functions for messages that contain a count, unit, timestamp, or summary.

Provide translated document content through the existing titles, descriptions, labels, accessible names, and other display fields. Keep IDs, property references, event names, and submitted values the same across translations. For example, change a choice's `title` and keep its `const` value. A change to display labels alone preserves the draft. Any explicit date or reading display text supplied by the document is rendered as supplied.

## Approve links

Pass a `ReadonlyMap<string, { href: string; newTab?: boolean }>` as `links`. Each key matches a destination ID.

```tsx
const links = new Map([
  ["start", { href: "/guide?q=one#details" }],
  ["help", { href: "https://example.org/guide", newTab: true }]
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

## Mount host content

Use a [slot](../../docs/contract.md#host-slots) for an interactive widget the host already owns, such as a score viewer or media player. Pass elements by slot ID and scope them to a single document ID.

```tsx
<SchemaStage
  document={practiceDocument}
  slots={{
    documentId: practiceDocument.id,
    content: new Map([
      ["practice-score", <ScoreView />],
      ["practice-video", <VideoPlayer />]
    ])
  }}
  onEvent={handleEvent}
/>
```

Build the map in trusted host code. A document ID scopes registration but is not an authorization check. Do not register sensitive content for a view the host has not authorized. The host still owns widget labels, props, state, and events. A matching slot keeps mounted content when a replacement retains the same document ID and placement. A slot that is removed, hidden by a condition, or moved to a different parent unmounts its content. A different document ID cannot reuse the old registration.

## Control a timeline

In a [compact timeline](https://github.com/ririnto/schema-stage/blob/main/examples/compact.json), set [`compact.showLatest`](https://github.com/ririnto/schema-stage/blob/main/docs/contract.md#compare-with-the-latest-readings) to `true` to compare the latest readings with another instant. Full and compact plots share the same cursor and point events.

[Share state](https://react.dev/learn/sharing-state-between-components) between the plot and a sibling selector. This component expects the parsed [weather example](https://github.com/ririnto/schema-stage/blob/main/examples/timeline.json). Mount it with a new key when you switch to a different document or timeline.

```tsx
import type { StageDocument } from "@schema-stage/core";
import {
  SchemaStage,
  type SchemaStageProps,
  type TimelineCursor
} from "@schema-stage/react";
import { useState } from "react";

export function Weather({
  document,
  onEvent
}: {
  document: StageDocument;
  onEvent: SchemaStageProps["onEvent"];
}) {
  const [cursor, setCursor] = useState<TimelineCursor>(null);
  const node = document.layout[0];
  if (node?.type !== "timeline") {
    return null;
  }
  const current = node.points.find((point) => point.at === cursor?.at);

  return (
    <>
      <select
        aria-label="Time (UTC)"
        value={current?.at ?? ""}
        onChange={(event) => {
          const at = event.target.value;
          setCursor(at ? { at, pinned: true } : null);
        }}
      >
        <option value="">Latest</option>
        {node.points.map(({ id, at }) => (
          <option key={id}>{at}</option>
        ))}
      </select>
      <time>{current?.at ?? node.points.at(-1)?.at}</time>
      <SchemaStage
        document={document}
        timeline={{
          documentId: document.id,
          cursors: new Map([[node.id, cursor]]),
          onChange: (_, next) => setCursor(next)
        }}
        onEvent={onEvent}
      />
    </>
  );
}
```

Each map key controls one timeline in the matching document. Omit the prop or a key for local state. A mismatched document ID leaves all timelines local. For multiple timelines, keep a separate map in state for each document and update only the entry named by `onChange(timelineId, next)`.

Use `{ at, pinned: false }` to preview an exact UTC timestamp. Leaving a mouse preview, resetting or pressing Escape requests `null`, which shows the latest reading unpinned.

Use `{ at, pinned: true }` to pin an instant. Only explicit activation on the plot sends the declared `point` event, even for a repeat pin. Host changes and rendering call neither handler.

With `previewWhilePinned: true`, the plot keeps the preview local while the controlled cursor retains the pin. The preview calls neither `onChange` nor `onEvent`. Changing the pin or removing either instant dismisses the preview.

Pass changes back on the next render. An absent timestamp shows the latest reading unpinned. Drop removed instants from host state on refresh to prevent reselection if they return. [Reset host state](https://react.dev/learn/preserving-and-resetting-state) when switching documents or timelines.

## Control a draft

By default, the renderer owns form edits. To read edits before submission, pass both `draft` and `onDraftChange`. Store the next draft synchronously. For example, this host can clear the subject of the [notes form](https://github.com/ririnto/schema-stage/blob/main/examples/notes.json) without disturbing the notes.

```tsx
import {
  createDraft,
  parseStageDocument,
  updateDraft
} from "@schema-stage/core";
import { SchemaStage, type SchemaStageProps } from "@schema-stage/react";
import { useState } from "react";

export function Notes({
  initialDocument,
  onEvent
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

The initializer reads `initialDocument` only on mount. When a replacement arrives, parse it first and call `setDraft(current => reconcileDraft(current, replacement))` with `reconcileDraft` from `@schema-stage/core`. Keep any external edit controls in sync with the form's disabled and pending state.

See the [matrix](https://github.com/ririnto/schema-stage/blob/main/examples/matrix.json), [filtered view](https://github.com/ririnto/schema-stage/blob/main/examples/filtered.json), and [contract](https://github.com/ririnto/schema-stage/blob/main/docs/contract.md).
