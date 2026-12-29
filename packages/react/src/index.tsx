import {
  createDraft,
  matchesCondition,
  parseStageDocument,
  reconcileDraft,
  resolveValue
} from "@schema-stage/core";
import type { StageEvent, StageNode, StageDraft } from "@schema-stage/core";
import type { ReactElement, ReactNode } from "react";
import {
  useContext,
  useId,
  useMemo,
  useState,
  useSyncExternalStore
} from "react";

import { StageForm } from "./form.js";
import { StageLocale, stageLocale } from "./locale.js";
import type { SchemaStageMessages } from "./locale.js";
import { ThemeControl, useTheme } from "./theme.js";
import { Timeline } from "./timeline.js";

export type { SchemaStageMessages } from "./locale.js";

export type TimelineCursor = { at: string; pinned: boolean } | null;

export type SchemaStageProps = {
  timeline?: {
    documentId: string;
    cursors: ReadonlyMap<string, TimelineCursor>;
    onChange: (timelineId: string, cursor: TimelineCursor) => void;
  };
  document: unknown;
  locale?: string;
  messages?: Partial<SchemaStageMessages>;
  inline?: boolean;
  slots?: {
    documentId: string;
    content: ReadonlyMap<string, ReactElement>;
  };
  links?: ReadonlyMap<string, { href: string; newTab?: boolean }>;
  onEvent:
    | ((event: StageEvent) => void)
    | ((event: StageEvent) => Promise<void>);
} & (
  | { draft: StageDraft; onDraftChange: (draft: StageDraft) => void }
  | { draft?: never; onDraftChange?: never }
);

interface ViewProps {
  timeline: SchemaStageProps["timeline"];
  links: SchemaStageProps["links"];
  slots: ReadonlyMap<string, ReactElement> | undefined;
  draft: StageDraft;
  onChange: (draft: StageDraft) => void;
  onEvent: SchemaStageProps["onEvent"];
  theme: ReturnType<typeof useTheme>;
}

const Chart = ({
  node,
  onEvent
}: {
  node: Extract<StageNode, { type: "chart" }>;
  onEvent: (event: StageEvent) => void;
}) => {
  const { event } = node;
  const { number } = useContext(StageLocale);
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
              <strong>{number(point.value)}</strong>
              <span className="stage-chart-track" aria-hidden="true">
                <span
                  style={{ height: `${max ? (point.value / max) * 100 : 0}%` }}
                />
              </span>
              <span>{point.label}</span>
              {point.annotation !== undefined && (
                <small>{point.annotation}</small>
              )}
            </>
          );
          return event === undefined ? (
            <div key={point.id} data-tone={point.tone}>
              {content}
            </div>
          ) : (
            <button
              type="button"
              key={point.id}
              disabled={point.disabled}
              aria-pressed={Boolean(point.selected)}
              data-tone={point.tone}
              onClick={() => {
                onEvent({
                  type: "point",
                  event,
                  source: node.id,
                  point: point.id
                });
              }}
            >
              {content}
            </button>
          );
        })}
      </div>
    </section>
  );
};

const DisplayValue = ({
  value
}: {
  value: ReturnType<typeof resolveValue>;
}) => {
  const { number } = useContext(StageLocale);
  return typeof value === "number" ? number(value) : String(value ?? "");
};

type TableNode = Extract<StageNode, { type: "table" }>;
type TableAction = NonNullable<TableNode["rows"][number]["actions"]>[number];

const RowActionButton = ({
  action,
  label,
  source,
  row,
  onEvent
}: {
  action: Omit<TableAction, "label">;
  label: string;
  source: string;
  row: string;
  onEvent: (event: StageEvent) => void;
}) => (
  <button
    type="button"
    disabled={action.disabled}
    aria-pressed={action.pressed}
    data-tone={action.tone}
    onClick={() => {
      onEvent({ type: "row", event: action.event, source, row });
    }}
  >
    {label}
  </button>
);

