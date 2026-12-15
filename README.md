# schema-stage

Render an interactive view from a JSON document. The backend supplies the layout, data, choices, conditions, and actions. The host handles events and decides what to display next.

| Package | What it provides |
| --- | --- |
| [`@schema-stage/core`](packages/core) | [Document schema](packages/core/schema.json), [field meta-schema](packages/core/meta-schema.json), validation, form state, and event types |
| [`@schema-stage/react`](packages/react) | One `SchemaStage` component and a scoped stylesheet for React 18.2 or 19 |
| [`schema-stage`](apps/cli) | Print the schemas or validate files and standard input without React |

## Run the standalone viewer

Serve [the viewer](apps/viewer) from a static directory. Supply a document at `./stage.json` and receive events at `./events`. The same build works under different paths. Open a local file to preview a document without sending its contents or events.

Run `pnpm install --frozen-lockfile` and `pnpm build`. Open `dist/preview.html` directly to [try the examples offline](apps/viewer/README.md#offline-preview), or run `pnpm viewer` to try the two [example mounts](apps/viewer/README.md#try-the-viewer).

## Install

In a React 18.2 or 19 project, install both libraries from npm. The CLI is optional and also works on its own.

```sh
pnpm add @schema-stage/core @schema-stage/react
pnpm add -D schema-stage
```

Use `pnpm add @schema-stage/core` alone for validation and form state without React.

The field meta-schema and both `schema` commands are available starting in 0.2.0. Upgrade the packages together. TypeScript hosts that inspect field constraints should follow the [0.2 migration example](packages/core/README.md#upgrading-from-01).

## Render a document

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

To observe edits before submission or clear a single field, use a [controlled draft](packages/react/README.md#control-a-draft) with version 0.5.0 or later of all three packages.

Read the [document and event reference](docs/contract.md) for supported nodes, field rules, and replacement semantics.

## Explore the supported JSON

See [links and status updates](docs/contract.md#links-and-status-updates) for host-approved navigation and opt-in announcements.

Open the [field meta-schema](packages/core/meta-schema.json) to see which JSON Schemas can go in `document.schema`. Open the [document schema](packages/core/schema.json) to see the layout nodes, data and event structure. The [controls example](examples/controls.json) shows the field types. The [schedule example](examples/schedule.json) shows local and UTC date-time editing, a disabled field and a reset button. To use these options, upgrade the parser, CLI and renderer together to 0.3.0 or later.

Open **Timeline** in the offline preview to compare [two weather series](examples/timeline.json). The [timeline contract](docs/contract.md#timelines) defines how to align readings by time, preserve gaps and report a pinned instant. Use matching builds of core, React and the CLI. Version 0.8.1 predates this node.

Use **Open file** with [compact.json](examples/compact.json) to inspect five readings at once. Four [sparklines](docs/contract.md#compact-timelines) follow the same instant as the rainfall value. This option requires matching builds newer than 0.9.0.

The [notes example](examples/notes.json) uses a multiline field and a required confirmation. To use these options, upgrade the parser, CLI and renderer together to 0.4.0 or later.

Both files are self-contained Draft 2020-12 JSON Schemas. To save a copy from a checkout, run `pnpm build` first.

```sh
node apps/cli/dist/index.js schema meta > fields.schema.json
node apps/cli/dist/index.js schema document > view.schema.json
```

See [schema discovery](docs/contract.md#schema-discovery) for package imports, installed CLI commands and the checks that require a complete document.

## Check documents

After installing the CLI, run `schema-stage check` with one or more files. Omit the path or supply `-` to read one document from standard input.

```sh
pnpm exec schema-stage check matrix.json filtered.json
pnpm exec schema-stage check < matrix.json
```

To use the built CLI directly in this checkout, run the following command.

```sh
node apps/cli/dist/index.js check examples/matrix.json examples/filtered.json
```

Success is silent. Invalid JSON, an unreadable input, or a contract mismatch produces a nonzero exit status. Diagnostics identify each failing input by position without printing paths or document values.

## Build and try the examples locally

Use Node.js 24.15 or newer and pnpm 12.29. Run these commands at the repository root.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm dev
```

The root `pnpm dev` command starts the private [demo workspace](apps/demo). Open the local address printed by Vite. The [matrix](examples/matrix.json) lets you select a cell or a chart peak. The [filtered view](examples/filtered.json) lets you change a category, search, limit rows, and inspect a result. Both documents use the same renderer. The [demo host](apps/demo/main.tsx) responds locally with synthetic data.

Run `pnpm --filter @schema-stage/demo preview` after `pnpm build` to serve the production build from `apps/demo/dist`. The browser tests use a separate development server for the demo and the form test page.

## Verify changes

```sh
pnpm build
pnpm check
pnpm exec playwright install chromium
pnpm test:browser
```

`pnpm check` validates pending changesets, runs `pnpm check:typecheck` without emitting files, checks formatting and lint with Ultracite, checks both generated schemas, and runs tests. The tests pack all three packages into `artifacts` and install those archives in a temporary consumer. Use `pnpm schema` to regenerate both schemas after changing the contract.

See [Contributing](CONTRIBUTING.md) for when and how to add a changeset.

Maintainers can follow the [release and recovery guide](docs/releases.md).
