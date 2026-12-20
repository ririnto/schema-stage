# @schema-stage/core

Validate a schema-stage document and manage its form state without React.

```sh
pnpm add @schema-stage/core
```

## Inspect a form

Pass the ID of a form node to `getFormState`. An unknown form ID raises a `TypeError`.

```ts
import {
  createDraft,
  getFormState,
  parseStageDocument
} from "@schema-stage/core";

export function initialForm(input: unknown, formId: string) {
  const document = parseStageDocument(input);
  return getFormState(createDraft(document), formId);
}
```

When `changed` is true, the replacement form needs review. After the user accepts the changes, call `updateDraft(draft, { accept: formId })` and check the form again. Submit only when `getFormState` returns an `event`.

Use `reconcileDraft(draft, replacement)` to preserve compatible edits under the same document ID. Only visible, enabled form fields accept edits. If the form declares a `reset` label, `updateDraft(draft, { reset: formId })` restores the latest initial values while preserving any required review.

## Validate a document

Use [the field meta-schema](https://github.com/ririnto/schema-stage/blob/main/packages/core/meta-schema.json) for `document.schema` and [the document schema](https://github.com/ririnto/schema-stage/blob/main/packages/core/schema.json) for the whole view. Import them as `@schema-stage/core/meta-schema.json` and `@schema-stage/core/schema.json`. The [controls example](https://github.com/ririnto/schema-stage/blob/main/examples/controls.json) illustrates the field types in `$defs.Property.oneOf`.

Run `parseStageDocument(input)` to check references, defaults and declared events across the whole document. It returns a typed document or throws a `TypeError`.

For hosts that prohibit code generation from strings, configure the shared Zod instance with [`z.config({ jitless: true })`](https://zod.dev/compile#content-security-policy) before loading the library. The library leaves global settings to the host.

## Upgrading from 0.1

Documents still use `"version": 1`. In 0.2, `StageProperty` and the properties of `StageDocument` distinguish text, date-time and choice controls. In TypeScript, check for `oneOf` and `format` before using `type` to read length or numeric bounds. A numeric choice field, for example, has `oneOf` and omits `minimum` and `maximum`.

```ts
import type { StageProperty } from "@schema-stage/core";

export function describeField(property: StageProperty) {
  if (property.type === "array") {
    return property.items.oneOf.map((option) => option.title).join(", ");
  }
  if ("oneOf" in property) {
    return property.oneOf.map((option) => option.title).join(", ");
  }
  if ("format" in property) {
    return property.format;
  }
  if (property.type === "string") {
    return `Length from ${property.minLength ?? 0} to ${property.maxLength ?? "unlimited"}`;
  }
  if (property.type === "boolean") {
    return "Checkbox";
  }
  return `Range from ${property.minimum ?? "-∞"} to ${property.maximum ?? "∞"}`;
}
```

See the [document and event reference](https://github.com/ririnto/schema-stage/blob/main/docs/contract.md).
