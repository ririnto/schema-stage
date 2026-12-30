# Schema Stage viewer

Use the [offline preview](#offline-preview) to inspect files without a server. To receive events and return new documents, [mount the static viewer](#mount-the-build) under one or more paths. Each host supplies the layout, choices, data and allowed actions. The viewer validates the document and renders it with [SchemaStage](../../packages/react). The server needs no viewer package.

Hosted views can [receive link bindings](#bind-links) from their server. Local files display link labels as plain text. Both modes honor [polite status updates and urgent alerts](../../docs/contract.md#links-and-status-updates).

Use the language selector to switch the viewer controls and renderer messages between English and Korean. The viewer remembers the selection within the current tab when session storage is available, including while navigating between hosted documents. A fresh tab uses the page's `lang` setting and defaults to English. Hosts supply translated document and file binding labels through the existing document and binding fields.

## Try the viewer

[Build the checkout](../../README.md#build-and-try-the-examples-locally), then run `pnpm viewer` from the repository root.

The [example server](../../scripts/viewer.ts) serves the same files at both addresses.

- At [the root](http://127.0.0.1:4174/), select a cell or chart peak to receive a new document with that reading.
- At [the nested mount](http://127.0.0.1:4174/notes/), edit the notes, confirm your review and choose **Save**.

The notes server validates the event and acknowledges it without storing the submission. Try **System**, **Light** and **Dark** at the root to change the appearance.

To skip the initial document request, [open the local preview](http://127.0.0.1:4174/#local). Choose [notes.json](../../examples/notes.json), edit the form and select **Save**. Inspect **Latest event** below the document. Files and events stay in the tab. The renderer saves only an explicit appearance choice.

Try [compact.json](../../examples/compact.json) to read four sparklines and rainfall together. Hover over any line, then click to pin that instant across all five readings.

**Open file** starts a fresh preview. **Return to host** discards the preview and requests the host document. Switching sources discards edits even if the documents have the same ID.

## Offline preview

After the [workspace build](../../README.md#build-and-try-the-examples-locally), copy only `dist/preview.html` and open it in a browser. The file contains the viewer, styles and three examples.

- In [**Matrix**](../../examples/matrix.json), select a cell or chart peak to inspect the event.
- In [**Notes**](../../examples/notes.json), edit the text, confirm the review and choose **Save**.
- In [**Timeline**](../../examples/timeline.json), pin 09:00 UTC to compare a temperature of 0 °C with a missing wind reading.

In **Timeline**, hover over 15:00 UTC to see the wind resume at 7 m/s after a pause. Compare 14:00 with 15:00 to see that temperature readings continue. Move away to return to the pin.

**Latest event** shows what a host would receive. The offline viewer never sends events or applies host responses. Its content security policy allows the bundled script by hash and inline styles for layout, and blocks network connections.

Choose **Open file** to inspect another Stage document. Picking a file or switching examples clears the previous draft and event, even if the new document is invalid.

## Mount the build

Build a pinned checkout with the [workspace's Node.js and pnpm versions](../../README.md#build-and-try-the-examples-locally).

```sh
pnpm install --frozen-lockfile
pnpm build
```

Copy the contents of `apps/viewer/dist/` to a directory on an HTTP server. The same built files can serve several mounts. Record the source commit alongside the files so you can rebuild them. The npm packages provide the CLI and libraries.

Serve `index.html` at the directory URL and keep the relative `assets/` paths intact. Redirect a bare directory name to its trailing-slash URL before serving the page. For example, a page at `/views/current/` reads `/views/current/stage.json` and posts to `/views/current/events`. No rebuild is needed when the mount or document changes.

To use the viewer as a hosted application, set the `data-host-only` attribute on the root in the served `index.html`.

```html
<div id="root" data-host-only></div>
```

Set the `<title>` in the served page's `<head>` to name the app in the tab and the viewer header.

```html
<title>Library Desk</title>
```

The hosted header uses **Schema Stage** when the title is blank or you serve the default title. The regular viewer and offline preview keep the **Schema Stage** header.

The attribute keeps document reload and request feedback visible. It removes the file picker and makes `#local` load the host document. A failed document reload pauses events until a reload succeeds.

Serve both endpoints on the same origin without redirects. The viewer sends same-origin credentials and bypasses the browser cache for these requests. Serve private responses with `Cache-Control: no-store`. The example uses a content security policy that allows same-origin scripts and inline styles for chart and grid sizing. The viewer enables Zod's jitless option at startup.

| Request | 200 with `Content-Type: application/json` | 204 without a body |
| --- | --- | --- |
| `GET ./stage.json` on startup or reload | A complete [Stage document](../../docs/contract.md) or [host response](#bind-links) | Show the empty view |
| `POST ./events` on a declared interaction | Replace the view with a complete Stage document or host response | Acknowledge the event and retain the current view |

The POST body is a single [StageEvent](../../packages/core/src/contract.ts) encoded as JSON. For example, selecting a matrix cell sends the following object.

```json
{ "type": "select", "event": "select-cell", "source": "readings", "cell": "B1" }
```

The server must authenticate the caller, check the request origin and content type, and authorize the exact event, source and values against current server state. Treat every request as untrusted. A document cannot supply request destinations, methods, headers, credentials or executable code.

While an event is pending, the viewer blocks other actions and disables **Reload document**. It never queues or retries an event automatically.

The message **Could not confirm the result.** means the host may already have acted on the POST. The viewer keeps the draft available for inspection and pauses all host events. Choose **Reload document** to check the current state. Sending stays paused if the reload fails or returns an invalid document. A successful reload never resends the event. A 204 on reload clears the view.

Switching sources cancels the previous request in the browser and ignores late results. This cannot undo a server operation.

Keep the document ID stable to reconcile compatible edits. Changed fields can require review before submission. Use a new ID for a fresh draft. Include a `theme` node to offer explicit appearance choices.

### Bind links

Return a version 1 host response from either endpoint to bind document destination IDs to same-origin root paths. The host response uses `application/json`. Place the complete Stage document under `document` and the optional map under `links`. Each map key is a Stage destination ID, and each value is a string. An unsupported version, unknown response field, invalid map key or non-string value invalidates the response.

```json
{
  "version": 1,
  "document": {
    "version": 1,
    "id": "library",
    "events": [],
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "data": {},
    "layout": [
      {
        "type": "link",
        "id": "record",
        "label": "Open record",
        "destination": "detail"
      }
    ]
  },
  "links": { "detail": "/library/records/atlas/" }
}
```

The viewer turns valid bindings into native links. Use a path that starts with one slash. Supply the path query or fragment in the same string when needed. Unknown destinations and unsafe paths render as text. A replacement response replaces the entire map. A raw Stage document clears it. While a request is pending or has failed, the viewer withholds host links. A successful event acknowledgement with status 204 retains the current map. Local file preview accepts the Stage document itself.

Use native browser navigation for session entry and details with their own URLs. A detail URL may mount the same static viewer with its own endpoints, so browser Back returns to the previous URL. Event updates keep the current URL. Serve downloads at an approved URL with the intended content type and `Content-Disposition: attachment`.

## Authorize grid copy

Add `"clipboardTables": ["outbound"]` to a hosted response envelope to authorize copying a selected cell range from the listed source tables. A replacement response supplies its own list. The viewer withholds copy while host access is paused or expired. Local Stage JSON files cannot authorize copy.

## Enable grid column widths

Add `"resizableTables": ["outbound"]` to a hosted response envelope to enable column resizing on the listed source tables. The viewer applies preferences by document, table and column ID and retains them for the current tab when session storage is available. This preference stays in the viewer and does not send a record action to the host.

## Enable grid column reordering

Add `"reorderableTables": ["outbound"]` to a hosted response envelope to enable reordering in the Columns disclosure on the listed source tables. The viewer applies accepted column IDs in order and retains the preference for the current tab when session storage is available.

## Enable grid column pinning

Add `"pinnableTables": ["outbound"]` to a hosted response envelope to enable pin toggles on those source tables. The viewer retains accepted pins for the current tab when session storage is available.

### Restore focus on return

On a host-only page, map fragment names to approved destination IDs in the optional `returnFocus` field of the host response. For example, `"returnFocus": { "book": "detail" }` records `#book` on the current history entry when the user follows the `detail` link in the same tab. On return, the viewer focuses the matching link and removes the fragment. The detail page can also link directly to the list URL with `#book`.

Set `data-visit` on the host-only root to send its value as plain text to `POST ./leave` on page exit. Use a unique visit ID, not a credential. The notification can arrive late or not at all. Check the origin, session and active visit before clearing a draft. The viewer hides cached pages and reloads them on return.

### Bind file forms

Only host-only pages render file forms. Add a `slot` to the Stage document and bind its ID in `files` alongside `document` in the host response. The slot fallback appears without a binding. For example, this response field binds a file picker to the `notes` slot.

```json
{
  "files": {
    "notes": {
      "kind": "upload",
      "action": "/library/reserve",
      "label": "Choose notes",
      "maxBytes": 1048576,
      "choice": {
        "name": "shelf",
        "label": "Shelf",
        "options": [{ "value": "ref", "label": "Reference" }]
      },
      "submit": "Save notes",
      "failure": "Check the file size and try again."
    }
  }
}
```

Use HTTPS or loopback for the browser's SHA-256 calculation. Use same-origin root paths for `action` and every `Location`. Authenticate each request and check the origin, limits, contents and permissions on the server.

- `upload` sends JSON with the file `name`, `size`, lowercase hexadecimal `sha256` and the optional selected choice to `POST action`. Return `202` with `Location` and `Retry-After` in whole seconds for a status GET, then `201` with the destination for one `application/octet-stream` POST. Return `204` with the page location after completion or for an already completed upload. Reuse the same reservation for retries of the same selection.
- `digest` sends only `sha256` and the optional string fields in `values` as JSON to `POST action`. Supply `label`, `submit` and `failure` without `choice` or `maxBytes`. Return `204` with the page location.
- `download` uses only `action` and `submit` beside `kind`. Allow same-origin form submissions in the page policy and serve an attachment in response to the native POST.

### Authenticate the mount

Keep the session in a server-managed, HTTP-only cookie. Protect the viewer page, both endpoints, and link destinations on the server. When the browser navigates to a protected page, the server may redirect it to a same-origin sign-in page. When a document or event request loses access, return `401` or `403` from the endpoint. The viewer clears the current document, links, and unsaved edits on either status. The viewer treats redirects from the endpoints as request failures.

Use **Reload document** to request a fresh document. Use browser reload to enter a sign-in flow on the hosting page. The viewer never resends a pending or failed event on reload. Keep session tokens out of link paths, Stage documents, and events.

### Expire a displayed view

Set the optional `Schema-Stage-Expires-At` header on a `200` document response to expire the view when it is idle. Send the deadline as decimal Unix milliseconds between `0` and `9007199254740991`.

```http
Schema-Stage-Expires-At: 1798761600000
```

The viewer uses the browser clock. It clears the view at the deadline and checks the deadline when the browser resumes the page. It makes no background requests to check expiry. A malformed or elapsed deadline clears the view.

A replacement document sets its own deadline. Omit the header on a new document to give that view no client deadline. A `204` event acknowledgement keeps the current view and its deadline. When a view expires during an event request, the result remains unknown until you check the current state. The server must still enforce session expiry and authorize each request.
