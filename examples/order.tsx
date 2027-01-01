import { useState } from 'react';
import { useFieldArray } from 'react-hook-form';
import type { RebaseResult } from 'form-rebase';
import { useRebasedForm } from 'form-rebase/react-hook-form';
import { RebaseInspector } from 'form-rebase/devtools';

interface Line { lineId: number; product: string; qty: number }
const getRowId = (row: Line) => row.lineId;
const initial: Line[] = [
  {lineId: 42, product: 'Pizza', qty: 1},
  {lineId: 71, product: 'Juice', qty: 2},
];
const fresh: Line[] = [initial[1], { ...initial[0], qty: 4 }];

// This example has one editable field on one row and one known remote update.
export function Order() {
  const { form, rebase } = useRebasedForm({ initialRows: initial, getRowId });
  const { fields } = useFieldArray({ control: form.control, name: 'rows' });
  const [report, setReport] = useState<RebaseResult<Line>>();
  const blocked = report && !report.canSave;
  const conflict = report?.conflicts[0];
  const [saved, setSaved] = useState('');
  return <form onSubmit={form.handleSubmit(values => {
    if (!blocked) setSaved(JSON.stringify(values.rows));
  })}>
    {fields.map((row, i) => <label key={row.id}>{row.product}
      <input type="number" min={1} readOnly={row.lineId !== 42 || blocked}
        {...form.register(`rows.${i}.qty`, { valueAsNumber: true, min: 1, required: true })}/>
    </label>)}
    <button type="button" disabled={blocked} onClick={() => setReport(rebase(fresh))}>
      Receive server update
    </button>
    {conflict && <fieldset>
      <legend>Quantity for item {conflict.id}</legend>
      <button type="button" onClick={() => setReport(rebase(fresh, () => 'local'))}>
        Keep {conflict.local?.qty}
      </button>
      <button type="button" onClick={() => setReport(rebase(fresh, () => 'remote'))}>
        Accept {conflict.remote?.qty}
      </button>
    </fieldset>}
    <button type="submit" disabled={blocked}>Preview payload</button>
    <output>{saved}</output>
    {report && <RebaseInspector result={report}/>}
  </form>;
}
