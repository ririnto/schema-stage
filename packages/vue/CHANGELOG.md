# @schema-stage/vue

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

### Minor Changes

- 9cbbf9c: Add separately authorized CSV export for local grid views without changing XLSX defaults. CSV prefixes formula-like text with an apostrophe; use XLSX when exact spreadsheet cell types matter.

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
- f822d44: Let hosts authorize source grid column reordering by drag, keyboard, or the Columns controls and persist the accepted order by column ID.
- 3dafa94: Add host-controlled leading column pinning to source grids with keyboard and pointer controls.
- daad51d: Add mouse, touch, and keyboard column resizing to source data grids with host-controlled widths.
- f1d75bb: Allow hosts to authorize copying selected source grid ranges with localized clipboard feedback.
- 6f7d77a: Preview bounded host-authorized grid paste batches without changing source data before explicit application.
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

- 68ef378: Add a Vue 3 adapter over the native Schema Stage element with typed events, controlled drafts, timeline cursors and host slots.

### Patch Changes

- Updated dependencies [f459911]
- Updated dependencies [ad445eb]
  - @schema-stage/web@0.16.0
  - @schema-stage/core@0.16.0
