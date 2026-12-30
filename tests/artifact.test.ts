import { AssertionError } from "node:assert";

import { expect, it } from "vitest";

import { selectArtifact } from "../.github/scripts/artifact.ts";

const run = { id: "42", attempt: 1, tag: "v1.0.0", sha: "a".repeat(40) };
const job = {
  name: "check",
  run_attempt: 1,
  run_id: 42,
  head_sha: run.sha,
  status: "completed",
  conclusion: "success",
  started_at: "2026-01-01T00:00:00Z",
  completed_at: "2026-01-01T00:01:00Z"
};
const upload = {
  name: "packages-1",
  id: 81,
  created_at: "2026-01-01T00:00:59Z",
  expired: false,
  digest: `sha256:${"b".repeat(64)}`,
  workflow_run: { id: 42, head_sha: run.sha, head_branch: run.tag }
};
const retry = { ...run, attempt: 2 };
const rebuilt = {
  ...job,
  run_attempt: 2,
  started_at: "2026-01-01T00:02:00Z",
  completed_at: "2026-01-01T00:03:00Z"
};

it("matches the current job output to the uploaded package set", () => {
  expect(selectArtifact({ ...run, output: "81" }, [job], [upload])).toBe(81);
  expect(() =>
    selectArtifact({ ...run, output: "82" }, [job], [upload])
  ).toThrow("Upload ID mismatch");
});

it("keeps the original upload when a publisher retry repeats the successful job timestamps", () => {
  const replay = { ...job, run_attempt: 2 };
  expect(selectArtifact(retry, [replay, job], [upload])).toBe(81);
  expect(() =>
    selectArtifact(
      retry,
      [job, replay],
      [upload, { ...upload, id: 82, name: "packages-2" }]
    )
  ).toThrow(AssertionError);
});

it("reuses the successful build when failed-job retry lists only the original check", () => {
  expect(selectArtifact({ ...retry, output: "81" }, [job], [upload])).toBe(81);
});

it("requires a fresh upload from a rebuilt check even if older uploads remain", () => {
  const jobs = [{ ...job, conclusion: "failure" }, rebuilt];
  const replacement = {
    ...upload,
    name: "packages-2",
    id: 82,
    created_at: rebuilt.completed_at
  };
  expect(() => selectArtifact(retry, jobs, [upload])).toThrow(AssertionError);
  expect(() => selectArtifact(retry, [job, rebuilt], [upload])).toThrow(
    AssertionError
  );
  expect(selectArtifact(retry, jobs, [replacement, upload])).toBe(82);
});

it.each(
  [
    [],
    [job, job],
    [{ ...job, run_id: 43 }],
    [{ ...job, head_sha: "other" }],
    [{ ...job, status: "in_progress" }],
    [{ ...job, conclusion: "failure" }],
    [{ ...job, run_attempt: 2 }]
  ].map((jobs) => ({ jobs }))
)("rejects invalid check history %#", ({ jobs }) => {
  expect(() => selectArtifact(run, jobs, [upload])).toThrow(AssertionError);
});

it.each(
  [
    [],
    [upload, { ...upload, id: 82 }],
    [{ ...upload, name: "packages-2" }],
    [{ ...upload, created_at: rebuilt.started_at }],
    [{ ...upload, id: 0 }],
    [{ ...upload, expired: true }],
    [{ ...upload, digest: "" }],
    [{ ...upload, workflow_run: { ...upload.workflow_run, id: 43 } }],
    [
      {
        ...upload,
        workflow_run: { ...upload.workflow_run, head_sha: "other" }
      }
    ],
    [
      {
        ...upload,
        workflow_run: { ...upload.workflow_run, head_branch: "main" }
      }
    ]
  ].map((uploads) => ({ uploads }))
)("rejects invalid upload evidence %#", ({ uploads }) => {
  expect(() => selectArtifact(run, [job], uploads)).toThrow(AssertionError);
});
