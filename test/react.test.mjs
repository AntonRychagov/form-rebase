import test from 'node:test';
import { strict as assert } from 'node:assert';
import { JSDOM } from 'jsdom';
import { createElement as h, act, StrictMode } from 'react';
import { renderToString } from 'react-dom/server';

const dom = new JSDOM('<div></div>');
Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
const { createRoot } = await import('react-dom/client');
const { useFieldArray } = await import('react-hook-form');
const { useRebasedForm } = await import('../dist/react-hook-form.js');
const first = [{ id: 42, product: 'Pizza', qty: 1 }, { id: 71, product: 'Juice', qty: 2 }];
const reverse = [first[1], first[0]];
const getRowId = row => row.id;
const config = { initialRows: first, getRowId };

async function mount(t) {
  const view = document.createElement('main');
  const root = createRoot(view);
  let current;
  function Editor() {
    current = useRebasedForm(config);
    const { control, register, formState } = current.form;
    const { fields } = useFieldArray({ control, name: 'rows' });
    const { dirtyFields, isDirty, errors, touchedFields } = formState;
    current.state = { dirtyFields, isDirty, errors, touchedFields };
    return h('form', null, fields.map((row, i) => h('input', {
      key: row.id, type: 'number', 'aria-label': row.product,
      ...register('rows.' + i + '.qty', { valueAsNumber: true, min: 1 }),
    })));
  }
  await act(async () => root.render(h(StrictMode, null, h(Editor))));
  t.after(() => act(async () => root.unmount()));
  return {
    api: () => current, rows: () => current.form.getValues().rows,
    inputs: () => Array.from(view.querySelectorAll('input'), node => [node.getAttribute('aria-label'), node.value]),
    edit: async (index, value) => act(async () => {
      current.form.setValue('rows.' + index + '.qty', value, { shouldDirty: true, shouldTouch: true });
    }),
    refresh: async (rows, resolve) => {
      let result;
      await act(async () => { result = current.rebase(rows, resolve); });
      return result;
    },
  };
}

test('replays the Pizza / Juice refetch with real registered inputs and a useFieldArray', async t => {
  const ui = await mount(t);
  await ui.edit(0, 3);
  assert.deepEqual(ui.inputs(), [['Pizza','3'], ['Juice','2']]);
  const result = await ui.refresh(reverse);
  assert.equal(result.canSave, true);
  assert.deepEqual(result.dirtyIds, [42]);
  assert.deepEqual(ui.inputs(), [['Juice','2'], ['Pizza','3']]);
  assert.deepEqual(ui.rows().map(r => [r.id, r.qty]), [[71,2],[42,3]]);
  assert.equal(ui.api().state.dirtyFields.rows?.[1]?.qty, true);
  assert.equal(Boolean(ui.api().state.dirtyFields.rows?.[0]?.qty), false);
  assert.equal(ui.api().state.isDirty, true);
  await ui.refresh([{ ...first[1], qty: 5 }, { ...first[0], qty: 3 }]);
  assert.equal(ui.api().state.isDirty, false);
  assert.deepEqual(ui.inputs(), [['Juice','5'],['Pizza','3']]);
});

test('preview is read-only and unresolved conflicts leave baseline, values and validation intact', async t => {
  const ui = await mount(t);
  await ui.edit(0, 3);
  await act(async () => ui.api().form.setError('rows.0.qty', { type:'server', message:'Too many' }));
  const next = [first[1], { ...first[0], qty:4 }];
  const preview = ui.api().preview(next);
  assert.equal(preview.conflicts[0].field, 'qty');
  assert.equal((await ui.refresh(next)).canSave, false);
  assert.deepEqual(ui.api().getBase(),first);
  assert.equal(ui.api().state.errors.rows[0].qty.message,'Too many');
  assert.equal(ui.api().state.touchedFields.rows[0].qty, true);
  assert.deepEqual(ui.inputs(),[['Pizza','3'],['Juice','2']]);
  const accepted = await ui.refresh(next, conflict => conflict.id === 42 ? 'remote' : undefined);
  assert.equal(accepted.canSave, true);
  assert.equal(ui.api().state.isDirty, false);
  assert.deepEqual(ui.api().state.errors,{});
  assert.deepEqual(ui.api().state.touchedFields,{});
  assert.deepEqual(ui.rows(),next);
});

test('local resolution keeps the new server baseline for further refetches', async t => {
  const ui = await mount(t);
  await ui.edit(1, 7);
  const updated = [{ ...first[1], qty: 4 }];
  await ui.refresh(updated, () => 'local');
  assert.deepEqual(ui.api().getBase(),updated);
  assert.equal(ui.rows()[0].qty,7);
  assert.equal((await ui.refresh(updated)).canSave,true);
  assert.equal((await ui.refresh([])).conflicts[0].kind,'remote-delete');
  await ui.refresh([], ()=>'local');
  assert.deepEqual(ui.rows().map(r=>[r.id,r.qty]),[[71,7]]);
  assert.equal(ui.api().state.isDirty,true);
  await act(async () => ui.api().accept([]));
  assert.deepEqual(ui.inputs(),[]);
  assert.equal(ui.api().state.isDirty,false);
});

test('rejects duplicate IDs, reserved paths and invalid decisions without committing changes', async t => {
  const ui = await mount(t);
  await ui.edit(0, 2);
  assert.throws(() => ui.api().rebase([first[1], first[1]]), /duplicate/i);
  assert.throws(() => ui.api().accept([{id:1,'bad.path':0}]),/field name/);
  assert.throws(() => ui.api().accept([{id:1,'nested[0]':0}]),/field name/);
  assert.throws(() => ui.api().rebase([], () => 'oops'), /resolve/);
  assert.deepEqual(ui.inputs(),[['Pizza','2'],['Juice','2']]);
  assert.deepEqual(ui.api().getBase(),first);
});

test('acknowledging a save clears dirty state and isolates the new baseline from callers', async t => {
  const ui = await mount(t);
  await ui.edit(0, 2);
  const saved = structuredClone(ui.rows());
  await act(async () => ui.api().accept(saved));
  saved[0].qty = 999;
  ui.api().getBase()[0].qty = 99;
  assert.equal(ui.api().getBase()[0].qty, 2);
  assert.equal(ui.rows()[0].qty, 2);
  assert.equal(ui.api().state.isDirty,false);
});

test('hook renders a default value during SSR', () => {
  function Example() {
    const { form } = useRebasedForm(config);
    return h('span', null, form.getValues().rows[0].product);
  }
  assert.equal(renderToString(h(Example)), '<span>Pizza</span>');
});
