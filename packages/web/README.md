# Native Schema Stage renderer

This private workspace is the first implementation slice in the [Web Components migration](https://github.com/ririnto/schema-stage/milestone/1). It handles presentation and navigation nodes while form, timeline and host-slot behavior are being migrated. The React package and standalone viewer still use the released renderer.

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
