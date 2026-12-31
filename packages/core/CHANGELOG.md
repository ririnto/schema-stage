# @schema-stage/core

## 0.24.0

### Minor Changes

- 91cd7cf: Preserve the language of host-formatted timestamps in table and data-grid cells without changing their recorded instant or the surrounding document language.

## 0.23.1

No changes in this release.

## 0.23.0

No changes in this release.

## 0.22.0

No changes in this release.

## 0.21.0

No changes in this release.

## 0.20.0

No changes in this release.

## 0.19.1

No changes in this release.

## 0.19.0

### Minor Changes

- 8fc41b0: Add opt-in accelerated planar scatter plots with shared Three.js camera controls, batched markers, and accessible native fallback.
- aad6f03: Expose exact civil-time parsing, explicit-offset conversion, fractional formatting, and local-time occurrence resolution for host-owned controls.

## 0.18.0

### Minor Changes

- aa65aed: Render explicit planar scatter observations with signed coordinates, host-controlled point selection, and an accessible coordinate table for overlapping points.
- 1939f16: Prepare a validated topology snapshot once and reuse it across semantic depth changes.

## 0.17.1

### Patch Changes

- 150b56b: Publish the previously reviewed 0.17.0 functionality for the first time after correcting the read-only release preflight for inactive npm staging history. The 0.17.0 tag did not publish any packages.

## 0.17.0

### Minor Changes

- cab45f0: Add a native heatmap with explicit measured, stale, missing, paused and error cells, bounded ranges and optional host-controlled selection.
- fc6e9cb: Add a host-controlled modal group variant using native dialog focus and dismissal semantics, with explicit close requests and an accessible title.
- 2de4ce5: Support host-controlled contextual nonmodal popover groups with native top-layer behavior, requested dismissal and accessible inline fallback.
- 36a5683: Add a native accessible progress component with a determinate percentage or indeterminate state and optional annotation.
- 07516b9: Provide renderer-neutral semantic topology projection and a keyboard-accessible trusted slot for directed connection evidence at explicit hierarchy levels.
- 12f279d: Add opt-in contiguous cell range selection to source data grids, with keyboard and pointer interaction across the displayed rows and columns.
- db82674: Support single-column grouping with typed row counts and numeric sums over filtered data-grid rows.
- f2b204e: Add a declarative row hierarchy to operational data grids with virtualized treegrid navigation, sibling sorting, and filtered ancestor paths.
- 9c5af6b: Allow a data-grid document to prioritize columns by ID and provide minimum widths without reordering row cells in the document.
- 3cf05ac: Add an opt-in data grid mode for declarative tables with a virtual row window, case-insensitive filtering, column visibility, and typed sorting. Row actions and display bindings use the existing Schema Stage contract.
- 3057681: Support optional flat source-grid row pagination with stable row identities, current-page range interaction, and absolute accessible row positions.
- 7d8c9a2: Add a read-only data grid pivot for typed row and column dimensions, filtered counts or sums, and totals.

## 0.16.0

No changes in this release.

## 0.15.0

### Patch Changes

- 672c3f2: Keep form submissions available when replacement text length constraints allow the same lengths.
- f1df0c3: Require review when a replacement changes a form or ancestor condition even if the form remains visible.

## 0.14.0

### Minor Changes

- 63fed0b: Let document groups use a native disclosure to hide secondary controls without resetting their state.

## 0.13.0

### Minor Changes

- f17f6e2: Add table link cells. Set `value` to the visible link text and `destination` to an ID in the host's link map.

## 0.12.0

### Minor Changes

- 23fdad1: Use a checkbox group to choose several values for one form field. Declare the allowed strings with `items.oneOf` and submit the selection as an array.
- 3dcf646: Add table time cells. Set `value` to the display text and `dateTime` to the HTML datetime attribute supplied by the host.

## 0.11.0

### Minor Changes

- 79da45b: Accept bounded allOf and anyOf length rules on plain string fields. Validate defaults and edits against the same rules and preserve drafts when the effective ranges stay the same.

  Plain string fields also accept examples. The renderer can show a placeholder or offer native suggestions without constraining submitted values.

- 89bd018: Add optional `pressed` state to standalone buttons and table row actions. The host supplies the value through replacement documents. The renderer exposes it with `aria-pressed` and preserves existing events and disabled behavior.
- e8a1349: Support JSON Schema patterns on text fields. Check initial values and form submissions against the same pattern.
- 111ec70: Add declarative host slots to place existing React widgets inside a document layout without making components, scripts, or props part of the JSON contract. An unregistered slot shows plain fallback text.
- a25d80c: Add table cell buttons that emit a `row` event with the table and row IDs. Use them to open a record from its identifier cell without adding an action column.

### Patch Changes

- 13b44bb: Correct the compact timeline description in the document schema. The viewer shows one row per series in document order.

## 0.10.0

### Minor Changes

- 54b73c2: Set previewWhilePinned to true on a timeline to inspect another reading and return to the pinned instant without sending an event.
- 2b82059: Set compact.showLatest to true to keep the latest readings visible while inspecting another time. Use an empty sparklines array for a shared time track without trends.
- 7415389: Set display on a numeric timeline sample to show precision or measurement limits while retaining the raw value for plotting.
- ab97a46: Set compact.sparklines on a timeline to compare readings on a shared time axis. List the series IDs that should show a trend alongside their values.

## 0.9.0

### Minor Changes

- de3adfe: Set `breakBefore: true` on a measured timeline sample to resume a line after a pause. Both endpoints stay selectable and other series continue independently.
- 54c29e9: Compare time series on one shared timeline. Pin an instant to read values together. Missing samples leave gaps and measured zeros stay visible.
- 6c7f8d2: Display a timeline from its first timestamp. Select a reading without drawing a trend or inventing an earlier point.

## 0.8.1

### Patch Changes

- f828ff3: Release the coordinated package updates after the unpublished 0.8.0 build failed viewer checks. The viewer now keeps the focused submit button visible when a request cannot be confirmed.

## 0.8.0

### Minor Changes

- 6c37c6e: Pass approved destinations in the `links` map to render native links. Use a root path for same-origin navigation or set `newTab: true` on an HTTPS destination to open a protected tab. Set `live.mode` to `polite` or `assertive` on a status and optionally supply a stable `live.name`.

## 0.7.0

### Minor Changes

- 85dd79e: Add optional `labelContext` to grid cells so repeated labels can have distinct accessible names without changing the visible grid.

## 0.6.0

### Minor Changes

- 903af6b: Mark one grid cell as current independently of selection. Set `current` to a positive ARIA token such as `"step"` or `"date"`. Omit it when no cell is current.

## 0.5.2

No changes in this release.

## 0.5.1

No changes in this release.
