# @schema-stage/react

Render a schema-stage document with React 18.2 or 19. Import the stylesheet once in the host.

```sh
pnpm add @schema-stage/core @schema-stage/react
```

```tsx
import { SchemaStage, type SchemaStageProps } from "@schema-stage/react";

import "@schema-stage/react/style.css";

export function View({ document, onEvent }: SchemaStageProps) {
  return <SchemaStage document={document} onEvent={onEvent} />;
}
```

The renderer validates the document and shows an alert if validation fails. Handle the typed `StageEvent` union from `@schema-stage/core` in the host. The host owns authorization, transport, and state outside the view.

See the [matrix](https://github.com/ririnto/schema-stage/blob/main/examples/matrix.json), [filtered view](https://github.com/ririnto/schema-stage/blob/main/examples/filtered.json), and [contract](https://github.com/ririnto/schema-stage/blob/main/docs/contract.md).
