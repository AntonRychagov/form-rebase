import { encodeDraft, restoreDraft } from 'form-rebase';

type Line = { lineId: number; qty: number };
const getRowId = (line: Line) => line.lineId;
function isRow(value: unknown): value is Line {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return Object.keys(row).length === 2 && Number.isSafeInteger(row.lineId) &&
    Number.isSafeInteger(row.qty) && Number(row.qty) > 0;
}

// Use a different scope per user, record and schema. Handle storage failures in the UI.
export function orderDraft(storage: Storage, scope: string) {
  const key = 'order-draft:' + scope;
  return {
    save(base: Line[], local: Line[]) {
      storage.setItem(key, encodeDraft({scope, base, local, getRowId}));
    },
    read(remote: Line[]) {
      const text = storage.getItem(key);
      if (text === null) return null;
      return restoreDraft({text, scope, maxAgeMs: 3600000, isRow, remote, getRowId});
    },
    clear() { storage.removeItem(key); },
  };
}
