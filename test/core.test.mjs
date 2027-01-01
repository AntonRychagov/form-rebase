import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rebaseRows } from '../dist/core.js';

const getRowId = row => row.id;
const merge = (base, local, remote, resolve) =>
  rebaseRows({ base, local, remote, getRowId, resolve });

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

test('all 729 single-field histories preserve absence, convergence, conflicts and dirtiness', () => {
  // Distinct states include a missing row, a missing key and a present undefined value.
  const states = [[], [{ id: 1 }], ...[undefined, null, '', false, 0, '0', 1].map(value => [{ id: 1, value }])];
  for (const [b, base] of states.entries()) {
    for (const [l, local] of states.entries()) {
      for (const [r, remote] of states.entries()) {
        const disputed = new Set([b, l, r]).size === 3;
        const kind = !b ? 'concurrent-add' : !l ? 'local-delete' : !r ? 'remote-delete' : 'field';
        const conflict = {
          id: 1, kind, base: base[0], local: local[0], remote: remote[0],
          ...(kind === 'field' ? { field: 'value' } : {}),
        };
        for (const decision of [undefined, 'local', 'remote']) {
          const label = `base=${b}, local=${l}, remote=${r}, decision=${decision}`;
          const seen = [];
          const actual = merge(base, local, remote, item => {
            seen.push(item);
            return decision;
          });
          const expected = l === b || (disputed && decision === 'remote') ? r : l;
          const blocked = disputed && decision === undefined;
          assert.deepEqual(seen, disputed ? [conflict] : [], label);
          assert.deepEqual(actual, {
            rows: states[expected],
            conflicts: blocked ? [conflict] : [],
            dirtyIds: expected === r ? [] : [1],
            canSave: !blocked,
          }, label);
        }
      }
    }
  }
});

test('a refresh merges independent edits by stable ID and never mutates frozen snapshots', () => {
  const base = freeze([{ sku: 'A', qty: 1, price: 4 }, { sku: 'B', qty: 2, price: 5 }]);
  const local = freeze([{ sku: 'B', qty: 8, price: 5 }, { sku: 'A', qty: 1, price: 4 }]);
  const remote = freeze([{ sku: 'A', qty: 1, price: 3 }, { sku: 'B', qty: 2, price: 6 }]);
  const options = { base, local, remote, getRowId: row => row.sku };
  const result = rebaseRows(options);
  assert.deepEqual(result, {
    rows: [{ sku: 'A', qty: 1, price: 3 }, { sku: 'B', qty: 8, price: 6 }],
    conflicts: [], dirtyIds: ['B'], canSave: true,
  });
  assert.deepEqual(rebaseRows(options), result);
  // Rebasing against the same remote snapshot must preserve the local delta.
  assert.deepEqual(rebaseRows({ ...options, base: remote, local: result.rows }), result);
});

test('pure reordering is clean and string IDs never alias their numeric counterparts', () => {
  const base = [0, '0', -1, '-1', 'constructor', '__proto__', 'toString'].map(id => ({ id }));
  const remote = [...base].reverse();
  assert.deepEqual(merge(base, [...base.slice(1), base[0]], remote), {
    rows: remote, conflicts: [], dirtyIds: [], canSave: true,
  });
});

test('remote order comes first, then retained local-only rows in their original order', () => {
  const base = [1, 2, 3, 4, 5].map(id => ({ id }));
  const local = [{ id: 9 }, { id: 3, qty: 1 }, { id: 1 }, { id: 8 }, { id: 5 }];
  const remote = [{ id: 7 }, { id: 4 }, { id: 2, qty: 2 }, { id: 1 }];
  // 4 is deleted locally, 5 remotely. Edits race with deletions on 2 and 3.
  const preview = merge(base, local, remote);
  assert.deepEqual(preview.rows, [remote[0], local[2], local[0], local[1], local[3]]);
  assert.deepEqual(preview.conflicts.map(c => [c.id, c.kind]).sort(), [
    [2, 'local-delete'], [3, 'remote-delete'],
  ]);
  assert.equal(preview.canSave, false);
  assert.deepEqual([...preview.dirtyIds].sort(), [2, 3, 4, 8, 9]);
  const resolved = merge(base, local, remote, () => 'remote');
  assert.deepEqual(resolved.rows, [remote[0], remote[2], remote[3], local[0], local[3]]);
  assert.deepEqual([...resolved.dirtyIds].sort(), [4, 8, 9]);
  assert.deepEqual(resolved.conflicts, []);
  assert.equal(resolved.canSave, true);
});

