import { ok, strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { appendFileSync, readdirSync } from "node:fs";

import {
  archivePath,
  checkPackages,
  checkedArchives,
  packages,
  stable,
  version
} from "./archive.ts";
import type { Archive } from "./archive.ts";
import { object, text } from "./json.ts";
import { verifyProvenance } from "./provenance.ts";
import type { Run } from "./provenance.ts";
import { confirmTags, publication } from "./registry.ts";

const checkRef = (sha: string) => {
  const tag = `refs/tags/v${version}`;
  strictEqual(process.env.GITHUB_REF, tag);
  strictEqual(
    execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf-8"
    }).trim(),
    sha
  );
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
    sha,
    "Release must match the current main commit"
  );
  strictEqual(
    refs.get(`${tag}^{}`) ?? refs.get(tag),
    sha,
    "Release tag does not match checkout"
  );
};

const stages = [
  ["@schema-stage/core"],
  ["@schema-stage/web"],
  ["@schema-stage/react", "@schema-stage/vue"],
  ["schema-stage"]
];

const releasePackage = (archives: Archive[], name: string) => {
  const pkg = archives.find((archive) => archive.name === name);
  ok(pkg, `Unknown release package ${name}`);
  return pkg;
};

const confirmPrerequisites = async (archives: Archive[], name: string) => {
  const stage = stages.findIndex((names) => names.includes(name));
  ok(stage !== -1, `Unknown release stage for ${name}`);
  await Promise.all(
    stages
      .slice(0, stage)
      .flat()
      .map(async (prerequisite) => {
        await confirmTags(releasePackage(archives, prerequisite), version);
      })
  );
};

export const preflightRelease = async (archives: Archive[], run?: Run) => {
  const latest = new Map(
    await Promise.all(
      archives.map(async (pkg) => [pkg.name, await publication(pkg)] as const)
    )
  );
  const existing = archives.filter(({ name }) => latest.get(name) === version);
  const prior = archives
    .filter(({ name }) => latest.get(name) !== version)
    .map(({ name }) => latest.get(name));
  ok(new Set(prior).size <= 1, "Inconsistent prior versions");
  for (const [index, stage] of stages.entries()) {
    if (stage.some((name) => latest.get(name) === version)) {
      ok(
        stages
          .slice(0, index)
          .flat()
          .every((name) => latest.get(name) === version),
        "Packages are out of release order"
      );
    }
  }
  if (existing.length) {
    ok(run && run.attempt > 1, "Refusing to reuse an existing version");
    verifyProvenance(existing, { ...run, attempt: run.attempt - 1 });
  }
  await Promise.all(
    archives.map(async (pkg) => {
      const observed = latest.get(pkg.name);
      ok(observed !== undefined);
      await confirmTags(pkg, observed);
    })
  );
  if (run) {
    checkRef(run.sha);
  }
  return prior[0] ?? version;
};

export const publishPackage = async (
  archives: Archive[],
  name: string,
  prior: string,
  run: Run
) => {
  const pkg = releasePackage(archives, name);
  const latest = await publication(pkg);
  await confirmPrerequisites(archives, name);
  await confirmTags(pkg, latest);
  checkRef(run.sha);
  if (latest === version) {
    ok(run.attempt > 1, "Refusing to reuse an existing version");
    verifyProvenance([pkg], { ...run, attempt: run.attempt - 1 });
    return latest;
  }
  strictEqual(latest, prior, `Prior latest changed for ${name}`);
  execFileSync(
    "npm",
    [
      "publish",
      "--provenance",
      "--access",
      "public",
      "--ignore-scripts",
      "--fetch-retries=0",
      archivePath(pkg.name, version)
    ],
    { stdio: "inherit" }
  );
  return latest;
};

export const checkPublishedPackage = async (
  archives: Archive[],
  name: string,
  previous: string,
  run: Run
) => {
  const pkg = releasePackage(archives, name);
  checkRef(run.sha);
  strictEqual(await publication(pkg, previous), version);
  verifyProvenance([pkg], run);
  await confirmTags(pkg, version);
  checkRef(run.sha);
};

const versionChanged = (base: string) =>
  packages.some((pkg) => {
    const previous = object(
      JSON.parse(
        execFileSync(
          "git",
          ["show", `${base}:${pkg.repository.directory}/package.json`],
          { encoding: "utf-8" }
        )
      )
    );
    return text(previous.version) !== pkg.version;
  });

const outputVersion = (value: string) => {
  ok(stable.test(value));
  const path = process.env.GITHUB_OUTPUT;
  ok(path !== undefined && path.length > 0);
  appendFileSync(path, `version=${value}\n`);
};

export const checkPublisher = () => {
  strictEqual(process.env.GITHUB_EVENT_NAME, "push");
  strictEqual(
    process.env.GITHUB_WORKFLOW_REF,
    `ririnto/schema-stage/.github/workflows/publish.yaml@refs/tags/v${version}`
  );
  ok(
    (process.env.ACTIONS_ID_TOKEN_REQUEST_URL ?? "") !== "" &&
      (process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN ?? "") !== "",
    "Missing GitHub OIDC permission"
  );
  const cli = execFileSync("npm", ["--version"], { encoding: "utf-8" }).trim();
  const [major, minor] = cli.split(".").map(Number);
  ok(
    stable.test(cli) &&
      ((major === 11 && minor >= 21) || (major === 12 && minor >= 2)),
    "Unsupported npm CLI"
  );
  strictEqual(
    execFileSync("npm", ["config", "get", "tag"], { encoding: "utf-8" }).trim(),
    "latest"
  );
};

const checkPendingNotes = () => {
  ok(
    !readdirSync(".changeset", { encoding: "utf-8", recursive: true }).some(
      (entry) =>
        entry === "pre.json" || (entry.endsWith(".md") && entry !== "README.md")
    ),
    "Consume pending changesets and exit prerelease mode before releasing"
  );
  checkPackages();
};

if (import.meta.main) {
  const [mode, name, previous] = process.argv.slice(2);
  if (mode === "preflight-pr") {
    ok(name && /^[a-f0-9]{40}$/u.test(name));
    if (versionChanged(name)) {
      checkPendingNotes();
      await preflightRelease(checkedArchives());
    }
  } else {
    checkPendingNotes();
    const { GITHUB_RUN_ID: id, GITHUB_SHA: sha } = process.env;
    const attempt = Number(process.env.GITHUB_RUN_ATTEMPT);
    ok(
      sha !== undefined &&
        sha.length > 0 &&
        id !== undefined &&
        /^[1-9]\d*$/u.test(id)
    );
    ok(Number.isSafeInteger(attempt) && attempt > 0);
    checkRef(sha);
    const run = { id, sha, attempt };
    switch (mode) {
      case "check": {
        break;
      }
      case "preflight": {
        outputVersion(await preflightRelease(checkedArchives(), run));
        break;
      }
      case "publish": {
        checkPublisher();
        ok(name && previous && stable.test(previous));
        outputVersion(
          await publishPackage(checkedArchives(), name, previous, run)
        );
        break;
      }
      case "check-published": {
        ok(name && previous && stable.test(previous));
        await checkPublishedPackage(checkedArchives(), name, previous, run);
        break;
      }
      default: {
        throw new Error(`Unknown release command ${mode}`);
      }
    }
  }
}
