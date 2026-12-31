import type { StageDraft } from "@schema-stage/core";
import { defineSchemaStage } from "@schema-stage/web";
import type {
  SchemaStageElement,
  SchemaStageMessages,
  SchemaStageOptions,
  StageInteractionEvent,
  StageLinks,
  StageSlotMount,
  TimelineChange
} from "@schema-stage/web";
import {
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  onUpdated,
  shallowRef,
  Teleport
} from "vue";
import type { PropType } from "vue";

export type {
  SchemaStageMessages,
  StageInteractionEvent,
  TimelineChange,
  TimelineCursor
} from "@schema-stage/web";

interface MountedSlot {
  name: string;
  documentId: string;
  container: HTMLElement;
}

export const SchemaStage = defineComponent({
  name: "SchemaStage",
  props: {
    document: { type: null as PropType<unknown> | null, required: true },
    locale: String,
    inline: Boolean,
    hardwareAcceleration: { type: Boolean, default: undefined },
    messages: Object as PropType<Partial<SchemaStageMessages>>,
    links: Object as PropType<StageLinks>,
    canCopyGridRange: {
      type: null as PropType<SchemaStageOptions["canCopyGridRange"]> | null
    },
    canExportGrid: {
      type: null as PropType<SchemaStageOptions["canExportGrid"]> | null
    },
    canExportGridCsv: {
      type: null as PropType<SchemaStageOptions["canExportGridCsv"]> | null
    },
    gridPaste: Object as PropType<SchemaStageOptions["gridPaste"]>,
    draft: Object as PropType<StageDraft>,
    columnSizing: Object as PropType<SchemaStageOptions["columnSizing"]>,
    columnPinning: Object as PropType<SchemaStageOptions["columnPinning"]>,
    columnOrdering: Object as PropType<SchemaStageOptions["columnOrdering"]>,
    gridView: Object as PropType<SchemaStageOptions["gridView"]>,
    gridBlocks: Object as PropType<SchemaStageOptions["gridBlocks"]>,
    timeline: Object as PropType<SchemaStageOptions["timeline"]>,
    timelineRange: Object as PropType<SchemaStageOptions["timelineRange"]>,
    slotDocumentId: String
  },
  emits: {
    stageEvent: (event: StageInteractionEvent) => event.type === "stage-event",
    draftChange: (draft: StageDraft) => draft.document.id.length > 0,
    timelineChange: ({ timelineId }: TimelineChange) => timelineId.length > 0
  },
  setup(props, { slots, emit }) {
    const element = shallowRef<SchemaStageElement>();
    const mounted = shallowRef<ReadonlyMap<string, MountedSlot>>(new Map());
    let registrations = new Map<string, StageSlotMount>();
    let controller: AbortController | undefined;
    const sync = () => {
      const stage = element.value;
      if (!stage) {
        return;
      }
      const {
        document,
        locale,
        inline,
        hardwareAcceleration,
        messages,
        links,
        canCopyGridRange,
        canExportGrid,
        canExportGridCsv,
        gridPaste,
        columnSizing,
        columnPinning,
        columnOrdering,
        gridView,
        gridBlocks,
        draft,
        timeline,
        timelineRange,
        slotDocumentId
      } = props;
      const next = new Map<string, StageSlotMount>();
      const content = new Map<string, StageSlotMount>();
      if (slotDocumentId !== undefined) {
        for (const name of Object.keys(slots)) {
          const key = JSON.stringify([slotDocumentId, name]);
          const mount =
            registrations.get(key) ??
            ((container: HTMLElement) => {
              mounted.value = new Map(mounted.value).set(key, {
                name,
                documentId: slotDocumentId,
                container
              });
              return () => {
                if (mounted.value.get(key)?.container === container) {
                  const remaining = new Map(mounted.value);
                  remaining.delete(key);
                  mounted.value = remaining;
                }
              };
            });
          next.set(key, mount);
          content.set(name, mount);
        }
      }
      registrations = next;
      stage.options = {
        document,
        locale,
        inline,
        hardwareAcceleration,
        messages,
        links,
        canCopyGridRange,
        canExportGrid,
        canExportGridCsv,
        gridPaste,
        columnSizing,
        columnPinning,
        columnOrdering,
        gridView,
        gridBlocks,
        draft,
        timeline,
        timelineRange,
        slots:
          slotDocumentId === undefined
            ? undefined
            : { documentId: slotDocumentId, content }
      };
    };

    onMounted(() => {
      defineSchemaStage();
      const stage = element.value;
      if (!stage) {
        return;
      }
      controller = new AbortController();
      const { signal } = controller;
      stage.addEventListener(
        "stage-event",
        (event) => {
          if (event.target === stage) {
            emit("stageEvent", event);
          }
        },
        { signal }
      );
      stage.addEventListener(
        "stage-draft-change",
        (event) => {
          if (event.target === stage) {
            emit("draftChange", event.detail);
          }
        },
        { signal }
      );
      stage.addEventListener(
        "stage-timeline-change",
        (event) => {
          if (event.target === stage) {
            emit("timelineChange", event.detail);
          }
        },
        { signal }
      );
      sync();
    });
    onUpdated(sync);
    onBeforeUnmount(() => {
      controller?.abort();
    });

    return () => [
      h("schema-stage", { ref: element }),
      ...[...mounted.value].flatMap(
        ([key, { name, documentId, container }]) => {
          const content =
            props.slotDocumentId === documentId ? slots[name]?.() : undefined;
          return content ? [h(Teleport, { key, to: container }, content)] : [];
        }
      )
    ];
  }
});
