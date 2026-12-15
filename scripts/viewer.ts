import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

import { parseStageDocument } from "@schema-stage/core";
import { z } from "zod";

import { atlas, selectReading } from "../examples/atlas.ts";
import notes from "../examples/notes.json" with { type: "json" };

const origin = "http://127.0.0.1:4174";
const notesDocument = parseStageDocument(notes);
const signals = atlas.layout.find(
  (node) => node.type === "group" && node.id === "signals"
);
if (signals?.type !== "group") {
  throw new Error("Missing signal controls.");
}
const grid = signals.children.find((node) => node.type === "grid");
const chart = signals.children.find((node) => node.type === "chart");
if (!grid || !chart) {
  throw new Error("Missing signal controls.");
}
const cells = new Set(
  grid.cells.filter((cell) => cell.disabled !== true).map((cell) => cell.id)
);
const points = new Set(
  chart.points
    .filter((point) => point.disabled !== true)
    .map((point) => point.id)
);
const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml"
};

const submission = z.strictObject({
  type: z.literal("submit"),
  event: z.literal("save"),
  source: z.literal("entry"),
  values: z.strictObject({
    subject: z.string().optional(),
    notes: z.string().refine((text) => {
      const { length } = text.match(/./gsu) ?? [];
      return length >= 3 && length <= 120;
    }),
    pinned: z.boolean(),
    reviewed: z.literal(true)
  })
});

const selection = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("select"),
    event: z.literal("select-cell"),
    source: z.literal("readings"),
    cell: z.string().refine((id) => cells.has(id))
  }),
  z.strictObject({
    type: z.literal("point"),
    event: z.literal("select-peak"),
    source: z.literal("peaks"),
    point: z.string().refine((id) => points.has(id))
  }),
  z.strictObject({
    type: z.literal("action"),
    event: z.literal("reset"),
    source: z.literal("reset")
  })
]);

const handleEvent = async (
  request: IncomingMessage,
  nested: boolean,
  reply: (status: number, body?: string, type?: string) => void
) => {
  if (
    request.headers.origin !== origin ||
    request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !==
      "application/json"
  ) {
    reply(403, "Request rejected.");
    return;
  }
  try {
    request.setEncoding("utf-8");
    let body = "";
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 16_384) {
        reply(413, "Request too large.");
        return;
      }
    }
    const event: unknown = JSON.parse(body);
    if (nested) {
      submission.parse(event);
      reply(204);
      return;
    }
    const action = selection.parse(event);
    let document = atlas;
    if (action.type !== "action") {
      document = selectReading(
        action.type === "select" ? action.cell : action.point
      );
    }
    reply(
      200,
      JSON.stringify(parseStageDocument(document)),
      "application/json"
    );
  } catch {
    reply(400, "Invalid event.");
  }
};

const serve = async (request: IncomingMessage, response: ServerResponse) => {
  const [pathname] = (request.url ?? "/").split("?");
  const nested = pathname.startsWith("/notes/");
  const route = nested ? pathname.slice("/notes".length) : pathname;
  const reply = (
    status: number,
    body = "",
    type = "text/plain; charset=utf-8"
  ) => {
    response.writeHead(status, {
      "Content-Type": type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(body);
  };
  if (request.method === "GET" && route === "/stage.json") {
    reply(
      200,
      JSON.stringify(nested ? notesDocument : atlas),
      "application/json"
    );
    return;
  }
  if (request.method === "POST" && route === "/events") {
    await handleEvent(request, nested, reply);
    return;
  }
  if (
    request.method === "GET" &&
    (route === "/" || /^\/assets\/[\w.-]+$/u.test(route))
  ) {
    const file = route === "/" ? "index.html" : route.slice(1);
    try {
      const content = await readFile(
        new URL(`../apps/viewer/dist/${file}`, import.meta.url)
      );
      response.writeHead(200, {
        "Content-Security-Policy":
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'",
        "Content-Type":
          contentTypes[path.extname(file)] ?? "application/octet-stream",
        "X-Content-Type-Options": "nosniff"
      });
      response.end(content);
      return;
    } catch {
      reply(404, "Build the viewer first.");
      return;
    }
  }
  reply(404, "Not found.");
};

createServer((request, response) => {
  serve(request, response).catch(response.destroy.bind(response));
}).listen(4174, "127.0.0.1", () => {
  process.stdout.write(`Viewer host: ${origin}/ and ${origin}/notes/\n`);
});
