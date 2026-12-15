import type { StageNode, ThemeMode } from "@schema-stage/core";
import { useId, useState, useSyncExternalStore } from "react";

type ThemeNode = Extract<StageNode, { type: "theme" }>;
const preferenceKey = "schema-stage-theme";

const findTheme = (nodes: StageNode[]): ThemeNode | undefined => {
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

const readPreference = (): ThemeMode | null => {
  try {
    const saved = localStorage.getItem(preferenceKey);
    return saved === "light" || saved === "dark" || saved === "system"
      ? saved
      : null;
  } catch {
    return null;
  }
};

const subscribePreference = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener(preferenceKey, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(preferenceKey, notify);
  };
};

const media = () =>
  typeof matchMedia === "function"
    ? matchMedia("(prefers-color-scheme: dark)")
    : null;

const subscribeSystem = (notify: () => void) => {
  const preference = media();
  preference?.addEventListener("change", notify);
  return () => preference?.removeEventListener("change", notify);
};

export const useTheme = (layout: StageNode[]) => {
  const [temporary, setTemporary] = useState<ThemeMode | null>(null);
  const saved = useSyncExternalStore(
    subscribePreference,
    readPreference,
    () => null
  );
  const dark = useSyncExternalStore(
    subscribeSystem,
    () => media()?.matches ?? false,
    () => false
  );
  const changeMode = (value: ThemeMode) => {
    try {
      localStorage.setItem(preferenceKey, value);
      setTemporary(null);
      window.dispatchEvent(new Event(preferenceKey));
    } catch {
      setTemporary(value);
    }
  };
  const mode = temporary ?? saved ?? findTheme(layout)?.default ?? "system";
  const system = dark ? "dark" : "light";
  return { mode, changeMode, theme: mode === "system" ? system : mode };
};

const icons = {
  system: (
    <path d="M4 4h16a1 1 0 0 1 1 1v11H3V5a1 1 0 0 1 1-1ZM12 16v4m-4 0h8" />
  ),
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
    </>
  ),
  dark: <path d="M21 14a9.3 9.3 0 0 1-11-11 9.1 9.1 0 1 0 11 11Z" />
};

export const ThemeControl = ({
  node,
  mode,
  changeMode
}: {
  node: ThemeNode;
  mode: ThemeMode;
  changeMode: (mode: ThemeMode) => void;
}) => {
  const name = useId();
  return (
    <fieldset className="stage-theme">
      <legend>{node.label}</legend>
      {node.oneOf.map((option) => (
        <label key={option.const}>
          <input
            type="radio"
            name={name}
            value={option.const}
            checked={mode === option.const}
            onChange={() => {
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
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {icons[option.const]}
          </svg>
          {option.title}
        </label>
      ))}
    </fieldset>
  );
};
