import "./jitless";
import type { StageEvent } from "@schema-stage/core";
import { SchemaStage } from "@schema-stage/react";
import type { SchemaStageProps } from "@schema-stage/react";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState
} from "react";
import type { RefObject, SyntheticEvent } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import matrix from "../../examples/matrix.json?raw";
import notes from "../../examples/notes.json?raw";
import timeline from "../../examples/timeline.json?raw";
import { AccessEndedError, hasExpired, watchExpiry } from "./expiry";
import { fileSlots, submitFile } from "./files";
import type { FileSubmission } from "./files";
import { observeGrids } from "./grids";
import { InvalidDocumentError, parseDocument, requestStage } from "./host";
import type { StageView } from "./host";
import { initialLocale, languageKey, viewerMessages } from "./locale";
import type { ViewerLocale, ViewerMessages } from "./locale";
import { bindReturnFocus, guardHistory } from "./navigation";

import "@schema-stage/react/style.css";
import "./viewer.css";

type Source =
  | { kind: "host" }
  | { kind: "file"; file: File }
  | { kind: "example"; label: "matrix" | "notes" | "timeline"; text: string };

const offline = import.meta.env.MODE === "offline";
const root = document.querySelector<HTMLElement>("#root");
const hostOnly = !offline && root?.dataset.hostOnly !== undefined;
const hostTitle = hostOnly ? document.title.trim() : "";
const examples = offline
  ? ([
      { kind: "example", label: "matrix", text: matrix },
      { kind: "example", label: "notes", text: notes },
      { kind: "example", label: "timeline", text: timeline }
    ] as const)
  : null;
const initial: Source | null =
  examples?.[0] ??
  (!hostOnly && location.hash === "#local" ? null : { kind: "host" });
const initialStatus = initial ? "loading" : "idle";

const readSource = async (
  source: Source,
  signal: AbortSignal
): Promise<StageView | null> => {
  if (source.kind === "host") {
    return offline ? null : await requestStage(signal);
  }
  return {
    document: parseDocument(
      source.kind === "file" ? await source.file.text() : source.text
    )
  };
};

type ViewerStatus =
  | "idle"
  | "loading"
  | "sending"
  | "updated"
  | "received"
  | "invalid"
  | "unavailable"
  | "unconfirmed"
  | "reloadFailed"
  | "accessEnded"
  | "accessEndedUnconfirmed";

interface ActiveRequest {
  controller: AbortController;
  kind: "read" | "send";
}

const visibleFocusedSubmit = (element: Element | null) => {
  if (
    !(element instanceof HTMLButtonElement) ||
    element.type !== "submit" ||
    element !== document.activeElement
  ) {
    return null;
  }
  const { top, bottom } = element.getBoundingClientRect();
  return top >= 0 && bottom <= window.innerHeight ? element : null;
};

const Examples = ({
  source,
  load,
  messages
}: {
  source: Source | null;
  load: (next: Source) => void;
  messages: ViewerMessages;
}) => (
  <div className="examples">
    <fieldset aria-label={messages.examples}>
      {examples?.map((example) => (
        <button
          key={messages[example.label]}
          type="button"
          aria-pressed={source === example}
          onClick={() => {
            load(example);
          }}
        >
          {messages[example.label]}
        </button>
      ))}
    </fieldset>
    <p>{messages.examplesHint}</p>
  </div>
);

const HostButton = ({
  local,
  sending,
  load,
  messages
}: {
  local: boolean;
  sending: boolean;
  load: (next: Source) => void;
  messages: ViewerMessages;
}) => {
  const label = local ? messages.returnToHost : messages.reloadDocument;
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={sending || undefined}
      title={label}
      onClick={() => {
        if (sending) {
          return;
        }
        if (local && location.hash === "#local") {
          history.replaceState(null, "", location.pathname + location.search);
        }
        load({ kind: "host" });
      }}
    >
      {hostOnly ? (
        label
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d={
              local
                ? "M9 5 3 11l6 6M3 11h12a5 5 0 0 1 0 10h-3"
                : "M20 10a8 8 0 1 0-1 7M20 4v6h-6"
            }
          />
        </svg>
      )}
    </button>
  );
};

