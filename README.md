# eslint-plugin-better-exhaustive-deps

An ESLint plugin with React's official `exhaustive-deps` rule, plus the option to **ignore custom
hooks** and **richer quick fixes**. It also works in [oxlint](#oxlint).

## Ignore custom hooks

The official rule knows that `useRef` and the setter from `useState` are stable, but not your own
hooks. List them once in `stableHooks`:

```json
"hooks/exhaustive-deps": ["warn", { "stableHooks": ["useRouter"] }]
```

and what they return is no longer required as a dependency:

```jsx
const router = useRouter();
const { push } = useRouter();

useEffect(() => {
  router.refresh();
  push('/home');
}, []); // no warning
```

Names must match exactly. You can still list a stable value as a dependency: it is not reported.

## Richer quick fixes

For a missing or unnecessary dependency, the official rule offers a single fix: rewrite the array.
This plugin also lets you mark the hook as stable, or ignore just that variable:

```text
⚠ React Hook useEffect has a missing dependency: 'router'.

  Quick fix
  ├─ Update the dependencies array to be: [router]
  ├─ Mark 'useRouter' as a stable hook in this file      ← new
  └─ Ignore 'router' in this dependency array            ← new
```

| Quick fix | What it does |
|---|---|
| **Update the dependencies array** | Adds missing dependencies and removes unnecessary ones, like the official rule. |
| **Mark as a stable hook** | Adds `// exhaustive-deps-stable-hooks useRouter` at the top of the file. The hook's values are no longer required anywhere in that file. |
| **Ignore in this dependency array** | Adds `// exhaustive-deps-disable-next-line router` above the array. Every other variable is still checked, unlike with a regular `disable` comment. |

"Mark as a stable hook" is offered when the variable comes directly from a custom hook, not from
React's own hooks such as `useState`. "Ignore" also works for dependencies that are listed but not
used. On the command line, `--fix-suggestions` in oxlint only applies the first one.

To make a hook stable across the whole project, use [`stableHooks`](#ignore-custom-hooks) instead.

## Installation

The package is not published to npm. Install it from GitHub, in the folder that contains your
lint configuration:

```sh
pnpm add -D github:apperside/eslint-plugin-better-exhaustive-deps
```

The lockfile pins the installed commit. To move to the latest version:

```sh
pnpm update eslint-plugin-better-exhaustive-deps
```

## Configuration

### ESLint

In `eslint.config.js` (tested with ESLint 10):

```js
import hooks from 'eslint-plugin-better-exhaustive-deps';

export default [
  // ...your JSX and TypeScript configuration
  {
    plugins: { hooks },
    rules: {
      'hooks/exhaustive-deps': ['warn', { stableHooks: ['useRouter', 'useDispatch'] }],
    },
  },
];
```

If you also use `eslint-plugin-react-hooks`, turn `react-hooks/exhaustive-deps` off.

### oxlint

The same package works in oxlint, through its JS plugins. In `.oxlintrc.json`:

```json
{
  "plugins": ["react"],
  "jsPlugins": ["eslint-plugin-better-exhaustive-deps"],
  "rules": {
    "react/exhaustive-deps": "off",
    "hooks/exhaustive-deps": ["warn", { "stableHooks": ["useRouter", "useDispatch"] }]
  }
}
```

`"plugins"` replaces oxlint's default plugins: if your project already has a list, keep yours.
Turn the native rule off, otherwise every problem is reported twice.

The official `additionalHooks` option is still available in both.

## Comments

The quick fixes write these comments for you, but you can also write them by hand.

Mark hooks as stable in a single file:

```js
// exhaustive-deps-stable-hooks useRouter, useDispatch
```

Ignore specific variables in the dependency array on the next line. Other variables are still
reported:

```js
useEffect(() => {
  router.push(id);
  // exhaustive-deps-disable-next-line router, id -- only on mount
}, []);
```

This also covers dependencies that are listed but not used ("unnecessary dependency"), for values
that only exist to trigger a recalculation:

```js
// exhaustive-deps-disable-next-line refreshKey -- forces a recalculation
const data = useMemo(() => load(id), [id, refreshKey]);
```

- Separate names with commas. Properties such as `props.user` are accepted too.
- Ignoring an object also ignores its properties: `user` covers `user.id`.
- Always put the reason after `--`. Without it, every word is read as a variable name.

The comments deliberately don't start with `oxlint-disable`: oxlint would consider them unused,
and `--report-unused-disable-directives --fix` would delete them.

## Limitations

- **Everything a stable hook returns is stable.** With `const [value, setValue] = useAtom()`,
  `value` is no longer reported either. Don't list hooks that also return changing data.
- **Default values:** in `const { items = [] } = useFoo()`, `items` is considered stable too, even
  though `[]` is a new array on every render.
- **Only direct calls are recognized.** These values are still reported:
  - `const utils = trpc.useUtils()`
  - `const push = useRouter().push`
  - `const { push } = router`, even if `router` is stable
- **Quick fixes only edit the open file.** To make a hook stable across the project, add it to
  `stableHooks` in the configuration.
- **Leftover comments:** the plugin doesn't report its own comments when they are no longer needed.
- **Existing `disable` comments** for `react-hooks/exhaustive-deps` don't apply to this rule. Use
  `hooks/exhaustive-deps`.
- **Speed:** in oxlint it is slower than the native rule. On 1,500 small files with only this rule
  enabled: about 0.22 s versus 0.07 s (Apple M1 Pro).
- oxlint's JS plugins are in alpha: run the tests again when you update oxlint.

## Development

```sh
pnpm test    # runs the tests with the real oxlint binary
pnpm check   # checks that the rule matches the installed official package
pnpm sync    # regenerates src/exhaustive-deps.js
```

`src/exhaustive-deps.js` is generated: don't edit it by hand. Comments and quick fixes live in
`src/directives.js`.

To update the rule, bump `eslint-plugin-react-hooks`, then run `pnpm sync` and `pnpm test`. If the
official code changed around any of the patched places, `pnpm sync` stops with an error.

## License

MIT. The rule is derived from `eslint-plugin-react-hooks` by Meta Platforms, Inc.
