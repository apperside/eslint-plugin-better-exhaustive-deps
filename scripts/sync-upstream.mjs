// Extracts `exhaustive-deps` from the official eslint-plugin-react-hooks bundle and adds
// the `stableHooks` option and the comments in src/directives.js. Fails if upstream changed around any of the patched places.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const OUTPUT = new URL('../src/exhaustive-deps.js', import.meta.url);

const packageJson = createRequire(import.meta.url).resolve('eslint-plugin-react-hooks/package.json');
const { version } = JSON.parse(readFileSync(packageJson, 'utf8'));
const bundle = readFileSync(
  join(dirname(packageJson), 'cjs/eslint-plugin-react-hooks.development.js'),
  'utf8',
);

function indexOfUnique(source, text) {
  const index = source.indexOf(text);
  if (index === -1 || source.indexOf(text, index + 1) !== -1) {
    throw new Error(`eslint-plugin-react-hooks@${version}: expected exactly one match for:\n${text}`);
  }
  return index;
}

function insertAfter(source, anchor, addition) {
  const end = indexOfUnique(source, anchor) + anchor.length;
  return source.slice(0, end) + addition + source.slice(end);
}

function insertBefore(source, anchor, addition) {
  const start = indexOfUnique(source, anchor);
  return source.slice(0, start) + addition + source.slice(start);
}

function replace(source, text, replacement) {
  const start = indexOfUnique(source, text);
  return source.slice(0, start) + replacement + source.slice(start + text.length);
}

const start = indexOfUnique(bundle, "const SETTINGS_KEY = 'react-hooks';");
const end = indexOfUnique(bundle, '\nvar commonjsGlobal =');
let rule = bundle.slice(start, end).trimEnd();

rule = insertAfter(
  rule,
  `                additionalProperties: false,
                enableDangerousAutofixThisMayCauseInfiniteLoops: false,
                properties: {
`,
  `                    stableHooks: {
                        type: 'array',
                        items: {
                            type: 'string',
                        },
                    },
`,
);
rule = insertAfter(
  rule,
  `        const rawOptions = context.options && context.options[0];
`,
  `        const directives = createDirectives(context.sourceCode, rawOptions?.stableHooks);
        const { stableHooks } = directives;
`,
);
rule = insertAfter(
  rule,
  `                const { name } = callee;
`,
  `                if (stableHooks.has(name)) {
                    return true;
                }
`,
);

rule = insertAfter(
  rule,
  `            const stableDependencies = new Set();
`,
  `            const ignoredDependencies = directives.getIgnoredDependencies(declaredDependenciesNode);
            ignoredDependencies.forEach(key => {
                stableDependencies.add(key);
            });
            const isIgnored = (key) => ignoredDependencies.some(ignored => key === ignored || key.startsWith(ignored + '.'));
`,
);
rule = insertAfter(
  rule,
  `                            return fixer.replaceText(declaredDependenciesNode, \`[\${suggestedDeps.map(formatDependency).join(', ')}]\`);
                        },
                    },
`,
  `                    ...directives.suggest(new Map(Array.from(missingDependencies.size > 0 ? missingDependencies : unnecessaryDependencies, key => [
                        formatDependency(key),
                        dependencies.get(key)?.references[0].resolved,
                    ])), declaredDependenciesNode),
`,
);
// Ignored dependencies may also be listed without being used.
rule = replace(
  rule,
  'externalDependencies, isEffect, }) {',
  'externalDependencies, isEffect, isIgnored = () => false, }) {',
);
rule = replace(
  rule,
  `        if (satisfyingDependencies.has(key)) {
`,
  `        if (satisfyingDependencies.has(key) || isIgnored(key)) {
`,
);
rule = insertAfter(
  rule,
  `duplicateDependencies, } = collectRecommendations({
`,
  `                isIgnored,
`,
);
rule = replace(
  rule,
  `                    declaredDependencies: [],
                    stableDependencies,
                    externalDependencies,
                    isEffect,
                }).suggestedDependencies;
`,
  `                    declaredDependencies: declaredDependencies.filter(({ key }) => isIgnored(key)),
                    stableDependencies,
                    externalDependencies,
                    isEffect,
                    isIgnored,
                }).suggestedDependencies;
`,
);
rule = insertBefore(
  rule,
  `            reportProblem({
                node: reactiveHook,
                message: \`React Hook \${reactiveHookName} has a missing dependency: '\${callback.name}'. \` +
`,
  `            const callbackVariable = getScope(callback).set.get(callback.name);
            if (directives.isCallbackAllowed(callbackVariable, declaredDependenciesNode)) {
                return;
            }
`,
);
rule = insertAfter(
  rule,
  `                            return fixer.replaceText(declaredDependenciesNode, \`[\${callback.name}]\`);
                        },
                    },
`,
  `                    ...directives.suggest(new Map([[callback.name, callbackVariable]]), declaredDependenciesNode),
`,
);

const output = `/**
 * @license React
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Generated by scripts/sync-upstream.mjs from eslint-plugin-react-hooks@${version}. Do not edit.

import { createDirectives } from './directives.js';

${rule}

export default rule$1;
`;

if (process.argv.includes('--check')) {
  if (readFileSync(OUTPUT, 'utf8') !== output) {
    console.error('src/exhaustive-deps.js is out of date: run `pnpm sync`.');
    process.exit(1);
  }
  console.log(`src/exhaustive-deps.js matches eslint-plugin-react-hooks@${version}.`);
} else {
  writeFileSync(OUTPUT, output);
  console.log(`Generated src/exhaustive-deps.js from eslint-plugin-react-hooks@${version}.`);
}
