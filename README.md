# schema-stage

Render an interactive view from a JSON document. The backend supplies the layout, data, choices, conditions, and actions. The host handles events and decides what to display next.

| Package | What it provides |
| --- | --- |
| [`@schema-stage/core`](packages/core) | The [Draft 2020-12 schema](packages/core/schema.json), runtime validation, form state, and event types |
| [`@schema-stage/react`](packages/react) | One `SchemaStage` component and a scoped stylesheet for React 18.2 or 19 |
| [`schema-stage`](packages/cli) | A command to validate JSON files and standard input without React |

## Try the examples

Use Node.js 24.15 or newer and pnpm 12.29. Run these commands at the repository root.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm dev
```

Open the local address printed by Vite. The [matrix](examples/matrix.json) lets you select a cell or a chart peak. The [filtered view](examples/filtered.json) lets you change a category, search, limit rows, and inspect a result. Both documents use the same renderer. The [demo host](demo/main.tsx) responds locally with synthetic data.

## Use the packages in a host

Build the workspace first. Pack all three packages with pnpm so it resolves workspace dependencies and catalog ranges.

```sh
pnpm --recursive pack --pack-destination artifacts
```

For a local install, copy the tarballs into an `artifacts` directory in the consuming project. If the host uses pnpm, add this override to its `pnpm-workspace.yaml`. It makes the renderer and CLI resolve the same local copy of core while the packages are unpublished.

```yaml
overrides:
  "@schema-stage/core": "file:./artifacts/schema-stage-core-0.1.0.tgz"
```

Install both libraries in a React project. Install the CLI separately if you want to check documents at the command line.

```sh
pnpm add ./artifacts/schema-stage-core-0.1.0.tgz ./artifacts/schema-stage-react-0.1.0.tgz
pnpm add -D ./artifacts/schema-stage-0.1.0.tgz
```

Pass the parsed JSON value to `SchemaStage`. The host can narrow each event by its type, source, and declared ID.

```tsx
import type { StageEvent } from "@schema-stage/core";
import { SchemaStage } from "@schema-stage/react";

import "@schema-stage/react/style.css";

export function MatrixView({
  document,
  select,
}: {
  document: unknown;
  select: (cell: string) => void;
}) {
  const handleEvent = (event: StageEvent) => {
    if (
      event.type === "select" &&
      event.source === "readings" &&
      event.event === "select-cell"
    ) {
      select(event.cell);
    }
  };

  return <SchemaStage document={document} onEvent={handleEvent} />;
}
```

The component validates each replacement document. Invalid input displays an inert alert. Use `parseStageDocument(input)` in the host to reject a document before rendering. Keep authentication, authorization, transport, and opaque state in the host.

Read the [document and event reference](docs/contract.md) for supported nodes, field rules, and replacement semantics.

## Check documents

After installing the CLI, run `schema-stage check` with one or more files. Omit the path or supply `-` to read one document from standard input.

```sh
pnpm exec schema-stage check matrix.json filtered.json
pnpm exec schema-stage check < matrix.json
```

To use the built CLI directly in this checkout, run the following command.

```sh
node packages/cli/dist/index.js check examples/matrix.json examples/filtered.json
```

Success is silent. Invalid JSON, an unreadable input, or a contract mismatch produces a nonzero exit status. Diagnostics identify each failing input by position without printing paths or document values.

## Verify changes

```sh
pnpm build
pnpm check
pnpm exec playwright install chromium
pnpm test:browser
```

`pnpm check` runs type checks without emitting files, checks formatting and lint with Ultracite, checks the generated schema, and runs tests. The tests pack and install the packages in a temporary consumer. Use `pnpm schema` to regenerate the schema after changing the contract.
