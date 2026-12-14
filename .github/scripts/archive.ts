import { deepStrictEqual, ok, strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import cli from "../../packages/cli/package.json" with { type: "json" };
import core from "../../packages/core/package.json" with { type: "json" };
import react from "../../packages/react/package.json" with { type: "json" };

export const packages = [core, react, cli];
export const { version } = core;

export const stable = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u;

const internal = (dependencies: Record<string, string> = {}) =>
  Object.fromEntries(
    Object.entries(dependencies).filter(([name]) =>
      packages.some((pkg) => pkg.name === name)
    )
  );

export const checkPackages = () => {
  ok(stable.test(version), "Expected a stable release version");
  strictEqual(core.name, "@schema-stage/core");
  strictEqual(react.name, "@schema-stage/react");
  strictEqual(cli.name, "schema-stage");
  for (const pkg of packages) {
    strictEqual(pkg.version, version, `Unexpected version for ${pkg.name}`);
    deepStrictEqual(
      internal(pkg.dependencies),
      pkg === core ? {} : { [core.name]: "workspace:*" }
    );
  }
};

export const archivePath = (name: string, release: string) =>
  `./artifacts/${name.replace("@", "").replace("/", "-")}-${release}.tgz`;

export const holdingTag = (release: string, run: string) =>
  `holding-${release}-${run}`;

export interface Archive {
  bytes: Buffer;
  dependencies: Record<string, string>;
  name: string;
  peerDependencies?: Record<string, string>;
  repository: typeof core.repository;
  version: string;
}

export const packed = ({
  name,
  repository,
}: (typeof packages)[number]): Archive => {
  const archive = archivePath(name, version);
  const source = execFileSync(
    "tar",
    ["-xOf", archive, "package/package.json"],
    { encoding: "utf-8" }
  );
  const manifest = JSON.parse(source);
  strictEqual(manifest.name, name);
  strictEqual(manifest.version, version);
  deepStrictEqual(manifest.repository, repository);
  ok(
    !(source.includes("workspace:") || source.includes("catalog:")),
    `Unresolved dependency in ${name}`
  );
  deepStrictEqual(
    internal(manifest.dependencies),
    name === core.name ? {} : { [core.name]: version }
  );
  deepStrictEqual(internal(manifest.peerDependencies), {});
  deepStrictEqual(internal(manifest.optionalDependencies), {});
  return {
    name,
    version,
    bytes: readFileSync(archive),
    dependencies: manifest.dependencies,
    peerDependencies: manifest.peerDependencies,
    repository,
  };
};