const Table = ({
  node,
  onEvent,
  draft,
  links
}: {
  node: TableNode;
  onEvent: (event: StageEvent) => void;
  draft: StageDraft;
  links: SchemaStageProps["links"];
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
          {node.actionsLabel !== undefined && (
            <th scope="col">{node.actionsLabel}</th>
          )}
        </tr>
      </thead>
      <tbody>
        {node.rows.map((row) => (
          <tr key={row.id}>
            {row.cells.map((cell, index) => {
              let content;
              if ("event" in cell) {
                content = (
                  <RowActionButton
                    action={cell}
                    label={String(cell.value)}
                    source={node.id}
                    row={row.id}
                    onEvent={onEvent}
                  />
                );
              } else if ("dateTime" in cell) {
                content = <time dateTime={cell.dateTime}>{cell.value}</time>;
              } else if ("destination" in cell) {
                content = (
                  <Link
                    label={cell.value}
                    destination={cell.destination}
                    links={links}
                  />
                );
              } else {
                content = (
                  <span>
                    <DisplayValue value={resolveValue(draft, cell.value)} />
                  </span>
                );
              }
              return (
                <td
                  key={node.columns[index].id}
                  data-label={node.columns[index].label}
                  data-tone={cell.tone}
                >
                  {content}
                </td>
              );
            })}
            {node.actionsLabel !== undefined && (
              <td data-label={node.actionsLabel}>
                {row.actions?.map((action) => (
                  <RowActionButton
                    key={action.event}
                    action={action}
                    label={action.label}
                    source={node.id}
                    row={row.id}
                    onEvent={onEvent}
                  />
                ))}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
    {!node.rows.length && node.empty !== undefined && (
      <output>{node.empty}</output>
    )}
  </section>
);

const Grid = ({
  node,
  onEvent
}: {
  node: Extract<StageNode, { type: "grid" }>;
  onEvent: (event: StageEvent) => void;
}) => {
  const title = useId();
  const columnId = (index: number) => `${title}-column-${index % node.columns}`;
  return (
    <section className="stage-grid" aria-labelledby={title}>
      <h2 id={title}>{node.title}</h2>
      <div
        className="stage-grid-cells"
        style={{
          gridTemplateColumns: `repeat(${node.columns}, minmax(2rem, 1fr))`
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
              cell.labelContext === undefined
                ? undefined
                : [cell.label, cell.annotation, cell.labelContext]
                    .filter(Boolean)
                    .join(" ")
            }
            aria-pressed={Boolean(cell.selected)}
            data-tone={cell.tone}
            onClick={() => {
              onEvent({
                type: "select",
                event: node.event,
                source: node.id,
                cell: cell.id
              });
            }}
          >
            <span>{cell.label}</span>
            {cell.annotation !== undefined && <small>{cell.annotation}</small>}
          </button>
        ))}
      </div>
    </section>
  );
};

const subscribeOrigin = () => () => null;
const browserOrigin = () => window.location.origin;
const serverOrigin = () => null;

const parseDestination = (href: string, origin: string | null) => {
  if (href.startsWith("/")) {
    if (origin === null || origin.length === 0 || href.startsWith("//")) {
      return null;
    }
    const url = new URL(href, origin);
    return url.origin === origin ? url : null;
  }
  return /^https?:\/\/[^/?#]/iu.test(href) ? new URL(href) : null;
};

const resolveLink = (
  links: SchemaStageProps["links"],
  destination: string,
  origin: string | null
) => {
  try {
    const entry = links?.get(destination);
    if (!entry) {
      return null;
    }
    const { href, newTab = false } = entry;
    if (
      typeof href !== "string" ||
      typeof newTab !== "boolean" ||
      /[\s\\\p{Cc}]/u.test(href)
    ) {
      return null;
    }
    const url = parseDestination(href, origin);
    if (!url || url.username || url.password) {
      return null;
    }
    if (
      url.protocol !== "https:" &&
      (url.protocol !== "http:" || url.origin !== origin || newTab)
    ) {
      return null;
    }
    return { href: url.href, newTab };
  } catch {
    return null;
  }
};

const Link = ({
  label,
  destination,
  links
}: {
  label: string;
  destination: string;
  links: SchemaStageProps["links"];
}) => {
  const origin = useSyncExternalStore(
    subscribeOrigin,
    browserOrigin,
    serverOrigin
  );
  const link = resolveLink(links, destination, origin);
  return link ? (
    <a
      className="stage-link"
      href={link.href}
      target={link.newTab ? "_blank" : "_self"}
      rel={link.newTab ? "noopener noreferrer" : undefined}
    >
      {label}
    </a>
  ) : (
    <span>{label}</span>
  );
};

const Text = ({
  node,
  draft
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
      <DisplayValue value={resolveValue(draft, node.value)} />
    </Element>
  );
};

const liveRoles = { polite: "status", assertive: "alert" } as const;

const Status = ({ node }: { node: Extract<StageNode, { type: "status" }> }) => (
  <span
    className="stage-status"
    role={node.live ? liveRoles[node.live.mode] : undefined}
    aria-label={node.live?.name}
    data-tone={node.tone}
  >
    {node.label}
  </span>
);

const Slot = ({
  node,
  slots
}: {
  node: Extract<StageNode, { type: "slot" }>;
  slots: ViewProps["slots"];
}) => slots?.get(node.id) ?? <p>{node.fallback}</p>;

const Node = (props: ViewProps & { node: StageNode }) =>
  matchesCondition(props.draft, props.node.when) ? (
    <NodeContent {...props} />
  ) : null;

const Disclosure = ({
  disclosure,
  children
}: {
  disclosure: NonNullable<Extract<StageNode, { type: "group" }>["disclosure"]>;
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(disclosure.initiallyOpen ?? false);
  return (
    <details
      open={open}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
    >
      <summary>{disclosure.label}</summary>
      {children}
    </details>
  );
};

const NodeContent = ({ node, ...view }: ViewProps & { node: StageNode }) => {
  const { draft, onChange, theme, onEvent } = view;
  const handleEvent = (event: StageEvent) => {
    Promise.resolve(onEvent(event)).catch(reportError);
  };
  switch (node.type) {
    case "group": {
      const content = (
        <div className="stage-group-content" data-columns={node.columns ?? 1}>
          {node.children.map((child) => (
            <Node key={child.id} node={child} {...view} />
          ))}
        </div>
      );
      return (
        <section className="stage-group">
          {node.title !== undefined && <h2>{node.title}</h2>}
          {node.description !== undefined && <p>{node.description}</p>}
          {node.disclosure ? (
            <Disclosure disclosure={node.disclosure}>{content}</Disclosure>
          ) : (
            content
          )}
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
          <strong>
            <DisplayValue value={resolveValue(draft, node.value)} />
          </strong>
          {node.annotation !== undefined && <small>{node.annotation}</small>}
        </div>
      );
    }
    case "link": {
      return (
        <Link
          label={node.label}
          destination={node.destination}
          links={view.links}
        />
      );
    }
    case "slot": {
      return <Slot node={node} slots={view.slots} />;
    }
    case "status": {
      return <Status node={node} />;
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
          aria-pressed={node.pressed}
          onClick={() => {
            handleEvent({ type: "action", event: node.event, source: node.id });
          }}
        >
          {node.label}
        </button>
      );
    }
    case "grid": {
      return <Grid node={node} onEvent={handleEvent} />;
    }
    case "table": {
      return (
        <Table
          node={node}
          draft={draft}
          onEvent={handleEvent}
          links={view.links}
        />
      );
    }
    case "timeline": {
      return (
        <Timeline node={node} onEvent={handleEvent} timeline={view.timeline} />
      );
    }
    case "chart": {
      return <Chart node={node} onEvent={handleEvent} />;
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
  const locale = useMemo(
    () => stageLocale(props.locale, props.messages),
    [props.locale, props.messages]
  );
  const lang = props.locale === undefined ? undefined : locale.lang;
  const parsed = useMemo(() => {
    try {
      const document = parseStageDocument(props.document);
      if (
        props.inline === true &&
        (document.layout.length !== 1 || document.layout[0].type !== "link")
      ) {
        return null;
      }
      return document;
    } catch {
      return null;
    }
  }, [props.document, props.inline]);
  const Root = props.inline === true ? "span" : "div";
  const theme = useTheme(parsed?.layout ?? []);
  const [snapshot, setSnapshot] = useState(() => ({
    source: props.draft,
    current: props.draft ?? (parsed ? createDraft(parsed) : undefined)
  }));
  const uncontrolled =
    props.draft === undefined && props.onDraftChange === undefined;
  if (
    !parsed ||
    (!uncontrolled &&
      (props.draft === undefined ||
        props.draft === null ||
        typeof props.onDraftChange !== "function"))
  ) {
    return (
      <Root lang={lang} role={props.inline === true ? undefined : "alert"}>
        {locale.messages.invalidDocument}
      </Root>
    );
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
    ((next: StageDraft) => {
      setSnapshot({ source: undefined, current: next });
    });
  return (
    <StageLocale.Provider value={locale}>
      <Root
        lang={lang}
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
            slots={
              props.slots?.documentId === parsed.id
                ? props.slots.content
                : undefined
            }
            timeline={
              props.timeline?.documentId === parsed.id
                ? props.timeline
                : undefined
            }
            draft={current}
            onChange={onChange}
            onEvent={props.onEvent}
            theme={theme}
          />
        ))}
      </Root>
    </StageLocale.Provider>
  );
};
