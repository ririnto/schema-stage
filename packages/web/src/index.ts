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
import type { TemplateResult } from "lit-html";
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
import {
  findTheme,
  preferenceKey,
  readPreference,
  themeControl
} from "./theme.js";

export type { SchemaStageMessages } from "./locale.js";

export type StageLinks = ReadonlyMap<
  string,
  { href: string; newTab?: boolean }
>;

export interface SchemaStageOptions {
  document: unknown;
  locale?: string;
  messages?: Partial<SchemaStageMessages>;
  inline?: boolean;
  links?: StageLinks;
  draft?: StageDraft;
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
  }

  interface DocumentEventMap {
    "stage-event": StageInteractionEvent;
    "stage-draft-change": CustomEvent<StageDraft>;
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
      return html`<p>${node.fallback}</p>`;
    }
    case "theme": {
      return themeControl(node, id, view.mode, view.changeMode);
    }
    case "form": {
      return form(node, id, view.formState(node.id), view);
    }
    case "timeline": {
      return nothing;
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
      #formDocumentId?: string;
      #forms = new Map<string, FormState>();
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
        const previousForms =
          this.#formDocumentId === parsed.id ? this.#forms : undefined;
        const forms = new Map<string, FormState>();
        const view: View = {
          active,
          draft: this.#reconcileDraft(parsed),
          locale,
          links: this.#options.links,
          origin: this.ownerDocument.location?.origin ?? "null",
          changeDraft: this.#changeDraft,
          emit: this.#emit,
          formState: (id) => {
            const state = previousForms?.get(id) ?? new FormState();
            forms.set(id, state);
            return state;
          },
          refresh: this.#requestRender,
          prefix: this.#prefix,
          mode,
          changeMode: this.#changeMode
        };
        const content = nodes(parsed.layout, view);
        render(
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
        this.#formDocumentId = parsed.id;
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
        const locale = stageLocale(language, messages);
        const lang = language === undefined ? nothing : locale.lang;
        const parsed = this.#parsed;
        if (
          !parsed ||
          (inline &&
            (parsed.layout.length !== 1 || parsed.layout[0].type !== "link"))
        ) {
          this.#forms.clear();
          render(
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
