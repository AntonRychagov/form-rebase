import { rebaseRows, type RowId, type RebaseResult, type RebaseOptions } from './core.js';

interface DraftScope {
  /** Unique to the signed-in user, record and schema version. */
  scope: string;
  /** Timestamp in milliseconds. Defaults to Date.now(). */
  now?: number;
}

export interface DraftInput<Row extends object> extends DraftScope {
  base: readonly Row[];
  local: readonly Row[];
  getRowId: (row: Row) => RowId;
}

export interface RestoreOptions<Row extends object> extends DraftScope {
  text: string;
  maxAgeMs: number;
  isRow: (value: unknown) => value is Row;
  remote: readonly Row[];
  getRowId: (row: Row) => RowId;
  resolve?: RebaseOptions<Row>['resolve'];
}

function validateScope(scope: string, now: number): void {
  if (typeof scope !== 'string' || !scope.trim()) throw new TypeError('Expected a nonempty draft scope');
  if (!Number.isSafeInteger(now) || now < 0) throw new RangeError('Invalid draft timestamp');
}

/** A storage-independent JSON snapshot. No implicit reads, writes or network calls. */
export function encodeDraft<Row extends object>({
  scope, base, local, getRowId, now = Date.now(),
}: DraftInput<Row>): string {
  validateScope(scope, now);
  // Validate rows and IDs before using JSON, which could otherwise silently drop data.
  rebaseRows({ base, local, remote: base, getRowId });
  return JSON.stringify({ version: 1, scope, savedAt: now, base, local }, (_key, value: unknown) => {
    if (value === undefined || Object.is(value, -0)) {
      throw new TypeError('Drafts require lossless JSON values');
    }
    return value;
  });
}

/** Validate persisted data before merging it with a fresh server snapshot. */
export function restoreDraft<Row extends object>({
  scope, text, maxAgeMs, isRow, remote, getRowId, resolve, now = Date.now(),
}: RestoreOptions<Row>): RebaseResult<Row> {
  validateScope(scope, now);
  if (!Number.isSafeInteger(maxAgeMs) || maxAgeMs < 0) throw new RangeError('Invalid maxAgeMs');
  const data: unknown = JSON.parse(text);
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new TypeError('Invalid draft');
  }
  const draft = data as Record<string, unknown>;
  if (draft.version !== 1 || draft.scope !== scope) throw new TypeError('Wrong draft version or scope');
  const ts = draft.savedAt;
  if (typeof ts !== 'number' || !Number.isSafeInteger(ts) || ts < 0 || ts > now || now - ts > maxAgeMs) {
    throw new RangeError('Draft has expired or has an invalid timestamp');
  }
  function validateRows(rows: unknown): Row[] {
    if (!Array.isArray(rows) || !rows.every(row => isRow(row))) throw new TypeError('Invalid draft rows');
    return rows;
  }
  return rebaseRows({ base: validateRows(draft.base), local: validateRows(draft.local), remote, getRowId, resolve });
}
