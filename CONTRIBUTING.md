# Contributing to Schema Stage

[Install dependencies and build](README.md#build-and-try-the-examples-locally) from the repository root.

## Describe a package change

Skip the changeset for documentation or tooling changes that need no release.

For a package change, run `pnpm changeset add` and select the packages you changed. Choose a patch for a fix, a minor for a new capability or a major for a breaking change. Explain the effect on users and any steps they need to take. Commit the generated Markdown file in `.changeset/` with your change.

For a React fix, you can create the note in one command.

```sh
pnpm changeset add --patch @schema-stage/react -m "Keep focus on the submit button while saving."
```

Run `pnpm check:changesets` to preview the release. The [fixed release group](.changeset/config.json) takes the highest requested bump. Leave version numbers and changelogs for the [release PR](docs/releases.md).

## Verify the change

Run the [workspace checks](README.md#verify-changes) before opening a pull request.
