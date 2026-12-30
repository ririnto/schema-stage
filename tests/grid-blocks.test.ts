import { parseStageDocument } from "@schema-stage/core";
import type { StageNode } from "@schema-stage/core";
import { expect, test } from "vitest";

import { GridBlocks } from "../packages/web/src/grid-blocks.js";
import type {
  GridBlockPolicyView,
  GridBlockRequest,
  GridBlockResponse,
  GridBlockSource
} from "../packages/web/src/grid-blocks.js";

const document = parseStageDocument({
  id: "stock",
  version: 1,
  events: ["inspect"],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: {}
  },
  data: {},
  layout: [
    {
      type: "table",
      id: "items",
      title: "Stock",
      dataGrid: { pageSize: 2 },
      columns: [{ id: "name", label: "Name" }],
      actionsLabel: "Actions",
      rows: []
    }
  ]
});
const [table] = document.layout;
if (table.type !== "table") {
  throw new Error("Missing test table");
}
const rows = (ids: string[]): Extract<StageNode, { type: "table" }>["rows"] =>
  ids.map((id) => ({
    id,
    cells: [{ value: id }],
    actions: [{ label: "Inspect", event: "inspect" }]
  }));

const pending = () => {
  const requests: {
    request: GridBlockRequest;
    resolve: (response: GridBlockResponse) => void;
    reject: (reason: Error) => void;
  }[] = [];
  const load: GridBlockSource["load"] = async (request) =>
    // oxlint-disable-next-line promise/avoid-new -- A deferred response lets the test control host completion independently of the renderer.
    await new Promise<GridBlockResponse>((resolve, reject) => {
      requests.push({ request, resolve, reject });
    });
  return { requests, load };
};
const policy = (
  source: GridBlockSource,
  current: GridBlockPolicyView["current"] = () => true
): GridBlockPolicyView => ({
  documentId: "stock",
  document,
  tables: new Map([["items", source]]),
  current
});
const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
};
const response = (
  request: GridBlockRequest,
  ids: string[]
): GridBlockResponse => ({
  version: request.version,
  offset: request.offset,
  rows: rows(ids)
});

test("cancels the preceding page and only retains the owned complete block", async () => {
  const { requests, load } = pending();
  const source = { version: "v1", totalRows: 5, load };
  const view = policy(source);
  const grid = new GridBlocks(() => {
    /* render */
  });
  expect(grid.update(table, view)).toMatchObject({
    status: "loading",
    rows: [],
    page: { first: 1, last: 2, total: 5 }
  });
  await settle();
  expect(requests[0].request).toMatchObject({
    documentId: "stock",
    tableId: "items",
    version: "v1",
    offset: 0,
    limit: 2
  });
  grid.select(1, grid.update(table, view)?.identity);
  await settle();
  expect(requests[0].request.signal.aborted).toBe(true);
  expect(requests[1].request).toMatchObject({ offset: 2, limit: 2 });
  requests[0].resolve(response(requests[0].request, ["old-a", "old-b"]));
  await settle();
  expect(grid.update(table, view)).toMatchObject({
    status: "loading",
    rows: [],
    page: { first: 3, last: 4 }
  });
  requests[1].resolve(response(requests[1].request, ["c", "d"]));
  await settle();
  const ready = grid.update(table, view);
  expect(ready).toMatchObject({ status: "ready", rows: rows(["c", "d"]) });
  expect(ready?.current()).toBe(true);
  grid.select(0, ready?.identity);
  await settle();
  expect(ready?.current()).toBe(false);
  expect(requests[2].request).toMatchObject({ offset: 0, limit: 2 });
  expect(grid.update(table, view)?.rows).toEqual([]);
});

