import { createDraft, reconcileDraft } from "@schema-stage/core";
import type {
  StageDocument,
  StageDraft,
  StageEvent,
  ThemeMode
} from "@schema-stage/core";
import { nothing, render } from "lit-html";
import type { RootPart } from "lit-html";

import { trackPinnedCellFocus } from "./cell-range.js";
import { DataGridState } from "./data-grid.js";
import { FormState } from "./form.js";
import type { GridBlockPolicy, GridBlockPolicyView } from "./grid-blocks.js";
import type {
  GridColumnOrdering,
  GridColumnOrderingView
} from "./grid-column-order.js";
import type { GridColumnPinning } from "./grid-column-pin.js";
import type {
  GridColumnSizing,
  GridColumnSizingView
} from "./grid-column-resize.js";
import type { GridPastePolicy, GridPasteView } from "./grid-paste.js";
import type { GridViewPolicy } from "./grid-view.js";
import { stageLocale } from "./locale.js";
import type { SchemaStageMessages } from "./locale.js";
import { createScatterPreview } from "./scatter-accelerated.js";
import type { ScatterPreview } from "./scatter-accelerated.js";
import type { StageSlotMount } from "./slot.js";
import { findTheme, preferenceKey, readPreference } from "./theme.js";
import type { TimelineRangePolicy } from "./timeline-range.js";
import { TimelineState } from "./timeline.js";
import {
  canRender,
  invalidTemplate,
  parse,
  resolveTheme,
  stageTemplate
} from "./view.js";
import type { View } from "./view.js";

export type {
  GridColumnPinChange,
  GridColumnPinning
} from "./grid-column-pin.js";
export type {
  GridDensity,
  GridViewChange,
  GridViewPolicy,
  GridViewState
} from "./grid-view.js";
export type {
  GridColumnOrdering,
  GridColumnOrderChange
} from "./grid-column-order.js";
export type {
  GridColumnResize,
  GridColumnSizing
} from "./grid-column-resize.js";
export type {
  GridPastePolicy,
  GridPasteBatch,
  GridPasteCell
} from "./grid-paste.js";
export type { StageSlotMount } from "./slot.js";
export type { SchemaStageMessages } from "./locale.js";

export type StageLinks = ReadonlyMap<
  string,
  { href: string; newTab?: boolean }
>;

export type TimelineCursor = { at: string; pinned: boolean } | null;

export interface TimelineChange {
  timelineId: string;
  cursor: TimelineCursor;
}

export interface SchemaStageOptions {
  document: unknown;
  locale?: string;
  messages?: Partial<SchemaStageMessages>;
  inline?: boolean;
  hardwareAcceleration?: boolean;
  links?: StageLinks;
  /** Authorize copying a range from a specific document and source table. */
  canCopyGridRange?: (documentId: string, tableId: string) => boolean;
  /** Authorize a complete local flat grid view to be exported as XLSX. */
  canExportGrid?: (documentId: string, tableId: string) => boolean;
  canExportGridCsv?: (documentId: string, tableId: string) => boolean;
  gridPaste?: GridPastePolicy;
  columnSizing?: GridColumnSizing;
  columnPinning?: GridColumnPinning;
  columnOrdering?: GridColumnOrdering;
  gridView?: GridViewPolicy;
  gridBlocks?: GridBlockPolicy;
  draft?: StageDraft;
  timelineRange?: TimelineRangePolicy;
  timeline?: {
    documentId: string;
    cursors: ReadonlyMap<string, TimelineCursor>;
  };
  slots?: {
    documentId: string;
    content: ReadonlyMap<string, StageSlotMount>;
  };
}

export interface SchemaStageElement extends HTMLElement {
  options: SchemaStageOptions;
  document: unknown;
}

export interface StageInteractionEvent extends CustomEvent<StageEvent> {
  waitUntil: (work: PromiseLike<unknown>) => void;
}

