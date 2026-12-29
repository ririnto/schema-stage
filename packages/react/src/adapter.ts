import type { StageDraft, StageEvent } from "@schema-stage/core";
import { defineSchemaStage } from "@schema-stage/web";
import type {
  SchemaStageElement,
  SchemaStageOptions,
  StageSlotMount,
  TimelineCursor
} from "@schema-stage/web";
import {
  createElement,
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from "react";
import type { ReactElement } from "react";
import { createPortal, flushSync } from "react-dom";

export type { SchemaStageMessages, TimelineCursor } from "@schema-stage/web";

export type SchemaStageProps = Omit<
  SchemaStageOptions,
  "draft" | "slots" | "timeline"
> & {
  timeline?: NonNullable<SchemaStageOptions["timeline"]> & {
    onChange: (timelineId: string, cursor: TimelineCursor) => void;
  };
  slots?: {
    documentId: string;
    content: ReadonlyMap<string, ReactElement>;
  };
  onEvent:
    | ((event: StageEvent) => void)
    | ((event: StageEvent) => Promise<void>);
} & (
    | { draft: StageDraft; onDraftChange: (draft: StageDraft) => void }
    | { draft?: never; onDraftChange?: never }
  );

interface MountedSlot {
  id: string;
  documentId: string;
  container: HTMLElement;
}

const useDomEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export const createAdapter = (
  prerender?: (options: SchemaStageOptions, prefix: string) => string
) =>
  function SchemaStage(props: SchemaStageProps) {
    const element = useRef<SchemaStageElement>(null);
    const registrations = useRef(new Map<string, StageSlotMount>());
    const [mounted, setMounted] = useState<ReadonlyMap<string, MountedSlot>>(
      () => new Map()
    );
    const prefix = useId();
    const { onEvent, onDraftChange, slots, timeline, ...options } = props;

    useDomEffect(() => {
      defineSchemaStage();
      const stage = element.current;
      if (!stage) {
        return undefined;
      }

      const controller = new AbortController();
      const { signal } = controller;
      stage.addEventListener(
        "stage-event",
        (event) => {
          if (event.target === stage) {
            const handle = async () => {
              await onEvent(event.detail);
            };
            event.waitUntil(handle());
          }
        },
        { signal }
      );
      stage.addEventListener(
        "stage-draft-change",
        (event) => {
          if (event.target === stage && onDraftChange) {
            flushSync(() => {
              onDraftChange(event.detail);
            });
          }
        },
        { signal }
      );
      stage.addEventListener(
        "stage-timeline-change",
        (event) => {
          if (event.target === stage && timeline) {
            flushSync(() => {
              timeline.onChange(event.detail.timelineId, event.detail.cursor);
            });
          }
        },
        { signal }
      );

      return () => {
        controller.abort();
      };
    }, [onEvent, onDraftChange, timeline]);

    useDomEffect(() => {
      const stage = element.current;
      if (!stage) {
        return;
      }
      const next = new Map<string, StageSlotMount>();
      const content = new Map<string, StageSlotMount>();
      if (slots) {
        const { documentId } = slots;
        for (const id of slots.content.keys()) {
          const key = JSON.stringify([documentId, id]);
          const mount =
            registrations.current.get(key) ??
            ((container: HTMLElement) => {
              setMounted((current) =>
                new Map(current).set(key, { id, documentId, container })
              );
              return () => {
                setMounted((current) => {
                  if (current.get(key)?.container !== container) {
                    return current;
                  }
                  const remaining = new Map(current);
                  remaining.delete(key);
                  return remaining;
                });
              };
            });
          next.set(key, mount);
          content.set(id, mount);
        }
      }
      registrations.current = next;
      const controlled =
        props.draft !== undefined || onDraftChange !== undefined;
      stage.options = {
        ...options,
        document:
          controlled &&
          (props.draft === undefined ||
            Object.is(props.draft, null) ||
            typeof onDraftChange !== "function")
            ? undefined
            : options.document,
        timeline,
        slots: slots ? { documentId: slots.documentId, content } : undefined
      };
    });

    const html =
      typeof window === "undefined"
        ? prerender?.({ ...options, timeline }, prefix)
        : undefined;
    const portals = [...mounted].flatMap(
      ([key, { id, documentId, container }]) => {
        const content =
          slots?.documentId === documentId ? slots.content.get(id) : undefined;
        return content ? [createPortal(content, container, key)] : [];
      }
    );
    return createElement(
      Fragment,
      null,
      createElement("schema-stage", {
        ref: element,
        suppressHydrationWarning: true,
        "data-stage-prerendered": html === undefined ? undefined : "",
        dangerouslySetInnerHTML: { __html: html ?? "" }
      }),
      ...portals
    );
  };
