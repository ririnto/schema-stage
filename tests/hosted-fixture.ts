import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isDeepStrictEqual } from "node:util";

import type {
  StageDocument,
  StageEvent,
  StageNode,
  StageValues
} from "@schema-stage/core";

const mount = "/desk/";
const detail = "/desk/atlas/";
const download = "/desk/register.csv";
const cookie = "test-session=desk";
const dist = new URL("../apps/viewer/dist/", import.meta.url);

const base = {
  version: 1,
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: {}
  },
  events: [],
  data: {}
} satisfies Partial<StageDocument>;

const title = (value: string): StageNode => ({
  type: "text",
  id: "title",
  variant: "title",
  value
});

const exportRegister: StageNode = {
  type: "link",
  id: "export",
  label: "Download register",
  destination: "register"
};

const action = (source: string, event = source): StageEvent => ({
  type: "action",
  source,
  event
});
const submit = (source: string, values: StageValues): StageEvent => ({
  type: "submit",
  source,
  event: source,
  values
});

const headings = {
  all: "Library desk",
  open: "Open loans",
  next: "More open loans"
};

const desk = (view: "all" | "open" | "next"): StageDocument => ({
  ...base,
  id: "desk",
  events: ["filter", "page", "restore-links"],
  schema: {
    ...base.schema,
    properties: {
      status: {
        type: "string",
        title: "Loan status",
        oneOf: [
          { const: "all", title: "All loans" },
          { const: "open", title: "Open loans" }
        ]
      }
    },
    required: ["status"]
  },
  data: { status: view === "all" ? "all" : "open" },
  layout: [
    title(headings[view]),
    {
      type: "form",
      id: "filter",
      title: "Filter loans",
      fields: [{ ref: "#/properties/status" }],
      event: "filter",
      submit: "Apply filter"
    },
    {
      type: "link",
      id: "atlas",
      label: "Atlas of Mosses",
      destination: "atlas"
    },
    exportRegister,
    {
      type: "link",
      id: "unapproved",
      label: "Unapproved guide",
      destination: "guide"
    },
    {
      type: "table",
      id: "catalogue",
      title: "Catalogue",
      columns: [{ id: "title", label: "Title" }],
      rows: [
        {
          id: "atlas",
          cells: [{ value: "Open atlas record", destination: "atlas" }]
        },
        {
          id: "unapproved",
          cells: [{ value: "External catalogue", destination: "guide" }]
        }
      ]
    },
    view === "next"
      ? {
          type: "button",
          id: "current",
          label: "Refresh links",
          event: "restore-links"
        }
      : { type: "button", id: "after-map", label: "Next page", event: "page" }
  ]
});

const record = (returned: boolean): StageDocument => ({
  ...base,
  id: "atlas-record",
  events: returned ? ["acknowledge"] : ["return"],
  schema: {
    ...base.schema,
    properties: {
      reviewed: {
        type: "boolean",
        title: "I checked the return",
        const: true
      }
    },
    required: ["reviewed"]
  },
  layout: [
    title("Atlas of Mosses record"),
    { type: "text", id: "catalogue", value: "Catalogue number 12" },
    exportRegister,
    returned
      ? {
          type: "status",
          id: "result",
          label: "Return recorded",
          live: { mode: "polite", name: "Loan status" }
        }
      : {
          type: "form",
          id: "return",
          title: "Record return",
          fields: [{ ref: "#/properties/reviewed" }],
          submit: "Record return",
          event: "return"
        },
    ...(returned
      ? [
          {
            type: "button",
            id: "acknowledge",
            label: "Acknowledge",
            event: "acknowledge"
          } as const
        ]
      : [])
  ]
});

const approved = (document: StageDocument) => ({
  version: 1,
  document,
  returnFocus: { book: "atlas" },
  links: {
    atlas: detail,
    register: download,
    guide: "https://example.invalid/guide"
  }
});

type ReadMode = "normal" | "empty" | "unavailable" | "unexpected" | "reserved";
interface ViewerPage {
  title?: string;
  hostOnly?: boolean;
}

const readBody = async (request: IncomingMessage) => {
  let body = "";
  request.setEncoding("utf-8");
  for await (const chunk of request) {
    body += chunk;
  }
  return body;
};

const respond =
  (response: ServerResponse) =>
  (
    status: number,
    body: string | Buffer = "",
    headers: Record<string, string> = {}
  ) => {
    response.writeHead(status, {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers
    });
    response.end(body);
  };
type Reply = ReturnType<typeof respond>;

const jsonReply =
  (reply: Reply, expiresAt: string | undefined) => (body: unknown) => {
    reply(200, JSON.stringify(body), {
      "Content-Type": "application/json; charset=utf-8",
      ...(expiresAt === undefined
        ? {}
        : { "Schema-Stage-Expires-At": expiresAt })
    });
  };