test("clamps a new snapshot, rejects wrong versions and retries the same current page", async () => {
  const { requests, load } = pending();
  const grid = new GridBlocks(() => {
    /* render */
  });
  const previous = policy({ version: "v1", totalRows: 7, load });
  grid.update(table, previous);
  grid.select(3, grid.update(table, previous)?.identity);
  await settle();
  const owned = requests.at(-1);
  expect(owned?.request).toMatchObject({ offset: 6, limit: 1 });
  const next = policy({ version: "v2", totalRows: 3, load });
  expect(grid.update(table, next)).toMatchObject({
    status: "loading",
    page: { index: 1, first: 3, last: 3, total: 3 }
  });
  await settle();
  expect(owned?.request.signal.aborted).toBe(true);
  const latest = requests.at(-1);
  expect(latest?.request).toMatchObject({ version: "v2", offset: 2, limit: 1 });
  latest?.resolve({ version: "v1", offset: 2, rows: rows(["stale"]) });
  await settle();
  expect(grid.update(table, next)).toMatchObject({ status: "error", rows: [] });
  grid.retry(grid.update(table, next)?.identity);
  await settle();
  const retried = requests.at(-1);
  expect(retried?.request).toMatchObject({
    version: "v2",
    offset: 2,
    limit: 1
  });
  if (!retried) {
    throw new Error("Missing retry");
  }
  retried.resolve(response(retried.request, ["latest"]));
  await settle();
  expect(grid.update(table, next)).toMatchObject({
    status: "ready",
    rows: rows(["latest"])
  });
});

const invalidResponses: GridBlockResponse[] = [
  { version: "v1", offset: 1, rows: rows(["a", "b"]) },
  { version: "v1", offset: 0, rows: rows(["a"]) },
  { version: "v1", offset: 0, rows: rows(["same", "same"]) },
  {
    version: "v1",
    offset: 0,
    rows: [
      ...rows(["a"]),
      {
        id: "b",
        cells: [{ value: "B" }],
        actions: [{ label: "Invalid", event: "undeclared" }]
      }
    ]
  }
];

test.each(invalidResponses)(
  "rejects malformed source block %j via the document parser",
  async (data) => {
    const { requests, load } = pending();
    const grid = new GridBlocks(() => {
      /* render */
    });
    const view = policy({ version: "v1", totalRows: 2, load });
    grid.update(table, view);
    await settle();
    requests[0].resolve(data);
    await settle();
    expect(grid.update(table, view)).toMatchObject({
      status: "error",
      rows: []
    });
    grid.dispose();
  }
);

test("aborts and ignores completion when ownership is revoked or disposed", async () => {
  const { requests, load } = pending();
  let authorized = true;
  let refreshes = 0;
  const grid = new GridBlocks(() => {
    refreshes += 1;
  });
  const view = policy({ version: "v1", totalRows: 2, load }, () => authorized);
  grid.update(table, view);
  await settle();
  authorized = false;
  requests[0].resolve(response(requests[0].request, ["a", "b"]));
  await settle();
  expect(refreshes).toBe(0);
  expect(grid.update(table)).toBeUndefined();
  expect(requests[0].request.signal.aborted).toBe(true);
  authorized = true;
  grid.update(table, view);
  await settle();
  grid.dispose();
  expect(requests[1].request.signal.aborted).toBe(true);
  requests[1].reject(new Error("aborted"));
  await settle();
  expect(refreshes).toBe(0);
});

test("does not request empty or invalid sources", async () => {
  const { requests, load } = pending();
  const grid = new GridBlocks(() => {
    /* render */
  });
  expect(
    grid.update(table, policy({ version: "v1", totalRows: 0, load }))
  ).toMatchObject({
    status: "ready",
    rows: [],
    page: { first: 0, last: 0, total: 0 }
  });
  expect(
    grid.update(table, policy({ version: "v1", totalRows: -1, load }))
  ).toMatchObject({ status: "unavailable", rows: [] });
  await settle();
  expect(requests).toHaveLength(0);
});

const tamperedLoad: GridBlockSource["load"] = async (request) => {
  Reflect.set(request, "version", "forged");
  Reflect.set(request, "offset", 99);
  Reflect.set(request, "limit", 1);
  await Promise.resolve();
  return {
    version: request.version,
    offset: request.offset,
    rows: rows(["incomplete"])
  };
};