test('field decisions are independent and every callback gets all three original rows', () => {
  const base = freeze([{ id: 'a', qty: 1, price: 10, note: 'old', stock: 5 }]);
  const local = freeze([{ id: 'a', qty: 2, price: 11, stock: 5, label: 'new' }]);
  const remote = freeze([{ id: 'a', qty: 3, price: 12, note: undefined, stock: 4 }]);
  const seen = [];
  const result = merge(base, local, remote, conflict => {
    seen.push(conflict.field);
    assert.deepEqual(conflict, {
      id: 'a', kind: 'field', field: conflict.field,
      base: base[0], local: local[0], remote: remote[0],
    });
    if (conflict.field === 'price') return 'remote';
    if (conflict.field === 'qty') return 'local';
    return undefined;
  });
  assert.deepEqual(seen.sort(), ['note', 'price', 'qty']);
  assert.deepEqual(result.rows, [{ id: 'a', qty: 2, price: 12, stock: 4, label: 'new' }]);
  assert.deepEqual(result.conflicts.map(c => c.field), ['note']);
  assert.deepEqual(result.dirtyIds, ['a']);
  assert.equal(result.canSave, false);
  const fixed = merge(base, local, remote, () => 'remote');
  assert.deepEqual(fixed.rows, [{ ...remote[0], label: 'new' }]);
  assert.deepEqual(fixed.dirtyIds, ['a']);
  assert.equal(fixed.canSave, true);
});

test('divergent concurrent additions raise a single whole-row conflict', () => {
  const local = [{ id: 1, name: 'one', qty: 5, onlyHere: true }];
  const remote = [{ id: 1, name: 'ONE', qty: 10, onlyThere: null }];
  const preview = merge([], local, remote);
  assert.deepEqual(preview.rows, local);
  assert.deepEqual(preview.conflicts, [{
    id: 1, kind: 'concurrent-add', base: undefined, local: local[0], remote: remote[0],
  }]);
  assert.deepEqual(merge([], local, remote, () => 'remote'), {
    rows: remote, conflicts: [], dirtyIds: [], canSave: true,
  });
});

test('equivalent nested values converge regardless of object key order or reference identity', () => {
  const local = freeze([{ id: 2, items: [{ x: 1, y: [null, 2] }], meta: { ok: true, note: undefined } }]);
  const remote = freeze([{ id: 2, meta: { note: undefined, ok: true }, items: [{ y: [null, 2], x: 1 }] }]);
  for (const base of [[], [{ id: 2, items: [], meta: {} }]]) {
    assert.deepEqual(merge(base, local, remote), {
      rows: remote, conflicts: [], dirtyIds: [], canSave: true,
    });
  }
});

test('object children and array items are never silently merged across competing edits', () => {
  const base = freeze([{ id: 1, obj: { x: 1, y: 1 }, list: [1, 2], meta: {} }]);
  const local = freeze([{ id: 1, obj: { x: 2, y: 1 }, list: [2, 1], meta: { key: undefined } }]);
  const remote = freeze([{ id: 1, obj: { x: 1, y: 2 }, list: [1, 3], meta: { key: null } }]);
  const preview = merge(base, local, remote);
  assert.deepEqual(preview.rows, local);
  assert.deepEqual(preview.conflicts.map(c => c.field).sort(), ['list', 'meta', 'obj']);
  assert.deepEqual(merge(base, local, remote, () => 'remote'), {
    rows: remote, conflicts: [], dirtyIds: [], canSave: true,
  });
});

test('prototype-like field names remain ordinary own data properties', () => {
  const base = [{ id: 'a', constructor: 'old' }];
  const local = [{ id: 'a', constructor: 'new', ['__proto__']: { label: 'local' } }];
  const remote = [{ id: 'a', constructor: 'old', toString: 'value', hasOwnProperty: 1 }];
  const result = merge(base, local, remote);
  assert.deepEqual(result.rows, [{ ...remote[0], ...local[0] }]);
  assert.equal(Object.getPrototypeOf(result.rows[0]), Object.prototype);
  assert.equal(Object.hasOwn(result.rows[0], '__proto__'), true);
  assert.equal(result.rows[0].label, undefined);
  assert.equal(result.canSave, true);
});

