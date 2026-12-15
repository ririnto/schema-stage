import {
  createDraft,
  matchesCondition,
  parseStageDocument,
  reconcileDraft,
  resolveValue,
} from "@schema-stage/core";
import type { StageEvent, StageNode, StageDraft } from "@schema-stage/core";
import { useId, useMemo, useState } from "react";

import { StageForm } from "./form.js";
import { ThemeControl, useTheme } from "./theme.js";

export type SchemaStageProps = {
  document: unknown;
  links?: ReadonlyMap<string, string>;
  onEvent:
    | ((event: StageEvent) => void)
    | ((event: StageEvent) => Promise<void>);
} & (
  | { draft: StageDraft; onDraftChange: (draft: StageDraft) => void }
  | { draft?: never; onDraftChange?: never }
);

interface ViewProps {
  links: SchemaStageProps["links"];
  draft: StageDraft;
  onChange: (draft: StageDraft) => void;
  onEvent: SchemaStageProps["onEvent"];
  theme: ReturnType<typeof useTheme>;
}

const Chart = ({
  node,
  onEvent,
}: {
  node: Extract<StageNode, { type: "chart" }>;
  onEvent: SchemaStageProps["onEvent"];
}) => {
  const { event } = node;
  let max = 0;
  for (const point of node.points) {
    max = Math.max(max, point.value);
  }
  const title = useId();
  return (
    <section className="stage-chart" aria-labelledby={title}>
      <h2 id={title}>{node.title}</h2>
      <div className="stage-chart-points">
        {node.points.map((point) => {
          const content = (
            <>
              <strong>{point.value}</strong>
              <span className="stage-chart-track" aria-hidden="true">
                <span
                  style={{ height: `${max ? (point.value / max) * 100 : 0}%` }}
                />
              </span>
              <span>{point.label}</span>
              {point.annotation && <small>{point.annotation}</small>}
            </>
          );
          return event ? (
            <button
              type="button"
              key={point.id}
              disabled={point.disabled}
              aria-pressed={Boolean(point.selected)}
              data-tone={point.tone}
              onClick={() =>
                onEvent({
                  type: "point",
                  event,
                  source: node.id,
                  point: point.id,
                })
              }
            >
              {content}
            </button>
          ) : (
            <div key={point.id} data-tone={point.tone}>
              {content}
            </div>
          );
        })}
      </div>
    </section>
  );
};

