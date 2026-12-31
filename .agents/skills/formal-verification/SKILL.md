---
name: formal-verification
description: Model-check asynchronous source-block ownership and prove directed topology membership. Use on changes to grid source loading, cancellation, paging, retries, or topology projection.
disable-model-invocation: true
---

# Formal verification

Install the frozen workspace dependencies, then run `pnpm formal`. It runs TLC, the Lean kernel with warnings treated as errors, and actual runtime replays independently. The separate public Check job uses the same entry point. An unavailable native runtime or sandbox is a blocked check, not a proof.

## Source block ownership (TLA+)

A superseded request or gesture cannot start a new load, commit rows, refresh the current view, or move its page. A completed current block may expose rows only if the host response matches the requested snapshot and passes the document parser. Without these rules, an operator could act on data belonging to an earlier source or page.

Implementation correspondence at `aa65aed91e013084f234827fcc9c1b648b2c3dbe`:

| Model | Implementation |
| --- | --- |
| `Owns`, `ReplacePolicy`, `Disconnect` | `packages/web/src/index.ts`: `#gridBlocks`, `disconnectedCallback`; `packages/web/src/grid-blocks.ts`: `#owns` |
| `Render`, `Begin`, `Cancel`, `Dispose` | `GridBlocks.update`, `#begin`, `#cancel`, `dispose` |
| `Start`, `Complete` | `GridBlocks.#load` before and after the awaited host call, including rejection; `checkedRows` |
| `Select`, `Retry` | `GridBlocks.#gesture`, `select`, `retry` |
| Visible ready state | `GridBlocks.update().current`; `packages/web/src/data-grid.ts` guards block row actions |
| Runtime witnesses | `tests/grid-blocks.test.ts`, `tests/grid-blocks.spec.ts`, packed source block consumers in `tests/installed.spec.ts` |

A single table has two host generations, at most three started block identities, and a two-page snapshot that shrinks to one page. The generation subsumes document and source identity, version, total and loader changes; the model includes the interval between policy replacement and rendering. Queue and completion are separate actions because the implementation queues a microtask and awaits a host promise. `staleEffect` records an effect at the instant the ownership predicate is false; it is not application state. Non-owned gestures and the finite bound can stutter. A valid result represents correct version, offset, row length and a successfully parsed document. This is a bounded safety check, not a proof of parser internals, host authorization, unbounded state, reconnect liveness or multi-table scheduling.

Run `pnpm formal:tlc`; use Pstack's `/statechart` to read invariant violations as the shortest path and inspect the behavior graph when supported by the installed tools. A genuine failure must be replayed against production, step by step, before it is classified as a code bug.

## Directed edge membership (Lean)

Each original edge belongs to exactly one projected directed endpoint/kind group. An edge in the reverse direction or of a different kind must not be silently merged; that would hide observed versus configured relationships.

Implementation correspondence at `400f9e86a0df4c0dc344cbed1d207dd18979ff2d`:

| Proof | Implementation |
| --- | --- |
| `projectedKey`, `appendMember`, `accumulate_exact`, `exact_partition` | `packages/core/src/topology.ts`: `projectEdges` looks up representatives by the validated endpoint indices, creates a directed tuple key and appends the original edge ID to its group |
| `distinct_directions`, `distinct_kinds` | `projectEdges` key contains source, target and kind in order |
| Runtime witness | `tests/topology.test.ts` enumerates all ordered pairs and both kinds across an explicit hierarchy with delimiter/quote/Unicode-sensitive identities and reversed input |

The Lean proof is for arbitrary finite edge lists and a total representative function. The preparation boundary indexes valid endpoints and records the hierarchy before a projection is requested. The prepared snapshot test exercises that boundary and its isolation from mutations; the proof abstracts from the indexing representation. It proves exact member multiplicity before the final sort, with tuple equality as the representation of the JavaScript map key. It does not prove the breadth-first hierarchy traversal, endpoint indexing, ECMAScript JSON serialization, runtime validation, or GPU rendering; the independent runtime oracle exercises actual projected keys and identities across depth and input order. The proof must close without a sorry, custom axiom or unchecked native computation. Inspect the printed axiom audit and use Pstack `/statechart` to explain the proof where its supported Lean version matches.

## Negative controls and maintenance

In disposable copies only, exercise the failure modes before updating a verification sync commit:

- TLC: bypass `Owns` in `Start`, `Complete`, `Select` or `Retry`; each must violate `NoStaleEffect`. Treat malformed completion as ready; `OnlyValidReady` must fail. Remove cancellation in `Begin` or remove the page clamp in `Render`; the corresponding owner or bounds invariant must fail.
- Lean: duplicate an ID in `appendMember`; the exact-partition proof must fail. Keep the property and repair the model, not the expected membership.
- Runtime: in separate copies of `grid-blocks.ts`, remove the queued/post-await/rejection ownership checks, the version check, the gesture ownership guard, cancellation, or clamping. Run the existing focused replay tests against each mutant. In a copied `topology.ts`, replace the key with delimiter concatenation, omit the kind, or include the original edge ID to split matching groups; the actual partition test must fail. Restore the source copies and rerun the unchanged tests.

For a change that touches the mapped functions or their callers, read the covered diff since the recorded implementation commit, reconcile each atomic action or proof definition, and run the checks and negative controls. Advance each sync commit only after its corresponding check and runtime witness pass on the updated code. Never weaken a property to hide a real bug. Use Pstack's `/maintain-formal-verification-skill` for changes that skipped these steps.