const Failure = ({
  status,
  messages
}: {
  status: ViewerStatus;
  messages: ViewerMessages;
}) => {
  const accessEnded =
    status === "accessEnded" || status === "accessEndedUnconfirmed";
  const uncertain = [
    "unconfirmed",
    "reloadFailed",
    "accessEndedUnconfirmed"
  ].includes(status);
  return (
    <p role="alert" className={uncertain ? "uncertain" : undefined}>
      {messages[status]}
      {accessEnded
        ? ` ${messages.reloadOrSignIn}`
        : uncertain && ` ${messages.sendingPaused}`}
    </p>
  );
};

const EmptyActions = ({
  local,
  choose,
  messages
}: {
  local: boolean;
  choose: () => void;
  messages: ViewerMessages;
}) =>
  hostOnly ? (
    <p>{messages.checkAgain}</p>
  ) : (
    <>
      <p>{local ? messages.tryControls : messages.reloadOrPreview}</p>
      <button type="button" onClick={choose}>
        {messages.chooseFile}
      </button>
    </>
  );

const PreviewTools = ({
  local,
  file,
  load,
  messages
}: {
  local: boolean;
  file: RefObject<HTMLInputElement | null>;
  load: (next: Source) => void;
  messages: ViewerMessages;
}) => {
  if (hostOnly) {
    return null;
  }
  const sourceLabel = local ? messages.localFile : messages.host;
  return (
    <>
      <span className="source">{offline ? messages.offline : sourceLabel}</span>
      <button type="button" onClick={() => file.current?.click()}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 17V5h7l2 3h9v3M3 19l3-8h16l-3 8Z" />
        </svg>
        {messages.openFile}
      </button>
      <input
        hidden
        ref={file}
        type="file"
        accept=".json,application/json"
        aria-label={messages.localDocument}
        onChange={(change) => {
          const picked = change.target.files?.[0];
          change.target.value = "";
          if (picked) {
            load({ kind: "file", file: picked });
          }
        }}
      />
    </>
  );
};

const widthKey = (documentId: string, tableId: string) =>
  JSON.stringify([
    "schema-stage-column-widths",
    location.pathname,
    documentId,
    tableId
  ]);

const readWidths = (key: string) => {
  const widths = new Map<string, number>();
  try {
    const stored = sessionStorage.getItem(key);
    const value: unknown = stored === null ? undefined : JSON.parse(stored);
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      for (const [id, width] of Object.entries(value)) {
        if (typeof width === "number" && Number.isFinite(width)) {
          widths.set(id, width);
        }
      }
    }
  } catch {
    // Width preferences stay in memory when storage is unavailable.
  }
  return widths;
};

const useColumnSizing = (
  stage: StageView,
  disabled: boolean
): SchemaStageProps["columnSizing"] => {
  const [saved, setSaved] = useState<
    ReadonlyMap<string, ReadonlyMap<string, number>>
  >(() => new Map());
  if (
    disabled ||
    hasExpired(stage.expiresAt) ||
    stage.resizableTables === undefined ||
    stage.resizableTables.length === 0
  ) {
    return undefined;
  }
  const documentId = stage.document.id;
  const tables = new Map(
    stage.resizableTables.map((id) => {
      const key = widthKey(documentId, id);
      return [id, saved.get(key) ?? readWidths(key)] as const;
    })
  );
  return {
    documentId,
    tables,
    onChange: ({ tableId, columnId, width }) => {
      if (hasExpired(stage.expiresAt)) {
        return;
      }
      const key = widthKey(documentId, tableId);
      const widths = new Map([
        ...(tables.get(tableId) ?? []),
        [columnId, width]
      ]);
      try {
        sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(widths)));
      } catch {
        // The resize still applies to the currently open document.
      }
      setSaved((previous) => new Map(previous).set(key, widths));
    }
  };
};

const columnListKey = (
  namespace: string,
  documentId: string,
  tableId: string
) => JSON.stringify([namespace, location.pathname, documentId, tableId]);

const readColumnList = (key: string): string[] => {
  try {
    const stored = sessionStorage.getItem(key);
    const value: unknown = stored === null ? undefined : JSON.parse(stored);
    if (Array.isArray(value)) {
      return value.filter(
        (entry): entry is string => typeof entry === "string"
      );
    }
  } catch {
    // Column order stays in memory when storage is unavailable.
  }
  return [];
};

