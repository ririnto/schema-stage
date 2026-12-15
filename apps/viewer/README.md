# Schema Stage viewer

Deploy one static build for any number of Stage documents. Each host supplies the layout, choices, data and allowed actions. The viewer validates the document and renders it with [SchemaStage](../../packages/react). It has no package to install on the server.

The hosted and offline viewers have no destination map, so they display link labels as plain text. Both honor [polite status updates and urgent alerts](../../docs/contract.md#links-and-status-updates).

## Try the viewer

Use Node.js 24.15 or newer and pnpm 12.29. From the repository root, run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm viewer
```

The [example server](../../scripts/viewer.ts) serves the same files at both addresses.

- At [the root](http://127.0.0.1:4174/), select a cell or chart peak. The server returns a new document with the selected reading. Try the System, Light and Dark controls.
- At [the nested mount](http://127.0.0.1:4174/notes/), edit the notes, confirm your review and choose Save. The server validates the event and acknowledges it without storing the submission.

For a local preview, [start with the file picker](http://127.0.0.1:4174/#local) to skip the initial host request. Choose a document such as [notes.json](../../examples/notes.json). Interact with it and inspect **Latest event** below the controls. The viewer reads the file in the browser and displays the latest event as text. It never posts local events or saves form values. Only an explicit appearance choice can be saved by the renderer.

Try [compact.json](../../examples/compact.json) to read four sparklines and rainfall together. Hover over any line, then click to pin that instant across all five readings.

**Open file** starts a fresh preview. **Return to host** discards the preview and requests the host document. Switching sources discards edits even if the documents have the same ID.

## Offline preview

Run `pnpm build` from the repository root after installing dependencies. Copy just `dist/preview.html` and open it directly in a browser. The file includes the viewer, its styles and three examples. It needs no server or network connection.

- **Matrix** opens the [signal atlas](../../examples/matrix.json). Select a cell or chart peak to see the event below the document.
- **Notes** opens the [observation form](../../examples/notes.json). Edit the text, confirm the review and choose **Save** to inspect the submitted values.
- **Timeline** compares [synthetic weather readings](../../examples/timeline.json). Pin 09:00 UTC to see a temperature of 0 °C and a missing wind reading. Hover over 15:00 UTC to preview a different reading. Move away to return to 09:00 UTC. Compare 14:00 and 15:00 UTC. The wind sensor resumes at 7 m/s after a pause while temperature readings continue. The event below identifies the selected instant.
- **Open file** replaces the example with a Stage JSON document. Picking a file or switching examples clears the previous draft and event, even if the new document is invalid.

**Latest event** shows what a host would receive. The offline viewer never sends that event or applies a host response. Its content security policy allows only the bundled script by hash, permits inline styles for layout and blocks network connections. The hosted files remain separate in `apps/viewer/dist/`.

## Mount the build

Copy the contents of `apps/viewer/dist/` to a directory on an HTTP server. Serve `index.html` at the directory URL and keep the relative `assets/` paths intact. Redirect a bare directory name to its trailing-slash URL before serving the page. For example, a page at `/views/current/` reads `/views/current/stage.json` and posts to `/views/current/events`. No rebuild is needed when the mount or document changes.

Serve both endpoints on the same origin without redirects. The viewer sends same-origin credentials and bypasses the browser cache for these requests. Serve private responses with `Cache-Control: no-store`. The example uses a content security policy that allows same-origin scripts and inline styles for chart and grid sizing. The viewer enables Zod's jitless option at startup.

| Request | 200 with `Content-Type: application/json` | 204 without a body |
| --- | --- | --- |
| `GET ./stage.json` on startup or reload | A complete [Stage document](../../docs/contract.md) | Show the empty view |
| `POST ./events` on a declared interaction | Replace the view with a complete Stage document | Acknowledge the event and retain the current view |

The POST body is a single [StageEvent](../../packages/core/src/contract.ts) encoded as JSON. For example, selecting a matrix cell sends the following object.

```json
{ "type": "select", "event": "select-cell", "source": "readings", "cell": "B1" }
```

The server must authenticate the caller, check the request origin and content type, and authorize the exact event, source and values against current server state. Treat every request as untrusted. A document cannot supply request destinations, methods, headers, credentials or executable code.

While an event is pending, the viewer pauses other actions and reloads. It never queues or retries an event automatically. If a POST does not return a valid document or a 204 acknowledgement, the host may already have acted. The viewer keeps the draft available for inspection and pauses all host events. Choose **Reload document** to check the current state. Sending stays paused if the reload fails or returns an invalid document. A successful reload never resends the event. A 204 on reload clears the view.

Switching sources cancels the previous request in the browser and ignores late results. This cannot undo a server operation.

Keep the document ID stable to reconcile compatible edits. Changed fields can require review before submission. Use a new ID for a fresh draft. Include a `theme` node to offer explicit appearance choices.
