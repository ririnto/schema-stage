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

## Check the change

Run the [workspace checks](README.md#check-changes) before opening a pull request.

For changes to source-block ownership or topology projection, read the [formal-verification skill](.agents/skills/formal-verification/SKILL.md) and recheck its implementation correspondence.

- Test observable behavior through public interfaces: actual runtime results, CLI output and exit status, validated data, rendered UI and keyboard or pointer interactions.
- Remove tests that only assert fixed source strings, configuration fields or the same input values.
- Keep security and data-integrity checks that exercise real acceptance or rejection paths.
- Explain workflows, rationale and non-obvious public contracts in documentation; link to code, configuration or CLI help instead of repeating discoverable values.
- Avoid comments that restate the implementation; retain required notices and consequential safety reasoning.
