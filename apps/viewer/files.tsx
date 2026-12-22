import type { ReactElement } from "react";
import { useState } from "react";

import { AccessEndedError } from "./expiry";
import { hostPath } from "./host";
import type { FileBinding, StageView } from "./host";

type Selection = Exclude<FileBinding, { kind: "download" }>;
export interface FileSubmission {
  binding: Selection;
  file: File;
  choice: string;
}

const destination = (response: Response) => {
  if (response.status === 401 || response.status === 403) {
    throw new AccessEndedError("denied");
  }
  return hostPath.parse(response.headers.get("Location"));
};

const ready = async (
  response: Response,
  options: RequestInit & { signal: AbortSignal }
): Promise<Response> => {
  if (response.status !== 202) {
    return response;
  }
  const next = destination(response);
  const delay = Number(response.headers.get("Retry-After"));
  if (!Number.isInteger(delay) || delay < 1 || delay > 45) {
    throw new Error("Expected a retry interval in seconds.");
  }
  const { signal } = options;
  signal.throwIfAborted();
  const { promise, resolve } = Promise.withResolvers<undefined>();
  const finish = () => {
    resolve(undefined);
  };
  const timeout = window.setTimeout(finish, delay * 1000);
  signal.addEventListener("abort", finish, { once: true });
  await promise;
  signal.removeEventListener("abort", finish);
  window.clearTimeout(timeout);
  signal.throwIfAborted();
  return await ready(await fetch(next, options), options);
};

export const submitFile = async (
  { binding, file, choice }: FileSubmission,
  signal: AbortSignal
) => {
  if (
    file.size === 0 ||
    (binding.kind === "upload" && file.size > binding.maxBytes)
  ) {
    throw new Error("Invalid file size.");
  }
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const sha256 = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  const body =
    binding.kind === "digest"
      ? { ...binding.values, sha256 }
      : {
          ...(binding.choice && { [binding.choice.name]: choice }),
          name: file.name,
          size: file.size,
          sha256
        };
  const options = {
    cache: "no-store",
    credentials: "same-origin",
    mode: "same-origin",
    redirect: "error",
    referrerPolicy: "origin",
    signal: AbortSignal.any([signal, AbortSignal.timeout(45_000)])
  } satisfies RequestInit;
  let response = await fetch(binding.action, {
    ...options,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (binding.kind === "upload") {
    response = await ready(response, options);
    if (response.status === 201) {
      response = await fetch(destination(response), {
        ...options,
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: file
      });
    }
  }
  const next = destination(response);
  if (response.status !== 204) {
    throw new Error("Expected a completed file operation.");
  }
  return next;
};

type Submit = (selection: FileSubmission) => Promise<boolean>;
const FileForm = ({
  binding,
  disabled,
  submit
}: {
  binding: FileBinding;
  disabled: boolean;
  submit: Submit;
}) => {
  const [failed, setFailed] = useState(false);
  if (binding.kind === "download") {
    return (
      <form action={binding.action} method="post">
        <button type="submit" className="stage-button" disabled={disabled}>
          {binding.submit}
        </button>
      </form>
    );
  }
  const field = binding.kind === "upload" ? binding.choice : undefined;
  return (
    <form
      className="stage-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const file = form.get("file");
        const choice = form.get("choice");
        if (!disabled && file instanceof File) {
          setFailed(false);
          const send = async () => {
            const sent = await submit({
              binding,
              file,
              choice: typeof choice === "string" ? choice : ""
            });
            setFailed(!sent);
          };
          send().catch(reportError);
        }
      }}
    >
      {field && (
        <label className="stage-field">
          {field.label}
          <select name="choice" disabled={disabled} required>
            {field.options.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="stage-field">
        {binding.label}
        <input type="file" name="file" disabled={disabled} required />
      </label>
      <div className="stage-actions">
        <button type="submit" className="stage-submit" disabled={disabled}>
          {binding.submit}
        </button>
      </div>
      {failed && (
        <p role="alert" className="stage-error">
          {binding.failure}
        </p>
      )}
    </form>
  );
};

export const fileSlots = (
  stage: StageView,
  disabled: boolean,
  submit: Submit
) => {
  if (!stage.files) {
    return undefined;
  }
  const content = new Map<string, ReactElement>();
  for (const [slot, binding] of Object.entries(stage.files)) {
    content.set(
      slot,
      <FileForm
        key={binding.action}
        binding={binding}
        disabled={disabled}
        submit={submit}
      />
    );
  }
  return { documentId: stage.document.id, content };
};
