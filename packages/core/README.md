# @schema-stage/core

Validate a schema-stage document and manage its form state without React.

```sh
pnpm add @schema-stage/core
```

```ts
import {
  createDraft,
  getFormState,
  parseStageDocument,
} from "@schema-stage/core";

export function initialForm(input: unknown, formId: string) {
  const document = parseStageDocument(input);
  return getFormState(createDraft(document), formId);
}
```

`parseStageDocument` throws a `TypeError` for an invalid document. Open the [document schema](https://github.com/ririnto/schema-stage/blob/main/packages/core/schema.json) or import `@schema-stage/core/schema.json` to validate a whole view. Use the parser for cross-field checks, including reference resolution, defaults, and declared events.

Validate the field schema inside a view against [meta-schema.json](https://github.com/ririnto/schema-stage/blob/main/packages/core/meta-schema.json), exported as `@schema-stage/core/meta-schema.json`. Its `$defs.Property.oneOf` lists the supported controls. The [controls example](https://github.com/ririnto/schema-stage/blob/main/examples/controls.json) shows each one.

Pass a new document to `reconcileDraft` to keep valid edits under the same document ID. Check the form's `changed` flag and optional `event` before dispatching a submission.

Only visible, enabled form fields accept edits. Use `updateDraft(draft, { reset: formId })` when the form declares a `reset` label. This restores the latest initial values and preserves any required review.

For hosts that prohibit code generation from strings, configure the shared Zod instance with [`z.config({ jitless: true })`](https://zod.dev/compile#content-security-policy) before loading the library. The library leaves global settings to the host.

## Upgrading from 0.1

Documents still use `"version": 1`. In 0.2, `StageProperty` and the properties of `StageDocument` distinguish text, date-time and choice controls. In TypeScript, check for `oneOf` and `format` before using `type` to read length or numeric bounds. A numeric choice field, for example, has `oneOf` and omits `minimum` and `maximum`.

```ts
import type { StageProperty } from "@schema-stage/core";

export function describeField(property: StageProperty) {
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
