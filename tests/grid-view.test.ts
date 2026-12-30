import { describe, expect, it } from "vitest";

import { normalizeGridView } from "../packages/web/src/grid-view.js";

describe("saved flat grid views", () => {
  it("normalizes unknown and duplicate identifiers in declared column order", () => {
    const state = {
      query: "ready",
      sort: { column: "qty", direction: "descending" as const },
      hidden: ["hub", "unknown", "hub", "status"]
    };
    expect(normalizeGridView(state, ["status", "qty", "hub"])).toEqual({
      query: "ready",
      sort: { column: "qty", direction: "descending" },
      hidden: ["status", "hub"]
    });
    expect(state.hidden).toEqual(["hub", "unknown", "hub", "status"]);
  });

  it("keeps a declared column visible and clears an invisible sort", () => {
    expect(
      normalizeGridView(
        {
          query: "",
          sort: { column: "qty", direction: "descending" },
          hidden: ["status", "qty"]
        },
        ["status", "qty"]
      )
    ).toEqual({
      query: "",
      sort: undefined,
      hidden: ["qty"]
    });
  });

  it("discards a sort whose column no longer exists", () => {
    expect(
      normalizeGridView(
        {
          query: "",
          sort: { column: "old", direction: "ascending" },
          hidden: ["old"]
        },
        ["status"]
      )
    ).toEqual({
      query: "",
      sort: undefined,
      hidden: []
    });
  });
});
