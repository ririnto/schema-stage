# Releasing schema-stage

## Prepare a version PR

Start on a clean branch from the latest `main` with [dependencies installed](../README.md#build-and-try-the-examples-locally). Run `pnpm check:changesets` to preview [pending notes](../CONTRIBUTING.md#describe-a-package-change). Stop if no package needs a bump.

```sh
pnpm changeset version
pnpm install --frozen-lockfile
pnpm build
pnpm exec playwright install chromium
pnpm check
```

Review the highest requested bump for the [fixed release group](../.changeset/config.json). Check that the changelogs account for every consumed note. Keep the workspace root, demo and viewer private and unversioned. Workspace dependencies use `workspace:*` so pnpm packs the exact release version. Commit the version changes, changelogs and note deletions in one PR.

## Review the release commit

After merge, confirm that `main` contains the reviewed release and has no pending notes or prerelease state. If another note landed, prepare and review an updated version PR before tagging.

## Confirm the publishing configuration

Before creating a tag, check all release packages.

- Confirm that each [npm trusted publisher](https://docs.npmjs.com/trusted-publishers/) allows direct publication from [`publish.yaml`](../.github/workflows/publish.yaml) in `ririnto/schema-stage`.
- Check that [`latest`](https://docs.npmjs.com/cli/v11/commands/npm-dist-tag/) is the only distribution tag and points to the same previous stable version for all release packages.
- Ensure that nobody else will change the registry during the release.

### First publication of the native packages

The direct release workflow requires existing public packages with a stable `latest` and a configured trusted publisher. Verify the public package metadata and confirm account-side settings with a maintainer. An absent package or npm's `0.0.0-stage` placeholder blocks the direct release. A successful public registry lookup alone gives no information about the account's trusted-publisher settings.

[npm's staged publishing guide](https://docs.npmjs.com/staged-publishing/) documents first publication via a stage request followed by maintainer approval with 2FA. [Trusted publishing](https://docs.npmjs.com/trusted-publishers/) is configured in package settings. Before using either path for `@schema-stage/web` and `@schema-stage/vue`, coordinate the initial artifacts, the prior `latest` versions the direct workflow will see, and the workflow's allowed direct-publish action. Record this decision in [#134](https://github.com/ririnto/schema-stage/issues/134) before tagging.

Workflow concurrency only serializes workflow runs. Only the publish job can request an OIDC token. Do not supply an npm token, set tags manually on npm, or run `changeset publish` or `changeset git-tag`.

## Start the release

A maintainer pushes a new stable Git tag such as `v1.2.3` at the current `main` commit. The version must match all release packages. Only the new tag starts publication. Keep `main` and the tag fixed until the run finishes.

## Order and verification

The read-only check verifies the tag and commit, builds the workspace, tests the archives in a clean consumer and runs Chromium tests. The publisher [matches the artifact](../.github/scripts/artifact.ts) to the successful check and [verifies the archives](../.github/scripts/archive.ts) without repacking them. Missing, expired, conflicting or ambiguous evidence blocks publication.

The publisher checks all package registry entries before writing. It publishes `@schema-stage/core`, then `@schema-stage/web`, `@schema-stage/react`, `@schema-stage/vue`, and `schema-stage`. Each publication updates `latest` immediately, so users can see different versions during the run.

After each write, the publisher waits for the [registry views](../.github/scripts/registry.ts) to agree and compares the bytes and SHA-512 digest with the tested archive. It installs the exact version with lifecycle scripts disabled and runs `npm audit signatures`. The [signature and provenance checks](../.github/scripts/provenance.ts) must tie that archive to the release workflow, commit, tag and run before publication continues.

## Recovering a failed run

Record the run ID, tag and commit. Inspect the failed step and all public `latest` values before retrying. A failed npm command stops the job even if the registry accepted the write.

Stop and investigate if packages appeared out of order, a version or tag conflicts, provenance fails or a registry view stays behind. Never move the Git tag, overwrite a version or roll back a newer `latest`. There is no cross-package transaction or automatic rollback.

For a transient failure or lost response, wait for the version endpoint, full metadata, install metadata and distribution tags to agree. Allow time for tarballs and attestations to appear. Use [Re-run failed jobs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs) on the original run with `main` and the tag unchanged.

A publisher-only retry reuses the successful check's artifact. A rebuilt check must supply its own upload. The publisher skips a version only after matching its bytes and provenance to an earlier attempt of the same run. If all versions verify, the retry makes no writes.