test('mixed per-row choices and one unresolved field do not affect neighboring rows', () => {
  const base = [{ id: 1, n: 1 }, { id: 2, n: 1 }, { id: 3, n: 1 }];
  const local = [{ id: 2, n: 2 }, { id: 3, n: 2 }, { id: 4, n: 2 }];
  const remote = [{ id: 3, n: 3 }, { id: 1, n: 3 }, { id: 4, n: 3 }];
  const called = [];
  const result = merge(base, local, remote, conflict => {
    called.push(conflict.kind);
    if (conflict.id === 1 || conflict.id === 2) return 'remote';
    if (conflict.id === 4) return 'local';
    return undefined;
  });
  assert.deepEqual(called.sort(), ['concurrent-add', 'field', 'local-delete', 'remote-delete']);
  assert.deepEqual(result, {
    rows: [local[1], remote[1], local[2]],
    conflicts: [{ id: 3, kind: 'field', field: 'n', base: base[2], local: local[1], remote: remote[0] }],
    dirtyIds: [3, 4], canSave: false,
  });
});

for (const source of ['base', 'local', 'remote']) {
  test(`${source} rejects invalid and duplicate IDs, including zero and negative zero together`, () => {
    const check = rows => rebaseRows({ base: [], local: [], remote: [], [source]: rows, getRowId });
    for (const id of ['', ' \t ', null, undefined, NaN, Infinity, -Infinity, true, {}, []]) {
      assert.throws(() => check([{ id }]), `invalid ID ${String(id)}`);
    }
    for (const pair of [[0, -0], ['x', 'x'], [12, 12]]) {
      assert.throws(() => check(pair.map(id => ({ id }))), `duplicate IDs: ${pair}`);
    }
  });
}

test('malformed sources and unstable computed identifiers fail before rows can be saved', () => {
  const valid = { base: [], local: [], remote: [], getRowId: () => 1 };
  for (const local of [null, {}, false, new Array(1), [[]], [null], [undefined], ['row'], [1]]) {
    assert.throws(() => rebaseRows({ ...valid, local }), TypeError);
  }
  assert.throws(() => rebaseRows({ ...valid, resolve: true }), TypeError);
  assert.throws(() => rebaseRows({ ...valid, getRowId: undefined }), TypeError);
  // All three input rows have ID 0, but the merged fields would produce ID 1.
  assert.throws(() => rebaseRows({
    base: [{ a: 0, b: 0 }], local: [{ a: 1, b: 0 }], remote: [{ a: 0, b: 1 }],
    getRowId: row => row.a * row.b,
  }), TypeError);
});

test('the nesting limit applies even when deep descendants were already visited', () => {
  const levels = [{}];
  for (let i = 0; i < 300; i++) levels.push({ child: levels.at(-1) });
  assert.throws(() => merge([], [{ id: 1, levels }], []), RangeError);
  assert.throws(() => merge([], [{ id: 1, deep: levels.at(-1) }], []), RangeError);
});

test('cyclic, sparse and non-data records are rejected without running getters', () => {
  const cycle = {};
  cycle.self = cycle;
  let getterCalls = 0;
  const getter = { get value() { getterCalls++; return 0; } };
  const hidden = Object.defineProperty({}, 'hidden', { value: 1, enumerable: false });
  const invalid = [
    cycle, getter, hidden, [1, , 3], { [Symbol('field')]: 42 }, new Date(0), new Map(),
    NaN, Infinity, -Infinity, 1n, () => {}, Symbol('value'),
  ];
  for (const [index, value] of invalid.entries()) {
    assert.throws(() => merge([], [{ id: 1, value }], []), `invalid nested data at index ${index}`);
  }
  assert.equal(getterCalls, 0);
  const shared = { label: 'same reference' };
  const valid = [{ id: 1, a: shared, b: shared }];
  assert.deepEqual(merge([], valid, []).rows, valid);
});

test('invalid decisions and resolver errors cannot silently select a side', () => {
  const run = resolve => merge([], [{ id: 1 }], [{ id: 1, qty: 2 }], resolve);
  for (const invalid of ['both', null, false, 1, Promise.resolve('remote')]) {
    assert.throws(() => run(() => invalid));
  }
  const failure = new Error('Review unavailable');
  assert.throws(() => run(() => { throw failure; }), error => error === failure);
});
