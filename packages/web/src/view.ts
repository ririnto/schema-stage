import { matchesCondition, parseStageDocument } from "@schema-stage/core";
import type {
  StageDocument,
  StageDraft,
  StageEvent,
  StageNode,
  ThemeMode
} from "@schema-stage/core";
import { html, nothing } from "lit-html";
import type { TemplateResult } from "lit-html";
import { guard } from "lit-html/directives/guard.js";
import { repeat } from "lit-html/directives/repeat.js";

import { tableView } from "./data-grid.js";
import type { DataGridState } from "./data-grid.js";
import { form } from "./form.js";
import type { FormState } from "./form.js";
import type { GridColumnOrderingView } from "./grid-column-order.js";
import type { GridColumnPinning } from "./grid-column-pin.js";
import type { GridColumnSizingView } from "./grid-column-resize.js";
import type { GridPasteView } from "./grid-paste.js";
import { heatmapView } from "./heatmap.js";
import type {
  SchemaStageOptions,
  StageLinks,
  TimelineCursor
} from "./index.js";
import type { stageLocale } from "./locale.js";
import { modalGroup } from "./modal-group.js";
import { popoverGroup } from "./popover-group.js";
import {
  button,
  chart,
  grid,
  link,
  metric,
  progress,
  status,
  text
} from "./presentation.js";
import type { ScatterPreview } from "./scatter-accelerated.js";
import { scatterView } from "./scatter.js";
import { slot } from "./slot.js";
import { themeControl } from "./theme.js";
import { timelineView } from "./timeline.js";
import type { TimelineState } from "./timeline.js";

export const resolveTheme = (mode: ThemeMode, dark: boolean) => {
  if (mode === "system") {
    return dark ? "dark" : "light";
  }
  return mode;
};

export interface View {
  draft: StageDraft;
  locale: ReturnType<typeof stageLocale>;
  links: StageLinks | undefined;
  origin: string;
  active: Element | null;
  current: () => boolean;
  changeDraft: (draft: StageDraft) => void;
  emit: (event: StageEvent) => Promise<void>;
  dataGridState?: (id: string) => DataGridState;
  canCopyGridRange?: (tableId: string) => boolean;
  canExportGrid?: (tableId: string) => boolean;
  canExportGridCsv?: (tableId: string) => boolean;
  gridPaste?: GridPasteView;
  columnSizing?: GridColumnSizingView;
  columnPinning?: GridColumnPinning;
  columnOrdering?: GridColumnOrderingView;
  gridView?: SchemaStageOptions["gridView"];
  gridBlocks?: import("./grid-blocks.js").GridBlockPolicyView;
  formState: (id: string) => FormState;
  timelineState: (id: string) => TimelineState;
  scatterState?: (id: string) => ScatterPreview;
  timeline: SchemaStageOptions["timeline"];
  timelineRange?: SchemaStageOptions["timelineRange"];
  changeTimeline: (timeline: string, cursor: TimelineCursor) => void;
  slots: SchemaStageOptions["slots"];
  refresh: () => void;
  prefix: string;
  mode: ThemeMode;
  changeMode: (mode: ThemeMode) => void;
}

const nodes = (items: StageNode[], view: View) =>
  repeat(
    items.filter((node) => matchesCondition(view.draft, node.when)),
    (node) => node.id,
    (node) => viewNode(node, view)
  );

type Group = Extract<StageNode, { type: "group" }>;

const groupContent = (node: Group, view: View) =>
  html`<div class="stage-group-content" data-columns=${node.columns ?? 1}>
    ${nodes(node.children, view)}
  </div>`;

const popoverContent = (node: Group, view: View) => {
  const current = () => node.popover?.open === true && view.current();
  return node.popover?.open === true
    ? groupContent(node, {
        ...view,
        current,
        emit: async (event) => {
          if (current()) {
            await view.emit(event);
          }
        },
        changeDraft: (draft) => {
          if (current()) {
            view.changeDraft(draft);
          }
        },
        changeTimeline: (id, cursor) => {
          if (current()) {
            view.changeTimeline(id, cursor);
          }
        },
        changeMode: (mode) => {
          if (current()) {
            view.changeMode(mode);
          }
        }
      })
    : html``;
};

