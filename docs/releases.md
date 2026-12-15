# Releasing schema-stage

## Prepare a version PR

Start on a clean branch from the latest `main` with dependencies installed. Run `pnpm check:changesets` to see the plan for all [pending notes](../CONTRIBUTING.md#describe-a-package-change). If no packages need a bump, stop here.

```sh
pnpm changeset version
pnpm install --frozen-lockfile
pnpm build
pnpm check
pnpm test:browser
```

Changesets consumes the notes and updates all three package versions and changelogs together. Review the highest requested bump, the changelog entries and the deleted notes. Keep the root, `apps/demo` and `apps/viewer` private and unversioned. Only `packages/core`, `packages/react` and `apps/cli` produce release archives. React and the CLI must retain `workspace:*` for core, which pnpm replaces with the exact version when packing. Commit the version changes, changelogs and note deletions in one PR.

## Review the release commit

After merge, check that `main` still contains the reviewed release and no new pending notes. If another note landed, prepare and review the updated release before tagging. The release check rejects unconsumed notes and prerelease state. Only the tag workflow publishes to npm. Do not run `changeset publish` or `changeset git-tag`.

The maintainer starts a release by pushing a new stable Git tag such as `v1.2.3` at the current `main` commit. The tag must match all three package versions. Keep `main` and the tag fixed until the run finishes. A merge alone does not publish packages.

## Confirm the publishing configuration

Confirm that all three packages allow direct publication through the [npm trusted publisher](https://docs.npmjs.com/trusted-publishers/) for `ririnto/schema-stage` and `publish.yaml`. The [workflow](../.github/workflows/publish.yaml) uses GitHub-hosted Linux runners and Node.js 24.24.0 with npm 11.21.3. Only the publisher can request an OIDC token. It needs no npm token or separate dist-tag operation.

Each package has one permanent [distribution tag](https://docs.npmjs.com/cli/v11/commands/npm-dist-tag/), `latest`. Check that all three point to the same previous stable version before starting. Avoid concurrent manual registry changes. The `npm-release` concurrency group serializes workflow runs only.

## Order and verification

1. The read-only check job verifies the Git tag and main commit, builds the workspace, tests the packed packages in a clean consumer and runs Chromium tests. It uploads the three tested tarballs together as `packages-<attempt>`.
2. The publisher matches the upload to the successful check using GitHub's run, commit, tag and job timestamps. It downloads that artifact by ID, requires a matching digest and checks the complete file inventory, packed manifests and exact core dependencies. It never repacks the release.
3. The publisher checks all three registry entries before writing. It publishes `@schema-stage/core`, then `@schema-stage/react`, then `schema-stage`. Each npm publish sets `latest` directly. A package is public immediately, so readers can see different versions during a release. Both leaf packages require the exact core version.
4. After each publication, the publisher waits for the version endpoint, install metadata, full metadata and dist-tags to agree. It compares the downloaded bytes and SHA-512 integrity with the tested archive. It installs the exact package with lifecycle scripts disabled and runs `npm audit signatures`. The signed subject, certificate, workflow, source commit, tag and run must match before another package can publish.

## Recovering a failed run

Record the run ID, tag and commit. Inspect the failed step and the three public `latest` values. For a transient failure or lost response, use [Re-run failed jobs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs) on the original run. Keep main and the tag fixed. A publisher-only retry reuses the successful check's artifact. A rebuilt check must supply its own upload. Missing, expired, conflicting or ambiguous evidence blocks publication.

A retry can resume after core, after core and React, or after all three. It verifies each existing version against the tested bytes and an earlier attempt of the same run before skipping it. If all three verify, it makes no writes. After a write the publisher polls reads up to 48 times at ten-second intervals for stale metadata, missing tarballs or delayed attestations. A failed npm command stops the job. Wait for registry views to converge before retrying.

Stop and investigate if the group is out of order, another version or tag conflicts, provenance fails or an alias stays behind. Never move the Git tag, overwrite a version or roll back a newer `latest`. There is no cross-package transaction or automatic rollback.
