# Form Rebase

[Interactive demo](https://form-rebase.yanton.chatgpt.site/) · [По-русски](https://github.com/AntonRychagov/form-rebase/blob/main/README.ru.md) · [Examples](https://github.com/AntonRychagov/form-rebase/tree/main/examples) · [Report a case](https://github.com/AntonRychagov/form-rebase/issues/new?template=report.yml)

**Keep unsaved edits on the right row when server data changes.** Someone changes the quantity of pizza from one to three. Meanwhile, the server sorts the order and puts juice first. Applying the edit by array index changes the juice. Form Rebase matches each order line by its stable ID.

TypeScript, ESM and CommonJS. The core runs without React and has zero runtime dependencies. Optional modules support React Hook Form and a React inspector.

## Install

Download the [0.1.0 package](https://form-rebase.yanton.chatgpt.site/form-rebase-0.1.0.tgz) into your project directory.

```sh
npm install ./form-rebase-0.1.0.tgz
```

For the form hook use React 18 or 19 and React Hook Form 7.70 or later in the 7.x series. The inspector only needs React. The hook requires structuredClone.

## Three snapshots, one result

```ts
import { rebaseRows } from 'form-rebase';

type Line = { lineId: number; qty: number };
const pizza = { lineId: 42, qty: 1 };
const juice = { lineId: 71, qty: 2 };
const getRowId = (row: Line) => row.lineId;
const snapshots = {
  base: [pizza, juice],                 // last acknowledged version
  local: [{ ...pizza, qty: 3 }, juice], // unsaved changes
  remote: [juice, pizza],             // fresh server response
  getRowId,
};

const next = rebaseRows(snapshots);
// next.rows = [{ lineId: 71, qty: 2 }, { lineId: 42, qty: 3 }]
// next.dirtyIds = [42], next.conflicts = [], next.canSave = true
```

If another operator also changed the pizza, inspect both versions before saving.

```ts
const update = { ...snapshots, remote: [juice, { ...pizza, qty: 4 }] };
const pending = rebaseRows(update);
// pending.canSave === false. The preview keeps the local value.
const conflict = pending.conflicts[0];
// conflict.id === 42, conflict.field === 'qty'
// conflict.base?.qty === 1, conflict.local?.qty === 3, conflict.remote?.qty === 4

// After the user chooses the server value for this specific conflict
const resolved = rebaseRows({
  ...update,
  resolve: c => c.id === 42 && c.kind === 'field' && c.field === 'qty'
    ? 'remote' : undefined,
});
```

Always check `canSave` before using the merged rows. It means all merge decisions are complete. Validate business rules separately. Keep the same snapshots while choosing resolutions. If another refresh arrives, recheck every decision.

## Merge rules

| Situation | Outcome |
| --- | --- |
| New order from the server | Use that order. Append retained local-only rows in local order. |
| One side changed a field | Apply the edit. Independent fields can both change. |
| Both sides made the same change | Accept it once. |
| Different changes to one field | Report `field` with the field name. |
| One side deleted an unchanged row | Remove the row. |
| Deletion versus edit | Report `local-delete` or `remote-delete` for the whole row. |
| Two different new rows with the same ID | Report `concurrent-add`. |

Return `'local'`, `'remote'` or `undefined` from the optional synchronous `resolve` callback. Each conflict supplies the ID, kind, and complete base/local/remote rows. A missing row is undefined. Unresolved decisions stay in `conflicts` and preview the local side, including local deletion. `dirtyIds` lists additions, changes and removals relative to the latest server snapshot. Pure reordering is clean.

Use a pure ID function returning a nonempty string or finite number. ID 42 and string '42' are distinct. Duplicate IDs within any input throw. A product SKU may appear twice, so use the order line ID. Use plain immutable records and dense arrays. Fields may contain finite numbers, booleans, strings, null, undefined, plain objects and arrays. Missing fields are distinct from present fields set to undefined. Nested objects and arrays are compared structurally as whole field values. Dates, getters, custom classes, sparse arrays, cycles and nesting beyond 256 levels in a row are unsupported. Output may share unchanged data with its inputs.

## React Hook Form

```tsx
import { useFieldArray } from 'react-hook-form';
import { useRebasedForm } from 'form-rebase/react-hook-form';

function useOrder(initialRows: Line[]) {
  const editor = useRebasedForm({ initialRows, getRowId });
  const list = useFieldArray({ control: editor.form.control, name: 'rows' });
  return { ...editor, list };
}
```

Use a dedicated form for one collection named `rows`. Use the RHF field ID for the React key and a persistent application ID such as `lineId` for the merge. See the [complete order example](https://github.com/AntonRychagov/form-rebase/blob/main/examples/order.tsx).

- `initialRows` is read on mount. Remount with a new React key when switching records.
- `preview(remote, resolve?)` computes a report without resetting anything.
- `rebase(remote, resolve?)` reads current values. With conflicts, it leaves the form and baseline untouched. Once resolved, it resets the baseline to the new server snapshot and reapplies unsaved edits.
- `getBase()` returns a copy. `accept(savedRows)` replaces the form after a confirmed save or deliberate discard. When editing remains enabled during a save, reconcile the response against the submitted snapshot before accepting it.

Successful updates reset touched flags and validation errors. The next submit validates again. Reset can remount inputs and move focus. Avoid path-like keys containing dots or brackets and reserved object keys. For additions and deletions use `dirtyIds` for row identity, as RHF dirty paths refer to array positions. Do not mix this hook with a competing automatic reset.

## Drafts and diagnostics

Pass `{ scope, base, local, getRowId }` to `encodeDraft` to obtain JSON. Store it where appropriate. Call `restoreDraft({ text, scope, maxAgeMs, isRow, remote, getRowId })` with a fresh server snapshot and a runtime row validator. It returns a merge report and supports `resolve`. A malformed, expired or out-of-scope draft throws. Use a scope specific to the user, record and schema. Drafts require lossless JSON, excluding undefined and negative zero. Data is neither encrypted nor persisted by the library. Keep sensitive data out of browser storage. [Recovery example](https://github.com/AntonRychagov/form-rebase/blob/main/examples/recovery.ts).

```tsx
import { RebaseInspector } from 'form-rebase/devtools';

<RebaseInspector result={pending} language="en" />
```

The inspector shows IDs, field names and decisions. Row values are hidden unless you explicitly set `showValues`. Use synthetic data for shared demos.

## Server writes and development

Process fresh snapshots in version order. Send a server version or ETag with writes. On a stale-write response fetch the current version and rebase again. The library cannot enforce atomic writes on your server or infer dependencies between fields.

Run `npm ci`, then `npm run check` with Node.js 24. Use `npm run demo` to serve the local demo. The [contribution guide](https://github.com/AntonRychagov/form-rebase/blob/main/CONTRIBUTING.md) explains the test matrix.

[MIT](https://github.com/AntonRychagov/form-rebase/blob/main/LICENSE) · [Anton Rychagov](https://github.com/AntonRychagov)
