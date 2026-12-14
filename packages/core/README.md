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

`parseStageDocument` throws a `TypeError` for an invalid document. The structural JSON Schema is available at `@schema-stage/core/schema.json`. Use the parser for cross-field checks, including reference resolution, defaults, and declared events.

Pass a new document to `reconcileDraft` to keep valid edits under the same document ID. Check the form's `changed` flag and optional `event` before dispatching a submission.

See the [document and event reference](https://github.com/ririnto/schema-stage/blob/main/docs/contract.md).
