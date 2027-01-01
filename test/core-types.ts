import { rebaseRows } from '../src/core.js';
import type { Conflict, RebaseOptions, RebaseResult, Resolution, RowId } from '../src/core.js';

interface Line {
  sku: string;
  quantity: number;
  note?: string;
  shipping: { method: string };
}

declare const base: readonly Line[];
declare const local: readonly Line[];
declare const remote: readonly Line[];
declare const numeric: ReadonlyArray<{ id: number; enabled: boolean }>;
declare function expectType<T>(value: T): void;

const options: RebaseOptions<Line> = {
  base, local, remote,
  getRowId: line => line.sku,
  resolve(conflict) {
    const side: Resolution | undefined = conflict.kind === 'remote-delete' ? 'remote' : undefined;
    return side;
  },
};

const result = rebaseRows({
  base, local, remote,
  getRowId: line => line.sku,
  resolve(conflict) {
    expectType<RowId>(conflict.id);
    expectType<'field' | 'concurrent-add' | 'local-delete' | 'remote-delete'>(conflict.kind);
    expectType<keyof Line | undefined>(conflict.field);
    expectType<number | undefined>(conflict.local?.quantity);
    // @ts-expect-error A conflicting row can be missing on the server.
    expectType<Line>(conflict.remote);
    // @ts-expect-error The original row is absent for concurrent additions.
    expectType<Line>(conflict.base);
    // @ts-expect-error Only the string keys of Line are valid field names.
    expectType<typeof conflict.field>('shipping.method');
    return conflict.field === 'note' ? 'local' : undefined;
  },
});

expectType<RebaseResult<Line>>(result);
expectType<Conflict<Line>[]>(result.conflicts);
expectType<RowId[]>(result.dirtyIds);
expectType<boolean>(result.canSave);
expectType<number>(result.rows[0].quantity);
expectType<boolean>(rebaseRows({
  base: numeric, local: numeric, remote: numeric, getRowId: row => row.id,
}).rows[0].enabled);

// @ts-expect-error Inference must preserve the quantity type, not widen it to any.
expectType<string>(result.rows[0].quantity);
// @ts-expect-error A stable ID selector is required.
rebaseRows({ base, local, remote });
// @ts-expect-error Missing or undefined row IDs are not allowed.
rebaseRows({ ...options, getRowId: row => row.note });
// @ts-expect-error A boolean cannot identify a row.
rebaseRows({ ...options, getRowId: () => false });
// @ts-expect-error Do not mix row schemas when the caller supplied a specific row type.
rebaseRows<Line>({ ...options, remote: numeric });
// @ts-expect-error A decision cannot name a third side.
rebaseRows({ ...options, resolve: () => 'base' });
// @ts-expect-error Resolution is synchronous.
rebaseRows({ ...options, resolve: async () => 'local' });
// @ts-expect-error Primitive values cannot serve as row records.
rebaseRows<string>({ base: [], local: [], remote: [], getRowId: value => value });
