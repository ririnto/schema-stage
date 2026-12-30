import { expect, test } from "vitest";

import { SourcePages, pageOffset } from "../packages/web/src/grid-page.js";

test("retains row identity and stable page projections between renders", () => {
  const rows = Array.from({ length: 7 }, (_, id) => ({ id }));
  const pages = new SourcePages<(typeof rows)[number]>();
  expect(pages.project(rows).entries).toBe(rows);
  const first = pages.project(rows, 3);
  expect(first.entries).toEqual(rows.slice(0, 3));
  expect(pages.project(rows, 3).entries).toBe(first.entries);
  pages.select(1);
  const second = pages.project(rows, 3);
  expect(second.entries).toEqual(rows.slice(3, 6));
  expect(second.entries[0]).toBe(rows[3]);
  expect(pageOffset(second.page)).toBe(3);
  pages.select(2);
  expect(pages.project(rows, 3).entries).toEqual(rows.slice(6));
  expect(pages.project(rows.slice(0, 2), 3).page).toEqual({
    index: 0,
    pages: 1,
    first: 1,
    last: 2,
    total: 2
  });
  expect(pages.project([], 3).page).toEqual({
    index: 0,
    pages: 1,
    first: 0,
    last: 0,
    total: 0
  });
});

test("resets the selected page on a size change, explicit reset or disabled pagination", () => {
  const pages = new SourcePages<number>();
  const rows = [1, 2, 3, 4, 5, 6];
  pages.project(rows, 2);
  pages.select(2);
  expect(pages.project(rows, 3).entries).toEqual([1, 2, 3]);
  pages.select(1);
  pages.reset();
  expect(pages.project(rows, 3).entries).toEqual([1, 2, 3]);
  pages.select(1);
  expect(pages.project(rows).entries).toBe(rows);
  expect(pages.project(rows, 3).entries).toEqual([1, 2, 3]);
});
