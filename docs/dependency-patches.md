# Dependency patches

When a dependency may be patched, how to do it, and the log of every patch with where upstream stands. Patches are made with `bun patch` and live in `patches/`.

## Rules

Patch only when all of these hold:

- It's a bug or missing behaviour users hit, or a blocker for a planned feature.
- The app can't fix or work around it cleanly through the package's public API, config, overrides or wrapping.
- No released version has the fix, or upgrading isn't practical now, with the reason written in the log entry.

And:

- Keep a patch as small as possible: no refactors, no extra features.
- One patch fixes exactly one thing and has its own log entry.
- More than 3 active patches on one package, or more than 5 in the repo: ask the user whether to replace, fork or pin that package instead of adding another.
- Never post to an upstream repo (issue, comment, PR) without the user's approval. Draft the text and show it first.

## Deciding, in order

1. Try an app-level fix first. Write down why it doesn't work.
2. Spawn the upstream-research subagent ([brief](#upstream-research-subagent-brief)).
3. If a release has the fix, upgrade instead.
4. If not, [make a patch](#making-a-patch).

## Upstream-research subagent brief

Copy this, fill in the three inputs, and spawn it as a subagent.

```text
Research upstream for a dependency we may patch. Read only; do not post,
comment, react or open anything in the upstream repo.

Package: <name>
Installed version: <version>
Behaviour we need: <one or two sentences: what happens now, what we need instead>

Check:
1. The changelog and releases after the installed version, including canary,
   next, beta or rc tags. Does any of them change this behaviour?
2. The upstream repo's open and closed issues and pull requests about this
   behaviour. For each: state (open, closed, merged), and any maintainer
   statement on whether they would accept or merge it.
3. Discussions or docs that describe a supported way to get the behaviour.

Report a list, one item per finding: link, version or state, and a one-line
verdict (fixes it / partly / unrelated / maintainer declined / no response).
End with a one-line overall verdict: upgrade to <version>, or no release fixes
it, plus the best issue or PR to follow, if any.
```

## Making a patch

1. `bun patch <pkg>`, then edit every built entry that holds the code (ESM and CJS, e.g. `dist/*.mjs` chunks and `dist/*.js`), then `bun patch --commit <pkg>`. Check it with `--dry-run` first if unsure.
2. Restart the dev server, clear Vite's dependency cache if the package is pre-bundled, and check that the served module has the change.
3. Add a one-line comment at the use site naming the patch file.
4. Add a test that fails if the patch stops applying.
5. Draft an upstream issue or comment (problem, repro, proposed fix). Post it only with the user's approval.
6. Add the log entry below.

## Upgrading a patched package

1. Run the upstream-research subagent again.
2. If the new release has the fix, drop the patch (remove it from `patchedDependencies` and `patches/`) and move the log entry to Removed, with the version that fixed it.
3. Otherwise, make the patch again on the new version (built file names can change between releases) and update the entry.
4. Run the guarding test.

## Log

### Active

| Package@version | Patch file | What changes | Why | Upstream (link, state) | Guarding test | Date |
| --- | --- | --- | --- | --- | --- | --- |
| `@puckeditor/core@0.24.0` | `patches/@puckeditor%2Fcore@0.24.0.patch` | In `chunk-DQXMVPVM.mjs`, `index.js` and `no-external.js`: `otherDefault` (mouse off the handle, and pen) becomes `Distance({ value: 5 })` only, dropping the 200 ms `Delay`. In `onDragEnd`, `movedToNewPosition` is false when `thisPreview` is null. Touch and the handle are unchanged. | A press released right at the 200 ms activation ended a drag with no preview, which recorded a history entry (Undo on, no change) and announced "Draggable item … was dropped"; a longer press dragged the block onto itself ([#89](https://github.com/fraxxio/Sinwy/issues/89)). `DndConfig` can't set activation constraints. No release has a fix: 0.24.2 and the `0.24.3`/`0.25.0` canaries (to 2026-12-03) have the same code. | No issue for activation on movement or configurable sensors; our issue: not posted (draft awaiting approval). History half: [puck#1617](https://github.com/puckeditor/puck/issues/1617) (open, bug: a drop in place records history). Context: [puck#1630](https://github.com/puckeditor/puck/pull/1630) (merged, 0.21.3, added the `movedToNewPosition` check without the no-preview case); [puck#1810](https://github.com/puckeditor/puck/pull/1810) (merged, 0.24.0, `enableDragHandle` with Distance 5 on the handle only); [puck#1622](https://github.com/puckeditor/puck/pull/1622) (maintainer: the dnd-kit thresholds are "too long" for quick drags, not changed). The maintainer wants an issue from the template before a PR ([puck#1904](https://github.com/puckeditor/puck/pull/1904)). | `editor.e2e.ts` › clicking: "a press released just as a drag would start…" and "a press held without moving…" | 2026-12-06 |
| `@puckeditor/core@0.24.0` | `patches/@puckeditor%2Fcore@0.24.0.patch` (shared with the click-select entry above) | In `buildLayerNode` in `chunk-DQXMVPVM.mjs`, `index.js` and `no-external.js`: a component config's optional `layerLabel(item, { parent })` is called with the block's data and its parent node's data (or `null`), and a non-empty string it returns becomes the Layers row's label; otherwise Puck's `label ?? componentType` stays. Typed through `ComponentConfigExtensions` in `editor-config.tsx`. | Layers named every row by block type, so a page with five sections listed "Section" five times ([#82](https://github.com/fraxxio/Sinwy/issues/82)). The only app-level route, `overrides.outline`, gets no props and would mean rebuilding the draggable outline. No release has it: 0.24.2 and every `0.24.3`/`0.25.0` canary (to 0.24.3-canary.2d509ec9, 2026-12-03) still use `config.components[type]?.label ?? componentType`. | [puck#1753](https://github.com/puckeditor/puck/issues/1753) (open, `ready`, collaborator-opened: a `resolveLabel` on the component config used by outline, breadcrumbs and action bar; no PR) is the one to follow; our comment there: not posted (draft awaiting approval). [puck#1892](https://github.com/puckeditor/puck/issues/1892) (open, in triage: `overrides.outlineItem`). Unrelated: [puck#1752](https://github.com/puckeditor/puck/issues/1752)/[#1763](https://github.com/puckeditor/puck/pull/1763) (open, user-typed labels in `__puck.label`). | `editor.e2e.ts` › layers: "Layers rows carry the canvas names…" | 2026-12-07 |

### Removed

| Package@version | Patch file | Why removed | Date |
| --- | --- | --- | --- |
