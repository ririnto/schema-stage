# Contributing to Schema Stage

Use Node.js 24 and the pnpm version pinned in `package.json`. Run `pnpm install --frozen-lockfile` from the repository root.

## Describe a package change

If users need a new package version, run `pnpm changeset add` and select the packages you changed. Choose a patch for a fix, a minor for a new capability or a major for a breaking change. Explain the effect on users and any steps they need to take. Commit the generated Markdown file in `.changeset/` with your change.

For example, to record a React fix in one command, run the following.

```sh
pnpm changeset add --patch @schema-stage/react -m "Keep focus on the submit button while saving."
```

Run `pnpm check:changesets` to preview the release. The three public packages share the highest requested bump. Leave version numbers and changelogs for the [release PR](docs/releases.md). Skip the note for documentation or tooling changes that need no release.

## Verify the change

Run the [workspace checks](README.md#verify-changes) before opening a pull request.
