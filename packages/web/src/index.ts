import {
  createDraft,
  matchesCondition,
  parseStageDocument,
  reconcileDraft
} from "@schema-stage/core";
import type {
  StageDocument,
  StageDraft,
  StageEvent,
  StageNode,
  ThemeMode
} from "@schema-stage/core";
import { html, nothing, render } from "lit-html";
import type { RootPart, TemplateResult } from "lit-html";
import { guard } from "lit-html/directives/guard.js";
import { keyed } from "lit-html/directives/keyed.js";
import { repeat } from "lit-html/directives/repeat.js";

import { form, FormState } from "./form.js";
import { stageLocale } from "./locale.js";
import type { SchemaStageMessages } from "./locale.js";
import {
  button,
  chart,
  grid,
  link,
  metric,
  status,
  table,
  text
} from "./presentation.js";
import { slot } from "./slot.js";
import type { StageSlotMount } from "./slot.js";
import {
  findTheme,
  preferenceKey,
  readPreference,
  themeControl
} from "./theme.js";
import { TimelineState, timelineView } from "./timeline.js";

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
  links?: StageLinks;
  draft?: StageDraft;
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

const resolveTheme = (mode: ThemeMode, dark: boolean) => {
  if (mode === "system") {
    return dark ? "dark" : "light";
  }
  return mode;
};

interface View {
  draft: StageDraft;
  locale: ReturnType<typeof stageLocale>;
  links: StageLinks | undefined;
  origin: string;
  active: Element | null;
  changeDraft: (draft: StageDraft) => void;
  emit: (event: StageEvent) => Promise<void>;
  formState: (id: string) => FormState;
  timelineState: (id: string) => TimelineState;
  timeline: SchemaStageOptions["timeline"];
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
      const content = html`<div
        class="stage-group-content"
        data-columns=${node.columns ?? 1}
      >
        ${nodes(node.children, view)}
      </div>`;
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
    case "button": {
      return button(node, emit);
    }
    case "grid": {
      return grid(node, id, emit);
    }
    case "table": {
      return table(node, view);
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
    default: {
      const unsupported: never = node;
      throw new TypeError(`Unsupported Stage node: ${String(unsupported)}`);
    }
  }
};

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

const parse = (input: unknown): StageDocument | null => {
  try {
    return parseStageDocument(input);
  } catch {
    return null;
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
      #forms = new Map<string, FormState>();
      #timelines = new Map<string, TimelineState>();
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
        const focusedChoices = this.contains(active)
          ? active?.closest(".stage-field[data-kind=array]")
          : null;
        const { timeline, slots } = this.#options;
        const sameView = this.#viewDocumentId === parsed.id;
        const forms = new Map<string, FormState>();
        const timelines = new Map<string, TimelineState>();
        const view: View = {
          active,
          draft: this.#reconcileDraft(parsed),
          locale,
          links: this.#options.links,
          origin: this.ownerDocument.location?.origin ?? "null",
          changeDraft: this.#changeDraft,
          emit: this.#emit,
          formState: (id) => {
            const state =
              (sameView ? this.#forms.get(id) : undefined) ?? new FormState();
            forms.set(id, state);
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
          slots: slots?.documentId === parsed.id ? slots : undefined,
          changeTimeline: this.#changeTimeline,
          refresh: this.#requestRender,
          prefix: this.#prefix,
          mode,
          changeMode: this.#changeMode
        };
        const content = nodes(parsed.layout, view);
        this.#part = render(
          keyed(
            parsed.id,
            inline
              ? html`<span
                  class="schema-stage"
                  lang=${lang}
                  data-mode=${mode}
                  data-theme=${theme}
                  >${content}</span
                >`
              : html`<div
                  class="schema-stage"
                  lang=${lang}
                  data-mode=${mode}
                  data-theme=${theme}
                >
                  ${content}
                </div>`
          ),
          this
        );
        this.#forms = forms;
        this.#timelines = timelines;
        this.#viewDocumentId = parsed.id;
        this.#part.setConnected(true);
        restoreChoiceFocus(active, focusedChoices ?? null, root);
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
        const {
          inline = this.hasAttribute("inline"),
          locale: language = this.getAttribute("locale") ?? undefined,
          messages
        } = this.#options;
        const locale = this.#locale(language, messages);
        const lang = language === undefined ? nothing : locale.lang;
        const parsed = this.#parsed;
        if (
          !parsed ||
          (inline &&
            (parsed.layout.length !== 1 || parsed.layout[0].type !== "link"))
        ) {
          this.#forms.clear();
          this.#timelines.clear();
          this.#part = render(
            inline
              ? html`<span lang=${lang}
                  >${locale.messages.invalidDocument}</span
                >`
              : html`<div lang=${lang} role="alert">
                  ${locale.messages.invalidDocument}
                </div>`,
            this
          );
          return;
        }

        this.#renderDocument(parsed, lang, inline, locale);
      }
    }
  );
};
