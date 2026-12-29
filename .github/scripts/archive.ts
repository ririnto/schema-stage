import { deepStrictEqual, ok, strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

import cli from "../../apps/cli/package.json" with { type: "json" };
import core from "../../packages/core/package.json" with { type: "json" };
import react from "../../packages/react/package.json" with { type: "json" };
import vue from "../../packages/vue/package.json" with { type: "json" };
import web from "../../packages/web/package.json" with { type: "json" };
import { object, text } from "./json.ts";

export const packages = [core, web, react, vue, cli];
export const { version } = core;

export const stable = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u;

type Package = (typeof packages)[number];

const workspaceDependencies: Record<string, string[]> = {
  [core.name]: [],
  [web.name]: [core.name],
  [react.name]: [core.name, web.name],
  [vue.name]: [core.name, web.name],
  [cli.name]: [core.name]
};

export const checkPackages = () => {
  ok(stable.test(version), "Expected a stable release version");
  strictEqual(core.name, "@schema-stage/core");
  strictEqual(web.name, "@schema-stage/web");
  strictEqual(react.name, "@schema-stage/react");
  strictEqual(vue.name, "@schema-stage/vue");
  strictEqual(cli.name, "schema-stage");
  for (const pkg of packages) {
    strictEqual(pkg.version, version, `Unexpected version for ${pkg.name}`);
    deepStrictEqual(
      Object.entries(pkg.dependencies)
        .filter(([, specifier]) => specifier === "workspace:*")
        .map(([name]) => name),
      workspaceDependencies[pkg.name]
    );
    ok(!("tag" in pkg || "publishConfig" in pkg || "private" in pkg));
    ok(!("optionalDependencies" in pkg || "bundledDependencies" in pkg));
    if ("peerDependencies" in pkg) {
      deepStrictEqual(
        Object.keys(pkg.peerDependencies),
        pkg.name === vue.name ? ["vue"] : ["react", "react-dom"]
      );
    }
  }
};

export const archivePath = (name: string, release: string) =>
  `./artifacts/${name.replace("@", "").replace("/", "-")}-${release}.tgz`;

export interface Archive {
  bytes: Buffer;
  dependencies: Record<string, string>;
  name: string;
  peerDependencies?: Record<string, string>;
  repository: typeof core.repository;
  version: string;
}

const members = (pkg: Package) => [
  "package.json",
  "README.md",
  ...pkg.files.flatMap((file) =>
    file === "dist"
      ? readdirSync(path.join(pkg.repository.directory, "src")).flatMap(
          (source) => {
            const stem = path.parse(source).name;
            return [`dist/${stem}.js`, `dist/${stem}.d.ts`];
          }
        )
      : [file]
  )
];

const sameFiles = (actual: string[], expected: string[]) =>
  actual.length === expected.length &&
  isDeepStrictEqual(new Set(actual), new Set(expected));

const inspect = (pkg: Package, archive: string): Archive => {
  const { name, repository } = pkg;
  ok(lstatSync(archive).isFile(), `Expected regular archive for ${name}`);
  const bytes = readFileSync(archive);
  const options = { input: bytes, encoding: "utf-8" } as const;
  const entries = execFileSync("tar", ["-tzf", "-"], options)
    .trimEnd()
    .split("\n");
  ok(
    sameFiles(
      entries,
      members(pkg).map((file) => `package/${file}`)
    ),
    `Unexpected archive contents for ${name}`
  );
  const listing = execFileSync("tar", ["-tvzf", "-"], options);
  ok(
    listing
      .trimEnd()
      .split("\n")
      .every((entry) => entry.startsWith("-")),
    `Expected regular files for ${name}`
  );
  const manifest = object(
    JSON.parse(
      execFileSync("tar", ["-xOzf", "-", "package/package.json"], options)
    )
  );
  const dependencies: Record<string, string> = Object.fromEntries(
    Object.entries(pkg.dependencies).map(([dependency, specifier]) => {
      if (specifier === "workspace:*") {
        return [dependency, version];
      }
      if (specifier === "catalog:") {
        return [dependency, text(object(manifest.dependencies)[dependency])];
      }
      return [dependency, specifier];
    })
  );
  if (name === core.name) {
    const catalog = readFileSync("pnpm-workspace.yaml", "utf-8").split("\n");
    const { zod } = dependencies;
    ok(
      typeof zod === "string" &&
        zod.startsWith("^") &&
        stable.test(zod.slice(1)) &&
        catalog.includes(`  zod: ${zod}`),
      "Unexpected Zod dependency"
    );
  }
  ok(
    isDeepStrictEqual(manifest, { ...pkg, dependencies }),
    `Unexpected packed manifest for ${name}`
  );
  return {
    name,
    version,
    bytes,
    dependencies,
    peerDependencies:
      "peerDependencies" in pkg ? pkg.peerDependencies : undefined,
    repository
  };
};

export const packed = (pkg: Package) =>
  inspect(pkg, archivePath(pkg.name, version));

export const checkedArchives = (directory = "artifacts") => {
  checkPackages();
  const files = packages.map(({ name }) =>
    path.basename(archivePath(name, version))
  );
  ok(lstatSync(directory).isDirectory(), "Expected an artifact directory");
  ok(sameFiles(readdirSync(directory), files), "Unexpected release archives");
  return packages.map((pkg, index) =>
    inspect(pkg, path.join(directory, files[index]))
  );
};
