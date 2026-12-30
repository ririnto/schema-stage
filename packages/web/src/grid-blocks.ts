import { parseStageDocument } from "@schema-stage/core";
import type { StageDocument, StageNode } from "@schema-stage/core";

import { sourcePageSize } from "./grid-page.js";
import type { GridPage } from "./grid-page.js";

type Grid = Extract<StageNode, { type: "table" }>;
export type GridSourceRow = Grid["rows"][number];

export interface GridBlockRequest {
  readonly documentId: string;
  readonly tableId: string;
  readonly version: string;
  readonly offset: number;
  readonly limit: number;
  readonly signal: AbortSignal;
}

export interface GridBlockResponse {
  version: string;
  offset: number;
  rows: readonly GridSourceRow[];
}

export interface GridBlockSource {
  version: string;
  totalRows: number;
  load: (request: GridBlockRequest) => Promise<GridBlockResponse>;
}

export interface GridBlockPolicy {
  documentId: string;
  tables: ReadonlyMap<string, GridBlockSource>;
}

export interface GridBlockPolicyView extends GridBlockPolicy {
  document: StageDocument;
  current: (tableId: string, source: GridBlockSource) => boolean;
}

interface Scope {
  document: StageDocument;
  node: Grid;
  source: GridBlockSource;
  current: GridBlockPolicyView["current"];
  size: number;
  version: string;
  total: number;
  load: GridBlockSource["load"];
}

type Status = "loading" | "ready" | "error" | "unavailable";

interface Block {
  signal: AbortController;
  status: Exclude<Status, "unavailable">;
  rows: readonly GridSourceRow[];
}

export interface GridBlockView {
  status: Status;
  page?: GridPage;
  rows: readonly GridSourceRow[];
  identity?: object;
  /** Guard gestures issued by the rendered block, not merely by table ID. */
  current: () => boolean;
}

const validSource = (
  source: GridBlockSource,
  node: Grid,
  size: number | undefined
) =>
  size !== undefined &&
  node.rows.length === 0 &&
  typeof source.version === "string" &&
  source.version.length > 0 &&
  Number.isSafeInteger(source.totalRows) &&
  source.totalRows >= 0 &&
  source.totalRows < Number.MAX_SAFE_INTEGER &&
  typeof source.load === "function";

const pages = ({ size, total }: Scope) => Math.max(1, Math.ceil(total / size));

const blockPage = (scope: Scope, index: number): GridPage => {
  const offset = index * scope.size;
  return {
    index,
    pages: pages(scope),
    first: scope.total ? offset + 1 : 0,
    last: Math.min(offset + scope.size, scope.total),
    total: scope.total
  };
};

const replaceRows = (
  nodes: StageNode[],
  id: string,
  rows: readonly GridSourceRow[]
): StageNode[] =>
  nodes.map((node) => {
    if (node.type === "group") {
      return { ...node, children: replaceRows(node.children, id, rows) };
    }
    return node.type === "table" && node.id === id
      ? { ...node, rows: [...rows] }
      : node;
  });

const findRows = (
  nodes: StageNode[],
  id: string
): GridSourceRow[] | undefined => {
  for (const node of nodes) {
    if (node.type === "table" && node.id === id) {
      return node.rows;
    }
    if (node.type === "group") {
      const rows = findRows(node.children, id);
      if (rows) {
        return rows;
      }
    }
  }
  return undefined;
};

const checkedRows = (
  scope: Scope,
  request: GridBlockRequest,
  response: GridBlockResponse
) => {
  if (
    response.version !== request.version ||
    response.offset !== request.offset ||
    !Array.isArray(response.rows) ||
    response.rows.length !== request.limit
  ) {
    throw new TypeError(
      "Grid block response does not match the requested snapshot."
    );
  }
  const parsed = parseStageDocument({
    ...scope.document,
    layout: replaceRows(scope.document.layout, scope.node.id, response.rows)
  });
  const rows = findRows(parsed.layout, scope.node.id);
  if (!rows) {
    throw new TypeError("Grid block table is unavailable.");
  }
  return rows;
};

const propagateError = (error: unknown) => {
  queueMicrotask(() => {
    throw error;
  });
};

