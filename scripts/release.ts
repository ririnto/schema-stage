import { ok, strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import cli from "../packages/cli/package.json" with { type: "json" };
import core from "../packages/core/package.json" with { type: "json" };
import react from "../packages/react/package.json" with { type: "json" };
import { archivePath } from "./archive.ts";
import { publication } from "./registry.ts";

const packages = [core, cli, react];
const { version } = core;
const tag = `refs/tags/v${version}`;
const stable = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u;
ok(stable.test(version), "Expected a stable release version");
strictEqual(process.env.GITHUB_REF, tag);
strictEqual(core.name, "@schema-stage/core");
strictEqual(cli.name, "schema-stage");
strictEqual(react.name, "@schema-stage/react");
for (const pkg of packages) {
  strictEqual(pkg.version, version, `Unexpected version for ${pkg.name}`);
}

const head = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf-8",
}).trim();
strictEqual(head, process.env.GITHUB_SHA);
const refs = new Map(
  execFileSync(
    "git",
    ["ls-remote", "origin", "refs/heads/main", tag, `${tag}^{}`],
    { encoding: "utf-8" }
  )
    .trim()
    .split("\n")
    .map((line) => {
      const [commit, ref] = line.split("\t");
      return [ref, commit];
    })
);
strictEqual(
  refs.get("refs/heads/main"),
  head,
  "Release must match the current main commit"
);
strictEqual(
  refs.get(`${tag}^{}`) ?? refs.get(tag),
  head,
  "Release tag does not match checkout"
);

const packed = ({ name }: { name: string }) => {
  const archive = archivePath(name, version);
  const source = execFileSync(
    "tar",
    ["-xOf", archive, "package/package.json"],
    { encoding: "utf-8" }
  );
  const manifest = JSON.parse(source);
  strictEqual(manifest.name, name);
  strictEqual(manifest.version, version);
  ok(
    !(source.includes("workspace:") || source.includes("catalog:")),
    `Unresolved dependency in ${name}`
  );
  if (name !== core.name) {
    strictEqual(manifest.dependencies[core.name], version);
  }
  return { archive, bytes: readFileSync(archive), name, version };
};

const [mode, target] = process.argv.slice(2);
if (mode === "plan") {
  const plans = await Promise.all(
    packages
      .map(packed)
      .map(async (pkg) => `${await publication(pkg, "plan")} ${pkg.archive}`)
  );
  console.log(plans.join("\n"));
} else if (mode === "verify") {
  const pkg = packages.map(packed).find(({ archive }) => archive === target);
  ok(pkg, "Expected a tested release archive");
  await publication(pkg, "verify");
} else {
  strictEqual(mode, "check");
}
