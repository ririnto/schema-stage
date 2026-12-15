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

Changesets consumes the notes and updates all three package versions and changelogs together. Review the highest requested bump, the changelog entries and the deleted notes. Keep the root and `apps/demo` private and unversioned. Only `packages/core`, `packages/react` and `apps/cli` produce release archives. React and the CLI must retain `workspace:*` for core, which pnpm replaces with the exact version when packing. Commit the version changes, changelogs and note deletions in one PR.

## Tag the reviewed commit

After merge, check that `main` still contains the reviewed release and no new pending notes. If another note landed, prepare and review the updated release before tagging. The release check rejects unconsumed notes and prerelease state. Only the tag workflow publishes to npm. Do not run `changeset publish` or `changeset git-tag`.

The maintainer starts a release by pushing a new stable Git tag such as `v1.2.3` at the current `main` commit. The tag must match all three package versions. Keep `main` and the tag fixed until the run finishes. A merge alone does not publish packages.

The [publish workflow](../.github/workflows/publish.yaml) serializes releases. It runs [release.ts](../.github/scripts/release.ts) from the repository root. Its check job builds the packages, packs them, tests the archives with a temporary consumer and uploads the same files. Only the publish job can request an OIDC token. Each package needs a [trusted publisher](https://docs.npmjs.com/trusted-publishers/#managing-dist-tags-with-trusted-publishing) for this repository and `publish.yaml` with direct publishing and dist-tag management enabled.

## Order and verification

1. Publish `@schema-stage/core`, `@schema-stage/react` and `schema-stage` in order under `holding-<version>-<run-id>`. The renderer and CLI both require the exact core version. The new versions are public and installable explicitly during this phase.
2. Read the registry's version records, install metadata and dist-tags. Compare each downloaded tarball with the tested bytes and SHA-512 digest. Wait for each version’s attestation endpoint to return its provenance bundle. Install the exact versions with lifecycle scripts disabled, then use `npm audit signatures` to verify the signatures. Check each signed subject, workflow certificate, Git tag, source commit and run identity.
3. Move `latest` to core, React and finally the CLI. Confirm each change before starting the next. npm updates packages separately, so a reader can briefly see different versions. Remove the temporary tags only after all three packages report the new `latest`.

## Recovering a failed run

Inspect the failed step and the public tags. For a transient error, use **Re-run failed jobs** on the same run. Its ID and holding tag stay fixed. A failed publish job reuses the tested artifact from the check job. The workflow waits for registry propagation, including stale 404 responses and `0.0.0-stage` metadata. A 404 from the exact attestation URL uses the same bounded wait. Malformed responses and signature verification failures stop the run.

A retry accepts only an ordered prefix of published packages, promotions or cleanup operations. It checks the bytes and provenance of every existing version against earlier attempts in the same run. A failure leaves the observed tags in place. If a version conflicts, a tag is unexpected, or the source has changed, stop and investigate. Never move a Git tag, republish a version or roll back a newer `latest`.
