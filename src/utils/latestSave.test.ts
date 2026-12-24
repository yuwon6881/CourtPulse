import assert from 'node:assert/strict';
import test from 'node:test';
import { createLatestSaver } from './latestSave';

function setup() {
  const saves: { value: number; finish: (ok: boolean) => Promise<void> }[] = [];
  const shown: (number | null)[] = [];
  const saver = createLatestSaver<number>({
    save: (value) =>
      new Promise((resolve) => {
        saves.push({
          value,
          finish: async (ok) => {
            resolve({ ok });
            await new Promise((r) => setTimeout(r, 0));
          },
        });
      }),
    onWanted: (value) => shown.push(value),
  });
  return { saver, saves, shown, values: () => saves.map((s) => s.value) };
}

test('taps made while saving become one save of the last value', async () => {
  const { saver, saves, shown, values } = setup();
  [1, 2, 3].forEach((n) => void saver.request(n));
  assert.deepEqual(values(), [1]);
  assert.deepEqual(shown, [1, 2, 3]);
  await saves[0].finish(true);
  assert.deepEqual(values(), [1, 3]);
  await saves[1].finish(true);
  assert.equal(shown.at(-1), null);
});

test('tapping back to the value being saved does not save it twice', async () => {
  const { saver, saves, shown, values } = setup();
  [1, 2, 1].forEach((n) => void saver.request(n));
  await saves[0].finish(true);
  assert.deepEqual(values(), [1]);
  assert.equal(shown.at(-1), null);
});

test('a cancelled tap is never sent, so leaving a session cannot sign you up again', async () => {
  const { saver, saves, shown, values } = setup();
  [1, 2].forEach((n) => void saver.request(n));
  saver.cancel();
  assert.equal(shown.at(-1), null);
  await saves[0].finish(true);
  assert.deepEqual(values(), [1]);
  void saver.request(3);
  assert.deepEqual(values(), [1, 3], 'and it works again afterwards');
});

test('a refused save drops the taps that built on it', async () => {
  const { saver, saves, values } = setup();
  [1, 2].forEach((n) => void saver.request(n));
  await saves[0].finish(false);
  assert.deepEqual(values(), [1]);
});
