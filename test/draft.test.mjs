import test from 'node:test';
import { strict as assert } from 'node:assert';
import { encodeDraft, restoreDraft } from '../dist/index.js';
const getRowId = row => row.id;
const isRow = row => typeof row?.id === 'number' && typeof row.qty === 'number';
const scope = 'tenant-a/user-b/order-c/v1';
const base = [{ id: 1, qty: 1 }];
const local = [{ id: 1, qty: 2 }];
const input = { getRowId, base, local, scope, now: 100 };
const text = encodeDraft(input);
const options = { text, getRowId, scope, now: 110, maxAgeMs: 10, isRow, remote: base };

test('restore rebases a valid JSON draft instead of overwriting newer server values', () => {
  const remote = [{ id: 2, qty: 5 }, { id: 1, qty: 1, extra: true }];
  const restored = restoreDraft({ ...options, remote });
  assert.deepEqual(restored.rows,[remote[0],{ id:1, qty:2, extra:true }]);
  assert.deepEqual(restored.dirtyIds,[1]);
  assert.equal(restored.canSave, true);
});
test('restoring a draft still requires resolving a concurrent edit', () => {
  const remote = [{id:1,qty:3}];
  const result = restoreDraft({...options,remote});
  assert.equal(result.canSave,false);
  assert.equal(result.conflicts[0].field,'qty');
  assert.deepEqual(restoreDraft({...options,remote,resolve:()=> 'remote'}).rows,remote);
});
test('rejects invalid timestamps, expiry, version mismatch, and another account', () => {
  for (const override of [{scope:'other'},{scope:'  '},{now:111},{now:99},{now:NaN},{maxAgeMs:-1},
      {text:text.replace('"version":1','"version":2')},{text:'null'},{text:'{'},{isRow:()=>false}]) {
    assert.throws(() => restoreDraft({...options,...override}));
  }
});
test('JSON cannot silently remove fields, discard IDs or turn malformed numbers into null', () => {
  for (const value of [undefined, -0, Infinity, NaN, 1n, new Date()]) {
    assert.throws(()=>encodeDraft({...input,local:[{id:2,qty:1,extra:value}]}));
  }
  assert.throws(()=>encodeDraft({...input,local:[local[0],local[0]]}));
  const forged = JSON.stringify({...JSON.parse(text),local:[{id:'one',qty:true}]});
  assert.throws(()=>restoreDraft({...options,text:forged}),/rows/);
});
