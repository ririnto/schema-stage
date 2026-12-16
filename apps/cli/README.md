# schema-stage

Check JSON documents and export both schemas without installing React. The CLI uses the same parser as `@schema-stage/core`.

```sh
pnpm add -D schema-stage
```

## Check documents

Supply one JSON document per file. Omit paths to read standard input or place `-` where that input belongs in the list.

```sh
pnpm exec schema-stage check matrix.json filtered.json
pnpm exec schema-stage check < matrix.json
pnpm exec schema-stage check matrix.json - < filtered.json
```

Success is silent. If a check fails, the CLI continues through the list and exits with status 1. For example, `Input 2: schema mismatch` means the second input contains valid JSON that fails the document contract. Check file access for `unreadable` and JSON syntax for `invalid JSON`. Diagnostics omit paths, field names and values.

## Export schemas

Use the meta-schema for `document.schema` and the document schema for the whole view. Each command writes one self-contained JSON file. Run `check` as well to catch unresolved references and other constraints across fields.

```sh
pnpm exec schema-stage schema meta > fields.schema.json
pnpm exec schema-stage schema document > view.schema.json
```

See the [document reference](https://github.com/ririnto/schema-stage/blob/main/docs/contract.md) and [example documents](https://github.com/ririnto/schema-stage/tree/main/examples).