const useColumnList = (
  stage: StageView,
  disabled: boolean,
  authorized: readonly string[] | undefined,
  namespace: string
) => {
  const [saved, setSaved] = useState<ReadonlyMap<string, readonly string[]>>(
    () => new Map()
  );
  if (disabled || hasExpired(stage.expiresAt) || !authorized) {
    return undefined;
  }
  const documentId = stage.document.id;
  const tables = new Map(
    authorized.map((id) => {
      const key = columnListKey(namespace, documentId, id);
      return [id, saved.get(key) ?? readColumnList(key)] as const;
    })
  );
  return {
    documentId,
    tables,
    save: (tableId: string, columns: readonly string[]) => {
      if (hasExpired(stage.expiresAt)) {
        return;
      }
      const key = columnListKey(namespace, documentId, tableId);
      try {
        sessionStorage.setItem(key, JSON.stringify(columns));
      } catch {
        // The current document still uses the accepted order.
      }
      setSaved((previous) => new Map(previous).set(key, columns));
    }
  };
};

const StageContent = ({
  stage,
  locale,
  disabled,
  sendFile,
  onEvent
}: {
  stage: StageView;
  locale: ViewerLocale;
  disabled: boolean;
  sendFile: (selection: FileSubmission) => Promise<boolean>;
  onEvent: SchemaStageProps["onEvent"];
}) => {
  const columnSizing = useColumnSizing(stage, disabled);
  const order = useColumnList(
    stage,
    disabled,
    stage.reorderableTables,
    "schema-stage-column-order"
  );
  const pins = useColumnList(
    stage,
    disabled,
    stage.pinnableTables,
    "schema-stage-column-pins"
  );
  const columnOrdering: SchemaStageProps["columnOrdering"] = order && {
    documentId: order.documentId,
    tables: order.tables,
    onChange: ({ tableId, order: next }) => {
      order.save(tableId, next);
    }
  };
  const columnPinning: SchemaStageProps["columnPinning"] = pins && {
    documentId: pins.documentId,
    tables: pins.tables,
    onChange: ({ tableId, pinned }) => {
      pins.save(tableId, pinned);
    }
  };
  return (
    <SchemaStage
      document={stage.document}
      columnSizing={columnSizing}
      columnOrdering={columnOrdering}
      columnPinning={columnPinning}
      locale={locale}
      slots={hostOnly ? fileSlots(stage, disabled, sendFile) : undefined}
      links={disabled ? undefined : stage.links}
      canCopyGridRange={(documentId, tableId) =>
        !disabled &&
        !hasExpired(stage.expiresAt) &&
        documentId === stage.document.id &&
        stage.clipboardTables?.includes(tableId) === true
      }
      onEvent={onEvent}
    />
  );
};

