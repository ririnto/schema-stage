import { render } from "@lit-labs/ssr";
import { collectResultSync } from "@lit-labs/ssr/lib/render-result.js";
import { createDraft, reconcileDraft } from "@schema-stage/core";
import { nothing } from "lit-html";
import { defaultTreeAdapter, parseFragment, serialize } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

import { FormState } from "./form.js";
import type { SchemaStageOptions } from "./index.js";
import { stageLocale } from "./locale.js";
import { findTheme } from "./theme.js";
import { TimelineState } from "./timeline.js";
import {
  canRender,
  invalidTemplate,
  parse,
  resolveTheme,
  stageTemplate
} from "./view.js";
import type { View } from "./view.js";

const booleanProperties = new Set(["checked", "open", "selected"]);

const reflectFormState = (root: DefaultTreeAdapterMap["parentNode"]): void => {
  for (const node of root.childNodes) {
    if (defaultTreeAdapter.isElementNode(node)) {
      node.attrs = node.attrs.filter(
        ({ name, value }) => !booleanProperties.has(name) || value !== "false"
      );
      for (const attribute of node.attrs) {
        if (booleanProperties.has(attribute.name)) {
          attribute.value = "";
        }
      }
      if (node.tagName === "textarea") {
        const value =
          node.attrs.find(
            (attribute) => attribute.name === "data-stage-ssr-value"
          )?.value ?? "";
        node.attrs = node.attrs.filter(
          (attribute) => attribute.name !== "data-stage-ssr-value"
        );
        defaultTreeAdapter.insertText(
          node,
          value.startsWith("\n") ? `\n${value}` : value
        );
      }
      reflectFormState(node);
    }
  }
};

const markup = (view: Parameters<typeof render>[0]) => {
  const template = collectResultSync(render(view)).replaceAll(
    /<!--\/?lit-part[^>]*-->|<!--lit-node[^>]*-->/gu,
    ""
  );
  const fragment = parseFragment(template);
  reflectFormState(fragment);
  return serialize(fragment);
};

export const renderStageMarkup = (
  options: SchemaStageOptions,
  prefix: string
): string => {
  const {
    inline = false,
    locale: language,
    messages,
    document,
    draft,
    links,
    timeline
  } = options;
  const locale = stageLocale(language, messages);
  const lang = language === undefined ? nothing : locale.lang;
  const parsed = parse(document);
  if (!canRender(parsed, inline)) {
    return markup(
      invalidTemplate(inline, lang, locale.messages.invalidDocument)
    );
  }
  const mode = findTheme(parsed.layout)?.default ?? "system";
  const view: View = {
    active: null,
    current: () => false,
    draft: draft ? reconcileDraft(draft, parsed) : createDraft(parsed),
    locale,
    links,
    origin: "null",
    changeDraft: () => undefined,
    emit: () => {
      throw new Error("Stage events require a browser.");
    },
    formState: () => new FormState(),
    timelineState: () => new TimelineState(),
    timeline: timeline?.documentId === parsed.id ? timeline : undefined,
    slots: undefined,
    changeTimeline: () => undefined,
    refresh: () => undefined,
    prefix,
    mode,
    changeMode: () => undefined
  };
  return markup(
    stageTemplate(parsed, view, lang, inline, resolveTheme(mode, false))
  );
};
