import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { parseStageDocument } from "@schema-stage/core";
import type { StageDocument, StageEvent } from "@schema-stage/core";
import { SchemaStage } from "@schema-stage/react";
import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-neutral/theme.css";
import "@schema-stage/react/style.css";
import "./demo.css";
import { atlas, selectReading } from "../../examples/atlas.ts";
import filtered from "../../examples/filtered.json" with { type: "json" };
import { initialShipments } from "../../examples/shipments.ts";
import { catalog, display, localize } from "./locales.ts";
import type { Locale } from "./locales.ts";
import { ShipmentWorkspace } from "./shipment-workspace.tsx";

const records = parseStageDocument(filtered);

const filterRecords = (
  { values }: Extract<StageEvent, { type: "submit" }>,
  locale: Locale
) => {
  const { category, query, limited, count } = values;
  if (
    typeof category !== "string" ||
    typeof query !== "string" ||
    (limited === true && typeof count !== "number")
  ) {
    return null;
  }
  return {
    ...records,
    layout: records.layout.map((node) => {
      if (node.type !== "table") {
        return node;
      }
      const rows = node.rows.filter(
        (row) =>
          (category === "all" || row.cells[1].value === category) &&
          typeof row.cells[0].value === "string" &&
          [row.cells[0].value, display(locale, row.cells[0].value)].some(
            (name) => name.toLowerCase().includes(query.toLowerCase())
          )
      );
      return {
        ...node,
        rows:
          limited === true && typeof count === "number"
            ? rows.slice(0, count)
            : rows
      };
    })
  };
};

const preference = "schema-stage-demo-language";

type LanguageChoice = Locale | "system";

const savedLanguage = (): LanguageChoice => {
  try {
    const saved = localStorage.getItem(preference);
    if (saved === "en" || saved === "ko") {
      return saved;
    }
  } catch {
    // Browser preferences are still available when storage is blocked.
  }
  return "system";
};

const browserLanguage = (): Locale => {
  for (const language of navigator.languages) {
    const [primary] = language.toLowerCase().split("-");
    if (primary === "ko" || primary === "en") {
      return primary;
    }
  }
  return "en";
};

const recordsView = (
  view: StageDocument,
  selected: string | null,
  locale: Locale
): StageDocument => {
  const labels = catalog[locale];
  const table = view.layout.find((node) => node.type === "table");
  if (!table) {
    return view;
  }
  const row = table.rows.find((item) => item.id === selected);
  const detail = row?.cells
    .map(({ value }) =>
      typeof value === "object" ? "" : display(locale, String(value))
    )
    .join(" · ");
  const status = row?.cells[2];
  return {
    ...view,
    layout: [
      ...view.layout.filter(
        (node) => node.type !== "table" && node.id !== "detail"
      ),
      {
        type: "group",
        id: "record-workspace",
        columns: 2,
        children: [
          {
            ...table,
            rows: table.rows.map((entry) => ({
              ...entry,
              actions: entry.actions?.map((action) => ({
                ...action,
                pressed: entry.id === selected
              }))
            }))
          },
          {
            type: "group",
            id: "record-inspector",
            title: labels.inspector,
            children: [
              {
                type: "text",
                id: "record-count",
                variant: "caption",
                value: `${table.rows.length} · ${labels.recordCount}`
              },
              {
                type: "text",
                id: "detail",
                value: detail ?? labels.emptyInspector,
                variant: "body"
              },
              ...(typeof status?.value === "string"
                ? [
                    {
                      type: "status" as const,
                      id: "record-status",
                      label: display(locale, status.value),
                      tone: status.tone ?? "neutral"
                    }
                  ]
                : [])
            ]
          }
        ]
      }
    ]
  };
};

