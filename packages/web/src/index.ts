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
}

export interface SchemaStageElement extends HTMLElement {
  options: SchemaStageOptions;
  document: unknown;
}

declare global {
  interface HTMLElementTagNameMap {
    "schema-stage": SchemaStageElement;
  }

  interface HTMLElementEventMap {
    "stage-event": CustomEvent<StageEvent>;
  }

  interface DocumentEventMap {
    "stage-event": CustomEvent<StageEvent>;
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
  emit: (event: StageEvent) => void;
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
  const { draft, locale, links, origin, emit } = view;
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
    case "form":
    case "timeline": {
      return nothing;
    }
    default: {
      const unsupported: never = node;
      throw new TypeError(`Unsupported Stage node: ${String(unsupported)}`);
    }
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

      readonly #emit = (detail: StageEvent) => {
        this.dispatchEvent(
          new CustomEvent("stage-event", {
            detail,
            bubbles: true,
            composed: true
          })
        );
      };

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
          messages,
          links
        } = this.#options;
        const locale = stageLocale(language, messages);
        const lang = language === undefined ? nothing : locale.lang;
        const parsed = this.#parsed;
        if (
          !parsed ||
          (inline &&
            (parsed.layout.length !== 1 || parsed.layout[0].type !== "link"))
        ) {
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

        this.#draft = this.#draft
          ? reconcileDraft(this.#draft, parsed)
          : createDraft(parsed);
        const mode =
          this.#temporaryMode ??
          readPreference(this.ownerDocument.defaultView) ??
          findTheme(parsed.layout)?.default ??
          "system";
        const theme = resolveTheme(mode, this.#scheme?.matches ?? false);
        const view: View = {
          draft: this.#draft,
          locale,
          links,
          origin: this.ownerDocument.location?.origin ?? "null",
          emit: this.#emit,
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
      }
    }
  );
};
