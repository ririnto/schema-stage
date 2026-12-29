# @schema-stage/vue

Install the adapter in a Vue 3.5 or later application. It mounts the native Schema Stage element and uses the same document and style contract as a plain DOM consumer.

```vue
<script setup lang="ts">
import { SchemaStage } from "@schema-stage/vue";
import type { StageInteractionEvent } from "@schema-stage/vue";

import "@schema-stage/vue/style.css";

defineProps<{
  document: unknown;
  save: (event: StageInteractionEvent["detail"]) => Promise<void>;
}>();
</script>

<template>
  <SchemaStage
    :document="document"
    locale="ko"
    @stage-event="(event) => event.waitUntil(save(event.detail))"
  />
</template>
```

The adapter forwards `stage-event` with the core event in `detail`. Register a save promise during the event to keep the form busy. Use `draft` with `@draft-change` to control edits, and `timeline` with `@timeline-change` to control a selected instant.

For host content, pass `slot-document-id` and a named Vue slot matching the Stage slot's ID. The widget retains its state while the slot stays at the same placement in the same document. The adapter releases the widget when the Stage slot disappears or the adapter unmounts.
