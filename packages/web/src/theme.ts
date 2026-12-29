import type { StageNode, ThemeMode } from "@schema-stage/core";
import { html, svg } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { repeat } from "lit-html/directives/repeat.js";

type ThemeNode = Extract<StageNode, { type: "theme" }>;
export const preferenceKey = "schema-stage-theme";

export const findTheme = (nodes: StageNode[]): ThemeNode | undefined => {
  for (const node of nodes) {
    if (node.type === "theme") {
      return node;
    }
    if (node.type === "group") {
      const nested = findTheme(node.children);
      if (nested) {
        return nested;
      }
    }
  }
  return undefined;
};

export const readPreference = (window: Window | null): ThemeMode | null => {
  try {
    const saved = window?.localStorage.getItem(preferenceKey);
    return saved === "light" || saved === "dark" || saved === "system"
      ? saved
      : null;
  } catch {
    return null;
  }
};

const icons = {
  system: svg`<path d="M4 4h16a1 1 0 0 1 1 1v11H3V5a1 1 0 0 1 1-1ZM12 16v4m-4 0h8" />`,
  light: svg`<circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />`,
  dark: svg`<path d="M21 14a9.3 9.3 0 0 1-11-11 9.1 9.1 0 1 0 11 11Z" />`
};

export const themeControl = (
  node: ThemeNode,
  name: string,
  mode: ThemeMode,
  changeMode: (mode: ThemeMode) => void
) =>
  html` <fieldset class="stage-theme">
    <legend>${node.label}</legend>
    ${repeat(
      node.oneOf,
      (option) => option.const,
      (option) =>
        html`<label>
          <input
            type="radio"
            name=${name}
            value=${option.const}
            .checked=${live(mode === option.const)}
            @change=${() => {
              changeMode(option.const);
            }}
          />
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            ${icons[option.const]}
          </svg>
          ${option.title}
        </label>`
    )}
  </fieldset>`;
