import { parseStageDocument } from "@schema-stage/core";
import type { StageDocument, StageEvent } from "@schema-stage/core";
import documentSchema from "@schema-stage/core/schema.json" with { type: "json" };
import { z } from "zod";

import { AccessEndedError, hasExpired } from "./expiry";

export interface StageView {
  document: StageDocument;
  expiresAt?: number;
  clipboardTables?: readonly string[];
  resizableTables?: readonly string[];
  reorderableTables?: readonly string[];
  pinnableTables?: readonly string[];
  files?: Record<string, FileBinding>;
  returnFocus?: Record<string, string>;
  links?: ReadonlyMap<string, { href: string }>;
}

const destination = z
  .string()
  .regex(new RegExp(documentSchema.$defs.Identifier.pattern, "u"));
export const hostPath = z
  .string()
  .refine(
    (href) =>
      href.startsWith("/") &&
      !href.startsWith("//") &&
      !/[\s\\\p{Cc}]/u.test(href) &&
      URL.parse(href, location.origin)?.origin === location.origin
  );
const fileAction = { action: hostPath, submit: z.string().min(1) };
const selection = {
  ...fileAction,
  label: z.string().min(1),
  failure: z.string().min(1)
};
const fileBinding = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("download"), ...fileAction }),
  z.strictObject({
    kind: z.literal("digest"),
    ...selection,
    values: z.record(destination, z.string()).optional()
  }),
  z.strictObject({
    kind: z.literal("upload"),
    ...selection,
    maxBytes: z.int().positive(),
    choice: z
      .strictObject({
        name: destination.refine(
          (name) => !["name", "size", "sha256"].includes(name)
        ),
        label: z.string().min(1),
        options: z
          .array(
            z.strictObject({
              value: z.string().min(1),
              label: z.string().min(1)
            })
          )
          .min(1)
      })
      .optional()
  })
]);
export type FileBinding = z.infer<typeof fileBinding>;
const hostResponse = z.strictObject({
  version: z.literal(1),
  document: z.unknown(),
  clipboardTables: z.array(destination).optional(),
  resizableTables: z.array(destination).optional(),
  reorderableTables: z.array(destination).optional(),
  pinnableTables: z.array(destination).optional(),
  files: z.record(destination, fileBinding).optional(),
  returnFocus: z.record(destination, destination).optional(),
  links: z
    .unknown()
    .refine(
      (value): value is Record<string, unknown> =>
        typeof value === "object" && value !== null && !Array.isArray(value)
    )
    .optional()
});
const binding = z.tuple([destination, z.string()]);

const responseExpiry = (response: Response): number | undefined => {
  const header = response.headers.get("Schema-Stage-Expires-At");
  if (header === null) {
    return undefined;
  }
  const expiresAt = Number(header);
  if (
    !/^\d+$/u.test(header) ||
    !Number.isSafeInteger(expiresAt) ||
    hasExpired(expiresAt)
  ) {
    throw new AccessEndedError("expired");
  }
  return expiresAt;
};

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

const parseHostResponse = (text: string): StageView => {
  try {
    const value: unknown = JSON.parse(text);
    if (
      value === null ||
      typeof value !== "object" ||
      !Object.hasOwn(value, "document")
    ) {
      return { document: parseStageDocument(value) };
    }
    const response = hostResponse.parse(value);
    const links = new Map<string, { href: string }>();
    for (const entry of Object.entries(response.links ?? {})) {
      const [id, href] = binding.parse(entry);
      if (hostPath.safeParse(href).success) {
        links.set(id, { href });
      }
    }
    return {
      document: parseStageDocument(response.document),
      links,
      clipboardTables: response.clipboardTables,
      resizableTables: response.resizableTables,
      reorderableTables: response.reorderableTables,
      pinnableTables: response.pinnableTables,
      files: response.files,
      returnFocus: response.returnFocus
    };
  } catch {
    throw new InvalidDocumentError();
  }
};

export const requestStage = async (
  signal: AbortSignal,
  event?: StageEvent
): Promise<StageView | null> => {
  const response = await fetch(event ? "./events" : "./stage.json", {
    method: event ? "POST" : "GET",
    ...(event && {
      body: JSON.stringify(event),
      headers: { "Content-Type": "application/json" }
    }),
    cache: "no-store",
    credentials: "same-origin",
    mode: "same-origin",
    referrerPolicy: "origin",
    redirect: "error",
    signal
  });
  if (response.status === 401 || response.status === 403) {
    throw new AccessEndedError("denied");
  }
  if (response.status === 204) {
    return null;
  }
  if (response.status !== 200) {
    throw new Error(`Request failed (${response.status}).`);
  }
  const expiresAt = responseExpiry(response);
  if (
    response.headers
      .get("content-type")
      ?.split(";", 1)[0]
      ?.trim()
      .toLowerCase() !== "application/json"
  ) {
    throw new InvalidDocumentError();
  }
  try {
    return { ...parseHostResponse(await response.text()), expiresAt };
  } catch (error) {
    if (hasExpired(expiresAt)) {
      throw new AccessEndedError("expired");
    }
    throw error;
  }
};
