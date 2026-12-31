# @schema-stage/web

## 0.24.0

### Minor Changes

- 91cd7cf: Preserve the language of host-formatted timestamps in table and data-grid cells without changing their recorded instant or the surrounding document language.

### Patch Changes

- Updated dependencies [91cd7cf]
  - @schema-stage/core@0.24.0

## 0.23.1

### Patch Changes

- 2535aaa: Include the visible inspection action in connection table button names, so voice control and screen readers can identify the same action.
- @schema-stage/core@0.23.1

## 0.23.0

### Minor Changes

- 5b5c4b8: Fit SVG graphs to narrow panels and let hosts supply relation labels, control selection and use a compact graph with accessible tables.

### Patch Changes

- @schema-stage/core@0.23.0

## 0.22.0

### Minor Changes

- da69f06: Let hosts disable accelerated scatter rendering and switch mounted topology graphs between accelerated and software rendering without losing selection.

### Patch Changes

- @schema-stage/core@0.22.0

## 0.21.0

### Minor Changes

- 633259a: Allow trusted hosts to mount selection-specific inspection content beside topology evidence with cleanup and focus restoration.

### Patch Changes

- @schema-stage/core@0.21.0

## 0.20.0

### Minor Changes

- 86820d6: Add a host-controlled topology graph mount that updates authorized snapshots in place, preserves visible selection and detail depth, and clears evidence when a snapshot is unavailable.

### Patch Changes

- @schema-stage/core@0.20.0

## 0.19.1

### Patch Changes

- 41b13c8: Render numeric scatter axis midpoints aligned with the same projection used by observations. Keep exact axis endpoints and avoid duplicate tick labels in narrow numeric domains in both native and accelerated views.
- @schema-stage/core@0.19.1

## 0.19.0

### Minor Changes

- 8fc41b0: Add opt-in accelerated planar scatter plots with shared Three.js camera controls, batched markers, and accessible native fallback.
- efbc80f: Support bounded dense accelerated topology with clustered layout, selected-node focus, and accessible evidence when acceleration is unavailable.
- 03f7c20: Preserve precise fractional seconds in date-time display, editing and offset selection, with native calendar controls for ordinary timestamps.
- 9cbbf9c: Add separately authorized CSV export for local grid views without changing XLSX defaults. CSV prefixes formula-like text with an apostrophe; use XLSX when exact spreadsheet cell types matter.

### Patch Changes

- aad6f03: Expose exact civil-time parsing, explicit-offset conversion, fractional formatting, and local-time occurrence resolution for host-owned controls.
- Updated dependencies [8fc41b0]
- Updated dependencies [aad6f03]
  - @schema-stage/core@0.19.0

## 0.18.0

### Minor Changes

- 6526a5d: Add an opt-in Three.js orthographic topology view with accessible native fallback, shared geometry, selection, camera controls and a bounded drawing buffer.
- 0209afb: Add host-controlled grid density while preserving virtualized positions and cell selection.
- aa65aed: Render explicit planar scatter observations with signed coordinates, host-controlled point selection, and an accessible coordinate table for overlapping points.

### Patch Changes

- 1939f16: Prepare a validated topology snapshot once and reuse it across semantic depth changes.
- Updated dependencies [aa65aed]
- Updated dependencies [1939f16]
  - @schema-stage/core@0.18.0

## 0.17.1

### Patch Changes

- 150b56b: Publish the previously reviewed 0.17.0 functionality for the first time after correcting the read-only release preflight for inactive npm staging history. The 0.17.0 tag did not publish any packages.
- Updated dependencies [150b56b]
  - @schema-stage/core@0.17.1

## 0.17.0

### Minor Changes

- bb2b4c0: Support host-loaded paginated source blocks with exact version and request ownership, cancellation, validated complete rows, and explicit loading and retry states.
- f822d44: Let hosts authorize source grid column reordering by drag, keyboard, or the Columns controls and persist the accepted order by column ID.
- 3dafa94: Add host-controlled leading column pinning to source grids with keyboard and pointer controls.
- daad51d: Add mouse, touch, and keyboard column resizing to source data grids with host-controlled widths.
- f1d75bb: Allow hosts to authorize copying selected source grid ranges with localized clipboard feedback.
- 6f7d77a: Preview bounded host-authorized grid paste batches without changing source data before explicit application.
- cab45f0: Add a native heatmap with explicit measured, stale, missing, paused and error cells, bounded ranges and optional host-controlled selection.
- 89b88fa: Allow consumers to control flat source-grid search, sort, and column visibility using accepted view state and typed change requests.
- fc6e9cb: Add a host-controlled modal group variant using native dialog focus and dismissal semantics, with explicit close requests and an accessible title.
- 2de4ce5: Support host-controlled contextual nonmodal popover groups with native top-layer behavior, requested dismissal and accessible inline fallback.
- 1c13a9a: Add permission-scoped local flat-grid XLSX export of the full filtered and sorted view, preserving spreadsheet primitive types and literal text without exporting hidden columns or partial remote rows.
- 36a5683: Add a native accessible progress component with a determinate percentage or indeterminate state and optional annotation.
- 07516b9: Provide renderer-neutral semantic topology projection and a keyboard-accessible trusted slot for directed connection evidence at explicit hierarchy levels.
- 12f279d: Add opt-in contiguous cell range selection to source data grids, with keyboard and pointer interaction across the displayed rows and columns.
- db82674: Support single-column grouping with typed row counts and numeric sums over filtered data-grid rows.
- f2b204e: Add a declarative row hierarchy to operational data grids with virtualized treegrid navigation, sibling sorting, and filtered ancestor paths.
- 9c5af6b: Allow a data-grid document to prioritize columns by ID and provide minimum widths without reordering row cells in the document.
- 3cf05ac: Add an opt-in data grid mode for declarative tables with a virtual row window, case-insensitive filtering, column visibility, and typed sorting. Row actions and display bindings use the existing Schema Stage contract.
- 3057681: Support optional flat source-grid row pagination with stable row identities, current-page range interaction, and absolute accessible row positions.
- a896be1: Allow hosts to accept a timeline sample interval with native keyboard endpoint controls and elapsed-time range highlighting independent of the reading cursor.
- 9c66fd7: Add a bounded native directed topology graph with synchronized accessible evidence tables and shared hierarchy depth and connection selection.
- 7d8c9a2: Add a read-only data grid pivot for typed row and column dimensions, filtered counts or sums, and totals.

### Patch Changes

- Updated dependencies [cab45f0]
- Updated dependencies [fc6e9cb]
- Updated dependencies [2de4ce5]
- Updated dependencies [36a5683]
- Updated dependencies [07516b9]
- Updated dependencies [12f279d]
- Updated dependencies [db82674]
- Updated dependencies [f2b204e]
- Updated dependencies [9c5af6b]
- Updated dependencies [3cf05ac]
- Updated dependencies [3057681]
- Updated dependencies [7d8c9a2]
  - @schema-stage/core@0.17.0

## 0.16.0

### Minor Changes

- ad445eb: Render Schema Stage through the new native `<schema-stage>` element, including React usage. Continue importing `@schema-stage/react/style.css` in React or import `@schema-stage/web/style.css` directly for DOM consumers.

### Patch Changes

- f459911: Release mounted host slots when the Stage document ID changes so media players and widgets can clean up their resources.
- @schema-stage/core@0.16.0
