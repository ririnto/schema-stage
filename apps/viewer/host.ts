import { parseStageDocument } from "@schema-stage/core";
import type { StageDocument, StageEvent } from "@schema-stage/core";

export class InvalidDocumentError extends Error {
  constructor() {
    super("The response is not a valid Stage document.");
    this.name = "InvalidDocumentError";
  }
}

export const parseDocument = (text: string): StageDocument => {
  try {
    return parseStageDocument(JSON.parse(text));
  } catch {
    throw new InvalidDocumentError();
  }
};

export const requestStage = async (
  signal: AbortSignal,
  event?: StageEvent
): Promise<StageDocument | null> => {
  const response = await fetch(event ? "./events" : "./stage.json", {
    method: event ? "POST" : "GET",
    ...(event && {
      body: JSON.stringify(event),
      headers: { "Content-Type": "application/json" },
    }),
    cache: "no-store",
    credentials: "same-origin",
    mode: "same-origin",
    referrerPolicy: "origin",
    redirect: "error",
    signal,
  });
  if (response.status === 204) {
    return null;
  }
  if (response.status !== 200) {
    throw new Error(`Request failed (${response.status}).`);
  }
  if (
    response.headers
      .get("content-type")
      ?.split(";", 1)[0]
      ?.trim()
      .toLowerCase() !== "application/json"
  ) {
    throw new InvalidDocumentError();
  }
  return parseDocument(await response.text());
};