declare global {
  interface HTMLElementTagNameMap {
    "schema-stage": SchemaStageElement;
  }

  interface HTMLElementEventMap {
    "stage-event": StageInteractionEvent;
    "stage-draft-change": CustomEvent<StageDraft>;
    "stage-timeline-change": CustomEvent<TimelineChange>;
  }

  interface DocumentEventMap {
    "stage-event": StageInteractionEvent;
    "stage-draft-change": CustomEvent<StageDraft>;
    "stage-timeline-change": CustomEvent<TimelineChange>;
  }
}

const tag = "schema-stage";
let instance = 0;

const nextPrefix = () => {
  instance += 1;
  return `schema-stage-${instance}`;
};

const focusedWithin = (
  host: HTMLElement,
  active: Element | null,
  selector: string
) => (active && host.contains(active) ? active.closest(selector) : null);

const restoreChoiceFocus = (
  previous: Element | null,
  group: Element | null,
  root: Node
) => {
  if (previous?.isConnected !== false || group?.isConnected !== true) {
    return;
  }
  const { activeElement, body } = group.ownerDocument;
  if (
    activeElement === body ||
    (root instanceof ShadowRoot && root.activeElement === null)
  ) {
    (
      group.querySelector<HTMLInputElement>("input:enabled") ??
      group.querySelector("legend")
    )?.focus();
  }
};

const focusedDataGrid = (host: HTMLElement, active: Element | null) => {
  const region = focusedWithin(
    host,
    active,
    ".stage-data-viewport, .stage-pivot, .stage-data-copy, .stage-data-columns"
  );
  return region?.matches(".stage-data-copy, .stage-data-columns") === true
    ? region.closest(".stage-data-grid")
    : region;
};

const gridAncestorRecovery = (
  active: Element | null,
  viewport: Element | null,
  states: ReadonlyMap<string, DataGridState>
) => {
  const treeId =
    viewport instanceof HTMLElement ? viewport.dataset.treeId : undefined;
  const treeRow = active?.closest<HTMLElement>("[data-tree-row]")?.dataset.row;
  return treeId !== undefined && treeRow !== undefined
    ? states.get(treeId)?.tree.recovery(treeRow)
    : undefined;
};

const revealColumnControl = (target: HTMLElement) => {
  const list = target.closest<HTMLElement>(".stage-column-order-list");
  if (!list) {
    return;
  }
  const control = target.getBoundingClientRect();
  const top = list.getBoundingClientRect().top + list.clientTop;
  const bottom = top + list.clientHeight;
  if (control.top < top) {
    list.scrollTop += control.top - top;
  } else if (control.bottom > bottom) {
    list.scrollTop += control.bottom - bottom;
  }
};

const restoreGridFocus = (
  previous: Element | null,
  region: Element | null,
  root: Node,
  focusedSelector: string | undefined,
  recoverAncestor?: (viewport: HTMLElement) => void
) => {
  const viewport =
    region?.matches(".stage-data-viewport") === true
      ? region
      : region?.querySelector(".stage-data-viewport");
  if (
    !(previous instanceof HTMLElement) ||
    !(viewport instanceof HTMLElement) ||
    !viewport.isConnected
  ) {
    return;
  }
  const { activeElement, body } = viewport.ownerDocument;
  const current =
    root instanceof ShadowRoot ? root.activeElement : activeElement;
  const focusFellBack = (current ?? activeElement) === body;
  if (current !== previous && !focusFellBack) {
    return;
  }
  const focusModeChanged =
    focusedSelector !== undefined && !previous.matches(focusedSelector);
  const target =
    region?.contains(previous) === true &&
    !focusModeChanged &&
    !previous.matches(":disabled")
      ? previous
      : viewport;
  if (target !== current) {
    target.focus({ preventScroll: true });
  }
  if (target === viewport) {
    recoverAncestor?.(viewport);
  } else {
    revealColumnControl(target);
  }
};