test("cannot rewrite the expected snapshot metadata through the host request object", async () => {
  const grid = new GridBlocks(() => {
    /* render */
  });
  const view = policy({ version: "v1", totalRows: 2, load: tamperedLoad });
  grid.update(table, view);
  await settle();
  await settle();
  expect(grid.update(table, view)).toMatchObject({ status: "error", rows: [] });
});

test("does not mutate page or retry state through a stale ownership token", async () => {
  const { requests, load } = pending();
  let current = true;
  let refreshes = 0;
  const grid = new GridBlocks(() => {
    refreshes += 1;
  });
  const first = policy({ version: "v1", totalRows: 8, load }, () => current);
  const snapshot = grid.update(table, first);
  await settle();
  current = false;
  grid.select(1, snapshot?.identity);
  expect(refreshes).toBe(0);
  const second = policy({ version: "v2", totalRows: 8, load });
  expect(grid.update(table, second)?.page?.index).toBe(0);
  await settle();
  expect(requests[1].request.offset).toBe(0);
  requests[1].resolve({ version: "wrong", offset: 0, rows: rows(["a", "b"]) });
  await settle();
  const failed = grid.update(table, second);
  expect(failed?.status).toBe("error");
  expect(grid.retry(snapshot?.identity)).toBe(false);
  expect(grid.update(table, second)?.status).toBe("error");
  expect(requests).toHaveLength(2);
});

type Completion = "valid" | "invalid" | "rejected";

const completions: Completion[] = ["valid", "invalid", "rejected"];
const replayOrders = [false, true].flatMap((newFirst) =>
  completions.flatMap((old) =>
    completions.map((latest) => ({ newFirst, old, latest }))
  )
);

test.each(replayOrders)(
  "only owned completion updates the visible block: $newFirst/$old/$latest",
  async ({ newFirst, old, latest }) => {
    const { requests, load } = pending();
    let refreshes = 0;
    const grid = new GridBlocks(() => {
      refreshes += 1;
    });
    const view = policy({ version: "v1", totalRows: 4, load });
    const first = grid.update(table, view);
    await settle();
    grid.select(1, first?.identity);
    await settle();
    const complete = (
      request: (typeof requests)[number],
      outcome: Completion,
      ids: string[]
    ) => {
      if (outcome === "rejected") {
        request.reject(new Error("source failed"));
      } else {
        request.resolve({
          ...response(request.request, ids),
          version: outcome === "valid" ? request.request.version : "wrong"
        });
      }
    };
    const completeOld = async () => {
      const before = refreshes;
      complete(requests[0], old, ["old-a", "old-b"]);
      await settle();
      expect(refreshes).toBe(before);
      expect(first?.current()).toBe(false);
    };
    const completeNew = async () => {
      const before = refreshes;
      complete(requests[1], latest, ["new-a", "new-b"]);
      await settle();
      expect(refreshes).toBe(before + 1);
    };
    const nextStatus = latest === "valid" ? "ready" : "error";
    await (newFirst ? completeNew() : completeOld());
    expect(grid.update(table, view)?.status).toBe(
      newFirst ? nextStatus : "loading"
    );
    await (newFirst ? completeOld() : completeNew());
    expect(grid.update(table, view)).toMatchObject({
      status: latest === "valid" ? "ready" : "error",
      rows: latest === "valid" ? rows(["new-a", "new-b"]) : [],
      page: { index: 1, first: 3, last: 4 }
    });
    grid.dispose();
  }
);

test("never starts a queued request cancelled before its microtask", async () => {
  const { requests, load } = pending();
  const grid = new GridBlocks(() => {
    /* render */
  });
  const view = policy({ version: "v1", totalRows: 4, load });
  const first = grid.update(table, view);
  grid.select(1, first?.identity);
  await settle();
  expect(requests.map(({ request }) => request.offset)).toEqual([2]);
  expect(first?.current()).toBe(false);
  grid.dispose();
});