const groupView = (node: Group, view: View) => {
  if (node.popover) {
    return popoverGroup(
      node,
      `${view.prefix}-${node.id}`,
      popoverContent(node, view),
      view.current,
      (event) => {
        view.emit(event).catch(reportError);
      }
    );
  }
  const content = groupContent(node, view);
  if (node.dialog) {
    return modalGroup(node, `${view.prefix}-${node.id}`, content, (event) => {
      view.emit(event).catch(reportError);
    });
  }
  const { disclosure } = node;
  return html`<section class="stage-group">
    ${node.title === undefined ? nothing : html`<h2>${node.title}</h2>`}
    ${node.description === undefined ? nothing : html`<p>${node.description}</p>`}
    ${
      disclosure
        ? html`<details
            .open=${guard([], () => disclosure.initiallyOpen ?? false)}
          >
            <summary>${disclosure.label}</summary>
            ${content}
          </details>`
        : content
    }
  </section>`;
};

const viewNode = (
  node: StageNode,
  view: View
): TemplateResult | typeof nothing => {
  const { draft, locale, links, origin } = view;
  const emit = (event: StageEvent) => {
    view.emit(event).catch(reportError);
  };
  const id = `${view.prefix}-${node.id}`;
  switch (node.type) {
    case "group": {
      return groupView(node, view);
    }
    case "text": {
      return text(node, draft, locale);
    }
    case "metric": {
      return metric(node, draft, locale);
    }
    case "link": {
      return link(node.label, node.destination, links, origin);
    }
    case "status": {
      return status(node);
    }
    case "progress": {
      return progress(node, id, locale);
    }
    case "button": {
      return button(node, emit);
    }
    case "grid": {
      return grid(node, id, emit);
    }
    case "table": {
      return tableView(node, id, view);
    }
    case "scatter": {
      return scatterView(node, id, view, emit);
    }
    case "heatmap": {
      return heatmapView(node, id, view, emit);
    }
    case "chart": {
      return chart(node, id, locale, emit);
    }
    case "slot": {
      const mount = view.slots?.content.get(node.id);
      return mount ? html`${slot(mount)}` : html`<p>${node.fallback}</p>`;
    }
    case "theme": {
      return themeControl(node, id, view.mode, view.changeMode);
    }
    case "form": {
      return form(node, id, view.formState(node.id), view);
    }
    case "timeline": {
      return timelineView(node, id, view.timelineState(node.id), {
        ...view,
        onEvent: emit
      });
    }
  }
};

export const parse = (input: unknown): StageDocument | null => {
  try {
    return parseStageDocument(input);
  } catch {
    return null;
  }
};

export const canRender = (
  document: StageDocument | null,
  inline: boolean
): document is StageDocument =>
  document !== null &&
  (!inline ||
    (document.layout.length === 1 && document.layout[0].type === "link"));

export const invalidTemplate = (
  inline: boolean,
  lang: string | typeof nothing,
  message: string
) =>
  inline
    ? html`<span lang=${lang}>${message}</span>`
    : html`<div lang=${lang} role="alert">${message}</div>`;

export const stageTemplate = (
  document: StageDocument,
  view: View,
  lang: string | typeof nothing,
  inline: boolean,
  theme: ThemeMode
) => {
  const content = nodes(document.layout, view);
  return inline
    ? html`<span
        class="schema-stage"
        lang=${lang}
        data-mode=${view.mode}
        data-theme=${theme}
        >${content}</span
      >`
    : html`<div
        class="schema-stage"
        lang=${lang}
        data-mode=${view.mode}
        data-theme=${theme}
      >
        ${content}
      </div>`;
};
