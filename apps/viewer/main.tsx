import type { StageDocument, StageEvent } from "@schema-stage/core";
import { SchemaStage } from "@schema-stage/react";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";

import { observeGrids } from "./grids";
import { InvalidDocumentError, parseDocument, requestStage } from "./host";

import "@schema-stage/react/style.css";
import "./viewer.css";

z.config({ jitless: true });

const localStart = location.hash === "#local";

const messages = {
  idle: "",
  loading: "Loading document…",
  sending: "Sending… Other actions are paused.",
  updated: "Updated",
  received: "Received",
  invalid: "Invalid Stage document.",
  unavailable: "Could not load the document.",
  unconfirmed:
    "Could not confirm the result. Reload to check before trying again.",
};

const Viewer = () => {
  const file = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const [stage, setStage] = useState<StageDocument | null>(null);
  const [source, setSource] = useState<{ file?: File } | null>(
    localStart ? null : {}
  );
  const local = source === null || Boolean(source.file);
  const [last, setLast] = useState<StageEvent>();
  const [status, setStatus] = useState<keyof typeof messages>(
    localStart ? "idle" : "loading"
  );
  const pending = ["loading", "sending"].includes(status);
  const failed = ["invalid", "unavailable", "unconfirmed"].includes(status);

  useEffect(() => {
    if (!source) {
      return;
    }
    const request = new AbortController();
    active.current = request;
    const read = async () => {
      try {
        const next = source.file
          ? parseDocument(await source.file.text())
          : await requestStage(request.signal);
        if (!request.signal.aborted) {
          setStage(next);
          setStatus("idle");
        }
      } catch (error_) {
        if (!request.signal.aborted) {
          setStatus(
            error_ instanceof InvalidDocumentError ? "invalid" : "unavailable"
          );
        }
      }
      if (!request.signal.aborted) {
        active.current = null;
      }
    };
    void read();
    return () => active.current?.abort();
  }, [source]);

  const load = (picked?: File) => {
    active.current?.abort();
    setSource({ file: picked });
    setLast(undefined);
    setStatus("loading");
    if (picked || local) {
      setStage(null);
    }
  };

  const send = async (event: StageEvent) => {
    if (active.current || !stage?.events.includes(event.event)) {
      return;
    }
    const request = new AbortController();
    active.current = request;
    setStatus("sending");
    try {
      const next = await requestStage(request.signal, event);
      if (request.signal.aborted) {
        return;
      }
      if (next) {
        setStage(next);
      }
      setStatus(next ? "updated" : "received");
    } catch (error_) {
      if (request.signal.aborted) {
        return;
      }
      active.current = null;
      setStatus("unconfirmed");
      if (event.type === "submit") {
        throw error_;
      }
      return;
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
            Schema Stage
          </div>
          <span className="source">{local ? "Local file" : "Host"}</span>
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
                load(picked);
              }
            }}
          />
          <button
            type="button"
            aria-label={local ? "Return to host" : "Reload document"}
            aria-disabled={status === "sending" || undefined}
            title={local ? "Return to host" : "Reload document"}
            onClick={() => {
              if (status === "sending") {
                return;
              }
              if (location.hash === "#local") {
                history.replaceState(
                  null,
                  "",
                  location.pathname + location.search
                );
              }
              load();
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d={
                  local
                    ? "M9 5 3 11l6 6M3 11h12a5 5 0 0 1 0 10h-3"
                    : "M20 10a8 8 0 1 0-1 7M20 4v6h-6"
                }
              />
            </svg>
          </button>
        </div>
      </header>
      <main>
        {failed && <p role="alert">{messages[status]}</p>}
        {local && (
          <p className="privacy">
            Local preview · Files and events stay in this tab.
          </p>
        )}
        {stage ? (
          <div
            ref={observeGrids}
            aria-busy={pending}
            onClickCapture={(click) => {
              if (
                active.current &&
                click.target instanceof Element &&
                click.target.closest(
                  "button:not(form button[type=button], button[type=reset])"
                )
              ) {
                click.preventDefault();
                click.stopPropagation();
              }
            }}
            onSubmitCapture={(submission) => {
              if (active.current) {
                submission.preventDefault();
                submission.stopPropagation();
              }
            }}
          >
            <SchemaStage document={stage} onEvent={local ? setLast : send} />
          </div>
        ) : (
          !pending && (
            <section className="empty">
              <h1>{local ? "Preview a document" : "No document available"}</h1>
              <p>
                {local
                  ? "Open a Stage JSON file to try its controls and inspect events."
                  : "Reload the document or open a local JSON file to preview it."}
              </p>
              <button type="button" onClick={() => file.current?.click()}>
                Choose JSON file
              </button>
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

const root = document.querySelector("#root");
if (root) {
  createRoot(root).render(<Viewer />);
}
