# @schema-stage/core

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
