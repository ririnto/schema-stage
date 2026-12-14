import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { version as reactVersion } from "react";
import { expect, it } from "vitest";

import core from "../packages/core/package.json" with { type: "json" };

it(
  "installs the packed CLI and renders a document with the packed React and core packages",
  { timeout: 60_000 },
  () => {
    const cwd = mkdtempSync(path.join(tmpdir(), "schema-stage-"));
    try {
      execFileSync("pnpm", [
        "--recursive",
        "pack",
        "--pack-destination",
        "artifacts",
      ]);
      for (const name of [
        "schema-stage",
        "schema-stage-core",
        "schema-stage-react",
      ]) {
        const archive = `${name}-${core.version}.tgz`;
        copyFileSync(path.join("artifacts", archive), path.join(cwd, archive));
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
        path.join(cwd, "style.ts"),
        'import "@schema-stage/react/style.css";\n'
      );
      execFileSync(
        "tsc",
        [
          "--noEmit",
          "--module",
          "nodenext",
          "--noUncheckedSideEffectImports",
          "style.ts",
        ],
        { cwd }
      );
      const command = path.join(cwd, "node_modules", ".bin", "schema-stage");
      const input = readFileSync("examples/matrix.json", "utf-8");
      copyFileSync("examples/filtered.json", path.join(cwd, "filtered.json"));
      expect(
        spawnSync(command, ["check", "filtered.json", "-"], { cwd, input })
          .status
      ).toBe(0);
      const invalid = spawnSync(command, ["check"], {
        cwd,
        input: '{"value":"unrecognized"}',
        encoding: "utf-8",
      });
      expect(invalid.status).toBe(1);
      expect(invalid.stderr).toBe("Input 1: schema mismatch\n");
      copyFileSync("tests/consumer.ts", path.join(cwd, "consumer.ts"));
      execFileSync(process.execPath, ["consumer.ts"], { cwd, input });
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
);
