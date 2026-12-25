/**
 * What an effect returns is its cleanup, and React calls it when the view goes away. An arrow without
 * braces returns whatever the browser does: `scrollTo` began returning a promise, and every change of view
 * crashed with "destroy is not a function".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { scrollPageTo } from './scrollPage.ts';

test('moving the page returns nothing, even where scrollTo returns a promise', () => {
  const calls: unknown[] = [];
  const scope = globalThis as unknown as { window?: unknown };
  const before = scope.window;
  scope.window = {
    scrollTo: (options: unknown) => {
      calls.push(options);
      return Promise.resolve();
    },
  };
  try {
    assert.equal(scrollPageTo(320) as unknown, undefined);
    assert.deepEqual(calls, [{ top: 320, behavior: 'instant' }]);
  } finally {
    scope.window = before;
  }
});

/** Effects written without braces that are known to return a cleanup function. */
const RETURNS_A_CLEANUP = [
  /^\(\) =>/, // () => () => clear()
  /^onSystemNotificationOpened\(/,
  /^clearSuccessTimer\b/,
  /^stopWaiting\b/,
];

test('no effect hands React something that is not a cleanup function', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
    (file) => /\.tsx?$/.test(file) && !file.endsWith('.test.ts')
  );
  const suspects: string[] = [];
  let effects = 0;
  for (const file of files) {
    const source = readFileSync(join(root, file), 'utf8');
    for (const match of source.matchAll(/use(?:Layout|Insertion)?Effect\(\s*(async\b)?\s*(?:\(\)\s*=>\s*)?([^\n]*)/g)) {
      effects += 1;
      const [, isAsync, body] = match;
      if (body.startsWith('{') && !isAsync) continue;
      if (!isAsync && RETURNS_A_CLEANUP.some((known) => known.test(body))) continue;
      suspects.push(`${file}: ${match[0].trim()}`);
    }
  }
  assert.ok(effects > 50, `only ${effects} effects found, the search is broken`);
  assert.deepEqual(suspects, [], 'wrap the body in braces, or list it above if it returns a cleanup');
});
