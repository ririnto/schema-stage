import { ok, strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

import {
  archivePath,
  checkPackages,
  holdingTag,
  packages,
  packed,
  version,
} from "./archive.ts";
import type { Archive } from "./archive.ts";
import { verifyProvenance } from "./provenance.ts";
import type { Run } from "./provenance.ts";
import { confirmTags, publication } from "./registry.ts";
import type { State } from "./registry.ts";

const checkRef = (sha: string) => {
  const tag = `refs/tags/v${version}`;
  strictEqual(process.env.GITHUB_REF, tag);
  strictEqual(
    execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf-8",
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

const phases = [
  { action: "publish", before: "missing", after: "held" },
  { action: "promote", before: "held", after: "promoted" },
  { action: "cleanup", before: "promoted", after: "complete" },
] as const;

interface Step {
  action: string;
  name: string;
  states: State[];
}

export const nextStep = async (
  archives: Archive[],
  run: Run,
  previous: string
) => {
  const steps: Step[] = phases.flatMap(({ action, before, after }) =>
    archives.map(({ name }, index) => ({
      action,
      name,
      states: archives.map((_, position) =>
        position < index ? after : before
      ),
    }))
  );
  steps.push({
    action: "done",
    name: "",
    states: archives.map(() => "complete"),
  });
  const last = steps.findIndex(
    ({ action, name }) => previous === `${action}:${name}`
  );
  const start = previous === "start";
  ok(start || (last !== -1 && steps[last + 1]), "Unknown release step");
  const holding = holdingTag(version, run.id);
  const results = await Promise.all(
    archives.map((pkg, i) =>
      publication(pkg, holding, start ? undefined : steps[last + 1].states[i])
    )
  );
  const states = results.map(({ state }) => state);
  const step = steps.find((item) => isDeepStrictEqual(item.states, states));
  ok(step, "Packages are out of release order");
  ok(
    new Set(
      results.map(({ latest }) => latest).filter((value) => value !== version)
    ).size <= 1,
    "Inconsistent prior versions"
  );
  if (start) {
    const existing = archives.filter((_, index) => states[index] !== "missing");
    if (existing.length) {
      ok(run.attempt > 1, "Refusing to reuse an existing version");
      verifyProvenance(existing, { ...run, attempt: run.attempt - 1 });
    }
  } else if (states.every((state) => state === "held")) {
    verifyProvenance(archives, run);
  }
  await Promise.all(
    archives.map((pkg, index) => confirmTags(pkg, holding, results[index]))
  );
  if (step.action === "done") {
    return "done";
  }
  return [
    step.action,
    step.name,
    version,
    holding,
    archivePath(step.name, version),
  ].join(" ");
};

if (import.meta.main) {
  const [mode, previous] = process.argv.slice(2);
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
  ok(sha && id && /^[1-9]\d*$/u.test(id));
  ok(Number.isSafeInteger(attempt) && attempt > 0);
  if (mode === "next") {
    const step = await nextStep(
      packages.map(packed),
      { id, sha, attempt },
      previous
    );
    checkRef(sha);
    console.log(step);
  } else {
    strictEqual(mode, "check");
    checkRef(sha);
  }
}
