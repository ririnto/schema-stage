import { ok, strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";

import { integer, object, objects, text } from "./json.ts";

interface Run {
  id: string;
  sha: string;
  tag: string;
  attempt: number;
  output?: string;
}

interface Job {
  name: string;
  run_id: number;
  run_attempt: number;
  head_sha: string;
  status: string;
  conclusion: string;
  started_at: string;
  completed_at: string;
}

interface Upload {
  name: string;
  id: number;
  created_at: string;
  expired: boolean;
  digest: string;
  workflow_run: { id: number; head_sha: string; head_branch: string };
}

const checkUpload = (upload: Upload, run: Run, checks: Map<string, Job>) => {
  const job = checks.get(upload.name);
  ok(job, "Unexpected upload");
  ok(Number.isSafeInteger(upload.id) && upload.id > 0);
  strictEqual(String(upload.workflow_run.id), run.id);
  strictEqual(upload.workflow_run.head_sha, run.sha);
  strictEqual(upload.workflow_run.head_branch, run.tag);
  ok(/^sha256:[a-f0-9]{64}$/u.test(upload.digest));
  const time = Date.parse(upload.created_at);
  ok(
    Date.parse(job.started_at) <= time && time <= Date.parse(job.completed_at),
    "Upload outside check job"
  );
  return job;
};

export const selectArtifact = (run: Run, jobs: Job[], uploads: Upload[]) => {
  const checks = new Map<string, Job>();
  let latest: Job | undefined;
  for (const job of jobs.filter(({ name }) => name === "check")) {
    strictEqual(String(job.run_id), run.id);
    strictEqual(job.head_sha, run.sha);
    strictEqual(job.status, "completed");
    ok(
      Number.isSafeInteger(job.run_attempt) &&
        job.run_attempt > 0 &&
        job.run_attempt <= run.attempt
    );
    const name = `packages-${job.run_attempt}`;
    ok(!checks.has(name), "Duplicate check job");
    checks.set(name, job);
    if (latest === undefined || job.run_attempt > latest.run_attempt) {
      latest = job;
    }
  }
  ok(latest?.conclusion === "success", "Missing successful check");
  strictEqual(new Set(uploads.map(({ id }) => id)).size, uploads.length);
  strictEqual(new Set(uploads.map(({ name }) => name)).size, uploads.length);
  const matches = uploads.filter((upload) => {
    const job = checkUpload(upload, run, checks);
    return (
      job.started_at === latest.started_at &&
      job.completed_at === latest.completed_at &&
      job.conclusion === "success"
    );
  });
  strictEqual(
    matches.length,
    1,
    "Expected one upload from the successful check"
  );
  const [artifact] = matches;
  strictEqual(artifact.expired, false, "Expired upload");
  if (run.output !== undefined && run.output.length > 0) {
    strictEqual(String(artifact.id), run.output, "Upload ID mismatch");
  }
  return artifact.id;
};

const inventory = (id: string, key: "jobs" | "artifacts") => {
  const path = `repos/ririnto/schema-stage/actions/runs/${id}/${key}?per_page=100${key === "jobs" ? "&filter=all" : ""}`;
  const pages = objects(
    JSON.parse(
      execFileSync("gh", ["api", "--paginate", "--slurp", path], {
        encoding: "utf-8"
      })
    )
  );
  const items = pages.flatMap((page) => objects(page[key]));
  ok(
    pages.length && pages.every((page) => page.total_count === items.length),
    "Incomplete run inventory"
  );
  return items;
};

const jobFrom = (job: Record<string, unknown>): Job => ({
  name: text(job.name),
  run_id: integer(job.run_id),
  run_attempt: integer(job.run_attempt),
  head_sha: text(job.head_sha),
  status: text(job.status),
  conclusion: text(job.conclusion),
  started_at: text(job.started_at),
  completed_at: text(job.completed_at)
});

const uploadFrom = (upload: Record<string, unknown>): Upload => {
  const run = object(upload.workflow_run);
  ok(typeof upload.expired === "boolean");
  return {
    name: text(upload.name),
    id: integer(upload.id),
    created_at: text(upload.created_at),
    expired: upload.expired,
    digest: text(upload.digest),
    workflow_run: {
      id: integer(run.id),
      head_sha: text(run.head_sha),
      head_branch: text(run.head_branch)
    }
  };
};

if (import.meta.main) {
  const {
    GITHUB_RUN_ID: id,
    GITHUB_SHA: sha,
    GITHUB_REF_NAME: tag,
    PACKAGE_ARTIFACT: output
  } = process.env;
  const attempt = Number(process.env.GITHUB_RUN_ATTEMPT);
  ok(
    id !== undefined &&
      /^[1-9]\d*$/u.test(id) &&
      sha !== undefined &&
      sha.length > 0 &&
      tag !== undefined &&
      tag.length > 0 &&
      Number.isSafeInteger(attempt) &&
      attempt > 0
  );
  console.log(
    selectArtifact(
      { id, sha, tag, attempt, output },
      inventory(id, "jobs")
        .filter((job) => job.name === "check")
        .map(jobFrom),
      inventory(id, "artifacts").map(uploadFrom)
    )
  );
}
