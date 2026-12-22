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
import { bindReturnFocus, guardHistory } from "./navigation";

import "@schema-stage/react/style.css";
import "./viewer.css";

type Source =
  | { kind: "host" }
  | { kind: "file"; file: File }
  | { kind: "example"; label: string; text: string };

const offline = import.meta.env.MODE === "offline";
const root = document.querySelector<HTMLElement>("#root");
const hostOnly = !offline && root?.dataset.hostOnly !== undefined;
const hostTitle = hostOnly ? document.title.trim() : "";
const examples = offline
  ? ([
      { kind: "example", label: "Matrix", text: matrix },
      { kind: "example", label: "Notes", text: notes },
      { kind: "example", label: "Timeline", text: timeline }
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

const messages = {
  idle: "",
  loading: "Loading document…",
  sending: "Sending… Other actions are paused.",
  updated: "Updated",
  received: "Received",
  invalid: "Invalid Stage document.",
  unavailable: "Could not load the document.",
  unconfirmed: "Could not confirm the result.",
  reloadFailed: "Reload failed. The result is still unknown.",
  accessEnded: "Access to this view ended.",
  accessEndedUnconfirmed:
    "Access to this view ended. The result is still unknown."
};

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
  load
}: {
  source: Source | null;
  load: (next: Source) => void;
}) => (
  <div className="examples">
    <fieldset aria-label="Examples">
      {examples?.map((example) => (
        <button
          key={example.label}
          type="button"
          aria-pressed={source === example}
          onClick={() => {
            load(example);
          }}
        >
          {example.label}
        </button>
      ))}
    </fieldset>
    <p>Files stay in this tab. See events below.</p>
  </div>
);

const HostButton = ({
  local,
  sending,
  load
}: {
  local: boolean;
  sending: boolean;
  load: (next: Source) => void;
}) => {
  const label = local ? "Return to host" : "Reload document";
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

const Failure = ({ status }: { status: keyof typeof messages }) => {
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
        ? " Use Reload document to check again, or reload the page to sign in."
        : uncertain && " Sending paused. Use Reload document."}
    </p>
  );
};

const EmptyActions = ({
  local,
  choose
}: {
  local: boolean;
  choose: () => void;
}) =>
  hostOnly ? (
    <p>Use Reload document to check again.</p>
  ) : (
    <>
      <p>
        {local
          ? "Open a Stage JSON file to try its controls and inspect events."
          : "Reload the document or open a local JSON file to preview it."}
      </p>
      <button type="button" onClick={choose}>
        Choose JSON file
      </button>
    </>
  );

const PreviewTools = ({
  local,
  file,
  load
}: {
  local: boolean;
  file: RefObject<HTMLInputElement | null>;
  load: (next: Source) => void;
}) => {
  if (hostOnly) {
    return null;
  }
  const sourceLabel = local ? "Local file" : "Host";
  return (
    <>
      <span className="source">
        {offline ? "Offline preview" : sourceLabel}
      </span>
      <button type="button" onClick={() => file.current?.click()}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 17V5h7l2 3h9v3M3 19l3-8h16l-3 8Z" />
        </svg>
        Open file
      </button>
      <input
        hidden
        ref={file}
        type="file"
        accept=".json,application/json"
        aria-label="Local document"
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

const StageContent = ({
  stage,
  disabled,
  sendFile,
  onEvent
}: {
  stage: StageView;
  disabled: boolean;
  sendFile: (selection: FileSubmission) => Promise<boolean>;
  onEvent: SchemaStageProps["onEvent"];
}) => (
  <SchemaStage
    document={stage.document}
    slots={hostOnly ? fileSlots(stage, disabled, sendFile) : undefined}
    links={disabled ? undefined : stage.links}
    onEvent={onEvent}
  />
);

const Viewer = () => {
  const file = useRef<HTMLInputElement>(null);
  const active = useRef<ActiveRequest | null>(null);
  const needsReload = useRef(false);
  const visibleSubmit = useRef<HTMLButtonElement | null>(null);
  const [stage, setStage] = useState<StageView | null>(null);
  const [source, setSource] = useState<Source | null>(initial);
  const local = offline || source?.kind !== "host";
  const [last, setLast] = useState<StageEvent>();
  const [status, setStatus] = useState<keyof typeof messages>(initialStatus);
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
          <PreviewTools local={local} file={file} load={load} />
          {!offline && (
            <HostButton
              local={local}
              sending={status === "sending"}
              load={load}
            />
          )}
        </div>
      </header>
      {offline && <Examples source={source} load={load} />}
      <main>
        {failed && <Failure status={status} />}
        {!offline && local && (
          <p className="privacy">
            Local preview · Files and events stay in this tab.
          </p>
        )}
        {stage ? (
          <div
            ref={observeGrids}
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
              <h1>{local ? "Preview a document" : "No document available"}</h1>
              <EmptyActions
                local={local}
                choose={() => file.current?.click()}
              />
            </section>
          )
        )}
        {local && stage && (
          <section className="events">
            <h2>Latest event</h2>
            <pre>{last ? JSON.stringify(last, null, 2) : "No events yet."}</pre>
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
