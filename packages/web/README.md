# Native Schema Stage renderer

The native renderer, built on the shared Stage contract, supports presentation, navigation, forms, timelines, and host slots. Import `@schema-stage/web/style.css` in the host to apply the Stage styles.

Register the element before mounting it, then assign the parsed JSON value to its `document` property. To set several inputs at once, assign `options` with the document, locale, message overrides, inline mode or host-approved links. The browser also accepts `locale` and `inline` attributes. Assign a replacement document when data changes.

```ts
import { defineSchemaStage } from "@schema-stage/web";

defineSchemaStage();

const stage = document.createElement("schema-stage");
stage.document = stageDocument;
stage.addEventListener("stage-event", ({ detail }) => handleStageEvent(detail));
document.body.append(stage);
```

The element emits a bubbling, composed `stage-event` whose `detail` is the core `StageEvent`. Invalid documents render an inert message. The element renders in light DOM so host selectors and native link click targets can reach the rendered content. In inline mode it renders phrasing content inside the custom element.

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

## Control a timeline

Include the matching document ID and a cursor map in `options.timeline`. Use a `null` cursor for the latest unpinned reading. When the user changes a controlled cursor, the element emits `stage-timeline-change` with `{ timelineId, cursor }`. Assign the next cursor map to keep the view in sync. The existing Stage `point` event still fires only on explicit activation.

## Mount trusted host content

Supply `options.slots` with the matching document ID and a map of slot IDs to mount functions. Each function receives a container and can return cleanup work. The same slot placement retains its container across document updates. A removed or displaced slot invokes cleanup. A slot without a matching registration shows the document fallback.
