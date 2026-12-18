// Comments that tune `exhaustive-deps` from inside a file, and the quick fixes that write them:
//
//   // exhaustive-deps-stable-hooks useRouter, useDispatch      (whole file)
//   // exhaustive-deps-disable-next-line router, props.user     (next dependency array)
//
// They deliberately don't start with `oxlint-disable`: oxlint would treat them as unused
// directives, and `--report-unused-disable-directives --fix` would delete them.

const STABLE_HOOKS = 'exhaustive-deps-stable-hooks';
const DISABLE_NEXT_LINE = 'exhaustive-deps-disable-next-line';
const DIRECTIVE = new RegExp(
  `^[\\s*]*(${STABLE_HOOKS}|${DISABLE_NEXT_LINE})\\s+(.*?)[\\s,]*(?:\\s--\\s.*)?$`,
  'ds',
);

// Their results are either already known to be stable or meant to change.
const REACT_HOOKS = new Set([
  'useActionState',
  'useCallback',
  'useContext',
  'useDeferredValue',
  'useEffectEvent',
  'useFormStatus',
  'useId',
  'useMemo',
  'useOptimistic',
  'useReducer',
  'useRef',
  'useState',
  'useSyncExternalStore',
  'useTransition',
]);

function parseDirective(comment) {
  const match = DIRECTIVE.exec(comment.value);
  if (!match || !match[2]) return [];
  return [
    {
      kind: match[1],
      names: match[2].split(/[\s,]+/),
      // `+ 2` skips the opening `//` or `/*`.
      namesEnd: comment.range[0] + 2 + match.indices[2][1],
    },
  ];
}

/** Name of the hook a variable is initialized from, if any. */
function getHookName(variable) {
  let init = variable?.defs[0]?.node.init;
  while (init?.type === 'TSAsExpression') init = init.expression;
  if (init?.type !== 'CallExpression') return null;
  let { callee } = init;
  if (callee.type === 'MemberExpression' && !callee.computed && callee.object.name === 'React') {
    callee = callee.property;
  }
  return callee.type === 'Identifier' && /^use[A-Z0-9]/.test(callee.name) ? callee.name : null;
}

export function createDirectives(sourceCode, configuredStableHooks = []) {
  const { text } = sourceCode;
  const directives = text.includes('exhaustive-deps-')
    ? sourceCode.getAllComments().flatMap(parseDirective)
    : [];
  const ofKind = (list, kind) => list.filter((directive) => directive.kind === kind);

  const stableHooksDirective = ofKind(directives, STABLE_HOOKS).at(-1);
  const stableHooks = new Set([
    ...configuredStableHooks,
    ...ofKind(directives, STABLE_HOOKS).flatMap(({ names }) => names),
  ]);
  const hasIgnored = ofKind(directives, DISABLE_NEXT_LINE).length > 0;

  /** Comments stacked right above the line where `node` starts, nearest first. */
  function getCommentsAbove(node) {
    const byEndLine = new Map();
    for (const comment of sourceCode.getAllComments()) {
      const { start, end } = comment.loc;
      const isAlone =
        sourceCode.lines[start.line - 1].slice(0, start.column).trim() === '' &&
        sourceCode.lines[end.line - 1].slice(end.column).trim() === '';
      if (isAlone) byEndLine.set(end.line, comment);
    }
    const comments = [];
    let comment = byEndLine.get(node.loc.start.line - 1);
    while (comment) {
      comments.push(comment);
      comment = byEndLine.get(comment.loc.start.line - 1);
    }
    return comments;
  }

  function getIgnoredDirectives(node) {
    return hasIgnored
      ? ofKind(getCommentsAbove(node).flatMap(parseDirective), DISABLE_NEXT_LINE)
      : [];
  }

  function getIgnoredDependencies(dependenciesNode) {
    return dependenciesNode
      ? getIgnoredDirectives(dependenciesNode).flatMap(({ names }) =>
          names.map((name) => name.replaceAll('?.', '.')),
        )
      : [];
  }

  /** Adds `name` to an existing directive, or writes a new one on its own line at `index`. */
  function writeDirective(fixer, existing, kind, name, index, indent = '') {
    if (existing) {
      return fixer.insertTextBeforeRange([existing.namesEnd, existing.namesEnd], `, ${name}`);
    }
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    return fixer.insertTextBeforeRange([index, index], `${indent}// ${kind} ${name}${eol}`);
  }

  function suggestStableHook(hookName) {
    return {
      desc: `Mark '${hookName}' as a stable hook in this file`,
      fix(fixer) {
        // Hashbangs, license headers and docblocks must stay first.
        const [header] = /^(?:#!.*\r?\n)?(?:\s*\/\*[^]*?\*\/[^\S\n]*\r?\n)?/.exec(text);
        return writeDirective(fixer, stableHooksDirective, STABLE_HOOKS, hookName, header.length);
      },
    };
  }

  function suggestIgnore(name, dependenciesNode) {
    const line = getCommentsAbove(dependenciesNode).at(-1)?.loc.start.line ?? dependenciesNode.loc.start.line;
    const lineStart = sourceCode.getIndexFromLoc({ line, column: 0 });
    const container = sourceCode.getNodeByRangeIndex(lineStart)?.type;
    if (container === 'JSXText' || container === 'TemplateElement') return [];
    return [
      {
        desc: `Ignore '${name}' in this dependency array`,
        fix(fixer) {
          const indent = /^\s*/.exec(sourceCode.lines[line - 1])[0];
          const existing = getIgnoredDirectives(dependenciesNode)[0];
          return writeDirective(fixer, existing, DISABLE_NEXT_LINE, name, lineStart, indent);
        },
      },
    ];
  }

  return {
    stableHooks,
    getIgnoredDependencies,
    /** `reported` maps each reported dependency to the variable it starts from, if it's used. */
    suggest(reported, dependenciesNode) {
      const hookNames = new Set([...reported.values()].map(getHookName));
      return [
        ...[...hookNames].filter((name) => name && !REACT_HOOKS.has(name)).map(suggestStableHook),
        ...[...reported.keys()].sort().flatMap((name) => suggestIgnore(name, dependenciesNode)),
      ];
    },
    /** For `useEffect(callback, [])`, where `callback` is not an inline function. */
    isCallbackAllowed(variable, dependenciesNode) {
      return (
        stableHooks.has(getHookName(variable)) ||
        getIgnoredDependencies(dependenciesNode).includes(variable.name)
      );
    },
  };
}
