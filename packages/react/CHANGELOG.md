# @schema-stage/react

## 0.24.0

### Patch Changes

- Updated dependencies [91cd7cf]
  - @schema-stage/core@0.24.0
  - @schema-stage/web@0.24.0

## 0.23.1

### Patch Changes

- Updated dependencies [2535aaa]
  - @schema-stage/web@0.23.1
  - @schema-stage/core@0.23.1

## 0.23.0

### Patch Changes

- Updated dependencies [5b5c4b8]
  - @schema-stage/web@0.23.0
  - @schema-stage/core@0.23.0

## 0.22.0

### Minor Changes

- da69f06: Let hosts disable accelerated scatter rendering and switch mounted topology graphs between accelerated and software rendering without losing selection.

### Patch Changes

- Updated dependencies [da69f06]
  - @schema-stage/web@0.22.0
  - @schema-stage/core@0.22.0

## 0.21.0

### Patch Changes

- Updated dependencies [633259a]
  - @schema-stage/web@0.21.0
  - @schema-stage/core@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [86820d6]
  - @schema-stage/web@0.20.0
  - @schema-stage/core@0.20.0

## 0.19.1

### Patch Changes

- Updated dependencies [41b13c8]
  - @schema-stage/web@0.19.1
  - @schema-stage/core@0.19.1

## 0.19.0

### Patch Changes

- Updated dependencies [8fc41b0]
- Updated dependencies [efbc80f]
- Updated dependencies [03f7c20]
- Updated dependencies [aad6f03]
- Updated dependencies [9cbbf9c]
  - @schema-stage/core@0.19.0
  - @schema-stage/web@0.19.0

## 0.18.0

### Patch Changes

- Updated dependencies [6526a5d]
- Updated dependencies [0209afb]
- Updated dependencies [aa65aed]
- Updated dependencies [1939f16]
  - @schema-stage/web@0.18.0
  - @schema-stage/core@0.18.0

## 0.17.1

### Patch Changes

- 150b56b: Publish the previously reviewed 0.17.0 functionality for the first time after correcting the read-only release preflight for inactive npm staging history. The 0.17.0 tag did not publish any packages.
- Updated dependencies [150b56b]
  - @schema-stage/core@0.17.1
  - @schema-stage/web@0.17.1

## 0.17.0

### Minor Changes

- bb2b4c0: Support host-loaded paginated source blocks with exact version and request ownership, cancellation, validated complete rows, and explicit loading and retry states.
- 89b88fa: Allow consumers to control flat source-grid search, sort, and column visibility using accepted view state and typed change requests.
- 1c13a9a: Add permission-scoped local flat-grid XLSX export of the full filtered and sorted view, preserving spreadsheet primitive types and literal text without exporting hidden columns or partial remote rows.
- a896be1: Allow hosts to accept a timeline sample interval with native keyboard endpoint controls and elapsed-time range highlighting independent of the reading cursor.

### Patch Changes

- Updated dependencies [bb2b4c0]
- Updated dependencies [f822d44]
- Updated dependencies [3dafa94]
- Updated dependencies [daad51d]
- Updated dependencies [f1d75bb]
- Updated dependencies [6f7d77a]
- Updated dependencies [cab45f0]
- Updated dependencies [89b88fa]
- Updated dependencies [fc6e9cb]
- Updated dependencies [2de4ce5]
- Updated dependencies [1c13a9a]
- Updated dependencies [36a5683]
- Updated dependencies [07516b9]
- Updated dependencies [12f279d]
- Updated dependencies [db82674]
- Updated dependencies [f2b204e]
- Updated dependencies [9c5af6b]
- Updated dependencies [3cf05ac]
- Updated dependencies [3057681]
- Updated dependencies [a896be1]
- Updated dependencies [9c66fd7]
- Updated dependencies [7d8c9a2]
  - @schema-stage/web@0.17.0
  - @schema-stage/core@0.17.0

## 0.16.0

### Minor Changes

- ad445eb: Render Schema Stage through the new native `<schema-stage>` element, including React usage. Continue importing `@schema-stage/react/style.css` in React or import `@schema-stage/web/style.css` directly for DOM consumers.

### Patch Changes

- Updated dependencies [f459911]
- Updated dependencies [ad445eb]
  - @schema-stage/web@0.16.0
  - @schema-stage/core@0.16.0

## 0.15.0

### Minor Changes

- d3cbbb0: Select English or Korean renderer messages and formatting with the optional `locale` prop, and customize individual messages with `messages`.

### Patch Changes

- db79ce7: Keep compact table labels visible without repeating column headers in the accessible names of their cells.
- Updated dependencies [672c3f2]
- Updated dependencies [f1df0c3]
  - @schema-stage/core@0.15.0

## 0.14.0

### Minor Changes

- 63fed0b: Let document groups use a native disclosure to hide secondary controls without resetting their state.

### Patch Changes

- 66fcc06: Keep data summaries readable at narrow widths and differentiate primary actions, row actions and input boundaries.
- Updated dependencies [63fed0b]
  - @schema-stage/core@0.14.0

## 0.13.0

### Minor Changes

- f17f6e2: Add table link cells. Set `value` to the visible link text and `destination` to an ID in the host's link map.

### Patch Changes

- Updated dependencies [f17f6e2]
  - @schema-stage/core@0.13.0

## 0.12.0

