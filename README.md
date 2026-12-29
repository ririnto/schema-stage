# schema-stage

Render an interactive view from a JSON document. The backend supplies the layout, data, choices, conditions, and actions. The host handles events and decides what to display next.

| Package | What it provides |
| --- | --- |
| [`@schema-stage/core`](packages/core) | [Document schema](packages/core/schema.json), [field meta-schema](packages/core/meta-schema.json), validation, form state, and event types |
| [`@schema-stage/web`](packages/web) | Native `<schema-stage>` renderer and scoped stylesheet |
| [`@schema-stage/react`](packages/react) | React adapter for the native renderer |
| [`@schema-stage/vue`](packages/vue) | Vue adapter for the native renderer |
| [`schema-stage`](apps/cli) | Print the schemas or validate files and standard input without React |

## Run the standalone viewer

[Build the checkout](#build-and-try-the-examples-locally) once, then choose how to open a document.

- Open `dist/preview.html` in a browser to [try the bundled examples offline](apps/viewer/README.md#offline-preview) or inspect a local file without sending events.
- Run `pnpm viewer` to [try two local mounts](apps/viewer/README.md#try-the-viewer) that respond to events.
- [Serve the static viewer](apps/viewer/README.md#mount-the-build) under any directory with `./stage.json` and `./events` on the same origin.

## Install

For React, install both libraries and check the [supported React versions](packages/react/README.md).

```sh
pnpm add @schema-stage/core @schema-stage/react
```

For Vue, install `@schema-stage/vue` and [mount the adapter](packages/vue). For a browser app without a framework, install `@schema-stage/web` and [register the element](packages/web). For validation and form state without a renderer, run `pnpm add @schema-stage/core`. For command-line checks, install the [standalone CLI](apps/cli) with `pnpm add -D schema-stage`.

Upgrade the packages together so the parser, CLI and renderer recognize the same documents. If you inspect field constraints in TypeScript, see [how to migrate from 0.1](packages/core/README.md#upgrading-from-01).

## Render a document

Pass the parsed JSON value to `SchemaStage`. The host can narrow each event by its type, source, and declared ID.

```tsx
import type { StageEvent } from "@schema-stage/core";
import { SchemaStage } from "@schema-stage/react";

import "@schema-stage/react/style.css";

export function MatrixView({
  document,
  select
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

To observe edits before submission or clear a single field, use a [controlled draft](packages/react/README.md#control-a-draft) with version 0.5.0 or later of the original packages.

Read the [document and event reference](docs/contract.md) for supported nodes, field rules, and replacement semantics.

## Explore the supported JSON

Use **Open file** in the viewer to try an example or inspect its JSON below.

- [Controls](examples/controls.json) shows scalar field types.
- [Calendar filters](examples/choices.json) shows how to submit multiple choices from a checkbox group.
- [Schedule](examples/schedule.json) compares local and UTC date-time editing and includes a disabled field and a reset button (0.3.0 or later).
- [Notes](examples/notes.json) combines multiline text and a required confirmation (0.4.0 or later).
- [Steps](examples/steps.json) distinguishes the current step from the selected one.
- [Timeline](examples/timeline.json) shows a measured zero, a missing sample and a pause on a [shared time axis](docs/contract.md#timelines).
- [Compact](examples/compact.json) compares four [sparklines](docs/contract.md#compact-timelines) and a rainfall value at the same instant.

Timelines require 0.9.0 or later. Use 0.10.0 or later for the current weather examples, which use pinned previews. For host-approved navigation and announcements, see [links and status updates](docs/contract.md#links-and-status-updates).

See [schema discovery](docs/contract.md#schema-discovery) for the two Draft 2020-12 schemas, available since 0.2.0. After building the checkout, save the field and document schemas with the local CLI.

```sh
node apps/cli/dist/index.js schema meta > fields.schema.json
node apps/cli/dist/index.js schema document > view.schema.json
```

## Check documents

Use the [installed CLI](apps/cli/README.md) for your own files or standard input. From a built checkout, check the bundled examples with this command.

```sh
node apps/cli/dist/index.js check examples/matrix.json examples/filtered.json
```

Success is silent. If a check fails, use the input number to locate the file without exposing its path or contents in logs.

## Build and try the examples locally

Use Node.js 24.15 or later in the 24.x line, or Node.js 26 or later. Build from the repository root with the pnpm version in [`package.json`](package.json).

```sh
pnpm install --frozen-lockfile
pnpm build
```

Run `pnpm dev` to start the private [demo workspace](apps/demo). Open the local address printed by Vite. The [matrix](examples/matrix.json) lets you select a cell or a chart peak. The [filtered view](examples/filtered.json) lets you change a category, search, limit rows, and inspect a result. Both documents use the same renderer. The [demo host](apps/demo/main.tsx) responds locally with synthetic data.

Run `pnpm --filter @schema-stage/demo preview` after `pnpm build` to serve the production build from `apps/demo/dist`.

The demo handles its examples in the browser. A production browser test loads the build under a nested path and submits a form. See [Prepare a static deployment](#prepare-a-static-deployment) for hosting.

## Browse the component catalog

After building the checkout, run `pnpm --filter @schema-stage/catalog dev` to browse the native components. Open a specimen and switch variants to see how it responds. Open **Stage document** to inspect its JSON, and check **Last Stage event** after an interaction. Open [Spatial points](packages/spatial) to load the optional 3D specimen.

## Prepare a static deployment

After the pull request checks pass, download `schema-stage-demo` or `schema-stage-catalog` from the **Check** run. Use the run for the reviewed merge tree. Each archive contains the contents of its production output directory. For a local build, use `apps/demo/dist` or `apps/catalog/dist`.

Extract the selected archive into a static host directory. Serve its `index.html` at the directory URL with a trailing slash. Keep `assets/` alongside it so relative asset URLs resolve. The catalog uses URL fragments for specimens, so the same static entrypoint serves each specimen.

## Check changes

```sh
pnpm build
pnpm exec playwright install chromium
pnpm check
```

Build first so the tests can pack the public packages into `artifacts/` and install them in a temporary consumer. If a contract change leaves the schemas out of date, run `pnpm schema` and review both generated files. To isolate a failure, run the corresponding [`check:*` script](package.json), such as `pnpm check:typecheck` for a check without file output.

See [Contributing](CONTRIBUTING.md) for when and how to add a changeset.

Maintainers can follow the [release and recovery guide](docs/releases.md).
