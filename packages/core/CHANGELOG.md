# @schema-stage/core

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
