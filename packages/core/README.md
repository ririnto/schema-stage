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

See the [document and event reference](https://github.com/ririnto/schema-stage/blob/main/docs/contract.md).
