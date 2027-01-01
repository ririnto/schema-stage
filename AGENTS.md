# Agent guide

Schema Stage supplies a UI schema, renderers, and consumer packages.

## Start here

- Read poteto-mode and every Pstack principle before development.
- Use the [development entry points] and [contribution guidance].
- Read [formal verification] for grid or topology invariants and replay tests.
- Read [frontend design] before changing the renderer or examples.

## Work and evidence

- Separate independent worktrees, temporary state, and ports.
- Order dependent work by the artifacts or contracts consumers need.
- Use the [check guide] and exercise affected packages in a packed consumer.
- For UI changes, exercise rendered controls with keyboard and pointer input.
- For changed invariants, demonstrate that a test rejects a reachable fault.
- Restore the correct implementation and rerun the check.
- Use local fixtures without production credentials or services.
- Update affected skills when an interface, call, or assumption changes.

[development entry points]: README.md#build-and-try-the-examples-locally
[contribution guidance]: CONTRIBUTING.md
[formal verification]: .agents/skills/formal-verification/SKILL.md
[frontend design]: .agents/skills/frontend-design/SKILL.md
[check guide]: README.md#check-changes