export const startDesk = async () => {
  const events: unknown[] = [];
  const leaves: string[] = [];
  let view: Parameters<typeof desk>[0] = "all";
  let returned = false;
  let readMode: ReadMode = "normal";
  let sessionDenial: 401 | 403 | undefined;
  let expiresAt: string | undefined;
  let nextEventHold:
    | { gate: EventTarget; released: Promise<unknown[]> }
    | undefined;
  const html = await readFile(new URL("index.html", dist), "utf-8");
  let shell = html.replace('id="root"', 'id="root" data-host-only');
  const setViewerPage = ({ title: pageTitle, hostOnly = true }: ViewerPage) => {
    const page =
      pageTitle === undefined
        ? html
        : html.replace(
            /<title>[^<]*<\/title>/u,
            () => `<title>${pageTitle}</title>`
          );
    shell = hostOnly
      ? page.replace('id="root"', 'id="root" data-host-only')
      : page;
  };
  const readStage = (isDetail: boolean, reply: Reply) => {
    const json = jsonReply(reply, expiresAt);
    const document = approved(isDetail ? record(returned) : desk(view));
    if (readMode === "unavailable") {
      reply(503);
    } else if (readMode === "empty") {
      reply(204);
    } else if (readMode === "unexpected") {
      json({ ...document, unexpected: true });
    } else if (readMode === "reserved") {
      json({
        ...document,
        links: { ...document.links, constructor: download }
      });
    } else {
      json(document);
    }
  };

  const receiveEvent = async (
    request: IncomingMessage,
    isDetail: boolean,
    reply: Reply
  ) => {
    if (
      request.headers.origin !== `http://${request.headers.host}` ||
      request.headers["content-type"] !== "application/json"
    ) {
      reply(403);
      return;
    }
    const body = await readBody(request);
    const event: unknown = JSON.parse(body);
    events.push(event);
    const held = nextEventHold;
    nextEventHold = undefined;
    if (held) {
      held.gate.dispatchEvent(new Event("received"));
      await held.released;
    }
    const json = jsonReply(reply, expiresAt);
    if (
      !isDetail &&
      isDeepStrictEqual(event, submit("filter", { status: "open" }))
    ) {
      view = "open";
      json(approved(desk(view)));
    } else if (
      !isDetail &&
      view === "open" &&
      isDeepStrictEqual(event, action("after-map", "page"))
    ) {
      view = "next";
      json(desk(view));
    } else if (
      !isDetail &&
      view === "next" &&
      isDeepStrictEqual(event, action("current", "restore-links"))
    ) {
      json(approved(desk(view)));
    } else if (
      isDetail &&
      !returned &&
      isDeepStrictEqual(event, submit("return", { reviewed: true }))
    ) {
      returned = true;
      reply(503);
    } else if (
      isDetail &&
      returned &&
      isDeepStrictEqual(event, action("acknowledge"))
    ) {
      reply(204);
    } else {
      reply(400);
    }
    held?.gate.dispatchEvent(new Event("responded"));
  };

  const requireSession = (
    request: IncomingMessage,
    route: string,
    reply: Reply
  ) => {
    const { method } = request;
    if (route === "/sign-in" && method === "GET") {
      reply(
        200,
        '<!doctype html><title>Library sign-in</title><form method="post"><button>Start test session</button></form>',
        { "Content-Type": "text/html" }
      );
      return false;
    }
    if (route === "/sign-in" && method === "POST") {
      sessionDenial = undefined;
      reply(303, "", {
        Location: `${mount}#local`,
        "Set-Cookie": `${cookie}; HttpOnly; SameSite=Strict; Path=/`
      });
      return false;
    }
    if (sessionDenial || request.headers.cookie !== cookie) {
      if (method === "GET" && (route === mount || route === detail)) {
        reply(303, "", { Location: "/sign-in" });
      } else {
        reply(sessionDenial ?? 401);
      }
      return false;
    }
    return true;
  };

  const serveShell = (isDetail: boolean, reply: Reply) => {
    const entry = isDetail
      ? shell.replace(
          "data-host-only",
          'data-host-only data-visit="desk-visit"'
        )
      : shell;
    reply(200, entry, {
      "Content-Type": "text/html",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'"
    });
  };

  const serveAsset = async (local: string, reply: Reply) => {
    const asset = /^assets\/(?<file>[\w.-]+\.(?:js|css))$/u.exec(local)?.groups
      ?.file;
    if (asset !== undefined) {
      const type = asset.endsWith(".js") ? "text/javascript" : "text/css";
      reply(200, await readFile(new URL(local, dist)), {
        "Content-Type": type
      });
      return true;
    }
    return false;
  };

  const serve = async (request: IncomingMessage, response: ServerResponse) => {
    const { method, url } = request;
    const route = new URL(url ?? "/", "http://localhost").pathname;
    const reply = respond(response);
    if (!requireSession(request, route, reply)) {
      return;
    }
    const isDetail = route.startsWith(detail);
    const local = route.slice(isDetail ? detail.length : mount.length);
    if (method === "GET" && (route === mount || route === detail)) {
      serveShell(isDetail, reply);
      return;
    }
    if (method === "GET" && route === download) {
      reply(200, "title\nAtlas of Mosses\n", {
        "Content-Type": "text/csv",
        "Content-Disposition": 'attachment; filename="register.csv"'
      });
      return;
    }
    if (
      method === "GET" &&
      route.startsWith(mount) &&
      (await serveAsset(local, reply))
    ) {
      return;
    }
    if (method === "POST" && route === `${detail}leave`) {
      leaves.push(await readBody(request));
      reply(204);
    } else if (method === "GET" && local === "stage.json") {
      readStage(isDetail, reply);
    } else if (method === "POST" && local === "events") {
      await receiveEvent(request, isDetail, reply);
    } else {
      reply(404);
    }
  };

  const server = createServer((request, response) => {
    serve(request, response).catch(response.destroy.bind(response));
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new TypeError("Expected a TCP address.");
  }
  const origin = `http://127.0.0.1:${address.port}`;
  return {
    url: origin + mount,
    leaves,
    events,
    expireSession: (status: 401 | 403 = 401) => {
      sessionDenial = status;
    },
    setViewExpiry: (next?: string) => {
      expiresAt = next;
    },
    holdNextEvent: () => {
      const gate = new EventTarget();
      nextEventHold = { gate, released: once(gate, "release") };
      return {
        received: once(gate, "received"),
        responded: once(gate, "responded"),
        release: () => {
          gate.dispatchEvent(new Event("release"));
        }
      };
    },
    setReadMode: (next: ReadMode) => {
      readMode = next;
    },
    setViewerPage,
    close: () => {
      server.close();
    }
  };
};
