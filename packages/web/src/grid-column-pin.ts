import { html } from "lit-html";

import type { TableView } from "./presentation.js";

export interface GridColumnPinChange {
  documentId: string;
  tableId: string;
  pinned: readonly string[];
}

export interface GridColumnPinning {
  documentId: string;
  tables: ReadonlyMap<string, readonly string[]>;
  onChange: (change: GridColumnPinChange) => void;
}

export const columnPins = (
  tableId: string,
  columns: readonly { id: string }[],
  locale: TableView["locale"],
  policy?: GridColumnPinning
) => {
  const saved = policy?.tables.get(tableId);
  if (!policy || !saved) {
    return undefined;
  }
  const selected = new Set(saved);
  const pinned = new Set(
    columns.filter(({ id }) => selected.has(id)).map(({ id }) => id)
  );
  return {
    pinned,
    button: ({ id, label }: { id: string; label: string }) =>
      html`<button
        type="button"
        class="stage-column-pin"
        aria-label=${locale.messages.pinColumn(label)}
        aria-pressed=${pinned.has(id)}
        @click=${() => {
          if (policy.tables.get(tableId) !== saved) {
            return;
          }
          const next = new Set(pinned);
          if (next.has(id)) {
            next.delete(id);
          } else {
            next.add(id);
          }
          policy.onChange({
            documentId: policy.documentId,
            tableId,
            pinned: [...next]
          });
        }}
      >
        <span aria-hidden="true">⌖</span>
      </button>`
  };
};
