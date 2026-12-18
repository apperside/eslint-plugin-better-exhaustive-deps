# Stable hooks in exhaustive-deps: design and plan

**Goal:** remove `exhaustive-deps` false positives on custom hooks that return stable values,
without `disable` comments all over the code.

## Approaches considered

- **JS plugin (chosen).** oxlint stays the official one, and CI only needs a package. oxlint's JS
  plugins are in alpha.
- **Fork of oxc.** Native rule and full control over the language server, but it needs builds for
  every platform and constant realignment.

## Decisions

- `stableHooks` option: a list of exact names, no regular expressions.
- Everything the hook returns is stable: the whole value, or a destructured object or array.
- A stable value that is already listed as a dependency is not reported.
- Without the option or the plugin's comments, the rule behaves like the official one.
- The rule is extracted from `eslint-plugin-react-hooks` (MIT) with a repeatable script, which stops
  if the official code changes around the patched places.

## Out of scope for phase 1

- Partial stability (for example, only the setter). The list could accept objects in the future.
- A "mark as stable" quick fix.
- Publishing to npm.

## Plan

1. End-to-end tests in `test/`, run with the real oxlint binary.
2. `scripts/sync-upstream.mjs` generates `src/exhaustive-deps.js`; `--check` verifies it is aligned.
3. `src/index.js` exposes the `hooks` plugin.
4. README with installation, configuration and limitations.
5. Verification as a package installed in another project, and in the language server.

## Phase 2: quick fixes

- "Mark as stable" writes `// exhaustive-deps-stable-hooks <hook>` at the top of the file: a JS
  plugin can only edit the open file, not the configuration.
- "Ignore variable" writes `// exhaustive-deps-disable-next-line <variable>` above the array. It
  covers both missing and unnecessary dependencies.
- **Rejected: `oxlint-disable-next-line hooks/exhaustive-deps(variable)`.** oxlint doesn't apply it
  and, with `--report-unused-disable-directives --fix`, deletes it.
- Updating the dependencies stays first, because `--fix-suggestions` only applies the first one.
