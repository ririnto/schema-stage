# @schema-stage/react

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
