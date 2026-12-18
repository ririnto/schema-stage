import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import notes from "../examples/notes.json" with { type: "json" };
import timeline from "../examples/timeline.json" with { type: "json" };

const cli = "apps/cli/dist/index.js";
const run = (args: string[], input?: string) =>
  spawnSync(process.execPath, [cli, ...args], { encoding: "utf-8", input });

describe("schema-stage CLI", () => {
  it("accepts a valid file and stdin", () => {
    expect(run(["check", "examples/matrix.json"]).status).toBe(0);
    expect(
      run(["check"], readFileSync("examples/filtered.json", "utf-8")).status
    ).toBe(0);
  });

  it("checks compact timeline settings and series references", () => {
    const [node] = timeline.layout;
    const check = (compact: unknown) => {
      const layout = [{ ...node, compact }];
      return run(["check"], JSON.stringify({ ...timeline, layout })).status;
    };
    expect(check({ sparklines: [node.series[0].id] })).toBe(0);
    expect(check({ sparklines: [], showLatest: true })).toBe(0);
    expect(check({ sparklines: [], showLatest: false })).toBe(1);
    expect(check({ sparklines: ["unknown"] })).toBe(1);
  });

  it("rejects an unsupported pinned preview setting", () => {
    const [node] = timeline.layout;
    const layout = [{ ...node, previewWhilePinned: "true" }];
    expect(run(["check"], JSON.stringify({ ...timeline, layout })).status).toBe(
      1
    );
  });

  it("checks timeline points and references in files and stdin", () => {
    expect(run(["check", "examples/first-reading.json"]).status).toBe(0);
    expect(run(["check", "examples/timeline.json"]).status).toBe(0);
    expect(run(["check", "examples/compact.json"]).status).toBe(0);
    const [node] = timeline.layout;
    const [series] = node.series;
    const [sample, next] = series.samples;
    const resumed = { ...next, breakBefore: true };
    for (const samples of [
      [sample, sample],
      [{ ...sample, display: " " }],
      [{ ...sample, display: "0", value: null }],
      [sample, next, resumed],
      [sample, { ...resumed, point: "unknown" }],
      [sample, { ...resumed, value: null }],
      [sample, { ...resumed, breakBefore: "true" }],
      [resumed],
      [{ ...sample, breakBefore: true }, next],
      [{ ...sample, value: null }, resumed],
      [{ ...sample, point: "unknown" }],
      [{ ...sample, value: "0" }]
    ]) {
      const layout = [{ ...node, series: [{ ...series, samples }] }];
      const result = run(["check"], JSON.stringify({ ...timeline, layout }));
      expect(result.status).toBe(1);
      expect(result.stderr).toBe("Input 1: schema mismatch\n");
    }
  });

  it("checks confirmation values and multiline bindings", () => {
    expect(run(["check", "examples/notes.json"]).status).toBe(0);
    for (const invalid of [
      { ...notes, data: { ...notes.data, reviewed: false } },
      {
        ...notes,
        layout: [
          {
            ...notes.layout[0],
            fields: [{ ref: "#/properties/pinned", multiline: true }]
          }
        ]
      }
    ]) {
      expect(run(["check"], JSON.stringify(invalid)).status).toBe(1);
    }
  });

  it("checks composed string length constraints on stdin", () => {
    const schema = {
      ...notes.schema,
      properties: {
        ...notes.schema.properties,
        subject: {
          ...notes.schema.properties.subject,
          allOf: [{ minLength: 1 }, { maxLength: 5 }],
          anyOf: [{ maxLength: 1 }, { minLength: 3 }]
        }
      }
    };
    const check = (subject: string) =>
      run(
        ["check"],
        JSON.stringify({
          ...notes,
          schema,
          data: { ...notes.data, subject }
        })
      ).status;
    expect(check("Oak")).toBe(0);
    expect(check("Ox")).toBe(1);
  });

  it("reports safe diagnostics for each invalid input", () => {
    const result = run(["check", "examples/matrix.json", "missing-file"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe("Input 2: unreadable\n");
    expect(run(["check", "-"], "{example").stderr).toBe(
      "Input 1: invalid JSON\n"
    );
  });
});

describe("schema-stage schema", () => {
  it("explains each supported target", () => {
    const help = run(["--help"]);
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("schema-stage schema meta");
    expect(help.stdout).toContain("schema-stage schema document");
  });
  it.each([["schema"], ["schema", "unknown"], ["schema", "meta", "extra"]])(
    "rejects invalid arguments",
    (...args) => {
      const result = run(args);
      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Usage");
    }
  );
});
