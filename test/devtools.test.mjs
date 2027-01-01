import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { RebaseInspector } from '../dist/devtools.js';
import { rebaseRows } from '../dist/core.js';

const merge = (base, local, remote) => rebaseRows({ base, local, remote, getRowId: row => row.id });
const render = (result, props = {}) => renderToStaticMarkup(createElement(RebaseInspector, { result, ...props }));
const inspect = (result, props = {}) => JSDOM.fragment(render(result, props));

test('inspector SSR reports IDs and field names without embedding conflict values by default', () => {
  const snapshot = value => [{ id: 21, note: value, untouched: 'private-email' }];
  const result = merge(snapshot('secret-base'), snapshot('secret-local'), snapshot('secret-server'));
  const markup = render(result);
  assert.doesNotMatch(markup, /secret-|private-email/);
  assert.match(markup, /Review required/);
  assert.match(markup, /21/);
  assert.match(markup, /note/);
  assert.doesNotMatch(render(result, { showValues: 'false' }), /secret-/);
  const expanded = render(result, { showValues: true });
  assert.match(expanded, /secret-base.*secret-local.*secret-server/);
  assert.doesNotMatch(expanded, /private-email/);
});

test('inspector distinguishes missing, undefined and null while localizing the labels', () => {
  const result = merge([{ id: 1 }], [{ id: 1, x: undefined }], [{ id: 1, x: null }]);
  const view = inspect(result, { language: 'ru', showValues: true });
  assert.equal(view.querySelector('section').lang, 'ru');
  assert.match(view.querySelector('[role=status]').textContent, /Нужна проверка/);
  assert.deepEqual([...view.querySelectorAll('dd')].map(el => el.textContent), ['Нет поля', 'undefined', 'null']);
});

test('inspector handles row-level conflicts, escapes values and renders a clean result', () => {
  const result = merge([{ id: 'a', qty: 1 }], [], [{ id: 'a', qty: '<script>bad()</script>' }]);
  const view = inspect(result, { showValues: true });
  assert.equal(view.querySelector('script'), null);
  assert.match(view.textContent, /Missing row/);
  assert.match(view.textContent, /<script>bad\(\)<\/script>/);
  const clean = inspect(merge([], [], []));
  assert.equal(clean.querySelector('ol'), null);
  assert.match(clean.textContent, /Ready to save/);
});

test('inspector bounds long values, shared subtrees and large conflict lists', () => {
  let payload = { text: 'a'.repeat(10000) };
  for (let i = 0; i < 50; i++) payload = { left: payload, right: payload };
  const rows = value => Array.from({ length: 60 }, (_, id) => ({ id, value }));
  const view = inspect(merge(rows(1), rows(payload), rows('x'.repeat(10000))), { showValues: true });
  assert.equal(view.querySelectorAll('li').length, 50);
  assert.match(view.textContent, /more 10/);
  assert.ok([...view.querySelectorAll('dd')].every(el => el.textContent.length <= 201));
});
