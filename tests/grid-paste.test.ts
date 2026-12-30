import { expect, test } from "vitest";

import { pasteRectangle } from "../packages/web/src/grid-paste.js";

test("preserves literal text and TSV quoting", () => {
  expect(pasteRectangle('=1+1\t"x\ny"\r\n"a""b"\t\r\n')).toEqual([
    ["=1+1", "x\ny"],
    ['a"b', ""]
  ]);
  expect(pasteRectangle("one\t")).toEqual([["one", ""]]);
});

test("rejects malformed, ragged, oversized or NUL text", () => {
  for (const value of [
    '"unterminated',
    '"ok"x',
    'a"b',
    "a\tb\nc",
    "x\0",
    "x".repeat(65_537),
    "x\t".repeat(1000)
  ]) {
    expect(pasteRectangle(value)).toBeUndefined();
  }
});
