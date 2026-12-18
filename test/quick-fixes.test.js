import { describe, it } from 'node:test';
import { RuleTester } from 'oxlint/plugins-dev';
import plugin from '../src/index.js';

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });

const deps = (list) => `Update the dependencies array to be: [${list}]`;
const mark = (hook) => `Mark '${hook}' as a stable hook in this file`;
const ignore = (name) => `Ignore '${name}' in this dependency array`;

const ROUTER = `function App() {
  const router = useRouter();
  useEffect(() => {
    router.push('/');
  }, []);
}`;

/** One error whose suggestions are exactly the given [description, output] pairs. */
const reports = (name, code, message, suggestions) => ({
  name,
  code,
  errors: [{ message, suggestions: suggestions.map(([desc, output]) => ({ desc, output })) }],
});

tester.run('directives', plugin.rules['exhaustive-deps'], {
  valid: [
    { name: 'stable hooks comment', code: `// exhaustive-deps-stable-hooks useFoo, useRouter\n${ROUTER}` },
    { name: 'stable hooks block comment with a reason', code: `/* exhaustive-deps-stable-hooks useRouter -- never changes */\n${ROUTER}` },
    { name: 'ignored variable', code: ROUTER.replace('  }, []', '    // exhaustive-deps-disable-next-line router -- on mount only\n  }, []') },
    {
      name: 'ignored variable above another disable comment',
      code: ROUTER.replace('  }, []', '  // exhaustive-deps-disable-next-line router\n  // oxlint-disable-next-line no-empty\n  }, []'),
    },
    {
      name: 'ignored property, also through optional chaining',
      code: `function App(props) {
  // exhaustive-deps-disable-next-line props.user
  useEffect(() => { log(props.user?.name); }, []);
}`,
    },
    {
      name: 'callback passed by name from a stable hook',
      code: `// exhaustive-deps-stable-hooks useHandler
function App() { const handler = useHandler(); useEffect(handler, []); }`,
    },
    {
      name: 'ignored callback passed by name',
      code: `function App() {
  const handler = useHandler();
  // exhaustive-deps-disable-next-line handler
  useEffect(handler, []);
}`,
    },
    {
      name: 'ignored unnecessary dependency in useMemo and useCallback',
      code: `function App({ id, refreshKey }) {
  // exhaustive-deps-disable-next-line refreshKey -- recompute on demand
  useMemo(() => load(id), [id, refreshKey]);
  // exhaustive-deps-disable-next-line refreshKey
  useCallback(() => load(id), [refreshKey, id]);
}`,
    },
    {
      name: 'ignored unnecessary property, by object or by path',
      code: `function App({ id, user }) {
  // exhaustive-deps-disable-next-line user
  useMemo(() => load(id), [id, user.version]);
  // exhaustive-deps-disable-next-line user.version
  useMemo(() => load(id), [id, user?.version]);
}`,
    },
    {
      name: 'ignored outer scope value and ref in an effect',
      code: `let outer = 1;
function App() {
  const ref = useRef(null);
  // exhaustive-deps-disable-next-line outer, ref.current
  useEffect(() => { log(); }, [outer, ref.current]);
}`,
    },
  ],
  invalid: [
    reports('offers both quick fixes after the default one', ROUTER, /missing dependency: 'router'/, [
      [deps('router'), ROUTER.replace('[]', '[router]')],
      [mark('useRouter'), `// exhaustive-deps-stable-hooks useRouter\n${ROUTER}`],
      [ignore('router'), ROUTER.replace('  }, []', '  // exhaustive-deps-disable-next-line router\n  }, []')],
    ]),
    reports(
      'extends existing comments',
      `// exhaustive-deps-stable-hooks useFoo -- reason
function App({ id }) {
  const router = useRouter();
  // exhaustive-deps-disable-next-line id
  useEffect(() => { router.push(id); }, []);
}`,
      /missing dependency: 'router'/,
      [
        [
          deps('router'),
          `// exhaustive-deps-stable-hooks useFoo -- reason
function App({ id }) {
  const router = useRouter();
  // exhaustive-deps-disable-next-line id
  useEffect(() => { router.push(id); }, [router]);
}`,
        ],
        [
          mark('useRouter'),
          `// exhaustive-deps-stable-hooks useFoo, useRouter -- reason
function App({ id }) {
  const router = useRouter();
  // exhaustive-deps-disable-next-line id
  useEffect(() => { router.push(id); }, []);
}`,
        ],
        [
          ignore('router'),
          `// exhaustive-deps-stable-hooks useFoo -- reason
function App({ id }) {
  const router = useRouter();
  // exhaustive-deps-disable-next-line id, router
  useEffect(() => { router.push(id); }, []);
}`,
        ],
      ],
    ),
    reports(
      'does not offer to mark React hooks or props as stable, and keeps file headers first',
      `/** @jest-environment jsdom */
function App({ id }) {
  const [state] = useState(0);
  const { a, b } = useFoo();
  useEffect(() => { log(id, state, a, b); }, []);
}`,
      /missing dependencies/,
      [
        [
          deps('a, b, id, state'),
          `/** @jest-environment jsdom */
function App({ id }) {
  const [state] = useState(0);
  const { a, b } = useFoo();
  useEffect(() => { log(id, state, a, b); }, [a, b, id, state]);
}`,
        ],
        [
          mark('useFoo'),
          `/** @jest-environment jsdom */
// exhaustive-deps-stable-hooks useFoo
function App({ id }) {
  const [state] = useState(0);
  const { a, b } = useFoo();
  useEffect(() => { log(id, state, a, b); }, []);
}`,
        ],
        ...['a', 'b', 'id', 'state'].map((name) => [
          ignore(name),
          `/** @jest-environment jsdom */
function App({ id }) {
  const [state] = useState(0);
  const { a, b } = useFoo();
  // exhaustive-deps-disable-next-line ${name}
  useEffect(() => { log(id, state, a, b); }, []);
}`,
        ]),
      ],
    ),
    reports(
      'callback passed by name',
      `function App() {
  const handler = useHandler();
  useEffect(handler, []);
}`,
      /missing dependency: 'handler'/,
      [
        [deps('handler'), `function App() {\n  const handler = useHandler();\n  useEffect(handler, [handler]);\n}`],
        [mark('useHandler'), `// exhaustive-deps-stable-hooks useHandler\nfunction App() {\n  const handler = useHandler();\n  useEffect(handler, []);\n}`],
        [ignore('handler'), `function App() {\n  const handler = useHandler();\n  // exhaustive-deps-disable-next-line handler\n  useEffect(handler, []);\n}`],
      ],
    ),
    reports(
      'no comment where it would become JSX text',
      `function App({ id }) {
  return <p>
    {useMemo(() => id, [])}
  </p>;
}`,
      /missing dependency: 'id'/,
      [[deps('id'), `function App({ id }) {\n  return <p>\n    {useMemo(() => id, [id])}\n  </p>;\n}`]],
    ),
    reports(
      'an ignored variable only applies to the next array',
      `function App({ id }) {
  // exhaustive-deps-disable-next-line id
  useEffect(() => { log(id); }, []);
  useEffect(() => { log(id); }, []);
}`,
      /missing dependency: 'id'/,
      [
        [deps('id'), `function App({ id }) {\n  // exhaustive-deps-disable-next-line id\n  useEffect(() => { log(id); }, []);\n  useEffect(() => { log(id); }, [id]);\n}`],
        [ignore('id'), `function App({ id }) {\n  // exhaustive-deps-disable-next-line id\n  useEffect(() => { log(id); }, []);\n  // exhaustive-deps-disable-next-line id\n  useEffect(() => { log(id); }, []);\n}`],
      ],
    ),
    reports(
      'offers to ignore an unnecessary dependency',
      `function App({ id, refreshKey }) {
  useMemo(() => load(id), [id, refreshKey]);
}`,
      /unnecessary dependency: 'refreshKey'/,
      [
        [deps('id'), `function App({ id, refreshKey }) {\n  useMemo(() => load(id), [id]);\n}`],
        [ignore('refreshKey'), `function App({ id, refreshKey }) {\n  // exhaustive-deps-disable-next-line refreshKey\n  useMemo(() => load(id), [id, refreshKey]);\n}`],
      ],
    ),
    reports(
      'still reports other unnecessary dependencies, and keeps the ignored one',
      `function App({ id, refreshKey, other }) {
  // exhaustive-deps-disable-next-line refreshKey
  useMemo(() => load(id), [id, refreshKey, other]);
}`,
      /unnecessary dependency: 'other'/,
      [
        [deps('id, refreshKey'), `function App({ id, refreshKey, other }) {\n  // exhaustive-deps-disable-next-line refreshKey\n  useMemo(() => load(id), [id, refreshKey]);\n}`],
        [ignore('other'), `function App({ id, refreshKey, other }) {\n  // exhaustive-deps-disable-next-line refreshKey, other\n  useMemo(() => load(id), [id, refreshKey, other]);\n}`],
      ],
    ),
    reports(
      'adding a missing dependency keeps the ignored unnecessary one',
      `function App({ id, refreshKey }) {
  // exhaustive-deps-disable-next-line refreshKey
  useMemo(() => load(id), [refreshKey]);
}`,
      /missing dependency: 'id'/,
      [
        [deps('id, refreshKey'), `function App({ id, refreshKey }) {\n  // exhaustive-deps-disable-next-line refreshKey\n  useMemo(() => load(id), [id, refreshKey]);\n}`],
        [ignore('id'), `function App({ id, refreshKey }) {\n  // exhaustive-deps-disable-next-line refreshKey, id\n  useMemo(() => load(id), [refreshKey]);\n}`],
      ],
    ),
  ],
});