const App = () => {
  const [view, setView] = useState(atlas);
  const [shipments, setShipments] = useState(false);
  const [shipmentRows, setShipmentRows] = useState(() => initialShipments);
  const [selected, setSelected] = useState<string | null>(null);
  const [language, setLanguage] = useState(savedLanguage);
  const [systemLanguage, setSystemLanguage] = useState(browserLanguage);
  const locale = language === "system" ? systemLanguage : language;
  const labels = catalog[locale];
  const isAtlas = !shipments && view.id === atlas.id;
  const document = useMemo(
    () =>
      localize(
        view.id === records.id ? recordsView(view, selected, locale) : view,
        locale
      ),
    [view, selected, locale]
  );
  useEffect(() => {
    window.document.documentElement.lang = locale;
  }, [locale]);
  useEffect(() => {
    const sync = () => {
      setSystemLanguage(browserLanguage());
    };
    window.addEventListener("languagechange", sync);
    return () => {
      window.removeEventListener("languagechange", sync);
    };
  }, []);

  const handle = (action: StageEvent) => {
    switch (action.type) {
      case "select": {
        setView(selectReading(action.cell));
        break;
      }
      case "point": {
        setView(selectReading(action.point));
        break;
      }
      case "action": {
        if (action.event === "reset") {
          setView(atlas);
        }
        break;
      }
      case "submit": {
        const result = filterRecords(action, locale);
        if (result) {
          setSelected(null);
          setView(result);
        }
        break;
      }
      case "row": {
        setSelected(action.row);
        break;
      }
      default: {
        break;
      }
    }
  };
  return (
    <Theme theme={neutralTheme}>
      <div className="demo-app">
        <header className="demo-header">
          <div className="demo-brand">
            <svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32">
              <rect width="32" height="32" rx="8" fill="currentColor" />
              <path
                d="m7 12 9-5 9 5-9 5Zm0 5 9 5 9-5m-18 5 9 5 9-5"
                fill="none"
                stroke="var(--demo-on-accent)"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
            </svg>
            {labels.brand}
          </div>
          <details className="demo-settings">
            <summary>{labels.settings}</summary>
            <Card padding={3}>
              <label className="demo-language" htmlFor="demo-language">
                {labels.language}
              </label>
              <select
                id="demo-language"
                value={language}
                onChange={({ currentTarget }) => {
                  const { value } = currentTarget;
                  const next =
                    value === "ko" || value === "en" ? value : "system";
                  setLanguage(next);
                  try {
                    if (next === "system") {
                      localStorage.removeItem(preference);
                    } else {
                      localStorage.setItem(preference, next);
                    }
                  } catch {
                    // The chosen locale stays active for this view.
                  }
                }}
              >
                <option value="system">{labels.systemLanguage}</option>
                <option value="en" lang="en">
                  English
                </option>
                <option value="ko" lang="ko">
                  한국어
                </option>
              </select>
            </Card>
          </details>
        </header>
        <aside className="demo-sidebar">
          <nav aria-label={labels.navigation}>
            <Button
              label={labels.atlas}
              size="lg"
              variant={isAtlas ? "primary" : "ghost"}
              aria-current={isAtlas ? "page" : undefined}
              onClick={() => {
                setShipments(false);
                setView(atlas);
              }}
            />
            <Button
              label={labels.records}
              size="lg"
              variant={isAtlas || shipments ? "ghost" : "primary"}
              aria-current={isAtlas || shipments ? undefined : "page"}
              onClick={() => {
                setSelected(null);
                setShipments(false);
                setView(records);
              }}
            />
            <Button
              label={locale === "ko" ? "배송" : "Shipments"}
              size="lg"
              variant={shipments ? "primary" : "ghost"}
              aria-current={shipments ? "page" : undefined}
              onClick={() => {
                setSelected(null);
                setShipments(true);
              }}
            />
          </nav>
        </aside>
        <main className={isAtlas ? "demo-main" : "demo-main demo-records"}>
          {shipments ? (
            <ShipmentWorkspace
              locale={locale}
              rows={shipmentRows}
              onRowsChange={setShipmentRows}
            />
          ) : (
            <SchemaStage document={document} locale={locale} onEvent={handle} />
          )}
        </main>
      </div>
    </Theme>
  );
};

const root = document.querySelector("#root");
if (root) {
  createRoot(root).render(<App />);
}
