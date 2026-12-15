import { ok, strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";

import {
  archivePath,
  checkPackages,
  checkedArchives,
  stable,
  version
} from "./archive.ts";
import type { Archive } from "./archive.ts";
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

const confirmRelease = async (
  archives: Archive[],
  latest: string[],
  sha: string
) => {
  await Promise.all(
    archives.map(async (pkg, i) => {
      await confirmTags(pkg, latest[i]);
    })
  );
  checkRef(sha);
};

export const publishRelease = async (archives: Archive[], run: Run) => {
  const latest = await Promise.all(
    archives.map(async (pkg) => await publication(pkg))
  );
  const existing = archives.filter((_, i) => latest[i] === version);
  ok(
    latest.slice(0, existing.length).every((tag) => tag === version),
    "Packages are out of release order"
  );
  ok(
    new Set(latest.slice(existing.length)).size <= 1,
    "Inconsistent prior versions"
  );
  if (existing.length) {
    ok(run.attempt > 1, "Refusing to reuse an existing version");
    verifyProvenance(existing, { ...run, attempt: run.attempt - 1 });
  }
  await confirmRelease(archives, latest, run.sha);
  const publishNext = async (index: number): Promise<void> => {
    const pkg = archives.at(index);
    if (!pkg) {
      return;
    }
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
    latest[index] = await publication(pkg, latest[index]);
    strictEqual(latest[index], version);
    verifyProvenance([pkg], run);
    await confirmRelease(archives, latest, run.sha);
    await publishNext(index + 1);
  };
  await publishNext(existing.length);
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

if (import.meta.main) {
  const [mode] = process.argv.slice(2);
  ok(
    !readdirSync(".changeset", { encoding: "utf-8", recursive: true }).some(
      (entry) =>
        entry === "pre.json" || (entry.endsWith(".md") && entry !== "README.md")
    ),
    "Consume pending changesets and exit prerelease mode before releasing"
  );
  checkPackages();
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
  if (mode === "publish") {
    checkPublisher();
    await publishRelease(checkedArchives(), { id, sha, attempt });
  } else {
    strictEqual(mode, "check");
  }
}
