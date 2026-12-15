import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { version as reactVersion } from "react";
import { beforeAll, expect, it } from "vitest";

import {
  archivePath,
  checkPackages,
  holdingTag,
  packages,
  packed,
} from "../.github/scripts/archive.ts";
import demo from "../apps/demo/package.json" with { type: "json" };
import viewer from "../apps/viewer/package.json" with { type: "json" };
import steps from "../examples/steps.json" with { type: "json" };
import core from "../packages/core/package.json" with { type: "json" };

beforeAll(() => {
  execFileSync("pnpm", [
    ...packages.flatMap(({ name }) => ["--filter", name]),
    "pack",
    "--pack-destination",
    "artifacts",
  ]);
  checkPackages();
}, 60_000);

it.each([demo, viewer])(
  "keeps $name private and outside the release",
  (app) => {
    expect(app.private).toBe(true);
    expect(app).not.toHaveProperty("version");
    expect(packages.map(({ name }) => name)).not.toContain(app.name);
  }
);

it(
  "checks archive paths and integrity with npm in an offline dry run",
  { timeout: 60_000 },
  () => {
    for (const { name, version, bytes } of packages.map(packed)) {
      const archive = archivePath(name, version);
      const result = execFileSync(
        "npm",
        [
          "publish",
          "--dry-run",
          "--ignore-scripts",
          "--offline",
          "--json",
          "--provenance",
          "--access",
          "public",
          "--tag",
          holdingTag(version, "1"),
          archive,
        ],
        { encoding: "utf-8", env: { ...process.env, GIT_ALLOW_PROTOCOL: "" } }
      );
      expect(JSON.parse(result)[name]).toMatchObject({
        name,
        version,
        integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}`,
      });
    }
  }
);

it(
  "installs the packed CLI, core and React packages in a clean consumer",
  { timeout: 60_000 },
  () => {
    const cwd = mkdtempSync(path.join(tmpdir(), "schema-stage-"));
    try {
      for (const { name } of packages) {
        const archive = archivePath(name, core.version);
        copyFileSync(archive, path.join(cwd, path.basename(archive)));
      }
      const coreArchive = `file:./schema-stage-core-${core.version}.tgz`;
      writeFileSync(
        path.join(cwd, "package.json"),
        JSON.stringify({
          private: true,
          type: "module",
          dependencies: {
            "schema-stage": `file:./schema-stage-${core.version}.tgz`,
            "@schema-stage/core": coreArchive,
            "@schema-stage/react": `file:./schema-stage-react-${core.version}.tgz`,
            zod: packed(core).dependencies.zod,
            "@types/react": reactVersion.split(".")[0],
            react: reactVersion,
            "react-dom": reactVersion,
          },
        })
      );
      writeFileSync(
        path.join(cwd, "pnpm-workspace.yaml"),
        `overrides:\n  "@schema-stage/core": "${coreArchive}"\n`
      );
      execFileSync(
        "pnpm",
        ["install", "--prefer-offline", "--ignore-scripts"],
        { cwd }
      );
      writeFileSync(
        path.join(cwd, "view.tsx"),
        `import { createDraft, parseStageDocument, type StageNode, updateDraft } from "@schema-stage/core";
import { SchemaStage, type SchemaStageProps } from "@schema-stage/react";
import { useState } from "react";
import "@schema-stage/react/style.css";

type Cell = Extract<StageNode, { type: "grid" }>["cells"][number];
const slot: Cell = { id: "slot", label: "Morning", labelContext: "Session A", current: "time", selected: false };
type Handler = SchemaStageProps["onEvent"];
const events: string[] = [];
const record: Handler = event => events.push(event.type);
const pending: ReturnType<Handler> = Promise.resolve();
const save: Handler = async event => {
  if (event.type === "submit") await pending;
};

function Ticket({ document }: { document: unknown }) {
  const [draft, setDraft] = useState(() => createDraft(parseStageDocument(document)));
  return <SchemaStage document={document} draft={draft} onEvent={save}
    onDraftChange={next => setDraft(updateDraft(next, { field: "category", value: undefined }))} />;
}

type Base = { document: unknown; onEvent: Handler };
type MissingChange = Base & { draft: ReturnType<typeof createDraft> };
type MissingDraft = Base & { onDraftChange: () => void };
type ExpectNever<T extends never> = T;
type InvalidCurrent = ExpectNever<Extract<"today" | boolean, Cell["current"]>>;
type RejectedPairs = ExpectNever<Extract<MissingChange | MissingDraft, SchemaStageProps>>;
`
      );
      execFileSync(
        "tsc",
        [
          "--noEmit",
          "--module",
          "nodenext",
          "--noUncheckedSideEffectImports",
          "--strict",
          "--jsx",
          "react-jsx",
          "view.tsx",
        ],
        { cwd, stdio: "inherit" }
      );
      const command = path.join(cwd, "node_modules", ".bin", "schema-stage");
      for (const [target, file] of [
        ["meta", "meta-schema.json"],
        ["document", "schema.json"],
      ]) {
        const output = execFileSync(command, ["schema", target], { cwd });
        expect(
          output.equals(readFileSync(path.join("packages/core", file)))
        ).toBe(true);
      }
      const input = readFileSync("examples/matrix.json", "utf-8");
      copyFileSync("examples/filtered.json", path.join(cwd, "filtered.json"));
      expect(
        spawnSync(command, ["check", "filtered.json", "-"], { cwd, input })
          .status
      ).toBe(0);
      expect(
        spawnSync(command, ["check"], {
          cwd,
          input: readFileSync("examples/schedule.json"),
        }).status
      ).toBe(0);
      expect(
        spawnSync(command, ["check"], { cwd, input: JSON.stringify(steps) })
          .status
      ).toBe(0);
      const duplicate = structuredClone(steps);
      duplicate.layout[0].cells[0].current = "step";
      expect(
        spawnSync(command, ["check"], { cwd, input: JSON.stringify(duplicate) })
          .status
      ).toBe(1);
      const invalid = spawnSync(command, ["check"], {
        cwd,
        input: '{"value":"unrecognized"}',
        encoding: "utf-8",
      });
      expect(invalid.status).toBe(1);
      expect(invalid.stderr).toBe("Input 1: schema mismatch\n");
      copyFileSync("tests/consumer.ts", path.join(cwd, "consumer.ts"));
      execFileSync(process.execPath, ["consumer.ts"], { cwd, input });
      writeFileSync(
        path.join(cwd, "jitless.mjs"),
        'import { z } from "zod";\nz.config({ jitless: true });\n'
      );
      execFileSync(
        process.execPath,
        [
          "--disallow-code-generation-from-strings",
          "--import",
          "./jitless.mjs",
          "consumer.ts",
        ],
        { cwd, input }
      );
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
);

it.each(["pending.md", "pre.json", "pre/note.md"])(
  "blocks release with .changeset/%s before checking the tag",
  (file) => {
    const cwd = mkdtempSync(path.join(tmpdir(), "schema-stage-release-"));
    try {
      const entry = path.join(cwd, ".changeset", file);
      mkdirSync(path.dirname(entry), { recursive: true });
      writeFileSync(entry, "pending");
      const result = spawnSync(
        process.execPath,
        [path.resolve(".github/scripts/release.ts"), "check"],
        { cwd, encoding: "utf-8" }
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Consume pending changesets");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
);
