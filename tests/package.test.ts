import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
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
import { archivePath } from "../scripts/archive.ts";

it(
  "checks the release archives with npm and installs the same CLI, core and React packages",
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
        "@schema-stage/core",
        "schema-stage",
        "@schema-stage/react",
      ]) {
        const archive = archivePath(name, core.version);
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
            "latest",
            archive,
          ],
          { encoding: "utf-8", env: { ...process.env, GIT_ALLOW_PROTOCOL: "" } }
        );
        expect(JSON.parse(result)[name]).toMatchObject({
          name,
          version: core.version,
          integrity: `sha512-${createHash("sha512").update(readFileSync(archive)).digest("base64")}`,
        });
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
