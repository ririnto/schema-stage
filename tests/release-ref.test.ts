import { execFileSync } from "node:child_process";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, it } from "vitest";

import { version } from "../.github/scripts/archive.ts";

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, {
    cwd,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"]
  }).trim();

it("keeps an immutable published tag retryable after main advances but rejects unrelated history", () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "release-ref-"));
  const source = path.join(directory.path, "source");
  const remote = path.join(directory.path, "remote.git");
  const checkout = path.join(directory.path, "checkout");
  const tag = `v${version}`;
  git(directory.path, "init", "--bare", "--initial-branch=main", remote);
  git(directory.path, "init", "--initial-branch=main", source);
  git(source, "config", "user.name", "Release fixture");
  git(source, "config", "user.email", "fixture@example.test");
  git(source, "commit", "--allow-empty", "-m", "Release");
  const sha = git(source, "rev-parse", "HEAD");
  git(source, "tag", tag);
  git(source, "remote", "add", "origin", remote);
  git(source, "push", "origin", "main", tag);
  git(directory.path, "clone", remote, checkout);
  git(checkout, "checkout", "--detach", tag);
  const entry = new URL("../.github/scripts/release.ts", import.meta.url).href;
  const check = (initial: boolean) =>
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import { checkRef } from ${JSON.stringify(entry)}; checkRef(${JSON.stringify(sha)}, ${initial});`
      ],
      {
        cwd: checkout,
        env: { ...process.env, GITHUB_REF: `refs/tags/${tag}` },
        stdio: ["ignore", "pipe", "pipe"]
      }
    );
  expect(() => check(true)).not.toThrow();
  git(source, "commit", "--allow-empty", "-m", "Later work");
  git(source, "push", "origin", "main");
  expect(() => check(false)).not.toThrow();
  expect(() => check(true)).toThrow(/Release must start/u);
  const tree = git(source, "rev-parse", "HEAD^{tree}");
  const unrelated = git(source, "commit-tree", tree, "-m", "Unrelated history");
  git(source, "push", "origin", `${unrelated}:refs/heads/unrelated`);
  git(remote, "update-ref", "refs/heads/main", unrelated);
  expect(() => check(false)).toThrow(/merge-base/u);
});
