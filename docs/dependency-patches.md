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

### Removed

| Package@version | Patch file | Why removed | Date |
| --- | --- | --- | --- |