### Minor Changes

- 23fdad1: Use a checkbox group to choose several values for one form field. Declare the allowed strings with `items.oneOf` and submit the selection as an array.
- 3dcf646: Add table time cells. Set `value` to the display text and `dateTime` to the HTML datetime attribute supplied by the host.

### Patch Changes

- Updated dependencies [23fdad1]
- Updated dependencies [3dcf646]
  - @schema-stage/core@0.12.0

## 0.11.0

### Minor Changes

- 79da45b: Accept bounded allOf and anyOf length rules on plain string fields. Validate defaults and edits against the same rules and preserve drafts when the effective ranges stay the same.

  Plain string fields also accept examples. The renderer can show a placeholder or offer native suggestions without constraining submitted values.

- 89bd018: Add optional `pressed` state to standalone buttons and table row actions. The host supplies the value through replacement documents. The renderer exposes it with `aria-pressed` and preserves existing events and disabled behavior.
- 111ec70: Add declarative host slots to place existing React widgets inside a document layout without making components, scripts, or props part of the JSON contract. An unregistered slot shows plain fallback text.
- a25d80c: Add table cell buttons that emit a `row` event with the table and row IDs. Use them to open a record from its identifier cell without adding an action column.

### Patch Changes

- Updated dependencies [13b44bb]
- Updated dependencies [79da45b]
- Updated dependencies [89bd018]
- Updated dependencies [e8a1349]
- Updated dependencies [111ec70]
- Updated dependencies [a25d80c]
  - @schema-stage/core@0.11.0

## 0.10.0

### Minor Changes

- 54b73c2: Set previewWhilePinned to true on a timeline to inspect another reading and return to the pinned instant without sending an event.
- 2b82059: Set compact.showLatest to true to keep the latest readings visible while inspecting another time. Use an empty sparklines array for a shared time track without trends.
- 7415389: Set display on a numeric timeline sample to show precision or measurement limits while retaining the raw value for plotting.
- ab97a46: Set compact.sparklines on a timeline to compare readings on a shared time axis. List the series IDs that should show a trend alongside their values.

### Patch Changes

- 1ac014b: Report rejected event handlers through the browser error channel so they no longer cause unhandled promise rejections.
- 057a210: Align compact timelines by time, distinguish pinned readings from previews and make value-only rows explicit. Refresh the shared controls and charts in both themes.
- 778fe51: Keep words together and balance lines in compact timeline labels containing Hangul.
- Updated dependencies [54b73c2]
- Updated dependencies [2b82059]
- Updated dependencies [7415389]
- Updated dependencies [ab97a46]
  - @schema-stage/core@0.10.0

## 0.9.0

### Minor Changes

- de3adfe: Set `breakBefore: true` on a measured timeline sample to resume a line after a pause. Both endpoints stay selectable and other series continue independently.
- df414e9: Control timeline previews and pins from React with a document-scoped cursor map. Sibling controls can select a UTC instant or clear it without emitting a point event.
- 54c29e9: Compare time series on one shared timeline. Pin an instant to read values together. Missing samples leave gaps and measured zeros stay visible.
- 6c7f8d2: Display a timeline from its first timestamp. Select a reading without drawing a trend or inventing an earlier point.

### Patch Changes

- Updated dependencies [de3adfe]
- Updated dependencies [54c29e9]
- Updated dependencies [6c7f8d2]
  - @schema-stage/core@0.9.0

## 0.8.1

### Patch Changes

- f828ff3: Release the coordinated package updates after the unpublished 0.8.0 build failed viewer checks. The viewer now keeps the focused submit button visible when a request cannot be confirmed.
- Updated dependencies [f828ff3]
  - @schema-stage/core@0.8.1

## 0.8.0

### Minor Changes

- 6c37c6e: Pass approved destinations in the `links` map to render native links. Use a root path for same-origin navigation or set `newTab: true` on an HTTPS destination to open a protected tab. Set `live.mode` to `polite` or `assertive` on a status and optionally supply a stable `live.name`.
- 88fe3b7: Use the inline prop on SchemaStage to place a single link inside a native heading while inheriting its typography.

### Patch Changes

- Updated dependencies [6c37c6e]
  - @schema-stage/core@0.8.0

## 0.7.0

### Minor Changes

- 85dd79e: Add optional `labelContext` to grid cells so repeated labels can have distinct accessible names without changing the visible grid.

### Patch Changes

- Updated dependencies [85dd79e]
  - @schema-stage/core@0.7.0

## 0.6.0

### Minor Changes

- 903af6b: Mark one grid cell as current independently of selection. Set `current` to a positive ARIA token such as `"step"` or `"date"`. Omit it when no cell is current.

### Patch Changes

- e4e6560: Associate grid buttons with their column headers so screen readers can announce the column alongside the cell label and annotation.
- Updated dependencies [903af6b]
  - @schema-stage/core@0.6.0

## 0.5.2

### Patch Changes

- 62a576e: Align form labels and controls, give multiline fields and checkboxes their own rows, and keep submit and reset actions together.
- a83bb6f: Keep the required marker inside the label when the text wraps.
- @schema-stage/core@0.5.2

## 0.5.1

### Patch Changes

- b8f9775: Focus the first invalid field and bring it into view on submit. Clear validation errors after a successful submission so a fresh draft starts without errors.
- @schema-stage/core@0.5.1
