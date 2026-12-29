# Native Schema Stage renderer

This private workspace is the first implementation slice in the [Web Components migration](https://github.com/ririnto/schema-stage/milestone/1). It handles presentation and navigation nodes and forms while timeline and host-slot behavior are being migrated. The React package and standalone viewer still use the released renderer.

Register the element before mounting it, then assign the parsed JSON value to its `document` property. To set several inputs at once, assign `options` with the document, locale, message overrides, inline mode or host-approved links. The browser also accepts `locale` and `inline` attributes. Assign a replacement document when data changes.

```ts
import { defineSchemaStage } from "@schema-stage/web";

defineSchemaStage();

const stage = document.createElement("schema-stage");
stage.document = stageDocument;
stage.addEventListener("stage-event", ({ detail }) => handleStageEvent(detail));
document.body.append(stage);
```

The element emits a bubbling, composed `stage-event` whose `detail` is the core `StageEvent`. Invalid documents render an inert message. The current implementation uses the existing stage stylesheet during development and renders into light DOM so host selectors, native link click targets and phrasing content in inline mode remain available to consumers.

## Handle form submissions

Register asynchronous work in the synchronous event listener. The form stays busy until every registered promise settles. A rejection shows the localized submission error and allows retry.

```ts
stage.addEventListener("stage-event", (event) => {
  if (event.detail.type === "submit") {
    event.waitUntil(save(event.detail.values));
  }
});
```

Listen for `stage-draft-change` to observe edits and resets. By default the element owns its draft. For a controlled draft, include `draft` in `options` and assign the event's `detail` as the new draft.
