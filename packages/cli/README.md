# schema-stage

Check JSON documents with the same validator as `@schema-stage/core`. The command runs without React.

```sh
pnpm add -D schema-stage
```

```sh
pnpm exec schema-stage check matrix.json filtered.json
pnpm exec schema-stage check < matrix.json
pnpm exec schema-stage check matrix.json - < filtered.json
```

Each input contains one JSON document. The command reads standard input when you omit paths or supply `-`. Success is silent. A failure sets exit status 1 and identifies each failing input by position. Diagnostics omit paths, field names, and values.

See the [document reference](https://github.com/ririnto/schema-stage/blob/main/docs/contract.md) and [example documents](https://github.com/ririnto/schema-stage/tree/main/examples).