/** Own exactly one requested source block and reject stale completions. */
export class GridBlocks {
  #scope?: Scope;
  #block?: Block;
  #index = 0;
  readonly #refresh: () => void;

  constructor(refresh: () => void) {
    this.#refresh = refresh;
  }

  #cancel() {
    this.#block?.signal.abort();
    this.#block = undefined;
  }

  dispose() {
    this.#cancel();
    this.#scope = undefined;
    this.#index = 0;
  }

  #owns(scope: Scope, block: Block) {
    return (
      this.#scope === scope &&
      this.#block === block &&
      !block.signal.signal.aborted &&
      scope.current(scope.node.id, scope.source) &&
      scope.source.version === scope.version &&
      scope.source.totalRows === scope.total &&
      scope.source.load === scope.load
    );
  }

  async #load(scope: Scope, block: Block, request: GridBlockRequest) {
    if (!this.#owns(scope, block)) {
      return;
    }
    try {
      const response = await scope.load(request);
      if (!this.#owns(scope, block)) {
        return;
      }
      block.rows = checkedRows(scope, request, response);
      block.status = "ready";
    } catch {
      if (!this.#owns(scope, block)) {
        return;
      }
      block.rows = [];
      block.status = "error";
    }
    this.#refresh();
  }

  #begin(scope: Scope) {
    this.#cancel();
    const block: Block = {
      signal: new AbortController(),
      status: scope.total === 0 ? "ready" : "loading",
      rows: []
    };
    this.#block = block;
    if (!scope.total) {
      return;
    }
    const offset = this.#index * scope.size;
    const request: GridBlockRequest = Object.freeze({
      documentId: scope.document.id,
      tableId: scope.node.id,
      version: scope.version,
      offset,
      limit: Math.min(scope.size, scope.total - offset),
      signal: block.signal.signal
    });
    queueMicrotask(() => {
      this.#load(scope, block, request).catch(propagateError);
    });
  }

  #gesture(identity: object | undefined) {
    const scope = this.#scope;
    const block = this.#block;
    return scope && block && block === identity && this.#owns(scope, block)
      ? { scope, block }
      : undefined;
  }

  select(index: number, identity: object | undefined) {
    const gesture = this.#gesture(identity);
    if (
      !gesture ||
      !Number.isSafeInteger(index) ||
      index < 0 ||
      index >= pages(gesture.scope) ||
      index === this.#index
    ) {
      return;
    }
    this.#index = index;
    this.#begin(gesture.scope);
    this.#refresh();
  }

  retry(identity: object | undefined): boolean {
    const gesture = this.#gesture(identity);
    if (gesture?.block.status !== "error") {
      return false;
    }
    this.#begin(gesture.scope);
    this.#refresh();
    return true;
  }

  update(node: Grid, view?: GridBlockPolicyView): GridBlockView | undefined {
    const source = view?.tables.get(node.id);
    if (!view || !source) {
      this.dispose();
      return undefined;
    }
    const size = sourcePageSize(node);
    if (!validSource(source, node, size) || size === undefined) {
      this.dispose();
      return { status: "unavailable", rows: [], current: () => false };
    }

    const previous = this.#scope;
    if (
      previous?.document !== view.document ||
      previous.node !== node ||
      previous.source !== source ||
      previous.version !== source.version ||
      previous.total !== source.totalRows ||
      previous.load !== source.load ||
      previous.size !== size
    ) {
      const scope: Scope = {
        document: view.document,
        node,
        source,
        current: view.current,
        size,
        version: source.version,
        total: source.totalRows,
        load: source.load
      };
      this.#scope = scope;
      this.#index =
        previous?.document.id === scope.document.id &&
        previous.node.id === node.id
          ? Math.min(this.#index, pages(scope) - 1)
          : 0;
      this.#begin(scope);
    }
    const scope = this.#scope;
    const block = this.#block;
    if (!scope || !block) {
      throw new Error("Grid block state is unavailable.");
    }
    return {
      status: block.status,
      rows: block.rows,
      identity: block,
      page: blockPage(scope, this.#index),
      current: () => block.status === "ready" && this.#owns(scope, block)
    };
  }
}
