# @schema-stage/web

## 0.16.0

### Minor Changes

- ad445eb: Render Schema Stage through the new native `<schema-stage>` element, including React usage. Continue importing `@schema-stage/react/style.css` in React or import `@schema-stage/web/style.css` directly for DOM consumers.

### Patch Changes

- f459911: Release mounted host slots when the Stage document ID changes so media players and widgets can clean up their resources.
- @schema-stage/core@0.16.0