const Table = ({
  node,
  onEvent,
  draft,
}: {
  node: Extract<StageNode, { type: "table" }>;
  onEvent: SchemaStageProps["onEvent"];
  draft: StageDraft;
}) => (
  <section className="stage-table">
    <table>
      <caption>{node.title}</caption>
      <thead>
        <tr>
          {node.columns.map((column) => (
            <th key={column.id} scope="col">
              {column.label}
            </th>
          ))}
          {node.actionsLabel && <th scope="col">{node.actionsLabel}</th>}
        </tr>
      </thead>
      <tbody>
        {node.rows.map((row) => (
          <tr key={row.id}>
            {row.cells.map((cell, index) => (
              <td
                key={node.columns[index].id}
                data-label={node.columns[index].label}
                data-tone={cell.tone}
              >
                <span>{String(resolveValue(draft, cell.value) ?? "")}</span>
              </td>
            ))}
            {node.actionsLabel && (
              <td data-label={node.actionsLabel}>
                {row.actions?.map((action) => (
                  <button
                    key={action.event}
                    type="button"
                    disabled={action.disabled}
                    data-tone={action.tone}
                    onClick={() =>
                      onEvent({
                        type: "row",
                        event: action.event,
                        source: node.id,
                        row: row.id,
                      })
                    }
                  >
                    {action.label}
                  </button>
                ))}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
    {!node.rows.length && node.empty && <output>{node.empty}</output>}
  </section>
);

const Grid = ({
  node,
  onEvent,
}: {
  node: Extract<StageNode, { type: "grid" }>;
  onEvent: SchemaStageProps["onEvent"];
}) => {
  const title = useId();
  const columnId = (index: number) => `${title}-column-${index % node.columns}`;
  return (
    <section className="stage-grid" aria-labelledby={title}>
      <h2 id={title}>{node.title}</h2>
      <div
        className="stage-grid-cells"
        style={{
          gridTemplateColumns: `repeat(${node.columns}, minmax(2rem, 1fr))`,
        }}
      >
        {node.headers?.map((header, index) => (
          <span
            key={columnId(index)}
            id={columnId(index)}
            className="stage-grid-header"
          >
            {header}
          </span>
        ))}
        {node.cells.map((cell, index) => (
          <button
            type="button"
            key={`cell-${cell.id}`}
            disabled={cell.disabled}
            aria-current={cell.current}
            aria-describedby={node.headers ? columnId(index) : undefined}
            aria-label={
              cell.labelContext
                ? [cell.label, cell.annotation, cell.labelContext]
                    .filter(Boolean)
                    .join(" ")
                : undefined
            }
            aria-pressed={Boolean(cell.selected)}
            data-tone={cell.tone}
            onClick={() =>
              onEvent({
                type: "select",
                event: node.event,
                source: node.id,
                cell: cell.id,
              })
            }
          >
            <span>{cell.label}</span>
            {cell.annotation && <small>{cell.annotation}</small>}
          </button>
        ))}
      </div>
    </section>
  );
};

const linkHref = (links: SchemaStageProps["links"], destination: string) => {
  try {
    const value = links?.get(destination);
    if (
      typeof value !== "string" ||
      !/^https:\/\/[^/\\?#]/iu.test(value) ||
      /[\s\\\p{Cc}]/u.test(value)
    ) {
      return null;
    }
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
};

const Text = ({
  node,
  draft,
}: {
  node: Extract<StageNode, { type: "text" }>;
  draft: StageDraft;
}) => {
  const Element = node.variant === "title" ? "h1" : "p";
  return (
    <Element
      className={`stage-text stage-${node.variant ?? "body"}`}
      data-tone={node.tone}
    >
      {String(resolveValue(draft, node.value) ?? "")}
    </Element>
  );
};

const Node = ({ node, ...view }: ViewProps & { node: StageNode }) => {
  const { draft, onChange, onEvent, theme } = view;
  if (!matchesCondition(draft, node.when)) {
    return null;
  }
  switch (node.type) {
    case "group": {
      return (
        <section className="stage-group">
          {node.title && <h2>{node.title}</h2>}
          {node.description && <p>{node.description}</p>}
          <div className="stage-group-content" data-columns={node.columns ?? 1}>
            {node.children.map((child) => (
              <Node key={child.id} node={child} {...view} />
            ))}
          </div>
        </section>
      );
    }
    case "text": {
      return <Text node={node} draft={draft} />;
    }
    case "metric": {
      return (
        <div className="stage-metric" data-tone={node.tone}>
          <span>{node.label}</span>
          <strong>{String(resolveValue(draft, node.value) ?? "")}</strong>
          {node.annotation && <small>{node.annotation}</small>}
        </div>
      );
    }
    case "link": {
      const href = linkHref(view.links, node.destination);
      return href ? (
        <a className="stage-link" href={href}>
          {node.label}
        </a>
      ) : (
        <span>{node.label}</span>
      );
    }
    case "status": {
      return (
        <span
          className="stage-status"
          role={node.live === "polite" ? "status" : undefined}
          data-tone={node.tone}
        >
          {node.label}
        </span>
      );
    }
    case "theme": {
      return (
        <ThemeControl
          node={node}
          mode={theme.mode}
          changeMode={theme.changeMode}
        />
      );
    }
    case "button": {
      return (
        <button
          type="button"
          className="stage-button"
          data-tone={node.tone}
          disabled={node.disabled}
          onClick={() =>
            onEvent({ type: "action", event: node.event, source: node.id })
          }
        >
          {node.label}
        </button>
      );
    }
    case "grid": {
      return <Grid node={node} onEvent={onEvent} />;
    }
    case "table": {
      return <Table node={node} draft={draft} onEvent={onEvent} />;
    }
    case "chart": {
      return <Chart node={node} onEvent={onEvent} />;
    }
    case "form": {
      return (
        <StageForm
          node={node}
          draft={draft}
          onChange={onChange}
          onEvent={onEvent}
        />
      );
    }
    default: {
      return null;
    }
  }
};

export const SchemaStage = (props: SchemaStageProps) => {
  const parsed = useMemo(() => {
    try {
      return parseStageDocument(props.document);
    } catch {
      return null;
    }
  }, [props.document]);
  const theme = useTheme(parsed?.layout ?? []);
  const [snapshot, setSnapshot] = useState(() => ({
    source: props.draft,
    current: props.draft ?? (parsed ? createDraft(parsed) : undefined),
  }));
  const uncontrolled =
    props.draft === undefined && props.onDraftChange === undefined;
  if (
    !parsed ||
    (!uncontrolled &&
      (!props.draft || typeof props.onDraftChange !== "function"))
  ) {
    return <div role="alert">Unable to display this document.</div>;
  }
  const previous =
    snapshot.source === props.draft ? snapshot.current : props.draft;
  const current = previous
    ? reconcileDraft(previous, parsed)
    : createDraft(parsed);
  if (current !== snapshot.current || snapshot.source !== props.draft) {
    setSnapshot({ source: props.draft, current });
  }
  const onChange =
    props.onDraftChange ??
    ((next: StageDraft) => setSnapshot({ source: undefined, current: next }));
  return (
    <div
      key={parsed.id}
      className="schema-stage"
      data-mode={theme.mode}
      data-theme={theme.theme}
    >
      {parsed.layout.map((node) => (
        <Node
          key={node.id}
          node={node}
          links={props.links}
          draft={current}
          onChange={onChange}
          onEvent={props.onEvent}
          theme={theme}
        />
      ))}
    </div>
  );
};
