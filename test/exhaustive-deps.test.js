import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGIN = fileURLToPath(new URL('../src/index.js', import.meta.url));
const OXLINT = join(
  dirname(createRequire(import.meta.url).resolve('oxlint/package.json')),
  'bin/oxlint',
);

/** Runs the real oxlint binary on a component body. */
async function lint(body, { options, args = [], file = 'App.jsx' } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'stable-hooks-'));
  try {
    const rule = options === undefined ? 'warn' : ['warn', options];
    const config = {
      plugins: [],
      categories: { correctness: 'off' },
      jsPlugins: [PLUGIN],
      rules: { 'better-react-hooks/better-exhaustive-deps': rule },
    };
    await writeFile(join(dir, '.oxlintrc.json'), JSON.stringify(config));
    await writeFile(join(dir, file), `function App({ id }) {\n${body}\n}\n`);
    const { code, stdout, stderr } = await new Promise((resolve) => {
      execFile(
        process.execPath,
        [OXLINT, '-c', '.oxlintrc.json', '--format=json', ...args, file],
        { cwd: dir },
        (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr }),
      );
    });
    let messages = null;
    try {
      messages = JSON.parse(stdout).diagnostics.map((d) => d.message);
    } catch {
      // Not JSON: oxlint rejected the configuration.
    }
    return { code, messages, output: stdout + stderr, source: await readFile(join(dir, file), 'utf8') };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function assertClean(body, config) {
  const { messages, output } = await lint(body, config);
  assert.deepEqual(messages, [], output);
}

async function assertMissing(body, config, ...names) {
  const { messages, output } = await lint(body, config);
  assert.equal(messages?.length, 1, output);
  assert.match(messages[0], /missing dependenc/);
  const reported = messages[0].split('. Either')[0].match(/'[^']+'/g).map((n) => n.slice(1, -1));
  assert.deepEqual(reported.sort(), names.sort());
}

const stable = (...stableHooks) => ({ options: { stableHooks } });

describe('stableHooks', { concurrency: true }, () => {
  it('reports custom hooks when the option is missing', () =>
    assertMissing(
      `const router = useRouter(); useEffect(() => { router.push('/'); }, []);`,
      {},
      'router',
    ));

  it('accepts the whole result of a stable hook', () =>
    assertClean(
      `const router = useRouter(); useEffect(() => { router.push('/'); }, []);`,
      stable('useRouter'),
    ));

  it('accepts object and array destructuring', () =>
    assertClean(
      `const { push, replace: swap } = useRouter(); const [a, b] = useFoo();
       useEffect(() => { push('/'); swap('/'); b(a); }, []);`,
      stable('useRouter', 'useFoo'),
    ));

  it('accepts functions that only capture stable values', () =>
    assertClean(
      `const router = useRouter(); const go = () => router.push('/');
       useEffect(() => { go(); }, []);`,
      stable('useRouter'),
    ));

  it('applies to useCallback and useMemo', () =>
    assertClean(
      `const router = useRouter();
       useCallback(() => router.push('/'), []); useMemo(() => router.pathname, []);`,
      stable('useRouter'),
    ));

  it('allows a stable value to be listed as a dependency', () =>
    assertClean(
      `const router = useRouter();
       useEffect(() => { router.push('/'); }, [router]);
       useCallback(() => router.push('/'), [router]);`,
      stable('useRouter'),
    ));

  it('works in TypeScript files', () =>
    assertClean(
      `const router = useRouter<Routes>() as Router; useEffect(() => { router.push('/'); }, []);`,
      { ...stable('useRouter'), file: 'App.tsx' },
    ));

  it('still reports other missing dependencies', () =>
    assertMissing(
      `const router = useRouter(); const other = useOther();
       useEffect(() => { router.push(id); other(); }, []);`,
      stable('useRouter'),
      'id',
      'other',
    ));

  it('matches names exactly', () =>
    assertMissing(
      `const r = useRouterState(); useEffect(() => { r.push('/'); }, []);`,
      stable('useRouter'),
      'r',
    ));

  it('keeps the built-in stable hooks and additionalHooks', () =>
    assertMissing(
      `const ref = useRef(null); const [state, setState] = useState(0); const router = useRouter();
       useCustomEffect(() => { ref.current = 1; setState(1); router.push(state); }, []);`,
      { options: { stableHooks: ['useRouter'], additionalHooks: 'useCustomEffect' } },
      'state',
    ));

  it('only adds unstable values when applying the suggestion', async () => {
    const { source } = await lint(
      `const router = useRouter(); useEffect(() => { router.push(id); }, []);`,
      { ...stable('useRouter'), args: ['--fix-suggestions'] },
    );
    assert.match(source, /\}, \[id\]\);/);
  });

  for (const [name, options] of [
    ['a string instead of a list', { stableHooks: 'useRouter' }],
    ['a misspelled option', { stableHook: ['useRouter'] }],
  ]) {
    it(`rejects ${name}`, async () => {
      const { code, output } = await lint(`return id;`, { options });
      assert.notEqual(code, 0, output);
      assert.match(output, /stableHook/);
    });
  }
});