export const defineSchemaStage = (): void => {
  if (typeof customElements === "undefined" || customElements.get(tag)) {
    return;
  }

  customElements.define(
    tag,
    class extends HTMLElement implements SchemaStageElement {
      static observedAttributes = ["locale", "inline"];

      #options: SchemaStageOptions = { document: undefined };
      #parsed: StageDocument | null = null;
      #draft?: StageDraft;
      #sourceDraft?: StageDraft;
      #viewDocumentId?: string;
      #dataGrids = new Map<string, DataGridState>();
      #forms = new Map<string, FormState>();
      #timelines = new Map<string, TimelineState>();
      #scatters = new Map<string, ScatterPreview>();
      #part?: RootPart;
      #catalog?: {
        language?: string;
        messages?: Partial<SchemaStageMessages>;
        locale: View["locale"];
      };
      readonly #prefix = nextPrefix();
      #lifecycle?: AbortController;
      #scheme?: MediaQueryList;
      #temporaryMode: ThemeMode | null = null;
      #queued = false;

      get options() {
        return this.#options;
      }

      set options(options: SchemaStageOptions) {
        if (this.#options.document !== options.document) {
          this.#parsed = parse(options.document);
        }
        this.#options = options;
        this.#requestRender();
      }

      get document() {
        return this.#options.document;
      }

      set document(document: unknown) {
        this.options = { ...this.#options, document };
      }

      connectedCallback() {
        const { document } = this;
        if (Object.hasOwn(this, "options")) {
          const { options } = this;
          Reflect.deleteProperty(this, "options");
          this.options = options;
        }
        if (Object.hasOwn(this, "document")) {
          Reflect.deleteProperty(this, "document");
          this.document = document;
        }

        this.#lifecycle?.abort();
        this.#lifecycle = new AbortController();
        const { signal } = this.#lifecycle;
        const window = this.ownerDocument.defaultView;
        this.#scheme = window?.matchMedia("(prefers-color-scheme: dark)");
        this.ownerDocument.addEventListener(
          "visibilitychange",
          this.#requestRender,
          { signal }
        );
        window?.addEventListener("storage", this.#requestRender, { signal });
        window?.addEventListener(preferenceKey, this.#requestRender, {
          signal
        });
        this.#scheme?.addEventListener("change", this.#requestRender, {
          signal
        });
        this.#requestRender();
      }

      disconnectedCallback() {
        this.#lifecycle?.abort();
        this.#lifecycle = undefined;
        this.#scheme = undefined;
        queueMicrotask(() => {
          if (!this.isConnected) {
            this.#disposeBlocks();
            this.#part?.setConnected(false);
          }
        });
      }

      attributeChangedCallback() {
        this.#requestRender();
      }

      readonly #requestRender = () => {
        if (this.isConnected && !this.#queued) {
          this.#queued = true;
          queueMicrotask(() => {
            this.#queued = false;
            if (this.isConnected) {
              this.#render();
            }
          });
        }
      };

      readonly #emit = async (detail: StageEvent) => {
        if (!this.isConnected) {
          return;
        }
        const work: PromiseLike<unknown>[] = [];
        let dispatching = true;
        const event = Object.assign(
          new CustomEvent("stage-event", {
            detail,
            bubbles: true,
            composed: true
          }),
          {
            waitUntil: (promise: PromiseLike<unknown>) => {
              if (!dispatching) {
                throw new DOMException(
                  "Register event work during dispatch.",
                  "InvalidStateError"
                );
              }
              work.push(promise);
            }
          }
        );
        this.dispatchEvent(event);
        dispatching = false;
        await Promise.all(work);
      };

      readonly #changeDraft = (draft: StageDraft) => {
        if (this.#options.draft === undefined) {
          this.#draft = draft;
        }
        this.dispatchEvent(
          new CustomEvent("stage-draft-change", {
            detail: draft,
            bubbles: true,
            composed: true
          })
        );
        this.#requestRender();
      };

      readonly #changeTimeline = (
        timelineId: string,
        cursor: TimelineCursor
      ) => {
        this.dispatchEvent(
          new CustomEvent("stage-timeline-change", {
            detail: { timelineId, cursor },
            bubbles: true,
            composed: true
          })
        );
      };

      #locale(language?: string, messages?: Partial<SchemaStageMessages>) {
        if (
          !this.#catalog ||
          this.#catalog.language !== language ||
          this.#catalog.messages !== messages
        ) {
          this.#catalog = {
            language,
            messages,
            locale: stageLocale(language, messages)
          };
        }
        return this.#catalog.locale;
      }

      #reconcileDraft(parsed: StageDocument) {
        const source = this.#options.draft;
        const previous = this.#sourceDraft === source ? this.#draft : source;
        this.#sourceDraft = source;
        this.#draft = previous
          ? reconcileDraft(previous, parsed)
          : createDraft(parsed);
        return this.#draft;
      }

      #disposeBlocks() {
        for (const state of this.#dataGrids.values()) {
          state.blocks.dispose();
        }
      }

      #gridBlocks(document: StageDocument): GridBlockPolicyView | undefined {
        const policy = this.#options.gridBlocks;
        if (policy?.documentId !== document.id) {
          return undefined;
        }
        return {
          ...policy,
          document,
          current: (tableId, source) =>
            this.isConnected &&
            this.#parsed === document &&
            this.#options.gridBlocks?.documentId === document.id &&
            this.#options.gridBlocks.tables.get(tableId) === source
        };
      }

      #timelineRange(document: StageDocument): TimelineRangePolicy | undefined {
        const policy = this.#options.timelineRange;
        if (policy?.documentId !== document.id) {
          return undefined;
        }
        return {
          ...policy,
          onChange: (change) => {
            if (
              this.isConnected &&
              this.#parsed === document &&
              this.#options.timelineRange === policy &&
              policy.ranges.has(change.timelineId)
            ) {
              policy.onChange(change);
            }
          }
        };
      }

      #gridView(document: StageDocument): GridViewPolicy | undefined {
        const policy = this.#options.gridView;
        if (policy?.documentId !== document.id) {
          return undefined;
        }
        return {
          ...policy,
          onChange: (change) => {
            if (
              this.isConnected &&
              this.#parsed === document &&
              this.#options.gridView === policy &&
              policy.tables.has(change.tableId)
            ) {
              policy.onChange(change);
            }
          }
        };
      }

      #gridColumnPinning(
        document: StageDocument
      ): GridColumnPinning | undefined {
        const policy = this.#options.columnPinning;
        if (policy?.documentId !== document.id) {
          return undefined;
        }
        return {
          ...policy,
          onChange: (change) => {
            if (
              this.isConnected &&
              this.#parsed === document &&
              this.#options.columnPinning === policy &&
              policy.tables.has(change.tableId)
            ) {
              policy.onChange(change);
            }
          }
        };
      }

      #gridColumnOrdering(
        document: StageDocument
      ): GridColumnOrderingView | undefined {
        const ordering = this.#options.columnOrdering;
        if (ordering?.documentId !== document.id) {
          return undefined;
        }
        return {
          ...ordering,
          document,
          policy: ordering,
          onChange: (change) => {
            if (
              this.isConnected &&
              this.#parsed === document &&
              this.#options.columnOrdering === ordering &&
              ordering.tables.has(change.tableId)
            ) {
              ordering.onChange(change);
            }
          }
        };
      }

      #gridColumnSizing(
        document: StageDocument
      ): GridColumnSizingView | undefined {
        const sizing = this.#options.columnSizing;
        if (sizing?.documentId !== document.id) {
          return undefined;
        }
        return {
          ...sizing,
          document,
          policy: sizing,
          onChange: (change: Parameters<GridColumnSizing["onChange"]>[0]) => {
            if (
              this.isConnected &&
              this.#parsed === document &&
              this.#options.columnSizing === sizing &&
              sizing.tables.has(change.tableId)
            ) {
              sizing.onChange(change);
            }
          }
        };
      }

      #gridActionPolicy(
        document: StageDocument,
        draft: StageDraft,
        action: "canCopyGridRange" | "canExportGrid" | "canExportGridCsv"
      ) {
        const options = this.#options;
        const isCurrent = () =>
          this.isConnected &&
          !this.#queued &&
          this.#options === options &&
          this.#parsed === document &&
          this.#draft === draft;
        return (tableId: string) => {
          try {
            return (
              isCurrent() &&
              options[action]?.(document.id, tableId) === true &&
              isCurrent()
            );
          } catch {
            return false;
          }
        };
      }

      #gridPaste(
        document: StageDocument,
        draft: StageDraft
      ): GridPasteView | undefined {
        const options = this.#options;
        const policy = options.gridPaste;
        if (policy?.documentId !== document.id) {
          return undefined;
        }
        return {
          document,
          draft,
          policy,
          current: () =>
            this.isConnected &&
            !this.#queued &&
            this.#options === options &&
            options.gridPaste === policy &&
            policy.documentId === document.id &&
            this.#parsed === document &&
            this.#draft === draft
        };
      }

      #renderDocument(
        parsed: StageDocument,
        lang: string | typeof nothing,
        inline: boolean,
        locale: View["locale"]
      ) {
        const mode =
          this.#temporaryMode ??
          readPreference(this.ownerDocument.defaultView) ??
          findTheme(parsed.layout)?.default ??
          "system";
        const theme = resolveTheme(mode, this.#scheme?.matches ?? false);
        const root = this.getRootNode();
        const active =
          root instanceof ShadowRoot
            ? root.activeElement
            : this.ownerDocument.activeElement;
        const focusedChoices = focusedWithin(
          this,
          active,
          ".stage-field[data-kind=array]"
        );
        const focusedGrid = focusedDataGrid(this, active);
        const revealPinnedFocus = trackPinnedCellFocus(active, root);
        const focusedSelector = [
          "td[data-range-column]",
          "tr[data-tree-row]"
        ].find((selector) => active?.matches(selector) === true);
        const recoverAncestor = gridAncestorRecovery(
          active,
          focusedGrid,
          this.#dataGrids
        );
        const { timeline, slots } = this.#options;
        const sameView = this.#viewDocumentId === parsed.id;
        const dataGrids = new Map<string, DataGridState>();
        const forms = new Map<string, FormState>();
        const timelines = new Map<string, TimelineState>();
        const scatters = new Map<string, ScatterPreview>();
        const draft = this.#reconcileDraft(parsed);
        const sourceDraft = this.#options.draft;
        const view: View = {
          active,
          current: () =>
            this.isConnected &&
            this.#parsed === parsed &&
            this.#draft === draft &&
            this.#options.draft === sourceDraft,
          draft,
          locale,
          links: this.#options.links,
          canCopyGridRange: this.#gridActionPolicy(
            parsed,
            draft,
            "canCopyGridRange"
          ),
          canExportGrid: this.#gridActionPolicy(parsed, draft, "canExportGrid"),
          canExportGridCsv: this.#gridActionPolicy(
            parsed,
            draft,
            "canExportGridCsv"
          ),
          gridPaste: this.#gridPaste(parsed, draft),
          columnSizing: this.#gridColumnSizing(parsed),
          columnPinning: this.#gridColumnPinning(parsed),
          columnOrdering: this.#gridColumnOrdering(parsed),
          gridView: this.#gridView(parsed),
          gridBlocks: this.#gridBlocks(parsed),
          origin: this.ownerDocument.location?.origin ?? "null",
          changeDraft: this.#changeDraft,
          emit: this.#emit,
          dataGridState: (id) => {
            const state =
              (sameView ? this.#dataGrids.get(id) : undefined) ??
              new DataGridState(this.#requestRender);
            dataGrids.set(id, state);
            return state;
          },
          formState: (id) => {
            const state =
              (sameView ? this.#forms.get(id) : undefined) ?? new FormState();
            forms.set(id, state);
            return state;
          },
          scatterState:
            this.#options.hardwareAcceleration === false
              ? undefined
              : (id) => {
                  const state =
                    (sameView ? this.#scatters.get(id) : undefined) ??
                    createScatterPreview();
                  scatters.set(id, state);
                  return state;
                },
          timelineState: (id) => {
            const state =
              (sameView ? this.#timelines.get(id) : undefined) ??
              new TimelineState();
            timelines.set(id, state);
            return state;
          },
          timeline: timeline?.documentId === parsed.id ? timeline : undefined,
          timelineRange: this.#timelineRange(parsed),
          slots: slots?.documentId === parsed.id ? slots : undefined,
          changeTimeline: this.#changeTimeline,
          refresh: this.#requestRender,
          prefix: this.#prefix,
          mode,
          changeMode: this.#changeMode
        };
        if (this.#viewDocumentId !== undefined && !sameView) {
          render(nothing, this);
        }
        this.#part = render(
          stageTemplate(parsed, view, lang, inline, theme),
          this
        );
        for (const [id, state] of this.#dataGrids) {
          if (dataGrids.get(id) !== state) {
            state.blocks.dispose();
          }
        }
        this.#dataGrids = dataGrids;
        this.#forms = forms;
        this.#timelines = timelines;
        this.#scatters = scatters;
        this.#viewDocumentId = parsed.id;
        this.#part.setConnected(true);
        restoreChoiceFocus(active, focusedChoices, root);
        restoreGridFocus(
          active,
          focusedGrid,
          root,
          focusedSelector,
          recoverAncestor
        );
        revealPinnedFocus?.();
      }

      readonly #changeMode = (mode: ThemeMode) => {
        const window = this.ownerDocument.defaultView;
        try {
          window?.localStorage.setItem(preferenceKey, mode);
          this.#temporaryMode = null;
          window?.dispatchEvent(new Event(preferenceKey));
        } catch {
          this.#temporaryMode = mode;
          this.#requestRender();
        }
      };

      #render() {
        if (Object.hasOwn(this.dataset, "stagePrerendered")) {
          delete this.dataset.stagePrerendered;
          this.replaceChildren();
        }
        const {
          inline = this.hasAttribute("inline"),
          locale: language = this.getAttribute("locale") ?? undefined,
          messages
        } = this.#options;
        const locale = this.#locale(language, messages);
        const lang = language === undefined ? nothing : locale.lang;
        const parsed = this.#parsed;
        if (!canRender(parsed, inline)) {
          this.#disposeBlocks();
          this.#dataGrids.clear();
          this.#forms.clear();
          this.#timelines.clear();
          this.#scatters.clear();
          this.#part = render(
            invalidTemplate(inline, lang, locale.messages.invalidDocument),
            this
          );
          return;
        }

        this.#renderDocument(parsed, lang, inline, locale);
      }
    }
  );
};

export {
  mountTopologyGraph,
  topologyGraph,
  topologyTable
} from "./topology-table.js";
export type {
  TopologySelection,
  TopologySelectionIdentity,
  TopologyTableOptions,
  TopologyGraphOptions,
  TopologyController,
  TopologyViewChange
} from "./topology-table.js";
export type { TopologyTableMessages } from "./topology-locale.js";

export type {
  TimelineRange,
  TimelineRangeChange,
  TimelineRangePolicy
} from "./timeline-range.js";

export type {
  GridBlockPolicy,
  GridBlockSource,
  GridBlockRequest,
  GridBlockResponse,
  GridSourceRow
} from "./grid-blocks.js";

export { visualizationDrawingBuffer } from "./visualization-buffer.js";