const Viewer = () => {
  const [locale, setLocale] = useState(initialLocale);
  const messages = viewerMessages[locale];
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const gridRef = useCallback(
    (element: HTMLDivElement | null) =>
      observeGrids(element, messages.scrollHorizontally),
    [messages.scrollHorizontally]
  );
  const file = useRef<HTMLInputElement>(null);
  const active = useRef<ActiveRequest | null>(null);
  const needsReload = useRef(false);
  const visibleSubmit = useRef<HTMLButtonElement | null>(null);
  const [stage, setStage] = useState<StageView | null>(null);
  const [source, setSource] = useState<Source | null>(initial);
  const local = offline || source?.kind !== "host";
  const [last, setLast] = useState<StageEvent>();
  const [status, setStatus] = useState<ViewerStatus>(initialStatus);
  const pending = ["loading", "sending"].includes(status);
  const failed = [
    "invalid",
    "unavailable",
    "unconfirmed",
    "reloadFailed",
    "accessEnded",
    "accessEndedUnconfirmed"
  ].includes(status);
  const paused = () =>
    active.current !== null ||
    pending ||
    (!local && (needsReload.current || (hostOnly && failed)));

  const endAccess = useCallback((reason: AccessEndedError["reason"]) => {
    const resultUnknown =
      needsReload.current ||
      (reason === "expired" && active.current?.kind === "send");
    active.current?.controller.abort();
    active.current = null;
    visibleSubmit.current = null;
    needsReload.current = resultUnknown;
    setStage(null);
    setLast(undefined);
    setStatus(resultUnknown ? "accessEndedUnconfirmed" : "accessEnded");
  }, []);

  useLayoutEffect(() => {
    if (hostOnly && stage?.returnFocus && !pending && !failed) {
      return bindReturnFocus(stage);
    }
    return undefined;
  }, [stage, pending, failed]);

  const expiresAt = stage?.expiresAt;
  const expireStage = (): boolean => {
    if (!hasExpired(expiresAt)) {
      return false;
    }
    endAccess("expired");
    return true;
  };

  const stopExpiredInteraction = (event: SyntheticEvent): boolean => {
    if (!expireStage()) {
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    return true;
  };

  useLayoutEffect(() => {
    if (expiresAt === undefined) {
      return undefined;
    }
    return watchExpiry(expiresAt, () => {
      flushSync(() => {
        endAccess("expired");
      });
    });
  }, [endAccess, expiresAt]);

  useLayoutEffect(() => {
    if (status !== "unconfirmed") {
      return;
    }
    const button = visibleSubmit.current;
    visibleSubmit.current = null;
    if (button && button === document.activeElement) {
      button.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "instant"
      });
    }
  }, [status]);

  const acceptsResponse = useCallback(
    (
      request: ActiveRequest,
      previousExpiry: number | undefined,
      next?: StageView | null
    ): boolean => {
      if (request.controller.signal.aborted) {
        return false;
      }
      if (hasExpired(previousExpiry) || hasExpired(next?.expiresAt)) {
        endAccess("expired");
        return false;
      }
      return true;
    },
    [endAccess]
  );

  const currentExpiry = useEffectEvent(() => expiresAt);

  useEffect(() => {
    if (!source) {
      return undefined;
    }
    const request: ActiveRequest = {
      controller: new AbortController(),
      kind: "read"
    };
    active.current = request;
    const previousExpiry = currentExpiry();
    const read = async () => {
      try {
        const next = await readSource(source, request.controller.signal);
        if (!acceptsResponse(request, previousExpiry, next)) {
          return;
        }
        if (source.kind === "host") {
          needsReload.current = false;
        }
        setStage(next);
        setStatus("idle");
      } catch (error) {
        if (!acceptsResponse(request, previousExpiry)) {
          return;
        }
        if (error instanceof AccessEndedError) {
          endAccess(error.reason);
          return;
        }
        if (source.kind === "host" && needsReload.current) {
          setStatus("reloadFailed");
        } else {
          setStatus(
            error instanceof InvalidDocumentError ? "invalid" : "unavailable"
          );
        }
      }
      active.current = null;
    };
    read().catch(reportError);
    return () => active.current?.controller.abort();
  }, [acceptsResponse, endAccess, source]);

  const load = (next: Source) => {
    if (next === source) {
      return;
    }
    expireStage();
    active.current?.controller.abort();
    setSource(next);
    setLast(undefined);
    setStatus("loading");
    if (next.kind !== "host" || local) {
      setStage(null);
    }
  };

  const sendFile = async (selection: FileSubmission) => {
    if (expireStage() || paused()) {
      return false;
    }
    const request: ActiveRequest = {
      controller: new AbortController(),
      kind: "send"
    };
    active.current = request;
    setStatus("sending");
    try {
      const next = await submitFile(selection, request.controller.signal);
      if (acceptsResponse(request, expiresAt)) {
        location.replace(next);
      }
      return true;
    } catch (error) {
      if (acceptsResponse(request, expiresAt)) {
        if (error instanceof AccessEndedError) {
          endAccess(error.reason);
        } else {
          active.current = null;
          setStatus("idle");
        }
      }
      return false;
    }
  };

  const send = async (event: StageEvent) => {
    if (
      expireStage() ||
      paused() ||
      stage?.document.events.includes(event.event) !== true
    ) {
      return;
    }
    const request: ActiveRequest = {
      controller: new AbortController(),
      kind: "send"
    };
    const { signal } = request.controller;
    active.current = request;
    const button = document.activeElement;
    setStatus("sending");
    try {
      const next = await requestStage(signal, event);
      if (!acceptsResponse(request, expiresAt, next)) {
        return;
      }
      if (next) {
        setStage(next);
      }
      setStatus(next ? "updated" : "received");
    } catch (error) {
      if (!acceptsResponse(request, expiresAt)) {
        return;
      }
      if (error instanceof AccessEndedError) {
        endAccess(error.reason);
        return;
      }
      visibleSubmit.current = visibleFocusedSubmit(button);
      needsReload.current = true;
      setStatus("unconfirmed");
    }
    active.current = null;
  };

  return (
    <>
      <header>
        <div className="bar">
          <div className="brand">
            <svg aria-hidden="true" viewBox="0 0 36 36" width="34" height="34">
              <rect width="36" height="36" rx="10" fill="#142739" />
              <path d="m7 13 11-6 11 6-11 6Z" fill="#acffae" />
              <path
                d="m7 18 11 6 11-6M7 23l11 6 11-6"
                fill="none"
                stroke="#acffae"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
            <span>{hostTitle || "Schema Stage"}</span>
          </div>
          <label className="language">
            {messages.language}
            <select
              value={locale}
              onChange={({ currentTarget }) => {
                const next = currentTarget.value === "ko" ? "ko" : "en";
                setLocale(next);
                try {
                  sessionStorage.setItem(languageKey, next);
                } catch {
                  // The current selection still works when storage is unavailable.
                }
              }}
            >
              <option lang="en" value="en">
                English
              </option>
              <option lang="ko" value="ko">
                한국어
              </option>
            </select>
          </label>
          <PreviewTools
            local={local}
            file={file}
            load={load}
            messages={messages}
          />
          {!offline && (
            <HostButton
              local={local}
              sending={status === "sending"}
              load={load}
              messages={messages}
            />
          )}
        </div>
      </header>
      {offline && <Examples source={source} load={load} messages={messages} />}
      <main>
        {failed && <Failure status={status} messages={messages} />}
        {!offline && local && (
          <p className="privacy">{messages.localPrivacy}</p>
        )}
        {stage ? (
          <div
            ref={gridRef}
            aria-busy={pending}
            onAuxClickCapture={(click) => {
              stopExpiredInteraction(click);
            }}
            onClickCapture={(click) => {
              if (stopExpiredInteraction(click)) {
                return;
              }
              if (
                paused() &&
                click.target instanceof Element &&
                click.target.closest(
                  "button:not(form button[type=button], button[type=reset])"
                )
              ) {
                click.preventDefault();
                click.stopPropagation();
              }
            }}
            onContextMenuCapture={(menu) => {
              stopExpiredInteraction(menu);
            }}
            onSubmitCapture={(submission) => {
              if (stopExpiredInteraction(submission)) {
                return;
              }
              if (paused()) {
                submission.preventDefault();
                submission.stopPropagation();
              }
            }}
          >
            <StageContent
              stage={stage}
              locale={locale}
              disabled={pending || failed}
              sendFile={sendFile}
              onEvent={local ? setLast : send}
            />
          </div>
        ) : (
          !pending && (
            <section className="empty">
              <svg
                aria-hidden="true"
                width="176"
                height="112"
                viewBox="0 0 176 112"
                fill="none"
              >
                <rect
                  x="13"
                  y="10"
                  width="150"
                  height="92"
                  rx="9"
                  fill="var(--paper)"
                  stroke="var(--line)"
                />
                <path
                  d="M13 32h150M67 32v70M80 82h68M80 62h68M80 42h68"
                  stroke="var(--line)"
                />
                <path
                  d="M25 21h28M26 47h25M26 58h16M26 80h21"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <path
                  d="m80 78 16-17 17 7 18-19 16 5"
                  stroke="var(--accent)"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <circle
                  cx="131"
                  cy="49"
                  r="4"
                  fill="var(--paper)"
                  stroke="var(--accent)"
                  strokeWidth="2.5"
                />
              </svg>
              <h1>{local ? messages.previewDocument : messages.noDocument}</h1>
              <EmptyActions
                local={local}
                messages={messages}
                choose={() => file.current?.click()}
              />
            </section>
          )
        )}
        {local && stage && (
          <section className="events">
            <h2>{messages.latestEvent}</h2>
            <pre>
              {last ? JSON.stringify(last, null, 2) : messages.noEvents}
            </pre>
          </section>
        )}
        <output className="feedback" data-pending={pending}>
          {failed ? "" : messages[status]}
        </output>
      </main>
    </>
  );
};

if (root) {
  if (hostOnly) {
    guardHistory(root.dataset.visit);
  }
  createRoot(root).render(<Viewer />);
}
