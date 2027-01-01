import { useCallback, useRef } from 'react';
import { useForm, type DefaultValues, type UseFormReturn } from 'react-hook-form';
import { rebaseRows, type RebaseOptions, type RebaseResult, type RowId } from './core.js';

export interface RebasedFormOptions<Row extends object> {
  /** Read once per mount. Use a React key when switching to another record. */
  initialRows: readonly Row[];
  getRowId: (row: Row) => RowId;
}

export type RowForm<Row extends object> = { rows: Row[] };
type Merge<Row extends object> = (
  remote: readonly Row[], resolve?: RebaseOptions<Row>['resolve']
) => RebaseResult<Row>;

export interface RebasedForm<Row extends object> {
  form: UseFormReturn<RowForm<Row>>;
  getBase: () => readonly Row[];
  preview: Merge<Row>;
  rebase: Merge<Row>;
  /** Replace the entire form after an acknowledged save or deliberate discard. */
  accept: (rows: readonly Row[]) => void;
}

// RHF interprets field names as paths and handles these keys specially. Avoid
// lossy round trips. ID values themselves can be arbitrary valid RowIds.
function checkNames(value: unknown, seen = new WeakSet<object>()): void {
  if (value === null || typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);
  for (const key of Object.keys(value)) {
    if (!key || /[.[\]]/.test(key) || ['__proto__', 'prototype', 'constructor'].includes(key)) {
      throw new TypeError('Unsupported React Hook Form field name: ' + key);
    }
    checkNames((value as Record<string, unknown>)[key], seen);
  }
}

function snapshot<Row extends object>(rows: readonly Row[], getRowId: (row: Row) => RowId): Row[] {
  rebaseRows({ base: [], local: [], remote: rows, getRowId });
  checkNames(rows);
  return structuredClone([...rows]);
}

/**
 * A dedicated form for one editable collection. Rebase is atomic with respect
 * to conflicts: an unresolved merge never touches the form or its baseline.
 */
export function useRebasedForm<Row extends object>({
  initialRows, getRowId,
}: RebasedFormOptions<Row>): RebasedForm<Row> {
  const base = useRef<Row[] | null>(null);
  if (base.current === null) base.current = snapshot(initialRows, getRowId);
  const form = useForm<RowForm<Row>>({
    defaultValues: { rows: base.current } as DefaultValues<RowForm<Row>>,
  });
  const { getValues, reset } = form;
  const getBase = useCallback(() => structuredClone(base.current!), []);
  const preview = useCallback<Merge<Row>>((remote, resolve) => {
    const local = getValues().rows;
    const result = rebaseRows({ base: base.current!, local, remote, getRowId, resolve });
    checkNames(remote);
    checkNames(local);
    return result;
  }, [getValues, getRowId]);

  const accept = useCallback((rows: readonly Row[]) => {
    const next = snapshot(rows, getRowId);
    reset({ rows: next });
    base.current = next;
  }, [getRowId, reset]);

  const rebase = useCallback<Merge<Row>>((remote, resolve) => {
    const result = preview(remote, resolve);
    if (!result.canSave) return result;
    // Reset field metadata instead of transferring an old row's validation
    // state to a different index. RHF will validate again on the next submit.
    accept(remote);
    if (result.dirtyIds.length) {
      reset({ rows: result.rows }, { keepDefaultValues: true });
    }
    return result;
  }, [accept, preview, reset]);

  return { form, preview, rebase, accept, getBase };
}
